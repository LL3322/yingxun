import {test} from 'node:test';
import assert from 'node:assert/strict';
import {searchOnline,titleOnly} from '../catalog.js';
import {filterMovies,firstPlayableEpisode} from '../library.js';
import {mergeLive} from '../live.js';
import {alternateNames,alternateSources,editionHits,hasSource,recoveryTarget} from '../recovery.js';

const film=(overrides={})=>({
  id:'wd-Q155653',title:'千与千寻',year:2001,type:'动画电影',region:'日本',aliases:[],
  urls:[{name:'Wikidata',url:'https://www.wikidata.org/wiki/Q155653'}],...overrides
});
const target=()=>{
  const f=film();
  return recoveryTarget([f],[f],f.title);
};
const signal=new AbortController().signal;
const offer={url:'https://example.org/watch',access:'regional',area:'美国'};
const episodes=[{title:'正片',sources:[{url:'test.webm',quality:720}]}];

test('metadata lookup drops the year from requests but filters the returned editions by it',async t=>{
  const phrases=[];
  const bangumi=Promise.withResolvers();
  const early=Promise.withResolvers();
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if(new URL(url).hostname==='api.bgm.tv'){
      phrases.push(JSON.parse(options.body).keyword);
      return bangumi.promise;
    }
    phrases.push(new URL(url).searchParams.get('search'));
    const record={id:'Q155653',label:'千与千寻',description:'2001年日本动画电影',
      match:{type:'alias',text:'神隐少女'}};
    return Response.json({search:[record,{...record,id:'Q42',description:'2019年日本动画电影'},
      {...record,id:'Q43',label:'无关作品',match:{type:'description',text:'神隐少女'}}]});
  });
  const query='《神隐少女》 ２００１';
  assert.equal(titleOnly(query),'神隐少女');
  assert.equal(titleOnly('神隐少女（2001）'),'神隐少女');
  assert.equal(titleOnly('银翼杀手2049'),'银翼杀手2049');
  const pending=searchOnline(query,{onWikidata:early.resolve});
  const first=await early.promise;
  assert.deepEqual(first.map(f=>f.id),['wd-Q155653']);
  assert.equal(recoveryTarget(first,first,query).film.title,'千与千寻');
  bangumi.resolve(Response.json({data:[{id:311,type:2,date:'2001-07-20',platform:'剧场版',
    name_cn:'千与千寻',name:'千と千尋の神隠し'}]}));
  const rows=await pending;
  assert.deepEqual(new Set(phrases),new Set(['神隐少女']));
  assert.equal(rows.length,1);
  assert.deepEqual(new Set(rows[0].aliases),new Set(['千と千尋の神隠し','神隐少女']));
  assert.equal(hasSource(rows[0]),false);
});

test('ambiguous titles require an edition, and catalog keywords alone cannot start a lookup',()=>{
  const a=film({aliases:['宫崎骏']}),b=film({id:'remake',year:2020});
  assert.equal(recoveryTarget([a,b],[],a.title),undefined);
  assert.equal(recoveryTarget([a,b],[],a.title,b).film,b);
  assert.equal(recoveryTarget([a],[],'宫崎骏'),undefined);
  assert.equal(recoveryTarget([a],[film({aliases:['神隐少女'],year:2019})],'神隐少女'),undefined);
  for(const item of [film({year:null}),film({local:true}),film({urls:[offer]}),film({episodes})]){
    assert.equal(recoveryTarget([item],[],item.title),undefined);
  }
});

test('trusted entity labels are cleaned, deduplicated and bounded by language',async t=>{
  const row=target();
  const f=t.mock.method(globalThis,'fetch',async()=>Response.json({entities:{Q155653:{
    id:'Q155653',labels:{en:{value:'Spirited Away'},ja:{value:'千と千尋の神隠し'},
      zh:{value:'千与千寻'},'zh-hans':{value:'神隐少女'},'zh-tw':{value:'神隱少女'}},
    aliases:{zh:[{value:'SPIRITED AWAY'},{value:'https://example.org'},{value:'验证码1234'}]}
  }}}));
  row.names=await alternateNames(row,'千与千寻 2001',signal);
  const [url,opts]=f.mock.calls[0].arguments;
  assert.equal(new URL(url).origin,'https://www.wikidata.org');
  assert.equal(new URL(url).searchParams.get('ids'),'Q155653');
  assert.equal(opts.credentials,'omit');
  assert.equal(opts.redirect,'error');
  assert.equal(opts.referrerPolicy,'no-referrer');
  assert.deepEqual(new Set(row.names),new Set(['Spirited Away','千と千尋の神隠し','神隐少女','神隱少女']));
  assert.equal(row.names.length,4);
  const queries=alternateSources(row);
  assert.deepEqual(new Set(queries.map(s=>s.alias)),new Set(['Spirited Away','千と千尋の神隠し','神隐少女']));
  assert.ok(queries.every(s=>s.status==='pending'&&!s.films.length));
});

