import type { ContextPack, WorkingSetEntry } from '../../../shared/types'

// Synthesize a textual representation of a pack for injection into the terminal.
export function formatPack(pack: ContextPack, projectRoot: string): string {
  const lines: string[] = [`Context pack: ${pack.name}`]
  if (pack.description) lines.push(pack.description)
  if (pack.notes) { lines.push(''); lines.push(pack.notes) }
  if (pack.files.length > 0) {
    lines.push('')
    lines.push('Referenced files:')
    for (const f of pack.files) {
      lines.push(`@${f}`)
    }
  }
  void projectRoot   // currently unused but kept for future expansion
  return lines.join('\n')
}

// Built-in semantic refs: dynamic packs derived from session state.
export type SemanticRef = 'recent-files' | 'recent-errors' | 'modified-files'

export function buildSemanticPack(
  ref: SemanticRef,
  args: { workingSet: WorkingSetEntry[]; modifiedRelPaths: string[]; recentErrors: string[]; projectRoot: string }
): string | null {
  switch (ref) {
    case 'recent-files': {
      const top = [...args.workingSet]
        .sort((a, b) => b.lastTouchedTs - a.lastTouchedTs)
        .slice(0, 8)
      if (top.length === 0) return null
      const lines = ['Recently referenced files:']
      for (const e of top) {
        const rel = e.path.startsWith(args.projectRoot + '/')
          ? e.path.slice(args.projectRoot.length + 1)
          : e.path
        lines.push(`@${rel}`)
      }
      return lines.join('\n')
    }
    case 'modified-files': {
      if (args.modifiedRelPaths.length === 0) return null
      const lines = ['Modified files (uncommitted):']
      for (const p of args.modifiedRelPaths) lines.push(`@${p}`)
      return lines.join('\n')
    }
    case 'recent-errors': {
      if (args.recentErrors.length === 0) return null
      const lines = ['Recent errors from this session:']
      for (const e of args.recentErrors.slice(-5)) {
        lines.push('---')
        lines.push(e)
      }
      return lines.join('\n')
    }
  }
}
