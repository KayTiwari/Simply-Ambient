import React, { useLayoutEffect, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AccessibilityInfo,
  Alert,
  Animated,
  AppState,
  Linking,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle as SvgCircle, Path as SvgPath } from 'react-native-svg';
import { StatusBar } from 'expo-status-bar';
import Slider from '@react-native-community/slider';
import { LinearGradient } from 'expo-linear-gradient';
import { ClearPanel, HairlinePlate } from './Panels';
import { HzRipples } from './HzRipples';
import { CeilingFanIcon, DeskFanIcon, VentIcon } from './SoundIcons';
import { useReduceMotion, useYoyo } from './motion';
import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioSource,
  type AudioPlayer,
} from 'expo-audio';
import { Asset } from 'expo-asset';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import {
  Waveform,
  MusicNotes,
  CloudRain,
  Waves,
  TreeEvergreen,
  Campfire,
  Drop,
  WaveSquare,
  WaveSine,
  WaveTriangle,
  WaveSawtooth,
  Tent,
  FishSimple,
  Cat,
  Bell,
  WashingMachine,
  Wind,
  MoonStars,
  CloudLightning,
  AirplaneTilt,
  Train,
  Fan,
  Play,
  Pause,
  type IconProps,
} from 'phosphor-react-native';

// expo-notifications was removed from Expo Go in SDK 53. We can still call its
// APIs in a development / standalone build, but in Expo Go we soft no-op so
// the user can still toggle the preference without errors.
const IS_EXPO_GO = Constants.appOwnership === 'expo';
import {
  useFonts,
  CormorantGaramond_400Regular,
  CormorantGaramond_500Medium,
  CormorantGaramond_500Medium_Italic,
} from '@expo-google-fonts/cormorant-garamond';
import { Cinzel_700Bold } from '@expo-google-fonts/cinzel';
import * as Sentry from '@sentry/react-native';

// Sentry crash reporting. The DSN is a write-only public identifier, safe to
// commit per Sentry's docs, it is not a secret. (The SENTRY_AUTH_TOKEN used for
// source-map upload IS secret and lives only in EAS env vars / .env.local.)
Sentry.init({
  dsn: 'https://b666bcf55a78f568c3ed434cb8e55cef@o4511389012852736.ingest.us.sentry.io/4511389016195072',
  // Dev-session noise (Metro red screens, hot-reload parse errors) stays out
  // of the production crash bucket.
  enabled: !__DEV__,
  sendDefaultPii: false,
  maxBreadcrumbs: 0,
  enableAutoSessionTracking: false,
  // Keep reports deliberately narrow. Stack frames plus basic app/device/OS
  // context are enough to diagnose a crash; free-form fields could contain a
  // journal value, selected sign, imported filename, or service response.
  beforeSend(event) {
    delete event.message;
    delete event.logentry;
    delete event.user;
    delete event.request;
    delete event.extra;
    delete event.tags;
    delete event.breadcrumbs;
    delete event.transaction;
    delete event.transaction_info;
    delete event.fingerprint;
    if (event.contexts) {
      Object.keys(event.contexts).forEach(key => {
        if (!['app', 'device', 'os'].includes(key)) delete event.contexts?.[key];
      });
    }
    const stripFrameContext = (frame: Record<string, unknown>) => {
      delete frame.vars;
      delete frame.pre_context;
      delete frame.context_line;
      delete frame.post_context;
    };
    event.exception?.values?.forEach(value => {
      delete value.value;
      value.stacktrace?.frames?.forEach(frame => stripFrameContext(frame as unknown as Record<string, unknown>));
    });
    event.threads?.values?.forEach(thread => {
      thread.stacktrace?.frames?.forEach(frame => stripFrameContext(frame as unknown as Record<string, unknown>));
    });
    return event;
  },
  // Default breadcrumbs would add console lines and network URLs, and the
  // horoscope URL embeds the user's sign, so drop breadcrumbs entirely.
  beforeBreadcrumb() {
    return null;
  },
  // Crash reports only. The store listing promises no analytics, so keep
  // performance tracing off.
  tracesSampleRate: 0,
  enableNativeCrashHandling: true,
});

import BreathworkView from './BreathworkView';
import ChakrasView from './ChakrasView';
import HoroscopesView from './HoroscopesView';
import MoreView, {
  findRoutine,
  type NotifPref,
  type RoutinePathPayload,
  type RoutinePathStep,
} from './MoreView';
import {
  parseQuickAction,
  parseShortcutUrl,
  QUICK_ACTIONS,
  type ShortcutTarget,
} from './lib/shortcuts';
import OnboardingView from './OnboardingView';
import {
  DEFAULT_PINNED_MORE_PAGES,
  MORE_PAGE_META,
  isPinnableMorePage,
  resolvePinnedMorePages,
  type MorePageId,
  type PinnableMorePageId,
} from './moreNavigation';
import {
  AmbientVeil,
  Disclosure,
  EdgeFadeCarousel,
  EditorialHeader,
  EditorialSection,
  HeaderGlass,
} from './AmbientUI';

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

// Themed in-app dialogs. react-native-web ships Alert.alert as an empty stub,
// and even on native a system alert clashes with the app's look, so notify()
// and confirmAction() route to the DialogHost mounted in App (a toast and a
// styled confirm modal). If the host is not mounted yet, they fall back to
// the platform dialogs so a message is never dropped.
type ToastRequest = { title: string; message?: string };
type ConfirmRequest = {
  title: string;
  message: string;
  confirmText: string;
  destructive: boolean;
  onConfirm: () => void;
};
let toastSink: ((t: ToastRequest) => void) | null = null;
let confirmSink: ((c: ConfirmRequest) => void) | null = null;

export function notify(title: string, message?: string) {
  if (toastSink) {
    toastSink({ title, message });
    return;
  }
  if (Platform.OS === 'web') {
    window.alert(message ? `${title}\n\n${message}` : title);
    return;
  }
  Alert.alert(title, message);
}

export function confirmAction(
  title: string,
  message: string,
  confirmText: string,
  onConfirm: () => void,
  destructive: boolean = true,
) {
  if (confirmSink) {
    confirmSink({ title, message, confirmText, destructive, onConfirm });
    return;
  }
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: confirmText,
      style: destructive ? 'destructive' : 'default',
      onPress: onConfirm,
    },
  ]);
}

function DialogHost() {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastRequest | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    toastSink = (t) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast(t);
      Animated.timing(toastOpacity, { toValue: 1, duration: 480, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      toastTimerRef.current = setTimeout(() => {
        Animated.timing(toastOpacity, { toValue: 0, duration: 560, easing: Easing.inOut(Easing.cubic), useNativeDriver: true })
          .start(({ finished }) => { if (finished) setToast(null); });
      }, 3000);
    };
    confirmSink = (c) => setConfirm(c);
    return () => {
      toastSink = null;
      confirmSink = null;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  return (
    <>
      {toast ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.toastWrap, { top: insets.top + 52, opacity: toastOpacity }]}
        >
          <View style={styles.toastCard}>
            <Text style={styles.toastTitle}>{toast.title}</Text>
            {toast.message ? <Text style={styles.toastMessage}>{toast.message}</Text> : null}
          </View>
        </Animated.View>
      ) : null}
      <Modal
        visible={confirm != null}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirm(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, styles.confirmCard]}>
            <Text style={styles.modalTitle}>{confirm?.title}</Text>
            <Text style={[styles.modalSub, styles.confirmBody]}>{confirm?.message}</Text>
            <View style={styles.modalRow}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnGhost]}
                onPress={() => setConfirm(null)}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Cancel"
              >
                <Text style={styles.modalBtnGhostText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, confirm?.destructive ? styles.modalBtnDanger : styles.modalBtnPrimary]}
                onPress={() => {
                  const c = confirm;
                  setConfirm(null);
                  c?.onConfirm();
                }}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={confirm?.confirmText}
              >
                <Text style={confirm?.destructive ? styles.modalBtnDangerText : styles.modalBtnPrimaryText}>
                  {confirm?.confirmText}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

// MIN_HZ / MAX_HZ / clampHz / comfortableCarrier / btoaFallback live in
// lib/binauralMath so they can be unit-tested in plain Node without React
// Native deps. See __tests__/binauralMath.test.ts.
import {
  MIN_HZ,
  MAX_HZ,
  clampHz,
  comfortableCarrier,
  octaveNote,
  splitBeatCarrier,
  btoaFallback,
} from './lib/binauralMath';
import { audioClock, type CancelTimer } from './lib/audioClock';
import { NOTIF_AFFIRMATIONS } from './lib/affirmations';
import {
  appOwnedDocumentPickerCacheUri,
  removeAndVerifyAppStorage,
} from './lib/appDataWipe';
import { removeGeminiApiKey } from './lib/geminiKeyStorage';
import { recordAppOpen, recordSessionCompleted } from './lib/rateApp';
import { CHAKRAS, DOSHAS, ZODIAC, type BandKey, type Chakra, type Dosha, type Zodiac } from './lib/content';
import {
  createSoundscapeVoice,
  soundscapeLoopIsTonal,
  soundscapeLoopSeconds,
  seededNoise,
  isFanSoundscape,
  isFanSpeed,
  DEFAULT_FAN_SPEED,
  FAN_SPEEDS,
  type FanSpeed,
  type SoundscapeKey,
  type SoundscapeVoice,
} from './lib/soundscapeSynth';
import {
  loadPracticeLog,
  recordPractice,
  forgetPractice,
  type PracticeKind,
  type PracticeLog,
} from './lib/practiceLog';
const STORAGE_KEY = '@binaural_user_presets_v1';

// ---------------------------------------------------------------------------
//   Render budget helpers
// ---------------------------------------------------------------------------
// App holds every piece of state in one component, so without help a single
// volume tick re-creates the element tree for all five tabs. The tab views
// and the miniplayer are memoized, and the handlers App passes them keep one
// identity for the life of the app while always calling the latest closure.

function useStableHandlers<T extends Record<string, (...args: any[]) => any>>(handlers: T): T {
  const latest = useRef(handlers);
  latest.current = handlers;
  const stable = useRef<T | null>(null);
  if (!stable.current) {
    const out: Record<string, (...args: any[]) => any> = {};
    for (const key of Object.keys(handlers)) {
      out[key] = (...args: any[]) => (latest.current as Record<string, (...a: any[]) => any>)[key](...args);
    }
    stable.current = out as T;
  }
  return stable.current;
}

// Slider ticks arrive at up to 60 Hz. Audio follows every tick; React state
// follows at most every intervalMs, with the last value always landing.
function useThrottledSetter<T>(setter: (value: T) => void, intervalMs: number) {
  const lastRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<{ value: T } | null>(null);
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
  const cancel = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    pendingRef.current = null;
  }, []);
  const set = useCallback((value: T) => {
    const now = Date.now();
    const elapsed = now - lastRef.current;
    if (elapsed >= intervalMs && !timerRef.current) {
      lastRef.current = now;
      setter(value);
      return;
    }
    pendingRef.current = { value };
    if (!timerRef.current) {
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        lastRef.current = Date.now();
        const pending = pendingRef.current;
        pendingRef.current = null;
        if (pending) setter(pending.value);
      }, Math.max(0, intervalMs - elapsed));
    }
  }, [setter, intervalMs]);
  return useMemo(() => ({ set, cancel }), [set, cancel]);
}

const SLIDER_STATE_INTERVAL_MS = 80;

// Tabs stay mounted once visited and hide with display none, so returning
// to a tab costs nothing. Hidden tabs receive resting playback flags so
// their ambient loops stop while unseen.
function TabPane({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <View style={[styles.tabPane, !active && styles.tabPaneHidden]} pointerEvents={active ? 'auto' : 'none'}>
      {children}
    </View>
  );
}

const MemoBreathworkView = React.memo(BreathworkView);
const MemoChakrasView = React.memo(ChakrasView);
const MemoHoroscopesView = React.memo(HoroscopesView);
const MemoMoreView = React.memo(MoreView);
const STORAGE_KEY_ZODIAC = '@simply_ambient_zodiac_v1';
const STORAGE_KEY_STREAK = '@simply_ambient_streak_v1';
export const STORAGE_KEY_PROFILE = '@simply_ambient_profile_v1';
export const STORAGE_KEY_PARTNER = '@simply_ambient_partner_v1';
export const STORAGE_KEY_GEMINI = '@simply_ambient_gemini_key_v1';
export const STORAGE_KEY_ONBOARDED = '@simply_ambient_onboarded_v1';

function todayKey(d: Date = new Date()): string {
  // Local date parts, not toISOString(): users experience local days, and UTC
  // keys reset streaks for anyone west of UTC practicing in the evening.
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

// Record any kind of practice / engagement so the streak counter updates.
// No-op if already recorded today.
export async function recordActivity() {
  try {
    const today = todayKey();
    const raw = await AsyncStorage.getItem(STORAGE_KEY_STREAK);
    let lastDate = '';
    let count = 0;
    if (raw) {
      try { ({ lastDate, count } = JSON.parse(raw)); } catch {}
    }
    if (lastDate === today) return;
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yKey = todayKey(y);
    const next = { lastDate: today, count: lastDate === yKey ? count + 1 : 1 };
    await AsyncStorage.setItem(STORAGE_KEY_STREAK, JSON.stringify(next));
  } catch {}
}

// Practice history behind the Profile calendar: listening sessions, breath
// sessions, mood check-ins, and gratitude entries, one flag per local day.
export function logPractice(kind: PracticeKind, date: Date = new Date()): Promise<void> {
  return recordPractice(AsyncStorage, kind, date);
}

// Undoes logPractice when the entry behind it is deleted.
export function unlogPractice(kind: PracticeKind, date: Date): Promise<void> {
  return forgetPractice(AsyncStorage, kind, date);
}

export function getPracticeLog(): Promise<PracticeLog> {
  return loadPracticeLog(AsyncStorage);
}

// Returns the current streak (0 if last activity was before yesterday).
export async function getStreak(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_STREAK);
    if (!raw) return 0;
    const { lastDate, count } = JSON.parse(raw) as { lastDate: string; count: number };
    const today = todayKey();
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yKey = todayKey(y);
    return lastDate === today || lastDate === yKey ? count : 0;
  } catch {
    return 0;
  }
}
const DEFAULT_LEFT = 200;
const DEFAULT_RIGHT = 210;
// Upper bound for the direct beat slider. Gamma work tops out around 40 Hz;
// larger separations are still reachable via the per-ear sliders.
const MAX_BEAT = 40;
const TONE_FILE_PATH = `${FileSystem.cacheDirectory}binaural-tone.wav`;
const SOUNDSCAPE_FILE_PREFIX = `${FileSystem.cacheDirectory}simply-ambient-soundscape-v4-`;
const SLIDE_THROTTLE_MS = 220;
const PALETTE_CROSSFADE_MS = 2600;

const QUOTES = [
  'Thoughts become things',
  'Tune in. Receive.',
  'What you seek is seeking you',
  'Energy flows where attention goes',
  'You attract what you vibrate',
  'Be still, and know',
  'As within, so without',
  'Breathe in possibility',
  'The universe hums in you',
  'Stillness speaks',
  'You are the frequency',
  'Let it come to you',
  'Trust the unfolding',
  'The wave returns to the sea',
  'Quiet mind, open door',
  'Everything is vibration',
  'Begin where you are',
  'What you water grows',
  'The moon keeps her own time',
  'Softness is strength',
  'You already carry the answer',
  'Slow is sacred',
  'Listen beneath the noise',
  'Intention is a seed',
  'Rest is a practice',
  'The breath knows the way',
  'Presence is the gift',
  'Let the tone carry you',
  'Gratitude tunes the heart',
  'You are allowed to begin again',
  'The current knows the shore',
  'Release what is heavy',
  'Attention is devotion',
  'Calm is contagious',
  'Your pace is the right pace',
  'Roots first, then branches',
  'The night sky is patient',
  'Ask, then listen',
  'Small rituals, deep change',
  'You become what you practice',
  'Silence is full',
  'Drift toward what feels true',
  'The body keeps the rhythm',
  'Each exhale is a release',
  'Wonder is a compass',
  'Hold the vision lightly',
  'What resonates, stays',
  'Peace begins in the ear',
  'Tend your inner fire',
  'The path reveals itself walking',
  'Abundance notices attention',
  'You are already whole',
  'Let today be enough',
  'Clarity loves stillness',
  'Even stars rest in the day',
  'Sound becomes sanctuary',
  'Your energy introduces you',
  'Receive without grasping',
  'The quiet hours belong to you',
  'All tides turn',
  'Anchor in this breath',
  'Imagination is rehearsal',
  'Kindness echoes',
  'Your attention writes the story',
  'Bloom where the light lands',
  'The heart hears first',
  'Steady drops carve stone',
  'Invite what you long for',
  'The cosmos is listening',
  'Move like water',
  'What is meant will remain',
  'Practice makes presence',
  'The signal is beneath the static',
  'Warmth travels outward',
  'Your calm is a lighthouse',
  'Turn toward the light you have',
  'Rhythm is remembering',
  'The seed trusts the dark',
  'Let the mind settle like snow',
  'Every frequency finds its ear',
  'Carry the stillness with you',
  'Hope is a discipline',
  'The horizon moves with you',
  'Being here is the arriving',
  'Old stories can be set down',
  'Attune before you act',
  'The gentle way is still a way',
  'Notice what notices you',
  'Breathe out what is finished',
  'Morning always finds the mountain',
  'You tune the instrument you are',
  'Grace favors the unhurried',
  'The inner weather can clear',
  'Whisper your intentions daily',
  'Let resonance choose the room',
  'Every cycle completes itself',
  'Draw the future near, softly',
  'The present is the portal',
  'Currents run deeper than waves',
  'Honor the pause',
  'What you bless, blesses back',
  'Night tunes the day',
  'Your becoming is already underway',
  'Stay close to what enlivens you',
  'The echo answers the call',
  'Rivers never argue with stones',
  'Center first, then move',
  'Light arrives without effort',
  'The soft gaze sees more',
];

type BuiltInPreset = {
  id: string;
  band: BandKey;
  name: string;
  range: string;
  beatHz: number;
  carrier: number;
  color: string;
  blurb: string;
};

type UserPreset = {
  id: string;
  name: string;
  leftHz: number;
  rightHz: number;
  createdAt: number;
  // A saved mix also captures the soundscape lane. Older presets have none of
  // these and apply exactly as before.
  soundscapeId?: SoundscapeKey;
  soundscapeVolume?: number;
  fanSpeed?: FanSpeed;
  toneVolume?: number;
};

function presetSoundscape(p: UserPreset): Soundscape | null {
  return p.soundscapeId ? SOUNDSCAPES.find(s => s.id === p.soundscapeId) ?? null : null;
}

type TuningPreset = {
  id: string;
  hz: number;
  name: string;
  intent: string;
  blurb: string;
  origin: 'solfeggio' | 'natural' | 'cosmic' | 'archaeo' | 'scientific';
};


type Soundscape = {
  id: SoundscapeKey;
  name: string;
  blurb: string;
  Icon: React.ComponentType<IconProps>;
  color: string;
};

const SOUNDSCAPES: Soundscape[] = [
  { id: 'rain',   name: 'Soft Rain',      blurb: 'A long, gentle rain bed without the umbrella-plastic loop.', color: '#8FB8DE',   Icon: CloudRain },
  { id: 'ocean',  name: 'Ocean Tide',     blurb: 'Long swells for downshifting into sleep or recovery.',      color: '#8F97DE',   Icon: Waves },
  { id: 'forest', name: 'Forest Air',     blurb: 'Birdsong canopy for light, living background texture.', color: '#9DC7AC', Icon: TreeEvergreen },
  { id: 'stream', name: 'Trickling Stream', blurb: 'Small moving water with birds tucked into the distance.',  color: '#7FC6C9',   Icon: Drop },
  { id: 'fire',   name: 'Hearth',         blurb: 'A campfire bed with natural ember crackle.',            color: '#E0A470',   Icon: Campfire },
  { id: 'white',  name: 'White Noise',    blurb: 'Even masking for busy rooms and brittle silence.',          color: '#FFFFFF', Icon: WaveSquare },
  { id: 'pink',   name: 'Pink Noise',     blurb: 'Softer masking with less edge than white noise.',           color: '#E0BFCB',   Icon: WaveSine },
  { id: 'brown',  name: 'Brown Noise',    blurb: 'Low, dense, and grounding for a heavy nervous system.',     color: '#C49C74',   Icon: WaveTriangle },
  { id: 'green',  name: 'Green Noise',    blurb: 'The middle of the range, with the hiss and rumble taken out.', color: '#93C08B', Icon: WaveSawtooth },
  { id: 'breeze', name: 'Night Breeze',   blurb: 'A soft, low-passed current that rises and settles slowly.',  color: '#A7C7C1',   Icon: Wind },
  { id: 'night',  name: 'Summer Night',   blurb: 'Quiet night air with crickets softened into the distance.', color: '#AFA6DA',   Icon: MoonStars },
  { id: 'tent',   name: 'Rain on a Tent', blurb: 'Soft taps on canvas overhead, with the open rain outside.',  color: '#B9B58C',   Icon: Tent },
  { id: 'underwater', name: 'Underwater', blurb: 'Deep, muffled water with a few bubbles drifting past.',      color: '#6FA8CF',   Icon: FishSimple },
  { id: 'thunder', name: 'Distant Thunder', blurb: 'A misty rain bed with low rumbles far beyond the room.',   color: '#8897B8',   Icon: CloudLightning },
  { id: 'cabin',  name: 'Airplane Cabin', blurb: 'Steady low cabin air for private focus while everything moves.', color: '#9FB4C7', Icon: AirplaneTilt },
  { id: 'train',  name: 'Night Train',    blurb: 'Muted rail sway and low motion for a slow journey inward.',  color: '#B3A2C2',   Icon: Train },
  { id: 'boxfan', name: 'Box Fan',        blurb: 'A window fan on a warm night, blades chopping steady air.',  color: '#A9B8C4',   Icon: Fan },
  { id: 'ceilingfan', name: 'Ceiling Fan', blurb: 'Slow blades overhead, a soft whoosh passing side to side.', color: '#C4B39A',  Icon: CeilingFanIcon },
  { id: 'deskfan', name: 'Desk Fan',      blurb: 'A small oscillating fan sweeping the room and back.',        color: '#9FC2B8',   Icon: DeskFanIcon },
  { id: 'vent',   name: 'Vent Hum',       blurb: 'Duct air and mains hum, the sound of an empty building.',    color: '#B0A8B9',   Icon: VentIcon },
  { id: 'dryer',  name: 'Tumble Dryer',   blurb: 'Warm, slow turning, with soft clothes landing each time round.', color: '#D0A99A', Icon: WashingMachine },
  { id: 'purr',   name: 'Cat Purr',       blurb: 'A cat asleep beside you, purring in and out with each breath.', color: '#DDB089',  Icon: Cat },
  { id: 'bowls',  name: 'Singing Bowls',  blurb: 'Three low bowls, struck slowly and left to ring.',           color: '#D9BE7C',   Icon: Bell },
  { id: 'chimes', name: 'Wind Chimes',    blurb: 'Loose notes on a porch breeze, with long rests between.',    color: '#A9C6E0',   Icon: MusicNotes },
];

// Fan scenes take the speed setting; every other scene ignores it, so only
// fan renders are cached per speed.
function soundscapeSourceKey(id: SoundscapeKey, speed: FanSpeed): string {
  return isFanSoundscape(id) ? `${id}-${speed}` : id;
}

const BUNDLED_SOUNDSCAPES: Partial<Record<SoundscapeKey, number>> = {
  rain: require('./assets/soundscapes/soft-rain.mp3'),
  ocean: require('./assets/soundscapes/ocean-waves.mp3'),
  forest: require('./assets/soundscapes/forest-birdsong.mp3'),
  stream: require('./assets/soundscapes/trickling-stream.mp3'),
  fire: require('./assets/soundscapes/hearth.mp3'),
  white: require('./assets/soundscapes/white-noise.mp3'),
  thunder: require('./assets/soundscapes/distant-thunder.mp3'),
};

const SOUNDSCAPE_GAIN: Record<SoundscapeKey, number> = {
  // Bundled recordings are level-matched near -34 LUFS at a 100% slider.
  // Broadband noise receives the lowest gain so switching layers never jolts.
  rain: 0.48,
  ocean: 0.51,
  forest: 0.09,
  stream: 0.65,
  fire: 1,
  white: 0.025,
  pink: 0.40,
  brown: 0.50,
  breeze: 1,
  night: 0.65,
  thunder: 0.42,
  cabin: 0.90,
  train: 1,
  // Fans and the vent land near -20 dBFS effective at medium speed, between
  // Airplane Cabin and Night Train; see __tests__/soundscapeSynth.test.ts.
  boxfan: 0.62,
  ceilingfan: 0.60,
  deskfan: 1,
  vent: 0.72,
  // Crafted voices, matched near -34.5 LUFS like the recordings above.
  green: 0.085,
  tent: 0.27,
  underwater: 0.17,
  dryer: 0.35,
  purr: 0.285,
  bowls: 0.21,
  chimes: 0.34,
};

function effectiveSoundscapeVolume(kind: SoundscapeKey, volume: number) {
  return Math.max(0, Math.min(1, volume)) * SOUNDSCAPE_GAIN[kind];
}

export function todaysSign(date: Date = new Date()): Zodiac {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  for (const z of ZODIAC) {
    if (z.startMonth === z.endMonth) {
      if (m === z.startMonth && d >= z.startDay && d <= z.endDay) return z;
    } else if (z.startMonth < z.endMonth) {
      if ((m === z.startMonth && d >= z.startDay) || (m === z.endMonth && d <= z.endDay)) return z;
    } else {
      // wraps year (Capricorn)
      if ((m === z.startMonth && d >= z.startDay) || (m === z.endMonth && d <= z.endDay)) return z;
    }
  }
  return ZODIAC[0];
}

