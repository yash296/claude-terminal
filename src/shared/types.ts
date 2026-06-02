export interface DirEntry {
  name: string
  path: string
  isDirectory: boolean
}

export interface ProjectState {
  rootPath: string
  openFiles: string[]
  activeFile: string | null
}

export interface AppPersistedState {
  recentProjects: string[]
  lastProject: string | null
  projects: Record<string, ProjectState>
  layout: {
    leftWidth: number
    bottomHeight: number
    rightWidth: number
    rightOpen: boolean
    editorOpen: boolean
  }
  layoutSchemaVersion?: number
}

export interface ClaudeCliInfo {
  found: boolean
  path: string | null
  version: string | null
}

export interface CodeReference {
  filePath: string
  relativePath: string
  startLine: number
  endLine: number
  text: string
  language: string
}

// --- Session timeline -------------------------------------------------------

export type SessionEventKind =
  | 'send'           // user staged-payload sent to terminal
  | 'open'           // user opened a file
  | 'reference'      // user staged a code reference
  | 'image'          // user staged an image
  | 'paste'          // smart-paste detected
  | 'checkpoint'     // session checkpoint created

export interface SessionEvent {
  id: string
  ts: number
  kind: SessionEventKind
  summary: string
  payload?: string             // full text (e.g. prompt body), optional
  files?: string[]             // referenced file paths
  branch?: string              // git branch at time of event
  meta?: Record<string, unknown>
}

// --- Working set ------------------------------------------------------------

export interface WorkingSetEntry {
  path: string                 // absolute path
  hits: number                 // total references in this project's history
  lastTouchedTs: number
  source: ('open' | 'reference' | 'paste' | 'git')[]
}

// --- Context packs ----------------------------------------------------------

export interface ContextPack {
  name: string                 // e.g. "frontend", "infra"
  description?: string
  files: string[]              // relative paths
  notes?: string               // free-form text to inject
}

// --- Checkpoints ------------------------------------------------------------

export interface SessionCheckpoint {
  id: string
  name: string
  ts: number
  branch: string | null
  commit: string | null
  openFiles: string[]
  activeFile: string | null
  stagedSnapshot: { kind: string; label: string; payload: string }[]
  eventCount: number           // last N events captured at checkpoint time
}

// --- Git --------------------------------------------------------------------

export interface GitStatusEntry {
  path: string                 // relative path
  index: string                // staged status char (' ', 'M', 'A', 'D', '?', ...)
  worktree: string             // worktree status char
}

export interface GitStatusSummary {
  branch: string | null
  ahead: number
  behind: number
  upstream: string | null
  files: GitStatusEntry[]
  isRepo: boolean
}

export interface GitFileDiff {
  path: string
  staged: boolean
  patch: string                // unified diff
  oldContent: string | null
  newContent: string | null
}

// --- File index -------------------------------------------------------------

export interface IndexedFile {
  path: string                 // absolute
  rel: string                  // relative to project root
  mtime: number
}

// --- Content search ---------------------------------------------------------

export interface SearchMatch {
  line: number                 // 1-based line number
  column: number               // 1-based column of the match start
  length: number               // length of the matched text
  lineText: string             // the (possibly truncated) line content for preview
}

export interface SearchFileResult {
  path: string                 // absolute
  rel: string                  // relative to project root
  matches: SearchMatch[]
}

export interface SearchOptions {
  caseSensitive?: boolean
}
