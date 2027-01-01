import { accessToken, reportRefused, SIGN_IN_UNREACHABLE } from '../auth/supabase'

export type FieldMessages = Record<string, string>

const NOT_SAVED = "This change wasn't saved. Check that Accountable is still running, then try again."
const NOT_ANSWERING = "Accountable isn't answering. Check that it's still running, then try again."

/** A failed request, with a message fit to show. A status of 0 means the backend never replied. */
export class ApiError extends Error {
  readonly status: number
  readonly fields: FieldMessages

  constructor(status: number, message: string, fields: FieldMessages = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE'

function headersFor(token: string | null, body: unknown) {
  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  return headers
}

export async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  // Not a refusal: the sign-in is kept, and renewed when Supabase can be reached.
  const token = await accessToken().catch(() => {
    throw new ApiError(0, SIGN_IN_UNREACHABLE)
  })
  let response: Response
  let reply: unknown = null
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: headersFor(token, body),
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (response.status !== 204) reply = await response.json()
  } catch {
    // No reply, or one that isn't JSON, which is what Vite sends when the backend is down.
    throw new ApiError(0, method === 'GET' ? NOT_ANSWERING : NOT_SAVED)
  }
  if (response.status === 401 && token) reportRefused(token)
  if (!response.ok) {
    const { message, fields } = reply as { message: string; fields: FieldMessages }
    throw new ApiError(response.status, message, fields)
  }
  return reply as T
}

const RETRY_EVERY = 500

/** 'always', because by default Query stops loading and saving when the computer is offline. */
export const queryDefaults = {
  queries: {
    networkMode: 'always' as const,
    // About 3 seconds, which covers the backend starting after the frontend.
    retry: (failures: number, error: Error) => error instanceof ApiError && error.status === 0 && failures < 6,
    retryDelay: RETRY_EVERY,
  },
  mutations: { networkMode: 'always' as const, retry: false },
}

/** What to say about any failure, including one that didn't come from the API. */
export function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : NOT_SAVED
}
