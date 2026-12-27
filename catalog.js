// Metadata only. Keep provider links next to results. No image or video requests.
// https://bangumi.github.io/api/  https://www.wikidata.org/wiki/Wikidata:Data_access
export async function loadCatalog() {
  const res = await fetch(new URL("./films.json", import.meta.url), {credentials:"omit"});
  if (!res.ok) throw new Error("本地片库读取失败");
  return parseCatalog(await res.json());
}

export function parseCatalog(rows) {
  if (!Array.isArray(rows)) throw new Error("片库格式错误");
  for (const film of rows) for (const link of film.urls) {
    // Each run starts at its real episode number. A gap starts a new run.
    if (!link.iqiyiRuns) continue;
    link.parts = link.iqiyiRuns.flatMap(([start, ids]) => ids.split(" ").map((id,i) => {
      if (!/^[a-zA-Z0-9]+$/.test(id) || !Number.isSafeInteger(start) || start < 1)
        throw new Error("分集数据错误");
      return [start+i,"https://www.iqiyi.com/v_"+id+".html"];
    }));
    delete link.iqiyiRuns;
  }
  return rows;
}

const normalized = s => String(s ?? "").normalize("NFKC").toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const compact = s => normalized(s).replaceAll(" ", "");
function keyForUrl(raw) {
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port) return "";
    const host = /^(?:www\.|m\.)?bilibili\.com$/.test(u.hostname) ? "bilibili.com" : u.hostname;
    const path = u.pathname.replace(/\/+$/, "");
    if (/^(?:(?:www\.|m\.)?youtube\.com|youtu\.be)$/.test(host)) {
      const ids = host === "youtu.be" ? [path.slice(1)] : path === "/watch" ? u.searchParams.getAll("v") : [];
      return ids.length === 1 && /^[\w-]{11}$/.test(ids[0]) ? "youtube.com/watch?v=" + ids[0] : "";
    }
    if (host === "v.qq.com") {
      const video = path.match(/^\/x\/(?:page|cover\/[a-z0-9]+)\/([a-z0-9]+)\.html$/i);
      if (video) return host + "/video/" + video[1];
    }
    return host + path;
  } catch { return ""; }
}

