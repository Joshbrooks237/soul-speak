import type { BackendId, PreferredBackend } from '../../shared/types'

export interface BackendSignals {
  platform: NodeJS.Platform
  preferred: PreferredBackend
  asioDriverCount: number
  asioStreamHost: boolean
  wasapiExclusiveHost: boolean
  wasapiShared: boolean
  coreAudioShared: boolean
}

export interface BackendChoice {
  active: BackendId
  reason: string
  bitPerfect: false
  exclusive: boolean
}

/**
 * Picks the backend that will actually carry audio.
 * Auto on Windows uses ASIO only when a stream host is really linked.
 * Exclusive mode is never selected unless the listener asked for it.
 * bitPerfect stays false until a verifier compares the open stream with the source file.
 */
export function chooseBackend(signals: BackendSignals): BackendChoice {
  const shared = { bitPerfect: false as const, exclusive: false }

  if (signals.platform === 'darwin') {
    const askedForMac = signals.preferred === 'auto' || signals.preferred === 'coreaudio'
    return {
      ...shared,
      active: 'coreaudio',
      reason: askedForMac
        ? 'Core Audio shared output is the playback path on this Mac.'
        : 'That backend belongs to the Windows build. On this Mac, playback stays on Core Audio shared output.'
    }
  }

  if (signals.platform !== 'win32') {
    return {
      ...shared,
      active: 'wasapi-shared',
      reason: 'This system uses the shared output already opened by the player.'
    }
  }

  if (signals.preferred === 'coreaudio') {
    return {
      ...shared,
      active: 'wasapi-shared',
      reason: 'Core Audio is the macOS backend. On Windows, playback stays on WASAPI Shared.'
    }
  }

  if (signals.preferred === 'wasapi-exclusive') {
    if (signals.wasapiExclusiveHost) {
      return {
        bitPerfect: false,
        exclusive: true,
        active: 'wasapi-exclusive',
        reason: 'WASAPI Exclusive is open. Bit-perfect playback is not verified, because the device format has not been compared with the source file.'
      }
    }
    return {
      ...shared,
      active: 'wasapi-shared',
      reason: 'WASAPI Exclusive was requested, but this build has no exclusive stream host. Playback fell back to WASAPI Shared.'
    }
  }

  if (signals.preferred === 'wasapi-shared') {
    return {
      ...shared,
      active: 'wasapi-shared',
      reason: 'WASAPI Shared is selected. Windows mixes this app with other programs, and it may resample.'
    }
  }

  if (signals.asioDriverCount > 0 && signals.asioStreamHost) {
    return {
      ...shared,
      active: 'asio',
      reason: 'An ASIO driver is available and the ASIO stream host is open. Bit-perfect playback is not verified.'
    }
  }

  if (signals.preferred === 'asio' && signals.asioDriverCount === 0) {
    return {
      ...shared,
      active: 'wasapi-shared',
      reason: 'ASIO was selected, but no ASIO drivers are installed. Playback fell back to WASAPI Shared.'
    }
  }

  if (signals.asioDriverCount > 0 && !signals.asioStreamHost) {
    const lead = signals.preferred === 'asio'
      ? 'ASIO drivers are installed, but this build cannot open an ASIO stream.'
      : 'ASIO drivers are installed. This build cannot open an ASIO stream, so it leaves them unused.'
    return {
      ...shared,
      active: 'wasapi-shared',
      reason: `${lead} Playback fell back to WASAPI Shared.`
    }
  }

  return {
    ...shared,
    active: 'wasapi-shared',
    reason: 'No ASIO drivers are installed. Playback uses WASAPI Shared.'
  }
}
