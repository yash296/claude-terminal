import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../state/AppContext'
import { Icon } from './Icon'

function relTime(ts: number): string {
  const diff = Date.now() - ts
  if (diff < 60_000) return 'just now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`
  return new Date(ts).toLocaleString()
}

export function Checkpoints() {
  const {
    projectRoot, checkpoints, refreshCheckpoints, createCheckpoint,
    restoreCheckpoint, deleteCheckpoint, logEvent
  } = useApp()
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => { if (projectRoot) void refreshCheckpoints() }, [projectRoot, refreshCheckpoints])

  const create = useCallback(async () => {
    setSaving(true)
    const cp = await createCheckpoint(name.trim())
    setSaving(false)
    setName('')
    if (cp) logEvent('checkpoint', `Checkpoint: ${cp.name}`, { meta: { id: cp.id, branch: cp.branch, commit: cp.commit } })
  }, [name, createCheckpoint, logEvent])

  if (!projectRoot) {
    return <div className="px-4 py-6 text-[12px] text-fgDim">Open a project to manage checkpoints.</div>
  }

  return (
    <div className="h-full flex flex-col">
      <div className="px-2.5 py-2 border-b border-border flex gap-2 bg-panel">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Checkpoint name (optional)"
          className="bg-surface border border-border rounded-md px-2.5 py-1.5 text-[12px] flex-1 outline-none focus:border-accent transition-colors placeholder:text-fgDim"
          onKeyDown={(e) => { if (e.key === 'Enter') void create() }}
        />
        <button
          onClick={create}
          disabled={saving}
          className="text-[12px] bg-accent hover:brightness-110 text-panel font-medium px-3 py-1 rounded-md disabled:opacity-50 transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-soft"
        >
          {saving ? (
            <span className="inline-block w-2 h-2 rounded-full bg-panel/60 animate-pulse" />
          ) : (
            <Icon name="bookmark" size={11} strokeWidth={2} />
          )}
          Save
        </button>
      </div>
      <div className="flex-1 overflow-y-auto">
        {checkpoints.length === 0 && (
          <div className="px-4 py-6 text-[12px] text-fgDim text-center">
            <Icon name="bookmark" size={20} className="mx-auto mb-2 text-fgDim/60" />
            No checkpoints saved yet.
          </div>
        )}
        {checkpoints.map((cp) => (
          <div key={cp.id} className="border-b border-border/40 px-2.5 py-2 text-[12px] hover:bg-hover/40 row-quiet">
            <div className="flex items-center gap-2">
              <Icon name="bookmark" size={11} className="text-warn shrink-0" />
              <span className="text-fg truncate flex-1 font-medium" title={cp.name}>{cp.name}</span>
              <span className="text-fgDim text-[10.5px] whitespace-nowrap tabular-nums">{relTime(cp.ts)}</span>
            </div>
            <div className="text-[11px] text-fgDim mt-1 pl-[18px] truncate flex items-center gap-1.5 flex-wrap">
              {cp.branch ? (
                <span className="inline-flex items-center gap-1">
                  <Icon name="gitBranch" size={10} />
                  <span className="font-mono">{cp.branch}</span>
                </span>
              ) : '(no branch)'}
              {cp.commit && <span>· <span className="font-mono">{cp.commit.slice(0, 7)}</span></span>}
              <span>·</span>
              <span>{cp.openFiles.length} tab{cp.openFiles.length === 1 ? '' : 's'}</span>
              {cp.stagedSnapshot.length > 0 && (
                <span>· {cp.stagedSnapshot.length} staged</span>
              )}
            </div>
            <div className="flex items-center gap-3 mt-1.5 pl-[18px] text-[11px]">
              <button onClick={() => restoreCheckpoint(cp.id)} className="text-accent hover:underline cursor-pointer">
                Restore
              </button>
              <button onClick={() => restoreCheckpoint(cp.id, { contextOnly: true })} className="text-accent hover:underline cursor-pointer">
                Staged only
              </button>
              <button
                onClick={() => deleteCheckpoint(cp.id)}
                className="text-danger hover:underline ml-auto inline-flex items-center gap-0.5 cursor-pointer"
              >
                <Icon name="trash" size={10} />
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
