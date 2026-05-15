import { useMemo, useState } from 'react'
import { useApp } from '../state/AppContext'

type Filter = 'all' | 'modified' | 'session'

function relTime(ts: number): string {
  const diff = Date.now() - ts
  if (diff < 60_000) return 'now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h`
  return `${Math.floor(diff / 86_400_000)}d`
}

export function WorkingSet() {
  const { projectRoot, workingSet, git, openFile, addStaged, refreshGit, refreshWorkingSet } = useApp()
  const [filter, setFilter] = useState<Filter>('all')

  const modifiedSet = useMemo(() => {
    if (!git) return new Set<string>()
    return new Set(git.files.map((f) => projectRoot ? `${projectRoot}/${f.path}` : f.path))
  }, [git, projectRoot])

  const items = useMemo(() => {
    if (!projectRoot) return []
    let list = [...workingSet]
    if (filter === 'modified') {
      list = list.filter((e) => modifiedSet.has(e.path))
    } else if (filter === 'session') {
      const start = Date.now() - 60 * 60_000   // last hour considered "session"
      list = list.filter((e) => e.lastTouchedTs >= start)
    }
    // Hot module score: hits * recency_decay.
    const now = Date.now()
    list.sort((a, b) => {
      const decayA = Math.exp(-(now - a.lastTouchedTs) / (1000 * 60 * 30))
      const decayB = Math.exp(-(now - b.lastTouchedTs) / (1000 * 60 * 30))
      return (b.hits * decayB) - (a.hits * decayA)
    })
    return list.slice(0, 50)
  }, [workingSet, filter, modifiedSet, projectRoot])

  if (!projectRoot) {
    return <div className="px-3 py-4 text-xs text-zinc-500">Open a project to see its active surface area.</div>
  }

  return (
    <div className="h-full flex flex-col">
      {/* Branch + status */}
      {git && git.isRepo && (
        <div className="px-2 py-1.5 border-b border-border text-[11px] flex items-center gap-2">
          <span className="text-zinc-300 font-mono truncate">⎇ {git.branch ?? '(detached)'}</span>
          {git.ahead > 0 && <span className="text-emerald-400">↑{git.ahead}</span>}
          {git.behind > 0 && <span className="text-amber-400">↓{git.behind}</span>}
          <span className="ml-auto text-zinc-500">{git.files.length} changed</span>
          <button onClick={() => { void refreshGit(); refreshWorkingSet() }} title="Refresh" className="text-zinc-400 hover:text-white">↻</button>
        </div>
      )}
      {(!git || !git.isRepo) && (
        <div className="px-2 py-1.5 border-b border-border text-[11px] text-zinc-500">Not a git repository.</div>
      )}

      {/* Filter pills */}
      <div className="px-2 py-1.5 border-b border-border flex gap-1 text-[10px]">
        {(['all', 'modified', 'session'] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-2 py-0.5 rounded ${filter === f ? 'bg-accent/30 text-white' : 'text-zinc-400 hover:text-white'}`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {items.length === 0 && (
          <div className="px-3 py-4 text-xs text-zinc-500">
            No files {filter !== 'all' ? `(filter: ${filter})` : 'tracked yet'}.
          </div>
        )}
        {items.map((entry) => {
          const rel = projectRoot && entry.path.startsWith(projectRoot + '/')
            ? entry.path.slice(projectRoot.length + 1)
            : entry.path
          const modified = modifiedSet.has(entry.path)
          const isHot = entry.hits >= 4
          return (
            <div key={entry.path} className="group px-2 py-1 text-xs border-b border-border/30 hover:bg-zinc-700/20">
              <div className="flex items-center gap-1">
                <span
                  onClick={() => openFile(entry.path)}
                  className="truncate flex-1 cursor-pointer text-zinc-200 hover:text-white"
                  title={rel}
                >
                  {isHot && <span className="text-orange-400 mr-1" title="Hot module">●</span>}
                  {rel}
                </span>
                {modified && <span className="text-amber-400 text-[10px]">●M</span>}
                <span className="text-zinc-500 text-[10px]">{entry.hits}× · {relTime(entry.lastTouchedTs)}</span>
              </div>
              <div className="opacity-0 group-hover:opacity-100 flex gap-2 mt-0.5 text-[10px]">
                <button onClick={() => addStaged({ kind: 'text', label: rel, payload: `@${rel}`, filePath: entry.path })} className="text-accent hover:underline">@mention</button>
                <span className="text-zinc-500">· {entry.source.join(', ')}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
