import { MAX_LOCAL_PHOTOS, PRESET_PHOTOS } from './config.js';
import { PhotoStore, processPhotoFile } from './photos.js';

function pad2(value) {
  return String(value).padStart(2, '0');
}

function resolvePresetSrc(src) {
  if (!src) return '';
  if (/^(data:|blob:|https?:)/i.test(src)) return src;
  // Treat a leading slash as "relative to this site" rather than origin root,
  // so '/photos/1.jpg' still works when deployed under /<repo>/ on Pages.
  const relative = String(src).replace(/^\/+/, '');
  try {
    return new URL(relative, document.baseURI).href;
  } catch (error) {
    return src;
  }
}

/**
 * DOM-only "our memories" view: a swipeable polaroid cover-flow carousel,
 * an empty state, local upload/clear controls and a full-screen lightbox.
 */
export class MemoryView {
  constructor(options) {
    const opts = options || {};
    this.root = opts.root;
    this.titleEl = opts.titleEl;
    this.stageEl = opts.stageEl;
    this.ringEl = opts.ringEl;
    this.emptyEl = opts.emptyEl;
    this.emptyTextEl = opts.emptyTextEl;
    this.emptyAddBtn = opts.emptyAddBtn;
    this.counterEl = opts.counterEl;
    this.prevBtn = opts.prevBtn;
    this.nextBtn = opts.nextBtn;
    this.addBtn = opts.addBtn;
    this.clearBtn = opts.clearBtn;
    this.closeBtn = opts.closeBtn;
    this.fileInput = opts.fileInput;
    this.lightbox = opts.lightbox;
    this.lightboxImg = opts.lightboxImg;
    this.lightboxCaption = opts.lightboxCaption;
    this.lightboxCloseBtn = opts.lightboxCloseBtn;
    this.memoryTitle = opts.memoryTitle || '我们的时光';
    this.toast = typeof opts.toast === 'function' ? opts.toast : () => {};
    this.sound = opts.sound || null;
    this.onOpenChange = typeof opts.onOpenChange === 'function' ? opts.onOpenChange : () => {};
    this.reducedMotion = Boolean(opts.reducedMotion);
    this.store = new PhotoStore();
    this.presets = (Array.isArray(PRESET_PHOTOS) ? PRESET_PHOTOS : [])
      .map((entry, index) => {
        const src = typeof entry === 'string' ? entry : entry && entry.src;
        const alt = entry && typeof entry === 'object' && entry.alt
          ? entry.alt
          : `我们的回忆 ${index + 1}`;
        return { id: `preset-${index}`, src: resolvePresetSrc(src), alt, source: 'preset' };
      })
      .filter((item) => Boolean(item.src));

    this.local = [];
    this.items = [];
    this.cards = [];
    this.active = -1;
    this.open = false;
    this.loaded = false;
    this.busy = false;
    this.lightboxOpen = false;
    this.clearArmed = false;
    this.suppressClick = false;
    this._drag = null;
    this._hideTimer = 0;
    this._autoTimer = 0;
    this._layoutRaf = 0;
    this._clearArmTimer = 0;
    this._lightboxHideTimer = 0;

    this._bind();
    this.setTitle(this.memoryTitle);
    this._loadInitial();
  }

  async _loadInitial() {
    let loaded = [];
    try {
      loaded = await this.store.load();
    } catch (error) {
      loaded = [];
    }
    this.local = Array.isArray(loaded) ? loaded : [];
    this.loaded = true;
    this._rebuild();
  }

  setTitle(title) {
    this.memoryTitle = title || '我们的时光';
    if (this.titleEl) this.titleEl.textContent = this.memoryTitle;
    if (this.lightboxOpen) this._updateLightboxCaption();
  }

  isOpen() {
    return this.open;
  }

  isLightboxOpen() {
    return this.lightboxOpen;
  }

  openView() {
    if (this.open) return;
    this.open = true;
    window.clearTimeout(this._hideTimer);
    this.root.hidden = false;
    this.root.setAttribute('aria-hidden', 'false');
    this._rebuild();
    window.requestAnimationFrame(() => {
      if (!this.open) return;
      this.root.classList.add('is-open');
      this._scheduleLayout();
      this._resetAuto();
      if (this.closeBtn) {
        try { this.closeBtn.focus({ preventScroll: true }); } catch (error) { this.closeBtn.focus(); }
      }
    });
    this.onOpenChange(true);
  }

