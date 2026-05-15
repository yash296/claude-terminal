import { useCallback, useEffect, useMemo, useState } from 'react'
import { DiffEditor } from '@monaco-editor/react'
import { useApp } from '../state/AppContext'
import type { GitFileDiff, GitStatusEntry } from '../../../shared/types'
import { languageFromPath } from '../lib/refs'
import { Icon } from './Icon'

function statusLabel(e: GitStatusEntry): { label: string; color: string } {
  const xy = (e.index === ' ' ? '_' : e.index) + (e.worktree === ' ' ? '_' : e.worktree)
  if (e.index === '?' && e.worktree === '?') return { label: 'untracked', color: 'text-fgDim' }
  if (e.index === 'A' || e.worktree === 'A') return { label: 'added', color: 'text-success' }
  if (e.index === 'D' || e.worktree === 'D') return { label: 'deleted', color: 'text-danger' }
  if (e.index === 'M' || e.worktree === 'M') return { label: 'modified', color: 'text-warn' }
  if (e.index === 'R' || e.worktree === 'R') return { label: 'renamed', color: 'text-info' }
  return { label: xy, color: 'text-fgDim' }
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

  useEffect(() => {
    if (!projectRoot || !selected) { setDiff(null); return }
    setLoadingDiff(true)
    void window.api.git.diff(projectRoot, selected.path, selected.staged)
      .then((d) => setDiff(d))
      .finally(() => setLoadingDiff(false))
  }, [projectRoot, selected])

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
    return <div className="px-4 py-6 text-[12px] text-fgDim">Open a project to view its diff.</div>
  }
  if (!git || !git.isRepo) {
    return <div className="px-4 py-6 text-[12px] text-fgDim">Not a git repository.</div>
  }

  const renderGroup = (title: string, files: GitStatusEntry[], staged: boolean) => {
    if (files.length === 0) return null
    return (
      <div className="mb-1">
        <div className="px-3 py-1 text-[10px] uppercase tracking-[0.08em] text-fgDim font-medium">{title}</div>
        {files.map((f) => {
          const s = statusLabel(f)
          const isSel = selected?.path === f.path && selected.staged === staged
          return (
            <div
              key={`${staged ? 's' : 'u'}:${f.path}`}
              onClick={() => setSelected({ path: f.path, staged })}
              className={`group relative px-2.5 py-1.5 text-[12px] cursor-pointer flex items-center gap-2 row-quiet ${
                isSel ? 'bg-accentSoft text-fg' : 'hover:bg-hover/50 text-fgMuted'
              }`}
            >
              {isSel && (
                <span className="absolute left-0 top-1 bottom-1 w-[2px] bg-accent rounded-r" />
              )}
              <span className={`text-[10px] font-mono w-7 shrink-0 ${s.color}`}>
                {s.label.slice(0, 3).toUpperCase()}
              </span>
              <span className="truncate flex-1 text-fg" title={f.path}>{f.path}</span>
              <button
                onClick={(e) => { e.stopPropagation(); openFile(`${projectRoot}/${f.path}`) }}
                title="Open file"
                className="opacity-0 group-hover:opacity-100 text-fgDim hover:text-fg p-0.5 rounded hover:bg-surface transition-opacity cursor-pointer"
              >
                <Icon name="externalLink" size={11} />
              </button>
            </div>
          )
        })}
      </div>
    )
  }

  const language = diff ? languageFromPath(diff.path) : 'plaintext'

  return (
    <div className="h-full flex flex-col">
      <div className="px-3 py-2 border-b border-border flex items-center gap-2 text-[12px] bg-panel">
        <Icon name="gitBranch" size={12} className="text-fgMuted" />
        <span className="font-mono text-fg">{git.branch ?? '(detached)'}</span>
        <span className="text-fgDim">·</span>
        <span className="text-fgMuted tabular-nums">{git.files.length} file{git.files.length === 1 ? '' : 's'}</span>
        <button
          onClick={() => refreshGit()}
          className="ml-auto text-fgDim hover:text-fg p-1 rounded hover:bg-hover transition-colors cursor-pointer"
          title="Refresh"
        >
          <Icon name="refresh" size={11} />
        </button>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* File list */}
        <div className="w-[42%] border-r border-border overflow-y-auto py-1">
          {renderGroup('Staged', grouped.staged, true)}
          {renderGroup('Unstaged', grouped.unstaged, false)}
          {renderGroup('Untracked', grouped.untracked, false)}
          {git.files.length === 0 && (
            <div className="px-4 py-6 text-[12px] text-fgDim text-center">
              <Icon name="check" size={16} className="mx-auto mb-1.5 text-success" />
              Clean working tree.
            </div>
          )}
        </div>

        {/* Diff viewer */}
        <div className="flex-1 flex flex-col min-w-0 bg-base">
          {selected && diff && (
            <div className="px-3 py-2 border-b border-border text-[11.5px] flex items-center gap-2 flex-wrap bg-panel">
              <span className="text-fg truncate flex-1 font-mono" title={selected.path}>{selected.path}</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wide ${
                selected.staged ? 'bg-success/15 text-success' : 'bg-warn/15 text-warn'
              }`}>
                {selected.staged ? 'staged' : 'unstaged'}
              </span>
              <button onClick={stageReference} className="text-accent hover:underline cursor-pointer">Stage → prompt</button>
              <button onClick={copyPatch} className="text-fgMuted hover:text-fg hover:underline cursor-pointer">Copy patch</button>
              {!selected.staged && (
                <button onClick={stageEntry} className="text-success hover:underline cursor-pointer">git add</button>
              )}
              <button onClick={discardEntry} className="text-danger hover:underline cursor-pointer">Discard</button>
            </div>
          )}
          <div className="flex-1 min-h-0">
            {!selected && (
              <div className="h-full flex items-center justify-center text-fgDim text-[12px]">Select a file to view its diff.</div>
            )}
            {selected && loadingDiff && (
              <div className="h-full flex items-center justify-center text-fgDim text-[12px]">
                <span className="inline-flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
                  Loading diff…
                </span>
              </div>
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
                  fontFamily: "'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace",
                  fontLigatures: true,
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  wordWrap: 'on',
                  padding: { top: 8, bottom: 8 }
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
