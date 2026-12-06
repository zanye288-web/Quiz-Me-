import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sliders,
  Zap,
} from 'lucide-react';
import type {
  DeepLearningWorkspaceState,
  ExperimentTrialRecord,
  LotkaVolterraState,
} from '../../types/deepLearning';
import {
  GUIDED_EXPERIMENTS,
  evaluateBohrDissociation,
  evaluateCircuitNetwork,
  evaluateIdealGasLaw,
  evaluatePendulumTrial,
  evaluatePlantVascularFlow,
  evaluateProjectileMotion,
  evaluateTitrationState,
  evaluateWaveInterference,
  stepLotkaVolterra,
} from '../../services/deepLearningEngines';
import { saveDeepLearningState } from '../../services/deepLearningPersistence';
import { experimentalLearningClient } from '../../services/experimentalLearningClient';
import {
  SIMULATION_CONTROLLED_DISCLAIMER,
  type DynamicScenarioDefinition,
  type DynamicScenarioEvaluationResult,
} from '../../types/experimentalLearning';
import { soundFx } from '../../utils/audio';

type LabBenchKind = 'titration' | 'circuits' | 'ideal_gas' | 'projectile';
type SimulationKind = 'bohr' | 'vascular' | 'lotka_volterra' | 'wave_interference' | 'dynamic_scenarios';

interface VirtualLabAndSimulationsPanelProps {
  section: 'virtual_lab' | 'experiments' | 'simulations';
  deepState: DeepLearningWorkspaceState;
  onUpdateState: (next: DeepLearningWorkspaceState) => void;
}

