import { spawn } from 'child_process'
import { existsSync, statSync } from 'fs'
import { homedir } from 'os'
import { delimiter, join } from 'path'
import { ClaudeCliInfo } from '../shared/types'

// When a macOS/Linux GUI app is launched from Finder/Dock (not a terminal), it
// inherits only a minimal PATH. The user's real PATH lives in their shell
// profile (.zshrc, .bash_profile, nvm, etc.). Resolve it once by asking an
// interactive login shell to print $PATH, then merge it into process.env so
// detection — and any other child spawns — can find user-installed binaries.
let resolvedPathPromise: Promise<void> | null = null

function readShellPath(): Promise<string | null> {
  if (process.platform === 'win32') return Promise.resolve(null)
  return new Promise((resolve) => {
    const shell = process.env.SHELL || '/bin/zsh'
    const marker = '___CT_PATH___'
    // -i -l -c → interactive login shell sources both .zprofile and .zshrc,
    // matching what the user sees in their own terminal.
    const child = spawn(shell, ['-ilc', `printf '%s' "${marker}$PATH${marker}"`], {
      stdio: ['ignore', 'pipe', 'ignore'],
      env: process.env
    })
    let out = ''
    child.stdout.on('data', (d) => (out += d.toString()))
    child.on('close', () => {
      const m = out.match(new RegExp(`${marker}(.*?)${marker}`, 's'))
      resolve(m && m[1].trim() ? m[1].trim() : null)
    })
    child.on('error', () => resolve(null))
    setTimeout(() => {
      try { child.kill() } catch { /* ignore */ }
      resolve(null)
    }, 4000)
  })
}

function ensureUserPath(): Promise<void> {
  if (!resolvedPathPromise) {
    resolvedPathPromise = (async () => {
      const shellPath = await readShellPath()
      const parts = new Set((process.env.PATH || '').split(delimiter).filter(Boolean))
      if (shellPath) for (const p of shellPath.split(delimiter)) if (p) parts.add(p)
      // Always include common install dirs as a safety net, even if the shell
      // probe failed (e.g. a custom $SHELL that doesn't support -ilc).
      for (const p of commonBinDirs()) parts.add(p)
      process.env.PATH = [...parts].join(delimiter)
    })()
  }
  return resolvedPathPromise
}

function commonBinDirs(): string[] {
  const home = homedir()
  return [
    join(home, '.local', 'bin'),
    join(home, '.claude', 'local'),         // Claude Code local install
    join(home, 'bin'),
    join(home, '.bun', 'bin'),
    join(home, '.deno', 'bin'),
    join(home, '.volta', 'bin'),
    '/opt/homebrew/bin',                     // Apple Silicon Homebrew
    '/usr/local/bin',                        // Intel Homebrew / npm global
    '/usr/bin',
    '/bin'
  ]
}

// Direct filesystem probe for the binary in well-known locations — the most
// reliable fallback when PATH resolution comes up empty.
function probeKnownLocations(cmd: string): string | null {
  for (const dir of commonBinDirs()) {
    const full = join(dir, cmd)
    try {
      if (existsSync(full) && statSync(full).isFile()) return full
    } catch { /* ignore */ }
  }
  return null
}

function which(cmd: string): Promise<string | null> {
  return new Promise((resolve) => {
    const finder = process.platform === 'win32' ? 'where' : 'which'
    const child = spawn(finder, [cmd], {
      stdio: ['ignore', 'pipe', 'ignore'],
      env: process.env // already enriched by ensureUserPath()
    })
    let out = ''
    child.stdout.on('data', (d) => (out += d.toString()))
    child.on('close', (code) => {
      if (code === 0 && out.trim()) resolve(out.trim().split('\n')[0])
      else resolve(null)
    })
    child.on('error', () => resolve(null))
  })
}

function version(binPath: string): Promise<string | null> {
  return new Promise((resolve) => {
    const child = spawn(binPath, ['--version'], { stdio: ['ignore', 'pipe', 'ignore'], env: process.env })
    let out = ''
    child.stdout.on('data', (d) => (out += d.toString()))
    child.on('close', () => resolve(out.trim() || null))
    child.on('error', () => resolve(null))
    setTimeout(() => {
      try { child.kill() } catch { /* ignore */ }
      resolve(null)
    }, 3000)
  })
}

export async function detectClaudeCli(): Promise<ClaudeCliInfo> {
  await ensureUserPath()
  const found = (await which('claude')) || probeKnownLocations('claude')
  if (!found) return { found: false, path: null, version: null }
  const v = await version(found)
  return { found: true, path: found, version: v }
}
