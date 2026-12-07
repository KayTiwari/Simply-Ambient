// Visual primitives for the More section. They deliberately do more than
// tint controls: the shell creates atmosphere, cards establish depth, and
// actions/empty states carry the same tactile language across very different
// wellness tools.

import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ViewStyle,
} from 'react-native';
import { AmbientVeil } from './AmbientUI';
import { CLEAR_BORDER, CLEAR_FILL } from './Panels';

// One background system for every screen: the More section rides the same
// veil the main tabs use, so the aurora, the interference field, the corner
// ripples, and the accent crossfade behave identically app-wide.
export function AmbientPageShell({
  accent,
  children,
  rippleActive = false,
}: {
  accent: string;
  children: React.ReactNode;
  // True while sound is audibly playing from this page; wakes the veil.
  rippleActive?: boolean;
}) {
  return (
    <AmbientVeil accent={accent} strength="light" active={rippleActive}>
      {children}
    </AmbientVeil>
  );
}

export function GlowCard({
  accent,
  style,
  children,
  quiet = false,
}: {
  accent: string;
  style?: ViewStyle | ViewStyle[];
  children: React.ReactNode;
  quiet?: boolean;
}) {
  return (
    <View style={[styles.glowCard, !quiet && { borderColor: accent + '3D' }, style]}>
      {children}
    </View>
  );
}

export function EmptyStateCard({
  glyph,
  accent,
  line,
  hint,
}: {
  glyph: string;
  accent: string;
  line: string;
  hint?: string;
}) {
  return (
    <View style={styles.emptyCard}>
      <View style={[styles.emptyGlyphWrap, { borderColor: accent + '44', backgroundColor: accent + '14' }]}>
        <Text style={[styles.emptyGlyph, { color: accent }]}>{glyph}</Text>
      </View>
      <Text style={styles.emptyLine}>{line}</Text>
      {hint ? <Text style={styles.emptyHint}>{hint}</Text> : null}
    </View>
  );
}

export function ActionPill({
  label,
  accent,
  kind = 'primary',
  onPress,
  disabled = false,
}: {
  label: string;
  accent: string;
  kind?: 'primary' | 'ghost';
  onPress: () => void;
  disabled?: boolean;
}) {
  const primary = kind === 'primary';
  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        styles.pill,
        primary
          ? { backgroundColor: accent, borderColor: accent, shadowColor: accent }
          : { borderColor: 'rgba(255,255,255,0.20)', backgroundColor: 'rgba(255,255,255,0.035)' },
        disabled && styles.disabled,
      ]}
    >
      {primary ? <View style={styles.pillSheen} pointerEvents="none" /> : null}
      <Text
        numberOfLines={1}
        style={[styles.pillText, primary ? styles.pillTextPrimary : styles.pillTextGhost]}
      >
        {label}
      </Text>
      <Text style={[styles.pillArrow, primary ? styles.pillTextPrimary : styles.pillTextGhost]}>→</Text>
    </TouchableOpacity>
  );
}

export function PromptChip({
  label,
  accent,
  onPress,
}: {
  label: string;
  accent: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Start with: ${label}`}
      style={[styles.chip, { borderColor: accent + '4D', backgroundColor: accent + '13' }]}
    >
      <View style={[styles.chipDot, { backgroundColor: accent }]} />
      <Text style={styles.chipText}>{label}</Text>
    </TouchableOpacity>
  );
}

export function MoreSectionGroup({
  eyebrow,
  title,
  subtitle,
  accent,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  accent: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.sectionGroup}>
      <View style={styles.sectionHeadingRow}>
        <View style={[styles.sectionMarker, { backgroundColor: accent }]} />
        <Text style={[styles.sectionEyebrow, { color: accent }]}>{eyebrow}</Text>
      </View>
      <Text style={styles.sectionTitle}>{title}</Text>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      <View style={styles.sectionChildren}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  glowCard: {
    borderRadius: 26,
    borderWidth: 1,
    borderColor: CLEAR_BORDER,
    backgroundColor: CLEAR_FILL,
    overflow: 'hidden',
  },

  emptyCard: {
    alignItems: 'center',
    paddingVertical: 30, paddingHorizontal: 24,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: CLEAR_BORDER,
    backgroundColor: CLEAR_FILL,
    overflow: 'hidden',
  },
  emptyGlyphWrap: {
    width: 54, height: 54, borderRadius: 27,
    borderWidth: 1, alignItems: 'center', justifyContent: 'center',
    marginBottom: 14,
  },
  emptyGlyph: { fontSize: 24 },
  emptyLine: {
    color: '#F7F4FF', fontSize: 16, fontWeight: '600',
    textAlign: 'center', lineHeight: 22,
  },
  emptyHint: {
    color: '#AAAABE', fontSize: 12.5, textAlign: 'center',
    lineHeight: 19, marginTop: 7, maxWidth: 280,
  },

  pill: {
    minHeight: 48,
    minWidth: 125,
    flexShrink: 1,
    paddingVertical: 12, paddingHorizontal: 9,
    borderRadius: 18, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden',
    shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 6 },
  },
  pillSheen: {
    position: 'absolute', left: 1, right: 1, top: 1, height: '47%',
    borderTopLeftRadius: 17, borderTopRightRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  pillText: { fontSize: 13, fontWeight: '700', letterSpacing: 0 },
  pillTextPrimary: { color: '#0B0B1F' },
  pillTextGhost: { color: '#DAD8E6' },
  pillArrow: { fontSize: 14, marginLeft: 5, marginTop: -1 },
  disabled: { opacity: 0.38, shadowOpacity: 0 },

  chip: {
    minHeight: 44,
    paddingVertical: 11, paddingHorizontal: 13,
    borderRadius: 14, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center',
  },
  chipDot: { width: 4, height: 4, borderRadius: 2, marginRight: 8, opacity: 0.8 },
  chipText: { color: '#D8D6E2', fontSize: 12, lineHeight: 17 },

  sectionGroup: { marginTop: 30 },
  sectionHeadingRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  sectionMarker: { width: 18, height: 2, borderRadius: 1, marginRight: 9 },
  sectionEyebrow: { fontSize: 9.5, fontWeight: '800', letterSpacing: 2.3 },
  sectionTitle: {
    color: '#FAF8FF', fontFamily: 'CormorantGaramond_500Medium',
    fontSize: 25, lineHeight: 29, letterSpacing: 0.3,
  },
  sectionSubtitle: { color: '#A0A1B6', fontSize: 11.5, lineHeight: 17, marginTop: 2 },
  sectionChildren: { marginTop: 13 },
});
