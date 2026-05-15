import { useMemo, useState } from 'react'
import { useApp } from '../state/AppContext'
import { Icon } from './Icon'

type Filter = 'all' | 'modified' | 'session'

function relTime(ts: number): string {
  const diff = Date.now() - ts
  if (diff < 60_000) return 'now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h`
  return `${Math.floor(diff / 86_400_000)}d`
}

const FILTER_LABEL: Record<Filter, string> = {
  all: 'All',
  modified: 'Modified',
  session: 'Recent'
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
      const start = Date.now() - 60 * 60_000
      list = list.filter((e) => e.lastTouchedTs >= start)
    }
    const now = Date.now()
    list.sort((a, b) => {
      const decayA = Math.exp(-(now - a.lastTouchedTs) / (1000 * 60 * 30))
      const decayB = Math.exp(-(now - b.lastTouchedTs) / (1000 * 60 * 30))
      return (b.hits * decayB) - (a.hits * decayA)
    })
    return list.slice(0, 50)
  }, [workingSet, filter, modifiedSet, projectRoot])

  if (!projectRoot) {
    return <div className="px-4 py-6 text-[12px] text-fgDim">Open a project to see its active surface area.</div>
  }

  return (
    <div className="h-full flex flex-col">
      {/* Branch + status */}
      {git && git.isRepo && (
        <div className="px-3 py-2 border-b border-border text-[12px] flex items-center gap-2 bg-panel">
          <Icon name="gitBranch" size={12} className="text-fgMuted shrink-0" />
          <span className="text-fg font-mono truncate" title={git.branch ?? '(detached)'}>
            {git.branch ?? '(detached)'}
          </span>
          {git.ahead > 0 && (
            <span className="text-success text-[11px] inline-flex items-center gap-0.5">
              <Icon name="arrowUp" size={10} strokeWidth={2.2} />
              {git.ahead}
            </span>
          )}
          {git.behind > 0 && (
            <span className="text-warn text-[11px] inline-flex items-center gap-0.5">
              <Icon name="arrowDown" size={10} strokeWidth={2.2} />
              {git.behind}
            </span>
          )}
          <span className="ml-auto text-fgDim text-[11px] tabular-nums">{git.files.length} changed</span>
          <button
            onClick={() => { void refreshGit(); refreshWorkingSet() }}
            title="Refresh"
            className="text-fgDim hover:text-fg p-1 rounded hover:bg-hover transition-colors cursor-pointer"
          >
            <Icon name="refresh" size={11} />
          </button>
        </div>
      )}
      {(!git || !git.isRepo) && (
        <div className="px-3 py-2 border-b border-border text-[11.5px] text-fgDim">Not a git repository.</div>
      )}

      {/* Filter pills */}
      <div className="px-2 py-1.5 border-b border-border flex gap-1 bg-panel">
        {(['all', 'modified', 'session'] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer ${
              filter === f
                ? 'bg-accentSoft text-accent border border-accent/40'
                : 'text-fgDim hover:text-fg hover:bg-hover border border-transparent'
            }`}
          >
            {FILTER_LABEL[f]}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {items.length === 0 && (
          <div className="px-4 py-6 text-[12px] text-fgDim text-center">
            No files {filter !== 'all' ? `(filter: ${FILTER_LABEL[filter].toLowerCase()})` : 'tracked yet'}.
          </div>
        )}
        {items.map((entry) => {
          const rel = projectRoot && entry.path.startsWith(projectRoot + '/')
            ? entry.path.slice(projectRoot.length + 1)
            : entry.path
          const modified = modifiedSet.has(entry.path)
          const isHot = entry.hits >= 4
          return (
            <div key={entry.path} className="group px-2.5 py-1.5 text-[12px] border-b border-border/40 hover:bg-hover/40 row-quiet">
              <div className="flex items-center gap-1.5">
                {isHot ? (
                  <Icon name="flame" size={11} className="text-warn shrink-0" />
                ) : (
                  <Icon name="file" size={11} className="text-fgDim shrink-0" />
                )}
                <span
                  onClick={() => openFile(entry.path)}
                  className="truncate flex-1 cursor-pointer text-fg hover:text-accent transition-colors"
                  title={rel}
                >
                  {rel}
                </span>
                {modified && (
                  <span title="Modified" className="text-warn text-[10px] inline-flex items-center">
                    <Icon name="dot" size={10} />
                  </span>
                )}
                <span className="text-fgDim text-[10.5px] tabular-nums shrink-0">
                  {entry.hits}× · {relTime(entry.lastTouchedTs)}
                </span>
              </div>
              <div className="opacity-0 group-hover:opacity-100 flex items-center gap-2 mt-1 text-[10.5px] transition-opacity pl-5">
                <button
                  onClick={() => addStaged({ kind: 'text', label: rel, payload: `@${rel}`, filePath: entry.path })}
                  className="text-accent hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <Icon name="at" size={10} />
                  mention
                </button>
                <span className="text-fgDim">·</span>
                <span className="text-fgDim">{entry.source.join(', ')}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
