import {
  createClient as createBrowserClient,
  getSupabaseClient,
  getSupabaseConfigStatus,
  isSupabaseConfigured,
  supabase,
} from './supabase/client';

export const supabaseUrl = getSupabaseConfigStatus().url || '';

export {
  createBrowserClient,
  getSupabaseClient,
  getSupabaseConfigStatus,
  isSupabaseConfigured,
  supabase,
};

export default supabase;
