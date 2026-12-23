// The struck, breathing, and tumbling soundscapes: voices built from events
// (a mallet, a drop, a purr pulse) ringing through small resonators, where
// the scenes in soundscapeSynth.ts are mostly filtered noise.
//
// These voices keep their own sample counter, so they need the sample rate
// they will be played at. Every event sits on a fixed timetable that repeats
// with the loop, and a ring still sounding at the end of the loop is already
// sounding at its start, so a rendered loop wraps without a cut tail.
//
// The timetables are exported because the scene art follows them: a bowl
// ripples when it is struck, and a chime swings when it rings.

export type CraftedKey =
  | 'green'
  | 'tent'
  | 'underwater'
  | 'bowls'
  | 'chimes'
  | 'purr'
  | 'dryer';

const CRAFTED_KEYS: ReadonlySet<string> = new Set([
  'green', 'tent', 'underwater', 'bowls', 'chimes', 'purr', 'dryer',
]);

export function isCraftedSoundscape(kind: string): kind is CraftedKey {
  return CRAFTED_KEYS.has(kind);
}

export const CRAFTED_LOOP_SECONDS: Record<CraftedKey, number> = {
  green: 6,
  tent: 12,
  underwater: 12,
  bowls: 16,
  chimes: 16,
  purr: 10,
  dryer: 10,
};

type Noise = () => number;
type CraftedVoice = { next(): [number, number] };

const TWO_PI = Math.PI * 2;

// One-pole low-pass coefficient for a cutoff in Hz.
function pole(cutoff: number, sampleRate: number): number {
  return Math.exp(-TWO_PI * cutoff / sampleRate);
}

// ---------------------------------------------------------------------------
//   Ringing partials
// ---------------------------------------------------------------------------

// `at` is seconds into the loop, `gain` the strike's strength, `pan` runs
// from 0 (left) to 1 (right).
export type Strike = { at: number; note: number; gain: number; pan: number };

// ratio to the note, level, seconds for the ring to fall to 1/e, and the
// spacing in Hz of the partial's slightly detuned twin (its slow beating).
type Partial = { ratio: number; level: number; decay: number; beat: number };

const MALLET_SECONDS = 0.014;

// A bank of decaying oscillators struck on a timetable. Each is a rotating
// pair (x, y) shrunk a little every sample, which costs four multiplications
// where a fresh sine would cost far more on a phone.
function struckVoice(
  strikes: readonly Strike[],
  partials: readonly Partial[],
  loopSeconds: number,
  sampleRate: number,
): CraftedVoice {
  const loop = Math.round(loopSeconds * sampleRate);
  const attack = Math.max(1, Math.round(MALLET_SECONDS * sampleRate));
  const window: number[] = [];
  let windowSum = 0;
  for (let k = 0; k < attack; k++) {
    const w = Math.sin(Math.PI * (k + 0.5) / attack) ** 2;
    window.push(w);
    windowSum += w;
  }

  // One oscillator per strike, per partial, per beating twin.
  const cos: number[] = [];
  const sin: number[] = [];
  const x: number[] = [];
  const y: number[] = [];
  const left: number[] = [];
  const right: number[] = [];
  const start: number[] = [];
  const theta: number[] = [];
  for (const strike of strikes) {
    const at = Math.round(strike.at * sampleRate);
    for (const partial of partials) {
      const twins = partial.beat > 0 ? [-0.5, 0.5] : [0];
      for (const twin of twins) {
        const angle = TWO_PI * (strike.note * partial.ratio + twin * partial.beat) / sampleRate;
        const shrink = Math.exp(-1 / (partial.decay * sampleRate));
        const level = strike.gain * partial.level / twins.length;
        // The rings still sounding from earlier passes of the loop.
        let x0 = 0;
        let y0 = 0;
        for (let pass = 1; pass <= 4; pass++) {
          const since = pass * loop - at;
          if (since < attack) continue;
          const held = Math.pow(shrink, since);
          x0 += held * Math.cos(angle * since);
          y0 += held * Math.sin(angle * since);
        }
        cos.push(shrink * Math.cos(angle));
        sin.push(shrink * Math.sin(angle));
        x.push(x0);
        y.push(y0);
        left.push(level * Math.cos(strike.pan * Math.PI / 2));
        right.push(level * Math.sin(strike.pan * Math.PI / 2));
        start.push(at);
        theta.push(angle);
      }
    }
  }

  let n = 0;
  return {
    next() {
      let l = 0;
      let r = 0;
      for (let k = 0; k < x.length; k++) {
        const nx = x[k] * cos[k] - y[k] * sin[k];
        const ny = x[k] * sin[k] + y[k] * cos[k];
        x[k] = nx;
        y[k] = ny;
        const since = n - start[k];
        if (since >= 0 && since < attack) {
          // The mallet presses in over a few milliseconds, always in step
          // with the ring it is building, so a strike never clicks.
          const press = window[since] / windowSum;
          x[k] += press * Math.cos(theta[k] * since);
          y[k] += press * Math.sin(theta[k] * since);
        }
        l += y[k] * left[k];
        r += y[k] * right[k];
      }
      n = n + 1 === loop ? 0 : n + 1;
      return [l, r];
    },
  };
}

