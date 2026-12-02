export interface NativeStreamRequest {
  backend: 'asio' | 'wasapi-exclusive'
  deviceId?: string
  sampleRate?: number
  channels?: number
  bitDepth?: number
}

export interface NativeStreamHost {
  id: string
  open(request: NativeStreamRequest): Promise<{ sampleRate?: number; bitDepth?: number }>
  close(): Promise<void>
}

/**
 * Extension point for a future Windows-only stream host.
 *
 * Keep that host out of package.json. Load it from this function, and only after
 * process.platform === 'win32'. macOS installs must not compile it.
 *
 * ASIO needs the Steinberg SDK, obtained by the developer and left out of this repo.
 * A proprietary gift build needs Steinberg's royalty-free proprietary license before
 * an ASIO-enabled installer is shared. The GPLv3 SDK would require this whole
 * application to be released under GPLv3. Neither SDK is vendored here.
 *
 * Opening a stream is not enough to claim bit-perfect playback. The host would also
 * have to report the format the device actually accepted and match it to the source.
 */
export function loadNativeStreamHost(): NativeStreamHost | null {
  return null
}
