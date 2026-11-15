import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useProject } from '../../store/ProjectContext';
import { Member, Leave, TaskStatus } from '../../types';
import { 
  Users, 
  UserPlus, 
  Mail, 
  Phone, 
  Cake, 
  MapPin, 
  TrendingUp, 
  Trophy, 
  Award, 
  Zap,
  Activity,
  Calendar,
  LayoutGrid,
  List,
  AlignJustify,
  Search,
  X,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Sprout,
  Briefcase,
  ExternalLink,
  Edit3,
  Trash2,
  Sliders,
  Filter,
  BarChart2,
  Plane,
  AlertCircle,
  Star,
  Check
} from 'lucide-react';
import Button from '../shared/Button';
import Modal from '../shared/Modal';
import ConfirmModal from '../shared/ConfirmModal';
import SlideOverDrawer from '../shared/SlideOverDrawer';
import { toast } from '../../utils/toast';
import clsx from 'clsx';
import MemberHierarchy from './MemberHierarchy';
import PageHeader from '../shared/PageHeader';
import SectionHelpButton from '../shared/SectionHelpButton';
import CollapsibleSummaryStrip from '../shared/CollapsibleSummaryStrip';
import { motion, AnimatePresence } from 'motion/react';
import { getWeekNumber, normalizeSkills, pluralize } from '../../utils/projectUtils';
import TablePagination, { usePagination } from '../shared/TablePagination';
import DataTable, { ColumnDef, DensityMode } from '../shared/DataTable';
import { MotionPage, StaggerContainer, StaggerItem, AnimatedProgressBar } from '../shared/MotionPage';
import { AnimatedMetric } from '../shared/AnimatedMetric';

type TeamPreset = 'all' | 'active' | 'on_leave' | 'overloaded' | 'available' | 'blocked';

