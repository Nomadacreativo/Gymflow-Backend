export type SupabaseConfigReason =
  | 'ok'
  | 'missing_credentials'
  | 'invalid_url'
  | 'placeholder_credentials'
  | 'disallowed_secret_key';

export interface SupabaseConfigStatus {
  configured: boolean;
  reason: SupabaseConfigReason;
  url: string | null;
}

export interface SupabaseResolvedConfig extends SupabaseConfigStatus {
  key: string | null;
}

const PLACEHOLDER_PATTERNS = [
  /your[-_]?project/i,
  /your[-_]?supabase/i,
  /your[-_]?key/i,
  /placeholder/i,
  /example\.com/i,
  /^<.*>$/,
];

function isPlaceholderValue(value: string): boolean {
  return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(value));
}

function decodeBase64UrlSegment(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
    if (typeof globalThis.atob === 'function') {
      return globalThis.atob(padded);
    }
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(padded, 'base64').toString('utf8');
    }
    return null;
  } catch {
    return null;
  }
}

function isDisallowedServiceRoleKey(key: string): boolean {
  if (/^sb_secret_/i.test(key)) {
    return true;
  }
  const parts = key.split('.');
  if (parts.length === 3) {
    const decoded = decodeBase64UrlSegment(parts[1]);
    if (decoded) {
      try {
        const payload = JSON.parse(decoded) as { role?: unknown };
        if (payload && payload.role === 'service_role') {
          return true;
        }
      } catch {
        // Non-JSON payload; treat as opaque publishable key
      }
    }
  }
  return false;
}

export function validateSupabaseCredentials(
  rawUrl: string | undefined,
  rawKey: string | undefined
): SupabaseResolvedConfig {
  const trimmedUrl = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  const trimmedKey = typeof rawKey === 'string' ? rawKey.trim() : '';

  if (!trimmedUrl || !trimmedKey) {
    return {
      configured: false,
      reason: 'missing_credentials',
      url: null,
      key: null,
    };
  }

  if (isPlaceholderValue(trimmedUrl) || isPlaceholderValue(trimmedKey)) {
    return {
      configured: false,
      reason: 'placeholder_credentials',
      url: null,
      key: null,
    };
  }

  if (isDisallowedServiceRoleKey(trimmedKey)) {
    return {
      configured: false,
      reason: 'disallowed_secret_key',
      url: null,
      key: null,
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmedUrl);
  } catch {
    return {
      configured: false,
      reason: 'invalid_url',
      url: null,
      key: null,
    };
  }

  if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password || !parsedUrl.hostname) {
    return {
      configured: false,
      reason: 'invalid_url',
      url: null,
      key: null,
    };
  }

  return {
    configured: true,
    reason: 'ok',
    url: parsedUrl.origin,
    key: trimmedKey,
  };
}
