import { screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { anOrganization, fakeBackend, showApp } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const sixty = Array.from({ length: 60 }, (_, i) => anOrganization({ id: i + 1, name: `Company ${i + 1}` }))

it('goes back a page, and clears a search with one click', async () => {
  fakeBackend({ 'GET /organizations': sixty })
  const { user } = showApp('/organizations?page=2')
  expect(await screen.findByText('51 to 60 of 60')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Previous page' }))
  expect(screen.getByText('1 to 50 of 60')).toBeInTheDocument()
  const search = screen.getByRole('searchbox', { name: 'Search organizations' })
  await user.type(search, 'Company 60')
  expect(screen.getByText('1 to 1 of 1')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Clear search' }))
  expect(search).toHaveValue('')
  expect(screen.getByText('1 to 50 of 60')).toBeInTheDocument()
})
