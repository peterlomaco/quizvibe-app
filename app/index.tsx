import { CodeKeyboard } from '@/src/components/CodeKeyboard';
import { PlayerNameInput } from '@/src/components/PlayerNameInput';
import { FocusedInputView } from '@/src/components/FocusedInputView';
import { RotatingTagline } from '@/src/components/RotatingTagline';
import { MARK_HEIGHT_FROM_V1, QuizVibeMarkSvg, QuizVibeWordmarkSvg, WORDMARK_LOGO_SCALE } from '@/src/components/brand/QuizVibeBrandSvg';
import * as WebBrowser from 'expo-web-browser';
import { deviceKey, scopedStorage } from '@/src/utils/storageScope';
import { METALLIC_GOLD_EDGE, MetallicGoldFill } from '@/src/components/MetallicGoldFill';
import { Avatar } from '@/src/components/Avatar';
import { QuizVibeQAvatar } from '@/src/components/QuizVibeQAvatar';
import { QuizVibeDefaultAvatar } from '@/src/components/QuizVibeDefaultAvatar';
import { ShoppingCartIcon } from '@/src/components/ShoppingCartIcon';
import { EyeIcon } from '@/src/components/EyeIcon';
import { ChevronIcon } from '@/src/components/ChevronIcon';
import { LogoutIcon } from '@/src/components/LogoutIcon';
import { ProfileOutlineIcon } from '@/src/components/ProfileOutlineIcon';
import { GroupOutlineIcon } from '@/src/components/GroupOutlineIcon';
import { PhoneOutlineIcon } from '@/src/components/PhoneOutlineIcon';
import {
  evaluateDeviceChoice,
  joinRejectionMessage,
  lockedDeviceForRejoin,
  needsDeviceStep,
  type DeviceMode,
} from '@/src/utils/gameFlow';
import { EnvelopeOutlineIcon, KeyOutlineIcon } from '@/src/components/SectionIcons';
import { TopUserBanner } from '@/src/components/TopUserBanner';
import { HostTypeOptions, type HostLobbyType } from '@/src/components/HostTypeOptions';
import { BrandUi, Colors, Radius, Spacing } from '@/src/theme';
import { markSeriesContinues } from '@/src/utils/aggregateLeaderboard';
import { identify, resetIdentity, track } from '@/src/utils/analytics';
import { performLogout } from '@/src/utils/logout';
import { QuizVibeDialogOverlay } from '@/src/components/QuizVibeDialog';
import { getAvatarEmojiById } from '@/src/utils/avatars';
import { clearLeftPlayers } from '@/src/utils/leftPlayers';
import { clearEjected } from '@/src/utils/ejectedPlayers';
import { clearLobbyPlayers, getLobbyPlayers } from '@/src/utils/mockLobbyPlayers';
import { clearLobbySettings, getLobbySettings } from '@/src/utils/mockLobbySettings';
import { clearGameStarted } from '@/src/utils/mockStartedGames';
import { getRoomMeta, isActiveRoom, isLobbyFull, isOwnLobby, registerActiveRoom } from '@/src/utils/mockActiveRooms';
import { checkActiveElsewhere } from '@/src/utils/activeLobbyGuard';
import { buildRemoteQuizParams, getMatchByRoomCode, getOwnUserId, splitMatchForUser } from '@/src/utils/remoteMatches';
import { MyMatchesSection } from '@/src/components/MyMatchesSection';
import { HomeExtrasRow } from '@/src/components/HomeExtrasRow';
import { useWaitingInviteSignal } from '@/src/hooks/useWaitingInviteSignal';
import {
  appendPlayerNameDigit,
  appendPlayerNameLetter,
  backspacePlayerNameDigits,
  backspacePlayerNameLetters,
  containsBlockedLetterSubstring,
  containsReservedTakenSubstring,
  extractTakenGuestLetters,
  generatePlayerName,
  getPlayerNameDigits,
  getPlayerNameLetters,
  hasBlockedLetterLead,
  isPlayerNameFormatValid,
  normalizePlayerName,
  PLAYER_NAME_MAX_DIGITS,
  PLAYER_NAME_MAX_LETTERS,
} from '@/src/utils/playerName';
import { ensureAuthSession, resendActivationByName, runAuthExclusive, signInWithPlayerName } from '@/src/utils/auth';
import { containsProfanity } from '@/src/utils/profanity';
import { emailExists, getCachedProfile, loadProfile, playerNameExists, saveProfile, type ProfileData } from '@/src/utils/profileStorage';
import { checkSpotifyInstalled } from '@/src/utils/spotifyDJ';
import { hasPremiumSubscription } from '@/src/utils/subscriptionStorage';
import { supabase } from '@/src/utils/supabase';
import { formatRoomCode, generateRoomCode, isBlockedLetterPair, isLetterCellIndex, parseRoomCode, ROOM_CODE_DIGITS, ROOM_CODE_LEADING_LETTERS, ROOM_CODE_LENGTH, ROOM_CODE_TRAILING_LETTERS } from '@/src/utils/roomCode';
import { loadInvites, removeInvite, type WaitingInvite } from '@/src/utils/waitingInvites';
import { addFriend } from '@/src/utils/friendsStorage';
import { Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold, useFonts } from '@expo-google-fonts/nunito';
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Pressable, TouchableOpacity } from '@/src/components/haptic';
import { LoadingContent } from '@/src/components/LoadingContent';
import { useAsyncAction } from '@/src/utils/useAsyncAction';
import { subscriptionFeatures } from '@/src/screens/StoreScreen';
import { quizVibeAlert } from '@/src/utils/quizVibeAlert';
import { PasteCodeButton } from '@/src/components/PasteCodeButton';
import { QuizVibeAlertHost } from '@/src/components/QuizVibeAlertHost';
import { LeaveScreenCover, LoadingCard, LOADING_THRESHOLD_MS } from '@/src/components/LeaveScreenCover';
import { runWithLoadingCover } from '@/src/utils/leaveScreen';

/**
 * Late join (C5, 2026-11-06): isActiveRoom hides started rooms, so a code for
 * a game in progress used to say "Room not found". When the room exists and
 * its game has started, say so instead. Returns true if the Alert was shown.
 * getRoomMeta (not roomExists, which fails open) → a network error falls
 * through to the existing "Room not found" message.
 */
async function alertIfGameAlreadyStarted(code: string): Promise<boolean> {
  const meta = await getRoomMeta(code);
  if (!meta?.gameStarted) return false;
  quizVibeAlert('Could not join', 'Game already started.');
  return true;
}

const SCREEN_HEIGHT = Dimensions.get('window').height;
// Utloggads "Start New Game"-y (content-y) — inloggad lägger sin knapp på
// samma skärmnivå. Device-lokalt (beror på skärmstorlek).
const GUEST_START_BTN_Y_KEY = deviceKey('home/guestStartBtnY');
let guestStartBtnYCache: number | null = null;

// ─── Join Modal ───────────────────────────────────────────────────────────────

type JoinStep = 'choose' | 'code' | 'invites' | 'guest' | 'guest-host' | 'device';

interface JoinModalProps {
  visible: boolean;
  onClose: () => void;
  initialStep?: JoinStep;
  // Döljer Guest-valet i chooser-steget. Sätts när användaren öppnat
  // modalen via "Join with Room Code — user"-knappen, eftersom
  // guest då är ett irrelevant val.
  hideGuest?: boolean;
  // Inloggad users playerName från parent (HomeScreen). Används för
  // own-lobby-detektion i join-handlers — om koden tillhör en lobby med
  // samma playerName som host:s, blockas join (samma user försöker joina
  // sin egen lobby från en andra enhet). null när ingen är inloggad.
  currentPlayerName?: string | null;
  // Lobbytyp vald i inline-väljaren (HostTypeOptions) INNAN guest-host-
  // formen öppnades ('1v1' → renodlad Remote 1v1-lobby). Konsumeras av
  // handleStartGameAsGuestHost som skickar lobbyType-param till /lobby.
  guestHostLobbyType?: HostLobbyType;
  // Öppnar "Register or Login" när guest-läge träffar en Remote 1vs1-gate.
  // `context` styr förklaringstexten: 'join' (rumskoden visade sig vara en
  // 1v1-match) vs 'host' (guest-host med stale '1v1'). `draft` bär de
  // ifyllda guest-fälten så formen kan återställas om spelaren trycker
  // Cancel. Auth-formuläret lever i HomeScreen, därav callbacken.
  onRemoteAccountRequired?: (context: RemoteBlockContext, draft?: GuestJoinDraft) => void;
  // Återställer guest-formens fält när modalen öppnas — sätts av HomeScreen
  // när spelaren tryckt Cancel i auth-formuläret efter en Remote 1vs1-gate.
  // Rumskoden återställs INTE (se GuestJoinDraft).
  initialGuestDraft?: GuestJoinDraft | null;
  // "New update"-signal: en ny Waiting Invite har mottagits sedan användaren
  // senast öppnade listan. Driver det blinkande guld-märket på "Join Waiting
  // Invites"-raden. Ägs av HomeScreen (useWaitingInviteSignal) så Home-knappen
  // och modal-raden delar exakt samma signal.
  hasNewInvite?: boolean;
  // Markerar invites som sedda (släcker signalen) — anropas när användaren
  // öppnar Waiting Invites-listan.
  onInvitesSeen?: () => void;
}

/**
 * Upsell när guest-läge stöter på Remote 1vs1. Läget spelas ENBART mellan
 * två QuizVibe-users (rev 3, 2026-08-08) — både en ren guest och en
 * registrerad user som spelar som Guest är utestängda.
 *
 * Två kontexter med olika copy, eftersom spelaren behöver veta VAD som
 * hände, inte bara vilken policy som gäller:
 *   'join' — de knappade in en rumskod som visade sig vara en 1v1-match.
 *            Leder med rummet, inte med regeln.
 *   'host' — de försökte VÄLJA Remote Play i guest-panelen.
 *
 * Module-level så både HomeScreen och JoinModal kan visa exakt samma copy;
 * register-navigationen injiceras eftersom den bara finns i HomeScreen.
 */
type RemoteBlockContext = 'join' | 'host';

/**
 * Förklaringstexten som ersätter default-subtiteln som
 * subtitel i "Register or Login"-formuläret när spelaren kom dit via en
 * Remote 1vs1-gate. Ingen Alert i vägen (Peter 2026-08-08): tapp på en
 * blockerad knapp går DIREKT till formuläret, och texten här förklarar
 * varför de hamnade där.
 */
/**
 * Väntetid mellan att en RN-modal stängs och nästa öppnas. Två `<Modal>`
 * kan inte vara presenterade samtidigt — öppnar man den andra innan den
 * första fade:at ut sväljer iOS den tyst. `animationType="fade"` tar ~300ms;
 * 350 ger marginal. Samma storleksordning som modal-resetens 300ms-timeout.
 */
const MODAL_SWAP_DELAY_MS = 350;

const REMOTE_BLOCK_NOTICE: Record<RemoteBlockContext, string> = {
  join: 'This Room Code belongs to a Head-to-head match. Head-to-head duels can only be played between QuizVibe users — register a free account or log in to join.',
  host: 'Head-to-head matches can only be played between QuizVibe users. Register a free account or log in to host an H2H match.',
};

function isRemoteBlockContext(value: unknown): value is RemoteBlockContext {
  return value === 'join' || value === 'host';
}

/**
 * Jämförelsen bakom info-ikonen intill "QuizVibe user"-rubriken på Home.
 * Svarar på "vad får jag som registrerad user som en Guest inte får?".
 *
 * `user` / `guest` är antingen `true` (grön ✓), `false` (grå ✗) eller en
 * kort värde-sträng när skillnaden är ett tak snarare än av/på. Håll
 * strängarna korta — kolumnerna är smala.
 *
 * MEDVETET: tabellen listar bara det GRATIS kontot mot Guest. Allt som
 * kräver betalning ligger i `PREMIUM_FEATURES` nedan och nås via raden
 * "Premium option" — inga asterisker i värde-kolumnerna (Peter 2026-08-09).
 *
 * Källor för värdena: Remote 1vs1 är users-only; guest-hostade spel skriver
 * ingen Player history; guest host kan välja Game era (sedan 2026-09-02) men
 * har inga Extra packages / max 1 Play Again; free host = FREE_CREDITS_DAILY_CAP (4) —
 * både grant vid registrering och daglig top-up-cap, samma siffra som
 * Store:s "Basic: 4 games per day". Guest = ogated men trial-begränsat
 * spel.
 */
type CompareRowData = { label: string; user: boolean | string; guest: boolean | string };

// Tabellen i två grupper (Peter 2026-11-07): allt man gör SOM HOST överst,
// övrigt under "Other".
function userVsGuestGroups(): { title: string; rows: CompareRowData[] }[] {
  const rows = userVsGuestRows();
  const isHostRow = (r: CompareRowData) => r.label.includes('Host');
  return [
    { title: 'As Host', rows: rows.filter(isHostRow) },
    { title: 'Other', rows: rows.filter((r) => !isHostRow(r)) },
  ];
}

function userVsGuestRows(): CompareRowData[] {
  // Lägesneutrala rader (Peter 2026-11-07): både user och Guest kan hosta
  // single och multiplayer. Vad som är låst per läge visar lobbyn.
  return [
  { label: 'Host Single Play Games', user: true, guest: true },
  { label: 'Host Multiplayer Games', user: true, guest: true },
  { label: 'Host Head-to-head Games', user: true, guest: false },
  { label: 'Host in-app invites', user: true, guest: false },
  { label: 'Host Custom Game era', user: true, guest: true },
  { label: 'Select categories as Host', user: true, guest: false },
  { label: 'Host YouTube quiz', user: true, guest: true },
  // Hints är avstängt i guest-hostade spel sedan 2026-11-02 (YouTube-only).
  { label: 'Host Hints quiz', user: true, guest: false },
  { label: 'Host Spotify quiz', user: true, guest: false },
  { label: 'Host games per day', user: '4 free', guest: 'Trial' },
  { label: 'Host replay & Marathon Games', user: true, guest: false },
  { label: 'Saved results & player history', user: true, guest: false },
  { label: 'Skill & HCP progression', user: true, guest: false },
  { label: 'Manage your own Friend list', user: true, guest: false },
  { label: 'Premium option', user: true, guest: false },
  ];
}

/**
 * Vad Premium-abonnemanget lägger till ovanpå det gratis kontot. Listas
 * SEPARAT under jämförelsetabellen så gratis-kontots rader inte blandas
 * ihop med betalda tak.
 *
 * ⚠ ORDAGRANN SPEGEL av StoreScreen:s `SUBSCRIPTION_FEATURES` — samma
 * strängar, samma ordning, samma Premium-vs-Basic-rendering (Peter
 * 2026-08-12: sektionen ska se ut som i Store). Ändra ALLTID båda.
 */
// Nu samma källa som Store (subscriptionFeatures) — ingen kopia att hålla i synk.
const premiumFeatures = subscriptionFeatures;

/**
 * Ifyllda guest-formulärsfält som bevaras när en Remote 1vs1-gate tar
 * spelaren till "Register or Login". Trycker de Cancel återställs formen
 * med dessa värden så de slipper fylla i allt igen.
 *
 * Rumskoden ingår MEDVETET INTE — den koden var ju just den de INTE fick
 * joina, så fältet ska stå tomt och redo för en ny kod.
 */
interface GuestJoinDraft {
  guestName: string;
  guestBirthYearText: string;
  guestAssistance: AssistanceLevel;
}

type AssistanceLevel = 'minimal' | 'standard' | 'full';

// Mock-list över "redan tagna" playerNames så availability-checken har något
// att faktiskt fela på. Lowercase för case-insensitive match.
// TODO (backend): byt mot riktig playerName-uniqueness-check mot servern.
const TAKEN_PLAYER_NAMES = new Set([
  'player one', 'anna', 'kalle', 'admin', 'test', 'guest', 'host', 'quizvibe',
]);

type PlayerNameStatus = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

// Validerar ett manuellt inmatat Player Name. Kontrollerar i ordning:
//   1. Canonical format (Abcdef- eller Abcdef-1234567)
//   2. Olämpligt ledande par (samma blocklist som auto-gen)
//   3. Profanity
//   4. Uniqueness mot mock-listan
function validatePlayerName(name: string): 'available' | 'taken' | 'invalid' {
  const trimmed = name.trim();
  if (!isPlayerNameFormatValid(trimmed)) return 'invalid';
  if (hasBlockedLetterLead(trimmed)) return 'invalid';
  if (containsProfanity(trimmed)) return 'invalid';
  // Reserverat: brand-namnet "quizvibe" (case-insensitive) får inte ingå
  // som substring i letters-sektionen — skyddar mot "QuizVibe", "Myquizvibe",
  // etc. Synkad med playerName.ts:s auto-gen-blocklist.
  if (containsBlockedLetterSubstring(trimmed)) return 'invalid';
  // Reserverade konkurrent-varumärken ("Hitster"/"Sounder") → samma "taken"-
  // meddelande som ett redan upptaget namn (Peters beslut 2026-08-29).
  if (containsReservedTakenSubstring(trimmed)) return 'taken';
  if (TAKEN_PLAYER_NAMES.has(trimmed.toLowerCase())) return 'taken';
  return 'available';
}

// Lös format-validering — tillräckligt för UI-feedback. Riktig validering
// sker server-side via aktiverings-/recovery-mail.
const REG_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// V1: region visas inte i Register-formen. Den defaultar till 'sweden'
// (App Store-registreringsland, tills vidare bara Sverige). Type:n stannar
// bred för bakåtkompat — profileStorage:s Region-typ är identisk.
type RegRegion = 'sweden' | 'nordics' | 'global';

const CURRENT_YEAR = new Date().getFullYear();
const MIN_BIRTH_YEAR = 1950;
// 15+ minimum age requirement (2026-06-01: höjt från 13+ pga 15+-gränsat
// film-/innehåll i appen, utöver App Store / GDPR). Dynamisk så minimum-året
// följer current year — 2026: max 2011, 2027: max 2012, osv.
const MAX_BIRTH_YEAR = CURRENT_YEAR - 15;
// Lista, nyaste år först — samma ordning som ProfileScreens year picker.
const BIRTH_YEARS = Array.from(
  { length: MAX_BIRTH_YEAR - MIN_BIRTH_YEAR + 1 },
  (_, i) => MAX_BIRTH_YEAR - i,
);

/**
 * Format-helper för Year-of-Birth-pickaren i Register- och Guest-formen.
 * Endpoints renderas med "or earlier"/"or later"-suffix eftersom de
 * representerar öppna intervall (alla födda ≤1930 respektive ≥2020).
 * Övriga år renderas oförändrat. Internt sparas alltid årtalet som siffra
 * — etiketten är rent kosmetisk och påverkar inte ålders/HCP-beräkning.
 */
function formatBirthYear(year: number): string {
  if (year === MIN_BIRTH_YEAR) return `${year} or earlier`;
  if (year === MAX_BIRTH_YEAR) return `${year} or later`;
  return String(year);
}

/**
 * Waiting-invite-tidsstämpel "YYYY-MM-DD HH:MM" (24h). Europe/Stockholm för
 * att matcha appens CET-konvention (samma tidszon som daily-refresh + promo-
 * datum). sv-SE-locale ger redan ISO-formatet YYYY-MM-DD HH:MM.
 */
function formatInviteTimestamp(ms: number): string {
  try {
    return new Intl.DateTimeFormat('sv-SE', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Stockholm',
    }).format(new Date(ms));
  } catch {
    // Fallback: ISO-slice (UTC) om Intl/tidszon inte stöds på enheten.
    return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
  }
}

// Visar "Lobby is full"-Alert med text som beror på host:s subscription-
// status. Free host får upgrade-CTA-formulering; Premium host får bara
// "remove players"-versionen (inget upselling-meddelande). Returnerar true
// om popup visades (= caller ska abortera vidare navigation), false annars.
async function checkLobbyCapacity(code: string): Promise<boolean> {
  if (!(await isLobbyFull(code))) return false;
  const meta = await getRoomMeta(code);
  const message = meta?.hostIsPremium
    ? 'Lobby is full. Host need to remove players from lobby for others to join'
    : 'Lobby is full. Host either need to remove players from lobby or to upgrade';
  quizVibeAlert('Lobby is full', message);
  return true;
}

// Single-player-lobby: host spelar ensam, så det finns ingen plats att joina
// (spegelbilden av "+ Add Player"-mellansteget i lobbyn, Peter 2026-08-24).
// Samma kontrakt som checkLobbyCapacity: true = popup visades = caller ska
// abortera.
//
// Källan är `lobby_settings.single_player_default` — MEDVETET inte en kolumn
// på rooms-raden som `is_remote_1v1`. Remote-läget är låst vid skapandet och
// kunde därför göras atomiskt; single vs multiplayer är en LEVANDE toggle
// host kan slå om när som helst, så ett värde fruset vid rums-skapandet hade
// blivit stale. Fail-open när settings-raden ännu inte skrivits (host:s
// 300 ms-debounce) — samma konvention som isLobbyFull/isOwnLobby, och i
// praktiken onåbart eftersom koden måste läsas av och delas manuellt först.
async function checkSinglePlayerLobby(code: string): Promise<boolean> {
  const settings = await getLobbySettings(code);
  if (!settings?.singlePlayerDefault) return false;
  quizVibeAlert(
    'Single player lobby',
    'This Room Code belongs to a single player lobby. Ask the Host to switch to a Multiplayer mode, then try again.',
  );
  return true;
}

// Spotify-lobby (Peter 2026-09-24): host har Spotify DJ påslaget men joinern
// har inte "Spotify user"-attesten → host:s auto-approve-guard
// (passesSilentApproveGuards i LobbyScreen) hade blockerat även en friend.
// Vi frågar därför redan vid join-försöket via en overlay i JoinModal med
// samma "I have Spotify App on this device"-switch som lobbyn. Returnerar
// profilen när frågan behövs, annars null (fail-open när settings saknas;
// anon-sessioner utan profil berörs inte).
async function profileNeedingSpotifyAttest(code: string): Promise<ProfileData | null> {
  const settings = await getLobbySettings(code);
  if (!settings?.spotifyEnabled) return null;
  const profile = await loadProfile();
  if (!profile || profile.spotifyAppConfirmed) return null;
  return profile;
}

// Re-match-lobby: uppsättningen är låst till spelarna från föregående spel,
// så bara de får komma in (Peter 2026-08-25). Samma kontrakt som
// checkLobbyCapacity: true = popup visades = caller ska abortera.
//
// Källan är `rooms.rematch_locked` (0037) — INTE lobby_settings — av samma
// skäl som `is_remote_1v1`: rums-raden skrivs atomiskt vid skapandet, medan
// lobby_settings går genom hostens 300 ms-debounce och hade gjort gaten
// fail-open i ~1s efter att lobbyn skapats.
//
// En spelare som VAR med i förra spelet har redan en pre-seedad rad i
// lobby_players (carry-over) och släpps igenom — de ärver sitt gamla
// player_id via code-only-joinens befintliga dup-detection. Matchningen är
// case-insensitiv på playerName, samma nyckel som den grenen använder.
//
// Fail-open när metan saknas, samma konvention som isLobbyFull/isOwnLobby.
async function checkRematchLockedLobby(
  code: string,
  playerName: string | null | undefined,
): Promise<boolean> {
  const meta = await getRoomMeta(code);
  if (!meta?.rematchLocked) return false;
  const name = playerName?.trim().toLowerCase();
  if (name) {
    const seeded = await getLobbyPlayers(code);
    if (seeded?.some((p) => p.name.trim().toLowerCase() === name)) return false;
  }
  quizVibeAlert(
    'Re-match lobby',
    'This Room Code belongs to a re-match. Only the players from the previous game can join.',
  );
  return true;
}

// Spelläge som visas på Waiting Invites-kortet (Peter 2026-09-09). Härleds ur
// rums-metadatan i stället för att lagras på inviten: isRemote1v1 (H2H) ligger
// atomiskt på rooms-raden (0031), medan single vs multiplayer läses ur den
// levande toggeln lobby_settings.single_player_default. Fail till 'multiplayer'
// när settings-raden ännu inte skrivits (host:s 300 ms-debounce) — samma
// antagande som join-gatarna gör.
type InviteGameMode = 'single' | 'multiplayer' | 'h2h';

const INVITE_GAME_MODE_LABEL: Record<InviteGameMode, string> = {
  single: 'Single Player',
  multiplayer: 'Multiplayer',
  h2h: 'H2H',
};

async function resolveInviteGameMode(code: string): Promise<InviteGameMode> {
  const meta = await getRoomMeta(code);
  if (meta?.isRemote1v1) return 'h2h';
  const settings = await getLobbySettings(code);
  if (settings?.singlePlayerDefault) return 'single';
  return 'multiplayer';
}

