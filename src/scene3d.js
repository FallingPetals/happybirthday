import * as THREE from 'three';
import { DEFAULT_QUALITY, PALETTE, QUALITY_PRESETS } from './config.js';

/**
 * 3D 星河爱心场景
 * ------------------------------------------------------------
 * 技术骨架与参考作品同源：Three.js + 自定义 GLSL 点精灵粒子 +
 * 低分辨率 3-pass Bloom + 程序化夜空合成。
 * 这里全部是原创实现：粉色香槟金粒子爱心、缓慢摆动镜头、心形跳动、
 * 聚拢 / 散成星河、点击撒星，并在最后交给 Canvas 2D 烟花秀。
 */

const TAU = Math.PI * 2;
const FOV = 46;
const WIDE_VIEW_SCALE = 1.6;
const WIDE_HEART_SCREEN_X = 0.32;
const ULTRA_WIDE_ASPECT = 2.2;
const ULTRA_WIDE_MIN_WIDTH = 1200;
const ULTRA_WIDE_HEART_SCREEN_X = 0.5;
const BOKEH_MAX_ASPECT = 3.8;
const NARROW_HEART_SCREEN_Y = 0.7;
const NARROW_HEART_DISTANCE = 28.5;
const DEFAULT_YAW = 0.28;
const DEFAULT_PITCH = 0.14;
const HEART_DISTANCE = 23.0;
const SWAY_AMOUNT = 0.27;
const SWAY_SPEED = 0.24;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smoothstep = (min, max, value) => {
  const t = clamp((value - min) / (max - min), 0, 1);
  return t * t * (3 - 2 * t);
};
const toRad = (deg) => (deg * Math.PI) / 180;

const POINT_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    if (d > 1.0) discard;
    float core = exp(-d * d * 8.0);
    float halo = pow(max(0.0, 1.0 - d), 2.6) * 0.55;
    float energy = 0.16 + core * 0.92 + halo * 0.38;
    gl_FragColor = vec4(vColor * energy * vAlpha * uOpacity, 1.0);
  }
`;

const HEART_VERTEX = /* glsl */ `
  uniform float uIntro;
  uniform float uScatter;
  uniform float uTime;
  uniform float uBeat;
  uniform float uSizeScale;
  uniform float uMaxPoint;
  uniform vec3 uRippleOrigin[3];
  uniform float uRippleAge[3];
  uniform float uRippleStrength[3];
  attribute vec3 aGalaxy;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aDelay;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float rise = smoothstep(aDelay * 0.26, aDelay * 0.26 + 0.74, uIntro);
    float g = rise * (1.0 - uScatter);

    vec3 galaxy = aGalaxy;
    float swirl = uTime * 0.055 + (1.0 - rise) * 0.95 + aPhase * 0.08;
    float cs = cos(swirl);
    float sn = sin(swirl);
    galaxy.xz = mat2(cs, -sn, sn, cs) * galaxy.xz;

    vec3 pos = mix(galaxy, position, g);
    float tw = 0.70 + 0.30 * sin(uTime * aSpeed * 1.6 + aPhase * 6.2831853);
    pos += vec3(
      sin(uTime * 0.8 + aPhase * 9.0),
      cos(uTime * 0.7 + aPhase * 7.0),
      0.0
    ) * 0.024 * (1.0 - g);
    pos *= 1.0 + uBeat * g;

    // Click / touch ripples travel out through the assembled heart and the
    // scattered galaxy, pushing particles outward and making them flare.
    float rippleGlow = 0.0;
    for (int i = 0; i < 3; i++) {
      vec3 delta = pos - uRippleOrigin[i];
      float dist = length(delta);
      float radius = uRippleAge[i] * 7.4;
      float width = 0.62 + uRippleAge[i] * 0.24;
      float band = exp(-pow((dist - radius) / width, 2.0)) * uRippleStrength[i];
      float fade = 1.0 - smoothstep(2.0, 3.5, uRippleAge[i]);
      float wave = band * fade;
      vec3 dir = delta / max(dist, 0.001);
      pos += dir * wave * 0.5;
      pos.z += sin(dist * 2.1 - uRippleAge[i] * 8.5) * wave * 0.28;
      rippleGlow += wave;
    }

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;

    float fade = smoothstep(0.0, 0.22, rise);
    vAlpha = fade * mix(0.76, 1.0, g) * (0.70 + 0.30 * tw) * 0.84 * (1.0 + rippleGlow * 1.45);
    vColor = aColor * 0.78 * (1.0 + uBeat * 5.0 * g) * (1.0 + rippleGlow * 2.5);
    float sz = aSize * (0.85 + 0.30 * tw) * mix(0.82, 1.0, g) * (1.0 + rippleGlow * 0.8);
    gl_PointSize = clamp(sz * uSizeScale / max(1.0, -mv.z), 1.0, uMaxPoint);
  }
`;

const FIELD_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uSpin;
  uniform float uSizeScale;
  uniform float uMaxPoint;
  uniform vec3 uRippleOrigin[3];
  uniform float uRippleAge[3];
  uniform float uRippleStrength[3];
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float a = uTime * uSpin;
    float cs = cos(a);
    float sn = sin(a);
    p.xz = mat2(cs, -sn, sn, cs) * p.xz;
    p.y += sin(uTime * aSpeed + aPhase * 6.2831853) * 0.09;

    float rippleGlow = 0.0;
    for (int i = 0; i < 3; i++) {
      vec3 delta = p - uRippleOrigin[i];
      float dist = length(delta);
      float radius = uRippleAge[i] * 7.4;
      float width = 0.68 + uRippleAge[i] * 0.25;
      float band = exp(-pow((dist - radius) / width, 2.0)) * uRippleStrength[i];
      float fade = 1.0 - smoothstep(2.0, 3.5, uRippleAge[i]);
      float wave = band * fade;
      vec3 dir = delta / max(dist, 0.001);
      p += dir * wave * 0.4;
      p.y += sin(dist * 1.8 - uRippleAge[i] * 7.0) * wave * 0.22;
      rippleGlow += wave;
    }

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.60 + 0.40 * sin(uTime * aSpeed * 1.4 + aPhase * 6.2831853);
    vColor = aColor * (1.0 + rippleGlow * 2.3);
    vAlpha = clamp((0.55 + 0.45 * tw) * (1.0 + rippleGlow * 1.1), 0.0, 1.0);
    gl_PointSize = clamp(aSize * (0.80 + 0.35 * tw) * (1.0 + rippleGlow * 0.65) * uSizeScale / max(1.0, -mv.z), 1.0, uMaxPoint);
  }
`;

const HEART_SPRITE_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uSizeScale;
  uniform float uMaxPoint;
  uniform float uPresence;
  uniform vec3 uRippleOrigin[3];
  uniform float uRippleAge[3];
  uniform float uRippleStrength[3];
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float span = 15.0;
    float local = fract((position.y + uTime * aSpeed * 0.35 + aPhase) / span);
    float y = -7.5 + local * span;
    float sway = sin(uTime * 0.45 + aPhase * 12.0) * (0.45 + 0.55 * sin(local * 3.14159265));
    vec3 pos = vec3(
      position.x + sway,
      y,
      position.z + cos(uTime * 0.32 + aPhase * 8.0) * 0.45
    );

    float rippleGlow = 0.0;
    for (int i = 0; i < 3; i++) {
      vec3 delta = pos - uRippleOrigin[i];
      float dist = length(delta);
      float radius = uRippleAge[i] * 7.4;
      float width = 0.7 + uRippleAge[i] * 0.28;
      float band = exp(-pow((dist - radius) / width, 2.0)) * uRippleStrength[i];
      float fade = 1.0 - smoothstep(2.0, 3.5, uRippleAge[i]);
      float wave = band * fade;
      vec3 dir = delta / max(dist, 0.001);
      pos += dir * wave * 0.42;
      pos.y += sin(dist * 2.0 - uRippleAge[i] * 8.0) * wave * 0.22;
      rippleGlow += wave;
    }

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    float edge = smoothstep(0.0, 0.1, local) * (1.0 - smoothstep(0.82, 1.0, local));
    float tw = 0.72 + 0.28 * sin(uTime * 1.3 + aPhase * 15.0);
    vAlpha = edge * uPresence * (0.44 + 0.32 * tw) * (1.0 + rippleGlow * 1.15);
    vColor = aColor * (0.86 + 0.32 * tw) * (1.0 + rippleGlow * 2.1);
    float sz = aSize * (0.82 + 0.32 * tw) * (1.0 + rippleGlow * 0.7);
    gl_PointSize = clamp(sz * uSizeScale / max(1.0, -mv.z), 1.0, uMaxPoint);
  }
`;

const HEART_SPRITE_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 sprite = texture2D(uMap, vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y));
    if (sprite.a < 0.02) discard;
    gl_FragColor = vec4(vColor * sprite.a * vAlpha, 1.0);
  }
`;

const SPARK_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    if (d > 1.0) discard;
    float core = exp(-d * d * 8.0);
    float halo = pow(max(0.0, 1.0 - d), 2.6) * 0.5;
    gl_FragColor = vec4(vColor * (0.3 + core * 1.3 + halo * 0.6) * vAlpha, 1.0);
  }
`;

const SPARK_VERTEX = /* glsl */ `
  uniform float uSizeScale;
  uniform float uMaxPoint;
  attribute vec3 aColor;
  attribute float aAlpha;
  attribute float aSize;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    vColor = aColor;
    vAlpha = aAlpha;
    gl_PointSize = clamp(aSize * uSizeScale / max(1.0, -mv.z), 1.0, uMaxPoint);
  }
`;

const BOKEH_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uSizeScale;
  uniform float uMaxPoint;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float drift = uTime * aSpeed;
    p.x += sin(drift * 0.21 + aPhase * 6.2831853) * 0.5;
    p.y += cos(drift * 0.17 + aPhase * 4.2) * 0.36;
    p.z += sin(drift * 0.13 + aPhase * 5.1) * 0.2;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float twinkle = 0.5 + 0.5 * sin(uTime * aSpeed * 0.7 + aPhase * 6.2831853);
    vColor = aColor;
    vAlpha = 0.22 + 0.52 * twinkle;
    gl_PointSize = clamp(aSize * uSizeScale / max(2.0, -mv.z), 10.0, uMaxPoint);
  }
`;

