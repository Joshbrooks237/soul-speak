import fs from 'fs/promises'

export async function readClientIdFile(file: string): Promise<string> {
  try {
    const parsed = JSON.parse(await fs.readFile(file, 'utf8')) as { clientId?: unknown }
    return typeof parsed.clientId === 'string' ? parsed.clientId.trim() : ''
  } catch {
    return ''
  }
}

export async function resolveSpotifyClientId(options: {
  savedFile?: string
  bundledFiles?: string[]
  envValue?: string
}): Promise<string> {
  if (options.savedFile) {
    const saved = await readClientIdFile(options.savedFile)
    if (saved) return saved
  }
  const env = options.envValue?.trim()
  if (env) return env
  for (const file of options.bundledFiles || []) {
    const bundled = await readClientIdFile(file)
    if (bundled) return bundled
  }
  return ''
}
