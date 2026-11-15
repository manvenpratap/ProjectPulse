import React, { useState, useEffect, useMemo } from 'react';
import { useProject } from '../../store/ProjectContext';
import { useAuth } from '../../store/AuthContext';
import TaskGrid from './TaskGrid';
import BoardView from './BoardView';
import TaskModal from './TaskModal';
import TimelineView from '../timeline/TimelineView';
import { ListTodo, Plus, LayoutGrid, Kanban, GanttChart, Layers, Flag, Filter } from 'lucide-react';
import Button from '../shared/Button';
import PageHeader from '../shared/PageHeader';
import CollapsibleSummaryStrip from '../shared/CollapsibleSummaryStrip';
import { MotionPage, StaggerContainer, StaggerItem } from '../shared/MotionPage';
import { AnimatedMetric } from '../shared/AnimatedMetric';
import { TaskPriority, TaskStatus } from '../../types';
import { isBlocked, isOverdue, formatNumber, pluralize } from '../../utils/projectUtils';
import clsx from 'clsx';

export interface TaskViewProps {
  initialMode?: 'grid' | 'board' | 'timeline';
}

const VALID_MODES = new Set(['grid', 'board', 'timeline']);

const TaskView: React.FC<TaskViewProps> = ({ initialMode }) => {
  const { state, setView, activeSubTab } = useProject();
  const { canPerform } = useAuth();
  const canCreate = canPerform('canCreateTask');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);

  // Operational Filters & Density lifted for unified Tier 2 Command Bar
  const [selectedModule, setSelectedModule] = useState<string>('all');
  const [selectedRelease, setSelectedRelease] = useState<string>('all');
  const [showInlineFilters, setShowInlineFilters] = useState<boolean>(true);
  const [density, setDensity] = useState<'comfortable' | 'compact'>('comfortable');

  const modules = useMemo(() => Array.from(new Set(state.tasks.map(t => t.module).filter(Boolean))), [state.tasks]);
  const releases = useMemo(() => Array.from(new Set(state.tasks.map(t => t.release).filter(Boolean))), [state.tasks]);

  const [viewMode, setViewMode] = useState<'grid' | 'board' | 'timeline'>(() => {
    if (initialMode) return initialMode;
    if (activeSubTab?.view === 'tasks' && VALID_MODES.has(activeSubTab.tab)) {
      return activeSubTab.tab as 'grid' | 'board' | 'timeline';
    }
    if (state.view === 'timeline') return 'timeline';
    if (typeof window !== 'undefined') {
      const stored = window.sessionStorage.getItem('pp-task-view-mode') as 'grid' | 'board' | 'timeline' | null;
      if (stored && VALID_MODES.has(stored)) return stored;
    }
    return 'grid';
  });

  useEffect(() => {
    if (initialMode) {
      setViewMode(initialMode);
    } else if (state.view === 'timeline') {
      setViewMode('timeline');
    } else if (activeSubTab?.view === 'tasks' && VALID_MODES.has(activeSubTab.tab)) {
      setViewMode(activeSubTab.tab as 'grid' | 'board' | 'timeline');
    }
  }, [initialMode, state.view, activeSubTab?.seq, activeSubTab?.view, activeSubTab?.tab]);

  const handleSetViewMode = (mode: 'grid' | 'board' | 'timeline') => {
    setViewMode(mode);
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('pp-task-view-mode', mode);
    }
    // Keep Sidebar on Delivery -> Tasks & Timeline unless currently on legacy #/timeline
    if (state.view === 'timeline' && mode !== 'timeline') {
      setView('tasks', true, mode);
    } else if (state.view === 'tasks') {
      setView('tasks', true, mode);
    }
  };

  const handleAddNewTask = () => {
    setEditingTaskId(null);
    setIsModalOpen(true);
  };

  const handleEditTask = (id: string) => {
    setEditingTaskId(id);
    setIsModalOpen(true);
  };

  const taskTelemetry = useMemo(() => {
    const scoped = viewMode === 'grid'
      ? state.tasks.filter(t =>
          (selectedModule === 'all' || t.module === selectedModule) &&
          (selectedRelease === 'all' || t.release === selectedRelease)
        )
      : state.tasks;

    const total = scoped.length;
    const completed = scoped.filter(t => t.status === TaskStatus.COMPLETED).length;
    const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0;
    const inFlight = scoped.filter(t => t.status === TaskStatus.IN_PROGRESS || t.status === TaskStatus.UNDER_REVIEW).length;
    const blockedOrHold = scoped.filter(
      t => t.status === TaskStatus.BLOCKED || t.status === TaskStatus.ON_HOLD || isBlocked(t, state.tasks)
    ).length;
    const overdue = scoped.filter(t => isOverdue(t)).length;
    const highPriorityOpen = scoped.filter(
      t =>
        t.status !== TaskStatus.COMPLETED &&
        t.status !== TaskStatus.CANCELLED &&
        (t.priority === TaskPriority.CRITICAL || t.priority === TaskPriority.HIGH)
    ).length;
    const estDays = Math.round(scoped.reduce((sum, t) => sum + (t.estDays || 0), 0) * 10) / 10;
    const actDays = Math.round(scoped.reduce((sum, t) => sum + (t.actDays || 0), 0) * 10) / 10;

    return { total, completed, completionPct, inFlight, blockedOrHold, overdue, highPriorityOpen, estDays, actDays };
  }, [state.tasks, viewMode, selectedModule, selectedRelease]);

  return (
    <MotionPage className="flex flex-col h-full bg-[var(--color-bg)] overflow-hidden">
      {/* Streamlined Command Bar: Title + Breadcrumb + Primary Actions */}
      <PageHeader
        icon={ListTodo}
        title="Project Tasks Matrix"
        subtitle={`${state.tasks.length} Total ${pluralize(state.tasks.length, 'Task')} • ${state.tasks.filter(t => t.status === 'Completed').length} Done`}
        primaryAction={
          canCreate ? (
            <Button variant="primary" size="sm" onClick={handleAddNewTask} className="h-9 font-bold active:scale-95 px-2.5 sm:px-3 shadow-xs">
              <Plus size={15} className="sm:mr-1" />
              <span className="hidden sm:inline">New Task</span>
              <span className="sm:hidden">New</span>
            </Button>
          ) : undefined
        }
      />

      {/* Collapsible Tasks Telemetry Cards Strip (Minimized by default) */}
      <div className="bg-[var(--color-surface)] border-b border-[var(--color-divider)] px-3 sm:px-6 lg:px-8 py-2 shrink-0">
        <CollapsibleSummaryStrip
          title="Tasks Telemetry"
          summary={[
            { label: 'Completed', value: `${taskTelemetry.completed}/${taskTelemetry.total}`, tone: 'emerald' },
            { label: 'In Flight', value: taskTelemetry.inFlight, tone: 'sky' },
            { label: 'Blocked / Hold', value: taskTelemetry.blockedOrHold, tone: taskTelemetry.blockedOrHold > 0 ? 'amber' : 'neutral' },
            { label: 'Overdue', value: taskTelemetry.overdue, tone: taskTelemetry.overdue > 0 ? 'rose' : 'emerald' },
            { label: 'Crit / High Open', value: taskTelemetry.highPriorityOpen, tone: taskTelemetry.highPriorityOpen > 0 ? 'purple' : 'neutral' },
            { label: 'Effort Burned', value: `${formatNumber(taskTelemetry.actDays)}/${formatNumber(taskTelemetry.estDays)}d`, tone: 'primary' }
          ]}
          contentClassName="pt-2.5 pb-1"
        >
          <StaggerContainer className="flex sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory no-scrollbar scroll-fade-x sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pb-1">
            <StaggerItem className="min-w-[155px] sm:min-w-0 shrink-0 snap-start bg-[var(--color-surface-2)]/80 border border-[var(--color-divider)] p-3 sm:p-3.5 rounded-2xl shadow-2xs">
              <div className="text-xs font-medium text-[var(--color-text-muted)]">Completed Scope</div>
              <div className="text-xl font-bold text-emerald-500 mt-1 flex items-baseline gap-1.5 tracking-tight tabular-nums">
                <span><AnimatedMetric value={taskTelemetry.completed} /></span>
                <span className="text-[11px] font-normal text-[var(--color-text-muted)]">/ {taskTelemetry.total}</span>
              </div>
              <div className="text-[10px] text-[var(--color-text-faint)] mt-0.5 tabular-nums">
                <AnimatedMetric value={taskTelemetry.completionPct} suffix="% done" />
              </div>
            </StaggerItem>

            <StaggerItem className="min-w-[155px] sm:min-w-0 shrink-0 snap-start bg-[var(--color-surface-2)]/80 border border-[var(--color-divider)] p-3 sm:p-3.5 rounded-2xl shadow-2xs">
              <div className="text-xs font-medium text-[var(--color-text-muted)]">In Flight</div>
              <div className="text-xl font-bold text-sky-500 mt-1 flex items-baseline gap-1.5 tracking-tight tabular-nums">
                <span><AnimatedMetric value={taskTelemetry.inFlight} /></span>
                <span className="text-[11px] font-normal text-[var(--color-text-muted)]">active</span>
              </div>
              <div className="text-[10px] text-[var(--color-text-faint)] mt-0.5">Progress &amp; review</div>
            </StaggerItem>

            <StaggerItem className="min-w-[155px] sm:min-w-0 shrink-0 snap-start bg-[var(--color-surface-2)]/80 border border-[var(--color-divider)] p-3 sm:p-3.5 rounded-2xl shadow-2xs">
              <div className="text-xs font-medium text-[var(--color-text-muted)]">Blocked / Hold</div>
              <div className={clsx(
                'text-xl font-bold mt-1 tracking-tight tabular-nums',
                taskTelemetry.blockedOrHold > 0 ? 'text-amber-500' : 'text-[var(--color-text)]'
              )}>
                <AnimatedMetric value={taskTelemetry.blockedOrHold} />
              </div>
              <div className="text-[10px] text-[var(--color-text-faint)] mt-0.5">Prerequisite or hold</div>
            </StaggerItem>

            <StaggerItem className="min-w-[155px] sm:min-w-0 shrink-0 snap-start bg-[var(--color-surface-2)]/80 border border-[var(--color-divider)] p-3 sm:p-3.5 rounded-2xl shadow-2xs">
              <div className="text-xs font-medium text-[var(--color-text-muted)]">Overdue Tasks</div>
              <div className={clsx(
                'text-xl font-bold mt-1 tracking-tight tabular-nums',
                taskTelemetry.overdue > 0 ? 'text-rose-500' : 'text-emerald-500'
              )}>
                <AnimatedMetric value={taskTelemetry.overdue} />
              </div>
              <div className="text-[10px] text-[var(--color-text-faint)] mt-0.5">Past target due date</div>
            </StaggerItem>

            <StaggerItem className="min-w-[155px] sm:min-w-0 shrink-0 snap-start bg-[var(--color-surface-2)]/80 border border-[var(--color-divider)] p-3 sm:p-3.5 rounded-2xl shadow-2xs">
              <div className="text-xs font-medium text-[var(--color-text-muted)]">Crit / High Open</div>
              <div className="text-xl font-bold text-purple-500 mt-1 tracking-tight tabular-nums">
                <AnimatedMetric value={taskTelemetry.highPriorityOpen} />
              </div>
              <div className="text-[10px] text-[var(--color-text-faint)] mt-0.5">Priority escalations</div>
            </StaggerItem>

            <StaggerItem className="min-w-[155px] sm:min-w-0 shrink-0 snap-start bg-[var(--color-surface-2)]/80 border border-[var(--color-divider)] p-3 sm:p-3.5 rounded-2xl shadow-2xs">
              <div className="text-xs font-medium text-[var(--color-text-muted)]">Effort Burned</div>
              <div className="text-xl font-bold text-[var(--color-text)] mt-1 tracking-tight tabular-nums">
                <AnimatedMetric value={taskTelemetry.actDays} />
                <span className="text-xs text-[var(--color-text-muted)] ml-1 font-normal">/ {formatNumber(taskTelemetry.estDays)}d</span>
              </div>
              <div className="text-[10px] text-[var(--color-text-faint)] mt-0.5">Actual vs estimated</div>
            </StaggerItem>
          </StaggerContainer>
        </CollapsibleSummaryStrip>
      </div>

      {/* Task Content: Table starts immediately */}
      <div className={clsx(
        "flex-1 min-h-0",
        viewMode === 'timeline' 
          ? "overflow-hidden flex flex-col" 
          : "overflow-auto custom-scroll p-4 sm:p-6 lg:p-8"
      )}>
        {viewMode === 'grid' && (
           <TaskGrid 
             onEditTask={handleEditTask} 
             onNewTask={handleAddNewTask}
             selectedModule={selectedModule}
             setSelectedModule={setSelectedModule}
             selectedRelease={selectedRelease}
             setSelectedRelease={setSelectedRelease}
             showInlineFilters={showInlineFilters}
             setShowInlineFilters={setShowInlineFilters}
             density={density}
             setDensity={setDensity}
             viewMode={viewMode}
             onViewModeChange={handleSetViewMode}
             hideToolbar={true}
           />
        )}
        {viewMode === 'board' && (
           <div className="space-y-4">
             <div className="px-3 py-2 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-divider)] flex flex-wrap items-center justify-between gap-2 shadow-2xs">
               <div className="flex items-center gap-2 flex-wrap">
                 <span className="text-xs font-semibold text-[var(--color-text-muted)] font-mono">
                   {taskTelemetry.total} tasks
                 </span>
                 <div className="flex items-center gap-1.5 sm:ml-2 sm:pl-2 sm:border-l sm:border-[var(--color-divider)]/70">
                   <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-divider)] text-xs">
                     <Layers size={12} className="text-[var(--color-text-faint)]" />
                     <select
                       value={selectedModule}
                       onChange={e => setSelectedModule(e.target.value)}
                       className="bg-transparent font-semibold text-xs text-[var(--color-text)] outline-none cursor-pointer max-w-[130px] truncate"
                       aria-label="Filter by module"
                     >
                       <option value="all">All Modules ({modules.length})</option>
                       {modules.map(m => (
                         <option key={m} value={m}>{m}</option>
                       ))}
                     </select>
                   </div>
                   <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-divider)] text-xs">
                     <Flag size={12} className="text-[var(--color-text-faint)]" />
                     <select
                       value={selectedRelease}
                       onChange={e => setSelectedRelease(e.target.value)}
                       className="bg-transparent font-semibold text-xs text-[var(--color-text)] outline-none cursor-pointer max-w-[110px] truncate"
                       aria-label="Filter by release"
                     >
                       <option value="all">All Releases</option>
                       {releases.map(r => (
                         <option key={r} value={r}>{r}</option>
                       ))}
                     </select>
                   </div>
                 </div>
               </div>

               <div className="inline-flex items-center p-0.5 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-lg gap-0.5 ml-auto">
                 <button
                   type="button"
                   onClick={() => handleSetViewMode('grid')}
                   className="px-2 py-1 min-h-[26px] rounded-md text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                   title="Grid Matrix View"
                 >
                   <LayoutGrid size={13} />
                   <span className="hidden sm:inline">Grid</span>
                 </button>
                 <button
                   type="button"
                   onClick={() => handleSetViewMode('board')}
                   className="px-2 py-1 min-h-[26px] rounded-md text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer bg-[var(--color-surface)] text-[var(--color-primary-hex)] font-bold shadow-2xs"
                   title="Kanban Board View"
                 >
                   <Kanban size={13} />
                   <span className="hidden sm:inline">Board</span>
                 </button>
                 <button
                   type="button"
                   onClick={() => handleSetViewMode('timeline')}
                   className="px-2 py-1 min-h-[26px] rounded-md text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                   title="Timeline Gantt View"
                 >
                   <GanttChart size={13} />
                   <span className="hidden sm:inline">Timeline</span>
                 </button>
               </div>
             </div>
             <BoardView onEditTask={handleEditTask} />
           </div>
        )}
        {viewMode === 'timeline' && (
           <div className="h-full flex flex-col">
             <div className="px-4 py-2 bg-[var(--color-surface)] border-b border-[var(--color-divider)] flex flex-wrap items-center justify-between gap-2 shadow-2xs">
               <div className="flex items-center gap-2">
                 <span className="text-xs font-semibold text-[var(--color-text-muted)] font-mono">
                   {taskTelemetry.total} tasks
                 </span>
                 <div className="flex items-center gap-1.5 ml-2 pl-2 border-l border-[var(--color-divider)]">
                   <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-divider)] text-xs">
                     <Layers size={12} className="text-[var(--color-text-faint)]" />
                     <select
                       value={selectedModule}
                       onChange={e => setSelectedModule(e.target.value)}
                       className="bg-transparent font-semibold text-xs text-[var(--color-text)] outline-none cursor-pointer max-w-[130px] truncate"
                       aria-label="Filter by module"
                     >
                       <option value="all">All Modules ({modules.length})</option>
                       {modules.map(m => (
                         <option key={m} value={m}>{m}</option>
                       ))}
                     </select>
                   </div>
                   <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-divider)] text-xs">
                     <Flag size={12} className="text-[var(--color-text-faint)]" />
                     <select
                       value={selectedRelease}
                       onChange={e => setSelectedRelease(e.target.value)}
                       className="bg-transparent font-semibold text-xs text-[var(--color-text)] outline-none cursor-pointer max-w-[110px] truncate"
                       aria-label="Filter by release"
                     >
                       <option value="all">All Releases</option>
                       {releases.map(r => (
                         <option key={r} value={r}>{r}</option>
                       ))}
                     </select>
                   </div>
                 </div>
               </div>

               <div className="inline-flex items-center p-0.5 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-lg gap-0.5 ml-auto">
                 <button
                   type="button"
                   onClick={() => handleSetViewMode('grid')}
                   className="px-2 py-1 min-h-[26px] rounded-md text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                   title="Grid Matrix View"
                 >
                   <LayoutGrid size={13} />
                   <span className="hidden sm:inline">Grid</span>
                 </button>
                 <button
                   type="button"
                   onClick={() => handleSetViewMode('board')}
                   className="px-2 py-1 min-h-[26px] rounded-md text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                   title="Kanban Board View"
                 >
                   <Kanban size={13} />
                   <span className="hidden sm:inline">Board</span>
                 </button>
                 <button
                   type="button"
                   onClick={() => handleSetViewMode('timeline')}
                   className="px-2 py-1 min-h-[26px] rounded-md text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer bg-[var(--color-surface)] text-[var(--color-primary-hex)] font-bold shadow-2xs"
                   title="Timeline Gantt View"
                 >
                   <GanttChart size={13} />
                   <span className="hidden sm:inline">Timeline</span>
                 </button>
               </div>
             </div>
             <div className="flex-1 min-h-0">
               <TimelineView embedded={true} />
             </div>
           </div>
        )}
      </div>

      {/* Task Modal */}
      <TaskModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        taskId={editingTaskId} 
      />
    </MotionPage>
  );
};

export default TaskView;
