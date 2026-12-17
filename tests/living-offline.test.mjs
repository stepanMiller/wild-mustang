import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { chapters, steps, people, locations, endings } from '../src/living/book.js';
import { CLIPS } from '../src/living/sound.js';

const source = readFileSync(new URL('../src/living/offline-worker.js', import.meta.url), 'utf8');
const scope = 'https://example.test/wild-mustang/';
const prefix = 'wild-mustang:' + scope + ':';
const digest = 'sha256-' + 'A'.repeat(43) + '=';
const files = { 'index.html': digest, 'release.json': digest, 'assets/late.mp3':digest };

// A small CacheStorage double lets us simulate eviction, an interrupted upgrade,
// and two releases sharing the same browser origin without touching the network.
function setup() {
  const handlers = {}, storage = new Map(), fetched = [];
  const caches = {
    async open(name) {
      if (!storage.has(name)) {
        const responses = new Map();
        storage.set(name,{
          responses,
          async keys() { return [...responses.keys()].map(url => new Request(url)); },
          async match(url) { return responses.get(url)?.clone(); },
          async addAll(requests) {
            if (this.fail) throw Error('incomplete pack');
            for (const request of requests) {
              fetched.push(request);
              responses.set(request.url, new Response('abcdef', {headers:{'Content-Type':'audio/mpeg'}}));
            }
          }
        });
      }
      return storage.get(name);
    },
    async keys() { return [...storage.keys()]; },
    async delete(name) { return storage.delete(name); }
  };
  function install(revision) {
    const self = {registration:{scope}, clients:{claim:async()=>{}}, addEventListener:(key, action) => { handlers[key] = action; }};
    runInNewContext(source, {self, PACK:{files,revision}, URL, Request, Response, caches});
  }
  function dispatch(type, details={}) {
    let response;
    const take = result => { response = result; };
    handlers[type]({...details,waitUntil:take,respondWith:take});
    return response;
  }
  const request = (url,options) => dispatch('fetch', {request:new Request(new URL(url,scope),options)});
  return {install,caches,fetched,dispatch,request};
}

test('release counters follow the story data and actual clips', () => {
  const release = JSON.parse(readFileSync(new URL('../public/release.json',import.meta.url)));
  assert.equal(release.chapters,chapters.length);
  assert.deepEqual(release.living,{
    chapters:chapters.length, stepsPerPlaythrough:steps.length,
    decisionSteps:steps.filter(s=>s.kind==='choice').length,
    branchingSteps:steps.filter(s=>s.fork).length,
    characters:Object.keys(people).length, locations:Object.keys(locations).length,
    endings:Object.keys(endings).length, spokenClips:Object.keys(CLIPS).length
  });
  assert.equal(release.audio.spokenClips, release.audio.legacySpokenClips + release.living.spokenClips);
});

test('failed upgrade preserves the old cache, activation purges only old versions in the game scope', async () => {
  const {install,dispatch,caches,fetched} = setup();
  const foreign = 'wild-mustang:https://example.test/other/:1';
  await caches.open(foreign);
  install('1');
  await dispatch('install');
  assert.equal(fetched.length,3);
  for (const r of fetched) {
    assert.equal(r.credentials,'omit');
    assert.equal(r.integrity,digest);
    assert.equal(r.referrerPolicy,'no-referrer');
    assert.equal(r.redirect,'error');
  }
  install('2');
  (await caches.open(prefix+'2')).fail = true;
  await assert.rejects(dispatch('install'),/incomplete pack/);
  assert.deepEqual(await caches.keys(),[foreign,prefix+'1']);
  await dispatch('install');
  assert.deepEqual(await caches.keys(),[foreign,prefix+'1',prefix+'2']);
  await dispatch('activate');
  assert.deepEqual(await caches.keys(),[foreign,prefix+'2']);
});

test('only known local GET requests match, independent of a menu query', async () => {
  const {install,dispatch,request} = setup();
  install('a');
  await dispatch('install');
  assert.equal(await (await request('?v=2')).text(),'abcdef');
  assert.equal(await (await request('release.json?check=1')).text(),'abcdef');
  assert.equal(request('https://outside.test/voice.mp3'),undefined);
  assert.equal(request('../index.html'),undefined);
  assert.equal(request('api/ray'),undefined);
  assert.equal(request('index.html',{method:'POST'}),undefined);
});

test('cached audio supports Safari probes, seeking, suffixes and out of bounds ranges', async () => {
  const {install,dispatch,request} = setup();
  install('a');
  await dispatch('install');
  for (const [range, status, body, contentRange] of [
    ['0-1',206,'ab','bytes 0-1/6'], ['2-',206,'cdef','bytes 2-5/6'],
    ['-1',206,'f','bytes 5-5/6'], ['3-8',206,'def','bytes 3-5/6'],
    ['6-',416,'','bytes */6'], ['3-2',416,'','bytes */6']
  ]) {
    const response = await request('assets/late.mp3',{headers:{Range:'bytes='+range}});
    assert.equal(response.status,status);
    assert.equal(response.headers.get('content-range'),contentRange);
    assert.equal(await response.text(),body);
  }
});

test('offline status verifies storage and repairs evicted assets before reporting ready', async () => {
  const {install,dispatch,caches,fetched} = setup();
  const answers = [], check = () => dispatch('message', {data:'check-pack',ports:[{postMessage:ok=>answers.push(ok)}]});
  install('a');
  await dispatch('install');
  await check();
  const pack = await caches.open(prefix+'a');
  pack.responses.delete(scope+'assets/late.mp3');
  pack.fail = true;
  await check();
  pack.fail = false;
  await check();
  assert.deepEqual(answers,[true,false,true]);
  assert.equal(fetched.length,4);
  assert.equal(fetched.at(-1).url,scope+'assets/late.mp3');
});
