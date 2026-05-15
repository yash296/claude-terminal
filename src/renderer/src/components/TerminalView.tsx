import { useCallback, useEffect, useRef } from 'react'
import { Terminal } from 'xterm'
import { FitAddon } from 'xterm-addon-fit'

interface Props {
  id: string                              // pty id, must be stable per instance
  cwd: string                             // project root
  visible: boolean                        // whether the parent tab is showing this terminal
  autoCommand?: string                    // optional command typed after launch (e.g. "claude\r")
  onReady?: (send: (data: string) => void) => void
  onUnmount?: () => void
}

// Single terminal instance bound to one pty. Kept alive even when not visible
// (hidden via CSS) so scrollback / running processes survive tab switches.
export function TerminalView({ id, cwd, visible, autoCommand, onReady, onUnmount }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)

  // (Re)create pty + xterm whenever the project root changes.
  useEffect(() => {
    if (!cwd || !containerRef.current) return

    const term = new Terminal({
      fontSize: 13,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      theme: { background: '#1e1e1e', foreground: '#e4e4e7' },
      cursorBlink: true,
      allowProposedApi: true
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(containerRef.current)
    try { fit.fit() } catch { /* container may be hidden */ }
    termRef.current = term
    fitRef.current = fit

    let disposed = false

    void window.api.pty.create({
      id,
      cwd,
      cols: Math.max(1, term.cols),
      rows: Math.max(1, term.rows)
    }).then(() => {
      if (disposed) return
      if (autoCommand) {
        setTimeout(() => { void window.api.pty.write(id, autoCommand) }, 400)
      }
    })

    const offData = window.api.pty.onData(id, (data) => term.write(data))
    const offExit = window.api.pty.onExit(id, () => term.write('\r\n[process exited]\r\n'))
    const inputDisp = term.onData((data) => window.api.pty.write(id, data))
    const resizeDisp = term.onResize(({ cols, rows }) => window.api.pty.resize(id, cols, rows))

    const ro = new ResizeObserver(() => { try { fit.fit() } catch {} })
    ro.observe(containerRef.current)

    const send = (data: string) => {
      void window.api.pty.write(id, data)
      term.focus()
    }
    onReady?.(send)

    return () => {
      disposed = true
      offData()
      offExit()
      inputDisp.dispose()
      resizeDisp.dispose()
      ro.disconnect()
      term.dispose()
      void window.api.pty.kill(id)
      termRef.current = null
      fitRef.current = null
      onUnmount?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cwd, id])

  // Refit + focus when this terminal becomes visible (tab switch).
  useEffect(() => {
    if (!visible) return
    const t = setTimeout(() => {
      try { fitRef.current?.fit() } catch {}
      termRef.current?.focus()
    }, 30)
    return () => clearTimeout(t)
  }, [visible])

  const onMouseDown = useCallback(() => termRef.current?.focus(), [])

  return (
    <div
      ref={containerRef}
      onMouseDown={onMouseDown}
      className="h-full w-full allow-select px-2 pt-2"
      style={{ display: visible ? 'block' : 'none' }}
    />
  )
}
