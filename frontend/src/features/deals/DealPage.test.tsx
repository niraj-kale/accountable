import { screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Deal } from '../../api/types'
import { aDeal, failure, fakeBackend, showApp } from '../../test-utils'

afterEach(() => {
  // Messages outlive the page they were said on.
  toast.dismiss()
  vi.unstubAllGlobals()
})

async function openDeal(changes: Partial<Deal> = {}, replies: Record<string, unknown> = {}) {
  const deal = aDeal(changes)
  const backend = fakeBackend({
    'GET /deals/1': deal,
    'GET /deals/1/timeline': [],
    'GET /contacts': [],
    'GET /organizations': [],
    ...replies,
  })
  const app = showApp('/deals/1')
  const heading = await screen.findByRole('heading', { level: 1, name: /Fleet renewal/ })
  return { ...app, ...backend, deal, heading }
}

const stageButton = (name: string) => within(screen.getByRole('group', { name: 'Stage' })).getByRole('button', { name })

const changes = (sent: { method: string }[]) => sent.filter((request) => request.method !== 'GET')

/** What the Details panel says, by name. */
function details() {
  const panel = within(screen.getByRole('region', { name: 'Details' }))
  const values = panel.getAllByRole('definition')
  return Object.fromEntries(panel.getAllByRole('term').map((term, i) => [term.textContent, values[i]!.textContent]))
}

describe("a deal's page", () => {
  it('shows its details, with links to its organization and main contact', async () => {
    const { heading } = await openDeal()
    expect(within(heading).getByText('Proposal')).toBeInTheDocument()
    expect(within(heading).queryByText('Late')).not.toBeInTheDocument()
    expect(details()).toEqual({
      Value: '$12,000',
      Probability: '50%',
      'Close date': 'Nov 20, 2026',
      Organization: 'Harbor Foods',
      'Main contact': 'Maria Lopez',
    })
    expect(screen.getByRole('link', { name: 'Harbor Foods' })).toHaveAttribute('href', '/organizations/1')
    expect(screen.getByRole('link', { name: 'Maria Lopez' })).toHaveAttribute('href', '/contacts/1')
    expect(screen.getByRole('region', { name: 'Timeline' })).toBeInTheDocument()
  })

  it("says what hasn't been added", async () => {
    await openDeal({
      value: null,
      close_date: null,
      organization_id: null,
      organization_name: null,
      main_contact_id: null,
      main_contact_name: null,
    })
    expect(details()).toEqual({
      Value: 'Not added',
      Probability: '50%',
      'Close date': 'Not added',
      Organization: 'Not added',
      'Main contact': 'Not added',
    })
  })

  it('marks a late deal', async () => {
    const { heading } = await openDeal({ late: true, close_date: '2026-10-01' })
    expect(within(heading).getByText('Late')).toBeInTheDocument()
  })

  it('opens the form to edit it, filled in', async () => {
    const { user } = await openDeal()
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit deal' })
    expect(within(dialog).getByRole('textbox', { name: /^Name/ })).toHaveValue('Fleet renewal')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('the stage buttons', () => {
  it('has a button for each stage, with the current one pressed', async () => {
    await openDeal()
    const buttons = within(screen.getByRole('group', { name: 'Stage' })).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual([
      'New',
      'Qualified',
      'Proposal',
      'Negotiation',
      'Won',
      'Lost',
    ])
    expect(buttons.filter((button) => button.getAttribute('aria-pressed') === 'true')).toEqual([
      stageButton('Proposal'),
    ])
  })

  it('changes the stage, says so, and shows the deal as saved', async () => {
    const moved = aDeal({ stage: 'Negotiation', probability: 75 })
    const { user, sent, replies } = await openDeal(
      {},
      { 'PATCH /deals/1': { deal: moved, stage_change_id: 3, new_customer: null } },
    )
    replies['GET /deals/1'] = moved
    await user.click(stageButton('Negotiation'))
    expect(await screen.findByText('Fleet renewal moved to Negotiation.')).toBeInTheDocument()
    await waitFor(() => expect(details().Probability).toBe('75%'))
    expect(stageButton('Negotiation')).toHaveAttribute('aria-pressed', 'true')
    expect(changes(sent)).toEqual([{ method: 'PATCH', path: '/deals/1', body: { stage: 'Negotiation' } }])
  })

  it.each([
    ['Won', 'Maria Lopez', 'Fleet renewal won. Maria Lopez is now a customer.'],
    ['Won', null, 'Fleet renewal won.'],
    ['Lost', null, 'Fleet renewal lost.'],
  ] as const)('says what choosing %s did (new customer: %s)', async (stage, new_customer, message) => {
    const closed = aDeal({ stage })
    const { user, replies } = await openDeal(
      {},
      { 'PATCH /deals/1': { deal: closed, stage_change_id: 3, new_customer } },
    )
    replies['GET /deals/1'] = closed
    await user.click(stageButton(stage))
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('does nothing when the current stage is chosen', async () => {
    const { user, sent } = await openDeal()
    await user.click(stageButton('Proposal'))
    expect(changes(sent)).toEqual([])
  })

  it('shows the choice at once, and takes no other until it is saved', async () => {
    const won = aDeal({ stage: 'Won' })
    const { user, sent, replies } = await openDeal(
      {},
      { 'PATCH /deals/1': { deal: won, stage_change_id: 3, new_customer: null } },
    )
    replies['GET /deals/1'] = won
    let release = () => {}
    const held = new Promise<void>((done) => (release = done))
    const answer = globalThis.fetch
    vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
      if (options.method === 'PATCH') await held
      return answer(url, options)
    })

    await user.click(stageButton('Won'))
    expect(stageButton('Won')).toHaveAttribute('aria-pressed', 'true')
    await user.click(stageButton('Lost'))
    release()

    expect(await screen.findByText('Fleet renewal won.')).toBeInTheDocument()
    expect(changes(sent)).toEqual([{ method: 'PATCH', path: '/deals/1', body: { stage: 'Won' } }])
  })

  it("goes back and says why when the change isn't saved", async () => {
    const { user } = await openDeal({}, { 'PATCH /deals/1': failure(409, 'The deal changed first.') })
    await user.click(stageButton('Won'))
    expect(await screen.findByRole('alert')).toHaveTextContent('The deal changed first.')
    expect(stageButton('Proposal')).toHaveAttribute('aria-pressed', 'true')
    expect(stageButton('Won')).toHaveAttribute('aria-pressed', 'false')
  })
})
