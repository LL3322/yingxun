// Static-site player for the independent video representations in bbb_30fps.mpd.
// The direct .mp4 files on this host contain other tracks. Only use .m4v here.
const CDN = 'https://dash.akamaized.net/akamai/bbb_30fps/';
const LAST = 159, FRAMES = 19037, DURATION = FRAMES / 30;
const profiles = new Map([
  [2160, [3840, '640033', 12000]],
  [1080, [1920, '640028', 8000]],
  [720, [1280, '64001f', 4000]],
  [360, [640, '64001e', 800]]
]);

export function bunnySources() {
  return Array.from(profiles, ([quality, [width, codec, rate]]) => {
    const id = 'bbb_30fps_' + width + 'x' + quality + '_' + rate + 'k';
    return { name: 'Akamai', kind: 'dash', quality, width, bitrate: rate * 1000,
      mime: 'video/mp4; codecs="avc1.' + codec + '"', url: CDN + id + '/' + id + '_0.m4v' };
  });
}

function normalize(source) {
  if (source.kind === 'dash') {
    const known = bunnySources().find(s => s.quality === +source.quality && s.url === source.url);
    if (!known) throw Error('无法识别此视频分轨。');
    return { ...source, ...known };
  }
  const url = new URL(source.url, globalThis.location?.href);
  url.hash = '';
  const allowed = source.kind === 'local' ? url.protocol === 'blob:' :
    (source.kind === 'mp4' || source.kind === 'webm') && (url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)));
  if (!allowed || url.username || url.password) throw Error('不支持这个视频地址。');
  return { ...source, url: url.href };
}

const segmentUrl = (source, n) => source.url.replace(/_0\.m4v$/, '_' + n + '.m4v');
const ascii = (bytes, at, size = 4) => String.fromCharCode(...bytes.subarray(at, at + size));
const view = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const cancelled = signal => {
  if (signal?.aborted) throw signal.reason || new DOMException('已取消', 'AbortError');
};

function scope(signal, timeout) {
  cancelled(signal);
  const ctl = new AbortController();
  const abort = () => ctl.abort();
  signal?.addEventListener('abort', abort, { once:true });
  let timer;
  function reset() {
    clearTimeout(timer);
    timer = setTimeout(() => ctl.abort(new DOMException('视频请求超时。','TimeoutError')), timeout);
  }
  reset();
  return { signal:ctl.signal, reset, close() {
    clearTimeout(timer);
    signal?.removeEventListener('abort',abort);
    ctl.abort();
  }};
}

// Range requests are bounded locally too, in case an origin ignores Range.
// mbps is measured effective throughput including response time (not a line speed).
async function read(url, { signal, limit, timeout = 16000, asBlob = false, progress } = {}) {
  const task = scope(signal, timeout);
  const t0 = performance.now();
  try {
    const response = await fetch(url, {
      signal:task.signal, credentials:'omit', referrerPolicy:'no-referrer',
      cache:limit ? 'no-store' : 'default',
      headers:limit ? { Range:'bytes=0-' + (limit - 1) } : {}
    });
    const latency = performance.now() - t0;
    if (!response.ok || !response.body || (!limit && response.status !== 200))
      throw Object.assign(Error('无法读取视频文件。'),{status:response.status});
    const reader = response.body.getReader();
    const expected = Number(response.headers.get('content-length'));
    const pieces = [];
    let bytes = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      task.reset();
      const block = limit ? value.subarray(0,limit - bytes) : value;
      pieces.push(block);
      bytes += block.length;
      if (!limit && !asBlob && bytes > 16 * 1024 * 1024) throw Error('视频分段过大。');
      if (progress && expected > 0) progress(Math.min(.999, bytes / expected));
      if (limit && bytes >= limit) {
        reader.cancel().catch(() => {});
        break;
      }
    }
    cancelled(task.signal);
    if (!bytes) throw Error('空的视频文件。');
    const elapsed = performance.now() - t0;
    const mbps = elapsed > 0 ? bytes * .008 / elapsed : 0;
    const data = asBlob ? new Blob(pieces, { type:response.headers.get('content-type') || 'video/mp4' })
      : concat(pieces);
    return { data, latency, mbps };
  } finally { task.close(); }
}

