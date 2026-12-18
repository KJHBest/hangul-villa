// 뿅! 한글빌라 — 다음 판을 고른다.  [lesson]
// 판 번호에 따라:
//   0 … 4            손으로 짠 판 (data/content.js LESSONS)
//   5 … 5+낱말판-1   낱말 판: 쉬운 낱말부터 새 낱말 3개 + 이미 배운 낱말 중 가장 덜 익은 것 1개 (이름 돌려주기)
//   그 뒤            골고루: 진도(상자)를 보고 덜 익은 자모·음절·낱말 위주로
//   createPlanner({ progress, rnd }) -> { lesson(index) -> { id, problems } , count }
import { LESSONS, PLAYGROUND, WORDS, TEACH_WORDS, NEW_WORDS, WORD_LESSONS, FIRST_WORD_LESSON, FIRST_REVIEW } from '../data/content.js';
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

  // 낱말의 음절 모두 (방해 글자를 고르는 곳)
  const SYL = [...new Set(Object.values(WORDS).flatMap((w) => [...w.text]))];
  /** 헷갈리는 방해 음절: 정답 음절과 자음이나 모음이 같은 것 (나비 -> 너, 바 …). 없으면 아무 음절. */
  function distract(id, n) {
    const text = [...WORDS[id].text], parts = text.map(decompose);
    const near = SYL.filter((s) => !text.includes(s) && parts.some((p) => { const d = decompose(s); return d.cho === p.cho || d.jung === p.jung; }));
    const out = others(near, [], n);
    return out.length >= n ? out : [...out, ...others(SYL, [...text, ...out], n - out.length)];
  }
  const nameProblem = (id, cue) => ({ type: 'name', word: id, others: distract(id, [...WORDS[id].text].length >= 3 ? 1 : 2), cue });
  const cueFor = (id) => (progress.card(`word:${id}`).box < 2 ? 'show' : 'listen');

  function wordLesson(k) {
    const fresh = TEACH_WORDS.slice(k * NEW_WORDS, (k + 1) * NEW_WORDS);
    const seen = [...LESSONS.flatMap((l) => l.problems.filter((p) => p.type === 'name').map((p) => p.word)), ...TEACH_WORDS.slice(0, k * NEW_WORDS)];
    // 덜 익은 정도가 같으면 무작위로 (먼저 섞고, 상자 순으로 안정 정렬)
    const pool = seen.map((id) => `word:${id}`).sort(() => rnd() - 0.5);
    const again = pool.length ? progress.weakest(pool, 1).map((key) => key.slice(5)) : [];
    return { id: `n${k + 1}`, problems: [...fresh.map((id) => nameProblem(id, cueFor(id))), ...again.map((id) => nameProblem(id, 'listen'))] };
  }

  return {
    count: FIRST_REVIEW,
    lesson(index) {
      if (index < LESSONS.length) return LESSONS[index];
      if (index < FIRST_WORD_LESSON + WORD_LESSONS) return wordLesson(index - FIRST_WORD_LESSON);
      return review(index);
    },
  };
}
