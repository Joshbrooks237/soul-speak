import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { SpotifyRequest, SpotifyStatus } from '@shared/types'
import { loadSpotifyPlayer } from '../lib/spotifySdk'

export interface SpotifyNow {
  isPlaying: boolean
  progressMs: number
  durationMs: number
  title: string
  artist: string
  album: string
  artUrl: string | null
  deviceName?: string
}

export interface SpotifyDevice {
  id: string
  name: string
  type: string
  isActive: boolean
}

interface SpotifyApi {
  status: SpotifyStatus
  now: SpotifyNow | null
  progressMs: number
  devices: SpotifyDevice[]
  busy: boolean
  error: string | null
  inAppMessage: string | null
  setClientId: (clientId: string) => Promise<void>
  login: () => Promise<void>
  logout: () => Promise<void>
  api: (request: SpotifyRequest) => Promise<unknown>
  playUris: (uris: string[], deviceId?: string) => Promise<boolean>
  pausePlayback: () => Promise<void>
  pauseQuiet: () => Promise<void>
  resumePlayback: () => Promise<void>
  nextTrack: () => Promise<void>
  previousTrack: () => Promise<void>
  seekTo: (ms: number) => Promise<void>
  transfer: (deviceId: string) => Promise<void>
  refreshDevices: () => Promise<void>
  startInApp: () => Promise<void>
  clearError: () => void
}

const SpotifyContext = createContext<SpotifyApi | null>(null)

