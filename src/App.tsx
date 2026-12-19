import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChannelDirectoryView } from './components/ChannelDirectoryView';
import { EpgGuideView } from './components/EpgGuideView';
import { FavoritesView } from './components/FavoritesView';
import {
  HlsVideoPlayer,
  type HlsPlayerTelemetry,
} from './components/HlsVideoPlayer';
import { LiveOsdOverlay } from './components/LiveOsdOverlay';
import { SourcesAndTvView } from './components/SourcesAndTvView';
import { TvNavRail } from './components/TvNavRail';
import {
  BUILTIN_LATAM_CHANNELS,
  generateBuiltinEpg,
} from './data/latamChannels';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import type {
  Channel,
  EpgProgram,
  MediaSource,
  TvNavView,
  TvPreferences,
} from './types/tv';
import { getCurrentProgram, getNextProgram } from './utils/epgEngine';
import { parseM3uPlaylist } from './utils/m3uParser';
import {
  exitSmartTvApp,
  getAdjacentChannel,
  mapKeyEventToRemoteAction,
  registerTizenRemoteKeys,
  reorderFavorites,
} from './utils/remoteControl';
import {
  focusFirstTvElement,
  focusPreferredInScope,
  moveSpatialFocus,
} from './utils/spatialNav';
import {
  buildLocalBackup,
  loadImportedChannels,
  loadImportedEpg,
  loadMediaSources,
  loadPreferences,
  parseLocalBackup,
  saveImportedChannels,
  saveImportedEpg,
  saveMediaSources,
  savePreferences,
} from './utils/storage';
import { parseXmltvGuide } from './utils/xmltvParser';

const INITIAL_TELEMETRY: HlsPlayerTelemetry = {
  status: 'loading',
  engine: 'hls-js',
  levels: [{ index: -1, label: 'Auto (ABR)', height: 0, bitrateKbps: 0 }],
  activeLevelIndex: -1,
  currentHeight: null,
  currentBitrateKbps: null,
  usingProxy: false,
  usingFallback: false,
  errorMessage: null,
  diagnosisLabel: null,
};

