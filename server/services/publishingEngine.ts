import { securityAudit } from '../infra/securityAudit';
import type {
  CollectionResourceItem,
  ContentAttributionEntry,
  CourseEnrollment,
  CourseLesson,
  CourseModule,
  CoursePrerequisiteRule,
  CourseRecord,
  CreatorProfile,
  EducationalCollectionRecord,
  InstitutionMember,
  InstitutionRole,
  InstitutionWorkspace,
  LearningPathRecord,
  LearningPathStep,
  LicenseId,
  MarketplaceFeedItem,
  MediaChapterMarker,
  ModerationReport,
  ModerationReportReason,
  OrganizationBrandingConfig,
  PublicationStatus,
  PublishableEntityType,
  PublishedMediaLesson,
  PublishingWorkspaceState,
  ResourceLicenseSpec,
  WorkflowAction,
  WorkflowHistoryEntry,
} from '../../src/types/publishing';

export const RESOURCE_LICENSES: Record<LicenseId, ResourceLicenseSpec> = {
  'CC-BY-4.0': {
    id: 'CC-BY-4.0',
    name: 'Creative Commons Attribution 4.0',
    shortSummary: 'Share and adapt freely with creator attribution.',
    allowsDerivatives: true,
    allowsCommercialUse: true,
    requiresAttribution: true,
    requiresShareAlike: false,
    publicMarketplaceAllowed: true,
  },
  'CC-BY-SA-4.0': {
    id: 'CC-BY-SA-4.0',
    name: 'Creative Commons Attribution-ShareAlike 4.0',
    shortSummary: 'Adaptations must keep the same ShareAlike license and credit.',
    allowsDerivatives: true,
    allowsCommercialUse: true,
    requiresAttribution: true,
    requiresShareAlike: true,
    publicMarketplaceAllowed: true,
  },
  'CC-BY-NC-4.0': {
    id: 'CC-BY-NC-4.0',
    name: 'Creative Commons Attribution-NonCommercial 4.0',
    shortSummary: 'Non-commercial sharing and adaptation with attribution.',
    allowsDerivatives: true,
    allowsCommercialUse: false,
    requiresAttribution: true,
    requiresShareAlike: false,
    publicMarketplaceAllowed: true,
  },
  'CC-BY-ND-4.0': {
    id: 'CC-BY-ND-4.0',
    name: 'Creative Commons Attribution-NoDerivs 4.0',
    shortSummary: 'Share verbatim with credit; derivative forks blocked.',
    allowsDerivatives: false,
    allowsCommercialUse: true,
    requiresAttribution: true,
    requiresShareAlike: false,
    publicMarketplaceAllowed: true,
  },
  'CC0-1.0': {
    id: 'CC0-1.0',
    name: 'Creative Commons Public Domain Dedication',
    shortSummary: 'No restrictions; unrestricted reuse and adaptation.',
    allowsDerivatives: true,
    allowsCommercialUse: true,
    requiresAttribution: false,
    requiresShareAlike: false,
    publicMarketplaceAllowed: true,
  },
  'MIT-EDU': {
    id: 'MIT-EDU',
    name: 'MIT Educational Open License',
    shortSummary: 'Permissive reuse and remixing preserving copyright & attribution notice.',
    allowsDerivatives: true,
    allowsCommercialUse: true,
    requiresAttribution: true,
    requiresShareAlike: false,
    publicMarketplaceAllowed: true,
  },
  'ALL-RIGHTS-RESERVED': {
    id: 'ALL-RIGHTS-RESERVED',
    name: 'All Rights Reserved (View & Enroll Only)',
    shortSummary: 'Learners may study when published; copying or remixing is prohibited.',
    allowsDerivatives: false,
    allowsCommercialUse: false,
    requiresAttribution: true,
    requiresShareAlike: false,
    publicMarketplaceAllowed: true,
  },
  'INSTITUTION-INTERNAL': {
    id: 'INSTITUTION-INTERNAL',
    name: 'Institution Internal Curriculum License',
    shortSummary: 'Restricted strictly to members inside the owning Institution Workspace.',
    allowsDerivatives: false,
    allowsCommercialUse: false,
    requiresAttribution: true,
    requiresShareAlike: false,
    publicMarketplaceAllowed: false,
  },
};

export function sanitizeSafeHttpUrl(raw?: string, allowProceduralMedia = false): string {
  const val = (raw || '').trim();
  if (!val) return '';
  if (allowProceduralMedia && val.startsWith('procedural://')) {
    return val.slice(0, 180);
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    // Reject non-URL or dangerous schemes (javascript:, data:, vbscript:)
  }
  throw new Error('URL must use a valid http:// or https:// address.');
}

