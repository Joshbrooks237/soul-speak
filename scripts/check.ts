import assert from 'node:assert/strict'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { chooseBackend } from '../src/main/audio/chooseBackend'
import { parseAsioRegistry } from '../src/main/audio/asioRegistry'
import { decidePlayback } from '../src/main/audio/playbackRoute'
import { loadNativeStreamHost } from '../src/main/audio/nativeHost'
import { describeUr22 } from '../src/main/audio/devices/ur22'
import { probeAudioHost } from '../src/main/audio'
import { ffmpegBinary, ffprobeBinary } from '../src/main/binaries'
import { inspectFile } from '../src/main/inspect'
import { runCommand } from '../src/main/process'
import { AUDIO_EXTENSIONS } from '../src/main/extensions'
import { resolveSpotifyClientId } from '../src/main/spotifyConfig'

const registry = `
HKEY_LOCAL_MACHINE\\SOFTWARE\\ASIO
HKEY_LOCAL_MACHINE\\SOFTWARE\\ASIO\\Focusrite USB ASIO
    CLSID    REG_SZ    {11111111-2222-3333-4444-555555555555}
    Description    REG_SZ    Focusrite Thunderbolt ASIO
HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\ASIO\\Focusrite USB ASIO
    CLSID    REG_SZ    {11111111-2222-3333-4444-555555555555}
    Description    REG_SZ    Focusrite Thunderbolt ASIO
HKEY_LOCAL_MACHINE\\SOFTWARE\\ASIO\\ASIO4ALL v2
    CLSID    REG_SZ    {232685C6-6548-49D8-846D-4141A3EF7560}
ERROR: The system was unable to find the specified registry key or value.
`
const drivers = parseAsioRegistry(registry)
assert.equal(drivers.length, 2)
assert.equal(drivers[0]?.description, 'Focusrite Thunderbolt ASIO')
assert.equal(parseAsioRegistry('ERROR: The system was unable to find the specified registry key or value.').length, 0)

assert.equal(loadNativeStreamHost(), null)

const base = {
  asioDriverCount: 0,
  asioStreamHost: false,
  wasapiExclusiveHost: false,
  wasapiShared: true,
  coreAudioShared: true
}

assert.equal(chooseBackend({ ...base, platform: 'darwin', preferred: 'auto' }).active, 'coreaudio')
assert.equal(chooseBackend({ ...base, platform: 'darwin', preferred: 'asio' }).active, 'coreaudio')
assert.equal(chooseBackend({ ...base, platform: 'win32', preferred: 'auto', coreAudioShared: false }).active, 'wasapi-shared')
assert.equal(chooseBackend({
  ...base,
  platform: 'win32',
  preferred: 'asio',
  asioDriverCount: 0,
  coreAudioShared: false
}).active, 'wasapi-shared')
assert.match(chooseBackend({
  ...base,
  platform: 'win32',
  preferred: 'auto',
  asioDriverCount: 1,
  asioStreamHost: false,
  coreAudioShared: false
}).reason, /WASAPI Shared/)
assert.equal(chooseBackend({
  ...base,
  platform: 'win32',
  preferred: 'auto',
  asioDriverCount: 1,
  asioStreamHost: true,
  coreAudioShared: false
}).active, 'asio')
assert.equal(chooseBackend({
  ...base,
  platform: 'win32',
  preferred: 'auto',
  asioDriverCount: 1,
  asioStreamHost: true,
  coreAudioShared: false
}).bitPerfect, false)
assert.equal(chooseBackend({
  ...base,
  platform: 'win32',
  preferred: 'wasapi-exclusive',
  wasapiExclusiveHost: false,
  coreAudioShared: false
}).active, 'wasapi-shared')
assert.equal(chooseBackend({
  ...base,
  platform: 'win32',
  preferred: 'wasapi-exclusive',
  wasapiExclusiveHost: true,
  coreAudioShared: false
}).exclusive, true)
assert.equal(chooseBackend({
  ...base,
  platform: 'win32',
  preferred: 'wasapi-exclusive',
  wasapiExclusiveHost: true,
  coreAudioShared: false
}).bitPerfect, false)

