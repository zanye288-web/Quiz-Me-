import { apiFetch } from '../lib/apiClient';
import type {
  QuestionBankAnalyticsSummary,
  QuestionBankFormatType,
  QuestionBankItem,
  QuestionBankJob,
  QuestionBankSettings,
  QuestionBankStatus,
  QuestionBankVersion,
  QuestionVariationRequest,
  QuizAssemblyRequest,
  QuizAssemblyResult,
} from '../types/questionBank';
import type { DifficultyType } from '../types/quiz';

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.success === false) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface ListQuestionsFilterParams {
  search?: string;
  subject?: string;
  topic?: string;
  difficulty?: string;
  status?: string;
  questionType?: string;
  variationType?: string;
  sortBy?: 'recent' | 'most_used' | 'least_used' | 'validation_score';
  limit?: number;
  offset?: number;
}

export async function fetchQuestionBankSummary(refresh = false): Promise<QuestionBankAnalyticsSummary> {
  const res = await apiFetch(`/api/question-bank/summary${refresh ? '?refresh=1' : ''}`);
  const data = await parseJsonResponse<{ summary: QuestionBankAnalyticsSummary }>(res);
  return data.summary;
}

export async function listQuestionBankQuestions(
  params: ListQuestionsFilterParams = {}
): Promise<{ items: QuestionBankItem[]; total: number }> {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.subject && params.subject !== 'All') qs.set('subject', params.subject);
  if (params.topic && params.topic !== 'All') qs.set('topic', params.topic);
  if (params.difficulty && params.difficulty !== 'All') qs.set('difficulty', params.difficulty);
  if (params.status && params.status !== 'All') qs.set('status', params.status);
  if (params.questionType && params.questionType !== 'All') qs.set('questionType', params.questionType);
  if (params.variationType && params.variationType !== 'All') qs.set('variationType', params.variationType);
  if (params.sortBy) qs.set('sortBy', params.sortBy);
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset !== undefined) qs.set('offset', String(params.offset));

  const res = await apiFetch(`/api/question-bank/questions?${qs.toString()}`);
  const data = await parseJsonResponse<{ items: QuestionBankItem[]; total: number }>(res);
  return { items: data.items || [], total: data.total ?? 0 };
}

export async function fetchQuestionTreeAndHistory(id: string): Promise<{
  item: QuestionBankItem;
  parent: QuestionBankItem | null;
  family: QuestionBankItem[];
  versions: QuestionBankVersion[];
}> {
  const res = await apiFetch(`/api/question-bank/questions/${encodeURIComponent(id)}/tree`);
  const data = await parseJsonResponse<{
    item: QuestionBankItem;
    parent: QuestionBankItem | null;
    family: QuestionBankItem[];
    versions: QuestionBankVersion[];
  }>(res);
  return data;
}

export interface CreateQuestionBankPayload {
  question: string;
  questionType: QuestionBankFormatType;
  options?: string[] | null;
  correctAnswer: string;
  explanation: string;
  subject: string;
  topic: string;
  subtopic?: string | null;
  category?: string;
  collectionName?: string;
  difficulty: DifficultyType;
  cognitiveLevel?: string;
  parentQuestionId?: string | null;
  learningObjectives?: string[];
  conceptsTested?: string[];
  sourceReference?: string;
  curriculumReference?: string | null;
  hint?: string | null;
  status?: QuestionBankStatus;
  runValidation?: boolean;
}

