import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import type { Table, Client } from '@perspective-dev/client';
import type { ViewerConfigUpdate } from '@perspective-dev/viewer';
import { useProject } from '../../store/ProjectContext';
import { THEMES } from '../shared/ThemeGrid';
import {
  getPerspectiveWorker,
  tasksToPerspectiveRows,
  deliveriesToPerspectiveRows,
  defectsToPerspectiveRows,
  PIVOT_PRESETS,
  type VisualCategory,
  type PivotPreset,
} from '../../services/perspectiveService';
import {
  Table2,
  SlidersHorizontal,
  RefreshCw,
  Maximize2,
  Minimize2,
  Sparkles,
  Layers,
  Package,
  Bug,
  Info,
  Zap,
  LayoutGrid,
  PieChart,
  Flame,
  BarChart3,
  Activity,
  Check,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import Button from '../shared/Button';
import clsx from 'clsx';
import { motion, AnimatePresence } from 'motion/react';

type DatasetType = 'tasks' | 'deliveries' | 'defects';

function getCategoryIcon(cat: VisualCategory) {
  switch (cat) {
    case 'treemap':
      return LayoutGrid;
    case 'sunburst':
      return PieChart;
    case 'heatmap':
      return Flame;
    case 'bar':
      return BarChart3;
    case 'scatter':
      return Activity;
    case 'grid':
    default:
      return Table2;
  }
}

function getCategoryColor(cat: VisualCategory) {
  switch (cat) {
    case 'treemap':
      return 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20';
    case 'sunburst':
      return 'text-cyan-500 bg-cyan-500/10 border-cyan-500/20';
    case 'heatmap':
      return 'text-amber-500 bg-amber-500/10 border-amber-500/20';
    case 'bar':
      return 'text-indigo-500 bg-indigo-500/10 border-indigo-500/20';
    case 'scatter':
      return 'text-fuchsia-500 bg-fuchsia-500/10 border-fuchsia-500/20';
    case 'grid':
    default:
      return 'text-blue-500 bg-blue-500/10 border-blue-500/20';
  }
}

export const InteractivePivotStudio: React.FC = () => {
  const { state } = useProject();
  const [activeDataset, setActiveDataset] = useState<DatasetType>('tasks');
  const [activePresetId, setActivePresetId] = useState<string>('tasks_module_treemap');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('all');
  
  const [worker, setWorker] = useState<Client | null>(null);
  const [table, setTable] = useState<Table | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showTips, setShowTips] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<any>(null);
  const presetScrollRef = useRef<HTMLDivElement>(null);

  // Track active preset ref to avoid stale closures during table mount
  const activePresetRef = useRef<PivotPreset>(PIVOT_PRESETS[0]);
  activePresetRef.current = PIVOT_PRESETS.find(p => p.id === activePresetId) || PIVOT_PRESETS[0];

  // Determine dark or light theme for Perspective based on active ProjectPulse theme
  const activeThemeDef = useMemo(() => {
    return THEMES.find(t => t.id === state.theme) || THEMES[0];
  }, [state.theme]);

  const pspTheme = useMemo(() => {
    const id = (state.theme || '').toLowerCase();
    if (id.includes('nord')) return 'Nord';
    if (id.includes('dracula')) return 'Dracula';
    if (id.includes('monokai')) return 'Monokai';
    return activeThemeDef.isDark ? 'Pro Dark' : 'Pro Light';
  }, [state.theme, activeThemeDef]);

  // Synchronize viewer theme attribute
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    viewer.setAttribute('theme', pspTheme);
    viewer.restyle?.();
  }, [pspTheme]);

  // Handle resize notification when fullscreen mode is toggled
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    const timer = setTimeout(() => {
      viewer.notifyResize?.();
    }, 120);
    return () => clearTimeout(timer);
  }, [isFullscreen]);

  // Listen for global toggle-pivot-fullscreen event from PageHeader
  useEffect(() => {
    const handleToggle = () => setIsFullscreen(prev => !prev);
    window.addEventListener('toggle-pivot-fullscreen', handleToggle);
    return () => window.removeEventListener('toggle-pivot-fullscreen', handleToggle);
  }, []);

  // Lock background scroll and handle Escape key in Focus Mode
  useEffect(() => {
    if (!isFullscreen) return;

    const origOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = origOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen]);

  // 1. Initialize Perspective WebAssembly Runtime Worker
  useEffect(() => {
    let isCancelled = false;
    setIsLoading(true);
    setInitError(null);

    getPerspectiveWorker()
      .then(w => {
        if (!isCancelled) {
          setWorker(w);
        }
      })
      .catch(err => {
        console.error('Failed to initialize Perspective Web Worker:', err);
        if (!isCancelled) {
          setInitError(err?.message || 'Failed to load Perspective WebAssembly query engine');
          setIsLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, []);

  // 2. Build or Rebuild the Active Table when dataset or data changes
  useEffect(() => {
    if (!worker) return;

    let isCancelled = false;
    let newTable: Table | null = null;
    setIsLoading(true);

    const loadData = async () => {
      try {
        let rows: Record<string, any>[] = [];
        if (activeDataset === 'tasks') {
          rows = tasksToPerspectiveRows(state.tasks);
        } else if (activeDataset === 'deliveries') {
          rows = deliveriesToPerspectiveRows(state.deliveries);
        } else if (activeDataset === 'defects') {
          rows = defectsToPerspectiveRows(state.defects);
        }

        // Perspective tables can be constructed directly from JSON records
        newTable = await worker.table(rows);

        if (!isCancelled) {
          setTable(prevTable => {
            if (prevTable) {
              prevTable.delete({ lazy: true }).catch(() => {});
            }
            return newTable;
          });
          setIsLoading(false);
        } else {
          newTable.delete({ lazy: true }).catch(() => {});
        }
      } catch (err: any) {
        console.error('Failed to create Perspective Table:', err);
        if (!isCancelled) {
          setInitError(err?.message || 'Error creating columnar data table');
          setIsLoading(false);
        }
      }
    };

    loadData();

    return () => {
      isCancelled = true;
    };
  }, [worker, activeDataset, state.tasks, state.deliveries, state.defects]);

  // 3. Mount table into perspective-viewer and restore the active preset
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !table) return;

    let isCancelled = false;

    const mountTable = async () => {
      try {
        await viewer.load(table);
        if (isCancelled) return;
        const currentPreset = activePresetRef.current;
        if (currentPreset?.config) {
          await viewer.restore(currentPreset.config);
        }
        viewer.setAttribute('theme', pspTheme);
        viewer.notifyResize?.();
      } catch (err) {
        console.error('Failed to load table in Perspective viewer:', err);
      }
    };

    mountTable();

    return () => {
      isCancelled = true;
    };
  }, [table, pspTheme]);

  // Filter presets matching current dataset and visual category filter
  const datasetPresets = useMemo(() => {
    return PIVOT_PRESETS.filter(p => p.dataset === activeDataset);
  }, [activeDataset]);

  const filteredPresets = useMemo(() => {
    if (activeCategoryFilter === 'all') return datasetPresets;
    if (activeCategoryFilter === 'charts') {
      return datasetPresets.filter(p => p.category !== 'grid');
    }
    if (activeCategoryFilter === 'grids') {
      return datasetPresets.filter(p => p.category === 'grid');
    }
    return datasetPresets.filter(p => p.category === activeCategoryFilter);
  }, [datasetPresets, activeCategoryFilter]);

  const handleSelectPreset = useCallback(async (preset: PivotPreset) => {
    setActivePresetId(preset.id);
    const viewer = viewerRef.current;
    if (!viewer) return;

    try {
      await viewer.restore(preset.config);
      viewer.notifyResize?.();
    } catch (err) {
      console.error('Failed to restore preset config:', err);
    }
  }, []);

  const handleDatasetChange = useCallback((newDataset: DatasetType) => {
    setActiveDataset(newDataset);
    setActiveCategoryFilter('all');
    const firstPreset = PIVOT_PRESETS.find(p => p.dataset === newDataset);
    if (firstPreset) {
      setActivePresetId(firstPreset.id);
    }
  }, []);

  const scrollPresets = (direction: 'left' | 'right') => {
    if (!presetScrollRef.current) return;
    const offset = direction === 'left' ? -260 : 260;
    presetScrollRef.current.scrollBy({ left: offset, behavior: 'smooth' });
  };

  const rowCount = useMemo(() => {
    if (activeDataset === 'tasks') return state.tasks?.length || 0;
    if (activeDataset === 'deliveries') return state.deliveries?.length || 0;
    return state.defects?.length || 0;
  }, [activeDataset, state.tasks, state.deliveries, state.defects]);

  const studioContent = (
    <div
      ref={containerRef}
      className={clsx(
        "w-full transition-all duration-200 flex flex-col",
        isFullscreen
          ? "fixed inset-0 z-[100] bg-[var(--color-bg)] p-4 sm:p-6 overflow-hidden overscroll-contain text-[var(--color-text)]"
          : "space-y-4"
      )}
    >
      {/* Studio Header & Cockpit Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-divider)] shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)]">
              <Table2 size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display font-black text-base sm:text-lg tracking-tight text-[var(--color-text)]">
                  Interactive Pivot & Analytics Studio
                </h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-600">
                  <Zap size={10} className="fill-emerald-500" /> WebAssembly 60 FPS
                </span>
                {isFullscreen && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)]">
                    Focus Mode Active
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                Hardware-accelerated WebGL charts, multi-level radial sunbursts, treemaps, and virtual pivot grids.
              </p>
            </div>
          </div>
        </div>

        {/* Global Dataset Selector & Focus Mode Button */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Dataset Tabs */}
          <div className="flex p-1 bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-xl text-xs font-semibold">
            <button
              onClick={() => handleDatasetChange('tasks')}
              className={clsx(
                "px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all duration-150 cursor-pointer",
                activeDataset === 'tasks'
                  ? "bg-[var(--color-surface)] text-[var(--color-primary-hex)] shadow-2xs font-bold"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              )}
            >
              <Layers size={13} />
              <span>Tasks WBS</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-md bg-[var(--color-surface-offset)] opacity-80">
                {state.tasks?.length || 0}
              </span>
            </button>

            <button
              onClick={() => handleDatasetChange('deliveries')}
              className={clsx(
                "px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all duration-150 cursor-pointer",
                activeDataset === 'deliveries'
                  ? "bg-[var(--color-surface)] text-[var(--color-primary-hex)] shadow-2xs font-bold"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              )}
            >
              <Package size={13} />
              <span>Deliveries</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-md bg-[var(--color-surface-offset)] opacity-80">
                {state.deliveries?.length || 0}
              </span>
            </button>

            <button
              onClick={() => handleDatasetChange('defects')}
              className={clsx(
                "px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all duration-150 cursor-pointer",
                activeDataset === 'defects'
                  ? "bg-[var(--color-surface)] text-[var(--color-primary-hex)] shadow-2xs font-bold"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              )}
            >
              <Bug size={13} />
              <span>Defects</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-md bg-[var(--color-surface-offset)] opacity-80">
                {state.defects?.length || 0}
              </span>
            </button>
          </div>

          <button
            onClick={() => setShowTips(!showTips)}
            className="p-2 rounded-xl text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)] border border-transparent hover:border-[var(--color-divider)] transition-colors cursor-pointer"
            title="Toggle user guide tips"
            aria-label="Toggle user guide tips"
          >
            <Info size={16} />
          </button>

          {/* Prominent Focus Mode Button */}
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className={clsx(
              "h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all duration-150 active:scale-95 cursor-pointer shadow-xs border",
              isFullscreen
                ? "bg-[var(--color-primary-hex)] text-white border-[var(--color-primary-hex)] shadow-sm"
                : "bg-[var(--color-surface)] hover:bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)] border-[var(--color-primary-hex)]/40 hover:border-[var(--color-primary-hex)]"
            )}
            title={isFullscreen ? "Exit full-screen focus mode (Esc)" : "Expand to full-screen focus mode (Esc to exit)"}
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            <span>{isFullscreen ? 'Exit Focus Mode' : 'Focus Mode'}</span>
          </button>
        </div>
      </div>

      {/* Explanatory Guide Tip Banner (Dismissible) */}
      <AnimatePresence>
        {showTips && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="p-4 rounded-2xl bg-[var(--color-surface-2)] border border-[var(--color-divider)] text-xs text-[var(--color-text-muted)] flex items-start gap-3">
              <Sparkles size={16} className="text-[var(--color-primary-hex)] shrink-0 mt-0.5" />
              <div className="space-y-1 leading-relaxed">
                <span className="font-bold text-[var(--color-text)]">How to explore visualizations & pivots:</span>
                <p>
                  • <strong>Presets Gallery</strong>: Select from the rich presets below for instant WebGL Treemaps, Radial Sunbursts, Heatmaps, or Virtual Grids.
                </p>
                <p>
                  • <strong>Custom Slice-and-Dice</strong>: Drag column pills into <em>Group By</em> for hierarchical branches, or <em>Split By</em> for cross-tabulation columns.
                </p>
                <p>
                  • <strong>Interactive Charts</strong>: Hover over any slice, tile, or bar to see exact rollups and aggregates computed in real time.
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Beautiful Visual Presets Section */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[var(--color-text-faint)] uppercase tracking-wider flex items-center gap-1.5">
              <SlidersHorizontal size={13} className="text-[var(--color-primary-hex)]" />
              <span>Visual Presets Gallery:</span>
            </span>

            {/* Quick Visual Type Filter */}
            <div className="hidden sm:flex items-center gap-1 ml-2 p-0.5 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-divider)] text-[11px] font-medium">
              {[
                { id: 'all', label: 'All' },
                { id: 'charts', label: '📊 WebGL Charts' },
                { id: 'grids', label: '🗂️ Pivot Grids' },
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => setActiveCategoryFilter(f.id)}
                  className={clsx(
                    "px-2 py-0.5 rounded-md transition-colors cursor-pointer",
                    activeCategoryFilter === f.id
                      ? "bg-[var(--color-surface)] text-[var(--color-primary-hex)] font-bold shadow-2xs"
                      : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Carousel Arrows */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => scrollPresets('left')}
              className="p-1 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)] transition-colors cursor-pointer"
              aria-label="Scroll presets left"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => scrollPresets('right')}
              className="p-1 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)] transition-colors cursor-pointer"
              aria-label="Scroll presets right"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {/* Preset Cards Carousel */}
        <div
          ref={presetScrollRef}
          className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar scroll-fade-x py-1 snap-x scroll-smooth"
        >
          {filteredPresets.map(preset => {
            const isSelected = activePresetId === preset.id;
            const Icon = getCategoryIcon(preset.category);
            const colorClasses = getCategoryColor(preset.category);

            return (
              <button
                key={preset.id}
                onClick={() => handleSelectPreset(preset)}
                className={clsx(
                  "min-w-[210px] sm:min-w-[230px] p-3 rounded-2xl border text-left transition-all duration-200 active:scale-98 cursor-pointer flex flex-col justify-between shrink-0 snap-start relative group",
                  isSelected
                    ? "bg-[var(--color-surface)] border-[var(--color-primary-hex)] shadow-sm ring-1 ring-[var(--color-primary-hex)]/30"
                    : "bg-[var(--color-surface)] hover:bg-[var(--color-surface-2)] border-[var(--color-divider)] hover:border-[var(--color-primary-hex)]/40 shadow-2xs"
                )}
                title={preset.description}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className={clsx("p-1.5 rounded-xl border flex items-center justify-center", colorClasses)}>
                      <Icon size={16} />
                    </div>
                    <span className={clsx(
                      "text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full border",
                      isSelected
                        ? "bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)] border-[var(--color-primary-hex)]/30"
                        : "bg-[var(--color-surface-offset)] text-[var(--color-text-muted)] border-[var(--color-divider)]"
                    )}>
                      {preset.badge}
                    </span>
                  </div>

                  <h4 className={clsx(
                    "text-xs font-bold tracking-tight line-clamp-1",
                    isSelected ? "text-[var(--color-text)]" : "text-[var(--color-text)] group-hover:text-[var(--color-primary-hex)]"
                  )}>
                    {preset.name}
                  </h4>
                  <p className="text-[10px] text-[var(--color-text-muted)] mt-0.5 line-clamp-1">
                    {preset.subtitle}
                  </p>
                </div>

                <div className="mt-2.5 pt-2 border-t border-[var(--color-divider)]/60 flex items-center justify-between text-[10px]">
                  <span className="text-[var(--color-text-faint)] font-mono uppercase">
                    {preset.config.plugin || 'Chart'}
                  </span>
                  {isSelected && (
                    <span className="flex items-center gap-1 text-[var(--color-primary-hex)] font-bold">
                      <Check size={12} /> Active
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Perspective Container */}
      <div
        className={clsx(
          "w-full rounded-2xl sm:rounded-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-lg overflow-hidden relative flex-1 flex flex-col",
          isFullscreen ? "min-h-0" : "h-[620px] sm:h-[720px]"
        )}
      >
        {/* Loading / Error States */}
        {isLoading && (
          <div className="absolute inset-0 z-30 bg-[var(--color-surface)]/85 backdrop-blur-xs flex flex-col items-center justify-center gap-3">
            <div className="w-9 h-9 border-3 border-[var(--color-primary-hex)] border-t-transparent rounded-full animate-spin" />
            <div className="text-center">
              <span className="font-bold text-sm text-[var(--color-text)] block">
                Loading WebAssembly Engine...
              </span>
              <span className="text-xs text-[var(--color-text-muted)] font-mono">
                Compiling columnar table for {rowCount} {activeDataset} records
              </span>
            </div>
          </div>
        )}

        {initError && (
          <div className="absolute inset-0 z-30 bg-[var(--color-surface)] flex flex-col items-center justify-center p-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mb-3">
              <Info size={24} />
            </div>
            <h4 className="font-bold text-base text-[var(--color-text)]">Engine Initialization Error</h4>
            <p className="text-xs text-[var(--color-text-muted)] max-w-md mt-1 mb-4">
              {initError}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.location.reload()}
              className="rounded-xl"
            >
              <RefreshCw size={14} className="mr-1.5" /> Reload Workstation
            </Button>
          </div>
        )}

        {/* Perspective Viewer Web Component */}
        <div className="w-full h-full relative p-1 sm:p-2">
          <perspective-viewer
            ref={viewerRef}
            className="w-full h-full rounded-xl overflow-hidden"
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
            }}
          />
        </div>
      </div>
    </div>
  );

  return isFullscreen && typeof document !== 'undefined'
    ? createPortal(studioContent, document.body)
    : studioContent;
};

export default InteractivePivotStudio;
