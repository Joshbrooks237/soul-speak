import { useEffect, useState } from 'react'
import { Shell } from './components/Shell'
import { Splash } from './components/Splash'
import { AudioHostProvider } from './state/AudioHostContext'
import { LibraryProvider } from './state/LibraryContext'
import { PlayerProvider } from './state/PlayerContext'
import { SpotifyProvider } from './state/SpotifyContext'
import type { View } from './view'

export function App() {
  const [booting, setBooting] = useState(true)
  const [view, setView] = useState<View>('home')

  useEffect(() => {
    document.body.dataset.platform = window.soulspeak.platform
  }, [])

  return (
    <LibraryProvider>
      <AudioHostProvider>
        <SpotifyProvider>
          <PlayerProvider>
            {booting ? <Splash onDone={() => setBooting(false)} /> : <Shell view={view} onNavigate={setView} />}
          </PlayerProvider>
        </SpotifyProvider>
      </AudioHostProvider>
    </LibraryProvider>
  )
}
