import React, { useEffect, useMemo, useState } from 'react';
import {
  GitFork,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Sparkles,
  BookOpen,
  Compass,
  Plus,
  Link2,
  FileCheck2,
  Search,
  Network,
} from 'lucide-react';
import { ConceptDependencyNode, DependencyGraphEdge } from '../types/examinerIntelligence';
import type {
  ConceptDiscoveryProposal,
  CrossSubjectConnection,
  KnowledgeRelationKind,
  PersonalKnowledgeGraphState,
} from '../types/experimentalLearning';
import {
  experimentalLearningClient,
  loadKnowledgeGraphLocally,
} from '../services/experimentalLearningClient';
import { soundFx } from '../utils/audio';
import { MathText } from './ui/MathText';

interface KnowledgeDependencyGraphViewProps {
  onStartQuizOnTopic?: (subject: string, topic: string) => void;
  onOpenNotesOnTopic?: (subject: string, topic: string) => void;
}

type GraphWorkspaceMode = 'prerequisite_dag' | 'personal_graph' | 'cross_subject';

// Comprehensive concept dependency trees across STEM
const DOMAIN_NODES: Record<string, { nodes: ConceptDependencyNode[]; edges: DependencyGraphEdge[] }> = {
  mathematics: {
    nodes: [
      {
        id: 'math-arithmetic',
        domain: 'mathematics',
        title: 'Number Operations & Arithmetic',
        level: 1,
        description: 'Prime numbers, order of operations (BODMAS), fractions, and index laws.',
        prerequisiteIds: [],
        state: 'mastered',
        masteryScore: 95,
        recentAttemptsCount: 14,
        associatedTopic: 'Number and Numeration',
        keyFormulaOrLaw: 'a^m · a^n = a^(m+n)',
      },
      {
        id: 'math-linear-equations',
        domain: 'mathematics',
        title: 'Linear Equations & Transposition',
        level: 2,
        description: 'Solving ax + b = c, isolating variables, and algebraic substitution.',
        prerequisiteIds: ['math-arithmetic'],
        state: 'mastered',
        masteryScore: 88,
        recentAttemptsCount: 9,
        associatedTopic: 'Algebraic Processes',
        keyFormulaOrLaw: 'x = (c - b) / a',
      },
      {
        id: 'math-quadratics',
        domain: 'mathematics',
        title: 'Quadratic Equations & Parabolic Roots',
        level: 2,
        description: 'Factoring, completing the square, discriminant analysis, and quadratic formula.',
        prerequisiteIds: ['math-linear-equations'],
        state: 'weak_prerequisite',
        masteryScore: 42,
        recentAttemptsCount: 8,
        associatedTopic: 'Algebraic Processes',
        keyFormulaOrLaw: 'x = (-b ± √(b² - 4ac)) / (2a)',
        examinerTrap:
          'Forgetting the ± when taking square roots or failing to check for negative extraneous roots in geometric contexts.',
      },
      {
        id: 'math-functions',
        domain: 'mathematics',
        title: 'Functions, Domain & Range',
        level: 3,
        description: 'Function mappings f(x), composition f(g(x)), inverse functions f⁻¹(x), and Cartesian graphs.',
        prerequisiteIds: ['math-linear-equations', 'math-quadratics'],
        state: 'in_progress',
        masteryScore: 60,
        recentAttemptsCount: 5,
        associatedTopic: 'Functions and Graphs',
        keyFormulaOrLaw: 'f(f⁻¹(x)) = x',
      },
      {
        id: 'math-limits',
        domain: 'mathematics',
        title: 'Limits & Continuity',
        level: 3,
        description: 'Behavior of functions as x approaches values, indeterminate forms (0/0), and vertical asymptotes.',
        prerequisiteIds: ['math-functions'],
        state: 'in_progress',
        masteryScore: 55,
        recentAttemptsCount: 4,
        associatedTopic: 'Calculus Foundations',
        keyFormulaOrLaw: 'lim(x→a) [f(x) - f(a)] / (x - a)',
      },
      {
        id: 'math-derivatives',
        domain: 'mathematics',
        title: 'Differentiation & Rates of Change',
        level: 4,
        description: 'Power rule, product rule, quotient rule, chain rule, and finding tangents & stationary points.',
        prerequisiteIds: ['math-limits'],
        state: 'in_progress',
        masteryScore: 48,
        recentAttemptsCount: 7,
        associatedTopic: 'Differential Calculus',
        keyFormulaOrLaw: 'd/dx [x^n] = n·x^(n-1)',
      },
      {
        id: 'math-integration',
        domain: 'mathematics',
        title: 'Definite & Indefinite Integration',
        level: 4,
        description: 'Anti-derivatives, area under curves, Riemann sums, and the Fundamental Theorem of Calculus.',
        prerequisiteIds: ['math-derivatives'],
        state: 'locked',
        masteryScore: 0,
        recentAttemptsCount: 0,
        associatedTopic: 'Integral Calculus',
        keyFormulaOrLaw: '∫ x^n dx = (x^(n+1))/(n+1) + C',
      },
    ],
    edges: [
      { from: 'math-arithmetic', to: 'math-linear-equations' },
      { from: 'math-linear-equations', to: 'math-quadratics' },
      { from: 'math-linear-equations', to: 'math-functions' },
      { from: 'math-quadratics', to: 'math-functions' },
      { from: 'math-functions', to: 'math-limits' },
      { from: 'math-limits', to: 'math-derivatives' },
      { from: 'math-derivatives', to: 'math-integration' },
    ],
  },
  physics: {
    nodes: [
      {
        id: 'phy-vectors',
        domain: 'physics',
        title: 'Scalars, Vectors & Resolving Forces',
        level: 1,
        description: 'Vector addition, head-to-tail method, and resolving components along x and y axes.',
        prerequisiteIds: [],
        state: 'mastered',
        masteryScore: 92,
        recentAttemptsCount: 11,
        associatedTopic: 'General Physics',
        keyFormulaOrLaw: 'F_x = F·cos(θ), F_y = F·sin(θ)',
      },
      {
        id: 'phy-kinematics',
        domain: 'physics',
        title: 'Kinematics & Uniform Acceleration',
        level: 2,
        description: 'Equations of motion (SUVAT), speed-time gradients, and projectile trajectories.',
        prerequisiteIds: ['phy-vectors'],
        state: 'mastered',
        masteryScore: 84,
        recentAttemptsCount: 10,
        associatedTopic: 'Mechanics',
        keyFormulaOrLaw: 'v² = u² + 2as',
      },
      {
        id: 'phy-newtons-laws',
        domain: 'physics',
        title: "Newton's Laws & Dynamic Forces",
        level: 2,
        description: 'Inertia, resultant force F = ma, terminal velocity, friction, and free-body force diagrams.',
        prerequisiteIds: ['phy-kinematics', 'phy-vectors'],
        state: 'in_progress',
        masteryScore: 68,
        recentAttemptsCount: 6,
        associatedTopic: 'Mechanics',
        keyFormulaOrLaw: 'ΣF = m·a',
      },
      {
        id: 'phy-energy-momentum',
        domain: 'physics',
        title: 'Work, Energy & Momentum Conservation',
        level: 3,
        description: 'Kinetic energy, gravitational potential energy, conservation of momentum, and impulse.',
        prerequisiteIds: ['phy-newtons-laws'],
        state: 'weak_prerequisite',
        masteryScore: 38,
        recentAttemptsCount: 9,
        associatedTopic: 'Energy & Momentum',
        keyFormulaOrLaw: 'm₁u₁ + m₂u₂ = m₁v₁ + m₂v₂',
        examinerTrap:
          'Failing to assign positive and negative directional signs to velocities in head-on collisions.',
      },
      {
        id: 'phy-gravitation-orbits',
        domain: 'physics',
        title: 'Circular Motion & Gravitational Fields',
        level: 4,
        description: "Centripetal acceleration, Newton's Law of Universal Gravitation, and satellite orbital velocities.",
        prerequisiteIds: ['phy-energy-momentum'],
        state: 'locked',
        masteryScore: 0,
        recentAttemptsCount: 0,
        associatedTopic: 'Fields and Gravitation',
        keyFormulaOrLaw: 'F = G(m₁m₂) / r²',
      },
    ],
    edges: [
      { from: 'phy-vectors', to: 'phy-kinematics' },
      { from: 'phy-vectors', to: 'phy-newtons-laws' },
      { from: 'phy-kinematics', to: 'phy-newtons-laws' },
      { from: 'phy-newtons-laws', to: 'phy-energy-momentum' },
      { from: 'phy-energy-momentum', to: 'phy-gravitation-orbits' },
    ],
  },
};

