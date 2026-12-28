// Metadata only. Keep provider links next to results. No image or video requests.
// https://bangumi.github.io/api/  https://www.wikidata.org/wiki/Wikidata:Data_access
export async function loadCatalog(preview=false) {
  const path=preview ? "./preview.json" : "./films.json";
  const res = await fetch(new URL(path, import.meta.url), {
    credentials:"omit",priority:preview ? "high" : "auto"
  });
  if (!res.ok) throw new Error("本地片库读取失败");
  return parseCatalog(await res.json());
}

// Shared provider fields appear once per file. A missing evidence URL means the
// watch page itself contains the offer. No playable media is inferred here.
export function parseSupplement({providers, rows}) {
  return rows.map(([id,title,year,type,region,genres,aliases,links]) => ({
    id,title,year,type,region,genres:genres || [],aliases:aliases || [],
    urls:links.map(([index,path,note,evidence]) => {
      const [name,access,area,base,proof] = providers[index];
      const url = base + path;
      const source = {name,access,url,proof:evidence || proof || url,note};
      if (area) source.area=area;
      return source;
    })
  }));
}
export async function loadSupplements() {
  const files = ["world.json","extra.json"];
  const results = await Promise.allSettled(files.map(async file => {
    const res = await fetch(new URL(file,import.meta.url),{credentials:"omit",priority:"low"});
    if (!res.ok) throw new Error("扩展片库读取失败");
    return parseSupplement(await res.json());
  }));
  return {
    films: results.flatMap(r=>r.status==="fulfilled" ? r.value : []),
    incomplete: results.some(r=>r.status==="rejected")
  };
}

export function parseCatalog(rows) {
  if (!Array.isArray(rows)) throw new Error("片库格式错误");
  for (const film of rows) for (const link of film.urls) {
    // Only expand the episode list when opening a title or matching its URL.
    const runs = link.iqiyiRuns || link.cctvRuns || link.mangoRuns;
    if (!runs) continue;
    const channel = link.iqiyiRuns ? 'iqiyi' : link.cctvRuns ? 'cctv' : 'mango';
    const mango = channel==='mango' && link.url.match(/^https:\/\/www\.mgtv\.com\/b\/(\d+)\//);
    Object.defineProperty(link,'parts',{enumerable:true,configurable:true,get(){
      const parts = runs.flatMap(([start, ids]) => ids.split(" ").map((id,i) => {
        if (!/^[a-zA-Z0-9]+$/.test(id) || !Number.isSafeInteger(start) || start < 1)
          throw new Error("分集数据错误");
        if (channel==='cctv') {
          const match = id.match(/^(\d{4})(\d{2})(\d{2})([A-Za-z0-9]+)$/);
          if (!match) throw new Error("央视分集数据错误");
          return [start+i,`https://tv.cctv.com/${match[1]}/${match[2]}/${match[3]}/VIDE${match[4]}.shtml`];
        }
        if (channel==='mango') {
          if (!mango || !/^\d+$/.test(id)) throw new Error("芒果分集数据错误");
          return [start+i,`https://www.mgtv.com/b/${mango[1]}/${id}.html`];
        }
        return [start+i,"https://www.iqiyi.com/v_"+id+".html"];
      }));
      Object.defineProperty(link,'parts',{value:parts,enumerable:true});
      return parts;
    }});
    delete link.iqiyiRuns;
    delete link.cctvRuns;
    delete link.mangoRuns;
  }
  return rows;
}

const normalized = s => String(s ?? "").normalize("NFKC").toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const compact = s => normalized(s).replaceAll(" ", "");
const searchNames = new WeakMap();
function namesFor(film) {
  let names = searchNames.get(film);
  if (!names) {
    names = [film.title,...(film.aliases || [])].map(compact).filter(Boolean);
    searchNames.set(film,names);
  }
  return names;
}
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
    if (host === "www.fun.tv" && path === "/mediapage") {
      const mids = u.searchParams.getAll("mid"), episodes = u.searchParams.getAll("eid");
      if (mids.length !== 1 || !/^\d+$/.test(mids[0]) || episodes.length > 1 ||
          (episodes.length && !/^\d+$/.test(episodes[0]))) return "";
      return host + path + "?mid=" + mids[0] + (episodes.length ? "&eid=" + episodes[0] : "");
    }
    if (host === "www.hoopladigital.com") {
      const record = path.match(/^\/(movie|television)\/[^/]+\/(\d+)$/);
      if (record) return host + "/" + record[1] + "/" + record[2];
    }
    if (host === "tubitv.com") {
      const title = path.match(/^\/(movies|series)\/(\d+)(?:\/[\w-]+)?$/);
      if (title) return host + "/" + title[1] + "/" + title[2];
    }
    return host + path;
  } catch { return ""; }
}

