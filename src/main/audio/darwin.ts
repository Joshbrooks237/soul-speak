import type { AudioDeviceInfo, AudioHostReport, PreferredBackend } from '../../shared/types'
import { ASIO_ATTRIBUTION, BACKEND_LABELS } from './labels'
import { chooseBackend } from './chooseBackend'
import { describeUr22 } from './devices/ur22'
import { runCommand } from '../process'

interface ProfilerDevice {
  _name?: string
  coreaudio_device_output?: number
  coreaudio_device_input?: number
  coreaudio_device_srate?: number
  coreaudio_default_audio_output_device?: string
  coreaudio_device_transport?: string
}

const TRANSPORTS: Record<string, string> = {
  coreaudio_device_type_builtin: 'Built-in',
  coreaudio_device_type_virtual: 'Virtual',
  coreaudio_device_type_usb: 'USB',
  coreaudio_device_type_pci: 'PCI',
  coreaudio_device_type_firewire: 'FireWire',
  coreaudio_device_type_bluetooth: 'Bluetooth',
  coreaudio_device_type_aggregate: 'Aggregate',
  coreaudio_device_type_unknown: 'Unknown'
}

export async function probeDarwin(preferred: PreferredBackend): Promise<AudioHostReport> {
  if (process.platform !== 'darwin') {
    throw new Error('The Core Audio host was loaded off macOS.')
  }

  const devices = await readOutputDevices()
  const choice = chooseBackend({
    platform: 'darwin',
    preferred,
    asioDriverCount: 0,
    asioStreamHost: false,
    wasapiExclusiveHost: false,
    wasapiShared: false,
    coreAudioShared: true
  })

  return {
    platform: 'darwin',
    activeBackend: choice.active,
    preferred,
    bitPerfect: false,
    exclusive: false,
    summary: 'Core Audio shared output, through the player’s audio engine.',
    reason: choice.reason,
    asioDrivers: [],
    devices,
    knownInterface: describeUr22({
      platform: 'darwin',
      driverNames: [],
      deviceNames: devices.map((device) => device.name)
    }),
    backends: [
      {
        id: 'coreaudio',
        label: BACKEND_LABELS.coreaudio,
        available: true,
        active: true,
        canOpenStream: true,
        detail: 'Shared mode is open through Chromium’s Core Audio output. Hog mode and a private Audio Unit are not open.'
      },
      {
        id: 'wasapi-shared',
        label: BACKEND_LABELS['wasapi-shared'],
        available: false,
        active: false,
        canOpenStream: false,
        detail: 'WASAPI is part of the Windows build.'
      },
      {
        id: 'wasapi-exclusive',
        label: BACKEND_LABELS['wasapi-exclusive'],
        available: false,
        active: false,
        canOpenStream: false,
        detail: 'WASAPI Exclusive is part of the Windows build, and its stream host is not linked.'
      },
      {
        id: 'asio',
        label: BACKEND_LABELS.asio,
        available: false,
        active: false,
        canOpenStream: false,
        detail: 'ASIO drivers are detected only on Windows. No ASIO stream is opened from the Mac build.'
      }
    ],
    notes: [
      'Nominal device rates come from Core Audio’s system profile. They are the rates the devices advertise, not a measurement of this app’s stream.',
      'The player does not take exclusive control of the output, so macOS can resample.',
      ASIO_ATTRIBUTION
    ]
  }
}

async function readOutputDevices(): Promise<AudioDeviceInfo[]> {
  try {
    const result = await runCommand('system_profiler', ['SPAudioDataType', '-json'], 8000)
    if (result.code !== 0) return []
    const parsed = JSON.parse(result.stdout) as {
      SPAudioDataType?: Array<{ _items?: ProfilerDevice[] }>
    }
    const items = parsed.SPAudioDataType?.[0]?._items ?? []
    return items
      .filter((item) => (item.coreaudio_device_output ?? 0) > 0 && item._name)
      .map((item) => ({
        id: item._name || 'output',
        name: item._name || 'Output',
        backend: 'coreaudio' as const,
        isDefault: item.coreaudio_default_audio_output_device === 'spaudio_yes',
        direction: 'output' as const,
        channels: item.coreaudio_device_output,
        nominalSampleRate: positive(item.coreaudio_device_srate),
        nominalSampleRateSource: positive(item.coreaudio_device_srate)
          ? 'Core Audio system profile, nominal device rate'
          : undefined,
        kind: TRANSPORTS[item.coreaudio_device_transport || ''] || undefined
      }))
  } catch {
    return []
  }
}

function positive(value: unknown): number | undefined {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return undefined
  return number
}
