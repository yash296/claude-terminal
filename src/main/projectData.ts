import { readFile, writeFile, mkdir, readdir, unlink, appendFile, stat } from 'fs/promises'
import { join, resolve, sep, relative } from 'path'
import type {
  SessionEvent,
  WorkingSetEntry,
  ContextPack,
  SessionCheckpoint
} from '../shared/types'

const DIR = '.claude-terminal'
const EVENTS_FILE = 'session.jsonl'
const WORKING_SET_FILE = 'working-set.json'
const PACKS_DIR = 'packs'
const CHECKPOINTS_DIR = 'checkpoints'
const MAX_EVENTS = 500

function isInside(child: string, parent: string): boolean {
  const rel = relative(parent, child)
  return !rel.startsWith('..') && !rel.startsWith(sep) && !rel.includes(`..${sep}`)
}

function ensureInside(root: string, candidate: string): string {
  const abs = resolve(candidate)
  if (!isInside(abs, resolve(root))) {
    throw new Error('Refusing to access path outside project root')
  }
  return abs
}

async function ensureDir(p: string): Promise<void> {
  await mkdir(p, { recursive: true })
}

// --- Session events --------------------------------------------------------

export async function appendSessionEvent(root: string, ev: SessionEvent): Promise<void> {
  const dir = ensureInside(root, join(root, DIR))
  await ensureDir(dir)
  const file = join(dir, EVENTS_FILE)
  await appendFile(file, JSON.stringify(ev) + '\n', 'utf-8')
}

export async function readSessionEvents(root: string): Promise<SessionEvent[]> {
  const file = join(root, DIR, EVENTS_FILE)
  try {
    const txt = await readFile(file, 'utf-8')
    const lines = txt.split('\n').filter((l) => l.trim())
    const out: SessionEvent[] = []
    for (const line of lines) {
      try { out.push(JSON.parse(line) as SessionEvent) } catch { /* skip */ }
    }
    // Cap memory usage; keep most recent.
    if (out.length > MAX_EVENTS) return out.slice(out.length - MAX_EVENTS)
    return out
  } catch {
    return []
  }
}

export async function clearSessionEvents(root: string): Promise<void> {
  const file = join(root, DIR, EVENTS_FILE)
  try { await unlink(file) } catch { /* ignore */ }
}

// --- Working set -----------------------------------------------------------

export async function readWorkingSet(root: string): Promise<WorkingSetEntry[]> {
  const file = join(root, DIR, WORKING_SET_FILE)
  try {
    const txt = await readFile(file, 'utf-8')
    return JSON.parse(txt) as WorkingSetEntry[]
  } catch {
    return []
  }
}

export async function writeWorkingSet(root: string, entries: WorkingSetEntry[]): Promise<void> {
  const dir = ensureInside(root, join(root, DIR))
  await ensureDir(dir)
  await writeFile(join(dir, WORKING_SET_FILE), JSON.stringify(entries, null, 2), 'utf-8')
}

// --- Context packs ---------------------------------------------------------

export async function listPacks(root: string): Promise<ContextPack[]> {
  const dir = join(root, DIR, PACKS_DIR)
  try {
    const entries = await readdir(dir)
    const out: ContextPack[] = []
    for (const f of entries) {
      if (!f.endsWith('.json')) continue
      try {
        const txt = await readFile(join(dir, f), 'utf-8')
        out.push(JSON.parse(txt) as ContextPack)
      } catch { /* skip */ }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name))
  } catch {
    return []
  }
}

export async function savePack(root: string, pack: ContextPack): Promise<void> {
  const dir = ensureInside(root, join(root, DIR, PACKS_DIR))
  await ensureDir(dir)
  const safe = pack.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  await writeFile(join(dir, `${safe}.json`), JSON.stringify(pack, null, 2), 'utf-8')
}

export async function deletePack(root: string, name: string): Promise<void> {
  const safe = name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const file = join(root, DIR, PACKS_DIR, `${safe}.json`)
  try { await unlink(file) } catch { /* ignore */ }
}

// --- Checkpoints -----------------------------------------------------------

export async function listCheckpoints(root: string): Promise<SessionCheckpoint[]> {
  const dir = join(root, DIR, CHECKPOINTS_DIR)
  try {
    const entries = await readdir(dir)
    const out: SessionCheckpoint[] = []
    for (const f of entries) {
      if (!f.endsWith('.json')) continue
      try {
        const txt = await readFile(join(dir, f), 'utf-8')
        out.push(JSON.parse(txt) as SessionCheckpoint)
      } catch { /* skip */ }
    }
    return out.sort((a, b) => b.ts - a.ts)
  } catch {
    return []
  }
}

export async function saveCheckpoint(root: string, cp: SessionCheckpoint): Promise<void> {
  const dir = ensureInside(root, join(root, DIR, CHECKPOINTS_DIR))
  await ensureDir(dir)
  await writeFile(join(dir, `${cp.id}.json`), JSON.stringify(cp, null, 2), 'utf-8')
}

export async function deleteCheckpoint(root: string, id: string): Promise<void> {
  const safe = id.replace(/[^a-zA-Z0-9._-]/g, '_')
  const file = join(root, DIR, CHECKPOINTS_DIR, `${safe}.json`)
  try { await unlink(file) } catch { /* ignore */ }
}

// --- Helpers ---------------------------------------------------------------

export async function projectDataExists(root: string): Promise<boolean> {
  try {
    const s = await stat(join(root, DIR))
    return s.isDirectory()
  } catch {
    return false
  }
}
