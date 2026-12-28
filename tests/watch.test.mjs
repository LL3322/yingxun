// Run with node --test tests/watch.test.mjs from the website directory.
// Exercise the real controller and source-selection modules with no browser or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {initWatch} from '../watch.js';

class Element extends EventTarget {
  constructor() {
    super();
    this.children = [];
    this.attributes = new Map();
    this.parts = new Map();
    this.dataset = {};
    this.lastChild = {textContent:''};
    this.open = this.disabled = this.hidden = false;
    this.textContent = this.value = '';
  }
  setAttribute(k,v) { this.attributes.set(k,v); }
  querySelector(selector) {
    if (!this.parts.has(selector)) this.parts.set(selector,new Element());
    return this.parts.get(selector);
  }
  replaceChildren(...children) { this.children = children; }
  append(child) { this.children.push(child); }
  closest() { return null; }
  focus() {}
  remove() {}
  showModal() { this.open = true; }
  close() {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  }
  change(value) {
    this.value = String(value);
    this.onchange();
  }
}

class Video extends Element {
  paused = true;
  ended = false;
  currentTime = 0;
  duration = 90;
  readyState = 4;
  videoWidth = 1280;
  videoHeight = 720;
  playbackRate = 1;
  played = [];
  blocked = false;
  loaded = 0;
  #src = '';
  #needsMetadata = false;
  set src(url) {
    this.#src = url;
    this.#needsMetadata = !!url;
    this.currentTime = 0;
    // probeSources creates a separate video element for its metadata check.
    if (url) queueMicrotask(()=>this.onloadedmetadata?.());
  }
  get src() { return this.#src; }
  canPlayType() { return 'probably'; }
  removeAttribute(key) { if (key === 'src') this.src = ''; }
  load() { this.loaded++; }
  pause() {
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
  }
  async play() {
    if (this.blocked) throw new DOMException('Playback requires a gesture','NotAllowedError');
    if (this.#needsMetadata) {
      this.#needsMetadata = false;
      this.dispatchEvent(new Event('loadedmetadata'));
    }
    this.played.push(this.src);
    this.paused = false;
    this.dispatchEvent(new Event('playing'));
  }
}

function harness(t) {
  const video = new Video(), history = [], saved = [], messages = [], requests = [];
  const elements = new Map([['video',video]]);
  function by(id) {
    if (!elements.has(id)) elements.set(id,new Element());
    return elements.get(id);
  }
  const dialog = by('watch');
  by('ratio').value = 'fit';
  const environment = {
    document:{
      getElementById:by,
      createElement(tag) {
        if (tag === 'video') return new Video();
        const node = new Element();
        if (tag === 'a') node.click = () => saved.push([node.href,node.download]);
        return node;
      }
    },
    Option:class { constructor(text,value){ this.text=text; this.value=String(value); } },
    fetch:async (url,init)=>{
      requests.push(url);
      if (!init.headers.Range) throw Error('Unexpected full transfer');
      // Sufficient for the MP4 prefix check. No video decoder is being simulated.
      return new Response(new Uint8Array([0,0,0,8,102,116,121,112]),{status:206});
    }
  };
  const descriptors = Object.keys(environment).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]);
  Object.assign(globalThis,environment);
  t.after(()=>{
    if (dialog.open) dialog.close();
    for (const [key,descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  });
  const play = initWatch({
    remember:(film,i,q)=>history.push([film.id,i,q]),
    qualityButton:(film,i,q)=>({id:film.id,index:i,selected:q}),
    toast:text=>messages.push(text)
  });
  const selected = ()=>by('switchQ').children[0].selected;
  const key = code => {
    const event = new Event('keydown',{cancelable:true});
    Object.assign(event,{code});
    dialog.dispatchEvent(event);
    return event.defaultPrevented;
  };
  return {by,dialog,video,history,saved,messages,requests,play,selected,key};
}

const local = (name,quality) => ({name,quality,kind:'local',url:'blob:https://example.test/'+name});
const remote = (name,quality) => ({name,quality,kind:'mp4',url:'https://example.test/'+name+'.mp4'});
const film = (...groups) => ({
  id:'playlist',title:'测试影片',local:true,
  episodes:groups.map((sources,index)=>({title:'clip-'+index+'.mp4',sources}))
});

test('one verified menu file starts directly, but retry and other files still need a probe',async t=>{
  const {play,video,by,requests}=harness(t);
  const a=remote('only',720), b=remote('other',720);
  const movie={...film([a]),local:false};
  const verified={...a,latency:80,mbps:12};
  await play(movie,0,720,{verified});
  assert.equal(video.src,a.url);
  assert.deepEqual(requests,[]);
  video.dispatchEvent(new Event('error'));
  await by('tap').onclick();
  assert.deepEqual(requests,[a.url]);
  await play({...film([b]),local:false},0,720,{verified});
  assert.equal(video.src,b.url);
  assert.deepEqual(requests,[a.url,b.url]);
});

test('a failing source switches to another source at the same quality and time, recording only once',async t=>{
  const {play,video,by,history,requests,selected} = harness(t);
  const a=remote('first',720), b=remote('second',720), lower=remote('lower',360);
  const movie = {...film([a,{...a,url:' '+a.url+' '},b,lower]),local:false,silent:true};
  await play(movie,0,720);
  assert.equal(video.muted,true);
  assert.deepEqual(new Set(requests),new Set([a.url,b.url]));
  assert.match(by('line').textContent,/同档 2 个片源/);
  const first=video.src;
  assert.ok(first===a.url || first===b.url);
  video.currentTime = 26.75;
  video.dispatchEvent(new Event('error'));
  assert.equal(video.src,first===a.url?b.url:a.url);
  assert.equal(video.currentTime,26.75);
  assert.equal(selected(),720);
  assert.deepEqual(history,[[movie.id,0,720]]);
  by('stats').onclick();
  assert.equal(by('metrics').hidden,false);
  const stats=by('metrics').children.map(node=>node.textContent).join(' ');
  assert.match(stats,/已跳过/);
  assert.match(stats,/正在使用/);
  assert.match(stats,/1280 × 720/);
  video.dispatchEvent(new Event('error'));
  assert.equal(by('tap').hidden,false);
  assert.equal(by('download').disabled,true);
  assert.equal(video.src,'');
  assert.equal(video.played.length,2);
  await by('tap').onclick();
  assert.equal(video.currentTime,26.75);
  assert.equal(video.played.length,3);
});

test('switching quality keeps progress, switching episodes preserves quality or picks the highest available',async t=>{
  const {play,by,video,history,selected,requests} = harness(t);
  const movie=film(
    [local('a',720),local('b',360)],
    [local('c',360),local('d',1080)],
    [local('e',720),local('f',1080)]
  );
  await play(movie,0,720);
  assert.equal(by('prev').disabled,true);
  assert.equal(by('next').hidden,false);
  assert.equal(by('episode').children.length,3);
  video.currentTime=15.25;
  await play(movie,0,360);
  assert.equal(video.currentTime,15.25);
  assert.equal(video.src,movie.episodes[0].sources[1].url);
  by('next').onclick();
  assert.equal(by('episode').value,'1');
  assert.equal(selected(),360);
  assert.equal(video.currentTime,0);
  by('episode').change(2);
  assert.equal(selected(),1080);
  assert.equal(video.src,movie.episodes[2].sources[1].url);
  assert.equal(by('next').disabled,true);
  by('prev').onclick();
  assert.equal(selected(),1080);
  assert.equal(by('episode').value,'1');
  assert.deepEqual(history.map(([,i,q])=>[i,q]),[[0,720],[0,360],[1,360],[2,1080],[1,1080]]);
  assert.deepEqual(requests,[]);
});

test('ratio, speed, keyboard controls and history react to media events',async t=>{
  const {play,by,video,history,key} = harness(t);
  const movie=film([local('a',720),local('b',1080)]);
  await play(movie,0,720);
  for (const id of ['prev','next','episodeBox']) assert.equal(by(id).hidden,true);
  for (const ratio of ['crop','wide','classic','cinema','fit']) {
    by('ratio').change(ratio);
    assert.equal(video.dataset.ratio,ratio);
  }
  by('speed').change(1.5);
  assert.equal(video.playbackRate,1.5);
  assert.equal(key('ArrowLeft'),true);
  assert.equal(video.currentTime,0);
  key('ArrowRight');
  assert.equal(video.currentTime,5);
  video.currentTime=89;
  key('ArrowRight');
  assert.equal(video.currentTime,90);
  assert.equal(key('KeyQ'),false);
  key('Space');
  assert.equal(video.paused,true);
  key('Space');
  assert.equal(video.paused,false);
  assert.equal(history.length,1);
  await play(movie,0,1080);
  assert.equal(video.playbackRate,1.5);
});

test('autoplay restriction shows a manual play action, without a premature history entry',async t=>{
  const {play,by,video,history} = harness(t);
  video.blocked=true;
  await play(film([local('a',720)]),0,720);
  assert.equal(by('tap').hidden,false);
  assert.equal(by('loading').hidden,true);
  assert.equal(history.length,0);
  video.blocked=false;
  by('tap').onclick();
  assert.equal(by('tap').hidden,true);
  assert.equal(history.length,1);
});

test('local save reuses its object URL; close detaches listeners and clears the source',async t=>{
  const {play,by,video,dialog,saved,requests,history} = harness(t);
  const movie=film([local('a',720),local('backup',720)]);
  await play(movie,0,720);
  await by('download').onclick();
  assert.deepEqual(saved,[[movie.episodes[0].sources[0].url,'clip-0.mp4']]);
  assert.deepEqual(requests,[]);
  video.dispatchEvent(new Event('waiting'));
  assert.equal(by('loading').hidden,false);
  dialog.querySelector('[data-close]').onclick();
  assert.equal(dialog.open,false);
  assert.equal(video.src,'');
  assert.equal(video.paused,true);
  assert.equal(video.loaded,1);
  assert.equal(by('loading').hidden,true);
  assert.equal(by('download').disabled,true);
  video.dispatchEvent(new Event('error'));
  video.dispatchEvent(new Event('playing'));
  assert.equal(video.src,'');
  assert.equal(history.length,1);
  assert.equal(video.played.length,1);
});

test('closing during a probe aborts outstanding work and cannot start playback afterwards',async t=>{
  const {play,dialog,video,history,by} = harness(t);
  let pending;
  globalThis.fetch = (_, {signal}) => new Promise((resolve,reject)=>{
    pending=signal;
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
  });
  const starting=play({...film([remote('slow',720)]),local:false},0,720);
  assert.equal(pending.aborted,false);
  dialog.close();
  await starting;
  assert.equal(pending.aborted,true);
  assert.equal(video.played.length,0);
  assert.equal(history.length,0);
  assert.equal(by('loading').hidden,true);
});

test('large downloads require confirmation and can be cancelled before any save',async t=>{
  const {play,by,saved,requests} = harness(t);
  const item={...remote('large',1080),bytes:210_000_000};
  await play({...film([item]),local:false},0,1080);
  const button=by('download');
  const previous=requests.length;
  await button.onclick();
  assert.equal(requests.length,previous);
  assert.equal(button.querySelector('span').textContent,'确认下载');
  assert.match(by('line').textContent,/210 MB/);
  let active;
  globalThis.fetch = (_, {signal}) => new Promise((resolve,reject)=>{
    active=signal;
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
  });
  const transfer=button.onclick();
  assert.equal(active.aborted,false);
  await button.onclick();
  await transfer;
  assert.equal(active.aborted,true);
  assert.deepEqual(saved,[]);
  assert.equal(button.querySelector('span').textContent,'下载');
  assert.match(by('line').textContent,/已取消/);
});
