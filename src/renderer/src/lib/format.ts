export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const whole = Math.floor(seconds)
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor((whole % 3600) / 60)
  const remain = whole % 60
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(remain).padStart(2, '0')}`
  return `${minutes}:${String(remain).padStart(2, '0')}`
}

export function formatRate(rate?: number | null): string {
  if (!rate) return '—'
  const khz = rate / 1000
  return `${khz % 1 === 0 ? khz.toFixed(0) : khz.toFixed(1)} kHz`
}

export function formatBitrate(bits?: number): string {
  if (!bits) return '—'
  return `${Math.round(bits / 1000)} kbps`
}

export function formatDepth(bitDepth?: number, lossless?: boolean): string {
  if (lossless === false) return 'Lossy'
  if (!bitDepth) return '—'
  return `${bitDepth}-bit`
}

export function albumKey(artist: string, album: string): string {
  return `${artist.toLowerCase()}:::${album.toLowerCase()}`
}
