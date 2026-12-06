import React from 'react';
import { MathText } from '../ui/MathText';
import type { DocumentHighlight, HighlightColor, RichTextBlock } from '../../types/studyWorkspace';
import { isValidPublicAttributionUrl } from '../../utils/documentSanitizerAndParser';
import { CheckSquare, Square, Link2 } from 'lucide-react';

export const HIGHLIGHT_COLOR_CLASSES: Record<
  HighlightColor,
  { bg: string; chip: string; label: string }
> = {
  amber: {
    bg: 'bg-amber-200/75 dark:bg-amber-500/30 text-slate-950 dark:text-amber-100 rounded px-0.5',
    chip: 'bg-amber-400',
    label: 'Key Fact',
  },
  emerald: {
    bg: 'bg-emerald-200/75 dark:bg-emerald-500/30 text-slate-950 dark:text-emerald-100 rounded px-0.5',
    chip: 'bg-emerald-500',
    label: 'Formula / Proof',
  },
  sky: {
    bg: 'bg-sky-200/75 dark:bg-sky-500/30 text-slate-950 dark:text-sky-100 rounded px-0.5',
    chip: 'bg-sky-500',
    label: 'Definition',
  },
  rose: {
    bg: 'bg-rose-200/75 dark:bg-rose-500/30 text-slate-950 dark:text-rose-100 rounded px-0.5',
    chip: 'bg-rose-500',
    label: 'Exam Trap',
  },
  violet: {
    bg: 'bg-violet-200/75 dark:bg-violet-500/30 text-slate-950 dark:text-violet-100 rounded px-0.5',
    chip: 'bg-violet-500',
    label: 'Revisit Question',
  },
};

interface SafeInlineTextProps {
  text: string;
  onNavigateWikiLink?: (targetTitle: string) => void;
  blockHighlights?: DocumentHighlight[];
}

export const SafeInlineText: React.FC<SafeInlineTextProps> = ({
  text,
  onNavigateWikiLink,
  blockHighlights = [],
}) => {
  // Tokenize [[wiki-links]], [links](url), **bold**, *italic*, `code` safely via React elements
  const tokenPattern =
    /(\[\[[^\]]{1,120}\]\]|\[[^\]]{1,120}\]\([^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  const parts = text.split(tokenPattern);

  const renderWithHighlightOverlay = (plain: string, keyPrefix: string) => {
    if (!blockHighlights.length || !plain) {
      return <MathText key={keyPrefix} text={plain} />;
    }
    for (const hl of blockHighlights) {
      const idx = plain.toLowerCase().indexOf(hl.excerpt.toLowerCase());
      if (idx !== -1 && hl.excerpt.trim().length >= 3) {
        const before = plain.slice(0, idx);
        const match = plain.slice(idx, idx + hl.excerpt.length);
        const after = plain.slice(idx + hl.excerpt.length);
        const style = HIGHLIGHT_COLOR_CLASSES[hl.color] || HIGHLIGHT_COLOR_CLASSES.amber;
        return (
          <React.Fragment key={keyPrefix}>
            {before && <MathText text={before} />}
            <mark className={style.bg} title={hl.label || style.label}>
              <MathText text={match} />
            </mark>
            {after && <MathText text={after} />}
          </React.Fragment>
        );
      }
    }
    return <MathText key={keyPrefix} text={plain} />;
  };

  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;

        if (part.startsWith('[[') && part.endsWith(']]')) {
          const rawInner = part.slice(2, -2);
          const [target, display] = rawInner.split('|').map((s) => s.trim());
          return (
            <button
              key={`wl_${idx}`}
              type="button"
              onClick={() => onNavigateWikiLink?.(target)}
              className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 underline decoration-indigo-300 dark:decoration-indigo-700 underline-offset-2 hover:text-indigo-800 dark:hover:text-indigo-200 cursor-pointer mx-0.5"
            >
              <Link2 className="w-3 h-3 inline shrink-0" />
              <span>{display || target}</span>
            </button>
          );
        }

        if (part.startsWith('[') && part.includes('](') && part.endsWith(')')) {
          const splitIdx = part.indexOf('](');
          const label = part.slice(1, splitIdx);
          const url = part.slice(splitIdx + 2, -1);
          if (isValidPublicAttributionUrl(url)) {
            return (
              <a
                key={`lnk_${idx}`}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-indigo-600 dark:text-indigo-400 underline underline-offset-2 hover:text-indigo-800 dark:hover:text-indigo-200"
              >
                {label}
              </a>
            );
          }
          return <span key={`lnk_safe_${idx}`}>{label}</span>;
        }

        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={`b_${idx}`} className="font-bold text-slate-900 dark:text-white">
              <MathText text={part.slice(2, -2)} />
            </strong>
          );
        }

        if (part.startsWith('*') && part.endsWith('*')) {
          return (
            <em key={`i_${idx}`} className="italic">
              <MathText text={part.slice(1, -1)} />
            </em>
          );
        }

        if (part.startsWith('`') && part.endsWith('`')) {
          return (
            <code
              key={`c_${idx}`}
              className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[0.9em] text-indigo-700 dark:text-indigo-300"
            >
              {part.slice(1, -1)}
            </code>
          );
        }

        return renderWithHighlightOverlay(part, `t_${idx}`);
      })}
    </>
  );
};

