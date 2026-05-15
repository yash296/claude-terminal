import { spawn } from 'child_process'
import { existsSync, statSync } from 'fs'
import { join } from 'path'
import type { GitStatusEntry, GitStatusSummary, GitFileDiff } from '../shared/types'

function run(cwd: string, args: string[], timeoutMs = 8000): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    const to = setTimeout(() => { try { child.kill() } catch {} }, timeoutMs)
    child.stdout.on('data', (d) => (stdout += d.toString()))
    child.stderr.on('data', (d) => (stderr += d.toString()))
    child.on('close', (code) => { clearTimeout(to); resolve({ code: code ?? -1, stdout, stderr }) })
    child.on('error', () => { clearTimeout(to); resolve({ code: -1, stdout, stderr }) })
  })
}

function isGitRepo(root: string): boolean {
  try {
    const p = join(root, '.git')
    return existsSync(p) && (statSync(p).isDirectory() || statSync(p).isFile())
  } catch {
    return false
  }
}

export async function getStatus(root: string): Promise<GitStatusSummary> {
  if (!isGitRepo(root)) {
    return { branch: null, ahead: 0, behind: 0, upstream: null, files: [], isRepo: false }
  }

  const [branchRes, statusRes] = await Promise.all([
    run(root, ['symbolic-ref', '--short', 'HEAD']),
    run(root, ['status', '--porcelain=1', '--branch'])
  ])

  const branch = branchRes.code === 0 ? branchRes.stdout.trim() : null

  const files: GitStatusEntry[] = []
  let ahead = 0
  let behind = 0
  let upstream: string | null = null

  if (statusRes.code === 0) {
    const lines = statusRes.stdout.split('\n')
    for (const line of lines) {
      if (!line) continue
      if (line.startsWith('##')) {
        // ## branch...origin/branch [ahead 1, behind 2]
        const m = line.match(/##\s+([^\s.]+)(?:\.\.\.([^\s]+))?(?:\s+\[(.*)\])?/)
        if (m) {
          upstream = m[2] ?? null
          const bracket = m[3] ?? ''
          const a = bracket.match(/ahead (\d+)/)
          const b = bracket.match(/behind (\d+)/)
          if (a) ahead = parseInt(a[1], 10)
          if (b) behind = parseInt(b[1], 10)
        }
        continue
      }
      // XY <path>  (XY = 2 chars index/worktree)
      const index = line[0] ?? ' '
      const worktree = line[1] ?? ' '
      const path = line.slice(3)
      files.push({ path, index, worktree })
    }
  }

  return { branch, ahead, behind, upstream, files, isRepo: true }
}

export async function getDiff(root: string, path: string, staged: boolean): Promise<GitFileDiff> {
  if (!isGitRepo(root)) {
    return { path, staged, patch: '', oldContent: null, newContent: null }
  }
  const args = ['diff', '--no-color', '--no-ext-diff', '--unified=3']
  if (staged) args.push('--cached')
  args.push('--', path)
  const res = await run(root, args, 15000)
  let patch = res.code === 0 ? res.stdout : ''

  // If no patch and the file is untracked, synthesize one from current contents.
  if (!patch && !staged) {
    const lsRes = await run(root, ['ls-files', '--others', '--exclude-standard', '--', path])
    if (lsRes.code === 0 && lsRes.stdout.trim()) {
      // mark as new file
      const showNew = await run(root, ['diff', '--no-color', '--no-index', '--', '/dev/null', path])
      patch = showNew.stdout
    }
  }

  // Old + new content for diff viewer
  const [oldRes, newRes] = await Promise.all([
    run(root, ['show', staged ? `:0:${path}` : `HEAD:${path}`]),
    Promise.resolve({ code: 0, stdout: '', stderr: '' }) // placeholder
  ])

  let oldContent: string | null = oldRes.code === 0 ? oldRes.stdout : null
  let newContent: string | null = null

  if (staged) {
    // staged: new = index version (:0:path)
    const indexRes = await run(root, ['show', `:0:${path}`])
    if (indexRes.code === 0) newContent = indexRes.stdout
    const headRes = await run(root, ['show', `HEAD:${path}`])
    oldContent = headRes.code === 0 ? headRes.stdout : ''
  } else {
    // unstaged: new = current worktree contents (read via git)
    const fullPath = join(root, path)
    try {
      const { readFile } = await import('fs/promises')
      newContent = await readFile(fullPath, 'utf-8')
    } catch {
      newContent = null
    }
    if (oldContent === null) oldContent = ''
  }

  return { path, staged, patch, oldContent: oldContent ?? '', newContent: newContent ?? '' }
}

export async function discardFile(root: string, path: string, staged: boolean): Promise<{ ok: boolean; error?: string }> {
  if (!isGitRepo(root)) return { ok: false, error: 'not a git repo' }
  const args = staged ? ['restore', '--staged', '--', path] : ['checkout', '--', path]
  const res = await run(root, args, 15000)
  if (res.code !== 0) return { ok: false, error: res.stderr || 'git command failed' }
  return { ok: true }
}

export async function stageFile(root: string, path: string): Promise<{ ok: boolean; error?: string }> {
  if (!isGitRepo(root)) return { ok: false, error: 'not a git repo' }
  const res = await run(root, ['add', '--', path], 15000)
  if (res.code !== 0) return { ok: false, error: res.stderr || 'git command failed' }
  return { ok: true }
}

export async function getHeadCommit(root: string): Promise<string | null> {
  if (!isGitRepo(root)) return null
  const res = await run(root, ['rev-parse', 'HEAD'])
  return res.code === 0 ? res.stdout.trim() : null
}
