import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js'
import { createClient as createBrowserClient, supabase as browserSupabase, isSupabaseConfigured } from './supabase/client'

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || ''
export const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || ''

// Standard JS Client (only initialized when environment variables are explicitly configured)
export const supabase: SupabaseClient | null =
  browserSupabase ||
  (supabaseUrl && supabasePublishableKey
    ? createSupabaseClient(supabaseUrl, supabasePublishableKey)
    : null)

export { createBrowserClient, isSupabaseConfigured }

export default supabase