export function SpotifyProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SpotifyStatus>({ connected: false, clientId: '' })
  const [now, setNow] = useState<SpotifyNow | null>(null)
  const [progressMs, setProgressMs] = useState(0)
  const [devices, setDevices] = useState<SpotifyDevice[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [inAppMessage, setInAppMessage] = useState<string | null>(null)
  const retryMs = useRef(30_000)
  const playingRef = useRef(false)

  const api = useCallback((request: SpotifyRequest) => window.soulspeak.spotifyApi(request), [])

  const refreshNow = useCallback(async (): Promise<'ok' | 'wait' | 'stop'> => {
    if (!status.connected) return 'stop'
    try {
      const payload = await api({ path: '/me/player' })
      const parsed = parseNow(payload)
      setNow(parsed)
      if (parsed) setProgressMs(parsed.progressMs)
      return 'ok'
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : ''
      const retry = /Retry in (\d+)s/.exec(message)
      if (retry) {
        retryMs.current = Number(retry[1]) * 1000
        return 'wait'
      }
      if (/quota is used up/i.test(message)) {
        setError(message)
        return 'stop'
      }
      // Polling should stay quiet when Spotify has nothing playing.
      return 'ok'
    }
  }, [api, status.connected])

  const refreshDevices = useCallback(async () => {
    if (!status.connected) return
    try {
      const payload = await api({ path: '/me/player/devices' }) as { devices?: Array<Record<string, unknown>> }
      setDevices((payload.devices || []).flatMap((device) => {
        if (typeof device.id !== 'string' || typeof device.name !== 'string') return []
        return [{
          id: device.id,
          name: device.name,
          type: typeof device.type === 'string' ? device.type : 'Device',
          isActive: device.is_active === true
        }]
      }))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not read Spotify devices')
    }
  }, [api, status.connected])

  useEffect(() => {
    void window.soulspeak.spotifyStatus().then(setStatus)
  }, [])

  playingRef.current = Boolean(now?.isPlaying)

  useEffect(() => {
    if (!status.connected) return
    let cancel = false
    let timer = 0
    const schedule = (ms: number): void => {
      timer = window.setTimeout(() => void run(), ms)
    }
    const run = async (): Promise<void> => {
      if (cancel) return
      const outcome = await refreshNow()
      if (cancel || outcome === 'stop') return
      const retry = outcome === 'wait' ? retryMs.current : playingRef.current ? 8_000 : 30_000
      schedule(retry)
    }
    void refreshDevices()
    void run()
    return () => {
      cancel = true
      window.clearTimeout(timer)
    }
  }, [status.connected, refreshNow, refreshDevices])

  useEffect(() => {
    if (!now?.isPlaying) return
    const started = Date.now()
    const base = now.progressMs
    const id = window.setInterval(() => {
      setProgressMs(Math.min(now.durationMs, base + Date.now() - started))
    }, 500)
    return () => window.clearInterval(id)
  }, [now])

  const guard = useCallback(async (work: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await work()
      await refreshNow()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Spotify could not complete that')
    } finally {
      setBusy(false)
    }
  }, [refreshNow])

  const value = useMemo<SpotifyApi>(() => ({
    status,
    now,
    progressMs,
    devices,
    busy,
    error,
    inAppMessage,
    clearError: () => setError(null),
    setClientId: async (clientId) => setStatus(await window.soulspeak.spotifySetClientId(clientId)),
    login: async () => {
      setBusy(true)
      setError(null)
      try {
        setStatus(await window.soulspeak.spotifyLogin())
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Could not connect')
      } finally {
        setBusy(false)
      }
    },
    logout: async () => {
      setNow(null)
      setDevices([])
      setStatus(await window.soulspeak.spotifyLogout())
    },
    api,
    playUris: async (uris, deviceId) => {
      let started = false
      await guard(async () => {
        const only = uris.length === 1 ? uris[0] : ''
        const body = only && !only.includes(':track:') ? { context_uri: only } : { uris }
        await api({
          method: 'PUT',
          path: '/me/player/play',
          query: deviceId ? { device_id: deviceId } : undefined,
          body
        })
        started = true
      })
      return started
    },
    pausePlayback: () => guard(() => api({ method: 'PUT', path: '/me/player/pause' }).then(() => undefined)),
    pauseQuiet: async () => {
      if (!status.connected) return
      try {
        await api({ method: 'PUT', path: '/me/player/pause' })
      } catch {
        // Local playback should not surface an error when Spotify is already idle.
      }
    },
    resumePlayback: () => guard(() => api({ method: 'PUT', path: '/me/player/play' }).then(() => undefined)),
    nextTrack: () => guard(() => api({ method: 'POST', path: '/me/player/next' }).then(() => undefined)),
    previousTrack: () => guard(() => api({ method: 'POST', path: '/me/player/previous' }).then(() => undefined)),
    seekTo: (ms) => guard(() => api({ method: 'PUT', path: '/me/player/seek', query: { position_ms: Math.max(0, Math.floor(ms)) } }).then(() => undefined)),
    transfer: (deviceId) => guard(async () => {
      await api({ method: 'PUT', path: '/me/player', body: { device_ids: [deviceId], play: true } })
      await refreshDevices()
    }),
    refreshDevices,
    startInApp: async () => {
      setInAppMessage(null)
      try {
        const deviceId = await loadSpotifyPlayer(() => window.soulspeak.spotifyToken())
        await api({ method: 'PUT', path: '/me/player', body: { device_ids: [deviceId], play: false } })
        setInAppMessage('Soul Speak is available as a Spotify device. Premium is required for playback inside the app.')
        await refreshDevices()
      } catch (reason) {
        setInAppMessage(reason instanceof Error ? reason.message : 'The in-app Spotify player did not start. Device control still works.')
      }
    }
  }), [status, now, progressMs, devices, busy, error, inAppMessage, api, guard, refreshDevices])

  return <SpotifyContext.Provider value={value}>{children}</SpotifyContext.Provider>
}

export function useSpotify(): SpotifyApi {
  const value = useContext(SpotifyContext)
  if (!value) throw new Error('Spotify is unavailable')
  return value
}

function parseNow(payload: unknown): SpotifyNow | null {
  if (!payload || typeof payload !== 'object') return null
  const body = payload as {
    is_playing?: boolean
    progress_ms?: number
    device?: { name?: string }
    item?: {
      name?: string
      duration_ms?: number
      uri?: string
      artists?: Array<{ name?: string }>
      album?: { name?: string; images?: Array<{ url?: string }> }
    }
  }
  if (!body.item?.name) return null
  return {
    isPlaying: Boolean(body.is_playing),
    progressMs: body.progress_ms || 0,
    durationMs: body.item.duration_ms || 0,
    title: body.item.name,
    artist: body.item.artists?.map((artist) => artist.name).filter(Boolean).join(', ') || 'Spotify',
    album: body.item.album?.name || '',
    artUrl: body.item.album?.images?.[0]?.url || null,
    deviceName: body.device?.name
  }
}
