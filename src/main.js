import '@fontsource/great-vibes/latin-400.css';
import '@fontsource/zcool-xiaowei/index.css';
import './style.css';

import {
  DEFAULT_CONTENT,
  DEFAULT_QUALITY,
  QUALITY_PRESETS,
  STORAGE_KEYS,
} from './config.js';
import {
  normalizeContent,
  readStoredContent,
  writeStoredContent,
  contentToEditorValues,
  splitBlessingLines,
} from './content.js';
import { BirthdayScene3D } from './scene3d.js';
import { BirthdayScene2D } from './scene2d.js';
import { GateEnvelope3D } from './envelope3d.js';
import { SoundEngine } from './audio.js';
import { MemoryView } from './memory.js';
import { BirthdayFinale } from './finale.js';

const $ = (id) => document.getElementById(id);
const WIDE_MIN_WIDTH = 680;
const WIDE_MIN_ASPECT = 1.25;
const ULTRA_MIN_WIDTH = 1200;
const ULTRA_MIN_ASPECT = 2.2;
const query = new URLSearchParams(window.location.search);
const prefersReducedMotion = Boolean(
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
);

const state = {
  started: false,
  scene: null,
  sound: null,
  memory: null,
  finale: null,
  content: null,
  envelope3d: null,
  quality: DEFAULT_QUALITY,
  scatterMode: false,
  memoryOpen: false,
  finaleActive: false,
  modalOpen: false,
  envelopeOpen: false,
  autoPaused: prefersReducedMotion,
  toastTimer: 0,
  gateTimer: 0,
  envelopeTimer: 0,
  handoffTimer: 0,
  envelopeFitObserver: null,
  fullscreenHintShown: false,
  lastFocus: null,
};

let els = {};
let wakeLock = null;
let sceneOptions = null;
let writingGroups = [];
let writingTimers = [];
let writingRunId = 0;

function makeSeededRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function safeStorage() {
  try {
    return window.localStorage;
  } catch (error) {
    return null;
  }
}

function cacheElements() {
  els = {
    app: $('app'),
    scene: $('scene'),
    fallback: $('fallback-scene'),
    hero: $('hero'),
    heroTo: $('hero-to'),
    heroEn: $('hero-en'),
    heroTitle: $('hero-title'),
    heroLines: $('hero-lines'),
    heroSignature: $('hero-signature'),
    heroNote: $('hero-note'),
    toolbar: $('toolbar'),
    btnPause: $('btn-pause'),
    pauseLabel: $('pause-label'),
    btnReplay: $('btn-replay'),
    btnScatter: $('btn-scatter'),
    scatterLabel: $('scatter-label'),
    btnMemory: $('btn-memory'),
    btnFireworks: $('btn-fireworks'),
    qualitySelect: $('select-quality'),
    btnFull: $('btn-full'),
    fullscreenLabel: $('fullscreen-label'),
    btnBlessing: $('btn-blessing'),
    btnToolbarHide: $('btn-toolbar-hide'),
    toolbarShow: $('toolbar-show'),
    btnSound: $('btn-sound'),
    floatHearts: $('float-hearts'),
    writeCaret: $('write-caret'),
    heroSignatureHeart: $('hero').querySelector('.hero__signature-heart'),
    gate: $('gate'),
    gateCard: $('gate-card'),
    gateLetterClip: $('gate-letter-clip'),
    gateCanvas: $('gate-canvas'),
  btnEnvelope: $('btn-envelope'),
    envelopeTo: $('envelope-to'),
    gateTo: $('gate-to'),
    btnStart: $('btn-start'),
    memory: $('memory'),
    memoryTitle: $('memory-title'),
    memoryStage: $('memory-stage'),
    memoryRing: $('memory-ring'),
    memoryEmpty: $('memory-empty'),
    memoryEmptyText: $('memory-empty-text'),
    memoryEmptyAdd: $('memory-empty-add'),
    memoryCounter: $('memory-counter'),
    memoryPrev: $('memory-prev'),
    memoryNext: $('memory-next'),
    btnPhotoAdd: $('btn-photo-add'),
    btnPhotoClear: $('btn-photo-clear'),
    btnMemoryClose: $('btn-memory-close'),
    photoInput: $('photo-input'),
    lightbox: $('photo-lightbox'),
    lightboxImg: $('photo-lightbox-img'),
    lightboxCaption: $('photo-lightbox-caption'),
    lightboxClose: $('btn-photo-lightbox-close'),
    modal: $('blessing-modal'),
    btnBlessingClose: $('btn-blessing-close'),
    blessingForm: $('blessing-form'),
    inputTo: $('input-to'),
    inputSignature: $('input-signature'),
    inputEnTitle: $('input-en-title'),
    inputTitle: $('input-title'),
    inputLines: $('input-lines'),
    inputFirework: $('input-firework'),
    inputNote: $('input-note'),
    inputMemoryTitle: $('input-memory-title'),
    btnBlessingSave: $('btn-blessing-save'),
    btnBlessingReset: $('btn-blessing-reset'),
    btnBlessingCancel: $('btn-blessing-cancel'),
    finale: $('finale'),
    finaleCanvas: $('finale-canvas'),
    finaleCountdown: $('finale-countdown'),
    finaleCount: $('finale-count'),
    finaleCaption: $('finale-caption'),
    finaleCaptionEn: $('finale-caption-en'),
    finaleCaptionTo: $('finale-caption-to'),
    finaleSkip: $('finale-skip'),
    toast: $('toast'),
    fatal: $('fatal-error'),
    btnReload: $('btn-reload'),
  };
}

