import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Wind, Flame, Mountains, type IconProps } from 'phosphor-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Circle as SvgCircle,
  Ellipse as SvgEllipse,
  Line as SvgLine,
  Path as SvgPath,
  Polygon as SvgPolygon,
  Rect as SvgRect,
} from 'react-native-svg';

import {
  AmbientSurface,
  AmbientVeil,
  EditorialHeader,
  EditorialSection,
  StatusStrip,
  DECORATIVE_SVG_PROPS,
} from './AmbientUI';
import type { Chakra, Dosha } from './lib/content';

const DOSHA_ICONS: Record<Dosha['id'], React.ComponentType<IconProps>> = {
  vata: Wind,
  pitta: Flame,
  kapha: Mountains,
};

// Every node keeps the same vertical footprint so the selection plate can
// travel on a stable track even on narrow phones. Copy is constrained to one
// line where needed; the 70pt row remains a comfortable touch target.
const SPECTRUM_ROW_HEIGHT = 70;
const SPECTRUM_PADDING_VERTICAL = 10;

function ChakraSigil({ chakra, size = 16 }: { chakra: Chakra; size?: number }) {
  const sharedStroke = {
    fill: 'none',
    stroke: chakra.color,
    strokeWidth: 1.55,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  let mark: React.ReactNode;

  switch (chakra.number) {
    case 7:
      mark = (
        <>
          {[0, 45, 90, 135, 180, 225, 270, 315].map(angle => (
            <SvgEllipse
              key={angle}
              cx="12"
              cy="7.2"
              rx="2.15"
              ry="4.7"
              transform={`rotate(${angle} 12 12)`}
              {...sharedStroke}
              strokeWidth="1.25"
            />
          ))}
          <SvgCircle cx="12" cy="12" r="1.65" fill={chakra.color} />
        </>
      );
      break;
    case 6:
      mark = (
        <>
          <SvgPath
            d="M2.7 12 Q12 4.8 21.3 12 Q12 19.2 2.7 12 Z"
            {...sharedStroke}
          />
          <SvgCircle cx="12" cy="12" r="2.45" fill={chakra.color} />
        </>
      );
      break;
    case 5:
      mark = (
        <>
          <SvgCircle cx="12" cy="12" r="8.2" {...sharedStroke} />
          <SvgPolygon points="6.8,9 17.2,9 12,17.4" {...sharedStroke} />
          <SvgCircle cx="12" cy="12.2" r="1.45" fill={chakra.color} />
        </>
      );
      break;
    case 4:
      mark = (
        <>
          <SvgPolygon points="12,3.8 20,17 4,17" {...sharedStroke} />
          <SvgPolygon points="4,7 20,7 12,20.2" {...sharedStroke} />
          <SvgCircle cx="12" cy="12" r="1.25" fill={chakra.color} />
        </>
      );
      break;
    case 3:
      mark = (
        <>
          <SvgCircle cx="12" cy="12" r="4.25" {...sharedStroke} />
          {[0, 45, 90, 135, 180, 225, 270, 315].map(angle => (
            <SvgLine
              key={angle}
              x1="12"
              y1="1.8"
              x2="12"
              y2="5.2"
              transform={`rotate(${angle} 12 12)`}
              {...sharedStroke}
            />
          ))}
          <SvgCircle cx="12" cy="12" r="1.55" fill={chakra.color} />
        </>
      );
      break;
    case 2:
      mark = (
        <SvgPath
          d="M16.9 3.5 A9 9 0 1 0 16.9 20.5 A7.1 7.1 0 0 1 16.9 3.5 Z"
          fill={chakra.color}
        />
      );
      break;
    default:
      mark = (
        <>
          <SvgRect x="4.5" y="4.5" width="15" height="15" rx="1.1" {...sharedStroke} />
          <SvgPolygon points="7,8.2 17,8.2 12,17.6" {...sharedStroke} />
          <SvgCircle cx="12" cy="11.7" r="1.25" fill={chakra.color} />
        </>
      );
  }

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      pointerEvents="none"
      {...DECORATIVE_SVG_PROPS}
    >
      {mark}
    </Svg>
  );
}

