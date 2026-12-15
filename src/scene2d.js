import { DEFAULT_QUALITY, PALETTE, QUALITY_PRESETS } from './config.js';

/**
 * Lightweight Canvas-2D fallback.
 * It mirrors the 3D scene's API so the whole birthday page keeps working if
 * WebGL2 is unavailable or a context is lost on an older/quirky browser.
 */

const TAU = Math.PI * 2;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smoothstep = (a, b, x) => {
  if (a === b) return x < a ? 0 : 1;
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const HEART_COLORS = [
  PALETTE.rose,
  PALETTE.hotPink,
  PALETTE.pink,
  PALETTE.blush,
  PALETTE.champagne,
  PALETTE.gold,
  PALETTE.ivory,
];

const EXTRA_COLORS = [PALETTE.rose, PALETTE.pink, PALETTE.champagne, PALETTE.violet, PALETTE.ivory];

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

function galaxy2dPoint(rng, index) {
  const kind = rng();
  if (kind < 0.1) {
    const radius = Math.pow(rng(), 1.5) * 0.48;
    const angle = rng() * TAU;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.7];
  }
  if (kind < 0.2) {
    const radius = 0.55 + Math.pow(rng(), 0.7) * 1.5;
    const angle = rng() * TAU;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.6];
  }
  const arm = index % 3;
  const radius = 0.42 + Math.pow(rng(), 0.62) * 1.65;
  const angle = arm * (TAU / 3) + radius * 1.5 + (rng() - 0.5) * 0.38;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.52 + Math.cos(angle) * radius * 0.23];
}

function buildParticles(count) {
  const rng = makeRng(0x2d2026);
  const items = [];
  for (let i = 0; i < count; i += 1) {
    const t = rng() * TAU;
    const isRim = rng() < 0.34;
    const rim = isRim ? 1 - Math.pow(rng(), 2.4) * 0.08 : Math.sqrt(rng());
    const rawX = 16 * Math.pow(Math.sin(t), 3);
    const rawY = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    const hx = (rawX * 0.285 * rim) / 4.45;
    const hy = ((rawY + 2.5) * 0.315 * rim) / 4.55;
    const galaxy = galaxy2dPoint(rng, i);
    const sparkle = rng() < 0.036;
    let color;
    if (sparkle) color = rng() < 0.6 ? PALETTE.ivory : PALETTE.champagne;
    else {
      const r = rng();
      if (r < 0.3) color = rng() < 0.56 ? PALETTE.champagne : PALETTE.gold;
      else if (r < 0.38) color = PALETTE.blush;
      else if (r < 0.75) color = rng() < 0.55 ? PALETTE.rose : PALETTE.hotPink;
      else color = rng() < 0.7 ? PALETTE.pink : PALETTE.blush;
    }
    items.push({
      hx,
      hy,
      gx: galaxy[0],
      gy: galaxy[1],
      color,
      sparkle,
      size: sparkle ? 3.8 + rng() * 2.8 : 1.15 + rng() * 2.0,
      phase: rng() * TAU,
      speed: 0.45 + rng() * 1.35,
      delay: rng(),
    });
  }
  return items;
}

function buildStars(count) {
  const rng = makeRng(0x57a25);
  const stars = [];
  for (let i = 0; i < count; i += 1) {
    stars.push({
      x: rng(),
      y: rng(),
      color: rng() < 0.4 ? PALETTE.ivory : rng() < 0.5 ? PALETTE.champagne : rng() < 0.75 ? PALETTE.blush : PALETTE.violet,
      size: 1.1 + Math.pow(rng(), 1.7) * 2.7,
      alpha: 0.25 + rng() * 0.6,
      phase: rng() * TAU,
      speed: 0.15 + rng() * 0.5,
    });
  }
  return stars;
}

