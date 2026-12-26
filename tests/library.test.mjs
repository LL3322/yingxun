import {test} from "node:test";
import assert from "node:assert/strict";
import {builtin, filterMovies, mergeFilms, sourceGroups, localSeries} from "../library.js";
import {searchMovies} from "../catalog.js";

const ids = rows => rows.map(row => row.id);
const emptyTiers = [2160, 1080, 720, 480, 360].map(q => [q, []]);
const source = (url, quality) => ({url, quality, kind:"mp4"});

test("type, region, genre, year and playback availability are intersected", () => {
  const movie = {type:"动画电影", region:"日本", genres:["奇幻", "家庭"], year:1999,
    episodes:[{sources:[]}, {sources:[source("trailer.mp4", 720)]}]};
  const rows = Object.freeze([movie, {...movie, type:"动漫"}, {...movie, region:"其他"},
    {...movie, genres:["奇幻"]}, {...movie, year:2000}, {...movie, episodes:[]}]);
  const filters = {type:"动画电影", region:"日本", genre:"家庭", year:"1999", ready:true};
  assert.deepEqual(filterMovies(rows, filters), [movie]);
  assert.deepEqual(filterMovies(rows, {...filters, ready:false}), [movie, rows.at(-1)]);
  assert.deepEqual(filterMovies(rows, {type:"", region:"", genre:"", year:"", ready:false}), rows);
  assert.deepEqual(filterMovies([], filters), []);
});

test("old films include 1999 but exclude 2000 and unknown release years", () => {
  const rows = [1999, "1988", 2000, undefined, null, 0, "", "未知"].map(year => ({year}));
  assert.deepEqual(filterMovies(rows, {year:"old"}), rows.slice(0, 2));
  assert.deepEqual(filterMovies(rows, {year:"2000"}), [rows[2]]);
  assert.deepEqual(filterMovies(rows, {genre:"剧情"}), []);
});

test("ready ignores missing episodes, missing sources and unusable files", () => {
  const valid = {episodes:[{sources:[]}, {sources:[source("a.mp4", 1080)]}]};
  const rows = [{}, {episodes:null}, {episodes:[]}, {episodes:[{}]}, {episodes:[null]},
    {episodes:[{sources:null}]}, {episodes:[{sources:[source("", 720), source("b.mp4", 0)]}]}, valid];
  assert.deepEqual(filterMovies(rows, {ready:true}), [valid]);
});

test("merge keeps local playback and aliases, ignores punctuation/case, and retains other years", () => {
  const first = Object.freeze({id:"local",title:"WALL·E",year:2008,aliases:["机器人总动员"],
    episodes:[{sources:[source("wall.mp4", 720)]}]});
  const list = Object.freeze([first]);
  const extra = Object.freeze([
    {id:"remote",title:"wall-e",year:"2008"},
    {id:"older",title:"哆啦A梦",year:1979},
    {id:"duplicate",title:"《哆啦 A 梦》",year:1979},
    {id:"newer",title:"哆啦A梦",year:2005},
  ]);
  const result = mergeFilms(list, extra);
  assert.deepEqual(ids(result), ["local", "older", "newer"]);
  assert.equal(result[0], first);
  assert.equal(searchMovies(result, "机器人总动员")[0], first);
  assert.deepEqual(mergeFilms([], []), []);
  assert.notEqual(mergeFilms(list, []), list);
});

test("built-in aliases, share links and episode keywords identify the right film", () => {
  for (const q of ["大兔子", "大熊兔", "ＢＩＧ Buck Bunny", "大雄兔 2008",
    "分享 https://m.bilibili.com/video/BV1Fb4111732/?from=share"]) {
    assert.deepEqual(ids(searchMovies(builtin, q)), ["bunny"]);
  }
  for (const q of ["NASA", "地球自转", "飞越云层"]) {
    assert.deepEqual(ids(searchMovies(builtin, q)), ["earth"]);
  }
  assert.deepEqual(searchMovies(builtin, "大雄兔 2009"), []);
  assert.deepEqual(searchMovies(builtin, "从太空到云端 续集"), []);
});

