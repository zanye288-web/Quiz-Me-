import type {
  DocumentReferenceAttribution,
  ExtractedTableData,
  RichBlockType,
  RichTextBlock,
} from '../types/studyWorkspace';

export interface SanitizedDocumentResult {
  safe: boolean;
  rejectedReason?: string;
  sanitizedMarkdown: string;
  blocks: RichTextBlock[];
  outline: Array<{ id: string; level: 1 | 2 | 3; title: string; blockIndex: number }>;
  extractedTables: ExtractedTableData[];
  wordCount: number;
  estimatedMinutes: number;
  attribution: DocumentReferenceAttribution;
  warnings: string[];
}

export interface UploadDocumentInput {
  filename: string;
  mimeType?: string;
  rawContent: string;
  byteSize?: number;
  author?: string;
  sourceUrl?: string;
  citationText?: string;
}

const MAX_DOCUMENT_CHARS = 250_000;
const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024; // 2 MB text-based study document cap

const DANGEROUS_EXTENSIONS = new Set([
  'exe',
  'dll',
  'bat',
  'cmd',
  'sh',
  'bash',
  'ps1',
  'vbs',
  'js',
  'mjs',
  'cjs',
  'jar',
  'msi',
  'scr',
  'com',
  'php',
  'py',
  'rb',
  'pl',
]);

const ALLOWED_TEXT_MIMES = [
  'text/plain',
  'text/markdown',
  'text/x-markdown',
  'text/csv',
  'text/tab-separated-values',
  'text/html',
  'application/json',
  'application/xml',
  'text/xml',
];

export function sanitizeWorkspaceFilename(name: string): string {
  const cleaned = String(name || 'study_material.txt')
    .replace(/[/\\]+/g, '_')
    .replace(/\.\./g, '')
    .replace(/[\x00-\x1F\x7F]/g, '')
    .trim();
  return (cleaned || 'study_material.txt').slice(0, 140);
}

export function isValidPublicAttributionUrl(urlStr?: string): boolean {
  if (!urlStr || typeof urlStr !== 'string') return false;
  const trimmed = urlStr.trim();
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      !host ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.')
    ) {
      return false;
    }
    if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

