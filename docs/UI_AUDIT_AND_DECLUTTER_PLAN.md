# QuizMe! — Full App UI Audit & Decluttering Plan

_Generated prior to UI code modifications per Master UI Optimization workflow (Steps 1–2)._

---

## 1. Executive Audit Summary

Across 10 build phases, **QuizMe!** accumulated rich functionality (AI Quiz Studio, 19-board Exam Simulator, Past Papers Academy, Deep Learning 3D/Lab tools, Study Workspace, Community/Publishing, Accessibility Studio, Gamification Museum, Integrations, and Operations). While core logic is well-tested (957 passing tests), the UI exhibits visual density and structural sprawl common to rapidly expanded platforms:

### High-Impact Friction Points Identified
1. **Navigation & Header Crowding (`DashboardTopbar.tsx`, `DashboardSidebar.tsx`, `App.tsx`)**
   - `DashboardTopbar` Zone 3 renders up to 8–10 competing interactive triggers simultaneously (Streak/Level pill, Sync pill, Language/A11y button, Search icon, Visual World palette dropdown, Light/Dark toggle, Notification bell, Resume button, Sign In button, Profile button) alongside duplicate Signed-in/Guest dropdown menu implementations (~220 duplicated lines).
   - `DashboardSidebar` exposes ~40 top-level routes across 5 groups, with up to 11 items inside a single section (`Insights & Personal`), verbose multi-comma tooltips, and decorative static badges (`AI`, `%`).
   - Mobile/desktop viewports render two competing bottom-right/bottom-corner floating launchers (`QuizzieCompanionWidget` + `FloatingExamToolkitDock`) on top of a 6-item mobile bottom bar, risking mobile vertical crowding (>15% sticky chrome) and distraction.

2. **Dashboard Visual & Nesting Overload (`LearningHomeDashboard.tsx`)**
   - Hero banner stacks mascot + floating `"✋ High Five"` badge overlay + world tag + academic profile link + title + metrics summary + 2 full CTA buttons.
   - Below the hero, 4 equal-weight `.comic-panel` KPI tiles, an SVG Daily Streak tracker with 7 nested mini-cards inside nested containers, a 5-node Path card, 3 nested Mission cards, 2–4 Recommendation cards, and 4 bottom panels compete equally for attention.
   - Frequent 3-level nesting (`card` -> `surface container` -> `pill badge`) and heavy `border-bottom-width: 4px` / `.comic-panel` shadows add visual weight.

3. **Quiz & Exam Distraction (`QuizRunner.tsx`, `QuizComplete.tsx`, `ExamModeHubView.tsx`, `IngestStudio.tsx`)**
   - `QuizRunner` places 9+ controls in and around the question header (`Exit`, `Focus Mode [F]`, `Pomodoro`, `A-/A+/Font`, `Flag`, `Voice Answer`, `Read`, `Auto`, `Voice Settings`, `Foundation Anchor`, `Explain this Concept`) directly competing with the question stem.
   - Answer options wrap text inside thick `border-2 border-b-4` cards with multi-color geometric badges, scissors icon buttons, and numeric shortcut keycaps on every option.
   - Checked feedback panels nest white boxes inside colored containers.
   - `IngestStudio` hero showcases 4 competing high-saturation CTA buttons (`Topic Roulette`, `Surprise Me`, `Smart Mix`, `Saved Decks`), pushing the actual Quiz Generator form down the fold.
   - `ExamModeHubView` board grid cards pack too much secondary metadata into each tile.

4. **Settings Monolith (`SettingsView.tsx` — 5,023 lines)**
   - 8 horizontal tabs mix basic everyday controls (`Light/Dark`, `Font`) with deep power-user tools (`12 Component Dials`, `RTX Volumetric Bloom`, `Custom Procedural Synth Waveform Builder`) without search or progressive disclosure.

