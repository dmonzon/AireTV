import type { Channel, ChannelCategory, TvRegion } from '../types/tv';

const REGION_KEYWORDS: Array<{ region: Exclude<TvRegion, 'Todos'>; patterns: RegExp[] }> = [
  {
    region: 'Puerto Rico',
    patterns: [
      /\.pr(@|$)/i,
      /\bpr\b/i,
      /puerto rico/i,
      /san juan/i,
      /boricua/i,
      /\bwipr\b/i,
      /teleonce/i,
      /\bwapa\b/i,
      /\bwkaq\b/i,
      /radio isla/i,
      /telenorte/i,
    ],
  },
  {
    region: 'Argentina',
    patterns: [/\.ar(@|$)/i, /\barg\b/i, /argentin/i, /buenos aires/i, /\bc5n\b/i, /\btn\b/i, /canal 26/i, /deportv/i, /tv p[uú]blica/i, /cr[oó]nica/i],
  },
  {
    region: 'México',
    patterns: [/\.mx(@|$)/i, /\bmex\b/i, /\bmx\b/i, /m[eé]xico/i, /canal once/i, /milenio/i, /adn 40/i, /forotv/i, /azteca/i, /claro sports/i, /multimedios/i],
  },
  {
    region: 'Colombia',
    patterns: [/\.co(@|$)/i, /\bcol\b/i, /\bco\b/i, /colombia/i, /bogot[aá]/i, /se[nñ]al colombia/i, /rtvc/i, /teleantioquia/i, /telepac[ií]fico/i, /canal capital/i, /caracol/i, /ntn24/i],
  },
  {
    region: 'Chile',
    patterns: [/\.cl(@|$)/i, /\bchl\b/i, /\bcl\b/i, /chile/i, /santiago/i, /\btvn\b/i, /24 horas/i, /mega/i, /canal 13/i, /biob[ií]o/i],
  },
  {
    region: 'Perú',
    patterns: [/\.pe(@|$)/i, /\bper\b/i, /\bpe\b/i, /per[uú]/i, /lima/i, /tv per[uú]/i, /tvper[uú]/i, /canal n/i, /\brpp\b/i, /latina/i],
  },
];

const SPORTS_PATTERN = /(deport|sport|f[uú]tbol|futbol|gol|liga|atlet|motor|tenis|b[aá]squet|boxeo|stadium|estadio|ol[ií]mpic|wapa.*4\.2)/i;
const NEWS_PATTERN = /(notic|news|24h|24 horas|informa|actualidad|periodis|telenot|mundo|cnn|france 24|dw |euronews|cgtn|c5n|canal 26|milenio|rtve|radio isla|wipr|teleonce|wapa.*4\.1|wkaq)/i;
const CULTURE_PATTERN = /(cultur|educa|documental|arte|ciencia|historia|se[nñ]al colombia|once)/i;

const ACCENT_PALETTE = [
  '#E11D48',
  '#0284C7',
  '#16A34A',
  '#D97706',
  '#2563EB',
  '#0D9488',
  '#DC2626',
  '#4F46E5',
];

function extractAttr(line: string, attrName: string): string {
  const regex = new RegExp(`${attrName}="([^"]*)"`, 'i');
  const match = line.match(regex);
  return match ? match[1].trim() : '';
}

export function detectRegion(text: string): Exclude<TvRegion, 'Todos'> {
  for (const entry of REGION_KEYWORDS) {
    if (entry.patterns.some((p) => p.test(text))) {
      return entry.region;
    }
  }
  return 'Panregional';
}

export function detectCategory(text: string): ChannelCategory {
  if (SPORTS_PATTERN.test(text)) return 'deportes';
  if (NEWS_PATTERN.test(text)) return 'noticias';
  if (CULTURE_PATTERN.test(text)) return 'cultural';
  return 'general';
}

function makeShortCode(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'TV';
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

const MAX_M3U_CHANNELS = 1500;

function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    if (parsed.username || parsed.password || !parsed.hostname) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export interface M3uParseResult {
  channels: Channel[];
  skipped: number;
  error?: string;
}

/**
 * Parses an M3U / M3U8 playlist string into normalized AireTV Channel objects.
 */
export function parseM3uPlaylist(
  content: string,
  sourceId: string,
  startingChannelNumber = 500
): M3uParseResult {
  if (!content || !content.trim()) {
    return { channels: [], skipped: 0, error: 'El contenido M3U está vacío.' };
  }

  const lines = content.split(/\r?\n/);
  const channels: Channel[] = [];
  const seenUrls = new Set<string>();
  let skipped = 0;

  let pendingMeta: {
    name: string;
    tvgId: string;
    group: string;
    countryAttr: string;
  } | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF')) {
      const commaIndex = line.lastIndexOf(',');
      const displayName =
        commaIndex >= 0 ? line.slice(commaIndex + 1).trim() : '';
      const tvgName = extractAttr(line, 'tvg-name');
      const tvgId = extractAttr(line, 'tvg-id');
      const group = extractAttr(line, 'group-title');
      const countryAttr = extractAttr(line, 'tvg-country');

      pendingMeta = {
        name: displayName || tvgName || `Canal ${startingChannelNumber + channels.length}`,
        tvgId,
        group,
        countryAttr,
      };
      continue;
    }

    if (line.startsWith('#')) {
      continue;
    }

    // Stream URL line
    if (!isSafeHttpUrl(line)) {
      skipped += 1;
      pendingMeta = null;
      continue;
    }

    if (channels.length >= MAX_M3U_CHANNELS) {
      skipped += 1;
      pendingMeta = null;
      continue;
    }

    if (seenUrls.has(line)) {
      skipped += 1;
      pendingMeta = null;
      continue;
    }
    seenUrls.add(line);

    const meta = pendingMeta ?? {
      name: `Canal ${startingChannelNumber + channels.length}`,
      tvgId: '',
      group: '',
      countryAttr: '',
    };
    pendingMeta = null;

    const combinedHints = `${meta.name} ${meta.tvgId} ${meta.group} ${meta.countryAttr}`;
    const country = detectRegion(combinedHints);
    const category = detectCategory(combinedHints);
    const index = channels.length;
    const slug = meta.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 28);

    const tvgId = meta.tvgId || `${sourceId}-${slug || index}`;

    channels.push({
      id: `${sourceId}-${index}-${slug || 'ch'}`,
      number: startingChannelNumber + index,
      name: meta.name.slice(0, 80),
      shortCode: makeShortCode(meta.name),
      country,
      city: meta.group ? meta.group.slice(0, 32) : country,
      category,
      streamUrl: line,
      useProxy: false,
      tvgId,
      language: 'Español',
      resolutionHint: 'HLS ABR',
      description: meta.group
        ? `Señal importada · ${meta.group}`
        : `Señal Free-to-Air importada (${country})`,
      accentHex: ACCENT_PALETTE[index % ACCENT_PALETTE.length],
      sourceId,
    });
  }

  if (channels.length === 0) {
    return {
      channels: [],
      skipped,
      error: 'No se encontraron señales HLS/HTTP válidas en la lista M3U.',
    };
  }

  return { channels, skipped };
}
