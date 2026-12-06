import React from 'react';
import { X, Headphones } from 'lucide-react';
import { speechEngine } from '../utils/speech';
import { VoiceCustomizerPanel } from './VoiceCustomizerPanel';

interface VoiceSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialLanguage?: string;
}

export const VoiceSettingsModal: React.FC<VoiceSettingsModalProps> = ({
  isOpen,
  onClose,
  initialLanguage,
}) => {
  if (!isOpen) return null;

  return (
    <div
      id="voice-settings-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          speechEngine.stop();
          onClose();
        }
      }}
    >
      <div
        id="voice-settings-modal-card"
        className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[92dvh]"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-2xl bg-indigo-600 text-white shadow-xs shrink-0">
              <Headphones className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                  AI Voice &amp; Speech Studio
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400">
                  Gemini AI + 50 Languages
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Customize AI speaker personas, Voice Design tone prompts, custom profiles, and pacing
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              speechEngine.stop();
              onClose();
            }}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 min-h-0">
          <VoiceCustomizerPanel compact initialLanguage={initialLanguage} />
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between shrink-0 gap-3">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Voice profiles save automatically across quizzes, tutor, dictionary &amp; podcasts.
          </span>
          <button
            type="button"
            onClick={() => {
              speechEngine.stop();
              onClose();
            }}
            className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-extrabold text-xs shadow-xs hover:bg-slate-800 dark:hover:bg-slate-100 transition-all cursor-pointer shrink-0"
          >
            Apply &amp; Done
          </button>
        </div>
      </div>
    </div>
  );
};

