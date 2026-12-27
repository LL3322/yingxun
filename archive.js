// Only query early cinema collections with explicit license metadata.
// Archive search returns records, not confirmation that a whole film plays.
import {clean} from './catalog.js';
const license=/^https?:\/\/creativecommons\.org\/(?:publicdomain\/(?:zero|mark)\/1\.0|licenses\/(?:publicdomain|by(?:-sa)?\/(?:[1-4]\.0|2\.5)))\/?$/i;
const reject=/\b(?:clip[s]?|trailer|excerpt|fragment[s]?|extract|still[s]?|part|episode[s]?|reel|interview|promo|teaser|compilation|chapter[s]?|footage|outtakes|music|soundtrack|review)\b/i;

export async function archive(q,signal){
  const params=new URLSearchParams({
    q:'(collection:silent_films OR collection:feature_films OR collection:Film_Noir OR collection:SciFi_Horror) AND mediatype:movies AND year:[1890 TO 1930] AND title:("'+q+'") AND licenseurl:*',
    'fl[]':'identifier,year,title,licenseurl,format,item_size,access-restricted-item',
    output:'json',rows:'12'
  });
  const r=await fetch('https://archive.org/advancedsearch.php?'+params,{
    credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal
  });
  if(!r.ok)throw Error('档案馆暂不可用');
  const docs=(await r.json())?.response?.docs;
  if(!Array.isArray(docs))throw Error('档案馆目录格式变更');
  const hits=[];
  for(const d of docs.slice(0,12)){
    const id=clean(d?.identifier),year=Number(d?.year);
    if(!/^[a-z0-9][a-z0-9_.-]{1,139}$/i.test(id)||d['access-restricted-item']||
       !Number.isInteger(year)||year<1890||year>1930||!(Number(d.item_size)>=40000000)||
       !license.test(clean(d.licenseurl))||!Array.isArray(d.format)||
       !d.format.some(f=>/MPEG4|h\.264|Ogg Video/i.test(f)))continue;
    const title=clean(d.title).replace(new RegExp('[ ._-]*\\(?\\b'+year+'\\b\\)?$'),'').trim();
    if(!title||reject.test(title))continue;
    const url='https://archive.org/details/'+id;
    hits.push({id:'ia-'+id,title,year,type:year<=1912?'短片':'电影',region:'其他',genres:['经典'],aliases:[],
      urls:[{name:'Internet Archive',access:'regional',area:'部分地区',url,proof:url,
        note:'馆藏页列有视频文件及开放许可，片长与完整性待确认',live:true}]});
  }
  return hits;
}
