import { useCallback, useEffect, useRef, useState } from 'react'

interface Props {
  orientation: 'vertical' | 'horizontal'
  onResize: (delta: number) => void
}

export function Splitter({ orientation, onResize }: Props) {
  const [active, setActive] = useState(false)
  const startRef = useRef(0)

  const onDown = useCallback((e: React.MouseEvent) => {
    startRef.current = orientation === 'vertical' ? e.clientX : e.clientY
    setActive(true)
    e.preventDefault()
  }, [orientation])

  useEffect(() => {
    if (!active) return
    const onMove = (e: MouseEvent) => {
      const cur = orientation === 'vertical' ? e.clientX : e.clientY
      const delta = cur - startRef.current
      startRef.current = cur
      onResize(delta)
    }
    const onUp = () => setActive(false)
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [active, orientation, onResize])

  return (
    <div
      onMouseDown={onDown}
      className={orientation === 'vertical' ? `splitter-v ${active ? 'active' : ''}` : `splitter-h ${active ? 'active' : ''}`}
    />
  )
}
