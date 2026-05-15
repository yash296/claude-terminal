import { BrowserWindow, app } from 'electron'
import { existsSync, statSync } from 'fs'
import * as pty from 'node-pty'
import { homedir } from 'os'

interface PtySession {
  proc: pty.IPty
  id: string
}

const sessions = new Map<string, PtySession>()

function sanitizeEnv(extra: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === 'string') out[k] = v
  }
  for (const [k, v] of Object.entries(extra)) out[k] = v
  return out
}

function resolveShell(): string {
  if (process.platform === 'win32') {
    return process.env.COMSPEC || 'powershell.exe'
  }
  const candidates = [process.env.SHELL, '/bin/zsh', '/bin/bash', '/bin/sh'].filter(Boolean) as string[]
  for (const c of candidates) {
    try {
      if (existsSync(c) && statSync(c).isFile()) return c
    } catch { /* ignore */ }
  }
  return '/bin/sh'
}

function resolveCwd(requested: string): string {
  try {
    if (existsSync(requested) && statSync(requested).isDirectory()) return requested
  } catch { /* ignore */ }
  return homedir() || app.getPath('home')
}

export function createPty(opts: {
  id: string
  cwd: string
  cols: number
  rows: number
  getWindow: () => BrowserWindow | null
}): { ok: true } | { ok: false; error: string } {
  const shell = resolveShell()
  const cwd = resolveCwd(opts.cwd)
  const args = process.platform === 'win32' ? [] : ['-l']

  // If a session already exists for this id (e.g. caller raced two creates),
  // kill the old one so we don't orphan the proc.
  const existing = sessions.get(opts.id)
  if (existing) {
    try { existing.proc.kill() } catch { /* ignore */ }
    sessions.delete(opts.id)
  }

  try {
    const proc = pty.spawn(shell, args, {
      name: 'xterm-256color',
      cols: Math.max(1, opts.cols || 80),
      rows: Math.max(1, opts.rows || 24),
      cwd,
      env: sanitizeEnv({ TERM: 'xterm-256color' })
    })

    proc.onData((data) => {
      // Only forward if this proc is still the current session for the id.
      // Prevents stale data from a killed-but-not-yet-reaped pty (e.g. after a
      // StrictMode-induced remount) leaking into the new session's xterm.
      if (sessions.get(opts.id)?.proc !== proc) return
      opts.getWindow()?.webContents.send(`pty:data:${opts.id}`, data)
    })
    proc.onExit(({ exitCode }) => {
      // If we've been replaced (kill + immediate respawn under the same id),
      // stay silent. Otherwise the new session would receive a phantom exit
      // event AND its sessions entry would be wiped by the delete below.
      if (sessions.get(opts.id)?.proc !== proc) return
      opts.getWindow()?.webContents.send(`pty:exit:${opts.id}`, exitCode)
      sessions.delete(opts.id)
    })

    sessions.set(opts.id, { proc, id: opts.id })
    return { ok: true }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    const detail = `Failed to spawn shell "${shell}" in "${cwd}": ${msg}`
    console.error('[pty]', detail)
    opts.getWindow()?.webContents.send(`pty:data:${opts.id}`, `\r\n\x1b[31m${detail}\x1b[0m\r\n`)
    opts.getWindow()?.webContents.send(`pty:exit:${opts.id}`, -1)
    return { ok: false, error: detail }
  }
}

export function writePty(id: string, data: string): void {
  sessions.get(id)?.proc.write(data)
}

export function resizePty(id: string, cols: number, rows: number): void {
  try { sessions.get(id)?.proc.resize(cols, rows) } catch {}
}

export function killPty(id: string): void {
  const s = sessions.get(id)
  if (!s) return
  try { s.proc.kill() } catch {}
  sessions.delete(id)
}

export function killAllPtys(): void {
  for (const id of [...sessions.keys()]) killPty(id)
}