type Props = {
  chakras: Chakra[];
  doshas: Dosha[];
  activePresetId: string | null;
  onApplyChakra: (c: Chakra) => void;
  onBeginChakra: (c: Chakra) => void;
  onApplyDosha: (d: Dosha) => void;
  // Present when the tuned pitch plays in a different octave than its name.
  octaveNote: string | null;
  toneIsPlaying: boolean;
  toneIsLoading: boolean;
  onTogglePlay: () => void;
  beatHz: number;
  bandColor: string;
  bandName: string;
};

// Every chakra tone holds the same theta beat; only the carrier changes.
const CHAKRA_BEAT_HZ = 6;

export default function ChakrasView({
  chakras,
  doshas,
  activePresetId,
  onApplyChakra,
  onBeginChakra,
  octaveNote,
  onApplyDosha,
  toneIsPlaying,
  toneIsLoading,
  onTogglePlay,
  beatHz,
  bandName,
  bandColor,
}: Props) {
  const insets = useSafeAreaInsets();
  const [selectedChakraId, setSelectedChakraId] = useState(() => (
    chakras.find(chakra => chakra.id === activePresetId)?.id
      ?? chakras.find(chakra => chakra.name === 'Heart')?.id
      ?? chakras[0]?.id
      ?? ''
  ));
  const [reduceMotion, setReduceMotion] = useState(false);
  const spectrum = useMemo(() => [...chakras].reverse(), [chakras]);
  const selectedChakra = chakras.find(chakra => chakra.id === selectedChakraId)
    ?? chakras[0]
    ?? null;
  const selectedSpectrumIndex = Math.max(
    0,
    spectrum.findIndex(chakra => chakra.id === selectedChakra?.id),
  );
  const selectionOffset = useRef(
    new Animated.Value(selectedSpectrumIndex * SPECTRUM_ROW_HEIGHT),
  ).current;

  useEffect(() => {
    if (chakras.some(chakra => chakra.id === activePresetId)) {
      setSelectedChakraId(activePresetId ?? '');
    }
  }, [activePresetId, chakras]);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (mounted) setReduceMotion(enabled);
      })
      .catch(() => {});

    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion,
    );

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const toValue = selectedSpectrumIndex * SPECTRUM_ROW_HEIGHT;
    selectionOffset.stopAnimation();

    if (reduceMotion) {
      selectionOffset.setValue(toValue);
      return;
    }

    Animated.spring(selectionOffset, {
      toValue,
      stiffness: 210,
      damping: 25,
      mass: 0.82,
      overshootClamping: false,
      restDisplacementThreshold: 0.25,
      restSpeedThreshold: 0.25,
      useNativeDriver: true,
    }).start();
  }, [reduceMotion, selectedSpectrumIndex, selectionOffset]);

  // Nothing on this tab is tuned yet, so Begin will play the highlighted
  // center. The console names it before the tap.
  const tunedHere = chakras.some(chakra => chakra.id === activePresetId)
    || Boolean(activePresetId?.startsWith('dosha-'));
  const upNext = !tunedHere && !toneIsPlaying ? selectedChakra : null;
  const handlePlayPress = () => {
    if (upNext) onBeginChakra(upNext);
    else onTogglePlay();
  };

  const selectChakra = (chakra: Chakra) => {
    setSelectedChakraId(chakra.id);
    onApplyChakra(chakra);
  };

  return (
    <AmbientVeil accent={bandColor} strength="light" active={toneIsPlaying} motionHz={beatHz}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 104 }]}
        showsVerticalScrollIndicator={false}
      >
        <EditorialHeader
          mode="ALIGN"
          title="Move through the spectrum"
          accent={bandColor}
        />

        <View style={styles.body}>
          <AmbientSurface accent={bandColor} style={styles.toneConsole}>
            <View style={styles.consoleTopRow}>
              <Text style={styles.consoleEyebrow}>CURRENT TONE</Text>
              <StatusStrip
                accent={bandColor}
                label={toneIsPlaying ? 'LISTENING' : 'READY'}
                detail={upNext ? upNext.name : bandName}
                active={toneIsPlaying}
                pulse={toneIsPlaying}
              />
            </View>

            <View style={styles.consoleMainRow}>
              <View style={styles.frequencyBlock}>
                <View style={styles.frequencyLine}>
                  <Text style={styles.frequencyValue}>{upNext ? CHAKRA_BEAT_HZ : beatHz}</Text>
                  <Text style={[styles.frequencyUnit, { color: bandColor }]}>Hz</Text>
                </View>
                <Text style={styles.frequencyCaption}>
                  {upNext
                    ? `Begin with ${upNext.name}, or choose a center below`
                    : octaveNote ?? (toneIsPlaying ? 'Your current tone is playing' : 'Choose a center below, then begin')}
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel={toneIsPlaying ? 'Stop chakra tone' : upNext ? `Play ${upNext.name} chakra tone` : 'Play chakra tone'}
                accessibilityState={{ disabled: toneIsLoading }}
                disabled={toneIsLoading}
                onPress={handlePlayPress}
                style={[
                  styles.playButton,
                  {
                    backgroundColor: toneIsPlaying ? '#F8F5FF' : bandColor,
                    shadowColor: bandColor,
                    opacity: toneIsLoading ? 0.68 : 1,
                  },
                ]}
              >
                {toneIsLoading ? (
                  <ActivityIndicator color="#0B0B1F" size="small" />
                ) : (
                  <>
                    <View style={toneIsPlaying ? styles.stopGlyph : styles.playGlyph} />
                    <Text style={styles.playButtonText}>{toneIsPlaying ? 'STOP' : 'BEGIN'}</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </AmbientSurface>

          <EditorialSection
            index="01"
            eyebrow="CHAKRA MAP"
            title="Seven centers, one listening path"
            subtitle="Tap any point to tune the tone and open its correspondences."
            accent={bandColor}
          />

          <AmbientSurface accent={bandColor} quiet style={styles.spectrumSurface}>
            <View style={styles.spectrumLine} pointerEvents="none" />
            {selectedChakra ? (
              <Animated.View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                pointerEvents="none"
                style={[
                  styles.spectrumSelection,
                  {
                    backgroundColor: selectedChakra.color + '14',
                    borderColor: selectedChakra.color + '4D',
                    shadowColor: selectedChakra.color,
                    transform: [{ translateY: selectionOffset }],
                  },
                ]}
              >
                <View
                  style={[
                    styles.selectionAccent,
                    { backgroundColor: selectedChakra.color },
                  ]}
                />
                <View
                  style={[
                    styles.selectionNodeRing,
                    { borderColor: selectedChakra.color + 'B8' },
                  ]}
                />
              </Animated.View>
            ) : null}
            {spectrum.map(chakra => {
              const selected = chakra.id === selectedChakra?.id;
              const active = chakra.id === activePresetId;

              return (
                <TouchableOpacity
                  key={chakra.id}
                  activeOpacity={0.76}
                  accessibilityRole="button"
                  accessibilityLabel={`${chakra.name} chakra, ${chakra.hz} hertz, ${chakra.location}`}
                  accessibilityHint="Tunes the tone and opens this center's details"
                  accessibilityState={{ selected }}
                  onPress={() => selectChakra(chakra)}
                  style={styles.spectrumRow}
                >
                  <View style={styles.nodeColumn}>
                    <View style={styles.nodeHalo}>
                      <ChakraSigil chakra={chakra} />
                    </View>
                  </View>

                  <View style={styles.spectrumCopy}>
                    <View style={styles.spectrumNameRow}>
                      <Text style={[styles.spectrumIndex, { color: chakra.color }]}>
                        {String(chakra.number).padStart(2, '0')}
                      </Text>
                      <Text style={styles.spectrumName} numberOfLines={1}>{chakra.name}</Text>
                      {active ? (
                        <View style={[styles.tunedPill, { borderColor: chakra.color + '66' }]}>
                          <Text style={[styles.tunedText, { color: chakra.color }]}>TUNED</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.spectrumMeta} numberOfLines={2}>
                      {chakra.sanskrit} · {chakra.location}
                    </Text>
                  </View>

                  <View style={styles.hzBlock}>
                    <Text style={[styles.hzValue, { color: chakra.color }]}>{chakra.hz}</Text>
                    <Text style={styles.hzUnit}>HZ</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </AmbientSurface>

          {selectedChakra ? (
            <AmbientSurface
              accent={selectedChakra.color}
              style={[styles.readingCard, { borderColor: selectedChakra.color + '55' }]}
            >
              <Text
                style={[styles.symbolWatermark, { color: selectedChakra.color + '18' }]}
                pointerEvents="none"
              >
                {selectedChakra.symbol}
              </Text>

              <View style={styles.readingTopRow}>
                <View style={[styles.symbolMedallion, { borderColor: selectedChakra.color + '70' }]}>
                  <Text style={[styles.symbol, { color: selectedChakra.color }]}>
                    {selectedChakra.symbol}
                  </Text>
                </View>
                <View style={styles.readingHeading}>
                  <Text style={[styles.readingEyebrow, { color: selectedChakra.color }]}>
                    CENTER {String(selectedChakra.number).padStart(2, '0')} · {selectedChakra.element.toUpperCase()}
                  </Text>
                  <Text style={styles.readingTitle}>{selectedChakra.name}</Text>
                  <Text style={styles.sanskritLine}>
                    {selectedChakra.sanskrit} · {selectedChakra.sanskritMeaning}
                  </Text>
                </View>
              </View>

              <View style={[styles.mantraPanel, { borderColor: selectedChakra.color + '38' }]}>
                <View>
                  <Text style={styles.microLabel}>AFFIRMATION</Text>
                  <Text style={[styles.affirmation, { color: selectedChakra.color }]}>
                    “{selectedChakra.affirmation}”
                  </Text>
                </View>
                <View style={styles.mantraRule} />
                <View style={styles.bijaColumn}>
                  <Text style={styles.microLabel}>BIJA</Text>
                  <Text style={[styles.bija, { color: selectedChakra.color }]}>
                    {selectedChakra.bija}
                  </Text>
                  <Text style={styles.pronunciation}>{selectedChakra.bijaPronunciation}</Text>
                </View>
              </View>

              <View style={styles.detailPair}>
                <View style={styles.detailColumn}>
                  <Text style={styles.microLabel}>ASSOCIATED WITH</Text>
                  <Text style={styles.detailValue}>{selectedChakra.governs}</Text>
                </View>
                <View style={styles.detailColumn}>
                  <Text style={styles.microLabel}>WHEN CONSTRICTED</Text>
                  <Text style={styles.detailValue}>{selectedChakra.blocked}</Text>
                </View>
              </View>

              <View style={styles.correspondenceGrid}>
                <View style={styles.correspondenceCell}>
                  <Text style={styles.microLabel}>LOCATION</Text>
                  <Text style={[styles.correspondenceValue, { color: selectedChakra.color }]}>
                    {selectedChakra.location}
                  </Text>
                </View>
                <View style={styles.correspondenceCell}>
                  <Text style={styles.microLabel}>PLANETARY</Text>
                  <Text style={[styles.correspondenceValue, { color: selectedChakra.color }]}>
                    {selectedChakra.planets}
                  </Text>
                </View>
                <View style={styles.correspondenceCell}>
                  <Text style={styles.microLabel}>GLAND</Text>
                  <Text style={[styles.correspondenceValue, { color: selectedChakra.color }]}>
                    {selectedChakra.gland}
                  </Text>
                </View>
              </View>

              <Text style={styles.contextNote}>
                These contemplative correspondences come from varied modern and traditional lineages; use them as a reflective map, not medical guidance.
              </Text>
            </AmbientSurface>
          ) : null}

          <View style={styles.exploreDivider} />

          <EditorialSection
            index="02"
            eyebrow="EXPLORE"
            title="Ayurvedic constitutions"
            accent={bandColor}
          />

          <View style={styles.doshaStack}>
            {doshas.map(dosha => {
              const active = activePresetId === `dosha-${dosha.id}`;
              const DoshaIcon = DOSHA_ICONS[dosha.id];

              return (
                <TouchableOpacity
                  key={dosha.id}
                  activeOpacity={0.78}
                  accessibilityRole="button"
                  accessibilityLabel={`${dosha.name} dosha, ${dosha.element}, balance at ${dosha.balanceHz} hertz`}
                  accessibilityHint="Applies this dosha balancing tone"
                  accessibilityState={{ selected: active }}
                  onPress={() => onApplyDosha(dosha)}
                  style={styles.doshaTouch}
                >
                  <AmbientSurface
                    accent={dosha.color}
                    quiet
                    style={[
                      styles.doshaCard,
                      active && { borderColor: dosha.color + '88' },
                    ]}
                  >
                    <View style={styles.doshaTopRow}>
                      <View
                        style={[
                          styles.doshaIcon,
                          {
                            borderColor: dosha.color + '66',
                            backgroundColor: dosha.color + '12',
                          },
                        ]}
                      >
                        <DoshaIcon size={25} weight="fill" color={dosha.color} />
                      </View>

                      <View style={styles.doshaHeading}>
                        <Text style={[styles.doshaEyebrow, { color: dosha.color }]}>
                          {dosha.element.toUpperCase()}
                        </Text>
                        <Text style={styles.doshaName}>{dosha.name}</Text>
                      </View>

                      <View style={[styles.doshaHz, { borderColor: dosha.color + '44' }]}>
                        <Text style={[styles.doshaHzValue, { color: dosha.color }]}>
                          {dosha.balanceHz}
                        </Text>
                        <Text style={styles.doshaHzUnit}>HZ</Text>
                      </View>
                    </View>

                    <Text style={styles.qualities}>{dosha.qualities}</Text>
                    <Text style={styles.doshaDescription}>{dosha.description}</Text>

                    <View style={styles.balanceRow}>
                      <Text style={styles.balanceLabel}>BALANCING PRACTICE</Text>
                      <Text style={[styles.balanceTechnique, { color: dosha.color }]}>
                        {dosha.balanceTechnique}  →
                      </Text>
                    </View>

                    {active ? (
                      <View style={[styles.activeDoshaRule, { backgroundColor: dosha.color }]} />
                    ) : null}
                  </AmbientSurface>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.footerNote}>
            Sound settings are for personal reflection and relaxation. Listen at a comfortable volume.
          </Text>
        </View>
      </ScrollView>
    </AmbientVeil>
  );
}

const styles = StyleSheet.create({
  scrollContent: { flexGrow: 1 },
  body: { paddingHorizontal: 20 },

  toneConsole: { padding: 16, marginBottom: 2 },
  consoleTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  consoleEyebrow: {
    color: '#A9A7B8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.64,
    flexShrink: 0,
  },
  consoleMainRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 17,
    gap: 14,
  },
  frequencyBlock: { flex: 1 },
  frequencyLine: { flexDirection: 'row', alignItems: 'baseline' },
  frequencyValue: {
    color: '#FCFAFF',
    fontFamily: 'CormorantGaramond_500Medium', fontVariant: ['lining-nums'],
    fontSize: 42,
    lineHeight: 42,
    letterSpacing: -0.6,
  },
  frequencyUnit: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2,
    marginLeft: 7,
  },
  frequencyCaption: { color: '#A6A4B4', fontSize: 11.5, lineHeight: 16, marginTop: 4 },
  playButton: {
    minWidth: 106,
    minHeight: 50,
    borderRadius: 18,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.25,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 7 },
    elevation: 4,
  },
  playButtonText: {
    color: '#0A0B1E',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.7,
  },
  playGlyph: {
    width: 0,
    height: 0,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderLeftWidth: 8,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: '#0A0B1E',
    marginRight: 9,
  },
  stopGlyph: {
    width: 9,
    height: 9,
    borderRadius: 2,
    backgroundColor: '#0A0B1E',
    marginRight: 9,
  },

  spectrumSurface: {
    paddingVertical: SPECTRUM_PADDING_VERTICAL,
    paddingHorizontal: 10,
  },
  spectrumLine: {
    position: 'absolute',
    top: SPECTRUM_PADDING_VERTICAL + SPECTRUM_ROW_HEIGHT / 2,
    bottom: SPECTRUM_PADDING_VERTICAL + SPECTRUM_ROW_HEIGHT / 2,
    left: 37,
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  spectrumSelection: {
    position: 'absolute',
    top: SPECTRUM_PADDING_VERTICAL + 2,
    left: 10,
    right: 10,
    height: SPECTRUM_ROW_HEIGHT - 4,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOpacity: 0.17,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
  },
  selectionAccent: {
    position: 'absolute',
    left: 0,
    top: 15,
    bottom: 15,
    width: 2,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
  selectionNodeRing: {
    position: 'absolute',
    left: 12,
    top: (SPECTRUM_ROW_HEIGHT - 34) / 2,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
  },
  spectrumRow: {
    zIndex: 1,
    height: SPECTRUM_ROW_HEIGHT,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  nodeColumn: { width: 34, alignItems: 'center', marginRight: 10 },
  nodeHalo: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: 'rgba(11,12,31,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.38,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 0 },
  },
  spectrumCopy: { flex: 1, minWidth: 0 },
  spectrumNameRow: { flexDirection: 'row', alignItems: 'center' },
  spectrumIndex: { fontSize: 10, fontWeight: '900', letterSpacing: 0.84, marginRight: 8 },
  spectrumName: { color: '#F8F6FC', fontSize: 15, fontWeight: '600', flexShrink: 1 },
  spectrumMeta: { color: '#A3A1B4', fontSize: 11.5, marginTop: 4 },
  tunedPill: {
    marginLeft: 8,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  tunedText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.84 },
  hzBlock: { minWidth: 44, alignItems: 'flex-end', marginLeft: 8 },
  hzValue: {
    fontFamily: 'CormorantGaramond_500Medium', fontVariant: ['lining-nums'],
    fontSize: 18,
    lineHeight: 19,
  },
  hzUnit: { color: '#A4A2B3', fontSize: 10, fontWeight: '800', letterSpacing: 0.84 },

  readingCard: { marginTop: 14, padding: 19 },
  symbolWatermark: {
    position: 'absolute',
    right: -16,
    top: 40,
    fontSize: 148,
    lineHeight: 160,
    fontWeight: '600',
  },
  readingTopRow: { flexDirection: 'row', alignItems: 'center' },
  symbolMedallion: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.045)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  symbol: { fontSize: 29, lineHeight: 34, fontWeight: '500' },
  readingHeading: { flex: 1 },
  readingEyebrow: { fontSize: 10, fontWeight: '900', letterSpacing: 1.19 },
  readingTitle: {
    color: '#FCFAFF',
    fontFamily: 'CormorantGaramond_500Medium', fontVariant: ['lining-nums'],
    fontSize: 30,
    lineHeight: 31,
    marginTop: 3,
  },
  sanskritLine: {
    color: '#B1AFBE',
    fontFamily: 'CormorantGaramond_500Medium_Italic', fontVariant: ['lining-nums'],
    fontSize: 13,
    marginTop: 2,
  },
  mantraPanel: {
    borderWidth: 1,
    borderRadius: 19,
    backgroundColor: 'rgba(8,9,25,0.31)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    paddingVertical: 13,
    marginTop: 18,
  },
  microLabel: { color: '#A4A2B3', fontSize: 10, fontWeight: '900', letterSpacing: 1.05 },
  affirmation: {
    fontFamily: 'CormorantGaramond_500Medium_Italic', fontVariant: ['lining-nums'],
    fontSize: 23,
    lineHeight: 26,
    marginTop: 3,
  },
  mantraRule: { width: 1, height: 38, backgroundColor: 'rgba(255,255,255,0.11)' },
  bijaColumn: { alignItems: 'flex-end' },
  bija: { fontFamily: 'Cinzel_700Bold', fontSize: 16, letterSpacing: 2.5, marginTop: 2 },
  pronunciation: {
    color: '#9F9DAF',
    fontFamily: 'CormorantGaramond_500Medium_Italic', fontVariant: ['lining-nums'],
    fontSize: 13,
    marginTop: 1,
  },
  detailPair: { flexDirection: 'row', gap: 16, marginTop: 17 },
  detailColumn: { flex: 1 },
  detailValue: { color: '#C8C5D1', fontSize: 11.5, lineHeight: 17, marginTop: 5 },
  correspondenceGrid: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.09)',
    marginTop: 17,
    paddingTop: 14,
    gap: 12,
  },
  correspondenceCell: { flex: 1 },
  correspondenceValue: { fontSize: 11.5, lineHeight: 16, fontWeight: '600', marginTop: 4 },
  contextNote: { color: '#A4A2B3', fontSize: 10, lineHeight: 14, marginTop: 17 },

  exploreDivider: {
    width: 1,
    height: 36,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignSelf: 'center',
    marginTop: 28,
    marginBottom: -10,
  },
  doshaStack: { gap: 11 },
  doshaTouch: { borderRadius: 26 },
  doshaCard: { padding: 17 },
  doshaTopRow: { flexDirection: 'row', alignItems: 'center' },
  doshaIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  doshaHeading: { flex: 1 },
  doshaEyebrow: { fontSize: 10, fontWeight: '900', letterSpacing: 1.12 },
  doshaName: {
    color: '#FAF8FF',
    fontFamily: 'CormorantGaramond_500Medium', fontVariant: ['lining-nums'],
    fontSize: 25,
    lineHeight: 27,
    marginTop: 1,
  },
  doshaHz: {
    minWidth: 56,
    minHeight: 44,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(8,9,25,0.31)',
  },
  doshaHzValue: { fontSize: 14, fontWeight: '800', letterSpacing: 0.3 },
  doshaHzUnit: { color: '#A4A2B3', fontSize: 10, fontWeight: '900', letterSpacing: 0.84 },
  qualities: { color: '#A4A2B2', fontSize: 11.5, letterSpacing: 0.5, marginTop: 13 },
  doshaDescription: { color: '#C0BECA', fontSize: 11, lineHeight: 17, marginTop: 7 },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    marginTop: 13,
    paddingTop: 12,
    gap: 10,
  },
  balanceLabel: { color: '#A4A2B3', fontSize: 10, fontWeight: '900', letterSpacing: 0.91 },
  balanceTechnique: { fontSize: 11.5, fontWeight: '700', textAlign: 'right', flexShrink: 1 },
  activeDoshaRule: { height: 2, borderRadius: 1, marginTop: 13 },
  footerNote: {
    color: '#A4A2B3',
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    paddingHorizontal: 22,
    marginTop: 23,
  },
});
