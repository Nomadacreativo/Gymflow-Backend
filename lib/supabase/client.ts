/// <reference types="vite/types/importMeta.d.ts" />
import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  validateSupabaseCredentials,
  type SupabaseConfigStatus,
} from './config';

const resolvedConfig = validateSupabaseCredentials(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY
);

let browserClientInstance: SupabaseClient | null = null;
let warnedOnce = false;

function warnUnavailableOnce(reason: SupabaseConfigStatus['reason']): void {
  if (warnedOnce || reason === 'ok') return;
  warnedOnce = true;
  console.warn(`[Supabase] Cliente deshabilitado de forma segura (${reason}).`);
}

export const isSupabaseConfigured = resolvedConfig.configured;

export function getSupabaseConfigStatus(): SupabaseConfigStatus {
  return {
    configured: resolvedConfig.configured,
    reason: resolvedConfig.reason,
    url: resolvedConfig.url,
  };
}

export function createClient(): SupabaseClient | null {
  if (!resolvedConfig.configured || !resolvedConfig.url || !resolvedConfig.key) {
    warnUnavailableOnce(resolvedConfig.reason);
    return null;
  }

  try {
    return createBrowserClient(resolvedConfig.url, resolvedConfig.key);
  } catch (err) {
    console.warn(
      '[Supabase] No se pudo inicializar el cliente de navegador:',
      err instanceof Error ? err.message : 'unknown'
    );
    return null;
  }
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!browserClientInstance && resolvedConfig.configured) {
    browserClientInstance = createClient();
  }
  return browserClientInstance;
}

export const supabase: SupabaseClient | null = getSupabaseClient();
