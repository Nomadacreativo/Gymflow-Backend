/// <reference types="vite/types/importMeta.d.ts" />
import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || ''
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || ''

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey)

export function createClient(): SupabaseClient | null {
  if (!supabaseUrl || !supabasePublishableKey) {
    return null
  }
  return createBrowserClient(supabaseUrl, supabasePublishableKey)
}

export const supabase = createClient()
