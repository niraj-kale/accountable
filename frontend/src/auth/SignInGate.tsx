import { Fragment, type ReactNode } from 'react'
import { SessionProvider, useSignIn } from './session'
import { SignInCover, SignInScreen, UnreachableScreen } from './SignIn'

/** Shows the app to someone signed in, and the sign-in screen to anyone else. */
export function SignInGate({ children }: { children: ReactNode }) {
  const signIn = useSignIn()
  if (!signIn) return null
  const { person, unreachable, ended, signOut } = signIn
  if (unreachable) return <UnreachableScreen />
  if (!person) return <SignInScreen />
  return (
    <SessionProvider value={{ email: person.email, name: person.name, signOut }}>
      {/* A different person gets a fresh app, with nothing the last one typed. */}
      <Fragment key={person.id}>{children}</Fragment>
      {ended && <SignInCover />}
    </SessionProvider>
  )
}
