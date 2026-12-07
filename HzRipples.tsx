// The rings behind the Hz number in the Session Chamber: three true circles
// that grow outward one after another, like a drop on still water. They rest
// still, move only while a tone plays, and pace themselves from the beat
// (slower for delta, quicker for gamma). They take no touches.

import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet } from 'react-native';

const MAX_BEAT = 40;
const RING_OFFSETS = [0, 1 / 3, 2 / 3];

// One looping phase, 0 to 1. Stopping eases to the nearest end of the loop,
// and both ends draw the same picture, so the rings come to rest in place.
function useCycle(playing: boolean, duration: number, reduceMotion: boolean) {
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      t.stopAnimation();
      t.setValue(0);
      return;
    }
    let alive = true;

    if (!playing) {
      let settle: Animated.CompositeAnimation | null = null;
      t.stopAnimation(current => {
        if (!alive) return;
        const phase = Math.max(0, Math.min(1, current));
        const target = phase >= 0.5 ? 1 : 0;
        const distance = Math.abs(target - phase);
        if (distance < 0.001) {
          t.setValue(0);
          return;
        }
        settle = Animated.timing(t, {
          toValue: target,
          duration: Math.round(620 + distance * 680),
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        });
        settle.start(({ finished }) => {
          if (finished && alive) t.setValue(0);
        });
      });
      return () => {
        alive = false;
        settle?.stop();
      };
    }

    // Relaunch each pass by hand: a looped timing animation can stop after
    // one pass on some native drivers.
    let current: Animated.CompositeAnimation | null = null;
    const run = () => {
      if (!alive) return;
      t.setValue(0);
      current = Animated.timing(t, {
        toValue: 1,
        duration,
        easing: Easing.linear,
        useNativeDriver: true,
      });
      current.start(({ finished }) => {
        current = null;
        if (finished && alive) run();
      });
    };
    run();
    return () => {
      alive = false;
      current?.stop();
    };
  }, [duration, playing, reduceMotion, t]);

  return t;
}

// A ring's outward journey, started `offset` of the way in, so the three
// rings share one loop and follow each other.
function staggered(t: Animated.Value, offset: number, at: (progress: number) => number) {
  const stops: Array<[number, number]> = [];
  for (let i = 0; i <= 24; i++) {
    const x = i / 24;
    stops.push([x, at(x === 1 && offset === 0 ? 1 : (x + offset) % 1)]);
  }
  if (offset > 0) {
    const wrap = 1 - offset;
    stops.push([wrap - 0.0005, at(1)], [wrap, at(0)]);
  }
  stops.sort((a, b) => a[0] - b[0]);
  const unique = stops.filter((stop, i) => i === 0 || stop[0] > stops[i - 1][0]);
  return t.interpolate({
    inputRange: unique.map(stop => stop[0]),
    outputRange: unique.map(stop => stop[1]),
  });
}

// A slow swell for the soft disc under the number, four times per loop.
function swell(t: Animated.Value, from: number, to: number) {
  const turns = 4;
  const steps = 16 * turns;
  const inputRange: number[] = [];
  const outputRange: number[] = [];
  for (let i = 0; i <= steps; i++) {
    inputRange.push(i / steps);
    outputRange.push(from + (to - from) * (1 - Math.cos(2 * Math.PI * (i / steps) * turns)) / 2);
  }
  return t.interpolate({ inputRange, outputRange });
}

const ringOpacity = (p: number) => (p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8) * 0.7;
const ringScale = (p: number) => 0.38 + p * 0.62;

export function HzRipples({
  beatHz,
  accent,
  playing,
}: {
  beatHz: number;
  accent: string;
  playing: boolean;
}) {
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => subscription.remove();
  }, []);

  const beat = Math.max(0, Math.min(MAX_BEAT, beatHz));
  const t = useCycle(playing, Math.round(16000 - (beat / MAX_BEAT) * 12000), reduceMotion);

  return (
    <>
      {RING_OFFSETS.map(offset => (
        <Animated.View
          key={offset}
          style={[
            styles.ring,
            {
              borderColor: accent + 'B3',
              opacity: staggered(t, offset, ringOpacity),
              transform: [{ scale: staggered(t, offset, ringScale) }],
            },
          ]}
        />
      ))}
      <Animated.View
        style={[styles.core, { backgroundColor: accent + '1D', opacity: swell(t, 0.82, 1) }]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', width: 150, height: 150, borderWidth: 1, borderRadius: 75 },
  core: { position: 'absolute', width: 76, height: 76, borderRadius: 38 },
});
