import { Play, Search, Star } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { Channel, EpgProgram, TvRegion } from '../types/tv';
import {
  formatClockTime,
  getCurrentProgram,
  getProgramProgress,
} from '../utils/epgEngine';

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

interface ChannelDirectoryViewProps {
  mode: 'noticias' | 'deportes';
  channels: Channel[];
  epgPrograms: EpgProgram[];
  activeChannelId: string;
  favoriteIds: string[];
  nowMs: number;
  onTuneChannel: (channel: Channel) => void;
  onToggleFavorite: (channelId: string) => void;
}

export const ChannelDirectoryView: React.FC<ChannelDirectoryViewProps> = ({
  mode,
  channels,
  epgPrograms,
  activeChannelId,
  favoriteIds,
  nowMs,
  onTuneChannel,
  onToggleFavorite,
}) => {
  const [region, setRegion] = useState<TvRegion>('Todos');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return channels.filter((ch) => {
      if (ch.category !== mode) return false;
      if (region !== 'Todos' && ch.country !== region) return false;
      if (q) {
        const hay = `${ch.name} ${ch.country} ${ch.city} ${ch.description} ${ch.number}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [channels, mode, region, query]);

  const title =
    mode === 'noticias'
      ? 'Noticias Regionales en Vivo'
      : 'Deportes Abiertos en Directo';
  const subtitle =
    mode === 'noticias'
      ? 'Señales informativas públicas y regionales de Latinoamérica en streaming adaptativo HLS.'
      : 'Cobertura deportiva Free-to-Air, torneos federales, ciclismo, fútbol regional y eventos en directo.';

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-[#0A0E14]">
      {/* Header & Regional Controls */}
      <div className="shrink-0 px-8 pt-7 pb-5 border-b border-[#263244] bg-[#0D131D]/60">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-white">{title}</h1>
            <p className="text-sm text-slate-400 mt-1 max-w-2xl">{subtitle}</p>
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-72">
            <label htmlFor={`search-${mode}`} className="sr-only">
              Buscar canal en {mode}
            </label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id={`search-${mode}`}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar emisora, ciudad o país…"
              className="tv-focusable w-full h-11 pl-10 pr-4 rounded-lg bg-[#131A24] border border-[#263244] text-sm text-white placeholder:text-slate-500"
            />
          </div>
        </div>

        {/* Regional Filter Bar */}
        <div
          role="tablist"
          aria-label="Filtrar canales por país o región"
          className="flex flex-wrap items-center gap-1.5 mt-5"
        >
          {REGIONS.map((item) => {
            const active = region === item;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRegion(item)}
                className={`tv-focusable min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-[#1B2432] border-[#F8FAFC]/40 text-white'
                    : 'bg-[#131A24] hover:bg-[#1B2432] border-[#263244] text-slate-300'
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>
      </div>

      {/* Channel Grid */}
      <div className="flex-1 overflow-y-auto tv-scroll px-8 py-6">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center border border-[#263244] rounded-xl bg-[#131A24]/40 p-8">
            <p className="text-base font-semibold text-white">
              No se encontraron emisoras de {mode} para esta selección.
            </p>
            <p className="text-sm text-slate-400 mt-1">
              Puedes cambiar de país o importar una lista M3U regional en Fuentes y TV.
            </p>
            <button
              type="button"
              onClick={() => {
                setRegion('Todos');
                setQuery('');
              }}
              className="tv-focusable mt-4 px-4 py-2 rounded-lg bg-[#E11D48] text-white text-sm font-semibold"
            >
              Ver toda Latinoamérica
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filtered.map((ch) => {
              const current = getCurrentProgram(epgPrograms, ch.tvgId, nowMs);
              const progress = current ? getProgramProgress(current, nowMs) : 0;
              const isPlaying = ch.id === activeChannelId;
              const isFav = favoriteIds.includes(ch.id);

              return (
                <article
                  key={ch.id}
                  className={`flex flex-col justify-between rounded-xl p-5 border bg-[#131A24] ${
                    isPlaying ? 'border-[#E11D48]' : 'border-[#263244]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-11 h-9 rounded-lg bg-[#1B2432] border flex items-center justify-center font-display text-xs font-bold text-white shrink-0"
                          style={{ borderColor: ch.accentHex }}
                        >
                          {ch.shortCode}
                        </span>
                        <div className="min-w-0">
                          <h2 className="font-display text-lg font-bold text-white truncate">
                            {ch.name}
                          </h2>
                          <p className="text-xs text-slate-400 truncate">
                            <span className="font-mono tabular-nums text-slate-300">
                              CH {ch.number}
                            </span>{' '}
                            · {ch.country} · {ch.resolutionHint}
                          </p>
                        </div>
                      </div>

                      {isPlaying && (
                        <span className="text-xs font-semibold text-[#E11D48] whitespace-nowrap shrink-0">
                          Sintonizado
                        </span>
                      )}
                    </div>

                    {/* Current EPG slot */}
                    <div className="mt-4 pt-3.5 border-t border-[#263244]">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-100 truncate">
                          {current ? current.title : 'Transmisión continua en vivo'}
                        </p>
                        {current && (
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                            {formatClockTime(current.startMs)}–{formatClockTime(current.endMs)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                        {current ? current.description : ch.description}
                      </p>
                      <div className="mt-3 h-1 w-full bg-[#1B2432] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#E11D48]"
                          style={{ width: `${Math.max(8, progress)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="flex items-center gap-2.5 mt-5">
                    <button
                      type="button"
                      onClick={() => onTuneChannel(ch)}
                      aria-label={`Ver ${ch.name} en vivo`}
                      className="tv-focusable flex-1 inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold whitespace-nowrap"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Ver en vivo
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(ch.id)}
                      aria-pressed={isFav}
                      aria-label={
                        isFav
                          ? `Quitar ${ch.name} de favoritos`
                          : `Agregar ${ch.name} a favoritos`
                      }
                      className={`tv-focusable inline-flex items-center justify-center min-h-[42px] min-w-[44px] px-3 rounded-lg border ${
                        isFav
                          ? 'bg-[#E11D48]/15 border-[#E11D48] text-[#E11D48]'
                          : 'bg-[#1B2432] hover:bg-[#243043] border-[#263244] text-slate-300'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
