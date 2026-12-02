import { useEffect, useRef, useState } from 'react'
import { About } from '../pages/About'
import { AudioSettings } from '../pages/AudioSettings'
import { Home } from '../pages/Home'
import { Library } from '../pages/Library'
import { Playlists } from '../pages/Playlists'
import { Spotify } from '../pages/Spotify'
import { useLibrary } from '../state/LibraryContext'
import { usePlayer } from '../state/PlayerContext'
import { useSpotify } from '../state/SpotifyContext'
import { PlayerBar } from './PlayerBar'
import type { View } from '../view'
import { Sidebar } from './Sidebar'

export function Shell({ view, onNavigate }: { view: View; onNavigate: (view: View) => void }) {
  const library = useLibrary()
  const player = usePlayer()
  const spotify = useSpotify()
  const signalUp = player.signalOpen && Boolean(player.current) && !(player.transport === 'spotify' && spotify.now)
  const [toasts, setToasts] = useState<Array<{ id: string; text: string }>>([])
  const [dropActive, setDropActive] = useState(false)
  const depth = useRef(0)

  const toast = (text: string): void => {
    if (!text) return
    const id = crypto.randomUUID()
    setToasts((current) => [...current, { id, text }])
    window.setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), 4200)
  }

  useEffect(() => {
    return window.soulspeak.onMenu((action) => {
      if (action === 'about') onNavigate('about')
      if (action === 'import') void library.pickAndImport().then(toast)
    })
  }, [library, onNavigate])

  const onDrop = (event: React.DragEvent): void => {
    event.preventDefault()
    depth.current = 0
    setDropActive(false)
    const paths = Array.from(event.dataTransfer.files)
      .map((file) => window.soulspeak.getPathForFile(file))
      .filter(Boolean)
    if (!paths.length) return
    void library.importPaths(paths).then(toast)
  }

  return (
    <div
      className="app"
      onDragEnter={(event) => {
        event.preventDefault()
        depth.current += 1
        setDropActive(true)
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1)
        if (depth.current === 0) setDropActive(false)
      }}
      onDrop={onDrop}
    >
      <div className="drag-strip" />
      {library.progress && (
        <div className="progress-line" style={{ transform: `scaleX(${library.progress.completed / Math.max(1, library.progress.total)})` }} />
      )}
      <div className="workspace">
        <Sidebar view={view} onChange={onNavigate} />
        <main className={signalUp ? 'stage stage-signal' : 'stage'}>
          {view === 'home' && <Home onNavigate={onNavigate} toast={toast} />}
          {view === 'library' && <Library toast={toast} />}
          {view === 'spotify' && <Spotify />}
          {view === 'playlists' && <Playlists toast={toast} />}
          {view === 'audio' && <AudioSettings />}
          {view === 'about' && <About />}
        </main>
      </div>
      <PlayerBar />
      {dropActive && (
        <div className="drop-overlay">
          <div className="drop-card">
            <strong>Drop music here</strong>
            <span>FLAC, WAV, MP3, ALAC, AIFF, M4A</span>
          </div>
        </div>
      )}
      <div className="toast-wrap">
        {toasts.map((item) => <div key={item.id} className="toast">{item.text}</div>)}
      </div>
    </div>
  )
}
