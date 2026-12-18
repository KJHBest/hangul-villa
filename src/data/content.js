// 뿅! 한글빌라 — 내용 데이터: 글자, 낱말, 판, 또박이의 말.  [data]
// 게임(main.js, lesson/)과 음성 도구(voice/export_jobs.mjs)가 함께 읽는다. 여기를 고치면 음성 대사표도 따라 바뀐다.
// three.js 에 기대지 않는 순수 데이터.

/** 지금까지 만든 범위의 글자: 학습 단계 1(모음 6) + 단계 2(자음 5). 음절 음성은 (자음 + ㅇ) x 모음 전부를 만든다. */
export const PLAYGROUND = {
  vowels: ['ㅏ', 'ㅓ', 'ㅗ', 'ㅜ', 'ㅡ', 'ㅣ'],
  consonants: ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ'],
};

/**
 * 또박이의 말 (id -> 글). 음성 id 는 say/<id>. 말씨는 높임말(해요체)이다 (2026-12-18 결정: 아빠 목소리, 높임말).
 * 배울 소리는 문장에 끼우지 않는다: "잘 듣고 찾아보세요!" + (쉼) + "가" 처럼 게임이 이어서 들려준다 (docs/03-voice.md 6절).
 */
export const SAY = {
  hello: '안녕하세요! 저는 또박이예요.',
  touch: '글자를 만져 보세요!',
  letsgo: '포무랑 글자를 꿀꺽해 봐요!',
  meet: '새 글자 친구예요.',
  findsame: '똑같은 글자를 찾아보세요!',
  listen: '잘 듣고 찾아보세요!',
  make: '글자를 만들어 봐요.',
  what: '이건 뭘까요?',
  oops: '어? 이 소리는',
  need: '우리가 찾는 소리는',
  look: '통통 뛰는 글자를 보세요!',
  gulp: '꿀꺽 타임! 사탕을 모두 먹어 봐요!',
  done3: '별 세 개! 정말 최고예요!',
  done2: '별 두 개! 참 잘했어요!',
  done1: '끝까지 해냈어요! 잘했어요!',
  praise1: '잘했어요!',
  praise2: '맞았어요!',
  praise3: '우와, 멋져요!',
  praise4: '잘 들었어요!',
  praise5: '바로 그거예요!',
  praise6: '끝까지 찾았네요!',
  title: '어떤 놀이를 할까요?',
};
export const PRAISE = ['praise1', 'praise2', 'praise3', 'praise4', 'praise5'];
export const PRAISE_AFTER_MISS = 'praise6';      // 틀렸다가 맞혔을 때: 끝까지 해낸 것을 칭찬한다

/** 포무의 소리 (id -> 글). 음성 id 는 pomu/<id>. 짧은 감탄뿐이고, 배울 소리는 맡지 않는다. */
export const POMU = {
  nyam: '냠!',
  twe: '퉤!',
  wow: '우와!',
  yum: '맛있다!',
};

/**
 * 낱말. 지금 범위의 자모(ㄱ ㄴ ㄷ ㄹ ㅁ ㅇ + ㅏ ㅓ ㅗ ㅜ ㅡ ㅣ)만으로 적히고, 읽을 때 소리가 바뀌지 않는 것만.
 * model = words/models.js 의 모델 이름.  after = 완성했을 때 또박이의 한마디 (음성 id: word/<id>/after).
 */
export const WORDS = {
  namu: { text: '나무', model: 'tree', after: '나무가 쑥쑥 자라요.' },
  ori: { text: '오리', model: 'duck', after: '오리가 꽥꽥 울어요.' },
  mu: { text: '무', model: 'radish', after: '무가 아삭아삭해요.' },
  oi: { text: '오이', model: 'cucumber', after: '오이는 길쭉해요.' },
  goguma: { text: '고구마', model: 'sweetPotato', after: '고구마가 달콤해요.' },
  geomi: { text: '거미', model: 'spider', after: '거미가 줄을 타요.' },
  gogi: { text: '고기', model: 'meat', after: '고기가 지글지글 익어요.' },
  gudu: { text: '구두', model: 'shoe', after: '구두가 반짝반짝해요.' },
};

/**
 * 판 (한 판 = 문제 여러 개 + 꿀꺽 타임). 처음 다섯 판은 손으로 짰고, 그 뒤는 lesson/planner.js 가 진도를 보고 만든다.
 *   find   듣고(또는 보고) 글자 하나 찾기.   target, others(방해 글자), cue: 'show'(모양을 보여 줌) | 'listen'(소리만)
 *   blend  자음과 모음을 삼켜 글자 만들기.   target(음절), others(방해 자모), cue
 *   name   음절을 차례로 삼켜 물건의 이름 돌려주기.   word(WORDS 의 id), others(방해 음절), cue
 * 처음 만나는 글자는 헷갈리는 짝(ㅏ/ㅓ, ㅗ/ㅜ, ㄱ/ㄴ)과 함께 내지 않고, 뒤쪽 문제에서 짝으로 낸다.
 */
