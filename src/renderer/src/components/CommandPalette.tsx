import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../state/AppContext'
import type { IndexedFile, ContextPack } from '../../../shared/types'
import { fuzzySearch, highlight } from '../lib/fuzzy'
import { buildSemanticPack, formatPack, type SemanticRef } from '../lib/contextPacks'

type Mode = 'mention' | 'pack' | 'semantic' | 'mixed'

interface Row {
  key: string
  label: string
  sub?: string
  positions?: number[]
  onChoose: () => void
}

const SEMANTIC_OPTIONS: { ref: SemanticRef; label: string; sub: string }[] = [
  { ref: 'recent-files', label: '#recent-files', sub: 'Most-recently-touched files in this session' },
  { ref: 'modified-files', label: '#modified-files', sub: 'Uncommitted git changes' },
  { ref: 'recent-errors', label: '#recent-errors', sub: 'Recently pasted errors' }
]

export function CommandPalette() {
  const {
    projectRoot, paletteOpen, paletteSeed, closePalette,
    openFile, addStaged, packs, workingSet, events, git, logEvent
  } = useApp()

  const [query, setQuery] = useState('')
  const [files, setFiles] = useState<IndexedFile[]>([])
  const [loadingIndex, setLoadingIndex] = useState(false)
  const [selected, setSelected] = useState(0)
  const listRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  // Reset state when (re)opening
  useEffect(() => {
    if (paletteOpen) {
      setQuery(paletteSeed)
      setSelected(0)
      setTimeout(() => inputRef.current?.focus(), 30)
    }
  }, [paletteOpen, paletteSeed])

  // Rebuild file index on open (cached for 30s in main).
  useEffect(() => {
    if (!paletteOpen || !projectRoot) return
    setLoadingIndex(true)
    void window.api.fileIndex.build(projectRoot).then((f) => {
      setFiles(f)
      setLoadingIndex(false)
    })
  }, [paletteOpen, projectRoot])

  const mode: Mode = useMemo(() => {
    const q = query.trim()
    if (q.startsWith('@')) return 'mention'
    if (q.startsWith('/')) return 'pack'
    if (q.startsWith('#')) return 'semantic'
    return 'mixed'
  }, [query])

  const recentErrors = useMemo(() => {
    return events.filter((e) => e.kind === 'paste').map((e) => e.payload ?? '').filter(Boolean)
  }, [events])

  const modifiedRelPaths = useMemo(() => {
    if (!git) return []
    return git.files
      .filter((f) => f.index !== '?' || f.worktree !== '?')   // include untracked too
      .map((f) => f.path)
  }, [git])

  const stagePackOrSemantic = useCallback((label: string, payload: string, source: 'pack' | 'semantic') => {
    addStaged({ kind: 'text', label, payload })
    logEvent('reference', `${source === 'pack' ? 'Pack' : 'Semantic'}: ${label}`, { payload, meta: { source } })
    closePalette()
  }, [addStaged, closePalette, logEvent])

  const onChooseFile = useCallback((f: IndexedFile) => {
    // Stage as a code reference / file mention.
    addStaged({
      kind: 'text',
      label: f.rel,
      payload: `@${f.rel}`,
      filePath: f.path
    })
    logEvent('reference', `Mention: ${f.rel}`, { files: [f.path] })
    closePalette()
    void window.api.fileIndex   // touch
  }, [addStaged, closePalette, logEvent])

  const onOpenFile = useCallback((f: IndexedFile) => {
    openFile(f.path)
    closePalette()
  }, [openFile, closePalette])

  const onChoosePack = useCallback((p: ContextPack) => {
    if (!projectRoot) return
    stagePackOrSemantic(`/context ${p.name}`, formatPack(p, projectRoot), 'pack')
  }, [projectRoot, stagePackOrSemantic])

  const onChooseSemantic = useCallback((ref: SemanticRef) => {
    if (!projectRoot) return
    const body = buildSemanticPack(ref, { workingSet, modifiedRelPaths, recentErrors, projectRoot })
    if (!body) {
      stagePackOrSemantic(`#${ref}`, `(no entries for ${ref})`, 'semantic')
      return
    }
    stagePackOrSemantic(`#${ref}`, body, 'semantic')
  }, [projectRoot, workingSet, modifiedRelPaths, recentErrors, stagePackOrSemantic])

  // --- Build current row list ---------------------------------------------
  const rows: Row[] = useMemo(() => {
    const raw = query.trim()
    if (!projectRoot) return []

    if (mode === 'pack') {
      const term = raw.replace(/^\/(context\s+)?/, '').trim()
      const hits = fuzzySearch(packs, term, (p) => p.name, 50)
      return hits.map((h) => ({
        key: 'pack:' + h.item.name,
        label: `/context ${h.item.name}`,
        sub: h.item.description ?? `${h.item.files.length} file${h.item.files.length === 1 ? '' : 's'}`,
        positions: h.positions.map((p) => p + ('/context '.length)),
        onChoose: () => onChoosePack(h.item)
      }))
    }

    if (mode === 'semantic') {
      const term = raw.slice(1).trim()
      const items = SEMANTIC_OPTIONS.filter((o) => o.ref.includes(term))
      return items.map((o) => ({
        key: 'sem:' + o.ref,
        label: o.label,
        sub: o.sub,
        onChoose: () => onChooseSemantic(o.ref)
      }))
    }

    if (mode === 'mention' || mode === 'mixed') {
      const term = mode === 'mention' ? raw.slice(1) : raw
      const hits = fuzzySearch(files, term, (f) => f.rel, 30)
      // Boost files in working set (frequently referenced).
      const wsHits = new Map(workingSet.map((w) => [w.path, w.hits] as const))
      hits.sort((a, b) => {
        const ba = (wsHits.get(a.item.path) ?? 0) * -0.5
        const bb = (wsHits.get(b.item.path) ?? 0) * -0.5
        return (a.score + ba) - (b.score + bb)
      })
      return hits.map((h) => ({
        key: 'file:' + h.item.path,
        label: h.item.rel,
        sub: 'Mention as @path (Enter)  •  Open in editor (Cmd+Enter)',
        positions: h.positions,
        onChoose: () => onChooseFile(h.item)
      }))
    }
    return []
  }, [mode, query, files, packs, projectRoot, workingSet, onChooseFile, onChoosePack, onChooseSemantic])

  // Reset selection when rows change.
  useEffect(() => { setSelected(0) }, [rows.length, query])

  // Keep selected row visible.
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLDivElement>(`[data-row-idx="${selected}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  const onKey = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelected((s) => Math.min(rows.length - 1, s + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSelected((s) => Math.max(0, s - 1)) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      const row = rows[selected]
      if (!row) return
      // Cmd+Enter on a file mention => open in editor instead.
      if ((e.metaKey || e.ctrlKey) && row.key.startsWith('file:')) {
        const path = row.key.slice('file:'.length)
        const f = files.find((x) => x.path === path)
        if (f) onOpenFile(f)
      } else {
        row.onChoose()
      }
    } else if (e.key === 'Escape') {
      e.preventDefault()
      closePalette()
    }
  }, [rows, selected, closePalette, files, onOpenFile])

  if (!paletteOpen) return null

  return (
    <div className="fixed inset-0 z-[200] flex items-start justify-center bg-black/40 pt-[15vh]" onMouseDown={(e) => { if (e.target === e.currentTarget) closePalette() }}>
      <div className="w-[640px] max-w-[95vw] bg-panel border border-border rounded-lg shadow-2xl flex flex-col overflow-hidden">
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKey}
          placeholder="@file  /context pack  #semantic  or just type to search files"
          className="bg-transparent text-sm px-3 py-2.5 outline-none border-b border-border text-zinc-200 placeholder-zinc-500"
        />
        <div ref={listRef} className="max-h-[55vh] overflow-y-auto">
          {!projectRoot && (
            <div className="px-3 py-4 text-xs text-zinc-500">Open a project first.</div>
          )}
          {projectRoot && rows.length === 0 && (
            <div className="px-3 py-4 text-xs text-zinc-500">
              {loadingIndex ? 'Indexing files…' : 'No matches.'}
            </div>
          )}
          {rows.map((r, i) => (
            <div
              key={r.key}
              data-row-idx={i}
              onMouseEnter={() => setSelected(i)}
              onMouseDown={(e) => { e.preventDefault(); r.onChoose() }}
              className={`px-3 py-1.5 text-sm cursor-pointer flex flex-col ${i === selected ? 'bg-accent/30 text-white' : 'text-zinc-300'}`}
            >
              <div className="truncate">
                {r.positions && r.positions.length > 0 ? (
                  highlight(r.label, r.positions).map((c, ci) => (
                    <span key={ci} className={c.hit ? 'text-accent font-semibold' : ''}>{c.ch}</span>
                  ))
                ) : r.label}
              </div>
              {r.sub && <div className="text-[11px] text-zinc-500 truncate">{r.sub}</div>}
            </div>
          ))}
        </div>
        <div className="px-3 py-1.5 text-[10px] text-zinc-500 border-t border-border flex justify-between">
          <span>↑↓ navigate · ↵ select · ⌘↵ open · esc close</span>
          <span>{files.length.toLocaleString()} files indexed</span>
        </div>
      </div>
    </div>
  )
}
