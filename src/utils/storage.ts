import type {
  Channel,
  ChannelCategory,
  EpgProgram,
  MediaSource,
  TvPreferences,
  TvRegion,
} from '../types/tv';

const STORAGE_PREFIX = 'airetv.v1.';

const KEYS = {
  PREFS: `${STORAGE_PREFIX}prefs`,
  SOURCES: `${STORAGE_PREFIX}sources`,
  IMPORTED_CHANNELS: `${STORAGE_PREFIX}imported_channels`,
  IMPORTED_EPG: `${STORAGE_PREFIX}imported_epg`,
} as const;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_CATEGORIES = new Set<ChannelCategory>([
  'noticias',
  'deportes',
  'general',
  'cultural',
]);
const VALID_REGIONS = new Set<Exclude<TvRegion, 'Todos'>>([
  'Puerto Rico',
  'Argentina',
  'México',
  'Colombia',
  'Chile',
  'Perú',
  'Panregional',
]);
const VALID_ORIGINS = new Set<MediaSource['origin']>(['url', 'file', 'text']);

const MAX_IMPORTED_CHANNELS = 2000;
const MAX_MEDIA_SOURCES = 100;
const MAX_CUSTOM_STREAMS = 500;
const MAX_ID_LIST = 2000;

export const DEFAULT_PREFERENCES: TvPreferences = {
  favoriteIds: ['dw-es', 'ar-canal26', 'mx-claro-sports', 'co-senal-colombia'],
  hiddenChannelIds: [],
  customStreamUrls: {},
  lastChannelId: 'dw-es',
  startupChannelId: null,
  favoritesOnlyZapping: false,
  preferredQuality: 'auto',
  useServerProxyByDefault: false,
  muted: false,
  volume: 0.85,
};

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly on restricted TV browsers.
  }
}

function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username || parsed.password || !parsed.hostname) {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

function sanitizeStringArray(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return fallback;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string') {
      const clean = item.trim().slice(0, 120);
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
        if (out.length >= MAX_ID_LIST) break;
      }
    }
  }
  return out;
}

function sanitizeStreamMap(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(k) || k.length === 0 || k.length > 120) continue;
    const safeUrl = sanitizeHttpUrl(v);
    if (safeUrl) {
      result[k] = safeUrl;
      count += 1;
      if (count >= MAX_CUSTOM_STREAMS) break;
    }
  }
  return result;
}

function sanitizePreferences(raw: unknown): TvPreferences {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_PREFERENCES };
  }
  const obj = raw as Record<string, unknown>;
  const rawVolume = typeof obj.volume === 'number' && Number.isFinite(obj.volume)
    ? Math.max(0, Math.min(1, obj.volume))
    : DEFAULT_PREFERENCES.volume;

  const preferredQuality: TvPreferences['preferredQuality'] =
    obj.preferredQuality === 'auto' ||
    (typeof obj.preferredQuality === 'number' &&
      Number.isInteger(obj.preferredQuality) &&
      obj.preferredQuality >= -1 &&
      obj.preferredQuality <= 20)
      ? obj.preferredQuality
      : DEFAULT_PREFERENCES.preferredQuality;

  return {
    favoriteIds: sanitizeStringArray(obj.favoriteIds, DEFAULT_PREFERENCES.favoriteIds),
    hiddenChannelIds: sanitizeStringArray(obj.hiddenChannelIds, []),
    customStreamUrls: sanitizeStreamMap(obj.customStreamUrls),
    lastChannelId:
      typeof obj.lastChannelId === 'string' && obj.lastChannelId.trim()
        ? obj.lastChannelId.trim().slice(0, 120)
        : DEFAULT_PREFERENCES.lastChannelId,
    startupChannelId:
      typeof obj.startupChannelId === 'string' && obj.startupChannelId.trim()
        ? obj.startupChannelId.trim().slice(0, 120)
        : null,
    favoritesOnlyZapping:
      typeof obj.favoritesOnlyZapping === 'boolean'
        ? obj.favoritesOnlyZapping
        : DEFAULT_PREFERENCES.favoritesOnlyZapping,
    preferredQuality,
    useServerProxyByDefault:
      typeof obj.useServerProxyByDefault === 'boolean'
        ? obj.useServerProxyByDefault
        : DEFAULT_PREFERENCES.useServerProxyByDefault,
    muted: typeof obj.muted === 'boolean' ? obj.muted : DEFAULT_PREFERENCES.muted,
    volume: rawVolume,
  };
}

function sanitizeMediaSources(raw: unknown): MediaSource[] {
  if (!Array.isArray(raw)) return [];
  const out: MediaSource[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== 'string' || !obj.id.trim()) continue;
    if (obj.type !== 'm3u' && obj.type !== 'xmltv') continue;
    if (typeof obj.name !== 'string' || !obj.name.trim()) continue;
    const origin = VALID_ORIGINS.has(obj.origin as MediaSource['origin'])
      ? (obj.origin as MediaSource['origin'])
      : 'text';
    const safeUrl = obj.url !== undefined ? sanitizeHttpUrl(obj.url) : null;

    out.push({
      id: obj.id.trim().slice(0, 120),
      type: obj.type,
      name: obj.name.trim().slice(0, 120),
      origin,
      ...(safeUrl ? { url: safeUrl } : {}),
      enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
      itemCount:
        typeof obj.itemCount === 'number' && Number.isFinite(obj.itemCount) && obj.itemCount >= 0
          ? Math.floor(obj.itemCount)
          : 0,
      updatedAt:
        typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
          ? obj.updatedAt
          : Date.now(),
    });
    if (out.length >= MAX_MEDIA_SOURCES) break;
  }
  return out;
}