export function sanitizeHexColor(raw: string | undefined, fallback: string): string {
  const val = (raw || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(val) ? val.toLowerCase() : fallback;
}

export function sanitizeShortText(raw: string | undefined, maxLen: number): string {
  return (raw || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function resolveWorkflowTransition(
  current: PublicationStatus,
  action: WorkflowAction
): PublicationStatus {
  const matrix: Record<PublicationStatus, Partial<Record<WorkflowAction, PublicationStatus>>> = {
    draft: {
      submit_review: 'review',
    },
    review: {
      approve: 'approved',
      request_changes: 'draft',
    },
    approved: {
      publish: 'published',
      reopen_draft: 'draft',
    },
    published: {
      mark_updated: 'updated',
      unpublish: 'unpublished',
    },
    updated: {
      submit_review: 'review',
      unpublish: 'unpublished',
    },
    unpublished: {
      reopen_draft: 'draft',
      submit_review: 'review',
    },
  };

  const next = matrix[current]?.[action];
  if (!next) {
    throw new Error(
      `Invalid publication transition: cannot perform "${action}" while status is "${current}". Workflow follows Draft → Review → Approved → Published → Updated or Unpublished.`
    );
  }
  return next;
}

export class PublishingError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export class PublishingEngine {
  private creatorProfiles = new Map<string, CreatorProfile>();
  private courses = new Map<string, CourseRecord>();
  private learningPaths = new Map<string, LearningPathRecord>();
  private mediaLessons = new Map<string, PublishedMediaLesson>();
  private collections = new Map<string, EducationalCollectionRecord>();
  private enrollments = new Map<string, CourseEnrollment>();
  private institutions = new Map<string, InstitutionWorkspace>();
  private bookmarksByUid = new Map<string, Set<string>>();
  private moderationReports = new Map<string, ModerationReport>();

  constructor(seedPublicCatalog = true) {
    if (seedPublicCatalog) {
      this.seedShowcaseContent();
    }
  }

  private seedShowcaseContent(): void {
    const now = '2026-11-15T10:00:00.000Z';

    const adaProfile: CreatorProfile = {
      uid: 'creator_dr_ada_okafor',
      displayName: 'Dr. Ada Okafor',
      headline: 'Applied Mathematics & Quantitative Curriculum Author',
      bio: 'Designs structured visual courses and open-licensed study pathways linking conceptual proofs with Quiz-Me! mastery decks.',
      credentials: 'Ph.D. Applied Mathematics · Senior Lecturer',
      subjects: ['Mathematics', 'Linear Algebra', 'Physics'],
      websiteUrl: 'https://ocw.example.edu/ada-okafor',
      verifiedEducator: true,
      defaultLicenseId: 'CC-BY-4.0',
      followerUids: [],
      updatedAt: now,
    };
    const haleProfile: CreatorProfile = {
      uid: 'creator_prof_hale',
      displayName: 'Prof. Marcus Hale',
      headline: 'Molecular Biology & Academic Research Educator',
      bio: 'Publishes narrated audio/video revision modules and curated open-science resource collections.',
      credentials: 'M.Sc. Cellular Biology · Curriculum Fellow',
      subjects: ['Biology', 'Research Methods', 'Chemistry'],
      verifiedEducator: true,
      defaultLicenseId: 'CC-BY-SA-4.0',
      followerUids: [],
      updatedAt: now,
    };
    this.creatorProfiles.set(adaProfile.uid, adaProfile);
    this.creatorProfiles.set(haleProfile.uid, haleProfile);

    const course1: CourseRecord = {
      id: 'course_linear_foundations',
      title: 'Foundations of Linear Systems & Matrix Intuition',
      subtitle: 'Geometric transformations, Gaussian elimination, and eigenvalues',
      description:
        'A structured 2-module bridge from geometric vectors to solving multivariable systems, paired directly with Quiz-Me! diagnostic decks.',
      subject: 'Mathematics',
      level: 'Beginner',
      estimatedHours: 4,
      tags: ['Linear Algebra', 'Matrices', 'STEM'],
      creatorUid: adaProfile.uid,
      creatorName: adaProfile.displayName,
      visibility: 'public_marketplace',
      status: 'published',
      version: 1,
      licenseId: 'CC-BY-4.0',
      attributions: [
        {
          id: 'attr_seed_1',
          originalAuthor: 'Dr. Ada Okafor',
          originalTitle: 'Vector Spaces Lecture Series',
          sourceUrl: 'https://ocw.example.edu/vector-spaces',
          licenseId: 'CC-BY-4.0',
          modifiedByCreator: false,
          addedAt: now,
        },
      ],
      prerequisites: {
        requiredCourseIds: [],
        minPrerequisiteCompletionPct: 0,
        requiredMinQuizScorePct: 0,
        enforceStrictSequence: false,
      },
      modules: [
        {
          id: 'mod_lin_1',
          title: 'Vectors, Span & Linear Combinations',
          orderIndex: 0,
          description: 'Core intuition before matrix mechanics.',
          lessons: [
            {
              id: 'les_lin_1',
              title: 'Vectors as Directed Transformations',
              orderIndex: 0,
              lessonType: 'reading',
              summary: 'Interpret vector addition and scalar scaling geometrically.',
              contentMarkdown:
                '### Geometric Meaning\nA vector represents both magnitude and direction. Scaling stretches along its span, while linear combinations reach every point in a subspace.',
              estimatedMinutes: 20,
              linkedQuizTitle: 'Calculus & Linear Foundations Check',
              attachments: [
                {
                  id: 'att_lin_1',
                  label: 'Matrix Notation Reference',
                  kind: 'study_note',
                  urlOrRefId: 'note_matrix_basics',
                },
              ],
            },
            {
              id: 'les_lin_2',
              title: 'Row Reduction & Pivot Columns',
              orderIndex: 1,
              lessonType: 'quiz_checkpoint',
              summary: 'Solve 3x3 systems and identify independent columns.',
              contentMarkdown:
                'Use elementary row operations (swap, scale, add multiple) without changing the solution set.',
              estimatedMinutes: 25,
              linkedQuizTitle: 'Row Reduction Mastery Quiz',
              attachments: [],
            },
          ],
        },
      ],
      enrolledCount: 42,
      bookmarkCount: 19,
      workflowHistory: [
        {
          fromStatus: 'approved',
          toStatus: 'published',
          action: 'publish',
          actorUid: adaProfile.uid,
          actorName: adaProfile.displayName,
          note: 'Initial public release',
          timestamp: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
    };

    const course2: CourseRecord = {
      id: 'course_scientific_inquiry',
      title: 'Experimental Design & Source Attribution',
      subtitle: 'Reproducible hypotheses, controls, and academic citation ethics',
      description:
        'Prepares STEM and Humanities learners to evaluate evidence, avoid attribution gaps, and design controlled investigations.',
      subject: 'Research Methods',
      level: 'Intermediate',
      estimatedHours: 3,
      tags: ['Research', 'Methodology', 'Attribution'],
      creatorUid: haleProfile.uid,
      creatorName: haleProfile.displayName,
      visibility: 'public_marketplace',
      status: 'published',
      version: 1,
      licenseId: 'CC-BY-SA-4.0',
      attributions: [
        {
          id: 'attr_seed_2',
          originalAuthor: 'Prof. Marcus Hale',
          originalTitle: 'Open Science Lab Manual',
          licenseId: 'CC-BY-SA-4.0',
          modifiedByCreator: false,
          addedAt: now,
        },
      ],
      prerequisites: {
        requiredCourseIds: [],
        minPrerequisiteCompletionPct: 0,
        requiredMinQuizScorePct: 0,
        enforceStrictSequence: false,
      },
      modules: [
        {
          id: 'mod_sci_1',
          title: 'Controls, Bias & Attribution',
          orderIndex: 0,
          description: 'Foundational research hygiene.',
          lessons: [
            {
              id: 'les_sci_1',
              title: 'Confounding Variables & Blinding',
              orderIndex: 0,
              lessonType: 'reading',
              summary: 'Isolate independent variables cleanly in experiments.',
              contentMarkdown:
                'Random assignment reduces selection bias, while double-blinding prevents observer expectancy effects.',
              estimatedMinutes: 18,
              attachments: [],
            },
          ],
        },
      ],
      enrolledCount: 28,
      bookmarkCount: 14,
      workflowHistory: [
        {
          fromStatus: 'approved',
          toStatus: 'published',
          action: 'publish',
          actorUid: haleProfile.uid,
          actorName: haleProfile.displayName,
          timestamp: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
    };

    this.courses.set(course1.id, course1);
    this.courses.set(course2.id, course2);

    const path1: LearningPathRecord = {
      id: 'path_stem_readiness',
      title: 'First-Year Quantitative & Research Readiness Path',
      description:
        'Complete linear algebra intuition before applying quantitative methods in experimental design.',
      subject: 'STEM',
      targetOutcome: 'Master vector systems and rigorous experimental attribution.',
      weeklyHoursRecommended: 4,
      creatorUid: adaProfile.uid,
      creatorName: adaProfile.displayName,
      visibility: 'public_marketplace',
      status: 'published',
      version: 1,
      licenseId: 'CC-BY-4.0',
      attributions: [
        {
          id: 'attr_path_1',
          originalAuthor: 'Dr. Ada Okafor & Prof. Marcus Hale',
          originalTitle: 'Quantitative Readiness Curriculum',
          licenseId: 'CC-BY-4.0',
          modifiedByCreator: false,
          addedAt: now,
        },
      ],
      steps: [
        {
          orderIndex: 0,
          courseId: course1.id,
          courseTitle: course1.title,
          milestoneNote: 'Build algebraic fluency first',
          requiredToAdvance: true,
        },
        {
          orderIndex: 1,
          courseId: course2.id,
          courseTitle: course2.title,
          milestoneNote: 'Apply quantitative logic to experimental controls',
          requiredToAdvance: true,
        },
      ],
      workflowHistory: [
        {
          fromStatus: 'approved',
          toStatus: 'published',
          action: 'publish',
          actorUid: adaProfile.uid,
          actorName: adaProfile.displayName,
          timestamp: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
    };
    this.learningPaths.set(path1.id, path1);

    const audio1: PublishedMediaLesson = {
      id: 'media_audio_thermo',
      mediaKind: 'audio',
      title: 'Thermodynamics Laws: Entropy & Heat Engines (Audio Brief)',
      subject: 'Physics',
      description: 'Concise 4-minute narrated audio lesson with timestamped chapters and transcript.',
      mediaUrl: 'procedural://tts-narration',
      durationSeconds: 240,
      transcript:
        '[00:00] First Law: Energy is conserved; internal energy changes equal heat added minus work done.\n[01:30] Second Law: Isolated entropy never decreases, capping Carnot efficiency at 1 - Tc/Th.',
      chapters: [
        { id: 'ch_1', title: 'First Law & Conservation', startSeconds: 0, summary: 'ΔU = Q - W' },
        { id: 'ch_2', title: 'Carnot Efficiency & Entropy', startSeconds: 90, summary: '1 - Tc/Th bound' },
      ],
      linkedQuizTitle: 'Thermodynamics Concept Check',
      creatorUid: adaProfile.uid,
      creatorName: adaProfile.displayName,
      visibility: 'public_marketplace',
      status: 'published',
      version: 1,
      licenseId: 'CC-BY-4.0',
      attributions: [
        {
          id: 'attr_aud_1',
          originalAuthor: 'Dr. Ada Okafor',
          originalTitle: 'Physics Audio Briefs',
          licenseId: 'CC-BY-4.0',
          modifiedByCreator: false,
          addedAt: now,
        },
      ],
      workflowHistory: [
        {
          fromStatus: 'approved',
          toStatus: 'published',
          action: 'publish',
          actorUid: adaProfile.uid,
          actorName: adaProfile.displayName,
          timestamp: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
    };

    const video1: PublishedMediaLesson = {
      id: 'media_video_membrane',
      mediaKind: 'video',
      title: 'Cell Membrane Transport & Osmotic Gradient (Video Walkthrough)',
      subject: 'Biology',
      description: 'Chaptered conceptual walkthrough contrasting passive diffusion with Na+/K+ ATPase.',
      mediaUrl: 'procedural://tts-narration',
      durationSeconds: 310,
      transcript:
        '[00:00] Phospholipid bilayers allow small nonpolar molecules across.\n[02:00] Active transport expends ATP to move 3 Na+ out and 2 K+ in against electrochemical gradients.',
      chapters: [
        { id: 'ch_v1', title: 'Bilayer Permeability', startSeconds: 0, summary: 'Passive vs facilitated' },
        { id: 'ch_v2', title: 'Sodium-Potassium Pump', startSeconds: 120, summary: 'ATP-driven antiport' },
      ],
      linkedQuizTitle: 'Cell Biology Mastery Quiz',
      creatorUid: haleProfile.uid,
      creatorName: haleProfile.displayName,
      visibility: 'public_marketplace',
      status: 'published',
      version: 1,
      licenseId: 'CC-BY-SA-4.0',
      attributions: [
        {
          id: 'attr_vid_1',
          originalAuthor: 'Prof. Marcus Hale',
          originalTitle: 'Cellular Transport Visuals',
          licenseId: 'CC-BY-SA-4.0',
          modifiedByCreator: false,
          addedAt: now,
        },
      ],
      workflowHistory: [
        {
          fromStatus: 'approved',
          toStatus: 'published',
          action: 'publish',
          actorUid: haleProfile.uid,
          actorName: haleProfile.displayName,
          timestamp: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
    };

    this.mediaLessons.set(audio1.id, audio1);
    this.mediaLessons.set(video1.id, video1);

    const collection1: EducationalCollectionRecord = {
      id: 'col_open_stem_starter',
      title: 'Open STEM Core Starter Pack',
      description:
        'Combined linear algebra course, thermodynamics audio brief, and membrane video walkthrough with full CC-BY attribution.',
      curatorUid: adaProfile.uid,
      curatorName: adaProfile.displayName,
      visibility: 'public_marketplace',
      status: 'published',
      version: 1,
      licenseId: 'CC-BY-4.0',
      attributions: [
        {
          id: 'attr_col_1',
          originalAuthor: 'Dr. Ada Okafor',
          originalTitle: 'Linear Systems Course & Thermo Audio',
          licenseId: 'CC-BY-4.0',
          modifiedByCreator: false,
          addedAt: now,
        },
        {
          id: 'attr_col_2',
          originalAuthor: 'Prof. Marcus Hale',
          originalTitle: 'Membrane Transport Video Walkthrough',
          licenseId: 'CC-BY-SA-4.0',
          modifiedByCreator: false,
          addedAt: now,
        },
      ],
      items: [
        {
          itemType: 'course',
          itemId: course1.id,
          title: course1.title,
          licenseId: 'CC-BY-4.0',
          attributionAuthor: adaProfile.displayName,
        },
        {
          itemType: 'audio_lesson',
          itemId: audio1.id,
          title: audio1.title,
          licenseId: 'CC-BY-4.0',
          attributionAuthor: adaProfile.displayName,
        },
        {
          itemType: 'video_lesson',
          itemId: video1.id,
          title: video1.title,
          licenseId: 'CC-BY-SA-4.0',
          attributionAuthor: haleProfile.displayName,
        },
      ],
      workflowHistory: [
        {
          fromStatus: 'approved',
          toStatus: 'published',
          action: 'publish',
          actorUid: adaProfile.uid,
          actorName: adaProfile.displayName,
          timestamp: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
    };
    this.collections.set(collection1.id, collection1);
  }

  // ============================================================================
  // Helper: Institution Isolation & Ownership Verification
  // ============================================================================

  private getInstitutionMemberRole(institutionId: string, uid: string): InstitutionRole | null {
    const inst = this.institutions.get(institutionId);
    if (!inst) return null;
    const member = inst.members.find((m) => m.uid === uid);
    return member ? member.role : null;
  }

  private assertInstitutionAccess(
    institutionId: string,
    uid: string,
    allowedRoles?: InstitutionRole[]
  ): InstitutionWorkspace {
    const inst = this.institutions.get(institutionId);
    if (!inst) {
      throw new PublishingError(404, 'Institution workspace not found.');
    }
    const member = inst.members.find((m) => m.uid === uid);
    if (!member) {
      securityAudit.log({
        actorId: uid,
        action: 'INSTITUTION_CROSS_TENANT_ACCESS_BLOCKED',
        targetType: 'institution',
        targetId: institutionId,
        severity: 'warn',
      });
      throw new PublishingError(
        403,
        'Access denied: you are not a member of this isolated institution workspace.'
      );
    }
    if (allowedRoles && !allowedRoles.includes(member.role)) {
      throw new PublishingError(
        403,
        `Requires institution role (${allowedRoles.join(' / ')}).`
      );
    }
    return inst;
  }

  private canReadResource(
    resource: {
      creatorUid?: string;
      curatorUid?: string;
      institutionId?: string;
      visibility: string;
      status: PublicationStatus;
    },
    actorUid: string
  ): boolean {
    const ownerUid = resource.creatorUid || resource.curatorUid;
    if (ownerUid === actorUid) return true;
    if (resource.institutionId) {
      // Strictly isolated: must be an active member of that exact institutionId
      const role = this.getInstitutionMemberRole(resource.institutionId, actorUid);
      if (!role) return false;
      if (resource.visibility === 'institution_only') {
        return (
          resource.status === 'published' ||
          resource.status === 'updated' ||
          role === 'institution_admin' ||
          role === 'reviewer' ||
          role === 'instructor'
        );
      }
    }
    return resource.visibility === 'public_marketplace' && resource.status === 'published';
  }

  private assertCanModifyResource(
    resource: {
      creatorUid?: string;
      curatorUid?: string;
      institutionId?: string;
    },
    actorUid: string
  ): void {
    const ownerUid = resource.creatorUid || resource.curatorUid;
    if (ownerUid === actorUid) return;
    if (resource.institutionId) {
      const role = this.getInstitutionMemberRole(resource.institutionId, actorUid);
      if (role === 'institution_admin') return;
    }
    throw new PublishingError(
      403,
      'Ownership required: only the creator or workspace administrator can modify this resource.'
    );
  }

  // ============================================================================
  // 5. Creator Profiles
  // ============================================================================

  getOrCreateCreatorProfile(uid: string, displayName = 'Scholar Creator'): CreatorProfile {
    const existing = this.creatorProfiles.get(uid);
    if (existing) return existing;
    const created: CreatorProfile = {
      uid,
      displayName: sanitizeShortText(displayName, 80) || 'Scholar Creator',
      headline: 'Educator & Curriculum Builder',
      bio: '',
      credentials: '',
      subjects: [],
      verifiedEducator: false,
      defaultLicenseId: 'CC-BY-4.0',
      followerUids: [],
      updatedAt: new Date().toISOString(),
    };
    this.creatorProfiles.set(uid, created);
    return created;
  }

  upsertCreatorProfile(
    uid: string,
    input: Partial<Omit<CreatorProfile, 'uid' | 'verifiedEducator' | 'followerUids' | 'updatedAt'>>
  ): CreatorProfile {
    const current = this.getOrCreateCreatorProfile(uid, input.displayName);
    const updated: CreatorProfile = {
      ...current,
      displayName: input.displayName
        ? sanitizeShortText(input.displayName, 80)
        : current.displayName,
      headline:
        input.headline !== undefined ? sanitizeShortText(input.headline, 140) : current.headline,
      bio: input.bio !== undefined ? sanitizeShortText(input.bio, 600) : current.bio,
      credentials:
        input.credentials !== undefined
          ? sanitizeShortText(input.credentials, 120)
          : current.credentials,
      subjects: Array.isArray(input.subjects)
        ? input.subjects.map((s) => sanitizeShortText(s, 40)).filter(Boolean).slice(0, 10)
        : current.subjects,
      websiteUrl:
        input.websiteUrl !== undefined
          ? sanitizeSafeHttpUrl(input.websiteUrl)
          : current.websiteUrl,
      defaultLicenseId:
        input.defaultLicenseId && RESOURCE_LICENSES[input.defaultLicenseId]
          ? input.defaultLicenseId
          : current.defaultLicenseId,
      updatedAt: new Date().toISOString(),
    };
    this.creatorProfiles.set(uid, updated);
    return updated;
  }

  followCreator(followerUid: string, creatorUid: string): CreatorProfile {
    const profile = this.creatorProfiles.get(creatorUid);
    if (!profile) throw new PublishingError(404, 'Creator profile not found.');
    if (!profile.followerUids.includes(followerUid)) {
      profile.followerUids.push(followerUid);
    }
    return profile;
  }

  // ============================================================================
  // 14 & 15. Institution Workspaces & Organization Branding (Strict Tenant Isolation)
  // ============================================================================

  createInstitutionWorkspace(
    ownerUid: string,
    ownerName: string,
    input: {
      name: string;
      slug?: string;
      description?: string;
      branding?: Partial<OrganizationBrandingConfig>;
    }
  ): InstitutionWorkspace {
    const name = sanitizeShortText(input.name, 100);
    if (!name || name.length < 2) {
      throw new PublishingError(400, 'Institution workspace name must be at least 2 characters.');
    }
    const now = new Date().toISOString();
    const id = `inst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const slug =
      sanitizeShortText(input.slug || name, 40)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || id;

    const monogram =
      sanitizeShortText(input.branding?.monogram, 4).toUpperCase() ||
      name
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .slice(0, 3)
        .toUpperCase();

    const inst: InstitutionWorkspace = {
      id,
      slug,
      name,
      description: sanitizeShortText(input.description, 300),
      ownerUid,
      isolationMode: 'strict_tenant',
      members: [
        {
          uid: ownerUid,
          displayName: sanitizeShortText(ownerName, 80) || 'Institution Admin',
          role: 'institution_admin',
          joinedAt: now,
        },
      ],
      branding: {
        organizationName: sanitizeShortText(input.branding?.organizationName || name, 100),
        tagline: sanitizeShortText(
          input.branding?.tagline || 'Isolated Institutional Learning Portal',
          140
        ),
        monogram,
        primaryColor: sanitizeHexColor(input.branding?.primaryColor, '#1d4ed8'),
        secondaryColor: sanitizeHexColor(input.branding?.secondaryColor, '#0f172a'),
        accentColor: sanitizeHexColor(input.branding?.accentColor, '#0284c7'),
        headerNotice: sanitizeShortText(input.branding?.headerNotice || '', 200),
        certificateIssuerTitle: sanitizeShortText(
          input.branding?.certificateIssuerTitle || `${name} Academic Board`,
          100
        ),
      },
      createdAt: now,
      updatedAt: now,
    };
    this.institutions.set(inst.id, inst);
    securityAudit.log({
      actorId: ownerUid,
      action: 'INSTITUTION_WORKSPACE_CREATED',
      targetType: 'institution',
      targetId: inst.id,
      severity: 'info',
    });
    return inst;
  }

  getInstitutionWorkspace(institutionId: string, actorUid: string): InstitutionWorkspace {
    return this.assertInstitutionAccess(institutionId, actorUid);
  }

  addInstitutionMember(
    institutionId: string,
    actorUid: string,
    member: { uid: string; displayName: string; role: InstitutionRole }
  ): InstitutionWorkspace {
    const inst = this.assertInstitutionAccess(institutionId, actorUid, ['institution_admin']);
    const targetUid = member.uid.trim();
    if (!targetUid) throw new PublishingError(400, 'Member UID is required.');

    const now = new Date().toISOString();
    const idx = inst.members.findIndex((m) => m.uid === targetUid);
    const entry: InstitutionMember = {
      uid: targetUid,
      displayName: sanitizeShortText(member.displayName, 80) || targetUid,
      role: member.role,
      joinedAt: idx >= 0 ? inst.members[idx].joinedAt : now,
    };
    if (idx >= 0) {
      inst.members[idx] = entry;
    } else {
      inst.members.push(entry);
    }
    inst.updatedAt = now;
    return inst;
  }

  updateInstitutionBranding(
    institutionId: string,
    actorUid: string,
    branding: Partial<OrganizationBrandingConfig>
  ): InstitutionWorkspace {
    const inst = this.assertInstitutionAccess(institutionId, actorUid, ['institution_admin']);
    inst.branding = {
      organizationName:
        branding.organizationName !== undefined
          ? sanitizeShortText(branding.organizationName, 100) || inst.branding.organizationName
          : inst.branding.organizationName,
      tagline:
        branding.tagline !== undefined
          ? sanitizeShortText(branding.tagline, 140)
          : inst.branding.tagline,
      monogram:
        branding.monogram !== undefined
          ? sanitizeShortText(branding.monogram, 4).toUpperCase() || inst.branding.monogram
          : inst.branding.monogram,
      primaryColor: sanitizeHexColor(branding.primaryColor, inst.branding.primaryColor),
      secondaryColor: sanitizeHexColor(branding.secondaryColor, inst.branding.secondaryColor),
      accentColor: sanitizeHexColor(branding.accentColor, inst.branding.accentColor),
      headerNotice:
        branding.headerNotice !== undefined
          ? sanitizeShortText(branding.headerNotice, 200)
          : inst.branding.headerNotice,
      certificateIssuerTitle:
        branding.certificateIssuerTitle !== undefined
          ? sanitizeShortText(branding.certificateIssuerTitle, 100)
          : inst.branding.certificateIssuerTitle,
    };
    inst.updatedAt = new Date().toISOString();
    return inst;
  }

  // ============================================================================
  // 1, 2, 6, 7 & 8. Course Builder, Lesson Editor, Attribution & Prerequisites
  // ============================================================================

  private normalizeAttributions(
    entries: Array<Partial<ContentAttributionEntry>> | undefined,
    fallbackAuthor: string,
    fallbackTitle: string,
    defaultLicense: LicenseId
  ): ContentAttributionEntry[] {
    const now = new Date().toISOString();
    if (!entries || entries.length === 0) {
      return [
        {
          id: `attr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          originalAuthor: sanitizeShortText(fallbackAuthor, 100) || 'Creator',
          originalTitle: sanitizeShortText(fallbackTitle, 140) || 'Original Work',
          licenseId: defaultLicense,
          modifiedByCreator: false,
          addedAt: now,
        },
      ];
    }
    return entries.slice(0, 20).map((e, i) => ({
      id: e.id || `attr_${Date.now()}_${i}`,
      originalAuthor: sanitizeShortText(e.originalAuthor, 100) || fallbackAuthor,
      originalTitle: sanitizeShortText(e.originalTitle, 140) || fallbackTitle,
      sourceUrl: e.sourceUrl ? sanitizeSafeHttpUrl(e.sourceUrl) : undefined,
      licenseId: e.licenseId && RESOURCE_LICENSES[e.licenseId] ? e.licenseId : defaultLicense,
      modifiedByCreator: Boolean(e.modifiedByCreator),
      notes: e.notes ? sanitizeShortText(e.notes, 200) : undefined,
      addedAt: e.addedAt || now,
    }));
  }

  private assertNoPrerequisiteCycle(courseId: string, requiredCourseIds: string[]): void {
    const visited = new Set<string>();
    const queue = [...requiredCourseIds];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (curr === courseId) {
        throw new PublishingError(
          400,
          'Circular course prerequisite detected. Course prerequisites must form an acyclic sequence.'
        );
      }
      if (visited.has(curr)) continue;
      visited.add(curr);
      const dep = this.courses.get(curr);
      if (dep) {
        queue.push(...dep.prerequisites.requiredCourseIds);
      }
    }
  }

  private validateLicenseVisibility(
    licenseId: LicenseId,
    visibility: 'public_marketplace' | 'institution_only' | 'unlisted',
    institutionId?: string
  ): void {
    const spec = RESOURCE_LICENSES[licenseId];
    if (!spec) throw new PublishingError(400, 'Unsupported license selection.');
    if (!spec.publicMarketplaceAllowed && visibility === 'public_marketplace') {
      throw new PublishingError(
        400,
        `License "${licenseId}" is restricted and cannot be published to the Public Marketplace.`
      );
    }
    if (visibility === 'institution_only' && !institutionId) {
      throw new PublishingError(
        400,
        'Institution-only visibility requires selecting a valid Institution Workspace.'
      );
    }
  }

  createCourse(
    actorUid: string,
    actorName: string,
    input: {
      title: string;
      subtitle?: string;
      description: string;
      subject: string;
      level?: 'Beginner' | 'Intermediate' | 'Advanced';
      estimatedHours?: number;
      tags?: string[];
      institutionId?: string;
      visibility?: 'public_marketplace' | 'institution_only' | 'unlisted';
      licenseId?: LicenseId;
      attributions?: Array<Partial<ContentAttributionEntry>>;
      prerequisites?: Partial<CoursePrerequisiteRule>;
      modules?: Array<{
        title: string;
        description?: string;
        lessons?: Array<Partial<CourseLesson>>;
      }>;
    }
  ): CourseRecord {
    const title = sanitizeShortText(input.title, 160);
    if (!title || title.length < 3) {
      throw new PublishingError(400, 'Course title must be at least 3 characters.');
    }

    if (input.institutionId) {
      this.assertInstitutionAccess(input.institutionId, actorUid, [
        'institution_admin',
        'instructor',
      ]);
    }

    const licenseId: LicenseId =
      input.licenseId && RESOURCE_LICENSES[input.licenseId]
        ? input.licenseId
        : input.institutionId
        ? 'INSTITUTION-INTERNAL'
        : 'CC-BY-4.0';

    const visibility =
      input.visibility || (input.institutionId ? 'institution_only' : 'public_marketplace');
    this.validateLicenseVisibility(licenseId, visibility, input.institutionId);

    const id = `course_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const requiredIds = Array.isArray(input.prerequisites?.requiredCourseIds)
      ? input.prerequisites!.requiredCourseIds.filter((cid) => cid !== id)
      : [];
    this.assertNoPrerequisiteCycle(id, requiredIds);

    const now = new Date().toISOString();
    const creator = this.getOrCreateCreatorProfile(actorUid, actorName);

    const modules: CourseModule[] = (
      input.modules && input.modules.length > 0
        ? input.modules
        : [{ title: 'Module 1: Core Concepts', description: 'Foundational lessons', lessons: [] }]
    ).map((m, mIdx) => ({
      id: `mod_${Date.now()}_${mIdx}`,
      title: sanitizeShortText(m.title, 120) || `Module ${mIdx + 1}`,
      orderIndex: mIdx,
      description: sanitizeShortText(m.description, 300),
      lessons: (m.lessons || []).map((l, lIdx) => ({
        id: `les_${Date.now()}_${mIdx}_${lIdx}`,
        title: sanitizeShortText(l.title, 140) || `Lesson ${lIdx + 1}`,
        orderIndex: lIdx,
        lessonType: l.lessonType || 'reading',
        summary: sanitizeShortText(l.summary, 300),
        contentMarkdown: (l.contentMarkdown || '').slice(0, 20000),
        estimatedMinutes: Math.max(1, Math.min(240, Number(l.estimatedMinutes) || 15)),
        linkedQuizId: l.linkedQuizId ? sanitizeShortText(l.linkedQuizId, 120) : undefined,
        linkedQuizTitle: l.linkedQuizTitle ? sanitizeShortText(l.linkedQuizTitle, 180) : undefined,
        linkedMediaLessonId: l.linkedMediaLessonId
          ? sanitizeShortText(l.linkedMediaLessonId, 120)
          : undefined,
        attachments: Array.isArray(l.attachments) ? l.attachments.slice(0, 10) : [],
      })),
    }));

    const course: CourseRecord = {
      id,
      title,
      subtitle: sanitizeShortText(input.subtitle, 200),
      description: sanitizeShortText(input.description, 1500),
      subject: sanitizeShortText(input.subject, 80) || 'General Studies',
      level: input.level || 'Intermediate',
      estimatedHours: Math.max(1, Math.min(300, Number(input.estimatedHours) || 2)),
      tags: (input.tags || []).map((t) => sanitizeShortText(t, 40)).filter(Boolean).slice(0, 12),
      creatorUid: actorUid,
      creatorName: creator.displayName,
      institutionId: input.institutionId,
      visibility,
      status: 'draft',
      version: 1,
      licenseId,
      attributions: this.normalizeAttributions(
        input.attributions,
        creator.displayName,
        title,
        licenseId
      ),
      prerequisites: {
        requiredCourseIds: requiredIds,
        minPrerequisiteCompletionPct: Math.max(
          0,
          Math.min(100, Number(input.prerequisites?.minPrerequisiteCompletionPct) ?? 100)
        ),
        requiredMinQuizScorePct: Math.max(
          0,
          Math.min(100, Number(input.prerequisites?.requiredMinQuizScorePct) ?? 0)
        ),
        enforceStrictSequence: Boolean(input.prerequisites?.enforceStrictSequence ?? true),
      },
      modules,
      enrolledCount: 0,
      bookmarkCount: 0,
      workflowHistory: [
        {
          fromStatus: 'none',
          toStatus: 'draft',
          action: 'created',
          actorUid,
          actorName: creator.displayName,
          timestamp: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    this.courses.set(course.id, course);
    return course;
  }

  updateCourse(
    courseId: string,
    actorUid: string,
    patch: {
      title?: string;
      subtitle?: string;
      description?: string;
      subject?: string;
      level?: 'Beginner' | 'Intermediate' | 'Advanced';
      licenseId?: LicenseId;
      visibility?: 'public_marketplace' | 'institution_only' | 'unlisted';
      attributions?: Array<Partial<ContentAttributionEntry>>;
      prerequisites?: Partial<CoursePrerequisiteRule>;
      modules?: CourseModule[];
    }
  ): CourseRecord {
    const course = this.courses.get(courseId);
    if (!course) throw new PublishingError(404, 'Course not found.');
    this.assertCanModifyResource(course, actorUid);

    const nextLicense =
      patch.licenseId && RESOURCE_LICENSES[patch.licenseId] ? patch.licenseId : course.licenseId;
    const nextVisibility = patch.visibility || course.visibility;
    this.validateLicenseVisibility(nextLicense, nextVisibility, course.institutionId);

    if (patch.prerequisites?.requiredCourseIds) {
      this.assertNoPrerequisiteCycle(course.id, patch.prerequisites.requiredCourseIds);
    }

    const updated: CourseRecord = {
      ...course,
      title: patch.title !== undefined ? sanitizeShortText(patch.title, 160) || course.title : course.title,
      subtitle: patch.subtitle !== undefined ? sanitizeShortText(patch.subtitle, 200) : course.subtitle,
      description:
        patch.description !== undefined ? sanitizeShortText(patch.description, 1500) : course.description,
      subject: patch.subject !== undefined ? sanitizeShortText(patch.subject, 80) : course.subject,
      level: patch.level || course.level,
      licenseId: nextLicense,
      visibility: nextVisibility,
      attributions: patch.attributions
        ? this.normalizeAttributions(patch.attributions, course.creatorName, course.title, nextLicense)
        : course.attributions,
      prerequisites: patch.prerequisites
        ? {
            requiredCourseIds:
              patch.prerequisites.requiredCourseIds ?? course.prerequisites.requiredCourseIds,
            minPrerequisiteCompletionPct:
              patch.prerequisites.minPrerequisiteCompletionPct ??
              course.prerequisites.minPrerequisiteCompletionPct,
            requiredMinQuizScorePct:
              patch.prerequisites.requiredMinQuizScorePct ??
              course.prerequisites.requiredMinQuizScorePct,
            enforceStrictSequence:
              patch.prerequisites.enforceStrictSequence ??
              course.prerequisites.enforceStrictSequence,
          }
        : course.prerequisites,
      modules: patch.modules || course.modules,
      updatedAt: new Date().toISOString(),
    };

    // Editing a published course automatically marks it updated for re-verification
    if (course.status === 'published') {
      updated.status = 'updated';
      updated.version = course.version + 1;
      updated.workflowHistory = [
        ...course.workflowHistory,
        {
          fromStatus: 'published',
          toStatus: 'updated',
          action: 'mark_updated',
          actorUid,
          actorName: this.getOrCreateCreatorProfile(actorUid).displayName,
          note: 'Content edited after publication',
          timestamp: updated.updatedAt,
        },
      ];
    }

    this.courses.set(courseId, updated);
    return updated;
  }

  addLessonToCourse(
    courseId: string,
    actorUid: string,
    moduleId: string | undefined,
    lessonInput: Partial<CourseLesson> & { title: string }
  ): CourseRecord {
    const course = this.courses.get(courseId);
    if (!course) throw new PublishingError(404, 'Course not found.');
    this.assertCanModifyResource(course, actorUid);

    const targetMod =
      course.modules.find((m) => m.id === moduleId) || course.modules[0];
    if (!targetMod) {
      throw new PublishingError(400, 'Course has no module to add a lesson into.');
    }

    const attachments = (lessonInput.attachments || []).slice(0, 10).map((att, idx) => ({
      id: att.id || `att_${Date.now()}_${idx}`,
      label: sanitizeShortText(att.label, 120) || 'Resource',
      kind: att.kind || 'link',
      urlOrRefId:
        att.kind === 'link'
          ? sanitizeSafeHttpUrl(att.urlOrRefId)
          : sanitizeShortText(att.urlOrRefId, 160),
    }));

    const newLesson: CourseLesson = {
      id: `les_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: sanitizeShortText(lessonInput.title, 140),
      orderIndex: targetMod.lessons.length,
      lessonType: lessonInput.lessonType || 'reading',
      summary: sanitizeShortText(lessonInput.summary, 300),
      contentMarkdown: (lessonInput.contentMarkdown || '').slice(0, 20000),
      estimatedMinutes: Math.max(1, Math.min(240, Number(lessonInput.estimatedMinutes) || 15)),
      linkedQuizId: lessonInput.linkedQuizId
        ? sanitizeShortText(lessonInput.linkedQuizId, 120)
        : undefined,
      linkedQuizTitle: lessonInput.linkedQuizTitle
        ? sanitizeShortText(lessonInput.linkedQuizTitle, 180)
        : undefined,
      linkedMediaLessonId: lessonInput.linkedMediaLessonId
        ? sanitizeShortText(lessonInput.linkedMediaLessonId, 120)
        : undefined,
      attachments,
    };

    const nextModules = course.modules.map((m) =>
      m.id === targetMod.id ? { ...m, lessons: [...m.lessons, newLesson] } : m
    );
    return this.updateCourse(courseId, actorUid, { modules: nextModules });
  }

  // ============================================================================
  // 3, 11, 12 & 13. Learning Paths, Audio/Video Lessons, Resource Collections
  // ============================================================================

  createLearningPath(
    actorUid: string,
    actorName: string,
    input: {
      title: string;
      description: string;
      subject: string;
      targetOutcome: string;
      weeklyHoursRecommended?: number;
      institutionId?: string;
      visibility?: 'public_marketplace' | 'institution_only';
      licenseId?: LicenseId;
      attributions?: Array<Partial<ContentAttributionEntry>>;
      steps: Array<{ courseId: string; milestoneNote?: string; requiredToAdvance?: boolean }>;
    }
  ): LearningPathRecord {
    const title = sanitizeShortText(input.title, 160);
    if (!title || title.length < 3) {
      throw new PublishingError(400, 'Learning Path title must be at least 3 characters.');
    }
    if (!input.steps || input.steps.length === 0) {
      throw new PublishingError(400, 'Learning Path must include at least 1 course step.');
    }
    if (input.institutionId) {
      this.assertInstitutionAccess(input.institutionId, actorUid, [
        'institution_admin',
        'instructor',
      ]);
    }

    const licenseId: LicenseId =
      input.licenseId && RESOURCE_LICENSES[input.licenseId]
        ? input.licenseId
        : input.institutionId
        ? 'INSTITUTION-INTERNAL'
        : 'CC-BY-4.0';
    const visibility =
      input.visibility || (input.institutionId ? 'institution_only' : 'public_marketplace');
    this.validateLicenseVisibility(licenseId, visibility, input.institutionId);

    const steps: LearningPathStep[] = input.steps.map((s, idx) => {
      const course = this.courses.get(s.courseId);
      if (!course || !this.canReadResource(course, actorUid)) {
        throw new PublishingError(404, `Referenced course "${s.courseId}" is unavailable.`);
      }
      return {
        orderIndex: idx,
        courseId: course.id,
        courseTitle: course.title,
        milestoneNote: sanitizeShortText(s.milestoneNote, 200) || `Step ${idx + 1}`,
        requiredToAdvance: s.requiredToAdvance ?? true,
      };
    });

    const now = new Date().toISOString();
    const creator = this.getOrCreateCreatorProfile(actorUid, actorName);
    const pathRecord: LearningPathRecord = {
      id: `path_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      description: sanitizeShortText(input.description, 1200),
      subject: sanitizeShortText(input.subject, 80) || 'Interdisciplinary',
      targetOutcome: sanitizeShortText(input.targetOutcome, 300),
      weeklyHoursRecommended: Math.max(1, Math.min(40, Number(input.weeklyHoursRecommended) || 3)),
      creatorUid: actorUid,
      creatorName: creator.displayName,
      institutionId: input.institutionId,
      visibility,
      status: 'draft',
      version: 1,
      licenseId,
      attributions: this.normalizeAttributions(
        input.attributions,
        creator.displayName,
        title,
        licenseId
      ),
      steps,
      workflowHistory: [
        {
          fromStatus: 'none',
          toStatus: 'draft',
          action: 'created',
          actorUid,
          actorName: creator.displayName,
          timestamp: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    this.learningPaths.set(pathRecord.id, pathRecord);
    return pathRecord;
  }

  createMediaLesson(
    actorUid: string,
    actorName: string,
    input: {
      mediaKind: 'audio' | 'video';
      title: string;
      subject: string;
      description: string;
      mediaUrl?: string;
      durationSeconds?: number;
      transcript: string;
      chapters?: Array<Partial<MediaChapterMarker>>;
      linkedQuizId?: string;
      linkedQuizTitle?: string;
      institutionId?: string;
      visibility?: 'public_marketplace' | 'institution_only';
      licenseId?: LicenseId;
      attributions?: Array<Partial<ContentAttributionEntry>>;
    }
  ): PublishedMediaLesson {
    const title = sanitizeShortText(input.title, 160);
    if (!title || title.length < 3) {
      throw new PublishingError(400, 'Media lesson title must be at least 3 characters.');
    }
    if (input.institutionId) {
      this.assertInstitutionAccess(input.institutionId, actorUid, [
        'institution_admin',
        'instructor',
      ]);
    }
    const safeUrl = sanitizeSafeHttpUrl(input.mediaUrl || 'procedural://tts-narration', true);

    const licenseId: LicenseId =
      input.licenseId && RESOURCE_LICENSES[input.licenseId]
        ? input.licenseId
        : input.institutionId
        ? 'INSTITUTION-INTERNAL'
        : 'CC-BY-4.0';
    const visibility =
      input.visibility || (input.institutionId ? 'institution_only' : 'public_marketplace');
    this.validateLicenseVisibility(licenseId, visibility, input.institutionId);

    const now = new Date().toISOString();
    const creator = this.getOrCreateCreatorProfile(actorUid, actorName);
    const chapters: MediaChapterMarker[] = (input.chapters || [])
      .slice(0, 30)
      .map((ch, idx) => ({
        id: ch.id || `ch_${Date.now()}_${idx}`,
        title: sanitizeShortText(ch.title, 100) || `Chapter ${idx + 1}`,
        startSeconds: Math.max(0, Number(ch.startSeconds) || 0),
        summary: sanitizeShortText(ch.summary, 200),
      }))
      .sort((a, b) => a.startSeconds - b.startSeconds);

    const media: PublishedMediaLesson = {
      id: `media_${input.mediaKind}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      mediaKind: input.mediaKind,
      title,
      subject: sanitizeShortText(input.subject, 80) || 'General Studies',
      description: sanitizeShortText(input.description, 1000),
      mediaUrl: safeUrl,
      durationSeconds: Math.max(15, Math.min(14400, Number(input.durationSeconds) || 180)),
      transcript: (input.transcript || '').slice(0, 30000),
      chapters,
      linkedQuizId: input.linkedQuizId ? sanitizeShortText(input.linkedQuizId, 120) : undefined,
      linkedQuizTitle: input.linkedQuizTitle
        ? sanitizeShortText(input.linkedQuizTitle, 180)
        : undefined,
      creatorUid: actorUid,
      creatorName: creator.displayName,
      institutionId: input.institutionId,
      visibility,
      status: 'draft',
      version: 1,
      licenseId,
      attributions: this.normalizeAttributions(
        input.attributions,
        creator.displayName,
        title,
        licenseId
      ),
      workflowHistory: [
        {
          fromStatus: 'none',
          toStatus: 'draft',
          action: 'created',
          actorUid,
          actorName: creator.displayName,
          timestamp: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    this.mediaLessons.set(media.id, media);
    return media;
  }

  createCollection(
    actorUid: string,
    actorName: string,
    input: {
      title: string;
      description: string;
      institutionId?: string;
      visibility?: 'public_marketplace' | 'institution_only';
      licenseId?: LicenseId;
      attributions?: Array<Partial<ContentAttributionEntry>>;
      items: CollectionResourceItem[];
    }
  ): EducationalCollectionRecord {
    const title = sanitizeShortText(input.title, 160);
    if (!title || title.length < 3) {
      throw new PublishingError(400, 'Collection title must be at least 3 characters.');
    }
    if (!input.items || input.items.length === 0) {
      throw new PublishingError(400, 'Collection must include at least 1 resource.');
    }
    if (input.institutionId) {
      this.assertInstitutionAccess(input.institutionId, actorUid, [
        'institution_admin',
        'instructor',
      ]);
    }

    const licenseId: LicenseId =
      input.licenseId && RESOURCE_LICENSES[input.licenseId]
        ? input.licenseId
        : input.institutionId
        ? 'INSTITUTION-INTERNAL'
        : 'CC-BY-4.0';
    const visibility =
      input.visibility || (input.institutionId ? 'institution_only' : 'public_marketplace');
    this.validateLicenseVisibility(licenseId, visibility, input.institutionId);

    const now = new Date().toISOString();
    const creator = this.getOrCreateCreatorProfile(actorUid, actorName);

    // Automatically aggregate attribution entries for all included items
    const itemAttributions: Array<Partial<ContentAttributionEntry>> = [
      ...(input.attributions || []),
      ...input.items.map((it) => ({
        originalAuthor: it.attributionAuthor || creator.displayName,
        originalTitle: it.title,
        licenseId: it.licenseId || licenseId,
        modifiedByCreator: false,
      })),
    ];

    const record: EducationalCollectionRecord = {
      id: `col_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      description: sanitizeShortText(input.description, 1000),
      curatorUid: actorUid,
      curatorName: creator.displayName,
      institutionId: input.institutionId,
      visibility,
      status: 'draft',
      version: 1,
      licenseId,
      attributions: this.normalizeAttributions(
        itemAttributions,
        creator.displayName,
        title,
        licenseId
      ),
      items: input.items.slice(0, 40).map((it) => ({
        itemType: it.itemType,
        itemId: sanitizeShortText(it.itemId, 128),
        title: sanitizeShortText(it.title, 180),
        licenseId: it.licenseId && RESOURCE_LICENSES[it.licenseId] ? it.licenseId : licenseId,
        attributionAuthor: sanitizeShortText(it.attributionAuthor, 100) || creator.displayName,
      })),
      workflowHistory: [
        {
          fromStatus: 'none',
          toStatus: 'draft',
          action: 'created',
          actorUid,
          actorName: creator.displayName,
          timestamp: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    this.collections.set(record.id, record);
    return record;
  }

  // ============================================================================
  // 10. Structured Publication Workflow (Draft → Review → Approved → Published → Updated / Unpublished)
  // ============================================================================

  transitionPublicationStatus(
    entityType: PublishableEntityType,
    entityId: string,
    actorUid: string,
    actorName: string,
    action: WorkflowAction,
    options?: { note?: string; actorIsModerator?: boolean }
  ):
    | CourseRecord
    | LearningPathRecord
    | PublishedMediaLesson
    | EducationalCollectionRecord {
    const map = this.getEntityMap(entityType);
    const entity = map.get(entityId);
    if (!entity) {
      throw new PublishingError(404, `${entityType} "${entityId}" not found.`);
    }

    const ownerUid = 'creatorUid' in entity ? entity.creatorUid : entity.curatorUid;
    const isOwner = ownerUid === actorUid;
    const instRole = entity.institutionId
      ? this.getInstitutionMemberRole(entity.institutionId, actorUid)
      : null;

    if (entity.institutionId && !instRole && !options?.actorIsModerator) {
      throw new PublishingError(
        403,
        'Access denied: cross-institution workflow operations are prohibited.'
      );
    }

    if (action === 'approve' || action === 'request_changes') {
      const canReview =
        Boolean(options?.actorIsModerator) ||
        instRole === 'reviewer' ||
        instRole === 'institution_admin' ||
        (!entity.institutionId && isOwner);
      if (!canReview) {
        throw new PublishingError(
          403,
          'Reviewer, Institution Admin, or Moderator permission required for review approval.'
        );
      }
    } else {
      if (!isOwner && instRole !== 'institution_admin' && !options?.actorIsModerator) {
        throw new PublishingError(
          403,
          'Only the creator owner or institution administrator can transition this item.'
        );
      }
    }

    const nextStatus = resolveWorkflowTransition(entity.status, action);
    if (nextStatus === 'published') {
      this.validateLicenseVisibility(entity.licenseId, entity.visibility, entity.institutionId);
      const spec = RESOURCE_LICENSES[entity.licenseId];
      if (spec.requiresAttribution && entity.attributions.length === 0) {
        throw new PublishingError(
          400,
          `License "${entity.licenseId}" requires at least one attribution record before publishing.`
        );
      }
    }

    const now = new Date().toISOString();
    const prevStatus = entity.status;
    entity.status = nextStatus;
    entity.updatedAt = now;
    if (nextStatus === 'published') {
      entity.publishedAt = now;
    }
    if (nextStatus === 'updated') {
      entity.version += 1;
    }
    entity.workflowHistory.push({
      fromStatus: prevStatus,
      toStatus: nextStatus,
      action,
      actorUid,
      actorName: sanitizeShortText(actorName, 80) || actorUid,
      note: options?.note ? sanitizeShortText(options.note, 250) : undefined,
      timestamp: now,
    });

    securityAudit.log({
      actorId: actorUid,
      action: `PUBLISHING_WORKFLOW_${action.toUpperCase()}`,
      targetType: entityType,
      targetId: entityId,
      severity: 'info',
    });

    return entity;
  }

  private getEntityMap(
    entityType: PublishableEntityType
  ): Map<
    string,
    CourseRecord | LearningPathRecord | PublishedMediaLesson | EducationalCollectionRecord
  > {
    if (entityType === 'course') return this.courses as any;
    if (entityType === 'learning_path') return this.learningPaths as any;
    if (entityType === 'audio_lesson' || entityType === 'video_lesson') {
      return this.mediaLessons as any;
    }
    return this.collections as any;
  }

  // ============================================================================
  // 4, 6 & 7. Public Marketplace, Licensing Remix & Attribution Preservation
  // ============================================================================

  listPublicMarketplace(filters?: {
    query?: string;
    entityType?: PublishableEntityType | 'all';
    licenseId?: LicenseId | 'all';
  }): MarketplaceFeedItem[] {
    const items: MarketplaceFeedItem[] = [];

    for (const c of this.courses.values()) {
      if (c.status === 'published' && c.visibility === 'public_marketplace') {
        const lessonCount = c.modules.reduce((acc, m) => acc + m.lessons.length, 0);
        items.push({
          entityType: 'course',
          id: c.id,
          title: c.title,
          summary: c.subtitle || c.description,
          subject: c.subject,
          creatorUid: c.creatorUid,
          creatorName: c.creatorName,
          licenseId: c.licenseId,
          allowsDerivatives: RESOURCE_LICENSES[c.licenseId].allowsDerivatives,
          attributions: c.attributions,
          publishedAt: c.publishedAt || c.updatedAt,
          version: c.version,
          itemCountLabel: `${c.modules.length} module${c.modules.length === 1 ? '' : 's'} · ${lessonCount} lessons`,
        });
      }
    }

    for (const p of this.learningPaths.values()) {
      if (p.status === 'published' && p.visibility === 'public_marketplace') {
        items.push({
          entityType: 'learning_path',
          id: p.id,
          title: p.title,
          summary: p.description,
          subject: p.subject,
          creatorUid: p.creatorUid,
          creatorName: p.creatorName,
          licenseId: p.licenseId,
          allowsDerivatives: RESOURCE_LICENSES[p.licenseId].allowsDerivatives,
          attributions: p.attributions,
          publishedAt: p.publishedAt || p.updatedAt,
          version: p.version,
          itemCountLabel: `${p.steps.length} sequenced course${p.steps.length === 1 ? '' : 's'}`,
        });
      }
    }

    for (const m of this.mediaLessons.values()) {
      if (m.status === 'published' && m.visibility === 'public_marketplace') {
        items.push({
          entityType: m.mediaKind === 'audio' ? 'audio_lesson' : 'video_lesson',
          id: m.id,
          title: m.title,
          summary: m.description,
          subject: m.subject,
          creatorUid: m.creatorUid,
          creatorName: m.creatorName,
          licenseId: m.licenseId,
          allowsDerivatives: RESOURCE_LICENSES[m.licenseId].allowsDerivatives,
          attributions: m.attributions,
          publishedAt: m.publishedAt || m.updatedAt,
          version: m.version,
          itemCountLabel: `${Math.round(m.durationSeconds / 60)} min ${m.mediaKind} · ${m.chapters.length} chapters`,
        });
      }
    }

    for (const col of this.collections.values()) {
      if (col.status === 'published' && col.visibility === 'public_marketplace') {
        items.push({
          entityType: 'collection',
          id: col.id,
          title: col.title,
          summary: col.description,
          subject: 'Curated Collection',
          creatorUid: col.curatorUid,
          creatorName: col.curatorName,
          licenseId: col.licenseId,
          allowsDerivatives: RESOURCE_LICENSES[col.licenseId].allowsDerivatives,
          attributions: col.attributions,
          publishedAt: col.publishedAt || col.updatedAt,
          version: col.version,
          itemCountLabel: `${col.items.length} curated resource${col.items.length === 1 ? '' : 's'}`,
        });
      }
    }

    const q = (filters?.query || '').trim().toLowerCase();
    return items
      .filter((it) => {
        if (filters?.entityType && filters.entityType !== 'all' && it.entityType !== filters.entityType) {
          return false;
        }
        if (filters?.licenseId && filters.licenseId !== 'all' && it.licenseId !== filters.licenseId) {
          return false;
        }
        if (q) {
          return (
            it.title.toLowerCase().includes(q) ||
            it.summary.toLowerCase().includes(q) ||
            it.subject.toLowerCase().includes(q) ||
            it.creatorName.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }

  forkCourseWithAttribution(
    sourceCourseId: string,
    actorUid: string,
    actorName: string,
    targetInstitutionId?: string
  ): CourseRecord {
    const source = this.courses.get(sourceCourseId);
    if (!source || !this.canReadResource(source, actorUid)) {
      throw new PublishingError(404, 'Source course not found or inaccessible.');
    }
    const spec = RESOURCE_LICENSES[source.licenseId];
    if (!spec.allowsDerivatives) {
      throw new PublishingError(
        403,
        `Cannot remix "${source.title}": license "${source.licenseId}" does not permit derivative copies.`
      );
    }

    // Preserve existing attribution chain plus source course attribution
    const preservedAttributions: Array<Partial<ContentAttributionEntry>> = [
      ...source.attributions,
      {
        originalAuthor: source.creatorName,
        originalTitle: source.title,
        licenseId: source.licenseId,
        modifiedByCreator: true,
        notes: `Remixed from ${source.id} (v${source.version})`,
      },
    ];

    const forkLicense: LicenseId = spec.requiresShareAlike
      ? source.licenseId
      : targetInstitutionId
      ? 'INSTITUTION-INTERNAL'
      : source.licenseId;

    return this.createCourse(actorUid, actorName, {
      title: `${source.title} (Adapted Edition)`,
      subtitle: source.subtitle,
      description: source.description,
      subject: source.subject,
      level: source.level,
      estimatedHours: source.estimatedHours,
      tags: source.tags,
      institutionId: targetInstitutionId,
      visibility: targetInstitutionId ? 'institution_only' : 'public_marketplace',
      licenseId: forkLicense,
      attributions: preservedAttributions,
      modules: source.modules.map((m) => ({
        title: m.title,
        description: m.description,
        lessons: m.lessons,
      })),
    });
  }

  toggleBookmark(uid: string, resourceId: string): string[] {
    const set = this.bookmarksByUid.get(uid) || new Set<string>();
    if (set.has(resourceId)) {
      set.delete(resourceId);
    } else {
      set.add(resourceId);
    }
    this.bookmarksByUid.set(uid, set);
    return Array.from(set);
  }

  // ============================================================================
  // 8 & 9. Course Prerequisites & Course Enrollment Management
  // ============================================================================

  evaluateCoursePrerequisites(
    course: CourseRecord,
    learnerUid: string
  ): {
    eligible: boolean;
    unmet: Array<{ courseId: string; title: string; reason: string }>;
  } {
    const reqs = course.prerequisites.requiredCourseIds || [];
    if (reqs.length === 0) {
      return { eligible: true, unmet: [] };
    }

    const unmet: Array<{ courseId: string; title: string; reason: string }> = [];
    for (const reqId of reqs) {
      const reqCourse = this.courses.get(reqId);
      const reqTitle = reqCourse?.title || reqId;
      const enrollment = this.enrollments.get(`${reqId}::${learnerUid}`);
      if (!enrollment || enrollment.status === 'withdrawn') {
        unmet.push({
          courseId: reqId,
          title: reqTitle,
          reason: `Must enroll and reach ${course.prerequisites.minPrerequisiteCompletionPct}% completion in "${reqTitle}".`,
        });
        continue;
      }
      if (enrollment.progressPct < course.prerequisites.minPrerequisiteCompletionPct) {
        unmet.push({
          courseId: reqId,
          title: reqTitle,
          reason: `Requires ${course.prerequisites.minPrerequisiteCompletionPct}% completion (currently ${enrollment.progressPct}%).`,
        });
        continue;
      }
      if (course.prerequisites.requiredMinQuizScorePct > 0) {
        const scores = Object.values(enrollment.quizScoresByLesson);
        const avg =
          scores.length > 0
            ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
            : 0;
        if (avg < course.prerequisites.requiredMinQuizScorePct) {
          unmet.push({
            courseId: reqId,
            title: reqTitle,
            reason: `Requires ≥${course.prerequisites.requiredMinQuizScorePct}% prerequisite quiz average (currently ${avg}%).`,
          });
        }
      }
    }

    return {
      eligible: unmet.length === 0,
      unmet,
    };
  }

  enrollInCourse(
    courseId: string,
    learnerUid: string,
    learnerName: string,
    options?: { waivePrerequisitesByAdminUid?: string }
  ): CourseEnrollment {
    const course = this.courses.get(courseId);
    if (!course) {
      throw new PublishingError(404, 'Course not found.');
    }

    // Institution isolation check: external learners cannot enroll in private institution courses
    if (course.institutionId) {
      this.assertInstitutionAccess(course.institutionId, learnerUid);
    }

    if (course.status !== 'published' && course.status !== 'updated' && course.creatorUid !== learnerUid) {
      throw new PublishingError(
        403,
        `Course "${course.title}" is currently "${course.status}" and not open for enrollment.`
      );
    }

    const key = `${courseId}::${learnerUid}`;
    const existing = this.enrollments.get(key);
    if (existing && existing.status !== 'withdrawn') {
      return existing;
    }

    // Prerequisite check
    if (course.prerequisites.enforceStrictSequence) {
      const canWaive =
        options?.waivePrerequisitesByAdminUid &&
        course.institutionId &&
        this.getInstitutionMemberRole(
          course.institutionId,
          options.waivePrerequisitesByAdminUid
        ) === 'institution_admin';
      if (!canWaive) {
        const prereqEval = this.evaluateCoursePrerequisites(course, learnerUid);
        if (!prereqEval.eligible) {
          throw new PublishingError(
            403,
            `Course prerequisites unmet: ${prereqEval.unmet.map((u) => u.reason).join(' ')}`
          );
        }
      }
    }

    const now = new Date().toISOString();
    const enrollment: CourseEnrollment = {
      id: `enr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      courseId,
      learnerUid,
      learnerName: sanitizeShortText(learnerName, 80) || 'Learner',
      institutionId: course.institutionId,
      status: 'active',
      completedLessonIds: [],
      progressPct: 0,
      quizScoresByLesson: {},
      enrolledAt: now,
    };

    this.enrollments.set(key, enrollment);
    course.enrolledCount += 1;
    return enrollment;
  }

  completeLesson(
    courseId: string,
    learnerUid: string,
    lessonId: string,
    quizScorePct?: number
  ): CourseEnrollment {
    const course = this.courses.get(courseId);
    if (!course) throw new PublishingError(404, 'Course not found.');

    const key = `${courseId}::${learnerUid}`;
    const enrollment = this.enrollments.get(key);
    if (!enrollment || enrollment.status === 'withdrawn') {
      throw new PublishingError(403, 'You must enroll in this course before recording lesson progress.');
    }

    const allLessons = course.modules.flatMap((m) => m.lessons);
    if (!allLessons.some((l) => l.id === lessonId)) {
      throw new PublishingError(404, 'Lesson not found in course.');
    }

    if (!enrollment.completedLessonIds.includes(lessonId)) {
      enrollment.completedLessonIds.push(lessonId);
    }
    if (typeof quizScorePct === 'number' && Number.isFinite(quizScorePct)) {
      enrollment.quizScoresByLesson[lessonId] = Math.max(0, Math.min(100, Math.round(quizScorePct)));
    }

    const totalLessons = Math.max(1, allLessons.length);
    enrollment.progressPct = Math.round((enrollment.completedLessonIds.length / totalLessons) * 100);
    if (enrollment.progressPct >= 100) {
      enrollment.status = 'completed';
      enrollment.completedAt = new Date().toISOString();
    }

    return enrollment;
  }

  getCourseRoster(courseId: string, actorUid: string): CourseEnrollment[] {
    const course = this.courses.get(courseId);
    if (!course) throw new PublishingError(404, 'Course not found.');
    this.assertCanModifyResource(course, actorUid);
    return Array.from(this.enrollments.values()).filter((e) => e.courseId === courseId);
  }

  // ============================================================================
  // Moderation & Reporting Capabilities
  // ============================================================================

  submitModerationReport(
    reporterUid: string,
    input: {
      entityType: PublishableEntityType;
      entityId: string;
      reason: ModerationReportReason;
      details: string;
    }
  ): ModerationReport {
    const map = this.getEntityMap(input.entityType);
    const entity = map.get(input.entityId);
    if (!entity) throw new PublishingError(404, 'Reported resource not found.');

    const report: ModerationReport = {
      id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      entityType: input.entityType,
      entityId: input.entityId,
      entityTitle: entity.title,
      reporterUid,
      reason: input.reason,
      details: sanitizeShortText(input.details, 600),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    this.moderationReports.set(report.id, report);
    securityAudit.log({
      actorId: reporterUid,
      action: 'MARKETPLACE_RESOURCE_REPORTED',
      targetType: input.entityType,
      targetId: input.entityId,
      severity: 'warn',
    });
    return report;
  }

  resolveModerationReport(
    reportId: string,
    moderatorUid: string,
    decision: 'dismiss' | 'request_changes' | 'takedown',
    resolutionNote: string,
    hasPlatformModeratorAuthority: boolean
  ): ModerationReport {
    const report = this.moderationReports.get(reportId);
    if (!report) throw new PublishingError(404, 'Moderation report not found.');

    const map = this.getEntityMap(report.entityType);
    const entity = map.get(report.entityId);

    const instRole =
      entity?.institutionId
        ? this.getInstitutionMemberRole(entity.institutionId, moderatorUid)
        : null;
    const authorized =
      hasPlatformModeratorAuthority ||
      instRole === 'institution_admin' ||
      instRole === 'reviewer';

    if (!authorized) {
      throw new PublishingError(403, 'Moderator or reviewer authority required to resolve reports.');
    }

    const now = new Date().toISOString();
    report.moderatorUid = moderatorUid;
    report.resolutionNote = sanitizeShortText(resolutionNote, 300);
    report.resolvedAt = now;

    if (decision === 'dismiss') {
      report.status = 'dismissed';
    } else if (decision === 'request_changes') {
      report.status = 'changes_requested';
      if (entity && (entity.status === 'published' || entity.status === 'updated')) {
        entity.status = 'unpublished';
        entity.updatedAt = now;
        entity.workflowHistory.push({
          fromStatus: 'published',
          toStatus: 'unpublished',
          action: 'unpublish',
          actorUid: moderatorUid,
          actorName: 'Moderator',
          note: `Moderation changes requested: ${report.resolutionNote}`,
          timestamp: now,
        });
      }
    } else {
      report.status = 'takedown_unpublished';
      if (entity && entity.status !== 'unpublished') {
        const prev = entity.status;
        entity.status = 'unpublished';
        entity.updatedAt = now;
        entity.workflowHistory.push({
          fromStatus: prev,
          toStatus: 'unpublished',
          action: 'unpublish',
          actorUid: moderatorUid,
          actorName: 'Moderator',
          note: `Moderation takedown: ${report.resolutionNote}`,
          timestamp: now,
        });
      }
    }

    securityAudit.log({
      actorId: moderatorUid,
      action: `MODERATION_REPORT_${decision.toUpperCase()}`,
      targetType: report.entityType,
      targetId: report.entityId,
      severity: decision === 'takedown' ? 'critical' : 'info',
    });

    return report;
  }

  // ============================================================================
  // Workspace Snapshot Projection (Strictly Tenant-Filtered)
  // ============================================================================

  getWorkspaceSnapshot(actorUid: string, actorName = 'Scholar Creator'): PublishingWorkspaceState {
    const creatorProfile = this.getOrCreateCreatorProfile(actorUid, actorName);
    const institutions = Array.from(this.institutions.values()).filter((inst) =>
      inst.members.some((m) => m.uid === actorUid)
    );
    const accessibleInstIds = new Set(institutions.map((i) => i.id));

    const courses = Array.from(this.courses.values()).filter(
      (c) =>
        c.creatorUid === actorUid ||
        (c.institutionId ? accessibleInstIds.has(c.institutionId) : false)
    );
    const learningPaths = Array.from(this.learningPaths.values()).filter(
      (p) =>
        p.creatorUid === actorUid ||
        (p.institutionId ? accessibleInstIds.has(p.institutionId) : false)
    );
    const mediaLessons = Array.from(this.mediaLessons.values()).filter(
      (m) =>
        m.creatorUid === actorUid ||
        (m.institutionId ? accessibleInstIds.has(m.institutionId) : false)
    );
    const collections = Array.from(this.collections.values()).filter(
      (col) =>
        col.curatorUid === actorUid ||
        (col.institutionId ? accessibleInstIds.has(col.institutionId) : false)
    );
    const enrollments = Array.from(this.enrollments.values()).filter(
      (e) => e.learnerUid === actorUid
    );

    const moderationReports = Array.from(this.moderationReports.values()).filter((rep) => {
      if (rep.reporterUid === actorUid) return true;
      const entity = this.getEntityMap(rep.entityType).get(rep.entityId);
      if (!entity) return false;
      if (entity.institutionId) {
        const role = this.getInstitutionMemberRole(entity.institutionId, actorUid);
        return role === 'institution_admin' || role === 'reviewer';
      }
      const ownerUid = 'creatorUid' in entity ? entity.creatorUid : entity.curatorUid;
      return ownerUid === actorUid;
    });

    return {
      version: 1,
      creatorProfile,
      courses,
      learningPaths,
      mediaLessons,
      collections,
      enrollments,
      institutions,
      marketplace: this.listPublicMarketplace(),
      bookmarkedResourceIds: Array.from(this.bookmarksByUid.get(actorUid) || []),
      moderationReports,
      updatedAt: new Date().toISOString(),
    };
  }

  getReadableCourse(courseId: string, actorUid: string): CourseRecord {
    const course = this.courses.get(courseId);
    if (!course || !this.canReadResource(course, actorUid)) {
      throw new PublishingError(404, 'Course not found or access denied.');
    }
    return course;
  }

  getCreatorPortfolio(
    creatorUid: string
  ): {
    profile: CreatorProfile;
    publishedCourses: CourseRecord[];
    publishedPaths: LearningPathRecord[];
    publishedMedia: PublishedMediaLesson[];
    publishedCollections: EducationalCollectionRecord[];
  } {
    const profile = this.creatorProfiles.get(creatorUid);
    if (!profile) {
      throw new PublishingError(404, 'Creator profile not found.');
    }
    return {
      profile,
      publishedCourses: Array.from(this.courses.values()).filter(
        (c) =>
          c.creatorUid === creatorUid &&
          c.status === 'published' &&
          c.visibility === 'public_marketplace'
      ),
      publishedPaths: Array.from(this.learningPaths.values()).filter(
        (p) =>
          p.creatorUid === creatorUid &&
          p.status === 'published' &&
          p.visibility === 'public_marketplace'
      ),
      publishedMedia: Array.from(this.mediaLessons.values()).filter(
        (m) =>
          m.creatorUid === creatorUid &&
          m.status === 'published' &&
          m.visibility === 'public_marketplace'
      ),
      publishedCollections: Array.from(this.collections.values()).filter(
        (col) =>
          col.curatorUid === creatorUid &&
          col.status === 'published' &&
          col.visibility === 'public_marketplace'
      ),
    };
  }

  // ============================================================================
  // Phase 11 Administrative Bridges (Strictly Protected by Admin RBAC in Routes)
  // ============================================================================

  listAllInstitutionsForAdmin(): InstitutionWorkspace[] {
    return Array.from(this.institutions.values());
  }

  listAllModerationReportsForAdmin(): ModerationReport[] {
    return Array.from(this.moderationReports.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }

  listAllResourcesForAdmin(): Array<{
    entityType: PublishableEntityType;
    id: string;
    title: string;
    subject: string;
    creatorUid: string;
    creatorName: string;
    institutionId?: string;
    visibility: string;
    licenseId: LicenseId;
    status: PublicationStatus;
    attributionsCount: number;
    updatedAt: string;
  }> {
    const out: Array<{
      entityType: PublishableEntityType;
      id: string;
      title: string;
      subject: string;
      creatorUid: string;
      creatorName: string;
      institutionId?: string;
      visibility: string;
      licenseId: LicenseId;
      status: PublicationStatus;
      attributionsCount: number;
      updatedAt: string;
    }> = [];

    for (const c of this.courses.values()) {
      out.push({
        entityType: 'course',
        id: c.id,
        title: c.title,
        subject: c.subject,
        creatorUid: c.creatorUid,
        creatorName: c.creatorName,
        institutionId: c.institutionId,
        visibility: c.visibility,
        licenseId: c.licenseId,
        status: c.status,
        attributionsCount: c.attributions.length,
        updatedAt: c.updatedAt,
      });
    }
    for (const p of this.learningPaths.values()) {
      out.push({
        entityType: 'learning_path',
        id: p.id,
        title: p.title,
        subject: p.subject,
        creatorUid: p.creatorUid,
        creatorName: p.creatorName,
        institutionId: p.institutionId,
        visibility: p.visibility,
        licenseId: p.licenseId,
        status: p.status,
        attributionsCount: p.attributions.length,
        updatedAt: p.updatedAt,
      });
    }
    for (const m of this.mediaLessons.values()) {
      out.push({
        entityType: m.mediaKind === 'audio' ? 'audio_lesson' : 'video_lesson',
        id: m.id,
        title: m.title,
        subject: m.subject,
        creatorUid: m.creatorUid,
        creatorName: m.creatorName,
        institutionId: m.institutionId,
        visibility: m.visibility,
        licenseId: m.licenseId,
        status: m.status,
        attributionsCount: m.attributions.length,
        updatedAt: m.updatedAt,
      });
    }
    for (const col of this.collections.values()) {
      out.push({
        entityType: 'collection',
        id: col.id,
        title: col.title,
        subject: 'Collection',
        creatorUid: col.curatorUid,
        creatorName: col.curatorName,
        institutionId: col.institutionId,
        visibility: col.visibility,
        licenseId: col.licenseId,
        status: col.status,
        attributionsCount: col.attributions.length,
        updatedAt: col.updatedAt,
      });
    }

    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  adminSetResourcePublicationStatus(
    entityType: PublishableEntityType,
    entityId: string,
    targetStatus: 'published' | 'unpublished',
    actorUid: string,
    actorLabel: string,
    note: string
  ): boolean {
    const map = this.getEntityMap(entityType);
    const entity = map.get(entityId);
    if (!entity) return false;
    const prev = entity.status;
    if (prev === targetStatus) return true;
    const now = new Date().toISOString();
    entity.status = targetStatus;
    entity.updatedAt = now;
    if (targetStatus === 'published' && !entity.publishedAt) {
      entity.publishedAt = now;
    }
    entity.workflowHistory.push({
      fromStatus: prev,
      toStatus: targetStatus,
      action: targetStatus === 'published' ? 'publish' : 'unpublish',
      actorUid,
      actorName: sanitizeShortText(actorLabel, 80) || 'Platform Moderator',
      note: sanitizeShortText(note, 240),
      timestamp: now,
    });
    return true;
  }

  adminAddInstitutionMember(
    institutionId: string,
    member: { uid: string; displayName: string; role: InstitutionRole }
  ): InstitutionWorkspace {
    const inst = this.institutions.get(institutionId);
    if (!inst) {
      throw new PublishingError(404, 'Institution workspace not found.');
    }
    const targetUid = member.uid.trim();
    if (!targetUid) throw new PublishingError(400, 'Member UID is required.');
    const now = new Date().toISOString();
    const idx = inst.members.findIndex((m) => m.uid === targetUid);
    const entry: InstitutionMember = {
      uid: targetUid,
      displayName: sanitizeShortText(member.displayName, 80) || targetUid,
      role: member.role,
      joinedAt: idx >= 0 ? inst.members[idx].joinedAt : now,
    };
    if (idx >= 0) inst.members[idx] = entry;
    else inst.members.push(entry);
    inst.updatedAt = now;
    return inst;
  }
}

export const publishingEngine = new PublishingEngine(true);
