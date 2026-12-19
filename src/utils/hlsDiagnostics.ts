export type HlsFailureCode =
  | 'GEOBLOCK'
  | 'CORS'
  | 'OFFLINE'
  | 'TIMEOUT'
  | 'MEDIA'
  | 'UNKNOWN';

export interface HlsFailureDiagnosis {
  code: HlsFailureCode;
  label: string;
  detail: string;
  shouldAutoSwitchProxy: boolean;
}

export interface FailureContext {
  errorType: 'network' | 'media' | 'timeout' | 'other';
  details?: string;
  httpStatus?: number;
  usingProxy: boolean;
}

/**
 * Classifies an HLS playback failure into a clear user-facing diagnosis
 * and determines whether switching between Direct and Server Proxy is worth attempting.
 */
export function classifyHlsFailure(ctx: FailureContext): HlsFailureDiagnosis {
  const status = ctx.httpStatus ?? 0;

  if (ctx.errorType === 'timeout' || ctx.details?.toLowerCase().includes('timeout')) {
    return {
      code: 'TIMEOUT',
      label: 'Tiempo de espera agotado',
      detail: ctx.usingProxy
        ? 'El servidor de la emisora tardó demasiado en responder mediante proxy. Puedes probar en conexión directa o cambiar de canal.'
        : 'La emisora no respondió a tiempo en conexión directa. Puedes reintentar con proxy de servidor o pasar al siguiente canal.',
      shouldAutoSwitchProxy: true,
    };
  }

  if (status === 403 || status === 451 || status === 401) {
    return {
      code: 'GEOBLOCK',
      label: `Bloqueo regional o de IP (HTTP ${status})`,
      detail: ctx.usingProxy
        ? 'La emisora bloqueó la IP del servidor proxy (frecuente en canales locales). Prueba en conexión directa desde tu red doméstica.'
        : 'La emisora restringe esta señal a otra región o exige autenticación de proveedor local.',
      shouldAutoSwitchProxy: ctx.usingProxy,
    };
  }

  if (status === 404 || status === 410) {
    return {
      code: 'OFFLINE',
      label: `Señal fuera de línea (HTTP ${status})`,
      detail:
        'El enlace .m3u8 ya no está activo o esta emisora solo transmite en horarios específicos (no 24/7). Puedes actualizar su URL en Fuentes y TV u ocultar el canal.',
      shouldAutoSwitchProxy: false,
    };
  }

  if (status === 503) {
    return {
      code: 'OFFLINE',
      label: 'Emisión fuera de aire (HTTP 503)',
      detail:
        'Esta emisora no transmite 24/7 por internet o su servidor de origen está saturado/sin token en este momento. Puedes pasar al siguiente canal, reintentar más tarde o pegar una URL alterna en Fuentes y TV.',
      shouldAutoSwitchProxy: false,
    };
  }

  if (status >= 500) {
    return {
      code: 'OFFLINE',
      label: `Origen no disponible (HTTP ${status})`,
      detail: ctx.usingProxy
        ? 'El servidor de la emisora no respondió a través del proxy o está temporalmente caído. Puedes probar conexión directa, editar su URL u ocultar el canal.'
        : 'El servidor de la emisora presenta errores temporales. Intenta nuevamente más tarde o cambia de canal.',
      shouldAutoSwitchProxy: ctx.usingProxy,
    };
  }

  if (ctx.errorType === 'network' && status === 0) {
    if (!ctx.usingProxy) {
      return {
        code: 'CORS',
        label: 'Bloqueo CORS o de red directa',
        detail:
          'El navegador bloqueó el acceso directo a la emisora por política CORS o protocolo. El proxy de servidor puede resolverlo.',
        shouldAutoSwitchProxy: true,
      };
    }
    return {
      code: 'OFFLINE',
      label: 'Sin respuesta de la emisora',
      detail:
        'No se recibió respuesta válida del flujo HLS. Verifica tu conexión o prueba en modo directo.',
      shouldAutoSwitchProxy: true,
    };
  }

  if (ctx.errorType === 'media') {
    return {
      code: 'MEDIA',
      label: 'Error de decodificación multimedia',
      detail:
        'El códec o segmento HLS enviado por esta emisora no es compatible con este navegador. Puedes reintentar o pasar al siguiente canal.',
      shouldAutoSwitchProxy: false,
    };
  }

  return {
    code: 'UNKNOWN',
    label: 'Señal interrumpida',
    detail:
      'No fue posible reproducir esta señal en este momento. Puedes alternar el modo proxy, editar la URL del canal u ocultarlo.',
    shouldAutoSwitchProxy: true,
  };
}

/**
 * Deterministic 1-hop alternate mirror failover:
 * tries a channel's alternateStreamUrl at most once when primary fails with OFFLINE/TIMEOUT/GEOBLOCK.
 */
export function shouldTryAlternateStream(
  hasAlternateUrl: boolean,
  alreadyTriedAlternate: boolean,
  diagnosis: HlsFailureDiagnosis
): boolean {
  if (!hasAlternateUrl || alreadyTriedAlternate) {
    return false;
  }
  return (
    diagnosis.code === 'OFFLINE' ||
    diagnosis.code === 'TIMEOUT' ||
    diagnosis.code === 'GEOBLOCK' ||
    diagnosis.code === 'UNKNOWN'
  );
}

/**
 * Deterministic 1-hop transport failover state machine:
 * tries the opposite mode (direct <-> proxy) at most once per tuning attempt.
 */
export function computeNextTransportAttempt(
  currentUseProxy: boolean,
  hasAutoSwitched: boolean,
  shouldAutoSwitchProxy: boolean
): { nextUseProxy: boolean; willSwitch: boolean } {
  if (hasAutoSwitched || !shouldAutoSwitchProxy) {
    return { nextUseProxy: currentUseProxy, willSwitch: false };
  }
  return { nextUseProxy: !currentUseProxy, willSwitch: true };
}
