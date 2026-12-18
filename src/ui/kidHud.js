// 뿅! 한글빌라 — 아이용 화면.  [ui]
// 글을 읽지 않아도 되게 그림과 글자 모양만 쓴다. 누를 수 있는 것은 큼직하게.
//
//   createKidHud({ root }) -> {
//     setGoal(goal | null)        화면 위 가운데의 "무엇을 찾나" 카드. 카드를 누르면 다시 들려준다 (onRepeat).
//        { type: 'find',  cue: 'show' | 'listen', ch }
//        { type: 'blend', cue, ch, filled: Set('cho' | 'jung' | 'jong') }
//        { type: 'name',  cue, text, filled: 채운 칸 수 }
//     setDots(n, results)         문제 진행 점. results[i] = 'first' | 'late' | undefined(아직)
//     setCandy(n | null), setTimer(0..1 | null)       꿀꺽 타임
//     showResult({ stars, onNext, onAgain, onHome }), hideResult()
//     setEdges(list, onPick)      화면 밖에 있는 글자를 가장자리의 작은 방울로 보여 준다. list = [{ key, ch, x, y (0..1, 화면 비율) }].
//                                 방울을 누르면 onPick(key): 그 글자로 굴러간다.
//     onRepeat(fn), speaking(bool) }
import { glyphSvg, SPEAKER_SVG, PART_COLORS } from './glyphSvg.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

export function createKidHud({ root }) {
  const wrap = el('div', 'kid-hud');
  const goal = el('button', 'kid-goal'); goal.type = 'button'; goal.hidden = true; goal.setAttribute('aria-label', '다시 듣기');
  const dots = el('div', 'kid-dots');
  const candy = el('div', 'kid-candy'); candy.hidden = true;
  const timer = el('div', 'kid-timer', '<div class="kid-timer-fill"></div>'); timer.hidden = true;
  const result = el('div', 'kid-result'); result.hidden = true;
  const edges = el('div', 'kid-edges');
  wrap.append(edges, dots, goal, candy, timer, result);
  root.appendChild(wrap);

  let repeat = null;
  goal.addEventListener('click', () => { if (repeat) repeat(); goal.classList.remove('tap'); void goal.offsetWidth; goal.classList.add('tap'); });

  function setGoal(g) {
    if (!g) { goal.hidden = true; return; }
    goal.hidden = false;
    const speaker = `<span class="kid-goal-speaker">${SPEAKER_SVG}</span>`;
    let body = '';
    if (g.type === 'find') {
      body = g.cue === 'show' ? glyphSvg(g.ch, { weight: 10 }) : '';
    } else if (g.type === 'blend') {
      // 보여 주는 문제: 완성될 글자를 흐리게 깔고 채운 조각만 진하게. 듣는 문제: 채운 조각만 보인다.
      const filled = g.filled || new Set();
      const dim = new Set(['cho', 'jung', 'jong'].filter((p) => !filled.has(p)));
      body = g.cue === 'show' ? glyphSvg(g.ch, { weight: 9, dim }) : filled.size ? glyphSvg(g.ch, { weight: 9, dim, dimOpacity: 0 }) : '';
    } else if (g.type === 'name') {
      const chars = [...g.text];
      body = '<span class="kid-goal-word">' + chars.map((c, i) => {
        const done = i < (g.filled || 0);
        const inner = done ? glyphSvg(c, { weight: 10, mono: PART_COLORS.syl }) : g.cue === 'show' ? glyphSvg(c, { weight: 10, mono: '#c9bcae' }) : '';
        return `<span class="kid-goal-slot${done ? ' done' : ''}">${inner}</span>`;
      }).join('') + '</span>';
    }
    goal.className = `kid-goal ${g.type} ${body ? 'has-glyph' : 'only-sound'}`;
    goal.innerHTML = body + speaker;
  }

  function setDots(n, results = []) {
    dots.innerHTML = '';
    if (!n) return;
    for (let i = 0; i < n; i++) dots.appendChild(el('span', `kid-dot ${results[i] || ''}${i === results.length ? ' now' : ''}`));
  }

  const edgeEls = new Map();      // key -> { el, ch }
  let edgePick = null;
  function setEdges(list, onPick) {
    edgePick = onPick;
    const seen = new Set();
    for (const it of list) {
      seen.add(it.key);
      let e = edgeEls.get(it.key);
      if (!e || e.ch !== it.ch) {
        if (e) e.el.remove();
        const b = el('button', 'kid-edge', glyphSvg(it.ch, { weight: 11 })); b.type = 'button';
        b.addEventListener('click', () => { if (edgePick) edgePick(it.key); });
        edges.appendChild(b);
        e = { el: b, ch: it.ch }; edgeEls.set(it.key, e);
      }
      e.el.style.left = `${(it.x * 100).toFixed(2)}%`; e.el.style.top = `${(it.y * 100).toFixed(2)}%`;
    }
    for (const [k, e] of edgeEls) if (!seen.has(k)) { e.el.remove(); edgeEls.delete(k); }
  }

  function setCandy(n) { candy.hidden = n == null; if (n != null) candy.innerHTML = `<span class="kid-candy-icon"></span><b>${n}</b>`; }
  function setTimer(k) { timer.hidden = k == null; if (k != null) timer.firstChild.style.width = `${Math.max(0, Math.min(1, k)) * 100}%`; }

  function showResult({ stars = 1, onNext, onAgain, onHome } = {}) {
    result.hidden = false;
    result.innerHTML = '<div class="kid-result-card"><div class="kid-stars">'
      + [1, 2, 3].map((i) => `<span class="kid-star${i <= stars ? ' on' : ''}" style="animation-delay:${0.25 * i}s">★</span>`).join('')
      + '</div><div class="kid-result-buttons">'
      + '<button type="button" class="kid-btn home" aria-label="처음 화면으로"><svg viewBox="0 0 100 100"><path d="M50 18 16 48h10v34h18V62h12v20h18V48h10z" fill="currentColor"/></svg></button>'
      + '<button type="button" class="kid-btn again" aria-label="한 번 더"><svg viewBox="0 0 100 100"><path d="M50 18a32 32 0 1 0 31 40" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round"/><path d="M52 2l22 16-22 16z" fill="currentColor"/></svg></button>'
      + '<button type="button" class="kid-btn next" aria-label="다음"><svg viewBox="0 0 100 100"><path d="M30 14l46 36-46 36z" fill="currentColor"/></svg></button>'
      + '</div></div>';
    result.querySelector('.next').addEventListener('click', () => { if (onNext) onNext(); });
    result.querySelector('.again').addEventListener('click', () => { if (onAgain) onAgain(); });
    result.querySelector('.home').addEventListener('click', () => { if (onHome) onHome(); });
  }
  function hideResult() { result.hidden = true; result.innerHTML = ''; }

  return {
    setGoal, setDots, setEdges, setCandy, setTimer, showResult, hideResult,
    onRepeat(fn) { repeat = fn; },
    speaking(on) { goal.classList.toggle('speaking', !!on); },
    get resultShown() { return !result.hidden; },
    el: wrap,
  };
}
