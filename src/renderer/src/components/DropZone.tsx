import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../state/AppContext'

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => {
      const result = r.result as string
      resolve(result.split(',')[1] ?? '')
    }
    r.onerror = reject
    r.readAsDataURL(file)
  })
}

async function fetchAsBase64(url: string): Promise<{ data: string; name: string } | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const blob = await res.blob()
    const buf = await blob.arrayBuffer()
    const bytes = new Uint8Array(buf)
    let bin = ''
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
    const data = btoa(bin)
    const guessedName = url.split('/').pop()?.split('?')[0] || `pasted-${Date.now()}.png`
    return { data, name: guessedName }
  } catch {
    return null
  }
}

export function DropZone({ children }: { children: React.ReactNode }) {
  const { projectRoot, addStaged, logEvent } = useApp()
  const [dragging, setDragging] = useState(false)

  const handleImage = useCallback(async (args: { path?: string; file?: File; url?: string }) => {
    if (!projectRoot) return
    let savedPath: string | null = null
    let label = ''

    if (args.path) {
      // Filesystem drop — we already have the path, just reference it.
      savedPath = args.path
      label = args.path.split('/').pop() ?? args.path
    } else if (args.file) {
      const b64 = await fileToBase64(args.file)
      savedPath = await window.api.saveDroppedImage({
        projectRoot,
        name: args.file.name || `dropped-${Date.now()}.png`,
        dataBase64: b64
      })
      label = args.file.name || savedPath.split('/').pop()!
    } else if (args.url) {
      const fetched = await fetchAsBase64(args.url)
      if (!fetched) return
      savedPath = await window.api.saveDroppedImage({
        projectRoot,
        name: fetched.name,
        dataBase64: fetched.data
      })
      label = fetched.name
    }

    if (!savedPath) return
    const rel = savedPath.startsWith(projectRoot + '/') ? savedPath.slice(projectRoot.length + 1) : savedPath
    addStaged({
      kind: 'image',
      label,
      payload: `@${rel}`,
      filePath: savedPath
    })
    logEvent('image', `Image: ${label}`, { files: [savedPath] })
  }, [projectRoot, addStaged, logEvent])

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    if (e.dataTransfer.types.includes('Files') || e.dataTransfer.types.includes('text/uri-list')) {
      setDragging(true)
      e.dataTransfer.dropEffect = 'copy'
    }
  }, [])

  const onDragLeave = useCallback((e: React.DragEvent) => {
    if (e.currentTarget === e.target) setDragging(false)
  }, [])

  const onDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (!projectRoot) return

    const filesArray = Array.from(e.dataTransfer.files)
    for (const f of filesArray) {
      // Electron exposes filesystem path via webUtils.getPathForFile() in preload, but
      // f.path is also populated on Electron < 33. Fall back to base64 save.
      // We treat anything with `path` as a filesystem drop.
      const anyFile = f as File & { path?: string }
      if (anyFile.path) {
        await handleImage({ path: anyFile.path })
      } else if (f.type.startsWith('image/')) {
        await handleImage({ file: f })
      }
    }

    if (filesArray.length === 0) {
      const uri = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain')
      if (uri && /^https?:\/\//i.test(uri)) {
        await handleImage({ url: uri })
      }
    }
  }, [projectRoot, handleImage])

  // Clipboard paste of images anywhere in the app.
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      if (!projectRoot || !e.clipboardData) return
      const items = Array.from(e.clipboardData.items)
      for (const item of items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (file) {
            e.preventDefault()
            await handleImage({ file })
          }
        }
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [projectRoot, handleImage])

  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className="h-full w-full relative"
    >
      {children}
      {dragging && (
        <div className="drop-overlay">
          {projectRoot ? 'Drop image to reference in terminal' : 'Open a project first'}
        </div>
      )}
    </div>
  )
}
