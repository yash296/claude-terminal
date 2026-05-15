import Store from 'electron-store'
import { AppPersistedState } from '../shared/types'

const defaults: AppPersistedState = {
  recentProjects: [],
  lastProject: null,
  projects: {},
  layout: { leftWidth: 240, bottomHeight: 320, rightWidth: 320, rightOpen: true }
}

export const store = new Store<AppPersistedState>({ defaults, name: 'app-state' })

// Migration for users with the older 2-field layout shape.
const existing = store.get('layout') as Partial<AppPersistedState['layout']>
if (existing.rightWidth === undefined || existing.rightOpen === undefined) {
  store.set('layout', { ...defaults.layout, ...existing })
}

export function addRecentProject(path: string): void {
  const recents = store.get('recentProjects').filter((p) => p !== path)
  recents.unshift(path)
  store.set('recentProjects', recents.slice(0, 10))
  store.set('lastProject', path)
}

export function getProjectState(rootPath: string) {
  const projects = store.get('projects')
  return projects[rootPath] ?? { rootPath, openFiles: [], activeFile: null }
}

export function setProjectState(rootPath: string, state: Partial<{ openFiles: string[]; activeFile: string | null }>) {
  const projects = store.get('projects')
  const existing = projects[rootPath] ?? { rootPath, openFiles: [], activeFile: null }
  projects[rootPath] = { ...existing, ...state, rootPath }
  store.set('projects', projects)
}
