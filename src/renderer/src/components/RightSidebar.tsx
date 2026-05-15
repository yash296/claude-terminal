import { useApp, type SidebarTab } from '../state/AppContext'
import { Timeline } from './Timeline'
import { WorkingSet } from './WorkingSet'
import { DiffPanel } from './DiffPanel'
import { Checkpoints } from './Checkpoints'

const TABS: { id: SidebarTab; label: string; icon: string }[] = [
  { id: 'timeline', label: 'Timeline', icon: '⧗' },
  { id: 'workingset', label: 'Working Set', icon: '⎙' },
  { id: 'diff', label: 'Diff', icon: '◑' },
  { id: 'checkpoints', label: 'Checkpoints', icon: '★' }
]

export function RightSidebar() {
  const { rightTab, setRightTab, toggleRightSidebar, git, checkpoints, events } = useApp()

  const counts: Partial<Record<SidebarTab, number>> = {
    diff: git?.files.length ?? 0,
    checkpoints: checkpoints.length,
    timeline: events.length
  }

  return (
    <div className="h-full flex flex-col bg-panelAlt min-h-0">
      <div className="flex items-center border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setRightTab(t.id)}
            className={`px-2 py-1.5 text-[11px] border-r border-border flex items-center gap-1 ${rightTab === t.id ? 'bg-panel text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
            title={t.label}
          >
            <span className="opacity-70">{t.icon}</span>
            <span>{t.label}</span>
            {counts[t.id] !== undefined && counts[t.id]! > 0 && (
              <span className="text-[9px] text-zinc-500">{counts[t.id]}</span>
            )}
          </button>
        ))}
        <button
          onClick={toggleRightSidebar}
          title="Hide panel"
          className="ml-auto px-2 text-zinc-400 hover:text-white text-xs"
        >›|</button>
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