export function computeSimpleContentChecksum(input: string): string {
  // Deterministic non-cryptographic 64-bit FNV-1a hex fingerprint works identically in browser & Node
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `fnv1a_${p1}${p2}`;
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

function stripDangerousHtmlContainers(rawHtml: string): { cleanHtml: string; strippedAlerts: string[] } {
  const alerts: string[] = [];
  let html = rawHtml;

  const dangerousContainerPatterns: Array<[RegExp, string]> = [
    [/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, 'Removed <script> tags'],
    [/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, 'Removed <style> tags'],
    [/<iframe\b[^>]*>[\s\S]*?<\/iframe\s*>/gi, 'Removed <iframe> elements'],
    [/<object\b[^>]*>[\s\S]*?<\/object\s*>/gi, 'Removed <object> elements'],
    [/<embed\b[^>]*\/?>/gi, 'Removed <embed> elements'],
    [/<svg\b[^>]*>[\s\S]*?<\/svg\s*>/gi, 'Removed inline <svg> blocks'],
    [/<form\b[^>]*>[\s\S]*?<\/form\s*>/gi, 'Removed interactive <form> blocks'],
    [/<(?:meta|link|base)\b[^>]*\/?>/gi, 'Removed external metadata tags'],
  ];

  for (const [pattern, message] of dangerousContainerPatterns) {
    if (pattern.test(html)) {
      alerts.push(message);
      html = html.replace(pattern, '\n');
    }
  }

  // Strip any inline event handlers (onclick=, onerror=, onload=, etc.) and javascript:/vbscript:/data: URLs
  if (/\son[a-z]+\s*=/i.test(html)) {
    alerts.push('Removed inline DOM event handlers');
    html = html.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  }
  if (/(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/i.test(html)) {
    alerts.push('Neutralized unsafe script/data URI schemes');
    html = html.replace(/(?:javascript|vbscript|data\s*:\s*text\/html)\s*:[^\s"')>]*/gi, '#unsafe-link-removed');
  }

  return { cleanHtml: html, strippedAlerts: alerts };
}

function sanitizeSafeLinkUrl(url: string): string {
  const trimmed = url.trim();
  if (/^(https?:\/\/|#|\/)/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function extractHtmlTablesSafely(rawHtml: string): ExtractedTableData[] {
  const { cleanHtml } = stripDangerousHtmlContainers(rawHtml);
  const tables: ExtractedTableData[] = [];
  const tableMatches = cleanHtml.match(/<table\b[^>]*>[\s\S]*?<\/table>/gi) || [];

  tableMatches.forEach((tableHtml, idx) => {
    const rowMatches = tableHtml.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
    const parsedRows: string[][] = [];

    for (const rowHtml of rowMatches) {
      const cellMatches = rowHtml.match(/<(?:th|td)\b[^>]*>[\s\S]*?<\/(?:th|td)>/gi) || [];
      const rowCells = cellMatches.map((cell) =>
        decodeHtmlEntities(cell.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
      );
      if (rowCells.length > 0 && rowCells.some((c) => c.length > 0)) {
        parsedRows.push(rowCells);
      }
    }

    if (parsedRows.length >= 2) {
      const colCount = Math.max(...parsedRows.map((r) => r.length));
      const normalizeRow = (r: string[]) =>
        Array.from({ length: colCount }, (_, cIdx) => r[cIdx] ?? '');
      const headers = normalizeRow(parsedRows[0]).map((h, i) => h || `Column ${i + 1}`);
      const rows = parsedRows.slice(1).map(normalizeRow);
      tables.push({
        id: `tbl_html_${idx + 1}_${computeSimpleContentChecksum(tableHtml).slice(-6)}`,
        title: `HTML Table ${idx + 1}`,
        headers,
        rows,
        sourceFormat: 'html',
        confidence: 96,
        createdAt: new Date().toISOString(),
      });
    }
  });

  return tables;
}

export function convertSafeHtmlToMarkdown(rawHtml: string): {
  markdown: string;
  extractedTables: ExtractedTableData[];
  warnings: string[];
} {
  const { cleanHtml, strippedAlerts } = stripDangerousHtmlContainers(rawHtml);
  const extractedTables = extractHtmlTablesSafely(cleanHtml);

  let working = cleanHtml;
  // Convert HTML tables into clean GFM markdown tables inline so structure is preserved
  let tableIdx = 0;
  working = working.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, () => {
    const tbl = extractedTables[tableIdx++];
    if (!tbl) return '\n';
    const headerLine = `| ${tbl.headers.join(' | ')} |`;
    const sepLine = `| ${tbl.headers.map(() => '---').join(' | ')} |`;
    const bodyLines = tbl.rows.map((r) => `| ${r.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`);
    return `\n\n${headerLine}\n${sepLine}\n${bodyLines.join('\n')}\n\n`;
  });

  working = working
    .replace(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi, '\n# $1\n')
    .replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n')
    .replace(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n')
    .replace(/<h[4-6]\b[^>]*>([\s\S]*?)<\/h[4-6]>/gi, '\n### $1\n')
    .replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, '\n> $1\n')
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, '\n```\n$1\n```\n')
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, '\n- $1')
    .replace(/<(?:strong|b)\b[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, '**$1**')
    .replace(/<(?:em|i)\b[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, '*$1*')
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, href, label) => {
      const safe = sanitizeSafeLinkUrl(href);
      return safe ? `[${label}](${safe})` : label;
    })
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|section|article|header|footer|ul|ol)>/gi, '\n\n')
    .replace(/<hr\s*\/?>/gi, '\n---\n')
    .replace(/<[^>]+>/g, '');

  const cleanedMd = decodeHtmlEntities(working)
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    markdown: cleanedMd,
    extractedTables,
    warnings: strippedAlerts,
  };
}

function parseCsvLine(line: string, delimiter: ',' | '\t'): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function extractTablesFromContent(
  content: string,
  formatHint: 'auto' | 'markdown' | 'csv' | 'tsv' | 'html' | 'aligned_text' = 'auto'
): ExtractedTableData[] {
  const normalized = (content || '').replace(/\r\n/g, '\n');
  if (!normalized.trim()) return [];

  const extracted: ExtractedTableData[] = [];

  // 1. HTML tables if HTML detected or requested
  if (formatHint === 'html' || (formatHint === 'auto' && /<table\b/i.test(normalized))) {
    extracted.push(...extractHtmlTablesSafely(normalized));
  }

  // 2. Markdown Pipe Tables (| A | B | \n | --- | --- | \n | 1 | 2 |)
  if (formatHint === 'markdown' || formatHint === 'auto') {
    const lines = normalized.split('\n');
    let i = 0;
    let mdTableIdx = 0;
    while (i < lines.length - 1) {
      const line = lines[i].trim();
      const next = lines[i + 1].trim();
      const isSeparator = /^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?$/.test(next);
      if (line.includes('|') && isSeparator) {
        const splitPipeRow = (rowLine: string) => {
          const trimmed = rowLine.trim().replace(/^\|/, '').replace(/\|$/, '');
          // Respect escaped \| inside cells
          return trimmed.split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, '|').trim());
        };
        const rawHeaders = splitPipeRow(line);
        const bodyRows: string[][] = [];
        let j = i + 2;
        while (j < lines.length && lines[j].trim().includes('|') && !lines[j].trim().startsWith('#')) {
          const row = splitPipeRow(lines[j]);
          if (row.some((cell) => cell.length > 0)) {
            bodyRows.push(row);
          }
          j++;
        }
        if (rawHeaders.length >= 2 && bodyRows.length >= 1) {
          mdTableIdx++;
          const colCount = Math.max(rawHeaders.length, ...bodyRows.map((r) => r.length));
          const headers = Array.from({ length: colCount }, (_, c) => rawHeaders[c] || `Col ${c + 1}`);
          const rows = bodyRows.map((r) => Array.from({ length: colCount }, (_, c) => r[c] ?? ''));
          extracted.push({
            id: `tbl_md_${mdTableIdx}_${computeSimpleContentChecksum(line + next).slice(-6)}`,
            title: `Structured Table ${extracted.length + 1}`,
            headers,
            rows,
            sourceFormat: 'markdown',
            confidence: 98,
            createdAt: new Date().toISOString(),
          });
        }
        i = j;
        continue;
      }
      i++;
    }
  }

  // 3. CSV / TSV blocks (when hint is csv/tsv or auto detects consistent multi-column delimited lines)
  if (formatHint === 'csv' || formatHint === 'tsv' || (formatHint === 'auto' && extracted.length === 0)) {
    const lines = normalized
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0 && !l.trim().startsWith('#'));

    const delimiter: ',' | '\t' =
      formatHint === 'tsv' || (lines.filter((l) => l.includes('\t')).length >= 2) ? '\t' : ',';

    if (lines.length >= 2) {
      const candidateRows = lines.map((l) => parseCsvLine(l, delimiter));
      const firstCols = candidateRows[0].length;
      if (firstCols >= 2) {
        const consistentCount = candidateRows.filter((r) => r.length === firstCols).length;
        const ratio = consistentCount / candidateRows.length;
        if (ratio >= 0.75 || formatHint === 'csv' || formatHint === 'tsv') {
          const maxCols = Math.max(...candidateRows.map((r) => r.length));
          const headers = Array.from({ length: maxCols }, (_, c) => candidateRows[0][c] || `Column ${c + 1}`);
          const rows = candidateRows
            .slice(1)
            .filter((r) => r.some((cell) => cell.length > 0))
            .map((r) => Array.from({ length: maxCols }, (_, c) => r[c] ?? ''));

          if (rows.length >= 1) {
            extracted.push({
              id: `tbl_delim_${extracted.length + 1}_${computeSimpleContentChecksum(lines[0]).slice(-6)}`,
              title: delimiter === '\t' ? 'Tab-Separated Data Table' : 'CSV Data Table',
              headers,
              rows,
              sourceFormat: delimiter === '\t' ? 'tsv' : 'csv',
              confidence: Math.round(ratio * 100),
              createdAt: new Date().toISOString(),
            });
          }
        }
      }
    }
  }

  // 4. Aligned multi-space columns (2+ spaces separating columns across >= 3 contiguous lines)
  if (formatHint === 'aligned_text' || (formatHint === 'auto' && extracted.length === 0)) {
    const lines = normalized.split('\n');
    let run: string[][] = [];
    const flushRun = () => {
      if (run.length >= 3) {
        const colCount = run[0].length;
        const allSame = run.every((r) => r.length === colCount && colCount >= 2);
        if (allSame) {
          extracted.push({
            id: `tbl_aligned_${extracted.length + 1}_${computeSimpleContentChecksum(run[0].join('|')).slice(-6)}`,
            title: `Extracted Columnar Table ${extracted.length + 1}`,
            headers: run[0],
            rows: run.slice(1),
            sourceFormat: 'aligned_text',
            confidence: 84,
            createdAt: new Date().toISOString(),
          });
        }
      }
      run = [];
    };

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        flushRun();
        continue;
      }
      const cols = trimmed.split(/\s{2,}/).map((c) => c.trim()).filter(Boolean);
      if (cols.length >= 2) {
        if (run.length > 0 && run[0].length !== cols.length) {
          flushRun();
        }
        run.push(cols);
      } else {
        flushRun();
      }
    }
    flushRun();
  }

  return extracted;
}

