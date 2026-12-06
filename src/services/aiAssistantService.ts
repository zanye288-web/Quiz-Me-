// ============================================================================
// CLIENT SERVICE FOR PHASE 4 AI LEARNING ASSISTANT
// Manages localStorage persistence, Study Workspace source curation (with
// explicit approved vs. private privacy gating), Mistake Notebook syncing,
// and /api/v1/assistant/* communication.
// ============================================================================

import { apiFetch } from '../lib/apiClient';
import { loadStudyWorkspaceState } from './studyWorkspaceEngine';
import { loadSavedMistakes } from '../components/MistakeNotebookView';
import type {
  AIAssistantWorkspaceState,
  AIModelProfileConfig,
  AIUsageQuotaStatus,
  AnalogyGeneratorResult,
  ApprovedMaterialSource,
  AssistantFeatureMode,
  ConceptRelationshipResult,
  ConceptSimplifierResult,
  ConversationMessage,
  DebateSessionState,
  DiagramInterpretationResult,
  DynamicScenarioChallenge,
  ExplainMyAnswerResult,
  LearningConversationThread,
  LearningProgressRecommendationResult,
  LearningSimulationState,
  MisconceptionEntry,
  ReadingAssistantResult,
  SafetyAndGroundingEnvelope,
  SafetyReportRecord,
  SimplificationLevel,
  SocraticTutorResult,
  WorkedExampleResult,
} from '../types/aiAssistant';

const ASSISTANT_STORAGE_KEY = 'quizme_ai_assistant_v1';

export function createDefaultAssistantState(): AIAssistantWorkspaceState {
  const now = new Date().toISOString();
  const initialThreadId = 'thread_default';
  return {
    version: 1,
    activeModelProfileId: 'balanced_tutor',
    approvedMaterialIds: [],
    privateMaterialIds: [],
    conversations: [
      {
        id: initialThreadId,
        title: 'Study Session Dialogue',
        subject: 'General Studies',
        approvedMaterialIds: [],
        messages: [],
        updatedAt: now,
      },
    ],
    activeConversationId: initialThreadId,
    misconceptions: [],
    safetyReports: [],
    lastUpdatedAt: now,
  };
}

export function loadAssistantState(): AIAssistantWorkspaceState {
  const fallback = createDefaultAssistantState();
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(ASSISTANT_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AIAssistantWorkspaceState>;
    const conversations =
      Array.isArray(parsed.conversations) && parsed.conversations.length > 0
        ? parsed.conversations
        : fallback.conversations;
    return {
      version: typeof parsed.version === 'number' ? parsed.version : 1,
      activeModelProfileId: parsed.activeModelProfileId || 'balanced_tutor',
      approvedMaterialIds: Array.isArray(parsed.approvedMaterialIds) ? parsed.approvedMaterialIds : [],
      privateMaterialIds: Array.isArray(parsed.privateMaterialIds) ? parsed.privateMaterialIds : [],
      conversations,
      activeConversationId: parsed.activeConversationId || conversations[0].id,
      misconceptions: Array.isArray(parsed.misconceptions) ? parsed.misconceptions : [],
      safetyReports: Array.isArray(parsed.safetyReports) ? parsed.safetyReports : [],
      lastUpdatedAt: parsed.lastUpdatedAt || fallback.lastUpdatedAt,
    };
  } catch {
    return fallback;
  }
}

export function saveAssistantState(state: AIAssistantWorkspaceState): AIAssistantWorkspaceState {
  const next: AIAssistantWorkspaceState = {
    ...state,
    version: typeof state.version === 'number' ? state.version : 1,
    lastUpdatedAt: new Date().toISOString(),
  };
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(ASSISTANT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota limits
    }
  }
  return next;
}

