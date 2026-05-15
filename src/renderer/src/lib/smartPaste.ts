// Detects stack traces / compiler errors / test failures in pasted text and
// extracts probable source-file references.

export interface ExtractedRef {
  rel: string                  // relative path (or absolute if not under project)
  line?: number
  column?: number
}

export interface PasteAnalysis {
  isError: boolean
  refs: ExtractedRef[]
  summary: string
}

// File-line-column patterns. Order matters: more specific first.
const PATTERNS: RegExp[] = [
  // Node/JS:   at fn (/abs/path/file.ts:12:34)
  /\bat\s+\S+\s+\((?<path>[^)\s:]+):(?<line>\d+):(?<col>\d+)\)/g,
  // Node/JS:   at /abs/path/file.ts:12:34
  /\bat\s+(?<path>[^()\s:]+):(?<line>\d+):(?<col>\d+)/g,
  // Generic:   path/to/file.ts:12:34
  /(?<path>[\w./@\-+]+\.[a-zA-Z]{1,6}):(?<line>\d+)(?::(?<col>\d+))?/g,
  // Python:    File "path/to/file.py", line 12
  /File\s+"(?<path>[^"]+)",\s*line\s+(?<line>\d+)/g,
  // Go:        path/to/file.go:12:34
  /(?<path>[\w./@\-+]+\.go):(?<line>\d+)(?::(?<col>\d+))?/g
]

const ERROR_HINTS = [
  'Error:', 'Traceback (most recent', 'panic:', 'FAIL ', 'failed:', 'TypeError',
  'ReferenceError', 'SyntaxError', 'Exception in', 'error[E', 'error TS', 'warning TS'
]

export function analyzePaste(text: string, projectRoot: string | null): PasteAnalysis {
  const lower = text.toLowerCase()
  const hasError = ERROR_HINTS.some((h) => text.includes(h)) ||
    /\bat\s+\S+\s+\(.*:\d+:\d+\)/.test(text) ||
    /^Traceback/m.test(text) ||
    lower.includes('stack trace')

  const refs: ExtractedRef[] = []
  const seen = new Set<string>()

  for (const re of PATTERNS) {
    re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(text)) !== null) {
      const rawPath = m.groups?.path ?? ''
      const line = m.groups?.line ? parseInt(m.groups.line, 10) : undefined
      const col = m.groups?.col ? parseInt(m.groups.col, 10) : undefined
      if (!rawPath) continue
      // Filter out obviously bogus paths (urls, modules without extensions).
      if (rawPath.startsWith('http')) continue
      if (rawPath.startsWith('node:')) continue
      if (!/\.[a-zA-Z]{1,6}$/.test(rawPath) && !rawPath.includes('/')) continue

      let rel = rawPath
      if (projectRoot && rawPath.startsWith(projectRoot + '/')) {
        rel = rawPath.slice(projectRoot.length + 1)
      } else if (projectRoot && rawPath.startsWith(projectRoot)) {
        rel = rawPath.slice(projectRoot.length).replace(/^\/+/, '')
      }
      const key = `${rel}:${line ?? ''}`
      if (seen.has(key)) continue
      seen.add(key)
      refs.push({ rel, line, column: col })
      if (refs.length >= 12) break
    }
    if (refs.length >= 12) break
  }

  let summary = ''
  if (hasError) {
    // First non-empty line; cap to ~160 chars.
    const firstLine = text.split('\n').map((l) => l.trim()).find((l) => l.length > 0) ?? ''
    summary = firstLine.slice(0, 160)
  }

  return { isError: hasError, refs, summary }
}