export const VirtualLabAndSimulationsPanel: React.FC<VirtualLabAndSimulationsPanelProps> = ({
  section,
  deepState,
  onUpdateState,
}) => {
  // ---------------- Virtual Lab State ----------------
  const [labBench, setLabBench] = useState<LabBenchKind>('titration');
  const [acidMode, setAcidMode] = useState<'strong_hcl' | 'weak_acetic'>('strong_hcl');
  const [titrantMl, setTitrantMl] = useState<number>(15);
  const [acidMolarity, setAcidMolarity] = useState<number>(0.1);

  const [circuitTopology, setCircuitTopology] = useState<'series' | 'parallel'>('series');
  const [voltageV, setVoltageV] = useState<number>(12);
  const [r1Ohm, setR1Ohm] = useState<number>(10);
  const [r2Ohm, setR2Ohm] = useState<number>(20);

  const [gasMoles, setGasMoles] = useState<number>(1.0);
  const [gasTempK, setGasTempK] = useState<number>(298);
  const [gasVolL, setGasVolL] = useState<number>(22.4);

  const [projAngle, setProjAngle] = useState<number>(45);
  const [projVelocity, setProjVelocity] = useState<number>(24);
  const [projGravity, setProjGravity] = useState<number>(9.81);
  const [projDrag, setProjDrag] = useState<boolean>(false);

  // ---------------- Guided Experiments State ----------------
  const [selectedExpId, setSelectedExpId] = useState<string>(GUIDED_EXPERIMENTS[0].id);
  const [pendulumLength, setPendulumLength] = useState<number>(1.0);
  const [pendulumMass, setPendulumMass] = useState<number>(1.0);
  const [expTitrationMl, setExpTitrationMl] = useState<number>(20);

  // ---------------- Interactive Simulations State ----------------
  const [simKind, setSimKind] = useState<SimulationKind>('bohr');
  const [bloodPh, setBloodPh] = useState<number>(7.4);
  const [pCo2, setPCo2] = useState<number>(40);
  const [bodyTemp, setBodyTemp] = useState<number>(37);

  const [plantLight, setPlantLight] = useState<number>(70);
  const [plantHumidity, setPlantHumidity] = useState<number>(50);
  const [plantSoilWater, setPlantSoilWater] = useState<number>(65);

  const [ecoRunning, setEcoRunning] = useState<boolean>(false);
  const [ecoAlpha, setEcoAlpha] = useState<number>(1.1);
  const [ecoBeta, setEcoBeta] = useState<number>(0.4);
  const [ecoHistory, setEcoHistory] = useState<LotkaVolterraState[]>([
    { step: 0, time: 0, prey: 10, predator: 4 },
  ]);

  const [waveLambdaNm, setWaveLambdaNm] = useState<number>(550);
  const [waveSlitMm, setWaveSlitMm] = useState<number>(0.25);
  const [waveScreenM, setWaveScreenM] = useState<number>(1.5);

  // ---------------- Dynamic Learning Scenarios State (Phase 12) ----------------
  const [dynamicScenarios, setDynamicScenarios] = useState<DynamicScenarioDefinition[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('');
  const [scenarioStageIndex, setScenarioStageIndex] = useState<number>(0);
  const [scenarioEval, setScenarioEval] = useState<DynamicScenarioEvaluationResult | null>(null);
  const [scenarioScore, setScenarioScore] = useState<number>(0);

  const ecoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    experimentalLearningClient
      .listDynamicScenarios()
      .then((res) => {
        if (!active) return;
        setDynamicScenarios(res.scenarios);
        if (res.scenarios.length > 0) {
          setSelectedScenarioId(res.scenarios[0].id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (section === 'simulations' && simKind === 'lotka_volterra' && ecoRunning) {
      ecoTimerRef.current = window.setInterval(() => {
        setEcoHistory((prev) => {
          const last = prev[prev.length - 1];
          const next = stepLotkaVolterra(last, {
            alpha: ecoAlpha,
            beta: ecoBeta,
            delta: 0.12,
            gamma: 0.45,
          });
          return [...prev.slice(-70), next];
        });
      }, 120);
    }
    return () => {
      if (ecoTimerRef.current !== null) {
        window.clearInterval(ecoTimerRef.current);
        ecoTimerRef.current = null;
      }
    };
  }, [section, simKind, ecoRunning, ecoAlpha, ecoBeta]);

  // Derived Calculations
  const titrationRes = useMemo(
    () =>
      evaluateTitrationState({
        acidVolumeMl: 25,
        acidMolarity,
        baseVolumeMl: titrantMl,
        baseMolarity: 0.1,
        acidMode,
      }),
    [acidMolarity, titrantMl, acidMode]
  );

  const titrationCurvePoints = useMemo(() => {
    const pts: Array<{ v: number; pH: number }> = [];
    for (let v = 0; v <= 50; v += 1) {
      const r = evaluateTitrationState({
        acidVolumeMl: 25,
        acidMolarity,
        baseVolumeMl: v,
        baseMolarity: 0.1,
        acidMode,
      });
      pts.push({ v, pH: r.pH });
    }
    return pts;
  }, [acidMolarity, acidMode]);

  const circuitRes = useMemo(
    () => evaluateCircuitNetwork({ voltageVolt: voltageV, r1Ohm, r2Ohm, topology: circuitTopology }),
    [voltageV, r1Ohm, r2Ohm, circuitTopology]
  );

  const gasRes = useMemo(
    () => evaluateIdealGasLaw({ moles: gasMoles, temperatureK: gasTempK, volumeL: gasVolL }),
    [gasMoles, gasTempK, gasVolL]
  );

  const projVacuum = useMemo(
    () =>
      evaluateProjectileMotion({
        angleDeg: projAngle,
        velocityMs: projVelocity,
        gravityMs2: projGravity,
        enableAirDrag: false,
      }),
    [projAngle, projVelocity, projGravity]
  );

  const projActive = useMemo(
    () =>
      evaluateProjectileMotion({
        angleDeg: projAngle,
        velocityMs: projVelocity,
        gravityMs2: projGravity,
        enableAirDrag: projDrag,
      }),
    [projAngle, projVelocity, projGravity, projDrag]
  );

  const bohrRes = useMemo(
    () => evaluateBohrDissociation({ bloodPh, pCo2MmHg: pCo2, temperatureC: bodyTemp }),
    [bloodPh, pCo2, bodyTemp]
  );

  const vascularRes = useMemo(
    () =>
      evaluatePlantVascularFlow({
        lightIntensityPct: plantLight,
        airHumidityPct: plantHumidity,
        soilWaterPct: plantSoilWater,
      }),
    [plantLight, plantHumidity, plantSoilWater]
  );

  const waveRes = useMemo(
    () =>
      evaluateWaveInterference({
        wavelengthNm: waveLambdaNm,
        slitSeparationMm: waveSlitMm,
        screenDistanceM: waveScreenM,
      }),
    [waveLambdaNm, waveSlitMm, waveScreenM]
  );

  // ---------------- Guided Experiments Handlers ----------------
  const activeExperiment =
    GUIDED_EXPERIMENTS.find((e) => e.id === selectedExpId) || GUIDED_EXPERIMENTS[0];
  const selectedHypothesisId = deepState.experimentHypotheses[activeExperiment.id] || '';
  const selectedHypothesis = activeExperiment.hypotheses.find((h) => h.id === selectedHypothesisId);
  const expTrials = deepState.experimentTrials.filter((t) => t.experimentId === activeExperiment.id);

  const handleSelectHypothesis = (hypId: string) => {
    soundFx.playClick();
    onUpdateState(
      saveDeepLearningState({
        ...deepState,
        experimentHypotheses: {
          ...deepState.experimentHypotheses,
          [activeExperiment.id]: hypId,
        },
      })
    );
  };

  const handleRecordExperimentTrial = () => {
    soundFx.playClick();
    let trial: ExperimentTrialRecord;
    if (activeExperiment.id === 'pendulum_period') {
      const res = evaluatePendulumTrial(pendulumLength, pendulumMass, 9.81);
      trial = {
        id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        experimentId: activeExperiment.id,
        inputs: { Length_m: pendulumLength, Mass_kg: pendulumMass },
        outputs: { Period_s: res.periodSec, Frequency_Hz: res.frequencyHz },
        recordedAt: new Date().toISOString(),
      };
    } else {
      const res = evaluateTitrationState({
        acidVolumeMl: 25,
        acidMolarity: 0.15,
        baseVolumeMl: expTitrationMl,
        baseMolarity: 0.1,
        acidMode: 'strong_hcl',
      });
      trial = {
        id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        experimentId: activeExperiment.id,
        inputs: { NaOH_mL: expTitrationMl, HCl_M: 0.15 },
        outputs: { pH: res.pH, State: res.region },
        recordedAt: new Date().toISOString(),
      };
    }

    onUpdateState(
      saveDeepLearningState({
        ...deepState,
        experimentTrials: [trial, ...deepState.experimentTrials].slice(0, 60),
      })
    );
  };

  // ==================== RENDER GUIDED EXPERIMENTS ====================
  if (section === 'experiments') {
    const pendulumEval = evaluatePendulumTrial(pendulumLength, pendulumMass, 9.81);
    const expTitrationEval = evaluateTitrationState({
      acidVolumeMl: 25,
      acidMolarity: 0.15,
      baseVolumeMl: expTitrationMl,
      baseMolarity: 0.1,
      acidMode: 'strong_hcl',
    });

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          {GUIDED_EXPERIMENTS.map((exp) => (
            <button
              key={exp.id}
              type="button"
              onClick={() => setSelectedExpId(exp.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                selectedExpId === exp.id
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              {exp.discipline}: {exp.title}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Step 1: Hypothesis Selection */}
          <div className="lg:col-span-5 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div>
              <div className="text-xs font-semibold text-teal-600 dark:text-teal-400">
                Step 1 · Formulate Hypothesis
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                {activeExperiment.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                {activeExperiment.question}
              </p>
            </div>

            <div className="space-y-2">
              {activeExperiment.hypotheses.map((h) => {
                const chosen = selectedHypothesisId === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleSelectHypothesis(h.id)}
                    className={`w-full text-left p-3 rounded-xl border text-xs transition-colors cursor-pointer ${
                      chosen
                        ? h.isScientificallyAccurate
                          ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30 text-slate-900 dark:text-white'
                          : 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-semibold leading-snug">{h.label}</div>
                    {chosen && (
                      <div className="mt-2 pt-2 border-t border-black/10 dark:border-white/10 text-[11px] flex items-start gap-1.5">
                        {h.isScientificallyAccurate ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        )}
                        <span>{h.explanation}</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Controlled Trials & Observation Table */}
          <div className="lg:col-span-7 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div className="text-xs font-semibold text-teal-600 dark:text-teal-400">
                  Step 2 · Run Controlled Trials &amp; Log Measurements
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {activeExperiment.targetConditionDescription}
                </p>
              </div>
              <span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                Trials Recorded: {expTrials.length} / {activeExperiment.minTrialsRequired}+
              </span>
            </div>

            {activeExperiment.id === 'pendulum_period' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                <label className="space-y-1.5">
                  <div className="flex justify-between font-semibold">
                    <span>Length L (m)</span>
                    <span className="font-mono tabular-nums text-teal-600">{pendulumLength.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={4.0}
                    step={0.25}
                    value={pendulumLength}
                    onChange={(e) => setPendulumLength(Number(e.target.value))}
                    className="w-full accent-teal-600"
                  />
                </label>

                <label className="space-y-1.5">
                  <div className="flex justify-between font-semibold">
                    <span>Bob Mass m (kg)</span>
                    <span className="font-mono tabular-nums text-teal-600">{pendulumMass.toFixed(1)} kg</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={5.0}
                    step={0.5}
                    value={pendulumMass}
                    onChange={(e) => setPendulumMass(Number(e.target.value))}
                    className="w-full accent-teal-600"
                  />
                </label>

                <div className="flex flex-col justify-between">
                  <div className="font-semibold text-slate-500 dark:text-slate-400">Measured Period</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {pendulumEval.periodSec} s
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                <label className="space-y-1.5">
                  <div className="flex justify-between font-semibold">
                    <span>0.10 M NaOH Added (mL)</span>
                    <span className="font-mono tabular-nums text-teal-600">{expTitrationMl.toFixed(1)} mL</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    step={0.5}
                    value={expTitrationMl}
                    onChange={(e) => setExpTitrationMl(Number(e.target.value))}
                    className="w-full accent-teal-600"
                  />
                </label>

                <div className="flex flex-col justify-between">
                  <div className="font-semibold text-slate-500 dark:text-slate-400">Solution pH (25 mL of 0.15 M HCl)</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    pH {expTitrationEval.pH.toFixed(2)}
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 flex-wrap">
              <button
                type="button"
                onClick={handleRecordExperimentTrial}
                className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                Record Measurement Trial
              </button>
              <div className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                {activeExperiment.lawSummary}
              </div>
            </div>

            {expTrials.length > 0 && (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2 font-semibold">#</th>
                      {Object.keys(expTrials[0].inputs).map((k) => (
                        <th key={k} className="px-3 py-2 font-semibold">{k}</th>
                      ))}
                      {Object.keys(expTrials[0].outputs).map((k) => (
                        <th key={k} className="px-3 py-2 font-semibold">{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums font-mono">
                    {expTrials.slice(0, 8).map((tr, idx) => (
                      <tr key={tr.id}>
                        <td className="px-3 py-2 text-slate-500">{expTrials.length - idx}</td>
                        {Object.values(tr.inputs).map((val, i) => (
                          <td key={i} className="px-3 py-2">{String(val)}</td>
                        ))}
                        {Object.values(tr.outputs).map((val, i) => (
                          <td key={i} className="px-3 py-2 font-bold text-teal-600 dark:text-teal-400">
                            {String(val)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {selectedHypothesis?.isScientificallyAccurate && expTrials.length >= activeExperiment.minTrialsRequired && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Experiment Verified: Recorded trials empirically confirm the underlying physical law.</span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== RENDER INTERACTIVE EDUCATIONAL SIMULATIONS ====================
  if (section === 'simulations') {
    const activeScenario =
      dynamicScenarios.find((d) => d.id === selectedScenarioId) || dynamicScenarios[0];
    const activeStage = activeScenario?.stages[scenarioStageIndex] || activeScenario?.stages[0];

    const handleChooseScenarioOption = async (optionId: string) => {
      if (!activeScenario || !activeStage) return;
      try {
        const res = await experimentalLearningClient.evaluateDynamicScenarioStep(
          activeScenario.id,
          activeStage.stageNumber,
          optionId
        );
        setScenarioEval(res.evaluation);
        setScenarioScore((s) => s + res.evaluation.scoreDelta);
        soundFx.playClick();
      } catch {
        // Ignore transient network errors
      }
    };

    return (
      <div className="space-y-5">
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            <strong>Computational Simulation Notice:</strong> {SIMULATION_CONTROLLED_DISCLAIMER}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'bohr' as const, label: 'Bohr Effect (O₂ Dissociation)' },
            { id: 'vascular' as const, label: 'Plant Xylem & Phloem Transport' },
            { id: 'lotka_volterra' as const, label: 'Predator–Prey Ecosystem' },
            { id: 'wave_interference' as const, label: 'Double-Slit Wave Interference' },
            { id: 'dynamic_scenarios' as const, label: 'Dynamic Rule Scenarios (Beta)' },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSimKind(s.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                simKind === s.id
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* 1. Bohr Effect Curve */}
        {simKind === 'bohr' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-teal-600" />
                <span>Physiological Controls</span>
              </h3>

              <label className="block space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Blood pH</span>
                  <span className="font-mono tabular-nums text-teal-600">{bloodPh.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={6.9}
                  max={7.7}
                  step={0.05}
                  value={bloodPh}
                  onChange={(e) => setBloodPh(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Capillary pCO₂ (mmHg)</span>
                  <span className="font-mono tabular-nums text-teal-600">{pCo2} mmHg</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={80}
                  step={2}
                  value={pCo2}
                  onChange={(e) => setPCo2(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Tissue Temperature (°C)</span>
                  <span className="font-mono tabular-nums text-teal-600">{bodyTemp.toFixed(1)} °C</span>
                </div>
                <input
                  type="range"
                  min={32}
                  max={41}
                  step={0.5}
                  value={bodyTemp}
                  onChange={(e) => setBodyTemp(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </label>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setBloodPh(7.15);
                    setPCo2(68);
                    setBodyTemp(39.5);
                  }}
                  className="py-2 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold cursor-pointer"
                >
                  Sprint Muscle Preset
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBloodPh(7.4);
                    setPCo2(40);
                    setBodyTemp(37);
                  }}
                  className="py-2 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold cursor-pointer"
                >
                  Rest Baseline
                </button>
              </div>
            </div>

            <div className="lg:col-span-8 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Hemoglobin O₂ Dissociation Curve (Hill n = 2.7)
                </h3>
                <div className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  P50: <strong>{bohrRes.p50MmHg} mmHg</strong> · Unloaded (100→40 mmHg):{' '}
                  <strong className="text-teal-600">{bohrRes.oxygenUnloadedPct}%</strong>
                </div>
              </div>

              <svg
                viewBox="0 0 560 250"
                className="w-full h-60 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                role="img"
                aria-label="Hemoglobin oxygen dissociation plot"
              >
                <line x1="50" y1="210" x2="530" y2="210" stroke="#94a3b8" strokeWidth="1.5" />
                <line x1="50" y1="20" x2="50" y2="210" stroke="#94a3b8" strokeWidth="1.5" />
                {/* 50% horizontal guide */}
                <line x1="50" y1="115" x2="530" y2="115" stroke="#cbd5e1" strokeDasharray="4 4" />
                <text x="16" y="119" fill="#64748b" fontSize="10">50%</text>
                <text x="12" y="28" fill="#64748b" fontSize="10">100%</text>
                <text x="240" y="238" fill="#64748b" fontSize="11">Partial Pressure pO₂ (mmHg)</text>

                {/* Baseline normal dashed curve */}
                <polyline
                  fill="none"
                  stroke="#94a3b8"
                  strokeWidth="2"
                  strokeDasharray="5 4"
                  points={bohrRes.curve
                    .map((pt) => `${50 + (pt.pO2 / 120) * 470},${210 - (pt.normalPct / 100) * 185}`)
                    .join(' ')}
                />
                {/* Shifted active curve */}
                <polyline
                  fill="none"
                  stroke="#0d9488"
                  strokeWidth="3"
                  points={bohrRes.curve
                    .map((pt) => `${50 + (pt.pO2 / 120) * 470},${210 - (pt.saturationPct / 100) * 185}`)
                    .join(' ')}
                />
              </svg>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-700 dark:text-slate-300">
                <strong>Shift State:</strong>{' '}
                {bohrRes.shiftDirection === 'right_enhanced_unloading'
                  ? 'Rightward Bohr shift — reduced affinity favors rapid oxygen unloading in metabolically active tissues.'
                  : bohrRes.shiftDirection === 'left_higher_affinity'
                    ? 'Leftward shift — higher affinity favors pulmonary oxygen loading.'
                    : 'Normal physiological equilibrium (P50 ≈ 26.8 mmHg).'}
              </div>
            </div>
          </div>
        )}

        {/* 2. Plant Xylem & Phloem Transport */}
        {simKind === 'vascular' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Environmental Leaf &amp; Soil Controls
              </h3>
              <label className="block space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Solar Light Intensity</span>
                  <span className="font-mono tabular-nums">{plantLight}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={plantLight}
                  onChange={(e) => setPlantLight(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Ambient Air Humidity</span>
                  <span className="font-mono tabular-nums">{plantHumidity}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={95}
                  value={plantHumidity}
                  onChange={(e) => setPlantHumidity(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Soil Moisture Content</span>
                  <span className="font-mono tabular-nums">{plantSoilWater}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={plantSoilWater}
                  onChange={(e) => setPlantSoilWater(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </label>
            </div>

            <div className="lg:col-span-7 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Xylem Transpiration Pull &amp; Phloem Pressure-Flow Metrics
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                {[
                  { label: 'Stomatal Openness', val: `${vascularRes.stomatalConductancePct}%` },
                  { label: 'Xylem Pull Rate', val: `${vascularRes.transpirationRateRel} rel` },
                  { label: 'Xylem Tension', val: `${vascularRes.xylemTensionMpa} MPa` },
                  { label: 'Phloem Sucrose', val: `${vascularRes.phloemSucroseFluxRel} rel` },
                ].map((m) => (
                  <div key={m.label} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{m.label}</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400 mt-1">
                      {m.val}
                    </div>
                  </div>
                ))}
              </div>
              <div
                className={`p-3.5 rounded-xl border text-xs font-medium ${
                  vascularRes.wiltingRisk
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                    : 'bg-teal-50 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                {vascularRes.statusSummary}
              </div>
            </div>
          </div>
        )}

        {/* 3. Predator-Prey Lotka-Volterra */}
        {simKind === 'lotka_volterra' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Lotka–Volterra RK4 Controls
              </h3>
              <label className="block space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Prey Growth Rate (&alpha;)</span>
                  <span className="font-mono tabular-nums">{ecoAlpha.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.0}
                  step={0.1}
                  value={ecoAlpha}
                  onChange={(e) => setEcoAlpha(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Predation Rate (&beta;)</span>
                  <span className="font-mono tabular-nums">{ecoBeta.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.8}
                  step={0.05}
                  value={ecoBeta}
                  onChange={(e) => setEcoBeta(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </label>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEcoRunning((r) => !r)}
                  className="flex-1 py-2 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {ecoRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{ecoRunning ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEcoHistory((prev) => [
                      ...prev.slice(-70),
                      stepLotkaVolterra(prev[prev.length - 1], {
                        alpha: ecoAlpha,
                        beta: ecoBeta,
                        delta: 0.12,
                        gamma: 0.45,
                      }),
                    ])
                  }
                  className="py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer flex items-center gap-1"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Step</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEcoRunning(false);
                    setEcoHistory([{ step: 0, time: 0, prey: 10, predator: 4 }]);
                  }}
                  className="py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-8 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Population Oscillations Over Time
                </h3>
                <div className="font-mono tabular-nums space-x-3">
                  <span className="text-emerald-600 font-semibold">
                    Prey: {ecoHistory[ecoHistory.length - 1].prey}
                  </span>
                  <span className="text-rose-600 font-semibold">
                    Predators: {ecoHistory[ecoHistory.length - 1].predator}
                  </span>
                </div>
              </div>
              <svg
                viewBox="0 0 560 220"
                className="w-full h-56 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                role="img"
                aria-label="Predator-prey population curves"
              >
                <line x1="35" y1="195" x2="540" y2="195" stroke="#94a3b8" strokeWidth="1" />
                <polyline
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2.5"
                  points={ecoHistory
                    .map(
                      (pt, idx) =>
                        `${35 + (idx / Math.max(1, ecoHistory.length - 1)) * 500},${Math.max(15, 195 - pt.prey * 6)}`
                    )
                    .join(' ')}
                />
                <polyline
                  fill="none"
                  stroke="#f43f5e"
                  strokeWidth="2.5"
                  points={ecoHistory
                    .map(
                      (pt, idx) =>
                        `${35 + (idx / Math.max(1, ecoHistory.length - 1)) * 500},${Math.max(15, 195 - pt.predator * 6)}`
                    )
                    .join(' ')}
                />
              </svg>
            </div>
          </div>
        )}

        {/* 4. Double-Slit Wave Interference */}
        {simKind === 'wave_interference' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Optical Bench Parameters
              </h3>
              <label className="block space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Wavelength (&lambda;)</span>
                  <span className="font-mono tabular-nums">{waveLambdaNm} nm</span>
                </div>
                <input
                  type="range"
                  min={400}
                  max={700}
                  step={10}
                  value={waveLambdaNm}
                  onChange={(e) => setWaveLambdaNm(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Slit Separation (d)</span>
                  <span className="font-mono tabular-nums">{waveSlitMm.toFixed(2)} mm</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.6}
                  step={0.05}
                  value={waveSlitMm}
                  onChange={(e) => setWaveSlitMm(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Screen Distance (L)</span>
                  <span className="font-mono tabular-nums">{waveScreenM.toFixed(1)} m</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={3.5}
                  step={0.25}
                  value={waveScreenM}
                  onChange={(e) => setWaveScreenM(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </label>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono tabular-nums">
                Fringe Spacing (&Delta;y = &lambda;L / d): <strong>{waveRes.fringeSpacingMm} mm</strong>
              </div>
            </div>

            <div className="lg:col-span-8 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Screen Intensity Profile I(y)
              </h3>
              <svg
                viewBox="0 0 560 210"
                className="w-full h-52 rounded-xl bg-slate-950 border border-slate-800"
                role="img"
                aria-label="Double-slit interference intensity plot"
              >
                <polyline
                  fill="none"
                  stroke={waveLambdaNm < 490 ? '#38bdf8' : waveLambdaNm < 580 ? '#4ade80' : '#f87171'}
                  strokeWidth="2.5"
                  points={waveRes.profile
                    .map(
                      (pt) =>
                        `${20 + ((pt.positionMm + 20) / 40) * 520},${190 - pt.intensity * 165}`
                    )
                    .join(' ')}
                />
              </svg>
            </div>
          </div>
        )}
        {/* 5. Dynamic Rule-Verifiable Learning Scenarios (Phase 12) */}
        {simKind === 'dynamic_scenarios' && activeScenario && activeStage && (
          <div className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex flex-wrap gap-2">
                {dynamicScenarios.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setSelectedScenarioId(sc.id);
                      setScenarioStageIndex(0);
                      setScenarioEval(null);
                      setScenarioScore(0);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                      activeScenario.id === sc.id
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {sc.discipline}: {sc.title}
                  </button>
                ))}
              </div>
              <span className="font-mono text-xs font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                Scenario Score: {scenarioScore}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <p className="text-slate-700 dark:text-slate-300">{activeScenario.overview}</p>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="font-bold text-slate-800 dark:text-slate-200">
                  Enforced Scientific Invariants:
                </div>
                <ul className="list-disc pl-5 text-slate-600 dark:text-slate-300 space-y-0.5">
                  {activeScenario.coreInvariants.map((inv, idx) => (
                    <li key={idx}>{inv}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-3 text-xs">
              <div className="font-bold text-slate-900 dark:text-white">
                Stage {activeStage.stageNumber}/{activeScenario.stages.length}: {activeStage.situationPrompt}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {activeStage.stateVariables.map((v) => (
                  <div
                    key={v.label}
                    className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  >
                    <div className="text-[11px] text-slate-500">{v.label}</div>
                    <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                      {v.value} · <span className="uppercase text-[10px]">{v.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {activeStage.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void handleChooseScenarioOption(opt.id)}
                  className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-teal-500 transition-colors cursor-pointer space-y-1"
                >
                  <div className="font-bold text-slate-900 dark:text-white">{opt.label}</div>
                  <div className="text-[11px] font-mono text-teal-700 dark:text-teal-400">
                    {opt.parameterDeltaSummary}
                  </div>
                </button>
              ))}
            </div>

            {scenarioEval && (
              <div
                className={`p-4 rounded-xl border text-xs space-y-2 ${
                  scenarioEval.invariantsPassed
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30'
                }`}
              >
                <div className="font-bold flex items-center justify-between">
                  <span>
                    {scenarioEval.invariantsPassed
                      ? 'Scientific Invariants Preserved'
                      : 'Invariant Violation Detected'}
                  </span>
                  <span className="font-mono tabular-nums">+{scenarioEval.scoreDelta} pts</span>
                </div>
                <p className="text-slate-700 dark:text-slate-200">{scenarioEval.outcomeNarrative}</p>
                <div className="space-y-1">
                  {scenarioEval.checks.map((chk) => (
                    <div
                      key={chk.invariantId}
                      className="flex items-center justify-between p-2 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700"
                    >
                      <span>
                        {chk.passed ? 'PASS' : 'FAIL'} · {chk.label}
                      </span>
                      <span className="font-mono tabular-nums">
                        {chk.measuredValue} (Expected: {chk.expectedBound})
                      </span>
                    </div>
                  ))}
                </div>
                <p className="font-medium text-slate-800 dark:text-slate-200">
                  Takeaway: {scenarioEval.pedagogicalTakeaway}
                </p>
                {scenarioStageIndex < activeScenario.stages.length - 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setScenarioStageIndex((i) => i + 1);
                      setScenarioEval(null);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer"
                  >
                    Advance to Stage {scenarioStageIndex + 2}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ==================== RENDER VIRTUAL LABORATORY ====================
  return (
    <div className="space-y-5">
      <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          <strong>Virtual Laboratory Scope:</strong> {SIMULATION_CONTROLLED_DISCLAIMER}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'titration' as const, label: 'Acid–Base Titration Bench' },
          { id: 'circuits' as const, label: 'DC Circuit & Kirchhoff Bench' },
          { id: 'ideal_gas' as const, label: 'Ideal Gas Piston (PV=nRT)' },
          { id: 'projectile' as const, label: 'Projectile Kinematics & Drag' },
        ].map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => setLabBench(b.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer whitespace-nowrap ${
              labBench === b.id
                ? 'bg-teal-600 text-white border-teal-600'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>

      {/* Bench 1: Titration */}
      {labBench === 'titration' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-teal-600" />
                <span>Burette &amp; Analyte Controls</span>
              </h3>
              <select
                value={acidMode}
                onChange={(e) => setAcidMode(e.target.value as 'strong_hcl' | 'weak_acetic')}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="strong_hcl">Strong Acid (HCl)</option>
                <option value="weak_acetic">Weak Acid (CH₃COOH)</option>
              </select>
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between font-semibold">
                <span>Analyte Molarity (25 mL)</span>
                <span className="font-mono tabular-nums">{acidMolarity.toFixed(2)} M</span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.2}
                step={0.01}
                value={acidMolarity}
                onChange={(e) => setAcidMolarity(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between font-semibold">
                <span>0.10 M NaOH Titrant Added</span>
                <span className="font-mono tabular-nums text-teal-600">{titrantMl.toFixed(1)} mL</span>
              </div>
              <input
                type="range"
                min={0}
                max={50}
                step={0.1}
                value={titrantMl}
                onChange={(e) => setTitrantMl(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </label>

            <div className="flex items-center gap-2">
              {[0.1, 1, 5].map((drop) => (
                <button
                  key={drop}
                  type="button"
                  onClick={() => setTitrantMl((v) => Math.min(50, Number((v + drop).toFixed(1))))}
                  className="flex-1 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold cursor-pointer tabular-nums"
                >
                  +{drop} mL
                </button>
              ))}
              <button
                type="button"
                onClick={() => setTitrantMl(titrationRes.equivalenceVolumeMl)}
                className="flex-1 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Equivalence
              </button>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-4">
              <div
                className="w-14 h-14 rounded-2xl border border-slate-300 shrink-0"
                style={{ backgroundColor: titrationRes.indicatorColorHex }}
                aria-label={titrationRes.indicatorStateLabel}
              />
              <div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  pH {titrationRes.pH.toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  {titrationRes.indicatorStateLabel}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Real-Time Titration Curve (pH vs. mL NaOH)
              </h3>
              <span className="font-mono tabular-nums text-slate-500">
                V_eq = {titrationRes.equivalenceVolumeMl} mL
              </span>
            </div>
            <svg
              viewBox="0 0 540 240"
              className="w-full h-60 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
              role="img"
              aria-label="Titration pH curve"
            >
              <line x1="45" y1="210" x2="515" y2="210" stroke="#94a3b8" />
              <line x1="45" y1="15" x2="45" y2="210" stroke="#94a3b8" />
              <line x1="45" y1={210 - (7 / 14) * 185} x2="515" y2={210 - (7 / 14) * 185} stroke="#cbd5e1" strokeDasharray="4 4" />
              <polyline
                fill="none"
                stroke="#0d9488"
                strokeWidth="2.5"
                points={titrationCurvePoints
                  .map((p) => `${45 + (p.v / 50) * 465},${210 - (p.pH / 14) * 185}`)
                  .join(' ')}
              />
              <circle
                cx={45 + (titrantMl / 50) * 465}
                cy={210 - (titrationRes.pH / 14) * 185}
                r="6"
                fill="#ec4899"
                stroke="#ffffff"
                strokeWidth="2"
              />
            </svg>
          </div>
        </div>
      )}

      {/* Bench 2: DC Circuits */}
      {labBench === 'circuits' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-teal-600" />
              <span>Circuit Parameters (V = I · R)</span>
            </h3>
            <div className="flex gap-2">
              {(['series', 'parallel'] as const).map((top) => (
                <button
                  key={top}
                  type="button"
                  onClick={() => setCircuitTopology(top)}
                  className={`flex-1 py-2 rounded-lg font-semibold capitalize border cursor-pointer ${
                    circuitTopology === top
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {top} Network
                </button>
              ))}
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between font-semibold">
                <span>Source Voltage (V)</span>
                <span className="font-mono tabular-nums">{voltageV} V</span>
              </div>
              <input
                type="range"
                min={1}
                max={48}
                value={voltageV}
                onChange={(e) => setVoltageV(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between font-semibold">
                <span>Resistor R₁ (&Omega;)</span>
                <span className="font-mono tabular-nums">{r1Ohm} &Omega;</span>
              </div>
              <input
                type="range"
                min={2}
                max={100}
                value={r1Ohm}
                onChange={(e) => setR1Ohm(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between font-semibold">
                <span>Resistor R₂ (&Omega;)</span>
                <span className="font-mono tabular-nums">{r2Ohm} &Omega;</span>
              </div>
              <input
                type="range"
                min={2}
                max={100}
                value={r2Ohm}
                onChange={(e) => setR2Ohm(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </label>
          </div>

          <div className="lg:col-span-7 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Kirchhoff &amp; Ohm Readout
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              {[
                { label: 'Equivalent R_eq', val: `${circuitRes.totalResistanceOhm} Ω` },
                { label: 'Total Current I', val: `${circuitRes.totalCurrentAmp} A` },
                { label: 'Total Power P', val: `${circuitRes.totalPowerWatt} W` },
                { label: 'Branch I₁ / I₂', val: `${circuitRes.branchCurrentsAmp[0]}A / ${circuitRes.branchCurrentsAmp[1]}A` },
                { label: 'Drops V₁ / V₂', val: `${circuitRes.voltageDropsVolt[0]}V / ${circuitRes.voltageDropsVolt[1]}V` },
              ].map((card) => (
                <div key={card.label} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="text-slate-500 dark:text-slate-400">{card.label}</div>
                  <div className="text-base font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400 mt-1">
                    {card.val}
                  </div>
                </div>
              ))}
            </div>
            {circuitRes.overloadWarning && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Thermal Overload Alert: Dissipation exceeds 50 W bench resistor rating.</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bench 3: Ideal Gas */}
      {labBench === 'ideal_gas' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Gauge className="w-4 h-4 text-teal-600" />
              <span>Ideal Gas Controls (PV = nRT)</span>
            </h3>
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold">
                <span>Amount n (mol)</span>
                <span className="font-mono tabular-nums">{gasMoles.toFixed(1)} mol</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={4.0}
                step={0.2}
                value={gasMoles}
                onChange={(e) => setGasMoles(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold">
                <span>Temperature T (K)</span>
                <span className="font-mono tabular-nums">{gasTempK} K</span>
              </div>
              <input
                type="range"
                min={150}
                max={600}
                step={10}
                value={gasTempK}
                onChange={(e) => setGasTempK(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold">
                <span>Cylinder Volume V (L)</span>
                <span className="font-mono tabular-nums">{gasVolL.toFixed(1)} L</span>
              </div>
              <input
                type="range"
                min={5}
                max={50}
                step={0.5}
                value={gasVolL}
                onChange={(e) => setGasVolL(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </label>
          </div>

          <div className="lg:col-span-7 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Thermodynamic State &amp; Cylinder Height
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500">Pressure P</div>
                <div className="text-xl font-bold font-mono tabular-nums text-teal-600">
                  {gasRes.pressureKpa} kPa
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500">Atm Ratio</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {(gasRes.pressureKpa / 101.325).toFixed(2)} atm
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500">Rel. RMS Speed</div>
                <div className="text-xl font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                  {gasRes.rmsRelativeSpeed}×
                </div>
              </div>
            </div>
            <div className="h-24 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2 flex items-end">
              <div
                className="w-full rounded-lg bg-teal-500/20 border-t-4 border-teal-600 transition-all flex items-center justify-center text-xs font-mono font-bold text-teal-700 dark:text-teal-300"
                style={{ height: `${Math.max(18, Math.min(100, (gasVolL / 50) * 100))}%` }}
              >
                V = {gasVolL.toFixed(1)} L
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bench 4: Projectile Kinematics */}
      {labBench === 'projectile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-teal-600" />
              <span>Ballistic Controls</span>
            </h3>
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold">
                <span>Launch Angle (&theta;)</span>
                <span className="font-mono tabular-nums">{projAngle}°</span>
              </div>
              <input
                type="range"
                min={10}
                max={85}
                value={projAngle}
                onChange={(e) => setProjAngle(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold">
                <span>Initial Speed (v₀)</span>
                <span className="font-mono tabular-nums">{projVelocity} m/s</span>
              </div>
              <input
                type="range"
                min={5}
                max={45}
                value={projVelocity}
                onChange={(e) => setProjVelocity(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold">
                <span>Gravity (g)</span>
                <span className="font-mono tabular-nums">{projGravity.toFixed(2)} m/s²</span>
              </div>
              <input
                type="range"
                min={1.62}
                max={24.8}
                step={0.1}
                value={projGravity}
                onChange={(e) => setProjGravity(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </label>
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={projDrag}
                onChange={(e) => setProjDrag(e.target.checked)}
                className="accent-teal-600"
              />
              <span>Enable Quadratic Air Drag</span>
            </label>
          </div>

          <div className="lg:col-span-8 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Vacuum vs. Drag Trajectory Comparison
              </h3>
              <div className="font-mono tabular-nums space-x-3 text-slate-600 dark:text-slate-300">
                <span>Range: <strong>{projActive.rangeM} m</strong></span>
                <span>Apex: <strong>{projActive.maxHeightM} m</strong></span>
                <span>Flight: <strong>{projActive.timeOfFlightSec} s</strong></span>
              </div>
            </div>
            <svg
              viewBox="0 0 560 230"
              className="w-full h-56 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
              role="img"
              aria-label="Projectile trajectory comparison"
            >
              <line x1="30" y1="205" x2="530" y2="205" stroke="#94a3b8" strokeWidth="1.5" />
              {(() => {
                const scaleX = 490 / Math.max(40, projVacuum.rangeM * 1.05);
                const scaleY = 170 / Math.max(12, projVacuum.maxHeightM * 1.15);
                return (
                  <>
                    <polyline
                      fill="none"
                      stroke="#94a3b8"
                      strokeWidth="2"
                      strokeDasharray="4 4"
                      points={projVacuum.points
                        .map((p) => `${30 + p.x * scaleX},${205 - p.y * scaleY}`)
                        .join(' ')}
                    />
                    <polyline
                      fill="none"
                      stroke="#0d9488"
                      strokeWidth="3"
                      points={projActive.points
                        .map((p) => `${30 + p.x * scaleX},${205 - p.y * scaleY}`)
                        .join(' ')}
                    />
                  </>
                );
              })()}
            </svg>
          </div>
        </div>
      )}
    </div>
  );
};
