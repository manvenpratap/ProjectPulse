import { ProjectState, TaskStatus, TaskPriority, DefectStatus } from '../types';
import { getDefaultState } from '../store/defaultState';

export const WORST_CASE_MEMBERS = [
  {
    id: 'M-01',
    name: 'Aleksandra Wiśniewska-Kowalczyk',
    role: 'Senior Principal Distributed Systems Infrastructure & Reliability Architect',
    email: 'aleksandra.wisniewska-kowalczyk@northwind-industries-holdings.example.com',
    phone: '+48 22 123 4567',
    status: 'Active',
    birthday: '1988-04-12',
    empId: 'EMP-9988776655'
  },
  {
    id: 'M-02',
    name: '🦊 Fox',
    role: 'Security Engineer',
    email: 'fox@example.com',
    phone: '+1 555 0199',
    status: 'Active',
    birthday: '1995-10-31',
    empId: 'EMP-02'
  },
  {
    id: 'M-03',
    name: 'J',
    role: 'QA',
    email: 'j@example.com',
    phone: '+1 555 0100',
    status: 'Active',
    birthday: '1999-01-01',
    empId: 'EMP-03'
  },
  {
    id: 'M-04',
    name: '  Sam   Lee ',
    role: 'Fullstack Dev',
    email: 'sam.lee+billing-alerts@example.co.uk',
    phone: '+44 20 7946 0991',
    status: 'Active',
    birthday: '1992-06-15',
    empId: 'EMP-04'
  },
  {
    id: 'M-05',
    name: 'Christopher Alexander Montgomery III',
    role: 'Staff Product Designer & Design Systems Director',
    email: 'christopher.alexander.montgomery.iii@example.org',
    phone: '+1 415 555 2671',
    status: 'Active',
    birthday: '1985-11-20',
    empId: 'EMP-05'
  },
  {
    id: 'M-06',
    name: 'Đặng Thị Ngọc Hân',
    role: 'Database Admin',
    email: 'han.dang@example.vn',
    phone: '+84 24 3825 5555',
    status: 'Active',
    birthday: '1990-09-02',
    empId: 'EMP-06'
  }
];