// Three bowls a fourth and a fifth apart. The first partials of a real bowl
// sit near 1, 2.8, and 5.2 times the note, and each is a close pair.
export const BOWL_STRIKES: readonly Strike[] = [
  { at: 0.9, note: 146.8, gain: 1, pan: 0.5 },
  { at: 6.1, note: 220, gain: 0.72, pan: 0.66 },
  { at: 10.9, note: 196, gain: 0.82, pan: 0.32 },
];
const BOWL_PARTIALS: readonly Partial[] = [
  { ratio: 1, level: 0.62, decay: 5.2, beat: 0.75 },
  { ratio: 2.77, level: 0.26, decay: 3.0, beat: 1.25 },
  { ratio: 5.18, level: 0.075, decay: 1.3, beat: 0 },
  { ratio: 8.12, level: 0.018, decay: 0.5, beat: 0 },
];

// Five tubes on a major pentatonic, rung in loose gusts with rests between.
export const CHIME_NOTES = [587.3, 659.3, 784, 880, 987.8] as const;
const CHIME_PANS = [0.24, 0.38, 0.5, 0.62, 0.76] as const;
const CHIME_TIMETABLE: ReadonlyArray<readonly [at: number, tube: number, gain: number]> = [
  [0.7, 2, 0.62], [1.12, 4, 0.44], [1.84, 1, 0.52],
  [4.9, 0, 0.58], [5.46, 3, 0.4],
  [8.3, 3, 0.66], [8.66, 1, 0.42], [9.14, 4, 0.5], [9.98, 2, 0.36],
  [13.1, 0, 0.46], [13.72, 2, 0.34],
];
export const CHIME_STRIKES: ReadonlyArray<Strike & { tube: number }> = CHIME_TIMETABLE.map(
  ([at, tube, gain]) => ({ at, tube, gain, note: CHIME_NOTES[tube], pan: CHIME_PANS[tube] }),
);
const CHIME_PARTIALS: readonly Partial[] = [
  { ratio: 1, level: 0.5, decay: 1.7, beat: 0.6 },
  { ratio: 2.756, level: 0.17, decay: 0.7, beat: 0 },
  { ratio: 5.404, level: 0.035, decay: 0.24, beat: 0 },
];

function bowlsVoice(noise: Noise, sampleRate: number): CraftedVoice {
  const ring = struckVoice(BOWL_STRIKES, BOWL_PARTIALS, CRAFTED_LOOP_SECONDS.bowls, sampleRate);
  // A trace of room air, so the gaps are quiet and never digitally empty.
  const p = pole(420, sampleRate);
  let airLeft = 0;
  let airRight = 0;
  return {
    next() {
      const [l, r] = ring.next();
      airLeft = airLeft * p + noise() * (1 - p);
      airRight = airRight * p + noise() * (1 - p);
      return [l * 0.5 + airLeft * 0.02, r * 0.5 + airRight * 0.02];
    },
  };
}

