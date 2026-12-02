import { protocol, net } from 'electron'
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import { randomUUID } from 'crypto'

const tickets = new Map<string, string>()
let artworkDir = ''

export function registerPrivilegedScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'soulspeak',
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        corsEnabled: true,
        bypassCSP: true
      }
    }
  ])
}

export function initMediaRoots(userData: string): void {
  artworkDir = path.join(userData, 'artwork')
}

export function issueMediaTicket(file: string): string {
  const token = randomUUID()
  tickets.set(token, file)
  return `soulspeak://media/${token}`
}

export function artworkUrl(filename?: string): string | null {
  if (!filename) return null
  return `soulspeak://art/${encodeURIComponent(filename)}`
}

export function registerProtocolHandler(): void {
  protocol.handle('soulspeak', async (request) => {
    const url = new URL(request.url)
    if (url.hostname === 'media') {
      const token = decodeURIComponent(url.pathname.replace(/^\//, ''))
      const file = tickets.get(token)
      if (!file || !fs.existsSync(file)) return new Response('Not found', { status: 404 })
      return net.fetch(pathToFileURL(file).toString())
    }
    if (url.hostname === 'art') {
      const name = path.basename(decodeURIComponent(url.pathname.replace(/^\//, '')))
      const root = path.resolve(artworkDir)
      const file = path.resolve(root, name)
      if (!file.startsWith(root) || !fs.existsSync(file)) return new Response('Not found', { status: 404 })
      return net.fetch(pathToFileURL(file).toString())
    }
    return new Response('Not found', { status: 404 })
  })
}