function showToast(message, duration = 2600) {
  if (!els.toast) return;
  window.clearTimeout(state.toastTimer);
  els.toast.textContent = message;
  els.toast.classList.add('is-visible');
  state.toastTimer = window.setTimeout(() => {
    els.toast.classList.remove('is-visible');
  }, duration);
}

function showFatalError() {
  if (els.fatal) els.fatal.hidden = false;
  if (els.gate) els.gate.hidden = true;
  document.body.classList.remove('is-gated', 'is-intro');
}

function updateLayoutClass() {
  const width = window.innerWidth;
  const height = Math.max(1, window.innerHeight);
  const aspect = width / height;
  const wide = width >= WIDE_MIN_WIDTH && aspect >= WIDE_MIN_ASPECT;
  const ultra = width >= ULTRA_MIN_WIDTH && aspect >= ULTRA_MIN_ASPECT;
  document.body.classList.toggle('layout-wide', wide);
  document.body.classList.toggle('layout-narrow', !wide);
  document.body.classList.toggle('layout-ultra', ultra);
}

function initFloatingHearts() {
  if (!els.floatHearts || els.floatHearts.childElementCount) return;
  const random = makeSeededRandom(0x1f3a55);
  const colors = ['#ffd5e0', '#ff9fbe', '#ff7fae', '#ffd7a3', '#ffe8cb', '#cf9dff'];
  const pick = (list) => list[Math.floor(random() * list.length)];
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < 42; i += 1) {
    const span = document.createElement('span');
    span.className = 'float-heart';
    span.textContent = random() < 0.42 ? '♥' : '♡';
    span.style.setProperty('--x', `${(random() * 100).toFixed(2)}%`);
    span.style.setProperty('--size', `${(12 + random() * 24).toFixed(1)}px`);
    span.style.setProperty('--dur', `${(15 + random() * 17).toFixed(1)}s`);
    span.style.setProperty('--delay', `${(-random() * 32).toFixed(1)}s`);
    span.style.setProperty('--drift', `${(random() * 100 - 50).toFixed(0)}px`);
    span.style.setProperty('--alpha', `${(0.36 + random() * 0.42).toFixed(2)}`);
    span.style.setProperty('--color', pick(colors));
    fragment.append(span);
  }

  const sparkGlyphs = ['✦', '✧', '✶', '⋆', '·'];
  for (let i = 0; i < 28; i += 1) {
    const span = document.createElement('span');
    span.className = 'float-spark';
    span.textContent = pick(sparkGlyphs);
    span.style.setProperty('--x', `${(random() * 100).toFixed(2)}%`);
    span.style.setProperty('--size', `${(8 + random() * 13).toFixed(1)}px`);
    span.style.setProperty('--dur', `${(12 + random() * 12).toFixed(1)}s`);
    span.style.setProperty('--delay', `${(-random() * 24).toFixed(1)}s`);
    span.style.setProperty('--drift', `${(random() * 70 - 35).toFixed(0)}px`);
    span.style.setProperty('--alpha', `${(0.32 + random() * 0.42).toFixed(2)}`);
    span.style.setProperty('--color', pick(colors));
    fragment.append(span);
  }

  els.floatHearts.append(fragment);
}

const SCRIPT_INK_STOPS = [
  [0, [255, 240, 216]],
  [0.38, [255, 216, 178]],
  [0.72, [255, 180, 202]],
  [1, [255, 141, 178]],
];

const TITLE_INK_STOPS = [
  [0, [255, 250, 241]],
  [0.26, [255, 227, 201]],
  [0.55, [255, 197, 212]],
  [0.78, [255, 150, 183]],
  [1, [239, 186, 122]],
];

function inkColorAt(stops, t) {
  const clamped = Math.max(0, Math.min(1, t));
  for (let i = 1; i < stops.length; i += 1) {
    const [startAt, start] = stops[i - 1];
    const [endAt, end] = stops[i];
    if (clamped <= endAt) {
      const k = endAt === startAt ? 0 : (clamped - startAt) / (endAt - startAt);
      const rgb = start.map((channel, index) => Math.round(channel + (end[index] - channel) * k));
      return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
    }
  }
  const last = stops[stops.length - 1][1];
  return `rgb(${last[0]}, ${last[1]}, ${last[2]})`;
}

function applyInkGradient(spans, stops) {
  const total = spans.length;
  spans.forEach((span, index) => {
    span.style.color = inkColorAt(stops, total <= 1 ? 0.5 : index / (total - 1));
  });
}

function buildWriteChars(element, text, groups, step, gapAfter, colorStops = null) {
  const spans = [];
  const fragment = document.createDocumentFragment();
  Array.from(String(text || '')).forEach((char) => {
    if (/\s/.test(char)) {
      fragment.append(document.createTextNode(' '));
      return;
    }
    const span = document.createElement('span');
    span.className = 'write-char';
    span.textContent = char;
    fragment.append(span);
    spans.push(span);
  });
  if (colorStops) applyInkGradient(spans, colorStops);
  element.replaceChildren(fragment);
  groups.push({ spans, step, gapAfter });
}

