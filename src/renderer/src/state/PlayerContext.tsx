import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { PrepareResult, Track } from '@shared/types'
import { useSpotify } from './SpotifyContext'

type RepeatMode = 'off' | 'all' | 'one'
type Transport = 'local' | 'spotify'

interface PlayerApi {
  queue: Track[]
  index: number
  current: Track | null
  playing: boolean
  shuffle: boolean
  repeat: RepeatMode
  currentTime: number
  duration: number
  volume: number
  preparing: boolean
  error: string | null
  playback: PrepareResult | null
  outputRate: number | null
  deviceId: string
  devices: MediaDeviceInfo[]
  queueOpen: boolean
  signalOpen: boolean
  transport: Transport
  playTracks: (tracks: Track[], startId?: string) => void
  toggle: () => void
  pause: () => void
  next: () => void
  prev: () => void
  seek: (time: number) => void
  setVolume: (value: number) => void
  toggleShuffle: () => void
  cycleRepeat: () => void
  setQueueOpen: (open: boolean) => void
  setSignalOpen: (open: boolean) => void
  playQueueIndex: (index: number) => void
  enqueue: (tracks: Track[]) => void
  setDeviceId: (id: string) => void
  refreshDevices: () => Promise<void>
  setTransport: (transport: Transport) => void
  returnToLibrary: () => void
}

const PlayerContext = createContext<PlayerApi | null>(null)

