import React, { useEffect, useState } from 'react';
import {
  Activity,
  Atom,
  BookMarked,
  Calculator,
  Compass,
  FlaskConical,
  Laptop,
  Microscope,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { DeepLearningTab, DeepLearningWorkspaceState } from '../../types/deepLearning';
import { DEEP_LEARNING_DEVICE_MATRIX } from '../../services/deepLearningEngines';
import {
  loadDeepLearningState,
  mergeDeepLearningStates,
  saveDeepLearningState,
} from '../../services/deepLearningPersistence';
import {
  fetchDeepLearningStateFromFirestore,
  saveDeepLearningStateToFirestore,
} from '../../services/firestore';
import { useAuth } from '../../context/AuthContext';
import { VirtualLabAndSimulationsPanel } from './VirtualLabAndSimulationsPanel';
import { FormulaVisualizationStudio } from './FormulaVisualizationStudio';
import { AudioVideoVoiceStudio } from './AudioVideoVoiceStudio';
import { ResearchAndCitationStudio } from './ResearchAndCitationStudio';

const Interactive3DModelStudio = React.lazy(() => import('./Interactive3DModelStudio').then((m) => ({ default: m.Interactive3DModelStudio })));
const ARLearningStudio = React.lazy(() => import('./ARLearningStudio').then((m) => ({ default: m.ARLearningStudio })));
const EducationalWorldsStudio = React.lazy(() => import('./EducationalWorldsStudio').then((m) => ({ default: m.EducationalWorldsStudio })));

export const DeepLearningStudioHub: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<DeepLearningTab>('models_3d');
  const [deepState, setDeepState] = useState<DeepLearningWorkspaceState>(() =>
    loadDeepLearningState()
  );
  const [showCompatMatrix, setShowCompatMatrix] = useState<boolean>(false);

  // Cloud hydrate when authenticated
  useEffect(() => {
    if (!user?.uid) return;
    let cancelled = false;
    void fetchDeepLearningStateFromFirestore(user.uid)
      .then((cloud) => {
        if (cancelled || !cloud) return;
        const merged = saveDeepLearningState(mergeDeepLearningStates(loadDeepLearningState(), cloud));
        setDeepState(merged);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  const handleUpdateState = (next: DeepLearningWorkspaceState) => {
    setDeepState(next);
    if (user?.uid) {
      void saveDeepLearningStateToFirestore(user.uid, next).catch(() => {});
    }
  };

  const tabs: Array<{ id: DeepLearningTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'models_3d', label: '3D Models', icon: Atom },
    { id: 'ar_experiences', label: 'AR Studio', icon: Sparkles },
    { id: 'educational_worlds', label: '3D Worlds', icon: Compass },
    { id: 'virtual_lab', label: 'Virtual Lab', icon: FlaskConical },
    { id: 'experiments', label: 'Experiments', icon: Microscope },
    { id: 'simulations', label: 'Simulations', icon: Activity },
    { id: 'formulas', label: 'Formula Grapher', icon: Calculator },
    { id: 'media_voice', label: 'Voice, Audio & Video', icon: Volume2 },
    { id: 'research_citations', label: 'Research & Citations', icon: BookMarked },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Studio Banner */}
      <div className="rounded-2xl p-6 sm:p-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="p-2 rounded-xl bg-teal-600 text-white">
                <FlaskConical className="w-4 h-4" />
              </span>
              <span className="font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400 text-[11px]">
                Deep Learning &amp; Interactive Studio
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className="font-medium text-slate-500 dark:text-slate-400">
                3D Models · Virtual Lab · Simulations · Voice &amp; Video · Research
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              Interactive Experiments, 3D Models &amp; Research Lab
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              Explore rule-verifiable STEM laboratories, WebGL 3D assemblies, symbolic formula calculus, speech &amp; chaptered media tools, and attributed scholarly reading.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCompatMatrix((s) => !s)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-500 cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Laptop className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>{showCompatMatrix ? 'Hide Device Compatibility' : 'Device Compatibility'}</span>
          </button>
        </div>

        {/* Declared Device Support Matrix */}
        {showCompatMatrix && (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2 font-semibold">Interactive Module</th>
                  <th className="px-3 py-2 font-semibold">Desktop</th>
                  <th className="px-3 py-2 font-semibold">Tablet</th>
                  <th className="px-3 py-2 font-semibold">Mobile</th>
                  <th className="px-3 py-2 font-semibold">Low-Power Fallback</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {DEEP_LEARNING_DEVICE_MATRIX.map((row) => (
                  <tr key={row.id}>
                    <td className="px-3 py-2 font-semibold text-slate-900 dark:text-white">{row.featureLabel}</td>
                    <td className="px-3 py-2 text-emerald-700 dark:text-emerald-400">{row.desktopSupport}</td>
                    <td className="px-3 py-2 text-emerald-700 dark:text-emerald-400">{row.tabletSupport}</td>
                    <td className="px-3 py-2 text-teal-700 dark:text-teal-400">{row.mobileSupport}</td>
                    <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{row.lowPowerModeFallback}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Primary Studio Tab Navigation */}
        <div
          className="flex items-center gap-1.5 flex-wrap bg-slate-100 dark:bg-slate-800/80 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700"
          role="tablist"
          aria-label="Deep Learning Studio Views"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Studio View */}
      <React.Suspense
        fallback={
          <div className="min-h-[360px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center text-xs font-bold text-slate-500">
            Loading 3D studio engine...
          </div>
        }
      >
        {activeTab === 'models_3d' && <Interactive3DModelStudio />}

        {(activeTab === 'virtual_lab' ||
          activeTab === 'experiments' ||
          activeTab === 'simulations') && (
          <VirtualLabAndSimulationsPanel
            section={activeTab}
            deepState={deepState}
            onUpdateState={handleUpdateState}
          />
        )}

        {activeTab === 'formulas' && <FormulaVisualizationStudio />}

        {activeTab === 'media_voice' && (
          <AudioVideoVoiceStudio deepState={deepState} onUpdateState={handleUpdateState} />
        )}

        {activeTab === 'research_citations' && (
          <ResearchAndCitationStudio deepState={deepState} onUpdateState={handleUpdateState} />
        )}

        {activeTab === 'ar_experiences' && <ARLearningStudio />}

        {activeTab === 'educational_worlds' && <EducationalWorldsStudio />}
      </React.Suspense>
    </div>
  );
};
