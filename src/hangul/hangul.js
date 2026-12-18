// 뿅! 한글빌라 — 글자 계산.  [hangul]
// 한글 음절은 유니코드에서 계산으로 만들어진다: 0xAC00 + (초성 × 21 + 중성) × 28 + 종성.
// three.js 에 기대지 않는 순수 모듈이라 node 에서도 그대로 쓴다 (tools/hangul-test.mjs, voice/export_jobs.mjs).

export const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
export const JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
export const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

const BASE = 0xAC00, LAST = 0xD7A3;

export const isSyllable = (ch) => { const c = ch ? ch.codePointAt(0) : 0; return c >= BASE && c <= LAST; };
export const isConsonant = (j) => CHO.includes(j);
export const isVowel = (j) => JUNG.includes(j);
export const isJamo = (j) => isConsonant(j) || isVowel(j);

/** compose('ㄱ', 'ㅏ') -> '가', compose('ㄱ', 'ㅏ', 'ㅇ') -> '강'. 만들 수 없는 조합이면 null. */
export function compose(cho, jung, jong = '') {
  const a = CHO.indexOf(cho), b = JUNG.indexOf(jung), c = JONG.indexOf(jong);
  if (a < 0 || b < 0 || c < 0) return null;
  return String.fromCodePoint(BASE + (a * 21 + b) * 28 + c);
}

/** decompose('강') -> { cho: 'ㄱ', jung: 'ㅏ', jong: 'ㅇ' }. 음절이 아니면 null. */
export function decompose(ch) {
  if (!isSyllable(ch)) return null;
  const n = ch.codePointAt(0) - BASE;
  return { cho: CHO[Math.floor(n / 588)], jung: JUNG[Math.floor(n / 28) % 21], jong: JONG[n % 28] };
}

/** 글자가 놓이는 모양을 정하는 모음의 방향: 'v' 세로(ㅏ ㅓ ㅣ …) | 'h' 가로(ㅗ ㅜ ㅡ …) | 'm' 둘이 합쳐진 것(ㅘ ㅝ ㅢ …) */
const SHAPE = { v: 'ㅏㅐㅑㅒㅓㅔㅕㅖㅣ', h: 'ㅗㅛㅜㅠㅡ', m: 'ㅘㅙㅚㅝㅞㅟㅢ' };
export function vowelShape(jung) { for (const k in SHAPE) if (SHAPE[k].includes(jung)) return k; return null; }

/** 받침이 있고 없음에 따라 조사를 고른다: josa('나비', '을', '를') -> '를'. '으로'/'로' 는 ㄹ 받침도 '로'. */
export function josa(word, withJong, without) {
  const d = decompose(word[word.length - 1]);
  if (!d) return without;
  if (withJong === '으로') return d.jong === '' || d.jong === 'ㄹ' ? '로' : '으로';
  return d.jong === '' ? without : withJong;
}

// ---------------------------------------------------------------- 뱃속에서 합쳐지는 규칙
/** 같은 자음 두 번 -> 쌍자음 */
export const DOUBLE = { 'ㄱ': 'ㄲ', 'ㄷ': 'ㄸ', 'ㅂ': 'ㅃ', 'ㅅ': 'ㅆ', 'ㅈ': 'ㅉ' };
/** 모음 두 개 -> 합친 모음 (먼저 삼킨 것 + 나중에 삼킨 것) */
export const VOWEL_MERGE = {
  'ㅗㅏ': 'ㅘ', 'ㅗㅐ': 'ㅙ', 'ㅗㅣ': 'ㅚ', 'ㅜㅓ': 'ㅝ', 'ㅜㅔ': 'ㅞ', 'ㅜㅣ': 'ㅟ', 'ㅡㅣ': 'ㅢ',
  'ㅏㅣ': 'ㅐ', 'ㅓㅣ': 'ㅔ', 'ㅑㅣ': 'ㅒ', 'ㅕㅣ': 'ㅖ',
};
/** 획 하나 더하기 -> 거센소리 */
export const ADD_STROKE = { 'ㄱ': 'ㅋ', 'ㄷ': 'ㅌ', 'ㅂ': 'ㅍ', 'ㅈ': 'ㅊ' };