const PRESETS: BuiltInPreset[] = [
  { id: 'delta',    band: 'delta', name: 'Delta',    range: '0.5–4 Hz',  beatHz: 2,  carrier: 200, color: '#8F97DE', blurb: 'Surrender · Restoration' },
  { id: 'theta',    band: 'theta', name: 'Theta',    range: '4–8 Hz',    beatHz: 6,  carrier: 200, color: '#A498E8', blurb: 'Visualize · Receive' },
  { id: 'schumann', band: 'alpha', name: 'Schumann', range: '8 Hz',      beatHz: 8,  carrier: 200, color: '#9DC7AC', blurb: 'Near Earth’s 7.83 Hz' },
  { id: 'alpha',    band: 'alpha', name: 'Alpha',    range: '8–13 Hz',   beatHz: 10, carrier: 200, color: '#8FB8DE', blurb: 'Aligned focus · Allow' },
  { id: 'beta',     band: 'beta',  name: 'Beta',     range: '13–30 Hz',  beatHz: 18, carrier: 200, color: '#E0A470', blurb: 'Direct · Take action' },
  { id: 'gamma',    band: 'gamma', name: 'Gamma',    range: '30–100 Hz', beatHz: 40, carrier: 200, color: '#D68097', blurb: 'Insight · Knowing' },
  { id: 'gamma40',  band: 'gamma', name: 'Gamma-40', range: '40 Hz',     beatHz: 40, carrier: 250, color: '#D8A0B0', blurb: 'Memory · Clarity' },
];

type TuningOrigin = 'solfeggio' | 'natural' | 'cosmic' | 'archaeo' | 'scientific';

const TUNINGS: TuningPreset[] = [
  { id: 't111', hz: 111, name: '111 Hz', intent: 'Divine resonance',     blurb: 'Hypogeum cymatic tone',   origin: 'archaeo'    },
  { id: 't136', hz: 136, name: '136 Hz', intent: 'OM · Cosmic breath',   blurb: 'Earth orbital tone',      origin: 'cosmic'     },
  { id: 't174', hz: 174, name: '174 Hz', intent: 'Grounding',            blurb: 'Traditional association', origin: 'solfeggio'  },
  { id: 't256', hz: 256, name: '256 Hz', intent: 'Scientific C',         blurb: 'Verdi · ancient pitch',   origin: 'scientific' },
  { id: 't285', hz: 285, name: '285 Hz', intent: 'Renewal',              blurb: 'Traditional association', origin: 'solfeggio'  },
  { id: 't396', hz: 396, name: '396 Hz', intent: 'Release fear',         blurb: 'Liberation from guilt',   origin: 'solfeggio'  },
  { id: 't417', hz: 417, name: '417 Hz', intent: 'Facilitate change',    blurb: 'Undoing patterns',        origin: 'solfeggio'  },
  { id: 't432', hz: 432, name: '432 Hz', intent: 'Earth resonance',      blurb: 'Calm · Grounded tuning',  origin: 'natural'    },
  { id: 't444', hz: 444, name: '444 Hz', intent: 'Angelic tuning',       blurb: 'Companion to 528',        origin: 'natural'    },
  { id: 't528', hz: 528, name: '528 Hz', intent: 'Love · Heart',         blurb: 'Traditional association', origin: 'solfeggio'  },
  { id: 't639', hz: 639, name: '639 Hz', intent: 'Connection',           blurb: 'Relational reflection',   origin: 'solfeggio'  },
  { id: 't741', hz: 741, name: '741 Hz', intent: 'Expression',           blurb: 'Awakening · Solutions',   origin: 'solfeggio'  },
  { id: 't852', hz: 852, name: '852 Hz', intent: 'Intuition',            blurb: 'Spiritual order',         origin: 'solfeggio'  },
  { id: 't963', hz: 963, name: '963 Hz', intent: 'Divine consciousness', blurb: 'Unity · Oneness',         origin: 'solfeggio'  },
];

type Palette = {
  base: [string, string, string];
  waves: [string, string, string]; // back, middle, front colors
  accent: string;
};
const PALETTES: Record<BandKey, Palette> = {
  // Before anything is chosen: a quiet indigo night that a tone then lights.
  none:   { base: ['#12142c', '#1c2048', '#12142c'], waves: ['#181b3a', '#282d5c', '#383f78'], accent: '#5F69A8' },
  delta:  { base: ['#0a1240', '#1a2a78', '#0a1240'], waves: ['#172056', '#243596', '#8F97DE'], accent: '#8F97DE' },
  theta:  { base: ['#1a0a3a', '#3a1276', '#1a0a3a'], waves: ['#28115a', '#4a2096', '#A498E8'], accent: '#A498E8' },
  alpha:  { base: ['#0a2a4a', '#125878', '#0a2a4a'], waves: ['#0e3458', '#206a96', '#8FB8DE'], accent: '#8FB8DE' },
  beta:   { base: ['#3a1a0a', '#76402a', '#3a1a0a'], waves: ['#502a14', '#965a3a', '#E0A470'], accent: '#E0A470' },
  gamma:  { base: ['#3a0a1a', '#76124a', '#3a0a1a'], waves: ['#5a0e2a', '#962060', '#D68097'], accent: '#D68097' },
  tuning: { base: ['#2a200a', '#5a4218', '#2a200a'], waves: ['#3a2c14', '#7a5e2a', '#d9b35c'], accent: '#d9b35c' },
  // Chakra palettes. Saturated, rainbow progression
  root:     { base: ['#1a0a0a', '#3a1a14', '#1a0a0a'], waves: ['#2a1018', '#5a2030', '#D97B72'], accent: '#D97B72' },
  sacral:   { base: ['#1a1208', '#3a2a14', '#1a1208'], waves: ['#2a1c10', '#5a3a20', '#DE9C6B'], accent: '#DE9C6B' },
  solar:    { base: ['#1a1808', '#3a3214', '#1a1808'], waves: ['#2a2410', '#5a4a20', '#D9BE7A'], accent: '#D9BE7A' },
  heart:    { base: ['#0a1a14', '#143a2a', '#0a1a14'], waves: ['#102a20', '#205a3a', '#8FC7A4'], accent: '#8FC7A4' },
  throat:   { base: ['#0a1418', '#143040', '#0a1418'], waves: ['#10202a', '#205070', '#85B8D9'], accent: '#85B8D9' },
  thirdEye: { base: ['#0a0a1a', '#141a3a', '#0a0a1a'], waves: ['#101020', '#202a5a', '#8F97DE'], accent: '#8F97DE' },
  crown:    { base: ['#10081a', '#1a103a', '#10081a'], waves: ['#181020', '#3a205a', '#B39BE0'], accent: '#B39BE0' },
  // Dosha palettes (Ayurveda)
  vata:     { base: ['#0c1024', '#181f48', '#0c1024'], waves: ['#15193a', '#2c3478', '#A6ABE0'], accent: '#A6ABE0' },
  pitta:    { base: ['#1a1208', '#3a2814', '#1a1208'], waves: ['#2a1c10', '#5a3e20', '#E0A470'], accent: '#E0A470' },
  kapha:    { base: ['#08180e', '#143824', '#08180e'], waves: ['#102a18', '#205a3a', '#9DC7AC'], accent: '#9DC7AC' },
};

function bandFor(beat: number): { name: string; color: string; key: BandKey } {
  if (beat < 4)  return { name: 'Delta', color: '#8F97DE', key: 'delta' };
  if (beat < 8)  return { name: 'Theta', color: '#A498E8', key: 'theta' };
  if (beat < 13) return { name: 'Alpha', color: '#8FB8DE', key: 'alpha' };
  if (beat < 30) return { name: 'Beta',  color: '#E0A470', key: 'beta' };
  return           { name: 'Gamma', color: '#D68097', key: 'gamma' };
}

// Configure foreground display only outside Expo Go, where this raises a
// removed-API warning under SDK 53+.
if (!IS_EXPO_GO && Platform.OS !== 'web') {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  } catch {}
}

// Identifier prefixes so the affirmation and gratitude schedulers can each
// cancel their own notifications without wiping the other's.
const AFFIRM_NOTIF_PREFIX = 'affirm-';
const GRAT_NOTIF_PREFIX = 'grat-reminder-';
let affirmationScheduleGeneration = 0;
let gratitudeScheduleGeneration = 0;
const pendingNotificationOperations = new Set<Promise<void>>();

function invalidateNotificationScheduling() {
  affirmationScheduleGeneration += 1;
  gratitudeScheduleGeneration += 1;
}

function trackNotificationOperation(operation: Promise<void>): Promise<void> {
  pendingNotificationOperations.add(operation);
  void operation.finally(() => pendingNotificationOperations.delete(operation)).catch(() => {});
  return operation;
}

async function cancelScheduledByPrefix(prefix: string) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of scheduled) {
    if (n.identifier?.startsWith(prefix)) {
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
  }
}

async function scheduleAffirmationNotifsNow(pref: NotifPref) {
  if (Platform.OS === 'web') return; // Local scheduled notifs aren't supported in the browser
  if (IS_EXPO_GO) return; // No scheduling in Expo Go on SDK 53+
  const generation = ++affirmationScheduleGeneration;
  try {
    await cancelScheduledByPrefix(AFFIRM_NOTIF_PREFIX);
    if (generation !== affirmationScheduleGeneration) return;
    if (pref === 'off') return;
    const { status } = await Notifications.requestPermissionsAsync();
    if (generation !== affirmationScheduleGeneration) return;
    if (status !== 'granted') return;
    const times = pref === 'daily'
      ? [{ hour: 9, minute: 0 }]
      : [{ hour: 9, minute: 0 }, { hour: 13, minute: 0 }, { hour: 18, minute: 0 }];
    // A repeating DAILY trigger bakes a single message in forever, so instead
    // schedule a rolling two-week batch of dated one-shots, each with its own
    // affirmation. The batch is rebuilt on every launch and pref change.
    const now = new Date();
    for (let day = 0; day < 14; day++) {
      for (const t of times) {
        if (generation !== affirmationScheduleGeneration) return;
        const fireAt = new Date(
          now.getFullYear(), now.getMonth(), now.getDate() + day,
          t.hour, t.minute, 0,
        );
        if (fireAt.getTime() <= now.getTime()) continue;
        await Notifications.scheduleNotificationAsync({
          identifier: `${AFFIRM_NOTIF_PREFIX}${day}-${t.hour}`,
          content: { title: 'Simply Ambient', body: randomAffirmation() },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: fireAt,
          },
        });
      }
    }
  } catch (e) {
    console.warn('notification scheduling failed', e);
  }
}

function scheduleAffirmationNotifs(pref: NotifPref): Promise<void> {
  return trackNotificationOperation(scheduleAffirmationNotifsNow(pref));
}

// Evening gratitude nudge. Accepts legacy whole-hour values such as "21"
// and precise 24-hour clock values such as "21:35".
async function scheduleGratitudeReminderNow(pref: string) {
  if (Platform.OS === 'web') return;
  if (IS_EXPO_GO) return;
  const generation = ++gratitudeScheduleGeneration;
  try {
    await cancelScheduledByPrefix(GRAT_NOTIF_PREFIX);
    if (generation !== gratitudeScheduleGeneration) return;
    if (pref === 'off') return;
    const match = /^(\d{1,2})(?::(\d{2}))?$/.exec(pref);
    if (!match) return;
    const hour = Number(match[1]);
    const minute = Number(match[2] ?? 0);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) return;
    if (!Number.isInteger(minute) || minute < 0 || minute > 59) return;
    const { status } = await Notifications.requestPermissionsAsync();
    if (generation !== gratitudeScheduleGeneration) return;
    if (status !== 'granted') return;
    await Notifications.scheduleNotificationAsync({
      identifier: `${GRAT_NOTIF_PREFIX}${String(hour).padStart(2, '0')}-${String(minute).padStart(2, '0')}`,
      content: {
        title: 'Simply Ambient',
        body: 'A quiet moment before the day ends. What is one thing you appreciated today?',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
      },
    });
  } catch (e) {
    console.warn('gratitude reminder scheduling failed', e);
  }
}

export function scheduleGratitudeReminder(pref: string): Promise<void> {
  return trackNotificationOperation(scheduleGratitudeReminderNow(pref));
}

function randomAffirmation() {
  return NOTIF_AFFIRMATIONS[Math.floor(Math.random() * NOTIF_AFFIRMATIONS.length)];
}

// ---------------------------------------------------------------------------
//   Lunar phase. Conway's algorithm, ~99% accurate
// ---------------------------------------------------------------------------

export type LunarInfo = { glyph: string; name: string; illum: number; phase: number };

function lunarPhase(date: Date = new Date()): LunarInfo {
  let y = date.getFullYear();
  let m = date.getMonth() + 1;
  const d = date.getDate();
  if (m < 3) { y -= 1; m += 12; }
  const j = Math.floor(365.25 * y) + Math.floor(30.6001 * (m + 1)) + d - 694039.09;
  const ip = (j / 29.5305882) % 1; // age fraction 0..1
  const age = ip < 0 ? ip + 1 : ip;
  const illum = (1 - Math.cos(age * 2 * Math.PI)) / 2; // 0..1
  const name =
    age < 0.0625 || age >= 0.9375 ? 'New' :
    age < 0.1875 ? 'Waxing crescent' :
    age < 0.3125 ? 'First quarter' :
    age < 0.4375 ? 'Waxing gibbous' :
    age < 0.5625 ? 'Full' :
    age < 0.6875 ? 'Waning gibbous' :
    age < 0.8125 ? 'Last quarter' :
    'Waning crescent';
  // glyph is kept for any text-only context; the UI renders MoonDisc.
  const glyph = illum < 0.06 ? '●' : illum > 0.94 ? '○' : age < 0.5 ? '◐' : '◑';
  return { glyph, name, illum, phase: age };
}

// A rendered moon: the lit region is the classic two-arc construction,
// an outer limb arc plus an elliptical terminator whose width follows the
// phase angle. Reads as an instrument, and is honest about the sky tonight.
export function MoonDisc({ phase, size = 16 }: { phase: number; size?: number }) {
  const c = size / 2;
  const r = c - 1;
  const cos = Math.cos(2 * Math.PI * phase);
  const rx = Math.max(0.4, Math.abs(cos) * r);
  const waxing = phase < 0.5;
  const top = `${c} ${c - r}`;
  const bottom = `${c} ${c + r}`;
  // Outer limb on the lit side (right while waxing, left while waning),
  // then back along the terminator, bowing toward or away from the limb
  // for crescent vs gibbous.
  const outerSweep = waxing ? 1 : 0;
  const innerSweep = waxing ? (cos > 0 ? 0 : 1) : (cos > 0 ? 1 : 0);
  const lit = `M ${top} A ${r} ${r} 0 0 ${outerSweep} ${bottom} A ${rx.toFixed(2)} ${r} 0 0 ${innerSweep} ${top}`;
  return (
    <Svg width={size} height={size}>
      <SvgCircle cx={c} cy={c} r={r} stroke="rgba(255,255,255,0.30)" strokeWidth={1} fill="rgba(255,255,255,0.05)" />
      {phase * 100 % 100 < 3 || phase > 0.97 ? null : <SvgPath d={lit} fill="#ffffffE0" />}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
//   WAV synthesis
// ---------------------------------------------------------------------------

function writeAscii(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)) as number[]);
  }
  try {
    // @ts-ignore. btoa is on globalThis in all current RN runtimes
    if (typeof globalThis.btoa === 'function') return globalThis.btoa(binary);
  } catch {}
  return btoaFallback(binary);
}

function buildWav(leftHz: number, rightHz: number): string {
  const sampleRate = 44100;
  const numSamples = sampleRate;
  const numChannels = 2;
  const blockAlign = numChannels * 2;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  const amp = 0.28 * 32767;
  const twoPi = 2 * Math.PI;
  let off = 44;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const l = Math.round(amp * Math.sin(twoPi * leftHz * t));
    const r = Math.round(amp * Math.sin(twoPi * rightHz * t));
    view.setInt16(off, l, true); off += 2;
    view.setInt16(off, r, true); off += 2;
  }
  return bytesToBase64(new Uint8Array(buffer));
}

// Let a frame paint before heavy work. Android never runs a timeout while the
// app is off screen, so waiting on one there would stall the next routine
// step; with nothing to paint, skip the wait.
function yieldToUi(): Promise<void> {
  if (Platform.OS !== 'web' && AppState.currentState !== 'active') return Promise.resolve();
  return new Promise(resolve => setTimeout(resolve, 0));
}

// Every session player drives the shared clock with its status reports, which
// is what keeps the sleep timer, routines, and fades moving on a locked phone.
function createSessionPlayer(source: AudioSource): AudioPlayer {
  const player = createAudioPlayer(source);
  try { player.addListener('playbackStatusUpdate', () => audioClock.tick()); } catch {}
  return player;
}

async function buildStereoWav(
  seconds: number,
  sampleFn: (t: number, i: number) => [number, number],
  tonalLoop = false,
): Promise<string> {
  const sampleRate = 44100;
  const numSamples = Math.floor(sampleRate * seconds);
  const numChannels = 2;
  const blockAlign = numChannels * 2;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  // Stateful generators (filtered noise, random walks) end the buffer at an
  // arbitrary value while the loop restarts at another, which clicks at the
  // seam. Synthesize a little past the end and equal-power crossfade that
  // tail into the head so the loop point is continuous.
  const fadeSamples = Math.floor(sampleRate * 0.05);
  const total = numSamples + fadeSamples;
  const rawL = new Float32Array(total);
  const rawR = new Float32Array(total);
  // Yield between one-second slices. Rendering the whole buffer in one pass
  // holds the JS thread for seconds, during which no tap in the app registers
  // and rapid soundscape browsing piles renders into an out-of-memory crash.
  for (let start = 0; start < total; start += sampleRate) {
    const end = Math.min(total, start + sampleRate);
    for (let i = start; i < end; i++) {
      const [left, right] = sampleFn(i / sampleRate, i);
      rawL[i] = Math.max(-1, Math.min(1, left));
      rawR[i] = Math.max(-1, Math.min(1, right));
    }
    if (end < total) await yieldToUi();
  }

  await yieldToUi();
  let off = 44;
  for (let i = 0; i < numSamples; i++) {
    let l = rawL[i];
    let r = rawR[i];
    if (i < fadeSamples) {
      const a = ((i + 1) / (fadeSamples + 1)) * (Math.PI / 2);
      const inW = tonalLoop ? a / (Math.PI / 2) : Math.sin(a);
      const outW = tonalLoop ? 1 - inW : Math.cos(a);
      l = rawL[i] * inW + rawL[numSamples + i] * outW;
      r = rawR[i] * inW + rawR[numSamples + i] * outW;
    }
    view.setInt16(off, Math.round(Math.max(-1, Math.min(1, l)) * 32767), true); off += 2;
    view.setInt16(off, Math.round(Math.max(-1, Math.min(1, r)) * 32767), true); off += 2;
  }
  return bytesToBase64(new Uint8Array(buffer));
}

function buildSoundscapeWav(kind: SoundscapeKey, speed: FanSpeed): Promise<string> {
  // The voice lives in lib/soundscapeSynth so the web engine plays the same
  // generator live; here it is rendered into a loop of the scene's length.
  const voice = createSoundscapeVoice(kind, { speed });
  return buildStereoWav(soundscapeLoopSeconds(kind), (t, i) => voice.next(t, i), soundscapeLoopIsTonal(kind));
}

// ---------------------------------------------------------------------------
//   Web binaural engine
// ---------------------------------------------------------------------------
// On native we loop a 1-second WAV, which is fine because the audio system
// loops the file seamlessly. Browsers restart a looped buffer with an audible
// gap, so on web we generate the tones live with two oscillators panned hard
// left and right through a channel merger. That is gapless by construction and
// also lets us glide between frequencies without a restart. Matches the native
// WAV amplitude (0.28) so loudness is consistent across platforms.
const WEB_TONE_GAIN = 0.28;

class WebToneEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private left: OscillatorNode | null = null;
  private right: OscillatorNode | null = null;
  private volume = 1;
  // Bumped by stop(), so a play still waiting on the browser to resume audio
  // can tell it was cancelled and must not start sounding behind a stopped UI.
  private stopSeq = 0;

  setVolume(volume: number) {
    this.volume = clamp01(volume);
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;

    // A short ramp keeps live adjustments free of zipper noise while the
    // engine remains running. WEB_TONE_GAIN is the established safe output
    // level; the user-facing control scales it rather than replacing it.
    const now = ctx.currentTime;
    const target = WEB_TONE_GAIN * this.volume;
    try { master.gain.cancelScheduledValues(now); } catch {}
    try { master.gain.setValueAtTime(master.gain.value, now); } catch {}
    try { master.gain.linearRampToValueAtTime(target, now + 0.06); } catch {}
  }

  async play(l: number, r: number) {
    if (!this.ctx) {
      const AC: typeof AudioContext =
        (window as any).AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AC();
    }
    const ctx = this.ctx;
    // Browsers start the context suspended until a user gesture resumes it.
    if (ctx.state === 'suspended') {
      const seq = this.stopSeq;
      await ctx.resume();
      if (seq !== this.stopSeq) return;
    }

    if (this.left && this.right) {
      // Already running: glide to the new frequencies instead of restarting.
      // Anchor with setValueAtTime first; a ramp with no prior scheduled
      // event jumps instantly instead of gliding.
      const t = ctx.currentTime;
      this.left.frequency.setValueAtTime(this.left.frequency.value, t);
      this.right.frequency.setValueAtTime(this.right.frequency.value, t);
      this.left.frequency.linearRampToValueAtTime(l, t + 0.03);
      this.right.frequency.linearRampToValueAtTime(r, t + 0.03);
      return;
    }

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // Hard channel separation: each oscillator feeds exactly one ear.
    const merger = ctx.createChannelMerger(2);
    merger.connect(master);

    const left = ctx.createOscillator();
    left.type = 'sine';
    left.frequency.value = l;
    left.connect(merger, 0, 0);
    left.start();

    const right = ctx.createOscillator();
    right.type = 'sine';
    right.frequency.value = r;
    right.connect(merger, 0, 1);
    right.start();

    this.master = master;
    this.left = left;
    this.right = right;

    // Short fade-in to avoid a click on start (anchored so the ramp takes effect).
    const t = ctx.currentTime;
    master.gain.setValueAtTime(0, t);
    master.gain.linearRampToValueAtTime(WEB_TONE_GAIN * this.volume, t + 0.04);
  }

  // Sleep-timer ending: glide the master gain to silence over durationMs
  // and resolve once it lands, so the caller can stop without a click.
  fadeOut(durationMs: number): Promise<void> {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return Promise.resolve();
    const now = ctx.currentTime;
    const seconds = Math.max(0.05, durationMs / 1000);
    try { master.gain.cancelScheduledValues(now); } catch {}
    try { master.gain.setValueAtTime(master.gain.value, now); } catch {}
    try { master.gain.linearRampToValueAtTime(0, now + seconds); } catch {}
    return new Promise(resolve => setTimeout(resolve, durationMs));
  }

  stop() {
    this.stopSeq += 1;
    const ctx = this.ctx;
    const master = this.master;
    const left = this.left;
    const right = this.right;
    this.master = null;
    this.left = null;
    this.right = null;
    if (!ctx) return;
    const t = ctx.currentTime;
    if (master) {
      try { master.gain.cancelScheduledValues(t); } catch {}
      try { master.gain.setValueAtTime(master.gain.value, t); } catch {}
      try { master.gain.linearRampToValueAtTime(0, t + 0.05); } catch {}
    }
    // Stop the oscillators after the fade so we don't click on the way out.
    setTimeout(() => {
      try { left?.stop(); } catch {}
      try { right?.stop(); } catch {}
      try { left?.disconnect(); } catch {}
      try { right?.disconnect(); } catch {}
      try { master?.disconnect(); } catch {}
    }, 80);
  }
}

// Soundscape switches on every platform cross over this long, old fading
// out as new fades in, so a change of scene never snaps.
const SOUNDSCAPE_CROSSFADE_MS = 900;

class WebSoundscapeEngine {
  private ctx: AudioContext | null = null;
  // The synth lane: one processor, gain = user volume. Per-scene loudness is
  // applied inside nextSample so two voices can cross over at their own
  // levels while the node ramps only between user volumes.
  private gain: GainNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private syntheticStopTimer: ReturnType<typeof setTimeout> | null = null;
  private voice: SoundscapeVoice | null = null;
  private voiceKey: string | null = null;
  private voiceGain = 1;
  private phase = 0;
  private index = 0;
  private outgoingVoice: SoundscapeVoice | null = null;
  private outgoingGain = 1;
  private outgoingPhase = 0;
  private outgoingIndex = 0;
  private crossfade = 1;
  private kind: SoundscapeKey = 'rain';
  private volume = 1;
  // The media lane for bundled recordings, plus any elements still fading out.
  private media: any = null;
  private mediaSource: string | null = null;
  private mediaTimers = new Set<ReturnType<typeof setInterval>>();
  // The level ramp on the current recording. Kept apart from the fades of
  // released recordings so a volume change cancels only this one.
  private mediaRamp: { interval: ReturnType<typeof setInterval>; onDone?: () => void } | null = null;
  // Same guard as the tone engine: stop() cancels a start that is waiting on
  // the browser to resume audio.
  private stopSeq = 0;

  async play(kind: SoundscapeKey, volume: number, speed: FanSpeed = DEFAULT_FAN_SPEED) {
    this.kind = kind;
    this.volume = clamp01(volume);
    const bundled = BUNDLED_SOUNDSCAPES[kind];
    const AudioCtor = (globalThis as any).Audio;
    if (bundled && typeof AudioCtor === 'function') {
      const asset = Asset.fromModule(bundled);
      const src = asset.localUri ?? asset.uri;
      this.fadeSyntheticOut(SOUNDSCAPE_CROSSFADE_MS);
      const target = effectiveSoundscapeVolume(kind, this.volume);
      if (this.media && this.mediaSource === src) {
        // Resuming the same recording: no crossfade partner, just level.
        this.rampMedia(this.media, target, 120, undefined, true);
        await this.media.play();
        return;
      }
      this.releaseMedia(SOUNDSCAPE_CROSSFADE_MS);
      const media = new AudioCtor(src);
      this.media = media;
      this.mediaSource = src;
      media.loop = true;
      media.preload = 'auto';
      media.volume = 0;
      media.load?.();
      await media.play();
      if (this.media !== media) return; // superseded while loading
      this.rampMedia(media, target, SOUNDSCAPE_CROSSFADE_MS, undefined, true);
      return;
    }

    this.releaseMedia(SOUNDSCAPE_CROSSFADE_MS);
    if (!this.ctx) {
      const AC: typeof AudioContext =
        (window as any).AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AC();
    }
    const ctx = this.ctx;
    if (ctx.state === 'suspended') {
      const seq = this.stopSeq;
      await ctx.resume();
      if (seq !== this.stopSeq) return;
    }
    if (this.syntheticStopTimer) {
      clearTimeout(this.syntheticStopTimer);
      this.syntheticStopTimer = null;
    }

    // A fresh voice per scene (and per fan speed) so filter state from the
    // previous scene never bleeds into the new one. If one is already
    // sounding, it becomes the outgoing half of a crossfade.
    const voiceKey = soundscapeSourceKey(kind, speed);
    if (this.voiceKey !== voiceKey) {
      if (this.voice && this.processor) {
        this.outgoingVoice = this.voice;
        this.outgoingGain = this.voiceGain;
        this.outgoingPhase = this.phase;
        this.outgoingIndex = this.index;
        this.crossfade = 0;
      }
      this.voice = createSoundscapeVoice(kind, { seed: 421337, speed, sampleRate: ctx.sampleRate });
      this.voiceKey = voiceKey;
      this.phase = 0;
      this.index = 0;
    }
    this.voiceGain = SOUNDSCAPE_GAIN[kind];

    let fadeIn = false;
    if (!this.processor || !this.gain) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);

