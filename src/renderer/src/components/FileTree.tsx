import { useCallback, useEffect, useRef, useState } from 'react'
import { DirEntry } from '../../../shared/types'
import { useApp } from '../state/AppContext'
import { Icon } from './Icon'

interface NodeProps {
  entry: DirEntry
  depth: number
}

function TreeNode({ entry, depth }: NodeProps) {
  const { openFile, activeFile } = useApp()
  const [expanded, setExpanded] = useState(false)
  const [children, setChildren] = useState<DirEntry[] | null>(null)
  const [loading, setLoading] = useState(false)
  const rowRef = useRef<HTMLDivElement | null>(null)

  const loadChildren = useCallback(async () => {
    try {
      setLoading(true)
      const kids = await window.api.readDir(entry.path)
      setChildren(kids)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [entry.path])

  const toggle = useCallback(async () => {
    if (!entry.isDirectory) {
      openFile(entry.path)
      return
    }
    if (!expanded && !children) await loadChildren()
    setExpanded((v) => !v)
  }, [entry, expanded, children, openFile, loadChildren])

  const isActive = activeFile === entry.path
  // A directory is on the path to the active file when the active file lives inside it.
  const containsActive =
    entry.isDirectory && !!activeFile && activeFile.startsWith(entry.path + '/')

  // Auto-reveal: expand ancestors of the active file (cascades down as each
  // newly-rendered ancestor runs this effect and loads its own children).
  useEffect(() => {
    if (!containsActive || expanded) return
    setExpanded(true)
    if (!children) void loadChildren()
  }, [containsActive, expanded, children, loadChildren])

  // Keep the active file scrolled into view once it (or an ancestor) reveals it.
  useEffect(() => {
    if (isActive) rowRef.current?.scrollIntoView({ block: 'nearest' })
  }, [isActive])

  return (
    <div>
      <div
        ref={rowRef}
        onClick={toggle}
        className={`group relative flex items-center gap-1.5 cursor-pointer text-[13px] py-[3px] pr-2 row-quiet ${
          isActive
            ? 'bg-accentSoft text-fg'
            : 'text-fgMuted hover:bg-hover hover:text-fg'
        }`}
        style={{ paddingLeft: 6 + depth * 12 }}
        title={entry.name}
      >
        {isActive && (
          <span className="absolute left-0 top-1 bottom-1 w-[2px] rounded-r bg-accent" />
        )}
        <span className="w-3 flex justify-center text-fgDim shrink-0">
          {entry.isDirectory ? (
            <Icon name={expanded ? 'chevronDown' : 'chevronRight'} size={11} strokeWidth={2} />
          ) : null}
        </span>
        <span className={`shrink-0 ${entry.isDirectory ? 'text-fgMuted' : 'text-fgDim'}`}>
          <Icon
            name={entry.isDirectory ? (expanded ? 'folderOpen' : 'folder') : 'file'}
            size={13}
            strokeWidth={1.6}
          />
        </span>
        <span className="truncate">{entry.name}</span>
      </div>
      {expanded && children && (
        <div>
          {loading && (
            <div className="text-[11px] text-fgDim pl-6 py-0.5" style={{ paddingLeft: 30 + depth * 12 }}>
              Loading…
            </div>
          )}
          {children.map((c) => (
            <TreeNode key={c.path} entry={c} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  )
}

export function FileTree() {
  const { projectRoot, setProjectRoot } = useApp()
  const [entries, setEntries] = useState<DirEntry[]>([])

  useEffect(() => {
    if (!projectRoot) {
      setEntries([])
      return
    }
    void window.api.readDir(projectRoot).then(setEntries).catch(console.error)
  }, [projectRoot])

  const openProject = useCallback(async () => {
    const p = await window.api.openDirectory()
    if (p) setProjectRoot(p)
  }, [setProjectRoot])

  if (!projectRoot) {
    return (
      <div className="flex flex-col items-center justify-center h-full px-6 text-center">
        <div className="w-10 h-10 rounded-full bg-surface border border-border flex items-center justify-center text-fgMuted mb-3">
          <Icon name="folderOpen" size={18} />
        </div>
        <p className="text-sm text-fg mb-1">No project open</p>
        <p className="text-[12px] text-fgDim mb-4 leading-snug">
          Choose a folder to begin
        </p>
        <button
          onClick={openProject}
          className="no-drag inline-flex items-center gap-1.5 bg-accent/90 hover:bg-accent text-base px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors cursor-pointer text-panel"
        >
          <Icon name="folderOpen" size={13} />
          Open Folder
        </button>
      </div>
    )
  }

  const rootName = projectRoot.split('/').filter(Boolean).pop() ?? projectRoot

  return (
    <div className="h-full flex flex-col">
      <div className="px-3 py-2 text-[10.5px] uppercase tracking-[0.08em] text-fgDim border-b border-border flex items-center justify-between bg-panel">
        <span className="truncate font-medium text-fgMuted" title={projectRoot}>
          {rootName}
        </span>
        <button
          onClick={openProject}
          className="no-drag text-fgDim hover:text-fg p-1 rounded hover:bg-hover transition-colors cursor-pointer"
          title="Open another folder"
        >
          <Icon name="eject" size={12} />
        </button>
      </div>
      <div className="flex-1 overflow-auto py-1">
        {entries.map((e) => <TreeNode key={e.path} entry={e} depth={0} />)}
      </div>
    </div>
  )
}
