import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Brain,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  FlaskConical,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Lock,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { UserStats } from '../../types/quiz';
import type { AcademicProfile } from '../../types/academicProfile';
import type {
  AIAssistantWorkspaceState,
  AIModelProfileConfig,
  AIUsageQuotaStatus,
  AssistantFeatureMode,
  ConversationMessage,
  SafetyAndGroundingEnvelope,
  SafetyReportRecord,
  SocraticTutorResult,
} from '../../types/aiAssistant';
import {
  buildCuratedSourceList,
  fetchAssistantProviders,
  invokeAssistantMode,
  loadAssistantState,
  mergeAssistantStates,
  saveAssistantState,
  sendAssistantConversationTurn,
  submitAssistantSafetyReport,
  syncMistakeNotebookToMisconceptions,
} from '../../services/aiAssistantService';
import { loadStudyWorkspaceState } from '../../services/studyWorkspaceEngine';
import {
  fetchAssistantStateFromFirestore,
  saveAssistantStateToFirestore,
} from '../../services/firestore';
import { useAuth } from '../../context/AuthContext';
import { AnimatePresence, motion } from 'motion/react';
import { GroundingSafetyBanner } from './GroundingSafetyBanner';
import { ConceptLabPanel, ExplainAndReadingPanel, MasteryDiscoveryPanel } from './AssistantKnowledgePanels';
import { DiagramInterpreterPanel, SimulationAndDebatePanel, VoiceCompanionPanel } from './AssistantInteractiveLabs';
import { MotionAccordion, TypingWaveIndicator, playSyncedSound } from '../animations/MotionPrimitives';
import { getSpringTransition, useMotionConfig } from '../../utils/motionPresets';

interface AILearningAssistantHubProps {
  stats: UserStats;
  academicProfile: AcademicProfile | null;
  weakTopics?: string[];
  onLaunchQuizForTopic: (subject: string, topic: string) => void;
  onOpenStudyWorkspace?: () => void;
}

type StudioSectionTab =
  | 'tutor_conversation'
  | 'concept_lab'
  | 'reading_explain'
  | 'diagrams'
  | 'voice'
  | 'sim_debate'
  | 'mastery';

