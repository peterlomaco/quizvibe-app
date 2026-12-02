// YouTube-provider — riktig WebView-baserad uppspelning via
// react-native-youtube-iframe. Kräver development build (native module via
// react-native-webview).
//
// iOS-autoplay: iOS WebView blockar play()-postMessage från cross-origin
// YouTube-iframe utanför user-gesture-context. Vi gör två försök:
//
//   1. Optimistisk autoplay vid mount (autoplay=1 i iframe-URL via
//      patched node_modules/react-native-youtube-iframe/src/PlayerScripts.js).
//      Funkar om iOS WebView är permissivt, t.ex. när användaren nyss
//      interagerade med appen och gesture-context fortfarande lever.
//
//   2. Fallback: om uppspelning inte startat inom AUTOPLAY_TIMEOUT_MS
//      visas en tappable overlay "Tap to start music". Tap togglar
//      `play`-prop:n via internal state vilket dispatchar ny play()-
//      postMessage INOM gesture-context → iOS accepterar.
//
// Layout: iframe renderas alltid i full storlek så uppspelning inte avbryts.
// Video-frame:n är alltid synlig under uppspelning så användaren ser
// rörligt bildmaterial (showVideo-prop:n bevarad i API:t men no-op idag).
//
// Slutet av klippet: iframe:n körs UTAN `end`-cap → YouTube spelar
// videon i sin helhet (kan vara musik, filmscen, sporthändelse, etc).
// När YT firar state='ended' (eller manuellt finish från användaren)
// ersätter vi iframe:n med en QuizVibe-logga så ingen YouTube-branding
// visas på en idle player. YouTube-ToS: branding måste vara synlig
// UNDER uppspelning (iframe visar logo + bottom-bar); EFTER playback-end
// får appen ta över UI:t — vilket är vad vi gör.
//
// SPOILER-SKYDD: vi lägger INTE overlays ovanpå videon — YouTubes Developer
// Policies förbjuder att dölja/skymma spelaren eller dess innehåll. Mot
// answer-läckande text förlitar vi oss istället på kurering: `startSec`
// (starta efter intro-titelkort), välja klipp/segment utan inbränd
// avslöjande text, och välja videor vars titel inte avslöjar svaret.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import YoutubePlayer from 'react-native-youtube-iframe';
import {
  LIBRARY_DEFAULT_BASE_URL,
  armYoutubePrivacyFailureSimulation,
  decideYoutubeNavigation,
  isYoutubePrivacyBlocked,
  isYoutubePrivacyFailureSimulationArmed,
  markYoutubePrivacyBlocked,
  privacyScriptForMount,
  subscribeYoutubePrivacyBlocked,
  subscribeYoutubePrivacyFailureSimulation,
  type NavigationRequestLike,
} from '@/src/utils/ytPrivacyEmbed';
import {
  MARK_HEIGHT_FROM_V1,
  QuizVibeMarkSvg,
  QuizVibeWordmarkSvg,
  WORDMARK_LOGO_SCALE,
} from '@/src/components/brand/QuizVibeBrandSvg';
import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/src/theme';
import type { YoutubeClip } from '@/src/utils/mediaSource';
import { QUIZ_MEDIA_H, QUIZ_MEDIA_W } from '@/src/utils/quizLayout';

interface Props {
  clip: YoutubeClip;
  isPlaying: boolean;
  showVideo: boolean;
  /** D-iv: mute ljudet utan att pausa. Drivs av host:s per-spelare audio-
   *  overrides i Individual Devices. Default false. */
  isMuted?: boolean;
  onReady?: () => void;
  onEnded?: () => void;
  onError?: (error: Error) => void;
}

