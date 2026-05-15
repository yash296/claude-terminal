import { useCallback, useEffect, useRef, useState } from 'react'
import Editor, { OnMount } from '@monaco-editor/react'
import type * as monacoNs from 'monaco-editor'
import { useApp } from '../state/AppContext'
import { isImagePath, languageFromPath } from '../lib/refs'
import { Icon } from './Icon'

function FileTabs() {
  const { openFiles, activeFile, setActiveFile, closeFile, projectRoot, toggleEditorOpen } = useApp()
  return (
    <div className="flex bg-panel border-b border-border overflow-x-auto items-center">
      <div className="flex overflow-x-auto flex-1 min-w-0">
        {openFiles.map((path) => {
          const name = path.split('/').pop() ?? path
          const rel = projectRoot ? path.replace(projectRoot + '/', '') : path
          const active = path === activeFile
          return (
            <div
              key={path}
              onClick={() => setActiveFile(path)}
              title={rel}
              data-active={active}
              className={`tab-underline group flex items-center gap-2 px-3.5 py-2 text-[12px] cursor-pointer whitespace-nowrap row-quiet border-r border-border ${
                active ? 'bg-panelAlt text-fg' : 'text-fgMuted hover:text-fg hover:bg-hover/60'
              }`}
            >
              <Icon name="file" size={12} className={active ? 'text-fgMuted' : 'text-fgDim'} />
              <span>{name}</span>
              <button
                className="opacity-0 group-hover:opacity-100 hover:text-fg hover:bg-surface rounded p-0.5 text-fgDim transition-opacity cursor-pointer"
                onClick={(e) => { e.stopPropagation(); closeFile(path) }}
                aria-label={`Close ${name}`}
              >
                <Icon name="x" size={11} strokeWidth={2.2} />
              </button>
            </div>
          )
        })}
        {openFiles.length === 0 && (
          <div className="px-3 py-2 text-[11px] text-fgDim">No files open</div>
        )}
      </div>
      <button
        onClick={toggleEditorOpen}
        title="Hide editor"
        aria-label="Hide editor"
        className="shrink-0 mx-1 my-1 p-1.5 rounded-md text-fgDim hover:text-fg hover:bg-hover transition-colors cursor-pointer"
      >
        <Icon name="chevronDown" size={13} strokeWidth={2} />
      </button>
    </div>
  )
}

function CollapsedEditorBar() {
  const { openFiles, activeFile, toggleEditorOpen, setActiveFile, setEditorOpen } = useApp()
  return (
    <div className="border-t border-border bg-panel flex items-center gap-2 px-2 py-1.5 text-[11.5px] text-fgMuted">
      <button
        onClick={toggleEditorOpen}
        title="Show editor"
        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-hover hover:text-fg transition-colors cursor-pointer"
      >
        <Icon name="chevronRight" size={11} strokeWidth={2} className="rotate-[-90deg]" />
        <Icon name="file" size={11} />
        <span className="font-medium text-fg">Editor</span>
        <span className="text-fgDim tabular-nums">{openFiles.length} file{openFiles.length === 1 ? '' : 's'}</span>
      </button>
      {openFiles.length > 0 && (
        <div className="flex items-center gap-1 overflow-x-auto min-w-0">
          {openFiles.slice(0, 6).map((p) => {
            const name = p.split('/').pop() ?? p
            const isActive = p === activeFile
            return (
              <button
                key={p}
                onClick={() => { setActiveFile(p); setEditorOpen(true) }}
                title={name}
                className={`px-1.5 py-0.5 rounded text-[11px] truncate max-w-[140px] transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-accentSoft text-fg border border-accent/40'
                    : 'text-fgMuted hover:text-fg hover:bg-hover border border-transparent'
                }`}
              >
                {name}
              </button>
            )
          })}
          {openFiles.length > 6 && (
            <span className="text-fgDim text-[10.5px]">+{openFiles.length - 6}</span>
          )}
        </div>
      )}
    </div>
  )
}

