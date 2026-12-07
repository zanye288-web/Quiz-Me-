import { useEffect, useRef } from 'react';
import { soundFx } from '../utils/audioEngine';
import type { DashboardTab } from '../components/DashboardSidebar';
import type { ToolboxTab } from '../components/superpowers/ExamToolboxModal';
import { loadCustomShortcuts, matchesShortcutEvent } from '../utils/qolWorkspaceState';

interface GlobalShortcutsOptions {
  onToggleCommandPalette: () => void;
  onToggleShortcutsModal: () => void;
  onOpenExamToolbox: (tab: ToolboxTab) => void;
  onToggleHeatmap: () => void;
  onTogglePodcast: () => void;
  onToggleStemModal: () => void;
  onToggleHumanitiesModal: () => void;
  onToggleMathSandbox: () => void;
  onToggleExamSim: () => void;
  onToggleWellness: () => void;
  onToggleMnemonics: () => void;
  onToggleSound: () => void;
  onToggleTutor: () => void;
  onSelectTab: (tab: DashboardTab) => void;
  onToggleFocusRuler?: () => void;
  onMoveFocusRulerBy?: (deltaPct: number) => void;
  onOpenAccessibility?: () => void;
}

export function useGlobalShortcuts(options: GlobalShortcutsOptions): void {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const current = optionsRef.current;
      const customBindings = new Map(
        loadCustomShortcuts().map((b) => [b.id, b.customKey])
      );

      const paletteBinding = customBindings.get('command_palette') || 'Ctrl+K';
      if (
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') ||
        matchesShortcutEvent(e, paletteBinding)
      ) {
        e.preventDefault();
        soundFx.playClick();
        current.onToggleCommandPalette();
        return;
      }

      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (isInput) return;

      const shortcutsBinding = customBindings.get('shortcuts_help') || '?';
      if (
        e.key === '?' ||
        (e.shiftKey && e.key === '/') ||
        matchesShortcutEvent(e, shortcutsBinding)
      ) {
        e.preventDefault();
        soundFx.playClick();
        current.onToggleShortcutsModal();
        return;
      }

      const customizationBinding = customBindings.get('open_customization') || 'Alt+X';
      if (matchesShortcutEvent(e, customizationBinding)) {
        e.preventDefault();
        soundFx.playClick();
        current.onSelectTab('customization');
        return;
      }

      const examIntelBinding = customBindings.get('open_exam_intel') || 'Alt+I';
      if (matchesShortcutEvent(e, examIntelBinding)) {
        e.preventDefault();
        soundFx.playClick();
        current.onSelectTab('exam_intelligence');
        return;
      }

      if (e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 'c') {
          e.preventDefault();
          soundFx.playClick();
          current.onOpenExamToolbox('calculator');
          return;
        }
        if (key === 'f') {
          e.preventDefault();
          soundFx.playClick();
          current.onOpenExamToolbox('formulas');
          return;
        }
        if (key === 's') {
          e.preventDefault();
          soundFx.playClick();
          current.onOpenExamToolbox('scratchpad');
          return;
        }
        if (key === 'h') {
          e.preventDefault();
          soundFx.playClick();
          current.onToggleHeatmap();
          return;
        }
        if (key === 'p') {
          e.preventDefault();
          soundFx.playClick();
          current.onTogglePodcast();
          return;
        }
        if (key === 'o') {
          e.preventDefault();
          soundFx.playClick();
          current.onOpenExamToolbox('omr_sheet');
          return;
        }
        if (key === 'l') {
          e.preventDefault();
          soundFx.playClick();
          current.onToggleStemModal();
          return;
        }
        if (key === 'e') {
          e.preventDefault();
          soundFx.playClick();
          current.onToggleHumanitiesModal();
          return;
        }
        if (key === 'm') {
          e.preventDefault();
          soundFx.playClick();
          current.onToggleMathSandbox();
          return;
        }
        if (key === 'j') {
          e.preventDefault();
          soundFx.playClick();
          current.onToggleExamSim();
          return;
        }
        if (key === 'w') {
          e.preventDefault();
          soundFx.playClick();
          current.onToggleWellness();
          return;
        }
        if (key === 'v') {
          e.preventDefault();
          soundFx.playClick();
          current.onToggleMnemonics();
          return;
        }
        if (key === 'r' && current.onToggleFocusRuler) {
          e.preventDefault();
          soundFx.playClick();
          current.onToggleFocusRuler();
          return;
        }
        if (key === 'a' && current.onOpenAccessibility) {
          e.preventDefault();
          soundFx.playClick();
          current.onOpenAccessibility();
          return;
        }
        if (e.key === 'ArrowUp' && current.onMoveFocusRulerBy) {
          e.preventDefault();
          current.onMoveFocusRulerBy(-6);
          return;
        }
        if (e.key === 'ArrowDown' && current.onMoveFocusRulerBy) {
          e.preventDefault();
          current.onMoveFocusRulerBy(6);
          return;
        }
      }

      const soundBinding = customBindings.get('toggle_sound') || 'm';
      if (matchesShortcutEvent(e, soundBinding)) {
        e.preventDefault();
        current.onToggleSound();
        return;
      }

      const tutorBinding = customBindings.get('toggle_tutor') || 't';
      if (matchesShortcutEvent(e, tutorBinding)) {
        e.preventDefault();
        soundFx.playClick();
        current.onToggleTutor();
        return;
      }

      const notesBinding = customBindings.get('open_notes') || 'n';
      if (matchesShortcutEvent(e, notesBinding)) {
        e.preventDefault();
        soundFx.playClick();
        current.onSelectTab('notes');
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);
}
