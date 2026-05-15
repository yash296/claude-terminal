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

  const counts: Partial<Record<SidebarTab, number>> = {
    diff: git?.files.length ?? 0,
    checkpoints: checkpoints.length,
    timeline: events.length
  }

  return (
    <div className="h-full flex flex-col bg-panel min-h-0">
      <div className="flex items-center border-b border-border bg-panel pr-1">
        {TABS.map((t) => {
          const isActive = rightTab === t.id
          const count = counts[t.id]
          return (
            <button
              key={t.id}
              onClick={() => setRightTab(t.id)}
              data-active={isActive}
              className={`tab-underline px-3 py-2 text-[12px] flex items-center gap-1.5 row-quiet cursor-pointer ${
                isActive ? 'text-fg bg-panelAlt' : 'text-fgMuted hover:text-fg hover:bg-hover/60'
              }`}
              title={t.label}
            >
              <Icon name={t.icon} size={12} className={isActive ? 'text-accent' : 'text-fgDim'} />
              <span>{t.label}</span>
              {count !== undefined && count > 0 && (
                <span className={`ml-0.5 text-[10px] tabular-nums px-1.5 py-0 rounded-full ${
                  isActive ? 'bg-surface text-fgMuted' : 'bg-surface text-fgDim'
                }`}>
                  {count > 99 ? '99+' : count}
                </span>
              )}
            </button>
          )
        })}
        <button
          onClick={toggleRightSidebar}
          title="Hide panel"
          className="ml-auto p-1.5 rounded-md text-fgDim hover:text-fg hover:bg-hover transition-colors cursor-pointer"
        >
          <Icon name="panelLeftClose" size={13} />
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-hidden">
        {rightTab === 'timeline' && <Timeline />}
        {rightTab === 'workingset' && <WorkingSet />}
        {rightTab === 'diff' && <DiffPanel />}
        {rightTab === 'checkpoints' && <Checkpoints />}
      </div>
    </div>
  )
}
