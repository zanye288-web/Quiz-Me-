import React, { useEffect, useState } from 'react';
import {
  GitFork,
  CalendarClock,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  Link2,
  Compass,
} from 'lucide-react';
import type {
  ConceptMapEdge,
  ConceptMapNode,
  StudyMaterialDocument,
  StudyWorkspaceState,
  TimelineEventItem,
} from '../../types/studyWorkspace';
import { updateStudyMaterial } from '../../services/studyWorkspaceEngine';
import { soundFx } from '../../utils/audio';

interface ConceptMapAndTimelineStudioProps {
  workspace: StudyWorkspaceState;
  material: StudyMaterialDocument;
  onUpdateWorkspace: (next: StudyWorkspaceState) => void;
  onOpenMaterial: (materialId: string) => void;
}

export const ConceptMapAndTimelineStudio: React.FC<ConceptMapAndTimelineStudioProps> = ({
  workspace,
  material,
  onUpdateWorkspace,
  onOpenMaterial,
}) => {
  // Concept Map State
  const [nodes, setNodes] = useState<ConceptMapNode[]>(
    material.conceptMap?.nodes || [
      { id: 'n_core', label: material.title, category: 'core', x: 420, y: 120 },
    ]
  );
  const [edges, setEdges] = useState<ConceptMapEdge[]>(material.conceptMap?.edges || []);
  const [newNodeLabel, setNewNodeLabel] = useState('');
  const [newNodeCategory, setNewNodeCategory] = useState<ConceptMapNode['category']>('supporting');
  const [edgeFromId, setEdgeFromId] = useState('');
  const [edgeToId, setEdgeToId] = useState('');
  const [edgeLabel, setEdgeLabel] = useState('leads to');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Timeline State
  const [events, setEvents] = useState<TimelineEventItem[]>(material.timelineEvents || []);
  const [evDate, setEvDate] = useState('');
  const [evTitle, setEvTitle] = useState('');
  const [evEra, setEvEra] = useState('Phase / Era');
  const [evDesc, setEvDesc] = useState('');
  const [filterEra, setFilterEra] = useState('All');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setNodes(
      material.conceptMap?.nodes || [
        { id: 'n_core', label: material.title, category: 'core', x: 420, y: 120 },
      ]
    );
    setEdges(material.conceptMap?.edges || []);
    setEvents(material.timelineEvents || []);
  }, [material.id]);

  const handleSaveMap = (nextNodes = nodes, nextEdges = edges) => {
    soundFx.playSuccess();
    onUpdateWorkspace(
      updateStudyMaterial(
        workspace,
        material.id,
        {
          conceptMap: { nodes: nextNodes, edges: nextEdges },
          summary: `Concept map · ${nextNodes.length} concepts, ${nextEdges.length} relationships`,
        },
        { createVersion: true, versionReason: 'manual', changeNote: 'Saved concept map layout' }
      )
    );
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleAddNode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNodeLabel.trim()) return;
    soundFx.playSelect();
    const angle = (nodes.length * 1.15) % (Math.PI * 2);
    const created: ConceptMapNode = {
      id: `cn_${Date.now()}`,
      label: newNodeLabel.trim(),
      category: newNodeCategory,
      x: Math.round(420 + Math.cos(angle) * 210),
      y: Math.round(240 + Math.sin(angle) * 140),
    };
    const nextNodes = [...nodes, created];
    setNodes(nextNodes);
    setNewNodeLabel('');
    if (nodes[0] && !edgeFromId) setEdgeFromId(nodes[0].id);
    setEdgeToId(created.id);
    onUpdateWorkspace(
      updateStudyMaterial(workspace, material.id, { conceptMap: { nodes: nextNodes, edges } })
    );
  };

  const handleAddEdge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!edgeFromId || !edgeToId || edgeFromId === edgeToId) return;
    soundFx.playSuccess();
    const edge: ConceptMapEdge = {
      id: `ce_${Date.now()}`,
      fromNodeId: edgeFromId,
      toNodeId: edgeToId,
      relationLabel: edgeLabel.trim() || 'relates to',
    };
    const nextEdges = [...edges, edge];
    setEdges(nextEdges);
    onUpdateWorkspace(
      updateStudyMaterial(workspace, material.id, { conceptMap: { nodes, edges: nextEdges } })
    );
  };

  const handleAutoArrange = () => {
    soundFx.playClick();
    const arranged = nodes.map((n, idx) => {
      if (idx === 0) return { ...n, x: 420, y: 70 };
      const ringAngle = ((idx - 1) / Math.max(1, nodes.length - 1)) * Math.PI * 2;
      return {
        ...n,
        x: Math.round(420 + Math.cos(ringAngle) * 260),
        y: Math.round(260 + Math.sin(ringAngle) * 150),
      };
    });
    setNodes(arranged);
  };

  const handleAddTimelineEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evDate.trim() || !evTitle.trim()) return;
    soundFx.playSuccess();
    const created: TimelineEventItem = {
      id: `tl_${Date.now()}`,
      dateLabel: evDate.trim(),
      sortOrder: events.length + 1,
      title: evTitle.trim(),
      eraOrCategory: evEra.trim() || 'Milestone',
      description: evDesc.trim() || 'Chronological study event.',
    };
    const nextEvents = [...events, created];
    setEvents(nextEvents);
    setEvDate('');
    setEvTitle('');
    setEvDesc('');
    onUpdateWorkspace(
      updateStudyMaterial(
        workspace,
        material.id,
        {
          timelineEvents: nextEvents,
          summary: `Timeline · ${nextEvents.length} chronological events`,
        },
        { createVersion: true, versionReason: 'manual', changeNote: `Added event: ${created.title}` }
      )
    );
  };

  if (material.type === 'concept_map') {
    const selectedNode = nodes.find((n) => n.id === selectedNodeId);
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                <GitFork className="w-4 h-4" />
                <span>Interactive Concept Map</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{material.title}</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAutoArrange}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Auto Layout</span>
              </button>
              <button
                type="button"
                onClick={() => handleSaveMap()}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {savedNotice ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                <span>{savedNotice ? 'Saved' : 'Save Map'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
            <form onSubmit={handleAddNode} className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newNodeLabel}
                onChange={(e) => setNewNodeLabel(e.target.value)}
                placeholder="New concept node label..."
                className="flex-1 min-w-[160px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <select
                value={newNodeCategory}
                onChange={(e) => setNewNodeCategory(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="core">Core</option>
                <option value="supporting">Supporting</option>
                <option value="example">Example</option>
                <option value="formula">Formula</option>
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer"
              >
                + Node
              </button>
            </form>

            <form onSubmit={handleAddEdge} className="flex flex-wrap gap-2">
              <select
                value={edgeFromId}
                onChange={(e) => setEdgeFromId(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="">From...</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={edgeLabel}
                onChange={(e) => setEdgeLabel(e.target.value)}
                placeholder="Relation..."
                className="w-28 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <select
                value={edgeToId}
                onChange={(e) => setEdgeToId(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="">To...</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold cursor-pointer"
              >
                Connect
              </button>
            </form>
          </div>
        </div>

        {/* Interactive Node-Edge Canvas */}
        <div
          className="relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 h-[460px] overflow-hidden select-none"
          onPointerMove={(e) => {
            if (!draggingId) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const x = Math.max(40, Math.min(840, Math.round(((e.clientX - rect.left) / rect.width) * 900)));
            const y = Math.max(30, Math.min(430, Math.round(((e.clientY - rect.top) / rect.height) * 460)));
            setNodes((prev) => prev.map((n) => (n.id === draggingId ? { ...n, x, y } : n)));
          }}
          onPointerUp={() => setDraggingId(null)}
        >
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 900 460">
            <defs>
              <marker id="cm-arrow" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
                <polygon points="0 0, 8 3, 0 6" fill="#6366f1" />
              </marker>
            </defs>
            {edges.map((edge) => {
              const from = nodes.find((n) => n.id === edge.fromNodeId);
              const to = nodes.find((n) => n.id === edge.toNodeId);
              if (!from || !to) return null;
              const mx = Math.round((from.x + to.x) / 2);
              const my = Math.round((from.y + to.y) / 2) - 8;
              return (
                <g key={edge.id}>
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke="#6366f1"
                    strokeWidth="2"
                    strokeOpacity="0.7"
                    markerEnd="url(#cm-arrow)"
                  />
                  <text
                    x={mx}
                    y={my}
                    textAnchor="middle"
                    fill="#64748b"
                    fontSize="11"
                    fontWeight="600"
                  >
                    {edge.relationLabel}
                  </text>
                </g>
              );
            })}
          </svg>

          {nodes.map((node) => (
            <div
              key={node.id}
              onPointerDown={() => {
                setDraggingId(node.id);
                setSelectedNodeId(node.id);
              }}
              style={{
                left: `${(node.x / 900) * 100}%`,
                top: `${(node.y / 460) * 100}%`,
                transform: 'translate(-50%, -50%)',
              }}
              className={`absolute px-3.5 py-2 rounded-xl border text-xs font-bold shadow-sm cursor-grab active:cursor-grabbing max-w-[190px] text-center ${
                node.category === 'core'
                  ? 'bg-indigo-600 text-white border-indigo-700'
                  : node.category === 'formula'
                  ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700'
                  : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-300 dark:border-slate-700'
              } ${selectedNodeId === node.id ? 'ring-2 ring-amber-400' : ''}`}
            >
              <div className="truncate">{node.label}</div>
            </div>
          ))}
        </div>

        {selectedNode && (
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900 dark:text-white">{selectedNode.label}</span>
              <span className="text-slate-400 uppercase">({selectedNode.category})</span>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={selectedNode.linkedMaterialId || ''}
                onChange={(e) => {
                  const nextNodes = nodes.map((n) =>
                    n.id === selectedNode.id ? { ...n, linkedMaterialId: e.target.value || undefined } : n
                  );
                  setNodes(nextNodes);
                  onUpdateWorkspace(
                    updateStudyMaterial(workspace, material.id, { conceptMap: { nodes: nextNodes, edges } })
                  );
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="">Link workspace note...</option>
                {workspace.materials
                  .filter((m) => m.id !== material.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
              </select>
              {selectedNode.linkedMaterialId && (
                <button
                  type="button"
                  onClick={() => onOpenMaterial(selectedNode.linkedMaterialId!)}
                  className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Link2 className="w-3 h-3" />
                  <span>Open Linked Note</span>
                </button>
              )}
              {nodes.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const nextNodes = nodes.filter((n) => n.id !== selectedNode.id);
                    const nextEdges = edges.filter(
                      (e) => e.fromNodeId !== selectedNode.id && e.toNodeId !== selectedNode.id
                    );
                    setNodes(nextNodes);
                    setEdges(nextEdges);
                    setSelectedNodeId(null);
                  }}
                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Interactive Timeline Workspace
  const eras = ['All', ...Array.from(new Set(events.map((ev) => ev.eraOrCategory).filter(Boolean)))];
  const visibleEvents = events.filter((ev) => filterEra === 'All' || ev.eraOrCategory === filterEra);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <CalendarClock className="w-4 h-4" />
              <span>Interactive Chronological Timeline</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">{material.title}</h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {eras.map((era) => (
              <button
                key={era}
                type="button"
                onClick={() => setFilterEra(era)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold cursor-pointer ${
                  filterEra === era
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {era}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleAddTimelineEvent}
          className="grid grid-cols-1 md:grid-cols-4 gap-2.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs"
        >
          <input
            type="text"
            value={evDate}
            onChange={(e) => setEvDate(e.target.value)}
            placeholder="Date / Stage (e.g. 1953 or Step 2)..."
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
            required
          />
          <input
            type="text"
            value={evTitle}
            onChange={(e) => setEvTitle(e.target.value)}
            placeholder="Milestone / Event Title..."
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
            required
          />
          <input
            type="text"
            value={evEra}
            onChange={(e) => setEvEra(e.target.value)}
            placeholder="Era / Category..."
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Timeline Event</span>
          </button>
          <input
            type="text"
            value={evDesc}
            onChange={(e) => setEvDesc(e.target.value)}
            placeholder="Detailed explanation of cause, effect, and significance..."
            className="md:col-span-4 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </form>
      </div>

      {/* Vertical Connected Timeline Rail */}
      <div className="space-y-3 pl-4 border-l-2 border-indigo-200 dark:border-indigo-900 ml-3">
        {visibleEvents.length === 0 ? (
          <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
            Add chronological events or process stages above to populate your interactive timeline.
          </div>
        ) : (
          visibleEvents.map((ev, idx) => (
            <div
              key={ev.id}
              className="relative p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5 ml-3"
            >
              <span className="absolute -left-[25px] top-5 w-3.5 h-3.5 rounded-full bg-indigo-600 border-2 border-white dark:border-slate-950" />
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 tabular-nums">
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    {ev.dateLabel}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-slate-500 font-semibold">{ev.eraOrCategory}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextEv = events.filter((item) => item.id !== ev.id);
                    setEvents(nextEv);
                    onUpdateWorkspace(
                      updateStudyMaterial(workspace, material.id, { timelineEvents: nextEv })
                    );
                  }}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {idx + 1}. {ev.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {ev.description}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
