import fs from 'fs/promises'
import path from 'path'
import type { PrepareResult } from '../shared/types'
import { ffmpegBinary } from './binaries'
import { decidePlayback } from './audio/playbackRoute'
import { inspectFile } from './inspect'
import type { Library } from './library'
import { issueMediaTicket } from './protocol'
import { runCommand } from './process'

export class Playback {
  constructor(private readonly library: Library, private readonly userData: string) {}

  async prepare(id: string, forceTranscode = false): Promise<PrepareResult> {
    const track = this.library.stored(id)
    if (!track) throw new Error('That track is no longer in the library')
    try {
      await fs.access(track.path)
    } catch {
      throw new Error('That file is no longer where Soul Speak left it')
    }
    const fresh = await inspectFile(track.path).catch(() => null)
    const codec = fresh?.tech.codec || track.tech.codec
    const formatName = fresh?.formatName || track.tech.container
    const decision = decidePlayback({ codec, formatName, forceTranscode })
    const tech = fresh?.tech || track.tech
    if (decision.mode === 'direct') {
      return { url: issueMediaTicket(track.path), mode: 'direct', note: decision.note, tech }
    }
    const bin = ffmpegBinary()
    if (!bin) throw new Error('FFmpeg is not available, so this file cannot be decoded')
    const output = path.join(this.userData, 'transcode', `${track.id}.wav`)
    const sourceStat = await fs.stat(track.path)
    const cached = await fs.stat(output).catch(() => null)
    if (!cached || cached.mtimeMs < sourceStat.mtimeMs || cached.size < 64) {
      await fs.mkdir(path.dirname(output), { recursive: true })
      const result = await runCommand(bin, ['-y', '-i', track.path, '-vn', '-c:a', 'pcm_s16le', output], 300000)
      if (result.code !== 0) {
        const tail = result.stderr.trim().split('\n').slice(-3).join(' ')
        throw new Error(tail || 'FFmpeg could not decode this file')
      }
    }
    return { url: issueMediaTicket(output), mode: 'transcoded', note: decision.note, tech }
  }
}
