import type { PreferredBackend } from '@shared/types'
import { formatRate } from '../lib/format'
import { useAudioHost } from '../state/AudioHostContext'
import { usePlayer } from '../state/PlayerContext'

const CHOICES: PreferredBackend[] = ['auto', 'coreaudio', 'wasapi-shared', 'wasapi-exclusive', 'asio']

export function AudioSettings() {
  const host = useAudioHost()
  const player = usePlayer()
  const report = host.report

  return (
    <div className="page">
      <div className="section-head">
        <div>
          <p className="eyebrow">Honest signal</p>
          <h1>Audio</h1>
        </div>
      </div>
      <p className="lede">{report?.summary || 'Reading the audio host…'}</p>
      <p>{report?.reason}</p>
      {report?.knownInterface && (
        <section className="interface-card">
          <div className="section-head">
            <div>
              <p className="eyebrow">{report.knownInterface.detected ? 'Driver or device name found' : 'Likely interface'}</p>
              <h2>{report.knownInterface.title}</h2>
            </div>
          </div>
          <p>{report.knownInterface.summary}</p>
          <p>{report.knownInterface.detection}</p>
          <div className="rate-row">
            {report.knownInterface.sampleRates.map((rate) => (
              <span key={rate}>{formatRate(rate)}</span>
            ))}
          </div>
          <p className="quiet">Published sample rates for the original UR22. These are not a reading from this computer, and they are not a control.</p>
          <p>{report.knownInterface.bitDepthNote}</p>
          <p>{report.knownInterface.bufferNote}</p>
          <p>{report.knownInterface.fallback}</p>
          {report.knownInterface.notes.map((note) => <p key={note} className="quiet">{note}</p>)}
        </section>
      )}
      <div className="backend-grid">
        {report?.backends.map((backend) => (
          <article key={backend.id} className={backend.active ? 'backend-card on' : 'backend-card'}>
            <strong>{backend.label}</strong>
            <span>{backend.active ? 'Active' : backend.canOpenStream ? 'Ready' : backend.available ? 'Detected' : 'Unavailable'}</span>
            <p>{backend.detail}</p>
          </article>
        ))}
      </div>
      <div className="toolbar">
        {CHOICES.map((choice) => (
          <button key={choice} className={report?.preferred === choice ? 'chip on' : 'chip'} type="button" onClick={() => void host.setPreferred(choice)}>
            {choice}
          </button>
        ))}
      </div>
      <h2>Output devices</h2>
      <div className="release-list">
        <button className={player.deviceId === 'default' ? 'release-row on' : 'release-row'} type="button" onClick={() => player.setDeviceId('default')}>
          <strong>System default</strong>
          <em>Shared mixer {formatRate(player.outputRate)}</em>
        </button>
        {player.devices.map((device, index) => (
          <button key={device.deviceId || index} className={player.deviceId === device.deviceId ? 'release-row on' : 'release-row'} type="button" onClick={() => player.setDeviceId(device.deviceId)}>
            <strong>{device.label || `Output ${index + 1}`}</strong>
            <em>Player device</em>
          </button>
        ))}
        {report?.devices.map((device) => (
          <div key={device.id} className="release-row static">
            <strong>{device.name}</strong>
            <em>
              {device.kind || device.direction}
              {device.nominalSampleRate ? ` · ${formatRate(device.nominalSampleRate)} nominal` : ''}
              {device.isDefault ? ' · default' : ''}
            </em>
          </div>
        ))}
      </div>
      {!!report?.asioDrivers.length && (
        <>
          <h2>ASIO drivers</h2>
          <div className="release-list">
            {report.asioDrivers.map((driver) => (
              <div key={driver.clsid} className="release-row static">
                <strong>{driver.description || driver.name}</strong>
                <em>{driver.clsid}</em>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="notes">
        {report?.notes.map((note) => <p key={note}>{note}</p>)}
        <p>Bit-perfect playback is not claimed. Soul Speak does not compare the open device stream with the source file.</p>
      </div>
    </div>
  )
}
