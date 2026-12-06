import React, { useEffect, useRef, useState } from 'react';
import {
  PenTool,
  Highlighter,
  Square,
  Circle,
  ArrowUpRight,
  Type,
  Undo2,
  Trash2,
  Grid,
  Download,
  Save,
  Calculator,
  Plus,
  CheckCircle2,
} from 'lucide-react';
import type {
  DiagramElement,
  DiagramToolType,
  MathWhiteboardEquation,
  StudyMaterialDocument,
  StudyWorkspaceState,
} from '../../types/studyWorkspace';
import { updateStudyMaterial } from '../../services/studyWorkspaceEngine';
import { evaluateSafeMathExpression } from '../../utils/documentSanitizerAndParser';
import { MathText } from '../ui/MathText';
import { soundFx } from '../../utils/audio';

interface DiagramAndMathBoardProps {
  workspace: StudyWorkspaceState;
  material: StudyMaterialDocument;
  onUpdateWorkspace: (next: StudyWorkspaceState) => void;
  initialBoardMode?: 'diagram' | 'math_whiteboard';
}

const MATH_SYMBOLS = ['∑', '∫', '√', 'π', 'θ', 'Δ', 'λ', '∞', '≤', '≥', '≠', '≈', '→', '^2', 'sqrt(', 'sin('];
const COLORS = ['#4f46e5', '#0f172a', '#059669', '#dc2626', '#d97706', '#0284c7'];