export function markdownToRichBlocks(markdown: string): {
  blocks: RichTextBlock[];
  outline: Array<{ id: string; level: 1 | 2 | 3; title: string; blockIndex: number }>;
  wordCount: number;
  estimatedMinutes: number;
} {
  const lines = (markdown || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: RichTextBlock[] = [];
  const outline: Array<{ id: string; level: 1 | 2 | 3; title: string; blockIndex: number }> = [];

  let inCodeFence = false;
  let codeLang = '';
  let codeBuffer: string[] = [];

  const pushBlock = (type: RichBlockType, text: string, extra?: Partial<RichTextBlock>) => {
    const idx = blocks.length;
    const id = `blk_${idx}_${computeSimpleContentChecksum(type + text).slice(-5)}`;
    blocks.push({ id, type, text, ...extra });
    if (type === 'heading1' || type === 'heading2' || type === 'heading3') {
      const level = type === 'heading1' ? 1 : type === 'heading2' ? 2 : 3;
      outline.push({ id, level, title: text.trim() || 'Untitled Section', blockIndex: idx });
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (trimmed.startsWith('```')) {
      if (!inCodeFence) {
        inCodeFence = true;
        codeLang = trimmed.slice(3).trim();
        codeBuffer = [];
      } else {
        pushBlock('code', codeBuffer.join('\n'), { language: codeLang || 'text' });
        inCodeFence = false;
        codeLang = '';
        codeBuffer = [];
      }
      continue;
    }

    if (inCodeFence) {
      codeBuffer.push(raw);
      continue;
    }

    if (!trimmed) continue;

    if (/^---+$/.test(trimmed)) {
      pushBlock('divider', '');
    } else if (trimmed.startsWith('### ')) {
      pushBlock('heading3', trimmed.slice(4).trim());
    } else if (trimmed.startsWith('## ')) {
      pushBlock('heading2', trimmed.slice(3).trim());
    } else if (trimmed.startsWith('# ')) {
      pushBlock('heading1', trimmed.slice(2).trim());
    } else if (/^- \[( |x|X)\]\s+/.test(trimmed)) {
      const checked = /^- \[(x|X)\]/.test(trimmed);
      pushBlock('checklist', trimmed.replace(/^- \[( |x|X)\]\s+/, ''), { checked });
    } else if (/^[-*]\s+/.test(trimmed)) {
      pushBlock('bullet_list', trimmed.replace(/^[-*]\s+/, ''));
    } else if (/^\d+\.\s+/.test(trimmed)) {
      pushBlock('numbered_list', trimmed.replace(/^\d+\.\s+/, ''));
    } else if (trimmed.startsWith('>')) {
      pushBlock('blockquote', trimmed.replace(/^>\s?/, ''));
    } else {
      pushBlock('paragraph', trimmed);
    }
  }

  if (inCodeFence && codeBuffer.length > 0) {
    pushBlock('code', codeBuffer.join('\n'), { language: codeLang || 'text' });
  }

  const plainWords = (markdown || '')
    .replace(/[`#>*|\[\]_]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const estimatedMinutes = Math.max(1, Math.ceil(plainWords / 190));

  return {
    blocks,
    outline,
    wordCount: plainWords,
    estimatedMinutes,
  };
}

export function richBlocksToMarkdown(blocks: RichTextBlock[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case 'heading1':
          return `# ${b.text}`;
        case 'heading2':
          return `## ${b.text}`;
        case 'heading3':
          return `### ${b.text}`;
        case 'bullet_list':
          return `- ${b.text}`;
        case 'numbered_list':
          return `1. ${b.text}`;
        case 'checklist':
          return `- [${b.checked ? 'x' : ' '}] ${b.text}`;
        case 'blockquote':
          return `> ${b.text}`;
        case 'code':
          return `\`\`\`${b.language || ''}\n${b.text}\n\`\`\``;
        case 'divider':
          return `---`;
        case 'paragraph':
        default:
          return b.text;
      }
    })
    .join('\n\n');
}

export function extractWikiLinks(content: string): string[] {
  const matches = (content || '').match(/\[\[([^\]]{1,120})\]\]/g) || [];
  const unique = new Set<string>();
  for (const m of matches) {
    const inner = m.slice(2, -2).split('|')[0].trim();
    if (inner) unique.add(inner);
  }
  return Array.from(unique);
}

