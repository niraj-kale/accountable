import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, queryDefaults, request } from './client'

const NOT_SAVED = "This change wasn't saved. Check that Accountable is still running, then try again."
const NOT_ANSWERING = "Accountable isn't answering. Check that it's still running, then try again."

function reply(body: string, status: number, type = 'application/json') {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body, { status, headers: { 'content-type': type } })),
  )
}

function noReply() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
  )
}

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(ApiError)
  return error as ApiError
}

afterEach(() => vi.unstubAllGlobals())

describe('request', () => {
  it('returns the reply', async () => {
    reply('{"id": 7}', 200)
    expect(await request('GET', '/deals/7')).toEqual({ id: 7 })
    expect(fetch).toHaveBeenCalledWith('/api/deals/7', expect.objectContaining({ method: 'GET' }))
  })

  it('returns nothing when the reply is empty', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 204 })),
    )
    expect(await request('DELETE', '/deals/7')).toBeNull()
  })

  it('passes on the message for each field', async () => {
    reply('{"message": "Check the highlighted fields.", "fields": {"name": "Enter a name."}}', 422)
    const error = await failure(request('POST', '/contacts', { name: '' }))
    expect(error).toMatchObject({
      status: 422,
      message: 'Check the highlighted fields.',
      fields: { name: 'Enter a name.' },
    })
  })

  it("says a change wasn't saved when there's no reply", async () => {
    noReply()
    expect(await failure(request('PATCH', '/deals/7', {}))).toMatchObject({ status: 0, message: NOT_SAVED, fields: {} })
  })

  it("says Accountable isn't answering when there's no reply while loading", async () => {
    noReply()
    expect(await failure(request('GET', '/deals'))).toMatchObject({ status: 0, message: NOT_ANSWERING })
  })

  it.each([500, 200])("treats a reply that isn't JSON as no reply (%i)", async (status) => {
    reply('<h1>Proxy error</h1>', status, 'text/html')
    expect(await failure(request('POST', '/deals', {}))).toMatchObject({ status: 0, message: NOT_SAVED })
    expect(await failure(request('GET', '/deals'))).toMatchObject({ status: 0, message: NOT_ANSWERING })
  })
})

describe('loading and saving', () => {
  it("still work when the browser says it's offline", async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    window.dispatchEvent(new Event('offline'))
    reply('{"ok": true}', 200)
    const client = new QueryClient({ defaultOptions: queryDefaults })
    expect(await client.fetchQuery({ queryKey: ['x'], queryFn: () => request('GET', '/x') })).toEqual({ ok: true })
    const saving = client.getMutationCache().build(client, { mutationFn: () => request('POST', '/x', {}) })
    expect(await saving.execute(undefined)).toEqual({ ok: true })
    window.dispatchEvent(new Event('online'))
  })

  it('loading tries again for about 3 seconds, but only when there was no reply', () => {
    const { retry, retryDelay } = queryDefaults.queries
    const silent = new ApiError(0, NOT_ANSWERING)
    let tries = 0
    while (retry(tries, silent)) tries += 1
    expect(tries * retryDelay).toBeGreaterThanOrEqual(2500)
    expect(tries * retryDelay).toBeLessThanOrEqual(3500)
    expect(retry(0, new ApiError(404, 'This deal no longer exists.'))).toBe(false)
  })

  it('saving never tries again by itself', () => {
    expect(queryDefaults.mutations.retry).toBe(false)
  })
})