function buildHeroWriting() {
  const content = state.content || DEFAULT_CONTENT;
  const groups = [];

  buildWriteChars(els.heroTo, content.to, groups, 28, 120);
  buildWriteChars(els.heroEn, content.enTitle, groups, 34, 90, SCRIPT_INK_STOPS);
  buildWriteChars(els.heroTitle, content.title, groups, 135, 210, TITLE_INK_STOPS);

  els.heroLines.replaceChildren();
  content.lines.forEach((line, index) => {
    const p = document.createElement('p');
    p.className = 'hero__line';
    const mark = document.createElement('span');
    mark.className = 'hero__line-mark write-char';
    mark.textContent = '♥';
    mark.setAttribute('aria-hidden', 'true');
    p.append(mark);
    const spans = [mark];
    const fragment = document.createDocumentFragment();
    Array.from(line).forEach((char) => {
      if (/\s/.test(char)) {
        fragment.append(document.createTextNode(' '));
        return;
      }
      const span = document.createElement('span');
      span.className = 'write-char';
      span.textContent = char;
      fragment.append(span);
      spans.push(span);
    });
    p.append(fragment);
    els.heroLines.append(p);
    const isLastLine = index === content.lines.length - 1;
    groups.push({ spans, step: 17, gapAfter: isLastLine ? 200 : 140 });
  });
  els.heroLines.hidden = content.lines.length === 0;

  if (els.heroSignatureHeart) {
    els.heroSignatureHeart.classList.add('write-char');
    groups.push({ spans: [els.heroSignatureHeart], step: 0, gapAfter: 0 });
  }
  buildWriteChars(els.heroSignature, content.signature, groups, 56, 110);
  buildWriteChars(els.heroNote, content.note, groups, 22, 0);

  writingGroups = groups;
}

function hideWritingCaret() {
  if (els.writeCaret) els.writeCaret.classList.remove('is-visible');
}

function cancelHeroWriting() {
  writingRunId += 1;
  writingTimers.forEach((timer) => window.clearTimeout(timer));
  writingTimers = [];
  if (els.hero) els.hero.classList.remove('is-writing');
  hideWritingCaret();
}

function showWritingCaret(span) {
  if (!els.writeCaret || !span || !els.hero) return;
  const heroRect = els.hero.getBoundingClientRect();
  const rect = span.getBoundingClientRect();
  if (!rect.width && !rect.height) return;
  els.writeCaret.style.left = `${(rect.right - heroRect.left + 2).toFixed(1)}px`;
  els.writeCaret.style.top = `${(rect.top - heroRect.top + rect.height * 0.5).toFixed(1)}px`;
  els.writeCaret.style.height = `${Math.max(rect.height * 0.64, 13).toFixed(1)}px`;
  els.writeCaret.classList.add('is-visible');
}

function showHeroInstantly() {
  cancelHeroWriting();
  writingGroups.forEach((group) => {
    group.spans.forEach((span) => span.classList.add('is-written'));
  });
}

function startHeroWriting() {
  if (!els.hero || !writingGroups.length) return;
  cancelHeroWriting();
  writingGroups.forEach((group) => {
    group.spans.forEach((span) => span.classList.remove('is-written'));
  });
  if (prefersReducedMotion) {
    writingGroups.forEach((group) => {
      group.spans.forEach((span) => span.classList.add('is-written'));
    });
    return;
  }

  const runId = writingRunId;
  els.hero.classList.add('is-writing');
  let at = 340;
  writingGroups.forEach((group) => {
    group.spans.forEach((span, index) => {
      const when = at + index * group.step;
      const timer = window.setTimeout(() => {
        if (runId !== writingRunId) return;
        span.classList.add('is-written');
        showWritingCaret(span);
      }, when);
      writingTimers.push(timer);
    });
    at += group.spans.length * group.step + group.gapAfter;
  });
  const endTimer = window.setTimeout(() => {
    if (runId !== writingRunId) return;
    hideWritingCaret();
    els.hero.classList.remove('is-writing');
  }, at + 180);
  writingTimers.push(endTimer);
}

function applyContentUI(options = {}) {
  const content = state.content;
  cancelHeroWriting();
  buildHeroWriting();
  els.gateTo.textContent = content.to;
  if (els.envelopeTo) els.envelopeTo.textContent = content.to;
  if (state.envelope3d) state.envelope3d.setLabel(content.to);
  document.title = `${content.title} · 生日星河`;
  if (state.memory) state.memory.setTitle(content.memoryTitle);
  if (document.body.classList.contains('is-revealed')) {
    if (options.animate) startHeroWriting();
    else showHeroInstantly();
  }
}

function getFullscreenElement() {
  return document.fullscreenElement
    || document.webkitFullscreenElement
    || document.webkitCurrentFullScreenElement
    || document.msFullscreenElement
    || null;
}

function requestFullscreenSafe() {
  const element = document.documentElement;
  const fn = element.requestFullscreen
    || element.webkitRequestFullscreen
    || element.webkitRequestFullScreen
    || element.msRequestFullscreen;
  if (!fn) return Promise.resolve(false);
  try {
    const result = fn.call(element);
    if (result && typeof result.then === 'function') {
      return result.then(() => true).catch(() => false);
    }
    return Promise.resolve(true);
  } catch (error) {
    return Promise.resolve(false);
  }
}

function exitFullscreenSafe() {
  const fn = document.exitFullscreen
    || document.webkitExitFullscreen
    || document.webkitCancelFullScreen
    || document.msExitFullscreen;
  if (!fn) return Promise.resolve(false);
  try {
    const result = fn.call(document);
    if (result && typeof result.then === 'function') {
      return result.then(() => true).catch(() => false);
    }
    return Promise.resolve(true);
  } catch (error) {
    return Promise.resolve(false);
  }
}

