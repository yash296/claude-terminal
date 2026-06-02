import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type {
  SessionEvent, SessionEventKind, WorkingSetEntry, ContextPack,
  SessionCheckpoint, GitStatusSummary
} from '../../../shared/types'

interface RevealTarget {
  path: string
  line: number
  column: number
  length: number
}

interface StagedItem {
  id: string
  kind: 'code' | 'image' | 'text'
  label: string
  payload: string
  filePath?: string         // referenced file (for working-set tracking)
}

interface LayoutState {
  leftWidth: number
  bottomHeight: number
  rightWidth: number
  rightOpen: boolean
  editorOpen: boolean
}

type SidebarTab = 'timeline' | 'workingset' | 'diff' | 'checkpoints'

interface AppContextValue {
  projectRoot: string | null
  setProjectRoot: (p: string | null) => void
  openFiles: string[]
  activeFile: string | null
  openFile: (path: string) => void
  openFileAt: (path: string, target: Omit<RevealTarget, 'path'>) => void
  closeFile: (path: string) => void
  setActiveFile: (path: string | null) => void

  // Pending editor reveal (jump-to-line + select match) set by global search.
  revealTarget: RevealTarget | null
  clearRevealTarget: () => void

  staged: StagedItem[]
  addStaged: (item: Omit<StagedItem, 'id'>) => void
  removeStaged: (id: string) => void
  clearStaged: () => void
  setStaged: (items: StagedItem[]) => void

  layout: LayoutState
  setLayout: (l: LayoutState) => void

  rightTab: SidebarTab
  setRightTab: (t: SidebarTab) => void
  toggleRightSidebar: () => void
  toggleEditorOpen: () => void
  setEditorOpen: (open: boolean) => void

  // Timeline
  events: SessionEvent[]
  logEvent: (kind: SessionEventKind, summary: string, opts?: { payload?: string; files?: string[]; meta?: Record<string, unknown> }) => void
  refreshEvents: () => void

  // Working set
  workingSet: WorkingSetEntry[]
  trackTouch: (path: string, source: WorkingSetEntry['source'][number]) => void
  refreshWorkingSet: () => void

  // Packs
  packs: ContextPack[]
  refreshPacks: () => Promise<void>
  savePack: (p: ContextPack) => Promise<void>
  deletePack: (name: string) => Promise<void>

  // Checkpoints
  checkpoints: SessionCheckpoint[]
  refreshCheckpoints: () => Promise<void>
  createCheckpoint: (name: string) => Promise<SessionCheckpoint | null>
  restoreCheckpoint: (id: string, opts?: { contextOnly?: boolean }) => Promise<void>
  deleteCheckpoint: (id: string) => Promise<void>

  // Git
  git: GitStatusSummary | null
  refreshGit: () => Promise<void>

  // Command palette
  paletteOpen: boolean
  paletteSeed: string
  openPalette: (seed?: string) => void
  closePalette: () => void

  // Global content search
  searchOpen: boolean
  searchSeed: string
  openSearch: (seed?: string) => void
  closeSearch: () => void

  // Cross-component send-to-terminal
  sendToTerminalRef: React.MutableRefObject<((text: string) => void) | null>
}

const AppContext = createContext<AppContextValue | null>(null)

