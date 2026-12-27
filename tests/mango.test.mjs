import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mango} from '../mango.js';

const search='https://mobileso.bz.mgtv.com/pc/suggest/v1?src=mgtv&q=';
const info='https://mobile-thor.api.mgtv.com/v1/vod/info?src=mgtv&platform=4&clipId=';
const title='海边小城';
const pick={title,type:3,url:'//www.mgtv.com/b/17/100.html?fpa=se'};
const feature={clipId:'17',videoId:'100',serialno:'1',title,isIntact:1,
  rbTitle:'02:09:32',vipMark:0,cornerLabelStyle:{font:'正片'}};

function directory(rows=[feature],override={}){
  return {info:{clip:{clipId:'17',clipName:title,serialCount:'1',kind:'剧情/喜剧'},
      video:{videoId:'100',isIntact:'1'},pay:'0',fstlvlTypeId:'3',...override},
    template:{modules:[
      {clipInfo:{releaseTime:'2024-02-10 00:00:00',area:'内地'}},
      {media:{filters:[{contentType:'feature',list:rows},{contentType:'trailer',list:[feature]}]}}
    ]}};
}
function setup(t,suggest,respond){
  const calls=[];
  const {signal}=new AbortController();
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push(url);
    assert.deepEqual(options,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',signal});
    const data=url.startsWith(search)?{suggest}:respond(url);
    return Response.json({code:200,data});
  });
  return {calls,lookup:(q=title)=>mango(q,signal)};
}

test('Mango verifies only two closest unique albums and constructs canonical watch URLs',async t=>{
  const {lookup,calls}=setup(t,[
    {type:3,title:title+'3(上)',url:'//www.mgtv.com/b/19/801.html?fpa=se'},
    {type:1,title:title+'2',cid:18},pick,{type:1,title,cid:17}
  ],url=>url===info+'17'?directory():directory([],{video:{isIntact:'3',videoId:'801'}}));
  const films=await lookup();
  assert.deepEqual(calls,[search+encodeURIComponent(title),info+'17',info+'18']);
  assert.equal(films.length,1);
  const [film]=films,[link]=film.urls;
  assert.deepEqual([film.id,film.type,film.year,film.region],['mg-live-17','电影',2024,'中国大陆']);
  assert.equal(link.url,'https://www.mgtv.com/b/17/100.html');
  assert.equal(link.proof,link.url);
  assert.equal(link.access,'free');
  assert.equal(link.live,true);
  assert.match(link.note,/02:09:32/);
});

test('Mango rejects preview, short, mismatched or non-feature records',async t=>{
  let payload;
  const {lookup}=setup(t,[pick],()=>payload);
  for(const change of [{isIntact:3},{videoId:'102'},{clipId:'18'},{rbTitle:'00:11:22'},
    {title:'海边小城花絮'},{videoId:'100?open=1'},{rbTitle:'01:99:45'}]){
    payload=directory([{...feature,...change}]);
    assert.deepEqual(await lookup(),[]);
  }
  payload=directory([]);
  assert.deepEqual(await lookup(),[]);
});

test('Mango never marks conflicting, paid or unknown permissions as free',async t=>{
  let payload;
  const {lookup}=setup(t,[pick],()=>payload);
  for(const [response,status] of [
    [directory([feature],{pay:'1'}),'paid'],
    [directory([{...feature,vipMark:1}]),'paid'],
    [directory([{...feature,cornerLabelStyle:{font:'VIP'}}]),'paid'],
    [directory([{...feature,cornerLabelStyle:{font:'试看'}}]),'trial'],
    [directory([{...feature,vipMark:undefined}]),'unknown'],
    [directory([feature,{...feature,vipMark:1}]),'unknown']
  ]){
    payload=response;
    const [film]=await lookup();
    assert.equal(film.urls[0].status,status);
    assert.equal(film.urls[0].access,undefined);
  }
});

test('Mango lists only intact, numbered series episodes explicitly marked free',async t=>{
  const episode=(n,options={})=>({...feature,videoId:String(99+n),serialno:String(n),
    rbTitle:'第'+n+'集',cornerLabelStyle:null,...options});
  const {lookup}=setup(t,[pick],()=>directory([
    episode(1),episode(2,{vipMark:1}),episode(3),episode(4,{isIntact:3}),
    episode(5,{rbTitle:'第3集'}),episode(6,{clipId:'18'}),episode(7)
  ],{fstlvlTypeId:'50',clip:{clipId:'17',clipName:title,serialCount:'6'}}));
  const [film]=await lookup();
  const [link]=film.urls;
  assert.equal(film.type,'动漫');
  assert.equal(link.access,'partial');
  assert.deepEqual(link.parts,[[1,'https://www.mgtv.com/b/17/100.html'],[3,'https://www.mgtv.com/b/17/102.html']]);
});

test('Mango does not fetch arbitrary URLs, invalid IDs or raw shared links',async t=>{
  const {lookup,calls}=setup(t,[{...pick,url:'//www.mgtv.com.example/b/17/100.html'},
    {...pick,url:'//www.mgtv.com/b/17/100.html?redirect=https://example.org'},
    {type:1,title,cid:0},{type:1,title,cid:'100&extra=a'},{...pick,title:title+'速看版'}]);
  assert.deepEqual(await lookup('https://example.org/path'),[]);
  assert.deepEqual(await lookup(),[]);
  assert.deepEqual(calls,[search+encodeURIComponent(title)]);
});

test('Mango distinguishes malformed responses and lookup errors from zero matches',async t=>{
  const rows=[];
  const {lookup}=setup(t,rows,()=>({}));
  assert.deepEqual(await lookup(),[]);
  rows.push(pick);
  await assert.rejects(lookup(),/目录格式/);
  globalThis.fetch.mock.mockImplementation(async()=>Response.json({code:200,data:{}}));
  await assert.rejects(lookup(),/目录格式/);
  globalThis.fetch.mock.mockImplementation(async()=>new Response(null,{status:503}));
  await assert.rejects(lookup(),/暂不可用/);
});
