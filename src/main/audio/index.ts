import type { AudioHostReport, PreferredBackend } from '../../shared/types'

export async function probeAudioHost(preferred: PreferredBackend): Promise<AudioHostReport> {
  if (process.platform === 'win32') {
    const { probeWindows } = await import('./win32')
    return probeWindows(preferred)
  }
  if (process.platform === 'darwin') {
    const { probeDarwin } = await import('./darwin')
    return probeDarwin(preferred)
  }
  const { probeFallback } = await import('./fallback')
  return probeFallback(preferred)
}
