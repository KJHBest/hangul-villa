// Post-processing chain  [lookdev]
//   createPost({ renderer, scene, camera, Q }) -> { render(dt), setSize(w, h, pixelRatio), composer, passes, settings }
// Chain (HalfFloat, linear HDR until the final grade):
//   ScenePass (records the scene depth texture)
//   -> GTAOPass (Q.ao; half res, compute only)
//   -> LensPass (AO applied to the indirect-looking part of the image + auto-focus miniature DOF, Q.dof)
//   -> UnrealBloomPass (subtle, soft-knee clamped bright pass)
//   -> GradeOutputPass (warm filmic grade, split toning, gentle vignette, grain, then the renderer's tone mapping + sRGB)
//   -> SMAAPass (Q.smaa) | FXAAPass (medium)
import * as THREE from '../../lib/three/build/three.module.js';
import { EffectComposer } from '../../lib/three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from '../../lib/three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from '../../lib/three/addons/postprocessing/SMAAPass.js';
import { FXAAPass } from '../../lib/three/addons/postprocessing/FXAAPass.js';
import { GTAOPass } from '../../lib/three/addons/postprocessing/GTAOPass.js';
import { Pass, FullScreenQuad } from '../../lib/three/addons/postprocessing/Pass.js';

const FS_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;
const COMMON = /* glsl */`
float pfxLuma( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
vec3 pfxSafe( vec3 c ) { return ( any( isnan( c ) ) || any( isinf( c ) ) ) ? vec3( 0.0 ) : min( c, vec3( 6.0e4 ) ); }
float pfxHash( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }
float pfxViewZ( float d, vec2 nf ) { float ndc = d * 2.0 - 1.0; return 2.0 * nf.x * nf.y / max( nf.y + nf.x - ndc * ( nf.y - nf.x ), 1e-6 ); }`;

function halfTarget() {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  rt.texture.generateMipmaps = false;
  rt.texture.minFilter = THREE.LinearFilter; rt.texture.magFilter = THREE.LinearFilter;
  return rt;
}

// ------------------------------------------------------------------ scene
class ScenePass extends Pass {
  constructor(scene, camera, state) { super(); this.scene = scene; this.camera = camera; this.state = state; this.needsSwap = false; this.clear = true; }
  render(renderer, writeBuffer, readBuffer) {
    const oldAuto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    renderer.clear(true, true, false);
    renderer.render(this.scene, this.camera);
    renderer.autoClear = oldAuto;
    this.state.depth = readBuffer.depthTexture || null;
  }
}