// Exporterad så Profile kan visa samma Join-formulär ovanpå sin egen
// konto-meny (Cancel → tillbaka till menyn i stället för Home).
export function JoinModal({ visible, onClose, initialStep = 'choose', hideGuest = false, currentPlayerName, guestHostLobbyType = 'multiplayer', onRemoteAccountRequired, initialGuestDraft, hasNewInvite = false, onInvitesSeen }: JoinModalProps) {
  const [step, setStep] = useState<JoinStep>(initialStep);
  // Spinner + dubbeltrycks-skydd för formulärets backend-knappar (Join,
  // Join as Guest, Start as Guest, Accept invite) — de kedjar flera
  // Supabase-anrop innan de navigerar.
  const joinAction = useAsyncAction();
  // Navigera FÖRST och stäng formuläret först när pushen landat — den
  // transparenta modalen ligger ovanför nav-stacken (iOS) så nästa skärm
  // glider in BAKOM den och modalen fadar direkt mot den. Stängs modalen
  // före pushen blottas Home under fade + slide-in (Peter 2026-10-21).
  // Promisen resolvar efter stängningen så knappens spinner står kvar
  // ända tills formuläret försvinner.
  const navigateBehindModal = (href: Parameters<typeof router.push>[0]) => {
    router.push(href);
    return new Promise<void>((resolve) => {
      setTimeout(() => {
        onClose();
        resolve();
      }, MODAL_SWAP_DELAY_MS);
    });
  };
  const [code, setCode] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestBirthYearText, setGuestBirthYearText] = useState('');
  // Gäster (Join as Guest + Start Game as Guest) spelar ALLTID på Full
  // assistance — väljaren är borttagen ur gästformuläret (Peter 2026-10-16).
  const guestAssistance: AssistanceLevel = 'full';
  const [yearPickerOpen, setYearPickerOpen] = useState(false);
  const [playerNameStatus, setPlayerNameStatus] = useState<PlayerNameStatus>('idle');
  const [invites, setInvites] = useState<WaitingInvite[]>([]);
  // Härlett spelläge per rumkod (single/multiplayer/H2H) för badgen i övre
  // högra hörnet på varje invite-kort. Resolvas asynkront ur rums-metadatan
  // när listan laddas; saknad nyckel = ännu ej resolvad → ingen badge.
  const [inviteGameModes, setInviteGameModes] = useState<Record<string, InviteGameMode>>({});
  // True medan ett accept-flöde pågår (removeInvite → navigera → stäng modal).
  // removeInvite triggar en realtime DELETE → reload, som annars skulle
  // setInvites([]) och blanka den fortfarande öppna modalen till "No invites
  // yet" innan den hinner stänga. Guarden fryser listan tills modalen är borta.
  const acceptInFlightRef = useRef(false);
  // Part B: true medan invite-accept-guardsen körs (~2-3 s serial Supabase-
  // läsningar). Visar en full-skärms "Waiting for Lobby access…"-cover INUTI
  // JoinModal:s befintliga <Modal> (inte en andra Modal — iOS sväljer den
  // andra tyst, se MODAL_SWAP_DELAY_MS) så listan lämnas direkt och usern ser
  // en tydlig väntevy tills lobbyn öppnas. Rensas vid varje guard-failure.
  const [joiningLobby, setJoiningLobby] = useState(false);
  // Loading feedback (2026-11-14): Join with code / Join as Guest / Start as
  // Guest kedjar flera Supabase-anrop. runJoin visar samma processing-kort
  // som invite-flödet, men först efter tröskeln (LOADING_THRESHOLD_MS) så
  // snabba svar inte blinkar. Knappens spinner ger omedelbar feedback.
  const [joinLoadingText, setJoinLoadingText] = useState<string | null>(null);
  const runJoin = (key: string, text: string, fn: () => Promise<unknown>) =>
    joinAction.run(key, async () => {
      setJoinLoadingText(text);
      try {
        await fn();
      } finally {
        setJoinLoadingText(null);
      }
    });
  // Spotify-attest-overlay (se profileNeedingSpotifyAttest). En vanlig View
  // inuti JoinModal:s <Modal> — en andra Modal hade svalts tyst av iOS.
  const [spotifyGate, setSpotifyGate] = useState<{ playerName: string; profile: ProfileData } | null>(null);
  const [spotifyGateOn, setSpotifyGateOn] = useState(false);
  const spotifyGateResolveRef = useRef<((abort: boolean) => void) | null>(null);
  // Processing-kortet (invite-accept + runJoin) visas först efter tröskeln och
  // aldrig medan ett val väntar på användaren (Spotify-gate, device-steget).
  const joinCoverWanted =
    (joiningLobby || joinLoadingText !== null) && !spotifyGate && step !== 'device';
  const [joinCoverShown, setJoinCoverShown] = useState(false);
  useEffect(() => {
    if (!joinCoverWanted) return;
    const t = setTimeout(() => setJoinCoverShown(true), LOADING_THRESHOLD_MS);
    return () => {
      clearTimeout(t);
      setJoinCoverShown(false);
    };
  }, [joinCoverWanted]);

  // Samma kontrakt som checkSinglePlayerLobby: true = abortera (kvar i
  // Join-formuläret), false = fortsätt joinen.
  const checkSpotifyLobbyGate = async (code: string): Promise<boolean> => {
    const profile = await profileNeedingSpotifyAttest(code);
    if (!profile) return false;
    return new Promise<boolean>((resolve) => {
      spotifyGateResolveRef.current = resolve;
      setSpotifyGateOn(false);
      setSpotifyGate({ playerName: profile.playerName ?? '', profile });
    });
  };

  const closeSpotifyGate = (abort: boolean) => {
    setSpotifyGate(null);
    setSpotifyGateOn(false);
    const resolve = spotifyGateResolveRef.current;
    spotifyGateResolveRef.current = null;
    resolve?.(abort);
  };

  // ── Multiplayer v2 Step 6: device step ─────────────────────────────
  // Rendered as a STEP of this Modal (never a second Modal — iOS swallows
  // it). askDevice() resolves with the chosen device, or null = joiner
  // backed out / joining isn't possible (the caller stops; the joiner is
  // back on the step they came from). "Own Device Required" keeps them HERE.
  const [deviceCtx, setDeviceCtx] = useState<{ code: string; isRegistered: boolean; returnStep: JoinStep } | null>(null);
  const [deviceChecking, setDeviceChecking] = useState(false);
  const deviceResolveRef = useRef<((d: DeviceMode | null) => void) | null>(null);

  const finishDeviceStep = (choice: DeviceMode | null) => {
    const resolve = deviceResolveRef.current;
    deviceResolveRef.current = null;
    // Chosen → stay on the step while the caller navigates (the modal closes
    // behind the lobby); backed out → back to where the joiner came from.
    if (choice === null && deviceCtx) setStep(deviceCtx.returnStep);
    if (choice === null) setDeviceCtx(null);
    resolve?.(choice);
  };

  /**
   * Device for this join, or { proceed:false } when the joiner backed out.
   * deviceMode undefined = no step needed (legacy / single / H2H / locked
   * re-match) → LobbyScreen applies today's default.
   */
  const askDevice = async (
    joinCode: string,
    identityName: string | null | undefined,
    isRegistered: boolean,
  ): Promise<{ proceed: boolean; deviceMode?: DeviceMode }> => {
    const [meta, settings] = await Promise.all([getRoomMeta(joinCode), getLobbySettings(joinCode)]);
    if (
      !meta ||
      !needsDeviceStep({
        multiplayerV2: !!meta.multiplayerV2,
        isRemote1v1: meta.isRemote1v1,
        rematchLocked: meta.rematchLocked,
        singlePlayer: !!settings?.singlePlayerDefault,
      })
    ) {
      return { proceed: true };
    }
    // Reconnection: a live row keeps its locked device — no step.
    const roster = await getLobbyPlayers(joinCode);
    const locked = lockedDeviceForRejoin(roster, identityName);
    if (locked) return { proceed: true, deviceMode: locked };
    // Guests can never join a Spotify lobby — say so before asking.
    if (settings?.spotifyEnabled && !isRegistered) {
      const m = joinRejectionMessage('spotify_guest');
      quizVibeAlert(m.title, m.message);
      return { proceed: false };
    }
    const choice = await new Promise<DeviceMode | null>((resolve) => {
      deviceResolveRef.current = resolve;
      setJoiningLobby(false); // invite flow: lift the "Waiting…" cover
      setDeviceChecking(false);
      setDeviceCtx({ code: joinCode, isRegistered, returnStep: step });
      setStep('device');
    });
    return choice ? { proceed: true, deviceMode: choice } : { proceed: false };
  };

  const handleDeviceChoice = async (choice: DeviceMode) => {
    if (!deviceCtx || deviceChecking) return;
    setDeviceChecking(true);
    // Cover the step right away so the joiner never sees the form again
    // while we validate and the lobby slides in behind the modal. Lifted
    // only when the join can't go ahead (before any Alert).
    setJoiningLobby(true);
    let proceeding = false;
    try {
      // Fresh read at tap time — the lobby can have filled up meanwhile.
      const [meta, settings, roster] = await Promise.all([
        getRoomMeta(deviceCtx.code),
        getLobbySettings(deviceCtx.code),
        getLobbyPlayers(deviceCtx.code),
      ]);
      if (!meta) {
        setJoiningLobby(false);
        quizVibeAlert('Room not found', 'There is no Room code activated with this combination');
        finishDeviceStep(null);
        return;
      }
      const result = evaluateDeviceChoice({
        choice,
        isRegistered: deviceCtx.isRegistered,
        spotifyEnabled: !!settings?.spotifyEnabled,
        // Read failure → 0 (fail-open); the join trigger is authoritative.
        currentTotal: roster ? roster.filter((p) => !p.hasLeft).length : 0,
        roomCapacity: meta.maxPlayers,
      });
      if (result.outcome === 'ok') {
        proceeding = true;
        finishDeviceStep(choice);
        return;
      }
      setJoiningLobby(false);
      if (result.reason === 'room_full') {
        // Same copy as checkLobbyCapacity (Free vs Premium host).
        quizVibeAlert(
          'Lobby is full',
          meta.hostIsPremium
            ? 'Lobby is full. Host need to remove players from lobby for others to join'
            : 'Lobby is full. Host either need to remove players from lobby or to upgrade',
        );
      } else {
        const m = joinRejectionMessage(result.reason);
        quizVibeAlert(m.title, m.message);
      }
      if (result.outcome === 'abort') finishDeviceStep(null);
    } catch {
      setJoiningLobby(false);
    } finally {
      // Keep the rows disabled while navigating; the modal's open-reset
      // clears this for the next join.
      if (!proceeding) setDeviceChecking(false);
    }
  };

  // Switchen ON → bekräfta profil-ändringen (samma copy som lobbyns
  // attest-toggle). Cancel lämnar switchen av; spelaren kan då trycka Cancel
  // i overlayen för att gå tillbaka till Join-formuläret.
  const handleSpotifyGateToggle = (v: boolean) => {
    if (!v || !spotifyGate) return;
    const { profile } = spotifyGate;
    quizVibeAlert('Update your profile?', 'Your Profile will be changed to Spotify ON.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'OK',
        onPress: async () => {
          if ((await checkSpotifyInstalled()) === 'not-found') {
            quizVibeAlert(
              'Spotify app not found',
              'Spotify app not found on this device. Install Spotify and try again.',
            );
            return;
          }
          setSpotifyGateOn(true);
          // Await:a så lobbyns loadProfile garanterat ser attesten.
          await saveProfile({ ...profile, spotifyAppConfirmed: true }).catch(() => {});
          closeSpotifyGate(false);
        },
      },
    ]);
  };
  // Index på den code-cell som har fokus — driver vilken `mode` (letter/digit)
  // CodeKeyboard renderar samt vilken cell tap-knapparna skriver in i. null =
  // ingen code-cell fokuserad → custom keyboard döljs (system keyboard kan
  // visas för andra fält som Player Name).
  const [focusedCodeIdx, setFocusedCodeIdx] = useState<number | null>(null);

  // Refs till de 6 cells för rumkoden — för auto-fokus framåt och bakåt.
  const codeRefs = useRef<Array<TextInput | null>>([]);
  // Ref till guest-formens ScrollView så vi kan scrolla det fokuserade
  // fältet till syn när det custom CodeKeyboardet öppnas. På korta skärmar
  // (äldre iPhones) krymper ScrollView:n så det aktiva fältet annars hamnar
  // utanför den synliga ytan ovanför tangentbordet.
  const guestScrollRef = useRef<ScrollView>(null);
  // Refs till PlayerName-fältens två separata TextInputs (split-field UI).
  // Letter-fältet är default-fokus efter Remove; digit-fältet kan fokuseras
  // bara när letter-sektionen har minst 1 tecken.
  const playerNameLettersRef = useRef<TextInput>(null);
  const playerNameDigitsRef = useRef<TextInput>(null);
  // PlayerName använder samma CodeKeyboard som code-cellerna men med
  // egen state — fri-text-fält behöver manuell mode-toggle (vs cell-typen
  // som styr code-keyboardet automatiskt).
  const [playerNameKbMode, setPlayerNameKbMode] = useState<'letter' | 'digit'>('letter');
  const [playerNameFocused, setPlayerNameFocused] = useState(false);
  // Focused Input View för namnet (Guest Host-steget, 2026-11-30). null =
  // stängd. `key` byts vid varje öppning så utkast + tangentbordsläge alltid
  // seedas färskt; `initial` = värdet utkastet startar från.
  const [nameEditor, setNameEditor] = useState<{ key: number; initial: string } | null>(null);
  // Spåra om föregående step var 'guest' så Player Name-autofill bara
  // triggar vid transition INTO guest-steget (inte refill om användaren
  // rensat fältet efter en autofill).
  const prevGuestStepRef = useRef(false);
  // Avled cell-värdena från `code`-strängen så de alltid är i sync.
  const codeCells: string[] = Array.from({ length: ROOM_CODE_LENGTH }, (_, i) => code[i] ?? '');

  const handleCodeCellChange = (index: number, char: string) => {
    // Per-cell-filter: bokstavs-celler (0–1 + 4–5) = A–Z, siffer-celler (2–3) = 0–9.
    const isLetterCell = isLetterCellIndex(index);
    const allowed = isLetterCell ? /[^A-Z]/g : /[^0-9]/g;
    const clean = char.toUpperCase().replace(allowed, '').slice(0, 1);
    const arr = [...codeCells];
    arr[index] = clean;
    // Stoppa manual entry av samma blockerade bokstavspar som
    // genererings-flödet aldrig delar ut. Två oberoende checks beroende
    // på vilket par som påverkades — leading-paret (cell 0–1) eller
    // trailing-paret (cell 4–5). Validering körs när det relevanta paret
    // är fullt fyllt; samma blocklista gäller båda paren. På träff:
    // ändringen avbryts (cellen behåller sitt gamla värde), ingen
    // auto-focus-shift, och användaren får en native Alert.
    if (isLetterCell && clean) {
      if (index < ROOM_CODE_LEADING_LETTERS) {
        const leadingPair = arr.slice(0, ROOM_CODE_LEADING_LETTERS).join('');
        if (leadingPair.length === ROOM_CODE_LEADING_LETTERS && isBlockedLetterPair(leadingPair)) {
          quizVibeAlert('Combination not compliant', 'Please re-enter');
          return;
        }
      } else {
        const trailingStart = ROOM_CODE_LEADING_LETTERS + ROOM_CODE_DIGITS;
        const trailingPair = arr.slice(trailingStart).join('');
        if (trailingPair.length === ROOM_CODE_TRAILING_LETTERS && isBlockedLetterPair(trailingPair)) {
          quizVibeAlert('Combination not compliant', 'Please re-enter');
          return;
        }
      }
    }
    setCode(arr.join(''));
    if (clean && index < ROOM_CODE_LENGTH - 1) {
      codeRefs.current[index + 1]?.focus();
    }
  };

  const handleCodeCellKeyPress = (index: number, key: string) => {
    if (key === 'Backspace' && !codeCells[index] && index > 0) {
      codeRefs.current[index - 1]?.focus();
    }
  };

  // Handlers för CodeKeyboard:s knappar. Återanvänder befintliga sanitize/
  // auto-advance-flöden via handleCodeCellChange — så blocked-triplet-Alert
  // och cell-tomning fungerar identiskt oavsett om input kommer från system-
  // tangentbord (legacy-väg om showSoftInputOnFocus skulle aktiveras igen)
  // eller vår custom keyboard.
  const handleCustomCharPress = (char: string) => {
    if (focusedCodeIdx === null) return;
    handleCodeCellChange(focusedCodeIdx, char);
  };

  // Strikt sekventiell cell-fokus: cursor:n får bara stå i nästa-tomma cell
  // (eller på sista cellen om alla är fyllda så backspace fungerar därifrån).
  // Om användaren tappar en otillåten cell snäpper fokus tillbaka direkt —
  // ingen "skutta över tomma celler"-trick. Forward = typ ett tecken,
  // backward = backspace, ingen direkt-tap-navigation.
  const handleCellFocus = (i: number) => {
    const empty = codeCells.findIndex((c) => !c);
    const allowed = empty === -1 ? ROOM_CODE_LENGTH - 1 : empty;
    if (i !== allowed) {
      // Redirect:a fokus till tillåten cell. Den cellens egna onFocus
      // kör handleCellFocus igen (som passerar valideringen och sätter
      // focusedCodeIdx) — så vi return:ar utan att uppdatera state här.
      codeRefs.current[allowed]?.focus();
      return;
    }
    setFocusedCodeIdx(i);
  };

  // Backspace-flow:
  //   1) Cell:n innehåller något → töm den, stanna kvar (vanligt fall).
  //   2) Cell:n är tom och inte första cellen → flytta fokus till föregående
  //      cell och töm den (matchar iOS:s system-keyboard-backspace-beteende
  //      som handleCodeCellKeyPress redan emulerar för system-tangentbordet).
  const handleCustomBackspace = () => {
    if (focusedCodeIdx === null) return;
    if (codeCells[focusedCodeIdx]) {
      handleCodeCellChange(focusedCodeIdx, '');
    } else if (focusedCodeIdx > 0) {
      const prevIdx = focusedCodeIdx - 1;
      handleCodeCellChange(prevIdx, '');
      codeRefs.current[prevIdx]?.focus();
    }
  };

  // Paste code (Peter 2026-11-15): en giltig inklistrad kod ersätter hela
  // inmatningen och stänger CodeKeyboardet; Join kräver fortfarande ett
  // eget tryck. Ogiltigt urklipp → kort dialog, befintlig inmatning orörd.
  // Rör inte cell-handlers ovan — det här är en separat väg in till `code`.
  const handlePastedCode = (text: string, locked = false) => {
    if (locked) return;
    const parsed = parseRoomCode(text);
    if (!parsed) {
      quizVibeAlert('No room code found', 'The clipboard doesn’t contain a valid room code.');
      return;
    }
    setCode(parsed);
    setFocusedCodeIdx(null);
    codeRefs.current.forEach((r) => r?.blur());
  };

  // När modalen öppnas: nollställ ALLT state och börja på det step caller
  // bad om. Reset på öppning (inte stängning) så att state alltid är färskt
  // även om användaren stänger och öppnar igen snabbt — under fade-out
  // behåller modalen senaste UI-state, vilket är önskvärt visuellt.
  // Reset:ar även prevGuestStepRef så Player Name-autofill triggar vid
  // nästa entry till guest-steget (oavsett om det sker via chooser eller
  // initialStep='guest' direkt från Home-skärmens Join-as-Guest-knapp) —
  // UTOM när ett initialGuestDraft återställs, se nedan.
  useEffect(() => {
    if (visible) {
      // `initialGuestDraft` återställer guest-fälten efter en Remote
      // 1vs1-gate + Cancel i auth-formuläret — spelaren ska slippa fylla i
      // namn/födelseår igen. Koden nollställs alltid (den koden var ju just
      // den de inte fick joina). prevGuestStepRef sätts till true i det
      // läget så auto-genereringen av PlayerName INTE skriver över det
      // återställda namnet.
      setCode('');
      setGuestName(initialGuestDraft?.guestName ?? '');
      setGuestBirthYearText(initialGuestDraft?.guestBirthYearText ?? '');
      setYearPickerOpen(false);
      setPlayerNameStatus('idle');
      setStep(initialStep);
      setFocusedCodeIdx(null);
      setNameEditor(null);
      prevGuestStepRef.current = !!initialGuestDraft;
      setDeviceCtx(null);
      setDeviceChecking(false);
    }
  }, [visible, initialStep, initialGuestDraft]);

  // Modal closed while the device step was waiting → the join is abandoned.
  useEffect(() => {
    if (!visible && deviceResolveRef.current) {
      const resolve = deviceResolveRef.current;
      deviceResolveRef.current = null;
      setDeviceCtx(null);
      resolve(null);
    }
  }, [visible]);

  // Ladda invites när modalen öppnas — vi behöver längden redan på chooser-steget
  // för att kunna visa rätt enabled/disabled-läge på "Join Waiting Invites".
  useEffect(() => {
    if (visible) {
      acceptInFlightRef.current = false;
      setJoiningLobby(false);
      loadInvites().then(setInvites);
    } else {
      // Töm spelläge-cachen vid stängning så nästa open resolvar färskt ur
      // rums-metadatan (host kan ha växlat single↔multiplayer emellan).
      setInviteGameModes({});
    }
  }, [visible]);

  // Resolva spelläget per invite (single/multiplayer/H2H) för kort-badgen.
  // Körs när invite-listan ändras; hoppar över koder som redan resolvats så
  // en realtime-reload inte trigga:ar onödiga DB-queries. cancelled-flaggan
  // skyddar mot setState efter unmount/reopen.
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const pending = invites.filter((inv) => inviteGameModes[inv.roomCode] === undefined);
    if (pending.length === 0) return;
    pending.forEach((inv) => {
      resolveInviteGameMode(inv.roomCode).then((mode) => {
        if (!cancelled) {
          setInviteGameModes((prev) => ({ ...prev, [inv.roomCode]: mode }));
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [visible, invites, inviteGameModes]);

  // Släck "New update"-märket så snart användaren öppnar Waiting Invites-
  // listan (samma "sett vid visning"-semantik som Marathon/H2H). onInvitesSeen
  // skriver den delade seen-snapshotten i HomeScreen så BÅDE modal-raden och
  // Home-knappens märke slocknar.
  useEffect(() => {
    if (visible && step === 'invites') onInvitesSeen?.();
  }, [visible, step, onInvitesSeen]);

  // Realtime push av invites medan modalen är öppen. Lyssnar på BÅDA INSERT
  // (ny host-skickad invite med to_user_id som matchar oss — backfillas av
  // set_invite_to_user_id-triggern via profiles.player_name) OCH DELETE
  // (host raderar lobby:n eller startar spelet → CASCADE/explicit cleanup
  // tar bort raden). Bägge events triggar en full re-load så stale invites
  // försvinner live utan att user behöver stänga/öppna modal:en.
  //
  // Subscription är gated på `visible` så vi inte håller en idle channel
  // öppen när modalen är stängd. Defensiv channel-cleanup speglar
  // LobbyScreen:s pattern — supabase.channel(name) återanvänder befintlig
  // topic så stale subscribed channels från remount måste rensas innan
  // .on() registreras (annars kraschar med "cannot add postgres_changes
  // callbacks after subscribe()").
  //
  // DELETE-events har en quirk: filter på to_user_id=eq.<userId> matchar
  // bara om raden hade exakt to_user_id satt vid radering (vilket den har
  // efter trigger:n). CASCADE-deletes från rooms-deletion bär samma
  // to_user_id så filtret träffar korrekt.
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    (async () => {
      // Lokal session (ingen nätverksrunda / inget auth-lås) — bara uid behövs;
      // servern validerar JWT:n vid varje skrivning ändå (2026-10-21).
      const userResp = { user: (await supabase.auth.getSession()).data.session?.user ?? null };
      const userId = userResp.user?.id;
      if (!userId || cancelled) return;
      const topic = `realtime:waiting_invites:${userId}`;
      supabase.getChannels()
        .filter((c) => c.topic === topic)
        .forEach((c) => supabase.removeChannel(c));
      const reload = () => {
        // Under ett pågående accept-flöde: hoppa över reload så den öppna
        // modalen inte blankas till "No invites yet" innan den hinner stänga.
        if (acceptInFlightRef.current) return;
        loadInvites().then((updated) => {
          if (!cancelled) setInvites(updated);
        });
      };
      channel = supabase
        .channel(`waiting_invites:${userId}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'waiting_invites', filter: `to_user_id=eq.${userId}` },
          reload,
        )
        .on(
          'postgres_changes',
          { event: 'DELETE', schema: 'public', table: 'waiting_invites', filter: `to_user_id=eq.${userId}` },
          reload,
        )
        .subscribe();
    })();
    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [visible]);

  // Faktiskt utför accept-flödet — guards + navigation oförändrade. Bruten
  // ut ur handleAcceptInvite (2026-08-27) så både "redan friend"-fallet och
  // consent-popupens OK-knapp kan dela EXAKT samma logik.
  const proceedAcceptInvite = async (invite: WaitingInvite) => {
    // Part B: visa väntevyn direkt så listan lämnas medan guardsen (~2-3 s
    // serial Supabase-läsningar) körs. Rensas vid varje guard-failure nedan.
    setJoiningLobby(true);
    // Active-room-check: host kan ha raderat lobby:n mellan att invite
    // skickades och usern hann confirma. Visa tydlig "Lobby no longer
    // available"-popup och rensa bort den stale inviten ur listan så user
    // inte kan tap:a den igen. removeInvite anropas FÖRE Alert eftersom
    // listan ska vara aktuell direkt vid OK — annars hänger den döda
    // posten kvar tills nästa modal-open.
    if (!(await isActiveRoom(invite.roomCode))) {
      setJoiningLobby(false);
      const updated = await removeInvite(invite.id);
      setInvites(updated);
      // Race-fallet: host deletar lobby:n i exakt samma stund som mottagaren
      // trycker Accept. Samma copy som non-host:ens in-lobby-popup
      // ("Game Lobby deleted") så språket är konsekvent i hela appen. Vi
      // navigerar INTE — mottagaren blir kvar i Waiting Invites-listan
      // (formuläret på Home) med den döda inviten bortstädad.
      quizVibeAlert(
        'Game Lobby deleted',
        'This Game Lobby has been deleted by Host.',
      );
      return;
    }
    // Own-lobby-guard (self-invite Layer 3): inbjudan pekar på din EGEN lobby
    // (du är host). Städa bort den stale inviten och stanna kvar. Speglar
    // isOwnLobby-checken i handleJoinWithCode; invite-accept-vägen saknade den.
    if (await isOwnLobby(invite.roomCode, currentPlayerName)) {
      setJoiningLobby(false);
      const updated = await removeInvite(invite.id);
      setInvites(updated);
      quizVibeAlert('Already in lobby', 'This is your own lobby.');
      return;
    }
    // Single-player-lobby: host kan ha skickat inbjudan och sedan bytt till
    // single. Inviten ligger KVAR i listan (som capacity-fallet) — host kan
    // byta tillbaka, och då ska den fortfarande gå att tacka ja till.
    if (await checkSinglePlayerLobby(invite.roomCode)) { setJoiningLobby(false); return; }
    // En competition-rematch skickar sin inbjudan till en LÅST re-match-lobby
    // (rooms.rematch_locked). Inbjudan i sig är admissions-bevis — host seedade
    // just den här deltagaren — så vi kör INTE checkRematchLockedLobby:s
    // namn-grind här (den läser getLobbyPlayers och kan racea replikeringen →
    // felaktigt blocka en giltig invitee). Vi bär i stället med lås-params +
    // claimar den pre-seedade raden deterministiskt via carryOverPlayerId
    // (`comp-${uid}`, exakt id:t host seedade i startCompetitionRematch). Se
    // även Path A i CompetitionRematchActions. Namn-grinden är kvar för RÅ
    // kod-entry-join (handleJoinWithCode/handleJoinAsGuest) där den behövs.
    const inviteRoomMeta = await getRoomMeta(invite.roomCode);
    const inviteIsRematchLocked = !!inviteRoomMeta?.rematchLocked;
    const inviteRematchUid = inviteIsRematchLocked ? await getOwnUserId() : null;
    // Capacity-check FÖRE removeInvite: om lobby:n är full ska usern få
    // popup och inviten ligga kvar i listan, så de kan försöka igen om
    // någon lämnar. Speglar samma check som handleJoinWithCode kör.
    if (await checkLobbyCapacity(invite.roomCode)) { setJoiningLobby(false); return; }
    // Two-device-guard: blockera om kontot redan är aktivt i en annan lobby.
    if (await checkActiveElsewhere(invite.roomCode)) { setJoiningLobby(false); return; }
    // Spotify-lobby: bekräfta Spotify-appen innan vi joinar. No lämnar
    // inviten orörd (körs FÖRE addFriend/removeInvite).
    if (await checkSpotifyLobbyGate(invite.roomCode)) { setJoiningLobby(false); return; }
    // Multiplayer v2 (Step 6): device choice BEFORE addFriend/removeInvite,
    // so backing out leaves the invite in the list.
    const inviteDevice = await askDevice(invite.roomCode, currentPlayerName, !!currentPlayerName);
    if (!inviteDevice.proceed) { setJoiningLobby(false); return; }
    setJoiningLobby(true);
    // Ömsesidig friend-add (Peter 2026-08-27): att acceptera lägger till
    // HOST:en på RECIPIENT:ens egna friends-lista också — host-sidans add
    // sker separat via LobbyScreen:s pending→confirmed-watcher när den här
    // spelaren dyker upp i lobbyns players[]. addFriend dedupar case-
    // insensitivt så det är säkert att anropa ovillkorligt.
    // Frys invite-listan innan removeInvite: dess realtime DELETE → reload
    // skulle annars setInvites([]) och blanka den öppna modalen till
    // "No invites yet". Guarden i reload:en hoppar över det medan detta är true.
    acceptInFlightRef.current = true;
    await addFriend(invite.fromPlayerName, invite.fromAvatarId);
    await removeInvite(invite.id);
    // Competition-rematch: stämpla rummet som seriens fortsättning så spel 1
    // chainar in i den lokalt seedade serien (leaderboardId + de sparade
    // spelen sattes av attach i CompetitionRematchActions handleAccept — att
    // acceptera är obligatoriskt före host:s start). Utan detta ser non-host
    // bara det spel som just spelats i Final leaderboard tills serien chainat
    // på spel 2. leaderboardId utelämnas (undefined = behåll det attach satte).
    if (inviteIsRematchLocked) void markSeriesContinues(invite.roomCode);
    // Navigera FÖRST — den transparenta modalen ligger ovanför nav-stacken (iOS)
    // så /lobby-pushen körs bakom den. Stäng modalen EFTER att pushen hunnit
    // landa (MODAL_SWAP_DELAY_MS) så den fadar direkt mot lobbyn istället för
    // att blotta Home-skärmen under slide-in-transitionen.
    await navigateBehindModal({
      pathname: '/lobby',
      params: {
        code: invite.roomCode,
        isHost: 'false',
        ...(inviteDevice.deviceMode ? { deviceMode: inviteDevice.deviceMode } : {}),
        // Låst competition-rematch: spegla host:s lås-params (annars renderas
        // lobbyn som vanlig multiplayer) + claima den pre-seedade raden.
        ...(inviteIsRematchLocked
          ? {
              lobbyType: 'multiplayer',
              rematchLocked: 'true',
              competitionRematch: 'true',
              ...(inviteRematchUid
                ? { carryOverPlayerId: `comp-${inviteRematchUid}` }
                : {}),
            }
          : {}),
      },
    });
  };

  // "Deny" (Peter 2026-08-27) — tyst avböjning, ingen host-notifiering.
  // Raden tas bara bort ur mottagarens inbox.
  const handleDenyInvite = async (invite: WaitingInvite) => {
    const updated = await removeInvite(invite.id);
    setInvites(updated);
  };

  // Accept-knappen (Peter 2026-08-27, ersatte hela-radens implicita accept).
  // Om host:s invite redan har mottagaren som friend (invite.alreadyFriend)
  // går det direkt igenom; annars visas ett consent-steg FÖRST eftersom
  // accepterandet lägger till en NY, ömsesidig friend-relation.
  const handleAcceptInvite = async (invite: WaitingInvite) => {
    if (invite.alreadyFriend) {
      await proceedAcceptInvite(invite);
      return;
    }
    quizVibeAlert(
      'Accept invitation?',
      'By accepting this invitation you will both 1. join the lobby and 2. accept that both of you will be added to each others QuizVibe friend list.',
      [
        { text: 'OK', onPress: () => joinAction.run(`accept-${invite.id}`, () => proceedAcceptInvite(invite)) },
        { text: 'Deny', style: 'destructive', onPress: () => handleDenyInvite(invite) },
        { text: 'Cancel', style: 'cancel' },
      ],
    );
  };

  const handleJoinWithCode = async () => {
    if (code.length < ROOM_CODE_LENGTH) return;
    // Existence-check mot Supabase rooms-tabellen. Saknas koden (eller är
    // den expired/game-started) visar vi Alert och stannar i formuläret
    // istället för att navigera.
    if (!(await isActiveRoom(code))) {
      // Remote 1v1-återinträde: rummet kan vara stängt (game_started) eller
      // dött (24h-expiry) medan MATCHEN lever sin egen 48h-livscykel. Om
      // koden pekar på en aktiv remote-match där JAG är deltagare (RLS
      // filtrerar) → gå direkt till solo-quizen (resume vid första
      // obesvarade frågan) istället för "Room not found".
      const remoteMatch = await getMatchByRoomCode(code);
      if (remoteMatch) {
        const userId = await getOwnUserId();
        const my = userId ? splitMatchForUser(remoteMatch, userId) : null;
        if (my) {
          if (my.me.finishedAt != null) {
            quizVibeAlert(
              'Already played',
              'You have already played your questions in this H2H match. Check "H2H" on the Home screen for the result.',
            );
            return;
          }
          await navigateBehindModal({ pathname: '/quiz', params: buildRemoteQuizParams(my) });
          return;
        }
      }
      if (await alertIfGameAlreadyStarted(code)) return;
      quizVibeAlert(
        'Room not found',
        'There is no Room code activated with this combination',
      );
      return;
    }
    // Own-lobby-check: samma user inloggad på två enheter och försöker joina
    // sin egen lobby från device B. Måste komma före capacity-checken så
    // användaren får det mer specifika felmeddelandet.
    if (await isOwnLobby(code, currentPlayerName)) {
      quizVibeAlert('Already in lobby', 'User already exists in the lobby');
      return;
    }
    // Two-device-guard: blockera om kontot redan är aktivt i en ANNAN lobby
    // (excludeCode=code → rejoin av samma lobby är tillåtet).
    if (await checkActiveElsewhere(code)) return;
    // Single-player-lobby: ingen plats att joina förrän host byter läge.
    if (await checkSinglePlayerLobby(code)) return;
    // Re-match-lobby: låst uppsättning — bara förra spelets spelare släpps in.
    if (await checkRematchLockedLobby(code, currentPlayerName)) return;
    // Capacity-check: om host:s lobby redan är full visar vi popup med text
    // som beror på Free vs Premium-host. Användaren stannar i join-formuläret.
    if (await checkLobbyCapacity(code)) return;
    // Spotify-lobby: self-attest-fråga redan här (Plan B — ingen OAuth), så
    // host:s auto-approve inte blockeras av en saknad attest.
    if (await checkSpotifyLobbyGate(code)) return;
    // Multiplayer v2 (Step 6): device choice, written in the join itself.
    const device = await askDevice(code, currentPlayerName, !!currentPlayerName);
    if (!device.proceed) return;
    await navigateBehindModal({
      pathname: '/lobby',
      params: { code, isHost: 'false', ...(device.deviceMode ? { deviceMode: device.deviceMode } : {}) },
    });
  };

  // Parsea och validera birth year. Returnerar null om input inte är ett
  // giltigt 4-siffrigt år inom tillåtet intervall.
  const parsedBirthYear = (() => {
    const n = parseInt(guestBirthYearText, 10);
    if (isNaN(n)) return null;
    if (n < MIN_BIRTH_YEAR || n > MAX_BIRTH_YEAR) return null;
    return n;
  })();

  // Sekventiella låsnings-gates: varje fält låses upp först när föregående
  // är klart. PlayerNamet måste *valideras* (inte bara skrivas) innan year
  // låses upp — det är hur vi visar progress mot lobbyn.
  const yearUnlocked = playerNameStatus === 'available';
  // Rumskoden låses upp när ett år valts (gäster har ingen assistance-väljare).
  const codeUnlocked = yearUnlocked && parsedBirthYear !== null;

  const isGuestFormValid =
    playerNameStatus === 'available' &&
    parsedBirthYear !== null &&
    code.length === ROOM_CODE_LENGTH;

  // Guest-host-formen saknar rumkod (koden genereras vid submit) —
  // giltig så fort namnet validerats och år valts.
  const isGuestHostFormValid =
    playerNameStatus === 'available' && parsedBirthYear !== null;

  // Synkron spegel av guestName så ett sent RPC-svar kan avgöra om fältet
  // ändrats medan uniqueness-checken var i luften.
  const guestNameRef = useRef(guestName);
  guestNameRef.current = guestName;

  // Delas av guest-JOIN- och guest-HOST-formen. Speglar Register-formens
  // handleRegCheckPlayerName: lokal validering först, sedan riktig
  // uniqueness-check mot Supabase (player_name_exists) så en guest inte kan
  // ta ett registrerat PlayerName.
  // `value` = ett nyss bekräftat namn från Focused Input View. Det skickas in
  // direkt i stället för att läsas ur guestName-state, som inte hunnit
  // uppdateras i den här closuren (annars kontrolleras det GAMLA namnet).
  // OBS: anropa aldrig som `onPress={handleCheckPlayerName}` — då blir
  // Pressable-eventet `value`.
  const handleCheckPlayerName = async (value?: string) => {
    const trimmed = (value ?? guestName).trim();
    if (!trimmed) return;
    // Auto-inserta dash om användaren bara typat letters innan Check —
    // dashen är "fixed" i format-spec:en så användaren ska inte behöva
    // tänka på den manuellt.
    const normalized = normalizePlayerName(trimmed);
    if (normalized !== guestNameRef.current) setGuestName(normalized);
    guestNameRef.current = normalized;
    Keyboard.dismiss();
    setPlayerNameStatus('checking');
    const localResult = validatePlayerName(normalized);
    if (localResult !== 'available') {
      setPlayerNameStatus(localResult);
      return;
    }
    let result: 'available' | 'taken' = 'available';
    try {
      result = (await playerNameExists(normalized)) ? 'taken' : 'available';
    } catch {
      // Nätverksfel: fail-open som Register-formen.
    }
    // Användaren har skrivit om namnet under checken → släng svaret
    // (tangenttryck har redan satt status 'idle').
    if (guestNameRef.current !== normalized) return;
    setPlayerNameStatus(result);
  };

  // Rensa namnet och låt användaren skriva eget. Status faller till 'idle'
  // så Year-låset stängs igen tills nytt namn validerats via Check.
  // Refokuserar fältet så CodeKeyboard:n stannar uppe direkt — eftersom
  // det är ett in-app-keyboard pushar inte layouten upp som system-keyb.
  const handleGuestRemoveName = () => {
    setGuestName('');
    setPlayerNameStatus('idle');
    setPlayerNameKbMode('letter');
    playerNameLettersRef.current?.focus();
  };

  // Focused Input View (Guest Host): tapp på namnet öppnar vyn med nuvarande
  // namn, "Change name" öppnar den tom. Cancel lämnar namnet orört.
  const openNameEditor = (initial: string) => {
    Keyboard.dismiss();
    setNameEditor({ key: Date.now(), initial });
  };

  // Lokal validering inne i vyn — samma regler som Check (validatePlayerName),
  // så ett ogiltigt namn stoppas innan vyn stängs.
  const validateNameEditor = (value: string): string | null => {
    const result = validatePlayerName(value);
    if (result === 'invalid') return 'That name can’t be used — try another';
    if (result === 'taken') return 'That name is taken — try another';
    return null;
  };

  // Confirm: stäng vyn, skriv namnet och kör den vanliga kontrollen (lokal +
  // player_name_exists) på DET bekräftade värdet. Oförändrat redan godkänt
  // namn → ingen ny kontroll.
  const handleNameEditorConfirm = (value: string) => {
    setNameEditor(null);
    if (value === guestNameRef.current && playerNameStatus === 'available') return;
    setGuestName(value);
    setPlayerNameKbMode('letter');
    void handleCheckPlayerName(value);
  };

  // Auto-generera-helper: skickar nya namnet till state + status='available'
  // (förvaliderat mot TAKEN_PLAYER_NAMES + profanity i generatePlayerName).
  const applyGenerated = (generated: string) => {
    setGuestName(generated);
    setPlayerNameStatus('available');
    Keyboard.dismiss();
  };

  // Generera ett gästnamn "Guest-1234567" (Home v2, 2026-10-16 — ersätter
  // "GuestA-1234567"). Unikheten vilar inte på slumpen ensam: kandidaten
  // undviker mock-listan + namnen i lobbyn (guest-JOIN) och kontrolleras
  // sedan mot servern (player_name_exists). Krock → nytt nummer, max 4
  // försök; nätverksfel fail-open:ar som vanliga Check.
  const generateGuestName = async (first?: string): Promise<string> => {
    const lobbyPlayers = step === 'guest' && code.length === ROOM_CODE_LENGTH
      ? await getLobbyPlayers(code).catch(() => null)
      : null;
    const taken = new Set(TAKEN_PLAYER_NAMES);
    for (const p of lobbyPlayers ?? []) taken.add(p.name.trim().toLowerCase());
    // En slumpad bokstav ("A-1234567", 2026-10-21) — undvik bokstäver som
    // andra gäster i lobbyn redan har.
    const excludeLetters = extractTakenGuestLetters((lobbyPlayers ?? []).filter((p) => !p.hasLeft).map((p) => p.name));
    // `first` = redan visat namn (instant-fyllningen): behåll det om det
    // klarar lobby-kollen, annars nytt.
    const firstOk =
      !!first &&
      !taken.has(first.toLowerCase()) &&
      !excludeLetters.has(first.charAt(0));
    let candidate = firstOk
      ? first
      : generatePlayerName(taken, { singleLetter: true, excludeLetters });
    for (let attempt = 0; attempt < 4; attempt++) {
      let exists = false;
      try {
        exists = await playerNameExists(candidate);
      } catch {
        exists = false;
      }
      if (!exists) return candidate;
      taken.add(candidate.toLowerCase());
      candidate = generatePlayerName(taken, { singleLetter: true, excludeLetters });
    }
    return candidate;
  };

  // Fyll ett gästnamn DIREKT (lokal generering, inget nätverk) och
  // verifiera det mot lobby + server i bakgrunden (Peter 2026-10-21: väntan
  // på player_name_exists gav 3-4 s tomt fält när formuläret öppnades).
  // Krockar namnet — ~1 på 260M — byts det tyst, men bara om fältet
  // fortfarande visar just det namnet (användaren kan ha hunnit ändra).
  const fillGuestNameInstant = (opts?: { dismissKeyboard?: boolean }) => {
    const candidate = generatePlayerName(TAKEN_PLAYER_NAMES, { singleLetter: true });
    setGuestName(candidate);
    setPlayerNameStatus('available');
    if (opts?.dismissKeyboard) Keyboard.dismiss();
    void generateGuestName(candidate).then((verified) => {
      if (verified !== candidate && guestNameRef.current === candidate) {
        setGuestName(verified);
        setPlayerNameStatus('available');
      }
    });
  };

  // "Generate another" (f.d. Auto-generate). Två branches:
  //   • Fältet tomt → nytt "Guest-1234567" direkt.
  //   • Användaren har typat egna letters → fråga om de ska behållas
  //     (Keep letters randomiserar bara siffrorna) eller ersättas.
  const handleGuestGenerateName = async () => {
    const trimmedLetters = getPlayerNameLetters(guestName.trim());
    const isOwnLetters = trimmedLetters.length > 0 && trimmedLetters !== 'Guest';
    if (isOwnLetters) {
      quizVibeAlert(
        'Generate another name',
        'Keep the letters you typed?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Replace all',
            onPress: () => fillGuestNameInstant({ dismissKeyboard: true }),
          },
          {
            text: 'Keep letters',
            onPress: () => applyGenerated(generatePlayerName(TAKEN_PLAYER_NAMES, { keepLetters: trimmedLetters })),
          },
        ],
      );
      return;
    }
    fillGuestNameInstant({ dismissKeyboard: true });
  };

  // CodeKeyboard skickar tecknet hit. Letter/digit dispatch:as via
  // playerName-helpers så format-reglerna upprätthålls per tangenttryck:
  //   • Letters: A–Z, första versal/resten gemener, max 10, låst när dash finns.
  //   • Digits:  0–9, max 7, kräver minst 1 letter (auto-insertar dash).
  const handlePlayerNameKeyPress = (char: string) => {
    setGuestName((prev) =>
      playerNameKbMode === 'letter'
        ? appendPlayerNameLetter(prev, char)
        : appendPlayerNameDigit(prev, char),
    );
    if (playerNameStatus !== 'idle') setPlayerNameStatus('idle');
  };

  // Backspace dispatchas per fokuserat fält så letter-fältet aldrig
  // muteras när digits finns (skyddar mot orphan-digits utan letters).
  const handlePlayerNameBackspace = () => {
    setGuestName((prev) =>
      playerNameKbMode === 'letter'
        ? backspacePlayerNameLetters(prev)
        : backspacePlayerNameDigits(prev),
    );
    if (playerNameStatus !== 'idle') setPlayerNameStatus('idle');
  };

  const togglePlayerNameKbMode = () => {
    // Digit-mode är låst tills letter-sektionen har minst 1 tecken — toggle
    // är no-op i det läget (knappen renderas dimmad via modeToggleDisabled).
    if (guestName.length === 0 && playerNameKbMode === 'letter') return;
    if (playerNameKbMode === 'letter') {
      setPlayerNameKbMode('digit');
      playerNameDigitsRef.current?.focus();
    } else {
      setPlayerNameKbMode('letter');
      playerNameLettersRef.current?.focus();
    }
  };

  // Auto-fyll Player Name när användaren går in i guest-steget och fältet
  // är tomt. Genererar ett unikt namn (verifierat mot mock TAKEN_PLAYER_NAMES)
  // och markerar status som 'available' så användaren kan gå direkt till
  // year of birth (namnet kontrolleras mot lobby + server i generateGuestName).
  // Manuell ändring återställer status till
  // 'idle' via handleGuestNameChange och kräver Check innan formuläret går vidare.
  useEffect(() => {
    const wasGuest = prevGuestStepRef.current;
    const inGuestStep = step === 'guest' || step === 'guest-host';
    prevGuestStepRef.current = inGuestStep;
    if (inGuestStep && !wasGuest && guestName === '') {
      // Namnet syns direkt; server-kollen sker i bakgrunden.
      fillGuestNameInstant();
    }
    // fillGuestNameInstant läser bara step/code, som redan står i deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, guestName, code]);

  const handleJoinAsGuest = async () => {
    if (!isGuestFormValid || parsedBirthYear === null) return;
    // Existence-check mot Supabase rooms-tabellen. PlayerName-uniqueness
    // kollas redan vid Check (handleCheckPlayerName → player_name_exists).
    if (!(await isActiveRoom(code))) {
      if (await alertIfGameAlreadyStarted(code)) return;
      quizVibeAlert(
        'Room not found',
        'There is no Room code activated with this combination',
      );
      return;
    }
    // IndDev-blocket för självanslutna guests borttaget (policy 2026-08-06):
    // guests med egen enhet får joina IndDev-lobbies. Endast host-TILLAGDA
    // guests är blockerade från IndDev (de saknar enhet) — enforcas i Lobby.
    //
    // Remote 1vs1-gate (2026-08-08): läget spelas ENBART av QuizVibe-users
    // mot varandra. Guest-formen är per definition guest-läge, så den
    // blockeras ALLTID mot 1v1-lobbies — även om enheten råkar ha en
    // inloggad profil (en registrerad user som spelar som Guest är lika
    // utestängd som en ren guest).
    //
    // Signalen läses från rooms-raden (`is_remote_1v1`, migration 0031),
    // INTE från lobby_settings.game_mode: rums-raden skrivs atomiskt vid
    // skapandet innan någon join är möjlig, medan lobby_settings skrivs
    // genom en 300ms-debounce och gjorde gaten fail-open i ~1s efter att
    // lobbyn skapats. Nu finns ingen race — svaret är alltid definitivt.
    //
    // Rum skapade FÖRE 0031 saknar kolumnen och resolvar till false; de
    // fångas av lobby-backstoppen och försvinner själva inom 24h
    // (expires_at). Ingen backfill behövs.
    const roomMeta = await getRoomMeta(code);
    if (roomMeta?.isRemote1v1) {
      // Skicka med de ifyllda fälten så Cancel i auth-formuläret kan
      // återställa guest-formen i stället för att kasta bort allt.
      onRemoteAccountRequired?.('join', {
        guestName,
        guestBirthYearText,
        guestAssistance,
      });
      return;
    }
    // Spotify pre-join-gate borttagen (Plan B 2026-07-22): inget konto krävs —
    // guests kan self-attesta Spotify i lobbyn. (Spotify DJ är dessutom
    // IndDev-only, så guest-fallet fångas redan av IndDev-blocket ovan.)
    // Own-lobby-check: jämför mot guestName (identiteten användaren joinar
    // med via guest-formen) ELLER currentPlayerName (om inloggad). Fångar
    // både den inloggade-på-två-enheter-fallen och den explicita "joina egen
    // lobby som guest"-fallet om de råkar typa in sin egen playerName.
    const guestIdentity = guestName.trim();
    const ownByLogin = await isOwnLobby(code, currentPlayerName);
    const ownByGuest = guestIdentity ? await isOwnLobby(code, guestIdentity) : false;
    if (ownByLogin || ownByGuest) {
      quizVibeAlert('Already in lobby', 'User already exists in the lobby');
      return;
    }
    // Two-device-guard: en inloggad user som joinar via guest-formen har ändå
    // sitt riktiga (icke-anon) konto → blockera om det redan är aktivt i en
    // annan lobby. Rena gäster (anon) resolvar till [] och släpps igenom.
    if (await checkActiveElsewhere(code)) return;
    // Single-player-lobby: speglar handleJoinWithCode.
    if (await checkSinglePlayerLobby(code)) return;
    // Re-match-lobby: speglar handleJoinWithCode. En gäst som VAR med i
    // förra spelet har en pre-seedad rad och matchar på sitt guest-namn.
    if (await checkRematchLockedLobby(code, guestIdentity || currentPlayerName)) return;
    // Capacity-check: speglar handleJoinWithCode — full lobby visar popup
    // istället för att skicka in gästen som ändå skulle få "lobby is full"
    // när de hamnade i Lobby-vyn.
    if (await checkLobbyCapacity(code)) return;
    // Multiplayer v2 (Step 6): device choice. The guest form is guest mode
    // (type 'guest') even on a device with a profile → isRegistered false.
    const guestDevice = await askDevice(code, normalizePlayerName(guestIdentity), false);
    if (!guestDevice.proceed) return;
    // Auto-fill-detektion: format `GuestA-1234567` — "Guest"-prefix + 1
    // versal random + dash + 7 digits. Om användaren ändrat namnet
    // manuellt blir flaggan false.
    const autofilled = /^(?:Guest[A-Z]?|[A-Z])-\d{7}$/.test(guestName.trim());
    track('guest_name_created', { autofilled, assistance: guestAssistance });
    await navigateBehindModal({
      pathname: '/lobby',
      params: {
        code,
        isHost: 'false',
        asGuest: 'true',
        // normalizePlayerName strippar ev. trailing dash så lobby visar
        // "Anna" istället för "Anna-" när inga digits finns.
        guestName: normalizePlayerName(guestName.trim()),
        guestBirthYear: String(parsedBirthYear),
        guestAssistance: guestAssistance,
        ...(guestDevice.deviceMode ? { deviceMode: guestDevice.deviceMode } : {}),
      },
    });
  };

  // "Start Game as Guest" — guest-HOST-flödet. Speglar HomeScreen:s
  // handleCreateGame minus credit-gaten (guest hosts förbrukar aldrig
  // credits; begränsningen ligger i lobbyns låsta settings + att Play
  // Again saknas — nytt spel kräver att hela proceduren görs om).
  // Fungerar för både utloggade och inloggade users — en inloggad user
  // som väljer denna väg spelar under Guest-identiteten, inte sin profil.
  const handleStartGameAsGuestHost = async () => {
    if (!isGuestHostFormValid || parsedBirthYear === null) return;
    // Belt-and-suspenders: Remote 1vs1 spelas enbart av QuizVibe-users mot
    // varandra, så guest-hosting når det ALDRIG — oavsett om enheten har en
    // inloggad profil. Panelens Remote-rad är redan låst (utloggad) eller
    // helt dold (inloggad), men guestLobbyType är sessions-state så en
    // stale '1v1' får inte slinka igenom hit.
    if (guestHostLobbyType === '1v1') {
      onRemoteAccountRequired?.('host');
      return;
    }
    // Anon-session KRÄVS före registerActiveRoom — utan Supabase-session
    // no-op:ar room-INSERT:en tyst (mockActiveRooms varnar bara) och
    // joiners skulle få "Room not found" på en kod hosten sitter i.
    // ensureAuthSession är idempotent: inloggade users behåller sin
    // riktiga session, utloggade får en anonym via anon-signup.
    const user = await ensureAuthSession();
    if (!user) {
      quizVibeAlert(
        'Could not start',
        'Please check your connection and try again.',
      );
      return;
    }
    // Ett konto, ett spel åt gången — gäller även en inloggad user som
    // hostar som Guest (raden bär kontots user_id). Rena gäster passerar.
    if (await checkActiveElsewhere()) return;
    const hostName = normalizePlayerName(guestName.trim());
    const newCode = generateRoomCode();
    // Guest host är alltid Free-nivå: max 4 spelare, ingen premium.
    // Returvärdet MÅSTE kontrolleras — en tyst no-op (session-glitch/
    // nätverksfel) ger annars en fantom-lobby som joiners inte hittar
    // ("Room not found"-buggen 2026-08-07).
    const roomRegistered = await registerActiveRoom(newCode, {
      maxPlayers: 4,
      hostIsPremium: false,
      currentPlayerCount: 1,
      hostPlayerName: hostName,
      gameStarted: false,
      // Guest-hosting når aldrig Remote 1vs1 — guarden ovan returnerar för
      // '1v1' (läget är QuizVibe-users-only). Alltid en standard-lobby.
      isRemote1v1: false,
    });
    if (!roomRegistered) {
      quizVibeAlert(
        'Could not create game lobby',
        'The room could not be registered. Check your connection and try again.',
      );
      return;
    }
    // Samma fresh-slate-cleanup som handleCreateGame — se kommentaren där.
    clearLeftPlayers(newCode);
    clearLobbyPlayers(newCode);
    clearLobbySettings(newCode);
    clearEjected(newCode);
    clearGameStarted(newCode);
    const autofilled = /^(?:Guest[A-Z]?|[A-Z])-\d{7}$/.test(guestName.trim());
    track('guest_name_created', { autofilled, assistance: guestAssistance });
    track('room_code_created', { guestHost: true });
    await navigateBehindModal({
      pathname: '/lobby',
      params: {
        code: newCode,
        isHost: 'true',
        guestHost: 'true',
        guestName: hostName,
        guestBirthYear: String(parsedBirthYear),
        // Guest host väljer assistance på formen sedan 2026-08-08 (var
        // hårdkodad Full) — seedar host-kortet i LobbyScreen.
        guestAssistance,
        // Vald lobbytyp ('single' | 'multiplayer') seedar lobbyns Game Mode.
        // Aldrig '1v1' — guarden ovan returnerar för det (remote 1vs1 är
        // QuizVibe-users-only sedan 2026-08-08).
        lobbyType: guestHostLobbyType,
      },
    });
  };

  // Check / ✓ till höger om namnfältet — delas av guest- och guest-host-
  // formen. Arrow-wrap: handleCheckPlayerName tar ett valfritt värde.
  const playerNameCheckButton = (
    <TouchableOpacity
      onPress={() => handleCheckPlayerName()}
      disabled={!guestName.trim() || playerNameStatus === 'checking' || playerNameStatus === 'available'}
      style={[
        modal.checkBtn,
        modal.checkBtnPlayerName,
        (!guestName.trim() || playerNameStatus === 'checking') && modal.checkBtnDisabled,
        playerNameStatus === 'available' && modal.checkBtnDone,
      ]}
    >
      <Text
        style={[
          modal.checkBtnText,
          playerNameStatus === 'available' && modal.checkBtnTextDone,
        ]}
      >
        {playerNameStatus === 'checking' ? '…'
          : playerNameStatus === 'available' ? '✓'
          : 'Check'}
      </Text>
    </TouchableOpacity>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={modal.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={modal.sheet}>
          {step !== 'choose' && (
            <TouchableOpacity
              onPress={() => {
                // Guest-flödena är meant som snabb-vägar: chooser:s
                // andra alternativ (Room Code / Waiting Invites) är inte
                // relevanta för någon som valt guest. Back stänger
                // modalen istället för att leda tillbaka till chooser:n.
                if (step === 'device') {
                  finishDeviceStep(null);
                } else if (step === 'guest' || step === 'guest-host') {
                  onClose();
                } else {
                  setStep('choose');
                }
              }}
              style={modal.backBtn}
              hitSlop={10}
            >
              <Text style={modal.backText}>← Back</Text>
            </TouchableOpacity>
          )}

          {step === 'choose' && (
            <>
              <Text style={modal.title}>Join Game</Text>
              <Text style={modal.subtitle}>Pick how you want to join</Text>
              <View style={modal.choiceList}>
                <ChoiceRow
                  icon={(c) => <KeyOutlineIcon size={22} color={c ?? Colors.warning} />}
                  label="Join with Room Code"
                  subtitle="Enter a code shared by the host"
                  onPress={() => setStep('code')}
                />
                <ChoiceRow
                  icon={(c) => <EnvelopeOutlineIcon size={22} color={c ?? Colors.textSecondary} />}
                  label="Join Waiting Invites"
                  subtitle="See invites hosts have sent you"
                  disabled={invites.length === 0}
                  showUpdate={hasNewInvite && invites.length > 0}
                  onPress={() => {
                    if (invites.length === 0) {
                      quizVibeAlert(
                        'No Waiting Invites',
                        "You don't have any pending invites yet. When a host sends you one, it will appear here.",
                      );
                      return;
                    }
                    setStep('invites');
                  }}
                />
                {!hideGuest && (
                  <ChoiceRow
                    icon={(c) => <ProfileOutlineIcon size={22} color={c ?? Colors.textSecondary} />}
                    label="Join as Guest"
                    subtitle="No account — just pick a Player Name"
                    onPress={() => setStep('guest')}
                  />
                )}
              </View>
            </>
          )}

          {step === 'code' && (
            <>
              <Text style={modal.title}>Enter Room Code</Text>
              <Text style={modal.subtitle}>Ask the host for the code</Text>
              {/* Samma 6-cell-layout som i guest-steget: 2 bokstäver +
                  bindestreck + 2 siffror + bindestreck + 2 trailing
                  bokstäver. Cell 0–1 och 4–5 visar bokstavstangentbord,
                  2–3 sifferkeypad. Auto-fokus hoppar framåt vid input
                  och bakåt vid backspace. */}
              <View style={modal.codeCellRow}>
                {(() => {
                  const nextEmpty = codeCells.findIndex((c) => !c);
                  return codeCells.map((cell, i) => {
                    const isLetterCell = isLetterCellIndex(i);
                    const isNextCell = i === nextEmpty;
                    return (
                      <React.Fragment key={i}>
                        <TextInput
                          ref={(ref) => { codeRefs.current[i] = ref; }}
                          style={[
                            modal.codeCell,
                            !!cell && modal.codeCellFilled,
                            isNextCell && !cell && modal.codeCellActive,
                          ]}
                          value={cell}
                          onChangeText={(t) => handleCodeCellChange(i, t)}
                          onKeyPress={(e) => handleCodeCellKeyPress(i, e.nativeEvent.key)}
                          maxLength={1}
                          // System-tangentbord helt avstängt — CodeKeyboard
                          // (custom in-app, render:as nedanför cellerna) är
                          // input-mekanism. Garanterar strikt content (bara A–Z
                          // i letter-celler, bara 0–9 i digit-celler) utan
                          // 123/ABC-switchar, samt konstant höjd så modal-
                          // layouten aldrig reflowar mellan letter↔digit-mode.
                          showSoftInputOnFocus={false}
                          // Sekventiell fokus — handleCellFocus snäpper tillbaka
                          // till next-empty-cell om användaren tappar nån annan.
                          onFocus={() => handleCellFocus(i)}
                          autoCapitalize={isLetterCell ? 'characters' : 'none'}
                          autoCorrect={false}
                          spellCheck={false}
                          selectTextOnFocus
                          autoFocus={i === 0}
                        />
                        {(i === ROOM_CODE_LEADING_LETTERS - 1 ||
                          i === ROOM_CODE_LEADING_LETTERS + ROOM_CODE_DIGITS - 1) && (
                          <Text style={modal.codeDash}>–</Text>
                        )}
                      </React.Fragment>
                    );
                  });
                })()}
              </View>
              <View style={modal.pasteCodeRow}>
                <PasteCodeButton onText={(t) => handlePastedCode(t)} />
              </View>
              {focusedCodeIdx !== null && (
                <CodeKeyboard
                  mode={isLetterCellIndex(focusedCodeIdx) ? 'letter' : 'digit'}
                  onPress={handleCustomCharPress}
                  onBackspace={handleCustomBackspace}
                />
              )}
              {/* Guld primär-CTA (som Log in / Register / gästformuläret)
                  när koden är komplett; dämpad navy annars. Samma
                  aktiveringsvillkor som förut. */}
              {(() => {
                const ready = code.length >= ROOM_CODE_LENGTH;
                return (
                  <TouchableOpacity
                    style={[modal.joinBtn, ready ? modal.joinBtnGold : modal.joinBtnDisabled]}
                    onPress={() => runJoin('join-code', 'Joining Game Lobby…', handleJoinWithCode)}
                    disabled={!ready || joinAction.busy}
                  >
                    {ready && <MetallicGoldFill />}
                    <LoadingContent loading={joinAction.isBusy('join-code')} color="#000000">
                      <Text
                        style={[
                          modal.joinBtnText,
                          ready ? modal.joinBtnGoldText : modal.joinBtnTextDisabled,
                        ]}
                      >
                        Join Game Lobby
                      </Text>
                    </LoadingContent>
                  </TouchableOpacity>
                );
              })()}
            </>
          )}

          {step === 'device' && (
            <View style={modal.deviceStep}>
              <View style={modal.deviceHeader}>
                <Text style={modal.deviceTitle}>How will you play?</Text>
                <Text style={modal.subtitle}>Choose where you want to answer questions.</Text>
              </View>
              <View style={modal.deviceCards}>
                <DeviceCard
                  icon={(color) => <PhoneOutlineIcon size={34} color={color} />}
                  label="On my own device"
                  subtitle="Play and answer on this phone."
                  disabled={deviceChecking}
                  onPress={() => { void handleDeviceChoice('own'); }}
                />
                <DeviceCard
                  icon={(color) => <GroupOutlineIcon size={34} color={color} />}
                  label="On the host's device"
                  subtitle="Take turns answering on the host's phone."
                  disabled={deviceChecking}
                  onPress={() => { void handleDeviceChoice('host'); }}
                />
              </View>
            </View>
          )}

          {step === 'invites' && (
            <>
              <Text style={modal.title}>Waiting Invites</Text>
              <Text style={modal.subtitle}>Invites that hosts have sent you</Text>
              {invites.length === 0 ? (
                <View style={modal.emptyState}>
                  <Text style={modal.emptyIcon}>📭</Text>
                  <Text style={modal.emptyText}>No invites yet</Text>
                  <Text style={modal.emptySubtext}>
                    When a host shares a room with you, it will appear here.
                  </Text>
                </View>
              ) : (
                invites.map((inv) => {
                  const gameMode = inviteGameModes[inv.roomCode];
                  // Marathon re-match-invite ("Continue with new Game") bär
                  // tabellnamnet → badgen säger "Marathon table" i stället för
                  // den härledda lobbytypen, och namnet visas under Room Code.
                  const isMarathon = !!inv.competitionName;
                  return (
                  <View key={inv.id} style={modal.inviteRow}>
                    {/* Spelläge-badge i övre högra hörnet (Peter 2026-09-09):
                        Single Player / Multiplayer / H2H — eller "Marathon
                        table" för en marathon-invite. Renderas först när läget
                        resolvats ur rums-metadatan (marathon-badgen direkt). */}
                    {isMarathon ? (
                      <View style={modal.inviteGameModeBadge}>
                        <Text style={modal.inviteGameModeText}>Marathon table</Text>
                      </View>
                    ) : gameMode !== undefined ? (
                      <View style={modal.inviteGameModeBadge}>
                        <Text style={modal.inviteGameModeText}>
                          {INVITE_GAME_MODE_LABEL[gameMode]}
                        </Text>
                      </View>
                    ) : null}
                    {/* Emoji + info på övre raden; Deny/Accept flyttade till egen
                        rad längst ned (Peter 2026-09-02) så hela bredden är fri
                        för PlayerName-raderna. */}
                    <View style={modal.inviteMain}>
                      {/* Avatar-ikonen för avsändaren (samma <Avatar> som
                          leaderboard/PlayerRow — Q-marken som fallback för
                          registrerade users, deras valda emoji annars). */}
                      <Avatar
                        emoji={getAvatarEmojiById(inv.fromAvatarId)}
                        name={inv.fromPlayerName}
                        size={40}
                        useBrandFallback
                      />
                      <View style={{ flex: 1 }}>
                        {/* Tidsstämpel för när inbjudan skickades (YYYY-MM-DD HH:MM). */}
                        <Text style={modal.inviteTimestamp}>
                          {formatInviteTimestamp(inv.sentAt)}
                        </Text>
                        {/* PlayerName på EN rad (krymper vid behov) — Room Code är
                            det prominenta headline-elementet under. */}
                        <Text
                          style={modal.inviteFrom}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.7}
                        >
                          {inv.fromPlayerName}
                        </Text>
                        <Text style={modal.inviteCode}>Room {formatRoomCode(inv.roomCode)}</Text>
                        {isMarathon && (
                          <Text style={modal.inviteMarathonName} numberOfLines={1}>
                            {inv.competitionName}
                          </Text>
                        )}
                      </View>
                    </View>
                    <View style={modal.inviteActions}>
                      <TouchableOpacity
                        style={modal.inviteDenyBtn}
                        activeOpacity={0.7}
                        onPress={() => handleDenyInvite(inv)}
                      >
                        <Text style={modal.inviteDenyText}>Deny</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={modal.inviteAcceptBtn}
                        activeOpacity={0.7}
                        onPress={() => joinAction.run(`accept-${inv.id}`, () => handleAcceptInvite(inv))}
                        disabled={joinAction.busy}
                      >
                        <LoadingContent loading={joinAction.isBusy(`accept-${inv.id}`)} color="#fff">
                          <Text style={modal.inviteAcceptText}>Accept</Text>
                        </LoadingContent>
                      </TouchableOpacity>
                    </View>
                  </View>
                  );
                })
              )}
            </>
          )}

          {(step === 'guest' || step === 'guest-host') && (
            <>
              {/* Guest-JOIN och guest-HOST delar samma form-stomme (PlayerName
                  split-field + Year of birth) — samma state/handlers. Delarna
                  som skiljer (titel, assistance, room code, fasta settings-
                  rader, submit) gate:as på step nedan.
                  På korta skärmar (< 700 px) göms titel + subtitel medan det
                  custom CodeKeyboardet är uppe, så fältet som skrivs in ryms
                  ovanför tangentbordet. På högre skärmar visas de alltid. */}
              {!(SCREEN_HEIGHT < 700 && (playerNameFocused || focusedCodeIdx !== null)) && (
                <>
                  <Text style={modal.title}>
                    {step === 'guest-host' ? 'Start Game - Guest login' : 'Join as Guest'}
                  </Text>
                  <Text style={modal.subtitle}>
                    {step === 'guest-host'
                      ? 'Host a game without an account'
                      : 'Enter your details to join the game.'}
                  </Text>
                </>
              )}

              <ScrollView
                ref={guestScrollRef}
                keyboardShouldPersistTaps="handled"
                // flexShrink: 1 låter ScrollView:n krympa när PlayerName- eller
                // Room Code-fältets custom CodeKeyboard tar plats nedanför.
                // maxHeight sänks på korta skärmar (äldre iPhones) så fält +
                // tangentbord ryms inom sheet:ens maxHeight (90 %).
                style={{ flexShrink: 1, maxHeight: SCREEN_HEIGHT < 700 ? 240 : 420 }}
                // paddingBottom: rumskods-rutorna är sista innehållet; utan luft
                // under dem klipptes deras nederkant av ScrollView-kanten när
                // scrollToEnd landat (Peter 2026-11-13).
                contentContainerStyle={{ gap: Spacing.md, paddingBottom: Spacing.sm }}
              >
                {/* PlayerName — split-field: [Letters] – [Digits] [Check].
                    Två separata TextInputs så användaren ser tydligt
                    var letter-sektionen slutar och digit-sektionen börjar.
                    State-värdet (`guestName`) håller sammansatt format
                    "Abcd-123" som källa; fälten visar derived getters. */}
                <View style={modal.fieldGroup}>
                  {/* Home v2-gästformulär (2026-10-16): enkla etiketter i title
                      case, guld kant = ifyllt + giltigt (aldrig vid fel). */}
                  <Text style={modal.formLabel}>Your name</Text>
                  {/* EN visuell ruta (Home v2, 2026-10-16): bokstäver + "-" +
                      siffror läses som "Guest-1234567", med ✓/Check inuti.
                      Under huven är det fortfarande två TextInputs (bokstäver
                      resp. siffror) — samma input-logik och validering som
                      förut. Blå kant = fokus, guld kant + guld ✓ = giltigt. */}
                  {step === 'guest-host' ? (
                    // Guest Host: fältet visar bara det bekräftade namnet. Tapp
                    // öppnar Focused Input View (overlay nedan) — inget
                    // tangentbord i formuläret. pointerEvents="none" så de
                    // underliggande TextInputs aldrig tar fokus.
                    <View style={modal.focusedNameRow}>
                      <Pressable
                        style={modal.focusedNameTap}
                        onPress={() => openNameEditor(guestName)}
                        disabled={playerNameStatus === 'checking'}
                        accessibilityRole="button"
                        accessibilityLabel="Edit your name"
                      >
                        <View pointerEvents="none">
                          <PlayerNameInput
                            letters={getPlayerNameLetters(guestName)}
                            digits={getPlayerNameDigits(guestName)}
                            focusedField={null}
                            done={playerNameStatus === 'available'}
                            lettersEditable={false}
                            digitsEditable={false}
                            digitsDimmed={getPlayerNameLetters(guestName).length === 0}
                            onLettersFocus={() => {}}
                            onDigitsFocus={() => {}}
                            onBlur={() => {}}
                          />
                        </View>
                      </Pressable>
                      {playerNameCheckButton}
                    </View>
                  ) : (
                  <PlayerNameInput
                    letters={getPlayerNameLetters(guestName)}
                    digits={getPlayerNameDigits(guestName)}
                    lettersRef={playerNameLettersRef}
                    digitsRef={playerNameDigitsRef}
                    focusedField={
                      playerNameFocused && playerNameStatus !== 'available' ? playerNameKbMode : null
                    }
                    done={playerNameStatus === 'available'}
                    lettersEditable={playerNameStatus !== 'checking'}
                    digitsEditable={playerNameStatus !== 'checking' && getPlayerNameLetters(guestName).length > 0}
                    digitsDimmed={getPlayerNameLetters(guestName).length === 0}
                    onLettersFocus={() => {
                      setFocusedCodeIdx(null);
                      setPlayerNameKbMode('letter');
                      setPlayerNameFocused(true);
                      // Scrolla PlayerName (formens första fält) till toppen
                      // så det syns ovanför CodeKeyboardet på korta skärmar.
                      requestAnimationFrame(() => {
                        guestScrollRef.current?.scrollTo({ y: 0, animated: true });
                      });
                    }}
                    onDigitsFocus={() => {
                      if (getPlayerNameLetters(guestName).length === 0) {
                        // Bokstäver först — flytta tillbaka fokus.
                        playerNameLettersRef.current?.focus();
                        return;
                      }
                      setFocusedCodeIdx(null);
                      setPlayerNameKbMode('digit');
                      setPlayerNameFocused(true);
                      requestAnimationFrame(() => {
                        guestScrollRef.current?.scrollTo({ y: 0, animated: true });
                      });
                    }}
                    onBlur={() => setPlayerNameFocused(false)}
                    trailing={playerNameCheckButton}
                  />
                  )}
                  {/* Sekundära åtgärder under namnfältet — Remove (töm och skriv
                      eget namn) är aktiv så fort fältet har innehåll. "Generate
                      another" (f.d. Auto-generate) är ALLTID aktiv
                      (förutom under checking) — när användaren har typat
                      letters visas en "Try to keep PlayerName letters?"-prompt
                      innan namnet genereras. */}
                  <View style={modal.playerNameActionRow}>
                    <TouchableOpacity
                      // Guest Host: "Change name" öppnar Focused Input View
                      // tom; Cancel där behåller nuvarande namn.
                      onPress={step === 'guest-host' ? () => openNameEditor('') : handleGuestRemoveName}
                      disabled={guestName.length === 0 || playerNameStatus === 'checking'}
                      style={[
                        modal.nameActionBtn,
                        (guestName.length === 0 || playerNameStatus === 'checking') &&
                          modal.nameActionBtnDisabled,
                      ]}
                    >
                      <Text style={modal.nameActionBtnText}>Change name</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={handleGuestGenerateName}
                      disabled={playerNameStatus === 'checking'}
                      style={[
                        modal.nameActionBtn,
                        playerNameStatus === 'checking' &&
                          modal.nameActionBtnDisabled,
                      ]}
                    >
                      <Text style={modal.nameActionBtnText}>Generate another</Text>
                    </TouchableOpacity>
                  </View>
                  {/* Status-rad — bara vid kontroll eller problem; ett giltigt
                      namn bekräftas av guld-✓:et ovan. Format-hinten visas
                      bara när ett egenskrivet namn ännu inte kontrollerats. */}
                  {playerNameStatus === 'idle' && guestName.length > 0 && (
                    <Text style={modal.statusHint}>
                      Letters, then up to {PLAYER_NAME_MAX_DIGITS} digits — tap Check
                    </Text>
                  )}
                  {playerNameStatus === 'checking' && (
                    <Text style={modal.statusHint}>Checking…</Text>
                  )}
                  {playerNameStatus === 'taken' && (
                    <Text style={[modal.statusHint, modal.statusHintError]}>
                      ✗ That name is taken — try another
                    </Text>
                  )}
                  {playerNameStatus === 'invalid' && (
                    <Text style={[modal.statusHint, modal.statusHintError]}>
                      ✗ That name can’t be used — try another
                    </Text>
                  )}
                  {step === 'guest-host' &&
                    (playerNameStatus === 'taken' || playerNameStatus === 'invalid') && (
                    <Text style={modal.statusHint}>Tap your name to edit it</Text>
                  )}
                </View>

                {/* Year of birth — drop-down picker (låst tills playerName validerat) */}
                <View
                  style={[modal.fieldGroup, !yearUnlocked && modal.fieldGroupLocked]}
                  pointerEvents={yearUnlocked ? 'auto' : 'none'}
                >
                  <Text style={modal.formLabel}>Year of birth</Text>
                  <TouchableOpacity
                    style={[
                      modal.yearTrigger,
                      // Lys upp triggeren när den är "nästa steg" (upplåst
                      // men inget år valt än) så ögat dras dit.
                      yearUnlocked && !parsedBirthYear && modal.yearTriggerActive,
                      !!parsedBirthYear && modal.fieldDone,
                    ]}
                    activeOpacity={0.7}
                    onPress={() => {
                      Keyboard.dismiss();
                      // Dölj custom CodeKeyboard om den var aktiv — vi öppnar
                      // year-pickern över formen och vill inte ha keyboard:n
                      // synlig under den.
                      setFocusedCodeIdx(null);
                      setYearPickerOpen(true);
                    }}
                  >
                    <Text
                      style={[
                        modal.yearTriggerText,
                        !parsedBirthYear && modal.yearTriggerPlaceholder,
                        yearUnlocked && !parsedBirthYear && modal.yearTriggerPlaceholderActive,
                      ]}
                    >
                      {parsedBirthYear ? formatBirthYear(parsedBirthYear) : 'Select year'}
                    </Text>
                    {parsedBirthYear ? (
                      <Text style={modal.doneCheck}>✓</Text>
                    ) : (
                      <Text style={modal.yearTriggerArrow}>›</Text>
                    )}
                  </TouchableOpacity>
                </View>

                {step === 'guest' && (
                <>
                {/* Room code — 3 bokstäver + bindestreck + 2 siffror +
                    1 trailing bokstav. Cell 0–2 och 5 visar bokstavs-
                    tangentbord, 3–4 sifferkeypad.
                    Låst tills år valts (assistance är förvald). */}
                <View
                  style={[modal.fieldGroup, !codeUnlocked && modal.fieldGroupLocked]}
                  pointerEvents={codeUnlocked ? 'auto' : 'none'}
                >
                  {/* Etikett + diskret guld-✓ när hela koden är ifylld. */}
                  <View style={modal.codeLabelRow}>
                    <Text style={modal.formLabel}>Room code</Text>
                    {code.length === ROOM_CODE_LENGTH && (
                      <Text style={modal.codeLabelCheck}>✓</Text>
                    )}
                  </View>
                  {/* Sex synliga rutor, grupperade [A][B] – [2][3] – [X][Y]
                      (Home v2, 2026-10-16). Inmatning, sekventiell fokus,
                      auto-advance/backsteg och validering är oförändrade
                      (handleCellFocus + CodeKeyboard). Tom ruta = ram som
                      väntar, blå = aktiv ruta, guld på alla = komplett kod. */}
                  <View style={modal.codeCellRow}>
                    {codeCells.map((cell, i) => {
                      const isLetterCell = isLetterCellIndex(i);
                      const complete = code.length === ROOM_CODE_LENGTH;
                      const isActive = !complete && focusedCodeIdx === i;
                      return (
                        <React.Fragment key={i}>
                          <TextInput
                            ref={(ref) => { codeRefs.current[i] = ref; }}
                            style={[
                              modal.codeCell,
                              modal.codeCellGuest,
                              !!cell && modal.codeCellGuestFilled,
                              isActive && modal.codeCellGuestActive,
                              complete && modal.fieldDone,
                            ]}
                            value={cell}
                            onChangeText={(t) => handleCodeCellChange(i, t)}
                            onKeyPress={(e) => handleCodeCellKeyPress(i, e.nativeEvent.key)}
                            maxLength={1}
                            // Se Room Code-flödet ovan för rationale —
                            // CodeKeyboard (custom in-app) sköter input,
                            // handleCellFocus enforcar sekventiell fokus.
                            showSoftInputOnFocus={false}
                            onFocus={() => {
                              handleCellFocus(i);
                              // Room Code är formens sista fält — scrolla ned
                              // så det syns ovanför CodeKeyboardet på korta
                              // skärmar.
                              requestAnimationFrame(() => {
                                guestScrollRef.current?.scrollToEnd({ animated: true });
                              });
                            }}
                            autoCapitalize={isLetterCell ? 'characters' : 'none'}
                            autoCorrect={false}
                            spellCheck={false}
                            selectTextOnFocus
                          />
                          {(i === ROOM_CODE_LEADING_LETTERS - 1 ||
                            i === ROOM_CODE_LEADING_LETTERS + ROOM_CODE_DIGITS - 1) && (
                            <Text style={modal.codeDash}>–</Text>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </View>
                  {/* Explicit codeUnlocked-gate: den låsta fieldGroupens
                      pointerEvents räcker inte för native-kontrollen, så
                      knappen får egen disabled + handlern egen guard. */}
                  <View style={modal.pasteCodeRow}>
                    <PasteCodeButton
                      disabled={!codeUnlocked}
                      onText={(t) => handlePastedCode(t, !codeUnlocked)}
                    />
                  </View>
                </View>
                </>
                )}
              </ScrollView>

              {focusedCodeIdx !== null && (
                <CodeKeyboard
                  mode={isLetterCellIndex(focusedCodeIdx) ? 'letter' : 'digit'}
                  onPress={handleCustomCharPress}
                  onBackspace={handleCustomBackspace}
                />
              )}
              {playerNameFocused && (
                <CodeKeyboard
                  mode={playerNameKbMode}
                  // Fullt A–Z för fritext-input (vs Room Code:s 24-bokstavs
                  // charset som exkluderar O/I för disambiguation).
                  letterCharset="ABCDEFGHIJKLMNOPQRSTUVWXYZ"
                  onPress={handlePlayerNameKeyPress}
                  onBackspace={handlePlayerNameBackspace}
                  onModeToggle={togglePlayerNameKbMode}
                  // Digit-mode kräver minst 1 letter — toggle-knappen dimmas
                  // i letter-mode tills letter-sektionen har innehåll.
                  modeToggleDisabled={playerNameKbMode === 'letter' && guestName.length === 0}
                />
              )}
              {step === 'guest' ? (
                <TouchableOpacity
                  style={[
                    modal.joinBtn,
                    isGuestFormValid ? modal.joinBtnGold : modal.joinBtnDisabled,
                  ]}
                  onPress={() => runJoin('join-guest', 'Joining Game Lobby…', handleJoinAsGuest)}
                  disabled={!isGuestFormValid || joinAction.busy}
                >
                  {/* Guld primär-CTA först när allt obligatoriskt är giltigt. */}
                  {isGuestFormValid && <MetallicGoldFill />}
                  <LoadingContent loading={joinAction.isBusy('join-guest')} color="#000000">
                    <Text style={[modal.joinBtnText, isGuestFormValid && modal.joinBtnGoldText]}>Join Game</Text>
                  </LoadingContent>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[
                    modal.joinBtn,
                    isGuestHostFormValid ? modal.joinBtnGold : modal.joinBtnDisabled,
                  ]}
                  onPress={() => runJoin('host-guest', 'Creating Game Lobby…', handleStartGameAsGuestHost)}
                  disabled={!isGuestHostFormValid || joinAction.busy}
                >
                  {isGuestHostFormValid && <MetallicGoldFill />}
                  <LoadingContent loading={joinAction.isBusy('host-guest')} color="#000000">
                    <Text style={[modal.joinBtnText, isGuestHostFormValid && modal.joinBtnGoldText]}>Start Game - Guest login</Text>
                  </LoadingContent>
                </TouchableOpacity>
              )}
            </>
          )}

          <TouchableOpacity onPress={onClose} style={modal.cancelBtn}>
            <Text style={modal.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>

        {/* ── Focused Input View (Guest Host-namnet) ─────────────
            Ogenomskinlig overlay inuti samma Modal (ingen nästlad Modal).
            Ny key per öppning → färskt utkast. */}
        {nameEditor && step === 'guest-host' && (
          <FocusedInputView
            key={nameEditor.key}
            label="Your name"
            initialValue={nameEditor.initial}
            validate={validateNameEditor}
            onConfirm={handleNameEditorConfirm}
            onCancel={() => setNameEditor(null)}
          />
        )}

        {/* ── Year-picker overlay ─────────────────────────────────
            Renderas inuti samma Modal som conditional overlay för att
            slippa nästlade native-modals (kan strula på iOS). */}
        {yearPickerOpen && (
          <View style={modal.yearPickerOverlay}>
            <TouchableOpacity
              style={StyleSheet.absoluteFill}
              activeOpacity={1}
              onPress={() => setYearPickerOpen(false)}
            />
            <View style={modal.yearPickerSheet}>
              <View style={modal.yearPickerHandle} />
              <Text style={modal.title}>Select Year of Birth</Text>
              <ScrollView style={{ maxHeight: 360 }}>
                {BIRTH_YEARS.map((year) => {
                  const selected = parsedBirthYear === year;
                  return (
                    <TouchableOpacity
                      key={year}
                      style={[modal.yearItem, selected && modal.yearItemSelected]}
                      onPress={() => {
                        setGuestBirthYearText(String(year));
                        setYearPickerOpen(false);
                      }}
                    >
                      <Text
                        style={[
                          modal.yearItemText,
                          selected && modal.yearItemTextSelected,
                        ]}
                      >
                        {formatBirthYear(year)}
                      </Text>
                      {selected && <Text style={modal.yearItemCheck}>✓</Text>}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <TouchableOpacity
                onPress={() => setYearPickerOpen(false)}
                style={modal.cancelBtn}
              >
                <Text style={modal.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
      {/* Part B: processing-cover ("Joining Game Lobby…" m.fl., 2026-11-14:
          standard-LoadingCard + tröskel, var "Waiting for Lobby access…"). En vanlig absolut-
          positionerad View INUTI JoinModal:s <Modal> (INTE en andra Modal —
          iOS sväljer den andra tyst). Renderas sist så den målas ovanpå
          KeyboardAvoidingView och täcker invites-listan under väntetiden.
          Samma kort som LeaveScreenCover/GlobalOverlay. */}
      {joinCoverWanted && joinCoverShown && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.65)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <LoadingCard text={joinLoadingText ?? 'Joining Game Lobby…'} />
        </View>
      )}
      {spotifyGate && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.75)',
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: Spacing.lg,
          }}
        >
          <View
            style={{
              alignSelf: 'stretch',
              backgroundColor: Colors.card,
              padding: Spacing.lg,
              borderRadius: Radius.md,
              borderWidth: 1,
              borderColor: Colors.border,
              gap: Spacing.md,
            }}
          >
            <Text style={{ fontSize: 18, fontWeight: '700', color: Colors.textPrimary }}>
              This lobby uses Spotify
            </Text>
            <Text style={{ fontSize: 15, color: Colors.textSecondary, lineHeight: 20 }}>
              To access this lobby you need to confirm you have the Spotify App installed on this device.
            </Text>
            {/* Speglar lobbyns attest-rad 1:1: ram grön/röd efter läget,
                kant-skärande namn-badge, samma Switch-färger. */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                marginTop: 6,
                borderWidth: 1,
                borderColor: spotifyGateOn ? Colors.success : Colors.error,
                borderRadius: Radius.sm,
                paddingLeft: Spacing.sm,
                paddingRight: Spacing.sm,
                paddingVertical: 6,
              }}
            >
              {spotifyGate.playerName !== '' && (
                <View
                  style={{
                    position: 'absolute',
                    top: -8,
                    left: Spacing.sm,
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: 4,
                    maxWidth: 240,
                    zIndex: 2,
                    backgroundColor: spotifyGateOn ? Colors.success : Colors.error,
                  }}
                  pointerEvents="none"
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#FFF', letterSpacing: 0.3 }} numberOfLines={1}>
                    {spotifyGate.playerName}
                  </Text>
                </View>
              )}
              <Text style={{ flex: 1, fontSize: 13, color: Colors.textPrimary }}>
                I have Spotify App on this device
              </Text>
              <Switch
                value={spotifyGateOn}
                onValueChange={handleSpotifyGateToggle}
                trackColor={{ false: '#3C3C3C', true: '#1DB954' }}
                thumbColor="#FFF"
                ios_backgroundColor={spotifyGateOn ? '#1DB954' : '#3C3C3C'}
                style={{ transform: [{ scaleX: 0.8 }, { scaleY: 0.8 }] }}
              />
            </View>
            <TouchableOpacity onPress={() => closeSpotifyGate(true)} style={modal.cancelBtn}>
              <Text style={modal.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
      <QuizVibeAlertHost active={visible} />
    </Modal>
  );
}

// Blink-loop (samma fade-kurva + duration som MyMatchesSection/Competitions-
// Button/Lobby) så "New update"-märket blinkar i exakt samma takt över hela
// appen. Nollställs till 1 (fullt synligt) när det stängs av.
function useBlink(active: boolean, duration = 600): Animated.Value {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!active) {
      opacity.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.3, duration, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      opacity.setValue(1);
    };
  }, [active, opacity, duration]);
  return opacity;
}

function ChoiceRow({
  icon, label, subtitle, onPress, disabled = false, showUpdate = false,
}: {
  // Vektor-ikon (UI v2, ersätter emoji). Får dämpad färg när raden är
  // disabled; annars undefined → ikonens egen färg.
  icon: (disabledColor?: string) => React.ReactNode; label: string; subtitle: string;
  onPress: () => void; disabled?: boolean;
  // Blinkande guld "New update"-märke till vänster om pilen (samma signal som
  // Home:s Join-knapp) — driver flash för "Join Waiting Invites" när en ny
  // invite mottagits.
  showUpdate?: boolean;
}) {
  const blink = useBlink(showUpdate);
  return (
    <TouchableOpacity
      style={[modal.choiceRow, disabled && modal.choiceRowDisabled]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={modal.choiceIcon}>{icon(disabled ? Colors.textDisabled : undefined)}</View>
      <View style={{ flex: 1 }}>
        <Text style={[modal.choiceLabel, disabled && modal.choiceTextDisabled]}>{label}</Text>
        <Text style={[modal.choiceSubtitle, disabled && modal.choiceTextDisabled]}>{subtitle}</Text>
      </View>
      {showUpdate && (
        <Animated.Text
          style={[modal.choiceUpdateLabel, { opacity: blink }]}
          numberOfLines={2}
        >
          {'New\nupdate'}
        </Animated.Text>
      )}
      {/* Pilen delar samma blink-opacity som "New update" (samma Animated.Value)
          så de blinkar i exakt takt — precis som H2H. */}
      <Animated.View style={showUpdate ? { opacity: blink } : undefined}>
        <ChevronIcon
          size={18}
          color={showUpdate ? Colors.warning : disabled ? Colors.textDisabled : undefined}
        />
      </Animated.View>
    </TouchableOpacity>
  );
}

// Multiplayer v2 device step: large, fully tappable card. Never preselected —
// the pressed state borrows the "selected" vocabulary (gold edge + navy fill)
// only while the finger is down.
function DeviceCard({
  icon, label, subtitle, onPress, disabled = false,
}: {
  icon: (color: string) => React.ReactNode;
  label: string;
  subtitle: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${subtitle}`}
      style={({ pressed }) => [modal.deviceCard, pressed && modal.deviceCardPressed]}
    >
      {({ pressed }) => (
        <>
          <View style={[modal.deviceIconWrap, pressed && modal.deviceIconWrapPressed]}>
            {icon(Colors.warning)}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={modal.deviceCardLabel}>{label}</Text>
            <Text style={modal.deviceCardSubtitle}>{subtitle}</Text>
          </View>
          <ChevronIcon size={20} color={pressed ? Colors.warning : BrandUi.iconMuted} />
        </>
      )}
    </Pressable>
  );
}

// ─── Home Screen ──────────────────────────────────────────────────────────────


export default function HomeScreen() {
  // Dev-only (2026-11-14, screen-exit Stage 2): logga vilka routes som ligger
  // i stacken när Home får fokus — för att verifiera om en lämnad Lobby/Quiz
  // ligger kvar monterad under Home innan någon dismissAll()-fix övervägs.
  const navigation = useNavigation();
  useFocusEffect(
    useCallback(() => {
      if (!__DEV__) return;
      const routes = navigation.getState()?.routes ?? [];
      console.log('[nav] stack on Home focus:', routes.map((r) => r.name).join(' > '));
    }, [navigation]),
  );
  // Spinner + dubbeltrycks-skydd för auth-formuläret (Log in / Register).
  const authAction = useAsyncAction();
  const [joinVisible, setJoinVisible] = useState(false);
  const [joinInitialStep, setJoinInitialStep] = useState<JoinStep>('choose');
  const [joinHideGuest, setJoinHideGuest] = useState(false);
  // Lobbytyp-väljaren — fälls ut INLINE under Start-knappen (ingen modal).
  // Värdet säger vilken knapp som är expanderad; valet leder sedan till
  // handleCreateGame (registrerad) resp. guest-host-formen med
  // guestLobbyType satt (konsumeras av handleStartGameAsGuestHost via prop).
  const [hostTypeExpanded, setHostTypeExpanded] = useState<'none' | 'registered' | 'guest'>('none');
  // Positioner mätta i IHOPFÄLLT läge (brand-sektionens underkant +
  // actions-sektionens topp) så utloggad utfällning kan låsa knappen på samma
  // y i stället för att låta space-between flytta den (Peter 2026-11-04).
  const [guestPinLayout, setGuestPinLayout] = useState({ brandBottom: -1, actionsTop: -1, guestBtnY: -1 });
  // Utloggads "Start New Game"-nivå (y i content-containern, = skärm-y då
  // utloggad saknar TopUserBanner). Inloggad lägger sin Start New Game på
  // samma skärmnivå (Peter 2026-11-04). Persisteras så nivån finns även
  // när appen startas inloggad.
  const [guestStartBtnY, setGuestStartBtnY] = useState<number | null>(guestStartBtnYCache);
  const [bannerHeight, setBannerHeight] = useState(0);
  useEffect(() => {
    if (guestStartBtnYCache != null) return;
    scopedStorage.getItem(GUEST_START_BTN_Y_KEY)
      .then((v) => {
        const n = v != null ? Number(v) : NaN;
        if (Number.isFinite(n)) {
          guestStartBtnYCache = n;
          setGuestStartBtnY(n);
        }
      })
      .catch(() => {});
  }, []);
  // In-flight-guard för registered "Start New Game"-flödet. Panelen kollapsas
  // INTE längre synkront vid valet (det gav ett synligt layout-hopp innan
  // /lobby pushats — se onSelect nedan), så den står kvar interaktiv under
  // handleCreateGame:s async-gap. Ref:en stoppar en andra rad-tap från att
  // fyra en andra handleCreateGame (dubbel registerActiveRoom + dubbel push).
  const creatingGameRef = useRef(false);
  // Spegel av creatingGameRef för renderingen: raden som väntar visar spinner.
  const [creatingLobbyType, setCreatingLobbyType] = useState<HostLobbyType | null>(null);
  const [guestLobbyType, setGuestLobbyType] = useState<HostLobbyType>('multiplayer');
  // Guest-sektionens fold-state — bara relevant för inloggade users (Peter
  // 2026-08-27). Default false (ihopfälld) så "Start New Game"-guest-
  // knappen inte konkurrerar visuellt med de gyllene user-knapparna;
  // en tap på "+" fäller ut den. Utloggade users påverkas inte — deras
  // guest-sektion visas alltid oförändrad.
  const [guestSectionExpanded, setGuestSectionExpanded] = useState(false);
  // Info-modalen bakom "i"-ikonerna intill BÅDA sektionsrubrikerna
  // ("QuizVibe user" + "Guest login / Non-registered") — jämförelse
  // user vs guest (USER_VS_GUEST_ROWS + PREMIUM_FEATURES).
  const [compareInfoVisible, setCompareInfoVisible] = useState(false);
  // Seedas från den synkrona profil-spegeln, INTE från null: Home nås alltid
  // via router.replace('/') (= full re-mount), och med null-start renderades
  // utloggat läge under hela loadProfile:s Supabase-roundtrip innan det
  // hoppade till inloggat. Spegeln ger rätt läge redan på första framen.
  const [profile, setProfile] = useState<ProfileData | null>(() => getCachedProfile() ?? null);
  // Waiting Invites "New update"-signal — delas mellan Home:s "Join with Room
  // Code"-knapp och JoinModal:s "Join Waiting Invites"-rad. inviteBlink driver
  // Home-knappens märke (samma takt som Marathon/H2H).
  const inviteSignal = useWaitingInviteSignal();
  const inviteBlink = useBlink(inviteSignal.hasNewInvite);
  const [profileMenuVisible, setProfileMenuVisible] = useState(false);
  // True när kontomenyn stängs för att navigera (Profile settings / Store):
  // då stängs sheet:en utan fade så användaren går direkt till nya vyn i
  // stället för att först se formuläret tona bort.
  const [profileMenuCloseInstant, setProfileMenuCloseInstant] = useState(false);
  useEffect(() => {
    if (profileMenuVisible) setProfileMenuCloseInstant(false);
  }, [profileMenuVisible]);
  const [profileMenuStep, setProfileMenuStep] = useState<'menu' | 'login' | 'register' | 'forgot'>('menu');
  // Pending-flagga för ?openRegister=1-deeplinken (guest-hostens "Activate
  // Extra package"-flöde från Lobby). Sätts av param-effekten nedan och
  // konsumeras av open-side reset-effekten som annars forcerar step='menu'.
  const openRegisterPendingRef = useRef(false);
  // Kontextuell subtitel i "Register or Login"-formuläret. null = default
  // ("Create an account to save your progress…"). Sätts via ref-hand-off av
  // Remote 1vs1-gaterna; konsumeras av open-side-resetet nedan.
  const pendingAuthNoticeRef = useRef<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  // Guest-formens ifyllda fält när en Remote 1vs1-gate tog över. Sätts av
  // handleRemoteAccountRequired och konsumeras av auth-formulärets Cancel,
  // som då återöppnar guest-formen i stället för att lämna spelaren på Home.
  // Nollas när modalen stängs på något ANNAT sätt (lyckad register/login) —
  // då är guest-vägen inte längre relevant.
  const pendingGuestJoinDraftRef = useRef<GuestJoinDraft | null>(null);
  const [guestJoinDraft, setGuestJoinDraft] = useState<GuestJoinDraft | null>(null);
  const [loginPlayerName, setLoginPlayerName] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  // 'playerName' (default) renderar split-field [Letters]–[Digits] med custom
  // CodeKeyboard. 'email' renderar en single TextInput med system-keyboard.
  // handleLogin kollar mode för att veta om PlayerName→email-lookup behövs.
  const [loginMode, setLoginMode] = useState<'playerName' | 'email'>('playerName');
  const [forgotEmail, setForgotEmail] = useState('');
  // Forgot-flödet har två sub-steps: ange email → ange 6-siffrig OTP-kod
  // (mottagen via Supabase-recovery-email) + nytt lösenord. Splittas så
  // user inte ser kod-fält innan email skickats, och så att Back-knappen
  // i kod-steget tar tillbaka till email-steget (inte hela vägen ut).
  const [forgotStep, setForgotStep] = useState<'email' | 'code'>('email');
  const [forgotCode, setForgotCode] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotSending, setForgotSending] = useState(false);

  // Login-formens custom CodeKeyboard för PlayerName-fältet (samma mönster
  // som Register + guest-form). Letter-fältet är fokuserat default; digit
  // låses upp när minst 1 letter typats.
  const loginPlayerNameLettersRef = useRef<TextInput>(null);
  const loginPlayerNameDigitsRef = useRef<TextInput>(null);
  const [loginPlayerNameKbMode, setLoginPlayerNameKbMode] = useState<'letter' | 'digit'>('letter');
  const [loginPlayerNameFocused, setLoginPlayerNameFocused] = useState(false);
  const loginScrollRef = useRef<ScrollView>(null);
  // UI-only (Home v2-login, 2026-10-16): fokus-state för blå ram, visa/dölj
  // lösenord, och inline-fel ovanför CTA:n i stället för en Alert.
  const [loginEmailFocused, setLoginEmailFocused] = useState(false);
  const [loginPasswordFocused, setLoginPasswordFocused] = useState(false);
  const [loginShowPassword, setLoginShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  useEffect(() => {
    setLoginError(null);
  }, [loginPlayerName, loginEmail, loginPassword, loginMode]);

  // ── Register-form state (sekventiell upplåsning som guest-flödet) ──
  // Paus efter sista tangenttrycket innan email/namn kontrolleras automatiskt.
  const REG_AUTO_CHECK_MS = 700;
  const [regEmail, setRegEmail] = useState('');
  // Email valideras vid email-steget: format + "finns redan?" (Check-knapp).
  // Delar status-type med PlayerName (idle/checking/available/taken/invalid).
  const [regEmailStatus, setRegEmailStatus] = useState<PlayerNameStatus>('idle');
  const [regPlayerName, setRegPlayerName] = useState('');
  const [regPlayerNameStatus, setRegPlayerNameStatus] = useState<PlayerNameStatus>('idle');
  const [regPassword, setRegPassword] = useState('');
  // Lösenordet "bekräftas" inte längre manuellt — giltigt = klart (2026-10-20).
  // Blur-flaggan styr bara när ett för-kort-fel visas (inte under skrivning).
  const [regPasswordBlurred, setRegPasswordBlurred] = useState(false);
  const [regBirthYearText, setRegBirthYearText] = useState('');
  // Default-värden: användaren kan registrera direkt efter year of birth.
  // Assistance och Region är förvalda men kan ändras via picker:erna.
  const [regAssistance, setRegAssistance] = useState<AssistanceLevel>('full');
  const [regRegion, setRegRegion] = useState<RegRegion>('sweden');
  const [regYearPickerOpen, setRegYearPickerOpen] = useState(false);

  const pulse = useRef(new Animated.Value(1)).current;


  // Ref + state för custom CodeKeyboard på Register-formens PlayerName-fält
  // — speglar guest-formens setup (se JoinModal). Samma motivation:
  // system-tangentbord pushar upp modalen och döljer fältet.
  // Split-field PlayerName: separat ref per fält (letter + digit).
  const regPlayerNameLettersRef = useRef<TextInput>(null);
  const regPlayerNameDigitsRef = useRef<TextInput>(null);
  const [regPlayerNameKbMode, setRegPlayerNameKbMode] = useState<'letter' | 'digit'>('letter');
  const [regPlayerNameFocused, setRegPlayerNameFocused] = useState(false);
  // Refs för att kunna scrolla PlayerName-fältet till toppen av ScrollView:n
  // när custom keyboardet öppnas — annars klipps fältet på mitten eftersom
  // ScrollView:n krymper med flexShrink:1 och PlayerName ligger en bit ner.
  // Password får samma behandling när system-tangentbordet öppnas så fältet
  // inte hamnar bakom keyboardet (KAV-padding pushar sheet:en upp men
  // Password ligger längre ned i ScrollView).
  const regScrollRef = useRef<ScrollView>(null);
  const regPlayerNameYRef = useRef(0);
  const regPasswordYRef = useRef(0);
  // Spårar om Password-fältet är fokuserat så Keyboard.addListener-effekten
  // kan scrolla till rätt fält när tangentbordet är fullt synligt. Setas i
  // onFocus/onBlur — keyboardDidShow är då en tillförlitlig trigger för
  // scroll (vs onFocus + setTimeout som råkar köra mot stale layout).
  const regPasswordFocusedRef = useRef(false);

  // Återställ menyns sub-step + alla form-fields när modalen stängs
  useEffect(() => {
    if (!profileMenuVisible) {
      const t = setTimeout(() => {
        setProfileMenuStep('menu');
        setLoginPlayerName('');
        setLoginEmail('');
        setLoginMode('playerName');
        setLoginPlayerNameFocused(false);
        setLoginPlayerNameKbMode('letter');
        setLoginPassword('');
        setLoginShowPassword(false);
        setForgotEmail('');
        setForgotStep('email');
        setForgotCode('');
        setForgotNewPassword('');
        setForgotSending(false);
        setRegEmail('');
        setRegEmailStatus('idle');
        setRegPlayerName('');
        setRegPlayerNameStatus('idle');
        setRegPassword('');
        setRegPasswordBlurred(false);
        setRegBirthYearText('');
        setRegAssistance('full');
        setRegRegion('sweden');
        setRegYearPickerOpen(false);
        setRegPlayerNameFocused(false);
        setRegPlayerNameKbMode('letter');
      }, 300);
      return () => clearTimeout(t);
    }
  }, [profileMenuVisible]);

  // Scrolla Password-fältet till toppen av ScrollView:n när tangentbordet
  // visats. keyboardDidShow är garanterat efter att layouten stabiliserats
  // (KAV-padding applicerad) — onFocus + setTimeout var opålitligt.
  // Vi scrollar endast EN gång per focus-session (didScrollRef) eftersom
  // iOS:s autofill/QuickType-bar kan trigga keyboardDidShow flera gånger
  // medan användaren skriver — om vi animerade scroll vid varje fire skulle
  // ScrollView:n vara i konstant animation och Confirm-knappens hit-target
  // hoppa under användarens tap.
  useEffect(() => {
    const didScrollRef = { current: false };
    const showSub = Keyboard.addListener('keyboardDidShow', () => {
      if (regPasswordFocusedRef.current && !didScrollRef.current) {
        didScrollRef.current = true;
        regScrollRef.current?.scrollTo({
          y: regPasswordYRef.current,
          animated: true,
        });
      }
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      didScrollRef.current = false;
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Open-side reset — körs direkt när modalen öppnas. Garanterar färska
  // fält oavsett om close-side-resetet (300ms timeout ovan) hann köra
  // klart innan användaren öppnade modalen igen. Utan denna kunde t.ex.
  // regEmail bli kvar om man tryckte Cancel + Register snabbt.
  useEffect(() => {
    if (profileMenuVisible) {
      // openRegister-deeplink (2026-07-07): guest-hostens "Activate Extra
      // package → register"-flöde i Lobby navigerar hit med ?openRegister=1.
      // Utan ref-hand-off:en skulle denna reset forcera step tillbaka till
      // 'menu' och register-formuläret aldrig visas. Ref:en rensas direkt
      // så nästa normala öppning startar på 'menu' som vanligt.
      setProfileMenuStep(openRegisterPendingRef.current ? 'register' : 'menu');
      openRegisterPendingRef.current = false;
      // Samma ref-hand-off för den kontextuella subtiteln: satt av
      // Remote 1vs1-gaterna precis före setProfileMenuVisible(true).
      // Null:as här när den saknas så en vanlig öppning alltid visar
      // default-texten.
      setAuthNotice(pendingAuthNoticeRef.current);
      pendingAuthNoticeRef.current = null;
      setLoginPlayerName('');
      setLoginEmail('');
      setLoginMode('playerName');
      setLoginPlayerNameFocused(false);
      setLoginPlayerNameKbMode('letter');
      setLoginPassword('');
      setForgotEmail('');
      setForgotStep('email');
      setForgotCode('');
      setForgotNewPassword('');
      setForgotSending(false);
      setRegEmail('');
      setRegEmailStatus('idle');
      setRegPlayerName('');
      setRegPlayerNameStatus('idle');
      setRegPassword('');
      setRegPasswordBlurred(false);
      setRegBirthYearText('');
      setRegAssistance('full');
      setRegRegion('sweden');
      setRegYearPickerOpen(false);
      setRegPlayerNameFocused(false);
      setRegPlayerNameKbMode('letter');
    }
  }, [profileMenuVisible]);

  // Step-side reset — resetar register-fälten varje gång användaren
  // navigerar in i 'register'-steget. Täcker fallet där modalen är öppen
  // men användaren tryckt Back ner till menyn och sen Register igen
  // (open-side resetet ovan körs inte eftersom profileMenuVisible är
  // oförändrat true). Båda är defensiva — om en path missar är den andra
  // backup.
  useEffect(() => {
    if (profileMenuStep === 'register') {
      setRegEmail('');
      setRegEmailStatus('idle');
      setRegPlayerName('');
      setRegPlayerNameStatus('idle');
      setRegPassword('');
      setRegPasswordBlurred(false);
      setRegBirthYearText('');
      setRegAssistance('full');
      setRegRegion('sweden');
      setRegYearPickerOpen(false);
      setRegPlayerNameFocused(false);
      setRegPlayerNameKbMode('letter');
    }
  }, [profileMenuStep]);

  // TODO (auth): byt till riktig login-status när auth är inkopplad. Just nu
  // använder vi sparad profil i AsyncStorage som proxy för inloggad-state.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      // Synk-spegeln först (kan ha hunnit hydreras efter mount-seedningen),
      // sedan den auktoritativa async-laddningen. `undefined` = ännu inte
      // hydrerad → rör inte state, annars hade vi blinkat "utloggad".
      const cached = getCachedProfile();
      if (cached !== undefined) setProfile(cached);
      loadProfile().then((data) => {
        if (active) setProfile(data);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const isLoggedIn = !!profile;
  // Spara utloggads knappnivå när den mätts (ihopfällt läge).
  useEffect(() => {
    if (isLoggedIn || hostTypeExpanded !== 'none') return;
    const { actionsTop, guestBtnY } = guestPinLayout;
    if (actionsTop < 0 || guestBtnY < 0) return;
    const y = Math.round(actionsTop + guestBtnY);
    if (y === guestStartBtnYCache) return;
    guestStartBtnYCache = y;
    setGuestStartBtnY(y);
    scopedStorage.setItem(GUEST_START_BTN_Y_KEY, String(y)).catch(() => {});
  }, [isLoggedIn, hostTypeExpanded, guestPinLayout]);
  // + LOGGED_IN_EXTRA_DROP: inloggads knapp något lägre (Peter 2026-11-04).
  const LOGGED_IN_EXTRA_DROP = Spacing.xxl;
  const loggedInActionsMarginTop =
    (guestStartBtnY != null && bannerHeight > 0 && guestPinLayout.brandBottom >= 0
      ? Math.max(Spacing.md, guestStartBtnY - bannerHeight - guestPinLayout.brandBottom)
      : Spacing.xxxl) + LOGGED_IN_EXTRA_DROP;
  const guestPinActive =
    !isLoggedIn &&
    hostTypeExpanded === 'guest' &&
    guestPinLayout.brandBottom >= 0 &&
    guestPinLayout.actionsTop >= guestPinLayout.brandBottom;

  // Fäll ihop guest-sektionen automatiskt när spelaren loggar in — annars
  // kunde den stå kvar utfälld från en session där man tittade på den som
  // utloggad guest och sedan loggade in utan att skärmen remountat.
  useEffect(() => {
    if (isLoggedIn) setGuestSectionExpanded(false);
  }, [isLoggedIn]);

  // Menyn ligger ovanför nav-stacken (iOS) — nästa skärm glider in bakom
  // den. Stäng den (utan animation) först när pushen landat, annars blottas
  // Home ett ögonblick innan nästa skärm syns.
  const closeProfileMenuBehindNav = () => {
    setTimeout(() => {
      setProfileMenuCloseInstant(true);
      setProfileMenuVisible(false);
    }, MODAL_SWAP_DELAY_MS);
  };

  const openJoin = (step: JoinStep = 'choose', options?: { hideGuest?: boolean }) => {
    setJoinInitialStep(step);
    setJoinHideGuest(options?.hideGuest ?? false);
    setJoinVisible(true);
  };

  /**
   * Remote 1vs1-gate → öppna "Register or Login"-formuläret DIREKT (ingen
   * Alert emellan, Peter 2026-08-08). Formulärets subtitel byts ut mot
   * `REMOTE_BLOCK_NOTICE[context]` så spelaren förstår varför de hamnade
   * där — det är den enda förklaringen som visas.
   *
   * Landar på MENU-steget (Welcome to QuizVibe → Register / Log in), INTE
   * på register-steget: en guest som blockas kan mycket väl redan ha ett
   * konto och bara vara utloggad. Därför sätts `openRegisterPendingRef`
   * medvetet INTE här (till skillnad från guest-host-registreringen, som
   * vet att kontot saknas).
   *
   * Ref-hand-off i stället för rakt setState eftersom open-side-resetet
   * körs EFTER att modalen blivit synlig och annars hade nollat noticen —
   * exakt samma mönster som openRegisterPendingRef.
   *
   * ⚠ MODAL-SWAP: båda gaterna kan fyra medan JoinModal är ÖPPEN
   * (guest-formens "Join as Guest" och guest-host-formens submit). Två RN
   * `<Modal>` kan inte presenteras samtidigt — iOS sväljer den andra TYST,
   * så användaren ser "ingenting händer". JoinModal måste därför stängas
   * FÖRST och profileMenu öppnas efter att fade-ut:en hunnit klart.
   * Delayen hoppas över när JoinModal inte var öppen (låsta Remote
   * Play-radens tap sker direkt på Home) så det vanliga fallet är instant.
   */
  const handleRemoteAccountRequired = useCallback(
    (context: RemoteBlockContext, draft?: GuestJoinDraft) => {
      pendingAuthNoticeRef.current = REMOTE_BLOCK_NOTICE[context];
      pendingGuestJoinDraftRef.current = draft ?? null;
      setHostTypeExpanded('none');
      if (joinVisible) {
        setJoinVisible(false);
        // Spegla JoinModal:s onClose — annars läcker ett '1v1'-val vidare.
        setGuestLobbyType('multiplayer');
        setTimeout(() => setProfileMenuVisible(true), MODAL_SWAP_DELAY_MS);
        return;
      }
      setProfileMenuVisible(true);
    },
    [joinVisible],
  );

  /**
   * Cancel i auth-formuläret. Kom spelaren hit från guest-formens Remote
   * 1vs1-gate återöppnas den formen med fälten ifyllda (ny rumskod kan
   * skrivas in, eller Back → Home) i stället för att dumpa dem på Home.
   * Annars vanlig stängning.
   *
   * RN kan inte visa två modaler samtidigt, så guest-formen kan inte ligga
   * kvar "bakom" auth-formuläret — den återskapas i stället, vilket ser
   * likadant ut för användaren.
   */
  const handleAuthFormCancel = useCallback(() => {
    const draft = pendingGuestJoinDraftRef.current;
    pendingGuestJoinDraftRef.current = null;
    setProfileMenuVisible(false);
    if (!draft) return;
    setGuestJoinDraft(draft);
    setTimeout(() => openJoin('guest'), MODAL_SWAP_DELAY_MS);
  }, []);

  // Auto-open JoinModal när Home entras med `?openJoinRegistered=1` i routen.
  // Används av Profile-skärmens "Join Game"-knapp i logout-sheet:n så
  // användaren landar direkt på registered-user join-flödet (hideGuest:true)
  // utan att se Home flicker. router.setParams clearar paramen efter open
  // så framtida fokus utan param inte trigggar modalen igen.
  const localParams = useLocalSearchParams<{ openJoinRegistered?: string; openRegister?: string; openAuth?: string; openProfileMenu?: string }>();

  // Auto-open profileMenu när Home entras med `?openProfileMenu=1` — FAQ:s
  // TopUserBanner (2026-10-21). Samma sheet som Home:s egen banner /
  // "Register or Login"-knapp: utloggad → menu-steget (Register / Log in),
  // inloggad → profil-menyn. Open-side-reseten väljer steget.
  useFocusEffect(
    useCallback(() => {
      if (localParams.openProfileMenu === '1') {
        setProfileMenuVisible(true);
        router.setParams({ openProfileMenu: undefined });
      }
    }, [localParams.openProfileMenu]),
  );
  useFocusEffect(
    useCallback(() => {
      if (localParams.openJoinRegistered === '1') {
        openJoin('choose', { hideGuest: true });
        router.setParams({ openJoinRegistered: undefined });
      }
    }, [localParams.openJoinRegistered]),
  );

  // Auto-open Register-formuläret när Home entras med `?openRegister=1` —
  // guest-hostens "Activate Extra package"-popup i Lobby (Yes raderar lobbyn
  // och skickar hit). Ref:en konsumeras av open-side reset-effekten ovan som
  // annars hade forcerat step till 'menu'. OBS: register-steget renderas bara
  // för !isLoggedIn — en INLOGGAD guest host landar därför i den inloggade
  // menyn istället (acceptabelt: hen har redan ett konto).
  useFocusEffect(
    useCallback(() => {
      if (localParams.openRegister === '1') {
        openRegisterPendingRef.current = true;
        setProfileMenuVisible(true);
        router.setParams({ openRegister: undefined });
      }
    }, [localParams.openRegister]),
  );

  // Auto-open "Register or Login"-formuläret (profileMenu:ns menu-steg) när
  // Home entras med `?openAuth=join|host` — Lobby-backstoppen för Remote
  // 1vs1. Paramets värde ÄR kontexten, så samma förklarings-subtitel visas
  // som när gaten träffas direkt på Home.
  //
  // Skiljer sig från openRegister genom att INTE sätta pending-ref:en: en
  // guest som blockas från 1vs1 kan mycket väl redan HA ett konto, så de ska
  // få välja Register ELLER Log in i stället för att tvingas registrera.
  useFocusEffect(
    useCallback(() => {
      if (isRemoteBlockContext(localParams.openAuth)) {
        pendingAuthNoticeRef.current = REMOTE_BLOCK_NOTICE[localParams.openAuth];
        setProfileMenuVisible(true);
        router.setParams({ openAuth: undefined });
      }
    }, [localParams.openAuth]),
  );

  // hostTypeExpanded kollapsas MEDVETET inte i registered-onSelect (se
  // kommentaren där) för att undvika ett synligt layout-hopp innan /lobby
  // pushats. Nollställ i stället här när Home tappar fokus — cleanup:en körs
  // när lobbyn har täckt skärmen, så kollapsen sker off-screen. Krävs bara
  // för native swipe-back till samma Home-instans; de vanliga retur-vägarna
  // (BottomBanner "Home", lobby-delete) går via router.replace('/') = full
  // re-mount → 'none' ändå. Cleanup:en är ofarlig vid unmount. Guest-pathen
  // påverkas inte: den öppnar en modal (ingen route-blur) och behåller sin
  // egen kollaps.
  useFocusEffect(
    useCallback(() => {
      return () => {
        setHostTypeExpanded('none');
      };
    }, []),
  );

  const [fontsLoaded] = useFonts({
    Nunito_700Bold,
    Nunito_400Regular,
    Nunito_600SemiBold,
  });

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.03, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  // lobbyType kommer från inline-väljaren ("Single & Multiplayer mode"
  // vs "1vs1 Matches") — '1v1' skickas som lobbyType-param till LobbyScreen
  // vars seed forcerar gameMode='remote-1v1' (renodlad 1vs1-lobby).
  // Host Game Credits-gate: blockerar host-flödet om Free är 0 (engångs-
  // köpta Extras borttagna 2026-07-07 — Premium är enda vägen förbi
  // dags-cappen). loadProfile() top-up:ar Free-saldot vid första load
  // efter midnatt CET (refreshFreeCreditsIfNeeded), så vi alltid jämför
  // mot aktuellt värde. Speglar samma blockad i LobbyScreen.handleStartGame
  // — skillnaden här är att vi gateas ut REDAN på Home så användaren inte
  // ens hinner skapa en lobby de inte kan starta.
  //
  // Returnerar profil + premium-status när det är fritt fram (så anroparen
  // slipper läsa om dem), annars null EFTER att ha visat popupen.
  // Anropas från TVÅ ställen: (a) "Start New Game"-knappens tap — så
  // popupen kommer direkt istället för först efter Local/Remote-valet
  // (Peter 2026-08-07); (b) handleCreateGame som backstop.
  const checkHostCredits = async (): Promise<{
    freshProfile: Awaited<ReturnType<typeof loadProfile>>;
    hasPremium: boolean;
  } | null> => {
    const [freshProfile, hasPremium] = await Promise.all([
      loadProfile(),
      hasPremiumSubscription(),
    ]);
    // Membership = obegränsade host-spel; ingen gate. Lobby:s handleStartGame
    // skippar också deduktionen så Free-saldot förblir orört.
    if (!hasPremium && (freshProfile?.freeGameCredits ?? 0) === 0) {
      quizVibeAlert(
        'Out of Host Game Credits',
        'You have used your free host games for today. Wait for the daily refresh at midnight CET, or upgrade to QuizVibe Premium for unlimited host games.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Go to Store', leavesScreen: true, onPress: () => router.push('/store?focus=subscription&from=/') },
        ],
      );
      return null;
    }
    return { freshProfile, hasPremium };
  };

  // Loading feedback (2026-11-14): credit-check + registerActiveRoom kan ta
  // en märkbar stund — runWithLoadingCover visar "Creating Game Lobby…" först
  // efter tröskeln (inget blinkar vid snabba svar) och tas bort vid fel.
  const handleCreateGame = (lobbyType: HostLobbyType = 'multiplayer') =>
    runWithLoadingCover('Creating Game Lobby…', () => createGameWork(lobbyType));
  const createGameWork = async (lobbyType: HostLobbyType): Promise<boolean> => {
    const credits = await checkHostCredits();
    if (!credits) return false;
    const { freshProfile, hasPremium } = credits;

    // Two-device-guard: kan inte hosta ett nytt spel medan kontot redan är
    // aktivt i en annan lobby på en annan enhet (excludeCode saknas — detta
    // är ett fräscht rum).
    if (await checkActiveElsewhere()) return false;

    const code = generateRoomCode();
    // Registrera koden i Supabase rooms-tabellen + lagra host:s metadata så
    // join-flödena (handleJoinWithCode, handleJoinAsGuest) kan validera mot
    // den OCH visa rätt "Lobby is full"-popup baserat på Premium-status.
    // Auto-expirar efter 24h eller när host trycker Start Game.
    // hostIsPremium driver lobby-capacity-popupens text (Free host: "or to
    // upgrade", Premium host: "Host need to remove players"). Använder
    // subscriptionStorage:s flagga som loadProfile-effekten precis läste in.
    // Returvärdet MÅSTE kontrolleras — en tyst no-op (utloggad host/
    // nätverksfel) ger annars en fantom-lobby som joiners inte hittar
    // ("Room not found"-buggen 2026-08-07).
    const isRemote1v1 = lobbyType === '1v1';
    const roomRegistered = await registerActiveRoom(code, {
      // Remote 1vs1 är alltid exakt 2 spelare. Sätts redan här (i stället
      // för att vänta på LobbyScreen:s setRoomMaxPlayers-effekt) så
      // kapacitetskollen vid join är korrekt från första sekunden.
      maxPlayers: isRemote1v1 ? 2 : 4, // lobbyn höjer till 12 (Premium + All at Once) vid mount
      hostIsPremium: hasPremium,
      currentPlayerCount: 1,
      hostPlayerName: freshProfile?.playerName ?? profile?.playerName ?? '',
      gameStarted: false,
      isRemote1v1,
    });
    if (!roomRegistered) {
      quizVibeAlert(
        'Could not create game lobby',
        'The room could not be registered. Check your connection and that you are signed in, then try again.',
      );
      return false;
    }
    // Säkerställ att leftPlayers-storen är tom för den nya koden så
    // ingen stale test-data smyger in i den färska lobby:n och felaktigt
    // markerar nån som "LEFT THIS GAME LOBBY". Samma princip för mock-
    // lobbyPlayers-storen — fresh slate så non-host:s polling inte plockar
    // upp stale spelar-data från en tidigare session med samma kod.
    clearLeftPlayers(code);
    clearLobbyPlayers(code);
    clearLobbySettings(code);
    clearEjected(code);
    clearGameStarted(code);
    track('room_code_created');
    router.push({
      pathname: '/lobby',
      params: {
        code,
        isHost: 'true',
        // Skickas ALLTID sedan 2026-08-24 — 'single'/'multiplayer' styr
        // lobbyns förvalda Game Mode precis som '1v1' styr remote-läget.
        lobbyType,
      },
    });
    return true;
  };

  // Mock-login: sparar en minimal profil med användarens playerName.
  // Lösenordet valideras inte — det är bara UI-scaffolding.
  // Identifier-fältet accepterar både Player Name OCH email. För Player
  // Name lagrar vi som-är. För email finns ingen backend-uppslagning av
  // motsvarande Player Name, så som mock härleder vi det från email-
  // prefixet (delen före '@'). Bannern måste alltid visa ett Player
  // Name, aldrig själva email-adressen.
  // TODO (auth): byt till riktigt auth-API som validerar Player Name/
  // email + password mot backend, returnerar session-token och hämtar
  // hela profilen (inkl. det riktiga Player Name som hör till email:en).
  // CodeKeyboard-handlers för Login:s PlayerName-split-field. Speglar
  // Register-formens handlers exakt — bara state-varianten skiljer.
  const handleLoginPlayerNameKeyPress = (char: string) => {
    setLoginPlayerName((prev) =>
      loginPlayerNameKbMode === 'letter'
        ? appendPlayerNameLetter(prev, char)
        : appendPlayerNameDigit(prev, char),
    );
  };
  const handleLoginPlayerNameBackspace = () => {
    setLoginPlayerName((prev) =>
      loginPlayerNameKbMode === 'letter'
        ? backspacePlayerNameLetters(prev)
        : backspacePlayerNameDigits(prev),
    );
  };
  const toggleLoginPlayerNameKbMode = () => {
    if (loginPlayerName.length === 0 && loginPlayerNameKbMode === 'letter') return;
    if (loginPlayerNameKbMode === 'letter') {
      setLoginPlayerNameKbMode('digit');
      loginPlayerNameDigitsRef.current?.focus();
    } else {
      setLoginPlayerNameKbMode('letter');
      loginPlayerNameLettersRef.current?.focus();
    }
  };

  const handleLogin = async () => {
    // Identifier depends on aktuell mode. PlayerName-läget normaliseras
    // (strippar trailing dash) så "Anna-" och "Anna" lookup:as identiskt.
    const identifierRaw = loginMode === 'playerName' ? loginPlayerName : loginEmail;
    const trimmed = identifierRaw.trim();
    if (!trimmed || !loginPassword.trim()) return;
    let identifierMethod: 'email' | 'player_name' = 'email';
    let userId: string;
    if (loginMode === 'playerName') {
      // Login-via-PlayerName görs helt server-side (Edge Function
      // 'login-by-name') så email:en aldrig returneras till klienten —
      // stänger email-enumereringsläckan (security review Nivå 1 punkt 1).
      const normalized = normalizePlayerName(trimmed);
      const result = await signInWithPlayerName(normalized, loginPassword);
      if (!result.ok) {
        if (result.reason === 'email_not_confirmed') {
          // Kontot finns men mailet är inte bekräftat än. Email:en hålls
          // aldrig klient-side i PlayerName-läget → resend-by-name-funktionen
          // slår upp den server-side och ber GoTrue skicka om länken.
          quizVibeAlert(
            'Confirm your email',
            'Please confirm your email first. Check your inbox for the activation link.',
            [
              { text: 'OK', style: 'cancel' },
              {
                text: 'Resend link',
                onPress: async () => {
                  const res = await resendActivationByName(normalized);
                  quizVibeAlert(
                    res.ok ? 'Email sent' : 'Could not resend',
                    res.ok
                      ? 'If that Player Name has an unconfirmed account, a new activation link has been sent. Confirm via the link and then log in.'
                      : 'Something went wrong. Please try again in a moment.',
                  );
                },
              },
            ],
          );
          return;
        }
        // Generiskt fel för både "namnet finns inte" och "fel lösenord"
        // (function:n skiljer inte på dem — anti-enumerering).
        setLoginError('Player name or password is incorrect.');
        return;
      }
      userId = result.user.id;
      identifierMethod = 'player_name';
    } else {
      const { data, error } = await runAuthExclusive(() =>
        supabase.auth.signInWithPassword({
          email: trimmed,
          password: loginPassword,
        }),
      );
      if (error?.code === 'email_not_confirmed') {
        // Email ej bekräftad än — erbjud att skicka aktiveringslänken igen
        // (vi har email:en här, till skillnad från PlayerName-läget).
        quizVibeAlert(
          'Confirm your email',
          'Please confirm your email first. Check your inbox for the activation link.',
          [
            { text: 'OK', style: 'cancel' },
            {
              text: 'Resend link',
              onPress: async () => {
                const { error: resendErr } = await supabase.auth.resend({
                  type: 'signup',
                  email: trimmed,
                });
                quizVibeAlert(
                  resendErr ? 'Could not resend' : 'Email sent',
                  resendErr
                    ? resendErr.message
                    : 'A new activation link has been sent. Confirm via the link and then log in.',
                );
              },
            },
          ],
        );
        return;
      }
      if (error || !data.user) {
        setLoginError('Email or password is incorrect.');
        return;
      }
      userId = data.user.id;
    }
    // Profilen läses nu från Supabase (eller backfillas från user_metadata
    // om profiles-raden saknas — pre-Fas-2-user). loadProfile sköter dual-
    // read internt.
    const profile = await loadProfile();
    if (profile) {
      setProfile(profile);
    }
    const traits: Record<string, string | number | boolean | null> = {};
    if (profile?.assistance) traits.assistance = profile.assistance;
    if (profile?.region) traits.region = profile.region;
    identify(userId, traits);
    track('user_logged_in', { method: identifierMethod });
    setProfileMenuVisible(false);
  };

  // Register öppnar ett formulär i samma menyn med samma fält som
  // Profile-skärmens setup (utom Room code som inte finns här).
  const handleRegister = () => {
    setProfileMenuStep('register');
  };

  // Forgot password: 2-stegs OTP-flow via Supabase.
  // Steg 1: user anger email → resetPasswordForEmail() skickar 6-siffrig
  //         kod via email-templaten (kräver att template:t inkluderar
  //         {{ .Token }} — se supabase/migrations/notes).
  // Steg 2: user matar in kod + nytt lösenord → verifyOtp + updateUser.
  const forgotEmailValid = REG_EMAIL_REGEX.test(forgotEmail.trim());
  // Supabase OTP-token är typiskt 6–8 siffror beroende på projekt-config.
  // Accept:erar hela spannet så vi inte bryter mot framtida förändringar.
  const forgotCodeValid = /^\d{6,8}$/.test(forgotCode);
  const forgotNewPasswordValid = forgotNewPassword.length >= 6 && forgotNewPassword.length <= 32;

  const handleSendRecoveryCode = async () => {
    if (!forgotEmailValid || forgotSending) return;
    const trimmed = forgotEmail.trim();
    setForgotSending(true);
    Keyboard.dismiss();
    const { error } = await supabase.auth.resetPasswordForEmail(trimmed);
    setForgotSending(false);
    if (error) {
      quizVibeAlert('Could not send code', error.message);
      return;
    }
    setForgotStep('code');
  };

  const handleResetPassword = async () => {
    if (!forgotCodeValid || !forgotNewPasswordValid || forgotSending) return;
    const trimmed = forgotEmail.trim();
    setForgotSending(true);
    Keyboard.dismiss();
    // verifyOtp med type:'recovery' valideras koden mot Supabase och
    // returnerar en session som ger oss rätt att updateUser.
    const { error: verifyErr } = await runAuthExclusive(() =>
      supabase.auth.verifyOtp({
        email: trimmed,
        token: forgotCode,
        type: 'recovery',
      }),
    );
    if (verifyErr) {
      setForgotSending(false);
      quizVibeAlert('Invalid code', 'The code is incorrect or has expired. Request a new one.');
      return;
    }
    const { error: updateErr } = await supabase.auth.updateUser({ password: forgotNewPassword });
    setForgotSending(false);
    if (updateErr) {
      quizVibeAlert('Could not reset password', updateErr.message);
      return;
    }
    // Password uppdaterat — user är inloggad via recovery-sessionen.
    // Hämta profil och stäng modalen så HomeScreen renderar logged-in-läget.
    const profile = await loadProfile();
    if (profile) setProfile(profile);
    setProfileMenuVisible(false);
    quizVibeAlert('Password updated', 'You are now signed in with your new password.');
  };

  // ── Register-form: parsa year, gates, och submit ──────────────────
  const regParsedBirthYear = (() => {
    const n = parseInt(regBirthYearText, 10);
    if (isNaN(n) || n < MIN_BIRTH_YEAR || n > MAX_BIRTH_YEAR) return null;
    return n;
  })();
  // Password måste ha minst 6 tecken — i linje med NIST-baseline-policy så
  // användaren inte tvingas migrera från 1-2-tecken-lösenord när riktig
  // backend-validering kopplas in. Användaren måste även explicit trycka
  // Confirm för att låsa lösenordet och låsa upp nästa fält.
  const REG_PASSWORD_MIN_LENGTH = 6;
  const REG_PASSWORD_MAX_LENGTH = 32;
  const regPasswordValid = regPassword.length >= REG_PASSWORD_MIN_LENGTH;
  const regPasswordConfirmed = regPasswordValid;
  // Sekventiella gates: email → playerName → password → year → assistance → region.
  // Email måste nu Check:as (format + uniqueness) — inte bara ha giltigt format —
  // innan PlayerName låses upp.
  const regPlayerNameUnlocked = regEmailStatus === 'available';
  const regPasswordUnlocked = regPlayerNameUnlocked && regPlayerNameStatus === 'available';
  const regYearUnlocked = regPasswordUnlocked && regPasswordConfirmed;
  // Assistance ('full') och Region ('sweden') visas inte i formuläret — de
  // sätts som default i den skapade profilen. Year of birth är sista gaten.
  const isRegisterFormValid =
    regEmailStatus === 'available' &&
    regPlayerNameStatus === 'available' &&
    regPasswordConfirmed &&
    regParsedBirthYear !== null;

  // Email: ändra text → status faller till 'idle' så användaren måste Check:a
  // igen efter varje redigering (samma mönster som PlayerName).
  const handleRegEmailChange = (t: string) => {
    setRegEmail(t);
    if (regEmailStatus !== 'idle') setRegEmailStatus('idle');
  };

  // Automatisk validering (2026-10-20) ersätter Check/Confirm-knapparna:
  // email + Player Name kontrolleras REG_AUTO_CHECK_MS efter sista
  // tangenttrycket (och direkt vid blur för email). Request-id-refs kastar
  // svar från en äldre kontroll om användaren hunnit skriva vidare —
  // samma RPC:er och lokala regler som förut, inget är försvagat.
  const regEmailCheckIdRef = useRef(0);
  // Password-fältet — Next-tangenten på namn-keyboardet flyttar fokus hit.
  const regPasswordInputRef = useRef<TextInput>(null);
  const regNameCheckIdRef = useRef(0);
  // Auto-genererade namn markeras 'available' direkt (som förut) — hoppa
  // över den automatiska kontrollen för exakt det värdet.
  const regGeneratedNameRef = useRef<string | null>(null);

  // Check-knapp på email: (1) format via REG_EMAIL_REGEX, (2) uniqueness via
  // email_exists-RPC. Fail-open till 'available' vid nätverksfel — Register-
  // submitens signUp är sista auktoriteten (samma som playerName-checken).
  const handleRegCheckEmail = async () => {
    const trimmed = regEmail.trim();
    if (!trimmed) return;
    const id = ++regEmailCheckIdRef.current;
    if (!REG_EMAIL_REGEX.test(trimmed)) {
      setRegEmailStatus('invalid');
      return;
    }
    setRegEmailStatus('checking');
    try {
      const exists = await emailExists(trimmed);
      if (id !== regEmailCheckIdRef.current) return;
      setRegEmailStatus(exists ? 'taken' : 'available');
    } catch {
      if (id !== regEmailCheckIdRef.current) return;
      setRegEmailStatus('available');
    }
  };

  useEffect(() => {
    if (profileMenuStep !== 'register' || !regEmail.trim()) return;
    const t = setTimeout(() => { void handleRegCheckEmail(); }, REG_AUTO_CHECK_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regEmail, profileMenuStep]);

  const handleRegCheckPlayerName = async () => {
    const trimmed = regPlayerName.trim();
    if (!trimmed) return;
    // Validera den normaliserade formen (orphan-dash strippas). Fältet
    // skrivs INTE om här — kontrollen körs medan användaren skriver, och
    // submit normaliserar själv.
    const normalized = normalizePlayerName(trimmed);
    const id = ++regNameCheckIdRef.current;
    setRegPlayerNameStatus('checking');
    // Snabb lokal validering (format + profanity + mock-blocklist).
    const localResult = validatePlayerName(normalized);
    if (localResult !== 'available') {
      setRegPlayerNameStatus(localResult);
      return;
    }
    // Riktigt uniqueness-check mot Supabase: om namnet finns → 'taken'.
    try {
      const exists = await playerNameExists(normalized);
      if (id !== regNameCheckIdRef.current) return;
      setRegPlayerNameStatus(exists ? 'taken' : 'available');
    } catch {
      if (id !== regNameCheckIdRef.current) return;
      // Vid nätverksfel: faller tillbaka på lokal validering (godkänd).
      setRegPlayerNameStatus('available');
    }
  };

  useEffect(() => {
    if (profileMenuStep !== 'register' || !regPlayerName.trim()) return;
    if (regGeneratedNameRef.current === regPlayerName) return;
    const t = setTimeout(() => { void handleRegCheckPlayerName(); }, REG_AUTO_CHECK_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regPlayerName, profileMenuStep]);

  // Rensa namnet och låt användaren skriva eget. Status faller till 'idle'
  // så Password-låset stängs igen tills nytt namn validerats via Check.
  // Refokus → CodeKeyboard:n stannar uppe (custom keyboard pushar inte layout).
  const handleRegRemoveName = () => {
    regNameCheckIdRef.current++;
    regGeneratedNameRef.current = null;
    setRegPlayerName('');
    setRegPlayerNameStatus('idle');
    setRegPlayerNameKbMode('letter');
    regPlayerNameLettersRef.current?.focus();
  };

  const applyRegGenerated = (generated: string) => {
    regNameCheckIdRef.current++;
    regGeneratedNameRef.current = generated;
    setRegPlayerName(generated);
    setRegPlayerNameStatus('available');
    Keyboard.dismiss();
  };

  // Auto-generera Player Name. Två branches:
  //   • Fältet tomt → generera direkt (ingen prefix → "Abcdefghi-1234567").
  //   • Användaren har redan typat letters → fråga "Try to keep PlayerName
  //     letters or not?". Yes-branchen bevarar letters; No regenererar allt.
  const handleRegGenerateName = () => {
    const trimmedLetters = getPlayerNameLetters(regPlayerName.trim());
    if (trimmedLetters.length > 0) {
      quizVibeAlert(
        'Auto-generate Player Name',
        'Try to keep PlayerName letters or not?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Replace all',
            onPress: () => applyRegGenerated(generatePlayerName(TAKEN_PLAYER_NAMES)),
          },
          {
            text: 'Keep letters',
            onPress: () => applyRegGenerated(generatePlayerName(TAKEN_PLAYER_NAMES, { keepLetters: trimmedLetters })),
          },
        ],
      );
      return;
    }
    applyRegGenerated(generatePlayerName(TAKEN_PLAYER_NAMES));
  };

  // CodeKeyboard skickar tecknet hit. Helpers upprätthåller format per
  // tangenttryck: letters först (max 10, första versal/resten gemener),
  // dash auto-insertas vid första digit-tryck, max 7 digits.
  const handleRegPlayerNameKeyPress = (char: string) => {
    setRegPlayerName((prev) =>
      regPlayerNameKbMode === 'letter'
        ? appendPlayerNameLetter(prev, char)
        : appendPlayerNameDigit(prev, char),
    );
    if (regPlayerNameStatus !== 'idle') setRegPlayerNameStatus('idle');
  };

  const handleRegPlayerNameBackspace = () => {
    setRegPlayerName((prev) =>
      regPlayerNameKbMode === 'letter'
        ? backspacePlayerNameLetters(prev)
        : backspacePlayerNameDigits(prev),
    );
    if (regPlayerNameStatus !== 'idle') setRegPlayerNameStatus('idle');
  };

  const toggleRegPlayerNameKbMode = () => {
    if (regPlayerName.length === 0 && regPlayerNameKbMode === 'letter') return;
    if (regPlayerNameKbMode === 'letter') {
      setRegPlayerNameKbMode('digit');
      regPlayerNameDigitsRef.current?.focus();
    } else {
      setRegPlayerNameKbMode('letter');
      regPlayerNameLettersRef.current?.focus();
    }
  };

  // Player Name auto-fyll borttagen — användaren ska aktivt välja namn
  // (typa eller trycka Auto-generate). Fältet startar tomt vid open och
  // resets återgår alltid till tom enligt step/visible-effekterna ovan.

  // Password — användaren måste explicit Confirm:a innan year låses upp.
  // Om de ändrar password efteråt återställs confirmed-state.
  const handleRegPasswordChange = (t: string) => {
    setRegPassword(t);
  };

  // När registreringen är klar — skicka aktiveringsmail, logga INTE in.
  // Email-verifiering (Supabase "Confirm email" PÅ): signUp() returnerar en
  // user men INGEN session förrän användaren klickat på aktiveringslänken.
  // Vi skapar därför INGEN lokal profil här (saveProfile skulle seeda
  // login-spegeln → fantom-inloggat läge) och navigerar i stället till
  // login-steget efter en bekräftelse-popup. Profiles-raden skapas server-
  // side av handle_new_user-trigger:n (migration 0048) så PlayerName-login
  // fungerar direkt efter bekräftelse.
  const handleRegisterSubmit = async () => {
    if (!isRegisterFormValid || regParsedBirthYear === null) return;
    const trimmedEmail = regEmail.trim();
    const normalizedPlayerName = normalizePlayerName(regPlayerName.trim());
    // Beräkna default game era: från starten av spelarens generation till
    // slutet av generation+2 (A=1950-64, B=1965-80, C=1981-96, D=1997-2012, E=2013-2026).
    // Skickas som metadata så handle_new_user-trigger:n kan skriva exakt
    // rätt era-default på profiles-raden redan vid signup.
    const _regCurrentYear = new Date().getFullYear();
    const _genEndYears = [1964, 1980, 1996, 2012, _regCurrentYear];
    const _genIdx = regParsedBirthYear <= 1964 ? 0 : regParsedBirthYear <= 1980 ? 1 : regParsedBirthYear <= 1996 ? 2 : regParsedBirthYear <= 2012 ? 3 : 4;
    const _defaultEraTo = _genEndYears[Math.min(_genIdx + 2, 4)];
    // Rensa en ev. kvarvarande guest/anon-session innan signup så det nya
    // kontot skapas rent (best-effort; no-op när ingen session finns).
    try {
      await supabase.auth.signOut();
    } catch {
      /* best-effort */
    }
    // Supabase auth (email + password). Profil-fält skickas som user_metadata
    // → handle_new_user-trigger:n (0048) skapar profiles-raden server-side.
    const { data, error } = await runAuthExclusive(() => supabase.auth.signUp({
      email: trimmedEmail,
      password: regPassword,
      options: {
        // Efter klick på aktiveringslänken redirectar Supabase hit (måste
        // finnas i Auth → URL Configuration → Redirect URLs). Statisk sida i
        // docs/ (email-confirmed.html), publiceras från master.
        emailRedirectTo: 'https://quizvibe.se/email-confirmed.html',
        data: {
          playerName: normalizedPlayerName,
          birthYear: regParsedBirthYear,
          assistance: regAssistance,
          region: regRegion,
          gameEraFrom: regParsedBirthYear,
          gameEraTo: _defaultEraTo,
          // Nya konton startar med Parent Control AV (Peter 2026-11-13).
          // Ingen DB-kolumn — profileStorage läser detta som fallback när
          // AsyncStorage-cachen saknar värdet (gäller varje enhet).
          parentControlEnabled: false,
        },
      },
    }));
    if (error) {
      // Migration 0060: handle_new_user RAISE:ar när email/namn tillhör ett
      // konto som raderats senaste 365 dagarna. GoTrue wrappar trigger-fel
      // som "Database error saving new user" — mappa till vänlig text.
      const blocked = /database error saving new user|registration_blocked_deleted_account/i.test(error.message);
      quizVibeAlert(
        'Registration failed',
        blocked
          ? "This email or Player Name belonged to a deleted account and can't be reused for 12 months. Contact info@quizvibe.se if it was yours."
          : error.message,
      );
      return;
    }
    if (!data.user) {
      quizVibeAlert('Registration failed', 'Could not create account. Please try again.');
      return;
    }
    // Redan-registrerad, bekräftad email: med "Confirm email" PÅ returnerar
    // signUp tyst en user med tom identities[] och skickar INGET mail
    // (GoTrue anti-enumerering). Visa då INTE "mail skickat"-popupen.
    if ((data.user.identities?.length ?? 0) === 0) {
      quizVibeAlert(
        'Email already registered',
        'This email is already registered. Please log in.',
      );
      setProfileMenuStep('login');
      return;
    }
    identify(data.user.id, { assistance: regAssistance, region: regRegion });
    track('user_registered', { assistance: regAssistance, region: regRegion });
    // Ingen inloggning här — användaren måste bekräfta mailet först.
    setProfileMenuStep('login');
    quizVibeAlert(
      'Check your email',
      'Email has been sent to you with Activation link. Confirm via the link and then login to your new QuizVibe account.',
    );
  };

  // Bekräftar och loggar ut. Rensar Supabase-sessionen + AsyncStorage-cachen.
  // Logout (2026-10-21): bekräftelsen är en QuizVibeDialogOverlay INUTI
  // profileMenu-Modalen — en native Alert över en öppen RN-Modal kunde sväljas
  // på iOS ("Log out gör ingenting"). Själva utloggningen går via delade
  // performLogout() (tidstak på lobby-städningen) med "Logging out…"-läge.
  const [logoutConfirmVisible, setLogoutConfirmVisible] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const handleLogout = () => setLogoutConfirmVisible(true);
  const handleConfirmLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await performLogout();
      setProfile(null);
      track('user_logged_out');
      resetIdentity();
    } finally {
      setLoggingOut(false);
      setLogoutConfirmVisible(false);
      setProfileMenuVisible(false);
    }
  };

  const appNameFont = fontsLoaded ? 'Nunito_700Bold' : undefined;
  const taglineFont = fontsLoaded ? 'Nunito_400Regular' : undefined;

  // Home v2 (LÅST 2026-10-16) — den låsta Brand Mastern applicerad på Home.
  // Gäst-Home (utloggad) har ordningen: brand → Play as guest → Start New
  // Game (metallisk guld) → Join a Game → samtyckesrad → QuizVibe user /
  // Register or Login. Inloggad: brand → Start New Game → Join a Game →
  // Marathon/H2H → (fällbar) Play as guest. Gör inte om ordningen.

  // Register-sektionen (QuizVibe user-rubrik + Register or Login) — renderas
  // längst ned på gäst-Home, under guest-sektionen.
  const registerSection = (
    <>
      {/* appNameFont (Nunito_700Bold) — en explicit fontFamily
          override:ar fontWeight på iOS, så bold kräver bold-filen
          (taglineFont = 400Regular renderade rubriken tunn). */}
      {/* Rubrik + info-ikon på samma rad. Ikonen öppnar
          jämförelsen user vs guest (USER_VS_GUEST_ROWS). Samma
          ikon sitter på Guest-rubriken nedan och öppnar samma
          modal — skillnaden ska kunna läsas från båda hållen. */}
      <View style={styles.sectionHeaderRow}>
        <Text
          style={[
            // Samma neutrala grå rubrikstil som "Play as guest".
            styles.guestSectionHeader,
            styles.mutedSectionHeader,
            { marginTop: 0, fontFamily: appNameFont },
          ]}
        >
          QuizVibe user
        </Text>
        <Pressable
          onPress={() => setCompareInfoVisible(true)}
          hitSlop={10}
          style={({ pressed }) => [styles.infoIconBtn, styles.mutedInfoIconBtn, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel="What is included as a QuizVibe user compared to Guest"
        >
          <Text style={[styles.infoIconText, styles.mutedInfoIconText]}>i</Text>
        </Pressable>
      </View>
      <Animated.View style={{ transform: [{ scale: pulse }] }}>
        <TouchableOpacity
          style={[styles.gameBtn, styles.gameBtnRegister]}
          activeOpacity={0.85}
          onPress={() => setProfileMenuVisible(true)}
        >
          <Text
            style={[
              styles.gameBtnText,
              { fontFamily: fontsLoaded ? 'Nunito_600SemiBold' : undefined },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            Register or Login
          </Text>
        </TouchableOpacity>
      </Animated.View>
    </>
  );

  // Home v2: "Join a Game" (f.d. "Invitation - Room code") i samma stil för
  // inloggad och gäst. Neutral i vila; guldkant + blinkande "New" BARA när en
  // ny inbjudan finns (samma notifieringsspråk som H2H). Titeln förblir vit
  // — guld bär tillståndet via kant/etikett/pil, inte via huvudtexten.
  const joinGameButton = (onPress: () => void, hasUpdate: boolean) => (
    <TouchableOpacity
      style={[styles.gameBtn, styles.gameBtnJoinCode, styles.neutralBtn, hasUpdate && styles.goldStateBorder]}
      activeOpacity={0.85}
      onPress={onPress}
      accessibilityLabel={hasUpdate ? 'Join a Game, enter room code. New invitation' : 'Join a Game, enter room code'}
    >
      <View style={styles.joinCodeTitleWrap} pointerEvents="none">
        <Text
          style={[
            styles.gameBtnText,
            { color: Colors.textPrimary },
            { fontFamily: fontsLoaded ? 'Nunito_600SemiBold' : undefined },
          ]}
          numberOfLines={1}
        >
          Join a Game
        </Text>
        <Text style={[styles.joinSub, { fontFamily: taglineFont }]} numberOfLines={1}>
          Enter room code
        </Text>
      </View>
      {hasUpdate && (
        <Animated.Text style={[styles.joinCodeUpdateLabel, { opacity: inviteBlink }]} numberOfLines={1}>
          New
        </Animated.Text>
      )}
      <Animated.Text
        style={[
          styles.joinCodeChevron,
          { color: hasUpdate ? Colors.warning : BrandUi.iconMuted },
          hasUpdate && { opacity: inviteBlink },
        ]}
      >
        ›
      </Animated.Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safe}>

      {/* ── Top board (login status) ─────────────────────────── */}
      {/* Döljs helt när utloggad — "Register or Login"-pillen var redundant
          mot den gröna Register or Login-knappen i actions-sektionen som är
          primär CTA för utloggade. Visas när profil finns (login-pill med
          avatar + PlayerName → profil-menyn). */}
      {isLoggedIn && (
        <View onLayout={(e) => setBannerHeight(e.nativeEvent.layout.height)}>
          <TopUserBanner
            profile={profile}
            open={profileMenuVisible}
            onPress={() => setProfileMenuVisible(true)}
          />
        </View>
      )}

      <ScrollView
        style={styles.containerScroll}
        // Inloggad: knappsektionen ligger direkt under brand-blocket i stället
        // för att space-between trycker ned den (Peter 2026-11-04).
        contentContainerStyle={[
          styles.container,
          (guestPinActive || isLoggedIn) && { justifyContent: 'flex-start' },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >

        {/* ── Brand ──────────────────────────────────────────── */}
        <View
          style={styles.brandSection}
          onLayout={(e) => {
            if (hostTypeExpanded !== 'none') return;
            const bottom = e.nativeEvent.layout.y + e.nativeEvent.layout.height;
            setGuestPinLayout((prev) => (prev.brandBottom === bottom ? prev : { ...prev, brandBottom: bottom }));
          }}
        >
          {/* Låst Brand Master (design/brand/), Metallic Gold, renderad med
              react-native-svg. Komposition B: ringen lika stor som i v1
              (116/83 pt v1-höjd → MARK_HEIGHT_FROM_V1, märke v2 2026-11-02),
              ordmärket (Manrope Bold) 95 % av den tidigare bredden 220/170 pt. */}
          <QuizVibeMarkSvg size={Math.round((SCREEN_HEIGHT < 600 ? 83 : 116) * MARK_HEIGHT_FROM_V1)} variant="metallic" />
          <View style={styles.appNameWrap}>
            <QuizVibeWordmarkSvg
              width={(SCREEN_HEIGHT < 600 ? 170 : 220) * WORDMARK_LOGO_SCALE}
              variant="metallic"
            />
          </View>
          {/* Home-tagline (Peter 2026-10-26): cross-fade mellan två fraser.
              Delad RotatingTagline — samma som i Lobby. */}
          <View style={styles.taglineWrap}>
            <RotatingTagline
              textStyle={[styles.tagline, styles.taglineCentered, { fontFamily: taglineFont }]}
            />
          </View>
        </View>

        {/* ── Primary actions ───────────────────────────────── */}
        {/* Knappordning (uppifrån), Home v2 (låst 2026-10-16):
              Inloggad: Start New Game (metallisk guld) → Join a Game →
                Marathon/H2H → fällbar "Play as guest".
              Utloggad: Play as guest → Start New Game (metallisk guld) →
                Join a Game → samtyckesrad → QuizVibe user / Register or Login.
            Pulse ligger på knapparna, aldrig på utfällda paneler. */}
        <View
          style={[
            styles.actionsSection,
            // Utloggad + utfälld: lås sektionen på samma y som i ihopfällt
            // läge så "← Back" hamnar exakt där "Start New Game" satt
            // (Peter 2026-11-04). Containerns space-between skulle annars
            // omfördela kolumnen när knapparna under döljs.
            guestPinActive && { marginTop: guestPinLayout.actionsTop - guestPinLayout.brandBottom },
            isLoggedIn && { marginTop: loggedInActionsMarginTop },
          ]}
          onLayout={(e) => {
            if (hostTypeExpanded !== 'none') return;
            const top = e.nativeEvent.layout.y;
            setGuestPinLayout((prev) => (prev.actionsTop === top ? prev : { ...prev, actionsTop: top }));
          }}
        >

          {/* Create Game — döljs helt när utloggad (tidigare 🔒-låst variant).
              Gold-tema för inloggade users (samma vokabulär som appens
              gold-CTA:er — Start Game-loggan, PREMIUM-badges). */}
          {isLoggedIn && hostTypeExpanded !== 'guest' && (
            <View>
              {/* Pulsen ligger BARA på knappen — den utfällda panelen ska
                  stå still. Tap togglar utfällningen av lobbytyp-valen.
                  Övriga Home-knappar döljs medan panelen är utfälld så
                  valet står ensamt (Peter 2026-08-07). */}
              <Animated.View style={{ transform: [{ scale: hostTypeExpanded === 'registered' ? 1 : pulse }] }}>
                <TouchableOpacity
                  style={[styles.gameBtn, styles.gameBtnUser, styles.gameBtnMetallic]}
                  activeOpacity={0.85}
                  onPress={() => {
                    // Collapse behöver ingen check. Vid expand körs credit-
                    // gaten FÖRST så "Out of Host Game Credits" visas direkt
                    // på knappen istället för efter Local/Remote-valet.
                    if (hostTypeExpanded === 'registered') {
                      setHostTypeExpanded('none');
                      return;
                    }
                    void checkHostCredits().then((credits) => {
                      if (credits) setHostTypeExpanded('registered');
                    });
                  }}
                >
                  {/* Metallisk guld-bakgrund — samma som Lobby/Get Ready-
                      knapparna och guld-Q-loggan (2026-10-15). */}
                  <MetallicGoldFill />
                  <Text
                    style={[
                      styles.gameBtnText,
                      styles.gameBtnUserText,
                      // Fetstil (Peter 2026-10-15) — samma som guldknapparna
                      // i Lobby (Start Game) och Get Ready (Press Play).
                      { fontFamily: fontsLoaded ? 'Nunito_700Bold' : undefined, fontWeight: '700' },
                    ]}
                  >
                    {/* Utfälld: knappen stänger panelen → "Go back" (Peter 2026-11-04). */}
                    {hostTypeExpanded === 'registered' ? (
                      <>
                        <Text style={styles.homeBackArrow}>{'←  '}</Text>
                        Back
                      </>
                    ) : 'Start New Game'}
                  </Text>
                </TouchableOpacity>
              </Animated.View>
              {hostTypeExpanded === 'registered' && (
                <HostTypeOptions
                  heading="Choose how to play"
                  accentColor={BrandUi.border}
                  iconColor={BrandUi.icon}
                  iconAccentColor={BrandUi.icon}
                  arrowColor={BrandUi.iconMuted}
                  pressedBorderColor={Colors.warning}
                  onSelect={(lobbyType) => {
                    // Kollapsa INTE panelen här. setHostTypeExpanded('none')
                    // skulle synkront återinföra Join-knappen + HomeExtrasRow
                    // + guest-sektionen i layouten, och eftersom container:n
                    // är flexGrow:1 + justifyContent:'space-between'
                    // redistribueras hela kolumnen → synligt hopp INNAN
                    // /lobby ens pushats (handleCreateGame await:ar credits +
                    // registerActiveRoom först). Låt panelen stå kvar frusen
                    // under async-gapet + push-slide-outen; den nollställs
                    // off-screen i blur-cleanup:en (useFocusEffect nedan).
                    if (creatingGameRef.current) return;
                    creatingGameRef.current = true;
                    setCreatingLobbyType(lobbyType);
                    void handleCreateGame(lobbyType).finally(() => {
                      // Släpp guarden när flödet settlar — täcker både
                      // success-pushen och credit-/registrerings-abort:en
                      // (Alert + return utan navigation).
                      creatingGameRef.current = false;
                      setCreatingLobbyType(null);
                    });
                  }}
                  loadingType={creatingLobbyType}
                />
              )}
            </View>
          )}

          {/* Join a Game — inloggad. Döljs när en lobbytyp-utfällning är
              aktiv. Guldkant + "New" bara när en ny inbjudan finns. */}
          {isLoggedIn && hostTypeExpanded === 'none' && (
            <Animated.View style={{ transform: [{ scale: pulse }] }}>
              {joinGameButton(() => openJoin('choose', { hideGuest: true }), inviteSignal.hasNewInvite)}
            </Animated.View>
          )}

          {/* Remote Play History — inloggat läge: grupperas med de gyllene user-
              knapparna ovanför (naturlig actionsSection-gap, ingen extra
              marginTop) så den hamnar OVANFÖR guest-rubriken nedan.
              Utloggade guests får den kvar sist på skärmen (se blocket
              efter actionsSection). Renderar sig själv bara när användaren
              har minst en 1vs1-match — annars null. */}
          {isLoggedIn && hostTypeExpanded === 'none' && <HomeExtrasRow />}

          {/* "Play as guest"-rubriken — gäst-Home (utloggad) börjar här.
              Döljs när en lobbytyp-utfällning är aktiv. marginTop ger luft
              mellan taglinen och gästsektionen (Peter 2026-10-16, empiriskt
              tunat). Gästens knappar ligger under (Start New Game, Join a
              Game) — de döljs visuellt när Join-modalen är öppen så sheetens
              rundade ovankant inte avslöjar dem bakom. */}
          {/* Står kvar (osynlig) när panelen är utfälld så knappen under inte
              flyttas uppåt. */}
          {!isLoggedIn && (hostTypeExpanded === 'none' || guestPinActive) && (
            <>
              <View
                style={[styles.sectionHeaderRow, { marginTop: Spacing.xl + Spacing.lg }, guestPinActive && { opacity: 0 }]}
                pointerEvents={guestPinActive ? 'none' : 'auto'}
              >
                <Text
                  style={[
                    styles.guestSectionHeader,
                    styles.mutedSectionHeader,
                    { fontFamily: appNameFont, marginTop: 0 },
                  ]}
                >
                  Play as guest
                </Text>
                {/* Ingen info-ikon här i utloggat läge (Peter 2026-11-04) —
                    jämförelsen nås via info-ikonen vid "QuizVibe user". */}
              </View>
            </>
          )}

          {/* Start New Game (guest-host) — synlig i BÅDA login-lägena (inloggade
              spelare ska också kunna hosta som guest). Pulserar alltid.
              Ingen badge (Home v2).
              Öppnar guest-HOST-formen
              (begränsad registrering → lobby som host). Inloggad: extra
              marginTop (Spacing.xl, samma sektions-separation som guest-
              rubriken i utloggat läge) så knappen distanseras från de
              gyllene user-knapparna ovanför — trial-vägen är sekundär. */}
          {/* Döljs helt när "Start New Game"-utfällningen är aktiv (valet
              ska stå ensamt). */}
          {hostTypeExpanded !== 'registered' && (
          <View
            style={[
              joinVisible && { opacity: 0 },
              isLoggedIn && hostTypeExpanded === 'none' && { marginTop: Spacing.xxxl + Spacing.lg },
            ]}
            pointerEvents={joinVisible ? 'none' : 'auto'}
            onLayout={(e) => {
              // Utloggad: gästknappens y inom actions-sektionen — används för
              // att lägga inloggads Start New Game på samma nivå.
              if (isLoggedIn || hostTypeExpanded !== 'none') return;
              const y = e.nativeEvent.layout.y;
              setGuestPinLayout((prev) => (prev.guestBtnY === y ? prev : { ...prev, guestBtnY: y }));
            }}
          >
            {/* Inloggad: ingen "Play as guest"-rubrik/info-ikon/fold längre
                (Peter 2026-11-04) — bara knappen, alltid synlig. Wrapperns
                marginTop (xl) behåller avståndet uppåt. */}
            {(
              <>
                {/* Pulsen ligger BARA på knappen — utfälld panel står still. */}
                <Animated.View
                  style={{ transform: [{ scale: hostTypeExpanded === 'guest' ? 1 : pulse }] }}
                >
                  <TouchableOpacity
                    style={[
                      styles.gameBtn,
                      // Utloggad: samma metalliska guld som inloggads Start New
                      // Game (gästens primära handling). Inloggad gäst-väg:
                      // neutral yta — den är sekundär under de egna knapparna.
                      isLoggedIn
                        ? [styles.gameBtnGuest, styles.neutralBtn]
                        : [styles.gameBtnUser, styles.gameBtnMetallic],
                    ]}
                    activeOpacity={0.85}
                    onPress={() =>
                      setHostTypeExpanded((prev) => (prev === 'guest' ? 'none' : 'guest'))
                    }
                  >
                    {!isLoggedIn && <MetallicGoldFill />}
                    <Text
                      style={[
                        styles.gameBtnText,
                        isLoggedIn
                          ? { fontFamily: fontsLoaded ? 'Nunito_600SemiBold' : undefined }
                          : [styles.gameBtnUserText, { fontFamily: fontsLoaded ? 'Nunito_700Bold' : undefined, fontWeight: '700' as const }],
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {/* Inloggad: knappen under Play as guest-rubriken heter
                          Play as Guest (skiljer den från egna Start New Game). */}
                      {/* Utfälld: knappen stänger panelen → "Go back" (Peter 2026-11-04). */}
                      {hostTypeExpanded === 'guest' ? (
                        <>
                          <Text style={styles.homeBackArrow}>{'←  '}</Text>
                          Back
                        </>
                      ) : isLoggedIn ? 'Play as Guest' : 'Start New Game'}
                    </Text>
                    {/* Inga badges på Home-knapparna (Home v2): FREE togs bort
                        från Register or Login 2026-10-16. */}
                  </TouchableOpacity>
                </Animated.View>
                {hostTypeExpanded === 'guest' && (
                  <HostTypeOptions
                    heading="Choose how to play"
                    accentColor={BrandUi.border}
                    iconColor={BrandUi.icon}
                    iconAccentColor={BrandUi.icon}
                    arrowColor={BrandUi.iconMuted}
                    pressedBorderColor={Colors.warning}
                    // Head-to-head visas aldrig i gästens utfällning (Peter
                    // 2026-10-16 — den låsta raden för utloggade är borttagen).
                    remoteMode="hidden"
                    guestHost
                    onSelect={(lobbyType) => {
                      setHostTypeExpanded('none');
                      setGuestLobbyType(lobbyType);
                      openJoin('guest-host');
                    }}
                  />
                )}
              </>
            )}
          </View>
          )}

          {/* Utloggad: gästens "Join a Game" UNDER Start New Game, därefter
              samtyckesraden och sist QuizVibe user / Register or Login. */}
          {!isLoggedIn && hostTypeExpanded === 'none' && (
            <Animated.View
              style={[joinVisible && { opacity: 0 }, { transform: [{ scale: pulse }] }]}
              pointerEvents={joinVisible ? 'none' : 'auto'}
            >
              {joinGameButton(() => openJoin('guest'), false)}
            </Animated.View>
          )}
          {!isLoggedIn && hostTypeExpanded === 'none' && (
            <View style={{ marginTop: Spacing.xl, gap: Spacing.md }}>{registerSection}</View>
          )}
        </View>

        {/* ── Remote Play History (utloggad/guest) ──────────────
            Huvudknapp för Remote 1v1-dueller — navigerar till den
            dedikerade /my-matches-skärmen där matcherna listas. Renderar
            sig själv bara när användaren har matcher — annars null.
            Blinkande "New update" + guld-pil när något ändrats.
            Inloggade får den högre upp (inuti actionsSection, ovanför
            guest-rubriken); här ligger guest-varianten kvar sist.
            Döljs (som övriga Home-knappar) medan en lobbytyp-utfällning
            är aktiv så valet står ensamt. */}
        {!isLoggedIn && hostTypeExpanded === 'none' && (
          <View style={{ marginTop: Spacing.xl }}>
            <MyMatchesSection />
          </View>
        )}

        {/* ── Footer ─────────────────────────────────────────── */}
        {/* FAQ visas bara för utloggade, under samtyckesraden nedan. Inloggade
            når FAQ via Profile (Peter 2026-11-04). */}
        {/* Juridisk samtyckesrad — ENBART gäst-Home (Peter 2026-10-16), längst
            ner under footern (Peter 2026-10-21).
            Ingen checkbox (gästspel ska vara friktionsfritt) och inte för
            inloggade (de har redan godkänt vid registrering). Länkarna
            öppnar samma sidor som Store/Profile. */}
        {!isLoggedIn && hostTypeExpanded === 'none' && (
          <Text
            style={[styles.legalText, styles.legalTextFooter, { fontFamily: taglineFont }, joinVisible && { opacity: 0 }]}
          >
            {/* Fast radbrytning: länkarna samlas på rad två. */}
            {'By continuing, you agree to our\n'}
            <Text
              style={styles.legalLink}
              onPress={() => WebBrowser.openBrowserAsync('https://quizvibe.se/legal/terms/')}
              accessibilityRole="link"
            >
              Terms of Use
            </Text>
            {' '}and{' '}
            <Text
              style={styles.legalLink}
              onPress={() => WebBrowser.openBrowserAsync('https://quizvibe.se/legal/privacy/')}
              accessibilityRole="link"
            >
              Privacy Policy
            </Text>
            .
          </Text>
        )}
        {/* Utloggad: FAQ under "By continuing…" (Peter 2026-11-04). */}
        {!isLoggedIn && hostTypeExpanded === 'none' && (
          <View style={[styles.footer, joinVisible && { opacity: 0 }]}>
            <Pressable onPress={() => router.push('/faq?from=/')} hitSlop={8}>
              {({ pressed }) => (
                <Text
                  style={[
                    styles.footerText,
                    styles.footerLink,
                    { fontFamily: taglineFont },
                    pressed && { opacity: 0.6 },
                  ]}
                >
                  FAQ
                </Text>
              )}
            </Pressable>
          </View>
        )}
      </ScrollView>

      <JoinModal
        visible={joinVisible}
        onClose={() => {
          setJoinVisible(false);
          // Nollställ lobbytypen när guest-host-formen stängs — annars
          // lever ett tidigare '1v1'-val kvar i sessions-state och kan
          // följa med in i ett senare guest-host-flöde.
          setGuestLobbyType('multiplayer');
          // Draften är förbrukad när formen väl öppnats med den; utan detta
          // skulle ett senare, orelaterat Join-as-Guest återuppliva gamla
          // fält.
          setGuestJoinDraft(null);
        }}
        initialStep={joinInitialStep}
        hideGuest={joinHideGuest}
        currentPlayerName={profile?.playerName ?? null}
        guestHostLobbyType={guestLobbyType}
        onRemoteAccountRequired={handleRemoteAccountRequired}
        initialGuestDraft={guestJoinDraft}
        hasNewInvite={inviteSignal.hasNewInvite}
        onInvitesSeen={inviteSignal.markInvitesSeen}
      />

      {/* Lobbytyp-väljaren är INLINE under respektive Start-knapp
          (HostTypeOptions) — ingen separat modal. */}

      {/* ── Profile-meny ─────────────────────────────────────── */}
      {/* När utloggad: Register / Log in. När inloggad: Log out.
          Login-steget visar playerName + password-form. */}
      <Modal
        visible={profileMenuVisible}
        transparent
        animationType={profileMenuCloseInstant ? 'none' : 'fade'}
        onRequestClose={() => setProfileMenuVisible(false)}
      >
        <KeyboardAvoidingView
          style={profileMenu.overlay}
          // behavior="padding" lägger till padding-bottom = tangentbordet:s
          // höjd när det öppnas. Sheet:en pushas upp så bottom-knapparna
          // hålls ovanför tangentbordet. Password-fältet scrollas separat
          // till syn via Keyboard.addListener-eventet (se useEffect nedan).
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <TouchableOpacity
            style={profileMenu.backdrop}
            activeOpacity={1}
            onPress={() => setProfileMenuVisible(false)}
          />
          <View
            style={[
              profileMenu.sheet,
              // Kontomenyn (inloggad) är kort — mindre bottenluft under Cancel.
              isLoggedIn && profileMenuStep === 'menu' && profileMenu.sheetAccount,
            ]}
          >
            {/* ── Inloggad: header + Log out ────────────── */}
            {isLoggedIn && profileMenuStep === 'menu' && (
              <>
                {/* Konto-sheet (Home v2, 2026-10-16): informativ identitets-
                    header (ingen knapp-look), neutrala menyrader i stället för
                    blå-konturerade CTA-knappar, och en neutral Log out-rad.
                    Delete Account visas MEDVETET inte här (konto-hantering
                    hör hemma i Profile-skärmens sheet / Danger zone). */}
                <View style={profileMenu.header}>
                  {profile?.selectedAvatarId && profile?.avatarSource !== 'default' ? (
                    <Text style={profileMenu.headerEmoji}>
                      {getAvatarEmojiById(profile?.selectedAvatarId)}
                    </Text>
                  ) : null /* Ingen Q-ikon före namnet (Peter 2026-11-04). */}
                  <View style={{ flex: 1 }}>
                    <Text style={profileMenu.headerName}>
                      {profile?.playerName?.trim() || 'Signed in'}
                    </Text>
                    {/* E-post under namnet (återinförd 2026-11-06, Peter) — samma
                        identitetsblock som Profile-skärmens konto-sheet. */}
                    <Text style={profileMenu.headerStatus} numberOfLines={1}>
                      {profile?.email?.trim() || 'Logged in'}
                    </Text>
                  </View>
                </View>

                {/* "Profile settings" + "Store" borttagna (Peter 2026-11-04) — nås
                    via bottom banner. */}

                <View style={profileMenu.menuDivider} />

                {/* Neutral sekundär rad (ingen röd, UI 2026-10-20).
                    handleLogout har kvar sin bekräftelse-Alert. */}
                <TouchableOpacity
                  style={profileMenu.logoutRow}
                  activeOpacity={0.6}
                  onPress={handleLogout}
                  disabled={loggingOut}
                >
                  <LogoutIcon size={22} color={Colors.error} />
                  <Text style={profileMenu.logoutRowText}>Log out</Text>
                </TouchableOpacity>
              </>
            )}

            {/* ── Utloggad: Register / Log in ──────────── */}
            {!isLoggedIn && profileMenuStep === 'menu' && (
              <>
                <Text style={profileMenu.title}>Welcome to QuizVibe</Text>
                {/* Kontextuell subtitel: Remote 1vs1-gaterna skickar in en
                    förklaring via authNotice (de visar ingen Alert, så detta
                    är enda stället spelaren får veta varför de hamnade här).
                    Annars default-texten. */}
                <Text style={profileMenu.subtitle}>
                  {authNotice ?? 'Create an account to save your progress and play with friends.'}
                </Text>

                {/* Register = arkets primära val: tunn guld kant (Brand
                    Master). FREE-badgen borttagen 2026-10-16. */}
                <TouchableOpacity
                  style={[profileMenu.secondaryBtn, profileMenu.secondaryBtnFree]}
                  onPress={handleRegister}
                >
                  <Text style={profileMenu.secondaryBtnText}>Register</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={profileMenu.secondaryBtn}
                  onPress={() => setProfileMenuStep('login')}
                >
                  <Text style={profileMenu.secondaryBtnText}>Log in</Text>
                </TouchableOpacity>
              </>
            )}

            {/* ── Login-form ───────────────────────────── */}
            {!isLoggedIn && profileMenuStep === 'login' && (
              <>
                <TouchableOpacity
                  onPress={() => setProfileMenuStep('menu')}
                  style={profileMenu.backBtn}
                  hitSlop={10}
                >
                  <Text style={profileMenu.backText}>← Back</Text>
                </TouchableOpacity>

                {/* Rullande yta ovanför tangentbordet (samma mönster som
                    gästformuläret): flexShrink låter den krympa när custom-
                    tangentbordet tar plats nedanför, så tangentbordet aldrig
                    kapas. maxHeight bara medan tangentbordet är uppe. */}
                <ScrollView
                  ref={loginScrollRef}
                  keyboardShouldPersistTaps="handled"
                  style={{
                    flexShrink: 1,
                    maxHeight: loginPlayerNameFocused ? (SCREEN_HEIGHT < 700 ? 240 : 420) : undefined,
                  }}
                  contentContainerStyle={{ gap: SCREEN_HEIGHT < 700 ? Spacing.sm : Spacing.md }}
                >
                {/* Medan custom-tangentbordet är uppe döljs rubrik, undertext,
                    lägesväljare och glömt-länk — annars får tangentbordet inte
                    plats inom sheet:ens maxHeight (90 %) och kapas i botten. */}
                {!loginPlayerNameFocused && (
                <>
                <Text style={profileMenu.title}>Log in</Text>
                <Text style={profileMenu.subtitle}>Choose login method</Text>

                {/* Mode-toggle: PlayerName (split-field) vs Email (single field).
                    Speglar Lobby:s Game Mode-toggle visuellt — aktiv ruta får
                    primärblå border, inaktiv är dämpad. */}
                <View style={profileMenu.loginModeRow}>
                  <TouchableOpacity
                    style={[
                      profileMenu.loginModeBtn,
                      loginMode === 'playerName' && profileMenu.loginModeBtnActive,
                    ]}
                    onPress={() => {
                      setLoginMode('playerName');
                      setLoginPlayerNameFocused(false);
                    }}
                  >
                    <Text
                      style={[
                        profileMenu.loginModeText,
                        loginMode === 'playerName' && profileMenu.loginModeTextActive,
                      ]}
                    >
                      Player Name
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      profileMenu.loginModeBtn,
                      loginMode === 'email' && profileMenu.loginModeBtnActive,
                    ]}
                    onPress={() => {
                      setLoginMode('email');
                      setLoginPlayerNameFocused(false);
                    }}
                  >
                    <Text
                      style={[
                        profileMenu.loginModeText,
                        loginMode === 'email' && profileMenu.loginModeTextActive,
                      ]}
                    >
                      Email
                    </Text>
                  </TouchableOpacity>
                </View>
                </>
                )}

                {(() => {
                  // Lokal giltighet (bara format — INTE autentisering). Driver
                  // guldram/✓ och om Log in-CTA:n blir guld.
                  const loginNameValid = isPlayerNameFormatValid(normalizePlayerName(loginPlayerName.trim()));
                  const loginEmailValid = /^\S+@\S+\.\S+$/.test(loginEmail.trim());
                  const identifierValid = loginMode === 'playerName' ? loginNameValid : loginEmailValid;
                  const canSubmit = identifierValid && loginPassword.trim().length > 0;
                  const pwUnlocked = (loginMode === 'playerName' ? loginPlayerName : loginEmail).trim().length > 0;
                  return (
                    <>
                {loginMode === 'playerName' ? (
                  <View style={modal.fieldGroup}>
                    <Text style={modal.formLabel}>Player name</Text>
                    {/* EN visuell ruta som i gästformuläret: bokstäver + fast
                        "–" + siffror. Under huven två TextInputs (oförändrad
                        input-logik). Blå = redigeras, guld + ✓ = komplett. */}
                    <PlayerNameInput
                      letters={getPlayerNameLetters(loginPlayerName)}
                      digits={getPlayerNameDigits(loginPlayerName)}
                      lettersRef={loginPlayerNameLettersRef}
                      digitsRef={loginPlayerNameDigitsRef}
                      focusedField={loginPlayerNameFocused ? loginPlayerNameKbMode : null}
                      done={!loginPlayerNameFocused && loginNameValid}
                      digitsEditable={getPlayerNameLetters(loginPlayerName).length > 0}
                      digitsDimmed={getPlayerNameLetters(loginPlayerName).length === 0}
                      onLettersFocus={() => {
                        setLoginPlayerNameKbMode('letter');
                        setLoginPlayerNameFocused(true);
                        // Namnfältet är överst när rubriken döljs — rulla dit.
                        requestAnimationFrame(() => {
                          loginScrollRef.current?.scrollTo({ y: 0, animated: true });
                        });
                      }}
                      onDigitsFocus={() => {
                        if (getPlayerNameLetters(loginPlayerName).length === 0) {
                          loginPlayerNameLettersRef.current?.focus();
                          return;
                        }
                        setLoginPlayerNameKbMode('digit');
                        setLoginPlayerNameFocused(true);
                        requestAnimationFrame(() => {
                          loginScrollRef.current?.scrollTo({ y: 0, animated: true });
                        });
                      }}
                      onBlur={() => setLoginPlayerNameFocused(false)}
                    />
                  </View>
                ) : (
                  <View style={modal.fieldGroup}>
                    <Text style={modal.formLabel}>Email</Text>
                    <TextInput
                      style={[
                        profileMenu.input,
                        loginEmailFocused && profileMenu.inputActive,
                        !loginEmailFocused && loginEmailValid && modal.fieldDone,
                      ]}
                      placeholder="Email address"
                      placeholderTextColor={Colors.textDisabled}
                      value={loginEmail}
                      onChangeText={setLoginEmail}
                      onFocus={() => setLoginEmailFocused(true)}
                      onBlur={() => setLoginEmailFocused(false)}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="next"
                    />
                  </View>
                )}

                {/* Lösenord: blå vid fokus, aldrig guld (ifylld ≠ verifierad). */}
                <View
                  style={[modal.fieldGroup, !pwUnlocked && { opacity: 0.4 }]}
                  pointerEvents={pwUnlocked ? 'auto' : 'none'}
                >
                  <Text style={modal.formLabel}>Password</Text>
                  <View
                    style={[
                      profileMenu.passwordBox,
                      loginPasswordFocused && profileMenu.inputActive,
                    ]}
                  >
                    <TextInput
                      style={profileMenu.passwordInput}
                      placeholder="Password"
                      placeholderTextColor={Colors.textDisabled}
                      value={loginPassword}
                      onChangeText={setLoginPassword}
                      onFocus={() => setLoginPasswordFocused(true)}
                      onBlur={() => setLoginPasswordFocused(false)}
                      secureTextEntry={!loginShowPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="done"
                      onSubmitEditing={() => { if (canSubmit) handleLogin(); }}
                    />
                    <TouchableOpacity
                      onPress={() => setLoginShowPassword((v) => !v)}
                      hitSlop={10}
                      accessibilityLabel={loginShowPassword ? 'Hide password' : 'Show password'}
                    >
                      <EyeIcon off={loginShowPassword} />
                    </TouchableOpacity>
                  </View>
                  {/* Forgot-länk — diskret, direkt under lösenordet. Leder
                      till samma email-baserade recovery-flöde som förut.
                      Dold medan custom-tangentbordet är uppe (platsbrist). */}
                  {!loginPlayerNameFocused && (
                  <TouchableOpacity
                    onPress={() => setProfileMenuStep('forgot')}
                    style={profileMenu.forgotLinkWrap}
                    hitSlop={6}
                  >
                    <Text style={profileMenu.forgotLinkText}>
                      {loginMode === 'playerName' ? 'Forgot player name or password?' : 'Forgot password?'}
                    </Text>
                  </TouchableOpacity>
                  )}
                </View>

                {loginError && <Text style={profileMenu.loginErrorText}>{loginError}</Text>}

                {/* Guld = redo att skicka (lokalt giltigt), INTE inloggad. */}
                <TouchableOpacity
                  style={[
                    modal.joinBtn,
                    canSubmit ? modal.joinBtnGold : modal.joinBtnDisabled,
                  ]}
                  onPress={() => authAction.run('login', handleLogin)}
                  disabled={!canSubmit || authAction.busy}
                >
                  {canSubmit && <MetallicGoldFill />}
                  <LoadingContent loading={authAction.isBusy('login')} color="#000000">
                    <Text style={[modal.joinBtnText, canSubmit && modal.joinBtnGoldText]}>Log in</Text>
                  </LoadingContent>
                </TouchableOpacity>
                    </>
                  );
                })()}
                </ScrollView>

                {loginPlayerNameFocused && loginMode === 'playerName' && (
                  <CodeKeyboard
                    mode={loginPlayerNameKbMode}
                    letterCharset="ABCDEFGHIJKLMNOPQRSTUVWXYZ"
                    onPress={handleLoginPlayerNameKeyPress}
                    onBackspace={handleLoginPlayerNameBackspace}
                    onModeToggle={toggleLoginPlayerNameKbMode}
                    modeToggleDisabled={loginPlayerNameKbMode === 'letter' && loginPlayerName.length === 0}
                  />
                )}
              </>
            )}

            {/* ── Forgot password — 2-stegs OTP-flow ────────── */}
            {!isLoggedIn && profileMenuStep === 'forgot' && (
              <>
                <TouchableOpacity
                  onPress={() => {
                    if (forgotStep === 'code') {
                      setForgotStep('email');
                    } else {
                      setProfileMenuStep('login');
                    }
                  }}
                  style={profileMenu.backBtn}
                  hitSlop={10}
                >
                  <Text style={profileMenu.backText}>← Back</Text>
                </TouchableOpacity>

                {forgotStep === 'email' ? (
                  <>
                    <Text style={profileMenu.title}>Reset password</Text>
                    <Text style={profileMenu.subtitle}>
                      Enter the email you registered with. We&apos;ll send you a verification code.
                    </Text>

                    <TextInput
                      style={[
                        profileMenu.input,
                        !forgotEmailValid && profileMenu.inputActive,
                      ]}
                      placeholder="you@example.com"
                      placeholderTextColor={Colors.textDisabled}
                      value={forgotEmail}
                      onChangeText={setForgotEmail}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      maxLength={60}
                      returnKeyType="send"
                      onSubmitEditing={handleSendRecoveryCode}
                    />

                    {/* Guld primär-CTA (som Log in / Register) först när giltig. */}
                    {(() => {
                      // Förblir guld medan anropet pågår — spinnern bär "skickar".
                      const ready = forgotEmailValid;
                      return (
                        <TouchableOpacity
                          style={[modal.joinBtn, ready ? modal.joinBtnGold : modal.joinBtnDisabled]}
                          onPress={handleSendRecoveryCode}
                          disabled={!ready || forgotSending}
                        >
                          {ready && <MetallicGoldFill />}
                          <LoadingContent loading={forgotSending} color="#000000">
                            <Text
                              style={[
                                modal.joinBtnText,
                                ready ? modal.joinBtnGoldText : modal.joinBtnTextDisabled,
                              ]}
                            >
                              {'Send code'}
                            </Text>
                          </LoadingContent>
                        </TouchableOpacity>
                      );
                    })()}
                  </>
                ) : (
                  <>
                    <Text style={profileMenu.title}>Enter code</Text>
                    <Text style={profileMenu.subtitle}>
                      We sent a verification code to {forgotEmail.trim()}. Enter it below
                      along with your new password.
                    </Text>

                    <TextInput
                      style={[
                        profileMenu.input,
                        !forgotCodeValid && profileMenu.inputActive,
                      ]}
                      placeholder="Verification code"
                      placeholderTextColor={Colors.textDisabled}
                      value={forgotCode}
                      onChangeText={(t) => setForgotCode(t.replace(/\D/g, '').slice(0, 8))}
                      keyboardType="number-pad"
                      maxLength={8}
                      returnKeyType="next"
                    />

                    <View
                      pointerEvents={forgotCodeValid ? 'auto' : 'none'}
                      style={!forgotCodeValid && { opacity: 0.4 }}
                    >
                      <TextInput
                        style={[
                          profileMenu.input,
                          forgotCodeValid && !forgotNewPasswordValid && profileMenu.inputActive,
                        ]}
                        placeholder="New password (min 6 chars)"
                        placeholderTextColor={Colors.textDisabled}
                        value={forgotNewPassword}
                        onChangeText={setForgotNewPassword}
                        secureTextEntry
                        maxLength={32}
                        returnKeyType="done"
                        onSubmitEditing={handleResetPassword}
                      />
                    </View>

                    {(() => {
                      // Förblir guld medan anropet pågår — spinnern bär "skickar".
                      const ready = forgotCodeValid && forgotNewPasswordValid;
                      return (
                        <TouchableOpacity
                          style={[modal.joinBtn, ready ? modal.joinBtnGold : modal.joinBtnDisabled]}
                          onPress={handleResetPassword}
                          disabled={!ready || forgotSending}
                        >
                          {ready && <MetallicGoldFill />}
                          <LoadingContent loading={forgotSending} color="#000000">
                            <Text
                              style={[
                                modal.joinBtnText,
                                ready ? modal.joinBtnGoldText : modal.joinBtnTextDisabled,
                              ]}
                            >
                              {'Reset password'}
                            </Text>
                          </LoadingContent>
                        </TouchableOpacity>
                      );
                    })()}

                    <TouchableOpacity
                      onPress={handleSendRecoveryCode}
                      style={profileMenu.forgotLinkWrap}
                      hitSlop={6}
                      disabled={forgotSending}
                    >
                      <Text style={profileMenu.forgotLinkText}>
                        Didn&apos;t get the code? Send again
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </>
            )}

            {/* ── Register-form ──────────────────────────── */}
            {!isLoggedIn && profileMenuStep === 'register' && (
              <>
                <TouchableOpacity
                  onPress={() => setProfileMenuStep('menu')}
                  style={profileMenu.backBtn}
                  hitSlop={10}
                >
                  <Text style={profileMenu.backText}>← Back</Text>
                </TouchableOpacity>

                {/* På korta skärmar göms titel + subtitel medan PlayerName:s
                    custom CodeKeyboard är uppe, så fältet ryms ovanför det. */}
                {!(SCREEN_HEIGHT < 700 && regPlayerNameFocused) && (
                  <>
                    <Text style={profileMenu.title}>Register</Text>
                    <Text style={profileMenu.subtitle}>Set up your profile to start playing</Text>
                  </>
                )}

                <ScrollView
                  ref={regScrollRef}
                  // "always" istället för "handled" — säkerställer att
                  // Confirm/Check-knapparna definitivt får sin onPress
                  // när tangentbordet är uppe. "handled" hade en edge-case
                  // där tap blev konsumerat av keyboard-dismiss istället för
                  // knappen.
                  keyboardShouldPersistTaps="always"
                  // automaticallyAdjustKeyboardInsets borttaget — den auto-
                  // scrollade fokuserade fältet UNDER keyboardet (med inset)
                  // samtidigt som vi manuellt scrollar via Keyboard-listener,
                  // så de slogs och resultatet blev att Password klipptes bort.
                  // flexShrink: 1 låter ScrollView:n krympa när PlayerName:s
                  // custom CodeKeyboard tar plats nedanför; maxHeight 320 är
                  // tak när keyboardet inte är uppe.
                  style={{ flexShrink: 1, maxHeight: SCREEN_HEIGHT < 600 ? 200 : 320 }}
                  contentContainerStyle={{ gap: Spacing.md }}
                >
                  {/* Email — först ut. Måste Check:as (format + "finns redan?")
                      innan PlayerName låses upp. Aktiveringslänk skickas hit
                      efter Register. */}
                  <View style={modal.fieldGroup}>
                    <Text style={modal.fieldLabel}>Email</Text>
                    {/* Kontrolleras automatiskt (paus i skrivandet eller blur) —
                        ingen Check-knapp. Fältet förblir redigerbart under
                        kontrollen; en ny ändring ersätter den pågående. */}
                    <TextInput
                      style={[
                        modal.inputText,
                        regEmailStatus !== 'available' && modal.playerNameInputActive,
                        regEmailStatus === 'available' && modal.fieldDone,
                      ]}
                      placeholder="you@example.com"
                      placeholderTextColor={Colors.textDisabled}
                      value={regEmail}
                      onChangeText={handleRegEmailChange}
                      onBlur={() => {
                        if (regEmailStatus === 'idle') void handleRegCheckEmail();
                      }}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      maxLength={60}
                      returnKeyType="next"
                      onSubmitEditing={() => {
                        if (regEmailStatus === 'idle') void handleRegCheckEmail();
                      }}
                    />
                    {regEmailStatus === 'idle' && (
                      <Text style={modal.statusHint}>
                        We&apos;ll send an activation link here to verify your address.
                      </Text>
                    )}
                    {regEmailStatus === 'checking' && (
                      <Text style={modal.statusHint}>Checking email…</Text>
                    )}
                    {regEmailStatus === 'available' && (
                      <Text style={[modal.statusHint, modal.statusHintOk]}>
                        ✓ Email is available
                      </Text>
                    )}
                    {regEmailStatus === 'taken' && (
                      <Text style={[modal.statusHint, modal.statusHintError]}>
                        ✗ Email already registered — log in instead or use another.{'\n'}If this was your deleted account, contact info@quizvibe.se
                      </Text>
                    )}
                    {regEmailStatus === 'invalid' && (
                      <Text style={[modal.statusHint, modal.statusHintError]}>
                        ✗ Invalid email format
                      </Text>
                    )}
                  </View>

                  {/* PlayerName (låst tills email är giltig). onLayout
                      sparar fältets y-position i ScrollView:n så onFocus
                      kan scrolla det till toppen när custom keyboardet öppnas. */}
                  <View
                    style={[modal.fieldGroup, !regPlayerNameUnlocked && modal.fieldGroupLocked]}
                    pointerEvents={regPlayerNameUnlocked ? 'auto' : 'none'}
                    onLayout={(e) => {
                      regPlayerNameYRef.current = e.nativeEvent.layout.y;
                    }}
                  >
                    <Text style={modal.fieldLabel}>Player name</Text>
                    <PlayerNameInput
                      letters={getPlayerNameLetters(regPlayerName)}
                      digits={getPlayerNameDigits(regPlayerName)}
                      lettersRef={regPlayerNameLettersRef}
                      digitsRef={regPlayerNameDigitsRef}
                      focusedField={
                        regPlayerNameUnlocked && regPlayerNameFocused && regPlayerNameStatus !== 'available'
                          ? regPlayerNameKbMode
                          : null
                      }
                      done={regPlayerNameStatus === 'available'}
                      // Alltid redigerbart: kontrollen körs automatiskt medan
                      // man skriver. editable=false under 'checking' fick iOS
                      // att tappa fokus → CodeKeyboard stängdes mitt i namnet.
                      digitsEditable={getPlayerNameLetters(regPlayerName).length > 0}
                      digitsDimmed={getPlayerNameLetters(regPlayerName).length === 0}
                      onLettersFocus={() => {
                        setRegPlayerNameKbMode('letter');
                        setRegPlayerNameFocused(true);
                        requestAnimationFrame(() => {
                          regScrollRef.current?.scrollTo({
                            y: regPlayerNameYRef.current,
                            animated: true,
                          });
                        });
                      }}
                      onDigitsFocus={() => {
                        if (getPlayerNameLetters(regPlayerName).length === 0) {
                          regPlayerNameLettersRef.current?.focus();
                          return;
                        }
                        setRegPlayerNameKbMode('digit');
                        setRegPlayerNameFocused(true);
                        requestAnimationFrame(() => {
                          regScrollRef.current?.scrollTo({
                            y: regPlayerNameYRef.current,
                            animated: true,
                          });
                        });
                      }}
                      onBlur={() => setRegPlayerNameFocused(false)}
                    />
                    {/* Sekundära åtgärder under namnfältet — se guest-formen
                        ovan för rationale (mutually-exclusive enable). */}
                    <View style={[modal.playerNameActionRow, modal.playerNameActionRowSpaced]}>
                      <TouchableOpacity
                        onPress={handleRegRemoveName}
                        disabled={regPlayerName.length === 0 || regPlayerNameStatus === 'checking'}
                        style={[
                          modal.nameActionBtn,
                          (regPlayerName.length === 0 || regPlayerNameStatus === 'checking') &&
                            modal.nameActionBtnDisabled,
                        ]}
                      >
                        <Text style={modal.nameActionBtnText}>Clear</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={handleRegGenerateName}
                        disabled={regPlayerNameStatus === 'checking'}
                        style={[
                          modal.nameActionBtn,
                          regPlayerNameStatus === 'checking' &&
                            modal.nameActionBtnDisabled,
                        ]}
                      >
                        <Text style={modal.nameActionBtnText}>Auto-generate</Text>
                      </TouchableOpacity>
                    </View>
                    {/* Status-rad — i idle visas format-hint istället för char-räknare. */}
                    {regPlayerNameStatus === 'idle' && (
                      <Text style={modal.statusHint}>
                        Format: 1-{PLAYER_NAME_MAX_LETTERS} letters, 0-{PLAYER_NAME_MAX_DIGITS} digits
                      </Text>
                    )}
                    {regPlayerNameStatus === 'checking' && (
                      <Text style={modal.statusHint}>Checking availability…</Text>
                    )}
                    {regPlayerNameStatus === 'available' && (
                      <Text style={[modal.statusHint, modal.statusHintOk]}>
                        ✓ Player Name is available
                      </Text>
                    )}
                    {regPlayerNameStatus === 'taken' && (
                      <Text style={[modal.statusHint, modal.statusHintError]}>
                        ✗ Player Name already taken — try another.{'\n'}If this was your deleted account, contact info@quizvibe.se
                      </Text>
                    )}
                    {regPlayerNameStatus === 'invalid' && (
                      <Text style={[modal.statusHint, modal.statusHintError]}>
                        ✗ Player Name not allowed — must follow format and avoid blocked combinations
                      </Text>
                    )}
                  </View>

                  {/* Password (låst tills playerName är validerat).
                      Användaren måste trycka Confirm för att låsa upp Year.
                      onLayout sparar fältets y-position så onFocus kan
                      scrolla det till toppen när system-tangentbordet öppnas. */}
                  <View
                    style={[modal.fieldGroup, !regPasswordUnlocked && modal.fieldGroupLocked]}
                    pointerEvents={regPasswordUnlocked ? 'auto' : 'none'}
                    onLayout={(e) => {
                      regPasswordYRef.current = e.nativeEvent.layout.y;
                    }}
                  >
                    <Text style={modal.fieldLabel}>Password</Text>
                    <TextInput
                        ref={regPasswordInputRef}
                        style={[
                          modal.inputText,
                          regPasswordUnlocked && !regPasswordConfirmed && modal.playerNameInputActive,
                          regPasswordConfirmed && modal.fieldDone,
                        ]}
                        placeholder={`At least ${REG_PASSWORD_MIN_LENGTH} characters`}
                        placeholderTextColor={Colors.textDisabled}
                        value={regPassword}
                        onChangeText={handleRegPasswordChange}
                        secureTextEntry
                        maxLength={REG_PASSWORD_MAX_LENGTH}
                        returnKeyType="done"
                        onSubmitEditing={() => {
                          setRegPasswordBlurred(true);
                          Keyboard.dismiss();
                        }}
                        onFocus={() => {
                          // Markera fältet som fokuserat — den globala
                          // keyboardDidShow-effekten plockar upp detta och
                          // scrollar fältet till toppen när tangentbordet
                          // är fullt synligt.
                          regPasswordFocusedRef.current = true;
                        }}
                        onBlur={() => {
                          regPasswordFocusedRef.current = false;
                          setRegPasswordBlurred(true);
                        }}
                      />
                    {regPasswordValid ? (
                      <Text style={[modal.statusHint, modal.statusHintOk]}>
                        ✓ Password meets the requirements
                      </Text>
                    ) : regPasswordBlurred && regPassword.length > 0 ? (
                      <Text style={[modal.statusHint, modal.statusHintError]}>
                        ✗ Use at least {REG_PASSWORD_MIN_LENGTH} characters
                      </Text>
                    ) : (
                      <Text style={modal.statusHint}>
                        {REG_PASSWORD_MIN_LENGTH}–{REG_PASSWORD_MAX_LENGTH} characters
                      </Text>
                    )}
                  </View>

                  {/* Year of birth */}
                  <View
                    style={[modal.fieldGroup, !regYearUnlocked && modal.fieldGroupLocked]}
                    pointerEvents={regYearUnlocked ? 'auto' : 'none'}
                  >
                    <Text style={modal.fieldLabel}>Competition Year of Birth</Text>
                    <TouchableOpacity
                      style={[
                        modal.yearTrigger,
                        regYearUnlocked && !regParsedBirthYear && modal.yearTriggerActive,
                      ]}
                      activeOpacity={0.7}
                      onPress={() => {
                        Keyboard.dismiss();
                        setRegYearPickerOpen(true);
                      }}
                    >
                      <Text
                        style={[
                          modal.yearTriggerText,
                          !regParsedBirthYear && modal.yearTriggerPlaceholder,
                          regYearUnlocked && !regParsedBirthYear && modal.yearTriggerPlaceholderActive,
                        ]}
                      >
                        {regParsedBirthYear ? formatBirthYear(regParsedBirthYear) : 'Select year'}
                      </Text>
                      <Text style={modal.yearTriggerArrow}>›</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Assistance level + Region scope visas INTE i formuläret.
                      Assistance defaultar alltid till 'full' och Region till
                      'sweden' (App Store-registreringsland, tills vidare bara
                      Sverige) — se regAssistance/regRegion-state. */}
                </ScrollView>

                {regPlayerNameFocused && (
                  <CodeKeyboard
                    mode={regPlayerNameKbMode}
                    letterCharset="ABCDEFGHIJKLMNOPQRSTUVWXYZ"
                    onPress={handleRegPlayerNameKeyPress}
                    onBackspace={handleRegPlayerNameBackspace}
                    onModeToggle={toggleRegPlayerNameKbMode}
                    // Digit-mode kräver minst 1 letter — toggle-knappen dimmas
                    // i letter-mode tills letter-sektionen har innehåll.
                    modeToggleDisabled={regPlayerNameKbMode === 'letter' && regPlayerName.length === 0}
                    // Next → Password (öppnar systemtangentbordet; keyboardDidShow-
                    // lyssnaren scrollar fältet i vy). Guld först när namnet är godkänt.
                    nextEnabled={regPasswordUnlocked}
                    onNext={() => {
                      setRegPlayerNameFocused(false);
                      regPasswordInputRef.current?.focus();
                    }}
                  />
                )}

                <TouchableOpacity
                  style={[
                    modal.joinBtn,
                    isRegisterFormValid ? modal.joinBtnGold : modal.joinBtnDisabled,
                  ]}
                  onPress={() => authAction.run('register', handleRegisterSubmit)}
                  disabled={!isRegisterFormValid || authAction.busy}
                >
                  {/* Guld primär-CTA först när formuläret är giltigt. */}
                  {isRegisterFormValid && <MetallicGoldFill />}
                  <LoadingContent loading={authAction.isBusy('register')} color="#000000">
                    <Text
                      style={[
                        modal.joinBtnText,
                        isRegisterFormValid ? modal.joinBtnGoldText : modal.joinBtnTextDisabled,
                      ]}
                    >
                      Register
                    </Text>
                  </LoadingContent>
                </TouchableOpacity>
              </>
            )}

            <TouchableOpacity
              // Inloggad konto-meny: Cancel som riktig knapp (Peter 2026-11-04).
              style={[profileMenu.cancelBtn, isLoggedIn && profileMenuStep === 'menu' && profileMenu.menuCancelButton]}
              onPress={handleAuthFormCancel}
            >
              <Text
                style={[profileMenu.cancelText, isLoggedIn && profileMenuStep === 'menu' && profileMenu.menuCancelButtonText]}
              >
                Cancel
              </Text>
            </TouchableOpacity>
          </View>

          {/* Year picker overlay för register-formen */}
          {regYearPickerOpen && (
            <View style={modal.yearPickerOverlay}>
              <TouchableOpacity
                style={StyleSheet.absoluteFill}
                activeOpacity={1}
                onPress={() => setRegYearPickerOpen(false)}
              />
              <View style={modal.yearPickerSheet}>
                <View style={modal.yearPickerHandle} />
                <Text style={modal.title}>Select Year of Birth</Text>
                <ScrollView style={{ maxHeight: 360 }}>
                  {BIRTH_YEARS.map((year) => {
                    const selected = regParsedBirthYear === year;
                    return (
                      <TouchableOpacity
                        key={year}
                        style={[modal.yearItem, selected && modal.yearItemSelected]}
                        onPress={() => {
                          setRegBirthYearText(String(year));
                          setRegYearPickerOpen(false);
                        }}
                      >
                        <Text style={[modal.yearItemText, selected && modal.yearItemTextSelected]}>
                          {formatBirthYear(year)}
                        </Text>
                        {selected && <Text style={modal.yearItemCheck}>✓</Text>}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <TouchableOpacity onPress={() => setRegYearPickerOpen(false)} style={modal.cancelBtn}>
                  <Text style={modal.cancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

        </KeyboardAvoidingView>
        {/* Logout-bekräftelse inuti samma Modal (två samtidiga RN-Modals /
            Alert över Modal kan sväljas på iOS). */}
        {logoutConfirmVisible && (
          <QuizVibeDialogOverlay
            title="Log out?"
            message="Your profile will be removed from this device."
            secondaryLabel="Cancel"
            primaryLabel="Log out"
            primaryLoading={loggingOut}
            onPrimary={() => { void handleConfirmLogout(); }}
            onClose={() => { if (!loggingOut) setLogoutConfirmVisible(false); }}
          />
        )}
        <QuizVibeAlertHost active={profileMenuVisible} />
      </Modal>

      {/* ── QuizVibe user vs Guest ─────────────────────────────
          Öppnas av info-ikonen intill BÅDA sektionsrubrikerna
          ("QuizVibe user" + "Guest login / Non-registered").
          Bottom-sheet i samma vokabulär som profileMenu/JoinModal.
          ScrollView inuti eftersom raderna + Premium-listan kan bli
          högre än 90 % viewport på korta skärmar. */}
      <Modal
        visible={compareInfoVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setCompareInfoVisible(false)}
      >
        {/* Backdrop som ABSOLUT SYSKON (inte en Pressable som wrappar
            sheet:en) — en Pressable runt sheet:en fångar ScrollView:ns
            pan-gest så listan inte går att scrolla. Med backdrop bakom +
            plain View-sheet scrollar ScrollView:n fritt, och tap utanför
            sheet:en (dimmade ytan) stänger fortfarande. Samma mönster som
            JoinModal (overlay → View sheet). */}
        <View style={modal.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setCompareInfoVisible(false)}
          />
          {/* DEFINITE höjd (height, inte maxHeight) så ScrollView:n får en
              bunden förälder att fylla. Med bara maxHeight på sheet:en +
              flexShrink på ScrollView:n kollapsar listan mot 0 (sheet-höjd
              beror på barnen, barnens höjd beror på sheet:en = cirkulärt).
              85 % av skärmen ger en tydlig lista + plats åt titel/Close. */}
          <View style={[modal.sheet, { height: '85%' }]}>
            <Text style={modal.title}>QuizVibe user vs Guest</Text>
            <Text style={modal.subtitle}>Registration is free.</Text>
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ paddingBottom: Spacing.md }}
              showsVerticalScrollIndicator
            >
              <View style={styles.compareHeaderRow}>
                <View style={styles.compareLabelCell} />
                <Text style={[styles.compareColHead, styles.compareColHeadUser]}>USER</Text>
                <Text style={styles.compareColHead}>GUEST</Text>
              </View>
              {userVsGuestGroups().map((group) => (
                <View key={group.title}>
                  <Text style={styles.compareGroupHead}>{group.title}</Text>
                  {group.rows.map((row) => (
                    <View key={row.label} style={styles.compareRow}>
                      <Text style={[styles.compareLabelCell, styles.compareLabel]}>{row.label}</Text>
                      <CompareCell value={row.user} positive />
                      <CompareCell value={row.guest} />
                    </View>
                  ))}
                </View>
              ))}
              {/* Premium listas SEPARAT — tabellen ovan gäller det gratis
                  kontot, så inga betalda tak blandas in där.
                  Kortet speglar StoreScreen:s featureList 1:1 (grön ✓ +
                  Premium-rad + "Basic: …"-underrad i en bordered card). */}
              <Text style={styles.compareSectionHead}>With QuizVibe Premium</Text>
              <View style={styles.premiumFeatureList}>
                {premiumFeatures().map((feature) => (
                  <View key={feature.premium} style={styles.premiumFeatureRow}>
                    <Text style={styles.premiumFeatureCheck}>✓</Text>
                    <View style={styles.premiumFeatureTextWrap}>
                      <Text style={styles.premiumFeaturePremium}>{feature.premium}</Text>
                      <Text style={styles.premiumFeatureBasic}>Basic: {feature.basic}</Text>
                    </View>
                  </View>
                ))}
              </View>
              <Text style={styles.compareFootnote}>
                Joining other players&apos; games is always free — host credits are only
                used when you host.
              </Text>
            </ScrollView>
            <TouchableOpacity onPress={() => setCompareInfoVisible(false)} style={modal.cancelBtn}>
              <Text style={modal.cancelText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
        <QuizVibeAlertHost active={compareInfoVisible} />
      </Modal>
      <LeaveScreenCover />
    </SafeAreaView>
  );
}

/**
 * En cell i user/guest-jämförelsen. Boolean → ✓ (grön i user-kolumnen,
 * annars neutral) / ✗ (grå). Sträng → värdet som text (t.ex. "Up to 12*").
 */
function CompareCell({ value, positive }: { value: boolean | string; positive?: boolean }) {
  if (typeof value === 'string') {
    return <Text style={[styles.compareValueCell, styles.compareValueText]}>{value}</Text>;
  }
  return (
    <Text
      style={[
        styles.compareValueCell,
        styles.compareMark,
        value
          ? positive
            ? styles.compareMarkYesUser
            : styles.compareMarkYes
          : styles.compareMarkNo,
      ]}
    >
      {value ? '✓' : '✗'}
    </Text>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  containerScroll: { flex: 1 },
  container: {
    flexGrow: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: SCREEN_HEIGHT < 600 ? Spacing.md : Spacing.xxl,
    paddingBottom: Spacing.lg + 52, // + BOTTOM_BANNER_HEIGHT
    justifyContent: 'space-between',
  },

  brandSection: { alignItems: 'center', gap: SCREEN_HEIGHT < 600 ? 2 : Spacing.sm },
  // Ordmärket är en PNG (metallguld) sedan 2026-10-15 — bara spacingen
  // från den tidigare Text-stylen behålls.
  // Neutral knappyta (inte brand, inte aktiv) på navy.
  neutralBtn: {
    backgroundColor: BrandUi.surface,
    borderColor: BrandUi.border,
  },
  // Home v2: guld kant = tillstånd (t.ex. ny inbjudan), aldrig dekoration.
  goldStateBorder: { borderColor: Colors.warning },
  mutedSectionHeader: { color: BrandUi.textMuted },
  joinSub: { fontSize: 12, color: BrandUi.textMuted, marginTop: 1 },
  // Gäst-Home samtyckesrad: diskret sekundärtext (vit 60 % på navy ≈ 7:1
  // kontrast), länkarna något ljusare + understrukna.
  legalText: {
    fontSize: 12,
    lineHeight: 17,
    color: BrandUi.textMuted,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },
  legalLink: {
    color: 'rgba(255,255,255,0.85)',
    textDecorationLine: 'underline',
  },
  mutedInfoIconBtn: { borderColor: BrandUi.textMuted },
  mutedInfoIconText: { color: BrandUi.textMuted },
  appNameWrap: {
    marginTop: SCREEN_HEIGHT < 600 ? 2 : Spacing.sm,
  },
  tagline: {
    fontSize: 15,
    color: Colors.textSecondary,
    letterSpacing: 0.2,
  },
  // Den låsta taglinen tar full brandSection-bredd och centreras.
  taglineWrap: {
    alignSelf: 'stretch',
  },
  taglineCentered: {
    textAlign: 'center',
  },

  actionsSection: { gap: Spacing.md },
  gameBtn: {
    height: 56,
    borderRadius: Radius.md,
    backgroundColor: Colors.cardElevated,
    borderWidth: 1,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gameBtnText: {
    fontSize: 17,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  gameBtnDisabled: {
    backgroundColor: Colors.card,
    borderColor: Colors.border,
    opacity: 0.6,
  },
  gameBtnTextDisabled: {
    color: Colors.textSecondary,
  },
  // Register or Login-knappen — helgrön (bg + kant) så den särskiljs från
  // guest-knapparna nedanför och matchar "QuizVibe user"-rubrikens ruta.
  gameBtnRegister: {
    backgroundColor: Colors.success,
    borderColor: Colors.success,
  },
  // Inloggade user-knapparna (Start New Game + Join with Room Code — user)
  // — helgold (Colors.warning, bg + kant) med svart text per appens
  // gold-badge-konvention (PREMIUM-badges, GetReady-kategori-badge).
  gameBtnUser: {
    backgroundColor: Colors.warning,
    borderColor: Colors.warning,
  },
  gameBtnUserText: {
    color: '#000000',
  },
  // "← Back" på utfälld Start New Game (Peter 2026-11-04): nästlad Text så
  // pil + text centreras som EN rad och ärver knappens färg/typsnitt; pilen
  // bara något mindre.
  homeBackArrow: {
    fontSize: 15,
  },
  // Start New Game: metallisk gradient (MetallicGoldFill) klipps till
  // knappens rundade hörn; mörkare guldkant som på Lobby/Get Ready.
  gameBtnMetallic: {
    overflow: 'hidden',
    borderColor: METALLIC_GOLD_EDGE,
  },
  // "Join with Room Code — user" (Peter 2026-09-02): mörk bakgrund + tunn
  // guld-linje + guld text — särskiljs från den gold-FYLLDA "Start New
  // Game"-knappen ovanför och lämnar plats för det blinkande "New
  // update"-märket till höger (samma dark/outlined-språk som Marathon/H2H).
  // Titeln centreras via joinCodeTitleWrap (absolut overlay); den enda
  // flow-barnnoden är märket → justifyContent flex-end lägger det till höger.
  gameBtnJoinCode: {
    backgroundColor: Colors.cardElevated,
    borderColor: Colors.warning,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 6,
    paddingRight: Spacing.md,
  },
  gameBtnJoinCodeText: {
    color: Colors.warning,
  },
  // Absolut-fyllande wrapper som centrerar titeln i hela knappen.
  // ⚠ Explicit position:absolute + top/left/right/bottom, INTE
  // `...StyleSheet.absoluteFillObject`-spread. På nya arkitekturen (dev-build)
  // applicerades spreaden inte som absolut → wrappern hamnade i normalt flöde
  // som ett flex-barn i knappens `justifyContent: flex-end`-rad, så titeln
  // packades åt HÖGER. Explicit absolut form fyller knappen och centrerar
  // titeln via alignItems/justifyContent center.
  joinCodeTitleWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  // Blinkande guld "New update" — tvåradig + centrerad så den ryms inom
  // knapphöjden (56) och läser som ETT märke (samma som MyMatchesSection).
  // Rå fontSize (13 = FontSize.sm) — filen importerar inte FontSize.
  joinCodeUpdateLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.warning,
    lineHeight: 15,
    textAlign: 'center',
  },
  // Guld-pil längst till höger (som H2H:s chevron). Fast guld i vila; delar
  // "New update"-blinket när en ny invite mottagits.
  joinCodeChevron: {
    fontSize: 24,
    color: Colors.warning,
  },
  // Guest-knapparna (Join with Room Code — guest + Start Game as Guest) — helgrå
  // (bg + kant) i samma grå ton som Guest-rubrikens ruta (#6B7280).
  gameBtnGuest: {
    backgroundColor: '#6B7280',
    borderColor: '#6B7280',
  },
  createGameHint: {
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: -Spacing.sm,
    fontStyle: 'italic',
  },
  // Sektionsrubrik + info-ikon centrerade som en enhet. Delas av
  // "QuizVibe user"- och Guest-rubriken. Rubrikens egen marginTop måste
  // nollas på call-siten och flyttas hit, annars förskjuts bara texten
  // inuti raden i stället för hela blocket.
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  // Info-knapp ("i" i cirkel) — samma vokabulär som Lobby-skärmens
  // infoIconBtn så alla info-affordances i appen ser lika ut.
  infoIconBtn: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.textSecondary,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoIconText: {
    fontFamily: 'Georgia',
    fontSize: 13,
    fontWeight: '700',
    fontStyle: 'italic',
    color: Colors.textSecondary,
    lineHeight: 15,
  },
  // ── user vs guest-jämförelsen (info-modalen) ─────────────────────
  compareHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  // Label tar resterande bredd; värde-kolumnerna är fixa så ✓/✗ linjerar
  // under sina rubriker oavsett hur långa etiketterna blir.
  compareLabelCell: { flex: 1, paddingRight: Spacing.sm },
  compareLabel: { fontSize: 13, color: Colors.textPrimary, lineHeight: 17 },
  compareValueCell: { width: 72, textAlign: 'center' },
  compareColHead: {
    width: 72,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: Colors.textSecondary,
  },
  compareColHeadUser: { color: Colors.success },
  compareMark: { fontSize: 16, fontWeight: '700' },
  compareMarkYesUser: { color: Colors.success },
  compareMarkYes: { color: Colors.textSecondary },
  compareMarkNo: { color: Colors.textDisabled },
  compareValueText: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  // Rubrik + punktlista för Premium-blocket under jämförelsetabellen.
  // Gold matchar PREMIUM-badgarnas färgspråk i resten av appen.
  // Grupprubrik i user-vs-guest-tabellen ("As Host" / "Other"). Vit, inte
  // guld — guld är reserverat för Premium-rubriken nedanför.
  compareGroupHead: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: Colors.textPrimary,
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
  },
  compareSectionHead: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: Colors.warning,
    marginTop: Spacing.lg,
    marginBottom: Spacing.xs,
  },
  // Premium-listan i info-modalen — ORDAGRANN spegel av StoreScreen:s
  // featureList/featureRow/featureCheck/featureTextWrap/featurePremium/
  // featureBasic. Theme-tokens är utskrivna som råa värden eftersom den
  // här filen inte importerar FontSize/FontWeight (FontSize.md=15,
  // sm=13, xs=11; FontWeight.bold='700', medium='500').
  premiumFeatureList: {
    backgroundColor: Colors.card,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  premiumFeatureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  premiumFeatureCheck: {
    fontSize: 15,
    color: Colors.success,
    fontWeight: '700',
    width: 16,
    marginTop: 1,
  },
  premiumFeatureTextWrap: {
    flex: 1,
    gap: 2,
  },
  premiumFeaturePremium: {
    fontSize: 13,
    color: Colors.textPrimary,
    fontWeight: '500',
    lineHeight: 20,
  },
  premiumFeatureBasic: {
    fontSize: 11,
    color: Colors.textSecondary,
    lineHeight: 16,
  },
  compareFootnote: {
    fontSize: 11,
    color: Colors.textSecondary,
    lineHeight: 15,
    marginTop: Spacing.md,
  },
  // "QuizVibe user"-rubriken ovanför Register or Login — grön text utan
  // ruta (matchar knappens gröna färgtema).
  userSectionHeader: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.success,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  // Guest-rubriken — grå text utan ruta, i samma grå ton som
  // guest-knapparna (#6B7280). Separerar guest-pathen från
  // registered-action-knapparna ovan.
  guestSectionHeader: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginTop: Spacing.xl,
  },
  // Fold-header för inloggade users' guest-sektion — speglar Profile-
  // skärmens kollapsbara sektioner (+/− toggle-box) men vänsterjusterad
  // istället för centrerad, så toggle-boxen hamnar längst till vänster
  // på skärmen (Peter 2026-08-27).
  guestFoldHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  guestFoldToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  guestFoldToggleBox: {
    width: 26,
    height: 26,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: '#6B7280',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guestFoldToggleText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#6B7280',
    lineHeight: 20,
  },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: Spacing.sm, paddingTop: Spacing.sm },
  footerText: { fontSize: 12, color: Colors.textSecondary },
  legalTextFooter: { marginTop: Spacing.md + 14 },
  footerDot: { fontSize: 12, color: Colors.textSecondary },
  // Tappbar variant av footerText. Lite mer framträdande färg
  // (textPrimary) + underline så det syns att raden är en länk även för
  // logged-out users som är skärmens primära FAQ-målgrupp.
  footerLink: { color: Colors.textPrimary, textDecorationLine: 'underline' },
});

const modal = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  // maxHeight: '90%' bounder sheet:en till viewport så toppen aldrig spiller
  // över skärmen när PlayerName:s custom CodeKeyboard tar plats nedanför
  // ScrollView:n. ScrollView:n inuti har flexShrink: 1 så den krymper
  // när chrome+keyboard sammanlagt skulle överskrida sheet:s maxhöjd.
  sheet: {
    backgroundColor: Colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    // Tightare padding/gap på korta skärmar (< 700 px = iPhone SE/8 m.fl.) så
    // fält + custom CodeKeyboard ryms inom maxHeight (90 %).
    padding: SCREEN_HEIGHT < 700 ? Spacing.md : Spacing.xl,
    gap: SCREEN_HEIGHT < 700 ? Spacing.sm : Spacing.md,
    borderWidth: 1, borderColor: Colors.border,
    maxHeight: '90%',
  },
  title: { fontSize: 20, fontWeight: '700', color: Colors.textPrimary, textAlign: 'center' },
  // lineHeight krävs sedan subtiteln kan bära Remote 1vs1-gaternas
  // förklaringstext (~3 rader) i stället för default-enraddaren.
  subtitle: { fontSize: 14, color: Colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  input: {
    height: 52, borderRadius: Radius.md, backgroundColor: Colors.background,
    borderWidth: 1, borderColor: Colors.borderStrong, paddingHorizontal: Spacing.lg,
    fontSize: 22, fontWeight: '700', color: Colors.textPrimary, textAlign: 'center', letterSpacing: 4,
  },
  inputText: {
    height: 46, borderRadius: Radius.md, backgroundColor: '#141C2B',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', paddingHorizontal: Spacing.lg,
    fontSize: 16, fontWeight: '500', color: Colors.textPrimary,
  },
  joinBtn: { height: 52, borderRadius: Radius.md, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  joinBtnDisabled: { backgroundColor: 'rgba(255,255,255,0.06)' },
  joinBtnText: { fontSize: 16, fontWeight: '600', color: '#fff' },
  // Gästformulärets primär-CTA när formuläret är giltigt: metallisk guld
  // (MetallicGoldFill) + svart text, som Home:s Start New Game.
  joinBtnGold: { overflow: 'hidden', borderWidth: 1, borderColor: METALLIC_GOLD_EDGE },
  joinBtnGoldText: { color: '#000000', fontWeight: '700' },
  joinBtnTextDisabled: { color: 'rgba(255,255,255,0.35)' },
  // Guest Host-namnet (Focused Input View): tappbart fält + Check/✓.
  focusedNameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  focusedNameTap: { flex: 1, minWidth: 0 },
  // Gästformulärets etiketter (Home v2): title case, ingen versal-overline.
  formLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    paddingHorizontal: Spacing.xs,
  },
  // Gästformulärets sammanhållna fält (namn + rumskod): EN rundad ruta.
  guestBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    borderRadius: Radius.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    paddingHorizontal: Spacing.md,
  },
  // Blå = aktivt/fokuserat fält.
  guestBoxActive: {
    borderColor: Colors.primary,
  },
  // Namnet: bokstäver högerställda + "-" + siffror vänsterställda, så de
  // två inputarna möts och läses som en text ("Guest-1234567").
  guestNameText: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textPrimary,
    paddingVertical: 0,
  },
  guestNameLetters: { flex: 1, minWidth: 0, textAlign: 'right' },
  guestNameDigits: { flex: 1, minWidth: 0, textAlign: 'left' },
  // Log in: fast "–" mellan namn och siffror (användaren skriver det aldrig).
  loginNameSeparator: { color: Colors.textSecondary, paddingHorizontal: Spacing.xs },
  guestBoxCheck: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.warning,
    marginLeft: Spacing.sm,
  },
  guestBoxCheckBtn: {
    height: 36,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.sm,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: Spacing.sm,
  },
  guestBoxCheckBtnText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  // Gästformulärets rumskod: sex synliga rutor (bas = codeCell).
  codeCellGuest: {
    height: 52,
    fontSize: 22,
  },
  // Ifylld ruta + rutan som ska fyllas i: guldram (guld = aktiv).
  codeCellGuestFilled: {
    borderColor: Colors.warning,
  },
  codeCellGuestActive: {
    borderColor: Colors.warning,
    borderWidth: 1.5,
  },
  codeLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  codeLabelCheck: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.warning,
  },
  // Ifyllt + giltigt fält: tunn guld kant, ingen glöd. Aldrig vid fel.
  fieldDone: {
    borderWidth: 1,
    borderColor: Colors.warning,
  },
  doneCheck: { fontSize: 16, fontWeight: '700', color: Colors.warning },
  cancelBtn: { alignItems: 'center', paddingVertical: Spacing.xs },
  cancelText: { fontSize: 14, color: Colors.textSecondary },

  backBtn: { alignSelf: 'flex-start', paddingVertical: 4, paddingRight: Spacing.md },
  backText: { fontSize: 14, color: Colors.textSecondary, fontWeight: '500' },

  // Multiplayer v2 device step (taller sheet, two large cards).
  deviceStep: { gap: Spacing.xl, paddingTop: Spacing.sm, paddingBottom: Spacing.md },
  deviceHeader: { gap: Spacing.sm },
  deviceTitle: { fontSize: 24, fontWeight: '700', color: Colors.textPrimary, textAlign: 'center' },
  deviceCards: { gap: Spacing.md },
  deviceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
    minHeight: 104,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.lg,
    backgroundColor: BrandUi.surface,
    borderWidth: 1,
    borderColor: BrandUi.border,
    borderRadius: Radius.lg,
  },
  deviceCardPressed: { borderColor: Colors.warning, backgroundColor: BrandUi.selectedFill },
  deviceIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BrandUi.selectedFill,
    borderWidth: 1,
    borderColor: 'rgba(245,166,35,0.35)',
  },
  deviceIconWrapPressed: { borderColor: Colors.warning },
  deviceCardLabel: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  deviceCardSubtitle: { fontSize: 14, color: Colors.textSecondary, marginTop: 4, lineHeight: 19 },

  // Choice list (chooser step)
  choiceList: { gap: Spacing.sm, marginTop: Spacing.xs },
  choiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  choiceIcon: { width: 28, alignItems: 'center', justifyContent: 'center' },
  choiceLabel: { fontSize: 15, fontWeight: '600', color: Colors.textPrimary },
  choiceSubtitle: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  choiceArrow: { fontSize: 22, color: Colors.textSecondary },
  // Blinkande guld "New update" i "Join Waiting Invites"-raden — tvåradig +
  // centrerad, samma märke som Home-knappen. Rå fontSize (13 = FontSize.sm).
  choiceUpdateLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.warning,
    lineHeight: 15,
    textAlign: 'center',
    marginRight: Spacing.sm,
  },
  choiceRowDisabled: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderColor: 'rgba(255,255,255,0.06)',
  },
  choiceTextDisabled: { color: Colors.textDisabled },

  // Empty state (invites)
  emptyState: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xl,
  },
  emptyIcon: { fontSize: 36 },
  emptyText: { fontSize: 16, fontWeight: '600', color: Colors.textPrimary },
  emptySubtext: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
    lineHeight: 18,
  },

  // Guest-form fält
  fieldGroup: { gap: 6 },
  fieldGroupLocked: { opacity: 0.4 },
  // Side-by-side fältlayout (assistance + region i samma row)
  fieldRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  fieldGroupHalf: {
    flex: 1,
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    paddingHorizontal: Spacing.xs,
  },
  // Guest-host-formens read-only settings-rader (Response time 60s +
  // Assistance Full). Bordered rad som speglar yearTrigger-vokabulären
  // men utan tap-affordance — värdet är fast.
  guestFixedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    backgroundColor: Colors.card,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  guestFixedLabel: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  guestFixedValue: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },

  // PlayerName-rad: input + Check-knapp inline
  playerNameRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  playerNameInput: {
    flex: 1,
  },
  // Split-field PlayerName: letter-fält (vänster) + fixed dash + digit-fält
  // (höger). Empiriskt tunad ratio 7:6 — letters behöver mer plats än
  // digits eftersom "GuestAbcde" (10 chars) renderas bredare än "1234567"
  // (7 narrower digits). paddingHorizontal sänkt till Spacing.sm = 8 (vs
  // inputText:s default Spacing.lg = 16) — sparar 16px content-yta per
  // fält så hela namnet + alla 7 siffror ryms.
  playerNameLettersInput: {
    flex: 7,
    minWidth: 0,
    paddingHorizontal: Spacing.sm,
    textAlign: 'center',
  },
  playerNameDigitsInput: {
    flex: 6,
    minWidth: 0,
    paddingHorizontal: Spacing.sm,
    textAlign: 'center',
  },
  playerNameSeparator: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textSecondary,
    paddingHorizontal: 2,
  },
  playerNameInputDisabled: {
    opacity: 0.45,
  },
  // Aktivt fält: dämpad guldkant (ingen blå).
  playerNameInputActive: {
    borderColor: 'rgba(245,166,35,0.65)',
  },
  // Check bredvid det delade PlayerNameInput — samma höjd som fälten.
  checkBtnPlayerName: { height: 46 },
  // Check / Confirm (Profile v2-språk): gunmetal + tunn dämpad guldkant.
  // Godkänt = guldkant + guld ✓ (guld = klart och giltigt).
  checkBtn: {
    minWidth: 72,
    height: 46,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: '#141C2B',
    borderWidth: 1,
    borderColor: 'rgba(245,166,35,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBtnDisabled: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderColor: 'rgba(255,255,255,0.08)',
  },
  checkBtnDone: {
    backgroundColor: '#141C2B',
    borderWidth: 1,
    borderColor: Colors.warning,
  },
  checkBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  checkBtnTextDone: {
    color: Colors.warning,
    fontSize: 18,
    fontWeight: '700',
  },

  // Sekundära åtgärds-rad under namnfältet (Remove + Auto-generate).
  // Vänster-justerad — knapparna ligger under input:s vänsterkant.
  playerNameActionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
    alignSelf: 'flex-start',
  },
  // Register: lite mer luft mellan namnraden och Clear / Auto-generate.
  playerNameActionRowSpaced: { marginTop: Spacing.xs + 5 },
  nameActionBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#141C2B',
  },
  // Opacity på hela knappen dimmer både text, border och bg så aktiv vs
  // inaktiv kontrast blir tydlig (white text @ 100% vs ~40%).
  nameActionBtnDisabled: {
    opacity: 0.4,
  },
  nameActionBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },

  // Status-rad under playerName
  statusHint: {
    fontSize: 12,
    color: Colors.textSecondary,
    paddingHorizontal: Spacing.xs,
    marginTop: 2,
  },
  statusHintOk: {
    color: Colors.success,
    fontWeight: '600',
  },
  statusHintError: {
    color: Colors.error,
    fontWeight: '600',
  },
  skillRow: { flexDirection: 'row', gap: Spacing.sm },
  skillBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
  },
  skillBtnActive: {
    backgroundColor: Colors.primaryMuted,
    borderColor: Colors.primaryBorder,
  },
  skillBtnText: {
    fontSize: 14,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  skillBtnTextActive: {
    color: Colors.textPrimary,
    fontWeight: '700',
  },

  // Year of birth — drop-down trigger
  yearTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 46,
    borderRadius: Radius.md,
    backgroundColor: '#141C2B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: Spacing.lg,
  },
  yearTriggerActive: {
    borderColor: 'rgba(245,166,35,0.65)',
  },
  yearTriggerText: { fontSize: 16, fontWeight: '500', color: Colors.textPrimary },
  yearTriggerPlaceholder: { color: Colors.textDisabled, fontWeight: '400' },
  yearTriggerPlaceholderActive: { color: '#FFFFFF', fontWeight: '600' },
  yearTriggerArrow: { fontSize: 18, color: Colors.textSecondary },

  // Year picker overlay (inuti samma Modal)
  yearPickerOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  yearPickerSheet: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: Spacing.xl,
    paddingBottom: Spacing.xxl,
    gap: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  yearPickerHandle: {
    width: 36, height: 4, borderRadius: 2,
    backgroundColor: Colors.borderStrong,
    alignSelf: 'center',
    marginBottom: Spacing.sm,
  },
  yearItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
  },
  yearItemSelected: { backgroundColor: Colors.primaryMuted },
  yearItemText: { fontSize: 17, color: Colors.textPrimary, fontVariant: ['tabular-nums'] },
  yearItemTextSelected: { color: Colors.primary, fontWeight: '700' },
  yearItemCheck: { fontSize: 16, color: Colors.primary, fontWeight: '700' },

  // Room code cells (6 separata rutor med auto-focus): 3 bokstäver +
  // 2 siffror + 1 trailing bokstav. flex:1 fördelar bredd jämnt över
  // tillgänglig yta så cellerna krymper graciöst på smalare devices.
  pasteCodeRow: { marginTop: Spacing.sm, alignItems: 'center' },
  codeCellRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  codeCell: {
    flex: 1,
    height: 56,
    borderRadius: Radius.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    fontSize: 24,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  // Ifylld ruta + nästa tomma ruta: guldram (guld = aktiv), samma som
  // gästformulärets codeCellGuestFilled/-Active.
  codeCellFilled: {
    // Dämpad guld — den aktiva (nästa tomma) rutan bär full guld.
    borderColor: 'rgba(245,166,35,0.55)',
  },
  // Highlight på nästa tomma cell — visar var användaren förväntas skriva
  codeCellActive: {
    borderColor: Colors.warning,
    borderWidth: 1.5,
  },
  codeDash: {
    fontSize: 24,
    fontWeight: '700',
    color: Colors.textSecondary,
    alignSelf: 'center',
  },

  // Invite-rader (waiting invites-listan)
  inviteRow: {
    // Kolumn: emoji+info överst, Deny/Accept på egen rad längst ned så
    // PlayerName-raderna får hela bredden (Peter 2026-09-02).
    flexDirection: 'column',
    gap: Spacing.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  // Övre raden i invite-kortet: avatar-emoji + info-kolumn. paddingRight
  // reserverar plats åt spelläge-badgen i övre högra hörnet så namn-/kod-
  // raderna aldrig löper in under den.
  inviteMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingRight: 88,
  },
  // Spelläge-badge (Single Player / Multiplayer / H2H) i kortets övre högra
  // hörn. Info-pill-vokabulär: primaryMuted bg + primary-kant + primary text.
  inviteGameModeBadge: {
    position: 'absolute',
    top: Spacing.md,
    right: Spacing.lg,
    zIndex: 1,
    backgroundColor: Colors.primaryMuted,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  inviteGameModeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
    letterSpacing: 0.3,
  },
  // Tidsstämpel ovanför PlayerName — när inbjudan skickades.
  inviteTimestamp: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
    marginBottom: 2,
  },
  // PlayerName — sekundär rad ovanför den prominenta Room Code-raden.
  inviteFrom: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  // Room Code — headline-elementet i kortet (Peter 2026-09-02): stort + vitt.
  inviteCode: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
    letterSpacing: 1,
    marginTop: 2,
  },
  // Marathon-tabellens namn under Room Code för en marathon-invite.
  inviteMarathonName: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
    marginTop: 2,
  },
  // Deny/Accept-knapparna (Peter 2026-08-27, ersatte hela-radens implicita
  // accept + "Join ›"-texten). Röd bakgrund (Deny) + grön bakgrund (Accept)
  // per Peter 2026-09-02 — tidigare transparent/blå.
  inviteActions: {
    flexDirection: 'row',
    // Deny längst till vänster, Accept längst till höger (Peter 2026-09-02).
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  inviteDenyBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.error,
  },
  inviteDenyText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#fff',
  },
  inviteAcceptBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.success,
  },
  inviteAcceptText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#fff',
  },
});

