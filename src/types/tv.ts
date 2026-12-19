export type TvRegion =
  | 'Todos'
  | 'Puerto Rico'
  | 'Argentina'
  | 'México'
  | 'Colombia'
  | 'Chile'
  | 'Perú'
  | 'Panregional';

export type ChannelCategory = 'noticias' | 'deportes' | 'general' | 'cultural';

export type TvNavView =
  | 'live'
  | 'epg'
  | 'noticias'
  | 'deportes'
  | 'favoritos'
  | 'fuentes';

export interface Channel {
  id: string;
  number: number;
  name: string;
  shortCode: string;
  country: Exclude<TvRegion, 'Todos'>;
  city: string;
  category: ChannelCategory;
  streamUrl: string;
  alternateStreamUrl?: string;
  fallbackStreamUrl?: string;
  useProxy?: boolean;
  tvgId: string;
  language: string;
  resolutionHint: string;
  description: string;
  accentHex: string;
  sourceId: string; // 'builtin' or MediaSource.id
}

export interface EpgProgram {
  id: string;
  channelTvgId: string;
  title: string;
  subtitle?: string;
  category: string;
  description: string;
  startMs: number;
  endMs: number;
  isLive?: boolean;
}

export interface MediaSource {
  id: string;
  type: 'm3u' | 'xmltv';
  name: string;
  origin: 'url' | 'file' | 'text';
  url?: string;
  enabled: boolean;
  itemCount: number;
  updatedAt: number;
}

export interface TvPreferences {
  favoriteIds: string[];
  hiddenChannelIds: string[];
  customStreamUrls: Record<string, string>;
  lastChannelId: string;
  startupChannelId: string | null;
  favoritesOnlyZapping: boolean;
  preferredQuality: 'auto' | number;
  useServerProxyByDefault: boolean;
  muted: boolean;
  volume: number;
}

export interface HlsQualityLevel {
  index: number; // -1 for Auto
  label: string;
  height: number;
  bitrateKbps: number;
}

export type StreamStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'buffering'
  | 'reconnecting'
  | 'error';

export type RemoteAction =
  | 'UP'
  | 'DOWN'
  | 'LEFT'
  | 'RIGHT'
  | 'SELECT'
  | 'BACK'
  | 'CHANNEL_UP'
  | 'CHANNEL_DOWN'
  | 'GUIDE'
  | 'INFO'
  | 'FAVORITE'
  | 'MUTE'
  | 'PLAY_PAUSE'
  | 'RED'
  | 'GREEN'
  | 'YELLOW'
  | 'BLUE';