// ⚠ Spelaren ÄR 16:9 av sin BREDD, punkt. react-native-youtube-iframe
// renderar wrapper-HTML med `padding-bottom: 56.25%` + `iframe { height:
// 100% }`, så `height`-propen sizear bara RN-View:n runt omkring — den
// styr inte spelaren. Är kortet lägre än 9/16 × bredden kapas spelarens
// nederkant av `overflow: hidden`. Ett fast 220 pt-kort gjorde precis det på
// alla enheter från 393 pt bredd och uppåt (iPhone 11/XR/8 Plus: 13 pt,
// Pro Max: 22 pt) medan 375–390 pt råkade klara sig — därav "bara vissa
// enheter". Måtten kommer nu från quizLayout.ts och är alltid exakt 16:9.
// Ha ALDRIG en lokal kopia av formeln här.
// API-klient-identitet (YouTube RMF, "API Client Identity and Credentials",
// 2026-11-26). Utan flaggan laddas spelaren från bibliotekets egen sida
// (lonelycpp.github.io) — då ser YouTube en tredje parts webbplats som
// inbäddare, inte QuizVibe. Med flaggan bygger vi spelarsidan lokalt
// (useLocalHTML) och sätter WebView:ns baseUrl till https://<bundle-id>,
// vilket är exakt vad YouTube kräver för iOS WKWebView ("setting the baseUrl
// will set the Referer"; domänen ska vara appens bundle ID). Ingen
// webbhosting behövs. Sidan sätter också Referrer-Policy
// strict-origin-when-cross-origin och origin-playerVar (patch-package).
//
// AV som default. Slås på per build via EXPO_PUBLIC_YT_OWN_WRAPPER=1
// (lokal .env för dev builds, EAS "preview"-miljön för TestFlight). Ingen
// produktionsbuild påverkas förrän variabeln sätts i EAS "production".
const OWN_PLAYER_WRAPPER = process.env.EXPO_PUBLIC_YT_OWN_WRAPPER === '1';
const APP_ID = (Constants.expoConfig?.ios?.bundleIdentifier ?? 'se.quizvibe.app').toLowerCase();
const EMBED_BASE_URL = `https://${APP_ID}/`;
// Same base URL the library uses for its own navigation policy, so our
// replacement handler (privacy rule + verbatim library logic) decides
// identically for everything except standard embeds.
const NAV_BASE_URL = OWN_PLAYER_WRAPPER ? EMBED_BASE_URL : LIBRARY_DEFAULT_BASE_URL;