      const processor = ctx.createScriptProcessor(1024, 0, 2);
      processor.onaudioprocess = (event) => {
        const left = event.outputBuffer.getChannelData(0);
        const right = event.outputBuffer.getChannelData(1);
        for (let i = 0; i < left.length; i++) {
          const [l, r] = this.nextSample(ctx.sampleRate);
          // Last-line peak guard for generated scenes. Normal output stays
          // well below this ceiling; an unlucky random walk can never spike.
          left[i] = Math.max(-0.82, Math.min(0.82, l));
          right[i] = Math.max(-0.82, Math.min(0.82, r));
        }
      };
      processor.connect(gain);
      this.gain = gain;
      this.processor = processor;
      fadeIn = true;
    }

    this.rampGain(this.volume, fadeIn ? SOUNDSCAPE_CROSSFADE_MS : 50);
  }

  setVolume(volume: number) {
    this.volume = clamp01(volume);
    if (this.media) {
      // Only the current recording's ramp stops. Clearing every timer here
      // used to cancel the fade-out of a recording that had just been
      // swapped away, leaving it looping with nothing able to stop it.
      this.cancelMediaRamp();
      this.media.volume = effectiveSoundscapeVolume(this.kind, this.volume);
      return;
    }
    this.rampGain(this.volume, 50);
  }

  fadeOut(durationMs: number): Promise<void> {
    if (this.media) {
      const media = this.media;
      return new Promise(resolve => this.rampMedia(media, 0, durationMs, resolve, true));
    }
    if (!this.ctx || !this.gain) return Promise.resolve();
    this.rampGain(0, durationMs);
    return new Promise(resolve => setTimeout(resolve, durationMs));
  }

  stop() {
    this.stopSeq += 1;
    this.releaseMedia(80);
    this.fadeSyntheticOut(80);
  }

  private rampGain(target: number, ms: number) {
    const ctx = this.ctx;
    const gain = this.gain;
    if (!ctx || !gain) return;
    const t = ctx.currentTime;
    try { gain.gain.cancelScheduledValues(t); } catch {}
    try { gain.gain.setValueAtTime(gain.gain.value, t); } catch {}
    try { gain.gain.linearRampToValueAtTime(target, t + Math.max(0.01, ms / 1000)); } catch {}
  }

  // HTMLAudio has no gain ramp, so volume is stepped on a short interval.
  // `current` marks a ramp on the recording now playing; it replaces any
  // earlier one and can be cancelled by a volume change or a scene swap.
  private rampMedia(media: any, target: number, ms: number, onDone?: () => void, current = false) {
    if (current) this.cancelMediaRamp();
    const start = typeof media.volume === 'number' ? media.volume : 1;
    const steps = Math.max(1, Math.round(ms / 40));
    let i = 0;
    const interval = setInterval(() => {
      i += 1;
      try { media.volume = Math.max(0, Math.min(1, start + (target - start) * (i / steps))); } catch {}
      if (i >= steps) {
        clearInterval(interval);
        this.mediaTimers.delete(interval);
        if (this.mediaRamp?.interval === interval) this.mediaRamp = null;
        onDone?.();
      }
    }, ms / steps);
    this.mediaTimers.add(interval);
    if (current) this.mediaRamp = { interval, onDone };
  }

  // Stops the current recording's ramp where it is. Its completion callback
  // still runs, so a sleep fade waiting on it can finish instead of hanging.
  private cancelMediaRamp() {
    const ramp = this.mediaRamp;
    if (!ramp) return;
    this.mediaRamp = null;
    clearInterval(ramp.interval);
    this.mediaTimers.delete(ramp.interval);
    ramp.onDone?.();
  }

  // Hands the current recording off to a fade-out and forgets it, so a new
  // lane can start underneath while it is still audible.
  private releaseMedia(fadeMs: number) {
    const media = this.media;
    this.media = null;
    this.mediaSource = null;
    if (!media) return;
    // A fade-in still running on this recording would fight its fade-out.
    this.cancelMediaRamp();
    this.rampMedia(media, 0, fadeMs, () => {
      try { media.pause(); } catch {}
      try { media.currentTime = 0; } catch {}
    });
  }

  private fadeSyntheticOut(fadeMs: number) {
    const ctx = this.ctx;
    const gain = this.gain;
    const processor = this.processor;
    if (!ctx || !processor || !gain) return;
    this.rampGain(0, fadeMs);
    if (this.syntheticStopTimer) clearTimeout(this.syntheticStopTimer);
    this.syntheticStopTimer = setTimeout(() => {
      this.syntheticStopTimer = null;
      // Only tear down if nothing restarted the lane during the fade.
      if (this.processor !== processor) return;
      this.gain = null;
      this.processor = null;
      this.voice = null;
      this.voiceKey = null;
      this.outgoingVoice = null;
      try { processor.disconnect(); } catch {}
      try { gain.disconnect(); } catch {}
    }, fadeMs + 30);
  }

  private nextSample(sampleRate: number): [number, number] {
    if (!this.voice) {
      this.voice = createSoundscapeVoice(this.kind, { seed: 421337, sampleRate });
      this.voiceKey = soundscapeSourceKey(this.kind, DEFAULT_FAN_SPEED);
      this.voiceGain = SOUNDSCAPE_GAIN[this.kind];
    }
    const t = this.phase;
    this.phase += 1 / sampleRate;
    const [l, r] = this.voice.next(t, this.index++);
    const outgoing = this.outgoingVoice;
    if (!outgoing) return [l * this.voiceGain, r * this.voiceGain];

    // Equal-power crossfade between the two voices at their own levels.
    const ot = this.outgoingPhase;
    this.outgoingPhase += 1 / sampleRate;
    const [ol, or] = outgoing.next(ot, this.outgoingIndex++);
    const x = this.crossfade;
    const inW = Math.sin(x * Math.PI / 2) * this.voiceGain;
    const outW = Math.cos(x * Math.PI / 2) * this.outgoingGain;
    this.crossfade += 1000 / (SOUNDSCAPE_CROSSFADE_MS * sampleRate);
    if (this.crossfade >= 1) {
      this.crossfade = 1;
      this.outgoingVoice = null;
    }
    return [l * inW + ol * outW, r * inW + or * outW];
  }
}

// ---------------------------------------------------------------------------
//   ManifestQuote
// ---------------------------------------------------------------------------

// Every fade keeps the display awake on an otherwise idle page, so Android
// takes a shorter one and holds each line longer.
const QUOTE_FADE_MS = Platform.OS === 'android' ? 700 : 1200;
const QUOTE_HOLD_MS = Platform.OS === 'android' ? 14000 : 9000;

function ManifestQuote() {
  // Random starting point; a fixed start would mean the deep cuts in a
  // 100+ quote pool are almost never seen.
  const [idx, setIdx] = useState(() => Math.floor(Math.random() * QUOTES.length));
  const fade = useRef(new Animated.Value(1)).current;
  const reduceMotion = useReduceMotion();
  useEffect(() => {
    let cancelled = false;
    const tick = () => {
      if (reduceMotion) {
        setIdx(i => (i + 1) % QUOTES.length);
        return;
      }
      Animated.timing(fade, { toValue: 0, duration: QUOTE_FADE_MS, easing: Easing.inOut(Easing.sin), useNativeDriver: true }).start(({ finished }) => {
        if (cancelled || !finished) return;
        setIdx(i => (i + 1) % QUOTES.length);
        Animated.timing(fade, { toValue: 1, duration: QUOTE_FADE_MS, easing: Easing.inOut(Easing.sin), useNativeDriver: true }).start();
      });
    };
    const interval = setInterval(tick, QUOTE_HOLD_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
      fade.stopAnimation();
      fade.setValue(1);
    };
  }, [fade, reduceMotion]);
  return (
    <Animated.Text style={[styles.quote, { opacity: fade }]}>
      “{QUOTES[idx]}”
    </Animated.Text>
  );
}

// ---------------------------------------------------------------------------
//   WaveBackground. Ocean waves animated when playing
// ---------------------------------------------------------------------------

// Long enough that the room's color never visibly shifts when sound stops.
const PALETTE_SETTLE_MS = 3200;

