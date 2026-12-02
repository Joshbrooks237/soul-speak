import type { Track } from '@shared/types'
import { Cover } from '../components/Cover'
import { Wordmark } from '../components/Wordmark'
import { RELEASES } from '../lib/catalog'
import { albumKey } from '../lib/format'
import { useLibrary } from '../state/LibraryContext'
import { usePlayer } from '../state/PlayerContext'
import type { View } from '../view'

export function Home({ onNavigate, toast }: { onNavigate: (view: View) => void; toast: (text: string) => void }) {
  const library = useLibrary()
  const player = usePlayer()
  const albums = groupAlbums(library.tracks).slice(0, 8)
  const recent = [...library.tracks].filter((track) => track.lastPlayedAt).sort((a, b) => (b.lastPlayedAt || '').localeCompare(a.lastPlayedAt || '')).slice(0, 6)

  return (
    <div className="page home-page">
      <section className="hero">
        <div>
          <p className="eyebrow">Push beyond the veil</p>
          <Wordmark size="xl" />
          <p className="lede">The ears are the gateways to the soul. I will now Speak.</p>
          <div className="hero-actions">
            <button className="button" type="button" onClick={() => void library.pickAndImport().then(toast)}>Import music</button>
            <button className="button button-ghost" type="button" onClick={() => onNavigate('library')}>Open library</button>
          </div>
        </div>
        <div className="hero-lamp" aria-hidden="true">
          <span className="lamp-halo" />
          <span className="lamp-halo lamp-halo-outer" />
          <span className="lamp-core" />
          <span className="mote" />
          <span className="mote" />
          <span className="mote" />
          <span className="mote" />
          <span className="mote" />
          <span className="mote" />
          <span className="mote" />
        </div>
      </section>
      <section>
        <div className="section-head">
          <h2>Recently played</h2>
        </div>
        {recent.length === 0 && <p className="quiet">Once a track plays, it will wait here.</p>}
        <div className="album-grid">
          {recent.map((track) => (
            <button key={track.id} className="album-card" type="button" onClick={() => player.playTracks([track], track.id)}>
              <Cover track={track} />
              <strong>{track.title}</strong>
              <span>{track.artist}</span>
            </button>
          ))}
        </div>
      </section>
      <section>
        <div className="section-head">
          <h2>In the library</h2>
        </div>
        {albums.length === 0 && <p className="quiet">Drop a folder anywhere in the window. FLAC, WAV, MP3, ALAC, AIFF, and M4A stay where they are.</p>}
        <div className="album-grid">
          {albums.map((album) => (
            <button key={album.key} className="album-card" type="button" onClick={() => player.playTracks(album.tracks, album.tracks[0]?.id)}>
              <Cover track={album.tracks.find((track) => track.artworkUrl) || album.tracks[0]} />
              <strong>{album.title}</strong>
              <span>{album.artist}</span>
            </button>
          ))}
        </div>
      </section>
      <section>
        <div className="section-head">
          <h2>Releases</h2>
        </div>
        <div className="release-list">
          {RELEASES.map((release) => {
            const match = albums.find((album) => album.title.toLowerCase() === release.title.toLowerCase())
              || groupAlbums(library.tracks).find((album) => album.title.toLowerCase() === release.title.toLowerCase())
            return (
              <button
                key={release.title}
                className="release-row"
                type="button"
                onClick={() => match ? player.playTracks(match.tracks, match.tracks[0]?.id) : onNavigate('library')}
              >
                <span>{release.year}</span>
                <strong>{release.title}</strong>
                <em>{match ? 'In your library' : release.kind}</em>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}

function groupAlbums(tracks: Track[]): Array<{ key: string; title: string; artist: string; tracks: Track[] }> {
  const map = new Map<string, Track[]>()
  for (const track of tracks) {
    const key = albumKey(track.albumArtist || track.artist, track.album)
    map.set(key, [...(map.get(key) || []), track])
  }
  return [...map.entries()].map(([key, items]) => ({
    key,
    title: items[0]?.album || 'Unknown album',
    artist: items[0]?.albumArtist || items[0]?.artist || 'Unknown artist',
    tracks: sortTracks(items)
  }))
}

function sortTracks(tracks: Track[]): Track[] {
  return [...tracks].sort((a, b) => (a.discNo ?? 1) - (b.discNo ?? 1) || (a.trackNo ?? 0) - (b.trackNo ?? 0) || a.title.localeCompare(b.title))
}
