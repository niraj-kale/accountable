import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
  // Messages outlive the page they were said on, so one test could pass on another's.
  toast.dismiss()
  // A choice of dark mode would carry over to the next test.
  localStorage.clear()
  for (const { name } of [...document.documentElement.attributes]) document.documentElement.removeAttribute(name)
})
