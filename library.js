import {bunnySources} from './stream.js';

// Commons lists these silent originals as public domain. Keep their actual heights.
const classics = [
  ['幻影集','Émile Cohl',1908,'法国','f/f2/Fantasmagorie_(1908)',540,'vp9',98.20,33761285],
  ['小丑的噩梦','Émile Cohl',1908,'法国','4/44/Le_cauchemar_de_Fantoche_(1908)',576,'vp8',138.84,45104787],
  ['木偶间的一场戏剧','Émile Cohl',1908,'法国','1/13/Un_drame_chez_les_fantoches_(1908)',576,'vp8',205.12,97526377],
  ['恐龙葛蒂','Winsor McCay',1914,'美国','a/ac/Winsor_McCay_(1914)Gertie_the_Dinosaur',480,'vp8',1062.061,460838609],
  ['菲力猫去游泳','Otto Messmer',1922,'美国','7/73/Felix_In_The_Swim_(1922)',460,'vp9',396.78,58434582],
  ['菲力猫环游世界','Otto Messmer',1927,'美国','a/ac/The_Travel-Hog_(1927)',1062,'vp9',456.317,154459463]
].map(([title,author,year,region,path,quality,codec,seconds,bytes],i)=>{
  const file=path.split('/').pop()+'.webm';
  const url='https://upload.wikimedia.org/wikipedia/commons/'+path.replaceAll('(','%28').replaceAll(')','%29')+'.webm';
  const sources=[{name:'Wikimedia 原片',kind:'webm',mime:'video/webm; codecs="'+codec+'"',
    quality,url,bitrate:Math.round(8*bytes/seconds),bytes}];
  if(i===0)for(const [q,size] of [[540,6074927],[360,3447013]]){
    sources.push({name:'本站 MP4',kind:'mp4',url:'fantasmagorie-'+q+'.mp4',quality:q,bytes:size,bitrate:Math.round(size*8/seconds)});
  }
  return {id:'classic-'+(i+1),title,author,year,region,type:'动画电影',silent:true,genres:['短片','经典'],
    poster:'classic-'+(i+1)+'.jpg',caption:'无声短片 · '+Math.floor(seconds/60)+' 分 '+Math.floor(seconds%60)+' 秒',
    aliases:[author,file.replaceAll('_',' ').slice(0,-5),...(i>=4?['菲利克斯猫','Felix the Cat']:[])],
    urls:[{name:'Wikimedia Commons',url:'https://commons.wikimedia.org/wiki/File:'+file}],
    episodes:[{title:'正片',sources}]};
});

export const builtin = [
  {id:'bunny',title:'大雄兔',aliases:['大兔子','Big Buck Bunny','大熊兔'],type:'动画电影',region:'荷兰',year:2008,genres:['喜剧','短片'],
   poster:'rabbit.webp',silent:true,caption:'无声测试版 · 10 分 34 秒',
   urls:[{name:'哔哩哔哩',url:'https://www.bilibili.com/video/BV1Fb4111732/'},{name:'哔哩哔哩',url:'https://www.bilibili.com/video/BV1Zs411o7Ee/'}],
   episodes:[{title:'正片',sources:bunnySources()}]},
  {id:'earth',title:'从太空到云端',type:'纪录短片',region:'其他',genres:['自然','短片'],aliases:['地球','地球自转','飞越云层','NASA','Earth'],silent:true,
   caption:'无声短片集 · 共 2 集',poster:'earth.jpg',urls:[],
   episodes:['地球自转的 22 小时','飞越云层'].map((title,i)=>({
     title,sources:[
       {kind:'mp4',url:'earth-'+(i+1)+'-1080.mp4',quality:1080,name:'本站 MP4',bitrate:i?3350000:5800000},
       {kind:'mp4',url:'earth-'+(i+1)+'-720.mp4',quality:720,name:'本站 MP4',bitrate:i?1400000:2900000},
       {kind:'webm',quality:1080,name:'Wikimedia 原片',mime:'video/webm; codecs="vp9"',bitrate:i?4020000:11070000,
        url:'https://upload.wikimedia.org/wikipedia/commons/'+(i?'2/2d/Flight_over_clouds.webm':'9/94/DSCOVR_EPIC_Earth_Rotation.webm')}
     ]
   }))},
  ...classics
];

export function sourceGroups(episode) {
  const data = new Map([2160,1080,720,480,360].map(q=>[q,[]]));
  const seen=new Set();
  for (const source of episode?.sources || []) {
    const url=typeof source?.url==='string'?source.url.trim():'';
    const quality=Number(source?.quality);
    if (!url || seen.has(url) || !Number.isSafeInteger(quality) || quality<=0) continue;
    seen.add(url);
    if (!data.has(quality)) data.set(quality,[]);
    data.get(quality).push({...source,url,quality});
  }
  return [...data].sort(([a],[b])=>b-a);
}

// A catalog link, even a link to a free episode, cannot be fed to <video>.
export function firstPlayableEpisode(film){
  return film.episodes?.findIndex(ep=>sourceGroups(ep).some(([,files])=>files.length)) ?? -1;
}

export function filterMovies(entries, f){
  const direct = f.access==='direct' || f.access==='ready';
  const matches = u => {
    if (f.access==='live') return !!u.live && !!u.access;
    if (f.access==='offers') return !!u.access;
    if (f.access==='watch') return !!u.access && u.access!=='library';
    if (f.access==='domestic') return ['free','partial','public'].includes(u.access);
    return u.access===f.access;
  };
  return entries.filter(m=>
    (!f.type || f.type===m.type) &&
    (!f.region || f.region===m.region) &&
    (!f.genre || m.genres?.includes(f.genre)) &&
    (!f.year || (f.year==='old'?m.year>0&&m.year<2000:f.year===String(m.year))) &&
    (!f.access || direct || m.urls?.some(matches)) &&
    (!(f.ready || direct) || firstPlayableEpisode(m)>=0)
  );
}

export function mergeFilms(list, extra) {
  const key=m=>m.title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')+'|'+m.year+'|'+m.type;
  const seen=new Map(list.map(m=>[key(m),m]));
  const result=list.slice();
  for(const item of extra){
    const prev=seen.get(key(item));
    if(prev) continue;
    seen.set(key(item),item);result.push(item);
  }
  return result;
}

export async function localSeries(files){
  const episodes=[];
  for(const file of [...files].sort((a,b)=>a.name.localeCompare(b.name,'zh',{numeric:true}))){
    const url=URL.createObjectURL(file);
    const v=document.createElement('video');
    const height=await new Promise(resolve=>{
      const finish=n=>{clearTimeout(timer);v.onloadedmetadata=v.onerror=null;resolve(n)};
      const timer=setTimeout(()=>finish(0),5500);
      v.preload='metadata';v.onloadedmetadata=()=>finish(Math.min(v.videoHeight,v.videoWidth||v.videoHeight));v.onerror=()=>finish(0);v.src=url;
    });
    v.removeAttribute('src');v.load();
    if(!height){URL.revokeObjectURL(url);continue}
    episodes.push({title:file.name,sources:[{kind:'local',name:'本机文件',url,quality:height}]});
  }
  if(!episodes.length)return null;
  return {id:'device',local:true,title:episodes.length>1?'本地播放列表':episodes[0].title,type:'本地视频',
    caption:episodes.length+' 个文件 · 仅本机',urls:[],episodes,aliases:episodes.map(e=>e.title)};
}