// Renders one palette as a full background. Used by WaveBackground to
// crossfade between palettes when the band changes.
function PaletteLayer({ band, playing }: { band: BandKey; playing: boolean }) {
  const palette = PALETTES[band];
  const { height: screenHeight } = useWindowDimensions();
  // Keep Android's full-screen palette static. The active room still supplies
  // its focused playback animation, while avoiding three additional
  // translucent, display-rate redraws behind the entire app.
  const backgroundMotionEnabled = playing && Platform.OS !== 'android';

  // All three go there and back and ease home when the sound stops. The
  // stripe used to climb once and then sit still on the web, and jump back to
  // the bottom at the end of each climb on iOS.
  const xfade = useYoyo(backgroundMotionEnabled, 22400, 0, PALETTE_SETTLE_MS);
  const drift = useYoyo(backgroundMotionEnabled, 86000, 0, PALETTE_SETTLE_MS);
  const wash = useYoyo(backgroundMotionEnabled, 15600, 0, PALETTE_SETTLE_MS);

  const op1 = xfade.interpolate({ inputRange: [0, 1], outputRange: [0.95, 0.20] });
  const op2 = xfade.interpolate({ inputRange: [0, 1], outputRange: [0.20, 0.95] });
  const driftY = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -screenHeight * 0.22] });
  const washOpacity = wash.interpolate({ inputRange: [0, 1], outputRange: [0.38, 0.76] });

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.base[0], overflow: 'hidden' }]} pointerEvents="none">
      {/* Static rich base. Always shows even when paused */}
      <LinearGradient
        colors={[palette.base[0], palette.waves[0], palette.base[1], palette.base[2]]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Layer A. Diagonal TL → BR, secondary tones with a hot accent stop */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: op1 }]}>
        <LinearGradient
          colors={[palette.waves[1], palette.base[1], palette.accent + 'cc', palette.waves[0]]}
          locations={[0, 0.4, 0.7, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {/* Layer B. Counter-diagonal TR → BL, brighter tones */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: op2 }]}>
        <LinearGradient
          colors={[palette.accent + 'cc', palette.waves[2], palette.base[1], palette.waves[0]]}
          locations={[0, 0.3, 0.65, 1]}
          start={{ x: 1, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {/* Slow vertical accent stripe drifting upward. Adds visible motion */}
      <Animated.View
        style={{
          position: 'absolute',
          left: 0, right: 0,
          top: 0, height: screenHeight * 1.6,
          opacity: washOpacity,
          transform: [{ translateY: driftY }],
        }}
      >
        <LinearGradient
          colors={[palette.accent + '00', palette.accent + '55', palette.accent + '00']}
          locations={[0, 0.5, 1]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={{ width: '100%', height: '100%' }}
        />
      </Animated.View>
    </View>
  );
}

// Wrapper that crossfades between palettes when the active band changes.
// Keep layers in one keyed stack so the incoming palette is not remounted when
// it becomes the only visible layer. Remounting resets the internal drift/fade
// animations and reads as a snap right after the crossfade completes.
function WaveBackground({
  band, playing, overrideColor,
}: {
  band: BandKey;
  playing: boolean;
  overrideColor?: string | null;
}) {
  // "Single app color" setting: pin the backdrop to one flat color and skip
  // the band palettes and their crossfades entirely.
  if (overrideColor) {
    return <View style={[StyleSheet.absoluteFill, { backgroundColor: overrideColor }]} />;
  }
  return <WaveBackgroundAnimated band={band} playing={playing} />;
}

function WaveBackgroundAnimated({ band, playing }: { band: BandKey; playing: boolean }) {
  type LayerSpec = { band: BandKey; key: number; opacity: Animated.Value };
  const counter = useRef(0);
  const [layers, setLayers] = useState<LayerSpec[]>(() => [
    { band, key: 0, opacity: new Animated.Value(1) },
  ]);
  const layersRef = useRef<LayerSpec[]>(layers);
  // Tracks the currently running crossfade so a rapid band change can cancel it
  // before its completion callback fires and clobbers the new state. Generation
  // counter is the belt-and-suspenders fallback in case stop() races.
  const runningAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const generationRef = useRef(0);

  useEffect(() => {
    layersRef.current = layers;
  }, [layers]);

  useEffect(() => {
    const currentLayers = layersRef.current;
    const topLayer = currentLayers[currentLayers.length - 1];
    if (topLayer?.band === band) return;

    // Cancel any in-flight crossfade. Without this, the old start() callback
    // still fires later and overwrites the stack, leaving stale layers visible.
    if (runningAnimRef.current) {
      runningAnimRef.current.stop();
      runningAnimRef.current = null;
    }

    counter.current += 1;
    generationRef.current += 1;
    const myGeneration = generationRef.current;
    const layer: LayerSpec = {
      band,
      key: counter.current,
      opacity: new Animated.Value(0),
    };
    const nextLayers = [...currentLayers, layer];
    layersRef.current = nextLayers;
    setLayers(nextLayers);
    const anim = Animated.parallel([
      Animated.timing(layer.opacity, {
        toValue: 1,
        duration: PALETTE_CROSSFADE_MS,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
      ...currentLayers.map((existingLayer) =>
        Animated.timing(existingLayer.opacity, {
          toValue: 0,
          duration: PALETTE_CROSSFADE_MS,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        })
      ),
    ]);
    runningAnimRef.current = anim;
    anim.start(({ finished }) => {
      // Late callbacks from cancelled animations must NOT replace the current
      // stack with a stale layer. Two checks: finished flag
      // (stop() should make this false) AND generation match (in case stop()
      // races and the callback still reports finished=true).
      if (!finished) return;
      if (myGeneration !== generationRef.current) return;
      runningAnimRef.current = null;
      layersRef.current = [layer];
      setLayers([layer]);
    });
  }, [band]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {layers.map((layer) => (
        <Animated.View key={layer.key} style={[StyleSheet.absoluteFill, { opacity: layer.opacity }]}>
          <PaletteLayer band={layer.band} playing={playing} />
        </Animated.View>
      ))}
    </View>
  );
}

// ===========================================================================
//   App
// ===========================================================================

type Tab = 'frequencies' | 'breath' | 'chakras' | 'horoscopes' | 'more';

type ActiveRoutineSession = {
  path: RoutinePathPayload;
  stepIndex: number;
  startedAt: number;
  stepEndsAt: number;
};

const STORAGE_KEY_NOTIF = '@simply_ambient_notif_pref_v1';
const STORAGE_KEY_SINGLE_COLOR = '@simply_ambient_single_color_v1';
const STORAGE_KEY_PINNED_MORE_PAGES = '@simply_ambient_pinned_more_pages_v1';
// Legacy soundscapes-in-navbar flag. Soundscapes is now pinned by default
// whenever no pinned list has been stored, which covers every state this flag
// could migrate to, so it is only cleaned up here.
const STORAGE_KEY_NAV_SOUNDSCAPES = '@simply_ambient_nav_soundscapes_v1';
const STORAGE_KEY_FAN_SPEED = '@simply_ambient_fan_speed_v1';
// The day's affirmation, stored as JSON {date: 'YYYY-MM-DD' local, text} so
// one phrase holds for the whole day across launches and hub previews.
const STORAGE_KEY_AFFIRMATION = '@simply_ambient_affirmation_v1';
const SLEEP_TIMER_OPTIONS = [0, 5, 10, 15, 30, 60] as const; // minutes

// Local calendar date as YYYY-MM-DD, for day-keyed storage.
function localDateKey(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function AppContent() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('frequencies');
  const [tabBarHeight, setTabBarHeight] = useState(72 + insets.bottom);
  const [pinnedMorePages, setPinnedMorePages] = useState<PinnableMorePageId[]>([]);
  const pinnedMorePagesRef = useRef<PinnableMorePageId[]>([]);
  // Prevent an async launch read from overwriting a pin action made while
  // storage is still hydrating.
  const pinnedMorePagesTouched = useRef(false);
  const [newlyPinnedMorePage, setNewlyPinnedMorePage] = useState<PinnableMorePageId | null>(null);
  const [moreActivePage, setMoreActivePage] = useState<MorePageId | null>(null);
  // Deep links into any More room; `hub` returns from a room to More's index.
  const [morePageRequest, setMorePageRequest] = useState<MorePageId | 'hub' | null>(null);
  // A technique a deep link or quick action asked the Breathe tab to open.
  const [breathRequest, setBreathRequest] = useState<string | null>(null);
  // Tab crossfade, as the released app had it. The incoming tab is reset to
  // invisible during the render that swaps tabs, and the fade starts one
  // frame after it commits, so a slow mount never paints a bright flash or
  // animates a half-built screen. The ambient backdrop behind the tab layer
  // stays visible through the gap, so a slow mount reads as a quiet beat of
  // open sky instead of a black cover.
  const tabFade = useRef(new Animated.Value(1)).current;
  const lastTab = useRef<Tab>(tab);
  const tabFadePending = useRef(false);
  if (lastTab.current !== tab) {
    lastTab.current = tab;
    tabFadePending.current = true;
    // Native hides the incoming tab right here, inside the swap render.
    if (Platform.OS !== 'web') tabFade.setValue(0);
  }
  // On web the same write re-renders the animated view while this component
  // is still rendering, which React reports as an error on every tab change.
  // A layout effect runs after the commit and before the browser paints, so
  // the incoming tab is hidden just as early without the mid-render update.
  useLayoutEffect(() => {
    if (Platform.OS === 'web' && tabFadePending.current) tabFade.setValue(0);
  }, [tab, tabFade]);

  useEffect(() => {
    if (!tabFadePending.current) return;
    tabFadePending.current = false;
    const raf = requestAnimationFrame(() => {
      Animated.timing(tabFade, {
        toValue: 1,
        duration: 540,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
    return () => cancelAnimationFrame(raf);
  }, [tab, tabFade]);

  function switchTab(next: Tab, prepare?: () => void) {
    prepare?.();
    if (tab !== next) setTab(next);
  }

  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY_ONBOARDED).then(v => {
      if (!v) setShowOnboarding(true);
      setOnboardingChecked(true);
    }).catch(() => setOnboardingChecked(true));
    AsyncStorage.getItem(STORAGE_KEY_SINGLE_COLOR).then(v => {
      if (v) setSingleColor(v);
    }).catch(() => {});
    AsyncStorage.getItem(STORAGE_KEY_PINNED_MORE_PAGES).then(storedPins => {
      if (pinnedMorePagesTouched.current) return;
      const next = resolvePinnedMorePages(storedPins);
      pinnedMorePagesRef.current = next;
      setPinnedMorePages(next);
    }).catch(() => {});
    // One of the rate-prompt gate counters (see lib/rateGate.ts).
    recordAppOpen().catch(() => {});
  }, []);

  // "Single app color": when set, the backdrop is pinned to this flat color
  // instead of the band-driven animated palettes.
  const [singleColor, setSingleColor] = useState<string | null>(null);

  function togglePinnedMorePage(id: PinnableMorePageId, next: boolean) {
    if (!isPinnableMorePage(id)) return;
    pinnedMorePagesTouched.current = true;
    const current = pinnedMorePagesRef.current;
    const alreadyPinned = current.includes(id);
    if (alreadyPinned === next) return;

    const updated = next
      ? [...current, id]
      : current.filter(pageId => pageId !== id);
    pinnedMorePagesRef.current = updated;
    setPinnedMorePages(updated);
    if (next) setNewlyPinnedMorePage(id);
    else setNewlyPinnedMorePage(previous => previous === id ? null : previous);
    AsyncStorage.setItem(STORAGE_KEY_PINNED_MORE_PAGES, JSON.stringify(updated)).catch(() => {});
  }

  function clearPinnedMorePages() {
    pinnedMorePagesTouched.current = true;
    pinnedMorePagesRef.current = [];
    setPinnedMorePages([]);
    setNewlyPinnedMorePage(null);
    // Store an explicit empty list. Removing the key would bring the default
    // pins back on the next launch.
    AsyncStorage.setItem(STORAGE_KEY_PINNED_MORE_PAGES, JSON.stringify([])).catch(() => {});
    AsyncStorage.removeItem(STORAGE_KEY_NAV_SOUNDSCAPES).catch(() => {});
  }

  // Tabs mount on first visit and stay mounted after.
  const [visitedTabs, setVisitedTabs] = useState<Record<Tab, boolean>>({
    frequencies: true, breath: false, chakras: false, horoscopes: false, more: false,
  });
  // Marked during render, not in an effect, so a first visit mounts in the
  // same commit the tab fade is waiting on.
  if (!visitedTabs[tab]) setVisitedTabs({ ...visitedTabs, [tab]: true });

  function openMoreHub() {
    if (tab === 'more') {
      if (moreActivePage !== null) setMorePageRequest('hub');
      else setMoreActivePage(null);
      return;
    }
    // More stays mounted between visits, so ask it back to the hub the way a
    // fresh mount used to land there.
    switchTab('more', () => {
      setMoreActivePage(null);
      if (visitedTabs.more) setMorePageRequest('hub');
    });
  }

  function openMorePageFromNav(page: PinnableMorePageId) {
    switchTab('more', () => {
      setMoreActivePage(page);
      setMorePageRequest(page);
    });
  }
  function setSingleColorPref(c: string | null) {
    setSingleColor(c);
    if (c) AsyncStorage.setItem(STORAGE_KEY_SINGLE_COLOR, c).catch(() => {});
    else AsyncStorage.removeItem(STORAGE_KEY_SINGLE_COLOR).catch(() => {});
  }

  function dismissOnboarding() {
    AsyncStorage.setItem(STORAGE_KEY_ONBOARDED, '1').catch(() => {});
    setShowOnboarding(false);
  }

  // "Replay the intro" from More > Settings. Replay skips the legal and
  // profile steps (see OnboardingView) and never clears the onboarded flag.
  const [onboardingIsReplay, setOnboardingIsReplay] = useState(false);
  function replayOnboarding() {
    setOnboardingIsReplay(true);
    setShowOnboarding(true);
  }

  const [leftHz, setLeftHz] = useState(DEFAULT_LEFT);
  const [rightHz, setRightHz] = useState(DEFAULT_RIGHT);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [activeBand, setActiveBand] = useState<BandKey>('none');

  const [isTonePlaying, setIsTonePlaying] = useState(false);
  const [isToneLoading, setIsToneLoading] = useState(false);
  const [toneVolume, setToneVolume] = useState(1);

  const [userPresets, setUserPresets] = useState<UserPreset[]>([]);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveIncludesSoundscape, setSaveIncludesSoundscape] = useState(true);

  const [bgFileName, setBgFileName] = useState<string | null>(null);
  const [bgUri, setBgUri] = useState<string | null>(null);
  const [isBgPlaying, setIsBgPlaying] = useState(false);
  const [bgVolume, setBgVolume] = useState(0.5);
  const [activeSoundscapeId, setActiveSoundscapeId] = useState<SoundscapeKey | null>(null);
  const [fanSpeed, setFanSpeed] = useState<FanSpeed>(DEFAULT_FAN_SPEED);
  const fanSpeedRef = useRef<FanSpeed>(DEFAULT_FAN_SPEED);
  const [isSoundscapePlaying, setIsSoundscapePlaying] = useState(false);
  const [soundscapeVolume, setSoundscapeVolume] = useState(0.42);

  const [lunar, setLunar] = useState(() => lunarPhase());
  const [mySignId, setMySignId] = useState<string | null>(null);

  useEffect(() => {
    let midnightTimer: ReturnType<typeof setTimeout> | null = null;
    // A new local day brings a new moon reading and a new daily phrase. The
    // phrase loader keeps today's stored pick, so calling it again on the
    // same day changes nothing. After a data wipe the phrase is cleared on
    // purpose and stays cleared until the next launch.
    const refreshLunar = () => {
      setLunar(lunarPhase());
      if (stateRef.current.hasAffirmation) loadDailyAffirmation();
    };
    const scheduleMidnightRefresh = () => {
      const now = new Date();
      const nextMidnight = new Date(now);
      nextMidnight.setHours(24, 0, 2, 0);
      midnightTimer = setTimeout(() => {
        refreshLunar();
        scheduleMidnightRefresh();
      }, Math.max(1000, nextMidnight.getTime() - now.getTime()));
    };
    const appStateSubscription = AppState.addEventListener('change', state => {
      if (state === 'active') refreshLunar();
    });
    scheduleMidnightRefresh();
    return () => {
      if (midnightTimer) clearTimeout(midnightTimer);
      appStateSubscription.remove();
    };
  }, []);

  // More-tab state
  const [notifPref, setNotifPref] = useState<NotifPref>('off');
  const [affirmation, setAffirmation] = useState<string | null>(null);
  const [affLoading, setAffLoading] = useState(false);
  const [activeRoutine, setActiveRoutine] = useState<ActiveRoutineSession | null>(null);
  const activeRoutineRef = useRef<ActiveRoutineSession | null>(null);
  const cancelRoutineTimerRef = useRef<CancelTimer | null>(null);
  const routineGenerationRef = useRef(0);

  useEffect(() => {
    activeRoutineRef.current = activeRoutine;
  }, [activeRoutine]);

  useEffect(() => () => { cancelRoutineTimerRef.current?.(); }, []);

  // Sleep timer
  const [sleepMinutes, setSleepMinutes] = useState(0);
  const cancelSleepTimerRef = useRef<CancelTimer | null>(null);
  const [sleepEndsAt, setSleepEndsAt] = useState<number | null>(null);

  // Per-session audio-safety acknowledgement. Resets on cold start so users
  // get the volume reminder once each new session before the first Play tap.
  const [audioSafetyAck, setAudioSafetyAck] = useState(false);
  const [showAudioSafetyModal, setShowAudioSafetyModal] = useState(false);
  // What the listener asked to hear, held until they answer the reminder.
  const pendingPlayRef = useRef<(() => void) | null>(null);

  const mySign = useMemo(
    () => (mySignId && ZODIAC.find(z => z.id === mySignId)) || todaysSign(),
    // lunar refreshes at midnight and on return to the app, which carries an
    // unchosen sign across a zodiac cusp.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mySignId, lunar],
  );

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY_ZODIAC).then(v => {
      if (v) setMySignId(v);
    }).catch(() => {});
  }, []);

  function selectMyZodiac(z: Zodiac) {
    setMySignId(z.id);
    AsyncStorage.setItem(STORAGE_KEY_ZODIAC, z.id).catch(() => {});
  }

  // Affirmations. The explicit reroll draws a fresh phrase and stores it as
  // today's pick, so the choice holds until the day ends and the hub
  // preview shows the same text.
  async function refreshAffirmation() {
    setAffLoading(true);
    try {
      const text = randomAffirmation();
      setAffirmation(text);
      AsyncStorage.setItem(
        STORAGE_KEY_AFFIRMATION,
        JSON.stringify({ date: localDateKey(), text }),
      ).catch(() => {});
    } finally {
      setAffLoading(false);
    }
  }

  // On launch, reuse a pick stored earlier today; on a new day, draw and
  // store a fresh one. This keeps the "daily" framing true.
  async function loadDailyAffirmation() {
    setAffLoading(true);
    try {
      const today = localDateKey();
      const raw = await AsyncStorage.getItem(STORAGE_KEY_AFFIRMATION).catch(() => null);
      if (raw) {
        try {
          const stored = JSON.parse(raw) as { date?: string; text?: string };
          if (stored?.date === today && typeof stored.text === 'string' && stored.text) {
            setAffirmation(stored.text);
            return;
          }
        } catch {}
      }
      const text = randomAffirmation();
      setAffirmation(text);
      AsyncStorage.setItem(
        STORAGE_KEY_AFFIRMATION,
        JSON.stringify({ date: today, text }),
      ).catch(() => {});
    } finally {
      setAffLoading(false);
    }
  }

  // Load notification preference + initial affirmation on mount. Re-running
  // the scheduler tops the rolling one-shot batch back up to two weeks.
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY_NOTIF).then(v => {
      if (v === 'daily' || v === 'thrice') {
        setNotifPref(v);
        scheduleAffirmationNotifs(v);
      }
    }).catch(() => {});
    loadDailyAffirmation();
  }, []);

  function changeNotifPref(pref: NotifPref) {
    setNotifPref(pref);
    AsyncStorage.setItem(STORAGE_KEY_NOTIF, pref).catch(() => {});
    scheduleAffirmationNotifs(pref);
  }

  // Sleep timer: when minutes > 0, schedule a stop. It keeps counting if the
  // listener stops and starts again by hand, and the mini player shows the
  // time left; only a full stop, a routine, or a wipe clears it.
  function setSleepTimer(minutes: number) {
    cancelSleepTimerRef.current?.();
    cancelSleepTimerRef.current = null;
    setSleepMinutes(minutes);
    if (minutes > 0) {
      setSleepEndsAt(Date.now() + minutes * 60 * 1000);
      cancelSleepTimerRef.current = audioClock.after(minutes * 60 * 1000, () => {
        cancelSleepTimerRef.current = null;
        setSleepMinutes(0);
        setSleepEndsAt(null);
        fadeOutSessionRef.current();
      });
    } else {
      setSleepEndsAt(null);
    }
  }

  // Cancel sleep timer when component unmounts.
  useEffect(() => () => { cancelSleepTimerRef.current?.(); }, []);

  const fadeOutSessionRef = useRef<() => void>(() => {});
  useEffect(() => { fadeOutSessionRef.current = fadeOutSession; });

  // Anything that came due while the app was away and silent (no audio
  // reports to drive the clock) settles the moment it returns.
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') audioClock.tick();
    });
    return () => sub.remove();
  }, []);

  const tonePlayerRef = useRef<AudioPlayer | null>(null);
  // Lock screen and media-notification controls follow one native player at
  // a time: the tone while it plays, otherwise the soundscape.
  const lockScreenPlayerRef = useRef<AudioPlayer | null>(null);
  const lockScreenSubRef = useRef<{ remove(): void } | null>(null);
  const cancelExternalPauseRef = useRef<CancelTimer | null>(null);
  const tonePlayGenRef = useRef(0);
  const pendingToneWritesRef = useRef(new Set<Promise<void>>());
  const bgPlayerRef = useRef<AudioPlayer | null>(null);
  const soundscapePlayerRef = useRef<AudioPlayer | null>(null);
  const soundscapePlayGenRef = useRef(0);
  const pendingSoundscapeSourcesRef = useRef(new Set<Promise<AudioSource>>());
  // Keyed by soundscapeSourceKey, so a fan at each speed is its own render.
  const soundscapeCacheRef = useRef<Record<string, string>>({});
  const soundscapeBuildsRef = useRef<Record<string, Promise<string>>>({});
  const soundscapeSourceKeyRef = useRef<string | null>(null);
  // Web-only: gapless oscillator engine, created lazily on first play.
  const webToneRef = useRef<WebToneEngine | null>(null);
  const webSoundscapeRef = useRef<WebSoundscapeEngine | null>(null);
  const toneVolumeRef = useRef(toneVolume);
  // Ahead of the throttled state, so a mix that sets the level and starts
  // its scene in the same tick plays at the level it just set.
  const soundscapeVolumeRef = useRef(soundscapeVolume);

  useEffect(() => {
    toneVolumeRef.current = toneVolume;
  }, [toneVolume]);

  // Refs that always reflect latest values, for use inside throttle callbacks.
  const hasAffirmation = affirmation != null;
  const stateRef = useRef({ leftHz, rightHz, isTonePlaying, isSoundscapePlaying, isBgPlaying, hasAffirmation });
  useEffect(() => {
    stateRef.current = { leftHz, rightHz, isTonePlaying, isSoundscapePlaying, isBgPlaying, hasAffirmation };
  }, [leftHz, rightHz, isTonePlaying, isSoundscapePlaying, isBgPlaying, hasAffirmation]);

  // Listening for five minutes or more marks the day as practiced. The timer
  // logs it mid-session; the stop path re-checks by wall clock.
  const LISTEN_PRACTICE_MS = 5 * 60 * 1000;
  const listenStartedAtRef = useRef<number | null>(null);
  const cancelListenTimerRef = useRef<CancelTimer | null>(null);
  const anyAudioPlaying = isTonePlaying || isSoundscapePlaying;
  useEffect(() => {
    if (anyAudioPlaying) {
      if (listenStartedAtRef.current == null) {
        listenStartedAtRef.current = Date.now();
        cancelListenTimerRef.current = audioClock.after(LISTEN_PRACTICE_MS, () => {
          cancelListenTimerRef.current = null;
          logPractice('listen').catch(() => {});
        });
      }
      return;
    }
    cancelListenTimerRef.current?.();
    cancelListenTimerRef.current = null;
    const startedAt = listenStartedAtRef.current;
    listenStartedAtRef.current = null;
    if (startedAt != null && Date.now() - startedAt >= LISTEN_PRACTICE_MS) {
      logPractice('listen').catch(() => {});
    }
  }, [anyAudioPlaying]);

  const slideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slideLastFireRef = useRef(0);
  const slidePendingRef = useRef<{ l: number; r: number } | null>(null);

  const beat = Math.abs(leftHz - rightHz);
  const band = useMemo(() => bandFor(beat), [beat]);
  const activeTuning = activeBand === 'tuning'
    ? TUNINGS.find(t => t.id === activePresetId) ?? null
    : null;
  const activeChakra = activePresetId && activePresetId.startsWith('cr-')
    ? CHAKRAS.find(c => c.id === activePresetId) ?? null
    : null;
  const activeDosha = activePresetId?.startsWith('dosha-')
    ? DOSHAS.find(d => `dosha-${d.id}` === activePresetId) ?? null
    : null;
  // Traditional pitches are played in a gentler octave. Say so wherever the
  // named pitch and the ear readouts sit side by side.
  const namedPitchHz = activeTuning?.hz ?? activeChakra?.hz ?? activeDosha?.balanceHz ?? null;
  const tuningNote = namedPitchHz == null ? null : octaveNote(namedPitchHz, (leftHz + rightHz) / 2);
  const activeSoundscape = activeSoundscapeId
    ? SOUNDSCAPES.find(s => s.id === activeSoundscapeId) ?? null
    : null;
  const activeRoutineSteps = useMemo(
    () => (activeRoutine ? orderedRoutineSteps(activeRoutine.path) : []),
    [activeRoutine],
  );
  const activeRoutineStep = activeRoutine
    ? activeRoutineSteps[activeRoutine.stepIndex] ?? null
    : null;
  const activeRoutineFrequency = activeRoutine && activeRoutineStep
    ? `${activeRoutineStep.bandTarget.charAt(0).toUpperCase()}${activeRoutineStep.bandTarget.slice(1)} · ${activeRoutineStep.targetHz} Hz`
    : null;
  const beatColor =
    // At rest the controls already wear the color of the beat they will play.
    activeBand === 'none' ? band.color :
    activeChakra ? activeChakra.color :
    activeBand === 'tuning' ? PALETTES.tuning.accent :
    PALETTES[activeBand]?.accent ?? band.color;

  // Mount: audio mode + load saved presets.
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true }).catch(() => {});
    AsyncStorage.getItem(STORAGE_KEY_FAN_SPEED).then(v => {
      if (isFanSpeed(v)) {
        fanSpeedRef.current = v;
        setFanSpeed(v);
      }
    }).catch(() => {});
    AsyncStorage.getItem(STORAGE_KEY)
      .then(raw => {
        if (!raw) return;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setUserPresets(parsed);
        } catch {
          // Corrupted preset blob. Drop it silently.
        }
      })
      .catch(() => {})
      .finally(() => { presetsHydratedRef.current = true; });
    return () => {
      try { lockScreenSubRef.current?.remove(); } catch {}
      try { lockScreenPlayerRef.current?.clearLockScreenControls(); } catch {}
      try { webToneRef.current?.stop(); } catch {}
      try { tonePlayerRef.current?.release(); } catch {}
      try { tonePlayerRef.current?.remove?.(); } catch {}
      try { bgPlayerRef.current?.release(); } catch {}
      try { bgPlayerRef.current?.remove?.(); } catch {}
      try { soundscapePlayerRef.current?.release(); } catch {}
      try { soundscapePlayerRef.current?.remove?.(); } catch {}
      try { webSoundscapeRef.current?.stop(); } catch {}
    };
  }, []);

  // Persist presets, but only after hydration has finished. This effect also
  // fires on the initial [] state, and writing that before the load resolves
  // would wipe saved presets if the app is killed in the window (or if the
  // load fails).
  const presetsHydratedRef = useRef(false);
  // A successful destructive wipe resets the in-memory preset array. Skip the
  // persistence effect for that one reset so it cannot recreate a just-removed
  // AsyncStorage key as an empty JSON array.
  const skipNextPresetPersistRef = useRef(false);
  useEffect(() => {
    if (!presetsHydratedRef.current) return;
    if (skipNextPresetPersistRef.current) {
      skipNextPresetPersistRef.current = false;
      return;
    }
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(userPresets)).catch(() => {});
  }, [userPresets]);

  // --- Audio core ----------------------------------------------------------

  async function loadAndPlay(l: number, r: number) {
    const myGen = ++tonePlayGenRef.current;
    setIsToneLoading(true);
    try {
      // Web: drive the oscillator engine directly. No WAV, no looping, so no
      // seam. Repeated calls (e.g. dragging a slider) glide the frequencies.
      if (Platform.OS === 'web') {
        if (!webToneRef.current) webToneRef.current = new WebToneEngine();
        webToneRef.current.setVolume(toneVolumeRef.current);
        await webToneRef.current.play(clampHz(l), clampHz(r));
        if (myGen !== tonePlayGenRef.current) {
          // A newer call owns the shared engine now. Do not stop it here;
          // that would silence the tones the winning call just started.
          return;
        }
        setIsTonePlaying(true);
        return;
      }

      // Yield so the UI can update before we synthesize.
      await yieldToUi();
      const base64 = buildWav(clampHz(l), clampHz(r));
      if (myGen !== tonePlayGenRef.current) return;

      // Native writes the synthesized WAV to a cache file and plays the file
      // URI (with a cache-busting query so the audio system re-reads it).
      const toneWrite = FileSystem.writeAsStringAsync(TONE_FILE_PATH, base64, {
        encoding: FileSystem.EncodingType.Base64,
      });
      pendingToneWritesRef.current.add(toneWrite);
      try {
        await toneWrite;
      } finally {
        pendingToneWritesRef.current.delete(toneWrite);
      }
      if (myGen !== tonePlayGenRef.current) return;
      const source = { uri: `${TONE_FILE_PATH}?v=${Date.now()}` };

      const existing = tonePlayerRef.current;
      if (existing) {
        try { existing.pause(); } catch {}
        try {
          existing.replace(source);
        } catch {
          // If replace is unavailable, hard-reset.
          try { existing.release(); } catch {}
          try { existing.remove?.(); } catch {}
          tonePlayerRef.current = createSessionPlayer(source);
          tonePlayerRef.current.loop = true;
          tonePlayerRef.current.volume = toneVolumeRef.current;
        }
      } else {
        const p = createSessionPlayer(source);
        p.loop = true;
        p.volume = toneVolumeRef.current;
        tonePlayerRef.current = p;
      }

      // replace() retains the existing player instance, so explicitly apply
      // the latest level for both replacement and newly created paths.
      if (tonePlayerRef.current) tonePlayerRef.current.volume = toneVolumeRef.current;

      if (myGen !== tonePlayGenRef.current) {
        try { tonePlayerRef.current?.pause(); } catch {}
        return;
      }

      tonePlayerRef.current?.play();
      setIsTonePlaying(true);
    } catch (e) {
      console.warn('tone load failed', e);
    } finally {
      if (myGen === tonePlayGenRef.current) setIsToneLoading(false);
    }
  }

  function clearRoutineSchedule() {
    if (!activeRoutineRef.current && !cancelRoutineTimerRef.current) return;
    routineGenerationRef.current += 1;
    cancelRoutineTimerRef.current?.();
    cancelRoutineTimerRef.current = null;
    activeRoutineRef.current = null;
    setActiveRoutine(null);
  }

  function stopTones() {
    clearRoutineSchedule();
    tonePlayGenRef.current++;
    if (slideTimeoutRef.current) {
      clearTimeout(slideTimeoutRef.current);
      slideTimeoutRef.current = null;
    }
    slidePendingRef.current = null;
    if (Platform.OS === 'web') {
      try { webToneRef.current?.stop(); } catch {}
      setIsTonePlaying(false);
      setIsToneLoading(false);
      return;
    }
    const player = tonePlayerRef.current;
    tonePlayerRef.current = null;
    if (player) {
      releaseLockScreen(player);
      try { (player as any).loop = false; } catch {}
      try { player.volume = 0; } catch {}
      try { player.pause(); } catch {}
      try { player.release(); } catch {}
      try { (player as any).remove?.(); } catch {}
    }
    setIsTonePlaying(false);
    setIsToneLoading(false);
  }

  function orderedRoutineSteps(path: RoutinePathPayload): RoutinePathStep[] {
    return [...path.steps].sort((a, b) => a.order - b.order);
  }

  function applyRoutineStep(step: RoutinePathStep) {
    const preset = PRESETS.find(item => item.id === step.presetId);
    const carrier = preset?.carrier ?? 200;
    const half = step.targetHz / 2;
    const l = clampHz(carrier - half);
    const r = clampHz(carrier + half);
    setLeftHz(l);
    setRightHz(r);
    setActivePresetId(step.presetId);
    setActiveBand(step.bandTarget);
    loadAndPlay(l, r);
  }

  function syncRoutineToClock(
    path: RoutinePathPayload,
    startedAt: number,
    generation: number,
  ) {
    if (generation !== routineGenerationRef.current) return;
    const steps = orderedRoutineSteps(path);
    if (!steps.length) return;

    const now = Date.now();
    const elapsed = Math.max(0, now - startedAt);
    let cumulativeMs = 0;
    let nextStepIndex = -1;
    let stepEndsAt = startedAt;
    for (let index = 0; index < steps.length; index += 1) {
      cumulativeMs += steps[index].durationMinutes * 60 * 1000;
      if (elapsed < cumulativeMs) {
        nextStepIndex = index;
        stepEndsAt = startedAt + cumulativeMs;
        break;
      }
    }

    if (nextStepIndex < 0) {
      stopTones();
      return;
    }

    const previous = activeRoutineRef.current;
    const nextSession: ActiveRoutineSession = {
      path,
      stepIndex: nextStepIndex,
      startedAt,
      stepEndsAt,
    };
    activeRoutineRef.current = nextSession;
    setActiveRoutine(nextSession);

    if (
      previous?.path.id !== path.id
      || previous.stepIndex !== nextStepIndex
      || !stateRef.current.isTonePlaying
    ) {
      applyRoutineStep(steps[nextStepIndex]);
    }

    cancelRoutineTimerRef.current?.();
    cancelRoutineTimerRef.current = audioClock.after(Math.max(50, stepEndsAt - Date.now()), () => {
      cancelRoutineTimerRef.current = null;
      syncRoutineToClock(path, startedAt, generation);
    });
  }

  function beginRoutine(path: RoutinePathPayload) {
    if (!path.steps.length) return;
    cancelRoutineTimerRef.current?.();
    cancelRoutineTimerRef.current = null;
    routineGenerationRef.current += 1;
    const generation = routineGenerationRef.current;
    setSleepTimer(0);
    syncRoutineToClock(path, Date.now(), generation);
  }

  function requestStartRoutine(path: RoutinePathPayload) {
    withVolumeCheck(() => beginRoutine(path));
  }

  function requestStopRoutine() {
    stopTones();
  }

  // --- Deep links and home screen quick actions ------------------------------

  function applyShortcut(target: ShortcutTarget) {
    switch (target.kind) {
      case 'tones':
        switchTab('frequencies');
        return;
      case 'breathe':
        switchTab('breath', () => { if (target.techniqueId) setBreathRequest(target.techniqueId); });
        return;
      case 'routine': {
        const path = findRoutine(target.id);
        switchTab('more', () => setMorePageRequest('routines'));
        if (path) requestStartRoutine(path);
        return;
      }
      case 'soundscape': {
        const scape = SOUNDSCAPES.find(s => s.id === target.id);
        switchTab('more', () => setMorePageRequest('soundscapes'));
        if (scape) withVolumeCheck(() => playSoundscape(scape.id));
        return;
      }
      case 'more': {
        if (target.page === 'hub') { openMoreHub(); return; }
        if (target.page in MORE_PAGE_META) {
          switchTab('more', () => setMorePageRequest(target.page as MorePageId));
        } else {
          openMoreHub();
        }
        return;
      }
    }
  }

  const applyShortcutRef = useRef(applyShortcut);
  useEffect(() => { applyShortcutRef.current = applyShortcut; });

  useEffect(() => {
    let cancelled = false;
    const handleUrl = (url: string | null) => {
      const target = parseShortcutUrl(url);
      if (target && !cancelled) applyShortcutRef.current(target);
    };
    Linking.getInitialURL().then(handleUrl).catch(() => {});
    const urlSub = Linking.addEventListener('url', event => handleUrl(event.url));

    // Quick actions are native only. The module is required lazily so the web
    // bundle and Expo Go, which lack the native side, never evaluate it.
    let quickSub: { remove(): void } | null = null;
    if (Platform.OS !== 'web') {
      try {
        const QuickActions = require('expo-quick-actions') as typeof import('expo-quick-actions');
        QuickActions.setItems(QUICK_ACTIONS.map(item => ({
          id: item.id,
          title: item.title,
          subtitle: item.subtitle,
          // SF Symbols exist only on iOS; Android falls back to the app icon.
          icon: Platform.OS === 'ios' ? item.icon : undefined,
          params: item.params,
        }))).catch(() => {});
        const initial = parseQuickAction(QuickActions.initial);
        if (initial) setTimeout(() => { if (!cancelled) applyShortcutRef.current(initial); }, 0);
        quickSub = QuickActions.addListener(action => {
          const target = parseQuickAction(action);
          if (target && !cancelled) applyShortcutRef.current(target);
        });
      } catch {}
    }
    return () => {
      cancelled = true;
      urlSub.remove();
      quickSub?.remove();
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState !== 'active') return;
      const session = activeRoutineRef.current;
      if (!session) return;
      syncRoutineToClock(session.path, session.startedAt, routineGenerationRef.current);
    });
    return () => subscription.remove();
  }, []);

  // Sleep-timer fade length shared by the native players and the web engines.
  const SLEEP_FADE_MS = 2500;
  // With the screen locked a fade can only step as often as the players
  // report, about twice a second, so it runs longer to keep each step small.
  const LOCKED_SLEEP_FADE_MS = 10000;

  function fadeNativePlayer(
    player: AudioPlayer | null,
    target: number,
    durationMs = SLEEP_FADE_MS,
    stillWanted: () => boolean = () => true,
  ) {
    if (!player) return Promise.resolve();
    const start = typeof player.volume === 'number' ? player.volume : 1;
    return audioClock.ramp(durationMs, progress => {
      if (!stillWanted()) return;
      try { player.volume = start + (target - start) * progress; } catch {}
    }, Math.max(16, durationMs / 18));
  }

  async function fadeOutSession() {
    const tone = tonePlayerRef.current;
    const bg = bgPlayerRef.current;
    const soundscape = soundscapePlayerRef.current;
    // Stopping or restarting a lane mid-fade takes it back from this ending.
    const toneGen = tonePlayGenRef.current;
    const soundscapeGen = soundscapePlayGenRef.current;
    const toneIsOurs = () => tonePlayGenRef.current === toneGen;
    const soundscapeIsOurs = () => soundscapePlayGenRef.current === soundscapeGen;
    // The only caller is the sleep timer, so a playing tone here means
    // the user listened through a whole timed session. Never prompts for a
    // review here (they may be asleep); it only feeds the gate counters.
    if (stateRef.current.isTonePlaying) recordSessionCompleted().catch(() => {});
    if (Platform.OS === 'web') {
      // Same gentle ending as native: ease both lanes down before stopping.
      await Promise.all([
        webToneRef.current?.fadeOut(SLEEP_FADE_MS) ?? Promise.resolve(),
        webSoundscapeRef.current?.fadeOut(SLEEP_FADE_MS) ?? Promise.resolve(),
      ]);
      stopTones();
      stopSoundscape();
      // The tone engine restarts from its configured level on the next play.
      // The soundscape engine takes its level as an argument to play, and
      // restoring it here ramped the generated scenes back up for a moment
      // before teardown, which ended the gentle fade with a burst of noise.
      webToneRef.current?.setVolume(toneVolumeRef.current);
    } else {
      const fadeMs = AppState.currentState === 'active' ? SLEEP_FADE_MS : LOCKED_SLEEP_FADE_MS;
      await Promise.all([
        fadeNativePlayer(tone, 0, fadeMs, toneIsOurs),
        fadeNativePlayer(bg, 0, fadeMs),
        fadeNativePlayer(soundscape, 0, fadeMs, soundscapeIsOurs),
      ]);
      if (tone && toneIsOurs()) stopTones();
    }
    if (bg) {
      try { bg.pause(); } catch {}
      try { bg.volume = bgVolume; } catch {}
      setIsBgPlaying(false);
    }
    if (soundscape && soundscapeIsOurs()) {
      try { soundscape.pause(); } catch {}
      try { soundscape.volume = soundscapeVolumeRef.current; } catch {}
      setIsSoundscapePlaying(false);
    }
  }

  function togglePlay() {
    if (isTonePlaying || isToneLoading) { stopTones(); return; }
    withVolumeCheck(startSession);
  }

  // Every way of starting sound passes through here. The reminder shows once
  // per app session, before the first sound of any kind, and confirming it
  // starts what was asked for. State resets on cold start.
  function withVolumeCheck(play: () => void) {
    if (audioSafetyAck) { play(); return; }
    pendingPlayRef.current = play;
    setShowAudioSafetyModal(true);
  }

  function acknowledgeAudioSafetyAndPlay() {
    setAudioSafetyAck(true);
    setShowAudioSafetyModal(false);
    const play = pendingPlayRef.current;
    pendingPlayRef.current = null;
    play?.();
  }

  function dismissAudioSafety() {
    pendingPlayRef.current = null;
    setShowAudioSafetyModal(false);
  }

  function startSession() {
    if (activeRoutineRef.current) {
      clearRoutineSchedule();
    }
    // The background palette follows activeBand, which starts as 'none'
    // (gray) until something sets it. Detect the band from the current pair
    // at session start so the backdrop transitions out of gray on play.
    if (activeBand === 'none') applyDetection(leftHz, rightHz);
    loadAndPlay(leftHz, rightHz);
  }

  // Fire-rate-limited live update used while sliders are being dragged.
  function liveUpdate(l: number, r: number) {
    if (!stateRef.current.isTonePlaying) return;
    slidePendingRef.current = { l, r };
    const now = Date.now();
    const since = now - slideLastFireRef.current;
    if (since >= SLIDE_THROTTLE_MS) {
      slideLastFireRef.current = now;
      const p = slidePendingRef.current;
      slidePendingRef.current = null;
      loadAndPlay(p.l, p.r);
    } else if (!slideTimeoutRef.current) {
      slideTimeoutRef.current = setTimeout(() => {
        slideTimeoutRef.current = null;
        slideLastFireRef.current = Date.now();
        const p = slidePendingRef.current;
        slidePendingRef.current = null;
        if (p) loadAndPlay(p.l, p.r);
      }, SLIDE_THROTTLE_MS - since);
    }
  }

  // --- Frequency commits (slider release / numpad submit) ------------------

  // Set band/preset state from a candidate L/R pair. If the carrier matches a
  // tuning frequency (within 1 Hz), light up the gold tuning theme; otherwise
  // fall back to the brainwave band derived from the beat.
  function applyDetection(l: number, r: number) {
    clearRoutineSchedule();
    const carrier = (l + r) / 2;
    const tuning = TUNINGS.find(t => Math.abs(t.hz - carrier) <= 1);
    if (tuning) {
      setActivePresetId(tuning.id);
      setActiveBand('tuning');
    } else {
      setActivePresetId(null);
      setActiveBand(bandFor(Math.abs(l - r)).key);
    }
  }

  function onLeftSlide(v: number) {
    const c = clampHz(v);
    setLeftHz(c);
    applyDetection(c, stateRef.current.rightHz);
    liveUpdate(c, stateRef.current.rightHz);
  }
  function onRightSlide(v: number) {
    const c = clampHz(v);
    setRightHz(c);
    applyDetection(stateRef.current.leftHz, c);
    liveUpdate(stateRef.current.leftHz, c);
  }

  function commitLeft(v: number) {
    const c = clampHz(v);
    setLeftHz(c);
    applyDetection(c, stateRef.current.rightHz);
    if (slideTimeoutRef.current) {
      clearTimeout(slideTimeoutRef.current);
      slideTimeoutRef.current = null;
    }
    slidePendingRef.current = null;
    if (stateRef.current.isTonePlaying) loadAndPlay(c, stateRef.current.rightHz);
  }
  function commitRight(v: number) {
    const c = clampHz(v);
    setRightHz(c);
    applyDetection(stateRef.current.leftHz, c);
    if (slideTimeoutRef.current) {
      clearTimeout(slideTimeoutRef.current);
      slideTimeoutRef.current = null;
    }
    slidePendingRef.current = null;
    if (stateRef.current.isTonePlaying) loadAndPlay(stateRef.current.leftHz, c);
  }

  // Beat-first control: the hero card lets users set the beat and carrier
  // directly (the mental model of binaural). splitBeatCarrier round-trips
  // exactly, so the sliders never get fed a drifted value mid-drag.
  function slideBeatCarrier(beatV: number, carrierV: number) {
    const [l, r] = splitBeatCarrier(beatV, carrierV);
    // Idempotency guard: if this produces the pair we already hold, do not
    // re-enter setState. Breaks any slider value-prop feedback cycle.
    if (l === liveHzRef.current.l && r === liveHzRef.current.r) return;
    liveHzRef.current = { l, r };
    hzPairState.set({ l, r });
    applyDetection(l, r);
    liveUpdate(l, r);
  }
  function commitBeatCarrier(beatV: number, carrierV: number) {
    const [l, r] = splitBeatCarrier(beatV, carrierV);
    hzPairState.cancel();
    liveHzRef.current = { l, r };
    setLeftHz(l);
    setRightHz(r);
    applyDetection(l, r);
    if (slideTimeoutRef.current) {
      clearTimeout(slideTimeoutRef.current);
      slideTimeoutRef.current = null;
    }
    slidePendingRef.current = null;
    if (stateRef.current.isTonePlaying) loadAndPlay(l, r);
  }

  function applyBuiltIn(p: BuiltInPreset) {
    clearRoutineSchedule();
    const half = p.beatHz / 2;
    const l = clampHz(p.carrier - half);
    const r = clampHz(p.carrier + half);
    setLeftHz(l);
    setRightHz(r);
    setActivePresetId(p.id);
    setActiveBand(p.band);
    if (stateRef.current.isTonePlaying) loadAndPlay(l, r);
  }

  function applyUser(p: UserPreset) {
    clearRoutineSchedule();
    // Presets saved by the first builds could hold values above today's
    // ceiling. Clamp so the readout matches what the tone engine will play.
    const l = clampHz(p.leftHz);
    const r = clampHz(p.rightHz);
    setLeftHz(l);
    setRightHz(r);
    setActivePresetId(p.id);
    const beatHz = Math.abs(l - r);
    setActiveBand(beatHz === 0 ? 'tuning' : bandFor(beatHz).key);
    if (stateRef.current.isTonePlaying) loadAndPlay(l, r);
    // A saved mix restores its soundscape lane too. The tone keeps the preset
    // rule above: it changes if it is playing and waits for Play otherwise.
    const mixScape = presetSoundscape(p);
    if (mixScape) {
      if (typeof p.toneVolume === 'number') changeToneVolume(p.toneVolume);
      if (typeof p.soundscapeVolume === 'number') changeSoundscapeVolume(clamp01(p.soundscapeVolume));
      if (isFanSoundscape(mixScape.id) && isFanSpeed(p.fanSpeed) && p.fanSpeed !== fanSpeedRef.current) {
        fanSpeedRef.current = p.fanSpeed;
        setFanSpeed(p.fanSpeed);
        AsyncStorage.setItem(STORAGE_KEY_FAN_SPEED, p.fanSpeed).catch(() => {});
      }
      withVolumeCheck(() => playSoundscape(mixScape.id));
    }
  }

  function applyTuning(t: TuningPreset) {
    clearRoutineSchedule();
    // Carrier dropped by octaves into a comfortable range, with a 6 Hz theta
    // beat (3 below, 3 above). Octave shifts preserve the musical note, so
    // the symbolic Solfeggio pitch is intact but no longer piercing.
    const carrier = comfortableCarrier(t.hz);
    const l = clampHz(carrier - 3);
    const r = clampHz(carrier + 3);
    setLeftHz(l);
    setRightHz(r);
    setActivePresetId(t.id);
    setActiveBand('tuning');
    if (stateRef.current.isTonePlaying) loadAndPlay(l, r);
  }

  function applyChakra(c: Chakra) {
    clearRoutineSchedule();
    const carrier = comfortableCarrier(c.hz);
    const l = clampHz(carrier - 3);
    const r = clampHz(carrier + 3);
    setLeftHz(l);
    setRightHz(r);
    setActivePresetId(c.id);
    setActiveBand(c.band);
    if (stateRef.current.isTonePlaying) loadAndPlay(l, r);
  }

  // Begin on the Chakras tab plays the center that is highlighted there, even
  // before a row has been tapped.
  function beginChakra(c: Chakra) {
    applyChakra(c);
    const carrier = comfortableCarrier(c.hz);
    withVolumeCheck(() => loadAndPlay(clampHz(carrier - 3), clampHz(carrier + 3)));
  }

  function applyDosha(d: Dosha) {
    clearRoutineSchedule();
    const carrier = comfortableCarrier(d.balanceHz);
    const l = clampHz(carrier - 3);
    const r = clampHz(carrier + 3);
    setLeftHz(l);
    setRightHz(r);
    setActivePresetId(`dosha-${d.id}`);
    setActiveBand(d.band);
    if (stateRef.current.isTonePlaying) loadAndPlay(l, r);
  }

  // Computed display name for the band. Prefers chakra/dosha/tuning names
  // over the raw brainwave band when the user has tapped a specific preset.
  const displayBandName = useMemo(() => {
    const chakra = CHAKRAS.find(c => c.band === activeBand);
    if (chakra) return chakra.name;
    if (activePresetId && activePresetId.startsWith('dosha-')) {
      const d = DOSHAS.find(dd => `dosha-${dd.id}` === activePresetId);
      if (d) return d.name;
    }
    if (activeTuning) return activeTuning.name;
    return band.name;
  }, [activeBand, activePresetId, activeTuning, band.name]);

  // Drops lock screen ownership from a player that is about to be released,
  // so the system's now-playing card does not outlive the audio.
  const [soundscapePlayerEpoch, setSoundscapePlayerEpoch] = useState(0);
  function releaseLockScreen(player: AudioPlayer | null) {
    if (!player || lockScreenPlayerRef.current !== player) return;
    try { lockScreenSubRef.current?.remove(); } catch {}
    lockScreenSubRef.current = null;
    cancelExternalPauseRef.current?.();
    cancelExternalPauseRef.current = null;
    try { player.clearLockScreenControls(); } catch {}
    lockScreenPlayerRef.current = null;
  }

  // A pause the app did not ask for (lock screen, headset button, another
  // app taking audio focus) means the listener wants silence, so both lanes
  // stop. The lock screen card only controls one player; stopping just that
  // one left the other lane sounding with no card to pause it.
  function mirrorExternalPause() {
    if (stateRef.current.isTonePlaying) stopTones();
    // Android marks players it paused for a call or an alarm and restarts
    // them when focus comes back. A soundscape player that is only paused
    // would start up again behind a stopped UI, so let it go entirely; the
    // next play builds a fresh one.
    const soundscapePlayer = soundscapePlayerRef.current;
    soundscapePlayerRef.current = null;
    soundscapeSourceKeyRef.current = null;
    stopSoundscape();
    if (soundscapePlayer) {
      releaseLockScreen(soundscapePlayer);
      retireSoundscapePlayer(soundscapePlayer, 0);
    }
    // The imported audio layer is a third lane with no card of its own.
    if (stateRef.current.isBgPlaying) {
      try { bgPlayerRef.current?.pause(); } catch {}
      setIsBgPlaying(false);
    }
  }

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const lane: 'tone' | 'soundscape' | null = isTonePlaying
      ? 'tone'
      : isSoundscapePlaying ? 'soundscape' : null;
    const primary = lane === 'tone'
      ? tonePlayerRef.current
      : lane === 'soundscape' ? soundscapePlayerRef.current : null;
    const previous = lockScreenPlayerRef.current;

    if (!primary) {
      releaseLockScreen(previous);
      return;
    }

    const title = activeRoutine
      ? activeRoutine.path.name
      : lane === 'tone'
        ? `${displayBandName} · ${beat} Hz`
        : activeSoundscape?.name ?? 'Soundscape';
    const artist = lane === 'tone' && isSoundscapePlaying && activeSoundscape
      ? `Simply Ambient · ${activeSoundscape.name}`
      : 'Simply Ambient';
    const metadata = { title, artist, albumTitle: 'Simply Ambient' };

    if (previous === primary) {
      try { primary.updateLockScreenMetadata(metadata); } catch {}
      return;
    }
    releaseLockScreen(previous);
    try {
      primary.setActiveForLockScreen(true, metadata, { showSeekForward: false, showSeekBackward: false });
    } catch {
      return;
    }
    lockScreenPlayerRef.current = primary;
    try {
      lockScreenSubRef.current = primary.addListener('playbackStatusUpdate', status => {
        if (lockScreenPlayerRef.current !== primary) return;
        if (status.playing) {
          cancelExternalPauseRef.current?.();
          cancelExternalPauseRef.current = null;
          return;
        }
        // A pause the app did not ask for: lock screen, headphone button, or
        // another app taking audio focus. Source swaps also pause briefly, so
        // wait and confirm the player is still stopped before mirroring it.
        if (cancelExternalPauseRef.current) return;
        cancelExternalPauseRef.current = audioClock.after(1200, () => {
          cancelExternalPauseRef.current = null;
          if (lockScreenPlayerRef.current !== primary) return;
          let stillPaused = true;
          try { stillPaused = !primary.playing; } catch {}
          if (!stillPaused) return;
          mirrorExternalPause();
        });
      });
    } catch {}
    // A player adopted while it is already paused from outside sends no
    // further status update, so the listener above would never hear about
    // it and the lane would read as playing while silent. Check once after
    // the same settle time. Loading and buffering also report "not playing",
    // so only a loaded, idle player counts.
    if (!cancelExternalPauseRef.current) {
      cancelExternalPauseRef.current = audioClock.after(1200, () => {
        cancelExternalPauseRef.current = null;
        if (lockScreenPlayerRef.current !== primary) return;
        let silent = false;
        try { silent = primary.isLoaded && !primary.isBuffering && !primary.playing; } catch {}
        if (silent) mirrorExternalPause();
      });
    }
  }, [isTonePlaying, isSoundscapePlaying, activeRoutine, displayBandName, beat, activeSoundscape, soundscapePlayerEpoch]);

  function deleteUser(p: UserPreset) {
    confirmAction('Delete preset?', `"${p.name}" will be removed.`, 'Delete', () => {
      setUserPresets(curr => curr.filter(x => x.id !== p.id));
      if (activePresetId === p.id) {
        // The tone may still be playing, so keep its band color instead of
        // dropping the backdrop to gray until the next control touch.
        setActivePresetId(null);
        const beatHz = Math.abs(leftHz - rightHz);
        setActiveBand(beatHz === 0 ? 'tuning' : bandFor(beatHz).key);
      }
    });
  }

  function openSaveModal() {
    setSaveName(activeSoundscape ? `${beat} Hz · ${activeSoundscape.name}` : `${beat} Hz mix`);
    setSaveIncludesSoundscape(true);
    setShowSaveModal(true);
  }

  function confirmSave() {
    // A cleared name field falls back to the suggested name, so Save always
    // saves instead of closing without a word.
    const name = saveName.trim()
      || (activeSoundscape ? `${beat} Hz · ${activeSoundscape.name}` : `${beat} Hz mix`);
    const preset: UserPreset = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name, leftHz, rightHz, createdAt: Date.now(),
    };
    if (activeSoundscape && saveIncludesSoundscape) {
      preset.soundscapeId = activeSoundscape.id;
      preset.soundscapeVolume = soundscapeVolume;
      preset.toneVolume = toneVolume;
      if (isFanSoundscape(activeSoundscape.id)) preset.fanSpeed = fanSpeed;
    }
    setUserPresets(curr => [preset, ...curr]);
    setActivePresetId(preset.id);
    setShowSaveModal(false);
    notify('Mix saved', `"${name}" now leads your Quick Starts.`);
  }

  // --- Background music ----------------------------------------------------

  async function pickBgFile() {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled || !res.assets?.length) return;
      const file = res.assets[0];
      try { bgPlayerRef.current?.release(); } catch {}
      try { bgPlayerRef.current?.remove?.(); } catch {}
      bgPlayerRef.current = null;
      setIsBgPlaying(false);
      setBgUri(file.uri);
      setBgFileName(file.name);
    } catch (e) {
      notify('Could not pick file', String(e));
    }
  }

  function toggleBg() {
    if (!bgUri) return;
    if (isBgPlaying) {
      try { bgPlayerRef.current?.pause(); } catch {}
      setIsBgPlaying(false);
      return;
    }
    withVolumeCheck(playBg);
  }

  function playBg() {
    if (!bgUri) return;
    if (!bgPlayerRef.current) {
      const p = createSessionPlayer({ uri: bgUri });
      p.loop = true;
      p.volume = bgVolume;
      bgPlayerRef.current = p;
    } else {
      bgPlayerRef.current.volume = bgVolume;
    }
    bgPlayerRef.current.play();
    setIsBgPlaying(true);
  }

  function changeBgVolume(v: number) {
    bgVolumeState.set(v);
    if (bgPlayerRef.current) bgPlayerRef.current.volume = v;
  }

  function clearBg() {
    try { bgPlayerRef.current?.release(); } catch {}
    try { bgPlayerRef.current?.remove?.(); } catch {}
    bgPlayerRef.current = null;
    setIsBgPlaying(false);
    setBgFileName(null);
    setBgUri(null);
  }

  async function ensureSoundscapeSource(id: SoundscapeKey, speed: FanSpeed): Promise<AudioSource> {
    const bundled = BUNDLED_SOUNDSCAPES[id];
    if (bundled) return bundled;

    const key = soundscapeSourceKey(id, speed);
    const cached = soundscapeCacheRef.current[key];
    if (cached) return { uri: cached };

    // One render per soundscape: rapid taps while a render is in flight all
    // await the same promise instead of stacking further multi-second builds.
    const inflight = soundscapeBuildsRef.current[key];
    if (inflight) return { uri: await inflight };

    const build = (async () => {
      const uri = `${SOUNDSCAPE_FILE_PREFIX}${key}.wav`;
      // The versioned file survives restarts, so a fresh session replays it
      // straight from disk instead of paying for the render again.
      const info = await FileSystem.getInfoAsync(uri).catch(() => null);
      if (!info?.exists) {
        const base64 = await buildSoundscapeWav(id, speed);
        await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
      }
      soundscapeCacheRef.current[key] = uri;
      return uri;
    })();
    soundscapeBuildsRef.current[key] = build;
    try {
      return { uri: await build };
    } finally {
      delete soundscapeBuildsRef.current[key];
    }
  }

  async function playSoundscape(id: SoundscapeKey, speed: FanSpeed = fanSpeedRef.current) {
    const myGeneration = ++soundscapePlayGenRef.current;
    try {
      if (Platform.OS === 'web') {
        if (!webSoundscapeRef.current) webSoundscapeRef.current = new WebSoundscapeEngine();
        await webSoundscapeRef.current.play(id, soundscapeVolumeRef.current, speed);
        if (myGeneration !== soundscapePlayGenRef.current) return;
        setActiveSoundscapeId(id);
        setIsSoundscapePlaying(true);
        return;
      }
      const sourceKey = soundscapeSourceKey(id, speed);
      const sourcePromise = ensureSoundscapeSource(id, speed);
      pendingSoundscapeSourcesRef.current.add(sourcePromise);
      let source: AudioSource;
      try {
        source = await sourcePromise;
      } finally {
        pendingSoundscapeSourcesRef.current.delete(sourcePromise);
      }
      if (myGeneration !== soundscapePlayGenRef.current) return;
      const target = effectiveSoundscapeVolume(id, soundscapeVolumeRef.current);
      const current = soundscapePlayerRef.current;
      if (!current || soundscapeSourceKeyRef.current !== sourceKey) {
        const p = createSessionPlayer(source);
        p.loop = true;
        soundscapePlayerRef.current = p;
        soundscapeSourceKeyRef.current = sourceKey;
        // A fan speed change swaps the player without changing the scene, so
        // nothing else would tell the lock screen effect to adopt this one.
        setSoundscapePlayerEpoch(epoch => epoch + 1);
        if (current && stateRef.current.isSoundscapePlaying) {
          // Cross over: the old scene keeps sounding while the new one rises.
          releaseLockScreen(current);
          retireSoundscapePlayer(current, SOUNDSCAPE_CROSSFADE_MS);
          p.volume = 0;
          p.play();
          // Land on the volume as it stands when the fade ends, so a slider
          // move made during the crossfade is not undone by it.
          fadeNativePlayer(p, target, SOUNDSCAPE_CROSSFADE_MS).then(() => {
            if (soundscapePlayerRef.current !== p) return;
            try { p.volume = effectiveSoundscapeVolume(id, soundscapeVolumeRef.current); } catch {}
          }).catch(() => {});
        } else {
          if (current) {
            releaseLockScreen(current);
            retireSoundscapePlayer(current, 0);
          }
          p.volume = target;
          p.play();
        }
      } else {
        current.volume = target;
        current.play();
      }
      setActiveSoundscapeId(id);
      setIsSoundscapePlaying(true);
    } catch (e) {
      console.warn('soundscape failed', e);
    }
  }

  // Players fading out after a scene change. Stopping the lane silences them
  // too, and each one releases itself once its fade lands.
  const outgoingSoundscapePlayersRef = useRef(new Set<AudioPlayer>());
  function retireSoundscapePlayer(player: AudioPlayer, fadeMs: number) {
    const release = () => {
      outgoingSoundscapePlayersRef.current.delete(player);
      try { player.pause(); } catch {}
      try { player.release(); } catch {}
      try { player.remove?.(); } catch {}
    };
    if (fadeMs <= 0) { release(); return; }
    outgoingSoundscapePlayersRef.current.add(player);
    fadeNativePlayer(player, 0, fadeMs).then(release, release);
  }

  function stopSoundscape() {
    soundscapePlayGenRef.current += 1;
    outgoingSoundscapePlayersRef.current.forEach(player => {
      try { player.pause(); } catch {}
    });
    if (Platform.OS === 'web') {
      try { webSoundscapeRef.current?.stop(); } catch {}
      setIsSoundscapePlaying(false);
      return;
    }
    try { soundscapePlayerRef.current?.pause(); } catch {}
    setIsSoundscapePlaying(false);
  }

  function toggleSoundscape(id: SoundscapeKey) {
    if (activeSoundscapeId === id && isSoundscapePlaying) {
      stopSoundscape();
      return;
    }
    withVolumeCheck(() => playSoundscape(id));
  }

  const soundscapeVolumeState = useThrottledSetter(setSoundscapeVolume, SLIDER_STATE_INTERVAL_MS);
  const toneVolumeState = useThrottledSetter(setToneVolume, SLIDER_STATE_INTERVAL_MS);
  const bgVolumeState = useThrottledSetter(setBgVolume, SLIDER_STATE_INTERVAL_MS);
  const hzPairState = useThrottledSetter(
    useCallback((pair: { l: number; r: number }) => { setLeftHz(pair.l); setRightHz(pair.r); }, []),
    SLIDER_STATE_INTERVAL_MS,
  );
  // The pair the sliders last produced, ahead of the throttled state.
  const liveHzRef = useRef({ l: leftHz, r: rightHz });
  useEffect(() => { liveHzRef.current = { l: leftHz, r: rightHz }; }, [leftHz, rightHz]);

  function changeSoundscapeVolume(v: number) {
    soundscapeVolumeRef.current = v;
    soundscapeVolumeState.set(v);
    if (Platform.OS === 'web') webSoundscapeRef.current?.setVolume(v);
    if (soundscapePlayerRef.current && activeSoundscapeId) {
      soundscapePlayerRef.current.volume = effectiveSoundscapeVolume(activeSoundscapeId, v);
    }
  }

  function changeFanSpeed(speed: FanSpeed) {
    if (!isFanSpeed(speed) || speed === fanSpeedRef.current) return;
    fanSpeedRef.current = speed;
    setFanSpeed(speed);
    AsyncStorage.setItem(STORAGE_KEY_FAN_SPEED, speed).catch(() => {});
    // A fan that is already turning picks up the new speed in place.
    if (activeSoundscapeId && isFanSoundscape(activeSoundscapeId) && isSoundscapePlaying) {
      playSoundscape(activeSoundscapeId, speed);
    }
  }

  function changeToneVolume(v: number) {
    const next = clamp01(v);
    toneVolumeRef.current = next;
    toneVolumeState.set(next);
    if (Platform.OS === 'web') webToneRef.current?.setVolume(next);
    if (tonePlayerRef.current) tonePlayerRef.current.volume = next;
  }

  function stopEverything() {
    setSleepTimer(0);
    stopTones();
    stopSoundscape();
    if (isBgPlaying) {
      try { bgPlayerRef.current?.pause(); } catch {}
      setIsBgPlaying(false);
    }
  }

  async function deleteWipeAudioCaches() {
    if (Platform.OS === 'web') {
      if (bgUri?.startsWith('blob:') && typeof globalThis.URL?.revokeObjectURL === 'function') {
        globalThis.URL.revokeObjectURL(bgUri);
      }
      return;
    }

    // A procedural soundscape may still be finishing its cache write when the
    // user confirms the wipe. Let that write settle before deleting known
    // cache paths so it cannot recreate a file after successful verification.
    await Promise.allSettled([
      ...pendingToneWritesRef.current,
      ...pendingSoundscapeSourcesRef.current,
    ]);

    const documentPickerCache = appOwnedDocumentPickerCacheUri(FileSystem.cacheDirectory);
    const generatedSoundscapes = SOUNDSCAPES
      .filter(item => !BUNDLED_SOUNDSCAPES[item.id])
      .flatMap(item => isFanSoundscape(item.id)
        ? FAN_SPEEDS.map(speed => `${SOUNDSCAPE_FILE_PREFIX}${soundscapeSourceKey(item.id, speed)}.wav`)
        : [`${SOUNDSCAPE_FILE_PREFIX}${item.id}.wav`]);
    const paths = [documentPickerCache, TONE_FILE_PATH, ...generatedSoundscapes]
      .filter((path): path is string => Boolean(path));

    const results = await Promise.allSettled(
      paths.map(path => FileSystem.deleteAsync(path, { idempotent: true })),
    );
    // Never retain paths that this wipe attempted to delete, even when one
    // unrelated cache deletion failed and the overall wipe must reject.
    soundscapeCacheRef.current = {};
    soundscapeBuildsRef.current = {};
    soundscapeSourceKeyRef.current = null;
    if (results.some(result => result.status === 'rejected')) {
      throw new Error('An app audio cache could not be deleted.');
    }
  }

  function stopAndReleaseAudioForWipe() {
    setSleepTimer(0);
    stopTones();
    stopSoundscape();

    try { webToneRef.current?.stop(); } catch {}
    try { webSoundscapeRef.current?.stop(); } catch {}
    webToneRef.current = null;
    webSoundscapeRef.current = null;

    const bgPlayer = bgPlayerRef.current;
    bgPlayerRef.current = null;
    if (bgPlayer) {
      try { bgPlayer.pause(); } catch {}
      try { bgPlayer.release(); } catch {
        try { bgPlayer.remove?.(); } catch {}
      }
    }

    const soundscapePlayer = soundscapePlayerRef.current;
    soundscapePlayerRef.current = null;
    if (soundscapePlayer) {
      try { soundscapePlayer.pause(); } catch {}
      try { soundscapePlayer.release(); } catch {
        try { soundscapePlayer.remove?.(); } catch {}
      }
    }

    setIsBgPlaying(false);
    setIsSoundscapePlaying(false);
  }

  async function wipeAllAppData() {
    // Stop every timer/player before deleting cache files they may still hold.
    stopAndReleaseAudioForWipe();
    invalidateNotificationScheduling();

    const failures: unknown[] = [];
    const attempt = async (operation: () => Promise<void>) => {
      try {
        await operation();
      } catch (error) {
        failures.push(error);
      }
    };

    // Keep all cleanup attempts independent so one unavailable subsystem does
    // not prevent deletion from the others. Any failure still rejects the
    // overall action and Safety will not claim that the wipe succeeded.
    await attempt(removeGeminiApiKey);
    await attempt(() => removeAndVerifyAppStorage(AsyncStorage));
    await attempt(deleteWipeAudioCaches);
    if (Platform.OS !== 'web' && !IS_EXPO_GO) {
      await attempt(async () => {
        await Promise.allSettled([...pendingNotificationOperations]);
        await Notifications.cancelAllScheduledNotificationsAsync();
      });
    }

    // Reset App-owned state directly. Calling the normal preference handlers
    // here would immediately write their defaults back into AsyncStorage. Do
    // this even after a partial subsystem failure so stale in-memory App state
    // cannot resurrect data that another cleanup step did remove. Safety still
    // receives a rejection and never reports a complete wipe in that case.
    pinnedMorePagesTouched.current = true;
    // Match the post-wipe relaunch, where an empty store resolves to the
    // default pins.
    pinnedMorePagesRef.current = [...DEFAULT_PINNED_MORE_PAGES];
    setPinnedMorePages([...DEFAULT_PINNED_MORE_PAGES]);
    setNewlyPinnedMorePage(null);
    setMorePageRequest(null);
    setSingleColor(null);
    setNotifPref('off');
    setAffirmation(null);
    setAffLoading(false);
    setMySignId(null);

    // setUserPresets receives a fresh empty array even when it was already
    // empty, so always suppress the resulting persistence effect.
    skipNextPresetPersistRef.current = true;
    setUserPresets([]);
    setLeftHz(DEFAULT_LEFT);
    setRightHz(DEFAULT_RIGHT);
    setActivePresetId(null);
    setActiveBand('none');
    toneVolumeRef.current = 1;
    setToneVolume(1);
    setShowSaveModal(false);
    setSaveName('');

    setBgUri(null);
    setBgFileName(null);
    setBgVolume(0.5);
    setActiveSoundscapeId(null);
    soundscapeVolumeRef.current = 0.42;
    setSoundscapeVolume(0.42);
    fanSpeedRef.current = DEFAULT_FAN_SPEED;
    setFanSpeed(DEFAULT_FAN_SPEED);
    setAudioSafetyAck(false);
    setShowAudioSafetyModal(false);
    pendingPlayRef.current = null;
    setOnboardingIsReplay(false);
    // The other tabs stay mounted while hidden and hold their own copies of
    // wiped values (mala count, breath cue and vibration choices, tarot deck).
    // Unmount them so the next visit starts from the empty store instead of
    // writing the old values back. More stays up to report the result.
    setVisitedTabs(current => ({ ...current, breath: false, chakras: false, horoscopes: false }));

    if (failures.length > 0) {
      throw new Error('Simply Ambient could not verify a complete data wipe.');
    }
  }

  // --- Render --------------------------------------------------------------

  // Web always gets the centered phone-width column. Tablets get the same
  // treatment once the window is wide enough that single-column cards would
  // stretch uncomfortably; the gradient stays full-bleed behind the column.
  const { width: windowW } = useWindowDimensions();
  const columnClamp = Platform.OS === 'web' || windowW >= 700 ? styles.contentColumn : null;

  const h = useStableHandlers({
    setSleepTimer, commitLeft, commitRight, onLeftSlide, onRightSlide,
    slideBeatCarrier, commitBeatCarrier, applyBuiltIn, applyUser, applyTuning, deleteUser,
    openSaveModal, togglePlay, changeToneVolume, pickBgFile, toggleBg, changeBgVolume, clearBg,
    applyChakra, beginChakra, applyDosha, selectMyZodiac,
    changeNotifPref, refreshAffirmation,
    toggleSoundscape: (id: string) => toggleSoundscape(id as SoundscapeKey),
    changeSoundscapeVolume, changeFanSpeed, requestStartRoutine, requestStopRoutine,
    togglePinnedMorePage, clearPinnedMorePages,
    clearMorePageRequest: () => setMorePageRequest(null),
    setSingleColorPref, replayOnboarding, wipeAllAppData,
    setBreathRequestHandled: () => setBreathRequest(null),
    miniSoundscapePress: () => {
      if (activeSoundscapeId) {
        toggleSoundscape(activeSoundscapeId);
      } else {
        switchTab('more', () => setMorePageRequest('soundscapes'));
      }
    },
    miniSoundscapeLongPress: () => { switchTab('more', () => setMorePageRequest('soundscapes')); },
    miniTogglePlay: () => { if (activeRoutine) requestStopRoutine(); else togglePlay(); },
    miniOpen: () => {
      if (activeRoutine) {
        switchTab('more', () => setMorePageRequest('routines'));
      } else {
        switchTab('frequencies');
      }
    },
    stopEverything,
  });

  return (
    <View style={styles.root}>
      <WaveBackground
        band={activeBand}
        playing={isTonePlaying || isSoundscapePlaying || isBgPlaying}
        overrideColor={singleColor}
      />
      <StatusBar style="light" />
      <SafeAreaView style={[styles.safe, columnClamp]} edges={['top']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <Animated.View
            // Composite the fading tab as one offscreen group. Blending each
            // translucent card layer separately makes them shimmer during the
            // fade; this engages only while opacity is below 1, so it costs
            // nothing at rest.
            needsOffscreenAlphaCompositing
            style={{ flex: 1, opacity: tabFade }}
          >
            <TabPane active={tab === 'frequencies'}>
              <MemoFrequenciesView
                leftHz={leftHz} rightHz={rightHz}
                beat={beat}
                band={band}
                activeBand={activeBand}
                activeTuning={activeTuning}
                activeChakra={activeChakra}
                tuningNote={tuningNote}
                activePresetId={activePresetId}
                sleepMinutes={sleepMinutes}
                onSetSleepTimer={h.setSleepTimer}
                isTonePlaying={isTonePlaying && tab === 'frequencies'}
                isToneLoading={isToneLoading}
                toneVolume={toneVolume}
                userPresets={userPresets}
                bgFileName={bgFileName}
                isBgPlaying={isBgPlaying}
                bgVolume={bgVolume}
                beatColor={beatColor}
                onCommitLeft={h.commitLeft}
                onCommitRight={h.commitRight}
                onSlideLeft={h.onLeftSlide}
                onSlideRight={h.onRightSlide}
                onSlideBeatCarrier={h.slideBeatCarrier}
                onCommitBeatCarrier={h.commitBeatCarrier}
                onApplyBuiltIn={h.applyBuiltIn}
                onApplyUser={h.applyUser}
                onApplyTuning={h.applyTuning}
                onDeleteUser={h.deleteUser}
                onSave={h.openSaveModal}
                onTogglePlay={h.togglePlay}
                onChangeToneVolume={h.changeToneVolume}
                onPickBg={h.pickBgFile}
                onToggleBg={h.toggleBg}
                onChangeBgVolume={h.changeBgVolume}
                onClearBg={h.clearBg}
              />
            </TabPane>
            {visitedTabs.breath ? (
              <TabPane active={tab === 'breath'}>
                <MemoBreathworkView
                  toneIsPlaying={isTonePlaying && tab === 'breath'}
                  beatHz={beat}
                  bandName={displayBandName}
                  bandColor={beatColor}
                  requestedTechniqueId={breathRequest}
                  onRequestedTechniqueHandled={h.setBreathRequestHandled}
                  active={tab === 'breath'}
                />
              </TabPane>
            ) : null}
            {visitedTabs.chakras ? (
              <TabPane active={tab === 'chakras'}>
                <MemoChakrasView
                  chakras={CHAKRAS}
                  doshas={DOSHAS}
                  activePresetId={activePresetId}
                  onApplyChakra={h.applyChakra}
                  onBeginChakra={h.beginChakra}
                  octaveNote={tuningNote}
                  onApplyDosha={h.applyDosha}
                  toneIsPlaying={isTonePlaying && tab === 'chakras'}
                  toneIsLoading={isToneLoading}
                  onTogglePlay={h.togglePlay}
                  beatHz={beat}
                  bandName={displayBandName}
                  bandColor={beatColor}
                />
              </TabPane>
            ) : null}
            {visitedTabs.horoscopes ? (
              <TabPane active={tab === 'horoscopes'}>
                <MemoHoroscopesView
                  zodiac={ZODIAC}
                  mySign={mySign}
                  lunar={lunar}
                  onSelectMyZodiac={h.selectMyZodiac}
                  toneIsPlaying={isTonePlaying && tab === 'horoscopes'}
                  beatHz={beat}
                />
              </TabPane>
            ) : null}
            {visitedTabs.more ? (
              <TabPane active={tab === 'more'}>
                <MemoMoreView
                  isActive={tab === 'more'}
                  notifPref={notifPref}
                  onChangeNotifPref={h.changeNotifPref}
                  affirmation={affirmation}
                  affirmationLoading={affLoading}
                  onRefreshAffirmation={h.refreshAffirmation}
                  isExpoGo={IS_EXPO_GO}
                  soundscapes={SOUNDSCAPES}
                  activeSoundscapeId={activeSoundscapeId}
                  isSoundscapePlaying={isSoundscapePlaying && tab === 'more'}
                  soundscapeVolume={soundscapeVolume}
                  onToggleSoundscape={h.toggleSoundscape}
                  onChangeSoundscapeVolume={h.changeSoundscapeVolume}
                  fanSpeed={fanSpeed}
                  onChangeFanSpeed={h.changeFanSpeed}
                  activeRoutineId={activeRoutine?.path.id ?? null}
                  onStartRoutine={h.requestStartRoutine}
                  onStopRoutine={h.requestStopRoutine}
                  pinnedMorePages={pinnedMorePages}
                  onTogglePinnedMorePage={h.togglePinnedMorePage}
                  onClearPinnedMorePages={h.clearPinnedMorePages}
                  requestedPage={morePageRequest}
                  onRequestedPageHandled={h.clearMorePageRequest}
                  onPageChange={setMoreActivePage}
                  singleColor={singleColor}
                  ambientAccent={beatColor}
                  onChangeSingleColor={h.setSingleColorPref}
                  onReplayOnboarding={h.replayOnboarding}
                  onWipeAllData={h.wipeAllAppData}
                />
              </TabPane>
            ) : null}
          </Animated.View>
        </KeyboardAvoidingView>

        <View
          pointerEvents="box-none"
          style={[
            styles.miniPlayerOverlay,
            activeRoutine && styles.miniPlayerOverlayRoutine,
            { bottom: tabBarHeight },
          ]}
        >
          <MemoMiniPlayer
            visible={activeRoutine != null || isTonePlaying || isToneLoading || isSoundscapePlaying || isBgPlaying || sleepEndsAt != null}
            title={displayBandName}
            beat={beat}
            accent={beatColor}
            isTonePlaying={isTonePlaying}
            isToneLoading={isToneLoading}
            sleepEndsAt={sleepEndsAt}
            soundscapeName={activeSoundscape?.name ?? null}
            soundscapePlaying={isSoundscapePlaying}
            routineName={activeRoutine?.path.name ?? null}
            routineFrequency={activeRoutineFrequency}
            routineSteps={activeRoutineSteps}
            routineStepIndex={activeRoutine?.stepIndex ?? null}
            routineStepEndsAt={activeRoutine?.stepEndsAt ?? null}
            hasSoundscape={activeSoundscapeId != null}
            onSoundscapePress={h.miniSoundscapePress}
            onSoundscapeLongPress={h.miniSoundscapeLongPress}
            hasBg={bgUri != null}
            bgPlaying={isBgPlaying}
            onBgPress={h.toggleBg}
            onTogglePlay={h.miniTogglePlay}
            onOpen={h.miniOpen}
            onStopAll={h.stopEverything}
          />
        </View>
        <View
          collapsable={false}
          onLayout={event => {
            const nextHeight = event.nativeEvent.layout.height;
            if (nextHeight > 0) {
              setTabBarHeight(current => Math.abs(current - nextHeight) > 0.5 ? nextHeight : current);
            }
          }}
        >
          <TabBar
            tab={tab}
            onChange={nextTab => {
              if (nextTab === 'more') openMoreHub();
              else switchTab(nextTab);
            }}
            accent={beatColor}
            pinnedMorePages={pinnedMorePages}
            moreActivePage={moreActivePage}
            newlyPinnedMorePage={newlyPinnedMorePage}
            onOpenMorePage={openMorePageFromNav}
          />
        </View>
      </SafeAreaView>

      {onboardingChecked && showOnboarding ? (
        <View style={[StyleSheet.absoluteFill, styles.onboardingLayer]}>
          <View style={[{ flex: 1, width: '100%' }, columnClamp]}>
            <OnboardingView onDone={dismissOnboarding} isReplay={onboardingIsReplay} />
          </View>
        </View>
      ) : null}

      <DialogHost />

      <Modal visible={showSaveModal} transparent animationType="fade" onRequestClose={() => setShowSaveModal(false)}>
        <TouchableWithoutFeedback onPress={() => { Keyboard.dismiss(); setShowSaveModal(false); }}>
          <View style={styles.modalBackdrop}>
            <TouchableWithoutFeedback>
              <View style={styles.modalCard}>
                <Text style={styles.modalTitle}>{activeSoundscape && saveIncludesSoundscape ? 'Save mix' : 'Save preset'}</Text>
                <Text style={styles.modalSub}>L {leftHz} Hz · R {rightHz} Hz · beat {beat} Hz</Text>
                {activeSoundscape ? (
                  <TouchableOpacity
                    onPress={() => setSaveIncludesSoundscape(v => !v)}
                    style={styles.modalToggleRow}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: saveIncludesSoundscape }}
                    accessibilityLabel={`Include ${activeSoundscape.name} in this mix`}
                  >
                    <View style={[styles.modalCheck, saveIncludesSoundscape && { backgroundColor: activeSoundscape.color, borderColor: activeSoundscape.color }]}>
                      {saveIncludesSoundscape ? <Text style={styles.modalCheckMark}>✓</Text> : null}
                    </View>
                    <Text style={styles.modalToggleText}>
                      Include {activeSoundscape.name}
                      {isFanSoundscape(activeSoundscape.id) ? ` (${fanSpeed})` : ''} at {Math.round(soundscapeVolume * 100)}%
                    </Text>
                  </TouchableOpacity>
                ) : null}
                <TextInput
                  style={styles.modalInput}
                  value={saveName}
                  onChangeText={setSaveName}
                  placeholder="Preset name"
                  placeholderTextColor="#ffffff55"
                  autoFocus
                  selectTextOnFocus
                  returnKeyType="done"
                  onSubmitEditing={confirmSave}
                />
                <View style={styles.modalRow}>
                  <TouchableOpacity onPress={() => setShowSaveModal(false)} style={[styles.modalBtn, styles.modalBtnGhost]}>
                    <Text style={styles.modalBtnGhostText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={confirmSave} style={[styles.modalBtn, styles.modalBtnPrimary]}>
                    <Text style={styles.modalBtnPrimaryText}>Save</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* One-time-per-session audio safety reminder shown before the very
          first Play tap. State resets on cold start so the user sees this
          again next session. */}
      <Modal
        visible={showAudioSafetyModal}
        transparent
        animationType="fade"
        onRequestClose={dismissAudioSafety}
      >
        <View style={styles.audioSafetyBackdrop}>
          <View style={styles.audioSafetyCard}>
            <Text style={styles.audioSafetyTitle}>Volume check</Text>
            <Text style={styles.audioSafetyBody}>
              Set your device volume to a low, comfortable level before tapping
              Play. Tones and soundscapes should feel gentle, above all in
              headphones or earbuds. If anything feels piercing, sharp, or uncomfortable, stop
              immediately and lower the volume.
            </Text>
            <Text style={styles.audioSafetyBody}>
              Sustained loud headphone listening can damage hearing at any
              frequency. You control the volume; use it carefully.
            </Text>
            <View style={styles.audioSafetyActions}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={dismissAudioSafety}
                style={styles.audioSafetyCancelBtn}
                accessibilityRole="button"
                accessibilityLabel="Cancel"
              >
                <Text style={styles.audioSafetyCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={acknowledgeAudioSafetyAndPlay}
                style={[styles.audioSafetySetBtn, { backgroundColor: beatColor }]}
                accessibilityRole="button"
                accessibilityLabel="Acknowledge audio safety and start playback"
              >
                <Text style={styles.audioSafetySetText}>I UNDERSTAND, PLAY</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export default Sentry.wrap(function App() {
  const [fontsLoaded] = useFonts({
    CormorantGaramond_400Regular,
    CormorantGaramond_500Medium,
    CormorantGaramond_500Medium_Italic,
    Cinzel_700Bold,
  });

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const previousColorScheme = document.documentElement.style.colorScheme;
    document.documentElement.style.colorScheme = 'dark';
    return () => {
      document.documentElement.style.colorScheme = previousColorScheme;
    };
  }, []);

  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: '#0B0B1F' }} />;
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1 }}>
        <AppContent />
      </View>
    </SafeAreaProvider>
  );
});

