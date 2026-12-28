// A search reads only Commons metadata. The player probes the selected original later.
const origin = "https://commons.wikimedia.org";
const licensePattern = /^(?:Public domain|CC0|CC BY(?:-SA)? (?:[1234]\.0|2\.5))$/;
const excluded = /\b(?:trailers?|teasers?|clips?|extracts?|excerpts?|scenes?|compilations?|interviews?|making of|behind the scenes|reviews?|promo|featurette|outtakes?|test|episode[s]?|part \d+)\b|预告|預告|片段|花絮|剪辑|剪輯|访谈|訪談|解说|解說|混剪|上集|下集|第\s*\d+\s*集/i;
const disputed = /license review needed|disputed copyright|copyright violations|deletion requests|possibly unfree|no permission|no license/i;
const videoTypes = new Map([
  ["vp8",'video/webm; codecs="vp8"'],["V_VP8",'video/webm; codecs="vp8"'],
  ["vp9",'video/webm; codecs="vp9"'],["V_VP9",'video/webm; codecs="vp9"'],
  ["V_AV1","video/webm"] // No AV1 profile in getID3. Let the browser inspect the file.
]);

// getID3 metadata is encoded as nested name/value lists in the imageinfo API.
function fields(items) {
  if (!Array.isArray(items) || !items.every(item => typeof item?.name === "string")) return {};
  const values = Object.fromEntries(items.map(({name,value}) => [name,value]));
  return Object.keys(values).length === items.length ? values : {};
}

