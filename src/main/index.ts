import { app, BrowserWindow, session, shell } from 'electron'
import fs from 'fs'
import path from 'path'
import { probeAudioHost } from './audio'
import { installMenu } from './menu'
import { Library } from './library'
import { Playback } from './playback'
import { Spotify } from './spotify'
import { registerIpc, sendMenu, type AppServices } from './ipc'
import { initMediaRoots, registerPrivilegedScheme, registerProtocolHandler } from './protocol'

registerPrivilegedScheme()

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.setName('Soul Speak')
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })
  app.whenReady().then(() => {
    void start()
  })
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}

let services: AppServices | null = null

async function start(): Promise<void> {
  const userData = app.getPath('userData')
  initMediaRoots(userData)
  registerProtocolHandler()
  installContentPolicy()
  const library = new Library(userData)
  await library.load()
  const playback = new Playback(library, userData)
  const spotify = new Spotify(userData, [
    path.join(process.resourcesPath, 'spotify', 'spotify-client.json'),
    path.join(path.dirname(process.execPath), 'spotify-client.json'),
    path.join(app.getAppPath(), 'build', 'spotify', 'spotify-client.json')
  ])
  services = {
    library,
    playback,
    spotify,
    userData,
    version: app.getVersion(),
    getWindow: () => BrowserWindow.getAllWindows()[0] ?? null
  }
  registerIpc(services)
  installMenu((action) => {
    if (services) sendMenu(services, action)
  })
  const icon = findIcon()
  if (process.platform === 'darwin' && icon) app.dock?.setIcon(icon)
  createWindow()
  void probeAudioHost('auto').catch(() => undefined)
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 1100,
    minHeight: 720,
    show: false,
    backgroundColor: '#070b16',
    title: 'Soul Speak',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
    trafficLightPosition: { x: 18, y: 16 },
    titleBarOverlay: process.platform === 'win32'
      ? { color: '#070b16', symbolColor: '#f4efe8', height: 42 }
      : undefined,
    autoHideMenuBar: process.platform === 'win32',
    icon: findIcon(),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })
  win.on('ready-to-show', () => win.show())
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    const local = url.startsWith('file:') || url.startsWith('http://localhost') || url.startsWith('http://127.0.0.1')
    if (!local) event.preventDefault()
  })
  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void win.loadFile(path.join(__dirname, '../renderer/index.html'))
}

function installContentPolicy(): void {
  if (!app.isPackaged) return
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self' soulspeak:; script-src 'self' https://sdk.scdn.co; style-src 'self' 'unsafe-inline'; img-src 'self' soulspeak: data: blob: https://i.scdn.co https://mosaic.scdn.co https://*.scdn.co https://*.spotifycdn.com; media-src 'self' soulspeak: blob:; connect-src 'self' https://api.spotify.com https://accounts.spotify.com https://sdk.scdn.co https://*.spotify.com wss://*.spotify.com https://*.scdn.co; font-src 'self' data:;"
        ]
      }
    })
  })
}

function findIcon(): string | undefined {
  const candidates = [
    path.join(process.cwd(), 'build/icon.png'),
    path.join(app.getAppPath(), 'build/icon.png'),
    path.join(__dirname, '../../build/icon.png')
  ]
  return candidates.find((candidate) => fs.existsSync(candidate))
}
