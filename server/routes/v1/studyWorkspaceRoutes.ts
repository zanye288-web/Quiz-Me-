import { Router, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireAuthOrGuestPreview, type AuthRequest } from '../../../src/middleware/auth.ts';
import { asyncHandler, ValidationError } from '../../utils/errors';
import {
  extractTablesFromContent,
  validateAndSanitizeUploadedDocument,
} from '../../../src/utils/documentSanitizerAndParser.ts';
import type { StudyWorkspaceState } from '../../../src/types/studyWorkspace.ts';
import { mergeStudyWorkspaceStates } from '../../../src/services/studyWorkspaceEngine.ts';
import { searchRateLimiter } from '../../securityMiddleware';

export const studyWorkspaceRoutes = Router();

// Server-side per-user workspace cache (keyed strictly by authenticated UID)
const serverWorkspaceStore = new Map<string, StudyWorkspaceState>();

const parseDocumentSchema = z.object({
  filename: z.string().min(1).max(160),
  mimeType: z.string().max(120).optional(),
  rawContent: z.string().max(260_000),
  byteSize: z.number().int().nonnegative().max(2 * 1024 * 1024).optional(),
  author: z.string().max(120).optional(),
  sourceUrl: z.string().max(500).optional(),
  citationText: z.string().max(400).optional(),
});

const extractTablesSchema = z.object({
  content: z.string().min(1).max(250_000),
  formatHint: z.enum(['auto', 'markdown', 'csv', 'tsv', 'html', 'aligned_text']).default('auto'),
});

const syncWorkspaceSchema = z.object({
  state: z.object({
    version: z.number().int().min(1),
    notebooks: z.array(z.record(z.string(), z.unknown())).max(100),
    materials: z.array(z.record(z.string(), z.unknown())).max(300),
    collections: z.array(z.record(z.string(), z.unknown())).max(100).optional().default([]),
    versions: z.array(z.record(z.string(), z.unknown())).max(300).optional().default([]),
    highlights: z.array(z.record(z.string(), z.unknown())).max(500).optional().default([]),
    annotations: z.array(z.record(z.string(), z.unknown())).max(500).optional().default([]),
    bookmarks: z.array(z.record(z.string(), z.unknown())).max(500).optional().default([]),
    readingProgress: z.record(z.string(), z.unknown()).optional().default({}),
    vocabulary: z.array(z.record(z.string(), z.unknown())).max(500).optional().default([]),
    comparisons: z.array(z.record(z.string(), z.unknown())).max(100).optional().default([]),
    activeDrafts: z.record(z.string(), z.unknown()).optional().default({}),
    lastSavedAt: z.string().optional(),
  }),
});

studyWorkspaceRoutes.post(
  '/study-workspace/parse-document',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = parseDocumentSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid document upload payload.', parsed.error.flatten());
    }

    const result = validateAndSanitizeUploadedDocument(parsed.data);
    if (!result.safe) {
      return res.status(400).json({
        success: false,
        error: result.rejectedReason || 'Document failed safety or format validation.',
        warnings: result.warnings,
      });
    }

    return res.json({
      success: true,
      document: result,
    });
  })
);

studyWorkspaceRoutes.post(
  '/study-workspace/extract-tables',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = extractTablesSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid table extraction payload.', parsed.error.flatten());
    }

    const tables = extractTablesFromContent(parsed.data.content, parsed.data.formatHint);
    return res.json({
      success: true,
      tables,
      count: tables.length,
    });
  })
);

studyWorkspaceRoutes.get(
  '/study-workspace/state',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    const saved = serverWorkspaceStore.get(uid) || null;
    return res.json({
      success: true,
      state: saved,
    });
  })
);

studyWorkspaceRoutes.put(
  '/study-workspace/state',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    const parsed = syncWorkspaceSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid study workspace state payload.', parsed.error.flatten());
    }

    const incoming = parsed.data.state as unknown as StudyWorkspaceState;
    const existing = serverWorkspaceStore.get(uid);
    const merged = existing ? mergeStudyWorkspaceStates(incoming, existing) : incoming;
    serverWorkspaceStore.set(uid, merged);

    return res.json({
      success: true,
      lastSavedAt: merged.lastSavedAt,
      materialsCount: merged.materials.length,
    });
  })
);