function mediaClass(source) {
  return [globalThis.MediaSource,globalThis.ManagedMediaSource]
    .find(C => C?.isTypeSupported?.(source.mime));
}

function initOK(bytes) {
  if (ascii(bytes,4) !== 'ftyp') return false;
  const info = new TextDecoder('latin1').decode(bytes);
  return info.includes('moov') && info.includes('vide') && info.includes('avc1') && !info.includes('soun');
}

function validPrefix(bytes) {
  return bytes.length >= 100 && ascii(bytes,4) === 'styp' &&
    new TextDecoder('latin1').decode(bytes.subarray(0,256)).includes('moof');
}

async function fragment(source,n,signal) {
  const url = segmentUrl(source,n);
  for (let attempt = 0; ; attempt++) {
    try {
      const { data } = await read(url,{signal});
      if (n ? !validPrefix(data) : !initOK(data)) throw Error('视频分段格式不正确。');
      if (n) {
        const offset = view(data).getUint32(0);
        const moof = offset + view(data).getUint32(offset);
        const mdat = moof + view(data).getUint32(moof);
        if (ascii(data,mdat+4) !== 'mdat' || mdat + view(data).getUint32(mdat) !== data.length)
          throw Error('视频分段不完整。');
      }
      return data;
    } catch (err) {
      cancelled(signal);
      if (attempt >= 1) throw err;
    }
  }
}

async function testNative(source,signal) {
  const v = document.createElement('video');
  const task = scope(signal,7000);
  try {
    await new Promise((resolve,reject) => {
      const fail = () => reject(Error('无法读取视频信息。'));
      task.signal.addEventListener('abort',fail,{ once:true });
      v.onloadedmetadata = () => {
        if (!v.videoWidth || !v.videoHeight || !(v.duration > 0)) return fail();
        // Some Commons transcodes use non-square pixels. Accept only the coded
        // dimensions or the exact alternate display pair observed for that file.
        if ((source.kind === 'webm' || source.kind === 'mp4') && source.width != null) {
          const matches = (w,h) => v.videoWidth === w && v.videoHeight === h;
          if (!matches(source.width,source.quality) &&
              !matches(source.displaySize?.[0],source.displaySize?.[1])) return fail();
        }
        resolve();
      };
      v.onerror = fail;
      v.preload = 'metadata';
      v.playsInline = true;
      v.src = source.url;
    });
  } finally {
    v.onloadedmetadata = v.onerror = null;
    task.close();
    v.removeAttribute('src');
    v.load();
  }
}

