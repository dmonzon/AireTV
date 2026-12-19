export type TvPlaybackEngine =
  | 'tizen-avplay'
  | 'android-exoplayer'
  | 'hls-js'
  | 'native-hls';

export interface NativeVideoRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface NativePlaybackCallbacks {
  onLoading?: () => void;
  onBuffering?: () => void;
  onPlaying?: (height?: number) => void;
  onError?: (code: string, message: string) => void;
}

export interface TizenAvPlayApi {
  open: (url: string) => void;
  close: () => void;
  stop: () => void;
  play: () => void;
  pause: () => void;
  prepareAsync: (onSuccess: () => void, onError: (err: unknown) => void) => void;
  setDisplayRect: (x: number, y: number, width: number, height: number) => void;
  setDisplayMethod?: (method: string) => void;
  setStreamingProperty?: (property: string, value: string) => void;
  setListener: (listener: {
    onbufferingstart?: () => void;
    onbufferingprogress?: (percent: number) => void;
    onbufferingcomplete?: () => void;
    onstreamcompleted?: () => void;
    oncurrentplaytime?: (currentTime: number) => void;
    onerror?: (eventType: string) => void;
  }) => void;
  getState?: () => string;
}

export interface AndroidTvBridgeApi {
  playStream: (url: string, title: string) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  setVideoBounds?: (x: number, y: number, width: number, height: number) => void;
}

interface NativeHostWindow {
  webapis?: {
    avplay?: TizenAvPlayApi;
  };
  tizen?: {
    tvaudiocontrol?: {
      setMute?: (muted: boolean) => void;
      setVolume?: (volumePercent: number) => void;
    };
  };
  AireTvAndroid?: AndroidTvBridgeApi;
  __airetvNativeEvent?: (event: string, payload?: string) => void;
}

/**
 * Validates that a stream URL passed into a native TV media player is strictly
 * http:// or https:// without embedded credentials or control characters.
 */
export function isValidNativeStreamUrl(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > 2048) return false;
  if (/[\r\n\0]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password || !parsed.hostname) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Detects whether AireTV is running inside a packaged Smart TV runtime with
 * a native hardware media engine (bypassing browser CORS completely).
 */
export function detectNativeTvEngine(
  host: NativeHostWindow | undefined = typeof window !== 'undefined'
    ? (window as unknown as NativeHostWindow)
    : undefined
): 'tizen-avplay' | 'android-exoplayer' | null {
  if (!host) return null;
  if (host.AireTvAndroid && typeof host.AireTvAndroid.playStream === 'function') {
    return 'android-exoplayer';
  }
  if (host.webapis?.avplay && typeof host.webapis.avplay.open === 'function') {
    return 'tizen-avplay';
  }
  return null;
}

/**
 * Dynamically loads Samsung's built-in `$WEBAPIS/webapis/webapis.js` ONLY when
 * running on a real Samsung Tizen TV (prevents 404 console errors in normal browsers).
 */
