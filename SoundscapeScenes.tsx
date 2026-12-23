// Scene art for the soundscape player: filled shapes and gradients in depth
// layers. Four rules: fill rather than outline, nothing at uniform opacity,
// at least two depth layers, and the text and controls stay clear.
//
// While the layer is audibly playing, scenes move: rain falls, swells roll,
// flames lick, bowls ripple when they are struck. Motion gathers when sound
// starts and coasts to rest when it stops (see motion.ts), and Reduce Motion
// holds every scene still. All animation drives plain Animated.View
// transforms and opacity (native driver); nothing animates SVG props, so it
// stays smooth on old Android and on web.
//
// Two frames. Subjects and textures use the stage: the band the player card
// keeps clear above its text, 120 units tall, pinned to the card's right
// edge. A few washes and the falling rain use the cover frame, which fills
// the whole card and may crop at the sides.

import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { LinearGradient as TintGradient } from 'expo-linear-gradient';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { Waveform, type IconProps } from 'phosphor-react-native';
import { DESK_FAN_SWEEP_SECONDS, fanProfile, type FanSpeed } from './lib/soundscapeSynth';
import {
  BOWL_STRIKES,
  CHIME_NOTES,
  CHIME_STRIKES,
  CRAFTED_LOOP_SECONDS,
  DRYER_TURNS,
  PURR_BREATHS,
} from './lib/craftedVoices';
import {
  useFlow,
  usePass,
  usePresence,
  useReduceMotion,
  useSequence,
  useSpin,
  useYoyo,
  type SeqStep,
} from './motion';

type SceneSoundscape = {
  id: string;
  color: string;
  Icon: React.ComponentType<IconProps>;
};

const W = 320;
const H = 120;

function solidAccent(color: string): string {
  return /^#[0-9a-f]{8}$/i.test(color) ? color.slice(0, 7) : color;
}

// Deterministic pseudo-random, so every render composes identically.
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type StopSpec = Array<[number, number]>;

function gradStops(color: string, stops: StopSpec) {
  return stops.map(([offset, opacity], i) => (
    <Stop key={i} offset={String(offset)} stopColor={color} stopOpacity={opacity} />
  ));
}

function VGrad({ id, color, stops }: { id: string; color: string; stops: StopSpec }) {
  return (
    <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      {gradStops(color, stops)}
    </LinearGradient>
  );
}

function HGrad({ id, color, stops }: { id: string; color: string; stops: StopSpec }) {
  return (
    <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
      {gradStops(color, stops)}
    </LinearGradient>
  );
}

function RGrad({ id, color, stops }: { id: string; color: string; stops: StopSpec }) {
  return (
    <RadialGradient id={id}>
      {gradStops(color, stops)}
    </RadialGradient>
  );
}

// ---------------------------------------------------------------------------
// Frames
// ---------------------------------------------------------------------------

function SceneSvg({ vbH = H, children }: { vbH?: number; children: React.ReactNode }) {
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${W} ${vbH}`}
      preserveAspectRatio="xMidYMid slice"
      style={StyleSheet.absoluteFill}
    >
      {children}
    </Svg>
  );
}

// The player card pads its copy down by this much (soundscapeHero.paddingTop
// in MoreView), leaving a band with no text or buttons. The stage fits its
// full 120 units into that band. The scene icon covers stage x 237..295,
// y 18..76; subjects stay left of it.
const STAGE_PX = 104;

// A frame maps stage units to card pixels: px = unit * s + ox. `left` and
// `span` are the card's own left edge and width in stage units, for things
// spread along the whole card.
type Stage = { s: number; ox: number; left: number; span: number };

function stageOf(w: number, h: number): Stage {
  if (!w || !h) return { s: 1, ox: 0, left: 0, span: W };
  const s = Math.min(Math.min(STAGE_PX, h) / H, w / W);
  const ox = w - W * s;
  return { s, ox, left: -ox / s, span: w / s };
}

// A full-card Svg in stage units, so washes can run past the stage to the
// card's edges.
function StageSvg({ w, h, children }: { w: number; h: number; children: React.ReactNode }) {
  if (!w || !h) return null;
  const f = stageOf(w, h);
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox={`${f.left} 0 ${f.span} ${h / f.s}`}
      preserveAspectRatio="none"
      style={StyleSheet.absoluteFill}
    >
      {children}
    </Svg>
  );
}

type ViewStyle = React.ComponentProps<typeof Animated.View>['style'];

// A small standalone Svg pinned to a box in stage units, so one element can
// carry its own native-driver transform.
function StageBox({
  x, y, bw, bh, w, h, style, children,
}: {
  x: number; y: number; bw: number; bh: number; w: number; h: number;
  style?: ViewStyle; children: React.ReactNode;
}) {
  if (!w || !h) return null;
  const f = stageOf(w, h);
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', left: x * f.s + f.ox, top: y * f.s, width: bw * f.s, height: bh * f.s }, style]}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${bw} ${bh}`}>{children}</Svg>
    </Animated.View>
  );
}

// The same, square and placed by its center.
function Sprite({
  cx, cy, size, ...rest
}: {
  cx: number; cy: number; size: number; w: number; h: number; style?: ViewStyle; children: React.ReactNode;
}) {
  return <StageBox x={cx - size / 2} y={cy - size / 2} bw={size} bh={size} {...rest} />;
}

// ---------------------------------------------------------------------------
// Moving layers
// ---------------------------------------------------------------------------

// Rain. The pattern is drawn three times in an oversized cover-frame Svg and
// falls by exactly one card-high period.
function FallingLayer({
  playing, duration, w, h, opacity = 1, defs, render,
}: {
  playing: boolean; duration: number; w: number; h: number; opacity?: number;
  defs: React.ReactNode; render: (yOff: number) => React.ReactNode;
}) {
  const flow = useFlow(playing, duration);
  if (!w || !h) return null;
  const period = H * Math.max(w / W, h / H);
  const translateY = flow.interpolate({ inputRange: [0, 1], outputRange: [0, period] });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', left: 0, right: 0,
        top: -period, height: period * 2 + h,
        opacity, transform: [{ translateY }],
      }}
    >
      <SceneSvg vbH={H * 3}>
        <Defs>{defs}</Defs>
        {render(0)}
        {render(H)}
        {render(H * 2)}
      </SceneSvg>
    </Animated.View>
  );
}

// A band that drifts sideways forever. One tile is `length` stage units wide
// and is repeated past both card edges. The optional lift raises the whole
// band and lets it down again while it travels.
function DriftBand({
  playing, duration, length = W, w, h, direction = -1, opacity = 1, height = 130,
  lift = 0, liftDuration = 7000, liftLead = 0, defs, children,
}: {
  playing: boolean; duration: number; length?: number; w: number; h: number;
  direction?: 1 | -1; opacity?: number; height?: number;
  lift?: number; liftDuration?: number; liftLead?: number;
  defs?: React.ReactNode; children: React.ReactNode;
}) {
  const flow = useFlow(playing, duration);
  const rise = useYoyo(playing && lift !== 0, liftDuration, liftLead);
  if (!w || !h) return null;
  const f = stageOf(w, h);
  const tile = length * f.s;
  const copies = Math.ceil(w / tile) + 2;
  const translateX = flow.interpolate({ inputRange: [0, 1], outputRange: [0, direction * tile] });
  const translateY = rise.interpolate({ inputRange: [0, 1], outputRange: [0, -lift * f.s] });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', top: 0, left: -tile, width: copies * tile, height: height * f.s,
        opacity, transform: [{ translateX }, { translateY }],
      }}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${copies * length} ${height}`} preserveAspectRatio="none">
        <Defs>{defs}</Defs>
        {Array.from({ length: copies }, (_, i) => (
          <G key={i} transform={`translate(${i * length},0)`}>{children}</G>
        ))}
      </Svg>
    </Animated.View>
  );
}

// A stage-wide layer that only breathes in opacity, with an optional sway.
function PulseLayer({
  playing, duration, range, lead = 0, sway = 0, w, h, children,
}: {
  playing: boolean; duration: number; range: [number, number]; lead?: number; sway?: number;
  w: number; h: number; children: React.ReactNode;
}) {
  const yoyo = useYoyo(playing, duration, lead);
  const opacity = yoyo.interpolate({ inputRange: [0, 1], outputRange: range });
  const translateX = yoyo.interpolate({ inputRange: [0, 1], outputRange: [0, sway] });
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity, transform: [{ translateX }] }]}>
      <StageSvg w={w} h={h}>{children}</StageSvg>
    </Animated.View>
  );
}

// A sprite that wanders on a slow open loop: its x and y swings run on
// different clocks. It rests where it was drawn.
type Motion = { xDur: number; yDur: number; lead: number; xAmp: number; yAmp: number };
function WanderSprite({
  playing, cx, cy, size, w, h, motion, opacityRange, children,
}: {
  playing: boolean; cx: number; cy: number; size: number; w: number; h: number;
  motion: Motion; opacityRange: [number, number]; children: React.ReactNode;
}) {
  const { s } = stageOf(w, h);
  const x = useYoyo(playing, motion.xDur, motion.lead);
  const y = useYoyo(playing, motion.yDur, motion.lead * 0.6);
  return (
    <Sprite
      cx={cx} cy={cy} size={size} w={w} h={h}
      style={{
        opacity: y.interpolate({ inputRange: [0, 1], outputRange: opacityRange }),
        transform: [
          { translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, motion.xAmp * s] }) },
          { translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, -motion.yAmp * s] }) },
        ],
      }}
    >
      {children}
    </Sprite>
  );
}

// A star that brightens and dims where it stands.
function StarSprite({
  playing, cx, cy, r, w, h, low, duration, lead,
}: {
  playing: boolean; cx: number; cy: number; r: number; w: number; h: number;
  low: number; duration: number; lead: number;
}) {
  const glow = useYoyo(playing, duration, lead);
  const size = r * 6;
  return (
    <Sprite cx={cx} cy={cy} size={size} w={w} h={h} style={{ opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [low, 1] }) }}>
      <Circle cx={size / 2} cy={size / 2} r={r * 2.6} fill="#ffffff" opacity={0.1} />
      <Circle cx={size / 2} cy={size / 2} r={r} fill="#ffffff" opacity={0.85} />
    </Sprite>
  );
}

// Something small that sets off, travels, and is gone: an ember, a bubble, a
// glint, a leaf. `sway` bends its path to either side on the way.
type Travel = { dx: number; dy: number; sway?: number; swayAxis?: 'x' | 'y'; grow?: [number, number]; turn?: number };
const SWAY_IN = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
const SWAY_OUT = SWAY_IN.map(t => Math.sin(t * Math.PI * 3));
function Traveller({
  playing, x, y, bw, bh, w, h, duration, lead, rest, travel, peak, children,
}: {
  playing: boolean; x: number; y: number; bw: number; bh: number; w: number; h: number;
  duration: number; lead: number; rest: number; travel: Travel; peak: number; children: React.ReactNode;
}) {
  const run = usePass(playing, duration, lead, rest);
  const { s } = stageOf(w, h);
  const { dx, dy, sway = 0, swayAxis = 'x', grow = [1, 1], turn = 0 } = travel;
  const path = (d: number, bend: number) => run.interpolate({
    inputRange: SWAY_IN,
    outputRange: SWAY_IN.map((t, i) => (t * d + SWAY_OUT[i] * bend) * s),
  });
  return (
    <StageBox
      x={x - bw / 2} y={y - bh / 2} bw={bw} bh={bh} w={w} h={h}
      style={{
        opacity: run.interpolate({ inputRange: [0, 0.18, 0.7, 1], outputRange: [0, peak, peak * 0.85, 0] }),
        transform: [
          { translateX: path(dx, swayAxis === 'x' ? sway : 0) },
          { translateY: path(dy, swayAxis === 'y' ? sway : 0) },
          { rotate: run.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${turn}deg`] }) },
          { scale: run.interpolate({ inputRange: [0, 1], outputRange: grow }) },
        ],
      }}
    >
      {children}
    </StageBox>
  );
}

// Fades its contents in with the sound and out again when it stops.
function Present({ playing, children }: { playing: boolean; children: React.ReactNode }) {
  const opacity = usePresence(playing);
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>{children}</Animated.View>;
}

// Turning a box about a point on its middle line, `pivot` stage units below
// its top (negative for above): move the pivot to the center, turn, go back.
function hinge(bh: number, pivot: number, s: number, transform: any[]): any[] {
  const shift = (pivot - bh / 2) * s;
  return [{ translateY: shift }, ...transform, { translateY: -shift }];
}

// ---------------------------------------------------------------------------
// Precomputed compositions (deterministic)
// ---------------------------------------------------------------------------

type Streak = { x: number; y: number; w: number; h: number; o: number };
function makeStreaks(seed: number, count: number, wMin: number, wMax: number, hMin: number, hMax: number, oMin: number, oMax: number, ySpread: number): Streak[] {
  const r = prng(seed);
  // Stratified x placement: one streak per equal column, jittered inside it,
  // so the rain reads evenly across the card.
  return Array.from({ length: count }, (_, i) => ({
    x: 6 + ((i + r()) / count) * 308,
    y: r() * ySpread,
    w: wMin + r() * (wMax - wMin),
    h: hMin + r() * (hMax - hMin),
    o: oMin + r() * (oMax - oMin),
  }));
}
const RAIN_BACK = makeStreaks(7, 34, 0.7, 0.9, 10, 20, 0.2, 0.34, 104);
const RAIN_FRONT = makeStreaks(8, 20, 1.1, 1.5, 18, 32, 0.34, 0.56, 96);
const FAR_RAIN = makeStreaks(19, 34, 0.7, 0.9, 12, 22, 0.34, 0.5, 104);

