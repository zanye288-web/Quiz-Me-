import React, { useState } from 'react';
import {
  History,
  Award,
  Calendar,
  RotateCcw,
  FileText,
  Trash2,
  Sparkles,
  AlertTriangle,
  Eye,
  Code2,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Clock,
  Plus,
  HardDriveDownload,
  Check,
} from 'lucide-react';
import { QuizResponse } from '../types/quiz';
import { soundFx } from '../utils/audio';
import { OfficialCertificateModal } from './OfficialCertificateModal';
import { Modal } from './ui/Modal';
import { MathText } from './ui/MathText';
import { startOfflineDownload, subscribeOfflineDownloads } from '../utils/downloadManager';

export interface QuizHistoryRecord {
  id: string;
  quizTitle: string;
  date: string;
  score: number;
  total: number;
  percentage: number;
  timeSpentSeconds: number;
  xpEarned: number;
  quizData: QuizResponse;
  difficulty?: string;
  persona?: string;
  flaggedCount?: number;
  answers?: Array<{
    questionId: number;
    userAnswer: string;
    isCorrect: boolean;
  }>;
}

interface HistoryViewProps {
  historyRecords: QuizHistoryRecord[];
  onReviewRecord?: (record: QuizHistoryRecord) => void;
  onRetakeRecord?: (quiz: QuizResponse) => void;
  onRetakeQuiz?: (quiz: QuizResponse) => void;
  onInspectJson?: (quiz: QuizResponse) => void;
  onDeleteRecord?: (id: string) => void;
  onClearAllHistory?: () => Promise<void> | void;
  onClearHistory?: () => Promise<void> | void;
  onLaunchNewAssessment?: () => void;
}

