import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ImportProgress, LibraryData, Playlist, Track } from '@shared/types'

interface LibraryApi {
  tracks: Track[]
  playlists: Playlist[]
  ready: boolean
  importing: boolean
  progress: ImportProgress | null
  importPaths: (paths: string[]) => Promise<string>
  pickAndImport: () => Promise<string>
  removeTrack: (id: string) => Promise<void>
  createPlaylist: (name: string) => Promise<void>
  renamePlaylist: (id: string, name: string) => Promise<void>
  deletePlaylist: (id: string) => Promise<void>
  addToPlaylist: (id: string, trackIds: string[]) => Promise<void>
  removeFromPlaylist: (id: string, trackId: string) => Promise<void>
}

const LibraryContext = createContext<LibraryApi | null>(null)

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<LibraryData>({ tracks: [], playlists: [] })
  const [ready, setReady] = useState(false)
  const [importing, setImporting] = useState(false)
  const [progress, setProgress] = useState<ImportProgress | null>(null)
  const importingRef = useRef(false)

  const apply = useCallback((library: LibraryData) => {
    setData(library)
  }, [])

  useEffect(() => {
    void window.soulspeak.getLibrary().then((library) => {
      apply(library)
      setReady(true)
    })
    return window.soulspeak.onLibraryProgress((next) => {
      if (importingRef.current) setProgress(next)
    })
  }, [apply])

  const importPaths = useCallback(async (paths: string[]) => {
    importingRef.current = true
    setImporting(true)
    try {
      const result = await window.soulspeak.importPaths(paths)
      apply(result.library)
      const problems = result.failed.length ? ` ${result.failed.length} could not be read.` : ''
      if (!result.added && !result.updated && !result.failed.length) return 'Nothing in that drop was a supported audio file.'
      return `Added ${result.added}. Updated ${result.updated}.${problems}`
    } finally {
      importingRef.current = false
      setImporting(false)
      setProgress(null)
    }
  }, [apply])

  const pickAndImport = useCallback(async () => {
    const paths = await window.soulspeak.pickMusic()
    if (!paths.length) return ''
    return importPaths(paths)
  }, [importPaths])

  const value = useMemo<LibraryApi>(() => ({
    tracks: data.tracks,
    playlists: data.playlists,
    ready,
    importing,
    progress,
    importPaths,
    pickAndImport,
    removeTrack: async (id) => apply(await window.soulspeak.removeTrack(id)),
    createPlaylist: async (name) => apply(await window.soulspeak.createPlaylist(name)),
    renamePlaylist: async (id, name) => apply(await window.soulspeak.renamePlaylist(id, name)),
    deletePlaylist: async (id) => apply(await window.soulspeak.deletePlaylist(id)),
    addToPlaylist: async (id, trackIds) => apply(await window.soulspeak.addToPlaylist(id, trackIds)),
    removeFromPlaylist: async (id, trackId) => apply(await window.soulspeak.removeFromPlaylist(id, trackId))
  }), [data, ready, importing, progress, importPaths, pickAndImport, apply])

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
}

export function useLibrary(): LibraryApi {
  const value = useContext(LibraryContext)
  if (!value) throw new Error('Library is unavailable')
  return value
}