function rainField(list: Streak[], fill: string) {
  return (yOff: number) => list.map((s, i) => (
    <Rect key={`${yOff}-${i}`} x={s.x} y={s.y + yOff} width={s.w} height={s.h} rx={s.w / 2} fill={fill} opacity={s.o} />
  ));
}
const RAIN_STOPS: StopSpec = [[0, 0], [0.3, 0.35], [0.85, 0.7], [1, 0]];

// Grain for the noise scenes. x is a fraction of the card's width; dots thin
// out toward the text.
type Dot = { x: number; y: number; r: number; o: number };
function makeDots(seed: number, count: number, rMin: number, rMax: number): Dot[] {
  const r = prng(seed);
  return Array.from({ length: count }, () => {
    const y = r() * 122;
    return {
      x: r(), y, r: rMin + r() * (rMax - rMin),
      o: (0.14 + r() * 0.36) * Math.min(1, (126 - y) / 44),
    };
  });
}
const NOISE_WHITE = makeDots(31, 380, 0.45, 1.0);
const NOISE_PINK = makeDots(37, 230, 0.7, 1.7);
const NOISE_GREEN = makeDots(47, 150, 1.0, 2.3);
const NOISE_BROWN = makeDots(41, 90, 1.7, 3.8);

function makeMotion(seed: number, count: number, drift: number): Motion[] {
  const r = prng(seed);
  return Array.from({ length: count }, () => ({
    xDur: 7600 + r() * 5200,
    yDur: 5600 + r() * 3800,
    lead: r() * 2600,
    xAmp: drift * (0.7 + r() * 0.6) * (r() < 0.5 ? -1 : 1),
    yAmp: drift * (0.8 + r() * 0.7),
  }));
}

// A wave line over one tile: up through a crest, down through a trough, with
// matching slopes at the ends so tiles join without a corner.
function waveTop(y: number, a: number, length: number): string {
  const half = length / 2;
  const reach = half * 0.4244;
  const peak = a * 4 / 3;
  return `M0 ${y} C${reach} ${y - peak} ${half - reach} ${y - peak} ${half} ${y} `
    + `C${half + reach} ${y + peak} ${length - reach} ${y + peak} ${length} ${y}`;
}
function waveBody(y: number, a: number, length: number, floor: number): string {
  return `${waveTop(y, a, length)} L${length} ${floor} L0 ${floor} Z`;
}
// The same line given a thickness that swells over the crest.
function ribbonPath(y: number, a: number, th: number, length = W): string {
  const half = length / 2;
  const reach = half * 0.4244;
  const peak = a * 4 / 3;
  const u = y + th;
  return `${waveTop(y, a, length)} L${length} ${u} `
    + `C${length - reach} ${u + peak} ${half + reach} ${u + peak} ${half} ${u} `
    + `C${half - reach} ${u - peak} ${reach} ${u - peak} 0 ${u} Z`;
}

type SceneProps = { color: string; playing: boolean; w: number; h: number };

// ---------------------------------------------------------------------------
// Water and weather
// ---------------------------------------------------------------------------

function RainScene({ color, playing, w, h }: SceneProps) {
  return (
    <>
      <SceneSvg>
        <Defs>
          <RGrad id="rainMist" color={color} stops={[[0, 0.22], [1, 0]]} />
          <RGrad id="rainSheen" color={color} stops={[[0, 0.16], [1, 0]]} />
        </Defs>
        <Ellipse cx={90} cy={122} rx={190} ry={34} fill="url(#rainMist)" />
        <Ellipse cx={230} cy={6} rx={130} ry={52} fill="url(#rainSheen)" />
      </SceneSvg>
      <FallingLayer
        playing={playing} duration={2900} w={w} h={h}
        defs={<VGrad id="rbStreak" color={color} stops={RAIN_STOPS} />}
        render={rainField(RAIN_BACK, 'url(#rbStreak)')}
      />
      <FallingLayer
        playing={playing} duration={1750} w={w} h={h}
        defs={<VGrad id="rfStreak" color={color} stops={RAIN_STOPS} />}
        render={rainField(RAIN_FRONT, 'url(#rfStreak)')}
      />
    </>
  );
}

// Three swells, nearer ones lower, quicker, and brighter. Each rolls past
// and lifts on its own clock, and all of them fade out above the text.
const SWELLS = [
  { y: 58, a: 4.5, length: 230, ms: 21000, top: 0.24, lift: 4, liftMs: 8800, lead: 0 },
  { y: 75, a: 5.5, length: 180, ms: 14500, top: 0.32, lift: 5, liftMs: 7600, lead: 700 },
  { y: 93, a: 6, length: 150, ms: 10500, top: 0.42, lift: 6, liftMs: 6400, lead: 1300 },
];

function OceanScene({ color, playing, w, h }: SceneProps) {
  const f = stageOf(w, h);
  const moonX = f.left + f.span * 0.3;
  return (
    <>
      <StageSvg w={w} h={h}>
        <Defs>
          <RGrad id="oGlow" color="#E7E4FF" stops={[[0, 0.3], [0.35, 0.1], [1, 0]]} />
        </Defs>
        <Ellipse cx={moonX} cy={48} rx={110} ry={46} fill="url(#oGlow)" />
      </StageSvg>
      {SWELLS.map((b, i) => (
        <DriftBand
          key={i} playing={playing} duration={b.ms} length={b.length} w={w} h={h} height={140}
          lift={b.lift} liftDuration={b.liftMs} liftLead={b.lead}
          defs={(
            <>
              <VGrad id={`oBody${i}`} color={color} stops={[[0, b.top], [0.55, b.top * 0.4], [1, 0]]} />
              <HGrad id={`oCrest${i}`} color="#ffffff" stops={[[0, 0], [0.12, 0.05], [0.25, 0.4], [0.4, 0.08], [0.5, 0], [1, 0]]} />
            </>
          )}
        >
          <Path d={waveBody(b.y, b.a, b.length, 130)} fill={`url(#oBody${i})`} />
          <Path d={ribbonPath(b.y, b.a, 1.1 + i * 0.25, b.length)} fill={`url(#oCrest${i})`} />
        </DriftBand>
      ))}
    </>
  );
}

const STREAM_BANDS = [
  { y: 60, a: 5, th: 12, length: 280, ms: 13000, lift: 1.6, liftMs: 7400, stops: [[0, 0.05], [0.25, 0.26], [0.55, 0.1], [0.8, 0.22], [1, 0.05]] as StopSpec },
  { y: 74, a: 6, th: 16, length: 240, ms: 8600, lift: 2.2, liftMs: 6200, stops: [[0, 0.08], [0.2, 0.32], [0.5, 0.12], [0.75, 0.34], [1, 0.08]] as StopSpec },
  { y: 92, a: 4, th: 10, length: 200, ms: 6400, lift: 1.4, liftMs: 5400, stops: [[0, 0.04], [0.3, 0.24], [0.6, 0.08], [0.85, 0.2], [1, 0.04]] as StopSpec },
];
// Stones sit in the water at fixed fractions of the card's width.
const STREAM_STONES = [
  { at: 0.16, y: 101, rx: 15, ry: 6 }, { at: 0.235, y: 105, rx: 9, ry: 4 },
  { at: 0.66, y: 103, rx: 17, ry: 6.5 }, { at: 0.9, y: 99, rx: 12, ry: 5 },
];
// Glints ride the current, longer than they are tall, each on its own clock.
const STREAM_GLINTS = (() => {
  const r = prng(6);
  return Array.from({ length: 7 }, (_, i) => ({
    at: 0.2 + ((i + r()) / 7) * 0.8, y: 62 + r() * 32, len: 5 + r() * 6,
    run: 58 + r() * 50, ms: 3000 + r() * 1800, lead: r() * 2800, rest: 500 + r() * 1700,
  }));
})();

function StreamScene({ color, playing, w, h }: SceneProps) {
  const f = stageOf(w, h);
  return (
    <>
      <StageSvg w={w} h={h}>
        <Defs><VGrad id="sBed" color={color} stops={[[0, 0], [0.35, 0.16], [0.7, 0.1], [1, 0]]} /></Defs>
        <Rect x={f.left} y={44} width={f.span} height={78} fill="url(#sBed)" />
      </StageSvg>
      {STREAM_BANDS.map((b, i) => (
        <DriftBand
          key={i} playing={playing} duration={b.ms} length={b.length} w={w} h={h}
          lift={b.lift} liftDuration={b.liftMs}
          defs={<HGrad id={`sFlow${i}`} color={color} stops={b.stops} />}
        >
          <Path d={ribbonPath(b.y, b.a, b.th, b.length)} fill={`url(#sFlow${i})`} />
        </DriftBand>
      ))}
      <StageSvg w={w} h={h}>
        <Defs><VGrad id="sStone" color={color} stops={[[0, 0.62], [0.5, 0.26], [1, 0.05]]} /></Defs>
        {STREAM_STONES.map((p, i) => (
          <Ellipse key={i} cx={f.left + f.span * p.at} cy={p.y} rx={p.rx} ry={p.ry} fill="url(#sStone)" />
        ))}
      </StageSvg>
      <Present playing={playing}>
        {STREAM_GLINTS.map((g, i) => (
          <Traveller
            key={i} playing={playing} x={f.left + f.span * g.at} y={g.y} bw={g.len} bh={2} w={w} h={h}
            duration={g.ms} lead={g.lead} rest={g.rest} peak={0.75}
            travel={{ dx: -g.run, dy: 0, sway: 1.6, swayAxis: 'y' }}
          >
            <Ellipse cx={g.len / 2} cy={1} rx={g.len / 2} ry={0.8} fill="#ffffff" />
          </Traveller>
        ))}
      </Present>
    </>
  );
}

// A cloud bank as one soft-bottomed shape, 150 units wide.
const CLOUD = 'M10 46 C-4 45 -3 28 12 27 C12 13 31 8 41 17 C47 3 72 1 80 15 C90 8 107 13 108 25 '
  + 'C122 20 136 28 134 38 C146 38 148 46 138 47 Z';
const THUNDER_CLOUDS = [
  { at: 0.02, y: 6, scale: 1.15, o: 0.3, ms: 26000, sway: 12 },
  { at: 0.35, y: 0, scale: 1.3, o: 0.34, ms: 31000, sway: -14 },
  { at: 0.7, y: 10, scale: 1.05, o: 0.26, ms: 28000, sway: 10 },
];
// Sheet lightning: a long dark hold, a swell of light, a fainter one behind
// it, and a slow fade. Two glows on different clocks never quite repeat.
const LIGHTNING_NEAR: SeqStep[] = [
  { delay: 3400 }, { to: 1, duration: 300 }, { to: 0.35, duration: 420 }, { to: 0.75, duration: 280 }, { to: 0, duration: 1300 }, { delay: 5200 },
];
const LIGHTNING_FAR: SeqStep[] = [
  { delay: 7600 }, { to: 0.8, duration: 380 }, { to: 0, duration: 1500 }, { delay: 6100 },
];

function ThunderCloud({ playing, w, h, c, id }: { playing: boolean; w: number; h: number; c: typeof THUNDER_CLOUDS[number]; id: string }) {
  const { s, left, span } = stageOf(w, h);
  const drift = useYoyo(playing, c.ms);
  return (
    <StageBox
      x={left + span * c.at} y={c.y} bw={150 * c.scale} bh={52 * c.scale} w={w} h={h}
      style={{ transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [0, c.sway * s] }) }] }}
    >
      <Defs><VGrad id={id} color="#A9B6D6" stops={[[0, c.o], [0.45, c.o * 0.6], [0.86, 0], [1, 0]]} /></Defs>
      <Path d={CLOUD} fill={`url(#${id})`} transform={`scale(${c.scale})`} />
    </StageBox>
  );
}

function ThunderScene({ color, playing, w, h }: SceneProps) {
  const near = useSequence(playing, LIGHTNING_NEAR);
  const far = useSequence(playing, LIGHTNING_FAR);
  return (
    <>
      <FallingLayer
        playing={playing} duration={2600} w={w} h={h} opacity={0.75}
        defs={<VGrad id="tStreak" color={color} stops={RAIN_STOPS} />}
        render={rainField(FAR_RAIN, 'url(#tStreak)')}
      />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: far }]}>
        <StageSvg w={w} h={h}>
          <Defs><RGrad id="tFar" color="#C9D3F2" stops={[[0, 0.5], [0.5, 0.16], [1, 0]]} /></Defs>
          <Ellipse cx={-6} cy={44} rx={84} ry={40} fill="url(#tFar)" />
        </StageSvg>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: near }]}>
        <StageSvg w={w} h={h}>
          <Defs><RGrad id="tNear" color="#E4EAFB" stops={[[0, 0.62], [0.45, 0.2], [1, 0]]} /></Defs>
          <Ellipse cx={150} cy={46} rx={118} ry={50} fill="url(#tNear)" />
        </StageSvg>
      </Animated.View>
      {THUNDER_CLOUDS.map((c, i) => (
        <ThunderCloud key={i} id={`tCloud${i}`} playing={playing} w={w} h={h} c={c} />
      ))}
    </>
  );
}

const TENT = { x: 94, y: 20, bw: 136, bh: 90 };
// Drops meeting the canvas: points down the two slopes, left and right.
const TENT_TAPS = [
  { t: 0.22, side: -1, ms: 900, lead: 200, rest: 900 }, { t: 0.46, side: 1, ms: 980, lead: 900, rest: 700 },
  { t: 0.68, side: -1, ms: 860, lead: 1500, rest: 1100 }, { t: 0.3, side: 1, ms: 920, lead: 1900, rest: 1300 },
  { t: 0.82, side: 1, ms: 900, lead: 500, rest: 1500 }, { t: 0.5, side: -1, ms: 960, lead: 2400, rest: 1000 },
];