export function validateAndSanitizeUploadedDocument(
  input: UploadDocumentInput
): SanitizedDocumentResult {
  const safeFilename = sanitizeWorkspaceFilename(input.filename);
  const ext = safeFilename.includes('.') ? safeFilename.split('.').pop()!.toLowerCase() : 'txt';
  const warnings: string[] = [];

  if (DANGEROUS_EXTENSIONS.has(ext)) {
    return {
      safe: false,
      rejectedReason: `File extension ".${ext}" is blocked for security. Upload text, Markdown, CSV, JSON, or HTML documents.`,
      sanitizedMarkdown: '',
      blocks: [],
      outline: [],
      extractedTables: [],
      wordCount: 0,
      estimatedMinutes: 0,
      attribution: {
        sourceType: 'uploaded_file',
        sourceTitle: safeFilename,
        importedFilename: safeFilename,
      },
      warnings: [],
    };
  }

  const mimeLower = (input.mimeType || 'text/plain').toLowerCase().split(';')[0].trim();
  const mimeAllowed =
    !input.mimeType ||
    mimeLower.startsWith('text/') ||
    ALLOWED_TEXT_MIMES.includes(mimeLower);
  if (!mimeAllowed) {
    return {
      safe: false,
      rejectedReason: `Unsupported document MIME type "${mimeLower}". Only structured text formats are accepted in the document reader.`,
      sanitizedMarkdown: '',
      blocks: [],
      outline: [],
      extractedTables: [],
      wordCount: 0,
      estimatedMinutes: 0,
      attribution: {
        sourceType: 'uploaded_file',
        sourceTitle: safeFilename,
        importedFilename: safeFilename,
        importedMimeType: mimeLower,
      },
      warnings: [],
    };
  }

  if (typeof input.byteSize === 'number' && input.byteSize > MAX_DOCUMENT_BYTES) {
    return {
      safe: false,
      rejectedReason: `File exceeds maximum allowed document size (2 MB).`,
      sanitizedMarkdown: '',
      blocks: [],
      outline: [],
      extractedTables: [],
      wordCount: 0,
      estimatedMinutes: 0,
      attribution: {
        sourceType: 'uploaded_file',
        sourceTitle: safeFilename,
        importedFilename: safeFilename,
      },
      warnings: [],
    };
  }

  const raw = typeof input.rawContent === 'string' ? input.rawContent : '';
  // Check for binary signature / NUL bytes (MZ PE executable, ELF, ZIP/PDF raw binary masquerading as text)
  const nulCount = (raw.match(/\x00/g) || []).length;
  if (nulCount > 0 || raw.startsWith('MZ') || raw.startsWith('\x7fELF')) {
    return {
      safe: false,
      rejectedReason: 'Binary or corrupted file payload detected. Please upload readable UTF-8 text, Markdown, CSV, JSON, or HTML.',
      sanitizedMarkdown: '',
      blocks: [],
      outline: [],
      extractedTables: [],
      wordCount: 0,
      estimatedMinutes: 0,
      attribution: {
        sourceType: 'uploaded_file',
        sourceTitle: safeFilename,
        importedFilename: safeFilename,
      },
      warnings: [],
    };
  }

  let cleanText = raw.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  if (cleanText.length > MAX_DOCUMENT_CHARS) {
    cleanText = cleanText.slice(0, MAX_DOCUMENT_CHARS);
    warnings.push(`Document truncated cleanly to ${MAX_DOCUMENT_CHARS.toLocaleString()} characters.`);
  }

  if (!cleanText.trim()) {
    return {
      safe: false,
      rejectedReason: 'Document contains no readable text content.',
      sanitizedMarkdown: '',
      blocks: [],
      outline: [],
      extractedTables: [],
      wordCount: 0,
      estimatedMinutes: 0,
      attribution: {
        sourceType: 'uploaded_file',
        sourceTitle: safeFilename,
        importedFilename: safeFilename,
      },
      warnings: [],
    };
  }

  let sanitizedMarkdown = cleanText;
  let extractedTables: ExtractedTableData[] = [];

  if (ext === 'html' || ext === 'htm' || mimeLower === 'text/html' || /<(?:html|body|table|script|p|h1)\b/i.test(cleanText)) {
    const htmlRes = convertSafeHtmlToMarkdown(cleanText);
    sanitizedMarkdown = htmlRes.markdown;
    extractedTables = htmlRes.extractedTables;
    warnings.push(...htmlRes.warnings);
  } else if (ext === 'json' || mimeLower === 'application/json') {
    try {
      const parsed = JSON.parse(cleanText);
      if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'object' && parsed[0] !== null) {
        const headers = Array.from(
          new Set(parsed.slice(0, 50).flatMap((row) => Object.keys(row as Record<string, unknown>)))
        );
        const rows = parsed.slice(0, 200).map((row) =>
          headers.map((h) => String((row as Record<string, unknown>)[h] ?? ''))
        );
        extractedTables = [
          {
            id: `tbl_json_${computeSimpleContentChecksum(safeFilename).slice(-6)}`,
            title: `${safeFilename} Dataset`,
            headers,
            rows,
            sourceFormat: 'csv',
            confidence: 95,
            createdAt: new Date().toISOString(),
          },
        ];
        sanitizedMarkdown = `# ${safeFilename.replace(/\.json$/i, '')}\n\n| ${headers.join(' | ')} |\n| ${headers.map(() => '---').join(' | ')} |\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}`;
      } else {
        sanitizedMarkdown = `# ${safeFilename.replace(/\.json$/i, '')}\n\n\`\`\`json\n${JSON.stringify(parsed, null, 2).slice(0, 60_000)}\n\`\`\``;
      }
    } catch {
      warnings.push('Malformed JSON detected; imported safely as plain text reference.');
      sanitizedMarkdown = `# ${safeFilename}\n\n\`\`\`text\n${cleanText.slice(0, 60_000)}\n\`\`\``;
    }
  } else if (ext === 'csv' || ext === 'tsv' || mimeLower === 'text/csv' || mimeLower === 'text/tab-separated-values') {
    extractedTables = extractTablesFromContent(cleanText, ext === 'tsv' ? 'tsv' : 'csv');
    if (extractedTables.length > 0) {
      const t = extractedTables[0];
      sanitizedMarkdown = `# ${safeFilename.replace(/\.(csv|tsv)$/i, '')}\n\n| ${t.headers.join(' | ')} |\n| ${t.headers.map(() => '---').join(' | ')} |\n${t.rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}`;
    }
  } else {
    // Plain text or Markdown — also neutralize raw embedded HTML/script fragments if present
    if (/<script\b|javascript:/i.test(cleanText)) {
      const stripped = stripDangerousHtmlContainers(cleanText);
      sanitizedMarkdown = stripped.cleanHtml;
      warnings.push(...stripped.strippedAlerts);
    }
    extractedTables = extractTablesFromContent(sanitizedMarkdown, 'auto');
  }

  const parsedStructure = markdownToRichBlocks(sanitizedMarkdown);
  const safeUrl = isValidPublicAttributionUrl(input.sourceUrl) ? input.sourceUrl!.trim() : undefined;
  if (input.sourceUrl && !safeUrl) {
    warnings.push('Ignored invalid or private/non-HTTP source URL.');
  }

  const baseTitle = safeFilename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || safeFilename;

  return {
    safe: true,
    sanitizedMarkdown,
    blocks: parsedStructure.blocks,
    outline: parsedStructure.outline,
    extractedTables,
    wordCount: parsedStructure.wordCount,
    estimatedMinutes: parsedStructure.estimatedMinutes,
    attribution: {
      sourceType: 'uploaded_file',
      sourceTitle: parsedStructure.outline[0]?.title || baseTitle,
      author: input.author?.trim().slice(0, 120) || 'Imported Learner Document',
      sourceUrl: safeUrl,
      importedFilename: safeFilename,
      importedMimeType: mimeLower,
      importedAt: new Date().toISOString(),
      citationText: input.citationText?.trim().slice(0, 400) || `Source file: ${safeFilename}`,
      contentChecksum: computeSimpleContentChecksum(raw),
    },
    warnings,
  };
}

