// 뿅! 한글빌라 — 다음 판을 고른다.  [lesson]
// 처음 다섯 판은 손으로 짠 것(data/content.js LESSONS)을 차례로, 그 뒤는 진도(상자)를 보고 덜 익은 것 위주로 만든다.
//   createPlanner({ progress, rnd }) -> { lesson(index) -> { id, problems } , count }
import { LESSONS, PLAYGROUND, WORDS } from '../data/content.js';
import { compose, decompose } from '../hangul/hangul.js';

// 헷갈리는 짝: 익숙해진 뒤에는 일부러 함께 낸다
const PAIR = { 'ㅏ': 'ㅓ', 'ㅓ': 'ㅏ', 'ㅗ': 'ㅜ', 'ㅜ': 'ㅗ', 'ㅡ': 'ㅣ', 'ㅣ': 'ㅡ', 'ㄱ': 'ㄴ', 'ㄴ': 'ㄱ', 'ㄷ': 'ㄹ', 'ㄹ': 'ㄷ', 'ㅁ': 'ㄴ' };

export function createPlanner({ progress, rnd = Math.random } = {}) {
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const others = (pool, not, n) => { const out = []; const p = pool.filter((x) => !not.includes(x)); while (out.length < n && p.length) out.push(p.splice(Math.floor(rnd() * p.length), 1)[0]); return out; };

  function review(index) {
    const V = PLAYGROUND.vowels, C = PLAYGROUND.consonants, jamo = [...V, ...C];
    const problems = [];
    // 찾기 2: 가장 덜 익은 자모. 익은 글자(상자 3 이상)는 헷갈리는 짝과 함께.
    for (const t of progress.weakest(jamo, 2)) {
      const same = V.includes(t) ? V : C, box = progress.card(t).box;
      const o = box >= 3 && PAIR[t] ? [PAIR[t], ...others(same, [t, PAIR[t]], 1)] : others(same, [t, PAIR[t]], 2);
      problems.push({ type: 'find', target: t, others: o, cue: box === 0 ? 'show' : 'listen' });
    }
    // 합체 2: 덜 익은 음절
    const syls = C.flatMap((c) => V.map((v) => compose(c, v)));
    for (const s of progress.weakest(syls.sort(() => rnd() - 0.5), 2)) {
      const d = decompose(s), box = progress.card(s).box;
      problems.push({ type: 'blend', target: s, others: [pick(C.filter((c) => c !== d.cho)), pick(V.filter((v) => v !== d.jung))], cue: box < 2 ? 'show' : 'listen' });
    }
    // 이름 1~2: 덜 익은 낱말
    const ids = Object.keys(WORDS).sort(() => rnd() - 0.5);
    for (const key of progress.weakest(ids.map((id) => `word:${id}`), 1 + (index % 2))) {
      const id = key.slice(5);
      const text = [...WORDS[id].text], box = progress.card(`word:${id}`).box;
      const pool = [...new Set(Object.values(WORDS).flatMap((w) => [...w.text]))];
      problems.push({ type: 'name', word: id, others: others(pool, text, text.length >= 3 ? 1 : 2), cue: box < 2 ? 'show' : 'listen' });
    }
    return { id: `r${index}`, problems };
  }

  return {
    count: LESSONS.length,
    lesson(index) { return index < LESSONS.length ? LESSONS[index] : review(index); },
  };
}