const profileMenu = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)' },
  // maxHeight: '90%' bounder sheet:en så toppen inte spiller ut när
  // PlayerName:s custom CodeKeyboard tar plats — samma fix som
  // modal.sheet (JoinModal). ScrollView:n inuti har flexShrink: 1.
  sheet: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    // Tightare padding/gap på korta skärmar (< 700 px) så Register-formens
    // fält + custom CodeKeyboard ryms inom maxHeight (90 %).
    padding: SCREEN_HEIGHT < 700 ? Spacing.md : Spacing.xl,
    paddingBottom: SCREEN_HEIGHT < 700 ? Spacing.lg : Spacing.xxl,
    gap: SCREEN_HEIGHT < 700 ? Spacing.sm : Spacing.md,
    borderWidth: 1,
    borderColor: BrandUi.border,
    maxHeight: '90%',
  },
  sheetAccount: {
    paddingBottom: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    // Informativ identitets-header — ingen ram/yta, så den inte läses som
    // en knapp.
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.xs,
  },
  headerEmoji: {
    fontSize: 28,
    width: 40,
    textAlign: 'center',
  },
  headerBrandWrap: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerName: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  headerStatus: {
    fontSize: 13,
    color: BrandUi.textMuted,
    marginTop: 2,
  },
  menuDivider: {
    height: 1,
    backgroundColor: BrandUi.border,
  },
  // Neutral menyrad: ikon · text · chevron. Ingen blå kant i vila.
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    // 48 (var 56) + svagare yta: läses som menyrad, inte som knapp.
    height: 48,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.md,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  menuRowText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  logoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    // Samma rad-höjd + avstånd till Cancel-knappen som Profile:s konto-meny
    // (logoutBtn 40 + sheet-gap md + knappens marginTop sm, Peter 2026-11-04).
    // På korta skärmar är sheet-gap sm → fyll upp till md här.
    height: 40,
    paddingHorizontal: Spacing.lg,
    marginBottom: SCREEN_HEIGHT < 700 ? Spacing.md - Spacing.sm : 0,
  },
  // UI 2026-10-20: neutral sekundär rad (ingen röd) — samma som Profile:s
  // konto-sheet; röd är reserverad för Delete Account.
  logoutRowText: {
    fontSize: 16,
    fontWeight: '600',
    // Röd (Peter 2026-11-04).
    color: Colors.error,
  },
  logoutBtn: {
    height: 52,
    borderRadius: Radius.md,
    backgroundColor: 'rgba(255,107,107,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,107,107,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.error,
  },
  cancelBtn: {
    alignItems: 'center',
    paddingVertical: Spacing.sm,
  },
  cancelText: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  // Inloggad konto-menys Cancel som riktig knapp (Peter 2026-11-04) —
  // neutral yta, samma som Profile:s konto-meny.
  menuCancelButton: {
    height: 48,
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    backgroundColor: BrandUi.surface,
    borderColor: BrandUi.border,
    marginTop: Spacing.sm,
  },
  menuCancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },

  // Login / Register sub-menu
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  // Login-mode-toggle ([Player Name] / [Email]). Visuellt mönster:
  // Lobby:s Game Mode-toggle 1:1 — borderStrong + bg-transparent default,
  // primary-border + primaryMuted-bg när aktiv.
  loginModeRow: {
    flexDirection: 'row',
    gap: 4,
  },
  loginModeBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginModeBtnActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryMuted,
  },
  loginModeText: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  loginModeTextActive: {
    color: Colors.textPrimary,
    fontWeight: '700',
  },
  primaryBtn: {
    height: 52,
    borderRadius: Radius.md,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnDisabled: {
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  // Matchar startskärmens gameBtn-style så Register / Log in i menyn
  // ser ut som Join Game / Create Game-knapparna.
  secondaryBtn: {
    height: 56,
    borderRadius: Radius.md,
    backgroundColor: Colors.cardElevated,
    borderWidth: 1,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 17,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  // Row-layout för secondaryBtn:s med leading-ikon (Profile settings, Store).
  // Knappens egen alignItems/justifyContent: 'center' centrerar denna inner-
  // wrapper i sin tur, så ikon + text hamnar centrerat som grupp.
  secondaryBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  // Override för Register (arkets primära val): tunn guld kant.
  secondaryBtnFree: {
    borderColor: Colors.warning,
  },
  input: {
    height: 52,
    borderRadius: Radius.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    paddingHorizontal: Spacing.lg,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  inputActive: {
    borderColor: Colors.primary,
  },
  // "Forgot password"-länk under password-fältet
  forgotLinkWrap: {
    alignSelf: 'flex-end',
    paddingVertical: 2,
  },
  forgotLinkText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  // Lösenord + ögon-knapp i EN ruta (samma mått som input).
  passwordBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    borderRadius: Radius.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  passwordInput: {
    flex: 1,
    height: '100%',
    fontSize: 16,
    color: Colors.textPrimary,
  },
  // Inline-fel ovanför Log in-CTA:n — lugnt, ingen Alert.
  loginErrorText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.error,
    textAlign: 'center',
  },
  backBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingRight: Spacing.md,
  },
  backText: {
    fontSize: 14,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
});