function updateFullscreenUI() {
  const active = Boolean(getFullscreenElement());
  if (!els.btnFull) return;
  els.fullscreenLabel.textContent = active ? '退出全屏' : '全屏';
  els.btnFull.classList.toggle('is-active', active);
  els.btnFull.setAttribute('aria-pressed', active ? 'true' : 'false');
  els.btnFull.setAttribute('aria-label', active ? '退出全屏' : '进入全屏');
  els.btnFull.title = active ? '退出全屏 (F)' : '进入全屏 (F)';
}

function showFullscreenHintOnce() {
  if (state.fullscreenHintShown) return;
  state.fullscreenHintShown = true;
  const element = document.documentElement;
  const supported = Boolean(
    element.requestFullscreen
    || element.webkitRequestFullscreen
    || element.webkitRequestFullScreen
    || element.msRequestFullscreen,
  );
  if (!supported) {
    showToast('当前浏览器不支持网页全屏，横屏并点「收起」也可以沉浸观看', 4200);
  } else {
    showToast('浏览器没有自动进入全屏，可点右上角「全屏」', 3600);
  }
}

async function toggleFullscreen() {
  if (getFullscreenElement()) {
    const ok = await exitFullscreenSafe();
    if (!ok) showToast('退出全屏失败，请再试一次', 2200);
    return;
  }
  const ok = await requestFullscreenSafe();
  if (!ok) {
    showToast('当前浏览器没有允许全屏，可以横屏并点「收起」沉浸观看', 3200);
  }
}

function onFullscreenChange() {
  updateFullscreenUI();
  window.requestAnimationFrame(() => {
    updateLayoutClass();
    if (state.scene) state.scene.resize();
  });
}

function updatePauseUI() {
  const paused = Boolean(state.autoPaused);
  els.btnPause.classList.toggle('is-paused', paused);
  els.pauseLabel.textContent = paused ? '旋转' : '暂停';
  els.btnPause.setAttribute('aria-label', paused ? '继续自动摆动' : '暂停自动摆动');
  els.btnPause.setAttribute('aria-pressed', paused ? 'true' : 'false');
  els.btnPause.title = paused ? '继续自动摆动 (Space)' : '暂停自动摆动 (Space)';
}

function togglePause() {
  if (!state.scene) return;
  state.autoPaused = state.scene.togglePaused();
  updatePauseUI();
  if (state.sound) state.sound.playClick();
}

function updateScatterUI() {
  els.scatterLabel.textContent = state.scatterMode ? '聚成爱心' : '散成星河';
  els.btnScatter.setAttribute('aria-pressed', state.scatterMode ? 'true' : 'false');
  els.btnScatter.classList.toggle('is-active', state.scatterMode);
}

function toggleScatter() {
  if (!state.started || state.finaleActive || state.memoryOpen) return;
  if (!document.body.classList.contains('is-revealed')) return;
  state.scatterMode = !state.scatterMode;
  if (state.scene) state.scene.setScatter(state.scatterMode);
  updateScatterUI();
  if (state.sound) state.sound.playSwoosh(state.scatterMode);
}

function updateSoundUI() {
  if (!els.btnSound) return;
  const sound = state.sound;
  const available = Boolean(sound) && sound.available !== false;
  const on = available && Boolean(sound.enabled);
  els.btnSound.disabled = !available;
  els.btnSound.classList.toggle('is-muted', !on);
  els.btnSound.setAttribute('aria-pressed', on ? 'true' : 'false');
  els.btnSound.setAttribute('aria-label', on ? '暂停音乐' : '播放音乐');
  els.btnSound.title = available ? (on ? '暂停音乐 (M)' : '播放音乐 (M)') : '当前浏览器不支持网页音频';
}

function toggleSound() {
  const sound = state.sound;
  if (!sound) return;
  if (sound.available === false) {
    showToast('当前浏览器不支持网页音频', 2400);
    return;
  }
  // On the envelope cover the music control only records the preference; the
  // birthday soundtrack still begins when the visitor opens the experience.
  if (!sound.started && document.body.classList.contains('is-gated')) {
    sound.setEnabled(!sound.enabled);
    updateSoundUI();
    showToast(sound.enabled ? '音乐会在「轻触开启」后播放' : '音乐已静音', 2200);
    return;
  }
  if (!sound.started) {
    sound.start().then((ok) => {
      if (ok) {
        sound.setEnabled(true);
      }
      updateSoundUI();
    });
    return;
  }
  if (sound.ctx && sound.ctx.state === 'suspended') sound.markUserGesture();
  sound.toggle();
  updateSoundUI();
  sound.playClick();
}

function requestWakeLock() {
  if (!state.started || document.hidden) return;
  if (wakeLock) return;
  try {
    if (!('wakeLock' in navigator) || typeof navigator.wakeLock.request !== 'function') return;
    navigator.wakeLock.request('screen').then((lock) => {
      wakeLock = lock;
      lock.addEventListener('release', () => { wakeLock = null; });
    }).catch(() => {});
  } catch (error) {
    // Wake Lock is a nice-to-have; never let it disturb the birthday page.
  }
}

function finishEnvelopeOpening() {
  if (!els.gate || !els.gate.classList.contains('is-open')) return;
  els.gate.classList.add('is-settled');
  els.gate.setAttribute('aria-labelledby', 'gate-title');
  els.gate.classList.remove('is-handoff');
  if (els.gateCard) {
    els.gateCard.removeAttribute('inert');
    if ('inert' in els.gateCard) els.gateCard.inert = false;
    els.gateCard.removeAttribute('aria-hidden');
  }
  if (els.btnEnvelope) {
    els.btnEnvelope.hidden = true;
    if ('inert' in els.btnEnvelope) els.btnEnvelope.inert = true;
    els.btnEnvelope.setAttribute('aria-hidden', 'true');
  }
  disposeEnvelope3D();
  if (els.btnStart) {
    try {
      els.btnStart.focus({ preventScroll: true });
    } catch (error) {
      els.btnStart.focus();
    }
  }
}

