import { formatBitrate, formatDepth, formatRate, formatTime } from '../lib/format'
import { useAudioHost } from '../state/AudioHostContext'
import { usePlayer } from '../state/PlayerContext'
import { useSpotify } from '../state/SpotifyContext'
import { Cover } from './Cover'
import { IconNext, IconPause, IconPlay, IconPrev, IconSignal } from './Icons'

export function PlayerBar() {
  const player = usePlayer()
  const spotify = useSpotify()
  const host = useAudioHost()
  const showSpotify = player.transport === 'spotify' && spotify.now
  const duration = showSpotify ? (spotify.now?.durationMs || 0) / 1000 : player.duration
  const time = showSpotify ? spotify.progressMs / 1000 : player.currentTime
  const title = showSpotify ? spotify.now?.title : player.current?.title
  const artist = showSpotify ? spotify.now?.artist : player.current?.artist
  const playing = showSpotify ? Boolean(spotify.now?.isPlaying) : player.playing

  return (
    <footer className="footer">
      {player.signalOpen && player.current && !showSpotify && (
        <section className="signal">
          <div>
            <p className="eyebrow">Signal</p>
            <h2>Source and output</h2>
            <p className="quiet">{player.playback?.note || 'Play a track to read its playback path.'}</p>
          </div>
          <div className="stat-grid">
            <Stat label="Codec" value={player.current.tech.codec || '—'} />
            <Stat label="Source rate" value={formatRate(player.current.tech.sampleRate)} />
            <Stat label="Bit depth" value={formatDepth(player.current.tech.bitDepth, player.current.tech.lossless)} />
            <Stat label="Channels" value={player.current.tech.channels ? String(player.current.tech.channels) : '—'} />
            <Stat label="Bitrate" value={formatBitrate(player.current.tech.bitrate)} />
            <Stat label="Probe" value={player.current.tech.probe} />
            <Stat label="Playback" value={player.playback?.mode || '—'} />
            <Stat label="Shared mixer" value={formatRate(player.outputRate)} />
            <Stat label="Backend" value={host.report?.activeBackend || '—'} />
          </div>
        </section>
      )}
      <div className="player">
        <div className="player-meta">
          {showSpotify && spotify.now?.artUrl
            ? <img className="cover cover-64" src={spotify.now.artUrl} alt="" />
            : <Cover track={player.current} className="cover-64" />}
          <div>
            <strong>{title || 'Nothing playing'}</strong>
            <span>{artist || (player.preparing ? 'Preparing' : 'Drop music into the library')}</span>
            <span className="source-line">{showSpotify ? 'Spotify' : 'This computer'}</span>
            {player.error && <em>{player.error}</em>}
          </div>
        </div>
        <div className="player-center">
          <div className="transport">
            <button className={player.shuffle ? 'icon-btn on' : 'icon-btn'} onClick={player.toggleShuffle} type="button" aria-label="Shuffle">⇄</button>
            <button className="icon-btn" onClick={player.prev} type="button" aria-label="Previous"><IconPrev /></button>
            <button className="play-btn" onClick={player.toggle} type="button" aria-label={playing ? 'Pause' : 'Play'}>
              {playing ? <IconPause size={20} /> : <IconPlay size={20} />}
            </button>
            <button className="icon-btn" onClick={player.next} type="button" aria-label="Next"><IconNext /></button>
            <button className={player.repeat !== 'off' ? 'icon-btn on' : 'icon-btn'} onClick={player.cycleRepeat} type="button" aria-label="Repeat">
              {player.repeat === 'one' ? '1' : '↻'}
            </button>
          </div>
          <div className="seek-row">
            <span>{formatTime(time)}</span>
            <input
              className="seek"
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(time, duration || 0)}
              onChange={(event) => player.seek(Number(event.target.value))}
              aria-label="Seek"
            />
            <span>{formatTime(duration)}</span>
          </div>
        </div>
        <div className="player-side">
          <button className={player.signalOpen ? 'text-btn on' : 'text-btn'} onClick={() => player.setSignalOpen(!player.signalOpen)} type="button">
            <IconSignal size={16} /> Signal
          </button>
          {player.transport === 'spotify' && (
            <button className="text-btn" onClick={player.returnToLibrary} type="button">This computer</button>
          )}
          <button className={player.queueOpen ? 'text-btn on' : 'text-btn'} onClick={() => player.setQueueOpen(!player.queueOpen)} type="button">
            Queue
          </button>
          <label className="volume">
            <span>Vol</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={player.volume}
              onChange={(event) => player.setVolume(Number(event.target.value))}
              aria-label="Volume"
            />
          </label>
        </div>
      </div>
      {player.queueOpen && (
        <div className="queue">
          {player.queue.length === 0 && <p className="quiet">The queue is empty.</p>}
          {player.queue.map((track, index) => (
            <button key={`${track.id}-${index}`} className={index === player.index ? 'queue-item on' : 'queue-item'} onClick={() => player.playQueueIndex(index)} type="button">
              <span>{track.title}</span>
              <em>{track.artist}</em>
            </button>
          ))}
        </div>
      )}
    </footer>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}
