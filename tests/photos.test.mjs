import test from 'node:test';
import assert from 'node:assert/strict';
import { coverRect } from '../src/photos.js';

test('coverRect crops the long side for landscape photos', () => {
  const rect = coverRect(2000, 1000, 4 / 5);
  assert.equal(rect.sy, 0);
  assert.equal(rect.sh, 1000);
  assert.equal(rect.sw, 800);
  assert.equal(rect.sx, 600);
  assert.ok(Math.abs(rect.sw / rect.sh - 4 / 5) < 1e-9);
});

test('coverRect crops the long side for portrait photos', () => {
  const rect = coverRect(1000, 2000, 4 / 5);
  assert.equal(rect.sx, 0);
  assert.equal(rect.sw, 1000);
  assert.equal(rect.sh, 1250);
  assert.equal(rect.sy, 375);
  assert.ok(Math.abs(rect.sw / rect.sh - 4 / 5) < 1e-9);
});

test('coverRect leaves exact-ratio photos untouched', () => {
  assert.deepEqual(coverRect(800, 1000, 4 / 5), { sx: 0, sy: 0, sw: 800, sh: 1000 });
});
