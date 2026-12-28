import {compact,keyword,searchMovies} from './catalog.js';
import {iqiyi} from './iqiyi.js';
import {mango} from './mango.js';
import {commons} from './commons.js';
import {archive} from './archive.js';
import {firstPlayableEpisode} from './library.js';

// One independent deadline per source. Missing sites must not look like zero results.
export function liveSources(query){
  const q=keyword(query);
  if(!q)return [];
  const providers=[['爱奇艺',iqiyi],['芒果TV',mango],['维基共享资源',commons]];
  if(/^[a-z0-9 '!?():-]+$/i.test(q)&&/[a-z]/i.test(q))providers.push(['Internet Archive',archive]);
  return providers.map(([name,lookup])=>({name,lookup,status:'pending',films:[]}));
}

export async function checkSource(source,query,signal,timeout=9500){
  const q=keyword(query);
  if(!q||signal.aborted)return;
  const controller=new AbortController();
  const cancel=()=>controller.abort();
  signal.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,timeout);
  try{
    const phrase=q.replace(/\s+\(?(?:18|19|20)\d{2}\)?$/,'').trim();
    const films=await source.lookup(phrase,controller.signal);
    controller.signal.throwIfAborted();
    source.films=films;
    source.status='done';
  }catch{
    if(!signal.aborted)source.status=controller.signal.aborted?'timeout':'error';
  }finally{
    clearTimeout(timer);
    signal.removeEventListener('abort',cancel);
  }
}

export function relevant(films,query,local){
  const q=keyword(query);
  if(!q||!films.length)return [];
  const valid=new Set(searchMovies(films,q));
  // A known local alias may match the official title (海贼王 → 航海王).
  const name=compact(q);
  const aliases=new Set(local.filter(f=>f.aliases?.some(a=>compact(a)===name)).map(key));
  return films.filter(f=>valid.has(f)||aliases.has(key(f)));
}

export function exactTitle(query){
  const phrase=compact(keyword(query).replace(/\s+\(?(?:18|19|20)\d{2}\)?$/,''));
  return f=>[f.title,...(f.aliases||[])].some(s=>compact(s)===phrase);
}

const key=f=>[compact(f.title),f.year,f.type].join('|');
const indexed=u=>u.proof?.startsWith('https://pcw-api.iqiyi.com/albums/album/avlistinfo?aid=');
const same=(a,b)=>a.url===b.url||(indexed(a)&&a.proof===b.proof);
function updated(before,now){
  if(!before?.parts?.length||!now.parts?.length||!indexed(before))return now;
  const version=before.note.split(' · ')[0];
  const prefix=/版$/.test(version)?version+' · ':'';
  // A current page only covers a subset of a long series. Keep the rest
  // selectable, clearly identifying which episodes were checked this time.
  const old=before.parts.filter(([n])=>!now.checked?.includes(n)&&!now.parts.some(([m])=>n===m));
  if(!old.length)return {...now,note:prefix+now.note};
  const parts=[...now.parts,...old].sort(([a],[b])=>a-b);
  return {...now,parts,access:'partial',note:prefix+now.note+'。另有 '+old.length+' 集沿用片库记录，未实时核对',
    oldParts:new Set(old.map(([n])=>n))};
}

export function mergeLive(base,films,query){
  if(!films.length)return base;
  const rows=base.slice();
  const byKey=new Map(),byUrl=new Map();
  for(const [i,f] of rows.entries()){
    if(f.local)continue;
    if(f.year)byKey.set(key(f),i);
    for(const u of f.urls)byUrl.set(u.url,i);
  }
  for(const f of films){
    const i=byUrl.get(f.urls[0].url)??(f.year?byKey.get(key(f)):undefined);
    const prev=rows[i];
    const urls=prev?.urls.slice()||[];
    for(const link of f.urls){
      const pos=urls.findIndex(u=>same(u,link));
      if(pos<0)urls.push(link);
      else urls[pos]=updated(urls[pos],link);
    }
    const index=i??rows.length;
    const merged={...(prev||f),urls};
    // An online file may be the first playable edition of a catalog title.
    // Keep the work's identity and never splice sources from different cuts.
    if(firstPlayableEpisode(f)>=0&&(!prev||firstPlayableEpisode(prev)<0)){
      merged.episodes=f.episodes;
      merged.silent=f.silent;
      merged.caption=f.caption;
      merged.mediaPage=f.urls[0].url;
    }
    rows[index]=merged;
    if(f.year)byKey.set(key(f),index);
    for(const u of f.urls)byUrl.set(u.url,index);
  }
  // Keep the exact title ahead of sequels even if only a sequel is free.
  const exact=exactTitle(query);
  const rank=f=>{
    const group=firstPlayableEpisode(f)>=0?0:f.urls.some(u=>u.live&&u.access&&u.access!=='regional')?1:
      f.urls.some(u=>u.access&&u.live)?2:f.urls.some(u=>u.access&&u.access!=='library')?3:f.urls.some(u=>u.live)?4:5;
    return group+(exact(f)?0:6);
  };
  const buckets=Array.from({length:12},()=>[]);
  for(const f of rows)buckets[rank(f)].push(f);
  return buckets.flat();
}