function TentScene({ color, playing, w, h }: SceneProps) {
  const lamp = useSequence(playing, [
    { to: 1, duration: 1700 }, { to: 0.55, duration: 1300 }, { to: 0.85, duration: 1100 }, { to: 0.3, duration: 1900 },
  ], 0.4);
  const cx = TENT.bw / 2;
  return (
    <>
      <FallingLayer
        playing={playing} duration={2300} w={w} h={h} opacity={0.8}
        defs={<VGrad id="ttStreak" color="#C8D3DE" stops={RAIN_STOPS} />}
        render={rainField(RAIN_BACK, 'url(#ttStreak)')}
      />
      <StageBox x={TENT.x} y={TENT.y} bw={TENT.bw} bh={TENT.bh} w={w} h={h}>
        <Defs>
          <HGrad id="ttLeft" color={color} stops={[[0, 0.32], [1, 0.6]]} />
          <HGrad id="ttRight" color={color} stops={[[0, 0.44], [1, 0.2]]} />
          <RGrad id="ttGround" color="#000000" stops={[[0, 0.34], [1, 0]]} />
        </Defs>
        <Ellipse cx={cx} cy={85} rx={68} ry={5} fill="url(#ttGround)" />
        {/* An opaque backing keeps the rain behind the canvas. */}
        <Path d={`M${cx} 6 L${TENT.bw - 6} 84 L6 84 Z`} fill="#33343F" />
        <Path d={`M${cx} 6 C${cx - 14} 34 26 66 6 84 L${cx} 84 Z`} fill="url(#ttLeft)" />
        <Path d={`M${cx} 6 C${cx + 14} 34 ${TENT.bw - 26} 66 ${TENT.bw - 6} 84 L${cx} 84 Z`} fill="url(#ttRight)" />
      </StageBox>
      <StageBox
        x={TENT.x} y={TENT.y} bw={TENT.bw} bh={TENT.bh} w={w} h={h}
        style={{ opacity: lamp.interpolate({ inputRange: [0, 1], outputRange: [0.62, 1] }) }}
      >
        <Defs>
          <VGrad id="ttDoor" color="#F4D79A" stops={[[0, 0.25], [0.7, 0.85], [1, 0.95]]} />
          <RGrad id="ttSpill" color="#F4D79A" stops={[[0, 0.42], [1, 0]]} />
        </Defs>
        <Ellipse cx={cx} cy={66} rx={56} ry={36} fill="url(#ttSpill)" />
        <Path d={`M${cx} 28 C${cx + 4} 50 ${cx + 11} 70 ${cx + 17} 84 L${cx - 17} 84 C${cx - 11} 70 ${cx - 4} 50 ${cx} 28 Z`} fill="url(#ttDoor)" />
      </StageBox>
      <Present playing={playing}>
        {TENT_TAPS.map((tap, i) => (
          <Traveller
            key={i} playing={playing}
            x={TENT.x + cx + tap.side * tap.t * 60} y={TENT.y + 7 + tap.t * 72}
            bw={9} bh={3.4} w={w} h={h} duration={tap.ms} lead={tap.lead} rest={tap.rest} peak={0.75}
            travel={{ dx: tap.side * 1.5, dy: -2.5, grow: [0.3, 1.25] }}
          >
            <Ellipse cx={4.5} cy={1.7} rx={4.2} ry={1.3} fill="#E9F0F6" opacity={0.75} />
          </Traveller>
        ))}
      </Present>
    </>
  );
}

const SEA_BUBBLES = (() => {
  const r = prng(61);
  return Array.from({ length: 11 }, (_, i) => ({
    at: 0.05 + ((i + r()) / 11) * 0.72, r: 1.3 + r() * 2.6, rise: 66 + r() * 30,
    ms: 5200 + r() * 3600, lead: r() * 5200, rest: 300 + r() * 2200, sway: 2 + r() * 3,
  }));
})();
const SEA_SHAFTS = [
  { at: 0.14, w: 34, lean: -30, o: 0.26, ms: 9200, lead: 0, sway: 7 },
  { at: 0.36, w: 52, lean: -34, o: 0.2, ms: 11800, lead: 900, sway: -8 },
  { at: 0.62, w: 40, lean: -30, o: 0.24, ms: 10400, lead: 1700, sway: 6 },
  { at: 0.86, w: 58, lean: -36, o: 0.16, ms: 13000, lead: 400, sway: -7 },
];
// Weed rooted below the band, each frond leaning on its own slow clock.
const SEA_WEED = [
  { at: 0.055, height: 58, ms: 8200, lead: 0, lean: 5 }, { at: 0.095, height: 42, ms: 7000, lead: 600, lean: 6 },
  { at: 0.6, height: 48, ms: 8800, lead: 300, lean: -5 }, { at: 0.64, height: 64, ms: 9600, lead: 1100, lean: -4 },
];

function Frond({ playing, color, w, h, x, weed, id }: { playing: boolean; color: string; w: number; h: number; x: number; weed: typeof SEA_WEED[number]; id: string }) {
  const { s } = stageOf(w, h);
  const lean = useYoyo(playing, weed.ms, weed.lead);
  const rotate = lean.interpolate({ inputRange: [0, 1], outputRange: [`${-weed.lean}deg`, `${weed.lean}deg`] });
  const bh = weed.height;
  return (
    <StageBox x={x - 9} y={118 - bh} bw={18} bh={bh} w={w} h={h} style={{ transform: hinge(bh, bh, s, [{ rotate }]) }}>
      <Defs><VGrad id={id} color={color} stops={[[0, 0.5], [0.7, 0.26], [1, 0]]} /></Defs>
      <Path d={`M9 ${bh} C2 ${bh * 0.72} 14 ${bh * 0.5} 7 ${bh * 0.26} C6 ${bh * 0.14} 9 ${bh * 0.05} 11 0 C12 ${bh * 0.12} 13 ${bh * 0.2} 12 ${bh * 0.3} C18 ${bh * 0.52} 7 ${bh * 0.74} 13 ${bh} Z`} fill={`url(#${id})`} />
    </StageBox>
  );
}

function UnderwaterScene({ color, playing, w, h }: SceneProps) {
  const f = stageOf(w, h);
  return (
    <>
      <StageSvg w={w} h={h}>
        <Defs><VGrad id="uSurface" color="#BFE3F5" stops={[[0, 0.26], [0.4, 0.07], [1, 0]]} /></Defs>
        <Rect x={f.left} y={0} width={f.span} height={96} fill="url(#uSurface)" />
      </StageSvg>
      {SEA_SHAFTS.map((b, i) => {
        const x = f.left + f.span * b.at;
        return (
          <PulseLayer key={i} playing={playing} duration={b.ms} lead={b.lead} range={[0.45, 1]} sway={b.sway} w={w} h={h}>
            <Defs><VGrad id={`uShaft${i}`} color="#CDEBFA" stops={[[0, b.o], [1, 0]]} /></Defs>
            <Path d={`M${x} 0 L${x + b.w * 0.55} 0 L${x + b.w + b.lean} 112 L${x + b.lean - b.w * 0.3} 112 Z`} fill={`url(#uShaft${i})`} />
          </PulseLayer>
        );
      })}
      <DriftBand
        playing={playing} duration={16000} length={120} w={w} h={h} height={20} lift={1.2} liftDuration={5200}
        defs={<HGrad id="uCaustic" color="#ffffff" stops={[[0, 0.02], [0.25, 0.32], [0.5, 0.04], [0.75, 0.2], [1, 0.02]]} />}
      >
        <Path d={ribbonPath(6, 1.8, 1.2, 120)} fill="url(#uCaustic)" />
      </DriftBand>
      {SEA_WEED.map((weed, i) => (
        <Frond key={i} id={`uWeed${i}`} playing={playing} color={color} w={w} h={h} x={f.left + f.span * weed.at} weed={weed} />
      ))}
      <Present playing={playing}>
        {SEA_BUBBLES.map((b, i) => {
          const size = b.r * 2 + 1.4;
          const c = size / 2;
          return (
            <Traveller
              key={i} playing={playing} x={f.left + f.span * b.at} y={108} bw={size} bh={size} w={w} h={h}
              duration={b.ms} lead={b.lead} rest={b.rest} peak={0.9}
              travel={{ dx: 0, dy: -b.rise, sway: b.sway, grow: [0.65, 1.2] }}
            >
              <Circle cx={c} cy={c} r={b.r} fill="#D8F0FB" opacity={0.26} />
              <Circle cx={c} cy={c} r={b.r} stroke="#E9F7FD" strokeWidth={0.6} strokeOpacity={0.6} fill="none" />
              <Circle cx={c - b.r * 0.35} cy={c - b.r * 0.38} r={b.r * 0.24} fill="#ffffff" opacity={0.9} />
            </Traveller>
          );
        })}
      </Present>
    </>
  );
}

// ---------------------------------------------------------------------------
// Land and air
// ---------------------------------------------------------------------------

// Light through leaves: soft discs that drift a little and brighten. x is a
// fraction of the card's width.
const FOREST_DAPPLE = (() => {
  const r = prng(11);
  return Array.from({ length: 12 }, (_, i) => ({ at: ((i + r()) / 12), y: 10 + r() * 66, r: 6 + r() * 11, o: 0.24 + r() * 0.2 }));
})();
const DAPPLE_MOTION = makeMotion(111, FOREST_DAPPLE.length, 6);
const FOREST_SHAFTS = [
  { at: 0.2, w: 30, o: 0.18, ms: 11000, lead: 0 },
  { at: 0.45, w: 44, o: 0.15, ms: 13500, lead: 1400 },
  { at: 0.68, w: 26, o: 0.17, ms: 9800, lead: 700 },
];
const FOREST_TRUNKS = [
  { at: 0.06, top: 5, foot: 10, o: 0.5 }, { at: 0.33, top: 2.4, foot: 5, o: 0.26 },
  { at: 0.56, top: 3.6, foot: 7.5, o: 0.4 }, { at: 0.955, top: 5, foot: 11, o: 0.42 },
];
const FOREST_LEAVES = [
  { at: 0.2, y: 4, dx: 26, dy: 92, ms: 9800, lead: 1800, rest: 5200, turn: 210 },
  { at: 0.48, y: 0, dx: -20, dy: 96, ms: 11200, lead: 6200, rest: 4200, turn: -240 },
];

function ForestScene({ color, playing, w, h }: SceneProps) {
  const f = stageOf(w, h);
  const at = (x: number) => f.left + f.span * x;
  return (
    <>
      {FOREST_SHAFTS.map((b, i) => (
        <PulseLayer key={i} playing={playing} duration={b.ms} lead={b.lead} range={[0.35, 1]} w={w} h={h}>
          <Defs><VGrad id={`fShaft${i}`} color="#E7F0C8" stops={[[0, b.o], [1, 0]]} /></Defs>
          <Path d={`M${at(b.at) + 24} 0 L${at(b.at) + 24 + b.w} 0 L${at(b.at) + b.w - 14} 116 L${at(b.at) - 30} 116 Z`} fill={`url(#fShaft${i})`} />
        </PulseLayer>
      ))}
      <StageSvg w={w} h={h}>
        <Defs>
          <VGrad id="fTrunk" color={color} stops={[[0, 0.5], [0.6, 0.3], [1, 0]]} />
          <RGrad id="fCanopy" color={color} stops={[[0, 0.3], [1, 0]]} />
        </Defs>
        <Ellipse cx={at(0.1)} cy={-6} rx={90} ry={30} fill="url(#fCanopy)" />
        <Ellipse cx={at(0.58)} cy={-10} rx={120} ry={34} fill="url(#fCanopy)" />
        {FOREST_TRUNKS.map((t, i) => (
          <Path
            key={i} opacity={t.o} fill="url(#fTrunk)"
            d={`M${at(t.at) - t.top} 0 L${at(t.at) + t.top} 0 C${at(t.at) + t.top} 70 ${at(t.at) + t.top} 96 ${at(t.at) + t.foot} 120 L${at(t.at) - t.foot} 120 C${at(t.at) - t.top} 96 ${at(t.at) - t.top} 70 ${at(t.at) - t.top} 0 Z`}
          />
        ))}
      </StageSvg>
      {FOREST_DAPPLE.map((d, i) => (
        <WanderSprite
          key={i} playing={playing} cx={at(d.at)} cy={d.y} size={d.r * 2}
          w={w} h={h} motion={DAPPLE_MOTION[i]} opacityRange={[0.5, 1]}
        >
          <Defs><RGrad id={`fDap${i}`} color="#D6E8B4" stops={[[0, d.o], [0.5, d.o * 0.45], [1, 0]]} /></Defs>
          <Circle cx={d.r} cy={d.r} r={d.r} fill={`url(#fDap${i})`} />
        </WanderSprite>
      ))}
      <Present playing={playing}>
        {FOREST_LEAVES.map((l, i) => (
          <Traveller
            key={i} playing={playing} x={at(l.at)} y={l.y} bw={9} bh={5} w={w} h={h}
            duration={l.ms} lead={l.lead} rest={l.rest} peak={0.8}
            travel={{ dx: l.dx, dy: l.dy, sway: 9, turn: l.turn }}
          >
            <Path d="M0 2.5 C2 -0.4 6.5 -0.2 9 2.5 C6.5 5.2 2 5.4 0 2.5 Z" fill="#C9DDA0" />
          </Traveller>
        ))}
      </Present>
    </>
  );
}

