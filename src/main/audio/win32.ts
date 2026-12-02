import type { AudioDeviceInfo, AudioHostReport, AsioDriverInfo, PreferredBackend } from '../../shared/types'
import { ASIO_ATTRIBUTION, BACKEND_LABELS } from './labels'
import { chooseBackend } from './chooseBackend'
import { parseAsioRegistry } from './asioRegistry'
import { loadNativeStreamHost } from './nativeHost'
import { describeUr22 } from './devices/ur22'
import { runCommand } from '../process'

/**
 * Windows audio host.
 * Loaded only when process.platform === 'win32'.
 * It does not import a native ASIO or WASAPI addon.
 */
export async function probeWindows(preferred: PreferredBackend): Promise<AudioHostReport> {
  if (process.platform !== 'win32') {
    throw new Error('The Windows audio host was loaded off Windows.')
  }

  const nativeHost = loadNativeStreamHost()
  const asioDrivers = await readAsioDrivers()
  const devices = await readEndpoints()
  const asioStreamHost = Boolean(nativeHost)
  const wasapiExclusiveHost = Boolean(nativeHost)
  const choice = chooseBackend({
    platform: 'win32',
    preferred,
    asioDriverCount: asioDrivers.length,
    asioStreamHost,
    wasapiExclusiveHost,
    wasapiShared: true,
    coreAudioShared: false
  })

  const asioDetail = asioDrivers.length
    ? asioStreamHost
      ? `${asioDrivers.length} ASIO driver${asioDrivers.length === 1 ? '' : 's'} detected, and a stream host is linked.`
      : `${asioDrivers.length} ASIO driver${asioDrivers.length === 1 ? '' : 's'} detected. The stream host is not linked, so these drivers are not opened.`
    : 'No ASIO drivers are installed. WASAPI remains the playback path.'

  return {
    platform: 'win32',
    activeBackend: choice.active,
    preferred,
    bitPerfect: false,
    exclusive: choice.exclusive,
    summary: choice.active === 'wasapi-shared'
      ? 'WASAPI Shared, through the player’s audio engine.'
      : `${BACKEND_LABELS[choice.active]} is the selected backend.`,
    reason: choice.reason,
    asioDrivers,
    devices,
    knownInterface: describeUr22({
      platform: 'win32',
      driverNames: asioDrivers.flatMap((driver) => [driver.name, driver.description || '']),
      deviceNames: devices.map((device) => device.name)
    }),
    backends: [
      {
        id: 'coreaudio',
        label: BACKEND_LABELS.coreaudio,
        available: false,
        active: false,
        canOpenStream: false,
        detail: 'Core Audio is the macOS backend.'
      },
      {
        id: 'wasapi-shared',
        label: BACKEND_LABELS['wasapi-shared'],
        available: true,
        active: choice.active === 'wasapi-shared',
        canOpenStream: true,
        detail: 'Shared mode is open through Chromium’s Windows audio output. The system mixer can resample.'
      },
      {
        id: 'wasapi-exclusive',
        label: BACKEND_LABELS['wasapi-exclusive'],
        available: true,
        active: choice.active === 'wasapi-exclusive',
        canOpenStream: wasapiExclusiveHost,
        detail: wasapiExclusiveHost
          ? 'An exclusive stream host is linked. Bit-perfect playback is still unverified.'
          : 'Exclusive mode is recognized, but no exclusive stream host is linked. Playback falls back to WASAPI Shared.'
      },
      {
        id: 'asio',
        label: BACKEND_LABELS.asio,
        available: asioDrivers.length > 0,
        active: choice.active === 'asio',
        canOpenStream: asioStreamHost && asioDrivers.length > 0,
        detail: asioDetail
      }
    ],
    notes: [
      'Endpoint names come from Windows. Their sample rates are not queried, so none are shown.',
      'ASIO detection reads the driver registry. It does not load Steinberg’s SDK and it does not open a driver.',
      'WASAPI Exclusive is not engaged unless a native stream host is linked and reports an open stream.',
      ASIO_ATTRIBUTION
    ]
  }
}

async function readAsioDrivers(): Promise<AsioDriverInfo[]> {
  const keys = ['HKLM\\SOFTWARE\\ASIO', 'HKLM\\SOFTWARE\\WOW6432Node\\ASIO']
  const chunks: string[] = []
  for (const key of keys) {
    try {
      const result = await runCommand('reg', ['query', key, '/s'], 8000)
      if (result.code === 0) chunks.push(result.stdout)
    } catch {
      // A missing key is a normal machine with no ASIO drivers.
    }
  }
  return parseAsioRegistry(chunks.join('\n'))
}

async function readEndpoints(): Promise<AudioDeviceInfo[]> {
  const script = [
    "Get-PnpDevice -Class AudioEndpoint -ErrorAction SilentlyContinue",
    "| Where-Object { $_.Status -eq 'OK' }",
    '| Select-Object FriendlyName, InstanceId',
    '| ConvertTo-Json -Compress'
  ].join(' ')
  try {
    const result = await runCommand(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      12000
    )
    if (result.code !== 0 || !result.stdout.trim()) return []
    const parsed = JSON.parse(result.stdout) as
      | { FriendlyName?: string; InstanceId?: string }
      | Array<{ FriendlyName?: string; InstanceId?: string }>
    const rows = Array.isArray(parsed) ? parsed : [parsed]
    return rows
      .filter((row) => row.FriendlyName)
      .map((row) => ({
        id: row.InstanceId || row.FriendlyName || 'endpoint',
        name: row.FriendlyName || 'Audio endpoint',
        backend: 'wasapi-shared' as const,
        isDefault: false,
        direction: 'unknown' as const,
        kind: 'Windows endpoint'
      }))
  } catch {
    return []
  }
}
