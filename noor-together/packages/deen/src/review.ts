/**
 * Religious content publication workflow.
 *
 * Statuses: draft → source verification → religious / editorial review → approved → published.
 * A correction can be required at any time and withdraws the item. Publication is a server-side
 * invariant: an item that has not passed the approval level its content type requires is never
 * returned by public catalogue endpoints, regardless of what a client sends.
 */

export const WORKFLOW_STATUSES = [
  'draft',
  'source_verification_pending',
  'source_verified',
  'religious_review_pending',
  'editorial_review_pending',
  'approved',
  'published',
  'correction_required',
  'archived',
] as const;
export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];

export const CONTENT_TYPES = [
  'quran_text',
  'quran_translation',
  'dua',
  'dhikr',
  'daily_knowledge',
  'reflection',
  'occasion',
  'marriage_lesson',
  'collection',
  'activity',
  'ramadan_content',
  'eid_content',
  'pilgrimage_guide',
  'zakat_education',
  'charity_guidance',
  'audio',
  'artwork',
  'app_guidance',
] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

/** The highest review actually performed on a version. Never claim a higher level than occurred. */
export const APPROVAL_KINDS = ['source_integrity', 'source_verification', 'editorial', 'scholarly'] as const;
export type ApprovalKind = (typeof APPROVAL_KINDS)[number];

const RANK: Record<ApprovalKind, number> = { source_integrity: 1, source_verification: 2, editorial: 2, scholarly: 3 };

/**
 * Minimum approval needed before a content type can be published.
 * `quran_text` and `quran_translation` require integrity verification of the exact licensed source.
 * Fiqh-sensitive material (marriage rulings, zakat, pilgrimage ritual instructions, tafsir) requires
 * qualified scholarly approval; it stays unpublished without one.
 */
export const REQUIRED_APPROVAL: Record<ContentType, ApprovalKind> = {
  quran_text: 'source_integrity',
  quran_translation: 'source_integrity',
  dua: 'source_verification',
  dhikr: 'source_verification',
  daily_knowledge: 'source_verification',
  reflection: 'editorial',
  occasion: 'source_verification',
  marriage_lesson: 'scholarly',
  collection: 'editorial',
  activity: 'source_verification',
  ramadan_content: 'scholarly',
  eid_content: 'scholarly',
  pilgrimage_guide: 'scholarly',
  zakat_education: 'scholarly',
  charity_guidance: 'editorial',
  audio: 'source_integrity',
  artwork: 'editorial',
  app_guidance: 'editorial',
};

/** Whether scholarly review is still required in addition to being publishable. */
export const SCHOLARLY_REQUIRED: readonly ContentType[] = [
  'marriage_lesson', 'pilgrimage_guide', 'zakat_education', 'ramadan_content', 'eid_content',
];

export interface PublishableInput {
  contentType: ContentType;
  workflowStatus: WorkflowStatus;
  approvalKind: ApprovalKind | null;
  sourceId: string | null;
  hasCitationOrBody: boolean;
  correctionRequired?: boolean;
}

export type PublishCheck = { ok: true } | { ok: false; reason: string };

/** Server-side gate used before any content is returned to a client. */
export function canPublish(input: PublishableInput): PublishCheck {
  if (input.correctionRequired) return { ok: false, reason: 'correction_required' };
  if (input.workflowStatus !== 'published') return { ok: false, reason: 'not_published' };
  if (!input.sourceId) return { ok: false, reason: 'source_required' };
  if (!input.hasCitationOrBody) return { ok: false, reason: 'empty_content' };
  const required = REQUIRED_APPROVAL[input.contentType];
  // Quran text and translations require exact source-integrity verification, never a lower or editorial approval.
  if (required === 'source_integrity' && input.approvalKind !== 'source_integrity') return { ok: false, reason: 'requires_source_integrity' };
  if (!input.approvalKind || RANK[input.approvalKind] < RANK[required]) return { ok: false, reason: `requires_${required}` };
  return { ok: true };
}

/** Allowed workflow transitions. Editor actions are audited separately by the API layer. */
export const TRANSITIONS: Record<WorkflowStatus, readonly WorkflowStatus[]> = {
  draft: ['source_verification_pending', 'archived'],
  source_verification_pending: ['source_verified', 'correction_required', 'draft', 'archived'],
  source_verified: ['religious_review_pending', 'editorial_review_pending', 'approved', 'correction_required', 'archived'],
  religious_review_pending: ['approved', 'correction_required', 'archived', 'source_verified'],
  editorial_review_pending: ['approved', 'correction_required', 'archived', 'source_verified'],
  approved: ['published', 'correction_required', 'archived'],
  published: ['correction_required', 'archived', 'approved'],
  correction_required: ['source_verification_pending', 'religious_review_pending', 'editorial_review_pending', 'archived'],
  archived: ['draft'],
};

export function nextStatus(current: WorkflowStatus, action: 'verify_source' | 'submit_review' | 'approve' | 'publish' | 'require_correction' | 'archive' | 'reopen', approvalKind?: ApprovalKind): WorkflowStatus {
  switch (action) {
    case 'verify_source':
      return current === 'source_verification_pending' ? 'source_verified' : current;
    case 'submit_review':
      return current === 'source_verified' || current === 'draft' ? 'religious_review_pending' : current;
    case 'approve':
      return current === 'approved' || current === 'published' || current === 'source_verified' || current === 'religious_review_pending' || current === 'editorial_review_pending' ? 'approved' : current;
    case 'publish': {
      if (current !== 'approved' && current !== 'published') return current;
      if (approvalKind && RANK[approvalKind] < RANK.source_verification) return current;
      return 'published';
    }
    case 'require_correction':
      return 'correction_required';
    case 'archive':
      return 'archived';
    case 'reopen':
      return 'draft';
    default:
      return current;
  }
}

export const isPublishedWorkflow = (status: string): boolean => status === 'published';
export const requiresScholarlyReview = (contentType: ContentType): boolean => SCHOLARLY_REQUIRED.includes(contentType);
