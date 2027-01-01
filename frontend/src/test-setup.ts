import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, vi } from 'vitest'
import { fakeAuth } from './test-auth'

vi.mock('@supabase/supabase-js', async () => {
  const { fakeAuth } = await import('./test-auth')
  return { createClient: () => ({ auth: fakeAuth }) }
})

afterEach(() => {
  cleanup()
  fakeAuth.reset()
  // Messages outlive the page they were said on, so one test could pass on another's.
  toast.dismiss()
  // A choice of dark mode would carry over to the next test.
  localStorage.clear()
  for (const { name } of [...document.documentElement.attributes]) document.documentElement.removeAttribute(name)
})
