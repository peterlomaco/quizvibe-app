import React, { useEffect, useState } from 'react';
import {
  Animated,
  Dimensions,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable, TouchableOpacity } from '@/src/components/haptic';
import { CodeKeyboard } from './CodeKeyboard';
import { EyeIcon } from './EyeIcon';
import { GoldCtaButton } from './GoldCtaButton';
import { BrandUi, Colors, FontSize, FontWeight, Radius, Spacing } from '../theme';
import { usePlayerNameDraft } from '../hooks/usePlayerNameDraft';
import { useRoomCodeDraft } from '../hooks/useRoomCodeDraft';
import { PasteCodeButton } from './PasteCodeButton';
import {
  ROOM_CODE_DIGITS,
  ROOM_CODE_LEADING_LETTERS,
  ROOM_CODE_LENGTH,
} from '../utils/roomCode';
import {
  getPlayerNameDigits,
  getPlayerNameLetters,
  normalizePlayerName,
  PLAYER_NAME_MAX_DIGITS,
  PLAYER_NAME_MAX_LETTERS,
} from '../utils/playerName';

/**
 * Focused Input View (Peter 2026-11-30).
 *
 * Ett formulär visar bara värden; tapp på ett fält öppnar den här vyn med
 * ETT stort fält, dess etikett, rätt tangentbord och Confirm. Confirm
 * skickar värdet till anroparen; Back/Cancel kastar utkastet och
 * formulärets bekräftade värde är orört.
 *
 * Två sorter:
 *   • 'playerName' — [Bokstäver] – [Siffror] som rena Text-rutor drivna av
 *     QuizVibe:s CodeKeyboard (inga TextInputs, systemtangentbordet kan
 *     aldrig dyka upp). Värdet normaliseras (normalizePlayerName).
 *   • 'text' — en vanlig TextInput med systemtangentbordet (e-post,
 *     lösenord). Props skickas igenom oförändrade; `secure` ger maskering +
 *     samma öga-växel som formuläret (styrd av anroparen så båda vyerna
 *     visar samma läge). Värdet returneras orört — trimmas aldrig.
 *
 * Renderas som en ogenomskinlig absolut View inuti anroparens befintliga
 * <Modal> — aldrig en egen Modal (iOS sväljer en andra presenterad Modal).
 * Monteras/avmonteras synkront utan animation så formuläret aldrig blinkar
 * fram. Systemtangentbordets höjd hanteras här (Keyboard-events) i stället
 * för av anroparens KeyboardAvoidingView, så Confirm alltid sitter ovanför
 * tangentbordet utan scroll.
 *
 * Montera med en ny `key` varje gång vyn öppnas: utkast, fel och
 * tangentbordsläge seedas då alltid färskt.
 */
interface BaseProps {
  label: string;
  initialValue: string;
  /** Lokal validering. Returnera ett felmeddelande för att stanna kvar i
   *  vyn, eller null för att släppa igenom. */
  validate?: (value: string) => string | null;
  onConfirm: (value: string) => void;
  onCancel: () => void;
  confirmLabel?: string;
}

interface PlayerNameProps extends BaseProps {
  kind?: 'playerName';
}

interface TextProps extends BaseProps {
  kind: 'text';
  placeholder?: string;
  helperText?: string;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect?: boolean;
  maxLength?: number;
  /** Lösenord: maskering + öga-växel. */
  secure?: boolean;
  showSecure?: boolean;
  onToggleShowSecure?: () => void;
}

interface RoomCodeProps extends BaseProps {
  kind: 'roomCode';
}

type Props = PlayerNameProps | TextProps | RoomCodeProps;

const SCREEN_H = Dimensions.get('window').height;
const COMPACT = SCREEN_H < 700;
const VERY_COMPACT = SCREEN_H < 600;
// Text-fältets höjd. Namnfälten ligger staplade (två rader) och är därför
// något lägre så tangentbord + Confirm ryms utan scroll även på iPhone SE.
const FIELD_H = COMPACT ? 60 : 72;
const NAME_FIELD_H = VERY_COMPACT ? 48 : COMPACT ? 54 : 64;
const FIELD_FONT = VERY_COMPACT ? 22 : COMPACT ? 24 : 28;
const TEXT_FONT = COMPACT ? 20 : 22;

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

/** Systemtangentbordets höjd (0 när det är nere). */
function useSystemKeyboardHeight(active: boolean) {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (!active) return;
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener(hideEvt, () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [active]);
  return height;
}

