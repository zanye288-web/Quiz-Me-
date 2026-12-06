import React, { useState, useEffect } from 'react';
import { Calculator, BookOpen } from 'lucide-react';
import { soundFx } from '../utils/audio';
import { AdvancedCalculatorPanel, type CalculatorSkin } from './AdvancedCalculatorPanel';
import { AdvancedDictionaryPanel } from './AdvancedDictionaryPanel';

export type { CalculatorSkin };

interface StudyToolsWidgetProps {
  calculatorEnabled?: boolean;
  dictionaryEnabled?: boolean;
  onInsertValue?: (val: string) => void;
  defaultSubject?: string;
}

const SKIN_STORAGE_KEY = 'quizme_study_tools_skin_v1';

export const StudyToolsWidget: React.FC<StudyToolsWidgetProps> = ({
  calculatorEnabled = true,
  dictionaryEnabled = true,
  onInsertValue,
  defaultSubject,
}) => {
  const [activeTool, setActiveTool] = useState<'none' | 'calculator' | 'dictionary'>('none');
  const [skin, setSkin] = useState<CalculatorSkin>(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem(SKIN_STORAGE_KEY);
        if (saved === 'obsidian' || saved === 'solar' || saved === 'cyber') {
          return saved;
        }
      }
    } catch {
      // ignore storage errors
    }
    return 'obsidian';
  });

  useEffect(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SKIN_STORAGE_KEY, skin);
      }
    } catch {
      // ignore storage errors
    }
  }, [skin]);

  if (!calculatorEnabled && !dictionaryEnabled) return null;

  return (
    <div className="w-full sm:w-auto min-w-0">
      {/* Compact Toolbar Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        {calculatorEnabled && (
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setActiveTool((prev) => (prev === 'calculator' ? 'none' : 'calculator'));
            }}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] flex-1 sm:flex-initial ${
              activeTool === 'calculator'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
            }`}
          >
            <Calculator className="w-3.5 h-3.5 shrink-0" />
            <span>Scientific &amp; Graphing Calc</span>
          </button>
        )}

        {dictionaryEnabled && (
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setActiveTool((prev) => (prev === 'dictionary' ? 'none' : 'dictionary'));
            }}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] flex-1 sm:flex-initial ${
              activeTool === 'dictionary'
                ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Academic Dictionary</span>
          </button>
        )}
      </div>

      {/* Advanced Scientific, Graphing & Solver Calculator */}
      {activeTool === 'calculator' && calculatorEnabled && (
        <div className="mt-3 w-full max-w-2xl">
          <AdvancedCalculatorPanel
            skin={skin}
            onSkinChange={setSkin}
            onInsertValue={onInsertValue}
            onClose={() => setActiveTool('none')}
          />
        </div>
      )}

      {/* Advanced Academic Dictionary & Lexicon */}
      {activeTool === 'dictionary' && dictionaryEnabled && (
        <div className="mt-3 w-full max-w-2xl">
          <AdvancedDictionaryPanel
            skin={skin}
            onSkinChange={setSkin}
            defaultSubject={defaultSubject}
            onClose={() => setActiveTool('none')}
          />
        </div>
      )}
    </div>
  );
};
