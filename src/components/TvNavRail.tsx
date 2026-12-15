import {
  CalendarRange,
  Newspaper,
  Settings2,
  Star,
  Trophy,
  Tv,
  WifiOff,
} from 'lucide-react';
import React from 'react';
import type { TvNavView } from '../types/tv';
import { formatClockTime } from '../utils/epgEngine';

interface TvNavRailProps {
  activeView: TvNavView;
  onSelectView: (view: TvNavView) => void;
  favoritesCount: number;
  nowMs: number;
  isOnline: boolean;
  compact: boolean;
}

const NAV_ITEMS: Array<{
  id: TvNavView;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'live', label: 'En Vivo', shortcut: 'TV', icon: Tv },
  { id: 'epg', label: 'Guía EPG', shortcut: 'G', icon: CalendarRange },
  { id: 'noticias', label: 'Noticias', shortcut: 'N', icon: Newspaper },
  { id: 'deportes', label: 'Deportes', shortcut: 'D', icon: Trophy },
  { id: 'favoritos', label: 'Favoritos', shortcut: 'F', icon: Star },
  { id: 'fuentes', label: 'Fuentes y TV', shortcut: 'S', icon: Settings2 },
];

export const TvNavRail: React.FC<TvNavRailProps> = ({
  activeView,
  onSelectView,
  favoritesCount,
  nowMs,
  isOnline,
  compact,
}) => {
  return (
    <aside
      aria-label="Navegación principal Smart TV"
      className={`shrink-0 h-full bg-[#0D131D]/95 border-r border-[#263244] flex flex-col justify-between transition-all duration-200 ${
        compact ? 'w-[72px] px-2.5 py-5' : 'w-[72px] md:w-[228px] px-2.5 md:px-4 py-5 md:py-6'
      }`}
    >
      <div>
        {/* Brand Wordmark */}
        <div
          className={`flex items-center mb-7 ${
            compact ? 'justify-center px-0' : 'justify-center md:justify-between md:px-2'
          }`}
        >
          <button
            type="button"
            onClick={() => onSelectView('live')}
            aria-label="AireTV Inicio En Vivo"
            className="tv-focusable flex items-center gap-2.5 rounded-lg py-1 px-1 text-left"
          >
            <span className="w-8 h-8 rounded-lg bg-[#1B2432] border border-[#263244] flex items-center justify-center font-display font-bold text-white text-base shrink-0">
              A
            </span>
            {!compact && (
              <span className="hidden md:inline font-display font-bold text-xl tracking-tight text-white whitespace-nowrap">
                AireTV
              </span>
            )}
          </button>

          {!compact && (
            <span
              className="hidden md:inline font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap"
              aria-label="Hora actual"
            >
              {formatClockTime(nowMs)}
            </span>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex flex-col gap-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={item.label}
                className={`tv-focusable group flex items-center rounded-lg min-h-[46px] py-2.5 text-sm font-medium whitespace-nowrap ${
                  isActive
                    ? 'bg-[#1B2432] text-white border border-[#33435B]'
                    : 'text-slate-300 hover:text-white hover:bg-[#131A24] border border-transparent'
                } ${compact ? 'justify-center px-0' : 'justify-center md:justify-between px-0 md:px-3'}`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      isActive ? 'text-[#E11D48]' : 'text-slate-400 group-hover:text-slate-200'
                    }`}
                  />
                  {!compact && <span className="hidden md:inline truncate">{item.label}</span>}
                </span>

                {!compact && item.id === 'favoritos' && (
                  <span className="hidden md:inline font-mono text-xs text-slate-400 tabular-nums">
                    {favoritesCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom status / remote key hint */}
      <div className="space-y-3">
        {!isOnline && (
          <div
            role="status"
            className="flex items-center justify-center md:justify-start gap-2 rounded-lg bg-amber-500/15 border border-amber-500/30 px-2.5 py-2 text-xs text-amber-300"
          >
            <WifiOff className="w-4 h-4 shrink-0" />
            {!compact && <span className="hidden md:inline">Sin conexión — caché local</span>}
          </div>
        )}

        {!compact && (
          <div className="hidden md:block border-t border-[#263244] pt-3.5 px-2 text-xs text-slate-400 space-y-1.5">
            <p className="font-medium text-slate-300">Control remoto</p>
            <p className="leading-relaxed">
              Flechas: Navegar · Enter: Sintonizar · CH+/−: Cambiar · G: Guía · F: Favorito
            </p>
          </div>
        )}
      </div>
    </aside>
  );
};
