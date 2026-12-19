import {
  CalendarRange,
  ChevronDown,
  ChevronUp,
  ListVideo,
  Pause,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { Channel, EpgProgram } from '../types/tv';
import {
  formatClockTime,
  formatRemainingMinutes,
  getProgramProgress,
} from '../utils/epgEngine';
import { mapKeyEventToRemoteAction } from '../utils/remoteControl';
import { focusPreferredInScope } from '../utils/spatialNav';
import type { HlsPlayerTelemetry } from './HlsVideoPlayer';

interface LiveOsdOverlayProps {
  visible: boolean;
  channel: Channel;
  channels: Channel[];
  currentProgram: EpgProgram | null;
  nextProgram: EpgProgram | null;
  nowMs: number;
  isFavorite: boolean;
  favoriteIds: string[];
  favoritesOnlyZapping: boolean;
  paused: boolean;
  muted: boolean;
  telemetry: HlsPlayerTelemetry;
  selectedQualityIndex: number;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  onSelectChannel: (channel: Channel) => void;
  onPrevChannel: () => void;
  onNextChannel: () => void;
  onToggleFavorite: (channelId: string) => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onSelectQuality: (index: number) => void;
  onToggleProxy: () => void;
  onOpenEpg: () => void;
  onInteract: () => void;
}

export const LiveOsdOverlay: React.FC<LiveOsdOverlayProps> = ({
  visible,
  channel,
  channels,
  currentProgram,
  nextProgram,
  nowMs,
  isFavorite,
  favoriteIds,
  favoritesOnlyZapping,
  paused,
  muted,
  telemetry,
  selectedQualityIndex,
  drawerOpen,
  onToggleDrawer,
  onSelectChannel,
  onPrevChannel,
  onNextChannel,
  onToggleFavorite,
  onToggleMute,
  onTogglePause,
  onSelectQuality,
  onToggleProxy,
  onOpenEpg,
  onInteract,
}) => {
  const [qualityMenuOpen, setQualityMenuOpen] = useState(false);

  const hasServerProxy =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:');

  // Close quality menu automatically if drawer opens or OSD hides
  useEffect(() => {
    if (drawerOpen || !visible) {
      setQualityMenuOpen(false);
    }
  }, [drawerOpen, visible]);

  // Focus active quality item when quality menu opens and allow Back to close it first
  useEffect(() => {
    if (!qualityMenuOpen) return;
    const focusTimer = window.setTimeout(() => {
      focusPreferredInScope('[aria-checked="true"]');
    }, 20);

    const onKey = (e: KeyboardEvent) => {
      if (mapKeyEventToRemoteAction(e) === 'BACK') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setQualityMenuOpen(false);
        window.setTimeout(() => {
          focusPreferredInScope('[data-tv-quality-trigger="true"]');
        }, 20);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [qualityMenuOpen]);

  const progress = currentProgram ? getProgramProgress(currentProgram, nowMs) : 0;
  const activeQualityLabel =
    selectedQualityIndex === -1
      ? telemetry.currentHeight
        ? `Auto · ${telemetry.currentHeight}p`
        : 'Auto (ABR)'
      : telemetry.levels.find((l) => l.index === selectedQualityIndex)?.label ?? 'Manual';

  const statusText =
    telemetry.status === 'playing'
      ? 'En vivo'
      : telemetry.status === 'buffering'
        ? 'Búfer'
        : telemetry.status === 'reconnecting'
          ? 'Reconectando'
          : telemetry.status === 'error'
            ? 'Sin señal'
            : 'Conectando';

  const drawerChannels = favoritesOnlyZapping
    ? favoriteIds
        .map((id) => channels.find((c) => c.id === id))
        .filter((c): c is Channel => Boolean(c))
    : channels;

  return (
    <>
      {/* Top Broadcast Info Banner */}
      <div
        onMouseMove={onInteract}
        className={`absolute inset-x-0 top-0 z-30 px-8 pt-6 pb-12 bg-gradient-to-b from-[#0A0E14]/90 via-[#0A0E14]/45 to-transparent transition-opacity duration-200 ${
          visible || drawerOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <span className="font-mono text-2xl font-semibold text-white tabular-nums">
                {channel.number}
              </span>
              <span
                className="w-10 h-7 rounded bg-[#1B2432] border border-[#263244] flex items-center justify-center font-display text-xs font-bold text-white shrink-0"
                style={{ borderColor: channel.accentHex }}
              >
                {channel.shortCode}
              </span>
              <h1 className="font-display text-2xl font-bold text-white truncate">
                {channel.name}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-slate-300">
              <span>{channel.country}</span>
              <span aria-hidden="true">·</span>
              <span>{channel.city}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{channel.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {telemetry.currentHeight ? `${telemetry.currentHeight}p` : channel.resolutionHint}
                {telemetry.currentBitrateKbps ? ` / ${(telemetry.currentBitrateKbps / 1000).toFixed(1)} Mbps` : ''}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  telemetry.status === 'playing'
                    ? 'text-emerald-400 font-medium'
                    : telemetry.status === 'error'
                      ? 'text-amber-400 font-medium'
                      : 'text-slate-300'
                }
              >
                {statusText}
              </span>
            </div>
          </div>

          <div className="text-right shrink-0">
            <p className="font-mono text-lg font-medium text-white tabular-nums">
              {formatClockTime(nowMs)}
            </p>
            <p className="text-xs text-slate-400">
              {telemetry.engine === 'tizen-avplay'
                ? 'Tizen AVPlay directo'
                : telemetry.engine === 'android-exoplayer'
                  ? 'Android ExoPlayer directo'
                  : telemetry.usingFallback
                    ? 'Flujo de respaldo ABR'
                    : telemetry.usingProxy
                      ? 'Proxy seguro activo'
                      : 'Señal FTA directa'}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Broadcast OSD + Controls */}
      <div
        onMouseMove={onInteract}
        className={`absolute inset-x-0 bottom-0 z-30 px-7 pb-6 pt-16 bg-gradient-to-t from-[#0A0E14] via-[#0A0E14]/88 to-transparent transition-opacity duration-200 ${
          visible || drawerOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="w-full">
          {/* Current & Next EPG Bar */}
          <div className="mb-4">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div className="min-w-0">
                <p className="text-lg font-display font-semibold text-white truncate">
                  {currentProgram ? currentProgram.title : `${channel.name} — Transmisión en vivo`}
                </p>
                {currentProgram?.subtitle && (
                  <p className="text-sm text-slate-300 truncate">{currentProgram.subtitle}</p>
                )}
              </div>
              {currentProgram && (
                <div className="flex items-center gap-2 text-xs text-slate-300 font-mono tabular-nums shrink-0">
                  <span>
                    {formatClockTime(currentProgram.startMs)} – {formatClockTime(currentProgram.endMs)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatRemainingMinutes(currentProgram, nowMs)}</span>
                </div>
              )}
            </div>

            {/* Linear broadcast progress bar */}
            <div className="mt-2.5 h-1.5 w-full bg-[#1B2432] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#E11D48] transition-all duration-500"
                style={{ width: `${Math.max(4, progress)}%` }}
              />
            </div>

            {nextProgram && (
              <p className="mt-2 text-xs text-slate-400 truncate">
                A continuación ({formatClockTime(nextProgram.startMs)}):{' '}
                <span className="text-slate-200">{nextProgram.title}</span>
              </p>
            )}
          </div>

          {/* Primary 10-foot Control Strip (single row on TV/desktop) */}
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 relative">
            <button
              type="button"
              onClick={onPrevChannel}
              aria-label="Canal anterior"
              className="tv-focusable inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-lg bg-[#131A24]/95 hover:bg-[#1B2432] border border-[#263244] text-xs xl:text-sm font-medium text-white whitespace-nowrap shrink-0"
            >
              <ChevronDown className="w-4 h-4" />
              CH−
            </button>

            <button
              type="button"
              data-tv-osd-primary="true"
              onClick={onNextChannel}
              aria-label="Canal siguiente"
              className="tv-focusable inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-lg bg-[#131A24]/95 hover:bg-[#1B2432] border border-[#263244] text-xs xl:text-sm font-medium text-white whitespace-nowrap shrink-0"
            >
              <ChevronUp className="w-4 h-4" />
              CH+
            </button>

            <button
              type="button"
              onClick={onTogglePause}
              aria-label={paused ? 'Reanudar reproducción' : 'Pausar reproducción'}
              className="tv-focusable inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-lg bg-[#131A24]/95 hover:bg-[#1B2432] border border-[#263244] text-xs xl:text-sm font-medium text-white whitespace-nowrap shrink-0"
            >
              {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              {paused ? 'Reanudar' : 'Pausar'}
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
              className="tv-focusable inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-lg bg-[#131A24]/95 hover:bg-[#1B2432] border border-[#263244] text-xs xl:text-sm font-medium text-white whitespace-nowrap shrink-0"
            >
              {muted ? <VolumeX className="w-4 h-4 text-amber-400" /> : <Volume2 className="w-4 h-4" />}
              {muted ? 'Silenciado' : 'Sonido'}
            </button>

            <button
              type="button"
              onClick={() => onToggleFavorite(channel.id)}
              aria-pressed={isFavorite}
              aria-label={
                isFavorite
                  ? `Quitar ${channel.name} de favoritos`
                  : `Agregar ${channel.name} a favoritos`
              }
              className={`tv-focusable inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-lg border text-xs xl:text-sm font-medium whitespace-nowrap shrink-0 ${
                isFavorite
                  ? 'bg-[#E11D48]/20 border-[#E11D48] text-white'
                  : 'bg-[#131A24]/95 hover:bg-[#1B2432] border-[#263244] text-slate-200'
              }`}
            >
              <Star className={`w-4 h-4 ${isFavorite ? 'fill-[#E11D48] text-[#E11D48]' : ''}`} />
              {isFavorite ? 'En favoritos' : 'Favorito'}
            </button>

            {/* HLS ABR Quality Selector */}
            <div className="relative">
              <button
                type="button"
                data-tv-quality-trigger="true"
                onClick={() => setQualityMenuOpen((v) => !v)}
                aria-expanded={qualityMenuOpen}
                aria-label="Seleccionar calidad adaptativa HLS"
                className="tv-focusable inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-lg bg-[#131A24]/95 hover:bg-[#1B2432] border border-[#263244] text-xs xl:text-sm font-medium text-white whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-4 h-4 text-slate-300" />
                {activeQualityLabel}
              </button>

              {qualityMenuOpen && (
                <div
                  role="menu"
                  data-tv-focus-scope="active"
                  aria-label="Niveles de calidad HLS"
                  className="absolute bottom-full left-0 mb-2 w-52 rounded-xl bg-[#131A24] border border-[#263244] p-1.5 shadow-2xl z-40"
                >
                  {telemetry.levels.map((level) => {
                    const active = selectedQualityIndex === level.index;
                    return (
                      <button
                        key={level.index}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          onSelectQuality(level.index);
                          setQualityMenuOpen(false);
                        }}
                        className={`tv-focusable w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm text-left ${
                          active
                            ? 'bg-[#E11D48] text-white font-semibold'
                            : 'text-slate-200 hover:bg-[#1B2432]'
                        }`}
                      >
                        <span>{level.label}</span>
                        {level.bitrateKbps > 0 && (
                          <span className="font-mono text-xs opacity-80 tabular-nums">
                            {(level.bitrateKbps / 1000).toFixed(1)}M
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {hasServerProxy &&
              telemetry.engine !== 'tizen-avplay' &&
              telemetry.engine !== 'android-exoplayer' && (
                <button
                  type="button"
                  onClick={onToggleProxy}
                  aria-label="Alternar proxy de señal HLS"
                  className="tv-focusable inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-lg bg-[#131A24]/95 hover:bg-[#1B2432] border border-[#263244] text-xs xl:text-sm font-medium text-slate-200 whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {telemetry.usingProxy ? 'Proxy: Activo' : 'Proxy: Directo'}
                </button>
              )}

            <div className="lg:ml-auto flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenEpg}
                aria-label="Abrir guía EPG"
                className="tv-focusable inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-xs xl:text-sm font-semibold text-white whitespace-nowrap shrink-0"
              >
                <CalendarRange className="w-4 h-4" />
                Guía EPG
              </button>

              <button
                type="button"
                onClick={onToggleDrawer}
                aria-expanded={drawerOpen}
                aria-label="Abrir lista rápida de canales"
                className="tv-focusable inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-lg bg-[#131A24]/95 hover:bg-[#1B2432] border border-[#263244] text-xs xl:text-sm font-medium text-white whitespace-nowrap shrink-0"
              >
                <ListVideo className="w-4 h-4" />
                Canales
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Channel Switcher Drawer (right side overlay) */}
      {drawerOpen && (
        <div
          role="dialog"
          data-tv-focus-scope="active"
          aria-label="Lista rápida de canales"
          className="absolute top-0 right-0 bottom-0 z-40 w-[340px] max-w-[88vw] bg-[#0D131D]/96 border-l border-[#263244] flex flex-col backdrop-blur-md"
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#263244]">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                {favoritesOnlyZapping ? 'Canales favoritos' : 'Sintonía rápida'}
              </h2>
              <p className="text-xs text-slate-400 font-mono tabular-nums">
                {drawerChannels.length} señales disponibles
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleDrawer}
              aria-label="Cerrar lista rápida"
              className="tv-focusable p-2 rounded-lg text-slate-300 hover:text-white hover:bg-[#1B2432]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto tv-scroll p-3 space-y-1.5">
            {drawerChannels.map((item) => {
              const active = item.id === channel.id;
              const fav = favoriteIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  data-tv-active-channel={active ? 'true' : undefined}
                  onClick={() => {
                    onSelectChannel(item);
                    onToggleDrawer();
                  }}
                  className={`tv-focusable w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-lg text-left border ${
                    active
                      ? 'bg-[#1B2432] border-[#E11D48] text-white'
                      : 'bg-[#131A24]/70 hover:bg-[#1B2432] border-[#263244]/70 text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-sm font-semibold text-slate-300 tabular-nums w-8 shrink-0">
                      {item.number}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{item.name}</p>
                      <p className="text-xs text-slate-400 truncate">
                        {item.country} · <span className="capitalize">{item.category}</span>
                      </p>
                    </div>
                  </div>
                  {fav && <Star className="w-3.5 h-3.5 fill-[#E11D48] text-[#E11D48] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
};