export function ensureTizenWebApisLoaded(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return Promise.resolve(false);
  }
  const host = window as unknown as NativeHostWindow;
  if (host.webapis?.avplay) {
    return Promise.resolve(true);
  }
  const ua = navigator.userAgent.toLowerCase();
  if (!ua.includes('tizen') && !('tizen' in window)) {
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    const existing = document.querySelector('script[data-tizen-webapis="true"]');
    if (existing) {
      resolve(Boolean(host.webapis?.avplay));
      return;
    }
    const script = document.createElement('script');
    script.src = '$WEBAPIS/webapis/webapis.js';
    script.async = true;
    script.dataset.tizenWebapis = 'true';
    script.onload = () => resolve(Boolean(host.webapis?.avplay));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

export interface NativePlayerController {
  engine: 'tizen-avplay' | 'android-exoplayer';
  playUrl: (url: string, title: string, rect: NativeVideoRect) => boolean;
  setRect: (rect: NativeVideoRect) => void;
  setPaused: (paused: boolean) => void;
  setAudio: (muted: boolean, volume: number) => void;
  destroy: () => void;
}

function normalizeRect(rect: NativeVideoRect, forTizen = false): NativeVideoRect {
  let x = rect.x;
  let y = rect.y;
  let width = rect.width;
  let height = rect.height;

  // Samsung Tizen AVPlay always expects coordinates in 1920x1080 logical plane
  if (forTizen && typeof window !== 'undefined' && window.innerWidth > 0 && window.innerHeight > 0) {
    const scaleX = 1920 / window.innerWidth;
    const scaleY = 1080 / window.innerHeight;
    x *= scaleX;
    y *= scaleY;
    width *= scaleX;
    height *= scaleY;
  }

  return {
    x: Math.max(0, Math.round(x)),
    y: Math.max(0, Math.round(y)),
    width: Math.max(160, Math.round(width)),
    height: Math.max(90, Math.round(height)),
  };
}

/**
 * Creates a unified controller for Samsung Tizen AVPlay or Android TV ExoPlayer.
 */
export function createNativeTvController(
  engine: 'tizen-avplay' | 'android-exoplayer',
  callbacks: NativePlaybackCallbacks,
  host: NativeHostWindow = window as unknown as NativeHostWindow
): NativePlayerController | null {
  if (engine === 'tizen-avplay') {
    const avplay = host.webapis?.avplay;
    if (!avplay) return null;

    let destroyed = false;

    const safeClose = () => {
      try {
        const state = avplay.getState?.();
        if (state && state !== 'NONE' && state !== 'IDLE') {
          avplay.stop();
        }
      } catch {
        // Ignore stop errors when already idle
      }
      try {
        avplay.close();
      } catch {
        // Ignore close errors when not opened
      }
    };

    return {
      engine: 'tizen-avplay',
      playUrl(url, _title, rect) {
        if (!isValidNativeStreamUrl(url)) {
          callbacks.onError?.('INVALID_URL', 'Enlace de señal no válido para Tizen AVPlay.');
          return false;
        }
        const box = normalizeRect(rect, true);
        callbacks.onLoading?.();
        safeClose();

        try {
          avplay.open(url.trim());
          avplay.setDisplayRect(box.x, box.y, box.width, box.height);
          try {
            avplay.setDisplayMethod?.('PLAYER_DISPLAY_MODE_LETTER_BOX');
          } catch {
            // Optional display method
          }
          try {
            avplay.setStreamingProperty?.('ADAPTIVE_INFO', 'FIXED_MAX_RESOLUTION=1920x1080');
          } catch {
            // Some Tizen 5.5 models reject FIXED_MAX_RESOLUTION on non-ABR streams
          }

          avplay.setListener({
            onbufferingstart: () => {
              if (!destroyed) callbacks.onBuffering?.();
            },
            onbufferingcomplete: () => {
              if (!destroyed) callbacks.onPlaying?.(1080);
            },
            onstreamcompleted: () => {
              if (!destroyed) {
                callbacks.onError?.('STREAM_ENDED', 'La transmisión en directo finalizó.');
              }
            },
            onerror: (eventType: string) => {
              if (!destroyed) {
                callbacks.onError?.(
                  String(eventType || 'AVPLAY_ERROR'),
                  `Tizen AVPlay no pudo reproducir esta señal (${eventType || 'error de red'}).`
                );
              }
            },
          });

          avplay.prepareAsync(
            () => {
              if (destroyed) return;
              try {
                avplay.play();
                callbacks.onPlaying?.(1080);
              } catch {
                callbacks.onError?.('PLAY_FAILED', 'No se pudo iniciar la reproducción en Tizen AVPlay.');
              }
            },
            (err) => {
              if (!destroyed) {
                const detail =
                  err && typeof err === 'object' && 'message' in err
                    ? String((err as { message?: unknown }).message || '')
                    : err
                      ? String(err)
                      : '';
                callbacks.onError?.(
                  'PREPARE_FAILED',
                  detail
                    ? `La emisora no respondió a Tizen AVPlay (${detail}).`
                    : 'La emisora no respondió al reproductor nativo Tizen AVPlay.'
                );
              }
            }
          );
          return true;
        } catch (err) {
          const detail = err instanceof Error ? err.message : '';
          callbacks.onError?.(
            'OPEN_FAILED',
            detail
              ? `Error al abrir la señal HLS en Samsung Tizen (${detail}).`
              : 'Error al abrir la señal HLS en Samsung Tizen.'
          );
          return false;
        }
      },
      setRect(rect) {
        const box = normalizeRect(rect, true);
        try {
          avplay.setDisplayRect(box.x, box.y, box.width, box.height);
        } catch {
          // Display rect updates may be ignored before prepare completes
        }
      },
      setPaused(paused) {
        try {
          if (paused) {
            avplay.pause();
          } else {
            avplay.play();
          }
        } catch {
          // Ignore state transition race conditions
        }
      },
      setAudio(muted, volume) {
        try {
          host.tizen?.tvaudiocontrol?.setMute?.(muted);
          host.tizen?.tvaudiocontrol?.setVolume?.(Math.round(Math.max(0, Math.min(1, volume)) * 100));
        } catch {
          // Some Tizen models control volume exclusively via hardware remote
        }
      },
      destroy() {
        destroyed = true;
        safeClose();
      },
    };
  }

  // Android TV Media3 ExoPlayer JavaScript Bridge
  const bridge = host.AireTvAndroid;
  if (!bridge) return null;

  let destroyed = false;

  host.__airetvNativeEvent = (event: string, payload?: string) => {
    if (destroyed) return;
    if (event === 'loading') callbacks.onLoading?.();
    else if (event === 'buffering') callbacks.onBuffering?.();
    else if (event === 'playing') {
      const height = payload ? Number(payload) : undefined;
      callbacks.onPlaying?.(Number.isFinite(height) && height! > 0 ? height : undefined);
    } else if (event === 'error') {
      callbacks.onError?.(
        'EXOPLAYER_ERROR',
        payload || 'ExoPlayer no pudo conectar con esta emisora desde la red del televisor.'
      );
    }
  };

  return {
    engine: 'android-exoplayer',
    playUrl(url, title, rect) {
      if (!isValidNativeStreamUrl(url)) {
        callbacks.onError?.('INVALID_URL', 'Enlace de señal no válido para Android TV ExoPlayer.');
        return false;
      }
      const box = normalizeRect(rect);
      callbacks.onLoading?.();
      try {
        bridge.setVideoBounds?.(box.x, box.y, box.width, box.height);
        bridge.playStream(url.trim(), title.slice(0, 80));
        return true;
      } catch {
        callbacks.onError?.('BRIDGE_ERROR', 'Error al comunicarse con Android TV ExoPlayer.');
        return false;
      }
    },
    setRect(rect) {
      const box = normalizeRect(rect);
      try {
        bridge.setVideoBounds?.(box.x, box.y, box.width, box.height);
      } catch {
        // Optional method
      }
    },
    setPaused(paused) {
      try {
        if (paused) bridge.pause();
        else bridge.resume();
      } catch {
        // Ignore bridge pause/resume errors
      }
    },
    setAudio(muted, volume) {
      try {
        bridge.setMuted(muted);
        bridge.setVolume(Math.max(0, Math.min(1, volume)));
      } catch {
        // Ignore audio bridge errors
      }
    },
    destroy() {
      destroyed = true;
      if (host.__airetvNativeEvent) {
        delete host.__airetvNativeEvent;
      }
      try {
        bridge.stop();
      } catch {
        // Ignore stop errors on teardown
      }
    },
  };
}
