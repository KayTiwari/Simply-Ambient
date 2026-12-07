// Panels by role. One opaque navy card used to hold everything on a screen.
// These let reading content sit open on the page and give controls a clear
// pane, so the page's own color comes through and the screen keeps its calm.
//
//   reading  -> HairlinePlate  (no box, a rule above and below)
//   controls -> ClearPanel     (clear glass, soft corners, like the
//                               Quick Start cards)
//
// Every tab uses the clear pane now: AmbientSurface, the More cards and the
// hub tiles all read CLEAR_FILL and CLEAR_BORDER from here, so the glass
// stays one material across the app.

import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

export const CLEAR_FILL = 'rgba(14,15,34,0.4)';
export const CLEAR_BORDER = 'rgba(255,255,255,0.13)';

export function HairlinePlate({
  accent,
  children,
  style,
}: {
  accent: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.plate, { borderTopColor: accent + '99' }, style]}>
      {children}
    </View>
  );
}

export function ClearPanel({
  accent,
  children,
  style,
}: {
  // Tints the border a little toward the screen's accent.
  accent?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.clear, accent ? { borderColor: accent + '3D' } : null, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  plate: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.14)',
    paddingVertical: 15,
  },
  // A light smoke under the clear fill keeps small labels readable where the
  // page glow is brightest, near the top of a screen while a tone plays.
  clear: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: CLEAR_BORDER,
    backgroundColor: CLEAR_FILL,
    overflow: 'hidden',
  },
});