export const WORST_CASE_TASKS = [
  {
    id: 'TASK-001',
    name: 'Aleksandra Wiśniewska-Kowalczyk — Migration & Synchronization of Multi-Tier Distributed Accounts',
    status: TaskStatus.IN_PROGRESS,
    priority: TaskPriority.CRITICAL,
    category: 'Enterprise Infrastructure Core Engine Architecture',
    module: 'Core Banking & Distributed Ledger Infrastructure',
    moduleType: 'Server/DB Engine',
    assignee: 'Aleksandra Wiśniewska-Kowalczyk',
    release: 'v2.0.0-rc.1-alpha.build.9942',
    startDate: '2026-11-01',
    dueDate: '2026-11-20',
    actCompletionDate: null,
    progress: 75,
    estDays: 28.5,
    actDays: 21.0,
    dependsOn: [],
    notes: 'Critical high-throughput reconciliation pipeline with strict sub-second failover guarantees.',
    subtasks: [
      { id: 's1', name: 'Database schema migration and partition setup', status: TaskStatus.COMPLETED, done: true, effort: 5, progress: 100, type: 'step' as const },
      { id: 's2', name: 'Kafka event streaming deduplication handler', status: TaskStatus.IN_PROGRESS, done: false, effort: 10, progress: 60, type: 'step' as const },
      { id: 's3', name: 'Multi-datacenter failover verification under latency injection', status: TaskStatus.NOT_STARTED, done: false, effort: 13.5, progress: 0, type: 'step' as const }
    ],
    guiScreens: ['SCR-001-LEDGER-MAIN', 'SCR-002-LEDGER-DETAIL', 'SCR-003-LEDGER-AUDIT'],
    updatedAt: new Date().toISOString(),
    createdAt: '2026-11-01T08:00:00.000Z'
  },
  {
    id: 'TASK-002',
    name: 'Fix JWT RS256 signature verification bypass vulnerability when alg header is set to None or HS256 with public key',
    status: TaskStatus.BLOCKED,
    priority: TaskPriority.CRITICAL,
    category: 'Security Patch',
    module: 'Authentication & Identity Provider',
    moduleType: 'Security Gate',
    assignee: '🦊 Fox',
    release: 'v1.0.0',
    startDate: '2026-11-05',
    dueDate: '2026-11-10', // Overdue
    actCompletionDate: null,
    progress: 0,
    estDays: 4,
    actDays: 2,
    dependsOn: ['TASK-001'],
    notes: 'Blocked by upstream cryptographic key rotation pipeline.',
    subtasks: [
      { id: 's1', name: 'Verify key algorithm validation in Envoy proxy', status: TaskStatus.BLOCKED, done: false, effort: 4, progress: 0, type: 'step' as const }
    ],
    guiScreens: ['SCR-LOGIN-MODAL'],
    updatedAt: new Date().toISOString(),
    createdAt: '2026-11-05T09:00:00.000Z'
  },
  {
    id: 'TASK-003',
    name: 'Jo',
    status: TaskStatus.COMPLETED,
    priority: TaskPriority.LOW,
    category: 'UI',
    module: 'GUI',
    moduleType: 'Frontend',
    assignee: 'J',
    release: 'v1.0.0',
    startDate: '2026-11-02',
    dueDate: '2026-11-02', // Milestone
    actCompletionDate: '2026-11-02',
    progress: 142, // Overflow (> 100%)
    estDays: 1,
    actDays: 1,
    dependsOn: [],
    notes: 'Single letter user test.',
    subtasks: [],
    guiScreens: [],
    updatedAt: new Date().toISOString(),
    createdAt: '2026-11-02T10:00:00.000Z'
  },
  {
    id: 'TASK-004',
    name: '  Sam   Lee — Floating point estimate drift & epoch date stress test',
    status: TaskStatus.UNDER_REVIEW,
    priority: TaskPriority.MEDIUM,
    category: 'Maintenance',
    module: 'https://github.com/org/repo/commit/9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f',
    moduleType: 'External Link',
    assignee: '  Sam   Lee ',
    release: 'v1.1.0',
    startDate: '1970-01-01',
    dueDate: '1970-01-01',
    actCompletionDate: null,
    progress: -5, // Negative progress
    estDays: 0.30000000000000004,
    actDays: 0.1,
    dependsOn: [],
    notes: 'Testing raw float math and unbreakable module names.',
    subtasks: [
      { id: 's1', name: 'Check calculation', status: TaskStatus.UNDER_REVIEW, done: false, effort: 0.3, progress: 50, type: 'step' as const }
    ],
    guiScreens: [],
    updatedAt: new Date().toISOString(),
    createdAt: '2026-11-03T11:00:00.000Z'
  },
  {
    id: 'TASK-005',
    name: '<script>alert("XSS")</script> &amp; <b>bold title test</b>',
    status: TaskStatus.ON_HOLD,
    priority: TaskPriority.HIGH,
    category: 'Triage',
    module: 'Benachrichtigungseinstellungen',
    moduleType: 'Compound',
    assignee: 'Christopher Alexander Montgomery III',
    release: 'v3.0.0-PROD',
    startDate: '2026-11-12',
    dueDate: '2027-12-31',
    actCompletionDate: null,
    progress: 50,
    estDays: 1284,
    actDays: 1000000,
    dependsOn: [],
    notes: 'Massive numbers and XSS character escaping checks.',
    subtasks: [
      { id: 's1', name: 'Escaping check 1', status: TaskStatus.ON_HOLD, done: false, effort: 600, progress: 0, type: 'step' as const },
      { id: 's2', name: 'Escaping check 2', status: TaskStatus.ON_HOLD, done: false, effort: 684, progress: 0, type: 'step' as const }
    ],
    guiScreens: [],
    updatedAt: new Date().toISOString(),
    createdAt: '2026-11-04T12:00:00.000Z'
  },
  {
    id: 'TASK-006',
    name: 'Đặng Thị Ngọc Hân — RTL & Stacked Vietnamese Diacritics',
    status: TaskStatus.NOT_STARTED,
    priority: TaskPriority.LOW,
    category: 'Localization',
    module: 'نور الهدى عبد الرحمن',
    moduleType: 'RTL Domain',
    assignee: 'Đặng Thị Ngọc Hân',
    release: 'v2.1.0',
    startDate: '2026-12-01',
    dueDate: '2026-12-15',
    actCompletionDate: null,
    progress: 0,
    estDays: 8,
    actDays: 0,
    dependsOn: [],
    notes: 'Stacked accents and RTL text orientation check.',
    subtasks: [],
    guiScreens: [],
    updatedAt: new Date().toISOString(),
    createdAt: '2026-11-06T14:00:00.000Z'
  },
  {
    id: 'TASK-007',
    name: 'Unassigned task with completely missing optional fields',
    status: TaskStatus.NOT_STARTED,
    priority: TaskPriority.MEDIUM,
    category: '',
    module: '',
    moduleType: '',
    assignee: '',
    release: '',
    startDate: '',
    dueDate: '',
    actCompletionDate: null,
    progress: 0,
    estDays: 0,
    actDays: 0,
    dependsOn: [],
    notes: '',
    subtasks: [],
    guiScreens: [],
    updatedAt: new Date().toISOString(),
    createdAt: '2026-11-07T15:00:00.000Z'
  }
];

export function getWorstCaseProjectState(): ProjectState {
  const base = getDefaultState();
  return {
    ...base,
    name: 'Enterprise Stress Test: Worst-Case Data Benchmark',
    desc: 'Adversarial Edge-Case Scenario with Extreme Text, Characters, and Calculations',
    tasks: WORST_CASE_TASKS as any,
    members: WORST_CASE_MEMBERS as any,
    view: 'tasks'
  };
}

export function getSingleItemProjectState(): ProjectState {
  const base = getDefaultState();
  return {
    ...base,
    name: 'Single Item Boundary Test',
    desc: 'Pluralization & Singular Count Validation',
    tasks: [WORST_CASE_TASKS[1]] as any,
    members: [WORST_CASE_MEMBERS[1]] as any,
    view: 'tasks'
  };
}

export function getEmptyProjectState(): ProjectState {
  const base = getDefaultState();
  return {
    ...base,
    name: 'Zero Items Empty State',
    desc: 'Empty Table & List State Verification',
    tasks: [],
    members: [],
    view: 'tasks'
  };
}
