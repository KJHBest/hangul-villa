// Eat VFX: two instanced-billboard particle systems (one draw call each, no per-frame allocations).
//  inner — fizz bubbles that live INSIDE the slime (renderOrder ITEMS_RENDER_ORDER.inner, drawn before the slime's
//          transparent body so the jelly blends over them); they ride along with the eater via anchor slots.
//  outer — the "뿅!" pop: star sparkles, soft colour flash, expanding ring (renderOrder ITEMS_RENDER_ORDER.outer).
import * as THREE from '../../lib/three/build/three.module.js';

// Pomu (src/player/pomu.js): 9 blob, 10 back filter, 11 front filter, 12 lit shell + face.
export const ITEMS_RENDER_ORDER = { blob: -3, engulfed: 11.5, inner: 11.6, outer: 20 };

const K_STAR = 0, K_BUBBLE = 1, K_FLASH = 2, K_RING = 3, K_DOT = 4;

const VS = /* glsl */`
attribute vec4 iA;   // xyz world pos, w = half size (m)
attribute vec4 iB;   // rgb (linear, may exceed 1), a = alpha
attribute vec2 iC;   // kind, rotation
varying vec2 vUv;
varying vec4 vCol;
varying float vKind;
void main() {
  vUv = position.xy * 2.0;
  float c = cos( iC.y ), s = sin( iC.y );
  vec2 q = vec2( c * position.x - s * position.y, s * position.x + c * position.y ) * 2.0 * iA.w;
  vec4 mv = viewMatrix * vec4( iA.xyz, 1.0 );
  mv.xy += q;
  gl_Position = projectionMatrix * mv;
  vCol = iB; vKind = iC.x;
}`;
const FS = /* glsl */`
uniform float uOver;
varying vec2 vUv;
varying vec4 vCol;
varying float vKind;
void main() {
  float r = length( vUv );
  float a = 0.0;
  if ( vKind < 0.5 ) {                    // 4-point star with a hot core
    float core = exp( -r * r * 14.0 );
    float rays = max( 0.0, 1.0 - abs( vUv.x * vUv.y ) * 30.0 ) * max( 0.0, 1.0 - r );
    float diag = max( 0.0, 1.0 - abs( ( vUv.x + vUv.y ) * ( vUv.x - vUv.y ) ) * 60.0 ) * max( 0.0, 0.6 - r );
    a = core * 1.3 + rays * 1.2 + diag * 0.5;
  } else if ( vKind < 1.5 ) {             // bubble: thin rim + specular dot
    float ring = smoothstep( 0.6, 0.84, r ) * ( 1.0 - smoothstep( 0.84, 1.0, r ) );
    vec2 d = vUv - vec2( -0.32, 0.34 );
    a = ring * 0.85 + exp( -dot( d, d ) * 45.0 ) * 1.3 + 0.06 * ( 1.0 - r );
  } else if ( vKind < 2.5 ) {             // soft flash
    a = exp( -r * r * 3.5 ) * ( 1.0 - smoothstep( 0.75, 1.0, r ) );
  } else if ( vKind < 3.5 ) {             // shock ring
    a = smoothstep( 0.8, 0.93, r ) * ( 1.0 - smoothstep( 0.93, 1.0, r ) );
  } else {                                // round confetti dot
    a = 1.0 - smoothstep( 0.55, 1.0, r );
  }
  a *= vCol.a;
  if ( a < 0.002 ) discard;
  gl_FragColor = vec4( vCol.rgb * a, a * uOver );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function makeSystem(cap, renderOrder, over, name) {
  const g = new THREE.InstancedBufferGeometry();
  const base = new THREE.PlaneGeometry(1, 1);
  g.index = base.index; g.setAttribute('position', base.attributes.position);
  const A = new Float32Array(cap * 4), Bc = new Float32Array(cap * 4), C = new Float32Array(cap * 2);
  const aA = new THREE.InstancedBufferAttribute(A, 4).setUsage(THREE.DynamicDrawUsage);
  const aB = new THREE.InstancedBufferAttribute(Bc, 4).setUsage(THREE.DynamicDrawUsage);
  const aC = new THREE.InstancedBufferAttribute(C, 2).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iA', aA); g.setAttribute('iB', aB); g.setAttribute('iC', aC);
  g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, uniforms: { uOver: { value: over } },
    transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false; mesh.renderOrder = renderOrder; mesh.name = name;
  mesh.visible = false;
  // SoA particle state
  const P = {
    cap, n: 0, mesh, aA, aB, aC, A, B: Bc, C,
    px: new Float32Array(cap), py: new Float32Array(cap), pz: new Float32Array(cap),
    vx: new Float32Array(cap), vy: new Float32Array(cap), vz: new Float32Array(cap),
    life: new Float32Array(cap), max: new Float32Array(cap), s0: new Float32Array(cap), s1: new Float32Array(cap),
    r: new Float32Array(cap), g: new Float32Array(cap), b: new Float32Array(cap), kind: new Uint8Array(cap),
    rot: new Float32Array(cap), rotV: new Float32Array(cap), grav: new Float32Array(cap), drag: new Float32Array(cap),
    anchor: new Int16Array(cap), gen: new Int32Array(cap), lim: new Float32Array(cap),
  };
  return P;
}

function copyP(P, d, s) {
  P.px[d] = P.px[s]; P.py[d] = P.py[s]; P.pz[d] = P.pz[s]; P.vx[d] = P.vx[s]; P.vy[d] = P.vy[s]; P.vz[d] = P.vz[s];
  P.life[d] = P.life[s]; P.max[d] = P.max[s]; P.s0[d] = P.s0[s]; P.s1[d] = P.s1[s]; P.r[d] = P.r[s]; P.g[d] = P.g[s]; P.b[d] = P.b[s];
  P.kind[d] = P.kind[s]; P.rot[d] = P.rot[s]; P.rotV[d] = P.rotV[s]; P.grav[d] = P.grav[s]; P.drag[d] = P.drag[s];
  P.anchor[d] = P.anchor[s]; P.gen[d] = P.gen[s]; P.lim[d] = P.lim[s];
}

/**
 * anchors: { pos: Float32Array(n*3) world centre of each eat slot, last: Float32Array(n*3) (centre when the slot ended),
 *            gen: Int32Array(n) generation (bumped when a slot ends) }
 * (written by the eat system every frame). Anchored particles store an offset from the anchor centre.
 */
export function createFx({ group, Q, anchors, rand = Math.random }) {
  const k = Math.max(0.3, Q.particles ?? 1);
  const inner = makeSystem(Math.round(420 * k) + 40, ITEMS_RENDER_ORDER.inner, 0.25, 'items-fizz');
  const outer = makeSystem(Math.round(900 * k) + 60, ITEMS_RENDER_ORDER.outer, 0.35, 'items-pop');
  group.add(inner.mesh, outer.mesh);

  function spawn(P, kind, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, grav = 0, drag = 0, anchor = -1, gen = 0, lim = 0) {
    if (P.n >= P.cap) return -1;
    const i = P.n++;
    P.px[i] = x; P.py[i] = y; P.pz[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz;
    P.life[i] = 0; P.max[i] = life; P.s0[i] = s0; P.s1[i] = s1; P.r[i] = r; P.g[i] = g; P.b[i] = b; P.kind[i] = kind;
    P.rot[i] = rand() * 6.283; P.rotV[i] = (rand() - 0.5) * 8; P.grav[i] = grav; P.drag[i] = drag;
    P.anchor[i] = anchor; P.gen[i] = gen; P.lim[i] = lim;
    return i;
  }

  /** fizz bubble inside the slime: offset (ox,oy,oz) from anchor slot centre, R = slime radius */
  function bubble(slot, ox, oy, oz, R, tr, tg, tb) {
    const s = R * (0.025 + rand() * 0.05) + 0.0015;
    const up = R * (0.35 + rand() * 0.5);
    spawn(inner, K_BUBBLE, ox, oy, oz, (rand() - 0.5) * R * 0.3, up, (rand() - 0.5) * R * 0.3, 0.45 + rand() * 0.5, s, s * 1.4,
      0.65 + tr * 0.6, 0.65 + tg * 0.6, 0.65 + tb * 0.6, 0, 1.5, slot, anchors.gen[slot], R * 0.86);
  }

  /** the "뿅!" — at world (x,y,z); R = slime radius (sizes the burst), tint = slime colour, ic = item colour, tier 0..5 */
  function burst(x, y, z, R, tint, ic, tier) {
    const Rv = Math.max(0.05, R);
    // soft colour flash + ring
    spawn(outer, K_FLASH, x, y, z, 0, 0, 0, 0.22 + tier * 0.025, Rv * 0.55, Rv * 1.5, tint.r * 1.1 + 0.3, tint.g * 1.1 + 0.3, tint.b * 1.1 + 0.3);
    spawn(outer, K_RING, x, y, z, 0, 0, 0, 0.3 + tier * 0.03, Rv * 0.6, Rv * 1.9, tint.r * 0.9 + 0.45, tint.g * 0.9 + 0.45, tint.b * 0.9 + 0.45);
    const n = Math.max(6, Math.round((13 + tier * 5) * k));
    for (let i = 0; i < n; i++) {
      // random direction, biased upward
      const u = rand() * 2 - 1, th = rand() * 6.2832, sq = Math.sqrt(1 - u * u);
      let dx = sq * Math.cos(th), dy = Math.abs(u) * 0.8 + 0.35, dz = sq * Math.sin(th);
      const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
      const sp = Rv * (2.2 + rand() * 2.6) + 0.5;
      const pick = rand();
      let r, g, b;
      if (pick < 0.35) { r = 2.6; g = 2.5; b = 2.2; }                                    // white-hot
      else if (pick < 0.62) { r = tint.r * 2.4 + 0.3; g = tint.g * 2.4 + 0.3; b = tint.b * 2.4 + 0.3; } // slime tint
      else if (pick < 0.82) { r = 2.6; g = 1.9; b = 0.6; }                               // gold
      else { r = ic.r * 2.2 + 0.25; g = ic.g * 2.2 + 0.25; b = ic.b * 2.2 + 0.25; }      // item colour
      const star = rand() < 0.7;
      const s = star ? Rv * (0.1 + rand() * 0.12) + 0.012 : Rv * (0.04 + rand() * 0.04) + 0.006;
      spawn(outer, star ? K_STAR : K_DOT, x + dx * Rv * 0.3, y + dy * Rv * 0.3, z + dz * Rv * 0.3, dx * sp, dy * sp, dz * sp,
        0.5 + rand() * 0.45, s, s * 0.15, r, g, b, -Rv * 3.5 - 1.2, 4.5);
    }
  }

  /** light pop for slurp streams: 3 small stars + a dot, no flash / ring (sized to the item) */
  function mini(x, y, z, Rv, tint, ic) {
    for (let i = 0; i < 4; i++) {
      const u = rand() * 2 - 1, th = rand() * 6.2832, sq = Math.sqrt(1 - u * u);
      let dx = sq * Math.cos(th), dy = Math.abs(u) * 0.8 + 0.4, dz = sq * Math.sin(th);
      const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
      const sp = Rv * (2.5 + rand() * 2.5) + 0.35;
      const star = i < 3, pick = rand();
      const r = pick < 0.5 ? 2.6 : i === 3 ? ic.r * 2.2 + 0.25 : tint.r * 2.4 + 0.3;
      const g = pick < 0.5 ? 2.4 : i === 3 ? ic.g * 2.2 + 0.25 : tint.g * 2.4 + 0.3;
      const b = pick < 0.5 ? 2.0 : i === 3 ? ic.b * 2.2 + 0.25 : tint.b * 2.4 + 0.3;
      const s = star ? Rv * (0.18 + rand() * 0.14) + 0.01 : Rv * 0.1 + 0.006;
      spawn(outer, star ? K_STAR : K_DOT, x, y, z, dx * sp, dy * sp, dz * sp, 0.35 + rand() * 0.25, s, s * 0.15, r, g, b, -Rv * 3 - 1.2, 4.5);
    }
  }

  function step(P, dt) {
    let i = 0;
    while (i < P.n) {
      P.life[i] += dt;
      if (P.life[i] >= P.max[i]) { P.n--; if (i !== P.n) copyP(P, i, P.n); continue; }
      const dk = Math.exp(-P.drag[i] * dt);
      P.vx[i] *= dk; P.vy[i] = P.vy[i] * dk + P.grav[i] * dt; P.vz[i] *= dk;
      P.px[i] += P.vx[i] * dt; P.py[i] += P.vy[i] * dt; P.pz[i] += P.vz[i] * dt;
      P.rot[i] += P.rotV[i] * dt;
      const t = P.life[i] / P.max[i];
      let x = P.px[i], y = P.py[i], z = P.pz[i], alpha;
      const a = P.anchor[i];
      if (a >= 0) {
        // keep inside the slime: kill when it reaches the surface limit
        const lim = P.lim[i];
        if (P.px[i] * P.px[i] + P.py[i] * P.py[i] + P.pz[i] * P.pz[i] > lim * lim) { P.life[i] = P.max[i] - 0.06; }
        if (anchors.gen[a] === P.gen[i]) { x += anchors.pos[a * 3]; y += anchors.pos[a * 3 + 1]; z += anchors.pos[a * 3 + 2]; }
        else { // slot ended: freeze into world space
          P.anchor[i] = -1; x += anchors.last[a * 3]; y += anchors.last[a * 3 + 1]; z += anchors.last[a * 3 + 2];
          P.px[i] = x; P.py[i] = y; P.pz[i] = z;
        }
      }
      const kind = P.kind[i];
      let size;
      if (kind === K_FLASH) { size = P.s0[i] + (P.s1[i] - P.s0[i]) * Math.sqrt(t); alpha = (1 - t) * (1 - t); }
      else if (kind === K_RING) { size = P.s0[i] + (P.s1[i] - P.s0[i]) * (1 - (1 - t) * (1 - t)); alpha = (1 - t) * (1 - t) * 0.75; }
      else if (kind === K_BUBBLE) { size = P.s0[i] + (P.s1[i] - P.s0[i]) * t; alpha = Math.min(1, t * 6) * (1 - t * t) * 0.8; }
      else { size = P.s0[i] + (P.s1[i] - P.s0[i]) * t * t; alpha = t < 0.15 ? t / 0.15 : 1 - Math.max(0, (t - 0.55) / 0.45); }
      const j = i * 4;
      P.A[j] = x; P.A[j + 1] = y; P.A[j + 2] = z; P.A[j + 3] = size * 0.5;
      P.B[j] = P.r[i]; P.B[j + 1] = P.g[i]; P.B[j + 2] = P.b[i]; P.B[j + 3] = alpha;
      P.C[i * 2] = kind; P.C[i * 2 + 1] = P.rot[i];
      i++;
    }
    const g = P.mesh.geometry;
    g.instanceCount = P.n;
    P.mesh.visible = P.n > 0;
    if (P.n > 0) {
      P.aA.clearUpdateRanges(); P.aA.addUpdateRange(0, P.n * 4); P.aA.needsUpdate = true;
      P.aB.clearUpdateRanges(); P.aB.addUpdateRange(0, P.n * 4); P.aB.needsUpdate = true;
      P.aC.clearUpdateRanges(); P.aC.addUpdateRange(0, P.n * 2); P.aC.needsUpdate = true;
    }
  }

  return {
    inner, outer, bubble, burst, mini,
    update(dt) { step(inner, dt); step(outer, dt); },
    clear() { inner.n = 0; outer.n = 0; step(inner, 0); step(outer, 0); },
    active() { return inner.n + outer.n; },
  };
}
