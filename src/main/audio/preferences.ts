import fs from 'fs/promises'
import path from 'path'
import type { PreferredBackend } from '../../shared/types'

const ALLOWED = new Set<PreferredBackend>(['auto', 'coreaudio', 'wasapi-shared', 'wasapi-exclusive', 'asio'])

export async function readPreferred(userData: string): Promise<PreferredBackend> {
  try {
    const raw = await fs.readFile(path.join(userData, 'audio-preferences.json'), 'utf8')
    const parsed = JSON.parse(raw) as { preferred?: string }
    if (parsed.preferred && ALLOWED.has(parsed.preferred as PreferredBackend)) {
      return parsed.preferred as PreferredBackend
    }
  } catch {
    // First launch has no preference file.
  }
  return 'auto'
}

export async function writePreferred(userData: string, preferred: PreferredBackend): Promise<void> {
  if (!ALLOWED.has(preferred)) throw new Error('Unknown audio backend')
  const file = path.join(userData, 'audio-preferences.json')
  const tmp = `${file}.tmp`
  await fs.writeFile(tmp, JSON.stringify({ preferred }, null, 2))
  await fs.rename(tmp, file)
}
