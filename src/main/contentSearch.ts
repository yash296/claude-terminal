import { readFile } from 'fs/promises'
import { buildIndex } from './fileIndex'
import type { SearchFileResult, SearchMatch, SearchOptions } from '../shared/types'

// Bounds to keep an interactive, full-text scan responsive on large trees.
const MAX_MATCHES_PER_FILE = 50
const MAX_TOTAL_MATCHES = 2000
const MAX_RESULT_FILES = 500
const MAX_LINE_PREVIEW = 400

const NUL = String.fromCharCode(0)

export async function searchContent(
  root: string,
  query: string,
  opts?: SearchOptions
): Promise<SearchFileResult[]> {
  const raw = query ?? ''
  if (raw.length < 2) return []

  const caseSensitive = opts?.caseSensitive ?? false
  const needle = caseSensitive ? raw : raw.toLowerCase()
  const files = await buildIndex(root)

  const results: SearchFileResult[] = []
  let total = 0

  for (const f of files) {
    if (total >= MAX_TOTAL_MATCHES || results.length >= MAX_RESULT_FILES) break

    let content: string
    try {
      content = await readFile(f.path, 'utf-8')
    } catch {
      continue
    }
    // Skip binary files that slipped past the extension filter.
    if (content.indexOf(NUL) !== -1) continue
    // Cheap whole-file pre-check before splitting into lines.
    if ((caseSensitive ? content : content.toLowerCase()).indexOf(needle) === -1) continue

    const lines = content.split('\n')
    const matches: SearchMatch[] = []

    for (let i = 0; i < lines.length && matches.length < MAX_MATCHES_PER_FILE; i++) {
      const line = lines[i]
      const hay = caseSensitive ? line : line.toLowerCase()
      let col = hay.indexOf(needle)
      while (col !== -1) {
        matches.push({
          line: i + 1,
          column: col + 1,
          length: raw.length,
          lineText: line.length > MAX_LINE_PREVIEW ? line.slice(0, MAX_LINE_PREVIEW) : line
        })
        total++
        if (matches.length >= MAX_MATCHES_PER_FILE || total >= MAX_TOTAL_MATCHES) break
        col = hay.indexOf(needle, col + needle.length)
      }
    }

    if (matches.length) results.push({ path: f.path, rel: f.rel, matches })
  }

  return results
}
