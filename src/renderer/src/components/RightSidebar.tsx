import { useRef } from 'react'
import { useApp, type SidebarTab } from '../state/AppContext'
import { Timeline } from './Timeline'
import { WorkingSet } from './WorkingSet'
import { DiffPanel } from './DiffPanel'
import { Checkpoints } from './Checkpoints'
import { Icon } from './Icon'

type TabDef = { id: SidebarTab; label: string; icon: Parameters<typeof Icon>[0]['name'] }
const TABS: TabDef[] = [
  { id: 'timeline',    label: 'Timeline',    icon: 'history' },
  { id: 'workingset',  label: 'Working Set', icon: 'layers' },
  { id: 'diff',        label: 'Diff',        icon: 'diff' },
  { id: 'checkpoints', label: 'Checkpoints', icon: 'bookmark' }
]

export function RightSidebar() {
  const { rightTab, setRightTab, toggleRightSidebar, git, checkpoints, events } = useApp()
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  const counts: Partial<Record<SidebarTab, number>> = {
    diff: git?.files.length ?? 0,
    checkpoints: checkpoints.length,
    timeline: events.length
  }

  // Roving-tabindex: Left/Right arrows move between tabs (WAI-ARIA tabs pattern).
  const onTabKey = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const dir = e.key === 'ArrowRight' ? 1 : -1
    const next = (idx + dir + TABS.length) % TABS.length
    setRightTab(TABS[next].id)
    tabRefs.current[next]?.focus()
  }

  const activeLabel = TABS.find((t) => t.id === rightTab)?.label ?? ''

  return (
    <div className="h-full flex flex-col bg-panel min-h-0">
      <div className="flex items-stretch border-b border-border bg-panel">
        <div role="tablist" aria-label="Side panel sections" className="flex items-stretch flex-1 min-w-0">
          {TABS.map((t, i) => {
            const isActive = rightTab === t.id
            const count = counts[t.id]
            const hasCount = count !== undefined && count > 0
            return (
              <button
                key={t.id}
                ref={(el) => { tabRefs.current[i] = el }}
                role="tab"
                aria-selected={isActive}
                aria-label={hasCount ? `${t.label}, ${count} item${count === 1 ? '' : 's'}` : t.label}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setRightTab(t.id)}
                onKeyDown={(e) => onTabKey(e, i)}
                title={t.label}
                className={`relative flex-1 min-w-0 flex flex-col items-center justify-center gap-1 px-1 py-2 cursor-pointer transition-colors duration-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent focus-visible:ring-inset ${
                  isActive ? 'bg-panelAlt text-fg' : 'text-fgMuted hover:text-fg hover:bg-hover/50'
                }`}
              >
                {/* Strong active indicator — top accent bar */}
                <span
                  className={`absolute top-0 left-2 right-2 h-[2px] rounded-b bg-accent transition-opacity duration-200 ${
                    isActive ? 'opacity-100' : 'opacity-0'
                  }`}
                />
                <span className="relative shrink-0">
                  <Icon name={t.icon} size={16} className={isActive ? 'text-accent' : 'text-fgDim'} />
                  {hasCount && (
                    <span
                      className={`absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 inline-flex items-center justify-center text-[9px] font-semibold tabular-nums rounded-full ${
                        isActive ? 'bg-accent text-panel' : 'bg-surface text-fgMuted'
                      }`}
                    >
                      {count > 99 ? '99+' : count}
                    </span>
                  )}
                </span>
                <span className="text-[10.5px] leading-none truncate max-w-full">{t.label}</span>
              </button>
            )
          })}
        </div>
        <button
          onClick={toggleRightSidebar}
          title="Hide panel"
          aria-label="Hide side panel"
          className="shrink-0 w-9 flex items-center justify-center border-l border-border text-fgDim hover:text-fg hover:bg-hover transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent focus-visible:ring-inset"
        >
          <Icon name="panelLeftClose" size={14} />
        </button>
      </div>
      <div
        role="tabpanel"
        aria-label={activeLabel}
        className="flex-1 min-h-0 overflow-hidden"
      >
        {rightTab === 'timeline' && <Timeline />}
        {rightTab === 'workingset' && <WorkingSet />}
        {rightTab === 'diff' && <DiffPanel />}
        {rightTab === 'checkpoints' && <Checkpoints />}
      </div>
    </div>
  )
}