export async function createQuestionBankEntry(payload: CreateQuestionBankPayload): Promise<QuestionBankItem> {
  const res = await apiFetch('/api/question-bank/questions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<{ item: QuestionBankItem }>(res);
  return data.item;
}

export async function updateQuestionBankEntry(
  id: string,
  updates: Partial<CreateQuestionBankPayload> & { changeSummary?: string }
): Promise<QuestionBankItem> {
  const res = await apiFetch(`/api/question-bank/questions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  const data = await parseJsonResponse<{ item: QuestionBankItem }>(res);
  return data.item;
}

export async function restoreQuestionBankVersion(
  questionId: string,
  versionId: string
): Promise<QuestionBankItem> {
  const res = await apiFetch(
    `/api/question-bank/questions/${encodeURIComponent(questionId)}/restore/${encodeURIComponent(versionId)}`,
    { method: 'POST' }
  );
  const data = await parseJsonResponse<{ item: QuestionBankItem }>(res);
  return data.item;
}

export async function executeBulkQuestionBankAction(
  ids: string[],
  action: 'approve' | 'reject' | 'archive' | 'restore' | 'delete' | 'validate'
): Promise<{ updatedCount: number; deletedCount: number }> {
  const res = await apiFetch('/api/question-bank/questions/bulk-action', {
    method: 'POST',
    body: JSON.stringify({ ids, action }),
  });
  return parseJsonResponse<{ updatedCount: number; deletedCount: number }>(res);
}

export async function generateQuestionVariation(
  parentId: string,
  req: QuestionVariationRequest
): Promise<QuestionBankItem> {
  const res = await apiFetch(`/api/question-bank/questions/${encodeURIComponent(parentId)}/transform`, {
    method: 'POST',
    body: JSON.stringify(req),
  });
  const data = await parseJsonResponse<{ item: QuestionBankItem }>(res);
  return data.item;
}

export async function revalidateQuestionBankItem(id: string): Promise<QuestionBankItem> {
  const res = await apiFetch(`/api/question-bank/questions/${encodeURIComponent(id)}/validate`, {
    method: 'POST',
  });
  const data = await parseJsonResponse<{ item: QuestionBankItem }>(res);
  return data.item;
}

export async function triggerContinuousGenerationJob(payload: {
  jobType: 'batch_generate' | 'fill_gaps' | 'batch_validate';
  subject?: string;
  topic?: string;
  difficulty?: DifficultyType;
  requestedCount?: number;
  curriculumReference?: string;
}): Promise<QuestionBankJob> {
  const res = await apiFetch('/api/question-bank/generate-continuous', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<{ job: QuestionBankJob }>(res);
  return data.job;
}

export async function listQuestionBankJobs(limit = 20): Promise<QuestionBankJob[]> {
  const res = await apiFetch(`/api/question-bank/jobs?limit=${limit}`);
  const data = await parseJsonResponse<{ jobs: QuestionBankJob[] }>(res);
  return data.jobs || [];
}

export async function assembleIntelligentQuizFromBank(
  req: QuizAssemblyRequest
): Promise<QuizAssemblyResult> {
  const res = await apiFetch('/api/question-bank/assemble-quiz', {
    method: 'POST',
    body: JSON.stringify(req),
  });
  return parseJsonResponse<QuizAssemblyResult>(res);
}

export async function recordQuestionBankExposure(payload: {
  userId?: string;
  quizId?: string;
  outcomes: Array<{
    questionId: string;
    isCorrect: boolean;
    subject?: string;
    topic?: string;
  }>;
}): Promise<{ recordedCount: number }> {
  const res = await apiFetch('/api/question-bank/exposure', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ recordedCount: number }>(res);
}

export async function fetchQuestionBankSettings(): Promise<QuestionBankSettings> {
  const res = await apiFetch('/api/question-bank/settings');
  const data = await parseJsonResponse<{ settings: QuestionBankSettings }>(res);
  return data.settings;
}

export async function updateQuestionBankSettings(
  updates: Partial<QuestionBankSettings>
): Promise<QuestionBankSettings> {
  const res = await apiFetch('/api/question-bank/settings', {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
  const data = await parseJsonResponse<{ settings: QuestionBankSettings }>(res);
  return data.settings;
}

export async function downloadQuestionBankBackup(): Promise<unknown> {
  const res = await apiFetch('/api/question-bank/backup');
  const data = await parseJsonResponse<{ backup: unknown }>(res);
  return data.backup;
}

export async function restoreQuestionBankBackup(backup: { items?: unknown[] }): Promise<{
  restoredCount: number;
  skippedCount: number;
}> {
  const res = await apiFetch('/api/question-bank/restore-backup', {
    method: 'POST',
    body: JSON.stringify(backup),
  });
  return parseJsonResponse<{ restoredCount: number; skippedCount: number }>(res);
}
