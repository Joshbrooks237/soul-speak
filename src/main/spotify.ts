import { createHash, randomBytes } from 'crypto'
import fs from 'fs/promises'
import http from 'http'
import path from 'path'
import { shell, safeStorage } from 'electron'
import type { SpotifyRequest, SpotifyStatus } from '../shared/types'
import { resolveSpotifyClientId } from './spotifyConfig'

const REDIRECT = 'http://127.0.0.1:47831/callback'
const SCOPES = [
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'playlist-read-private',
  'streaming'
].join(' ')

interface TokenFile {
  access: string
  refresh: string
  expiresAt: number
}

interface Profile {
  displayName?: string
  product?: string
  country?: string
  imageUrl?: string | null
}

export class Spotify {
  private server: http.Server | null = null
  private profile: Profile = {}

  constructor(private readonly userData: string, private readonly bundledClientFiles: string[] = []) {}

  async status(): Promise<SpotifyStatus> {
    const clientId = await this.clientId()
    const tokens = await this.tokens()
    return {
      connected: Boolean(tokens?.refresh),
      clientId,
      ...this.profile
    }
  }

  async setClientId(clientId: string): Promise<SpotifyStatus> {
    const trimmed = clientId.trim()
    const previous = await this.clientId()
    await fs.mkdir(this.userData, { recursive: true })
    await fs.writeFile(this.settingsFile(), JSON.stringify({ clientId: trimmed }, null, 2))
    if (trimmed !== previous) {
      this.profile = {}
      await fs.unlink(this.tokenFile()).catch(() => undefined)
    }
    return this.status()
  }

