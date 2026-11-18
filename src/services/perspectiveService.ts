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

export type PivotPresetId = 
  | 'module_status_matrix'
  | 'release_readiness'
  | 'resource_allocation'
  | 'variance_analysis'
  | 'priority_heatmap';

export interface PivotPreset {
  id: PivotPresetId;
  name: string;
  description: string;
  dataset: 'tasks' | 'deliveries' | 'defects';
  config: ViewerConfigUpdate;
}

export const PIVOT_PRESETS: PivotPreset[] = [
  {
    id: 'module_status_matrix',
    name: 'Module WBS & Status Matrix',
    description: 'Hierarchical breakdown of tasks grouped by module & module type, split by status with total effort.',
    dataset: 'tasks',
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
    },
  },
  {
    id: 'release_readiness',
    name: 'Release Readiness Rollup',
    description: 'Progress and scope distribution grouped across target release versions.',
    dataset: 'tasks',
    config: {
      plugin: 'Datagrid',
      group_by: ['release', 'module'],
      split_by: ['status'],
      columns: ['estDays', 'progress', 'id'],
      aggregates: {
        estDays: 'sum',
        progress: 'avg',
        id: 'count',
      },
      sort: [['release', 'asc']],
    },
  },
  {
    id: 'resource_allocation',
    name: 'Resource Workload & Effort (Chart)',
    description: 'Estimated vs actual days consumed per team member shown as interactive bar charts.',
    dataset: 'tasks',
    config: {
      plugin: 'Y Bar',
      group_by: ['assignee'],
      columns: ['actDays', 'estDays'],
      aggregates: {
        actDays: 'sum',
        estDays: 'sum',
      },
      sort: [['actDays', 'desc']],
    },
  },
  {
    id: 'variance_analysis',
    name: 'Effort Variance & Slippage',
    description: 'Modules with highest variance between actual and estimated days.',
    dataset: 'tasks',
    config: {
      plugin: 'Datagrid',
      group_by: ['module', 'name'],
      columns: ['varianceDays', 'actDays', 'estDays', 'progress'],
      aggregates: {
        varianceDays: 'sum',
        actDays: 'sum',
        estDays: 'sum',
        progress: 'avg',
      },
      sort: [['varianceDays', 'desc']],
    },
  },
  {
    id: 'priority_heatmap',
    name: 'Priority vs Status Heatmap',
    description: 'Cross-tabulation density heatmap showing where critical and high-priority tasks sit.',
    dataset: 'tasks',
    config: {
      plugin: 'Heatmap',
      group_by: ['priority'],
      split_by: ['status'],
      columns: ['id'],
      aggregates: {
        id: 'count',
      },
    },
  },
];
