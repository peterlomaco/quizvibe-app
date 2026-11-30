import React, { useEffect, useState } from 'react';
import { Animated, Dimensions, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable, TouchableOpacity } from '@/src/components/haptic';
import { CodeKeyboard } from './CodeKeyboard';
import { GoldCtaButton } from './GoldCtaButton';
import { BrandUi, Colors, FontSize, FontWeight, Radius, Spacing } from '../theme';
import { usePlayerNameDraft } from '../hooks/usePlayerNameDraft';
import {
  getPlayerNameDigits,
  getPlayerNameLetters,
  normalizePlayerName,
  PLAYER_NAME_MAX_DIGITS,
  PLAYER_NAME_MAX_LETTERS,
} from '../utils/playerName';

/**
 * Focused Input View (Peter 2026-11-30, Phase 1: PlayerName).
 *
 * Ett formulär visar bara värden; tapp på ett fält öppnar den här vyn med
 * ETT stort fält, dess etikett, rätt tangentbord och Confirm. Confirm
 * skickar det normaliserade värdet till anroparen; Back/Cancel kastar
 * utkastet och formulärets bekräftade värde är orört.
 *
 * Renderas som en ogenomskinlig absolut View INUTI anroparens befintliga
 * <Modal> (samma mönster som year-pickern) — aldrig en egen Modal, eftersom
 * iOS sväljer en andra presenterad Modal. Monteras/avmonteras synkront och
 * utan animation så formuläret aldrig blinkar fram under övergången.
 *
 * Montera med en ny `key` varje gång vyn öppnas: utkast, fel och
 * tangentbordsläge seedas då alltid färskt.
 *
 * Fältet är rena Text-rutor (inga TextInputs) som drivs av CodeKeyboard —
 * systemtangentbordet kan alltså aldrig dyka upp och inget fokus behöver
 * flyttas mellan dolda inputs.
 */
interface Props {
  label: string;
  initialValue: string;
  /** Lokal validering av det normaliserade värdet. Returnera ett felmeddelande
   *  för att stanna kvar i vyn, eller null för att släppa igenom. */
  validate?: (value: string) => string | null;
  onConfirm: (value: string) => void;
  onCancel: () => void;
  confirmLabel?: string;
}

const SCREEN_H = Dimensions.get('window').height;
const COMPACT = SCREEN_H < 700;
const FIELD_H = COMPACT ? 60 : 72;
const FIELD_FONT = COMPACT ? 26 : 30;

function Caret() {
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0, duration: 450, delay: 350, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[styles.caret, { opacity }]} />;
}

