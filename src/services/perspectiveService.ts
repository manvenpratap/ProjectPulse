import perspective, { type Client, type Table } from '@perspective-dev/client';
import perspective_viewer, { type ViewerConfigUpdate } from '@perspective-dev/viewer';
import '@perspective-dev/viewer-datagrid';
import '@perspective-dev/viewer-charts';
import '@perspective-dev/viewer/dist/css/themes.css';

import SERVER_WASM from '@perspective-dev/server/dist/wasm/perspective-server.wasm?url';
import CLIENT_WASM from '@perspective-dev/viewer/dist/wasm/perspective-viewer.wasm?url';
import { Task, Delivery, Defect } from '../types';

let workerPromise: Promise<Client> | null = null;
let isInitialized = false;

/**
 * Initializes the Perspective WebAssembly runtime and returns a dedicated Web Worker client.
 */
export async function getPerspectiveWorker(): Promise<Client> {
  if (!isInitialized) {
    await perspective_viewer.init({
      server: fetch(SERVER_WASM),
      viewer: fetch(CLIENT_WASM),
    });
    isInitialized = true;
  }

  if (!workerPromise) {
    workerPromise = perspective.worker();
  }

  return workerPromise;
}

/**
 * Converts ProjectPulse tasks to a structured flat columnar dataset for Perspective.
 */
export function tasksToPerspectiveRows(tasks: Task[] = []): Record<string, any>[] {
  const now = new Date();
  return tasks.map(t => {
    const isOverdue = t.status !== 'Completed' && t.dueDate && new Date(t.dueDate) < now;
    const est = Number(t.estDays) || 0;
    const act = Number(t.actDays) || 0;
    const variance = act > 0 ? act - est : 0;

    return {
      id: t.id,
      name: t.name,
      module: t.module || 'General',
      moduleType: t.moduleType || 'Other',
      category: t.category || 'Standard',
      status: t.status,
      priority: t.priority,
      assignee: t.assignee || 'Unassigned',
      release: t.release || 'Backlog',
      estDays: est,
      actDays: act,
      varianceDays: variance,
      progress: Number(t.progress) || 0,
      subtasksCount: t.subtasks?.length || 0,
      isOverdue: isOverdue ? 'Yes' : 'No',
      startDate: t.startDate ? new Date(t.startDate) : null,
      dueDate: t.dueDate ? new Date(t.dueDate) : null,
      actCompletionDate: t.actCompletionDate ? new Date(t.actCompletionDate) : null,
    };
  });
}

/**
 * Converts ProjectPulse deliveries to flat columnar rows.
 */
export function deliveriesToPerspectiveRows(deliveries: Delivery[] = []): Record<string, any>[] {
  return deliveries.map(d => ({
    id: d.id,
    almId: d.almId || 'N/A',
    name: d.name,
    releaseVersion: d.releaseVersion || 'Unassigned',
    category: d.category || 'Standard',
    module: d.module || 'General',
    moduleType: d.moduleType || 'Other',
    environment: d.environment || 'Production',
    almStatus: d.almStatus || 'New',
    status: d.status,
    signOffStatus: d.signOffStatus || 'Pending',
    smokeTestStatus: d.smokeTestStatus || 'Not Run',
    leadTimeDays: Number(d.leadTimeDays) || 0,
    variance: Number(d.variance) || 0,
    approver: d.approver || 'Unassigned',
    fixedBy: d.fixedBy || 'Unassigned',
    targetDeliveryDate: d.targetDeliveryDate ? new Date(d.targetDeliveryDate) : null,
    actualDeliveryDate: d.actualDeliveryDate ? new Date(d.actualDeliveryDate) : null,
  }));
}

/**
 * Converts ProjectPulse defects to flat columnar rows.
 */
export function defectsToPerspectiveRows(defects: Defect[] = []): Record<string, any>[] {
  return defects.map(d => ({
    id: d.id,
    title: d.title,
    severity: d.severity,
    priority: d.priority,
    status: d.status,
    linkedType: d.linkedType,
    assignee: d.assignee || 'Unassigned',
    reporter: d.reporter || 'Unassigned',
    createdAt: d.createdAt ? new Date(d.createdAt) : null,
  }));
}

export type VisualCategory = 'treemap' | 'sunburst' | 'bar' | 'heatmap' | 'scatter' | 'grid';

export interface PivotPreset {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  dataset: 'tasks' | 'deliveries' | 'defects';
  category: VisualCategory;
  badge: string;
  config: ViewerConfigUpdate;
}

