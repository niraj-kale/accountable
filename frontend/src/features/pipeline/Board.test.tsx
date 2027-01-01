import { focusManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Deal } from '../../api/types'
import { aDeal, failure, fakeBackend, showApp } from '../../test-utils'

const STAGES = ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']
const COLUMN_WIDTH = 200
const CARDS_TOP = 100

// jsdom lays nothing out, and dragging goes by where things are. So the columns are placed side by
// side, and each card where the board put it.
function placeOf(element: Element): DOMRect {
  const stage = element.closest('section[aria-label]')?.getAttribute('aria-label')
  const x = STAGES.indexOf(stage ?? '') * COLUMN_WIDTH
  if (element.hasAttribute('data-rfd-droppable-id')) return new DOMRect(x, CARDS_TOP, 180, 600)
  if (element.hasAttribute('data-rfd-draggable-id')) {
    const top = Number.parseFloat((element as HTMLElement).style.top || '0')
    return new DOMRect(x, CARDS_TOP + top, 180, 80)
  }
  return new DOMRect()
}

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 600 })
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: 800 })
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 1280 })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return placeOf(this)
  })
})
afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight')
  Reflect.deleteProperty(document.documentElement, 'clientHeight')
  Reflect.deleteProperty(document.documentElement, 'clientWidth')
  focusManager.setFocused(undefined)
  // Messages outlive the page they were said on.
  toast.dismiss()
  vi.unstubAllGlobals()
})

const alpha = aDeal({ id: 1, name: 'Alpha', stage: 'New', value: 1_000, probability: 10, position: 0 })
const bravo = aDeal({ id: 2, name: 'Bravo', stage: 'New', value: 2_000, probability: 10, position: 1 })
const charlie = aDeal({ id: 3, name: 'Charlie', stage: 'Qualified', value: 4_000, probability: 25, position: 0 })
const delta = aDeal({ id: 4, name: 'Delta', stage: 'Negotiation', value: 8_000, probability: 75, position: 0 })
const echo = aDeal({ id: 5, name: 'Echo', stage: 'Won', value: 500, probability: 100, position: 0 })
const foxtrot = aDeal({ id: 6, name: 'Foxtrot', stage: 'Won', value: 500, probability: 100, position: 1 })
const DEALS = [alpha, bravo, charlie, delta, echo, foxtrot]

/** What the backend replies to a move, and what its list of deals has afterwards. */
function moved(deal: Deal, changes: Partial<Deal>, stage_change_id: number | null, new_customer: string | null = null) {
  const after = { ...deal, ...changes }
  return {
    reply: { deal: after, stage_change_id, new_customer },
    list: DEALS.map((other) => (other.id === deal.id ? after : other)),
  }
}

async function openBoard(replies: Record<string, unknown> = {}) {
  const backend = fakeBackend({ 'GET /deals': DEALS, ...replies })
  const app = showApp('/pipeline')
  await screen.findByRole('button', { name: /^Alpha/ })
  return { ...app, ...backend }
}

const column = (stage: string) => screen.getByRole('region', { name: stage })
const card = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) })
const CARD_NAMES = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot']
/** The cards in a column, from the top. */
const names = (stage: string) =>
  within(column(stage))
    .queryAllByRole('button', { name: (name) => !name.startsWith('Add deal') })
    .map((item) => CARD_NAMES.find((name) => item.textContent.startsWith(name)))

const KEYS = {
  Space: { key: ' ', keyCode: 32 },
  Escape: { key: 'Escape', keyCode: 27 },
  Enter: { key: 'Enter', keyCode: 13 },
  Up: { key: 'ArrowUp', keyCode: 38 },
  Right: { key: 'ArrowRight', keyCode: 39 },
  Down: { key: 'ArrowDown', keyCode: 40 },
}

/** The drag library goes by `keyCode`, which user-event leaves out. */
const press = (key: keyof typeof KEYS) => fireEvent.keyDown(document.activeElement!, KEYS[key])

const announced = async (text: string) => expect(await screen.findByText(text)).toBeInTheDocument()

async function pickUp(name: string, place: string) {
  card(name).focus()
  press('Space')
  await announced(`Picked up ${name} in ${place}.`)
}

/** Picks a card up, presses each arrow and waits to hear where it is, then drops it. */
async function drag(name: string, from: string, steps: [keyof typeof KEYS, string][]) {
  await pickUp(name, from)
  for (const [key, place] of steps) {
    press(key)
    await announced(`${name} is over ${place}.`)
  }
  press('Space')
  await announced(`${name} is now in ${steps.at(-1)![1]}.`)
}

/** A card slides to where it ends up, and jsdom doesn't say when a slide has finished. */
const settle = (name: string) => fireEvent.transitionEnd(card(name), { propertyName: 'transform' })

