// node --test yingxun/tests/stream.test.mjs
// The small fixtures are synthetic ISO boxes. No network access.
import test, {afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
import {attachSource, bunnySources, downloadSource, probeSources} from '../stream.js';

const globals = ['fetch','MediaSource','ManagedMediaSource','document','location'];
const saved = globals.map(key=>Object.getOwnPropertyDescriptor(globalThis,key));
afterEach(()=>{
  globals.forEach((name,i)=>{
    if (saved[i]) Object.defineProperty(globalThis,name,saved[i]);
    else delete globalThis[name];
  });
});

const int = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const box = (tag,...payload) => {
  const all = Buffer.concat(payload);
  return Buffer.concat([int(all.length+8),Buffer.from(tag),all]);
};
const init = Buffer.concat([box('ftyp',Buffer.from('isom')),box('moov',Buffer.from('videavc1'))]);
const chunk = n => Buffer.concat([box('styp'),box('sidx'),box('moof'),box('mdat',Buffer.alloc(96,n))]);
const part = url => Number(url.match(/_(\d+)\.m4v$/)[1]);

class FakeVideo extends EventTarget {
  constructor() {
    super();
    this.currentTime=0; this.duration=635; this.paused=false;
    this.videoWidth=1280; this.videoHeight=720;
  }
  pause() { this.paused = true; }
  removeAttribute(name) { if (name === 'src') this.src=''; }
  load() {}
  canPlayType(type) {return type.includes('av01') ? '' : 'probably';}
  set src(value) {this.url=value; if(value)queueMicrotask(()=>this.onloadedmetadata?.());}
  get src() {return this.url;}
}
const fakeBrowser = () => {
  globalThis.location = { href:'https://site.example/library/index.html' };
  globalThis.document = { createElement: () => new FakeVideo() };
  globalThis.MediaSource = class {
    static isTypeSupported(type) { return type.includes('avc1') && !type.includes('640033'); }
  };
};

test('only the four supported independent video representations are listed',()=>{
  const sources = bunnySources();
  assert.deepEqual(sources.map(s=>s.quality),[2160,1080,720,360]);
  for (const s of sources) {
    assert.equal(s.kind,'dash');
    assert.match(s.url,/^https:\/\/dash\.akamaized\.net\/akamai\/bbb_30fps\/.*_0\.m4v$/);
  }
});

test('deduplicate, filter unsupported codecs and failed network responses, measure actual sample bytes',async()=>{
  fakeBrowser();
  const seen=[];
  globalThis.fetch = async (url,{headers,cache})=>{
    seen.push(url);
    assert.equal(cache,'no-store');
    assert.match(headers.Range,/^bytes=0-/);
    if (url.includes('1920x1080')) return new Response('forbidden',{status:403});
    if (url.includes('640x360')) return new Response('<html></html>');
    return new Response(part(url) ? chunk(part(url)) : init, {status:206});
  };
  const sources = bunnySources();
  const found = await probeSources([...sources,...sources],{deep:true});
  assert.deepEqual(found.map(s=>s.quality),[720]);
  assert.equal(seen.length,6);
  assert.ok(seen.every(u=>!u.includes('3840x2160')));
  const [source] = found;
  assert.ok(source.latency >= 0 && source.mbps > 0);
  assert.ok(source.score > 0 && source.score <= 100);
  assert.ok(source.stability > 0 && source.stability <= 1);
});

test('same-site MP4, VP9 and AV1 selection, malformed media and unsafe addresses',async()=>{
  fakeBrowser();
  const hits = [];
  globalThis.fetch = async url => {
    hits.push(url);
    if (url.includes('.webm')) return new Response(Buffer.from([26,69,223,163]));
    return new Response(url.includes('bad') ? 'not video' : init);
  };
  const sources = [
    {kind:'mp4',url:'./movie.mp4'},
    {kind:'mp4',url:'./movie.mp4#t=12'},
    {kind:'mp4',url:'./bad.mp4'},
    {kind:'mp4',url:'javascript:alert(0)'},
    {kind:'webm',url:'https://media.example/video.webm',mime:'video/webm; codecs="vp9"'},
    {kind:'webm',url:'https://media.example/av1.webm',mime:'video/webm; codecs="av01"'}
  ];
  const found = await probeSources(sources);
  assert.equal(found.length,2);
  assert.equal(hits.length,3);
  assert.ok(hits.includes('https://site.example/library/movie.mp4'));
  assert.ok(found.every(s=>s.stability === null));
  const events = [];
  const blob = await downloadSource(sources[0],{onProgress:v=>events.push(v)});
  assert.equal(events.at(0),0);
  assert.equal(events.at(-1),1);
  assert.deepEqual(Buffer.from(await blob.arrayBuffer()),init);
});

test('WebM and MP4 quality counts exclude mismatched frame sizes in both probe modes',async()=>{
  fakeBrowser(); // Metadata reports 1280 × 720 for each URL.
  globalThis.fetch = async url => new Response(url.endsWith('.mp4') ? init : Buffer.from([26,69,223,163]),{status:206});
  const sources = [
    {kind:'mp4',url:'./match.mp4',width:1280,quality:720},
    {kind:'mp4',url:'./aspect.mp4',width:1279,quality:720,displaySize:[1280,720]},
    {kind:'mp4',url:'./wrong-width.mp4',width:1440,quality:720},
    {kind:'mp4',url:'./wrong-height.mp4',width:1280,quality:1080},
    {kind:'webm',url:'./match.webm',width:1280,quality:720},
    {kind:'webm',url:'./aspect.webm',width:1279,quality:720,displaySize:[1280,720]},
    {kind:'webm',url:'./unknown-aspect.webm',width:1279,quality:720},
    {kind:'webm',url:'./mixed.webm',width:1279,quality:720,displaySize:[1280,721]},
    {kind:'webm',url:'./wrong-width.webm',width:1440,quality:720},
    {kind:'webm',url:'./wrong-height.webm',width:1280,quality:1080},
    {kind:'webm',url:'./legacy.webm',quality:720}
  ];
  for (const deep of [false,true]) {
    const hits = [];
    const found = await probeSources(sources,{deep,onHit:s=>hits.push(s)});
    for (const list of [hits,found]) {
      assert.deepEqual(list.map(s=>new URL(s.url).pathname).sort(),
        ['/library/aspect.mp4','/library/aspect.webm','/library/legacy.webm','/library/match.mp4','/library/match.webm']);
    }
  }
});

test('deep probing only reads one native prefix per unopposed quality after URL deduplication',async()=>{
  fakeBrowser();
  const ranges=[];
  globalThis.fetch=async (_,opts)=>{
    ranges.push(opts.headers.Range);
    return new Response(init,{status:206});
  };
  const found=await probeSources([
    {kind:'mp4',url:'./high.mp4',quality:720},
    {kind:'mp4',url:'./high.mp4#t=10',quality:720},
    {kind:'mp4',url:'./low.mp4',quality:360}
  ],{deep:true});
  assert.deepEqual(ranges,['bytes=0-32767','bytes=0-32767']);
  assert.equal(found.length,2);
  assert.ok(found.every(s=>s.stability===null));
});

test('deep native comparisons keep verified files after transient errors but reject invalid or denied data',async()=>{
  fakeBrowser();
  const counts={};
  globalThis.fetch=async url=>{
    const name=new URL(url).pathname.split('/').at(-1);
    const n=counts[name]=(counts[name]||0)+1;
    if (name==='offline' || (name==='interrupted' && n===2)) throw TypeError('connection reset');
    if (name==='unavailable' && n===3) return new Response(null,{status:503});
    if (name==='denied' && n===2) return new Response(null,{status:403});
    if (name==='invalid' && n===2) return new Response('<html>');
    return new Response(init,{status:206});
  };
  const candidates=['good','interrupted','unavailable','denied','invalid','offline']
    .map(name=>({name,kind:'mp4',url:'./'+name,quality:720}));
  const found=await probeSources(candidates,{deep:true});
  assert.deepEqual(counts,{good:3,interrupted:2,unavailable:3,denied:2,invalid:2,offline:1});
  assert.deepEqual(found.map(s=>s.name).sort(),['good','interrupted','unavailable']);
  assert.ok(found.find(s=>s.name==='good').stability>0);
  assert.ok(found.filter(s=>s.name!=='good').every(s=>s.stability===null));
});

test('later DASH probes stay mandatory and aborting an optional native sample cancels all results',async()=>{
  fakeBrowser();
  globalThis.fetch=async url=>{
    const n=part(url);
    if (n===51) throw TypeError('connection reset');
    return new Response(n?chunk(n):init,{status:206});
  };
  assert.deepEqual(await probeSources([bunnySources()[2]],{deep:true}),[]);
  const ctl=new AbortController();
  const hits=[];
  let calls=0;
  globalThis.fetch=async ()=>{
    if (++calls===3) {
      ctl.abort();
      throw TypeError('connection reset');
    }
    return new Response(init,{status:206});
  };
  const sources=['a','b'].map(name=>({kind:'mp4',url:'./'+name,quality:720}));
  await assert.rejects(probeSources(sources,{signal:ctl.signal,deep:true,onHit:s=>hits.push(s)}),{name:'AbortError'});
  assert.deepEqual(hits,[]);
});

test('aborted measurements and downloads do not report successful results',async()=>{
  fakeBrowser();
  const ctl = new AbortController();
  const signal = ctl.signal;
  globalThis.fetch = async (url,{signal}) => new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason));
  });
  const active = probeSources(bunnySources(),{signal});
  ctl.abort();
  await assert.rejects(active,{name:'AbortError'});
  await assert.rejects(downloadSource(bunnySources()[2],{signal}),{name:'AbortError'});
});

