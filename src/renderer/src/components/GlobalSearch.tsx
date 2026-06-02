import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../state/AppContext'
import type { SearchFileResult } from '../../../shared/types'
import { Icon } from './Icon'

interface FlatMatch {
  path: string
  rel: string
  line: number
  column: number
  length: number
  lineText: string
}

const MIN_QUERY = 2
const DEBOUNCE_MS = 180

// Render a single line preview with the matched substring highlighted.
function LinePreview({ text, column, length }: { text: string; column: number; length: number }) {
  const start = Math.max(0, column - 1)
  const end = start + length
  // Trim long leading whitespace/content so the match stays visible.
  const lead = Math.max(0, start - 40)
  const before = (lead > 0 ? '…' : '') + text.slice(lead, start)
  const hit = text.slice(start, end)
  const after = text.slice(end)
  return (
    <span className="font-mono text-[11.5px] whitespace-pre">
      <span className="text-fgDim">{before}</span>
      <span className="bg-accentSoft text-accent font-semibold rounded-sm px-0.5">{hit}</span>
      <span className="text-fgMuted">{after}</span>
    </span>
  )
}

export function GlobalSearch() {
  const { projectRoot, searchOpen, searchSeed, closeSearch, openFileAt, logEvent } = useApp()

  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchFileResult[]>([])
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState(0)
  const reqIdRef = useRef(0)
  const listRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (searchOpen) {
      setQuery(searchSeed)
      setSelected(0)
      setTimeout(() => inputRef.current?.focus(), 30)
    }
  }, [searchOpen, searchSeed])

  // Debounced full-text search against the main process.
  useEffect(() => {
    if (!searchOpen || !projectRoot) return
    const q = query.trim()
    if (q.length < MIN_QUERY) {
      setResults([])
      setLoading(false)
      return
    }
    setLoading(true)
    const id = ++reqIdRef.current
    const t = setTimeout(() => {
      void window.api.search.content(projectRoot, q).then((r) => {
        if (id !== reqIdRef.current) return // a newer query superseded this one
        setResults(r)
        setLoading(false)
      }).catch(() => {
        if (id !== reqIdRef.current) return
        setResults([])
        setLoading(false)
      })
    }, DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [query, searchOpen, projectRoot])

  const flat: FlatMatch[] = useMemo(() => {
    const out: FlatMatch[] = []
    for (const f of results) {
      for (const m of f.matches) {
        out.push({ path: f.path, rel: f.rel, line: m.line, column: m.column, length: m.length, lineText: m.lineText })
      }
    }
    return out
  }, [results])

  const totalMatches = flat.length

  useEffect(() => { setSelected(0) }, [totalMatches, query])

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLDivElement>(`[data-match-idx="${selected}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  const choose = useCallback((m: FlatMatch) => {
    openFileAt(m.path, { line: m.line, column: m.column, length: m.length })
    logEvent('open', `Search → ${m.rel}:${m.line}`, { files: [m.path] })
    closeSearch()
  }, [openFileAt, logEvent, closeSearch])

  const onKey = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelected((s) => Math.min(flat.length - 1, s + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSelected((s) => Math.max(0, s - 1)) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      const m = flat[selected]
      if (m) choose(m)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      closeSearch()
    }
  }, [flat, selected, choose, closeSearch])

  if (!searchOpen) return null

  // Build a flat render order while tracking each match's global index.
  let matchIdx = -1

  return (
    <div
      className="fixed inset-0 z-[200] flex items-start justify-center bg-black/55 backdrop-blur-sm pt-[14vh]"
      onMouseDown={(e) => { if (e.target === e.currentTarget) closeSearch() }}
    >
      <div className="w-[720px] max-w-[95vw] bg-panelAlt border border-borderSoft rounded-xl shadow-pop flex flex-col overflow-hidden">
        <div className="relative border-b border-border">
          <Icon name="search" size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-fgDim pointer-events-none" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKey}
            placeholder="Search text in files…"
            className="bg-transparent text-[14px] pl-10 pr-3 py-3 outline-none text-fg w-full placeholder:text-fgDim"
          />
        </div>
        <div ref={listRef} className="max-h-[60vh] overflow-y-auto py-1">
          {!projectRoot && (
            <div className="px-4 py-6 text-[12px] text-fgDim text-center">Open a project first.</div>
          )}
          {projectRoot && query.trim().length < MIN_QUERY && (
            <div className="px-4 py-6 text-[12px] text-fgDim text-center">Type at least {MIN_QUERY} characters to search.</div>
          )}
          {projectRoot && query.trim().length >= MIN_QUERY && totalMatches === 0 && (
            <div className="px-4 py-6 text-[12px] text-fgDim text-center">
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
                  Searching…
                </span>
              ) : 'No matches.'}
            </div>
          )}
          {results.map((f) => (
            <div key={f.path} className="mb-1">
              <div className="flex items-center gap-1.5 px-3 py-1 text-[11px] text-fgDim sticky top-0 bg-panelAlt z-10">
                <Icon name="file" size={11} className="text-fgDim shrink-0" />
                <span className="truncate text-fgMuted">{f.rel}</span>
                <span className="tabular-nums text-fgDim ml-1">{f.matches.length}</span>
              </div>
              {f.matches.map((m) => {
                matchIdx++
                const idx = matchIdx
                return (
                  <div
                    key={`${m.line}:${m.column}`}
                    data-match-idx={idx}
                    onMouseEnter={() => setSelected(idx)}
                    onMouseDown={(e) => { e.preventDefault(); choose(flat[idx]) }}
                    className={`mx-1 pl-7 pr-3 py-1.5 cursor-pointer flex items-baseline gap-2 rounded-md row-quiet overflow-hidden ${
                      idx === selected ? 'bg-accentSoft' : 'hover:bg-hover/60'
                    }`}
                  >
                    <span className="text-[10.5px] text-fgDim tabular-nums w-9 shrink-0 text-right">{m.line}</span>
                    <div className="min-w-0 flex-1 overflow-hidden">
                      <LinePreview text={m.lineText} column={m.column} length={m.length} />
                    </div>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
        <div className="px-3 py-2 text-[10.5px] text-fgDim border-t border-border flex items-center justify-between bg-panel">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1"><kbd className="px-1 py-0 rounded bg-surface border border-border">↑↓</kbd> navigate</span>
            <span className="inline-flex items-center gap-1"><kbd className="px-1 py-0 rounded bg-surface border border-border">↵</kbd> open</span>
            <span className="inline-flex items-center gap-1"><kbd className="px-1 py-0 rounded bg-surface border border-border">esc</kbd> close</span>
          </div>
          <span className="tabular-nums">
            {totalMatches > 0 ? `${totalMatches.toLocaleString()} match${totalMatches === 1 ? '' : 'es'} · ${results.length} file${results.length === 1 ? '' : 's'}` : ''}
          </span>
        </div>
      </div>
    </div>
  )
}
