import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeContent,
  readStoredContent,
  writeStoredContent,
  splitBlessingLines,
  contentToEditorValues,
} from '../src/content.js';
import { DEFAULT_CONTENT, STORAGE_KEYS } from '../src/config.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    raw: map,
  };
}

test('missing or invalid content falls back to the built-in defaults', () => {
  assert.deepEqual(normalizeContent(null), normalizeContent(DEFAULT_CONTENT));
  assert.deepEqual(normalizeContent({}), normalizeContent(DEFAULT_CONTENT));
  assert.equal(normalizeContent({ title: '   ' }).title, DEFAULT_CONTENT.title);
});

test('blessing lines are trimmed, blank-free, capped at four lines', () => {
  assert.deepEqual(splitBlessingLines(' 第一句 \n\n 第二句\r\n第三句\n第四句\n第五句'), [
    '第一句',
    '第二句',
    '第三句',
    '第四句',
  ]);
  assert.deepEqual(splitBlessingLines(''), []);
  assert.deepEqual(splitBlessingLines([123, null, '  第 四 句  ']), ['123', '第 四 句']);
});

test('user content is trimmed and clipped to safe lengths', () => {
  const normalized = normalizeContent({
    to: '  TO   小明  ',
    title: '生日快乐'.repeat(10),
    signature: ' 爱你 ',
    note: '',
    fireworkText: '生日🎂快乐',
    memoryTitle: '照片',
    lines: ['  一  ', '二'],
  });
  assert.equal(normalized.to, 'TO 小明');
  assert.equal(Array.from(normalized.title).length, 12);
  assert.equal(normalized.signature, '爱你');
  assert.equal(normalized.note, DEFAULT_CONTENT.note);
  assert.equal(normalized.fireworkText, '生日🎂快乐');
  assert.deepEqual(normalized.lines, ['一', '二']);
});

test('content round-trips through storage and survives corrupt JSON', () => {
  const storage = memoryStorage();
  const custom = normalizeContent({ ...DEFAULT_CONTENT, to: 'TO · 小满', signature: '阿泽' });
  assert.equal(writeStoredContent(storage, custom), true);
  assert.equal(storage.raw.has(STORAGE_KEYS.content), true);
  assert.deepEqual(readStoredContent(storage), custom);

  storage.setItem(STORAGE_KEYS.content, '{broken json');
  assert.deepEqual(readStoredContent(storage), normalizeContent(DEFAULT_CONTENT));
});

test('storage failures never throw', () => {
  const broken = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
    removeItem() { throw new Error('blocked'); },
  };
  assert.doesNotThrow(() => readStoredContent(broken));
  assert.equal(writeStoredContent(broken, DEFAULT_CONTENT), false);
});

test('editor values join lines for the textarea', () => {
  const values = contentToEditorValues({ ...DEFAULT_CONTENT, lines: ['a', 'b'] });
  assert.equal(values.linesText, 'a\nb');
  assert.equal(values.to, DEFAULT_CONTENT.to);
});
