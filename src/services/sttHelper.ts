/**
 * Phase 7 Speech-to-Text (STT) Notes Helpers
 * Provides spoken punctuation command expansion, transcript cleanup,
 * and friendly microphone error diagnosis for Voice Dictation.
 */

export const STT_PUNCTUATION_HINTS: Array<{ spoken: string; output: string }> = [
  { spoken: 'new paragraph', output: '\n\n' },
  { spoken: 'new line', output: '\n' },
  { spoken: 'bullet point', output: '\n- ' },
  { spoken: 'question mark', output: '?' },
  { spoken: 'exclamation mark', output: '!' },
  { spoken: 'exclamation point', output: '!' },
  { spoken: 'semicolon', output: ';' },
  { spoken: 'colon', output: ':' },
  { spoken: 'comma', output: ',' },
  { spoken: 'period', output: '.' },
  { spoken: 'full stop', output: '.' },
];

export function processSpokenPunctuation(
  rawTranscript: string,
  enableAutoPunctuate = true
): string {
  let text = rawTranscript.replace(/\s+/g, ' ').trim();
  if (!text) return '';
  if (!enableAutoPunctuate) return text;

  const replacements: Array<[RegExp, string]> = [
    [/\bnew paragraph\b/gi, '\n\n'],
    [/\bnew line\b/gi, '\n'],
    [/\bbullet point\b/gi, '\n- '],
    [/\bquestion mark\b/gi, '?'],
    [/\bexclamation (mark|point)\b/gi, '!'],
    [/\bsemicolon\b/gi, ';'],
    [/\bcolon\b/gi, ':'],
    [/\bcomma\b/gi, ','],
    [/\b(period|full stop)\b/gi, '.'],
  ];

  for (const [pattern, symbol] of replacements) {
    text = text.replace(pattern, symbol);
  }

  // Tidy whitespace around punctuation marks cleanly
  text = text
    .replace(/\s+([.,!?;:])/g, '$1')
    .replace(/([.,!?;:])(?=[A-Za-z0-9])/g, '$1 ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // Capitalize first letter of sentences/lines
  text = text.replace(/(^|[.!?]\s+|\n(?:- )?)([a-z])/g, (_m, prefix, ch) => `${prefix}${ch.toUpperCase()}`);
  return text;
}

export function diagnoseSpeechRecognitionError(code?: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was blocked. Allow microphone access in browser settings or use Record Audio Clip / manual typing.';
    case 'no-speech':
      return 'No speech detected. Speak slightly closer to your microphone or pause auto-punctuation.';
    case 'audio-capture':
      return 'No working microphone hardware was detected on this device.';
    case 'network':
      return 'Live speech recognition service encountered a network hiccup. You can record an audio clip for offline-safe upload or retry.';
    default:
      return 'Live browser speech recognition is unavailable or paused — you can record an audio clip or edit notes below.';
  }
}