// ---------------------------------------------------------------- 자모 표: 이름, 소리, 음성 id
// id      음성 파일 이름에 쓰는 로마자 (assets/voice/jamo/c/g.mp3 …)
// name    정식 이름
// sound   첫소리 자리의 소릿값 (ㅡ 를 붙여 읽음). ㅇ 은 첫소리 자리에서 소리가 없다.
// final   받침 자리의 소릿값 (대표 받침 7개만)
export const CONSONANTS = {
  'ㄱ': { id: 'g', name: '기역', sound: '그', final: '윽' },
  'ㄴ': { id: 'n', name: '니은', sound: '느', final: '은' },
  'ㄷ': { id: 'd', name: '디귿', sound: '드', final: '읃' },
  'ㄹ': { id: 'r', name: '리을', sound: '르', final: '을' },
  'ㅁ': { id: 'm', name: '미음', sound: '므', final: '음' },
  'ㅂ': { id: 'b', name: '비읍', sound: '브', final: '읍' },
  'ㅅ': { id: 's', name: '시옷', sound: '스' },
  'ㅇ': { id: 'ng', name: '이응', sound: '', final: '응' },
  'ㅈ': { id: 'j', name: '지읒', sound: '즈' },
  'ㅊ': { id: 'ch', name: '치읓', sound: '츠' },
  'ㅋ': { id: 'k', name: '키읔', sound: '크' },
  'ㅌ': { id: 't', name: '티읕', sound: '트' },
  'ㅍ': { id: 'p', name: '피읖', sound: '프' },
  'ㅎ': { id: 'h', name: '히읗', sound: '흐' },
  'ㄲ': { id: 'gg', name: '쌍기역', sound: '끄' },
  'ㄸ': { id: 'dd', name: '쌍디귿', sound: '뜨' },
  'ㅃ': { id: 'bb', name: '쌍비읍', sound: '쁘' },
  'ㅆ': { id: 'ss', name: '쌍시옷', sound: '쓰' },
  'ㅉ': { id: 'jj', name: '쌍지읒', sound: '쯔' },
};
// 모음은 이름이 곧 소리다 (ㅏ -> "아").
export const VOWELS = {
  'ㅏ': { id: 'a' }, 'ㅑ': { id: 'ya' }, 'ㅓ': { id: 'eo' }, 'ㅕ': { id: 'yeo' }, 'ㅗ': { id: 'o' }, 'ㅛ': { id: 'yo' },
  'ㅜ': { id: 'u' }, 'ㅠ': { id: 'yu' }, 'ㅡ': { id: 'eu' }, 'ㅣ': { id: 'i' },
  'ㅐ': { id: 'ae' }, 'ㅒ': { id: 'yae' }, 'ㅔ': { id: 'e' }, 'ㅖ': { id: 'ye' }, 'ㅘ': { id: 'wa' }, 'ㅙ': { id: 'wae' },
  'ㅚ': { id: 'oe' }, 'ㅝ': { id: 'wo' }, 'ㅞ': { id: 'we' }, 'ㅟ': { id: 'wi' }, 'ㅢ': { id: 'ui' },
};
for (const j in VOWELS) { VOWELS[j].name = VOWELS[j].sound = compose('ㅇ', j); }

/** 글자(자모 또는 음절)를 닿았을 때 들려줄 소리: { id: 음성 id, text: 읽는 글 }. 소리가 없으면(첫소리 ㅇ) null. */
export function soundOf(ch) {
  if (VOWELS[ch]) return { id: `jamo/v/${VOWELS[ch].id}`, text: VOWELS[ch].sound };
  if (CONSONANTS[ch]) return CONSONANTS[ch].sound ? { id: `jamo/c/${CONSONANTS[ch].id}`, text: CONSONANTS[ch].sound } : null;
  if (isSyllable(ch)) return { id: `syl/${ch.codePointAt(0).toString(16).toUpperCase()}`, text: ch };
  return null;
}
/** 자음 이름: { id, text } */
export function nameOf(ch) {
  if (CONSONANTS[ch]) return { id: `jamo/n/${CONSONANTS[ch].id}`, text: CONSONANTS[ch].name };
  if (VOWELS[ch]) return soundOf(ch);
  return null;
}

