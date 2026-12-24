import { existsSync, readFileSync } from 'fs';
import path from 'path';
import { buildToneWav } from '../lib/binauralMath';
import { renderSoundscapeLoop, soundscapeLoopSteps, soundscapeSourceKey } from '../lib/soundscapeLoop';
import { FAN_SPEEDS, isFanSoundscape, soundscapeLoopSeconds, type SoundscapeKey } from '../lib/soundscapeSynth';

const root = path.join(__dirname, '..');
const appSource = readFileSync(path.join(root, 'App.tsx'), 'utf8');
const filesSource = readFileSync(path.join(root, 'lib/soundscapeFiles.ts'), 'utf8');

// Every scene the app lists, minus the ones that play a recording.
const list = appSource.slice(appSource.indexOf('const SOUNDSCAPES'), appSource.indexOf('const BUNDLED_SOUNDSCAPES'));
const listed = [...list.matchAll(/\{ id: '(\w+)'/g)].map(m => m[1] as SoundscapeKey);
const recordings = appSource.slice(appSource.indexOf('const BUNDLED_SOUNDSCAPES'), appSource.indexOf('const SOUNDSCAPE_GAIN'));
const generated = listed.filter(id => !new RegExp(`\\b${id}: require`).test(recordings));

describe('phone loop files', () => {
  it('finds the generated scenes', () => {
    expect(listed).toHaveLength(24);
    expect(generated).toHaveLength(17);
  });

  it.each(generated.flatMap(id => (isFanSoundscape(id) ? [...FAN_SPEEDS] : ['medium' as const])
    .map(speed => [soundscapeSourceKey(id, speed), id] as const)))('%s is present and the right length', (key, id) => {
    expect(filesSource).toContain(`loops/${key}.flac'`);
    const file = path.join(root, 'assets/soundscapes/loops', `${key}.flac`);
    expect(existsSync(file)).toBe(true);
    const head = readFileSync(file).subarray(0, 42);
    expect(head.toString('latin1', 0, 4)).toBe('fLaC');
    // STREAMINFO: 20 bits of rate, 3 of channels, 5 of depth, 36 of length.
    const bits = head.readBigUInt64BE(18);
    expect(Number(bits >> 44n)).toBe(44100);
    expect(Number((bits >> 41n) & 7n) + 1).toBe(2);
    expect(Number(bits & 0xfffffffffn)).toBe(44100 * soundscapeLoopSeconds(id));
  });
});

describe('loop rendering', () => {
  it('joins the end to the start without a jump', () => {
    const steps = soundscapeLoopSteps('brown', 'medium');
    let step = steps.next();
    while (!step.done) step = steps.next();
    const { left } = step.value;
    let typical = 0;
    for (let i = 1; i < left.length; i++) typical = Math.max(typical, Math.abs(left[i] - left[i - 1]));
    expect(Math.abs(left[0] - left[left.length - 1])).toBeLessThanOrEqual(typical);
  });

  it('gives up when a newer sound was asked for', async () => {
    await expect(renderSoundscapeLoop('bowls', 'medium', () => true, 1)).resolves.toBeNull();
  });
});

describe('buildToneWav', () => {
  it.each([[200, 210], [963, 1003], [20, 1500]])('matches a sine at %d and %d Hz', (l, r) => {
    const bytes = buildToneWav(l, r);
    expect(bytes.length).toBe(44 + 44100 * 4);
    const view = new DataView(bytes.buffer);
    let worst = 0;
    for (let i = 0; i < 44100; i++) {
      const t = i / 44100;
      worst = Math.max(worst,
        Math.abs(view.getInt16(44 + i * 4, true) - 0.28 * 32767 * Math.sin(2 * Math.PI * l * t)),
        Math.abs(view.getInt16(46 + i * 4, true) - 0.28 * 32767 * Math.sin(2 * Math.PI * r * t)));
    }
    // Rounding alone is half a step.
    expect(worst).toBeLessThan(0.51);
  });
});
