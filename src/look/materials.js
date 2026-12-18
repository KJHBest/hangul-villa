// Procedural PBR material library  [lookdev]
// Every surface in the villa is built from maps generated here at load (no image files): albedo modulators, packed
// AO/roughness maps and normal maps derived from physical height fields (meters), all tileable and seeded.
// UVs are in meters (1 UV unit = 1 m); each texture family knows its physical tile size.
//
// API (GAME.md): mat(key, overrides) -> shared material · setEnvironment(envMap) · MATERIAL_KEYS
// Extras (lookdev-owned, optional for callers):
//   setMaterialQuality(Q)      pick the tier explicitly (otherwise detected like main.js: ?q=, localStorage, UA)
//   applyProbes(material)      give a non-mat() MeshStandard/Physical material (e.g. Pomu) the per-room box-projected probes
//   setProbes(probeData)       lighting.js hands over the probe atlas (per-fragment room selection + box projection)
//   updateMaterials(dt)        animated uniforms (pool water, caustics); lighting.update() calls it
//   materialTime               shared { value: seconds } uniform
import * as THREE from '../../lib/three/build/three.module.js';
import { QUALITY, SUN } from '../config.js';
import { generateFamily, familyInfo, familySize, makeField, FN } from './texgen.js';

// ============================================================================ quality
let Q = null;
function detectQ() {
  let name = 'high';
  try {
    const p = new URLSearchParams(location.search).get('q');
    const s = (() => { try { return localStorage.getItem('pcv-quality'); } catch (e) { return null; } })();
    const ua = navigator.userAgent || '';
    const iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
    if (p && QUALITY[p]) name = p;
    else if (s && QUALITY[s]) name = s;
    else if (iPad) name = 'medium';
    else if (/iPhone|iPod|Android|Mobile/i.test(ua)) name = 'low';
  } catch (e) { /* non-browser */ }
  return QUALITY[name];
}
function getQ() { if (!Q) Q = detectQ(); return Q; }
/** Optional: set the quality tier before the first mat() call (later calls only affect new materials). */
export function setMaterialQuality(q) { Q = q; }

// ---------------------------------------------------------------------------- texture cache (+ worker pool)
// family(name) returns full-size textures immediately (flat placeholder = the key colour) and fills them from a small
// pool of module workers (texgen-worker.js); without workers they are generated synchronously.
const famCache = new Map();
let pending = 0, readyWaiters = [];
function makeTex(data, size, srgb) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = getQ().name === 'low' ? 2 : 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}
function flat(size, r, g, b) {
  const d = new Uint8Array(size * size * 4);
  for (let i = 0; i < d.length; i += 4) { d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; }
  return d;
}
let pool = null, rr = 0;
function workers() {
  if (pool !== null) return pool;
  pool = [];
  try {
    if (typeof Worker === 'undefined' || /[?&]texgen=sync/.test(location.search)) return pool;
    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./texgen-worker.js', import.meta.url), { type: 'module' });
      w.jobs = new Map();
      w.onmessage = (e) => { const job = w.jobs.get(e.data.id); if (job) { w.jobs.delete(e.data.id); job(e.data); } };
      w.onerror = (e) => { console.warn('[materials] texgen worker failed, generating on the main thread', e.message || e); fallbackAll(w); };
      pool.push(w);
    }
  } catch (e) { pool = []; }
  return pool;
}
function fallbackAll(w) {
  const i = pool.indexOf(w); if (i >= 0) pool.splice(i, 1);
  for (const [id, job] of w.jobs) job(null);
  w.jobs.clear();
}
let jobId = 0;
function apply(f, r) {
  if (r.alb && f.map) { f.map.image.data = r.alb; f.map.needsUpdate = true; }
  if (r.nrm && f.normal) { f.normal.image.data = r.nrm; f.normal.needsUpdate = true; }
  if (r.orm && f.orm) { f.orm.image.data = r.orm; f.orm.needsUpdate = true; }
  f.norm.set(r.norm[0], r.norm[1], r.norm[2]);
  f.ms = r.ms; f.ready = true;
}
function done() { if (--pending === 0) { const w = readyWaiters; readyWaiters = []; w.forEach((fn) => fn()); } }
function family(name) {
  let f = famCache.get(name);
  if (f) return f;
  const q = getQ(), info = familyInfo(name), size = familySize(name, q.textureSize);
  const full = q.name !== 'low';
  f = { size, tile: info.tile, map: null, orm: null, normal: null, norm: new THREE.Vector3(1, 1, 1), ms: 0, ready: false };
  if (!info.normalOnly) f.map = makeTex(flat(size, 188, 188, 188), size, true);
  if (full || info.normalOnly) {
    f.normal = makeTex(flat(size, 128, 128, 255), size, false);
    if (!info.normalOnly) f.orm = makeTex(flat(size, 255, 128, 0), size, false);
  }
  for (const t of [f.map, f.orm, f.normal]) if (t) t.repeat.set(1 / info.tile[0], 1 / info.tile[1]);
  famCache.set(name, f);
  const P = workers();
  if (!P.length) { apply(f, generateFamily(name, size, full)); return f; }
  pending++;
  const w = P[rr++ % P.length], id = ++jobId;
  w.jobs.set(id, (r) => { if (r && !r.error) apply(f, r); else { apply(f, generateFamily(name, size, full)); } done(); });
  w.postMessage({ id, name, size, full });
  return f;
}
/** Resolves once every procedural texture requested so far has been generated (textures start as flat placeholders). */
export function materialsReady() { return pending === 0 ? Promise.resolve() : new Promise((r) => readyWaiters.push(r)); }
let noiseTex = null;
function getNoiseTex() {   // shared tileable RGBA noise (macro variation, caustics)
  if (noiseTex) return noiseTex;
  const N1 = makeField(1103, 4, 6), N2 = makeField(2207, 8, 5), N3 = makeField(3301, 16, 4), N4 = makeField(4409, 32, 3, 0.6);
  const d = new Uint8Array(FN * FN * 4);
  for (let i = 0; i < FN * FN; i++) { d[i * 4] = N1[i] * 255; d[i * 4 + 1] = N2[i] * 255; d[i * 4 + 2] = N3[i] * 255; d[i * 4 + 3] = N4[i] * 255; }
  noiseTex = new THREE.DataTexture(d, FN, FN, THREE.RGBAFormat, THREE.UnsignedByteType);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true;
  noiseTex.needsUpdate = true;
  return noiseTex;
}
/** The shared tileable noise texture (R,G,B,A = four fBm fields, 256²) — handy for other modules' shaders. */
export function noiseTexture() { return getNoiseTex(); }

