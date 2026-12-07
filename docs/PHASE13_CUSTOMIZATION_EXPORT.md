# Phase 13 — Quiz Customization, Exporting & Quality-of-Life Features

## Implemented Architecture & Capabilities

### 1. Multi-Format Quiz Export Center (`src/utils/quizExportCenter.ts`, `src/components/customization/QuizExportCenterModal.tsx`)
- **8 Real File Formats**:
  - **PDF** (`pdf-lib` + `fontkit` vectorized pages with margins, cover page, headers/footers, page numbers, watermarks, ink-saving/B&W modes)
  - **DOCX** (valid OOXML ZIP archive via `jszip`: `[Content_Types].xml`, `_rels/.rels`, `word/document.xml`, `word/styles.xml`)
  - **PPTX** (valid OpenXML Slide Deck via `jszip`: slide layouts, title slide, per-question & answer slides)
  - **XLSX** (valid SpreadsheetML workbook via `jszip`: Question Bank, Options, and Marking Scheme worksheets)
  - **CSV**, **TXT**, **JSON**, and **Printable HTML**
- **Validation & Integrity**: Inspects missing answers, empty prompts, media links, and verifies generated binary headers/ZIP signatures before download.
- **Unicode Math & Scientific Notation**: Normalizes plain-text math (`x^2`, `H2O`, `<=`, `sqrt(25)`) into clean readable Unicode/typeset representation across every exported artifact.

### 2. Multi-Format Quiz Import Center (`src/utils/quizImporterCenter.ts`, `src/components/customization/QuizImportCenterModal.tsx`)
- Supports **JSON, TXT, CSV, XLSX, DOCX, PDF, Kahoot CSV, Quizlet TSV, Moodle GIFT, Aiken, and QTI XML** (PDF extraction via `pdfjs-dist`; ZIP XML parsing via `jszip`; safe XML sanitization).
- Flags missing answer keys (`missing_answer`) and duplicate prompts (`duplicate_question`) explicitly—never silently invents fake answers—and supports deduplication, error report downloads, direct play, library saving, and sending into the Question Authoring Studio.

### 3. Custom Font Library & Typography (`src/utils/fontEngine.ts`, `src/components/customization/FontLibraryStudio.tsx`)
- Supports uploading `.ttf`, `.otf`, `.woff`, and `.woff2` font files (validated via binary signature, indexed in IndexedDB `fonts` store, registered via `@font-face`).
- Includes role-based typography controls, readability presets, collections, favorites, and recent fonts.

### 4. Quiz Appearance Studio & Template Presets (`src/utils/quizAppearanceEngine.ts`, `src/utils/quizTemplateStore.ts`)
- Customizes card styles, option layouts, border/corner/shadow tokens, background patterns, dividers, numbering styles, and WCAG contrast checking.
- Saves, duplicates, deletes, and encodes shareable JSON/share-code presets combining export, appearance, font, and answer-sheet configurations.

### 5. Print & Answer Sheet Studio (`src/utils/answerSheetExporter.ts`, `src/components/customization/PrintAndAnswerSheetStudio.tsx`)
- Generates OMR-style MCQ bubble sheets, boxed MCQ sheets, lined/boxed theory booklets, combined packets, and separate marking guides in HTML, PDF, and DOCX.

### 6. Offline Download Manager (`src/utils/downloadManager.ts`, `src/components/customization/DownloadManagerView.tsx`)
- Caches quizzes, collections, question banks, study notes, and past papers into IndexedDB (`offline_packs` store).
- Supports excluding answer keys/explanations (student-only mode), pause/resume/cancel/retry transitions, duplicate prevention, content-hash update detection, and direct offline play.
- Accessible directly from Curriculum Catalog, History, Past Papers Hub, Question Bank Admin, Intelligent Notes Hub, and Export & File Studio.

### 7. Personal File & Storage Manager & QoL Upgrades (`src/utils/fileStorageManager.ts`, `src/utils/qolWorkspaceState.ts`, `src/components/customization/FileStorageManagerView.tsx`, `src/components/customization/CustomizationAndFilesHubView.tsx`)
- Unified file organizer across offline packs, custom fonts, saved templates, exports, and imports with folders, search/sort/filter, right-click `ContextMenu`, duplicate hash scanner & deduplicator, soft-delete Trash & Restore, `navigator.storage.estimate()` reporting, and personal workspace archive backup (`.json`).
- App-wide QoL upgrades: customizable keyboard shortcuts (`useGlobalShortcuts`), unified Command Palette search across recent/offline/managed items (`Ctrl+K`), recently played/favorite quiz pinning, and bounded Undo/Redo + draft autosave + multi-select bulk deletion in `QuestionAuthoringStudio`.

## Verification Coverage
All export/import roundtrips, offline download lifecycles, file manager CRUD/deduplication/trash flows, and QoL state helpers are tested in `src/tests/phase13CustomizationExport.test.ts`.
