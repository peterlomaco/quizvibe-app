// YouTube privacy-enhanced mode (youtube-nocookie.com) — pure policy module.
//
// Why this exists (Peter 2026-12-02, privacy closure Phase 1 / S8):
// Google states that views in privacy-enhanced mode are not used to
// personalise ads and that any ads shown are non-personalised. That is what
// keeps ASC "Tracking = No" supportable for the embedded player.
//
// Two layers, both required:
//
//   1. CONFIGURE — `PRIVACY_EMBED_SCRIPT` is injected into the player page
//      BEFORE its own scripts run (WKUserScript at document start). It
//      pre-defines `window.YT` with an accessor on `Player`, so when the IFrame
//      API registers `YT.Player` every `new YT.Player(el, opts)` is built with
//      `host: 'https://www.youtube-nocookie.com'`. It also sets
//      `YTConfig.host`. Nothing else in the player call is touched.
//
//   2. ENFORCE (authoritative, before load) — `decideYoutubeNavigation` runs
//      in WKWebView's navigation policy (react-native-webview
//      `onShouldStartLoadWithRequest`, which fires for EVERY frame before it
//      loads). A navigation to a standard (non-privacy) YouTube embed URL is
//      CANCELLED, so a standard embed can never load, even if layer 1 failed.
//      Everything else is decided exactly like react-native-youtube-iframe
//      2.4.1's own handler (copied verbatim below), so attribution links
//      (tapping the YouTube logo opens YouTube externally) and ads (served in
//      their own frames on Google ad domains) are untouched.
//
// ⚠ Do not move this into patches/react-native-youtube-iframe+*.patch: the
// Expo fingerprint hashes patches/, so a patch change would give a new
// runtime and Build 45 could no longer receive this by OTA.
//
// ⚠ A privacy block is NOT a broken clip. It must never reach
// reportClipError / the dead-clip blocklist / the backup-clip swap. See
// YouTubeMediaPlayer (`onPrivacyBlocked`) and the session latch below.

export const YT_PRIVACY_HOST = 'https://www.youtube-nocookie.com';
export const YT_PRIVACY_EMBED_PREFIX = `${YT_PRIVACY_HOST}/embed/`;

/** Hosts whose `/embed/` path is the STANDARD (cookie) embed. */
const STANDARD_EMBED_HOSTS = new Set([
  'www.youtube.com',
  'youtube.com',
  'm.youtube.com',
]);

/**
 * Injected before the player page's scripts. Idempotent. Must stay ES5
 * (runs in the page, not through Babel/Hermes).
 */
export const PRIVACY_EMBED_SCRIPT = `
(function () {
  try {
    if (window.__qvPrivacyEmbed) { return; }
    window.__qvPrivacyEmbed = true;
    var HOST = ${JSON.stringify(YT_PRIVACY_HOST)};
    try {
      window.YTConfig = window.YTConfig || {};
      window.YTConfig.host = HOST;
    } catch (e) {}
    var yt = window.YT || { loading: 0, loaded: 0 };
    var RealPlayer = null;
    var Wrapped = function (el, opts) {
      var o = {};
      if (opts) { for (var k in opts) { if (Object.prototype.hasOwnProperty.call(opts, k)) { o[k] = opts[k]; } } }
      o.host = HOST;
      return new RealPlayer(el, o);
    };
    Object.defineProperty(yt, 'Player', {
      configurable: true,
      enumerable: true,
      get: function () { return RealPlayer ? Wrapped : undefined; },
      set: function (P) {
        RealPlayer = P;
        try { Wrapped.prototype = P.prototype; } catch (e) {}
      }
    });
    window.YT = yt;
  } catch (e) {}
})();
true;
`;

/** True for a standard (non-privacy) YouTube embed URL. */
export function isStandardYoutubeEmbedUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  let host: string;
  let path: string;
  try {
    const u = new URL(url);
    host = u.hostname.toLowerCase();
    path = u.pathname;
  } catch {
    return false;
  }
  return STANDARD_EMBED_HOSTS.has(host) && path.startsWith('/embed/');
}

/** True for a privacy-enhanced embed URL (positive confirmation). */
export function isPrivacyYoutubeEmbedUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return (
      u.protocol === 'https:' &&
      u.hostname.toLowerCase() === 'www.youtube-nocookie.com' &&
      u.pathname.startsWith('/embed/')
    );
  } catch {
    return false;
  }
}

