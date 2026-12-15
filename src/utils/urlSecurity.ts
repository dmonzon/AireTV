import net from 'node:net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
  '169.254.169.254',
]);

// Block sensitive non-web internal infrastructure ports while allowing standard HTTP/HTTPS and broadcast HLS ports
const BLOCKED_PORTS = new Set([
  21, 22, 23, 25, 53, 110, 111, 135, 139, 143, 445, 993, 995,
  1433, 1521, 2375, 2376, 3306, 3389, 5432, 5900, 6379, 9200, 11211, 27017,
]);

/**
 * Checks whether an IPv4 address belongs to loopback, private, link-local,
 * carrier-grade NAT, multicast, or reserved ranges.
 */
export function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map((octet) => Number(octet));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF protocol / TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast & reserved
  return false;
}

/**
 * Expands any valid IPv6 address (compressed, full, zone-qualified, or embedded IPv4)
 * into exactly 8 16-bit integer groups. Returns null if malformed.
 */
function parseIPv6ToGroups(rawIp: string): number[] | null {
  // Strip brackets and any IPv6 zone identifier (%eth0, %25eth0)
  const withoutBrackets = rawIp.toLowerCase().replace(/^\[|\]$/g, '');
  const zoneIdx = withoutBrackets.indexOf('%');
  const ip = zoneIdx >= 0 ? withoutBrackets.slice(0, zoneIdx) : withoutBrackets;

  if (!ip) return null;

  // Handle embedded dotted-quad IPv4 suffix (e.g. ::ffff:127.0.0.1 or 64:ff9b::169.254.169.254)
  let normalized = ip;
  const lastColon = ip.lastIndexOf(':');
  if (lastColon >= 0 && ip.slice(lastColon + 1).includes('.')) {
    const ipv4Part = ip.slice(lastColon + 1);
    if (!net.isIPv4(ipv4Part)) return null;
    const octets = ipv4Part.split('.').map((o) => Number(o));
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    normalized = `${ip.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const doubleColonParts = normalized.split('::');
  if (doubleColonParts.length > 2) return null;

  const parseSegment = (segment: string): number[] | null => {
    if (!segment) return [];
    const tokens = segment.split(':');
    const out: number[] = [];
    for (const token of tokens) {
      if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
      out.push(parseInt(token, 16));
    }
    return out;
  };

  if (doubleColonParts.length === 1) {
    const groups = parseSegment(doubleColonParts[0]);
    return groups && groups.length === 8 ? groups : null;
  }

  const head = parseSegment(doubleColonParts[0]);
  const tail = parseSegment(doubleColonParts[1]);
  if (!head || !tail) return null;

  const missing = 8 - (head.length + tail.length);
  if (missing < 1) return null;

  return [...head, ...new Array<number>(missing).fill(0), ...tail];
}

function groupsToIpv4String(hi: number, lo: number): string {
  return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
}

/**
 * Checks whether an IPv6 address is loopback, unspecified, unique-local, link-local,
 * multicast, NAT64, IPv4-compatible, or IPv4-mapped private (in dotted OR hex notation).
 */
export function isPrivateIPv6(rawIp: string): boolean {
  // Always block IPv6 addresses containing a zone identifier (link-local scope)
  if (rawIp.includes('%')) return true;

  const groups = parseIPv6ToGroups(rawIp);
  if (!groups) return true;

  const [g0, g1, g2, g3, g4, g5, g6, g7] = groups;
  const firstFiveZero = g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0;

  // Unspecified (::/128) and Loopback (::1/128)
  if (firstFiveZero && g5 === 0 && g6 === 0 && (g7 === 0 || g7 === 1)) {
    return true;
  }

  // Legacy IPv4-compatible IPv6 (::/96)
  if (firstFiveZero && g5 === 0) {
    return true;
  }

  // IPv4-mapped IPv6 (::ffff:0:0/96) — handles BOTH ::ffff:127.0.0.1 and ::ffff:7f00:1
  if (firstFiveZero && g5 === 0xffff) {
    return isPrivateIPv4(groupsToIpv4String(g6, g7));
  }

  // IPv4-translated (::ffff:0:0:0/96)
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0xffff && g5 === 0) {
    return isPrivateIPv4(groupsToIpv4String(g6, g7));
  }

  // NAT64 well-known prefix (64:ff9b::/96) & local NAT64 (64:ff9b:1::/48)
  if (g0 === 0x0064 && g1 === 0xff9b) {
    if (g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
      return isPrivateIPv4(groupsToIpv4String(g6, g7));
    }
    if (g2 === 0x0001) return true;
  }

  if (g0 === 0x0100 && g1 === 0 && g2 === 0 && g3 === 0) return true; // 100::/64 discard
  if ((g0 & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((g0 & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g0 & 0xffc0) === 0xfec0) return true; // fec0::/10 deprecated site-local
  if ((g0 & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (g0 === 0x2001 && (g1 === 0x0000 || g1 === 0x0db8)) return true; // Teredo / documentation
  if (g0 === 0x2002) return true; // 6to4 (can embed private IPv4)

  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '');
  if (clean.includes('%')) return true;
  const version = net.isIP(clean);
  if (version === 4) return isPrivateIPv4(clean);
  if (version === 6) return isPrivateIPv6(clean);
  return true;
}

export interface UrlValidationResult {
  valid: boolean;
  url?: URL;
  error?: string;
}

/**
 * Validates that an external URL uses http/https, avoids sensitive ports,
 * and does not target local, loopback, metadata, or private network hosts.
 */
export function validateExternalUrl(raw: string): UrlValidationResult {
  if (!raw || typeof raw !== 'string') {
    return { valid: false, error: 'URL requerida.' };
  }
  const trimmed = raw.trim();
  if (trimmed.length > 2048) {
    return { valid: false, error: 'La URL supera el límite permitido.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Formato de URL inválido.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Solo se permiten direcciones http:// o https://.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'No se permiten credenciales incrustadas en la URL.' };
  }

  if (parsed.port) {
    const portNum = Number(parsed.port);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535 || BLOCKED_PORTS.has(portNum)) {
      return { valid: false, error: 'Puerto de red no permitido para streaming.' };
    }
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost')
  ) {
    return { valid: false, error: 'Dirección de red local o restringida no permitida.' };
  }

  const bareHost = hostname.replace(/^\[|\]$/g, '');
  if (bareHost.includes('%') || (net.isIP(bareHost) !== 0 && isPrivateOrReservedIp(bareHost))) {
    return { valid: false, error: 'Dirección IP privada o reservada no permitida.' };
  }

  return { valid: true, url: parsed };
}

/**
 * Rewrites relative and absolute URLs inside an HLS .m3u8 playlist so nested playlists,
 * media segments, and URI="..." attributes route cleanly through the HLS proxy.
 * Any unsafe or internal target URLs embedded in a manifest are dropped safely.
 */
export function rewriteHlsManifest(
  manifestText: string,
  baseUrl: string,
  proxyEndpoint = '/api/proxy/hls'
): string {
  const wrapUrl = (target: string): string | null => {
    try {
      const resolved = new URL(target.trim(), baseUrl);
      const check = validateExternalUrl(resolved.toString());
      if (!check.valid || !check.url) {
        return null;
      }
      return `${proxyEndpoint}?url=${encodeURIComponent(check.url.toString())}`;
    } catch {
      return null;
    }
  };

  return manifestText
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/g, (_match, uriValue: string) => {
          const wrapped = wrapUrl(uriValue);
          return wrapped ? `URI="${wrapped}"` : 'URI=""';
        });
      }
      const wrapped = wrapUrl(trimmed);
      return wrapped ?? '# Enlace omitido por política de seguridad';
    })
    .join('\n');
}