function sharedKey(query) {
  const raw = query.match(/https?:\/\/[^\s，。；！《》【】"<>]+/i)?.[0];
  return raw && keyForUrl(raw.replace(/[.,;!）)]+$/, ""));
}
// Episode links use the canonical HTTPS path and any provider-specific identifiers.
const partForKey = (link,key) => {
  if (!key || !link.url.startsWith("https://" + key.split("/")[0] + "/") || !link.parts) return;
  const canonical = "https://" + key;
  return link.parts.find(([,url]) => url === canonical);
};
export const linkedPart = (link,query) => partForKey(link,sharedKey(query));

export function searchMovies(entries, query, limit=Infinity) {
  const raw = String(query ?? "").trim();
  if (!raw) return entries.slice(0,limit);
  const key = sharedKey(raw);
  if (key !== undefined) {
    if (!key) return [];
    const prefix = "https://" + key.split("/")[0] + "/";
    const alternate = key.startsWith("youtube.com/") ? /^https:\/\/(?:(?:www\.|m\.)?youtube\.com|youtu\.be)\// :
      key.startsWith("bilibili.com/") ? /^https:\/\/(?:www\.|m\.)?bilibili\.com\// : null;
    return entries.filter(e => e.urls?.some(link =>
      (key.startsWith("www.fun.tv/mediapage?mid=") && link.url.startsWith("https://" + key + "&eid=")) ||
      ((link.url.startsWith(prefix) || alternate?.test(link.url)) && keyForUrl(link.url) === key)
      || partForKey(link,key))).slice(0,limit);
  }
  const terms = normalized(raw).split(" ").filter(Boolean);
  if (!terms.length) return [];
  const joined = terms.join("");
  const years = new Set(terms.filter(w=>/^\d{4}$/.test(w)));
  function score(e) {
    const omitYear = years.size && years.has(String(e.year));
    const words = omitYear ? terms.filter(w=>w!==String(e.year)) : terms;
    if (!words.length) return 1;
    const names = namesFor(e);
    const phrase = omitYear ? words.join("") : joined;
    if (names[0] === phrase) return 6;
    if (names.includes(phrase)) return 5;
    if (names[0]?.startsWith(phrase)) return 4;
    if (names[0]?.includes(phrase)) return 3;
    if (names.length>1 && names.some(n => n.includes(phrase))) return 2;
    if (words.length===1) return 0;
    return words.every(w => names.some(n => n.includes(w))) ? 1 : 0;
  }
  const ranked = Array.from({length:7},()=>[]);
  for (const e of entries) {
    const n = score(e);
    if (n && ranked[n].length < limit) ranked[n].push(e);
  }
  return ranked.reverse().flat().slice(0,limit);
}

// Never send shared URLs, email addresses, phone numbers, account tokens or pasted text.
export function keyword(query) {
  const q = String(query ?? "").normalize("NFKC").trim().replace(/。$/, "");
  if (!q || q.length > 60 || !/^[\p{L}\p{N} 《》:：'·\-!?、()]+$/u.test(q) ||
      /https?:|www\b|(?:\d[ -]*){7}|[A-Za-z0-9]{21,}|\b(?:bv\w{10}|(?:av|ep|ss|md)\d+)|密码|验证码|账号|住址|电话|身份证|token|password/i.test(q)) return "";
  if (!/\p{L}/u.test(q) && !/^\d{1,3}$/.test(q)) return "";
  return q.replace(/[《》]/g, "").replace(/\s+/g, " ");
}
// Keep a requested year for matching, without sending it as part of the title.
export function titleOnly(query) {
  return keyword(query).replace(/(?:\s+(?:18|19|20)\d{2}|\s*\((?:18|19|20)\d{2}\))$/, "").trim();
}
export const clean = value => typeof value === "string" && value.length <= 140 &&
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
  const alias = s.match?.type === "alias" ? clean(s.match.text) : "";
  return item("wd-"+s.id, s.label, year, type, region(desc), "Wikidata", "https://www.wikidata.org/wiki/"+s.id,
    alias && alias !== s.label ? [alias] : []);
}
async function lookup(url, options, field, parse) {
  const res = await fetch(url, {credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",...options});
  if (!res.ok) throw new Error("检索接口未响应");
  const data = await res.json();
  if (!Array.isArray(data?.[field])) throw new Error("检索结果格式错误");
  return data[field].slice(0,20).map(parse).filter(Boolean);
}

export async function searchOnline(query, {signal,onWikidata}={}) {
  const q = titleOnly(query);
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
      lookup("https://www.wikidata.org/w/api.php?"+params,opts,"search",wikidata).then(rows=>{
        // Alias discovery should not wait for the slower of two independent sites.
        if (!signal?.aborted && onWikidata) onWikidata(searchMovies(rows,query));
        return rows;
      })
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
        first.aliases = [...new Set([...first.aliases,...entry.aliases])];
        if (!first.urls.some(u => u.url === entry.urls[0].url)) first.urls.push(...entry.urls);
      }
    }
    // Providers also return fuzzy matches, sometimes sharing just one character.
    // Keep titles and original-language aliases that actually match the search.
    return searchMovies([...rows.values()], query);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort",cancel);
  }
}