5. **Design System & Light/Dark Polish (`index.css`, `src/components/ui/`)**
   - Dual variable namespaces (`--qol-*` and `--qm-*`) plus global `!important` overrides (`bg-indigo-600`, `bg-white`) cause subtle inconsistencies when `--qm-card` and `--qm-surface` lack crisp neutral contrast separation.
   - Existing `src/components/ui/` primitives (`Button`, `Card`, `Modal`, `Tabs`, `Input`, `Select`, `EmptyState`, `Skeleton`) are under-utilized in major views and lack `ConfirmDialog` and `Disclosure` (expandable advanced panels).

---

## 2. Prioritized Decluttering & Optimization Plan

### Phase A — Design System & Shared UI Primitives (`Step 3`)
- **Color & Contrast Calibration (`src/index.css`, `src/utils/visualWorlds.ts`)**:
  - Soften default light mode canvas (`#F7F8FA`) and surface separation (`#FFFFFF` cards on subtle `#F1F5F9` insets, `1px` crisp neutral `#E2E8F0` borders) and ensure dark mode uses balanced slate-obsidian (`#0B1120` canvas, `#111827` cards, `#1E293B` elevated insets, crisp hairline `#1F2937`/`#334155` borders) — zero harsh pure-black/pure-white glare.
  - Tone down default `.comic-panel` / `.qm-tactile-btn` bottom-lip heaviness on non-3D/non-comic UI styles so standard/modern screens feel refined like Notion/Linear, while still respecting user-chosen `3d` / `neobrutalism` / `comic_chaos` worlds.
- **Upgrade `src/components/ui/`**:
  - Theme-token aware styling on `Card`, `Button`, `Modal`, `Input`, `Select`, `Tabs`, `EmptyState`, `SectionHeader`.
  - Add `ConfirmDialog.tsx` (standardized safe confirmation for destructive clears/deletes) and `Disclosure.tsx` (accessible progressive-disclosure accordion for advanced settings and explanations).
  - Add `WorkspaceStateCard` polish so error messages remain friendly, plain-language, and always offer clear recovery actions.

### Phase B — Global Navigation & Top Shell Overhaul (`Step 4`)
- **Topbar (`DashboardTopbar.tsx`)**:
  - Streamline Zone 3 to calm, non-crowded essentials: `Command Search (⌘K)` + `Theme Toggle` (with integrated World/Display quick popover) + `Notifications` + `Account Profile` (consolidated unified menu removing duplicate JSX, containing Perspective, Streak/Level summary, Accessibility/Language shortcut, Settings, Pomodoro, Sign In/Out).
  - Move secondary topbar badges (`Accessibility locale pill`, `World full name pill`) inside the unified Display/Quick Menu popover so desktop tablets & laptops (`1024px–1280px`) never wrap or crowd.
  - Concise, human-friendly page titles in `getPageInfo()`.
- **Sidebar (`DashboardSidebar.tsx`)**:
  - Keep all 40+ routes accessible while decluttering initial scan height: display top **4–5 core items** per group (`Learn`, `Practice & Revise`, `Compete & Play`, `Create & Teach`, `Insights & Personal`) and place secondary/specialized tools behind a crisp, state-remembered `"More tools (N)"` toggle inside each group. (Always expand automatically if an active tab lives inside the "More" fold!)
  - Remove decorative static badges (`AI`, `%`) and reduce visual box noise on idle nav items.
- **Floating Docks & Mobile Navigation (`App.tsx`, `QuizzieCompanionWidget.tsx`, `FloatingExamToolkitDock.tsx`)**:
  - Refine mobile bottom bar to 5 clean, evenly spaced destinations (`Hub`, `Studio`, `Papers`, `Notes`, `More`) with `>=44px` height and safe-area padding (`<= 58px` total sticky height).
  - On mobile (`< md`), hide competing floating side docks outside active study/quiz sessions (`Exam Toolkit` stays accessible via `More` / `Command Palette ⌘K` / inside `QuizRunner` & `ExamModeHubView`), and make `QuizzieCompanionWidget` a single calm, low-profile corner trigger on desktop (`bottom-5 right-5`, compact when minimized).

