import { useCallback, useEffect, useState } from 'react'
import { DirEntry } from '../../../shared/types'
import { useApp } from '../state/AppContext'

interface NodeProps {
  entry: DirEntry
  depth: number
}

function TreeNode({ entry, depth }: NodeProps) {
  const { openFile, activeFile } = useApp()
  const [expanded, setExpanded] = useState(false)
  const [children, setChildren] = useState<DirEntry[] | null>(null)

  const toggle = useCallback(async () => {
    if (!entry.isDirectory) {
      openFile(entry.path)
      return
    }
    if (!expanded && !children) {
      try {
        const kids = await window.api.readDir(entry.path)
        setChildren(kids)
      } catch (e) {
        console.error(e)
      }
    }
    setExpanded((v) => !v)
  }, [entry, expanded, children, openFile])

  const isActive = activeFile === entry.path
  return (
    <div>
      <div
        onClick={toggle}
        className={`cursor-pointer truncate text-sm py-[2px] pr-2 hover:bg-zinc-700/40 ${isActive ? 'bg-accent/20 text-white' : ''}`}
        style={{ paddingLeft: 8 + depth * 12 }}
      >
        <span className="opacity-60 mr-1">
          {entry.isDirectory ? (expanded ? '▾' : '▸') : ' '}
        </span>
        {entry.name}
      </div>
      {expanded && children && (
        <div>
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
      <div className="flex flex-col items-center justify-center h-full text-zinc-400 text-sm px-4 text-center">
        <p className="mb-3">No project open</p>
        <button onClick={openProject} className="no-drag bg-accent hover:bg-sky-500 text-white px-3 py-1.5 rounded text-sm">
          Open Folder
        </button>
      </div>
    )
  }

  const rootName = projectRoot.split('/').filter(Boolean).pop() ?? projectRoot

  return (
    <div className="h-full flex flex-col">
      <div className="px-2 py-1.5 text-xs uppercase tracking-wide text-zinc-400 border-b border-border flex items-center justify-between">
        <span className="truncate" title={projectRoot}>{rootName}</span>
        <button onClick={openProject} className="no-drag text-zinc-300 hover:text-white text-[11px] px-1" title="Open another folder">⏏</button>
      </div>
      <div className="flex-1 overflow-auto py-1">
        {entries.map((e) => <TreeNode key={e.path} entry={e} depth={0} />)}
      </div>
    </div>
  )
}
