// S8 — YouTube privacy-enhanced mode (youtube-nocookie.com).
// Locks: (1) the injected script forces `host` on every YT.Player before the
// iframe exists, (2) the navigation policy cancels any standard embed before
// it loads and otherwise behaves exactly like react-native-youtube-iframe
// 2.4.1, (3) the session latch makes a privacy failure systemic.
import vm from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  LIBRARY_DEFAULT_BASE_URL,
  PRIVACY_EMBED_SCRIPT,
  YT_PRIVACY_HOST,
  __resetYoutubePrivacyLatchForTests,
  armYoutubePrivacyFailureSimulation,
  decideYoutubeNavigation,
  isYoutubePrivacyFailureSimulationArmed,
  privacyScriptForMount,
  subscribeYoutubePrivacyFailureSimulation,
  isPrivacyYoutubeEmbedUrl,
  isStandardYoutubeEmbedUrl,
  isYoutubePrivacyBlocked,
  markYoutubePrivacyBlocked,
  subscribeYoutubePrivacyBlocked,
} from '../../../src/utils/ytPrivacyEmbed';

const BASE = 'https://se.quizvibe.app/';

/** Runs the injected script, then simulates iframe_api + widget api + the library page. */
function simulatePage(opts: { preexistingYT?: boolean; injectTwice?: boolean } = {}) {
  const constructed: { el: unknown; opts: Record<string, unknown> }[] = [];
  class RealPlayer {
    el: unknown;
    opts: Record<string, unknown>;
    constructor(el: unknown, o: Record<string, unknown>) {
      this.el = el;
      this.opts = o;
      constructed.push({ el, opts: o });
    }
    playVideo() {
      return 'played';
    }
  }
  const window: Record<string, unknown> = {};
  if (opts.preexistingYT) window.YT = { loading: 0, loaded: 0, marker: 'pre' };
  const ctx = vm.createContext({ window, Object });
  vm.runInContext(PRIVACY_EMBED_SCRIPT, ctx);
  if (opts.injectTwice) vm.runInContext(PRIVACY_EMBED_SCRIPT, ctx);
  // iframe_api: `if(!window["YT"])var YT={loading:0,loaded:0};` → keeps ours.
  if (!window.YT) window.YT = { loading: 0, loaded: 0 };
  const YT = window.YT as Record<string, unknown>;
  // widget api exports YT.Player by plain assignment (closure export).
  YT.Player = RealPlayer;
  YT.loaded = 1;
  // Library page: onYouTubeIframeAPIReady → new YT.Player('player', {...}).
  const PlayerCtor = YT.Player as new (el: unknown, o: Record<string, unknown>) => RealPlayer;
  const events = { onReady: () => 'r' };
  const playerVars = { start: 12, rel: 0, origin: 'https://se.quizvibe.app' };
  const instance = new PlayerCtor('player', { width: '1000', videoId: 'abcdefghijk', playerVars, events });
  return { window, YT, RealPlayer, constructed, instance, playerVars, events };
}

describe('PRIVACY_EMBED_SCRIPT', () => {
  it('contains the nocookie host and no standard YouTube host', () => {
    expect(PRIVACY_EMBED_SCRIPT).toContain('"https://www.youtube-nocookie.com"');
    expect(PRIVACY_EMBED_SCRIPT).not.toMatch(/https:\/\/(www\.)?youtube\.com/);
  });

  it('every YT.Player is constructed with host = nocookie before any iframe exists', () => {
    const { constructed } = simulatePage();
    expect(constructed).toHaveLength(1);
    expect(constructed[0].opts.host).toBe(YT_PRIVACY_HOST);
  });

  it('leaves the original options untouched (videoId, playerVars incl. origin, events)', () => {
    const { constructed, playerVars, events } = simulatePage();
    const o = constructed[0].opts;
    expect(o.videoId).toBe('abcdefghijk');
    expect(o.playerVars).toBe(playerVars);
    expect((o.playerVars as Record<string, unknown>).origin).toBe('https://se.quizvibe.app');
    expect(o.events).toBe(events);
    expect(o.width).toBe('1000');
  });

  it('returns the real player instance (methods + instanceof work)', () => {
    const { instance, RealPlayer, YT } = simulatePage();
    expect(instance).toBeInstanceOf(RealPlayer);
    expect((instance as { playVideo: () => string }).playVideo()).toBe('played');
    expect(instance instanceof (YT.Player as new () => unknown)).toBe(true);
  });

  it('sets YTConfig.host as a second configuration path', () => {
    const { window } = simulatePage();
    expect((window.YTConfig as Record<string, unknown>).host).toBe(YT_PRIVACY_HOST);
  });

  it('is idempotent when injected twice', () => {
    const { constructed } = simulatePage({ injectTwice: true });
    expect(constructed).toHaveLength(1);
    expect(constructed[0].opts.host).toBe(YT_PRIVACY_HOST);
  });

  it('works when a YT object already exists', () => {
    const { constructed, YT } = simulatePage({ preexistingYT: true });
    expect(YT.marker).toBe('pre');
    expect(constructed[0].opts.host).toBe(YT_PRIVACY_HOST);
  });

  it('YT.Player is undefined until the API registers it (iframe_api readiness checks unaffected)', () => {
    const window: Record<string, unknown> = {};
    vm.runInContext(PRIVACY_EMBED_SCRIPT, vm.createContext({ window, Object }));
    expect((window.YT as Record<string, unknown>).Player).toBeUndefined();
    expect((window.YT as Record<string, unknown>).loading).toBe(0);
  });
});

