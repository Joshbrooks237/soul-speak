import { useState } from 'react'
import { Cover } from '../components/Cover'
import { formatTime } from '../lib/format'
import { useLibrary } from '../state/LibraryContext'
import { usePlayer } from '../state/PlayerContext'

export function Playlists({ toast }: { toast: (text: string) => void }) {
  const library = useLibrary()
  const player = usePlayer()
  const [name, setName] = useState('')
  const [selected, setSelected] = useState<string | null>(library.playlists[0]?.id ?? null)
  const playlist = library.playlists.find((item) => item.id === selected) || library.playlists[0]
  const tracks = playlist ? playlist.trackIds.flatMap((id) => library.tracks.filter((track) => track.id === id)) : []

  return (
    <div className="page">
      <div className="section-head">
        <div>
          <p className="eyebrow">On this machine</p>
          <h1>Playlists</h1>
        </div>
      </div>
      <form className="toolbar" onSubmit={(event) => {
        event.preventDefault()
        void library.createPlaylist(name).then(() => {
          toast('Playlist created')
          setName('')
        }).catch((error: Error) => toast(error.message))
      }}>
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder="New playlist" />
        <button className="button" type="submit">Create</button>
      </form>
      <div className="split">
        <div className="release-list">
          {library.playlists.map((item) => (
            <button key={item.id} className={playlist?.id === item.id ? 'release-row on' : 'release-row'} type="button" onClick={() => setSelected(item.id)}>
              <strong>{item.name}</strong>
              <em>{item.trackIds.length}</em>
            </button>
          ))}
          {library.playlists.length === 0 && <p className="quiet">No playlists yet.</p>}
        </div>
        {playlist && (
          <div>
            <div className="section-head">
              <h2>{playlist.name}</h2>
              <div className="hero-actions">
                <button className="button" type="button" disabled={!tracks.length} onClick={() => player.playTracks(tracks, tracks[0]?.id)}>Play</button>
                <button className="button button-ghost" type="button" onClick={() => void library.deletePlaylist(playlist.id)}>Delete</button>
              </div>
            </div>
            <div className="track-table">
              {tracks.map((track) => (
                <div key={track.id} className="track-row">
                  <button className="track-main" type="button" onClick={() => player.playTracks(tracks, track.id)}>
                    <Cover track={track} className="cover-40" />
                    <span><strong>{track.title}</strong><em>{track.artist}</em></span>
                  </button>
                  <span>{formatTime(track.duration)}</span>
                  <button className="text-btn" type="button" onClick={() => void library.removeFromPlaylist(playlist.id, track.id)}>Remove</button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
