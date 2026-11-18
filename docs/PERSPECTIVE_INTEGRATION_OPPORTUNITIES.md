# Perspective Integration & Opportunity Architecture for ProjectPulse 2.0

> **Target Integration:** [`@perspective-dev/perspective`](https://github.com/perspective-dev/perspective)  
> **Package Ecosystem:** `@perspective-dev/client`, `@perspective-dev/viewer`, `@perspective-dev/viewer-datagrid`, `@perspective-dev/viewer-charts`, `@perspective-dev/react` (v5.9.3)  
> **Local Repository Clone:** `/Volumes/Study/Projects/perspective`  
> **Status:** Dependencies Installed & Verified • Architecture Evaluated

---

## 1. Executive Summary & Technology Overview

**Perspective** (originally engineered by J.P. Morgan and now part of the OpenJS Foundation / FINOS ecosystem) is an open-source, ultra-high-performance streaming data analytics and visualization engine. 

### Core Architectural Pillars
1. **C++ / Rust WebAssembly Query Engine:** Executes columnar aggregations, multi-level pivots, splits, filters, and computed ExprTK expressions in-memory in browser WebAssembly (with support for 64-bit `memory64` and OPFS disk-paging for multi-gigabyte datasets).
2. **True Streaming Reactivity:** Allows incremental updates (`table.update(delta)`) where only changed rows/cells recalculate and re-render without tearing down or reconstructing the DOM.
3. **Hyper-Virtual Data Grid (`@perspective-dev/viewer-datagrid`):** Built on `regular-table`, supporting smooth 60 FPS scrolling through millions of rows with tree-style hierarchy collapses, column reordering, resizing, and inline editing.
4. **Hardware-Accelerated WebGL Visualizations (`@perspective-dev/viewer-charts`):** 15+ high-performance chart types (2D/3D heatmaps, treemaps, sunbursts, scatter plots, candlestick, multi-axis bars) with automatic cross-filtering and drill-down.
5. **Declarative State & Layout Model:** Full support for serialized view states (`restore()` / `save()`) and multi-panel workspaces (`regular-layout`) that persist seamlessly into IndexedDB or `localStorage`.

---

## 2. ProjectPulse 2.0 Context & Architecture Alignment

**ProjectPulse 2.0** is an enterprise-grade, local-first Project Management & Delivery Workstation. It manages large collections of hierarchical entities:
- **Tasks & Subtasks:** WBS hierarchies, effort estimates vs actuals, progress, dependencies, multiple milestone dates, custom fields.
- **Defects & Bug Triage:** Status, severity, priority, assignees, linked tasks/screens, defect lifecycle.
- **Deliveries & Release Governance:** ALM tracking, PDN release packages, component inventories, environments, lead time, variance, rollback plans.
- **RAID Log & Decisions:** Risks, Assumptions, Issues, Dependencies, probabilistic impacts, sign-offs.
- **Field-Level Audit Log (`LogEntry[]`):** Continuous historical diff telemetry capturing who changed what, when, and across which module.
- **Resource Allocation:** Capacity matrices, leaves, skill distributions, load balancing.
- **Bi-Directional Excel Synchronization:** Large workbooks (`.xlsx`) imported and exported via SheetJS/ExcelJS.

While ProjectPulse 2.0 currently features responsive dashboards (Recharts) and custom React tables, **Perspective addresses 8 high-impact opportunities** across performance, analytics depth, and user agency.

---

## 3. High-Impact Opportunities Inventory

| # | Opportunity | Target View / Component | Current Approach | Perspective Enhancement | Impact Level |
|---|-------------|-------------------------|------------------|-------------------------|--------------|
| **1** | **Multi-Dimensional Stakeholder Pivot Studio** | `ReportView.tsx` / Executive Reports | Static Recharts bar/pie charts and pre-aggregated tables | User-configurable drag-and-drop pivot table (Group by Module, Release, Assignee; Split by Priority/Status; Sum of Effort, Avg Variance) | **Transformative** |
| **2** | **High-Scale Audit Log & Telemetry Explorer** | `LogView.tsx` / `QualityGovernanceTab.tsx` | Standard DOM list with manual pagination; sluggish above 1,000 events | 60 FPS virtualized WebAssembly table with instant regex search, date bucketing, and user activity grouping over 100,000+ entries | **High** |
| **3** | **Module Delivery & Release Readiness Matrix** | `ModuleDeliveryMatrix.tsx` | 727 lines of custom TypeScript loops doing imperative 2D cross-tabulation | Declarative 2D WebAssembly pivot with instant toggle between grid, WebGL heatmaps, and treemaps | **High** |
| **4** | **Resource Capacity & Workload Heatmap** | `CapacityView.tsx` | 1,984 lines of custom date math, leave subtraction, and manual cell rendering | Columnar aggregation engine computing daily/weekly member load, variance, and conflict heatmaps in microseconds | **High** |
| **5** | **ALM / PDN Delivery Governance Analytics** | `DeliveriesView.tsx` | Tabular listing and manual status badge filtering | Interactive cycle time scatter plots, lead time distributions, and environment rollups with custom computed expressions | **Medium-High** |
| **6** | **Streaming "What-If" Scenario Simulator** | `WhatIfSandbox.tsx` | Full state cloning and synchronous UI blocking | Incremental Web Worker delta updates (`table.update()`) showing instantaneous parameter curves without main-thread latency | **Medium-High** |
| **7** | **Pre-Import Excel Data Lab & Health Profiler** | `excelService.ts` / Import Modal | Blind import or raw parsing before committing to global state | Instant exploratory data profiling (null checks, distribution graphs, anomaly detection) for dropped `.xlsx` files | **High** |
| **8** | **Cross-Entity Correlated Query Engine** | Global Search / Unified Dashboard | Disjointed queries across separate store arrays | In-memory relational joins across Tasks, Defects, Deliveries, and RAID items in a single Web Worker client | **Medium-High** |

---

## 4. Deep-Dive Analysis of Top Opportunities

### Opportunity 1: Multi-Dimensional Stakeholder Pivot Studio
* **Current State:** `src/config/viewHelpData.ts` (lines 195, 206) explicitly describes ProjectPulse Reports as featuring a *"Multi-Dimensional Pivot: Dynamic data grouping by Module, Release Version, Assignee, Priority, or Status."* However, `ReportView.tsx` currently only contains predetermined bar charts and fixed tables.
* **Perspective Fit:** Introducing a dedicated **"Interactive Pivot Studio"** tab in `ReportView.tsx`.
* **User Agency:** Stakeholders, PMOs, and Steering Committees can freely drag and drop:
  - **Row Pivots (Group By):** `[Release Version, Module, Assignee]`
  - **Column Pivots (Split By):** `[Status]`
  - **Aggregates:** `Sum(Estimated Days)`, `Sum(Actual Days)`, `Avg(Progress)`, `Count(Tasks)`
  - **Calculated Columns:** ExprTK expressions such as `"Variance Days" = "Actual Days" - "Estimated Days"`
* **Export:** One-click serialized view configuration or export directly to CSV / Arrow / Excel.

### Opportunity 2: High-Scale Audit Log & Telemetry Explorer
* **Current State:** The ProjectPulse state maintains `log: LogEntry[]`. In active delivery teams, the audit log quickly scales to tens of thousands of records. Rendering large logs in standard React DOM trees creates noticeable layout thrashing and high garbage collection overhead.
* **Perspective Fit:** Backing `LogView.tsx` with a lightweight Web Worker `perspective.table()`.
* **Capability:** Instantaneous text search across `action`, `taskName`, `field`, `oldVal`, `newVal`, and `assignee`, with zero UI stutter, instant time-bucketing (by day, week, month), and filter cascades.

### Opportunity 3: 2D Module Delivery Matrix & WebGL Treemaps
* **Current State:** `ModuleDeliveryMatrix.tsx` spends 700+ lines extracting unique modules, sorting domains, and calculating nested task maturity levels (L1–L4) and defect overlays.
* **Perspective Fit:** Perspective natively provides 2-dimensional pivot grids and WebGL Treemap visualizations. A user can toggle from the traditional grid to a hierarchical treemap visualizing module risk density (size = Total Effort, color = Defect Count or Health Score).

### Opportunity 4: Pre-Import Excel Data Lab & Health Profiler
* **Current State:** When a user drops a large `.xlsx` file into ProjectPulse, SheetJS converts sheets into JSON objects that immediately merge into the central state. If the spreadsheet has structural anomalies, duplicate task IDs, or broken dates, diagnosing the issue requires post-import manual inspection.
* **Perspective Fit:** Loading the parsed SheetJS worksheet into a temporary in-memory Perspective table. Users get an instant interactive profiling preview: column histograms, missing value percentages, and categorical breakdowns before finalizing the import.

---

## 5. Technical Architecture & Integration Blueprint

### A. Bundling & WebAssembly Assets (Vite)
Perspective requires two WebAssembly binaries (`perspective-server.wasm` and `perspective-viewer.wasm`). With Vite, these are loaded natively via URL imports without extra Rollup plugins:

```typescript
// src/services/perspectiveService.ts
import perspective from '@perspective-dev/client';
import perspective_viewer from '@perspective-dev/viewer';
import '@perspective-dev/viewer-datagrid';
import '@perspective-dev/viewer-charts';

// Theme styles
import '@perspective-dev/viewer/dist/css/themes.css';

// Vite URL imports for WASM binaries
import SERVER_WASM from '@perspective-dev/server/dist/wasm/perspective-server.wasm?url';
import CLIENT_WASM from '@perspective-dev/viewer/dist/wasm/perspective-viewer.wasm?url';

let initialized = false;
let workerInstance: any = null;

export async function initPerspective() {
  if (!initialized) {
    await perspective_viewer.init({
      server: fetch(SERVER_WASM),
      viewer: fetch(CLIENT_WASM),
    });
    initialized = true;
  }
  if (!workerInstance) {
    workerInstance = await perspective.worker();
  }
  return workerInstance;
}
```

### B. Theme Synchronization with ProjectPulse's 20 Themes
Perspective provides built-in theme stylesheets matching ProjectPulse themes:
- ProjectPulse `nord` ➔ Perspective `nord.css`
- ProjectPulse `dracula` ➔ Perspective `dracula.css`
- ProjectPulse `monokai` ➔ Perspective `monokai.css`
- ProjectPulse `dark` / `obsidian` / `midnight` ➔ Perspective `pro-dark.css`
- ProjectPulse `light` / `clean` ➔ Perspective `pro-light.css`

Themes can be synced reactively by dispatching `viewer.setTheme(...)` or applying the matching class name when `state.theme` changes.

### C. Declarative React Component Wrapper
```tsx
import React, { useEffect, useState, useRef } from 'react';
import { PerspectiveViewer } from '@perspective-dev/react';
import { initPerspective } from '../../services/perspectiveService';
import { useProject } from '../../store/ProjectContext';

export const PulsePivotStudio: React.FC = () => {
  const { state } = useProject();
  const [table, setTable] = useState<any>(null);

  useEffect(() => {
    let activeTable: any = null;
    initPerspective().then(async (worker) => {
      // Transform ProjectPulse tasks into columnar dataset
      const data = state.tasks.map(t => ({
        id: t.id,
        name: t.name,
        module: t.module || 'Unassigned',
        moduleType: t.moduleType || 'Other',
        status: t.status,
        priority: t.priority,
        assignee: t.assignee || 'Unassigned',
        release: t.release || 'Backlog',
        estDays: t.estDays || 0,
        actDays: t.actDays || 0,
        progress: t.progress || 0,
        startDate: t.startDate,
        dueDate: t.dueDate,
      }));

      activeTable = await worker.table(data);
      setTable(activeTable);
    });

    return () => {
      if (activeTable) {
        activeTable.delete({ lazy: true });
      }
    };
  }, [state.tasks]);

  if (!table) return <div className="p-8 text-center text-muted">Initializing WebAssembly Engine...</div>;

  return (
    <div className="h-full w-full rounded-2xl overflow-hidden border border-[var(--color-divider)]">
      <PerspectiveViewer
        client={table}
        config={{
          group_by: ['module', 'release'],
          split_by: ['status'],
          aggregates: { estDays: 'sum', actDays: 'sum', progress: 'avg' },
          plugin: 'Datagrid',
        }}
      />
    </div>
  );
};
```

---

## 6. Implementation Roadmap

1. **Phase 1: Foundation (Done):**
   - Perspective repo cloned at `/Volumes/Study/Projects/perspective`.
   - Packages installed (`@perspective-dev/client`, `@perspective-dev/viewer`, `@perspective-dev/viewer-datagrid`, `@perspective-dev/viewer-charts`, `@perspective-dev/react`).
   - Clean build and type checks verified.
2. **Phase 2: Interactive Pivot Studio:**
   - Integrate `PulsePivotStudio` into `ReportView.tsx` as a new sub-tab alongside "Audit Scorecard" and "Executive Summary".
3. **Phase 3: Telemetry & Audit Stream:**
   - Add Perspective-backed log viewer for rapid filtering of `LogEntry[]`.
4. **Phase 4: Excel Pre-Import Profiler:**
   - Add instant data profiling in the Excel drop/import modal.

---
*Maintained under ProjectPulse 2.0 Architectural Standards.*
