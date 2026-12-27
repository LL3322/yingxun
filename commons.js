// Commons indexes all kinds of video. Only use file-page metadata and links.
const origin = "https://commons.wikimedia.org";
const licensePattern = /^(?:Public domain|CC0|CC BY(?:-SA)? (?:[1234]\.0|2\.5))$/;
const excluded = /\b(?:trailers?|teasers?|clips?|extracts?|excerpts?|scenes?|compilations?|interviews?|making of|behind the scenes|reviews?|promo|featurette|outtakes?|test|episode[s]?|part \d+)\b|预告|預告|片段|花絮|剪辑|剪輯|访谈|訪談|解说|解說|混剪|上集|下集|第\s*\d+\s*集/i;
const disputed = /license review needed|disputed copyright|copyright violations|deletion requests|possibly unfree|no permission|no license/i;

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
  return {id:"commons-"+pageid,title,year,type,region:"其他",genres:[],aliases,
    urls:[{name:"维基共享资源",access:"regional",area:"部分地区",url,proof:url,note,live:true}]};
}

export async function commons(q,signal) {
  const title = q.replace(/\s+\(?(?:18|19|20)\d{2}\)?$/,"").trim();
  if (!title) return [];
  const params = new URLSearchParams({
    action:"query",origin:"*",format:"json",formatversion:"2",
    generator:"search",gsrnamespace:"6",gsrlimit:"12",
    gsrsearch:'filetype:video filesize:>10000 intitle:"'+title+'"',
    prop:"imageinfo",iiprop:"size|mime|extmetadata",iiextmetadatafilter:"LicenseShortName|Categories"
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
