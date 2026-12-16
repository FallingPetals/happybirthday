import * as THREE from 'three';

const TAU = Math.PI * 2;
const ENV_WIDTH = 3.6;
const ENV_HEIGHT = ENV_WIDTH / 1.46;
const ENV_DEPTH = 0.14;
const FLAP_HEIGHT = ENV_HEIGHT * 0.58;
const FRONT_Z = ENV_DEPTH / 2 + 0.022;
const LABEL_Z = FRONT_Z + 0.07;
const FOV = 32;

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

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(value) {
  const p = clamp01(value);
  return 1 - Math.pow(1 - p, 3);
}

function easeInOutCubic(value) {
  const p = clamp01(value);
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

function roundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function heartCanvasPath(ctx, cx, cy, size) {
  const s = size;
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.9);
  ctx.bezierCurveTo(cx - s * 0.9, cy + s * 0.2, cx - s * 0.95, cy - s * 0.7, cx - s * 0.38, cy - s * 0.78);
  ctx.bezierCurveTo(cx - s * 0.14, cy - s * 0.82, cx, cy - s * 0.58, cx, cy - s * 0.36);
  ctx.bezierCurveTo(cx, cy - s * 0.58, cx + s * 0.14, cy - s * 0.82, cx + s * 0.38, cy - s * 0.78);
  ctx.bezierCurveTo(cx + s * 0.95, cy - s * 0.7, cx + s * 0.9, cy + s * 0.2, cx, cy + s * 0.9);
  ctx.closePath();
}

function drawSpacedText(ctx, text, cx, cy, options = {}) {
  const spacing = options.spacing || 0;
  const chars = Array.from(String(text || ''));
  ctx.font = options.font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const widths = chars.map((char) => ctx.measureText(char).width);
  const total = widths.reduce((sum, width) => sum + width, 0) + spacing * Math.max(0, chars.length - 1);
  let cursor = cx - total / 2;
  chars.forEach((char, index) => {
    ctx.fillText(char, cursor, cy);
    cursor += widths[index] + spacing;
  });
  return total;
}

function spacedTextWidth(ctx, text, font, spacing) {
  const chars = Array.from(String(text || ''));
  ctx.font = font;
  const widths = chars.map((char) => ctx.measureText(char).width);
  return widths.reduce((sum, width) => sum + width, 0) + spacing * Math.max(0, chars.length - 1);
}

function fitSpacedFont(ctx, text, weight, baseSize, family, spacing, maxWidth, minSize = 22) {
  let size = baseSize;
  let actualSpacing = spacing;
  while (size > minSize) {
    const font = `${weight} ${size}px ${family}`;
    if (spacedTextWidth(ctx, text, font, actualSpacing) <= maxWidth) break;
    size -= 2;
    actualSpacing = Math.max(1, spacing * (size / baseSize));
  }
  return { font: `${weight} ${size}px ${family}`, spacing: actualSpacing, size };
}

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  const radius = Math.min(r, w / 2, h / 2);
  s.moveTo(x + radius, y);
  s.lineTo(x + w - radius, y);
  s.quadraticCurveTo(x + w, y, x + w, y + radius);
  s.lineTo(x + w, y + h - radius);
  s.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  s.lineTo(x + radius, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - radius);
  s.lineTo(x, y + radius);
  s.quadraticCurveTo(x, y, x + radius, y);
  s.closePath();
  return s;
}

