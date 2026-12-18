// 뿅! 한글빌라 — 홈 화면에 설치하기 안내.  [ui]
// 아이패드·아이폰 Safari 에는 설치 단추가 없다: 공유 단추 → "홈 화면에 추가" 를 글로 알려 준다.
// 안드로이드·PC 크롬은 브라우저가 설치를 제안할 수 있을 때(beforeinstallprompt) [설치하기] 단추를 보여 준다.
// 이미 앱으로 열었거나(홈 화면에서), 보호자가 닫기를 눌렀으면 보여 주지 않는다.
//
//   installHint() -> 'ios' | 'prompt' | null      promptInstall() -> Promise<bool>      dismissInstall()      onInstallChange(fn)

const KEY = 'hv-install-hint';
let deferred = null;
const listeners = [];
const notify = () => { for (const f of listeners) { try { f(); } catch (e) { console.error(e); } } };

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; notify(); });
  window.addEventListener('appinstalled', () => { deferred = null; notify(); });
}

export const isStandalone = () => (typeof window !== 'undefined')
  && (navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches);
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && (navigator.maxTouchPoints || 0) > 1);

export function installHint() {
  if (isStandalone()) return null;
  try { if (localStorage.getItem(KEY) === '1') return null; } catch (e) { /* 개인 정보 보호 모드 */ }
  if (isIOS()) return 'ios';
  return deferred ? 'prompt' : null;
}
export async function promptInstall() {
  if (!deferred) return false;
  const e = deferred; deferred = null;
  e.prompt();
  const r = await e.userChoice.catch(() => null);
  notify();
  return !!r && r.outcome === 'accepted';
}
export function dismissInstall() { try { localStorage.setItem(KEY, '1'); } catch (e) { /* 개인 정보 보호 모드 */ } notify(); }
export function onInstallChange(fn) { listeners.push(fn); }

/** iOS 의 공유 단추 그림 (네모 위로 화살표) */
export const SHARE_SVG = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 8v52M32 26 50 8l18 18" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>'
  + '<path d="M34 40H22v50h56V40H66" fill="none" stroke="currentColor" stroke-width="8" stroke-linejoin="round"/></svg>';