export function FocusedInputView(props: Props) {
  const { label, initialValue, validate, onConfirm, onCancel, confirmLabel = 'Confirm' } = props;
  const isText = props.kind === 'text';
  const isCode = props.kind === 'roomCode';
  const isName = !isText && !isCode;
  const insets = useSafeAreaInsets();
  const kbHeight = useSystemKeyboardHeight(isText);

  // Alla utkast hålls alltid (hooks får inte vara villkorade); bara det
  // som hör till `kind` används.
  const name = usePlayerNameDraft(isName ? initialValue : '');
  const code = useRoomCodeDraft(isCode ? initialValue : '');
  const [textDraft, setTextDraft] = useState(isText ? initialValue : '');
  const [error, setError] = useState<string | null>(null);

  const value = isText ? textDraft : isCode ? code.draft : normalizePlayerName(name.draft.trim());
  const canConfirm = isText ? textDraft.trim().length > 0 : isCode ? code.complete : name.hasLetters;

  const handleCodeKey = (char: string) => {
    setError(null);
    if (code.pressKey(char) === 'blocked') {
      setError('Combination not compliant — please re-enter');
    }
  };

  const renderCodeCells = () => (
    <View style={styles.codeRow}>
      {Array.from({ length: ROOM_CODE_LENGTH }, (_, i) => {
        const ch = code.draft[i] ?? '';
        const active = !code.complete && i === code.activeIndex;
        return (
          <React.Fragment key={i}>
            <View
              style={[
                styles.codeCell,
                !!ch && styles.codeCellFilled,
                active && styles.boxActive,
              ]}
            >
              <View style={styles.boxInner}>
                <Text style={styles.codeCellText}>{ch}</Text>
                {active && <Caret />}
              </View>
            </View>
            {(i === ROOM_CODE_LEADING_LETTERS - 1 ||
              i === ROOM_CODE_LEADING_LETTERS + ROOM_CODE_DIGITS - 1) && (
              <Text style={styles.codeDash}>–</Text>
            )}
          </React.Fragment>
        );
      })}
    </View>
  );

  const handleConfirm = () => {
    if (!canConfirm) return;
    const message = validate?.(value) ?? null;
    if (message) {
      setError(message);
      return;
    }
    onConfirm(value);
  };

  const renderNameBox = (field: 'letter' | 'digit') => {
    const shown = field === 'letter' ? getPlayerNameLetters(name.draft) : getPlayerNameDigits(name.draft);
    const active = name.mode === field;
    const locked = field === 'digit' && !name.hasLetters;
    return (
      <Pressable
        style={[
          styles.box,
          styles.nameBox,
          field === 'letter' ? styles.boxLetters : styles.boxDigits,
          active && styles.boxActive,
          locked && styles.boxLocked,
        ]}
        onPress={() => name.selectMode(field)}
        disabled={locked}
        accessibilityRole="button"
        accessibilityLabel={field === 'letter' ? 'Name letters' : 'Name digits'}
        accessibilityState={{ selected: active, disabled: locked }}
      >
        <View style={styles.boxInner}>
          <Text
            style={[styles.boxText, !shown && styles.boxPlaceholder]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {shown || (field === 'letter' ? 'Name' : '1234')}
          </Text>
          {active && <Caret />}
        </View>
      </Pressable>
    );
  };

  // Namn: sifferregeln står under sifferfältet, så hjälpraden används bara
  // för fel.
  const helper = isText ? props.helperText ?? '' : '';

  // Med systemtangentbordet uppe ligger vyns underkant på tangentbordet.
  const bottomPad = isText && kbHeight > 0 ? kbHeight + Spacing.sm : Math.max(insets.bottom, Spacing.md);

  return (
    <View style={[styles.root, { paddingTop: insets.top + Spacing.sm, paddingBottom: bottomPad }]}>
      <TouchableOpacity onPress={onCancel} style={styles.backBtn} hitSlop={10}>
        <Text style={styles.backText}>← Back</Text>
      </TouchableOpacity>

      <View style={styles.top}>
        <Text style={styles.label}>{label}</Text>
        {props.kind === 'text' ? (
          <View style={[styles.box, styles.boxActive, styles.textBox]}>
            <TextInput
              style={styles.textInput}
              value={textDraft}
              onChangeText={(t) => {
                setError(null);
                setTextDraft(t);
              }}
              placeholder={props.placeholder}
              placeholderTextColor="rgba(255,255,255,0.3)"
              keyboardType={props.keyboardType}
              autoCapitalize={props.autoCapitalize}
              autoCorrect={props.autoCorrect}
              maxLength={props.maxLength}
              secureTextEntry={!!props.secure && !props.showSecure}
              autoFocus
              returnKeyType="done"
              submitBehavior="submit"
              onSubmitEditing={handleConfirm}
              selectionColor={Colors.warning}
            />
            {props.secure && props.onToggleShowSecure && (
              <TouchableOpacity
                onPress={props.onToggleShowSecure}
                hitSlop={10}
                accessibilityLabel={props.showSecure ? 'Hide password' : 'Show password'}
              >
                <EyeIcon off={!!props.showSecure} />
              </TouchableOpacity>
            )}
          </View>
        ) : isCode ? (
          <View style={styles.codeGroup}>
            {renderCodeCells()}
            <View style={styles.pasteRow}>
              <PasteCodeButton
                onText={(t) => {
                  setError(null);
                  if (!code.paste(t)) setError('The clipboard doesn’t contain a valid room code');
                }}
              />
            </View>
          </View>
        ) : (
          // Bokstäver och siffror på var sin rad (Peter 2026-11-30), med
          // sifferregeln direkt under sifferfältet.
          <View style={styles.fieldStack}>
            <View style={styles.digitsGroup}>
              {renderNameBox('letter')}
              <Text style={styles.fieldHint}>1–{PLAYER_NAME_MAX_LETTERS} letters</Text>
            </View>
            <View style={styles.digitsGroup}>
              {renderNameBox('digit')}
              <Text style={styles.fieldHint}>Between 0–{PLAYER_NAME_MAX_DIGITS} digits</Text>
            </View>
          </View>
        )}
        <Text style={[styles.helper, !!error && styles.helperError]} numberOfLines={2}>
          {error ? `✗ ${error}` : helper}
        </Text>
      </View>

      {isText ? (
        // Systemtangentbordet: Confirm direkt under fältet så det alltid
        // syns ovanför tangentbordet, även på en iPhone SE.
        <>
          <View style={styles.actions}>
            <GoldCtaButton label={confirmLabel} onPress={handleConfirm} locked={!canConfirm} />
          </View>
          <View style={styles.spacer} />
        </>
      ) : (
        <>
          {/* Tomrummet tar upp skillnaden mellan skärmhöjder, så tangentbord
              och Confirm alltid sitter längst ned och inget behöver scrollas. */}
          <View style={styles.spacer} />
          {isCode ? (
            // Rumskod: tangentbordsläget följer cellen (bokstav/siffra) och
            // bokstäverna är rumskodens 24 (utan O och I), som förut.
            <CodeKeyboard
              mode={code.mode}
              onPress={handleCodeKey}
              onBackspace={() => {
                setError(null);
                code.backspace();
              }}
            />
          ) : (
            <CodeKeyboard
              mode={name.mode}
              letterCharset="ABCDEFGHIJKLMNOPQRSTUVWXYZ"
              onPress={(c) => {
                setError(null);
                name.pressKey(c);
              }}
              onBackspace={() => {
                setError(null);
                name.backspace();
              }}
              onModeToggle={name.toggleMode}
              modeToggleDisabled={name.mode === 'letter' && !name.hasLetters}
            />
          )}
          <View style={styles.actions}>
            <GoldCtaButton label={confirmLabel} onPress={handleConfirm} locked={!canConfirm} />
            <TouchableOpacity onPress={onCancel} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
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
  box: {
    height: FIELD_H,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#141C2B',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  nameBox: { height: NAME_FIELD_H },
  // Rumskod: sex stora celler [A][B] – [2][3] – [X][Y].
  codeGroup: { gap: Spacing.md },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: COMPACT ? 4 : 6 },
  codeCell: {
    flex: 1,
    height: NAME_FIELD_H,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#141C2B',
    justifyContent: 'center',
  },
  codeCellFilled: { borderColor: 'rgba(245,166,35,0.45)' },
  codeCellText: {
    fontSize: FIELD_FONT,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  codeDash: { fontSize: FontSize.lg, color: 'rgba(255,255,255,0.35)' },
  pasteRow: { alignItems: 'flex-start' },
  // Staplade rader (2026-11-30): båda fälten i full bredd.
  boxLetters: { alignSelf: 'stretch' },
  boxDigits: { alignSelf: 'stretch' },
  fieldStack: { gap: COMPACT ? Spacing.sm : Spacing.md },
  digitsGroup: { gap: Spacing.xs },
  fieldHint: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    paddingHorizontal: Spacing.xs,
  },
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
  textBox: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  textInput: {
    flex: 1,
    height: '100%',
    fontSize: TEXT_FONT,
    fontWeight: FontWeight.medium,
    color: Colors.textPrimary,
  },
  helper: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    minHeight: 20,
  },
  helperError: { color: Colors.error },
  spacer: { flex: 1, minHeight: Spacing.sm },
  actions: { marginTop: Spacing.md, gap: Spacing.xs },
  cancelBtn: { alignItems: 'center', paddingVertical: COMPACT ? Spacing.sm : Spacing.md },
  cancelText: { fontSize: FontSize.md, color: Colors.textSecondary },
});
