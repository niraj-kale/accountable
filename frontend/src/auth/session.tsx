import { useQueryClient } from '@tanstack/react-query'
import type { User } from '@supabase/supabase-js'
import { createContext, use, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { onRefused, supabase } from './supabase'

interface Session {
  email: string
  /** The name set on them in Supabase's dashboard, if any. */
  name: string | null
  /** Signs out this browser only. */
  signOut: () => Promise<void>
}

const SessionContext = createContext<Session | null>(null)

/** Who is signed in. */
export function useSession(): Session {
  const session = use(SessionContext)
  if (!session) throw new Error('useSession only works inside the SignInGate')
  return session
}

export const SessionProvider = SessionContext

interface Person {
  id: string
  email: string
  name: string | null
}

/** The same fields, in the same order, as the backend reads. */
function nameOf(details: User['user_metadata']): string | null {
  const names: unknown[] = [details.display_name, details.full_name, details.name]
  const name = names.find((value) => typeof value === 'string' && value.trim() !== '')
  return typeof name === 'string' ? name.trim() : null
}

const personOf = (user: User): Person => ({ id: user.id, email: user.email ?? '', name: nameOf(user.user_metadata) })

/**
 * No person means signed out, unless `unreachable`: a stored sign-in couldn't be renewed, so who it is isn't known yet.
 * A person with no token means their sign-in ended while the app was open.
 */
interface SignIn {
  person: Person | null
  token: string | null
  unreachable?: boolean
}

/**
 * Follows Supabase's sign-in. Undefined until the stored sign-in has been read. `ended` is true when
 * the sign-in stopped being valid without anyone signing out, so what's on screen has to be kept.
 */
export function useSignIn() {
  const queryClient = useQueryClient()
  const [signIn, setSignIn] = useState<SignIn>()
  const [refused, setRefused] = useState<string | null>(null)
  const askedToSignOut = useRef(false)
  /** Whose records are loaded. */
  const loadedFor = useRef<string | null>(null)
  const ended = !!signIn?.person && (signIn.token === null || signIn.token === refused)

  useEffect(() => {
    const drop = () => {
      queryClient.clear()
      toast.dismiss()
    }
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        const person = personOf(session.user)
        if (loadedFor.current !== null && loadedFor.current !== person.id) drop()
        loadedFor.current = person.id
        setSignIn({ person, token: session.access_token })
      } else if (askedToSignOut.current) {
        drop()
        loadedFor.current = null
        setSignIn({ person: null, token: null })
      } else if (event === 'INITIAL_SESSION') {
        // Supabase gives no session when it can't renew the stored one, which it keeps. Asking again says why.
        // Not awaited, because Supabase is still waiting for this listener.
        void supabase.auth.getSession().then(({ error }) => {
          const unreachable = error?.name === 'AuthRetryableFetchError'
          // Anything heard in the meantime is newer than this answer.
          setSignIn((before) => before ?? { person: null, token: null, unreachable })
        })
      } else {
        setSignIn((before) => ({ person: before?.person ?? null, token: null }))
      }
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient])

  useEffect(() => onRefused(setRefused), [])

  // Whatever was refused in the meantime is asked for again.
  const wasEnded = useRef(false)
  useEffect(() => {
    if (wasEnded.current && !ended) void queryClient.invalidateQueries()
    wasEnded.current = ended
  }, [ended, queryClient])

  const signOut = async () => {
    askedToSignOut.current = true
    try {
      await supabase.auth.signOut({ scope: 'local' })
    } finally {
      askedToSignOut.current = false
    }
  }

  return signIn && { person: signIn.person, unreachable: signIn.unreachable, ended, signOut }
}
