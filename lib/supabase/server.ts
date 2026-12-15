import { createServerClient, parseCookieHeader, serializeCookieHeader } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  validateSupabaseCredentials,
  type SupabaseConfigReason,
} from './config';

export interface ServerSupabaseResult {
  supabase: SupabaseClient | null;
  headers: Headers;
  configured: boolean;
  reason: SupabaseConfigReason;
}

export function createClient(request: Request): ServerSupabaseResult {
  const headers = new Headers();
  const resolved = validateSupabaseCredentials(
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY
  );

  if (!resolved.configured || !resolved.url || !resolved.key) {
    return {
      supabase: null,
      headers,
      configured: false,
      reason: resolved.reason,
    };
  }

  try {
    const supabase = createServerClient(resolved.url, resolved.key, {
      cookies: {
        getAll() {
          return parseCookieHeader(request.headers.get('Cookie') ?? '') as {
            name: string;
            value: string;
          }[];
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            headers.append(
              'Set-Cookie',
              serializeCookieHeader(name, value, {
                ...options,
                path: options?.path || '/',
                httpOnly: true,
                secure: true,
                sameSite: 'none',
              })
            )
          );
        },
      },
    });

    return {
      supabase,
      headers,
      configured: true,
      reason: 'ok',
    };
  } catch (err) {
    console.warn(
      '[Supabase] No se pudo inicializar el cliente de servidor:',
      err instanceof Error ? err.message : 'unknown'
    );
    return {
      supabase: null,
      headers,
      configured: false,
      reason: 'invalid_url',
    };
  }
}
