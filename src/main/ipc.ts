import { BrowserWindow, dialog, ipcMain } from 'electron'
import { readFile, readdir, stat, mkdir, writeFile } from 'fs/promises'
import { join, resolve, sep, relative } from 'path'
import { DirEntry, SessionEvent, WorkingSetEntry, ContextPack, SessionCheckpoint } from '../shared/types'
import { addRecentProject, getProjectState, setProjectState, store } from './store'
import { detectClaudeCli } from './claudeCli'
import { createPty, killAllPtys, killPty, resizePty, writePty } from './pty'
import {
  appendSessionEvent, readSessionEvents, clearSessionEvents,
  readWorkingSet, writeWorkingSet,
  listPacks, savePack, deletePack,
  listCheckpoints, saveCheckpoint, deleteCheckpoint
} from './projectData'
import { buildIndex, invalidate } from './fileIndex'
import { searchContent } from './contentSearch'
import { getStatus, getDiff, discardFile, stageFile, getHeadCommit } from './git'

function isPathInside(child: string, parent: string): boolean {
  const rel = relative(parent, child)
  return !rel.startsWith('..') && !rel.startsWith(sep) && !rel.includes(`..${sep}`)
}

const IGNORE_DIRS = new Set(['.git', 'node_modules', '.next', 'dist', 'out', '.turbo', '.cache', '.DS_Store'])

export function registerIpcHandlers(getWindow: () => BrowserWindow | null): void {
  ipcMain.handle('dialog:openDirectory', async () => {
    const win = getWindow()
    if (!win) return null
    const result = await dialog.showOpenDialog(win, { properties: ['openDirectory'] })
    if (result.canceled || !result.filePaths[0]) return null
    const path = result.filePaths[0]
    addRecentProject(path)
    return path
  })

  ipcMain.handle('fs:readDir', async (_e, dirPath: string): Promise<DirEntry[]> => {
    const entries = await readdir(dirPath, { withFileTypes: true })
    return entries
      .filter((e) => !IGNORE_DIRS.has(e.name))
      .map((e) => ({
        name: e.name,
        path: join(dirPath, e.name),
        isDirectory: e.isDirectory()
      }))
      .sort((a, b) => {
        if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
        return a.name.localeCompare(b.name)
      })
  })

  ipcMain.handle('fs:readFile', async (_e, filePath: string): Promise<string> => {
    const s = await stat(filePath)
    if (s.size > 5 * 1024 * 1024) throw new Error('File too large (>5MB)')
    return readFile(filePath, 'utf-8')
  })

  ipcMain.handle('fs:writeFile', async (_e, filePath: string, content: string): Promise<void> => {
    if (typeof content !== 'string') throw new Error('Content must be a string')
    if (Buffer.byteLength(content, 'utf-8') > 5 * 1024 * 1024) throw new Error('File too large (>5MB)')
    await writeFile(filePath, content, 'utf-8')
  })

  ipcMain.handle('fs:saveDroppedImage', async (_e, args: { projectRoot: string; name: string; dataBase64: string }) => {
    const dir = join(args.projectRoot, '.claude-terminal', 'dropped')
    await mkdir(dir, { recursive: true })
    const safeName = args.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const filename = `${Date.now()}-${safeName}`
    const fullPath = join(dir, filename)
    if (!isPathInside(resolve(fullPath), resolve(args.projectRoot))) {
      throw new Error('Refusing to write outside project root')
    }
    const buf = Buffer.from(args.dataBase64, 'base64')
    await writeFile(fullPath, buf)
    return fullPath
  })

  ipcMain.handle('claude:detect', () => detectClaudeCli())

  ipcMain.handle('store:get', () => ({
    recentProjects: store.get('recentProjects'),
    lastProject: store.get('lastProject'),
    layout: store.get('layout')
  }))

  ipcMain.handle('store:getProject', (_e, rootPath: string) => getProjectState(rootPath))
  ipcMain.handle('store:setProject', (_e, rootPath: string, state: { openFiles?: string[]; activeFile?: string | null }) => {
    setProjectState(rootPath, state)
  })
  ipcMain.handle('store:setLayout', (_e, layout: { leftWidth: number; bottomHeight: number; rightWidth: number; rightOpen: boolean }) => {
    store.set('layout', layout)
  })

  ipcMain.handle('pty:create', (_e, args: { id: string; cwd: string; cols: number; rows: number }) => {
    return createPty({ ...args, getWindow })
  })
  ipcMain.handle('pty:write', (_e, id: string, data: string) => writePty(id, data))
  ipcMain.handle('pty:resize', (_e, id: string, cols: number, rows: number) => resizePty(id, cols, rows))
  ipcMain.handle('pty:kill', (_e, id: string) => killPty(id))

  // --- Session timeline ----------------------------------------------------
  ipcMain.handle('session:append', (_e, root: string, ev: SessionEvent) => appendSessionEvent(root, ev))
  ipcMain.handle('session:read', (_e, root: string) => readSessionEvents(root))
  ipcMain.handle('session:clear', (_e, root: string) => clearSessionEvents(root))

  // --- Working set ---------------------------------------------------------
  ipcMain.handle('workingset:read', (_e, root: string) => readWorkingSet(root))
  ipcMain.handle('workingset:write', (_e, root: string, entries: WorkingSetEntry[]) => writeWorkingSet(root, entries))

  // --- Context packs -------------------------------------------------------
  ipcMain.handle('packs:list', (_e, root: string) => listPacks(root))
  ipcMain.handle('packs:save', (_e, root: string, pack: ContextPack) => savePack(root, pack))
  ipcMain.handle('packs:delete', (_e, root: string, name: string) => deletePack(root, name))

  // --- Checkpoints ---------------------------------------------------------
  ipcMain.handle('checkpoints:list', (_e, root: string) => listCheckpoints(root))
  ipcMain.handle('checkpoints:save', (_e, root: string, cp: SessionCheckpoint) => saveCheckpoint(root, cp))
  ipcMain.handle('checkpoints:delete', (_e, root: string, id: string) => deleteCheckpoint(root, id))

  // --- File index ----------------------------------------------------------
  ipcMain.handle('index:build', (_e, root: string, force?: boolean) => buildIndex(root, !!force))
  ipcMain.handle('index:invalidate', (_e, root: string) => invalidate(root))

  // --- Content search ------------------------------------------------------
  ipcMain.handle('search:content', (_e, root: string, query: string, opts?: { caseSensitive?: boolean }) =>
    searchContent(root, query, opts))

  // --- Git -----------------------------------------------------------------
  ipcMain.handle('git:status', (_e, root: string) => getStatus(root))
  ipcMain.handle('git:diff', (_e, root: string, path: string, staged: boolean) => getDiff(root, path, staged))
  ipcMain.handle('git:discard', (_e, root: string, path: string, staged: boolean) => discardFile(root, path, staged))
  ipcMain.handle('git:stage', (_e, root: string, path: string) => stageFile(root, path))
  ipcMain.handle('git:head', (_e, root: string) => getHeadCommit(root))

  process.on('exit', killAllPtys)
}
