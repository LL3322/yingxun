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

test("one anonymous metadata search yields only links when there is no track evidence", async t=>{
  const {signal} = new AbortController();
  const request = t.mock.method(globalThis,"fetch",async (url,options)=>{
    const u = new URL(url);
    assert.equal(u.origin+u.pathname,"https://commons.wikimedia.org/w/api.php");
    assert.equal(u.searchParams.get("origin"),"*");
    assert.equal(u.searchParams.get("gsrnamespace"),"6");
    assert.equal(u.searchParams.get("gsrsearch"),'filetype:video filesize:>10000 intitle:"小城之春"');
    assert.equal(u.searchParams.get("iiprop"),"url|size|mime|metadata|extmetadata");
    assert.equal(u.searchParams.get("iiextmetadatafilter"),"LicenseShortName|Categories|Restrictions|Copyrighted|AttributionRequired");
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

const entries = obj => Object.entries(obj).map(([name,value])=>({name,value}));
const filmUrl = "https://upload.wikimedia.org/wikipedia/commons/9/9f/Sherlock_Holmes_%281916%29.webm";
function silent({url=filmUrl+"?utm_campaign=imageinfo",info={},meta={},track={},ext={},video={}}={}) {
  const size=1702012262, duration=6856.015;
  const stream = {dataformat:"V_VP9",resolution_x:1440,resolution_y:1080,
    display_unit:"pixels",display_x:1440,display_y:1080,...track};
  const metadata = entries({GETID3_VERSION:"1.9.21-202109171300",filesize:size,playtime_seconds:duration,
    fileformat:"webm",mime_type:"video/webm",video:entries({...stream,bitrate:8*size/duration,
      streams:[{name:"4789467268a1e585",value:entries(stream)}],...video}),...meta});
  const row = page({title:"Sherlock Holmes (1916).webm",categories:"Silent films videos|Videos of films from 1916",
    width:1440,duration,size,url,metadata,...info});
  Object.assign(row.imageinfo[0].extmetadata,{Restrictions:{value:""},Copyrighted:{value:"False"},
    AttributionRequired:{value:"false"},...ext});
  return row;
}

test("a complete video-only Commons track becomes a candidate without fetching media", async t=>{
  const request = t.mock.method(globalThis,"fetch",async ()=>results([silent()]));
  const [film] = await commons("Sherlock Holmes 1916");
  assert.equal(request.mock.callCount(),1);
  assert.equal(film.title,"Sherlock Holmes");
  assert.equal(film.year,1916);
  assert.equal(film.silent,true);
  assert.equal(film.caption,"无声版 · 约 114 分钟");
  assert.match(film.urls[0].url,/\/wiki\/File:Sherlock_Holmes_\(1916\)\.webm$/);
  assert.deepEqual(film.episodes,[{title:"正片",sources:[{
    kind:"webm",name:"Wikimedia 原片",mime:'video/webm; codecs="vp9"',width:1440,quality:1080,
    bytes:1702012262,bitrate:1986008,url:filmUrl
  }]}]);
});

test("uses the stream's coded size and preserves a verified non-square pixel display pair", async t=>{
  t.mock.method(globalThis,"fetch",async ()=>results([silent({
    info:{width:501,height:360,license:"CC0"},
    track:{resolution_x:500,resolution_y:360,display_x:501,display_y:360,dataformat:"vp8"}
  })]));
  const [film] = await commons("Sherlock Holmes");
  const src = film.episodes[0].sources[0];
  assert.deepEqual([src.width,src.quality,src.displaySize],[500,360,[501,360]]);
});

test("rejects soundtrack editions, incomplete metadata, inconsistent rights and unrelated URLs as player sources", async t=>{
  const cases = [
    {meta:{audio:entries({dataformat:"A_OPUS"})}}, {meta:{audio:[]}}, {meta:{error:["partial metadata"]}},
    {info:{metadata:null}}, {video:{streams:[]}}, {video:{bitrate:192000}}, {meta:{filesize:100}},
    {track:{dataformat:"unknown"}}, {track:{display_y:100}}, {track:{resolution_y:0}},
    {ext:{Restrictions:{value:"restriction"}}}, {ext:{AttributionRequired:{value:"true"}}},
    {info:{license:"CC BY-SA 4.0"}}, {ext:{Copyrighted:{value:"True"}}},
    {url:filmUrl.replace("https:","http:")}, {url:filmUrl.replace(".org/",".org.example.org/")},
    {url:filmUrl.replace("upload","name@upload")}, {url:filmUrl.replace("Sherlock","Different")},
    {url:filmUrl.replace("/9/9f/","/9/9f/../")}, {url:filmUrl.replace("Holmes","%fa")}
  ];
  t.mock.method(globalThis,"fetch",async ()=>results([silent(cases.shift())]));
  while (cases.length) {
    const [row] = await commons("Sherlock Holmes");
    assert.equal(row.episodes,undefined);
    assert.equal(row.silent,undefined);
    assert.equal(row.urls[0].name,"维基共享资源");
  }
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
