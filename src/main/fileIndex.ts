import { readdir, stat } from 'fs/promises'
import { join, relative } from 'path'
import type { IndexedFile } from '../shared/types'

const IGNORE = new Set([
  '.git', 'node_modules', '.next', 'dist', 'out', '.turbo', '.cache',
  '.DS_Store', '.idea', '.vscode', 'coverage', '.nyc_output', 'build',
  '.parcel-cache', '.svelte-kit'
])

// Skip binary-ish extensions and very large generated artifacts when indexing.
const SKIP_EXT = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'tif', 'tiff',
  'mp4', 'mp3', 'mov', 'avi', 'mkv', 'webm', 'wav', 'flac',
  'zip', 'gz', 'tar', 'rar', '7z', 'dmg', 'pkg', 'exe', 'so', 'dll',
  'pdf', 'sketch', 'fig', 'psd', 'ai', 'eps',
  'woff', 'woff2', 'ttf', 'otf', 'eot',
  'wasm', 'a', 'o', 'class', 'pyc'
])

const MAX_ENTRIES = 50_000

const cache = new Map<string, { built: number; files: IndexedFile[] }>()

function extOf(name: string): string {
  const i = name.lastIndexOf('.')
  if (i < 0) return ''
  return name.slice(i + 1).toLowerCase()
}

async function walk(root: string, dir: string, out: IndexedFile[]): Promise<void> {
  if (out.length >= MAX_ENTRIES) return
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const e of entries) {
    if (out.length >= MAX_ENTRIES) return
    if (IGNORE.has(e.name)) continue
    const full = join(dir, e.name)
    if (e.isDirectory()) {
      await walk(root, full, out)
    } else if (e.isFile()) {
      if (SKIP_EXT.has(extOf(e.name))) continue
      let mtime = 0
      try {
        const s = await stat(full)
        if (s.size > 2 * 1024 * 1024) continue   // skip huge files
        mtime = s.mtimeMs
      } catch { continue }
      out.push({ path: full, rel: relative(root, full), mtime })
    }
  }
}

export async function buildIndex(root: string, force = false): Promise<IndexedFile[]> {
  const existing = cache.get(root)
  // Re-use cache within 30s windows unless forced.
  if (!force && existing && Date.now() - existing.built < 30_000) {
    return existing.files
  }
  const out: IndexedFile[] = []
  await walk(root, root, out)
  cache.set(root, { built: Date.now(), files: out })
  return out
}

export function invalidate(root: string): void {
  cache.delete(root)
}
