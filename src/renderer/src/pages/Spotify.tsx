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

  const configured = Boolean(spotify.status.clientId)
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
          <h2>{configured ? 'Connect Spotify' : 'Spotify is optional'}</h2>
          {configured ? (
            <>
              <p>Connect opens Spotify’s own page in your browser. Sign in there, approve access, and Soul Speak continues when you come back. Your password stays with Spotify.</p>
              <button className="button" type="button" disabled={spotify.busy} onClick={() => void spotify.login()}>
                {spotify.busy ? 'Waiting for Spotify' : 'Connect Spotify'}
              </button>
            </>
          ) : (
            <p>This copy does not have Spotify set up yet. Import and play files from this computer either way.</p>
          )}
          <details className="setup-note">
            <summary>{configured ? 'Change the Spotify app for this copy' : 'One-time setup for the person preparing this copy'}</summary>
            <p className="quiet">The listener does not create a developer account and does not type a Spotify password here. A Client ID still has to come from the Spotify developer dashboard. That step cannot be automated.</p>
            <ol className="setup-list">
              <li>Create one app in the Spotify dashboard. The owner account needs Spotify Premium, or a new Development Mode app will not answer.</li>
              <li>Add this redirect URI exactly: <code>{REDIRECT}</code></li>
              <li>Add the listener’s Spotify account to that app’s user allowlist. Development Mode allows a small number of users.</li>
              <li>Save the Client ID below, or place it in <code>build/spotify/spotify-client.json</code> before packaging. Changing it does not require a new build. No client secret is stored.</li>
            </ol>
            <form className="toolbar" onSubmit={(event) => {
              event.preventDefault()
              void spotify.setClientId(clientId)
            }}>
              <input value={clientId} onChange={(event) => setClientId(event.target.value)} placeholder="Spotify Client ID" spellCheck={false} />
              <button className="button button-ghost" type="submit" disabled={spotify.busy}>Save Client ID</button>
            </form>
          </details>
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
