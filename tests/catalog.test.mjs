import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {loadCatalog,loadSupplements,parseCatalog,parseSupplement,searchMovies,searchOnline,linkedPart} from "../catalog.js";
import {builtin,filterMovies,mergeFilms,sourceGroups} from "../library.js";

const raw = JSON.parse(await readFile(new URL("../films.json",import.meta.url),"utf8"));
const core=parseCatalog(structuredClone(raw));
const packs=await Promise.all(["world","extra"].map(async name=>
  JSON.parse(await readFile(new URL("../"+name+".json",import.meta.url),"utf8"))));
const data=core.concat(...packs.map(parseSupplement));
const reply = body => new Response(JSON.stringify(body), {headers:{"Content-Type":"application/json"}});
test("fast initial batch is a subset of the catalog with the original links and episodes",async t=>{
  const bytes=await readFile(new URL("../preview.json",import.meta.url));
  const preview=JSON.parse(bytes);
  assert.ok(bytes.length<500000);
  const popular=JSON.parse(await readFile(new URL("popular.json",import.meta.url)));
  const names=new Set(popular.map(([, ,title,year])=>title+"|"+year));
  assert.deepEqual(preview,raw.filter((f,i)=>i<500 || f.episodes || names.has(f.title+"|"+f.year)));
  t.mock.method(globalThis,"fetch",async (url,options)=>{
    assert.ok(url.pathname.endsWith("/preview.json"));
    assert.equal(options.priority,"high");
    return reply(preview);
  });
  const first=await loadCatalog(true);
  assert.ok(searchMovies(first,"流浪地球2 2023")[0].urls.some(u=>u.access==="free"));
  assert.equal(filterMovies(first,{access:"direct"}).length,filterMovies(core,{access:"direct"}).length);
});
test("independent supplemental catalogs survive a missing file without upgrading links to playback",async t=>{
  const payload={providers:[["A","regional","日本","https://example.org/",""]],
    rows:[["remote-1","测试",null,"短片","日本",0,0,[[0,"film","公开放映"]]]]};
  t.mock.method(globalThis,"fetch",async(url,{credentials})=>{
    assert.equal(credentials,"omit");
    return url.pathname.endsWith("/extra.json") ? new Response(null,{status:503}) : reply(payload);
  });
  const {films,incomplete}=await loadSupplements();
  assert.equal(incomplete,true);
  assert.deepEqual(films,parseSupplement(payload));
  assert.equal(films[0].urls[0].proof,"https://example.org/film");
  assert.deepEqual(filterMovies(films,{access:"direct"}),[]);
  assert.deepEqual(filterMovies(films,{year:"old"}),[]);
  assert.deepEqual(filterMovies(films,{access:"domestic"}),[]);
});
test("work counts include only actual external offers and keep borrowing separate",()=>{
  const works=filterMovies(data,{access:"offers"});
  assert.equal(works.length,data.filter(f=>f.urls.some(u=>u.access)).length);
  assert.ok(works.length>=100000);
  const nonLibrary=filterMovies(works,{access:"watch"});
  assert.ok(nonLibrary.length>=100000);
  assert.equal(nonLibrary.length,works.filter(f=>f.urls.some(u=>
    ["free","public","partial","regional"].includes(u.access))).length);
  assert.equal(new Set(works.map(f=>JSON.stringify([f.title,f.year,f.type]))).size,works.length);
  const onlyLibrary=works.filter(f=>f.urls.every(u=>u.access==="library"));
  assert.ok(onlyLibrary.length>1000);
  for (const access of ["domestic","direct","free","regional","watch"])
    assert.equal(filterMovies(onlyLibrary,{access}).length,0);
  const idURL="https://www.hoopladigital.com/movie/full-river-red/18643549?source=share";
  assert.deepEqual(searchMovies(works,idURL).map(f=>f.title),["满江红"]);
  const film=searchMovies(works,"流浪地球2 2023")[0];
  assert.ok(film.urls.some(u=>u.name==="芒果TV" && u.access==="free" && u.note.includes("02:53:12")));
  assert.equal(filterMovies([film],{access:"direct"}).length,0);
});
test("Tubi catalog entries point to titles, not episodes, search or preview clips",()=>{
  const rows=data.flatMap(f=>f.urls).filter(u=>u.name==="Tubi" && u.access);
  assert.ok(rows.length>10000);
  assert.equal(new Set(rows.map(u=>u.url.split("/").slice(0,5).join("/"))).size,rows.length);
  assert.deepEqual(searchMovies(data,"https://tubitv.com/movies/100010511?ref=link").map(f=>f.title),["罗小黑战记"]);
  for (const u of rows) {
    assert.equal(u.access,"regional");
    assert.match(u.url,/^https:\/\/tubitv\.com\/(?:movies|series)\/\d+\/[\w-]+$/);
  }
});
test("FunTV identifiers and MangoTV compact lists preserve the selected episode",()=>{
  for(const name of ["风行网","芒果TV"]){
    const series=core.find(f=>f.urls.some(u=>u.name===name && u.parts?.length>2));
    const link=series.urls.find(u=>u.name===name && u.parts?.length>2);
    const [n,url]=link.parts.at(-1);
    const pasted=url+(url.includes("?")?"&":"?")+"share=1";
    assert.deepEqual(searchMovies(data,pasted),[series]);
    assert.equal(linkedPart(link,pasted)[0],n);
    if(name==="风行网"){
      assert.deepEqual(searchMovies(core,pasted+"&mid=1"),[]);
      assert.deepEqual(searchMovies(core,pasted+"&eid=1"),[]);
      assert.deepEqual(searchMovies(core,link.proof),[series]);
      assert.deepEqual(searchMovies(core,"https://www.fun.tv/mediapage"),[]);
    }
  }
});
test("independent shorts, reruns and alternate language films keep their real identity",()=>{
  const movie=(title,year)=>data.find(f=>f.title===title && f.year===year);
  const classic=movie("大闹天宫",1961);
  assert.ok(classic.urls.some(u=>u.name==="乐视"));
  assert.ok(classic.urls.some(u=>u.name==="芒果TV"));
  assert.ok(!movie("大闹天宫",1964));
  assert.ok(!movie("天外魔花",1956).urls.some(u=>u.url.includes("/sleep-no-more")));
  assert.ok(movie("Sleep No More",2022).urls.some(u=>u.url.includes("/sleep-no-more")));
  for(const f of data){
    for(const u of f.urls){
      if(["Film Shortage","Short of the Week"].includes(u.name)){
        assert.equal(f.type,"短片",u.url);
        assert.match(u.note,/Vimeo|YouTube/);
      }
    }
  }
});
test("the original 200 popular searches use exact title, year and format, never metadata alone",async()=>{
  const sample=JSON.parse(await readFile(new URL("popular.json",import.meta.url),"utf8"));
  assert.equal(sample.length,200);
  assert.equal(new Set(sample.map(r=>r[0])).size,200);
  assert.equal(sample.filter(r=>r[5]).length,74);
  const offers=filterMovies(data,{access:"offers"});
  let hits=0,domestic=0;
  for (const [,group,title,year,type,previous] of sample) {
    const exact=f=>f.title===title && f.year===year && f.type===type;
    const results=searchMovies(offers,title+" "+year).filter(exact);
    assert.ok(results.length<=1,group+" "+title);
    if(previous)assert.equal(results.length,1,title);
    hits+=results.length;
    domestic+=filterMovies(results,{access:"domestic"}).length;
  }
  assert.ok(hits>=83);
  assert.ok(domestic>=43);
});
test("local metadata and portable path",async t=>{
  t.mock.method(globalThis,"fetch",async url=>{
    assert.equal(url.href,new URL("../films.json",import.meta.url).href);
    return reply(raw);
  });
  assert.deepEqual(await loadCatalog(),core);
  assert.equal(new Set(data.map(e=>e.id)).size,data.length);
  assert.ok(data.filter(e=>e.id.startsWith("local-") && e.urls.length).length>=56);
  assert.ok(!data.some(e=>e.title==="大雄兔"));
  for (const e of data) {
    assert.ok(e.title && e.region && (e.year===null || Number.isInteger(e.year)));
    assert.ok(["电影","动画电影","剧集","动漫","纪录片","短片"].includes(e.type));
    for (const link of e.urls) assert.equal(new URL(link.url).protocol,"https:");
  }
});
test("external offers have evidence, are unique, and do not create video quality tiers",()=>{
  const offers=data.flatMap(f=>f.urls).filter(u=>u.access);
  assert.ok(offers.length>=100000);
  assert.equal(new Set(offers.map(u=>u.url)).size,offers.length);
  for(const u of offers){
    assert.equal(new URL(u.proof).protocol,"https:");
    assert.ok(u.note && u.name);
    assert.ok(["free","partial","public","regional","library"].includes(u.access));
    if(["free","partial"].includes(u.access)){
      const evidence={
        "www.iqiyi.com":["list.iqiyi.com","pcw-api.iqiyi.com"],
        "www.le.com":["list.le.com"],"v.qq.com":["m.v.qq.com"],
        "www.mgtv.com":["pianku.api.mgtv.com","www.mgtv.com"],"www.fun.tv":["www.fun.tv"]
      };
      assert.ok(evidence[new URL(u.url).hostname]?.includes(new URL(u.proof).hostname),u.url);
      if(u.access==="partial")assert.ok(u.parts?.length);
    }
    if(u.access==="library")assert.match(u.url,/^https:\/\/www\.hoopladigital\.com\/(movie|television)\/[^/]+\/\d+$/);
    if(u.access==="public")assert.equal(new URL(u.url).hostname,"tv.cctv.com");
    if(u.access==="regional")assert.ok(["www.youtube.com","watch.plex.tv","fawesome.tv",
      "app.roku.com","therokuchannel.roku.com","amasian.tv","tubitv.com","play.xumo.com",
      "watch.shout-tv.com","www.cwtv.com","www.viki.com","www.iq.com","pluto.tv","filmzie.com",
      "www.aha.video","www.nfb.ca","www.mosfilm.ru","archive.org","indiancine.ma","replay.bfi.org.uk",
      "www.ardmediathek.de","www.zdf.de","www.3sat.de","www.arte.tv","www.kika.de","www.srf.ch",
      "filmshortage.com","www.shortoftheweek.com","www.phoenix.de","on.orf.at","www.sr-mediathek.de","www.ndr.de","www.br.de"].includes(new URL(u.url).hostname),u.url);
    assert.equal(!!u.area,u.access==="regional");
  }
  const select=(access,type)=>filterMovies(data,{access,type});
  assert.ok(select("free").length>=5000);
  assert.ok(select("free","动画电影").length>=250);
  assert.ok(select("public").length>=180);
  assert.ok(select("partial").length>=50);
  const home=select("domestic");
  const expected=new Set(["free","partial","public"].flatMap(k=>select(k)));
  assert.equal(home.length,expected.size);
  assert.ok(home.every(f=>expected.has(f)));
  assert.ok(home.some(f=>f.title==="熊出没·逆转时空"));
  assert.ok(!home.some(f=>f.title==="火影忍者"));
  assert.ok(select("regional").length>=35);
  assert.ok(select("regional").some(f=>f.title==="火影忍者" && f.urls.some(u=>u.area==="美国")));
  const mr=searchMovies(data,"一人之下")[0];
  assert.equal(mr.title,"一人之下");
  assert.ok(mr.urls.some(u=>u.access==="free"));
  assert.ok(sourceGroups(mr.episodes?.[0]).every(([,sources])=>!sources.length));
  assert.deepEqual(filterMovies([mr],{access:"direct"}),[]);
});
test("direct films retain their permissions page, dimensions and optional external offer",()=>{
  const direct=filterMovies(data,{access:"direct"});
  assert.equal(direct.length,46);
  assert.equal(filterMovies([...builtin,...data],{access:"ready"}).length,54);
  const linked = filterMovies(direct,{access:"free"}).map(f=>f.title);
  for (const title of ["将军号","神女","诺斯费拉图"]) assert.ok(linked.includes(title));
  const files=direct.flatMap(f=>{
    assert.ok(f.silent && f.author && f.urls[0].url.startsWith("https://commons.wikimedia.org/wiki/File:"));
    return f.episodes.flatMap(e=>e.sources);
  });
  assert.equal(files.length,57);
  assert.equal(new Set(files.map(s=>s.url)).size,files.length);
  assert.equal(files.filter(s=>s.quality===1080).length,19);
  for(const file of files){
    assert.equal(file.kind,"webm");
    assert.ok(file.width>0 && file.quality>0 && file.bytes>0 && file.bitrate>0);
    assert.equal(new URL(file.url).hostname,"upload.wikimedia.org");
    if(file.displaySize){
      assert.ok(file.url.includes("/transcoded/"));
      const [w,h]=file.displaySize;
      assert.equal(Math.abs(w-file.width)+Math.abs(h-file.quality),1);
    }
  }
});
test("shared YouTube addresses match the exact video, ignoring playback and tracking parameters",()=>{
  for (const url of ["https://youtu.be/gBAZcBOkVXU?t=10","https://m.youtube.com/watch?ref=x&v=gBAZcBOkVXU"]){
    assert.deepEqual(searchMovies(data,url).map(f=>f.title),["葬送的芙莉莲"]);
  }
  for (const url of ["https://www.youtube.com/watch","https://www.youtube.com/watch?v=aBAZcBOkVXU",
    "https://www.youtube.com/watch?v=gBAZcBOkVXU&v=other","https://youtu.be/gBAZcBOkVXUX",
    "https://youtube.com.example.net/watch?v=gBAZcBOkVXU"])assert.deepEqual(searchMovies(data,url),[]);
});
test("CCTV episode numbers and pasted links include gaps and distinguish different versions",()=>{
  const groups=data.flatMap(f=>f.urls).filter(u=>u.access==="public" && u.parts?.length);
  assert.ok(groups.length>=150);
  assert.ok(groups.flatMap(u=>u.parts).length>=6500);
  for(const {parts} of groups){
    let prior=0;
    for(const [number,url] of parts){
      assert.ok(number>prior);
      assert.match(url,/^https:\/\/tv\.cctv\.com\/\d{4}\/\d\d\/\d\d\/VIDE\w+\.shtml$/);
      prior=number;
    }
  }
  const show=searchMovies(data,"水浒传 1998")[0];
  const link=show.urls.find(u=>u.access==="public" && u.parts);
  assert.equal(link.parts.length,42);
  assert.deepEqual(link.parts.slice(21,23).map(p=>p[0]),[22,24]);
  const pasted="分享 "+link.parts[22][1]+"?x=1";
  assert.deepEqual(searchMovies(data,pasted),[show]);
  assert.equal(linkedPart(link,pasted)[0],24);
  const versions=searchMovies(data,"西游记").filter(f=>f.title==="西游记");
  const series=versions.filter(f=>["剧集","动漫"].includes(f.type));
  assert.ok(series.some(f=>f.year===1986 && f.type==="剧集"));
  assert.ok(series.some(f=>f.year===1999 && f.type==="动漫"));
  assert.equal(new Set(series.map(f=>f.year)).size,series.length);
  assert.equal(mergeFilms([series.find(f=>f.year===1986)],[{...series.find(f=>f.year===1999),year:1986}]).length,2);
});
test("episode runs retain real numbers, gaps, languages and evidence",()=>{
  const links=data.flatMap(f=>f.urls).filter(u=>u.parts?.length && u.name==="爱奇艺");
  assert.ok(links.length>=2500);
  for(const u of links){
    assert.equal(u.parts[0][1],u.url);
    assert.equal(new URL(u.proof).hostname,"pcw-api.iqiyi.com");
    let prev=0;
    for(const [n,url] of u.parts){
      assert.ok(n>prev);
      if(u.access==="free")assert.equal(n,prev+1);
      assert.match(url,/^https:\/\/www\.iqiyi\.com\/v_[a-z0-9]+\.html$/i);
      prev=n;
    }
  }
  const conan=searchMovies(data,"名侦探柯南 1996")[0];
  const versions=conan.urls.filter(u=>u.access==="partial");
  assert.deepEqual(versions.map(u=>u.parts.length),[750,750]);
  const pasted=versions[1].parts[749][1]+"?from=share";
  assert.deepEqual(searchMovies(data,pasted),[conan]);
  assert.equal(linkedPart(versions[0],pasted),undefined);
  assert.equal(linkedPart(versions[1],pasted)[0],750);
  const shin=searchMovies(data,"蜡笔小新 1992")[0].urls.find(u=>u.access==="partial");
  assert.deepEqual(shin.parts.slice(4,6).map(([n])=>n),[5,1354]);
  const anime=searchMovies(data,"灌篮高手 1993")[0];
  assert.deepEqual(filterMovies([anime],{access:"free"}),[]);
  assert.equal(anime.urls.find(u=>u.access==="partial").parts.at(-1)[0],5);
  assert.deepEqual(filterMovies(searchMovies(data,"灌篮高手 2022"),{access:"partial"}),[]);
  assert.equal(searchMovies(data,"航海王 1999")[0].urls.find(u=>u.access==="partial").parts.length,10);
});
test("Chinese, alternate names, directors, multiple versions and custom entries",()=>{
  const titles=q=>searchMovies(data,q).map(e=>e.title);
  assert.equal(titles("流浪地球　２")[0],"流浪地球2");
  assert.equal(titles("哪吒2")[0],"哪吒之魔童闹海");
  assert.equal(titles("海贼王")[0],"航海王");
  assert.equal(titles("Shawshank")[0],"肖申克的救赎");
  assert.ok(titles("宫崎骏").includes("龙猫"));
  assert.ok(titles("迪士尼").includes("冰雪奇缘"));
  assert.deepEqual(titles("哆啦A梦 2005"),["哆啦A梦"]);
  assert.deepEqual(titles("查无此片名"),[]);
  const own={title:"龙猫",year:"1988",aliases:["Totoro"]};
  assert.equal(searchMovies([own],"totoro")[0],own);
});
test("Bilibili and Tencent URLs ignore tracking parameters",()=>{
  assert.equal(searchMovies(data,"https://m.bilibili.com/bangumi/play/ep744327/?foo=1")[0].title,"流浪地球2");
  assert.equal(searchMovies(data,"https://v.qq.com/x/page/h0022ah1yrf.html")[0].title,"肖申克的救赎");
  assert.deepEqual(searchMovies(data,"https://www.bilibili.com.example.com/bangumi/play/ep744327"),[]);
});
test("no external lookup for links, contact details or tokens",async t=>{
  const f=t.mock.method(globalThis,"fetch",()=>{throw Error("unexpected request")});
  for (const q of ["","分享 https://v.qq.com","a@example.org","www.example.org","13812345678","BV1Fb4111732","密码 1234"]) {
    assert.deepEqual(await searchOnline(q),[]);
  }
  assert.equal(f.mock.callCount(),0);
});
test("merge two metadata providers, reject unsafe content, no media fetch",async t=>{
  const f=t.mock.method(globalThis,"fetch",async (url,opts)=>{
    assert.equal(opts.credentials,"omit");
    if (url.startsWith("https://api.bgm.tv/")) return reply({data:[
      {id:311,type:2,date:"2001-07-20",name_cn:"千与千寻",platform:"剧场版"},
      {id:500,type:6,date:"2017-03-04",name_cn:"春太与千夏",platform:"电影"},
      {id:992,type:2,date:"2021-04-01",name:"<img src=x onerror=alert(1)>"},
      {id:998,type:2,date:"2021-04-01",name:"不应显示",nsfw:true}
    ]});
    return reply({search:[{id:"Q155653",label:"千与千寻",description:"2001年日本動畫電影"},
                         {id:"Q42",label:"无关",description:"2001年日本漫画"}]});
  });
  const rows=await searchOnline("千与千寻");
  assert.equal(f.mock.callCount(),2);
  assert.equal(rows.length,1);
  assert.equal(rows[0].region,"日本");
  assert.equal(rows[0].type,"动画电影");
  assert.equal(rows[0].urls.length,2);
});
test("partial failure, empty results, full outage, caller cancellation",async t=>{
  const f=t.mock.method(globalThis,"fetch",async url=>url.includes("wikidata")?reply({search:[]}):new Response(null,{status:503}));
  assert.deepEqual(await searchOnline("其他作品"),[]);
  f.mock.mockImplementation(async()=>{throw Error("offline")});
  await assert.rejects(searchOnline("其他作品"),/暂时/);
  await assert.rejects(searchOnline("其他作品",{signal:AbortSignal.abort()}),{name:"AbortError"});
});