const posted = (sent: { method: string }[]) => sent.filter((request) => request.method === 'POST')

/** Keeps every save waiting until the returned function is called. */
function holdSaves() {
  let release = () => {}
  const held = new Promise<void>((done) => (release = done))
  const answer = globalThis.fetch
  vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
    if (options.method === 'POST') await held
    return answer(url, options)
  })
  return release
}

describe('moving a card with the keyboard', () => {
  it('moves it to another column, announcing each step, and saves where it went', async () => {
    const { reply, list } = moved(alpha, { stage: 'Qualified', probability: 25, position: 1 }, 7)
    const { sent, replies } = await openBoard({ 'POST /deals/1/move': reply })
    replies['GET /deals'] = list
    await drag('Alpha', 'New, place 1', [
      ['Down', 'New, place 2'],
      ['Right', 'Qualified, place 2'],
    ])
    expect(names('New')).toEqual(['Bravo'])
    expect(names('Qualified')).toEqual(['Charlie', 'Alpha'])
    await waitFor(() => expect(posted(sent)).toHaveLength(1))
    expect(posted(sent)[0]).toEqual({
      method: 'POST',
      path: '/deals/1/move',
      body: { stage: 'Qualified', before_id: null },
    })
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })

  it('saves which card it was dropped before', async () => {
    const { sent } = await openBoard({
      'POST /deals/1/move': moved(alpha, { stage: 'Qualified', position: -1 }, 7).reply,
    })
    await drag('Alpha', 'New, place 1', [['Right', 'Qualified, place 1']])
    await waitFor(() => expect(posted(sent)).toHaveLength(1))
    expect(posted(sent)[0]).toMatchObject({ body: { stage: 'Qualified', before_id: 3 } })
  })

  it('reorders a column', async () => {
    const { reply, list } = moved(bravo, { position: -1 }, null)
    const { sent, replies } = await openBoard({ 'POST /deals/2/move': reply })
    replies['GET /deals'] = list
    await drag('Bravo', 'New, place 2', [['Up', 'New, place 1']])
    expect(names('New')).toEqual(['Bravo', 'Alpha'])
    await waitFor(() => expect(posted(sent)).toHaveLength(1))
    expect(posted(sent)[0]).toMatchObject({ body: { stage: 'New', before_id: 1 } })
  })

  it.each(['Space', 'Escape'] as const)('leaves it where it was when %s is pressed without moving it', async (key) => {
    const { sent } = await openBoard()
    await pickUp('Alpha', 'New, place 1')
    press(key)
    await announced('Alpha is back where it was.')
    expect(names('New')).toEqual(['Alpha', 'Bravo'])
    expect(posted(sent)).toEqual([])
  })

  it('puts it back when Escape is pressed after moving it', async () => {
    const { sent } = await openBoard()
    await pickUp('Alpha', 'New, place 1')
    press('Right')
    await announced('Alpha is over Qualified, place 1.')
    press('Escape')
    settle('Alpha')
    await announced('Alpha is back where it was.')
    expect(names('New')).toEqual(['Alpha', 'Bravo'])
    expect(names('Qualified')).toEqual(['Charlie'])
    expect(posted(sent)).toEqual([])
  })

  it("doesn't open the deal when Enter is pressed while carrying it", async () => {
    const { router } = await openBoard()
    await pickUp('Alpha', 'New, place 1')
    press('Enter')
    expect(router.state.location.pathname).toBe('/pipeline')
    press('Escape')
    await announced('Alpha is back where it was.')
  })

  it('holds the board still until the card is dropped, then shows what has arrived', async () => {
    const { sent, replies } = await openBoard()
    await pickUp('Alpha', 'New, place 1')
    replies['GET /deals'] = [...DEALS, aDeal({ id: 7, name: 'Golf', stage: 'Lost' })]
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
    await waitFor(() => expect(sent.filter((request) => request.path === '/deals')).toHaveLength(2))
    await act(() => new Promise((done) => setTimeout(done, 20)))
    expect(screen.queryByRole('button', { name: /^Golf/ })).not.toBeInTheDocument()
    press('Escape')
    expect(await screen.findByRole('button', { name: /^Golf/ })).toBeInTheDocument()
  })
})