function disposeEnvelope3D() {
  window.clearTimeout(state.handoffTimer);
  state.handoffTimer = 0;
  if (state.envelopeFitObserver) {
    try { state.envelopeFitObserver.disconnect(); } catch (error) { /* noop */ }
    state.envelopeFitObserver = null;
  }
  if (state.envelope3d) {
    try { state.envelope3d.dispose(); } catch (error) { /* noop */ }
    state.envelope3d = null;
  }
  if (els.gateCanvas) els.gateCanvas.hidden = true;
}

function updateEnvelopeMouth() {
  if (!state.envelope3d || !els.gateLetterClip) return;
  const height = els.gateLetterClip.getBoundingClientRect().height;
  if (!height) return;
  const envHeight = (state.envelope3d.envelopePx || 0) / 1.46;
  const mouth = Math.max(0, Math.min(height, (height - envHeight) / 2));
  els.gateLetterClip.style.setProperty('--mouth-y', `${mouth.toFixed(1)}px`);
}

function openEnvelope() {
  if (!els.gate || state.started || state.envelopeOpen) return;
  state.envelopeOpen = true;
  updateEnvelopeMouth();
  els.gate.classList.add('is-open');
  if (els.btnEnvelope) {
    els.btnEnvelope.setAttribute('aria-expanded', 'true');
    if ('inert' in els.btnEnvelope) els.btnEnvelope.inert = true;
  }
  window.clearTimeout(state.envelopeTimer);
  window.clearTimeout(state.handoffTimer);
  if (prefersReducedMotion) {
    state.envelopeTimer = window.setTimeout(finishEnvelopeOpening, 40);
  } else if (state.envelope3d) {
    state.envelope3d.open();
    state.handoffTimer = window.setTimeout(() => {
      if (els.gate && state.envelopeOpen) els.gate.classList.add('is-handoff');
    }, 1150);
    state.envelopeTimer = window.setTimeout(finishEnvelopeOpening, 1820);
  } else {
    state.envelopeTimer = window.setTimeout(finishEnvelopeOpening, 1320);
  }
}

function initEnvelope3D() {
  if (prefersReducedMotion || !hasWebGL2() || !els.gate || !els.gateCanvas) return;
  let scene = null;
  try {
    scene = new GateEnvelope3D(els.gateCanvas, { label: state.content ? state.content.to : '' });
  } catch (error) {
    els.gateCanvas.hidden = true;
    els.gate.classList.remove('has-envelope3d');
    state.envelope3d = null;
    return;
  }
  state.envelope3d = scene;
  els.gateCanvas.hidden = false;
  els.gate.classList.add('has-envelope3d');
  scene.resize();
  scene.start();
  updateEnvelopeMouth();
  window.addEventListener('resize', () => {
    window.requestAnimationFrame(updateEnvelopeMouth);
  }, { passive: true });
  if ('ResizeObserver' in window && els.gateLetterClip) {
    const fitObserver = new ResizeObserver(() => updateEnvelopeMouth());
    fitObserver.observe(els.gateLetterClip);
    state.envelopeFitObserver = fitObserver;
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (state.envelope3d === scene) scene.setLabel(state.content ? state.content.to : '', true);
      updateEnvelopeMouth();
    }).catch(() => {});
  }
}

function enterExperience() {
  if (state.started) return;
  state.started = true;
  window.clearTimeout(state.envelopeTimer);
  window.clearTimeout(state.handoffTimer);
  disposeEnvelope3D();
  if (state.scene) state.scene.setSuspended(false);

  // Both calls must stay inside the click gesture: one asks for fullscreen,
  // the other unlocks Web Audio for the birthday music box.
  const fullscreenPromise = requestFullscreenSafe();
  const sound = state.sound;
  const soundPromise = sound ? sound.start() : Promise.resolve(false);

  document.body.classList.remove('is-gated');
  if (els.app) {
    els.app.removeAttribute('aria-hidden');
    if ('inert' in els.app) els.app.inert = false;
  }
  els.gate.classList.add('is-leaving');
  els.gate.setAttribute('aria-hidden', 'true');
  if (state.scene) state.scene.startIntro();
  requestWakeLock();

  window.clearTimeout(state.gateTimer);
  state.gateTimer = window.setTimeout(() => {
    els.gate.hidden = true;
    els.gate.classList.remove('is-leaving');
    if ('inert' in els.gate) els.gate.inert = true;
  }, 980);

  fullscreenPromise.then((ok) => {
    if (!ok) showFullscreenHintOnce();
  });
  soundPromise.then((ok) => {
    if (!ok) showToast('当前浏览器无法播放声音，但星河已经为你点亮', 3200);
    updateSoundUI();
  });
}

function replayIntro() {
  if (!state.started || state.finaleActive || state.memoryOpen) return;
  if (document.body.classList.contains('is-intro')) return;
  if (!state.scene) return;
  state.scatterMode = false;
  updateScatterUI();
  if (state.sound) state.sound.playSwoosh(false);
  state.scene.replayIntro();
}

function setToolbarHidden(hidden) {
  document.body.classList.toggle('toolbar-hidden', Boolean(hidden));
  window.requestAnimationFrame(() => {
    const target = hidden ? els.toolbarShow : els.btnPause;
    if (!target) return;
    try { target.focus({ preventScroll: true }); } catch (error) { target.focus(); }
  });
}