const BREEZE_RIBBONS = [
  { y: 24, a: 7, th: 5, o: 0.85, ms: 11000, lift: 4, liftMs: 6200, length: 320 },
  { y: 54, a: 8, th: 6.5, o: 0.7, ms: 14500, lift: 3, liftMs: 7800, length: 300 },
  { y: 84, a: 5, th: 4, o: 0.5, ms: 18500, lift: 2.5, liftMs: 9200, length: 340 },
];
// Seeds carried along on the wind, left to right.
const BREEZE_SEEDS = (() => {
  const r = prng(13);
  return Array.from({ length: 7 }, (_, i) => ({
    at: -0.04 + ((i + r()) / 7) * 0.62, y: 16 + r() * 72, r: 0.8 + r() * 0.8,
    dx: 120 + r() * 70, dy: -10 + r() * 16, ms: 6400 + r() * 3600, lead: r() * 5000, rest: 200 + r() * 1800, sway: 4 + r() * 5,
  }));
})();

function BreezeScene({ color, playing, w, h }: SceneProps) {
  const f = stageOf(w, h);
  return (
    <>
      {BREEZE_RIBBONS.map((rb, i) => (
        <DriftBand
          key={i} playing={playing} duration={rb.ms} length={rb.length} w={w} h={h} direction={1}
          opacity={rb.o} lift={rb.lift} liftDuration={rb.liftMs}
          defs={<HGrad id={`bRib${i}`} color={color} stops={[[0, 0], [0.3, 0.42], [0.62, 0.24], [0.9, 0], [1, 0]]} />}
        >
          <Path d={ribbonPath(rb.y, rb.a, rb.th, rb.length)} fill={`url(#bRib${i})`} />
        </DriftBand>
      ))}
      <Present playing={playing}>
        {BREEZE_SEEDS.map((m, i) => {
          const size = m.r * 6;
          return (
            <Traveller
              key={i} playing={playing} x={f.left + f.span * m.at} y={m.y} bw={size} bh={size} w={w} h={h}
              duration={m.ms} lead={m.lead} rest={m.rest} peak={0.85}
              travel={{ dx: m.dx, dy: m.dy, sway: m.sway, swayAxis: 'y' }}
            >
              <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={color} opacity={0.14} />
              <Circle cx={size / 2} cy={size / 2} r={m.r} fill="#EAF6F1" opacity={0.8} />
            </Traveller>
          );
        })}
      </Present>
    </>
  );
}

// A crescent: a disc of radius 22 with a 17.5 disc, set 8 to the right, cut
// out of it. The two arcs meet at the horns, where the circles cross.
const NIGHT_MOON = (() => {
  const x = 192;
  const y = 50;
  const outer = 22;
  const inner = 17.5;
  const shift = 8;
  const hornX = (outer * outer - inner * inner + shift * shift) / (2 * shift);
  const hornY = Math.sqrt(outer * outer - hornX * hornX);
  return {
    x,
    y,
    d: `M${x + hornX} ${y - hornY} A${outer} ${outer} 0 1 0 ${x + hornX} ${y + hornY} A${inner} ${inner} 0 1 1 ${x + hornX} ${y - hornY} Z`,
  };
})();
// Stars keep to the open sky: x is a fraction of the way from the card's left
// edge to the moon's halo, so none lands on the moon or under the icon.
const NIGHT_STARS = (() => {
  const r = prng(17);
  return Array.from({ length: 13 }, (_, i) => ({
    at: 0.03 + ((i + r() * 0.9) / 13) * 0.94, y: 8 + ((i * 5 + 2) % 13) / 13 * 66 + r() * 5,
    r: 0.65 + r() * 0.65, low: 0.25 + r() * 0.3, ms: 4200 + r() * 4600, lead: r() * 3600,
  }));
})();
const NIGHT_FLIES = (() => {
  const r = prng(18);
  return Array.from({ length: 5 }, (_, i) => ({ at: 0.06 + ((i + r()) / 5) * 0.66, y: 88 + r() * 16 }));
})();
const FLY_MOTION = makeMotion(117, NIGHT_FLIES.length, 11);

function NightScene({ color, playing, w, h }: SceneProps) {
  const f = stageOf(w, h);
  const sky = NIGHT_MOON.x - 34 - f.left;
  return (
    <>
      <StageSvg w={w} h={h}>
        <Defs>
          <VGrad id="nSky" color={color} stops={[[0, 0.2], [1, 0]]} />
          <VGrad id="nHill" color="#15142B" stops={[[0, 0.55], [1, 0]]} />
          <VGrad id="nHillFar" color="#1D1B38" stops={[[0, 0.42], [1, 0]]} />
        </Defs>
        <Rect x={f.left} y={0} width={f.span} height={110} fill="url(#nSky)" />
        <Path d={`M${f.left} 96 C${f.left + f.span * 0.2} 78 ${f.left + f.span * 0.42} 80 ${f.left + f.span * 0.6} 92 S${f.left + f.span * 0.9} 100 ${f.left + f.span} 84 V132 H${f.left} Z`} fill="url(#nHillFar)" />
        <Path d={`M${f.left} 108 C${f.left + f.span * 0.25} 104 ${f.left + f.span * 0.4} 92 ${f.left + f.span * 0.66} 100 S${f.left + f.span * 0.94} 108 ${f.left + f.span} 98 V136 H${f.left} Z`} fill="url(#nHill)" />
      </StageSvg>
      <PulseLayer playing={playing} duration={11000} range={[0.7, 1]} w={w} h={h}>
        <Defs><RGrad id="nHalo" color={color} stops={[[0, 0.42], [1, 0]]} /></Defs>
        <Circle cx={NIGHT_MOON.x} cy={NIGHT_MOON.y} r={44} fill="url(#nHalo)" />
      </PulseLayer>
      <StageSvg w={w} h={h}>
        <Path d={NIGHT_MOON.d} fill="#D9D2F4" opacity={0.92} />
      </StageSvg>
      {NIGHT_STARS.map((s, i) => (
        <StarSprite key={i} playing={playing} cx={f.left + sky * s.at} cy={s.y} r={s.r} w={w} h={h} low={s.low} duration={s.ms} lead={s.lead} />
      ))}
      {NIGHT_FLIES.map((fly, i) => (
        <WanderSprite
          key={i} playing={playing} cx={f.left + f.span * fly.at} cy={fly.y} size={12}
          w={w} h={h} motion={FLY_MOTION[i]} opacityRange={[0.12, 1]}
        >
          <Defs><RGrad id={`nFly${i}`} color="#F0D88C" stops={[[0, 0.6], [0.4, 0.2], [1, 0]]} /></Defs>
          <Circle cx={6} cy={6} r={6} fill={`url(#nFly${i})`} />
          <Circle cx={6} cy={6} r={1.1} fill="#FBF0C4" />
        </WanderSprite>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Fire
// ---------------------------------------------------------------------------

const HEARTH = { x: 164, y: 104 };
// Tongues of flame, outer to inner. Each breathes taller and shorter and
// leans on its own uneven clock, so the fire never repeats in step.
type Tongue = {
  dx: number; bw: number; bh: number; tint: string; o: number; id: string; lean: number;
  steps: SeqStep[];
};
const lick = (...pairs: number[]): SeqStep[] => {
  const out: SeqStep[] = [];
  for (let i = 0; i < pairs.length; i += 2) out.push({ to: pairs[i], duration: pairs[i + 1] });
  return out;
};
const TONGUES: Tongue[] = [
  { id: 'a', dx: -20, bw: 30, bh: 48, tint: '#D9774A', o: 0.6, lean: 5, steps: lick(0.9, 620, 0.25, 540, 0.7, 480, 0, 700) },
  { id: 'b', dx: 20, bw: 32, bh: 54, tint: '#DE8450', o: 0.6, lean: -5, steps: lick(0.6, 520, 0.1, 640, 1, 580, 0.35, 460) },
  { id: 'c', dx: 0, bw: 44, bh: 78, tint: '#E9A060', o: 0.72, lean: 4, steps: lick(1, 700, 0.4, 560, 0.8, 500, 0.05, 760) },
  { id: 'd', dx: -7, bw: 26, bh: 50, tint: '#F5C988', o: 0.8, lean: -6, steps: lick(0.8, 460, 0.2, 520, 1, 560, 0.3, 480) },
  { id: 'e', dx: 6, bw: 20, bh: 36, tint: '#FCE8BD', o: 0.9, lean: 5, steps: lick(0.7, 420, 0.15, 500, 0.95, 460, 0, 540) },
];
const EMBERS = (() => {
  const r = prng(9);
  return Array.from({ length: 9 }, (_, i) => ({
    dx: -26 + r() * 52, r: 0.8 + r() * 1.1, rise: 62 + r() * 28, drift: -26 + r() * 42,
    ms: 3000 + r() * 2400, lead: (i / 9) * 4200 + r() * 500, rest: 200 + r() * 1800, sway: 2.5 + r() * 4,
  }));
})();

function FlameTongue({ playing, w, h, t }: { playing: boolean; w: number; h: number; t: Tongue }) {
  const { s } = stageOf(w, h);
  const v = useSequence(playing, t.steps, 0.3);
  const { bw, bh } = t;
  const scaleY = v.interpolate({ inputRange: [0, 1], outputRange: [0.74, 1.04] });
  const scaleX = v.interpolate({ inputRange: [0, 1], outputRange: [1.06, 0.92] });
  const rotate = v.interpolate({ inputRange: [0, 1], outputRange: [`${-t.lean}deg`, `${t.lean}deg`] });
  return (
    <StageBox
      x={HEARTH.x + t.dx - bw / 2} y={HEARTH.y - bh} bw={bw} bh={bh} w={w} h={h}
      style={{ opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.78, 1] }), transform: hinge(bh, bh, s, [{ rotate }, { scaleX }, { scaleY }]) }}
    >
      <Defs><VGrad id={`hTongue${t.id}`} color={t.tint} stops={[[0, 0], [0.4, t.o * 0.6], [0.8, t.o], [1, t.o * 0.35]]} /></Defs>
      <G transform={`scale(${bw / 40},${bh / 60})`}>
        <Path d="M20 60 C7 60 2 48 6 37 C9 28 16 22 17 2 C23 10 26 16 27 23 C29 20 30 17 30 14 C35 23 38 31 37 41 C36 53 31 60 20 60 Z" fill={`url(#hTongue${t.id})`} />
      </G>
    </StageBox>
  );
}

function FireScene({ color, playing, w, h }: SceneProps) {
  return (
    <>
      <StageSvg w={w} h={h}>
        <Defs><RGrad id="hRoom" color={color} stops={[[0, 0.42], [0.5, 0.14], [1, 0]]} /></Defs>
        <Ellipse cx={HEARTH.x} cy={78} rx={190} ry={86} fill="url(#hRoom)" />
      </StageSvg>
      <FireGlow playing={playing} w={w} h={h} />
      <StageBox x={HEARTH.x - 52} y={HEARTH.y - 10} bw={104} bh={24} w={w} h={h}>
        <Defs>
          <VGrad id="hLog" color="#6A3F2C" stops={[[0, 0.95], [1, 0.55]]} />
          <RGrad id="hCoals" color="#F6A35C" stops={[[0, 0.8], [1, 0]]} />
        </Defs>
        <G transform="rotate(8 52 14)"><Rect x={12} y={9} width={80} height={9} rx={4.5} fill="url(#hLog)" /></G>
        <G transform="rotate(-9 52 14)"><Rect x={14} y={9} width={78} height={8.5} rx={4.2} fill="url(#hLog)" /></G>
        <Ellipse cx={52} cy={11} rx={34} ry={6} fill="url(#hCoals)" />
      </StageBox>
      {TONGUES.map(t => <FlameTongue key={t.id} playing={playing} w={w} h={h} t={t} />)}
      <Present playing={playing}>
        {EMBERS.map((e, i) => {
          const size = e.r * 5;
          return (
            <Traveller
              key={i} playing={playing} x={HEARTH.x + e.dx} y={HEARTH.y - 22} bw={size} bh={size} w={w} h={h}
              duration={e.ms} lead={e.lead} rest={e.rest} peak={1}
              travel={{ dx: e.drift, dy: -e.rise, sway: e.sway, grow: [1.1, 0.45] }}
            >
              <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="#F0A05A" opacity={0.22} />
              <Circle cx={size / 2} cy={size / 2} r={e.r} fill="#FFD79A" />
            </Traveller>
          );
        })}
      </Present>
    </>
  );
}

// The room's light follows the fire: uneven, and never quite still.
function FireGlow({ playing, w, h }: { playing: boolean; w: number; h: number }) {
  const v = useSequence(playing, lick(0.8, 620, 0.35, 520, 1, 700, 0.5, 460, 0.75, 540, 0.15, 780), 0.3);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }]}>
      <StageSvg w={w} h={h}>
        <Defs><RGrad id="hCore" color="#F2B679" stops={[[0, 0.46], [0.5, 0.14], [1, 0]]} /></Defs>
        <Ellipse cx={HEARTH.x} cy={HEARTH.y - 20} rx={92} ry={62} fill="url(#hCore)" />
      </StageSvg>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// Noise
// ---------------------------------------------------------------------------

