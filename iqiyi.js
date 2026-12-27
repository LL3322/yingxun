import {clean,compact} from './catalog.js';

const endpoint='https://m.iqiyi.com/search.html?key=';
const episodeAPI='https://pcw-api.iqiyi.com/albums/album/avlistinfo?aid=';
const options=signal=>({credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal});
const video=raw=>typeof raw==='string' && /^https?:\/\/www\.iqiyi\.com\/v_[a-z0-9]+\.html$/i.test(raw)
  ? raw.replace(/^http:/,'https:') : '';
const genres=new Set('剧情 喜剧 爱情 动作 奇幻 科幻 动画 冒险 战争 家庭 运动 悬疑 历史 犯罪 青春'.split(' '));
const locations=new Set('中国大陆 中国香港 中国台湾 日本 美国 英国 法国 韩国 德国 印度 泰国 意大利 加拿大 俄罗斯 澳大利亚'.split(' '));
function area(x,tags){
  for(const t of [x.region,...tags]){
    if(t==='内地')return '中国大陆';
    if(locations.has(t))return t;
  }
  return '其他';
}
function parseDoc(x,proof){
  if(x?.siteId!=='iqiyi'||!['1','2','4'].includes(x.channelId)||x.contentType!==1||
     ![1,3].includes(x.episode_type)||!Array.isArray(x.videoinfos))return;
  const title=clean(x.albumTitle), year=Number(String(x.releaseDate).slice(0,4));
  const id=x.qipu_id??x.albumId;
  if(!title||/片花|预告|花絮|精彩集锦|精选集|解说合集|催泪合集|幕后|混剪|速看|抢先看|精华版/.test(title)||
      !Number.isSafeInteger(id)||id<1||!Number.isInteger(year)||year<1888||year>new Date().getFullYear())return;
  const total=x.itemTotalNumber;
  if(!Number.isSafeInteger(total)||total<0)return;
  const movie=total===1;
  if(!movie&&x.channelId==='1')return;
  const tags=typeof x.three_category_v2==='string'?x.three_category_v2.split(','):[];
  const anime=x.channelId==='4'||tags.includes('动画')||tags.includes('动画电影');
  const type=movie?(anime?'动画电影':'电影'):(anime?'动漫':'剧集');
  const videos=x.videoinfos.filter(v=>Number.isSafeInteger(v?.itemNumber)&&v.itemNumber>0&&(!total||v.itemNumber<=total)&&
    Number.isFinite(v.timeLength)&&v.timeLength>=(movie?3600:180)&&video(v.itemLink)&&
    !/片花|预告|花絮|抢先看|仅供试看/.test(v.itemTitle));
  if(!videos.length)return;
  const v=videos[0];
  const blocked=new Set(videos.filter(v=>v.is_vip!==false||v.is_pay!==false||v.pay_mark_url||v.play_mode!==1||
    /试看|试播/.test(v.itemTitle)).map(v=>v.itemNumber));
  const free=videos.filter(v=>!blocked.has(v.itemNumber));
  const link={name:'爱奇艺',url:video(v.itemLink),proof,live:true};
  if(!movie)link.checked=videos.map(v=>v.itemNumber);
  const duration=movie?Math.round(v.timeLength/60)+' 分钟 · ':'';
  if(movie&&free.includes(v)&&x.isPurchase===0&&!x.paymark){
    link.access='free';
    link.note=duration+'平台标记免费，完整播放权限以原站为准';
  }else if(!movie&&free.length){
    const parts=new Map(free.map(v=>[v.itemNumber,video(v.itemLink)]));
    setParts(link,parts,total,x.isPurchase===0&&!x.paymark);
  }else{
    const paid=!!x.paymark||x.isPurchase>0||videos.some(v=>v.is_vip===true||v.is_pay===true);
    const trial=videos.every(v=>/试看|试播/.test(v.itemTitle));
    link.status=trial?'trial':paid?'paid':'unknown';
    link.note=duration+(trial?'平台标记仅可试看':paid?'平台有会员或付费标记':'未能确认免费权限');
  }
  const english=clean(x.albumEnglishTitle);
  const film={id:'iq-live-'+id,title,year,type,region:area(x,tags),genres:tags.filter(t=>genres.has(t)).slice(0,3),
    aliases:english?[english]:[],urls:[link]};
  return {film,id,total,videos,blocked,movie,canBeFree:x.isPurchase===0&&!x.paymark};
}
function setParts(link,parts,total,canBeFree){
  link.parts=[...parts].sort(([a],[b])=>a-b);
  link.url=link.parts[0][1];
  link.access=canBeFree&&total===parts.size?'free':'partial';
  link.note='目录标记 '+parts.size+' 集免费'+(total?' · 共 '+total+' 集':'')+'，按下方集号选择';
}

// A search preview can omit the middle of an album. Get the first page for
// up to two series, and only accept a directory that matches the preview.
async function expand(item,signal){
  const {film,id,videos,total,canBeFree}=item;
  const proof=episodeAPI+id+'&page=1&size=100';
  const r=await fetch(proof,options(signal));
  if(!r.ok)return;
  const {code,data}=await r.json();
  if(code!=='A00000'||String(data?.albumId)!==String(id)||!Array.isArray(data.epsodelist))return;
  const preview=new Map(videos.map(v=>[v.itemNumber,v]));
  if(!data.epsodelist.some(e=>e&&video(e.playUrl)&&video(e.playUrl)===video(preview.get(e.order)?.itemLink)))return;
  const parts=new Map();
  for(const e of data.epsodelist){
    if(!Number.isSafeInteger(e?.order)||e.order<1||e.order>100||(total&&e.order>total)||
       e.contentType!==1||e.effective!==true||e.payMark!==0||!video(e.playUrl))continue;
    const v=preview.get(e.order);
    if(item.blocked.has(e.order)||(v&&video(v.itemLink)!==video(e.playUrl))||/试看|试播|预告|花絮/.test(e.name))continue;
    parts.set(e.order,video(e.playUrl));
  }
  const link=film.urls[0];
  if(parts.size){
    delete link.status;
    link.checked=data.epsodelist.map(e=>e?.order);
    link.proof=proof;
    setParts(link,parts,total,canBeFree);
  }else if(link.parts?.length){
    delete link.parts;delete link.access;
    link.status='unknown';
    link.note='两个目录的集数或权限标记不一致';
  }
}

export async function iqiyi(q,signal){
  const proof=endpoint+encodeURIComponent(q);
  const r=await fetch(proof,options(signal));
  if(!r.ok)throw Error('爱奇艺暂不可用');
  const html=await r.text();
  // Treat the page only as text. Never execute scripts or insert any HTML.
  const match=html.match(/window\.__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\})\s*;\s*(?:\(function\(|<\/script>)/);
  const docs=match&&JSON.parse(match[1])?.search?.searchResult?.docs;
  if(!Array.isArray(docs))throw Error('爱奇艺目录格式变更');
  const items=docs.slice(0,20).map(x=>parseDoc(x,proof)).filter(Boolean);
  const series=items.filter(x=>!x.movie&&x.videos.length!==x.total&&compact(x.film.title).includes(compact(q))).slice(0,2);
  await Promise.allSettled(series.map(x=>expand(x,signal)));
  signal.throwIfAborted();
  return items.map(x=>x.film);
}
