import { DEFAULT_CONTENT, STORAGE_KEYS } from './config.js';

const LIMITS = {
  to: 32,
  enTitle: 40,
  title: 12,
  signature: 24,
  note: 48,
  fireworkText: 12,
  memoryTitle: 16,
};

function cleanText(value, maxLength, fallback) {
  if (typeof value !== 'string') return fallback;
  const text = value.replace(/\s+/g, ' ').trim();
  if (!text) return fallback;
  return Array.from(text).slice(0, maxLength).join('');
}

export function splitBlessingLines(input) {
  const source = Array.isArray(input)
    ? input.map((line) => (line === null || line === undefined ? '' : String(line))).join('\n')
    : String(input || '');
  return source
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .map((line) => Array.from(line).slice(0, 48).join(''))
    .slice(0, 4);
}

/**
 * Turns arbitrary stored/editor content into a safe, complete content object.
 * All values are plain text — the UI applies them with textContent, never innerHTML.
 */
export function normalizeContent(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const defaults = DEFAULT_CONTENT;
  return {
    to: cleanText(input.to, LIMITS.to, defaults.to),
    enTitle: cleanText(input.enTitle, LIMITS.enTitle, defaults.enTitle),
    title: cleanText(input.title, LIMITS.title, defaults.title),
    lines: input.lines === undefined
      ? defaults.lines.slice()
      : splitBlessingLines(input.lines),
    signature: cleanText(input.signature, LIMITS.signature, defaults.signature),
    note: cleanText(input.note, LIMITS.note, defaults.note),
    fireworkText: cleanText(input.fireworkText, LIMITS.fireworkText, defaults.fireworkText),
    memoryTitle: cleanText(input.memoryTitle, LIMITS.memoryTitle, defaults.memoryTitle),
  };
}

export function readStoredContent(storage) {
  try {
    const raw = storage && storage.getItem(STORAGE_KEYS.content);
    if (!raw) return normalizeContent(DEFAULT_CONTENT);
    return normalizeContent(JSON.parse(raw));
  } catch (error) {
    return normalizeContent(DEFAULT_CONTENT);
  }
}

export function writeStoredContent(storage, content) {
  try {
    storage.setItem(STORAGE_KEYS.content, JSON.stringify(content));
    return true;
  } catch (error) {
    return false;
  }
}

export function resetStoredContent(storage) {
  try {
    storage.removeItem(STORAGE_KEYS.content);
    return true;
  } catch (error) {
    return false;
  }
}

export function contentToEditorValues(content) {
  const safe = normalizeContent(content);
  return {
    ...safe,
    linesText: safe.lines.join('\n'),
  };
}

export { LIMITS };
