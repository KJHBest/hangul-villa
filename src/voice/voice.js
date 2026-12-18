// 뿅! 한글빌라 — 음성 재생 엔진.  [voice]
// 미리 만들어 둔 음성(assets/voice/<id>.mp3, Qwen3-TTS 로 생성)을 재생한다. 게임 안에서 음성을 합성하지 않는다.
//
//   createVoice({ base }) -> { load(), unlock(), preload(ids), say(seq, opts), blip(id, gain), stop(), level(), speaking, onSay(fn), has(id) }
//
//   say(['say/find', 0.4, 'syl/AC00'])     클립과 쉼(초)을 차례로. 새 say 가 오면 앞의 것은 멈춘다 (opts.interrupt = false 면 기다림).
//   say([{ id: 'jamo/v/a', text: '아' }])   text 는 자막과, 음성 파일이 없을 때 기기 내장 음성으로 읽을 글.
//   level()                                지금 나오는 소리의 크기 0..1 (포무의 입, 또박이의 빛을 움직이는 데 쓴다)
//
// 음성 파일이 없으면: 개발 중에는 기기 내장 음성(ko-KR)으로 대신 읽고 콘솔에 경고를 한 번 남긴다.

export function createVoice({ base = 'assets/voice/' } = {}) {
  let ctx = null, bus = null, out = null, analyser = null, buf = null;
  let manifest = null;
  const cache = new Map();          // id -> Promise<AudioBuffer|null>
  const warned = new Set();
  const listeners = [];
  let token = 0, source = null, speaking = false, volume = 1;

  async function load() {
    try {
      const r = await fetch(`${base}manifest.json`, { cache: 'no-cache' });
      manifest = r.ok ? await r.json() : { clips: {} };
    } catch (e) { manifest = { clips: {} }; }
    return manifest;
  }
  const has = (id) => !!(manifest && manifest.clips && manifest.clips[id]);

  /** 첫 터치에서 불러야 한다 (아이패드는 그 뒤에만 소리가 난다) */
  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      // 소리 -> bus -> out(음량) -> 스피커.  bus -> analyser: 입 모양은 음량 설정과 상관없이 원래 소리의 크기를 따른다.
      bus = ctx.createGain();
      out = ctx.createGain(); out.gain.value = volume;
      analyser = ctx.createAnalyser(); analyser.fftSize = 512; buf = new Uint8Array(analyser.fftSize);
      bus.connect(out); out.connect(ctx.destination); bus.connect(analyser);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function fetchBuffer(id) {
    if (cache.has(id)) return cache.get(id);
    const p = (async () => {
      if (!ctx || !has(id)) return null;
      try {
        const r = await fetch(`${base}${id}.mp3`);
        if (!r.ok) return null;
        return await ctx.decodeAudioData(await r.arrayBuffer());
      } catch (e) { return null; }
    })();
    cache.set(id, p);
    return p;
  }
  /** 판을 시작하기 전에 그 판의 음성을 받아 둔다 */
  function preload(ids) { return Promise.all(ids.map((id) => fetchBuffer(id))); }

  const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
  function playBuffer(b) {
    return new Promise((res) => {
      const src = ctx.createBufferSource();
      src.buffer = b; src.connect(bus);
      src.onended = () => { if (source === src) source = null; res(); };
      source = src; src.start();
    });
  }
  function speakFallback(text) {
    return new Promise((res) => {
      const ss = window.speechSynthesis;
      if (!ss || !text) return res();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ko-KR'; u.rate = 0.85; u.onend = u.onerror = () => res();
      ss.speak(u);
      setTimeout(res, 4000);
    });
  }
  function stop() {
    token++;
    if (source) { try { source.onended = null; source.stop(); } catch (e) { /* 이미 끝남 */ } source = null; }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    speaking = false;
  }

  async function say(seq, { interrupt = true } = {}) {
    if (!Array.isArray(seq)) seq = [seq];
    if (interrupt) stop();
    const my = ++token;
    speaking = true;
    for (const item of seq) {
      if (my !== token) return false;
      if (typeof item === 'number') { await sleep(item); continue; }
      const id = typeof item === 'string' ? item : item.id;
      const text = (typeof item === 'object' && item.text) || (has(id) && manifest.clips[id].text) || '';
      for (const fn of listeners) { try { fn({ id, text }); } catch (e) { console.error(e); } }
      const b = await fetchBuffer(id);
      if (my !== token) return false;
      if (b) await playBuffer(b);
      else {
        if (!warned.has(id)) { warned.add(id); console.warn(`[voice] 음성 파일이 없어요: ${id} ("${text}") — 기기 내장 음성으로 대신 읽습니다`); }
        await speakFallback(text);
      }
    }
    if (my === token) speaking = false;
    return my === token;
  }

  /** 짧은 소리 하나를 지금 하는 말에 겹쳐서 낸다 (포무의 감탄). 말하는 차례를 건드리지 않고, 없는 소리면 조용히 넘어간다. */
  function blip(id, gain = 0.6) {
    if (!ctx || !has(id)) return;
    fetchBuffer(id).then((b) => {
      if (!b) return;
      const src = ctx.createBufferSource(), g = ctx.createGain();
      g.gain.value = gain; src.buffer = b; src.connect(g); g.connect(out); src.start();
    });
  }

  /** 지금 나오는 소리의 크기 0..1 */
  function level() {
    if (!analyser || !source) return 0;
    analyser.getByteTimeDomainData(buf);
    let s = 0;
    for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; s += v * v; }
    return Math.min(1, Math.sqrt(s / buf.length) * 3.2);
  }

  return {
    load, unlock, preload, say, blip, stop, level, has,
    onSay(fn) { listeners.push(fn); },
    setVolume(v) { volume = v; if (out) out.gain.value = v; },
    get speaking() { return speaking; },
    get manifest() { return manifest; },
    get ready() { return !!ctx && ctx.state === 'running'; },
  };
}
