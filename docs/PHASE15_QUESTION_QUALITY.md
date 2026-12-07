# Phase 15 — AI Question Quality & Verification

## Overview
Phase 15 implements a hybrid deterministic + AI-grounded Question Quality Assurance & Verification Studio integrated into the **Question Quality Audit** (`verification`) workspace (`src/components/QuestionIntelligenceView.tsx`), backed by a pure multi-dimensional quality engine (`src/utils/questionQualityEngine.ts`) and a secure server batch verification route (`POST /api/examiner/verify-quality-batch`).

## Implemented Capabilities (All 10 Features)
1. **AI Question Fact Checker**: Evaluates batches of up to 25 questions via `verifyQuestionQualityBatchAI` (`gemini-4-hydrogen`) with optional Google Search grounding and extracted external reference links.
2. **Answer Accuracy Verification**: Independently proves/refutes embedded arithmetic and linear equations (`verifyEmbeddedSimpleMath`), checks MCQ answer-key membership, and detects explanation-vs-key contradictions. Strictly obeys epistemic honesty: never labels unverified items as verified.
3. **Ambiguous Question Detection**: Flags mathematically equivalent options (e.g., `0.5` vs `1/2` / `50%`), double-negative phrasing, unanchored subjective qualifiers, and missing SI/numerical units.
4. **Duplicate Meaning Detection**: Computes synonym-normalized concept overlap and lexical Jaccard similarity across batches to surface paraphrased duplicates without false-positive flagging distinct domain topics.
5. **Distractor Quality Analyzer**: Evaluates distractor count, extreme length giveaways (`>= 2.3x` distractor median), decimal precision clues, duplicate/equivalent options, and lazy `"All of the above"` / `"None of the above"` fillers.
6. **Curriculum Alignment Checker**: Validates target board context (`WAEC`, `JAMB`, `Cambridge_IGCSE`, `SAT`, etc.), academic stage vocabulary ceilings (`getSubLevelMeta`), and overlap with user-defined learning objectives.
7. **Question Difficulty Validator**: Infers Bloom's Taxonomy tier and stem step complexity and compares them against declared difficulty levels.
8. **Explanation Quality Checker**: Checks explanation length, causal reasoning connectors, circular stem restatement, and explicit reference to the stated correct answer.
9. **Outdated Information Detection**: Flags superseded scientific/technical facts (e.g., Pluto 9th planet, prototype IPK kilogram, MD5/SHA-1/TLS 1.0, Python 2, unanchored `"current leader"` questions) while sparing historically anchored stems (e.g., `"Prior to 2006..."`).
10. **Question Quality Scoring System**: Produces a weighted 0–100 composite score and `A`–`F` grade across 6 explicit dimensions (`factualAndAnswerAccuracy` /25, `clarityAndUnambiguity` /15, `distractorCraft` /15, `curriculumAndDifficultyFit` /15, `explanationPedagogy` /15, `uniquenessAndTimeliness` /15).

## Non-Silent Correction & Audit Ledger
- Originals are captured in `originalSnapshot` and never mutated automatically.
- Suggested fixes require explicit user **Approve**, **Edit Before Applying**, or **Reject** actions.
- All decisions and **Revert** operations persist chronologically in `VerificationHistoryEntry` (`quizme_phase15_verification_history_v1`) and can be exported as a JSON audit report.

## Security & Privacy Safeguards
- Server AI route `/api/examiner/verify-quality-batch` enforces `requireAuthOrGuestPreview`, `aiDailyUserBudgetMiddleware`, `aiGenerationRateLimiter`, prompt-injection neutralization (`neutralizePromptInjection`), string/array bounds clamping (`<= 25` items per AI request), and error-secret redaction.
- API keys remain strictly server-side in `process.env.GEMINI_API_KEY`.

## Known Limitations
- **Deterministic vs AI Scope**: Local offline mode can deterministically prove/refute arithmetic, linear algebra, structural option flaws, and pattern-based outdated rules; general world-knowledge fact verification remains marked `Unestablished` until the user executes the server-side AI Grounded Fact-Check (requires valid `GEMINI_API_KEY` and quota).
- **Duplicate Meaning Matching**: Cross-batch paraphrase detection uses synonym canonicalization and concept token overlap rather than dense neural vector embeddings, so highly abstract conceptual paraphrases with zero shared or synonymous root stems may require AI review.
- **AI Batch Cap**: Each server AI verification call processes up to 25 items per request to respect latency and token limits, while deterministic 10-dimension batch auditing supports 120+ questions instantaneously in the browser.