function formatDurationCompact(seconds?: number): string {
  const safe = Math.max(0, Math.round(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  historyRecords,
  onReviewRecord,
  onRetakeRecord,
  onRetakeQuiz,
  onInspectJson,
  onDeleteRecord,
  onClearAllHistory,
  onClearHistory,
  onLaunchNewAssessment,
}) => {
  const [selectedCertificateRecord, setSelectedCertificateRecord] = useState<QuizHistoryRecord | null>(null);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState<boolean>(false);
  const [isClearingAll, setIsClearingAll] = useState<boolean>(false);
  const [clearError, setClearError] = useState<string | null>(null);
  const [clearedBannerCount, setClearedBannerCount] = useState<number | null>(null);
  const [offlineIds, setOfflineIds] = useState<Set<string>>(new Set());

  React.useEffect(() => {
    return subscribeOfflineDownloads((recs) => {
      setOfflineIds(
        new Set(recs.filter((r) => r.status === 'completed' || r.status === 'update_available').map((r) => r.sourceId))
      );
    });
  }, []);

  const handleSaveHistoryOffline = async (record: QuizHistoryRecord) => {
    if (!record.quizData) return;
    soundFx.playSelect();
    await startOfflineDownload({
      sourceId: record.id,
      kind: 'quiz',
      title: record.quizTitle,
      subtitle: `${record.score}/${record.total} (${record.percentage}%) · ${record.difficulty || 'Standard'}`,
      includeAnswers: true,
      includeExplanations: true,
      quiz: record.quizData,
    });
  };

  const retakeHandler = onRetakeRecord || onRetakeQuiz;
  const clearAllHandler = onClearAllHistory || onClearHistory;

  const handleRetake = (record: QuizHistoryRecord) => {
    if (!retakeHandler || !record.quizData) return;
    soundFx.playClick();
    retakeHandler(record.quizData);
  };

  const handleReview = (record: QuizHistoryRecord) => {
    if (!onReviewRecord || !record.quizData) return;
    soundFx.playClick();
    onReviewRecord(record);
  };

  const handleViewCertificate = (record: QuizHistoryRecord) => {
    soundFx.playComplete();
    setSelectedCertificateRecord(record);
  };

  const handleOpenClearConfirm = () => {
    soundFx.playClick();
    setClearError(null);
    setIsClearConfirmOpen(true);
  };

  const handleConfirmClearAll = async () => {
    if (!clearAllHandler || isClearingAll) return;
    const countBeforeClear = historyRecords.length;
    setIsClearingAll(true);
    setClearError(null);

    try {
      await clearAllHandler();
      setIsClearConfirmOpen(false);
      setClearedBannerCount(countBeforeClear);
    } catch (err: any) {
      setClearError(
        err?.message ||
          'Could not clear all cloud assessment records right now. Please check your connection and try again.'
      );
    } finally {
      setIsClearingAll(false);
    }
  };

  const previewRecords = historyRecords.slice(0, 3);
  const remainingPreviewCount = Math.max(0, historyRecords.length - previewRecords.length);

  return (
    <div className="max-w-7xl mx-auto py-1 sm:py-2 space-y-6 pb-10">
      {/* Header Banner */}
      <div className="rounded-3xl p-6 sm:p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-200">
              <History className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-300" />
              <span>Quiz Archives</span>
              {historyRecords.length > 0 && (
                <span className="ml-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-[11px] font-bold text-slate-800 dark:text-indigo-100">
                  {historyRecords.length} {historyRecords.length === 1 ? 'record' : 'records'}
                </span>
              )}
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight text-balance">
              Past Quizzes &amp; Results
            </h2>
            <p className="text-sm text-slate-600 dark:text-indigo-100/90 font-medium">
              Review your previous scores, retake any test to improve your accuracy, or view official certificates.
            </p>
          </div>

          {historyRecords.length > 0 && clearAllHandler && (
            <button
              type="button"
              onClick={handleOpenClearConfirm}
              disabled={isClearingAll}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-white/10 hover:bg-rose-600 text-slate-800 dark:text-white hover:text-white border border-slate-200 dark:border-white/15 hover:border-rose-500 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" />
              <span>Clear All</span>
            </button>
          )}
        </div>
      </div>

      {/* Confirmation Feedback Banner After Clearing */}
      {clearedBannerCount !== null && historyRecords.length === 0 && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 flex items-center justify-between gap-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              Cleared {clearedBannerCount} assessment {clearedBannerCount === 1 ? 'record' : 'records'} from your history.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setClearedBannerCount(null)}
            className="text-emerald-700 dark:text-emerald-300 hover:underline font-bold shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* History Records List */}
      {historyRecords.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 sm:p-12 text-center shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 mx-auto flex items-center justify-center">
            <Sparkles className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
              No assessment records yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
              No completed quizzes yet. Generate or upload a quiz to see your results, breakdowns, and certificates recorded here.
            </p>
          </div>
          {onLaunchNewAssessment && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onLaunchNewAssessment();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Start New Assessment</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {historyRecords.map((record) => (
            <div
              key={record.id}
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm hover:border-indigo-300 dark:hover:border-indigo-700 transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-extrabold text-base text-slate-900 dark:text-white break-words">
                    <MathText text={record.quizTitle} />
                  </h3>
                  <span
                    className={`text-xs font-black px-2.5 py-0.5 rounded-full shrink-0 ${
                      record.percentage >= 80
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        : record.percentage >= 60
                        ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {record.percentage}%
                  </span>
                  {record.difficulty && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                      {record.difficulty}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    {record.date}
                  </span>
                  <span>•</span>
                  <span>
                    {record.score} / {record.total} correct
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {formatDurationCompact(record.timeSpentSeconds)}
                  </span>
                  <span>•</span>
                  <span>+{record.xpEarned} XP</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto shrink-0">
                {onReviewRecord && record.quizData && (
                  <button
                    type="button"
                    onClick={() => handleReview(record)}
                    className="flex-1 sm:flex-none px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
                    <span>Review</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleViewCertificate(record)}
                  className="flex-1 sm:flex-none px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Award className="w-4 h-4 text-indigo-500" />
                  <span>Certificate</span>
                </button>

                {retakeHandler && record.quizData && (
                  <button
                    type="button"
                    onClick={() => handleRetake(record)}
                    className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retake</span>
                  </button>
                )}

                {onInspectJson && record.quizData && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      onInspectJson(record.quizData);
                    }}
                    title="Inspect Quiz JSON"
                    aria-label={`Inspect JSON for ${record.quizTitle}`}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 transition-colors cursor-pointer"
                  >
                    <Code2 className="w-4 h-4" />
                  </button>
                )}

                {record.quizData && (
                  <button
                    type="button"
                    onClick={() => void handleSaveHistoryOffline(record)}
                    title={offlineIds.has(record.id) ? 'Saved Offline' : 'Save Offline'}
                    aria-label={`Save ${record.quizTitle} offline`}
                    className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                      offlineIds.has(record.id)
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300'
                    }`}
                  >
                    {offlineIds.has(record.id) ? <Check className="w-4 h-4" /> : <HardDriveDownload className="w-4 h-4" />}
                  </button>
                )}

                {onDeleteRecord && (
                  <button
                    type="button"
                    onClick={() => onDeleteRecord(record.id)}
                    title="Delete record"
                    aria-label={`Delete ${record.quizTitle}`}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-300 dark:hover:border-rose-800 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Secondary Confirmation Modal for Clear-All Assessment Records */}
      <Modal
        isOpen={isClearConfirmOpen}
        onClose={() => {
          if (!isClearingAll) {
            setClearError(null);
            setIsClearConfirmOpen(false);
          }
        }}
        title={
          <span className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <span>Clear All Assessment Records?</span>
          </span>
        }
        description="Secondary confirmation required before permanently removing your saved history."
        maxWidth="md"
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/30 p-4 space-y-2">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs leading-relaxed text-rose-900 dark:text-rose-200">
                <p className="font-bold">
                  This will permanently delete all {historyRecords.length} assessment{' '}
                  {historyRecords.length === 1 ? 'record' : 'records'} from this device and your synced account.
                </p>
                <p className="text-rose-700/90 dark:text-rose-300/90">
                  Saved scores, timestamps, question-by-question answer logs, and past certificates will no longer be recoverable. Your overall XP, rank, and unlocked badges will remain intact.
                </p>
              </div>
            </div>
          </div>

          {previewRecords.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-3.5 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                <span>Records Queued for Deletion</span>
              </div>
              <ul className="space-y-1.5">
                {previewRecords.map((rec) => (
                  <li
                    key={rec.id}
                    className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300"
                  >
                    <span className="truncate font-semibold"><MathText text={rec.quizTitle} /></span>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
                      {rec.percentage}% · {rec.date}
                    </span>
                  </li>
                ))}
              </ul>
              {remainingPreviewCount > 0 && (
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/80 dark:border-slate-800">
                  + {remainingPreviewCount} more {remainingPreviewCount === 1 ? 'record' : 'records'}
                </p>
              )}
            </div>
          )}

          {clearError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300"
            >
              {clearError}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              autoFocus
              disabled={isClearingAll}
              onClick={() => {
                soundFx.playClick();
                setClearError(null);
                setIsClearConfirmOpen(false);
              }}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              Keep Records
            </button>
            <button
              type="button"
              disabled={isClearingAll}
              onClick={handleConfirmClearAll}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              {isClearingAll ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Clearing Records...</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" />
                  <span>Delete All ({historyRecords.length})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>

      {/* Certificate Modal */}
      {selectedCertificateRecord && (
        <OfficialCertificateModal
          quizTitle={selectedCertificateRecord.quizTitle}
          score={selectedCertificateRecord.score}
          total={selectedCertificateRecord.total}
          percentage={selectedCertificateRecord.percentage}
          date={selectedCertificateRecord.date}
          onClose={() => setSelectedCertificateRecord(null)}
        />
      )}
    </div>
  );
};