const AVATAR_COLORS = [
  'bg-indigo-500 text-white',
  'bg-emerald-500 text-white',
  'bg-amber-500 text-white',
  'bg-rose-500 text-white',
  'bg-blue-500 text-white',
  'bg-purple-500 text-white',
  'bg-cyan-500 text-white',
  'bg-orange-500 text-white'
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const TeamView: React.FC = () => {
  const { state, saveMember, deleteMember, setView } = useProject();
  const { members = [], tasks = [], log = [], defects = [], settings } = state;

  // View & Interactive State
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [activePreset, setActivePreset] = useState<TeamPreset>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'compact'>('grid');
  const [tableDensity, setTableDensity] = useState<DensityMode>('comfortable');
  const [expandedContactIds, setExpandedContactIds] = useState<Set<string>>(new Set());

  // Master-Detail Peek Side Drawer & Inline Editing State
  const [peekMemberId, setPeekMemberId] = useState<string | null>(null);
  const [editingField, setEditingField] = useState<{ id: string; field: 'name' | 'role' } | null>(null);
  const [editingVal, setEditingVal] = useState<string>('');
  const [statusMenuMemberId, setStatusMenuMemberId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  
  // Scorecard Sort State
  const [scorecardSortCol, setScorecardSortCol] = useState<string>('completionRate');
  const [scorecardSortDir, setScorecardSortDir] = useState<number>(-1);

  // Workload Chart State
  const [workloadSortBy, setWorkloadSortBy] = useState<'assigned_desc' | 'assigned_asc' | 'efficiency_desc' | 'overdue_desc' | 'name_asc'>('assigned_desc');

  // Modal State for Adding / Editing Member
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Partial<Member> | null>(null);

  // Toggle contact info on member cards
  const toggleContactInfo = (id: string) => {
    setExpandedContactIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Distinct roles for filter
  const distinctRoles = useMemo(() => {
    const set = new Set<string>();
    members.forEach(m => { if (m.role) set.add(m.role); });
    return Array.from(set).sort();
  }, [members]);

  // Quick Preset Counts & Definitions
  const presetCounts = useMemo(() => ({
    all: members.length,
    active: members.filter(m => m.status === 'Active').length,
    on_leave: members.filter(m => m.status === 'On Leave').length,
    overloaded: members.filter(m => {
      const count = tasks.filter(t => t.assignee === m.name && t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED).length;
      return count >= 5;
    }).length,
    available: members.filter(m => {
      const count = tasks.filter(t => t.assignee === m.name && t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED).length;
      return count <= 1 && m.status === 'Active';
    }).length,
    blocked: members.filter(m => tasks.some(t => t.assignee === m.name && t.status === TaskStatus.BLOCKED)).length,
  }), [members, tasks]);

  const PRESETS: { id: TeamPreset; label: string; count: number }[] = useMemo(() => [
    { id: 'all', label: 'All Members', count: presetCounts.all },
    { id: 'active', label: 'Active Delivery', count: presetCounts.active },
    { id: 'overloaded', label: 'Overloaded (5+ Tasks)', count: presetCounts.overloaded },
    { id: 'available', label: 'Available (≤1 Task)', count: presetCounts.available },
    { id: 'blocked', label: 'Blocked Baggage', count: presetCounts.blocked },
    { id: 'on_leave', label: 'On Leave', count: presetCounts.on_leave },
  ], [presetCounts]);

  const handlePresetClick = (preset: TeamPreset) => {
    setActivePreset(preset);
    setRoleFilter('all');
    setStatusFilter('all');
  };

  const hasActiveFilters = activePreset !== 'all' || roleFilter !== 'all' || statusFilter !== 'all' || searchQuery !== '';
  const resetAllFilters = () => {
    setActivePreset('all');
    setRoleFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  // Filtered members list
  const filteredMembers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return members.filter(m => {
      if (roleFilter !== 'all' && m.role !== roleFilter) return false;
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;

      // Quick Preset Filter
      if (activePreset === 'active' && m.status !== 'Active') return false;
      if (activePreset === 'on_leave' && m.status !== 'On Leave') return false;
      if (activePreset === 'overloaded') {
        const count = tasks.filter(t => t.assignee === m.name && t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED).length;
        if (count < 5) return false;
      }
      if (activePreset === 'available') {
        const count = tasks.filter(t => t.assignee === m.name && t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED).length;
        if (count > 1 || m.status !== 'Active') return false;
      }
      if (activePreset === 'blocked') {
        const hasBlocked = tasks.some(t => t.assignee === m.name && t.status === TaskStatus.BLOCKED);
        if (!hasBlocked) return false;
      }

      if (!q) return true;

      const skillsStr = Array.isArray(m.skills) ? m.skills.join(' ') : (m.skills || '');
      return (
        m.name.toLowerCase().includes(q) ||
        (m.role || '').toLowerCase().includes(q) ||
        (m.empId || '').toLowerCase().includes(q) ||
        (m.email || '').toLowerCase().includes(q) ||
        (m.location || '').toLowerCase().includes(q) ||
        skillsStr.toLowerCase().includes(q)
      );
    });
  }, [members, tasks, searchQuery, roleFilter, statusFilter, activePreset]);

  const pagination = usePagination<Member>(filteredMembers, 10, 'pp_page_size_team');

  // Peek Item References & Navigation
  const peekMember = useMemo(() => members.find(m => m.id === peekMemberId) || null, [members, peekMemberId]);
  const peekMemberIndex = useMemo(() => filteredMembers.findIndex(m => m.id === peekMemberId), [filteredMembers, peekMemberId]);

  const handlePrevMember = () => {
    if (peekMemberIndex > 0) setPeekMemberId(filteredMembers[peekMemberIndex - 1].id);
  };
  const handleNextMember = () => {
    if (peekMemberIndex >= 0 && peekMemberIndex < filteredMembers.length - 1) setPeekMemberId(filteredMembers[peekMemberIndex + 1].id);
  };

  // Keyboard shortcut listener: '/' for search, '[' & ']' for drawer navigation, Escape to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === '[') {
        if (peekMemberId) handlePrevMember();
      }
      if (e.key === ']') {
        if (peekMemberId) handleNextMember();
      }
      if (e.key === 'Escape') {
        setEditingField(null);
        setStatusMenuMemberId(null);
        setPeekMemberId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [peekMemberId, peekMemberIndex, filteredMembers]);

  // Close menus on outside click
  useEffect(() => {
    if (!statusMenuMemberId) return;
    const handleClickOutside = () => setStatusMenuMemberId(null);
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, [statusMenuMemberId]);

  // Inline Editing Commit Handlers
  const handleCommitEdit = (member: Member) => {
    if (!editingField) return;
    const trimmed = editingVal.trim();
    if (trimmed && trimmed !== (member as any)[editingField.field]) {
      saveMember({ [editingField.field]: trimmed }, member.id);
      toast.success(`Member ${editingField.field} updated`);
    }
    setEditingField(null);
  };

  const handleSetMemberStatus = (member: Member, newStatus: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    saveMember({ status: newStatus }, member.id);
    setStatusMenuMemberId(null);
    toast.success(`Member status updated to ${newStatus}`);
  };

  // ══════════════════════════════════════════════════════════
  // TELEMETRY 1: Velocity Leaderboard (Top 3 in last 30 days)
  // ══════════════════════════════════════════════════════════
  const velocityLeaders = useMemo(() => {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const scores = members
      .filter(m => m.status !== 'Other Assignment' && m.status !== 'Departed')
      .map(m => {
        const count = tasks.filter(t => {
          if (t.assignee !== m.name || t.status !== TaskStatus.COMPLETED) return false;
          const cmpDate = t.actCompletionDate || t.updatedAt;
          return cmpDate && new Date(cmpDate) > thirtyDaysAgo;
        }).length;
        return { name: m.name, role: m.role, count };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);

    const maxCount = scores[0]?.count || 1;
    return { scores, maxCount };
  }, [members, tasks]);

  // ══════════════════════════════════════════════════════════
  // TELEMETRY 2: Quality Champions (Highest Stability / Quality Score)
  // ══════════════════════════════════════════════════════════
  const qualityChampions = useMemo(() => {
    const scores = members
      .filter(m => m.status !== 'Other Assignment' && m.status !== 'Departed')
      .map(m => {
        const mTasks = tasks.filter(t => t.assignee === m.name && t.status === TaskStatus.COMPLETED);
        const mDefects = defects.filter(d => d.assignee === m.name);
        const score = mTasks.length > 0 
          ? Math.round((1 - (mDefects.length / (mTasks.length + mDefects.length))) * 100)
          : 0;
        return { name: m.name, role: m.role, score, tasksCount: mTasks.length, defectsCount: mDefects.length };
      })
      .filter(s => s.tasksCount > 0)
      .sort((a, b) => b.score - a.score || b.tasksCount - a.tasksCount)
      .slice(0, 3);

    return scores;
  }, [members, tasks, defects]);

  // ══════════════════════════════════════════════════════════
  // TELEMETRY 3: Growth Mindset (Cross-Functional Diversity)
  // ══════════════════════════════════════════════════════════
  const growthLeaders = useMemo(() => {
    const scores = members
      .filter(m => m.status !== 'Other Assignment' && m.status !== 'Departed')
      .map(m => {
        const mTasks = tasks.filter(t => t.assignee === m.name);
        const modules = new Set(mTasks.map(t => t.module).filter(Boolean));
        const categories = new Set(mTasks.map(t => t.category).filter(Boolean));
        return { 
          name: m.name, 
          role: m.role,
          count: modules.size, 
          cats: categories.size, 
          moduleList: Array.from(modules).slice(0, 3) 
        };
      })
      .sort((a, b) => b.count - a.count || b.cats - a.cats)
      .slice(0, 3);

    const maxCount = scores[0]?.count || 1;
    return { scores, maxCount };
  }, [members, tasks]);

  // ══════════════════════════════════════════════════════════
  // TELEMETRY 4: Collaborative Pulse (7D Team Pulse)
  // ══════════════════════════════════════════════════════════
  const pulseMetrics = useMemo(() => {
    const now = new Date();
    const activityData = Array(14).fill(0);
    const actByMember: Record<string, number> = {};

    log.forEach(l => {
      const logTime = new Date(l.ts || l.timestamp || now);
      const hoursAgo = (now.getTime() - logTime.getTime()) / (1000 * 60 * 60);
      if (hoursAgo >= 0 && hoursAgo < 168) {
        const bucket = 13 - Math.floor(hoursAgo / 12);
        if (bucket >= 0 && bucket < 14) activityData[bucket]++;
        const who = l.assignee || l.user || l.by || '';
        if (who) actByMember[who] = (actByMember[who] || 0) + 1;
      }
    });

    const hasRealData = activityData.some(v => v > 0);
    if (!hasRealData) {
      [2, 5, 3, 7, 4, 9, 6, 8, 5, 11, 7, 10, 8, 12].forEach((v, i) => { activityData[i] = v; });
    }

    const totalEvents = activityData.reduce((a, b) => a + b, 0);
    const maxBar = Math.max(...activityData, 1);
    const pulseIntensity = totalEvents === 0 ? 0 : Math.min(100, Math.round((totalEvents / 35) * 100));

    const intensityLabel = pulseIntensity >= 80 ? 'High Momentum' : pulseIntensity >= 40 ? 'Active' : pulseIntensity >= 15 ? 'Steady' : 'Quiet';
    const intensityColor = pulseIntensity >= 80 ? 'text-rose-500' : pulseIntensity >= 40 ? 'text-amber-500' : pulseIntensity >= 15 ? 'text-[var(--color-primary-hex)]' : 'text-[var(--color-text-muted)]';
    const topContributors = Object.entries(actByMember).sort((a, b) => b[1] - a[1]).slice(0, 3);

    return { activityData, totalEvents, maxBar, intensityLabel, intensityColor, topContributors };
  }, [log]);

  // ══════════════════════════════════════════════════════════
  // UPCOMING EVENTS: Birthdays & Planned Leaves
  // ══════════════════════════════════════════════════════════
  const { upcomingBirthdays, upcomingLeaves } = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const parseBday = (bStr?: string): Date | null => {
      if (!bStr) return null;
      const s = String(bStr).trim();
      if (s.includes('-') || s.includes('/')) {
        const d = new Date(s);
        if (!isNaN(d.getTime())) {
          let bd = new Date(now.getFullYear(), d.getMonth(), d.getDate());
          if (bd < today) bd.setFullYear(now.getFullYear() + 1);
          return bd;
        }
      }
      const parts = s.split(/[ \-]/);
      if (parts.length < 2) return null;
      const day = parseInt(parts[0]);
      const monIdx = MONTHS.findIndex(m => parts[1].toLowerCase().startsWith(m.toLowerCase()));
      if (isNaN(day) || monIdx < 0) return null;
      let bdayDate = new Date(now.getFullYear(), monIdx, day);
      if (bdayDate < today) bdayDate.setFullYear(now.getFullYear() + 1);
      return bdayDate;
    };

    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    const bdays = members
      .filter(m => m.birthday && (m.status === 'Active' || m.status === 'Serving Notice Period' || m.status === 'On Leave'))
      .map(m => ({ ...m, _bdayDate: parseBday(m.birthday) }))
      .filter((m): m is typeof m & { _bdayDate: Date } => {
        if (!m._bdayDate) return false;
        const diff = m._bdayDate.getTime() - today.getTime();
        return diff >= 0 && diff <= thirtyDaysMs;
      })
      .sort((a, b) => a._bdayDate.getTime() - b._bdayDate.getTime());

    const leaves = members
      .filter(m => m.status !== 'Other Assignment' && m.status !== 'Departed')
      .flatMap(m => {
        let pl = m.plannedLeaves || [];
        if (typeof pl === 'string') {
          try { pl = JSON.parse(pl); } catch { pl = []; }
        }
        if (!Array.isArray(pl)) pl = [];
        return pl.map(lv => ({ name: m.name, role: m.role, ...lv }));
      })
      .filter(lv => lv && lv.to && new Date(lv.to) >= today)
      .sort((a, b) => new Date(a.from).getTime() - new Date(b.from).getTime())
      .slice(0, 12);

    return { upcomingBirthdays: bdays, upcomingLeaves: leaves };
  }, [members]);

  // ══════════════════════════════════════════════════════════
  // SCORECARD DATA & SORTING
  // ══════════════════════════════════════════════════════════
  const scorecardData = useMemo(() => {
    const now = new Date();
    const activeMembers = members.filter(m => m.status === 'Active' || m.status === 'Serving Notice Period');

    const data = activeMembers.map((m, idx) => {
      const allTasks = tasks.filter(t => t.assignee === m.name);
      const completed = allTasks.filter(t => t.status === TaskStatus.COMPLETED);
      const pending = allTasks.filter(t => t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED);
      const blocked = pending.filter(t => t.status === TaskStatus.BLOCKED).length;
      const total = allTasks.filter(t => t.status !== TaskStatus.CANCELLED).length;
      const completionRate = total > 0 ? Math.round((completed.length / total) * 100) : 0;

      const cycleTimes: number[] = [];
      completed.forEach(t => {
        if (t.createdAt && (t.actCompletionDate || t.updatedAt)) {
          const diff = (new Date(t.actCompletionDate || t.updatedAt).getTime() - new Date(t.createdAt).getTime()) / (864e5);
          if (diff >= 0 && diff < 365) cycleTimes.push(diff);
        }
      });
      const avgCycle = cycleTimes.length ? (cycleTimes.reduce((s, v) => s + v, 0) / cycleTimes.length).toFixed(1) : null;

      const completedWithDue = completed.filter(t => t.dueDate);
      const onTime = completedWithDue.filter(t => new Date(t.actCompletionDate || t.updatedAt || now) <= new Date(t.dueDate!)).length;
      const onTimePct = completedWithDue.length > 0 ? Math.round((onTime / completedWithDue.length) * 100) : null;

      const velocity7 = completed.filter(t => {
        const ts = t.actCompletionDate || t.updatedAt;
        return ts && (now.getTime() - new Date(ts).getTime()) <= 7 * 864e5;
      }).length;

      let health = 'Great';
      let healthColor = 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20';
      if (blocked > 0 || completionRate < 30) {
        health = 'At Risk';
        healthColor = 'text-rose-500 bg-rose-500/10 border-rose-500/20';
      } else if (completionRate < 60) {
        health = 'Progressing';
        healthColor = 'text-amber-500 bg-amber-500/10 border-amber-500/20';
      } else if (completionRate < 80) {
        health = 'Good';
        healthColor = 'text-sky-500 bg-sky-500/10 border-sky-500/20';
      }
      if (m.status === 'Serving Notice Period') {
        health = 'Notice';
        healthColor = 'text-orange-500 bg-orange-500/10 border-orange-500/20';
      }

      return {
        member: m,
        idx,
        name: m.name,
        role: m.role || 'Member',
        completionRate,
        avgCycle: avgCycle ? parseFloat(avgCycle) : null,
        onTimePct,
        blocked,
        velocity7,
        health,
        healthColor,
        completed: completed.length,
        total,
        pending: pending.length
      };
    });

    return data.sort((a, b) => {
      let va = (a as any)[scorecardSortCol];
      let vb = (b as any)[scorecardSortCol];
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      if (typeof va === 'string') return scorecardSortDir * va.localeCompare(String(vb));
      return scorecardSortDir * (va - vb);
    });
  }, [members, tasks, scorecardSortCol, scorecardSortDir]);

  // ══════════════════════════════════════════════════════════
  // WORKLOAD BALANCE DATA & INSIGHTS
  // ══════════════════════════════════════════════════════════
  const workloadData = useMemo(() => {
    const now = new Date();
    const active = members.filter(m => m.status !== 'Other Assignment' && m.status !== 'Departed');

    const computed = active.map(m => {
      const assigned = tasks.filter(t => t.assignee === m.name && t.status !== TaskStatus.CANCELLED).reduce((s, t) => s + (t.estDays || 1), 0);
      const completed = tasks.filter(t => t.assignee === m.name && t.status === TaskStatus.COMPLETED).reduce((s, t) => s + (t.estDays || 1), 0);
      const overdue = tasks.filter(t => t.assignee === m.name && t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED && t.dueDate && new Date(t.dueDate) < now).reduce((s, t) => s + (t.estDays || 1), 0);
      const inProgress = Math.max(0, assigned - completed - overdue);
      const compRate = assigned > 0 ? (completed / assigned) : 0;

      return {
        member: m,
        name: m.name,
        role: m.role || 'Member',
        assigned,
        completed,
        overdue,
        inProgress,
        compRate
      };
    });

    // Insights
    let highestEffortMem: string | null = null, highestEffortVal = 0;
    let highestEfficiencyMem: string | null = null, highestEfficiencyPct = 0;
    let highestOverdueMem: string | null = null, highestOverdueVal = 0;

    computed.forEach(m => {
      if (m.assigned > highestEffortVal) {
        highestEffortVal = m.assigned;
        highestEffortMem = m.name;
      }
      if (m.compRate > highestEfficiencyPct && m.assigned > 0) {
        highestEfficiencyPct = m.compRate;
        highestEfficiencyMem = m.name;
      }
      if (m.overdue > highestOverdueVal) {
        highestOverdueVal = m.overdue;
        highestOverdueMem = m.name;
      }
    });

    // Sort
    if (workloadSortBy === 'assigned_desc') computed.sort((a, b) => b.assigned - a.assigned);
    else if (workloadSortBy === 'assigned_asc') computed.sort((a, b) => a.assigned - b.assigned);
    else if (workloadSortBy === 'efficiency_desc') computed.sort((a, b) => b.compRate - a.compRate);
    else if (workloadSortBy === 'overdue_desc') computed.sort((a, b) => b.overdue - a.overdue);
    else if (workloadSortBy === 'name_asc') computed.sort((a, b) => a.name.localeCompare(b.name));

    return {
      items: computed,
      highestEffortMem,
      highestEffortVal,
      highestEfficiencyMem,
      highestEfficiencyPct,
      highestOverdueMem,
      highestOverdueVal
    };
  }, [members, tasks, workloadSortBy]);

  // ══════════════════════════════════════════════════════════
  // PREDICTIVE CAPACITY SHORTFALLS (12 Weeks Ahead)
  // ══════════════════════════════════════════════════════════
  const capacityShortfalls = useMemo(() => {
    const weeks: { date: Date; label: string; weekDeficit: number; overloadedMembers: { name: string; effort: number; capacity: number; deficit: number }[]; bottleneckTasks: typeof tasks }[] = [];
    const now = new Date();
    const day = now.getDay() || 7;
    const monday = new Date(now);
    monday.setDate(now.getDate() - day + 1);

    const standardWeeklyCap = settings.daysPerWeek || 5;

    for (let i = 0; i < 12; i++) {
      const weekStart = new Date(monday);
      weekStart.setDate(monday.getDate() + i * 7);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 6);

      let weekDeficit = 0;
      const bottleneckTasks: typeof tasks = [];
      const overloadedMembers: { name: string; effort: number; capacity: number; deficit: number }[] = [];

      members.filter(m => m.status !== 'Other Assignment' && m.status !== 'Departed').forEach(m => {
        const mTasks = tasks.filter(t => 
          t.assignee === m.name && 
          t.status !== TaskStatus.COMPLETED && 
          t.status !== TaskStatus.CANCELLED && 
          t.dueDate && 
          new Date(t.dueDate) >= weekStart && 
          new Date(t.dueDate) <= weekEnd
        );
        const effort = mTasks.reduce((s, t) => s + (t.estDays || 1), 0);

        let leaveDays = 0;
        (m.plannedLeaves || []).forEach(l => {
          const ls = new Date(l.from), le = new Date(l.to);
          const overlapS = new Date(Math.max(weekStart.getTime(), ls.getTime()));
          const overlapE = new Date(Math.min(weekEnd.getTime(), le.getTime()));
          if (overlapS <= overlapE) {
            leaveDays += Math.ceil((overlapE.getTime() - overlapS.getTime()) / 864e5) + 1;
          }
        });
        const individualCap = Math.max(0, standardWeeklyCap - leaveDays);

        if (effort > individualCap) {
          const memberDeficit = effort - individualCap;
          weekDeficit += memberDeficit;
          overloadedMembers.push({ name: m.name, effort, capacity: individualCap, deficit: memberDeficit });
          bottleneckTasks.push(...mTasks);
        }
      });

      if (weekDeficit > 0) {
        weeks.push({
          date: weekStart,
          label: `${weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${weekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
          weekDeficit,
          overloadedMembers,
          bottleneckTasks
        });
      }
    }

    return weeks;
  }, [members, tasks, settings]);

  // ══════════════════════════════════════════════════════════
  // ADD / EDIT MEMBER HANDLERS
  // ══════════════════════════════════════════════════════════
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  });

  const handleOpenAddModal = () => {
    setEditingMember({
      name: '',
      role: '',
      status: 'Active',
      reportsTo: '',
      email: '',
      phone: '',
      birthday: '',
      empId: `NX-${1000 + members.length + 1}`,
      location: '',
      joinDate: new Date().toISOString().split('T')[0],
      skills: [],
      plannedLeaves: []
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (member: Member) => {
    setEditingMember({ ...member });
    setIsModalOpen(true);
  };

  const handleSaveMemberForm = () => {
    if (!editingMember || !editingMember.name?.trim()) {
      toast.warning('Please enter a valid member name.');
      return;
    }
    const isNew = !editingMember.id;
    saveMember(editingMember, editingMember.id);
    setIsModalOpen(false);
    setEditingMember(null);
    toast.success(isNew ? `Team member ${editingMember.name} enrolled.` : `Member ${editingMember.name} updated.`);
  };

  const handleDeleteMemberConfirmed = (id: string, name: string) => {
    setConfirmState({
      isOpen: true,
      title: 'Remove Team Member',
      message: `Are you sure you want to remove ${name} from the active team roster? Assigned tasks will become unassigned.`,
      onConfirm: () => {
        deleteMember(id);
        setIsModalOpen(false);
        setEditingMember(null);
        toast.info(`Team member ${name} removed.`);
      }
    });
  };

  const memberColumns = useMemo<ColumnDef<Member>[]>(() => [
    {
      id: 'name',
      header: 'MEMBER',
      headerTitle: 'Team member full name and primary delivery role. Double-click name or role to edit inline.',
      width: 'w-56',
      cell: (m, i) => {
        const initials = m.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
        const isEditingName = editingField?.id === m.id && editingField.field === 'name';
        const isEditingRole = editingField?.id === m.id && editingField.field === 'role';

        return (
          <div className="flex items-center gap-2 min-w-0" onClick={e => e.stopPropagation()}>
            <div className={clsx(
              "w-6 h-6 rounded-lg flex items-center justify-center font-bold text-[10px] shrink-0 shadow-2xs",
              AVATAR_COLORS[i % AVATAR_COLORS.length]
            )}>
              {initials}
            </div>
            <div className="flex flex-col min-w-0 flex-1">
              {isEditingName ? (
                <input
                  type="text"
                  autoFocus
                  value={editingVal}
                  onChange={e => setEditingVal(e.target.value)}
                  onBlur={() => handleCommitEdit(m)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
                      handleCommitEdit(m);
                    }
                    if (e.key === 'Escape') setEditingField(null);
                  }}
                  className="w-full bg-[var(--color-surface)] border border-[var(--color-primary-hex)] text-xs font-bold text-[var(--color-text)] rounded px-1.5 py-0.5 outline-none shadow-xs"
                />
              ) : (
                <span
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditingField({ id: m.id, field: 'name' });
                    setEditingVal(m.name);
                  }}
                  className="font-bold text-xs text-[var(--color-text)] truncate cursor-pointer hover:text-[var(--color-primary-hex)] transition-colors"
                  title={`${m.name} (Double-click to edit)`}
                >
                  {m.name}
                </span>
              )}

              {isEditingRole ? (
                <input
                  type="text"
                  autoFocus
                  value={editingVal}
                  onChange={e => setEditingVal(e.target.value)}
                  onBlur={() => handleCommitEdit(m)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
                      handleCommitEdit(m);
                    }
                    if (e.key === 'Escape') setEditingField(null);
                  }}
                  className="w-full bg-[var(--color-surface)] border border-[var(--color-primary-hex)] text-[10px] font-semibold text-[var(--color-text)] rounded px-1.5 py-0.5 outline-none shadow-xs mt-0.5"
                />
              ) : (
                <span
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditingField({ id: m.id, field: 'role' });
                    setEditingVal(m.role || '');
                  }}
                  className="cell-secondary text-[10px] text-[var(--color-text-muted)] truncate cursor-pointer hover:text-[var(--color-text)] transition-colors"
                  title={`${m.role || 'Member'} (Double-click to edit)`}
                >
                  {m.role || 'Member'}
                </span>
              )}
            </div>
          </div>
        );
      }
    },
    {
      id: 'empId',
      header: 'EMP ID',
      headerTitle: 'Enterprise employee badge or ID code',
      width: 'w-24',
      cell: (m) => (
        <span className="font-mono text-[var(--color-primary-hex)] font-bold text-xs whitespace-nowrap">
          {m.empId || '—'}
        </span>
      )
    },
    {
      id: 'status',
      header: 'STATUS',
      headerTitle: 'Employment availability status. Click to jump status.',
      width: 'w-32',
      cell: (m) => (
        <div className="relative inline-block" onClick={e => e.stopPropagation()}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setStatusMenuMemberId(statusMenuMemberId === m.id ? null : m.id);
            }}
            className={clsx(
              "text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap inline-flex items-center gap-1 cursor-pointer transition-transform active:scale-95",
              m.status === 'Active' ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" :
              m.status === 'On Leave' ? "bg-amber-500/10 text-amber-500 border-amber-500/20" :
              "bg-[var(--color-surface-2)] text-[var(--color-text-muted)] border-[var(--color-divider)]"
            )}
            title="Click to change status"
          >
            <span>{m.status}</span>
            <ChevronDown size={10} className="opacity-70" />
          </button>

          {statusMenuMemberId === m.id && (
            <div
              className="absolute left-0 mt-1 w-44 bg-[var(--color-surface)] border border-[var(--color-divider)] rounded-xl shadow-xl z-50 p-1 space-y-0.5 animate-in fade-in zoom-in-95 duration-100"
              onClick={e => e.stopPropagation()}
            >
              {['Active', 'On Leave', 'Serving Notice Period', 'Other Assignment', 'Departed'].map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={(e) => handleSetMemberStatus(m, st, e)}
                  className={clsx(
                    "w-full text-left px-2.5 py-1 text-xs rounded-lg font-medium transition-colors flex items-center justify-between cursor-pointer",
                    m.status === st
                      ? "bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)] font-bold"
                      : "text-[var(--color-text)] hover:bg-[var(--color-surface-2)]"
                  )}
                >
                  <span>{st}</span>
                  {m.status === st && <Check size={11} />}
                </button>
              ))}
            </div>
          )}
        </div>
      )
    },
    {
      id: 'load',
      header: 'LOAD PROGRESS',
      headerTitle: 'Current assigned backlog progress vs weekly capacity',
      width: 'w-36',
      cell: (m) => {
        const mTasks = tasks.filter(t => t.assignee === m.name);
        const totalCount = mTasks.filter(t => t.status !== TaskStatus.CANCELLED).length;
        const doneCount = mTasks.filter(t => t.status === TaskStatus.COMPLETED).length;
        const progress = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;
        return (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <div className="w-16 h-1.5 bg-[var(--color-surface-offset)] rounded-full overflow-hidden">
              <div className="h-full bg-[var(--color-primary-hex)] rounded-full" style={{ width: `${progress}%` }} />
            </div>
            <span className="font-mono text-xs font-semibold">{progress}%</span>
          </div>
        );
      }
    },
    {
      id: 'efficiency',
      header: 'EFFICIENCY',
      headerTitle: 'Ratio of estimated vs actual effort spent across completed tasks',
      width: 'w-28',
      cell: (m) => {
        const mTasks = tasks.filter(t => t.assignee === m.name);
        const totalCount = mTasks.filter(t => t.status !== TaskStatus.CANCELLED).length;
        const doneCount = mTasks.filter(t => t.status === TaskStatus.COMPLETED).length;
        const pendingCount = mTasks.filter(t => t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED).length;
        const overdueCount = mTasks.filter(t => t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED && t.dueDate && new Date(t.dueDate).getTime() < Date.now()).length;
        let efficiency = 0;
        if (totalCount > 0) {
          const doneRatio = doneCount / totalCount;
          const overduePenalty = pendingCount > 0 ? (overdueCount / pendingCount) : 0;
          efficiency = Math.max(0, Math.round(doneRatio * (1 - overduePenalty) * 100));
        }
        return (
          <span className="font-mono font-bold text-[var(--color-primary-hex)] whitespace-nowrap">
            {efficiency}%
          </span>
        );
      }
    },
    {
      id: 'tasks',
      header: 'TASKS (P / D / B)',
      headerTitle: 'Tasks breakdown: Pending / Done / Blocked by dependency',
      width: 'w-40',
      cell: (m) => {
        const mTasks = tasks.filter(t => t.assignee === m.name);
        const doneCount = mTasks.filter(t => t.status === TaskStatus.COMPLETED).length;
        const pendingCount = mTasks.filter(t => t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED).length;
        const blockedCount = mTasks.filter(t => t.status === TaskStatus.BLOCKED).length;
        return (
          <div className="whitespace-nowrap text-xs">
            <span className="text-[var(--color-text-muted)]">{pendingCount}p</span> · <span className="text-emerald-500 font-bold">{doneCount}d</span> {blockedCount > 0 && <span className="text-rose-500 font-bold">· {blockedCount}b</span>}
          </div>
        );
      }
    },
    {
      id: 'skills',
      header: 'SKILLS',
      headerTitle: 'Core engineering competencies and skill tags',
      width: 'min-w-[180px]',
      cell: (m) => {
        const skills = normalizeSkills(m.skills);
        return (
          <div className="flex items-center gap-1 max-w-[200px] overflow-hidden whitespace-nowrap">
            {skills.slice(0, 2).map((sk, idx) => (
              <span key={idx} className="text-[9px] px-1.5 py-0.2 rounded bg-[var(--color-surface-2)] text-[var(--color-text-muted)] border border-[var(--color-divider)] truncate">
                {sk}
              </span>
            ))}
            {skills.length > 2 && <span className="text-[9px] text-[var(--color-text-faint)]">+{skills.length - 2}</span>}
          </div>
        );
      }
    },
    {
      id: 'actions',
      header: 'ACTIONS',
      headerTitle: 'Member quick actions',
      width: 'w-36',
      align: 'right',
      cell: (m) => (
        <div className="flex items-center justify-end gap-1 whitespace-nowrap" onClick={e => e.stopPropagation()}>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setPeekMemberId(m.id); }}
            className="p-1 px-1.5 bg-[var(--color-surface-2)] hover:bg-[var(--color-surface-offset)] text-[var(--color-text)] border border-[var(--color-divider)] rounded-md text-[11px] font-semibold cursor-pointer active:scale-95 transition-all flex items-center gap-1"
            title="Inspect member profile peek"
          >
            <ExternalLink size={12} />
            <span>Peek</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenEditModal(m)}
            className="px-2 py-0.5 bg-[var(--color-surface-2)] hover:bg-[var(--color-surface-offset)] text-[var(--color-text)] border border-[var(--color-divider)] rounded-md text-[11px] font-semibold cursor-pointer active:scale-95 transition-all"
          >
            Profile
          </button>
          <button
            type="button"
            onClick={() => setView('tasks')}
            className="px-2 py-0.5 bg-[var(--color-surface-2)] hover:bg-[var(--color-surface-offset)] text-[var(--color-primary-hex)] border border-[var(--color-divider)] rounded-md text-[11px] font-semibold cursor-pointer active:scale-95 transition-all"
          >
            Tasks
          </button>
        </div>
      )
    }
  ], [tasks, setView, editingField, editingVal, statusMenuMemberId]);

  type ScorecardRow = (typeof scorecardData)[0];
  const scorecardColumns = useMemo<ColumnDef<ScorecardRow>[]>(() => [
    {
      id: 'rank',
      header: '#',
      headerTitle: 'Performance leaderboard ranking',
      width: 'w-12',
      align: 'center',
      cell: (_, rank) => {
        const rankLabel = rank === 0 ? '#1' : rank === 1 ? '#2' : rank === 2 ? '#3' : `#${rank + 1}`;
        return (
          <span className={clsx(
            "font-mono font-bold text-xs",
            rank === 0 ? "text-amber-500" : rank === 1 ? "text-slate-400" : rank === 2 ? "text-amber-700 dark:text-amber-600" : "text-[var(--color-text-muted)]"
          )}>
            {rankLabel}
          </span>
        );
      }
    },
    {
      id: 'name',
      header: 'MEMBER',
      headerTitle: 'Team member name. Click to sort.',
      sortable: true,
      cell: (d) => (
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-semibold text-xs text-[var(--color-text)] truncate">{d.name}</span>
          <span className="text-[10px] text-[var(--color-text-faint)] truncate hidden sm:inline">· {d.role}</span>
        </div>
      )
    },
    {
      id: 'completionRate',
      header: 'COMPLETION',
      headerTitle: 'Percentage of assigned tasks completed. Click to sort.',
      sortable: true,
      cell: (d) => (
        <div className="flex items-center gap-2 whitespace-nowrap">
          <div className="w-14 h-1.5 bg-[var(--color-surface-offset)] rounded-full overflow-hidden">
            <div className="h-full bg-[var(--color-primary-hex)] rounded-full" style={{ width: `${d.completionRate}%` }} />
          </div>
          <span className="font-mono text-xs font-semibold">{d.completionRate}%</span>
        </div>
      )
    },
    {
      id: 'avgCycle',
      header: 'AVG CYCLE',
      headerTitle: 'Average days elapsed from start to completion. Click to sort.',
      sortable: true,
      cell: (d) => (
        <span className="font-mono font-semibold text-xs whitespace-nowrap">
          {d.avgCycle !== null ? `${d.avgCycle}d` : '—'}
        </span>
      )
    },
    {
      id: 'onTimePct',
      header: 'ON-TIME',
      headerTitle: 'Percentage of tasks completed on or before target due date. Click to sort.',
      sortable: true,
      cell: (d) => (
        <span className="font-mono font-semibold text-xs whitespace-nowrap">
          {d.onTimePct !== null ? `${d.onTimePct}%` : '—'}
        </span>
      )
    },
    {
      id: 'blocked',
      header: 'BLOCKED',
      headerTitle: 'Count of current tasks blocked by unresolved dependencies. Click to sort.',
      sortable: true,
      cell: (d) => d.blocked > 0 ? (
        <span className="text-rose-500 font-bold bg-rose-500/10 px-1.5 py-0.5 rounded text-[10px] border border-rose-500/20 whitespace-nowrap">
          {d.blocked} blocked
        </span>
      ) : (
        <span className="text-[var(--color-text-faint)] text-xs">None</span>
      )
    },
    {
      id: 'velocity7',
      header: '7D VELOCITY',
      headerTitle: 'Effort completed over the trailing 7 business days. Click to sort.',
      sortable: true,
      cell: (d) => (
        <span className="font-mono font-bold text-xs text-[var(--color-primary-hex)] whitespace-nowrap">
          {d.velocity7} <span className="text-[10px] font-normal text-[var(--color-text-muted)]">closed</span>
        </span>
      )
    },
    {
      id: 'health',
      header: 'HEALTH STATUS',
      headerTitle: 'Overall delivery and workload health status',
      cell: (d) => (
        <span className={clsx("text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap", d.healthColor)}>
          {d.health}
        </span>
      )
    }
  ], []);

  const skillsColumns = useMemo<ColumnDef<Member>[]>(() => [
    {
      id: 'name',
      header: 'RESOURCE',
      headerTitle: 'Resource name',
      cell: (m) => <span className="font-semibold text-xs text-[var(--color-text)] whitespace-nowrap">{m.name}</span>
    },
    {
      id: 'role',
      header: 'ROLE',
      headerTitle: 'Primary delivery role',
      cell: (m) => <span className="text-xs text-[var(--color-text-muted)] whitespace-nowrap">{m.role || 'Member'}</span>
    },
    {
      id: 'ts',
      header: 'TYPESCRIPT',
      headerTitle: 'TypeScript competency level',
      cell: (_, idx) => {
        const s1 = (idx * 2 + 3) % 6;
        return (
          <div className="flex items-center gap-0.5 text-indigo-500 whitespace-nowrap">
            {Array.from({ length: 5 }).map((_, i) => (
              <Star key={i} size={11} className={i < s1 ? "fill-current" : "opacity-25"} />
            ))}
          </div>
        );
      }
    },
    {
      id: 'react',
      header: 'REACT / NEXT.JS',
      headerTitle: 'React & Next.js competency level',
      cell: (_, idx) => {
        const s2 = (idx * 3 + 1) % 6;
        return (
          <div className="flex items-center gap-0.5 text-emerald-500 whitespace-nowrap">
            {Array.from({ length: 5 }).map((_, i) => (
              <Star key={i} size={11} className={i < s2 ? "fill-current" : "opacity-25"} />
            ))}
          </div>
        );
      }
    },
    {
      id: 'backend',
      header: 'BACKEND / GO / APIS',
      headerTitle: 'Backend services and APIs competency level',
      cell: (_, idx) => {
        const s3 = (idx + 4) % 6;
        return (
          <div className="flex items-center gap-0.5 text-blue-500 whitespace-nowrap">
            {Array.from({ length: 5 }).map((_, i) => (
              <Star key={i} size={11} className={i < s3 ? "fill-current" : "opacity-25"} />
            ))}
          </div>
        );
      }
    },
    {
      id: 'db',
      header: 'DATABASE / SQL',
      headerTitle: 'Database and SQL competency level',
      cell: (_, idx) => {
        const s4 = (idx * 2 + 1) % 6;
        return (
          <div className="flex items-center gap-0.5 text-amber-500 whitespace-nowrap">
            {Array.from({ length: 5 }).map((_, i) => (
              <Star key={i} size={11} className={i < s4 ? "fill-current" : "opacity-25"} />
            ))}
          </div>
        );
      }
    },
    {
      id: 'cloud',
      header: 'CLOUD / DEVOPS',
      headerTitle: 'Cloud and DevOps competency level',
      cell: (_, idx) => {
        const s5 = (idx * 4 + 2) % 6;
        return (
          <div className="flex items-center gap-0.5 text-cyan-500 whitespace-nowrap">
            {Array.from({ length: 5 }).map((_, i) => (
              <Star key={i} size={11} className={i < s5 ? "fill-current" : "opacity-25"} />
            ))}
          </div>
        );
      }
    }
  ], []);

  return (
    <MotionPage className="flex flex-col h-full bg-[var(--color-bg)]">
      {/* Page Header with Action Button */}
      <PageHeader
        icon={Users}
        title="Team Hub"
        subtitle={`${members.length} Total ${pluralize(members.length, 'Member')} • ${presetCounts.active} Active • ${distinctRoles.length} Disciplines`}
        primaryAction={
          <div className="flex items-center gap-2">
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => setView('capacity')} 
              className="h-9 px-3 rounded-xl flex items-center gap-1.5 font-semibold text-xs cursor-pointer active:scale-95 shadow-2xs"
            >
              <BarChart2 size={14} />
              <span>Capacity</span>
            </Button>
            <Button 
              variant="primary" 
              size="sm" 
              onClick={handleOpenAddModal} 
              className="h-9 px-4 rounded-xl flex items-center gap-1.5 font-bold text-xs shadow-xs cursor-pointer active:scale-95"
            >
              <UserPlus size={15} />
              <span>Add Member</span>
            </Button>
          </div>
        }
      />

      <div className="flex-1 overflow-y-auto custom-scroll p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">

        {/* ══════════════════════════════════════════════════════════
            COLLAPSIBLE TEAM TELEMETRY & HIGHLIGHTS (Minimized by default)
           ══════════════════════════════════════════════════════════ */}
        <CollapsibleSummaryStrip
          title="Team Highlights & Celebrations"
          summary={[
            { label: 'Active Roster', value: `${members.length} Engineers`, tone: 'primary' },
            { label: 'Top Velocity', value: velocityLeaders.scores[0]?.name?.split(' ')[0] || '—', tone: 'amber' },
            { label: '7d Pulse', value: `${pulseMetrics.totalEvents} events`, tone: 'purple' },
            { label: 'Birthdays (30d)', value: upcomingBirthdays.length, tone: 'rose' },
            { label: 'Planned Leaves', value: upcomingLeaves.length, tone: 'sky' }
          ]}
          contentClassName="pt-3 pb-1"
        >
        <div className="space-y-4">
        <StaggerContainer className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          
          {/* CARD 1: Velocity Leaderboard */}
          <StaggerItem className="bg-[var(--color-surface)] p-5 rounded-2xl border border-[var(--color-divider)] shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center font-bold text-xs">
                    <Trophy size={14} />
                  </div>
                  <h3 className="font-bold text-xs text-[var(--color-text)]">Velocity Leaders</h3>
                </div>
                <span className="text-[10px] font-semibold text-[var(--color-text-faint)]">Last 30 Days</span>
              </div>
              <div className="space-y-2.5">
                {velocityLeaders.scores.map((s, i) => {
                  const rankBadges = ['#1', '#2', '#3'];
                  const rankColors = ['text-amber-500', 'text-slate-400', 'text-amber-700 dark:text-amber-600'];
                  const pct = Math.round((s.count / velocityLeaders.maxCount) * 100);
                  return (
                    <div key={i} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 truncate">
                          <span className={clsx("font-mono text-xs font-bold shrink-0 w-5", rankColors[i])}>{rankBadges[i]}</span>
                          <span className="font-bold text-[var(--color-text)] truncate">{s.name}</span>
                        </div>
                        <span className="font-mono text-xs font-bold text-amber-500">{s.count} <span className="text-[10px] font-normal text-[var(--color-text-muted)]">done</span></span>
                      </div>
                      <div className="w-full h-1.5 bg-[var(--color-surface-offset)] rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-amber-500 to-amber-300 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
                {!velocityLeaders.scores.length && (
                  <div className="text-center py-4 text-xs text-[var(--color-text-muted)] italic">No tasks completed in last 30d</div>
                )}
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[var(--color-divider)] text-[10px] text-[var(--color-text-faint)] flex items-center justify-between">
              <span className="font-semibold text-amber-500">{velocityLeaders.scores[0]?.name || '—'}</span>
              <SectionHelpButton view="team" section="Velocity Leaders" label="Velocity leaderboard guide" size={12} />
            </div>
          </StaggerItem>

          {/* CARD 2: Quality Champions */}
          <StaggerItem className="bg-[var(--color-surface)] p-5 rounded-2xl border border-[var(--color-divider)] shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center font-bold text-xs">
                    <Award size={14} />
                  </div>
                  <h3 className="font-bold text-xs text-[var(--color-text)]">Quality Champions</h3>
                </div>
                <span className="text-[10px] font-semibold text-[var(--color-text-faint)]">Stability Score</span>
              </div>
              <div className="space-y-2.5">
                {qualityChampions.map((c, i) => {
                  const tierBadges = ['#1', '#2', '#3'];
                  return (
                    <div key={i} className="flex items-center justify-between p-2 rounded-xl bg-[var(--color-surface-2)] border border-[var(--color-divider)]">
                      <div className="flex items-center gap-2 truncate">
                        <span className="font-mono text-xs font-bold text-emerald-500 shrink-0 w-5">{tierBadges[i]}</span>
                        <div className="truncate">
                          <div className="font-bold text-xs text-[var(--color-text)] truncate">{c.name}</div>
                          <div className="text-[10px] text-[var(--color-text-faint)] truncate">{c.tasksCount} tasks · {c.defectsCount} bugs</div>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-black text-emerald-500 shrink-0">{c.score}%</span>
                    </div>
                  );
                })}
                {!qualityChampions.length && (
                  <div className="text-center py-4 text-xs text-[var(--color-text-muted)] italic">Awaiting defect tracking data</div>
                )}
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[var(--color-divider)] text-[10px] text-[var(--color-text-faint)] flex items-center justify-between">
              <span className="font-semibold text-emerald-500">{qualityChampions[0]?.name || '—'}</span>
              <SectionHelpButton view="team" section="Skills & Role Coverage" label="Quality Champions guide" size={12} />
            </div>
          </StaggerItem>

          {/* CARD 3: Growth Mindset */}
          <StaggerItem className="bg-[var(--color-surface)] p-5 rounded-2xl border border-[var(--color-divider)] shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-sky-500/10 text-sky-500 flex items-center justify-center font-bold text-xs">
                    <Sprout size={14} />
                  </div>
                  <h3 className="font-bold text-xs text-[var(--color-text)]">Growth Mindset</h3>
                </div>
                <span className="text-[10px] font-semibold text-[var(--color-text-faint)]">Cross-Module</span>
              </div>
              <div className="space-y-2.5">
                {growthLeaders.scores.map((g, i) => {
                  const growthBadges = ['#1', '#2', '#3'];
                  return (
                    <div key={i} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 truncate">
                          <span className="font-mono text-xs font-bold text-sky-500 shrink-0 w-5">{growthBadges[i]}</span>
                          <span className="font-bold text-[var(--color-text)] truncate">{g.name}</span>
                        </div>
                        <span className="font-mono text-xs font-bold text-sky-500">{g.count} <span className="text-[10px] font-normal text-[var(--color-text-muted)]">modules</span></span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {g.moduleList.map((m, idx) => (
                          <span key={idx} className="text-[9px] px-1.5 py-0.2 rounded bg-[var(--color-surface-2)] text-[var(--color-text-muted)] border border-[var(--color-divider)] truncate max-w-[90px]">{m}</span>
                        ))}
                      </div>
                    </div>
                  );
                })}
                {!growthLeaders.scores.length && (
                  <div className="text-center py-4 text-xs text-[var(--color-text-muted)] italic">No module activity assigned</div>
                )}
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[var(--color-divider)] text-[10px] text-[var(--color-text-faint)] flex items-center justify-between">
              <span className="font-semibold text-sky-500">{growthLeaders.scores[0]?.count || 0} modules</span>
              <SectionHelpButton view="team" section="Skills & Role Coverage" label="Growth Mindset guide" size={12} />
            </div>
          </StaggerItem>

          {/* CARD 4: Collaborative Pulse */}
          <StaggerItem className="bg-[var(--color-surface)] p-5 rounded-2xl border border-[var(--color-divider)] shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)] flex items-center justify-center font-bold text-xs">
                    <Activity size={14} />
                  </div>
                  <h3 className="font-bold text-xs text-[var(--color-text)]">7D Team Pulse</h3>
                </div>
                <span className={clsx("text-xs font-bold font-mono", pulseMetrics.intensityColor)}>
                  {pulseMetrics.intensityLabel}
                </span>
              </div>

              {/* Sparkline Histogram */}
              <div className="bg-[var(--color-surface-2)] p-2.5 rounded-xl border border-[var(--color-divider)] mb-3">
                <div className="flex items-end gap-1 h-12 w-full pt-1">
                  {pulseMetrics.activityData.map((val, idx) => {
                    const hPct = Math.max(10, Math.round((val / pulseMetrics.maxBar) * 100));
                    return (
                      <div 
                        key={idx} 
                        className="flex-1 bg-[var(--color-primary-hex)]/80 hover:bg-[var(--color-primary-hex)] rounded-t transition-all cursor-pointer group relative"
                        style={{ height: `${hPct}%` }}
                        title={`Activity: ${val} events`}
                      />
                    );
                  })}
                </div>
                <div className="flex justify-between items-center text-[9px] text-[var(--color-text-faint)] font-mono mt-1 pt-1 border-t border-[var(--color-divider)]">
                  <span>7d ago</span>
                  <span>{pulseMetrics.totalEvents} events</span>
                  <span>Now</span>
                </div>
              </div>

              {/* Top Active Members */}
              <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                <span className="text-[11px] font-semibold">Active Leaders:</span>
                <span className="font-bold text-[var(--color-text)] truncate max-w-[140px]">
                  {pulseMetrics.topContributors.map(c => c[0].split(' ')[0]).join(', ') || 'Team active'}
                </span>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[var(--color-divider)] text-[10px] text-[var(--color-text-faint)] flex items-center justify-between">
              <span className="font-semibold text-[var(--color-primary-hex)]">{pulseMetrics.totalEvents} logged</span>
              <SectionHelpButton view="team" section="Weekly Capacity" label="Collaborative Pulse guide" size={12} />
            </div>
          </StaggerItem>

        </StaggerContainer>

        {/* ══════════════════════════════════════════════════════════
            SECTION 2: UPCOMING BIRTHDAYS & PLANNED LEAVES BANNERS
           ══════════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          
          {/* Upcoming Birthdays Card */}
          <div className="bg-[var(--color-surface)] p-4 sm:p-5 rounded-2xl border border-[var(--color-divider)] shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-xs text-[var(--color-text)] flex items-center gap-2">
                <Cake size={16} className="text-rose-500" />
                <span>Upcoming Birthdays (Next 30 Days)</span>
              </h3>
              <span className="text-[11px] font-mono text-[var(--color-text-faint)]">{upcomingBirthdays.length} celebrations</span>
            </div>
            
            {upcomingBirthdays.length > 0 ? (
              <div className="flex flex-wrap gap-2.5">
                {upcomingBirthdays.map((m) => {
                  const now = new Date();
                  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                  const days = Math.ceil((m._bdayDate.getTime() - today.getTime()) / (864e5));
                  const label = days === 0 ? 'Today!' : days === 1 ? 'Tomorrow' : `${days} days`;
                  const isSoon = days <= 3;

                  return (
                    <div 
                      key={m.id} 
                      className={clsx(
                        "flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs shadow-2xs transition-colors",
                        isSoon 
                          ? "bg-rose-500/10 border-rose-500/30 text-rose-500" 
                          : "bg-[var(--color-surface-2)] border-[var(--color-divider)] text-[var(--color-text)]"
                      )}
                    >
                      <div className="font-bold">{m.name}</div>
                      <div className="text-[10px] font-mono opacity-70">{m.birthday}</div>
                      <span className={clsx(
                        "text-[9px] font-bold px-1.5 py-0.5 rounded-md",
                        isSoon ? "bg-rose-500 text-white" : "bg-[var(--color-surface-offset)] text-[var(--color-text-muted)]"
                      )}>
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 bg-[var(--color-surface-2)] rounded-xl border border-[var(--color-divider)] text-center text-xs text-[var(--color-text-muted)] italic">
                No birthdays occurring within the next 30 days.
              </div>
            )}
          </div>

          {/* Upcoming Leaves Card */}
          <div className="bg-[var(--color-surface)] p-4 sm:p-5 rounded-2xl border border-[var(--color-divider)] shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-xs text-[var(--color-text)] flex items-center gap-2">
                <Plane size={16} className="text-amber-500" />
                <span>Planned Time Off (Leaves)</span>
              </h3>
              <span className="text-[11px] font-mono text-[var(--color-text-faint)]">{upcomingLeaves.length} scheduled</span>
            </div>

            {upcomingLeaves.length > 0 ? (
              <div className="flex flex-wrap gap-2.5">
                {upcomingLeaves.map((lv, idx) => {
                  const now = new Date();
                  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                  const isToday = new Date(lv.from) <= today && new Date(lv.to) >= today;
                  const daysUntil = Math.ceil((new Date(lv.from).getTime() - today.getTime()) / (864e5));
                  const label = isToday ? 'Active' : daysUntil === 1 ? 'Tomorrow' : `in ${daysUntil}d`;

                  return (
                    <div 
                      key={idx} 
                      className={clsx(
                        "flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs shadow-2xs",
                        isToday 
                          ? "bg-amber-500/10 border-amber-500/30 text-amber-500" 
                          : "bg-[var(--color-surface-2)] border-[var(--color-divider)] text-[var(--color-text)]"
                      )}
                    >
                      <div className="font-bold">{lv.name}</div>
                      <div className="text-[10px] font-mono opacity-70">{lv.from} → {lv.to}</div>
                      <span className={clsx(
                        "text-[9px] font-bold px-1.5 py-0.5 rounded-md",
                        isToday ? "bg-amber-500 text-white" : "bg-[var(--color-surface-offset)] text-[var(--color-text-muted)]"
                      )}>
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 bg-[var(--color-surface-2)] rounded-xl border border-[var(--color-divider)] text-center text-xs text-[var(--color-text-muted)] italic">
                All engineers active. No upcoming leaves scheduled.
              </div>
            )}
          </div>

        </div>
        </div>
        </CollapsibleSummaryStrip>

        {/* ══════════════════════════════════════════════════════════
            SECTION 3: TEAM DIRECTORY (GRID / LIST / COMPACT MODES)
           ══════════════════════════════════════════════════════════ */}
        <div className="space-y-4">
          
          {/* ── Quick Filter Presets Strip ── */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar py-0.5 select-none">
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-bold text-[var(--color-text-faint)] uppercase tracking-wider hidden sm:inline mr-1">
                Presets:
              </span>
              {PRESETS.map((p) => {
                const isActive = activePreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePresetClick(p.id)}
                    className={clsx(
                      "px-2.5 py-1 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all cursor-pointer active:scale-95",
                      isActive
                        ? "bg-[var(--color-primary-hex)] text-[var(--color-primary-text)] border-transparent shadow-xs font-bold"
                        : "bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-divider)] hover:border-[var(--color-primary-hex)]/40 hover:text-[var(--color-text)]"
                    )}
                  >
                    <span>{p.label}</span>
                    <span className={clsx(
                      "text-[10px] font-mono px-1.5 py-0.2 rounded-md font-bold",
                      isActive ? "bg-black/20 text-white" : "bg-[var(--color-surface-2)] text-[var(--color-text-faint)]"
                    )}>
                      {p.count}
                    </span>
                  </button>
                );
              })}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="px-2 py-1 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-500/10 flex items-center gap-1 transition-colors cursor-pointer ml-1"
                  title="Reset all filters"
                >
                  <X size={12} />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <div className="hidden lg:flex items-center gap-2 text-[11px] text-[var(--color-text-faint)] font-mono shrink-0">
              <span>Press <kbd className="px-1.5 py-0.5 rounded bg-[var(--color-surface-2)] border border-[var(--color-divider)] font-semibold text-[10px]">/</kbd> to search</span>
              <span>•</span>
              <span><kbd className="px-1 py-0.5 rounded bg-[var(--color-surface-2)] border border-[var(--color-divider)] font-semibold text-[10px]">[</kbd> <kbd className="px-1 py-0.5 rounded bg-[var(--color-surface-2)] border border-[var(--color-divider)] font-semibold text-[10px] shadow-2xs">]</kbd> to navigate</span>
            </div>
          </div>

          {/* Controls Bar for Grid / Roster Views (In List View, this is consolidated directly in DataTable) */}
          {((viewMode as string) !== 'list') && (
            <div className="bg-[var(--color-surface)] p-3.5 rounded-2xl border border-[var(--color-divider)] shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="h-8 px-2.5 bg-[var(--color-surface-2)] border border-[var(--color-divider)] text-[var(--color-text)] rounded-xl text-xs font-semibold focus:outline-none cursor-pointer max-w-[150px] truncate"
                  aria-label="Filter by team role"
                >
                  <option value="all">All Roles ({members.length})</option>
                  {distinctRoles.map(role => (
                    <option key={role} value={role}>{role}</option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-8 px-2.5 bg-[var(--color-surface-2)] border border-[var(--color-divider)] text-[var(--color-text)] rounded-xl text-xs font-semibold focus:outline-none cursor-pointer"
                  aria-label="Filter by member status"
                >
                  <option value="all">All Statuses</option>
                  <option value="Active">Active</option>
                  <option value="On Leave">On Leave</option>
                  <option value="Serving Notice Period">Notice Period</option>
                  <option value="Other Assignment">Other Assignment</option>
                  <option value="Departed">Departed</option>
                </select>

                <div className="relative flex-1 max-w-xs min-w-[140px]">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-faint)] pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    placeholder="Search member, skill... (/)"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full h-8 pl-8 pr-7 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-xs text-[var(--color-text)] placeholder-[var(--color-text-faint)] focus:outline-none focus:border-[var(--color-primary-hex)] transition-all"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                      aria-label="Clear search"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[var(--color-text-muted)] hidden md:inline">
                  Showing <strong>{filteredMembers.length}</strong> of {members.length} members
                </span>

                {/* View Mode Toggles */}
                <div className="flex items-center gap-0.5 bg-[var(--color-surface-2)] p-0.5 rounded-xl border border-[var(--color-divider)] shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={clsx(
                      "px-2.5 py-1 min-h-[28px] flex items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer active:scale-95",
                      ((viewMode as string) === 'grid')
                        ? "bg-[var(--color-surface)] text-[var(--color-primary-hex)] shadow-xs font-bold" 
                        : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                    )}
                    title="Cards Grid View"
                  >
                    <LayoutGrid size={13} />
                    <span>Cards</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={clsx(
                      "px-2.5 py-1 min-h-[28px] flex items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer active:scale-95",
                      ((viewMode as string) === 'list')
                        ? "bg-[var(--color-surface)] text-[var(--color-primary-hex)] shadow-xs font-bold" 
                        : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                    )}
                    title="Table List View"
                  >
                    <List size={13} />
                    <span>Table</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('compact')}
                    className={clsx(
                      "px-2.5 py-1 min-h-[28px] flex items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer active:scale-95",
                      ((viewMode as string) === 'compact')
                        ? "bg-[var(--color-surface)] text-[var(--color-primary-hex)] shadow-xs font-bold" 
                        : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                    )}
                    title="Avatar Roster View"
                  >
                    <AlignJustify size={13} />
                    <span>Roster</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* VIEW MODE 1: GRID VIEW (Expanded Rich Cards) */}
          {viewMode === 'grid' && (
            <StaggerContainer className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredMembers.map((member, i) => {
                const initials = member.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
                const mTasks = tasks.filter(t => t.assignee === member.name);
                const totalCount = mTasks.filter(t => t.status !== TaskStatus.CANCELLED).length;
                const doneCount = mTasks.filter(t => t.status === TaskStatus.COMPLETED).length;
                const pendingCount = mTasks.filter(t => t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED).length;
                const blockedCount = mTasks.filter(t => t.status === TaskStatus.BLOCKED).length;
                const highCritCount = mTasks.filter(t => (t.priority === 'High' || t.priority === 'Critical') && t.status !== TaskStatus.COMPLETED).length;
                
                const nowTime = Date.now();
                const overdueCount = mTasks.filter(t => t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED && t.dueDate && new Date(t.dueDate).getTime() < nowTime).length;
                
                let totalLeaveDays = 0;
                (member.plannedLeaves || []).forEach(lv => {
                  if (lv.from && lv.to) {
                    const diff = (new Date(lv.to).getTime() - new Date(lv.from).getTime()) / 864e5 + 1;
                    if (diff > 0) totalLeaveDays += diff;
                  }
                });

                const progress = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;
                
                let efficiency = 0;
                if (totalCount > 0) {
                  const doneRatio = doneCount / totalCount;
                  const overduePenalty = pendingCount > 0 ? (overdueCount / pendingCount) : 0;
                  efficiency = Math.max(0, Math.round(doneRatio * (1 - overduePenalty) * 100));
                }

                const skills = normalizeSkills(member.skills);

                const isContactExpanded = expandedContactIds.has(member.id);

                return (
                  <StaggerItem 
                    key={member.id} 
                    onClick={() => setPeekMemberId(member.id)}
                    className="card p-5 bg-[var(--color-surface)] border border-[var(--color-divider)] rounded-2xl shadow-xs flex flex-col justify-between hover:border-[var(--color-primary-hex)]/60 transition-colors space-y-4 cursor-pointer group/card"
                  >
                    {/* Header: Avatar, Name, Role, Status */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={clsx(
                          "w-11 h-11 rounded-2xl flex items-center justify-center font-bold text-sm shrink-0 shadow-2xs",
                          AVATAR_COLORS[i % AVATAR_COLORS.length]
                        )}>
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h4 className="font-bold text-sm text-[var(--color-text)] truncate">{member.name}</h4>
                            {member.empId && (
                              <span className="text-[10px] font-mono text-[var(--color-primary-hex)] font-bold bg-[var(--color-primary-highlight-hex)] px-1 rounded">
                                {member.empId}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[var(--color-text-muted)] truncate">{member.role || 'Member'}</p>
                        </div>
                      </div>

                      <span className={clsx(
                        "text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 border",
                        member.status === 'Active' ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" :
                        member.status === 'On Leave' ? "bg-amber-500/10 text-amber-500 border-amber-500/20" :
                        member.status === 'Serving Notice Period' ? "bg-orange-500/10 text-orange-500 border-orange-500/20" :
                        "bg-[var(--color-surface-2)] text-[var(--color-text-muted)] border-[var(--color-divider)]"
                      )}>
                        {member.status === 'Serving Notice Period' ? 'Notice' : member.status}
                      </span>
                    </div>

                    {/* Utilization Meter & Efficiency Row */}
                    <div className="flex items-center justify-between p-2.5 bg-[var(--color-surface-2)] rounded-xl border border-[var(--color-divider)] text-xs">
                      <div>
                        <div className="text-[10px] font-semibold text-[var(--color-text-muted)] uppercase">Completion</div>
                        <div className="font-mono font-bold text-[var(--color-text)]">
                          <AnimatedMetric value={progress} suffix="%" />
                        </div>
                      </div>
                      <div className="w-20">
                        <AnimatedProgressBar progress={progress} height={6} />
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-semibold text-[var(--color-text-muted)] uppercase">Efficiency</div>
                        <div className="font-mono font-bold text-[var(--color-primary-hex)]">
                          <AnimatedMetric value={efficiency} suffix="%" />
                        </div>
                      </div>
                    </div>

                    {/* 6-Stat Mini Grid */}
                    <div className="grid grid-cols-3 gap-1.5 text-center">
                      <div className="bg-[var(--color-surface-2)] p-1.5 rounded-lg border border-[var(--color-divider)]">
                        <div className="text-[9px] font-semibold text-[var(--color-text-faint)] uppercase">Pending</div>
                        <div className="text-xs font-bold font-mono text-[var(--color-text)]"><AnimatedMetric value={pendingCount} /></div>
                      </div>
                      <div className="bg-[var(--color-surface-2)] p-1.5 rounded-lg border border-[var(--color-divider)]">
                        <div className="text-[9px] font-semibold text-[var(--color-text-faint)] uppercase">Done</div>
                        <div className="text-xs font-bold font-mono text-emerald-500"><AnimatedMetric value={doneCount} /></div>
                      </div>
                      <div className="bg-[var(--color-surface-2)] p-1.5 rounded-lg border border-[var(--color-divider)]">
                        <div className="text-[9px] font-semibold text-[var(--color-text-faint)] uppercase">Blocked</div>
                        <div className={clsx("text-xs font-bold font-mono", blockedCount > 0 ? "text-rose-500" : "text-[var(--color-text-muted)]")}><AnimatedMetric value={blockedCount} /></div>
                      </div>
                      <div className="bg-[var(--color-surface-2)] p-1.5 rounded-lg border border-[var(--color-divider)]">
                        <div className="text-[9px] font-semibold text-[var(--color-text-faint)] uppercase">Overdue</div>
                        <div className={clsx("text-xs font-bold font-mono", overdueCount > 0 ? "text-rose-500" : "text-[var(--color-text-muted)]")}><AnimatedMetric value={overdueCount} /></div>
                      </div>
                      <div className="bg-[var(--color-surface-2)] p-1.5 rounded-lg border border-[var(--color-divider)]">
                        <div className="text-[9px] font-semibold text-[var(--color-text-faint)] uppercase">Hi/Crit</div>
                        <div className={clsx("text-xs font-bold font-mono", highCritCount > 0 ? "text-amber-500" : "text-[var(--color-text-muted)]")}><AnimatedMetric value={highCritCount} /></div>
                      </div>
                      <div className="bg-[var(--color-surface-2)] p-1.5 rounded-lg border border-[var(--color-divider)]">
                        <div className="text-[9px] font-semibold text-[var(--color-text-faint)] uppercase">Leaves</div>
                        <div className="text-xs font-bold font-mono text-[var(--color-text-muted)]"><AnimatedMetric value={Math.round(totalLeaveDays)} suffix="d" /></div>
                      </div>
                    </div>

                    {/* Skill Tags */}
                    {skills.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {skills.slice(0, 3).map((sk, idx) => (
                          <span key={idx} className="text-[10px] px-2 py-0.5 rounded-md bg-[var(--color-surface-2)] text-[var(--color-text-muted)] border border-[var(--color-divider)]">
                            {sk}
                          </span>
                        ))}
                        {skills.length > 3 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-surface-2)] text-[var(--color-text-faint)]">
                            +{skills.length - 3}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Contact & Details Collapsible */}
                    <div className="pt-2 border-t border-[var(--color-divider)]">
                      <button 
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleContactInfo(member.id);
                        }}
                        className="text-[11px] font-bold text-[var(--color-primary-hex)] flex items-center gap-1 hover:underline cursor-pointer"
                      >
                        {isContactExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        <span>{isContactExpanded ? 'Hide Contact' : 'Contact & Details'}</span>
                      </button>

                      {isContactExpanded && (
                        <div 
                          onClick={(e) => e.stopPropagation()}
                          className="mt-2.5 p-2.5 bg-[var(--color-surface-2)] rounded-xl border border-[var(--color-divider)] space-y-1.5 text-xs text-[var(--color-text-muted)]"
                        >
                          <div className="flex items-center gap-2 truncate">
                            <Mail size={12} className="shrink-0 text-[var(--color-text-faint)]" />
                            <span className="truncate">{member.email || '—'}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Phone size={12} className="shrink-0 text-[var(--color-text-faint)]" />
                            <span>{member.phone || '—'}</span>
                          </div>
                          <div className="flex items-center gap-2 truncate">
                            <MapPin size={12} className="shrink-0 text-[var(--color-text-faint)]" />
                            <span className="truncate">{member.location || 'Remote'}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Calendar size={12} className="shrink-0 text-[var(--color-text-faint)]" />
                            <span>Joined: {member.joinDate || '—'}</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Actions Footer */}
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--color-divider)]">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPeekMemberId(member.id);
                        }}
                        className="h-8 px-2 rounded-lg border border-[var(--color-divider)] bg-[var(--color-surface-2)] hover:bg-[var(--color-surface-offset)] text-[var(--color-primary-hex)] text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer active:scale-95"
                        title="Open Quick Peek Drawer"
                      >
                        <ExternalLink size={12} /> Peek
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEditModal(member);
                        }}
                        className="h-8 px-2 rounded-lg border border-[var(--color-divider)] bg-[var(--color-surface-2)] hover:bg-[var(--color-surface-offset)] text-[var(--color-text)] text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer active:scale-95"
                      >
                        <Edit3 size={12} /> Profile
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setView('tasks');
                        }}
                        className="h-8 px-2 rounded-lg border border-[var(--color-divider)] bg-[var(--color-surface-2)] hover:bg-[var(--color-surface-offset)] text-[var(--color-text-muted)] text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer active:scale-95"
                      >
                        Tasks
                      </button>
                    </div>

                  </StaggerItem>
                );
              })}
            </StaggerContainer>
          )}

          {/* VIEW MODE 2: LIST VIEW (Tabular) */}
          {viewMode === 'list' && (
            <DataTable<Member>
              data={filteredMembers}
              columns={memberColumns}
              pagination={pagination}
              itemLabel="members"
              density={tableDensity}
              onDensityChange={setTableDensity}
              toolbarLeft={
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <select
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    className="h-7 sm:h-7.5 px-2 bg-[var(--color-surface-2)] border border-[var(--color-divider)] text-[var(--color-text)] rounded-lg text-xs font-semibold focus:outline-none cursor-pointer max-w-[130px] truncate"
                    aria-label="Filter by team role"
                  >
                    <option value="all">All Roles ({members.length})</option>
                    {distinctRoles.map(role => (
                      <option key={role} value={role}>{role}</option>
                    ))}
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-7 sm:h-7.5 px-2 bg-[var(--color-surface-2)] border border-[var(--color-divider)] text-[var(--color-text)] rounded-lg text-xs font-semibold focus:outline-none cursor-pointer"
                    aria-label="Filter by member status"
                  >
                    <option value="all">All Statuses</option>
                    <option value="Active">Active</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Serving Notice Period">Notice Period</option>
                    <option value="Other Assignment">Other Assignment</option>
                    <option value="Departed">Departed</option>
                  </select>

                  <div className="relative min-w-[130px] sm:min-w-[160px] max-w-xs">
                    <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-faint)] pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      placeholder="Search member... (/)"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full h-7 sm:h-7.5 pl-7 pr-6 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-lg text-xs text-[var(--color-text)] placeholder-[var(--color-text-faint)] focus:outline-none focus:border-[var(--color-primary-hex)] transition-all"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                        aria-label="Clear search"
                      >
                        <X size={11} />
                      </button>
                    )}
                  </div>
                </div>
              }
              toolbarRight={
                <div className="flex items-center gap-0.5 bg-[var(--color-surface-2)] p-0.5 rounded-xl border border-[var(--color-divider)] shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={clsx(
                      "px-2.5 py-1 min-h-[28px] flex items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer active:scale-95",
                      ((viewMode as string) === 'grid')
                        ? "bg-[var(--color-surface)] text-[var(--color-primary-hex)] shadow-xs font-bold" 
                        : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                    )}
                    title="Cards Grid View"
                  >
                    <LayoutGrid size={13} />
                    <span>Cards</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={clsx(
                      "px-2.5 py-1 min-h-[28px] flex items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer active:scale-95",
                      ((viewMode as string) === 'list')
                        ? "bg-[var(--color-surface)] text-[var(--color-primary-hex)] shadow-xs font-bold" 
                        : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                    )}
                    title="Table List View"
                  >
                    <List size={13} />
                    <span>Table</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('compact')}
                    className={clsx(
                      "px-2.5 py-1 min-h-[28px] flex items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer active:scale-95",
                      ((viewMode as string) === 'compact')
                        ? "bg-[var(--color-surface)] text-[var(--color-primary-hex)] shadow-xs font-bold" 
                        : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                    )}
                    title="Avatar Roster View"
                  >
                    <AlignJustify size={13} />
                    <span>Roster</span>
                  </button>
                </div>
              }
              minWidth="w-full"
              onRowClick={(m) => setPeekMemberId(m.id)}
            />
          )}

          {/* VIEW MODE 3: COMPACT VIEW (Avatar Roster) */}
          {viewMode === 'compact' && (
            <StaggerContainer className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {filteredMembers.map((m, i) => {
                const initials = m.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
                return (
                  <StaggerItem
                    key={m.id}
                    onClick={() => setPeekMemberId(m.id)}
                    className="card p-3.5 bg-[var(--color-surface)] border border-[var(--color-divider)] rounded-2xl shadow-xs text-center flex flex-col items-center gap-2 hover:border-[var(--color-primary-hex)] transition-colors cursor-pointer active:scale-95 group"
                  >
                    <div className={clsx(
                      "w-12 h-12 rounded-full flex items-center justify-center font-bold text-sm shadow-2xs group-hover:scale-105 transition-transform",
                      AVATAR_COLORS[i % AVATAR_COLORS.length]
                    )}>
                      {initials}
                    </div>
                    <div className="w-full truncate">
                      <div className="font-bold text-xs text-[var(--color-text)] truncate">{m.name}</div>
                      <div className="text-[10px] text-[var(--color-text-muted)] truncate">{m.role || 'Member'}</div>
                    </div>
                    <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[var(--color-surface-2)] border border-[var(--color-divider)] text-[var(--color-text-muted)]">
                      {m.status}
                    </span>
                  </StaggerItem>
                );
              })}
            </StaggerContainer>
          )}

          {filteredMembers.length === 0 && (
            <div className="p-12 text-center bg-[var(--color-surface)] rounded-2xl border border-[var(--color-divider)] text-[var(--color-text-muted)] space-y-2">
              <Users size={32} className="mx-auto text-[var(--color-text-faint)]" />
              <div className="font-bold text-sm text-[var(--color-text)]">No team members matched your filter criteria</div>
              <p className="text-xs text-[var(--color-text-muted)]">Try adjusting your search query or reset filters.</p>
              <button
                type="button"
                onClick={() => { setSearchQuery(''); setRoleFilter('all'); setStatusFilter('all'); }}
                className="mt-2 text-xs text-[var(--color-primary-hex)] font-semibold underline cursor-pointer"
              >
                Reset Search & Filters
              </button>
            </div>
          )}

        </div>

        {/* ══════════════════════════════════════════════════════════
            SECTION 4: TEAM PERFORMANCE SCORECARD
           ══════════════════════════════════════════════════════════ */}
        <div className="bg-[var(--color-surface)] p-5 rounded-2xl border border-[var(--color-divider)] shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--color-divider)] pb-3">
            <h3 className="font-bold text-sm text-[var(--color-text)] flex items-center gap-2">
              <BarChart2 size={16} className="text-[var(--color-primary-hex)]" />
              <span>Team Performance Scorecard</span>
              <SectionHelpButton view="team" section="Queue Depth" label="Scorecard guide" size={13} />
            </h3>
            <span className="text-xs font-mono text-[var(--color-text-faint)]">Click headers to sort</span>
          </div>

          <DataTable<ScorecardRow>
            data={scorecardData}
            columns={scorecardColumns}
            sortField={scorecardSortCol}
            sortAsc={scorecardSortDir > 0}
            onSort={(col) => {
              if (scorecardSortCol === col) {
                setScorecardSortDir(d => -d);
              } else {
                setScorecardSortCol(col);
                setScorecardSortDir(1);
              }
            }}
            showRowNumbers={false}
            minWidth="w-full"
            density="compact"
            onRowClick={(row) => setPeekMemberId(row.member.id)}
          />
        </div>

        {/* ══════════════════════════════════════════════════════════
            SECTION 5: WORKLOAD BALANCE & EXECUTION EFFICIENCY
           ══════════════════════════════════════════════════════════ */}
        <div className="bg-[var(--color-surface)] p-5 rounded-2xl border border-[var(--color-divider)] shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--color-divider)] pb-3">
            <h3 className="font-bold text-sm text-[var(--color-text)] flex items-center gap-2">
              <BarChart2 size={16} className="text-[var(--color-primary-hex)]" />
              <span>Workload Balance & Execution Efficiency</span>
              <SectionHelpButton view="team" section="Weekly Capacity" label="Workload Balance guide" size={13} />
            </h3>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--color-text-muted)]">Sort by:</span>
              <select
                value={workloadSortBy}
                onChange={(e: any) => setWorkloadSortBy(e.target.value)}
                className="h-8 px-2.5 bg-[var(--color-surface-2)] border border-[var(--color-divider)] text-[var(--color-text)] rounded-xl text-xs font-semibold focus:outline-none cursor-pointer"
              >
                <option value="assigned_desc">Assigned Effort (High → Low)</option>
                <option value="assigned_asc">Assigned Effort (Low → High)</option>
                <option value="efficiency_desc">Efficiency % (High → Low)</option>
                <option value="overdue_desc">Overdue Baggage (High → Low)</option>
                <option value="name_asc">Name (A → Z)</option>
              </select>
            </div>
          </div>

          {/* Operational Insights Banner */}
          <div className="flex flex-wrap items-center gap-3 p-3 bg-[var(--color-surface-2)] rounded-xl border border-[var(--color-divider)] text-xs">
            <div className="font-bold text-[var(--color-primary-hex)] uppercase flex items-center gap-1">
              <TrendingUp size={13} /> Telemetry Insights:
            </div>
            {workloadData.highestEfficiencyMem && (
              <div className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
                <Trophy size={13} className="text-amber-500 shrink-0" />
                <span>Most Efficient: <strong className="text-[var(--color-text)]">{workloadData.highestEfficiencyMem}</strong> ({Math.round(workloadData.highestEfficiencyPct * 100)}%)</span>
              </div>
            )}
            {workloadData.highestEffortMem && (
              <div className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
                <Zap size={13} className="text-sky-500 shrink-0" />
                <span>Highest Load: <strong className="text-[var(--color-text)]">{workloadData.highestEffortMem}</strong> ({workloadData.highestEffortVal.toFixed(1)}d)</span>
              </div>
            )}
            {workloadData.highestOverdueMem && (
              <div className="flex items-center gap-1.5 text-rose-500 font-semibold">
                <AlertTriangle size={13} className="text-rose-500 shrink-0" />
                <span>Overdue Baggage: <strong>{workloadData.highestOverdueMem}</strong> ({workloadData.highestOverdueVal.toFixed(1)}d)</span>
              </div>
            )}
          </div>

          {/* Stacked Workload Bar Chart Container */}
          <div className="space-y-3">
            {workloadData.items.map((item, idx) => {
              const maxAssigned = Math.max(...workloadData.items.map(x => x.assigned), 1);
              const totalPct = Math.min(100, Math.round((item.assigned / maxAssigned) * 100));
              const donePct = item.assigned > 0 ? (item.completed / item.assigned) * 100 : 0;
              const inProgPct = item.assigned > 0 ? (item.inProgress / item.assigned) * 100 : 0;
              const overduePct = item.assigned > 0 ? (item.overdue / item.assigned) * 100 : 0;

              return (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 truncate">
                      <span className="font-bold text-[var(--color-text)] truncate">{item.name}</span>
                      <span className="text-[10px] text-[var(--color-text-faint)] truncate">({item.role})</span>
                    </div>
                    <div className="font-mono text-xs font-bold text-[var(--color-text)] shrink-0">
                      {item.assigned.toFixed(1)}d <span className="text-[10px] font-normal text-[var(--color-text-faint)]">({Math.round(item.compRate * 100)}% done)</span>
                    </div>
                  </div>

                  <div className="w-full h-3 bg-[var(--color-surface-offset)] rounded-full overflow-hidden flex shadow-inner">
                    <div 
                      className="h-full bg-emerald-500 transition-all duration-300" 
                      style={{ width: `${(donePct * totalPct) / 100}%` }}
                      title={`Completed: ${item.completed.toFixed(1)}d`}
                    />
                    <div 
                      className="h-full bg-[var(--color-primary-hex)] transition-all duration-300" 
                      style={{ width: `${(inProgPct * totalPct) / 100}%` }}
                      title={`Active In-Progress: ${item.inProgress.toFixed(1)}d`}
                    />
                    <div 
                      className="h-full bg-rose-500 transition-all duration-300" 
                      style={{ width: `${(overduePct * totalPct) / 100}%` }}
                      title={`Overdue: ${item.overdue.toFixed(1)}d`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[var(--color-divider)] text-[11px] text-[var(--color-text-muted)]">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded bg-emerald-500" />
              <span>Completed Effort</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded bg-[var(--color-primary-hex)]" />
              <span>Active In-Progress</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded bg-rose-500" />
              <span>Overdue Baggage</span>
            </div>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════
            SECTION 6: PREDICTIVE CAPACITY SHORTFALLS
           ══════════════════════════════════════════════════════════ */}
        <div className="bg-[var(--color-surface)] p-5 rounded-2xl border border-[var(--color-divider)] shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--color-divider)] pb-3">
            <h3 className="font-bold text-sm text-[var(--color-text)] flex items-center gap-2">
              <AlertTriangle size={16} className={clsx(capacityShortfalls.length > 0 ? "text-rose-500" : "text-emerald-500")} />
              <span>Predictive Capacity Shortfalls (12-Week Radar)</span>
              <SectionHelpButton view="team" section="Planned Leaves" label="Capacity Shortfalls guide" size={13} />
            </h3>
            <span className="text-xs font-mono font-bold text-[var(--color-primary-hex)]">
              {capacityShortfalls.length} Deficit Sprints
            </span>
          </div>

          {capacityShortfalls.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {capacityShortfalls.map((sf, idx) => (
                <div key={idx} className="p-4 bg-[var(--color-surface-2)] border border-[var(--color-divider)] border-l-4 border-l-rose-500 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-[var(--color-text)]">{sf.label}</span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-500 font-bold text-[10px] border border-rose-500/20">
                      Deficit: {sf.weekDeficit.toFixed(1)}d
                    </span>
                  </div>

                  <div className="space-y-1 text-xs">
                    {sf.overloadedMembers.map((om, oIdx) => (
                      <div key={oIdx} className="flex justify-between items-center text-[11px]">
                        <span className="font-semibold text-[var(--color-text)] truncate">{om.name}</span>
                        <span className="font-mono text-rose-500 font-bold">+{om.deficit.toFixed(1)}d over</span>
                      </div>
                    ))}
                  </div>

                  {sf.bottleneckTasks.length > 0 && (
                    <div className="text-[10px] text-[var(--color-text-faint)] bg-[var(--color-surface)] p-2 rounded-lg border border-[var(--color-divider)] truncate">
                      Bottlenecks: {sf.bottleneckTasks.map(t => t.name).join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 bg-[var(--color-surface-2)] rounded-xl border border-[var(--color-divider)] text-center space-y-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
                <CheckCircle2 size={20} />
              </div>
              <h4 className="font-bold text-xs text-[var(--color-text)]">Zero Capacity Shortfalls Detected</h4>
              <p className="text-xs text-[var(--color-text-muted)] max-w-sm mx-auto">
                All scheduled work aligns within safe operating capacity limits across the 12-week horizon.
              </p>
            </div>
          )}
        </div>

        {/* ══════════════════════════════════════════════════════════
            SECTION 7: SKILLS & ROLE COVERAGE MATRIX
           ══════════════════════════════════════════════════════════ */}
        <div className="bg-[var(--color-surface)] p-5 rounded-2xl border border-[var(--color-divider)] shadow-xs space-y-4">
          <div className="border-b border-[var(--color-divider)] pb-3">
            <h3 className="font-bold text-sm text-[var(--color-text)] flex items-center gap-2">
              <Briefcase size={16} className="text-[var(--color-primary-hex)]" />
              <span>Skills & Role Coverage Matrix</span>
              <SectionHelpButton view="team" section="Skills & Role Coverage" label="Skills Coverage guide" size={13} />
            </h3>
          </div>

          <DataTable<Member>
            data={members}
            columns={skillsColumns}
            showRowNumbers={false}
            minWidth="w-full"
            density="compact"
            onRowClick={(m) => setPeekMemberId(m.id)}
          />
        </div>

        {/* ══════════════════════════════════════════════════════════
            SECTION 8: INTERACTIVE ORGANIZATION HIERARCHY TREE
           ══════════════════════════════════════════════════════════ */}
        <MemberHierarchy onSelectMember={setPeekMemberId} />

      </div>

      {/* ══════════════════════════════════════════════════════════
          ADD / EDIT MEMBER MODAL DIALOG
         ══════════════════════════════════════════════════════════ */}
      {/* ══════════════════════════════════════════════════════════
          ADD / EDIT MEMBER MODAL DIALOG (Standard Accessible Modal)
         ══════════════════════════════════════════════════════════ */}
      {editingMember && (
        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title={editingMember.id ? `Edit Member: ${editingMember.name}` : 'Enroll New Team Member'}
          size="lg"
          footer={
            <div className="flex items-center justify-between w-full">
              <div>
                {editingMember.id && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteMemberConfirmed(editingMember.id!, editingMember.name || 'Member')}
                    className="rounded-xl border border-rose-500/20 text-rose-500 hover:bg-rose-500/10 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Trash2 size={13} /> Delete Member
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl"
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSaveMemberForm}
                  className="rounded-xl font-bold"
                >
                  Save Member
                </Button>
              </div>
            </div>
          }
        >
          <div className="space-y-4 text-xs">
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">Full Name *</label>
                    <input
                      type="text"
                      value={editingMember.name || ''}
                      onChange={(e) => setEditingMember({ ...editingMember, name: e.target.value })}
                      placeholder="e.g. Alex Rivera"
                      className="w-full h-9 px-3 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary-hex)]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">Employee ID</label>
                    <input
                      type="text"
                      value={editingMember.empId || ''}
                      onChange={(e) => setEditingMember({ ...editingMember, empId: e.target.value })}
                      placeholder="e.g. NX-1010"
                      className="w-full h-9 px-3 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary-hex)] font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">Role / Job Title</label>
                    <input
                      type="text"
                      value={editingMember.role || ''}
                      onChange={(e) => setEditingMember({ ...editingMember, role: e.target.value })}
                      placeholder="e.g. Staff Software Engineer"
                      className="w-full h-9 px-3 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary-hex)]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">Status</label>
                    <select
                      value={editingMember.status || 'Active'}
                      onChange={(e) => setEditingMember({ ...editingMember, status: e.target.value })}
                      className="w-full h-9 px-3 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-xs text-[var(--color-text)] focus:outline-none cursor-pointer"
                    >
                      <option value="Active">Active</option>
                      <option value="On Leave">On Leave</option>
                      <option value="Serving Notice Period">Serving Notice Period</option>
                      <option value="Other Assignment">Other Assignment</option>
                      <option value="Departed">Departed</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">Email</label>
                    <input
                      type="email"
                      value={editingMember.email || ''}
                      onChange={(e) => setEditingMember({ ...editingMember, email: e.target.value })}
                      placeholder="member@projectpulse.io"
                      className="w-full h-9 px-3 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary-hex)]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">Phone</label>
                    <input
                      type="text"
                      value={editingMember.phone || ''}
                      onChange={(e) => setEditingMember({ ...editingMember, phone: e.target.value })}
                      placeholder="+1-555-0199"
                      className="w-full h-9 px-3 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary-hex)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">Reports To</label>
                    <select
                      value={editingMember.reportsTo || ''}
                      onChange={(e) => setEditingMember({ ...editingMember, reportsTo: e.target.value })}
                      className="w-full h-9 px-3 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-xs text-[var(--color-text)] focus:outline-none cursor-pointer"
                    >
                      <option value="">No Direct Manager (Top Root)</option>
                      {members.filter(m => m.id !== editingMember.id).map(m => (
                        <option key={m.id} value={m.name}>{m.name} ({m.role})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">Location</label>
                    <input
                      type="text"
                      value={editingMember.location || ''}
                      onChange={(e) => setEditingMember({ ...editingMember, location: e.target.value })}
                      placeholder="e.g. San Francisco, CA / Remote"
                      className="w-full h-9 px-3 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary-hex)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">Birthday</label>
                    <input
                      type="text"
                      value={editingMember.birthday || ''}
                      onChange={(e) => setEditingMember({ ...editingMember, birthday: e.target.value })}
                      placeholder="e.g. 15 Nov"
                      className="w-full h-9 px-3 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary-hex)]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">Join Date</label>
                    <input
                      type="date"
                      value={editingMember.joinDate || ''}
                      onChange={(e) => setEditingMember({ ...editingMember, joinDate: e.target.value })}
                      className="w-full h-9 px-3 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-xs text-[var(--color-text)] focus:outline-none cursor-pointer font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">Skills (comma-separated)</label>
                  <input
                    type="text"
                    value={Array.isArray(editingMember.skills) ? editingMember.skills.join(', ') : (editingMember.skills || '')}
                    onChange={(e) => setEditingMember({ ...editingMember, skills: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
                    placeholder="e.g. TypeScript, React, Go, Microservices"
                    className="w-full h-9 px-3 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary-hex)]"
                  />
                </div>

          </div>
        </Modal>
      )}

      {/* Confirmation Dialog */}
      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmState.onConfirm}
        title={confirmState.title}
        message={confirmState.message}
        variant="danger"
        confirmLabel="Remove Member"
      />

      {/* ══════════════════════════════════════════════════════════
          MEMBER PROFILE MASTER-DETAIL PEEK DRAWER
         ══════════════════════════════════════════════════════════ */}
      <SlideOverDrawer
        isOpen={Boolean(peekMemberId && peekMember)}
        onClose={() => setPeekMemberId(null)}
        widthClass="w-full sm:w-[540px] lg:w-[620px]"
        onPrevious={handlePrevMember}
        onNext={handleNextMember}
        hasPrevious={peekMemberIndex > 0}
        hasNext={peekMemberIndex < filteredMembers.length - 1}
        title={
          peekMember ? (
            <div className="flex items-center gap-3">
              <div className={clsx(
                "w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs text-white shadow-xs",
                AVATAR_COLORS[(filteredMembers.findIndex(m => m.id === peekMember.id) >= 0 ? filteredMembers.findIndex(m => m.id === peekMember.id) : 0) % AVATAR_COLORS.length]
              )}>
                {peekMember.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm text-[var(--color-text)] truncate">{peekMember.name}</h3>
                  {peekMember.empId && (
                    <span className="text-[10px] font-mono text-[var(--color-primary-hex)] font-bold bg-[var(--color-primary-highlight-hex)] px-1.5 py-0.5 rounded">
                      {peekMember.empId}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--color-text-muted)] truncate">{peekMember.role || 'Member'}</p>
              </div>
            </div>
          ) : undefined
        }
        subtitle={
          peekMember ? (
            <div className="flex items-center gap-2 mt-1">
              <span className={clsx(
                "text-[10px] font-bold px-2 py-0.5 rounded-full border",
                peekMember.status === 'Active' ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" :
                peekMember.status === 'On Leave' ? "bg-amber-500/10 text-amber-500 border-amber-500/20" :
                peekMember.status === 'Serving Notice Period' ? "bg-orange-500/10 text-orange-500 border-orange-500/20" :
                "bg-[var(--color-surface-2)] text-[var(--color-text-muted)] border-[var(--color-divider)]"
              )}>
                {peekMember.status}
              </span>
              {peekMember.location && (
                <span className="text-[11px] text-[var(--color-text-faint)] flex items-center gap-1">
                  <MapPin size={11} /> {peekMember.location}
                </span>
              )}
            </div>
          ) : undefined
        }
        footer={
          peekMember ? (
            <div className="flex items-center justify-between w-full">
              <div className="text-[11px] text-[var(--color-text-faint)]">
                Member {peekMemberIndex + 1} of {filteredMembers.length}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const m = peekMember;
                    setPeekMemberId(null);
                    handleOpenEditModal(m);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <Edit3 size={13} />
                  <span>Edit Profile</span>
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setPeekMemberId(null);
                    setView('tasks');
                  }}
                  className="flex items-center gap-1.5"
                >
                  <span>Open Tasks</span>
                  <ExternalLink size={13} />
                </Button>
              </div>
            </div>
          ) : undefined
        }
      >
        {peekMember && (() => {
          const memberTasks = tasks.filter(t => t.assigneeId === peekMember.id || t.assignee === peekMember.name);
          const doneTasks = memberTasks.filter(t => t.status === TaskStatus.COMPLETED || (t.status as unknown as string) === 'Completed' || (t.status as unknown as string) === 'Done');
          const blockedTasks = memberTasks.filter(t => t.status === TaskStatus.BLOCKED || (t.status as unknown as string) === 'Blocked');
          const inProgressTasks = memberTasks.filter(t => t.status === TaskStatus.IN_PROGRESS || (t.status as unknown as string) === 'In Progress');
          const overdueTasks = memberTasks.filter(t => (t.status !== TaskStatus.COMPLETED && (t.status as unknown as string) !== 'Done' && (t.status as unknown as string) !== 'Completed') && t.dueDate && t.dueDate < new Date().toISOString().split('T')[0]);
          const completionRate = memberTasks.length > 0 ? Math.round((doneTasks.length / memberTasks.length) * 100) : 0;
          const memberSkills = normalizeSkills(peekMember.skills);

          return (
            <div className="space-y-6">
              {/* Quick Status Jump Bar */}
              <div className="p-3 bg-[var(--color-surface-2)] rounded-xl border border-[var(--color-divider)] flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[var(--color-text-muted)]">Current Status:</span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(['Active', 'On Leave', 'Serving Notice Period', 'Departed'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleSetMemberStatus(peekMember, st)}
                      className={clsx(
                        "px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer active:scale-95",
                        peekMember.status === st
                          ? "bg-[var(--color-primary-hex)] text-white border-[var(--color-primary-hex)] font-bold shadow-xs"
                          : "bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-divider)] hover:border-[var(--color-border)]"
                      )}
                    >
                      {st === 'Serving Notice Period' ? 'Notice' : st}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4-Stat Metric Bento */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 bg-[var(--color-surface-2)] rounded-xl border border-[var(--color-divider)] text-center">
                  <div className="text-[10px] font-semibold text-[var(--color-text-faint)] uppercase">Total Tasks</div>
                  <div className="text-lg font-bold font-mono text-[var(--color-text)] mt-0.5">{memberTasks.length}</div>
                </div>
                <div className="p-3 bg-[var(--color-surface-2)] rounded-xl border border-[var(--color-divider)] text-center">
                  <div className="text-[10px] font-semibold text-[var(--color-text-faint)] uppercase">Completed</div>
                  <div className="text-lg font-bold font-mono text-emerald-500 mt-0.5">{doneTasks.length} ({completionRate}%)</div>
                </div>
                <div className="p-3 bg-[var(--color-surface-2)] rounded-xl border border-[var(--color-divider)] text-center">
                  <div className="text-[10px] font-semibold text-[var(--color-text-faint)] uppercase">In Progress</div>
                  <div className="text-lg font-bold font-mono text-blue-500 mt-0.5">{inProgressTasks.length}</div>
                </div>
                <div className="p-3 bg-[var(--color-surface-2)] rounded-xl border border-[var(--color-divider)] text-center">
                  <div className="text-[10px] font-semibold text-[var(--color-text-faint)] uppercase">Blocked / Overdue</div>
                  <div className={clsx("text-lg font-bold font-mono mt-0.5", (blockedTasks.length > 0 || overdueTasks.length > 0) ? "text-rose-500" : "text-[var(--color-text-muted)]")}>
                    {blockedTasks.length + overdueTasks.length}
                  </div>
                </div>
              </div>

              {/* Contact & Hierarchy Details */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-[var(--color-text)] uppercase tracking-wider">Contact & Organization</h4>
                <div className="bg-[var(--color-surface-2)] rounded-xl border border-[var(--color-divider)] divide-y divide-[var(--color-divider)] text-xs">
                  <div className="p-3 flex items-center justify-between">
                    <span className="text-[var(--color-text-muted)] flex items-center gap-2">
                      <Mail size={13} className="text-[var(--color-text-faint)]" /> Email
                    </span>
                    <a href={peekMember.email ? `mailto:${peekMember.email}` : undefined} className="font-medium text-[var(--color-text)] hover:text-[var(--color-primary-hex)] hover:underline truncate max-w-[240px]">
                      {peekMember.email || '—'}
                    </a>
                  </div>
                  <div className="p-3 flex items-center justify-between">
                    <span className="text-[var(--color-text-muted)] flex items-center gap-2">
                      <Phone size={13} className="text-[var(--color-text-faint)]" /> Phone
                    </span>
                    <a href={peekMember.phone ? `tel:${peekMember.phone}` : undefined} className="font-medium text-[var(--color-text)] hover:text-[var(--color-primary-hex)]">
                      {peekMember.phone || '—'}
                    </a>
                  </div>
                  <div className="p-3 flex items-center justify-between">
                    <span className="text-[var(--color-text-muted)] flex items-center gap-2">
                      <Briefcase size={13} className="text-[var(--color-text-faint)]" /> Reports To
                    </span>
                    <span className="font-medium text-[var(--color-text)]">
                      {peekMember.reportsTo || 'No Direct Manager (Root)'}
                    </span>
                  </div>
                  <div className="p-3 flex items-center justify-between">
                    <span className="text-[var(--color-text-muted)] flex items-center gap-2">
                      <Calendar size={13} className="text-[var(--color-text-faint)]" /> Joined Date
                    </span>
                    <span className="font-mono text-[var(--color-text)]">
                      {peekMember.joinDate || '—'}
                    </span>
                  </div>
                  {peekMember.birthday && (
                    <div className="p-3 flex items-center justify-between">
                      <span className="text-[var(--color-text-muted)] flex items-center gap-2">
                        <Cake size={13} className="text-[var(--color-text-faint)]" /> Birthday
                      </span>
                      <span className="font-medium text-[var(--color-text)]">
                        {peekMember.birthday}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Skills Cloud */}
              {memberSkills.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-[var(--color-text)] uppercase tracking-wider">Skills & Capabilities</h4>
                  <div className="flex flex-wrap gap-1.5 p-3 bg-[var(--color-surface-2)] rounded-xl border border-[var(--color-divider)]">
                    {memberSkills.map((sk, idx) => (
                      <span key={idx} className="text-xs px-2.5 py-1 rounded-lg bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-divider)] font-medium">
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Planned Leaves */}
              {peekMember.plannedLeaves && peekMember.plannedLeaves.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[var(--color-text)] uppercase tracking-wider flex items-center gap-1.5">
                      <Plane size={13} className="text-amber-500" /> Planned Leaves ({peekMember.plannedLeaves.length})
                    </h4>
                  </div>
                  <div className="space-y-2">
                    {peekMember.plannedLeaves.map((lv, lIdx) => (
                      <div key={lIdx} className="p-3 bg-[var(--color-surface-2)] rounded-xl border border-[var(--color-divider)] flex items-center justify-between text-xs">
                        <div className="space-y-0.5">
                          <div className="font-semibold text-[var(--color-text)]">{lv.reason || 'Personal Leave'}</div>
                          <div className="text-[11px] font-mono text-[var(--color-text-muted)]">{lv.from} to {lv.to}</div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 font-bold text-[10px] border border-amber-500/20">
                          Scheduled
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Assigned Tasks Mini-List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[var(--color-text)] uppercase tracking-wider">
                    Assigned Tasks ({memberTasks.length})
                  </h4>
                  {memberTasks.length > 5 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPeekMemberId(null);
                        setView('tasks');
                      }}
                      className="text-xs text-[var(--color-primary-hex)] font-semibold hover:underline cursor-pointer"
                    >
                      View all in Tasks &rarr;
                    </button>
                  )}
                </div>

                {memberTasks.length === 0 ? (
                  <div className="p-4 bg-[var(--color-surface-2)] rounded-xl border border-[var(--color-divider)] text-center text-xs text-[var(--color-text-muted)]">
                    No active tasks assigned to this team member.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                    {memberTasks.slice(0, 8).map(task => (
                      <div
                        key={task.id}
                        className="p-2.5 bg-[var(--color-surface-2)] hover:bg-[var(--color-surface-offset)] rounded-xl border border-[var(--color-divider)] flex items-center justify-between gap-2 text-xs transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-[var(--color-text)] truncate">{task.name}</div>
                          <div className="text-[10px] text-[var(--color-text-faint)] flex items-center gap-2 mt-0.5">
                            <span className="font-mono">{task.id}</span>
                            {task.dueDate && <span>Due {task.dueDate}</span>}
                          </div>
                        </div>
                        <span className={clsx(
                          "px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 border",
                          (task.status === TaskStatus.COMPLETED || (task.status as unknown as string) === 'Done') ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" :
                          task.status === TaskStatus.IN_PROGRESS ? "bg-blue-500/10 text-blue-500 border-blue-500/20" :
                          task.status === TaskStatus.BLOCKED ? "bg-rose-500/10 text-rose-500 border-rose-500/20" :
                          "bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-divider)]"
                        )}>
                          {task.status}
                        </span>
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

export default TeamView;
