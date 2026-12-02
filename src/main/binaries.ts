import { createRequire } from 'module'
import fs from 'fs'

const require = createRequire(import.meta.url)

function existing(candidate: string | null | undefined): string | null {
  if (!candidate) return null
  const unpacked = candidate.replace('app.asar', 'app.asar.unpacked')
  if (!fs.existsSync(unpacked)) return null
  try {
    fs.chmodSync(unpacked, 0o755)
  } catch {
    // Windows does not need the executable bit.
  }
  return unpacked
}

export function ffmpegBinary(): string | null {
  try {
    return existing(require('ffmpeg-static') as string | null)
  } catch {
    return null
  }
}

export function ffprobeBinary(): string | null {
  try {
    const mod = require('ffprobe-static') as { path?: string }
    return existing(mod?.path)
  } catch {
    return null
  }
}
