// Renders one seamless loop of a generated scene.
//
// This is heavy work (a bowl loop is 700,000 samples of several partials), so
// it never runs on a phone: scripts/render-soundscapes.mjs runs it once and
// the app carries the results as lossless files. The web build renders its
// loops in the page, a few milliseconds at a time.

import {
  SOUNDSCAPE_SAMPLE_RATE,
  createSoundscapeVoice,
  isFanSoundscape,
  soundscapeLoopIsTonal,
  soundscapeLoopSeconds,
  type FanSpeed,
  type SoundscapeKey,
} from './soundscapeSynth';

export type StereoLoop = { left: Float32Array; right: Float32Array; sampleRate: number };

// Fan scenes take the speed setting; every other scene ignores it.
export function soundscapeSourceKey(id: SoundscapeKey, speed: FanSpeed): string {
  return isFanSoundscape(id) ? `${id}-${speed}` : id;
}

const clip = (x: number) => (x > 1 ? 1 : x < -1 ? -1 : x);

// Yields after each short block, so the caller decides how much to do before
// letting the page breathe. Returns the finished loop.
export function* soundscapeLoopSteps(
  kind: SoundscapeKey,
  speed: FanSpeed,
  blockSize = 1024,
): Generator<void, StereoLoop, void> {
  const sampleRate = SOUNDSCAPE_SAMPLE_RATE;
  const voice = createSoundscapeVoice(kind, { speed });
  const length = Math.floor(sampleRate * soundscapeLoopSeconds(kind));

  // Stateful generators (filtered noise, random walks) end the loop at an
  // arbitrary value while it restarts at another, which clicks at the seam.
  // Synthesize a little past the end and crossfade that tail into the head so
  // the loop point is continuous.
  const fade = Math.floor(sampleRate * 0.05);
  const total = length + fade;
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  for (let start = 0; start < total; start += blockSize) {
    const end = Math.min(total, start + blockSize);
    for (let i = start; i < end; i++) {
      const [l, r] = voice.next(i / sampleRate, i);
      left[i] = clip(l);
      right[i] = clip(r);
    }
    yield;
  }

  const tonal = soundscapeLoopIsTonal(kind);
  for (let i = 0; i < fade; i++) {
    const x = (i + 1) / (fade + 1);
    const inW = tonal ? x : Math.sin((x * Math.PI) / 2);
    const outW = tonal ? 1 - x : Math.cos((x * Math.PI) / 2);
    left[i] = clip(left[i] * inW + left[length + i] * outW);
    right[i] = clip(right[i] * inW + right[length + i] * outW);
  }
  return { left: left.subarray(0, length), right: right.subarray(0, length), sampleRate };
}

// Runs a render in slices of at most `budgetMs`, pausing between them so taps
// and animation stay smooth. Resolves to null if `cancelled` says to stop.
export async function renderSoundscapeLoop(
  kind: SoundscapeKey,
  speed: FanSpeed,
  cancelled: () => boolean = () => false,
  budgetMs = 5,
): Promise<StereoLoop | null> {
  const steps = soundscapeLoopSteps(kind, speed);
  for (;;) {
    const until = Date.now() + budgetMs;
    do {
      const step = steps.next();
      if (step.done) return step.value;
    } while (Date.now() < until);
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    if (cancelled()) return null;
  }
}
