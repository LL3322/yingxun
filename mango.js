import {clean,compact,keyword,searchMovies} from './catalog.js';

const suggestions='https://mobileso.bz.mgtv.com/pc/suggest/v1?src=mgtv&q=';
const directory='https://mobile-thor.api.mgtv.com/v1/vod/info?src=mgtv&platform=4&clipId=';
const id=value=>typeof value==='string' && /^[1-9]\d{0,11}$/.test(value);
const extra=/速看|精编|剪辑|解说|先导|花絮|特辑|抢先|预告|片段|片花|精华|看点|混剪|幕后|探班|纯享版|解读|直拍|cut版|首映礼|番外|彩蛋|试看/i;
const genres=new Set('剧情 喜剧 动作 冒险 爱情 家庭 科幻 奇幻 运动 犯罪 校园 悬疑 青春 都市 古装 历史 战争 惊悚 恐怖'.split(' '));
const invalid=()=>new Error('芒果TV目录格式变更');

async function getData(url,signal){
  const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal});
  if(!r.ok)throw Error('芒果TV暂不可用');
  const body=await r.json();
  if(body?.code!==200||!body.data)throw invalid();
  return body.data;
}

// The suggestion can point at a trailer. Use only the numeric album ID and
// consult the official directory before constructing any outbound link.
function candidates(rows,q){
  const seen=new Set(),items=[];
  for(const row of rows.slice(0,30)){
    const title=clean(row?.title);
    if(!title||extra.test(title))continue;
    let cid;
    if(row.type===3&&typeof row.url==='string'){
      cid=row.url.match(/^(?:https:)?\/\/www\.mgtv\.com\/b\/([1-9]\d{0,11})\/[1-9]\d{0,11}\.html(?:\?fpa=se)?$/)?.[1];
    }else if(row.type===1&&Number.isSafeInteger(row.cid)){
      cid=String(row.cid);
    }
    if(!id(cid)||seen.has(cid))continue;
    seen.add(cid);
    items.push({cid,title});
  }
  // Within equal match scores, prefer the closest title over long spin-offs.
  items.sort((a,b)=>compact(a.title).length-compact(b.title).length);
  return searchMovies(items,q,2);
}

function detail({info,template},{cid,title}){
  const {clip,video,fstlvlTypeId:channel,pay}=info||{};
  const modules=template?.modules;
  if(!clip||!video||!Array.isArray(modules)||!clean(clip.clipName)||!id(clip.clipId))throw invalid();
  if(clip.clipId!==cid||compact(clean(clip.clipName))!==compact(title)||
     !['3','2','50'].includes(channel)||!id(video.videoId)||video.isIntact!=='1')return;
  const total=Number(clip.serialCount),movie=channel==='3';
  if(!Number.isSafeInteger(total)||total<1||total>9999||(movie&&total!==1))return;
  const rows=[];
  for(const mod of modules){
    const filters=mod?.media?.filters;
    if(!Array.isArray(filters))continue;
    for(const group of filters){
      if(group?.contentType!=='feature')continue;
      if(!Array.isArray(group.list))throw invalid();
      for(const v of group.list){
        if(v?.clipId!==cid||!id(v.videoId)||v.isIntact!==1||extra.test(v.title))continue;
        const n=Number(v.serialno);
        if(!Number.isInteger(n)||n<1||n>total)continue;
        if(movie){
          if(v.videoId!==video.videoId||!/^0?[1-9]:[0-5]\d:[0-5]\d$/.test(v.rbTitle)||
             compact(clean(v.title))!==compact(title))continue;
        }else if(v.rbTitle!=='第'+n+'集')continue;
        const label=v.cornerLabelStyle?.font;
        const trial=/试看|试播/.test(label);
        const paid=v.vipMark===1||/VIP|付费|购买|用券/i.test(label)||(v.videoId===video.videoId&&pay==='1');
        const free=!paid&&v.vipMark===0&&[undefined,'','免费','正片'].includes(label)&&
          (v.videoId!==video.videoId||pay==='0');
        rows.push({n,paid,free,trial,videoId:v.videoId,duration:v.rbTitle});
      }
    }
  }
  const current=rows.find(v=>v.videoId===video.videoId);
  if(!current)return;
  const urlFor=v=>'https://www.mgtv.com/b/'+cid+'/'+v.videoId+'.html';
  const link={name:'芒果TV',url:urlFor(current),live:true};
  const blocked=new Set(rows.filter(v=>!v.free).map(v=>v.n));
  const free=rows.filter(v=>!blocked.has(v.n));
  if(movie&&free.length){
    link.access='free';
    link.note='正片 '+current.duration+' · 平台标记免费，播放权限以原站为准';
  }else if(!movie&&free.length){
    const parts=new Map(free.map(v=>[v.n,urlFor(v)]));
    link.parts=[...parts].sort(([a],[b])=>a-b);
    link.checked=rows.map(v=>v.n);
    link.access='partial';
    link.url=link.parts[0][1];
    link.note='目录标记 '+parts.size+' 集免费 · 共 '+total+' 集，按下方集号选择';
  }else{
    const paid=rows.every(v=>v.paid);
    const trial=rows.every(v=>v.trial);
    link.status=trial?'trial':paid?'paid':'unknown';
    link.note=trial?'平台标记仅可试看':paid?'平台有会员或付费标记':'未能确认免费权限';
  }
  link.proof=link.url;
  const meta=modules.find(m=>m?.clipInfo)?.clipInfo;
  const year=Number(String(meta?.releaseTime).slice(0,4));
  const tags=clean(clip.kind).split('/');
  const type=movie?(tags.includes('动画')?'动画电影':'电影'):(channel==='50'?'动漫':'剧集');
  const area=clean(meta?.area).split(' ')[0];
  const region=['内地','中国','中国大陆'].includes(area)?'中国大陆':
    ['香港','台湾'].includes(area)?'中国'+area:area||'其他';
  return {id:'mg-live-'+cid,title,type,year:Number.isInteger(year)&&year>=1888&&year<=new Date().getFullYear()?year:null,
    region,genres:tags.filter(t=>genres.has(t)).slice(0,3),aliases:[],urls:[link]};
}

export async function mango(q,signal){
  q=keyword(q);
  if(!q)return [];
  const data=await getData(suggestions+encodeURIComponent(q),signal);
  if(!Array.isArray(data.suggest))throw invalid();
  const checks=await Promise.allSettled(candidates(data.suggest,q).map(async item=>
    detail(await getData(directory+item.cid,signal),item)));
  signal?.throwIfAborted();
  const films=checks.filter(r=>r.status==='fulfilled'&&r.value).map(r=>r.value);
  const error=checks.find(r=>r.status==='rejected');
  if(error&&!films.length)throw error.reason;
  return films;
}
