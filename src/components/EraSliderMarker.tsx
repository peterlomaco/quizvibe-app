import type { MarkerProps } from '@ptomasroos/react-native-multi-slider';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors } from '../theme';

// Custom MultiSlider markers för Game Era-slidern. Solid-guld cirklar
// med − (vänster) / + (höger) som visuell signal: dra utåt för att
// förlänga intervallet, inåt för att förkorta. Växer vid drag (pressed)
// så användaren ser feedback.
// MultiSlider lyssnar på touch i en inre vy som är exakt lika hög som
// markören vi returnerar (bredden sträcks till lib:ns 48 pt). En 24 pt-
// cirkel gav alltså bara 48 × 24 pt att träffa. hitPad gör markören 64 pt
// hög (transparent, cirkeln centrerad) → 48 × 64 pt touch-yta utan visuell
// skillnad. Matchar markerContainerStyle { height: 64, marginTop: -8 } i
// Lobby/Profile. Fast höjd = touch-ytan ändras inte när tummen växer vid drag.
export const ERA_THUMB_HIT_HEIGHT = 64;

const styles = StyleSheet.create({
  hitPad: {
    height: ERA_THUMB_HIT_HEIGHT,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  thumb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.warning,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbPressed: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  sign: {
    fontSize: 18,
    fontWeight: '900',
    color: Colors.background,
    // includeFontPadding: false drar bort Android:s extra glyph-padding så
    // tecknet centreras korrekt vertikalt; lineHeight matchar fontSize av
    // samma anledning.
    lineHeight: 18,
    textAlign: 'center',
    includeFontPadding: false,
  },
  signPressed: {
    fontSize: 22,
    lineHeight: 22,
  },
  // Profile v2: mindre tumme (20 pt) så den sitter tätare på linjen och inte
  // dominerar sektionen. Lobby kör fortfarande 24 pt-varianten.
  thumbCompact: { width: 20, height: 20, borderRadius: 10 },
  thumbCompactPressed: { width: 24, height: 24, borderRadius: 12 },
  signCompact: { fontSize: 15, lineHeight: 15 },
  signCompactPressed: { fontSize: 18, lineHeight: 18 },
});

export function EraMarkerMinus({ pressed }: MarkerProps) {
  return (
    <View style={styles.hitPad}>
      <View style={[styles.thumb, pressed && styles.thumbPressed]}>
        <Text style={[styles.sign, pressed && styles.signPressed]}>−</Text>
      </View>
    </View>
  );
}

export function EraMarkerPlus({ pressed }: MarkerProps) {
  return (
    <View style={styles.hitPad}>
      <View style={[styles.thumb, pressed && styles.thumbPressed]}>
        <Text style={[styles.sign, pressed && styles.signPressed]}>+</Text>
      </View>
    </View>
  );
}

export function EraMarkerMinusCompact({ pressed }: MarkerProps) {
  return (
    <View style={styles.hitPad}>
      <View style={[styles.thumb, styles.thumbCompact, pressed && styles.thumbCompactPressed]}>
        <Text style={[styles.sign, styles.signCompact, pressed && styles.signCompactPressed]}>−</Text>
      </View>
    </View>
  );
}

export function EraMarkerPlusCompact({ pressed }: MarkerProps) {
  return (
    <View style={styles.hitPad}>
      <View style={[styles.thumb, styles.thumbCompact, pressed && styles.thumbCompactPressed]}>
        <Text style={[styles.sign, styles.signCompact, pressed && styles.signCompactPressed]}>+</Text>
      </View>
    </View>
  );
}
