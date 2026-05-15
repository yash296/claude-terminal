import { spawn } from 'child_process'
import { ClaudeCliInfo } from '../shared/types'

function which(cmd: string): Promise<string | null> {
  return new Promise((resolve) => {
    const finder = process.platform === 'win32' ? 'where' : 'which'
    const shell = process.env.SHELL || '/bin/zsh'
    // Use a login shell so PATH from user's profile (nvm, brew, etc.) is loaded.
    const child = spawn(shell, ['-l', '-c', `${finder} ${cmd}`], { stdio: ['ignore', 'pipe', 'ignore'] })
    let out = ''
    child.stdout.on('data', (d) => (out += d.toString()))
    child.on('close', (code) => {
      if (code === 0 && out.trim()) {
        resolve(out.trim().split('\n')[0])
      } else {
        resolve(null)
      }
    })
    child.on('error', () => resolve(null))
  })
}

function version(binPath: string): Promise<string | null> {
  return new Promise((resolve) => {
    const child = spawn(binPath, ['--version'], { stdio: ['ignore', 'pipe', 'ignore'] })
    let out = ''
    child.stdout.on('data', (d) => (out += d.toString()))
    child.on('close', () => resolve(out.trim() || null))
    child.on('error', () => resolve(null))
    setTimeout(() => {
      try { child.kill() } catch {}
      resolve(null)
    }, 3000)
  })
}

export async function detectClaudeCli(): Promise<ClaudeCliInfo> {
  const found = await which('claude')
  if (!found) return { found: false, path: null, version: null }
  const v = await version(found)
  return { found: true, path: found, version: v }
}
