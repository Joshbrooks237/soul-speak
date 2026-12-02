/// <reference types="vite/client" />

import type {
  AudioHostReport,
  ImportProgress,
  ImportResult,
  LibraryData,
  MenuAction,
  PreferredBackend,
  PrepareResult,
  SpotifyRequest,
  SpotifyStatus
} from '@shared/types'

interface SoulSpeakApi {
  platform: NodeJS.Platform
  getVersion: () => Promise<string>
  getLibrary: () => Promise<LibraryData>
  importPaths: (paths: string[]) => Promise<ImportResult>
  removeTrack: (id: string) => Promise<LibraryData>
  touchTrack: (id: string) => Promise<void>
  createPlaylist: (name: string) => Promise<LibraryData>
  renamePlaylist: (id: string, name: string) => Promise<LibraryData>
  deletePlaylist: (id: string) => Promise<LibraryData>
  addToPlaylist: (id: string, trackIds: string[]) => Promise<LibraryData>
  removeFromPlaylist: (id: string, trackId: string) => Promise<LibraryData>
  prepareTrack: (id: string, forceTranscode?: boolean) => Promise<PrepareResult>
  pickMusic: () => Promise<string[]>
  getAudioHost: () => Promise<AudioHostReport>
  setPreferredBackend: (preferred: PreferredBackend) => Promise<AudioHostReport>
  getPathForFile: (file: File) => string
  onLibraryProgress: (callback: (progress: ImportProgress) => void) => () => void
  onMenu: (callback: (action: MenuAction) => void) => () => void
  spotifyStatus: () => Promise<SpotifyStatus>
  spotifySetClientId: (clientId: string) => Promise<SpotifyStatus>
  spotifyLogin: () => Promise<SpotifyStatus>
  spotifyLogout: () => Promise<SpotifyStatus>
  spotifyApi: (request: SpotifyRequest) => Promise<unknown>
  spotifyToken: () => Promise<string | null>
  copyText: (text: string) => void
}

declare global {
  interface Window {
    soulspeak: SoulSpeakApi
  }
}

export {}