// STAGING/dev-only debug badge showing whether the privacy-enhanced embed was
// observed (✓) or a standard embed was blocked (✗). Never shown in PROD:
// keyed on the STAGING Supabase project ref (quizvibe-staging) or __DEV__.
const SHOW_PRIVACY_DEBUG_BADGE =
  __DEV__ || (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').includes('tottbiuikbdarsjlpxwn');

const PLAYER_W = QUIZ_MEDIA_W;
const PLAYER_H = QUIZ_MEDIA_H;
// End-of-clip-brandingen = Home:s låsta Brand Master (metallisk vektor-Q +
// Manrope-ordmärke, 2026-10-26) i EXAKT Home:s proportioner — symbol 116 pt,
// ordmärke 220 × WORDMARK_LOGO_SCALE, ~16 pt luft — skalad mot spelarhöjden
// så den ryms även i den minsta 16:9-rutan (~180 pt): totalt ~66 % av höjden.
const ENDED_SCALE = (PLAYER_H * 0.42) / 116;
const ENDED_MARK_H = Math.round(116 * MARK_HEIGHT_FROM_V1 * ENDED_SCALE);
const ENDED_WORDMARK_W = Math.round(220 * WORDMARK_LOGO_SCALE * ENDED_SCALE);
const ENDED_GAP = Math.round(16 * ENDED_SCALE);

/**
 * Stänger av YouTubes textning i spelaren.
 *
 * Varför injicerad JS och inte en player-parameter: `cc_load_policy` kan bara
 * tvinga textning PÅ (`1`). Värdet `0` är inte "av" utan "följ användarens
 * inställning", så vår nolla i `initialPlayerParams` gjorde ingenting. Många
 * officiella uppladdningar har textningsspår (Ylvis, Black Eyed Peas, Lewis
 * Capaldi, Shakira m.fl.), och utan inloggad användare i WebView:n valde
 * YouTube språk på egen hand — Peter fick italiensk text på Ylvis 2026-08-27.
 * Texten renderas dessutom i letterbox-remsan under bilden, så den syns även
 * när videon inte fyller kortet.
 *
 * `unloadModule('captions')` är API:ets dokumenterade sätt att stänga av dem.
 * Modulnamnet skiljer sig mellan spelarversioner ('captions' i den moderna,
 * 'cc' i den äldre AS3-baserade) — vi anropar båda, och anrop för en modul
 * som inte finns är harmlöst.
 *
 * Pollar för att `YT.Player`-instansen skapas asynkront efter att
 * iframe_api laddat; `injectedJavaScript` körs vid sid-load, alltså före den
 * finns. Ger upp efter ~10 s så vi inte lämnar ett intervall som tickar
 * under hela frågan.
 */
const DISABLE_CAPTIONS_SCRIPT = `
(function () {
  var tries = 0;
  var timer = setInterval(function () {
    tries++;
    try {
      // Lib:ns wrapper-HTML deklarerar 'var player' i ett klassiskt
      // <script>, alltså window.player. Bar 'player' som fallback ifall
      // lib:n byter till module-scope i en framtida version.
      var p = window.player || (typeof player !== 'undefined' ? player : null);
      if (p && typeof p.unloadModule === 'function') {
        p.unloadModule('captions');
        p.unloadModule('cc');
        clearInterval(timer);
      }
    } catch (e) { /* spelaren inte redo än */ }
    if (tries > 100) clearInterval(timer);
  }, 100);
})();
true;
`;
// Hur länge vi väntar på att autoplay ska starta innan vi visar tap-prompt.
// För kort = prompt blinkar onödigt på iOS-versioner som tillåter autoplay
// (YouTube-state-events kommer typiskt unstarted → buffering → playing och
// buffering→playing-fönstret kan vara 1-2s). För långt = användare som
// behöver tappa väntar för länge. 2500ms är empirisk balans efter att
// timeout=1500ms gjorde prompt synlig under buffering-fönstret.
const AUTOPLAY_TIMEOUT_MS = 2500;

export function YouTubeMediaPlayer({
  clip,
  isPlaying,
  showVideo,
  isMuted = false,
  onReady,
  onEnded,
  onError,
}: Props) {
  // Spårar om uppspelning kommit igång (state === 'playing'). När true
  // släpper vi tap-prompt-fallback:en eftersom autoplay lyckades.
  const [hasStartedPlayback, setHasStartedPlayback] = useState(false);
  // Driver tap-prompt-rendering. Sätts true av timeout om autoplay inte
  // hunnit starta inom AUTOPLAY_TIMEOUT_MS efter mount.
  const [showTapPrompt, setShowTapPrompt] = useState(false);
  // True när YouTube firar state='ended' (klippet är slut). Triggar
  // QuizVibe-logo-overlay som ersätter iframe:n så ingen YouTube-
  // branding visas på en idle player. Reset:as per clip-byte.
  const [hasEnded, setHasEnded] = useState(false);
  // D-iv: gatekeeper för mute+volume-postMessages. react-native-youtube-
  // iframe:s useEffect skickar player.mute()/setVolume() omedelbart vid
  // prop-ändring — om det sker INNAN onReady fyrat så finns ingen
  // YT-player-instans i WebView:n och kommandot tyst-fail:ar. Vi håller
  // därför mute=false + volume=100 (= "no-op") tills onReady, sedan
  // flippar till önskat värde så useEffect fires med player redo att
  // ta emot. Reset:as per clip-byte så ny iframe-mount börjar gated.
  const [isPlayerReady, setIsPlayerReady] = useState(false);
  // True när YouTube:s onError-callback fyrar (felkod 2/5/100/101/150).
  // Visar "Video ej tillgänglig"-overlay i spelaren och signalerar
  // uppåt via onError-prop så quiz.tsx kan skippa frågan.
  const [hasError, setHasError] = useState(false);
  // Privacy-enhanced mode (S8). `privacyBlocked` = a standard embed was
  // attempted and cancelled before load (systemic, session-wide latch).
  // While blocked we never mount the YouTube WebView again and never report
  // the clip as broken — see ytPrivacyEmbed.ts.
  const [privacyBlocked, setPrivacyBlocked] = useState(isYoutubePrivacyBlocked);
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);

  useEffect(() => subscribeYoutubePrivacyBlocked(() => setPrivacyBlocked(true)), []);
  // STAGING-only failure simulation state (drives the debug badge text).
  const [simulationArmed, setSimulationArmed] = useState(isYoutubePrivacyFailureSimulationArmed);
  useEffect(
    () => subscribeYoutubePrivacyFailureSimulation(() => setSimulationArmed(true)),
    [],
  );

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset vid clip-byte (nya videon → ny autoplay-attempt)
  useEffect(() => {
    setHasStartedPlayback(false);
    setShowTapPrompt(false);
    setIsPlayerReady(false);
    setHasEnded(false);
    setHasError(false);
    setPrivacyConfirmed(false);
  }, [clip.videoId]);

  // Schemalägg tap-prompt om autoplay inte startat
  useEffect(() => {
    if (!isPlaying || hasStartedPlayback) {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      return;
    }
    timeoutRef.current = setTimeout(() => {
      if (!hasStartedPlayback) {
        setShowTapPrompt(true);
      }
    }, AUTOPLAY_TIMEOUT_MS);
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [isPlaying, hasStartedPlayback, clip.videoId]);

  const handleStateChange = useCallback(
    (state: string) => {
      // BÅDA 'playing' OCH 'buffering' = player-engine:n är aktiv och
      // försöker spela. Bufferingen kan vara 1-2s före faktisk playback,
      // och om vi bara gated på 'playing' hann timeout (2500ms) fyra under
      // bufferingen → tap-prompt blinkade upp och försvann när 'playing'
      // till slut firade. Att kvitta fallback:en redan vid buffering ger
      // ren autoplay-UX utan visuella artefakter.
      if (state === 'playing' || state === 'buffering') {
        setHasStartedPlayback(true);
        setShowTapPrompt(false);
      }
      if (state === 'ended') {
        setHasEnded(true);
        onEnded?.();
      }
    },
    [onEnded],
  );

  const handleReady = useCallback(() => {
    // D-iv: flagga player som redo så mute/volume-prop:arna släpps från
    // false/100-låsningen till deras "riktiga" värden. Lib:ns useEffect
    // för mute+volume firear då med player.mute()/setVolume()-postMessage
    // som faktiskt landar i en initialiserad iframe.
    setIsPlayerReady(true);
    onReady?.();
  }, [onReady]);

  // Navigation policy for the player WebView (fires for every frame BEFORE it
  // loads). A standard youtube.com embed is cancelled → nothing from it loads.
  const handleShouldStartLoad = useCallback((request: NavigationRequestLike) => {
    const decision = decideYoutubeNavigation(request, {
      baseUrl: NAV_BASE_URL,
      isIOS: Platform.OS === 'ios',
    });
    if (decision.reason === 'privacy-standard-embed') {
      console.warn('[yt-privacy] standard YouTube embed blocked before load:', request.url);
      markYoutubePrivacyBlocked();
      setPrivacyBlocked(true);
      return false;
    }
    if (decision.reason === 'open-external') {
      Linking.openURL(decision.externalUrl).catch((error) => {
        console.warn('Error opening URL:', error);
      });
      return false;
    }
    if (decision.privacyEmbedConfirmed) setPrivacyConfirmed(true);
    return decision.allow;
  }, []);

  const handleError = useCallback(
    (err: string) => {
      // A privacy block is a configuration failure, not a broken clip: never
      // forward it as a clip error (no report, no blocklist, no backup swap).
      if (isYoutubePrivacyBlocked()) return;
      setHasError(true);
      onError?.(new Error(`YouTube embed error: ${err}`));
    },
    [onError],
  );

  // Fail closed: once privacy-enhanced playback can't be guaranteed, no
  // YouTube WebView is mounted for the rest of the session. The question
  // itself continues (timer + answer are independent of the player).
  if (privacyBlocked) {
    return (
      <View style={styles.card}>
        <View style={styles.errorOverlay} pointerEvents="none">
          <Text style={styles.errorIcon}>⚠</Text>
          <Text style={styles.errorTitle}>Video playback unavailable</Text>
        </View>
        {SHOW_PRIVACY_DEBUG_BADGE && (
          <View style={[styles.debugBadge, styles.debugBadgeBad]} pointerEvents="none">
            <Text style={styles.debugBadgeText}>YT privacy ✗ blocked</Text>
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <YoutubePlayer
        // key tvingar full remount vid ny clip så `initialPlayerParams.start/end`
        // appliceras igen — annars håller iframe:n kvar förra frågans start-tid.
        key={clip.videoId}
        // Både height OCH width skickas: lib:n sizear sin View med dem, och
        // wrapper-HTML:ens 56.25%-of-width ger då exakt PLAYER_H. Utelämnas
        // width faller lib:n tillbaka på full fönsterbredd, och på enheter
        // där vi letterboxar (kort skärm) skulle iframen bli högre än kortet.
        height={PLAYER_H}
        width={PLAYER_W}
        play={isPlaying}
        // D-iv: dubbel tystnad gated på isPlayerReady så postMessage:en
        // inte tappas innan YT.Player-instansen existerar i WebView:n.
        // Före onReady: mute=false, volume=100 (no-op). Efter onReady:
        // flip till riktigt värde → lib:ns useEffect ser ändring → skickar
        // player.mute()/setVolume() i ETT initialiserat fönster. Reaktiv
        // efter den initiala gaten så host:s toggle mid-question fortfarande
        // propagerar direkt.
        mute={isPlayerReady ? isMuted : false}
        volume={isPlayerReady ? (isMuted ? 0 : 100) : 100}
        videoId={clip.videoId}
        onChangeState={handleStateChange}
        onReady={handleReady}
        onError={handleError}
        forceAndroidAutoplay
        useLocalHTML={OWN_PLAYER_WRAPPER}
        baseUrlOverride={OWN_PLAYER_WRAPPER ? EMBED_BASE_URL : undefined}
        initialPlayerParams={{
          controls: false,
          rel: false,
          // mute=true i iframe-URL:en → iOS tillåter muted autoplay utan
          // user-gesture (IndDev non-host saknar gesture-context vid
          // play_command-broadcast). mute/volume-propen ovan hanterar
          // reaktiva ändringar efter onReady, men initialstate sätts här.
          mute: isMuted,
          // `start` = curerad startpunkt. Används bl.a. för att hoppa förbi
          // intro-titelkort som annars skulle avslöja svaret (ToS-tillåtet —
          // vi väljer bara när uppspelningen börjar, inte modifierar videon).
          start: clip.startSec,
          // `end` medvetet utelämnat — klippet (musik / filmscen /
          // sportklipp / etc) ska spela klart utan att klippas vid
          // svarstidens slut. Curerade endSec ignoreras i runtime;
          // behållen i datan för framtida flexibilitet.
        }}
        webViewProps={{
          allowsInlineMediaPlayback: true,
          mediaPlaybackRequiresUserAction: false,
          injectedJavaScript: DISABLE_CAPTIONS_SCRIPT,
          // S8: configure privacy-enhanced host before the page's scripts run…
          // (STAGING only: omitted once a failure simulation is armed, so the
          // guard below must catch the standard embed.)
          injectedJavaScriptBeforeContentLoaded: privacyScriptForMount(SHOW_PRIVACY_DEBUG_BADGE),
          // …and enforce it before any frame loads (replaces the library's
          // handler with privacy rule + identical library behaviour).
          onShouldStartLoadWithRequest: handleShouldStartLoad,
          // STAGING/dev only: lets Safari Web Inspector (Mac) inspect cookies
          // and storage of the player page for the privacy review.
          webviewDebuggingEnabled: SHOW_PRIVACY_DEBUG_BADGE,
        }}
      />
      {SHOW_PRIVACY_DEBUG_BADGE && (
        // Long-press (STAGING only) arms the failure simulation for the NEXT clip.
        <Pressable
          style={[
            styles.debugBadge,
            simulationArmed
              ? styles.debugBadgeArmed
              : privacyConfirmed
                ? styles.debugBadgeOk
                : styles.debugBadgePending,
          ]}
          onLongPress={armYoutubePrivacyFailureSimulation}
          delayLongPress={1200}
          hitSlop={6}
        >
          <Text style={styles.debugBadgeText}>
            {simulationArmed
              ? `YT privacy ${privacyConfirmed ? '✓' : '…'} · sim armed (next clip)`
              : privacyConfirmed
                ? 'YT privacy ✓ nocookie'
                : 'YT privacy …'}
          </Text>
        </Pressable>
      )}
      {/* End-of-clip overlay — täcker iframe:n helt så ingen YouTube-
          branding (logo / pause-skärm / "more videos") visas på en idle
          player. Renderas EFTER playback ended (YouTube ToS: branding
          måste vara synlig UNDER playback; efter end får appen ta över).
          QuizVibe-loggan här matchar startskärmens brand-mark exakt. */}
      {hasEnded && (
        <View style={styles.endedOverlay} pointerEvents="none">
          <QuizVibeMarkSvg size={ENDED_MARK_H} variant="metallic" />
          <View style={styles.endedWordmarkWrap}>
            <QuizVibeWordmarkSvg width={ENDED_WORDMARK_W} variant="metallic" />
          </View>
        </View>
      )}
      {/* Error-overlay — täcker spelaren vid YouTube-fel (felkod 2/5/100/101/150).
          Permanent (klipp borttaget / embed blockerat), till skillnad från
          hasEnded-overlayen som är post-playback-branding. */}
      {hasError && (
        <View style={styles.errorOverlay} pointerEvents="none">
          <Text style={styles.errorIcon}>⚠</Text>
          <Text style={styles.errorTitle}>Video unavailable</Text>
        </View>
      )}
      {/* Tap-hint visas om autoplay inte hunnit starta. Använder
          pointerEvents="none" så tap GENOM overlay:n når iframen direkt
          — iOS WebView kräver att user-gesture registreras på själva
          iframe-elementet (cross-origin gesture-policy). */}
      {showTapPrompt && !hasStartedPlayback && !hasEnded && (
        <View style={styles.tapPromptOverlay} pointerEvents="none">
          <Text style={styles.tapPromptHint}>👆 Tap the play button</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Kortet är fullbrett; spelaren centreras i det. På enheter där höjd-
  // budgeten tvingar fram en smalare 16:9-ruta blir skillnaden letterbox i
  // kortets bakgrundsfärg — aldrig kapat innehåll (jfr kommentaren vid
  // PLAYER_W/H ovan).
  card: {
    height: PLAYER_H,
    backgroundColor: Colors.card,
    borderRadius: Radius.md,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Heltäckande end-of-clip overlay som ersätter iframe-frame:n när
  // playback ended. Bakgrunds-färg matchar mediakortets card-färg så
  // ingen YouTube-pixel "läcker" igenom. Centrerar QuizVibe-loggan +
  // "QuizVibe"-texten under den.
  // ⚠ Explicit position:absolute, INTE `...StyleSheet.absoluteFillObject`-spread
  // — spreaden applicerades inte som absolut på nya arkitekturen (dev-build)
  // och overlayn hamnade i normalt flöde i stället för att täcka spelaren.
  endedOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Samma luft symbol → ordmärke som på Home, skalad med loggan.
  endedWordmarkWrap: {
    marginTop: ENDED_GAP,
  },
  // Bara visuell hint — pointerEvents="none" så taps når iframen under.
  // Lägg ej position absolute som täcker hela frame:n för att inte skymma
  // YouTube-play-knappen som användaren ska tappa.
  tapPromptOverlay: {
    position: 'absolute',
    bottom: Spacing.sm,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  tapPromptHint: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.sm,
    overflow: 'hidden',
  },
  // Täcker hela spelaren vid YouTube-fel. Samma bg som card så ingen
  // iframe-pixel läcker igenom. Samma centrerings-layout som endedOverlay.
  errorOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  errorIcon: {
    fontSize: 32,
    color: Colors.textSecondary,
  },
  errorTitle: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
  },
  // STAGING/dev only (SHOW_PRIVACY_DEBUG_BADGE). Tiny corner pill.
  debugBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  debugBadgeOk: { backgroundColor: 'rgba(52,199,89,0.9)' },
  debugBadgePending: { backgroundColor: 'rgba(120,120,120,0.85)' },
  debugBadgeBad: { backgroundColor: 'rgba(255,59,48,0.9)' },
  debugBadgeArmed: { backgroundColor: 'rgba(255,149,0,0.9)' },
  debugBadgeText: {
    fontSize: 10,
    fontWeight: FontWeight.semibold,
    color: '#FFFFFF',
  },
});