export function mergeAssistantStates(
  local: AIAssistantWorkspaceState,
  cloud: AIAssistantWorkspaceState
): AIAssistantWorkspaceState {
  const localTime = Date.parse(local.lastUpdatedAt || '') || 0;
  const cloudTime = Date.parse(cloud.lastUpdatedAt || '') || 0;
  const primary = cloudTime > localTime ? cloud : local;
  const secondary = cloudTime > localTime ? local : cloud;

  const convoMap = new Map<string, LearningConversationThread>();
  for (const c of [...secondary.conversations, ...primary.conversations]) {
    const prev = convoMap.get(c.id);
    if (!prev || (c.messages?.length || 0) >= (prev.messages?.length || 0)) {
      convoMap.set(c.id, c);
    }
  }

  const miscMap = new Map<string, MisconceptionEntry>();
  for (const m of [...secondary.misconceptions, ...primary.misconceptions]) {
    miscMap.set(m.id, m);
  }

  const repMap = new Map<string, SafetyReportRecord>();
  for (const r of [...secondary.safetyReports, ...primary.safetyReports]) {
    repMap.set(r.id, r);
  }

  return {
    ...primary,
    version: Math.max(local.version || 1, cloud.version || 1),
    conversations: Array.from(convoMap.values()).slice(0, 20),
    misconceptions: Array.from(miscMap.values()).slice(0, 150),
    safetyReports: Array.from(repMap.values()).slice(0, 100),
  };
}

/**
 * Collects Study Workspace materials and flags each with explicit approval & privacy rules.
 * By default, workspace materials that are not marked private can be opted into AI context;
 * private materials are strictly withheld unless explicitly overridden by owner.
 */
export function buildCuratedSourceList(params: {
  approvedMaterialIds: string[];
  privateMaterialIds: string[];
  ownerUid?: string;
}): ApprovedMaterialSource[] {
  const ws = loadStudyWorkspaceState();
  const approvedSet = new Set(params.approvedMaterialIds);
  const privateSet = new Set(params.privateMaterialIds);

  return ws.materials.map((m) => {
    const isPrivate = privateSet.has(m.id);
    // If user hasn't picked an explicit allowlist yet, allow non-private pinned/default starter materials only when approved;
    // once approvedMaterialIds is populated, enforce exact allowlist membership.
    const isApproved = approvedSet.size > 0 ? approvedSet.has(m.id) && !isPrivate : !isPrivate;
    return {
      id: m.id,
      title: m.title,
      subject: m.subject,
      type: m.type,
      contentMarkdown: m.contentMarkdown.slice(0, 16_000),
      summary: m.summary,
      sourceTitle: m.attribution?.sourceTitle || m.title,
      sourceUrl: m.attribution?.sourceUrl,
      ownerId: params.ownerUid,
      isApprovedForAI: isApproved,
      isPrivate,
      sections: m.outline?.map((o) => ({ id: o.id, title: o.title })),
    };
  });
}

/**
 * Syncs existing Quiz Mistake Notebook entries into structured Misconception entries cleanly.
 */
