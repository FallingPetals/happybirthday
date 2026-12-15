/**
 * 本地照片仓库：IndexedDB 持久化 + 4:5 裁切压缩。
 * 照片只保存在当前设备、当前浏览器中，永远不会上传到服务器。
 */

const DB_NAME = 'birthday-galaxy-photos';
const DB_VERSION = 1;
const STORE_NAME = 'photos';
const PHOTO_WIDTH = 900;
const PHOTO_HEIGHT = 1125; // 4:5
const MAX_FILE_BYTES = 30 * 1024 * 1024;

export function coverRect(sourceWidth, sourceHeight, targetAspect) {
  if (!sourceWidth || !sourceHeight || !targetAspect) {
    return { sx: 0, sy: 0, sw: 1, sh: 1 };
  }
  const sourceAspect = sourceWidth / sourceHeight;
  if (sourceAspect > targetAspect) {
    const width = sourceHeight * targetAspect;
    return { sx: (sourceWidth - width) / 2, sy: 0, sw: width, sh: sourceHeight };
  }
  const height = sourceWidth / targetAspect;
  return { sx: 0, sy: (sourceHeight - height) / 2, sw: sourceWidth, sh: height };
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    const cleanup = () => URL.revokeObjectURL(url);
    image.onload = () => {
      cleanup();
      resolve(image);
    };
    image.onerror = () => {
      cleanup();
      reject(new Error('图片无法读取'));
    };
    image.decoding = 'async';
    image.src = url;
  });
}

function drawPhotoCover(image) {
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_WIDTH;
  canvas.height = PHOTO_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('画布不可用');
  ctx.fillStyle = '#170b15';
  ctx.fillRect(0, 0, PHOTO_WIDTH, PHOTO_HEIGHT);
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  const rect = coverRect(sourceWidth, sourceHeight, PHOTO_WIDTH / PHOTO_HEIGHT);
  if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    image,
    rect.sx,
    rect.sy,
    rect.sw,
    rect.sh,
    0,
    0,
    PHOTO_WIDTH,
    PHOTO_HEIGHT,
  );
  return canvas.toDataURL('image/jpeg', 0.86);
}

export async function processPhotoFile(file) {
  if (!file || !file.type || !file.type.startsWith('image/')) {
    throw new Error('不是图片文件');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('图片超过 30MB');
  }
  const image = await loadImage(file);
  const dataUrl = drawPhotoCover(image);
  return {
    id: `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    dataUrl,
    createdAt: Date.now(),
  };
}

export class PhotoStore {
  constructor() {
    this.db = null;
    this.opening = null;
    this.persistent = true;
    this.memory = [];
  }

  open() {
    if (this.db) return Promise.resolve(this.db);
    if (this.opening) return this.opening;
    if (typeof indexedDB === 'undefined') {
      this.persistent = false;
      return Promise.resolve(null);
    }
    this.opening = new Promise((resolve) => {
      let request;
      try {
        request = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (error) {
        this.persistent = false;
        resolve(null);
        return;
      }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => {
        this.db = request.result;
        this.db.onversionchange = () => {
          try { this.db.close(); } catch (error) { /* noop */ }
          this.db = null;
        };
        resolve(this.db);
      };
      request.onerror = () => {
        this.persistent = false;
        resolve(null);
      };
      request.onblocked = () => {
        this.persistent = false;
        resolve(null);
      };
    });
    return this.opening;
  }

  async load() {
    const db = await this.open();
    if (!db) return this.memory.slice();
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const request = store.getAll();
        request.onsuccess = () => {
          const items = Array.isArray(request.result) ? request.result : [];
          items.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
          resolve(items);
        };
        request.onerror = () => resolve([]);
      } catch (error) {
        resolve([]);
      }
    });
  }

  async add(record) {
    this.memory.push(record);
    const db = await this.open();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch (error) {
        resolve(false);
      }
    });
  }

  async clear() {
    this.memory = [];
    const db = await this.open();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch (error) {
        resolve(false);
      }
    });
  }
}

export const PHOTO_LIMITS = {
  width: PHOTO_WIDTH,
  height: PHOTO_HEIGHT,
  maxFileBytes: MAX_FILE_BYTES,
};