function chimesVoice(noise: Noise, sampleRate: number): CraftedVoice {
  const seconds = CRAFTED_LOOP_SECONDS.chimes;
  const ring = struckVoice(CHIME_STRIKES, CHIME_PARTIALS, seconds, sampleRate);
  const p = pole(380, sampleRate);
  const loop = Math.round(seconds * sampleRate);
  let airLeft = 0;
  let airRight = 0;
  let n = 0;
  return {
    next() {
      const [l, r] = ring.next();
      airLeft = airLeft * p + noise() * (1 - p);
      airRight = airRight * p + noise() * (1 - p);
      // The wind crests just ahead of each gust of notes, four times a loop.
      const turn = TWO_PI * 4 * (n / loop);
      const wind = 0.6 + 0.4 * Math.sin(turn + 1.2);
      n = n + 1 === loop ? 0 : n + 1;
      return [l * 0.42 + airLeft * wind * 0.34, r * 0.42 + airRight * wind * 0.34];
    },
  };
}

// ---------------------------------------------------------------------------
//   Noise shaped by small resonators
// ---------------------------------------------------------------------------

// A two-pole resonator, scaled so an impulse of 1 rings at about 1.
function resonator(frequency: number, decay: number, sampleRate: number) {
  const r = Math.exp(-1 / (decay * sampleRate));
  const angle = TWO_PI * frequency / sampleRate;
  const a = 2 * r * Math.cos(angle);
  const b = r * r;
  const scale = Math.sin(angle);
  let y1 = 0;
  let y2 = 0;
  return (input: number) => {
    const out = a * y1 - b * y2 + input * scale;
    y2 = y1;
    y1 = out;
    return out;
  };
}

// Green noise: a broad band around 500 Hz, the middle of the range, with the
// hiss and the rumble both taken away. Separate noise in each ear.
function greenVoice(noise: Noise, sampleRate: number): CraftedVoice {
  const high = pole(820, sampleRate);
  const low = pole(300, sampleRate);
  const ear = () => {
    let a = 0; let b = 0; let c = 0; let d = 0;
    return () => {
      a = a * high + noise() * (1 - high);
      b = b * high + a * (1 - high);
      c = c * low + b * (1 - low);
      const first = b - c;
      d = d * low + first * (1 - low);
      return first - d;
    };
  };
  const l = ear();
  const r = ear();
  return { next: () => [l() * 2.6, r() * 2.6] };
}

const TENT_MODES: ReadonlyArray<readonly [frequency: number, decay: number, pan: number]> = [
  [215, 0.017, 0.5], [310, 0.014, 0.22], [425, 0.011, 0.78],
  [590, 0.008, 0.36], [810, 0.006, 0.66], [1120, 0.0042, 0.5],
];
const TENT_DROPS_PER_SECOND = 46;

