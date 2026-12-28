import {clean,compact,keyword,titleOnly} from './catalog.js';
import {firstPlayableEpisode} from './library.js';
import {liveSources} from './live.js';

export const hasSource=film=>firstPlayableEpisode(film)>=0||film.urls.some(u=>u.access);
const sameRegion=(a,b)=>!a||!b||a==='其他'||b==='其他'||a===b;
export function sameWork(a,b){
  return !!a?.year&&a.year===b.year&&a.type===b.type&&sameRegion(a.region,b.region)
    &&compact(a.title)===compact(b.title);
}

// The site's general search aliases also contain actors, directors and studios.
// Use only a primary title or a title confirmed by a metadata provider.
export function recoveryTarget(rows,online,query,selected){
  const q=compact(titleOnly(query));
  if(!q)return;
  const candidates=rows.filter(f=>!f.local&&f.year&&(!selected||sameWork(selected,f))&&
    (compact(f.title)===q||online.some(m=>sameWork(f,m)&&m.aliases.some(a=>compact(a)===q))));
  if(candidates.length!==1||hasSource(candidates[0]))return;
  const film=candidates[0];
  return {film,metadata:online.find(m=>sameWork(film,m)),names:[],loading:true};
}

function safeTitle(value){
  const name=clean(value).replace(/[.,，。]/g,' ').replace(/[’‘]/g,"'").trim();
  return keyword(name);
}

// Fetch labels for one specific entity, never arbitrary pages from lookup results.
export async function alternateNames(target,query,signal){
  signal.throwIfAborted();
  const {film,metadata}=target;
  const qid=metadata?.urls.map(u=>u.url.match(/^https:\/\/www\.wikidata\.org\/wiki\/(Q[1-9]\d{0,13})$/)?.[1]).find(Boolean);
  const titles=[film.title,...(metadata?.aliases||[])];
  if(qid){
    const params=new URLSearchParams({action:'wbgetentities',ids:qid,props:'labels|aliases',
      languages:'zh|zh-cn|zh-hans|zh-hk|zh-tw|en|ja',format:'json',origin:'*'});
    try{
      const r=await fetch('https://www.wikidata.org/w/api.php?'+params,{
        signal:AbortSignal.any([signal,AbortSignal.timeout(4500)]),
        credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'
      });
      if(!r.ok)throw Error('名称查询失败');
      const entity=(await r.json())?.entities?.[qid];
      if(entity?.id!==qid||!entity.labels)throw Error('名称不匹配');
      const {labels,aliases}=entity;
      titles.push(labels.en?.value,labels['zh-hans']?.value,labels['zh-cn']?.value,labels.zh?.value,
        ...(Array.isArray(aliases?.zh)?aliases.zh.slice(0,3).map(a=>a?.value):[]),
        ...(film.region==='日本'?[labels.ja?.value]:[]),labels['zh-tw']?.value,labels['zh-hk']?.value);
    }catch{
      signal.throwIfAborted();
      target.nameError=true;
    }
  }
  signal.throwIfAborted();
  const seen=new Set([compact(titleOnly(query))]);
  return titles.map(safeTitle).filter(name=>{
    const key=compact(name);
    if(!key||seen.has(key))return false;
    seen.add(key);return true;
  });
}

// Keep the second round small. Local matching can use all verified labels.
export function alternateSources(target){
  const result=[];
  const languages=new Set();
  for(const alias of target.names){
    const language=/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(alias)?'ja':
      /\p{Script=Han}/u.test(alias)?'zh':'other';
    if(languages.has(language))continue;
    languages.add(language);
    for(const source of liveSources(alias)){
      if(source.name==='Internet Archive'&&target.film.year>1930)continue;
      if(['爱奇艺','芒果TV'].includes(source.name)&&language!=='zh')continue;
      result.push({...source,alias});
    }
  }
  return result;
}

// Translate only the matched edition for merging. Preserve the real provider,
// original filenames, access flags and episode list. Never change catalog rows.
export function editionHits(rows,target){
  const {film,names}=target;
  const keys=new Set([film.title,...names].map(compact));
  const hits=[];
  for(const row of rows){
    if(row.local||row.year!==film.year||row.type!==film.type||!sameRegion(film.region,row.region))continue;
    if(!keys.has(compact(row.title)))continue;
    if(row.id===film.id||(!row.urls.some(u=>u.live)&&!hasSource(row)))continue;
    hits.push({...row,title:film.title,matchedTitle:row.title});
  }
  return hits;
}