// ---------------------------------------------------------------- 낱말 고르기를 돕는 판정 (docs/02-curriculum.md 3절)
const BASIC_V = 'ㅏㅑㅓㅕㅗㅛㅜㅠㅡㅣ';
const BASIC_C = 'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ';
/** 받침의 대표 소리 (ㄱ ㄴ ㄷ ㄹ ㅁ ㅂ ㅇ) */
const REP = { 'ㄱ': 'ㄱ', 'ㄲ': 'ㄱ', 'ㅋ': 'ㄱ', 'ㄳ': 'ㄱ', 'ㄺ': 'ㄱ', 'ㄴ': 'ㄴ', 'ㄵ': 'ㄴ', 'ㄶ': 'ㄴ', 'ㄷ': 'ㄷ', 'ㅅ': 'ㄷ', 'ㅆ': 'ㄷ', 'ㅈ': 'ㄷ', 'ㅊ': 'ㄷ', 'ㅌ': 'ㄷ', 'ㅎ': 'ㄷ',
  'ㄹ': 'ㄹ', 'ㄼ': 'ㄹ', 'ㄽ': 'ㄹ', 'ㄾ': 'ㄹ', 'ㅀ': 'ㄹ', 'ㄻ': 'ㅁ', 'ㅁ': 'ㅁ', 'ㅂ': 'ㅂ', 'ㅍ': 'ㅂ', 'ㅄ': 'ㅂ', 'ㄿ': 'ㅂ', 'ㅇ': 'ㅇ' };

/**
 * 낱말의 단계: 1 받침 없음 (기본 모음과 기본 자음만) · 2 받침 있음 (받침 하나, 기본 모음) · 3 그 밖 (ㅐ ㅔ ㅘ 같은 모음, 쌍자음, 겹받침)
 */
export function wordLevel(text) {
  let level = 1;
  for (const ch of text) {
    const d = decompose(ch);
    if (!d) continue;
    if (!BASIC_V.includes(d.jung) || !BASIC_C.includes(d.cho)) return 3;
    if (d.jong) { if (!BASIC_C.includes(d.jong)) return 3; level = 2; }
  }
  return level;
}

/**
 * 읽을 때 소리가 바뀌는 곳 (규칙으로 알 수 있는 것만): [{ at, rule, hint }]. 비어 있으면 적힌 대로 읽힌다.
 * 연음(거북이 → 거부기), 된소리(책상 → 책쌍), 비음화(국물 → 궁물), 유음화(신라 → 실라), ㄹ의 비음화(공룡 → 공뇽),
 * 거센소리(좋다 → 조타), ㄴ+ㅎ(인형 → 이녕).
 * 사이시옷처럼 규칙으로 알 수 없는 된소리(물고기 → 물꼬기, 눈사람 → 눈싸람)는 잡지 못한다: 낱말표를 사람이 본다.
 */
export function soundChanges(text) {
  const syl = [...text].map((ch) => decompose(ch)).filter(Boolean);
  const out = [];
  for (let i = 0; i + 1 < syl.length; i++) {
    const j = syl[i].jong, c = syl[i + 1].cho, r = REP[j] || '';
    const at = `${text[i]}${text[i + 1]}`;
    if (!j) continue;
    if (c === 'ㅇ' && j !== 'ㅇ') out.push({ at, rule: '연음', hint: '받침이 다음 글자로 넘어가 읽힌다' });
    else if ('ㄱㄷㅂ'.includes(r) && 'ㄱㄷㅂㅅㅈ'.includes(c)) out.push({ at, rule: '된소리', hint: `${c} 가 된소리로 읽힌다` });
    else if ('ㄱㄷㅂ'.includes(r) && 'ㄴㅁ'.includes(c)) out.push({ at, rule: '비음화', hint: '받침이 ㅇ·ㄴ·ㅁ 으로 읽힌다' });
    else if ((j === 'ㄴ' && c === 'ㄹ') || (r === 'ㄹ' && c === 'ㄴ')) out.push({ at, rule: '유음화', hint: 'ㄴ 이 ㄹ 로 읽힌다' });
    else if ('ㅁㅇ'.includes(r) && c === 'ㄹ') out.push({ at, rule: 'ㄹ의 비음화', hint: 'ㄹ 이 ㄴ 으로 읽힌다' });
    else if ((j === 'ㅎ' || j === 'ㄶ' || j === 'ㅀ') && 'ㄱㄷㅈㅅ'.includes(c)) out.push({ at, rule: '거센소리', hint: 'ㅎ 과 만나 거센소리가 된다' });
    else if ('ㄱㄷㅂ'.includes(r) && c === 'ㅎ') out.push({ at, rule: '거센소리', hint: 'ㅎ 과 만나 거센소리가 된다' });
    else if ('ㄴㅁㄹㅇ'.includes(r) && c === 'ㅎ') out.push({ at, rule: 'ㅎ 약화', hint: 'ㅎ 이 약해져 거의 들리지 않는다' });
  }
  return out;
}
