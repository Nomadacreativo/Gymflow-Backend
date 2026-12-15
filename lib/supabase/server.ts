import { createServerClient, parseCookieHeader, serializeCookieHeader } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'

export function createClient(request: Request): { supabase: SupabaseClient | null; headers: Headers } {
  const headers = new Headers()
  const supabaseUrl = process.env.VITE_SUPABASE_URL?.trim() || ''
  const supabasePublishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || ''

  if (!supabaseUrl || !supabasePublishableKey) {
    return { supabase: null, headers }
  }

  const supabase = createServerClient(
    supabaseUrl,
    supabasePublishableKey,
    {
      cookies: {
        getAll() {
          return parseCookieHeader(request.headers.get('Cookie') ?? '') as {
            name: string
            value: string
          }[]
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            headers.append(
              'Set-Cookie',
              serializeCookieHeader(name, value, {
                path: '/',
                httpOnly: true,
                secure: true,
                sameSite: 'none',
                ...options,
              })
            )
          )
        },
      },
    }
  )

  return { supabase, headers }
}
