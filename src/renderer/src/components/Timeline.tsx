import { useCallback, useMemo, useState } from 'react'
import { useApp } from '../state/AppContext'
import type { SessionEvent } from '../../../shared/types'
import { Icon } from './Icon'

function relTime(ts: number): string {
  const diff = Date.now() - ts
  if (diff < 60_000) return 'just now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`
  return new Date(ts).toLocaleDateString()
}

type IconName = Parameters<typeof Icon>[0]['name']

const KIND_ICON: Record<string, { icon: IconName; color: string }> = {
  send:       { icon: 'send',           color: 'text-accent' },
  open:       { icon: 'file',           color: 'text-info' },
  reference:  { icon: 'code',           color: 'text-fgMuted' },
  image:      { icon: 'image',          color: 'text-info' },
  paste:      { icon: 'alertTriangle',  color: 'text-warn' },
  checkpoint: { icon: 'bookmark',       color: 'text-success' }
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
    return <div className="px-4 py-6 text-[12px] text-fgDim">Open a project to view its timeline.</div>
  }

  return (
    <div className="h-full flex flex-col">
      <div className="px-2.5 py-2 border-b border-border flex items-center gap-2 bg-panel">
        <div className="relative flex-1">
          <Icon name="search" size={11} className="absolute left-2 top-1/2 -translate-y-1/2 text-fgDim pointer-events-none" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search prompts, files…"
            className="bg-surface border border-border rounded-md pl-7 pr-2 py-1.5 text-[12px] w-full outline-none focus:border-accent transition-colors placeholder:text-fgDim"
          />
        </div>
        <button
          onClick={clearAll}
          title="Clear timeline"
          className="text-[11px] text-fgDim hover:text-fg px-1.5 py-1 rounded hover:bg-hover transition-colors cursor-pointer"
        >
          Clear
        </button>
      </div>
      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 && (
          <div className="px-4 py-6 text-[12px] text-fgDim text-center">
            {events.length === 0 ? 'No events yet — send something to the terminal.' : 'No matches.'}
          </div>
        )}
        {filtered.map((e) => {
          const isOpen = expanded.has(e.id)
          const meta = KIND_ICON[e.kind] ?? { icon: 'dot' as IconName, color: 'text-fgDim' }
          return (
            <div key={e.id} className="border-b border-border/60 px-2.5 py-2 text-[12px] hover:bg-hover/40 row-quiet">
              <div className="flex items-start gap-2">
                <span className={`mt-0.5 ${meta.color}`}>
                  <Icon name={meta.icon} size={12} />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-fg truncate flex-1" title={e.summary}>{e.summary}</span>
                    <span className="text-fgDim text-[10.5px] whitespace-nowrap tabular-nums">{relTime(e.ts)}</span>
                  </div>
                  {e.branch && (
                    <div className="text-[11px] text-fgDim mt-0.5 flex items-center gap-1">
                      <Icon name="gitBranch" size={10} />
                      <span className="font-mono">{e.branch}</span>
                    </div>
                  )}
                  {e.files && e.files.length > 0 && (
                    <div className="text-[11px] text-fgMuted mt-0.5 truncate">
                      {e.files.slice(0, 3).map((f) => f.split('/').pop()).join(', ')}
                      {e.files.length > 3 && <span className="text-fgDim"> +{e.files.length - 3}</span>}
                    </div>
                  )}
                  {e.payload && (
                    <>
                      <button
                        onClick={() => toggle(e.id)}
                        className="text-[11px] text-fgDim hover:text-fg mt-1 cursor-pointer"
                      >
                        {isOpen ? 'Hide' : 'Show'} payload
                      </button>
                      {isOpen && (
                        <pre className="mt-1 px-2 py-1.5 bg-base border border-border rounded-md text-[11px] whitespace-pre-wrap text-fgMuted max-h-40 overflow-auto font-mono allow-select">
                          {e.payload}
                        </pre>
                      )}
                    </>
                  )}
                  <div className="flex gap-3 mt-1.5">
                    <button onClick={() => replay(e, 'send')} className="text-[11px] text-accent hover:underline cursor-pointer">
                      Replay → terminal
                    </button>
                    <button onClick={() => replay(e, 'stage')} className="text-[11px] text-accent hover:underline cursor-pointer">
                      Stage
                    </button>
                    <button
                      onClick={() => createCheckpoint(`Fork: ${e.summary.slice(0, 40)}`)}
                      title="Save a checkpoint anchored to this event"
                      className="text-[11px] text-accent hover:underline cursor-pointer"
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
