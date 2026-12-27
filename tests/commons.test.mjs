import {test} from "node:test";
import assert from "node:assert/strict";
import {commons} from "../commons.js";

function page({title="《小城之春》1948年.webm", license="Public domain",
  categories="PD China|Videos of films in Chinese from 1948", ...info}={}) {
  return {pageid:199927046,ns:6,title:"File:"+title,imageinfo:[{
    width:1920,height:1080,duration:5558.108,mime:"video/webm",...info,
    extmetadata:{LicenseShortName:{value:license},Categories:{value:categories}}
  }]};
}
const response = body => new Response(JSON.stringify(body),{headers:{"Content-Type":"application/json"}});
const results = pages => response({batchcomplete:true,query:{pages}});

test("one anonymous metadata search yields only external Commons pages", async t=>{
  const {signal} = new AbortController();
  const request = t.mock.method(globalThis,"fetch",async (url,options)=>{
    const u = new URL(url);
    assert.equal(u.origin+u.pathname,"https://commons.wikimedia.org/w/api.php");
    assert.equal(u.searchParams.get("origin"),"*");
    assert.equal(u.searchParams.get("gsrnamespace"),"6");
    assert.equal(u.searchParams.get("gsrsearch"),'filetype:video filesize:>10000 intitle:"小城之春"');
    assert.equal(u.searchParams.get("iiprop"),"size|mime|extmetadata");
    assert.deepEqual(options,{credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store",redirect:"error",signal});
    return results([
      {...page({title:"Spring in a Small Town (小城之春).webm",width:640,height:480}),pageid:186672660},
      page({url:"https://example.com/file.webm",descriptionurl:"https://example.com/"})
    ]);
  });
  const rows = await commons("小城之春 1948",signal);
  assert.equal(request.mock.callCount(),1);
  const url = "https://commons.wikimedia.org/wiki/File:"+encodeURIComponent("《小城之春》1948年.webm");
  assert.deepEqual(rows[0],{
    id:"commons-199927046",title:"小城之春",year:1948,type:"电影",region:"其他",genres:[],aliases:[],
    urls:[{name:"维基共享资源",access:"regional",area:"部分地区",url,proof:url,
      note:"1920×1080 · 约 93 分钟 · 页面标注 Public domain",live:true}]
  });
  assert.equal(rows[1].title,"小城之春");
  assert.deepEqual(rows[1].aliases,["Spring in a Small Town"]);
  assert.equal(rows[1].year,1948);
});

test("uses measured dimensions from metadata, original film years and explicit short-film categories",async t=>{
  t.mock.method(globalThis,"fetch",async ()=>results([
    page({title:"铁扇公主(1941) 中国第一部长篇有声动画片 1080P.webm",width:624,height:480,
      categories:"Videos of films in Chinese from 1941|Black and white animated films videos"}),
    page({title:"Nosferatu (1922) 1995 restoration.webm",categories:"Silent films videos",license:"CC0"}),
    page({title:"Big Buck Bunny 4K.webm",duration:634.55,license:"CC BY 3.0",categories:"Videos of short films from 2008"})
  ]));
  const rows = await commons("片名");
  assert.deepEqual(rows.map(r=>[r.title,r.type,r.year]),[
    ["Nosferatu","电影",1922],["Big Buck Bunny","短片",2008],["铁扇公主","动画电影",1941]
  ]);
  assert.match(rows[2].urls[0].note,/624×480/);
  assert.doesNotMatch(rows[2].urls[0].note,/1080/);
});

test("skips unrelated videos, previews, disputed or unverified licenses and bad file fields",async t=>{
  const bad = [
    page({categories:"Videos from China"}),page({title:"小城之春 预告片.webm"}),
    page({title:"Nosferatu Trailer.webm"}),page({duration:2399}),
    page({duration:20,categories:"Videos of short films from 1948"}),
    page({categories:"Videos of films from 1948|License review needed (video)"}),
    page({license:""}),page({license:"CC BY-NC 3.0"}),page({license:"Public domain<script>"}),
    page({height:0}),page({mime:"audio/ogg"}),page({title:"../外部.webm"}),
    page({duration:"5558"}),page({title:"<img>.webm"}),page({title:"预告.jpg"}),
    {...page(),ns:0},{...page(),pageid:"19"},null
  ];
  t.mock.method(globalThis,"fetch",async ()=>results(bad.splice(0,10)));
  while (bad.length) assert.deepEqual(await commons("外部"),[]);
});

test("distinguishes an empty result from malformed, failed and cancelled searches",async t=>{
  const replies = [response({batchcomplete:true}),results([]),response({}),response({query:{pages:{}}}),
    response({error:{code:"badrequest"},batchcomplete:true}),new Response(null,{status:503})];
  t.mock.method(globalThis,"fetch",async (_,options)=>{
    options.signal?.throwIfAborted();
    return replies.shift();
  });
  assert.deepEqual(await commons("不存在"),[]);
  assert.deepEqual(await commons("不存在"),[]);
  while (replies.length) await assert.rejects(commons("失败"),/维基共享资源/);
  await assert.rejects(commons("取消",AbortSignal.abort()),{name:"AbortError"});
});
