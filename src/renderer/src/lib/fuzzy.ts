// Simple subsequence-based fuzzy match scorer.
// Returns null if not a match; otherwise a score (lower = better) and matched positions.

export interface FuzzyHit<T> {
  item: T
  score: number
  positions: number[]
}

export function fuzzyMatch(needle: string, haystack: string): { score: number; positions: number[] } | null {
  if (!needle) return { score: 0, positions: [] }
  const n = needle.toLowerCase()
  const h = haystack.toLowerCase()
  const positions: number[] = []
  let hi = 0
  let score = 0
  let runStart = -1
  let lastHi = -2

  for (let ni = 0; ni < n.length; ni++) {
    const ch = n[ni]
    let found = -1
    for (let i = hi; i < h.length; i++) {
      if (h[i] === ch) { found = i; break }
    }
    if (found < 0) return null
    positions.push(found)

    // Bonus signals
    const isStart = found === 0
    const prev = found > 0 ? h[found - 1] : ''
    const isCamel = haystack[found] >= 'A' && haystack[found] <= 'Z' && prev >= 'a' && prev <= 'z'
    const afterSep = prev === '/' || prev === '_' || prev === '-' || prev === '.' || prev === ' '
    const consecutive = found === lastHi + 1

    let cost = found - hi   // gap penalty
    if (isStart) cost = Math.max(0, cost - 5)
    if (isCamel) cost = Math.max(0, cost - 3)
    if (afterSep) cost = Math.max(0, cost - 3)
    if (consecutive) cost = Math.max(0, cost - 2)
    if (consecutive && runStart >= 0) cost -= 1

    score += cost
    runStart = consecutive && runStart >= 0 ? runStart : found
    lastHi = found
    hi = found + 1
  }

  return { score, positions }
}

export function fuzzySearch<T>(items: T[], needle: string, getString: (t: T) => string, limit = 50): FuzzyHit<T>[] {
  const hits: FuzzyHit<T>[] = []
  for (const item of items) {
    const s = getString(item)
    const m = fuzzyMatch(needle, s)
    if (m) hits.push({ item, score: m.score, positions: m.positions })
  }
  hits.sort((a, b) => a.score - b.score || getString(a.item).length - getString(b.item).length)
  return hits.slice(0, limit)
}

export function highlight(text: string, positions: number[]): { ch: string; hit: boolean }[] {
  const set = new Set(positions)
  return Array.from(text).map((ch, i) => ({ ch, hit: set.has(i) }))
}
