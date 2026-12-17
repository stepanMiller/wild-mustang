import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const testing = process.env.VITE_TEST_MODE === 'true';
const sha = (bytes, encoding = 'hex') => createHash('sha256').update(bytes).digest(encoding);
const paths = dir => readdirSync(dir, {recursive:true, withFileTypes:true})
  .filter(entry => entry.isFile())
  .map(entry => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/')).sort();

// No registration in the dev server, Playwright's instrumented build, or the offline HTML.
function offlineGame() {
  let root;
  return {
    name: 'wild-mustang-offline',
    apply: 'build',
    configResolved(config) { root = config.root; },
    transformIndexHtml: {
      order: 'pre',
      handler: () => [{tag:'script', attrs:{type:'module', src:'/src/living/offline.js'}, injectTo:'body'}]
    },
    writeBundle({dir}) {
      // Hash the real inputs at build time, including newly added art and voices.
      const releasePath = join(dir, 'release.json');
      const release = JSON.parse(readFileSync(releasePath, 'utf8'));
      const inputs = ['index.html', 'vite.config.js', 'package.json', 'package-lock.json', 'server/ray/lib/story.js',
        ...paths(join(root, 'src')).filter(path => /\.(js|css)$/.test(path)).map(path => 'src/' + path),
        ...paths(join(root, 'public')).filter(path => path !== 'release.json').map(path => 'public/' + path)];
      release.sourceSha256 = Object.fromEntries(inputs.map(path => [path, sha(readFileSync(join(root, path)))]));
      writeFileSync(releasePath, JSON.stringify(release, null, 2) + '\n');

      // GitHub Pages serves static files directly. Include everything the game can request,
      // even late-loading audio. Source maps are debug data, not part of the playable pack.
      const files = Object.fromEntries(paths(dir)
        .filter(path => path !== 'sw.js' && !path.endsWith('.map'))
        .map(path => [path, 'sha256-' + sha(readFileSync(join(dir, path)), 'base64')]));
      const worker = readFileSync(join(root, 'src/living/offline-worker.js'), 'utf8');
      const revision = sha(worker + JSON.stringify(files)).slice(0, 24);
      writeFileSync(join(dir, 'sw.js'), 'const PACK = ' + JSON.stringify({revision, files}) + ';\n' + worker);
    }
  };
}

export default defineConfig({
  base: '/wild-mustang/',
  build: { target: 'safari15', sourcemap: true, rollupOptions: { output: { manualChunks: { three: ['three'] } } } },
  define: { __TEST_MODE__: JSON.stringify(testing) },
  plugins: testing ? [] : [offlineGame()],
});
