export type BackendId = 'coreaudio' | 'wasapi-shared' | 'wasapi-exclusive' | 'asio'

export type PreferredBackend = 'auto' | BackendId

export interface SourceTech {
  container?: string
  codec?: string
  sampleRate?: number
  bitDepth?: number
  channels?: number
  bitrate?: number
  lossless?: boolean
  probe: 'ffprobe' | 'tags' | 'unavailable'
}

export interface Track {
  id: string
  title: string
  artist: string
  album: string
  albumArtist: string
  genre?: string
  year?: number
  trackNo?: number
  discNo?: number
  duration: number
  artworkUrl: string | null
  tech: SourceTech
  addedAt: string
  lastPlayedAt?: string
  playCount: number
}

export interface Playlist {
  id: string
  name: string
  trackIds: string[]
  createdAt: string
}

export interface LibraryData {
  tracks: Track[]
  playlists: Playlist[]
}

export interface ImportProgress {
  completed: number
  total: number
  name: string
}

export interface ImportFailure {
  path: string
  error: string
}

export interface ImportResult {
  library: LibraryData
  added: number
  updated: number
  failed: ImportFailure[]
}

export interface PrepareResult {
  url: string
  mode: 'direct' | 'transcoded'
  note: string
  tech: SourceTech
}

export interface AudioDeviceInfo {
  id: string
  name: string
  backend: BackendId
  isDefault: boolean
  direction: 'output' | 'input' | 'unknown'
  channels?: number
  nominalSampleRate?: number
  nominalSampleRateSource?: string
  kind?: string
}

export interface AsioDriverInfo {
  name: string
  clsid: string
  description?: string
}

export interface BackendStatus {
  id: BackendId
  label: string
  available: boolean
  active: boolean
  canOpenStream: boolean
  detail: string
}

export interface KnownInterfaceReport {
  id: 'ur22-family'
  title: string
  detected: boolean
  detection: string
  summary: string
  sampleRates: number[]
  bitDepthNote: string
  bufferNote: string
  fallback: string
  notes: string[]
}

export interface AudioHostReport {
  platform: string
  activeBackend: BackendId
  preferred: PreferredBackend
  bitPerfect: false
  exclusive: boolean
  summary: string
  reason: string
  backends: BackendStatus[]
  devices: AudioDeviceInfo[]
  asioDrivers: AsioDriverInfo[]
  knownInterface: KnownInterfaceReport
  notes: string[]
}

export interface SpotifyStatus {
  connected: boolean
  clientId: string
  displayName?: string
  product?: string
  country?: string
  imageUrl?: string | null
  error?: string
}

export interface SpotifyRequest {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  path: string
  query?: Record<string, string | number | boolean | undefined>
  body?: unknown
}

export type MenuAction = 'about' | 'import'
