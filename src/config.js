/**
 * 生日星河 · 默认内容与画质配置
 *
 * 想换称呼、祝福语、烟花文字？最省事的方法是在页面右上角点「祝福」直接修改，
 * 修改会自动保存在当前浏览器里。若希望所有设备打开都是新的默认内容，
 * 改这里的 DEFAULT_CONTENT 后重新部署即可。
 */

export const APP_NAME = '生日星河';
export const APP_SUBTITLE = 'A LITTLE GALAXY FOR YOUR BIRTHDAY';

export const STORAGE_KEYS = {
  content: 'birthday-galaxy-content-v2',
  quality: 'birthday-galaxy-quality-v2',
};

export const DEFAULT_CONTENT = {
  to: 'TO · 亲爱的媛媛',
  enTitle: 'Happy Birthday',
  title: '生日快乐',
  lines: [
    '愿你眼里有星辰，心中有暖阳',
    '愿所有美好，都如约而至',
    '往后的每一个生日，我都想陪你过',
  ],
  signature: '爱你的天天',
  note: '今天，只为你闪耀',
  fireworkText: '生日快乐',
  memoryTitle: '我们的时光',
};

/**
 * 预置照片（会随网页一起部署，所有设备可见）。
 * 用法：把照片放进 public/photos/ 目录，然后在这里填相对路径，例如：
 *   photos: ['photos/1.jpg', 'photos/2.jpg', 'photos/3.jpg'],
 * 建议使用 4:5 竖图（例如 1200 × 1500），页面会自动裁切。
 */
export const PRESET_PHOTOS = [];

export const MAX_LOCAL_PHOTOS = 12;

export const QUALITY_PRESETS = {
  low: {
    id: 'low',
    label: '流畅',
    heartCount: 8000,
    dustCount: 2000,
    starCount: 900,
    ringCount: 500,
    nebulaCount: 1400,
    bokehCount: 14,
    heartSpriteCount: 20,
    bloom: false,
    maxDpr: 1.25,
    maxDim: 1440,
  },
  medium: {
    id: 'medium',
    label: '标准',
    heartCount: 16000,
    dustCount: 3400,
    starCount: 1800,
    ringCount: 900,
    nebulaCount: 4200,
    bokehCount: 24,
    heartSpriteCount: 36,
    bloom: true,
    maxDpr: 1.5,
    maxDim: 1920,
  },
  high: {
    id: 'high',
    label: '精细',
    heartCount: 30000,
    dustCount: 6000,
    starCount: 3000,
    ringCount: 1500,
    nebulaCount: 9000,
    bokehCount: 36,
    heartSpriteCount: 52,
    bloom: true,
    maxDpr: 2,
    maxDim: 2560,
  },
};

export const DEFAULT_QUALITY = 'high';

/** 粉金浪漫主题色板（会在着色器里换算为线性 HDR 颜色）。 */
export const PALETTE = {
  rose: '#ff6f9f',
  hotPink: '#ff4f86',
  pink: '#ffa6c2',
  blush: '#ffdbe3',
  champagne: '#ffd6a0',
  gold: '#f7bd6f',
  ivory: '#fff4e6',
  plum: '#7f3b76',
  violet: '#b47ad6',
  deep: '#160818',
};
