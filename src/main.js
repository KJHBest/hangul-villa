// 뿅! 한글빌라 — 부팅, 모듈 연결, 프레임 루프.
//
// 두 가지로 열린다:
//   판 (기본)        타이틀에서 수준을 고르면 아이방에서 문제 → 꿀꺽 타임 → 별. 찾기, 합체, 이름 돌려주기 (lesson/lesson.js)
//                    놀이 중에 오른쪽 아래 집 단추를 꾹 누르거나, 별 화면에서 집을 누르면 타이틀로 돌아온다.
//   ?mode=playground 글자 놀이터: 글자가 놓여 있고 닿으면 소리만 난다 (삼키지 않는다)
//
// URL: ?q=high|medium|low   ?mode=playground   ?show=ㅏㅓㅗ가나 (놀이터에 놓을 글자)   ?lesson=N (타이틀의 [이어서 하기]가 N번째 판부터, 0부터 셈)
//      ?seed=N (글자 자리)   ?adapt=0 (해상도 자동 조절 끔)   ?fresh=1 (저장된 진도를 쓰지 않음)
// 확인용 손잡이: window.__hv (맨 아래)
import * as THREE from '../lib/three/build/three.module.js';
import { QUALITY, GAME } from './config.js';
import { roomById, FLOOR_Y } from './layout.js';
import { setEnvironment, setMaterialQuality, materialsReady, applyProbes } from './look/materials.js';
import { createLighting } from './look/lighting.js';
import { createPost } from './look/post.js';
import { createHouse } from './house/house.js';
import { createFurniture } from './furniture/furniture.js';
import { createPlayer } from './player/player.js';
import { createKidCamera } from './player/kidCamera.js';
import { createPathGrid } from './player/pathGrid.js';
import { createAudio } from './ui/audio.js';
import { createKidInput } from './ui/kidInput.js';
import { createKidHud } from './ui/kidHud.js';
import { createTitle, createHoldButton } from './ui/title.js';
import { createField } from './letters/field.js';
import { createBelly } from './belly/belly.js';
import { createVoice } from './voice/voice.js';
import { createFx } from './items/fx.js';
import { createGulpTime } from './reward/gulpTime.js';
import { createProgress } from './progress/progress.js';
import { createPlanner } from './lesson/planner.js';
import { createLessonRunner } from './lesson/lesson.js';
import { soundOf, nameOf, CONSONANTS, isSyllable, isJamo } from './hangul/hangul.js';
import { PLAYGROUND, SAY, LEVELS } from './data/content.js';

window.__hvBooted = true;      // 여기까지 왔으면 모든 모듈을 읽었다 (index.html 의 '시작하지 못했어요' 안내를 끈다)
const $ = (id) => document.getElementById(id);
function fatal(msg) { const el = $('fatal'); el.hidden = false; el.textContent = '⚠ ' + msg; }
window.addEventListener('error', (e) => { if (e.message) fatal(e.message + (e.filename ? `\n${e.filename}:${e.lineno}` : '')); });
window.addEventListener('unhandledrejection', (e) => fatal(String(e.reason && (e.reason.stack || e.reason))));
// 다음 그리기 때까지 기다린다. 화면이 가려져 있으면 브라우저가 그리기를 멈추므로, 그때는 조금 기다렸다가 그냥 간다.
const nextFrame = () => new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(go); setTimeout(go, 120); });
async function progress(p, text) { $('loader-fill').style.width = `${Math.round(p * 100)}%`; $('loader-text').textContent = text; await nextFrame(); }
const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
const noop = () => {};
const URLP = new URLSearchParams(location.search);

// ---------------------------------------------------------------- 어린이용 수치
const KID = {
  room: 'kids',                    // 이 판의 방 (layout.js 의 방 id)
  radius: 0.26,                    // 포무의 크기 (m). 자라지 않는다.
  spawn: [-6.2, -4.4],             // 포무가 처음 서는 자리 (x, z)
  // 카메라: 북쪽 벽에서 남쪽을 본다. 남쪽 벽에는 열린 문짝이 있어서 그쪽에 달면 시야를 가린다. 좌우는 천막과 이층 침대를 피한다.
  camera: { side: 'north', xMin: -9.8, xMax: -6.7 },
  // 문을 막는 보이지 않는 벽 (아이방의 남쪽 문): 한 판은 방 하나에서 끝난다
  gate: { min: [-7.15, 0, -2.25], max: [-5.75, 2.4, -1.85] },
  letters: [...PLAYGROUND.vowels, ...PLAYGROUND.consonants],
  // 굴러가는 느낌: 기존 게임보다 느리고 순하게
  game: { baseSpeed: 0.95, maxSpeedPerRadius: 3.0, moveAccel: 4.2 },
};