### Phase C — Core Learning Screens (`Step 5`)
- **`LearningHomeDashboard.tsx`**:
  - Streamline Hero banner: tighter vertical height, remove floating `"✋ High Five"` pill over the mascot (convert mascot reaction to subtle clean inline feedback on click), single clear primary CTA (`Start Smart Practice`), calm secondary outline link (`Quiz Studio`), clean 1-line learner summary.
  - Replace 4 heavy `.comic-panel` stat boxes with a crisp single-elevation 4-column metric bar (`Level & XP`, `Topic Mastery`, `Streak`, `7-Day Momentum`) using `tabular-nums`.
  - Clean up nested boxes inside `Daily Learning Streak`, `Adaptive Daily Missions`, and `Sidebar Panels` (flatten 3-layer cards to 1-layer clean containers with subtle dividers).
  - Switch sub-tabs to shared editorial underline `<Tabs variant="underline" />`.
- **`QuizRunner.tsx`**:
  - Prioritize the **Question Stem** and **Answer Options**: remove `Foundation Anchor` and `Explain this Concept` buttons from inline next to the question heading; move optional study aids into a quiet bottom/header utility strip (`Ask Tutor`, `Concept Guide`, `Foundation Hint`) collapsed by default.
  - Consolidate audio & font tools cleanly into compact popovers/controls in the session bar so the question card itself stays distraction-free.
  - Simplify MCQ option tiles: crisp `border`, clear letter marker (`A/B/C/D`), clean readable answer text, subtle inline eliminate icon on hover/focus, clear check/selected highlight without rainbow box borders.
  - Flatten post-answer rationale card into a single calm bordered panel with clean typography and collapsible Follow-Up practice.
- **`QuizComplete.tsx`, `IngestStudio.tsx`, `ExamModeHubView.tsx`, `HistoryView.tsx`**:
  - `QuizComplete`: Clean scorecard header, single-row KPI strip, clear `Practice Again` vs `New Quiz` hierarchy, editorial underline tabs.
  - `IngestStudio`: Compact hero highlighting Quiz Maker purpose + `Saved Decks` toggle; move `Topic Roulette` & `Surprise Me` into a clean inline helper strip beside the topic prompt so primary creation takes center stage.
  - `ExamModeHubView`: Calm board selector cards with concise metadata (`Flag`, `Board Name`, `Structure`, `Duration`), removing badge sandwiches.

### Phase D — Settings & Secondary Views (`Step 6`)
- **`SettingsView.tsx`**:
  - Add a **live Settings Search bar** across all 8 settings categories (`Appearance & Themes`, `Accessibility & Language`, `Learning & Assessment`, `Visual Effects & Motion`, `Audio & Voice`, `Profile & Account`, `Privacy & Security`, `Data & Backups`).
  - Wrap deep power-user tools (`12 Component Studio Dials`, `Gradient Builder`, `RTX Volumetric Lighting`, `Custom Procedural Synth Waveform Designer`) in `<Disclosure>` progressive-disclosure accordions so default settings stay clean, calm, and scannable while 100% of controls remain intact.
- **Secondary Hubs Audit Sweep**:
  - Standardize `AccessibilityAndLocalizationCenter`, `DataAndIntegrationsHubView`, `LearningMuseumAndChallengesView`, `CreatorPublishingHubView`, `PastPapersHubView`, `AnalyticsDashboard`, `SystemOperationsDashboard` spacing, headings, empty/error states, and overflow guards (`min-w-0`, `overflow-x-hidden`).

### Phase E — Responsive, Accessibility & Full Verification (`Steps 7–10`)
- Verify breakpoints: small mobile (`360px`), large mobile (`412px`), tablet (`768px`), laptop (`1280px`), desktop (`1440px+`).
- Verify `44px` minimum mobile touch targets, `tabular-nums`, keyboard focus visibility, reduced motion, and both Light & Dark theme legibility.
- Run full test suite (`npm test`), `compile_applet`, and `lint_applet`, and write the 7-part Completion Report.