// Grain that shimmers. The dots are split across four fields that brighten
// in turn, so some part of the grain is always rising while another falls
// and the card as a whole keeps one even light.
function GrainScene({ color, playing, w, h, dots, shimmer, sway = 0 }: SceneProps & { dots: Dot[]; shimmer: number; sway?: number }) {
  const f = stageOf(w, h);
  return (
    <>
      {[0, 1, 2, 3].map(field => (
        <PulseLayer
          key={field} playing={playing} duration={shimmer * (1 + field * 0.07)} lead={(shimmer / 4) * field}
          range={[0.3, 1]} sway={sway * (field % 2 ? -1 : 1)} w={w} h={h}
        >
          {dots.filter((_, i) => i % 4 === field).map((d, i) => (
            <Circle key={i} cx={f.left + d.x * f.span} cy={d.y} r={d.r} fill={color} opacity={d.o} />
          ))}
        </PulseLayer>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Journeys
// ---------------------------------------------------------------------------

const PANE = { w: 46, h: 66, y: 22 };
const PANE_AT = [0.13, 0.33, 0.53];
const PANE_CLOUDS = 'M4 60 C4 54 12 52 16 55 C19 47 32 47 35 54 C41 50 50 54 49 60 Z '
  + 'M66 49 C66 45 72 43 75 46 C79 40 88 41 90 47 C95 45 100 47 99 51 Z '
  + 'M112 63 C112 57 121 55 125 58 C130 50 142 52 144 59 C150 57 156 60 155 64 Z';

function CabinPane({ playing, color, w, h, index }: { playing: boolean; color: string; w: number; h: number; index: number }) {
  const f = stageOf(w, h);
  const clouds = useFlow(playing, 19000);
  const bank = useYoyo(playing, 13000);
  const x = f.left + f.span * PANE_AT[index];
  const s = f.s;
  // One long sky is seen through all three windows, so each pane starts a
  // little further along the same bank of cloud.
  const tile = 170 * s;
  const start = -(index * 58) * s;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute', overflow: 'hidden',
        left: x * s + f.ox, top: PANE.y * s, width: PANE.w * s, height: PANE.h * s,
        borderRadius: 19 * s, backgroundColor: '#1B2440',
      }}
    >
      <Animated.View style={[StyleSheet.absoluteFill, {
        transform: [{ translateY: bank.interpolate({ inputRange: [0, 1], outputRange: [-3 * s, 3 * s] }) }],
      }]}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${PANE.w} ${PANE.h}`}>
          <Defs>
            <LinearGradient id={`cSky${index}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#1B2440" />
              <Stop offset="0.5" stopColor="#4A5E86" />
              <Stop offset="0.72" stopColor="#E3B98F" />
              <Stop offset="0.8" stopColor="#8E93AE" />
              <Stop offset="1" stopColor="#566A8E" />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={-6} width={PANE.w} height={PANE.h + 12} fill={`url(#cSky${index})`} />
        </Svg>
        <Animated.View style={{
          position: 'absolute', top: 0, left: start - tile, width: tile * 4, height: PANE.h * s,
          transform: [{ translateX: clouds.interpolate({ inputRange: [0, 1], outputRange: [0, -tile] }) }],
        }}>
          <Svg width="100%" height="100%" viewBox={`0 0 680 ${PANE.h}`}>
            {[0, 1, 2, 3].map(i => (
              <Path key={i} d={PANE_CLOUDS} transform={`translate(${i * 170},0)`} fill="#F3E7DE" opacity={0.42} />
            ))}
          </Svg>
        </Animated.View>
      </Animated.View>
      <Svg width="100%" height="100%" viewBox={`0 0 ${PANE.w} ${PANE.h}`} style={StyleSheet.absoluteFill}>
        <Defs><LinearGradient id={`cGlass${index}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#ffffff" stopOpacity={0.2} />
          <Stop offset="0.4" stopColor="#ffffff" stopOpacity={0} />
        </LinearGradient></Defs>
        <Rect x={0} y={0} width={PANE.w} height={PANE.h} fill={`url(#cGlass${index})`} />
        <Rect x={1} y={1} width={PANE.w - 2} height={PANE.h - 2} rx={18} stroke={color} strokeWidth={2} strokeOpacity={0.55} fill="none" />
      </Svg>
    </View>
  );
}

function CabinScene({ color, playing, w, h }: SceneProps) {
  const f = stageOf(w, h);
  // The wingtip light, a slow soft beat in the last window.
  const beacon = useSequence(playing, [{ delay: 1500 }, { to: 1, duration: 420 }, { to: 0, duration: 780 }]);
  if (!w || !h) return null;
  const lastX = f.left + f.span * PANE_AT[2];
  return (
    <>
      <StageSvg w={w} h={h}>
        <Defs>
          <VGrad id="cWall" color={color} stops={[[0, 0.05], [0.45, 0.17], [1, 0]]} />
          <VGrad id="cFrame" color={color} stops={[[0, 0.34], [1, 0.12]]} />
          <RGrad id="cSpill" color="#E8C7A4" stops={[[0, 0.13], [1, 0]]} />
        </Defs>
        <Rect x={f.left} y={0} width={f.span} height={124} fill="url(#cWall)" />
        {PANE_AT.map((at, i) => {
          const x = f.left + f.span * at;
          return (
            <G key={i}>
              <Ellipse cx={x + PANE.w / 2} cy={98} rx={44} ry={20} fill="url(#cSpill)" />
              <Rect x={x - 6} y={PANE.y - 6} width={PANE.w + 12} height={PANE.h + 12} rx={24} fill="url(#cFrame)" />
            </G>
          );
        })}
      </StageSvg>
      {PANE_AT.map((_, i) => <CabinPane key={i} index={i} playing={playing} color={color} w={w} h={h} />)}
      <Sprite cx={lastX + PANE.w * 0.66} cy={PANE.y + PANE.h * 0.4} size={14} w={w} h={h} style={{ opacity: beacon }}>
        <Defs><RGrad id="cBeacon" color="#ffffff" stops={[[0, 0.7], [0.4, 0.22], [1, 0]]} /></Defs>
        <Circle cx={7} cy={7} r={7} fill="url(#cBeacon)" />
        <Circle cx={7} cy={7} r={1.2} fill="#ffffff" />
      </Sprite>
    </>
  );
}

// The view from a night train, near things quicker than far ones: hills,
// then the lights of small towns, then the poles and wires beside the track.
const TRAIN_TOWNS = [
  { x: 24, y: 80, r: 1.2 }, { x: 31, y: 83, r: 0.9 }, { x: 39, y: 81, r: 1.3 }, { x: 48, y: 84, r: 0.8 },
  { x: 168, y: 82, r: 1 }, { x: 176, y: 79, r: 1.3 }, { x: 188, y: 83, r: 0.9 },
  { x: 288, y: 81, r: 1.1 }, { x: 297, y: 84, r: 0.8 },
];

function TrainScene({ color, playing, w, h }: SceneProps) {
  const f = stageOf(w, h);
  return (
    <>
      <StageSvg w={w} h={h}>
        <Defs><VGrad id="trSky" color={color} stops={[[0, 0.04], [0.6, 0.2], [1, 0]]} /></Defs>
        <Rect x={f.left} y={0} width={f.span} height={112} fill="url(#trSky)" />
      </StageSvg>
      <DriftBand
        playing={playing} duration={46000} length={360} w={w} h={h}
        defs={<VGrad id="trFar" color={color} stops={[[0, 0.36], [0.6, 0.12], [1, 0]]} />}
      >
        <Path d="M0 66 C40 66 58 46 92 48 C122 50 140 66 172 62 C206 58 226 40 258 44 C296 48 320 66 360 66 L360 118 L0 118 Z" fill="url(#trFar)" />
      </DriftBand>
      <DriftBand
        playing={playing} duration={23000} length={340} w={w} h={h}
        defs={(
          <>
            <VGrad id="trNear" color="#211A30" stops={[[0, 0.6], [0.6, 0.4], [1, 0]]} />
            <RGrad id="trTown" color="#F0CF8C" stops={[[0, 0.55], [1, 0]]} />
          </>
        )}
      >
        <Path d="M0 82 C36 82 60 70 104 74 C150 78 176 88 222 82 C262 76 300 82 340 82 L340 124 L0 124 Z" fill="url(#trNear)" />
        {TRAIN_TOWNS.map((t, i) => (
          <G key={i}>
            <Circle cx={t.x} cy={t.y} r={t.r * 5} fill="url(#trTown)" />
            <Circle cx={t.x} cy={t.y} r={t.r} fill="#F7DFA9" opacity={0.9} />
          </G>
        ))}
      </DriftBand>
      <DriftBand
        playing={playing} duration={5600} length={300} w={w} h={h} lift={0.8} liftDuration={1900}
        defs={<VGrad id="trPole" color={color} stops={[[0, 0.75], [0.7, 0.5], [1, 0]]} />}
      >
        <Path d="M0 24 C80 38 220 38 300 24 L300 25 C220 39.2 80 39.2 0 25 Z" fill={color} opacity={0.4} />
        <Path d="M0 33 C80 46 220 46 300 33 L300 33.8 C220 47 80 47 0 33.8 Z" fill={color} opacity={0.28} />
        <Rect x={-1.4} y={16} width={2.8} height={100} fill="url(#trPole)" />
        <Rect x={298.6} y={16} width={2.8} height={100} fill="url(#trPole)" />
        <Rect x={-9} y={22.5} width={18} height={2} rx={1} fill={color} opacity={0.6} />
        <Rect x={291} y={22.5} width={18} height={2} rx={1} fill={color} opacity={0.6} />
      </DriftBand>
      <StageSvg w={w} h={h}>
        <Defs><HGrad id="trRail" color={color} stops={[[0, 0], [0.3, 0.5], [0.7, 0.5], [1, 0]]} /></Defs>
        <Rect x={f.left} y={107} width={f.span} height={1.5} fill="url(#trRail)" />
        <Rect x={f.left} y={112} width={f.span} height={1} fill="url(#trRail)" opacity={0.5} />
      </StageSvg>
    </>
  );
}

// ---------------------------------------------------------------------------
// Bowls and chimes. Both follow the strike timetables of the sound itself.
// ---------------------------------------------------------------------------

// Where the sound is in its loop, 0 to 1. A paused layer holds its place on a
// phone and starts over on the web, and so does this clock.
function useSoundClock(playing: boolean, seconds: number, restart: unknown = null): Animated.Value {
  const v = useRef(new Animated.Value(0)).current;
  const at = useRef(0);
  const lastRestart = useRef(restart);
  useEffect(() => {
    if (lastRestart.current !== restart) {
      lastRestart.current = restart;
      at.current = 0;
    }
    if (!playing) return;
    const period = seconds * 1000;
    let alive = true;
    let anim: Animated.CompositeAnimation | null = null;
    // Every pass starts from where the clock says the loop is, so the gaps
    // between passes never add up to a drift against the sound.
    const startedAt = Date.now() - at.current * period;
    const where = () => (((Date.now() - startedAt) % period) + period) % period / period;
    const run = () => {
      const x = where();
      v.setValue(x);
      anim = Animated.timing(v, { toValue: 1, duration: Math.max(1, (1 - x) * period), easing: Easing.linear, useNativeDriver: true });
      anim.start(({ finished }) => { if (finished && alive) run(); });
    };
    run();
    return () => {
      alive = false;
      at.current = Platform.OS === 'web' ? 0 : where();
      anim?.stop();
    };
  }, [playing, seconds, restart, v]);
  return v;
}

// A curve sampled once over the loop, for motion too particular to compose
// from eased steps.
const CLOCK_STEPS = 200;
const CLOCK_INPUT = Array.from({ length: CLOCK_STEPS + 1 }, (_, i) => i / CLOCK_STEPS);
function sampled(seconds: number, curve: (t: number) => number): number[] {
  return CLOCK_INPUT.map(x => curve(x * seconds));
}

const BOWLS = [
  { x: 118, rim: 108, rx: 44, ry: 7.5, depth: 0, strike: 0 },
  { x: 36, rim: 108, rx: 27, ry: 5, depth: 0, strike: 1 },
  { x: 200, rim: 108, rx: 33, ry: 6, depth: 0, strike: 2 },
].map(b => ({ ...b, rim: 104 - b.rx * 0.62, depth: b.rx * 0.62 }));
const RIPPLE_SECONDS = 4.6;

function BowlRipple({ clock, w, h, bowl, delay, color }: {
  clock: Animated.Value; w: number; h: number; bowl: typeof BOWLS[number]; delay: number; color: string;
}) {
  const loop = CRAFTED_LOOP_SECONDS.bowls;
  const strike = BOWL_STRIKES[bowl.strike];
  const from = (strike.at + delay) / loop;
  const to = Math.min(0.9995, (strike.at + delay + RIPPLE_SECONDS) / loop);
  const at = (p: number) => from + (to - from) * p;
  const rx = bowl.rx * 1.9;
  const ry = bowl.ry * 2.7;
  return (
    <StageBox
      x={bowl.x - rx - 1} y={bowl.rim - ry - 1} bw={rx * 2 + 2} bh={ry * 2 + 2} w={w} h={h}
      style={{
        opacity: clock.interpolate({ inputRange: [0, from, at(0.1), at(0.5), to, 1], outputRange: [0, 0, 0.75 * strike.gain, 0.3 * strike.gain, 0, 0] }),
        transform: [{ scale: clock.interpolate({ inputRange: [0, from, at(0.3), at(0.65), to, 1], outputRange: [0.5, 0.5, 0.72, 0.9, 1, 1] }) }],
      }}
    >
      <Ellipse cx={rx + 1} cy={ry + 1} rx={rx} ry={ry} stroke={color} strokeWidth={1.1} fill={color} fillOpacity={0.05} />
    </StageBox>
  );
}

function Bowl({ clock, playing, w, h, bowl, color, id }: {
  clock: Animated.Value; playing: boolean; w: number; h: number; bowl: typeof BOWLS[number]; color: string; id: string;
}) {
  const loop = CRAFTED_LOOP_SECONDS.bowls;
  const strike = BOWL_STRIKES[bowl.strike];
  const p = (t: number) => Math.min(0.9995, (strike.at + t) / loop);
  const { rx, ry, depth } = bowl;
  const bw = rx * 2 + 4;
  const bh = ry + depth + 6;
  const c = bw / 2;
  const body = `M${c - rx} ${ry} C${c - rx} ${ry + depth * 0.75} ${c - rx * 0.55} ${ry + depth} ${c} ${ry + depth} S${c + rx} ${ry + depth * 0.75} ${c + rx} ${ry} Z`;
  return (
    <>
      <StageBox x={bowl.x - c} y={bowl.rim - ry} bw={bw} bh={bh} w={w} h={h}>
        <Defs>
          <LinearGradient id={`${id}Body`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#7C6238" />
            <Stop offset="0.3" stopColor="#CDAA62" />
            <Stop offset="0.55" stopColor="#A88548" />
            <Stop offset="1" stopColor="#54412A" />
          </LinearGradient>
          <VGrad id={`${id}Inside`} color="#3A2D1E" stops={[[0, 1], [1, 0.8]]} />
        </Defs>
        <Path d={body} fill={`url(#${id}Body)`} />
        <Ellipse cx={c} cy={ry} rx={rx} ry={ry} fill="#D9BE7C" />
        <Ellipse cx={c} cy={ry + 0.5} rx={rx - 2.2} ry={ry - 1.5} fill={`url(#${id}Inside)`} />
      </StageBox>
      <Present playing={playing}>
      {/* The metal warms as it is struck and dims as it rings away. */}
      <StageBox
        x={bowl.x - c} y={bowl.rim - ry} bw={bw} bh={bh} w={w} h={h}
        style={{ opacity: clock.interpolate({ inputRange: [0, p(0), p(0.4), p(1.6), p(4.8), 1], outputRange: [0, 0, 0.6, 0.34, 0, 0] }) }}
      >
        <Path d={body} fill="#FFE9B5" opacity={0.55} />
        <Ellipse cx={c} cy={ry} rx={rx} ry={ry} fill="#FFF3D2" />
      </StageBox>
      {[0, 0.7, 1.4].map(delay => (
        <BowlRipple key={delay} clock={clock} w={w} h={h} bowl={bowl} delay={delay} color={color} />
      ))}
      </Present>
    </>
  );
}

function BowlsScene({ color, playing, w, h }: SceneProps) {
  const clock = useSoundClock(playing, CRAFTED_LOOP_SECONDS.bowls);
  return (
    <>
      <StageSvg w={w} h={h}>
        <Defs>
          <RGrad id="gbGlow" color={color} stops={[[0, 0.26], [1, 0]]} />
          <RGrad id="gbShade" color="#000000" stops={[[0, 0.36], [1, 0]]} />
        </Defs>
        <Ellipse cx={118} cy={70} rx={190} ry={66} fill="url(#gbGlow)" />
        {BOWLS.map((b, i) => <Ellipse key={i} cx={b.x} cy={105} rx={b.rx * 0.95} ry={5} fill="url(#gbShade)" />)}
      </StageSvg>
      {BOWLS.map((b, i) => <Bowl key={i} id={`gb${i}`} clock={clock} playing={playing} w={w} h={h} bowl={b} color={color} />)}
    </>
  );
}

const CHIME_RAIL = { x: 108, y: 14, gap: 24 };
const CHIME_SECONDS = CRAFTED_LOOP_SECONDS.chimes;
// Each tube's swing over one loop, in degrees: a slow lean on the breeze,
// plus a kick at every strike that rocks and settles. A kick near the end of
// the loop is still settling at the start of the next.
const CHIME_SWINGS = CHIME_NOTES.map((_, tube) => sampled(CHIME_SECONDS, t => {
  let angle = 0.9 * Math.sin((2 * Math.PI * 2 * t) / CHIME_SECONDS + tube * 0.7);
  for (const strike of CHIME_STRIKES) {
    if (strike.tube !== tube) continue;
    const since = (t - strike.at + CHIME_SECONDS) % CHIME_SECONDS;
    angle += 7.5 * strike.gain * (1 - Math.exp(-since / 0.18)) * Math.exp(-since / 1.9) * Math.cos(2 * Math.PI * 0.52 * since);
  }
  return angle;
}));
const CHIME_GLOWS = CHIME_NOTES.map((_, tube) => sampled(CHIME_SECONDS, t => {
  let glow = 0;
  for (const strike of CHIME_STRIKES) {
    if (strike.tube !== tube) continue;
    const since = (t - strike.at + CHIME_SECONDS) % CHIME_SECONDS;
    glow += strike.gain * (1 - Math.exp(-since / 0.12)) * Math.exp(-since / 1.3);
  }
  return Math.min(1, glow * 1.5);
}));

function ChimeTube({ clock, presence, w, h, tube, color }: {
  clock: Animated.Value; presence: Animated.Value; w: number; h: number; tube: number; color: string;
}) {
  const { s } = stageOf(w, h);
  const cord = 11;
  const length = 84 - tube * 8;
  const bh = cord + length;
  const bw = 12;
  const x = CHIME_RAIL.x + tube * CHIME_RAIL.gap;
  // Scaled by presence, so a pause lets every tube swing home to plumb.
  const rotate = Animated.multiply(clock.interpolate({ inputRange: CLOCK_INPUT, outputRange: CHIME_SWINGS[tube] }), presence)
    .interpolate({ inputRange: [-45, 45], outputRange: ['-45deg', '45deg'] });
  const opacity = Animated.multiply(clock.interpolate({ inputRange: CLOCK_INPUT, outputRange: CHIME_GLOWS[tube] }), presence);
  const swing = { transform: hinge(bh, 0, s, [{ rotate }]) };
  return (
    <Animated.View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <StageBox x={x - bw / 2} y={CHIME_RAIL.y + 3} bw={bw} bh={bh} w={w} h={h} style={swing}>
        <Defs>
          <LinearGradient id={`wcTube${tube}`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#6F869C" />
            <Stop offset="0.35" stopColor="#D6E4F0" />
            <Stop offset="1" stopColor="#566B80" />
          </LinearGradient>
        </Defs>
        <Rect x={bw / 2 - 0.35} y={0} width={0.7} height={cord + 2} fill="#DCE6EF" opacity={0.5} />
        <Rect x={bw / 2 - 3.2} y={cord} width={6.4} height={length} rx={1.6} fill={`url(#wcTube${tube})`} opacity={0.85} />
      </StageBox>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
        <StageBox x={x - bw / 2} y={CHIME_RAIL.y + 3} bw={bw} bh={bh} w={w} h={h} style={swing}>
          <Rect x={bw / 2 - 5.4} y={cord - 2} width={10.8} height={length + 3} rx={5} fill={color} opacity={0.34} />
          <Rect x={bw / 2 - 3.2} y={cord} width={6.4} height={length} rx={1.6} fill="#F4FAFF" opacity={0.7} />
        </StageBox>
      </Animated.View>
    </Animated.View>
  );
}

function ChimesScene({ color, playing, w, h }: SceneProps) {
  const clock = useSoundClock(playing, CHIME_SECONDS);
  const presence = usePresence(playing, 1400);
  const middle = CHIME_RAIL.x + CHIME_RAIL.gap * 2;
  return (
    <>
      <StageSvg w={w} h={h}>
        <Defs>
          <RGrad id="wcGlow" color={color} stops={[[0, 0.24], [1, 0]]} />
          <VGrad id="wcRail" color="#C7A98A" stops={[[0, 0.95], [1, 0.6]]} />
        </Defs>
        <Ellipse cx={middle} cy={52} rx={150} ry={70} fill="url(#wcGlow)" />
      </StageSvg>
      <DriftBand
        playing={playing} duration={15000} length={320} w={w} h={h} direction={1} lift={3} liftDuration={7000}
        defs={<HGrad id="wcAir" color={color} stops={[[0, 0], [0.35, 0.3], [0.7, 0], [1, 0]]} />}
      >
        <Path d={ribbonPath(44, 7, 4.5)} fill="url(#wcAir)" />
        <G transform="translate(0,34)"><Path d={ribbonPath(44, 5, 3)} fill="url(#wcAir)" opacity={0.7} /></G>
      </DriftBand>
      {CHIME_NOTES.map((_, i) => (
        <ChimeTube key={i} tube={i} clock={clock} presence={presence} w={w} h={h} color={color} />
      ))}
      <StageSvg w={w} h={h}>
        <Path d={`M${middle} 0 L${CHIME_RAIL.x - 6} ${CHIME_RAIL.y} L${CHIME_RAIL.x - 5} ${CHIME_RAIL.y} L${middle} 1 L${CHIME_RAIL.x + CHIME_RAIL.gap * 4 + 5} ${CHIME_RAIL.y} L${CHIME_RAIL.x + CHIME_RAIL.gap * 4 + 6} ${CHIME_RAIL.y} Z`} fill="#DCE6EF" opacity={0.5} />
        <Rect x={CHIME_RAIL.x - 11} y={CHIME_RAIL.y} width={CHIME_RAIL.gap * 4 + 22} height={5} rx={2.5} fill="url(#wcRail)" />
      </StageSvg>
    </>
  );
}

// ---------------------------------------------------------------------------
// Around the house
// ---------------------------------------------------------------------------

// The cat's side rises on the breath in and falls on the breath out, on the
// same timetable as the purr.
const PURR_SECONDS = CRAFTED_LOOP_SECONDS.purr;
const PURR_RISE = sampled(PURR_SECONDS, t => {
  const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));
  for (let i = 0; i < PURR_BREATHS.length; i += 2) {
    const [inStart, inEnd] = PURR_BREATHS[i];
    const [outStart, outEnd] = PURR_BREATHS[i + 1];
    if (t < inStart) return 0;
    if (t < inEnd) return ease((t - inStart) / (inEnd - inStart));
    if (t < outStart) return 1;
    if (t < outEnd) return 1 - ease((t - outStart) / (outEnd - outStart));
  }
  return 0;
});
const CAT = { x: 92, y: 26, bw: 134, bh: 84 };

function PurrScene({ color, playing, w, h }: SceneProps) {
  const { s } = stageOf(w, h);
  const clock = useSoundClock(playing, PURR_SECONDS);
  const presence = usePresence(playing, 1200);
  const tail = useYoyo(playing, 5200, 900);
  const ear = useSequence(playing, [{ delay: 4200 }, { to: 1, duration: 260 }, { to: 0, duration: 420 }, { delay: 5200 }]);
  const breath = Animated.multiply(clock.interpolate({ inputRange: CLOCK_INPUT, outputRange: PURR_RISE }), presence);
  const { bh } = CAT;
  const box = { x: CAT.x, y: CAT.y, bw: CAT.bw, bh: CAT.bh, w, h };
  return (
    <>
      <StageSvg w={w} h={h}>
        <Defs>
          <RGrad id="ctGlow" color={color} stops={[[0, 0.34], [1, 0]]} />
          <VGrad id="ctCushion" color="#8C6F8E" stops={[[0, 0.75], [1, 0.2]]} />
        </Defs>
        <Ellipse cx={158} cy={70} rx={170} ry={64} fill="url(#ctGlow)" />
        <Ellipse cx={158} cy={106} rx={82} ry={11} fill="url(#ctCushion)" />
      </StageSvg>
      {/* The body swells from the cushion up. */}
      <StageBox
        {...box}
        style={{ transform: hinge(bh, bh - 6, s, [
          { scaleY: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.075] }) },
          { scaleX: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.018] }) },
        ]) }}
      >
        <Defs>
          <LinearGradient id="ctBody" x1="0.2" y1="0" x2="0.7" y2="1">
            <Stop offset="0" stopColor="#EBC79F" />
            <Stop offset="0.55" stopColor="#C89670" />
            <Stop offset="1" stopColor="#83604F" />
          </LinearGradient>
        </Defs>
        <Path d="M20 78 C16 50 38 18 74 16 C106 14 126 38 126 60 C126 72 120 79 108 79 Z" fill="url(#ctBody)" />
        <Path d="M66 17 C70 25 70 32 66 40 C76 34 78 24 76 16 Z M86 17 C92 26 93 34 90 43 C100 36 100 26 96 19 Z M104 25 C109 33 110 41 107 49 C116 43 116 36 112 31 Z" fill="#9A6D50" opacity={0.5} />
      </StageBox>
      <StageBox {...box} style={{ transform: [
        { translateY: breath.interpolate({ inputRange: [0, 1], outputRange: [0, -1.6 * s] }) },
      ] }}>
        <Defs>
          <LinearGradient id="ctHead" x1="0.3" y1="0" x2="0.6" y2="1">
            <Stop offset="0" stopColor="#F0D0AA" />
            <Stop offset="1" stopColor="#BF8D69" />
          </LinearGradient>
        </Defs>
        <Path d="M12 48 L11 29 C17 31 23 35 27 40 Z" fill="#D9A67C" />
        <Path d="M12 60 C10 47 21 38 34 38 C48 38 57 47 56 59 C55 71 46 77 34 77 C22 77 13 71 12 60 Z" fill="url(#ctHead)" />
        <Path d="M20 59 C22 62.4 27 62.4 29 59 L28.4 58.6 C26.4 61 22.6 61 20.6 58.6 Z M38 59 C40 62.4 45 62.4 47 59 L46.4 58.6 C44.4 61 40.6 61 38.6 58.6 Z" fill="#5B3F33" />
        <Path d="M31.6 65 L35.6 65 L33.6 67.4 Z" fill="#9C5F55" />
        <Path d="M33.6 67.4 C32 70.4 29 70.4 28 68.8 M33.6 67.4 C35 70.4 38 70.4 39 68.8" stroke="#5B3F33" strokeWidth={0.8} strokeOpacity={0.7} fill="none" />
        <Path d="M24 40 C25 43 25 46 24 48 L26.4 48 C27.4 45 27.4 42 26.8 39.4 Z M32 38 L32 47 L34.6 47 L34.6 38 Z M41 39.4 C40.4 42 40.4 45 41.4 48 L43.8 48 C42.8 45 43 42 44 40.4 Z" fill="#9A6D50" opacity={0.55} />
      </StageBox>
      {/* The far ear flicks now and then. */}
      <StageBox
        x={CAT.x + 40} y={CAT.y + 26} bw={18} bh={22} w={w} h={h}
        style={{ transform: hinge(22, 20, s, [{ rotate: ear.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '11deg'] }) }]) }}
      >
        <Path d="M1 13 C5 8 11 4 17 2 C17 9 16 15 14 21 Z" fill="#D9A67C" />
      </StageBox>
      {/* The tail wraps round the front, and its tip lifts and settles. */}
      <StageBox
        {...box}
        style={{ transform: [{ rotate: tail.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-1.6deg'] }) }] }}
      >
        <Defs>
          <LinearGradient id="ctTail" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#E2B489" />
            <Stop offset="1" stopColor="#A87A5C" />
          </LinearGradient>
        </Defs>
        <Path d="M124 54 C131 72 119 83 94 83 L54 82 C44 81.500 44 71.500 54 72 L92 72.500 C107 73 114 67 113 56 Z" fill="url(#ctTail)" />
      </StageBox>
    </>
  );
}

const DRYER = { x: 128, y: 6, side: 98, cx: 177, cy: 62, r: 37 };
const CLOTHES = [
  { d: 'M4 20 C2 8 18 2 28 8 C40 12 38 28 26 30 C14 34 6 30 4 20 Z', tint: '#E7C6B4', x: -30, y: 2, o: 0.8 },
  { d: 'M3 16 C4 4 20 3 27 10 C34 20 24 30 14 27 C6 25 2 22 3 16 Z', tint: '#A9B9D6', x: -4, y: 6, o: 0.75 },
  { d: 'M2 14 C4 3 18 2 24 8 C30 16 22 25 12 23 C5 22 1 19 2 14 Z', tint: '#D9A6A0', x: -16, y: -14, o: 0.7 },
];

function DryerScene({ color, playing, w, h }: SceneProps) {
  const turn = (CRAFTED_LOOP_SECONDS.dryer / DRYER_TURNS) * 1000;
  const drum = useSpin(playing, turn, { rampMs: 1800, coastMs: 2400 });
  // The clothes slip against the drum, so they come round half as often.
  const load = useSpin(playing, turn * 2, { rampMs: 2000, coastMs: 2600 });
  const shake = useYoyo(playing, turn / 2);
  const { s } = stageOf(w, h);
  const size = DRYER.r * 2;
  return (
    <>
      <StageSvg w={w} h={h}>
        <Defs><RGrad id="tdGlow" color={color} stops={[[0, 0.28], [1, 0]]} /></Defs>
        <Ellipse cx={DRYER.cx} cy={60} rx={140} ry={72} fill="url(#tdGlow)" />
      </StageSvg>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { transform: [{ translateY: shake.interpolate({ inputRange: [0, 1], outputRange: [0, -0.7 * s] }) }] }]}
      >
        <StageSvg w={w} h={h}>
          <Defs>
            <VGrad id="tdCase" color={color} stops={[[0, 0.42], [1, 0.16]]} />
            <RGrad id="tdWell" color="#E9A878" stops={[[0, 0.55], [1, 0.2]]} />
          </Defs>
          <Rect x={DRYER.x} y={DRYER.y} width={DRYER.side} height={DRYER.side + 4} rx={9} fill="url(#tdCase)" />
          <Rect x={DRYER.x + 9} y={DRYER.y + 6} width={26} height={5} rx={2.5} fill="#1D1A24" opacity={0.45} />
          <Circle cx={DRYER.x + DRYER.side - 13} cy={DRYER.y + 8.5} r={3.4} fill={color} opacity={0.75} />
          <Circle cx={DRYER.x + DRYER.side - 24} cy={DRYER.y + 8.5} r={1.5} fill="#F6D39A" opacity={0.9} />
          <Circle cx={DRYER.cx} cy={DRYER.cy} r={DRYER.r + 4} fill={color} opacity={0.5} />
          <Circle cx={DRYER.cx} cy={DRYER.cy} r={DRYER.r} fill="#211B26" />
          <Circle cx={DRYER.cx} cy={DRYER.cy} r={DRYER.r} fill="url(#tdWell)" />
        </StageSvg>
        <Sprite cx={DRYER.cx} cy={DRYER.cy} size={size} w={w} h={h} style={{ transform: [{ rotate: drum }] }}>
          {[0, 120, 240].map(a => (
            <G key={a} transform={`rotate(${a} ${DRYER.r} ${DRYER.r})`}>
              <Path d={`M${DRYER.r - 5} 1.2 L${DRYER.r + 5} 1.2 L${DRYER.r + 2} 11 L${DRYER.r - 2} 11 Z`} fill={color} opacity={0.5} />
            </G>
          ))}
        </Sprite>
        <Sprite cx={DRYER.cx} cy={DRYER.cy} size={size} w={w} h={h} style={{ transform: [{ rotate: load }] }}>
          {CLOTHES.map((c, i) => (
            <Path key={i} d={c.d} fill={c.tint} opacity={c.o} transform={`translate(${DRYER.r + c.x},${DRYER.r + c.y})`} />
          ))}
        </Sprite>
        <Sprite cx={DRYER.cx} cy={DRYER.cy} size={size} w={w} h={h}>
          <Path d="M13 25 C18 14 28 8 40 8 C31 13 22 19 18 29 C16 32 11 30 13 25 Z" fill="#ffffff" opacity={0.2} />
        </Sprite>
      </Animated.View>
    </>
  );
}

