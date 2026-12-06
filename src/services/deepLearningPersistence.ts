// ============================================================================
// PHASE 5 — DEEP LEARNING & INTERACTIVE CONTENT PERSISTENCE
// Local-first state management with Firestore cloud sync and Study Workspace
// direct note integration.
// ============================================================================

import type {
  AudioLessonItem,
  BibliographyEntry,
  DeepLearningWorkspaceState,
  ExperimentTrialRecord,
} from '../types/deepLearning';
import {
  STARTER_AUDIO_LESSONS,
  STARTER_BIBLIOGRAPHY,
  deduplicateBibliography,
} from './deepLearningEngines';
import {
  createStudyMaterial,
  loadStudyWorkspaceState,
  saveStudyWorkspaceState,
} from './studyWorkspaceEngine';

export const DEEP_LEARNING_STORAGE_KEY = 'quizme_deep_learning_v1';

export function createDefaultDeepLearningState(): DeepLearningWorkspaceState {
  const now = new Date().toISOString();
  return {
    version: 1,
    experimentHypotheses: {},
    experimentTrials: [],
    bibliography: STARTER_BIBLIOGRAPHY.map((b) => ({ ...b })),
    audioLessons: STARTER_AUDIO_LESSONS.map((l) => ({
      ...l,
      segments: l.segments.map((s) => ({ ...s })),
    })),
    pronunciationHistory: [],
    completedCheckpoints: {},
    savedResearchNotes: [],
    dictatedNotesCount: 0,
    updatedAt: now,
  };
}

export function loadDeepLearningState(): DeepLearningWorkspaceState {
  const fallback = createDefaultDeepLearningState();
  const storage = (globalThis as unknown as { localStorage?: Storage }).localStorage;
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(DEEP_LEARNING_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<DeepLearningWorkspaceState>;
    return {
      ...fallback,
      ...parsed,
      version: typeof parsed.version === 'number' ? parsed.version : 1,
      bibliography:
        Array.isArray(parsed.bibliography) && parsed.bibliography.length > 0
          ? parsed.bibliography
          : fallback.bibliography,
      audioLessons:
        Array.isArray(parsed.audioLessons) && parsed.audioLessons.length > 0
          ? parsed.audioLessons
          : fallback.audioLessons,
      experimentTrials: Array.isArray(parsed.experimentTrials) ? parsed.experimentTrials : [],
      pronunciationHistory: Array.isArray(parsed.pronunciationHistory)
        ? parsed.pronunciationHistory
        : [],
      savedResearchNotes: Array.isArray(parsed.savedResearchNotes)
        ? parsed.savedResearchNotes
        : [],
      completedCheckpoints: parsed.completedCheckpoints || {},
      experimentHypotheses: parsed.experimentHypotheses || {},
      dictatedNotesCount: Number(parsed.dictatedNotesCount || 0),
    };
  } catch {
    return fallback;
  }
}

export function saveDeepLearningState(state: DeepLearningWorkspaceState): DeepLearningWorkspaceState {
  const updated: DeepLearningWorkspaceState = {
    ...state,
    version: typeof state.version === 'number' ? state.version : 1,
    updatedAt: new Date().toISOString(),
  };
  const storage = (globalThis as unknown as { localStorage?: Storage }).localStorage;
  if (storage) {
    try {
      storage.setItem(DEEP_LEARNING_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage quota errors
    }
  }
  return updated;
}

export function mergeDeepLearningStates(
  local: DeepLearningWorkspaceState,
  cloud: DeepLearningWorkspaceState | null | undefined
): DeepLearningWorkspaceState {
  if (!cloud) return local;
  const { unique: mergedBib } = deduplicateBibliography([
    ...(local.bibliography || []),
    ...(cloud.bibliography || []),
  ]);

  const lessonMap = new Map<string, AudioLessonItem>();
  for (const l of [...(cloud.audioLessons || []), ...(local.audioLessons || [])]) {
    if (l?.id) lessonMap.set(l.id, l);
  }

  const trialMap = new Map<string, ExperimentTrialRecord>();
  for (const t of [...(cloud.experimentTrials || []), ...(local.experimentTrials || [])]) {
    if (t?.id) trialMap.set(t.id, t);
  }

  return {
    version: Math.max(local.version || 1, cloud.version || 1),
    experimentHypotheses: {
      ...(cloud.experimentHypotheses || {}),
      ...(local.experimentHypotheses || {}),
    },
    experimentTrials: Array.from(trialMap.values()).slice(0, 80),
    bibliography: mergedBib.slice(0, 120),
    audioLessons: Array.from(lessonMap.values()).slice(0, 30),
    pronunciationHistory: [
      ...(local.pronunciationHistory || []),
      ...(cloud.pronunciationHistory || []),
    ].slice(0, 60),
    completedCheckpoints: {
      ...(cloud.completedCheckpoints || {}),
      ...(local.completedCheckpoints || {}),
    },
    savedResearchNotes: [
      ...(local.savedResearchNotes || []),
      ...(cloud.savedResearchNotes || []),
    ].slice(0, 60),
    dictatedNotesCount: Math.max(
      local.dictatedNotesCount || 0,
      cloud.dictatedNotesCount || 0
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function addOrUpdateBibliographyEntry(
  state: DeepLearningWorkspaceState,
  input: Omit<BibliographyEntry, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): { state: DeepLearningWorkspaceState; entry: BibliographyEntry } {
  const now = new Date().toISOString();
  const existing = input.id ? state.bibliography.find((b) => b.id === input.id) : undefined;
  const entry: BibliographyEntry = {
    ...input,
    id: existing?.id || `bib_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    authors: input.authors.length ? input.authors : ['Anonymous Scholar'],
    tags: input.tags || [],
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  const nextList = existing
    ? state.bibliography.map((b) => (b.id === existing.id ? entry : b))
    : [entry, ...state.bibliography];

  return {
    entry,
    state: saveDeepLearningState({
      ...state,
      bibliography: nextList,
    }),
  };
}

export function deleteBibliographyEntry(
  state: DeepLearningWorkspaceState,
  id: string
): DeepLearningWorkspaceState {
  return saveDeepLearningState({
    ...state,
    bibliography: state.bibliography.filter((b) => b.id !== id),
  });
}

export function saveDictatedOrResearchNoteToWorkspace(params: {
  title: string;
  subject: string;
  markdownBody: string;
  tags?: string[];
  citationText?: string;
}): { materialId: string; title: string } {
  const ws = loadStudyWorkspaceState();
  const defaultNotebookId = ws.notebooks[0]?.id || 'nb_general_study';
  const result = createStudyMaterial(ws, {
    type: 'note',
    title: params.title.trim() || 'Voice Study Note',
    subject: params.subject.trim() || 'General Study',
    notebookId: defaultNotebookId,
    tags: params.tags || ['voice-notes', 'phase5'],
    contentMarkdown: params.markdownBody,
    attribution: {
      sourceType: 'authored',
      sourceTitle: params.title.trim() || 'Voice Study Note',
      citationText: params.citationText || 'Created via Speech-to-Text & Research Workspace',
    },
  });
  saveStudyWorkspaceState(result.state);
  return { materialId: result.material.id, title: result.material.title };
}
