import { BrowserWindow, dialog, ipcMain } from 'electron'
import type { MenuAction, PreferredBackend, SpotifyRequest } from '../shared/types'
import { Channels } from '../shared/channels'
import type { Library } from './library'
import type { Playback } from './playback'
import type { Spotify } from './spotify'
import { probeAudioHost } from './audio'
import { readPreferred, writePreferred } from './audio/preferences'

const PREFERRED = new Set<PreferredBackend>(['auto', 'coreaudio', 'wasapi-shared', 'wasapi-exclusive', 'asio'])

export interface AppServices {
  library: Library
  playback: Playback
  spotify: Spotify
  userData: string
  version: string
  getWindow: () => BrowserWindow | null
}

export function registerIpc(services: AppServices): void {
  const sendProgress = (payload: unknown): void => {
    services.getWindow()?.webContents.send(Channels.progress, payload)
  }

  ipcMain.handle(Channels.getVersion, () => services.version)
  ipcMain.handle(Channels.getLibrary, () => services.library.data())
  ipcMain.handle(Channels.importPaths, async (_event, paths: unknown) => {
    if (!Array.isArray(paths) || paths.some((item) => typeof item !== 'string')) throw new Error('Nothing to import')
    return services.library.importPaths(paths, sendProgress)
  })
  ipcMain.handle(Channels.removeTrack, (_event, id: unknown) => services.library.removeTrack(requireString(id)))
  ipcMain.handle(Channels.touchTrack, (_event, id: unknown) => services.library.touch(requireString(id)))
  ipcMain.handle(Channels.createPlaylist, (_event, name: unknown) => services.library.createPlaylist(requireString(name)))
  ipcMain.handle(Channels.renamePlaylist, (_event, id: unknown, name: unknown) => services.library.renamePlaylist(requireString(id), requireString(name)))
  ipcMain.handle(Channels.deletePlaylist, (_event, id: unknown) => services.library.deletePlaylist(requireString(id)))
  ipcMain.handle(Channels.addToPlaylist, (_event, id: unknown, trackIds: unknown) => {
    if (!Array.isArray(trackIds) || trackIds.some((item) => typeof item !== 'string')) throw new Error('No tracks selected')
    return services.library.addToPlaylist(requireString(id), trackIds)
  })
  ipcMain.handle(Channels.removeFromPlaylist, (_event, id: unknown, trackId: unknown) => services.library.removeFromPlaylist(requireString(id), requireString(trackId)))
  ipcMain.handle(Channels.prepareTrack, (_event, id: unknown, force: unknown) => services.playback.prepare(requireString(id), force === true))
  ipcMain.handle(Channels.pickMusic, async () => {
    const options = {
      title: 'Import music',
      properties: ['openFile', 'openDirectory', 'multiSelections'] as Array<'openFile' | 'openDirectory' | 'multiSelections'>,
      filters: [{ name: 'Audio', extensions: ['flac', 'wav', 'mp3', 'alac', 'aiff', 'aif', 'aifc', 'm4a', 'aac'] }]
    }
    const win = services.getWindow()
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return result.canceled ? [] : result.filePaths
  })
  ipcMain.handle(Channels.getAudioHost, async () => probeAudioHost(await readPreferred(services.userData)))
  ipcMain.handle(Channels.setPreferred, async (_event, preferred: unknown) => {
    if (typeof preferred !== 'string' || !PREFERRED.has(preferred as PreferredBackend)) throw new Error('Unknown audio backend')
    await writePreferred(services.userData, preferred as PreferredBackend)
    return probeAudioHost(preferred as PreferredBackend)
  })
  ipcMain.handle(Channels.spotifyStatus, () => services.spotify.status())
  ipcMain.handle(Channels.spotifySetClientId, (_event, clientId: unknown) => services.spotify.setClientId(requireString(clientId, true)))
  ipcMain.handle(Channels.spotifyLogin, () => services.spotify.login())
  ipcMain.handle(Channels.spotifyLogout, () => services.spotify.logout())
  ipcMain.handle(Channels.spotifyToken, () => services.spotify.accessToken())
  ipcMain.handle(Channels.spotifyApi, (_event, request: unknown) => {
    if (!request || typeof request !== 'object') throw new Error('Invalid Spotify request')
    return services.spotify.api(request as SpotifyRequest)
  })
}

export function sendMenu(services: AppServices, action: MenuAction): void {
  services.getWindow()?.webContents.send(Channels.menu, action)
}

function requireString(value: unknown, allowEmpty = false): string {
  if (typeof value !== 'string') throw new Error('Missing value')
  if (!allowEmpty && !value.trim()) throw new Error('Missing value')
  return value
}