// Rain on canvas: many small drops, each a short muffled tap from the cloth
// stretched overhead, with the open rain a softer wash outside.
function tentVoice(noise: Noise, sampleRate: number): CraftedVoice {
  const modes = TENT_MODES.map(([frequency, decay, pan]) => ({
    ring: resonator(frequency, decay, sampleRate),
    left: Math.cos(pan * Math.PI / 2),
    right: Math.sin(pan * Math.PI / 2),
  }));
  const chance = TENT_DROPS_PER_SECOND / sampleRate;
  const bright = pole(2600, sampleRate);
  const dark = pole(480, sampleRate);
  const loop = Math.round(CRAFTED_LOOP_SECONDS.tent * sampleRate);
  const input = modes.map(() => 0);
  let washLeft = 0; let washRight = 0; let floorLeft = 0; let floorRight = 0;
  let n = 0;
  return {
    next() {
      // Rain arrives in slow gusts: two and three swells to a loop.
      const turn = TWO_PI * (n / loop);
      const gust = 0.86 + 0.09 * Math.sin(turn * 2) + 0.05 * Math.sin(turn * 3 + 1);
      n = n + 1 === loop ? 0 : n + 1;
      if ((noise() + 1) / 2 < chance * gust) {
        const size = (noise() + 1) / 2;
        // Most drops are light; one in a dozen or so lands heavily, and a
        // heavy drop shakes the lower, slower modes of the cloth.
        const force = 0.10 + 0.62 * size * size * size * size;
        const spread = (noise() + 1) / 2;
        const mode = Math.min(modes.length - 1, Math.floor(spread * modes.length * (1.15 - size * 0.55)));
        input[mode] += force;
        input[Math.min(modes.length - 1, mode + 1)] += force * 0.35;
      }
      let l = 0;
      let r = 0;
      for (let k = 0; k < modes.length; k++) {
        const out = modes[k].ring(input[k]);
        input[k] = 0;
        l += out * modes[k].left;
        r += out * modes[k].right;
      }
      washLeft = washLeft * bright + noise() * (1 - bright);
      washRight = washRight * bright + noise() * (1 - bright);
      floorLeft = floorLeft * dark + washLeft * (1 - dark);
      floorRight = floorRight * dark + washRight * (1 - dark);
      return [
        l * 0.62 + ((washLeft - floorLeft) * 0.10 + floorLeft * 0.16) * gust,
        r * 0.62 + ((washRight - floorRight) * 0.10 + floorRight * 0.16) * gust,
      ];
    },
  };
}

// Bubbles: start, pitch, length, level, pan. Pitch climbs as each one rises.
const BUBBLES: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [1.10, 310, 0.11, 0.8, 0.3], [1.27, 365, 0.09, 0.6, 0.34], [1.41, 430, 0.07, 0.42, 0.38],
  [3.85, 270, 0.13, 0.7, 0.7],
  [5.60, 340, 0.10, 0.62, 0.56], [5.74, 290, 0.12, 0.8, 0.6], [5.93, 410, 0.08, 0.5, 0.64], [6.05, 480, 0.06, 0.34, 0.66],
  [8.42, 300, 0.12, 0.66, 0.26], [8.60, 380, 0.08, 0.46, 0.3],
  [10.55, 350, 0.10, 0.7, 0.72], [10.71, 440, 0.07, 0.44, 0.74],
];

// Underwater: everything above a murmur is gone, the pressure swells and
// eases, and a few bubbles go by.
function underwaterVoice(noise: Noise, sampleRate: number): CraftedVoice {
  const deep = pole(110, sampleRate);
  const mid = pole(420, sampleRate);
  const loop = Math.round(CRAFTED_LOOP_SECONDS.underwater * sampleRate);
  let l1 = 0; let l2 = 0; let r1 = 0; let r2 = 0;
  let ml1 = 0; let ml2 = 0; let mr1 = 0; let mr2 = 0;
  let n = 0;
  return {
    next() {
      const t = n / sampleRate;
      const turn = TWO_PI * (n / loop);
      n = n + 1 === loop ? 0 : n + 1;
      const a = noise();
      const b = noise();
      l1 = l1 * deep + a * (1 - deep); l2 = l2 * deep + l1 * (1 - deep);
      r1 = r1 * deep + b * (1 - deep); r2 = r2 * deep + r1 * (1 - deep);
      ml1 = ml1 * mid + b * (1 - mid); ml2 = ml2 * mid + ml1 * (1 - mid);
      mr1 = mr1 * mid + a * (1 - mid); mr2 = mr2 * mid + mr1 * (1 - mid);
      const pressure = 0.82 + 0.18 * Math.sin(turn * 2 - 0.6);
      const washLeft = 0.5 + 0.5 * Math.sin(turn * 3);
      const washRight = 0.5 + 0.5 * Math.sin(turn * 3 - 1.3);
      let l = l2 * 3.4 * pressure + ml2 * (0.5 + 0.55 * washLeft);
      let r = r2 * 3.4 * pressure + mr2 * (0.5 + 0.55 * washRight);
      for (const [start, pitch, length, level, pan] of BUBBLES) {
        if (t < start) break;
        const x = t - start;
        if (x >= length) continue;
        const lift = Math.sin(Math.PI * x / length) ** 2;
        const tone = Math.sin(TWO_PI * pitch * (x + 0.42 * x * x / length)) * lift * level * 0.19;
        l += tone * Math.cos(pan * Math.PI / 2);
        r += tone * Math.sin(pan * Math.PI / 2);
      }
      return [l, r];
    },
  };
}

