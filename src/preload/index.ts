import { contextBridge, ipcRenderer } from 'electron'
import type {
  DirEntry, ClaudeCliInfo, AppPersistedState, ProjectState,
  SessionEvent, WorkingSetEntry, ContextPack, SessionCheckpoint,
  IndexedFile, GitStatusSummary, GitFileDiff,
  SearchFileResult, SearchOptions
} from '../shared/types'

const api = {
  openDirectory: (): Promise<string | null> => ipcRenderer.invoke('dialog:openDirectory'),
  readDir: (path: string): Promise<DirEntry[]> => ipcRenderer.invoke('fs:readDir', path),
  readFile: (path: string): Promise<string> => ipcRenderer.invoke('fs:readFile', path),
  writeFile: (path: string, content: string): Promise<void> => ipcRenderer.invoke('fs:writeFile', path, content),
  saveDroppedImage: (args: { projectRoot: string; name: string; dataBase64: string }): Promise<string> =>
    ipcRenderer.invoke('fs:saveDroppedImage', args),

  detectClaude: (): Promise<ClaudeCliInfo> => ipcRenderer.invoke('claude:detect'),

  store: {
    get: (): Promise<Pick<AppPersistedState, 'recentProjects' | 'lastProject' | 'layout'>> =>
      ipcRenderer.invoke('store:get'),
    getProject: (rootPath: string): Promise<ProjectState> =>
      ipcRenderer.invoke('store:getProject', rootPath),
    setProject: (rootPath: string, state: { openFiles?: string[]; activeFile?: string | null }): Promise<void> =>
      ipcRenderer.invoke('store:setProject', rootPath, state),
    setLayout: (layout: AppPersistedState['layout']): Promise<void> =>
      ipcRenderer.invoke('store:setLayout', layout)
  },

  pty: {
    create: (args: { id: string; cwd: string; cols: number; rows: number }): Promise<{ ok: true } | { ok: false; error: string }> =>
      ipcRenderer.invoke('pty:create', args),
    write: (id: string, data: string): Promise<void> => ipcRenderer.invoke('pty:write', id, data),
    resize: (id: string, cols: number, rows: number): Promise<void> =>
      ipcRenderer.invoke('pty:resize', id, cols, rows),
    kill: (id: string): Promise<void> => ipcRenderer.invoke('pty:kill', id),
    onData: (id: string, cb: (data: string) => void): (() => void) => {
      const ch = `pty:data:${id}`
      const handler = (_: unknown, data: string): void => cb(data)
      ipcRenderer.on(ch, handler)
      return () => ipcRenderer.removeListener(ch, handler)
    },
    onExit: (id: string, cb: (code: number) => void): (() => void) => {
      const ch = `pty:exit:${id}`
      const handler = (_: unknown, code: number): void => cb(code)
      ipcRenderer.on(ch, handler)
      return () => ipcRenderer.removeListener(ch, handler)
    }
  },

  session: {
    append: (root: string, ev: SessionEvent): Promise<void> => ipcRenderer.invoke('session:append', root, ev),
    read: (root: string): Promise<SessionEvent[]> => ipcRenderer.invoke('session:read', root),
    clear: (root: string): Promise<void> => ipcRenderer.invoke('session:clear', root)
  },

  workingSet: {
    read: (root: string): Promise<WorkingSetEntry[]> => ipcRenderer.invoke('workingset:read', root),
    write: (root: string, entries: WorkingSetEntry[]): Promise<void> => ipcRenderer.invoke('workingset:write', root, entries)
  },

  packs: {
    list: (root: string): Promise<ContextPack[]> => ipcRenderer.invoke('packs:list', root),
    save: (root: string, pack: ContextPack): Promise<void> => ipcRenderer.invoke('packs:save', root, pack),
    remove: (root: string, name: string): Promise<void> => ipcRenderer.invoke('packs:delete', root, name)
  },

  checkpoints: {
    list: (root: string): Promise<SessionCheckpoint[]> => ipcRenderer.invoke('checkpoints:list', root),
    save: (root: string, cp: SessionCheckpoint): Promise<void> => ipcRenderer.invoke('checkpoints:save', root, cp),
    remove: (root: string, id: string): Promise<void> => ipcRenderer.invoke('checkpoints:delete', root, id)
  },

  fileIndex: {
    build: (root: string, force?: boolean): Promise<IndexedFile[]> => ipcRenderer.invoke('index:build', root, force),
    invalidate: (root: string): Promise<void> => ipcRenderer.invoke('index:invalidate', root)
  },

  search: {
    content: (root: string, query: string, opts?: SearchOptions): Promise<SearchFileResult[]> =>
      ipcRenderer.invoke('search:content', root, query, opts)
  },

  git: {
    status: (root: string): Promise<GitStatusSummary> => ipcRenderer.invoke('git:status', root),
    diff: (root: string, path: string, staged: boolean): Promise<GitFileDiff> => ipcRenderer.invoke('git:diff', root, path, staged),
    discard: (root: string, path: string, staged: boolean): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('git:discard', root, path, staged),
    stage: (root: string, path: string): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('git:stage', root, path),
    head: (root: string): Promise<string | null> => ipcRenderer.invoke('git:head', root)
  }
}

contextBridge.exposeInMainWorld('api', api)

export type Api = typeof api
