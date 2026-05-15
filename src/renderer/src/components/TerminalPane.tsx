import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../state/AppContext'
import { ClaudeCliInfo } from '../../../shared/types'
import { TerminalView } from './TerminalView'
import { Icon } from './Icon'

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

  const sendByIdRef = useRef<Record<string, ((data: string) => void) | null>>({
    [CLAUDE_ID]: null,
    [SHELL_ID]: null
  })

  useEffect(() => {
    void window.api.detectClaude().then(setCliInfo)
  }, [])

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
    <div className="h-full flex flex-col bg-base">
      {showBanner && (
        <div className="bg-warn/10 border-b border-warn/30 px-3 py-1.5 text-[12px] text-warn/90 flex items-center gap-2">
          <Icon name="alertTriangle" size={13} />
          <span className="text-fg/80">
            <code className="bg-surface px-1 py-0.5 rounded text-[11px] font-mono">claude</code> CLI not found on PATH.{' '}
            <a href="https://docs.claude.com/en/docs/claude-code/setup" className="underline hover:text-warn" onClick={(e) => { e.preventDefault(); }}>
              Setup guide
            </a>
          </span>
          <button
            onClick={() => setBannerDismissed(true)}
            className="ml-auto text-fgDim hover:text-fg p-1 rounded hover:bg-hover cursor-pointer"
            aria-label="Dismiss"
          >
            <Icon name="x" size={11} strokeWidth={2.2} />
          </button>
        </div>
      )}

      {/* Tab bar */}
      <div className="bg-panel border-b border-border flex items-center text-[12px]">
        <button
          onClick={() => setActiveTab(CLAUDE_ID)}
          data-active={activeTab === CLAUDE_ID}
          className={`tab-underline px-3.5 py-2 flex items-center gap-1.5 row-quiet cursor-pointer ${
            activeTab === CLAUDE_ID ? 'text-fg bg-panelAlt' : 'text-fgMuted hover:text-fg hover:bg-hover/60'
          }`}
          title="Conversational session — staged content + replays send here"
        >
          <Icon name="sparkles" size={12} className="text-accent" />
          <span>Session</span>
        </button>
        {shellOpen ? (
          <button
            onClick={() => setActiveTab(SHELL_ID)}
            data-active={activeTab === SHELL_ID}
            className={`tab-underline group px-3.5 py-2 flex items-center gap-1.5 row-quiet cursor-pointer ${
              activeTab === SHELL_ID ? 'text-fg bg-panelAlt' : 'text-fgMuted hover:text-fg hover:bg-hover/60'
            }`}
            title="Plain shell for git, build, scratch commands"
          >
            <Icon name="terminal" size={12} className="text-fgDim" />
            <span>Shell</span>
            <span
              role="button"
              onClick={(e) => { e.stopPropagation(); closeShell() }}
              className="opacity-0 group-hover:opacity-100 hover:text-fg hover:bg-surface rounded p-0.5 text-fgDim ml-1 transition-opacity cursor-pointer"
              title="Close shell"
            >
              <Icon name="x" size={10} strokeWidth={2.2} />
            </span>
          </button>
        ) : (
          <button
            onClick={openShell}
            className="px-3 py-2 flex items-center gap-1.5 text-fgDim hover:text-fg hover:bg-hover/60 cursor-pointer"
            title="Open a plain shell"
          >
            <Icon name="plus" size={11} strokeWidth={2.2} />
            <span>Shell</span>
          </button>
        )}
        <span className="ml-auto pr-3 text-[11px] text-fgDim">
          {activeTab === CLAUDE_ID ? 'Staged items send here' : 'Shell · staging area still targets the session'}
        </span>
      </div>

      {/* Staging area */}
      {staged.length > 0 && (
        <div className="bg-panelAlt border-b border-border px-3 py-2 flex items-center gap-2 flex-wrap">
          <span className="text-[10px] uppercase tracking-[0.08em] text-fgDim mr-1 font-medium">Staged</span>
          {staged.map((s) => (
            <div
              key={s.id}
              className="flex items-center gap-1.5 bg-surface border border-border rounded-md px-2 py-0.5 text-[11.5px] text-fg shadow-soft"
            >
              <span className="text-fgDim">
                {s.kind === 'image' ? (
                  <Icon name="image" size={11} />
                ) : s.kind === 'code' ? (
                  <Icon name="code" size={11} />
                ) : (
                  <Icon name="pen" size={11} />
                )}
              </span>
              <span className="max-w-[200px] truncate" title={s.label}>{s.label}</span>
              <button
                className="text-fgDim hover:text-fg hover:bg-hover rounded p-0.5 transition-colors cursor-pointer"
                onClick={() => removeStaged(s.id)}
                aria-label={`Remove ${s.label}`}
              >
                <Icon name="x" size={10} strokeWidth={2.2} />
              </button>
            </div>
          ))}
          <div className="ml-auto flex items-center gap-1">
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
              className="text-[11.5px] text-fgMuted hover:text-fg hover:bg-hover px-2 py-1 rounded-md flex items-center gap-1 transition-colors cursor-pointer"
              title="Save staged items as a reusable /context pack"
            >
              <Icon name="package" size={11} />
              Save pack
            </button>
            <button
              onClick={clearStaged}
              className="text-[11.5px] text-fgMuted hover:text-fg hover:bg-hover px-2 py-1 rounded-md transition-colors cursor-pointer"
            >
              Clear
            </button>
            <button
              onClick={flushStaged}
              className="text-[11.5px] bg-accent hover:brightness-110 text-panel font-medium px-2.5 py-1 rounded-md flex items-center gap-1.5 transition-all cursor-pointer shadow-soft"
            >
              <Icon name="send" size={11} strokeWidth={2} />
              Send
              <span className="bg-panel/30 rounded px-1 text-[10px] tabular-nums">{staged.length}</span>
            </button>
          </div>
        </div>
      )}

      {/* Mention bar */}
      <div className="bg-panel border-b border-border px-3 py-1.5 flex items-center gap-2 text-[11px]">
        <button
          onClick={() => openPalette('')}
          title="Command palette (⌘K)"
          className="flex items-center gap-1.5 text-fgMuted hover:text-fg hover:bg-hover px-2 py-1 rounded-md transition-colors cursor-pointer"
        >
          <Icon name="at" size={11} />
          <span>Mention file</span>
          <span className="text-fgDim mx-1">·</span>
          <span className="text-fgDim">/context</span>
          <span className="text-fgDim mx-1">·</span>
          <span className="text-fgDim">#refs</span>
        </button>
        <kbd className="ml-auto px-1.5 py-0 rounded bg-surface text-[10px] text-fgDim border border-border">⌘K</kbd>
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