interface SafeRichBlocksRendererProps {
  blocks: RichTextBlock[];
  highlights?: DocumentHighlight[];
  activeBlockId?: string | null;
  fontSizeClass?: string;
  lineHeightClass?: string;
  onNavigateWikiLink?: (targetTitle: string) => void;
  onToggleChecklistBlock?: (blockId: string) => void;
  onSelectBlockForHighlight?: (block: RichTextBlock, index: number) => void;
}

export const SafeRichBlocksRenderer: React.FC<SafeRichBlocksRendererProps> = ({
  blocks,
  highlights = [],
  activeBlockId,
  fontSizeClass = 'text-sm sm:text-base',
  lineHeightClass = 'leading-relaxed',
  onNavigateWikiLink,
  onToggleChecklistBlock,
  onSelectBlockForHighlight,
}) => {
  return (
    <div className={`space-y-3.5 text-slate-800 dark:text-slate-200 ${fontSizeClass} ${lineHeightClass}`}>
      {blocks.map((block, index) => {
        const blockHighlights = highlights.filter(
          (h) => h.blockId === block.id || (!h.blockId && block.text.toLowerCase().includes(h.excerpt.toLowerCase()))
        );
        const isActive = activeBlockId === block.id;

        if (block.type === 'divider') {
          return <hr key={block.id} className="border-slate-200 dark:border-slate-800 my-4" />;
        }

        const wrapperClass = `group relative rounded-lg px-2 py-1 -mx-2 transition-colors ${
          isActive ? 'bg-indigo-50/70 dark:bg-indigo-950/35 ring-1 ring-indigo-300 dark:ring-indigo-700' : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/35'
        }`;

        if (block.type === 'heading1') {
          return (
            <h1
              key={block.id}
              id={`sec_${block.id}`}
              onClick={() => onSelectBlockForHighlight?.(block, index)}
              className={`${wrapperClass} text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight pt-2`}
            >
              <SafeInlineText
                text={block.text}
                onNavigateWikiLink={onNavigateWikiLink}
                blockHighlights={blockHighlights}
              />
            </h1>
          );
        }

        if (block.type === 'heading2') {
          return (
            <h2
              key={block.id}
              id={`sec_${block.id}`}
              onClick={() => onSelectBlockForHighlight?.(block, index)}
              className={`${wrapperClass} text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight pt-1.5 border-b border-slate-100 dark:border-slate-800 pb-1`}
            >
              <SafeInlineText
                text={block.text}
                onNavigateWikiLink={onNavigateWikiLink}
                blockHighlights={blockHighlights}
              />
            </h2>
          );
        }

        if (block.type === 'heading3') {
          return (
            <h3
              key={block.id}
              id={`sec_${block.id}`}
              onClick={() => onSelectBlockForHighlight?.(block, index)}
              className={`${wrapperClass} text-base font-bold text-slate-800 dark:text-slate-100 pt-1`}
            >
              <SafeInlineText
                text={block.text}
                onNavigateWikiLink={onNavigateWikiLink}
                blockHighlights={blockHighlights}
              />
            </h3>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={block.id}
              onClick={() => onSelectBlockForHighlight?.(block, index)}
              className={`${wrapperClass} pl-4 py-2 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl italic text-slate-700 dark:text-slate-300`}
            >
              <SafeInlineText
                text={block.text}
                onNavigateWikiLink={onNavigateWikiLink}
                blockHighlights={blockHighlights}
              />
            </blockquote>
          );
        }

        if (block.type === 'code') {
          return (
            <pre
              key={block.id}
              className="p-3.5 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto border border-slate-800"
            >
              <code>{block.text}</code>
            </pre>
          );
        }

        if (block.type === 'checklist') {
          return (
            <div key={block.id} className={`${wrapperClass} flex items-start gap-2.5`}>
              <button
                type="button"
                onClick={() => onToggleChecklistBlock?.(block.id)}
                className="mt-0.5 text-indigo-600 dark:text-indigo-400 cursor-pointer shrink-0"
                aria-label="Toggle checklist item"
              >
                {block.checked ? (
                  <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Square className="w-4 h-4" />
                )}
              </button>
              <span className={block.checked ? 'line-through text-slate-400 dark:text-slate-500' : ''}>
                <SafeInlineText
                  text={block.text}
                  onNavigateWikiLink={onNavigateWikiLink}
                  blockHighlights={blockHighlights}
                />
              </span>
            </div>
          );
        }

        if (block.type === 'bullet_list' || block.type === 'numbered_list') {
          return (
            <div
              key={block.id}
              onClick={() => onSelectBlockForHighlight?.(block, index)}
              className={`${wrapperClass} flex items-start gap-2.5 pl-2`}
            >
              <span className="text-slate-400 font-mono text-xs mt-1.5 shrink-0">
                {block.type === 'bullet_list' ? '•' : `${index + 1}.`}
              </span>
              <div className="flex-1">
                <SafeInlineText
                  text={block.text}
                  onNavigateWikiLink={onNavigateWikiLink}
                  blockHighlights={blockHighlights}
                />
              </div>
            </div>
          );
        }

        return (
          <p
            key={block.id}
            id={`sec_${block.id}`}
            onClick={() => onSelectBlockForHighlight?.(block, index)}
            className={wrapperClass}
          >
            <SafeInlineText
              text={block.text}
              onNavigateWikiLink={onNavigateWikiLink}
              blockHighlights={blockHighlights}
            />
          </p>
        );
      })}
    </div>
  );
};
