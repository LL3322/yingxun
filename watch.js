import { attachSource, downloadSource, probeSources } from './stream.js';
import { sourceGroups } from './library.js';

const by = id => document.getElementById(id);
const qualityLabel = q => q === 2160 ? '4K' : q ? q+'P' : '原画';
const options = (select, values) => select.replaceChildren(...values.map(([text,value]) => new Option(text,value)));
const describe = s => s.kind === 'local' ? '本地文件' :
  s.name+' · '+Math.round(s.latency)+' ms · '+s.mbps.toFixed(1)+' Mbps';

export function initWatch({qualityButton,remember,toast}) {
  const dialog = by('watch'), video = by('video'), tap = by('tap'), loading = by('loading');
  const episode = by('episode'), speed = by('speed'), ratio = by('ratio'), line = by('line');
  const download = by('download'), buttonText = download.querySelector('span');
  const metrics = by('metrics'), stats = by('stats');
  let current = null;
  options(speed,[.5,.75,1,1.25,1.5,1.75,2].map(value=>[value+'×',value]));
  speed.value = '1';
  video.dataset.ratio = ratio.value;
  speed.onchange = () => {video.playbackRate = Number(speed.value);};
  ratio.onchange = () => {video.dataset.ratio = ratio.value;};

  function busy(message='') {
    loading.hidden = !message;
    loading.textContent = message;
  }
  function prompt(label, action) {
    tap.hidden = false;
    tap.lastChild.textContent = label;
    tap.onclick = action;
    busy();
  }
  function resetDownload(s) {
    clearTimeout(s.confirm);
    s.confirm = null;
    s.transfer?.abort();
    s.transfer = null;
    buttonText.textContent = '下载';
    download.title = '下载当前画质';
  }
  function stopSource(s) {
    clearTimeout(s.timer);
    s.attempt++;
    s.listeners?.abort();
    s.detach?.();
    s.detach = null;
    tap.hidden = true;
    tap.onclick = null;
    download.disabled = true;
  }
  function stop() {
    if (!current) return;
    const s = current;
    current = null;
    s.control.abort();
    resetDownload(s);
    stopSource(s);
    busy();
  }
  dialog.querySelector('[data-close]').onclick = () => {stop(); dialog.close();};
  dialog.addEventListener('close',()=>{ if (!dialog.open) stop(); });

  function renderStats(s) {
    const rows = s.ranked.map((item,i) => {
      const selected = item === s.source;
      let message = (selected ? '正在使用　' : i < s.order ? '已跳过　' : '备选　') + describe(item);
      if (item.kind !== 'local' && item.stability != null) {
        message += ' · 稳定度 '+ Math.round(item.stability*100) + '%';
      }
      return message;
    });
    if (s.film.local) {
      rows.push('视频仅在这台设备上播放。');
    } else if (rows.length) {
      rows.push('延迟和吞吐来自短时采样。稳定度为最低吞吐与平均吞吐之比。');
    } else {
      rows.push('此画质暂无通过检测的片源。');
    }
    if (video.videoWidth && s.started) rows.unshift('实播分辨率　'+video.videoWidth+' × '+video.videoHeight);
    metrics.replaceChildren(...rows.map(text=>{
      const p = document.createElement('p');
      p.textContent = text;
      return p;
    }));
  }
  stats.setAttribute('aria-controls','metrics');
  stats.onclick = () => {
    metrics.hidden = !metrics.hidden;
    stats.setAttribute('aria-expanded',String(!metrics.hidden));
    if (current) renderStats(current);
  };
  function summary(s) {
    const source = s.source;
    const name = source?.kind === 'local' ? '本地文件' : source?.name;
    const q = source?.quality || video.videoHeight;
    return [name,qualityLabel(q),s.film.silent ? '无声版' : '',
      s.ranked.length>1 ? '同档 '+s.ranked.length+' 个片源' : ''].filter(Boolean).join(' · ');
  }
  function showQuality(s) {
    const btn = qualityButton(s.film,s.index,s.quality);
    by('switchQ').replaceChildren(...(btn ? [btn] : []));
  }
  function nextSource(s,at) {
    if (current !== s) return;
    resetDownload(s);
    stopSource(s);
    s.started = false;
    s.start = at;
    const source = s.source = s.ranked[++s.order];
    renderStats(s);
    if (!source) {
      line.textContent = s.film.local ? '浏览器无法播放这个文件，请尝试 H.264 编码的 MP4。'
        : '这个画质暂时不可用，请重试或切换画质。';
      prompt('重新检测',()=>play(s.film,s.index,s.quality));
      return;
    }
    line.textContent = summary(s);
    busy(s.order ? '正在切换同档片源…' : '正在加载视频…');
    const id = s.attempt;
    const alive = () => current === s && id === s.attempt;
    const fail = () => {
      if (!alive()) return;
      const position = s.started ? video.currentTime : at;
      nextSource(s,position);
    };
    const arm = () => {
      clearTimeout(s.timer);
      s.timer = setTimeout(fail,20000);
    };
    const playNow = () => {
      if (!alive()) return;
      tap.hidden = true;
      arm();
      video.play().catch(err => {
        if (!alive() || err.name === 'AbortError') return;
        if (err.name === 'NotAllowedError') {
          clearTimeout(s.timer);
          prompt('点击播放', playNow);
        } else fail();
      });
    };
    const event = new AbortController();
    s.listeners = event;
    const on = (name,fn) => video.addEventListener(name,fn,{signal:event.signal});
    on('loadedmetadata',()=>{video.playbackRate = Number(speed.value);});
    on('playing',()=>{
      clearTimeout(s.timer);
      tap.hidden = true;
      busy();
      s.started = true;
      renderStats(s);
      if (!s.transfer && !s.confirm) line.textContent = summary(s);
      if (!s.recorded) {
        s.recorded = true;
        remember(s.film,s.index,s.quality);
      }
    });
    on('pause',()=>{if (s.started) {clearTimeout(s.timer);busy();}});
    on('waiting',()=>{
      if (!video.paused && !video.ended) {
        busy('正在缓冲…');
        arm();
      }
    });
    on('seeked',()=>{if (video.readyState >= 3) {clearTimeout(s.timer);busy();}});
    try {
      s.detach = attachSource(video,source,{start:at,onError:fail});
      video.playbackRate = Number(speed.value);
      video.muted = !!s.film.silent;
      download.disabled = false;
      playNow();
    } catch { fail(); }
  }

  async function play(film,index,quality,{allowFallback=false,verified}={}) {
    const entry = film.episodes?.[index];
    if (!entry) {toast?.('未找到这一集。'); return;}
    const same = current?.film.id === film.id && current.index === index;
    const at = same && !video.ended ? (current.started ? video.currentTime : current.start) : 0;
    stop();
    const s = current = {film,index,quality:+quality || 0,control:new AbortController(),
      order:-1,ranked:[],attempt:0,start:at};
    const multi = film.episodes.length > 1;
    by('watchTitle').textContent = multi ? film.title+' · '+(entry.title || '第 '+(index+1)+' 集') : film.title;
    options(episode,film.episodes.map((ep,i)=>[ep.title || '第 '+(i+1)+' 集',i]));
    episode.value = String(index);
    for (const id of ['prev','next','episodeBox']) by(id).hidden = !multi;
    by('prev').disabled = !index;
    by('next').disabled = index >= film.episodes.length-1;
    metrics.hidden = true;
    stats.setAttribute('aria-expanded','false');
    download.disabled = true;
    tap.hidden = true;
    showQuality(s);
    if (!dialog.open) dialog.showModal();
    by('screen').focus({preventScroll:true});
    busy('正在检测片源…');
    line.textContent = film.local ? '正在读取本地文件…' : '正在比较同档片源的速度和稳定性…';
    const available = sourceGroups(entry).flatMap(([,files])=>files);
    const levels = [...new Set(available.map(src => +src.quality || 0))].sort((a,b)=>b-a);
    const choices = [s.quality,...(allowFallback || !levels.includes(s.quality)
      ? levels.filter(q=>q!==s.quality) : [])];
    try {
      for (const q of choices) {
        const candidates = available.filter(src => (+src.quality || 0) === q);
        if (!candidates.length) continue;
        // For one native file the menu already checked the same bytes and dimensions.
        // Explicit retries and episode changes do not pass a menu measurement.
        const only = candidates.length===1 && candidates[0];
        const reuse = verified && only && ['webm','mp4'].includes(only.kind) &&
          only.kind===verified.kind && q===verified.quality &&
          new URL(only.url,globalThis.location?.href).href===verified.url;
        const found = film.local ? candidates : reuse ? [verified] :
          await probeSources(candidates,{signal:s.control.signal,deep:true});
        if (current !== s) return;
        if (found.length) {
          s.ranked = found;
          if (q !== s.quality) {s.quality=q; showQuality(s);}
          break;
        }
      }
    } catch { if (current !== s) return; }
    nextSource(s,at);
  }
  const change = index => {
    if (current) play(current.film,index,current.quality,{allowFallback:true});
  };
  by('prev').onclick = () => change(current.index-1);
  by('next').onclick = () => change(current.index+1);
  episode.onchange = () => change(+episode.value);

  download.onclick = async () => {
    const s = current;
    if (!s?.source) return;
    if (s.transfer) {
      resetDownload(s);
      line.textContent = '已取消下载';
      return;
    }
    const source = s.source;
    if (source.kind==='local') {
      // The caller already owns this object URL. Reuse it even for very large files.
      const a = document.createElement('a');
      a.href = source.url;
      a.download = s.film.episodes[s.index].title || s.film.title;
      dialog.append(a);
      a.click();
      a.remove();
      line.textContent = '已提交浏览器另存本地视频。';
      return;
    }
    const size = source.kind === 'dash' ? Math.ceil(source.bitrate*635/8e6) : (source.bytes || 0)/1e6;
    if (size > 100 && !s.confirm) {
      buttonText.textContent = '确认下载';
      line.textContent = '约 '+Math.round(size)+' MB，请确认设备空间和流量充足。';
      s.confirm = setTimeout(()=>{resetDownload(s);line.textContent=summary(s);},10000);
      return;
    }
    clearTimeout(s.confirm);
    s.confirm = null;
    const transfer = s.transfer = new AbortController();
    buttonText.textContent = '取消下载';
    download.title = '取消本次下载';
    const active = () => current===s && s.transfer===transfer;
    try {
      const file = await downloadSource(source,{signal:transfer.signal,onProgress:value=>{
        if (active()) line.textContent='正在准备下载　'+Math.floor(value*100)+'%';
      }});
      if (!active()) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      const ext = source.kind==='webm' || file.type.includes('webm') ? 'webm' : 'mp4';
      const name = by('watchTitle').textContent.replace(/[\\/:*?"<>|]/g,'_').slice(0,100);
      a.download = name+'-'+qualityLabel(s.quality)+(s.film.silent?'-无声':'')+'.'+ext;
      dialog.append(a);
      a.click();
      a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      line.textContent = '视频已准备好，已提交浏览器保存。';
    } catch {
      if (active()) line.textContent = '下载未完成，请重试或降低画质。';
    } finally {
      if (active()) resetDownload(s);
    }
  };

  dialog.addEventListener('keydown',event=>{
    if (event.ctrlKey || event.altKey || event.metaKey || event.target.closest('button,select,input,a')) return;
    if (!current?.source || !['Space','ArrowLeft','ArrowRight'].includes(event.code)) return;
    event.preventDefault();
    if (event.code==='Space') {
      if (video.paused) video.play().catch(()=>{}); else video.pause();
    } else if (Number.isFinite(video.duration)) {
      video.currentTime=Math.max(0,Math.min(video.duration,video.currentTime+(event.code==='ArrowLeft'?-5:5)));
    }
  });
  return play;
}
