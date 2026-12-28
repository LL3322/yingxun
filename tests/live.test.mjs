import {test} from 'node:test';
import assert from 'node:assert/strict';
import {archive} from '../archive.js';
import {iqiyi} from '../iqiyi.js';
import {checkSource,liveSources,relevant,mergeLive,exactTitle} from '../live.js';
import {filterMovies,firstPlayableEpisode} from '../library.js';

const signal=new AbortController().signal;
const vid=(n,paid=false)=>({itemNumber:n,itemLink:'http://www.iqiyi.com/v_abc'+n+'.html',
  timeLength:5800,is_pay:false,is_vip:paid,play_mode:1});
const doc={siteId:'iqiyi',channelId:'1',contentType:1,episode_type:1,qipu_id:3477,
  albumTitle:'小城之春',releaseDate:'19480901',itemTotalNumber:1,isPurchase:0,videoinfos:[vid(1)]};
const page=docs=>new Response('<script>window.__INITIAL_STATE__='+JSON.stringify({search:{searchResult:{docs}}})+
  ';(function(){throw Error("never run")})();</script>');
const row=(title,year=1948,type='电影',urls=[])=>({id:'local-'+title,title,year,type,urls,aliases:[]});
const file='https://www.iqiyi.com/v_abc1.html';
const film=access=>row('小城之春',1948,'电影',[{url:file,live:true,access}]);
test('live fan-out uses only safe titles, not pasted links or personal identifiers',async t=>{
  const f=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected')});
  for(const q of ['','分享 https://v.qq.com','https：www.qq.com','www.test','mail@example.com','13812345678',
    'BV1Fb4111732','验证码1234','password 1234','123456','1999','a'.repeat(80)]){
    assert.deepEqual(liveSources(q),[]);
    await checkSource({lookup:fetch},q,signal);
  }
  assert.equal(f.mock.callCount(),0);
  assert.equal(liveSources('731').length,3);
  assert.equal(liveSources('小城之春').length,3);
  assert.equal(liveSources('The General').length,4);
});
test('search never executes page scripts and rejects previews, wrong sites and untrusted URLs',async t=>{
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'https://m.iqiyi.com/search.html?key='+encodeURIComponent('小城之春'));
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.cache,'no-store');
    return page([doc,{...doc,siteId:'other'},{...doc,episode_type:2},{...doc,albumTitle:'小城之春预告片'},
      {...doc,videoinfos:[{...vid(1),timeLength:170}]},
      {...doc,videoinfos:[{...vid(1),itemLink:'https://www.iqiyi.com.evil/v_x.html'}]}]);
  });
  const hits=await iqiyi('小城之春',signal);
  assert.equal(hits.length,1);
  assert.equal(hits[0].urls[0].url,file);
  assert.equal(hits[0].urls[0].access,'free');
  assert.equal(filterMovies(hits,{access:'direct'}).length,0);
});
test('pay markers and incomplete permission evidence cannot become free entries',async t=>{
  t.mock.method(globalThis,'fetch',async()=>page([{...doc,videoinfos:[vid(1,true)]},{...doc,paymark:1},
    {...doc,isPurchase:2},{...doc,videoinfos:[{...vid(1),is_pay:undefined}]},
    {...doc,videoinfos:[{...vid(1),itemTitle:'试看'}]},{...doc,videoinfos:[vid(1),vid(1,true)]}]));
  const hits=await iqiyi('小城之春',signal);
  assert.deepEqual(hits.map(x=>x.urls[0].status),['paid','paid','paid','unknown','trial','paid']);
  for(const access of ['free','partial','live','offers','watch','domestic'])assert.deepEqual(filterMovies(hits,{access}),[]);
});
test('check the album, keep gaps, reject paid and mismatched episodes',async t=>{
  const series={...doc,itemTotalNumber:6,channelId:'2',isPurchase:2,videoinfos:[vid(1),vid(2,true)]};
  const epsodelist=[1,2,3,4,5,6].map(order=>({order,effective:order!==4,payMark:order===5?1:0,
    contentType:order===6?2:1,playUrl:vid(order).itemLink}));
  let albumId='3477';
  t.mock.method(globalThis,'fetch',async url=>url.includes('pcw-api')?
    Response.json({code:'A00000',data:{albumId,epsodelist}}):page([series]));
  const [f]=await iqiyi('小城之春',signal);
  assert.equal(f.urls[0].access,'partial');
  assert.deepEqual(f.urls[0].parts.map(([n])=>n),[1,3]);
  albumId='1234';
  const [g]=await iqiyi('小城之春',signal);
  assert.deepEqual(g.urls[0].parts.map(([n])=>n),[1]);
});
test('catalog refresh leaves live URLs visible, updates stale badges and never mutates the catalog',()=>{
  const old={url:file,access:'free'},other={url:'https://example.org/other',access:'public'};
  const before=[row('小城之春',1948,'电影',[old,other]),row('小城之春',2002),row('小城之春',1948,'剧集')];
  const paid=film(undefined);paid.urls[0].status='paid';
  const after=mergeLive(before,[paid,paid],'小城之春');
  assert.equal(after.length,3);
  assert.deepEqual(filterMovies(after,{access:'free'}),[]);
  assert.deepEqual(filterMovies(after,{access:'live'}),[]);
  assert.equal(after.find(x=>x.urls.length).urls.length,2);
  assert.deepEqual(before[0].urls,[old,other]);
  assert.equal(mergeLive([], [film('free')],'小城之春').length,1);
  assert.equal(mergeLive(before,[film('free')],'小城之春').length,3);
});
test('live media adds a quality menu to the matching edition only and keeps the catalog immutable',()=>{
  const old=Object.freeze(row('Sherlock Holmes',1916,'电影',[{url:file}]));
  const remake=row(old.title,1922);
  const online={...row(old.title,1916,'电影',[{url:'https://commons.wikimedia.org/wiki/File:A.webm',live:true,access:'regional'}]),
    id:'online-version',silent:true,caption:'无声版',episodes:[{title:'正片',sources:[{url:'a.webm',quality:1080}]}]};
  const otherCut={...online,urls:[{url:'https://commons.wikimedia.org/wiki/File:B.webm',live:true,access:'regional'}],
    episodes:[{title:'不同剪辑',sources:[{url:'b.webm',quality:360}]}]};
  const entries=mergeLive([remake,old],[online,otherCut],old.title);
  assert.equal(entries.length,2);
  assert.equal(entries[0].id,old.id);
  assert.equal(entries[0].mediaPage,online.urls[0].url);
  assert.equal(entries[0].urls.length,3);
  assert.equal(entries[0].episodes,online.episodes);
  assert.equal(entries[0].silent,true);
  assert.equal(firstPlayableEpisode(entries[1]),-1);
  assert.deepEqual(filterMovies(entries,{access:'direct'}),[entries[0]]);
  assert.equal(firstPlayableEpisode(old),-1);
  assert.deepEqual(old.urls,[{url:file}]);
  const existing={...old,episodes:[{sources:[]},...otherCut.episodes]};
  const [merged]=mergeLive([existing],[online],old.title);
  assert.equal(merged.episodes,existing.episodes);
  assert.equal(firstPlayableEpisode(merged),1);
  assert.equal(merged.mediaPage,undefined);
});
test('older episodes outside the checked page are marked separately, checked paid ones are removed',()=>{
  const proof='https://pcw-api.iqiyi.com/albums/album/avlistinfo?aid=99&page=1&size=100';
  const old={url:file,proof,access:'partial',parts:[[1,file],[2,'two'],[135,'old']],note:'日语版 · 旧目录'};
  const incoming={url:file,proof,live:true,access:'partial',parts:[[1,file]],checked:[1,2],note:'新目录'};
  const [f]=mergeLive([row('动漫',1996,'动漫',[old])],[row('动漫',1996,'动漫',[incoming])],'动漫');
  assert.deepEqual(f.urls[0].parts,[[1,file],[135,'old']]);
  assert.deepEqual([...f.urls[0].oldParts],[135]);
  assert.match(f.urls[0].note,/日语版.*未实时核对/);
});
test('match actual titles, years and catalog aliases without borrowing offers from sequels',()=>{
  const target={...row('航海王',1999,'动漫'),aliases:['海贼王']};
  const v=row('航海王',1999,'动漫'),other=row('航海王',2024);
  assert.deepEqual(relevant([v,other],'海贼王',[target]),[v]);
  assert.deepEqual(relevant([v,other],'航海王 1999',[]),[v]);
  assert.equal(exactTitle('流浪地球')(row('流浪地球2')),false);
  assert.equal(exactTitle('《流浪地球》 2019')(row('流浪地球')),true);
});
test('independent sources tolerate failure and distinguish cancellation, timeout and empty',async()=>{
  const ok={lookup:async()=>[]},fail={lookup:async()=>{throw Error('offline')}};
  const slow={lookup:(_,signal)=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)))};
  await Promise.all([ok,fail,slow].map(x=>checkSource(x,'电影',signal,20)));
  assert.deepEqual([ok.status,fail.status,slow.status],['done','error','timeout']);
  const cancel=new AbortController();
  const stale={lookup:async()=>{cancel.abort();return [film('free')]}};
  await checkSource(stale,'电影',cancel.signal);
  assert.equal(stale.films,undefined);
});
test('Archive search drops restricted, non-film, unlicensed and invalid records',async t=>{
  const item={title:'The General (1926)',identifier:'TheGeneral',year:1926,item_size:90000000,
    format:['MPEG4'],licenseurl:'https://creativecommons.org/publicdomain/mark/1.0/'};
  t.mock.method(globalThis,'fetch',async(url,o)=>{
    assert.equal(new URL(url).hostname,'archive.org');
    assert.equal(o.credentials,'omit');
    return Response.json({response:{docs:[item,{...item,year:2020},{...item,'access-restricted-item':'true'},
      {...item,identifier:'../../bad'},{...item,format:['JPEG']},{...item,title:'Trailer'},
      {...item,licenseurl:'https://invalid.example/creativecommons.org/publicdomain/mark/1.0/'}]}});
  });
  const result=await archive('The General',signal);
  assert.equal(result.length,1);assert.equal(result[0].title,'The General');
  assert.equal(result[0].urls[0].access,'regional');
});
