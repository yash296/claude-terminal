import Store from 'electron-store'
import { AppPersistedState } from '../shared/types'

const defaults: AppPersistedState = {
  recentProjects: [],
  lastProject: null,
  projects: {},
  // Terminal-first layout: terminal owns the full center column until a file is
  // opened. File tree narrow (P3), right panel wider (P2), editor collapsed.
  layout: { leftWidth: 170, bottomHeight: 280, rightWidth: 440, rightOpen: true, editorOpen: false }
}

export const store = new Store<AppPersistedState>({ defaults, name: 'app-state' })

// Forward-fill any missing layout fields from defaults.
const existing = store.get('layout') as Partial<AppPersistedState['layout']>
if (
  existing.rightWidth === undefined ||
  existing.rightOpen === undefined ||
  existing.editorOpen === undefined
) {
  store.set('layout', { ...defaults.layout, ...existing })
}

// One-time migration to the terminal-first layout. Bump this when the priority
// model changes meaningfully; the migration force-collapses the editor drawer
// so users immediately see the new model. Per-pane sizes the user customized
// are preserved.
const LAYOUT_SCHEMA_VERSION = 2
if ((store.get('layoutSchemaVersion') ?? 1) < LAYOUT_SCHEMA_VERSION) {
  const cur = store.get('layout')
  store.set('layout', { ...cur, editorOpen: false })
  store.set('layoutSchemaVersion', LAYOUT_SCHEMA_VERSION)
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
