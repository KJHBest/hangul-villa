// POP! CLEAN VILLA — i18n: locale detection + string lookup. Dictionaries: src/i18n/ko.js, src/i18n/en.js (same keys).
//
//   import { t, fmtNum, getLocale, setLocale } from './i18n.js';     (tr = t, for modules with local variables called t)
//   t('menu.solo')                      -> '혼자 청소하기' | 'Solo Clean-up'
//   t('room.n', { n: 3 })               -> '방 3' | 'Room 3'          ({name} placeholders; unknown ones are left as they are)
//   fmtNum(12345)                       -> '12,345' (ko-KR / en-US grouping, rounded)
//
// Locale ('ko' | 'en'), first match wins:
//   1. setLocale(l)                     explicit (a portal adapter; call it before the UI is created — no live re-render)
//   2. URL ?lang=ko|en
//   3. window.PCV_LOCALE                set by a portal adapter before the UI is created (any BCP-47 tag; ko* -> ko, else en)
//   4. localStorage 'pcv-lang'          the title screen's language switch (saveLocale + reload)
//   5. navigator.language               ko* -> 'ko', anything else -> 'en'
// The URL and localStorage are read once (the language switch reloads the page); window.PCV_LOCALE is re-checked on every
// lookup, so it may be set at any time before createMenu()/createHUD().
// A missing key falls back to English, then to the key itself (console.warn once per key).
// index.html applies the same order (2..5) in a tiny inline script for the loader texts, before any module is loaded.
// Safe to import in Node (tools/): no window -> 'en' unless setLocale() is called.
import ko from './i18n/ko.js';
import en from './i18n/en.js';

export const LOCALES = ['ko', 'en'];
export const STORAGE_KEY = 'pcv-lang';
const DICT = { ko, en };
const hasWindow = typeof window !== 'undefined';

/** any language tag -> 'ko' | 'en' (English is the fallback); '' / null / non-strings -> null */
export function normalizeLocale(l) {
  if (typeof l !== 'string') return null;
  const s = l.trim().toLowerCase();
  if (!s) return null;
  return s === 'ko' || s.startsWith('ko-') || s.startsWith('ko_') ? 'ko' : 'en';
}
const exact = (l) => { const s = typeof l === 'string' ? l.trim().toLowerCase() : ''; return s === 'ko' || s === 'en' ? s : null; };

/** URL ?lang= -> window.PCV_LOCALE -> localStorage 'pcv-lang' -> navigator.language (setLocale() is not consulted) */
export function detectLocale() {
  if (!hasWindow) return 'en';
  try { const u = exact(new URLSearchParams(location.search).get('lang')); if (u) return u; } catch (e) { /* ignore */ }
  const p = normalizeLocale(window.PCV_LOCALE); if (p) return p;
  try { const s = exact(localStorage.getItem(STORAGE_KEY)); if (s) return s; } catch (e) { /* private mode */ }
  return normalizeLocale(typeof navigator !== 'undefined' ? navigator.language : '') || 'en';
}

let forced = null;       // setLocale()
let applied = null;      // locale the document (<html lang>, loader texts) currently shows
let cached = null, cachedHint;     // detectLocale() result for the window.PCV_LOCALE value it was computed with
/** the active locale: 'ko' | 'en'. Cheap (t() runs in per-frame HUD code): the URL and localStorage are read once, only
 *  window.PCV_LOCALE is compared on every call, so a portal adapter may still set it later. */
export function getLocale() {
  let l = forced;
  if (!l) {
    const hint = hasWindow ? window.PCV_LOCALE : undefined;
    if (cached === null || hint !== cachedHint) { cached = detectLocale(); cachedHint = hint; }
    l = cached;
  }
  if (l !== applied) applyDocumentLocale(l);
  return l;
}
/** force the locale (anything but ko* means English). Call before the UI is created. Returns the active locale. */
export function setLocale(l) {
  forced = normalizeLocale(l);
  return getLocale();
}
/** remember the player's choice for the next page load (the title screen switch); null forgets it */
export function saveLocale(l) {
  try { const v = exact(l); if (v) localStorage.setItem(STORAGE_KEY, v); else localStorage.removeItem(STORAGE_KEY); } catch (e) { /* private mode */ }
}

const warned = new Set();
function lookup(key, loc) {
  let s = DICT[loc][key];
  if (s === undefined) {
    if (!warned.has(loc + ':' + key)) { warned.add(loc + ':' + key); console.warn(`[i18n] missing key "${key}" (${loc})`); }
    s = en[key];
    if (s === undefined) s = key;
  }
  return s;
}
/** localized string; vars fill {name} placeholders */
export function t(key, vars) {
  const s = lookup(key, getLocale());
  if (!vars || typeof s !== 'string') return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
}
/** same function under a name that does not collide with the many local variables called `t` in the game modules */
export const tr = t;
/** does the active locale (or English) have this key? */
export function has(key) { return DICT[getLocale()][key] !== undefined || en[key] !== undefined; }
/** rounded integer with thousands separators */
export function fmtNum(n) { return Math.round(Number(n) || 0).toLocaleString(getLocale() === 'ko' ? 'ko-KR' : 'en-US'); }

/** <html lang> + the static loader texts of index.html (they exist before any module runs) */
export function applyDocumentLocale(l = forced || detectLocale()) {
  applied = l;
  if (typeof document === 'undefined') return;
  try {
    document.documentElement.lang = l;
    const set = (sel, key, html) => { const e = document.querySelector(sel); if (!e) return; const v = lookup(key, l); if (html) { if (e.innerHTML !== v) e.innerHTML = v; } else if (e.textContent !== v) e.textContent = v; };
    set('#loader .loader-title', 'loader.title', true);
    set('#loader .loader-sub', 'loader.sub', false);
  } catch (e) { /* ignore */ }
}

export const i18n = {
  LOCALES, STORAGE_KEY, t, tr, has, fmtNum, detectLocale, getLocale, setLocale, saveLocale, normalizeLocale, applyDocumentLocale,
  get locale() { return getLocale(); },
};
export default i18n;
