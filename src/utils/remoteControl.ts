import type { Channel, RemoteAction } from '../types/tv';

interface TizenTvInputDevice {
  registerKey: (keyName: string) => void;
  registerKeyBatch?: (keyNames: string[]) => void;
  getKey?: (keyName: string) => { code: number } | undefined;
}

interface TizenGlobal {
  tvinputdevice?: TizenTvInputDevice;
  application?: {
    getCurrentApplication?: () => { exit?: () => void };
  };
}

const TIZEN_KEYS_TO_REGISTER = [
  'ChannelUp',
  'ChannelDown',
  'ChannelList',
  'PreviousChannel',
  'ColorF0Red',
  'ColorF1Green',
  'ColorF2Yellow',
  'ColorF3Blue',
  'Info',
  'Guide',
  'Tools',
  'Menu',
  'MediaPlayPause',
  'MediaPlay',
  'MediaPause',
  'MediaStop',
  'MediaRewind',
  'MediaFastForward',
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
];

/**
 * Registers Samsung Tizen remote control hardware keys when running inside a Tizen Web App.
 * Uses `registerKeyBatch` when available (Tizen 4.0+) with per-key fallback.
 */
export function registerTizenRemoteKeys(): string[] {
  const win = typeof window !== 'undefined' ? (window as unknown as { tizen?: TizenGlobal }) : null;
  const inputDevice = win?.tizen?.tvinputdevice;
  if (!inputDevice) {
    return [];
  }

  if (typeof inputDevice.registerKeyBatch === 'function') {
    try {
      inputDevice.registerKeyBatch(TIZEN_KEYS_TO_REGISTER);
      return [...TIZEN_KEYS_TO_REGISTER];
    } catch {
      // Fall through to individual registration if one optional key is unsupported on this model
    }
  }

  if (typeof inputDevice.registerKey !== 'function') {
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

/**
 * Exits cleanly on Samsung Tizen when the user confirms exit via double-Back.
 */
export function exitSmartTvApp(): boolean {
  try {
    const win = typeof window !== 'undefined' ? (window as unknown as { tizen?: TizenGlobal }) : null;
    const app = win?.tizen?.application?.getCurrentApplication?.();
    if (app && typeof app.exit === 'function') {
      app.exit();
      return true;
    }
  } catch {
    // Not running on Tizen
  }
  return false;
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
 * Normalizes Samsung Tizen, LG webOS, Android TV D-Pad, and desktop keyboard events
 * into deterministic Smart TV remote actions. Checks numeric `keyCode` first because
 * Tizen 5.5 (Chromium 69) often sends `key: "Unidentified"` or `""` on remote buttons.
 */
export function mapKeyEventToRemoteAction(e: KeyLikeEvent): RemoteAction | null {
  const keyCode = e.keyCode ?? 0;

  // Hardware TV keyCodes (Samsung Tizen 5.5+ / LG webOS / Android TV)
  switch (keyCode) {
    case 37: // D-Pad Left
      return 'LEFT';
    case 38: // D-Pad Up
      return 'UP';
    case 39: // D-Pad Right
      return 'RIGHT';
    case 40: // D-Pad Down
      return 'DOWN';
    case 13: // D-Pad Center / OK / Enter
      return 'SELECT';
    case 10009: // Tizen Return
    case 4: // Android TV Back
    case 461: // LG webOS Back
    case 65385: // Tizen IME Cancel
      return 'BACK';
    case 427: // Tizen / webOS ChannelUp
    case 166: // Android TV ChannelUp
    case 33: // PageUp / webOS CH+
      return 'CHANNEL_UP';
    case 428: // Tizen / webOS ChannelDown
    case 167: // Android TV ChannelDown
    case 34: // PageDown / webOS CH-
      return 'CHANNEL_DOWN';
    case 458: // Tizen / webOS Guide
    case 172: // Android TV Guide
    case 10135: // Tizen Tools
      return 'GUIDE';
    case 10073: // Tizen ChannelList -> quick channel drawer
      return 'YELLOW';
    case 457: // Tizen Info
    case 165: // Android TV Info
      return 'INFO';
    case 403: // Red (F0) -> Toggle Favorite
      return 'FAVORITE';
    case 404: // Green (F1) -> Open EPG Guide
      return 'GREEN';
    case 405: // Yellow (F2) -> Toggle Channel List Drawer
      return 'YELLOW';
    case 406: // Blue (F3) -> Open Favorites
      return 'BLUE';
    case 415: // MediaPlay
    case 19: // MediaPause
    case 413: // MediaStop
    case 10252: // Tizen MediaPlayPause
      return 'PLAY_PAUSE';
    case 449: // Tizen VolumeMute
      return 'MUTE';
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