// ------------------------------------------------------------------ AO + DOF
class LensPass extends Pass {
  constructor(state, { dof }) {
    super();
    this.state = state;
    this.dofEnabled = !!dof;
    this.rtA = halfTarget(); this.rtB = halfTarget();
    this.uniforms = {
      tDiffuse: { value: null }, tDepth: { value: null }, tAO: { value: null }, tBlur: { value: null },
      uNearFar: { value: new THREE.Vector2(0.1, 100) }, uAO: { value: 0 }, uTexel: { value: new THREE.Vector2() },
      uFocusUV: { value: new THREE.Vector2(0.5, 0.42) }, uFocusDist: { value: -1 }, uDof: { value: 0.006 },
      uMaxCoc: { value: 0.0065 }, uAspect: { value: 1 }, uHalfTexel: { value: new THREE.Vector2() },
    };
    const defs = { DOF: dof ? 1 : 0, USE_AO: 0 };
    const FOCUS = /* glsl */`
      float focusDist() {
        if ( uFocusDist > 0.0 ) return uFocusDist;
        float s = 0.0, w = 0.0;
        for ( int i = 0; i < 5; i ++ ) {
          vec2 o = vec2( i == 1 ? 1.0 : i == 2 ? -1.0 : 0.0, i == 3 ? 1.0 : i == 4 ? -1.0 : 0.0 ) * 0.012;
          float z = pfxViewZ( texture2D( tDepth, uFocusUV + o ).x, uNearFar );
          s += min( z, 60.0 ); w += 1.0;
        }
        return s / w;
      }
      float cocOf( float z, float zf ) { return clamp( uDof * abs( z - zf ) / max( z * zf, 1e-3 ), 0.0, uMaxCoc ); }`;
    // half-res prefilter: colour + CoC (in UV units of screen height)
    this.prefilter = new THREE.ShaderMaterial({
      name: 'DofPrefilter', defines: { ...defs }, uniforms: this.uniforms, vertexShader: FS_VERT,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse, tDepth; uniform vec2 uNearFar, uFocusUV, uTexel; uniform float uFocusDist, uDof, uMaxCoc;
        varying vec2 vUv;
        ${COMMON}
        ${FOCUS}
        void main() {
          float zf = focusDist();
          vec3 c = vec3( 0.0 ); float coc = 0.0;
          for ( int i = 0; i < 4; i ++ ) {
            vec2 o = vec2( i == 1 || i == 3 ? 0.5 : -0.5, i >= 2 ? 0.5 : -0.5 ) * uTexel;
            vec3 t = pfxSafe( texture2D( tDiffuse, vUv + o ).rgb );
            c += t / ( 1.0 + pfxLuma( t ) * 0.15 );   // tame fireflies
            coc = max( coc, cocOf( pfxViewZ( texture2D( tDepth, vUv + o ).x, uNearFar ), zf ) );
          }
          c *= 0.25;
          c /= max( 1.0 - pfxLuma( c ) * 0.15, 0.2 );
          gl_FragColor = vec4( c, coc );
        }`,
      depthTest: false, depthWrite: false,
    });
    // half-res gather blur (golden-angle disc, scatter-as-gather weights)
    this.blur = new THREE.ShaderMaterial({
      name: 'DofBlur', uniforms: { tSrc: { value: null }, uAspect: this.uniforms.uAspect, uMaxCoc: this.uniforms.uMaxCoc },
      vertexShader: FS_VERT,
      fragmentShader: /* glsl */`
        uniform sampler2D tSrc; uniform float uAspect, uMaxCoc; varying vec2 vUv;
        void main() {
          vec4 c0 = texture2D( tSrc, vUv );
          float R = max( c0.a, 1e-5 );
          vec3 acc = c0.rgb; float wsum = 1.0;
          const int N = 28;
          for ( int i = 1; i < N; i ++ ) {
            float r = sqrt( float( i ) / float( N ) ) * uMaxCoc;
            float a = float( i ) * 2.39996;
            vec2 uv = vUv + vec2( cos( a ) / uAspect, sin( a ) ) * r;
            vec4 t = texture2D( tSrc, uv );
            float w = smoothstep( r - 0.0015, r + 0.0005, max( t.a, min( R, t.a * 2.0 + R * 0.5 ) ) );
            acc += t.rgb * w; wsum += w;
          }
          gl_FragColor = vec4( acc / wsum, R );
        }`,
      depthTest: false, depthWrite: false,
    });
    this.composite = new THREE.ShaderMaterial({
      name: 'LensComposite', defines: { ...defs }, uniforms: this.uniforms, vertexShader: FS_VERT,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse, tDepth, tAO, tBlur; uniform vec2 uNearFar, uFocusUV; uniform float uAO, uFocusDist, uDof, uMaxCoc;
        varying vec2 vUv;
        ${COMMON}
        ${FOCUS}
        void main() {
          vec3 c = pfxSafe( texture2D( tDiffuse, vUv ).rgb );
        #if USE_AO
          float ao = texture2D( tAO, vUv ).r;
          // AO reads as contact shadow: full in the indirect-lit range, eased off in sun patches
          float l = pfxLuma( c );
          float k = uAO * ( 1.0 - 0.6 * smoothstep( 0.6, 2.5, l ) );
          c *= mix( 1.0, ao, k );
        #endif
        #if DOF
          float d = texture2D( tDepth, vUv ).x;
          float coc = cocOf( pfxViewZ( d, uNearFar ), focusDist() );
          vec4 b = texture2D( tBlur, vUv );
          float t = smoothstep( 0.0008, 0.0035, coc );
          c = mix( c, b.rgb, t );
        #endif
          gl_FragColor = vec4( c, 1.0 );
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.composite);
  }
  setSize(w, h) {
    const hw = Math.max(1, Math.round(w / 2)), hh = Math.max(1, Math.round(h / 2));
    this.rtA.setSize(hw, hh); this.rtB.setSize(hw, hh);
    this.uniforms.uTexel.value.set(1 / Math.max(1, w), 1 / Math.max(1, h));
    this.uniforms.uAspect.value = w / Math.max(1, h);
  }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.uniforms, st = this.state;
    u.tDiffuse.value = readBuffer.texture;
    u.tDepth.value = st.depth;
    u.uNearFar.value.set(st.camera.near, st.camera.far);
    const useAO = !!(st.ao && st.aoEnabled);
    if (this.composite.defines.USE_AO !== (useAO ? 1 : 0)) { this.composite.defines.USE_AO = useAO ? 1 : 0; this.composite.needsUpdate = true; }
    u.tAO.value = useAO ? st.ao : null;
    const dofOn = this.dofEnabled && st.depth && u.uDof.value > 0;
    if (this.composite.defines.DOF !== (dofOn ? 1 : 0)) { this.composite.defines.DOF = dofOn ? 1 : 0; this.composite.needsUpdate = true; }
    if (dofOn) {
      this.quad.material = this.prefilter; renderer.setRenderTarget(this.rtA); this.quad.render(renderer);
      this.blur.uniforms.tSrc.value = this.rtA.texture;
      this.quad.material = this.blur; renderer.setRenderTarget(this.rtB); this.quad.render(renderer);
      u.tBlur.value = this.rtB.texture;
    }
    this.quad.material = this.composite;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  dispose() { this.rtA.dispose(); this.rtB.dispose(); this.prefilter.dispose(); this.blur.dispose(); this.composite.dispose(); }
}

// ------------------------------------------------------------------ grade + tone map + sRGB
class GradeOutputPass extends Pass {
  constructor() {
    super();
    this.uniforms = {
      tDiffuse: { value: null }, toneMappingExposure: { value: 1 }, uTime: { value: 0 }, uAspect: { value: 1 },
      uWB: { value: new THREE.Vector3(1.03, 1.0, 0.95) },
      uContrast: { value: 1.06 }, uSaturation: { value: 1.05 }, uSplit: { value: 0.5 },
      uShadowTint: { value: new THREE.Vector3(0.96, 1.0, 1.07) }, uHighTint: { value: new THREE.Vector3(1.07, 1.0, 0.9) },
      uVignette: { value: 0.22 }, uGrain: { value: 0.018 }, uLift: { value: new THREE.Vector3(0.0022, 0.0018, 0.0016) },
      tAdapt: { value: null }, uAE: { value: 1 }, uKey: { value: 0.34 }, uAEMin: { value: 0.6 }, uAEMax: { value: 2.5 },
    };
    this.ae = new AutoExposure(this.uniforms);
    this.material = new THREE.ShaderMaterial({
      name: 'GradeOutput', uniforms: this.uniforms, vertexShader: FS_VERT,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse; uniform float uTime, uAspect, uContrast, uSaturation, uSplit, uVignette, uGrain;
        uniform vec3 uWB, uShadowTint, uHighTint, uLift;
        uniform sampler2D tAdapt; uniform float uAE, uKey, uAEMin, uAEMax;
        #include <tonemapping_pars_fragment>
        varying vec2 vUv;
        ${COMMON}
        vec3 normTint( vec3 t ) { return t / max( pfxLuma( t ), 1e-3 ); }
        void main() {
          vec3 c = pfxSafe( texture2D( tDiffuse, vUv ).rgb ) * uWB;
          if ( uAE > 0.5 ) {   // eye adaptation: exposure from the metered (smoothed) scene luminance
            float La = max( texture2D( tAdapt, vec2( 0.5 ) ).r, 1e-4 );
            float ex = clamp( uKey / La, uAEMin, uAEMax );
            c *= ex;
            // chromatic adaptation: in the bounce-lit rooms the eye neutralises the orange/pink cast (white walls read white)
            c *= mix( vec3( 1.0 ), vec3( 0.93, 1.0, 1.1 ), clamp( ( ex - 1.0 ) / 1.6, 0.0, 1.0 ) * 0.75 );
          }
          c = 0.18 * pow( max( c, vec3( 0.0 ) ) / 0.18 + 1e-6, vec3( uContrast ) );
          float l = pfxLuma( c ), t = l / ( l + 0.6 );
          c *= mix( vec3( 1.0 ), normTint( uShadowTint ), ( 1.0 - smoothstep( 0.0, 0.45, t ) ) * uSplit );
          c *= mix( vec3( 1.0 ), normTint( uHighTint ), smoothstep( 0.35, 0.95, t ) * uSplit );
          c += uLift * ( 1.0 - smoothstep( 0.0, 0.3, t ) );
          l = pfxLuma( c );
          c = max( mix( vec3( l ), c, uSaturation ), vec3( 0.0 ) );
          vec2 d = ( vUv - 0.5 ) * vec2( uAspect, 1.0 );
          float v = smoothstep( 0.25, 1.05, dot( d, d ) * 1.6 );
          c *= mix( vec3( 1.0 ), vec3( 0.86, 0.80, 0.76 ) * ( 1.0 - uVignette ), v );
          float n = pfxHash( gl_FragCoord.xy + fract( uTime * 7.31 ) * vec2( 113.7, 271.3 ) ) + pfxHash( gl_FragCoord.xy * 1.37 + fract( uTime * 3.17 ) * vec2( 57.1, 19.9 ) ) - 1.0;
          c *= 1.0 + n * uGrain;
          vec4 o = vec4( c, 1.0 );
        #if defined( ACES_FILMIC_TONE_MAPPING )
          o.rgb = ACESFilmicToneMapping( o.rgb );
        #elif defined( AGX_TONE_MAPPING )
          o.rgb = AgXToneMapping( o.rgb );
        #elif defined( NEUTRAL_TONE_MAPPING )
          o.rgb = NeutralToneMapping( o.rgb );
        #elif defined( REINHARD_TONE_MAPPING )
          o.rgb = ReinhardToneMapping( o.rgb );
        #elif defined( LINEAR_TONE_MAPPING )
          o.rgb = LinearToneMapping( o.rgb );
        #elif defined( CINEON_TONE_MAPPING )
          o.rgb = CineonToneMapping( o.rgb );
        #endif
        #ifdef SRGB_TRANSFER
          o = sRGBTransferOETF( o );
        #endif
          gl_FragColor = o;
        }`,
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.quad = new FullScreenQuad(this.material);
    this._tm = null; this._cs = null;
  }
  setSize(w, h) { this.uniforms.uAspect.value = w / Math.max(1, h); }
  render(renderer, writeBuffer, readBuffer) {
    const tm = renderer.toneMapping, cs = renderer.outputColorSpace;
    if (tm !== this._tm || cs !== this._cs) {
      this._tm = tm; this._cs = cs;
      const d = {};
      if (THREE.ColorManagement.getTransfer(cs) === THREE.SRGBTransfer) d.SRGB_TRANSFER = '';
      const names = { [THREE.LinearToneMapping]: 'LINEAR', [THREE.ReinhardToneMapping]: 'REINHARD', [THREE.CineonToneMapping]: 'CINEON',
        [THREE.ACESFilmicToneMapping]: 'ACES_FILMIC', [THREE.AgXToneMapping]: 'AGX', [THREE.NeutralToneMapping]: 'NEUTRAL' };
      if (names[tm]) d[names[tm] + '_TONE_MAPPING'] = '';
      this.material.defines = d;
      this.material.needsUpdate = true;
    }
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    if (this.uniforms.uAE.value > 0.5) this.ae.run(renderer, readBuffer.texture, this.dt || 0);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  dispose() { this.material.dispose(); this.ae.dispose(); }
}

// ------------------------------------------------------------------ eye adaptation (all GPU, no read-back)
// 16x16 centre-weighted log-luminance meter (16 taps per texel) -> 1x1 average, blended over time with the previous value
// (ping-pong) -> the grade divides a key value by it. Rooms facing away from the sunset are lifted, the sun-flooded living
// room is held back, like a camera / eye walking from room to room.
class AutoExposure {
  constructor(gradeU) {
    this.gradeU = gradeU;
    const mk = (n) => { const rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); rt.texture.generateMipmaps = false; return rt; };
    this.lum = mk(16); this.ad = [mk(1), mk(1)]; this.i = 0; this.snap = true;
    this.speedUp = 2.2; this.speedDown = 1.3;     // 1/s: adapting to a brighter view is faster than to a darker one
    this.meter = new THREE.ShaderMaterial({
      name: 'AEMeter', uniforms: { tDiffuse: { value: null } }, vertexShader: FS_VERT,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse; varying vec2 vUv;
        ${COMMON}
        void main() {
          float s = 0.0, w = 0.0;
          for ( int j = 0; j < 4; j ++ ) for ( int i = 0; i < 4; i ++ ) {
            vec2 uv = vUv + ( vec2( float( i ), float( j ) ) - 1.5 ) / 64.0;
            float l = clamp( pfxLuma( pfxSafe( texture2D( tDiffuse, uv ).rgb ) ), 1e-3, 6.0 );   // windows / sun do not dominate
            vec2 d = uv - vec2( 0.5, 0.45 );
            float wt = 1.0 - 0.75 * clamp( dot( d, d ) * 3.2, 0.0, 1.0 );
            s += log( l ) * wt; w += wt;
          }
          gl_FragColor = vec4( s, w, 0.0, 1.0 );
        }`,
      depthTest: false, depthWrite: false,
    });
    this.adapt = new THREE.ShaderMaterial({
      name: 'AEAdapt', uniforms: { tLum: { value: null }, tPrev: { value: null }, uUp: { value: 1 }, uDown: { value: 1 } }, vertexShader: FS_VERT,
      fragmentShader: /* glsl */`
        uniform sampler2D tLum, tPrev; uniform float uUp, uDown; varying vec2 vUv;
        void main() {
          float s = 0.0, w = 0.0;
          for ( int j = 0; j < 16; j ++ ) for ( int i = 0; i < 16; i ++ ) { vec2 t = texelFetch( tLum, ivec2( i, j ), 0 ).rg; s += t.x; w += t.y; }
          float target = exp( s / max( w, 1e-4 ) );
          float prev = texelFetch( tPrev, ivec2( 0 ), 0 ).r;
          float k = target > prev ? uUp : uDown;
          float L = ( prev > 0.0 && prev < 1e4 ) ? exp( mix( log( prev ), log( target ), k ) ) : target;
          gl_FragColor = vec4( L, target, 0.0, 1.0 );
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.meter);
  }
  run(renderer, src, dt) {
    const prevRT = renderer.getRenderTarget();
    this.meter.uniforms.tDiffuse.value = src;
    this.quad.material = this.meter; renderer.setRenderTarget(this.lum); this.quad.render(renderer);
    const a = this.ad[this.i], b = this.ad[1 - this.i];
    const u = this.adapt.uniforms;
    u.tLum.value = this.lum.texture; u.tPrev.value = a.texture;
    const up = 1 - Math.exp(-Math.max(0, dt) * this.speedUp), down = 1 - Math.exp(-Math.max(0, dt) * this.speedDown);
    // "target > prev" = the view got brighter -> exposure must drop: use the faster rate
    u.uUp.value = this.snap ? 1 : up; u.uDown.value = this.snap ? 1 : down;
    this.snap = false;
    this.quad.material = this.adapt; renderer.setRenderTarget(b); this.quad.render(renderer);
    this.i = 1 - this.i;
    this.gradeU.tAdapt.value = b.texture;
    renderer.setRenderTarget(prevRT);
  }
  /** debug: [adapted, target] luminance (GPU read-back; tests only) */
  read(renderer) {
    const out = new Uint16Array(4);
    renderer.readRenderTargetPixels(this.ad[this.i], 0, 0, 1, 1, out);
    return [THREE.DataUtils.fromHalfFloat(out[0]), THREE.DataUtils.fromHalfFloat(out[1])];
  }
  dispose() { this.lum.dispose(); this.ad[0].dispose(); this.ad[1].dispose(); this.meter.dispose(); this.adapt.dispose(); }
}

// ------------------------------------------------------------------ bloom bright pass (soft knee, clamped)
function upgradeBloom(bloom, scale) {
  const uniforms = {
    tDiffuse: { value: null }, luminosityThreshold: { value: bloom.threshold }, smoothWidth: { value: 0.01 },
    defaultColor: { value: new THREE.Color(0, 0, 0) }, defaultOpacity: { value: 0 },
    uTexel: { value: new THREE.Vector2(1, 1) }, uKnee: { value: 0.5 }, uClamp: { value: 12.0 },
  };
  bloom.highPassUniforms = uniforms;
  bloom.materialHighPassFilter.dispose();
  bloom.materialHighPassFilter = new THREE.ShaderMaterial({
    name: 'BloomBrightPass', uniforms, vertexShader: FS_VERT,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse; uniform float luminosityThreshold, uKnee, uClamp; uniform vec2 uTexel; varying vec2 vUv;
      ${COMMON}
      vec3 tap( vec2 uv ) { vec3 c = pfxSafe( texture2D( tDiffuse, uv ).rgb ); return c * min( 1.0, uClamp / max( pfxLuma( c ), 1e-4 ) ); }
      void main() {
        vec3 c = 0.25 * ( tap( vUv + uTexel * vec2( -0.75, -0.75 ) ) + tap( vUv + uTexel * vec2( 0.75, -0.75 ) ) + tap( vUv + uTexel * vec2( -0.75, 0.75 ) ) + tap( vUv + uTexel * vec2( 0.75, 0.75 ) ) );
        float l = pfxLuma( c ), knee = luminosityThreshold * uKnee;
        float soft = clamp( l - luminosityThreshold + knee, 0.0, 2.0 * knee ); soft = soft * soft / ( 4.0 * knee + 1e-4 );
        gl_FragColor = vec4( c * max( soft, l - luminosityThreshold ) / max( l, 1e-4 ), 1.0 );
      }`,
    depthTest: false, depthWrite: false,
  });
  const tints = [[1, 1, 1], [1, 0.97, 0.92], [1, 0.93, 0.84], [1, 0.9, 0.78], [1, 0.86, 0.72]];
  for (let i = 0; i < bloom.bloomTintColors.length && i < tints.length; i++) bloom.bloomTintColors[i].set(...tints[i]);
  const baseSetSize = bloom.setSize.bind(bloom);
  bloom.setSize = (w, h) => {
    baseSetSize(Math.max(2, Math.round(w * scale * 2)), Math.max(2, Math.round(h * scale * 2)));
    uniforms.uTexel.value.set(1 / Math.max(1, w), 1 / Math.max(1, h));
  };
}

// ------------------------------------------------------------------ factory
export function createPost({ renderer, scene, camera, Q }) {
  const size = renderer.getSize(new THREE.Vector2());
  let pixelRatio = renderer.getPixelRatio();
  const state = { depth: null, ao: null, aoEnabled: true, camera };
  const needDepth = !!(Q.ao || Q.dof);

  const rt = new THREE.WebGLRenderTarget(Math.max(1, size.x * pixelRatio), Math.max(1, size.y * pixelRatio), { type: THREE.HalfFloatType });
  if (needDepth) {
    const dt = new THREE.DepthTexture(rt.width, rt.height);
    dt.type = THREE.FloatType;
    dt.minFilter = dt.magFilter = THREE.NearestFilter;
    rt.depthTexture = dt;
  }
  const composer = new EffectComposer(renderer, rt);   // renderTarget2 = clone (with its own depth texture)
  composer.setPixelRatio(pixelRatio);
  composer.setSize(size.x, size.y);

  const scenePass = new ScenePass(scene, camera, state);
  composer.addPass(scenePass);

  let gtao = null;
  if (Q.ao) {
    gtao = new GTAOPass(scene, camera, Math.max(1, size.x * pixelRatio / 2), Math.max(1, size.y * pixelRatio / 2), { depthTexture: rt.depthTexture });
    gtao.output = GTAOPass.OUTPUT.Off;
    gtao.needsSwap = false;
    gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.6, thickness: 1.2, scale: 1.0, samples: 12, distanceFallOff: 1.0, screenSpaceRadius: false });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    const baseSet = gtao.setSize.bind(gtao);
    gtao.setSize = (w, h) => baseSet(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
    const baseRender = gtao.render.bind(gtao);
    gtao.render = (r, wb, rb, dt, mask) => {
      if (state.depth) {
        gtao.gtaoMaterial.uniforms.tDepth.value = state.depth;
        gtao.pdMaterial.uniforms.tDepth.value = state.depth;
        gtao.depthTexture = state.depth;
      }
      baseRender(r, wb, rb, dt, mask);
      state.ao = gtao.pdRenderTarget.texture;
    };
    composer.addPass(gtao);
  }

  let lens = null;
  if (needDepth) { lens = new LensPass(state, { dof: Q.dof }); composer.addPass(lens); }
  if (lens) lens.uniforms.uAO.value = Q.ao ? 0.85 : 0;

  let bloom = null;
  if (Q.bloom) {
    bloom = new UnrealBloomPass(new THREE.Vector2(size.x * pixelRatio, size.y * pixelRatio), 0.22, 0.55, 1.6);
    upgradeBloom(bloom, Q.name === 'low' ? 0.25 : 0.5);
    composer.addPass(bloom);
  }
  const grade = new GradeOutputPass();
  composer.addPass(grade);
  let aa = null;
  if (Q.smaa) { aa = new SMAAPass(); composer.addPass(aa); }
  else if (Q.name === 'medium') { aa = new FXAAPass(); composer.addPass(aa); }
  composer.setSize(size.x, size.y);

  const settings = {
    get dofStrength() { return lens ? lens.uniforms.uDof.value : 0; },
    set dofStrength(v) { if (lens) lens.uniforms.uDof.value = v; },
    get focusDistance() { return lens ? lens.uniforms.uFocusDist.value : -1; },   // <= 0: auto-focus at focusUV
    set focusDistance(v) { if (lens) lens.uniforms.uFocusDist.value = v; },
    focusUV: lens ? lens.uniforms.uFocusUV.value : new THREE.Vector2(0.5, 0.42),
    get aoStrength() { return lens ? lens.uniforms.uAO.value : 0; },
    set aoStrength(v) { if (lens) lens.uniforms.uAO.value = v; },
    grade: grade.uniforms,
    bloom,
    /** eye adaptation on/off, key (target mid luminance), clamp range */
    get autoExposure() { return grade.uniforms.uAE.value > 0.5; },
    set autoExposure(v) { grade.uniforms.uAE.value = v ? 1 : 0; },
    exposure: grade.ae,
    snapExposure() { grade.ae.snap = true; },
    readExposure() { return grade.ae.read(renderer); },
  };

  let time = 0;
  function render(dt = 0.016) {
    if (!(dt >= 0)) dt = 0.016;
    time += dt;
    grade.uniforms.uTime.value = time;
    grade.dt = dt;
    composer.render(dt);
  }
  function setSize(w, h, pr) {
    if (pr && pr > 0) pixelRatio = pr;
    composer.setPixelRatio(pixelRatio);
    composer.setSize(w, h);
  }
  return { composer, render, setSize, settings, passes: { scenePass, gtao, lens, bloom, grade, aa } };
}