export const DiagramAndMathBoard: React.FC<DiagramAndMathBoardProps> = ({
  workspace,
  material,
  onUpdateWorkspace,
  initialBoardMode = 'diagram',
}) => {
  const [boardMode, setBoardMode] = useState<'diagram' | 'math_whiteboard'>(initialBoardMode);
  const [tool, setTool] = useState<DiagramToolType>('pen');
  const [color, setColor] = useState<string>('#4f46e5');
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [textLabelPrompt, setTextLabelPrompt] = useState<string>('Node');
  const [elements, setElements] = useState<DiagramElement[]>(material.diagramElements || []);
  const [equations, setEquations] = useState<MathWhiteboardEquation[]>(material.mathEquations || []);
  const [mathExpr, setMathExpr] = useState<string>('');
  const [mathNote, setMathNote] = useState<string>('');
  const [savedBanner, setSavedBanner] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeDraftRef = useRef<DiagramElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);

  useEffect(() => {
    setElements(material.diagramElements || []);
    setEquations(material.mathEquations || []);
  }, [material.id]);

  const drawCanvas = (list: DiagramElement[]) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (showGrid || boardMode === 'math_whiteboard') {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      for (let x = 0; x <= canvas.width; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y <= canvas.height; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }
    }

    for (const el of list) {
      ctx.save();
      ctx.strokeStyle = el.color;
      ctx.fillStyle = el.color;
      ctx.lineWidth = el.strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if ((el.tool === 'pen' || el.tool === 'highlighter') && el.points && el.points.length > 0) {
        if (el.tool === 'highlighter') {
          ctx.globalAlpha = 0.28;
          ctx.lineWidth = Math.max(12, el.strokeWidth * 4);
        }
        ctx.beginPath();
        ctx.moveTo(el.points[0].x, el.points[0].y);
        for (let i = 1; i < el.points.length; i++) {
          ctx.lineTo(el.points[i].x, el.points[i].y);
        }
        ctx.stroke();
      } else if (el.tool === 'rect' && el.x1 !== undefined && el.y1 !== undefined && el.x2 !== undefined && el.y2 !== undefined) {
        ctx.strokeRect(el.x1, el.y1, el.x2 - el.x1, el.y2 - el.y1);
      } else if (el.tool === 'circle' && el.x1 !== undefined && el.y1 !== undefined && el.x2 !== undefined && el.y2 !== undefined) {
        const radius = Math.hypot(el.x2 - el.x1, el.y2 - el.y1);
        ctx.beginPath();
        ctx.arc(el.x1, el.y1, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (el.tool === 'arrow' && el.x1 !== undefined && el.y1 !== undefined && el.x2 !== undefined && el.y2 !== undefined) {
        ctx.beginPath();
        ctx.moveTo(el.x1, el.y1);
        ctx.lineTo(el.x2, el.y2);
        ctx.stroke();
        const angle = Math.atan2(el.y2 - el.y1, el.x2 - el.x1);
        const head = 11;
        ctx.beginPath();
        ctx.moveTo(el.x2, el.y2);
        ctx.lineTo(el.x2 - head * Math.cos(angle - Math.PI / 6), el.y2 - head * Math.sin(angle - Math.PI / 6));
        ctx.moveTo(el.x2, el.y2);
        ctx.lineTo(el.x2 - head * Math.cos(angle + Math.PI / 6), el.y2 - head * Math.sin(angle + Math.PI / 6));
        ctx.stroke();
      } else if (el.tool === 'text' && el.x1 !== undefined && el.y1 !== undefined && el.text) {
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.fillText(el.text, el.x1, el.y1);
      }

      ctx.restore();
    }
  };

  useEffect(() => {
    drawCanvas(elements);
  }, [elements, showGrid, boardMode]);

  const getPointerCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: Math.round((e.clientX - rect.left) * scaleX),
      y: Math.round((e.clientY - rect.top) * scaleY),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getPointerCoords(e);
    if (tool === 'text') {
      const labelEl: DiagramElement = {
        id: `el_${Date.now()}`,
        tool: 'text',
        color,
        strokeWidth,
        x1: pt.x,
        y1: pt.y,
        text: textLabelPrompt.trim() || 'Label',
      };
      const next = [...elements, labelEl];
      setElements(next);
      return;
    }

    isDrawingRef.current = true;
    activeDraftRef.current = {
      id: `el_${Date.now()}`,
      tool,
      color,
      strokeWidth,
      points: tool === 'pen' || tool === 'highlighter' ? [pt] : undefined,
      x1: pt.x,
      y1: pt.y,
      x2: pt.x,
      y2: pt.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeDraftRef.current) return;
    const pt = getPointerCoords(e);
    const cur = activeDraftRef.current;
    if (cur.tool === 'pen' || cur.tool === 'highlighter') {
      cur.points = [...(cur.points || []), pt];
    } else {
      cur.x2 = pt.x;
      cur.y2 = pt.y;
    }
    drawCanvas([...elements, cur]);
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current || !activeDraftRef.current) return;
    isDrawingRef.current = false;
    const next = [...elements, activeDraftRef.current];
    activeDraftRef.current = null;
    setElements(next);
  };

  const handleSaveBoard = () => {
    soundFx.playSuccess();
    const preview = canvasRef.current?.toDataURL('image/png');
    const summaryText =
      boardMode === 'math_whiteboard'
        ? `Math Whiteboard (${equations.length} equations, ${elements.length} strokes)`
        : `Diagram Drawing Board (${elements.length} vector elements)`;
    const next = updateStudyMaterial(
      workspace,
      material.id,
      {
        summary: summaryText,
        diagramElements: elements,
        diagramPreviewDataUrl: preview,
        mathEquations: equations,
      },
      {
        createVersion: true,
        versionReason: 'manual',
        changeNote: `Saved ${summaryText}`,
      }
    );
    onUpdateWorkspace(next);
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2200);
  };

  const handleExportPng = () => {
    if (!canvasRef.current) return;
    const url = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${material.title.toLowerCase().replace(/[^a-z0-9]/g, '_')}_board.png`;
    a.click();
  };

  const mathPreview = mathExpr.trim() ? evaluateSafeMathExpression(mathExpr) : null;

  const handleAddEquation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mathExpr.trim()) return;
    soundFx.playSuccess();
    const res = evaluateSafeMathExpression(mathExpr);
    const entry: MathWhiteboardEquation = {
      id: `eq_${Date.now()}`,
      expression: mathExpr.trim(),
      evaluatedResult: res.ok ? res.formatted : undefined,
      note: mathNote.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    const nextEq = [entry, ...equations];
    setEquations(nextEq);
    setMathExpr('');
    setMathNote('');
    onUpdateWorkspace(updateStudyMaterial(workspace, material.id, { mathEquations: nextEq }));
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{material.title}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {boardMode === 'math_whiteboard'
                ? 'Mathematical Whiteboard · Grid sketchpad + safe symbolic/numeric derivation log'
                : 'Diagram Drawing Board · Shapes, arrows, annotations & vector persistence'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setBoardMode('diagram')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  boardMode === 'diagram'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Diagram Board
              </button>
              <button
                type="button"
                onClick={() => setBoardMode('math_whiteboard')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  boardMode === 'math_whiteboard'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Math Whiteboard
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportPng}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export PNG</span>
            </button>

            <button
              type="button"
              onClick={handleSaveBoard}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {savedBanner ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              <span>{savedBanner ? 'Saved' : 'Save Board'}</span>
            </button>
          </div>
        </div>

        {/* Drawing Controls */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          {[
            { id: 'pen', label: 'Pen', icon: PenTool },
            { id: 'highlighter', label: 'Highlighter', icon: Highlighter },
            { id: 'rect', label: 'Box', icon: Square },
            { id: 'circle', label: 'Circle', icon: Circle },
            { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
            { id: 'text', label: 'Label', icon: Type },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTool(item.id as DiagramToolType)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  tool === item.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}

          {tool === 'text' && (
            <input
              type="text"
              value={textLabelPrompt}
              onChange={(e) => setTextLabelPrompt(e.target.value)}
              placeholder="Label text..."
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs w-28"
            />
          )}

          <div className="flex items-center gap-1 ml-2">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-5 h-5 rounded-full cursor-pointer ${
                  color === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : ''
                }`}
                style={{ backgroundColor: c }}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>

          <select
            aria-label="Stroke Width"
            value={strokeWidth}
            onChange={(e) => setStrokeWidth(Number(e.target.value))}
            className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          >
            <option value={2}>Thin</option>
            <option value={3}>Medium</option>
            <option value={6}>Bold</option>
          </select>

          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
              showGrid ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>Grid</span>
          </button>

          <button
            type="button"
            onClick={() => setElements((prev) => prev.slice(0, -1))}
            disabled={elements.length === 0}
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={() => setElements([])}
            className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div
          className={`${
            boardMode === 'math_whiteboard' ? 'lg:col-span-8' : 'lg:col-span-12'
          } rounded-2xl border border-slate-200 dark:border-slate-800 bg-white overflow-hidden`}
        >
          <canvas
            ref={canvasRef}
            width={920}
            height={480}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            className="w-full h-auto touch-none cursor-crosshair block"
          />
        </div>

        {boardMode === 'math_whiteboard' && (
          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <Calculator className="w-4 h-4" />
              <span>Equation &amp; Derivation Pad</span>
            </div>

            <div className="flex flex-wrap gap-1">
              {MATH_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => setMathExpr((p) => p + sym)}
                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 font-mono text-xs cursor-pointer"
                >
                  {sym}
                </button>
              ))}
            </div>

            <form onSubmit={handleAddEquation} className="space-y-2">
              <input
                type="text"
                value={mathExpr}
                onChange={(e) => setMathExpr(e.target.value)}
                placeholder="e.g. (1/2) * 9.8 * 4^2 or sqrt(144)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs"
              />
              {mathExpr.trim() && (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs flex items-center justify-between tabular-nums">
                  <span className="font-semibold">
                    <MathText text={mathExpr} />
                  </span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {mathPreview?.ok ? `= ${mathPreview.formatted}` : 'Symbolic'}
                  </span>
                </div>
              )}
              <input
                type="text"
                value={mathNote}
                onChange={(e) => setMathNote(e.target.value)}
                placeholder="Step justification or units..."
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Equation Step</span>
              </button>
            </form>

            <div className="space-y-2 max-h-[250px] overflow-y-auto pt-2 border-t border-slate-100 dark:border-slate-800">
              {equations.map((eq, idx) => (
                <div
                  key={eq.id}
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs space-y-1 tabular-nums"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-400">Step {equations.length - idx}</span>
                    {eq.evaluatedResult && (
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        = {eq.evaluatedResult}
                      </span>
                    )}
                  </div>
                  <div className="font-mono font-semibold text-slate-900 dark:text-white">
                    <MathText text={eq.expression} />
                  </div>
                  {eq.note && <div className="text-[11px] text-slate-500">{eq.note}</div>}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
