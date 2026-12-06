import React, { useEffect, useState } from 'react';
import { SCREEN_READER_ANNOUNCE_EVENT } from '../../services/accessibilityEngine';

export const AccessibilityAnnouncer: React.FC = () => {
  const [politeMsg, setPoliteMsg] = useState('');
  const [assertiveMsg, setAssertiveMsg] = useState('');

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ message?: string; priority?: 'polite' | 'assertive' }>).detail;
      if (!detail?.message) return;
      if (detail.priority === 'assertive') {
        setAssertiveMsg('');
        requestAnimationFrame(() => setAssertiveMsg(detail.message || ''));
      } else {
        setPoliteMsg('');
        requestAnimationFrame(() => setPoliteMsg(detail.message || ''));
      }
    };
    window.addEventListener(SCREEN_READER_ANNOUNCE_EVENT, handler);
    return () => window.removeEventListener(SCREEN_READER_ANNOUNCE_EVENT, handler);
  }, []);

  return (
    <>
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {politeMsg}
      </div>
      <div
        role="alert"
        aria-live="assertive"
        aria-atomic="true"
        className="sr-only"
      >
        {assertiveMsg}
      </div>
    </>
  );
};
