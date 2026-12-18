// Golden-hour lighting, backdrop and per-room reflection/irradiance probes  [lookdev]
//   createLighting({ renderer, scene, camera, Q, house }) ->
//     { sun, update(dt, camera), envMap, probeAt(pos), refreshShadows(),
//       hemi, lamps, backdrop, probes, settings, recaptureProbes() }
// - Sun: config SUN, one static high-res shadow map fitted to the villa + palms (rendered once; refreshShadows() re-renders).
// - Backdrop: sunset sky dome (gradient, sun disc + glow, thin clouds), ocean with animated sun glitter, distant headland
//   silhouettes, a lawn ring around the villa and procedural palms (they cast dappled shadows into the living room).
// - Probes (Q.envProbes): one cube capture per room (+1 outdoor), prefiltered with PMREM, packed into a single octahedral atlas.
//   Every mat() material picks its room probe per fragment and box-projects reflections + irradiance (see materials.js).
//   High tier does 2 bounces. Low tier: a single living-room capture used as a global env map.
// - Interior lamps: up to N warm point lights placed at the brightest lamp_shade / bulb_warm meshes (no shadows).
import * as THREE from '../../lib/three/build/three.module.js';
import { FullScreenQuad } from '../../lib/three/addons/postprocessing/Pass.js';
import { SUN, SKY } from '../config.js';
import { STAGE } from '../stage.js';
import { ROOMS, FLOOR_Y, OUTSIDE } from '../layout.js';
import { OLDTOWN_ROOMS, OLDTOWN_FLOOR_Y, TOWN_LAMPS, TOWN_LAMP_H } from '../layout-oldtown.js';
import { setProbes, setProbeGains, updateMaterials, materialTime, PROBE_LEVELS, noiseTexture, applyProbes } from './materials.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------------ sky dome
const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = normalize( position );
  vec4 p = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  gl_Position = p.xyww;
}`;
const SKY_FRAG = /* glsl */`
uniform vec3 uSunDir, uSunCol, uZenith, uHorizon, uOcean;
uniform float uTime, uSkyI, uSunDisc;
uniform sampler2D uNoise;
varying vec3 vDir;
const float PI2 = 6.2831853;
vec3 skyCol( vec3 d, bool withSun, float clouds ) {
  float e = clamp( d.y, 0.0, 1.0 );
  float cs = dot( d, uSunDir );
  vec2 hz = normalize( d.xz + vec2( 1e-5 ) ), sz = normalize( uSunDir.xz );
  float az = clamp( dot( hz, sz ), -1.0, 1.0 );      // (pow() of a base a hair below 0 is NaN on some GPUs)
  vec3 col = mix( uZenith, uHorizon, pow( 1.0 - e, 5.0 ) );
  col = mix( col, uZenith * vec3( 0.75, 0.8, 1.05 ), smoothstep( 0.35, 1.0, e ) * 0.6 );
  float band = exp( - e * 6.0 ) * pow( 0.5 + 0.5 * az, 1.6 );
  col += vec3( 1.0, 0.45, 0.14 ) * band * 1.5;
  col *= mix( vec3( 1.0 ), vec3( 1.08, 0.95, 0.8 ), exp( - e * 4.0 ) );
  col += vec3( 0.42, 0.26, 0.36 ) * exp( - e * 9.0 ) * pow( 0.5 - 0.5 * az, 2.0 ) * 0.7;   // pink belt opposite the sun
  float g = clamp( cs, 0.0, 1.0 );
  col += uSunCol * ( pow( g, 10.0 ) * 0.25 + pow( g, 90.0 ) * 0.9 + pow( g, 900.0 ) * 3.0 );
  // thin high clouds, lit from the sun side
  vec2 cp = d.xz / ( d.y + 0.09 );
  float n = texture2D( uNoise, cp * 0.035 + vec2( uTime * 0.0004, 0.0 ) ).g * 0.65 + texture2D( uNoise, cp * vec2( 0.05, 0.16 ) + 0.3 ).b * 0.35;
  float cl = smoothstep( 0.52, 0.8, n ) * smoothstep( 0.012, 0.06, d.y ) * ( 1.0 - smoothstep( 0.2, 0.5, d.y ) );
  vec3 cloudLit = mix( vec3( 0.55, 0.36, 0.42 ), vec3( 2.2, 1.0, 0.45 ), pow( 0.5 + 0.5 * az, 2.5 ) ) * ( 0.7 + 1.6 * pow( g, 6.0 ) );
  col = mix( col, cloudLit, cl * 0.8 * clouds );
  col = col * col * 1.35;   // deepen: saturated orange horizon, dusky violet-blue zenith
  if ( withSun ) col += vec3( 1.0, 0.72, 0.42 ) * smoothstep( uSunDisc - 0.00003, uSunDisc, cs ) * 90.0;
  return col * uSkyI;
}
float ridge( float a, float seed, float freq ) {
  return texture2D( uNoise, vec2( a * freq + seed, seed * 3.1 ) ).r * 0.6 + texture2D( uNoise, vec2( a * freq * 3.0 + seed, seed * 1.7 + 0.5 ) ).g * 0.4;
}
float win( float a, float a0, float a1, float soft ) { return smoothstep( a0, a0 + soft, a ) * ( 1.0 - smoothstep( a1 - soft, a1, a ) ); }
void main() {
  vec3 d = normalize( vDir );
  float bearing = atan( d.x, - d.z ); if ( bearing < 0.0 ) bearing += PI2;
  float a = bearing / PI2;
  // land silhouettes (elevation angle above the horizon, radians ~ d.y)
  float hNW = win( a, 0.79, 0.95, 0.03 ) * ( 0.006 + 0.034 * ridge( a, 0.11, 1.6 ) );
  float hS  = win( a, 0.40, 0.58, 0.04 ) * ( 0.003 + 0.012 * ridge( a, 0.47, 2.2 ) );
  float aN = fract( a + 0.07 );                       // land behind the villa spans bearings 335..120 deg, seamless across north
  float landN = win( aN, 0.0, 0.40, 0.04 );
  float hN = landN * ( 0.012 + 0.05 * ridge( aN, 0.73, 1.2 ) );
  float hLand = max( max( hNW, hS ), hN );
  vec3 horizonHaze = skyCol( vec3( d.x, 0.002, d.z ), false, 1.0 );
  vec3 col;
  if ( d.y >= hLand && d.y >= 0.0 ) {
    col = skyCol( d, true, 1.0 );
  } else if ( d.y >= 0.0 || landN > 0.5 ) {
    // headlands / hills: hazy silhouettes, far ones lighter
    float far = hS > max( hNW, hN ) ? 0.75 : ( hNW > hN ? 0.45 : 0.3 );
    vec3 land = mix( vec3( 0.06, 0.06, 0.09 ), vec3( 0.09, 0.11, 0.07 ), landN );
    col = mix( land * uSkyI, horizonHaze, far + ( 1.0 - far ) * 0.25 );
    col *= 0.9 + 0.2 * texture2D( uNoise, vec2( a * 40.0, d.y * 30.0 ) ).a;
  } else {
    // ocean: wind-rippled mirror of the sky with sun glitter
    float dn = max( - d.y, 1e-4 );
    vec2 p = d.xz / dn * 20.0;              // the villa sits ~20 m above the sea
    float fade = clamp( dn * 12.0, 0.0, 1.0 );
    // wind waves: a gentle swell + finer chop (the fine octaves fade with distance; mip filtering does the rest) —
    // broad low-frequency slopes read as cloud patches from the upper floor, so they stay weak
    float near = clamp( dn * 9.0, 0.0, 1.0 );
    vec2 w = ( texture2D( uNoise, p * 0.012 + vec2( uTime * 0.004, uTime * 0.002 ) ).ra - 0.5 ) * 0.18;
    w += ( texture2D( uNoise, p * 0.045 + vec2( - uTime * 0.007, uTime * 0.006 ) ).ga - 0.5 ) * 0.32;
    w += ( texture2D( uNoise, p * 0.16 + vec2( uTime * 0.012, - uTime * 0.01 ) ).ba - 0.5 ) * 0.8 * near;
    w += ( texture2D( uNoise, p * 0.47 + vec2( - uTime * 0.02, uTime * 0.017 ) ).ar - 0.5 ) * 0.6 * near * near;
    vec3 nrm = normalize( vec3( w.x * 0.45, 1.0, w.y * 0.45 ) );
    vec3 r = reflect( d, nrm ); r.y = abs( r.y );
    float fres = 0.02 + 0.98 * pow( 1.0 - clamp( dot( - d, nrm ), 0.0, 1.0 ), 5.0 );
    vec3 refl = skyCol( r, false, 0.18 );
    col = mix( uOcean * uSkyI * ( 0.35 + 0.65 * fade ), refl * 0.85, fres );
    float sg = clamp( dot( r, uSunDir ), 0.0, 1.0 );
    float spark = pow( sg, 1400.0 ) * 220.0 + pow( sg, 160.0 ) * 3.0 + pow( sg, 18.0 ) * 0.25;
    col += uSunCol * spark * ( 0.4 + 0.6 * fade );
    col = mix( col, horizonHaze, exp( - dn * 70.0 ) * 0.85 );
  }
  gl_FragColor = vec4( col, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ------------------------------------------------------------------ palms
function buildPalms(rnd, specs) {
  const tPos = [], tNrm = [], tUv = [], tIdx = [];
  const fPos = [], fNrm = [], fUv = [], fIdx = [];
  const up = V3(0, 1, 0);
  for (const s of specs) {
    const base = V3(s.x, s.y ?? -0.1, s.z), H = s.h, lean = V3(Math.cos(s.leanA), 0, Math.sin(s.leanA)).multiplyScalar(s.lean);
    const center = (t) => base.clone().addScaledVector(lean, Math.pow(t, 1.6) * H).add(V3(0, t * H, 0)).addScaledVector(V3(-lean.z, 0, lean.x).normalize(), Math.sin(t * Math.PI) * 0.25);
    const RS = 9, HS = 22, b0 = tPos.length / 3;
    for (let i = 0; i <= HS; i++) {
      const t = i / HS, c = center(t);
      const r = (0.24 - 0.09 * t) * (1 + 0.06 * Math.sin(t * H * 9)) * (i === 0 ? 1.3 : 1);
      for (let j = 0; j <= RS; j++) {
        const a = (j / RS) * Math.PI * 2, nx = Math.cos(a), nz = Math.sin(a);
        tPos.push(c.x + nx * r, c.y, c.z + nz * r); tNrm.push(nx, 0, nz); tUv.push(j / RS, t * H);
      }
    }
    for (let i = 0; i < HS; i++) for (let j = 0; j < RS; j++) {
      const a = b0 + i * (RS + 1) + j, b = a + RS + 1;
      tIdx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const top = center(1);
    const nF = 13 + ((rnd() * 4) | 0);
    for (let k = 0; k < nF; k++) {
      const az = (k / nF) * Math.PI * 2 + rnd() * 0.4;
      const dirH = V3(Math.cos(az), 0, Math.sin(az));
      const side = V3(-dirH.z, 0, dirH.x);
      const L = 2.6 + rnd() * 1.4, el0 = 0.55 + rnd() * 0.5, droop = 1.6 + rnd() * 0.8;
      const SEG = 12, f0 = fPos.length / 3;
      let p = top.clone().add(V3(0, 0.1, 0));
      for (let i = 0; i <= SEG; i++) {
        const t = i / SEG;
        const el = el0 - droop * t * t;
        const dir = dirH.clone().multiplyScalar(Math.cos(el)).add(V3(0, Math.sin(el), 0));
        if (i > 0) p = p.clone().addScaledVector(dir, L / SEG);
        const w = 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.05)) + 0.06;
        const nrm = new THREE.Vector3().crossVectors(side, dir).normalize();
        if (nrm.y < 0) nrm.negate();
        for (let c = 0; c < 3; c++) {
          const off = (c - 1) * w;
          const q = p.clone().addScaledVector(side, off).addScaledVector(up, -Math.abs(off) * 0.35);
          fPos.push(q.x, q.y, q.z); fNrm.push(nrm.x, nrm.y, nrm.z); fUv.push(c * 0.5, t);
        }
      }
      for (let i = 0; i < SEG; i++) for (let c = 0; c < 2; c++) {
        const a = f0 + i * 3 + c, b = a + 3;
        fIdx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const mk = (P, N, U, I) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I); g.computeBoundingSphere();
    return g;
  };
  return { trunk: mk(tPos, tNrm, tUv, tIdx), fronds: mk(fPos, fNrm, fUv, fIdx) };
}
const FROND_ALPHA = /* glsl */`
  {
    float ax = abs( vUv.x - 0.5 ) * 2.0;
    float wlim = smoothstep( 0.0, 0.12, vUv.y ) * ( 1.0 - smoothstep( 0.8, 1.0, vUv.y ) * 0.85 );
    float s = vUv.y * 46.0 + ax * 7.0;
    float leaflet = step( fract( s ), 0.58 - 0.25 * ax );
    float keep = ax < 0.05 ? 1.0 : leaflet * step( ax, wlim * ( 0.92 + 0.08 * sin( vUv.y * 90.0 ) ) );
    if ( keep < 0.5 ) discard;
  }
`;
function frondMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x34451f, roughness: 0.62, side: THREE.DoubleSide });
  m.name = 'palm_frond';
  m.defines = { USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <alphatest_fragment>', FROND_ALPHA + '#include <alphatest_fragment>')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replaceAll(
        'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );',
        `RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
         reflectedLight.directDiffuse += diffuseColor.rgb * vec3( 1.1, 1.15, 0.5 ) * directLight.color * saturate( dot( - geometryNormal, directLight.direction ) ) * 0.6;`));
  };
  m.customProgramCacheKey = () => 'palm_frond';
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  depth.defines = { USE_UV: '' };
  depth.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', FROND_ALPHA + '#include <alphatest_fragment>'); };
  depth.customProgramCacheKey = () => 'palm_frond_depth';
  return { m, depth };
}