// Mirrors of Google's own mechanisms, read from the live IFrame API on
// 2026-12-02 (player build 21c1f4b5, www-widgetapi.js). If Google changes
// these, the native navigation guard still fails closed; these tests document
// WHY the configuration layer works today.
describe('compatibility with Google IFrame API internals (widgetapi 21c1f4b5)', () => {
  // iframe_api: `var YT;if(!window["YT"])YT={loading:0,loaded:0};var YTConfig;
  //              if(!window["YTConfig"])YTConfig={"host":"https://www.youtube.com"};`
  // widgetapi:  function D(a,b){a=a.split(".");for(var c=A,d;a.length&&(d=a.shift());)
  //               a.length||b===void 0?c[d]&&c[d]!==Object.prototype[d]?c=c[d]:c=c[d]={}:c[d]=b}
  //             D("YT.Player",X)
  //             function Y(a,b){a=[a.options,window.YTConfig||{}];for(...)if(d!==void 0)return d;return null}
  //             iframe.src = ""+Y(this,"host")+path+"?"+params
  function runGoogleFlow() {
    const window: Record<string, unknown> = {};
    vm.runInContext(PRIVACY_EMBED_SCRIPT, vm.createContext({ window, Object }));
    // iframe_api loader semantics
    if (!window.YT) window.YT = { loading: 0, loaded: 0 };
    if (!window.YTConfig) window.YTConfig = { host: 'https://www.youtube.com' };
    // widgetapi export D("YT.Player", X)
    let built = '';
    function X(this: { options: Record<string, unknown> }, _el: unknown, opts: Record<string, unknown>) {
      this.options = opts;
      const Y = (key: string) => {
        for (const src of [this.options, (window.YTConfig as Record<string, unknown>) || {}]) {
          if (src[key] !== undefined) return src[key];
        }
        return null;
      };
      built = `${Y('host')}/embed/${opts.videoId as string}?enablejsapi=1`;
    }
    const path = 'YT.Player'.split('.');
    let c: Record<string, unknown> = window;
    for (let d = path.shift(); d; d = path.shift()) {
      if (path.length) {
        c = c[d] && c[d] !== (Object.prototype as Record<string, unknown>)[d]
          ? (c[d] as Record<string, unknown>)
          : (c[d] = {}) as Record<string, unknown>;
      } else {
        c[d] = X;
      }
    }
    const Player = (window.YT as Record<string, unknown>).Player as new (el: unknown, o: unknown) => unknown;
    new Player('player', { videoId: 'abcdefghijk', playerVars: {} });
    return { window, built };
  }

  it('the iframe src Google builds uses the nocookie host', () => {
    const { built } = runGoogleFlow();
    expect(built).toBe('https://www.youtube-nocookie.com/embed/abcdefghijk?enablejsapi=1');
    expect(isPrivacyYoutubeEmbedUrl(built)).toBe(true);
  });

  it('iframe_api keeps our YTConfig (no default youtube.com host)', () => {
    const { window } = runGoogleFlow();
    expect((window.YTConfig as Record<string, unknown>).host).toBe(YT_PRIVACY_HOST);
  });
});

describe('embed URL classification', () => {
  it.each([
    'https://www.youtube.com/embed/abcdefghijk?enablejsapi=1',
    'https://youtube.com/embed/abcdefghijk',
    'https://m.youtube.com/embed/abcdefghijk',
    'https://WWW.YOUTUBE.COM/embed/abcdefghijk',
  ])('standard embed: %s', (u) => {
    expect(isStandardYoutubeEmbedUrl(u)).toBe(true);
    expect(isPrivacyYoutubeEmbedUrl(u)).toBe(false);
  });

  it.each([
    'https://www.youtube-nocookie.com/embed/abcdefghijk?enablejsapi=1',
    'https://www.youtube.com/iframe_api',
    'https://www.youtube.com/s/player/abc/www-widgetapi.vflset/www-widgetapi.js',
    'https://www.youtube.com/watch?v=abcdefghijk',
    'https://googleads.g.doubleclick.net/pagead/ads?x=1',
    'https://i.ytimg.com/vi/abc/hqdefault.jpg',
    'about:blank',
    'not a url',
  ])('not a standard embed: %s', (u) => {
    expect(isStandardYoutubeEmbedUrl(u)).toBe(false);
  });

  it('only https www.youtube-nocookie.com/embed/ is a confirmed privacy embed', () => {
    expect(isPrivacyYoutubeEmbedUrl('https://www.youtube-nocookie.com/embed/x')).toBe(true);
    expect(isPrivacyYoutubeEmbedUrl('http://www.youtube-nocookie.com/embed/x')).toBe(false);
    expect(isPrivacyYoutubeEmbedUrl('https://youtube-nocookie.com.evil.example/embed/x')).toBe(false);
  });
});