// One breath each way: start, end, pulses per second, level. A cat purrs in
// both directions, a little quicker and lighter on the way in.
export const PURR_BREATHS: ReadonlyArray<readonly [start: number, end: number, rate: number, level: number]> = [
  [0.12, 1.50, 27.0, 0.72], [1.66, 3.28, 24.0, 1],
  [3.48, 4.78, 27.5, 0.70], [4.94, 6.62, 24.5, 0.96],
  [6.82, 8.14, 27.0, 0.74], [8.30, 9.88, 24.0, 1],
];
const PURR_BODY: ReadonlyArray<readonly [frequency: number, decay: number, level: number]> = [
  [58, 0.018, 0.9], [112, 0.015, 1], [196, 0.011, 0.72], [318, 0.008, 0.42], [505, 0.005, 0.2],
];

function purrVoice(noise: Noise, sampleRate: number): CraftedVoice {
  const body = PURR_BODY.map(([frequency, decay, level]) => ({
    ring: resonator(frequency, decay, sampleRate), level,
  }));
  const loop = Math.round(CRAFTED_LOOP_SECONDS.purr * sampleRate);
  const flutterDecay = Math.exp(-1 / (0.009 * sampleRate));
  const furPole = pole(900, sampleRate);
  const airPole = pole(1500, sampleRate);
  let phase = 0;
  let step = 1;
  let flutter = 0;
  let fur = 0;
  let air = 0;
  let n = 0;
  return {
    next() {
      const t = n / sampleRate;
      n = n + 1 === loop ? 0 : n + 1;
      let envelope = 0;
      let rate = 25;
      for (const [start, end, pulses, level] of PURR_BREATHS) {
        if (t < start) break;
        if (t >= end) continue;
        const rise = Math.min(1, (t - start) / 0.34);
        const fall = Math.min(1, (end - t) / 0.42);
        envelope = level * Math.sin(rise * Math.PI / 2) ** 2 * Math.sin(fall * Math.PI / 2) ** 2;
        rate = pulses;
      }
      phase += rate * step / sampleRate;
      let hit = 0;
      if (phase >= 1) {
        phase -= 1;
        // No two pulses are quite alike in spacing or weight.
        step = 1 + noise() * 0.045;
        hit = envelope * (0.86 + noise() * 0.14);
        flutter = Math.max(flutter, hit);
      }
      flutter *= flutterDecay;
      const white = noise();
      fur = fur * furPole + white * (1 - furPole);
      air = air * airPole + noise() * (1 - airPole);
      let tone = 0;
      for (const mode of body) tone += mode.ring(hit) * mode.level;
      // Room tone under the breath, so the turn between breaths is a hush.
      const breath = air * (0.012 + envelope * 0.05);
      const sound = tone * 0.20 + fur * flutter * 0.42;
      return [sound + breath, sound * 0.95 + breath * 0.8];
    },
  };
}