// ===========================================================================
//   TabBar
// ===========================================================================

function formatRemaining(ms: number) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function routineStepFrequencyLabel(step: RoutinePathStep) {
  const bandName = step.bandTarget.charAt(0).toUpperCase() + step.bandTarget.slice(1);
  return `${bandName} · ${step.targetHz} Hz`;
}

const MemoMiniPlayer = React.memo(MiniPlayer);

function MiniPlayer({
  visible,
  title,
  beat,
  accent,
  isTonePlaying,
  isToneLoading,
  sleepEndsAt,
  soundscapeName,
  soundscapePlaying,
  routineName,
  routineFrequency,
  routineSteps,
  routineStepIndex,
  routineStepEndsAt,
  hasSoundscape,
  onSoundscapePress,
  onSoundscapeLongPress,
  hasBg,
  bgPlaying,
  onBgPress,
  onTogglePlay,
  onOpen,
  onStopAll,
}: {
  visible: boolean;
  title: string;
  beat: number;
  accent: string;
  isTonePlaying: boolean;
  isToneLoading: boolean;
  sleepEndsAt: number | null;
  soundscapeName: string | null;
  soundscapePlaying: boolean;
  routineName: string | null;
  routineFrequency: string | null;
  routineSteps: RoutinePathStep[];
  routineStepIndex: number | null;
  routineStepEndsAt: number | null;
  hasSoundscape: boolean;
  onSoundscapePress: () => void;
  onSoundscapeLongPress: () => void;
  hasBg: boolean;
  bgPlaying: boolean;
  onBgPress: () => void;
  onTogglePlay: () => void;
  onOpen: () => void;
  onStopAll: () => void;
}) {
  const [now, setNow] = useState(Date.now());
  const [rendered, setRendered] = useState(visible);
  const { width: playerWidth } = useWindowDimensions();
  const compactPlayer = playerWidth < 360;
  const barOffset = useRef(new Animated.Value(visible ? 0 : 96)).current;
  const ringPulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible || (!sleepEndsAt && !routineStepEndsAt)) return;
    // Refresh immediately: `now` may be minutes old if the bar has been
    // mounted a while, which would inflate the countdown until the first tick.
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [visible, sleepEndsAt, routineStepEndsAt]);

  useEffect(() => {
    barOffset.stopAnimation();

    if (visible && !rendered) {
      // Mount first so BlurView/backdrop-filter has a frame to capture the live
      // page underneath before any part of the player becomes visible.
      barOffset.setValue(96);
      setRendered(true);
      return;
    }
    if (!rendered) return;

    const run = () => {
      // Keep opacity off the glass hierarchy. CSS and native backdrop blur can
      // lose their live backdrop when an ancestor becomes an opacity layer.
      Animated.timing(barOffset, {
        toValue: visible ? 0 : 96,
        duration: visible ? 360 : 320,
        easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && !visible) setRendered(false);
      });
    };

    if (!visible) {
      run();
      return;
    }

    // Two display frames is long enough for both native BlurView and CSS
    // backdrop-filter to initialize, while keeping first-play response quick.
    const warmup = setTimeout(run, 34);
    return () => clearTimeout(warmup);
  }, [barOffset, rendered, visible]);

  useEffect(() => {
    if (!soundscapePlaying && !bgPlaying) {
      ringPulse.stopAnimation();
      ringPulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(ringPulse, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(ringPulse, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [ringPulse, soundscapePlaying, bgPlaying]);

  if (!rendered) return null;
  const timerText = sleepEndsAt ? formatRemaining(sleepEndsAt - now) : null;
  const routineRemainingText = routineStepEndsAt
    ? formatRemaining(routineStepEndsAt - now)
    : null;
  const ringScale = ringPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.22] });
  const ringGlowOpacity = ringPulse.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0.95] });
  const audioIsPlaying = isTonePlaying || soundscapePlaying || bgPlaying;
  const ambientLayers = [
    soundscapePlaying ? soundscapeName : null,
    bgPlaying ? 'Imported audio' : null,
  ].filter((name): name is string => Boolean(name));
  const toneTitle = `${title} · ${beat.toFixed(0)} Hz`;
  const sessionTitle = routineName ?? (
    isTonePlaying || isToneLoading
      ? ambientLayers.length ? `${title} + ${ambientLayers.join(' + ')}` : toneTitle
      : ambientLayers.length ? ambientLayers.join(' + ') : 'Session timer'
  );
  const sessionMeta = routineName && routineFrequency
    ? routineFrequency
    : isToneLoading
    ? 'Preparing your tone'
    : timerText && audioIsPlaying
      ? `${isTonePlaying ? `${beat.toFixed(0)} Hz tone` : 'Ambient layer'} · ends in ${timerText}`
      : timerText
        ? `Timer armed for ${timerText} · no audio playing`
        : isTonePlaying
          ? ambientLayers.length ? `${beat.toFixed(0)} Hz tone with ambience` : 'Pure binaural tone'
          : 'Ambient layer playing';
  const statusLabel = routineName && routineStepIndex != null
    ? `${compactPlayer ? 'PATH' : 'SESSION PATH'} · ${routineStepIndex + 1}/${routineSteps.length}`
    : isToneLoading ? 'PREPARING' : audioIsPlaying ? 'NOW PLAYING' : 'TIMER READY';
  const currentRoutineStep = routineStepIndex != null ? routineSteps[routineStepIndex] ?? null : null;
  const currentRoutinePosition = routineStepIndex != null ? routineStepIndex + 1 : null;
  const miniBodyAccessibilityLabel = routineName && currentRoutineStep && currentRoutinePosition != null
    ? `Open ${routineName}. Step ${currentRoutinePosition} of ${routineSteps.length}, ${routineStepFrequencyLabel(currentRoutineStep)}, ${routineRemainingText ?? 'starting'} remaining.`
    : 'Open current sound session';
  const showBgControl = hasBg && (!compactPlayer || (bgPlaying && !soundscapePlaying));
  const showSoundscapeControl = !compactPlayer || soundscapePlaying || !bgPlaying;

  return (
    <Animated.View
      {...(Platform.OS === 'web' ? ({ inert: !visible } as any) : {})}
      pointerEvents={visible ? 'auto' : 'none'}
      aria-hidden={!visible}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      style={[
        { transform: [{ translateY: barOffset }] },
        Platform.OS === 'web' ? ({ willChange: 'transform' } as any) : null,
      ]}
    >
      {/* Shade under the floating player. The page scrolls behind it, and
          without this a bright button passing through the thin gap above the
          tab bar showed as a white sliver along the player's bottom edge. */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(9,9,24,0)', 'rgba(9,9,24,0.78)', 'rgba(9,9,24,0.94)']}
        locations={[0, 0.6, 1]}
        style={styles.miniPlayerShade}
      />
      <View
        style={[
          styles.miniPlayer,
          routineName && styles.miniPlayerRoutine,
        ]}
      >
        <HeaderGlass accent={accent} variant="soft" />
        <View style={styles.miniPlayerMainRow}>
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={!visible}
            onPress={onTogglePlay}
            style={[styles.miniPlayBtn, { backgroundColor: isTonePlaying ? '#fff' : accent }]}
            accessibilityRole="button"
            accessibilityLabel={routineName
              ? `Stop ${routineName}`
              : isTonePlaying ? 'Pause tones' : 'Play tones'}
          >
            {isToneLoading ? (
              <ActivityIndicator color="#0B0B1F" size="small" />
            ) : (
              <Text style={styles.miniPlayText}>{routineName ? '■' : isTonePlaying ? 'Ⅱ' : '▶'}</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.miniBody}
            disabled={!visible}
            onPress={onOpen}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={miniBodyAccessibilityLabel}
          >
            <View style={styles.miniStatusRow}>
              <View
                style={[
                  styles.miniStatusDot,
                  { backgroundColor: accent, opacity: audioIsPlaying || isToneLoading ? 1 : 0.4 },
                ]}
              />
              <Text numberOfLines={1} style={[styles.miniStatus, { color: accent }]}>{statusLabel}</Text>
            </View>
            <Text style={styles.miniTitle} numberOfLines={1}>{sessionTitle}</Text>
            <Text style={styles.miniMeta} numberOfLines={1}>
              {sessionMeta}
            </Text>
          </TouchableOpacity>
        {showBgControl && (
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={!visible}
            onPress={onBgPress}
            style={[
              styles.miniSoundscapeBtn,
              bgPlaying && { backgroundColor: accent + '33', borderColor: accent },
            ]}
            accessibilityLabel={bgPlaying ? 'Pause imported audio' : 'Play imported audio'}
            accessibilityRole="button"
          >
            {bgPlaying && (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.miniSoundscapeRing,
                  {
                    borderColor: accent,
                    shadowColor: accent,
                    opacity: ringGlowOpacity,
                    transform: [{ scale: ringScale }],
                  },
                ]}
              />
            )}
            <MusicNotes size={18} weight="duotone" color={bgPlaying ? accent : '#ffffffcc'} />
          </TouchableOpacity>
        )}
        {showSoundscapeControl ? <TouchableOpacity
          activeOpacity={0.85}
          disabled={!visible}
          onPress={onSoundscapePress}
          onLongPress={onSoundscapeLongPress}
          delayLongPress={450}
          style={[
            styles.miniSoundscapeBtn,
            soundscapePlaying && { backgroundColor: accent + '33', borderColor: accent },
          ]}
          accessibilityLabel={hasSoundscape ? (soundscapePlaying ? 'Stop soundscape' : 'Play soundscape') : 'Choose a soundscape'}
          accessibilityHint="Long press to open Soundscapes"
          accessibilityRole="button"
        >
          {soundscapePlaying && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.miniSoundscapeRing,
                {
                  borderColor: accent,
                  shadowColor: accent,
                  opacity: ringGlowOpacity,
                  transform: [{ scale: ringScale }],
                },
              ]}
            />
          )}
          <Waveform size={18} weight="duotone" color={soundscapePlaying ? accent : '#ffffffcc'} />
        </TouchableOpacity> : null}
        <TouchableOpacity
          activeOpacity={0.85}
          disabled={!visible}
          onPress={onStopAll}
          style={styles.miniStopBtn}
          accessibilityLabel="Stop all audio"
          accessibilityRole="button"
        >
          <Text style={styles.miniStopText}>×</Text>
        </TouchableOpacity>
        </View>
        {routineName && routineSteps.length > 0 ? (
          <View style={styles.miniRoutineTrack}>
            {routineSteps.map((step, index) => {
              const current = index === routineStepIndex;
              const complete = routineStepIndex != null && index < routineStepIndex;
              return (
                <View
                  key={step.id}
                  accessible
                  style={[
                    styles.miniRoutineStep,
                    current
                      ? { borderColor: accent + '8A', backgroundColor: accent + '1C' }
                      : styles.miniRoutineStepInactive,
                  ]}
                  accessibilityLabel={current
                    ? `Current step ${index + 1}, ${routineStepFrequencyLabel(step)}, ${routineRemainingText ?? 'starting'} remaining`
                    : complete
                      ? `Step ${index + 1}, ${routineStepFrequencyLabel(step)}, complete`
                      : `Step ${index + 1}, ${routineStepFrequencyLabel(step)}, ${step.durationMinutes} minutes, upcoming`}
                >
                  <View style={styles.miniRoutineStepTopline}>
                    <Text style={[styles.miniRoutineStepNumber, current && { color: accent }]}>{String(index + 1).padStart(2, '0')}</Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.miniRoutineStepLabel, current && { color: accent }]}
                    >
                      {routineStepFrequencyLabel(step).toUpperCase()}
                    </Text>
                  </View>
                  <Text style={[styles.miniRoutineStepTime, current && { color: accent }]}>
                    {current
                      ? `${routineRemainingText ?? 'STARTING'} LEFT`
                      : complete ? 'COMPLETE' : `${step.durationMinutes} MIN`}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}

const MIN_DISTRIBUTED_TAB_WIDTH = 58;
const SCROLL_TAB_WIDTH = 72;
const TAB_BAR_HORIZONTAL_PADDING = 8;

function TabBar({
  tab,
  onChange,
  accent,
  pinnedMorePages,
  moreActivePage,
  newlyPinnedMorePage,
  onOpenMorePage,
}: {
  tab: Tab;
  onChange: (t: Tab) => void;
  accent: string;
  pinnedMorePages: PinnableMorePageId[];
  moreActivePage: MorePageId | null;
  newlyPinnedMorePage: PinnableMorePageId | null;
  onOpenMorePage: (page: PinnableMorePageId) => void;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const [viewportWidth, setViewportWidth] = useState(Math.min(windowWidth, 480));
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const scrollXRef = useRef(0);
  const contentWidthRef = useRef(0);
  const viewportWidthRef = useRef(viewportWidth);

  const totalItems = 5 + pinnedMorePages.length;
  const distributedItemWidth = Math.max(
    0,
    (viewportWidth - TAB_BAR_HORIZONTAL_PADDING * 2) / totalItems,
  );
  const scrollable = distributedItemWidth < MIN_DISTRIBUTED_TAB_WIDTH;
  const compact = !scrollable && distributedItemWidth < 72;
  const pinnedPageIsActive = tab === 'more'
    && moreActivePage != null
    && isPinnableMorePage(moreActivePage)
    && pinnedMorePages.includes(moreActivePage);
  const moreIsActive = tab === 'more' && !pinnedPageIsActive;

  const updateScrollEdges = (offset: number) => {
    const maxOffset = Math.max(0, contentWidthRef.current - viewportWidthRef.current);
    const nextLeft = maxOffset > 1 && offset > 3;
    const nextRight = maxOffset > 1 && offset < maxOffset - 3;
    setCanScrollLeft(previous => previous === nextLeft ? previous : nextLeft);
    setCanScrollRight(previous => previous === nextRight ? previous : nextRight);
  };

  useEffect(() => {
    viewportWidthRef.current = viewportWidth;
    if (!scrollable) {
      scrollXRef.current = 0;
      contentWidthRef.current = viewportWidth;
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }

    // Seed the affordance before the native/web content-size callback lands,
    // so the right chevron is visible on the first scrollable frame.
    contentWidthRef.current = totalItems * SCROLL_TAB_WIDTH
      + TAB_BAR_HORIZONTAL_PADDING * 2;
    updateScrollEdges(scrollXRef.current);
  }, [scrollable, totalItems, viewportWidth]);

  useEffect(() => {
    if (!newlyPinnedMorePage || !scrollable) return;
    const pinnedIndex = pinnedMorePages.indexOf(newlyPinnedMorePage);
    if (pinnedIndex < 0) return;

    const frame = requestAnimationFrame(() => {
      const itemIndex = 4 + pinnedIndex;
      const itemCenter = TAB_BAR_HORIZONTAL_PADDING
        + itemIndex * SCROLL_TAB_WIDTH
        + SCROLL_TAB_WIDTH / 2;
      const contentWidth = totalItems * SCROLL_TAB_WIDTH
        + TAB_BAR_HORIZONTAL_PADDING * 2;
      const maxOffset = Math.max(0, contentWidth - viewportWidthRef.current);
      const target = Math.max(
        0,
        Math.min(maxOffset, itemCenter - viewportWidthRef.current / 2),
      );
      scrollRef.current?.scrollTo({ x: target, y: 0, animated: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [newlyPinnedMorePage, pinnedMorePages, scrollable, totalItems]);

  const buttons = (
    <>
      <TabButton fixed={scrollable} label="Tones" accessibilityLabel="Frequencies" glyph="∿" compact={compact} active={tab === 'frequencies'} accent={accent} onPress={() => onChange('frequencies')} />
      <TabButton fixed={scrollable} label="Breathe" accessibilityLabel="Breath" glyph="○" compact={compact} active={tab === 'breath'} accent={accent} onPress={() => onChange('breath')} />
      <TabButton fixed={scrollable} label="Chakras" glyph="✦" compact={compact} active={tab === 'chakras'} accent={accent} onPress={() => onChange('chakras')} />
      <TabButton fixed={scrollable} label="Stars" accessibilityLabel="Horoscopes" glyph="☽" compact={compact} active={tab === 'horoscopes'} accent={accent} onPress={() => onChange('horoscopes')} />
      {pinnedMorePages.map(pageId => {
        const meta = MORE_PAGE_META[pageId];
        return (
          <TabButton
            key={pageId}
            fixed={scrollable}
            label={meta.shortLabel}
            accessibilityLabel={meta.label}
            glyph={meta.glyph}
            compact={compact}
            active={tab === 'more' && moreActivePage === pageId}
            accent={meta.accent}
            onPress={() => onOpenMorePage(pageId)}
          />
        );
      })}
      <TabButton fixed={scrollable} label="More" glyph="⋯" compact={compact} active={moreIsActive} accent={accent} onPress={() => onChange('more')} />
    </>
  );

  return (
    <SafeAreaView edges={['bottom']} style={styles.tabBarSafe}>
      <View
        style={styles.tabBarViewport}
        onLayout={event => {
          const nextWidth = event.nativeEvent.layout.width;
          viewportWidthRef.current = nextWidth;
          setViewportWidth(nextWidth);
          updateScrollEdges(scrollXRef.current);
        }}
      >
        {scrollable ? (
          <ScrollView
            ref={scrollRef}
            horizontal
            accessibilityRole="tablist"
            accessibilityLabel="App navigation"
            bounces={false}
            showsHorizontalScrollIndicator={false}
            directionalLockEnabled
            scrollEventThrottle={16}
            contentContainerStyle={styles.tabBarScrollContent}
            onContentSizeChange={width => {
              contentWidthRef.current = width;
              updateScrollEdges(scrollXRef.current);
            }}
            onScroll={event => {
              const offset = Math.max(0, event.nativeEvent.contentOffset.x);
              scrollXRef.current = offset;
              updateScrollEdges(offset);
            }}
          >
            {buttons}
          </ScrollView>
        ) : (
          <View accessibilityRole="tablist" accessibilityLabel="App navigation" style={styles.tabBar}>
            {buttons}
          </View>
        )}

        {scrollable && canScrollLeft ? (
          <LinearGradient
            colors={['rgba(6,7,20,0.98)', 'rgba(6,7,20,0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            pointerEvents="none"
            style={[styles.tabScrollEdge, styles.tabScrollEdgeLeft]}
          >
            <Text style={styles.tabScrollChevron}>‹</Text>
          </LinearGradient>
        ) : null}
        {scrollable && canScrollRight ? (
          <LinearGradient
            colors={['rgba(6,7,20,0)', 'rgba(6,7,20,0.98)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            pointerEvents="none"
            style={[styles.tabScrollEdge, styles.tabScrollEdgeRight]}
          >
            <Text style={styles.tabScrollChevron}>›</Text>
          </LinearGradient>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

function TabButton({
  label, glyph, Icon, compact, fixed = false, active, accent, onPress, accessibilityLabel,
}: {
  label: string;
  accessibilityLabel?: string;
  glyph?: string;
  Icon?: React.ComponentType<IconProps>;
  compact: boolean;
  fixed?: boolean;
  active: boolean;
  accent: string;
  onPress: () => void;
}) {
  const color = active ? accent : '#ffffff66';
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      style={[styles.tabBtn, fixed && styles.tabBtnFixed]}
      accessibilityRole="tab"
      accessibilityLabel={`${accessibilityLabel ?? label} tab`}
      accessibilityState={{ selected: active }}
    >
      {Icon ? (
        <View style={[styles.tabIconWrap, active && { backgroundColor: accent + '18', borderColor: accent + '38' }]}>
          <Icon size={22} weight="duotone" color={color} />
        </View>
      ) : (
        <View style={[styles.tabIconWrap, active && { backgroundColor: accent + '18', borderColor: accent + '38' }]}>
          <Text style={[styles.tabGlyph, { color }]}>{glyph}</Text>
        </View>
      )}
      <Text
        numberOfLines={1}
        style={[styles.tabLabel, compact && styles.tabLabelCompact, { color: active ? accent : '#ffffff77' }]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

// ===========================================================================
//   FrequenciesView
// ===========================================================================

type FreqViewProps = {
  leftHz: number;
  rightHz: number;
  beat: number;
  band: { name: string; color: string; key: BandKey };
  activeBand: BandKey;
  activeTuning: TuningPreset | null;
  activeChakra: Chakra | null;
  tuningNote: string | null;
  activePresetId: string | null;
  sleepMinutes: number;
  onSetSleepTimer: (m: number) => void;
  isTonePlaying: boolean;
  isToneLoading: boolean;
  toneVolume: number;
  userPresets: UserPreset[];
  bgFileName: string | null;
  isBgPlaying: boolean;
  bgVolume: number;
  beatColor: string;
  onCommitLeft: (v: number) => void;
  onCommitRight: (v: number) => void;
  onSlideLeft: (v: number) => void;
  onSlideRight: (v: number) => void;
  onSlideBeatCarrier: (beat: number, carrier: number) => void;
  onCommitBeatCarrier: (beat: number, carrier: number) => void;
  onApplyBuiltIn: (p: BuiltInPreset) => void;
  onApplyUser: (p: UserPreset) => void;
  onApplyTuning: (t: TuningPreset) => void;
  onDeleteUser: (p: UserPreset) => void;
  onSave: () => void;
  onTogglePlay: () => void;
  onChangeToneVolume: (v: number) => void;
  onPickBg: () => void;
  onToggleBg: () => void;
  onChangeBgVolume: (v: number) => void;
  onClearBg: () => void;
};

const MemoFrequenciesView = React.memo(FrequenciesView);

function FrequenciesView(props: FreqViewProps) {
  const {
    leftHz, rightHz, beat, band, activeBand, activeTuning, activeChakra, tuningNote, activePresetId,
    sleepMinutes, onSetSleepTimer,
    isTonePlaying, isToneLoading, toneVolume, userPresets,
    bgFileName, isBgPlaying, bgVolume,
    beatColor,
  } = props;

  const [customSleepOpen, setCustomSleepOpen] = useState(false);
  const [customSleepInput, setCustomSleepInput] = useState('');
  // While a slider is under the finger its value lives here, so the thumb
  // and its label follow every tick even though App state lags behind.
  const [liveBeat, setLiveBeat] = useState<number | null>(null);
  const [liveCarrier, setLiveCarrier] = useState<number | null>(null);
  const [liveToneVolume, setLiveToneVolume] = useState<number | null>(null);
  const [liveBgVolume, setLiveBgVolume] = useState<number | null>(null);
  const shownToneVolume = liveToneVolume ?? toneVolume;
  const shownBgVolume = liveBgVolume ?? bgVolume;
  const isCustomSleep = sleepMinutes > 0 && !(SLEEP_TIMER_OPTIONS as readonly number[]).includes(sleepMinutes);

  // Beat-first controls. The carrier is the midpoint of the two ears; the
  // per-ear sliders live behind an advanced reveal for users who want them.
  const [showEarTuning, setShowEarTuning] = useState(false);
  const carrierMin = MIN_HZ + MAX_BEAT / 2;
  const carrierMax = MAX_HZ - MAX_BEAT / 2;
  const carrier = liveCarrier ?? Math.round((leftHz + rightHz) / 2);
  const beatForControl = liveBeat ?? Math.min(beat, MAX_BEAT);
  const carrierForControl = Math.max(carrierMin, Math.min(carrierMax, carrier));

  function commitCustomSleep() {
    const m = parseInt(customSleepInput, 10);
    if (Number.isFinite(m) && m > 0) {
      onSetSleepTimer(Math.min(m, 24 * 60));
    }
    setCustomSleepOpen(false);
    setCustomSleepInput('');
  }

  // On a short phone the ring steps aside and the quote moves under the
  // controls, which keeps the Start button above the tab bar.
  const { height: windowHeight } = useWindowDimensions();
  const shortScreen = windowHeight < 720;
  // Reading: an open plate between two rules, no box.
  const thought = (
    <HairlinePlate accent={beatColor} style={styles.freqAffirmationCard}>
      <View style={styles.freqAffirmationTopline}>
        <Text style={[styles.freqAffirmationLabel, { color: beatColor }]}>A THOUGHT TO CARRY</Text>
        <Text style={[styles.freqAffirmationGlyph, { color: beatColor }]}>✦</Text>
      </View>
      <ManifestQuote />
    </HairlinePlate>
  );

  return (
    <AmbientVeil
      accent={beatColor}
      strength="light"
      active={isTonePlaying}
      motionHz={beat}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
      {shortScreen ? null : (
        <View style={styles.freqEnsoWrap} pointerEvents="none">
          <View style={styles.enso} />
        </View>
      )}
      <View style={styles.freqEditorialHeader}>
        <Text accessibilityRole="header" style={styles.ambience}>Simply Ambient</Text>
        <Text style={styles.title}>Binaural frequency generator</Text>
      </View>

      {shortScreen ? null : thought}

      {/* Controls: clear glass, so the page's own color comes through. */}
      <ClearPanel accent={beatColor} style={styles.beatCard}>
        <View style={styles.beatHeaderRow}>
          <View>
            <Text style={[styles.beatLabel, { color: beatColor }]}>SESSION CHAMBER</Text>
            {isTonePlaying ? <Text style={styles.beatKicker}>Your mix is in motion</Text> : null}
          </View>
          <TouchableOpacity
            onPress={props.onSave}
            style={styles.saveBtn}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Save this tone mix"
          >
            <Text style={styles.saveBtnText}>＋ Save</Text>
          </TouchableOpacity>
        </View>
        <HzSignalStage beatHz={beat} accent={beatColor} playing={isTonePlaying} />
        <View style={[styles.bandPill, { backgroundColor: beatColor + '22', borderColor: beatColor }]}>
          <View style={[styles.bandDot, { backgroundColor: beatColor }]} />
          <Text numberOfLines={2} style={[styles.bandText, { color: beatColor }]}>
            {activeChakra
              ? `${activeChakra.name} · ${activeChakra.bija} · ${activeChakra.element}`
              : activeTuning
                ? `${activeTuning.name} · ${activeTuning.intent}`
                : activePresetId === 'schumann'
                  ? `Schumann · ${band.name}`
                  : band.name}
          </Text>
        </View>
        {tuningNote ? <Text style={styles.tuningNote}>{tuningNote}</Text> : null}

        {/* Start sits under the number it plays, so it is on screen without
            scrolling. The sliders below are for fine tuning. */}
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={props.onTogglePlay}
          disabled={isToneLoading}
          style={[styles.primarySessionBtn, { backgroundColor: isTonePlaying ? '#fff' : beatColor }]}
          accessibilityRole="button"
          accessibilityLabel={isTonePlaying ? 'Stop binaural session' : 'Start binaural session'}
          accessibilityState={{ disabled: isToneLoading, busy: isToneLoading }}
        >
          {isToneLoading ? (
            <ActivityIndicator color="#0B0B1F" />
          ) : (
            <>
              <Text style={styles.primarySessionMark}>{isTonePlaying ? 'Ⅱ' : '▶'}</Text>
              <Text style={styles.primarySessionText}>{isTonePlaying ? 'STOP SESSION' : 'START SESSION'}</Text>
            </>
          )}
        </TouchableOpacity>

        <View style={styles.signalReadoutRow}>
          <View style={styles.signalReadout}>
            <Text style={styles.signalReadoutLabel}>LEFT</Text>
            <Text style={styles.signalReadoutValue}>{leftHz} Hz</Text>
          </View>
          <View style={[styles.signalReadout, styles.signalReadoutCenter]}>
            <Text style={styles.signalReadoutLabel}>DIFFERENCE</Text>
            <Text style={[styles.signalReadoutValue, { color: beatColor }]}>{beat.toFixed(0)} Hz</Text>
          </View>
          <View style={styles.signalReadout}>
            <Text style={styles.signalReadoutLabel}>RIGHT</Text>
            <Text style={styles.signalReadoutValue}>{rightHz} Hz</Text>
          </View>
        </View>

        <View style={styles.beatSliderBlock}>
          <View style={styles.beatSliderLabelRow}>
            <Text style={styles.beatSliderLabel}>BEAT</Text>
            <Text style={styles.beatSliderHint}>0-{MAX_BEAT} Hz · difference between ears</Text>
          </View>
          <Slider
            style={styles.beatSlider}
            minimumValue={0}
            maximumValue={MAX_BEAT}
            step={1}
            value={beatForControl}
            minimumTrackTintColor={beatColor}
            maximumTrackTintColor="rgba(255,255,255,0.12)"
            thumbTintColor={beatColor}
            onValueChange={v => { setLiveBeat(Math.round(v)); props.onSlideBeatCarrier(Math.round(v), carrierForControl); }}
            onSlidingComplete={v => { setLiveBeat(null); props.onCommitBeatCarrier(Math.round(v), carrierForControl); }}
            accessibilityLabel="Beat frequency"
            accessibilityValue={{ min: 0, max: MAX_BEAT, now: beatForControl, text: `${beatForControl} hertz` }}
          />
          <View style={styles.beatSliderLabelRow}>
            <Text style={styles.beatSliderLabel}>CARRIER · {carrier} Hz</Text>
            <Text style={styles.beatSliderHint}>the pitch you hear</Text>
          </View>
          <Slider
            style={styles.beatSlider}
            minimumValue={carrierMin}
            maximumValue={carrierMax}
            step={1}
            value={carrierForControl}
            minimumTrackTintColor="rgba(255,255,255,0.45)"
            maximumTrackTintColor="rgba(255,255,255,0.12)"
            thumbTintColor="#ffffffcc"
            onValueChange={v => { setLiveCarrier(Math.round(v)); props.onSlideBeatCarrier(beatForControl, Math.round(v)); }}
            onSlidingComplete={v => { setLiveCarrier(null); props.onCommitBeatCarrier(beatForControl, Math.round(v)); }}
            accessibilityLabel="Carrier pitch"
            accessibilityValue={{ min: carrierMin, max: carrierMax, now: carrierForControl, text: `${carrierForControl} hertz` }}
          />
          <View style={styles.beatSliderLabelRow}>
            <Text style={[styles.beatSliderLabel, { color: beatColor }]}>VOLUME · {Math.round(shownToneVolume * 100)}%</Text>
          </View>
          <Slider
            style={styles.beatSlider}
            minimumValue={0}
            maximumValue={1}
            step={0.01}
            value={shownToneVolume}
            minimumTrackTintColor={beatColor}
            maximumTrackTintColor="rgba(255,255,255,0.12)"
            thumbTintColor={beatColor}
            onValueChange={v => { setLiveToneVolume(v); props.onChangeToneVolume(v); }}
            onSlidingComplete={() => setLiveToneVolume(null)}
            accessibilityLabel="Binaural tone volume"
            accessibilityValue={{
              min: 0,
              max: 100,
              now: Math.round(shownToneVolume * 100),
              text: `${Math.round(shownToneVolume * 100)}%`,
            }}
          />
        </View>
      </ClearPanel>

      {shortScreen ? thought : null}

      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setShowEarTuning(s => !s)}
        style={styles.advancedToggle}
        accessibilityRole="button"
        accessibilityLabel={showEarTuning ? 'Hide per-ear tuning' : 'Show per-ear tuning'}
        accessibilityState={{ expanded: showEarTuning }}
      >
        <Text style={styles.advancedToggleText}>
          {showEarTuning ? '▾' : '▸'}  PER-EAR TUNING
        </Text>
        <Text style={styles.advancedToggleMeta}>L {leftHz} · R {rightHz} Hz</Text>
      </TouchableOpacity>
      <Disclosure open={showEarTuning}>
        <FrequencyControl
          ear="L" label="LEFT"
          hz={leftHz}
          color="#8FB8DE"
          onCommit={props.onCommitLeft}
          onSlide={props.onSlideLeft}
        />
        <FrequencyControl
          ear="R" label="RIGHT"
          hz={rightHz}
          color="#D68097"
          onCommit={props.onCommitRight}
          onSlide={props.onSlideRight}
        />
      </Disclosure>

      <EditorialSection
        index="01"
        eyebrow="QUICK STARTS"
        title="Begin with an intention"
        subtitle="Choose a starting point, then fine-tune anything."
        accent={beatColor}
      />
      <EdgeFadeCarousel contentContainerStyle={styles.presetRow}>
        {/* Saved mixes lead the row. At the end of it, a mix saved a moment
            ago sat a dozen cards off screen and looked like it had vanished. */}
        {userPresets.map(p => {
          const active = activePresetId === p.id;
          const userColor = '#9DC7AC';
          return (
            <View
              key={p.id}
              style={[styles.presetChip, styles.userPresetCard, {
                backgroundColor: active ? userColor : 'rgba(255,255,255,0.05)',
                borderColor: active ? userColor : 'rgba(154,255,200,0.4)',
                borderStyle: 'dashed',
              }]}
            >
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => props.onApplyUser(p)}
                onLongPress={() => props.onDeleteUser(p)}
                style={styles.userPresetApply}
                accessibilityRole="button"
                accessibilityLabel={presetSoundscape(p) ? `Apply mix ${p.name} with ${presetSoundscape(p)!.name}` : `Apply preset ${p.name}`}
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.presetName, { color: active ? '#0B0B1F' : '#fff' }]}>{p.name}</Text>
                <Text style={[styles.presetRange, { color: active ? '#0B0B1F99' : '#ffffff88' }]}>L {p.leftHz} · R {p.rightHz}</Text>
                <Text style={[styles.presetBlurb, { color: active ? '#0B0B1F99' : '#ffffff66' }]} numberOfLines={1}>
                  {presetSoundscape(p)
                    ? `beat ${Math.abs(p.rightHz - p.leftHz)} Hz + ${presetSoundscape(p)!.name}`
                    : `beat ${Math.abs(p.rightHz - p.leftHz)} Hz`}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => props.onDeleteUser(p)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.presetDeleteBtn}
                accessibilityRole="button"
                accessibilityLabel={`Delete preset ${p.name}`}
              >
                <Text style={[styles.presetDeleteText, { color: active ? '#0B0B1F88' : '#ffffff77' }]}>✕</Text>
              </TouchableOpacity>
            </View>
          );
        })}
        {PRESETS.map(p => {
          const active = activePresetId === p.id;
          return (
            <TouchableOpacity
              key={p.id}
              activeOpacity={0.85}
              onPress={() => props.onApplyBuiltIn(p)}
              accessibilityRole="button"
              accessibilityLabel={`${p.name} preset, ${p.range}. ${p.blurb}`}
              accessibilityState={{ selected: active }}
              style={[styles.presetChip, {
                backgroundColor: active ? p.color : 'rgba(255,255,255,0.05)',
                borderColor: active ? p.color : 'rgba(255,255,255,0.12)',
              }]}
            >
              <Text style={[styles.presetName, { color: active ? '#0B0B1F' : '#fff' }]}>{p.name}</Text>
              <Text style={[styles.presetRange, { color: active ? '#0B0B1F99' : '#ffffff88' }]}>{p.range}</Text>
              <Text style={[styles.presetBlurb, { color: active ? '#0B0B1F99' : '#ffffff66' }]}>{p.blurb}</Text>
            </TouchableOpacity>
          );
        })}
      </EdgeFadeCarousel>

      <EditorialSection
        index="02"
        eyebrow="TRADITIONAL TONES"
        title="Explore resonant associations"
        accent="#d9b35c"
      />
      <EdgeFadeCarousel contentContainerStyle={styles.presetRow}>
        {TUNINGS.map(t => {
          const active = activePresetId === t.id;
          const tuneColor = '#d9b35c';
          return (
            <TouchableOpacity
              key={t.id}
              activeOpacity={0.85}
              onPress={() => props.onApplyTuning(t)}
              accessibilityRole="button"
              accessibilityLabel={`${t.name}, ${t.intent}. ${t.blurb}`}
              accessibilityState={{ selected: active }}
              style={[styles.presetChip, {
                backgroundColor: active ? tuneColor : 'rgba(255,255,255,0.05)',
                borderColor: active ? tuneColor : 'rgba(217,179,92,0.35)',
              }]}
            >
              <Text style={[styles.presetName, { color: active ? '#0B0B1F' : '#fff' }]}>{t.name}</Text>
              <Text style={[styles.presetRange, { color: active ? '#0B0B1F99' : '#ffffff88' }]}>{t.intent}</Text>
              <Text style={[styles.presetBlurb, { color: active ? '#0B0B1F99' : '#ffffff66' }]}>{t.blurb}</Text>
            </TouchableOpacity>
          );
        })}
      </EdgeFadeCarousel>

      <EditorialSection
        index="03"
        eyebrow="SESSION LAYERS"
        title="Build your listening room"
        subtitle="Set an ending and add your own background audio beneath the tones."
        accent="#9DC7AC"
      />

      <ClearPanel accent="#9DC7AC" style={styles.mixerCard}>
      <View style={styles.sleepRow}>
        <Text style={styles.sleepLabel}>STILLNESS · auto-end</Text>
        <View style={styles.sleepPills}>
          {SLEEP_TIMER_OPTIONS.map(m => {
            const active = m === sleepMinutes;
            const label = m === 0 ? 'Off' : `${m}m`;
            return (
              <TouchableOpacity
                key={m}
                activeOpacity={0.85}
                onPress={() => onSetSleepTimer(m)}
                accessibilityRole="button"
                accessibilityLabel={m === 0 ? 'Turn off sleep timer' : `End playback after ${m} minutes`}
                accessibilityState={{ selected: active }}
                style={[
                  styles.sleepPill,
                  active && { borderColor: beatColor, backgroundColor: beatColor + '22' },
                ]}
              >
                <Text style={[styles.sleepPillText, active && { color: beatColor }]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              setCustomSleepInput(isCustomSleep ? String(sleepMinutes) : '');
              setCustomSleepOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={isCustomSleep ? `Custom timer, ${sleepMinutes} minutes` : 'Set a custom sleep timer'}
            accessibilityState={{ selected: isCustomSleep }}
            style={[
              styles.sleepPill,
              isCustomSleep && { borderColor: beatColor, backgroundColor: beatColor + '22' },
            ]}
          >
            <Text style={[styles.sleepPillText, isCustomSleep && { color: beatColor }]}>
              {isCustomSleep ? `${sleepMinutes}m` : 'Custom…'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.mixerDivider} />

      <View style={styles.bgCard}>
        <Text style={styles.mixerLabel}>IMPORTED AUDIO</Text>
        {bgFileName ? (
          <>
            <View style={styles.bgFileRow}>
              <Text style={styles.bgFileName} numberOfLines={1}>{bgFileName}</Text>
              <TouchableOpacity
                onPress={props.onClearBg}
                style={styles.bgClearBtn}
                accessibilityRole="button"
                accessibilityLabel="Remove imported audio"
              >
                <Text style={styles.bgClearText}>✕</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.bgControlsRow}>
              <TouchableOpacity
                onPress={props.onToggleBg}
                style={styles.bgPlayBtn}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={isBgPlaying ? 'Pause imported audio' : 'Play imported audio'}
              >
                <Text style={styles.bgPlayText}>{isBgPlaying ? '❚❚' : '▶'}</Text>
              </TouchableOpacity>
              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={styles.bgVolLabel}>VOLUME · {Math.round(shownBgVolume * 100)}%</Text>
                <Slider
                  style={{ width: '100%', height: 32 }}
                  minimumValue={0}
                  maximumValue={1}
                  value={shownBgVolume}
                  minimumTrackTintColor="#9DC7AC"
                  maximumTrackTintColor="rgba(255,255,255,0.12)"
                  thumbTintColor="#9DC7AC"
                  onValueChange={v => { setLiveBgVolume(v); props.onChangeBgVolume(v); }}
                  onSlidingComplete={() => setLiveBgVolume(null)}
                  accessibilityLabel="Imported audio volume"
                  accessibilityValue={{ min: 0, max: 100, now: Math.round(shownBgVolume * 100), text: `${Math.round(shownBgVolume * 100)} percent` }}
                />
              </View>
            </View>
          </>
        ) : (
          <TouchableOpacity
            onPress={props.onPickBg}
            style={styles.bgPickBtn}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Add an audio file from this device"
          >
            <Text style={styles.bgPickText}>＋ Add an audio layer</Text>
            <Text style={styles.bgPickHint}>Your file stays on this device and plays beneath the tones.</Text>
          </TouchableOpacity>
        )}
      </View>
      </ClearPanel>

      <Modal
        visible={customSleepOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCustomSleepOpen(false)}
      >
        <TouchableWithoutFeedback onPress={() => setCustomSleepOpen(false)}>
          <View style={styles.customSleepBackdrop}>
            <TouchableWithoutFeedback onPress={() => {}}>
              <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={styles.customSleepCard}
              >
                <Text style={styles.customSleepTitle}>Custom stillness</Text>
                <Text style={styles.customSleepHint}>Stop playback after how many minutes?</Text>
                <TextInput
                  value={customSleepInput}
                  onChangeText={t => setCustomSleepInput(t.replace(/[^0-9]/g, '').slice(0, 4))}
                  keyboardType="number-pad"
                  placeholder="e.g. 25"
                  placeholderTextColor="#ffffff55"
                  style={[styles.customSleepInput, { borderColor: beatColor + '88' }]}
                  autoFocus
                  onSubmitEditing={commitCustomSleep}
                  returnKeyType="done"
                />
                <View style={styles.customSleepActions}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => setCustomSleepOpen(false)}
                    style={styles.customSleepCancelBtn}
                  >
                    <Text style={styles.customSleepCancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={commitCustomSleep}
                    style={[styles.customSleepSetBtn, { backgroundColor: beatColor }]}
                  >
                    <Text style={styles.customSleepSetText}>Set</Text>
                  </TouchableOpacity>
                </View>
              </KeyboardAvoidingView>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Text style={styles.footnote}>
        Use stereo headphones at a comfortable volume. Each ear receives a slightly different tone; the displayed beat is the difference between them.
      </Text>
      </ScrollView>
    </AmbientVeil>
  );
}

function HzSignalStage({
  beatHz,
  accent,
  playing,
}: {
  beatHz: number;
  accent: string;
  playing: boolean;
}) {
  return (
    <View style={styles.signalStage} pointerEvents="none">
      <HzRipples beatHz={beatHz} accent={accent} playing={playing} />
      <Text style={styles.beatHz}>
        {beatHz.toFixed(0)}<Text style={styles.beatHzUnit}> Hz</Text>
      </Text>
    </View>
  );
}

// ===========================================================================
//   FrequencyControl
// ===========================================================================

type ControlProps = {
  ear: 'L' | 'R';
  label: string;
  hz: number;
  color: string;
  onCommit: (v: number) => void;
  onSlide: (v: number) => void;
};

function FrequencyControl({ ear, label, hz, color, onCommit, onSlide }: ControlProps) {
  const [text, setText] = useState(String(hz));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(String(hz));
  }, [hz, focused]);

  function commitText() {
    const cleaned = text.replace(/[^0-9]/g, '');
    const n = parseInt(cleaned, 10);
    if (isNaN(n)) { setText(String(hz)); return; }
    const c = clampHz(n);
    setText(String(c));
    if (c !== hz) onCommit(c);
  }

  return (
    <View style={styles.freqCard}>
      <View style={styles.freqHeader}>
        <View style={[styles.earBadge, { backgroundColor: color + '22', borderColor: color }]}>
          <Text style={[styles.earLetter, { color }]}>{ear}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.freqLabel}>{label}</Text>
          <View style={styles.freqRow}>
            <TextInput
              style={[styles.freqHz, focused && { color }]}
              value={text}
              onChangeText={setText}
              onFocus={() => setFocused(true)}
              onBlur={() => { setFocused(false); commitText(); }}
              onSubmitEditing={commitText}
              keyboardType="number-pad"
              maxLength={4}
              selectTextOnFocus
              returnKeyType="done"
              accessibilityLabel={`${label.toLowerCase()} ear frequency`}
              accessibilityValue={{ text: `${hz} hertz` }}
            />
            <Text style={styles.freqHzUnit}> Hz</Text>
          </View>
        </View>
      </View>
      <Slider
        style={styles.slider}
        minimumValue={MIN_HZ}
        maximumValue={MAX_HZ}
        value={hz}
        step={1}
        minimumTrackTintColor={color}
        maximumTrackTintColor="rgba(255,255,255,0.12)"
        thumbTintColor={color}
        onValueChange={v => {
          const n = Math.round(v);
          setText(String(n));
          onSlide(n);
        }}
        onSlidingComplete={v => onCommit(Math.round(v))}
        accessibilityLabel={`${label.toLowerCase()} ear frequency`}
        accessibilityValue={{ min: MIN_HZ, max: MAX_HZ, now: hz, text: `${hz} hertz` }}
      />
      <View style={styles.minMaxRow}>
        <Text style={styles.minMaxText}>{MIN_HZ} Hz</Text>
        <Text style={styles.minMaxText}>{MAX_HZ} Hz</Text>
      </View>
      <View style={styles.rangeRow}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => onCommit(hz - 1)}
          style={[styles.adjBtn, { borderColor: color + '99' }]}
          accessibilityRole="button"
          accessibilityLabel={`Lower ${label.toLowerCase()} ear by one hertz`}
        >
          <Text style={[styles.adjBtnText, { color }]}>−1</Text>
        </TouchableOpacity>
        <Text style={styles.rangeHint}>tap number to type</Text>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => onCommit(hz + 1)}
          style={[styles.adjBtn, { borderColor: color + '99' }]}
          accessibilityRole="button"
          accessibilityLabel={`Raise ${label.toLowerCase()} ear by one hertz`}
        >
          <Text style={[styles.adjBtnText, { color }]}>+1</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ===========================================================================
//   Styles
// ===========================================================================

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B0B1F' },
  safe: { flex: 1 },
  // Centered phone-width column used on web and on wide (tablet) windows;
  // the gradient background stays full-bleed behind it.
  contentColumn: { width: '100%' as const, maxWidth: 480, alignSelf: 'center' as const },
  tabPane: { flex: 1 },
  tabPaneHidden: { display: 'none' as const },
  // Onboarding is presented above the already-mounted app. Keep this layer
  // opaque enough to prevent the controls underneath from bleeding through;
  // OnboardingView adds its own fluid accent atmosphere on top.
  onboardingLayer: { backgroundColor: '#0B0B1F' },
  scroll: {
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'android' ? 12 : 4,
    paddingBottom: 112,
  },
  freqEditorialHeader: {
    alignItems: 'center', marginHorizontal: -20,
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 18,
  },
  freqEnsoWrap: { alignItems: 'center', paddingTop: 12, marginBottom: -2 },
  freqAffirmationCard: { marginBottom: 20, minHeight: 92 },
  freqAffirmationTopline: { flexDirection: 'row', alignItems: 'center' },
  freqAffirmationRule: { width: 18, height: 2, borderRadius: 1, marginRight: 8 },
  freqAffirmationLabel: { flex: 1, fontSize: 10, fontWeight: '900', letterSpacing: 1.4 },
  freqAffirmationGlyph: { fontSize: 13 },

  header: { alignItems: 'center', marginBottom: 22, paddingTop: 6 },
  enso: {
    width: 42, height: 42, borderRadius: 21,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.55)',
    marginBottom: 14,
    transform: [{ rotate: '-18deg' }],
  },
  ambience: {
    color: '#fff',
    fontFamily: 'CormorantGaramond_500Medium', fontVariant: ['lining-nums'],
    fontSize: 38,
    letterSpacing: 2.5,
    textAlign: 'center',
    lineHeight: 44,
  },
  title: {
    color: '#ffffff99', fontSize: 11, fontWeight: '400',
    letterSpacing: 2.8, textAlign: 'center', lineHeight: 16,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  dividerLine: { width: 28, height: 1, backgroundColor: 'rgba(255,255,255,0.35)' },
  subtitle: {
    color: '#ffffffaa', fontSize: 11, letterSpacing: 3.4,
    marginHorizontal: 14, fontStyle: 'italic', textTransform: 'lowercase',
  },
  quote: {
    color: '#F2EFF8',
    fontFamily: 'CormorantGaramond_500Medium_Italic', fontVariant: ['lining-nums'],
    fontSize: 18, lineHeight: 23,
    marginTop: 9, letterSpacing: 0.2, textAlign: 'left',
    paddingHorizontal: 0, fontWeight: '400',
  },
  beatCard: {
    padding: 18, paddingTop: 16, alignItems: 'center', marginBottom: 16,
  },
  beatHeaderRow: {
    flexDirection: 'row', width: '100%',
    justifyContent: 'space-between', alignItems: 'center', marginBottom: 6,
  },
  beatLabel: { color: '#ffffff80', fontSize: 11, letterSpacing: 2, fontWeight: '600' },
  beatKicker: { color: '#AAA9B9', fontSize: 11, marginTop: 4 },
  saveBtn: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999,
  },
  saveBtnText: { color: '#fff', fontSize: 12, fontWeight: '600', letterSpacing: 0.5 },
  beatHz: {
    color: '#fff', fontSize: 58, fontWeight: '300', letterSpacing: -1,
  },
  beatHzUnit: { fontSize: 22, color: '#ffffff80', fontWeight: '300' },
  signalStage: {
    width: '100%', height: 154, alignItems: 'center', justifyContent: 'center',
    marginTop: 3, overflow: 'hidden',
  },
  bandPill: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: 999, borderWidth: 1, marginTop: 6,
    maxWidth: '100%',
  },
  bandDot: { width: 7, height: 7, borderRadius: 4, marginRight: 8 },
  bandText: {
    flexShrink: 1, fontWeight: '600', fontSize: 12, lineHeight: 16,
    letterSpacing: 1.2, textAlign: 'center',
  },
  signalReadoutRow: {
    width: '100%', flexDirection: 'row', marginTop: 16, marginBottom: 3,
    borderTopWidth: 1, borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  signalReadout: { flex: 1, alignItems: 'center', paddingVertical: 11 },
  signalReadoutCenter: {
    borderLeftWidth: 1, borderRightWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  signalReadoutLabel: { color: '#A3A3B5', fontSize: 10, fontWeight: '800', letterSpacing: 1.05 },
  signalReadoutValue: { color: '#F6F3FA', fontSize: 12, fontWeight: '700', marginTop: 4 },
  primarySessionBtn: {
    minHeight: 58,
    borderRadius: 18,
    marginTop: 16,
    paddingHorizontal: 18,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 7,
  },
  primarySessionMark: {
    color: '#0B0B1F',
    fontSize: 17,
    fontWeight: '800',
    marginRight: 10,
  },
  primarySessionText: {
    color: '#0B0B1F',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 2.2,
  },

  freqCard: {
    backgroundColor: 'rgba(0,0,0,0.28)',
    borderRadius: 20, padding: 18, marginBottom: 14,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
  },
  freqHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  earBadge: {
    width: 44, height: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center',
    marginRight: 14, borderWidth: 1,
  },
  earLetter: { fontSize: 18, fontWeight: '700' },
  freqLabel: { color: '#ffffff80', fontSize: 11, letterSpacing: 2, fontWeight: '600' },
  freqRow: { flexDirection: 'row', alignItems: 'baseline' },
  freqHz: {
    color: '#fff', fontSize: 28, fontWeight: '500',
    letterSpacing: -0.5, padding: 0, minWidth: 60,
  },
  freqHzUnit: { fontSize: 14, color: '#ffffff80', fontWeight: '300' },
  slider: { width: '100%', height: 36, marginTop: 6 },
  rangeRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingHorizontal: 4, marginTop: 6,
  },
  rangeText: { color: '#ffffff8C', fontSize: 11 },
  rangeHint: { color: '#ffffff8C', fontSize: 11, fontStyle: 'italic' },
  minMaxRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingHorizontal: 4, marginTop: -2,
  },
  minMaxText: { color: '#ffffff8C', fontSize: 10, letterSpacing: 0.5 },
  adjBtn: {
    paddingHorizontal: 14, paddingVertical: 5,
    borderWidth: 1, borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.04)',
    minWidth: 48, alignItems: 'center',
  },
  adjBtnText: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5 },

  sectionLabel: {
    color: '#ffffff80', fontSize: 11, letterSpacing: 2, fontWeight: '600',
    marginTop: 10, marginBottom: 10, paddingHorizontal: 4,
  },
  sectionSub: {
    color: '#ffffff8C', fontSize: 11, marginTop: -6, marginBottom: 10,
    paddingHorizontal: 4, fontStyle: 'italic',
  },
  presetRow: { paddingRight: 12, paddingVertical: 5 },
  presetChip: {
    minWidth: 146, minHeight: 106, paddingVertical: 15, paddingHorizontal: 16,
    borderRadius: 21, marginRight: 10, borderWidth: 1,
    justifyContent: 'center',
  },
  userPresetCard: { padding: 0, position: 'relative' },
  userPresetApply: {
    flex: 1, justifyContent: 'center', paddingVertical: 15, paddingHorizontal: 16,
    paddingRight: 34, borderRadius: 20,
  },
  presetName: { fontSize: 16, fontWeight: '700', letterSpacing: 0.5 },
  presetRange: { fontSize: 11, marginTop: 2, fontWeight: '500' },
  presetBlurb: { fontSize: 11, marginTop: 6 },

  playBtn: {
    height: 64, borderRadius: 32,
    alignItems: 'center', justifyContent: 'center',
    marginTop: 22, marginHorizontal: 8,
    shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 }, elevation: 8,
  },
  playText: { fontSize: 18, fontWeight: '700', letterSpacing: 4, color: '#0B0B1F' },

  mixerCard: { padding: 18, marginBottom: 2 },
  sleepRow: { marginHorizontal: 0 },
  sleepLabel: { color: '#ffffff99', fontSize: 11, letterSpacing: 1.7, fontWeight: '600', marginBottom: 8 },
  sleepPills: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  sleepPill: {
    paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  sleepPillText: { color: '#ffffff99', fontSize: 11, fontWeight: '600', letterSpacing: 1 },

  customSleepBackdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center', justifyContent: 'center', padding: 24,
  },
  customSleepCard: {
    width: '100%', maxWidth: 360,
    backgroundColor: '#0F1024',
    borderRadius: 20, padding: 22,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
  },
  customSleepTitle: { color: '#fff', fontSize: 17, fontWeight: '700', letterSpacing: 0.5 },
  customSleepHint: { color: '#ffffff88', fontSize: 12, marginTop: 6, marginBottom: 16 },
  customSleepInput: {
    color: '#fff', fontSize: 22, fontWeight: '600', letterSpacing: 1,
    borderWidth: 1, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 12,
    backgroundColor: 'rgba(0,0,0,0.35)',
    textAlign: 'center',
  },
  customSleepActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  customSleepCancelBtn: {
    flex: 1, paddingVertical: 12, borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
  },
  customSleepCancelText: { color: '#ffffffaa', fontSize: 13, fontWeight: '600', letterSpacing: 1 },
  customSleepSetBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  customSleepSetText: { color: '#0B0B1F', fontSize: 13, fontWeight: '800', letterSpacing: 2 },

  // Audio safety modal (once-per-session before first Play)
  audioSafetyBackdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center', justifyContent: 'center', padding: 24,
  },
  audioSafetyCard: {
    width: '100%', maxWidth: 380,
    backgroundColor: '#0F1024',
    borderRadius: 20, padding: 22,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
  },
  audioSafetyTitle: { color: '#fff', fontSize: 18, fontWeight: '700', letterSpacing: 1, marginBottom: 14 },
  audioSafetyBody: { color: '#ffffffcc', fontSize: 13, lineHeight: 20, marginBottom: 10 },
  audioSafetyActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  audioSafetyCancelBtn: {
    paddingVertical: 12, paddingHorizontal: 20, borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center', justifyContent: 'center',
  },
  audioSafetyCancelText: { color: '#ffffffaa', fontSize: 13, fontWeight: '600', letterSpacing: 1 },
  audioSafetySetBtn: {
    flex: 1, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  audioSafetySetText: {
    color: '#0B0B1F', fontSize: 12, fontWeight: '800', letterSpacing: 1.2, textAlign: 'center',
  },

  mixerDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.09)', marginVertical: 20 },
  mixerLabel: { color: '#9DC7AC', fontSize: 11, letterSpacing: 1.7, fontWeight: '700', marginBottom: 10 },
  bgCard: { marginTop: 0 },
  bgPickBtn: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    borderStyle: 'dashed', borderRadius: 14,
    paddingVertical: 18, alignItems: 'center',
  },
  bgPickText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  bgPickHint: { color: '#ffffff80', fontSize: 11, marginTop: 4, textAlign: 'center' },
  bgFileRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 10, marginBottom: 12,
  },
  bgFileName: { color: '#fff', fontSize: 14, flex: 1 },
  bgClearBtn: {
    width: 44, height: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  bgClearText: { color: '#fff', fontSize: 14 },
  bgControlsRow: { flexDirection: 'row', alignItems: 'center' },
  bgPlayBtn: {
    width: 48, height: 48, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#9DC7AC',
  },
  bgPlayText: { color: '#0B0B1F', fontSize: 18, fontWeight: '700' },
  bgVolLabel: { color: '#ffffff80', fontSize: 11, letterSpacing: 1.27, fontWeight: '600', marginBottom: 2 },

  footnote: {
    color: '#ffffff8C', fontSize: 12, textAlign: 'center',
    marginTop: 22, paddingHorizontal: 20, lineHeight: 18,
  },

  modalBackdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center', justifyContent: 'center', padding: 24,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#1c1c2c',
    borderRadius: 20, padding: 22,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
  },
  modalTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  modalSub: { color: '#ffffff80', fontSize: 12, marginTop: 4 },
  modalInput: {
    color: '#fff', fontSize: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12,
    marginTop: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
  },
  modalRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 14 },
  modalToggleRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, minHeight: 32 },
  modalCheck: {
    width: 20, height: 20, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center', justifyContent: 'center', marginRight: 10,
  },
  modalCheckMark: { color: '#0B0B1F', fontSize: 13, fontWeight: '800', lineHeight: 15 },
  modalToggleText: { color: '#ffffffcc', fontSize: 13, flex: 1 },
  modalBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, marginLeft: 8 },
  modalBtnGhost: { backgroundColor: 'rgba(255,255,255,0.08)' },
  modalBtnGhostText: { color: '#fff', fontWeight: '600' },
  modalBtnPrimary: { backgroundColor: '#9DC7AC' },
  modalBtnPrimaryText: { color: '#0B0B1F', fontWeight: '700' },
  modalBtnDanger: { backgroundColor: '#E07A66' },
  modalBtnDangerText: { color: '#0B0B1F', fontWeight: '700' },
  confirmCard: { maxWidth: 400 },
  confirmBody: { marginTop: 8, lineHeight: 18 },
  toastWrap: {
    position: 'absolute',
    left: 20,
    right: 20,
    alignItems: 'center',
    zIndex: 300,
    elevation: 300,
  },
  toastCard: {
    maxWidth: 420,
    backgroundColor: 'rgba(18,18,34,0.96)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  toastTitle: { color: '#fff', fontSize: 14, fontWeight: '600', letterSpacing: 0.3 },
  toastMessage: {
    color: '#ffffffaa', fontSize: 12, marginTop: 3,
    textAlign: 'center', lineHeight: 17,
  },


  miniPlayerOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 105,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    zIndex: 180,
    elevation: 180,
  },
  miniPlayerOverlayRoutine: { height: 139 },
  miniPlayer: {
    flexDirection: 'column',
    alignItems: 'stretch',
    marginHorizontal: 12,
    marginBottom: 7,
    paddingHorizontal: 10,
    paddingVertical: 9,
    minHeight: 76,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(8,9,25,0.07)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  miniPlayerRoutine: { minHeight: 108 },
  miniPlayerShade: { position: 'absolute', left: 0, right: 0, top: 30, bottom: 0 },
  miniPlayerMainRow: { flexDirection: 'row', alignItems: 'center' },
  miniPlayBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniPlayText: { color: '#0B0B1F', fontSize: 16, fontWeight: '900' },
  miniBody: { flex: 1, marginHorizontal: 12, justifyContent: 'center', minHeight: 52 },
  miniStatusRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 3 },
  miniStatusDot: { width: 5, height: 5, borderRadius: 3, marginRight: 6 },
  miniStatus: { fontSize: 10, fontWeight: '900', letterSpacing: 1.05 },
  miniTitle: { color: '#fff', fontSize: 13.5, fontWeight: '800', letterSpacing: 0.25 },
  miniMeta: { color: '#A5A3B2', fontSize: 11.5, marginTop: 2 },
  miniRoutineTrack: {
    flexDirection: 'row', gap: 6, marginTop: 6,
  },
  miniRoutineStep: {
    flex: 1, minWidth: 0, borderRadius: 9, borderWidth: 1,
    paddingHorizontal: 7, paddingVertical: 5,
  },
  miniRoutineStepInactive: {
    borderColor: 'rgba(153,153,170,0.20)',
    backgroundColor: 'rgba(118,118,137,0.07)',
    opacity: 0.62,
  },
  miniRoutineStepTopline: { flexDirection: 'row', alignItems: 'center' },
  miniRoutineStepNumber: {
    color: '#A2A2B4', fontSize: 10, fontWeight: '900', letterSpacing: 0.56,
    marginRight: 5,
  },
  miniRoutineStepLabel: {
    flex: 1, color: '#A4A3B2', fontSize: 10, fontWeight: '800', letterSpacing: 0.65,
  },
  miniRoutineStepTime: {
    color: '#A4A3B2', fontSize: 10, fontWeight: '800', letterSpacing: 0.7,
    marginTop: 2,
  },
  miniStopBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  miniStopText: { color: '#ffffffcc', fontSize: 20, lineHeight: 22, fontWeight: '500' },
  miniSoundscapeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  miniSoundscapeRing: {
    position: 'absolute',
    width: 49,
    height: 49,
    borderRadius: 25,
    borderWidth: 1.5,
    shadowOpacity: 0.9,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },

  tabBarSafe: {
    backgroundColor: 'rgba(6,7,20,0.82)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.11)',
  },
  tabBarViewport: { position: 'relative', overflow: 'hidden' },
  tabBar: {
    flexDirection: 'row',
    paddingTop: 7,
    paddingBottom: 6,
    paddingHorizontal: TAB_BAR_HORIZONTAL_PADDING,
  },
  tabBarScrollContent: {
    flexDirection: 'row',
    paddingTop: 7,
    paddingBottom: 6,
    paddingHorizontal: TAB_BAR_HORIZONTAL_PADDING,
  },
  tabBtn: {
    flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center',
    minHeight: 58, paddingVertical: 3, paddingHorizontal: 2,
  },
  tabBtnFixed: {
    width: SCROLL_TAB_WIDTH,
    minWidth: SCROLL_TAB_WIDTH,
    flexBasis: SCROLL_TAB_WIDTH,
    flexGrow: 0,
    flexShrink: 0,
  },
  tabGlyph: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  tabIconWrap: {
    width: 38, height: 30, borderRadius: 15, marginBottom: 2,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'transparent',
  },
  tabLabel: { fontSize: 10.5, letterSpacing: 0.4, fontWeight: '700' },
  tabLabelCompact: { fontSize: 10, letterSpacing: 0 },
  tabScrollEdge: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 34,
    zIndex: 4,
    justifyContent: 'center',
  },
  tabScrollEdgeLeft: { left: 0, alignItems: 'flex-start', paddingLeft: 4 },
  tabScrollEdgeRight: { right: 0, alignItems: 'flex-end', paddingRight: 4 },
  tabScrollChevron: {
    color: 'rgba(255,255,255,0.74)',
    fontFamily: 'CormorantGaramond_500Medium',
    fontSize: 24,
    lineHeight: 26,
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },

  tuningNote: { color: '#D0CFDD', fontSize: 12, lineHeight: 17, textAlign: 'center', marginTop: 8 },
  beatSliderBlock: { width: '100%', marginTop: 10, marginBottom: 4 },
  beatSlider: { width: '100%', height: 30 },
  beatSliderLabelRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginTop: 4,
  },
  beatSliderLabel: { color: '#ffffffA6', fontSize: 11, letterSpacing: 1.7, fontWeight: '600' },
  beatSliderHint: { color: '#ffffff8C', fontSize: 11, fontStyle: 'italic' },
  advancedToggle: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 10, paddingHorizontal: 16,
    borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.05)', marginBottom: 18,
  },
  advancedToggleText: { color: '#ffffff90', fontSize: 11, letterSpacing: 2, fontWeight: '600' },
  advancedToggleMeta: { color: '#ffffff8C', fontSize: 11, letterSpacing: 0.5 },
  presetDeleteBtn: {
    position: 'absolute', top: 6, right: 8,
    width: 20, height: 20, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  presetDeleteText: { fontSize: 12, fontWeight: '700' },
});
