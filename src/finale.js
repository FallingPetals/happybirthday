/**
 * 2D canvas fireworks finale:
 * 3 → 2 → 1 countdown, peony / ring / willow / heart bursts, then a shower of
 * sparks that assembles the custom birthday message in the sky.
 *
 * Kept completely separate from WebGL so it still works in the 2D fallback.
 */

const PALETTE = [
  [255, 226, 178], // champagne
  [255, 184, 207], // rose milk
  [255, 133, 173], // rose
  [255, 246, 234], // ivory
  [239, 199, 255], // lilac
  [255, 211, 128], // warm gold
];

const TEXT_COLORS = [
  [255, 241, 218],
  [255, 224, 176],
  [255, 195, 214],
  [255, 250, 242],
];

const HEART_COLORS = [
  [255, 162, 193],
  [255, 124, 164],
  [255, 224, 178],
  [255, 243, 229],
];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smoothstep = (a, b, x) => {
  if (a === b) return x < a ? 0 : 1;
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const rgba = (rgb, alpha) => `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
const pick = (array) => array[Math.floor(Math.random() * array.length)];
const sleep = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

function sampleMessagePoints(text, maxWidth, maxHeight) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return { points: [], width: 0, height: 0, fontSize: 100, step: 4 };

  const family = '"ZCOOL XiaoWei", "STKaiti", "KaiTi", "Songti SC", "SimSun", "Microsoft YaHei", serif';
  const measureFont = `400 120px ${family}`;
  ctx.font = measureFont;
  const measured = Math.max(1, ctx.measureText(text).width);
  const maxFontByHeight = Math.min(250, maxHeight * 0.27);
  // No large lower bound here: longer custom firework messages must be allowed
  // to shrink so they stay inside a phone / narrow car viewport.
  const fontSize = Math.max(28, Math.min(maxFontByHeight, (maxWidth * 120) / measured));
  const font = `400 ${fontSize}px ${family}`;

  ctx.font = font;
  const width = Math.max(8, ctx.measureText(text).width);
  const height = Math.max(8, fontSize * 1.45);
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = Math.ceil(width + 16);
  sampleCanvas.height = Math.ceil(height + 12);
  const sctx = sampleCanvas.getContext('2d');
  if (!sctx) return { points: [], width, height, fontSize, step: 4 };
  sctx.clearRect(0, 0, sampleCanvas.width, sampleCanvas.height);
  sctx.font = font;
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.fillStyle = '#ffffff';
  sctx.fillText(text, sampleCanvas.width / 2, sampleCanvas.height / 2);

  let step = clamp(Math.round(fontSize / 46), 3, 7);
  let raw = null;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const image = sctx.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height).data;
    const points = [];
    for (let y = 0; y < sampleCanvas.height; y += step) {
      for (let x = 0; x < sampleCanvas.width; x += step) {
        const alpha = image[(y * sampleCanvas.width + x) * 4 + 3];
        if (alpha > 120) {
          points.push({
            x: x - sampleCanvas.width / 2 + (Math.random() - 0.5) * 1.2,
            y: y - sampleCanvas.height / 2 + (Math.random() - 0.5) * 1.2,
          });
        }
      }
    }
    raw = points;
    if (points.length <= 1500) break;
    step += 1;
  }
  if (raw && raw.length > 1400) {
    const stride = raw.length / 1400;
    raw = Array.from({ length: 1400 }, (_, i) => raw[Math.floor(i * stride)]);
  }
  return {
    points: raw || [],
    width,
    height,
    fontSize,
    step,
    sampleHeight: sampleCanvas.height,
  };
}

export class BirthdayFinale {
  constructor(options) {
    const opts = options || {};
    this.root = opts.root;
    this.canvas = opts.canvas;
    this.countdownEl = opts.countdownEl;
    this.countEl = opts.countEl;
    this.captionEl = opts.captionEl;
    this.captionEnEl = opts.captionEnEl;
    this.captionToEl = opts.captionToEl;
    this.skipBtn = opts.skipBtn;
    this.sound = opts.sound || null;
    this.reducedMotion = Boolean(opts.reducedMotion);
    this.getContent = typeof opts.getContent === 'function'
      ? opts.getContent
      : () => ({ fireworkText: '生日快乐', enTitle: 'Happy Birthday', to: '' });
    this.onStart = typeof opts.onStart === 'function' ? opts.onStart : () => {};
    this.onEnd = typeof opts.onEnd === 'function' ? opts.onEnd : () => {};

    this.ctx = this.canvas.getContext('2d');
    this.active = false;
    this.runId = 0;
    this.raf = 0;
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.fxScale = 1;
    this.showTime = 0;
    this.lastTs = 0;
    this.particles = [];
    this.rockets = [];
    this.flashes = [];
    this.textParticles = [];
    this.textMeta = null;
    this.textStart = 0.85;
    this.textHold = 5.85;
    this.textEnd = 7.35;
    this.showDuration = 9.5;
    this.nextSide = 0.12;
    this.nextTop = 0.75;
    this.finalHeartDone = false;
    this._textBurstsDone = false;
    this.captionVisible = false;
    this._rootHideTimer = 0;
    this._hideTimer = 0;
    this._textClock = 0;
    this._lastRocketSound = -10;
    this.textPalette = TEXT_COLORS;

    this._bind();
  }

  _bind() {
    if (this.skipBtn) {
      this.skipBtn.addEventListener('click', () => this.skip());
    }
    window.addEventListener('resize', () => {
      if (!this.root.hidden) this._resize();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.lastTs = 0;
      }
    });
  }

  isActive() {
    return this.active;
  }

  async start() {
    if (this.active) return;
    this.active = true;
    const run = ++this.runId;
    this.onStart();
    window.clearTimeout(this._rootHideTimer);
    this.root.hidden = false;
    this.root.setAttribute('aria-hidden', 'false');
    this._resetShowState();
    this._resize();
    this._prepareCaptionText();
    this.captionEl.classList.remove('is-show');
    this.countdownEl.hidden = false;
    this.countEl.textContent = '3';
    if (this.sound) this.sound.duck(true);

    window.requestAnimationFrame(() => {
      if (run === this.runId) this.root.classList.add('is-open');
    });

    const fontsReady = this._preloadFont();
    const counted = await this._runCountdown(run);
    if (!counted || run !== this.runId) return;
    try { await fontsReady; } catch (error) { /* fall back to system font */ }
    if (run !== this.runId) return;
    this.countdownEl.hidden = true;
    this._beginShow(run);
  }

  skip() {
    if (!this.active) return;
    this.runId += 1;
    if (this.sound) this.sound.playClick();
    this._finish();
  }

  _finish() {
    if (!this.active) return;
    this.active = false;
    if (this.raf) {
      window.cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    this.root.classList.remove('is-open');
    this.root.setAttribute('aria-hidden', 'true');
    this.countdownEl.hidden = true;
    this.captionEl.classList.remove('is-show');
    this.captionVisible = false;
    if (this.sound) this.sound.duck(false);
    this._clearCanvas();
    this.particles = [];
    this.rockets = [];
    this.flashes = [];
    this.textParticles = [];
    window.clearTimeout(this._rootHideTimer);
    this._rootHideTimer = window.setTimeout(() => {
      if (!this.active) this.root.hidden = true;
    }, 600);
    this.onEnd();
  }

  _preloadFont() {
    if (typeof document === 'undefined' || !document.fonts || !document.fonts.load) {
      return Promise.resolve();
    }
    const text = (this.getContent().fireworkText || '生日快乐') + '生日快乐';
    const family = '"ZCOOL XiaoWei", "STKaiti", "KaiTi", "Songti SC", "SimSun", serif';
    return document.fonts.load(`400 120px ${family}`, text)
      .catch(() => {})
      .then(() => document.fonts.ready)
      .catch(() => {});
  }

  async _runCountdown(run) {
    const step = this.reducedMotion ? 620 : 860;
    for (const number of [3, 2, 1]) {
      if (run !== this.runId) return false;
      this.countEl.textContent = String(number);
      this.countEl.classList.remove('is-pop');
      // Force a reflow so the pop animation restarts for every number.
      void this.countEl.offsetWidth;
      this.countEl.classList.add('is-pop');
      if (this.sound) this.sound.playCountdown(number === 1);
      await sleep(step);
    }
    return run === this.runId;
  }

  _prepareCaptionText() {
    const content = this.getContent();
    this.captionEnEl.textContent = content.enTitle || 'Happy Birthday';
    this.captionToEl.textContent = content.to || '';
  }

  _resetShowState() {
    this.showTime = 0;
    this.lastTs = 0;
    this.particles = [];
    this.rockets = [];
    this.flashes = [];
    this.textParticles = [];
    this.textMeta = null;
    this.nextSide = 0.12;
    this.nextTop = 0.75;
    this.finalHeartDone = false;
    this.captionVisible = false;
    this._lastRocketSound = -10;
  }

  _resize() {
    const oldW = this.w;
    const oldH = this.h;
    const nextW = Math.max(1, window.innerWidth);
    const nextH = Math.max(1, window.innerHeight);
    this.w = nextW;
    this.h = nextH;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(nextW * this.dpr));
    this.canvas.height = Math.max(1, Math.round(nextH * this.dpr));
    if (this.ctx) this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.fxScale = clamp(Math.min(nextW, nextH) / 900, 0.62, 1.35);
    if (oldW && oldH && (oldW !== nextW || oldH !== nextH)) {
      this._scaleScene(oldW, oldH, nextW, nextH);
    }
  }

  _scaleScene(oldW, oldH, nextW, nextH) {
    const rx = nextW / oldW;
    const ry = nextH / oldH;
    const scale = Math.min(rx, ry);
    const scaleList = (list) => {
      for (const p of list) {
        for (const key of ['x', 'px', 'sx', 'tx', 'vx']) {
          if (typeof p[key] === 'number') p[key] *= rx;
        }
        for (const key of ['y', 'py', 'sy', 'ty', 'vy']) {
          if (typeof p[key] === 'number') p[key] *= ry;
        }
        if (typeof p.size === 'number') p.size *= scale;
        if (typeof p.radius === 'number') p.radius *= scale;
      }
    };
    scaleList(this.particles);
    scaleList(this.rockets);
    scaleList(this.flashes);
    scaleList(this.textParticles);
    if (this.textMeta) {
      this.textMeta.centerX *= rx;
      this.textMeta.centerY *= ry;
      this.textMeta.leftX *= rx;
      this.textMeta.leftY *= ry;
      this.textMeta.rightX *= rx;
      this.textMeta.rightY *= ry;
      this.textMeta.fontSize *= scale;
      this._positionCaption();
    }
  }

  _beginShow(run) {
    this._buildTextParticles();
    this._positionCaption();
    this.showTime = 0;
    this.lastTs = 0;
    const tick = (now) => {
      if (!this.active || run !== this.runId) return;
      this.raf = window.requestAnimationFrame(tick);
      if (!this.lastTs) this.lastTs = now;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
      this.lastTs = now;
      this._updateShow(dt);
    };
    this.raf = window.requestAnimationFrame(tick);
  }

  _buildTextParticles() {
    this.textParticles = [];
    this.textMeta = null;
    const content = this.getContent();
    const text = (content.fireworkText || '生日快乐').trim() || '生日快乐';
    const centerX = this.w / 2;
    const centerY = this.h * (this.w < 700 && this.h > this.w ? 0.39 : 0.43);
    const maxWidth = this.w * (this.w < 700 ? 0.86 : 0.72);
    const maxHeight = this.h;
    const sampled = sampleMessagePoints(text, maxWidth, maxHeight);
    if (!sampled.points.length) return;

    const burstY = Math.max(this.h * 0.22, centerY - this.h * 0.11);
    const leftX = this.w * 0.3;
    const rightX = this.w * 0.7;
    const fontSize = sampled.fontSize;
    const total = sampled.points.length;
    const step = sampled.step;
    const sourceW = sampled.width + 16;
    const sourceH = sampled.sampleHeight;
    this._textClock = 0;

    for (let i = 0; i < sampled.points.length; i += 1) {
      const point = sampled.points[i];
      const side = Math.random() < 0.5 ? -1 : 1;
      const sx = side < 0 ? leftX + (Math.random() - 0.5) * 44 : rightX + (Math.random() - 0.5) * 44;
      const sy = burstY + (Math.random() - 0.5) * 44;
      const angle = Math.random() * Math.PI * 2;
      const speed = (90 + Math.random() * 260) * this.fxScale;
      const color = Math.random() < 0.72 ? pick(TEXT_COLORS) : pick(PALETTE);
      this.textParticles.push({
        tx: centerX + point.x,
        ty: centerY + point.y,
        sx,
        sy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 25 * this.fxScale,
        delay: Math.random() * 0.32,
        phase: Math.random() * Math.PI * 2,
        size: clamp(1.35 + Math.random() * 1.15, 1.35, 2.5) * Math.max(0.82, Math.min(1.15, this.fxScale)),
        color,
        seed: Math.random() * 1000,
      });
    }

    this.textMeta = {
      text,
      centerX,
      centerY,
      leftX,
      leftY: burstY,
      rightX,
      rightY: burstY,
      fontSize,
      width: sampled.width,
      height: sampled.height,
      step,
      total,
      sourceW,
      sourceH,
    };
  }

  _positionCaption() {
    if (!this.textMeta) return;
    const top = this.textMeta.centerY + this.textMeta.fontSize * 0.64 + Math.max(30, this.h * 0.055);
    this.captionEl.style.top = `${Math.round(top)}px`;
  }

  _updateShow(dt) {
    this.showTime += dt;
    this._textClock = this.showTime;
    if (this.showTime >= this.textStart && !this._textBurstsDone) {
      this._textBurstsDone = true;
      const meta = this.textMeta;
      if (meta) {
        this._spawnBurst(meta.leftX, meta.leftY, 'peony', 1.15, PALETTE[1]);
        this._spawnBurst(meta.rightX, meta.rightY, 'peony', 1.15, PALETTE[0]);
        if (this.sound) this.sound.playBoom(1.1);
      }
    }

    if (this.showTime >= this.nextSide && this.showTime < 7.55) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const outer = this.w < 700 ? 0.1 : 0.07;
      const tx = side < 0
        ? this.w * (outer + Math.random() * 0.1)
        : this.w * (1 - outer - Math.random() * 0.1);
      const ty = this.h * (0.22 + Math.random() * 0.23);
      const type = Math.random() < 0.2 ? 'willow' : Math.random() < 0.42 ? 'ring' : 'peony';
      this._spawnRocket(tx, ty, type, 0.82 + Math.random() * 0.3);
      this.nextSide += (0.3 + Math.random() * 0.28) * (this.reducedMotion ? 1.4 : 1);
    }

    if (this.showTime >= this.nextTop && this.showTime < 7.1) {
      const tx = this.w * (0.34 + Math.random() * 0.32);
      const ty = this.h * (0.13 + Math.random() * 0.09);
      this._spawnRocket(tx, ty, Math.random() < 0.5 ? 'willow' : 'peony', 1.05 + Math.random() * 0.2);
      this.nextTop += (0.78 + Math.random() * 0.55) * (this.reducedMotion ? 1.35 : 1);
    }

    if (!this.finalHeartDone && this.showTime >= 6.85) {
      this.finalHeartDone = true;
      const meta = this.textMeta;
      const cy = meta ? meta.centerY + meta.fontSize * 0.3 : this.h * 0.43;
      this._spawnBurst(this.w / 2, cy, 'heart', 1.35, HEART_COLORS[0]);
      this._spawnBurst(this.w * 0.16, this.h * 0.3, 'willow', 1.05, PALETTE[2]);
      this._spawnBurst(this.w * 0.84, this.h * 0.3, 'willow', 1.05, PALETTE[0]);
      if (this.sound) this.sound.playBoom(1.3);
    }

    this._updateParticles(dt);
    this._updateRockets(dt);
    this._updateFlashes(dt);
    this._draw();

    const capOn = this.showTime > this.textStart + 1.35 && this.showTime < this.textEnd + 0.15;
    if (capOn !== this.captionVisible) {
      this.captionVisible = capOn;
      this.captionEl.classList.toggle('is-show', capOn);
    }

    if (this.showTime >= this.showDuration) {
      this._finish();
    }
  }

  _spawnRocket(targetX, targetY, type, size) {
    const startX = targetX + (Math.random() - 0.5) * this.w * 0.07;
    const startY = this.h + 10;
    const duration = 0.72 + Math.random() * 0.32;
    const rocket = {
      x: startX,
      y: startY,
      px: startX,
      py: startY,
      vx: (targetX - startX) / duration,
      vy: (targetY - startY) / duration,
      targetX,
      targetY,
      age: 0,
      life: duration,
      type,
      size,
      color: pick(PALETTE),
      wobble: Math.random() * Math.PI * 2,
    };
    this.rockets.push(rocket);
    if (this.showTime - this._lastRocketSound > 0.22) {
      this._lastRocketSound = this.showTime;
      if (this.sound) this.sound.playRocket();
    }
  }

  _updateRockets(dt) {
    for (let i = this.rockets.length - 1; i >= 0; i -= 1) {
      const rocket = this.rockets[i];
      rocket.age += dt;
      rocket.px = rocket.x;
      rocket.py = rocket.y;
      rocket.x += rocket.vx * dt;
      rocket.y += rocket.vy * dt;
      if (Math.random() < dt * 38) {
        this.particles.push({
          x: rocket.x + (Math.random() - 0.5) * 4,
          y: rocket.y + 4,
          px: rocket.x,
          py: rocket.y + 4,
          vx: (Math.random() - 0.5) * 24,
          vy: 28 + Math.random() * 50,
          gravity: 30,
          drag: 0.94,
          age: 0,
          life: 0.45 + Math.random() * 0.35,
          color: PALETTE[0],
          size: 1.1 * this.fxScale,
          flicker: true,
          phase: Math.random() * 6.28,
        });
      }
      if (rocket.age >= rocket.life) {
        this.rockets.splice(i, 1);
        this._spawnBurst(rocket.x, rocket.y, rocket.type, rocket.size, rocket.color);
        if (this.sound && Math.random() < 0.9) this.sound.playBoom(rocket.size);
      }
    }
  }

  _spawnBurst(x, y, type, size = 1, baseColor = null) {
    const s = this.fxScale;
    const color = baseColor || pick(PALETTE);
    this.flashes.push({
      x,
      y,
      age: 0,
      life: 0.32,
      radius: 70 * s * size,
      color,
    });

    const add = (vx, vy, count, options = {}) => {
      for (let i = 0; i < count; i += 1) {
        const useColor = options.multiColor
          ? pick(PALETTE)
          : Math.random() < 0.16
            ? [255, 248, 238]
            : color;
        this.particles.push({
          x,
          y,
          px: x,
          py: y,
          vx,
          vy,
          gravity: options.gravity ?? 55 * s,
          drag: options.drag ?? 0.972,
          age: 0,
          life: options.life ?? 1.45 + Math.random() * 0.85,
          color: useColor,
          size: (1.1 + Math.random() * 1.45) * Math.max(0.8, s),
          flicker: options.flicker ?? Math.random() < 0.22,
          phase: Math.random() * 6.28,
        });
      }
    };

    if (type === 'heart') {
      const count = Math.round(100 * Math.max(0.8, s));
      for (let i = 0; i < count; i += 1) {
        const t = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.035;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5;
        const radius = (0.88 + Math.random() * 0.24) * 9.4 * s * size;
        const col = pick(HEART_COLORS);
        this.particles.push({
          x,
          y,
          px: x,
          py: y,
          vx: hx * radius,
          vy: -hy * radius,
          gravity: 34 * s,
          drag: 0.976,
          age: 0,
          life: 1.9 + Math.random() * 0.65,
          color: Math.random() < 0.1 ? [255, 250, 243] : col,
          size: (1.45 + Math.random() * 1.55) * Math.max(0.82, s),
          flicker: Math.random() < 0.25,
          phase: Math.random() * 6.28,
        });
      }
      return;
    }

    if (type === 'ring') {
      const count = Math.round(76 * Math.max(0.78, s) * size);
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2;
        const speed = (165 + Math.random() * 62) * s * size;
        const useColor = i % 5 === 0 ? [255, 245, 232] : color;
        this.particles.push({
          x,
          y,
          px: x,
          py: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          gravity: 42 * s,
          drag: 0.974,
          age: 0,
          life: 1.45 + Math.random() * 0.65,
          color: useColor,
          size: (1.3 + Math.random() * 1.3) * Math.max(0.85, s),
          flicker: Math.random() < 0.18,
          phase: Math.random() * 6.28,
        });
      }
      return;
    }

    if (type === 'willow') {
      const count = Math.round(68 * Math.max(0.78, s) * size);
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (62 + Math.pow(Math.random(), 0.7) * 200) * s * size;
        const col = Math.random() < 0.25 ? pick(PALETTE) : color;
        this.particles.push({
          x,
          y,
          px: x,
          py: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 15 * s,
          gravity: 88 * s,
          drag: 0.988,
          age: 0,
          life: 2.2 + Math.random() * 1.2,
          color: col,
          size: (1.2 + Math.random() * 1.3) * Math.max(0.82, s),
          flicker: Math.random() < 0.3,
          phase: Math.random() * 6.28,
        });
      }
      return;
    }

    // peony
    const count = Math.round(96 * Math.max(0.78, s) * size);
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (58 + Math.pow(Math.random(), 0.6) * 235) * s * size;
      this.particles.push({
        x,
        y,
        px: x,
        py: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 58 * s,
        drag: 0.974,
        age: 0,
        life: 1.25 + Math.random() * 1.0,
        color: Math.random() < 0.3 ? pick(PALETTE) : color,
        size: (1.3 + Math.random() * 1.45) * Math.max(0.82, s),
        flicker: Math.random() < 0.24,
        phase: Math.random() * 6.28,
      });
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.px = p.x;
      p.py = p.y;
      const friction = Math.pow(p.drag, dt * 60);
      p.vx *= friction;
      p.vy = p.vy * friction + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  _updateFlashes(dt) {
    for (let i = this.flashes.length - 1; i >= 0; i -= 1) {
      this.flashes[i].age += dt;
      if (this.flashes[i].age >= this.flashes[i].life) this.flashes.splice(i, 1);
    }
  }

  _clearCanvas() {
    if (!this.ctx) return;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  _draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    // Soft flashes
    for (const flash of this.flashes) {
      const t = flash.age / flash.life;
      const alpha = (1 - t) * 0.5;
      const radius = flash.radius * (0.55 + t * 0.95);
      const gradient = ctx.createRadialGradient(flash.x, flash.y, 0, flash.x, flash.y, radius);
      gradient.addColorStop(0, rgba(flash.color, alpha));
      gradient.addColorStop(0.45, rgba(flash.color, alpha * 0.35));
      gradient.addColorStop(1, rgba(flash.color, 0));
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(flash.x, flash.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ordinary firework particles
    for (const p of this.particles) {
      const t = p.age / p.life;
      let alpha = Math.pow(1 - t, 1.35);
      if (p.flicker) alpha *= 0.68 + 0.32 * Math.sin(p.age * 42 + p.phase);
      alpha = clamp(alpha, 0, 1);
      if (alpha <= 0.01) continue;
      const width = p.size * (0.55 + alpha * 0.7);
      ctx.strokeStyle = rgba(p.color, alpha * 0.9);
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.fillStyle = rgba([255, 250, 240], alpha * 0.55);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.45, width * 0.32), 0, Math.PI * 2);
      ctx.fill();
    }

    // Message-forming particles
    const textT = this.showTime - this.textStart;
    if (textT > 0 && this.textParticles.length) {
      const fadeIn = smoothstep(0, 0.16, textT);
      const fadeOut = 1 - smoothstep(this.textHold, this.textEnd, textT);
      const globalAlpha = fadeIn * fadeOut;
      if (globalAlpha > 0.005) {
        for (const p of this.textParticles) {
          const alpha = this._drawTextParticle(ctx, p, textT, globalAlpha);
          if (alpha <= 0) continue;
        }
      }
    }

    // Rockets
    for (const rocket of this.rockets) {
      const tail = 0.055;
      const tailX = rocket.x - rocket.vx * tail;
      const tailY = rocket.y - rocket.vy * tail;
      const gradient = ctx.createLinearGradient(tailX, tailY, rocket.x, rocket.y);
      gradient.addColorStop(0, rgba(rocket.color, 0));
      gradient.addColorStop(1, rgba([255, 248, 232], 0.95));
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 2.1 * this.fxScale;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(rocket.x, rocket.y);
      ctx.stroke();
      ctx.fillStyle = rgba([255, 250, 238], 0.95);
      ctx.beginPath();
      ctx.arc(rocket.x, rocket.y, 1.9 * this.fxScale, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'source-over';
  }

  _textPosition(p, local) {
    const t = Math.max(0, local);
    const drag = 2.25;
    const travel = (1 - Math.exp(-drag * t)) / drag;
    const bx = p.sx + p.vx * travel;
    const by = p.sy + p.vy * travel + 26 * t * t * this.fxScale;
    const u = smoothstep(0, 0.98, t);
    const tx = p.tx + Math.sin(this.showTime * 2.2 + p.phase) * 1.1 * u;
    const ty = p.ty + Math.cos(this.showTime * 1.8 + p.phase * 1.4) * 1.1 * u;
    return {
      x: bx + (tx - bx) * u,
      y: by + (ty - by) * u,
      u,
    };
  }

  _drawTextParticle(ctx, p, textT, globalAlpha) {
    const local = textT - p.delay;
    if (local < -0.05) return 0;
    const current = this._textPosition(p, local);
    const previous = this._textPosition(p, local - 0.035);
    const distance = Math.hypot(current.x - previous.x, current.y - previous.y);
    const twinkle = 0.72 + 0.28 * Math.sin(this.showTime * 5.2 + p.phase);
    const alpha = clamp(globalAlpha * (0.7 + 0.3 * current.u) * twinkle, 0, 1);
    if (alpha <= 0.01) return 0;

    ctx.strokeStyle = rgba(p.color, alpha * 0.94);
    ctx.lineWidth = p.size;
    ctx.beginPath();
    ctx.moveTo(previous.x, previous.y);
    ctx.lineTo(current.x, current.y);
    ctx.stroke();

    // Soft glow pass, then a crisp head dot: once the text has assembled the
    // spark-to-spark distance becomes sub-pixel, so the dots keep characters alive.
    ctx.fillStyle = rgba(p.color, alpha * 0.1);
    ctx.beginPath();
    ctx.arc(current.x, current.y, Math.max(1.9, p.size * 2.1), 0, Math.PI * 2);
    ctx.fill();

    // The crisp dot is what keeps each character legible once the sparks settle.
    ctx.fillStyle = rgba([255, 250, 242], alpha * 0.8);
    ctx.beginPath();
    ctx.arc(current.x, current.y, Math.max(0.7, p.size * 0.62), 0, Math.PI * 2);
    ctx.fill();
    return alpha;
  }
}
