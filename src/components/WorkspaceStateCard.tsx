import React from 'react';
import { AlertCircle, Inbox, Loader2 } from 'lucide-react';

export interface WorkspaceStateCardProps {
  variant: 'empty' | 'loading' | 'error';
  title: string;
  description: string;
  compact?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

export const WorkspaceStateCard: React.FC<WorkspaceStateCardProps> = ({
  variant,
  title,
  description,
  compact = false,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
}) => {
  const iconNode =
    variant === 'loading' ? (
      <Loader2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400 animate-spin" />
    ) : variant === 'error' ? (
      <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
    ) : (
      <Inbox className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
    );

  const iconBgClass =
    variant === 'error'
      ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800/70'
      : 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800/70';

  return (
    <div
      className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 text-center flex flex-col items-center justify-center ${
        compact ? 'p-4 space-y-2.5' : 'p-6 sm:p-8 space-y-3.5'
      }`}
    >
      <div
        className={`w-10 h-10 rounded-xl border flex items-center justify-center ${iconBgClass}`}
        aria-hidden="true"
      >
        {iconNode}
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {description}
        </p>
      </div>
      {(actionLabel || secondaryActionLabel) && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="px-4 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {actionLabel}
            </button>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="px-4 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {secondaryActionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