export function EditorPane() {
  const { activeFile, projectRoot, addStaged, trackTouch, logEvent, layout } = useApp()

  if (!layout.editorOpen) {
    return <CollapsedEditorBar />
  }
  const [content, setContent] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const editorRef = useRef<monacoNs.editor.IStandaloneCodeEditor | null>(null)
  const monacoRef = useRef<typeof monacoNs | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [popover, setPopover] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (!activeFile) {
      setContent('')
      return
    }
    if (isImagePath(activeFile)) return
    setLoading(true)
    window.api.readFile(activeFile)
      .then((c) => setContent(c))
      .catch((e) => setContent(`/* Error reading file: ${e.message} */`))
      .finally(() => setLoading(false))
  }, [activeFile])

  const updatePopover = useCallback(() => {
    const editor = editorRef.current
    if (!editor) return
    const sel = editor.getSelection()
    if (!sel || sel.isEmpty()) { setPopover(null); return }
    const end = editor.getScrolledVisiblePosition({ lineNumber: sel.endLineNumber, column: sel.endColumn })
    const containerRect = containerRef.current?.getBoundingClientRect()
    const editorDom = editor.getDomNode()
    const editorRect = editorDom?.getBoundingClientRect()
    if (!end || !containerRect || !editorRect) return
    setPopover({
      x: editorRect.left - containerRect.left + end.left + 8,
      y: editorRect.top - containerRect.top + end.top + end.height + 4
    })
  }, [])

  const onMount: OnMount = useCallback((editor, monaco) => {
    editorRef.current = editor
    monacoRef.current = monaco
    editor.onDidChangeCursorSelection(updatePopover)
    editor.onDidScrollChange(updatePopover)
    editor.onDidBlurEditorWidget(() => {
      setTimeout(() => {
        const sel = editor.getSelection()
        if (!sel || sel.isEmpty()) setPopover(null)
      }, 150)
    })
  }, [updatePopover])

  const addSelectionToTerminal = useCallback(() => {
    const editor = editorRef.current
    if (!editor || !activeFile) return
    const sel = editor.getSelection()
    if (!sel || sel.isEmpty()) return
    const model = editor.getModel()
    if (!model) return
    const text = model.getValueInRange(sel)
    const rel = projectRoot ? activeFile.replace(projectRoot + '/', '') : activeFile
    const lang = languageFromPath(activeFile)
    addStaged({
      kind: 'code',
      label: `${rel}:${sel.startLineNumber}-${sel.endLineNumber}`,
      payload: `From ${rel}:${sel.startLineNumber}-${sel.endLineNumber}:\n\`\`\`${lang}\n${text}\n\`\`\``,
      filePath: activeFile
    })
    trackTouch(activeFile, 'reference')
    logEvent('reference', `Code: ${rel}:${sel.startLineNumber}-${sel.endLineNumber}`, { files: [activeFile] })
    setPopover(null)
  }, [activeFile, projectRoot, addStaged, trackTouch, logEvent])

  if (!activeFile) {
    return (
      <div className="h-full flex flex-col">
        <FileTabs />
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
          <div className="w-12 h-12 rounded-full bg-surface border border-border flex items-center justify-center text-fgMuted mb-3">
            <Icon name="file" size={20} />
          </div>
          <p className="text-sm text-fg mb-1">No file selected</p>
          <p className="text-[12px] text-fgDim leading-snug max-w-[260px]">
            Pick a file from the sidebar — or press <kbd className="px-1 py-0.5 rounded bg-surface border border-border text-[10px] mx-0.5">⌘K</kbd> to search.
          </p>
        </div>
      </div>
    )
  }

  if (isImagePath(activeFile)) {
    return (
      <div className="h-full flex flex-col">
        <FileTabs />
        <div className="flex-1 flex items-center justify-center bg-panelAlt overflow-auto">
          <img src={`file://${activeFile}`} className="max-w-full max-h-full object-contain rounded shadow-pop" />
        </div>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col allow-select" ref={containerRef}>
      <FileTabs />
      <div className="flex-1 relative bg-base">
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center text-fgDim text-sm">
            <span className="inline-flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
              Loading…
            </span>
          </div>
        ) : (
          <Editor
            value={content}
            language={languageFromPath(activeFile)}
            theme="vs-dark"
            onMount={onMount}
            options={{
              readOnly: true,
              minimap: { enabled: false },
              fontSize: 13,
              fontFamily: "'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace",
              fontLigatures: true,
              scrollBeyondLastLine: false,
              automaticLayout: true,
              wordWrap: 'on',
              padding: { top: 10, bottom: 10 },
              renderLineHighlight: 'gutter',
              smoothScrolling: true,
              cursorBlinking: 'smooth'
            }}
          />
        )}
        {popover && (
          <div
            className="selection-popover flex items-center gap-1.5"
            style={{ left: popover.x, top: popover.y }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={addSelectionToTerminal}
          >
            <Icon name="send" size={11} />
            <span>Send to terminal</span>
          </div>
        )}
      </div>
    </div>
  )
}
