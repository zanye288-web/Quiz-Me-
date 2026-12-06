import React from 'react';

export interface SectionHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  description,
  eyebrow,
  actions,
  size = 'md',
  className = '',
}) => {
  const titleClasses = {
    sm: 'text-sm font-semibold text-slate-900 dark:text-white tracking-tight',
    md: 'text-base sm:text-lg font-semibold text-slate-900 dark:text-white tracking-tight',
    lg: 'text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight',
  };

  return (
    <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}>
      <div className="min-w-0 space-y-0.5">
        {eyebrow && (
          <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
            {eyebrow}
          </div>
        )}
        <h2 className={titleClasses[size]}>{title}</h2>
        {description && (
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
};
