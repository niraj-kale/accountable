import { screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Deal } from '../../api/types'
import { aDeal, failure, fakeBackend, showApp } from '../../test-utils'

// jsdom lays nothing out, and a column only draws the cards that fit in it.
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 600 })
})
afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight')
  // Messages outlive the page they were said on.
  toast.dismiss()
  vi.unstubAllGlobals()
})

const DEALS = [
  aDeal({ id: 2, name: 'Bravo', stage: 'New', value: 4_000, probability: 10, position: 1 }),
  aDeal({
    id: 1,
    name: 'Alpha',
    stage: 'New',
    value: null,
    probability: 10,
    position: 0,
    close_date: null,
    organization_id: null,
    organization_name: null,
  }),
  aDeal({ id: 3, name: 'Charlie', stage: 'Proposal', value: 10_000, close_date: '2026-10-01', late: true }),
  aDeal({ id: 4, name: 'Delta', stage: 'Won', value: 7_000, probability: 100 }),
]

async function openPipeline(deals: Deal[] = DEALS) {
  const backend = fakeBackend({
    'GET /deals': deals,
    'GET /contacts': [],
    'GET /organizations': [],
    'POST /deals': { deal: aDeal({ id: 9, name: 'Echo' }), stage_change_id: null, new_customer: null },
  })
  const app = showApp('/pipeline')
  await screen.findByRole('heading', { level: 1, name: 'Pipeline' })
  await screen.findAllByRole('button', { name: 'Add deal' })
  return { ...app, ...backend }
}

const column = (stage: string) => screen.getByRole('region', { name: stage })
const cards = (stage: string) =>
  within(column(stage)).queryAllByRole('button', { name: (name) => !name.startsWith('Add deal') })
const card = (name: RegExp) => screen.getByRole('button', { name })
const dialog = () => within(screen.getByRole('dialog', { name: 'Add deal' }))

describe('the pipeline board', () => {
  it('has a column for each stage, in order, with its count, value and expected revenue', async () => {
    await openPipeline()
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'New2 deals',
      'Qualified0 deals',
      'Proposal1 deal',
      'Negotiation0 deals',
      'Won1 deal',
      'Lost0 deals',
    ])
    expect(column('New')).toHaveTextContent('$4,000$400 expected')
    expect(column('Qualified')).toHaveTextContent('$0$0 expected')
  })

  it('adds up the open deals for the whole board', async () => {
    await openPipeline()
    expect(screen.getByText('Open pipeline').parentElement).toHaveTextContent('$14,000')
    expect(screen.getByText('Expected revenue').parentElement).toHaveTextContent('$5,400')
  })

  it("shows each deal's name, organization, value, probability and close date, in its place", async () => {
    await openPipeline()
    expect(cards('New').map((item) => item.textContent)).toEqual([
      'AlphaNo organization10%No valueNo date',
      'BravoHarbor Foods10%$4,000Nov 20, 2026',
    ])
    expect(cards('Proposal').map((item) => item.textContent)).toEqual(['CharlieHarbor FoodsLate50%$10,000Oct 1, 2026'])
  })

  it("tells keyboard and screen reader users how to use a card's keys", async () => {
    await openPipeline()
    expect(card(/Bravo/)).toHaveAccessibleDescription(/Press Enter to open this deal.*press Space to pick it up/)
  })

  it("opens a card's deal with a click", async () => {
    const { user, router } = await openPipeline()
    await user.click(card(/Bravo/))
    expect(router.state.location.pathname).toBe('/deals/2')
  })

  it("opens a card's deal with Enter, and no other key", async () => {
    const { user, router } = await openPipeline()
    card(/Charlie/).focus()
    await user.keyboard('a')
    expect(router.state.location.pathname).toBe('/pipeline')
    await user.keyboard('{Enter}')
    expect(router.state.location.pathname).toBe('/deals/3')
  })

  it('draws only the cards in view in a long column, but counts them all', async () => {
    const many = Array.from({ length: 200 }, (_, i) =>
      aDeal({ id: i + 1, name: `Deal ${i + 1}`, stage: 'New', position: i }),
    )
    await openPipeline(many)
    expect(within(column('New')).getByRole('heading')).toHaveTextContent('200 deals')
    expect(cards('New')[0]).toHaveTextContent('Deal 1')
    expect(cards('New').length).toBeLessThan(30)
  })
})

describe('adding a deal from the pipeline', () => {
  it.each([
    ['Add deal', 'New'],
    ['Add deal in New', 'New'],
    ['Add deal in Negotiation', 'Negotiation'],
    ['Add deal in Won', 'Won'],
  ])('"%s" opens the form at %s', async (button, stage) => {
    const { user } = await openPipeline()
    await user.click(screen.getByRole('button', { name: button }))
    expect(dialog().getByRole('combobox', { name: /^Stage/ })).toHaveValue(stage)
    await user.click(dialog().getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('saves the deal at that stage, says so and loads the board again', async () => {
    const { user, sent, replies } = await openPipeline()
    await user.click(screen.getByRole('button', { name: 'Add deal in Proposal' }))
    replies['GET /deals'] = [...DEALS, aDeal({ id: 9, name: 'Echo', position: -1 })]
    await user.type(dialog().getByRole('textbox', { name: /^Name/ }), 'Echo{Enter}')
    expect(await screen.findByText('Echo added.')).toBeInTheDocument()
    await waitFor(() => expect(cards('Proposal')).toHaveLength(2))
    expect(cards('Proposal')[0]).toHaveTextContent('Echo')
    expect(sent.find((request) => request.method === 'POST')?.body).toMatchObject({ name: 'Echo', stage: 'Proposal' })
  })
})

describe('a pipeline with no deals', () => {
  it('says what will appear, and offers to add the first one at New', async () => {
    const { user } = await openPipeline([])
    expect(screen.getByRole('heading', { name: 'No deals yet' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'New' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    expect(dialog().getByRole('combobox', { name: /^Stage/ })).toHaveValue('New')
    await user.click(dialog().getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe("a pipeline that can't load", () => {
  it('says why, and loads when tried again', async () => {
    const { replies } = fakeBackend({ 'GET /deals': failure(500, 'Something went wrong in Accountable.') })
    const { user } = showApp('/pipeline')
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong in Accountable.')
    replies['GET /deals'] = DEALS
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: /Bravo/ })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