// Fans and vents. A rotor is a sprite spinning on its own native-driver
// transform. It spins up when the sound starts and winds down when it stops.

type FanSceneProps = SceneProps & { speed: FanSpeed };

// Box and desk fans turn 14 to 30 times a second, which no rotor can show,
// so their visual speed is a slowed impression. The ceiling fan is slow
// enough to draw at its true rate, straight from the audio profile, so the
// swell you hear lines up with the blade you see.
const ROTOR_MS: Record<FanSpeed, number> = { low: 1500, medium: 1000, high: 650 };
const ceilingRevolutionMs = (speed: FanSpeed) => 1000 / fanProfile('ceilingfan', speed).rotationHz;
const ROTOR_FLOW = { rampMs: 1800, coastMs: 2800 };

// Blade path helpers in a local 0..size box, hub at the center.
function bladePath(cx: number, cy: number, inner: number, outer: number, sweep: number, angle: number): string {
  const a0 = angle;
  const a1 = angle + sweep;
  const x = (r: number, a: number) => cx + r * Math.cos(a);
  const y = (r: number, a: number) => cy + r * Math.sin(a);
  return [
    `M ${x(inner, a0)} ${y(inner, a0)}`,
    `Q ${x(outer * 0.72, a0 - 0.18)} ${y(outer * 0.72, a0 - 0.18)} ${x(outer, a0 + sweep * 0.15)} ${y(outer, a0 + sweep * 0.15)}`,
    `A ${outer} ${outer} 0 0 1 ${x(outer, a1)} ${y(outer, a1)}`,
    `Q ${x(outer * 0.6, a1 + 0.1)} ${y(outer * 0.6, a1 + 0.1)} ${x(inner, a1 - sweep * 0.4)} ${y(inner, a1 - sweep * 0.4)}`,
    'Z',
  ].join(' ');
}