test('match primary titles only, keeping remakes, series, other countries and local files separate',()=>{
  const row=target();
  row.names=['Spirited Away'];
  const original=Object.freeze(film({title:'Spirited Away',id:'catalog',urls:[offer]}));
  const candidates=[original,...[{year:2002},{year:null},{type:'动漫'},{region:'美国'},
    {local:true},{title:'Spirited Away II'},{title:'Other',aliases:['Spirited Away']},
    {urls:[{url:'https://example.org/info'}]}].map(o=>({...original,...o}))];
  const hits=editionHits(candidates,row);
  assert.equal(hits.length,1);
  assert.equal(hits[0].title,row.film.title);
  assert.equal(hits[0].matchedTitle,original.title);
  const [merged]=mergeLive([row.film],hits,row.film.title);
  assert.equal(merged.id,row.film.id);
  assert.equal(hasSource(merged),true);
  assert.deepEqual(filterMovies([merged],{access:'regional'}),[merged]);
  assert.equal(firstPlayableEpisode(merged),-1);
  assert.equal(hasSource(row.film),false);
  assert.equal(original.title,'Spirited Away');
});

test('live permission updates can retract a stale offer but only actual media enables playback',()=>{
  const row=target();
  row.names=['Spirited Away'];
  const old=film({id:'catalog',title:row.names[0],urls:[offer]});
  for(const status of ['paid','trial','unknown']){
    const latest=film({id:'online',title:old.title,urls:[{url:offer.url,live:true,status}]});
    const hits=editionHits([old,latest],row);
    const [merged]=mergeLive([row.film],hits,row.film.title);
    assert.equal(merged.urls.find(u=>u.url===offer.url).status,status);
    assert.equal(hasSource(merged),false);
    assert.equal(firstPlayableEpisode(merged),-1);
  }
  const direct=film({id:'media',title:old.title,urls:[{...offer,live:true}],episodes});
  const [merged]=mergeLive([row.film],editionHits([direct],row),row.film.title);
  assert.equal(firstPlayableEpisode(merged),0);
  assert.equal(merged.episodes,episodes);
  assert.equal(merged.mediaPage,offer.url);
});

test('failed or mismatched entity responses keep only aliases from existing metadata',async t=>{
  const f=t.mock.method(globalThis,'fetch');
  for(const response of [new Response(null,{status:503}),Response.json({entities:{Q155653:{
    id:'Q42',labels:{en:{value:'Unrelated'}}}}})]){
    f.mock.mockImplementation(async()=>response);
    const row=target();
    row.metadata.aliases=['千と千尋の神隠し'];
    assert.deepEqual(await alternateNames(row,row.film.title,signal),row.metadata.aliases);
    assert.equal(row.nameError,true);
  }
  f.mock.resetCalls();
  const row=target();
  row.metadata.urls=[{url:'https://www.wikidata.org.evil/wiki/Q155653'}];
  assert.deepEqual(await alternateNames(row,row.film.title,signal),[]);
  assert.equal(f.mock.callCount(),0);
});

test('cancelling an in-flight label lookup does not surface an error for the new search',async t=>{
  await assert.rejects(alternateNames({film:film()},'千与千寻',AbortSignal.abort()),{name:'AbortError'});
  const controller=new AbortController();
  t.mock.method(globalThis,'fetch',(_,options)=>new Promise((_,reject)=>{
    options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true});
  }));
  const row=target();
  const pending=alternateNames(row,row.film.title,controller.signal);
  controller.abort();
  await assert.rejects(pending,{name:'AbortError'});
  assert.ok(!row.nameError);
});
