// After npm ci: node tools/pack-offline.mjs ../Wild-Mustang.html
// Build directly from the production entry. No server, test bridge, CDN or runtime fetch shim.
import { build } from 'esbuild';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLIPS } from '../src/living/sound.js';
import { AUDIO_ASSETS } from '../src/audio.js';
import { SCORE_ASSETS } from '../src/valley-score.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const target = resolve(process.argv[2] || 'Wild-Mustang.html');
if (extname(target) !== '.html' || target === resolve(root, 'index.html')) throw Error('Choose a new .html file.');
const read = path => readFileSync(resolve(root, path), 'utf8');
const escape = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const media = {'.glb':'model/gltf-binary', '.mp3':'audio/mpeg', '.wav':'audio/wav', '.webp':'image/webp', '.svg':'image/svg+xml'};
function encoded(path) {
  const mime = media[extname(path)];
  if (!mime || path.includes('..') || path.startsWith('/')) throw Error('Unrecognized asset ' + path);
  return [mime, readFileSync(resolve(root,'public',path)).toString('base64')];
}
function dataURL(path) {
  const [mime, data] = encoded(path);
  return 'data:' + mime + ';base64,' + data;
}
const sound = [...Object.values(AUDIO_ASSETS), SCORE_ASSETS].flatMap(collection => Object.values(collection));
const prairie = readdirSync(resolve(root, 'public/assets/prairie')).map(name => 'assets/prairie/' + name);
const files = [...prairie, ...sound, ...Object.values(CLIPS).map(c=>c.path), 'assets/characters/horse.glb', 'assets/valley-sky.webp'];
const payload = Object.fromEntries(files.map(path => [path, encoded(path)]));

// Only materialize a clip once, on first request. Blob URLs allow range requests
// from <audio> and preserve the existing mixer, buffer cache and glTF loader.
function offlineAsset(path) {
  if (urls.has(path)) return urls.get(path);
  const [type, data] = packed[path];
  const chars = atob(data);
  const bytes = new Uint8Array(chars.length);
  for (let i = 0; i < chars.length; i++) bytes[i] = chars.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  urls.set(path, url);
  delete packed[path];
  return url;
}

// Keep the adaptation private to this build. Fail visibly if a source changes
// instead of silently emitting links to nonexistent files on a user's disk.
function replace(text, pattern, replacement) {
  if (!text.match(pattern)) throw Error('Missing packaging insertion point: ' + pattern);
  return text.replace(pattern, () => replacement);
}
const edits = {
  'prairie-maps.js': [[/const url = import\.meta\.env\.BASE_URL \+ path;/, 'const url = offlineAsset(path);']],
  'characters.js': [[/^const MODEL_URL = .*;/m, "const MODEL_URL = offlineAsset('assets/characters/horse.glb');"]],
  'audio.js': [[/^  const url = path => .+;/m, '  const url = offlineAsset;']],
  'game.js': [
    [/asset:path=>import\.meta\.env\.BASE_URL\+path/, 'asset:offlineAsset'],
    [/import\.meta\.env\.BASE_URL\s*\+\s*'assets\/valley-sky\.webp'/, "offlineAsset('assets/valley-sky.webp')"],
    [/import\.meta\.env\.BASE_URL\s*\+\s*AUDIO_ASSETS\.voice\[id\]/g, 'offlineAsset(AUDIO_ASSETS.voice[id])'],
  ],
};
const { outputFiles } = await build({
  absWorkingDir:root, entryPoints:['src/boot.js'], bundle:true, write:false, format:'iife', target:'safari15',
  minify:true, legalComments:'inline', charset:'utf8',
  define:{ 'import.meta.env.DEV':'false', 'import.meta.env.BASE_URL':"'./'", __TEST_MODE__:'false' },
  plugins:[{ name:'local-assets', setup(build) {
    build.onLoad({filter:/[\\/]src[\\/](characters[\\/]characters|audio|game|prairie-maps)\.js$/}, ({path}) => {
      let contents = read(path);
      for (const [pattern, value] of edits[basename(path)]) contents = replace(contents, pattern, value);
      return { contents, loader:'js' };
    });
  }}]
});
const code = outputFiles[0].text;
if (code.includes('__WILD_MUSTANG_TEST__') || code.includes('import.meta')) throw Error('Unexpected development code');

