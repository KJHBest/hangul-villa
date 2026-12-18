// 뿅! 한글빌라 — 화면(DOM)에 글자를 그릴 때도 획 데이터를 쓴다.  [ui]
// 게임 안의 3D 글자와 화면 위 카드의 글자가 같은 모양이어야 한다. 그래서 글꼴 대신 같은 획 데이터로 SVG 를 만든다.
//   glyphSvg(ch, { weight, colors, mono, dim: Set<part>, dimOpacity }) -> '<svg …>' 문자열   (dim 에 든 조각은 흐리게, 0 이면 안 보이게)
import { glyphParts } from '../hangul/strokes.js';
import { isSyllable, isVowel } from '../hangul/hangul.js';

export const PART_COLORS = { cho: '#1f6fd8', jung: '#e23d73', jong: '#2f9e44', cons: '#1f6fd8', vowel: '#e23d73', syl: '#e9781a' };

export function glyphSvg(ch, { weight = 9, colors = PART_COLORS, mono = null, dim = null, dimOpacity = 0.22 } = {}) {
  const parts = glyphParts(ch);
  if (!parts) return '';
  const kind = isSyllable(ch) ? 'syl' : isVowel(ch) ? 'vowel' : 'cons';
  let out = '';
  for (const p of parts) {
    const color = mono || (p.part === 'jamo' ? colors[kind] : colors[p.part]);
    const op = dim && dim.has(p.part) ? dimOpacity : 1;
    if (op <= 0) continue;
    for (const s of p.strokes) {
      const pts = s.map(([x, y]) => `${(x * 100).toFixed(1)},${((1 - y) * 100).toFixed(1)}`).join(' ');
      out += `<polyline points="${pts}" fill="none" stroke="${color}" stroke-opacity="${op}" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
  }
  return `<svg class="glyph" viewBox="-6 -6 112 112" aria-hidden="true">${out}</svg>`;
}

/** 소리 단추 그림 (스피커) */
export const SPEAKER_SVG = '<svg class="speaker" viewBox="0 0 100 100" aria-hidden="true"><path d="M14 38h18l26-20v64L32 62H14z" fill="currentColor"/>'
  + '<path d="M68 34q12 16 0 32M78 22q22 28 0 56" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/></svg>';
