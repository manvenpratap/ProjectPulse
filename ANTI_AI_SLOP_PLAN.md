# Anti-AI-Slop & Security Hardening Plan: ProjectPulse 2.0

> **Audit Date:** 2026-12-09  
> **Status:** Executed & Verified  
> **AI-Slop Score:** 8/30 patterns active or regressed (2 Critical, 4 High, 2 Medium)  
> **The 10 Vital States Score:** 8/10 implemented (2 partial: mobile/disabled validation & state sync)  
> **25 Craft Standards Score:** 17/25 compliant (8 gaps in mobile ergonomics, contrast, exit timing, nested buttons, & radii)  
> **20 Security Checks Score:** 11/20 hardened or verified N/A (5 Vulnerable/Partial, 4 needing server/client hardening)  
> **Target Viewports:** Desktop (`1440×900`) & Mobile (`375×812`)  
> **Design Philosophy:** Mission-Critical Engineering Cockpit — Dense, tabular, crisp 1px borders, zero decorative sparkle fluff, and hardened client/server boundaries.

---

## 1. Executive Summary & Design Direction

### 1.1 Brand Identity & Voice
- **Tone:** Technical, authoritative, dense, mission-oriented. Built for Staff Engineers, Engineering Directors, and Release Managers.
- **Voice Guidelines:**
  - Eliminate remaining decorative `Sparkles` icons (`28` occurrences across `13` files) and any generic filler.
  - Reserve icons strictly for functional affordances (chevrons, copy, export, search, filter) or semantic status indicators.

### 1.2 Design Tokens & System Replacements
- **Color & Contrast Discipline:**
  - Preserve `src/index.css` semantic tokens (`--color-surface`, `--color-border`, `--color-divider`, `--color-primary-hex`).
  - Fix low-contrast disabled primary buttons (dark text on muted teal in `Button.tsx` / `SetupView.tsx` / `TaskModal.tsx`) and low-contrast secondary metadata (`Columns 6/9`, `Filtered by search`, `TASK-020` card metadata).
- **Elevation & Blur Discipline:**
  - Remove `backdrop-blur-xl` / `backdrop-blur-md` from non-modal surfaces (`SettingsView.tsx:235`, `TaskGrid.tsx:735,848`, `App.tsx:304`). Reserve blur strictly for modal/drawer backdrops.
  - Replace `shadow-2xl` (`22` occurrences) and `shadow-xl` (`24` occurrences) on cards and dropdowns with crisp 1px borders (`border border-[var(--color-divider)]`) and subtle contact shadows.
- **Concentric Corner Radii (`inner = max(0, outer - padding)`):**
  - Outer View/Modal Containers: `rounded-2xl` (16px) — eliminate `rounded-3xl` (`43` occurrences, e.g., `BoardView.tsx:44`).
  - Content Cards & Workstation Panes: `rounded-xl` (12px).
  - Buttons, Selects & Inputs: `rounded-lg` (8px).
  - Micro-Badges & Filter Pills: `rounded-md` (4px–6px).
- **Motion Timing:**
  - Make modal/drawer exit transitions ~30% faster than entrances (`0.14s` exit vs `0.20s` enter in `Modal.tsx:59-72`).
  - Maintain `tabular-nums` (`90` occurrences) and `prefers-reduced-motion` (`10` occurrences).

---

## 2. Actionable Task Checklist

### Batch 1: Security Hardening (Priority 1 — Critical / High)
- [x] **Task 1.1: Sanitize HTML interpolation in CXO Email Briefing (XSS / HTML Injection)**
  - **Security Check:** #17 (Templates SSTI & HTML Injection)
  - **Location:** `src/components/reports/CxoEmailBriefing.tsx:300-400, 1382`
  - **Problem:** User-editable `execAsk` and project/task strings are interpolated raw into `emailHtml` and rendered via `<div dangerouslySetInnerHTML={{ __html: emailHtml }} />`.
  - **Fix:** Add an `escapeHtml(str)` helper (`&`, `<`, `>`, `"`, `'`) and wrap every interpolated user/project/task/defect string in `emailHtml` before `replace(/\n/g, '<br>')`.
  - **Verification:** Enter `<img src=x onerror=alert(1)>` in `execAsk` / task title and verify it renders as literal escaped text, not executable DOM.

- [x] **Task 1.2: Strip `__proto__`, `constructor`, and `prototype` keys on JSON hydration**
  - **Security Check:** #16 (Prototype Pollution)
  - **Location:** `src/store/ProjectContext.tsx:148-175`, `src/store/AuthContext.tsx:130,141`, `src/utils/projectUtils.ts:190`
  - **Problem:** `JSON.parse()` output from `localStorage` or imports is spread directly into state objects (`{ ...defaultState, ...parsed }`, `{ ...DEFAULT_ROLE_PERMISSIONS, ...JSON.parse(saved) }`).
  - **Fix:** Add a shared `sanitizeParsedJson(obj)` helper that recursively deletes `__proto__`, `constructor`, and `prototype` own properties and use it on all `JSON.parse` hydration boundaries.
  - **Verification:** Unit test parsing `{"__proto__":{"polluted":true}}` and assert `({}).polluted === undefined`.

