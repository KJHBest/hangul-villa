// 뿅! 한글빌라 — 한 판의 진행.  [lesson]
// 한 판 = 문제 여러 개 → 꿀꺽 타임 → 별. 문제는 세 가지이고, 아이가 하는 일은 모두 같다: 굴러가서 삼킨다.
//   find   또박이가 들려준(또는 보여 준) 글자 하나를 찾아 삼킨다
//   blend  자음과 모음을 삼키면 뱃속 글자 틀에서 합쳐져 글자가 된다 ("그, 아, 가!")
//   name   음절을 차례로 삼켜 이름을 잃은 물건의 이름을 돌려준다
//
// 피드백 규칙 (docs/01-concept.md 8절)
//   · 닿으면 삼킨다. 맞으면 뱃속에 남고, 틀리면 뱉는다 (글자는 제자리로). 감점, 시간 제한, 실패가 없다.
//   · 틀리면 "삼킨 글자의 소리"와 "찾을 소리"를 차례로 들려준다. 틀린 답도 정보가 된다.
//   · 2번 틀리면 정답이 통통 뛰고, 3번 틀리면 나머지 글자가 흐려진다. 오래 가만히 있으면 다시 들려주고, 더 있으면 힌트.
//   · 별은 첫 시도에 맞힌 문제 수로 주되, 판을 끝내면 적어도 1개.
//
//   createLessonRunner(ctx) -> { start(index), abort(), update(dt), state, wanted() -> 지금 삼켜야 맞는 글자들, choose('next' | 'again' | 'home'),
//                                onHome(fn) }   결과 화면에서 집을 고르면 onHome 이 불린다
import * as THREE from '../../lib/three/build/three.module.js';
import { createScript } from './script.js';
import { soundOf, nameOf, decompose } from '../hangul/hangul.js';
import { SAY, PRAISE, PRAISE_AFTER_MISS, WORDS } from '../data/content.js';
import { createWordObject } from '../words/wordObject.js';

const IDLE_REPEAT = 16;      // s: 이만큼 가만히 있으면 다시 들려준다
const IDLE_HINT = 34;        // s: 이만큼 가만히 있으면 정답이 통통 뛴다
const GULP_SECONDS = 10, GULP_CANDIES = 110;
const TINT = { r: 1.0, g: 0.5, b: 0.65 }, WHITE = { r: 1, g: 1, b: 1 };