function silentOriginal(info,file) {
  const {extmetadata:ext,url,size,metadata,duration,width,height} = info;
  if (info.mime !== "video/webm" || !["Public domain","CC0"].includes(ext.LicenseShortName.value) ||
      ext.Restrictions?.value !== "" || ext.AttributionRequired?.value !== "false" ||
      ext.Copyrighted?.value !== "False" || !Number.isSafeInteger(size) || size < 1 ||
      typeof url !== "string") return;

  // Keep the exact Commons original, without tracking parameters. No redirected
  // page, transcode template or other host is turned into a video candidate.
  const path = url.split("?")[0];
  const match = path.match(/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/([a-f0-9])\/\1[a-f0-9]\/([^/?#\\]+\.webm)$/i);
  if (!match) return;
  try {
    if (decodeURIComponent(match[2]) !== file.slice(5).replaceAll(" ","_")) return;
  } catch { return; }

  // A "silent film" category can also describe a version with new music.
  // Require a complete single video stream accounting for the container bitrate.
  const meta = fields(metadata);
  const video = fields(meta.video);
  if (Object.hasOwn(meta,"audio") || Object.hasOwn(meta,"error") || !meta.GETID3_VERSION ||
      !["webm","matroska"].includes(meta.fileformat) || meta.mime_type !== info.mime ||
      meta.filesize !== size || meta.playtime_seconds !== duration ||
      !Array.isArray(video.streams) || video.streams.length !== 1 ||
      !Number.isFinite(video.bitrate) || Math.abs(video.bitrate - 8*size/duration) > 1) return;
  const stream = fields(video.streams[0]?.value);
  const mime = videoTypes.get(stream.dataformat);
  const w = stream.resolution_x, h = stream.resolution_y;
  if (!mime || video.dataformat !== stream.dataformat ||
      ![w,h].every(n => Number.isSafeInteger(n) && n > 0 && n <= 16384) ||
      video.resolution_x !== w || video.resolution_y !== h ||
      stream.display_unit !== "pixels" || stream.display_x !== width || stream.display_y !== height) return;
  return {name:"Wikimedia 原片",kind:"webm",mime,
    width:w,quality:h,...(width !== w || height !== h ? {displaySize:[width,height]} : {}),
    bytes:size,bitrate:Math.round(video.bitrate),url:path};
}

function movie(page) {
  const {title:file, pageid, ns} = page ?? {};
  if (ns !== 6 || !Number.isSafeInteger(pageid) || pageid < 1 || typeof file !== "string" ||
      !/^File:[^<>"\\/#?|\p{Cc}\p{Cf}]{1,180}\.(?:webm|ogv|mp4)$/iu.test(file)) return;
  const info = page.imageinfo?.[0];
  const {width, height, duration, mime, extmetadata} = info ?? {};
  const categories = extmetadata?.Categories?.value;
  const license = extmetadata?.LicenseShortName?.value;
  if (typeof license !== "string" || !licensePattern.test(license) ||
      typeof categories !== "string" || disputed.test(categories) ||
      !["video/webm","video/ogg","application/ogg","video/mp4"].includes(mime) ||
      ![width,height].every(v => Number.isSafeInteger(v) && v > 0 && v <= 16384) ||
      !Number.isFinite(duration) || duration < 300 || duration > 21600) return;

  const stem = file.slice(5,file.lastIndexOf(".")).replaceAll("_"," ").trim();
  if (excluded.test(stem) || /\b(?:trailers?|film clips?|film excerpts?)\b/i.test(categories)) return;
  // Require a film category. For shorter works, also require explicit evidence
  // of a short film or of a complete movie, not just a long excerpt.
  const short = /\bshort films\b/i.test(categories);
  const complete = /\(complete video\)/i.test(categories) && /\bmovie\b/i.test(stem);
  if (!short && !complete && (duration < 2400 ||
      !/\b(?:videos of films|films videos|feature films)\b/i.test(categories))) return;

  const dated = categories.match(/\bfilms(?: in [^|]+?)? from (\d{4})(?:\||$)/i);
  const marked = stem.match(/[(（]((?:18|19|20)\d{2})[,，)）]|[ 》]((?:18|19|20)\d{2})年?$/);
  const y = Number(dated?.[1] || marked?.[1] || marked?.[2]);
  const year = y >= 1888 && y <= new Date().getFullYear() ? y : null;
  let title = marked && year ? stem.slice(0,marked.index).trim() : stem;
  title = title.replace(/^《|》$/g,"").replace(/\s+(?:movie )?(?:4k|[0-9]{3,4}p|alt|small|medium|large)$/i,"").trim();
  if (!title) return;
  // Preserve both names on bilingual files, so either language can find them.
  const bilingual = title.match(/^([A-Za-z][^()]*?)\s+\(?(\p{Script=Han}{2,})\)?$/u);
  const aliases = bilingual ? [bilingual[1]] : [];
  if (bilingual) title = bilingual[2];

  const type = duration < 2400 ? "短片" :
    /animated films|animated videos|动画片|動畫片/i.test(categories+" "+stem) ? "动画电影" :
    /documentary films/i.test(categories) ? "纪录片" : "电影";
  const url = origin+"/wiki/File:"+encodeURIComponent(file.slice(5).replaceAll(" ","_"));
  const note = width+"×"+height+" · 约 "+Math.round(duration/60)+" 分钟 · 页面标注 "+license;
  const credit = {name:"维基共享资源",access:"regional",area:"部分地区",url,proof:url,note,live:true};
  const film = {id:"commons-"+pageid,title,year,type,region:"其他",genres:[],aliases,urls:[credit]};
  const source = silentOriginal(info,file);
  if (source) {
    film.silent = true;
    film.caption = "无声版 · 约 "+Math.round(duration/60)+" 分钟";
    film.episodes = [{title:"正片",sources:[source]}];
  }
  return film;
}

export async function commons(q,signal) {
  const title = q.replace(/\s+\(?(?:18|19|20)\d{2}\)?$/,"").trim();
  if (!title) return [];
  const params = new URLSearchParams({
    action:"query",origin:"*",format:"json",formatversion:"2",
    generator:"search",gsrnamespace:"6",gsrlimit:"12",
    gsrsearch:'filetype:video filesize:>10000 intitle:"'+title+'"',
    prop:"imageinfo",iiprop:"url|size|mime|metadata|extmetadata",
    iiextmetadatafilter:"LicenseShortName|Categories|Restrictions|Copyrighted|AttributionRequired"
  });
  const response = await fetch(origin+"/w/api.php?"+params,{
    credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",cache:"no-store",signal
  });
  if (!response.ok) throw new Error("维基共享资源检索失败");
  const body = await response.json();
  if (body?.error || body?.errors) throw new Error("维基共享资源检索失败");
  if (body?.batchcomplete === true && body.query === undefined) return [];
  const pages = body?.query?.pages;
  if (!Array.isArray(pages)) throw new Error("维基共享资源检索结果格式错误");
  return pages.slice(0,12).sort((a,b) =>
    (b?.imageinfo?.[0]?.height ?? 0) - (a?.imageinfo?.[0]?.height ?? 0)
  ).map(movie).filter(Boolean);
}
