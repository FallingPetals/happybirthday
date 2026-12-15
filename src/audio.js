/**
 * 生日星河 · 声音
 *
 * 不依赖任何音频文件：用 Web Audio 合成八音盒版的《生日快乐》旋律、
 * 暖色铺底和弦与轻柔琶音，再为烟花、撒星、倒计时提供少量音效。
 * 所有逻辑都做了静默降级：浏览器不支持 Web Audio 时页面依然完整可用。
 */

const BPM = 82;
const LOOP_BEATS = 27;

const CHORD_NOTES = {
  C: [48, 55, 62, 64],
  G: [43, 50, 55, 59],
};

const CHORD_BASS = {
  C: 36,
  G: 43,
};

// 四句《生日快乐》旋律： [起始拍, 时值拍数, MIDI 音高]
const MELODY = [
  // Happy birthday to you
  [0, 0.5, 67], [0.5, 0.5, 67], [1, 1, 69], [2, 1, 67], [3, 1, 72], [4, 2, 71],
  // Happy birthday to you
  [6, 0.5, 67], [6.5, 0.5, 67], [7, 1, 69], [8, 1, 67], [9, 1, 74], [10, 2, 72],
  // Happy birthday dear you
  [12, 0.5, 67], [12.5, 0.5, 67], [13, 1, 79], [14, 1, 76], [15, 1, 72], [16, 1, 71], [17, 1, 69],
  // Happy birthday to you
  [18, 0.5, 77], [18.5, 0.5, 77], [19, 1, 76], [20, 1, 72], [21, 1, 74], [22, 2, 72],
];

// 和弦： [起始拍, 时值拍数, 和弦名]
const CHORD_BARS = [
  [0, 1, 'G'],
  [1, 3, 'C'],
  [4, 3, 'G'],
  [7, 3, 'G'],
  [10, 3, 'C'],
  [13, 3, 'C'],
  [16, 3, 'G'],
  [19, 3, 'G'],
  [22, 3, 'C'],
];

