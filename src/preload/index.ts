import { clipboard, contextBridge, ipcRenderer, webUtils } from 'electron'
import { Channels } from '../shared/channels'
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
} from '../shared/types'

const api = {
  platform: process.platform,
  getVersion: (): Promise<string> => ipcRenderer.invoke(Channels.getVersion),
  getLibrary: (): Promise<LibraryData> => ipcRenderer.invoke(Channels.getLibrary),
  importPaths: (paths: string[]): Promise<ImportResult> => ipcRenderer.invoke(Channels.importPaths, paths),
  removeTrack: (id: string): Promise<LibraryData> => ipcRenderer.invoke(Channels.removeTrack, id),
  touchTrack: (id: string): Promise<void> => ipcRenderer.invoke(Channels.touchTrack, id),
  createPlaylist: (name: string): Promise<LibraryData> => ipcRenderer.invoke(Channels.createPlaylist, name),
  renamePlaylist: (id: string, name: string): Promise<LibraryData> => ipcRenderer.invoke(Channels.renamePlaylist, id, name),
  deletePlaylist: (id: string): Promise<LibraryData> => ipcRenderer.invoke(Channels.deletePlaylist, id),
  addToPlaylist: (id: string, trackIds: string[]): Promise<LibraryData> => ipcRenderer.invoke(Channels.addToPlaylist, id, trackIds),
  removeFromPlaylist: (id: string, trackId: string): Promise<LibraryData> => ipcRenderer.invoke(Channels.removeFromPlaylist, id, trackId),
  prepareTrack: (id: string, forceTranscode = false): Promise<PrepareResult> => ipcRenderer.invoke(Channels.prepareTrack, id, forceTranscode),
  pickMusic: (): Promise<string[]> => ipcRenderer.invoke(Channels.pickMusic),
  getAudioHost: (): Promise<AudioHostReport> => ipcRenderer.invoke(Channels.getAudioHost),
  setPreferredBackend: (preferred: PreferredBackend): Promise<AudioHostReport> => ipcRenderer.invoke(Channels.setPreferred, preferred),
  getPathForFile: (file: File): string => {
    try {
      return webUtils.getPathForFile(file)
    } catch {
      const withPath = file as File & { path?: string }
      return withPath.path || ''
    }
  },
  onLibraryProgress: (callback: (progress: ImportProgress) => void): (() => void) => {
    const listener = (_event: unknown, progress: ImportProgress): void => callback(progress)
    ipcRenderer.on(Channels.progress, listener)
    return () => ipcRenderer.removeListener(Channels.progress, listener)
  },
  onMenu: (callback: (action: MenuAction) => void): (() => void) => {
    const listener = (_event: unknown, action: MenuAction): void => {
      if (action === 'about' || action === 'import') callback(action)
    }
    ipcRenderer.on(Channels.menu, listener)
    return () => ipcRenderer.removeListener(Channels.menu, listener)
  },
  spotifyStatus: (): Promise<SpotifyStatus> => ipcRenderer.invoke(Channels.spotifyStatus),
  spotifySetClientId: (clientId: string): Promise<SpotifyStatus> => ipcRenderer.invoke(Channels.spotifySetClientId, clientId),
  spotifyLogin: (): Promise<SpotifyStatus> => ipcRenderer.invoke(Channels.spotifyLogin),
  spotifyLogout: (): Promise<SpotifyStatus> => ipcRenderer.invoke(Channels.spotifyLogout),
  spotifyApi: (request: SpotifyRequest): Promise<unknown> => ipcRenderer.invoke(Channels.spotifyApi, request),
  spotifyToken: (): Promise<string | null> => ipcRenderer.invoke(Channels.spotifyToken),
  copyText: (text: string): void => clipboard.writeText(text)
}

contextBridge.exposeInMainWorld('soulspeak', api)

export type SoulSpeakApi = typeof api
