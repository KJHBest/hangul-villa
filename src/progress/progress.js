// 뿅! 한글빌라 — 진도 저장 (이 기기 안에만).  [progress]
// 자모, 음절, 낱말 하나하나가 "카드"이고 다섯 상자로 관리한다 (docs/02-curriculum.md 7절).
//   상자 0 처음 봄 · 1 방금 틀림 · 2 한 번 맞힘 · 3 익어 가는 중 · 4 거의 익음 · 5 익음
//   첫 시도에 맞히면 한 상자 위로, 틀리면 상자 1로, 힌트를 받고 맞히면 제자리.
//
//   createProgress({ storage, key }) ->
//     { data, card(id), mark(id, 'first' | 'late' | 'hinted'), confuse(target, picked), weakest(ids, n),
//       lessonIndex, setStars(lessonId, n), addPlay(seconds), reset() }
// three.js 에 기대지 않는다.

const VERSION = 1;
const blank = () => ({ v: VERSION, cards: {}, confusions: {}, lessonIndex: 0, stars: {}, lessonsDone: 0, playSeconds: 0 });

export function createProgress({ storage = (typeof localStorage !== 'undefined' ? localStorage : null), key = 'hv-progress' } = {}) {
  let data = blank();
  try {
    const raw = storage && storage.getItem(key);
    const d = raw ? JSON.parse(raw) : null;
    if (d && d.v === VERSION && d.cards) data = { ...blank(), ...d };
  } catch (e) { /* 못 읽으면 처음부터 */ }
  let dirty = false;
  function save() { dirty = false; try { if (storage) storage.setItem(key, JSON.stringify(data)); } catch (e) { /* 저장 못 해도 놀이는 계속 */ } }
  const today = () => Math.floor(Date.now() / 86400000);

  function card(id) { return data.cards[id] || { box: 0, seen: 0, right: 0, wrong: 0, day: 0 }; }

  /** 문제 하나의 결과를 카드에 적는다 */
  function mark(id, result) {
    const c = data.cards[id] = { ...card(id) };
    c.seen++; c.day = today();
    if (result === 'first') { c.right++; c.box = Math.min(5, Math.max(2, c.box + 1)); }
    else if (result === 'late') { c.wrong++; c.box = 1; }
    else if (c.box === 0) c.box = 1;      // 'hinted': 제자리 (처음 본 카드는 상자 1로)
    save();
    return c;
  }
  /** target 을 찾아야 하는데 picked 를 골랐다 (그 아이만의 헷갈리는 짝) */
  function confuse(target, picked) { const k = `${target}>${picked}`; data.confusions[k] = (data.confusions[k] || 0) + 1; dirty = true; }
  /** ids 가운데 가장 덜 익은 n 개 (낮은 상자 먼저, 같으면 덜 본 것 먼저) */
  function weakest(ids, n) {
    return [...ids].sort((a, b) => card(a).box - card(b).box || card(a).seen - card(b).seen).slice(0, n);
  }

  return {
    get data() { return data; },
    card, mark, confuse, weakest, save,
    get lessonIndex() { return data.lessonIndex; },
    set lessonIndex(i) { data.lessonIndex = i; save(); },
    setStars(lessonId, n) { data.stars[lessonId] = Math.max(data.stars[lessonId] || 0, n); data.lessonsDone++; save(); },
    addPlay(seconds) { data.playSeconds += seconds; dirty = true; },
    flush() { if (dirty) save(); },
    reset() { data = blank(); save(); },
  };
}
