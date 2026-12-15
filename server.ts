import dns from 'node:dns/promises';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  isPrivateOrReservedIp,
  rewriteHlsManifest,
  validateExternalUrl,
} from './src/utils/urlSecurity.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_REDIRECTS = 4;
const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 11; SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

class ProxyError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ProxyError';
    this.statusCode = statusCode;
  }
}

interface ValidatedAddress {
  address: string;
  family: 4 | 6;
}

async function resolveAndValidateHost(url: URL): Promise<ValidatedAddress> {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(host, { all: true });
  } catch {
    throw new ProxyError('No se pudo resolver el servidor remoto.', 502);
  }

  if (!records.length) {
    throw new ProxyError('No se pudo resolver el servidor remoto.', 502);
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new ProxyError('El destino remoto resuelve a una red privada no permitida.', 400);
    }
  }

  const chosen = records[0];
  return {
    address: chosen.address,
    family: chosen.family === 6 ? 6 : 4,
  };
}

interface PinnedHttpResponse {
  statusCode: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

/**
 * Performs a single HTTP/HTTPS GET request pinned to an already-validated IP address
 * (eliminating DNS rebinding TOCTOU while keeping proper Host headers and TLS SNI),
 * with strict timeout and response-size limits.
 */
function pinnedGetRequest(
  targetUrl: URL,
  pinned: ValidatedAddress,
  timeoutMs: number,
  maxBytes: number
): Promise<PinnedHttpResponse> {
  return new Promise((resolve, reject) => {
    const isHttps = targetUrl.protocol === 'https:';
    const transport = isHttps ? https : http;
    const hostHeader = targetUrl.host;
    const servername = targetUrl.hostname.replace(/^\[|\]$/g, '');

    let settled = false;
    const finishError = (err: Error, req?: http.ClientRequest) => {
      if (settled) return;
      settled = true;
      if (req && !req.destroyed) req.destroy();
      reject(err);
    };

    const req = transport.request(
      {
        protocol: targetUrl.protocol,
        hostname: servername,
        port: targetUrl.port || (isHttps ? 443 : 80),
        path: `${targetUrl.pathname}${targetUrl.search}`,
        method: 'GET',
        headers: {
          Host: hostHeader,
          'User-Agent': USER_AGENT,
          Accept: '*/*',
          'Accept-Encoding': 'identity',
        },
        // Pin socket connection strictly to the pre-validated IP address
        lookup: ((_hostname: string, options: unknown, callback?: unknown) => {
          const cb = (typeof options === 'function' ? options : callback) as (
            err: NodeJS.ErrnoException | null,
            address: string | Array<{ address: string; family: number }>,
            family?: number
          ) => void;
          const opts = typeof options === 'object' && options !== null
            ? (options as { all?: boolean })
            : {};
          if (opts.all) {
            cb(null, [{ address: pinned.address, family: pinned.family }]);
          } else {
            cb(null, pinned.address, pinned.family);
          }
        }) as unknown as http.RequestOptions['lookup'],
        ...(isHttps ? { servername } : {}),
      },
      (res) => {
        const statusCode = res.statusCode ?? 502;

        // For redirects, drain immediately without reading body
        if (statusCode >= 300 && statusCode < 400) {
          res.resume();
          if (!settled) {
            settled = true;
            resolve({ statusCode, headers: res.headers, body: Buffer.alloc(0) });
          }
          return;
        }

        const contentLength = Number(res.headers['content-length'] ?? '0');
        if (Number.isFinite(contentLength) && contentLength > maxBytes) {
          res.destroy();
          finishError(
            new ProxyError('El archivo remoto excede el tamaño máximo permitido.', 413),
            req
          );
          return;
        }

        const chunks: Buffer[] = [];
        let total = 0;

        res.on('data', (chunk: Buffer) => {
          total += chunk.byteLength;
          if (total > maxBytes) {
            res.destroy();
            finishError(
              new ProxyError('El archivo remoto excede el tamaño máximo permitido.', 413),
              req
            );
            return;
          }
          chunks.push(chunk);
        });

        res.on('end', () => {
          if (settled) return;
          settled = true;
          resolve({
            statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });

        res.on('error', () => {
          finishError(new ProxyError('Error al leer la respuesta remota.', 502), req);
        });
      }
    );

    req.setTimeout(timeoutMs, () => {
      finishError(
        new ProxyError('Tiempo de espera agotado al contactar el servidor remoto.', 504),
        req
      );
    });

    req.on('error', () => {
      finishError(new ProxyError('No se pudo conectar con el servidor remoto.', 502), req);
    });

    req.end();
  });
}

async function safeExternalFetch(
  rawUrl: string,
  timeoutMs: number,
  maxBytes: number
): Promise<{ response: PinnedHttpResponse; finalUrl: string }> {
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const check = validateExternalUrl(currentUrl);
    if (!check.valid || !check.url) {
      throw new ProxyError(check.error ?? 'URL no permitida.', 400);
    }

    const pinned = await resolveAndValidateHost(check.url);
    const response = await pinnedGetRequest(check.url, pinned, timeoutMs, maxBytes);

    if (response.statusCode >= 300 && response.statusCode < 400) {
      const locationHeader = response.headers.location;
      const location = Array.isArray(locationHeader) ? locationHeader[0] : locationHeader;
      if (!location) {
        throw new ProxyError('Redirección remota sin destino.', 502);
      }
      try {
        currentUrl = new URL(location, check.url).toString();
      } catch {
        throw new ProxyError('Redirección remota inválida.', 502);
      }
      continue;
    }

    return { response, finalUrl: check.url.toString() };
  }

  throw new ProxyError('Demasiadas redirecciones al consultar la fuente.', 502);
}

/**
 * Simple bounded in-memory sliding-window rate limiter per client IP.
 */
function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  const MAX_TRACKED_IPS = 2000;

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const ip = req.ip || req.socket.remoteAddress || 'unknown';

    if (hits.size > MAX_TRACKED_IPS) {
      for (const [key, timestamps] of hits) {
        if (timestamps.length === 0 || now - timestamps[timestamps.length - 1] > windowMs) {
          hits.delete(key);
        }
      }
    }

    const recent = (hits.get(ip) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({
        error: 'Demasiadas solicitudes al proxy. Espera unos segundos e intenta de nuevo.',
      });
      return;
    }

    recent.push(now);
    hits.set(ip, recent);
    next();
  };
}