function Rotor({
  color, blades, size, inner, outer, sweep, opacity, hub,
}: {
  color: string; blades: number; size: number; inner: number; outer: number;
  sweep: number; opacity: number; hub: number;
}) {
  const c = size / 2;
  return (
    <>
      {Array.from({ length: blades }, (_, i) => (
        <Path
          key={i}
          d={bladePath(c, c, inner, outer, sweep, (i / blades) * Math.PI * 2)}
          fill={color}
          opacity={opacity - (i % 2) * 0.08}
        />
      ))}
      <Circle cx={c} cy={c} r={hub} fill={color} opacity={opacity + 0.2} />
      <Circle cx={c} cy={c} r={hub * 0.45} fill="#0B0B1F" opacity={0.6} />
    </>
  );
}

// Fan and vent subjects are laid out in stage units: whole inside the clear
// band, with their right edge left of the scene icon.
const BOX = { x: 128, y: 10, side: 96 };
const BOX_GRILLE = Array.from({ length: 9 }, (_, i) => BOX.y + (BOX.side * (i + 1)) / 10);

function BoxFanScene({ color, playing, w, h, speed }: FanSceneProps) {
  const rotate = useSpin(playing, ROTOR_MS[speed], ROTOR_FLOW);
  const size = 88;
  const cx = BOX.x + BOX.side / 2;
  const cy = BOX.y + BOX.side / 2;
  return (
    <>
      <StageSvg w={w} h={h}>
        <Defs>
          <RGrad id="bfGlow" color={color} stops={[[0, 0.16], [1, 0]]} />
          <VGrad id="bfFrame" color={color} stops={[[0, 0.22], [1, 0.08]]} />
        </Defs>
        <Ellipse cx={cx} cy={cy} rx={120} ry={70} fill="url(#bfGlow)" />
        <Rect x={BOX.x} y={BOX.y} width={BOX.side} height={BOX.side} rx={8} fill="url(#bfFrame)" />
      </StageSvg>
      <Sprite cx={cx} cy={cy} size={size} w={w} h={h} style={{ transform: [{ rotate }] }}>
        <Rotor color={color} blades={5} size={size} inner={8} outer={40} sweep={0.72} opacity={0.42} hub={8} />
      </Sprite>
      <StageSvg w={w} h={h}>
        {BOX_GRILLE.map((y, i) => (
          <Rect key={i} x={BOX.x + 4} y={y} width={BOX.side - 8} height={1.1} fill={color} opacity={0.26} />
        ))}
        <Rect x={BOX.x} y={BOX.y} width={BOX.side} height={BOX.side} rx={8} stroke={color} strokeWidth={1.2} strokeOpacity={0.45} fill="none" />
      </StageSvg>
    </>
  );
}

function CeilingFanScene({ color, playing, w, h, speed }: FanSceneProps) {
  const rotate = useSpin(playing, ceilingRevolutionMs(speed), ROTOR_FLOW);
  const f = stageOf(w, h);
  const size = 108;
  const cx = 170;
  const cy = 58;
  return (
    <>
      <StageSvg w={w} h={h}>
        <Defs><VGrad id="cfCeiling" color={color} stops={[[0, 0.16], [1, 0]]} /></Defs>
        <Rect x={f.left} y={0} width={f.span} height={118} fill="url(#cfCeiling)" />
      </StageSvg>
      <PulseLayer playing={playing} duration={7000} range={[0.8, 1]} w={w} h={h}>
        <Defs><RGrad id="cfLamp" color="#F1E3C0" stops={[[0, 0.36], [0.4, 0.12], [1, 0]]} /></Defs>
        <Ellipse cx={cx} cy={cy} rx={92} ry={60} fill="url(#cfLamp)" />
      </PulseLayer>
      <Sprite cx={cx} cy={cy} size={size} w={w} h={h} style={{ transform: [{ rotate }] }}>
        <Rotor color={color} blades={5} size={size} inner={9} outer={52} sweep={0.42} opacity={0.36} hub={8} />
      </Sprite>
      <StageSvg w={w} h={h}>
        <Circle cx={cx} cy={cy} r={4.5} fill="#F1E3C0" opacity={0.7} />
      </StageSvg>
    </>
  );
}

const CAGE_RINGS = [11, 18, 25, 32];

// The desk fan voice pans with sin(2 pi t / DESK_FAN_SWEEP_SECONDS): centered
// at t = 0, fully right a quarter sweep later, fully left at three quarters.
const SWEEP_CURVE = sampled(1, t => Math.sin(Math.PI * 2 * t));
const DESK = { x: 164, y: 50, reach: 28 };

function DeskFanScene({ color, playing, w, h, speed }: FanSceneProps) {
  const rotate = useSpin(playing, ROTOR_MS[speed] * 0.7, ROTOR_FLOW);
  // A speed change starts a fresh voice at t = 0, so the sweep restarts too.
  const sweep = useSoundClock(playing, DESK_FAN_SWEEP_SECONDS, speed);
  const reach = DESK.reach * stageOf(w, h).s;
  // On the web the sound starts over from the center after a stop, so the
  // head eases back there. On a phone it holds its place, as the sound does.
  const presence = usePresence(Platform.OS !== 'web' || playing, 1200);
  const translateX = Animated.multiply(
    sweep.interpolate({ inputRange: CLOCK_INPUT, outputRange: SWEEP_CURVE.map(v => v * reach) }),
    presence,
  );
  const size = 76;
  return (
    <>
      <StageSvg w={w} h={h}>
        <Defs><RGrad id="dfGlow" color={color} stops={[[0, 0.14], [1, 0]]} /></Defs>
        <Ellipse cx={DESK.x} cy={DESK.y + 10} rx={130} ry={64} fill="url(#dfGlow)" />
        {/* The stand reaches up behind the head, so the two stay joined at full swing. */}
        <Rect x={DESK.x - 5} y={DESK.y + 12} width={10} height={45} rx={3} fill={color} opacity={0.3} />
        <Rect x={DESK.x - 22} y={DESK.y + 55} width={44} height={4} rx={2} fill={color} opacity={0.34} />
      </StageSvg>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateX }] }]}>
        <Sprite cx={DESK.x} cy={DESK.y} size={size} w={w} h={h} style={{ transform: [{ rotate }] }}>
          <Rotor color={color} blades={3} size={size} inner={6.5} outer={32} sweep={1.1} opacity={0.4} hub={6.5} />
        </Sprite>
        <Sprite cx={DESK.x} cy={DESK.y} size={size} w={w} h={h}>
          {CAGE_RINGS.map((r, i) => (
            <Circle key={i} cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={0.9} strokeOpacity={0.32 - i * 0.04} fill="none" />
          ))}
          {[0, 1, 2, 3, 4, 5].map(i => {
            const a = (i / 6) * Math.PI;
            const r = 34;
            return (
              <Path
                key={i}
                d={`M ${size / 2 - r * Math.cos(a)} ${size / 2 - r * Math.sin(a)} L ${size / 2 + r * Math.cos(a)} ${size / 2 + r * Math.sin(a)}`}
                stroke={color}
                strokeWidth={0.8}
                strokeOpacity={0.22}
              />
            );
          })}
        </Sprite>
      </Animated.View>
    </>
  );
}

