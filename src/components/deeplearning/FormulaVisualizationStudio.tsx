import React, { useMemo, useState } from 'react';
import { Calculator, Sigma, Table as TableIcon } from 'lucide-react';
import { analyzeAndSampleFormula } from '../../services/deepLearningEngines';

const FORMULA_PRESETS = [
  { id: 'damped', label: 'Damped Oscillation', expr: 'a*sin(b*x)*exp(-0.15*abs(x)) + c', compare: 'a*exp(-0.15*abs(x))', a: 2.5, b: 2, c: 0 },
  { id: 'parabola', label: 'Quadratic Vertex Form', expr: 'a*(x - b)^2 + c', compare: '0', a: 0.5, b: 1, c: -2 },
  { id: 'sigmoid', label: 'Logistic Growth Curve', expr: 'a / (1 + exp(-b*(x - c)))', compare: '', a: 4, b: 1.5, c: 0 },
  { id: 'asymptote', label: 'Rational Hyperbola', expr: 'a / (x - b) + c', compare: '', a: 2, b: 1, c: 0.5 },
];

export const FormulaVisualizationStudio: React.FC = () => {
  const [expr, setExpr] = useState<string>(FORMULA_PRESETS[0].expr);
  const [compareExpr, setCompareExpr] = useState<string>(FORMULA_PRESETS[0].compare);
  const [paramA, setParamA] = useState<number>(FORMULA_PRESETS[0].a);
  const [paramB, setParamB] = useState<number>(FORMULA_PRESETS[0].b);
  const [paramC, setParamC] = useState<number>(FORMULA_PRESETS[0].c);
  const [showDerivative, setShowDerivative] = useState<boolean>(true);
  const [showIntegral, setShowIntegral] = useState<boolean>(true);
  const [intFrom, setIntFrom] = useState<number>(0);
  const [intTo, setIntTo] = useState<number>(3);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const xMin = -6;
  const xMax = 6;
  const yMin = -6;
  const yMax = 6;

  const analysis = useMemo(
    () =>
      analyzeAndSampleFormula({
        expr,
        compareExpr,
        xMin,
        xMax,
        integralFrom: intFrom,
        integralTo: intTo,
        a: paramA,
        b: paramB,
        c: paramC,
        samples: 140,
      }),
    [expr, compareExpr, intFrom, intTo, paramA, paramB, paramC]
  );

  const width = 640;
  const height = 340;
  const toSvgX = (x: number) => ((x - xMin) / (xMax - xMin)) * width;
  const toSvgY = (y: number) => height - ((y - yMin) / (yMax - yMin)) * height;

  const buildSegments = (vals: Array<{ x: number; v: number | null }>) => {
    const segments: string[] = [];
    let cur: string[] = [];
    for (const item of vals) {
      if (item.v === null || item.v < -25 || item.v > 25) {
        if (cur.length > 1) segments.push(cur.join(' '));
        cur = [];
        continue;
      }
      cur.push(`${toSvgX(item.x).toFixed(1)},${toSvgY(item.v).toFixed(1)}`);
    }
    if (cur.length > 1) segments.push(cur.join(' '));
    return segments;
  };

  const mainSegments = useMemo(
    () => buildSegments(analysis.points.map((p) => ({ x: p.x, v: p.y }))),
    [analysis.points]
  );
  const derivSegments = useMemo(
    () => (showDerivative ? buildSegments(analysis.points.map((p) => ({ x: p.x, v: p.dyDx }))) : []),
    [analysis.points, showDerivative]
  );
  const compareSegments = useMemo(
    () =>
      compareExpr.trim() ? buildSegments(analysis.points.map((p) => ({ x: p.x, v: p.gY }))) : [],
    [analysis.points, compareExpr]
  );

  const integralPolygon = useMemo(() => {
    if (!showIntegral || !analysis.ok) return '';
    const lo = Math.min(intFrom, intTo);
    const hi = Math.max(intFrom, intTo);
    const inside = analysis.points.filter((p) => p.x >= lo && p.x <= hi && p.y !== null);
    if (inside.length < 2) return '';
    const baselineY = toSvgY(0).toFixed(1);
    const topPts = inside.map((p) => `${toSvgX(p.x).toFixed(1)},${toSvgY(p.y!).toFixed(1)}`);
    return `${toSvgX(inside[0].x).toFixed(1)},${baselineY} ${topPts.join(' ')} ${toSvgX(inside[inside.length - 1].x).toFixed(1)},${baselineY}`;
  }, [showIntegral, analysis, intFrom, intTo]);

  const hoveredPoint = hoverIdx !== null ? analysis.points[hoverIdx] : null;

  return (
    <div className="space-y-5">
      {/* Presets */}
      <div className="flex flex-wrap items-center gap-2">
        {FORMULA_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setExpr(p.expr);
              setCompareExpr(p.compare);
              setParamA(p.a);
              setParamB(p.b);
              setParamC(p.c);
            }}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-500 cursor-pointer"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Controls */}
        <div className="lg:col-span-4 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sigma className="w-4 h-4 text-teal-600" />
            <span>Symbolic Function &amp; Parameters</span>
          </h3>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Primary f(x)</span>
            <input
              type="text"
              value={expr}
              onChange={(e) => setExpr(e.target.value)}
              placeholder="e.g. a*sin(b*x) + c"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Comparison g(x) (optional)</span>
            <input
              type="text"
              value={compareExpr}
              onChange={(e) => setCompareExpr(e.target.value)}
              placeholder="e.g. x/2"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs"
            />
          </label>

          {[
            { label: 'Parameter a', val: paramA, setter: setParamA, min: -5, max: 5 },
            { label: 'Parameter b', val: paramB, setter: setParamB, min: -4, max: 4 },
            { label: 'Parameter c', val: paramC, setter: setParamC, min: -5, max: 5 },
          ].map((ctrl) => (
            <label key={ctrl.label} className="block space-y-1">
              <div className="flex justify-between font-semibold">
                <span>{ctrl.label}</span>
                <span className="font-mono tabular-nums text-teal-600">{ctrl.val.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={ctrl.min}
                max={ctrl.max}
                step={0.1}
                value={ctrl.val}
                onChange={(e) => ctrl.setter(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </label>
          ))}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={showDerivative}
                onChange={(e) => setShowDerivative(e.target.checked)}
                className="accent-teal-600"
              />
              <span>Overlay Derivative f&apos;(x)</span>
            </label>

            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={showIntegral}
                onChange={(e) => setShowIntegral(e.target.checked)}
                className="accent-teal-600"
              />
              <span>Shade Definite Integral &int; f(x) dx</span>
            </label>

            {showIntegral && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">From x₀</span>
                  <input
                    type="number"
                    min={-6}
                    max={6}
                    step={0.5}
                    value={intFrom}
                    onChange={(e) => setIntFrom(Number(e.target.value))}
                    className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">To x₁</span>
                  <input
                    type="number"
                    min={-6}
                    max={6}
                    step={0.5}
                    value={intTo}
                    onChange={(e) => setIntTo(Number(e.target.value))}
                    className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Plot Canvas & Numerical Summary */}
        <div className="lg:col-span-8 space-y-4">
          <div className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Calculator className="w-4 h-4 text-teal-600" />
                <span>Interactive Cartesian Plotter</span>
              </div>
              {hoveredPoint && (
                <div className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  x = {hoveredPoint.x.toFixed(2)} · f(x) ={' '}
                  {hoveredPoint.y !== null ? hoveredPoint.y.toFixed(3) : 'undef'} · f&apos;(x) ={' '}
                  {hoveredPoint.dyDx !== null ? hoveredPoint.dyDx.toFixed(3) : 'undef'}
                </div>
              )}
            </div>

            {!analysis.ok ? (
              <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
                Expression check: {analysis.error}
              </div>
            ) : (
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full h-72 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-crosshair"
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  const idx = Math.min(
                    analysis.points.length - 1,
                    Math.round(ratio * (analysis.points.length - 1))
                  );
                  setHoverIdx(idx);
                }}
                onMouseLeave={() => setHoverIdx(null)}
                role="img"
                aria-label="Formula curve plot"
              >
                {/* Grid & Axes */}
                {[-4, -2, 2, 4].map((v) => (
                  <g key={v}>
                    <line x1={toSvgX(v)} y1={0} x2={toSvgX(v)} y2={height} stroke="#e2e8f0" strokeOpacity="0.45" />
                    <line x1={0} y1={toSvgY(v)} x2={width} y2={toSvgY(v)} stroke="#e2e8f0" strokeOpacity="0.45" />
                  </g>
                ))}
                <line x1={0} y1={toSvgY(0)} x2={width} y2={toSvgY(0)} stroke="#64748b" strokeWidth="1.5" />
                <line x1={toSvgX(0)} y1={0} x2={toSvgX(0)} y2={height} stroke="#64748b" strokeWidth="1.5" />

                {integralPolygon && (
                  <polygon points={integralPolygon} fill="#0d9488" fillOpacity="0.18" />
                )}
                {compareSegments.map((pts, i) => (
                  <polyline key={`g_${i}`} fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="5 4" points={pts} />
                ))}
                {derivSegments.map((pts, i) => (
                  <polyline key={`d_${i}`} fill="none" stroke="#f59e0b" strokeWidth="2" points={pts} />
                ))}
                {mainSegments.map((pts, i) => (
                  <polyline key={`m_${i}`} fill="none" stroke="#0d9488" strokeWidth="3" points={pts} />
                ))}

                {hoveredPoint && hoveredPoint.y !== null && (
                  <circle
                    cx={toSvgX(hoveredPoint.x)}
                    cy={toSvgY(hoveredPoint.y)}
                    r="5"
                    fill="#0d9488"
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                )}
              </svg>
            )}

            {/* Numerical Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500">Definite Integral</div>
                <div className="font-mono font-bold tabular-nums text-teal-600 mt-0.5">
                  {analysis.integralApprox !== null ? analysis.integralApprox : 'Discontinuous'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500">Min / Max on [-6, 6]</div>
                <div className="font-mono font-bold tabular-nums mt-0.5">
                  {analysis.minY ?? '—'} / {analysis.maxY ?? '—'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 col-span-2">
                <div className="text-slate-500 flex items-center gap-1">
                  <TableIcon className="w-3.5 h-3.5" />
                  <span>Detected x-Roots</span>
                </div>
                <div className="font-mono font-bold tabular-nums mt-0.5">
                  {analysis.approximateRoots.length > 0
                    ? analysis.approximateRoots.map((r) => `x ≈ ${r}`).join(' · ')
                    : 'No roots in visible domain'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
