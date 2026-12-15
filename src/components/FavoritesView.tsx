import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Home,
  Play,
  Star,
  Trash2,
} from 'lucide-react';
import React, { useState } from 'react';
import type { Channel, EpgProgram } from '../types/tv';
import { formatClockTime, getCurrentProgram } from '../utils/epgEngine';

interface FavoritesViewProps {
  channels: Channel[];
  epgPrograms: EpgProgram[];
  favoriteIds: string[];
  activeChannelId: string;
  startupChannelId: string | null;
  favoritesOnlyZapping: boolean;
  nowMs: number;
  onTuneChannel: (channel: Channel) => void;
  onRemoveFavorite: (channelId: string) => void;
  onReorderFavorite: (channelId: string, direction: 'up' | 'down') => void;
  onSetStartupChannel: (channelId: string | null) => void;
  onToggleFavoritesOnlyZapping: () => void;
  onExploreChannels: () => void;
}

export const FavoritesView: React.FC<FavoritesViewProps> = ({
  channels,
  epgPrograms,
  favoriteIds,
  activeChannelId,
  startupChannelId,
  favoritesOnlyZapping,
  nowMs,
  onTuneChannel,
  onRemoveFavorite,
  onReorderFavorite,
  onSetStartupChannel,
  onToggleFavoritesOnlyZapping,
  onExploreChannels,
}) => {
  const [reorderMode, setReorderMode] = useState(false);

  const channelMap = new Map(channels.map((c) => [c.id, c]));
  const orderedFavorites = favoriteIds
    .map((id) => channelMap.get(id))
    .filter((ch): ch is Channel => Boolean(ch));

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-[#0A0E14]">
      {/* Header & Favorites Preferences */}
      <div className="shrink-0 px-8 pt-7 pb-5 border-b border-[#263244] bg-[#0D131D]/60">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-white">
              Mis Favoritos
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Ordena tus emisoras preferidas para control remoto, define tu canal de inicio y personaliza el zapping.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onToggleFavoritesOnlyZapping}
              aria-pressed={favoritesOnlyZapping}
              className={`tv-focusable inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg border text-sm font-medium whitespace-nowrap shrink-0 ${
                favoritesOnlyZapping
                  ? 'bg-[#E11D48]/15 border-[#E11D48] text-white'
                  : 'bg-[#131A24] hover:bg-[#1B2432] border-[#263244] text-slate-200'
              }`}
            >
              Zapping CH+/−: {favoritesOnlyZapping ? 'Solo favoritos' : 'Todos los canales'}
            </button>

            <button
              type="button"
              onClick={() => setReorderMode((v) => !v)}
              aria-pressed={reorderMode}
              disabled={orderedFavorites.length < 2}
              className={`tv-focusable inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg border text-sm font-semibold whitespace-nowrap shrink-0 disabled:opacity-40 ${
                reorderMode
                  ? 'bg-[#E11D48] border-[#E11D48] text-white'
                  : 'bg-[#131A24] hover:bg-[#1B2432] border-[#263244] text-white'
              }`}
            >
              <ArrowUpDown className="w-4 h-4" />
              {reorderMode ? 'Finalizar orden' : 'Reordenar lista'}
            </button>
          </div>
        </div>
      </div>

      {/* Favorites List or Guided Empty State */}
      <div className="flex-1 overflow-y-auto tv-scroll px-8 py-6">
        {orderedFavorites.length === 0 ? (
          <div className="max-w-xl mx-auto mt-10 rounded-xl border border-[#263244] bg-[#131A24] p-8 text-center">
            <Star className="w-8 h-8 text-slate-400 mx-auto" />
            <h2 className="font-display text-xl font-bold text-white mt-4">
              Aún no tienes canales favoritos
            </h2>
            <p className="text-sm text-slate-400 mt-2 leading-relaxed">
              Pulsa el botón estrella en cualquier canal o presiona la tecla F (botón rojo en Tizen) mientras ves TV en vivo para construir tu parrilla personal.
            </p>
            <button
              type="button"
              onClick={onExploreChannels}
              className="tv-focusable mt-6 px-5 py-2.5 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold"
            >
              Explorar canales regionales
            </button>
          </div>
        ) : (
          <div className="max-w-5xl space-y-3" data-testid="favorites-list">
            {orderedFavorites.map((ch, idx) => {
              const current = getCurrentProgram(epgPrograms, ch.tvgId, nowMs);
              const isStartup = startupChannelId === ch.id;
              const isPlaying = activeChannelId === ch.id;

              return (
                <div
                  key={ch.id}
                  data-favorite-id={ch.id}
                  className={`flex flex-wrap items-center justify-between gap-4 rounded-xl px-5 py-4 border bg-[#131A24] ${
                    isPlaying ? 'border-[#E11D48]' : 'border-[#263244]'
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <span className="font-mono text-lg font-semibold text-slate-400 tabular-nums w-8 shrink-0">
                      #{idx + 1}
                    </span>

                    <span
                      className="w-11 h-8 rounded-lg bg-[#1B2432] border flex items-center justify-center font-display text-xs font-bold text-white shrink-0"
                      style={{ borderColor: ch.accentHex }}
                    >
                      {ch.shortCode}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2.5">
                        <h2 className="font-display text-lg font-bold text-white truncate">
                          {ch.name}
                        </h2>
                        {isStartup && (
                          <span className="text-xs font-medium text-emerald-400 whitespace-nowrap">
                            · Canal de inicio
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 truncate mt-0.5">
                        <span className="font-mono tabular-nums">CH {ch.number}</span> ·{' '}
                        {ch.country} · <span className="capitalize">{ch.category}</span>
                        {current && (
                          <>
                            {' '}
                            · Ahora: <span className="text-slate-200">{current.title}</span> (
                            {formatClockTime(current.startMs)}–{formatClockTime(current.endMs)})
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    {(reorderMode || orderedFavorites.length > 1) && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onReorderFavorite(ch.id, 'up')}
                          aria-label={`Subir ${ch.name} en favoritos`}
                          className={`tv-focusable inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg border disabled:opacity-30 ${
                            reorderMode
                              ? 'bg-[#E11D48]/20 border-[#E11D48] text-white'
                              : 'bg-[#1B2432] hover:bg-[#253143] border-[#263244] text-slate-200'
                          }`}
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === orderedFavorites.length - 1}
                          onClick={() => onReorderFavorite(ch.id, 'down')}
                          aria-label={`Bajar ${ch.name} en favoritos`}
                          className={`tv-focusable inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg border disabled:opacity-30 ${
                            reorderMode
                              ? 'bg-[#E11D48]/20 border-[#E11D48] text-white'
                              : 'bg-[#1B2432] hover:bg-[#253143] border-[#263244] text-slate-200'
                          }`}
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => onSetStartupChannel(isStartup ? null : ch.id)}
                      aria-pressed={isStartup}
                      aria-label={
                        isStartup
                          ? `Quitar ${ch.name} como canal de inicio`
                          : `Fijar ${ch.name} como canal de inicio`
                      }
                      className={`tv-focusable inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border text-xs font-medium whitespace-nowrap ${
                        isStartup
                          ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                          : 'bg-[#1B2432] hover:bg-[#253143] border-[#263244] text-slate-200'
                      }`}
                    >
                      <Home className="w-3.5 h-3.5" />
                      {isStartup ? 'Inicio fijado' : 'Fijar inicio'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onTuneChannel(ch)}
                      aria-label={`Sintonizar ${ch.name}`}
                      className="tv-focusable inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Ver
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemoveFavorite(ch.id)}
                      aria-label={`Eliminar ${ch.name} de favoritos`}
                      className="tv-focusable inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg bg-[#1B2432] hover:bg-red-950/70 border border-[#263244] hover:border-red-500/50 text-slate-300 hover:text-red-300"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
