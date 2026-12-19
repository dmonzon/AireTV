import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Play,
  Star,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { Channel, EpgProgram, TvRegion } from '../types/tv';
import {
  buildTimelineSlots,
  formatClockTime,
  formatRemainingMinutes,
  getChannelEpgWindow,
  getCurrentProgram,
  getProgramProgress,
  getTimelineOriginMs,
  resolveEpgChannelActivation,
} from '../utils/epgEngine';

const HALF_HOUR_MS = 30 * 60 * 1000;
const SLOT_WIDTH_PX = 210;
const SLOT_COUNT = 10; // 5-hour interactive window

const REGIONS: TvRegion[] = [
  'Todos',
  'Puerto Rico',
  'Argentina',
  'México',
  'Colombia',
  'Chile',
  'Perú',
  'Panregional',
];

type EpgCategoryFilter = 'todos' | 'noticias' | 'deportes' | 'favoritos';

interface EpgGuideViewProps {
  channels: Channel[];
  epgPrograms: EpgProgram[];
  activeChannel: Channel;
  favoriteIds: string[];
  nowMs: number;
  onTuneChannel: (channel: Channel, goFullscreen: boolean) => void;
  onToggleFavorite: (channelId: string) => void;
  pipSlot: React.ReactNode;
}

export const EpgGuideView: React.FC<EpgGuideViewProps> = ({
  channels,
  epgPrograms,
  activeChannel,
  favoriteIds,
  nowMs,
  onTuneChannel,
  onToggleFavorite,
  pipSlot,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<EpgCategoryFilter>('todos');
  const [regionFilter, setRegionFilter] = useState<TvRegion>('Todos');
  const [offsetHalfHours, setOffsetHalfHours] = useState(0);

  const defaultFocusedProgram = useMemo(
    () => getCurrentProgram(epgPrograms, activeChannel.tvgId, nowMs),
    [epgPrograms, activeChannel.tvgId, nowMs]
  );

  const [inspected, setInspected] = useState<{
    channel: Channel;
    program: EpgProgram | null;
  }>({
    channel: activeChannel,
    program: defaultFocusedProgram,
  });

  const filteredChannels = useMemo(() => {
    return channels.filter((ch) => {
      if (categoryFilter === 'favoritos' && !favoriteIds.includes(ch.id)) {
        return false;
      }
      if (
        (categoryFilter === 'noticias' || categoryFilter === 'deportes') &&
        ch.category !== categoryFilter
      ) {
        return false;
      }
      if (regionFilter !== 'Todos' && ch.country !== regionFilter) {
        return false;
      }
      return true;
    });
  }, [channels, categoryFilter, regionFilter, favoriteIds]);

  const baseOriginMs = getTimelineOriginMs(nowMs) + offsetHalfHours * HALF_HOUR_MS;
  const slots = useMemo(
    () => buildTimelineSlots(baseOriginMs, SLOT_COUNT),
    [baseOriginMs]
  );
  const windowEndMs = baseOriginMs + SLOT_COUNT * HALF_HOUR_MS;
  const totalGridWidth = SLOT_COUNT * SLOT_WIDTH_PX;

  const nowOffsetPx =
    nowMs >= baseOriginMs && nowMs <= windowEndMs
      ? ((nowMs - baseOriginMs) / HALF_HOUR_MS) * SLOT_WIDTH_PX
      : null;

  const inspectedChannel =
    channels.find((c) => c.id === inspected.channel.id) ?? activeChannel;
  const inspectedProgram =
    inspected.program ??
    getCurrentProgram(epgPrograms, inspectedChannel.tvgId, nowMs);
  const inspectedIsFavorite = favoriteIds.includes(inspectedChannel.id);
  const inspectedIsNow =
    inspectedProgram !== null &&
    nowMs >= inspectedProgram.startMs &&
    nowMs < inspectedProgram.endMs;
  const inspectedProgress =
    inspectedProgram && inspectedIsNow
      ? getProgramProgress(inspectedProgram, nowMs)
      : 0;

  const handleEpgActivate = (ch: Channel, program: EpgProgram | null) => {
    setInspected({
      channel: ch,
      program: program ?? getCurrentProgram(epgPrograms, ch.tvgId, nowMs),
    });
    const { goFullscreen } = resolveEpgChannelActivation(ch.id, activeChannel.id);
    onTuneChannel(ch, goFullscreen);
  };

  const inspectedIsActive = inspectedChannel.id === activeChannel.id;

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-transparent">
      {/* Top Broadcast Preview Band (40% viewport height): Large Live Video (Left) + Program Inspection (Right) */}
      <div
        data-testid="epg-preview-panel"
        className="h-[40%] min-h-[260px] shrink-0 flex flex-col lg:flex-row border-b border-[#263244] bg-transparent overflow-hidden"
      >
        {/* Large Live PiP Video Window (explicit % width + full band height for Chromium 69 / Tizen 5.5) */}
        <div
          data-testid="epg-pip-frame"
          onClick={() => onTuneChannel(activeChannel, true)}
          className="relative w-full lg:w-[52%] h-full shrink-0 overflow-hidden border-b lg:border-b-0 lg:border-r border-[#263244] bg-transparent cursor-pointer"
        >
          {pipSlot}
          <div className="absolute bottom-3 left-3 right-3 z-30 flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#0A0E14]/82 border border-[#263244]/80 text-xs text-slate-200 pointer-events-none">
            <span className="font-mono font-semibold tabular-nums truncate">
              {activeChannel.number} · {activeChannel.name}
            </span>
            <span className="text-[#E11D48] font-semibold shrink-0 ml-2">
              En vivo · OK para pantalla completa
            </span>
          </div>
        </div>

        {/* Focused Program Detail Panel */}
        <div className="flex-1 h-full flex flex-col justify-between min-w-0 px-6 py-4 bg-[#0D131D] overflow-hidden">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-400 min-w-0">
                <span className="font-mono font-semibold text-white tabular-nums shrink-0">
                  Canal {inspectedChannel.number}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-200 font-medium truncate">{inspectedChannel.name}</span>
                <span aria-hidden="true">·</span>
                <span className="shrink-0">{inspectedChannel.country}</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize shrink-0">{inspectedChannel.category}</span>
              </div>
              {inspectedProgram && (
                <div className="flex items-center gap-2 text-xs font-mono text-slate-300 tabular-nums shrink-0">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {formatClockTime(inspectedProgram.startMs)} –{' '}
                    {formatClockTime(inspectedProgram.endMs)}
                  </span>
                  {inspectedIsNow && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#E11D48] font-medium">
                        {formatRemainingMinutes(inspectedProgram, nowMs)}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            <h2 className="font-display text-xl xl:text-2xl font-bold text-white mt-2 truncate">
              {inspectedProgram ? inspectedProgram.title : `${inspectedChannel.name} en vivo`}
            </h2>

            <p className="text-sm text-slate-300 mt-1.5 line-clamp-2 max-w-2xl leading-relaxed">
              {inspectedProgram ? inspectedProgram.description : inspectedChannel.description}
            </p>

            {inspectedIsNow && (
              <div className="mt-3 max-w-md h-1 bg-[#1B2432] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#E11D48]"
                  style={{ width: `${Math.max(4, inspectedProgress)}%` }}
                />
              </div>
            )}

            <p className="mt-2.5 text-xs text-slate-400">
              {inspectedIsActive
                ? 'Sintonizado en vista previa · Presiona OK otra vez en la guía para pantalla completa.'
                : 'Presiona OK una vez en la guía para previsualizar aquí y una segunda vez para pantalla completa.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 mt-3 shrink-0">
            <button
              type="button"
              onClick={() => onTuneChannel(inspectedChannel, true)}
              className="tv-focusable inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current" />
              Pantalla completa
            </button>

            <button
              type="button"
              onClick={() => onToggleFavorite(inspectedChannel.id)}
              aria-pressed={inspectedIsFavorite}
              className={`tv-focusable inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-lg border text-sm font-medium whitespace-nowrap shrink-0 ${
                inspectedIsFavorite
                  ? 'bg-[#E11D48]/15 border-[#E11D48] text-white'
                  : 'bg-[#131A24] hover:bg-[#1B2432] border-[#263244] text-slate-200'
              }`}
            >
              <Star
                className={`w-4 h-4 ${
                  inspectedIsFavorite ? 'fill-[#E11D48] text-[#E11D48]' : ''
                }`}
              />
              {inspectedIsFavorite ? 'En favoritos' : 'Favorito'}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Interactive Guide Panel (60% viewport height) */}
      <div
        data-testid="epg-guide-panel"
        className="h-[60%] min-h-0 flex flex-col bg-[#0A0E14] overflow-hidden"
      >
      {/* EPG Filter & Timeline Controls Bar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-6 py-2.5 border-b border-[#263244] bg-[#0A0E14]">
        <div className="flex flex-wrap items-center gap-3">
          {/* Category Segmented Control */}
          <div
            role="tablist"
            aria-label="Filtrar guía por categoría"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#131A24] border border-[#263244]"
          >
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'noticias', label: 'Noticias' },
                { id: 'deportes', label: 'Deportes' },
                { id: 'favoritos', label: 'Favoritos' },
              ] as const
            ).map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`tv-focusable px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#1B2432] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Region Selector */}
          <div className="flex items-center gap-2">
            <label htmlFor="epg-region-select" className="text-xs text-slate-400 whitespace-nowrap">
              Región
            </label>
            <select
              id="epg-region-select"
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value as TvRegion)}
              className="tv-focusable h-9 rounded-lg bg-[#131A24] border border-[#263244] px-3 text-xs font-medium text-white"
            >
              {REGIONS.map((region) => (
                <option key={region} value={region}>
                  {region}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Time Shift Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setOffsetHalfHours((v) => v - 4)}
            aria-label="Retroceder dos horas en la guía"
            className="tv-focusable inline-flex items-center gap-1 h-9 px-3 rounded-lg bg-[#131A24] hover:bg-[#1B2432] border border-[#263244] text-xs font-medium text-slate-200 whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            −2 h
          </button>
          <button
            type="button"
            onClick={() => setOffsetHalfHours(0)}
            className="tv-focusable h-9 px-3 rounded-lg bg-[#131A24] hover:bg-[#1B2432] border border-[#263244] text-xs font-medium text-white whitespace-nowrap shrink-0"
          >
            Ahora
          </button>
          <button
            type="button"
            onClick={() => setOffsetHalfHours((v) => v + 4)}
            aria-label="Avanzar dos horas en la guía"
            className="tv-focusable inline-flex items-center gap-1 h-9 px-3 rounded-lg bg-[#131A24] hover:bg-[#1B2432] border border-[#263244] text-xs font-medium text-slate-200 whitespace-nowrap shrink-0"
          >
            +2 h
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive 2D EPG Schedule Grid */}
      <div className="flex-1 overflow-auto tv-scroll relative">
        {filteredChannels.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full p-10 text-center">
            <p className="text-base font-medium text-white">
              No hay canales que coincidan con los filtros actuales.
            </p>
            <p className="text-sm text-slate-400 mt-1">
              Restablece el filtro de región o categoría para ver la programación completa.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('todos');
                setRegionFilter('Todos');
              }}
              className="tv-focusable mt-4 px-4 py-2 rounded-lg bg-[#E11D48] text-white text-sm font-semibold"
            >
              Mostrar todos los canales
            </button>
          </div>
        ) : (
          <div
            className="relative"
            style={{ minWidth: `${256 + totalGridWidth}px` }}
          >
            {/* Sticky Time Header */}
            <div className="sticky top-0 z-20 flex bg-[#0D131D] border-b border-[#263244]">
              <div className="sticky left-0 z-30 w-[256px] shrink-0 px-5 py-2.5 bg-[#0D131D] border-r border-[#263244] text-xs font-medium text-slate-400">
                Canal · Región
              </div>
              <div className="relative flex" style={{ width: `${totalGridWidth}px` }}>
                {slots.map((slotMs) => (
                  <div
                    key={slotMs}
                    style={{ width: `${SLOT_WIDTH_PX}px` }}
                    className="shrink-0 px-3 py-2.5 border-r border-[#263244]/50 font-mono text-xs text-slate-300 tabular-nums"
                  >
                    {formatClockTime(slotMs)}
                  </div>
                ))}
                {nowOffsetPx !== null && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 bottom-0 z-20 flex flex-col items-center"
                    style={{ left: `${nowOffsetPx}px`, transform: 'translateX(-50%)' }}
                  >
                    <span className="px-1.5 py-0.5 rounded-b bg-[#E11D48] font-mono text-[10px] font-semibold text-white tabular-nums">
                      {formatClockTime(nowMs)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Channel Rows */}
            <div className="relative divide-y divide-[#263244]/70">
              {/* Subtle Crimson Current-Time Hairline */}
              {nowOffsetPx !== null && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 bottom-0 z-[5] w-[1.5px] bg-[#E11D48]/35"
                  style={{ left: `${256 + nowOffsetPx}px` }}
                />
              )}

              {filteredChannels.map((ch) => {
                const rowPrograms = getChannelEpgWindow(
                  epgPrograms,
                  ch.tvgId,
                  baseOriginMs,
                  windowEndMs
                );
                const isLiveCh = ch.id === activeChannel.id;
                const isFav = favoriteIds.includes(ch.id);

                return (
                  <div key={ch.id} className="flex h-[74px] bg-[#0A0E14]">
                    {/* Sticky Channel Column */}
                    <button
                      type="button"
                      data-tv-epg-active-channel={isLiveCh ? 'true' : undefined}
                      onFocus={() =>
                        setInspected({
                          channel: ch,
                          program: getCurrentProgram(epgPrograms, ch.tvgId, nowMs),
                        })
                      }
                      onMouseEnter={() =>
                        setInspected({
                          channel: ch,
                          program: getCurrentProgram(epgPrograms, ch.tvgId, nowMs),
                        })
                      }
                      onClick={() => handleEpgActivate(ch, null)}
                      aria-label={
                        isLiveCh
                          ? `Abrir canal ${ch.number} ${ch.name} en pantalla completa`
                          : `Previsualizar canal ${ch.number} ${ch.name}`
                      }
                      className={`tv-focusable sticky left-0 z-10 w-[256px] shrink-0 flex items-center justify-between gap-2.5 px-4 border-r border-[#263244] text-left ${
                        isLiveCh
                          ? 'bg-[#161F2E] border-l-2 border-l-[#E11D48]'
                          : 'bg-[#0D131D] hover:bg-[#131A24]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-sm font-semibold text-slate-300 tabular-nums w-8 shrink-0">
                          {ch.number}
                        </span>
                        <span
                          className="w-9 h-6 rounded bg-[#1B2432] border flex items-center justify-center font-display text-[11px] font-bold text-white shrink-0"
                          style={{ borderColor: ch.accentHex }}
                        >
                          {ch.shortCode}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">
                            {ch.name}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {isLiveCh ? (
                              <span className="text-[#E11D48] font-medium">
                                En vista previa · OK pantalla completa
                              </span>
                            ) : (
                              <>
                                {ch.country} · <span className="capitalize">{ch.category}</span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>
                      {isFav && (
                        <Star className="w-3.5 h-3.5 fill-[#E11D48] text-[#E11D48] shrink-0" />
                      )}
                    </button>

                    {/* Timeline Programs Track */}
                    <div
                      className="relative flex-1 bg-[#0A0E14]"
                      style={{ width: `${totalGridWidth}px` }}
                    >
                      {rowPrograms.length === 0 ? (
                        <button
                          type="button"
                          onFocus={() => setInspected({ channel: ch, program: null })}
                          onClick={() => handleEpgActivate(ch, null)}
                          className="tv-focusable absolute inset-1.5 rounded-lg bg-[#131A24]/70 border border-[#263244]/70 px-3.5 flex items-center justify-between text-left"
                        >
                          <span className="text-sm text-slate-300 truncate">
                            {ch.name} — Transmisión continua abierta
                          </span>
                          <span className="text-xs text-slate-500">Sin datos XMLTV</span>
                        </button>
                      ) : (
                        rowPrograms.map((prog) => {
                          const clampedStart = Math.max(prog.startMs, baseOriginMs);
                          const clampedEnd = Math.min(prog.endMs, windowEndMs);
                          const leftPx =
                            ((clampedStart - baseOriginMs) / HALF_HOUR_MS) *
                            SLOT_WIDTH_PX;
                          const widthPx = Math.max(
                            92,
                            ((clampedEnd - clampedStart) / HALF_HOUR_MS) *
                              SLOT_WIDTH_PX -
                              6
                          );
                          const isAiringNow =
                            nowMs >= prog.startMs && nowMs < prog.endMs;
                          const isSelected = inspectedProgram?.id === prog.id;

                          return (
                            <button
                              key={prog.id}
                              type="button"
                              onFocus={() => setInspected({ channel: ch, program: prog })}
                              onMouseEnter={() =>
                                setInspected({ channel: ch, program: prog })
                              }
                              onClick={() => handleEpgActivate(ch, prog)}
                              style={{
                                left: `${leftPx + 3}px`,
                                width: `${widthPx}px`,
                              }}
                              aria-label={`${prog.title} en ${ch.name} de ${formatClockTime(
                                prog.startMs
                              )} a ${formatClockTime(prog.endMs)}`}
                              className={`tv-focusable absolute top-1.5 bottom-1.5 rounded-lg px-3 py-2 text-left overflow-hidden flex flex-col justify-center border ${
                                isSelected
                                  ? 'bg-[#1F2A3C] border-[#F8FAFC]/80'
                                  : isAiringNow
                                    ? 'bg-[#151E2C] border-[#33435B]'
                                    : 'bg-[#101620] hover:bg-[#151E2C] border-[#263244]/80'
                              }`}
                            >
                              <p className="text-sm font-medium text-white truncate">
                                {prog.title}
                              </p>
                              <p className="text-[11px] text-slate-400 font-mono tabular-nums truncate mt-0.5">
                                {formatClockTime(prog.startMs)} –{' '}
                                {formatClockTime(prog.endMs)} · {prog.category}
                                {isAiringNow ? ' · En vivo' : ''}
                              </p>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      </div>
    </div>
  );
};
