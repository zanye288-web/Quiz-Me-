import React from 'react';
import { QuizResponse, PersonaType } from '../types/quiz';
import { QuizImportCenterModal } from './customization/QuizImportCenterModal';

interface QuizUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onQuizUploaded?: (quiz: QuizResponse) => void;
  onStartQuiz?: (quiz: QuizResponse) => void;
  onSaveToLibrary?: (quiz: QuizResponse) => Promise<void> | void;
  onEditInStudio?: (quiz: QuizResponse) => void;
  persona?: PersonaType;
}

/**
 * Unified quiz upload & multi-format import modal backed by QuizImportCenterModal.
 */
export const QuizUploadModal: React.FC<QuizUploadModalProps> = ({
  isOpen,
  onClose,
  onQuizUploaded,
  onStartQuiz,
  onSaveToLibrary,
  onEditInStudio,
  persona = 'Student',
}) => {
  return (
    <QuizImportCenterModal
      isOpen={isOpen}
      onClose={onClose}
      onQuizImported={onQuizUploaded}
      onStartQuiz={onStartQuiz}
      onSaveToLibrary={onSaveToLibrary}
      onEditInStudio={onEditInStudio}
      persona={persona}
    />
  );
};