export const PIVOT_PRESETS: PivotPreset[] = [
  // ─── TASKS DATASET PRESETS ────────────────────────────────────────────────
  {
    id: 'tasks_module_treemap',
    name: 'Module Scope Treemap',
    subtitle: 'Interactive Nested Tiles',
    description: 'Hierarchical WebGL treemap illustrating module weight and task effort distribution.',
    dataset: 'tasks',
    category: 'treemap',
    badge: 'WebGL Treemap',
    config: {
      plugin: 'Treemap',
      group_by: ['module', 'name'],
      split_by: [],
      columns: ['estDays', 'progress'],
      aggregates: {
        estDays: 'sum',
        progress: 'avg',
      },
      filter: [],
      sort: [],
    },
  },
  {
    id: 'tasks_architecture_sunburst',
    name: 'Architecture Sunburst',
    subtitle: 'Concentric Radial Rings',
    description: 'Multi-ring radial visualization from Module Type (Server/GUI/Infra) into Module and Status.',
    dataset: 'tasks',
    category: 'sunburst',
    badge: 'Radial Sunburst',
    config: {
      plugin: 'Sunburst',
      group_by: ['moduleType', 'module', 'status'],
      split_by: [],
      columns: ['estDays', 'progress'],
      aggregates: {
        estDays: 'sum',
        progress: 'avg',
      },
      filter: [],
      sort: [],
    },
  },
  {
    id: 'tasks_resource_workload',
    name: 'Team Workload & Effort',
    subtitle: 'Actual vs Estimated Days',
    description: 'Dual-series comparative bar chart visualizing estimated vs actual days consumed per member.',
    dataset: 'tasks',
    category: 'bar',
    badge: 'Dual-Series Bar',
    config: {
      plugin: 'Y Bar',
      group_by: ['assignee'],
      split_by: [],
      columns: ['actDays', 'estDays'],
      aggregates: {
        actDays: 'sum',
        estDays: 'sum',
      },
      sort: [['actDays', 'desc']],
      filter: [],
    },
  },
  {
    id: 'tasks_priority_heatmap',
    name: 'Priority & Risk Heatmap',
    subtitle: 'Severity / Status Density',
    description: '2D color-density heatmap highlighting concentrations of critical and high-priority deliverables.',
    dataset: 'tasks',
    category: 'heatmap',
    badge: '2D Heatmap',
    config: {
      plugin: 'Heatmap',
      group_by: ['priority'],
      split_by: ['status'],
      columns: ['id'],
      aggregates: {
        id: 'count',
      },
      filter: [],
      sort: [],
    },
  },
  {
    id: 'tasks_effort_scatter',
    name: 'Effort vs Progress Scatter',
    subtitle: 'Task Weight vs % Done',
    description: 'Scatter plot correlating task estimated effort against completion percentage with priority splits.',
    dataset: 'tasks',
    category: 'scatter',
    badge: 'X/Y Scatter',
    config: {
      plugin: 'X/Y Scatter',
      group_by: ['name'],
      split_by: ['priority'],
      columns: ['estDays', 'progress'],
      aggregates: {
        estDays: 'sum',
        progress: 'avg',
      },
      filter: [],
      sort: [],
    },
  },
  {
    id: 'tasks_module_matrix',
    name: 'Hierarchical WBS Grid',
    subtitle: 'Multi-Level Pivot Tree',
    description: 'Expandable pivot tree grouped by module & module type, cross-tabulated by status.',
    dataset: 'tasks',
    category: 'grid',
    badge: 'Virtual Grid',
    config: {
      plugin: 'Datagrid',
      group_by: ['module', 'moduleType'],
      split_by: ['status'],
      columns: ['estDays', 'actDays', 'progress'],
      aggregates: {
        estDays: 'sum',
        actDays: 'sum',
        progress: 'avg',
      },
      filter: [],
      sort: [],
    },
  },

  // ─── DELIVERIES DATASET PRESETS ───────────────────────────────────────────
  {
    id: 'deliveries_release_sunburst',
    name: 'Release Environment Sunburst',
    subtitle: 'Version → Environment → Status',
    description: 'Concentric ring breakdown of release versions into deployment environments and delivery stages.',
    dataset: 'deliveries',
    category: 'sunburst',
    badge: 'Radial Sunburst',
    config: {
      plugin: 'Sunburst',
      group_by: ['releaseVersion', 'environment', 'status'],
      split_by: [],
      columns: ['leadTimeDays'],
      aggregates: {
        leadTimeDays: 'sum',
      },
      filter: [],
      sort: [],
    },
  },
  {
    id: 'deliveries_variance_bar',
    name: 'Lead Time & Variance by Release',
    subtitle: 'Average Lead Time vs Delay',
    description: 'Visual bars comparing average lead time and schedule variance across release cycles.',
    dataset: 'deliveries',
    category: 'bar',
    badge: 'Metric Bars',
    config: {
      plugin: 'Y Bar',
      group_by: ['releaseVersion'],
      split_by: [],
      columns: ['leadTimeDays', 'variance'],
      aggregates: {
        leadTimeDays: 'avg',
        variance: 'avg',
      },
      filter: [],
      sort: [],
    },
  },
  {
    id: 'deliveries_env_heatmap',
    name: 'Environment Status Matrix',
    subtitle: 'Deployments by Stage',
    description: 'Cross-tabulation density heatmap analyzing delivery distribution across Staging, QA, and Production.',
    dataset: 'deliveries',
    category: 'heatmap',
    badge: '2D Heatmap',
    config: {
      plugin: 'Heatmap',
      group_by: ['environment'],
      split_by: ['status'],
      columns: ['id'],
      aggregates: {
        id: 'count',
      },
      filter: [],
      sort: [],
    },
  },
  {
    id: 'deliveries_rollup_grid',
    name: 'Delivery Traceability Grid',
    subtitle: 'ALM Status & Sign-off Audit',
    description: 'High-density virtual grid grouping deliveries by target version with sign-off status splits.',
    dataset: 'deliveries',
    category: 'grid',
    badge: 'Virtual Grid',
    config: {
      plugin: 'Datagrid',
      group_by: ['releaseVersion', 'module'],
      split_by: ['signOffStatus'],
      columns: ['leadTimeDays', 'variance', 'id'],
      aggregates: {
        leadTimeDays: 'avg',
        variance: 'avg',
        id: 'count',
      },
      filter: [],
      sort: [],
    },
  },

  // ─── DEFECTS DATASET PRESETS ──────────────────────────────────────────────
  {
    id: 'defects_severity_treemap',
    name: 'Defect Severity Density',
    subtitle: 'Severity → Priority Weight',
    description: 'Nested WebGL treemap illustrating the density of critical defects across priorities and triage states.',
    dataset: 'defects',
    category: 'treemap',
    badge: 'WebGL Treemap',
    config: {
      plugin: 'Treemap',
      group_by: ['severity', 'status'],
      split_by: [],
      columns: ['id'],
      aggregates: {
        id: 'count',
      },
      filter: [],
      sort: [],
    },
  },
  {
    id: 'defects_triage_heatmap',
    name: 'Defect Triage Heatmap',
    subtitle: 'Severity vs Resolution State',
    description: 'Color-density matrix revealing unresolved blockers across defect severities.',
    dataset: 'defects',
    category: 'heatmap',
    badge: '2D Heatmap',
    config: {
      plugin: 'Heatmap',
      group_by: ['severity'],
      split_by: ['status'],
      columns: ['id'],
      aggregates: {
        id: 'count',
      },
      filter: [],
      sort: [],
    },
  },
  {
    id: 'defects_assignee_bar',
    name: 'Engineer Defect Load',
    subtitle: 'Bugs Assigned per Member',
    description: 'Bar chart mapping open defects allocated to each engineer with severity breakdowns.',
    dataset: 'defects',
    category: 'bar',
    badge: 'Distribution Bar',
    config: {
      plugin: 'Y Bar',
      group_by: ['assignee'],
      split_by: ['severity'],
      columns: ['id'],
      aggregates: {
        id: 'count',
      },
      sort: [['id', 'desc']],
      filter: [],
    },
  },
  {
    id: 'defects_status_grid',
    name: 'Quality Triage Grid',
    subtitle: 'Severity & Linked Tasks Pivot',
    description: 'Comprehensive virtual grid grouping defects by assignee, severity, and resolution progress.',
    dataset: 'defects',
    category: 'grid',
    badge: 'Virtual Grid',
    config: {
      plugin: 'Datagrid',
      group_by: ['severity', 'priority'],
      split_by: ['status'],
      columns: ['id'],
      aggregates: {
        id: 'count',
      },
      filter: [],
      sort: [],
    },
  },
];