// Display attribution locally without navigating or requiring online links.
const details = (label, path) => '<details><summary>'+label+'</summary><pre>'+escape(read(path))+'</pre></details>';
const creditSource = read('public/assets/licenses/audio-credits.html').match(/<main>([\s\S]*?)<\/main>/)[1];
const references = [...new Set(Array.from(creditSource.matchAll(/href="(https?:[^"]+)"/g), m => m[1]))];
const creditText = creditSource
  .replace(/<p><a href="\.\.\/\.\.\/">[^<]*<\/a><\/p>/g,'')
  .replace(/<a href="[^"]*">([^<]*)<\/a>/g,'$1');
const creditView = `
<div class="screen" id="offlineCredits" role="dialog" aria-modal="true" aria-label="Авторы">
  <div class="panel">
    <button class="btn pe" id="creditsClose">Назад к настройкам</button>
    ${creditText}
    <details><summary>Адреса источников и лицензий</summary><pre>${escape(references.join('\n'))}</pre></details>
    ${details('Реестр источников звука','public/assets/audio/audio-manifest.json')}
    ${details('Персонажи','public/assets/licenses/characters.json')}
    ${details('Ветер прерий','LICENSE')}
    ${details('Three.js','node_modules/three/LICENSE')}
  </div>
</div>
<style>
#offlineCredits{z-index:100;padding:var(--safe-t) var(--safe-r) var(--safe-b) var(--safe-l)}
#offlineCredits .panel{width:min(720px,96vw);line-height:1.55;overflow-wrap:anywhere;user-select:text;font-size:16px}
#offlineCredits :is(h1,h2,p,li){margin:12px 0}
#offlineCredits ul{padding-left:20px}
#offlineCredits summary{padding:10px 0;color:var(--gold);cursor:pointer}
#offlineCredits pre{white-space:pre-wrap;text-align:left;font-size:13px}
#creditsClose{position:sticky;top:0;background:#172440;margin-bottom:8px}
</style>`;
const script = `(() => {
  const packed = ${JSON.stringify(payload)}, urls = new Map();
  ${offlineAsset.toString()}
  const credits = document.getElementById('offlineCredits');
  const close = document.getElementById('creditsClose');
  const open = document.getElementById('creditsOpen');
  open.onclick = () => { credits.classList.add('on'); close.focus(); };
  close.onclick = () => { credits.classList.remove('on'); open.focus(); };
  credits.addEventListener('keydown', e => { if (e.key==='Escape') close.click(); });
  ${code}
})();`;
let html = read('index.html');
html = replace(html, /<meta charset="utf-8">/, `<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src blob:; media-src blob:; base-uri 'none'; form-action 'none'">`);
html = replace(html, /href="\/wild-mustang\/favicon\.svg"/, 'href="'+dataURL('favicon.svg')+'"');
html = html.replace(/<link rel="stylesheet" href="\/(src\/[\w/-]+\.css)">/g, (_,path) =>
  '<style>'+read(path).replace(/url\(\s*['"]?\/(assets\/[^'")]+)['"]?\s*\)/g, (_,asset) => 'url('+dataURL(asset)+')')+'</style>');
html = replace(html, /<a [^>]*href="\.\/assets\/licenses\/audio-credits\.html"[^>]*>[^<]*<\/a>/,
  '<button class="btn wide pe" type="button" id="creditsOpen">Авторы звука</button>');
html = replace(html, /<script type="module" src="\/src\/boot\.js"><\/script>/,
  creditView+'\n<script>'+script.replace(/<\/script/gi,'<\\/script')+'</script>');
if (/<(?:script|link)\b[^>]*(?:src|href)="(?!data:)/i.test(html)) throw Error('External resource in bundle');
writeFileSync(target, html);
console.log(`${basename(target)}: ${sound.length} audio files, ${Buffer.byteLength(html)} bytes.`);
