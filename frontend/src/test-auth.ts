/** A stand-in for Supabase's sign-in. Every test starts signed in as `SAM`. */

interface FakeUser {
  id: string
  email: string
  user_metadata: Record<string, string>
}

interface FakeSession {
  access_token: string
  user: FakeUser
}

type Listener = (event: string, session: FakeSession | null) => void

export const SAM: FakeUser = { id: 'sam', email: 'sam@example.com', user_metadata: { display_name: 'Sam Reed' } }
export const JO: FakeUser = { id: 'jo', email: 'jo@example.com', user_metadata: {} }
export const PASSWORD = 'right-password'

const listeners = new Set<Listener>()
let session: FakeSession | null = null
let tokens = 0
/** What sign-in and renewal fail with, when Supabase is meant to be out of reach. */
let outage: { name: string; status: number } | null = null

const newSession = (user: FakeUser): FakeSession => ({ access_token: `token-${(tokens += 1)}`, user })

function become(event: string, next: FakeSession | null) {
  session = next
  for (const listener of listeners) listener(event, session)
}

export const fakeAuth = {
  async getSession() {
    return outage && session ? { data: { session: null }, error: outage } : { data: { session }, error: null }
  },
  onAuthStateChange(listener: Listener) {
    listeners.add(listener)
    // Like Supabase, which gives none when it can't renew the stored one.
    listener('INITIAL_SESSION', outage ? null : session)
    return { data: { subscription: { unsubscribe: () => void listeners.delete(listener) } } }
  },
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    if (outage) return { error: outage }
    const user = [SAM, JO].find((known) => known.email === email)
    if (!user || password !== PASSWORD) return { error: { status: 400 } }
    become('SIGNED_IN', newSession(user))
    return { error: null }
  },
  async signOut({ scope }: { scope: string }) {
    fakeAuth.signedOutWith.push(scope)
    become('SIGNED_OUT', null)
    return { error: null }
  },
  signedOutWith: [] as string[],

  /** The sign-in stops being valid, without anyone asking. */
  end: () => become('SIGNED_OUT', null),
  renew: () => become('TOKEN_REFRESHED', newSession(session!.user)),
  loseSupabase: () => void (outage = { name: 'AuthRetryableFetchError', status: 0 }),
  /** Supabase is back, and renews the stored sign-in. */
  findSupabase: () => {
    outage = null
    become('TOKEN_REFRESHED', newSession(session!.user))
  },
  token: () => session?.access_token,
  reset(signedIn: FakeUser | null = SAM) {
    outage = null
    fakeAuth.signedOutWith = []
    session = signedIn && newSession(signedIn)
  },
}

fakeAuth.reset()
