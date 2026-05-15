import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../state/AppContext'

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
    return <div className="px-3 py-4 text-xs text-zinc-500">Open a project to manage checkpoints.</div>
  }

  return (
    <div className="h-full flex flex-col">
      <div className="px-2 py-1.5 border-b border-border flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Checkpoint name (optional)"
          className="bg-panel border border-border rounded px-2 py-1 text-xs flex-1 outline-none focus:border-accent"
          onKeyDown={(e) => { if (e.key === 'Enter') void create() }}
        />
        <button
          onClick={create}
          disabled={saving}
          className="text-xs bg-accent hover:bg-sky-500 text-white px-2 py-0.5 rounded disabled:opacity-50"
        >
          {saving ? '…' : 'Save'}
        </button>
      </div>
      <div className="flex-1 overflow-y-auto">
        {checkpoints.length === 0 && (
          <div className="px-3 py-4 text-xs text-zinc-500">No checkpoints saved yet.</div>
        )}
        {checkpoints.map((cp) => (
          <div key={cp.id} className="border-b border-border/40 px-2 py-1.5 text-xs hover:bg-zinc-700/20">
            <div className="flex items-center gap-2">
              <span className="text-zinc-200 truncate flex-1" title={cp.name}>★ {cp.name}</span>
              <span className="text-zinc-500 text-[10px]">{relTime(cp.ts)}</span>
            </div>
            <div className="text-[10px] text-zinc-500 mt-0.5 truncate">
              {cp.branch ? `⎇ ${cp.branch}` : '(no branch)'}
              {cp.commit && ` · ${cp.commit.slice(0, 7)}`}
              {' · '}
              {cp.openFiles.length} tab{cp.openFiles.length === 1 ? '' : 's'}
              {cp.stagedSnapshot.length > 0 && ` · ${cp.stagedSnapshot.length} staged`}
            </div>
            <div className="flex gap-2 mt-1 text-[10px]">
              <button onClick={() => restoreCheckpoint(cp.id)} className="text-accent hover:underline">Restore</button>
              <button onClick={() => restoreCheckpoint(cp.id, { contextOnly: true })} className="text-accent hover:underline">Restore (staged only)</button>
              <button onClick={() => deleteCheckpoint(cp.id)} className="text-rose-400 hover:underline ml-auto">Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