export function createLessonRunner(ctx) {
  const { field, belly, voice, A, hud, local, progress, fx, scene, camera, floorY, envMap, gulp, planner, radius0, cameraPos, stage } = ctx;
  const touches = [];
  const objs = [];                      // 방에 있는 낱말 물건 (사라지는 중인 것 포함)
  const state = { phase: 'idle', index: 0, lessonId: null, problem: -1, total: 0, type: null, misses: 0, lessonsThisSession: 0 };
  let script = null, repeat = null, want = () => [], choice = null, praiseAt = 0, homeFn = null;
  const v = new THREE.Vector3(), dir = new THREE.Vector3();

  field.onTouch((L) => { if (state.phase === 'problem') touches.push(L); });
  hud.onRepeat(() => { if (repeat) repeat(); });

  // ---------------------------------------------------------------- 말하기
  const say = (id) => ({ id: `say/${id}`, text: SAY[id] });
  const snd = (ch) => { const s = soundOf(ch) || nameOf(ch); return { id: s.id, text: s.text }; };
  /** 말하고, 걸리는 시간(초)을 돌려준다. 기다릴지는 부르는 쪽이 정한다. */
  function speak(seq) {
    voice.say(seq);
    let t = 0;
    const clips = (voice.manifest && voice.manifest.clips) || {};
    for (const it of seq) t += typeof it === 'number' ? it : (clips[it.id] ? clips[it.id].seconds : 0.3 + 0.16 * (it.text || '').length);
    return t;
  }
  const praise = (missed) => say(missed ? PRAISE_AFTER_MISS : PRAISE[praiseAt++ % PRAISE.length]);

  // ---------------------------------------------------------------- 포무가 하는 일
  const bellyPos = (out) => local.pomu.absorbAnchor.getWorldPosition(out);
  function* swallow(L) {
    let done = false;
    dir.set(L.object.position.x - local.state.pos.x, 0, L.object.position.z - local.state.pos.z);
    local.pomu.gulp(0.45, dir);
    A.gulp(2);
    voice.blip('pomu/nyam', 0.55);
    L.swallow(bellyPos, () => { done = true; });
    yield () => done;
  }
  function spit(L) {
    local.pomu.setExpression('surprised', 0.8); local.pomu.jiggle(0.9);
    A.bump(0.7);
    voice.blip('pomu/twe', 0.55);
    L.spit(bellyPos(v).clone());
  }
  function celebrate(at, big) {
    fx.burst(at.x, at.y, at.z, local.state.radius * (big ? 1.7 : 1.15), TINT, WHITE, big ? 4 : 2);
    A.pop(big ? 4 : 2, big ? 3 : 1);
    local.pomu.setExpression('happy', 1.4); local.pomu.jiggle(0.7);
  }

  /** 다음에 닿는 글자를 기다린다. 오래 가만히 있으면 다시 들려주고, 더 있으면 힌트. */
  function* nextTouch(h) {
    let idle = 0, repeated = false;
    return yield (dt) => {
      idle += dt;
      if (!repeated && idle > IDLE_REPEAT) { repeated = true; if (repeat) repeat(); }
      if (idle > IDLE_HINT && !h.hinted) { h.hinted = true; hint(1); }
      while (touches.length) { const L = touches.shift(); if (L.state === 'idle' && field.letters.includes(L)) return L; }
      return null;
    };
  }
  /** 힌트: 1 = 정답이 통통 뛴다, 2 = 나머지가 흐려진다 */
  function hint(level) {
    const ok = want();
    for (const L of field.letters) {
      if (L.state !== 'idle') continue;
      L.setHint(ok.includes(L));
      if (level >= 2) L.setFaded(!ok.includes(L));
    }
  }
  /** 틀렸을 때: 뱉고, 삼킨 글자의 소리와 찾을 소리를 차례로 들려준다 */
  function* wrong(L, needCh, h) {
    h.misses++; state.misses = h.misses;
    spit(L);
    yield 0.45;
    speak([say('oops'), 0.15, snd(L.ch), 0.4, say('need'), 0.15, snd(needCh), ...(h.misses === 2 ? [0.35, say('look')] : [])]);
    if (h.misses >= 2) { h.hinted = true; hint(h.misses >= 3 ? 2 : 1); }
  }
  /** 글자를 놓을 때 비워 둘 곳: 포무 곁, 카메라 바로 앞, 낱말 물건 둘레 */
  function avoid() {
    const a = [{ x: local.state.pos.x, z: local.state.pos.z, r: 1.15 }];
    if (cameraPos) a.push({ x: cameraPos.x, z: cameraPos.z, r: 1.6 });
    for (const o of objs) if (!o.gone) a.push({ x: o.object.position.x, z: o.object.position.z, r: o.radius + 0.85 });
    return a;
  }
  const result = (h) => (h.misses === 0 && !h.hinted ? 'first' : h.misses === 0 ? 'hinted' : 'late');

  // ---------------------------------------------------------------- 문제: 찾기
  function* find(p) {
    const h = { misses: 0, hinted: false };
    field.set([p.target, ...p.others], { avoid: avoid() });
    want = () => field.letters.filter((L) => L.ch === p.target && L.state === 'idle');
    hud.setGoal({ type: 'find', cue: p.cue, ch: p.target });
    const prompt = p.cue === 'show' ? [say('meet'), 0.2, snd(p.target), 0.45, snd(p.target), 0.3, say('findsame')] : [say('listen'), 0.3, snd(p.target), 0.6, snd(p.target)];
    repeat = () => speak([snd(p.target), 0.5, snd(p.target)]);
    speak(prompt);
    for (;;) {
      const L = yield* nextTouch(h);
      yield* swallow(L);
      if (L.ch === p.target) break;
      progress.confuse(p.target, L.ch);
      yield* wrong(L, p.target, h);
    }
    belly.openSingle(p.target); belly.fill(0);
    celebrate(bellyPos(v), false);
    const t = speak([snd(p.target), 0.3, praise(h.misses > 0)]);
    progress.mark(p.target, result(h));
    yield Math.max(1.3, t * 0.6);
    belly.complete(); field.clear();
    yield 0.7;
    return result(h);
  }

  // ---------------------------------------------------------------- 문제: 합체
  function* blend(p) {
    const h = { misses: 0, hinted: false };
    const d = decompose(p.target);
    const need = [['cho', d.cho], ['jung', d.jung], ...(d.jong ? [['jong', d.jong]] : [])];      // 아직 삼키지 않은 조각
    const filled = new Set();
    field.set([...need.map((n) => n[1]), ...p.others], { avoid: avoid() });
    belly.openFrame(p.target);
    want = () => field.letters.filter((L) => L.state === 'idle' && need.some((n) => n[1] === L.ch));
    const goal = () => hud.setGoal({ type: 'blend', cue: p.cue, ch: p.target, filled });
    goal();
    const parts = need.map((n) => n[1]).filter((c) => soundOf(c));       // 첫소리 ㅇ 은 소리가 없다
    const prompt = [say('make'), 0.25, snd(p.target), ...(p.cue === 'show' ? [0.5, ...parts.flatMap((c) => [snd(c), 0.3])] : [0.6, snd(p.target)])];
    repeat = () => speak([snd(p.target), 0.5, ...need.filter((n) => soundOf(n[1])).flatMap((n) => [snd(n[1]), 0.3])]);
    speak(prompt);
    while (need.length) {
      const L = yield* nextTouch(h);
      yield* swallow(L);
      const i = need.findIndex((n) => n[1] === L.ch);
      if (i < 0) { progress.confuse(need[0][1], L.ch); yield* wrong(L, need[0][1], h); continue; }
      const [part] = need.splice(i, 1)[0];
      belly.fill(part); filled.add(part); goal();
      A.pop(1, 1);
      if (need.length) speak([snd(L.ch)]);
      if (h.hinted) hint(h.misses >= 3 ? 2 : 1);
    }
    yield 0.35;
    belly.complete();
    celebrate(bellyPos(v), true);
    const t = speak([...parts.flatMap((c) => [snd(c), 0.22]), 0.15, snd(p.target), 0.35, praise(h.misses > 0)]);
    progress.mark(p.target, result(h));
    field.clear();
    yield Math.max(2.0, t * 0.75);
    return result(h);
  }

  // ---------------------------------------------------------------- 문제: 이름 돌려주기
  function* name(p) {
    const h = { misses: 0, hinted: false };
    const word = WORDS[p.word], syl = [...word.text];
    const obj = createWordObject(word, { envMap, showModel: p.cue === 'show' });
    // 물건은 화면 가운데쯤에 (구석에 두면 이름을 되찾는 장면이 화면 밖에서 일어날 수 있다)
    const cand = field.spots(24, avoid(), obj.radius + 0.2, 0.3);
    if (stage) cand.sort((a, b) => Math.hypot(a.x - stage.x, a.z - stage.z) - Math.hypot(b.x - stage.x, b.z - stage.z));
    const spot = cand[0] || { x: local.state.pos.x + 1.2, z: local.state.pos.z };
    obj.object.position.set(spot.x, floorY, spot.z);
    scene.add(obj.object); objs.push(obj);
    field.set([...syl, ...p.others], { avoid: avoid() });
    belly.openWord(word.text);
    let at = 0;
    want = () => { const L = field.letters.find((x) => x.state === 'idle' && x.ch === syl[at]); return L ? [L] : []; };
    const goal = () => hud.setGoal({ type: 'name', cue: p.cue, text: word.text, filled: at });
    goal();
    const wsnd = { id: `word/${p.word}`, text: word.text };
    repeat = () => speak([wsnd, 0.4, ...syl.slice(at).flatMap((c) => [snd(c), 0.3])]);
    speak([say('what'), 0.3, wsnd, 0.5, ...syl.flatMap((c) => [snd(c), 0.3]), 0.2, wsnd]);
    while (at < syl.length) {
      const L = yield* nextTouch(h);
      yield* swallow(L);
      if (L.ch !== syl[at]) { progress.confuse(syl[at], L.ch); yield* wrong(L, syl[at], h); continue; }
      belly.fill(at); obj.fillTag(at); at++; goal();
      A.pop(1, 1);
      if (at < syl.length) speak([snd(L.ch)]);
      if (h.hinted) hint(h.misses >= 3 ? 2 : 1);
    }
    yield 0.35;
    belly.complete();
    celebrate(bellyPos(v), false);
    field.clear();
    yield 0.4;
    obj.reveal();
    celebrate(v.set(spot.x, floorY + obj.height * 0.6, spot.z), true);
    const t = speak([wsnd, 0.35, { id: `word/${p.word}/after`, text: word.after }, 0.3, praise(h.misses > 0)]);
    progress.mark(`word:${p.word}`, result(h));
    yield Math.max(2.6, t * 0.8);
    obj.leave();
    yield 0.35;
    return result(h);
  }

  const PROBLEMS = { find, blend, name };

  // ---------------------------------------------------------------- 한 판
  /** 이 판에 나올 음성 (판을 시작할 때 미리 받아 둔다: 낱말 음성은 판마다 필요한 것만) */
  function clipsFor(def) {
    const ids = new Set();
    const ch = (c) => { const s = soundOf(c) || nameOf(c); if (s) ids.add(s.id); };
    for (const p of def.problems) {
      if (p.type === 'name') { ids.add(`word/${p.word}`); ids.add(`word/${p.word}/after`); for (const c of WORDS[p.word].text) ch(c); }
      else { ch(p.target); if (p.type === 'blend') { const d = decompose(p.target); [d.cho, d.jung, d.jong].filter(Boolean).forEach(ch); } }
      for (const c of p.others || []) ch(c);
    }
    return [...ids];
  }

  function* lesson(def) {
    voice.preload(clipsFor(def));
    const n = def.problems.length, results = [];
    state.lessonId = def.id; state.total = n; state.problem = -1; state.phase = 'intro';
    local.state.targetRadius = radius0;                 // 꿀꺽 타임에 커진 몸은 다음 판에서 원래대로
    hud.hideResult(); hud.setCandy(null); hud.setTimer(null); hud.setGoal(null); hud.setDots(n, results);
    if (state.lessonsThisSession === 0) yield speak([0.4, say('hello'), 0.25, say('letsgo')]) * 0.8;
    else yield 0.5;
    for (let i = 0; i < n; i++) {
      const p = def.problems[i];
      state.problem = i; state.type = p.type; state.misses = 0; state.phase = 'problem';
      touches.length = 0;
      const r = yield* PROBLEMS[p.type](p);
      results.push(r);
      hud.setDots(n, results); hud.setGoal(null);
      repeat = null; want = () => [];
      state.phase = 'between';
      yield 0.3;
    }
    // 꿀꺽 타임
    state.phase = 'reward';
    field.clear(); belly.clear();
    speak([say('gulp')]);
    yield 0.6;
    gulp.start(GULP_CANDIES);
    let t = 0;
    yield (dt) => { t += dt; hud.setTimer(1 - t / GULP_SECONDS); hud.setCandy(gulp.eaten); return t >= GULP_SECONDS || (t > 2.5 && gulp.left === 0); };
    gulp.stop(); hud.setTimer(null);
    // 별: 첫 시도에 맞힌 문제가 80% 이상이면 3개, 절반 이상이면 2개, 판을 끝냈으면 적어도 1개
    const firsts = results.filter((r) => r === 'first').length;
    const stars = firsts >= Math.ceil(n * 0.8) ? 3 : firsts >= Math.ceil(n * 0.5) ? 2 : 1;
    progress.setStars(def.id, stars);
    state.phase = 'result'; state.stars = stars; choice = null;
    hud.showResult({ stars, onNext: () => { choice = 'next'; }, onAgain: () => { choice = 'again'; }, onHome: () => { choice = 'home'; } });
    A.fanfare(stars);
    speak([0.5, say(`done${stars}`)]);
    const c = yield () => choice;
    hud.hideResult(); hud.setCandy(null);
    state.lessonsThisSession++;
    return c;
  }

  function start(index) {
    state.index = index;
    script = createScript(lesson(planner.lesson(index)));
  }

  /** 하던 판을 그만둔다 (타이틀로 돌아갈 때). 놓인 글자, 뱃속, 사탕, 화면, 말을 모두 치운다. */
  function abort() {
    if (script) { script.stop(); script = null; }
    touches.length = 0; repeat = null; want = () => []; choice = null;
    field.clear(); belly.clear(); gulp.stop();
    for (const o of objs) o.leave();
    hud.setGoal(null); hud.hideResult(); hud.setCandy(null); hud.setTimer(null); hud.setDots(0); hud.setEdges([], null);
    voice.stop();
    local.state.targetRadius = radius0;
    state.phase = 'idle'; state.problem = -1; state.lessonId = null; state.type = null;
  }

  function update(dt) {
    for (let i = objs.length - 1; i >= 0; i--) { objs[i].update(dt, camera); if (objs[i].gone) { objs[i].dispose(); objs.splice(i, 1); } }
    if (!script) return;
    script.update(dt);
    if (script.done) {
      const c = script.value;
      if (c !== 'again') progress.lessonIndex = state.index + 1;      // 끝낸 판은 끝낸 것 (집으로 가도 다음에는 다음 판부터)
      if (c === 'home') { script = null; state.phase = 'idle'; if (homeFn) homeFn(); return; }
      start(c === 'again' ? state.index : state.index + 1);
    }
  }

  return {
    start, abort, update, state,
    onHome(fn) { homeFn = fn; },
    /** 지금 삼켜야 맞는 글자들 (확인 도구와 힌트가 쓴다) */
    wanted: () => want(),
    choose(c) { choice = c; },
    repeat() { if (repeat) repeat(); },
    get objects() { return objs; },
  };
}
