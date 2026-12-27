import {loadCatalog,loadSupplements,searchMovies,searchOnline,linkedPart} from './catalog.js';
import {builtin,filterMovies,mergeFilms,localSeries} from './library.js';
import {by,el,action,link,icon,toast,inspect,createQuality,closePopup,labelQ} from './controls.js';
import {initWatch} from './watch.js';

const input=by('query'), list=by('list'), suggest=by('suggestions');
const info=by('info'), body=by('infoBody');
const state={type:'',region:'',genre:'',year:'',access:''};
const accessHints={
  offers:'按作品计数，多个平台和分集只算一次。限区和借阅入口有使用条件，外站画质需在平台确认。',
  watch:'只看有非借阅入口的作品。包含内地平台和限区入口，部分作品仅开放部分集数。',
  direct:'选择画质可检测本站线路。公版影片为无声版本。',
  ready:'按当前设备和网络检测，每次最多同时检查 3 部。切换来源可停止后续检测。',
  domestic:'内地平台的免费目录、部分免费集数和央视公开节目。点片名查看版本与集数。',
  free:'平台目录标为免费。剧集按当前专辑收录，实际播放权限和画质以平台为准。',
  partial:'仅列出目录标为免费的集数。点「部分集免费」查看集号和版本。',
  public:'央视网公开节目，可在详情里选集。暂未核实能否全程免费观看。',
  regional:'地区平台的广告免费、公开放映或发行方入口。各地片单不同，未核实你所在地区的权限。',
  library:'需要合作图书馆的有效借阅证。可借片目、借阅额度和地区取决于所属图书馆。'
};
const key='yingxun.recent.v1';
let recent=[];
try{
  const data=JSON.parse(localStorage.getItem(key)||'[]');
  if(Array.isArray(data))recent=data.filter(x=>typeof x?.title==='string').slice(0,25);
}catch{}
function remember(film,index=0,quality=0){
  if(film.local)return;
  const entry={id:film.id,title:film.title,index,quality};
  recent=[entry,...recent.filter(x=>x.title!==entry.title||!!x.quality!==!!quality)].slice(0,25);
  store();
}
function store(){try{localStorage.setItem(key,JSON.stringify(recent))}catch{}}
const qualityButton=createQuality((...args)=>{if(info.open)info.close();play(...args)});
const play=initWatch({qualityButton,remember,toast});
let all=builtin.slice(),matched=all,term='',limit=12,net,request=0,renderID=0,local=null;
let issue='正在加载片库…',network='',cursor=-1,online=[];
const isLink=value=>/https?:\/\/|www\.|b23\.tv\/|v\.qq\.com\/|bilibili\.com\//i.test(value);
const openInfo=title=>{
  closePopup();hideOptions();by('infoTitle').textContent=title;body.replaceChildren();
  if(!info.open)info.showModal();
};
info.querySelector('[data-close]').onclick=()=>info.close();
info.addEventListener('click',e=>{
  if(e.target!==info)return;
  const box=info.getBoundingClientRect();
  if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)info.close();
});
function help(){
  openInfo('搜索和播放');
  body.append(el('h3','先搜片名，也可以直接筛选'),
    el('p','输入片名、别名或年份，按回车搜索。提交片名会同时查询本机片库、Bangumi 和 Wikidata。输入建议、已收录的影片链接和本地文件只在浏览器里处理。'),
    el('h3','画质右边的数字是什么意思？'),
    el('p','数字代表这一集通过当前设备检测的片源数。0 表示没有可选的片源。选择画质后会测延迟、传输速度与稳定性。线路异常时优先尝试同画质的其他来源。'),
    el('h3','如何找免费版本？'),
    el('p','在「全部来源」中选「内地平台入口」，也可以单独看「平台免费区」或「部分集免费」。点片名查看具体集数和版本。长篇可先选集数范围，再跳转到原站。限区入口受当地版权限制，图书馆借阅需要合作馆的借阅证。海外作品可尝试外文原名。'),
    el('p','外站入口按收录时的页面分类，可能含广告、要求登录或仅部分集免费，不计入画质数量。部分年份来自平台上架日期。映寻不读取平台账号。选择「站内片源」可浏览本站版本，「站内可播检测」会逐部请求视频数据，消耗一定流量。'),
    el('h3','本地文件与播放记录'),
    el('p','多选本地文件可按文件名顺序选集。视频不会上传。最近 25 条搜索和播放记录保存在此浏览器，可在「记录」清空。'));
}
by('help').onclick=by('privacy').onclick=help;
by('credits').onclick=()=>{
  openInfo('片源与授权');
  body.append(el('h3','大雄兔 · Big Buck Bunny'),
    el('p','© 2008 Blender Foundation / www.bigbuckbunny.org。Sunflower 版本改动 © 2013 Janus B. Kristensen。播放 Akamai 测试流的独立视频轨，无音频，含帧号与片尾。封面取自项目剧照。'),
    link('作品与授权','https://peach.blender.org/about/'),link('CC BY 3.0','https://creativecommons.org/licenses/by/3.0/'),link('测试流','https://dash.akamaized.net/akamai/bbb_30fps/bbb_30fps.mpd'),
    el('h3','从太空到云端 · 本站选编'),
    el('p','第一集来自 NASA/GSFC 的 DSCOVR EPIC Earth Rotation，美国公有领域。第二集 Flight over clouds 由 L. Shyamal 以 CC0 发布。保留 WebM 原片入口，并提供本站转码的无声 MP4。方形与竖屏按短边标注画质。'),
    link('地球自转','https://commons.wikimedia.org/wiki/File:DSCOVR_EPIC_Earth_Rotation.webm'),link('飞越云层','https://commons.wikimedia.org/wiki/File:Flight_over_clouds.webm'),
    link('CC0','https://creativecommons.org/publicdomain/zero/1.0/'),
    el('h3','经典无声电影与动画'),
    el('p','视频来自 Wikimedia Commons，文件页标注为公有领域。中文片名为展示用译名。《幻影集》另提供本站转码的 540P 和 360P 版本。'),
    ...all.filter(f=>f.author).map(f=>link(f.title+' · '+f.author+' · '+f.year,f.urls[0].url)),
    el('h3','外站入口'),
    el('p','入口跳转原平台。免费标记来自收录时的平台目录、节目页或地区索引，未逐部核实全片播放权限。地区入口及图书馆借阅另列。年份缺失时不显示，部分年份来自平台上架日期。'),
    el('h3','在线片目'),
    el('p','在线检索提供作品信息和条目链接。具体版本及播放权限见平台说明。'),
    link('Bangumi 番组计划','https://bgm.tv/'),link('Wikidata · CC0','https://www.wikidata.org/wiki/Wikidata:Data_access'));
};
by('history').onclick=()=>{
  openInfo('搜索与播放记录');
  if(!recent.length){body.append(el('p','还没有记录。'));return}
  for(const entry of recent){
    const b=action('',()=>{
      info.close();
      const film=all.find(f=>f.id===entry.id);
      if(entry.quality&&film?.episodes?.[entry.index])play(film,entry.index,entry.quality);
      else search(entry.title);
    },'recent');
    const note=entry.quality?(entry.index?'第 '+(entry.index+1)+' 集 · ':'')+labelQ(entry.quality):'搜索';
    b.append(el('span',entry.title),el('small',note));body.append(b);
  }
  body.append(action('清空记录',()=>{recent=[];store();info.close();toast('本机记录已清空')},'sub'));
};
function channels(film){
  const items=(film.urls||[]).filter(u=>u.access && (state.access!=='watch' || u.access!=='library'));
  // Show the selected category or the shared episode first, keeping the other versions.
  const priority = {free:0,public:1,partial:2,regional:3,library:4};
  return items.sort((a,b)=>Number(!!linkedPart(b,term))-Number(!!linkedPart(a,term))
    || Number(b.access===state.access)-Number(a.access===state.access)
    || priority[a.access]-priority[b.access]);
}
function externalEntry(u){
  const box=el('section','','channel');
  const title=el('h3',u.name);
  const tags={free:'平台免费区',partial:'部分集免费',public:'公开节目',regional:'限区入口 · '+u.area,library:'需合作馆借阅证'};
  title.append(el('small',tags[u.access],u.access));
  const controls=el('div','','channelLinks');
  box.append(title,el('p',u.note),controls);
  if(u.parts?.length){
    const part=linkedPart(u,term)||u.parts[0];
    const select=el('select');
    const name=u.name+' '+u.note.split(' · ')[0];
    select.setAttribute('aria-label',name+'选集');
    const target=link('打开该集',part[1]);
    const cctv=u.access==='public' && u.url.includes('/VIDA');
    const proof=link(cctv?'节目单':'收录依据',cctv?u.url:u.proof);
    function showParts(parts,selected=parts[0][0]){
      select.replaceChildren(...parts.map(([n])=>new Option('第 '+n+' 集',n)));
      select.value=String(selected);
      select.onchange=()=>{
        const [n,url]=parts[select.selectedIndex];
        target.href=url;
        if(u.proof.startsWith('https://pcw-api.iqiyi.com/')){
          const dir=new URL(u.proof);
          dir.searchParams.set('page',Math.ceil(n/100));
          proof.href=dir.href;
        }
      };
      select.onchange();
    }
    if(u.parts.length>100){
      const range=el('select');
      range.setAttribute('aria-label',name+'集数范围');
      const pages=[];
      for(let i=0;i<u.parts.length;i+=100){
        const page=u.parts.slice(i,i+100);
        range.add(new Option(page[0][0]+'–'+page.at(-1)[0]+' 集',pages.length));
        pages.push(page);
      }
      range.selectedIndex=Math.floor(u.parts.indexOf(part)/100);
      range.onchange=()=>showParts(pages[range.selectedIndex]);
      controls.append(range);
      showParts(pages[range.selectedIndex],part[0]);
    }else showParts(u.parts,part[0]);
    controls.append(select,target,proof);
  }else{
    controls.append(link(u.access==='library'?'前往借阅':'前往观看',u.url));
    if(u.proof!==u.url)controls.append(link('收录依据',u.proof));
  }
  return box;
}
function displayName(film){
  if(!film.id?.startsWith('w-') || !/\p{Script=Latin}/u.test(film.title) || /\p{Script=Han}/u.test(film.title))return film.title;
  const zh=film.aliases?.find(s=>/\p{Script=Han}/u.test(s));
  return zh ? zh+' · '+film.title : film.title;
}
function filmInfo(film){
  openInfo(displayName(film));
  body.append(el('p',[film.year,film.region,film.type,...(film.genres||[])].filter(Boolean).join(' · ')));
  if(film.episodes){
    body.append(el('p',film.local?'仅在当前浏览器播放。':[film.author,film.caption].filter(Boolean).join(' · ')));
    film.episodes.forEach((ep,i)=>{
      const item=el('div','','episodeRow');
      item.append(el('span',film.episodes.length>1?(i+1)+'  '+ep.title:ep.title),qualityButton(film,i));
      body.append(item);
    });
    if(film.author)body.append(link('作品与授权',film.urls[0].url));
    else if(!film.local)body.append(action('片源与授权',by('credits').onclick,'sub'));
  }
  const sources=channels(film);
  if(sources.length){
    body.append(...sources.map(externalEntry),
      el('p','外站入口不计入站内画质。可看集数、收费和清晰度以平台当前页面为准。','hint'));
  }
  if(!film.episodes){
    const others=(film.urls||[]).filter(u=>!u.access);
    if(!sources.length)body.append(el('p','暂无站内片源。平台页面可能是资料、预告或付费内容。'));
    if(others.length)body.append(el('h3','其他平台与资料'),...others.map(u=>link(u.name,u.url)));
    const name=encodeURIComponent(film.title);
    body.append(el('h3','去平台搜索'),link('哔哩哔哩','https://search.bilibili.com/all?keyword='+name),link('腾讯视频','https://v.qq.com/x/search/?q='+name));
  }
}
function row(film){
  const a=el('article','','movie');
  const about=action('',()=>filmInfo(film),'about');
  const cover=el('span','','cover');
  if(film.poster){
    const img=el('img');img.src=film.poster;img.alt='';cover.append(img);
  }else cover.append(icon(film.local?'folder':film.type.includes('动')?'sparkle':film.type==='电影'?'film':'screen'));
  const detail=el('span','','movieText');
  detail.append(el('strong',displayName(film)),el('small',[film.year,film.region,film.type,film.caption||film.genres?.slice(0,2).join(' / ')].filter(Boolean).join('  ·  ')));
  about.append(cover,detail);
  const sources=channels(film), first=sources[0];
  const labels={free:'免费区',partial:'部分集免费',public:first?.parts?'公开选集':'公开节目',regional:'限区 · '+first?.area,library:'图书馆借阅'};
  const label=first?labels[first.access]:film.episodes?(film.episodes.length>1?'选集':'详情'):film.urls.length?'查看入口':'查看详情';
  const more=action(label,()=>filmInfo(film),'entry');
  if(first)more.classList.add(first.access);
  if(first||(!film.episodes&&film.urls.length))more.append(icon('external'));
  if(sources.length>1)more.setAttribute('aria-label',label+'，共 '+sources.length+' 个入口');
  const controls=el('div','','actions');
  controls.append(more,qualityButton(film));
  a.append(about,controls);return a;
}
function setOptions(id,values,first){
  const select=by(id);
  select.replaceChildren(new Option(first,''),...values.map(v=>new Option(v==='old'?'2000 年前':v,v)));
  select.value=state[id];
}
let facets;
function setupFilters(){
  if(facets?.list!==all){
    const region=new Set(),genre=new Set(),year=new Set();
    for(const film of all){
      if(film.region)region.add(film.region);
      if(film.year>=2000)year.add(film.year);
      for(const g of film.genres||[])genre.add(g);
    }
    facets={list:all,region,genre,year};
  }
  const choices=(id,values)=>[...new Set([...facets[id],...values.filter(Boolean)])];
  setOptions('region',choices('region',online.map(f=>f.region)),'全部地区');
  setOptions('genre',choices('genre',online.flatMap(f=>f.genres||[])),'全部题材');
  setOptions('year',[...choices('year',online.map(f=>f.year).filter(y=>y>=2000)).sort((a,b)=>b-a),'old'],'全部年份');
}
for(const type of ['','电影','动画电影','动漫','剧集','纪录片','短片','纪录短片']){
  const b=action(type||'全部',()=>{state.type=type;refresh()});
  b.dataset.type=type;by('types').append(b);
}
for(const id of ['year','genre','region'])by(id).onchange=()=>{state[id]=by(id).value;refresh()};
by('filter').onclick=()=>{
  by('more').hidden=!by('more').hidden;
  by('filter').setAttribute('aria-expanded',String(!by('more').hidden));
};
function resetFilters(access=''){
  for(const id of Object.keys(state))state[id]='';
  state.access=by('access').value=Object.hasOwn(accessHints,access)?access:'';
  setupFilters();
}
function updateLocation(push){
  const params=new URLSearchParams();
  if(term&&!isLink(term)&&term.length<=60)params.set('q',term);
  if(state.access)params.set('access',state.access);
  const hash=params.size?'#'+params:'';
  if(location.hash!==hash)window.history[push?'pushState':'replaceState'](null,'',location.pathname+location.search+hash);
}
by('reset').onclick=()=>{resetFilters();updateLocation(false);refresh()};
by('access').onchange=e=>{state.access=e.target.value;updateLocation(false);refresh()};
function refresh(){limit=12;draw()}
function draw(){
  const id=++renderID;
  closePopup();
  for(const b of by('types').children)b.setAttribute('aria-pressed',String(b.dataset.type===state.type));
  by('filter').querySelector('span').textContent=[state.year,state.region,state.genre].filter(Boolean).length||'';
  by('heading').textContent=term?'搜索结果':'发现影片';
  by('notice').textContent=[issue,accessHints[state.access],network].filter(Boolean).join('  ');
  const rows=filterMovies(matched,state);
  const paginate=visible=>{
    by('moreRows').hidden=visible.length<=limit;
    by('moreRows').onclick=()=>{
      if(id!==renderID)return;
      list.append(...visible.slice(limit,limit+12).map(row));
      limit+=12;
      by('moreRows').hidden=visible.length<=limit;
    };
  };
  const show=visible=>{
    if(id!==renderID)return;
    by('total').textContent=visible.length+' 部';
    list.replaceChildren(...visible.slice(0,limit).map(row));
    paginate(visible);
    if(visible.length)return;
    const empty=el('div','','empty');
    const title=state.access==='ready'?'没有检测到可用片源':isLink(term)&&!matched.length?'未收录这个链接，请改用片名搜索':network.includes('正在')?'正在搜索在线片库…':'没有符合条件的影片';
    empty.append(el('h3',title));
    if(matched.length)empty.append(action('清除筛选',by('reset').onclick,'sub'));
    else if(!network.includes('正在'))empty.append(action('浏览全部影片',()=>search('',true,''),'sub'));
    list.append(empty);
  };
  if(state.access!=='ready')return show(rows);
  list.replaceChildren(el('p','正在检查片源…','empty'));by('total').textContent='';by('moreRows').hidden=true;
  // Probe at most three titles at a time, without blocking the fast ones.
  let cursor=0;
  const found=new Set();
  const update=()=>{
    if(id!==renderID)return;
    by('total').textContent=found.size+' 部 · 检测中';
    if(list.firstElementChild?.classList.contains('empty'))list.replaceChildren();
    const visible=rows.filter(f=>found.has(f)).slice(0,limit);
    for(const [i,film] of visible.entries()){
      if(list.children[i]?.dataset.id===film.id)continue;
      const article=row(film);article.dataset.id=film.id;
      list.insertBefore(article,list.children[i]||null);
    }
    while(list.children.length>limit)list.lastElementChild.remove();
  };
  async function worker(){
    while(id===renderID && cursor<rows.length){
      const film=rows[cursor++];
      for(const ep of film.episodes){
        if(id!==renderID)return;
        if((await inspect(ep)).length){
          found.add(film);
          update();
          break;
        }
      }
    }
  }
  Promise.all([worker(),worker(),worker()]).then(()=>{
    if(id!==renderID)return;
    if(!found.size)return show([]);
    by('total').textContent=found.size+' 部';
    paginate(rows.filter(f=>found.has(f)));
  });
}
async function search(value,route=true,access=state.access){
  hideOptions();
  const q=value.trim();input.value=term=q;by('clear').hidden=!term;
  const id=++request;net?.abort();network='';online=[];
  const lookup=!isLink(q)&&q.length<=60&&/\p{L}/u.test(q);
  matched=searchMovies(all,q);
  resetFilters(access);
  if(route){
    updateLocation(true);
    if(lookup)remember({title:q});
  }
  if(lookup)network='正在搜索在线片库…';
  refresh();
  if(!lookup)return;
  net=new AbortController();
  try{
    const extra=await searchOnline(q,{signal:net.signal});
    if(id!==request)return;
    online=extra;
    const prior=matched.length;
    matched=mergeFilms(matched,extra);
    const count=matched.length-prior;
    network=count?'在线补充 '+count+' 部 · Bangumi / Wikidata':'';
  }catch{
    if(id!==request)return;
    network='在线检索暂不可用，已显示本机搜索结果。';
  }
  if(document.querySelector('.qmenu')){
    const obs=new MutationObserver(()=>{
      if(document.querySelector('.qmenu'))return;
      obs.disconnect();if(id===request){setupFilters();draw()}
    });obs.observe(document.body,{childList:true,subtree:true});
  }else{setupFilters();draw()}
}
function hideOptions(){
  cursor=-1;suggest.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');
}
function proposals(){
  hideOptions();const q=input.value.trim();
  by('clear').hidden=!input.value;
  if(!q||isLink(q)||q.length>60)return;
  const options=searchMovies(state.access?filterMovies(all,{access:state.access}):all,q,5);
  if(!options.length)return;
  suggest.replaceChildren(...options.map((film,i)=>{
    const item=action('',()=>search(film.title),'option');
    item.id='suggest-'+i;item.tabIndex=-1;item.setAttribute('role','option');
    item.onmousedown=e=>e.preventDefault();
    item.append(icon('search'),el('span',displayName(film)),el('small',[film.year,film.type].filter(Boolean).join(' · ')));
    return item;
  }));
  suggest.hidden=false;input.setAttribute('aria-expanded','true');
}
input.oninput=proposals;input.onclick=proposals;
input.onkeydown=e=>{
  if(e.isComposing||suggest.hidden)return;
  if(['Escape','Tab'].includes(e.key)){hideOptions();return}
  if(!['ArrowDown','ArrowUp'].includes(e.key))return;
  e.preventDefault();
  const n=suggest.children.length;
  cursor=cursor<0?(e.key==='ArrowDown'?0:n-1):(cursor+(e.key==='ArrowDown'?1:n-1))%n;
  [...suggest.children].forEach((o,i)=>o.setAttribute('aria-selected',String(cursor===i)));
  input.setAttribute('aria-activedescendant',suggest.children[cursor].id);
};
by('finder').onsubmit=e=>{e.preventDefault();if(cursor>=0)suggest.children[cursor].click();else search(input.value)};
by('clear').onclick=()=>{search('');input.focus()};
document.addEventListener('click',e=>{if(!by('finder').contains(e.target))hideOptions()});
by('local').onclick=()=>by('files').click();
by('files').onchange=async e=>{
  const files=[...e.target.files];e.target.value='';
  if(!files.length)return;
  by('local').disabled=true;
  try{
    const series=await localSeries(files);
    if(!series)return toast('浏览器未能识别这些视频，请尝试 H.264 MP4。');
    if(local)for(const ep of local.episodes)URL.revokeObjectURL(ep.sources[0].url);
    all=[series,...all.filter(f=>!f.local)];local=series;
    search('',true,'');filmInfo(series);
    if(series.episodes.length!==files.length)body.append(el('p','有 '+(files.length-series.episodes.length)+' 个文件无法读取。'));
  }finally{by('local').disabled=false}
};
const fromLocation=()=>{
  const params=new URLSearchParams(location.hash.slice(1));
  search(params.get('q')||'',false,params.get('access')||'');
};
window.addEventListener('hashchange',fromLocation);fromLocation();
function appendCatalog(rows,message){
  issue=message;
  all=[...all,...rows];
  const localMatches=searchMovies(all,term);
  matched=online.length?mergeFilms(localMatches,online):localMatches;
  setupFilters();
  if(state.access==='ready' && !rows.some(f=>f.episodes)){
    by('notice').textContent=[issue,accessHints[state.access],network].filter(Boolean).join('  ');
    return;
  }
  if(document.querySelector('.qmenu')){
    const id=renderID;
    const obs=new MutationObserver(()=>{
      if(document.querySelector('.qmenu'))return;
      obs.disconnect();if(id===renderID)draw();
    });
    obs.observe(document.body,{childList:true,subtree:true});
    return;
  }
  draw();
}
function showBase(catalog,message){
  all=[...(local?[local]:[]),...builtin.slice(0,2),...catalog.slice(0,12),...builtin.slice(2)];
  appendCatalog(catalog.slice(12),message);
  if(!suggest.hidden)proposals();
}
// The small first batch is replaced in full, never added to the total.
let error='',baseReady=false;
const preview=loadCatalog(true).then(rows=>{
  if(!baseReady)showBase(rows,'已显示首批作品，完整片库仍在加载…');
},()=>{});
const base=loadCatalog();
const supplements=loadSupplements();
try{
  const catalog=await base;
  baseReady=true;
  showBase(catalog,'正在补充海外片库…');
}catch{
  await preview;
  error='基础片库读取失败，请刷新重试。';
}
const {films,incomplete}=await supplements;
appendCatalog(films,error+(incomplete?'部分海外片库读取失败，请刷新重试。':''));
if(!suggest.hidden)proposals();
