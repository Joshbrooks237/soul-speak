interface SpotifyPlayer {
  connect: () => Promise<boolean>
  addListener: (event: string, cb: (payload: { device_id?: string; message?: string }) => void) => void
}

interface SpotifyNamespace {
  Player: new (options: {
    name: string
    getOAuthToken: (cb: (token: string) => void) => void
    volume?: number
  }) => SpotifyPlayer
}

declare global {
  interface Window {
    Spotify?: SpotifyNamespace
    onSpotifyWebPlaybackSDKReady?: () => void
  }
}

export function loadSpotifyPlayer(getToken: () => Promise<string | null>): Promise<string> {
  return loadSdk().then(() => new Promise((resolve, reject) => {
    if (!window.Spotify) {
      reject(new Error('The Spotify player script loaded without a player.'))
      return
    }
    const player = new window.Spotify.Player({
      name: 'Soul Speak',
      volume: 0.8,
      getOAuthToken: (cb) => {
        void getToken().then((token) => cb(token || ''))
      }
    })
    const fail = (message?: string): void => {
      reject(new Error(message || 'The in-app Spotify player could not start. You can still control your other Spotify devices.'))
    }
    player.addListener('ready', ({ device_id }) => {
      if (device_id) resolve(device_id)
      else fail('Spotify did not return a device id.')
    })
    player.addListener('initialization_error', ({ message }) => fail(message))
    player.addListener('authentication_error', ({ message }) => fail(message))
    player.addListener('account_error', ({ message }) => fail(message || 'Spotify Premium is required for playback inside Soul Speak.'))
    void player.connect().then((ok) => {
      if (!ok) fail('Could not connect the in-app player.')
    })
  }))
}

function loadSdk(): Promise<void> {
  if (window.Spotify) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('The Spotify player script took too long to load.')), 12000)
    window.onSpotifyWebPlaybackSDKReady = () => {
      window.clearTimeout(timer)
      resolve()
    }
    if (document.querySelector('script[data-spotify-sdk]')) return
    const script = document.createElement('script')
    script.src = 'https://sdk.scdn.co/spotify-player.js'
    script.async = true
    script.dataset.spotifySdk = 'true'
    script.onerror = () => {
      window.clearTimeout(timer)
      reject(new Error('The Spotify player script could not be loaded.'))
    }
    document.body.appendChild(script)
  })
}