async function measure(source,signal,deep,hasAlternative) {
  const dash = source.kind === 'dash';
  if (!dash && source.mime && !document.createElement('video').canPlayType(source.mime)) return null;
  if (dash) {
    if (!mediaClass(source)) return null;
    if (globalThis.navigator?.mediaCapabilities?.decodingInfo) {
      const caps = await navigator.mediaCapabilities.decodingInfo({
        type:'media-source',
        video:{ contentType:source.mime, width:source.width, height:source.quality,
          bitrate:source.bitrate, framerate:30 }
      }).catch(() => null);
      if (caps && !caps.supported) return null;
    }
    const init = await read(source.url,{signal,limit:4096,timeout:5000});
    if (!initOK(init.data)) return null;
  }
  // DASH checks distinct fragments. For a single native URL there is no
  // competing route to rank and repeated reads would all hit the same prefix.
  const repeat = deep && (dash || hasAlternative);
  const values = [];
  for (const n of repeat ? [1,51,132] : [1]) {
    let sample;
    try {
      sample = await read(dash ? segmentUrl(source,n) : source.url,
        {signal,limit:repeat ? 256*1024 : 32*1024, timeout:deep ? 8500 : 5000});
    } catch (err) {
      cancelled(signal);
      // Keep a verified native file as a backup if an optional timing sample
      // times out. Never ignore an access denial or a bad container signature.
      const transient = !err.status || err.status >= 500 || [408,429].includes(err.status);
      if (dash || !values.length || !transient) throw err;
      break;
    }
    if (dash && !validPrefix(sample.data)) return null;
    if (source.kind === 'mp4' && ascii(sample.data,4) !== 'ftyp') return null;
    if (source.kind === 'webm' && view(sample.data).getUint32(0) !== 0x1a45dfa3) return null;
    if (!dash && n === 1) await testNative(source,signal);
    values.push(sample);
  }
  const mean = key => values.reduce((sum,v) => sum + v[key],0) / values.length;
  const latency = mean('latency'), mbps = mean('mbps');
  const stability = values.length === 3 && mbps > 0 ? Math.min(...values.map(v=>v.mbps)) / mbps : null;
  const target = source.bitrate ? source.bitrate / 1e6 : 4;
  const speed = mbps / (target + mbps);
  const response = 200 / (200 + latency);
  const score = repeat ? 55*speed + 20*response + 25*(stability || 0) : 65*speed + 35*response;
  return { ...source, latency, mbps, stability, score };
}

async function parallel(items, count, visit) {
  let cursor = 0;
  const results = new Array(items.length);
  await Promise.all(Array.from({ length:Math.min(items.length,count) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await visit(items[index],index);
    }
  }));
  return results;
}

export async function probeSources(sources,{signal,deep=false,onHit}={}) {
  cancelled(signal);
  const unique = new Map();
  for (const value of sources) {
    try {
      const source = normalize(value);
      if (!unique.has(source.url)) unique.set(source.url,source);
    } catch { /* discard invalid addresses without hiding valid siblings */ }
  }
  const counts = new Map();
  for (const {quality} of unique.values()) counts.set(quality,(counts.get(quality) || 0)+1);
  const hits = await parallel([...unique.values()],deep ? 2 : 4,async source => {
    let hit;
    try { hit=await measure(source,signal,deep,counts.get(source.quality)>1); }
    catch { cancelled(signal); return null; }
    cancelled(signal);
    if(hit)onHit?.(hit);
    return hit;
  });
  cancelled(signal);
  return hits.filter(Boolean).sort((a,b) => b.score - a.score || a.latency - b.latency);
}

