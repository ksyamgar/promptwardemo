import { isIP } from 'node:net';

const BLOCKED_HOSTNAME_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa'];
const BLOCKED_HOSTNAMES = new Set(['localhost', 'metadata.google.internal', 'metadata']);

/**
 * Validates an outbound external service URL (e.g. Upstash Redis REST) to mitigate SSRF:
 *  - strictly requires `https:` protocol
 *  - rejects embedded credentials in the URL
 *  - rejects IP literals (IPv4/IPv6 including loopback/private/link-local/metadata)
 *  - rejects loopback and internal hostnames (`localhost`, `*.local`, `*.internal`)
 */
export function validateExternalHttpsUrl(rawUrl: string, label = 'URL'): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error(`${label} must be non-empty.`);
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${label} is not a valid URL.`);
  }

  if (parsed.protocol !== 'https:') {
    throw new Error(`${label} must use https:// protocol.`);
  }

  if (parsed.username || parsed.password) {
    throw new Error(`${label} must not contain embedded credentials.`);
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) {
    throw new Error(`${label} must include a valid hostname.`);
  }

  if (isIP(host) !== 0) {
    throw new Error(`${label} must not target raw IP literals.`);
  }

  if (
    BLOCKED_HOSTNAMES.has(host) ||
    BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => host.endsWith(suffix))
  ) {
    throw new Error(`${label} must not target loopback or internal hostnames.`);
  }

  return parsed;
}

export function isValidExternalHttpsUrl(rawUrl: string): boolean {
  try {
    validateExternalHttpsUrl(rawUrl);
    return true;
  } catch {
    return false;
  }
}