const VENT = { x: 126, y: 8, w: 100, h: 92 };
const VENT_SLATS = Array.from({ length: 6 }, (_, i) => VENT.y + 10 + i * 13);
const VENT_RIBBONS = [
  { x: VENT.x + 14, w: 20, o: 0.4, dur: 5200 },
  { x: VENT.x + 42, w: 15, o: 0.3, dur: 6400 },
  { x: VENT.x + 66, w: 22, o: 0.36, dur: 5800 },
];

// A ribbon of air rising through the vent plate, wrapping inside a window
// the height of the plate. Each copy fades to nothing at both ends.
function VentRibbon({
  playing, color, id, x, width, opacity, duration, w, h,
}: {
  playing: boolean; color: string; id: string; x: number; width: number;
  opacity: number; duration: number; w: number; h: number;
}) {
  const flow = useFlow(playing, duration);
  if (!w || !h) return null;
  const f = stageOf(w, h);
  const period = VENT.h * f.s;
  const translateY = flow.interpolate({ inputRange: [0, 1], outputRange: [0, -period] });
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute', overflow: 'hidden',
        left: f.ox + x * f.s, top: VENT.y * f.s, width: width * f.s, height: period,
      }}
    >
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: -period, height: period * 3, opacity, transform: [{ translateY }] }}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${VENT.h * 3}`} preserveAspectRatio="none">
          <Defs><VGrad id={id} color={color} stops={[[0, 0], [0.45, 0.55], [1, 0]]} /></Defs>
          {[0, 1, 2].map(i => (
            <Rect key={i} x={0} y={VENT.h * i} width={width} height={VENT.h} rx={width / 2} fill={`url(#${id})`} />
          ))}
        </Svg>
      </Animated.View>
    </View>
  );
}

function VentScene({ color, playing, w, h }: SceneProps) {
  return (
    <>
      <StageSvg w={w} h={h}>
        <Defs>
          <RGrad id="vtGlow" color={color} stops={[[0, 0.14], [1, 0]]} />
          <VGrad id="vtPlate" color={color} stops={[[0, 0.16], [1, 0.06]]} />
        </Defs>
        <Ellipse cx={VENT.x + VENT.w / 2} cy={VENT.y + VENT.h / 2} rx={120} ry={66} fill="url(#vtGlow)" />
        <Rect x={VENT.x} y={VENT.y} width={VENT.w} height={VENT.h} rx={6} fill="url(#vtPlate)" />
        <Rect x={VENT.x} y={VENT.y} width={VENT.w} height={VENT.h} rx={6} stroke={color} strokeWidth={1.1} strokeOpacity={0.32} fill="none" />
      </StageSvg>
      {VENT_RIBBONS.map((rb, i) => (
        <VentRibbon
          key={i} playing={playing} color={color} id={`vtRib${i}`}
          x={rb.x} width={rb.w} opacity={rb.o} duration={rb.dur} w={w} h={h}
        />
      ))}
      {/* The slats lighten one after another as the air passes them. */}
      {VENT_SLATS.map((y, i) => (
        <PulseLayer key={i} playing={playing} duration={5200} lead={(VENT_SLATS.length - 1 - i) * 420} range={[0.6, 1]} w={w} h={h}>
          <Rect x={VENT.x + 8} y={y} width={VENT.w - 16} height={4.2} rx={2} fill={color} opacity={0.42 - i * 0.02} />
        </PulseLayer>
      ))}
    </>
  );
}

function IdleScene({ color }: { color: string }) {
  return (
    <SceneSvg>
      <Defs>
        <VGrad id="idleBand" color={color} stops={[[0, 0.14], [1, 0]]} />
        <RGrad id="idleGlow" color={color} stops={[[0, 0.12], [1, 0]]} />
      </Defs>
      <Ellipse cx={240} cy={12} rx={140} ry={50} fill="url(#idleGlow)" />
      <Path d="M0 66 C55 54 100 74 165 64 S280 50 320 62 L320 120 L0 120 Z" fill="url(#idleBand)" opacity={0.7} />
    </SceneSvg>
  );
}

// ---------------------------------------------------------------------------

// Matches the sound's own crossfade, so the picture and the sound change over
// together.
const DISSOLVE_MS = 900;
type Layer = { key: number; id: string; color: string; fade: Animated.Value };

export function SoundscapeScene({
  soundscape,
  playing,
  fanSpeed = 'medium',
}: {
  soundscape: SceneSoundscape | null;
  playing: boolean;
  fanSpeed?: FanSpeed;
}) {
  const id = soundscape?.id ?? 'idle';
  const color = solidAccent(soundscape?.color ?? '#8FB8DE');
  const SceneIcon = soundscape?.Icon ?? Waveform;
  const [size, setSize] = useState({ w: 0, h: 0 });
  const reduceMotion = useReduceMotion();
  const moving = playing && !reduceMotion;

  // A change of scene dissolves. Every scene keeps its own keyed layer until
  // it has faded away, so the one leaving carries on from where it was; when
  // it was drawn again as a separate outgoing copy it jumped to its first
  // frame just as the dissolve began.
  const [layers, setLayers] = useState<Layer[]>(() => [{ key: 0, id, color, fade: new Animated.Value(1) }]);
  const top = layers[layers.length - 1];
  if (top.id !== id || top.color !== color) {
    setLayers([...layers.slice(-2), { key: top.key + 1, id, color, fade: new Animated.Value(0) }]);
  }
  const topKey = top.key;
  useEffect(() => {
    if (layers.length < 2) return;
    const anim = Animated.parallel(layers.map((layer, i) => Animated.timing(layer.fade, {
      toValue: i === layers.length - 1 ? 1 : 0,
      duration: DISSOLVE_MS, easing: Easing.inOut(Easing.sin), useNativeDriver: true,
    })));
    anim.start(({ finished }) => {
      if (finished) setLayers(prev => prev.filter(layer => layer.key >= topKey));
    });
    return () => anim.stop();
    // Runs once per new layer; removing a faded one is not a new dissolve.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topKey]);

  return (
    <View
      style={[styles.scene, { backgroundColor: color + '0D' }]}
      pointerEvents="none"
      onLayout={e => {
        const { width, height } = e.nativeEvent.layout;
        setSize(prev => (prev.w === width && prev.h === height ? prev : { w: width, h: height }));
      }}
    >
      <TintGradient
        colors={[color + '24', color + '08', 'transparent']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {layers.map(layer => (
        <Animated.View key={layer.key} style={[StyleSheet.absoluteFill, { opacity: layer.fade }]}>
          {renderScene(layer.id, { color: layer.color, playing: moving && layer.key === topKey, w: size.w, h: size.h }, fanSpeed)}
        </Animated.View>
      ))}
      <View style={[styles.sceneIcon, { borderColor: color + '55', backgroundColor: color + '16' }]}>
        <SceneIcon size={28} color={color} weight="duotone" />
      </View>
    </View>
  );
}

function renderScene(id: string, props: SceneProps, fanSpeed: FanSpeed) {
  switch (id) {
    case 'rain': return <RainScene {...props} />;
    case 'ocean': return <OceanScene {...props} />;
    case 'forest': return <ForestScene {...props} />;
    case 'stream': return <StreamScene {...props} />;
    case 'fire': return <FireScene {...props} />;
    case 'white': return <GrainScene {...props} dots={NOISE_WHITE} shimmer={1900} />;
    case 'pink': return <GrainScene {...props} dots={NOISE_PINK} shimmer={2700} />;
    case 'green': return <GrainScene {...props} dots={NOISE_GREEN} shimmer={3500} sway={3} />;
    case 'brown': return <GrainScene {...props} dots={NOISE_BROWN} shimmer={4600} sway={5} />;
    case 'breeze': return <BreezeScene {...props} />;
    case 'night': return <NightScene {...props} />;
    case 'thunder': return <ThunderScene {...props} />;
    case 'tent': return <TentScene {...props} />;
    case 'underwater': return <UnderwaterScene {...props} />;
    case 'cabin': return <CabinScene {...props} />;
    case 'train': return <TrainScene {...props} />;
    case 'bowls': return <BowlsScene {...props} />;
    case 'chimes': return <ChimesScene {...props} />;
    case 'purr': return <PurrScene {...props} />;
    case 'dryer': return <DryerScene {...props} />;
    case 'boxfan': return <BoxFanScene {...props} speed={fanSpeed} />;
    case 'ceilingfan': return <CeilingFanScene {...props} speed={fanSpeed} />;
    case 'deskfan': return <DeskFanScene {...props} speed={fanSpeed} />;
    case 'vent': return <VentScene {...props} />;
    default: return <IdleScene color={props.color} />;
  }
}

// ---------------------------------------------------------------------------
// Static tile art for the More hub. Same grammar as the player scenes,
// dialed down to sit behind tile copy; no motion, since nothing is playing
// from a menu.
// ---------------------------------------------------------------------------

const TILE_RAIN_BACK = (() => {
  const r = prng(43);
  return Array.from({ length: 10 }, () => ({
    x: 150 + r() * 165, y: r() * 90, w: 1.1 + r() * 0.3, h: 14 + r() * 14, o: 0.14 + r() * 0.12,
  }));
})();
const TILE_RAIN_FRONT = (() => {
  const r = prng(44);
  return Array.from({ length: 7 }, () => ({
    x: 160 + r() * 152, y: r() * 80, w: 1.8 + r() * 0.5, h: 20 + r() * 18, o: 0.28 + r() * 0.18,
  }));
})();

export function TileScene({
  kind,
  color,
}: {
  kind: 'routines' | 'soundscapes';
  color: string;
}) {
  const accent = solidAccent(color);
  if (kind === 'routines') {
    // A session path: one soft ribbon climbing the tile, three steps along
    // it brightening toward the destination.
    const nodes = [
      { x: 38, y: 118, r: 4.5, o: 0.45 },
      { x: 86, y: 74, r: 5.5, o: 0.65 },
      { x: 130, y: 42, r: 6.5, o: 0.9 },
    ];
    return (
      <View style={styles.tileScene} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 160 160" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill}>
          <Defs>
            <HGrad id="rtPath" color={accent} stops={[[0, 0], [0.35, 0.3], [0.75, 0.3], [1, 0.05]]} />
            <RGrad id="rtAura" color={accent} stops={[[0, 0.16], [1, 0]]} />
            {nodes.map((n, i) => (
              <RGrad key={i} id={`rtNode${i}`} color={accent} stops={[[0, n.o * 0.5], [1, 0]]} />
            ))}
          </Defs>
          <Ellipse cx={128} cy={34} rx={78} ry={54} fill="url(#rtAura)" />
          <Path
            d="M18 130 C52 122 56 84 86 76 S124 52 134 40 L138 44 C126 58 96 82 88 84 S54 128 22 134 Z"
            fill="url(#rtPath)"
          />
          {nodes.map((n, i) => (
            <React.Fragment key={i}>
              <Circle cx={n.x} cy={n.y} r={n.r * 2.6} fill={`url(#rtNode${i})`} />
              <Circle cx={n.x} cy={n.y} r={n.r * 0.42} fill={accent} opacity={n.o} />
            </React.Fragment>
          ))}
        </Svg>
      </View>
    );
  }
  // Soundscapes: a quiet weather medley, rain on the right over a low swell.
  return (
    <View style={styles.tileScene} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill}>
        <Defs>
          <VGrad id="tsStreak" color={accent} stops={[[0, 0], [0.22, 0.55], [0.75, 0.35], [1, 0]]} />
          <RGrad id="tsSheen" color={accent} stops={[[0, 0.14], [1, 0]]} />
          <RGrad id="tsMist" color={accent} stops={[[0, 0.16], [1, 0]]} />
          <VGrad id="tsSwell" color={accent} stops={[[0, 0.18], [1, 0.02]]} />
        </Defs>
        <Ellipse cx={272} cy={6} rx={110} ry={48} fill="url(#tsSheen)" />
        {TILE_RAIN_BACK.map((s, i) => (
          <Rect key={`b${i}`} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.w / 2} fill="url(#tsStreak)" opacity={s.o} />
        ))}
        {TILE_RAIN_FRONT.map((s, i) => (
          <Rect key={`f${i}`} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.w / 2} fill="url(#tsStreak)" opacity={s.o} />
        ))}
        <Path d="M0 112 C60 102 120 120 190 110 S290 98 320 108 L320 140 L0 140 Z" fill="url(#tsSwell)" />
        <Ellipse cx={268} cy={142} rx={130} ry={26} fill="url(#tsMist)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  scene: {
    position: 'absolute', top: 0, bottom: 0, left: 0, right: 0,
    overflow: 'hidden',
  },
  sceneIcon: {
    position: 'absolute', width: 50, height: 50, borderRadius: 25,
    right: 22, top: 16, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  tileScene: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
});