export function PlayerProvider({ children }: { children: ReactNode }) {
  const spotify = useSpotify()
  const pauseSpotify = useRef(spotify.pauseQuiet)
  pauseSpotify.current = spotify.pauseQuiet
  const audioRef = useRef<HTMLAudioElement>(null)
  const queueRef = useRef<Track[]>([])
  const indexRef = useRef(0)
  const repeatRef = useRef<RepeatMode>('off')
  const shuffleRef = useRef(false)
  const volumeRef = useRef(0.9)
  const requestRef = useRef(0)
  const retriedRef = useRef(false)
  const [queue, setQueue] = useState<Track[]>([])
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [shuffle, setShuffle] = useState(false)
  const [repeat, setRepeat] = useState<RepeatMode>('off')
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolumeState] = useState(0.9)
  const [preparing, setPreparing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [playback, setPlayback] = useState<PrepareResult | null>(null)
  const [outputRate, setOutputRate] = useState<number | null>(null)
  const [deviceId, setDeviceIdState] = useState(() => localStorage.getItem('soulspeak.device') || 'default')
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [queueOpen, setQueueOpen] = useState(false)
  const [signalOpen, setSignalOpen] = useState(false)
  const [transport, setTransport] = useState<Transport>('local')

  useEffect(() => { queueRef.current = queue }, [queue])
  useEffect(() => { indexRef.current = index }, [index])
  useEffect(() => { repeatRef.current = repeat }, [repeat])
  useEffect(() => { shuffleRef.current = shuffle }, [shuffle])
  useEffect(() => { volumeRef.current = volume }, [volume])

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    const list = await navigator.mediaDevices.enumerateDevices()
    setDevices(list.filter((device) => device.kind === 'audiooutput'))
  }, [])

  useEffect(() => {
    const stored = Number(localStorage.getItem('soulspeak.volume'))
    if (Number.isFinite(stored)) setVolumeState(Math.min(1, Math.max(0, stored)))
    const Ctx = window.AudioContext
    if (Ctx) {
      const context = new Ctx()
      setOutputRate(context.sampleRate)
      void context.close()
    }
    void refreshDevices()
    const audio = audioRef.current
    if (!audio) return
    const onTime = (): void => setCurrentTime(audio.currentTime || 0)
    const onMeta = (): void => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0)
    const onPlay = (): void => setPlaying(true)
    const onPause = (): void => setPlaying(false)
    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('durationchange', onMeta)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    return () => {
      audio.removeEventListener('timeupdate', onTime)
      audio.removeEventListener('durationchange', onMeta)
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
    }
  }, [refreshDevices])

  const loadIndex = useCallback(async (nextIndex: number, nextQueue = queueRef.current) => {
    const track = nextQueue[nextIndex]
    const audio = audioRef.current
    if (!track || !audio) return
    const token = ++requestRef.current
    retriedRef.current = false
    setTransport('local')
    setQueue(nextQueue)
    setIndex(nextIndex)
    setPreparing(true)
    setError(null)
    audio.pause()
    void pauseSpotify.current()
    try {
      const prepared = await window.soulspeak.prepareTrack(track.id)
      if (token !== requestRef.current) return
      setPlayback(prepared)
      audio.src = prepared.url
      audio.volume = volumeRef.current
      await applySink(audio, deviceId)
      await audio.play()
      if (token !== requestRef.current) return
      void window.soulspeak.touchTrack(track.id)
    } catch (reason) {
      if (token !== requestRef.current) return
      setPlaying(false)
      setError(reason instanceof Error ? reason.message : 'Playback failed')
    } finally {
      if (token === requestRef.current) setPreparing(false)
    }
  }, [deviceId])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const onEnded = (): void => {
      const mode = repeatRef.current
      const list = queueRef.current
      const current = indexRef.current
      if (mode === 'one') {
        audio.currentTime = 0
        void audio.play()
        return
      }
      if (shuffleRef.current && list.length > 1) {
        let pick = current
        while (pick === current) pick = Math.floor(Math.random() * list.length)
        void loadIndex(pick, list)
        return
      }
      if (current + 1 < list.length) {
        void loadIndex(current + 1, list)
        return
      }
      if (mode === 'all' && list.length) void loadIndex(0, list)
      else setPlaying(false)
    }
    const onError = (): void => {
      const track = queueRef.current[indexRef.current]
      if (!track || !audio.src || retriedRef.current) {
        if (audio.src) setError('This file could not be played.')
        setPlaying(false)
        return
      }
      retriedRef.current = true
      setPreparing(true)
      void window.soulspeak.prepareTrack(track.id, true).then(async (prepared) => {
        setPlayback(prepared)
        audio.src = prepared.url
        await audio.play()
      }).catch(() => {
        setError('This file could not be played.')
        setPlaying(false)
      }).finally(() => setPreparing(false))
    }
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('error', onError)
    return () => {
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onError)
    }
  }, [loadIndex])

  const value = useMemo<PlayerApi>(() => {
    const current = queue[index] ?? null
    return {
      queue,
      index,
      current,
      playing,
      shuffle,
      repeat,
      currentTime,
      duration: duration || current?.duration || 0,
      volume,
      preparing,
      error,
      playback,
      outputRate,
      deviceId,
      devices,
      queueOpen,
      signalOpen,
      transport,
      playTracks: (tracks, startId) => {
        const start = Math.max(0, tracks.findIndex((track) => track.id === startId))
        void loadIndex(start === -1 ? 0 : start, tracks)
      },
      toggle: () => {
        const audio = audioRef.current
        if (!audio) return
        if (transport === 'spotify') {
          if (spotify.now?.isPlaying) void spotify.pausePlayback()
          else void spotify.resumePlayback()
          return
        }
        if (!current) return
        if (audio.paused) void audio.play()
        else audio.pause()
      },
      pause: () => audioRef.current?.pause(),
      next: () => {
        if (transport === 'spotify') {
          void spotify.nextTrack()
          return
        }
        const list = queueRef.current
        if (!list.length) return
        if (shuffleRef.current && list.length > 1) {
          let pick = indexRef.current
          while (pick === indexRef.current) pick = Math.floor(Math.random() * list.length)
          void loadIndex(pick, list)
          return
        }
        const nextIndex = indexRef.current + 1
        if (nextIndex < list.length) void loadIndex(nextIndex, list)
        else if (repeatRef.current === 'all') void loadIndex(0, list)
      },
      prev: () => {
        if (transport === 'spotify') {
          void spotify.previousTrack()
          return
        }
        const audio = audioRef.current
        if (audio && audio.currentTime > 2) {
          audio.currentTime = 0
          return
        }
        const nextIndex = Math.max(0, indexRef.current - 1)
        void loadIndex(nextIndex, queueRef.current)
      },
      seek: (time) => {
        if (transport === 'spotify') {
          void spotify.seekTo(time * 1000)
          return
        }
        const audio = audioRef.current
        if (!audio) return
        audio.currentTime = Math.max(0, time)
        setCurrentTime(audio.currentTime)
      },
      setVolume: (next) => {
        const level = Math.min(1, Math.max(0, next))
        setVolumeState(level)
        localStorage.setItem('soulspeak.volume', String(level))
        if (audioRef.current) audioRef.current.volume = level
      },
      toggleShuffle: () => setShuffle((value) => !value),
      cycleRepeat: () => setRepeat((value) => value === 'off' ? 'all' : value === 'all' ? 'one' : 'off'),
      setQueueOpen,
      setSignalOpen,
      playQueueIndex: (next) => void loadIndex(next),
      enqueue: (tracks) => setQueue((currentQueue) => [...currentQueue, ...tracks]),
      setDeviceId: (id) => {
        setDeviceIdState(id)
        localStorage.setItem('soulspeak.device', id)
        const audio = audioRef.current
        if (audio) void applySink(audio, id).catch(() => setError('That output device could not be selected.'))
      },
      refreshDevices,
      setTransport,
      returnToLibrary: () => {
        setTransport('local')
        void pauseSpotify.current()
        const audio = audioRef.current
        const track = queueRef.current[indexRef.current]
        if (!audio?.src || !track) return
        void audio.play().catch(() => setError('This file could not be played.'))
      }
    }
  }, [queue, index, playing, shuffle, repeat, currentTime, duration, volume, preparing, error, playback, outputRate, deviceId, devices, queueOpen, signalOpen, transport, loadIndex, refreshDevices, spotify])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      if (event.code === 'Space') {
        event.preventDefault()
        value.toggle()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [value])

  return (
    <PlayerContext.Provider value={value}>
      <audio ref={audioRef} preload="auto" />
      {children}
    </PlayerContext.Provider>
  )
}

export function usePlayer(): PlayerApi {
  const value = useContext(PlayerContext)
  if (!value) throw new Error('Player is unavailable')
  return value
}

async function applySink(audio: HTMLAudioElement, deviceId: string): Promise<void> {
  const sink = audio as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }
  if (!sink.setSinkId || !deviceId || deviceId === 'default') return
  await sink.setSinkId(deviceId)
}
