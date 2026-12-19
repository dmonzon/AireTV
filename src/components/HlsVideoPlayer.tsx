import Hls from 'hls.js';
import {
  AlertTriangle,
  EyeOff,
  Radio,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import type { Channel, HlsQualityLevel, StreamStatus } from '../types/tv';
import {
  classifyHlsFailure,
  computeNextTransportAttempt,
  shouldTryAlternateStream,
  type HlsFailureDiagnosis,
} from '../utils/hlsDiagnostics';
import { focusPreferredInScope } from '../utils/spatialNav';
import {
  createNativeTvController,
  detectNativeTvEngine,
  ensureTizenWebApisLoaded,
  type NativePlayerController,
  type TvPlaybackEngine,
} from '../utils/tvNativePlayer';

const BACKDROPS = {
  noticias: './src/assets/images/backdrop_broadcast_news_1796775667004.jpg',
  deportes: './src/assets/images/backdrop_stadium_sports_1796775668876.jpg',
  regional: './src/assets/images/backdrop_latam_regional_1796775667568.jpg',
};

const STARTUP_WATCHDOG_MS = 8500;

export interface HlsPlayerTelemetry {
  status: StreamStatus;
  engine: TvPlaybackEngine;
  levels: HlsQualityLevel[];
  activeLevelIndex: number;
  currentHeight: number | null;
  currentBitrateKbps: number | null;
  usingProxy: boolean;
  usingFallback: boolean;
  errorMessage: string | null;
  diagnosisLabel: string | null;
}

interface HlsVideoPlayerProps {
  channel: Channel;
  muted: boolean;
  volume: number;
  paused: boolean;
  selectedQualityIndex: number; // -1 = Auto
  useProxyOverride: boolean;
  retryNonce: number;
  useFallbackStream: boolean;
  isPip: boolean;
  onTelemetryChange: (telemetry: HlsPlayerTelemetry) => void;
  onRetry: () => void;
  onToggleProxy: () => void;
  onUseFallbackStream: () => void;
  onNextChannel: () => void;
  onHideChannel: (channelId: string) => void;
}

export const HlsVideoPlayer: React.FC<HlsVideoPlayerProps> = ({
  channel,
  muted,
  volume,
  paused,
  selectedQualityIndex,
  useProxyOverride,
  retryNonce,
  useFallbackStream,
  isPip,
  onTelemetryChange,
  onRetry,
  onToggleProxy,
  onUseFallbackStream,
  onNextChannel,
  onHideChannel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const nativeCtrlRef = useRef<NativePlayerController | null>(null);
  const onTelemetryRef = useRef(onTelemetryChange);
  onTelemetryRef.current = onTelemetryChange;

  const [nativeEngine, setNativeEngine] = useState<'tizen-avplay' | 'android-exoplayer' | null>(() =>
    detectNativeTvEngine()
  );
  const [localStatus, setLocalStatus] = useState<StreamStatus>('loading');
  const [statusHint, setStatusHint] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState<HlsFailureDiagnosis | null>(null);
  const [hasRenderedVideo, setHasRenderedVideo] = useState(false);

  // On Samsung Tizen TVs, load $WEBAPIS dynamically without causing 404s on web browsers
  useEffect(() => {
    if (nativeEngine) return;
    let active = true;
    void ensureTizenWebApisLoaded().then((ready) => {
      if (active && ready) {
        setNativeEngine(detectNativeTvEngine());
      }
    });
    return () => {
      active = false;
    };
  }, [nativeEngine]);

  // Automatic 1-hop Direct <-> Proxy failover state, reset whenever channel/override/retry changes
  const [autoProxyMode, setAutoProxyMode] = useState<{
    key: string;
    useProxy: boolean;
    switched: boolean;
  }>({
    key: `${channel.id}:${useProxyOverride}:${retryNonce}:${useFallbackStream}:${channel.streamUrl}`,
    useProxy: useProxyOverride,
    switched: false,
  });

  const hasServerProxy =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:');

  const [nativeFallbackKey, setNativeFallbackKey] = useState<string | null>(null);
  const [alternateStreamKey, setAlternateStreamKey] = useState<string | null>(null);

  const sessionKey = `${channel.id}:${useProxyOverride}:${retryNonce}:${useFallbackStream}:${channel.streamUrl}`;
  const hasAlternateStream = Boolean(
    !useFallbackStream &&
      channel.alternateStreamUrl &&
      channel.alternateStreamUrl !== channel.streamUrl
  );
  const usingAlternateStream =
    hasAlternateStream && alternateStreamKey === sessionKey;

  const activeNativeEngine =
    nativeEngine && nativeFallbackKey !== sessionKey ? nativeEngine : null;

  useEffect(() => {
    setAutoProxyMode({
      key: sessionKey,
      useProxy: hasServerProxy ? useProxyOverride : false,
      switched: false,
    });
  }, [hasServerProxy, sessionKey, useProxyOverride]);

  const effectiveUseProxy =
    !hasServerProxy || useFallbackStream
      ? false
      : autoProxyMode.key === sessionKey
        ? autoProxyMode.useProxy
        : useProxyOverride;

  const hasAutoSwitched =
    autoProxyMode.key === sessionKey ? autoProxyMode.switched : false;

  const rawSourceUrl =
    useFallbackStream && channel.fallbackStreamUrl
      ? channel.fallbackStreamUrl
      : usingAlternateStream && channel.alternateStreamUrl
        ? channel.alternateStreamUrl
        : channel.streamUrl;

  const effectiveUrl = effectiveUseProxy
    ? `/api/proxy/hls?url=${encodeURIComponent(rawSourceUrl)}`
    : rawSourceUrl;

  const backdropSrc =
    channel.category === 'deportes'
      ? BACKDROPS.deportes
      : channel.category === 'noticias'
        ? BACKDROPS.noticias
        : BACKDROPS.regional;

  // Apply mute / volume / play-pause without tearing down HLS or Native TV instance
  useEffect(() => {
    if (nativeCtrlRef.current) {
      nativeCtrlRef.current.setAudio(muted, volume);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted;
    video.volume = Math.max(0, Math.min(1, volume));
  }, [muted, volume]);

  useEffect(() => {
    if (nativeCtrlRef.current) {
      nativeCtrlRef.current.setPaused(paused);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    if (paused) {
      video.pause();
    } else if (hasRenderedVideo) {
      video.play().catch(() => {});
    }
  }, [paused, hasRenderedVideo]);

  // Apply manual or automatic ABR level selection dynamically
  useEffect(() => {
    const hls = hlsRef.current;
    if (!hls) return;
    hls.currentLevel = selectedQualityIndex;
  }, [selectedQualityIndex]);

  // Keep native TV video bounds synchronized (Fullscreen vs EPG Picture-in-Picture)
  useEffect(() => {
    if (!nativeEngine) return;
    const container = containerRef.current;
    if (!container) return;

    const syncBounds = () => {
      const ctrl = nativeCtrlRef.current;
      if (!ctrl) return;
      const rect = container.getBoundingClientRect();
      ctrl.setRect({
        x: rect.left,
        y: rect.top,
        width: rect.width || window.innerWidth,
        height: rect.height || window.innerHeight,
      });
    };

    syncBounds();
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncBounds) : null;
    observer?.observe(container);
    window.addEventListener('resize', syncBounds);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', syncBounds);
    };
  }, [nativeEngine, isPip]);

  // Mount & manage playback lifecycle (Native TV Engine first, Web HLS.js fallback)
  useEffect(() => {
    // 1. Native Smart TV Engine (Samsung Tizen AVPlay or Android TV Media3 ExoPlayer)
    // Connects directly from the TV's home network with zero browser CORS restrictions.
    if (activeNativeEngine) {
      let cancelled = false;
      let rendered = false;
      let watchdogTimer: number | null = null;

      const clearWatchdog = () => {
        if (watchdogTimer !== null) {
          window.clearTimeout(watchdogTimer);
          watchdogTimer = null;
        }
      };

      const emitNative = (
        status: StreamStatus,
        opts?: { height?: number | null; diag?: HlsFailureDiagnosis | null }
      ) => {
        if (cancelled) return;
        setLocalStatus(status);
        if (opts?.diag !== undefined) setDiagnosis(opts.diag);
        onTelemetryRef.current({
          status,
          engine: activeNativeEngine,
          levels: [{ index: -1, label: 'Auto (Nativo TV)', height: 0, bitrateKbps: 0 }],
          activeLevelIndex: -1,
          currentHeight: opts?.height ?? null,
          currentBitrateKbps: null,
          usingProxy: false,
          usingFallback: useFallbackStream,
          errorMessage: opts?.diag?.detail ?? null,
          diagnosisLabel: opts?.diag?.label ?? null,
        });
      };

      setDiagnosis(null);
      setHasRenderedVideo(false);
      setStatusHint(
        activeNativeEngine === 'tizen-avplay'
          ? 'Conectando vía Samsung Tizen AVPlay…'
          : 'Conectando vía Android TV ExoPlayer…'
      );
      emitNative('loading', { diag: null });

      watchdogTimer = window.setTimeout(() => {
        if (cancelled || rendered) return;
        if (activeNativeEngine === 'tizen-avplay' && Hls.isSupported()) {
          setNativeFallbackKey(sessionKey);
          return;
        }
        const diag = classifyHlsFailure({
          errorType: 'timeout',
          details: 'startupTimeout',
          usingProxy: false,
        });
        emitNative('error', { diag });
      }, STARTUP_WATCHDOG_MS);

      const ctrl = createNativeTvController(activeNativeEngine, {
        onLoading: () => emitNative('loading', { diag: null }),
        onBuffering: () => {
          if (rendered) emitNative('buffering');
        },
        onPlaying: (height) => {
          rendered = true;
          clearWatchdog();
          setHasRenderedVideo(true);
          setStatusHint(null);
          emitNative('playing', { height: height ?? 1080, diag: null });
        },
        onError: (_code, message) => {
          clearWatchdog();
          // Try alternate mirror URL first if available on native TV player
          if (hasAlternateStream && !usingAlternateStream && !rendered) {
            setStatusHint('Servidor principal fuera de aire · probando enlace alterno…');
            setAlternateStreamKey(sessionKey);
            return;
          }
          // If Tizen AVPlay rejects a regional HLS playlist, automatically try hls.js once
          if (activeNativeEngine === 'tizen-avplay' && !rendered && Hls.isSupported()) {
            setNativeFallbackKey(sessionKey);
            return;
          }
          emitNative('error', {
            diag: {
              code: 'OFFLINE',
              label:
                activeNativeEngine === 'tizen-avplay'
                  ? 'Error en Tizen AVPlay'
                  : 'Error en Android TV ExoPlayer',
              detail: message,
              shouldAutoSwitchProxy: false,
            },
          });
        },
      });

      nativeCtrlRef.current = ctrl;
      if (ctrl) {
        const rect = containerRef.current?.getBoundingClientRect();
        ctrl.setAudio(muted, volume);
        ctrl.playUrl(rawSourceUrl, channel.name, {
          x: rect?.left ?? 0,
          y: rect?.top ?? 0,
          width: rect?.width || window.innerWidth,
          height: rect?.height || window.innerHeight,
        });
      }

      return () => {
        cancelled = true;
        clearWatchdog();
        ctrl?.destroy();
        nativeCtrlRef.current = null;
      };
    }

    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    let rendered = false;
    let mediaRecoveries = 0;
    let watchdogTimer: number | null = null;

    setLocalStatus('loading');
    setDiagnosis(null);
    setHasRenderedVideo(false);
    setStatusHint(
      usingAlternateStream
        ? 'Servidor principal fuera de aire · probando enlace alterno…'
        : hasAutoSwitched
          ? effectiveUseProxy
            ? 'Alternando a proxy de servidor…'
            : 'Alternando a conexión directa desde tu red…'
          : null
    );

    let currentLevels: HlsQualityLevel[] = [
      { index: -1, label: 'Auto (ABR)', height: 0, bitrateKbps: 0 },
    ];
    let currentHeight: number | null = null;
    let currentBitrateKbps: number | null = null;
    let activeLevelIndex = -1;

    const clearWatchdog = () => {
      if (watchdogTimer !== null) {
        window.clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
    };

    const emit = (
      partial: Partial<HlsPlayerTelemetry> & {
        status: StreamStatus;
        diagnosisObj?: HlsFailureDiagnosis | null;
      }
    ) => {
      if (cancelled) return;
      setLocalStatus(partial.status);
      if (partial.diagnosisObj !== undefined) {
        setDiagnosis(partial.diagnosisObj);
      }
      onTelemetryRef.current({
        status: partial.status,
        engine: Hls.isSupported() ? 'hls-js' : 'native-hls',
        levels: partial.levels ?? currentLevels,
        activeLevelIndex: partial.activeLevelIndex ?? activeLevelIndex,
        currentHeight: partial.currentHeight ?? currentHeight,
        currentBitrateKbps: partial.currentBitrateKbps ?? currentBitrateKbps,
        usingProxy: effectiveUseProxy,
        usingFallback: useFallbackStream,
        errorMessage: partial.errorMessage ?? partial.diagnosisObj?.detail ?? null,
        diagnosisLabel: partial.diagnosisObj?.label ?? null,
      });
    };

    const failOrFailover = (diag: HlsFailureDiagnosis) => {
      if (cancelled) return;
      clearWatchdog();

      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }

      // Try alternate mirror stream URL once before surfacing an OFFLINE / 503 / TIMEOUT error
      if (shouldTryAlternateStream(hasAlternateStream, usingAlternateStream, diag)) {
        setStatusHint('Servidor principal fuera de aire · probando enlace alterno…');
        emit({
          status: 'reconnecting',
          errorMessage: null,
          diagnosisObj: null,
        });
        setAlternateStreamKey(sessionKey);
        return;
      }

      if (hasServerProxy && !useFallbackStream) {
        const nextAttempt = computeNextTransportAttempt(
          effectiveUseProxy,
          hasAutoSwitched,
          diag.shouldAutoSwitchProxy
        );
        if (nextAttempt.willSwitch) {
          setStatusHint(
            nextAttempt.nextUseProxy
              ? 'Conexión directa bloqueada · probando con proxy…'
              : 'Proxy rechazado por la emisora · probando conexión directa…'
          );
          emit({
            status: 'reconnecting',
            errorMessage: null,
            diagnosisObj: null,
          });
          setAutoProxyMode({
            key: sessionKey,
            useProxy: nextAttempt.nextUseProxy,
            switched: true,
          });
          return;
        }
      }

      emit({
        status: 'error',
        errorMessage: diag.detail,
        diagnosisObj: diag,
      });
    };

    const armWatchdog = () => {
      clearWatchdog();
      watchdogTimer = window.setTimeout(() => {
        if (cancelled || rendered) return;
        const diag = classifyHlsFailure({
          errorType: 'timeout',
          details: 'startupTimeout',
          usingProxy: effectiveUseProxy,
        });
        failOrFailover(diag);
      }, STARTUP_WATCHDOG_MS);
    };

    emit({ status: 'loading', errorMessage: null, diagnosisObj: null });
    armWatchdog();

    const handlePlaying = () => {
      if (cancelled) return;
      rendered = true;
      clearWatchdog();
      setHasRenderedVideo(true);
      setStatusHint(null);
      emit({
        status: 'playing',
        currentHeight: currentHeight ?? (video.videoHeight || null),
        errorMessage: null,
        diagnosisObj: null,
      });
    };

    const handleWaiting = () => {
      if (cancelled || !rendered) return;
      emit({
        status: 'buffering',
        errorMessage: null,
      });
    };

    video.addEventListener('playing', handlePlaying);
    video.addEventListener('waiting', handleWaiting);

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        // Disabled by default for high stability on Wowza / Streamlock / regional FTA servers
        lowLatencyMode: false,
        backBufferLength: 30,
        maxBufferLength: 24,
        maxMaxBufferLength: 45,
        manifestLoadingTimeOut: 7000,
        manifestLoadingMaxRetry: 1,
        levelLoadingTimeOut: 7000,
        levelLoadingMaxRetry: 1,
        fragLoadingTimeOut: 8000,
        fragLoadingMaxRetry: 2,
      });

      hlsRef.current = hls;
      hls.loadSource(effectiveUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        if (cancelled) return;
        const parsedLevels: HlsQualityLevel[] = [
          { index: -1, label: 'Auto (ABR)', height: 0, bitrateKbps: 0 },
          ...data.levels
            .map((lvl, idx) => ({
              index: idx,
              label: lvl.height ? `${lvl.height}p` : `Nivel ${idx + 1}`,
              height: lvl.height || 0,
              bitrateKbps: Math.round((lvl.bitrate || 0) / 1000),
            }))
            .sort((a, b) => b.height - a.height),
        ];
        currentLevels = parsedLevels;

        if (selectedQualityIndex >= 0 && selectedQualityIndex < data.levels.length) {
          hls.currentLevel = selectedQualityIndex;
        }

        emit({
          status: 'loading',
          levels: currentLevels,
          activeLevelIndex: hls.currentLevel,
          errorMessage: null,
        });

        video.play().catch(() => {
          video.muted = true;
          video.play().catch(() => {});
        });
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        if (cancelled) return;
        activeLevelIndex = data.level;
        const lvl = hls.levels[data.level];
        if (lvl) {
          currentHeight = lvl.height || null;
          currentBitrateKbps = lvl.bitrate ? Math.round(lvl.bitrate / 1000) : null;
        }
        emit({
          status: rendered && !video.paused ? 'playing' : 'loading',
          activeLevelIndex,
          currentHeight,
          currentBitrateKbps,
          errorMessage: null,
        });
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (cancelled || !data.fatal) return;

        // Recover once on media decode errors after playback started
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveries < 1) {
          mediaRecoveries += 1;
          setStatusHint('Recuperando decodificación de video…');
          emit({ status: 'reconnecting', errorMessage: null });
          armWatchdog();
          hls.recoverMediaError();
          return;
        }

        // For fatal network / manifest / timeout errors, NEVER hang on hls.startLoad():
        // diagnose exact HTTP status and run deterministic 1-hop failover or clean error card.
        const httpStatus =
          typeof data.response?.code === 'number' ? data.response.code : 0;
        const diag = classifyHlsFailure({
          errorType:
            data.type === Hls.ErrorTypes.NETWORK_ERROR
              ? 'network'
              : data.type === Hls.ErrorTypes.MEDIA_ERROR
                ? 'media'
                : 'other',
          details: data.details,
          httpStatus,
          usingProxy: effectiveUseProxy,
        });

        failOrFailover(diag);
      });

      return () => {
        cancelled = true;
        clearWatchdog();
        video.removeEventListener('playing', handlePlaying);
        video.removeEventListener('waiting', handleWaiting);
        hls.destroy();
        hlsRef.current = null;
      };
    }

    // Native HLS fallback (Safari / WebKit / Tizen AVPlay compatible video tag)
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = effectiveUrl;
      const handleLoadedMetadata = () => {
        video.play().catch(() => {
          video.muted = true;
          video.play().catch(() => {});
        });
      };
      const handleNativeError = () => {
        const diag = classifyHlsFailure({
          errorType: 'network',
          httpStatus: 0,
          usingProxy: effectiveUseProxy,
        });
        failOrFailover(diag);
      };
      video.addEventListener('loadedmetadata', handleLoadedMetadata);
      video.addEventListener('error', handleNativeError);

      return () => {
        cancelled = true;
        clearWatchdog();
        video.removeEventListener('playing', handlePlaying);
        video.removeEventListener('waiting', handleWaiting);
        video.removeEventListener('loadedmetadata', handleLoadedMetadata);
        video.removeEventListener('error', handleNativeError);
        video.removeAttribute('src');
        video.load();
      };
    }

    clearWatchdog();
    emit({
      status: 'error',
      diagnosisObj: {
        code: 'MEDIA',
        label: 'Reproductor HLS no compatible',
        detail: 'Este navegador no soporta reproducción HLS adaptativa.',
        shouldAutoSwitchProxy: false,
      },
    });

    return () => {
      cancelled = true;
      clearWatchdog();
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('waiting', handleWaiting);
    };
  }, [
    activeNativeEngine,
    channel.id,
    channel.name,
    effectiveUrl,
    effectiveUseProxy,
    hasAlternateStream,
    hasAutoSwitched,
    hasServerProxy,
    rawSourceUrl,
    sessionKey,
    useFallbackStream,
    usingAlternateStream,
  ]);

  // Auto-focus primary error recovery button on TV when an error card appears in fullscreen Live TV
  useEffect(() => {
    if (localStatus !== 'error' || isPip) return;
    const id = window.setTimeout(() => {
      // Only move focus if no higher-priority overlay (like Channel Drawer) is open
      const drawerDialog = document.querySelector<HTMLElement>(
        '[role="dialog"][data-tv-focus-scope="active"]'
      );
      if (!drawerDialog) {
        focusPreferredInScope('[data-tv-error-primary="true"]');
      }
    }, 60);
    return () => window.clearTimeout(id);
  }, [localStatus, isPip, channel.id]);

  const isNativeVideoVisible = Boolean(
    activeNativeEngine && hasRenderedVideo && localStatus === 'playing'
  );

  return (
    <div
      ref={containerRef}
      data-testid="hls-player-surface"
      data-stream-status={localStatus}
      data-playback-engine={activeNativeEngine ?? (Hls.isSupported() ? 'hls-js' : 'native-hls')}
      className={`relative w-full h-full overflow-hidden select-none ${
        isNativeVideoVisible ? 'bg-transparent' : 'bg-[#0A0E14]'
      }`}
    >
      {/* Broadcast studio backdrop shown cleanly while stream connects or recovers */}
      <img
        src={backdropSrc}
        alt={`Fondo de emisión para ${channel.name}`}
        referrerPolicy="no-referrer"
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
          hasRenderedVideo && localStatus === 'playing' ? 'opacity-0' : 'opacity-45'
        }`}
      />
      <div
        className={`absolute inset-0 bg-gradient-to-t from-[#0A0E14] via-[#0A0E14]/55 to-[#0A0E14]/35 transition-opacity duration-500 ${
          hasRenderedVideo && localStatus === 'playing'
            ? 'opacity-0 pointer-events-none'
            : 'opacity-100'
        }`}
      />

      {/* Samsung Tizen AVPlay hardware video hole-punch surface */}
      {activeNativeEngine === 'tizen-avplay' ? (
        <object
          id="av-player"
          type="application/avplayer"
          aria-label={`Reproductor nativo Tizen para ${channel.name}`}
          className="relative z-10 w-full h-full bg-transparent"
        />
      ) : activeNativeEngine === 'android-exoplayer' ? (
        /* Android TV ExoPlayer renders hardware video behind this transparent WebView */
        <div
          aria-label={`Superficie transparente Android TV ExoPlayer para ${channel.name}`}
          className="relative z-10 w-full h-full bg-transparent"
        />
      ) : (
        /* Native browser video surface driven by hls.js */
        <video
          ref={videoRef}
          playsInline
          autoPlay
          muted={muted}
          className={`relative z-10 w-full h-full object-contain bg-transparent transition-opacity duration-300 ${
            hasRenderedVideo ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Loading / Failover overlay */}
      {(localStatus === 'loading' ||
        localStatus === 'buffering' ||
        localStatus === 'reconnecting') && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center pointer-events-none">
          <div className="flex items-center gap-3 px-5 py-3 bg-[#131A24]/92 border border-[#263244] rounded-xl backdrop-blur-sm">
            <RefreshCw className="w-5 h-5 text-[#E11D48] animate-spin shrink-0" />
            <div className="text-left">
              <p className="text-sm font-semibold text-white whitespace-nowrap">
                {statusHint
                  ? statusHint
                  : localStatus === 'reconnecting'
                    ? 'Reconectando señal HLS…'
                    : localStatus === 'buffering'
                      ? 'Ajustando búfer adaptativo…'
                      : `Sintonizando ${channel.name}…`}
              </p>
              {!isPip && (
                <p className="text-xs text-slate-400">
                  Canal {channel.number} · {channel.country} ·{' '}
                  {effectiveUseProxy ? 'Proxy servidor' : 'Conexión directa'}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Diagnostic Error Recovery Overlay */}
      {localStatus === 'error' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-6">
          <div
            role="alert"
            className="w-full max-w-[740px] bg-[#131A24]/95 border border-[#263244] rounded-xl p-6 text-left"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-slate-400 font-mono tabular-nums">
                  Canal {channel.number} · {channel.country} ·{' '}
                  <span className="text-amber-300 font-sans font-medium">
                    {diagnosis?.label ?? 'Señal no disponible'}
                  </span>
                </p>
                <h3 className="text-lg font-semibold text-white mt-1">
                  {channel.name}
                </h3>
                {!isPip && (
                  <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                    {diagnosis?.detail}
                  </p>
                )}
              </div>
            </div>

            {!isPip && (
              <div className="flex flex-wrap items-center gap-2 mt-5">
                {diagnosis?.code === 'OFFLINE' ? (
                  <>
                    <button
                      type="button"
                      data-tv-error-primary="true"
                      onClick={onNextChannel}
                      className="tv-focusable inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold whitespace-nowrap shrink-0"
                    >
                      Siguiente canal
                    </button>
                    <button
                      type="button"
                      onClick={onRetry}
                      className="tv-focusable inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-slate-100 text-sm font-medium whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Reintentar
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      data-tv-error-primary="true"
                      onClick={onRetry}
                      className="tv-focusable inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Reintentar
                    </button>
                    <button
                      type="button"
                      onClick={onNextChannel}
                      className="tv-focusable px-3.5 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-slate-100 text-sm font-medium whitespace-nowrap shrink-0"
                    >
                      Siguiente canal
                    </button>
                  </>
                )}
                {hasServerProxy && (
                  <button
                    type="button"
                    onClick={onToggleProxy}
                    className="tv-focusable inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-slate-100 text-sm font-medium whitespace-nowrap shrink-0"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {effectiveUseProxy ? 'Probar conexión directa' : 'Usar proxy servidor'}
                  </button>
                )}
                {channel.fallbackStreamUrl && !useFallbackStream && (
                  <button
                    type="button"
                    onClick={onUseFallbackStream}
                    className="tv-focusable inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-slate-100 text-sm font-medium whitespace-nowrap shrink-0"
                  >
                    <Radio className="w-4 h-4" />
                    Probar flujo ABR
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onHideChannel(channel.id)}
                  className="tv-focusable inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1B2432] hover:bg-[#253143] border border-[#263244] text-slate-200 text-sm font-medium whitespace-nowrap shrink-0"
                >
                  <EyeOff className="w-4 h-4" />
                  Ocultar canal
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
