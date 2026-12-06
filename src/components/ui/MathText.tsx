import React from 'react';
import {
  parseRichMathSegments,
  renderLatexToKatexHtml,
  RichMathSegment,
} from '../../utils/mathNotation';

export interface MathTextProps {
  text: string | number | null | undefined;
  className?: string;
  block?: boolean;
  inlineFractions?: boolean;
}

const StackedFraction: React.FC<{
  numerator: string;
  denominator: string;
}> = ({ numerator, denominator }) => {
  return (
    <span className="qm-frac qol-font-math" aria-label={`${numerator} over ${denominator}`}>
      <span className="qm-frac-num">
        <MathText text={numerator} />
      </span>
      <span className="qm-frac-den">
        <MathText text={denominator} />
      </span>
    </span>
  );
};

/**
 * Renders mathematical, scientific, chemical, and symbolic text cleanly across the entire app.
 * Automatically formats superscripts, subscripts, chemical formulas & ions (H₂O, SO₄²⁻),
 * fractions, roots/radicals, matrices, SI units, context-aware math symbols, and LaTeX/KaTeX.
 */
export const MathText: React.FC<MathTextProps> = ({
  text,
  className,
  block = false,
  inlineFractions = false,
}) => {
  const raw = text === null || text === undefined ? '' : String(text);

  const segments: RichMathSegment[] = React.useMemo(
    () => parseRichMathSegments(raw),
    [raw]
  );

  if (segments.length === 0) return null;

  if (segments.length === 1 && segments[0].type === 'text') {
    if (block) {
      return <div className={className}>{segments[0].content}</div>;
    }
    return className ? <span className={className}>{segments[0].content}</span> : <>{segments[0].content}</>;
  }

  const content = segments.map((seg, idx) => {
    if (seg.type === 'sup') {
      return (
        <sup
          key={idx}
          className="qol-font-math text-[0.72em] leading-none align-super font-semibold tracking-tight px-[0.5px]"
        >
          {seg.content}
        </sup>
      );
    }

    if (seg.type === 'sub') {
      return (
        <sub
          key={idx}
          className="qol-font-math text-[0.72em] leading-none align-sub font-semibold tracking-tight px-[0.5px]"
        >
          {seg.content}
        </sub>
      );
    }

    if (seg.type === 'frac') {
      if (inlineFractions) {
        return (
          <span key={idx} className="qol-font-math">
            <MathText text={seg.numerator} />/<MathText text={seg.denominator} />
          </span>
        );
      }
      return (
        <StackedFraction
          key={idx}
          numerator={seg.numerator}
          denominator={seg.denominator}
        />
      );
    }

    if (seg.type === 'katex') {
      const katexHtml = renderLatexToKatexHtml(seg.latex, seg.displayMode || block);
      if (seg.displayMode) {
        return (
          <span
            key={idx}
            role="math"
            aria-label={seg.plainText || seg.raw}
            className="katex-display block max-w-full overflow-x-auto overflow-y-hidden"
            dangerouslySetInnerHTML={{ __html: katexHtml }}
          />
        );
      }
      return (
        <span
          key={idx}
          role="math"
          aria-label={seg.plainText || seg.raw}
          className="qm-katex-inline"
          dangerouslySetInnerHTML={{ __html: katexHtml }}
        />
      );
    }

    return <React.Fragment key={idx}>{seg.content}</React.Fragment>;
  });

  if (block) {
    return <div className={className}>{content}</div>;
  }

  return className ? <span className={className}>{content}</span> : <>{content}</>;
};
