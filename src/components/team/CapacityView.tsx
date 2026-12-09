import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useProject } from '../../store/ProjectContext';
import { 
  BarChart3, 
  Users, 
  Settings2, 
  TrendingUp, 
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Layers,
  LayoutGrid,
  Table as TableIcon,
  Search,
  Filter,
  Sliders,
  ChevronRight,
  ChevronLeft,
  Info,
  X,
  Cpu,
  Clock,
  Briefcase,
  AlertCircle,
  ArrowRight,
  ExternalLink,
  Check,
  ListChecks
} from 'lucide-react';
import clsx from 'clsx';
import { motion, AnimatePresence } from 'motion/react';
import PageHeader from '../shared/PageHeader';
import SectionHelpButton from '../shared/SectionHelpButton';
import { toast } from '../../utils/toast';
import CollapsibleSummaryStrip from '../shared/CollapsibleSummaryStrip';
import Button from '../shared/Button';
import SlideOverDrawer from '../shared/SlideOverDrawer';
import { TaskStatus } from '../../types';
import { daysDiff, getBusinessDays, addBusDays } from '../../utils/projectUtils';
import { MotionPage, StaggerContainer, StaggerItem, AnimatedProgressBar } from '../shared/MotionPage';
import { AnimatedMetric } from '../shared/AnimatedMetric';

export interface CapacityViewProps {
  initialMode?: 'cards' | 'heatmap' | 'classic' | 'schedule';
}

const VALID_CAPACITY_MODES = new Set(['cards', 'heatmap', 'classic', 'schedule']);

export type CapacityPreset = 'all' | 'overloaded' | 'optimal' | 'underallocated' | 'idle' | 'conflicts';

