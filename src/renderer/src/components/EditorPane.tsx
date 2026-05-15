import { useCallback, useEffect, useRef, useState } from 'react'
import Editor, { OnMount } from '@monaco-editor/react'
import type * as monacoNs from 'monaco-editor'
import { useApp } from '../state/AppContext'
import { isImagePath, languageFromPath } from '../lib/refs'

interface FileTabsProps {}

function FileTabs(_: FileTabsProps) {
  const { openFiles, activeFile, setActiveFile, closeFile, projectRoot } = useApp()
  if (openFiles.length === 0) return null
  return (
    <div className="flex bg-panelAlt border-b border-border overflow-x-auto">
      {openFiles.map((path) => {
        const name = path.split('/').pop() ?? path
        const rel = projectRoot ? path.replace(projectRoot + '/', '') : path
        const active = path === activeFile
        return (
          <div
            key={path}
            onClick={() => setActiveFile(path)}
            title={rel}
            className={`group flex items-center gap-2 px-3 py-1.5 text-xs cursor-pointer border-r border-border whitespace-nowrap ${active ? 'bg-panel text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
          >
            <span>{name}</span>
            <button
              className="opacity-0 group-hover:opacity-100 hover:text-white text-zinc-500"
              onClick={(e) => { e.stopPropagation(); closeFile(path) }}
            >×</button>
          </div>
        )
      })}
    </div>
  )
}

export function EditorPane() {
  const { activeFile, projectRoot, addStaged, trackTouch, logEvent } = useApp()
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
      <div className="h-full flex items-center justify-center text-zinc-500 text-sm">
        Select a file to view
      </div>
    )
  }

  if (isImagePath(activeFile)) {
    return (
      <div className="h-full flex flex-col">
        <FileTabs />
        <div className="flex-1 flex items-center justify-center bg-panelAlt overflow-auto">
          <img src={`file://${activeFile}`} className="max-w-full max-h-full object-contain" />
        </div>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col allow-select" ref={containerRef}>
      <FileTabs />
      <div className="flex-1 relative">
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center text-zinc-500 text-sm">Loading…</div>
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
              scrollBeyondLastLine: false,
              automaticLayout: true,
              wordWrap: 'on'
            }}
          />
        )}
        {popover && (
          <div
            className="selection-popover"
            style={{ left: popover.x, top: popover.y }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={addSelectionToTerminal}
          >
            Add to terminal
          </div>
        )}
      </div>
    </div>
  )
}
