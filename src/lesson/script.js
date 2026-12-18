// 뿅! 한글빌라 — 판의 진행을 차례대로 적기 위한 작은 도구.  [lesson]
// 판은 "말하고 → 기다리고 → 닿으면 → 삼키고 → …" 처럼 차례가 있는 일이다. 이것을 제너레이터 함수로 적고
// 프레임마다 update(dt) 로 조금씩 나아가게 한다. 기다림은 실제 시간이 아니라 **게임 시간**(dt 의 합)이다:
// 그래서 화면이 가려져 있거나 확인 도구가 시간을 빨리 돌려도 똑같이 진행된다.
//
//   function* myScript() {
//     yield 0.5;                         // 0.5초 기다림
//     const L = yield () => queue.shift(); // 참인 값이 나올 때까지 기다리고, 그 값을 받는다 (함수는 dt 를 받는다)
//     yield* other();                    // 다른 제너레이터를 이어서
//   }
//   const s = createScript(myScript());  s.update(dt);  s.done

export function createScript(gen) {
  let wait = 0, cond = null, done = false, value, started = false;

  function advance(input) {
    const r = gen.next(input);
    if (r.done) { done = true; value = r.value; return; }
    const y = r.value;
    if (typeof y === 'function') { cond = y; wait = 0; }
    else { cond = null; wait = Number.isFinite(y) ? y : 0; }
  }

  function update(dt) {
    if (done) return;
    if (!started) { started = true; advance(); }
    for (let guard = 0; guard < 64 && !done; guard++) {
      if (cond) {
        const v = cond(dt);
        if (!v) return;
        cond = null; dt = 0;
        advance(v);
      } else {
        wait -= dt; dt = 0;
        if (wait > 0) return;
        advance();
      }
    }
  }

  return { update, get done() { return done; }, get value() { return value; }, stop() { done = true; try { gen.return(); } catch (e) { /* 이미 끝남 */ } } };
}