// ============================================================================ keys
// fam: texture family · ns: normal strength · ct: albedo contrast · mac: macro (non-repeating) variation · ao: use cavity AO
// phys: MeshPhysicalMaterial extras (only when Q.physicalMaterials) · fx: shader features
const KEYS = {
  // floors
  floor_oak:          { color: 0xb89c80, roughness: 0.42, fam: 'oakFloor', ns: 1, mac: 0.18, ao: 1 },
  floor_marble:       { color: 0xebe7e0, roughness: 0.12, fam: 'marbleFloor', ns: 1, mac: 0.06, ao: 1 },
  floor_terrazzo:     { color: 0xd9d2c7, roughness: 0.3, fam: 'terrazzo', ns: 1, mac: 0.06 },
  floor_tile_bath:    { color: 0xd3cdc4, roughness: 0.22, fam: 'tileFloor', ns: 1, mac: 0.05, ao: 1 },
  floor_carpet:       { color: 0xb9ab98, roughness: 0.95, fam: 'carpet', ns: 1, mac: 0.08, ao: 1, phys: { sheen: 0.6, sheenRoughness: 0.7 } },
  // walls / ceilings
  wall_plaster:       { color: 0xf1ede6, roughness: 0.88, fam: 'plaster', ns: 1, mac: 0.05 },
  wall_plaster_warm:  { color: 0xe8dccb, roughness: 0.88, fam: 'plaster', ns: 1, mac: 0.06 },
  wall_concrete:      { color: 0xb6b2ab, roughness: 0.8, fam: 'concrete', ns: 1, mac: 0.1, ao: 1 },
  wall_wood_slat:     { color: 0x7a5236, roughness: 0.55, fam: 'slats', ns: 1, mac: 0.06, ao: 1 },
  wall_tile_bath:     { color: 0xe2dbd0, roughness: 0.12, fam: 'tileWall', ns: 1, ao: 1, phys: { clearcoat: 0.6, clearcoatRoughness: 0.08 } },
  wall_stone:         { color: 0xc9b597, roughness: 0.7, fam: 'travertine', ns: 1, mac: 0.08, ao: 1 },
  ceiling_plaster:    { color: 0xf4f1ec, roughness: 0.95, fam: 'plaster', ns: 0.6 },
  ceiling_wood:       { color: 0xa47b55, roughness: 0.6, fam: 'ceilWood', ns: 1, mac: 0.08, ao: 1 },
  // architecture details
  frame_black:        { color: 0x1c1c1e, roughness: 0.42, metalness: 0.6, fam: 'peel', ns: 1 },
  glass_clear:        { color: 0x010202, roughness: 0.03, opacity: 0.04, fx: { glass: 1 }, noShadow: 1 },
  glass_frosted:      { color: 0xeef1f2, roughness: 0.4, transparent: true, opacity: 0.6, noShadow: 1, depthWrite: false },
  stone_travertine:   { color: 0xd8c7ad, roughness: 0.62, fam: 'travertine', ns: 1, mac: 0.08, ao: 1 },
  door_wood:          { color: 0x8b6a4b, roughness: 0.5, fam: 'woodGrain', ns: 1 },
  skirting:           { color: 0xeeeae3, roughness: 0.5, fam: 'peel', ns: 0.5 },
  // wood / metal / stone for furniture
  wood_walnut:        { color: 0x5b3a26, roughness: 0.45, fam: 'woodGrain', ns: 1, ct: 1.2 },
  wood_oak:           { color: 0xa47b55, roughness: 0.5, fam: 'woodGrain', ns: 1 },
  wood_white_oak:     { color: 0xc8ab86, roughness: 0.5, fam: 'woodGrain', ns: 1, ct: 0.8 },
  wood_painted_white: { color: 0xf2efe9, roughness: 0.38, fam: 'woodGrain', ns: 0.35, ct: 0.08 },
  wood_black:         { color: 0x232120, roughness: 0.5, fam: 'woodGrain', ns: 0.8, ct: 0.6 },
  metal_brass:        { color: 0xd9b56e, roughness: 0.3, metalness: 1, fam: 'brushed', ns: 1, ct: 0.6 },
  metal_black:        { color: 0x1d1d1f, roughness: 0.42, metalness: 0.85, fam: 'brushed', ns: 1, ct: 0.5 },
  metal_chrome:       { color: 0xe4e4e4, roughness: 0.06, metalness: 1 },
  metal_steel:        { color: 0xbcbcbc, roughness: 0.28, metalness: 1, fam: 'brushed', ns: 1, ct: 0.5 },
  marble_white:       { color: 0xeeeae4, roughness: 0.12, fam: 'marble', ns: 1, phys: { clearcoat: 0.4, clearcoatRoughness: 0.06 } },
  marble_black:       { color: 0x1e1d1d, roughness: 0.12, fam: 'marbleBlack', ns: 1, phys: { clearcoat: 0.4, clearcoatRoughness: 0.06 } },
  quartz_counter:     { color: 0xeae7e1, roughness: 0.18, fam: 'marble', ns: 0.5, ct: 0.35 },
  terrazzo:           { color: 0xd8cfc3, roughness: 0.3, fam: 'terrazzo', ns: 1 },
  ceramic_white:      { color: 0xf5f5f3, roughness: 0.15, fam: 'glaze', ns: 1, ct: 0.3, phys: { clearcoat: 1, clearcoatRoughness: 0.04 } },
  ceramic_glaze:      { color: 0x6f8f8a, roughness: 0.2, fam: 'glaze', ns: 1, ct: 1.3, phys: { clearcoat: 1, clearcoatRoughness: 0.05 } },
  // soft goods
  fabric_linen:       { color: 0xd9cfc0, roughness: 0.92, fam: 'linen', ns: 1, phys: { sheen: 0.5, sheenRoughness: 0.6, sheenTint: 0.9 } },
  fabric_boucle:      { color: 0xece6da, roughness: 1.0, fam: 'boucle', ns: 1, phys: { sheen: 0.6, sheenRoughness: 0.8, sheenTint: 1 } },
  fabric_velvet:      { color: 0x2f5446, roughness: 0.75, fam: 'velvet', ns: 0.6, phys: { sheen: 1, sheenRoughness: 0.32, sheenTint: 2.6 } },
  fabric_cotton:      { color: 0xf4f2ee, roughness: 0.92, fam: 'cotton', ns: 0.7, phys: { sheen: 0.35, sheenRoughness: 0.6, sheenTint: 1 } },
  fabric_wool:        { color: 0x8d8880, roughness: 1.0, fam: 'wool', ns: 1, phys: { sheen: 0.7, sheenRoughness: 0.7, sheenTint: 1.3 } },
  leather_cognac:     { color: 0x8a4f2a, roughness: 0.48, fam: 'leather', ns: 1, phys: { clearcoat: 0.25, clearcoatRoughness: 0.35 } },
  leather_black:      { color: 0x1b1a19, roughness: 0.45, fam: 'leather', ns: 1, phys: { clearcoat: 0.25, clearcoatRoughness: 0.35 } },
  rug_wool:           { color: 0xc9bca8, roughness: 1.0, fam: 'rugPile', ns: 1, ao: 1, phys: { sheen: 0.6, sheenRoughness: 0.75, sheenTint: 1.1 } },
  rattan:             { color: 0xb08850, roughness: 0.75, fam: 'rattan', ns: 1, ao: 1 },
  paper:              { color: 0xf0ece2, roughness: 0.9, fam: 'paper', ns: 1 },
  cardboard:          { color: 0xb38b5c, roughness: 0.9, fam: 'cardboard', ns: 1 },
  plastic:            { color: 0xffffff, roughness: 0.35 },
  plastic_glossy:     { color: 0xffffff, roughness: 0.12, phys: { clearcoat: 0.6, clearcoatRoughness: 0.08 } },
  rubber:             { color: 0x222222, roughness: 0.8, fam: 'peel', ns: 1.5 },
  // plants
  plant_leaf:         { color: 0x3f6b3a, roughness: 0.55, side: THREE.DoubleSide, fam: 'leaf', ns: 1, fx: { translucent: 0.45 } },
  plant_pot:          { color: 0xb59d84, roughness: 0.85, fam: 'concrete', ns: 0.6, ct: 0.7 },
  soil:               { color: 0x3b2b20, roughness: 1.0, fam: 'soil', ns: 1 },
  // emissive / screens / mirrors / water
  lamp_shade:         { color: 0xfff2dc, roughness: 0.9, emissive: 0xffd9a0, emissiveIntensity: 1.5, fam: 'linen', ns: 0.6 },
  bulb_warm:          { color: 0xffffff, emissive: 0xffc985, emissiveIntensity: 6 },
  led_strip:          { color: 0xffffff, emissive: 0xffd1a0, emissiveIntensity: 4 },
  screen_off:         { color: 0x0a0a0c, roughness: 0.08, metalness: 0.2, phys: { clearcoat: 1, clearcoatRoughness: 0.02 } },
  screen_on:          { color: 0x0a0a0c, roughness: 0.1, emissive: 0x6080c0, emissiveIntensity: 1.2 },
  mirror:             { color: 0xf4f4f2, roughness: 0.0, metalness: 1 },
  water_pool:         { color: 0x0b4f60, roughness: 0.04, opacity: 0.32, fam: 'water', ns: 0.7, fx: { glass: 1, water: 1 }, noShadow: 1 },
  // outside
  deck_teak:          { color: 0x7d5e42, roughness: 0.65, fam: 'deckTeak', ns: 1, mac: 0.12, ao: 1 },
  pool_tile:          { color: 0x6cc0d2, roughness: 0.2, fam: 'poolMosaic', ns: 1, ao: 1, fx: { caustic: 1 } },
  garden_grass:       { color: 0x5b7f3a, roughness: 0.95, fam: 'grass', ns: 1, mac: 0.25, ao: 1, fx: { terrain: 1, haze: 1 } },
  // old town stage (src/house/oldtown.js): tinted per house / per roof through vertex colours (furniture builder)
  stucco:             { color: 0xf1ede6, roughness: 0.9, fam: 'plaster', ns: 1.2, mac: 0.1 },
  cobble:             { color: 0xb5ab9c, roughness: 0.84, fam: 'cobble', ns: 1, mac: 0.14, ao: 1 },
  roof_tile:          { color: 0xb65a3c, roughness: 0.78, fam: 'roofTile', ns: 1, mac: 0.12, ao: 1 },
  // ---- extras (lookdev additions; not in the lead's original list)
  contact_shadow:     { basic: 1 },   // unlit black, vertex alpha, no depth write (furniture contact shadows)
  plant_leaf_card:    { color: 0x46733d, roughness: 0.55, side: THREE.DoubleSide, fx: { translucent: 0.5, leafCard: 1 } },  // leaf cut-out on 0..1 UVs (alphaTest)
};
export const MATERIAL_KEYS = Object.keys(KEYS);

