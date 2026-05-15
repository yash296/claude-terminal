import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../state/AppContext'
import { analyzePaste, type ExtractedRef } from '../lib/smartPaste'
import { Icon } from './Icon'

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

  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      if (!projectRoot || !e.clipboardData) return
      const hasFile = Array.from(e.clipboardData.items).some(
        (it) => it.kind === 'file' && it.type.startsWith('image/')
      )
      if (hasFile) return
      const text = e.clipboardData.getData('text/plain')
      if (!text || text.length < 40) return
      const a = analyzePaste(text, projectRoot)
      if (!a.isError && a.refs.length === 0) return
      setSuggestion({ text, refs: a.refs, summary: a.summary, ts: Date.now() })
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [projectRoot])

  useEffect(() => {
    if (!suggestion || !projectRoot) return
    void window.api.fileIndex.build(projectRoot).then((files) => {
      const map = new Map<string, string>()
      for (const ref of suggestion.refs) {
        const exact = files.find((f) => f.rel === ref.rel)
        if (exact) { map.set(ref.rel, exact.path); continue }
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
    <div className="fixed bottom-4 right-4 z-[150] w-[380px] max-w-[85vw] bg-panelAlt border border-borderSoft rounded-xl shadow-pop flex flex-col overflow-hidden">
      <div className="px-3 py-2 border-b border-border flex items-center gap-2 text-[12px] bg-panel">
        <span className="text-warn">
          <Icon name="alertTriangle" size={13} />
        </span>
        <span className="text-fg font-medium">Looks like an error</span>
        <button
          onClick={dismiss}
          className="ml-auto text-fgDim hover:text-fg p-1 rounded hover:bg-hover transition-colors cursor-pointer"
          aria-label="Dismiss"
        >
          <Icon name="x" size={11} strokeWidth={2.2} />
        </button>
      </div>
      {suggestion.summary && (
        <div className="px-3 py-2 text-[12px] text-fgMuted border-b border-border/40 truncate" title={suggestion.summary}>
          {suggestion.summary}
        </div>
      )}
      <div className="max-h-[220px] overflow-y-auto">
        {suggestion.refs.length === 0 ? (
          <div className="px-3 py-3 text-[11.5px] text-fgDim">No source files extracted.</div>
        ) : (
          suggestion.refs.map((r, i) => {
            const abs = resolved.get(r.rel)
            return (
              <div key={i} className="px-3 py-1.5 text-[11.5px] flex items-center gap-2 border-b border-border/30 hover:bg-hover/40 row-quiet">
                {abs ? (
                  <Icon name="check" size={11} className="text-success shrink-0" />
                ) : (
                  <Icon name="file" size={11} className="text-fgDim shrink-0" />
                )}
                <span className="truncate flex-1 text-fg font-mono" title={r.rel}>
                  {r.rel}{r.line ? `:${r.line}` : ''}
                </span>
                {abs && (
                  <button onClick={() => openFile(abs)} className="text-fgDim hover:text-fg cursor-pointer">open</button>
                )}
                <button onClick={() => stageRef(r)} className="text-accent hover:underline cursor-pointer">stage</button>
              </div>
            )
          })
        )}
      </div>
      <div className="px-3 py-2 border-t border-border flex gap-2 text-[11.5px] bg-panel">
        <button
          onClick={stageEverything}
          className="bg-accent hover:brightness-110 text-panel font-medium px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-soft"
        >
          <Icon name="send" size={11} strokeWidth={2} />
          Stage error
          {suggestion.refs.length > 0 && (
            <span className="bg-panel/30 rounded px-1 tabular-nums">+{suggestion.refs.length}</span>
          )}
        </button>
        <button
          onClick={dismiss}
          className="text-fgMuted hover:text-fg hover:bg-hover px-3 py-1.5 rounded-md transition-colors cursor-pointer"
        >
          Dismiss
        </button>
      </div>
    </div>
  )
}