export interface NavigationRequestLike {
  url: string;
  mainDocumentURL?: string;
  isTopFrame?: boolean;
}

export type NavigationDecision =
  | { allow: false; reason: 'privacy-standard-embed' }
  | { allow: false; reason: 'open-external'; externalUrl: string }
  | { allow: boolean; reason: 'library-default'; privacyEmbedConfirmed: boolean };

/**
 * Navigation policy for the YouTube WebView.
 *
 * Order matters: the privacy rule is checked FIRST, on the actual target URL
 * (`request.url`), before the library's logic which only looks at
 * `mainDocumentURL` (for a sub-frame that is our base page, so the library
 * would allow any iframe).
 *
 * The remainder replicates react-native-youtube-iframe 2.4.1
 * `onShouldStartLoadWithRequest` exactly.
 */
export function decideYoutubeNavigation(
  request: NavigationRequestLike,
  opts: { baseUrl: string; isIOS: boolean },
): NavigationDecision {
  if (isStandardYoutubeEmbedUrl(request.url)) {
    return { allow: false, reason: 'privacy-standard-embed' };
  }
  const privacyEmbedConfirmed = isPrivacyYoutubeEmbedUrl(request.url);
  try {
    const url = request.mainDocumentURL || request.url;
    if (opts.isIOS) {
      if (url === 'about:blank') {
        return { allow: true, reason: 'library-default', privacyEmbedConfirmed };
      }
      if (url.startsWith('https://www.youtube.com/')) {
        return { allow: false, reason: 'open-external', externalUrl: url };
      }
    }
    return {
      allow: url.startsWith(opts.baseUrl),
      reason: 'library-default',
      privacyEmbedConfirmed,
    };
  } catch {
    // Library default: allow on error. Safe here because the privacy rule
    // above has already run on request.url.
    return { allow: true, reason: 'library-default', privacyEmbedConfirmed };
  }
}

/** react-native-youtube-iframe 2.4.1 DEFAULT_BASE_URL (used when useLocalHTML is off). */
export const LIBRARY_DEFAULT_BASE_URL =
  'https://lonelycpp.github.io/react-native-youtube-iframe/iframe_v2.html';

// ── Session latch ───────────────────────────────────────────────────────
// A privacy block is systemic (our configuration did not take effect), not a
// property of one video. After the first block we stop mounting YouTube
// WebViews for the rest of the app session, so we never loop through backup
// clips or retry a configuration we know fails. Reset only on app restart.
let privacyBlocked = false;
const listeners = new Set<() => void>();

export function markYoutubePrivacyBlocked(): void {
  if (privacyBlocked) return;
  privacyBlocked = true;
  listeners.forEach((l) => {
    try {
      l();
    } catch {
      /* ignore */
    }
  });
}

export function isYoutubePrivacyBlocked(): boolean {
  return privacyBlocked;
}

export function subscribeYoutubePrivacyBlocked(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// ── STAGING-only failure simulation (device verification of fail-closed) ──
// When armed, the NEXT player mount omits PRIVACY_EMBED_SCRIPT, so Google's
// API builds a standard youtube.com embed and the real navigation guard must
// cancel it. Only reachable from the STAGING/dev debug badge (long-press);
// the component gates every use on its STAGING flag, so PROD can never arm it.
let simulationArmed = false;
const simulationListeners = new Set<() => void>();

export function armYoutubePrivacyFailureSimulation(): void {
  if (simulationArmed) return;
  simulationArmed = true;
  simulationListeners.forEach((l) => {
    try {
      l();
    } catch {
      /* ignore */
    }
  });
}

export function isYoutubePrivacyFailureSimulationArmed(): boolean {
  return simulationArmed;
}

export function subscribeYoutubePrivacyFailureSimulation(listener: () => void): () => void {
  simulationListeners.add(listener);
  return () => {
    simulationListeners.delete(listener);
  };
}

/**
 * Script to inject before content. `stagingDebug` must be the component's
 * STAGING/dev flag: outside STAGING the privacy script is ALWAYS injected.
 */
export function privacyScriptForMount(stagingDebug: boolean): string | undefined {
  if (stagingDebug && simulationArmed) return undefined;
  return PRIVACY_EMBED_SCRIPT;
}

/** Tests only. */
export function __resetYoutubePrivacyLatchForTests(): void {
  privacyBlocked = false;
  listeners.clear();
  simulationArmed = false;
  simulationListeners.clear();
}
