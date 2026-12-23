// Timers that keep working while the screen is locked.
//
// React Native pauses every setTimeout and setInterval on Android once the
// app leaves the screen, but audio keeps playing from its media service. The
// audio player also keeps reporting its status from a native clock, so each
// report calls tick() here and anything that has come due runs then. In the
// foreground the ordinary timeout wins and nothing changes.
//
// No React Native imports, so the scheduler runs in plain Node tests.

type Task = {
  dueAt: number;
  run: () => void;
  handle: ReturnType<typeof setTimeout>;
};

export type CancelTimer = () => void;

export class AudioClock {
  private tasks = new Set<Task>();

  // Run once after the delay. The returned function cancels it.
  after(delayMs: number, run: () => void): CancelTimer {
    const task: Task = {
      dueAt: Date.now() + delayMs,
      run,
      handle: setTimeout(() => this.fire(task), delayMs),
    };
    this.tasks.add(task);
    return () => this.drop(task);
  }

  // Report progress from 0 to 1 by the wall clock, so a fade ends on time
  // however far apart the steps land.
  ramp(durationMs: number, onProgress: (progress: number) => void, stepMs = 50): Promise<void> {
    const startedAt = Date.now();
    return new Promise(resolve => {
      const step = () => {
        const progress = durationMs <= 0
          ? 1
          : Math.min(1, Math.max(0, (Date.now() - startedAt) / durationMs));
        onProgress(progress);
        if (progress >= 1) resolve();
        else this.after(stepMs, step);
      };
      this.after(stepMs, step);
    });
  }

  // Called by every audio status report, and when the app returns.
  tick() {
    if (this.tasks.size === 0) return;
    const now = Date.now();
    const due = [...this.tasks]
      .filter(task => task.dueAt <= now)
      .sort((a, b) => a.dueAt - b.dueAt);
    // An earlier task may cancel a later one, so fire() checks again.
    due.forEach(task => this.fire(task));
  }

  private fire(task: Task) {
    if (!this.drop(task)) return;
    task.run();
  }

  private drop(task: Task): boolean {
    clearTimeout(task.handle);
    return this.tasks.delete(task);
  }
}

export const audioClock = new AudioClock();