// ------------------------------------------------------------------ probe atlas bake
const BAKE_FRAG = /* glsl */`
uniform samplerCube env;
uniform float lod;
varying vec2 vUv;
vec3 octDecode( vec2 uv ) {
  vec2 p = uv * 2.0 - 1.0;
  vec3 n = vec3( p.x, 1.0 - abs( p.x ) - abs( p.y ), p.y );
  if ( n.y < 0.0 ) n.xz = ( 1.0 - abs( n.zx ) ) * vec2( n.x >= 0.0 ? 1.0 : -1.0, n.z >= 0.0 ? 1.0 : -1.0 );
  return normalize( n );
}
void main() { gl_FragColor = vec4( textureLod( env, octDecode( vUv ), lod ).rgb, 1.0 ); }`;

function roomBoxes(house) {
  const src = (house && Array.isArray(house.rooms) && house.rooms.length) ? house.rooms : ROOMS;
  const out = [];
  for (const r of src) {
    let min, max;
    const level = r.level | 0;
    const b = r.bounds || r.box;
    if (b && b.min && r.x0 !== undefined) {
      // horizontal extent = the layout rect (wall CENTRE lines): every room-facing wall face lies strictly inside its own
      // room's box (never on a box face, where per-pixel float noise flipped the selection to the bright outdoor probe ->
      // speckled walls); vertical extent from the house-derived floor / ceiling
      min = V3(r.x0 - 0.004, b.min.y - (level ? 0.1 : 0.6), r.z0 - 0.004);
      max = V3(r.x1 + 0.004, b.max.y + 0.05, r.z1 + 0.004);
    } else if (b && b.min) {   // house-derived inner bounds: expand past half a wall so both faces of a wall pick their own room
      min = V3(b.min.x - 0.08, b.min.y - (level ? 0.1 : 0.6), b.min.z - 0.08);
      max = V3(b.max.x + 0.08, b.max.y + 0.05, b.max.z + 0.08);
    } else if (r.x0 !== undefined) {
      const y0 = FLOOR_Y[level] ?? 0, h = r.ceil ?? 3.2;
      min = V3(r.x0, y0 - (level ? 0.1 : 0.6), r.z0); max = V3(r.x1, y0 + h + 0.05, r.z1);
    } else continue;
    const h = max.y - min.y;
    const pos = V3((min.x + max.x) / 2, min.y + (level ? 0.1 : 0.6) + Math.min(1.35, h * 0.4), (min.z + max.z) / 2);
    out.push({ id: r.id || 'room' + out.length, level, min, max, pos, infinite: false });
  }
  out.sort((a, b) => b.level - a.level);   // upper floor first (the gallery overlaps the living room's void)
  return out;
}