function makeGlowSprite(color) {
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const temp = document.createElement('canvas');
  temp.width = 2;
  temp.height = 2;
  const tctx = temp.getContext('2d');
  tctx.fillStyle = color;
  tctx.fillRect(0, 0, 2, 2);
  const data = tctx.getImageData(0, 0, 1, 1).data;
  const r = data[0];
  const g = data[1];
  const b = data[2];
  const gradient = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
  gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`);
  gradient.addColorStop(0.22, `rgba(${r}, ${g}, ${b}, 0.9)`);
  gradient.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.28)`);
  gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 48, 48);
  return canvas;
}

export class BirthdayScene2D {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) throw new Error('2D 画布不可用');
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
    this.kind = 'canvas2d';
    this.isWebGL = false;

    this.introDuration = this.reducedMotion ? 1.3 : 3.2;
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
    this._resizeRaf = 0;
    this.width = 1;
    this.height = 1;
    this.dpr = 1;
    this.wide = true;
    this.centerX = 0.5;
    this.centerY = 0.6;
    this.unit = 150;
    this.swayPhase = 0;
    this.swayOffset = 0;
    this.sparks = [];
    this.particles = buildParticles(1300);
    this.stars = buildStars(190);
    this.sprites = {};
    for (const color of [...HEART_COLORS, ...EXTRA_COLORS]) {
      if (!this.sprites[color]) this.sprites[color] = makeGlowSprite(color);
    }
    this._loop = this._frame.bind(this);
    this._bindEvents();
    this._resize(true);
    this._startLoop();
  }

  _bindEvents() {
    this._onResize = () => {
      if (this._resizeRaf) return;
      this._resizeRaf = window.requestAnimationFrame(() => {
        this._resizeRaf = 0;
        this._resize();
      });
    };
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);

    this._onPointerUp = (event) => {
      if (event.type !== 'pointerup') return;
      this._handleTap(event.clientX, event.clientY);
    };
    this.canvas.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  _resize(initial = false) {
    const width = Math.max(1, this.canvas.clientWidth || window.innerWidth || 1);
    const height = Math.max(1, this.canvas.clientHeight || window.innerHeight || 1);
    const aspect = width / height;
    const wide = width >= 680 && aspect >= 1.25;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.wide = wide;
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
    this.centerX = wide ? 0.32 : 0.5;
    this.centerY = wide ? 0.5 : 0.7;
    this.unit = wide ? height * 0.235 : Math.min(width * 0.4, height * 0.175);
  }

  resize() {
    this._resize();
  }

  _handleTap(clientX, clientY) {
    this.triggerSparkAtClient(clientX, clientY);
    this.onCanvasTap(clientX, clientY);
  }

  triggerSparkAtClient(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((clientX - rect.left) / rect.width) * this.width;
    const y = ((clientY - rect.top) / rect.height) * this.height;
    const colorList = [...HEART_COLORS, PALETTE.ivory];
    const count = 34;
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * TAU;
      const speed = 30 + Math.random() * 150;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        age: 0,
        life: 0.65 + Math.random() * 0.85,
        size: 2 + Math.random() * 4,
        color: colorList[Math.floor(Math.random() * colorList.length)],
      });
    }
    if (this.sparks.length > 220) this.sparks.splice(0, this.sparks.length - 220);
    this.onSpark();
  }

  startIntro() {
    this.introActive = true;
    this.introDone = false;
    this.introRevealed = false;
    this.introElapsed = 0;
    this.introProgress = 0;
    this.scatter = 0;
    this.scatterTarget = 0;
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
    return this.quality;
  }

  resetView() {
    this.swayPhase = 0;
  }

  _drawBackground() {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const cx = this.centerX * w;
    const cy = this.centerY * h;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#07030d';
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.62);
    glow.addColorStop(0, 'rgba(112, 35, 82, 0.72)');
    glow.addColorStop(0.38, 'rgba(55, 17, 53, 0.44)');
    glow.addColorStop(1, 'rgba(7, 3, 13, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    const warm = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.24);
    warm.addColorStop(0, 'rgba(255, 158, 112, 0.2)');
    warm.addColorStop(1, 'rgba(255, 158, 112, 0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, w, h);
  }

  _drawStars() {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'lighter';
    for (const star of this.stars) {
      const twinkle = 0.6 + 0.4 * Math.sin(this.elapsed * star.speed * 1.5 + star.phase);
      ctx.globalAlpha = clamp(star.alpha * twinkle, 0, 1);
      const sprite = this.sprites[star.color] || this.sprites[HEART_COLORS[0]];
      const size = star.size * 2.2;
      ctx.drawImage(sprite, star.x * this.width - size / 2, star.y * this.height - size / 2, size, size);
    }
  }

  _heartBeat() {
    const cycle = this.elapsed % 1.12;
    const first = Math.exp(-Math.pow((cycle - 0.06) / 0.055, 2));
    const second = 0.55 * Math.exp(-Math.pow((cycle - 0.22) / 0.075, 2));
    const amplitude = this.reducedMotion ? 0.012 : 0.022;
    return amplitude * (first + second);
  }

  _drawHeart() {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const cx = this.centerX * w;
    const cy = this.centerY * h;
    const unit = this.unit;
    const easedIntro = this.introProgress * this.introProgress * (3 - 2 * this.introProgress);
    const scatter = this.scatter;
    const beat = this._heartBeat();
    const qualityFactor = this.quality === 'low' ? 0.52 : this.quality === 'medium' ? 0.74 : 1;
    const count = Math.round(this.particles.length * qualityFactor);

    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < count; i += 1) {
      const p = this.particles[i];
      const rise = smoothstep(p.delay * 0.26, p.delay * 0.26 + 0.74, easedIntro);
      const g = rise * (1 - scatter);
      const swirl = this.elapsed * 0.06 + (1 - rise) * 0.95 + p.phase * 0.08;
      const cs = Math.cos(swirl);
      const sn = Math.sin(swirl);
      const gx = p.gx * cs - p.gy * sn;
      const gy = p.gx * sn + p.gy * cs;
      const px = cx + (gx + (p.hx - gx) * g) * unit * (1 + beat * g) + this.swayOffset;
      const py = cy - (gy + (p.hy - gy) * g) * unit * (1 + beat * g);
      const twinkle = 0.7 + 0.3 * Math.sin(this.elapsed * p.speed * 1.6 + p.phase * TAU);
      const fade = smoothstep(0, 0.22, rise);
      const alpha = clamp(fade * (0.78 + 0.22 * g) * (0.7 + 0.3 * twinkle), 0, 1);
      if (alpha <= 0.01) continue;
      ctx.globalAlpha = alpha;
      const sprite = this.sprites[p.color];
      const size = p.size * (this.wide ? 2.4 : 2.1) * (0.85 + 0.3 * twinkle) * (1 + beat * 2.2 * g);
      ctx.drawImage(sprite, px - size / 2, py - size / 2, size, size);
    }
  }

  _drawSparks(dt) {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const spark = this.sparks[i];
      spark.age += dt;
      if (spark.age >= spark.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      spark.vy += 110 * dt;
      spark.vx *= Math.pow(0.98, dt * 60);
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      const fade = 1 - spark.age / spark.life;
      ctx.globalAlpha = fade;
      const sprite = this.sprites[spark.color] || this.sprites[HEART_COLORS[0]];
      const size = spark.size * (0.7 + fade * 0.8);
      ctx.drawImage(sprite, spark.x - size / 2, spark.y - size / 2, size, size);
    }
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
    if (!this.paused && this.autoSway && !this.introActive) {
      this.swayPhase += dt * 0.24;
    }
    this.swayOffset = Math.sin(this.swayPhase) * this.width * 0.009;
    this.scatter += (this.scatterTarget - this.scatter) * (1 - Math.exp(-dt * 3.1));

    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    this._drawBackground();
    this._drawStars();
    this._drawHeart();
    this._drawSparks(dt);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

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
      this.onFps({ fps: this.currentFps, quality: this.quality, count: this.particles.length });
    }
  }

  _startLoop() {
    this.running = true;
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
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
  }
}
