# Phase 14 — Advanced Examination Intelligence

## 1. Overview
Phase 14 delivers a 10-part analytical intelligence module located at **Exam Intelligence** (`activeTab === 'exam_intelligence'`, keyboard shortcut `Alt + I`, and Command Palette `Exam Intelligence`), designed to analyze archived past-question records alongside learner practice evidence while maintaining strict separation between **observed historical facts** and **statistical estimates**.

### Core Source Files
- `/src/types/examIntelligence.ts`: Strongly typed data contracts covering dataset audits, pattern distributions, multi-year trend matrices, explainable topic priority weights, statistical readiness forecasts, time-management allocations, side-by-side board/subject comparisons, and personal preparation strategies.
- `/src/utils/examIntelligenceEngine.ts`: Deterministic analytics engine aggregating `PAST_PAPER_ACADEMY_SUBJECTS`, `TOPICAL_PAST_PAPER_PACKS`, `EXAM_FORMAT_CATALOG`, `historyRecords`, and `MistakeNotebookView` entries.
- `/src/components/exam-intel/ExamIntelligenceHubView.tsx`: Interactive dashboard with board/subject/curriculum/date filters, explicit transparency banner, 4 KPI cards, and 5 accessible tabs (`role="tab"`).
- `/src/App.tsx`: Lazy-loaded route wiring targeted calibrated quiz launch, study notes handoff, past paper browser handoff, and full exam simulator integration.

---

## 2. Implemented Capabilities (Features 1–10)
1. **Examination Pattern Analyzer**: Parses paper blueprints, section breakdowns (`Objective`, `Structured Theory`, `Practical / Applied`, `Essay / Extended`), mean marks per item, command words (`Calculate / Evaluate`, `Solve`, `Prove / Derive`, `Explain`, etc.), and Chief Examiner insights.
2. **Past Question Trend Analysis**: Aggregates question counts, total marks, top tested topic, and Advanced-tier share per observed year, building a Topic × Year matrix with trend directions (`rising`, `stable`, `declining`, `single_period`).
3. **Frequently Tested Topic Detection**: Flags recurring syllabus areas (`>= 18%` sample share or `>= 2` independent occurrences) with quick filter toggle.
4. **Question Difficulty Distribution**: Classifies archived items by tier (`Foundation`, `Standard`, `Advanced`) and cognitive demand (`Recall`, `Application`, `Analysis`), contrasting archive shares against recorded learner accuracy per difficulty tier.
5. **Exam Readiness Predictor**: Combines recency-weighted quiz accuracy (`0.78`) and topic syllabus coverage (`0.22`) into a readiness index (`Exam-Ready`, `On Track`, `Needs Targeted Revision`, or `Insufficient Practice Data`).
6. **Examination Time Management Analyzer**: Computes board minutes-per-mark, target seconds/question, learner average speed from timed quizzes (`pacingStatus`: `optimal`, `rushing_risk`, `too_slow`, `no_timing_data`), and proportional section time budgets including a 10% checking buffer.
7. **Topic Importance Ranking (Explainable)**: Scores topics on a transparent `0–100` rubric (`Frequency /35 + Marks /30 + Recency /15 + Learner Gap /20`) with bulleted `rankingRationale` explaining exact reasons behind every rank.
8. **Examination Performance Forecasting**: Outputs projected score %, 90% uncertainty interval `[low%, high%]`, board grade equivalency (`evaluateExamBoardGrade`), and a 30-day baseline vs targeted revision trajectory.
9. **Question Pattern Comparison**: Side-by-side comparison mode switching between **Board vs Board** and **Subject vs Subject**, contrasting duration, seconds/question, objective vs theory/essay marks split, overlapping topics, unique topics, and structural takeaways.
10. **Personal Exam Strategy Generator**: Produces exam countdown metrics (when target date is set), recommended weekly study hours, a 3-phase preparation plan (`50% / 30% / 20%`), exam-hall checklist, and directly launchable targeted quiz/notes cards.

---

## 3. Data Integrity, Transparency & Known Limitations
- **Empirical vs Statistical Separation**: Empirical sections explicitly carry `dataOrigin: 'observed_historical'`. Forecasting carries `dataOrigin: 'statistical_projection'` and `isGuaranteedPrediction: false`.
- **Non-Guarantee Policy**: Official `NON_GUARANTEE_DISCLAIMER` is rendered prominently at the top of the workspace and inside forecast tabs. Future examination papers are never deterministic and predicted topics are never framed as guaranteed questions.
- **Sample Completeness Limitations**:
  - `PAST_PAPER_ACADEMY_SUBJECTS` and `TOPICAL_PAST_PAPER_PACKS` contain representative curated past questions rather than full multi-decade examination databases across every niche board/subject pair.
  - Some subjects currently hold single-period archives (`yearsObserved.length < 2`). The engine detects this automatically (`dataCompleteness: 'sparse' | 'empty' | 'moderate'`, `trendDirection: 'single_period'`) and warns users in the UI Limitations list instead of fabricating multi-year slopes.
  - When a learner has 0 logged practice attempts, `ExamReadinessAndForecast` returns `status: 'insufficient_data'` with `null` numeric estimates rather than inventing fake scores.
- **Verification**: Automated assertions in `/src/tests/phase14ExamIntelligence.test.ts` cover helper classifiers, multi-board collection, multi-year rising/declining detection, explainable priority weights, confidence interval calibration, timing flags, sparse/empty fallback behavior, and board/subject comparisons.