const BOKEH_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float d = length(p);
    if (d > 1.0) discard;
    // Soft out-of-focus disc plus a faint brighter rim: a lens bokeh, not a dot.
    float disc = smoothstep(1.0, 0.42, d);
    float rimT = (d - 0.8) / 0.18;
    float rim = exp(-rimT * rimT);
    float energy = disc * (0.14 + 0.1 * (1.0 - d)) + rim * 0.03;
    gl_FragColor = vec4(vColor * energy * vAlpha * uOpacity, 1.0);
  }
`;

const QUAD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const EXTRACT_FRAGMENT = /* glsl */ `
  uniform sampler2D tMap;
  uniform float uThreshold;
  varying vec2 vUv;

  void main() {
    vec3 c = texture2D(tMap, vUv).rgb;
    float brightness = max(c.r, max(c.g, c.b));
    float keep = max(brightness - uThreshold, 0.0) / max(brightness, 0.0001);
    gl_FragColor = vec4(c * keep, 1.0);
  }
`;

const BLUR_FRAGMENT = /* glsl */ `
  uniform sampler2D tMap;
  uniform vec2 uStep;
  varying vec2 vUv;

  void main() {
    vec3 sum = texture2D(tMap, vUv).rgb * 0.2270270;
    sum += texture2D(tMap, vUv + uStep * 1.3846154).rgb * 0.3162162;
    sum += texture2D(tMap, vUv - uStep * 1.3846154).rgb * 0.3162162;
    sum += texture2D(tMap, vUv + uStep * 3.2307692).rgb * 0.0702703;
    sum += texture2D(tMap, vUv - uStep * 3.2307692).rgb * 0.0702703;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const COMPOSITE_FRAGMENT = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform float uBloomStrength;
  uniform float uExposure;
  uniform float uTime;
  uniform float uAspect;
  uniform vec2 uCenter;
  uniform vec3 uSkyBase;
  uniform vec3 uSkyGlow;
  uniform vec3 uSkyWarm;
  uniform vec3 uSkyViolet;
  uniform vec2 uRippleScreen[3];
  uniform float uRippleAge[3];
  uniform float uRippleStrength[3];
  varying vec2 vUv;

  float lensDisc(vec2 p, vec2 c, float r) {
    float d = length(p - c) / max(r, 0.0001);
    return 1.0 - smoothstep(0.3, 1.0, d);
  }

  float lensRing(vec2 p, vec2 c, float r, float w) {
    float d = length(p - c);
    float t = (d - r) / max(w, 0.0001);
    return exp(-t * t);
  }

  void main() {
    vec3 hdr = texture2D(tScene, vUv).rgb;
    hdr += texture2D(tBloom, vUv).rgb * uBloomStrength;

    vec2 p = (vUv - uCenter) * vec2(uAspect, 1.0);
    float d = length(p);
    vec3 sky = uSkyBase;
    sky += uSkyGlow * exp(-d * d * 2.6);
    sky += uSkyWarm * exp(-d * d * 12.0);

    // Soft procedural nebula clouds in rose, violet and champagne light.
    float cloudA = sin(p.x * 1.85 + sin(p.y * 1.65 + uTime * 0.024) * 1.55 + uTime * 0.014);
    float cloudB = sin(p.y * 2.45 - p.x * 1.28 + cloudA * 1.7 - uTime * 0.019);
    float cloud = pow(
      clamp(cloudA * 0.5 + 0.5, 0.0, 1.0) * clamp(cloudB * 0.5 + 0.5, 0.0, 1.0),
      1.15
    );
    sky += (uSkyGlow * 0.48 + uSkyViolet * 0.68) * cloud * exp(-d * d * 0.78);

    float band = exp(-pow((p.y + p.x * 0.34 + 0.12) * 2.35, 2.0));
    band *= 0.66 + 0.34 * sin(p.x * 2.8 + uTime * 0.05);
    sky += (uSkyGlow * 0.27 + uSkyViolet * 0.09) * band;

    float ribbon = exp(-pow((p.y - p.x * 0.46 - 0.24) * 2.6, 2.0));
    ribbon *= 0.55 + 0.45 * sin(p.x * 2.1 - uTime * 0.04);
    sky += uSkyViolet * 0.08 * ribbon;
    hdr += sky;

    vec3 col = 1.0 - exp(-max(hdr, vec3(0.0)) * uExposure);
    col = pow(col, vec3(1.0 / 2.2));

    // Slow, breathing lens bokeh ghosts gliding across the screen.
    vec2 lensPoint = (vUv - 0.5) * vec2(uAspect, 1.0);
    float spread = min(uAspect * 0.5, 1.5);
    float fadeA = pow(0.5 + 0.5 * sin(uTime * 0.28 + 0.4), 3.0);
    float fadeB = pow(0.5 + 0.5 * sin(uTime * 0.22 + 2.7), 3.0);
    float fadeC = pow(0.5 + 0.5 * sin(uTime * 0.18 + 4.4), 3.0);
    vec2 flareA = vec2(-spread * 0.62 + sin(uTime * 0.064) * 0.2, 0.25 + cos(uTime * 0.052 + 1.4) * 0.12);
    vec2 flareB = vec2(spread * 0.7 + sin(uTime * 0.055 + 1.8) * 0.22, -0.28 + cos(uTime * 0.061 + 0.7) * 0.12);
    vec2 flareC = vec2(sin(uTime * 0.047 + 2.3) * 0.34, 0.02 + cos(uTime * 0.058 + 2.6) * 0.24);
    col += vec3(1.0, 0.67, 0.5) * (
      lensDisc(lensPoint, flareA, 0.36) * 0.07 + lensRing(lensPoint, flareA, 0.24, 0.04) * 0.016
    ) * fadeA;
    col += vec3(0.72, 0.48, 1.0) * (
      lensDisc(lensPoint, flareB, 0.44) * 0.055 + lensRing(lensPoint, flareB, 0.31, 0.045) * 0.012
    ) * fadeB;
    col += vec3(1.0, 0.82, 0.62) * (
      lensDisc(lensPoint, flareC, 0.28) * 0.045 + lensRing(lensPoint, flareC, 0.17, 0.03) * 0.01
    ) * fadeC;

    vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
    float vig = smoothstep(1.28, 0.35, length(q));
    col *= mix(0.62, 1.0, vig);

    // Luminous shockwave rings reinforce the particle ripple on click/tap.
    for (int i = 0; i < 3; i++) {
      vec2 rp = (vUv - uRippleScreen[i]) * vec2(uAspect, 1.0);
      float rd = length(rp);
      float radius = uRippleAge[i] * 0.26;
      float width = 0.026 + uRippleAge[i] * 0.015;
      float ring = exp(-pow((rd - radius) / width, 2.0)) * uRippleStrength[i];
      ring *= 1.0 - smoothstep(1.9, 3.5, uRippleAge[i]);
      col += vec3(0.95, 0.72, 0.82) * ring * 0.25;
      col += vec3(1.0, 0.9, 0.8) * pow(max(0.0, ring), 3.0) * 0.22;
    }

    float grain = fract(sin(dot(gl_FragCoord.xy + uTime * 17.0, vec2(12.9898, 78.233))) * 43758.5453);
    col += (grain - 0.5) * 0.016;
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

const FALLBACK_SKY = {
  base: new THREE.Color('#07030d'),
  glow: new THREE.Color('#69264f'),
  warm: new THREE.Color('#ff9f72'),
  violet: new THREE.Color('#9d4fd6'),
};

const PALETTE_LINEAR = {};
Object.keys(PALETTE).forEach((key) => {
  const color = new THREE.Color(PALETTE[key]);
  PALETTE_LINEAR[key] = [color.r, color.g, color.b];
});

function makeRng(seed) {
  let a = seed >>> 0;
  return function random() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function weightedKey(rng, entries) {
  const r = rng();
  let acc = 0;
  for (const [key, weight] of entries) {
    acc += weight;
    if (r <= acc) return key;
  }
  return entries[entries.length - 1][0];
}

function galaxyPoint(rng, index) {
  const kind = rng();
  if (kind < 0.085) {
    const radius = Math.pow(rng(), 1.6) * 2.0;
    const angle = rng() * TAU;
    return [Math.cos(angle) * radius, (rng() * 2 - 1) * 0.55, Math.sin(angle) * radius];
  }
  if (kind < 0.18) {
    const radius = 2.5 + Math.pow(rng(), 0.7) * 6.4;
    const angle = rng() * TAU;
    return [Math.cos(angle) * radius, (rng() * 2 - 1) * 2.8, Math.sin(angle) * radius * 0.8];
  }
  const arm = index % 3;
  const radius = 1.7 + Math.pow(rng(), 0.62) * 7.4;
  const angle = arm * (TAU / 3) + radius * 0.52 + (rng() - 0.5) * 0.5;
  const thick = (rng() * 2 - 1) * (0.1 + 0.11 * radius);
  const x = Math.cos(angle) * radius + (rng() - 0.5) * 0.4;
  const z = Math.sin(angle) * radius + (rng() - 0.5) * 0.4;
  const tilt = 0.52;
  const gy = thick * Math.cos(tilt) - z * Math.sin(tilt);
  const gz = z * Math.cos(tilt) + thick * Math.sin(tilt);
  return [x, gy, gz];
}

function buildHeartGeometry(count, sizeBoost) {
  const rng = makeRng(0x5eedb1);
  const positions = new Float32Array(count * 3);
  const galaxies = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const delays = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    const mode = rng();
    const t = rng() * TAU;
    // Clean 3D heart structure:
    //   rim   — one crisp luminous outline
    //   shell — smooth front/back surfaces that fill the silhouette
    //   mist  — soft inner stardust for depth, with no nested heart rings
    let rim;
    let kind;
    if (mode < 0.36) {
      kind = 'rim';
      rim = 1 - Math.pow(rng(), 2.0) * 0.085;
    } else if (mode < 0.82) {
      kind = 'shell';
      rim = Math.max(0.08, Math.sqrt(rng()));
    } else {
      kind = 'mist';
      rim = Math.sqrt(rng()) * 0.92;
    }

    const rawX = 16 * Math.pow(Math.sin(t), 3);
    const rawY = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    let hx = rawX * 0.285 * rim;
    let hy = (rawY + 2.5) * 0.315 * rim;
    const depth = 1.48 * Math.sqrt(Math.max(0, 1 - rim * rim));
    let hz;
    if (kind === 'rim') {
      hz = (rng() < 0.5 ? -1 : 1) * depth * 0.45 + (rng() * 2 - 1) * 0.32;
    } else if (kind === 'shell') {
      hz = (rng() < 0.5 ? -1 : 1) * depth * (0.88 + rng() * 0.12) + (rng() - 0.5) * 0.08;
    } else {
      hz = (rng() * 2 - 1) * depth * 0.88;
    }
    const jitter = kind === 'mist' ? 0.06 : kind === 'shell' ? 0.034 : 0.022;
    hx += (rng() - 0.5) * jitter;
    hy += (rng() - 0.5) * jitter;
    hz += (rng() - 0.5) * (kind === 'mist' ? 0.1 : 0.05);

    const idx = i * 3;
    positions[idx] = hx;
    positions[idx + 1] = hy + 0.06;
    positions[idx + 2] = hz;

    const yNorm = clamp((hy + 4.6) / 9.2, 0, 1);
    let colorName = 'rose';
    let intensity = 1;
    let pointSize = 0.07;
    if (kind === 'rim') {
      const sparkle = rng() < 0.055;
      if (sparkle) {
        colorName = rng() < 0.62 ? 'ivory' : 'champagne';
        intensity = 1.9;
        pointSize = 0.12 + rng() * 0.1;
      } else {
        const choice = rng();
        if (choice < 0.54) {
          colorName = rng() < 0.6 ? 'champagne' : 'gold';
          intensity = 1.1 + rng() * 0.42;
        } else if (choice < 0.8) {
          colorName = rng() < 0.46 ? 'ivory' : 'blush';
          intensity = 1.0 + rng() * 0.38;
        } else {
          colorName = rng() < 0.55 ? 'pink' : 'rose';
          intensity = 0.98 + rng() * 0.34;
        }
        pointSize = 0.052 + rng() * 0.046;
      }
    } else if (kind === 'shell') {
      const sparkle = rng() < 0.022;
      if (sparkle) {
        colorName = rng() < 0.55 ? 'ivory' : 'champagne';
        intensity = 1.75;
        pointSize = 0.1 + rng() * 0.075;
      } else {
        const goldChance = clamp(0.14 + yNorm * 0.24 + rim * 0.22, 0, 0.72);
        const choice = rng();
        if (choice < goldChance) {
          colorName = rng() < 0.56 ? 'champagne' : 'gold';
          intensity = 1.02 + rng() * 0.4;
          pointSize = 0.045 + rng() * 0.035;
        } else if (choice < goldChance + 0.16) {
          colorName = rng() < 0.5 ? 'blush' : 'ivory';
          intensity = 0.94 + rng() * 0.36;
          pointSize = 0.04 + rng() * 0.032;
        } else if (choice < goldChance + 0.62) {
          colorName = rng() < 0.5 ? 'rose' : 'hotPink';
          intensity = 0.94 + rng() * 0.38;
          pointSize = 0.045 + rng() * 0.035;
        } else {
          colorName = 'pink';
          intensity = 0.94 + rng() * 0.35;
          pointSize = 0.042 + rng() * 0.032;
        }
      }
    } else {
      const sparkle = rng() < 0.01;
      if (sparkle) {
        colorName = 'champagne';
        intensity = 1.4;
        pointSize = 0.075 + rng() * 0.05;
      } else {
        const choice = rng();
        if (choice < 0.3) colorName = 'hotPink';
        else if (choice < 0.65) colorName = 'rose';
        else if (choice < 0.9) colorName = 'pink';
        else colorName = 'blush';
        intensity = 0.56 + rng() * 0.32;
        pointSize = 0.026 + rng() * 0.028;
      }
    }
    const color = PALETTE_LINEAR[colorName];
    colors[idx] = color[0] * intensity;
    colors[idx + 1] = color[1] * intensity;
    colors[idx + 2] = color[2] * intensity;

    const galaxy = galaxyPoint(rng, i);
    galaxies[idx] = galaxy[0];
    galaxies[idx + 1] = galaxy[1];
    galaxies[idx + 2] = galaxy[2];

    sizes[i] = pointSize * sizeBoost;
    phases[i] = rng() * TAU;
    speeds[i] = 0.45 + rng() * 1.35;
    delays[i] = rng();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aGalaxy', new THREE.BufferAttribute(galaxies, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aDelay', new THREE.BufferAttribute(delays, 1));
  return geometry;
}

function buildDustGeometry(count) {
  const rng = makeRng(0xd0571e);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const tilt = 0.43;
  const arms = 5;

  for (let i = 0; i < count; i += 1) {
    let x;
    let y;
    let z;
    const zone = rng();
    if (zone < 0.15) {
      // A bright, dense galactic core behind the heart.
      const radius = 1.25 + Math.pow(rng(), 0.85) * 3.2;
      const angle = rng() * TAU;
      const thick = (rng() * 2 - 1) * (0.08 + 0.06 * radius);
      const dx = Math.cos(angle) * radius + (rng() - 0.5) * 0.35;
      const dz = Math.sin(angle) * radius + (rng() - 0.5) * 0.35;
      x = dx;
      z = dz * Math.cos(tilt) + thick * Math.sin(tilt);
      y = thick * Math.cos(tilt) - dz * Math.sin(tilt);
    } else if (zone < 0.35) {
      // Loose halo of stars surrounding the galactic plane.
      const radius = 2.8 + Math.pow(rng(), 0.62) * 9.6;
      const angle = rng() * TAU;
      x = Math.cos(angle) * radius;
      z = Math.sin(angle) * radius;
      y = (rng() * 2 - 1) * 3.6;
    } else {
      // Five sweeping spiral arms.
      const arm = i % arms;
      const radius = 3.3 + Math.pow(rng(), 0.6) * 10.2;
      const angle = arm * (TAU / arms) + radius * 0.29 + (rng() - 0.5) * 0.5;
      const thick = (rng() * 2 - 1) * (0.1 + 0.085 * radius);
      const dx = Math.cos(angle) * radius + (rng() - 0.5) * 0.5;
      const dz = Math.sin(angle) * radius + (rng() - 0.5) * 0.5;
      x = dx;
      z = dz * Math.cos(tilt) + thick * Math.sin(tilt);
      y = thick * Math.cos(tilt) - dz * Math.sin(tilt);
    }

    const idx = i * 3;
    positions[idx] = x;
    positions[idx + 1] = y;
    positions[idx + 2] = z;

    const bright = rng() < 0.055;
    const colorName = weightedKey(rng, [
      ['rose', 0.21],
      ['pink', 0.18],
      ['champagne', 0.17],
      ['gold', 0.1],
      ['blush', 0.14],
      ['violet', 0.13],
      ['ivory', 0.07],
    ]);
    const color = PALETTE_LINEAR[colorName];
    const intensity = bright ? 1.5 + rng() * 0.55 : 0.34 + rng() * 0.55;
    colors[idx] = color[0] * intensity;
    colors[idx + 1] = color[1] * intensity;
    colors[idx + 2] = color[2] * intensity;

    sizes[i] = bright ? 0.11 + rng() * 0.13 : 0.026 + rng() * 0.066;
    phases[i] = rng() * TAU;
    speeds[i] = 0.18 + rng() * 0.8;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  return geometry;
}

function buildStarGeometry(count) {
  const rng = makeRng(0x57a45);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    const yNorm = rng() * 2 - 1;
    const angle = rng() * TAU;
    const radial = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
    const radius = 65 + Math.pow(rng(), 0.55) * 40;
    const idx = i * 3;
    positions[idx] = Math.cos(angle) * radial * radius;
    positions[idx + 1] = yNorm * radius;
    positions[idx + 2] = Math.sin(angle) * radial * radius;

    const bright = rng() < 0.08;
    const colorName = weightedKey(rng, [
      ['ivory', 0.34],
      ['blush', 0.24],
      ['champagne', 0.18],
      ['pink', 0.14],
      ['violet', 0.1],
    ]);
    const color = PALETTE_LINEAR[colorName];
    const intensity = bright ? 1.55 + rng() * 0.65 : 0.44 + rng() * 0.76;
    colors[idx] = color[0] * intensity;
    colors[idx + 1] = color[1] * intensity;
    colors[idx + 2] = color[2] * intensity;
    sizes[i] = bright ? 0.24 + rng() * 0.22 : 0.075 + rng() * 0.12;
    phases[i] = rng() * TAU;
    speeds[i] = 0.14 + rng() * 0.48;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  return geometry;
}

function buildNebulaGeometry(count) {
  const rng = makeRng(0x8e6a11);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const tilt = 0.34;

  for (let i = 0; i < count; i += 1) {
    let x;
    let y;
    let z;
    const zone = rng();
    if (zone < 0.58) {
      // A very wide skirt of five soft spiral arms, stretched far to both sides.
      const arm = i % 5;
      const radius = 7.2 + Math.pow(rng(), 0.7) * 25.5;
      const angle = arm * (TAU / 5) + radius * 0.155 + (rng() - 0.5) * 0.72;
      const thick = (rng() * 2 - 1) * (0.18 + radius * 0.035);
      const dx = Math.cos(angle) * radius + (rng() - 0.5) * (0.7 + radius * 0.04);
      const dz = Math.sin(angle) * radius * 0.34;
      x = dx;
      z = dz * Math.cos(tilt) + thick * Math.sin(tilt);
      y = thick * Math.cos(tilt) - dz * Math.sin(tilt);
    } else if (zone < 0.88) {
      // Loose outer halo dust, intentionally much wider than it is deep.
      const angle = rng() * TAU;
      const radius = 8 + Math.pow(rng(), 0.7) * 24;
      x = Math.cos(angle) * radius * 1.12 + (rng() - 0.5) * 2;
      z = Math.sin(angle) * radius * 0.3 + (rng() - 0.5) * 1.2;
      y = (rng() * 2 - 1) * (1.2 + radius * 0.09);
    } else {
      // Far field sparkles reaching into the corners of very wide screens.
      x = (rng() * 2 - 1) * 34;
      z = (rng() * 2 - 1) * 9.5 - 1.5;
      y = (rng() * 2 - 1) * 8.5;
    }

    // Keep the field in front of the lens so wide-screen particles stay
    // readable instead of suddenly looming behind the camera.
    z = Math.min(z, 13);
    const idx = i * 3;
    positions[idx] = x;
    positions[idx + 1] = y;
    positions[idx + 2] = z;

    const distance = Math.sqrt(x * x + y * y + z * z);
    const falloff = 1 / (1 + Math.pow(distance / 23, 2) * 0.72);
    const bright = rng() < 0.055;
    const colorName = weightedKey(rng, [
      ['rose', 0.2],
      ['pink', 0.17],
      ['champagne', 0.2],
      ['violet', 0.17],
      ['blush', 0.13],
      ['ivory', 0.08],
      ['gold', 0.05],
    ]);
    const color = PALETTE_LINEAR[colorName];
    const intensity = (bright ? 0.95 + rng() * 0.45 : 0.24 + rng() * 0.38) * (0.62 + falloff * 0.55);
    colors[idx] = color[0] * intensity;
    colors[idx + 1] = color[1] * intensity;
    colors[idx + 2] = color[2] * intensity;
    sizes[i] = bright ? 0.11 + rng() * 0.12 : 0.026 + rng() * 0.075;
    phases[i] = rng() * TAU;
    speeds[i] = 0.1 + rng() * 0.46;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  return geometry;
}

function buildBokehGeometry(count) {
  const rng = makeRng(0xb0ce);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const halfTan = Math.tan(toRad(FOV * 0.5));

  for (let i = 0; i < count; i += 1) {
    // Camera-local space: these are deliberately close to the lens, so the
    // perspective term makes them grow and the bokeh shader keeps them soft.
    const depth = 3.6 + Math.pow(rng(), 0.75) * 12.5;
    const halfHeight = depth * halfTan * 1.16;
    const halfWidth = halfHeight * BOKEH_MAX_ASPECT;
    const idx = i * 3;
    positions[idx] = (rng() * 2 - 1) * halfWidth;
    positions[idx + 1] = (rng() * 2 - 1) * halfHeight;
    positions[idx + 2] = -depth;

    const colorName = weightedKey(rng, [
      ['rose', 0.25],
      ['pink', 0.2],
      ['champagne', 0.22],
      ['violet', 0.16],
      ['ivory', 0.1],
      ['blush', 0.07],
    ]);
    const color = PALETTE_LINEAR[colorName];
    const intensity = 0.5 + rng() * 0.55;
    colors[idx] = color[0] * intensity;
    colors[idx + 1] = color[1] * intensity;
    colors[idx + 2] = color[2] * intensity;
    sizes[i] = 0.16 + Math.pow(rng(), 1.35) * 0.86;
    phases[i] = rng() * TAU;
    speeds[i] = 0.08 + rng() * 0.3;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  return geometry;
}

function buildOrbitRingGeometry(count) {
  const rng = makeRng(0x0b17a1);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const rings = [
    {
      weight: 0.42,
      radius: 7.4,
      spread: 0.32,
      thickness: 0.06,
      tiltX: 0.44,
      tiltZ: 0.14,
      colors: [['rose', 0.45], ['champagne', 0.3], ['ivory', 0.25]],
    },
    {
      weight: 0.33,
      radius: 9.9,
      spread: 0.42,
      thickness: 0.07,
      tiltX: 0.98,
      tiltZ: -0.12,
      colors: [['champagne', 0.4], ['gold', 0.25], ['pink', 0.2], ['ivory', 0.15]],
    },
    {
      weight: 0.25,
      radius: 5.6,
      spread: 0.28,
      thickness: 0.05,
      tiltX: -0.3,
      tiltZ: 0.24,
      colors: [['violet', 0.35], ['blush', 0.3], ['rose', 0.35]],
    },
  ];

  for (let i = 0; i < count; i += 1) {
    const pick = rng();
    let ring = rings[0];
    if (pick > rings[0].weight) {
      ring = pick > rings[0].weight + rings[1].weight ? rings[2] : rings[1];
    }
    const angle = rng() * TAU;
    const radius = ring.radius + (rng() - 0.5) * ring.spread;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = (rng() - 0.5) * ring.thickness * 2;
    const cx = Math.cos(ring.tiltX);
    const sx = Math.sin(ring.tiltX);
    const y1 = y * cx - z * sx;
    const z1 = z * cx + y * sx;
    const cz = Math.cos(ring.tiltZ);
    const sz = Math.sin(ring.tiltZ);
    const idx = i * 3;
    positions[idx] = x * cz - y1 * sz;
    positions[idx + 1] = x * sz + y1 * cz;
    positions[idx + 2] = z1;

    const bright = rng() < 0.085;
    const colorName = weightedKey(rng, ring.colors);
    const color = PALETTE_LINEAR[colorName];
    const intensity = bright ? 1.55 + rng() * 0.45 : 0.55 + rng() * 0.55;
    colors[idx] = color[0] * intensity;
    colors[idx + 1] = color[1] * intensity;
    colors[idx + 2] = color[2] * intensity;
    sizes[i] = bright ? 0.06 + rng() * 0.06 : 0.02 + rng() * 0.035;
    phases[i] = rng() * TAU;
    speeds[i] = 0.2 + rng() * 0.7;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  return geometry;
}

function buildRisingHeartGeometry(count) {
  const rng = makeRng(0x1ea47);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const palette = [
    ['rose', 0.22],
    ['hotPink', 0.14],
    ['pink', 0.22],
    ['blush', 0.13],
    ['champagne', 0.12],
    ['gold', 0.05],
    ['ivory', 0.02],
    ['violet', 0.1],
  ];

  for (let i = 0; i < count; i += 1) {
    const idx = i * 3;
    positions[idx] = (rng() * 2 - 1) * 7.8;
    positions[idx + 1] = rng() * 15;
    positions[idx + 2] = (rng() * 2 - 1) * 3.6;
    const colorName = weightedKey(rng, palette);
    const color = PALETTE_LINEAR[colorName];
    const intensity = 1.0 + rng() * 0.48;
    colors[idx] = color[0] * intensity;
    colors[idx + 1] = color[1] * intensity;
    colors[idx + 2] = color[2] * intensity;
    sizes[i] = rng() < 0.15 ? 0.32 + rng() * 0.18 : 0.16 + rng() * 0.23;
    phases[i] = rng();
    speeds[i] = 0.55 + rng() * 0.7;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  return geometry;
}

function makeHeartSpriteTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2, size * 0.47);
  const radius = size * 0.37;
  ctx.beginPath();
  const steps = 84;
  for (let i = 0; i <= steps; i += 1) {
    const t = (i / steps) * TAU;
    const rawX = 16 * Math.pow(Math.sin(t), 3);
    const rawY = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5;
    const px = (rawX / 17) * radius;
    const py = -(rawY / 17) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.shadowColor = 'rgba(255, 255, 255, 0.95)';
  ctx.shadowBlur = size * 0.095;
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fill();
  ctx.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

class SparkBurst {
  constructor(max) {
    this.max = max;
    this.items = [];
    this.positions = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 3);
    this.alphas = new Float32Array(max);
    this.sizes = new Float32Array(max);
    this.geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.positions, 3);
    const colorAttr = new THREE.BufferAttribute(this.colors, 3);
    const alphaAttr = new THREE.BufferAttribute(this.alphas, 1);
    const sizeAttr = new THREE.BufferAttribute(this.sizes, 1);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    colorAttr.setUsage(THREE.DynamicDrawUsage);
    alphaAttr.setUsage(THREE.DynamicDrawUsage);
    sizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', posAttr);
    this.geometry.setAttribute('aColor', colorAttr);
    this.geometry.setAttribute('aAlpha', alphaAttr);
    this.geometry.setAttribute('aSize', sizeAttr);
    this.geometry.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uSizeScale: { value: 900 },
        uMaxPoint: { value: 128 },
      },
      vertexShader: SPARK_VERTEX,
      fragmentShader: SPARK_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
  }

  trigger(origin, count = 62) {
    const palette = ['champagne', 'ivory', 'pink', 'rose', 'blush'];
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * TAU;
      const up = (Math.random() - 0.2) * Math.PI;
      const speed = 0.9 + Math.pow(Math.random(), 1.6) * 3.8;
      const key = palette[Math.floor(Math.random() * palette.length)];
      const base = PALETTE_LINEAR[key];
      const intensity = 1.5 + Math.random() * 1.2;
      this.items.push({
        x: origin.x + (Math.random() - 0.5) * 0.25,
        y: origin.y + (Math.random() - 0.5) * 0.25,
        z: origin.z + (Math.random() - 0.5) * 0.25,
        vx: Math.cos(angle) * Math.cos(up) * speed,
        vy: Math.sin(up) * speed * 0.8 + 1.15,
        vz: Math.sin(angle) * Math.cos(up) * speed,
        age: 0,
        life: 0.65 + Math.random() * 0.85,
        size: 0.055 + Math.random() * 0.15,
        color: [base[0] * intensity, base[1] * intensity, base[2] * intensity],
        phase: Math.random() * TAU,
      });
    }
    if (this.items.length > this.max) {
      this.items.splice(0, this.items.length - this.max);
    }
  }

  update(dt) {
    let write = 0;
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const p = this.items[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.items.splice(i, 1);
        continue;
      }
      const drag = Math.pow(0.975, dt * 60);
      p.vx *= drag;
      p.vz *= drag;
      p.vy = p.vy * drag - 1.55 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
    for (let i = 0; i < this.items.length && write < this.max; i += 1) {
      const p = this.items[i];
      const fade = 1 - p.age / p.life;
      const twinkle = 0.7 + 0.3 * Math.sin(p.age * 32 + p.phase);
      const offset = write * 3;
      this.positions[offset] = p.x;
      this.positions[offset + 1] = p.y;
      this.positions[offset + 2] = p.z;
      this.colors[offset] = p.color[0];
      this.colors[offset + 1] = p.color[1];
      this.colors[offset + 2] = p.color[2];
      this.alphas[write] = fade * fade * twinkle;
      this.sizes[write] = p.size * (0.7 + 0.6 * fade);
      write += 1;
    }
    this.geometry.setDrawRange(0, write);
    const attrs = this.geometry.attributes;
    attrs.position.needsUpdate = true;
    attrs.aColor.needsUpdate = true;
    attrs.aAlpha.needsUpdate = true;
    attrs.aSize.needsUpdate = true;
  }

  setSizeUniforms(scale, maxPoint) {
    this.material.uniforms.uSizeScale.value = scale;
    this.material.uniforms.uMaxPoint.value = maxPoint;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}

class ShootingStar {
  constructor(initialCooldown = 5.5) {
    this.positions = new Float32Array(12);
    this.geometry = new THREE.BufferGeometry();
    const positionAttr = new THREE.BufferAttribute(this.positions, 3);
    positionAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', positionAttr);
    this.geometry.setAttribute(
      'uv',
      new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), 2),
    );
    this.geometry.setIndex([0, 1, 2, 2, 1, 3]);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Vector3(2.0, 1.4, 1.2) },
        uOpacity: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float side = (vUv.y - 0.5) * 2.0;
          float along = clamp(vUv.x, 0.0, 1.0);
          float head = exp(-pow((along - 0.94) * 17.0, 2.0)) * exp(-side * side * 5.0);
          float tail = pow(along, 2.25) * smoothstep(0.0, 0.12, along);
          float core = exp(-side * side * (10.0 - 5.0 * along));
          vec3 color = uColor * (tail * core * 0.65 + head * 1.05)
                     + vec3(1.0, 0.95, 0.88) * (head * 1.1 + tail * core * 0.25 * pow(along, 4.0));
          gl_FragColor = vec4(color * uOpacity, 1.0);
        }
      `,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 5;
    this.active = false;
    this.cooldown = initialCooldown;
    this.age = 0;
    this.duration = 1.35;
    this.speed = 38;
    this.trailLength = 14;
    this.halfWidth = 0.22;
    this.start = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.head = new THREE.Vector3();
    this.tail = new THREE.Vector3();
    this.side = new THREE.Vector3();
    this.viewDir = new THREE.Vector3();
    this.tmp = new THREE.Vector3();
    this.tmpUp = new THREE.Vector3();
    this.tmpRight = new THREE.Vector3();
  }

  _spawn(camera) {
    camera.updateMatrixWorld();
    this.tmp.setFromMatrixColumn(camera.matrixWorld, 0).normalize(); // right
    this.tmpUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize(); // up
    this.tmpRight.copy(this.tmp);
    const forward = this.viewDir.setFromMatrixColumn(camera.matrixWorld, 2).multiplyScalar(-1).normalize();
    const sign = Math.random() < 0.5 ? 1 : -1;
    this.start.copy(camera.position)
      .addScaledVector(forward, 48 + Math.random() * 10)
      .addScaledVector(this.tmpRight, sign * (13 + Math.random() * 10))
      .addScaledVector(this.tmpUp, 8 + Math.random() * 8);
    const travelSide = -sign * (26 + Math.random() * 14);
    const travelDown = -(12 + Math.random() * 8);
    const travelDepth = (Math.random() - 0.5) * 12;
    this.direction
      .set(0, travelDown, 0)
      .addScaledVector(this.tmpRight, travelSide)
      .addScaledVector(forward, travelDepth)
      .normalize();
    this.duration = 1.1 + Math.random() * 0.45;
    this.speed = 32 + Math.random() * 12;
    this.trailLength = 12 + Math.random() * 6;
    this.halfWidth = 0.18 + Math.random() * 0.09;
    this.age = 0;
    this.active = true;
    this.mesh.visible = true;
  }

  update(dt, camera, introProgress) {
    if (introProgress < 0.98) {
      this.mesh.visible = false;
      return;
    }
    if (!this.active) {
      this.cooldown -= dt;
      if (this.cooldown > 0) return;
      this._spawn(camera);
    }
    this.age += dt;
    const p = this.age / this.duration;
    if (p >= 1) {
      this.active = false;
      this.mesh.visible = false;
      this.cooldown = 4.6 + Math.random() * 4.4;
      return;
    }
    const fadeIn = Math.min(1, p / 0.15);
    const fadeOut = 1 - Math.max(0, Math.min(1, (p - 0.65) / 0.35));
    this.material.uniforms.uOpacity.value = fadeIn * fadeIn * fadeOut * fadeOut * 0.95;

    const travel = this.speed * this.age;
    this.head.copy(this.start).addScaledVector(this.direction, travel);
    const length = Math.min(this.trailLength, travel * 0.85 + 0.8);
    this.tail.copy(this.head).addScaledVector(this.direction, -length);
    this.viewDir.subVectors(camera.position, this.head).normalize();
    this.side.crossVectors(this.direction, this.viewDir);
    if (this.side.lengthSq() < 1e-6) this.side.set(0, 1, 0);
    else this.side.normalize();
    this.side.multiplyScalar(this.halfWidth);

    const a = this.positions;
    a[0] = this.tail.x - this.side.x; a[1] = this.tail.y - this.side.y; a[2] = this.tail.z - this.side.z;
    a[3] = this.tail.x + this.side.x; a[4] = this.tail.y + this.side.y; a[5] = this.tail.z + this.side.z;
    a[6] = this.head.x - this.side.x; a[7] = this.head.y - this.side.y; a[8] = this.head.z - this.side.z;
    a[9] = this.head.x + this.side.x; a[10] = this.head.y + this.side.y; a[11] = this.head.z + this.side.z;
    this.geometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}

export class BirthdayScene3D {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.options = options;
    this.onFirstFrame = options.onFirstFrame || (() => {});
    this.onIntroStart = options.onIntroStart || (() => {});
    this.onIntroReveal = options.onIntroReveal || (() => {});
    this.onIntroComplete = options.onIntroComplete || (() => {});
    this.onSpark = options.onSpark || (() => {});
    this.onCanvasTap = options.onCanvasTap || (() => {});
    this.onError = options.onError || (() => {});
    this.onFps = options.onFps || (() => {});
    this.reducedMotion = Boolean(options.reducedMotion);

    this.quality = QUALITY_PRESETS[options.quality] ? options.quality : DEFAULT_QUALITY;
    this.qualityPreset = QUALITY_PRESETS[this.quality];
    this.kind = 'webgl';
    this.isWebGL = true;

    this.introDuration = this.reducedMotion ? 1.4 : 3.6;
    this.introElapsed = 0;
    this.introProgress = 0;
    this.introActive = false;
    this.introDone = false;
    this.introRevealed = false;

    this.scatter = 0;
    this.scatterTarget = 0;
    this.paused = this.reducedMotion;
    this.autoSway = !this.reducedMotion;
    this.running = false;
    this.suspended = false;
    this.raf = 0;
    this.lastTs = 0;
    this.elapsed = 0;
    this.fpsFrames = 0;
    this.fpsWindowStart = 0;
    this.currentFps = 0;
    this._firstFrame = false;
    this._resizePending = false;
    this._resizeRaf = 0;

    this.swayBase = DEFAULT_YAW;
    this.swayPhase = 0;
    this.swayAmp = SWAY_AMOUNT;
    this.yaw = DEFAULT_YAW;
    this.targetYaw = DEFAULT_YAW;
    this.pitch = DEFAULT_PITCH;
    this.targetPitch = DEFAULT_PITCH;
    this.distance = HEART_DISTANCE;
    this.targetDistance = HEART_DISTANCE;
    this.baseDistance = HEART_DISTANCE;
    this.lookTarget = new THREE.Vector3(0, 0, 0);
    this.lookTargetY = 0;
    this.layout = null;
    this.renderW = 0;
    this.renderH = 0;
    this.cssW = 0;
    this.cssH = 0;
    this.viewAspect = 1;
    this.wide = true;
    this.ultraWide = false;
    this.heartScreenX = WIDE_HEART_SCREEN_X;
    this.pointScale = 900;
    this.maxPoint = 128;

    this.pointers = new Map();
    this._dragging = false;
    this._tap = null;
    this._tapMoved = false;
    this._pinchDistance = 0;
    this._pinchStarted = false;

    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._camDir = new THREE.Vector3();
    this._plane = new THREE.Plane();
    this._planeNormal = new THREE.Vector3();
    this._sparkPoint = new THREE.Vector3();
    this._planeOrigin = new THREE.Vector3(0, 0, 0);

    this.ripples = [0, 1, 2].map(() => ({
      origin: new THREE.Vector3(0, 0, 0),
      age: 4.0,
      strength: 0,
    }));
    this.rippleOriginValues = this.ripples.map((ripple) => ripple.origin);
    this.rippleAgeValues = [4.0, 4.0, 4.0];
    this.rippleStrengthValues = [0, 0, 0];
    this.rippleUniformEntries = {
      uRippleOrigin: { value: this.rippleOriginValues },
      uRippleAge: { value: this.rippleAgeValues },
      uRippleStrength: { value: this.rippleStrengthValues },
    };
    this.rippleScreenValues = this.ripples.map(() => new THREE.Vector2(0.5, 0.5));
    this.rippleCompositeUniformEntries = {
      uRippleScreen: { value: this.rippleScreenValues },
      uRippleAge: this.rippleUniformEntries.uRippleAge,
      uRippleStrength: this.rippleUniformEntries.uRippleStrength,
    };
    this.rippleCursor = 0;

    this._initRenderer();
    this._initScene();
    this._initPostProcessing();
    this._bindEvents();
    this._rebuildPointSystems();
    this._resize(true);
    this._startLoop();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.autoClear = false;
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.setPixelRatio(1);
    const gl = this.renderer.getContext();
    const pointRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
    this.glMaxPointSize = pointRange && pointRange[1] ? pointRange[1] : 128;
    this.halfFloat = Boolean(
      this.renderer.capabilities.isWebGL2
      && (gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float')),
    );
    this.maxPoint = Math.min(160, this.glMaxPointSize);
    this.maxBokehPoint = Math.min(340, this.glMaxPointSize);
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 230);
    this.camera.position.set(0, 2, HEART_DISTANCE);

    this.heartMaterial = new THREE.ShaderMaterial({
      uniforms: {
        ...this.rippleUniformEntries,
        uIntro: { value: 0 },
        uScatter: { value: 0 },
        uTime: { value: 0 },
        uBeat: { value: 0 },
        uSizeScale: { value: 900 },
        uMaxPoint: { value: 128 },
        uOpacity: { value: 1 },
      },
      vertexShader: HEART_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.dustMaterial = new THREE.ShaderMaterial({
      uniforms: {
        ...this.rippleUniformEntries,
        uTime: { value: 0 },
        uSpin: { value: 0.018 },
        uSizeScale: { value: 900 },
        uMaxPoint: { value: 128 },
        uOpacity: { value: 0.58 },
      },
      vertexShader: FIELD_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.starMaterial = new THREE.ShaderMaterial({
      uniforms: {
        ...this.rippleUniformEntries,
        uTime: { value: 0 },
        uSpin: { value: 0.0035 },
        uSizeScale: { value: 900 },
        uMaxPoint: { value: 128 },
        uOpacity: { value: 0.88 },
      },
      vertexShader: FIELD_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.orbitMaterial = new THREE.ShaderMaterial({
      uniforms: {
        ...this.rippleUniformEntries,
        uTime: { value: 0 },
        uSpin: { value: 0.045 },
        uSizeScale: { value: 900 },
        uMaxPoint: { value: 128 },
        uOpacity: { value: 0.78 },
      },
      vertexShader: FIELD_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.nebulaMaterial = new THREE.ShaderMaterial({
      uniforms: {
        ...this.rippleUniformEntries,
        uTime: { value: 0 },
        uSpin: { value: 0.0032 },
        uSizeScale: { value: 900 },
        uMaxPoint: { value: 128 },
        uOpacity: { value: 0.56 },
      },
      vertexShader: FIELD_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.bokehMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSizeScale: { value: 900 },
        uMaxPoint: { value: 340 },
        uOpacity: { value: 0.62 },
      },
      vertexShader: BOKEH_VERTEX,
      fragmentShader: BOKEH_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.heartSpriteTexture = makeHeartSpriteTexture();
    this.risingHeartMaterial = new THREE.ShaderMaterial({
      uniforms: {
        ...this.rippleUniformEntries,
        uTime: { value: 0 },
        uSizeScale: { value: 900 },
        uMaxPoint: { value: 128 },
        uPresence: { value: 0 },
        uMap: { value: this.heartSpriteTexture },
      },
      vertexShader: HEART_SPRITE_VERTEX,
      fragmentShader: HEART_SPRITE_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.heartPoints = new THREE.Points(new THREE.BufferGeometry(), this.heartMaterial);
    this.heartPoints.frustumCulled = false;
    this.heartPoints.renderOrder = 2;

    this.dustPoints = new THREE.Points(new THREE.BufferGeometry(), this.dustMaterial);
    this.dustPoints.frustumCulled = false;
    this.dustPoints.renderOrder = 1;

    this.starPoints = new THREE.Points(new THREE.BufferGeometry(), this.starMaterial);
    this.starPoints.frustumCulled = false;
    this.starPoints.renderOrder = 0;

    this.ringPoints = new THREE.Points(new THREE.BufferGeometry(), this.orbitMaterial);
    this.ringPoints.frustumCulled = false;
    this.ringPoints.renderOrder = 1;

    this.risingHeartPoints = new THREE.Points(new THREE.BufferGeometry(), this.risingHeartMaterial);
    this.risingHeartPoints.frustumCulled = false;
    this.risingHeartPoints.renderOrder = 3;

    this.nebulaPoints = new THREE.Points(new THREE.BufferGeometry(), this.nebulaMaterial);
    this.nebulaPoints.frustumCulled = false;
    this.nebulaPoints.renderOrder = 0;

    this.bokehPoints = new THREE.Points(new THREE.BufferGeometry(), this.bokehMaterial);
    this.bokehPoints.frustumCulled = false;
    this.bokehPoints.renderOrder = 6;
    this.camera.add(this.bokehPoints);

    this.sparkBurst = new SparkBurst(520);
    this.shootingStars = [new ShootingStar(4.4), new ShootingStar(9.6)];

    this.scene.add(
      this.camera,
      this.starPoints,
      this.nebulaPoints,
      this.dustPoints,
      this.ringPoints,
      this.heartPoints,
      this.risingHeartPoints,
      this.sparkBurst.points,
      ...this.shootingStars.map((star) => star.mesh),
    );
  }

  _initPostProcessing() {
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.postQuad.frustumCulled = false;
    this.postScene.add(this.postQuad);

    this.extractMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tMap: { value: null },
        uThreshold: { value: 0.7 },
      },
      vertexShader: QUAD_VERTEX,
      fragmentShader: EXTRACT_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });

    this.blurMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tMap: { value: null },
        uStep: { value: new THREE.Vector2(0.001, 0) },
      },
      vertexShader: QUAD_VERTEX,
      fragmentShader: BLUR_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });

    this.compositeMaterial = new THREE.ShaderMaterial({
      uniforms: {
        ...this.rippleCompositeUniformEntries,
        tScene: { value: null },
        tBloom: { value: null },
        uBloomStrength: { value: 0.44 },
        uExposure: { value: 0.86 },
        uTime: { value: 0 },
        uAspect: { value: 1 },
        uCenter: { value: new THREE.Vector2(WIDE_HEART_SCREEN_X, 0.5) },
        uSkyBase: { value: new THREE.Vector3(FALLBACK_SKY.base.r, FALLBACK_SKY.base.g, FALLBACK_SKY.base.b) },
        uSkyGlow: { value: new THREE.Vector3(FALLBACK_SKY.glow.r * 0.18, FALLBACK_SKY.glow.g * 0.18, FALLBACK_SKY.glow.b * 0.18) },
        uSkyWarm: { value: new THREE.Vector3(FALLBACK_SKY.warm.r * 0.03, FALLBACK_SKY.warm.g * 0.03, FALLBACK_SKY.warm.b * 0.03) },
        uSkyViolet: { value: new THREE.Vector3(FALLBACK_SKY.violet.r * 0.05, FALLBACK_SKY.violet.g * 0.05, FALLBACK_SKY.violet.b * 0.05) },
      },
      vertexShader: QUAD_VERTEX,
      fragmentShader: COMPOSITE_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });

    this.mainTarget = null;
    this.bloomA = null;
    this.bloomB = null;
  }

  _makeTarget(width, height) {
    return new THREE.WebGLRenderTarget(width, height, {
      type: this.halfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
    });
  }

  _rebuildTargets(width, height) {
    if (this.mainTarget) this.mainTarget.dispose();
    if (this.bloomA) this.bloomA.dispose();
    if (this.bloomB) this.bloomB.dispose();
    this.mainTarget = this._makeTarget(width, height);
    const bw = Math.max(1, Math.round(width / 4));
    const bh = Math.max(1, Math.round(height / 4));
    this.bloomA = this._makeTarget(bw, bh);
    this.bloomB = this._makeTarget(bw, bh);
  }

  _rebuildPointSystems() {
    const preset = this.qualityPreset;
    this.heartMaterial.uniforms.uOpacity.value = preset.id === 'low' ? 1.0 : preset.id === 'medium' ? 0.84 : 0.64;
    this.dustMaterial.uniforms.uOpacity.value = preset.id === 'low' ? 0.68 : preset.id === 'medium' ? 0.6 : 0.54;
    const sizeBoost = preset.id === 'low' ? 1.16 : preset.id === 'medium' ? 1.06 : 1.0;
    const heart = buildHeartGeometry(preset.heartCount, sizeBoost);
    this.heartPoints.geometry.dispose();
    this.heartPoints.geometry = heart;
    const dust = buildDustGeometry(preset.dustCount);
    this.dustPoints.geometry.dispose();
    this.dustPoints.geometry = dust;
    const stars = buildStarGeometry(preset.starCount);
    this.starPoints.geometry.dispose();
    this.starPoints.geometry = stars;
    const nebula = buildNebulaGeometry(preset.nebulaCount || 0);
    this.nebulaPoints.geometry.dispose();
    this.nebulaPoints.geometry = nebula;
    const bokeh = buildBokehGeometry(preset.bokehCount || 0);
    this.bokehPoints.geometry.dispose();
    this.bokehPoints.geometry = bokeh;
    this.nebulaMaterial.uniforms.uOpacity.value = preset.id === 'low' ? 0.56 : preset.id === 'medium' ? 0.54 : 0.5;
    this.bokehMaterial.uniforms.uOpacity.value = preset.id === 'low' ? 0.4 : preset.id === 'medium' ? 0.46 : 0.5;
    const rings = buildOrbitRingGeometry(preset.ringCount || 0);
    this.ringPoints.geometry.dispose();
    this.ringPoints.geometry = rings;
    const risingHearts = buildRisingHeartGeometry(preset.heartSpriteCount || 0);
    this.risingHeartPoints.geometry.dispose();
    this.risingHeartPoints.geometry = risingHearts;
  }

  _minDistance() {
    return this.baseDistance * 0.62;
  }

  _maxDistance() {
    return this.baseDistance * 1.62;
  }

  _queueResize() {
    if (this._resizeRaf) return;
    this._resizeRaf = window.requestAnimationFrame(() => {
      this._resizeRaf = 0;
      this._resize();
    });
  }

  resize() {
    this._resize();
  }

  _resize(initial = false) {
    const cssW = Math.max(1, this.canvas.clientWidth || window.innerWidth || 1);
    const cssH = Math.max(1, this.canvas.clientHeight || window.innerHeight || 1);
    const aspect = cssW / cssH;
    const wide = cssW >= 680 && aspect >= 1.25;
    const ultraWide = wide && cssW >= ULTRA_WIDE_MIN_WIDTH && aspect >= ULTRA_WIDE_ASPECT;
    const preset = this.qualityPreset;
    const coarse = typeof window.matchMedia === 'function'
      && window.matchMedia('(pointer: coarse)').matches;

    let dpr = Math.min(window.devicePixelRatio || 1, preset.maxDpr);
    if (coarse && preset.id !== 'high') dpr = Math.min(dpr, 1.35);
    let pixelW = Math.max(1, Math.round(cssW * dpr));
    let pixelH = Math.max(1, Math.round(cssH * dpr));
    const cap = Math.min(1, preset.maxDim / Math.max(pixelW, pixelH));
    pixelW = Math.max(1, Math.round(pixelW * cap));
    pixelH = Math.max(1, Math.round(pixelH * cap));

    const oldBase = this.baseDistance || HEART_DISTANCE;
    const zoomRatio = this.targetDistance / oldBase;
    const ultraZoom = ultraWide ? 1 + clamp((3.0 - aspect) / 0.8, 0, 1) * 0.14 : 1;
    const baseDistance = wide
      ? HEART_DISTANCE * ultraZoom
      : Math.max(HEART_DISTANCE, 14.7 / Math.max(0.35, aspect), NARROW_HEART_DISTANCE);
    const layoutChanged = !this.layout
      || this.layout.wide !== wide
      || this.layout.ultraWide !== ultraWide
      || this.layout.cssW !== cssW
      || this.layout.cssH !== cssH;

    this.cssW = cssW;
    this.cssH = cssH;
    this.viewAspect = aspect;
    this.wide = wide;
    this.ultraWide = ultraWide;
    this.heartScreenX = ultraWide ? ULTRA_WIDE_HEART_SCREEN_X : WIDE_HEART_SCREEN_X;
    this.layout = { wide, ultraWide, cssW, cssH };
    this.baseDistance = baseDistance;

    const visibleHeight = 2 * baseDistance * Math.tan(toRad(FOV * 0.5));
    this.lookTargetY = wide ? 0 : visibleHeight * (NARROW_HEART_SCREEN_Y - 0.5);
    this.lookTarget.set(0, this.lookTargetY, 0);

    if (initial) {
      this.targetDistance = baseDistance;
      this.distance = baseDistance;
      this.yaw = DEFAULT_YAW;
      this.targetYaw = DEFAULT_YAW;
      this.swayBase = DEFAULT_YAW;
      this.pitch = DEFAULT_PITCH;
      this.targetPitch = DEFAULT_PITCH;
    } else if (layoutChanged) {
      const nextTarget = clamp(baseDistance * zoomRatio, baseDistance * 0.62, baseDistance * 1.62);
      this.targetDistance = nextTarget;
      this.distance = clamp(this.distance * (baseDistance / oldBase), baseDistance * 0.62, baseDistance * 1.62);
    }
    this.targetDistance = clamp(this.targetDistance, this._minDistance(), this._maxDistance());
    this.targetPitch = clamp(this.targetPitch, -0.2, 0.95);

    const sizeChanged = pixelW !== this.renderW || pixelH !== this.renderH;
    if (sizeChanged) {
      this.renderW = pixelW;
      this.renderH = pixelH;
      this.renderer.setSize(pixelW, pixelH, false);
      this._rebuildTargets(pixelW, pixelH);
    }

    if (wide) {
      const fullWidth = pixelW * WIDE_VIEW_SCALE;
      const offsetX = fullWidth / 2 - this.heartScreenX * pixelW;
      this.camera.setViewOffset(fullWidth, pixelH, offsetX, 0, pixelW, pixelH);
      this.compositeMaterial.uniforms.uCenter.value.set(this.heartScreenX, 0.5);
    } else {
      this.camera.clearViewOffset();
      this.camera.aspect = pixelW / pixelH;
      this.camera.updateProjectionMatrix();
      this.compositeMaterial.uniforms.uCenter.value.set(0.5, NARROW_HEART_SCREEN_Y);
    }
    this.camera.updateProjectionMatrix();
    this.compositeMaterial.uniforms.uAspect.value = pixelW / pixelH;

    this.pointScale = (pixelH * 0.5) / Math.tan(toRad(FOV * 0.5));
    this.heartMaterial.uniforms.uSizeScale.value = this.pointScale;
    this.heartMaterial.uniforms.uMaxPoint.value = this.maxPoint;
    this.dustMaterial.uniforms.uSizeScale.value = this.pointScale;
    this.dustMaterial.uniforms.uMaxPoint.value = this.maxPoint;
    this.starMaterial.uniforms.uSizeScale.value = this.pointScale;
    this.starMaterial.uniforms.uMaxPoint.value = this.maxPoint;
    this.nebulaMaterial.uniforms.uSizeScale.value = this.pointScale;
    this.nebulaMaterial.uniforms.uMaxPoint.value = this.maxPoint;
    this.orbitMaterial.uniforms.uSizeScale.value = this.pointScale;
    this.orbitMaterial.uniforms.uMaxPoint.value = this.maxPoint;
    this.bokehMaterial.uniforms.uSizeScale.value = this.pointScale;
    this.bokehMaterial.uniforms.uMaxPoint.value = this.maxBokehPoint;
    this.bokehPoints.scale.x = clamp(aspect / BOKEH_MAX_ASPECT, 0.12, 1.15);
    this.risingHeartMaterial.uniforms.uSizeScale.value = this.pointScale;
    this.risingHeartMaterial.uniforms.uMaxPoint.value = this.maxPoint;
    this.sparkBurst.setSizeUniforms(this.pointScale, this.maxPoint);
  }

  _bindEvents() {
    this._onResize = () => this._queueResize();
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', this._onResize);
    }
    this._onVisibility = () => {
      this.lastTs = 0;
      if (!document.hidden) this._queueResize();
    };
    document.addEventListener('visibilitychange', this._onVisibility);

    this._onContextLost = (event) => {
      event.preventDefault();
      this.onError('context-lost');
    };
    this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);

    this._onPointerDown = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      try { this.canvas.setPointerCapture(event.pointerId); } catch (error) { /* noop */ }
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.pointers.size === 1) {
        this._dragging = true;
        this._tap = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          t: performance.now(),
        };
        this._tapMoved = false;
        this._pinchStarted = false;
        this._pinchDistance = 0;
      } else {
        this._tap = null;
        const points = Array.from(this.pointers.values());
        this._pinchDistance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
        this._pinchStarted = true;
      }
    };

    this._onPointerMove = (event) => {
      const pointer = this.pointers.get(event.pointerId);
      if (!pointer) return;
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      pointer.x = event.clientX;
      pointer.y = event.clientY;

      if (this._tap && this._tap.id === event.pointerId) {
        if (Math.hypot(event.clientX - this._tap.x, event.clientY - this._tap.y) > 8) {
          this._tapMoved = true;
        }
      }

      if (this.pointers.size === 1) {
        this.targetYaw -= dx * 0.0052;
        this.targetPitch = clamp(this.targetPitch + dy * 0.0042, -0.2, 0.95);
      } else if (this.pointers.size === 2) {
        const points = Array.from(this.pointers.values());
        const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
        if (this._pinchDistance > 0 && distance > 0) {
          this.targetDistance = clamp(
            this.targetDistance * (this._pinchDistance / distance),
            this._minDistance(),
            this._maxDistance(),
          );
        }
        this._pinchDistance = distance;
        this._pinchStarted = true;
      }
    };

    this._onPointerUp = (event) => {
      if (!this.pointers.has(event.pointerId)) return;
      const wasTap = this._tap && this._tap.id === event.pointerId && !this._tapMoved;
      const wasPinch = this._pinchStarted;
      this.pointers.delete(event.pointerId);
      try { this.canvas.releasePointerCapture(event.pointerId); } catch (error) { /* noop */ }

      if (this.pointers.size === 0) {
        this._dragging = false;
        this._pinchDistance = 0;
        this._pinchStarted = false;
        if (wasTap && !wasPinch && event.type === 'pointerup' && performance.now() - this._tap.t < 420) {
          this._handleTap(event.clientX, event.clientY);
        }
        this._tap = null;
        // Keep the sway continuous after a drag.
        this.swayBase = this.targetYaw - Math.sin(this.swayPhase) * this.swayAmp;
      } else if (this.pointers.size === 1) {
        this._tap = null;
        this._pinchDistance = 0;
      }
    };

    this._onWheel = (event) => {
      event.preventDefault();
      this.targetDistance = clamp(
        this.targetDistance + event.deltaY * 0.012,
        this._minDistance(),
        this._maxDistance(),
      );
    };

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('pointercancel', this._onPointerUp);
    this.canvas.addEventListener('lostpointercapture', this._onPointerUp);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  _handleTap(clientX, clientY) {
    this.triggerSparkAtClient(clientX, clientY);
    this.onCanvasTap(clientX, clientY);
  }

  _triggerRipple(point, strength = 1, ndc = null) {
    const slot = this.rippleCursor % this.ripples.length;
    this.rippleCursor += 1;
    const ripple = this.ripples[slot];
    ripple.origin.copy(point);
    ripple.age = 0;
    ripple.strength = strength;
    this.rippleAgeValues[slot] = 0;
    this.rippleStrengthValues[slot] = strength;
    if (ndc) {
      this.rippleScreenValues[slot].set(0.5 + ndc.x * 0.5, 0.5 + ndc.y * 0.5);
    }
  }

  _updateRipples(dt) {
    const life = 3.5;
    for (let i = 0; i < this.ripples.length; i += 1) {
      const ripple = this.ripples[i];
      if (ripple.strength <= 0) {
        this.rippleAgeValues[i] = 4.0;
        this.rippleStrengthValues[i] = 0;
        continue;
      }
      ripple.age += dt;
      const decay = 1 - ripple.age / life;
      if (decay <= 0) {
        ripple.strength = 0;
        ripple.age = 4.0;
        this.rippleAgeValues[i] = 4.0;
        this.rippleStrengthValues[i] = 0;
      } else {
        this.rippleAgeValues[i] = ripple.age;
        this.rippleStrengthValues[i] = ripple.strength * Math.pow(decay, 0.85);
      }
    }
  }

  triggerSparkAtClient(clientX, clientY) {
    if (!this.camera) return;
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this._ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.camera.updateMatrixWorld();
    this._raycaster.setFromCamera(this._ndc, this.camera);
    this.camera.getWorldDirection(this._camDir);
    this._planeNormal.copy(this._camDir).negate();
    this._plane.setFromNormalAndCoplanarPoint(this._planeNormal, this._planeOrigin);
    const hit = this._raycaster.ray.intersectPlane(this._plane, this._sparkPoint);
    if (!hit) {
      const fallbackDistance = this.camera.position.length();
      this._raycaster.ray.at(fallbackDistance, this._sparkPoint);
    }
    const limit = this.baseDistance * 1.35;
    if (this._sparkPoint.length() > limit) {
      this._sparkPoint.multiplyScalar(limit / this._sparkPoint.length());
    }
    this._triggerRipple(this._sparkPoint, 1, this._ndc);
    this.sparkBurst.trigger(this._sparkPoint, 80);
    this.onSpark(this._sparkPoint);
  }

  startIntro() {
    this.introActive = true;
    this.introDone = false;
    this.introRevealed = false;
    this.introElapsed = 0;
    this.introProgress = 0;
    this.scatter = 0;
    this.scatterTarget = 0;
    this.swayBase = DEFAULT_YAW;
    this.swayPhase = 0;
    this.yaw = DEFAULT_YAW - 0.62;
    this.targetYaw = DEFAULT_YAW;
    this.pitch = DEFAULT_PITCH + 0.16;
    this.targetPitch = DEFAULT_PITCH;
    this.distance = this.baseDistance * 1.22;
    this.targetDistance = this.baseDistance;
    this.swayPhase = 0;
    this.onIntroStart();
  }

  replayIntro() {
    this.startIntro();
  }

  setScatter(value) {
    this.scatterTarget = value ? 1 : 0;
  }

  setPaused(value) {
    this.paused = Boolean(value);
    return this.paused;
  }

  togglePaused() {
    return this.setPaused(!this.paused);
  }

  setQuality(qualityId) {
    if (!QUALITY_PRESETS[qualityId] || this.quality === qualityId) return this.quality;
    this.quality = qualityId;
    this.qualityPreset = QUALITY_PRESETS[qualityId];
    this._rebuildPointSystems();
    this._resize();
    return this.quality;
  }

  resetView() {
    this.swayBase = DEFAULT_YAW;
    this.swayPhase = 0;
    this.targetYaw = DEFAULT_YAW;
    this.targetPitch = DEFAULT_PITCH;
    this.targetDistance = this.baseDistance;
    this._dragging = false;
  }

  _updateCamera(dt) {
    if (!this.paused && this.autoSway && !this._dragging && !this.introActive) {
      this.swayPhase += dt * SWAY_SPEED;
      this.targetYaw = this.swayBase + Math.sin(this.swayPhase) * this.swayAmp;
    }
    const damping = this.introActive ? 2.8 : 7.5;
    const k = 1 - Math.exp(-dt * damping);
    this.yaw += (this.targetYaw - this.yaw) * k;
    this.pitch += (this.targetPitch - this.pitch) * k;
    this.distance += (this.targetDistance - this.distance) * k;

    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);
    this.camera.position.set(
      this.lookTarget.x + this.distance * cp * sy,
      this.lookTarget.y + this.distance * sp,
      this.lookTarget.z + this.distance * cp * cy,
    );
    this.camera.lookAt(this.lookTarget);
    this.camera.updateMatrixWorld();
  }

  _heartBeat(time) {
    const cycle = time % 1.12;
    const first = Math.exp(-Math.pow((cycle - 0.06) / 0.055, 2));
    const second = 0.55 * Math.exp(-Math.pow((cycle - 0.22) / 0.075, 2));
    const amplitude = this.reducedMotion ? 0.014 : 0.026;
    return amplitude * (first + second);
  }

  _render() {
    const renderer = this.renderer;
    const bloom = this.qualityPreset.bloom !== false;

    renderer.setRenderTarget(this.mainTarget);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, false, false);
    renderer.render(this.scene, this.camera);

    if (bloom) {
      this.extractMaterial.uniforms.tMap.value = this.mainTarget.texture;
      this.postQuad.material = this.extractMaterial;
      renderer.setRenderTarget(this.bloomA);
      renderer.clear(true, false, false);
      renderer.render(this.postScene, this.postCamera);

      this.blurMaterial.uniforms.tMap.value = this.bloomA.texture;
      this.blurMaterial.uniforms.uStep.value.set(1 / this.bloomA.width, 0);
      this.postQuad.material = this.blurMaterial;
      renderer.setRenderTarget(this.bloomB);
      renderer.render(this.postScene, this.postCamera);

      this.blurMaterial.uniforms.tMap.value = this.bloomB.texture;
      this.blurMaterial.uniforms.uStep.value.set(0, 1 / this.bloomB.height);
      renderer.setRenderTarget(this.bloomA);
      renderer.render(this.postScene, this.postCamera);
    }

    this.compositeMaterial.uniforms.tScene.value = this.mainTarget.texture;
    this.compositeMaterial.uniforms.tBloom.value = bloom
      ? this.bloomA.texture
      : this.mainTarget.texture;
    this.compositeMaterial.uniforms.uBloomStrength.value = bloom ? 0.42 : 0;
    this.postQuad.material = this.compositeMaterial;
    renderer.setRenderTarget(null);
    renderer.render(this.postScene, this.postCamera);
  }

  _frame(now) {
    if (!this.running) return;
    if (this.suspended) {
      this.raf = 0;
      return;
    }
    this.raf = window.requestAnimationFrame(this._loop);

    if (!this.lastTs) this.lastTs = now;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.elapsed += dt;

    if (this.introActive) {
      this.introElapsed += dt;
      this.introProgress = Math.min(1, this.introElapsed / this.introDuration);
      if (!this.introRevealed && this.introProgress >= 0.7) {
        this.introRevealed = true;
        this.onIntroReveal();
      }
      if (this.introProgress >= 1) {
        this.introProgress = 1;
        this.introActive = false;
        this.introDone = true;
        this.onIntroComplete();
      }
    }

    this.scatter += (this.scatterTarget - this.scatter) * (1 - Math.exp(-dt * 3.1));
    this._updateRipples(dt);
    this._updateCamera(dt);

    const easedIntro = this.introProgress * this.introProgress * (3 - 2 * this.introProgress);
    const beat = this._heartBeat(this.elapsed);
    const heartUniforms = this.heartMaterial.uniforms;
    heartUniforms.uIntro.value = easedIntro;
    heartUniforms.uScatter.value = this.scatter;
    heartUniforms.uBeat.value = beat;
    heartUniforms.uTime.value = this.elapsed;
    this.dustMaterial.uniforms.uTime.value = this.elapsed;
    this.starMaterial.uniforms.uTime.value = this.elapsed;
    this.nebulaMaterial.uniforms.uTime.value = this.elapsed;
    this.orbitMaterial.uniforms.uTime.value = this.elapsed;
    this.bokehMaterial.uniforms.uTime.value = this.elapsed;
    this.risingHeartMaterial.uniforms.uTime.value = this.elapsed;
    this.risingHeartMaterial.uniforms.uPresence.value = smoothstep(0.22, 0.95, easedIntro);
    this.compositeMaterial.uniforms.uTime.value = this.elapsed;
    this.shootingStars.forEach((star) => star.update(dt, this.camera, this.introProgress));
    this.sparkBurst.update(dt);

    this._render();

    if (!this._firstFrame) {
      this._firstFrame = true;
      this.onFirstFrame();
    }

    this.fpsFrames += 1;
    if (!this.fpsWindowStart) this.fpsWindowStart = now;
    const fpsElapsed = now - this.fpsWindowStart;
    if (fpsElapsed >= 600) {
      this.currentFps = Math.round((this.fpsFrames * 1000) / fpsElapsed);
      this.fpsFrames = 0;
      this.fpsWindowStart = now;
      this.onFps({ fps: this.currentFps, quality: this.quality, count: this.qualityPreset.heartCount });
    }
  }

  _startLoop() {
    this.running = true;
    this._loop = this._frame.bind(this);
    this.raf = window.requestAnimationFrame(this._loop);
  }

  setSuspended(value) {
    const next = Boolean(value);
    if (this.suspended === next) return;
    this.suspended = next;
    if (next) {
      if (this.raf) window.cancelAnimationFrame(this.raf);
      this.raf = 0;
    } else {
      this.lastTs = 0;
      if (this.running && !this.raf) this.raf = window.requestAnimationFrame(this._loop);
    }
  }

  dispose() {
    this.running = false;
    if (this.raf) window.cancelAnimationFrame(this.raf);
    if (this._resizeRaf) window.cancelAnimationFrame(this._resizeRaf);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    if (window.visualViewport) window.visualViewport.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('pointercancel', this._onPointerUp);
    this.canvas.removeEventListener('lostpointercapture', this._onPointerUp);
    this.canvas.removeEventListener('wheel', this._onWheel);
    this.heartPoints.geometry.dispose();
    this.dustPoints.geometry.dispose();
    this.starPoints.geometry.dispose();
    this.ringPoints.geometry.dispose();
    this.risingHeartPoints.geometry.dispose();
    this.heartMaterial.dispose();
    this.dustMaterial.dispose();
    this.starMaterial.dispose();
    this.orbitMaterial.dispose();
    this.risingHeartMaterial.dispose();
    this.heartSpriteTexture?.dispose();
    this.sparkBurst.dispose();
    this.shootingStars.forEach((star) => star.dispose());
    this.mainTarget?.dispose();
    this.bloomA?.dispose();
    this.bloomB?.dispose();
    this.extractMaterial.dispose();
    this.blurMaterial.dispose();
    this.compositeMaterial.dispose();
    this.postQuad.geometry.dispose();
    this.renderer.dispose();
  }
}