function sharedKey(query) {
  const raw = query.match(/https?:\/\/[^\s，。；！《》【】"<>]+/i)?.[0];
  return raw && keyForUrl(raw.replace(/[.,;!）)]+$/, ""));
}
// Episode pages in the static catalog are canonical HTTPS URLs with no query.
const partForKey = (link,key) => {
  if (!key || !link.parts) return;
  const canonical = "https://" + key;
  return link.parts.find(([,url]) => url === canonical);
};
export const linkedPart = (link,query) => partForKey(link,sharedKey(query));

export function searchMovies(entries, query) {
  const raw = String(query ?? "").trim();
  if (!raw) return entries.slice();
  const key = sharedKey(raw);
  if (key !== undefined) {
    return key ? entries.filter(e => e.urls?.some(link => keyForUrl(link.url) === key || partForKey(link,key))) : [];
  }
  const terms = normalized(raw).split(" ").filter(Boolean);
  if (!terms.length) return [];
  function score(e) {
    const names = [e.title, ...(e.aliases || [])].map(compact).filter(Boolean);
    const words = terms.filter(w => !(w.length === 4 && w === String(e.year)));
    if (!words.length) return 1;
    const phrase = words.join("");
    if (names[0] === phrase) return 6;
    if (names.includes(phrase)) return 5;
    if (names[0]?.startsWith(phrase)) return 4;
    if (names[0]?.includes(phrase)) return 3;
    if (names.some(n => n.includes(phrase))) return 2;
    return words.every(w => names.some(n => n.includes(w))) ? 1 : 0;
  }
  return entries.map(e => [e, score(e)]).filter(([,n]) => n)
    .sort((a,b) => b[1] - a[1]).map(([e]) => e);
}

// Never send shared URLs, email addresses, phone numbers, account tokens or pasted text.
function keyword(query) {
  const q = String(query ?? "").normalize("NFKC").trim().replace(/。$/, "");
  if (!q || q.length > 60 || !/^[\p{L}\p{N} 《》:：'·\-!?、()]+$/u.test(q) ||
      /https?:|www\b|(?:\d[ -]*){7}|[A-Za-z0-9]{21,}|\b(?:bv\w{10}|(?:av|ep|ss|md)\d+)|密码|验证码|账号|住址|电话|身份证|token|password/i.test(q)) return "";
  if (!/\p{L}/u.test(q)) return "";
  return q.replace(/[《》]/g, "").replace(/\s+/g, " ");
}
const clean = value => typeof value === "string" && value.length <= 140 &&
  !/[<>"\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(value) ? value.trim() : "";
function region(text) {
  for (const [pattern, name] of [
    [/香港|港片/, "中国香港"], [/台灣|臺灣|台湾|台剧/, "中国台湾"],
    [/日本|日剧|日劇|日漫/, "日本"], [/美国|美國|美剧|美劇/, "美国"],
    [/中国|中國|国产|国创|国漫|大陆/, "中国大陆"], [/法国|法國/, "法国"],
    [/韩国|韓國|韩剧/, "韩国"], [/英国|英國|英剧/, "英国"], [/意大利|義大利/, "意大利"]
  ]) if (pattern.test(text)) return name;
  return "其他";
}
function item(id, title, year, type, location, source, url, aliases=[], genres=[]) {
  title = clean(title);
  if (!title || !Number.isInteger(year) || year < 1888 || year > 2100) return null;
  return {id,title,year,type,region:location,urls:[{name:source,url}],aliases,genres};
}
function bangumi(s) {
  if (!Number.isSafeInteger(s?.id) || s.id < 1 || s.nsfw || ![2,6].includes(s.type)) return null;
  const platform = clean(s.platform);
  if (s.type === 6 && !/^(电影|电视剧|日剧|欧美剧|华语剧|韩剧|剧集|TV|网络剧)$/.test(platform)) return null;
  const type = s.type === 2 ? (/剧场版|电影/.test(platform) ? "动画电影" : "动漫") :
    platform === "电影" ? "电影" : "剧集";
  const tags = Array.isArray(s.tags) ? s.tags.map(x => clean(x?.name)) : [];
  const genres = tags.filter(t => /^(奇幻|科幻|动作|爱情|家庭|冒险|悬疑|喜剧|日常|剧情|运动|犯罪|音乐|青春|历史|战争)$/.test(t)).slice(0,3);
  const title = clean(s.name_cn) || clean(s.name);
  const original = clean(s.name);
  return item("bgm-"+s.id, title, Number(String(s.date).slice(0,4)), type,
    region([platform,...tags].join(" ")), "Bangumi", "https://bgm.tv/subject/"+s.id,
    original && original !== title ? [original] : [], genres);
}
function wikidata(s) {
  if (!/^Q[1-9]\d{0,13}$/.test(s?.id)) return null;
  const desc = clean(s.description);
  const year = Number(desc.match(/(?:18|19|20)\d{2}/)?.[0]);
  const movie = /電影|电影|影片|film\b/i.test(desc);
  const animation = /動畫|动画|动漫|anime|animated/i.test(desc);
  const series = /电视剧|電視劇|劇集|剧集|影集|網絡劇|网络剧|series/i.test(desc);
  if ((!movie && !animation && !series) || /原声|原聲|歌曲|漫画|漫畫|游戏|遊戲|奖项|獎項|列表|角色|改编自电影|小說|小说|消歧义/.test(desc)) return null;
  const type = animation ? (movie ? "动画电影" : "动漫") : series ? "剧集" : "电影";
  return item("wd-"+s.id, s.label, year, type, region(desc), "Wikidata", "https://www.wikidata.org/wiki/"+s.id);
}
async function lookup(url, options, field, parse) {
  const res = await fetch(url, {credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",...options});
  if (!res.ok) throw new Error("检索接口未响应");
  const data = await res.json();
  if (!Array.isArray(data?.[field])) throw new Error("检索结果格式错误");
  return data[field].slice(0,20).map(parse).filter(Boolean);
}

export async function searchOnline(query, {signal}={}) {
  const q = keyword(query);
  if (!q) return [];
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.throwIfAborted();
  signal?.addEventListener("abort",cancel,{once:true});
  const timeout = setTimeout(cancel, 8000);
  try {
    const opts = {signal:controller.signal};
    const params = new URLSearchParams({action:"wbsearchentities",language:"zh",uselang:"zh",
      search:q,format:"json",origin:"*",limit:"15"});
    const results = await Promise.allSettled([
      lookup("https://api.bgm.tv/v0/search/subjects?limit=15", {
        ...opts, method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({keyword:q,filter:{type:[2,6],nsfw:false}})
      },"data",bangumi),
      lookup("https://www.wikidata.org/w/api.php?"+params,opts,"search",wikidata)
    ]);
    signal?.throwIfAborted();
    const success = results.filter(x => x.status === "fulfilled");
    if (!success.length) throw new Error("在线片库暂时无法连接，请稍后再试。");
    const rows = new Map();
    for (const entry of success.flatMap(r => r.value)) {
      const key = [compact(entry.title),entry.year,entry.type].join("|");
      const first = rows.get(key);
      if (!first) rows.set(key,entry);
      else {
        if (first.region === "其他") first.region = entry.region;
        if (!first.urls.some(u => u.url === entry.urls[0].url)) first.urls.push(...entry.urls);
      }
    }
    // Providers also return fuzzy matches, sometimes sharing just one character.
    // Keep titles and original-language aliases that actually match the search.
    return searchMovies([...rows.values()], q);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort",cancel);
  }
}
