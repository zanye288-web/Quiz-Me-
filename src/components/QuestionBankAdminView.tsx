import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Brain,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  Download,
  Edit3,
  FileCheck2,
  Filter,
  GitBranch,
  History,
  Layers,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
  XCircle,
  HardDriveDownload,
} from 'lucide-react';
import type { DifficultyType, Question, QuizResponse } from '../types/quiz';
import { startOfflineDownload } from '../utils/downloadManager';
import type {
  QuestionBankAnalyticsSummary,
  QuestionBankFormatType,
  QuestionBankItem,
  QuestionBankJob,
  QuestionBankSettings,
  QuestionBankStatus,
  QuestionBankVersion,
  QuestionVariationRequest,
} from '../types/questionBank';
import {
  assembleIntelligentQuizFromBank,
  createQuestionBankEntry,
  downloadQuestionBankBackup,
  executeBulkQuestionBankAction,
  fetchQuestionBankSummary,
  fetchQuestionTreeAndHistory,
  generateQuestionVariation,
  listQuestionBankJobs,
  listQuestionBankQuestions,
  restoreQuestionBankBackup,
  restoreQuestionBankVersion,
  revalidateQuestionBankItem,
  triggerContinuousGenerationJob,
  updateQuestionBankEntry,
  updateQuestionBankSettings,
} from '../services/questionBankClient';
import { soundFx } from '../utils/audio';

interface QuestionBankAdminViewProps {
  onLaunchQuiz?: (quiz: QuizResponse) => void;
}

type AdminSubTab = 'overview' | 'repository' | 'generation' | 'settings';

const FORMAT_LABELS: Record<QuestionBankFormatType, string> = {
  multiple_choice: 'Multiple Choice',
  true_false: 'True / False',
  fill_in_blank: 'Fill in Blank',
  short_answer: 'Short Answer',
  matching: 'Matching',
  scenario: 'Scenario Case',
  reasoning: 'Reasoning / App',
  open_explanation: 'Open Explanation',
  code_media_challenge: 'Code / Media',
};

const DIFFICULTY_OPTIONS: DifficultyType[] = [
  'Beginner',
  'Easy',
  'Intermediate',
  'Advanced',
  'Expert',
  'Master',
];

const STATUS_BADGE_MAP: Record<QuestionBankStatus, string> = {
  verified: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  pending_review: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  flagged: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  rejected: 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
  archived: 'bg-stone-100 text-stone-600 border-stone-300 dark:bg-neutral-900 dark:text-neutral-400 dark:border-neutral-700',
};

