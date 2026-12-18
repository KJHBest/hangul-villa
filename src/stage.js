// Which STAGE (map) this page runs: 'villa' (the pool villa) or 'school' (the school after class).
// The world — architecture, furniture, lighting, the mess recipes — is built for ONE stage per page load, so the stage is
// picked here once, before any other module reads the layout. Switching stages = switchStage(id) (remember + reload).
// Order: globalThis.PCV_STAGE (tests / node tools) -> window.name marker -> URL ?stage= -> sessionStorage -> localStorage
// 'pcv-stage' -> 'villa'.
// Principle: every stage can be picked from the start (no unlocks).
export const STAGES = ['villa', 'school', 'playground', 'mall', 'oldtown'];
export const DEFAULT_STAGE = 'villa';
export const STAGE_ICON = { villa: '🏠', school: '🏫', playground: '🛝', mall: '🎄', oldtown: '🏰' };
const KEY = 'pcv-stage';
export const cleanStage = (s) => (typeof s === 'string' && STAGES.includes(s) ? s : null);
/** a stage's postcard (the map cards + preview of the title screen): made by tools/stage-thumbs.mjs */
export const stageThumb = (id) => `assets/stages/${id}.jpg`;

// A switch is carried over the reload four ways, because an embedded page (a game portal's iframe) may have its storage
// blocked, partitioned or wrapped, and its URL may be rebuilt by the host: window.name (survives a reload of the same
// frame without any storage), the URL ?stage=, sessionStorage and localStorage.
const NAME_RE = /(?:^|;)pcv-stage=([a-z0-9_-]+)/;
function fromName() { try { const m = NAME_RE.exec(String(window.name || '')); return m ? cleanStage(m[1]) : null; } catch (e) { return null; } }
function toName(id) { try { const rest = String(window.name || '').replace(/(?:^|;)pcv-stage=[a-z0-9_-]*/g, ''); window.name = `${rest}${rest ? ';' : ''}pcv-stage=${id}`; } catch (e) { /* ignore */ } }
function detect() {
  const g = cleanStage(globalThis.PCV_STAGE); if (g) return g;
  const n = fromName(); if (n) return n;                   // the latest explicit switch in this frame
  try { const p = cleanStage(new URLSearchParams(location.search).get('stage')); if (p) return p; } catch (e) { /* node */ }
  // a portal build reads the stage from the portal's own save data before the game modules load (index.html bootstrap):
  // that survives even when the host throws the whole frame away on a reload
  const h = cleanStage(globalThis.PCV_STAGE_HINT); if (h) return h;
  try { const s = cleanStage(sessionStorage.getItem(KEY)); if (s) return s; } catch (e) { /* blocked / node */ }
  try { const s = cleanStage(localStorage.getItem(KEY)); if (s) return s; } catch (e) { /* private mode / node */ }
  return DEFAULT_STAGE;
}
export const STAGE = detect();

/** Remember `id` and reload the page into it. `pending` (optional, JSON-able) survives the reload: see takePending(). */
export function switchStage(id, pending) {
  id = cleanStage(id); if (!id) return false;
  toName(id);
  try { sessionStorage.setItem(KEY, id); } catch (e) { /* blocked */ }
  try { localStorage.setItem(KEY, id); } catch (e) { /* private mode */ }
  const pend = pending ? JSON.stringify({ ...pending, stage: id, t: Date.now() }) : '';
  try { if (pend) sessionStorage.setItem(KEY + '-pending', pend); } catch (e) { /* ignore */ }
  try { if (pend) window.name = String(window.name || '').replace(/(?:^|;)pcv-pending=[^;]*/g, '') + ';pcv-pending=' + encodeURIComponent(pend); } catch (e) { /* ignore */ }
  let url = null;
  try { const u = new URL(location.href); u.searchParams.set('stage', id); url = u.toString(); } catch (e) { /* ignore */ }
  const go = () => { try { if (url) location.replace(url); else location.reload(); } catch (e) { try { location.reload(); } catch (er) { /* ignore */ } } };
  // portal save data (see detect): written first, with a moment to flush before the page goes away
  let saved = false;
  try { if (typeof globalThis.PCV_STAGE_SAVE === 'function') { globalThis.PCV_STAGE_SAVE(id, pend); saved = true; } } catch (e) { /* ignore */ }
  if (saved) setTimeout(go, 600); else go();
  return true;
}
/** What switchStage() was asked to carry over the reload (once; ignored when older than a minute or for another stage).
 *  It is read when the page starts — the minute covers the reload itself, not the time the map then takes to load
 *  (a slow phone would otherwise load the map and forget what it came for). */
function readPending() {
  let raw = null;
  try { raw = sessionStorage.getItem(KEY + '-pending'); sessionStorage.removeItem(KEY + '-pending'); } catch (e) { /* blocked */ }
  try {
    const m = /(?:^|;)pcv-pending=([^;]*)/.exec(String(window.name || ''));
    if (m) { if (!raw) raw = decodeURIComponent(m[1]); window.name = String(window.name).replace(/(?:^|;)pcv-pending=[^;]*/g, ''); }
  } catch (e) { /* ignore */ }
  try { if (!raw && typeof globalThis.PCV_PENDING_HINT === 'string') raw = globalThis.PCV_PENDING_HINT; globalThis.PCV_PENDING_HINT = null; } catch (e) { /* ignore */ }
  try {
    const p = raw ? JSON.parse(raw) : null;
    if (!p || p.stage !== STAGE || !(Date.now() - p.t < 60000)) return null;
    return p;
  } catch (e) { return null; }
}
let pendingAtStart = readPending();
export function takePending() { const p = pendingAtStart; pendingAtStart = null; return p; }
