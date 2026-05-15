import { CodeReference } from '../../../shared/types'

export function formatReference(ref: CodeReference): string {
  const fence = ref.language || ''
  const header = `From ${ref.relativePath}:${ref.startLine}-${ref.endLine}:`
  return `${header}\n\`\`\`${fence}\n${ref.text}\n\`\`\``
}

const EXT_LANG: Record<string, string> = {
  ts: 'typescript', tsx: 'tsx', js: 'javascript', jsx: 'jsx',
  py: 'python', rb: 'ruby', go: 'go', rs: 'rust', java: 'java',
  c: 'c', h: 'c', cpp: 'cpp', hpp: 'cpp', cs: 'csharp',
  json: 'json', md: 'markdown', html: 'html', css: 'css', scss: 'scss',
  yaml: 'yaml', yml: 'yaml', toml: 'toml', sh: 'bash', bash: 'bash', zsh: 'bash',
  sql: 'sql', swift: 'swift', kt: 'kotlin', php: 'php', vue: 'vue', svelte: 'svelte'
}

export function languageFromPath(path: string): string {
  const m = path.toLowerCase().match(/\.([a-z0-9]+)$/)
  if (!m) return 'plaintext'
  return EXT_LANG[m[1]] || 'plaintext'
}

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico'])
export function isImagePath(path: string): boolean {
  const m = path.toLowerCase().match(/\.([a-z0-9]+)$/)
  return !!m && IMAGE_EXTS.has(m[1])
}
