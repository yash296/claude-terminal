import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../state/AppContext'
import { ClaudeCliInfo } from '../../../shared/types'
import { TerminalView } from './TerminalView'

const CLAUDE_ID = 'main'
const SHELL_ID = 'shell'

type TabId = typeof CLAUDE_ID | typeof SHELL_ID

export function TerminalPane() {
  const {
    projectRoot, staged, removeStaged, clearStaged,
    sendToTerminalRef, logEvent, trackTouch, openPalette, savePack
  } = useApp()
  const [cliInfo, setCliInfo] = useState<ClaudeCliInfo | null>(null)
  const [bannerDismissed, setBannerDismissed] = useState(false)
  const [activeTab, setActiveTab] = useState<TabId>(CLAUDE_ID)
  const [shellOpen, setShellOpen] = useState(false)
  const stagedRef = useRef(staged)
  stagedRef.current = staged

  // Cache the most-recent send function for each tab.
  const sendByIdRef = useRef<Record<string, ((data: string) => void) | null>>({
    [CLAUDE_ID]: null,
    [SHELL_ID]: null
  })

  useEffect(() => {
    void window.api.detectClaude().then(setCliInfo)
  }, [])

  // Always route shared "send" hook (staging, replays) to the Claude terminal.
  const handleClaudeReady = useCallback((send: (data: string) => void) => {
    sendByIdRef.current[CLAUDE_ID] = send
    sendToTerminalRef.current = (data: string) => {
      setActiveTab(CLAUDE_ID)
      send(data)
    }
  }, [sendToTerminalRef])
  const handleClaudeUnmount = useCallback(() => {
    sendByIdRef.current[CLAUDE_ID] = null
    if (sendToTerminalRef.current) sendToTerminalRef.current = null
  }, [sendToTerminalRef])

  const handleShellReady = useCallback((send: (data: string) => void) => {
    sendByIdRef.current[SHELL_ID] = send
  }, [])
  const handleShellUnmount = useCallback(() => { sendByIdRef.current[SHELL_ID] = null }, [])

  const flushStaged = useCallback(() => {
    const items = stagedRef.current
    if (items.length === 0) return
    const joined = items.map((s) => s.payload).join('\n\n')
    const send = sendByIdRef.current[CLAUDE_ID]
    if (!send) return
    setActiveTab(CLAUDE_ID)
    send(joined + '\n')

    const files: string[] = []
    for (const s of items) {
      if (s.filePath) files.push(s.filePath)
    }
    for (const f of files) trackTouch(f, 'reference')

    const labels = items.map((s) => s.label).join(', ')
    logEvent('send', `Sent ${items.length} chip${items.length === 1 ? '' : 's'}: ${labels.slice(0, 100)}`, {
      payload: joined,
      files
    })
    clearStaged()
  }, [clearStaged, trackTouch, logEvent])

  const openShell = useCallback(() => {
    setShellOpen(true)
    setActiveTab(SHELL_ID)
  }, [])
  const closeShell = useCallback(() => {
    setShellOpen(false)
    setActiveTab(CLAUDE_ID)
  }, [])

  const showBanner = cliInfo && !cliInfo.found && !bannerDismissed
  const claudeAutoCmd = cliInfo?.found === false ? undefined : 'claude\r'

  return (
    <div className="h-full flex flex-col bg-panel">
      {showBanner && (
        <div className="bg-amber-900/40 border-b border-amber-700/50 px-3 py-1.5 text-xs text-amber-200 flex items-center justify-between">
          <span>
            <code>claude</code> CLI not found on PATH. Install from{' '}
            <a href="https://docs.claude.com/en/docs/claude-code/setup" className="underline" onClick={(e) => { e.preventDefault(); }}>
              docs.claude.com/claude-code
            </a>.
          </span>
          <button onClick={() => setBannerDismissed(true)} className="ml-2 hover:text-white">×</button>
        </div>
      )}

      {/* Tab bar */}
      <div className="bg-panelAlt border-b border-border flex items-center text-[11px]">
        <button
          onClick={() => setActiveTab(CLAUDE_ID)}
          className={`px-3 py-1.5 border-r border-border flex items-center gap-1 ${activeTab === CLAUDE_ID ? 'bg-panel text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
          title="Claude session — staged content + replays send here"
        >
          <span className="opacity-70">◆</span>
          <span>Claude</span>
        </button>
        {shellOpen ? (
          <button
            onClick={() => setActiveTab(SHELL_ID)}
            className={`px-3 py-1.5 border-r border-border flex items-center gap-1 group ${activeTab === SHELL_ID ? 'bg-panel text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
            title="Plain shell for git, build, scratch commands"
          >
            <span className="opacity-70">$</span>
            <span>Shell</span>
            <span
              role="button"
              onClick={(e) => { e.stopPropagation(); closeShell() }}
              className="opacity-0 group-hover:opacity-100 hover:text-white text-zinc-500 ml-1"
              title="Close shell"
            >×</span>
          </button>
        ) : (
          <button
            onClick={openShell}
            className="px-2 py-1.5 text-zinc-400 hover:text-zinc-200 border-r border-border"
            title="Open a plain shell (no Claude auto-launch)"
          >+ Shell</button>
        )}
        <span className="ml-auto pr-2 text-[10px] text-zinc-500">
          {activeTab === CLAUDE_ID ? 'Sends from staging area go here' : 'Plain shell — staging area sends still target Claude'}
        </span>
      </div>

      {/* Staging area */}
      {staged.length > 0 && (
        <div className="bg-panelAlt border-b border-border px-2 py-1.5 flex items-center gap-2 flex-wrap">
          <span className="text-[10px] uppercase tracking-wide text-zinc-500 mr-1">Staged</span>
          {staged.map((s) => (
            <div key={s.id} className="flex items-center gap-1 bg-zinc-700/50 rounded px-2 py-0.5 text-xs">
              <span className="opacity-70">{s.kind === 'image' ? '🖼' : s.kind === 'code' ? '⧉' : '✎'}</span>
              <span className="max-w-[200px] truncate" title={s.label}>{s.label}</span>
              <button className="text-zinc-400 hover:text-white ml-1" onClick={() => removeStaged(s.id)}>×</button>
            </div>
          ))}
          <div className="ml-auto flex gap-1">
            <button
              onClick={async () => {
                const name = prompt('Pack name (e.g. "frontend"):')?.trim()
                if (!name) return
                const files: string[] = []
                const notes: string[] = []
                for (const s of stagedRef.current) {
                  if (s.filePath && projectRoot && s.filePath.startsWith(projectRoot + '/')) {
                    files.push(s.filePath.slice(projectRoot.length + 1))
                  } else if (s.payload.startsWith('@')) {
                    files.push(s.payload.replace(/^@/, '').split(':')[0])
                  } else {
                    notes.push(`# ${s.label}\n${s.payload}`)
                  }
                }
                await savePack({
                  name,
                  files: Array.from(new Set(files)),
                  notes: notes.join('\n\n') || undefined
                })
              }}
              className="text-xs text-zinc-400 hover:text-white px-2"
              title="Save staged items as a reusable /context pack"
            >Save pack</button>
            <button onClick={clearStaged} className="text-xs text-zinc-400 hover:text-white px-2">Clear</button>
            <button onClick={flushStaged} className="text-xs bg-accent hover:bg-sky-500 text-white px-2 py-0.5 rounded">
              Send to Claude ({staged.length})
            </button>
          </div>
        </div>
      )}

      {/* Mention bar */}
      <div className="bg-panelAlt/60 border-b border-border/60 px-2 py-1 flex items-center gap-2 text-[11px]">
        <button
          onClick={() => openPalette('')}
          title="⌘K — open command palette"
          className="text-zinc-300 hover:text-white border border-border rounded px-1.5 py-0.5"
        >
          @ mention · /context · #refs
        </button>
        <span className="text-zinc-500 hidden md:inline">⌘K</span>
      </div>

      {/* Terminal hosts — both stay mounted; visibility toggled by tab. */}
      <div className="flex-1 min-h-0 relative">
        {projectRoot && (
          <TerminalView
            id={CLAUDE_ID}
            cwd={projectRoot}
            visible={activeTab === CLAUDE_ID}
            autoCommand={claudeAutoCmd}
            onReady={handleClaudeReady}
            onUnmount={handleClaudeUnmount}
          />
        )}
        {projectRoot && shellOpen && (
          <TerminalView
            id={SHELL_ID}
            cwd={projectRoot}
            visible={activeTab === SHELL_ID}
            onReady={handleShellReady}
            onUnmount={handleShellUnmount}
          />
        )}
      </div>
    </div>
  )
}
