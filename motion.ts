// Shared motion for scenes and visualizers.
//
// Three habits, used everywhere something moves while sound plays:
//   - Starting gathers speed and stopping coasts, so nothing snaps back to
//     its first frame when a layer is paused.
//   - A continuous turn or drift loops inside the native driver, so there is
//     no hitch at the end of each pass on a phone.
//   - The Reduce Motion setting holds everything still.

import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform } from 'react-native';

export function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => { if (mounted) setReduceMotion(enabled); })
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  return reduceMotion;
}

function timing(v: Animated.Value, toValue: number, duration: number, easing: (x: number) => number) {
  return Animated.timing(v, { toValue, duration, easing, useNativeDriver: true });
}

// The part of a turn left over, always 0 up to 1.
const wrap = (x: number) => x - Math.floor(x);

export type FlowOptions = {
  rampMs?: number;   // time to reach full speed
  coastMs?: number;  // time to come to rest
  // Start each run from 0 in place of where the last one stopped, for a loop
  // that must line up with sound that starts over.
  rewind?: boolean;
};

// An endless turn. One unit is one period, and any whole number looks the
// same, so the value may sit anywhere from -1 to 1 (a fast rotor can start
// lower while it gathers speed). Use it only for pictures that repeat with
// period 1: a wheel, or a wrapping pattern with a spare copy on each side.
export function useFlow(active: boolean, period: number, options: FlowOptions = {}): Animated.Value {
  const { rampMs = 900, coastMs = 1100, rewind = false } = options;
  const v = useRef(new Animated.Value(0)).current;
  const moving = useRef(false);

  useEffect(() => {
    let alive = true;
    let anim: Animated.CompositeAnimation | null = null;

    // Constant speed from x to the end of the turn, then turn after turn.
    const cruise = (x: number) => {
      if (!alive) return;
      v.setValue(x);
      anim = timing(v, 1, Math.max(1, (1 - x) * period), Easing.linear);
      anim.start(({ finished }) => {
        if (!finished || !alive) return;
        v.setValue(0);
        const turn = timing(v, 1, period, Easing.linear);
        if (Platform.OS === 'web') {
          // On the web build Animated.loop around a lone timing stops after
          // one pass, so the next pass is started by hand.
          anim = turn;
          turn.start(({ finished: done }) => { if (done) cruise(0); });
        } else {
          anim = Animated.loop(turn);
          anim.start();
        }
      });
    };

    if (active) {
      v.stopAnimation(current => {
        if (!alive) return;
        if (moving.current) {
          // Already turning: a new period changes the speed in place.
          cruise(wrap(current));
          return;
        }
        moving.current = true;
        const from = rewind ? 0 : wrap(current);
        // Easing in from rest covers half the ground cruising would.
        const ground = rampMs / (2 * period);
        if (ground < 0.001) { cruise(from); return; }
        const start = from - Math.max(0, Math.ceil(from + ground - 1));
        v.setValue(start);
        anim = timing(v, start + ground, rampMs, Easing.in(Easing.quad));
        anim.start(({ finished }) => { if (finished) cruise(start + ground); });
      });
    } else if (moving.current) {
      moving.current = false;
      v.stopAnimation(current => {
        if (!alive) return;
        const ground = coastMs / (2 * period);
        if (ground < 0.001) return;
        const from = wrap(current);
        const start = from - Math.max(0, Math.ceil(from + ground - 1));
        v.setValue(start);
        anim = timing(v, start + ground, coastMs, Easing.out(Easing.quad));
        anim.start();
      });
    }
    // The running animation is left alone here: the next run reads where it
    // is and carries on from there.
    return () => { alive = false; };
  }, [active, period, rampMs, coastMs, rewind, v]);

  useEffect(() => () => { v.stopAnimation(); }, [v]);
  return v;
}

export function useSpin(active: boolean, period: number, options?: FlowOptions) {
  return useFlow(active, period, options).interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
}

export type SeqStep = { to: number; duration: number } | { delay: number };

// A choreographed value, step after step, round and round. Every step eases
// in and out, and stopping eases home to `rest`.
export function useSequence(active: boolean, steps: readonly SeqStep[], rest = 0, lead = 0, settleMs = 1100): Animated.Value {
  const v = useRef(new Animated.Value(rest)).current;
  const stepsRef = useRef(steps);
  stepsRef.current = steps;
  const started = useRef(false);

  useEffect(() => {
    let alive = true;
    let anim: Animated.CompositeAnimation | null = null;
    if (active) {
      started.current = true;
      const run = (i: number) => {
        if (!alive) return;
        const list = stepsRef.current;
        const step = list[i % list.length];
        anim = 'delay' in step
          ? Animated.delay(step.delay)
          : timing(v, step.to, step.duration, Easing.inOut(Easing.sin));
        anim.start(({ finished }) => { if (finished) run((i + 1) % list.length); });
      };
      if (lead > 0) {
        anim = Animated.delay(lead);
        anim.start(({ finished }) => { if (finished) run(0); });
      } else {
        run(0);
      }
    } else if (started.current) {
      started.current = false;
      anim = timing(v, rest, settleMs, Easing.inOut(Easing.sin));
      anim.start();
    }
    return () => { alive = false; anim?.stop(); };
  }, [active, lead, rest, settleMs, v]);
  return v;
}

// There and back, 0 to 1 to 0.
export function useYoyo(active: boolean, duration: number, lead = 0, settleMs = 1100): Animated.Value {
  return useSequence(active, [{ to: 1, duration: duration / 2 }, { to: 0, duration: duration / 2 }], 0, lead, settleMs);
}

// One run from 0 to 1 at a steady pace, a rest, then another. For things that
// arrive and leave (an ember, a bubble) and draw nothing at either end. A run
// under way when the sound stops is left to finish; pair it with usePresence,
// which fades the group out over the same moment.
export function usePass(active: boolean, duration: number, lead = 0, rest = 0): Animated.Value {
  const v = useRef(new Animated.Value(0)).current;
  const activeRef = useRef(active);
  activeRef.current = active;
  const running = useRef(false);
  const mounted = useRef(true);
  const anim = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (!active || running.current) return;
    const run = (wait: number) => {
      running.current = true;
      v.setValue(0);
      const pass = timing(v, 1, duration, Easing.linear);
      anim.current = wait > 0 ? Animated.sequence([Animated.delay(wait), pass]) : pass;
      anim.current.start(({ finished }) => {
        running.current = false;
        if (finished && mounted.current && activeRef.current) run(rest);
      });
    };
    run(lead);
  }, [active, duration, lead, rest, v]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; anim.current?.stop(); };
  }, []);
  return v;
}

// 0 at rest, 1 while playing, easing between the two.
export function usePresence(active: boolean, ms = 900): Animated.Value {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = timing(v, active ? 1 : 0, ms, Easing.inOut(Easing.sin));
    anim.start();
    return () => anim.stop();
  }, [active, ms, v]);
  return v;
}