describe('dragging a card with the mouse', () => {
  const pointer = (x: number, y: number) => ({ button: 0, clientX: x, clientY: y })

  /** Presses on a card and moves far enough for it to be picked up. */
  async function grab(name: string) {
    fireEvent.mouseDown(card(name), pointer(50, 140))
    fireEvent.mouseMove(window, pointer(50, 150))
    await announced(`Picked up ${name} in New, place 1.`)
  }

  it('puts it back when it is let go outside the board, without opening it', async () => {
    const { sent, router } = await openBoard()
    await grab('Alpha')
    fireEvent.mouseMove(window, pointer(3000, 3000))
    await announced("Alpha isn't over a column.")
    fireEvent.mouseUp(window, pointer(3000, 3000))
    settle('Alpha')
    await announced('Alpha is back where it was.')
    expect(names('New')).toEqual(['Alpha', 'Bravo'])
    expect(posted(sent)).toEqual([])
    expect(router.state.location.pathname).toBe('/pipeline')
  })

  it('drops it in the column under the pointer once it has settled', async () => {
    const { sent } = await openBoard({
      'POST /deals/1/move': moved(alpha, { stage: 'Qualified', position: -1 }, 7).reply,
    })
    await grab('Alpha')
    fireEvent.mouseMove(window, pointer(250, 140))
    await announced('Alpha is over Qualified, place 1.')
    fireEvent.mouseUp(window, pointer(250, 140))
    settle('Alpha')
    await announced('Alpha is now in Qualified, place 1.')
    await waitFor(() => expect(posted(sent)).toHaveLength(1))
    expect(posted(sent)[0]).toMatchObject({ body: { stage: 'Qualified', before_id: 3 } })
  })
})

describe('after a card is dropped', () => {
  it('changes every total before the move is saved', async () => {
    await openBoard({ 'POST /deals/4/move': moved(delta, { stage: 'Won', probability: 100 }, 7).reply })
    const release = holdSaves()
    const figure = (name: string) => screen.getByText(name).parentElement
    expect(figure('Open pipeline')).toHaveTextContent('$15,000')
    expect(figure('Expected revenue')).toHaveTextContent('$7,300')
    await drag('Delta', 'Negotiation, place 1', [['Right', 'Won, place 1']])
    expect(figure('Open pipeline')).toHaveTextContent('$7,000')
    expect(figure('Expected revenue')).toHaveTextContent('$1,300')
    expect(column('Negotiation')).toHaveTextContent('0 deals$0$0 expected')
    expect(column('Won')).toHaveTextContent('3 deals$9,000$9,000 expected')
    expect(card('Delta')).toHaveTextContent('100%')
    expect(card('Delta')).toHaveTextContent('Oct 15, 2026')
    release()
  })

  it("puts the card and the totals back, and says why, when the move can't be saved", async () => {
    await openBoard({ 'POST /deals/4/move': failure(409, 'That column has changed.') })
    const release = holdSaves()
    await drag('Delta', 'Negotiation, place 1', [['Right', 'Won, place 1']])
    release()
    expect(await screen.findByRole('alert')).toHaveTextContent('That column has changed.')
    expect(names('Negotiation')).toEqual(['Delta'])
    expect(names('Won')).toEqual(['Echo', 'Foxtrot'])
    expect(screen.getByText('Open pipeline').parentElement).toHaveTextContent('$15,000')
  })

  it.each([
    ['Maria Lopez', 'Delta won. Maria Lopez is now a customer.'],
    [null, 'Delta won.'],
  ])('into Won, says so and offers Undo (new customer: %s)', async (newCustomer, message) => {
    const { reply, list } = moved(delta, { stage: 'Won', probability: 100, position: -1 }, 7, newCustomer)
    const { user, sent, replies } = await openBoard({
      'POST /deals/4/move': reply,
      'POST /deals/4/undo-move': delta,
    })
    replies['GET /deals'] = list
    await drag('Delta', 'Negotiation, place 1', [['Right', 'Won, place 1']])
    expect(await screen.findByText(message)).toBeInTheDocument()

    replies['GET /deals'] = DEALS
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(names('Negotiation')).toEqual(['Delta']))
    expect(posted(sent)[1]).toEqual({ method: 'POST', path: '/deals/4/undo-move', body: { stage_change_id: 7 } })
  })

  it('into Lost, says so and offers Undo', async () => {
    const { reply } = moved(echo, { stage: 'Lost', probability: 0 }, 8)
    await openBoard({ 'POST /deals/5/move': reply })
    await drag('Echo', 'Won, place 1', [['Right', 'Lost, place 1']])
    expect(await screen.findByText('Echo lost.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
  })

  it('within Won, has no message', async () => {
    const { reply, list } = moved(foxtrot, { position: -1 }, null)
    const { sent, replies } = await openBoard({ 'POST /deals/6/move': reply })
    replies['GET /deals'] = list
    await drag('Foxtrot', 'Won, place 2', [['Up', 'Won, place 1']])
    await waitFor(() => expect(sent.filter((request) => request.path === '/deals')).toHaveLength(2))
    expect(names('Won')).toEqual(['Foxtrot', 'Echo'])
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })
})
