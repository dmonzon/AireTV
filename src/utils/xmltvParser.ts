import type { EpgProgram } from '../types/tv';

const MAX_XMLTV_PROGRAMS = 8000;

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

/**
 * Parses an XMLTV timestamp such as "20261208180000 -0300" or "20261208180000 +0000"
 * into Unix epoch milliseconds.
 */
export function parseXmltvTimestamp(raw: string): number | null {
  const trimmed = raw.trim();
  const match = trimmed.match(
    /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-]\d{4}|Z))?/
  );
  if (!match) return null;

  const [, y, mo, d, h, mi, s, tz] = match;
  let isoOffset = 'Z';
  if (tz && tz !== 'Z') {
    isoOffset = `${tz.slice(0, 3)}:${tz.slice(3, 5)}`;
  }

  const iso = `${y}-${mo}-${d}T${h}:${mi}:${s}${isoOffset}`;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? null : parsed;
}

function extractTagText(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(regex);
  return match ? decodeXmlEntities(match[1]) : '';
}

function extractAttr(attrs: string, name: string): string {
  const regex = new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`, 'i');
  const match = attrs.match(regex);
  return match ? decodeXmlEntities(match[1]) : '';
}

export interface XmltvParseResult {
  programs: EpgProgram[];
  channelIds: string[];
  error?: string;
}

/**
 * Pure XMLTV parser compatible with both Node.js unit tests and browser runtimes.
 */
export function parseXmltvGuide(xmlContent: string): XmltvParseResult {
  if (!xmlContent || !xmlContent.trim()) {
    return { programs: [], channelIds: [], error: 'El archivo XMLTV está vacío.' };
  }

  if (!/<tv[\s>]/i.test(xmlContent) && !/<programme[\s>]/i.test(xmlContent)) {
    return {
      programs: [],
      channelIds: [],
      error: 'El documento no parece ser una guía XMLTV válida.',
    };
  }

  const programs: EpgProgram[] = [];
  const channelSet = new Set<string>();

  const programmeRegex = /<programme\s+([^>]+)>([\s\S]*?)<\/programme>/gi;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = programmeRegex.exec(xmlContent)) !== null) {
    if (programs.length >= MAX_XMLTV_PROGRAMS) break;

    const attrs = match[1];
    const inner = match[2];

    const channelTvgId = extractAttr(attrs, 'channel').slice(0, 120);
    const startRaw = extractAttr(attrs, 'start');
    const stopRaw = extractAttr(attrs, 'stop');

    const startMs = parseXmltvTimestamp(startRaw);
    const endMs = parseXmltvTimestamp(stopRaw);

    if (!channelTvgId || startMs === null || endMs === null || endMs <= startMs) {
      continue;
    }

    const title = (extractTagText(inner, 'title') || 'Emisión en directo').slice(0, 140);
    const subtitleRaw = extractTagText(inner, 'sub-title');
    const subtitle = subtitleRaw ? subtitleRaw.slice(0, 140) : undefined;
    const description = (
      extractTagText(inner, 'desc') || 'Programación de televisión abierta.'
    ).slice(0, 400);
    const category = (extractTagText(inner, 'category') || 'General').slice(0, 48);
    const isLive = /<live\s*\/?>/i.test(inner);

    channelSet.add(channelTvgId);
    programs.push({
      id: `xmltv-${channelTvgId}-${startMs}-${index}`,
      channelTvgId,
      title,
      subtitle,
      category,
      description,
      startMs,
      endMs,
      isLive,
    });
    index += 1;
  }

  if (programs.length === 0) {
    return {
      programs: [],
      channelIds: [],
      error: 'No se encontraron bloques <programme> válidos en la guía XMLTV.',
    };
  }

  programs.sort((a, b) => a.startMs - b.startMs);

  return {
    programs,
    channelIds: Array.from(channelSet),
  };
}
