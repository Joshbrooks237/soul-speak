import type { AsioDriverInfo } from '../../shared/types'

/**
 * Reads the text printed by `reg query HKLM\SOFTWARE\ASIO /s`.
 * This does not load the Steinberg SDK. It only reports drivers already installed on the machine.
 */
export function parseAsioRegistry(text: string): AsioDriverInfo[] {
  const drivers: AsioDriverInfo[] = []
  let current: { name: string; clsid?: string; description?: string } | null = null

  const flush = (): void => {
    if (current?.clsid) {
      drivers.push({
        name: current.name,
        clsid: current.clsid,
        description: current.description
      })
    }
    current = null
  }

  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue
    const trimmed = raw.trim()
    if (/^HKEY_/i.test(trimmed)) {
      flush()
      const name = trimmed.split('\\').pop() || 'ASIO'
      if (/^ASIO$/i.test(name)) continue
      current = { name }
      continue
    }
    if (!current) continue
    const clsid = raw.match(/CLSID\s+REG_\w+\s+(\{[0-9a-fA-F-]+\})/)
    if (clsid) current.clsid = clsid[1]
    const description = raw.match(/Description\s+REG_\w+\s+(.+)$/)
    if (description) current.description = description[1].trim()
  }
  flush()

  const seen = new Set<string>()
  return drivers.filter((driver) => {
    const key = driver.clsid.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