describe('decideYoutubeNavigation', () => {
  const ios = { baseUrl: BASE, isIOS: true };

  it('cancels a standard embed in a sub-frame BEFORE load (even though mainDocumentURL is our base)', () => {
    const d = decideYoutubeNavigation(
      { url: 'https://www.youtube.com/embed/abcdefghijk?x=1', mainDocumentURL: BASE, isTopFrame: false },
      ios,
    );
    expect(d).toEqual({ allow: false, reason: 'privacy-standard-embed' });
  });

  it('cancels a standard embed as top frame too', () => {
    const d = decideYoutubeNavigation({ url: 'https://www.youtube.com/embed/x', isTopFrame: true }, ios);
    expect(d.reason).toBe('privacy-standard-embed');
  });

  it('allows the nocookie embed sub-frame and reports positive confirmation', () => {
    const d = decideYoutubeNavigation(
      { url: 'https://www.youtube-nocookie.com/embed/abcdefghijk?x=1', mainDocumentURL: BASE, isTopFrame: false },
      ios,
    );
    expect(d).toEqual({ allow: true, reason: 'library-default', privacyEmbedConfirmed: true });
  });

  it('does not interfere with ad frames (allowed exactly as the library allows them)', () => {
    const d = decideYoutubeNavigation(
      { url: 'https://googleads.g.doubleclick.net/pagead/ads?x=1', mainDocumentURL: BASE, isTopFrame: false },
      ios,
    );
    expect(d.allow).toBe(true);
  });

  // ── Verbatim library behaviour (react-native-youtube-iframe 2.4.1) ──
  it('iOS first load about:blank → allow', () => {
    expect(decideYoutubeNavigation({ url: 'about:blank' }, ios).allow).toBe(true);
  });

  it('iOS top-level youtube.com link (attribution tap) → open externally, not in the WebView', () => {
    const d = decideYoutubeNavigation(
      { url: 'https://www.youtube.com/watch?v=abcdefghijk', mainDocumentURL: 'https://www.youtube.com/watch?v=abcdefghijk' },
      ios,
    );
    expect(d).toEqual({
      allow: false,
      reason: 'open-external',
      externalUrl: 'https://www.youtube.com/watch?v=abcdefghijk',
    });
  });

  it('our base page loads; unrelated top-level origins are refused (library rule)', () => {
    expect(decideYoutubeNavigation({ url: BASE }, ios).allow).toBe(true);
    expect(decideYoutubeNavigation({ url: 'https://example.com/' }, ios).allow).toBe(false);
  });

  it('library default base URL is used when the own wrapper is off', () => {
    const d = decideYoutubeNavigation(
      { url: LIBRARY_DEFAULT_BASE_URL + '?data=x' },
      { baseUrl: LIBRARY_DEFAULT_BASE_URL, isIOS: true },
    );
    expect(d.allow).toBe(true);
  });
});

describe('STAGING failure simulation', () => {
  beforeEach(() => __resetYoutubePrivacyLatchForTests());

  it('always injects the privacy script outside STAGING, even if armed', () => {
    armYoutubePrivacyFailureSimulation();
    expect(privacyScriptForMount(false)).toBe(PRIVACY_EMBED_SCRIPT);
  });

  it('STAGING: injects until armed, then omits the script (guard must catch the standard embed)', () => {
    expect(privacyScriptForMount(true)).toBe(PRIVACY_EMBED_SCRIPT);
    let notified = 0;
    subscribeYoutubePrivacyFailureSimulation(() => notified++);
    armYoutubePrivacyFailureSimulation();
    armYoutubePrivacyFailureSimulation();
    expect(isYoutubePrivacyFailureSimulationArmed()).toBe(true);
    expect(notified).toBe(1);
    expect(privacyScriptForMount(true)).toBeUndefined();
  });

  it('without the script, the embed Google builds is the standard one and the guard cancels it', () => {
    // Without our injection iframe_api falls back to YTConfig.host = www.youtube.com.
    const built = 'https://www.youtube.com/embed/abcdefghijk?enablejsapi=1';
    const d = decideYoutubeNavigation(
      { url: built, mainDocumentURL: BASE, isTopFrame: false },
      { baseUrl: BASE, isIOS: true },
    );
    expect(d.reason).toBe('privacy-standard-embed');
    expect(d.allow).toBe(false);
  });
});

describe('session latch (systemic privacy failure)', () => {
  beforeEach(() => __resetYoutubePrivacyLatchForTests());

  it('starts unblocked, latches once, notifies subscribers once', () => {
    let calls = 0;
    const unsub = subscribeYoutubePrivacyBlocked(() => calls++);
    expect(isYoutubePrivacyBlocked()).toBe(false);
    markYoutubePrivacyBlocked();
    markYoutubePrivacyBlocked();
    expect(isYoutubePrivacyBlocked()).toBe(true);
    expect(calls).toBe(1);
    unsub();
  });
});