/**
 * Blocks cross-site abuse of the server proxy from third-party websites while
 * allowing same-origin browsers and Smart TV WebViews.
 */
function requireSameOriginProxy(req: Request, res: Response, next: NextFunction): void {
  const secFetchSite = String(req.headers['sec-fetch-site'] ?? '').toLowerCase();
  if (secFetchSite === 'cross-site') {
    res.status(403).json({ error: 'Acceso externo al proxy no permitido.' });
    return;
  }

  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.length > 0 && origin !== 'null') {
    const expectedHost = String(
      req.headers['x-forwarded-host'] ?? req.headers.host ?? ''
    )
      .split(',')[0]
      .trim()
      .toLowerCase();

    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (expectedHost && originHost !== expectedHost) {
        res.status(403).json({ error: 'Origen no autorizado para el proxy.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Cabecera de origen inválida.' });
      return;
    }
  }

  next();
}

async function createApp() {
  const app = express();
  const PORT = Number(process.env.PORT ?? 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Baseline security headers (omitting X-Frame-Options to preserve iframe compatibility)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'AireTV' });
  });

  const m3uRateLimit = createRateLimiter(30, 60_000);
  const xmltvRateLimit = createRateLimiter(20, 60_000);
  const hlsRateLimit = createRateLimiter(240, 60_000);

  // Fetch external M3U / M3U8 playlists safely
  app.get(
    '/api/proxy/m3u',
    requireSameOriginProxy,
    m3uRateLimit,
    async (req: Request, res: Response) => {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
      try {
        const { response } = await safeExternalFetch(rawUrl, 12000, 5 * 1024 * 1024);
        if (response.statusCode < 200 || response.statusCode >= 300) {
          res.status(502).json({
            error: `La fuente M3U respondió con estado ${response.statusCode}.`,
          });
          return;
        }
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=120');
        res.send(response.body.toString('utf-8'));
      } catch (err) {
        if (err instanceof ProxyError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(502).json({ error: 'Error al obtener la lista M3U.' });
      }
    }
  );

  // Fetch external XMLTV EPG feeds safely
  app.get(
    '/api/proxy/xmltv',
    requireSameOriginProxy,
    xmltvRateLimit,
    async (req: Request, res: Response) => {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
      try {
        const { response } = await safeExternalFetch(rawUrl, 15000, 15 * 1024 * 1024);
        if (response.statusCode < 200 || response.statusCode >= 300) {
          res.status(502).json({
            error: `La guía XMLTV respondió con estado ${response.statusCode}.`,
          });
          return;
        }
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.send(response.body.toString('utf-8'));
      } catch (err) {
        if (err instanceof ProxyError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(502).json({ error: 'Error al obtener la guía XMLTV.' });
      }
    }
  );

  // Relay HLS manifests and segments with pinned DNS, safe URL checks, and manifest URI rewriting
  const SAFE_HLS_MEDIA_TYPES = new Set([
    'video/mp2t',
    'video/mp4',
    'video/iso.segment',
    'audio/aac',
    'audio/mp4',
    'audio/mpeg',
    'text/vtt',
    'application/octet-stream',
  ]);

  app.get(
    '/api/proxy/hls',
    requireSameOriginProxy,
    hlsRateLimit,
    async (req: Request, res: Response) => {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
      try {
        const { response, finalUrl } = await safeExternalFetch(
          rawUrl,
          8500,
          12 * 1024 * 1024
        );
        if (response.statusCode < 200 || response.statusCode >= 300) {
          const forwardedStatus =
            response.statusCode === 401 ||
            response.statusCode === 403 ||
            response.statusCode === 404 ||
            response.statusCode === 410 ||
            response.statusCode === 451
              ? response.statusCode
              : 502;
          res.status(forwardedStatus).json({
            error: `Señal HLS no disponible (HTTP ${response.statusCode}).`,
            upstreamStatus: response.statusCode,
          });
          return;
        }

        const rawContentType = String(response.headers['content-type'] ?? '').toLowerCase();
        const baseMime = rawContentType.split(';')[0].trim();
        const isPlaylist =
          finalUrl.toLowerCase().includes('.m3u8') ||
          baseMime.includes('mpegurl') ||
          baseMime.includes('vnd.apple');

        if (isPlaylist) {
          if (response.body.byteLength > 2 * 1024 * 1024) {
            res.status(413).json({ error: 'El manifiesto HLS excede el tamaño permitido.' });
            return;
          }
          const manifestText = response.body.toString('utf-8');
          const rewritten = rewriteHlsManifest(manifestText, finalUrl, '/api/proxy/hls');
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.send(rewritten);
          return;
        }

        const safeType = SAFE_HLS_MEDIA_TYPES.has(baseMime)
          ? baseMime
          : 'application/octet-stream';
        res.setHeader('Content-Type', safeType);
        res.setHeader('Cache-Control', 'public, max-age=30');
        res.send(response.body);
      } catch (err) {
        if (err instanceof ProxyError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(502).json({ error: 'Error en la transmisión HLS.' });
      }
    }
  );

  const httpServer = http.createServer(app);

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`AireTV server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp();