// ============================================================================ shared shader state
export const materialTime = { value: 0 };
const MAXP = 16, LEVELS = 6;
export const PROBE_LEVELS = LEVELS, PROBE_MAX = MAXP;
const PROBES = {
  active: false,
  uniforms: {
    pcvAtlas: { value: null },
    pcvAtlasInv: { value: new THREE.Vector2(1, 1) },
    pcvCount: { value: 0 },
    pcvBMin: { value: Array.from({ length: MAXP }, () => new THREE.Vector3()) },
    pcvBMax: { value: Array.from({ length: MAXP }, () => new THREE.Vector3()) },
    pcvPos: { value: Array.from({ length: MAXP }, () => new THREE.Vector3()) },
    pcvTile: { value: Array.from({ length: MAXP }, () => new THREE.Vector4()) },
    pcvLvl: { value: Array.from({ length: LEVELS }, () => new THREE.Vector2()) },
    pcvIntensity: { value: new THREE.Vector2(1, 1) },
  },
};
const SHARED = {
  pcvTime: materialTime,
  pcvNoise: { value: null },
  pcvSunCol: { value: new THREE.Vector3(SUN.color.r, SUN.color.g, SUN.color.b).multiplyScalar(SUN.intensity) },
};

const PROBE_PARS = /* glsl */`
#ifdef PCV_PROBES
uniform sampler2D pcvAtlas;
uniform vec2 pcvAtlasInv;
uniform int pcvCount;
uniform vec3 pcvBMin[ ${MAXP} ];
uniform vec3 pcvBMax[ ${MAXP} ];
uniform vec3 pcvPos[ ${MAXP} ];
uniform vec4 pcvTile[ ${MAXP} ];
uniform vec2 pcvLvl[ ${LEVELS} ];
uniform vec2 pcvIntensity;
vec2 pcvOct( vec3 n ) {
  n /= ( abs( n.x ) + abs( n.y ) + abs( n.z ) );
  vec2 p = n.xz;
  if ( n.y < 0.0 ) p = ( 1.0 - abs( n.zx ) ) * vec2( n.x >= 0.0 ? 1.0 : -1.0, n.z >= 0.0 ? 1.0 : -1.0 );
  return p * 0.5 + 0.5;
}
int pcvSelect( vec3 p ) {
  for ( int i = 0; i < ${MAXP}; i ++ ) {
    if ( i >= pcvCount ) break;
    vec3 a = pcvBMin[ i ], b = pcvBMax[ i ];
    if ( p.x >= a.x && p.y >= a.y && p.z >= a.z && p.x <= b.x && p.y <= b.y && p.z <= b.z ) return i;
  }
  return pcvCount - 1;
}
vec3 pcvProject( vec3 R, vec3 p, int i ) {
  vec4 t = pcvTile[ i ];
  if ( t.z > 0.5 ) return R;
  vec3 a = pcvBMin[ i ], b = pcvBMax[ i ];
  p = clamp( p, a + 0.02, b - 0.02 );
  vec3 Rs = R;
  if ( abs( Rs.x ) < 1e-4 ) Rs.x = 1e-4;
  if ( abs( Rs.y ) < 1e-4 ) Rs.y = 1e-4;
  if ( abs( Rs.z ) < 1e-4 ) Rs.z = 1e-4;
  vec3 tf = max( ( b - p ) / Rs, ( a - p ) / Rs );
  float d = min( min( tf.x, tf.y ), tf.z );
  return normalize( p + R * d - pcvPos[ i ] );
}
vec3 pcvTap( vec3 dir, int i, int k ) {
  vec2 lv = pcvLvl[ k ];
  vec2 o = clamp( pcvOct( dir ) * lv.y, vec2( 0.5 ), vec2( lv.y - 0.5 ) );
  return textureLod( pcvAtlas, ( pcvTile[ i ].xy + vec2( lv.x, 0.0 ) + o ) * pcvAtlasInv, 0.0 ).rgb;
}
vec3 pcvSample( vec3 dir, float rough, int i ) {
  float f = clamp( rough * ( 2.0 - rough ), 0.0, 1.0 ) * float( ${LEVELS - 1} );
  int k0 = int( floor( f ) );
  int k1 = min( k0 + 1, ${LEVELS - 1} );
  return mix( pcvTap( dir, i, k0 ), pcvTap( dir, i, k1 ), f - float( k0 ) );
}
#endif
`;
const PROBE_APPLY = /* glsl */`
#ifdef PCV_PROBES
{
  vec3 pcvNw = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
  vec3 pcvVw = normalize( cameraPosition - pcvWPos );
  int pcvI = pcvSelect( pcvWPos );
  #if defined( RE_IndirectDiffuse )
    iblIrradiance += PI * pcvSample( pcvProject( pcvNw, pcvWPos, pcvI ), 1.0, pcvI ) * pcvIntensity.y;
  #endif
  #if defined( RE_IndirectSpecular )
    vec3 pcvR = reflect( - pcvVw, pcvNw );
    pcvR = normalize( mix( pcvR, pcvNw, pow4( material.roughness ) ) );
    radiance += pcvSample( pcvProject( pcvR, pcvWPos, pcvI ), material.roughness, pcvI ) * ( pcvIntensity.x * pcvTile[ pcvI ].w );
    #ifdef USE_CLEARCOAT
      vec3 pcvCN = transformNormalByInverseViewMatrix( geometryClearcoatNormal, viewMatrix );
      clearcoatRadiance += pcvSample( pcvProject( reflect( - pcvVw, pcvCN ), pcvWPos, pcvI ), material.clearcoatRoughness, pcvI ) * ( pcvIntensity.x * pcvTile[ pcvI ].w );
    #endif
  #endif
}
#endif
`;
const WPOS_VERT = /* glsl */`
{
  vec4 pcvW4 = vec4( transformed, 1.0 );
  #ifdef USE_BATCHING
    pcvW4 = batchingMatrix * pcvW4;
  #endif
  #ifdef USE_INSTANCING
    pcvW4 = instanceMatrix * pcvW4;
  #endif
  pcvWPos = ( modelMatrix * pcvW4 ).xyz;
}
`;
const FX_PARS = /* glsl */`
varying vec3 pcvWPos;
uniform float pcvTime;
uniform sampler2D pcvNoise;
uniform vec3 pcvSunCol;
#ifdef PCV_MOD
  uniform vec3 pcvMapNorm;
  uniform float pcvContrast;
  uniform float pcvMacro;
#endif
#ifdef PCV_TRANSLUCENT
  uniform float pcvTrans;
#endif
#ifdef PCV_CAUSTIC
float pcvCaustic( vec2 p, float t ) {
  vec2 a = p * 0.55 + vec2( t * 0.031, t * 0.017 );
  vec2 b = p * 0.71 + vec2( - t * 0.023, t * 0.029 );
  float n1 = texture2D( pcvNoise, a ).g, n2 = texture2D( pcvNoise, b + n1 * 0.06 ).g;
  float r1 = 1.0 - abs( n1 * 2.0 - 1.0 ), r2 = 1.0 - abs( n2 * 2.0 - 1.0 );
  return pow( r1 * r2, 5.0 ) * 2.2 + pow( max( r1, r2 ), 12.0 ) * 0.5;
}
#endif
`;
const MAP_FRAG = /* glsl */`
#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  #ifdef PCV_MOD
    diffuseColor.rgb *= max( mix( vec3( 1.0 ), sampledDiffuseColor.rgb * pcvMapNorm, pcvContrast ), vec3( 0.0 ) );
    if ( pcvMacro > 0.0 ) {
      vec2 mp = pcvWPos.xz + pcvWPos.yy * vec2( 0.37, 0.61 );
      float mac = texture2D( pcvNoise, mp * 0.045 ).r * 0.65 + texture2D( pcvNoise, mp * 0.13 + 0.5 ).g * 0.35;
      diffuseColor.rgb *= 1.0 + ( mac - 0.5 ) * 2.0 * pcvMacro;
    }
  #else
    diffuseColor *= sampledDiffuseColor;
  #endif
  #ifdef PCV_TERRAIN
  {
    // garden + hills: mown lawn near the villa (stripes), wild coastal scrub on the slopes (dry grass, olive, dark bush clumps)
    vec2 tw = pcvWPos.xz;
    float t1 = texture2D( pcvNoise, tw * 0.011 ).r, t2 = texture2D( pcvNoise, tw * 0.043 + 0.31 ).g;
    float t3 = texture2D( pcvNoise, tw * 0.17 + 0.67 ).b, t4 = texture2D( pcvNoise, tw * 0.83 ).a;
    float wild = clamp( smoothstep( 0.6, 3.5, pcvWPos.y + ( t1 - 0.5 ) * 2.0 ) + smoothstep( 24.0, 40.0, length( tw * vec2( 0.85, 1.0 ) ) ) + smoothstep( -3.0, -9.0, pcvWPos.y ), 0.0, 1.0 );
    vec3 lawn = vec3( 0.105, 0.17, 0.05 ) * ( 0.8 + 0.4 * t3 ) * ( 0.94 + 0.06 * step( 0.5, fract( tw.x * 0.36 ) ) );
    lawn = mix( lawn, vec3( 0.2, 0.2, 0.07 ), smoothstep( 0.62, 0.8, t2 ) * 0.5 );          // sun-bleached patches
    vec3 wildC = mix( vec3( 0.36, 0.27, 0.13 ), vec3( 0.13, 0.15, 0.06 ), smoothstep( 0.38, 0.62, t2 ) );
    wildC = mix( wildC, vec3( 0.045, 0.065, 0.03 ), smoothstep( 0.5, 0.66, t3 * 0.55 + t1 * 0.45 ) );   // dark bush clumps
    diffuseColor.rgb = mix( lawn, wildC, wild ) * ( 0.8 + 0.4 * t4 ) * mix( vec3( 1.0 ), sampledDiffuseColor.rgb * pcvMapNorm, 0.35 );
  }
  #endif
#endif
#ifdef PCV_LEAFCARD
  {
    vec2 lc = vUv * 2.0 - 1.0;
    float w = 0.62 * sin( 3.14159 * clamp( vUv.y, 0.0, 1.0 ) ) * ( 1.0 - 0.25 * vUv.y );
    float edge = abs( lc.x ) - w;
    float midrib = 1.0 - smoothstep( 0.0, 0.035, abs( lc.x ) );
    float veins = 1.0 - smoothstep( 0.0, 0.05, abs( fract( vUv.y * 7.0 - abs( lc.x ) * 1.6 ) - 0.5 ) );
    diffuseColor.rgb *= 1.0 + 0.35 * midrib + 0.12 * veins * ( 1.0 - midrib ) - 0.12 * smoothstep( -0.25, 0.0, edge );
    diffuseColor.a = edge < 0.0 ? 1.0 : 0.0;
  }
#endif
`;

