// 뿅! 클린빌라 — eat animation timing shared by items/ (animation), player/ (when the growth lands) and ui/audio (fizz length).
// The "뿅" (pop burst + pop sound + score popup, fired from items.onPop) happens at T_SUCK + T_SINK + dissolve(tier).
// Small stuff pops fast (crumb trails go "뿅뿅뿅" in rhythm with the combo); big things visibly melt for longer.
export const T_SUCK = 0.12;      // pulled toward the slime, stretched along the pull
export const T_SINK = 0.19;      // sinks through the surface into the body
export function dissolveSeconds(tier = 0) { return 0.32 + 0.13 * Math.max(0, Math.min(5, tier)); }   // inside, melting + fizz
/** seconds from contact to the "뿅" pop (average; items add up to +0.06 s random spread) */
export function popDelay(tier = 0) { return T_SUCK + T_SINK + dissolveSeconds(tier) + 0.03; }