export function midiToFrequency(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Pure, testable score description. No AudioContext required.
 */
export function buildBirthdayScore() {
  const arpeggios = [];
  for (const [beat, beats, name] of CHORD_BARS) {
    if (beats < 2) continue;
    const notes = CHORD_NOTES[name].map((note) => note + 12);
    const pattern = [0, 1, 2, 3, 2, 1];
    const step = 0.5;
    const count = Math.floor((beats - 0.25) / step);
    for (let i = 0; i < count; i += 1) {
      arpeggios.push({
        beat: beat + i * step,
        beats: step,
        midi: notes[pattern[i % pattern.length] % notes.length],
      });
    }
  }
  return {
    tempo: BPM,
    loopBeats: LOOP_BEATS,
    loopSeconds: (LOOP_BEATS * 60) / BPM,
    beatSeconds: 60 / BPM,
    melody: MELODY.map(([beat, beats, midi]) => ({ beat, beats, midi })),
    chords: CHORD_BARS.map(([beat, beats, name]) => ({
      beat,
      beats,
      name,
      notes: CHORD_NOTES[name].slice(),
      bass: CHORD_BASS[name],
    })),
    arpeggios,
  };
}

export const BIRTHDAY_SCORE = buildBirthdayScore();

function makeImpulseResponse(ctx, seconds = 2.8, decay = 2.4) {
  const length = Math.max(1, Math.round(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    let previous = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      const noise = Math.random() * 2 - 1;
      // A tiny one-pole low-pass keeps the reverb from sounding hissy.
      previous = previous * 0.42 + noise * 0.58;
      data[i] = previous * Math.pow(1 - t, decay);
    }
  }
  return buffer;
}

export class SoundEngine {
  constructor({ enabled = true } = {}) {
    this.enabled = Boolean(enabled);
    this.available = true;
    this.started = false;
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.wet = null;
    this.timer = 0;
    this.nextLoopTime = 0;
    this.score = BIRTHDAY_SCORE;
    this.loopSeconds = this.score.loopSeconds;
    this._noiseBuffer = null;
    this.ducked = false;
    this._masterLevel = 0.86;
  }

  start() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended' && this.enabled) {
        this.ctx.resume().catch(() => {});
      }
      return Promise.resolve(this.available);
    }
    if (typeof window === 'undefined') {
      this.available = false;
      return Promise.resolve(false);
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) {
      this.available = false;
      return Promise.resolve(false);
    }
    try {
      this.ctx = new AudioCtor({ latencyHint: 'interactive' });
      this._buildGraph();
      this.started = true;
      const now = this.ctx.currentTime;
      this.master.gain.setValueAtTime(0.0001, now);
      this.master.gain.exponentialRampToValueAtTime(
        this.enabled ? this._masterLevel : 0.0001,
        now + 0.9,
      );
      this.musicBus.gain.value = 0.86;
      this.nextLoopTime = now + 0.28;
      this._scheduleLoop(this.nextLoopTime);
      this.nextLoopTime += this.loopSeconds;
      this.timer = window.setInterval(() => this._tick(), 250);

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {
          // If the browser still blocks audio, the gate/music button can unlock it later.
          this._armUnlock();
        });
      }
      return Promise.resolve(true);
    } catch (error) {
      this.available = false;
      this.started = false;
      this.ctx = null;
      return Promise.resolve(false);
    }
  }

  _armUnlock() {
    if (typeof window === 'undefined' || this._unlockArmed) return;
    this._unlockArmed = true;
    const unlock = () => {
      if (this.ctx && this.enabled && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('touchstart', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      this._unlockArmed = false;
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, true);
  }

  _buildGraph() {
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0.0001;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 22;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.25;
    this.master.connect(compressor);
    compressor.connect(ctx.destination);
    this.compressor = compressor;

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.86;
    this.musicBus.connect(this.master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.72;
    this.sfxBus.connect(this.master);

    // A small generated stereo impulse gives the music box a soft room.
    const convolver = ctx.createConvolver();
    convolver.buffer = makeImpulseResponse(ctx);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.3;
    convolver.connect(this.wet);
    this.wet.connect(this.master);
    this.reverb = convolver;

    this.musicSend = ctx.createGain();
    this.musicSend.gain.value = 0.34;
    this.musicBus.connect(this.musicSend);
    this.musicSend.connect(convolver);

    this.sfxSend = ctx.createGain();
    this.sfxSend.gain.value = 0.2;
    this.sfxBus.connect(this.sfxSend);
    this.sfxSend.connect(convolver);
  }

  _getNoiseBuffer() {
    if (this._noiseBuffer) return this._noiseBuffer;
    const ctx = this.ctx;
    const length = Math.max(1, Math.floor(ctx.sampleRate * 1.4));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    this._noiseBuffer = buffer;
    return buffer;
  }

  _scheduleLoop(startTime) {
    const beat = this.score.beatSeconds;

    for (const note of this.score.melody) {
      const seconds = note.beats * beat;
      this._playBell(
        note.midi,
        startTime + note.beat * beat,
        seconds,
        0.16,
        this.musicBus,
      );
    }

    for (const chord of this.score.chords) {
      const when = startTime + chord.beat * beat;
      const seconds = chord.beats * beat;
      this._playPadChord(chord.notes, when, seconds);
      if (chord.beats >= 2) {
        this._playSub(chord.bass, when, seconds, 0.085);
      }
    }

    for (const note of this.score.arpeggios) {
      const seconds = Math.max(0.28, note.beats * beat);
      this._playBell(
        note.midi,
        startTime + note.beat * beat,
        seconds,
        0.038,
        this.musicBus,
      );
    }
  }

  _tick() {
    if (!this.started || !this.ctx || !this.enabled) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.nextLoopTime < now - 0.25) {
      this.nextLoopTime = now + 0.2;
    }
    let guard = 0;
    while (this.nextLoopTime < now + 1.6 && guard < 4) {
      this._scheduleLoop(this.nextLoopTime);
      this.nextLoopTime += this.loopSeconds;
      guard += 1;
    }
  }

  _playBell(midi, when, durationSeconds, level, destination) {
    const ctx = this.ctx;
    const freq = midiToFrequency(midi);
    const safeWhen = Math.max(when, ctx.currentTime + 0.005);
    const fundamental = Math.max(0.22, Math.min(6, durationSeconds * 1.35 + 0.45));
    const harmonic = Math.max(0.16, Math.min(2.8, durationSeconds * 0.8 + 0.22));

    const partials = [
      { ratio: 1, gain: level, length: fundamental, type: 'sine' },
      { ratio: 2.006, gain: level * 0.2, length: harmonic, type: 'sine' },
      { ratio: 3.014, gain: level * 0.055, length: harmonic * 0.62, type: 'sine' },
    ];

    for (const partial of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = partial.type;
      osc.frequency.setValueAtTime(freq * partial.ratio, safeWhen);
      gain.gain.setValueAtTime(0.0001, safeWhen);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, partial.gain), safeWhen + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, safeWhen + partial.length);
      osc.connect(gain);
      gain.connect(destination);
      osc.start(safeWhen);
      osc.stop(safeWhen + partial.length + 0.05);
    }
  }

  _playPadChord(notes, when, durationSeconds) {
    const ctx = this.ctx;
    const safeWhen = Math.max(when, ctx.currentTime + 0.01);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(820, safeWhen);
    filter.Q.value = 0.4;
    filter.connect(this.musicBus);

    for (const midi of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToFrequency(midi), safeWhen);
      // Two slightly different phases per voice would double node count;
      // a gentle detune paired with the arpeggio is enough at this volume.
      gain.gain.setValueAtTime(0.0001, safeWhen);
      gain.gain.linearRampToValueAtTime(0.036, safeWhen + 0.65);
      gain.gain.setValueAtTime(0.036, Math.max(safeWhen + 0.7, safeWhen + durationSeconds - 0.15));
      gain.gain.linearRampToValueAtTime(0.0001, safeWhen + durationSeconds + 1.15);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(safeWhen);
      osc.stop(safeWhen + durationSeconds + 1.25);
    }
  }

  _playSub(midi, when, durationSeconds, level) {
    const ctx = this.ctx;
    const safeWhen = Math.max(when, ctx.currentTime + 0.01);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToFrequency(midi), safeWhen);
    gain.gain.setValueAtTime(0.0001, safeWhen);
    gain.gain.linearRampToValueAtTime(level, safeWhen + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, safeWhen + Math.max(0.5, durationSeconds + 0.25));
    osc.connect(gain);
    gain.connect(this.musicBus);
    osc.start(safeWhen);
    osc.stop(safeWhen + Math.max(0.6, durationSeconds + 0.35));
  }

  _sfxReady() {
    return Boolean(this.started && this.ctx && this.enabled && this.ctx.state === 'running');
  }

  _ping(freq, when, duration, level, type = 'sine', destination = this.sfxBus) {
    if (!this._sfxReady()) return;
    const ctx = this.ctx;
    const safeWhen = Math.max(when, ctx.currentTime + 0.005);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, safeWhen);
    gain.gain.setValueAtTime(0.0001, safeWhen);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), safeWhen + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, safeWhen + duration);
    osc.connect(gain);
    gain.connect(destination);
    osc.start(safeWhen);
    osc.stop(safeWhen + duration + 0.04);
  }

  _noiseSweep(when, duration, level, filterType, startFreq, endFreq, q = 0.8) {
    if (!this._sfxReady()) return;
    const ctx = this.ctx;
    const safeWhen = Math.max(when, ctx.currentTime + 0.005);
    const source = ctx.createBufferSource();
    source.buffer = this._getNoiseBuffer();
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(20, startFreq), safeWhen);
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), safeWhen + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, safeWhen);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), safeWhen + Math.min(0.08, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, safeWhen + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    source.start(safeWhen);
    source.stop(safeWhen + duration + 0.06);
  }

  setEnabled(nextEnabled) {
    const next = Boolean(nextEnabled);
    if (this.enabled === next) return this.enabled;
    this.enabled = next;
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
      this.master.gain.exponentialRampToValueAtTime(
        this.enabled ? this._masterLevel : 0.0001,
        now + 0.3,
      );
      if (this.enabled) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        this._tick();
      }
    }
    return this.enabled;
  }

  toggle() {
    return this.setEnabled(!this.enabled);
  }

  markUserGesture() {
    if (this.ctx && this.enabled && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  duck(active) {
    this.ducked = Boolean(active);
    if (!this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;
    const target = this.ducked ? 0.3 : 0.86;
    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setValueAtTime(Math.max(0.0001, this.musicBus.gain.value), now);
    this.musicBus.gain.linearRampToValueAtTime(target, now + 0.35);
  }

  playClick() {
    if (!this._sfxReady()) return;
    this._ping(760, this.ctx.currentTime, 0.07, 0.045, 'sine');
  }

  playChime() {
    if (!this._sfxReady()) return;
    const t = this.ctx.currentTime + 0.02;
    [84, 88, 91, 96].forEach((midi, index) => {
      this._ping(midiToFrequency(midi), t + index * 0.075, 0.65, 0.07, 'sine');
    });
  }

  playSpark(pan = 0) {
    if (!this._sfxReady()) return;
    const t = this.ctx.currentTime + 0.01 + Math.random() * 0.02;
    const base = 1700 + Math.random() * 700;
    this._ping(base, t, 0.3, 0.055, 'sine');
    this._ping(base * 1.48, t + 0.035, 0.36, 0.03, 'sine');
    this._ping(base * 0.72, t + 0.08, 0.28, 0.02, 'triangle');
  }

  playSwoosh(up = true) {
    if (!this._sfxReady()) return;
    const t = this.ctx.currentTime + 0.01;
    this._noiseSweep(t, 0.62, 0.06, 'bandpass', up ? 260 : 2200, up ? 2300 : 300, 0.7);
    this._ping(up ? 520 : 1040, t, 0.32, 0.025, 'sine');
  }

  playCountdown(final = false) {
    if (!this._sfxReady()) return;
    const t = this.ctx.currentTime + 0.01;
    this._ping(final ? 880 : 660, t, 0.3, 0.085, 'sine');
    this._ping(final ? 1320 : 990, t + 0.015, 0.22, 0.035, 'sine');
  }

  playRocket() {
    if (!this._sfxReady()) return;
    const t = this.ctx.currentTime + 0.02;
    this._noiseSweep(t, 0.55, 0.035, 'highpass', 480, 1800, 0.6);
  }

  playBoom(size = 1) {
    if (!this._sfxReady()) return;
    const t = this.ctx.currentTime + 0.01;
    const safeSize = Math.max(0.6, Math.min(1.6, size));
    this._noiseSweep(t, 0.9, 0.15 * safeSize, 'lowpass', 720, 75, 0.5);
    this._ping(64 + Math.random() * 12, t, 0.5, 0.09 * safeSize, 'sine');
    this._noiseSweep(t + 0.12, 0.75, 0.035 * safeSize, 'highpass', 2200, 4200, 0.6);
  }

  playHeartbeat() {
    if (!this._sfxReady()) return;
    const t = this.ctx.currentTime + 0.01;
    this._ping(58, t, 0.24, 0.1, 'sine');
    this._ping(52, t + 0.22, 0.28, 0.065, 'sine');
  }
}

export { CHORD_NOTES, CHORD_BARS, MELODY };