function sanitizeChannels(raw: unknown): Channel[] {
  if (!Array.isArray(raw)) return [];
  const out: Channel[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== 'string' || !obj.id.trim()) continue;
    if (typeof obj.name !== 'string' || !obj.name.trim()) continue;
    const safeStreamUrl = sanitizeHttpUrl(obj.streamUrl);
    if (!safeStreamUrl) continue;

    const safeFallback =
      obj.fallbackStreamUrl !== undefined
        ? sanitizeHttpUrl(obj.fallbackStreamUrl)
        : null;
    const country = VALID_REGIONS.has(obj.country as Exclude<TvRegion, 'Todos'>)
      ? (obj.country as Exclude<TvRegion, 'Todos'>)
      : 'Panregional';
    const category = VALID_CATEGORIES.has(obj.category as ChannelCategory)
      ? (obj.category as ChannelCategory)
      : 'general';
    const accentHex =
      typeof obj.accentHex === 'string' && HEX_COLOR_RE.test(obj.accentHex.trim())
        ? obj.accentHex.trim()
        : '#E11D48';

    out.push({
      id: obj.id.trim().slice(0, 120),
      number:
        typeof obj.number === 'number' && Number.isFinite(obj.number) && obj.number > 0
          ? Math.floor(obj.number)
          : 500 + out.length,
      name: obj.name.trim().slice(0, 80),
      shortCode:
        typeof obj.shortCode === 'string' && obj.shortCode.trim()
          ? obj.shortCode.trim().slice(0, 6)
          : 'TV',
      country,
      city:
        typeof obj.city === 'string' && obj.city.trim()
          ? obj.city.trim().slice(0, 48)
          : country,
      category,
      streamUrl: safeStreamUrl,
      ...(safeFallback ? { fallbackStreamUrl: safeFallback } : {}),
      useProxy: typeof obj.useProxy === 'boolean' ? obj.useProxy : false,
      tvgId:
        typeof obj.tvgId === 'string' && obj.tvgId.trim()
          ? obj.tvgId.trim().slice(0, 120)
          : obj.id.trim().slice(0, 120),
      language:
        typeof obj.language === 'string' && obj.language.trim()
          ? obj.language.trim().slice(0, 32)
          : 'Español',
      resolutionHint:
        typeof obj.resolutionHint === 'string' && obj.resolutionHint.trim()
          ? obj.resolutionHint.trim().slice(0, 24)
          : 'HLS ABR',
      description:
        typeof obj.description === 'string' && obj.description.trim()
          ? obj.description.trim().slice(0, 240)
          : `Señal Free-to-Air (${country})`,
      accentHex,
      sourceId:
        typeof obj.sourceId === 'string' && obj.sourceId.trim()
          ? obj.sourceId.trim().slice(0, 120)
          : 'imported',
    });

    if (out.length >= MAX_IMPORTED_CHANNELS) break;
  }
  return out;
}

export function loadPreferences(): TvPreferences {
  const stored = safeRead<unknown>(KEYS.PREFS, {});
  return sanitizePreferences(stored);
}

export function savePreferences(prefs: TvPreferences): void {
  safeWrite(KEYS.PREFS, prefs);
}

export function loadMediaSources(): MediaSource[] {
  const stored = safeRead<unknown>(KEYS.SOURCES, []);
  return sanitizeMediaSources(stored);
}

export function saveMediaSources(sources: MediaSource[]): void {
  safeWrite(KEYS.SOURCES, sources);
}

export function loadImportedChannels(): Channel[] {
  const stored = safeRead<unknown>(KEYS.IMPORTED_CHANNELS, []);
  return sanitizeChannels(stored);
}

export function saveImportedChannels(channels: Channel[]): void {
  safeWrite(KEYS.IMPORTED_CHANNELS, channels);
}

export function loadImportedEpg(): EpgProgram[] {
  const stored = safeRead<EpgProgram[]>(KEYS.IMPORTED_EPG, []);
  return Array.isArray(stored) ? stored : [];
}

export function saveImportedEpg(programs: EpgProgram[]): void {
  safeWrite(KEYS.IMPORTED_EPG, programs);
}

export interface LocalBackupPayload {
  version: 1;
  exportedAt: string;
  preferences: TvPreferences;
  sources: MediaSource[];
  importedChannels: Channel[];
}

export function buildLocalBackup(
  preferences: TvPreferences,
  sources: MediaSource[],
  importedChannels: Channel[]
): string {
  const payload: LocalBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    preferences,
    sources,
    importedChannels,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseLocalBackup(rawJson: string): LocalBackupPayload | null {
  if (!rawJson || rawJson.length > 2 * 1024 * 1024) return null;
  try {
    const parsed = JSON.parse(rawJson) as Partial<LocalBackupPayload>;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 1 || !parsed.preferences) {
      return null;
    }
    return {
      version: 1,
      exportedAt:
        typeof parsed.exportedAt === 'string'
          ? parsed.exportedAt.slice(0, 64)
          : new Date().toISOString(),
      preferences: sanitizePreferences(parsed.preferences),
      sources: sanitizeMediaSources(parsed.sources),
      importedChannels: sanitizeChannels(parsed.importedChannels),
    };
  } catch {
    return null;
  }
}
