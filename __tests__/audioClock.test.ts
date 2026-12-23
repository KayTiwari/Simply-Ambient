import { AudioClock } from '../lib/audioClock';

// Android in the background: the wall clock moves, no timeout ever fires.
function advanceWithTimersPaused(ms: number) {
  jest.setSystemTime(Date.now() + ms);
}

describe('AudioClock', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-23T22:00:00Z'));
  });
  afterEach(() => { jest.useRealTimers(); });

  test('runs on the ordinary timer while the app is open', () => {
    const clock = new AudioClock();
    const run = jest.fn();
    clock.after(1000, run);
    jest.advanceTimersByTime(999);
    expect(run).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledTimes(1);
    clock.tick();
    expect(run).toHaveBeenCalledTimes(1);
  });

  test('runs from an audio report when timers are paused', () => {
    const clock = new AudioClock();
    const run = jest.fn();
    clock.after(5 * 60_000, run);
    advanceWithTimersPaused(5 * 60_000 - 1);
    clock.tick();
    expect(run).not.toHaveBeenCalled();
    advanceWithTimersPaused(1);
    clock.tick();
    expect(run).toHaveBeenCalledTimes(1);
    // The paused timeout wakes with the app and must not run it again.
    jest.runAllTimers();
    expect(run).toHaveBeenCalledTimes(1);
  });

  test('a cancelled task never runs, even when an earlier one cancels it mid-tick', () => {
    const clock = new AudioClock();
    const late = jest.fn();
    let cancelLate = () => {};
    clock.after(10, () => cancelLate());
    cancelLate = clock.after(20, late);
    advanceWithTimersPaused(100);
    clock.tick();
    jest.runAllTimers();
    expect(late).not.toHaveBeenCalled();
  });

  test('a chain of steps advances from audio reports alone', () => {
    const clock = new AudioClock();
    const steps: number[] = [];
    const next = (index: number) => {
      steps.push(index);
      if (index < 3) clock.after(600_000, () => next(index + 1));
    };
    next(1);
    for (let i = 0; i < 2; i += 1) {
      advanceWithTimersPaused(600_000);
      clock.tick();
    }
    expect(steps).toEqual([1, 2, 3]);
  });

  test('a fade reaches the end on time from half-second reports', async () => {
    const clock = new AudioClock();
    const seen: number[] = [];
    const done = jest.fn();
    const ramp = clock.ramp(2500, p => { seen.push(p); }).then(done);
    for (let i = 0; i < 5; i += 1) {
      advanceWithTimersPaused(500);
      clock.tick();
    }
    await ramp;
    expect(seen).toEqual([0.2, 0.4, 0.6, 0.8, 1]);
    expect(done).toHaveBeenCalledTimes(1);
  });
});
