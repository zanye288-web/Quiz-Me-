import React from 'react';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'text' | 'card' | 'circle';
}

export const Skeleton: React.FC<SkeletonProps> = ({
  variant = 'text',
  className = '',
  ...props
}) => {
  const variantClasses = {
    text: 'h-4 w-full rounded-md',
    card: 'h-28 w-full rounded-2xl',
    circle: 'h-10 w-10 rounded-full',
  };

  return (
    <div
      aria-hidden="true"
      className={`animate-pulse bg-slate-200/80 dark:bg-slate-800/80 ${variantClasses[variant]} ${className}`}
      {...props}
    />
  );
};
