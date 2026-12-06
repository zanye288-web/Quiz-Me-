import React, { useEffect, useState } from 'react';
import {
  Sigma,
  Table2,
  Plus,
  Trash2,
  Download,
  Save,
  Sparkles,
  CheckCircle2,
  Copy,
  Check,
} from 'lucide-react';
import type {
  ExtractedTableData,
  FormulaItem,
  StudyMaterialDocument,
  StudyWorkspaceState,
} from '../../types/studyWorkspace';
import { createStudyMaterial, updateStudyMaterial } from '../../services/studyWorkspaceEngine';
import { extractTablesFromContent } from '../../utils/documentSanitizerAndParser';
import { MathText } from '../ui/MathText';
import { soundFx } from '../../utils/audio';

interface FormulaAndTableStudioProps {
  workspace: StudyWorkspaceState;
  material: StudyMaterialDocument;
  onUpdateWorkspace: (next: StudyWorkspaceState) => void;
  onOpenMaterial?: (materialId: string) => void;
}

export const FormulaAndTableStudio: React.FC<FormulaAndTableStudioProps> = ({
  workspace,
  material,
  onUpdateWorkspace,
  onOpenMaterial,
}) => {
  // Formula Notebook State
  const [formulas, setFormulas] = useState<FormulaItem[]>(material.formulas || []);
  const [fName, setFName] = useState('');
  const [fExpr, setFExpr] = useState('');
  const [fDesc, setFDesc] = useState('');
  const [fCond, setFCond] = useState('');
  const [fVarsRaw, setFVarsRaw] = useState('');
  const [copiedFormulaId, setCopiedFormulaId] = useState<string | null>(null);

  // Table Extraction & Editor State
  const [tableData, setTableData] = useState<ExtractedTableData>(
    material.tableData || {
      id: `tbl_${material.id}`,
      title: material.title,
      headers: ['Quantity', 'Symbol', 'SI Unit'],
      rows: [
        ['Force', 'F', 'N'],
        ['Energy', 'E', 'J'],
      ],
      sourceFormat: 'manual',
      confidence: 100,
      createdAt: material.createdAt,
    }
  );
  const [rawSourceInput, setRawSourceInput] = useState('');
  const [extractFormatHint, setExtractFormatHint] = useState<
    'auto' | 'markdown' | 'csv' | 'tsv' | 'html' | 'aligned_text'
  >('auto');
  const [extractedCandidates, setExtractedCandidates] = useState<ExtractedTableData[]>([]);
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    setFormulas(material.formulas || []);
    if (material.tableData) {
      setTableData(material.tableData);
    }
    setExtractedCandidates([]);
  }, [material.id]);

  const handleAddFormula = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fName.trim() || !fExpr.trim()) return;
    soundFx.playSuccess();
    const variables = fVarsRaw
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .map((chunk) => {
        const [symbol, meaning, unit] = chunk.split(':').map((s) => s.trim());
        return { symbol: symbol || 'x', meaning: meaning || 'Variable', unit };
      });
    const nextFormula: FormulaItem = {
      id: `frm_${Date.now()}`,
      name: fName.trim(),
      expression: fExpr.trim(),
      subject: material.subject,
      description: fDesc.trim() || 'Key mathematical/scientific relationship.',
      conditions: fCond.trim() || undefined,
      variables,
    };
    const nextList = [nextFormula, ...formulas];
    setFormulas(nextList);
    setFName('');
    setFExpr('');
    setFDesc('');
    setFCond('');
    setFVarsRaw('');
    onUpdateWorkspace(
      updateStudyMaterial(
        workspace,
        material.id,
        { formulas: nextList },
        { createVersion: true, versionReason: 'manual', changeNote: `Added formula: ${nextFormula.name}` }
      )
    );
  };

  const handleDeleteFormula = (id: string) => {
    const nextList = formulas.filter((f) => f.id !== id);
    setFormulas(nextList);
    onUpdateWorkspace(updateStudyMaterial(workspace, material.id, { formulas: nextList }));
  };

  const handleRunTableExtraction = () => {
    soundFx.playClick();
    const found = extractTablesFromContent(rawSourceInput, extractFormatHint);
    setExtractedCandidates(found);
    if (found.length > 0) {
      setTableData(found[0]);
    }
  };

  const handleUpdateCell = (rIdx: number, cIdx: number, value: string) => {
    const nextRows = tableData.rows.map((row, idx) =>
      idx === rIdx ? row.map((cell, ci) => (ci === cIdx ? value : cell)) : row
    );
    setTableData({ ...tableData, rows: nextRows });
  };

  const handleSaveTable = () => {
    soundFx.playSuccess();
    onUpdateWorkspace(
      updateStudyMaterial(
        workspace,
        material.id,
        { tableData, summary: `${tableData.headers.length} columns × ${tableData.rows.length} rows` },
        { createVersion: true, versionReason: 'manual', changeNote: 'Saved table edits' }
      )
    );
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 2000);
  };

  const handleExportCsv = () => {
    const esc = (v: string) => (/[,"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const lines = [
      tableData.headers.map(esc).join(','),
      ...tableData.rows.map((r) => r.map(esc).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tableData.title.toLowerCase().replace(/[^a-z0-9]/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (material.type === 'formula_collection') {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                <Sigma className="w-4 h-4" />
                <span>Formula Notebook · {material.subject}</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {material.title}
              </h2>
            </div>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {formulas.length} Formulas
            </span>
          </div>

          <form onSubmit={handleAddFormula} className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <input
              type="text"
              value={fName}
              onChange={(e) => setFName(e.target.value)}
              placeholder="Formula name (e.g., Ideal Gas Law)..."
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              required
            />
            <input
              type="text"
              value={fExpr}
              onChange={(e) => setFExpr(e.target.value)}
              placeholder="Expression (e.g., P * V = n * R * T or a^2 + b^2 = c^2)..."
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
              required
            />
            <input
              type="text"
              value={fDesc}
              onChange={(e) => setFDesc(e.target.value)}
              placeholder="Concept explanation / derivation..."
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
            <input
              type="text"
              value={fVarsRaw}
              onChange={(e) => setFVarsRaw(e.target.value)}
              placeholder="Variables (P:Pressure:Pa, V:Volume:m^3, T:Temp:K)"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
            <input
              type="text"
              value={fCond}
              onChange={(e) => setFCond(e.target.value)}
              placeholder="Boundary conditions (optional)..."
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-3.5" />
              <span>Add to Formula Notebook</span>
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {formulas.map((f) => (
            <div
              key={f.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">{f.name}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{f.description}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(f.expression);
                      setCopiedFormulaId(f.id);
                      setTimeout(() => setCopiedFormulaId(null), 1500);
                    }}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 cursor-pointer"
                    title="Copy formula"
                  >
                    {copiedFormulaId === f.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteFormula(f.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-mono text-base font-bold text-indigo-700 dark:text-indigo-300">
                <MathText text={f.expression} />
              </div>

              {f.variables.length > 0 && (
                <div className="space-y-1 text-xs">
                  {f.variables.map((v, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800 last:border-0"
                    >
                      <span>
                        <code className="font-mono font-bold text-slate-900 dark:text-white mr-1.5">
                          <MathText text={v.symbol} />
                        </code>
                        <span className="text-slate-600 dark:text-slate-300">{v.meaning}</span>
                      </span>
                      {v.unit && (
                        <span className="font-mono text-[11px] text-slate-500">
                          <MathText text={v.unit} />
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {f.conditions && (
                <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 px-2.5 py-1.5 rounded-lg">
                  Condition: {f.conditions}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Table Extraction & Structured Table Workspace
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <Table2 className="w-4 h-4" />
              <span>Document Table Extractor &amp; Data Sheet</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
              {tableData.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handleSaveTable}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {savedFlag ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              <span>{savedFlag ? 'Saved' : 'Save Table'}</span>
            </button>
          </div>
        </div>

        {/* Extract from Raw Markdown / CSV / HTML / Aligned Document */}
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Extract Table from Document Text (Markdown, CSV/TSV, HTML &lt;table&gt;, or Aligned Columns)
            </span>
            <select
              value={extractFormatHint}
              onChange={(e) => setExtractFormatHint(e.target.value as any)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="auto">Auto Detect</option>
              <option value="markdown">Markdown Pipe Table</option>
              <option value="csv">CSV</option>
              <option value="tsv">TSV (Tab-Delimited)</option>
              <option value="html">HTML &lt;table&gt;</option>
              <option value="aligned_text">Aligned Columns</option>
            </select>
          </div>
          <textarea
            rows={4}
            value={rawSourceInput}
            onChange={(e) => setRawSourceInput(e.target.value)}
            placeholder="Paste CSV, Markdown table, or HTML table snippet here to extract cleanly..."
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleRunTableExtraction}
              disabled={!rawSourceInput.trim()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Extract Table Data</span>
            </button>

            {extractedCandidates.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums">
                  {extractedCandidates.length} table(s) extracted
                </span>
                {extractedCandidates.map((cand, i) => (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() => setTableData(cand)}
                    className="px-2.5 py-1 rounded-lg border border-indigo-300 dark:border-indigo-700 text-indigo-600 dark:text-indigo-400 font-semibold cursor-pointer"
                  >
                    Load #{i + 1} ({cand.sourceFormat})
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Editable Spreadsheet Table */}
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
          <table className="w-full text-left text-xs border-collapse tabular-nums">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800">
                {tableData.headers.map((h, cIdx) => (
                  <th key={cIdx} className="p-2 border-b border-r border-slate-200 dark:border-slate-700 last:border-r-0">
                    <input
                      type="text"
                      value={h}
                      onChange={(e) => {
                        const nextH = tableData.headers.map((hdr, idx) =>
                          idx === cIdx ? e.target.value : hdr
                        );
                        setTableData({ ...tableData, headers: nextH });
                      }}
                      className="w-full bg-transparent font-bold text-slate-900 dark:text-white focus:outline-none"
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tableData.rows.map((row, rIdx) => (
                <tr key={rIdx} className="border-b border-slate-100 dark:border-slate-800 last:border-0">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="p-2 border-r border-slate-100 dark:border-slate-800 last:border-r-0">
                      <input
                        type="text"
                        value={cell}
                        onChange={(e) => handleUpdateCell(rIdx, cIdx, e.target.value)}
                        className="w-full bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() =>
              setTableData({
                ...tableData,
                rows: [...tableData.rows, Array(tableData.headers.length).fill('')],
              })
            }
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
          >
            + Add Row
          </button>
          <button
            type="button"
            onClick={() =>
              setTableData({
                ...tableData,
                headers: [...tableData.headers, `Column ${tableData.headers.length + 1}`],
                rows: tableData.rows.map((r) => [...r, '']),
              })
            }
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
          >
            + Add Column
          </button>
          {onOpenMaterial && (
            <button
              type="button"
              onClick={() => {
                const created = createStudyMaterial(workspace, {
                  type: 'table',
                  title: `${tableData.title} Copy`,
                  subject: material.subject,
                  notebookId: material.notebookId,
                  tableData: { ...tableData, id: `tbl_${Date.now()}` },
                });
                onUpdateWorkspace(created.state);
                onOpenMaterial(created.material.id);
              }}
              className="px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 font-semibold cursor-pointer"
            >
              Duplicate as New Table
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
