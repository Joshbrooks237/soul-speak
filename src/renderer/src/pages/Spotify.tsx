import { useEffect, useState } from 'react'
import { usePlayer } from '../state/PlayerContext'
import { useSpotify } from '../state/SpotifyContext'

const REDIRECT = 'http://127.0.0.1:47831/callback'

interface SpotifyImage { url?: string }
interface SpotifyAlbum { id?: string; name?: string; images?: SpotifyImage[]; uri?: string }
interface SpotifyTrack { id?: string; name?: string; uri?: string; artists?: Array<{ name?: string }>; album?: SpotifyAlbum }
interface SpotifyPlaylist { id?: string; name?: string; uri?: string }

export function Spotify() {
  const spotify = useSpotify()
  const player = usePlayer()
  const [clientId, setClientId] = useState(spotify.status.clientId)
  const [query, setQuery] = useState('')
  const [albums, setAlbums] = useState<SpotifyAlbum[]>([])
  const [tracks, setTracks] = useState<SpotifyTrack[]>([])
  const [playlists, setPlaylists] = useState<SpotifyPlaylist[]>([])
  const [deviceId, setDeviceId] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => setClientId(spotify.status.clientId), [spotify.status.clientId])

  useEffect(() => {
    if (!spotify.status.connected) return
    let cancel = false
    const api = window.soulspeak.spotifyApi
    void api({ path: '/me/playlists', query: { limit: 10 } }).then((payload) => {
      if (!cancel) setPlaylists((payload as { items?: SpotifyPlaylist[] })?.items || [])
    }).catch(() => undefined)
    void api({ path: '/search', query: { q: 'artist:"Soul Speak"', type: 'artist', limit: 5 } }).then(async (payload) => {
      const artists = (payload as { artists?: { items?: Array<{ id?: string; name?: string }> } })?.artists?.items || []
      const exact = artists.find((artist) => artist.name?.toLowerCase() === 'soul speak') || artists[0]
      if (!exact?.id || cancel) return
      const name = (exact.name || 'Soul Speak').replace(/"/g, '')
      const [albumPayload, trackPayload] = await Promise.all([
        api({ path: `/artists/${exact.id}/albums`, query: { include_groups: 'album,single,ep', limit: 10 } }).catch(() => null),
        api({ path: '/search', query: { q: `artist:"${name}"`, type: 'track', limit: 10 } }).catch(() => null)
      ])
      if (cancel) return
      setAlbums((albumPayload as { items?: SpotifyAlbum[] } | null)?.items || [])
      setTracks((trackPayload as { tracks?: { items?: SpotifyTrack[] } } | null)?.tracks?.items || [])
    }).catch(() => undefined)
    return () => { cancel = true }
  }, [spotify.status.connected])

  const copyRedirect = (): void => {
    window.soulspeak.copyText(REDIRECT)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }
  const connect = (event: { preventDefault: () => void }): void => {
    event.preventDefault()
    const id = clientId.trim()
    if (!id) return
    void spotify.setClientId(id).then(() => spotify.login())
  }
  const play = (uri?: string): void => {
    if (!uri) return
    void spotify.playUris([uri], deviceId || undefined).then((started) => {
      if (!started) return
      player.pause()
      player.setTransport('spotify')
    })
  }

  return (
    <div className="page">
      <div className="section-head">
        <div>
          <p className="eyebrow">Official Spotify API</p>
          <h1>Spotify</h1>
        </div>
        {spotify.status.connected && (
          <button className="button button-ghost" type="button" onClick={() => void spotify.logout()}>Disconnect</button>
        )}
      </div>
      <p className="lede">Another source, when you want it. Music on this computer plays whether Spotify is connected or not.</p>
      {!spotify.status.connected && (
        <section className="interface-card">
          <h2>Hook up Spotify</h2>
          <p>Music on this computer already plays. Hooking up Spotify is one dashboard app, then a normal sign-in. Your password stays in the browser.</p>
          <ol className="setup-list">
            <li>
              <a className="text-link" href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">Open the Spotify dashboard</a>
              {' '}and create an app. The account that owns the app needs Premium, or a new Development Mode app will not answer. Add the account you will listen with to that app’s user allowlist.
            </li>
            <li>
              Add this redirect URI exactly.
              <span className="redirect-row">
                <code>{REDIRECT}</code>
                <button className="button button-ghost" type="button" onClick={copyRedirect}>{copied ? 'Copied' : 'Copy'}</button>
              </span>
            </li>
            <li>Paste the Client ID. There is no client secret.</li>
          </ol>
          <form className="toolbar" onSubmit={connect}>
            <input value={clientId} onChange={(event) => setClientId(event.target.value)} placeholder="Spotify Client ID" spellCheck={false} autoCapitalize="off" autoCorrect="off" />
            <button className="button" type="submit" disabled={spotify.busy || !clientId.trim()}>
              {spotify.busy ? 'Waiting for Spotify' : 'Connect Spotify'}
            </button>
          </form>
          <p className="quiet">Connect saves the Client ID on this computer, opens Spotify, and comes back here after you approve access.</p>
        </section>
      )}
      {spotify.status.connected && (
        <>
          <p>{spotify.status.displayName || 'Connected'}{spotify.status.product ? ` · ${spotify.status.product}` : ''}</p>
          {spotify.status.product && spotify.status.product !== 'premium' && (
            <p className="quiet">Browsing works on this account. Playback controls inside Spotify need Premium.</p>
          )}
          <form className="toolbar" onSubmit={(event) => {
            event.preventDefault()
            void spotify.api({ path: '/search', query: { q: query, type: 'track,album', limit: 8 } }).then((payload) => {
              const body = payload as { tracks?: { items?: SpotifyTrack[] }; albums?: { items?: SpotifyAlbum[] } }
              setTracks(body.tracks?.items || [])
              setAlbums(body.albums?.items || [])
            }).catch(() => undefined)
          }}>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search Spotify" />
            <button className="button" type="submit">Search</button>
          </form>
          <h2>Tracks</h2>
          <p className="quiet">From Spotify search. Development Mode no longer provides an artist’s top tracks.</p>
          <div className="release-list">
            {tracks.map((track) => (
              <button key={track.id || track.uri} className="release-row" type="button" onClick={() => play(track.uri)}>
                <strong>{track.name}</strong>
                <em>{track.artists?.map((artist) => artist.name).filter(Boolean).join(', ')}</em>
              </button>
            ))}
          </div>
          <h2>Albums and singles</h2>
          <div className="album-grid">
            {albums.map((album) => (
              <button key={album.id || album.uri} className="album-card" type="button" onClick={() => play(album.uri)}>
                {album.images?.[0]?.url ? <img className="cover" src={album.images[0].url} alt="" /> : <div className="cover cover-empty" />}
                <strong>{album.name}</strong>
              </button>
            ))}
          </div>
          <h2>Playlists</h2>
          <div className="release-list">
            {playlists.map((playlist) => (
              <button key={playlist.id || playlist.uri} className="release-row" type="button" onClick={() => play(playlist.uri)}>
                <strong>{playlist.name}</strong>
              </button>
            ))}
          </div>
          <h2>Devices</h2>
          <div className="release-list">
            {spotify.devices.map((device) => (
              <button key={device.id} className={device.isActive || deviceId === device.id ? 'release-row on' : 'release-row'} type="button" onClick={() => { setDeviceId(device.id); void spotify.transfer(device.id) }}>
                <strong>{device.name}</strong>
                <em>{device.type}{device.isActive ? ' · active' : ''}</em>
              </button>
            ))}
            {spotify.devices.length === 0 && <p className="quiet">No Spotify device is active yet.</p>}
          </div>
          <button className="button button-ghost" type="button" onClick={() => void spotify.startInApp()}>Try the in-app player</button>
          {spotify.inAppMessage && <p className="quiet">{spotify.inAppMessage}</p>}
        </>
      )}
      {spotify.error && <p className="error-line">{spotify.error}</p>}
    </div>
  )
}
