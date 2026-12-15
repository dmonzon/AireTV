import type { Channel, RemoteAction } from '../types/tv';

interface TizenTvInputDevice {
  registerKey: (keyName: string) => void;
  getKey?: (keyName: string) => { code: number } | undefined;
}

interface TizenGlobal {
  tvinputdevice?: TizenTvInputDevice;
}

const TIZEN_KEYS_TO_REGISTER = [
  'ChannelUp',
  'ChannelDown',
  'ColorF0Red',
  'ColorF1Green',
  'ColorF2Yellow',
  'ColorF3Blue',
  'Info',
  'Guide',
  'MediaPlayPause',
  'MediaPlay',
  'MediaPause',
];

/**
 * Registers Samsung Tizen remote control hardware keys when running inside a Tizen Web App.
 * Safe no-op in standard browsers and Android TV WebViews.
 */
export function registerTizenRemoteKeys(): string[] {
  const win = typeof window !== 'undefined' ? (window as unknown as { tizen?: TizenGlobal }) : null;
  const inputDevice = win?.tizen?.tvinputdevice;
  if (!inputDevice || typeof inputDevice.registerKey !== 'function') {
    return [];
  }

  const registered: string[] = [];
  for (const keyName of TIZEN_KEYS_TO_REGISTER) {
    try {
      inputDevice.registerKey(keyName);
      registered.push(keyName);
    } catch {
      // Some Tizen models omit optional keys; skip gracefully.
    }
  }
  return registered;
}

export function detectSmartTvPlatform(): 'tizen' | 'webos' | 'android-tv' | 'web-tv' {
  if (typeof navigator === 'undefined') return 'web-tv';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('tizen') || (typeof window !== 'undefined' && 'tizen' in window)) {
    return 'tizen';
  }
  if (
    ua.includes('web0s') ||
    ua.includes('webos') ||
    ua.includes('netcast') ||
    (typeof window !== 'undefined' && ('webOS' in window || 'PalmSystem' in window))
  ) {
    return 'webos';
  }
  if (ua.includes('android tv') || ua.includes('aftb') || ua.includes('aftt') || (ua.includes('android') && ua.includes('tv'))) {
    return 'android-tv';
  }
  return 'web-tv';
}

export interface KeyLikeEvent {
  key: string;
  keyCode?: number;
  code?: string;
}

/**
 * Normalizes Samsung Tizen, Android TV D-Pad, and standard desktop keyboard events
 * into deterministic Smart TV remote actions.
 */
export function mapKeyEventToRemoteAction(e: KeyLikeEvent): RemoteAction | null {
  const keyCode = e.keyCode ?? 0;

  // Hardware TV keyCodes (Samsung Tizen + Android TV)
  switch (keyCode) {
    case 10009: // Tizen Return
    case 4: // Android TV Back
    case 461: // webOS Back
      return 'BACK';
    case 427: // Tizen ChannelUp
    case 166: // Android TV ChannelUp
      return 'CHANNEL_UP';
    case 428: // Tizen ChannelDown
    case 167: // Android TV ChannelDown
      return 'CHANNEL_DOWN';
    case 458: // Tizen Guide
    case 172: // Android TV Guide
      return 'GUIDE';
    case 457: // Tizen Info
    case 165: // Android TV Info
      return 'INFO';
    case 403: // Tizen Red (F0)
      return 'FAVORITE';
    case 404: // Tizen Green (F1)
      return 'GREEN';
    case 405: // Tizen Yellow (F2)
      return 'YELLOW';
    case 406: // Tizen Blue (F3)
      return 'BLUE';
    case 415: // MediaPlay
    case 19: // MediaPause
    case 10252: // Tizen MediaPlayPause
      return 'PLAY_PAUSE';
    default:
      break;
  }

  // Standard W3C key values (Android TV WebView, Tizen Chromium, Desktop)
  switch (e.key) {
    case 'ArrowUp':
      return 'UP';
    case 'ArrowDown':
      return 'DOWN';
    case 'ArrowLeft':
      return 'LEFT';
    case 'ArrowRight':
      return 'RIGHT';
    case 'Enter':
    case ' ':
    case 'Select':
      return 'SELECT';
    case 'Escape':
    case 'Backspace':
    case 'GoBack':
    case 'BrowserBack':
      return 'BACK';
    case 'PageUp':
    case 'ChannelUp':
    case '+':
      return 'CHANNEL_UP';
    case 'PageDown':
    case 'ChannelDown':
    case '-':
      return 'CHANNEL_DOWN';
    case 'g':
    case 'G':
    case 'Guide':
      return 'GUIDE';
    case 'i':
    case 'I':
    case 'Info':
      return 'INFO';
    case 'f':
    case 'F':
      return 'FAVORITE';
    case 'm':
    case 'M':
    case 'AudioVolumeMute':
      return 'MUTE';
    case 'MediaPlayPause':
      return 'PLAY_PAUSE';
    default:
      return null;
  }
}

/**
 * Moves a channel ID one step up or down in the personalized favorites order.
 */
export function reorderFavorites(
  favoriteIds: string[],
  channelId: string,
  direction: 'up' | 'down'
): string[] {
  const index = favoriteIds.indexOf(channelId);
  if (index === -1) return favoriteIds;

  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= favoriteIds.length) {
    return favoriteIds;
  }

  const next = [...favoriteIds];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  return next;
}

/**
 * Returns the next or previous channel for CH+/CH- zapping, respecting favorites-only mode.
 */
export function getAdjacentChannel(
  channels: Channel[],
  currentChannelId: string,
  direction: 'next' | 'prev',
  favoriteIds: string[],
  favoritesOnly: boolean
): Channel | null {
  let pool = channels;
  if (favoritesOnly && favoriteIds.length > 0) {
    const channelMap = new Map(channels.map((ch) => [ch.id, ch]));
    const orderedFavorites = favoriteIds
      .map((id) => channelMap.get(id))
      .filter((ch): ch is Channel => Boolean(ch));
    if (orderedFavorites.length > 0) {
      pool = orderedFavorites;
    }
  }

  if (pool.length === 0) return null;
  const idx = pool.findIndex((ch) => ch.id === currentChannelId);
  if (idx === -1) return pool[0];

  const delta = direction === 'next' ? 1 : -1;
  const nextIdx = (idx + delta + pool.length) % pool.length;
  return pool[nextIdx];
}