export function attachSource(video, raw, {start=0,onError=()=>{}}={}) {
  const source = normalize(raw);
  const dash = source.kind === 'dash';
  const MSE = dash && mediaClass(source);
  if (dash && !MSE) throw Error('浏览器不支持这个清晰度的分段视频。');
  const ms = MSE ? new MSE() : null;
  const url = ms ? URL.createObjectURL(ms) : source.url;
  const savedRemote = video.disableRemotePlayback;
  let stopped = false, failed = false, timer, sb, request, initialized = false, pending = true;
  let target = Number.isFinite(start) ? Math.max(0,start) : 0;
  const remove = [];
  const listen = (node,key,fn) => {
    node.addEventListener(key,fn);
    remove.push(()=>node.removeEventListener(key,fn));
  };
  const fail = error => {
    if (stopped || failed) return;
    failed = true;
    clearTimeout(timer);
    request?.abort();
    onError(error instanceof Error ? error : Error('此设备无法解码视频，请切换画质。'));
  };
  listen(video,'error',fail);
  listen(video,'loadedmetadata',() => {
    if (!pending) return;
    pending = false;
    if (target > 0) video.currentTime = Math.min(target,Math.max(0,video.duration-.05));
    schedule();
  });
  function schedule() {
    if (!ms || stopped || failed) return;
    clearTimeout(timer);
    timer = setTimeout(fill,0);
  }
  function position() {
    return Math.min(DURATION-.01,pending ? target : video.currentTime);
  }
  async function fill() {
    if (stopped || failed || request || !sb || sb.updating || ms.readyState === 'closed') return;
    let index = 0;
    try {
      if (initialized) {
        const pos = position();
        const ranges = sb.buffered;
        let end = pos;
        for (let i = 0; i < ranges.length; i++) {
          if (ranges.start(i) <= pos+.01 && ranges.end(i) > pos) end = ranges.end(i);
        }
        if (end >= DURATION-.005 && end > pos) {
          if (ms.readyState === 'open' && pos >= DURATION-4) ms.endOfStream();
          return;
        }
        if (ranges.length && ranges.start(0) < pos-25) {
          sb.remove(0,Math.floor((pos-12)/4)*4);
          return;
        }
        if (ranges.length && ranges.end(ranges.length-1) > pos+34) {
          sb.remove(Math.ceil((pos+16)/4)*4,DURATION);
          return;
        }
        if (end-pos > (video.paused ? .6 : source.quality === 2160 ? 9 : 14)) return;
        index = Math.min(LAST,Math.floor((end+.003)/4)+1);
      }
      request = new AbortController();
      const data = await fragment(source,index,request.signal);
      if (stopped || failed || request.signal.aborted || ms.readyState === 'closed') return;
      sb.appendBuffer(data);
      initialized = true;
    } catch (err) {
      if (!request?.signal.aborted) fail(err);
    } finally {
      const again = request?.signal.aborted;
      request = null;
      if (again) schedule();
    }
  }
  if (ms) {
    if (MSE === globalThis.ManagedMediaSource) video.disableRemotePlayback = true;
    listen(ms,'sourceopen',() => {
      try {
        if (!sb) {
          sb = ms.addSourceBuffer(source.mime);
          ms.duration = DURATION;
          listen(sb,'updateend',schedule);
          listen(sb,'error',fail);
          listen(sb,'bufferedchange',schedule);
        }
        schedule();
      } catch (err) { fail(err); }
    });
    listen(ms,'startstreaming',schedule);
    listen(video,'seeking',() => {
      pending = false;
      if (initialized) request?.abort();
      schedule();
    });
    for (const key of ['play','playing','progress','waiting','seeked','timeupdate']) listen(video,key,schedule);
  }
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  return () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    request?.abort();
    remove.forEach(unsubscribe => unsubscribe());
    if (video.src === url) {
      video.pause();
      video.removeAttribute('src');
      video.load();
      if (MSE === globalThis.ManagedMediaSource) video.disableRemotePlayback = savedRemote;
    }
    if (ms) URL.revokeObjectURL(url);
  };
}

function concat(arrays) {
  const buffer = new Uint8Array(arrays.reduce((n,item) => n+item.length,0));
  let at = 0;
  for (const block of arrays) {
    buffer.set(block,at);
    at += block.length;
  }
  return buffer;
}

// Build a fast-start MP4 without altering the AVC samples. Simply concatenating
// fMP4 chunks makes some players show a four-second duration. Hold the large
// mdat payloads as Blob parts and build only the seek tables in JS memory.
const words = values => {
  const data = new Uint8Array(values.length*4);
  const out = view(data);
  values.forEach((n,i) => out.setUint32(i*4,n));
  return data;
};
const chars = text => new TextEncoder().encode(text);
const box = (tag,bytes) => concat([words([8+bytes.length]),chars(tag),bytes]);

function sampleGroup(data) {
  const dv = view(data);
  const moof = dv.getUint32(0)+dv.getUint32(dv.getUint32(0));
  const trun = new TextDecoder('latin1').decode(data.subarray(0,256)).indexOf('trun')+4;
  if (trun < 4 || dv.getUint32(trun) !== 0x701) throw Error('未知的视频索引格式。');
  const count = dv.getUint32(trun+4);
  const start = moof + dv.getUint32(trun+8);
  if (count < 1 || count > 120 || ascii(data,start-4) !== 'mdat') throw Error('视频索引错误。');
  const sizes = [], keys = [];
  let total = 0;
  for (let i=0; i<count; i++) {
    const p = trun+12+i*12;
    const size = dv.getUint32(p+4);
    if (dv.getUint32(p) !== 1) throw Error('分段帧率不匹配。');
    if (!(dv.getUint32(p+8) & 0x10000)) keys.push(i+1);
    total += size;
    sizes.push(size);
  }
  if (start + total !== data.length) throw Error('视频内容不完整。');
  return { sizes, keys, payload:new Blob([data.subarray(start)]) };
}

