import type { AudioHostReport, PreferredBackend } from '../../shared/types'
import { ASIO_ATTRIBUTION, BACKEND_LABELS } from './labels'
import { chooseBackend } from './chooseBackend'
import { describeUr22 } from './devices/ur22'

export async function probeFallback(preferred: PreferredBackend): Promise<AudioHostReport> {
  const choice = chooseBackend({
    platform: process.platform,
    preferred,
    asioDriverCount: 0,
    asioStreamHost: false,
    wasapiExclusiveHost: false,
    wasapiShared: true,
    coreAudioShared: false
  })
  return {
    platform: process.platform,
    activeBackend: choice.active,
    preferred,
    bitPerfect: false,
    exclusive: false,
    summary: 'Shared system output.',
    reason: choice.reason,
    asioDrivers: [],
    devices: [],
    knownInterface: describeUr22({ platform: process.platform, driverNames: [], deviceNames: [] }),
    backends: (Object.keys(BACKEND_LABELS) as Array<keyof typeof BACKEND_LABELS>).map((id) => ({
      id,
      label: BACKEND_LABELS[id],
      available: false,
      active: choice.active === id,
      canOpenStream: false,
      detail: 'This operating system uses the shared output already opened by the player.'
    })),
    notes: ['Bit-perfect playback is not claimed.', ASIO_ATTRIBUTION]
  }
}