function openMemory() {
  if (!state.started || state.finaleActive || state.modalOpen) return;
  if (!state.memory) return;
  if (!document.body.classList.contains('is-revealed')) return;
  if (state.memory.isOpen()) return;
  state.memory.openView();
}

function handleMemoryOpenChange(open) {
  state.memoryOpen = open;
  document.body.classList.toggle('memory-open', open);
  if (open) {
    if (state.scene) state.scene.setScatter(true);
    if (state.sound) state.sound.playSwoosh(true);
  } else {
    if (state.scene) state.scene.setScatter(state.scatterMode);
    if (state.started && !state.finaleActive) {
      window.setTimeout(() => {
        if (!state.memoryOpen && els.btnMemory) {
          try { els.btnMemory.focus({ preventScroll: true }); } catch (error) { els.btnMemory.focus(); }
        }
      }, 420);
    }
  }
}

function startFinale() {
  if (!state.started || !state.finale || state.finaleActive || state.memoryOpen || state.modalOpen) return;
  if (!document.body.classList.contains('is-revealed')) return;
  state.finale.start();
}

function openBlessingModal() {
  if (state.finaleActive || state.memoryOpen || state.modalOpen) return;
  state.lastFocus = document.activeElement;
  const values = contentToEditorValues(state.content);
  els.inputTo.value = values.to;
  els.inputSignature.value = values.signature;
  els.inputEnTitle.value = values.enTitle;
  els.inputTitle.value = values.title;
  els.inputLines.value = values.linesText;
  els.inputFirework.value = values.fireworkText;
  els.inputNote.value = values.note;
  els.inputMemoryTitle.value = values.memoryTitle;
  state.modalOpen = true;
  els.modal.hidden = false;
  els.modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
  window.requestAnimationFrame(() => {
    if (state.modalOpen) {
      els.modal.classList.add('is-open');
      window.setTimeout(() => {
        try { els.inputTo.focus({ preventScroll: true }); } catch (error) { els.inputTo.focus(); }
      }, 60);
    }
  });
}

function closeBlessingModal(restoreFocus = true) {
  if (!state.modalOpen) return;
  state.modalOpen = false;
  els.modal.classList.remove('is-open');
  els.modal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');
  window.setTimeout(() => {
    if (!state.modalOpen) els.modal.hidden = true;
  }, 300);
  if (restoreFocus && state.lastFocus && typeof state.lastFocus.focus === 'function') {
    try { state.lastFocus.focus({ preventScroll: true }); } catch (error) { state.lastFocus.focus(); }
  } else if (restoreFocus && els.btnBlessing) {
    try { els.btnBlessing.focus({ preventScroll: true }); } catch (error) { els.btnBlessing.focus(); }
  }
}

function saveBlessing(event) {
  if (event) event.preventDefault();
  const next = normalizeContent({
    to: els.inputTo.value,
    signature: els.inputSignature.value,
    enTitle: els.inputEnTitle.value,
    title: els.inputTitle.value,
    lines: splitBlessingLines(els.inputLines.value),
    fireworkText: els.inputFirework.value,
    note: els.inputNote.value,
    memoryTitle: els.inputMemoryTitle.value,
  });
  state.content = next;
  const stored = writeStoredContent(safeStorage(), next);
  closeBlessingModal();
  applyContentUI({ animate: true });
  if (state.sound) state.sound.playChime();
  showToast(stored ? '已保存，这是只属于你们的生日星河' : '已应用（浏览器禁止本地存储，刷新后会恢复默认）', 3000);
}

function resetBlessingForm() {
  const values = contentToEditorValues(DEFAULT_CONTENT);
  els.inputTo.value = values.to;
  els.inputSignature.value = values.signature;
  els.inputEnTitle.value = values.enTitle;
  els.inputTitle.value = values.title;
  els.inputLines.value = values.linesText;
  els.inputFirework.value = values.fireworkText;
  els.inputNote.value = values.note;
  els.inputMemoryTitle.value = values.memoryTitle;
  showToast('已填入默认内容，点击「保存并预览」后生效', 2200);
}