test("empty or missing sources leave all standard quality tiers present but unfilled", () => {
  for (const ep of [undefined, null, {}, {sources:null}, {sources:[]}]) {
    assert.deepEqual(sourceGroups(ep), emptyTiers);
  }
  const first = sourceGroups(null);
  first[0][1].push(source("other.mp4", 2160));
  assert.deepEqual(sourceGroups({}), emptyTiers);
});

test("quality tiers are descending, retain alternate sources and deduplicate URLs across tiers", () => {
  const sources = Object.freeze([
    source("first.mp4", 720), source("custom.mp4", 1440), source("first.mp4", 1080),
    source("second.mp4", 720), source("first.mp4", 720), source("low.mp4", 240),
    source("retry.mp4", 0), source("retry.mp4", 1080),
  ]);
  const result = sourceGroups({sources});
  assert.deepEqual(result.map(([q]) => q), [2160, 1440, 1080, 720, 480, 360, 240]);
  const tiers = new Map(result);
  assert.deepEqual(tiers.get(720), [sources[0], sources[3]]);
  assert.deepEqual(tiers.get(1080), [sources[7]]);
  assert.deepEqual(tiers.get(480), []);
  assert.equal(result.flatMap(([,files]) => files).length, 5);
});

test("invalid quality and missing source records cannot create duplicate or phantom tiers", () => {
  const sources = [null, {}, source("", 2160), source("bad", "bad"), source("zero", 0),
    source("negative", -1), source("infinite", Infinity), source("a", "1080"), source("b", 1080)];
  const result = sourceGroups({sources});
  assert.deepEqual(result.map(([q]) => q), [2160, 1080, 720, 480, 360]);
  assert.deepEqual(new Map(result).get(1080).map(s => s.url), ["a", "b"]);
  assert.equal(result.flatMap(([,files]) => files).length, 2);
});

test("each built-in Earth episode has its own two 1080 options, one 720 and no fake 4K", () => {
  const episodes = builtin.find(row => row.id === "earth").episodes;
  assert.equal(episodes.length, 2);
  const seen = new Set();
  for (const episode of episodes) {
    const tiers = new Map(sourceGroups(episode));
    assert.deepEqual(tiers.get(2160), []);
    assert.deepEqual(tiers.get(1080).map(s => s.kind).sort(), ["mp4", "webm"]);
    assert.equal(tiers.get(720).length, 1);
    for (const row of episode.sources) {
      assert.ok(!seen.has(row.url));
      seen.add(row.url);
    }
  }
});

test("local import sorts numerically, preserves aliases and releases only failed object URLs", async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "document", previous);
    else delete globalThis.document;
  });
  const files = [{name:"第10集.mp4"}, {name:"第2集.mp4"}, {name:"坏文件.mp4"}];
  const released = [];
  t.mock.method(URL, "createObjectURL", f => "blob:" + f.name);
  t.mock.method(URL, "revokeObjectURL", url => released.push(url));
  globalThis.document = {createElement(name) {
    assert.equal(name, "video");
    return {
      set src(url) {
        this.videoHeight = url.includes("第2集") ? 720 : 1080;
        queueMicrotask(() => url.includes("坏文件") ? this.onerror() : this.onloadedmetadata());
      },
      removeAttribute(attr) { assert.equal(attr, "src"); }, load() {},
    };
  }};
  assert.equal(await localSeries([]), null);
  const series = await localSeries(files);
  assert.deepEqual(released, ["blob:坏文件.mp4"]);
  assert.deepEqual(series.aliases, ["第2集.mp4", "第10集.mp4"]);
  assert.deepEqual(series.episodes.map(e => e.sources[0].quality), [720, 1080]);
  assert.equal(searchMovies([series], "第10集")[0], series);
  assert.equal(files[0].name, "第10集.mp4");
  assert.equal(await localSeries([files[2]]), null);
  assert.deepEqual(released, ["blob:坏文件.mp4", "blob:坏文件.mp4"]);
});