- [x] **Task 1.3: Replace `Math.random()` ID generation with CSPRNG**
  - **Security Check:** #13 (`Math.random()` Weak IDs & Tokens)
  - **Location:** `src/utils/toast.ts:32`, `src/components/architect/ScaffolderView.tsx:80,195,237,274`
  - **Problem:** Toast IDs and scaffolded module IDs use `Math.random().toString(36)`.
  - **Fix:** Replace with `crypto.randomUUID()` (with `crypto.getRandomValues` fallback).
  - **Verification:** `grep -rn "Math\.random" src/utils/toast.ts src/components/architect/ScaffolderView.tsx` returns 0 matches (only visual chart jitter in `TimelineView.tsx` / `FeatureTimelineChart.tsx` and random theme picker in `Topbar.tsx` remain).

- [x] **Task 1.4: Harden `server.ts` HTTP transport, headers, body limits & `/api/analyze` rate limiting**
  - **Security Checks:** #01, #09, #10, #11
  - **Location:** `server.ts:32-96`
  - **Problem:** `express.json()` has no explicit limit/strict check; `/api/analyze` has no per-IP rate limit or payload size validation; `server.ts` lacks `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Cache-Control: no-store, private` on `/api/*`, and trusts `x-forwarded-proto` unconditionally.
  - **Fix:** Set `express.json({ limit: '1mb', strict: true })`, add security headers middleware (`nosniff`, `SAMEORIGIN`, `no-store` on `/api`), reject conflicting `Content-Length` + `Transfer-Encoding` or override headers (`X-Host`, `X-Original-URL`, `X-Rewrite-URL`) with `400`, validate `state` shape on `/api/analyze`, and add an in-memory sliding-window rate limiter keyed strictly on `req.socket.remoteAddress`.
  - **Verification:** Test `/api/analyze` burst returns `429` regardless of `X-Forwarded-For`, and `X-Original-URL` returns `400`.

### Batch 2: Icon, Elevation & Radius De-Slopping (Priority 1 & 2)
- [x] **Task 2.1: Purge all remaining 28 `Sparkles` icon usages**
  - **Pattern:** #27 (Unnecessary sparkle icons) & #3 (Lucide icons everywhere)
  - **Location:** `AccessManagerModal.tsx:731`, `Topbar.tsx:430`, `ThemeGrid.tsx:1658`, `HelpModal.tsx:178`, `MemberHierarchy.tsx:969`, `CapacityView.tsx:1905`, `FunctionalMatrix.tsx:2390,2427,2517`, `StepTemplates.tsx:142,1246,2330,2559`, `FieldArchitect.tsx:1186`, `InteractivePivotStudio.tsx:438` (plus unused imports in `RegistryView.tsx`, `LogView.tsx`, `CxoEmailBriefing.tsx`).
  - **Fix:** Replace with functional domain icons (`SlidersHorizontal`, `Cpu`, `TrendingUp`, `Zap`, `Layers`, `Wand2` -> `Sliders`) or remove decorative icons entirely.
  - **Verification:** `grep -rn "Sparkles" src/` returns 0 matches.

- [x] **Task 2.2: Remove `backdrop-blur` from cards/menus and replace `shadow-2xl`/`shadow-xl` with 1px borders**
  - **Pattern:** #12 (Shadows on every card) & #20 (Unnecessary liquid glass)
  - **Location:** `src/components/settings/SettingsView.tsx:235`, `src/components/tasks/TaskGrid.tsx:735,848`, `src/App.tsx:304`, plus `shadow-2xl`/`shadow-xl` across non-modal cards.
  - **Fix:** Replace card/dropdown `backdrop-blur-*` with solid `bg-[var(--color-surface)]`, and replace `shadow-2xl`/`shadow-xl` with `border border-[var(--color-divider)]` (keep `shadow-lg` only on active popovers/modals).
  - **Verification:** Inspect Settings, TaskGrid dropdowns, and Overview in dark & light themes.

- [x] **Task 2.3: Consolidate `rounded-3xl` to concentric radius scale**
  - **Pattern:** #7 (Identical corner radii) & Craft Rule #21 (Concentric Border Radius)
  - **Location:** `src/components/tasks/BoardView.tsx:44` (`rounded-3xl` columns -> `rounded-2xl`, cards `rounded-xl`) and remaining `42` `rounded-3xl` usages.
  - **Fix:** Enforce `outer=16px (rounded-2xl) -> card=12px (rounded-xl) -> button/input=8px (rounded-lg) -> badge=6px (rounded-md)`.
  - **Verification:** `grep -rn "rounded-3xl" src/` returns 0 matches on workstation panes/cards.