function makeMovie(init,groups) {
  const sizes = [], sync = [], offsets = [], chunks = [];
  let payload = 0, previous = 0;
  groups.forEach((group,i) => {
    if (previous !== group.sizes.length) {
      previous = group.sizes.length;
      chunks.push(i+1,previous,1);
    }
    sync.push(...group.keys.map(n => n+sizes.length));
    sizes.push(...group.sizes);
    offsets.push(payload);
    payload += group.payload.size;
  });
  if (sizes.length !== FRAMES) throw Error('视频总帧数不匹配。');
  const rewrite = (data,base) => {
    const result = [], dv = view(data);
    for (let at = 0; at < data.length;) {
      const length = dv.getUint32(at);
      if (length < 8 || at+length > data.length) throw Error('无法读取初始化信息。');
      const tag = ascii(data,at+4);
      let body = data.slice(at+8,at+length);
      at += length;
      if (tag === 'mvex' || tag === 'ftyp') continue;
      if (['moov','trak','mdia','minf','stbl'].includes(tag)) body = rewrite(body,base);
      if (['mvhd','mdhd','tkhd'].includes(tag)) {
        if (body[0] !== 0) throw Error('不支持的时间戳版本。');
        view(body).setUint32(tag==='tkhd'?20:16,tag==='mdhd' ? FRAMES : Math.round(DURATION*1000));
      }
      if (tag === 'stts') {
        result.push(box('stss',words([0,sync.length,...sync])));
        body = words([0,1,FRAMES,1]);
      }
      if (tag === 'stsc') body = words([0,chunks.length/3,...chunks]);
      if (tag === 'stsz') body = words([0,0,FRAMES,...sizes]);
      if (tag === 'stco') body = words([0,offsets.length,...offsets.map(n=>n+base)]);
      result.push(box(tag,body));
    }
    return concat(result);
  };
  const ftyp = box('ftyp',concat([chars('isom'),words([0x200]),chars('isomiso2avc1mp41')]));
  const base = ftyp.length + rewrite(init,0).length + 8;
  return new Blob([ftyp,rewrite(init,base),words([payload+8]),chars('mdat'),
    ...groups.map(group => group.payload)], {type:'video/mp4'});
}

export async function downloadSource(raw,{signal,onProgress=()=>{}}={}) {
  const source = normalize(raw);
  cancelled(signal);
  onProgress(0);
  let blob;
  if (source.kind === 'dash') {
    const init = await fragment(source,0,signal);
    const workers = new AbortController();
    const cancel = () => workers.abort();
    cancelled(signal);
    signal?.addEventListener('abort',cancel,{once:true});
    let done = 0;
    try {
      const groups = await parallel(Array.from({length:LAST},(_,i)=>i+1),3,async n => {
        const group = sampleGroup(await fragment(source,n,workers.signal));
        onProgress(++done/(LAST+1));
        return group;
      });
      cancelled(signal);
      blob = makeMovie(init,groups);
    } finally {
      signal?.removeEventListener('abort',cancel);
      workers.abort();
    }
  } else {
    const result = await read(source.url,{signal,progress:onProgress,asBlob:true,timeout:30000});
    blob = result.data;
    const head = new Uint8Array(await blob.slice(0,16).arrayBuffer());
    if (source.kind === 'mp4' && ascii(head,4) !== 'ftyp' ||
        source.kind === 'webm' && view(head).getUint32(0) !== 0x1a45dfa3) {
      throw Error('下载内容与视频格式不符。');
    }
  }
  cancelled(signal);
  onProgress(1);
  return blob;
}
