import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
  // Messages outlive the page they were said on, so one test could pass on another's.
  toast.dismiss()
})
