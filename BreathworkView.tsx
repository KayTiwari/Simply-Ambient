import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  Vibration,
  View,
} from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Polygon } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { buildCueWav } from './lib/binauralMath';
import { maybeRequestReview, recordSessionCompleted } from './lib/rateApp';
import { logPractice } from './App';
import { TECHNIQUES, type Technique } from './lib/content';
import {
  AmbientSurface,
  AmbientVeil,
  EditorialHeader,
  EditorialSection,
  StatusStrip,
} from './AmbientUI';

const STORAGE_HAPTIC = '@simply_ambient_mala_haptic_v1';
const STORAGE_MALA_COUNT = '@simply_ambient_mala_count_v1';
const STORAGE_BREATH_CUES = '@simply_ambient_breath_cues_v1';

// Audio cues per phase: a soft sine blip that rises into an inhale, holds
// level, and falls into an exhale (C5/E5/D5 territory, gentle enough to sit
// under a running binaural tone or soundscape).
const CUE_TONES: Record<'Inhale' | 'Hold' | 'Exhale', [number, number]> = {
  Inhale: [523, 659],
  Hold: [587, 587],
  Exhale: [659, 523],
};
type HapticLevel = 'off' | 'low' | 'high';

type Props = {
  toneIsPlaying: boolean;
  beatHz: number;
  bandName: string;
  bandColor: string;
  requestedTechniqueId?: string | null;
  onRequestedTechniqueHandled?: () => void;
  // False while another tab is showing. The view stays mounted when hidden,
  // so a running session has to be told to stop.
  active?: boolean;
};

export default function BreathworkView({
  toneIsPlaying, beatHz, bandName, bandColor, requestedTechniqueId = null, onRequestedTechniqueHandled,
  active = true,
}: Props) {
  const [activeId, setActiveId] = useState<string | null>(null);
  // A deep link or quick action can open straight into a technique.
  useEffect(() => {
    if (!requestedTechniqueId) return;
    if (TECHNIQUES.some(t => t.id === requestedTechniqueId)) setActiveId(requestedTechniqueId);
    onRequestedTechniqueHandled?.();
  }, [requestedTechniqueId, onRequestedTechniqueHandled]);
  const libraryOffset = useRef(0);
  const technique = TECHNIQUES.find(t => t.id === activeId) ?? null;
  const accent = technique?.color ?? bandColor;

  return (
    <AmbientVeil
      accent={accent}
      strength={technique ? 'deep' : 'standard'}
      active={toneIsPlaying}
      motionHz={beatHz}
    >
      {technique && toneIsPlaying ? (
        <View style={styles.toneStripWrap}>
          <StatusStrip
            accent={bandColor}
            label={`${bandName.toUpperCase()} TONE`}
            detail={`${beatHz} Hz continues underneath`}
            active
            pulse
          />
        </View>
      ) : null}

      {technique ? (
        <BreathSession
          // Keyed so a deep link to another technique starts from that
          // technique's own defaults instead of inheriting a running session.
          key={technique.id}
          technique={technique}
          active={active}
          onBack={() => setActiveId(null)}
        />
      ) : (
        <TechniqueList
          accent={accent}
          initialOffset={libraryOffset.current}
          onOffsetChange={offset => { libraryOffset.current = offset; }}
          onPick={t => setActiveId(t.id)}
          header={(
            <EditorialHeader
              mode="RESTORE"
              title="Follow the breath"
              subtitle="Choose a rhythm for the moment you are in."
              accent={accent}
              glass="soft"
            />
          )}
          status={toneIsPlaying ? (
            <View style={styles.toneStripInList}>
              <StatusStrip
                accent={bandColor}
                label={`${bandName.toUpperCase()} TONE`}
                detail={`${beatHz} Hz continues underneath`}
                active
                pulse
              />
            </View>
          ) : null}
        />
      )}
    </AmbientVeil>
  );
}

// Celebratory buzz when a full mala (108) is completed. Android gets its own
// vibration rhythm (buzz · buzz · long buzz); iOS/others get a timed haptic
// sequence ending on a success "ding" (pattern timings are unreliable on iOS).
// Returns the scheduled timeout ids so the caller can cancel them on unmount.
function malaCompleteBuzz(level: HapticLevel): ReturnType<typeof setTimeout>[] {
  if (level === 'off') return [];
  const high = level === 'high';
  if (Platform.OS === 'android') {
    // [wait, buzz, wait, buzz, wait, long buzz]
    Vibration.vibrate(high ? [0, 240, 120, 240, 120, 500] : [0, 130, 100, 130, 100, 320]);
    return [];
  }
  const big = high ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium;
  const small = high ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light;
  Haptics.impactAsync(small).catch(() => {});
  return [
    setTimeout(() => Haptics.impactAsync(small).catch(() => {}), 150),
    setTimeout(() => Haptics.impactAsync(big).catch(() => {}), 320),
    setTimeout(
      () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
      540,
    ),
  ];
}

