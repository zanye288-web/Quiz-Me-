import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  RefreshCw,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import { parseFriendlyError, FriendlyErrorCode } from '../../utils/friendlyErrors';

export interface FriendlyErrorAlertProps {
  error: unknown;
  contextLabel?: string;
  variant?: 'error' | 'warning';
  compact?: boolean;
  isRetrying?: boolean;
  onRetry?: () => void;
  retryLabel?: string;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  onDismiss?: () => void;
  className?: string;
}

function getErrorIcon(code: FriendlyErrorCode, isWarning: boolean) {
  if (isWarning) return AlertTriangle;
  switch (code) {
    case 'OFFLINE':
      return WifiOff;
    case 'TIMEOUT':
    case 'SERVICE_BUSY':
    case 'RATE_LIMITED':
      return Clock;
    case 'UNAUTHORIZED':
    case 'CONFIG_MISSING':
      return ShieldAlert;
    default:
      return AlertTriangle;
  }
}

export const FriendlyErrorAlert: React.FC<FriendlyErrorAlertProps> = ({
  error,
  contextLabel,
  variant = 'error',
  compact = false,
  isRetrying = false,
  onRetry,
  retryLabel = 'Try Again',
  secondaryAction,
  onDismiss,
  className = '',
}) => {
  const [showDetails, setShowDetails] = useState(false);

  const parsed = useMemo(
    () => parseFriendlyError(error, contextLabel),
    [error, contextLabel]
  );

  if (!error) return null;

  const isWarning = variant === 'warning';
  const Icon = getErrorIcon(parsed.code, isWarning);

  const palette = isWarning
    ? {
        surface:
          'bg-amber-50/95 dark:bg-amber-950/55 border-amber-300/80 dark:border-amber-700/60',
        iconBox:
          'bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-700/60',
        title: 'text-amber-950 dark:text-amber-100',
        body: 'text-amber-900/90 dark:text-amber-200/90',
        hint: 'text-amber-800/80 dark:text-amber-300/80',
        retryBtn:
          'bg-amber-600 hover:bg-amber-500 text-white shadow-sm shadow-amber-900/20',
        ghostBtn:
          'bg-white/80 dark:bg-amber-900/40 hover:bg-amber-100 dark:hover:bg-amber-900/70 text-amber-900 dark:text-amber-100 border-amber-300/70 dark:border-amber-700/60',
        detailsBox:
          'bg-amber-100/70 dark:bg-slate-950/60 border-amber-200 dark:border-amber-800/60 text-amber-950 dark:text-amber-200',
      }
    : {
        surface:
          'bg-rose-50/95 dark:bg-rose-950/60 border-rose-300/80 dark:border-rose-700/60',
        iconBox:
          'bg-rose-100 dark:bg-rose-900/65 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-700/60',
        title: 'text-rose-950 dark:text-rose-50',
        body: 'text-rose-900/90 dark:text-rose-100/90',
        hint: 'text-rose-800/80 dark:text-rose-200/75',
        retryBtn:
          'bg-rose-600 hover:bg-rose-500 text-white shadow-sm shadow-rose-950/25',
        ghostBtn:
          'bg-white/80 dark:bg-rose-900/40 hover:bg-rose-100 dark:hover:bg-rose-900/70 text-rose-900 dark:text-rose-100 border-rose-300/70 dark:border-rose-700/60',
        detailsBox:
          'bg-rose-100/70 dark:bg-slate-950/60 border-rose-200 dark:border-rose-800/60 text-rose-950 dark:text-rose-200',
      };

  const canRetry = Boolean(onRetry && (parsed.retryable || variant === 'warning'));

  return (
    <div
      role="alert"
      aria-live="polite"
      className={`w-full rounded-2xl border backdrop-blur-md shadow-sm transition-all ${palette.surface} ${
        compact ? 'p-3 sm:p-3.5' : 'p-4 sm:p-5'
      } ${className}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div
            className={`shrink-0 flex items-center justify-center rounded-xl border ${
              compact ? 'w-9 h-9' : 'w-10 h-10'
            } ${palette.iconBox}`}
            aria-hidden="true"
          >
            <Icon className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <h4
                className={`font-bold tracking-tight leading-snug break-words ${
                  compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'
                } ${palette.title}`}
              >
                {parsed.title}
              </h4>

              {onDismiss && (
                <button
                  type="button"
                  onClick={onDismiss}
                  aria-label="Dismiss message"
                  className={`sm:hidden shrink-0 -mt-1 -mr-1 w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${palette.hint} hover:bg-black/5 dark:hover:bg-white/10`}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <p
              className={`leading-relaxed break-words ${
                compact ? 'text-xs' : 'text-xs sm:text-sm'
              } ${palette.body}`}
            >
              {parsed.summary}
            </p>

            {!compact && parsed.suggestion && (
              <p className={`text-xs leading-relaxed break-words ${palette.hint}`}>
                {parsed.suggestion}
              </p>
            )}
          </div>
        </div>

        {(canRetry || secondaryAction || onDismiss || parsed.technicalDetails) && (
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0 pt-0.5 sm:pt-0">
            {canRetry && onRetry && (
              <button
                type="button"
                onClick={onRetry}
                disabled={isRetrying}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${palette.retryBtn}`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
                <span>{isRetrying ? 'Retrying...' : retryLabel}</span>
              </button>
            )}

            {secondaryAction && (
              <button
                type="button"
                onClick={secondaryAction.onClick}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold border inline-flex items-center justify-center whitespace-nowrap shrink-0 transition-colors cursor-pointer ${palette.ghostBtn}`}
              >
                {secondaryAction.label}
              </button>
            )}

            {parsed.technicalDetails && (
              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                aria-expanded={showDetails}
                className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium border inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${palette.ghostBtn}`}
              >
                <span>{showDetails ? 'Hide details' : 'Details'}</span>
                {showDetails ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}

            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Dismiss message"
                className={`hidden sm:inline-flex min-h-[40px] min-w-[40px] px-2.5 py-2 rounded-xl border items-center justify-center whitespace-nowrap shrink-0 transition-colors cursor-pointer ${palette.ghostBtn}`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {showDetails && parsed.technicalDetails && (
        <div
          className={`mt-3 rounded-xl border p-3 font-mono text-[11px] leading-relaxed break-words overflow-x-auto ${palette.detailsBox}`}
        >
          {parsed.technicalDetails}
        </div>
      )}
    </div>
  );
};

export default FriendlyErrorAlert;
