// Renders every generated soundscape to assets/soundscapes/loops as FLAC, so
// phones play a file and never synthesize on the thread that handles taps.
// Needs ffmpeg. Usage: npm run render:soundscapes [key ...]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'assets/soundscapes/loops');
const build = mkdtempSync(path.join(tmpdir(), 'ambient-loops-'));
try {
  execFileSync(process.execPath, [
    path.join(root, 'node_modules/typescript/bin/tsc'), path.join(root, 'lib/soundscapeLoop.ts'),
    '--outDir', build, '--module', 'commonjs', '--target', 'es2020', '--skipLibCheck',
  ], { stdio: 'inherit' });
  const load = createRequire(path.join(build, 'x.js'));
  const { soundscapeLoopSteps, soundscapeSourceKey } = load('./soundscapeLoop.js');
  const { FAN_SPEEDS, isFanSoundscape } = load('./soundscapeSynth.js');
  const KEYS = ['pink', 'brown', 'green', 'breeze', 'night', 'tent', 'underwater', 'cabin', 'train',
    'boxfan', 'ceilingfan', 'deskfan', 'vent', 'dryer', 'purr', 'bowls', 'chimes'];
  const wanted = process.argv.slice(2);
  for (const key of wanted.length ? wanted : KEYS) {
    for (const speed of isFanSoundscape(key) ? FAN_SPEEDS : ['medium']) {
      const steps = soundscapeLoopSteps(key, speed);
      let step = steps.next();
      while (!step.done) step = steps.next();
      const { left, right, sampleRate } = step.value;
      const pcm = new Int16Array(left.length * 2);
      for (let i = 0; i < left.length; i++) {
        pcm[i * 2] = Math.round(left[i] * 32767);
        pcm[i * 2 + 1] = Math.round(right[i] * 32767);
      }
      const file = path.join(out, `${soundscapeSourceKey(key, speed)}.flac`);
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', String(sampleRate), '-ac', '2',
        '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-compression_level', '12', file],
      { input: Buffer.from(pcm.buffer) });
      console.log(path.basename(file), Math.round(statSync(file).size / 1024) + ' KB');
    }
  }
} finally {
  rmSync(build, { recursive: true, force: true });
}