function MalaCounter({ accent }: { accent: string }) {
  const [count, setCount] = useState(0);
  const [haptic, setHaptic] = useState<HapticLevel>('low');
  const buzzTimeouts = useRef<ReturnType<typeof setTimeout>[]>([]);
  const target = 108;
  const ratio = Math.min(1, count / target);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_HAPTIC).then(v => {
      if (v === 'off' || v === 'low' || v === 'high') setHaptic(v);
    }).catch(() => {});
    AsyncStorage.getItem(STORAGE_MALA_COUNT).then(v => {
      const n = v == null ? NaN : parseInt(v, 10);
      if (Number.isFinite(n) && n >= 0 && n <= target) setCount(n);
    }).catch(() => {});
  }, []);

  // Cancel any in-flight celebration buzz if the counter unmounts mid-sequence.
  useEffect(() => {
    return () => {
      buzzTimeouts.current.forEach(clearTimeout);
      Vibration.cancel();
    };
  }, []);

  function persistCount(n: number) {
    AsyncStorage.setItem(STORAGE_MALA_COUNT, String(n)).catch(() => {});
  }

  function setHapticPref(p: HapticLevel) {
    setHaptic(p);
    AsyncStorage.setItem(STORAGE_HAPTIC, p).catch(() => {});
    if (p !== 'off') {
      // Preview tap so the user can feel the chosen level
      Haptics.impactAsync(
        p === 'high' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light,
      ).catch(() => {});
    }
  }

  function tap() {
    if (haptic !== 'off') {
      Haptics.impactAsync(
        haptic === 'high' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light,
      ).catch(() => {});
    }
    setCount(c => {
      const next = Math.min(target, c + 1);
      if (next === target && c < target) {
        buzzTimeouts.current = malaCompleteBuzz(haptic);
        // A full mala counts toward the rate-prompt gate; no dialog here so
        // the celebration buzz stays undisturbed.
        recordSessionCompleted().catch(() => {});
      }
      persistCount(next);
      return next;
    });
  }

  return (
    <AmbientSurface accent={accent} quiet style={styles.malaCard}>
      <View style={styles.malaTopRow}>
        <View style={styles.malaTitleGroup}>
          <Text style={[styles.malaEyebrow, { color: accent }]}>QUIET RITUAL</Text>
          <Text style={styles.malaTitle}>One bead at a time</Text>
        </View>
        <View style={[styles.malaCountSeal, { borderColor: accent + '55', backgroundColor: accent + '10' }]}>
          <Text style={[styles.malaCountText, { color: accent }]}>{count}</Text>
          <Text style={styles.malaTargetText}>/ {target}</Text>
        </View>
      </View>
      <Text style={styles.malaIntro}>Keep a tactile count through breath, mantra, or meditation.</Text>
      <View style={styles.malaBar}>
        <View style={[styles.malaBarFill, { width: `${ratio * 100}%`, backgroundColor: accent }]} />
      </View>
      <View style={styles.malaActions}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => { setCount(0); persistCount(0); }}
          accessibilityRole="button"
          accessibilityLabel="Reset mala count to zero"
          style={styles.malaResetBtn}
        >
          <Text style={styles.malaResetText}>Reset</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={tap}
          accessibilityRole="button"
          accessibilityLabel={count >= target ? 'Mala complete' : `Count one bead, ${count} of ${target}`}
          style={[styles.malaCountBtn, { backgroundColor: accent }]}
        >
          <Text style={styles.malaCountBtnText}>{count >= target ? '✓ COMPLETE' : 'COUNT A BEAD'}</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.malaHapticRow}>
        <Text style={styles.malaHapticLabel}>VIBRATION</Text>
        <View style={styles.malaHapticPills}>
          {(['off', 'low', 'high'] as HapticLevel[]).map(p => {
            const active = p === haptic;
            return (
              <TouchableOpacity
                key={p}
                activeOpacity={0.85}
                onPress={() => setHapticPref(p)}
                accessibilityRole="button"
                accessibilityLabel={`Vibration ${p}`}
                accessibilityState={{ selected: active }}
                style={[
                  styles.malaHapticPill,
                  active && { borderColor: accent, backgroundColor: accent + '18' },
                ]}
              >
                <Text style={[styles.malaHapticText, active && { color: accent }]}>
                  {p === 'off' ? 'Off' : p === 'low' ? 'Low' : 'High'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </AmbientSurface>
  );
}

function TechniqueList({
  accent,
  initialOffset,
  onOffsetChange,
  onPick,
  header,
  status,
}: {
  accent: string;
  initialOffset: number;
  onOffsetChange: (offset: number) => void;
  onPick: (t: Technique) => void;
  header: React.ReactNode;
  status?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const restored = useRef(false);
  const calming = TECHNIQUES.filter(t => t.category === 'calming');
  const activating = TECHNIQUES.filter(t => t.category === 'activating');

  const restoreOffset = () => {
    if (restored.current || initialOffset <= 0) return;
    restored.current = true;
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: initialOffset, animated: false });
    });
  };

  return (
    <ScrollView
      ref={scrollRef}
      contentOffset={{ x: 0, y: initialOffset }}
      onContentSizeChange={restoreOffset}
      onScroll={event => onOffsetChange(event.nativeEvent.contentOffset.y)}
      scrollEventThrottle={16}
      stickyHeaderIndices={[0]}
      // Clear the ~80px tab bar rendered by App.tsx plus the safe-area inset.
      contentContainerStyle={{ paddingBottom: insets.bottom + 108, paddingHorizontal: 20 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.libraryStickyHeader}>{header}</View>
      {status}
      <EditorialSection
        index="01"
        eyebrow="RITUAL"
        title="Mark the moment"
        accent={accent}
      />
      <MalaCounter accent="#D9B86C" />

      <EditorialSection
        index="02"
        eyebrow="SETTLE"
        title="Return to stillness"
        accent={accent}
      />
      {calming.map((t, index) => (
        <TechniqueCard key={t.id} index={index + 1} technique={t} onPress={() => onPick(t)} />
      ))}

      <EditorialSection
        index="03"
        eyebrow="AWAKEN"
        title="Gather your energy"
        accent={accent}
      />
      {activating.map((t, index) => (
        <TechniqueCard key={t.id} index={index + 1} technique={t} onPress={() => onPick(t)} />
      ))}
    </ScrollView>
  );
}

function TechniqueCard({
  technique,
  index,
  onPress,
}: {
  technique: Technique;
  index: number;
  onPress: () => void;
}) {
  const Icon = technique.Icon;
  const cadence = technique.phases.map(phase => `${phase.name} ${phase.seconds}s`).join('  ·  ');
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${technique.name}, ${technique.blurb}. Open breathing session.`}
      accessibilityHint="Opens this guided breathing practice"
      style={styles.cardTouch}
    >
      <AmbientSurface accent={technique.color} style={styles.card}>
        <View style={styles.cardRow}>
          <View style={[styles.cardIconSlot, { borderColor: technique.color + '42', backgroundColor: technique.color + '12' }]}>
            <Icon size={28} weight="duotone" color={technique.color} />
          </View>
          <View style={styles.cardCopy}>
            <Text style={[styles.cardIndex, { color: technique.color }]}>PRACTICE {String(index).padStart(2, '0')}</Text>
            <Text style={styles.cardName}>{technique.name}</Text>
            <Text style={[styles.cardBlurb, { color: technique.color }]}>{technique.blurb}</Text>
          </View>
        </View>
        <Text style={styles.cardDescription}>{technique.description}</Text>
        <View style={styles.cardMetaRow}>
          <Text style={styles.cardCadence}>{cadence}</Text>
          <Text style={[styles.cardMudra, { color: technique.color }]}>{technique.mudra.name}</Text>
        </View>
      </AmbientSurface>
    </TouchableOpacity>
  );
}

// ===========================================================================
//   BreathSession
// ===========================================================================

type Visual = 'circle' | 'mandala';

// Session length choices. null = endless (the original behavior).
const CYCLE_CHOICES: Array<number | null> = [null, 5, 10, 20];

// Soft tick on each phase change so eyes-closed practice can follow along.
// Native only; web has no haptics.
function phaseTick() {
  if (Platform.OS === 'web') return;
  Haptics.selectionAsync().catch(() => {});
}

// A session ended by hand still counts toward the practice calendar once it
// has run this long. Endless is the default length for most techniques, so
// without this most breath practice would never be logged.
const KEEP_AWAKE_TAG = 'breath-practice';
const BREATH_PRACTICE_MIN_MS = 60 * 1000;

function BreathSession({
  technique, active, onBack,
}: { technique: Technique; active: boolean; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const [playing, setPlaying] = useState(false);
  // Leaving the Breathe tab ends the session. Otherwise the phase timer,
  // haptic ticks, and cues would keep running behind another tab.
  useEffect(() => {
    if (!active) setPlaying(false);
  }, [active]);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(technique.phases[0].seconds);
  const [cycle, setCycle] = useState(0);
  const [visual, setVisual] = useState<Visual>('circle');
  const activating = technique.category === 'activating';
  const [targetCycles, setTargetCycles] = useState<number | null>(activating ? 5 : null);
  const [complete, setComplete] = useState(false);

  // Audio cues for eyes-closed practice: a soft blip on each phase change,
  // played through its own tiny players so it layers over any running
  // binaural tone, soundscape, or imported audio.
  const [cuesOn, setCuesOn] = useState(false);
  const [cuesReady, setCuesReady] = useState(Platform.OS === 'web');
  const cuesOnRef = useRef(false);
  useEffect(() => { cuesOnRef.current = cuesOn; }, [cuesOn]);
  const cuePlayersRef = useRef<Partial<Record<keyof typeof CUE_TONES, AudioPlayer>>>({});
  const webCueCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_BREATH_CUES).then(v => {
      if (v === '1') setCuesOn(true);
    }).catch(() => {});
    return () => {
      Object.values(cuePlayersRef.current).forEach(p => {
        try { p?.release(); } catch {}
        try { (p as any)?.remove?.(); } catch {}
      });
      cuePlayersRef.current = {};
      if (webCueCtxRef.current) {
        try { webCueCtxRef.current.close(); } catch {}
        webCueCtxRef.current = null;
      }
    };
  }, []);

  function setCuesPref(on: boolean) {
    setCuesOn(on);
    AsyncStorage.setItem(STORAGE_BREATH_CUES, on ? '1' : '0').catch(() => {});
    if (on && Platform.OS === 'web') {
      try {
        if (!webCueCtxRef.current) {
          const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
          webCueCtxRef.current = new AC();
        }
        webCueCtxRef.current?.resume().catch(() => {});
      } catch {}
    }
  }

  // Prepare the complete native cue set atomically when the practice opens.
  // Keeping partial players out of the shared ref avoids an off/on toggle
  // leaving one phase without a sound.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let cancelled = false;
    const prepared: Partial<Record<keyof typeof CUE_TONES, AudioPlayer>> = {};
    (async () => {
      try {
        for (const name of Object.keys(CUE_TONES) as Array<keyof typeof CUE_TONES>) {
          const [f0, f1] = CUE_TONES[name];
          const path = `${FileSystem.cacheDirectory}breath-cue-${name.toLowerCase()}.wav`;
          // The cue content never changes, so only write it once. Rewriting
          // on every session raced the previous session's players, which can
          // still hold the file while their release settles, and a player
          // fed a mid-truncation file loads fine but plays silence.
          const info = await FileSystem.getInfoAsync(path).catch(() => null);
          if (!info?.exists) {
            await FileSystem.writeAsStringAsync(path, buildCueWav(f0, f1), {
              encoding: FileSystem.EncodingType.Base64,
            });
          }
          if (cancelled) break;
          const player = createAudioPlayer({ uri: path });
          player.volume = 0.5;
          prepared[name] = player;
        }
        if (cancelled) {
          Object.values(prepared).forEach(player => {
            try { player?.release(); } catch {}
            try { (player as any)?.remove?.(); } catch {}
          });
          return;
        }
        cuePlayersRef.current = prepared;
        setCuesReady(true);
      } catch (e) {
        console.warn('[breath-cues] prepare failed', String(e));
        Object.values(prepared).forEach(player => {
          try { player?.release(); } catch {}
          try { (player as any)?.remove?.(); } catch {}
        });
        // Let sessions run silently instead of leaving Begin disabled on
        // "PREPARING AUDIO" forever. playCue skips a missing player.
        if (!cancelled) setCuesReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  async function playCue(name: keyof typeof CUE_TONES) {
    if (!cuesOnRef.current) return;
    const [f0, f1] = CUE_TONES[name];
    if (Platform.OS === 'web') {
      try {
        if (!webCueCtxRef.current) {
          const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
          webCueCtxRef.current = new AC();
        }
        const ctx = webCueCtxRef.current!;
        if (ctx.state === 'suspended') await ctx.resume();
        if (!cuesOnRef.current || ctx.state !== 'running') return;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f0, t);
        osc.frequency.linearRampToValueAtTime(f1, t + 0.24);
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.2, t + 0.02);
        gain.gain.linearRampToValueAtTime(0, t + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.32);
      } catch {}
      return;
    }
    const player = cuePlayersRef.current[name];
    if (!player) {
      console.warn('[breath-cues] no player for', name);
      return;
    }
    try {
      await player.seekTo(0);
      if (!cuesOnRef.current) return;
      player.play();
    } catch (e) {
      console.warn('[breath-cues] play failed', name, String(e));
    }
  }

  // Read by the phase loop through a ref so changing the length mid-session
  // takes effect at the next cycle boundary without restarting the loop.
  const targetCyclesRef = useRef<number | null>(null);
  useEffect(() => {
    targetCyclesRef.current = targetCycles;
  }, [targetCycles]);

  // 0 = fully exhaled (petals retracted) ↔ 1 = fully inhaled (petals expanded).
  const breath = useRef(new Animated.Value(0)).current;
  // Continuous rotation 0..1 looping.
  const orbit = useRef(new Animated.Value(0)).current;
  // Rotation of the central polygon (counter-rotates).
  const centerSpin = useRef(new Animated.Value(0)).current;
  // Crossfade between the two visualizers (0 = circle, 1 = mandala). Both stay
  // mounted so the native-driven breath animation never detaches mid-phase.
  const visualFade = useRef(new Animated.Value(0)).current;

  const totalCycleMs = useMemo(
    () => technique.phases.reduce((s, p) => s + p.seconds * 1000, 0),
    [technique],
  );
  const calming = technique.category === 'calming';
  const orbitDuration = calming ? Math.max(20000, totalCycleMs * 3) : Math.max(8000, totalCycleMs * 3);
  const centerDuration = calming ? 40000 : 16000;

  // Continuous orbit + center spin (only while playing).
  useEffect(() => {
    if (!playing) {
      orbit.stopAnimation();
      centerSpin.stopAnimation();
      return;
    }
    orbit.setValue(0);
    centerSpin.setValue(0);
    const o = Animated.loop(
      Animated.timing(orbit, { toValue: 1, duration: orbitDuration, easing: Easing.linear, useNativeDriver: true }),
    );
    const c = Animated.loop(
      Animated.timing(centerSpin, { toValue: 1, duration: centerDuration, easing: Easing.linear, useNativeDriver: true }),
    );
    o.start();
    c.start();
    return () => { o.stop(); c.stop(); };
  }, [playing, orbit, centerSpin, orbitDuration, centerDuration]);

  // Crossfade when the user switches visualizer. Both layers remain mounted, so
  // breath/orbit keep running and the swap is seamless instead of freezing.
  useEffect(() => {
    Animated.timing(visualFade, {
      toValue: visual === 'mandala' ? 1 : 0,
      duration: 360,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [visual, visualFade]);

  // Phase loop: drives `breath` and the timer text.
  useEffect(() => {
    if (!playing) return;
    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let intervalId: ReturnType<typeof setInterval> | null = null;
    let currentAnim: Animated.CompositeAnimation | null = null;
    let cyc = 0;
    let started = false;
    const startedAt = Date.now();

    const finishSession = () => {
      setPlaying(false);
      setComplete(true);
      if (Platform.OS !== 'web') {
        try {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        } catch {}
      }
      recordSessionCompleted().catch(() => {});
      logPractice('breath').catch(() => {});
      // A finished breath session is the calmest good moment in the app, so
      // it is the one place the (heavily gated, once-ever) review dialog may
      // appear. Delayed so the "Complete" state lands first.
      setTimeout(() => { maybeRequestReview().catch(() => {}); }, 1500);
    };

    const runPhase = (idx: number) => {
      if (cancelled) return;
      const phase = technique.phases[idx];
      if (idx === 0) {
        cyc += 1;
        const target = targetCyclesRef.current;
        if (target != null && cyc > target) {
          finishSession();
          return;
        }
      }
      // Skip the haptic tick on the very first phase; it fires on changes
      // only. The audio cue sounds on every phase, including the first, so
      // eyes-closed users get a clear start signal.
      if (started) phaseTick();
      started = true;
      void playCue(phase.name);
      setPhaseIdx(idx);
      setSecondsLeft(phase.seconds);
      if (idx === 0) {
        setCycle(cyc);
      }

      // During Hold the breath value freezes. No motion in/out.
      if (phase.name === 'Inhale') {
        currentAnim = Animated.timing(breath, {
          toValue: phase.target ?? 1,
          duration: phase.seconds * 1000,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        });
        currentAnim.start();
      } else if (phase.name === 'Exhale') {
        currentAnim = Animated.timing(breath, {
          toValue: phase.target ?? 0,
          duration: phase.seconds * 1000,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        });
        currentAnim.start();
      }

      let remaining = phase.seconds;
      intervalId = setInterval(() => {
        if (cancelled) return;
        remaining -= 1;
        // Clamp to 1: the final interval tick races the phase timeout, so
        // letting it show 0 makes short (1s) phases flash 0 or never tick.
        setSecondsLeft(Math.max(1, remaining));
      }, 1000);

      timeoutId = setTimeout(() => {
        if (intervalId) clearInterval(intervalId);
        if (cancelled) return;
        runPhase((idx + 1) % technique.phases.length);
      }, phase.seconds * 1000);
    };

    runPhase(0);

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
      if (intervalId) clearInterval(intervalId);
      if (currentAnim) currentAnim.stop();
      // Logging is once per day per kind, so a counted session that already
      // logged in finishSession is unaffected.
      if (Date.now() - startedAt >= BREATH_PRACTICE_MIN_MS) {
        logPractice('breath').catch(() => {});
      }
    };
  }, [playing, technique, breath]);

  // Keep the screen on while a practice runs. The pacing lives on screen, and
  // Android pauses the phase timers once the phone locks itself.
  useEffect(() => {
    if (!playing) return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => { deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {}); };
  }, [playing]);

  // "Complete" shows briefly, then the session settles back to Ready.
  useEffect(() => {
    if (!complete) return;
    const t = setTimeout(() => setComplete(false), 3000);
    return () => clearTimeout(t);
  }, [complete]);

  // Reset when stopped or technique changes.
  useEffect(() => {
    if (!playing) {
      Animated.timing(breath, { toValue: 0, duration: 500, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
      setPhaseIdx(0);
      setSecondsLeft(technique.phases[0].seconds);
      setCycle(0);
    }
  }, [playing, technique, breath]);

  const phase = technique.phases[phaseIdx];
  const circleOpacity = visualFade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const mandalaOpacity = visualFade;
  const phaseLabel = complete ? 'Complete' : playing ? phase.name : 'Ready';
  const targetLabel = targetCycles == null ? 'Endless practice' : `${targetCycles} cycle practice`;
  const cycleChoices = activating ? [5, 10] : CYCLE_CHOICES;
  const togglePractice = () => {
    if (!playing && cuesOn && !cuesReady) return;
    if (!playing && Platform.OS === 'web') {
      webCueCtxRef.current?.resume().catch(() => {});
    }
    setComplete(false);
    setPlaying(current => !current);
  };

  return (
    <ScrollView
      // Clear the ~80px tab bar rendered by App.tsx plus the safe-area inset,
      // so the mudra card at the bottom is never hidden behind the tab icons.
      contentContainerStyle={[styles.sessionWrap, { paddingBottom: insets.bottom + 108 }]}
      showsVerticalScrollIndicator={false}
    >
      <TouchableOpacity
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel="Back to technique list"
        style={styles.backBtn}
      >
        <Text style={styles.backText}>‹  ALL PRACTICES</Text>
      </TouchableOpacity>

      <Text style={[styles.sessionEyebrow, { color: technique.color }]}>GUIDED PRACTICE</Text>
      <Text accessibilityRole="header" style={styles.sessionName}>{technique.name}</Text>
      <Text style={[styles.sessionBlurb, { color: technique.color }]}>{technique.blurb}</Text>
      <View style={styles.sessionStatus}>
        {/* Screen readers hear this line, which changes once per phase. The
            strip below ticks every second, and as a live region it had the
            reader counting the whole session aloud over the breath cues. */}
        <Text style={styles.sessionStatusSpoken} accessibilityLiveRegion="polite">
          {playing ? `${phaseLabel}, cycle ${cycle}` : `${phaseLabel}. ${targetLabel}`}
        </Text>
        <View aria-hidden>
          <StatusStrip
            accent={technique.color}
            label={phaseLabel.toUpperCase()}
            detail={playing ? `${secondsLeft}s · cycle ${cycle}` : targetLabel}
            active={playing || complete}
            pulse={playing}
          />
        </View>
      </View>
      {activating ? (
        <View style={[styles.activatingNotice, { borderColor: technique.color + '45' }]}>
          <Text style={[styles.activatingNoticeLabel, { color: technique.color }]}>SHORT PRACTICE</Text>
          <Text style={styles.activatingNoticeText}>Active rhythm · stay seated · stop if light-headed</Text>
        </View>
      ) : null}

      <AmbientSurface accent={technique.color} quiet style={styles.controlDeck}>
        <View style={styles.controlHeadingRow}>
          <Text style={styles.controlEyebrow}>SESSION SHAPE</Text>
          <Text style={[styles.controlValue, { color: technique.color }]}>{targetLabel}</Text>
        </View>
        <View style={styles.visualToggle}>
          <TouchableOpacity
            onPress={() => setVisual('circle')}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Circle visual"
            accessibilityState={{ selected: visual === 'circle' }}
            style={[
              styles.toggleBtn,
              visual === 'circle' && {
                backgroundColor: technique.color + '22',
                borderColor: technique.color,
              },
            ]}
          >
            <Text style={[styles.toggleText, visual === 'circle' && { color: technique.color }]}>○ Circle</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setVisual('mandala')}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Mandala visual"
            accessibilityState={{ selected: visual === 'mandala' }}
            style={[
              styles.toggleBtn,
              visual === 'mandala' && {
                backgroundColor: technique.color + '22',
                borderColor: technique.color,
              },
            ]}
          >
            <Text style={[styles.toggleText, visual === 'mandala' && { color: technique.color }]}>✦ Mandala</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.lengthRow}>
          {cycleChoices.map(c => {
            const active = c === targetCycles;
            const label = c == null ? 'Endless' : `${c} cycles`;
            return (
              <TouchableOpacity
                key={c ?? 'endless'}
                activeOpacity={0.85}
                onPress={() => { setTargetCycles(c); setComplete(false); }}
                accessibilityRole="button"
                accessibilityLabel={c == null ? 'Endless session' : `End after ${c} cycles`}
                accessibilityState={{ selected: active }}
                style={[
                  styles.lengthPill,
                  active && {
                    backgroundColor: technique.color + '22',
                    borderColor: technique.color,
                  },
                ]}
              >
                <Text style={[styles.lengthText, active && { color: technique.color }]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          activeOpacity={0.86}
          onPress={() => setCuesPref(!cuesOn)}
          accessibilityRole="switch"
          accessibilityLabel="Eyes-closed phase tones"
          accessibilityHint="Plays a rising tone for inhale, a steady tone for hold, and a falling tone for exhale."
          accessibilityState={{ checked: cuesOn }}
          accessibilityValue={{ text: cuesOn ? (cuesReady ? 'On' : 'Preparing') : 'Off' }}
          style={[
            styles.audioCueControl,
            cuesOn && { backgroundColor: technique.color + '16', borderColor: technique.color + '88' },
          ]}
        >
          <View style={styles.audioCueCopy}>
            <Text style={[styles.audioCueEyebrow, cuesOn && { color: technique.color }]}>EYES-CLOSED AUDIO</Text>
            <Text style={styles.audioCueTitle}>Phase tones</Text>
            <Text style={styles.audioCueDetail}>Rising inhale · steady hold · falling exhale</Text>
          </View>
          <View style={[
            styles.audioCueState,
            cuesOn && { backgroundColor: technique.color, borderColor: technique.color },
          ]}>
            <Text style={[styles.audioCueStateText, cuesOn && styles.audioCueStateTextOn]}>
              {cuesOn ? (cuesReady ? 'ON' : '…') : 'OFF'}
            </Text>
          </View>
        </TouchableOpacity>
      </AmbientSurface>

      <AmbientSurface accent={technique.color} style={styles.breathChamber}>
        <View style={styles.chamberTopRow}>
          <View>
            <Text style={[styles.chamberEyebrow, { color: technique.color }]}>BREATHING CHAMBER</Text>
            <Text style={styles.chamberInstruction}>
              {playing
                ? 'Stay with the current phase'
                : cuesOn && !cuesReady
                  ? 'Preparing your phase tones…'
                  : 'Begin when your body feels ready'}
            </Text>
          </View>
          <View style={[styles.chamberLiveDot, { borderColor: technique.color + '55' }]}>
            <View style={[styles.chamberLiveDotCore, { backgroundColor: technique.color, opacity: playing ? 1 : 0.35 }]} />
          </View>
        </View>

        <TouchableOpacity
          activeOpacity={0.94}
          onPress={togglePractice}
          accessibilityRole="button"
          accessibilityLabel={playing ? 'End breathing practice' : 'Begin breathing practice'}
          accessibilityHint="The breathing visual is also the start and stop control."
          accessibilityState={{ disabled: !playing && cuesOn && !cuesReady }}
          disabled={!playing && cuesOn && !cuesReady}
          style={styles.visualStack}
        >
          <Animated.View
            style={[styles.visualLayer, { opacity: circleOpacity }]}
            pointerEvents="none"
          >
            <BreathCircle
              breath={breath}
              color={technique.color}
              phaseLabel={phaseLabel}
              phaseCount={playing ? secondsLeft : 0}
              cycle={playing ? cycle : 0}
              active={playing || complete}
            />
          </Animated.View>
          <Animated.View
            style={[styles.visualLayer, { opacity: mandalaOpacity }]}
            pointerEvents="none"
          >
            <BreathMandala
              breath={breath}
              orbit={orbit}
              centerSpin={centerSpin}
              color={technique.color}
              phaseLabel={phaseLabel}
              phaseCount={playing ? secondsLeft : 0}
              cycle={playing ? cycle : 0}
              active={playing || complete}
            />
          </Animated.View>
        </TouchableOpacity>

        <View style={styles.phasePath} accessibilityLiveRegion="polite">
          {technique.phases.map((item, index) => {
            const current = playing && index === phaseIdx;
            return (
              <View key={`${item.name}-${index}`} style={styles.phasePathItem}>
                <View style={[
                  styles.phasePathRule,
                  { backgroundColor: current ? technique.color : 'rgba(255,255,255,0.10)' },
                ]} />
                <Text style={[styles.phasePathName, current && { color: technique.color }]}>{item.name}</Text>
                <Text style={styles.phasePathTime}>{item.seconds}s</Text>
              </View>
            );
          })}
        </View>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={togglePractice}
          accessibilityRole="button"
          accessibilityLabel={playing ? 'Stop breathing session' : 'Start breathing session'}
          accessibilityState={{ disabled: !playing && cuesOn && !cuesReady }}
          disabled={!playing && cuesOn && !cuesReady}
          style={[
            styles.playBtn,
            {
              backgroundColor: playing ? 'rgba(255,255,255,0.94)' : technique.color,
              shadowColor: technique.color,
            },
          ]}
        >
          <Text style={styles.playBtnText}>
            {playing ? 'END PRACTICE' : cuesOn && !cuesReady ? 'PREPARING AUDIO' : 'BEGIN PRACTICE'}
          </Text>
        </TouchableOpacity>
      </AmbientSurface>

      <EditorialSection
        index="02"
        eyebrow="FORM"
        title="A little guidance"
        subtitle="Use the visual as a suggestion; your breath sets the pace."
        accent={technique.color}
      />
      <AmbientSurface accent={technique.color} quiet style={styles.guidanceBlock}>
        <Text style={styles.sessionDescription}>{technique.description}</Text>
        <View style={styles.guidanceRule} />
        <Text style={[styles.mudraLabel, { color: technique.color }]}>
          MUDRA · {technique.mudra.name.toUpperCase()}
        </Text>
        <Text style={styles.mudraText}>{technique.mudra.instruction}</Text>
      </AmbientSurface>
    </ScrollView>
  );
}

// ===========================================================================
//   BreathCircle. Minimal circle that scales with breath
// ===========================================================================

type CircleProps = {
  breath: Animated.Value;
  color: string;
  phaseLabel: string;
  phaseCount: number;
  cycle: number;
  active: boolean;
};

function BreathCircle({ breath, color, phaseLabel, phaseCount, cycle, active }: CircleProps) {
  const scale = breath.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1.0] });
  return (
    <View style={styles.circleWrap}>
      <View style={[styles.outerHalo, { borderColor: color + '33' }]} />
      <Animated.View
        style={[
          styles.circle,
          {
            backgroundColor: color + '22',
            borderColor: color,
            transform: [{ scale }],
          },
        ]}
      />
      <View pointerEvents="none" style={styles.circleLabelWrap}>
        <Text style={[styles.phaseText, { color: active ? color : '#ffffff66' }]}>
          {phaseLabel}
        </Text>
        {active && phaseCount > 0 && <Text style={styles.phaseCount}>{phaseCount}</Text>}
        {active && cycle > 0 && <Text style={styles.cycleText}>cycle {cycle}</Text>}
      </View>
    </View>
  );
}

// ===========================================================================
//   BreathMandala. Animated lotus / cymatic mandala
// ===========================================================================

const MANDALA_SIZE = 280;

function LotusMandalaSvg({
  color,
  size,
  variant,
}: {
  color: string;
  size: number;
  variant: 'lace' | 'outer' | 'middle' | 'inner';
}) {
  const center = size / 2;
  const config = {
    lace: {
      count: 32, ringRatio: 0.43, offsetRatio: 0.32,
      petalRxRatio: 0.019, petalRyRatio: 0.16,
      strokeOpacity: 0.52, fillOpacity: 0.018,
    },
    outer: {
      count: 24, ringRatio: 0.405, offsetRatio: 0.30,
      petalRxRatio: 0.026, petalRyRatio: 0.145,
      strokeOpacity: 0.62, fillOpacity: 0.028,
    },
    middle: {
      count: 16, ringRatio: 0.38, offsetRatio: 0.27,
      petalRxRatio: 0.038, petalRyRatio: 0.14,
      strokeOpacity: 0.70, fillOpacity: 0.04,
    },
    inner: {
      count: 12, ringRatio: 0.34, offsetRatio: 0.22,
      petalRxRatio: 0.055, petalRyRatio: 0.13,
      strokeOpacity: 0.78, fillOpacity: 0.052,
    },
  }[variant];
  const count = config.count;
  const ringR = size * config.ringRatio;
  const petalCy = center - size * config.offsetRatio;
  const petalRx = size * config.petalRxRatio;
  const petalRy = size * config.petalRyRatio;
  const polarPoints = (pointCount: number, outerR: number, innerR: number, offsetDeg = -90) => (
    Array.from({ length: pointCount * 2 }).map((_, index) => {
      const angle = ((offsetDeg + index * 180 / pointCount) * Math.PI) / 180;
      const radius = index % 2 === 0 ? outerR : innerR;
      return `${center + Math.cos(angle) * radius},${center + Math.sin(angle) * radius}`;
    }).join(' ')
  );

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Circle cx={center} cy={center} r={ringR * 1.08} fill="none" stroke={color} strokeOpacity={0.11} strokeWidth={0.8} />
      <Circle cx={center} cy={center} r={ringR} fill="none" stroke={color} strokeOpacity={0.20} strokeWidth={0.9} />
      <Circle cx={center} cy={center} r={ringR * 0.72} fill="none" stroke={color} strokeOpacity={0.13} strokeWidth={0.75} />

      {(variant === 'lace' || variant === 'outer') ? (
        Array.from({ length: count / 2 }).map((_, i) => {
          const angle = (360 / (count / 2)) * i + 360 / count;
          return (
            <G key={`ray-${i}`} transform={`rotate(${angle} ${center} ${center})`}>
              <Line
                x1={center}
                y1={center - ringR * 0.54}
                x2={center}
                y2={center - ringR * 1.14}
                stroke={color}
                strokeOpacity={variant === 'lace' ? 0.16 : 0.13}
                strokeWidth={0.75}
              />
            </G>
          );
        })
      ) : null}

      {Array.from({ length: count }).map((_, i) => {
        const angle = (360 / count) * i;
        return (
          <G key={`petal-${i}`} transform={`rotate(${angle} ${center} ${center})`}>
            <Ellipse
              cx={center}
              cy={petalCy}
              rx={petalRx}
              ry={petalRy}
              fill={color}
              fillOpacity={config.fillOpacity}
              stroke={color}
              strokeOpacity={config.strokeOpacity}
              strokeWidth={variant === 'lace' ? 0.8 : 0.95}
            />
          </G>
        );
      })}

      {(variant === 'outer' || variant === 'middle') ? (
        Array.from({ length: count }).map((_, i) => {
          const angle = (360 / count) * i + 180 / count;
          return (
            <G key={`woven-petal-${i}`} transform={`rotate(${angle} ${center} ${center})`}>
              <Ellipse
                cx={center}
                cy={center - size * config.offsetRatio * 0.72}
                rx={petalRx * 0.62}
                ry={petalRy * 0.64}
                fill="none"
                stroke={color}
                strokeOpacity={variant === 'outer' ? 0.28 : 0.38}
                strokeWidth={0.75}
              />
            </G>
          );
        })
      ) : null}

      {Array.from({ length: count }).map((_, i) => {
        const angle = (2 * Math.PI * i) / count - Math.PI / 2;
        const r = ringR * 1.075;
        return (
          <Circle
            key={`bead-${i}`}
            cx={center + Math.cos(angle) * r}
            cy={center + Math.sin(angle) * r}
            r={variant === 'inner' ? Math.max(1.1, size * 0.012) : Math.max(0.8, size * 0.005)}
            fill={color}
            fillOpacity={variant === 'lace' ? 0.42 : 0.68}
          />
        );
      })}

      {variant === 'middle' ? (
        <>
          <Polygon
            points={polarPoints(8, ringR * 0.66, ringR * 0.38, -90)}
            fill="none"
            stroke={color}
            strokeOpacity={0.22}
            strokeWidth={0.8}
          />
          <Polygon
            points={polarPoints(8, ringR * 0.66, ringR * 0.38, -67.5)}
            fill="none"
            stroke={color}
            strokeOpacity={0.14}
            strokeWidth={0.7}
          />
        </>
      ) : null}

      {variant === 'inner' ? (
        <>
          {Array.from({ length: 6 }).map((_, i) => {
            const angle = (i * Math.PI) / 3 - Math.PI / 2;
            const orbitR = ringR * 0.28;
            return (
              <Circle
                key={`flower-${i}`}
                cx={center + Math.cos(angle) * orbitR}
                cy={center + Math.sin(angle) * orbitR}
                r={ringR * 0.27}
                fill="none"
                stroke={color}
                strokeOpacity={0.34}
                strokeWidth={0.75}
              />
            );
          })}
          <Circle cx={center} cy={center} r={ringR * 0.27} fill="none" stroke={color} strokeOpacity={0.42} strokeWidth={0.8} />
          <Polygon
            points={polarPoints(6, ringR * 0.54, ringR * 0.26, -90)}
            fill="none"
            stroke={color}
            strokeOpacity={0.24}
            strokeWidth={0.75}
          />
        </>
      ) : null}
    </Svg>
  );
}

type MandalaProps = {
  breath: Animated.Value;
  orbit: Animated.Value;
  centerSpin: Animated.Value;
  color: string;
  phaseLabel: string;
  phaseCount: number;
  cycle: number;
  active: boolean;
};

// Layered lotus rings rotate independently; all breathe together.
const MANDALA_LAYERS: Array<{
  variant: 'lace' | 'outer' | 'middle' | 'inner';
  sizeRatio: number;
  rotateSource: 'orbit' | 'orbitReverse' | 'center';
  opacity: number;
}> = [
  { variant: 'lace', sizeRatio: 1.0, rotateSource: 'orbit', opacity: 0.72 },
  { variant: 'outer', sizeRatio: 0.88, rotateSource: 'orbitReverse', opacity: 0.82 },
  { variant: 'middle', sizeRatio: 0.68, rotateSource: 'center', opacity: 0.90 },
  { variant: 'inner', sizeRatio: 0.49, rotateSource: 'orbit', opacity: 0.96 },
];

function BreathMandala({
  breath, orbit, centerSpin, color,
  phaseLabel, phaseCount, cycle, active,
}: MandalaProps) {
  const orbitFwd = orbit.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const orbitRev = orbit.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] });
  const centerFwd = centerSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  // All polygons grow together on inhale, contract on exhale.
  const stackScale = breath.interpolate({ inputRange: [0, 1], outputRange: [0.60, 1.0] });
  const coreScale = breath.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.035] });

  return (
    <View style={styles.mandalaWrap}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.absCenter,
          styles.mandalaGlow,
          {
            borderColor: color,
            shadowColor: color,
            transform: [{ scale: stackScale }],
          },
        ]}
      />

      {MANDALA_LAYERS.map((layer, i) => {
        const size = layer.sizeRatio * MANDALA_SIZE;
        const rotation =
          layer.rotateSource === 'orbit' ? orbitFwd :
          layer.rotateSource === 'orbitReverse' ? orbitRev :
          centerFwd;
        return (
          <Animated.View
            key={i}
            pointerEvents="none"
            style={[
              styles.absCenter,
              {
                width: size,
                height: size,
                transform: [{ scale: stackScale }, { rotate: rotation }],
              },
              { opacity: layer.opacity },
            ]}
          >
            <LotusMandalaSvg
              variant={layer.variant}
              size={size}
              color={color}
            />
          </Animated.View>
        );
      })}

      <Animated.View
        pointerEvents="none"
        style={[
          styles.absCenter,
          styles.mandalaCore,
          {
            borderColor: color + '70',
            backgroundColor: 'rgba(10,11,29,0.76)',
            shadowColor: color,
            transform: [{ scale: coreScale }],
          },
        ]}
      >
        <View style={[styles.mandalaCoreInner, { borderColor: color + '40' }]} />
      </Animated.View>

      {/* Phase label overlay. Centered atop the stack */}
      <View pointerEvents="none" style={styles.absCenter}>
        <View style={styles.labelInner}>
          <Text style={[styles.phaseText, { color: active ? color : '#ffffff66' }]}>
            {phaseLabel}
          </Text>
          {active && phaseCount > 0 && (
            <Text style={styles.phaseCount}>{phaseCount}</Text>
          )}
          {active && cycle > 0 && (
            <Text style={styles.cycleText}>cycle {cycle}</Text>
          )}
        </View>
      </View>
    </View>
  );
}

// ===========================================================================
//   Styles
// ===========================================================================

const styles = StyleSheet.create({
  toneStripWrap: { paddingHorizontal: 20, marginTop: -4, marginBottom: 3 },
  toneStripInList: { marginTop: 4, marginBottom: 3 },
  libraryStickyHeader: { marginHorizontal: -20, zIndex: 30 },

  // Practice library. Each card reads as a small editorial object rather
  // than a row in a settings list.
  cardTouch: { marginBottom: 12, borderRadius: 26 },
  card: {
    paddingHorizontal: 17,
    paddingVertical: 17,
    minHeight: 190,
  },
  cardIndex: { fontSize: 8.5, fontWeight: '800', letterSpacing: 2.2, marginBottom: 4 },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  cardIconSlot: {
    width: 54, height: 54, borderRadius: 18, marginRight: 13, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  cardCopy: { flex: 1, minWidth: 0 },
  cardName: {
    color: '#FFFDFE', fontFamily: 'CormorantGaramond_500Medium',
    fontSize: 25, lineHeight: 27, letterSpacing: 0.2,
  },
  cardBlurb: { fontSize: 10, marginTop: 3, letterSpacing: 1.7, fontWeight: '700' },
  cardDescription: { color: '#B9B6C6', fontSize: 12, marginTop: 14, lineHeight: 18 },
  cardMetaRow: {
    flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between',
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.075)',
    marginTop: 14, paddingTop: 11, gap: 12,
  },
  cardCadence: { color: '#A4A2B3', fontSize: 8.5, lineHeight: 13, letterSpacing: 0.5, flex: 1 },
  cardMudra: {
    fontSize: 8.5, letterSpacing: 1.3,
    fontWeight: '800', textTransform: 'uppercase', textAlign: 'right',
  },

  // Mala is intentionally quieter and more tactile than the guided library.
  malaCard: {
    padding: 18,
  },
  malaTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  malaTitleGroup: { flex: 1, paddingRight: 12 },
  malaEyebrow: { fontSize: 8.5, fontWeight: '800', letterSpacing: 2.2, marginBottom: 5 },
  malaTitle: {
    color: '#FAF8FF', fontFamily: 'CormorantGaramond_500Medium',
    fontSize: 24, lineHeight: 26,
  },
  malaCountSeal: {
    minWidth: 68, height: 52, borderRadius: 18, borderWidth: 1,
    paddingHorizontal: 10, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center',
  },
  malaCountText: {
    fontFamily: 'CormorantGaramond_500Medium', fontSize: 27, lineHeight: 31,
  },
  malaTargetText: { color: '#A5A3B1', fontSize: 10, marginLeft: 3 },
  malaIntro: { color: '#A8A5B5', fontSize: 11.5, lineHeight: 17, marginTop: 11, maxWidth: 280 },
  malaBar: {
    height: 3, marginTop: 15,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 2, overflow: 'hidden',
  },
  malaBarFill: { height: '100%' },
  malaActions: { flexDirection: 'row', alignItems: 'center', marginTop: 14, gap: 8 },
  malaResetBtn: {
    minHeight: 46, paddingHorizontal: 16,
    borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)',
    backgroundColor: 'rgba(255,255,255,0.035)', alignItems: 'center', justifyContent: 'center',
  },
  malaResetText: { color: '#B4B1C0', fontSize: 10, fontWeight: '700', letterSpacing: 1.2 },
  malaCountBtn: {
    flex: 1, minHeight: 46, borderRadius: 999,
    alignItems: 'center', justifyContent: 'center',
  },
  malaCountBtnText: { color: '#0B0B1F', fontSize: 10.5, fontWeight: '900', letterSpacing: 2.2 },
  malaHapticRow: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14, paddingTop: 12, gap: 8,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.07)',
  },
  malaHapticLabel: { color: '#A4A2B2', fontSize: 8.5, letterSpacing: 1.9, fontWeight: '800' },
  malaHapticPills: { flexDirection: 'row', gap: 6 },
  malaHapticPill: {
    minHeight: 30, paddingHorizontal: 11, justifyContent: 'center',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)',
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  malaHapticText: { color: '#A5A2B2', fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },

  // Guided session. A slim setup rail feeding one dominant visual chamber.
  sessionWrap: { paddingHorizontal: 20 },
  backBtn: {
    alignSelf: 'flex-start', minHeight: 44, paddingVertical: 9, paddingHorizontal: 2,
    justifyContent: 'center',
  },
  backText: { color: '#AAA7B6', fontSize: 9, fontWeight: '800', letterSpacing: 1.8 },
  sessionEyebrow: { fontSize: 8.5, fontWeight: '800', letterSpacing: 2.4, marginTop: 7 },
  sessionName: {
    color: '#FFFDFE',
    fontFamily: 'CormorantGaramond_500Medium',
    fontSize: 37, lineHeight: 40, letterSpacing: 0.1, marginTop: 5,
  },
  sessionBlurb: { fontSize: 11, marginTop: 3, letterSpacing: 1.6, fontWeight: '700' },

  sessionStatus: { marginTop: 14 },
  sessionStatusSpoken: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0.01 },
  activatingNotice: {
    width: '100%', marginTop: 9, paddingHorizontal: 12, paddingVertical: 9,
    borderRadius: 13, borderWidth: 1, backgroundColor: 'rgba(8,9,25,0.30)',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10,
  },
  activatingNoticeLabel: { fontSize: 8, fontWeight: '900', letterSpacing: 1.5 },
  activatingNoticeText: { color: '#A9A7B6', fontSize: 9.5, flexShrink: 1, textAlign: 'right' },
  controlDeck: { width: '100%', padding: 14, marginTop: 10 },
  controlHeadingRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10,
  },
  controlEyebrow: { color: '#A5A2B1', fontSize: 8, fontWeight: '800', letterSpacing: 1.9 },
  controlValue: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.7 },

  visualToggle: {
    flexDirection: 'row',
    backgroundColor: 'rgba(5,6,20,0.35)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.075)',
    borderRadius: 14,
    padding: 3,
    marginTop: 12,
  },
  toggleBtn: {
    flex: 1, minHeight: 34,
    borderRadius: 11,
    borderWidth: 1, borderColor: 'transparent',
    alignItems: 'center', justifyContent: 'center',
  },
  toggleText: { color: '#A4A1B2', fontSize: 10, letterSpacing: 1.1, fontWeight: '700' },

  lengthRow: {
    flexDirection: 'row', flexWrap: 'wrap',
    gap: 6, marginTop: 9,
  },
  lengthPill: {
    minHeight: 31, paddingHorizontal: 10, justifyContent: 'center',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.075)',
    backgroundColor: 'rgba(255,255,255,0.025)',
  },
  lengthText: { color: '#A5A2B2', fontSize: 9.5, fontWeight: '700', letterSpacing: 0.4 },
  audioCueControl: {
    minHeight: 68,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.025)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  audioCueCopy: { flex: 1, minWidth: 0 },
  audioCueEyebrow: { color: '#A5A2B1', fontSize: 7.5, fontWeight: '900', letterSpacing: 1.65 },
  audioCueTitle: { color: '#F5F2FA', fontSize: 13, fontWeight: '700', marginTop: 3 },
  audioCueDetail: { color: '#A5A2B2', fontSize: 9.5, lineHeight: 14, marginTop: 2 },
  audioCueState: {
    minWidth: 44,
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioCueStateText: { color: '#A5A2B2', fontSize: 8.5, fontWeight: '900', letterSpacing: 1.3 },
  audioCueStateTextOn: { color: '#0B0B1F' },

  breathChamber: { width: '100%', marginTop: 13, paddingTop: 18, paddingBottom: 16 },
  chamberTopRow: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  chamberEyebrow: { fontSize: 8.5, fontWeight: '800', letterSpacing: 2.1 },
  chamberInstruction: { color: '#A5A2B2', fontSize: 10.5, marginTop: 4 },
  chamberLiveDot: {
    width: 30, height: 30, borderRadius: 15, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  chamberLiveDotCore: { width: 7, height: 7, borderRadius: 4 },

  visualStack: {
    width: 280, height: 280,
    marginTop: 12, marginBottom: 6,
    alignSelf: 'center',
  },
  visualLayer: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center', justifyContent: 'center',
  },
  circleWrap: {
    width: 280, height: 280,
    alignItems: 'center', justifyContent: 'center',
  },
  outerHalo: {
    position: 'absolute',
    width: 280, height: 280, borderRadius: 140,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.012)',
  },
  circle: {
    width: 226, height: 226, borderRadius: 113,
    borderWidth: 1.5,
  },
  circleLabelWrap: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },

  mandalaWrap: {
    width: MANDALA_SIZE, height: MANDALA_SIZE,
    alignItems: 'center', justifyContent: 'center',
  },
  absCenter: {
    position: 'absolute',
    alignItems: 'center', justifyContent: 'center',
  },
  mandalaGlow: {
    width: 264,
    height: 264,
    borderRadius: 132,
    borderWidth: 1,
    opacity: 0.34,
    backgroundColor: 'rgba(255,255,255,0.025)',
    shadowOpacity: 0.55,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  mandalaCore: {
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 1,
    opacity: 0.92,
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
    elevation: 7,
  },
  mandalaCoreInner: {
    width: 102,
    height: 102,
    borderRadius: 51,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.018)',
  },
  labelInner: { alignItems: 'center', justifyContent: 'center' },
  phaseText: {
    fontFamily: 'CormorantGaramond_500Medium',
    fontSize: 25, lineHeight: 28, fontWeight: '400',
    letterSpacing: 2.5, textTransform: 'uppercase',
  },
  phaseCount: { color: '#FFFDFE', fontSize: 42, fontWeight: '200', marginTop: 1 },
  cycleText: { color: '#A5A2B2', fontSize: 9, letterSpacing: 1.8, marginTop: 3, textTransform: 'uppercase' },

  phasePath: {
    flexDirection: 'row', paddingHorizontal: 16, gap: 5,
    marginTop: 2, marginBottom: 14,
  },
  phasePathItem: { flex: 1 },
  phasePathRule: { height: 2, borderRadius: 1, marginBottom: 7 },
  phasePathName: { color: '#A5A2B2', fontSize: 7.5, fontWeight: '800', letterSpacing: 1.1, textTransform: 'uppercase' },
  phasePathTime: { color: '#A4A2B2', fontSize: 8.5, marginTop: 2 },

  playBtn: {
    minHeight: 54,
    borderRadius: 999, alignItems: 'center', justifyContent: 'center',
    marginHorizontal: 16,
    shadowOpacity: 0.24, shadowRadius: 16, shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  playBtnText: { fontSize: 10.5, fontWeight: '900', letterSpacing: 2.5, color: '#0B0B1F' },

  sessionDescription: {
    color: '#C0BDCB', fontSize: 12.5, lineHeight: 19,
  },
  guidanceBlock: { width: '100%', padding: 18 },
  guidanceRule: { height: 1, backgroundColor: 'rgba(255,255,255,0.075)', marginVertical: 16 },
  mudraLabel: { fontSize: 8.5, letterSpacing: 2, fontWeight: '800', marginBottom: 6 },
  mudraText: { color: '#AAA7B7', fontSize: 12, lineHeight: 18 },
});