function handleModalKeydown(event) {
  if (!state.modalOpen || event.key !== 'Tab') return;
  const focusable = Array.from(els.modal.querySelectorAll(
    'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )).filter((node) => node.offsetParent !== null);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function bindUI() {
  if (els.btnEnvelope) els.btnEnvelope.addEventListener('click', openEnvelope);
  els.btnStart.addEventListener('click', enterExperience);
  els.btnPause.addEventListener('click', togglePause);
  els.btnReplay.addEventListener('click', replayIntro);
  els.btnScatter.addEventListener('click', toggleScatter);
  els.btnMemory.addEventListener('click', openMemory);
  els.btnFireworks.addEventListener('click', startFinale);
  els.btnFull.addEventListener('click', () => {
    toggleFullscreen();
    if (state.sound) state.sound.playClick();
  });
  els.btnBlessing.addEventListener('click', openBlessingModal);
  els.btnSound.addEventListener('click', toggleSound);
  els.btnToolbarHide.addEventListener('click', () => {
    setToolbarHidden(true);
    if (state.sound) state.sound.playClick();
  });
  els.toolbarShow.addEventListener('click', () => {
    setToolbarHidden(false);
    if (state.sound) state.sound.playClick();
  });

  els.qualitySelect.addEventListener('change', () => {
    const value = els.qualitySelect.value;
    if (!QUALITY_PRESETS[value]) return;
    state.quality = value;
    if (state.scene) state.scene.setQuality(value);
    const storage = safeStorage();
    if (storage) {
      try { storage.setItem(STORAGE_KEYS.quality, value); } catch (error) { /* noop */ }
    }
    if (state.sound) state.sound.playClick();
    showToast(`画质已切换为「${QUALITY_PRESETS[value].label}」`, 1700);
  });

  els.modal.addEventListener('click', (event) => {
    if (event.target === els.modal) closeBlessingModal();
  });
  els.btnBlessingClose.addEventListener('click', () => closeBlessingModal());
  els.btnBlessingCancel.addEventListener('click', () => closeBlessingModal());
  els.btnBlessingReset.addEventListener('click', resetBlessingForm);
  els.blessingForm.addEventListener('submit', saveBlessing);
  els.modal.addEventListener('keydown', handleModalKeydown);

  els.finaleSkip.addEventListener('click', () => {
    if (state.finale) state.finale.skip();
  });
  els.btnReload.addEventListener('click', () => window.location.reload());

  let resizeRaf = 0;
  const onResize = () => {
    if (resizeRaf) return;
    resizeRaf = window.requestAnimationFrame(() => {
      resizeRaf = 0;
      updateLayoutClass();
    });
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);

  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);
  document.addEventListener('msfullscreenchange', onFullscreenChange);
}

function bindKeyboard() {
  window.addEventListener('keydown', (event) => {
    const target = event.target;
    const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
    const editing = tag === 'input' || tag === 'textarea' || tag === 'select' || (target && target.isContentEditable);
    const interactive = Boolean(
      target && typeof target.closest === 'function'
      && target.closest('button, a, input, textarea, select, [contenteditable="true"]'),
    );
    const isActivationKey = event.code === 'Space' || event.key === ' ' || event.key === 'Enter';

    if (state.modalOpen) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeBlessingModal();
      }
      return;
    }

    if (state.finaleActive) {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (state.finale) state.finale.skip();
      }
      return;
    }

    if (state.memory && state.memory.isOpen()) {
      if (state.memory.handleKey(event)) event.preventDefault();
      return;
    }

    if (editing) {
      if (event.key === 'Escape' && state.modalOpen) {
        event.preventDefault();
        closeBlessingModal();
      }
      return;
    }

    if (interactive && isActivationKey) return;

    if (!state.started) {
      if (event.key === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        enterExperience();
      }
      return;
    }

    const key = event.key.toLowerCase();
    if (event.code === 'Space') {
      event.preventDefault();
      togglePause();
    } else if (key === 'r') {
      event.preventDefault();
      if (state.finaleActive || state.memoryOpen) return;
      if (state.scene) state.scene.resetView();
      if (state.sound) state.sound.playClick();
      showToast('视角已回到最初的位置', 1400);
    } else if (key === 'x') {
      event.preventDefault();
      toggleScatter();
    } else if (key === 'g') {
      event.preventDefault();
      openMemory();
    } else if (key === 'b') {
      event.preventDefault();
      startFinale();
    } else if (key === 'f') {
      event.preventDefault();
      toggleFullscreen();
    } else if (key === 'm') {
      event.preventDefault();
      toggleSound();
    } else if (key === 'h') {
      event.preventDefault();
      if (document.body.classList.contains('memory-open') || document.body.classList.contains('finale-active')) return;
      setToolbarHidden(!document.body.classList.contains('toolbar-hidden'));
    } else if (event.key === 'Escape') {
      if (document.body.classList.contains('toolbar-hidden')) {
        setToolbarHidden(false);
      }
    }
  });
}

function hasWebGL2() {
  if (query.get('fallback') === '1') return false;
  try {
    const test = document.createElement('canvas');
    const gl = test.getContext('webgl2');
    if (!gl) return false;
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return true;
  } catch (error) {
    return false;
  }
}

function buildSceneCallbacks() {
  return {
    quality: state.quality,
    reducedMotion: prefersReducedMotion,
    onFirstFrame: () => {
      document.body.classList.add('scene-ready');
    },
    onIntroStart: () => {
      cancelHeroWriting();
      document.body.classList.remove('is-revealed');
      document.body.classList.add('is-intro');
      state.scatterMode = false;
      updateScatterUI();
    },
    onIntroReveal: () => {
      document.body.classList.remove('is-intro');
      document.body.classList.add('is-revealed');
      startHeroWriting();
      if (state.started && state.sound) state.sound.playChime();
    },
    onIntroComplete: () => {
      document.body.classList.remove('is-intro');
    },
    onSpark: () => {
      if (state.sound) state.sound.playSpark();
    },
    onCanvasTap: () => {},
    onError: (reason) => {
      if (reason === 'context-lost') {
        switchToFlatScene();
      }
    },
    onFps: () => {},
  };
}

function createSceneInstance() {
  const use3D = hasWebGL2();
  if (use3D) {
    try {
      els.scene.hidden = false;
      els.fallback.hidden = true;
      return new BirthdayScene3D(els.scene, sceneOptions);
    } catch (error) {
      console.warn('[birthday] 3D scene failed, falling back to Canvas 2D', error);
    }
  }
  els.scene.hidden = true;
  els.fallback.hidden = false;
  return new BirthdayScene2D(els.fallback, sceneOptions);
}

function initScene() {
  sceneOptions = buildSceneCallbacks();
  try {
    state.scene = createSceneInstance();
  } catch (error) {
    console.error('[birthday] scene init failed', error);
    state.scene = null;
    showFatalError();
    return;
  }
  state.autoPaused = Boolean(state.scene.paused);
  // The particle scene is hidden behind the envelope until the visitor opens it.
  if (state.scene && !state.started) state.scene.setSuspended(true);
  updatePauseUI();
}

