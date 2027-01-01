import { createClient } from '@supabase/supabase-js'

declare global {
  interface ImportMetaEnv {
    readonly SUPABASE_URL: string
    readonly SUPABASE_PUBLISHABLE_KEY: string
  }
}

export const SIGN_IN_UNREACHABLE = "Sign-in can't be reached. Check that you're online, then try again."

// People sign in with a password only, so nothing is ever read from the address.
export const supabase = createClient(import.meta.env.SUPABASE_URL, import.meta.env.SUPABASE_PUBLISHABLE_KEY, {
  auth: { storageKey: 'accountable-auth', detectSessionInUrl: false },
})

/** The token to send with a request, renewed first if it has run out. Fails if it can't be renewed. */
export async function accessToken(): Promise<string | null> {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  return data.session?.access_token ?? null
}

type Listener = (token: string) => void

const listeners = new Set<Listener>()

/** Called with each token the backend refuses. */
export function onRefused(listener: Listener) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function reportRefused(token: string) {
  for (const listener of listeners) listener(token)
}
