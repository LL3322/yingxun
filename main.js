import {loadCatalog,loadSupplements,searchMovies,searchOnline,linkedPart,keyword} from './catalog.js';
import {builtin,filterMovies,firstPlayableEpisode,mergeFilms,localSeries} from './library.js';
import {by,el,action,link,icon,toast,inspect,createQuality,closePopup,labelQ} from './controls.js';
import {initWatch} from './watch.js';
import {liveSources,checkSource,relevant,mergeLive,exactTitle} from './live.js';
import {sameWork,recoveryTarget,alternateNames,alternateSources,editionHits,hasSource} from './recovery.js';

const input=by('query'), list=by('list'), suggest=by('suggestions');
const info=by('info'), body=by('infoBody');
const state={type:'',region:'',genre:'',year:'',access:''};
const accessHints={
  live:'只列本次查到的外站入口。点片名查看免费集数、版本和地区限制。',
  offers:'按作品计数，多个平台和分集只算一次。限区和借阅入口有使用条件，外站画质需在平台确认。',
  watch:'只看有非借阅入口的作品。包含内地平台和限区入口，部分作品仅开放部分集数。',
  direct:'点「选择画质」检测本机可用的线路。本站收录的视频为无声版。',
  ready:'按当前设备和网络检测，每次最多同时检查 3 部。切换来源可停止后续检测。',
  domestic:'内地平台的免费目录、部分免费集数和央视公开节目。点片名查看版本与集数。',
  free:'平台目录标为免费。剧集按当前专辑收录，实际播放权限和画质以平台为准。',
  partial:'点「选集观看」查看平台标为免费的集号和版本。',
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
const laterKey='yingxun.later.v1';
let later=[];
try{
  const saved=JSON.parse(localStorage.getItem(laterKey)||'[]');
  if(Array.isArray(saved))later=saved.filter(f=>typeof f?.title==='string'&&keyword(f.title)&&
    Number.isInteger(f.year)&&typeof f.type==='string');
}catch{}
function checkFilm(film){
  if(info.open)info.close();
  search(film.title+' '+film.year,true,'',false,film);
}
function saveButton(film){
  const saved=()=>later.some(x=>sameWork(x,film));
  const button=action('',()=>{
    const remove=saved();
    const {title,year,type,region}=film;
    const next=remove?later.filter(x=>!sameWork(x,film)):[{title,year,type,region},...later];
    try{localStorage.setItem(laterKey,JSON.stringify(next))}
    catch{return toast('当前浏览器无法保存待看片单')}
    later=next;
    for(const b of document.querySelectorAll('.later'))b.updateLabel();
    if(checking(film)){
      showNotice();
      if(by('missingNote'))by('missingNote').textContent=recoveryNote();
    }
    toast(remove?'已移出待看':'已加入待看，可在「记录」中重新查源');
  },'platform later');
  button.updateLabel=()=>{
    button.textContent=saved()?'移出待看':'加入待看';
    button.setAttribute('aria-label',button.textContent+'《'+film.title+'》 '+film.year);
  };
  button.updateLabel();
  return button;
}
const qualityButton=createQuality((...args)=>{if(info.open)info.close();play(...args)},filmInfo);
const play=initWatch({qualityButton,remember,toast});
let all=builtin.slice(),matched=all,term='',limit=12,net,request=0,renderID=0,local=null;
let issue='正在加载片库…',network='',cursor=-1,online=[];
let localMatches=all,sources=[],extra=[],detailFilm=null,recovery=null,lookingUp=false;
const isLink=value=>/https?:\/\/|www\.|b23\.tv\/|v\.qq\.com\/|bilibili\.com\//i.test(value);
const openInfo=title=>{
  detailFilm=null;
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
    el('p','输入片名、别名或年份，按回车搜索。提交片名或打开带片名的分享链接时，会查询爱奇艺、芒果TV、维基共享资源，英文片名还会查 Internet Archive。输入建议、粘贴的平台网址和本地文件只在浏览器里处理。'),
    el('h3','暂无片源怎么办？'),
    el('p','有同名作品时，点「单独查源」指定版本。没有找到入口时，映寻会尝试用 Wikidata 和 Bangumi 的其他片名补搜，按年份和类型核对。仍未找到时可以加入待看，之后在「记录」里点片名重查。片单只保存在当前浏览器，不会后台查询或推送。'),
    el('h3','实时搜索能找到什么？'),
    el('p','点「站内片源」只看有视频的作品。部分开放许可的无声片可在搜索时接入播放器。外站入口按不同网址计数，点平台名打开原站，点片名可查看其他版本。会员、试看和权限不明的页面不计入入口。'),
    el('h3','画质右边的数字是什么意思？'),
    el('p','只有站内视频才显示「选择画质」。数字代表这一集通过当前设备检测的片源数，0 表示该档暂无可选线路。全部为 0 时可重新检测。多条同档线路会比较速度，播放失败时自动尝试同画质的其他来源。'),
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
    el('p','实时入口来自爱奇艺、芒果TV、维基共享资源和 Internet Archive 的公开页面。档案尺寸和许可标记取自原站元数据。其他在线片目仅补充作品信息。'),
    link('Bangumi 番组计划','https://bgm.tv/'),link('Wikidata · CC0','https://www.wikidata.org/wiki/Wikidata:Data_access'));
};
by('history').onclick=()=>{
  openInfo('待看与记录');
  if(later.length){
    body.append(el('h3','待看 · '+later.length),el('p','点片名重新查源。片单仅保存在当前浏览器。','hint'));
    for(const film of later){
      const item=el('div','','episodeRow');
      const b=action('',()=>checkFilm(film),'recent');
      b.append(el('span',film.title),el('small',film.year+' · '+film.type));
      const remove=saveButton(film);
      remove.addEventListener('click',()=>by('history').onclick());
      item.append(b,remove);body.append(item);
    }
    body.append(el('h3','搜索与播放记录'));
  }
  if(!recent.length){body.append(el('p','还没有搜索或播放记录。'));return}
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
  body.append(action('清空搜索与播放记录',()=>{recent=[];store();info.close();toast('搜索与播放记录已清空')},'sub'));
};
function channels(film){
  const items=(film.urls||[]).filter(u=>u.access && (state.access!=='watch' || u.access!=='library') && (state.access!=='live'||u.live));
  // Show the selected category or the shared episode first, keeping the other versions.
  const priority = {free:0,public:1,partial:2,regional:3,library:4};
  return items.sort((a,b)=>Number(!!linkedPart(b,term))-Number(!!linkedPart(a,term))
    || Number(b.access===state.access)-Number(a.access===state.access)
    || priority[a.access]-priority[b.access] || Number(!!b.live)-Number(!!a.live));
}
const restrictions={paid:'会员或付费',trial:'仅试看',unknown:'权限待确认'};
function externalEntry(u){
  const box=el('section','','channel');
  const title=el('h3',u.name);
  const tags={free:'平台免费区',partial:'部分集免费',public:'公开节目',regional:'限区入口 · '+u.area,library:'需合作馆借阅证'};
  title.append(el('small',(u.live?'实时 · ':'')+(tags[u.access]||restrictions[u.status]),u.access||'restricted'));
  const controls=el('div','','channelLinks');
  box.append(title,el('p',u.note),controls);
  if(u.parts?.length){
    if(state.access==='live'&&u.oldParts){
      u={...u,parts:u.parts.filter(([n])=>!u.oldParts.has(n))};
      box.querySelector('p').textContent=u.note.split('。另有')[0];
    }
    const part=linkedPart(u,term)||u.parts[0];
    const select=el('select');
    const name=u.name+' '+u.note.split(' · ')[0];
    select.setAttribute('aria-label',name+'选集');
    const target=link('打开该集',part[1]);
    const cctv=u.access==='public' && u.url.includes('/VIDA');
    const proof=link(cctv?'节目单':'收录依据',cctv?u.url:u.proof);
    function showParts(parts,selected=parts[0][0]){
      select.replaceChildren(...parts.map(([n])=>new Option('第 '+n+' 集'+(u.oldParts?.has(n)?' · 片库':''),n)));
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
    controls.append(select,target);
    if(u.proof!==u.url||cctv)controls.append(proof);
  }else{
    controls.append(link(!u.access?'查看平台页':u.access==='library'?'前往借阅':'前往观看',u.url));
    if(u.proof!==u.url)controls.append(link('收录依据',u.proof));
  }
  return box;
}
function displayName(film){
  if(!film.id?.startsWith('w-') || !/\p{Script=Latin}/u.test(film.title) || /\p{Script=Han}/u.test(film.title))return film.title;
  const zh=film.aliases?.find(s=>/\p{Script=Han}/u.test(s));
  return zh ? zh+' · '+film.title : film.title;
}
const checking=film=>recovery&&sameWork(recovery.film,film);
const failed=s=>s.status==='error'||s.status==='timeout';
function followUp(film){
  if(!film.year||!keyword(film.title+' '+film.year))return;
  if(checking(film)||(lookingUp&&exactTitle(term)(film)))return saveButton(film);
  return action('单独查源',()=>checkFilm(film),'platform');
}
function recoveryNote(){
  if(!recovery)return '';
  const {film,loading,names,nameError}=recovery;
  if(loading)return '正在查找《'+film.title+'》的其他片名…';
  const latest=matched.find(f=>sameWork(film,f));
  const terms=[...new Set(sources.map(s=>s.alias).filter(Boolean))];
  const prefix=terms.length?(isPending()?'正在补搜':'已补搜')+'「'+terms.join('」「')+'」':'';
  if(isPending())return prefix;
  const partial=nameError||sources.some(failed)||network;
  const external=latest?.urls.some(u=>u.live&&u.access)?'找到外站入口':'片库中找到外站入口';
  const saved=later.some(f=>sameWork(f,film));
  const result=latest&&firstPlayableEpisode(latest)>=0?'找到站内片源，可检测画质。':
    latest&&hasSource(latest)?external+'，打开详情查看限制。':
    partial?'部分查询失败，可点「重查」。':
    (!names.length?'没有查到其他片名':'未找到免费正片')+(saved?'，已加入待看。':'，可加入待看。');
  return [prefix,result].filter(Boolean).join(' · ');
}
function filmInfo(film){
  openInfo(displayName(film));
  detailFilm=film;
  body.append(el('p',[film.year,film.region,film.type,...(film.genres||[])].filter(Boolean).join(' · ')));
  const direct=firstPlayableEpisode(film)>=0;
  if(direct){
    body.append(el('p',film.local?'仅在当前浏览器播放。':[film.author,film.caption].filter(Boolean).join(' · ')));
    film.episodes.forEach((ep,i)=>{
      const item=el('div','','episodeRow');
      item.append(el('span',film.episodes.length>1?(i+1)+'  '+ep.title:ep.title),qualityButton(film,i)||el('small','暂无片源'));
      body.append(item);
    });
    if(film.mediaPage||film.author)body.append(link('作品与授权',film.mediaPage||film.urls[0].url));
    else if(!film.local)body.append(action('片源与授权',by('credits').onclick,'sub'));
  }else if(hasSource(film))body.append(el('p','暂无站内片源。外站画质请在原平台选择。','hint'));
  if(!direct&&!hasSource(film)){
    const next=followUp(film);
    const note=el('p',checking(film)?recoveryNote():!next?'暂无可用片源。':
      next.classList.contains('later')?'正在查询片源…':'可按这部影片的片名和年份单独查询。','hint');
    note.id='missingNote';
    body.append(note);
    const actions=el('div','','channelLinks');
    if(next)actions.append(next);
    if(next&&!next.classList.contains('later'))actions.append(saveButton(film));
    if(checking(film))actions.append(action('重新查源',()=>checkFilm(film),'entry'));
    body.append(actions);
  }
  const sources=channels(film);
  if(sources.length){
    body.append(...sources.map(externalEntry),
      el('p','可看集数、收费和清晰度以平台当前页面为准。','hint'));
  }
  const limited=film.urls.filter(u=>u.live&&!u.access);
  if(limited.length&&state.access!=='live'){
    body.append(el('h3','未确认可免费观看'),...limited.map(externalEntry));
  }
  if(!direct){
    const others=(film.urls||[]).filter(u=>!u.access&&!u.live);
    if(others.length)body.append(el('h3','其他平台与资料'),...others.map(u=>link(u.name,u.url)));
    const name=encodeURIComponent(film.title);
    body.append(el('h3','去平台搜索'),link('哔哩哔哩','https://search.bilibili.com/all?keyword='+name),link('腾讯视频','https://v.qq.com/x/search/?q='+name));
  }
}
function row(film,index){
  const a=el('article','','movie');
  const about=action('',()=>filmInfo(film),'about');
  const cover=el('span','','cover');
  if(film.poster){
    const img=el('img');img.src=film.poster;img.alt='';cover.append(img);
  }else cover.append(icon(film.local?'folder':film.type.includes('动')?'sparkle':film.type==='电影'?'film':'screen'));
  const detail=el('span','','movieText');
  detail.append(el('strong',displayName(film)),el('small',[film.year,film.region,film.type,film.caption||film.genres?.slice(0,2).join(' / ')].filter(Boolean).join('  ·  ')));
  const current=film.urls.filter(u=>u.live);
  if(current.some(u=>u.access))detail.firstChild.prepend(el('span','实时','liveLabel'));
  about.append(cover,detail);
  const sources=channels(film), first=sources[0];
  const labels={free:'免费区',partial:'部分集免费',public:first?.parts?'公开选集':'公开节目',regional:'限区 · '+first?.area,library:'图书馆借阅'};
  const controls=el('div','','actions');
  const details=()=>filmInfo(film);
  if(index>=0){
    const label=film.episodes.length>1?'选集':first?'其他入口':'详情';
    controls.append(action(label,details,'entry'),qualityButton(film,index));
  }else if(first){
    const label=labels[first.access];
    const more=action(label+(sources.length>1?' · 更多':''),details,'entry '+first.access);
    if(sources.length>1)more.setAttribute('aria-label',label+'，查看全部 '+sources.length+' 个入口及限制');
    const series=first.parts?.length;
    const directLink=['free','public'].includes(first.access)&&!series;
    const go=directLink?link('去'+first.name,first.url):
      action(series?'选集观看':first.access==='library'?'借阅详情':'查看入口',details);
    go.className='platform';
    controls.append(more,go);
  }else{
    const only=current.length&&current.every(u=>u.status===current[0].status);
    const status=only?restrictions[current[0].status]:current.length?'权限待确认':
      isPending()&&(checking(film)||exactTitle(term)(film))?'查源中…':
      checking(film)&&(sources.some(failed)||recovery.nameError||network)?'查询不完整':'暂无片源';
    const next=followUp(film);
    if(next)controls.append(action(status,details,'entry'),next);
    else controls.append(action('查看资料',details,'entry'),el('span',status,'unavailable'));
  }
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
  setOptions('region',choices('region',extra.map(f=>f.region)),'全部地区');
  setOptions('genre',choices('genre',extra.flatMap(f=>f.genres||[])),'全部题材');
  setOptions('year',[...choices('year',extra.map(f=>f.year).filter(y=>y>=2000)).sort((a,b)=>b-a),'old'],'全部年份');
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
by('directOnly').onclick=()=>{
  by('access').value=['direct','ready'].includes(state.access)?'':'direct';
  by('access').dispatchEvent(new Event('change'));
};
function refresh(){limit=12;draw()}
function draw(){
  const id=++renderID;
  closePopup();
  for(const b of by('types').children)b.setAttribute('aria-pressed',String(b.dataset.type===state.type));
  by('filter').querySelector('span').textContent=[state.year,state.region,state.genre].filter(Boolean).length||'';
  by('heading').textContent=term?'搜索结果':'发现影片';
  showLive();showNotice();
  const onlyDirect=['direct','ready'].includes(state.access);
  const direct=filterMovies(matched,{...state,access:'direct'});
  const rows=onlyDirect?direct:filterMovies(matched,state);
  by('directCount').textContent=direct.length;
  by('directOnly').disabled=!onlyDirect&&!direct.length;
  by('directOnly').setAttribute('aria-pressed',String(onlyDirect));
  by('directOnly').title=onlyDirect?'返回全部来源':direct.length?'只看有站内视频的作品':'当前没有匹配的站内视频';
  const found=new Map();
  const render=film=>row(film,found.get(film)??firstPlayableEpisode(film));
  const paginate=visible=>{
    by('moreRows').hidden=visible.length<=limit;
    by('moreRows').onclick=()=>{
      if(id!==renderID)return;
      list.append(...visible.slice(limit,limit+12).map(render));
      limit+=12;
      by('moreRows').hidden=visible.length<=limit;
    };
  };
  const show=visible=>{
    if(id!==renderID)return;
    by('total').textContent=visible.length+' 部';
    list.replaceChildren(...visible.slice(0,limit).map(render));
    paginate(visible);
    if(visible.length)return;
    const empty=el('div','','empty');
    let title='没有符合条件的影片';
    if(isLink(term)&&!matched.length)title='未收录这个链接，请改用片名搜索';
    else if(onlyDirect&&rows.length)title='当前设备未检测到可用片源';
    else if(isPending())title='正在查询片源…';
    else if(onlyDirect)title='暂无匹配的站内片源';
    else if(state.access==='live')title='暂无匹配的实时入口';
    empty.append(el('h3',title));
    if(onlyDirect&&matched.length)empty.append(action('查看全部来源',by('directOnly').onclick,'sub'));
    else if(matched.length)empty.append(action('清除筛选',by('reset').onclick,'sub'));
    else if(!isPending())empty.append(action('浏览全部影片',()=>search('',true,''),'sub'));
    list.append(empty);
  };
  if(state.access!=='ready')return show(rows);
  list.replaceChildren(el('p','正在检查片源…','empty'));by('total').textContent='';by('moreRows').hidden=true;
  // Probe at most three titles at a time, without blocking the fast ones.
  let cursor=0;
  const update=()=>{
    if(id!==renderID)return;
    by('total').textContent=found.size+' 部 · 检测中';
    if(list.firstElementChild?.classList.contains('empty'))list.replaceChildren();
    const visible=rows.filter(f=>found.has(f)).slice(0,limit);
    for(const [i,film] of visible.entries()){
      if(list.children[i]?.dataset.id===film.id)continue;
      const article=render(film);article.dataset.id=film.id;
      list.insertBefore(article,list.children[i]||null);
    }
    while(list.children.length>limit)list.lastElementChild.remove();
  };
  async function worker(){
    while(id===renderID && cursor<rows.length){
      const film=rows[cursor++];
      for(const [index,ep] of film.episodes.entries()){
        if(id!==renderID)return;
        if((await inspect(ep)).length){
          found.set(film,index);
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
const isPending=()=>lookingUp||recovery?.loading||sources.some(s=>s.status==='pending');
function showLive(){
  const panel=by('livePanel');
  panel.hidden=by('liveOption').hidden=!sources.length;
  if(!sources.length)return;
  const pending=isPending();
  let failures=0;
  const lines=sources.map(s=>{
    const urls=new Map(s.hits?.flatMap(f=>f.urls.map(u=>[u.url,u]))||[]);
    const counts={free:0,partial:0,regional:0,paid:0,trial:0,unknown:0};
    for(const u of urls.values())counts[u.access||u.status]++;
    const labels={free:'免费区',partial:'部分集',regional:'限区',...restrictions};
    const parts=Object.keys(counts).filter(k=>counts[k]).map(k=>labels[k]+' '+counts[k]);
    const status={pending:'正在查询…',error:'连接或解析失败',timeout:'查询超时',done:parts.join(' · ')||'无匹配'};
    if(['error','timeout'].includes(s.status))failures++;
    const line=el('p');line.append(el('b',s.name+(s.alias?' · '+s.alias:'')),el('span',status[s.status]));return line;
  });
  const exact=exactTitle(term),same=new Set(),active=new Set();
  // The merged permissions are authoritative when two queries returned the same URL.
  for(const f of matched){
    for(const u of f.urls)if(u.live&&u.access){
      active.add(u.url);
      if(exact(f)||checking(f))same.add(u.url);
    }
  }
  const total=active.size;
  const result=same.size===total?'实时查到 '+total+' 个外站入口':'外站入口 · 同名 '+same.size+' · 相关 '+(total-same.size);
  const label=pending?(recovery?'正在补搜同一部作品':'正在查源')+(total?' · '+total+' 个外站入口':'…'):
    failures===sources.length?'实时查询暂不可用':total?result:'实时未查到外站入口';
  by('liveText').textContent=label+(!pending&&failures&&failures<sources.length?' · '+failures+' 项失败':'');
  panel.dataset.state=pending?'pending':total?'found':'empty';
  const canFilter=total>0||state.access==='live';
  panel.classList.toggle('canFilter',canFilter);
  by('liveOnly').hidden=!canFilter;
  by('liveOnly').textContent=state.access==='live'?'全部来源':'只看实时';
  by('retry').hidden=pending;
  by('liveBreakdown').replaceChildren(...lines,el('span','按外站网址计数。会员、试看、权限不明和资料页不计入，完整播放权限以原站为准。'));
}
by('liveOnly').onclick=()=>{
  by('access').value=state.access==='live'?'':'live';
  by('access').dispatchEvent(new Event('change'));
};
by('retry').onclick=()=>search(term,false,state.access,true,recovery?.film);

function combine(){
  const base=online.length?mergeFilms(localMatches,online):localMatches;
  const live=sources.flatMap(s=>{
    s.hits=s.alias?editionHits(s.films,recovery):relevant(s.films,term,localMatches);
    return s.hits;
  });
  extra=[...live,...online];
  if(recovery?.names.length&&recovery.catalog!==all){
    recovery.catalog=all;
    recovery.local=editionHits(all,recovery);
  }
  matched=mergeLive(base,[...(recovery?.local||[]),...live],term);
}

// Background arrivals must not interrupt a quality choice or restart media probes.
let waiting=false;
function backgroundDraw(catalogChanged=false){
  setupFilters();
  if(info.open&&detailFilm){
    if(by('missingNote')){
      if(checking(detailFilm))by('missingNote').textContent=recoveryNote();
      else if(!isPending()&&by('missingNote').textContent==='正在查询片源…')filmInfo(detailFilm);
    }
    const latest=()=>matched.find(m=>m.id===detailFilm.id)||
      matched.find(m=>sameWork(m,detailFilm))||
      matched.find(m=>m.urls.some(u=>detailFilm.urls.some(old=>old.url===u.url)));
    const film=latest();
    if(film&&!by('updateDetail')&&(
      (hasSource(film)&&!hasSource(detailFilm))||
      (firstPlayableEpisode(film)>=0&&firstPlayableEpisode(detailFilm)<0)||
      film.urls.some(u=>u.live&&!detailFilm.urls.some(old=>old.url===u.url&&old.live)))){
      const update=action('有新的查询结果，更新详情',()=>{
        filmInfo(latest()||detailFilm);
      },'sub');
      update.id='updateDetail';body.prepend(update);
    }
  }
  if(state.access==='ready'&&!catalogChanged&&by('directCount').textContent!=='0'){
    showLive();showNotice();
    return;
  }
  if(!document.querySelector('.qmenu'))return draw();
  if(waiting)return;
  waiting=true;
  const obs=new MutationObserver(()=>{
    if(document.querySelector('.qmenu'))return;
    obs.disconnect();waiting=false;draw();
  });
  obs.observe(document.body,{childList:true,subtree:true});
}
function showNotice(){
  by('notice').textContent=[recoveryNote(),issue,accessHints[state.access],network].filter(Boolean).join('  ');
}
async function search(value,route=true,access=state.access,retry=false,selected){
  hideOptions();
  const q=value.trim();input.value=term=q;by('clear').hidden=!term;
  const id=++request;net?.abort();network='';online=[];extra=[];
  sources=liveSources(q);
  recovery=null;lookingUp=!!sources.length;
  if(!retry)by('liveDetails').open=false;
  if(!sources.length&&access==='live')access='';
  matched=localMatches=searchMovies(all,q);
  if(!retry)resetFilters(access);
  if(route){
    updateLocation(true);
    if(sources.length)remember({title:q});
  }
  refresh();
  if(!sources.length)return;
  net=new AbortController();
  const {signal}=net;
  let metadataDone=false;
  const update=source=>{
    if(id!==request)return;
    combine();
    if(lookingUp&&!sources.some(s=>s.status==='pending')){
      const target=recoveryTarget(matched,online,q,selected);
      if(metadataDone||target?.metadata||(!target&&matched.some(f=>exactTitle(q)(f)&&hasSource(f)))){
        lookingUp=false;
        if(target){
          recovery=target;
          expand(target);
        }
      }
    }
    backgroundDraw(source?.hits?.some(f=>firstPlayableEpisode(f)>=0));
  };
  async function expand(target){
    try{
      target.names=await alternateNames(target,q,signal);
    }catch{
      if(signal.aborted)return;
      target.nameError=true;
    }
    if(id!==request)return;
    target.loading=false;
    const more=alternateSources(target);
    sources.push(...more);
    combine();backgroundDraw(recovery.local?.some(f=>firstPlayableEpisode(f)>=0));
    for(const s of more)checkSource(s,s.alias,signal).then(()=>update(s));
  }
  for(const source of sources)checkSource(source,q,signal).then(()=>update(source));
  try{
    const results=await searchOnline(q,{signal,onWikidata:rows=>{
      if(id!==request||!rows.length)return;
      online=rows;update();
    }});
    if(id!==request)return;
    online=results;
  }catch{
    if(id!==request)return;
    network='补充资料暂不可用。';
  }
  metadataDone=true;update();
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
  localMatches=searchMovies(all,term);
  combine();backgroundDraw(rows.some(f=>f.episodes));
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
