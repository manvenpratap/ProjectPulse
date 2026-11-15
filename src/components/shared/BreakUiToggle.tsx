import React, { useState, useEffect } from 'react';
import { useProject } from '../../store/ProjectContext';
import { 
  getWorstCaseProjectState, 
  getSingleItemProjectState, 
  getEmptyProjectState 
} from '../../test/worstCaseFixture';
import clsx from 'clsx';

export type DatasetMode = 'demo' | 'worst' | 'single' | 'empty';

export const BreakUiToggle: React.FC = () => {
  const { loadSample, updateProject } = useProject();
  const [mode, setMode] = useState<DatasetMode>('demo');

  // Check URL query param on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const dataParam = params.get('data') as DatasetMode | null;
    if (dataParam && ['demo', 'worst', 'single', 'empty'].includes(dataParam)) {
      setMode(dataParam);
      applyDataset(dataParam);
    }
  }, []);

  const applyDataset = async (targetMode: DatasetMode) => {
    setMode(targetMode);
    
    // Update URL param without refreshing
    const url = new URL(window.location.href);
    if (targetMode === 'demo') {
      url.searchParams.delete('data');
    } else {
      url.searchParams.set('data', targetMode);
    }
    window.history.replaceState({}, '', url.toString());

    if (targetMode === 'demo') {
      await loadSample('web');
    } else if (targetMode === 'worst') {
      updateProject(getWorstCaseProjectState());
    } else if (targetMode === 'single') {
      updateProject(getSingleItemProjectState());
    } else if (targetMode === 'empty') {
      updateProject(getEmptyProjectState());
    }
  };

  return (
    <aside 
      aria-label="Dev-only break-ui dataset switcher"
      data-testid="break-ui-toggle"
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 flex items-center p-1 rounded-full bg-slate-900/90 text-white shadow-2xl border border-slate-700/60 backdrop-blur-md text-[11px] font-sans select-none pointer-events-auto"
    >
      <span className="px-2 font-mono text-[9px] uppercase tracking-wider text-slate-400 font-bold border-r border-slate-700 mr-0.5">
        Data:
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => applyDataset('demo')}
          className={clsx(
            "px-2.5 py-0.5 rounded-full transition-all cursor-pointer font-medium text-xs",
            mode === 'demo'
              ? "bg-white text-slate-950 font-bold shadow-xs"
              : "text-slate-300 hover:text-white hover:bg-slate-800/60"
          )}
        >
          Demo
        </button>
        <button
          type="button"
          onClick={() => applyDataset('worst')}
          className={clsx(
            "px-2.5 py-0.5 rounded-full transition-all cursor-pointer font-medium text-xs",
            mode === 'worst'
              ? "bg-rose-500 text-white font-bold shadow-xs"
              : "text-slate-300 hover:text-white hover:bg-slate-800/60"
          )}
        >
          Worst Case
        </button>
        <button
          type="button"
          onClick={() => applyDataset('single')}
          className={clsx(
            "px-2.5 py-0.5 rounded-full transition-all cursor-pointer font-medium text-xs",
            mode === 'single'
              ? "bg-amber-500 text-slate-950 font-bold shadow-xs"
              : "text-slate-300 hover:text-white hover:bg-slate-800/60"
          )}
        >
          1 Item
        </button>
        <button
          type="button"
          onClick={() => applyDataset('empty')}
          className={clsx(
            "px-2.5 py-0.5 rounded-full transition-all cursor-pointer font-medium text-xs",
            mode === 'empty'
              ? "bg-slate-700 text-white font-bold shadow-xs"
              : "text-slate-300 hover:text-white hover:bg-slate-800/60"
          )}
        >
          Empty
        </button>
      </div>
    </aside>
  );
};