export const AILearningAssistantHub: React.FC<AILearningAssistantHubProps> = ({
  stats,
  academicProfile,
  weakTopics = [],
  onLaunchQuizForTopic,
  onOpenStudyWorkspace,
}) => {
  const { user } = useAuth();
  const motionCfg = useMotionConfig();
  const [assistantState, setAssistantState] = useState<AIAssistantWorkspaceState>(() =>
    loadAssistantState()
  );
  const [workspaceState, setWorkspaceState] = useState(() => loadStudyWorkspaceState());
  const [activeTab, setActiveTab] = useState<StudioSectionTab>('tutor_conversation');
  const [showSourcesDrawer, setShowSourcesDrawer] = useState(false);

  // Configurable Provider Profiles & Quota State
  const [profiles, setProfiles] = useState<AIModelProfileConfig[]>([]);
  const [quota, setQuota] = useState<AIUsageQuotaStatus | null>(null);

  // Socratic & Conversation Controls
  const [subject, setSubject] = useState(
    academicProfile?.preferredSubjects?.[0] || workspaceState.materials[0]?.subject || 'General Science'
  );
  const [socraticMode, setSocraticMode] = useState<'conversation' | 'socratic'>('socratic');
  const [guidedPractice, setGuidedPractice] = useState(true);
  const [hintStage, setHintStage] = useState(1);
  const [socraticQuestion, setSocraticQuestion] = useState(
    'How do I calculate the net force when an object moves at constant velocity with friction?'
  );
  const [socraticAttempt, setSocraticAttempt] = useState('');
  const [socraticResult, setSocraticResult] = useState<SocraticTutorResult | null>(null);
  const [socraticGrounding, setSocraticGrounding] = useState<SafetyAndGroundingEnvelope | null>(null);

  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatGrounding, setChatGrounding] = useState<SafetyAndGroundingEnvelope | null>(null);
  const [followUps, setFollowUps] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const cloudTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commitState = (next: AIAssistantWorkspaceState) => {
    const saved = saveAssistantState(next);
    setAssistantState(saved);
    if (user?.uid) {
      if (cloudTimerRef.current) clearTimeout(cloudTimerRef.current);
      cloudTimerRef.current = setTimeout(() => {
        saveAssistantStateToFirestore(user.uid, saved).catch(() => {});
      }, 900);
    }
  };

  useEffect(() => {
    setWorkspaceState(loadStudyWorkspaceState());
    fetchAssistantProviders(assistantState.activeModelProfileId)
      .then((res) => {
        setProfiles(res.profiles);
        setQuota(res.quota);
      })
      .catch(() => {});
  }, [assistantState.activeModelProfileId]);

  useEffect(() => {
    if (!user?.uid) return;
    fetchAssistantStateFromFirestore(user.uid)
      .then((cloud) => {
        if (cloud) {
          const merged = mergeAssistantStates(loadAssistantState(), cloud);
          setAssistantState(saveAssistantState(merged));
        }
      })
      .catch(() => {});
  }, [user?.uid]);

  const curatedSources = useMemo(
    () =>
      buildCuratedSourceList({
        approvedMaterialIds: assistantState.approvedMaterialIds,
        privateMaterialIds: assistantState.privateMaterialIds,
        ownerUid: user?.uid,
      }),
    [assistantState.approvedMaterialIds, assistantState.privateMaterialIds, user?.uid, workspaceState.materials]
  );

  const explicitApprovedIds = useMemo(
    () => curatedSources.filter((s) => s.isApprovedForAI && !s.isPrivate).map((s) => s.id),
    [curatedSources]
  );

  const activeThread = useMemo(
    () =>
      assistantState.conversations.find((c) => c.id === assistantState.activeConversationId) ||
      assistantState.conversations[0],
    [assistantState.conversations, assistantState.activeConversationId]
  );

  const accuracyPercent = useMemo(
    () =>
      stats.totalQuestions > 0
        ? Math.round((stats.totalCorrect / stats.totalQuestions) * 100)
        : 72,
    [stats.totalCorrect, stats.totalQuestions]
  );

  const toggleSourceApproval = (materialId: string) => {
    const privateSet = new Set(assistantState.privateMaterialIds);
    if (privateSet.has(materialId)) return; // Private items must be un-privatized before approval
    const currentApproved =
      assistantState.approvedMaterialIds.length > 0
        ? new Set(assistantState.approvedMaterialIds)
        : new Set(curatedSources.filter((s) => !s.isPrivate).map((s) => s.id));

    if (currentApproved.has(materialId)) currentApproved.delete(materialId);
    else currentApproved.add(materialId);

    commitState({
      ...assistantState,
      approvedMaterialIds: Array.from(currentApproved),
    });
  };

  const toggleSourcePrivacy = (materialId: string) => {
    const privateSet = new Set(assistantState.privateMaterialIds);
    const approvedSet = new Set(assistantState.approvedMaterialIds);
    if (privateSet.has(materialId)) {
      privateSet.delete(materialId);
    } else {
      privateSet.add(materialId);
      approvedSet.delete(materialId);
    }
    commitState({
      ...assistantState,
      privateMaterialIds: Array.from(privateSet),
      approvedMaterialIds: Array.from(approvedSet),
    });
  };

  const handleReportSafety = async (payload: {
    featureMode: AssistantFeatureMode;
    reportedClaim: string;
    correctionSuggestion: string;
    category: SafetyReportRecord['category'];
    providerUsed?: string;
  }) => {
    const res = await submitAssistantSafetyReport({
      ...payload,
      subject,
    });
    const nextMisconceptions = res.misconceptionAdded
      ? [res.misconceptionAdded, ...assistantState.misconceptions]
      : assistantState.misconceptions;

    commitState({
      ...assistantState,
      safetyReports: [res.report, ...assistantState.safetyReports].slice(0, 100),
      misconceptions: nextMisconceptions.slice(0, 150),
    });
  };

  const handleSyncMistakes = () => {
    const synced = syncMistakeNotebookToMisconceptions(assistantState.misconceptions);
    commitState({ ...assistantState, misconceptions: synced });
  };

  const handleRunSocratic = async (stageOverride?: number) => {
    const stageToUse = stageOverride ?? hintStage;
    setChatLoading(true);
    setErrorMsg(null);
    try {
      const res = await invokeAssistantMode<SocraticTutorResult>({
        mode: 'socratic_tutor',
        modelProfileId: assistantState.activeModelProfileId,
        subject,
        academicLevel: academicProfile?.subLevelLabel || academicProfile?.stage || 'Standard',
        approvedSources: curatedSources,
        explicitApprovedIds,
        payload: {
          question: socraticQuestion,
          learnerAttempt: socraticAttempt,
          hintStage: stageToUse,
          guidedPractice,
        },
      });
      setSocraticResult(res.result);
      setSocraticGrounding(res.grounding);
      setQuota(res.grounding.usageQuota);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to run Socratic guidance.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleSendConversation = async (textOverride?: string) => {
    const msgText = (textOverride ?? chatInput).trim();
    if (!msgText || !activeThread) return;
    setChatLoading(true);
    setErrorMsg(null);

    const userMessage: ConversationMessage = {
      id: `msg_u_${Date.now()}`,
      sender: 'learner',
      text: msgText,
      timestamp: new Date().toISOString(),
    };
    const updatedMessages = [...activeThread.messages, userMessage];
    const optimisticThreads = assistantState.conversations.map((t) =>
      t.id === activeThread.id ? { ...t, messages: updatedMessages, updatedAt: new Date().toISOString() } : t
    );
    commitState({ ...assistantState, conversations: optimisticThreads });
    if (!textOverride) setChatInput('');

    try {
      const res = await sendAssistantConversationTurn({
        message: msgText,
        topicFocus: subject,
        history: updatedMessages,
        modelProfileId: assistantState.activeModelProfileId,
        subject,
        academicLevel: academicProfile?.subLevelLabel || academicProfile?.stage || 'Standard',
        approvedSources: curatedSources,
        explicitApprovedIds,
      });

      const assistantMsg: ConversationMessage = {
        id: `msg_a_${Date.now()}`,
        sender: 'assistant',
        text: res.result.reply,
        timestamp: new Date().toISOString(),
        groundingSummary: {
          verifiedCitations: res.grounding.citationValidation.verifiedCount,
          unverifiedClaims: res.grounding.unverifiedClaims.length,
          providerUsed: res.grounding.modelDisplayName,
        },
      };

      const finalizedThreads = assistantState.conversations.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              messages: [...updatedMessages, assistantMsg],
              updatedAt: new Date().toISOString(),
            }
          : t
      );
      commitState({ ...assistantState, conversations: finalizedThreads });
      setChatGrounding(res.grounding);
      setFollowUps(res.result.suggestedFollowUps || []);
      setQuota(res.grounding.usageQuota);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Conversation turn failed.');
    } finally {
      setChatLoading(false);
    }
  };

  const startNewThread = () => {
    const now = new Date().toISOString();
    const id = `thread_${Date.now()}`;
    const nextThreads = [
      {
        id,
        title: `${subject} Dialogue`,
        subject,
        approvedMaterialIds: explicitApprovedIds,
        messages: [],
        updatedAt: now,
      },
      ...assistantState.conversations,
    ].slice(0, 15);
    commitState({ ...assistantState, conversations: nextThreads, activeConversationId: id });
    setChatGrounding(null);
  };

  const navItems: Array<{ id: StudioSectionTab; label: string; icon: React.ComponentType<any> }> = [
    { id: 'tutor_conversation', label: 'Socratic & Chat', icon: MessageSquare },
    { id: 'concept_lab', label: 'Concept & Math Lab', icon: Layers },
    { id: 'reading_explain', label: 'Reader & Answer Check', icon: BookOpen },
    { id: 'diagrams', label: 'Diagram Interpreter', icon: ImageIcon },
    { id: 'voice', label: 'Voice Companion', icon: Volume2 },
    { id: 'sim_debate', label: 'Simulations & Debate', icon: FlaskConical },
    { id: 'mastery', label: 'Misconceptions & Plan', icon: Brain },
  ];

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Studio Command Header */}
      <header className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <Bot className="w-4 h-4" />
              <span>AI Learning Assistant Studio</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-1">
              Grounded Tutor, Verifier &amp; Interactive Practice
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
              Every explanation separates approved source facts from supplemental guidance, checks arithmetic steps independently, and keeps private notes isolated.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Model Profile
              </label>
              <select
                value={assistantState.activeModelProfileId}
                onChange={(e) =>
                  commitState({ ...assistantState, activeModelProfileId: e.target.value })
                }
                className="px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                {(profiles.length > 0
                  ? profiles
                  : [{ id: 'balanced_tutor', displayName: 'Academic Tutor — Balanced Reasoning' }]
                ).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Active Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-40 px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="pt-4">
              <button
                type="button"
                onClick={() => setShowSourcesDrawer((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="tabular-nums">
                  Approved Sources ({explicitApprovedIds.length}/{curatedSources.length})
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Clean Metadata Status Strip (Zero static pill noise) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="tabular-nums">
              Daily Quota Remaining:{' '}
              <strong className="text-slate-900 dark:text-white">
                {quota ? `${quota.remainingRequests}/${quota.dailyRequestCap}` : '250/250'}
              </strong>{' '}
              turns
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="tabular-nums">
              Private Notes Isolated:{' '}
              <strong className="text-slate-900 dark:text-white">
                {curatedSources.filter((s) => s.isPrivate).length}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="tabular-nums">
              Corrections Logged:{' '}
              <strong className="text-slate-900 dark:text-white">
                {assistantState.safetyReports.length}
              </strong>
            </span>
          </div>

          {onOpenStudyWorkspace && (
            <button
              type="button"
              onClick={onOpenStudyWorkspace}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Manage Notes in Study Workspace
            </button>
          )}
        </div>

        {/* Approved & Private Materials Governance Drawer */}
        <MotionAccordion isOpen={showSourcesDrawer}>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Curate Approved Materials for AI Grounding (Private documents never enter AI prompts)
              </p>
            </div>
            {curatedSources.length === 0 ? (
              <p className="text-xs text-slate-500">
                No documents found in Study Workspace yet. Add notes or upload safe reading material in Study Workspace first.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                {curatedSources.map((src) => (
                  <div
                    key={src.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white truncate">{src.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {src.subject} · {src.type}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleSourcePrivacy(src.id)}
                        title={src.isPrivate ? 'Marked Private (Blocked)' : 'Visible for approval'}
                        className={`p-1.5 rounded-md border cursor-pointer ${
                          src.isPrivate
                            ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        {src.isPrivate ? <Lock className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        disabled={src.isPrivate}
                        onClick={() => toggleSourceApproval(src.id)}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer disabled:opacity-40 ${
                          src.isApprovedForAI && !src.isPrivate
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {src.isPrivate ? 'Private' : src.isApprovedForAI ? 'Approved' : 'Excluded'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </MotionAccordion>
      </header>

      {/* Studio Capability Navigation Bar */}
      <nav className="flex flex-wrap gap-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                playSyncedSound('ui.tab', { soundSyncEnabled: motionCfg.soundSyncEnabled });
                setActiveTab(item.id);
              }}
              className={`relative inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[42px] rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap z-0 ${
                active
                  ? 'border-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="ai-hub-nav-pill"
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  className="absolute inset-0 rounded-xl bg-indigo-600 shadow-xs -z-10"
                />
              )}
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Active Studio Surface */}
      {activeTab === 'tutor_conversation' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  playSyncedSound('ui.tab', { soundSyncEnabled: motionCfg.soundSyncEnabled });
                  setSocraticMode('socratic');
                }}
                className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap z-0 ${
                  socraticMode === 'socratic'
                    ? 'text-white'
                    : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {socraticMode === 'socratic' && (
                  <motion.span
                    layoutId="ai-hub-socratic-mode"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-lg bg-indigo-600 -z-10"
                  />
                )}
                <HelpCircle className="w-4 h-4" />
                <span>AI Socratic Tutor</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  playSyncedSound('ui.tab', { soundSyncEnabled: motionCfg.soundSyncEnabled });
                  setSocraticMode('conversation');
                }}
                className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap z-0 ${
                  socraticMode === 'conversation'
                    ? 'text-white'
                    : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {socraticMode === 'conversation' && (
                  <motion.span
                    layoutId="ai-hub-socratic-mode"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-lg bg-indigo-600 -z-10"
                  />
                )}
                <MessageSquare className="w-4 h-4" />
                <span>AI Learning Conversation</span>
              </button>
            </div>

            {socraticMode === 'socratic' ? (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={guidedPractice}
                  onChange={(e) => setGuidedPractice(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Guided Practice (Withhold direct answer)</span>
              </label>
            ) : (
              <button
                type="button"
                onClick={startNewThread}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Thread</span>
              </button>
            )}
          </div>

          {errorMsg && (
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}

          {socraticMode === 'socratic' ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Question or Problem to Reason Through
                  </label>
                  <textarea
                    rows={2}
                    value={socraticQuestion}
                    onChange={(e) => setSocraticQuestion(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Your Current Attempt or Thinking (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={socraticAttempt}
                    onChange={(e) => setSocraticAttempt(e.target.value)}
                    placeholder="Share your hypothesis or first step..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">Hint Depth:</span>
                  {[1, 2, 3].map((stage) => (
                    <button
                      key={stage}
                      type="button"
                      onClick={() => {
                        setHintStage(stage);
                        if (socraticResult) void handleRunSocratic(stage);
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold tabular-nums border cursor-pointer ${
                        hintStage === stage
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Stage {stage}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={chatLoading || !socraticQuestion.trim()}
                  onClick={() => void handleRunSocratic()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{chatLoading ? 'Guiding...' : 'Guide Me Step by Step'}</span>
                </button>
              </div>

              {socraticResult && (
                <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      {socraticResult.answerWithheld
                        ? 'Guided Practice Active — Final Answer Withheld Until You Solve'
                        : 'Full Walkthrough Mode'}
                    </p>
                    <span className="text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                      Hint Stage {socraticResult.hintStage}/{socraticResult.maxHintStages}
                    </span>
                  </div>

                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {socraticResult.tutorPrompt}
                  </p>

                  <div className="space-y-2">
                    {socraticResult.progressiveHints
                      .slice(0, socraticResult.hintStage)
                      .map((h) => (
                        <div
                          key={h.hintLevel}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 text-xs space-y-1"
                        >
                          <p className="font-bold text-slate-900 dark:text-white tabular-nums">
                            Hint {h.hintLevel}: {h.guidingQuestion}
                          </p>
                          <p className="text-slate-600 dark:text-slate-300">{h.nudge}</p>
                        </div>
                      ))}
                  </div>

                  <div className="rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/20 p-3 text-xs">
                    <span className="font-bold text-indigo-900 dark:text-indigo-200">Check Yourself: </span>
                    <span className="text-slate-800 dark:text-slate-200">
                      {socraticResult.checkForUnderstandingQuestion}
                    </span>
                  </div>

                  {!socraticResult.answerWithheld && socraticResult.finalSolution && (
                    <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/20 p-3 text-xs text-emerald-900 dark:text-emerald-200">
                      <span className="font-bold">Complete Solution: </span>
                      {socraticResult.finalSolution}
                    </div>
                  )}

                  <GroundingSafetyBanner
                    grounding={socraticGrounding}
                    featureMode="socratic_tutor"
                    onReportSubmit={handleReportSafety}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
              <div className="space-y-2.5 max-h-80 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                {!activeThread || activeThread.messages.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-8">
                    Start a multi-turn study dialogue grounded in your approved Study Workspace materials.
                  </p>
                ) : (
                  <AnimatePresence initial={false}>
                  {activeThread.messages.map((m) => (
                    <motion.div
                      key={m.id}
                      initial={motionCfg.canAnimate ? { opacity: 0, y: 10, scale: 0.98 } : false}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={getSpringTransition(motionCfg.animationStyle, 0, motionCfg.intensity)}
                      className={`rounded-lg p-3 text-xs space-y-1 ${
                        m.sender === 'learner'
                          ? 'bg-indigo-600 text-white ml-10'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 mr-10'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-semibold uppercase opacity-75">
                        <span>{m.sender === 'learner' ? 'You' : 'AI Learning Assistant'}</span>
                        {m.groundingSummary && (
                          <span className="tabular-nums">
                            Verified citations: {m.groundingSummary.verifiedCitations}
                          </span>
                        )}
                      </div>
                      <p className="leading-relaxed whitespace-pre-wrap">{m.text}</p>
                    </motion.div>
                  ))}
                  </AnimatePresence>
                )}
                {chatLoading && (
                  <div className="pt-1">
                    <TypingWaveIndicator label="Synthesizing grounded response..." />
                  </div>
                )}
              </div>

              {followUps.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {followUps.slice(0, 3).map((fu, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => void handleSendConversation(fu)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer"
                    >
                      {fu}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSendConversation();
                  }}
                  placeholder={`Ask a contextual follow-up about ${subject}...`}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  disabled={chatLoading || !chatInput.trim()}
                  onClick={() => void handleSendConversation()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{chatLoading ? 'Sending...' : 'Send'}</span>
                </button>
              </div>

              <GroundingSafetyBanner
                grounding={chatGrounding}
                featureMode="learning_conversation"
                onReportSubmit={handleReportSafety}
              />
            </div>
          )}
        </div>
      )}

      {activeTab === 'concept_lab' && (
        <ConceptLabPanel
          modelProfileId={assistantState.activeModelProfileId}
          subject={subject}
          academicLevel={academicProfile?.subLevelLabel || academicProfile?.stage || 'Standard'}
          approvedSources={curatedSources}
          explicitApprovedIds={explicitApprovedIds}
          workspaceMaterials={workspaceState.materials}
          misconceptions={assistantState.misconceptions}
          accuracyPercent={accuracyPercent}
          weakTopics={weakTopics}
          onReportSafety={handleReportSafety}
        />
      )}

      {activeTab === 'reading_explain' && (
        <ExplainAndReadingPanel
          modelProfileId={assistantState.activeModelProfileId}
          subject={subject}
          academicLevel={academicProfile?.subLevelLabel || academicProfile?.stage || 'Standard'}
          approvedSources={curatedSources}
          explicitApprovedIds={explicitApprovedIds}
          workspaceMaterials={workspaceState.materials}
          misconceptions={assistantState.misconceptions}
          accuracyPercent={accuracyPercent}
          weakTopics={weakTopics}
          onReportSafety={handleReportSafety}
        />
      )}

      {activeTab === 'diagrams' && (
        <DiagramInterpreterPanel
          modelProfileId={assistantState.activeModelProfileId}
          subject={subject}
          academicLevel={academicProfile?.subLevelLabel || academicProfile?.stage || 'Standard'}
          approvedSources={curatedSources}
          explicitApprovedIds={explicitApprovedIds}
          workspaceMaterials={workspaceState.materials}
          onReportSafety={handleReportSafety}
        />
      )}

      {activeTab === 'voice' && (
        <VoiceCompanionPanel
          modelProfileId={assistantState.activeModelProfileId}
          subject={subject}
          academicLevel={academicProfile?.subLevelLabel || academicProfile?.stage || 'Standard'}
          approvedSources={curatedSources}
          explicitApprovedIds={explicitApprovedIds}
          workspaceMaterials={workspaceState.materials}
          onReportSafety={handleReportSafety}
        />
      )}

      {activeTab === 'sim_debate' && (
        <SimulationAndDebatePanel
          modelProfileId={assistantState.activeModelProfileId}
          subject={subject}
          academicLevel={academicProfile?.subLevelLabel || academicProfile?.stage || 'Standard'}
          approvedSources={curatedSources}
          explicitApprovedIds={explicitApprovedIds}
          workspaceMaterials={workspaceState.materials}
          onReportSafety={handleReportSafety}
        />
      )}

      {activeTab === 'mastery' && (
        <MasteryDiscoveryPanel
          modelProfileId={assistantState.activeModelProfileId}
          subject={subject}
          academicLevel={academicProfile?.subLevelLabel || academicProfile?.stage || 'Standard'}
          approvedSources={curatedSources}
          explicitApprovedIds={explicitApprovedIds}
          workspaceMaterials={workspaceState.materials}
          misconceptions={assistantState.misconceptions}
          accuracyPercent={accuracyPercent}
          weakTopics={weakTopics}
          onSyncMistakes={handleSyncMistakes}
          onLaunchQuizForTopic={onLaunchQuizForTopic}
          onReportSafety={handleReportSafety}
        />
      )}
    </div>
  );
};
