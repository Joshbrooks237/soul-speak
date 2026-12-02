import { useMemo, useState } from 'react'
import type { Track } from '@shared/types'
import { Cover } from '../components/Cover'
import { albumKey, formatTime } from '../lib/format'
import { useLibrary } from '../state/LibraryContext'
import { usePlayer } from '../state/PlayerContext'

type Mode = 'albums' | 'artists' | 'tracks'

export function Library({ toast }: { toast: (text: string) => void }) {
  const library = useLibrary()
  const player = usePlayer()
  const [mode, setMode] = useState<Mode>('albums')
  const [query, setQuery] = useState('')
  const [albumId, setAlbumId] = useState<string | null>(null)
  const [menu, setMenu] = useState<string | null>(null)
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return library.tracks
    return library.tracks.filter((track) => `${track.title} ${track.artist} ${track.album}`.toLowerCase().includes(needle))
  }, [library.tracks, query])
  const albums = useMemo(() => group(filtered), [filtered])
  const openAlbum = albums.find((album) => album.key === albumId)

  return (
    <div className="page">
      <div className="section-head">
        <div>
          <p className="eyebrow">Local library</p>
          <h1>My Library</h1>
        </div>
        <button className="button" type="button" onClick={() => void library.pickAndImport().then(toast)} disabled={library.importing}>
          {library.importing ? 'Importing' : 'Import'}
        </button>
      </div>
      <div className="toolbar">
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tracks, albums, artists" />
        {(['albums', 'artists', 'tracks'] as Mode[]).map((item) => (
          <button key={item} className={mode === item ? 'chip on' : 'chip'} type="button" onClick={() => { setMode(item); setAlbumId(null) }}>{item}</button>
        ))}
      </div>
      {openAlbum && (
        <section className="album-detail">
          <Cover track={openAlbum.tracks.find((track) => track.artworkUrl) || openAlbum.tracks[0]} className="cover-lg" />
          <div>
            <button className="text-btn" type="button" onClick={() => setAlbumId(null)}>Back</button>
            <h2>{openAlbum.title}</h2>
            <p className="quiet">{openAlbum.artist}</p>
            <button className="button" type="button" onClick={() => player.playTracks(openAlbum.tracks, openAlbum.tracks[0]?.id)}>Play album</button>
          </div>
        </section>
      )}
      {!openAlbum && mode === 'albums' && (
        <div className="album-grid">
          {albums.map((album) => (
            <button key={album.key} className="album-card" type="button" onClick={() => setAlbumId(album.key)}>
              <Cover track={album.tracks.find((track) => track.artworkUrl) || album.tracks[0]} />
              <strong>{album.title}</strong>
              <span>{album.artist}</span>
            </button>
          ))}
        </div>
      )}
      {!openAlbum && mode === 'artists' && (
        <div className="release-list">
          {artistGroups(filtered).map((artist) => (
            <button key={artist.name} className="release-row" type="button" onClick={() => player.playTracks(artist.tracks, artist.tracks[0]?.id)}>
              <strong>{artist.name}</strong>
              <em>{artist.tracks.length} tracks</em>
            </button>
          ))}
        </div>
      )}
      {(openAlbum || mode === 'tracks') && (
        <div className="track-table">
          {(openAlbum ? openAlbum.tracks : filtered).map((track) => (
            <div key={track.id} className="track-row">
              <button className="track-main" type="button" onClick={() => player.playTracks(openAlbum ? openAlbum.tracks : filtered, track.id)}>
                <Cover track={track} className="cover-40" />
                <span>
                  <strong>{track.title}</strong>
                  <em>{track.artist}</em>
                </span>
              </button>
              <span className="track-album">{track.album}</span>
              <span>{formatTime(track.duration)}</span>
              <button className="icon-btn" type="button" onClick={() => setMenu(menu === track.id ? null : track.id)} aria-label="Track actions">···</button>
              {menu === track.id && (
                <div className="menu-pop">
                  <button type="button" onClick={() => { player.enqueue([track]); setMenu(null) }}>Add to queue</button>
                  {library.playlists.map((playlist) => (
                    <button key={playlist.id} type="button" onClick={() => { void library.addToPlaylist(playlist.id, [track.id]).then(() => toast(`Added to ${playlist.name}`)); setMenu(null) }}>
                      Add to {playlist.name}
                    </button>
                  ))}
                  {library.playlists.length === 0 && <p>Create a playlist first.</p>}
                  <button type="button" onClick={() => { void library.removeTrack(track.id); setMenu(null) }}>Remove from library</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {filtered.length === 0 && <p className="quiet">The library is empty. Import files or a folder.</p>}
    </div>
  )
}

function group(tracks: Track[]): Array<{ key: string; title: string; artist: string; tracks: Track[] }> {
  const map = new Map<string, Track[]>()
  for (const track of tracks) {
    const key = albumKey(track.albumArtist || track.artist, track.album)
    map.set(key, [...(map.get(key) || []), track])
  }
  return [...map.entries()].map(([key, items]) => ({
    key,
    title: items[0]?.album || 'Unknown album',
    artist: items[0]?.albumArtist || items[0]?.artist || 'Unknown artist',
    tracks: [...items].sort((a, b) => (a.discNo ?? 1) - (b.discNo ?? 1) || (a.trackNo ?? 0) - (b.trackNo ?? 0))
  }))
}

function artistGroups(tracks: Track[]): Array<{ name: string; tracks: Track[] }> {
  const map = new Map<string, Track[]>()
  for (const track of tracks) map.set(track.artist, [...(map.get(track.artist) || []), track])
  return [...map.entries()].map(([name, items]) => ({ name, tracks: items })).sort((a, b) => a.name.localeCompare(b.name))
}
