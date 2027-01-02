import { Check } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Dialog, Modal, ModalOverlay } from 'react-aria-components'
import { Button } from '../components/Button'
import { BOX, Frame } from '../components/fields'
import { SIGN_IN_UNREACHABLE, supabase } from './supabase'

const WRONG = "That email or password isn't right."

export function SignInScreen() {
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <title>Accountable</title>
      <div className="w-full max-w-sm">
        <SignInPanel />
      </div>
    </main>
  )
}

/** Someone is signed in, but Supabase can't be reached to renew it. The app opens by itself once it can. */
export function UnreachableScreen() {
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <title>Accountable</title>
      <p role="alert" className="font-medium text-alert">
        {SIGN_IN_UNREACHABLE}
      </p>
    </main>
  )
}

/** The sign-in screen over the app, which stays as it was underneath. It's modal, so it's above any open dialog. */
export function SignInCover() {
  return (
    <ModalOverlay
      isOpen
      isKeyboardDismissDisabled
      className="fixed inset-0 z-20 grid place-items-center overflow-y-auto bg-page p-6"
    >
      <Modal className="w-full max-w-sm">
        <Dialog aria-label="Sign in" className="outline-none">
          <SignInPanel />
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}

function SignInPanel() {
  const id = useId()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const signIn = async (event: FormEvent) => {
    event.preventDefault()
    if (signingIn) return
    setSigningIn(true)
    setProblem(null)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    // Supabase answers 400 to a wrong email or password. Anything else means it couldn't check.
    if (error) setProblem(error.status === 400 ? WRONG : SIGN_IN_UNREACHABLE)
    setSigningIn(false)
  }

  return (
    <form onSubmit={(event) => void signIn(event)} noValidate className="grid gap-3.5 rounded-panel bg-panel p-8">
      <div
        role="img"
        aria-label="Accountable"
        className="mb-3 grid size-12 place-items-center justify-self-center rounded-panel bg-midnight text-green"
      >
        <Check size={26} aria-hidden />
      </div>
      <Frame id={`${id}-email`} label="Email">
        <input
          id={`${id}-email`}
          type="email"
          autoComplete="username"
          // eslint-disable-next-line jsx-a11y/no-autofocus -- there's nothing else to do on this screen
          autoFocus
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={BOX}
        />
      </Frame>
      <Frame id={`${id}-password`} label="Password">
        <input
          id={`${id}-password`}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className={BOX}
        />
      </Frame>
      {problem && (
        <p role="alert" className="font-medium text-alert">
          {problem}
        </p>
      )}
      <Button look="main" type="submit" aria-disabled={signingIn} className="mt-2.5">
        {signingIn ? 'Signing in' : 'Sign in'}
      </Button>
    </form>
  )
}
