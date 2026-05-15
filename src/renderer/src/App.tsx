import { useCallback } from 'react'
import { AppProvider, useApp } from './state/AppContext'
import { FileTree } from './components/FileTree'
import { EditorPane } from './components/EditorPane'
import { TerminalPane } from './components/TerminalPane'
import { Splitter } from './components/Splitter'
import { DropZone } from './components/DropZone'
import { RightSidebar } from './components/RightSidebar'
import { CommandPalette } from './components/CommandPalette'
import { SmartPaste } from './components/SmartPaste'

function TitleBar() {
  const { projectRoot, setProjectRoot, layout, toggleRightSidebar, openPalette } = useApp()
  const openFolder = useCallback(async () => {
    const p = await window.api.openDirectory()
    if (p) setProjectRoot(p)
  }, [setProjectRoot])

  const name = projectRoot ? (projectRoot.split('/').filter(Boolean).pop() ?? projectRoot) : 'No Project'
  return (
    <div className="titlebar bg-panelAlt border-b border-border flex items-center justify-center text-xs text-zinc-400 relative">
      <span className="truncate max-w-[60%]">{name}</span>
      <div className="no-drag absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
        <button
          onClick={() => openPalette('')}
          title="⌘K"
          className="text-zinc-300 hover:text-white px-2 py-0.5 text-[11px] border border-border rounded"
        >⌘K</button>
        <button
          onClick={toggleRightSidebar}
          title={layout.rightOpen ? 'Hide right panel' : 'Show right panel'}
          className="text-zinc-300 hover:text-white px-2 py-0.5 text-[11px] border border-border rounded"
        >{layout.rightOpen ? '›|' : '|‹'}</button>
        <button
          onClick={openFolder}
          className="text-zinc-300 hover:text-white px-2 py-0.5 text-[11px] border border-border rounded"
        >
          Open Folder
        </button>
      </div>
    </div>
  )
}

function Workspace() {
  const { layout, setLayout } = useApp()

  const onLeftResize = useCallback((dx: number) => {
    const next = Math.max(160, Math.min(500, layout.leftWidth + dx))
    setLayout({ ...layout, leftWidth: next })
  }, [layout, setLayout])

  const onBottomResize = useCallback((dy: number) => {
    const next = Math.max(160, Math.min(window.innerHeight - 200, layout.bottomHeight - dy))
    setLayout({ ...layout, bottomHeight: next })
  }, [layout, setLayout])

  const onRightResize = useCallback((dx: number) => {
    const next = Math.max(220, Math.min(700, layout.rightWidth - dx))
    setLayout({ ...layout, rightWidth: next })
  }, [layout, setLayout])

  return (
    <div className="flex flex-1 min-h-0">
      {/* Sidebar */}
      <div style={{ width: layout.leftWidth }} className="bg-panelAlt border-r border-border flex flex-col min-h-0">
        <FileTree />
      </div>
      <Splitter orientation="vertical" onResize={onLeftResize} />

      {/* Main area: editor + terminal stacked */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="flex-1 min-h-0">
          <EditorPane />
        </div>
        <Splitter orientation="horizontal" onResize={onBottomResize} />
        <div style={{ height: layout.bottomHeight }} className="border-t border-border min-h-[160px]">
          <TerminalPane />
        </div>
      </div>

      {/* Right sidebar */}
      {layout.rightOpen && (
        <>
          <Splitter orientation="vertical" onResize={onRightResize} />
          <div style={{ width: layout.rightWidth }} className="bg-panelAlt border-l border-border flex flex-col min-h-0">
            <RightSidebar />
          </div>
        </>
      )}
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <DropZone>
        <div className="flex flex-col h-screen">
          <TitleBar />
          <Workspace />
          <CommandPalette />
          <SmartPaste />
        </div>
      </DropZone>
    </AppProvider>
  )
}