const CapacityView: React.FC<CapacityViewProps> = ({ initialMode }) => {
  const { state, activeSubTab, updateSettings, updateProject, addLog, setView } = useProject();
  const { members, tasks, settings } = state;

  // Filter and Interactive state
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activePreset, setActivePreset] = useState<CapacityPreset>('all');
  const [peekMemberName, setPeekMemberName] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  // Responsive default: Mobile defaults to touch-friendly cards, Desktop defaults to heatmap
  const [viewMode, setViewMode] = useState<'cards' | 'heatmap' | 'classic' | 'schedule'>(() => {
    if (initialMode) return initialMode;
    if (activeSubTab?.view === 'capacity' && VALID_CAPACITY_MODES.has(activeSubTab.tab)) {
      return activeSubTab.tab as 'cards' | 'heatmap' | 'classic' | 'schedule';
    }
    return typeof window !== 'undefined' && window.innerWidth < 1024 ? 'cards' : 'heatmap';
  });

  React.useEffect(() => {
    if (activeSubTab?.view === 'capacity' && VALID_CAPACITY_MODES.has(activeSubTab.tab)) {
      setViewMode(activeSubTab.tab as 'cards' | 'heatmap' | 'classic' | 'schedule');
    }
  }, [activeSubTab?.seq, activeSubTab?.view, activeSubTab?.tab]);
  const [heatmapMetric, setHeatmapMetric] = useState<'days' | 'percent' | 'none'>('days');
  const [spotlightThreshold, setSpotlightThreshold] = useState<number>(100);
  const [enableSpotlight, setEnableSpotlight] = useState<boolean>(true);
  const [selectedCoords, setSelectedCoords] = useState<{
    memberName: string;
    weekIdx: number;
  } | null>(null);
  const [showAdvisoryPanel, setShowAdvisoryPanel] = useState<boolean>(false);

  const handleCloseAdvisory = () => {
    setSelectedCoords(null);
    setShowAdvisoryPanel(false);
  };

  // ══════ OPERATIONAL SCHEDULER ENGINE (Merged from Scheduler) ══════
  const [scheduleDate, setScheduleDate] = useState<Date>(new Date());

  const getScheduleWeekDays = (baseDate: Date): Date[] => {
    const d = new Date(baseDate);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    const days: Date[] = [];
    for (let i = 0; i < 5; i++) {
      const nextDay = new Date(monday);
      nextDay.setDate(monday.getDate() + i);
      days.push(nextDay);
    }
    return days;
  };

  const scheduleWeekDays = useMemo(() => getScheduleWeekDays(scheduleDate), [scheduleDate]);

  const handlePrevScheduleWeek = () => {
    const d = new Date(scheduleDate);
    d.setDate(d.getDate() - 7);
    setScheduleDate(d);
  };

  const handleNextScheduleWeek = () => {
    const d = new Date(scheduleDate);
    d.setDate(d.getDate() + 7);
    setScheduleDate(d);
  };

  const handleTodayScheduleWeek = () => {
    setScheduleDate(new Date());
  };

  const activeMembers = useMemo(() => members.filter(m => m.status === 'Active'), [members]);

  const { dailySchedule, conflicts, recommendations, underutilized } = useMemo(() => {
    const schedule: Record<string, Record<string, { effort: number; tasks: typeof tasks }>> = {};
    activeMembers.forEach(m => {
      schedule[m.name] = {};
      scheduleWeekDays.forEach(day => {
        const dStr = day.toISOString().split('T')[0];
        schedule[m.name][dStr] = { effort: 0, tasks: [] };
      });
    });

    tasks.filter(t => t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED).forEach(task => {
      if (!task.assignee || !task.startDate || !task.dueDate) return;
      if (!schedule[task.assignee]) return;

      const start = new Date(task.startDate);
      const end = new Date(task.dueDate);
      const est = task.estDays || 1;

      let businessDaysCount = 0;
      const cur = new Date(start);
      while (cur <= end) {
        const dayOfWeek = cur.getDay();
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
          businessDaysCount++;
        }
        cur.setDate(cur.getDate() + 1);
      }

      const dailyEffort = businessDaysCount > 0 ? est / businessDaysCount : est;

      scheduleWeekDays.forEach(day => {
        const dStr = day.toISOString().split('T')[0];
        if (day >= start && day <= end) {
          schedule[task.assignee][dStr].effort += dailyEffort;
          schedule[task.assignee][dStr].tasks.push(task);
        }
      });
    });

    const conflictsList: { member: string; date: string; effort: number; tasks: typeof tasks }[] = [];
    activeMembers.forEach(m => {
      scheduleWeekDays.forEach(day => {
        const dStr = day.toISOString().split('T')[0];
        const alloc = schedule[m.name]?.[dStr];
        if (alloc && alloc.effort > 1.0) {
          conflictsList.push({
            member: m.name,
            date: dStr,
            effort: parseFloat(alloc.effort.toFixed(1)),
            tasks: alloc.tasks
          });
        }
      });
    });

    const underutilizedList = activeMembers.filter(m => {
      const totalWeekly = scheduleWeekDays.reduce((acc, d) => {
        const dStr = d.toISOString().split('T')[0];
        return acc + (schedule[m.name]?.[dStr]?.effort || 0);
      }, 0);
      return totalWeekly < 2.0;
    });

    const recs: string[] = [];
    if (conflictsList.length > 0) {
      const overloadedNames = Array.from(new Set(conflictsList.map(c => c.member)));
      recs.push(`Detected workload spikes for ${overloadedNames.join(', ')}. Recommend reassigning low-priority tasks.`);
    }
    if (underutilizedList.length > 0) {
      recs.push(`Available capacity detected for ${underutilizedList.map(u => u.name).join(', ')}. Candidate resources for task offloading.`);
    }
    if (recs.length === 0) {
      recs.push("Workload is optimally balanced across all active team members for this period.");
    }

    return {
      dailySchedule: schedule,
      conflicts: conflictsList,
      recommendations: recs,
      underutilized: underutilizedList
    };
  }, [activeMembers, scheduleWeekDays, tasks]);

  // Automated Schedule Shifting / Batch Action
  const handleShiftDates = (daysDelta: number) => {
    if (confirm(`Shift all active uncompleted tasks by ${daysDelta > 0 ? `+${daysDelta}` : daysDelta} business days?`)) {
      const updated = tasks.map(t => {
        if (t.status === TaskStatus.COMPLETED) return t;
        try {
          return {
            ...t,
            startDate: addBusDays(t.startDate, daysDelta),
            dueDate: addBusDays(t.dueDate, daysDelta)
          };
        } catch {
          return t;
        }
      });
      updateProject({ tasks: updated });
      addLog('Schedule Shifted', 'CAPACITY', `Shifted active task timelines by ${daysDelta} days`);
    }
  };

  // Auto-Balance Action: Shifts non-critical tasks from overloaded devs to available devs
  const handleAutoBalance = () => {
    if (conflicts.length === 0) {
      toast.info("No conflicts to resolve! Workload is already balanced.");
      return;
    }
    if (underutilized.length === 0) {
      toast.warning("No available team members found to reallocate work to. Consider hiring or extending deadlines.");
      return;
    }

    if (confirm("Execute AI Copilot Auto-Balance? This will reassign non-critical tasks from overloaded team members to available peers.")) {
      let reallocatedCount = 0;
      let targetTasks = [...tasks];

      conflicts.forEach(conflict => {
        const candidateTasks = conflict.tasks.filter(t => t.priority !== 'Critical');
        if (candidateTasks.length > 0 && underutilized.length > 0) {
          const taskToMove = candidateTasks[0];
          const recipient = underutilized[reallocatedCount % underutilized.length];

          targetTasks = targetTasks.map(t => {
            if (t.id === taskToMove.id) {
              return { ...t, assignee: recipient.name };
            }
            return t;
          });
          reallocatedCount++;
        }
      });

      if (reallocatedCount > 0) {
        updateProject({ tasks: targetTasks });
        addLog('Auto-Balance Executed', 'CAPACITY', `Reassigned ${reallocatedCount} tasks to balance workloads.`);
        toast.success(`Successfully rebalanced ${reallocatedCount} task(s) across available team members!`);
      } else {
        toast.warning("Could not reassign tasks automatically: all overloaded tasks are flagged Critical.");
      }
    }
  };

  // Extract unique roles for filtering
  const roles = ['all', ...Array.from(new Set(members.map(m => m.role).filter(Boolean)))];

  // Calculate load distribution across ALL members for consistent telemetry and preset statistics
  const calculateAllCapacity = () => {
    const today = new Date();
    // Get start of current week
    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - today.getDay() + (today.getDay() === 0 ? -6 : 1));
    startOfWeek.setHours(0, 0, 0, 0);

    const weeks = [0, 1, 2, 3, 4, 5, 6, 7].map(w => {
      const d = new Date(startOfWeek);
      d.setDate(d.getDate() + (w * 7));
      return d;
    });

    const allMemberLoads = members.map(member => {
      const memberTasks = tasks.filter(t => t.assignee === member.name && t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED);
      
      const weeklyEffort = weeks.map(weekStart => {
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekEnd.getDate() + 7);

        let totalDays = 0;
        const contributingTasks: Array<{
          id: string;
          name: string;
          estDays: number;
          dailyLoad: number;
          daysInWeek: number;
          status: string;
          priority: string;
          module?: string;
          startDate: string;
          dueDate: string;
        }> = [];

        memberTasks.forEach(task => {
          const taskStart = new Date(task.startDate);
          const taskEnd = new Date(task.dueDate);
          
          // Intersection of task days and week days
          const rangeStart = taskStart > weekStart ? taskStart : weekStart;
          const rangeEnd = taskEnd < weekEnd ? taskEnd : weekEnd;

          if (rangeStart < rangeEnd) {
            const workingDaysInTask = getBusinessDays(task.startDate, task.dueDate);
            const workingDaysInIntersection = getBusinessDays(
              rangeStart.toISOString().split('T')[0], 
              rangeEnd.toISOString().split('T')[0]
            );

            if (workingDaysInTask > 0) {
              const effortPerDay = task.estDays / workingDaysInTask;
              const contribution = effortPerDay * workingDaysInIntersection;
              totalDays += contribution;
              contributingTasks.push({
                id: task.id,
                name: task.name,
                estDays: task.estDays,
                dailyLoad: Number(effortPerDay.toFixed(1)),
                daysInWeek: workingDaysInIntersection,
                status: task.status,
                priority: task.priority || 'medium',
                module: task.module,
                startDate: task.startDate,
                dueDate: task.dueDate
              });
            }
          }
        });

        const totalDaysFixed = Number(totalDays.toFixed(2));
        const utilization = Math.round((totalDaysFixed / settings.daysPerWeek) * 100);

        return {
          days: totalDaysFixed,
          utilization,
          tasks: contributingTasks
        };
      });

      const totalLoad = weeklyEffort.reduce((a, b) => a + b.days, 0);
      const avgLoad = Number((totalLoad / weeks.length).toFixed(2));

      return {
        ...member,
        weeklyEffort,
        totalLoad,
        avgLoad,
        utilization: Math.round((avgLoad / settings.daysPerWeek) * 100)
      };
    });

    return { weeks, allMemberLoads };
  };

  const { weeks, allMemberLoads } = useMemo(() => calculateAllCapacity(), [members, tasks, settings.daysPerWeek]);

  // Dynamic Preset Counts
  const presetCounts = useMemo(() => {
    let overloaded = 0;
    let optimal = 0;
    let underallocated = 0;
    let idle = 0;
    let conflictCount = 0;

    allMemberLoads.forEach(m => {
      const isOver = m.utilization > 100 || m.weeklyEffort.some(w => w.utilization > 100);
      if (isOver) overloaded++;
      else if (m.utilization >= 50 && m.utilization <= 100) optimal++;
      else if (m.utilization > 0 && m.utilization < 50) underallocated++;
      else if (m.utilization === 0) idle++;

      if (conflicts.some(c => c.member === m.name)) conflictCount++;
    });

    return {
      all: allMemberLoads.length,
      overloaded,
      optimal,
      underallocated,
      idle,
      conflicts: conflictCount
    };
  }, [allMemberLoads, conflicts]);

  const PRESETS: { id: CapacityPreset; label: string; icon: any; count: number; color?: string }[] = [
    { id: 'all', label: 'All Resources', icon: Users, count: presetCounts.all },
    { id: 'overloaded', label: 'Overloaded (>100%)', icon: AlertTriangle, count: presetCounts.overloaded, color: 'text-rose-500' },
    { id: 'optimal', label: 'Optimal (50–100%)', icon: CheckCircle2, count: presetCounts.optimal, color: 'text-emerald-500' },
    { id: 'underallocated', label: 'Underallocated (<50%)', icon: Clock, count: presetCounts.underallocated, color: 'text-sky-500' },
    { id: 'idle', label: 'Idle (0%)', icon: Check, count: presetCounts.idle, color: 'text-slate-400' },
    { id: 'conflicts', label: 'With Conflicts', icon: AlertCircle, count: presetCounts.conflicts, color: 'text-amber-500' }
  ];

  const hasActiveFilters = activePreset !== 'all' || roleFilter !== 'all' || Boolean(searchQuery.trim());

  const resetAllFilters = () => {
    setActivePreset('all');
    setRoleFilter('all');
    setSearchQuery('');
  };

  // Filtered members based on role, search, and preset
  const memberLoad = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return allMemberLoads.filter(member => {
      if (roleFilter !== 'all' && member.role !== roleFilter) return false;
      if (q && !member.name.toLowerCase().includes(q) && !(member.role || '').toLowerCase().includes(q)) return false;

      if (activePreset === 'overloaded' && member.utilization <= 100 && !member.weeklyEffort.some(w => w.utilization > 100)) return false;
      if (activePreset === 'optimal' && (member.utilization < 50 || member.utilization > 100 || member.weeklyEffort.some(w => w.utilization > 100))) return false;
      if (activePreset === 'underallocated' && (member.utilization === 0 || member.utilization >= 50)) return false;
      if (activePreset === 'idle' && member.utilization > 0) return false;
      if (activePreset === 'conflicts' && !conflicts.some(c => c.member === member.name)) return false;

      return true;
    });
  }, [allMemberLoads, roleFilter, searchQuery, activePreset, conflicts]);

  // Backward-compatible filteredMembers reference
  const filteredMembers = memberLoad;

  // Peek Sequential Navigation
  const peekMember = useMemo(() => allMemberLoads.find(m => m.name === peekMemberName) || null, [allMemberLoads, peekMemberName]);
  const peekMemberIndex = useMemo(() => memberLoad.findIndex(m => m.name === peekMemberName), [memberLoad, peekMemberName]);

  const handlePrevMember = () => {
    if (peekMemberIndex > 0) {
      setPeekMemberName(memberLoad[peekMemberIndex - 1].name);
    }
  };

  const handleNextMember = () => {
    if (peekMemberIndex >= 0 && peekMemberIndex < memberLoad.length - 1) {
      setPeekMemberName(memberLoad[peekMemberIndex + 1].name);
    }
  };

  // Keyboard navigation & search focus listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === '[') {
        e.preventDefault();
        handlePrevMember();
      }
      if (e.key === ']') {
        e.preventDefault();
        handleNextMember();
      }
      if (e.key === 'Escape') {
        if (peekMemberName) setPeekMemberName(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [peekMemberIndex, memberLoad, peekMemberName]);

  // Color-coded logic depending on the view mode (Classic vs. Saturated Heatmap)
  const getCellColor = (days: number, mode: 'classic' | 'heatmap' | 'cards') => {
    const pct = (days / settings.daysPerWeek) * 100;
    
    if (mode === 'classic') {
      if (pct > 100) return 'bg-rose-500/10 text-rose-500 border-rose-500/30';
      if (pct > 80) return 'bg-amber-500/10 text-amber-500 border-amber-500/30';
      if (pct > 20) return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30';
      return 'bg-[var(--color-surface-2)] text-[var(--color-text-muted)] border-[var(--color-divider)]';
    } else {
      // Heatmap view: Solid saturated blocks
      if (pct === 0) return 'bg-[var(--color-surface-2)] text-[var(--color-text-faint)] border-[var(--color-divider)] hover:border-[var(--color-border)]';
      if (pct < 20) return 'bg-sky-500/20 text-sky-500 border-sky-500/30 hover:bg-sky-500/30';
      if (pct <= 80) return 'bg-emerald-500 text-white border-emerald-600 hover:bg-emerald-600';
      if (pct <= 100) return 'bg-amber-500 text-white border-amber-600 hover:bg-amber-600';
      return 'bg-rose-600 text-white border-rose-700 hover:bg-rose-700';
    }
  };

  // Find peak week index for auto inspection
  const getPeakWeekIndex = (member: typeof memberLoad[0]) => {
    let maxDays = -1;
    let peakIdx = 0;
    member.weeklyEffort.forEach((eff, idx) => {
      if (eff.days > maxDays) {
        maxDays = eff.days;
        peakIdx = idx;
      }
    });
    return peakIdx;
  };

  // Interactive selected cell details lookup
  const selectedActiveCell = selectedCoords ? (() => {
    const m = memberLoad.find(member => member.name === selectedCoords.memberName);
    if (!m) return null;
    const effort = m.weeklyEffort[selectedCoords.weekIdx];
    if (!effort) return null;
    return {
      memberName: m.name,
      memberRole: m.role,
      weekIdx: selectedCoords.weekIdx,
      weekStart: weeks[selectedCoords.weekIdx],
      days: effort.days,
      utilization: effort.utilization,
      tasks: effort.tasks
    };
  })() : null;

  // Leveling alternative resource recommendation lookup
  const alternativeResource = selectedActiveCell ? (() => {
    const candidate = memberLoad
      .filter(m => m.name !== selectedActiveCell.memberName && m.role === selectedActiveCell.memberRole)
      .map(m => ({
        name: m.name,
        role: m.role,
        avgLoad: m.avgLoad,
        utilization: m.utilization,
        weekLoad: m.weeklyEffort[selectedActiveCell.weekIdx]?.days || 0,
        weekUtil: m.weeklyEffort[selectedActiveCell.weekIdx]?.utilization || 0
      }))
      .sort((a, b) => a.weekLoad - b.weekLoad);
    return candidate.length > 0 ? candidate[0] : null;
  })() : null;

  // Reusable Allocation Analysis Details content
  const renderAllocationDetailsContent = (onClose: () => void, isMobile: boolean = false) => {
    if (!selectedActiveCell) return null;

    return (
      <div className="space-y-4 sm:space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[var(--color-divider)]">
          <h2 className="font-bold text-[var(--color-text)] text-base">Week {selectedActiveCell.weekIdx + 1} Analysis</h2>
          <button 
            type="button"
            onClick={onClose}
            aria-label="Close allocation details"
            className="p-1.5 min-h-[36px] min-w-[36px] hover:bg-[var(--color-surface)] rounded-xl text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors cursor-pointer flex items-center justify-center active:scale-95"
          >
            <X size={16} />
          </button>
        </div>

        {/* Resource profile card */}
        <div className="bg-[var(--color-surface)] p-4 rounded-2xl border border-[var(--color-divider)] space-y-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-highlight-hex)] border border-[var(--color-primary-hex)]/20 text-[var(--color-primary-hex)] flex items-center justify-center font-bold text-sm shrink-0">
              {selectedActiveCell.memberName.charAt(0)}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-xs text-[var(--color-text)] truncate">{selectedActiveCell.memberName}</h3>
              <p className="text-xs text-[var(--color-text-muted)] truncate">{selectedActiveCell.memberRole || 'Unspecified Role'}</p>
            </div>
          </div>

          <div className="pt-2.5 border-t border-[var(--color-divider)] flex items-center justify-between text-xs">
            <span className="text-[var(--color-text-muted)] font-medium">Week Start:</span>
            <span className="font-mono font-semibold text-[var(--color-text)]">
              {selectedActiveCell.weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </span>
          </div>

          {/* Utilization gauge */}
          <div className="space-y-1.5 pt-1">
            <div className="flex justify-between text-xs text-[var(--color-text-muted)] font-medium">
              <span>Allocated Workload</span>
              <span className={clsx(
                "font-mono font-bold",
                selectedActiveCell.utilization > 100 ? "text-rose-500" : "text-[var(--color-primary-hex)]"
              )}><AnimatedMetric value={selectedActiveCell.utilization} suffix="%" /> ({selectedActiveCell.days}d / {settings.daysPerWeek}d)</span>
            </div>
            <AnimatedProgressBar 
              progress={selectedActiveCell.utilization} 
              height={8} 
              barClassName={selectedActiveCell.utilization > 100 ? "bg-rose-500" : "bg-[var(--color-primary-hex)]"} 
            />
          </div>
        </div>

        {/* Contributing Tasks Module */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold text-[var(--color-text)] flex items-center gap-1.5">
            <Briefcase size={13} className="text-[var(--color-primary-hex)]" />
            Contributing Tasks ({selectedActiveCell.tasks.length})
          </h3>

          {selectedActiveCell.tasks.length > 0 ? (
            <div className={clsx("space-y-2.5 overflow-y-auto custom-scroll pr-1", isMobile ? "max-h-60" : "max-h-72")}>
              {selectedActiveCell.tasks.map((task, idx) => (
                <div key={idx} className="bg-[var(--color-surface)] p-3.5 rounded-xl border border-[var(--color-divider)] space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-[var(--color-text)] text-xs line-clamp-2">
                      {task.name}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--color-surface-2)] border border-[var(--color-divider)] text-[var(--color-text-muted)] shrink-0">
                      {task.priority}
                    </span>
                  </div>

                  {task.module && (
                    <div className="text-[11px] text-[var(--color-text-muted)] font-medium">
                      Module: <span className="text-[var(--color-text)]">{task.module}</span>
                    </div>
                  )}

                  <div className="pt-2 border-t border-[var(--color-divider)] flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                    <span>Allocated Effort:</span>
                    <span className="font-mono font-semibold text-[var(--color-text)]">
                      {task.daysInWeek}d this week ({task.dailyLoad}d/day)
                    </span>
                  </div>

                  <div className="text-[11px] text-[var(--color-text-faint)] flex items-center gap-1 font-mono">
                    <Clock size={11} />
                    <span>{task.startDate} to {task.dueDate}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-[var(--color-surface)] p-5 rounded-xl border border-[var(--color-divider)] text-center text-[var(--color-text-muted)] text-xs">
              No active tasks scheduled for this resource this week.
            </div>
          )}
        </div>

        {/* Resource Leveling Intelligent Recommendation Engine */}
        <div className="bg-[var(--color-surface)] p-4 rounded-2xl border border-[var(--color-divider)] space-y-2.5 shadow-xs">
          <h3 className="text-xs font-bold text-[var(--color-text)] flex items-center gap-1.5">
            <Cpu size={14} className="text-[var(--color-primary-hex)]" />
            Allocation Advisory
          </h3>
          
          <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
            {selectedActiveCell.utilization > 100 ? (
              <>
                <strong className="text-rose-500 font-semibold">Over-Allocation: </strong>
                {selectedActiveCell.memberName} is overloaded by {selectedActiveCell.utilization - 100}% this week.
                {alternativeResource ? (
                  <span> Consider transferring backlog tasks to <strong className="text-[var(--color-text)] font-semibold">{alternativeResource.name}</strong>, who has {settings.daysPerWeek - alternativeResource.weekLoad}d spare capacity.</span>
                ) : (
                  <span> Recommend adjusting timeline bounds to minimize parallel overlap.</span>
                )}
              </>
            ) : selectedActiveCell.utilization > 80 ? (
              <>
                <strong className="text-amber-500 font-semibold">Heavy Load: </strong>
                {selectedActiveCell.memberName} is operating at {selectedActiveCell.utilization}% capacity. Nearing saturation.
              </>
            ) : selectedActiveCell.utilization > 20 ? (
              <>
                <strong className="text-emerald-500 font-semibold">Healthy: </strong>
                Workload is within healthy boundaries ({selectedActiveCell.utilization}%).
              </>
            ) : (
              <>
                <strong className="text-sky-500 font-semibold">Under-Allocated: </strong>
                {selectedActiveCell.memberName} is operating at {selectedActiveCell.utilization}% capacity. Available for assignment.
              </>
            )}
          </p>

          {alternativeResource && selectedActiveCell.utilization > 100 && (
            <div className="pt-2 border-t border-[var(--color-divider)] text-xs text-[var(--color-text-muted)] flex items-center justify-between">
              <span className="font-medium">Leveling Candidate:</span>
              <span className="font-mono text-[var(--color-primary-hex)] font-bold">
                {alternativeResource.name} ({alternativeResource.weekUtil}%)
              </span>
            </div>
          )}
        </div>

        {/* Mobile Dismiss Button */}
        {isMobile && (
          <div className="pt-2">
            <button
              type="button"
              onClick={onClose}
              className="w-full h-11 bg-[var(--color-surface-2)] hover:bg-[var(--color-surface-offset)] border border-[var(--color-divider)] text-[var(--color-text)] rounded-xl font-bold text-xs flex items-center justify-center transition-colors active:scale-98 cursor-pointer"
            >
              Done
            </button>
          </div>
        )}
      </div>
    );
  };

  // Reusable General Advisory Panel for desktop docked sidebar & mobile inspection
  const renderGeneralAdvisoryPanel = () => {
    return (
      <div className="h-full flex flex-col justify-between space-y-4">
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2.5 border-b border-[var(--color-divider)]">
            <div className="flex items-center gap-1.5">
              <h2 className="font-bold text-[var(--color-text)] text-sm sm:text-base">Allocation Advisory</h2>
              <SectionHelpButton view="capacity" section="Daily Load Thresholds" label="Allocation Advisory guide" size={13} />
            </div>
            <button 
              type="button"
              onClick={handleCloseAdvisory}
              aria-label="Close allocation details"
              className="p-1 hover:bg-[var(--color-surface-2)] rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>

          {/* Overload Alerts */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-[var(--color-text)] flex items-center gap-1.5">
              <AlertTriangle size={13} className="text-rose-500" />
              Overload Alerts ({memberLoad.filter(m => m.utilization > 100).length})
            </h3>

            {memberLoad.filter(m => m.utilization > 100).length > 0 ? (
              <div className="space-y-1.5">
                {memberLoad.filter(m => m.utilization > 100).slice(0, 4).map((member, idx) => {
                  const peakIdx = getPeakWeekIndex(member);
                  return (
                    <div key={idx} className="bg-[var(--color-surface-2)] p-2.5 rounded-xl border border-[var(--color-divider)] flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--color-text)] truncate">{member.name}</div>
                        <div className="text-[10px] text-[var(--color-text-muted)] truncate">{member.role}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCoords({ memberName: member.name, weekIdx: peakIdx });
                          setShowAdvisoryPanel(true);
                        }}
                        className="px-2 py-1 bg-rose-500/10 text-rose-500 border border-rose-500/20 text-[10px] font-bold rounded-lg flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                      >
                        Peak Wk {peakIdx + 1} <ChevronRight size={10} />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="bg-[var(--color-surface-2)] p-3 rounded-xl border border-[var(--color-divider)] text-center text-[var(--color-text-muted)] text-[11px]">
                All resources operating under safe capacity thresholds.
              </div>
            )}
          </div>

          {/* Available Reserves */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-[var(--color-text)] flex items-center gap-1.5">
              <CheckCircle2 size={13} className="text-emerald-500" />
              Available Reserves ({memberLoad.filter(m => m.utilization < 40).length})
            </h3>

            {memberLoad.filter(m => m.utilization < 40).length > 0 ? (
              <div className="space-y-1.5">
                {memberLoad.filter(m => m.utilization < 40).slice(0, 4).map((member, idx) => (
                  <div key={idx} className="bg-[var(--color-surface-2)] p-2.5 rounded-xl border border-[var(--color-divider)] flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-[var(--color-text)] truncate">{member.name}</div>
                      <div className="text-[10px] text-[var(--color-text-muted)] truncate">{member.role}</div>
                    </div>
                    <span className="px-2 py-0.5 bg-sky-500/10 text-sky-500 border border-sky-500/20 text-[10px] font-bold font-mono rounded-md shrink-0">
                      {member.utilization}% Avg
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-[var(--color-surface-2)] p-3 rounded-xl border border-[var(--color-divider)] text-center text-[var(--color-text-muted)] text-[11px]">
                All resources are heavily utilized.
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <MotionPage className="flex flex-col h-full bg-[var(--color-bg)] overflow-hidden">
      <PageHeader
        icon={BarChart3}
        title="Resource Capacity & Scheduling"
        subtitle={`${activeMembers.length} Active Engineers • 5-Day Workstation Scheduler & 8-Week Workload Heatmap`}
        actions={
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <div className="flex items-center gap-1">
              <button 
                onClick={() => handleShiftDates(-1)}
                className="h-9 px-2.5 sm:px-3 border border-[var(--color-divider)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-2)] text-[var(--color-text)] rounded-xl text-xs font-semibold transition-colors cursor-pointer active:scale-95 flex items-center gap-1 shadow-2xs"
                title="Shift all active uncompleted tasks backward by 1 business day"
              >
                <span>-1d Shift</span>
              </button>
              <button 
                onClick={() => handleShiftDates(1)}
                className="h-9 px-2.5 sm:px-3 border border-[var(--color-divider)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-2)] text-[var(--color-text)] rounded-xl text-xs font-semibold transition-colors cursor-pointer active:scale-95 flex items-center gap-1 shadow-2xs"
                title="Shift all active uncompleted tasks forward by 1 business day"
              >
                <span>+1d Shift</span>
              </button>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 sm:gap-2.5 bg-[var(--color-surface-2)] p-1 px-2.5 rounded-xl border border-[var(--color-divider)]">
              <Settings2 size={13} className="text-[var(--color-text-muted)] shrink-0" />
              <div className="flex items-center gap-2 text-xs divide-x divide-[var(--color-divider)]">
                <div className="flex items-center gap-1">
                  <span className="font-semibold text-[var(--color-text-muted)] text-[11px]">Cap/Wk:</span>
                  <input 
                    type="number" 
                    step="0.5"
                    min="1"
                    max="7"
                    value={settings.daysPerWeek}
                    onChange={(e) => updateSettings({ daysPerWeek: parseFloat(e.target.value) || 5 })}
                    className="w-9 text-center font-bold text-[var(--color-primary-hex)] bg-[var(--color-surface)] border border-[var(--color-divider)] rounded-lg focus:outline-none focus:ring-1 focus:ring-[var(--color-primary-hex)] py-0.5 text-xs"
                  />
                </div>
                <div className="flex items-center gap-1 pl-2">
                  <span className="font-semibold text-[var(--color-text-muted)] text-[11px]">Workdays:</span>
                  <input 
                    type="number" 
                    max={7}
                    min={1}
                    value={settings.workDays}
                    onChange={(e) => updateSettings({ workDays: parseInt(e.target.value) || 5 })}
                    className="w-9 text-center font-bold text-[var(--color-primary-hex)] bg-[var(--color-surface)] border border-[var(--color-divider)] rounded-lg focus:outline-none focus:ring-1 focus:ring-[var(--color-primary-hex)] py-0.5 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>
        }
        primaryAction={
          <button 
            onClick={handleAutoBalance}
            className={clsx(
              "h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer active:scale-95",
              conflicts.length > 0 
                ? "bg-rose-500 hover:bg-rose-600 text-white" 
                : "bg-[var(--color-primary-hex)] hover:opacity-95 text-[var(--color-primary-text)]"
            )}
            title="Automatically reassign non-critical tasks from overloaded engineers to available peers"
          >
            <Cpu size={14} /> 
            <span>Balance Workload</span>
            {conflicts.length > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-white/20 text-white font-mono text-[10px] font-bold">
                {conflicts.length}
              </span>
            )}
          </button>
        }
      />

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* 1. COLLAPSIBLE TELEMETRY STATS RIBBON (Minimized by default)             */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {(() => {
        const avgUtil = Math.round(memberLoad.reduce((acc, m) => acc + m.utilization, 0) / (memberLoad.length || 1));
        const overloadedCount = memberLoad.filter(m => m.utilization > 100).length;
        const idleCount = memberLoad.filter(m => m.utilization < 30).length;
        return (
          <div className="px-4 sm:px-6 pt-2.5 shrink-0">
            <CollapsibleSummaryStrip
              title="Capacity Telemetry"
              summary={[
                { label: 'Resources', value: `${filteredMembers.length} Members`, tone: 'primary' },
                { label: 'Avg Utilization', value: `${avgUtil}%`, tone: 'emerald' },
                { label: 'Overload Alert', value: `${overloadedCount} Overloaded`, tone: overloadedCount > 0 ? 'rose' : 'emerald' },
                { label: 'Available Reserves', value: `${idleCount} Idle`, tone: 'sky' }
              ]}
              contentClassName="pt-2.5 pb-0.5"
            >
              <StaggerContainer className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                <StaggerItem className="bg-[var(--color-surface)] p-2.5 sm:px-3.5 sm:py-2 rounded-xl border border-[var(--color-divider)] flex items-center justify-between gap-2 shadow-2xs">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-faint)] truncate block">Resources</span>
                    <span className="text-sm sm:text-base font-bold font-mono text-[var(--color-text)] truncate block">
                      <AnimatedMetric value={filteredMembers.length} /> Members
                    </span>
                  </div>
                  <div className="w-7 h-7 rounded-lg bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)] flex items-center justify-center shrink-0">
                    <Users size={14} />
                  </div>
                </StaggerItem>

                <StaggerItem className="bg-[var(--color-surface)] p-2.5 sm:px-3.5 sm:py-2 rounded-xl border border-[var(--color-divider)] flex items-center justify-between gap-2 shadow-2xs">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-faint)] truncate block">Avg Utilization</span>
                    <span className="text-sm sm:text-base font-bold font-mono text-[var(--color-text)] truncate block">
                      <AnimatedMetric value={avgUtil} suffix="%" />
                    </span>
                  </div>
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                    <TrendingUp size={14} />
                  </div>
                </StaggerItem>

                <StaggerItem className={clsx(
                  "p-2.5 sm:px-3.5 sm:py-2 rounded-xl border flex items-center justify-between gap-2 shadow-2xs transition-colors",
                  overloadedCount > 0 
                    ? "bg-rose-500/10 border-rose-500/30 text-rose-500" 
                    : "bg-[var(--color-surface)] border-[var(--color-divider)]"
                )}>
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-faint)] truncate block">Overload Alert</span>
                    <span className={clsx("text-sm sm:text-base font-bold font-mono truncate block", overloadedCount > 0 ? "text-rose-500" : "text-emerald-500")}>
                      <AnimatedMetric value={overloadedCount} /> Overloaded
                    </span>
                  </div>
                  <div className={clsx("w-7 h-7 rounded-lg flex items-center justify-center shrink-0", overloadedCount > 0 ? "bg-rose-500/20 text-rose-500" : "bg-emerald-500/10 text-emerald-500")}>
                    <AlertTriangle size={14} />
                  </div>
                </StaggerItem>

                <StaggerItem className="bg-[var(--color-surface)] p-2.5 sm:px-3.5 sm:py-2 rounded-xl border border-[var(--color-divider)] flex items-center justify-between gap-2 shadow-2xs">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-faint)] truncate block">Available Reserves</span>
                    <span className="text-sm sm:text-base font-bold font-mono text-sky-500 truncate block">
                      <AnimatedMetric value={idleCount} /> Idle
                    </span>
                  </div>
                  <div className="w-7 h-7 rounded-lg bg-sky-500/10 text-sky-500 flex items-center justify-center shrink-0">
                    <CheckCircle2 size={14} />
                  </div>
                </StaggerItem>
              </StaggerContainer>
            </CollapsibleSummaryStrip>
          </div>
        );
      })()}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* 1B. LINEAR-GRADE QUICK FILTER PRESETS STRIP                             */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <div className="px-4 sm:px-6 pt-2 shrink-0 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
          {PRESETS.map((p) => {
            const Icon = p.icon;
            const isActive = activePreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setActivePreset(p.id)}
                className={clsx(
                  "px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 border",
                  isActive
                    ? "bg-[var(--color-primary-hex)] text-white border-[var(--color-primary-hex)] shadow-2xs"
                    : "bg-[var(--color-surface)] hover:bg-[var(--color-surface-2)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] border-[var(--color-divider)]"
                )}
              >
                <Icon size={12} className={clsx(isActive ? "text-white" : p.color || "text-[var(--color-text-muted)]")} />
                <span>{p.label}</span>
                <span
                  className={clsx(
                    "ml-0.5 px-1.5 py-0.2 rounded-full font-mono text-[10px] font-bold",
                    isActive ? "bg-white/20 text-white" : "bg-[var(--color-surface-2)] text-[var(--color-text-muted)]"
                  )}
                >
                  {p.count}
                </span>
              </button>
            );
          })}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetAllFilters}
            className="text-xs text-[var(--color-primary-hex)] hover:underline font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer px-2 py-1"
          >
            <X size={12} /> Reset filters
          </button>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* 2. CONSOLIDATED COMMAND & CONTROL TOOLBAR (Single Row, Height ~44px)     */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <div className="px-4 sm:px-6 py-2.5 shrink-0 flex flex-wrap items-center justify-between gap-2">
        
        {/* Left: View Mode Segmented Switch */}
        <div className="flex items-center gap-1 bg-[var(--color-surface-2)] p-1 rounded-xl shrink-0 max-w-full overflow-x-auto no-scrollbar border border-[var(--color-divider)]">
          <button
            type="button"
            onClick={() => setViewMode('heatmap')}
            className={clsx(
              "px-3 py-1.5 min-h-[32px] rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shrink-0",
              viewMode === 'heatmap' 
                ? "bg-[var(--color-primary-hex)] text-[var(--color-primary-text)] shadow-xs" 
                : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
            )}
          >
            <Layers size={13} />
            <span>Heatmap Grid</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('schedule')}
            className={clsx(
              "px-3 py-1.5 min-h-[32px] flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer active:scale-95 shrink-0 relative",
              viewMode === 'schedule' 
                ? "bg-[var(--color-primary-hex)] text-[var(--color-primary-text)] shadow-xs" 
                : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
            )}
          >
            <Calendar size={13} />
            <span>Daily Scheduler</span>
            {conflicts.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse ml-0.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={clsx(
              "px-3 py-1.5 min-h-[32px] flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer active:scale-95 shrink-0",
              viewMode === 'cards' 
                ? "bg-[var(--color-primary-hex)] text-[var(--color-primary-text)] shadow-xs" 
                : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
            )}
          >
            <LayoutGrid size={13} />
            <span>Member Cards</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('classic')}
            className={clsx(
              "px-3 py-1.5 min-h-[32px] flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer active:scale-95 shrink-0",
              viewMode === 'classic' 
                ? "bg-[var(--color-primary-hex)] text-[var(--color-primary-text)] shadow-xs" 
                : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
            )}
          >
            <TableIcon size={13} />
            <span>Classic</span>
          </button>
        </div>

        {/* Center / Right Dynamic Controls */}
        <div className="flex items-center gap-2 flex-wrap justify-between md:justify-end min-w-0 flex-1">
          
          {/* Mode-Specific Inline Controls */}
          {viewMode === 'schedule' ? (
            /* Inline Week Navigator for Scheduler (Saves 80px separate card) */
            <div className="flex items-center gap-1 bg-[var(--color-surface)] p-1 rounded-xl border border-[var(--color-divider)]">
              <button 
                onClick={handlePrevScheduleWeek}
                className="w-7 h-7 hover:bg-[var(--color-surface-2)] rounded-lg flex items-center justify-center transition-colors cursor-pointer text-[var(--color-text)]"
                aria-label="Previous week"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="font-mono text-xs font-bold px-2 text-[var(--color-text)] whitespace-nowrap">
                {scheduleWeekDays[0]?.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – {scheduleWeekDays[4]?.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
              </span>
              <button 
                onClick={handleNextScheduleWeek}
                className="w-7 h-7 hover:bg-[var(--color-surface-2)] rounded-lg flex items-center justify-center transition-colors cursor-pointer text-[var(--color-text)]"
                aria-label="Next week"
              >
                <ChevronRight size={14} />
              </button>
              <button 
                onClick={handleTodayScheduleWeek}
                className="px-2 py-1 bg-[var(--color-surface-2)] hover:bg-[var(--color-surface-offset)] text-[var(--color-text)] rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ml-1"
              >
                Today
              </button>
            </div>
          ) : (
            /* Heatmap / Classic Spotlight & Metric Controls (Inline, Compact) */
            <div className="flex items-center gap-2 bg-[var(--color-surface)] p-1 px-2 rounded-xl border border-[var(--color-divider)]">
              <label className="flex items-center gap-1.5 cursor-pointer select-none text-xs text-[var(--color-text-muted)]">
                <input
                  type="checkbox"
                  checked={enableSpotlight}
                  onChange={(e) => setEnableSpotlight(e.target.checked)}
                  className="rounded text-[var(--color-primary-hex)] focus:ring-[var(--color-primary-hex)] h-3.5 w-3.5"
                />
                <span className="font-semibold text-[11px]">Spotlight</span>
              </label>
              {enableSpotlight && (
                <div className="flex items-center gap-1.5 pl-1.5 border-l border-[var(--color-divider)]">
                  <input
                    type="range"
                    min="50"
                    max="150"
                    step="10"
                    value={spotlightThreshold}
                    onChange={(e) => setSpotlightThreshold(parseInt(e.target.value))}
                    aria-label="Spotlight allocation threshold percentage"
                    className="w-16 h-1.5 rounded-lg appearance-none cursor-pointer accent-[var(--color-primary-hex)] bg-[var(--color-surface-2)]"
                  />
                  <span className="font-mono text-[10px] font-bold text-[var(--color-primary-hex)] w-7 text-right">
                    {spotlightThreshold}%
                  </span>
                </div>
              )}
              <div className="flex items-center gap-1 pl-1.5 border-l border-[var(--color-divider)] text-xs text-[var(--color-text-muted)]">
                <span className="text-[11px]">Metric:</span>
                <select
                  value={heatmapMetric}
                  onChange={(e: any) => setHeatmapMetric(e.target.value)}
                  aria-label="Heatmap metric display"
                  className="bg-transparent text-xs font-bold text-[var(--color-text)] focus:outline-none cursor-pointer"
                >
                  <option value="days">Days</option>
                  <option value="percent">% Util</option>
                  <option value="none">Blank</option>
                </select>
              </div>
            </div>
          )}

          {/* Role Filter Dropdown */}
          <div className="relative">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter members by role"
              className="h-9 px-2.5 pr-7 bg-[var(--color-surface)] border border-[var(--color-divider)] rounded-xl text-xs font-semibold text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary-hex)] cursor-pointer appearance-none shadow-2xs"
            >
              <option value="all">All Roles</option>
              {roles.filter(r => r !== 'all').map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <ChevronRight size={12} className="absolute right-2.5 top-1/2 -translate-y-1/2 rotate-90 text-[var(--color-text-muted)] pointer-events-none" />
          </div>

          {/* Search Input */}
          <div className="relative w-40 xl:w-44 shrink-0">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search resources... (/)"
              aria-label="Search resources"
              className="w-full h-9 pl-8 pr-7 bg-[var(--color-surface)] border border-[var(--color-divider)] rounded-xl text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary-hex)] shadow-2xs"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text)] w-5 h-5 flex items-center justify-center cursor-pointer"
              >
                <X size={11} />
              </button>
            )}
          </div>

          {/* Advisory Dock Toggle (Desktop) */}
          <button
            type="button"
            onClick={() => setShowAdvisoryPanel(!showAdvisoryPanel)}
            className={clsx(
              "hidden lg:flex h-9 px-2.5 rounded-xl border text-xs font-semibold items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-2xs active:scale-95",
              showAdvisoryPanel 
                ? "bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)] border-[var(--color-primary-hex)]/30"
                : "bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-divider)] hover:text-[var(--color-text)]"
            )}
            title="Toggle Allocation Advisory Dock"
          >
            <Cpu size={13} />
            <span>Advisory</span>
            {conflicts.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
            )}
          </button>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* 3. FULL-HEIGHT WORKSPACE CONTAINER (Zero Page Vertical Scrolling)       */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden flex flex-col lg:flex-row px-3 sm:px-6 pb-4 gap-3 sm:gap-4">
        
        {/* Main Workstation (Expands to 100% when advisory panel is closed) */}
        <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-y-auto lg:overflow-hidden">
          
          {/* VIEW MODE 1: DAILY SCHEDULER */}
          {viewMode === 'schedule' ? (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 flex-1 min-h-0 overflow-y-auto custom-scroll pr-1">
              
              {/* Daily Allocation Table (8 Cols) */}
              <div className="xl:col-span-8 bg-[var(--color-surface)] border border-[var(--color-divider)] rounded-2xl shadow-xs flex flex-col overflow-hidden">
                <div className="p-3 sm:px-4 border-b border-[var(--color-divider)] flex justify-between items-center bg-[var(--color-surface-2)]">
                  <div className="flex items-center gap-2">
                    <Users size={15} className="text-[var(--color-primary-hex)]" />
                    <h2 className="font-bold text-xs sm:text-sm text-[var(--color-text)]">Team Daily Allocation Grid</h2>
                    <SectionHelpButton view="capacity" section="Interactive Date Shifting" label="Daily Allocation Grid guide" size={13} />
                  </div>
                  <span className="text-[11px] text-[var(--color-text-muted)] font-mono">1.0 = 100% capacity (8h/day)</span>
                </div>

                <div className="divide-y divide-[var(--color-divider)] overflow-y-auto custom-scroll flex-1">
                  {activeMembers.map(m => (
                    <div key={m.id} className="p-3 sm:px-4 flex flex-col sm:flex-row gap-3 sm:items-center hover:bg-[var(--color-surface-2)]/40 transition-colors">
                      <div 
                        onClick={() => setPeekMemberName(m.name)}
                        className="w-36 shrink-0 cursor-pointer group/sched"
                      >
                        <div className="font-bold text-xs text-[var(--color-text)] truncate group-hover/sched:text-[var(--color-primary-hex)] transition-colors flex items-center justify-between">
                          <span>{m.name}</span>
                          <ExternalLink size={11} className="opacity-0 group-hover/sched:opacity-100 transition-opacity text-cyan-400" />
                        </div>
                        <div className="text-[11px] text-[var(--color-primary-hex)] mt-0.5 truncate">{m.role}</div>
                      </div>

                      <div className="flex-1 grid grid-cols-5 gap-2">
                        {scheduleWeekDays.map(day => {
                          const dStr = day.toISOString().split('T')[0];
                          const sched = dailySchedule[m.name]?.[dStr] || { effort: 0, tasks: [] };
                          const effortPct = Math.min(Math.round(sched.effort * 100), 100);
                          const isConflict = sched.effort > 1.0;

                          return (
                            <div 
                              key={dStr} 
                              className={clsx(
                                "p-2 rounded-xl border text-center transition-colors group relative min-h-[58px] flex flex-col justify-between select-none",
                                isConflict 
                                  ? "bg-rose-500/10 border-rose-500/30 text-rose-500" 
                                  : sched.effort > 0.01 
                                    ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-500" 
                                    : "bg-[var(--color-surface-2)] border-[var(--color-divider)] text-[var(--color-text-faint)]"
                              )}
                            >
                              <div>
                                <div className="text-[10px] font-semibold">
                                  {day.toLocaleDateString('en-US', { weekday: 'short' })}
                                </div>
                                <div className="font-mono text-xs font-bold">
                                  {sched.effort > 0 ? `${sched.effort.toFixed(1)}d` : '-'}
                                </div>
                              </div>

                              {sched.effort > 0 && (
                                <div className="w-full bg-[var(--color-surface-offset)] h-1 rounded-full overflow-hidden mt-1">
                                  <div 
                                    className={clsx("h-full rounded-full transition-transform duration-300", isConflict ? "bg-rose-500" : "bg-emerald-500")}
                                    style={{ width: `${effortPct}%` }}
                                  />
                                </div>
                              )}

                              {/* Tooltip on Hover showing tasks details */}
                              {sched.tasks.length > 0 && (
                                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-52 bg-zinc-950 text-zinc-100 text-xs p-2.5 rounded-xl shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-20 space-y-1 border border-zinc-800">
                                  <div className="font-bold border-b border-zinc-800 pb-1 mb-1 text-zinc-400">Assigned tasks:</div>
                                  {sched.tasks.map(t => (
                                    <div key={t.id} className="truncate text-[11px] text-zinc-200">• {t.id}: {t.name} ({t.estDays}d)</div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Diagnostics & Leveling Side Deck (4 Cols) */}
              <div className="xl:col-span-4 space-y-4">
                <div className="p-4 bg-[var(--color-surface)] border border-[var(--color-divider)] rounded-2xl shadow-xs space-y-3">
                  <h2 className="font-bold text-xs sm:text-sm flex items-center gap-2 text-[var(--color-text)]">
                    <AlertTriangle className={clsx(conflicts.length > 0 ? "text-amber-500" : "text-emerald-500")} size={15} />
                    Conflict Diagnostic Sweep
                  </h2>

                  {conflicts.length > 0 ? (
                    <div className="space-y-2.5">
                      <div className="p-2.5 bg-rose-500/10 border border-rose-500/25 rounded-xl text-xs text-rose-500 font-semibold flex items-center gap-2">
                        <AlertCircle size={14} className="shrink-0" />
                        <span>{conflicts.length} workload conflicts identified this week.</span>
                      </div>
                      <div className="space-y-2 max-h-[220px] overflow-y-auto custom-scroll pr-1">
                        {conflicts.map((c, i) => (
                          <div key={i} className="p-2.5 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-xs space-y-1">
                            <div className="font-bold text-[var(--color-text)]">{c.member}</div>
                            <div className="text-[11px] text-[var(--color-text-muted)]">Overloaded on {c.date} (Allocation: {c.effort}d)</div>
                            <div className="pt-1.5 border-t border-[var(--color-divider)] mt-1.5 space-y-1">
                              {c.tasks.map(t => (
                                <div key={t.id} className="text-[11px] text-[var(--color-text)] flex items-center justify-between font-medium">
                                  <span className="truncate max-w-[150px]">{t.id}: {t.name}</span>
                                  <span className="font-mono text-[var(--color-primary-hex)] shrink-0">{t.estDays}d</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-center space-y-1.5">
                      <div className="w-8 h-8 bg-emerald-500/10 rounded-xl flex items-center justify-center text-emerald-500 mx-auto">
                        <CheckCircle2 size={18} />
                      </div>
                      <h3 className="font-bold text-xs text-[var(--color-text)]">Timeline Balanced</h3>
                      <p className="text-[11px] text-[var(--color-text-muted)] leading-relaxed">
                        No day-level conflicts detected for this period.
                      </p>
                    </div>
                  )}
                </div>

                <div className="p-4 bg-[var(--color-surface)] border border-[var(--color-divider)] rounded-2xl shadow-xs space-y-3">
                  <h2 className="font-bold text-xs sm:text-sm flex items-center gap-2 text-[var(--color-text)]">
                    <Cpu className="text-[var(--color-primary-hex)]" size={15} />
                    Leveling Heuristics
                  </h2>
                  <div className="space-y-2">
                    {recommendations.map((rec, i) => (
                      <div key={i} className="flex gap-2 items-start p-2.5 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-xs text-[var(--color-text)] leading-relaxed">
                        <ArrowRight size={13} className="text-[var(--color-primary-hex)] shrink-0 mt-0.5" />
                        <span>{rec}</span>
                      </div>
                    ))}
                  </div>
                  <button 
                    onClick={handleAutoBalance}
                    className="w-full h-9 px-3.5 bg-[var(--color-primary-hex)] hover:opacity-95 text-[var(--color-primary-text)] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-opacity shadow-sm cursor-pointer active:scale-95"
                  >
                    <Cpu size={14} /> Balance Workload
                  </button>
                </div>
              </div>
            </div>
          ) : viewMode === 'cards' ? (
            /* VIEW MODE 2: RESPONSIVE BENTO GRID (Cuts vertical scrolling by 66%) */
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 flex-1 min-h-0 overflow-y-auto custom-scroll pr-1">
              {memberLoad.length > 0 ? (
                memberLoad.map((member, mIdx) => {
                  const peakIdx = getPeakWeekIndex(member);
                  const peakEffort = member.weeklyEffort[peakIdx];
                  const isOverloaded = member.utilization > 100;

                  return (
                    <div 
                      key={mIdx} 
                      className="p-4 bg-[var(--color-surface)] border border-[var(--color-divider)] rounded-2xl shadow-xs space-y-3 hover:border-[var(--color-border)] transition-colors flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        {/* Header: Avatar, Name, Role, Badge */}
                        <div className="flex items-start justify-between gap-2">
                          <div 
                            onClick={() => setPeekMemberName(member.name)}
                            className="flex items-center gap-2.5 min-w-0 cursor-pointer group/card flex-1"
                          >
                            <div className="w-9 h-9 rounded-xl bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)] border border-[var(--color-primary-hex)]/20 flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs group-hover/card:scale-105 transition-transform">
                              {member.name.charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <h4 className="font-bold text-xs text-[var(--color-text)] truncate group-hover/card:text-[var(--color-primary-hex)] transition-colors">{member.name}</h4>
                              <p className="text-[11px] text-[var(--color-text-muted)] truncate">{member.role || 'Member'}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {isOverloaded ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                <AlertTriangle size={11} /> {member.utilization}% Overload
                              </span>
                            ) : member.utilization > 80 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                                {member.utilization}% Near Cap
                              </span>
                            ) : member.utilization >= 20 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                <CheckCircle2 size={11} /> {member.utilization}% Healthy
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                                {member.utilization}% Idle
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPeekMemberName(member.name);
                              }}
                              title="Quick Peek Resource Dossier"
                              className="p-1 rounded-lg text-[var(--color-text-muted)] hover:text-cyan-400 touch-hit-expand cursor-pointer transition-colors"
                            >
                              <ExternalLink size={13} />
                            </button>
                          </div>
                        </div>

                        {/* Overall Workload Bar */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
                            <span>Weekly: <strong className="font-mono text-[var(--color-text)]">{member.avgLoad}d</strong></span>
                            <span>Total: <strong className="font-mono text-[var(--color-text)]">{member.totalLoad.toFixed(1)}d</strong></span>
                          </div>
                          <AnimatedProgressBar 
                            progress={member.utilization} 
                            height={6} 
                            barClassName={isOverloaded ? "bg-rose-500" : "bg-[var(--color-primary-hex)]"} 
                          />
                        </div>

                        {/* 8-Week Touch Strip */}
                        <div className="space-y-1">
                          <div className="grid grid-cols-4 sm:grid-cols-8 gap-1">
                            {member.weeklyEffort.map((effort, wIdx) => {
                              const days = effort.days;
                              const util = effort.utilization;
                              const isSelected = selectedCoords?.memberName === member.name && selectedCoords?.weekIdx === wIdx;
                              const isSpotlighted = enableSpotlight && util >= spotlightThreshold;

                              return (
                                <button
                                  key={wIdx}
                                  type="button"
                                  onClick={() => {
                                    setSelectedCoords({ memberName: member.name, weekIdx: wIdx });
                                    setShowAdvisoryPanel(true);
                                  }}
                                  className={clsx(
                                    "p-1 rounded-lg border flex flex-col items-center justify-center transition-all cursor-pointer min-h-[46px] select-none active:scale-95",
                                    getCellColor(days, 'heatmap'),
                                    isSelected 
                                      ? "ring-2 ring-[var(--color-primary-hex)] ring-offset-1 z-10" 
                                      : "border-[var(--color-divider)]",
                                    isSpotlighted && !isSelected && "ring-2 ring-rose-400 ring-offset-1"
                                  )}
                                  aria-label={`${member.name} Week ${wIdx + 1}: ${days} days, ${util}% utilization, ${effort.tasks.length} tasks`}
                                >
                                  <span className="text-[9px] font-semibold opacity-80 leading-none">W{wIdx + 1}</span>
                                  <span className="text-[11px] font-bold font-mono mt-0.5 leading-none">{days}d</span>
                                  <span className="text-[8px] opacity-75 font-mono leading-none mt-0.5">{util}%</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Card Footer: Peak alert & Dossier Inspect */}
                      <div className="pt-2 flex items-center justify-between border-t border-[var(--color-divider)] text-xs">
                        {isOverloaded ? (
                          <span className="text-rose-600 dark:text-rose-400 text-[10px] font-medium flex items-center gap-1 truncate">
                            <AlertTriangle size={11} className="shrink-0" />
                            Peak: Wk {peakIdx + 1} ({peakEffort.days}d)
                          </span>
                        ) : (
                          <span className="text-[10px] text-[var(--color-text-muted)] truncate">
                            {tasks.filter(t => t.assignee === member.name && t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED).length} tasks active
                          </span>
                        )}

                        <div className="flex items-center gap-1 shrink-0">
                          {isOverloaded && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCoords({ memberName: member.name, weekIdx: peakIdx });
                                setShowAdvisoryPanel(true);
                              }}
                              className="px-2 py-0.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 rounded-md text-[10px] font-bold transition-colors cursor-pointer flex items-center gap-0.5"
                            >
                              Inspect Peak
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPeekMemberName(member.name)}
                            className="px-2 py-0.5 bg-[var(--color-surface-2)] hover:bg-[var(--color-surface-offset)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] rounded-md text-[10px] font-semibold transition-colors cursor-pointer flex items-center gap-1"
                          >
                            <span>Dossier</span>
                            <ExternalLink size={10} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="col-span-full p-12 text-center text-[var(--color-text-muted)] bg-[var(--color-surface)] rounded-2xl border border-[var(--color-divider)]">
                  <Users size={32} className="mx-auto text-[var(--color-text-faint)] mb-2" />
                  <p className="font-bold text-sm text-[var(--color-text)]">No resources found</p>
                  <p className="text-xs text-[var(--color-text-muted)] mt-1">Try adjusting your search query or role filter.</p>
                  <button 
                    onClick={() => { setRoleFilter('all'); setSearchQuery(''); }}
                    className="mt-3 text-xs text-[var(--color-primary-hex)] font-semibold underline whitespace-nowrap cursor-pointer"
                  >
                    Reset Filters &amp; Search
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* VIEW MODE 3 & 4: HEATMAP GRID & CLASSIC TABLE (Full-Height Responsive Table Card) */
            <div className="flex-1 min-h-[380px] lg:min-h-0 bg-[var(--color-surface)] rounded-2xl border border-[var(--color-divider)] shadow-xs flex flex-col overflow-hidden">
              <div className="flex-1 overflow-auto custom-scroll relative min-h-[260px]">
                <table className="w-full text-left border-collapse">
                  <thead className="lg:sticky lg:top-0 bg-[var(--color-surface-2)] z-20 border-b border-[var(--color-divider)] shadow-2xs">
                    <tr>
                      <th className="p-3 font-bold text-xs text-[var(--color-text-muted)] sticky left-0 bg-[var(--color-surface-2)] z-30 min-w-[170px] sm:w-60 border-r border-[var(--color-divider)]">
                        Team Member
                      </th>
                      {weeks.map((week, idx) => (
                        <th key={idx} className="p-2.5 font-bold text-xs text-[var(--color-text-muted)] min-w-[85px] border-r border-[var(--color-divider)] text-center">
                          <div className="flex flex-col items-center">
                            <span className="text-[var(--color-text)]">Week {idx + 1}</span>
                            <span className="text-[10px] text-[var(--color-text-faint)] font-mono">
                              {week.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                            </span>
                          </div>
                        </th>
                      ))}
                      <th className="p-3 font-bold text-xs text-[var(--color-text-muted)] min-w-[110px] w-36 text-center">
                        Average Load
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-divider)]">
                    {memberLoad.length > 0 ? (
                      memberLoad.map((member, mIdx) => (
                        <tr key={mIdx} className="hover:bg-[var(--color-surface-2)]/60 transition-colors group">
                          {/* Member Avatar / Meta details */}
                          <td className="p-2.5 sm:px-3.5 sticky left-0 bg-[var(--color-surface)] group-hover:bg-[var(--color-surface-2)] z-10 border-r border-[var(--color-divider)] transition-colors">
                            <div className="flex items-center justify-between gap-2">
                              <div 
                                onClick={() => setPeekMemberName(member.name)}
                                className="flex items-center gap-2.5 min-w-0 cursor-pointer group/member flex-1"
                              >
                                <div className="w-7 h-7 rounded-lg bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)] border border-[var(--color-primary-hex)]/20 flex items-center justify-center font-bold text-xs shrink-0 group-hover/member:scale-105 transition-transform shadow-2xs">
                                  {member.name.charAt(0)}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-bold text-[var(--color-text)] truncate group-hover/member:text-[var(--color-primary-hex)] transition-colors">{member.name}</p>
                                  <p className="text-[10px] text-[var(--color-text-muted)] truncate">{member.role || 'Member'}</p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setPeekMemberName(member.name)}
                                title="Quick Peek Resource Dossier"
                                className="p-1 rounded-md text-[var(--color-text-muted)] hover:text-cyan-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shrink-0"
                              >
                                <ExternalLink size={13} />
                              </button>
                            </div>
                          </td>

                          {/* Interactive Weekly Blocks */}
                          {member.weeklyEffort.map((effort, wIdx) => {
                            const days = effort.days;
                            const util = effort.utilization;
                            const isSpotlighted = enableSpotlight && util >= spotlightThreshold;
                            const isSelected = selectedCoords?.memberName === member.name && selectedCoords?.weekIdx === wIdx;

                            return (
                              <td 
                                key={wIdx} 
                                onClick={() => {
                                  setSelectedCoords({ memberName: member.name, weekIdx: wIdx });
                                  setShowAdvisoryPanel(true);
                                }}
                                className="p-1 border-r border-[var(--color-divider)] cursor-pointer select-none scroll-mt-14"
                              >
                                <div className={clsx(
                                  "h-10 w-full rounded-lg border flex flex-col items-center justify-center transition-all relative overflow-hidden active:scale-95",
                                  getCellColor(days, viewMode),
                                  isSelected ? "ring-2 ring-[var(--color-primary-hex)] ring-offset-1 z-10" : "border-[var(--color-divider)]",
                                  isSpotlighted && !isSelected && "ring-2 ring-rose-400 ring-offset-1"
                                )}>
                                  {viewMode === 'classic' ? (
                                    <>
                                      <span className="text-[11px] font-semibold font-mono">{days}d</span>
                                      <div className="w-7 h-1 bg-current opacity-25 rounded-full mt-0.5 overflow-hidden">
                                        <div 
                                          className="h-full bg-current opacity-100" 
                                          style={{ width: `${Math.min(util, 100)}%` }} 
                                        />
                                      </div>
                                    </>
                                  ) : (
                                    <>
                                      {heatmapMetric === 'days' && (
                                        <span className="text-[11px] font-bold font-mono">{days}d</span>
                                      )}
                                      {heatmapMetric === 'percent' && (
                                        <span className="text-[11px] font-bold font-mono">{util}%</span>
                                      )}
                                      {effort.tasks.length > 0 && (
                                        <div className="absolute bottom-0.5 right-1 text-[8px] opacity-70 font-mono">
                                          {effort.tasks.length}t
                                        </div>
                                      )}
                                    </>
                                  )}
                                </div>
                              </td>
                            );
                          })}

                          {/* Average load score */}
                          <td className="p-2 sm:px-3 text-center">
                            <div className="flex flex-col items-center">
                              <div className="flex items-center justify-between w-full mb-1 text-xs">
                                <span className="font-bold font-mono text-[var(--color-text)]">{member.utilization}%</span>
                                {member.utilization > 100 ? (
                                  <span className="text-[10px] font-bold text-rose-500 flex items-center gap-0.5">
                                    <AlertTriangle size={10} /> Over
                                  </span>
                                ) : member.utilization > 0 ? (
                                  <span className="text-[10px] font-bold text-emerald-500 flex items-center gap-0.5">
                                    <CheckCircle2 size={10} /> Ok
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-[var(--color-text-faint)]">Idle</span>
                                )}
                              </div>
                              <AnimatedProgressBar 
                                progress={member.utilization} 
                                height={6} 
                                barClassName={member.utilization > 100 ? "bg-rose-500" : "bg-[var(--color-primary-hex)]"} 
                              />
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={10} className="p-12 text-center text-[var(--color-text-muted)]">
                          <Users size={28} className="mx-auto text-[var(--color-text-faint)] mb-2" />
                          <p className="font-bold text-xs">No resources found matching active filter scope</p>
                          <button 
                            onClick={() => { setRoleFilter('all'); setSearchQuery(''); }}
                            className="mt-2 text-xs text-[var(--color-primary-hex)] font-semibold underline whitespace-nowrap cursor-pointer"
                          >
                            Reset Filters &amp; Search
                          </button>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Integrated Compact Table Footer Legend (Saves 70px) */}
              <div className="p-2 px-4 bg-[var(--color-surface-2)] border-t border-[var(--color-divider)] flex flex-wrap items-center justify-between text-xs text-[var(--color-text-muted)] shrink-0 gap-2">
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="font-bold text-[var(--color-text)]">Workload Key:</span>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded bg-rose-600" />
                    <span>&gt;100%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded bg-amber-500" />
                    <span>80–100%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded bg-emerald-500" />
                    <span>20–80%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded bg-sky-500/40" />
                    <span>&lt;20%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded bg-[var(--color-surface)] border border-[var(--color-divider)]" />
                    <span>0%</span>
                  </div>
                </div>
                <div className="text-[10px] text-[var(--color-text-faint)] hidden sm:block">
                  Effort distributes linearly across working days • Click cell to inspect
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Desktop Side Inspector Drawer / Advisory Dock */}
        {showAdvisoryPanel && (
          <div className="hidden lg:flex w-96 xl:w-[400px] border border-[var(--color-divider)] bg-[var(--color-surface)] rounded-2xl shadow-lg shrink-0 overflow-y-auto custom-scroll p-4 sm:p-5 flex-col justify-between animate-in fade-in slide-in-from-right-4 duration-200">
            {selectedActiveCell ? (
              renderAllocationDetailsContent(handleCloseAdvisory, false)
            ) : (
              renderGeneralAdvisoryPanel()
            )}
          </div>
        )}
      </div>

      {/* MOBILE ALLOCATION DETAILS BOTTOM SHEET DRAWER */}
      <AnimatePresence>
        {selectedActiveCell && (
          <div className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
              onClick={handleCloseAdvisory}
            />

            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className="relative w-full max-h-[85vh] bg-[var(--color-surface)] border-t border-[var(--color-divider)] rounded-t-3xl shadow-2xl flex flex-col z-10 overflow-hidden"
            >
              <div className="pt-3 pb-1 shrink-0 flex justify-center">
                <div className="w-12 h-1.5 bg-[var(--color-divider)] rounded-full" />
              </div>

              <div className="flex-1 overflow-y-auto custom-scroll p-4 sm:p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
                {renderAllocationDetailsContent(handleCloseAdvisory, true)}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── RESOURCE CAPACITY DOSSIER MASTER-DETAIL PEEK SIDE DRAWER ── */}
      <SlideOverDrawer
        isOpen={Boolean(peekMember)}
        onClose={() => setPeekMemberName(null)}
        widthClass="w-full sm:w-[540px] lg:w-[620px]"
        onPrevious={handlePrevMember}
        onNext={handleNextMember}
        hasPrevious={peekMemberIndex > 0}
        hasNext={peekMemberIndex >= 0 && peekMemberIndex < memberLoad.length - 1}
        title={
          peekMember ? (
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)] border border-[var(--color-primary-hex)]/20 flex items-center justify-center font-mono font-bold text-sm shrink-0 shadow-xs">
                {peekMember.name.charAt(0)}
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-[var(--color-text)] truncate">{peekMember.name}</h3>
                <p className="text-xs text-[var(--color-text-muted)] truncate">{peekMember.role || 'Team Member'}</p>
              </div>
            </div>
          ) : undefined
        }
        footer={
          peekMember && (
            <div className="flex items-center justify-between w-full gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setPeekMemberName(null);
                  setView('team');
                }}
                className="text-xs font-semibold flex items-center gap-1.5"
              >
                <Users size={13} /> View in Team Directory
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setPeekMemberName(null);
                  setView('tasks');
                }}
                className="text-xs font-bold flex items-center gap-1.5"
              >
                <ArrowRight size={13} /> Open Assigned Tasks
              </Button>
            </div>
          )
        }
      >
        {peekMember && (() => {
          const assignedTasks = tasks.filter(t => t.assignee === peekMember.name && t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED);
          const isOver = peekMember.utilization > 100 || peekMember.weeklyEffort.some(w => w.utilization > 100);
          const peakIdx = getPeakWeekIndex(peekMember);
          const peakEffort = peekMember.weeklyEffort[peakIdx];

          return (
            <div className="space-y-6">
              {/* 4-Stat Metric Bento Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-[var(--color-surface-2)] border border-[var(--color-divider)]">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Avg Load</div>
                  <div className="text-xl font-bold font-mono text-[var(--color-text)] mt-1">{peekMember.avgLoad}d</div>
                  <div className="text-[10px] text-[var(--color-text-faint)] mt-0.5">Per week avg</div>
                </div>

                <div className="p-3 rounded-xl bg-[var(--color-surface-2)] border border-[var(--color-divider)]">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Total Load</div>
                  <div className="text-xl font-bold font-mono text-cyan-600 dark:text-cyan-400 mt-1">{peekMember.totalLoad.toFixed(1)}d</div>
                  <div className="text-[10px] text-[var(--color-text-faint)] mt-0.5">Across 8 weeks</div>
                </div>

                <div className="p-3 rounded-xl bg-[var(--color-surface-2)] border border-[var(--color-divider)]">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Utilization</div>
                  <div className={clsx("text-xl font-bold font-mono mt-1", isOver ? "text-rose-500" : "text-emerald-500")}>
                    {peekMember.utilization}%
                  </div>
                  <div className="text-[10px] text-[var(--color-text-faint)] mt-0.5">
                    {isOver ? "Overloaded" : peekMember.utilization >= 50 ? "Optimal" : peekMember.utilization > 0 ? "Under capacity" : "Idle"}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[var(--color-surface-2)] border border-[var(--color-divider)]">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Active Tasks</div>
                  <div className="text-xl font-bold font-mono text-indigo-600 dark:text-indigo-400 mt-1">{assignedTasks.length}</div>
                  <div className="text-[10px] text-[var(--color-text-faint)] mt-0.5">In flight</div>
                </div>
              </div>

              {/* Peak Week Warning if Overloaded */}
              {isOver && (
                <div className="p-3.5 bg-rose-500/10 border border-rose-500/25 rounded-2xl flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <AlertTriangle size={16} className="text-rose-500 shrink-0" />
                    <div>
                      <div className="font-bold text-rose-600 dark:text-rose-400">Peak Overload Detected</div>
                      <div className="text-[11px] text-[var(--color-text-muted)]">
                        Week {peakIdx + 1} reaches {peakEffort.days}d ({peakEffort.utilization}% capacity).
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCoords({ memberName: peekMember.name, weekIdx: peakIdx });
                      setShowAdvisoryPanel(true);
                    }}
                    className="px-3 py-1 bg-rose-500/20 hover:bg-rose-500/30 text-rose-600 dark:text-rose-400 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0"
                  >
                    Inspect Peak Week
                  </button>
                </div>
              )}

              {/* 8-Week Workload Timeline Grid */}
              <div>
                <div className="flex items-center justify-between text-xs mb-2.5">
                  <span className="font-bold text-[var(--color-text)] flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                    <Layers size={13} className="text-[var(--color-primary-hex)]" />
                    8-Week Effort Horizon
                  </span>
                  <span className="text-[10px] text-[var(--color-text-muted)]">Click week to inspect daily tasks</span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                  {peekMember.weeklyEffort.map((effort, wIdx) => {
                    const days = effort.days;
                    const util = effort.utilization;
                    const isSelected = selectedCoords?.memberName === peekMember.name && selectedCoords?.weekIdx === wIdx;

                    return (
                      <button
                        key={wIdx}
                        type="button"
                        onClick={() => {
                          setSelectedCoords({ memberName: peekMember.name, weekIdx: wIdx });
                          setShowAdvisoryPanel(true);
                        }}
                        className={clsx(
                          "p-2 rounded-xl border flex flex-col items-center justify-center transition-all cursor-pointer min-h-[58px] select-none hover:scale-[1.02] active:scale-95",
                          getCellColor(days, 'heatmap'),
                          isSelected ? "ring-2 ring-[var(--color-primary-hex)] ring-offset-1 z-10" : "border-[var(--color-divider)]"
                        )}
                      >
                        <span className="text-[9px] font-semibold opacity-80 leading-none">W{wIdx + 1}</span>
                        <span className="text-xs font-bold font-mono mt-1 leading-none">{days}d</span>
                        <span className="text-[9px] opacity-80 font-mono leading-none mt-1">{util}%</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Assigned Active Tasks */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <h4 className="font-bold text-xs text-[var(--color-text)] uppercase tracking-wider flex items-center gap-1.5">
                    <ListChecks size={13} className="text-cyan-500" />
                    Assigned Active Tasks ({assignedTasks.length})
                  </h4>
                  {assignedTasks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPeekMemberName(null);
                        setView('tasks');
                      }}
                      className="text-[11px] text-[var(--color-primary-hex)] hover:underline flex items-center gap-1 font-semibold cursor-pointer"
                    >
                      Open Tasks <ArrowRight size={11} />
                    </button>
                  )}
                </div>

                {assignedTasks.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[var(--color-surface-2)] border border-[var(--color-divider)] text-center text-xs text-[var(--color-text-muted)]">
                    No active tasks currently assigned to this resource.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1 custom-scroll">
                    {assignedTasks.map(t => (
                      <div
                        key={t.id}
                        onClick={() => {
                          setPeekMemberName(null);
                          setView('tasks');
                        }}
                        className="p-3 rounded-xl bg-[var(--color-surface-2)] border border-[var(--color-divider)] flex items-center justify-between gap-3 hover:border-[var(--color-primary-hex)]/40 transition-colors cursor-pointer group"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] font-bold text-[var(--color-primary-hex)]">{t.id}</span>
                            <span className="font-bold text-xs text-[var(--color-text)] truncate group-hover:text-[var(--color-primary-hex)] transition-colors">
                              {t.name}
                            </span>
                          </div>
                          <div className="text-[10px] text-[var(--color-text-muted)] mt-1 flex items-center gap-2 truncate">
                            <span>{t.startDate || 'No start'} – {t.dueDate || 'No due'}</span>
                            <span>•</span>
                            <span className="font-mono">{t.estDays || 1}d est</span>
                            <span>•</span>
                            <span className={clsx(
                              "font-semibold",
                              t.priority === 'Critical' ? "text-rose-500" :
                              t.priority === 'High' ? "text-amber-500" :
                              "text-slate-400"
                            )}>
                              {t.priority || 'Medium'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className={clsx(
                            "px-1.5 py-0.5 rounded text-[10px] font-semibold",
                            t.status === TaskStatus.COMPLETED ? "bg-emerald-500/10 text-emerald-500" :
                            t.status === TaskStatus.IN_PROGRESS ? "bg-amber-500/10 text-amber-500" :
                            "bg-slate-500/10 text-slate-400"
                          )}>
                            {t.status}
                          </span>
                          <span className="font-mono font-bold text-xs text-[var(--color-text)]">{t.progress || 0}%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </SlideOverDrawer>
    </MotionPage>
  );
};

export default CapacityView;
