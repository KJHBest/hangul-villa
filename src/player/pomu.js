// 뿅! 클린빌라 — Pomu (포무), the jelly slime.  [player]
//
// createPomuMesh({ color, Q }) -> { object, setRadius(r), setExpression(name, holdSec?), update(dt, vel, opts?),
//                                   jiggle(strength, dirVec3?), absorbAnchor, ...extras }
//
// Look: a translucent gummy body drawn in three transparent passes that share one soft-body vertex deformation:
//   1. back faces,  MultiplyBlending  -> the jelly tints whatever is behind it (thickness-weighted colour filter)
//   2. front faces, MultiplyBlending  -> tints things INSIDE the body (engulfed items) and the background again
//   3. front faces, lit PBR (MeshPhysical clearcoat on high/medium, MeshStandard on low), premultiplied alpha:
//      milky scattering colour (fresnel-weighted alpha), full-strength specular + clearcoat, rim glow, procedural
//      face (eyes with highlights, mouth, blush, expressions), suspended bubbles/sparkles (ray-traced in the shader).
// All passes render after opaque geometry (renderOrder 10..12), so engulfed items parented to absorbAnchor show through.
// The deformation (vertex shader, normals by finite differences): resting-drop flatten, volume-preserving squash/stretch,
// speed stretch + front smear, inertial lean/slosh (springs), surface ripples (jiggle), local bulge (gulp) and soft
// flattening against up to 3 contact planes (walls, door jambs, table undersides) so the slime visibly squeezes.
// Plus a blob contact shadow with a faint coloured caustic.
import * as THREE from '../../lib/three/build/three.module.js';
import { mergeVertices } from '../../lib/three/addons/utils/BufferGeometryUtils.js';
import { mat } from '../look/materials.js';

const MAX_PLANES = 3;
const N_BUBBLES = 9;

// ------------------------------------------------------------------------------------------------ shared GLSL
const DEFORM_PARS = /* glsl */`
uniform float uTime;
uniform float uSquash;
uniform vec3 uStretch;
uniform vec3 uLean;
uniform vec4 uBulge;
uniform vec4 uRipple;
uniform float uRipplePhase;
uniform float uGround;
uniform float uFlat;
uniform float uBreath;
uniform vec4 uPlanes[${MAX_PLANES}];
varying vec3 vRest;
float pSmin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float pSmax(float a, float b, float k) { return -pSmin(-a, -b, k); }
vec3 pomuDeform(vec3 p) {
  vec3 n0 = normalize(p);
  // breathing + wobble ripples
  float rip = uRipple.w * sin(dot(n0, uRipple.xyz) * 3.6 - uRipplePhase) * (0.6 + 0.4 * n0.y);
  rip += uRipple.w * 0.45 * sin(n0.x * 5.0 + n0.z * 3.0 + uRipplePhase * 1.37);
  p *= 1.0 + rip;
  p.y *= 1.0 + uBreath;
  p.xz *= 1.0 - uBreath * 0.5;
  // bulge (something big dissolving inside)
  float bd = max(dot(n0, uBulge.xyz), 0.0);
  p += n0 * uBulge.w * (bd * bd * bd * bd + 0.25);
  // speed stretch + front smear (teardrop toward the movement direction)
  float e = length(uStretch.xz);
  if (e > 1e-4) {
    vec3 D = vec3(uStretch.x / e, 0.0, uStretch.z / e);
    float al = dot(p, D);
    vec3 perp = p - D * al;
    float fr = max(al, 0.0);
    p = D * (al * (1.0 + e) + fr * fr * e * 0.45) + perp * (1.0 - e * 0.42);
  }
  // squash / stretch (volume preserving), bottom anchored while grounded
  p.y *= uSquash;
  p.xz *= inversesqrt(max(uSquash, 0.2));
  p.y += (uSquash - 1.0) * uGround;
  // inertial lean (bottom sticks, top sloshes)
  float hg = clamp((p.y + 1.0) * 0.5, 0.0, 1.3);
  p.xz += uLean.xz * hg * hg;
  p.y -= dot(uLean.xz, uLean.xz) * 0.35 * hg;
  // resting drop: sink + flat contact patch + spread base
  if (uGround > 0.001) {
    float y0 = p.y - uFlat * uGround;
    float yb = pSmax(y0, -1.0, 0.22);
    float pushed = yb - y0;
    p.y = mix(p.y, yb, uGround);
    p.xz *= 1.0 + pushed * 0.85 * uGround;
    // mochi silhouette: a slightly wider, heavier base
    p.xz *= 1.0 + 0.09 * uGround * smoothstep(0.35, -0.9, p.y);
  }
  // soft contact planes (walls, jambs, ceilings): flatten against them and bulge sideways
  for (int i = 0; i < ${MAX_PLANES}; i++) {
    vec4 pl = uPlanes[i];
    if (pl.w < 1.6) {
      vec3 m = -pl.xyz;
      float h = dot(p, m);
      float hc = pSmin(h, pl.w, 0.16);
      float dh = max(h - hc, 0.0);
      p -= m * dh;
      vec3 tng = p - m * dot(p, m);
      p += tng * dh * 0.5;
    }
  }
  return p;
}
`;
const DEFORM_MAIN = /* glsl */`
  vec3 pRest = normalize(position);
  vRest = pRest;
  vec3 tA = normalize(cross(pRest, abs(pRest.y) < 0.98 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 tB = cross(pRest, tA);
  vec3 pomuP = pomuDeform(pRest);
  vec3 pomuA = pomuDeform(normalize(pRest + tA * 0.03));
  vec3 pomuB = pomuDeform(normalize(pRest + tB * 0.03));
  vec3 pomuN = normalize(cross(pomuA - pomuP, pomuB - pomuP));
`;