export const KnowledgeDependencyGraphView: React.FC<KnowledgeDependencyGraphViewProps> = ({
  onStartQuizOnTopic,
  onOpenNotesOnTopic,
}) => {
  const [workspaceMode, setWorkspaceMode] = useState<GraphWorkspaceMode>('prerequisite_dag');
  const [selectedDomain, setSelectedDomain] = useState<string>('mathematics');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('math-quadratics');

  // Personal Knowledge Graph State (Phase 12 Features 1, 7, 12)
  const [personalGraph, setPersonalGraph] = useState<PersonalKnowledgeGraphState | null>(() =>
    loadKnowledgeGraphLocally()
  );
  const [selectedPersonalNodeId, setSelectedPersonalNodeId] = useState<string>('node_algebra_quad');
  const [graphError, setGraphError] = useState<string | null>(null);
  const [graphLoading, setGraphLoading] = useState<boolean>(false);

  // Add Concept Node Form
  const [newConceptLabel, setNewConceptLabel] = useState('');
  const [newConceptSubject, setNewConceptSubject] = useState('Physics');
  const [newConceptMastery, setNewConceptMastery] = useState(65);
  const [newConceptDesc, setNewConceptDesc] = useState('');

  // Add Edge Form
  const [edgeTargetId, setEdgeTargetId] = useState('');
  const [edgeKind, setEdgeKind] = useState<KnowledgeRelationKind>('prerequisite');
  const [edgeRationale, setEdgeRationale] = useState('');

  // Add Evidence Form
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [evidenceAccuracy, setEvidenceAccuracy] = useState(82);

  // Prerequisite BFS Trace
  const [prereqChain, setPrereqChain] = useState<{
    orderedLabels: string[];
    traversalMs: number;
  } | null>(null);

  // Concept Relationship Discovery
  const [discoveryFocal, setDiscoveryFocal] = useState('Exponential Decay');
  const [discoverySubject, setDiscoverySubject] = useState('Chemistry');
  const [proposals, setProposals] = useState<ConceptDiscoveryProposal[]>([]);
  const [discovering, setDiscovering] = useState(false);

  // Cross-Subject Connections
  const [crossConnections, setCrossConnections] = useState<CrossSubjectConnection[]>([]);
  const [crossSubjectFilter, setCrossSubjectFilter] = useState('all');

  useEffect(() => {
    let active = true;
    experimentalLearningClient
      .getKnowledgeGraph()
      .then((g) => {
        if (!active) return;
        setPersonalGraph(g);
        if (g.nodes.length > 0) {
          setSelectedPersonalNodeId((prev) =>
            g.nodes.some((n) => n.id === prev) ? prev : g.nodes[0].id
          );
        }
      })
      .catch(() => {
        // Retain local cached graph if offline
      });

    experimentalLearningClient
      .listCrossSubjectConnections('all')
      .then((res) => {
        if (active) setCrossConnections(res.connections);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const activeGraph = DOMAIN_NODES[selectedDomain] || DOMAIN_NODES.mathematics;
  const selectedNode = activeGraph.nodes.find((n) => n.id === selectedNodeId) || activeGraph.nodes[0];

  const getPrerequisiteAncestors = (nodeId: string): ConceptDependencyNode[] => {
    const ancestors: ConceptDependencyNode[] = [];
    const queue = [nodeId];
    const visited = new Set<string>();
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;
      visited.add(current);
      const target = activeGraph.nodes.find((n) => n.id === current);
      if (target && current !== nodeId) ancestors.push(target);
      if (target) queue.push(...target.prerequisiteIds);
    }
    return ancestors;
  };

  const ancestors = getPrerequisiteAncestors(selectedNode.id);
  const dependents = activeGraph.nodes.filter((n) => n.prerequisiteIds.includes(selectedNode.id));

  const selectedPersonalNode = useMemo(() => {
    if (!personalGraph || personalGraph.nodes.length === 0) return null;
    return (
      personalGraph.nodes.find((n) => n.id === selectedPersonalNodeId) || personalGraph.nodes[0]
    );
  }, [personalGraph, selectedPersonalNodeId]);

  const personalNodePositions = useMemo(() => {
    if (!personalGraph) return new Map<string, { x: number; y: number }>();
    const map = new Map<string, { x: number; y: number }>();
    const count = personalGraph.nodes.length;
    const cols = Math.max(2, Math.ceil(Math.sqrt(count)));
    personalGraph.nodes.forEach((n, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = 90 + col * (440 / Math.max(1, cols - 1));
      const y = 60 + row * 95;
      map.set(n.id, { x, y });
    });
    return map;
  }, [personalGraph]);

  const handleAddConcept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newConceptLabel.trim()) return;
    setGraphError(null);
    setGraphLoading(true);
    try {
      const updated = await experimentalLearningClient.upsertKnowledgeNode({
        label: newConceptLabel.trim(),
        subject: newConceptSubject.trim() || 'General',
        masteryPct: newConceptMastery,
        description: newConceptDesc.trim(),
      });
      setPersonalGraph(updated);
      setNewConceptLabel('');
      setNewConceptDesc('');
      soundFx.playSuccess();
    } catch (err) {
      setGraphError(err instanceof Error ? err.message : 'Unable to add concept node.');
    } finally {
      setGraphLoading(false);
    }
  };

  const handleAddEdge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPersonalNode || !edgeTargetId || !edgeRationale.trim()) return;
    setGraphError(null);
    setGraphLoading(true);
    try {
      const updated = await experimentalLearningClient.addKnowledgeEdge({
        fromNodeId: selectedPersonalNode.id,
        toNodeId: edgeTargetId,
        relationship: edgeKind,
        rationale: edgeRationale.trim(),
      });
      setPersonalGraph(updated);
      setEdgeRationale('');
      soundFx.playSuccess();
    } catch (err) {
      setGraphError(err instanceof Error ? err.message : 'Unable to link concepts.');
    } finally {
      setGraphLoading(false);
    }
  };

  const handleAttachEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPersonalNode || !evidenceSummary.trim()) return;
    setGraphError(null);
    try {
      const updated = await experimentalLearningClient.attachEvidence(selectedPersonalNode.id, {
        kind: 'quiz_attempt',
        summary: evidenceSummary.trim(),
        accuracyPct: evidenceAccuracy,
      });
      setPersonalGraph(updated);
      setEvidenceSummary('');
      soundFx.playSuccess();
    } catch (err) {
      setGraphError(err instanceof Error ? err.message : 'Unable to attach evidence.');
    }
  };

  const handleTracePrereq = async (nodeId: string) => {
    setGraphError(null);
    try {
      const res = await experimentalLearningClient.getPrerequisiteChain(nodeId);
      setPrereqChain({ orderedLabels: res.orderedLabels, traversalMs: res.traversalMs });
    } catch (err) {
      setGraphError(err instanceof Error ? err.message : 'Unable to trace prerequisites.');
    }
  };

  const handleDiscoverConcepts = async () => {
    if (!discoveryFocal.trim()) return;
    setDiscovering(true);
    setGraphError(null);
    try {
      const res = await experimentalLearningClient.discoverConcepts({
        focalConcept: discoveryFocal.trim(),
        subject: discoverySubject.trim() || 'General',
      });
      setProposals(res.proposals);
    } catch (err) {
      setGraphError(err instanceof Error ? err.message : 'Concept discovery failed.');
    } finally {
      setDiscovering(false);
    }
  };

  const handleAcceptProposal = async (proposal: ConceptDiscoveryProposal) => {
    setGraphError(null);
    try {
      const updated = await experimentalLearningClient.acceptConceptProposal(proposal);
      setPersonalGraph(updated);
      setProposals((prev) => prev.filter((p) => p.id !== proposal.id));
      soundFx.playSuccess();
    } catch (err) {
      setGraphError(err instanceof Error ? err.message : 'Failed to accept relationship.');
    }
  };

  const filteredCrossConnections = useMemo(() => {
    if (crossSubjectFilter === 'all') return crossConnections;
    const q = crossSubjectFilter.toLowerCase();
    return crossConnections.filter(
      (c) => c.fromSubject.toLowerCase() === q || c.toSubject.toLowerCase() === q
    );
  }, [crossConnections, crossSubjectFilter]);

  const getNodeColor = (state: string) => {
    switch (state) {
      case 'mastered':
        return {
          bg: 'bg-emerald-50 dark:bg-emerald-950/40',
          border: 'border-emerald-500',
          dot: 'bg-emerald-500',
        };
      case 'weak_prerequisite':
        return {
          bg: 'bg-red-50 dark:bg-red-950/40',
          border: 'border-red-500 shadow-red-200/50 dark:shadow-red-900/30 shadow-md',
          dot: 'bg-red-500',
        };
      case 'in_progress':
        return {
          bg: 'bg-amber-50 dark:bg-amber-950/40',
          border: 'border-amber-500',
          dot: 'bg-amber-500',
        };
      default:
        return {
          bg: 'bg-slate-50 dark:bg-slate-800/40',
          border: 'border-slate-300 dark:border-slate-700',
          dot: 'bg-slate-400',
        };
    }
  };

  return (
    <div className="max-w-7xl mx-auto py-1 sm:py-2 space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <GitFork className="w-4 h-4" />
              <span>Knowledge Network &amp; Prerequisites</span>
              <span aria-hidden="true">·</span>
              <span>Beta / Experimental</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Knowledge Dependency &amp; Personal Graph
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Trace syllabus prerequisites, map your own concept evidence, run AI relationship discovery, and explore cross-subject connections.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'prerequisite_dag', label: 'Syllabus DAG' },
                { id: 'personal_graph', label: 'Personal Graph & Discovery' },
                { id: 'cross_subject', label: 'Cross-Subject Bridges' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setWorkspaceMode(tab.id);
                  soundFx.playClick();
                }}
                className={`px-4 py-2 min-h-[40px] text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
                  workspaceMode === tab.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {workspaceMode === 'prerequisite_dag' && (
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setSelectedDomain('mathematics');
                setSelectedNodeId('math-quadratics');
                soundFx.playClick();
              }}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                selectedDomain === 'mathematics'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Mathematics DAG
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedDomain('physics');
                setSelectedNodeId('phy-energy-momentum');
                soundFx.playClick();
              }}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                selectedDomain === 'physics'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Physics DAG
            </button>
          </div>
        )}
      </div>

      {graphError && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{graphError}</span>
        </div>
      )}

      {/* MODE 1: Existing Syllabus Prerequisite DAG */}
      {workspaceMode === 'prerequisite_dag' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Prerequisite Progression Tree ({selectedDomain.toUpperCase()})
              </h3>
              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" /> Mastered
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-red-500" /> Prerequisite Gap
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-amber-500" /> In Progress
                </span>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              {activeGraph.nodes.map((node, index) => {
                const isSelected = node.id === selectedNode.id;
                const style = getNodeColor(node.state);
                return (
                  <div key={node.id} className="relative">
                    {index < activeGraph.nodes.length - 1 && (
                      <div className="absolute left-6 top-12 bottom-[-16px] w-0.5 bg-slate-200 dark:bg-slate-800 z-0" />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedNodeId(node.id);
                        soundFx.playClick();
                      }}
                      className={`w-full text-left p-4 rounded-xl border relative z-10 transition-all flex items-start justify-between gap-4 cursor-pointer ${
                        style.bg
                      } ${isSelected ? 'ring-2 ring-indigo-500 border-indigo-500' : style.border}`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-5 h-5 rounded-full flex items-center justify-center mt-0.5 shrink-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700">
                          <span className={`w-2.5 h-2.5 rounded-full ${style.dot}`} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-slate-900 dark:text-white">
                              {node.title}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">Tier {node.level}</span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-1">
                            {node.description}
                          </p>
                          {node.keyFormulaOrLaw && (
                            <div className="font-mono text-[11px] text-indigo-700 dark:text-indigo-400 mt-1">
                              <MathText text={node.keyFormulaOrLaw} />
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="font-mono font-bold text-xs text-slate-800 dark:text-slate-200">
                          {node.masteryScore}%
                        </div>
                        <div className="text-[10px] text-slate-400 uppercase mt-0.5">
                          {node.state.replace('_', ' ')}
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5 shadow-sm">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                  <span>Domain: {selectedNode.domain}</span>
                  <span aria-hidden="true">·</span>
                  <span>Tier {selectedNode.level}</span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{selectedNode.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                  {selectedNode.description}
                </p>
              </div>

              {selectedNode.state === 'weak_prerequisite' && (
                <div className="p-4 rounded-xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-800/50 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-red-800 dark:text-red-300 uppercase tracking-wider">
                    <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                    <span>Foundational Prerequisite Gap Detected</span>
                  </div>
                  <p className="text-xs text-red-900 dark:text-red-200 leading-relaxed">
                    Your assessment history shows repeated difficulties on this concept ({selectedNode.masteryScore}% accuracy).
                  </p>
                  {selectedNode.examinerTrap && (
                    <div className="text-xs text-red-800 dark:text-red-300 pt-1">
                      <span className="font-semibold">Examiner Trap: </span>
                      {selectedNode.examinerTrap}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Prerequisite Ancestor Trail:
                </h4>
                {ancestors.length === 0 ? (
                  <div className="text-xs text-slate-500 italic">
                    Root Foundational Axiom (No prior prerequisites required).
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {ancestors.map((anc) => (
                      <div
                        key={anc.id}
                        className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 text-xs flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2">
                          {anc.state === 'mastered' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                          )}
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {anc.title}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {anc.masteryScore}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Concepts Unlocked by This Node:
                </h4>
                {dependents.length === 0 ? (
                  <div className="text-xs text-slate-500 italic">Advanced Capstone Concept</div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {dependents.map((dep) => (
                      <button
                        key={dep.id}
                        type="button"
                        onClick={() => setSelectedNodeId(dep.id)}
                        className="px-2.5 py-1 text-xs font-medium rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 border border-indigo-100 dark:border-indigo-900/40 flex items-center gap-1 cursor-pointer"
                      >
                        <span>{dep.title}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {onStartQuizOnTopic && (
                  <button
                    type="button"
                    onClick={() => onStartQuizOnTopic(selectedDomain, selectedNode.associatedTopic)}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {selectedNode.state === 'weak_prerequisite'
                        ? 'Repair Foundational Gap (Targeted Quiz)'
                        : 'Practice This Concept'}
                    </span>
                  </button>
                )}
                {onOpenNotesOnTopic && (
                  <button
                    type="button"
                    onClick={() => onOpenNotesOnTopic(selectedDomain, selectedNode.associatedTopic)}
                    className="w-full py-2 px-4 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Review Explanatory Notes &amp; Axioms</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: Personal Knowledge Graph & Concept Discovery */}
      {workspaceMode === 'personal_graph' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Interactive Graph Canvas + Concept List */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Network className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Your Personal Concept Network</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Beta · {personalGraph?.nodes.length || 0} concepts · {personalGraph?.edges.length || 0} verified relationships
                  </p>
                </div>
                {selectedPersonalNode && (
                  <button
                    type="button"
                    onClick={() => void handleTracePrereq(selectedPersonalNode.id)}
                    className="px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                  >
                    Trace Prerequisites
                  </button>
                )}
              </div>

              {prereqChain && (
                <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 text-xs space-y-1">
                  <div className="font-semibold text-indigo-900 dark:text-indigo-200">
                    Foundational Order to "{selectedPersonalNode?.label}" ({prereqChain.traversalMs} ms)
                  </div>
                  <p className="text-indigo-800 dark:text-indigo-300">
                    {prereqChain.orderedLabels.length > 0
                      ? `${prereqChain.orderedLabels.join(' → ')} → ${selectedPersonalNode?.label}`
                      : 'No prerequisite parents recorded yet (root node).'}
                  </p>
                </div>
              )}

              {personalGraph && (
                <svg
                  viewBox="0 0 620 290"
                  className="w-full h-64 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                  role="img"
                  aria-label="Personal Knowledge Graph interactive network"
                >
                  {personalGraph.edges.map((edge) => {
                    const p1 = personalNodePositions.get(edge.fromNodeId);
                    const p2 = personalNodePositions.get(edge.toNodeId);
                    if (!p1 || !p2) return null;
                    return (
                      <g key={edge.id}>
                        <line
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke={edge.crossSubject ? '#6366f1' : '#94a3b8'}
                          strokeWidth={edge.crossSubject ? 2.2 : 1.5}
                          strokeDasharray={edge.crossSubject ? '4 3' : undefined}
                        />
                      </g>
                    );
                  })}
                  {personalGraph.nodes.map((node) => {
                    const pos = personalNodePositions.get(node.id);
                    if (!pos) return null;
                    const active = node.id === selectedPersonalNode?.id;
                    const fill =
                      node.masteryPct >= 80
                        ? '#10b981'
                        : node.masteryPct >= 60
                        ? '#f59e0b'
                        : '#ef4444';
                    return (
                      <g
                        key={node.id}
                        onClick={() => setSelectedPersonalNodeId(node.id)}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={pos.x}
                          cy={pos.y}
                          r={active ? 22 : 17}
                          fill={fill}
                          stroke={active ? '#1e1b4b' : '#ffffff'}
                          strokeWidth={active ? 3 : 2}
                        />
                        <text
                          x={pos.x}
                          y={pos.y + 4}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="bold"
                          fill="#ffffff"
                        >
                          {node.masteryPct}%
                        </text>
                        <text
                          x={pos.x}
                          y={pos.y + 34}
                          textAnchor="middle"
                          fontSize="10"
                          fill="#475569"
                        >
                          {node.label.slice(0, 22)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}

              {/* Accessible keyboard list of nodes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {personalGraph?.nodes.map((node) => {
                  const active = node.id === selectedPersonalNode?.id;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => setSelectedPersonalNodeId(node.id)}
                      className={`text-left p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                        active
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                        <span className="truncate pr-2">{node.label}</span>
                        <span className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                          {node.masteryPct}%
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        {node.subject} · {node.evidence.length} evidence item(s)
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Inspector + Add Concept / Edge / Evidence */}
            <div className="lg:col-span-5 space-y-4">
              {selectedPersonalNode && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
                  <div>
                    <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {selectedPersonalNode.subject} · Mastery {selectedPersonalNode.masteryPct}% ({selectedPersonalNode.confidenceLevel})
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {selectedPersonalNode.label}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      {selectedPersonalNode.description}
                    </p>
                  </div>

                  {/* Evidence List */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <FileCheck2 className="w-3.5 h-3.5" />
                      <span>Learning Evidence</span>
                    </div>
                    {selectedPersonalNode.evidence.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">No evidence logged yet.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {selectedPersonalNode.evidence.slice(0, 4).map((ev) => (
                          <li
                            key={ev.id}
                            className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs flex justify-between gap-2"
                          >
                            <span className="text-slate-700 dark:text-slate-200">{ev.summary}</span>
                            {typeof ev.accuracyPct === 'number' && (
                              <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                                {ev.accuracyPct}%
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Attach Evidence Form */}
                  <form onSubmit={handleAttachEvidence} className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div className="font-bold text-slate-700 dark:text-slate-300">Log Mastery Evidence</div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={evidenceSummary}
                        onChange={(e) => setEvidenceSummary(e.target.value)}
                        placeholder="e.g. Solved 8/10 kinetics problems"
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={evidenceAccuracy}
                        onChange={(e) => setEvidenceAccuracy(Number(e.target.value))}
                        className="w-16 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                        aria-label="Accuracy percentage"
                      />
                      <button
                        type="submit"
                        disabled={!evidenceSummary.trim()}
                        className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-semibold hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
                      >
                        Log
                      </button>
                    </div>
                  </form>

                  {/* Link Relationship Form */}
                  <form onSubmit={handleAddEdge} className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Link from "{selectedPersonalNode.label}"</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={edgeTargetId}
                        onChange={(e) => setEdgeTargetId(e.target.value)}
                        className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="">Target concept...</option>
                        {personalGraph?.nodes
                          .filter((n) => n.id !== selectedPersonalNode.id)
                          .map((n) => (
                            <option key={n.id} value={n.id}>
                              {n.label}
                            </option>
                          ))}
                      </select>
                      <select
                        value={edgeKind}
                        onChange={(e) => setEdgeKind(e.target.value as KnowledgeRelationKind)}
                        className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="prerequisite">Prerequisite For</option>
                        <option value="reinforces">Reinforces</option>
                        <option value="cross_subject_bridge">Cross-Subject Bridge</option>
                        <option value="applied_in">Applied In</option>
                      </select>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={edgeRationale}
                        onChange={(e) => setEdgeRationale(e.target.value)}
                        placeholder="Shared principle or dependency reason..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <button
                        type="submit"
                        disabled={graphLoading || !edgeTargetId || !edgeRationale.trim()}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                      >
                        Link
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Add Concept Node */}
              <form
                onSubmit={handleAddConcept}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 text-xs"
              >
                <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-indigo-600" />
                  <span>Add Personal Concept Node</span>
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newConceptLabel}
                    onChange={(e) => setNewConceptLabel(e.target.value)}
                    placeholder="Concept title (e.g. Bayes Theorem)"
                    className="col-span-2 sm:col-span-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    type="text"
                    value={newConceptSubject}
                    onChange={(e) => setNewConceptSubject(e.target.value)}
                    placeholder="Subject"
                    className="col-span-2 sm:col-span-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <label className="text-slate-600 dark:text-slate-400 shrink-0">
                    Self-Assessed Mastery: <strong className="font-mono tabular-nums">{newConceptMastery}%</strong>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={newConceptMastery}
                    onChange={(e) => setNewConceptMastery(Number(e.target.value))}
                    className="flex-1 accent-indigo-600"
                  />
                </div>
                <input
                  type="text"
                  value={newConceptDesc}
                  onChange={(e) => setNewConceptDesc(e.target.value)}
                  placeholder="Short note or boundary condition..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  disabled={graphLoading || !newConceptLabel.trim()}
                  className="w-full py-2 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  Save Concept to Graph
                </button>
              </form>
            </div>
          </div>

          {/* Feature 7: AI Concept Relationship Discovery */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Search className="w-4 h-4 text-teal-600" />
                  <span>AI Concept Relationship Discovery</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Experimental · Proposed connections require your explicit confirmation before modifying your Personal Knowledge Graph.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 text-xs">
              <input
                type="text"
                value={discoveryFocal}
                onChange={(e) => setDiscoveryFocal(e.target.value)}
                placeholder="Concept to connect (e.g. Exponential Decay)"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={discoverySubject}
                onChange={(e) => setDiscoverySubject(e.target.value)}
                placeholder="Subject (e.g. Chemistry)"
                className="sm:w-48 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={discovering || !discoveryFocal.trim()}
                onClick={() => void handleDiscoverConcepts()}
                className="px-4 py-2 min-h-[40px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {discovering ? 'Discovering...' : 'Discover Bridges'}
              </button>
            </div>

            {proposals.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                {proposals.map((prop) => (
                  <div
                    key={prop.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                      <span>
                        {prop.fromConcept} ({prop.fromSubject}) ↔ {prop.toConcept} ({prop.toSubject})
                      </span>
                      <span className="font-mono tabular-nums text-teal-600 dark:text-teal-400">
                        {prop.confidencePct}%
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{prop.sharedMechanism}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{prop.explanation}</p>
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => void handleAcceptProposal(prop)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 cursor-pointer"
                      >
                        Confirm &amp; Add to Graph
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE 3: Intelligent Cross-Subject Connections (Feature 12) */}
      {workspaceMode === 'cross_subject' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Compass className="w-4 h-4 text-indigo-600" />
                <span>Intelligent Cross-Subject Connections</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Beta · Structural laws and mathematical analogies shared across distinct academic disciplines.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {['all', 'Physics', 'Chemistry', 'Mathematics', 'Biology', 'Economics'].map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setCrossSubjectFilter(subj)}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    crossSubjectFilter === subj
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {subj === 'all' ? 'All Disciplines' : subj}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCrossConnections.map((conn) => (
              <div
                key={conn.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      {conn.fromSubject} ↔ {conn.toSubject} · {conn.difficulty}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {conn.title}
                    </h3>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    {conn.fromConcept} ↔ {conn.toConcept}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{conn.sharedPrinciple}</p>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  <strong>Transfer Insight:</strong> {conn.realWorldTransfer}
                </p>
                {onStartQuizOnTopic && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onStartQuizOnTopic(conn.fromSubject, conn.fromConcept)}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Practice {conn.fromSubject}
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartQuizOnTopic(conn.toSubject, conn.toConcept)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                    >
                      Practice {conn.toSubject}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
