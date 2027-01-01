import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Deal } from '../../api/types'
import { aDeal, anOrganization, fakeBackend, showApp } from '../../test-utils'

afterEach(() => vi.unstubAllGlobals())

/** The deals on an organization's page. */
async function openLinked(deals: Deal[]) {
  const backend = fakeBackend({
    'GET /organizations/1': { ...anOrganization(), contacts: [], deals },
    'GET /organizations': [anOrganization()],
    'GET /contacts': [],
    'POST /deals': { deal: aDeal({ name: 'Second order' }), stage_change_id: null, new_customer: null },
  })
  const app = showApp('/organizations/1')
  const panel = within(await screen.findByRole('region', { name: 'Deals' }))
  return { ...app, ...backend, panel }
}

it('lists each deal with its value, stage and close date, and marks late ones', async () => {
  const { panel } = await openLinked([
    aDeal(),
    aDeal({ id: 2, name: 'Old quote', stage: 'New', value: 500, close_date: '2026-10-01', late: true }),
  ])
  const [first, second] = panel.getAllByRole('listitem')
  expect(within(first!).getByRole('link', { name: 'Fleet renewal' })).toHaveAttribute('href', '/deals/1')
  expect(first).toHaveTextContent('$12,000')
  expect(first).toHaveTextContent('Proposal')
  expect(first).toHaveTextContent('Nov 20, 2026')
  expect(first).not.toHaveTextContent('Late')
  expect(second).toHaveTextContent('Old quote')
  expect(second).toHaveTextContent('Late')
})

it('leaves out a value and date that were never added', async () => {
  const { panel } = await openLinked([aDeal({ value: null, close_date: null })])
  expect(panel.getByRole('listitem')).toHaveTextContent(/^Fleet renewalProposal$/)
})

it('says when there are none', async () => {
  const { panel } = await openLinked([])
  expect(panel.getByText('No deals yet.')).toBeInTheDocument()
  expect(panel.queryByRole('listitem')).not.toBeInTheDocument()
})

it('adds a deal that is already linked to the record on the page', async () => {
  const { user, sent, panel } = await openLinked([])
  await user.click(panel.getByRole('button', { name: 'Add deal' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Add deal' }))
  expect(dialog.getByRole('combobox', { name: /^Organization/ })).toHaveValue('Harbor Foods')
  await user.type(dialog.getByRole('textbox', { name: /^Name/ }), 'Second order{Enter}')
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(sent.find((request) => request.method === 'POST')?.body).toMatchObject({
    name: 'Second order',
    organization_id: 1,
  })
})