// multiply passes: thickness-weighted colour filter
const FILTER_VERT = /* glsl */`
${DEFORM_PARS}
varying vec3 vN; varying vec3 vV;
void main() {
${DEFORM_MAIN}
  vec4 mv = modelViewMatrix * vec4(pomuP, 1.0);
  vN = normalize(normalMatrix * pomuN);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const FILTER_FRAG = /* glsl */`
uniform vec3 uFilter;
uniform float uDensity;
varying vec3 vN; varying vec3 vV; varying vec3 vRest;
void main() {
  float nv = abs(dot(normalize(vN), normalize(vV)));
  float th = (0.25 + 0.75 * nv) * uDensity;
  vec3 f = pow(max(uFilter, vec3(0.02)), vec3(th));
  gl_FragColor = vec4(f, 1.0);
}`;

// lit front pass: injected into MeshPhysical/MeshStandard
const FACE_PARS = /* glsl */`
uniform float uTime;
uniform float uEyeOpen;
uniform float uEyeHappy;
uniform float uEyeScale;
uniform float uMouthOpen;
uniform float uMouthSmile;
uniform float uBlush;
uniform vec2 uLook;
uniform vec3 uDeep;
uniform vec3 uRimCol;
uniform float uGlow;
uniform float uAlphaCore;
uniform float uAlphaRim;
uniform vec3 uCamLocal;
uniform vec4 uBubbles[${N_BUBBLES}];
uniform float uFizz;
varying vec3 vRest;
float pFill(float d, float aa) { return 1.0 - smoothstep(-aa, aa, d); }
// signed distance-ish to an ellipse (good enough for small features)
float pEll(vec2 q, vec2 ab) { float k = length(q / ab); return (k - 1.0) * min(ab.x, ab.y); }
void pomuFace(vec3 d, inout float mask, inout vec3 col, inout vec3 add, inout float rough) {
  if (d.z < 0.05) return;
  vec2 f = vec2(atan(d.x, d.z), asin(clamp(d.y, -1.0, 1.0)));
  f -= uLook * vec2(0.07, 0.05);
  float aa = max(fwidth(f.x), fwidth(f.y)) * 0.9 + 1e-4;
  float edgeFade = smoothstep(0.05, 0.3, d.z);
  // ---- blush
  for (int i = 0; i < 2; i++) {
    float sx = i == 0 ? -1.0 : 1.0;
    vec2 q = f - vec2(sx * 0.56, -0.05);
    float b = 1.0 - smoothstep(0.0, 1.0, length(q / vec2(0.13, 0.07)));
    float bl = b * uBlush * 0.55 * edgeFade;
    col = mix(col, vec3(1.0, 0.30, 0.42), bl);
    mask = max(mask, bl * 0.55);
    // three tiny blush strokes
    float st = 0.0;
    for (int k = -1; k <= 1; k++) {
      vec2 s = q - vec2(float(k) * 0.034, 0.0);
      s = mat2(0.94, 0.34, -0.34, 0.94) * s;
      st = max(st, pFill(pEll(s, vec2(0.006, 0.022)), aa));
    }
    col = mix(col, vec3(0.95, 0.25, 0.35), st * uBlush * 0.6 * edgeFade);
    mask = max(mask, st * uBlush * 0.6 * edgeFade);
  }
  // ---- eyes
  vec3 eyeDark = vec3(0.025, 0.018, 0.04);
  for (int i = 0; i < 2; i++) {
    float sx = i == 0 ? -1.0 : 1.0;
    vec2 c = vec2(sx * 0.34, 0.13);
    vec2 q = f - c;
    vec2 ab = vec2(0.118, 0.158) * uEyeScale;
    float open = clamp(uEyeOpen, 0.0, 1.0);
    // open eye (ellipse squashed vertically by blink)
    float oy = max(open, 0.001);
    float eOpen = pFill(pEll(vec2(q.x, q.y / oy), ab) * oy, aa);
    // closed eye: gentle smile-line 'u'
    float cl = abs(q.y + 0.01 - 2.0 * q.x * q.x) - 0.016;
    float eClosed = pFill(max(cl, abs(q.x) - ab.x * 0.95), aa);
    float eye = mix(eClosed, eOpen, smoothstep(0.08, 0.25, open));
    // happy arcs '^'
    float ha = abs(q.y - 0.035 + 4.2 * q.x * q.x) - 0.02;
    float eHappy = pFill(max(ha, abs(q.x) - 0.1), aa);
    eye = mix(eye, eHappy, uEyeHappy);
    eye *= edgeFade;
    // iris tint: lower part picks up the body colour like an anime eye
    float lower = smoothstep(0.02, -ab.y * 0.9, q.y) * (1.0 - uEyeHappy) * smoothstep(0.2, 0.5, open);
    vec3 ec = mix(eyeDark, uDeep * 0.55 + vec3(0.04, 0.03, 0.06), lower * 0.85);
    col = mix(col, ec, eye);
    mask = max(mask, eye);
    rough = mix(rough, 0.04, eye);
    // painted highlights (big + small)
    float hlOn = (1.0 - uEyeHappy) * smoothstep(0.35, 0.7, open) * edgeFade;
    float h1 = pFill(length(q - vec2(-0.036, 0.058) * uEyeScale) - 0.044 * uEyeScale, aa);
    float h2 = pFill(length(q - vec2(0.04, -0.064) * uEyeScale) - 0.02 * uEyeScale, aa);
    add += vec3(1.0, 0.98, 0.96) * (h1 * 1.25 + h2 * 0.9) * hlOn;
    mask = max(mask, (h1 + h2) * hlOn);
  }
  // ---- mouth
  vec2 m = f - vec2(0.0, -0.1);
  float sm = abs(m.y - (1.5 + 0.9 * uMouthSmile) * m.x * m.x + 0.004) - 0.012;
  float smile = pFill(max(sm, abs(m.x) - 0.066), aa);
  float mo = clamp(uMouthOpen, 0.0, 1.0);
  vec2 mab = vec2(0.055 + 0.03 * mo, 0.014 + 0.07 * mo);
  vec2 mq = m + vec2(0.0, mab.y * 0.45);
  float mouthO = pFill(pEll(mq, mab), aa);
  float tongue = pFill(pEll(mq - vec2(0.0, -mab.y * 0.55), vec2(mab.x * 0.6, mab.y * 0.5)), aa) * mouthO;
  float useOpen = smoothstep(0.06, 0.2, mo);
  float mouth = mix(smile, mouthO, useOpen) * edgeFade;
  vec3 mc = mix(vec3(0.05, 0.02, 0.04), mix(vec3(0.32, 0.03, 0.08), vec3(1.0, 0.45, 0.55), tongue), useOpen);
  col = mix(col, mc, mouth);
  mask = max(mask, mouth);
  rough = mix(rough, 0.15, mouth);
}
// ray-traced suspended bubbles inside the unit body
vec3 pomuBubbles(vec3 ro, vec3 rd, vec3 entry) {
  vec3 acc = vec3(0.0);
  float tEnter = dot(entry - ro, rd);
  float bb = dot(ro, rd); float cc = dot(ro, ro) - 1.0; float disc = bb * bb - cc;
  float tExit = disc > 0.0 ? -bb + sqrt(disc) : tEnter + 2.0;
  for (int i = 0; i < ${N_BUBBLES}; i++) {
    vec4 B = uBubbles[i];
    if (B.w <= 0.0) continue;
    vec3 oc = ro - B.xyz;
    float b = dot(oc, rd); float c = dot(oc, oc) - B.w * B.w; float h = b * b - c;
    if (h <= 0.0) continue;
    float t = -b - sqrt(h);
    if (t < tEnter || t > tExit) continue;
    vec3 n = normalize(oc + rd * t);
    float rim = pow(1.0 - abs(dot(n, rd)), 2.5);
    float spec = pow(max(dot(n, normalize(vec3(-0.45, 0.75, 0.5))), 0.0), 28.0);
    float depth = 1.0 - clamp((t - tEnter) / 1.6, 0.0, 0.7);
    acc += (uRimCol * rim * 0.55 + vec3(1.0) * spec * 1.6) * depth;
  }
  return acc;
}
`;

// ------------------------------------------------------------------------------------------------ colours
function deriveColors(color) {
  const base = new THREE.Color(color);               // linear (ColorManagement converts the sRGB hex)
  const hsl = {}; base.getHSL(hsl);
  const milk = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.0), Math.min(0.7, hsl.l * 0.8));
  const deep = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.15 + 0.1), hsl.l * 0.55);
  const filter = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.1 + 0.2), Math.min(0.6, hsl.l * 0.8));
  const rim = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 0.9 + 0.1), Math.min(0.92, hsl.l + 0.12));
  // [integ] keep pastel picks pastel: HSL in linear space over-saturates light colours (pink #ff8fb1 read as wine-red in
  // the warm villa light), so pull the milk + filter colours toward the picked colour itself.
  milk.lerp(base, 0.7);
  filter.lerp(base, 0.7).lerp(new THREE.Color(1, 1, 1), 0.28);
  return { base, milk, deep, filter, rim };
}

// shared geometry per detail level
const geoCache = new Map();
function bodyGeometry(detail) {
  let g = geoCache.get(detail);
  if (g) return g;
  let ico = new THREE.IcosahedronGeometry(1, detail);
  ico.deleteAttribute('normal'); ico.deleteAttribute('uv');
  g = mergeVertices(ico, 1e-5);
  g.computeVertexNormals();
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 2.2);   // deformation can push past the unit sphere
  geoCache.set(detail, g);
  return g;
}

let blobGeo = null;
function blobGeometry() {
  if (!blobGeo) { blobGeo = new THREE.PlaneGeometry(1, 1); blobGeo.rotateX(-Math.PI / 2); }
  return blobGeo;
}

// ------------------------------------------------------------------------------------------------ expressions
const EXPR = {
  idle:      { open: 1.0, happy: 0.0, scale: 1.0, mouth: 0.0, smile: 0.7, blush: 0.75 },
  happy:     { open: 1.0, happy: 1.0, scale: 1.0, mouth: 0.38, smile: 1.0, blush: 1.0 },
  chomp:     { open: 1.0, happy: 0.75, scale: 1.0, mouth: 0.0, smile: 1.0, blush: 1.0 },   // mouth animated
  surprised: { open: 1.0, happy: 0.0, scale: 1.22, mouth: 0.42, smile: 0.0, blush: 0.4 },
  sleepy:    { open: 0.3, happy: 0.0, scale: 1.0, mouth: 0.0, smile: 0.4, blush: 0.6 },
  determined:{ open: 0.78, happy: 0.0, scale: 0.95, mouth: 0.0, smile: 0.25, blush: 0.6 },
};
const EXPR_HOLD = { happy: 0.9, chomp: 0.55, surprised: 0.7, determined: 0.5 };

// small seeded rng (per mesh) so bubbles are deterministic
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
let meshSerial = 0;

export function createPomuMesh({ color = '#ff8fb1', Q = {} } = {}) {
  const tier = Q.name || 'high';
  const detail = tier === 'low' ? 11 : tier === 'medium' ? 16 : 24;
  const physical = Q.physicalMaterials !== false;
  const geo = bodyGeometry(detail);
  const C = deriveColors(color);
  const rand = rng(0x5eed + (meshSerial++) * 7919);

  // ---- uniforms (shared objects across the three passes)
  const planes = []; for (let i = 0; i < MAX_PLANES; i++) planes.push(new THREE.Vector4(0, 1, 0, 9));
  const bubbles = []; for (let i = 0; i < N_BUBBLES; i++) bubbles.push(new THREE.Vector4(0, 0, 0, 0));
  const U = {
    uTime: { value: 0 }, uSquash: { value: 1 }, uStretch: { value: new THREE.Vector3() }, uLean: { value: new THREE.Vector3() },
    uBulge: { value: new THREE.Vector4(0, 1, 0, 0) }, uRipple: { value: new THREE.Vector4(1, 0, 0, 0) }, uRipplePhase: { value: 0 },
    uGround: { value: 1 }, uFlat: { value: 0.1 }, uBreath: { value: 0 }, uPlanes: { value: planes },
    uFilter: { value: C.filter.clone() }, uDensity: { value: 0.45 },
    uEyeOpen: { value: 1 }, uEyeHappy: { value: 0 }, uEyeScale: { value: 1 }, uMouthOpen: { value: 0 }, uMouthSmile: { value: 0.7 },
    uBlush: { value: 0.75 }, uLook: { value: new THREE.Vector2() }, uDeep: { value: C.deep.clone() }, uRimCol: { value: C.rim.clone() },
    uGlow: { value: 0.5 }, uAlphaCore: { value: 0.1 }, uAlphaRim: { value: 0.78 }, uCamLocal: { value: new THREE.Vector3(0, 0, 5) },
    uBubbles: { value: bubbles }, uFizz: { value: 0 },
  };

  // ---- pass 1+2: multiply filters
  const mkFilter = (side, density) => {
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, uDensity: { value: density } },
      vertexShader: FILTER_VERT, fragmentShader: FILTER_FRAG,
      side, transparent: true, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true,
    });
    m.name = 'pomu_filter';
    return m;
  };
  const backMat = mkFilter(THREE.BackSide, 0.85);
  const frontFilterMat = mkFilter(THREE.FrontSide, 0.5);

  // ---- pass 3: lit glossy shell
  const shellParams = {
    color: C.milk, roughness: physical ? 0.16 : 0.1, metalness: 0,
    transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.FrontSide, envMapIntensity: 1.25,
  };
  const shell = physical
    ? new THREE.MeshPhysicalMaterial({ ...shellParams, clearcoat: 1.0, clearcoatRoughness: 0.035, ior: 1.42, specularIntensity: 1.0,
        sheen: 0.35, sheenColor: C.rim, sheenRoughness: 0.4 })
    : new THREE.MeshStandardMaterial(shellParams);
  shell.name = 'pomu_shell';
  shell.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + DEFORM_PARS)
      .replace('#include <beginnormal_vertex>', DEFORM_MAIN + '\n  vec3 objectNormal = pomuN;\n')
      .replace('#include <begin_vertex>', 'vec3 transformed = pomuP;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FACE_PARS)
      .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 pomuAdd = vec3(0.0);
  float pomuMask = 0.0; vec3 pomuCol = diffuseColor.rgb; float pomuRough = -1.0;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  {
    vec3 dRest = normalize(vRest);
    float fr0 = roughnessFactor; pomuRough = fr0;
    pomuFace(dRest, pomuMask, pomuCol, pomuAdd, pomuRough);
    roughnessFactor = pomuRough;
    vec3 Vv = normalize(vViewPosition);
    float nv = clamp(abs(dot(normal, Vv)), 0.0, 1.0);
    float fres = pow(1.0 - nv, 2.0);
    float bodyA = mix(uAlphaCore, uAlphaRim, fres);
    diffuseColor.rgb = mix(mix(diffuseColor.rgb, uRimCol, fres * 0.6), pomuCol, pomuMask);
    diffuseColor.a = mix(bodyA, 1.0, pomuMask);
    // inner glow / subsurface-ish depth + rim light
    float inner = 0.06 + 0.1 * nv * nv;
    pomuAdd += (uRimCol * pow(1.0 - nv, 3.0) * uGlow + uDeep * inner * 0.6) * (1.0 - pomuMask);
    // suspended bubbles + sparkles
    vec3 rd = normalize(vRest - uCamLocal);
    pomuAdd += pomuBubbles(uCamLocal, rd, vRest) * (1.0 - pomuMask) * (0.8 + uFizz);
  }`)
      .replace('#include <opaque_fragment>', `
  float pa = diffuseColor.a;
  vec3 pDiff = totalDiffuse + totalEmissiveRadiance;
  gl_FragColor = vec4(outgoingLight - pDiff * (1.0 - pa) + pomuAdd, pa);`)
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  shell.customProgramCacheKey = () => 'pomu-shell-v1';

  // ---- meshes
  const object = new THREE.Group();
  object.name = 'Pomu';
  const body = new THREE.Group();          // scaled by radius
  object.add(body);
  const mBack = new THREE.Mesh(geo, backMat); mBack.renderOrder = 10;
  const mFilt = new THREE.Mesh(geo, frontFilterMat); mFilt.renderOrder = 11;
  const mShell = new THREE.Mesh(geo, shell); mShell.renderOrder = 12;
  mShell.receiveShadow = !!Q.shadows;
  for (const m of [mBack, mFilt, mShell]) { m.castShadow = false; m.frustumCulled = true; body.add(m); }
  const absorbAnchor = new THREE.Object3D();
  absorbAnchor.name = 'PomuAbsorbAnchor';
  object.add(absorbAnchor);

  // camera position in body space for the bubble ray-trace
  const _m4 = new THREE.Matrix4(), _v = new THREE.Vector3();
  mShell.onBeforeRender = (renderer, scene, camera) => {
    _m4.copy(mShell.matrixWorld).invert();
    U.uCamLocal.value.copy(_v.setFromMatrixPosition(camera.matrixWorld)).applyMatrix4(_m4);
  };

  // ---- blob shadow + caustic
  const blobMat = new THREE.ShaderMaterial({
    uniforms: { uCol: { value: C.filter.clone() }, uOpacity: { value: 0.55 }, uCaustic: { value: 0.5 }, uTime: U.uTime, uStretch: U.uStretch },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uCol; uniform float uOpacity; uniform float uCaustic; uniform float uTime;
      varying vec2 vUv;
      void main(){
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float shadow = (1.0 - smoothstep(0.15, 1.0, r)) * 0.75 + (1.0 - smoothstep(0.0, 0.62, r)) * 0.25;
        vec2 q = p * 5.0;
        float c = sin(q.x * 1.3 + uTime * 1.7 + sin(q.y * 1.1 - uTime)) * sin(q.y * 1.4 - uTime * 1.3 + sin(q.x * 0.9 + uTime * 0.7));
        c = pow(abs(c), 3.0);
        float cm = (1.0 - smoothstep(0.05, 0.55, r));
        vec3 glow = uCol * (cm * 0.35 + c * cm * 0.9) * uCaustic;
        float a = shadow * uOpacity;
        gl_FragColor = vec4(glow * 0.6, a);
      }`,
    transparent: true, depthWrite: false, premultipliedAlpha: true,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  blobMat.name = 'pomu_blob';
  const blob = new THREE.Mesh(blobGeometry(), blobMat);
  blob.renderOrder = 9; blob.castShadow = false; blob.receiveShadow = false;
  object.add(blob);

  // ---- state
  let radius = 0.05;
  const S = {
    heading: 0, headingTarget: 0, idleT: 0,
    squash: 1, squashV: 0,
    lean: new THREE.Vector2(), leanV: new THREE.Vector2(),
    stretch: new THREE.Vector2(), stretchV: new THREE.Vector2(),
    rippleAmp: 0, rippleDir: new THREE.Vector3(1, 0, 0),
    bulge: 0, bulgeT: 0, bulgeDir: new THREE.Vector3(0, 0, 1),
    ground: 1, flat: 0.1,
    prevVel: new THREE.Vector3(), acc: new THREE.Vector3(), first: true,
    expr: 'idle', exprT: 0, exprHold: 0, chompT: -1,
    blinkT: 2 + rand() * 3, blink: 0,
    eye: { open: 1, happy: 0, scale: 1, mouth: 0, smile: 0.7, blush: 0.75 },
    look: new THREE.Vector2(), fizz: 0, time: rand() * 100,
    groundY: null, height: 0,
  };
  const bub = [];
  for (let i = 0; i < N_BUBBLES; i++) {
    const tiny = i >= 6;
    bub.push({ x: (rand() - 0.5) * 1.1, y: (rand() - 0.5) * 1.1, z: (rand() - 0.5) * 1.1,
      r: tiny ? 0.012 + rand() * 0.01 : 0.03 + rand() * 0.05, sp: 0.04 + rand() * 0.08, ph: rand() * 6.28, tw: tiny });
  }

  function setRadius(r) {
    radius = Math.max(0.005, r);
    body.scale.setScalar(radius);
  }
  setRadius(radius);

  function setExpression(name, hold) {
    if (!EXPR[name]) name = 'idle';
    S.expr = name; S.exprT = 0;
    S.exprHold = hold ?? EXPR_HOLD[name] ?? 0;
    if (name === 'chomp') S.chompT = 0;
  }

  const _d = new THREE.Vector3();
  function toLocal(v, out) {   // world dir -> local (yaw only)
    const c = Math.cos(S.heading), s = Math.sin(S.heading);
    return out.set(c * v.x - s * v.z, v.y, s * v.x + c * v.z);
  }
  function jiggle(strength = 0.5, dir) {
    const k = Math.min(2.0, Math.max(0, strength));
    S.squashV -= k * 3.2;
    S.rippleAmp = Math.min(0.12, S.rippleAmp + 0.045 * k);
    if (dir && dir.lengthSq() > 1e-8) {
      toLocal(dir, _d).normalize();
      S.leanV.x += _d.x * k * 2.4; S.leanV.y += _d.z * k * 2.4;
      S.rippleDir.copy(_d);
    } else {
      S.rippleDir.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
    }
  }
  // An item was engulfed: chomp face, gulp jiggle and a bulge that fades while it dissolves inside.
  function gulp(sizeRatio = 0.3, worldDir) {
    const s = Math.min(1, Math.max(0.05, sizeRatio));
    setExpression(s > 0.25 ? 'chomp' : 'happy', s > 0.25 ? 0.6 : 0.45);
    if (s <= 0.25) S.chompT = 0;
    jiggle(0.25 + s * 1.1, worldDir);
    S.bulge = Math.max(S.bulge, 0.05 + s * 0.16);
    S.bulgeT = 0;
    if (worldDir && worldDir.lengthSq() > 1e-8) toLocal(worldDir, S.bulgeDir).normalize();
    else S.bulgeDir.set(0, 0.2, 1).normalize();
    S.fizz = Math.min(2, S.fizz + 0.6 + s);
  }
  function land(impact) {   // m/s downward
    const k = Math.min(1.6, impact / Math.max(0.6, 3 * Math.sqrt(radius)));
    S.squashV -= k * 4.5;
    S.rippleAmp = Math.min(0.1, S.rippleAmp + 0.03 * k);
    if (k > 0.9 && S.expr === 'idle') setExpression('surprised', 0.35);
  }

  const planeTmp = new THREE.Vector3();
  function setContacts(contacts, count) {
    let k = 0;
    if (contacts) {
      for (let i = 0; i < count && k < MAX_PLANES; i++) {
        const c = contacts[i];
        if (c.ny > 0.6) continue;   // floor handled by the resting-drop flatten
        const d = c.sd / radius;
        if (d >= 1.0) continue;
        toLocal(planeTmp.set(c.nx, c.ny, c.nz), planeTmp);
        planes[k].set(planeTmp.x, planeTmp.y, planeTmp.z, Math.max(0.33, d - 0.02 - 0.006 / radius));   // stay a hair off the surface (no z-fight)
        k++;
      }
    }
    for (; k < MAX_PLANES; k++) planes[k].w = 9;
  }

  // spring helper: x'' = -k (x - target) - c x'
  function spring1(x, v, target, k, c, dt) { v += (-(x - target) * k - v * c) * dt; return [x + v * dt, v]; }

  const _lv = new THREE.Vector3(), _la = new THREE.Vector3();
  /** update(dt, vel(world m/s), opts?: { grounded, groundY (world floor height under the body), contacts, count,
   *  heading (radians, overrides auto), faceTarget (Vector3 world point to look at when idle) }) */
  function update(dt, vel, opts = {}) {
    dt = Math.min(0.05, Math.max(0, dt || 0));
    S.time += dt;
    const r = radius;
    vel = vel || _lv.set(0, 0, 0);
    if (S.first) { S.prevVel.copy(vel); S.first = false; }
    // smoothed acceleration
    const ax = (vel.x - S.prevVel.x) / Math.max(dt, 1e-3), az = (vel.z - S.prevVel.z) / Math.max(dt, 1e-3), ay = (vel.y - S.prevVel.y) / Math.max(dt, 1e-3);
    const ka = 1 - Math.exp(-dt * 18);
    S.acc.x += (ax - S.acc.x) * ka; S.acc.y += (ay - S.acc.y) * ka; S.acc.z += (az - S.acc.z) * ka;
    S.prevVel.copy(vel);
    const sp = Math.hypot(vel.x, vel.z);

    // heading: face the motion; when idle a while, turn to look at the camera / target
    if (opts.heading !== undefined) S.headingTarget = opts.heading;
    else if (sp > Math.max(0.05, r * 0.6)) { S.headingTarget = Math.atan2(vel.x, vel.z); S.idleT = 0; }
    else {
      S.idleT += dt;
      if (S.idleT > 1.4 && opts.faceTarget) {
        const ft = opts.faceTarget, op = object.position;
        S.headingTarget = Math.atan2(ft.x - op.x, ft.z - op.z);
      }
    }
    let dh = S.headingTarget - S.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    const turnRate = S.idleT > 1.4 ? 3.5 : 9;
    S.heading += dh * (1 - Math.exp(-dt * turnRate));
    object.rotation.y = S.heading;

    // local velocity / acceleration
    toLocal(vel, _lv);
    toLocal(S.acc, _la);
    const grounded = opts.grounded ?? true;
    S.ground += ((grounded ? 1 : 0) - S.ground) * (1 - Math.exp(-dt * (grounded ? 18 : 6)));

    // stretch target: along local velocity, amount by speed in radii/s; airborne vertical speed stretches Y via squash
    const vr = sp / Math.max(r, 0.02);
    const eAmt = 0.24 * (1 - Math.exp(-vr / 9));
    const tx = sp > 1e-4 ? (_lv.x / sp) * eAmt : 0, tz = sp > 1e-4 ? (_lv.z / sp) * eAmt : 0;
    [S.stretch.x, S.stretchV.x] = spring1(S.stretch.x, S.stretchV.x, tx, 90, 11, dt);
    [S.stretch.y, S.stretchV.y] = spring1(S.stretch.y, S.stretchV.y, tz, 90, 11, dt);

    // lean (inertia: the top lags behind acceleration, sloshes on turns/stops)
    const la = 0.03 / Math.max(0.3, Math.sqrt(r * 20));
    let lx = -_la.x * la, lz = -_la.z * la;
    const ll = Math.hypot(lx, lz); if (ll > 0.32) { lx *= 0.32 / ll; lz *= 0.32 / ll; }
    [S.lean.x, S.leanV.x] = spring1(S.lean.x, S.leanV.x, lx, 110, 7.5, dt);
    [S.lean.y, S.leanV.y] = spring1(S.lean.y, S.leanV.y, lz, 110, 7.5, dt);

    // squash: airborne vertical speed stretches, idle breathing
    const vyr = vel.y / Math.max(r * 8, 0.4);
    const sTarget = 1 + (grounded ? 0 : THREE.MathUtils.clamp(Math.abs(vyr) * 0.12, 0, 0.22));
    [S.squash, S.squashV] = spring1(S.squash, S.squashV, sTarget, 170, 6.5, dt);
    S.squash = THREE.MathUtils.clamp(S.squash, 0.55, 1.5);
    S.rippleAmp *= Math.exp(-dt * 3.2);
    S.bulgeT += dt;
    S.bulge *= Math.exp(-dt * (S.bulgeT < 0.35 ? 0.4 : 3.0));
    S.fizz *= Math.exp(-dt * 1.6);
    const breath = 0.014 * Math.sin(S.time * 2.3) * (1 - Math.min(1, vr / 4));
    S.flat += ((grounded ? 0.13 : 0.0) - S.flat) * (1 - Math.exp(-dt * 8));

    // expressions
    S.exprT += dt;
    if (S.exprHold > 0 && S.exprT > S.exprHold && S.expr !== 'idle') { S.expr = 'idle'; S.exprHold = 0; }
    const E = EXPR[S.expr];
    const ke = 1 - Math.exp(-dt * 16);
    const eye = S.eye;
    eye.happy += (E.happy - eye.happy) * ke;
    eye.scale += (E.scale - eye.scale) * (1 - Math.exp(-dt * 22));
    eye.smile += (E.smile - eye.smile) * ke;
    eye.blush += (E.blush - eye.blush) * ke * 0.5;
    let mouthT = E.mouth;
    if (S.chompT >= 0) {               // chomp-chomp: mouth opens wide, snaps shut, gulps twice
      S.chompT += dt;
      const t = S.chompT;
      mouthT = t < 0.08 ? t / 0.08 : t < 0.16 ? 1 - (t - 0.08) / 0.08 : t < 0.26 ? 0.55 * Math.sin((t - 0.16) / 0.1 * Math.PI) : 0;
      if (t > 0.4) S.chompT = -1;
    }
    eye.mouth += (mouthT - eye.mouth) * (1 - Math.exp(-dt * 40));
    // blink
    S.blinkT -= dt;
    if (S.blinkT <= 0) { S.blink = 0.14; S.blinkT = 2.2 + rand() * 3.5; if (rand() < 0.2) S.blinkT = 0.25; }
    let openT = E.open;
    if (S.blink > 0) { S.blink -= dt; openT = 0; }
    eye.open += (openT - eye.open) * (1 - Math.exp(-dt * (openT < eye.open ? 45 : 20)));
    // eyes look toward the turn / motion
    const lookX = THREE.MathUtils.clamp(-_la.x * 0.02 + (sp > 1e-3 ? _lv.x / (sp + r * 4) : 0), -1, 1);
    const lookY = THREE.MathUtils.clamp(vel.y * 0.15, -0.6, 0.6);
    S.look.x += (lookX - S.look.x) * (1 - Math.exp(-dt * 6));
    S.look.y += (lookY - S.look.y) * (1 - Math.exp(-dt * 6));

    // bubbles drift up and wrap, wobble with the body
    for (let i = 0; i < N_BUBBLES; i++) {
      const b = bub[i];
      b.y += b.sp * dt * (1 + S.fizz * 2);
      b.x += Math.sin(S.time * 0.9 + b.ph) * 0.02 * dt;
      if (b.y > 0.7) { b.y = -0.75; b.x = (rand() - 0.5) * 1.0; b.z = (rand() - 0.5) * 1.0; }
      const lim = Math.hypot(b.x, b.y, b.z);
      const sc = lim > 0.78 ? 0.78 / lim : 1;
      let rr = b.r;
      if (b.tw) rr *= 0.6 + 0.6 * Math.max(0, Math.sin(S.time * 3.1 + b.ph * 3));
      bubbles[i].set(b.x * sc - S.lean.x * 0.3, b.y * sc, b.z * sc - S.lean.y * 0.3, rr * (1 + S.fizz * 0.15));
    }

    // uniforms
    U.uTime.value = S.time;
    U.uSquash.value = S.squash;
    U.uStretch.value.set(S.stretch.x, 0, S.stretch.y);
    U.uLean.value.set(S.lean.x, 0, S.lean.y);
    U.uBulge.value.set(S.bulgeDir.x, S.bulgeDir.y, S.bulgeDir.z, S.bulge);
    U.uRipple.value.set(S.rippleDir.x, S.rippleDir.y, S.rippleDir.z, S.rippleAmp);
    U.uRipplePhase.value += dt * 17;
    U.uGround.value = S.ground;
    U.uFlat.value = S.flat;
    U.uBreath.value = breath;
    U.uEyeOpen.value = eye.open; U.uEyeHappy.value = eye.happy; U.uEyeScale.value = eye.scale;
    U.uMouthOpen.value = eye.mouth; U.uMouthSmile.value = eye.smile; U.uBlush.value = eye.blush;
    U.uLook.value.copy(S.look);
    U.uFizz.value = S.fizz;
    if (opts.contacts !== undefined) setContacts(opts.contacts, opts.count ?? (opts.contacts ? opts.contacts.length : 0));

    // engulfed items slosh with the jelly (anchor = visual body centre)
    absorbAnchor.position.set(-S.lean.x * 0.25 * r, (-S.flat * S.ground * 0.7 + (S.squash - 1) * 0.4) * r, -S.lean.y * 0.25 * r);

    // blob shadow on the floor under the body
    const gy = opts.groundY ?? (object.position.y - r);
    const hAbove = Math.max(0, object.position.y - r - gy);
    S.height = hAbove;
    const fade = Math.exp(-hAbove / Math.max(0.15, r * 3));
    blob.position.set(0, gy - object.position.y + 0.004 + r * 0.002, 0);
    const spread = 2.3 * r * (1 + S.flat * 0.8) * (1 + hAbove / Math.max(0.2, r * 4) * 0.4);
    blob.scale.set(spread * (1 + Math.abs(S.stretch.x) * 0.8), 1, spread * (1 + Math.abs(S.stretch.y) * 0.8));
    blobMat.uniforms.uOpacity.value = 0.5 * fade;
    blobMat.uniforms.uCaustic.value = 0.55 * fade;
    blob.visible = fade > 0.02;

    // environment: borrow the shared env map from the material library once lighting has published it
    if (!shell.envMap) { const src = mat('mirror'); if (src.envMap) { shell.envMap = src.envMap; shell.needsUpdate = true; } }
  }

  return {
    object, absorbAnchor, body,
    meshes: [mBack, mFilt, mShell, blob],
    get radius() { return radius; },
    get heading() { return S.heading; },
    set heading(h) { S.heading = S.headingTarget = h; object.rotation.y = h; },
    get expression() { return S.expr; },
    setRadius, setExpression, update, jiggle, gulp, land, setContacts,
    setEnvMap(map) { shell.envMap = map; shell.needsUpdate = true; },
    setColor(c) {
      const D = deriveColors(c);
      shell.color.copy(D.milk); U.uDeep.value.copy(D.deep); U.uRimCol.value.copy(D.rim);
      backMat.uniforms.uFilter.value.copy(D.filter); frontFilterMat.uniforms.uFilter.value.copy(D.filter);
      blobMat.uniforms.uCol.value.copy(D.filter);
      if (shell.sheenColor) shell.sheenColor.copy(D.rim);
    },
    dispose() { backMat.dispose(); frontFilterMat.dispose(); shell.dispose(); blobMat.dispose(); },
  };
}