export default function App() {
  const isOnline = useOnlineStatus();

  const [preferences, setPreferences] = useState<TvPreferences>(() =>
    loadPreferences()
  );
  const [sources, setSources] = useState<MediaSource[]>(() =>
    loadMediaSources()
  );
  const [importedChannels, setImportedChannels] = useState<Channel[]>(() =>
    loadImportedChannels()
  );
  const [importedEpg, setImportedEpg] = useState<EpgProgram[]>(() =>
    loadImportedEpg()
  );

  // Live clock updated every 30s for EPG timeline accuracy
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Register Samsung Tizen TV hardware remote keys on startup
  useEffect(() => {
    registerTizenRemoteKeys();
  }, []);

  // Active channels = Built-in Latam FTA + Enabled M3U imported sources
  const enabledSourceIds = useMemo(
    () => new Set(sources.filter((s) => s.enabled).map((s) => s.id)),
    [sources]
  );

  const baseCatalogChannels = useMemo<Channel[]>(() => {
    const external = importedChannels.filter((ch) =>
      enabledSourceIds.has(ch.sourceId)
    );
    return [...BUILTIN_LATAM_CHANNELS, ...external];
  }, [importedChannels, enabledSourceIds]);

  const catalogWithOverrides = useMemo<Channel[]>(() => {
    const overrides = preferences.customStreamUrls;
    if (!overrides || Object.keys(overrides).length === 0) {
      return baseCatalogChannels;
    }
    return baseCatalogChannels.map((ch) => {
      const customUrl = overrides[ch.id];
      return customUrl ? { ...ch, streamUrl: customUrl } : ch;
    });
  }, [baseCatalogChannels, preferences.customStreamUrls]);

  const allChannels = useMemo<Channel[]>(() => {
    if (preferences.hiddenChannelIds.length === 0) {
      return catalogWithOverrides;
    }
    const hiddenSet = new Set(preferences.hiddenChannelIds);
    const visible = catalogWithOverrides.filter((ch) => !hiddenSet.has(ch.id));
    return visible.length > 0 ? visible : catalogWithOverrides;
  }, [catalogWithOverrides, preferences.hiddenChannelIds]);

  // Merged EPG = Rolling Built-in EPG + Imported XMLTV overrides
  const builtinEpg = useMemo(() => generateBuiltinEpg(nowMs), [
    // Regenerate base window only when half-hour changes
    Math.floor(nowMs / (30 * 60 * 1000)),
  ]);

  const allEpgPrograms = useMemo<EpgProgram[]>(() => {
    if (importedEpg.length === 0) return builtinEpg;
    const overriddenTvgIds = new Set(importedEpg.map((p) => p.channelTvgId));
    const filteredBuiltin = builtinEpg.filter(
      (p) => !overriddenTvgIds.has(p.channelTvgId)
    );
    return [...filteredBuiltin, ...importedEpg];
  }, [builtinEpg, importedEpg]);

  // Startup channel resolution (startup pin -> last channel -> first built-in)
  const [activeChannelId, setActiveChannelId] = useState<string>(() => {
    const initialPrefs = loadPreferences();
    return (
      initialPrefs.startupChannelId ||
      initialPrefs.lastChannelId ||
      BUILTIN_LATAM_CHANNELS[0].id
    );
  });

  const activeChannel = useMemo(
    () =>
      allChannels.find((ch) => ch.id === activeChannelId) ??
      allChannels[0] ??
      BUILTIN_LATAM_CHANNELS[0],
    [allChannels, activeChannelId]
  );

  const [activeView, setActiveView] = useState<TvNavView>('live');
  const [osdVisible, setOsdVisible] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [selectedQualityIndex, setSelectedQualityIndex] = useState<number>(-1);
  const [proxyOverrideByChannel, setProxyOverrideByChannel] = useState<
    Record<string, boolean>
  >({});
  const [useFallbackStream, setUseFallbackStream] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [telemetry, setTelemetry] = useState<HlsPlayerTelemetry>(
    INITIAL_TELEMETRY
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const osdTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastBackExitPromptRef = useRef<number>(0);
  const drawerOpenRef = useRef<boolean>(false);
  drawerOpenRef.current = drawerOpen;

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2600);
  }, []);

  const revealOsd = useCallback(() => {
    setOsdVisible(true);
    if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
    if (!drawerOpenRef.current) {
      osdTimerRef.current = window.setTimeout(() => {
        if (!drawerOpenRef.current) {
          setOsdVisible(false);
        }
      }, 5500);
    }
  }, []);

  useEffect(() => {
    if (drawerOpen) {
      if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
      setOsdVisible(true);
    } else if (activeView === 'live' && osdVisible) {
      revealOsd();
    }
  }, [drawerOpen, activeView, osdVisible, revealOsd]);

  useEffect(() => {
    revealOsd();
    return () => {
      if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [revealOsd]);

  // Persist preferences and external data locally
  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    saveMediaSources(sources);
  }, [sources]);

  useEffect(() => {
    saveImportedChannels(importedChannels);
  }, [importedChannels]);

  useEffect(() => {
    saveImportedEpg(importedEpg);
  }, [importedEpg]);

  const updatePreferences = useCallback((patch: Partial<TvPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  const tuneChannel = useCallback(
    (channel: Channel, goLiveView = true) => {
      setActiveChannelId(channel.id);
      setPaused(false);
      setSelectedQualityIndex(-1);
      setUseFallbackStream(false);
      setPreferences((prev) => ({ ...prev, lastChannelId: channel.id }));
      if (goLiveView) {
        setActiveView('live');
      }
      revealOsd();
    },
    [revealOsd]
  );

  const handleZap = useCallback(
    (direction: 'next' | 'prev') => {
      const next = getAdjacentChannel(
        allChannels,
        activeChannel.id,
        direction,
        preferences.favoriteIds,
        preferences.favoritesOnlyZapping
      );
      if (next) {
        tuneChannel(next, activeView === 'live');
        showToast(`CH ${next.number} · ${next.name}`);
      }
    },
    [
      allChannels,
      activeChannel.id,
      preferences.favoriteIds,
      preferences.favoritesOnlyZapping,
      activeView,
      tuneChannel,
      showToast,
    ]
  );

  const toggleFavorite = useCallback(
    (channelId: string) => {
      const ch = allChannels.find((c) => c.id === channelId);
      setPreferences((prev) => {
        const exists = prev.favoriteIds.includes(channelId);
        const nextFavs = exists
          ? prev.favoriteIds.filter((id) => id !== channelId)
          : [...prev.favoriteIds, channelId];
        if (ch) {
          showToast(
            exists
              ? `${ch.name} quitado de favoritos`
              : `${ch.name} agregado a favoritos`
          );
        }
        return { ...prev, favoriteIds: nextFavs };
      });
    },
    [allChannels, showToast]
  );

  const handleReorderFavorite = useCallback(
    (channelId: string, direction: 'up' | 'down') => {
      setPreferences((prev) => ({
        ...prev,
        favoriteIds: reorderFavorites(prev.favoriteIds, channelId, direction),
      }));
    },
    []
  );

  const handleHideChannel = useCallback(
    (channelId: string) => {
      const target = catalogWithOverrides.find((c) => c.id === channelId);
      const remaining = allChannels.filter((c) => c.id !== channelId);
      if (remaining.length === 0) {
        showToast('Debe quedar al menos un canal visible en la lista.');
        return;
      }

      const nextChannel = remaining[0];
      setPreferences((prev) => ({
        ...prev,
        hiddenChannelIds: prev.hiddenChannelIds.includes(channelId)
          ? prev.hiddenChannelIds
          : [...prev.hiddenChannelIds, channelId],
        startupChannelId:
          prev.startupChannelId === channelId ? null : prev.startupChannelId,
        lastChannelId:
          prev.lastChannelId === channelId ? nextChannel.id : prev.lastChannelId,
      }));

      if (activeChannel.id === channelId) {
        setActiveChannelId(nextChannel.id);
        setPaused(false);
        setSelectedQualityIndex(-1);
        setUseFallbackStream(false);
        revealOsd();
      }

      if (target) {
        showToast(`${target.name} ocultado (restaurable en Preferencias)`);
      }
    },
    [activeChannel.id, allChannels, catalogWithOverrides, revealOsd, showToast]
  );

  const handleRestoreHiddenChannel = useCallback(
    (channelId: string | 'all') => {
      if (channelId === 'all') {
        setPreferences((prev) => ({ ...prev, hiddenChannelIds: [] }));
        showToast('Todos los canales ocultos fueron restaurados');
        return;
      }
      const target = baseCatalogChannels.find((c) => c.id === channelId);
      setPreferences((prev) => ({
        ...prev,
        hiddenChannelIds: prev.hiddenChannelIds.filter((id) => id !== channelId),
      }));
      showToast(
        target ? `${target.name} restaurado en la guía` : 'Canal restaurado'
      );
    },
    [baseCatalogChannels, showToast]
  );

  const handleSetCustomStreamUrl = useCallback(
    (channelId: string, url: string | null) => {
      if (url === null) {
        setPreferences((prev) => {
          const nextMap = { ...prev.customStreamUrls };
          delete nextMap[channelId];
          return { ...prev, customStreamUrls: nextMap };
        });
        if (activeChannel.id === channelId) {
          setUseFallbackStream(false);
          setRetryNonce((n) => n + 1);
        }
        showToast('URL original del canal restaurada');
        return { ok: true, message: 'URL original del canal restaurada.' };
      }

      const trimmed = url.trim();
      let parsed: URL;
      try {
        parsed = new URL(trimmed);
      } catch {
        return {
          ok: false,
          message: 'Ingresa una URL válida que comience con http:// o https://.',
        };
      }
      if (
        (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
        !parsed.hostname
      ) {
        return {
          ok: false,
          message: 'Solo se permiten enlaces de streaming http:// o https://.',
        };
      }

      setPreferences((prev) => ({
        ...prev,
        customStreamUrls: {
          ...prev.customStreamUrls,
          [channelId]: trimmed,
        },
      }));
      if (activeChannel.id === channelId) {
        setUseFallbackStream(false);
        setRetryNonce((n) => n + 1);
      }
      showToast('URL alternativa guardada localmente');
      return {
        ok: true,
        message: 'URL alternativa guardada localmente para este televisor.',
      };
    },
    [activeChannel.id, showToast]
  );

  const hasServerProxy =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:');

  const activeUseProxy = hasServerProxy
    ? proxyOverrideByChannel[activeChannel.id] ??
      (preferences.useServerProxyByDefault || Boolean(activeChannel.useProxy))
    : false;

  const toggleCurrentProxy = useCallback(() => {
    if (!hasServerProxy) {
      showToast('Modo Smart TV nativo: conexión directa desde tu red');
      return;
    }
    setUseFallbackStream(false);
    setProxyOverrideByChannel((prev) => {
      const nextVal = !(
        prev[activeChannel.id] ??
        (preferences.useServerProxyByDefault || Boolean(activeChannel.useProxy))
      );
      showToast(
        nextVal ? 'Proxy de servidor HLS activado' : 'Conexión HLS directa activada'
      );
      return { ...prev, [activeChannel.id]: nextVal };
    });
    setRetryNonce((n) => n + 1);
  }, [
    activeChannel.id,
    activeChannel.useProxy,
    hasServerProxy,
    preferences.useServerProxyByDefault,
    showToast,
  ]);

  // Unified Smart TV Remote Control & Spatial D-Pad Keyboard Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const action = mapKeyEventToRemoteAction(e);
      if (!action) return;

      if (isTextInput) {
        if (action === 'BACK') {
          target.blur();
          e.preventDefault();
        }
        return;
      }

      if (action === 'CHANNEL_UP') {
        e.preventDefault();
        handleZap('next');
        return;
      }
      if (action === 'CHANNEL_DOWN') {
        e.preventDefault();
        handleZap('prev');
        return;
      }
      if (action === 'GUIDE') {
        e.preventDefault();
        setDrawerOpen(false);
        setActiveView((prev) => (prev === 'epg' ? 'live' : 'epg'));
        return;
      }
      if (action === 'INFO') {
        e.preventDefault();
        revealOsd();
        return;
      }
      if (action === 'FAVORITE') {
        e.preventDefault();
        toggleFavorite(activeChannel.id);
        return;
      }
      if (action === 'MUTE') {
        e.preventDefault();
        updatePreferences({ muted: !preferences.muted });
        revealOsd();
        return;
      }
      if (action === 'PLAY_PAUSE') {
        e.preventDefault();
        setPaused((p) => !p);
        revealOsd();
        return;
      }
      if (action === 'GREEN') {
        e.preventDefault();
        setDrawerOpen(false);
        setActiveView((prev) => (prev === 'epg' ? 'live' : 'epg'));
        return;
      }
      if (action === 'YELLOW') {
        e.preventDefault();
        setActiveView('live');
        setDrawerOpen((v) => !v);
        revealOsd();
        return;
      }
      if (action === 'BLUE') {
        e.preventDefault();
        setDrawerOpen(false);
        setActiveView((prev) => (prev === 'favoritos' ? 'live' : 'favoritos'));
        return;
      }
      if (action === 'BACK') {
        e.preventDefault();
        if (drawerOpen) {
          setDrawerOpen(false);
          window.setTimeout(() => focusPreferredInScope('[data-tv-osd-primary="true"]'), 30);
        } else if (activeView !== 'live') {
          setActiveView('live');
        } else if (osdVisible) {
          setOsdVisible(false);
        } else {
          const now = Date.now();
          if (now - lastBackExitPromptRef.current < 2600) {
            if (!exitSmartTvApp()) {
              revealOsd();
            }
          } else {
            lastBackExitPromptRef.current = now;
            showToast('Presiona Volver otra vez para salir de AireTV');
          }
        }
        return;
      }

      if (action === 'SELECT') {
        if (activeView === 'live' && !osdVisible && !drawerOpen) {
          e.preventDefault();
          revealOsd();
          window.setTimeout(() => {
            focusPreferredInScope('[data-tv-error-primary="true"], [data-tv-osd-primary="true"]');
          }, 30);
          return;
        }
        const activeEl =
          (document.activeElement as HTMLElement | null) ||
          document.querySelector<HTMLElement>('[data-tv-focused="true"]');
        // On Tizen 5.5 Chromium 69, OK/Enter often fires keyCode 13 with key="Unidentified" or ""
        // so native button activation may not trigger automatically unless clicked explicitly.
        if (activeEl && activeEl.classList.contains('tv-focusable')) {
          if (e.key !== 'Enter' && e.key !== ' ') {
            e.preventDefault();
            activeEl.click();
          }
        } else {
          e.preventDefault();
          focusPreferredInScope('[data-tv-active-channel="true"], [data-tv-osd-primary="true"]');
        }
        return;
      }

      if (
        action === 'UP' ||
        action === 'DOWN' ||
        action === 'LEFT' ||
        action === 'RIGHT'
      ) {
        e.preventDefault();

        // Direct 10-foot Live TV shortcuts when OSD is hidden
        if (activeView === 'live' && !osdVisible && !drawerOpen) {
          if (action === 'RIGHT') {
            drawerOpenRef.current = true;
            setDrawerOpen(true);
            revealOsd();
            return;
          }
          if (action === 'LEFT') {
            revealOsd();
            const navRail = document.querySelector<HTMLElement>('aside');
            window.setTimeout(() => {
              focusPreferredInScope('[aria-current="page"]', navRail);
            }, 25);
            return;
          }
          revealOsd();
          window.setTimeout(() => {
            focusPreferredInScope('[data-tv-error-primary="true"], [data-tv-osd-primary="true"]');
          }, 30);
          return;
        }

        // Pressing LEFT inside the right-hand Channel Drawer closes it smoothly
        if (drawerOpen && action === 'LEFT') {
          drawerOpenRef.current = false;
          setDrawerOpen(false);
          window.setTimeout(() => {
            focusPreferredInScope('[data-tv-osd-primary="true"]');
          }, 30);
          return;
        }

        revealOsd();
        moveSpatialFocus(action);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeChannel.id,
    activeView,
    drawerOpen,
    handleZap,
    osdVisible,
    preferences.muted,
    revealOsd,
    showToast,
    toggleFavorite,
    updatePreferences,
  ]);

  // Keep a crisp, predictable Smart TV focus target whenever views or drawer open
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (drawerOpen) {
        focusPreferredInScope('[data-tv-active-channel="true"]');
        return;
      }
      if (activeView === 'live') {
        const current = document.activeElement as HTMLElement | null;
        if (!current || !current.classList.contains('tv-focusable')) {
          focusPreferredInScope('[data-tv-error-primary="true"], [data-tv-osd-primary="true"]');
        }
        return;
      }
      if (activeView === 'epg') {
        const main = document.querySelector<HTMLElement>('main');
        focusPreferredInScope('[data-tv-epg-active-channel="true"]', main);
        return;
      }
      const current = document.activeElement as HTMLElement | null;
      if (!current || !current.classList.contains('tv-focusable')) {
        const main = document.querySelector<HTMLElement>('main');
        if (!focusFirstTvElement(main)) {
          focusFirstTvElement();
        }
      }
    }, 35);
    return () => window.clearTimeout(id);
  }, [activeView, drawerOpen]);

  // Source importers
  const handleImportM3uText = useCallback(
    (
      name: string,
      content: string,
      origin: 'url' | 'file' | 'text',
      url?: string
    ) => {
      const sourceId = `m3u-${Date.now()}`;
      const startNum = 500 + importedChannels.length;
      const parsed = parseM3uPlaylist(content, sourceId, startNum);
      if (parsed.error || parsed.channels.length === 0) {
        return {
          ok: false,
          message: parsed.error ?? 'No se pudieron importar canales M3U.',
        };
      }

      const newSource: MediaSource = {
        id: sourceId,
        type: 'm3u',
        name,
        origin,
        url,
        enabled: true,
        itemCount: parsed.channels.length,
        updatedAt: Date.now(),
      };

      setSources((prev) => [newSource, ...prev]);
      setImportedChannels((prev) => [...prev, ...parsed.channels]);
      showToast(`${parsed.channels.length} canales importados desde ${name}`);
      return {
        ok: true,
        message: `Se importaron ${parsed.channels.length} canales correctamente${
          parsed.skipped > 0 ? ` (${parsed.skipped} omitidos)` : ''
        }.`,
      };
    },
    [importedChannels.length, showToast]
  );

  const handleImportXmltvText = useCallback(
    (
      name: string,
      content: string,
      origin: 'url' | 'file' | 'text',
      url?: string
    ) => {
      const parsed = parseXmltvGuide(content);
      if (parsed.error || parsed.programs.length === 0) {
        return {
          ok: false,
          message: parsed.error ?? 'No se encontraron programas válidos en XMLTV.',
        };
      }

      const sourceId = `xmltv-${Date.now()}`;
      const newSource: MediaSource = {
        id: sourceId,
        type: 'xmltv',
        name,
        origin,
        url,
        enabled: true,
        itemCount: parsed.programs.length,
        updatedAt: Date.now(),
      };

      setSources((prev) => [newSource, ...prev]);
      setImportedEpg((prev) => {
        const replacedChannels = new Set(parsed.channelIds);
        const kept = prev.filter((p) => !replacedChannels.has(p.channelTvgId));
        return [...kept, ...parsed.programs];
      });
      showToast(`${parsed.programs.length} bloques EPG sincronizados`);
      return {
        ok: true,
        message: `Guía sincronizada: ${parsed.programs.length} programas para ${parsed.channelIds.length} canales.`,
      };
    },
    [showToast]
  );

  const handleToggleSource = useCallback((sourceId: string) => {
    setSources((prev) =>
      prev.map((s) => (s.id === sourceId ? { ...s, enabled: !s.enabled } : s))
    );
  }, []);

  const handleDeleteSource = useCallback((sourceId: string) => {
    setSources((prev) => prev.filter((s) => s.id !== sourceId));
    setImportedChannels((prev) => prev.filter((ch) => ch.sourceId !== sourceId));
    if (sourceId.startsWith('xmltv-')) {
      setImportedEpg([]);
    }
  }, []);

  const handleExportBackup = useCallback(
    () => buildLocalBackup(preferences, sources, importedChannels),
    [preferences, sources, importedChannels]
  );

  const handleImportBackup = useCallback((rawJson: string) => {
    const parsed = parseLocalBackup(rawJson);
    if (!parsed) {
      return {
        ok: false,
        message: 'El archivo seleccionado no es un respaldo JSON válido de AireTV.',
      };
    }
    setPreferences(parsed.preferences);
    setSources(parsed.sources);
    setImportedChannels(parsed.importedChannels);
    return {
      ok: true,
      message: `Respaldo restaurado (${parsed.preferences.favoriteIds.length} favoritos y ${parsed.sources.length} fuentes).`,
    };
  }, []);

  const currentProgram = useMemo(
    () => getCurrentProgram(allEpgPrograms, activeChannel.tvgId, nowMs),
    [allEpgPrograms, activeChannel.tvgId, nowMs]
  );
  const nextProgram = useMemo(
    () => getNextProgram(allEpgPrograms, activeChannel.tvgId, nowMs),
    [allEpgPrograms, activeChannel.tvgId, nowMs]
  );

  const isFavoriteActive = preferences.favoriteIds.includes(activeChannel.id);

  // Reusable HLS video element (rendered full-bleed in Live TV or as live PiP inside EPG)
  const playerNode = (
    <HlsVideoPlayer
      channel={activeChannel}
      muted={preferences.muted}
      volume={preferences.volume}
      paused={paused}
      selectedQualityIndex={selectedQualityIndex}
      useProxyOverride={activeUseProxy}
      retryNonce={retryNonce}
      useFallbackStream={useFallbackStream}
      isPip={activeView === 'epg'}
      onTelemetryChange={setTelemetry}
      onRetry={() => setRetryNonce((n) => n + 1)}
      onToggleProxy={toggleCurrentProxy}
      onUseFallbackStream={() => {
        setUseFallbackStream(true);
        setRetryNonce((n) => n + 1);
      }}
      onNextChannel={() => handleZap('next')}
      onHideChannel={handleHideChannel}
    />
  );

  const isNativeVideoActive =
    (telemetry.engine === 'tizen-avplay' || telemetry.engine === 'android-exoplayer') &&
    telemetry.status === 'playing' &&
    (activeView === 'live' || activeView === 'epg');

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.style.backgroundColor = isNativeVideoActive
      ? 'transparent'
      : '#0A0E14';
    return () => {
      document.body.style.backgroundColor = '#0A0E14';
    };
  }, [isNativeVideoActive]);

  return (
    <div
      className={`h-screen w-screen overflow-hidden text-[#F1F5F9] flex ${
        isNativeVideoActive ? 'bg-transparent' : 'bg-[#0A0E14]'
      }`}
    >
      {/* Left 10-foot Smart TV Navigation Rail */}
      <TvNavRail
        activeView={activeView}
        onSelectView={(view) => {
          setDrawerOpen(false);
          setActiveView(view);
        }}
        favoritesCount={preferences.favoriteIds.length}
        nowMs={nowMs}
        isOnline={isOnline}
        compact={activeView === 'live'}
      />

      {/* Main Smart TV Viewport */}
      <main
        className={`relative flex-1 h-full min-w-0 overflow-hidden ${
          isNativeVideoActive ? 'bg-transparent' : 'bg-[#0A0E14]'
        }`}
      >
        {activeView === 'live' && (
          <div
            className="relative w-full h-full"
            onMouseMove={revealOsd}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setOsdVisible((v) => !v);
              }
            }}
          >
            {playerNode}
            <LiveOsdOverlay
              visible={osdVisible}
              channel={activeChannel}
              channels={allChannels}
              currentProgram={currentProgram}
              nextProgram={nextProgram}
              nowMs={nowMs}
              isFavorite={isFavoriteActive}
              favoriteIds={preferences.favoriteIds}
              favoritesOnlyZapping={preferences.favoritesOnlyZapping}
              paused={paused}
              muted={preferences.muted}
              telemetry={telemetry}
              selectedQualityIndex={selectedQualityIndex}
              drawerOpen={drawerOpen}
              onToggleDrawer={() => {
                setDrawerOpen((v) => !v);
                revealOsd();
              }}
              onSelectChannel={(ch) => tuneChannel(ch, true)}
              onPrevChannel={() => handleZap('prev')}
              onNextChannel={() => handleZap('next')}
              onToggleFavorite={toggleFavorite}
              onToggleMute={() => {
                updatePreferences({ muted: !preferences.muted });
                revealOsd();
              }}
              onTogglePause={() => {
                setPaused((p) => !p);
                revealOsd();
              }}
              onSelectQuality={(idx) => {
                setSelectedQualityIndex(idx);
                revealOsd();
              }}
              onToggleProxy={toggleCurrentProxy}
              onOpenEpg={() => {
                setDrawerOpen(false);
                setActiveView('epg');
              }}
              onInteract={revealOsd}
            />
          </div>
        )}

        {activeView === 'epg' && (
          <EpgGuideView
            channels={allChannels}
            epgPrograms={allEpgPrograms}
            activeChannel={activeChannel}
            favoriteIds={preferences.favoriteIds}
            nowMs={nowMs}
            onTuneChannel={(ch, goFullscreen) => tuneChannel(ch, goFullscreen)}
            onToggleFavorite={toggleFavorite}
            pipSlot={playerNode}
          />
        )}

        {(activeView === 'noticias' || activeView === 'deportes') && (
          <ChannelDirectoryView
            mode={activeView}
            channels={allChannels}
            epgPrograms={allEpgPrograms}
            activeChannelId={activeChannel.id}
            favoriteIds={preferences.favoriteIds}
            nowMs={nowMs}
            onTuneChannel={(ch) => tuneChannel(ch, true)}
            onToggleFavorite={toggleFavorite}
          />
        )}

        {activeView === 'favoritos' && (
          <FavoritesView
            channels={allChannels}
            epgPrograms={allEpgPrograms}
            favoriteIds={preferences.favoriteIds}
            activeChannelId={activeChannel.id}
            startupChannelId={preferences.startupChannelId}
            favoritesOnlyZapping={preferences.favoritesOnlyZapping}
            nowMs={nowMs}
            onTuneChannel={(ch) => tuneChannel(ch, true)}
            onRemoveFavorite={toggleFavorite}
            onReorderFavorite={handleReorderFavorite}
            onSetStartupChannel={(channelId) =>
              updatePreferences({ startupChannelId: channelId })
            }
            onToggleFavoritesOnlyZapping={() =>
              updatePreferences({
                favoritesOnlyZapping: !preferences.favoritesOnlyZapping,
              })
            }
            onExploreChannels={() => setActiveView('noticias')}
          />
        )}

        {activeView === 'fuentes' && (
          <SourcesAndTvView
            sources={sources}
            preferences={preferences}
            catalogChannels={baseCatalogChannels}
            totalChannels={allChannels.length}
            totalEpgPrograms={allEpgPrograms.length}
            onImportM3uText={handleImportM3uText}
            onImportXmltvText={handleImportXmltvText}
            onToggleSource={handleToggleSource}
            onDeleteSource={handleDeleteSource}
            onUpdatePreferences={updatePreferences}
            onRestoreHiddenChannel={handleRestoreHiddenChannel}
            onSetCustomStreamUrl={handleSetCustomStreamUrl}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
          />
        )}

        {/* Transient Smart TV Toast Notification */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className={`pointer-events-none fixed z-50 px-4 py-2.5 rounded-lg bg-[#131A24]/95 border border-[#33435B] text-sm font-medium text-white shadow-xl ${
              activeView === 'live'
                ? 'top-6 left-1/2 -translate-x-1/2'
                : 'bottom-6 right-8'
            }`}
          >
            {toastMessage}
          </div>
        )}
      </main>
    </div>
  );
}
