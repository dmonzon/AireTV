import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPrivateOrReservedIp,
  rewriteHlsManifest,
  validateExternalUrl,
} from './urlSecurity';
import { parseM3uPlaylist } from './m3uParser';
import { parseXmltvGuide, parseXmltvTimestamp } from './xmltvParser';
import {
  getCurrentProgram,
  getNextProgram,
  getProgramProgress,
  resolveEpgChannelActivation,
} from './epgEngine';
import {
  getAdjacentChannel,
  mapKeyEventToRemoteAction,
  reorderFavorites,
} from './remoteControl';
import { BUILTIN_LATAM_CHANNELS, generateBuiltinEpg } from '../data/latamChannels';
import {
  classifyHlsFailure,
  computeNextTransportAttempt,
  shouldTryAlternateStream,
} from './hlsDiagnostics';
import { selectSpatialTarget } from './spatialNav';
import { parseLocalBackup } from './storage';
import {
  createNativeTvController,
  detectNativeTvEngine,
  isValidNativeStreamUrl,
} from './tvNativePlayer';

test('urlSecurity blocks localhost, metadata, private IPv4/IPv6, and non-http schemes', () => {
  assert.equal(validateExternalUrl('http://127.0.0.1/test.m3u').valid, false);
  assert.equal(validateExternalUrl('http://localhost:3000/api').valid, false);
  assert.equal(validateExternalUrl('http://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateExternalUrl('http://10.0.0.5/stream.m3u8').valid, false);
  assert.equal(validateExternalUrl('http://192.168.1.20/list.m3u').valid, false);
  assert.equal(validateExternalUrl('http://[::1]/list.m3u').valid, false);
  assert.equal(validateExternalUrl('file:///etc/passwd').valid, false);
  assert.equal(validateExternalUrl('javascript:alert(1)').valid, false);

  assert.equal(isPrivateOrReservedIp('172.16.0.1'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  assert.equal(
    validateExternalUrl('https://live.france24.com/hls/live/master.m3u8').valid,
    true
  );
});

test('rewriteHlsManifest rewrites relative segments and URI attributes through HLS proxy', () => {
  const input = [
    '#EXTM3U',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aac",NAME="ES",URI="audio/es.m3u8"',
    '#EXTINF:6.0,',
    'seg_001.ts',
    'https://cdn.example.com/live/seg_002.ts',
  ].join('\n');

  const rewritten = rewriteHlsManifest(
    input,
    'https://cdn.example.com/live/master.m3u8',
    '/api/proxy/hls'
  );

  assert.ok(
    rewritten.includes(
      'URI="/api/proxy/hls?url=https%3A%2F%2Fcdn.example.com%2Flive%2Faudio%2Fes.m3u8"'
    )
  );
  assert.ok(
    rewritten.includes(
      '/api/proxy/hls?url=https%3A%2F%2Fcdn.example.com%2Flive%2Fseg_001.ts'
    )
  );
  assert.ok(
    rewritten.includes(
      '/api/proxy/hls?url=https%3A%2F%2Fcdn.example.com%2Flive%2Fseg_002.ts'
    )
  );
});

test('m3uParser extracts channels, regions, categories, and skips unsafe URLs', () => {
  const m3u = `#EXTM3U
#EXTINF:-1 tvg-id="c26.ar" tvg-country="AR" group-title="Noticias Argentina",Canal 26 Buenos Aires
https://example.org/c26.m3u8
#EXTINF:-1 tvg-id="sport.mx" group-title="Deportes México",Liga MX Abierta
https://example.org/sport.m3u8
#EXTINF:-1,Malicious Entry
javascript:alert(1)
`;

  const parsed = parseM3uPlaylist(m3u, 'src-1', 600);
  assert.equal(parsed.channels.length, 2);
  assert.equal(parsed.skipped, 1);
  assert.equal(parsed.channels[0].country, 'Argentina');
  assert.equal(parsed.channels[0].category, 'noticias');
  assert.equal(parsed.channels[0].number, 600);
  assert.equal(parsed.channels[1].country, 'México');
  assert.equal(parsed.channels[1].category, 'deportes');
});

test('xmltvParser parses timestamps with offsets and extracts programmes', () => {
  const ts = parseXmltvTimestamp('20261208180000 -0300');
  assert.equal(ts, Date.parse('2026-12-08T18:00:00-03:00'));

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<tv>
  <programme start="20261208180000 -0300" stop="20261208190000 -0300" channel="dw.es">
    <title>Noticiero &amp; Análisis</title>
    <sub-title>Edición Sur</sub-title>
    <desc>Resumen regional.</desc>
    <category>Noticias</category>
    <live/>
  </programme>
</tv>`;

  const result = parseXmltvGuide(xml);
  assert.equal(result.programs.length, 1);
  assert.equal(result.programs[0].title, 'Noticiero & Análisis');
  assert.equal(result.programs[0].isLive, true);
  assert.equal(result.programs[0].channelTvgId, 'dw.es');
});

test('epgEngine resolves current, next program, and progress percentage accurately', () => {
  const now = Date.parse('2026-12-08T18:30:00Z');
  const epg = generateBuiltinEpg(now);
  const current = getCurrentProgram(epg, 'dw.es', now);
  const next = getNextProgram(epg, 'dw.es', now);

  assert.ok(current, 'Expected an active program for dw.es');
  assert.ok(next, 'Expected an upcoming program for dw.es');
  assert.ok(next.startMs >= current.endMs);
  const progress = getProgramProgress(current, now);
  assert.ok(progress >= 0 && progress <= 100);
});

test('remoteControl normalizes Tizen, LG webOS, and Android TV keys, reorders favorites, and zaps', () => {
  assert.equal(mapKeyEventToRemoteAction({ key: 'Unidentified', keyCode: 10009 }), 'BACK');
  assert.equal(mapKeyEventToRemoteAction({ key: 'Unidentified', keyCode: 461 }), 'BACK');
  assert.equal(mapKeyEventToRemoteAction({ key: 'Unidentified', keyCode: 427 }), 'CHANNEL_UP');
  assert.equal(mapKeyEventToRemoteAction({ key: 'Unidentified', keyCode: 428 }), 'CHANNEL_DOWN');
  assert.equal(mapKeyEventToRemoteAction({ key: 'Unidentified', keyCode: 458 }), 'GUIDE');
  assert.equal(mapKeyEventToRemoteAction({ key: 'Unidentified', keyCode: 403 }), 'FAVORITE');
  assert.equal(mapKeyEventToRemoteAction({ key: 'ArrowRight' }), 'RIGHT');

  const reordered = reorderFavorites(['a', 'b', 'c'], 'c', 'up');
  assert.deepEqual(reordered, ['a', 'c', 'b']);

  const nextFav = getAdjacentChannel(
    BUILTIN_LATAM_CHANNELS,
    'dw-es',
    'next',
    ['dw-es', 'ar-canal26'],
    true
  );
  assert.equal(nextFav?.id, 'ar-canal26');
});

test('Puerto Rico local channels are detected in M3U parser and included in built-in catalog + EPG', () => {
  const prM3u = `#EXTM3U
#EXTINF:-1 tvg-id="WIPRTV61.pr@HD" group-title="General",WIPR-TV 6.1 (1080p)
https://streamwipr.pr/hls/stream/index.m3u8
#EXTINF:-1 tvg-id="WAPATV42.pr@HD" group-title="Sports",WAPA-TV 4.2 (720p)
https://wapa.hostless.app/WAPA-TV-4-2.m3u8
`;
  const parsed = parseM3uPlaylist(prM3u, 'src-pr', 700);
  assert.equal(parsed.channels.length, 2);
  assert.equal(parsed.channels[0].country, 'Puerto Rico');
  assert.equal(parsed.channels[0].category, 'noticias');
  assert.equal(parsed.channels[1].country, 'Puerto Rico');
  assert.equal(parsed.channels[1].category, 'deportes');

  const prBuiltins = BUILTIN_LATAM_CHANNELS.filter((c) => c.country === 'Puerto Rico');
  assert.ok(prBuiltins.length >= 5, 'Expected at least 5 built-in Puerto Rico channels');

  const now = Date.parse('2026-12-09T18:15:00Z');
  const epg = generateBuiltinEpg(now);
  assert.ok(getCurrentProgram(epg, 'WIPRTV61.pr@HD', now), 'Expected live EPG for WIPR');
  assert.ok(getCurrentProgram(epg, 'WAPATV42.pr@HD', now), 'Expected live EPG for WAPA Deportes');
});

test('hlsDiagnostics classifies geoblock, CORS, offline, and timeout errors accurately', () => {
  const geoViaProxy = classifyHlsFailure({
    errorType: 'network',
    httpStatus: 403,
    usingProxy: true,
  });
  assert.equal(geoViaProxy.code, 'GEOBLOCK');
  assert.equal(geoViaProxy.shouldAutoSwitchProxy, true);

  const geoDirect = classifyHlsFailure({
    errorType: 'network',
    httpStatus: 451,
    usingProxy: false,
  });
  assert.equal(geoDirect.code, 'GEOBLOCK');
  assert.equal(geoDirect.shouldAutoSwitchProxy, false);

  const corsDirect = classifyHlsFailure({
    errorType: 'network',
    httpStatus: 0,
    usingProxy: false,
  });
  assert.equal(corsDirect.code, 'CORS');
  assert.equal(corsDirect.shouldAutoSwitchProxy, true);

  const offline404 = classifyHlsFailure({
    errorType: 'network',
    httpStatus: 404,
    usingProxy: true,
  });
  assert.equal(offline404.code, 'OFFLINE');
  assert.equal(offline404.shouldAutoSwitchProxy, false);

  const timeout = classifyHlsFailure({
    errorType: 'timeout',
    details: 'startupTimeout',
    usingProxy: false,
  });
  assert.equal(timeout.code, 'TIMEOUT');
  assert.equal(timeout.shouldAutoSwitchProxy, true);
});

test('computeNextTransportAttempt switches at most once and never loops indefinitely', () => {
  // First failure on direct with CORS -> switches to proxy
  assert.deepEqual(computeNextTransportAttempt(false, false, true), {
    nextUseProxy: true,
    willSwitch: true,
  });
  // First failure on proxy with 403 -> switches to direct
  assert.deepEqual(computeNextTransportAttempt(true, false, true), {
    nextUseProxy: false,
    willSwitch: true,
  });
  // Already auto-switched once -> never switches again (terminates cleanly)
  assert.deepEqual(computeNextTransportAttempt(true, true, true), {
    nextUseProxy: true,
    willSwitch: false,
  });
  assert.deepEqual(computeNextTransportAttempt(false, true, true), {
    nextUseProxy: false,
    willSwitch: false,
  });
  // Non-recoverable 404 -> no switch
  assert.deepEqual(computeNextTransportAttempt(true, false, false), {
    nextUseProxy: true,
    willSwitch: false,
  });
});

test('urlSecurity blocks hex IPv4-mapped IPv6, expanded loopback, NAT64, sensitive ports, and unsafe manifest URIs', () => {
  // Node URL normalizes http://[::ffff:127.0.0.1]/ to ::ffff:7f00:1
  assert.equal(validateExternalUrl('http://[::ffff:127.0.0.1]/stream.m3u8').valid, false);
  assert.equal(validateExternalUrl('http://[::ffff:7f00:1]/stream.m3u8').valid, false);
  assert.equal(validateExternalUrl('http://[::ffff:169.254.169.254]/latest/meta-data').valid, false);
  assert.equal(validateExternalUrl('http://[::ffff:a9fe:a9fe]/latest/meta-data').valid, false);
  assert.equal(validateExternalUrl('http://[0:0:0:0:0:0:0:1]/test.m3u8').valid, false);
  assert.equal(validateExternalUrl('http://[64:ff9b::169.254.169.254]/test.m3u8').valid, false);
  assert.equal(validateExternalUrl('http://[fe80::1]/test.m3u8').valid, false);
  assert.equal(isPrivateOrReservedIp('::ffff:7f00:1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:a9fe:a9fe'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:8.8.8.8'), false);
  assert.equal(isPrivateOrReservedIp('2606:4700:4700::1111'), false);

  // Sensitive non-web ports blocked, standard broadcast ports permitted
  assert.equal(validateExternalUrl('http://example.com:6379/info').valid, false);
  assert.equal(validateExternalUrl('http://example.com:22/').valid, false);
  assert.equal(validateExternalUrl('https://example.com:8443/live/master.m3u8').valid, true);

  // Manifest rewrite drops internal/metadata URIs instead of proxying them
  const maliciousManifest = [
    '#EXTM3U',
    '#EXT-X-KEY:METHOD=AES-128,URI="http://169.254.169.254/latest/meta-data/"',
    'http://[::ffff:127.0.0.1]/secret.ts',
    'seg_safe.ts',
  ].join('\n');
  const rewritten = rewriteHlsManifest(
    maliciousManifest,
    'https://cdn.example.com/live/master.m3u8'
  );
  assert.equal(rewritten.includes('169.254.169.254'), false);
  assert.equal(rewritten.includes('7f00:1'), false);
  assert.ok(rewritten.includes('seg_safe.ts'));
});

test('parseLocalBackup sanitizes unsafe URLs, invalid CSS colors, and prototype keys', () => {
  const maliciousJson = JSON.stringify({
    version: 1,
    preferences: {
      favoriteIds: ['dw-es', 123, null],
      hiddenChannelIds: [],
      customStreamUrls: {
        __proto__: 'https://evil.example/a.m3u8',
        constructor: 'https://evil.example/b.m3u8',
        'dw-es': 'javascript:alert(1)',
        'ar-canal26': 'https://valid.example.com/live.m3u8',
      },
      volume: 99,
    },
    sources: [
      { id: 's1', type: 'm3u', name: 'Safe', origin: 'url', url: 'javascript:alert(1)', enabled: true, itemCount: 1, updatedAt: 1 },
    ],
    importedChannels: [
      { id: 'bad', name: 'Bad', streamUrl: 'javascript:alert(1)', accentHex: 'red; background:url(x)' },
      { id: 'good', name: 'Good', streamUrl: 'https://stream.example.org/ok.m3u8', accentHex: 'expression(alert(1))' },
    ],
  });

  const parsed = parseLocalBackup(maliciousJson);
  assert.ok(parsed);
  assert.equal(parsed.preferences.volume, 1);
  assert.deepEqual(parsed.preferences.favoriteIds, ['dw-es']);
  assert.equal(Object.keys(parsed.preferences.customStreamUrls).length, 1);
  assert.equal(parsed.preferences.customStreamUrls['ar-canal26'], 'https://valid.example.com/live.m3u8');
  assert.equal(parsed.sources[0].url, undefined);
  assert.equal(parsed.importedChannels.length, 1);
  assert.equal(parsed.importedChannels[0].id, 'good');
  assert.equal(parsed.importedChannels[0].accentHex, '#E11D48');
});

test('xmltvParser does not double-decode XML entities', () => {
  const xml = `<tv><programme start="20261208180000 +0000" stop="20261208190000 +0000" channel="dw.es"><title>A &amp;lt; B &amp; C</title></programme></tv>`;
  const parsed = parseXmltvGuide(xml);
  assert.equal(parsed.programs.length, 1);
  assert.equal(parsed.programs[0].title, 'A &lt; B & C');
});

test('tvNativePlayer detects Tizen AVPlay and Android ExoPlayer bridges and validates URLs strictly', () => {
  assert.equal(detectNativeTvEngine({}), null);
  assert.equal(isValidNativeStreamUrl('https://stream.example.org/live.m3u8'), true);
  assert.equal(isValidNativeStreamUrl('javascript:alert(1)'), false);
  assert.equal(isValidNativeStreamUrl('file:///etc/passwd'), false);
  assert.equal(isValidNativeStreamUrl('https://user:pass@example.org/live.m3u8'), false);

  // Mock Samsung Tizen AVPlay lifecycle
  const tizenCalls: string[] = [];
  const tizenHost = {
    webapis: {
      avplay: {
        open: (url: string) => tizenCalls.push(`open:${url}`),
        close: () => tizenCalls.push('close'),
        stop: () => tizenCalls.push('stop'),
        play: () => tizenCalls.push('play'),
        pause: () => tizenCalls.push('pause'),
        prepareAsync: (ok: () => void) => {
          tizenCalls.push('prepareAsync');
          ok();
        },
        setDisplayRect: (x: number, y: number, w: number, h: number) =>
          tizenCalls.push(`rect:${x},${y},${w},${h}`),
        setListener: () => tizenCalls.push('setListener'),
        getState: () => 'PLAYING',
      },
    },
  };
  assert.equal(detectNativeTvEngine(tizenHost), 'tizen-avplay');

  let playingFired = false;
  let errorFired = false;
  const tizenCtrl = createNativeTvController(
    'tizen-avplay',
    {
      onPlaying: () => {
        playingFired = true;
      },
      onError: () => {
        errorFired = true;
      },
    },
    tizenHost
  );
  assert.ok(tizenCtrl);
  assert.equal(
    tizenCtrl.playUrl('javascript:alert(1)', 'Bad', { x: 0, y: 0, width: 1920, height: 1080 }),
    false
  );
  assert.equal(errorFired, true);

  assert.equal(
    tizenCtrl.playUrl('https://cdn.example.org/pr.m3u8', 'WIPR', { x: 10, y: 20, width: 640, height: 360 }),
    true
  );
  assert.equal(playingFired, true);
  assert.ok(tizenCalls.includes('open:https://cdn.example.org/pr.m3u8'));
  assert.ok(tizenCalls.includes('rect:10,20,640,360'));
  assert.ok(tizenCalls.includes('play'));
  tizenCtrl.destroy();
  assert.ok(tizenCalls.includes('stop'));

  // Mock Android TV ExoPlayer JS bridge lifecycle
  const androidCalls: string[] = [];
  const androidHost: {
    AireTvAndroid: {
      playStream: (url: string, title: string) => void;
      pause: () => void;
      resume: () => void;
      stop: () => void;
      setMuted: (m: boolean) => void;
      setVolume: (v: number) => void;
      setVideoBounds: (x: number, y: number, w: number, h: number) => void;
    };
    __airetvNativeEvent?: (event: string, payload?: string) => void;
  } = {
    AireTvAndroid: {
      playStream: (url, title) => androidCalls.push(`play:${url}:${title}`),
      pause: () => androidCalls.push('pause'),
      resume: () => androidCalls.push('resume'),
      stop: () => androidCalls.push('stop'),
      setMuted: (m) => androidCalls.push(`mute:${m}`),
      setVolume: (v) => androidCalls.push(`vol:${v}`),
      setVideoBounds: (x, y, w, h) => androidCalls.push(`bounds:${x},${y},${w},${h}`),
    },
  };
  assert.equal(detectNativeTvEngine(androidHost), 'android-exoplayer');

  let androidHeight = 0;
  const androidCtrl = createNativeTvController(
    'android-exoplayer',
    {
      onPlaying: (h) => {
        androidHeight = h ?? 0;
      },
    },
    androidHost
  );
  assert.ok(androidCtrl);
  assert.equal(
    androidCtrl.playUrl('https://cdn.example.org/live.m3u8', 'Canal Local', {
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
    }),
    true
  );
  androidHost.__airetvNativeEvent?.('playing', '720');
  assert.equal(androidHeight, 720);
  assert.ok(androidCalls.includes('play:https://cdn.example.org/live.m3u8:Canal Local'));
  androidCtrl.destroy();
  assert.equal(androidHost.__airetvNativeEvent, undefined);
});

test('build-smarttv lowers Tailwind v4 CSS and module HTML for Tizen 5.5 Chromium 69', async () => {
  const mod = (await import('../../scripts/build-smarttv.mjs')) as {
    unwrapCascadeLayers: (css: string) => string;
    lowerCssForSmartTv: (css: string) => string;
    transformSmartTvHtml: (html: string, cssHref?: string) => string;
  };

  const sampleCss = `
    @layer theme, base, utilities;
    @layer theme { :root { --color-white: #ffffff; --color-bg: oklch(0.2 0.02 250); } }
    @layer utilities {
      @supports (color: color-mix(in lab, red, red)) {
        .bg-glass { background-color: color-mix(in oklab, var(--color-white) 25%, transparent); }
      }
      .overlay { inset: 0; }
    }
  `;
  const lowered = mod.lowerCssForSmartTv(sampleCss);
  assert.equal(/@layer\b/.test(lowered), false, 'Should strip all @layer rules');
  assert.equal(/oklch\(/.test(lowered), false, 'Should convert oklch() to rgb/hex');
  assert.equal(/color-mix\(/.test(lowered), false, 'Should resolve color-mix() and unwrap @supports');
  assert.ok(
    lowered.includes('#ffffff40') ||
      lowered.includes('rgba(255,255,255,.25)') ||
      lowered.includes('rgba(255, 255, 255, 0.25)')
  );
  assert.ok(lowered.includes('top:0') && lowered.includes('bottom:0'));

  const sampleHtml = `<!doctype html><html><head><link rel="icon" href="/icon.svg"><script type="module" crossorigin src="./assets/index-abc.js"></script><link rel="stylesheet" crossorigin href="./assets/index-abc.css"></head><body><div id="root"></div></body></html>`;
  const tvHtml = mod.transformSmartTvHtml(sampleHtml);
  assert.equal(/type=["']module["']/.test(tvHtml), false);
  assert.equal(/crossorigin/.test(tvHtml), false);
  assert.ok(tvHtml.includes('href="./icon.svg"'));
  assert.ok(tvHtml.includes('$WEBAPIS/webapis/webapis.js'));
  assert.ok(tvHtml.includes('./assets/tv-polyfills.js'));
  assert.ok(tvHtml.includes('./assets/airetv-tv.js'));

  // Tizen 5.5 Chromium 69 sends Unidentified/empty key with numeric keyCodes
  assert.equal(mapKeyEventToRemoteAction({ key: 'Unidentified', keyCode: 37 }), 'LEFT');
  assert.equal(mapKeyEventToRemoteAction({ key: '', keyCode: 38 }), 'UP');
  assert.equal(mapKeyEventToRemoteAction({ key: 'Unidentified', keyCode: 39 }), 'RIGHT');
  assert.equal(mapKeyEventToRemoteAction({ key: '', keyCode: 40 }), 'DOWN');
  assert.equal(mapKeyEventToRemoteAction({ key: 'Unidentified', keyCode: 13 }), 'SELECT');
  assert.equal(mapKeyEventToRemoteAction({ key: 'Unidentified', keyCode: 10073 }), 'YELLOW');
});

test('hlsDiagnostics classifies HTTP 503 off-air signals clearly and triggers 1-hop alternate mirror failover', () => {
  const diag503 = classifyHlsFailure({
    errorType: 'network',
    httpStatus: 503,
    usingProxy: false,
  });
  assert.equal(diag503.code, 'OFFLINE');
  assert.ok(diag503.label.includes('503'));
  assert.equal(diag503.shouldAutoSwitchProxy, false);

  // Alternate mirror tried at most once on 503/OFFLINE, never looped
  assert.equal(shouldTryAlternateStream(true, false, diag503), true);
  assert.equal(shouldTryAlternateStream(true, true, diag503), false);
  assert.equal(shouldTryAlternateStream(false, false, diag503), false);

  // Verify WAPA channels have alternate mirror URLs configured
  const wapa41 = BUILTIN_LATAM_CHANNELS.find((c) => c.id === 'pr-wapa-41');
  const wapa42 = BUILTIN_LATAM_CHANNELS.find((c) => c.id === 'pr-wapa-deportes');
  assert.ok(wapa41?.alternateStreamUrl?.startsWith('https://'));
  assert.ok(wapa42?.alternateStreamUrl?.startsWith('https://'));
});

test('selectSpatialTarget prefers aligned neighbors in pass 1 and falls back to wide targets in pass 2 without dead ends', () => {
  const osdChBtn = { left: 260, top: 820, right: 340, bottom: 862, width: 80, height: 42 };
  const osdPauseBtn = { left: 350, top: 820, right: 440, bottom: 862, width: 90, height: 42 };
  const navRailTop = { left: 12, top: 120, right: 72, bottom: 164, width: 60, height: 44 };
  const navRailBottom = { left: 12, top: 340, right: 72, bottom: 384, width: 60, height: 44 };

  // Pass 1: pressing RIGHT from CH+ hits aligned Pause button
  assert.equal(
    selectSpatialTarget(
      osdChBtn,
      [
        { item: 'pause', rect: osdPauseBtn },
        { item: 'navTop', rect: navRailTop },
        { item: 'navBottom', rect: navRailBottom },
      ],
      'RIGHT'
    ),
    'pause'
  );

  // Pass 2: pressing LEFT from bottom OSD jumps cleanly to the nearest left nav rail item even when vertically offset
  assert.equal(
    selectSpatialTarget(
      osdChBtn,
      [
        { item: 'pause', rect: osdPauseBtn },
        { item: 'navTop', rect: navRailTop },
        { item: 'navBottom', rect: navRailBottom },
      ],
      'LEFT'
    ),
    'navBottom'
  );
});

test('resolveEpgChannelActivation previews on first press and opens fullscreen on second press', () => {
  assert.deepEqual(resolveEpgChannelActivation('france24-es', 'dw-es'), {
    goFullscreen: false,
  });
  assert.deepEqual(resolveEpgChannelActivation('france24-es', 'france24-es'), {
    goFullscreen: true,
  });
});