// Safe recursive-descent mathematical expression evaluator (NO eval, NO Function)
export function evaluateSafeMathExpression(rawExpr: string): {
  ok: boolean;
  value?: number;
  formatted?: string;
  error?: string;
} {
  const input = (rawExpr || '').trim().replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  if (!input || input.length > 200) {
    return { ok: false, error: 'Expression must be 1–200 characters.' };
  }

  type Token =
    | { kind: 'num'; value: number }
    | { kind: 'ident'; value: string }
    | { kind: 'op'; value: string }
    | { kind: 'paren'; value: '(' | ')' };

  const tokens: Token[] = [];
  let idx = 0;

  while (idx < input.length) {
    const ch = input[idx];
    if (/\s/.test(ch)) {
      idx++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (idx < input.length && /[0-9.]/.test(input[idx])) {
        numStr += input[idx++];
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) return { ok: false, error: `Invalid number "${numStr}".` };
      tokens.push({ kind: 'num', value: val });
      continue;
    }
    if (/[a-zA-Zπ]/.test(ch)) {
      let ident = '';
      while (idx < input.length && /[a-zA-Z0-9_π]/.test(input[idx])) {
        ident += input[idx++];
      }
      tokens.push({ kind: 'ident', value: ident.toLowerCase() });
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ kind: 'op', value: ch });
      idx++;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ kind: 'paren', value: ch });
      idx++;
      continue;
    }
    return { ok: false, error: `Unsupported symbol "${ch}".` };
  }

  let pos = 0;
  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token | undefined => tokens[pos++];

  const parseExpression = (): number => {
    let left = parseTerm();
    while (peek()?.kind === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = consume()!.value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (peek()?.kind === 'op' && (peek()!.value === '*' || peek()!.value === '/')) {
      const op = consume()!.value;
      const right = parsePower();
      if (op === '/') {
        if (Math.abs(right) < 1e-15) throw new Error('Division by zero');
        left /= right;
      } else {
        left *= right;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek()?.kind === 'op' && peek()!.value === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek()?.kind === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = consume()!.value;
      const v = parseUnary();
      return op === '-' ? -v : v;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');
    if (tok.kind === 'num') {
      consume();
      return tok.value;
    }
    if (tok.kind === 'ident') {
      consume();
      if (tok.value === 'pi' || tok.value === 'π') return Math.PI;
      if (tok.value === 'e') return Math.E;
      if (peek()?.kind === 'paren' && peek()!.value === '(') {
        consume();
        const arg = parseExpression();
        if (peek()?.kind !== 'paren' || peek()!.value !== ')') {
          throw new Error(`Missing closing ")" after ${tok.value}(...)`);
        }
        consume();
        switch (tok.value) {
          case 'sqrt':
            if (arg < 0) throw new Error('sqrt of negative number');
            return Math.sqrt(arg);
          case 'sin':
            return Math.sin(arg);
          case 'cos':
            return Math.cos(arg);
          case 'tan':
            return Math.tan(arg);
          case 'abs':
            return Math.abs(arg);
          case 'ln':
            if (arg <= 0) throw new Error('ln domain error');
            return Math.log(arg);
          case 'log':
            if (arg <= 0) throw new Error('log domain error');
            return Math.log10(arg);
          case 'round':
            return Math.round(arg);
          case 'floor':
            return Math.floor(arg);
          case 'ceil':
            return Math.ceil(arg);
          default:
            throw new Error(`Unknown math function "${tok.value}"`);
        }
      }
      throw new Error(`Unknown identifier "${tok.value}"`);
    }
    if (tok.kind === 'paren' && tok.value === '(') {
      consume();
      const val = parseExpression();
      if (peek()?.kind !== 'paren' || peek()!.value !== ')') {
        throw new Error('Mismatched parentheses');
      }
      consume();
      return val;
    }
    throw new Error('Invalid syntax');
  };

  try {
    const value = parseExpression();
    if (pos < tokens.length) {
      return { ok: false, error: 'Unexpected trailing tokens.' };
    }
    if (!Number.isFinite(value)) {
      return { ok: false, error: 'Result is not finite.' };
    }
    const formatted = Number.isInteger(value)
      ? String(value)
      : Number(value.toFixed(6)).toString();
    return { ok: true, value, formatted };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to parse expression.',
    };
  }
}

export interface SourceComparisonResult {
  similarityPercent: number;
  sharedKeywords: string[];
  uniqueToA: string[];
  uniqueToB: string[];
  paragraphsA: Array<{ text: string; status: 'shared' | 'modified' | 'unique' }>;
  paragraphsB: Array<{ text: string; status: 'shared' | 'modified' | 'unique' }>;
}

export function computeSourceComparisonDiff(textA: string, textB: string): SourceComparisonResult {
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'are', 'was',
    'were', 'have', 'has', 'had', 'not', 'but', 'can', 'will', 'all', 'its',
  ]);
  const tokenize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !stopWords.has(w));

  const wordsA = new Set(tokenize(textA));
  const wordsB = new Set(tokenize(textB));
  const sharedKeywords = Array.from(wordsA).filter((w) => wordsB.has(w)).slice(0, 24);
  const uniqueToA = Array.from(wordsA).filter((w) => !wordsB.has(w)).slice(0, 18);
  const uniqueToB = Array.from(wordsB).filter((w) => !wordsA.has(w)).slice(0, 18);

  const unionSize = new Set([...wordsA, ...wordsB]).size;
  const similarityPercent = unionSize === 0 ? 0 : Math.round((sharedKeywords.length / unionSize) * 100);

  const splitParas = (s: string) =>
    (s || '')
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

  const parasA = splitParas(textA);
  const parasB = splitParas(textB);

  const classifyParas = (sourceParas: string[], targetParas: string[]) => {
    const targetSets = targetParas.map((tp) => new Set(tokenize(tp)));
    return sourceParas.map((p) => {
      const pWords = tokenize(p);
      if (pWords.length === 0) return { text: p, status: 'unique' as const };
      let bestOverlap = 0;
      for (const tSet of targetSets) {
        const hits = pWords.filter((w) => tSet.has(w)).length;
        const score = hits / pWords.length;
        if (score > bestOverlap) bestOverlap = score;
      }
      if (bestOverlap >= 0.72) return { text: p, status: 'shared' as const };
      if (bestOverlap >= 0.3) return { text: p, status: 'modified' as const };
      return { text: p, status: 'unique' as const };
    });
  };

  return {
    similarityPercent,
    sharedKeywords,
    uniqueToA,
    uniqueToB,
    paragraphsA: classifyParas(parasA, parasB),
    paragraphsB: classifyParas(parasB, parasA),
  };
}