export const LESSONS = [
  { id: 'v1', problems: [
    { type: 'find', target: 'ㅏ', others: ['ㅗ'], cue: 'show' },
    { type: 'find', target: 'ㅗ', others: ['ㅏ'], cue: 'show' },
    { type: 'find', target: 'ㅣ', others: ['ㅗ'], cue: 'show' },
    { type: 'find', target: 'ㅏ', others: ['ㅗ', 'ㅣ'], cue: 'listen' },
    { type: 'find', target: 'ㅗ', others: ['ㅣ', 'ㅏ'], cue: 'listen' },
  ] },
  { id: 'v2', problems: [
    { type: 'find', target: 'ㅓ', others: ['ㅗ'], cue: 'show' },
    { type: 'find', target: 'ㅜ', others: ['ㅣ'], cue: 'show' },
    { type: 'find', target: 'ㅡ', others: ['ㅏ'], cue: 'show' },
    { type: 'find', target: 'ㅓ', others: ['ㅏ', 'ㅡ'], cue: 'listen' },      // 헷갈리는 짝 ㅏ/ㅓ
    { type: 'find', target: 'ㅜ', others: ['ㅗ', 'ㅣ'], cue: 'listen' },      // 헷갈리는 짝 ㅗ/ㅜ
  ] },
  { id: 'c1', problems: [
    { type: 'find', target: 'ㄱ', others: ['ㅁ'], cue: 'show' },
    { type: 'find', target: 'ㄴ', others: ['ㄹ'], cue: 'show' },
    { type: 'find', target: 'ㅁ', others: ['ㄱ'], cue: 'show' },
    { type: 'find', target: 'ㄷ', others: ['ㅁ', 'ㄱ'], cue: 'show' },
    { type: 'find', target: 'ㄹ', others: ['ㄴ', 'ㅁ'], cue: 'show' },
    { type: 'find', target: 'ㄱ', others: ['ㄴ', 'ㄷ'], cue: 'listen' },      // 헷갈리는 짝 ㄱ/ㄴ
  ] },
  { id: 'b1', problems: [
    { type: 'blend', target: '가', others: ['ㅁ'], cue: 'show' },
    { type: 'blend', target: '나', others: ['ㄱ', 'ㅗ'], cue: 'show' },
    { type: 'blend', target: '무', others: ['ㄴ', 'ㅏ'], cue: 'show' },
    { type: 'blend', target: '고', others: ['ㄷ', 'ㅣ'], cue: 'listen' },
  ] },
  { id: 'w1', problems: [
    { type: 'name', word: 'mu', others: ['나'], cue: 'show' },
    { type: 'name', word: 'namu', others: ['고'], cue: 'show' },
    { type: 'name', word: 'ori', others: ['나', '무'], cue: 'show' },
    { type: 'name', word: 'goguma', others: ['리'], cue: 'listen' },
  ] },
];

/**
 * 타이틀 메뉴의 수준 (ui/title.js). lessons = 이 수준이 시작하는 판의 번호 (LESSONS 의 차례, 0부터).
 * 한 수준을 끝내면 다음 판으로 이어진다 (모음 → 자음 → 만들기 → 이름 → 골고루). 골고루는 진도를 보고 만든 복습 판이다.
 * show = 카드에 크게 그리는 글자 (글을 못 읽어도 알아보게), note = 보호자가 읽는 설명.
 */
export const LEVELS = [
  { id: 'vowel', name: '모음 친구', show: ['ㅏ', 'ㅗ'], note: 'ㅏ ㅓ ㅗ ㅜ ㅡ ㅣ', lessons: [0, 1], tint: '#ffe3ec' },
  { id: 'cons', name: '자음 친구', show: ['ㄱ', 'ㄴ'], note: 'ㄱ ㄴ ㄷ ㄹ ㅁ', lessons: [2], tint: '#e1eeff' },
  { id: 'blend', name: '글자 만들기', show: ['가'], note: 'ㄱ + ㅏ → 가', lessons: [3], tint: '#fff1cf' },
  { id: 'word', name: '이름 찾기', show: ['나', '무'], note: '나무 · 오리 · 고구마', lessons: [4], tint: '#e2f5dc' },
  { id: 'mix', name: '골고루', show: ['고', 'ㅓ'], note: '배운 것을 섞어서 복습', lessons: [5], tint: '#ece4ff', review: true },
];
