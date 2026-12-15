import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBirthdayScore,
  midiToFrequency,
  CHORD_NOTES,
  MELODY,
} from '../src/audio.js';

test('score is deterministic and covers the whole loop', () => {
  const a = buildBirthdayScore();
  const b = buildBirthdayScore();
  assert.deepEqual(a, b);
  assert.equal(a.tempo, 82);
  assert.equal(a.loopBeats, 27);
  assert.ok(Math.abs(a.loopSeconds - (27 * 60) / 82) < 1e-9);
  assert.equal(a.melody.length, MELODY.length);

  const lastNote = a.melody[a.melody.length - 1];
  const lastChord = a.chords[a.chords.length - 1];
  assert.ok(lastNote.beat + lastNote.beats <= a.loopBeats);
  assert.ok(lastChord.beat + lastChord.beats <= a.loopBeats);
});

test('melody events are ascending in time and stay inside a comfortable range', () => {
  const score = buildBirthdayScore();
  let previousEnd = 0;
  for (const note of score.melody) {
    assert.ok(note.beat >= previousEnd - 1e-9, `overlap at beat ${note.beat}`);
    assert.ok(note.midi >= 60 && note.midi <= 84, `unexpected midi ${note.midi}`);
    previousEnd = note.beat + note.beats;
  }
});

test('chords + arpeggios use names that exist and fit inside the loop', () => {
  const score = buildBirthdayScore();
  for (const chord of score.chords) {
    assert.ok(Array.isArray(CHORD_NOTES[chord.name]));
    assert.ok(chord.beat + chord.beats <= score.loopBeats);
  }
  assert.ok(score.arpeggios.length > 0);
  for (const note of score.arpeggios) {
    assert.ok(note.beat + note.beats <= score.loopBeats + score.beatSeconds);
  }
});

test('midi to frequency spots check out', () => {
  assert.equal(midiToFrequency(69), 440);
  assert.ok(Math.abs(midiToFrequency(81) - 880) < 1e-9);
  assert.ok(Math.abs(midiToFrequency(60) - 261.625565) < 0.001);
});
