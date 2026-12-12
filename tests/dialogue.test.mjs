import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpeechDirector, lineId } from '../src/story/voices.js';
import { CHAPTERS } from '../src/story/chapters.js';

test('Every chapter line has a matching local speech id for the director',()=>{
  for(const chapter of Object.values(CHAPTERS)){
    const lines=[...chapter.opening,...chapter.quests.flatMap(q=>q.lines||[]),...(chapter.epilogue||[])];
    for(const {text} of lines) assert.ok(lineId(text),text);
    for(const text of chapter.cinematic) assert.ok(lineId(text),text);
  }
});

test('Unlock, consecutive cues and manual repeats only play the current instruction',async()=>{
  const heard=[];
  const audio={cue:null,async playCue(id){this.cue=id;heard.push(id);return true;}};
  const speech=createSpeechDirector(audio);
  speech.character('story-open-1');
  speech.objective('tutorial-move');
  assert.deepEqual(heard,[]);
  speech.unlock(); await Promise.resolve();
  speech.tick(5);assert.deepEqual(heard,['story-open-1']);
  speech.objective('tutorial-look');
  audio.cue=null;speech.tick(.1);
  assert.deepEqual(heard,['story-open-1']);
  speech.tick(.3); await Promise.resolve();
  assert.deepEqual(heard,['story-open-1','tutorial-look']);
  speech.character('story-offer');
  speech.objective('tutorial-alex',true);
  await Promise.resolve();
  audio.cue=null; speech.tick(4);
  assert.deepEqual(heard.slice(2),['story-offer','tutorial-alex']);
  speech.clear();speech.objective('storm-hill');speech.clear();speech.unlock();
  assert.equal(heard.length,4);
});

test('Fast progress lets the speaker finish and retains only the relevant reply', async()=>{
  const heard=[];
  const audio={cue:null,async playCue(id){this.cue=id;heard.push(id);return true;}};
  const speech=createSpeechDirector(audio);
  speech.unlock();
  speech.character('trails-bloom');await Promise.resolve();
  speech.character('trails-last');
  speech.character('trails-branch');
  speech.tick(2);
  assert.deepEqual(heard,['trails-bloom']);
  audio.cue=null;speech.tick(.1);
  assert.equal(heard.length,1);
  speech.tick(.2);
  assert.deepEqual(heard,['trails-bloom','trails-branch']);
  speech.clear();
});