test('local object URL ownership remains with the caller, including after cleanup',async()=>{
  fakeBrowser();
  const url=URL.createObjectURL(new Blob([init],{type:'video/mp4'}));
  try {
    const source={kind:'local',url};
    const v=new FakeVideo();
    const dispose=attachSource(v,source,{start:99});
    assert.equal(v.src,url);
    v.dispatchEvent(new Event('loadedmetadata'));
    assert.equal(v.currentTime,99);
    dispose(); dispose();
    assert.equal(v.src,'');
    const data=await downloadSource(source);
    assert.equal(data.size,init.length);
  } finally {URL.revokeObjectURL(url);}
});

test('managed video-only streaming starts and seeks to a different four-second fragment',async()=>{
  const seen = [];
  let source;
  class FakeBuffer extends EventTarget {
    buffered = {length:0};
    appendBuffer(data) {
      const n = data.at(-1);
      if (n && n<=159) this.buffered={length:1,start:()=>4*(n-1),end:()=>4*n};
      queueMicrotask(()=>this.dispatchEvent(new Event('updateend')));
    }
    remove() {
      this.buffered = {length:0};
      queueMicrotask(()=>this.dispatchEvent(new Event('updateend')));
    }
  }
  globalThis.ManagedMediaSource=class extends Blob {
    constructor(){
      super();
      source=this; this.readyState='open';
      this.emitter = new EventTarget();
    }
    static isTypeSupported(){return true;}
    addSourceBuffer(){return new FakeBuffer();}
    addEventListener(...args){this.emitter.addEventListener(...args);}
    removeEventListener(...args){this.emitter.removeEventListener(...args);}
  };
  globalThis.fetch = async url => {
    const n=part(url);
    seen.push(n);
    return new Response(n?chunk(n):init);
  };
  const v = new FakeVideo();
  v.disableRemotePlayback=false;
  v.paused=true;
  const errors=[];
  const close=attachSource(v,bunnySources()[2],{start:68,onError:e=>errors.push(e)});
  assert.equal(v.disableRemotePlayback,true);
  source.emitter.dispatchEvent(new Event('sourceopen'));
  await sleep(40);
  v.dispatchEvent(new Event('loadedmetadata'));
  assert.deepEqual(seen,[0,18]);
  v.currentTime=122;
  v.dispatchEvent(new Event('seeking'));
  await sleep(40);
  close();
  assert.equal(v.disableRemotePlayback,false);
  assert.deepEqual(errors,[]);
  assert.deepEqual(seen,[0,18,31]);
});

const cache = new URL('../../cinema/cache/',import.meta.url);
test('optional local full-length DASH to indexed MP4 check', {
  skip:!Array.from({length:160},(_,i)=>existsSync(new URL('720-'+i+'.m4v',cache))).every(Boolean)
}, async()=>{
  globalThis.fetch=async url=>new Response(await readFile(new URL('720-'+part(url)+'.m4v',cache)));
  let last=0;
  const blob=await downloadSource(bunnySources()[2],{onProgress:v=>{
    assert.ok(v>=last && v<=1);
    last=v;
  }});
  assert.equal(last,1);
  assert.equal(blob.size,312562554);
  const head=Buffer.from(await blob.slice(0,80000).arrayBuffer());
  const n=head.indexOf('stsz');
  assert.ok(n>0);
  assert.equal(head.readUInt32BE(n+12),19037);
  assert.ok(head.indexOf('stco') < head.indexOf('mdat'));
});