// Eight turns of the drum to a loop. Clothes ride up and fall once a turn,
// never at quite the same moment or with the same weight.
export const DRYER_TURNS = 8;
const DRYER_FALLS: ReadonlyArray<readonly [late: number, weight: number, pan: number]> = [
  [0.02, 0.86, 0.46], [0.09, 0.62, 0.56], [0.00, 1.00, 0.5], [0.06, 0.70, 0.42],
  [0.03, 0.92, 0.55], [0.11, 0.56, 0.48], [0.01, 0.96, 0.52], [0.07, 0.74, 0.44],
];

function dryerVoice(noise: Noise, sampleRate: number): CraftedVoice {
  const seconds = CRAFTED_LOOP_SECONDS.dryer;
  const loop = Math.round(seconds * sampleRate);
  const turnSeconds = seconds / DRYER_TURNS;
  const thud = resonator(64, 0.052, sampleRate);
  const knock = resonator(104, 0.034, sampleRate);
  const warm = pole(360, sampleRate);
  const breath = pole(1300, sampleRate);
  const flopDecay = Math.exp(-1 / (0.075 * sampleRate));
  // A soft landing: the push is spread over eight milliseconds.
  const press = Math.round(0.008 * sampleRate);
  const starts = DRYER_FALLS.map(([late], k) => Math.round((k * turnSeconds + 0.42 + late) * sampleRate));
  let warmLeft = 0; let warmLeft2 = 0; let warmRight = 0; let warmRight2 = 0;
  let cloth = 0; let cloth2 = 0; let vent = 0;
  let flop = 0;
  let pan = 0.5;
  let n = 0;
  return {
    next() {
      const t = n / sampleRate;
      let push = 0;
      for (let k = 0; k < starts.length; k++) {
        const since = n - starts[k];
        if (since < 0 || since >= press) continue;
        const [, weight, side] = DRYER_FALLS[k];
        const w = Math.sin(Math.PI * (since + 0.5) / press) ** 2;
        push = weight * w * 2 / press;
        flop += weight * w * 2 / press;
        pan = side;
      }
      n = n + 1 === loop ? 0 : n + 1;
      flop *= flopDecay;
      const a = noise();
      const b = noise();
      warmLeft = warmLeft * warm + a * (1 - warm); warmLeft2 = warmLeft2 * warm + warmLeft * (1 - warm);
      warmRight = warmRight * warm + b * (1 - warm); warmRight2 = warmRight2 * warm + warmRight * (1 - warm);
      vent = vent * breath + a * (1 - breath);
      const c = noise();
      cloth = cloth * warm + c * (1 - warm); cloth2 = cloth2 * breath + cloth * (1 - breath);
      const drum = 1 + 0.13 * Math.sin(TWO_PI * t / turnSeconds);
      const motor = Math.sin(TWO_PI * 60 * t) * 0.026
        + Math.sin(TWO_PI * 120 * t + 0.7) * 0.012
        + Math.sin(TWO_PI * 180 * t + 0.2) * 0.004;
      const fall = thud(push) * 0.50 + knock(push) * 0.26 + cloth2 * flop * 2.4;
      const bedLeft = warmLeft2 * 0.95 * drum + vent * 0.035;
      const bedRight = warmRight2 * 0.95 * drum + vent * 0.032;
      // Headroom for the heaviest landing on top of the drum's own air.
      return [
        (bedLeft + motor + fall * (1.3 - pan * 0.6)) * 0.6,
        (bedRight + motor * 0.94 + fall * (0.7 + pan * 0.6)) * 0.6,
      ];
    },
  };
}

export function createCraftedVoice(kind: CraftedKey, noise: Noise, sampleRate: number): CraftedVoice {
  switch (kind) {
    case 'green': return greenVoice(noise, sampleRate);
    case 'tent': return tentVoice(noise, sampleRate);
    case 'underwater': return underwaterVoice(noise, sampleRate);
    case 'bowls': return bowlsVoice(noise, sampleRate);
    case 'chimes': return chimesVoice(noise, sampleRate);
    case 'purr': return purrVoice(noise, sampleRate);
    case 'dryer': return dryerVoice(noise, sampleRate);
  }
}
