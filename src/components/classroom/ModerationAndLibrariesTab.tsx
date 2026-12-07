import React, { useState } from 'react';
import {
  BookMarked,
  CheckCircle2,
  Plus,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type { DifficultyType, Question, QuizResponse } from '../../types/quiz';
import type { ExamBoard } from '../../types/examinerIntelligence';
import type {
  ModerationQueueItem,
  ModerationStatus,
  TeacherClass,
  TeacherQuestionLibrary,
} from '../../types/teacherWorkspace';
import { buildQuizFromLibraryItems } from '../../utils/teacherWorkspaceEngine';

interface ModerationAndLibrariesTabProps {
  activeClass: TeacherClass | null;
  moderationQueue: ModerationQueueItem[];
  libraries: TeacherQuestionLibrary[];
  savedQuizzes: QuizResponse[];
  activeQuiz: QuizResponse | null;
  onSubmitForModeration: (params: {
    classId?: string;
    subject: string;
    topic: string;
    questionText: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
    difficulty: DifficultyType;
  }) => void;
  onReviewModerationItem: (params: {
    itemId: string;
    decision: Exclude<ModerationStatus, 'pending'>;
    note: string;
  }) => void;
  onCreateLibrary: (params: {
    name: string;
    subject: string;
    examBoard: ExamBoard;
    description: string;
    visibility: TeacherQuestionLibrary['visibility'];
  }) => void;
  onAddQuestionsToLibrary: (libraryId: string, questions: Question[], subject: string) => void;
  onScheduleQuizFromLibrary: (quiz: QuizResponse) => void;
  onOpenQuestionBank?: () => void;
  onOpenQualityAudit?: () => void;
}

export const ModerationAndLibrariesTab: React.FC<ModerationAndLibrariesTabProps> = ({
  activeClass,
  moderationQueue,
  libraries,
  savedQuizzes,
  activeQuiz,
  onSubmitForModeration,
  onReviewModerationItem,
  onCreateLibrary,
  onAddQuestionsToLibrary,
  onScheduleQuizFromLibrary,
  onOpenQuestionBank,
  onOpenQualityAudit,
}) => {
  const [modStem, setModStem] = useState('');
  const [modAnswer, setModAnswer] = useState('');
  const [modDistractors, setModDistractors] = useState('');
  const [modExplanation, setModExplanation] = useState('');
  const [modTopic, setModTopic] = useState('Core Concepts');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const [libName, setLibName] = useState('');
  const [libSubject, setLibSubject] = useState(activeClass?.subject || 'Physics');
  const [libVisibility, setLibVisibility] = useState<TeacherQuestionLibrary['visibility']>('private');
  const [selectedLibraryId, setSelectedLibraryId] = useState<string>(libraries[0]?.id || '');

  const selectedLibrary = libraries.find((l) => l.id === selectedLibraryId) || libraries[0] || null;

  const handleSubmitMod = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modStem.trim() || !modAnswer.trim()) return;
    const distractors = modDistractors
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean);
    const options = Array.from(new Set([modAnswer.trim(), ...distractors])).slice(0, 5);
    onSubmitForModeration({
      classId: activeClass?.id,
      subject: activeClass?.subject || 'General',
      topic: modTopic.trim() || 'Core Concepts',
      questionText: modStem.trim(),
      options: options.length >= 2 ? options : [modAnswer.trim(), 'Option B', 'Option C', 'Option D'],
      correctAnswer: modAnswer.trim(),
      explanation: modExplanation.trim() || 'Verified explanation.',
      difficulty: 'Intermediate',
    });
    setModStem('');
    setModAnswer('');
    setModDistractors('');
    setModExplanation('');
  };

  const handleCreateLibSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!libName.trim()) return;
    onCreateLibrary({
      name: libName.trim(),
      subject: libSubject.trim() || 'General',
      examBoard: activeClass?.examBoard || 'National_Standard',
      description: 'Teacher curated bank',
      visibility: libVisibility,
    });
    setLibName('');
  };

  const handleImportActiveQuiz = () => {
    if (!selectedLibrary) return;
    const source = activeQuiz || savedQuizzes[0];
    if (!source?.questions?.length) return;
    onAddQuestionsToLibrary(selectedLibrary.id, source.questions, selectedLibrary.subject);
  };

  return (
    <div className="space-y-6">
      {/* 11. Question Moderation Queue */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Question Moderation & Quality Gate
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pre-audits submitted questions using Phase 15 Quality Diagnostics and logs every moderation action.
            </p>
          </div>
          {onOpenQualityAudit && (
            <button
              type="button"
              onClick={onOpenQualityAudit}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Open Full Quality Audit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmitMod} className="grid grid-cols-1 md:grid-cols-2 gap-2.5 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 rounded-lg p-3.5">
          <input
            type="text"
            value={modStem}
            onChange={(e) => setModStem(e.target.value)}
            placeholder="Submit question stem for moderation *"
            className="md:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            required
          />
          <input
            type="text"
            value={modAnswer}
            onChange={(e) => setModAnswer(e.target.value)}
            placeholder="Correct answer *"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            required
          />
          <input
            type="text"
            value={modDistractors}
            onChange={(e) => setModDistractors(e.target.value)}
            placeholder="Comma-separated distractors"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
          <input
            type="text"
            value={modExplanation}
            onChange={(e) => setModExplanation(e.target.value)}
            placeholder="Explanation / marking rationale"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={modTopic}
              onChange={(e) => setModTopic(e.target.value)}
              placeholder="Topic"
              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap"
            >
              Submit to Queue
            </button>
          </div>
        </form>

        <div className="space-y-3">
          {moderationQueue.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">
              Moderation queue is clear.
            </p>
          ) : (
            moderationQueue.map((item) => (
              <div
                key={item.id}
                className="border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.question.question}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {item.subject} · {item.topic} · Audit {item.qualityScore ?? '—'}/100 ({item.qualityGrade || '—'}) · Status:{' '}
                      <span className="font-semibold capitalize">{item.status.replace('_', ' ')}</span>
                    </p>
                  </div>
                  <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                    Key: {item.question.correctAnswer}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={reviewNotes[item.id] ?? item.moderatorNote ?? ''}
                    onChange={(e) =>
                      setReviewNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder="Moderator rationale..."
                    className="flex-1 min-w-[180px] px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onReviewModerationItem({
                        itemId: item.id,
                        decision: 'approved',
                        note: reviewNotes[item.id] || 'Approved for assessment library.',
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onReviewModerationItem({
                        itemId: item.id,
                        decision: 'revision_requested',
                        note: reviewNotes[item.id] || 'Clarify stem or distractors.',
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Revise
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onReviewModerationItem({
                        itemId: item.id,
                        decision: 'rejected',
                        note: reviewNotes[item.id] || 'Rejected by moderation.',
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium"
                  >
                    <XCircle className="w-3 h-3" />
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 12. Teacher Question Libraries */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BookMarked className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Teacher Question Libraries
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Organize curated questions by subject/board and assemble assessments directly.
            </p>
          </div>
          {onOpenQuestionBank && (
            <button
              type="button"
              onClick={onOpenQuestionBank}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Open Global Question Bank
            </button>
          )}
        </div>

        <form onSubmit={handleCreateLibSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <input
            type="text"
            value={libName}
            onChange={(e) => setLibName(e.target.value)}
            placeholder="New library title *"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            required
          />
          <input
            type="text"
            value={libSubject}
            onChange={(e) => setLibSubject(e.target.value)}
            placeholder="Subject"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
          />
          <select
            value={libVisibility}
            onChange={(e) =>
              setLibVisibility(e.target.value as TeacherQuestionLibrary['visibility'])
            }
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
          >
            <option value="private">Private (Teacher Only)</option>
            <option value="department">Department Shared</option>
            <option value="class_shared">Class Shared</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-indigo-600 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Library
          </button>
        </form>

        {libraries.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={selectedLibrary?.id || ''}
                onChange={(e) => setSelectedLibraryId(e.target.value)}
                aria-label="Select teacher question library"
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
              >
                {libraries.map((lib) => (
                  <option key={lib.id} value={lib.id}>
                    {lib.name} ({lib.items.length} items) · {lib.subject}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                {(activeQuiz || savedQuizzes.length > 0) && selectedLibrary && (
                  <button
                    type="button"
                    onClick={handleImportActiveQuiz}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    Import Questions from {(activeQuiz || savedQuizzes[0]).quiz_title.slice(0, 22)}
                  </button>
                )}
                {selectedLibrary && selectedLibrary.items.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onScheduleQuizFromLibrary(
                        buildQuizFromLibraryItems({
                          title: `${selectedLibrary.name} Quiz`,
                          subject: selectedLibrary.subject,
                          libraryItems: selectedLibrary.items,
                          teacherName: selectedLibrary.ownerName,
                        })
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    Use Library in Assignment
                  </button>
                )}
              </div>
            </div>

            {selectedLibrary && (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {selectedLibrary.items.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">
                    No questions saved in {selectedLibrary.name} yet.
                  </p>
                ) : (
                  selectedLibrary.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 text-xs"
                    >
                      <div>
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {item.question.question}
                        </p>
                        <p className="text-slate-500 mt-0.5 tabular-nums">
                          {item.topic} · {item.difficulty} · Quality {item.lastQualityScore ?? '—'}/100
                        </p>
                      </div>
                      <span className="font-mono text-emerald-700 dark:text-emerald-400 shrink-0">
                        {item.question.correct_answer}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