export function syncMistakeNotebookToMisconceptions(
  existing: MisconceptionEntry[]
): MisconceptionEntry[] {
  const mistakes = loadSavedMistakes();
  const byQuestion = new Map<string, MisconceptionEntry>();
  for (const item of existing) {
    byQuestion.set(item.misconception.toLowerCase(), item);
  }

  const now = new Date().toISOString();
  for (const m of mistakes.slice(0, 40)) {
    const key = (m.misconceptionReason || m.userAnswer || m.question).toLowerCase();
    if (!byQuestion.has(key)) {
      byQuestion.set(key, {
        id: `misc_qm_${m.id}`,
        concept: m.topic || m.subject || 'Quiz Review',
        subject: m.subject || 'General',
        misconception: m.misconceptionReason || `Answered "${m.userAnswer}" for: ${m.question}`,
        whyLearnersThinkThis: `Chosen option "${m.userAnswer}" often arises from overlooking key constraints.`,
        correctMentalModel: `Correct model: "${m.correctAnswer}". ${m.explanation}`,
        diagnosticQuestion: m.question,
        correctionTip: m.explanation,
        occurrencesCount: Math.max(1, m.practiceAttempts || 1),
        sourceType: 'quiz_mistake',
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  return Array.from(byQuestion.values()).slice(0, 150);
}

// ----------------------------------------------------------------------------
// API Client Methods
// ----------------------------------------------------------------------------

async function fetchAssistantJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(url, init);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; success?: boolean };
  if (!res.ok) {
    throw new Error(data?.error || `Assistant request failed (${res.status}).`);
  }
  return data;
}

export async function fetchAssistantProviders(profileId?: string): Promise<{
  profiles: AIModelProfileConfig[];
  activeProfileId: string;
  quota: AIUsageQuotaStatus;
}> {
  const qs = profileId ? `?profileId=${encodeURIComponent(profileId)}` : '';
  return fetchAssistantJson(`/api/v1/assistant/providers${qs}`, { method: 'GET' });
}

export async function invokeAssistantMode<T>(params: {
  mode:
    | 'socratic_tutor'
    | 'concept_simplifier'
    | 'analogy_generator'
    | 'worked_examples'
    | 'explain_my_answer'
    | 'reading_assistant'
    | 'concept_relationships'
    | 'dynamic_scenarios'
    | 'progress_recommendations';
  modelProfileId?: string;
  subject?: string;
  academicLevel?: string;
  approvedSources: ApprovedMaterialSource[];
  explicitApprovedIds?: string[];
  payload: Record<string, unknown>;
}): Promise<{ result: T; grounding: SafetyAndGroundingEnvelope }> {
  return fetchAssistantJson('/api/v1/assistant/interact', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function sendAssistantConversationTurn(params: {
  message: string;
  topicFocus?: string;
  history: ConversationMessage[];
  modelProfileId?: string;
  subject?: string;
  academicLevel?: string;
  approvedSources: ApprovedMaterialSource[];
  explicitApprovedIds?: string[];
}): Promise<{
  result: { reply: string; suggestedFollowUps: string[] };
  grounding: SafetyAndGroundingEnvelope;
}> {
  return fetchAssistantJson('/api/v1/assistant/conversation', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function interpretStudyDiagram(params: {
  title?: string;
  learnerPrompt?: string;
  diagramSummaryText?: string;
  imageBase64?: string;
  imageMimeType?: string;
  modelProfileId?: string;
  subject?: string;
  approvedSources: ApprovedMaterialSource[];
  explicitApprovedIds?: string[];
}): Promise<{
  result: DiagramInterpretationResult;
  grounding: SafetyAndGroundingEnvelope;
}> {
  return fetchAssistantJson('/api/v1/assistant/diagram-interpret', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function stepLearningSimulation(params: {
  scenarioTheme: string;
  chosenOptionId?: string;
  customAction?: string;
  currentState?: LearningSimulationState;
  modelProfileId?: string;
  subject?: string;
  academicLevel?: string;
  approvedSources: ApprovedMaterialSource[];
  explicitApprovedIds?: string[];
}): Promise<{
  result: LearningSimulationState;
  grounding: SafetyAndGroundingEnvelope;
}> {
  return fetchAssistantJson('/api/v1/assistant/simulation', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function submitDebatePracticeTurn(params: {
  motion: string;
  learnerStance: 'pro' | 'con';
  learnerArgument: string;
  currentSession?: DebateSessionState;
  modelProfileId?: string;
  subject?: string;
  approvedSources: ApprovedMaterialSource[];
  explicitApprovedIds?: string[];
}): Promise<{
  result: DebateSessionState;
  grounding: SafetyAndGroundingEnvelope;
}> {
  return fetchAssistantJson('/api/v1/assistant/debate', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function sendVoiceCompanionTurn(params: {
  spokenTranscript: string;
  history: ConversationMessage[];
  synthesizeAudio?: boolean;
  voiceName?: string;
  modelProfileId?: string;
  subject?: string;
  approvedSources: ApprovedMaterialSource[];
  explicitApprovedIds?: string[];
}): Promise<{
  reply: string;
  suggestedFollowUps: string[];
  speechAudio?: { audioBase64?: string; mimeType?: string; fallbackToBrowser?: boolean } | null;
  grounding: SafetyAndGroundingEnvelope;
}> {
  return fetchAssistantJson('/api/v1/assistant/voice-turn', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function submitAssistantSafetyReport(params: {
  featureMode: AssistantFeatureMode;
  reportedClaim: string;
  correctionSuggestion: string;
  category: SafetyReportRecord['category'];
  providerUsed?: string;
  subject?: string;
  concept?: string;
}): Promise<{
  report: SafetyReportRecord;
  misconceptionAdded?: MisconceptionEntry;
}> {
  return fetchAssistantJson('/api/v1/assistant/safety-report', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export type {
  AnalogyGeneratorResult,
  ConceptRelationshipResult,
  ConceptSimplifierResult,
  DynamicScenarioChallenge,
  ExplainMyAnswerResult,
  LearningProgressRecommendationResult,
  ReadingAssistantResult,
  SimplificationLevel,
  SocraticTutorResult,
  WorkedExampleResult,
};