function switchToFlatScene() {
  if (!state.scene || state.scene.kind === 'canvas2d') {
    showFatalError();
    return;
  }
  const wasStarted = state.started;
  const wasRevealed = document.body.classList.contains('is-revealed');
  try { state.scene.dispose(); } catch (error) { /* noop */ }
  state.scene = null;
  els.scene.hidden = true;
  els.fallback.hidden = false;
  try {
    state.scene = new BirthdayScene2D(els.fallback, sceneOptions);
  } catch (error) {
    console.error('[birthday] fallback scene failed', error);
    showFatalError();
    return;
  }
  state.scene.introProgress = 1;
  state.scene.introDone = true;
  state.scene.introActive = false;
  state.scene.introRevealed = true;
  state.scene.setPaused(state.autoPaused);
  state.scene.setScatter(wasStarted ? state.scatterMode : false);
  state.autoPaused = Boolean(state.scene.paused);
  updatePauseUI();
  updateScatterUI();
  if (wasStarted) {
    document.body.classList.remove('is-intro');
    if (wasRevealed || wasStarted) document.body.classList.add('is-revealed');
    showHeroInstantly();
  }
  showToast('3D 星河暂时走丢了，已切换到轻量画面', 3400);
}

function initSound() {
  state.sound = new SoundEngine();
  updateSoundUI();
}

function initMemory() {
  state.memory = new MemoryView({
    root: els.memory,
    titleEl: els.memoryTitle,
    stageEl: els.memoryStage,
    ringEl: els.memoryRing,
    emptyEl: els.memoryEmpty,
    emptyTextEl: els.memoryEmptyText,
    emptyAddBtn: els.memoryEmptyAdd,
    counterEl: els.memoryCounter,
    prevBtn: els.memoryPrev,
    nextBtn: els.memoryNext,
    addBtn: els.btnPhotoAdd,
    clearBtn: els.btnPhotoClear,
    closeBtn: els.btnMemoryClose,
    fileInput: els.photoInput,
    lightbox: els.lightbox,
    lightboxImg: els.lightboxImg,
    lightboxCaption: els.lightboxCaption,
    lightboxCloseBtn: els.lightboxClose,
    memoryTitle: state.content.memoryTitle,
    toast: showToast,
    sound: state.sound,
    reducedMotion: prefersReducedMotion,
    onOpenChange: handleMemoryOpenChange,
  });
}

function initFinale() {
  state.finale = new BirthdayFinale({
    root: els.finale,
    canvas: els.finaleCanvas,
    countdownEl: els.finaleCountdown,
    countEl: els.finaleCount,
    captionEl: els.finaleCaption,
    captionEnEl: els.finaleCaptionEn,
    captionToEl: els.finaleCaptionTo,
    skipBtn: els.finaleSkip,
    sound: state.sound,
    reducedMotion: prefersReducedMotion,
    getContent: () => state.content,
    onStart: () => {
      state.finaleActive = true;
      document.body.classList.add('finale-active');
      if (state.scene) state.scene.setSuspended(true);
    },
    onEnd: () => {
      state.finaleActive = false;
      document.body.classList.remove('finale-active');
      if (state.scene) state.scene.setSuspended(false);
    },
  });
}

function initContent() {
  state.content = readStoredContent(safeStorage());
}

function initQuality() {
  const fromQuery = query.get('quality');
  let quality = DEFAULT_QUALITY;
  if (fromQuery && QUALITY_PRESETS[fromQuery]) {
    quality = fromQuery;
  } else {
    const storage = safeStorage();
    let stored = null;
    if (storage) {
      try { stored = storage.getItem(STORAGE_KEYS.quality); } catch (error) { stored = null; }
    }
    if (stored && QUALITY_PRESETS[stored]) quality = stored;
  }
  state.quality = quality;
  els.qualitySelect.value = quality;
}

function boot() {
  cacheElements();
  if (!els.app || !els.scene || !els.gate) {
    document.body.innerHTML = '<p style="padding:24px;color:#fff">页面加载失败，请刷新重试。</p>';
    return;
  }
  initFloatingHearts();
  initContent();
  initQuality();
  updateLayoutClass();
  applyContentUI();

  // Hide the app from assistive tech and pointer input while the cover is up.
  if ('inert' in els.app) els.app.inert = true;
  els.app.setAttribute('aria-hidden', 'true');
  if ('inert' in els.gate) els.gate.inert = false;
  if (els.gateCard) {
    if ('inert' in els.gateCard) els.gateCard.inert = true;
    els.gateCard.setAttribute('aria-hidden', 'true');
  }
  initEnvelope3D();
  els.gate.classList.remove('gate--envelope-pending');

  initSound();
  initScene();
  initMemory();
  initFinale();
  applyContentUI();
  bindUI();
  bindKeyboard();

  updatePauseUI();
  updateScatterUI();
  updateSoundUI();
  updateFullscreenUI();

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      requestWakeLock();
      if (state.sound) state.sound.markUserGesture();
    }
  });

  // Debug aid: ?fallback=1&debug=1 prints FPS/quality into the console.
  if (query.get('debug') === '1') {
    window.__birthdayDebug = state;
    sceneOptions.onFps = (info) => console.debug('[birthday] fps', info);
    if (state.scene && state.scene.kind === 'webgl') {
      state.scene.onFps = (info) => console.debug('[birthday] fps', info);
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
