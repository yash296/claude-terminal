import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../state/AppContext'
import { analyzePaste, type ExtractedRef } from '../lib/smartPaste'

interface Suggestion {
  text: string
  refs: ExtractedRef[]
  summary: string
  ts: number
}

export function SmartPaste() {
  const { projectRoot, addStaged, logEvent, openFile } = useApp()
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null)
  const [resolved, setResolved] = useState<Map<string, string>>(new Map())

  // Listen for paste anywhere. (DropZone already handles image pastes; this is
  // for text pastes that contain error-like content.)
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      if (!projectRoot || !e.clipboardData) return
      // Skip image pastes (DropZone handles those).
      const hasFile = Array.from(e.clipboardData.items).some(
        (it) => it.kind === 'file' && it.type.startsWith('image/')
      )
      if (hasFile) return
      const text = e.clipboardData.getData('text/plain')
      if (!text || text.length < 40) return    // not worth analyzing
      const a = analyzePaste(text, projectRoot)
      if (!a.isError && a.refs.length === 0) return
      setSuggestion({ text, refs: a.refs, summary: a.summary, ts: Date.now() })
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [projectRoot])

  // Resolve relative refs to absolute paths via the file index when shown.
  useEffect(() => {
    if (!suggestion || !projectRoot) return
    void window.api.fileIndex.build(projectRoot).then((files) => {
      const map = new Map<string, string>()
      for (const ref of suggestion.refs) {
        // Try exact relative match first.
        const exact = files.find((f) => f.rel === ref.rel)
        if (exact) { map.set(ref.rel, exact.path); continue }
        // Match by basename, prefer paths that contain the original rel.
        const base = ref.rel.split('/').pop() ?? ref.rel
        const byBase = files.filter((f) => f.rel.endsWith('/' + base) || f.rel === base)
        if (byBase.length === 1) { map.set(ref.rel, byBase[0].path); continue }
        const containing = byBase.find((f) => f.rel.includes(ref.rel))
        if (containing) map.set(ref.rel, containing.path)
      }
      setResolved(map)
    })
  }, [suggestion, projectRoot])

  const stageEverything = useCallback(() => {
    if (!suggestion || !projectRoot) return
    const lines: string[] = []
    if (suggestion.summary) {
      lines.push(`Error: ${suggestion.summary}`)
      lines.push('')
    }
    lines.push('```')
    lines.push(suggestion.text.slice(0, 4000))
    lines.push('```')
    if (suggestion.refs.length > 0) {
      lines.push('')
      lines.push('Probable source files:')
      for (const r of suggestion.refs) {
        const rel = resolved.get(r.rel) ? r.rel : r.rel
        lines.push(`@${rel}${r.line ? `:${r.line}` : ''}`)
      }
    }
    const payload = lines.join('\n')
    const label = suggestion.summary || `paste (${suggestion.refs.length} refs)`
    addStaged({ kind: 'text', label: label.slice(0, 60), payload })
    logEvent('paste', `Smart paste: ${label.slice(0, 80)}`, {
      payload: suggestion.text,
      files: Array.from(resolved.values())
    })
    setSuggestion(null)
  }, [suggestion, projectRoot, resolved, addStaged, logEvent])

  const stageRef = useCallback((ref: ExtractedRef) => {
    const rel = ref.rel
    addStaged({
      kind: 'text',
      label: rel,
      payload: `@${rel}${ref.line ? `:${ref.line}` : ''}`,
      filePath: resolved.get(rel)
    })
  }, [addStaged, resolved])

  const dismiss = useCallback(() => setSuggestion(null), [])

  if (!suggestion) return null

  return (
    <div className="fixed bottom-4 right-4 z-[150] w-[360px] max-w-[80vw] bg-panel border border-accent/40 rounded-lg shadow-2xl flex flex-col overflow-hidden">
      <div className="px-3 py-1.5 border-b border-border flex items-center text-xs">
        <span className="text-amber-300 mr-2">⚠</span>
        <span className="text-zinc-200 font-medium">Looks like an error</span>
        <button onClick={dismiss} className="ml-auto text-zinc-500 hover:text-white">×</button>
      </div>
      {suggestion.summary && (
        <div className="px-3 py-1.5 text-[11px] text-zinc-300 border-b border-border/40 truncate" title={suggestion.summary}>
          {suggestion.summary}
        </div>
      )}
      <div className="max-h-[220px] overflow-y-auto">
        {suggestion.refs.length === 0 ? (
          <div className="px-3 py-2 text-[11px] text-zinc-500">No source files extracted.</div>
        ) : (
          suggestion.refs.map((r, i) => {
            const abs = resolved.get(r.rel)
            return (
              <div key={i} className="px-3 py-1 text-[11px] flex items-center gap-2 border-b border-border/30">
                <span className="truncate flex-1" title={r.rel}>
                  {abs ? '✓ ' : '? '}{r.rel}{r.line ? `:${r.line}` : ''}
                </span>
                {abs && (
                  <button onClick={() => openFile(abs)} className="text-zinc-400 hover:text-white">open</button>
                )}
                <button onClick={() => stageRef(r)} className="text-accent hover:underline">stage</button>
              </div>
            )
          })
        )}
      </div>
      <div className="px-3 py-1.5 border-t border-border flex gap-2 text-[11px]">
        <button onClick={stageEverything} className="bg-accent hover:bg-sky-500 text-white px-2 py-1 rounded">
          Stage error + {suggestion.refs.length} ref{suggestion.refs.length === 1 ? '' : 's'}
        </button>
        <button onClick={dismiss} className="text-zinc-400 hover:text-white px-2 py-1">Dismiss</button>
      </div>
    </div>
  )
}
