export interface PlaybackDecision {
  mode: 'direct' | 'transcoded'
  note: string
}

const DIRECT_CODECS = new Set(['mp3', 'aac', 'flac', 'vorbis', 'opus', 'pcm_s16le', 'pcm_f32le'])

export function decidePlayback(input: {
  codec?: string
  formatName?: string
  forceTranscode?: boolean
}): PlaybackDecision {
  if (input.forceTranscode) {
    return {
      mode: 'transcoded',
      note: 'Decoded with FFmpeg to 16-bit PCM so the player can open it. The source details above still describe the original file. This is not a bit-perfect path.'
    }
  }

  const codec = (input.codec || '').toLowerCase()
  const format = (input.formatName || '').toLowerCase()
  const aiff = format.includes('aiff') || codec.endsWith('be')

  if (!codec) {
    return {
      mode: 'direct',
      note: 'The codec was not identified. Soul Speak tries the original file first, then decodes it with FFmpeg if the player cannot open it.'
    }
  }

  if (aiff) {
    return {
      mode: 'transcoded',
      note: 'AIFF is decoded with FFmpeg to 16-bit PCM for playback. The bit depth above is the original file, not the playback stream.'
    }
  }

  if (codec === 'alac') {
    return {
      mode: 'transcoded',
      note: 'ALAC is decoded with FFmpeg to 16-bit PCM for playback. The bit depth above is the original file, not the playback stream.'
    }
  }

  if (codec.startsWith('pcm_') && !DIRECT_CODECS.has(codec)) {
    return {
      mode: 'transcoded',
      note: 'This PCM format is decoded with FFmpeg to 16-bit WAV. The bit depth above is the original file, not the playback stream.'
    }
  }

  if (DIRECT_CODECS.has(codec)) {
    return {
      mode: 'direct',
      note: 'The original file is sent to the player. The system mixer can still resample it to the output device rate.'
    }
  }

  return {
    mode: 'transcoded',
    note: 'Decoded with FFmpeg to 16-bit PCM for playback. Source details still describe the original file.'
  }
}