/** iPadOS·iOS 15 이하 (아이패드 에어 2 등: 업데이트가 끝난 기기). Safari 가 오래되고 기기가 약하다 -> 가장 가볍게. */
function oldApple() {
  const ua = navigator.userAgent || '';
  const apple = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
  const m = /OS (\d+)_\d+[^)]*like Mac OS X/.exec(ua) || /Version\/(\d+)\.[\d.]+.*Safari/.exec(ua);
  return apple && !!m && +m[1] < 16;
}
const OLD_APPLE = oldApple();

function detectQuality() {
  const q = URLP.get('q'); if (q && QUALITY[q]) return q;
  if (OLD_APPLE) return 'low';
  const ua = navigator.userAgent || '';
  const iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
  if (iPad) return 'medium';
  if (/iPhone|iPod|Android|Mobile/i.test(ua)) return 'low';
  return 'high';
}

async function boot() {
  const qualityName = detectQuality();
  const Q = { ...QUALITY[qualityName] };
  setMaterialQuality(Q);
  Object.assign(GAME, KID.game);

  await progress(0.05, '그림 그릴 준비 중…');
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, Q.pixelRatioMax);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = !!Q.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('stage').appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.08, 400);

  await progress(0.15, '집 짓는 중…');
  const house = createHouse({ scene, Q });
  await progress(0.35, '가구 놓는 중…');
  const furn = createFurniture({ scene, Q, house }) || { colliders: [], update: noop };

  const room = roomById(KID.room);
  const floorY = FLOOR_Y[room.level];
  const gate = { kind: 'box', min: new THREE.Vector3(KID.gate.min[0], floorY + KID.gate.min[1], KID.gate.min[2]), max: new THREE.Vector3(KID.gate.max[0], floorY + KID.gate.max[1], KID.gate.max[2]) };
  const colliders = [...(house.colliders || []), ...(furn.colliders || []), gate];

  await progress(0.5, '불 켜는 중…');
  const cam = createKidCamera({ camera, room, floorY, ...KID.camera });
  const spawn = new THREE.Vector3(KID.spawn[0], floorY, KID.spawn[1]);
  cam.update(0, spawn, true); camera.updateMatrixWorld();
  const lighting = createLighting({ renderer, scene, camera, Q, house });
  if (lighting.envMap) setEnvironment(lighting.envMap);
  const roomEnv = (lighting.probeAt && lighting.probeAt(new THREE.Vector3((room.x0 + room.x1) / 2, floorY + 1.2, (room.z0 + room.z1) / 2))) || lighting.envMap || null;

  await progress(0.6, '포무 부르는 중…');
  const input = createKidInput({ canvas: renderer.domElement, root: document.body, floorY });
  input.setEnabled(false);
  let audio = null;
  try { audio = createAudio(); } catch (e) { console.error('[audio]', e); }
  const A = new Proxy({}, { get: (_, k) => (audio && typeof audio[k] === 'function' ? (...a) => { try { return audio[k](...a); } catch (e) { return undefined; } } : noop) });
  const voice = createVoice({ base: 'assets/voice/' });
  await voice.load();

  const local = createPlayer({ scene, Q, colliders, items: null, camera, input, color: '#ff8fb1', name: '포무', local: true, spawn, useRig: false });
  local.state.radius = local.state.targetRadius = KID.radius;
  local.state.pos.set(spawn.x, floorY + KID.radius + 0.01, spawn.z);
  try { for (const m of local.pomu.meshes || []) if (m.material && m.material.isMeshStandardMaterial) applyProbes(m.material); } catch (e) { /* 없어도 됨 */ }
  local.on('bump', (e) => A.bump(e.strength));
  local.on('land', (e) => A.land(Math.min(1, e.strength / 6)));
  local.on('jump', () => A.jump());

  input.pathFinder = createPathGrid({ world: local.world, room, floorY, radius: KID.radius });      // 누른 곳으로 갈 때 가구를 돌아간다

  await progress(0.7, '글자 놓는 중…');
  const MODE = URLP.get('mode') === 'playground' ? 'playground' : 'lesson';
  // 카메라가 달린 벽에서 1.8 m 안쪽에는 글자를 놓지 않는다 (카메라 바로 밑이라 화면에 잘 안 들어온다)
  const camWallZ = KID.camera.side === 'north' ? room.z0 : room.z1;
  const field = createField({ scene, world: local.world, room, floorY, envMap: roomEnv, Q, seed: +(URLP.get('seed') || ((Math.random() * 1e9) | 0)),
    keep: (x, z) => Math.abs(z - camWallZ) >= 1.8 });
  // 글자 자체를 눌러도 그 글자로 간다 (바닥의 점이 아니라). 가는 길에 다른 글자를 건드리지 않게 돌아간다.
  input.pickPoint = (sx, sy) => { const L = field.pick(sx, sy, camera, renderer.domElement); return L ? L.object.position : null; };
  input.avoid = (goal) => field.letters.filter((L) => L.state === 'idle' && Math.hypot(L.object.position.x - goal.x, L.object.position.z - goal.z) > 0.3)
    .map((L) => ({ x: L.object.position.x, z: L.object.position.z, r: KID.radius + L.radius * 0.85 + 0.08 }));
  const fxGroup = new THREE.Group(); scene.add(fxGroup);
  const fx = createFx({ group: fxGroup, Q, anchors: { gen: [] } });
  const show = [...(URLP.get('show') || '')].filter((c) => isJamo(c) || isSyllable(c));
  const chars = show.length ? show : KID.letters;
  const avoid0 = [{ x: spawn.x, z: spawn.z, r: 1.25 }, { x: cam.pos.x, z: cam.pos.z, r: 1.6 }];      // 포무 곁과 카메라 바로 앞은 비운다

  // 닿은 글자: 소리 + 큰 글자 카드 (소리와 모양을 함께 보여 준다)
  const card = $('card'), cardLetter = $('card-letter'), cardNote = $('card-note');
  let cardT = 0;
  function showCard(L) {
    cardLetter.textContent = L.ch;
    const c = CONSONANTS[L.ch];
    cardNote.textContent = c ? c.name : '';            // 자음은 이름도 작게 (보호자가 읽어 줄 수 있게)
    card.className = L.kind; card.hidden = false;
    void card.offsetWidth; card.classList.add('on');
    cardT = 2.2;
  }
  const touched = [];
  let runner = null, gulp = null, belly = null, hud = null, store = null;
  let clock = 0, started = false, unlocked = false, title = null, home = null;
  const focus = [], edgeList = [], ev = new THREE.Vector3();
  $('hint').hidden = MODE !== 'playground';
  if (MODE === 'playground') {
    // 글자 놀이터: 닿으면 폴짝 뛰고 소리가 난다
    field.set(chars, { avoid: avoid0 });
    field.onTouch((L) => {
      const snd = soundOf(L.ch) || nameOf(L.ch);          // 첫소리 ㅇ 은 소리가 없으니 이름("이응")을 들려준다
      touched.push(L.ch);
      L.touch();
      showCard(L);
      A.pop(1, 1);
      local.pomu.setExpression('happy', 0.9);
      local.pomu.jiggle(0.45);
      if (snd) voice.say([{ id: snd.id, text: snd.text }]);
    });
  } else {
    // 판: 찾기, 합체, 이름 돌려주기
    field.onTouch((L) => touched.push(L.ch));
    hud = createKidHud({ root: $('ui') });
    belly = createBelly({ anchor: local.pomu.absorbAnchor, getRadius: () => local.state.radius });
    store = createProgress({ storage: URLP.get('fresh') === '1' ? null : undefined });
    const free = [];      // 포무가 설 수 있는 칸: 꿀꺽 타임의 사탕이 떨어질 자리
    { const pf = input.pathFinder; for (let j = 0; j < pf.nz; j++) for (let i = 0; i < pf.nx; i++) if (pf.free[j * pf.nx + i]) free.push({ x: room.x0 + (i + 0.5) * (room.x1 - room.x0) / pf.nx, z: room.z0 + (j + 0.5) * (room.z1 - room.z0) / pf.nz }); }
    gulp = createGulpTime({ scene, floorY, Q, randomPoint: () => free[(Math.random() * free.length) | 0] });
    let streak = 0, streakT = 0;
    gulp.onEat((x, y, z, color) => {
      streak = clock - streakT < 0.6 ? streak + 1 : 1; streakT = clock;
      A.pop(0, Math.min(5, 1 + Math.floor(streak / 4)));
      fx.mini(x, y, z, 0.12, { r: 1, g: 0.5, b: 0.65 }, new THREE.Color(color));
      local.pomu.gulp(0.12);
      local.state.targetRadius = Math.min(KID.radius * 1.35, local.state.targetRadius + 0.0009);      // 먹은 만큼 조금 커진다 (다음 판에 원래대로)
    });
    runner = createLessonRunner({
      field, belly, voice, A, hud, local, progress: store, fx, scene, camera, floorY, envMap: roomEnv, gulp,
      planner: createPlanner({ progress: store }), radius0: KID.radius, cameraPos: cam.pos,
      stage: { x: (KID.camera.xMin + KID.camera.xMax) / 2, z: (room.z0 + room.z1) / 2 + (KID.camera.side === 'north' ? 0.8 : -0.8) },      // 화면 가운데쯤: 물건을 놓는 곳
    });
    const planner0 = createPlanner({ progress: store });
    title = createTitle({ root: document.body, levels: LEVELS, progress: store, lessonId: (i) => planner0.lesson(i).id });
    home = createHoldButton({ root: document.body, onHold: () => toTitle() });
    runner.onHome(() => toTitle());
  }

  // 톡 누른 자리 표시
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.24, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
  marker.rotation.x = -Math.PI / 2; marker.visible = false; marker.renderOrder = 3;
  scene.add(marker);

  await progress(0.8, '마무리 중…');
  // 후처리(빛 번짐 등): 구형 아이패드는 끈다 (?post=1 로 켤 수 있다)
  const post = URLP.get('post') === '0' || (OLD_APPLE && URLP.get('post') !== '1') ? null : createPost({ renderer, scene, camera, Q });
  const render = post ? (dt) => post.render(dt) : () => renderer.render(scene, camera);

  // ---------------------------------------------------------------- 한 프레임
  function step(dt) {
    clock += dt;
    input.update(dt, local.state, camera);
    local.update(dt);
    // 카메라는 포무와, 아직 남은 글자·이름을 잃은 물건을 함께 본다
    focus.length = 0;
    for (const L of field.letters) if (L.state === 'idle') focus.push(L.object.position);
    if (runner) for (const o of runner.objects) if (!o.gone) focus.push(o.object.position);      // 이름을 되찾는 장면도 보이게, 사라질 때까지
    cam.update(dt, local.state.pos, false, focus);
    camera.updateMatrixWorld();
    field.update(dt, local.state, camera);
    if (runner) {
      runner.update(dt);
      belly.update(dt, camera);
      gulp.update(dt, local.state);
      hud.speaking(voice.speaking);
      // 화면 밖에 있는 글자는 가장자리의 방울로 (누르면 그 글자로 굴러간다)
      edgeList.length = 0;
      for (let i = 0; i < field.letters.length; i++) {
        const L = field.letters[i];
        if (L.state !== 'idle' || runner.state.phase !== 'problem') continue;
        L.body.getWorldPosition(ev).project(camera);
        const behind = ev.z > 1;
        if (!behind && Math.abs(ev.x) < 0.9 && Math.abs(ev.y) < 0.86) continue;
        let ex = behind ? -ev.x : ev.x, ey = behind ? -ev.y : ev.y;
        const k = Math.max(Math.abs(ex) / 0.86, Math.abs(ey) / 0.8, 1e-6);         // 가장자리로 끌어당긴다
        ex /= k; ey /= k;
        edgeList.push({ key: i, ch: L.ch, x: ex * 0.5 + 0.5, y: -ey * 0.5 + 0.5 });
      }
      hud.setEdges(edgeList, (i) => { const L = field.letters[i]; if (L && L.state === 'idle') input.goTo(L.object.position, local.state); });
      if (started) store.addPlay(dt);
    }
    fx.update(dt);
    if (house.update) house.update(dt, camera);
    if (furn.update) furn.update(dt, camera);
    lighting.update(dt, camera);
    if (local.state.grounded) A.roll(local.state.speed, local.state.radius); else A.roll(0, local.state.radius);
    if (input.target) {
      marker.visible = true; marker.position.set(input.target.x, floorY + 0.02, input.target.z);
      const s = 1 + 0.12 * Math.sin(clock * 7); marker.scale.set(s, s, s);
    } else marker.visible = false;
    if (cardT > 0) { cardT -= dt; if (cardT <= 0) card.classList.remove('on'); }
  }

  step(0);
  try { await renderer.compileAsync(scene, camera); } catch (e) { /* 일부 기기 */ }
  await progress(0.93, '색칠하는 중…');
  try { await withTimeout(materialsReady(), 25000); } catch (e) { /* 계속 */ }
  $('loader').classList.add('hidden');

  // ---------------------------------------------------------------- 크기 변화 + 해상도 자동 조절
  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    cam.resize();
    renderer.setPixelRatio(pixelRatio); renderer.setSize(window.innerWidth, window.innerHeight);
    if (post) post.setSize(window.innerWidth, window.innerHeight, pixelRatio);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));
  resize();
  const adaptive = URLP.get('adapt') !== '0';
  const perf = { acc: 0, n: 0, hold: 4 };
  function adapt(rawDt) {
    if (!adaptive || document.hidden || rawDt > 0.25) return;
    perf.hold -= rawDt;
    if (perf.hold > 0) return;
    perf.acc += rawDt; perf.n++;
    if (perf.acc < 2) return;
    const avg = perf.acc / perf.n; perf.acc = 0; perf.n = 0;
    const max = Math.min(window.devicePixelRatio || 1, Q.pixelRatioMax), min = Math.min(max, Q.minPixelRatio || 0.6);
    let pr = pixelRatio;
    if (avg > 1 / 45) pr = Math.max(min, pixelRatio - 0.1);
    else if (avg < 1 / 57 && pixelRatio < max) pr = Math.min(max, pixelRatio + 0.05);
    if (Math.abs(pr - pixelRatio) > 0.001) { pixelRatio = pr; resize(); perf.hold = 1.5; }
  }

  // ---------------------------------------------------------------- 시작: 첫 터치가 소리를 켠다 (아이패드는 그 뒤에만 소리가 난다)
  function unlockOnce() {
    if (unlocked) return;
    unlocked = true;
    A.unlock(); voice.unlock();
    const clips = Object.keys((voice.manifest && voice.manifest.clips) || {});
    // 처음에는 공통 음성(또박이의 말, 포무, 자모)만. 낱말과 음절 음성은 판을 시작할 때 그 판에 필요한 것만 받는다
    // (533개를 한꺼번에 풀면 메모리 40MB 쯤: 아이패드 에어 2 같은 기기에서 버벅인다).
    voice.preload(runner ? clips.filter((id) => /^(say|pomu|jamo)\//.test(id)) : chars.map((c) => (soundOf(c) || nameOf(c) || {}).id).filter(Boolean));
  }
  const urlLesson = () => { const f = URLP.get('lesson'); return f != null && Number.isFinite(+f) ? Math.max(0, +f) : null; };
  /** 판: index 번째 판부터 시작한다 (타이틀에서 고른 수준) */
  function begin(index) {
    unlockOnce();
    started = true;
    title.hide(); home.show(true);
    input.setEnabled(true);
    A.start();
    runner.start(index);
  }
  /** 판을 그만두고 타이틀로 */
  function toTitle() {
    runner.abort();
    input.setEnabled(false);
    home.show(false);
    store.flush();
    title.show(store.lessonIndex);
    if (unlocked) voice.say([0.3, { id: 'say/title', text: SAY.title }]);
  }
  /** 확인 도구와 놀이터의 시작 단추가 부른다 */
  function start() {
    if (runner) { const u = urlLesson(); begin(u != null ? u : store.lessonIndex); return; }
    if (started) return;
    started = true;
    $('start').hidden = true;
    unlockOnce();
    input.setEnabled(true);
    A.start();
    voice.say([0.5, { id: 'say/hello', text: SAY.hello }, 0.25, { id: 'say/touch', text: SAY.touch }]);
  }
  window.addEventListener('pagehide', () => { if (store) store.flush(); });
  if (runner) {
    title.onPick((i) => begin(i));
    title.onPlayground(() => { location.search = '?mode=playground'; });
    const u = urlLesson();
    title.show(u != null ? u : store.lessonIndex);
  } else {
    $('start').hidden = false;
    $('start').addEventListener('click', start);
    // 놀이터에서 타이틀로: 꾹 누르는 집 단추
    createHoldButton({ root: document.body, onHold: () => { location.search = ''; } }).show(true);
  }

  let last = performance.now(), idle = false;
  function frame() {
    requestAnimationFrame(frame);
    const now = performance.now();
    const raw = Math.max(0, (now - last) / 1000); last = now;
    if (idle) return;                       // 확인 도구가 직접 step 을 부를 때
    step(Math.min(0.05, raw));
    render(Math.min(0.05, raw));
    adapt(raw);
  }
  requestAnimationFrame(frame);

  // ---------------------------------------------------------------- 확인용 손잡이
  window.__hv = {
    renderer, scene, camera, cam, house, furn, lighting, post, audio, voice, input, local, field, room, floorY, Q, KID, touched,
    mode: MODE, runner, belly, gulp, hud, progress: store, fx,
    get idle() { return idle; }, set idle(v) { idle = !!v; },
    start, begin, toTitle, title,
    /** 그리지 않고 시간만 흘린다 (화면이 가려져 있어도 된다) */
    simulate(sec, onStep) { const h = 1 / 60; for (let t = 0; t < sec; t += h) { step(h); if (onStep) onStep(t); } },
    render() { render(1 / 60); },
    /**
     * 확인용 자동 조종: 정답 글자를 찾아가 삼키고, 꿀꺽 타임에는 돌아다니고, 별이 나오면 다음 판으로 넘어간다.
     *   autoplay(초, { wrongFirst: 문제마다 먼저 틀릴 횟수, stopAtResult: 별이 나오면 멈춤 }) -> 지나온 일의 기록
     */
    autoplay(sec, { wrongFirst = 0, stopAtResult = false } = {}) {
      const h = 1 / 60, log = [];
      let tick = 0, seenProblem = -1, wrongLeft = 0, lastPhase = null, moved = false;
      const key = () => `${runner.state.index}:${runner.state.problem}`;
      for (let t = 0; t < sec; t += h) {
        const st = runner.state;
        if (st.phase !== lastPhase) { lastPhase = st.phase; log.push(`${t.toFixed(1)}s ${st.lessonId || ''} #${st.problem} ${st.phase}${st.phase === 'result' ? ` ★${st.stars} 사탕 ${gulp.eaten}` : ''}`); }
        if (st.phase !== 'result') moved = true;
        if (st.phase === 'result') { if (stopAtResult && moved) return log; runner.choose('next'); }      // 별 화면에서 시작했으면 다음 판으로 넘어간 뒤부터 센다
        if (st.phase === 'problem' && key() !== seenProblem) { seenProblem = key(); wrongLeft = wrongFirst; }
        if (!input.target && tick++ % 8 === 0) {
          if (st.phase === 'problem') {
            const ok = runner.wanted();
            const bad = field.letters.filter((L) => L.state === 'idle' && L.armed && !ok.includes(L));
            if (wrongLeft > 0 && bad.length && st.misses < wrongFirst) input.goTo(bad[0].object.position, local.state);
            else if (ok.length) input.goTo(ok[0].object.position, local.state);
          } else if (st.phase === 'reward') {
            input.goTo({ x: room.x0 + 1 + Math.random() * (room.x1 - room.x0 - 2), z: room.z0 + 1 + Math.random() * (room.z1 - room.z0 - 2) }, local.state);
          }
        }
        step(h);
      }
      return log;
    },
    /** 한 프레임의 그리기 부담 */
    measure() { renderer.info.autoReset = false; renderer.info.reset(); render(1 / 60); const r = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; renderer.info.autoReset = true; return r; },
  };
  console.info(`[boot] ${qualityName} · ${MODE} · 음성 ${Object.keys((voice.manifest && voice.manifest.clips) || {}).length}개`);
}

boot().catch((e) => { console.error(e); fatal(String(e && (e.stack || e))); });
