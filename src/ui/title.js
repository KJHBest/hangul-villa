// 뿅! 한글빌라 — 타이틀 메뉴: 수준 고르기.  [ui]
// 큰 [이어서 하기] 단추 하나와 수준 카드들. 아이는 큰 단추만 누르면 되고, 수준은 보호자가 고른다.
// 카드에는 글자를 크게 그려 두어 글을 못 읽어도 알아보게 하고, 받은 별을 보여 준다.
//
//   createTitle({ root, levels, progress, lessonId(index) -> id }) ->
//     { show(continueIndex), hide(), visible, onPick(fn(lessonIndex)), onPlayground(fn) }
import { glyphSvg } from './glyphSvg.js';
import { WORD_ORDER } from '../data/words.js';
import { installHint, promptInstall, dismissInstall, onInstallChange, SHARE_SVG } from './install.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const stars = (n) => [1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}">★</i>`).join('');

export function createTitle({ root = document.body, levels, progress, lessonId }) {
  const wrap = el('div', 'title'); wrap.hidden = true;
  root.appendChild(wrap);
  let pick = null, playground = null;

  /** 판 번호 -> 그 판이 들어 있는 수준 (골고루는 그 뒤 전부) */
  const levelOf = (index) => {
    let found = levels[0];
    for (const L of levels) if (index >= L.lessons[0]) found = L;
    return found;
  };

  function render(cont) {
    const data = progress.data, here = levelOf(cont);
    const fresh = cont === 0 && !Object.keys(data.stars).length;
    const contGlyph = here.show.map((c) => glyphSvg(c, { weight: 11 })).join('');
    wrap.innerHTML = '<div class="title-inner">'
      + '<h1 class="title-logo">뿅! <span>한글빌라</span></h1>'
      + `<button type="button" class="title-continue" aria-label="${fresh ? '시작하기' : '이어서 하기'}">`
      + `<span class="title-play"></span><span class="title-cont-text"><b>${fresh ? '시작하기' : '이어서 하기'}</b><small>${here.name}</small></span>`
      + `<span class="title-cont-glyphs">${contGlyph}</span></button>`
      + '<div class="title-levels"></div></div>';
    wrap.querySelector('.title-continue').addEventListener('click', () => { if (pick) pick(cont); });
    const grid = wrap.querySelector('.title-levels');
    for (const L of levels) {
      let mark = '';
      if (L.words) {
        const learned = WORD_ORDER.filter((id) => progress.card(`word:${id}`).box >= 2).length;
        mark = `<span class="level-count">익힌 낱말 ${learned} / ${WORD_ORDER.length}</span>`;
      } else if (L.review) {
        const n = Object.keys(data.stars).filter((k) => /^r\d+$/.test(k)).length;
        mark = n ? `<span class="level-count">${n}판 했어요</span>` : '';
      } else {
        mark = L.lessons.map((i) => `<span class="level-stars">${stars(data.stars[lessonId(i)] || 0)}</span>`).join('');
      }
      const b = el('button', `level-card${L === here ? ' here' : ''}`,
        `<span class="level-glyphs">${L.show.map((c) => glyphSvg(c, { weight: 11 })).join('')}</span>`
        + `<b>${L.name}</b><small>${L.note}</small><span class="level-marks">${mark}</span>`
        + (L === here ? '<span class="level-here">지금 여기</span>' : ''));
      b.type = 'button';
      b.style.setProperty('--tint', L.tint);
      b.addEventListener('click', () => { if (pick) pick(L.review ? Math.max(L.lessons[0], cont) : L.lessons[0]); });
      grid.appendChild(b);
    }
    const pg = el('button', 'level-card playground',
      `<span class="level-glyphs">${glyphSvg('ㅏ', { weight: 11 })}${glyphSvg('ㄱ', { weight: 11 })}${glyphSvg('가', { weight: 11 })}</span>`
      + '<b>글자 놀이터</b><small>만지면 소리가 나요</small>');
    pg.type = 'button';
    pg.addEventListener('click', () => { if (playground) playground(); });
    grid.appendChild(pg);
    // 홈 화면에 설치하기 안내 (보호자용, 닫으면 다시 나오지 않는다)
    const how = installHint();
    if (how) {
      const bar = el('div', 'title-install', how === 'ios'
        ? `<span class="install-icon">${SHARE_SVG}</span><span>Safari 의 <b>공유 단추</b>를 누르고 <b>홈 화면에 추가</b>를 고르면 앱처럼 쓸 수 있어요. 한 번 열고 나면 인터넷이 없어도 열려요.</span>`
        : '<span>앱으로 설치하면 홈 화면에서 바로 열고, 인터넷이 없어도 쓸 수 있어요.</span><button type="button" class="install-go">설치하기</button>');
      const close = el('button', 'install-close', '×'); close.type = 'button'; close.setAttribute('aria-label', '닫기');
      close.addEventListener('click', () => dismissInstall());
      bar.appendChild(close);
      const go = bar.querySelector('.install-go');
      if (go) go.addEventListener('click', () => promptInstall());
      wrap.querySelector('.title-inner').appendChild(bar);
    }
  }
  let lastCont = 0;
  onInstallChange(() => { if (!wrap.hidden) render(lastCont); });

  return {
    show(cont = 0) { lastCont = cont; render(cont); wrap.hidden = false; },
    hide() { wrap.hidden = true; },
    get visible() { return !wrap.hidden; },
    onPick(fn) { pick = fn; },
    onPlayground(fn) { playground = fn; },
    el: wrap,
  };
}

/**
 * 꾹 눌러야 하는 단추 (집으로 돌아가기). 아이가 실수로 눌러도 바로 나가지 않게, hold 초 동안 누르고 있어야 한다.
 *   createHoldButton({ root, hold, label, onHold }) -> { el, show(bool) }
 */
export function createHoldButton({ root = document.body, hold = 0.8, label = '처음 화면으로', onHold }) {
  const b = el('button', 'hold-btn',
    '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 18 16 48h10v34h18V62h12v20h18V48h10z" fill="currentColor"/></svg>'
    + '<svg class="hold-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" pathLength="100"/></svg>');
  b.type = 'button'; b.hidden = true; b.setAttribute('aria-label', label); b.title = `${label} (꾹 누르기)`;
  b.style.setProperty('--hold', `${hold}s`);
  root.appendChild(b);
  let timer = 0;
  const cancel = () => { clearTimeout(timer); timer = 0; b.classList.remove('holding'); };
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    cancel();
    b.classList.add('holding');
    timer = setTimeout(() => { cancel(); if (onHold) onHold(); }, hold * 1000);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, cancel);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  return { el: b, show(on) { b.hidden = !on; if (!on) cancel(); } };
}
