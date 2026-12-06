import {
  DEFAULT_TYPOGRAPHY_CONFIG,
  MAX_CUSTOM_FONT_BYTES,
  TYPOGRAPHY_READABILITY_PRESETS,
  extractFontExtension,
  sanitizeFontFamilyIdentifier,
  validateFontBinarySignature,
} from '../utils/fontEngine';
import { FONT_CATALOG, resolveFontCssFamily } from '../context/ThemeContext';
import { generatePrintableQuizHtml } from '../utils/quizPdfExporter';

export function runPhase3TypographyTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, message: string) => {
    if (condition) {
      passed++;
    } else {
      failed++;
      console.error(`  [FAIL] ${message}`);
    }
  };

  console.log('\nRunning Phase 3 Typography & Custom Font Tests...');

  // 1. Verify all 16 required built-in fonts exist in FONT_CATALOG
  const requiredFonts = [
    'inter',
    'roboto',
    'poppins',
    'nunito',
    'manrope',
    'outfit',
    'montserrat',
    'open_sans',
    'lato',
    'source_sans',
    'dm_sans',
    'merriweather',
    'lora',
    'atkinson',
    'mono',
    'ibm_plex_mono',
  ];
  for (const id of requiredFonts) {
    const found = FONT_CATALOG.find((f) => f.id === id);
    assert(Boolean(found && found.cssFamily.length > 0), `FONT_CATALOG includes ${id}`);
  }

  // 2. Role resolution & custom font fallback
  const customFonts = [
    {
      id: 'custom_1234',
      name: 'My Study Font',
      familyName: 'My_Study_Font-1',
      format: 'woff2' as const,
      dataUrl: 'data:font/woff2;base64,AAAA',
      sizeBytes: 1024,
      uploadedAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  assert(
    resolveFontCssFamily('inherit', customFonts, "'Inter', sans-serif") === "'Inter', sans-serif",
    'resolveFontCssFamily inherits fallback CSS cleanly'
  );
  assert(
    resolveFontCssFamily('stix', customFonts).includes('STIX Two Text'),
    'resolveFontCssFamily resolves STIX math default'
  );
  assert(
    resolveFontCssFamily('custom_1234', customFonts).includes("'QOL-My Study Font-1'"),
    'resolveFontCssFamily resolves sanitized QOL- custom uploaded font family'
  );

  // 3. Binary magic-byte & size validation for font uploads
  const truncated = new Uint8Array([0x00, 0x01, 0x00]);
  assert(!validateFontBinarySignature(truncated, 'ttf').valid, 'Rejects truncated font buffer');

  const spoofedWoff2 = new Uint8Array(32).fill(0x41);
  assert(!validateFontBinarySignature(spoofedWoff2, 'woff2').valid, 'Rejects spoofed WOFF2 magic bytes');

  const oversized = new Uint8Array(MAX_CUSTOM_FONT_BYTES + 16);
  oversized[0] = 0x77;
  oversized[1] = 0x4f;
  oversized[2] = 0x46;
  oversized[3] = 0x32;
  assert(!validateFontBinarySignature(oversized, 'woff2').valid, 'Rejects oversized font buffer (> 2.5 MB)');

  const validSfntOtf = new Uint8Array(32);
  validSfntOtf[0] = 0x00;
  validSfntOtf[1] = 0x01;
  assert(validateFontBinarySignature(validSfntOtf, 'otf').valid, 'Accepts SFNT header inside .otf');

  assert(extractFontExtension('FontFile.OtF') === 'otf', 'Extracts case-insensitive .otf extension');
  assert(
    sanitizeFontFamilyIdentifier("Weird'Font<script>.woff") === 'Weird Font script',
    'Strips unsafe CSS characters from font family name'
  );

  // 4. Typography defaults & readability presets
  assert(
    DEFAULT_TYPOGRAPHY_CONFIG.fontSizePx === 16 &&
      DEFAULT_TYPOGRAPHY_CONFIG.lineHeight === 1.55 &&
      DEFAULT_TYPOGRAPHY_CONFIG.paragraphSpacingRem === 0.75 &&
      DEFAULT_TYPOGRAPHY_CONFIG.textAlign === 'left',
    'DEFAULT_TYPOGRAPHY_CONFIG defaults match expected readability baseline'
  );
  assert(
    TYPOGRAPHY_READABILITY_PRESETS.some((p) => p.id === 'dyslexia_comfort') &&
      TYPOGRAPHY_READABILITY_PRESETS.some((p) => p.id === 'low_vision_high_clarity'),
    'Accessibility presets exist in TYPOGRAPHY_READABILITY_PRESETS'
  );

  // 5. Export Typography wiring in printable HTML export
  const html = generatePrintableQuizHtml(
    {
      app_name: 'Quiz Me!',
      quiz_title: 'Typography Export Check',
      summary: 'Summary',
      persona: 'Teacher',
      difficulty: 'Intermediate',
      questions: [
        {
          id: 1,
          question: 'Test question?',
          type: 'multiple_choice',
          options: ['A', 'B', 'C', 'D'],
          correct_answer: 'A',
          explanation: 'Because A.',
          domain: 'Analytical Reasoning',
          gamified_feedback: {
            success_quote: 'Great job!',
            hint: 'First letter of the alphabet.',
          },
        },
      ],
    },
    { score: 1, total: 1 },
    null,
    { exportFontFamily: "'Lora', Georgia, serif" }
  );
  assert(
    html.includes("font-family: 'Lora', Georgia, serif;"),
    'generatePrintableQuizHtml applies configured export font family'
  );

  console.log(`  Phase 3 Typography Tests: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