assert.equal(decidePlayback({ codec: 'flac', formatName: 'flac' }).mode, 'direct')
assert.equal(decidePlayback({ codec: 'mp3', formatName: 'mp3' }).mode, 'direct')
assert.equal(decidePlayback({ codec: 'aac', formatName: 'mov,mp4,m4a,3gp,3g2,mj2' }).mode, 'direct')
assert.equal(decidePlayback({ codec: 'alac', formatName: 'mov,mp4,m4a' }).mode, 'transcoded')
assert.equal(decidePlayback({ codec: 'pcm_s16be', formatName: 'aiff' }).mode, 'transcoded')
assert.equal(decidePlayback({ codec: 'pcm_s24le', formatName: 'wav' }).mode, 'transcoded')
assert.match(decidePlayback({ codec: 'flac' }).note, /resample|mixer/i)

const absent = describeUr22({ platform: 'darwin', driverNames: [], deviceNames: ['MacBook Pro Speakers'] })
assert.equal(absent.detected, false)
assert.equal(absent.sampleRates.length, 6)
const registered = describeUr22({
  platform: 'win32',
  driverNames: ['Yamaha Steinberg USB ASIO'],
  deviceNames: []
})
assert.equal(registered.detected, true)
assert.match(registered.detection, /not opened/)
assert.match(registered.fallback, /WASAPI Shared/)
const named = describeUr22({ platform: 'win32', driverNames: [], deviceNames: ['Steinberg UR22'] })
assert.equal(named.detected, true)
assert.doesNotMatch(named.bitDepthNote, /this machine is 24-bit|bit-perfect/i)