export const QuestionBankAdminView: React.FC<QuestionBankAdminViewProps> = ({ onLaunchQuiz }) => {
  const [activeSubTab, setActiveSubTab] = useState<AdminSubTab>('overview');
  const [summary, setSummary] = useState<QuestionBankAnalyticsSummary | null>(null);
  const [questions, setQuestions] = useState<QuestionBankItem[]>([]);
  const [totalQuestions, setTotalQuestions] = useState<number>(0);
  const [jobs, setJobs] = useState<QuestionBankJob[]>([]);
  const [loadingSummary, setLoadingSummary] = useState<boolean>(true);
  const [loadingQuestions, setLoadingQuestions] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Repository filters & pagination
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterSubject, setFilterSubject] = useState('All');
  const [filterTopic, setFilterTopic] = useState('All');
  const [filterDifficulty, setFilterDifficulty] = useState('All');
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterFormat, setFilterFormat] = useState('All');
  const [filterVariation, setFilterVariation] = useState('All');
  const [sortBy, setSortBy] = useState<'recent' | 'most_used' | 'least_used' | 'validation_score'>('recent');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 15;

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Create Question Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    question: '',
    questionType: 'multiple_choice' as QuestionBankFormatType,
    optionsText: '',
    correctAnswer: '',
    explanation: '',
    subject: 'Biology',
    topic: 'Cellular Energetics',
    subtopic: '',
    category: 'STEM',
    difficulty: 'Intermediate' as DifficultyType,
    learningObjectivesText: '',
    sourceReference: 'Administrator Curated Bank',
    hint: '',
    status: 'verified' as QuestionBankStatus,
    runValidation: true,
  });
  const [createBusy, setCreateBusy] = useState(false);

  // Inspector / AI Variation / Tree Drawer
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [inspectedTree, setInspectedTree] = useState<{
    item: QuestionBankItem;
    parent: QuestionBankItem | null;
    family: QuestionBankItem[];
    versions: QuestionBankVersion[];
  } | null>(null);
  const [loadingInspector, setLoadingInspector] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'edit' | 'variations' | 'validation' | 'tree'>('variations');

  // Edit state inside inspector
  const [editDraft, setEditDraft] = useState<{
    question: string;
    questionType: QuestionBankFormatType;
    optionsText: string;
    correctAnswer: string;
    explanation: string;
    subject: string;
    topic: string;
    subtopic: string;
    difficulty: DifficultyType;
    hint: string;
    status: QuestionBankStatus;
    changeSummary: string;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // AI Variation Studio state
  const [varCategory, setVarCategory] = useState<QuestionVariationRequest['transformationCategory']>('rewording');
  const [varRewordStyle, setVarRewordStyle] = useState<NonNullable<QuestionVariationRequest['rewordStyle']>>('scenario_shift');
  const [varTargetFormat, setVarTargetFormat] = useState<QuestionBankFormatType>('scenario');
  const [varTargetDifficulty, setVarTargetDifficulty] =
    useState<NonNullable<QuestionVariationRequest['targetDifficulty']>>('Advanced');
  const [varCustomContext, setVarCustomContext] = useState('');
  const [generatingVariation, setGeneratingVariation] = useState(false);
  const [latestGeneratedVariation, setLatestGeneratedVariation] = useState<QuestionBankItem | null>(null);
  const [validatingItem, setValidatingItem] = useState(false);

  // Generation Queue Form
  const [jobForm, setJobForm] = useState({
    jobType: 'batch_generate' as 'batch_generate' | 'fill_gaps' | 'batch_validate',
    subject: 'Computer Science',
    topic: 'Algorithms & Complexity',
    difficulty: 'Intermediate' as DifficultyType,
    requestedCount: 4,
    curriculumReference: '',
  });
  const [submittingJob, setSubmittingJob] = useState(false);

  // Smart Quiz Assembler Quick Launcher
  const [assembleSubject, setAssembleSubject] = useState('All');
  const [assembleCount, setAssembleCount] = useState(6);
  const [assemblingQuiz, setAssemblingQuiz] = useState(false);

  // Settings form state
  const [settingsDraft, setSettingsDraft] = useState<QuestionBankSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadSummaryAndJobs = useCallback(async (forceRefresh = false) => {
    try {
      const [sumData, jobList] = await Promise.all([
        fetchQuestionBankSummary(forceRefresh),
        listQuestionBankJobs(20),
      ]);
      setSummary(sumData);
      setSettingsDraft(sumData.settings);
      setJobs(jobList);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load Question Bank summary.');
    } finally {
      setLoadingSummary(false);
    }
  }, [showToast]);

  const loadQuestions = useCallback(async () => {
    setLoadingQuestions(true);
    try {
      const res = await listQuestionBankQuestions({
        search: debouncedSearch || undefined,
        subject: filterSubject,
        topic: filterTopic,
        difficulty: filterDifficulty,
        status: filterStatus,
        questionType: filterFormat,
        variationType: filterVariation,
        sortBy,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      setQuestions(res.items);
      setTotalQuestions(res.total);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load repository questions.');
    } finally {
      setLoadingQuestions(false);
    }
  }, [
    debouncedSearch,
    filterSubject,
    filterTopic,
    filterDifficulty,
    filterStatus,
    filterFormat,
    filterVariation,
    sortBy,
    page,
    showToast,
  ]);

  useEffect(() => {
    void loadSummaryAndJobs(false);
  }, [loadSummaryAndJobs]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  // Auto-poll jobs while any job is queued or running
  useEffect(() => {
    const hasActiveJob = jobs.some((j) => j.status === 'queued' || j.status === 'running');
    if (!hasActiveJob) return;
    const interval = setInterval(() => {
      void loadSummaryAndJobs(true);
      void loadQuestions();
    }, 2500);
    return () => clearInterval(interval);
  }, [jobs, loadSummaryAndJobs, loadQuestions]);

  const openInspector = useCallback(async (id: string, defaultTab: typeof drawerTab = 'variations') => {
    setInspectedId(id);
    setDrawerTab(defaultTab);
    setLatestGeneratedVariation(null);
    setLoadingInspector(true);
    try {
      const tree = await fetchQuestionTreeAndHistory(id);
      setInspectedTree(tree);
      setEditDraft({
        question: tree.item.question,
        questionType: tree.item.questionType,
        optionsText: (tree.item.options || []).join('\n'),
        correctAnswer: tree.item.correctAnswer,
        explanation: tree.item.explanation,
        subject: tree.item.subject,
        topic: tree.item.topic,
        subtopic: tree.item.subtopic || '',
        difficulty: tree.item.difficulty,
        hint: tree.item.hint || '',
        status: tree.item.status,
        changeSummary: 'Administrator refinement',
      });
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not inspect question details.');
      setInspectedId(null);
    } finally {
      setLoadingInspector(false);
    }
  }, [showToast]);

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.question.trim() || !createForm.correctAnswer.trim()) {
      showToast('error', 'Question stem and correct answer are required.');
      return;
    }
    setCreateBusy(true);
    try {
      const options = createForm.optionsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const learningObjectives = createForm.learningObjectivesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const created = await createQuestionBankEntry({
        question: createForm.question.trim(),
        questionType: createForm.questionType,
        options: options.length > 0 ? options : null,
        correctAnswer: createForm.correctAnswer.trim(),
        explanation: createForm.explanation.trim() || 'Verified administrator explanation.',
        subject: createForm.subject.trim() || 'General',
        topic: createForm.topic.trim() || 'Core Concepts',
        subtopic: createForm.subtopic.trim() || null,
        category: createForm.category.trim() || 'STEM',
        difficulty: createForm.difficulty,
        learningObjectives,
        sourceReference: createForm.sourceReference.trim() || 'Manual Entry',
        hint: createForm.hint.trim() || null,
        status: createForm.status,
        runValidation: createForm.runValidation,
      });
      soundFx.playComplete();
      setIsCreateOpen(false);
      setCreateForm((prev) => ({
        ...prev,
        question: '',
        optionsText: '',
        correctAnswer: '',
        explanation: '',
        hint: '',
      }));
      showToast('success', `Saved "${created.subject} · ${created.topic}" (${created.status.replace('_', ' ')}).`);
      await Promise.all([loadSummaryAndJobs(true), loadQuestions()]);
    } catch (err) {
      soundFx.playIncorrect();
      showToast('error', err instanceof Error ? err.message : 'Failed to create question.');
    } finally {
      setCreateBusy(false);
    }
  };

  const handleBulkAction = async (action: 'approve' | 'reject' | 'archive' | 'restore' | 'delete' | 'validate') => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await executeBulkQuestionBankAction(selectedIds, action);
      soundFx.playComplete();
      setSelectedIds([]);
      showToast(
        'success',
        action === 'delete'
          ? `Deleted ${res.deletedCount} questions.`
          : `Updated ${res.updatedCount} questions (${action}).`
      );
      await Promise.all([loadSummaryAndJobs(true), loadQuestions()]);
    } catch (err) {
      soundFx.playIncorrect();
      showToast('error', err instanceof Error ? err.message : 'Bulk action failed.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleSaveInspectorEdit = async () => {
    if (!inspectedTree || !editDraft) return;
    setSavingEdit(true);
    try {
      const options = editDraft.optionsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await updateQuestionBankEntry(inspectedTree.item.id, {
        question: editDraft.question.trim(),
        questionType: editDraft.questionType,
        options: options.length > 0 ? options : null,
        correctAnswer: editDraft.correctAnswer.trim(),
        explanation: editDraft.explanation.trim(),
        subject: editDraft.subject.trim(),
        topic: editDraft.topic.trim(),
        subtopic: editDraft.subtopic.trim() || null,
        difficulty: editDraft.difficulty,
        hint: editDraft.hint.trim() || null,
        status: editDraft.status,
        changeSummary: editDraft.changeSummary.trim() || 'Administrator update',
      });
      soundFx.playComplete();
      showToast('success', `Saved v${updated.version} snapshot.`);
      await openInspector(updated.id, drawerTab);
      await Promise.all([loadSummaryAndJobs(true), loadQuestions()]);
    } catch (err) {
      soundFx.playIncorrect();
      showToast('error', err instanceof Error ? err.message : 'Failed to update question.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleGenerateVariation = async () => {
    if (!inspectedTree) return;
    setGeneratingVariation(true);
    try {
      const payload: QuestionVariationRequest = {
        transformationCategory: varCategory,
        rewordStyle: varCategory === 'rewording' ? varRewordStyle : undefined,
        targetFormat: varCategory === 'format' ? varTargetFormat : undefined,
        targetDifficulty: varCategory === 'difficulty' ? varTargetDifficulty : undefined,
        customContext: varCustomContext.trim() || undefined,
      };
      const variation = await generateQuestionVariation(inspectedTree.item.id, payload);
      setLatestGeneratedVariation(variation);
      soundFx.playComplete();
      showToast(
        'success',
        `Generated ${variation.variationType.replace('_', ' ')} variation (${variation.status.replace('_', ' ')}) while preserving parent!`
      );
      await openInspector(inspectedTree.item.id, 'variations');
      await Promise.all([loadSummaryAndJobs(true), loadQuestions()]);
    } catch (err) {
      soundFx.playIncorrect();
      showToast('error', err instanceof Error ? err.message : 'Could not generate AI variation.');
    } finally {
      setGeneratingVariation(false);
    }
  };

  const handleRevalidateItem = async (id: string) => {
    setValidatingItem(true);
    try {
      const updated = await revalidateQuestionBankItem(id);
      soundFx.playComplete();
      showToast(
        updated.validationStatus === 'passed' ? 'success' : 'error',
        `Validation score: ${updated.validationScore}/100 (${updated.validationStatus}).`
      );
      await openInspector(id, 'validation');
      await Promise.all([loadSummaryAndJobs(true), loadQuestions()]);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Validation failed.');
    } finally {
      setValidatingItem(false);
    }
  };

  const handleRestoreVersion = async (questionId: string, versionId: string) => {
    try {
      const restored = await restoreQuestionBankVersion(questionId, versionId);
      soundFx.playComplete();
      showToast('success', `Restored question to v${restored.version}.`);
      await openInspector(restored.id, 'tree');
      await Promise.all([loadSummaryAndJobs(true), loadQuestions()]);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Version restore failed.');
    }
  };

  const handleLaunchSmartQuiz = async (subjectOverride?: string) => {
    if (!onLaunchQuiz) return;
    setAssemblingQuiz(true);
    try {
      const subj = subjectOverride ?? (assembleSubject === 'All' ? undefined : assembleSubject);
      const result = await assembleIntelligentQuizFromBank({
        subject: subj,
        questionCount: assembleCount,
        difficulty: 'Mixed',
        progressDifficulty: true,
        allowAiTopUp: true,
      });
      soundFx.playComplete();
      showToast(
        'success',
        `Assembled ${result.quiz.questions.length} questions (${result.rotationMode} rotation, ${result.reusedFromBankCount} reused).`
      );
      onLaunchQuiz(result.quiz);
    } catch (err) {
      soundFx.playIncorrect();
      showToast('error', err instanceof Error ? err.message : 'Could not assemble smart quiz.');
    } finally {
      setAssemblingQuiz(false);
    }
  };

  const handleTriggerJob = async (override?: Partial<typeof jobForm>) => {
    const payload = { ...jobForm, ...override };
    setSubmittingJob(true);
    try {
      const job = await triggerContinuousGenerationJob({
        jobType: payload.jobType,
        subject: payload.subject.trim() || undefined,
        topic: payload.topic.trim() || undefined,
        difficulty: payload.difficulty,
        requestedCount: payload.requestedCount,
        curriculumReference: payload.curriculumReference.trim() || undefined,
      });
      soundFx.playComplete();
      showToast('success', `Queued ${job.jobType.replace('_', ' ')} job (${job.requestedCount} items).`);
      setActiveSubTab('generation');
      await loadSummaryAndJobs(true);
    } catch (err) {
      soundFx.playIncorrect();
      showToast('error', err instanceof Error ? err.message : 'Failed to enqueue job.');
    } finally {
      setSubmittingJob(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!settingsDraft) return;
    setSavingSettings(true);
    try {
      const updated = await updateQuestionBankSettings(settingsDraft);
      setSettingsDraft(updated);
      soundFx.playComplete();
      showToast('success', 'Rotation & validation rules updated.');
      await loadSummaryAndJobs(true);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleExportBackup = async () => {
    try {
      const backup = await downloadQuestionBankBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `quizme-question-bank-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('success', 'Downloaded Question Bank JSON backup.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Backup export failed.');
    }
  };

  const handleImportBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await restoreQuestionBankBackup(parsed);
      soundFx.playComplete();
      showToast('success', `Restored ${res.restoredCount} items (${res.skippedCount} skipped as duplicates).`);
      await Promise.all([loadSummaryAndJobs(true), loadQuestions()]);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Invalid backup JSON file.');
    } finally {
      if (backupInputRef.current) backupInputRef.current.value = '';
    }
  };

  const allOnPageSelected = useMemo(
    () => questions.length > 0 && questions.every((q) => selectedIds.includes(q.id)),
    [questions, selectedIds]
  );

  const toggleSelectAllOnPage = () => {
    if (allOnPageSelected) {
      const pageSet = new Set(questions.map((q) => q.id));
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...questions.map((q) => q.id)])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const totalPages = Math.max(1, Math.ceil(totalQuestions / PAGE_SIZE));

  return (
    <div className="max-w-7xl mx-auto py-2 space-y-5 pb-12">
      {/* Header Bar */}
      <div className="ds-card rounded-3xl p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <Database className="w-3.5 h-3.5" />
              <span>Centralized Intelligent Question Ecosystem</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              Question Bank, AI Variation Studio &amp; Verification Engine
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
              Permanent PostgreSQL repository with canonical duplicate prevention, SM-2 spaced rotation, AI transformations, independent auditor verification, and full immutable version history.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onLaunchQuiz && (
              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <select
                  aria-label="Smart Quiz Subject"
                  value={assembleSubject}
                  onChange={(e) => setAssembleSubject(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-700 dark:text-slate-200 px-2 py-1 focus:outline-none"
                >
                  <option value="All">All Subjects</option>
                  {(summary?.subjects || []).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Question Count"
                  value={assembleCount}
                  onChange={(e) => setAssembleCount(Number(e.target.value))}
                  className="bg-transparent text-xs font-bold text-slate-700 dark:text-slate-200 px-1.5 py-1 focus:outline-none tabular-nums"
                >
                  {[5, 6, 8, 10, 15].map((n) => (
                    <option key={n} value={n}>
                      {n} Qs
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={assemblingQuiz}
                  onClick={() => void handleLaunchSmartQuiz()}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {assemblingQuiz ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  <span>Launch Smart Quiz</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setIsCreateOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Create Question</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.playSelect();
                if (questions.length === 0) {
                  showToast('error', 'No loaded questions available to save offline yet.');
                  return;
                }
                const mapped: Question[] = questions.map((item, idx) => ({
                  id: idx + 1,
                  type: (item.questionType as Question['type']) || 'multiple_choice',
                  question: item.question,
                  options: item.options || undefined,
                  correct_answer: item.correctAnswer,
                  explanation: item.explanation,
                  subject: item.subject,
                  topic: item.topic,
                  difficulty: (item.difficulty as DifficultyType) || 'Intermediate',
                  hint: item.hint || undefined,
                  gamified_feedback: {
                    success_quote: 'Verified bank mastery!',
                    hint: item.hint || item.topic,
                  },
                }));
                void startOfflineDownload({
                  sourceId: `qbank_${filterSubject || 'all'}_${questions.length}`,
                  kind: 'question_bank',
                  title: `Question Bank (${filterSubject === 'All' || !filterSubject ? 'All Subjects' : filterSubject})`,
                  subtitle: `${mapped.length} verified questions cached offline`,
                  includeAnswers: true,
                  includeExplanations: true,
                  questionBankItems: mapped,
                }).then((res) => {
                  showToast(
                    'success',
                    res.duplicate
                      ? 'This Question Bank snapshot is already saved offline.'
                      : `Saved ${mapped.length} questions offline for anytime practice.`
                  );
                });
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-indigo-400 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              title="Save current Question Bank snapshot for offline practice"
            >
              <HardDriveDownload className="w-3.5 h-3.5" />
              <span>Save Offline</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                void Promise.all([loadSummaryAndJobs(true), loadQuestions()]);
              }}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-indigo-400 cursor-pointer"
              title="Refresh repository"
            >
              <RefreshCw className={`w-4 h-4 ${loadingQuestions ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Sub-Navigation */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {(
            [
              { id: 'overview', label: 'Overview & Diagnostics', icon: Brain },
              { id: 'repository', label: `Repository (${summary?.totalQuestions ?? totalQuestions})`, icon: Layers },
              {
                id: 'generation',
                label: `Continuous AI Queue (${jobs.filter((j) => j.status === 'queued' || j.status === 'running').length} active)`,
                icon: Sparkles,
              },
              { id: 'settings', label: 'Rotation Rules & Backup', icon: Sliders },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activeSubTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setActiveSubTab(id);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {notice && (
        <div
          className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs font-semibold ${
            notice.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            <span>{notice.text}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SUBTAB 1: OVERVIEW & DIAGNOSTICS */}
      {activeSubTab === 'overview' && (
        <div className="space-y-5">
          {loadingSummary && !summary ? (
            <div className="p-12 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center gap-3 text-xs font-bold text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
              <span>Analyzing PostgreSQL Question Bank telemetry...</span>
            </div>
          ) : summary ? (
            <>
              {/* Metrics Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                {[
                  { label: 'Total Stored', val: summary.totalQuestions, tone: 'text-slate-900 dark:text-white' },
                  { label: 'Verified Ready', val: summary.verifiedQuestions, tone: 'text-emerald-600 dark:text-emerald-400' },
                  { label: 'Pending Review', val: summary.pendingQuestions, tone: 'text-amber-600 dark:text-amber-400' },
                  { label: 'Flagged Audit', val: summary.flaggedQuestions, tone: 'text-rose-600 dark:text-rose-400' },
                  { label: 'Approved Vars', val: summary.approvedVariations, tone: 'text-indigo-600 dark:text-indigo-400' },
                  { label: 'Audit Failures', val: summary.validationFailures, tone: 'text-rose-600 dark:text-rose-400' },
                  { label: 'Subjects', val: summary.subjectsCount, tone: 'text-cyan-600 dark:text-cyan-400' },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="ds-card p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
                  >
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{m.label}</div>
                    <div className={`text-2xl font-black tabular-nums mt-0.5 ${m.tone}`}>{m.val}</div>
                  </div>
                ))}
              </div>

              {/* Coverage Gaps & Duplicate Pairs */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Knowledge Coverage Gaps */}
                <div className="ds-card rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">
                        Knowledge Gaps &amp; Underrepresented Topics
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Topics below recommended verified depth — trigger targeted AI generation in one click
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={submittingJob}
                      onClick={() => void handleTriggerJob({ jobType: 'fill_gaps', requestedCount: 5 })}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-extrabold cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      Fill All Gaps
                    </button>
                  </div>

                  {summary.topicCoverageGaps.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      All active topics meet target verified question coverage.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {summary.topicCoverageGaps.map((gap) => (
                        <div
                          key={`${gap.subject}:${gap.topic}`}
                          className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {gap.subject} · {gap.topic}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {gap.verifiedCount}/{gap.recommendedTarget} verified ({gap.pendingCount} pending) · Deficit {gap.deficit}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={submittingJob}
                            onClick={() =>
                              void handleTriggerJob({
                                jobType: 'batch_generate',
                                subject: gap.subject,
                                topic: gap.topic,
                                requestedCount: Math.min(8, Math.max(2, gap.deficit)),
                              })
                            }
                            className="px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold hover:bg-indigo-100 cursor-pointer shrink-0"
                          >
                            + Generate {Math.min(8, Math.max(2, gap.deficit))}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Duplicate Candidate Pairs */}
                <div className="ds-card rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3.5">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      Duplicate &amp; Near-Duplicate Detection
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Canonical hash &amp; Jaccard token similarity check across active questions
                    </p>
                  </div>

                  {summary.duplicatePairs.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      No duplicate or high-overlap question pairs detected.
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                      {summary.duplicatePairs.map((pair) => (
                        <div
                          key={`${pair.questionAId}-${pair.questionBId}`}
                          className="p-3 rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/50 dark:bg-amber-950/20 space-y-2"
                        >
                          <div className="flex items-center justify-between text-[11px] font-extrabold text-amber-800 dark:text-amber-300">
                            <span>{pair.subject}</span>
                            <span className="tabular-nums">
                              {Math.round(pair.similarityScore * 100)}% overlap {pair.exactMatch ? '(Exact)' : ''}
                            </span>
                          </div>
                          <div className="text-xs text-slate-700 dark:text-slate-200 line-clamp-2">
                            <strong>A:</strong> {pair.questionAText}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                            <strong>B:</strong> {pair.questionBText}
                          </div>
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => void openInspector(pair.questionBId, 'edit')}
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer"
                            >
                              Inspect B
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void executeBulkQuestionBankAction([pair.questionBId], 'archive').then(() => {
                                  showToast('success', 'Archived duplicate candidate B.');
                                  void Promise.all([loadSummaryAndJobs(true), loadQuestions()]);
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Archive B
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Most Used vs Least Used Diagnostics */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="ds-card rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">Most-Used Questions</h3>
                  <div className="space-y-2">
                    {summary.mostUsedQuestions.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => void openInspector(q.id, 'variations')}
                        className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 text-left flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{q.question}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {q.subject} · {q.topic} · {q.difficulty}
                          </div>
                        </div>
                        <span className="text-xs font-mono font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums shrink-0">
                          {q.usageCount}x
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="ds-card rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">Underused / Fresh Rotation Pool</h3>
                  <div className="space-y-2">
                    {summary.leastUsedQuestions.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => void openInspector(q.id, 'variations')}
                        className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-emerald-400 text-left flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{q.question}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {q.subject} · {q.topic} · {q.difficulty}
                          </div>
                        </div>
                        <span className="text-xs font-mono font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                          {q.usageCount}x
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* SUBTAB 2: REPOSITORY & BULK CURATION */}
      {activeSubTab === 'repository' && (
        <div className="space-y-4">
          {/* Search & Multi-Facet Filter Bar */}
          <div className="ds-card rounded-3xl p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
            <div className="flex flex-col md:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search question stems, topics, subjects, or explanations..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by Subject"
                  value={filterSubject}
                  onChange={(e) => {
                    setFilterSubject(e.target.value);
                    setPage(0);
                  }}
                  className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                >
                  <option value="All">All Subjects</option>
                  {(summary?.subjects || []).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Status"
                  value={filterStatus}
                  onChange={(e) => {
                    setFilterStatus(e.target.value);
                    setPage(0);
                  }}
                  className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                >
                  <option value="All">All Statuses</option>
                  <option value="verified">Verified</option>
                  <option value="pending_review">Pending Review</option>
                  <option value="flagged">Flagged</option>
                  <option value="rejected">Rejected</option>
                  <option value="archived">Archived</option>
                </select>

                <select
                  aria-label="Filter by Difficulty"
                  value={filterDifficulty}
                  onChange={(e) => {
                    setFilterDifficulty(e.target.value);
                    setPage(0);
                  }}
                  className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                >
                  <option value="All">All Difficulties</option>
                  {DIFFICULTY_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Format"
                  value={filterFormat}
                  onChange={(e) => {
                    setFilterFormat(e.target.value);
                    setPage(0);
                  }}
                  className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                >
                  <option value="All">All Formats</option>
                  {(Object.keys(FORMAT_LABELS) as QuestionBankFormatType[]).map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {FORMAT_LABELS[fmt]}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Sort Order"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as typeof sortBy);
                    setPage(0);
                  }}
                  className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                >
                  <option value="recent">Sort: Most Recent</option>
                  <option value="most_used">Sort: Most Used</option>
                  <option value="least_used">Sort: Least Used</option>
                  <option value="validation_score">Sort: Validation Score</option>
                </select>
              </div>
            </div>

            {/* Bulk Selection Action Bar */}
            {selectedIds.length > 0 && (
              <div className="p-2.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-indigo-800 dark:text-indigo-200">
                  {selectedIds.length} selected
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkAction('approve')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkAction('validate')}
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    Run Auditor
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkAction('reject')}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkAction('archive')}
                    className="px-2.5 py-1 rounded-lg bg-slate-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    Archive
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkAction('delete')}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Repository List */}
          <div className="ds-card rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allOnPageSelected}
                  onChange={toggleSelectAllOnPage}
                  className="rounded border-slate-300"
                />
                <span>Select page ({questions.length} shown of {totalQuestions})</span>
              </label>
              <span className="tabular-nums">
                Page {page + 1} of {totalPages}
              </span>
            </div>

            {loadingQuestions ? (
              <div className="p-10 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
                <span>Querying Question Bank...</span>
              </div>
            ) : questions.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  No questions match your current filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setFilterSubject('All');
                    setFilterTopic('All');
                    setFilterDifficulty('All');
                    setFilterStatus('All');
                    setFilterFormat('All');
                    setFilterVariation('All');
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {questions.map((item) => {
                  const checked = selectedIds.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className="p-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelectOne(item.id)}
                          aria-label={`Select question ${item.id}`}
                          className="mt-1 rounded border-slate-300 cursor-pointer"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                            <span
                              className={`px-2 py-0.5 rounded-md border ${STATUS_BADGE_MAP[item.status]}`}
                            >
                              {item.status.replace('_', ' ')}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {item.subject} · {item.topic}
                            </span>
                            <span className="text-indigo-600 dark:text-indigo-400">
                              {FORMAT_LABELS[item.questionType] || item.questionType}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-600 dark:text-slate-300">{item.difficulty}</span>
                            {item.variationType !== 'original' && (
                              <span className="px-1.5 py-0.5 rounded bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300">
                                {item.variationType.replace('_', ' ')}
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                            {item.question}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            <span>Answer: <strong className="text-slate-700 dark:text-slate-200">{item.correctAnswer}</strong></span>
                            <span>Audit: <strong>{item.validationScore}/100</strong></span>
                            <span>Used: <strong>{item.usageCount}x</strong></span>
                            <span>v{item.version}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => void openInspector(item.id, 'variations')}
                          className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 cursor-pointer flex items-center gap-1.5"
                        >
                          <Wand2 className="w-3.5 h-3.5" />
                          <span>Variations &amp; Audit</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <span className="text-xs font-bold text-slate-500 tabular-nums">
                Showing {questions.length} of {totalQuestions} questions
              </span>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: CONTINUOUS AI GENERATION QUEUE */}
      {activeSubTab === 'generation' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 ds-card rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Continuous AI Synthesis &amp; Audit Pipeline
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Generated items are verified by deterministic checks + independent Gemini auditor before entering the review or verified pool.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Pipeline Job Mode
                </label>
                <select
                  value={jobForm.jobType}
                  onChange={(e) => setJobForm((p) => ({ ...p, jobType: e.target.value as any }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                >
                  <option value="batch_generate">Targeted AI Question Generation</option>
                  <option value="fill_gaps">Auto-Fill Underrepresented Topic Gaps</option>
                  <option value="batch_validate">Re-Audit Pending &amp; Flagged Items</option>
                </select>
              </div>

              {jobForm.jobType === 'batch_generate' && (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Subject
                      </label>
                      <input
                        type="text"
                        value={jobForm.subject}
                        onChange={(e) => setJobForm((p) => ({ ...p, subject: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Topic
                      </label>
                      <input
                        type="text"
                        value={jobForm.topic}
                        onChange={(e) => setJobForm((p) => ({ ...p, topic: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Curriculum Reference (optional)
                    </label>
                    <input
                      type="text"
                      value={jobForm.curriculumReference}
                      onChange={(e) => setJobForm((p) => ({ ...p, curriculumReference: e.target.value }))}
                      placeholder="e.g., AP CS A Unit 10 / WAEC Physics Section B"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Difficulty Target
                  </label>
                  <select
                    value={jobForm.difficulty}
                    onChange={(e) => setJobForm((p) => ({ ...p, difficulty: e.target.value as DifficultyType }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                  >
                    {DIFFICULTY_OPTIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Batch Size (1-20)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={jobForm.requestedCount}
                    onChange={(e) =>
                      setJobForm((p) => ({ ...p, requestedCount: Math.max(1, Math.min(20, Number(e.target.value) || 4)) }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={submittingJob}
                onClick={() => void handleTriggerJob()}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {submittingJob ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>Enqueue Background AI Job</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 ds-card rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">Background Job History &amp; Live Queue</h3>
              <button
                type="button"
                onClick={() => void loadSummaryAndJobs(true)}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 cursor-pointer"
              >
                Refresh Queue
              </button>
            </div>

            {jobs.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">No background jobs triggered yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {jobs.map((job) => (
                  <div
                    key={job.id}
                    className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                        <span>{job.jobType.replace('_', ' ').toUpperCase()}</span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            job.status === 'completed'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : job.status === 'failed'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                              : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                          }`}
                        >
                          {job.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {job.subject} · {job.topic} · {job.difficulty}
                      </div>
                      {job.errorMessage && (
                        <div className="text-[11px] text-rose-600 dark:text-rose-400">{job.errorMessage}</div>
                      )}
                    </div>

                    <div className="text-right text-[11px] tabular-nums shrink-0">
                      <div className="font-extrabold text-slate-900 dark:text-white">
                        {job.completedCount}/{job.requestedCount} done
                      </div>
                      <div className="text-emerald-600 dark:text-emerald-400">
                        {job.verifiedCount} passed · {job.flaggedCount} flagged
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 4: ROTATION SETTINGS & BACKUP */}
      {activeSubTab === 'settings' && settingsDraft && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 ds-card rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Intelligent Rotation, Spaced Repetition &amp; Approval Governance
            </h3>

            <div className="space-y-3">
              {[
                {
                  key: 'intelligentRotationEnabled' as const,
                  title: 'Intelligent Question Rotation Engine',
                  desc: 'When ON, mixes unused questions, cooldown suppression, and topic diversity. Turn OFF to fall back to pure random sampling.',
                },
                {
                  key: 'spacedRepetitionEnabled' as const,
                  title: 'SM-2 Spaced Repetition for Missed Questions',
                  desc: 'Prioritize questions the learner answered incorrectly or overdue items while depressing repeatedly mastered stems.',
                },
                {
                  key: 'autoValidateNewQuestions' as const,
                  title: 'Independent AI Auditor Verification on New Questions',
                  desc: 'Automatically runs deterministic + skeptic AI verification checking answer keys, single-correct validity, and distractors.',
                },
                {
                  key: 'requireAdminApprovalForAi' as const,
                  title: 'Hold AI Questions in Pending Review Queue',
                  desc: 'When ON, AI-generated & variation questions remain pending_review until an administrator manually approves them.',
                },
              ].map((toggle) => (
                <label
                  key={toggle.key}
                  className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-start justify-between gap-3 cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">{toggle.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{toggle.desc}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settingsDraft[toggle.key]}
                    onChange={(e) =>
                      setSettingsDraft((prev) => (prev ? { ...prev, [toggle.key]: e.target.checked } : prev))
                    }
                    className="mt-1 h-4 w-4 rounded accent-indigo-600 cursor-pointer"
                  />
                </label>
              ))}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <label className="block text-xs font-extrabold text-slate-900 dark:text-white mb-1">
                    Min Score to Auto-Approve ({settingsDraft.minValidationScoreToAutoApprove}/100)
                  </label>
                  <input
                    type="range"
                    min={60}
                    max={100}
                    value={settingsDraft.minValidationScoreToAutoApprove}
                    onChange={(e) =>
                      setSettingsDraft((p) =>
                        p ? { ...p, minValidationScoreToAutoApprove: Number(e.target.value) } : p
                      )
                    }
                    className="w-full accent-indigo-600"
                  />
                </div>
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <label className="block text-xs font-extrabold text-slate-900 dark:text-white mb-1">
                    Cooldown Quizzes Before Repeat
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={25}
                    value={settingsDraft.cooldownQuizzesBeforeRepeat}
                    onChange={(e) =>
                      setSettingsDraft((p) =>
                        p ? { ...p, cooldownQuizzesBeforeRepeat: Math.max(0, Number(e.target.value) || 0) } : p
                      )
                    }
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums"
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={savingSettings}
              onClick={() => void handleSaveSettings()}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              <span>Save Governance Settings</span>
            </button>
          </div>

          <div className="lg:col-span-5 ds-card rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4">
            <h3 className="text-base font-black text-slate-900 dark:text-white">Backup &amp; Disaster Recovery</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Export the entire PostgreSQL question repository with version ancestry as portable JSON or restore from a prior snapshot without creating duplicates.
            </p>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => void handleExportBackup()}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Full Question Bank Backup (.json)</span>
              </button>

              <input
                ref={backupInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleImportBackupFile(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Restore Backup JSON (Deduplicated)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE QUESTION MODAL */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <form
            onSubmit={handleCreateQuestion}
            className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                Add Curated Question to Central Bank
              </h2>
              <button type="button" onClick={() => setIsCreateOpen(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold mb-1">Subject *</label>
                <input
                  required
                  value={createForm.subject}
                  onChange={(e) => setCreateForm((p) => ({ ...p, subject: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Topic *</label>
                <input
                  required
                  value={createForm.topic}
                  onChange={(e) => setCreateForm((p) => ({ ...p, topic: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Difficulty</label>
                <select
                  value={createForm.difficulty}
                  onChange={(e) => setCreateForm((p) => ({ ...p, difficulty: e.target.value as DifficultyType }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                >
                  {DIFFICULTY_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold mb-1">Question Format</label>
                <select
                  value={createForm.questionType}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, questionType: e.target.value as QuestionBankFormatType }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                >
                  {(Object.keys(FORMAT_LABELS) as QuestionBankFormatType[]).map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {FORMAT_LABELS[fmt]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Initial Approval Status</label>
                <select
                  value={createForm.status}
                  onChange={(e) => setCreateForm((p) => ({ ...p, status: e.target.value as QuestionBankStatus }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                >
                  <option value="verified">Verified (Ready for Quizzes)</option>
                  <option value="pending_review">Pending Review</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1">Question Stem *</label>
              <textarea
                required
                rows={3}
                value={createForm.question}
                onChange={(e) => setCreateForm((p) => ({ ...p, question: e.target.value }))}
                placeholder="Write a clear, single-concept question..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1">
                Answer Choices (one per line — required for Multiple Choice / Matching)
              </label>
              <textarea
                rows={4}
                value={createForm.optionsText}
                onChange={(e) => setCreateForm((p) => ({ ...p, optionsText: e.target.value }))}
                placeholder={'Option A\nOption B\nOption C\nOption D'}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold mb-1">Exact Correct Answer *</label>
                <input
                  required
                  value={createForm.correctAnswer}
                  onChange={(e) => setCreateForm((p) => ({ ...p, correctAnswer: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Source / Reference</label>
                <input
                  value={createForm.sourceReference}
                  onChange={(e) => setCreateForm((p) => ({ ...p, sourceReference: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1">Detailed Explanation</label>
              <textarea
                rows={2}
                value={createForm.explanation}
                onChange={(e) => setCreateForm((p) => ({ ...p, explanation: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={createForm.runValidation}
                onChange={(e) => setCreateForm((p) => ({ ...p, runValidation: e.target.checked }))}
                className="accent-indigo-600"
              />
              <span>Run independent verification audit before finalizing</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createBusy}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {createBusy ? 'Saving...' : 'Save to Question Bank'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* INSPECTOR / VARIATIONS / VALIDATION / TREE DRAWER */}
      {inspectedId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-3xl h-full overflow-y-auto bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <span className="text-[11px] font-mono font-bold text-indigo-600 dark:text-indigo-400">
                  ID: {inspectedId}
                </span>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  Question Inspector, AI Variation Studio &amp; History
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setInspectedId(null);
                  setInspectedTree(null);
                }}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loadingInspector || !inspectedTree ? (
              <div className="py-16 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
                <span>Loading ancestry tree, validation audit, and version history...</span>
              </div>
            ) : (
              <>
                {/* Drawer Tabs */}
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'variations', label: 'AI Variation Engine', icon: Wand2 },
                      { id: 'validation', label: `Audit (${inspectedTree.item.validationScore}/100)`, icon: ShieldCheck },
                      { id: 'edit', label: 'Edit Metadata', icon: Edit3 },
                      { id: 'tree', label: `Family & Versions (${inspectedTree.versions.length})`, icon: GitBranch },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDrawerTab(id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                        drawerTab === id
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {/* Drawer Tab 1: AI VARIATION ENGINE */}
                {drawerTab === 'variations' && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-indigo-600 dark:text-indigo-400">
                          Parent Source · {inspectedTree.item.subject} · {inspectedTree.item.difficulty} ·{' '}
                          {FORMAT_LABELS[inspectedTree.item.questionType]}
                        </span>
                        <span className={`px-2 py-0.5 rounded border ${STATUS_BADGE_MAP[inspectedTree.item.status]}`}>
                          {inspectedTree.item.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {inspectedTree.item.question}
                      </p>
                      <div className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
                        Correct Answer: {inspectedTree.item.correctAnswer}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-3">
                      <h4 className="text-xs font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                        Synthesize Non-Destructive Variation (Preserves Parent)
                      </h4>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(
                          [
                            { id: 'rewording', label: 'A. Rewording' },
                            { id: 'format', label: 'B. Format Shift' },
                            { id: 'difficulty', label: 'C. Difficulty' },
                            { id: 'options', label: 'D. Distractors' },
                          ] as const
                        ).map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setVarCategory(cat.id)}
                            className={`py-2 px-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                              varCategory === cat.id
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>

                      {varCategory === 'rewording' && (
                        <div>
                          <label className="block text-[11px] font-bold mb-1">Rewording Strategy</label>
                          <select
                            value={varRewordStyle}
                            onChange={(e) => setVarRewordStyle(e.target.value as any)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                          >
                            <option value="scenario_shift">Scenario &amp; Context Shift</option>
                            <option value="structural">Sentence Structure Rewrite</option>
                            <option value="vocabulary_clarity">Alternative Phrasing &amp; Clarity</option>
                          </select>
                        </div>
                      )}

                      {varCategory === 'format' && (
                        <div>
                          <label className="block text-[11px] font-bold mb-1">Target Format</label>
                          <select
                            value={varTargetFormat}
                            onChange={(e) => setVarTargetFormat(e.target.value as QuestionBankFormatType)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                          >
                            <option value="multiple_choice">Multiple Choice</option>
                            <option value="true_false">True or False</option>
                            <option value="fill_in_blank">Fill in the Blanks</option>
                            <option value="short_answer">Short Answer</option>
                            <option value="matching">Matching</option>
                            <option value="scenario">Scenario-Based</option>
                            <option value="reasoning">Application &amp; Reasoning</option>
                          </select>
                        </div>
                      )}

                      {varCategory === 'difficulty' && (
                        <div>
                          <label className="block text-[11px] font-bold mb-1">Target Cognitive Difficulty</label>
                          <select
                            value={varTargetDifficulty}
                            onChange={(e) => setVarTargetDifficulty(e.target.value as any)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                          >
                            <option value="Beginner">Beginner</option>
                            <option value="Intermediate">Intermediate</option>
                            <option value="Advanced">Advanced</option>
                            <option value="Critical Thinking">Critical Thinking</option>
                            <option value="Application">Application-Based</option>
                          </select>
                        </div>
                      )}

                      <input
                        type="text"
                        value={varCustomContext}
                        onChange={(e) => setVarCustomContext(e.target.value)}
                        placeholder="Optional context twist (e.g., frame as lab experiment or real-world engineering incident)..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />

                      <button
                        type="button"
                        disabled={generatingVariation}
                        onClick={() => void handleGenerateVariation()}
                        className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {generatingVariation ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Sparkles className="w-4 h-4" />
                        )}
                        <span>Generate AI Variation (Routes to Pending Review)</span>
                      </button>
                    </div>

                    {/* Side-by-Side Comparison when generated */}
                    {latestGeneratedVariation && (
                      <div className="p-4 rounded-2xl border-2 border-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-3">
                        <div className="flex items-center justify-between text-xs font-black text-emerald-800 dark:text-emerald-300">
                          <span>Side-by-Side: Original vs New Variation ({latestGeneratedVariation.variationType})</span>
                          <button
                            type="button"
                            onClick={() => void openInspector(latestGeneratedVariation.id, 'validation')}
                            className="underline cursor-pointer"
                          >
                            Inspect Variation →
                          </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                            <div className="text-[10px] font-bold uppercase text-slate-400">Original</div>
                            <p className="font-bold">{inspectedTree.item.question}</p>
                            <p className="text-emerald-600 font-semibold">Key: {inspectedTree.item.correctAnswer}</p>
                          </div>
                          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 space-y-1">
                            <div className="text-[10px] font-bold uppercase text-emerald-600">
                              Generated ({FORMAT_LABELS[latestGeneratedVariation.questionType]} · Audit{' '}
                              {latestGeneratedVariation.validationScore}/100)
                            </div>
                            <p className="font-bold">{latestGeneratedVariation.question}</p>
                            <p className="text-emerald-600 font-semibold">
                              Key: {latestGeneratedVariation.correctAnswer}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Drawer Tab 2: INDEPENDENT VALIDATION AUDIT */}
                {drawerTab === 'validation' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-slate-500">Verification Auditor Score</div>
                        <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                          {inspectedTree.item.validationScore}/100{' '}
                          <span className="text-xs font-bold uppercase text-indigo-600">
                            ({inspectedTree.item.validationStatus})
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={validatingItem}
                        onClick={() => void handleRevalidateItem(inspectedTree.item.id)}
                        className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {validatingItem ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                        <span>Re-Run Independent Audit</span>
                      </button>
                    </div>

                    {inspectedTree.item.validationReport ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          {(
                            [
                              ['Factually Accurate', inspectedTree.item.validationReport.factualityOk],
                              ['Answer Key Verified', inspectedTree.item.validationReport.answerKeyVerified],
                              ['Wording Clear', inspectedTree.item.validationReport.clarityOk],
                              ['Sufficient Info', inspectedTree.item.validationReport.sufficientInfo],
                              ['Single Correct Answer', inspectedTree.item.validationReport.singleCorrectAnswer],
                              ['Plausible Distractors', inspectedTree.item.validationReport.plausibleDistractors],
                              ['Difficulty Aligned', inspectedTree.item.validationReport.difficultyAligned],
                              ['No Duplicate Overlap', inspectedTree.item.validationReport.duplicateCheckOk],
                              ['Objective Preserved', inspectedTree.item.validationReport.objectivePreserved],
                              ['Explanation Accurate', inspectedTree.item.validationReport.explanationAccurate],
                            ] as Array<[string, boolean]>
                          ).map(([label, ok]) => (
                            <div
                              key={label}
                              className={`p-2.5 rounded-xl border flex items-center justify-between ${
                                ok
                                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                                  : 'border-rose-200 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
                              }`}
                            >
                              <span className="font-semibold">{label}</span>
                              {ok ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                            </div>
                          ))}
                        </div>

                        {inspectedTree.item.validationReport.issues.length > 0 && (
                          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 space-y-1 text-xs">
                            <div className="font-extrabold text-rose-800 dark:text-rose-200">Flagged Issues</div>
                            {inspectedTree.item.validationReport.issues.map((issue, idx) => (
                              <div key={idx} className="text-rose-700 dark:text-rose-300">
                                • {issue}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">No audit report recorded yet. Click Re-Run Independent Audit above.</p>
                    )}
                  </div>
                )}

                {/* Drawer Tab 3: EDIT METADATA */}
                {drawerTab === 'edit' && editDraft && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold mb-1">Status</label>
                        <select
                          value={editDraft.status}
                          onChange={(e) => setEditDraft((d) => (d ? { ...d, status: e.target.value as QuestionBankStatus } : d))}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                        >
                          <option value="verified">verified</option>
                          <option value="pending_review">pending_review</option>
                          <option value="flagged">flagged</option>
                          <option value="rejected">rejected</option>
                          <option value="archived">archived</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold mb-1">Subject</label>
                        <input
                          value={editDraft.subject}
                          onChange={(e) => setEditDraft((d) => (d ? { ...d, subject: e.target.value } : d))}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold mb-1">Topic</label>
                        <input
                          value={editDraft.topic}
                          onChange={(e) => setEditDraft((d) => (d ? { ...d, topic: e.target.value } : d))}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold mb-1">Question Stem</label>
                      <textarea
                        rows={3}
                        value={editDraft.question}
                        onChange={(e) => setEditDraft((d) => (d ? { ...d, question: e.target.value } : d))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold mb-1">Options (one per line)</label>
                      <textarea
                        rows={4}
                        value={editDraft.optionsText}
                        onChange={(e) => setEditDraft((d) => (d ? { ...d, optionsText: e.target.value } : d))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold mb-1">Correct Answer</label>
                        <input
                          value={editDraft.correctAnswer}
                          onChange={(e) => setEditDraft((d) => (d ? { ...d, correctAnswer: e.target.value } : d))}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold mb-1">Difficulty</label>
                        <select
                          value={editDraft.difficulty}
                          onChange={(e) => setEditDraft((d) => (d ? { ...d, difficulty: e.target.value as DifficultyType } : d))}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                        >
                          {DIFFICULTY_OPTIONS.map((diff) => (
                            <option key={diff} value={diff}>
                              {diff}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold mb-1">Explanation</label>
                      <textarea
                        rows={2}
                        value={editDraft.explanation}
                        onChange={(e) => setEditDraft((d) => (d ? { ...d, explanation: e.target.value } : d))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold mb-1">Version Change Summary</label>
                      <input
                        value={editDraft.changeSummary}
                        onChange={(e) => setEditDraft((d) => (d ? { ...d, changeSummary: e.target.value } : d))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => void handleSaveInspectorEdit()}
                      className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      {savingEdit ? 'Saving...' : 'Save Changes (Append Version Snapshot)'}
                    </button>
                  </div>
                )}

                {/* Drawer Tab 4: FAMILY TREE & VERSION HISTORY */}
                {drawerTab === 'tree' && (
                  <div className="space-y-5">
                    <div className="space-y-2">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                        Parent-Child Variation Family ({inspectedTree.family.length})
                      </h4>
                      <div className="space-y-2">
                        {inspectedTree.family.map((member) => (
                          <button
                            key={member.id}
                            type="button"
                            onClick={() => void openInspector(member.id, 'tree')}
                            className={`w-full p-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                              member.id === inspectedTree.item.id
                                ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50'
                                : 'border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[11px] font-bold">
                              <span>
                                {member.parentQuestionId ? 'Child Variation' : 'Root Original'} ·{' '}
                                {member.variationType.replace('_', ' ')} · {FORMAT_LABELS[member.questionType]}
                              </span>
                              <span className={`px-2 py-0.5 rounded border ${STATUS_BADGE_MAP[member.status]}`}>
                                {member.status.replace('_', ' ')}
                              </span>
                            </div>
                            <p className="text-xs font-bold text-slate-900 dark:text-white mt-1 line-clamp-2">
                              {member.question}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                        Immutable Version History ({inspectedTree.versions.length})
                      </h4>
                      <div className="space-y-2">
                        {inspectedTree.versions.map((ver) => (
                          <div
                            key={ver.id}
                            className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                                v{ver.versionNumber} · {ver.changeType.replace('_', ' ')}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {ver.changeSummary} · by {ver.changedBy}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleRestoreVersion(inspectedTree.item.id, ver.id)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold flex items-center gap-1 hover:border-indigo-400 cursor-pointer shrink-0"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restore</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