function heartShape(size) {
  const s = new THREE.Shape();
  const k = size;
  s.moveTo(0, -0.9 * k);
  s.bezierCurveTo(-0.9 * k, -0.2 * k, -0.95 * k, 0.7 * k, -0.38 * k, 0.78 * k);
  s.bezierCurveTo(-0.14 * k, 0.82 * k, 0, 0.58 * k, 0, 0.36 * k);
  s.bezierCurveTo(0, 0.58 * k, 0.14 * k, 0.82 * k, 0.38 * k, 0.78 * k);
  s.bezierCurveTo(0.95 * k, 0.7 * k, 0.9 * k, -0.2 * k, 0, -0.9 * k);
  s.closePath();
  return s;
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

function makePaperGrain(ctx, width, height, seed, count = 1900) {
  const rng = makeRng(seed);
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const x = rng() * width;
    const y = rng() * height;
    const length = 2 + rng() * 12;
    const angle = (rng() - 0.5) * 0.7;
    ctx.strokeStyle = rng() > 0.5
      ? `rgba(255, 246, 234, ${(0.025 + rng() * 0.055).toFixed(3)})`
      : `rgba(88, 34, 57, ${(0.02 + rng() * 0.045).toFixed(3)})`;
    ctx.lineWidth = 0.6 + rng() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    ctx.stroke();
  }
  for (let i = 0; i < 420; i += 1) {
    const x = rng() * width;
    const y = rng() * height;
    ctx.fillStyle = rng() > 0.45
      ? `rgba(255, 250, 242, ${(0.05 + rng() * 0.12).toFixed(3)})`
      : `rgba(84, 31, 53, ${(0.025 + rng() * 0.06).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, 0.45 + rng() * 1.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawFoilStroke(ctx, x, y, w, h, r) {
  const foil = ctx.createLinearGradient(x, y, x + w, y + h);
  foil.addColorStop(0, '#ffecc4');
  foil.addColorStop(0.33, '#f7c789');
  foil.addColorStop(0.62, '#e79d73');
  foil.addColorStop(1, '#ffd9a1');
  ctx.save();
  ctx.shadowColor = 'rgba(255, 220, 170, 0.35)';
  ctx.shadowBlur = 7;
  ctx.strokeStyle = foil;
  ctx.lineWidth = 3.6;
  roundedRectPath(ctx, x, y, w, h, r);
  ctx.stroke();
  ctx.restore();
}

function makeBumpTexture() {
  const size = 256;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  const rng = makeRng(0x1a9f);
  for (let i = 0; i < image.data.length; i += 4) {
    const value = 118 + Math.floor(rng() * 50);
    image.data[i] = value;
    image.data[i + 1] = value;
    image.data[i + 2] = value;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  for (let i = 0; i < 900; i += 1) {
    const x = rng() * size;
    const y = rng() * size;
    const length = 3 + rng() * 20;
    const angle = (rng() - 0.5) * 0.6;
    ctx.strokeStyle = rng() > 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.13)';
    ctx.lineWidth = 0.7 + rng() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.2, 1.6);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function makeFrontTexture() {
  const width = 1024;
  const height = Math.round(width * (ENV_HEIGHT / ENV_WIDTH));
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const radius = width * 0.052;
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  roundedRectPath(ctx, 0, 0, width, height, radius);
  ctx.clip();

  const base = ctx.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, '#6f2947');
  base.addColorStop(0.28, '#591c38');
  base.addColorStop(0.58, '#46142d');
  base.addColorStop(0.84, '#360d24');
  base.addColorStop(1, '#260817');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width * 0.18, height * 0.08, 0, width * 0.18, height * 0.08, width * 0.82);
  glow.addColorStop(0, 'rgba(255, 224, 180, 0.36)');
  glow.addColorStop(0.35, 'rgba(255, 190, 150, 0.12)');
  glow.addColorStop(1, 'rgba(255, 190, 150, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  const shade = ctx.createLinearGradient(0, height * 0.42, 0, height);
  shade.addColorStop(0, 'rgba(10, 2, 8, 0)');
  shade.addColorStop(1, 'rgba(10, 2, 8, 0.25)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);

  // Shadowed opening at the top: hidden while the flap is closed, revealed as
  // the folded flap swings up.
  const mouthShade = ctx.createLinearGradient(0, 0, 0, height * 0.34);
  mouthShade.addColorStop(0, 'rgba(8, 2, 8, 0.86)');
  mouthShade.addColorStop(0.3, 'rgba(8, 2, 8, 0.4)');
  mouthShade.addColorStop(1, 'rgba(8, 2, 8, 0)');
  ctx.fillStyle = mouthShade;
  ctx.fillRect(0, 0, width, height * 0.34);

  makePaperGrain(ctx, width, height, 0x51f7d, 2000);

  // Soft folded-paper creases.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 224, 185, 0.3)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(width * 0.5, height * 0.48);
  ctx.lineTo(width, height);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(12, 3, 10, 0.26)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, height + 3);
  ctx.lineTo(width * 0.5, height * 0.48 + 4);
  ctx.lineTo(width, height + 3);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 224, 185, 0.2)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width * 0.5, height * 0.48);
  ctx.lineTo(width, 0);
  ctx.stroke();
  ctx.restore();

  // A quiet field of little hearts makes the paper less flat.
  const heartRng = makeRng(0xbea7);
  for (let i = 0; i < 28; i += 1) {
    const hx = heartRng() * width;
    const hy = heartRng() * height;
    const hs = 9 + heartRng() * 15;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate((heartRng() - 0.5) * 0.8);
    heartCanvasPath(ctx, 0, 0, hs);
    ctx.fillStyle = `rgba(255, 224, 183, ${(0.06 + heartRng() * 0.08).toFixed(3)})`;
    ctx.fill();
    ctx.restore();
  }

  drawFoilStroke(ctx, 19, 19, width - 38, height - 38, radius * 0.76);
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 226, 184, 0.25)';
  ctx.lineWidth = 1.2;
  roundedRectPath(ctx, 28, 28, width - 56, height - 56, radius * 0.64);
  ctx.stroke();
  ctx.restore();

  // Small foil hearts in the two lower corners.
  [0.08, 0.92].forEach((rx, index) => {
    ctx.save();
    ctx.translate(width * rx, height * 0.8);
    ctx.rotate(index === 0 ? -0.2 : 0.2);
    heartCanvasPath(ctx, 0, 0, 18);
    ctx.fillStyle = 'rgba(255, 220, 170, 0.42)';
    ctx.fill();
    ctx.restore();
  });
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function drawFlapPath(ctx, width, height, inset = 0) {
  const r = width * 0.055;
  ctx.beginPath();
  ctx.moveTo(inset + r, inset);
  ctx.lineTo(width - inset - r, inset);
  ctx.quadraticCurveTo(width - inset, inset, width - inset, inset + r);
  ctx.lineTo(width * 0.5, height - inset * 0.55);
  ctx.lineTo(inset, inset + r);
  ctx.quadraticCurveTo(inset, inset, inset + r, inset);
  ctx.closePath();
}

function makeFlapTexture(inner = false) {
  const width = 1024;
  const height = Math.round(width * (FLAP_HEIGHT / ENV_WIDTH));
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  drawFlapPath(ctx, width, height, 2);
  ctx.clip();

  if (inner) {
    const lining = ctx.createLinearGradient(0, 0, width * 0.35, height);
    lining.addColorStop(0, '#f5dfcc');
    lining.addColorStop(0.5, '#e7b9aa');
    lining.addColorStop(1, '#cc8c94');
    ctx.fillStyle = lining;
    ctx.fillRect(0, 0, width, height);
    const sheen = ctx.createRadialGradient(width * 0.32, height * 0.08, 0, width * 0.32, height * 0.08, width * 0.75);
    sheen.addColorStop(0, 'rgba(255, 250, 238, 0.55)');
    sheen.addColorStop(0.48, 'rgba(255, 224, 200, 0.16)');
    sheen.addColorStop(1, 'rgba(255, 224, 200, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, width, height);
    makePaperGrain(ctx, width, height, 0x9f2b, 900);
    const heartRng = makeRng(0x7e11);
    for (let i = 0; i < 24; i += 1) {
      const hx = width * (0.14 + heartRng() * 0.72);
      const hy = height * (0.14 + heartRng() * 0.72);
      heartCanvasPath(ctx, hx, hy, 7 + heartRng() * 10);
      ctx.fillStyle = `rgba(166, 91, 109, ${(0.14 + heartRng() * 0.16).toFixed(3)})`;
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255, 218, 164, 0.6)';
    ctx.lineWidth = 2.4;
    drawFlapPath(ctx, width, height, 19);
    ctx.stroke();
  } else {
    const paper = ctx.createLinearGradient(0, 0, width, height);
    paper.addColorStop(0, '#773048');
    paper.addColorStop(0.34, '#601f3a');
    paper.addColorStop(0.7, '#48142c');
    paper.addColorStop(1, '#300b1d');
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, width, height);
    const highlight = ctx.createLinearGradient(0, 0, 0, height);
    highlight.addColorStop(0, 'rgba(255, 228, 194, 0.26)');
    highlight.addColorStop(0.4, 'rgba(255, 228, 194, 0)');
    highlight.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
    ctx.fillStyle = highlight;
    ctx.fillRect(0, 0, width, height);
    makePaperGrain(ctx, width, height, 0x3df1, 1300);

    ctx.save();
    ctx.shadowColor = 'rgba(65, 18, 42, 0.32)';
    ctx.shadowBlur = 18;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 8;
    drawFlapPath(ctx, width, height, 21);
    ctx.stroke();
    ctx.restore();

    const heartRng = makeRng(0xd1ea);
    for (let i = 0; i < 12; i += 1) {
      const hx = width * (0.12 + heartRng() * 0.76);
      const hy = height * (0.26 + heartRng() * 0.58);
      heartCanvasPath(ctx, hx, hy, 7 + heartRng() * 11);
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate((heartRng() - 0.5) * 0.6);
      ctx.translate(-hx, -hy);
      ctx.fillStyle = `rgba(255, 219, 166, ${(0.14 + heartRng() * 0.12).toFixed(3)})`;
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.shadowColor = 'rgba(255, 224, 178, 0.5)';
    ctx.shadowBlur = 9;
    const foil = ctx.createLinearGradient(0, 0, width, height);
    foil.addColorStop(0, '#ffe9c1');
    foil.addColorStop(0.35, '#f7c487');
    foil.addColorStop(0.7, '#e79a72');
    foil.addColorStop(1, '#ffd79d');
    ctx.strokeStyle = foil;
    ctx.lineWidth = 3;
    drawFlapPath(ctx, width, height, 18);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(255, 222, 174, 0.82)';
    drawSpacedText(ctx, 'A LITTLE SURPRISE FOR YOU', width / 2, height * 0.21, {
      font: '600 26px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
      spacing: 9,
    });
    ctx.fillStyle = 'rgba(255, 225, 183, 0.34)';
    ctx.fillRect(width * 0.34, height * 0.27, width * 0.32, 1.5);
    ctx.save();
    ctx.translate(width * 0.5, height * 0.31);
    heartCanvasPath(ctx, 0, 0, 10);
    ctx.fillStyle = 'rgba(255, 218, 164, 0.72)';
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function makeLabelTexture(label) {
  const width = 1024;
  const height = Math.round(width * (ENV_HEIGHT / ENV_WIDTH));
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, width, height);

  // Address with a small embossed heart above it.
  ctx.save();
  ctx.translate(width * 0.5, height * 0.642);
  heartCanvasPath(ctx, 0, 0, 18);
  ctx.fillStyle = 'rgba(255, 222, 175, 0.9)';
  ctx.shadowColor = 'rgba(18, 5, 14, 0.55)';
  ctx.shadowBlur = 4;
  ctx.fill();
  ctx.restore();

  const addressY = height * 0.742;
  ctx.save();
  const addressFoil = ctx.createLinearGradient(width * 0.24, 0, width * 0.76, 0);
  addressFoil.addColorStop(0, '#fff0d0');
  addressFoil.addColorStop(0.45, '#ffd29a');
  addressFoil.addColorStop(1, '#e9a66c');
  ctx.fillStyle = addressFoil;
  ctx.shadowColor = 'rgba(18, 5, 14, 0.62)';
  ctx.shadowBlur = 3;
  const addressFamily = '"ZCOOL XiaoWei", "STKaiti", "KaiTi", "Segoe UI", serif';
  const addressFont = fitSpacedFont(ctx, label, 400, 52, addressFamily, 7, width * 0.8, 26);
  drawSpacedText(ctx, label, width / 2, addressY, {
    font: addressFont.font,
    spacing: addressFont.spacing,
  });
  ctx.restore();

  // A small translucent instruction pill.
  const cueY = height * 0.898;
  const cueFont = '500 33px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.font = cueFont;
  const cueText = '轻触拆开';
  const cueSpacing = 6;
  const cues = Array.from(cueText);
  const cueWidth = cues.reduce((sum, char) => sum + ctx.measureText(char).width, 0) + cueSpacing * (cues.length - 1);
  const heartGap = 19;
  const heartWidth = 24;
  const pillW = cueWidth + heartGap + heartWidth + 80;
  const pillH = 72;
  const pillX = width / 2 - pillW / 2;
  const pillY = cueY - pillH / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(10, 2, 8, 0.45)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = 'rgba(34, 11, 24, 0.34)';
  ctx.strokeStyle = 'rgba(255, 222, 176, 0.65)';
  ctx.lineWidth = 2;
  roundedRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  const cueFoil = ctx.createLinearGradient(width * 0.35, 0, width * 0.65, 0);
  cueFoil.addColorStop(0, '#fff0d2');
  cueFoil.addColorStop(0.55, '#ffd09a');
  cueFoil.addColorStop(1, '#eaa56c');
  ctx.fillStyle = cueFoil;
  const cueStart = width / 2 - (cueWidth + heartGap + heartWidth) / 2;
  drawSpacedText(ctx, cueText, cueStart + cueWidth / 2, cueY, { font: cueFont, spacing: cueSpacing });
  ctx.save();
  ctx.translate(cueStart + cueWidth + heartGap + heartWidth / 2, cueY);
  heartCanvasPath(ctx, 0, 0, 12);
  ctx.fillStyle = 'rgba(255, 150, 181, 0.92)';
  ctx.fill();
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function makeGlowTexture() {
  const size = 128;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,244,226,0.92)');
  g.addColorStop(0.5, 'rgba(255,190,175,0.32)');
  g.addColorStop(1, 'rgba(255,120,160,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function makeEnvironment(renderer) {
  const width = 256;
  const height = 128;
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#3c1d38');
  bg.addColorStop(0.45, '#5c2949');
  bg.addColorStop(0.72, '#2a1025');
  bg.addColorStop(1, '#0d0612');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  const bright = ctx.createRadialGradient(width * 0.23, height * 0.23, 0, width * 0.23, height * 0.23, width * 0.3);
  bright.addColorStop(0, 'rgba(255, 246, 224, 0.98)');
  bright.addColorStop(0.24, 'rgba(255, 203, 166, 0.75)');
  bright.addColorStop(1, 'rgba(255, 170, 190, 0)');
  ctx.fillStyle = bright;
  ctx.fillRect(0, 0, width, height);
  const pink = ctx.createRadialGradient(width * 0.75, height * 0.55, 0, width * 0.75, height * 0.55, width * 0.3);
  pink.addColorStop(0, 'rgba(255, 130, 170, 0.8)');
  pink.addColorStop(1, 'rgba(255, 130, 170, 0)');
  ctx.fillStyle = pink;
  ctx.fillRect(0, 0, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromEquirectangular(texture);
  pmrem.dispose();
  texture.dispose();
  return target;
}

export class GateEnvelope3D {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.stage = canvas.parentElement || canvas;
    this.label = options.label || 'TO · 亲爱的媛媛';
    this.running = false;
    this.disposed = false;
    this.opened = false;
    this.opening = false;
    this.openElapsed = 0;
    this.time = 0;
    this.lastTime = 0;
    this.raf = 0;
    this.pointerX = 0;
    this.pointerY = 0;
    this.pointerTX = 0;
    this.pointerTY = 0;
    this.tracked = [];
    this.flapOpenAngle = 2.5;
    this.resizeObserver = null;
    this._onFrame = this._frame.bind(this);
    this._onResize = this._handleResize.bind(this);
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerLeave = this._handlePointerLeave.bind(this);

    this._initRenderer();
    this._initScene();
    this._buildEnvelope();
    this._initSparkles();
    this._resize();
  }

  _track(resource) {
    if (resource) this.tracked.push(resource);
    return resource;
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this._dummy = new THREE.Vector3();
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80);
    this.camera.position.set(0, 0, 9);
    this.camera.lookAt(0, 0, 0);
    this.scene.add(new THREE.HemisphereLight(0xffe9e0, 0x32132b, 0.78));
    const key = new THREE.DirectionalLight(0xfff1dd, 2.05);
    key.position.set(-2.9, 3.4, 4.4);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xffa7c2, 0.85);
    fill.position.set(3.2, 0.5, 3.2);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffd3aa, 0.7);
    rim.position.set(0.7, -2.8, 3.5);
    this.scene.add(rim);
    this.environmentTarget = makeEnvironment(this.renderer);
    this.scene.environment = this.environmentTarget.texture;
    this.root = new THREE.Group();
    this.envelope = new THREE.Group();
    this.root.add(this.envelope);
    this.scene.add(this.root);
    this.baseRotationX = -0.14;
    this.baseRotationY = 0.1;
  }

  _paperMaterial(texture, options = {}) {
    const material = new THREE.MeshPhysicalMaterial({
      map: texture || null,
      color: texture ? 0xffffff : (options.color || 0xe6b3b1),
      transparent: Boolean(texture),
      opacity: 1,
      roughness: options.roughness ?? 0.82,
      metalness: options.metalness ?? 0.04,
      clearcoat: options.clearcoat ?? 0.12,
      clearcoatRoughness: 0.55,
      sheen: 0.45,
      sheenColor: new THREE.Color(0xffe6da),
      sheenRoughness: 0.72,
      bumpMap: options.bumpMap || null,
      bumpScale: options.bumpScale ?? 0.008,
      side: THREE.FrontSide,
      depthWrite: options.depthWrite ?? true,
    });
    return this._track(material);
  }

  _buildEnvelope() {
    this.bumpTexture = this._track(makeBumpTexture());
    this.frontTexture = this._track(makeFrontTexture());
    this.labelTexture = this._track(makeLabelTexture(this.label));
    this.flapTexture = this._track(makeFlapTexture(false));
    this.flapInnerTexture = this._track(makeFlapTexture(true));
    this.glowTexture = this._track(makeGlowTexture());

    // Outer paper body with real thickness and a soft bevel.
    const bodyShape = roundedRectShape(ENV_WIDTH, ENV_HEIGHT, 0.18);
    const bodyGeometry = this._track(new THREE.ExtrudeGeometry(bodyShape, {
      depth: ENV_DEPTH,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 4,
      curveSegments: 12,
    }));
    bodyGeometry.translate(0, 0, -ENV_DEPTH / 2);
    const bodyMaterial = this._track(new THREE.MeshPhysicalMaterial({
      color: 0x4c1732,
      roughness: 0.74,
      metalness: 0.04,
      clearcoat: 0.1,
      clearcoatRoughness: 0.6,
      sheen: 0.55,
      sheenColor: new THREE.Color(0xffe1d5),
      sheenRoughness: 0.66,
    }));
    this.body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    this.envelope.add(this.body);

    // Front face: slightly bowed paper, printed with a foil border and grain.
    const frontGeometry = this._track(new THREE.PlaneGeometry(ENV_WIDTH, ENV_HEIGHT, 48, 36));
    const frontPositions = frontGeometry.attributes.position;
    for (let i = 0; i < frontPositions.count; i += 1) {
      const x = frontPositions.getX(i);
      const y = frontPositions.getY(i);
      const bow = Math.cos((x / ENV_WIDTH) * Math.PI) * Math.cos((y / ENV_HEIGHT) * Math.PI) * 0.022;
      frontPositions.setZ(i, bow);
    }
    frontPositions.needsUpdate = true;
    frontGeometry.computeVertexNormals();
    const frontMaterial = this._paperMaterial(this.frontTexture, {
      bumpMap: this.bumpTexture,
      bumpScale: 0.011,
      roughness: 0.84,
      depthWrite: true,
    });
    this.front = new THREE.Mesh(frontGeometry, frontMaterial);
    this.front.position.z = FRONT_Z;
    this.envelope.add(this.front);

    // Bottom folded pocket — a real raised paper layer catching the light.
    const pocketShape = new THREE.Shape();
    pocketShape.moveTo(-ENV_WIDTH / 2 + 0.16, -ENV_HEIGHT / 2 + 0.04);
    pocketShape.lineTo(ENV_WIDTH / 2 - 0.16, -ENV_HEIGHT / 2 + 0.04);
    pocketShape.lineTo(0, ENV_HEIGHT * 0.065);
    pocketShape.closePath();
    const pocketGeometry = this._track(new THREE.ExtrudeGeometry(pocketShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.012,
      bevelSegments: 3,
      curveSegments: 4,
    }));
    const pocketMaterial = this._track(new THREE.MeshPhysicalMaterial({
      color: 0x5c1d37,
      roughness: 0.8,
      metalness: 0.03,
      clearcoat: 0.1,
      clearcoatRoughness: 0.6,
      sheen: 0.4,
      sheenColor: new THREE.Color(0xffe7db),
      sheenRoughness: 0.7,
      bumpMap: this.bumpTexture,
      bumpScale: 0.007,
    }));
    this.pocket = new THREE.Mesh(pocketGeometry, pocketMaterial);
    this.pocket.position.z = FRONT_Z + 0.012;
    this.envelope.add(this.pocket);

    // Two small raised gold-foil hearts at the lower corners.
    const goldMaterial = this._track(new THREE.MeshPhysicalMaterial({
      color: 0xffd39b,
      metalness: 0.78,
      roughness: 0.28,
      clearcoat: 0.45,
      clearcoatRoughness: 0.28,
      sheen: 0.35,
      sheenColor: new THREE.Color(0xfff3d8),
      sheenRoughness: 0.5,
    }));
    const smallHeartGeometry = this._track(new THREE.ExtrudeGeometry(heartShape(0.085), {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 3,
      curveSegments: 10,
    }));
    [-1, 1].forEach((side) => {
      const heart = new THREE.Mesh(smallHeartGeometry, goldMaterial);
      heart.position.set(side * (ENV_WIDTH / 2 - 0.42), -ENV_HEIGHT / 2 + 0.38, FRONT_Z + 0.062);
      heart.rotation.z = side * -0.16;
      heart.rotation.y = side * 0.12;
      this.envelope.add(heart);
    });

    // Address, heart ornament and the "open" cue are printed on a clear foil plane.
    const labelGeometry = this._track(new THREE.PlaneGeometry(ENV_WIDTH, ENV_HEIGHT));
    const labelMaterial = this._track(new THREE.MeshBasicMaterial({
      map: this.labelTexture,
      transparent: true,
      depthWrite: false,
      toneMapped: true,
    }));
    this.labelMaterial = labelMaterial;
    this.labelMesh = new THREE.Mesh(labelGeometry, labelMaterial);
    this.labelMesh.position.z = LABEL_Z;
    this.labelMesh.renderOrder = 8;
    this.envelope.add(this.labelMesh);

    // A warm, soft light leak appears at the envelope mouth as the flap opens.
    this.mouthGlowMaterial = this._track(new THREE.SpriteMaterial({
      map: this.glowTexture,
      color: 0xffc58f,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    this.mouthGlow = new THREE.Sprite(this.mouthGlowMaterial);
    this.mouthGlow.position.set(0, ENV_HEIGHT / 2 + 0.015, FRONT_Z - 0.03);
    this.mouthGlow.scale.set(2.5, 0.75, 1);
    this.mouthGlow.renderOrder = 3;
    this.envelope.add(this.mouthGlow);

    // The hinged top flap: one paper face and one satin lining face.
    this.flapPivot = new THREE.Group();
    this.flapPivot.position.set(0, ENV_HEIGHT / 2, FRONT_Z + 0.034);
    this.envelope.add(this.flapPivot);
    const flapGeometry = this._track(new THREE.PlaneGeometry(ENV_WIDTH, FLAP_HEIGHT, 32, 24));
    this.flapGeometry = flapGeometry;
    const flapPositions = flapGeometry.attributes.position;
    for (let i = 0; i < flapPositions.count; i += 1) {
      const x = flapPositions.getX(i);
      const y = flapPositions.getY(i);
      const hingeDistance = clamp01((FLAP_HEIGHT / 2 - y) / FLAP_HEIGHT);
      const curl = Math.cos((x / ENV_WIDTH) * Math.PI) * hingeDistance * 0.026;
      flapPositions.setZ(i, curl);
    }
    flapPositions.needsUpdate = true;
    flapGeometry.computeVertexNormals();
    const flapMaterial = this._track(new THREE.MeshPhysicalMaterial({
      map: this.flapTexture,
      transparent: true,
      roughness: 0.8,
      metalness: 0.04,
      clearcoat: 0.16,
      clearcoatRoughness: 0.55,
      sheen: 0.4,
      sheenColor: new THREE.Color(0xffeadf),
      sheenRoughness: 0.7,
      bumpMap: this.bumpTexture,
      bumpScale: 0.006,
      depthWrite: true,
    }));
    this.flapFrontMaterial = flapMaterial;
    this.flapFront = new THREE.Mesh(flapGeometry, flapMaterial);
    this.flapFront.position.set(0, -FLAP_HEIGHT / 2, 0.012);
    this.flapFront.renderOrder = 4;
    this.flapPivot.add(this.flapFront);

    const flapBackMaterial = this._track(new THREE.MeshPhysicalMaterial({
      map: this.flapInnerTexture,
      transparent: true,
      roughness: 0.6,
      metalness: 0.08,
      clearcoat: 0.3,
      clearcoatRoughness: 0.35,
      sheen: 0.55,
      sheenColor: new THREE.Color(0xffc6bd),
      sheenRoughness: 0.55,
      depthWrite: true,
    }));
    this.flapBackMaterial = flapBackMaterial;
    this.flapBack = new THREE.Mesh(flapGeometry, flapBackMaterial);
    this.flapBack.position.set(0, -FLAP_HEIGHT / 2, -0.008);
    this.flapBack.rotation.y = Math.PI;
    this.flapBack.renderOrder = 3;
    this.flapPivot.add(this.flapBack);

    this._buildSeal();
  }

  _buildSeal() {
    this.sealGroup = new THREE.Group();
    const sealX = 0;
    const sealY = ENV_HEIGHT / 2 - FLAP_HEIGHT + 0.015;
    const sealZ = FRONT_Z + 0.085;
    this.sealGroup.position.set(sealX, sealY, sealZ);
    this.sealBase = { x: sealX, y: sealY, z: sealZ };
    this.envelope.add(this.sealGroup);

    const rng = makeRng(0x5ea1);
    const sealRadius = 0.235;
    const points = [];
    const count = 44;
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * TAU;
      const radius = sealRadius * (0.92 + rng() * 0.12);
      points.push(new THREE.Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius * 0.96));
    }
    const sealShape = new THREE.Shape(points);
    const sealGeometry = this._track(new THREE.ExtrudeGeometry(sealShape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.02,
      bevelSegments: 4,
      curveSegments: 6,
    }));
    const waxMaterial = this._track(new THREE.MeshPhysicalMaterial({
      color: 0x9a244f,
      roughness: 0.22,
      metalness: 0.06,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
      sheen: 0.5,
      sheenColor: new THREE.Color(0xff9dad),
      sheenRoughness: 0.4,
      transparent: true,
      opacity: 1,
    }));
    this.waxMaterial = waxMaterial;
    this.sealBaseMesh = new THREE.Mesh(sealGeometry, waxMaterial);
    this.sealGroup.add(this.sealBaseMesh);

    const rim = this._track(new THREE.Mesh(
      this._track(new THREE.TorusGeometry(sealRadius * 0.78, 0.012, 14, 48)),
      this._track(new THREE.MeshPhysicalMaterial({
        color: 0xffd6a3,
        metalness: 0.85,
        roughness: 0.26,
        clearcoat: 0.4,
        transparent: true,
        opacity: 0.92,
      })),
    ));
    rim.position.z = 0.085;
    this.sealGroup.add(rim);

    const heartGeometry = this._track(new THREE.ExtrudeGeometry(heartShape(0.135), {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 4,
      curveSegments: 14,
    }));
    const heartMaterial = this._track(new THREE.MeshPhysicalMaterial({
      color: 0xffe4cf,
      roughness: 0.26,
      metalness: 0.35,
      clearcoat: 0.65,
      clearcoatRoughness: 0.26,
      sheen: 0.4,
      sheenColor: new THREE.Color(0xfff5e8),
      transparent: true,
      opacity: 1,
    }));
    this.sealHeartMaterial = heartMaterial;
    this.sealHeart = new THREE.Mesh(heartGeometry, heartMaterial);
    this.sealHeart.position.set(0, 0.005, 0.075);
    this.sealGroup.add(this.sealHeart);
    this.sealRim = rim;

    this.flashMaterial = this._track(new THREE.SpriteMaterial({
      map: this.glowTexture,
      color: 0xffd7ac,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    this.flash = new THREE.Sprite(this.flashMaterial);
    this.flash.position.set(sealX, sealY, sealZ + 0.12);
    this.flash.scale.set(0.25, 0.25, 1);
    this.flash.renderOrder = 7;
    this.envelope.add(this.flash);
    this._initSealBurst();
  }

  _initSealBurst() {
    const count = 26;
    const rng = makeRng(0xb57a);
    const positions = new Float32Array(count * 3);
    this.sealBurstData = [];
    for (let i = 0; i < count; i += 1) {
      const angle = rng() * TAU;
      const speed = 0.35 + rng() * 0.85;
      const sx = this.sealBase.x + (rng() - 0.5) * 0.16;
      const sy = this.sealBase.y + (rng() - 0.5) * 0.16;
      const sz = this.sealBase.z + (rng() - 0.5) * 0.06;
      positions[i * 3] = sx;
      positions[i * 3 + 1] = sy;
      positions[i * 3 + 2] = sz;
      this.sealBurstData.push({
        sx,
        sy,
        sz,
        vx: Math.cos(angle) * speed * 0.72,
        vy: 0.35 + rng() * 0.85,
        vz: 0.18 + Math.sin(angle) * speed * 0.4,
      });
    }
    const geometry = this._track(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.sealBurstGeometry = geometry;
    this.sealBurstMaterial = this._track(new THREE.PointsMaterial({
      map: this.glowTexture,
      color: 0xffd9b4,
      size: 0.052,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    }));
    this.sealBurstPoints = new THREE.Points(geometry, this.sealBurstMaterial);
    this.sealBurstPoints.frustumCulled = false;
    this.sealBurstPoints.renderOrder = 9;
    this.envelope.add(this.sealBurstPoints);
  }

  _updateFlapShape(bend = 0, flutter = 0) {
    if (!this.flapGeometry) return;
    const positions = this.flapGeometry.attributes.position;
    for (let i = 0; i < positions.count; i += 1) {
      const x = positions.getX(i);
      const y = positions.getY(i);
      const distance = clamp01((FLAP_HEIGHT / 2 - y) / FLAP_HEIGHT);
      const cross = Math.cos((x / ENV_WIDTH) * Math.PI);
      const z = cross * distance * 0.026
        + bend * distance * distance * (0.55 + 0.45 * cross)
        + flutter * distance * cross;
      positions.setZ(i, z);
    }
    positions.needsUpdate = true;
    this.flapGeometry.computeVertexNormals();
  }

  _updateSealBurst(t) {
    if (!this.sealBurstPoints) return;
    const age = t - 0.08;
    const life = 0.95;
    const k = clamp01(age / life);
    this.sealBurstMaterial.opacity = age <= 0 || k >= 1 ? 0 : (1 - k) * (1 - k) * 0.92;
    this.sealBurstPoints.visible = this.sealBurstMaterial.opacity > 0.005;
    if (!this.sealBurstPoints.visible) return;
    const positions = this.sealBurstGeometry.attributes.position;
    for (let i = 0; i < this.sealBurstData.length; i += 1) {
      const particle = this.sealBurstData[i];
      positions.setXYZ(
        i,
        particle.sx + particle.vx * age,
        particle.sy + particle.vy * age - 1.55 * age * age,
        particle.sz + particle.vz * age,
      );
    }
    positions.needsUpdate = true;
  }

  _initSparkles() {
    const count = 26;
    const positions = new Float32Array(count * 3);
    const rng = makeRng(0x99c1);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (rng() - 0.5) * 5.5;
      positions[i * 3 + 1] = (rng() - 0.5) * 3.9;
      positions[i * 3 + 2] = -1.8 + rng() * 2.4;
    }
    const geometry = this._track(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = this._track(new THREE.PointsMaterial({
      map: this.glowTexture,
      color: 0xffd8c2,
      size: 0.055,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    this.sparkles = new THREE.Points(geometry, material);
    this.sparkles.renderOrder = 2;
    this.root.add(this.sparkles);
    this.sparkleMaterial = material;
  }

  _resize() {
    const width = Math.max(1, this.canvas.clientWidth || this.stage.clientWidth || 640);
    const height = Math.max(1, this.canvas.clientHeight || this.stage.clientHeight || 600);
    const stageWidth = Math.max(1, this.stage.clientWidth || width);
    const stageHeight = Math.max(1, this.stage.clientHeight || height);
    if (width === this.lastWidth && height === this.lastHeight && this.camera) return;
    this.lastWidth = width;
    this.lastHeight = height;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // Keep enough vertical room for the fully opened flap, especially on short
    // landscape windows where the old stage-sized envelope could hit the edges.
    const viewportCap = (window.innerHeight || stageHeight * 2) * 0.58;
    const envelopePx = Math.max(200, Math.min(540, stageWidth * 0.84, viewportCap));
    const baseTan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const camZ = (ENV_WIDTH * stageHeight) / (2 * baseTan * envelopePx);
    // The canvas is deliberately larger than the visible stage to give the
    // opened flap room. Widen the field of view by the same ratio so the
    // envelope keeps its original pixel size, perspective and lighting.
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(baseTan * (height / stageHeight)));
    this.camera.position.z = camZ;
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    this.envelopePx = envelopePx;
  }

  _handleResize() {
    if (this.disposed) return;
    this.lastWidth = 0;
    this._resize();
  }

  _handlePointerMove(event) {
    if (!this.running || this.opening || this.opened) return;
    const rect = this.stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.pointerTX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerTY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    this.pointerTX = Math.max(-1, Math.min(1, this.pointerTX));
    this.pointerTY = Math.max(-1, Math.min(1, this.pointerTY));
  }

  _handlePointerLeave() {
    this.pointerTX = 0;
    this.pointerTY = 0;
  }

  _bindEvents() {
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    window.addEventListener('pointerleave', this._onPointerLeave, { passive: true });
    document.addEventListener('mouseleave', this._onPointerLeave, { passive: true });
    window.addEventListener('resize', this._onResize, { passive: true });
    if ('ResizeObserver' in window) {
      this.resizeObserver = new ResizeObserver(this._onResize);
      this.resizeObserver.observe(this.canvas);
    }
  }

  start() {
    if (this.running || this.disposed) return;
    this.running = true;
    this._bindEvents();
    this.lastTime = 0;
    this.raf = window.requestAnimationFrame(this._onFrame);
  }

  resize() {
    this.lastWidth = 0;
    this.lastHeight = 0;
    this._resize();
  }

  _frame(now) {
    if (!this.running || this.disposed) return;
    this.raf = window.requestAnimationFrame(this._onFrame);
    if (!this.lastTime) this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.time += dt;
    if (this.opening && !this.opened) {
      this.openElapsed += dt;
      this._updateOpening(this.openElapsed);
    }
    this._updateIdle(dt);
    this.renderer.render(this.scene, this.camera);
  }

  _updateIdle(dt) {
    if (this.opening || this.opened) return;
    const smoothing = 1 - Math.exp(-dt * 3.2);
    this.pointerX += (this.pointerTX - this.pointerX) * smoothing;
    this.pointerY += (this.pointerTY - this.pointerY) * smoothing;
    const sway = Math.sin(this.time * 0.52);
    const bob = Math.sin(this.time * 0.86);
    this.root.rotation.x = this.baseRotationX + this.pointerY * 0.055 + sway * 0.016;
    this.root.rotation.y = this.baseRotationY + this.pointerX * 0.085 + sway * 0.028;
    this.root.rotation.z = Math.sin(this.time * 0.37) * 0.008;
    this.root.position.y = bob * 0.036;
    this.root.position.x = Math.sin(this.time * 0.33) * 0.018;
    this.envelope.position.set(0, 0, 0);
    this.flapPivot.rotation.x = Math.sin(this.time * 0.7) * 0.006;
    this.flapPivot.rotation.z = 0;
    this.sealGroup.visible = true;
    this.sealGroup.position.set(this.sealBase.x, this.sealBase.y, this.sealBase.z);
    this.sealGroup.rotation.set(0, 0, 0);
    this.sealGroup.scale.setScalar(1 + Math.sin(this.time * 2.6) * 0.008);
    this.waxMaterial.opacity = 1;
    this.sealHeartMaterial.opacity = 1;
    this.sealRim.material.opacity = 0.92;
    this.labelMaterial.opacity = 1;
    this.flashMaterial.opacity = 0;
    this.flash.scale.set(0.25, 0.25, 1);
    this.mouthGlowMaterial.opacity = 0;
    this.sealBurstMaterial.opacity = 0;
    this.sealBurstPoints.visible = false;
    if (this.sparkles) {
      this.sparkles.rotation.y = Math.sin(this.time * 0.2) * 0.08;
    }
  }

  _updateOpening(t) {
    // Seal snaps and falls away first.
    const sealPop = clamp01(t / 0.16);
    const sealFall = clamp01((t - 0.09) / 0.52);
    const sealFade = 1 - clamp01((sealFall - 0.42) / 0.48);
    this.sealGroup.position.x = this.sealBase.x + Math.sin(sealFall * 4.2) * 0.035;
    this.sealGroup.position.y = this.sealBase.y - sealFall * sealFall * 1.42;
    this.sealGroup.position.z = this.sealBase.z + Math.sin(sealFall * Math.PI) * 0.22 + sealFall * 0.35;
    this.sealGroup.rotation.x = sealFall * 2.4;
    this.sealGroup.rotation.y = sealFall * 1.2;
    this.sealGroup.rotation.z = sealFall * 1.7;
    this.sealGroup.scale.setScalar(1 + sealPop * 0.06 - sealFall * 0.18);
    this.waxMaterial.opacity = sealFade;
    this.sealHeartMaterial.opacity = sealFade;
    this.sealRim.material.opacity = sealFade * 0.92;
    this.sealGroup.visible = sealFade > 0.01;

    const flashIn = easeOutCubic(clamp01(t / 0.3));
    const flashFade = 1 - clamp01((t - 0.08) / 0.42);
    this.flashMaterial.opacity = flashFade * 0.82;
    const flashScale = 0.35 + flashIn * 1.2;
    this.flash.scale.set(flashScale, flashScale, 1);
    this._updateSealBurst(t);

    // The paper flap swings up around its top hinge.
    const flapProgress = easeOutCubic(clamp01((t - 0.12) / 0.86));
    const overshoot = Math.sin(flapProgress * Math.PI) * 0.045;
    const settle = clamp01((t - 0.86) / 0.72);
    const settleWobble = Math.sin(settle * Math.PI * 3.2) * 0.03 * Math.pow(1 - settle, 2);
    this.flapPivot.rotation.x = flapProgress * this.flapOpenAngle + overshoot + settleWobble;
    this.flapPivot.rotation.z = Math.sin(flapProgress * Math.PI * 1.3) * 0.012 * (1 - flapProgress);
    const bend = -0.115 * Math.sin(flapProgress * Math.PI) * (1 - flapProgress * 0.35);
    this._updateFlapShape(bend, Math.sin(flapProgress * Math.PI * 2) * 0.009);

    const glowFadeIn = clamp01((t - 0.12) / 0.34);
    const glowFadeOut = 1 - clamp01((t - 0.96) / 0.44);
    this.mouthGlowMaterial.opacity = easeOutCubic(glowFadeIn) * glowFadeOut * 0.36;
    this.mouthGlow.scale.set(2.35 + flapProgress * 0.55, 0.64 + flapProgress * 0.26, 1);

    // The front label fades as the envelope opens; the real HTML card rises behind it.
    const labelFade = 1 - clamp01((t - 0.06) / 0.3);
    this.labelMaterial.opacity = labelFade;

    // The envelope itself drifts down and turns slightly, clearing the way for the letter.
    const slide = easeInOutCubic(clamp01((t - 0.75) / 0.86));
    this.envelope.position.y = -slide * 1.9;
    this.envelope.position.z = slide * 0.36;
    this.envelope.rotation.x = -slide * 0.1;
    this.envelope.rotation.z = slide * 0.018;
    this.root.rotation.x += (0 - this.root.rotation.x) * Math.min(1, t * 5);
    this.root.rotation.y += (0 - this.root.rotation.y) * Math.min(1, t * 5);
    this.root.rotation.z *= 0.9;
    this.root.position.y *= 0.9;
    if (t > 1.82) this.opened = true;
  }

  open() {
    if (this.opening || this.opened || this.disposed) return;
    this.opening = true;
    this.openElapsed = 0;
    this.labelMaterial.opacity = 1;
  }

  setLabel(label, force = false) {
    const next = String(label || '');
    if (!next || (!force && next === this.label)) return;
    this.label = next;
    const texture = makeLabelTexture(next);
    if (!texture) return;
    if (this.labelTexture) {
      this.labelMaterial.map = texture;
      this.labelMaterial.needsUpdate = true;
      this.labelTexture.dispose();
      this._track(texture);
      this.labelTexture = texture;
    } else {
      this._track(texture);
      this.labelTexture = texture;
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.running = false;
    if (this.raf) window.cancelAnimationFrame(this.raf);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerleave', this._onPointerLeave);
    document.removeEventListener('mouseleave', this._onPointerLeave);
    window.removeEventListener('resize', this._onResize);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.tracked.forEach((resource) => {
      try { resource.dispose(); } catch (error) { /* noop */ }
    });
    this.environmentTarget?.dispose();
    this.renderer.dispose();
  }
}
