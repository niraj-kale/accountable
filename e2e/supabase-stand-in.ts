/** A local stand-in for Supabase Auth, for the end-to-end tests and `npm run dev:test`. */
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'

export const PUBLISHABLE_KEY = 'stand-in-publishable-key'

export interface Person {
  id: string
  email: string
  password: string
  user_metadata: { display_name?: string }
}

export const SAM: Person = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'sam.reed@example.com',
  password: 'stand-in-password',
  user_metadata: { display_name: 'Sam Reed' },
}

/** Someone with no name set, who is shown by their email. */
export const JO: Person = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'jo.park@example.com',
  password: 'stand-in-password',
  user_metadata: {},
}

/** One sign-in, in one browser. */
interface SignIn {
  person: Person
  session: string
}

const PEOPLE = [SAM, JO]
const HOUR = 3600

const base64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
const now = () => Math.floor(Date.now() / 1000)

async function bodyOf(request: IncomingMessage): Promise<Record<string, string>> {
  let text = ''
  for await (const chunk of request) text += chunk
  return text ? JSON.parse(text) : {}
}

function reply(response: ServerResponse, status: number, value?: object): void {
  response.writeHead(status, { 'Content-Type': 'application/json' })
  response.end(value && JSON.stringify(value))
}

function refuse(response: ServerResponse, status: number, code: string, msg: string): void {
  reply(response, status, { code: status, error_code: code, msg })
}

/** The app is on another port, so the browser asks before it sends anything. */
function allowTheApp(request: IncomingMessage, response: ServerResponse): void {
  response.setHeader('Access-Control-Allow-Origin', '*')
  response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  response.setHeader('Access-Control-Allow-Headers', request.headers['access-control-request-headers'] ?? '*')
}

export class StandIn {
  private port = 0
  private server?: Server
  private readonly keys = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  private readonly keyId = randomUUID()
  /** By refresh token. */
  private readonly signIns = new Map<string, SignIn>()

  get url(): string {
    return `http://127.0.0.1:${this.port}`
  }

  /** Starting again after a stop uses the same port, which the app was started with. */
  async start(port = this.port): Promise<void> {
    const server = createServer((request, response) => {
      this.answer(request, response).catch((error) => refuse(response, 500, 'unexpected_failure', String(error)))
    })
    await new Promise<void>((done, fail) => {
      server.once('error', fail)
      server.listen(port, '127.0.0.1', done)
    })
    const address = server.address()
    this.port = typeof address === 'object' && address ? address.port : port
    this.server = server
  }

  async stop(): Promise<void> {
    const server = this.server
    if (!server) return
    this.server = undefined
    server.closeAllConnections()
    await new Promise((done) => server.close(done))
  }

  accessToken(person: Person, lifetime = HOUR, session: string = randomUUID()): string {
    const claims = {
      sub: person.id,
      email: person.email,
      user_metadata: person.user_metadata,
      iss: `${this.url}/auth/v1`,
      aud: 'authenticated',
      session_id: session,
      exp: now() + lifetime,
    }
    const signed = `${base64({ alg: 'ES256', typ: 'JWT', kid: this.keyId })}.${base64(claims)}`
    const signature = sign('sha256', Buffer.from(signed), { key: this.keys.privateKey, dsaEncoding: 'ieee-p1363' })
    return `${signed}.${signature.toString('base64url')}`
  }

  /** A new sign-in, as Supabase replies with it and supabase-js stores it. */
  signIn(person: Person, session: string = randomUUID()) {
    const refreshToken = randomUUID()
    this.signIns.set(refreshToken, { person, session })
    return {
      access_token: this.accessToken(person, HOUR, session),
      token_type: 'bearer',
      expires_in: HOUR,
      expires_at: now() + HOUR,
      refresh_token: refreshToken,
      user: this.user(person),
    }
  }

  /** No sign-in can be renewed after this. An access token still works until it runs out. */
  endSignIns(): void {
    this.signIns.clear()
  }

  private user({ id, email, user_metadata }: Person) {
    return { id, email, user_metadata, aud: 'authenticated', role: 'authenticated', app_metadata: {} }
  }

  private async answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    allowTheApp(request, response)
    const { pathname, searchParams } = new URL(request.url ?? '/', this.url)
    if (request.method === 'OPTIONS') return reply(response, 204)
    if (pathname === '/auth/v1/.well-known/jwks.json') return reply(response, 200, { keys: [this.publicKey()] })
    if (request.headers.apikey !== PUBLISHABLE_KEY) return refuse(response, 401, 'no_api_key', 'Invalid API key')
    if (pathname === '/auth/v1/token')
      return this.token(response, searchParams.get('grant_type'), await bodyOf(request))
    if (pathname === '/auth/v1/user') return this.signedInUser(request, response)
    if (pathname === '/auth/v1/logout') return this.logout(request, response, searchParams.get('scope'))
    return refuse(response, 404, 'not_found', `The stand-in has no ${pathname}`)
  }

  private publicKey() {
    return { ...this.keys.publicKey.export({ format: 'jwk' }), kid: this.keyId, alg: 'ES256', use: 'sig' }
  }

  private token(response: ServerResponse, grant: string | null, sent: Record<string, string>): void {
    if (grant === 'password') {
      const person = PEOPLE.find((one) => one.email === sent.email && one.password === sent.password)
      if (!person) return refuse(response, 400, 'invalid_credentials', 'Invalid login credentials')
      return reply(response, 200, this.signIn(person))
    }
    const refreshToken = sent.refresh_token ?? ''
    const renewed = this.signIns.get(refreshToken)
    if (!renewed) return refuse(response, 400, 'refresh_token_not_found', 'Invalid Refresh Token')
    this.signIns.delete(refreshToken)
    return reply(response, 200, this.signIn(renewed.person, renewed.session))
  }

  /** What the request's access token says, if it has one. */
  private claims(request: IncomingMessage): { sub: string; session_id: string } | undefined {
    const claims = request.headers.authorization?.split('.')[1]
    return claims ? JSON.parse(Buffer.from(claims, 'base64url').toString()) : undefined
  }

  private bearer(request: IncomingMessage): Person | undefined {
    const sub = this.claims(request)?.sub
    return PEOPLE.find((person) => person.id === sub)
  }

  private signedInUser(request: IncomingMessage, response: ServerResponse): void {
    const person = this.bearer(request)
    if (!person) return refuse(response, 401, 'bad_jwt', 'No one is signed in')
    return reply(response, 200, this.user(person))
  }

  /** As Supabase does: 'local' ends this browser's sign-in only, and anything else ends all of them. */
  private logout(request: IncomingMessage, response: ServerResponse, scope: string | null): void {
    const leaving = this.claims(request)
    for (const [token, { person, session }] of this.signIns) {
      const ends = scope === 'local' ? session === leaving?.session_id : person.id === leaving?.sub
      if (ends) this.signIns.delete(token)
    }
    return reply(response, 204)
  }
}