  async login(): Promise<SpotifyStatus> {
    const clientId = await this.clientId()
    if (!clientId) throw new Error('Add a Spotify Client ID first')
    if (this.server) throw new Error('A Spotify sign-in is already open')
    const verifier = base64url(randomBytes(32))
    const challenge = base64url(createHash('sha256').update(verifier).digest())
    const state = base64url(randomBytes(16))
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.closeServer()
        reject(new Error('Spotify sign-in timed out'))
      }, 180000)
      const server = http.createServer(async (request, response) => {
        const url = new URL(request.url || '/', REDIRECT)
        if (url.pathname !== '/callback') {
          response.writeHead(404)
          response.end('Not found')
          return
        }
        const error = url.searchParams.get('error')
        const code = url.searchParams.get('code')
        const returned = url.searchParams.get('state')
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        if (error || !code || returned !== state) {
          response.end(page('Soul Speak could not connect.', 'You can close this tab. Music on this computer is unchanged.'))
          clearTimeout(timer)
          this.closeServer()
          reject(new Error(error === 'access_denied'
            ? 'Spotify sign-in was canceled. Music on this computer is unchanged.'
            : 'Spotify authorization failed. Music on this computer is unchanged.'))
          return
        }
        try {
          const tokens = await exchange(clientId, {
            grant_type: 'authorization_code',
            code,
            redirect_uri: REDIRECT,
            code_verifier: verifier
          })
          await this.writeTokens(tokens)
          response.end(page('Connected.', 'Soul Speak is signed in. You can close this tab.'))
          clearTimeout(timer)
          this.closeServer()
          resolve()
        } catch (exchangeError) {
          response.end(page('Soul Speak could not connect.', 'The token exchange failed. You can close this tab.'))
          clearTimeout(timer)
          this.closeServer()
          reject(exchangeError)
        }
      })
      this.server = server
      server.on('error', (error: NodeJS.ErrnoException) => {
        clearTimeout(timer)
        this.server = null
        if (error.code === 'EADDRINUSE') {
          reject(new Error('Port 47831 is already in use. Close the other app using it, then connect again.'))
          return
        }
        reject(error)
      })
      server.listen(47831, '127.0.0.1', () => {
        const params = new URLSearchParams({
          client_id: clientId,
          response_type: 'code',
          redirect_uri: REDIRECT,
          code_challenge_method: 'S256',
          code_challenge: challenge,
          state,
          scope: SCOPES
        })
        void shell.openExternal(`https://accounts.spotify.com/authorize?${params}`)
      })
    })
    await this.refreshProfile()
    return this.status()
  }

  async logout(): Promise<SpotifyStatus> {
    this.profile = {}
    await fs.unlink(this.tokenFile()).catch(() => undefined)
    return this.status()
  }

  async accessToken(): Promise<string | null> {
    const tokens = await this.freshTokens()
    return tokens?.access ?? null
  }

  async api(request: SpotifyRequest): Promise<unknown> {
    if (!request.path.startsWith('/') || request.path.startsWith('//') || request.path.includes('://')) {
      throw new Error('Invalid Spotify path')
    }
    const tokens = await this.freshTokens()
    if (!tokens) throw new Error('Connect Spotify first')
    const url = new URL(`https://api.spotify.com/v1${request.path}`)
    for (const [key, value] of Object.entries(request.query || {})) {
      if (value !== undefined) url.searchParams.set(key, String(value))
    }
    const response = await spotifyFetch(url, {
      method: request.method || 'GET',
      headers: {
        Authorization: `Bearer ${tokens.access}`,
        ...(request.body ? { 'Content-Type': 'application/json' } : {})
      },
      body: request.body ? JSON.stringify(request.body) : undefined
    })
    if (response.status === 204) return null
    const text = await response.text()
    const payload = text ? safeJson(text) : null
    if (!response.ok) {
      const message = spotifyMessage(payload) || `Spotify returned ${response.status}`
      if (response.status === 429) {
        const reason = payload && typeof payload === 'object'
          ? (payload as { error?: { reason?: string } }).error?.reason
          : undefined
        if (reason === 'QUOTA_EXCEEDED') {
          throw new Error('Spotify development quota is used up for this account. Polling is paused.')
        }
        const retryAfter = Number(response.headers.get('retry-after'))
        const seconds = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.ceil(retryAfter) : 30
        throw new Error(`Spotify is rate limiting requests. Retry in ${seconds}s.`)
      }
      if (response.status === 403 && /premium/i.test(message)) {
        throw new Error('Spotify playback controls need a Premium account.')
      }
      if (response.status === 404 && request.path.startsWith('/me/player')) {
        throw new Error('No active Spotify device. Open Spotify on a phone, computer, or speaker, then try again.')
      }
      throw new Error(message)
    }
    return payload
  }

  private async refreshProfile(): Promise<void> {
    try {
      const me = await this.api({ path: '/me' }) as {
        display_name?: string
        product?: string
        country?: string
        images?: Array<{ url: string }>
      }
      this.profile = {
        displayName: me.display_name,
        product: me.product,
        country: me.country,
        imageUrl: me.images?.[0]?.url ?? null
      }
    } catch {
      this.profile = {}
    }
  }

  private async freshTokens(): Promise<TokenFile | null> {
    const tokens = await this.tokens()
    if (!tokens) return null
    if (tokens.expiresAt > Date.now() + 60_000) return tokens
    const clientId = await this.clientId()
    if (!clientId || !tokens.refresh) return tokens
    const next = await exchange(clientId, { grant_type: 'refresh_token', refresh_token: tokens.refresh })
    const merged = { ...next, refresh: next.refresh || tokens.refresh }
    await this.writeTokens(merged)
    return merged
  }

  private clientId(): Promise<string> {
    return resolveSpotifyClientId({
      savedFile: this.settingsFile(),
      bundledFiles: this.bundledClientFiles,
      envValue: process.env.SOULSPEAK_SPOTIFY_CLIENT_ID
    })
  }

  private async tokens(): Promise<TokenFile | null> {
    try {
      const raw = await fs.readFile(this.tokenFile())
      const text = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString('utf8')
      const parsed = JSON.parse(text) as TokenFile
      if (!parsed.access || !parsed.refresh) return null
      return parsed
    } catch {
      return null
    }
  }

  private async writeTokens(tokens: TokenFile): Promise<void> {
    const text = JSON.stringify(tokens)
    const payload = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(text) : Buffer.from(text, 'utf8')
    await fs.writeFile(this.tokenFile(), payload)
  }

  private settingsFile(): string {
    return path.join(this.userData, 'spotify-settings.json')
  }

  private tokenFile(): string {
    return path.join(this.userData, 'spotify-token.bin')
  }

  private closeServer(): void {
    this.server?.close()
    this.server = null
  }
}

async function exchange(clientId: string, fields: Record<string, string>): Promise<TokenFile> {
  const body = new URLSearchParams({ client_id: clientId, ...fields })
  const response = await spotifyFetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  })
  const payload = await response.json() as {
    access_token?: string
    refresh_token?: string
    expires_in?: number
    error_description?: string
  }
  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description || 'Spotify token exchange failed')
  }
  return {
    access: payload.access_token,
    refresh: payload.refresh_token || fields.refresh_token || '',
    expiresAt: Date.now() + (payload.expires_in || 3600) * 1000
  }
}

async function spotifyFetch(url: string | URL, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init)
  } catch {
    throw new Error('Spotify could not be reached. Music on this computer keeps playing.')
  }
}

function spotifyMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null
  const error = (payload as { error?: { message?: string } | string }).error
  if (typeof error === 'string') return error
  return error?.message || null
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return { error: text }
  }
}

function base64url(value: Buffer): string {
  return value.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function page(title: string, body: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070b16;color:#f4efe8;font-family:Georgia,serif}
main{max-width:28rem;padding:2rem;text-align:center}h1{font-weight:500;letter-spacing:.08em}p{color:#d7e6f4}</style>
</head><body><main><h1>${title}</h1><p>${body}</p></main></body></html>`
}
