import type { EpgProgram } from '../types/tv';

const HALF_HOUR_MS = 30 * 60 * 1000;

export function getProgramsForChannel(
  programs: EpgProgram[],
  tvgId: string
): EpgProgram[] {
  return programs
    .filter((p) => p.channelTvgId === tvgId)
    .sort((a, b) => a.startMs - b.startMs);
}

export function getCurrentProgram(
  programs: EpgProgram[],
  tvgId: string,
  nowMs: number
): EpgProgram | null {
  const list = getProgramsForChannel(programs, tvgId);
  return list.find((p) => nowMs >= p.startMs && nowMs < p.endMs) ?? null;
}

export function getNextProgram(
  programs: EpgProgram[],
  tvgId: string,
  nowMs: number
): EpgProgram | null {
  const list = getProgramsForChannel(programs, tvgId);
  return list.find((p) => p.startMs >= nowMs) ?? null;
}

export function getProgramProgress(program: EpgProgram, nowMs: number): number {
  const duration = program.endMs - program.startMs;
  if (duration <= 0) return 0;
  const elapsed = nowMs - program.startMs;
  return Math.max(0, Math.min(100, Math.round((elapsed / duration) * 100)));
}

export function formatRemainingMinutes(program: EpgProgram, nowMs: number): string {
  const remainingMs = Math.max(0, program.endMs - nowMs);
  const mins = Math.ceil(remainingMs / 60000);
  if (mins <= 1) return 'Finaliza ahora';
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h} h ${m} min restantes` : `${h} h restante`;
  }
  return `${mins} min restantes`;
}

export function formatClockTime(timestampMs: number): string {
  const date = new Date(timestampMs);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getTimelineOriginMs(nowMs: number): number {
  const floorHalfHour = Math.floor(nowMs / HALF_HOUR_MS) * HALF_HOUR_MS;
  return floorHalfHour - HALF_HOUR_MS; // Start 30 mins before current half-hour
}

export function buildTimelineSlots(originMs: number, slotCount = 12): number[] {
  return Array.from({ length: slotCount }, (_, i) => originMs + i * HALF_HOUR_MS);
}

export function getChannelEpgWindow(
  programs: EpgProgram[],
  tvgId: string,
  windowStartMs: number,
  windowEndMs: number
): EpgProgram[] {
  return getProgramsForChannel(programs, tvgId).filter(
    (p) => p.endMs > windowStartMs && p.startMs < windowEndMs
  );
}

/**
 * Smart TV 2-press EPG behavior:
 * - First press on a different channel tunes it inside the EPG video preview window.
 * - Second press on the already-active channel exits the guide and opens fullscreen Live TV.
 */
export function resolveEpgChannelActivation(
  targetChannelId: string,
  activeChannelId: string
): { goFullscreen: boolean } {
  return { goFullscreen: targetChannelId === activeChannelId };
}

