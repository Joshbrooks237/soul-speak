import fs from 'fs/promises'
import path from 'path'
import { randomUUID } from 'crypto'
import type { ImportProgress, ImportResult, LibraryData, Playlist, SourceTech, Track } from '../shared/types'
import { AUDIO_EXTENSIONS } from './extensions'
import { inspectFile, type ArtworkBlob } from './inspect'
import { artworkUrl } from './protocol'

interface StoredTrack {
  id: string
  path: string
  title: string
  artist: string
  album: string
  albumArtist: string
  genre?: string
  year?: number
  trackNo?: number
  discNo?: number
  duration: number
  artworkFile?: string
  tech: SourceTech
  addedAt: string
  lastPlayedAt?: string
  playCount: number
}

interface Store {
  tracks: StoredTrack[]
  playlists: Playlist[]
}

export class Library {
  private store: Store = { tracks: [], playlists: [] }
  private readonly file: string
  private readonly artDir: string

  constructor(private readonly userData: string) {
    this.file = path.join(userData, 'library.json')
    this.artDir = path.join(userData, 'artwork')
  }

  async load(): Promise<void> {
    await fs.mkdir(this.artDir, { recursive: true })
    await fs.mkdir(path.join(this.userData, 'transcode'), { recursive: true })
    try {
      const raw = await fs.readFile(this.file, 'utf8')
      const parsed = JSON.parse(raw) as Store
      this.store = {
        tracks: Array.isArray(parsed.tracks) ? parsed.tracks : [],
        playlists: Array.isArray(parsed.playlists) ? parsed.playlists : []
      }
    } catch {
      this.store = { tracks: [], playlists: [] }
    }
  }

  data(): LibraryData {
    return {
      tracks: this.store.tracks.map((track) => this.toDto(track)),
      playlists: this.store.playlists.map((playlist) => ({ ...playlist, trackIds: [...playlist.trackIds] }))
    }
  }

  stored(id: string): StoredTrack | undefined {
    return this.store.tracks.find((track) => track.id === id)
  }

  async importPaths(inputs: string[], onProgress?: (progress: ImportProgress) => void): Promise<ImportResult> {
    const files: string[] = []
    const seen = new Set<string>()
    for (const input of inputs) await collectAudio(input, files, seen)
    let added = 0
    let updated = 0
    const failed: ImportResult['failed'] = []
    let completed = 0
    await pool(files, 3, async (file) => {
      try {
        const existed = this.store.tracks.some((track) => track.path === file)
        await this.ingest(file)
        if (existed) updated += 1
        else added += 1
      } catch (error) {
        failed.push({ path: file, error: error instanceof Error ? error.message : 'Could not read this file' })
      } finally {
        completed += 1
        onProgress?.({ completed, total: files.length, name: path.basename(file) })
      }
    })
    await this.save()
    return { library: this.data(), added, updated, failed }
  }

  async removeTrack(id: string): Promise<LibraryData> {
    const track = this.stored(id)
    this.store.tracks = this.store.tracks.filter((item) => item.id !== id)
    this.store.playlists = this.store.playlists.map((playlist) => ({
      ...playlist,
      trackIds: playlist.trackIds.filter((trackId) => trackId !== id)
    }))
    if (track?.artworkFile) {
      await fs.unlink(path.join(this.artDir, track.artworkFile)).catch(() => undefined)
    }
    await this.save()
    return this.data()
  }

  async touch(id: string): Promise<void> {
    const track = this.stored(id)
    if (!track) return
    track.lastPlayedAt = new Date().toISOString()
    track.playCount += 1
    await this.save()
  }

  async createPlaylist(name: string): Promise<LibraryData> {
    const trimmed = name.trim().slice(0, 80)
    if (!trimmed) throw new Error('Give the playlist a name')
    this.store.playlists.unshift({
      id: randomUUID(),
      name: trimmed,
      trackIds: [],
      createdAt: new Date().toISOString()
    })
    await this.save()
    return this.data()
  }

  async renamePlaylist(id: string, name: string): Promise<LibraryData> {
    const trimmed = name.trim().slice(0, 80)
    if (!trimmed) throw new Error('Give the playlist a name')
    const playlist = this.playlist(id)
    playlist.name = trimmed
    await this.save()
    return this.data()
  }