  closeView() {
    if (!this.open) return;
    this.closeLightbox(true);
    this.open = false;
    this.root.classList.remove('is-open');
    this.root.setAttribute('aria-hidden', 'true');
    this._clearAuto();
    this._resetClearArmed();
    this.onOpenChange(false);
    window.clearTimeout(this._hideTimer);
    this._hideTimer = window.setTimeout(() => {
      if (!this.open) this.root.hidden = true;
    }, 360);
  }

  _items() {
    return [
      ...this.presets,
      ...this.local.map((record, index) => ({
        id: record.id,
        src: record.dataUrl,
        alt: `我们的回忆 · 本机照片 ${index + 1}`,
        source: 'local',
      })),
    ];
  }

  _rebuild() {
    this.items = this._items();
    if (!this.items.length) {
      this.active = -1;
    } else if (this.active < 0 || this.active >= this.items.length) {
      this.active = 0;
    }
    this._renderCards();
    this._updateMeta();
    this._updateEmpty();
    this._updateActionButtons();
    this._scheduleLayout();
    this._resetAuto();
  }

  _renderCards() {
    this.ringEl.replaceChildren();
    this.cards = [];
    const fragment = document.createDocumentFragment();
    this.items.forEach((item, index) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'photo-card';
      card.dataset.index = String(index);
      card.setAttribute('aria-label', `查看第 ${index + 1} 张照片`);

      const photoWrap = document.createElement('span');
      photoWrap.className = 'photo-card__photo';
      const img = document.createElement('img');
      img.src = item.src;
      img.alt = item.alt;
      img.draggable = false;
      img.decoding = 'async';
      img.loading = index < 3 ? 'eager' : 'lazy';
      photoWrap.append(img);

      const tape = document.createElement('span');
      tape.className = 'photo-card__tape';
      tape.setAttribute('aria-hidden', 'true');

      const caption = document.createElement('span');
      caption.className = 'photo-card__caption';
      const script = document.createElement('span');
      script.className = 'photo-card__script';
      script.textContent = 'us, always';
      const mark = document.createElement('span');
      mark.className = 'photo-card__mark';
      mark.textContent = '♡';
      caption.append(script, mark);

      card.append(tape, photoWrap, caption);
      card.addEventListener('dragstart', (event) => event.preventDefault());
      fragment.append(card);
      this.cards.push(card);
    });
    this.ringEl.append(fragment);
  }

  _updateEmpty() {
    const hasItems = this.items.length > 0;
    this.emptyEl.hidden = hasItems;
    this.ringEl.hidden = !hasItems;
    if (!this.loaded) {
      this.emptyTextEl.textContent = '正在整理相册…';
      this.emptyAddBtn.hidden = true;
      return;
    }
    this.emptyTextEl.textContent = '把我们的故事放进来';
    this.emptyAddBtn.hidden = false;
  }

  _updateMeta() {
    const total = this.items.length;
    this.counterEl.hidden = total < 2;
    this.counterEl.textContent = total ? `${pad2(this.active + 1)} / ${pad2(total)}` : '';
    this.prevBtn.hidden = total < 2;
    this.nextBtn.hidden = total < 2;
    if (this.lightboxOpen) this._updateLightboxCaption();
  }

  _updateActionButtons() {
    const remaining = MAX_LOCAL_PHOTOS - this.local.length;
    const blocked = this.busy || !this.loaded;
    this.addBtn.disabled = blocked || remaining <= 0;
    this.emptyAddBtn.disabled = blocked || remaining <= 0;
    this.fileInput.disabled = blocked;
    this.addBtn.textContent = this.busy ? '正在整理…' : '＋ 添加照片';
    this.clearBtn.disabled = this.busy || !this.loaded || this.local.length === 0;
    this.clearBtn.textContent = this.clearArmed ? '再点一次确认' : '清空本机照片';
    this.clearBtn.classList.toggle('is-danger', this.clearArmed);
    this.addBtn.title = remaining <= 0
      ? `本机最多保存 ${MAX_LOCAL_PHOTOS} 张照片`
      : '从设备中选择照片（只保存在当前浏览器）';
  }

  _scheduleLayout() {
    if (this._layoutRaf) return;
    this._layoutRaf = window.requestAnimationFrame(() => {
      this._layoutRaf = 0;
      this._renderPositions();
    });
  }

  _renderPositions() {
    const count = this.cards.length;
    if (!count) return;
    const cardWidth = this.cards[0].offsetWidth || 280;
    const stageWidth = this.stageEl.clientWidth || window.innerWidth;
    const step = Math.max(56, Math.min(cardWidth * 0.62, stageWidth * 0.24));
    const depth = Math.min(220, cardWidth * 0.55);

    this.cards.forEach((card, index) => {
      let diff = index - this.active;
      if (count > 2) {
        if (diff > count / 2) diff -= count;
        if (diff < -count / 2) diff += count;
      }
      const distance = Math.abs(diff);
      const hidden = distance > 2 || (count === 2 && distance > 1);
      const x = diff * step;
      const z = hidden ? -depth * 2.2 : -distance * depth;
      const rotate = -diff * 22;
      const scale = Math.max(0.68, 1 - distance * 0.11);
      const opacity = hidden ? 0 : distance === 0 ? 1 : distance === 1 ? 0.78 : 0.4;
      card.style.transform = `translate(-50%, -50%) translateX(${x.toFixed(1)}px) translateZ(${z.toFixed(1)}px) rotateY(${rotate.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
      card.style.opacity = String(opacity);
      card.style.zIndex = String(60 - Math.round(distance * 10));
      card.style.pointerEvents = hidden ? 'none' : 'auto';
      card.setAttribute('aria-hidden', hidden ? 'true' : 'false');
      card.tabIndex = hidden ? -1 : 0;
      card.classList.toggle('is-active', index === this.active);
    });
  }

  _goTo(index, options = {}) {
    const total = this.items.length;
    if (!total) return;
    const next = ((index % total) + total) % total;
    if (next === this.active) return;
    this.active = next;
    this._renderPositions();
    this._updateMeta();
    if (this.lightboxOpen) {
      const item = this.items[this.active];
      this.lightboxImg.src = item.src;
      this.lightboxImg.alt = item.alt;
      this._updateLightboxCaption();
    }
    if (!options.auto) {
      this._resetAuto();
      if (this.sound) this.sound.playClick();
    }
  }

  navigate(delta) {
    if (!this.items.length || this.busy) return;
    this._goTo(this.active + delta);
    if (this.lightboxOpen) this._resetAuto();
  }

  _bind() {
    this.prevBtn.addEventListener('click', () => this.navigate(-1));
    this.nextBtn.addEventListener('click', () => this.navigate(1));
    this.closeBtn.addEventListener('click', () => this.closeView());
    this.addBtn.addEventListener('click', () => this._openPicker());
    this.emptyAddBtn.addEventListener('click', () => this._openPicker());
    this.clearBtn.addEventListener('click', () => this._onClearClick());
    this.fileInput.addEventListener('change', () => this._onFilesSelected());

    this.ringEl.addEventListener('click', (event) => {
      const card = event.target.closest ? event.target.closest('.photo-card') : null;
      if (!card || this.suppressClick || this.busy) return;
      const index = Number(card.dataset.index);
      if (!Number.isFinite(index)) return;
      if (index === this.active) {
        this.openLightbox();
      } else {
        this._goTo(index);
      }
    });

    this.stageEl.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      this._drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    const endDrag = (event) => {
      if (!this._drag || this._drag.id !== event.pointerId) return;
      const dx = event.clientX - this._drag.x;
      const dy = event.clientY - this._drag.y;
      this._drag = null;
      if (this.busy) return;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        this.suppressClick = true;
        window.setTimeout(() => { this.suppressClick = false; }, 340);
        this.navigate(dx < 0 ? 1 : -1);
      }
    };
    this.stageEl.addEventListener('pointerup', endDrag);
    this.stageEl.addEventListener('pointercancel', () => { this._drag = null; });

    this.lightbox.addEventListener('click', (event) => {
      if (event.target === this.lightbox) this.closeLightbox();
    });
    this.lightboxCloseBtn.addEventListener('click', () => this.closeLightbox());

    window.addEventListener('resize', () => {
      if (this.open) this._scheduleLayout();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.open) this._resetAuto();
    });
  }

  _openPicker() {
    if (this.busy || !this.loaded) return;
    if (this.local.length >= MAX_LOCAL_PHOTOS) {
      this.toast(`本机最多保存 ${MAX_LOCAL_PHOTOS} 张照片，可以先清空一些`);
      return;
    }
    this.fileInput.click();
  }

  async _onFilesSelected() {
    const files = Array.from(this.fileInput.files || []);
    this.fileInput.value = '';
    if (!files.length || this.busy) return;
    if (!this.loaded) {
      this.toast('相册还在加载，请稍等一下');
      return;
    }
    const remaining = Math.max(0, MAX_LOCAL_PHOTOS - this.local.length);
    if (remaining <= 0) {
      this.toast(`本机最多保存 ${MAX_LOCAL_PHOTOS} 张照片，可以先清空一些`);
      return;
    }

    const accepted = files.slice(0, remaining);
    const skipped = files.length - accepted.length;
    const firstNewIndex = this.presets.length + this.local.length;
    this.busy = true;
    this._resetClearArmed();
    this._updateActionButtons();

    let added = 0;
    let failed = 0;
    for (const file of accepted) {
      try {
        const record = await processPhotoFile(file);
        await this.store.add(record);
        this.local.push(record);
        added += 1;
      } catch (error) {
        failed += 1;
      }
    }

    this.busy = false;
    if (added > 0) {
      this.active = Math.min(firstNewIndex, this.presets.length + this.local.length - 1);
    }
    this._rebuild();
    this._updateActionButtons();

    const parts = [];
    if (added > 0) parts.push(`已添加 ${added} 张照片，只保存在这台设备上`);
    if (failed > 0) parts.push(`${failed} 张未能读取`);
    if (skipped > 0) parts.push(`最多保存 ${MAX_LOCAL_PHOTOS} 张，已跳过 ${skipped} 张`);
    if (parts.length) this.toast(parts.join('；'));
  }

  _resetClearArmed() {
    window.clearTimeout(this._clearArmTimer);
    this.clearArmed = false;
    this._updateActionButtons();
  }

  async _onClearClick() {
    if (this.busy || !this.local.length) return;
    if (!this.clearArmed) {
      this.clearArmed = true;
      this._updateActionButtons();
      window.clearTimeout(this._clearArmTimer);
      this._clearArmTimer = window.setTimeout(() => {
        this.clearArmed = false;
        this._updateActionButtons();
      }, 3200);
      return;
    }
    window.clearTimeout(this._clearArmTimer);
    this.clearArmed = false;
    this.busy = true;
    this._updateActionButtons();
    await this.store.clear();
    this.local = [];
    this.busy = false;
    this.active = this.items.length ? 0 : -1;
    this._rebuild();
    this._updateActionButtons();
    this.toast('已清空本机添加的照片');
  }

  openLightbox() {
    if (!this.items.length || this.active < 0) return;
    const item = this.items[this.active];
    if (!item) return;
    window.clearTimeout(this._lightboxHideTimer);
    this.lightboxOpen = true;
    this._clearAuto();
    this.lightbox.hidden = false;
    this.lightbox.setAttribute('aria-hidden', 'false');
    this.lightboxImg.src = item.src;
    this.lightboxImg.alt = item.alt;
    this._updateLightboxCaption();
    window.requestAnimationFrame(() => {
      if (this.lightboxOpen) this.lightbox.classList.add('is-open');
    });
    if (this.lightboxCloseBtn) {
      try { this.lightboxCloseBtn.focus({ preventScroll: true }); } catch (error) { this.lightboxCloseBtn.focus(); }
    }
  }

  _updateLightboxCaption() {
    const total = this.items.length;
    this.lightboxCaption.textContent = `${this.memoryTitle} · ${pad2(this.active + 1)} / ${pad2(total)}`;
  }

  closeLightbox(immediate = false) {
    if (!this.lightboxOpen) return;
    this.lightboxOpen = false;
    this.lightbox.classList.remove('is-open');
    this.lightbox.setAttribute('aria-hidden', 'true');
    window.clearTimeout(this._lightboxHideTimer);
    const finish = () => {
      if (!this.lightboxOpen) {
        this.lightbox.hidden = true;
        this.lightboxImg.removeAttribute('src');
      }
    };
    if (immediate) finish();
    else this._lightboxHideTimer = window.setTimeout(finish, 240);
    const activeCard = this.cards[this.active];
    if (!immediate && activeCard) {
      try { activeCard.focus({ preventScroll: true }); } catch (error) { activeCard.focus(); }
    }
    if (this.open) this._resetAuto();
  }

  handleKey(event) {
    if (!this.open) return false;
    if (event.key === 'Escape') {
      if (this.lightboxOpen) {
        this.closeLightbox();
      } else {
        this.closeView();
      }
      return true;
    }
    if (event.key === 'ArrowLeft') {
      this.navigate(-1);
      return true;
    }
    if (event.key === 'ArrowRight') {
      this.navigate(1);
      return true;
    }
    return false;
  }

  _clearAuto() {
    if (this._autoTimer) {
      window.clearInterval(this._autoTimer);
      this._autoTimer = 0;
    }
  }

  _resetAuto() {
    this._clearAuto();
    if (!this.open || this.lightboxOpen || this.reducedMotion) return;
    if (this.items.length < 2 || this.busy || document.hidden) return;
    this._autoTimer = window.setInterval(() => {
      if (!this.open || this.lightboxOpen || this.busy || document.hidden) return;
      this._goTo(this.active + 1, { auto: true });
    }, 5200);
  }
}

export { MAX_LOCAL_PHOTOS };