function injectCommon(shader, m) {
  Object.assign(shader.uniforms, SHARED, m.userData.pcvU);
  if (PROBES.active) Object.assign(shader.uniforms, PROBES.uniforms);
  const fx = m.userData.pcvFx;
  shader.vertexShader = 'varying vec3 pcvWPos;\n' + shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n' + WPOS_VERT);
  let fs = shader.fragmentShader;
  fs = fs.replace('#include <common>', '#include <common>\n' + FX_PARS);
  fs = fs.replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + PROBE_PARS);
  fs = fs.replace('#include <map_fragment>', MAP_FRAG);
  if (fx.water) {
    fs = fs.replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(
      'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
      `vec3 mapN = ( texture2D( normalMap, vNormalMapUv + vec2( pcvTime * 0.011, pcvTime * 0.006 ) ).xyz
                  + texture2D( normalMap, vNormalMapUv * 1.73 + vec2( - pcvTime * 0.008, pcvTime * 0.013 ) ).xyz ) - 1.0;`));
  }
  if (fx.translucent) {
    fs = fs.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replaceAll(
      'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );',
      `RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
       reflectedLight.directDiffuse += diffuseColor.rgb * vec3( 1.0, 1.08, 0.6 ) * directLight.color * saturate( dot( - geometryNormal, directLight.direction ) ) * pcvTrans;`));
  }
  fs = fs.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + PROBE_APPLY);
  if (fx.caustic) {
    fs = fs.replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
  if ( pcvWPos.y < -0.12 ) {
    float cdepth = clamp( -pcvWPos.y, 0.0, 2.0 );
    float cny = abs( transformNormalByInverseViewMatrix( geometryNormal, viewMatrix ).y );
    float c = pcvCaustic( pcvWPos.xz + pcvWPos.yy * vec2( 1.1, 0.8 ), pcvTime ) * mix( 0.35, 1.0, cny );
    reflectedLight.directDiffuse += diffuseColor.rgb * pcvSunCol * c * 0.22 * ( 1.0 - 0.3 * cdepth );
    reflectedLight.indirectDiffuse *= vec3( 0.82, 0.97, 1.03 );
  }`);
  }
  if (fx.haze) {
    fs = fs.replace('#include <fog_fragment>', /* glsl */`#include <fog_fragment>
  {
    float hd = length( pcvWPos - cameraPosition );
    vec3 hz = mix( vec3( 0.55, 0.42, 0.42 ), vec3( 1.25, 0.72, 0.38 ), clamp( dot( normalize( ( pcvWPos - cameraPosition ).xz ), normalize( vec2( -0.93, 0.37 ) ) ) * 0.5 + 0.5, 0.0, 1.0 ) );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, hz, ( 1.0 - exp( - max( hd - 20.0, 0.0 ) / 190.0 ) ) * 0.75 );
  }`);
  }
  if (fx.glass) {
    fs = fs.replace('#include <premultiplied_alpha_fragment>', /* glsl */`
  {
    float pcvNV = abs( dot( normalize( normal ), normalize( vViewPosition ) ) );
    float pcvF = pow( 1.0 - pcvNV, 5.0 );
    gl_FragColor.a = clamp( opacity + ( 1.0 - opacity ) * pcvF, 0.0, 1.0 );
  }`);
  }
  shader.fragmentShader = fs;
}
function onBeforeCompileAll(shader) { injectCommon(shader, this); }   // `this` is the material

// ============================================================================ material factory
const cache = new Map();
const warned = new Set();
let envMap = null;
function isColorProp(k) { return k === 'color' || k === 'emissive' || k === 'sheenColor' || k === 'specularColor' || k === 'attenuationColor'; }
function tintSheen(m, t) {
  const c = m.color;
  m.sheenColor.setRGB(Math.min(1, c.r * t + 0.04), Math.min(1, c.g * t + 0.04), Math.min(1, c.b * t + 0.04));
}

function build(key, p, overrides) {
  const q = getQ();
  if (p.basic) {
    const b = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, vertexColors: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false, fog: false });
    b.name = key; b.userData.noShadowCast = true; b.userData.pcvBasic = true;
    if (overrides) for (const k in overrides) if (k in b) { if (b[k] && b[k].isColor) b[k].set(overrides[k]); else b[k] = overrides[k]; }
    return b;
  }
  const phys = !!(p.phys && q.physicalMaterials);
  const params = { color: p.color, roughness: p.roughness ?? 0.6, metalness: p.metalness ?? 0 };
  if (p.emissive !== undefined) { params.emissive = p.emissive; params.emissiveIntensity = p.emissiveIntensity ?? 1; }
  if (p.side !== undefined) params.side = p.side;
  if (p.transparent) { params.transparent = true; params.opacity = p.opacity ?? 1; }
  if (p.depthWrite === false) params.depthWrite = false;
  const m = phys ? new THREE.MeshPhysicalMaterial(params) : new THREE.MeshStandardMaterial(params);
  m.name = key;
  const fx = Object.assign({}, p.fx || {});
  m.userData.pcvFx = fx;
  m.userData.pcvKey = key;
  if (p.noShadow) m.userData.noShadowCast = true;
  const U = { pcvMapNorm: { value: new THREE.Vector3(1, 1, 1) }, pcvContrast: { value: p.ct ?? 1 }, pcvMacro: { value: 0 }, pcvTrans: { value: fx.translucent || 0 } };
  m.userData.pcvU = U;
  m.defines = m.defines || {};
  const defines = m.defines;
  let roughMul = 1;
  if (p.fam) {
    const f = family(p.fam);
    if (f.map) {
      m.map = f.map; defines.PCV_MOD = '';
      U.pcvMapNorm.value.copy(f.norm);
      U.pcvMacro.value = q.name === 'low' ? 0 : (p.mac || 0);
    }
    if (f.normal && (q.name !== 'low' || fx.water)) { m.normalMap = f.normal; const s = p.ns ?? 1; m.normalScale.set(s, s); }
    if (f.orm && q.name !== 'low') {
      m.roughnessMap = f.orm; roughMul = 2;
      if (p.ao) { m.aoMap = f.orm; m.aoMapIntensity = 1; }
    }
  }
  m.userData.pcvRoughMul = roughMul;
  m.roughness = (p.roughness ?? 0.6) * roughMul;
  if (phys) {
    const X = p.phys;
    if (X.sheen) { m.sheen = X.sheen; m.sheenRoughness = X.sheenRoughness ?? 0.5; tintSheen(m, X.sheenTint ?? 1); m.userData.pcvSheenTint = X.sheenTint ?? 1; }
    if (X.clearcoat) { m.clearcoat = X.clearcoat; m.clearcoatRoughness = X.clearcoatRoughness ?? 0.05; }
  }
  if (fx.glass) { m.transparent = true; m.premultipliedAlpha = true; m.depthWrite = false; m.opacity = p.opacity ?? 0.05; defines.PCV_GLASS = ''; }
  if (fx.water) defines.PCV_WATER = '';
  if (fx.translucent) defines.PCV_TRANSLUCENT = '';
  if (fx.caustic) defines.PCV_CAUSTIC = '';
  if (fx.terrain) defines.PCV_TERRAIN = '';
  if (fx.leafCard) { defines.PCV_LEAFCARD = ''; defines.USE_UV = ''; m.alphaTest = 0.5; }
  if (overrides) {
    for (const k in overrides) {
      const v = overrides[k];
      if (k === 'roughness') m.roughness = v * roughMul;
      else if (isColorProp(k) && m[k] && m[k].isColor) {
        m[k].set(v);
        if (k === 'color' && m.sheen) tintSheen(m, m.userData.pcvSheenTint || 1);
      } else if (k === 'map') { m.map = v; delete defines.PCV_MOD; }
      else if (k in m) m[k] = v;
    }
  }
  SHARED.pcvNoise.value = getNoiseTex();
  if (PROBES.active) defines.PCV_PROBES = '';
  m.onBeforeCompile = onBeforeCompileAll;
  if (envMap && !PROBES.active) m.envMap = envMap;
  return m;
}

/** Shared material for `key` (+ optional overrides: color, roughness, metalness, vertexColors, side, transparent, opacity,
 *  emissive, emissiveIntensity, map, ...). Same key + same overrides -> same instance. */
export function mat(key, overrides) {
  const id = overrides ? key + '|' + JSON.stringify(overrides, (k, v) => (v && v.isColor ? '#' + v.getHexString() : (v && v.isTexture ? 'tex:' + v.uuid : v))) : key;
  let m = cache.get(id);
  if (m) return m;
  let p = KEYS[key];
  if (!p) {
    if (!warned.has(key)) { warned.add(key); console.warn('[materials] unknown key', key); }
    p = { color: 0xcccccc, roughness: 0.6 };
  }
  m = build(key, p, overrides);
  cache.set(id, m);
  return m;
}

/** Global env map: used by every material while per-room probes are not active (e.g. the low tier). */
export function setEnvironment(map) {
  envMap = map;
  for (const m of cache.values()) {
    if (m.userData.pcvBasic) continue;
    const want = PROBES.active ? null : map;
    if (m.envMap !== want) { m.envMap = want; m.needsUpdate = true; }
  }
}

/** lighting.js -> per-room probe atlas. data = { atlas: Texture, width, height, probes: [{min, max, pos, x, y, infinite}],
 *  levels: [{x, size}], specular, diffuse }. Pass null to disable. */
export function setProbes(data) {
  const U = PROBES.uniforms;
  if (!data) {
    PROBES.active = false;
  } else {
    U.pcvAtlas.value = data.atlas;
    U.pcvAtlasInv.value.set(1 / data.width, 1 / data.height);
    U.pcvCount.value = Math.min(MAXP, data.probes.length);
    data.probes.slice(0, MAXP).forEach((pr, i) => {
      U.pcvBMin.value[i].copy(pr.min); U.pcvBMax.value[i].copy(pr.max); U.pcvPos.value[i].copy(pr.pos);
      U.pcvTile.value[i].set(pr.x, pr.y, pr.infinite ? 1 : 0, pr.gain ?? 1);   // w: per-room indirect gain (bounce compensation)
    });
    data.levels.forEach((l, i) => U.pcvLvl.value[i].set(l.x, l.size));
    U.pcvIntensity.value.set(data.specular ?? 1, data.diffuse ?? 1);
    PROBES.active = true;
  }
  for (const m of [...cache.values(), ...extraProbeMats]) {
    if (m.userData.pcvBasic) continue;
    const had = 'PCV_PROBES' in m.defines;
    if (PROBES.active && !had) m.defines.PCV_PROBES = '';
    if (!PROBES.active && had) delete m.defines.PCV_PROBES;
    m.envMap = PROBES.active ? null : (extraProbeMats.has(m) ? m.userData.pcvOwnEnv : envMap);
    m.needsUpdate = true;
  }
}
/** Per-probe indirect gain (same order as setProbes' probes): closed rooms get the interreflection a 1-2 bounce capture misses. */
export function setProbeGains(gains) { gains.forEach((g, i) => { if (i < MAXP) PROBES.uniforms.pcvTile.value[i].w = g; }); }
/** Probe intensity multipliers (specular, diffuse) — tweakable at runtime. */
export function setProbeIntensity(spec, diff) { PROBES.uniforms.pcvIntensity.value.set(spec, diff); }
export function probesActive() { return PROBES.active; }

const extraProbeMats = new Set();
/** Give any MeshStandardMaterial / MeshPhysicalMaterial (not from mat()) the per-room probe lighting. Chains an existing
 *  onBeforeCompile. While probes are active the material's envMap is cleared (probes replace it). */
export function applyProbes(material) {
  if (!material || !material.isMeshStandardMaterial || material.userData.pcvApplied) return material;
  material.userData.pcvApplied = true;
  material.userData.pcvOwnEnv = material.envMap || null;
  const prev = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.defines = material.defines || {};
  material.onBeforeCompile = function (shader, renderer) {
    if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(this, shader, renderer);
    if (PROBES.active) Object.assign(shader.uniforms, PROBES.uniforms);
    shader.vertexShader = 'varying vec3 pcvWPos;\n' + shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n' + WPOS_VERT);
    shader.fragmentShader = 'varying vec3 pcvWPos;\n' + shader.fragmentShader
      .replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + PROBE_PARS)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + PROBE_APPLY);
  };
  material.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + '|pcvprobe'; };
  if (PROBES.active) { material.defines.PCV_PROBES = ''; material.envMap = null; }
  extraProbeMats.add(material);
  material.needsUpdate = true;
  return material;
}

/** Advance animated material uniforms (water, caustics). */
export function updateMaterials(dt) { materialTime.value += dt; }

/** Debug: generation stats per texture family. */
export function materialStats() {
  const out = {}; let total = 0;
  for (const [k, f] of famCache) { out[k] = { size: f.size, ms: Math.round(f.ms) }; total += f.ms; }
  return { families: out, totalMs: Math.round(total), materials: cache.size };
}
