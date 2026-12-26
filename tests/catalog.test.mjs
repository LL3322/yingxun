import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {loadCatalog,searchMovies,searchOnline} from "../catalog.js";

const data = JSON.parse(await readFile(new URL("../films.json",import.meta.url),"utf8"));
const reply = body => new Response(JSON.stringify(body), {headers:{"Content-Type":"application/json"}});
test("local metadata and portable path",async t=>{
  t.mock.method(globalThis,"fetch",async url=>{
    assert.equal(url.href,new URL("../films.json",import.meta.url).href);
    return reply(data);
  });
  assert.deepEqual(await loadCatalog(),data);
  assert.ok(data.length>=100);
  assert.equal(new Set(data.map(e=>e.id)).size,data.length);
  assert.equal(data.filter(e=>e.urls.length).length,56);
  assert.ok(!data.some(e=>e.title==="大雄兔"));
  for (const e of data) {
    assert.ok(e.title && e.region && Number.isInteger(e.year));
    assert.ok(["电影","动画电影","剧集","动漫"].includes(e.type));
    for (const link of e.urls) assert.equal(new URL(link.url).protocol,"https:");
  }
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