export function FocusedInputView({
  label,
  initialValue,
  validate,
  onConfirm,
  onCancel,
  confirmLabel = 'Confirm',
}: Props) {
  const insets = useSafeAreaInsets();
  const { draft, mode, hasLetters, pressKey, backspace, selectMode, toggleMode } =
    usePlayerNameDraft(initialValue);
  const [error, setError] = useState<string | null>(null);

  const letters = getPlayerNameLetters(draft);
  const digits = getPlayerNameDigits(draft);
  const normalized = normalizePlayerName(draft.trim());

  const handleKey = (char: string) => {
    setError(null);
    pressKey(char);
  };
  const handleBackspace = () => {
    setError(null);
    backspace();
  };

  const handleConfirm = () => {
    if (!hasLetters) return;
    const message = validate?.(normalized) ?? null;
    if (message) {
      setError(message);
      return;
    }
    onConfirm(normalized);
  };

  const renderBox = (field: 'letter' | 'digit') => {
    const value = field === 'letter' ? letters : digits;
    const active = mode === field;
    const locked = field === 'digit' && !hasLetters;
    return (
      <Pressable
        style={[
          styles.box,
          field === 'letter' ? styles.boxLetters : styles.boxDigits,
          active && styles.boxActive,
          locked && styles.boxLocked,
        ]}
        onPress={() => selectMode(field)}
        disabled={locked}
        accessibilityRole="button"
        accessibilityLabel={field === 'letter' ? 'Name letters' : 'Name digits'}
        accessibilityState={{ selected: active, disabled: locked }}
      >
        <View style={styles.boxInner}>
          <Text
            style={[styles.boxText, !value && styles.boxPlaceholder]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {value || (field === 'letter' ? 'Name' : '1234')}
          </Text>
          {active && <Caret />}
        </View>
      </Pressable>
    );
  };

  return (
    <View
      style={[
        styles.root,
        { paddingTop: insets.top + Spacing.sm, paddingBottom: Math.max(insets.bottom, Spacing.md) },
      ]}
    >
      <TouchableOpacity onPress={onCancel} style={styles.backBtn} hitSlop={10}>
        <Text style={styles.backText}>← Back</Text>
      </TouchableOpacity>

      <View style={styles.top}>
        <Text style={styles.label}>{label}</Text>
        <View style={styles.fieldRow}>
          {renderBox('letter')}
          <Text style={styles.separator}>–</Text>
          {renderBox('digit')}
        </View>
        <Text style={[styles.helper, !!error && styles.helperError]} numberOfLines={2}>
          {error
            ? `✗ ${error}`
            : `1–${PLAYER_NAME_MAX_LETTERS} letters, then up to ${PLAYER_NAME_MAX_DIGITS} digits`}
        </Text>
      </View>

      {/* Tomrum tar upp skillnaden mellan skärmhöjder, så tangentbord och
          Confirm alltid sitter längst ned och inget behöver scrollas. */}
      <View style={styles.spacer} />

      <CodeKeyboard
        mode={mode}
        letterCharset="ABCDEFGHIJKLMNOPQRSTUVWXYZ"
        onPress={handleKey}
        onBackspace={handleBackspace}
        onModeToggle={toggleMode}
        modeToggleDisabled={mode === 'letter' && !hasLetters}
      />

      <View style={styles.actions}>
        <GoldCtaButton label={confirmLabel} onPress={handleConfirm} locked={!hasLetters} />
        <TouchableOpacity onPress={onCancel} style={styles.cancelBtn}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    // Ogenomskinlig — formuläret under får aldrig synas.
    backgroundColor: Colors.card,
    paddingHorizontal: COMPACT ? Spacing.md : Spacing.xl,
  },
  backBtn: { alignSelf: 'flex-start', paddingVertical: Spacing.xs },
  backText: { fontSize: FontSize.md, color: Colors.textSecondary },
  top: { marginTop: COMPACT ? Spacing.md : Spacing.xl, gap: Spacing.md },
  label: {
    fontSize: COMPACT ? 22 : 26,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  box: {
    height: FIELD_H,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#141C2B',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  boxLetters: { flexGrow: 3, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  boxDigits: { flexGrow: 2, flexShrink: 1, flexBasis: 0, minWidth: 96 },
  boxActive: { borderColor: Colors.warning, backgroundColor: BrandUi.selectedFill },
  boxLocked: { opacity: 0.45 },
  boxInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  boxText: {
    fontSize: FIELD_FONT,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  boxPlaceholder: { color: 'rgba(255,255,255,0.3)' },
  caret: {
    width: 2,
    height: FIELD_FONT + 2,
    marginLeft: 2,
    backgroundColor: Colors.warning,
    borderRadius: 1,
  },
  separator: {
    fontSize: FontSize.xl,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.35)',
  },
  helper: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    minHeight: 36,
  },
  helperError: { color: Colors.error },
  spacer: { flex: 1, minHeight: Spacing.sm },
  actions: { marginTop: Spacing.md, gap: Spacing.xs },
  cancelBtn: { alignItems: 'center', paddingVertical: COMPACT ? Spacing.sm : Spacing.md },
  cancelText: { fontSize: FontSize.md, color: Colors.textSecondary },
});
