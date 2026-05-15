import { useCallback, useMemo, useState } from 'react'
import { useApp } from '../state/AppContext'
import type { SessionEvent } from '../../../shared/types'

function relTime(ts: number): string {
  const diff = Date.now() - ts
  if (diff < 60_000) return 'just now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`
  return new Date(ts).toLocaleDateString()
}

const KIND_ICON: Record<string, string> = {
  send: '▶', open: '◧', reference: '⧉', image: '🖼', paste: '⚠', checkpoint: '★'
}

export function Timeline() {
  const { events, projectRoot, refreshEvents, sendToTerminalRef, addStaged, logEvent, createCheckpoint } = useApp()
  const [q, setQ] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    const list = [...events].reverse()
    if (!term) return list
    return list.filter((e) =>
      e.summary.toLowerCase().includes(term) ||
      (e.payload ?? '').toLowerCase().includes(term) ||
      (e.files ?? []).some((f) => f.toLowerCase().includes(term))
    )
  }, [events, q])

  const replay = useCallback((ev: SessionEvent, mode: 'send' | 'stage') => {
    const text = ev.payload ?? ev.summary
    if (!text) return
    if (mode === 'send') {
      const send = sendToTerminalRef.current
      if (send) {
        send(text + '\n')
        logEvent('send', `Replay: ${ev.summary}`, { payload: text, meta: { replayOf: ev.id } })
      }
    } else {
      addStaged({ kind: 'text', label: `Replay: ${ev.summary}`.slice(0, 80), payload: text })
    }
  }, [sendToTerminalRef, addStaged, logEvent])

  const clearAll = useCallback(async () => {
    if (!projectRoot) return
    if (!confirm('Clear all timeline events for this project?')) return
    await window.api.session.clear(projectRoot)
    refreshEvents()
  }, [projectRoot, refreshEvents])

  const toggle = (id: string) => setExpanded((prev) => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })

  if (!projectRoot) {
    return <div className="px-3 py-4 text-xs text-zinc-500">Open a project to view its timeline.</div>
  }

  return (
    <div className="h-full flex flex-col">
      <div className="px-2 py-1.5 border-b border-border flex items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search prompts, files…"
          className="bg-panel border border-border rounded px-2 py-1 text-xs flex-1 outline-none focus:border-accent"
        />
        <button onClick={clearAll} title="Clear timeline" className="text-[10px] text-zinc-400 hover:text-white">Clear</button>
      </div>
      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 && (
          <div className="px-3 py-4 text-xs text-zinc-500">
            {events.length === 0 ? 'No events yet. Send something to the terminal.' : 'No matches.'}
          </div>
        )}
        {filtered.map((e) => {
          const isOpen = expanded.has(e.id)
          return (
            <div key={e.id} className="border-b border-border/40 px-2 py-1.5 text-xs hover:bg-zinc-700/20">
              <div className="flex items-start gap-2">
                <span className="opacity-60 mt-0.5">{KIND_ICON[e.kind] ?? '•'}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-zinc-200 truncate flex-1" title={e.summary}>{e.summary}</span>
                    <span className="text-zinc-500 text-[10px] whitespace-nowrap">{relTime(e.ts)}</span>
                  </div>
                  {e.branch && (
                    <div className="text-[10px] text-zinc-500 mt-0.5">branch: {e.branch}</div>
                  )}
                  {e.files && e.files.length > 0 && (
                    <div className="text-[10px] text-zinc-400 mt-0.5 truncate">
                      {e.files.slice(0, 3).map((f) => f.split('/').pop()).join(', ')}
                      {e.files.length > 3 && ` +${e.files.length - 3}`}
                    </div>
                  )}
                  {e.payload && (
                    <>
                      <button
                        onClick={() => toggle(e.id)}
                        className="text-[10px] text-zinc-500 hover:text-zinc-200 mt-0.5"
                      >
                        {isOpen ? 'Hide' : 'Show'} payload
                      </button>
                      {isOpen && (
                        <pre className="mt-1 px-1.5 py-1 bg-panel/60 border border-border/50 rounded text-[10px] whitespace-pre-wrap text-zinc-300 max-h-40 overflow-auto">
                          {e.payload}
                        </pre>
                      )}
                    </>
                  )}
                  <div className="flex gap-2 mt-1">
                    <button onClick={() => replay(e, 'send')} className="text-[10px] text-accent hover:underline">
                      Replay → terminal
                    </button>
                    <button onClick={() => replay(e, 'stage')} className="text-[10px] text-accent hover:underline">
                      Stage
                    </button>
                    <button
                      onClick={() => createCheckpoint(`Fork: ${e.summary.slice(0, 40)}`)}
                      title="Save a checkpoint anchored to this event"
                      className="text-[10px] text-accent hover:underline"
                    >
                      Fork here
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
