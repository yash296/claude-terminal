import { useCallback } from 'react'
import { AppProvider, useApp } from './state/AppContext'
import { FileTree } from './components/FileTree'
import { EditorPane } from './components/EditorPane'
import { TerminalPane } from './components/TerminalPane'
import { Splitter } from './components/Splitter'
import { DropZone } from './components/DropZone'
import { RightSidebar } from './components/RightSidebar'
import { CommandPalette } from './components/CommandPalette'
import { GlobalSearch } from './components/GlobalSearch'
import { SmartPaste } from './components/SmartPaste'
import { Icon } from './components/Icon'

function TitleBar() {
  const { projectRoot, setProjectRoot, layout, toggleRightSidebar, openPalette, openSearch } = useApp()
  const openFolder = useCallback(async () => {
    const p = await window.api.openDirectory()
    if (p) setProjectRoot(p)
  }, [setProjectRoot])

  const name = projectRoot
    ? (projectRoot.split('/').filter(Boolean).pop() ?? projectRoot)
    : 'No project open'

  return (
    <div className="titlebar bg-panel border-b border-border flex items-center justify-center text-xs text-fgMuted relative">
      <div className="flex items-center gap-2 min-w-0 max-w-[60%]">
        {projectRoot ? (
          <>
            <Icon name="folder" size={13} className="text-fgDim shrink-0" />
            <span className="text-fg truncate font-medium" title={projectRoot}>{name}</span>
          </>
        ) : (
          <span className="text-fgDim">{name}</span>
        )}
      </div>
      <div className="no-drag absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
        <button
          onClick={() => openPalette('')}
          title="Command palette (⌘K)"
          className="flex items-center gap-1.5 text-fgMuted hover:text-fg hover:bg-hover px-2 py-1 text-[11px] rounded-md transition-colors cursor-pointer"
        >
          <Icon name="search" size={12} />
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden md:inline-flex items-center gap-0.5 px-1 py-0 rounded bg-surface text-[10px] text-fgDim border border-border ml-1">⌘K</kbd>
        </button>
        <button
          onClick={() => openSearch('')}
          title="Search in files (⌘⇧S)"
          className="flex items-center gap-1.5 text-fgMuted hover:text-fg hover:bg-hover px-2 py-1 text-[11px] rounded-md transition-colors cursor-pointer"
        >
          <Icon name="code" size={12} />
          <span className="hidden sm:inline">Find in files</span>
          <kbd className="hidden md:inline-flex items-center gap-0.5 px-1 py-0 rounded bg-surface text-[10px] text-fgDim border border-border ml-1">⌘⇧S</kbd>
        </button>
        <button
          onClick={toggleRightSidebar}
          title={layout.rightOpen ? 'Hide right panel' : 'Show right panel'}
          className="text-fgMuted hover:text-fg hover:bg-hover p-1.5 rounded-md transition-colors cursor-pointer"
        >
          <Icon name={layout.rightOpen ? 'panelLeftClose' : 'panelRight'} size={14} />
        </button>
        <button
          onClick={openFolder}
          className="flex items-center gap-1.5 text-fgMuted hover:text-fg hover:bg-hover px-2 py-1 text-[11px] rounded-md transition-colors cursor-pointer"
        >
          <Icon name="folderOpen" size={12} />
          <span>Open</span>
        </button>
      </div>
    </div>
  )
}

function Workspace() {
  const { layout, setLayout } = useApp()

  const onLeftResize = useCallback((dx: number) => {
    const next = Math.max(160, Math.min(420, layout.leftWidth + dx))
    setLayout({ ...layout, leftWidth: next })
  }, [layout, setLayout])

  // Splitter sits between Terminal (top, flex-1) and Editor (bottom, fixed height).
  // Dragging down shrinks the editor; dragging up grows it.
  const onBottomResize = useCallback((dy: number) => {
    const next = Math.max(140, Math.min(window.innerHeight - 240, layout.bottomHeight - dy))
    setLayout({ ...layout, bottomHeight: next })
  }, [layout, setLayout])

  const onRightResize = useCallback((dx: number) => {
    const next = Math.max(280, Math.min(720, layout.rightWidth - dx))
    setLayout({ ...layout, rightWidth: next })
  }, [layout, setLayout])

  return (
    <div className="flex flex-1 min-h-0 bg-base">
      {/* File tree — narrow, lowest priority */}
      <div style={{ width: layout.leftWidth }} className="bg-panel border-r border-border flex flex-col min-h-0">
        <FileTree />
      </div>
      <Splitter orientation="vertical" onResize={onLeftResize} />

      {/* Main area: terminal on top (dominant), editor below (collapsible) */}
      <div className="flex-1 flex flex-col min-w-0 bg-base">
        <div className="flex-1 min-h-0">
          <TerminalPane />
        </div>
        {layout.editorOpen && (
          <>
            <Splitter orientation="horizontal" onResize={onBottomResize} />
            <div
              style={{ height: layout.bottomHeight }}
              className="border-t border-border min-h-[140px]"
            >
              <EditorPane />
            </div>
          </>
        )}
        {!layout.editorOpen && <EditorPane />}
      </div>

      {/* Right sidebar — priority 2, wider default */}
      {layout.rightOpen && (
        <>
          <Splitter orientation="vertical" onResize={onRightResize} />
          <div style={{ width: layout.rightWidth }} className="bg-panel border-l border-border flex flex-col min-h-0">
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
        <div className="flex flex-col h-screen bg-base text-fg">
          <TitleBar />
          <Workspace />
          <CommandPalette />
          <GlobalSearch />
          <SmartPaste />
        </div>
      </DropZone>
    </AppProvider>
  )
}