### Batch 3: Mobile & Desktop Ergonomics, Accessibility & Metric Consistency (Priority 1 & 2)
- [x] **Task 3.1: Fix Mobile Tasks Grid missing view-switcher/filter toolbar & column persistence leak**
  - **Craft Rule:** #20 (Mobile Tables) & #17 (Preserve state cleanly)
  - **Location:** `src/components/tasks/TaskGrid.tsx`, `src/components/tasks/TaskView.tsx`
  - **Problem:** At `375×812`, switching to Tasks Grid hides the `Grid | Board | Timeline` switcher and `Module / Release` filters, and responsive column auto-hiding at `375px` mutates persisted `Columns 4/9` state when returning to `1440px`.
  - **Fix:** Keep the compact view-switcher and filter controls accessible on `<640px` Grid view, and separate responsive mobile column hiding from user-persisted desktop column preferences.
  - **Verification:** Switch `1440px -> 375px -> 1440px` in Tasks Grid; verify `Columns 6/9` is preserved and view-switcher remains accessible at `375px`.

- [x] **Task 3.2: Fix nested `<button>` inside `<button>` on Overview KPI cards & add accessible names**
  - **Craft Rule:** #20 (Accessibility & `:focus-visible`)
  - **Location:** `src/components/dashboard/OverviewView.tsx`, `src/components/tasks/BoardView.tsx`, `src/components/layout/MobileBottomNav.tsx`
  - **Problem:** Overview KPI cards wrap a `<button>` around a child `?` guide `<button>` (invalid interactive nesting). Board column `⋮` buttons lack `aria-label`. `outline-none` appears 254 times without `focus-visible:ring-2` on many inputs/buttons.
  - **Fix:** Convert KPI card outer wrapper to a `div` with a dedicated `aria-label`ed action button or sibling layout so `?` is never nested inside another `<button>`; add `aria-label` to Board column `⋮` triggers; replace bare `outline-none` on interactive controls with `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-hex)]`.
  - **Verification:** Keyboard-tab through Overview, Tasks Board, and Setup; verify 0 nested interactive elements.

- [x] **Task 3.3: Fix Setup & Modal touch targets, disabled button contrast & mobile header truncation**
  - **Craft Rules:** #10 (Fitts's Law `>=44px` mobile touch targets), #14 (Explain disabled buttons & contrast), #19
  - **Location:** `src/components/shared/Button.tsx:35-39`, `src/components/layout/SetupView.tsx`, `src/components/tasks/TaskModal.tsx`, `src/components/layout/Topbar.tsx`
  - **Problem:** Setup buttons ("Upload .xlsx File", "Load Demo Database") render at `36px` height on mobile; disabled primary buttons use dark text on muted teal with low contrast and no inline hint; mobile header crushes project title to `"Proj..."` and drops `"OVERVIEW"` breadcrumb; `"Template .xlsx"` wraps onto 2 lines.
  - **Fix:** Ensure mobile `sm` buttons meet `min-h-[44px]` on `<640px`, improve disabled primary button contrast (`bg-[var(--color-surface-2)] text-[var(--color-text-muted)] border border-[var(--color-border)]`) with an inline `aria-describedby` hint explaining required fields, add `whitespace-nowrap shrink-0` to `"Template .xlsx"`, and give mobile Topbar/Subheader clean responsive truncation.
  - **Verification:** Inspect Setup, Overview, and New Task modal at `375×812`.

- [x] **Task 3.4: Reconcile Health Index & Active RAID metric discrepancy + faster Modal exits**
  - **Craft Rules:** #03 (Shorter exits ~30% faster) & data consistency
  - **Location:** `src/components/reports/ReportView.tsx`, `src/components/layout/Topbar.tsx`, `src/components/shared/Modal.tsx:59-72`
  - **Problem:** Topbar shows `At Risk 59%` while Pulse Reports shows `Health Index: 57%` and `Active RAID 8` (vs `10` in Overview/sidebar). `Modal.tsx` uses symmetrical `0.2s` enter/exit duration.
  - **Fix:** Share a single canonical health/RAID selector from `projectUtils.ts`, and set `Modal.tsx` exit transition to `duration: 0.14` (~30% faster than `0.20s` entrance).
  - **Verification:** Verify Topbar, Overview, and Reports display identical Health % and Active RAID counts.

---

## 3. Verification & Acceptance Criteria
- [x] `npm run lint` (`tsc --noEmit`) and `npm run build` pass with 0 errors.
- [x] `grep -rn "Sparkles" src/` returns 0 matches.
- [x] XSS, Prototype Pollution, CSPRNG, and `server.ts` transport/rate-limit checks verified.
- [x] Desktop (`1440×900`) and Mobile (`375×812`) verified with 0 console errors, 0 horizontal overflow, and intact view-switchers.