  async deletePlaylist(id: string): Promise<LibraryData> {
    this.store.playlists = this.store.playlists.filter((playlist) => playlist.id !== id)
    await this.save()
    return this.data()
  }

  async addToPlaylist(id: string, trackIds: string[]): Promise<LibraryData> {
    const playlist = this.playlist(id)
    const known = new Set(this.store.tracks.map((track) => track.id))
    for (const trackId of trackIds) {
      if (known.has(trackId) && !playlist.trackIds.includes(trackId)) playlist.trackIds.push(trackId)
    }
    await this.save()
    return this.data()
  }

  async removeFromPlaylist(id: string, trackId: string): Promise<LibraryData> {
    const playlist = this.playlist(id)
    playlist.trackIds = playlist.trackIds.filter((item) => item !== trackId)
    await this.save()
    return this.data()
  }

  private playlist(id: string): Playlist {
    const playlist = this.store.playlists.find((item) => item.id === id)
    if (!playlist) throw new Error('That playlist is gone')
    return playlist
  }

  private async ingest(file: string): Promise<void> {
    const info = await inspectFile(file)
    const existing = this.store.tracks.find((track) => track.path === file)
    const id = existing?.id ?? randomUUID()
    const artworkFile = info.picture ? await this.saveArtwork(id, info.picture, existing?.artworkFile) : existing?.artworkFile
    const next: StoredTrack = {
      id,
      path: file,
      title: info.title,
      artist: info.artist,
      album: info.album,
      albumArtist: info.albumArtist,
      genre: info.genre,
      year: info.year,
      trackNo: info.trackNo,
      discNo: info.discNo,
      duration: info.duration,
      artworkFile,
      tech: info.tech,
      addedAt: existing?.addedAt ?? new Date().toISOString(),
      lastPlayedAt: existing?.lastPlayedAt,
      playCount: existing?.playCount ?? 0
    }
    if (existing) Object.assign(existing, next)
    else this.store.tracks.push(next)
  }

  private async saveArtwork(id: string, picture: ArtworkBlob, previous?: string): Promise<string> {
    const ext = picture.format.includes('png') ? 'png' : picture.format.includes('webp') ? 'webp' : 'jpg'
    const filename = `${id}.${ext}`
    await fs.writeFile(path.join(this.artDir, filename), picture.data)
    if (previous && previous !== filename) await fs.unlink(path.join(this.artDir, previous)).catch(() => undefined)
    return filename
  }

  private toDto(track: StoredTrack): Track {
    return {
      id: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      albumArtist: track.albumArtist,
      genre: track.genre,
      year: track.year,
      trackNo: track.trackNo,
      discNo: track.discNo,
      duration: track.duration,
      artworkUrl: artworkUrl(track.artworkFile),
      tech: track.tech,
      addedAt: track.addedAt,
      lastPlayedAt: track.lastPlayedAt,
      playCount: track.playCount
    }
  }

  private async save(): Promise<void> {
    const tmp = `${this.file}.tmp`
    await fs.writeFile(tmp, JSON.stringify(this.store, null, 2))
    await fs.rename(tmp, this.file)
  }
}

async function collectAudio(input: string, out: string[], seen: Set<string>): Promise<void> {
  let stat
  try {
    stat = await fs.stat(input)
  } catch {
    return
  }
  if (stat.isDirectory()) {
    const entries = await fs.readdir(input, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      await collectAudio(path.join(input, entry.name), out, seen)
    }
    return
  }
  if (!stat.isFile()) return
  if (!AUDIO_EXTENSIONS.has(path.extname(input).toLowerCase())) return
  const real = await fs.realpath(input).catch(() => input)
  if (seen.has(real)) return
  seen.add(real)
  out.push(real)
}

async function pool<T>(items: T[], limit: number, worker: (item: T) => Promise<void>): Promise<void> {
  if (!items.length) return
  let cursor = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const item = items[cursor]
      cursor += 1
      await worker(item)
    }
  })
  await Promise.all(runners)
}
