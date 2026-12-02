import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AudioHostReport, PreferredBackend } from '@shared/types'

interface AudioHostApi {
  report: AudioHostReport | null
  loading: boolean
  refresh: () => Promise<void>
  setPreferred: (preferred: PreferredBackend) => Promise<void>
}

const AudioHostContext = createContext<AudioHostApi | null>(null)

export function AudioHostProvider({ children }: { children: ReactNode }) {
  const [report, setReport] = useState<AudioHostReport | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      setReport(await window.soulspeak.getAudioHost())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const value = useMemo<AudioHostApi>(() => ({
    report,
    loading,
    refresh,
    setPreferred: async (preferred) => {
      setReport(await window.soulspeak.setPreferredBackend(preferred))
    }
  }), [report, loading, refresh])

  return <AudioHostContext.Provider value={value}>{children}</AudioHostContext.Provider>
}

export function useAudioHost(): AudioHostApi {
  const value = useContext(AudioHostContext)
  if (!value) throw new Error('Audio host is unavailable')
  return value
}