async function main(): Promise<void> {
  const ffmpeg = ffmpegBinary()
  const ffprobe = ffprobeBinary()
  assert.ok(ffmpeg, 'ffmpeg binary missing')
  assert.ok(ffprobe, 'ffprobe binary missing')

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soulspeak-'))
  const wav = path.join(dir, 'tone.wav')
  const aiff = path.join(dir, 'tone.aiff')
  const flac = path.join(dir, 'tone.flac')
  const generated = await runCommand(ffmpeg, ['-y', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=0.4', '-c:a', 'pcm_s24le', wav], 20000)
  assert.equal(generated.code, 0, generated.stderr)
  const wavInfo = await inspectFile(wav)
  assert.equal(wavInfo.tech.sampleRate, 48000)
  assert.equal(wavInfo.tech.bitDepth, 24)
  assert.equal(wavInfo.tech.probe, 'ffprobe')
  assert.equal(decidePlayback({ codec: wavInfo.tech.codec, formatName: wavInfo.formatName }).mode, 'transcoded')

  const aiffResult = await runCommand(ffmpeg, ['-y', '-i', wav, '-c:a', 'pcm_s16be', aiff], 20000)
  assert.equal(aiffResult.code, 0, aiffResult.stderr)
  const aiffInfo = await inspectFile(aiff)
  assert.equal(decidePlayback({ codec: aiffInfo.tech.codec, formatName: aiffInfo.formatName }).mode, 'transcoded')

  const flacResult = await runCommand(ffmpeg, ['-y', '-i', wav, '-c:a', 'flac', flac], 20000)
  assert.equal(flacResult.code, 0, flacResult.stderr)
  const flacInfo = await inspectFile(flac)
  assert.equal(flacInfo.tech.codec, 'flac')
  assert.equal(decidePlayback({ codec: flacInfo.tech.codec, formatName: flacInfo.formatName }).mode, 'direct')

  const mp3 = path.join(dir, 'tone.mp3')
  const mp3Result = await runCommand(ffmpeg, ['-y', '-i', wav, '-c:a', 'libmp3lame', '-q:a', '5', mp3], 20000)
  assert.equal(mp3Result.code, 0, mp3Result.stderr)
  const mp3Info = await inspectFile(mp3)
  assert.equal(decidePlayback({ codec: mp3Info.tech.codec, formatName: mp3Info.formatName }).mode, 'direct')

  const m4a = path.join(dir, 'tone.m4a')
  const m4aResult = await runCommand(ffmpeg, ['-y', '-i', wav, '-c:a', 'aac', m4a], 20000)
  assert.equal(m4aResult.code, 0, m4aResult.stderr)
  const m4aInfo = await inspectFile(m4a)
  assert.equal(decidePlayback({ codec: m4aInfo.tech.codec, formatName: m4aInfo.formatName }).mode, 'direct')

  const alac = path.join(dir, 'tone.alac.m4a')
  const alacResult = await runCommand(ffmpeg, ['-y', '-i', wav, '-c:a', 'alac', alac], 20000)
  assert.equal(alacResult.code, 0, alacResult.stderr)
  const alacInfo = await inspectFile(alac)
  assert.equal(alacInfo.tech.codec, 'alac')
  assert.equal(decidePlayback({ codec: alacInfo.tech.codec, formatName: alacInfo.formatName }).mode, 'transcoded')
  const decoded = path.join(dir, 'alac-decoded.wav')
  const decodedResult = await runCommand(ffmpeg, ['-y', '-i', alac, '-c:a', 'pcm_s16le', decoded], 20000)
  assert.equal(decodedResult.code, 0, decodedResult.stderr)

  for (const extension of ['.flac', '.wav', '.mp3', '.alac', '.aiff', '.aif', '.m4a']) {
    assert.equal(AUDIO_EXTENSIONS.has(extension), true, extension)
  }
  const playbackSource = fs.readFileSync(path.join(process.cwd(), 'src/main/playback.ts'), 'utf8')
  const librarySource = fs.readFileSync(path.join(process.cwd(), 'src/main/library.ts'), 'utf8')
  assert.doesNotMatch(playbackSource, /spotify/i)
  assert.doesNotMatch(librarySource, /spotify/i)

  const saved = path.join(dir, 'spotify-settings.json')
  const bundled = path.join(dir, 'spotify-client.json')
  fs.writeFileSync(bundled, JSON.stringify({ clientId: 'bundled-id' }))
  assert.equal(await resolveSpotifyClientId({ savedFile: saved, bundledFiles: [bundled] }), 'bundled-id')
  assert.equal(await resolveSpotifyClientId({ savedFile: saved, bundledFiles: [bundled], envValue: 'env-id' }), 'env-id')
  fs.writeFileSync(saved, JSON.stringify({ clientId: 'saved-id' }))
  assert.equal(await resolveSpotifyClientId({ savedFile: saved, bundledFiles: [bundled], envValue: 'env-id' }), 'saved-id')
  fs.writeFileSync(saved, JSON.stringify({ clientId: '   ' }))
  assert.equal(await resolveSpotifyClientId({ savedFile: saved, bundledFiles: [bundled], envValue: '' }), 'bundled-id')

  const host = await probeAudioHost('auto')
  assert.equal(host.bitPerfect, false)
  assert.equal(host.exclusive, false)
  assert.equal(host.knownInterface.id, 'ur22-family')
  if (process.platform === 'darwin') {
    assert.equal(host.activeBackend, 'coreaudio')
    assert.equal(host.knownInterface.detected, false)
    assert.ok(host.devices.some((device) => device.direction === 'output' && device.nominalSampleRate))
  }
  if (process.platform === 'win32') {
    assert.equal(host.activeBackend, 'wasapi-shared')
    assert.ok(host.asioDrivers)
  }

  console.log(`Soul Speak checks passed on ${process.platform}. Active backend: ${host.activeBackend}.`)
}

void main().catch((error: unknown) => {
  console.error(error)
  process.exitCode = 1
})
