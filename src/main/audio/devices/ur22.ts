import type { KnownInterfaceReport } from '../../../shared/types'

/**
 * Published capabilities for the Steinberg UR22 family.
 * The original UR22 is the likely interface. The revision is not confirmed,
 * so none of this is treated as a measurement of the connected hardware.
 *
 * Sources: UR22 Operation Manual (Yamaha Steinberg USB Driver / ASIO panel)
 * and the current UR22 driver download, which lists Yamaha Steinberg USB Driver
 * 3.1.7 for 64-bit Windows 10 and Windows 11.
 */
export const UR22_SAMPLE_RATES = [44100, 48000, 88200, 96000, 176400, 192000]

const UR22_NAME = /ur22/i
const YAMAHA_ASIO = /yamaha steinberg usb asio/i

export function describeUr22(input: {
  platform: string
  driverNames: string[]
  deviceNames: string[]
}): KnownInterfaceReport {
  const driverHit = input.driverNames.some((name) => YAMAHA_ASIO.test(name))
  const deviceHit = input.deviceNames.some((name) => UR22_NAME.test(name) || /yamaha steinberg/i.test(name))
  const detected = driverHit || deviceHit
  const onMac = input.platform === 'darwin'
  const detection = !detected
    ? 'No UR22 or Yamaha Steinberg driver was found on this computer.'
    : driverHit
      ? 'The Yamaha Steinberg USB ASIO driver is registered. Soul Speak has not opened it.'
      : 'A UR22-family name is visible to the operating system. That does not confirm the revision or the active format.'

  return {
    id: 'ur22-family',
    title: 'Yamaha Steinberg UR22',
    detected,
    detection,
    summary: 'Likely interface. The exact revision — original UR22, mkII, or UR22C — is not confirmed.',
    sampleRates: UR22_SAMPLE_RATES,
    bitDepthNote: 'The original UR22 and the UR22mkII publish 24-bit converters, with sample rates from 44.1 kHz to 192 kHz. The UR22C publishes 32-bit integer conversion. Soul Speak does not choose one of those for this machine.',
    bufferNote: onMac
      ? 'On macOS the UR22 is a Core Audio device. ASIO buffer size is a Windows driver setting and is not available here.'
      : 'ASIO buffer size is chosen in the Yamaha Steinberg USB Driver control panel, on the ASIO tab. The original manual gives 64–2048 samples at 44.1/48 kHz, 128–4096 at 88.2/96 kHz, and 256–8192 at 176.4/192 kHz. Soul Speak cannot read or change that value until an ASIO stream host is linked.',
    fallback: detected
      ? 'The ASIO driver can be present while this build still plays through WASAPI Shared. Exclusive mode and ASIO stay closed, so Windows can keep its own mixer.'
      : 'If the Yamaha Steinberg USB ASIO driver is missing, playback stays on WASAPI Shared. The original UR22 manual says that Windows driver is required before the interface can be used.',
    notes: [
      'The Windows ASIO name in the UR22 manual is Yamaha Steinberg USB ASIO.',
      'Sample rate for the original unit is selected in the Yamaha Steinberg USB Driver control panel, not by guessing inside the player.',
      'A registered driver is not the same as an open stream, and an open stream would still not prove bit-perfect playback.',
      onMac
        ? 'This Mac build never loads the Windows ASIO host. A connected UR22 would appear through Core Audio.'
        : 'Use the same USB port the driver was installed on. Yamaha’s manual says a different Windows USB port can require the driver to be installed again.'
    ]
  }
}
