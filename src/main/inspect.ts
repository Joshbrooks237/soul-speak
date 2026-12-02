import path from 'path'
import type { SourceTech } from '../shared/types'
import { ffmpegBinary, ffprobeBinary } from './binaries'
import { runCommand } from './process'

export interface ArtworkBlob {
  data: Buffer
  format: string
}

export interface Inspection {
  title: string
  artist: string
  album: string
  albumArtist: string
  genre?: string
  year?: number
  trackNo?: number
  discNo?: number
  duration: number
  picture?: ArtworkBlob
  tech: SourceTech
  formatName?: string
}

interface TagFile {
  common?: {
    title?: string
    artist?: string
    artists?: string[]
    album?: string
    albumartist?: string
    genre?: string[]
    year?: number
    track?: { no?: number | null }
    disk?: { no?: number | null }
    picture?: Array<{ data: Uint8Array; format: string }>
  }
  format?: {
    duration?: number
    sampleRate?: number
    bitsPerSample?: number
    numberOfChannels?: number
    bitrate?: number
    codec?: string
    container?: string
    lossless?: boolean
  }
}

interface ProbeStream {
  codec_type?: string
  codec_name?: string
  sample_rate?: string
  bits_per_sample?: number
  bits_per_raw_sample?: string | number
  channels?: number
  bit_rate?: string
  duration?: string
}

interface ProbeFile {
  format?: {
    format_name?: string
    duration?: string
    bit_rate?: string
    tags?: Record<string, string>
  }
  streams?: ProbeStream[]
}

export async function inspectFile(file: string): Promise<Inspection> {
  const [tags, probed] = await Promise.all([readTags(file), probeWithFfprobe(file)])
  return mergeInspection(file, tags, probed)
}

async function readTags(file: string): Promise<TagFile | null> {
  try {
    const load = new Function('specifier', 'return import(specifier)') as (
      specifier: string
    ) => Promise<{ parseFile: (filename: string) => Promise<TagFile> }>
    const mod = await load('music-metadata')
    return await mod.parseFile(file)
  } catch {
    return null
  }
}

async function probeWithFfprobe(file: string): Promise<ProbeFile | null> {
  const bin = ffprobeBinary()
  if (!bin) return null
  try {
    const result = await runCommand(
      bin,
      ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file],
      20000
    )
    if (result.code !== 0 || !result.stdout.trim()) return null
    return JSON.parse(result.stdout) as ProbeFile
  } catch {
    return null
  }
}

function mergeInspection(file: string, tags: TagFile | null, probed: ProbeFile | null): Inspection {
  const stream = probed?.streams?.find((item) => item.codec_type === 'audio')
  const probeTags = probed?.format?.tags || {}
  const base = path.basename(file, path.extname(file))
  const picture = tags?.common?.picture?.[0]
  const sampleRate = positive(stream?.sample_rate) ?? positive(tags?.format?.sampleRate)
  const bitDepth = positive(stream?.bits_per_raw_sample) ?? positive(stream?.bits_per_sample) ?? positive(tags?.format?.bitsPerSample)
  const channels = positive(stream?.channels) ?? positive(tags?.format?.numberOfChannels)
  const bitrate = positive(stream?.bit_rate) ?? positive(probed?.format?.bit_rate) ?? positive(tags?.format?.bitrate)
  const codec = stream?.codec_name || tags?.format?.codec
  const container = probed?.format?.format_name || tags?.format?.container
  const duration = positive(probed?.format?.duration) ?? positive(stream?.duration) ?? positive(tags?.format?.duration) ?? 0
  const lossless = inferLossless(codec, tags?.format?.lossless)
  const tech: SourceTech = {
    container,
    codec,
    sampleRate,
    bitDepth,
    channels,
    bitrate,
    lossless,
    probe: stream || probed?.format ? 'ffprobe' : tags?.format ? 'tags' : 'unavailable'
  }
  return {
    title: clean(tags?.common?.title) || clean(probeTags.title) || clean(probeTags.TITLE) || base,
    artist: clean(tags?.common?.artist) || clean(tags?.common?.artists?.[0]) || clean(probeTags.artist) || clean(probeTags.ARTIST) || 'Unknown artist',
    album: clean(tags?.common?.album) || clean(probeTags.album) || clean(probeTags.ALBUM) || 'Unknown album',
    albumArtist: clean(tags?.common?.albumartist) || clean(probeTags.album_artist) || clean(tags?.common?.artist) || clean(probeTags.artist) || 'Unknown artist',
    genre: clean(tags?.common?.genre?.[0]) || clean(probeTags.genre),
    year: positive(tags?.common?.year) ?? yearFrom(probeTags.date || probeTags.DATE),
    trackNo: positive(tags?.common?.track?.no) ?? leadingNumber(probeTags.track),
    discNo: positive(tags?.common?.disk?.no) ?? leadingNumber(probeTags.disc),
    duration,
    picture: picture && picture.data.byteLength < 8_000_000
      ? { data: Buffer.from(picture.data), format: picture.format || 'image/jpeg' }
      : undefined,
    tech,
    formatName: container
  }
}

function inferLossless(codec?: string, tagged?: boolean): boolean | undefined {
  if (!codec) return tagged
  const name = codec.toLowerCase()
  if (['flac', 'alac'].includes(name) || name.startsWith('pcm_')) return true
  if (['mp3', 'aac', 'opus', 'vorbis', 'wma'].includes(name)) return false
  return tagged
}

function clean(value?: string | null): string | undefined {
  const text = value?.trim()
  return text ? text : undefined
}

function positive(value: unknown): number | undefined {
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(number) || number <= 0) return undefined
  return number
}

function yearFrom(value?: string): number | undefined {
  if (!value) return undefined
  const match = value.match(/\d{4}/)
  return match ? Number(match[0]) : undefined
}

function leadingNumber(value?: string): number | undefined {
  if (!value) return undefined
  const match = value.match(/\d+/)
  return match ? Number(match[0]) : undefined
}

export function ffmpegAvailable(): boolean {
  return Boolean(ffmpegBinary())
}
