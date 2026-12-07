import React, { useState, useEffect, useMemo } from 'react';
import {
  GraduationCap,
  Globe,
  BookOpen,
  Sparkles,
  Check,
  X,
  Compass,
  Calculator,
  Award,
  Layers,
} from 'lucide-react';
import type {
  AcademicProfile,
  AcademicStage,
  AcademicSubLevelId,
} from '../types/academicProfile';
import {
  ACADEMIC_STAGE_CATALOG,
  COUNTRY_OPTIONS,
  CURRICULUM_OPTIONS,
  EXAM_SYSTEM_OPTIONS,
  SUBJECT_SPECIALIZATIONS,
} from '../data/academicCatalog';
import {
  buildAcademicCalibrationProfile,
  createDefaultAcademicProfile,
} from '../utils/academicCalibration';
import { soundFx } from '../utils/audioEngine';
import { QuizMeIcon } from './icons/QuizMeIcons';

interface AcademicProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  mandatory?: boolean;
  currentProfile: AcademicProfile | null;
  onSaveProfile: (profile: AcademicProfile) => void;
}

export const AcademicProfileModal: React.FC<AcademicProfileModalProps> = ({
  isOpen,
  onClose,
  mandatory = false,
  currentProfile,
  onSaveProfile,
}) => {
  const initial = useMemo(
    () => currentProfile || createDefaultAcademicProfile(),
    [currentProfile]
  );

  const [stage, setStage] = useState<AcademicStage>(initial.stage);
  const [subLevelId, setSubLevelId] = useState<AcademicSubLevelId>(initial.subLevel);
  const [country, setCountry] = useState<string>(initial.country);
  const [curriculum, setCurriculum] = useState<string>(initial.curriculum);
  const [examSystem, setExamSystem] = useState<string>(initial.examSystem);
  const [preferredSubject, setPreferredSubject] = useState<string>(
    initial.preferredSubjects?.[0] || 'General'
  );

  useEffect(() => {
    if (isOpen && currentProfile) {
      setStage(currentProfile.stage);
      setSubLevelId(currentProfile.subLevel);
      setCountry(currentProfile.country);
      setCurriculum(currentProfile.curriculum);
      setExamSystem(currentProfile.examSystem);
      setPreferredSubject(currentProfile.preferredSubjects?.[0] || 'General');
    }
  }, [isOpen, currentProfile]);

  const activeStageMeta = useMemo(
    () =>
      ACADEMIC_STAGE_CATALOG.find((s) => s.id === stage) ||
      ACADEMIC_STAGE_CATALOG[2],
    [stage]
  );

  const handleStageSelect = (nextStage: AcademicStage) => {
    soundFx.playSelect();
    setStage(nextStage);
    const stageMeta = ACADEMIC_STAGE_CATALOG.find((s) => s.id === nextStage);
    if (stageMeta && stageMeta.subLevels.length > 0) {
      const stillValid = stageMeta.subLevels.some((sl) => sl.id === subLevelId);
      if (!stillValid) {
        setSubLevelId(stageMeta.subLevels[0].id);
      }
    }
  };

  const selectedSubLevelMeta = useMemo(
    () =>
      activeStageMeta.subLevels.find((sl) => sl.id === subLevelId) ||
      activeStageMeta.subLevels[0],
    [activeStageMeta, subLevelId]
  );

  const draftProfile: AcademicProfile = useMemo(
    () => ({
      stage,
      subLevel: selectedSubLevelMeta.id,
      subLevelLabel: selectedSubLevelMeta.label,
      country: country.trim() || 'International / Global',
      curriculum: curriculum.trim() || 'General International Standards',
      examSystem: examSystem.trim() || 'General School Assessment',
      preferredSubjects: preferredSubject ? [preferredSubject] : ['General'],
      isConfigured: true,
      updatedAt: new Date().toISOString(),
    }),
    [stage, selectedSubLevelMeta, country, curriculum, examSystem, preferredSubject]
  );

  const calibrationPreview = useMemo(
    () => buildAcademicCalibrationProfile(draftProfile, 'Intermediate'),
    [draftProfile]
  );

  if (!isOpen) return null;

  const handleSave = () => {
    soundFx.playComplete();
    onSaveProfile(draftProfile);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="academic-profile-modal-title"
      onClick={() => {
        if (!mandatory) onClose();
      }}
    >
      <div
        className="w-full max-w-4xl max-h-[90dvh] overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-4 sm:px-7 py-4 bg-slate-900 dark:bg-slate-950 text-white flex items-center justify-between gap-3 sm:gap-4 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white border border-indigo-400/30 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="academic-profile-modal-title"
                  className="text-base sm:text-lg font-extrabold tracking-tight"
                >
                  Academic Level &amp; Curriculum Calibration
                </h2>
                {mandatory && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[10px] font-bold uppercase tracking-wider">
                    Required
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 truncate">
                Calibrates AI vocabulary, explanation depth, math rigor, analogies, and exam standards to your exact level.
              </p>
            </div>
          </div>

          {!mandatory && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onClose();
              }}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
              aria-label="Close Academic Profile Setup"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-7 space-y-6">
          {/* 1. Educational Stage */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-indigo-500" />
                <span>1. Select Educational Stage</span>
              </label>
              <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                Changeable anytime in Settings or Topbar
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {ACADEMIC_STAGE_CATALOG.map((item) => {
                const isSelected = stage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleStageSelect(item.id)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 ring-2 ring-indigo-500/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-indigo-300 dark:hover:border-indigo-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <QuizMeIcon name={item.icon} className="w-5 h-5" />
                      {isSelected && (
                        <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-black text-slate-900 dark:text-white leading-tight">
                        {item.label}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                        {item.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Exact Sub-Level */}
          <div className="space-y-2.5">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
              2. Select Exact Year / Class / Program ({activeStageMeta.label})
            </label>
            <div className="flex flex-wrap gap-2">
              {activeStageMeta.subLevels.map((sl) => {
                const isPicked = selectedSubLevelMeta.id === sl.id;
                return (
                  <button
                    key={sl.id}
                    type="button"
                    onClick={() => {
                      soundFx.playSelect();
                      setSubLevelId(sl.id);
                    }}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                      isPicked
                        ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                    }`}
                    title={sl.ageRange}
                  >
                    {sl.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Independent Country, Curriculum & Exam System */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-emerald-500" />
                <span>Country / Region</span>
              </label>
              <select
                value={country}
                onChange={(e) => {
                  soundFx.playSelect();
                  setCountry(e.target.value);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {COUNTRY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-amber-500" />
                <span>Curriculum Standard</span>
              </label>
              <select
                value={curriculum}
                onChange={(e) => {
                  soundFx.playSelect();
                  setCurriculum(e.target.value);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {CURRICULUM_OPTIONS.map((cur) => (
                  <option key={cur.id} value={cur.label}>
                    {cur.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-rose-500" />
                <span>Examination System</span>
              </label>
              <select
                value={examSystem}
                onChange={(e) => {
                  soundFx.playSelect();
                  setExamSystem(e.target.value);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {EXAM_SYSTEM_OPTIONS.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 4. Primary Subject Focus */}
          <div className="space-y-2">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Primary Subject Focus (Optional)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {SUBJECT_SPECIALIZATIONS.map((subj) => {
                const isActive = preferredSubject === subj.id;
                return (
                  <button
                    key={subj.id}
                    type="button"
                    onClick={() => {
                      soundFx.playSelect();
                      setPreferredSubject(subj.id);
                    }}
                    className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                      isActive
                        ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-400'
                    }`}
                  >
                    <span>{subj.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Calibration Preview Card */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-indigo-200/80 dark:border-indigo-800/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-black text-indigo-700 dark:text-indigo-300">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>
                  Live AI Calibration: {draftProfile.country} · {draftProfile.curriculum} · {draftProfile.subLevelLabel}
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-black uppercase">
                {activeStageMeta.label}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-[11px]">
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <span className="font-black text-slate-500 dark:text-slate-400 block uppercase text-[10px]">
                  Vocabulary &amp; Sentences
                </span>
                <span className="text-slate-800 dark:text-slate-200 font-medium leading-snug">
                  {calibrationPreview.vocabularyTier}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <span className="font-black text-slate-500 dark:text-slate-400 block uppercase text-[10px] flex items-center gap-1">
                  <Calculator className="w-3 h-3 text-indigo-500" />
                  <span>Mathematical Rigor</span>
                </span>
                <span className="text-slate-800 dark:text-slate-200 font-medium leading-snug">
                  {calibrationPreview.mathematicalRigor}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <span className="font-black text-slate-500 dark:text-slate-400 block uppercase text-[10px] flex items-center gap-1">
                  <Compass className="w-3 h-3 text-emerald-500" />
                  <span>Assessment Standard</span>
                </span>
                <span className="text-slate-800 dark:text-slate-200 font-medium leading-snug">
                  {calibrationPreview.assessmentStandard}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 sm:px-7 py-3.5 sm:py-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
            Active Profile:{' '}
            <strong className="text-slate-800 dark:text-slate-100">
              {draftProfile.subLevelLabel} · {draftProfile.curriculum} · {draftProfile.examSystem}
            </strong>
          </div>
          <div className="flex items-center gap-2.5 ml-auto">
            {!mandatory && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onClose();
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              onClick={handleSave}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-xs sm:text-sm font-black shadow-md shadow-indigo-600/20 transition-all cursor-pointer flex items-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>Save Academic Calibration</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
