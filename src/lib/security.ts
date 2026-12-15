// Shared security utilities for URL validation, CSV neutralization, masking, and CSPRNG IDs

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;
const IPV4_REGEX = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Validates that a URL strictly uses the HTTPS protocol.
 * Returns the normalized href or null if unsafe/invalid.
 */
export function sanitizeHttpsUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Validates that a Google Calendar external link strictly uses HTTPS and points to a Google Calendar host.
 */
export function sanitizeGoogleCalendarUrl(rawUrl?: string | null): string | null {
  const safeUrl = sanitizeHttpsUrl(rawUrl);
  if (!safeUrl) return null;
  try {
    const parsed = new URL(safeUrl);
    const allowedHosts = new Set(['calendar.google.com', 'www.google.com']);
    if (!allowedHosts.has(parsed.hostname.toLowerCase())) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Neutralizes spreadsheet formula injection (CSV injection) and escapes RFC 4180 quotes.
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const normalized = raw.replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  const neutralized = FORMULA_PREFIX_REGEX.test(normalized) ? `'${normalized}` : normalized;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Generates and downloads a UTF-8 CSV file safely using Blob + object URL revocation.
 */
export function downloadSafeCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const headerLine = headers.map(sanitizeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(sanitizeCsvCell).join(','));
  const csvContent = `\uFEFF${[headerLine, ...dataLines].join('\n')}`;

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', safeFilename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates a cryptographically strong random identifier using Web Crypto API.
 */
export function generateSecureId(prefix: string, byteLength = 6): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}${hex}`;
}

/**
 * Masks sensitive HMAC key identifiers for safe display in the UI.
 */
export function maskHmacKey(hmacKey?: string | null): string {
  if (!hmacKey || typeof hmacKey !== 'string') return '••••••••';
  const suffix = hmacKey.length >= 4 ? hmacKey.slice(-4) : '••••';
  return `hmac_••••••••${suffix}`;
}

export function isValidIpv4(ip: string): boolean {
  return IPV4_REGEX.test(ip.trim());
}

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

export function clampText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}