// ------------------------------------------------------------------ factory
export function createLighting({ renderer, scene, camera, Q, house }) {
  const settings = {
    exposure: 0.85,
    sunScale: 2.4,          // x SUN.intensity
    skyIntensity: 1.0,
    hemiCapture: 0.55,      // hemisphere fill while probes are captured (first bounce)
    hemiFinal: 0.16,        // hemisphere fill once probes provide the indirect light
    hemiNoProbes: 0.55,
    probeSpecular: 1.0,
    probeDiffuse: 1.0,
    lampIntensity: 3.2,
    // rooms whose final probe mean is below the target get an indirect gain (interreflection the capture misses);
    // medium captures one bounce only, so it is lifted a little more
    bounceTarget: Q.name === 'high' ? 0.16 : 0.2,
    bounceMax: Q.name === 'high' ? 2.8 : 3.2, bounceExp: 0.75,
    probeMaxMean: 3.0,      // probe sanity limits (mean / peak luminance of the rough level, fraction of black texels)
    probeMaxPeak: 30,
  };
  // the school is lit like a school: bright, even, cool-white (fluorescent tubes + daylight), not a moody sunset interior
  if (STAGE === 'school') Object.assign(settings, { exposure: 1.0, sunScale: 1.7, hemiCapture: 1.1, hemiFinal: 0.62, hemiNoProbes: 0.95, lampIntensity: 4.5, bounceTarget: Q.name === 'high' ? 0.34 : 0.4, bounceMax: 4.5 });
  // the mall is lit from inside: warm, bright, even (the evening sky only shows through the glass roof)
  if (STAGE === 'mall') Object.assign(settings, { exposure: 1.0, sunScale: 1.2, hemiCapture: 1.3, hemiFinal: 0.85, hemiNoProbes: 1.1, lampIntensity: 4.5, bounceTarget: 0.4, bounceMax: 4.5 });
  // the playground is all outdoors: plain daylight, a strong sky fill (no room probes: main turns them off)
  if (STAGE === 'playground') Object.assign(settings, { exposure: 0.95, sunScale: 1.5, hemiCapture: 1.0, hemiFinal: 0.9, hemiNoProbes: 0.95 });
  // the old town at sunset: a low orange sun, and a strong soft sky fill so the long shadows stay luminous; the street
  // lamps are real lights (a small pool that follows the camera, see below)
  if (STAGE === 'oldtown') Object.assign(settings, { exposure: 0.95, sunScale: 1.6, skyIntensity: 0.7, hemiCapture: 1.0, hemiFinal: 0.95, hemiNoProbes: 0.98, lanternIntensity: 22 });      // (a dimmer dome keeps the sunset sky saturated)
  renderer.toneMappingExposure = settings.exposure;

  const root = new THREE.Group();
  root.name = 'lighting';
  scene.add(root);

  // ---------------- sun
  const sun = new THREE.DirectionalLight(SUN.color.clone(), SUN.intensity * settings.sunScale);
  sun.name = 'sun';
  const shadowCenter = STAGE === 'oldtown' ? V3(0, 2, 0) : V3(-2, 2, 6);
  sun.position.copy(shadowCenter).addScaledVector(SUN.direction, 80);
  sun.target.position.copy(shadowCenter);
  root.add(sun, sun.target);
  sun.castShadow = !!Q.shadows;
  if (sun.castShadow) {
    sun.shadow.mapSize.set(Q.shadowMapSize, Q.shadowMapSize);
    sun.shadow.bias = -0.00025;
    // small normal offset: where a wall meets the inner face of a perpendicular exterior wall, the offset receiver crosses
    // that face (= the stored caster depth) and a bright sliver leaks up the room corner; texel-sized offsets are enough here
    sun.shadow.normalBias = Q.shadowMapSize >= 4096 ? 0.003 : Q.shadowMapSize >= 2048 ? 0.006 : 0.012;
    sun.shadow.radius = Q.name === 'low' ? 1.5 : 2.6;
    sun.shadow.blurSamples = 12;
  }
  const hemi = new THREE.HemisphereLight(new THREE.Color(0.62, 0.72, 0.95), new THREE.Color(0.42, 0.33, 0.25), settings.hemiCapture);
  hemi.name = 'skyFill';
  if (STAGE === 'oldtown') { hemi.color.setRGB(0.88, 0.8, 0.9); hemi.groundColor.setRGB(0.78, 0.55, 0.4); }      // sunset: a rosy-violet sky above (soft cool shade against the orange sun), warm stone bounce from below
  root.add(hemi);

  // ---------------- backdrop: dome, lawn ring, palms
  const noise = noiseTexture();
  const skyU = {
    uSunDir: { value: SUN.direction.clone() }, uSunCol: { value: SUN.color.clone().multiplyScalar(1.0) },
    uZenith: { value: SKY.zenith.clone() }, uHorizon: { value: SKY.horizon.clone() }, uOcean: { value: SKY.ocean.clone() },
    uTime: materialTime, uSkyI: { value: settings.skyIntensity }, uNoise: { value: noise },
    uSunDisc: { value: Math.cos(THREE.MathUtils.degToRad(0.45)) },
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 64, 40), new THREE.ShaderMaterial({
    name: 'skyDome', uniforms: skyU, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    side: THREE.BackSide, depthWrite: false, depthTest: false,
  }));
  dome.name = 'skyDome';
  dome.renderOrder = -1000;
  dome.frustumCulled = false;
  dome.userData.noProbeHide = true;
  root.add(dome);

  const backdrop = { dome, ground: null, palms: null };
  // the house module builds its own garden terrain + palms; the lawn ring + palms here are only for bare harness scenes
  const ownGarden = !(house && house.group);
  if (ownGarden) {
    // lawn around the villa (beyond the terrace), with a hole over the pool basin; ends at a cliff edge to the sea at z = 26
    const X0 = -55, X1 = 55, Z0 = -50, Z1 = 26, P = OUTSIDE.pool;
    const px0 = P.x0 - 0.3, px1 = P.x1 + 0.3, pz0 = P.z0 - 0.3, pz1 = P.z1 + 0.3;
    const rects = [[X0, X1, Z0, pz0], [X0, X1, pz1, Z1], [X0, px0, pz0, pz1], [px1, X1, pz0, pz1]];
    const pos = [], uv = [], idx = [];
    for (const [a, b, c, d] of rects) {
      const o = pos.length / 3;
      pos.push(a, -0.14, c, b, -0.14, c, b, -0.14, d, a, -0.14, d);
      uv.push(a, c, b, c, b, d, a, d);
      idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const ground = new THREE.Mesh(g, groundMaterial());
    ground.name = 'lawnRing';
    ground.receiveShadow = true;
    root.add(ground);
    backdrop.ground = ground;
  }
  if (ownGarden) {
    const rnd = mulberry(77);
    const specs = [
      { x: -18.5, z: 2.5, h: 9.5, lean: 0.12, leanA: 3.4 },
      { x: -21.5, z: 9.5, h: 11.5, lean: 0.18, leanA: 2.6 },
      { x: -17.0, z: 16.5, h: 7.8, lean: 0.22, leanA: 2.2 },
      { x: -23.5, z: -4.5, h: 10.5, lean: 0.1, leanA: 3.0 },
      { x: 16.5, z: 19.5, h: 9.0, lean: 0.2, leanA: 0.6 },
      { x: 9.0, z: 22.5, h: 7.0, lean: 0.25, leanA: 1.3 },
    ];
    const geo = buildPalms(rnd, specs);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6a5643, roughness: 0.92, name: 'palm_trunk' });
    const fr = frondMaterial();
    const trunk = new THREE.Mesh(geo.trunk, trunkMat);
    const fronds = new THREE.Mesh(geo.fronds, fr.m);
    fronds.customDepthMaterial = fr.depth;
    trunk.castShadow = fronds.castShadow = true;
    trunk.receiveShadow = fronds.receiveShadow = true;
    trunk.name = 'palmTrunks'; fronds.name = 'palmFronds';
    root.add(trunk, fronds);
    applyProbes(trunkMat); applyProbes(fr.m);
    backdrop.palms = { trunk, fronds, specs };
  }

  // ---------------- static shadows
  // receivers that matter: the villa, the terrace + pool and the garden strip west of the glass (palms cast into the living room)
  // (the old town is a whole quarter: the map, its roofs and towers)
  const shadowBounds = STAGE === 'oldtown' ? new THREE.Box3(V3(-33, -3, -25), V3(32, 21, 24)) : new THREE.Box3(V3(-26, -1.6, -12), V3(16, 12.5, 22));
  function fitShadow() {
    const cam = sun.shadow.camera;
    sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    cam.position.copy(sun.position); cam.lookAt(sun.target.position); cam.updateMatrixWorld();
    const inv = cam.matrixWorldInverse;
    const b = new THREE.Box3();
    const c = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      c.set(i & 1 ? shadowBounds.max.x : shadowBounds.min.x, i & 2 ? shadowBounds.max.y : shadowBounds.min.y, i & 4 ? shadowBounds.max.z : shadowBounds.min.z);
      b.expandByPoint(c.applyMatrix4(inv));
    }
    cam.left = b.min.x - 0.5; cam.right = b.max.x + 0.5; cam.bottom = b.min.y - 0.5; cam.top = b.max.y + 0.5;
    cam.near = 0.5; cam.far = -b.min.z + 2;   // near reaches back to the light: casters up-sun of the box still cast
    cam.updateProjectionMatrix();
  }
  function refreshShadows() {
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      if (ms.some((m) => m && (m.userData.noShadowCast || (m.transparent && m.opacity < 0.5 && !m.alphaTest)))) o.castShadow = false;
    });
    fitShadow();
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
  }
  // make sure the static world receives/casts (modules may not have set the flags)
  {
    let casters = 0, receivers = 0;
    scene.traverse((o) => { if (o.isMesh && o.castShadow) casters++; if (o.isMesh && o.receiveShadow) receivers++; });
    if (!casters || !receivers) scene.traverse((o) => {
      if (!o.isMesh || o === dome || o.userData.dynamic) return;
      if (!receivers) o.receiveShadow = true;
      if (!casters) o.castShadow = true;
    });
  }
  renderer.shadowMap.enabled = !!Q.shadows;
  refreshShadows();

  // ---------------- interior lamps
  const lamps = [];
  // The old town's street lamps: far too many for a light each, and most are streets away. A small pool of point lights
  // sits on the lamps NEAREST to the camera and fades over as it moves (no shader recompiles: the count never changes).
  let lanterns = null;
  if (STAGE === 'oldtown') {
    const levelOf = new Map(OLDTOWN_ROOMS.map((r) => [r.id, r.level]));
    const spots = TOWN_LAMPS.map(([zone, x, z]) => V3(x, OLDTOWN_FLOOR_Y[levelOf.get(zone) || 0] + TOWN_LAMP_H - 0.15, z));
    const n = Math.min(spots.length, Q.name === 'high' ? 6 : Q.name === 'medium' ? 4 : 2);
    const pool = [];
    for (let i = 0; i < n; i++) {
      const L = new THREE.PointLight(0xffb866, 0, 10, 2);
      L.castShadow = false; L.name = 'lantern';
      root.add(L); lamps.push(L);
      pool.push({ L, spot: -1, k: 0, on: false });
    }
    const dist = new Float32Array(spots.length), order = spots.map((_, i) => i);
    let wait = 0;
    lanterns = (dt, cam) => {
      wait -= dt;
      if (wait <= 0) {
        wait = 0.2;
        for (let i = 0; i < spots.length; i++) dist[i] = spots[i].distanceToSquared(cam.position);
        order.sort((a, b) => dist[a] - dist[b]);
        for (const s of pool) s.on = false;
        for (let i = 0; i < n; i++) { const s = pool.find((q) => q.spot === order[i]); if (s) s.on = true; }
        for (let i = 0; i < n; i++) {
          if (pool.some((q) => q.spot === order[i])) continue;
          const s = pool.find((q) => q.spot < 0);      // a light that has faded out takes the new lamp
          if (s) { s.spot = order[i]; s.L.position.copy(spots[order[i]]); s.on = true; }
        }
      }
      for (const s of pool) {
        s.k = s.on ? Math.min(1, s.k + dt * 2.2) : Math.max(0, s.k - dt * 2.2);
        if (!s.on && s.k <= 0) s.spot = -1;
        s.L.intensity = settings.lanternIntensity * s.k * s.k;
      }
    };
  } else {
    const maxLamps = Q.name === 'high' ? 5 : Q.name === 'medium' ? 3 : 1;
    const found = [];
    const bb = new THREE.Box3(), ctr = new THREE.Vector3();
    scene.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const n = (Array.isArray(o.material) ? o.material[0] : o.material).name;
      if (n !== 'lamp_shade' && n !== 'bulb_warm') return;
      if (o.isInstancedMesh) {
        const m4 = new THREE.Matrix4();
        for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); ctr.setFromMatrixPosition(m4).applyMatrix4(o.matrixWorld); found.push({ p: ctr.clone(), w: n === 'lamp_shade' ? 2 : 1 }); }
      } else {
        bb.setFromObject(o);
        if (bb.isEmpty()) return;
        const sz = bb.getSize(new THREE.Vector3());
        if (Math.max(sz.x, sz.y, sz.z) <= 2.5) { found.push({ p: bb.getCenter(new THREE.Vector3()), w: n === 'lamp_shade' ? 2 : 1 }); return; }
        // merged geometry spanning rooms: cluster vertices in 1.2 m cells
        const pos = o.geometry.attributes.position, cells = new Map(), v = new THREE.Vector3();
        o.updateMatrixWorld();
        const step = Math.max(1, Math.floor(pos.count / 4000));
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          const k = Math.floor(v.x / 1.2) + ',' + Math.floor(v.y / 1.2) + ',' + Math.floor(v.z / 1.2);
          let c = cells.get(k); if (!c) cells.set(k, c = { p: new THREE.Vector3(), n: 0 });
          c.p.add(v); c.n++;
        }
        for (const c of cells.values()) found.push({ p: c.p.multiplyScalar(1 / c.n), w: (n === 'lamp_shade' ? 2 : 1) + c.n * 1e-4 });
      }
    });
    const picked = [];
    for (const f of found.sort((a, b) => b.w - a.w)) {
      if (picked.length >= maxLamps) break;
      if (picked.some((p) => p.p.distanceTo(f.p) < 2.5)) continue;
      picked.push(f);
    }
    for (const f of picked) {
      const L = new THREE.PointLight(0xffc48a, settings.lampIntensity, 7, 2);
      L.position.copy(f.p).add(V3(0, -0.12, 0));
      L.castShadow = false;
      L.name = 'lamp';
      root.add(L);
      lamps.push(L);
    }
  }

  // ---------------- probes
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envMap = null;
  const probes = Q.envProbes ? roomBoxes(house) : [];
  const outdoor = { id: 'outdoor', level: 0, min: V3(-1e4, -1e4, -1e4), max: V3(1e4, 1e4, 1e4), pos: V3(-3, 1.6, 12.5), infinite: true };
  if (Q.envProbes) probes.push(outdoor);
  const atlasState = { atlas: null, width: 0, height: 0, levels: [], tileW: 0 };
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { env: { value: null }, lod: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: BAKE_FRAG, depthTest: false, depthWrite: false,
  }));

  function hideForCapture() {
    const hidden = [];
    scene.traverse((o) => { if (o.visible && (o.userData.dynamic || o.userData.noProbe)) { o.visible = false; hidden.push(o); } });
    return hidden;
  }
  function capture(pos) {
    dome.position.copy(pos);
    const hidden = hideForCapture();
    const rt = pmrem.fromScene(scene, 0, 0.03, 420, { size: Q.probeSize || 256, position: pos });
    for (const o of hidden) o.visible = true;
    return rt;
  }
  function setupAtlas(n) {
    const B = Math.max(32, Q.probeSize || 128);
    const levels = []; let x = 0;
    for (let k = 0; k < PROBE_LEVELS; k++) { const s = Math.max(4, B >> k); levels.push({ x, size: s }); x += s + 2; }
    const tileW = x, cols = 2, rows = Math.ceil(n / cols);
    const rt = new THREE.WebGLRenderTarget(tileW * cols, B * rows, {
      type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
    rt.texture.name = 'probeAtlas';
    Object.assign(atlasState, { atlas: rt, width: tileW * cols, height: B * rows, levels, tileW, B });
    probes.forEach((p, i) => { p.x = (i % cols) * tileW; p.y = Math.floor(i / cols) * B; });
  }
  function bake(p, pm) {
    const maxLod = Math.max(1, pm.texture.mipmaps.length - 1);
    const rt = atlasState.atlas;
    const prevTarget = renderer.getRenderTarget(), prevAuto = renderer.autoClear;
    renderer.autoClear = false;
    quad.material.uniforms.env.value = pm.texture;
    atlasState.levels.forEach((l, k) => {
      quad.material.uniforms.lod.value = (k / (PROBE_LEVELS - 1)) * maxLod;
      rt.viewport.set(p.x + l.x, p.y, l.size, l.size);
      rt.scissor.set(p.x + l.x, p.y, l.size, l.size);
      rt.scissorTest = true;
      renderer.setRenderTarget(rt);
      quad.render(renderer);
    });
    rt.scissorTest = false;
    rt.viewport.set(0, 0, rt.width, rt.height); rt.scissor.set(0, 0, rt.width, rt.height);
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAuto;
  }
  const probeEnv = new Map();   // probe id -> PMREM render target (kept for probeAt on high)
  // read back a probe's small prefiltered level: catches captures that landed inside furniture (black) or inside a
  // lamp shade (emissive glare) so another capture position can be tried
  const half = new Uint16Array(4 * 16 * 16);
  function measure(p) {
    const k = Math.max(0, PROBE_LEVELS - 2), l = atlasState.levels[k], n = Math.min(16, l.size);
    renderer.readRenderTargetPixels(atlasState.atlas, p.x + l.x, p.y, n, n, half);
    let sum = 0, mx = 0, dark = 0;
    for (let i = 0; i < n * n; i++) {
      const r = THREE.DataUtils.fromHalfFloat(half[i * 4]), g = THREE.DataUtils.fromHalfFloat(half[i * 4 + 1]), b = THREE.DataUtils.fromHalfFloat(half[i * 4 + 2]);
      const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (!(L >= 0) || !isFinite(L)) return { mean: Infinity, max: Infinity, dark: 1 };
      sum += L; mx = Math.max(mx, L); if (L < 0.004) dark++;
    }
    return { mean: sum / (n * n), max: mx, dark: dark / (n * n) };
  }
  const probeOk = (m) => m.mean < settings.probeMaxMean && m.max < settings.probeMaxPeak && m.dark < 0.35;
  function candidates(p) {
    const c = [p.pos.clone()];
    const sx = (p.max.x - p.min.x) * 0.22, sz = (p.max.z - p.min.z) * 0.22, y0 = p.min.y + (p.level ? 0.1 : 0.6);
    const top = Math.min(p.max.y - 0.5, y0 + 2.3);
    c.push(V3(p.pos.x, top, p.pos.z), V3(p.pos.x + sx, top, p.pos.z + sz), V3(p.pos.x - sx, top, p.pos.z - sz), V3(p.pos.x + sx, y0 + 1.2, p.pos.z - sz));
    return c;
  }
  function captureAll(bounces) {
    const t0 = performance.now();
    for (let pass = 0; pass < bounces; pass++) {
      if (pass === 0) hemi.intensity = settings.hemiCapture;
      for (const p of probes) {
        let rt = null;
        if (pass === 0 && !p.infinite) {
          let best = null;
          for (const pos of candidates(p)) {
            const r = capture(pos); bake(p, r);
            const m = measure(p);
            const score = probeOk(m) ? 0 : (m.mean / settings.probeMaxMean + m.max / settings.probeMaxPeak + m.dark * 4);
            if (!best || score < best.score) { if (best) best.rt.dispose(); best = { rt: r, pos, m, score }; } else r.dispose();
            if (score === 0) break;
          }
          if (best.pos !== p.pos) { p.pos.copy(best.pos); bake(p, best.rt); }
          p.stats = best.m;
          rt = best.rt;
        } else {
          rt = capture(p.pos);
          bake(p, rt);
        }
        const old = probeEnv.get(p.id);
        if (old && old !== rt) old.dispose();
        probeEnv.set(p.id, rt);
      }
      if (pass === 0) {
        setProbes({ atlas: atlasState.atlas.texture, width: atlasState.width, height: atlasState.height, probes, levels: atlasState.levels, specular: settings.probeSpecular, diffuse: settings.probeDiffuse });
        hemi.intensity = settings.hemiFinal;
      }
    }
    // bounce compensation: a closed white room keeps bouncing light far beyond the 1-2 captured bounces; lift the indirect
    // light of dim rooms toward a common level (the eye-adaptation in post does the rest)
    for (const p of probes) {
      if (p.infinite) { p.gain = 1; continue; }
      const m = measure(p); p.final = m;
      p.gain = Math.min(settings.bounceMax, Math.max(1, Math.pow(settings.bounceTarget / Math.max(1e-3, m.mean), settings.bounceExp)));
    }
    setProbeGains(probes.map((p) => p.gain));
    // keep memory modest below the high tier: only the living-room / first probe stays as a regular env map
    if (Q.name !== 'high') {
      const keep = probes.find((p) => p.id === 'living') || probes[0];
      for (const [id, rt] of probeEnv) if (id !== keep.id) { rt.dispose(); probeEnv.delete(id); }
    }
    const keepP = probes.find((p) => p.id === 'living') || probes[0];
    envMap = probeEnv.get(keepP.id)?.texture || null;
    return performance.now() - t0;
  }
  let probeMs = 0;
  if (Q.envProbes && probes.length) {
    setupAtlas(probes.length);
    probeMs = captureAll(Q.name === 'high' ? 2 : 1);
  } else {
    // single capture in the living room -> global env map (no box projection)
    const living = ROOMS.find((r) => r.id === 'living');
    const pos = living ? V3((living.x0 + living.x1) / 2, 1.4, (living.z0 + living.z1) / 2) : V3(0, 1.4, 0);
    hemi.intensity = settings.hemiNoProbes;
    const t0 = performance.now();
    const rt = capture(pos);
    probeEnv.set('living', rt);
    envMap = rt.texture;
    probeMs = performance.now() - t0;
  }
  dome.position.copy(camera.position);

  const _p = new THREE.Vector3();
  function probeAt(pos) {
    if (!pos) return envMap;
    for (const p of probes) {
      if (p.infinite) continue;
      if (pos.x >= p.min.x && pos.y >= p.min.y && pos.z >= p.min.z && pos.x <= p.max.x && pos.y <= p.max.y && pos.z <= p.max.z) {
        const rt = probeEnv.get(p.id);
        return rt ? rt.texture : envMap;
      }
    }
    const o = probeEnv.get('outdoor');
    return o ? o.texture : envMap;
  }
  function recaptureProbes(bounces = 1) {
    if (!(Q.envProbes && probes.length)) return 0;
    for (const p of probes) { const rt = capture(p.pos); bake(p, rt); const old = probeEnv.get(p.id); if (old) old.dispose(); probeEnv.set(p.id, rt); }
    if (Q.name !== 'high') {
      const keep = probes.find((p) => p.id === 'living') || probes[0];
      for (const [id, rt] of probeEnv) if (id !== keep.id) { rt.dispose(); probeEnv.delete(id); }
    }
    envMap = (probeEnv.get('living') || probeEnv.get(probes[0].id))?.texture || envMap;
    api.envMap = envMap;
    dome.position.copy(camera.position);
    return bounces;
  }

  let first = true;
  function update(dt, cam) {
    if (first) { first = false; refreshShadows(); }   // pick up casters added after createLighting (items)
    updateMaterials(dt || 0);
    const c = cam || camera;
    dome.position.copy(c.position);
    if (lanterns) lanterns(dt || 0, c);
    void _p;
  }

  const api = {
    sun, hemi, lamps, backdrop, settings, envMap, probeAt, refreshShadows, update, recaptureProbes,
    probes: { list: probes, atlas: atlasState, captureMs: probeMs },
    setSunScale(k) { settings.sunScale = k; sun.intensity = SUN.intensity * k; },
    setSkyIntensity(k) { settings.skyIntensity = k; skyU.uSkyI.value = k; },
  };
  return api;
}

function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let _groundMat = null;
function groundMaterial() {
  if (_groundMat) return _groundMat;
  // lawn that fades into dry coastal scrub away from the villa
  _groundMat = new THREE.MeshStandardMaterial({ color: 0x55703a, roughness: 0.95, name: 'lawn_ring' });
  _groundMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noiseTexture() };
    sh.vertexShader = 'varying vec3 vGW;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vGW;\nuniform sampler2D uNoise;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        float n1 = texture2D( uNoise, vGW.xz * 0.02 ).r, n2 = texture2D( uNoise, vGW.xz * 0.11 ).g, n3 = texture2D( uNoise, vGW.xz * 0.7 ).a;
        float far = smoothstep( 22.0, 40.0, length( vGW.xz - vec2( 0.0, 4.0 ) ) );
        vec3 lush = vec3( 0.20, 0.30, 0.11 ), dry = vec3( 0.42, 0.36, 0.22 );
        diffuseColor.rgb = mix( lush, dry, clamp( far * 0.7 + ( n1 - 0.5 ) * 0.8, 0.0, 1.0 ) ) * ( 0.8 + 0.4 * n2 ) * ( 0.85 + 0.3 * n3 );
      }`);
  };
  applyProbes(_groundMat);
  return _groundMat;
}
