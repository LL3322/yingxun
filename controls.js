import {probeSources} from './stream.js';
import {sourceGroups} from './library.js';

const icons={
 search:'<circle cx="10.5" cy="10.5" r="7.2"/><path d="m16 16 5 5"/>',
 folder:'<path d="M3 19V6c0-1.1.9-2 2-2h5l2 3h7c1.1 0 2 .9 2 2v2M3 19l2.2-7A1.5 1.5 0 0 1 6.7 11H22l-2.5 8a2 2 0 0 1-2 1H5a2 2 0 0 1-2-1Z"/>',
 clock:'<path d="M3 10a9 9 0 1 1 .8 6M3 4v6h5m4-3v5l3.5 2"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.4"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 play:'<path fill="currentColor" stroke="none" d="M5 4.4c0-1.6 1.6-2.5 3-1.7l13 7.6c1.4.8 1.4 2.6 0 3.4L8 21.3c-1.4.8-3-.1-3-1.7Z"/>',
 down:'<path d="m6 9 6 6 6-6"/>',
 next:'<path d="M19 5v14M5 5l10 7-10 7Z"/>',
 prev:'<path d="M5 5v14M19 5 9 12l10 7Z"/>',
 filter:'<path d="M3 7h3m4 0h11M3 17h11m4 0h3"/><circle cx="8" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
 external:'<path d="M13 4h7v7m0-7L10 14M9 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
 film:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M8 4l3 5m3-5 3 5"/>',
 screen:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>',
 sparkle:'<path d="M12 2c1.5 7.5 2.5 8.5 10 10-7.5 1.5-8.5 2.5-10 10C10.5 14.5 9.5 13.5 2 12c7.5-1.5 8.5-2.5 10-10Z"/>'
};
export const by=id=>document.getElementById(id);
export function el(tag,value='',cls=''){
  const n=document.createElement(tag);n.textContent=value;
  if(cls)n.className=cls;
  return n;
}
export function icon(name){
  const n=el('i');
  n.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
  return n;
}
document.querySelectorAll('[data-icon]').forEach(node=>node.replaceWith(icon(node.dataset.icon)));
let toastTimer;
export function toast(message){
  const n=by('toast');n.textContent=message;n.hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>n.hidden=true,3400);
}
export function action(label,fn,cls=''){
  const btn=el('button',label,cls);btn.type='button';btn.onclick=fn;return btn;
}
export function link(name,url){
  const a=el('a',name);
  if(/^https:\/\//.test(url)){a.href=url;a.rel='noopener noreferrer';a.target='_blank';a.append(icon('external'))}
  return a;
}
const samples=new WeakMap();
export function inspect(episode,refresh=false,onChange){
  if(!episode)return Promise.resolve([]);
  const old=samples.get(episode);
  if(old&&!refresh&&(!old.done||old.hits.length>0&&Date.now()-old.at<45000)){
    if(onChange&&!old.done){old.listeners.add(onChange);onChange(old.hits)}
    return old.result;
  }
  const sources=sourceGroups(episode).flatMap(([,files])=>files);
  const sample={at:Date.now(),hits:[],listeners:new Set(),done:false};
  if(onChange)sample.listeners.add(onChange);
  sample.result=probeSources(sources,{onHit:hit=>{
    sample.hits.push(hit);
    for(const listener of sample.listeners)listener(sample.hits);
  }}).catch(()=>[]).finally(()=>{sample.done=true;sample.listeners.clear()});
  samples.set(episode,sample);
  return sample.result;
}
let currentPopup=null;
export function closePopup(){
  if(!currentPopup)return;
  const {box,button}=currentPopup;box.remove();button.setAttribute('aria-expanded','false');currentPopup=null;
}
document.addEventListener('pointerdown',e=>{
  if(currentPopup&&!currentPopup.box.contains(e.target)&&!currentPopup.button.contains(e.target))closePopup();
},true);
document.addEventListener('keydown',e=>{
  if(currentPopup&&e.key==='Escape'){e.preventDefault();currentPopup.button.focus();closePopup()}
});
document.addEventListener('focusin',e=>{
  if(currentPopup&&!currentPopup.box.contains(e.target)&&!currentPopup.button.contains(e.target))closePopup();
});
window.addEventListener('resize',closePopup);
window.addEventListener('scroll',closePopup);
by('watch').addEventListener('close',closePopup);
by('info').addEventListener('close',closePopup);
export const labelQ=q=>q===2160?'4K':q+'P';
function noSourceMessage(episode){
  const v=document.createElement('video');
  if(episode.sources.every(s=>s.kind==='webm'&&!v.canPlayType(s.mime||'video/webm')))
    return '浏览器不支持此 WebM 视频，可换用新版 Chrome 试试';
  if(navigator.onLine===false)return '当前离线，请联网后重试';
  return '片源未通过检测，请重试或换个入口';
}
export function createQuality(play,showOther){
  return (film,index=0,selected=0)=>{
    const episode=film.episodes?.[index];
    const groups=sourceGroups(episode);
    if(!groups.some(([,files])=>files.length))return null;
    const button=action(selected?labelQ(selected):'选择画质',toggle,'quality available');
    button.append(icon('down'));
    button.setAttribute('aria-label',film.title+' '+(selected?labelQ(selected):'选择画质'));
    button.setAttribute('aria-expanded','false');
    function toggle(){
      const same=currentPopup?.button===button;closePopup();
      if(same)return;
      const box=el('div','','qmenu');
      currentPopup={box,button};
      button.setAttribute('aria-expanded','true');
      const label=el('div','','qtop');
      label.append(el('span',film.episodes?.length>1?'第 '+(index+1)+' 集画质':'画质'),el('span','可用片源'));
      box.append(label);
      const rows=[];
      for(const [q,group] of groups){
        const row=action('',()=>{
          const sample=samples.get(episode);
          const verified=sample&&Date.now()-sample.at<45000?sample.hits.find(hit=>hit.quality===q):null;
          closePopup();play(film,index,q,{verified});
        });
        row.disabled=true;
        if(q===selected)row.classList.add('chosen');
        const count=el('b',group.length?'…':'0');
        row.append(el('span',labelQ(q)),count);box.append(row);
        rows.push({row,count,q,hasSources:group.length>0});
      }
      const note=el('p','正在检测可用片源…');
      note.setAttribute('role','status');
      box.append(note);
      const retry=action('重新检测',()=>check(true),'retry');
      box.append(retry);
      const other=action('查看其他入口',()=>{closePopup();showOther(film)},'retry');
      other.hidden=true;
      if(!selected&&showOther&&film.urls?.some(u=>u.access))box.append(other);
      async function check(fresh){
        retry.disabled=true;other.hidden=true;
        note.textContent='正在检测可用片源…';
        for(const {row,count,hasSources} of rows){
          row.disabled=true;count.textContent=hasSources?'…':'0';
        }
        const hits=await inspect(episode,fresh,partial=>{
          if(!box.isConnected)return;
          for(const {q,count,row} of rows){
            const n=partial.filter(s=>s.quality===q).length;
            if(n){count.textContent=n;row.disabled=false}
          }
        });
        if(!box.isConnected)return;
        for(const {q,count,row} of rows){
          const n=hits.filter(s=>s.quality===q).length;
          count.textContent=n;row.disabled=n===0;
        }
        note.textContent=hits.length?'选定后自动优选线路':noSourceMessage(episode);
        other.hidden=hits.length>0;
        retry.disabled=false;
        position();
      }
      const owner=button.closest('dialog')||document.body;
      owner.append(box);
      function position(){
        const r=button.getBoundingClientRect(), w=box.offsetWidth, h=box.offsetHeight;
        const top=r.bottom+8+h<=innerHeight-8?r.bottom+8:Math.max(8,r.top-h-8);
        box.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+'px';
        box.style.top=top+'px';
      }
      position();check(false);
    }
    return button;
  };
}