// Terminal-first defaults: terminal owns the entire center column until a file
// is opened. File tree is narrow (P3), right panel is wider (P2), editor stays
// collapsed by default and pops open as a bottom drawer when a file is clicked.
const defaultLayout: LayoutState = {
  leftWidth: 170,
  bottomHeight: 280,
  rightWidth: 440,
  rightOpen: true,
  editorOpen: false
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [projectRoot, _setProjectRoot] = useState<string | null>(null)
  const [openFiles, setOpenFiles] = useState<string[]>([])
  const [activeFile, _setActiveFile] = useState<string | null>(null)
  const [staged, setStagedRaw] = useState<StagedItem[]>([])
  const [layout, _setLayout] = useState<LayoutState>(defaultLayout)
  const [rightTab, setRightTab] = useState<SidebarTab>('timeline')

  const [events, setEvents] = useState<SessionEvent[]>([])
  const [workingSet, setWorkingSet] = useState<WorkingSetEntry[]>([])
  const [packs, setPacks] = useState<ContextPack[]>([])
  const [checkpoints, setCheckpoints] = useState<SessionCheckpoint[]>([])
  const [git, setGit] = useState<GitStatusSummary | null>(null)

  const [paletteOpen, setPaletteOpen] = useState(false)
  const [paletteSeed, setPaletteSeed] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchSeed, setSearchSeed] = useState('')
  const [revealTarget, setRevealTarget] = useState<RevealTarget | null>(null)

  const sendToTerminalRef = useRef<((text: string) => void) | null>(null)
  const workingSetRef = useRef<WorkingSetEntry[]>([])
  workingSetRef.current = workingSet

  // Load persisted top-level state on mount.
  useEffect(() => {
    void (async () => {
      const s = await window.api.store.get()
      _setLayout({ ...defaultLayout, ...s.layout })
      if (s.lastProject) {
        _setProjectRoot(s.lastProject)
      }
    })()
  }, [])

  // Load project-scoped state when project changes.
  useEffect(() => {
    if (!projectRoot) {
      setOpenFiles([])
      _setActiveFile(null)
      setEvents([])
      setWorkingSet([])
      setPacks([])
      setCheckpoints([])
      setGit(null)
      return
    }
    void (async () => {
      const [ps, evts, ws, pks, cps, gs] = await Promise.all([
        window.api.store.getProject(projectRoot),
        window.api.session.read(projectRoot),
        window.api.workingSet.read(projectRoot),
        window.api.packs.list(projectRoot),
        window.api.checkpoints.list(projectRoot),
        window.api.git.status(projectRoot)
      ])
      setOpenFiles(ps.openFiles)
      _setActiveFile(ps.activeFile)
      setEvents(evts)
      setWorkingSet(ws)
      setPacks(pks)
      setCheckpoints(cps)
      setGit(gs)
    })()
  }, [projectRoot])

  // Persist project state.
  useEffect(() => {
    if (!projectRoot) return
    void window.api.store.setProject(projectRoot, { openFiles, activeFile })
  }, [projectRoot, openFiles, activeFile])

  const setProjectRoot = useCallback((p: string | null) => {
    _setProjectRoot(p)
    setStagedRaw([])
  }, [])

  const openFile = useCallback((path: string) => {
    setOpenFiles((prev) => (prev.includes(path) ? prev : [...prev, path]))
    _setActiveFile(path)
    // Opening a file always reveals the editor pane (re-expand if collapsed).
    _setLayout((cur) => {
      if (cur.editorOpen) return cur
      const next = { ...cur, editorOpen: true }
      void window.api.store.setLayout(next)
      return next
    })
    setTimeout(() => trackTouchInternal(path, 'open'), 0)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Open a file and queue a reveal so the editor jumps to + selects the match.
  const openFileAt = useCallback((path: string, target: Omit<RevealTarget, 'path'>) => {
    openFile(path)
    setRevealTarget({ path, ...target })
  }, [openFile])

  const clearRevealTarget = useCallback(() => setRevealTarget(null), [])

  const closeFile = useCallback((path: string) => {
    setOpenFiles((prev) => {
      const next = prev.filter((p) => p !== path)
      _setActiveFile((cur) => (cur === path ? next[next.length - 1] ?? null : cur))
      return next
    })
  }, [])

  const setActiveFile = useCallback((p: string | null) => _setActiveFile(p), [])

  const setStaged = useCallback((items: StagedItem[]) => setStagedRaw(items), [])

  const addStaged = useCallback((item: Omit<StagedItem, 'id'>) => {
    setStagedRaw((prev) => [...prev, { ...item, id: Math.random().toString(36).slice(2) }])
  }, [])
  const removeStaged = useCallback((id: string) => {
    setStagedRaw((prev) => prev.filter((s) => s.id !== id))
  }, [])
  const clearStaged = useCallback(() => setStagedRaw([]), [])

  const setLayout = useCallback((l: LayoutState) => {
    _setLayout(l)
    void window.api.store.setLayout(l)
  }, [])

  const toggleRightSidebar = useCallback(() => {
    _setLayout((cur) => {
      const next = { ...cur, rightOpen: !cur.rightOpen }
      void window.api.store.setLayout(next)
      return next
    })
  }, [])

  const setEditorOpen = useCallback((open: boolean) => {
    _setLayout((cur) => {
      if (cur.editorOpen === open) return cur
      const next = { ...cur, editorOpen: open }
      void window.api.store.setLayout(next)
      return next
    })
  }, [])

  const toggleEditorOpen = useCallback(() => {
    _setLayout((cur) => {
      const next = { ...cur, editorOpen: !cur.editorOpen }
      void window.api.store.setLayout(next)
      return next
    })
  }, [])

  // --- Timeline ------------------------------------------------------------
  const refreshEvents = useCallback(() => {
    if (!projectRoot) return
    void window.api.session.read(projectRoot).then(setEvents)
  }, [projectRoot])

  const logEvent = useCallback((kind: SessionEventKind, summary: string, opts?: { payload?: string; files?: string[]; meta?: Record<string, unknown> }) => {
    if (!projectRoot) return
    const ev: SessionEvent = {
      id: Math.random().toString(36).slice(2),
      ts: Date.now(),
      kind,
      summary,
      payload: opts?.payload,
      files: opts?.files,
      branch: git?.branch ?? undefined,
      meta: opts?.meta
    }
    setEvents((prev) => [...prev, ev].slice(-500))
    void window.api.session.append(projectRoot, ev)
  }, [projectRoot, git])

  // --- Working set ---------------------------------------------------------
  const persistWorkingSet = useCallback((entries: WorkingSetEntry[]) => {
    if (!projectRoot) return
    void window.api.workingSet.write(projectRoot, entries)
  }, [projectRoot])

  const trackTouchInternal = useCallback((path: string, source: WorkingSetEntry['source'][number]) => {
    setWorkingSet((prev) => {
      const idx = prev.findIndex((e) => e.path === path)
      const now = Date.now()
      let next: WorkingSetEntry[]
      if (idx >= 0) {
        const existing = prev[idx]
        const merged: WorkingSetEntry = {
          ...existing,
          hits: existing.hits + 1,
          lastTouchedTs: now,
          source: existing.source.includes(source) ? existing.source : [...existing.source, source]
        }
        next = [...prev]
        next[idx] = merged
      } else {
        next = [...prev, { path, hits: 1, lastTouchedTs: now, source: [source] }]
      }
      // Cap to 200 most recent for storage sanity.
      if (next.length > 200) {
        next = [...next].sort((a, b) => b.lastTouchedTs - a.lastTouchedTs).slice(0, 200)
      }
      persistWorkingSet(next)
      return next
    })
  }, [persistWorkingSet])

  const refreshWorkingSet = useCallback(() => {
    if (!projectRoot) return
    void window.api.workingSet.read(projectRoot).then(setWorkingSet)
  }, [projectRoot])

  // --- Packs ---------------------------------------------------------------
  const refreshPacks = useCallback(async () => {
    if (!projectRoot) return
    const ps = await window.api.packs.list(projectRoot)
    setPacks(ps)
  }, [projectRoot])

  const savePack = useCallback(async (p: ContextPack) => {
    if (!projectRoot) return
    await window.api.packs.save(projectRoot, p)
    await refreshPacks()
  }, [projectRoot, refreshPacks])

  const deletePack = useCallback(async (name: string) => {
    if (!projectRoot) return
    await window.api.packs.remove(projectRoot, name)
    await refreshPacks()
  }, [projectRoot, refreshPacks])

  // --- Checkpoints ---------------------------------------------------------
  const refreshCheckpoints = useCallback(async () => {
    if (!projectRoot) return
    const cps = await window.api.checkpoints.list(projectRoot)
    setCheckpoints(cps)
  }, [projectRoot])

  const createCheckpoint = useCallback(async (name: string): Promise<SessionCheckpoint | null> => {
    if (!projectRoot) return null
    const headCommit = await window.api.git.head(projectRoot)
    const cp: SessionCheckpoint = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: name || new Date().toLocaleString(),
      ts: Date.now(),
      branch: git?.branch ?? null,
      commit: headCommit,
      openFiles,
      activeFile,
      stagedSnapshot: staged.map((s) => ({ kind: s.kind, label: s.label, payload: s.payload })),
      eventCount: events.length
    }
    await window.api.checkpoints.save(projectRoot, cp)
    await refreshCheckpoints()
    return cp
  }, [projectRoot, openFiles, activeFile, staged, events, git, refreshCheckpoints])

  const restoreCheckpoint = useCallback(async (id: string, opts?: { contextOnly?: boolean }) => {
    const cp = checkpoints.find((c) => c.id === id)
    if (!cp) return
    if (!opts?.contextOnly) {
      setOpenFiles(cp.openFiles)
      _setActiveFile(cp.activeFile)
    }
    setStagedRaw(cp.stagedSnapshot.map((s) => ({
      ...s,
      kind: s.kind as StagedItem['kind'],
      id: Math.random().toString(36).slice(2)
    })))
  }, [checkpoints])

  const deleteCheckpoint = useCallback(async (id: string) => {
    if (!projectRoot) return
    await window.api.checkpoints.remove(projectRoot, id)
    await refreshCheckpoints()
  }, [projectRoot, refreshCheckpoints])

  // --- Git -----------------------------------------------------------------
  const refreshGit = useCallback(async () => {
    if (!projectRoot) return
    const s = await window.api.git.status(projectRoot)
    setGit(s)
  }, [projectRoot])

  // Poll git status every 8s while project open + on window focus.
  useEffect(() => {
    if (!projectRoot) return
    const t = setInterval(refreshGit, 8000)
    const onFocus = () => refreshGit()
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(t)
      window.removeEventListener('focus', onFocus)
    }
  }, [projectRoot, refreshGit])

  // --- Command palette -----------------------------------------------------
  const openPalette = useCallback((seed?: string) => {
    setPaletteSeed(seed ?? '')
    setPaletteOpen(true)
  }, [])
  const closePalette = useCallback(() => setPaletteOpen(false), [])

  const openSearch = useCallback((seed?: string) => {
    setSearchSeed(seed ?? '')
    setSearchOpen(true)
  }, [])
  const closeSearch = useCallback(() => setSearchOpen(false), [])

  // Cmd/Ctrl+K opens palette; Cmd/Ctrl+Shift+S opens global content search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        setSearchSeed('')
        setSearchOpen(true)
      } else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteSeed('')
        setPaletteOpen(true)
      } else if (e.key === 'Escape') {
        setPaletteOpen(false)
        setSearchOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const value = useMemo<AppContextValue>(() => ({
    projectRoot, setProjectRoot,
    openFiles, activeFile, openFile, openFileAt, closeFile, setActiveFile,
    revealTarget, clearRevealTarget,
    staged, addStaged, removeStaged, clearStaged, setStaged,
    layout, setLayout,
    rightTab, setRightTab, toggleRightSidebar, toggleEditorOpen, setEditorOpen,
    events, logEvent, refreshEvents,
    workingSet, trackTouch: trackTouchInternal, refreshWorkingSet,
    packs, refreshPacks, savePack, deletePack,
    checkpoints, refreshCheckpoints, createCheckpoint, restoreCheckpoint, deleteCheckpoint,
    git, refreshGit,
    paletteOpen, paletteSeed, openPalette, closePalette,
    searchOpen, searchSeed, openSearch, closeSearch,
    sendToTerminalRef
  }), [
    projectRoot, openFiles, activeFile, staged, layout, rightTab,
    events, workingSet, packs, checkpoints, git,
    paletteOpen, paletteSeed, searchOpen, searchSeed,
    revealTarget,
    setProjectRoot, openFile, openFileAt, clearRevealTarget, closeFile, setActiveFile,
    addStaged, removeStaged, clearStaged, setStaged,
    setLayout, toggleRightSidebar, toggleEditorOpen, setEditorOpen,
    logEvent, refreshEvents,
    trackTouchInternal, refreshWorkingSet,
    refreshPacks, savePack, deletePack,
    refreshCheckpoints, createCheckpoint, restoreCheckpoint, deleteCheckpoint,
    refreshGit,
    openPalette, closePalette,
    openSearch, closeSearch
  ])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}

export type { StagedItem, SidebarTab }
