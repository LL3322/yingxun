import {loadCatalog,searchMovies,searchOnline} from './catalog.js';
import {builtin,filterMovies,mergeFilms,localSeries} from './library.js';
import {by,el,action,link,icon,toast,inspect,createQuality,closePopup,labelQ} from './controls.js';
import {initWatch} from './watch.js';

const input=by('query'), list=by('list'), suggest=by('suggestions');
const info=by('info'), body=by('infoBody');
const state={type:'',region:'',genre:'',year:'',ready:false};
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
let issue='',network='',cursor=-1;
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
    el('p','平台入口可能需要登录或会员，只用于跳转，不计入片源。映寻不读取你的平台账号。'),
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
    el('h3','经典无声动画'),
    el('p','原片与封面来自 Wikimedia Commons，文件页标明为公有领域。中文片名为展示用译名。《幻影集》另提供本站转码的 540P 和 360P 版本。'),
    ...builtin.filter(f=>f.author).map(f=>link(f.title+' · '+f.author+' · '+f.year,f.urls[0].url)),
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
function filmInfo(film){
  openInfo(film.title);
  body.append(el('p',[film.year,film.region,film.type,...(film.genres||[])].filter(Boolean).join(' · ')));
  if(film.episodes){
    body.append(el('p',film.local?'仅在当前浏览器播放。':[film.author,film.caption].filter(Boolean).join(' · ')));
    film.episodes.forEach((ep,i)=>{
      const item=el('div','','episodeRow');
      item.append(el('span',film.episodes.length>1?(i+1)+'  '+ep.title:ep.title),qualityButton(film,i));
      body.append(item);
    });
    if(!film.local)body.append(action('片源与授权',by('credits').onclick,'sub'));
  }else{
    body.append(el('p','暂无可在本站播放的版本。外部页面可能是作品资料、预告或付费内容。'));
    for(const u of film.urls||[])body.append(link(u.name,u.url));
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
  detail.append(el('strong',film.title),el('small',[film.year,film.region,film.type,film.caption||film.genres?.slice(0,2).join(' / ')].filter(Boolean).join('  ·  ')));
  about.append(cover,detail);
  const more=action(film.episodes?(film.episodes.length>1?'选集':'详情'):film.urls.length?'查看入口':'查看详情',()=>filmInfo(film),'entry');
  if(!film.episodes&&film.urls.length)more.append(icon('external'));
  const controls=el('div','','actions');
  controls.append(more,qualityButton(film));
  a.append(about,controls);return a;
}
function setOptions(id,values,first){
  const select=by(id);
  select.replaceChildren(new Option(first,''),...values.map(v=>new Option(v==='old'?'2000 年前':v,v)));
  select.value=state[id];
}
function setupFilters(){
  const items=[...all,...matched];
  const unique=fn=>[...new Set(items.flatMap(fn).filter(Boolean))];
  setOptions('region',unique(f=>f.region),'全部地区');
  setOptions('genre',unique(f=>f.genres||[]),'全部题材');
  setOptions('year',[...unique(f=>f.year).filter(y=>y>=2000).sort((a,b)=>b-a),'old'],'全部年份');
}
for(const type of ['','电影','动画电影','动漫','剧集','纪录短片']){
  const b=action(type||'全部',()=>{state.type=type;refresh()});
  b.dataset.type=type;by('types').append(b);
}
for(const id of ['year','genre','region'])by(id).onchange=()=>{state[id]=by(id).value;refresh()};
by('filter').onclick=()=>{
  by('more').hidden=!by('more').hidden;
  by('filter').setAttribute('aria-expanded',String(!by('more').hidden));
};
function resetFilters(){
  for(const id of Object.keys(state))state[id]=id==='ready'?false:'';
  by('ready').checked=false;setupFilters();
}
by('reset').onclick=()=>{resetFilters();refresh()};
by('ready').onchange=e=>{state.ready=e.target.checked;refresh()};
by('moreRows').onclick=()=>{limit+=12;draw()};
function refresh(){limit=12;draw()}
function draw(){
  const id=++renderID;
  closePopup();
  for(const b of by('types').children)b.setAttribute('aria-pressed',String(b.dataset.type===state.type));
  by('filter').querySelector('span').textContent=[state.year,state.region,state.genre].filter(Boolean).length||'';
  by('heading').textContent=term?'搜索结果':'发现影片';
  by('notice').textContent=[issue,network].filter(Boolean).join('  ');
  const rows=filterMovies(matched,state);
  const show=visible=>{
    if(id!==renderID)return;
    by('total').textContent=visible.length+' 部';
    list.replaceChildren(...visible.slice(0,limit).map(row));
    by('moreRows').hidden=visible.length<=limit;
    if(visible.length)return;
    const empty=el('div','','empty');
    const title=state.ready?'没有检测到可用片源':isLink(term)?'未收录这个链接，请改用片名搜索':network.includes('正在')?'正在搜索在线片库…':'没有符合条件的影片';
    empty.append(el('h3',title));
    if(matched.length)empty.append(action('清除筛选',by('reset').onclick,'sub'));
    else if(!network.includes('正在'))empty.append(action('浏览全部影片',()=>search(''),'sub'));
    list.append(empty);
  };
  if(!state.ready)return show(rows);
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
    by('moreRows').hidden=found.size<=limit;
  });
}
async function search(value,route=true){
  hideOptions();
  const q=value.trim();input.value=term=q;by('clear').hidden=!term;
  const id=++request;net?.abort();network='';
  const lookup=!isLink(q)&&q.length<=60&&/\p{L}/u.test(q);
  if(route){
    const hash=q&&!isLink(q)&&q.length<=60?'#q='+encodeURIComponent(q):'';
    if(location.hash!==hash)window.history.pushState(null,'',location.pathname+hash);
    if(lookup)remember({title:q});
  }
  matched=searchMovies(all,q);
  resetFilters();
  if(lookup)network='正在搜索在线片库…';
  refresh();
  if(!lookup)return;
  net=new AbortController();
  try{
    const extra=await searchOnline(q,{signal:net.signal});
    if(id!==request)return;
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
  const options=searchMovies(all,q).slice(0,5);
  if(!options.length)return;
  suggest.replaceChildren(...options.map((film,i)=>{
    const item=action('',()=>search(film.title),'option');
    item.id='suggest-'+i;item.tabIndex=-1;item.setAttribute('role','option');
    item.onmousedown=e=>e.preventDefault();
    item.append(icon('search'),el('span',film.title),el('small',[film.year,film.type].filter(Boolean).join(' · ')));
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
    search('');filmInfo(series);
    if(series.episodes.length!==files.length)body.append(el('p','有 '+(files.length-series.episodes.length)+' 个文件无法读取。'));
  }finally{by('local').disabled=false}
};
const fromLocation=()=>search(new URLSearchParams(location.hash.slice(1)).get('q')||'',false);
try{all.push(...await loadCatalog())}catch{issue='内置片库读取失败，刷新后重试。'}
window.addEventListener('hashchange',fromLocation);fromLocation();
