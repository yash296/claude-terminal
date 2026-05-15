import { useCallback, useEffect, useMemo, useState } from 'react'
import { DiffEditor } from '@monaco-editor/react'
import { useApp } from '../state/AppContext'
import type { GitFileDiff, GitStatusEntry } from '../../../shared/types'
import { languageFromPath } from '../lib/refs'

function statusLabel(e: GitStatusEntry): { label: string; color: string } {
  const xy = (e.index === ' ' ? '_' : e.index) + (e.worktree === ' ' ? '_' : e.worktree)
  if (e.index === '?' && e.worktree === '?') return { label: 'untracked', color: 'text-zinc-400' }
  if (e.index === 'A' || e.worktree === 'A') return { label: 'added', color: 'text-emerald-400' }
  if (e.index === 'D' || e.worktree === 'D') return { label: 'deleted', color: 'text-rose-400' }
  if (e.index === 'M' || e.worktree === 'M') return { label: 'modified', color: 'text-amber-400' }
  if (e.index === 'R' || e.worktree === 'R') return { label: 'renamed', color: 'text-sky-400' }
  return { label: xy, color: 'text-zinc-400' }
}

interface SelectedFile {
  path: string
  staged: boolean
}

export function DiffPanel() {
  const { projectRoot, git, refreshGit, addStaged, openFile, logEvent } = useApp()
  const [selected, setSelected] = useState<SelectedFile | null>(null)
  const [diff, setDiff] = useState<GitFileDiff | null>(null)
  const [loadingDiff, setLoadingDiff] = useState(false)

  const grouped = useMemo(() => {
    if (!git) return { staged: [] as GitStatusEntry[], unstaged: [] as GitStatusEntry[], untracked: [] as GitStatusEntry[] }
    const staged: GitStatusEntry[] = []
    const unstaged: GitStatusEntry[] = []
    const untracked: GitStatusEntry[] = []
    for (const f of git.files) {
      if (f.index === '?' && f.worktree === '?') untracked.push(f)
      else {
        if (f.index !== ' ' && f.index !== '?') staged.push(f)
        if (f.worktree !== ' ' && f.worktree !== '?') unstaged.push(f)
      }
    }
    return { staged, unstaged, untracked }
  }, [git])

  // Load diff for selection.
  useEffect(() => {
    if (!projectRoot || !selected) { setDiff(null); return }
    setLoadingDiff(true)
    void window.api.git.diff(projectRoot, selected.path, selected.staged)
      .then((d) => setDiff(d))
      .finally(() => setLoadingDiff(false))
  }, [projectRoot, selected])

  // Auto-pick first changed file when status updates.
  useEffect(() => {
    if (selected) return
    if (!git) return
    const first = grouped.unstaged[0] ?? grouped.staged[0] ?? grouped.untracked[0]
    if (first) {
      const staged = grouped.unstaged.includes(first) ? false : true
      setSelected({ path: first.path, staged })
    }
  }, [git, grouped, selected])

  const copyPatch = useCallback(() => {
    if (!diff?.patch) return
    void navigator.clipboard.writeText(diff.patch)
  }, [diff])

  const stageReference = useCallback(() => {
    if (!diff || !projectRoot) return
    const payload = `Reviewing diff for ${diff.path} (${diff.staged ? 'staged' : 'unstaged'}):\n\`\`\`diff\n${diff.patch.slice(0, 8000)}\n\`\`\``
    addStaged({ kind: 'text', label: `diff ${diff.path}`, payload, filePath: `${projectRoot}/${diff.path}` })
    logEvent('reference', `Diff: ${diff.path}`, { files: [`${projectRoot}/${diff.path}`] })
  }, [diff, projectRoot, addStaged, logEvent])

  const stageEntry = useCallback(async () => {
    if (!projectRoot || !selected) return
    const res = await window.api.git.stage(projectRoot, selected.path)
    if (!res.ok && res.error) alert(res.error)
    await refreshGit()
  }, [projectRoot, selected, refreshGit])

  const discardEntry = useCallback(async () => {
    if (!projectRoot || !selected) return
    if (!confirm(`Discard ${selected.staged ? 'staged' : 'unstaged'} changes to ${selected.path}?`)) return
    const res = await window.api.git.discard(projectRoot, selected.path, selected.staged)
    if (!res.ok && res.error) alert(res.error)
    await refreshGit()
  }, [projectRoot, selected, refreshGit])

  if (!projectRoot) {
    return <div className="px-3 py-4 text-xs text-zinc-500">Open a project to view its diff.</div>
  }
  if (!git || !git.isRepo) {
    return <div className="px-3 py-4 text-xs text-zinc-500">Not a git repository.</div>
  }

  const renderGroup = (title: string, files: GitStatusEntry[], staged: boolean) => {
    if (files.length === 0) return null
    return (
      <div className="mb-1">
        <div className="px-2 py-1 text-[10px] uppercase tracking-wider text-zinc-500">{title}</div>
        {files.map((f) => {
          const s = statusLabel(f)
          const isSel = selected?.path === f.path && selected.staged === staged
          return (
            <div
              key={`${staged ? 's' : 'u'}:${f.path}`}
              onClick={() => setSelected({ path: f.path, staged })}
              className={`px-2 py-1 text-xs cursor-pointer flex items-center gap-2 hover:bg-zinc-700/30 ${isSel ? 'bg-accent/20' : ''}`}
            >
              <span className={`text-[10px] font-mono w-6 ${s.color}`}>{s.label.slice(0, 3).toUpperCase()}</span>
              <span className="truncate flex-1" title={f.path}>{f.path}</span>
              <button
                onClick={(e) => { e.stopPropagation(); openFile(`${projectRoot}/${f.path}`) }}
                title="Open file"
                className="text-zinc-500 hover:text-white text-[10px]"
              >↗</button>
            </div>
          )
        })}
      </div>
    )
  }

  const language = diff ? languageFromPath(diff.path) : 'plaintext'

  return (
    <div className="h-full flex flex-col">
      <div className="px-2 py-1.5 border-b border-border flex items-center gap-2 text-[11px]">
        <span className="font-mono text-zinc-300">⎇ {git.branch ?? '(detached)'}</span>
        <span className="text-zinc-500">·</span>
        <span className="text-zinc-400">{git.files.length} files</span>
        <button onClick={() => refreshGit()} className="ml-auto text-zinc-400 hover:text-white">↻</button>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* File list */}
        <div className="w-[40%] border-r border-border overflow-y-auto">
          {renderGroup('Staged', grouped.staged, true)}
          {renderGroup('Unstaged', grouped.unstaged, false)}
          {renderGroup('Untracked', grouped.untracked, false)}
          {git.files.length === 0 && (
            <div className="px-3 py-4 text-xs text-zinc-500">Clean working tree.</div>
          )}
        </div>

        {/* Diff viewer */}
        <div className="flex-1 flex flex-col min-w-0">
          {selected && diff && (
            <div className="px-2 py-1 border-b border-border text-[11px] flex items-center gap-2 flex-wrap">
              <span className="text-zinc-300 truncate flex-1" title={selected.path}>{selected.path}</span>
              <span className="text-zinc-500">{selected.staged ? 'staged' : 'unstaged'}</span>
              <button onClick={stageReference} className="text-accent hover:underline">Stage→prompt</button>
              <button onClick={copyPatch} className="text-zinc-300 hover:underline">Copy patch</button>
              {!selected.staged && <button onClick={stageEntry} className="text-emerald-400 hover:underline">git add</button>}
              <button onClick={discardEntry} className="text-rose-400 hover:underline">Discard</button>
            </div>
          )}
          <div className="flex-1 min-h-0">
            {!selected && (
              <div className="h-full flex items-center justify-center text-zinc-500 text-xs">Select a file to view its diff.</div>
            )}
            {selected && loadingDiff && (
              <div className="h-full flex items-center justify-center text-zinc-500 text-xs">Loading diff…</div>
            )}
            {selected && diff && !loadingDiff && (
              <DiffEditor
                key={`${diff.path}:${diff.staged}`}
                original={diff.oldContent ?? ''}
                modified={diff.newContent ?? ''}
                language={language}
                theme="vs-dark"
                options={{
                  readOnly: true,
                  renderSideBySide: false,
                  minimap: { enabled: false },
                  fontSize: 12,
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  wordWrap: 'on'
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
