/** Creative Studio DTOs shared by the Hono API, typed mobile client and Next.js admin console. */
import type {
  AnnualRecapTemplateConfig, CameraMovementKey, CollageLayoutDef, CompositionRules, CoverDesignSpec, CreativeCanvas, CreativeDocument, CreativeDocumentKind,
  CreativeElement, CreativeExportPlan, CreativeExportSettings, CreativeLayer, CreativePage, CreativeSourceRef, CreativeTemplateCategory, CreativeTemplateDef,
  CreativeTemplateRef, DesignStyle, FilmAspectRatio, FilmAudioTrack, FilmExportPlan, FilmExportRequest, FilmRenderJob, FilmResolution, FilmScene, FilmTemplateDef,
  FilmTimeline, FilmTimelineItem, FilmTrack, FilmTransitionKey, GeneratedLayout, GiftArchetypeDef, GiftTemplateConfig, LayoutSlot, LayoutTextSlot, MagicStyle,
  PrintGeometry, PrintSpec, PrintValidationResult, RevisionSnapshot, SnapshotReason, CreativeMutationEnvelope, TemplateAnimationDef, TemplateDimension,
  TemplateEngineDef, TemplateLicensingDef, TemplatePreviewDef, TemplateTypo, CardCategoryKey, InvitationEventType,
} from '@noor-together/creative';

export type {
  AnnualRecapTemplateConfig, CameraMovementKey, CollageLayoutDef, CompositionRules, CoverDesignSpec, CreativeCanvas, CreativeDocument, CreativeDocumentKind,
  CreativeElement, CreativeExportPlan, CreativeExportSettings, CreativeLayer, CreativePage, CreativeSourceRef, CreativeTemplateCategory, CreativeTemplateDef,
  CreativeTemplateRef, DesignStyle, FilmAspectRatio, FilmAudioTrack, FilmExportPlan, FilmExportRequest, FilmRenderJob, FilmResolution, FilmScene, FilmTemplateDef,
  FilmTimeline, FilmTimelineItem, FilmTrack, FilmTransitionKey, GeneratedLayout, GiftArchetypeDef, GiftTemplateConfig, LayoutSlot, LayoutTextSlot, MagicStyle,
  PrintGeometry, PrintSpec, PrintValidationResult, RevisionSnapshot, SnapshotReason, CreativeMutationEnvelope, TemplateAnimationDef, TemplateDimension,
  TemplateEngineDef, TemplateLicensingDef, TemplatePreviewDef, TemplateTypo, CardCategoryKey, InvitationEventType,
};

export type CreativeProjectStatus = 'draft' | 'active' | 'completed' | 'archived' | 'deleted';
export type CreativeProjectVisibility = 'private' | 'shared';
export type CreativeProjectSort = 'recent' | 'created' | 'title' | 'favorites';

export interface CreativeFolderDto {
  id: string;
  name: string;
  color: string;
  visibility: CreativeProjectVisibility;
  position: number;
  projectCount: number;
  createdAt: number;
  updatedAt: number;
  mine: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export interface CreativeProjectMemberDto {
  userId: string;
  role: 'owner' | 'editor' | 'viewer';
  createdAt: number;
}

export interface CreativeExportJobDto {
  id: string;
  projectId: string | null;
  requestedBy: string | null;
  kind: 'collage' | 'card' | 'invitation' | 'scrapbook_page' | 'scrapbook_book' | 'print_project' | 'film' | 'gift' | 'manifest';
  format: 'png' | 'jpeg' | 'pdf' | 'json' | 'mp4';
  resolution: string | null;
  options: Record<string, unknown>;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  stage: string | null;
  resultMediaId: string | null;
  resultPayload: Record<string, unknown> | null;
  error: string | null;
  createdAt: number;
  updatedAt: number;
  startedAt: number | null;
  completedAt: number | null;
}

export interface CreativeExportDto {
  id: string;
  jobId: string | null;
  filmJobId: string | null;
  projectId: string | null;
  title: string;
  format: 'png' | 'jpeg' | 'pdf' | 'json' | 'mp4';
  mime: string | null;
  bytes: number;
  pageCount: number;
  width: number | null;
  height: number | null;
  checksum: string | null;
  mediaId: string | null;
  sourceFingerprint: string | null;
  retentionUntil: number | null;
  createdAt: number;
}

export interface CreativeProjectSummaryDto {
  id: string;
  title: string;
  description: string | null;
  kind: CreativeDocumentKind;
  category: string | null;
  status: CreativeProjectStatus;
  visibility: CreativeProjectVisibility;
  isFavorite: boolean;
  folderId: string | null;
  templateKey: string | null;
  templateVersion: number | null;
  sourceType: CreativeSourceRef['type'] | null;
  sourceId: string | null;
  coverMediaId: string | null;
  pageCount: number;
  version: number;
  ownerId: string;
  lastEditedBy: string | null;
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
  archivedAt: number | null;
  deletedAt: number | null;
  mine: boolean;
  canEdit: boolean;
  canDelete: boolean;
  exportStatus: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled' | null;
  latestExport: CreativeExportDto | null;
  documentFingerprint?: string | null;
}

export interface CreativePageDto {
  id: string;
  projectId: string;
  documentId: string;
  index: number;
  name: string;
  page: CreativePage;
  version: number;
  templateKey: string | null;
  previewMediaId: string | null;
  updatedBy: string | null;
  updatedAt: number;
  lockedBy: string | null;
  lockExpiresAt: number | null;
}

export interface CreativeCommentDto {
  id: string;
  projectId: string;
  pageId: string | null;
  authorId: string | null;
  body: string;
  createdAt: number;
  resolvedAt: number | null;
  mine: boolean;
}

export interface CreativeProjectDetailDto extends CreativeProjectSummaryDto {
  document: CreativeDocument | null;
  documentId: string | null;
  documentVersion: number;
  documentFingerprint: string | null;
  pages: CreativePageDto[];
  members: CreativeProjectMemberDto[];
  comments: CreativeCommentDto[];
  latestVersion: CreativeVersionDto | null;
}

export interface CreativePageVersionDto {
  id: string;
  pageId: string | null;
  version: number;
  fingerprint: string;
  kind: 'autosave' | 'manual' | 'restore' | 'duplicate' | 'pre_restore';
  note: string | null;
  document: CreativePage | CreativeDocument;
  stats: { pages?: number; layers?: number; bytes?: number };
  createdBy: string | null;
  createdAt: number;
}

export interface CreativeVersionDto {
  id: string;
  projectId: string;
  documentId: string;
  pageId: string | null;
  scope: 'document' | 'page';
  version: number;
  fingerprint: string;
  kind: 'autosave' | 'manual' | 'restore' | 'duplicate' | 'pre_restore';
  note: string | null;
  createdBy: string | null;
  createdAt: number;
  stats: { pages?: number; layers?: number; bytes?: number };
}

export interface CreativeVersionDetailDto extends CreativeVersionDto {
  document: CreativeDocument | CreativePage;
}

export interface CreativeEditSessionDto {
  id: string;
  pageId: string;
  documentId: string;
  projectId: string;
  userId: string;
  baseVersion: number;
  acquiredAt: number;
  expiresAt: number;
}

export interface CreativeProjectListDto {
  items: CreativeProjectSummaryDto[];
  nextCursor: string | null;
  total: number;
}

export interface CreativeTemplateDto extends CreativeTemplateDef {
  favorited: boolean;
  /** Runtime document is never embedded in list metadata; use /creative/templates/:key/instantiate or project create. */
}

export interface CreativeTemplateListDto {
  items: CreativeTemplateDto[];
  nextCursor: string | null;
  total: number;
  categories: Record<string, number>;
}

export interface CreativeAssetDto {
  id: string;
  kind: string;
  key: string;
  name: string;
  collection: string;
  description: string;
  data: Record<string, unknown>;
  tags: string[];
  premium: boolean;
  status: string;
  position: number;
  version: number;
  provenance: string;
  license: string;
  favorited: boolean;
  collectionKeys: string[];
}

export interface CreativeAssetCollectionDto {
  id: string;
  key: string;
  name: string;
  description: string;
  coverAssetId: string | null;
  seasonal: boolean;
  status?: string;
  position: number;
  assetCount: number;
}

export interface CreativeProjectInstantiateDto {
  template: CreativeTemplateDto;
  document: CreativeDocument | null;
  filmTemplateKey: string | null;
  giftConfig: GiftTemplateConfig | null;
  annualConfig: AnnualRecapTemplateConfig | null;
}

/* Film projects */

export interface FilmProjectSummaryDto {
  id: string;
  title: string;
  description: string | null;
  templateKey: string;
  templateVersion: number;
  category: string | null;
  aspectRatio: FilmAspectRatio;
  resolution: FilmResolution;
  fps: number;
  durationMs: number;
  sceneCount: number;
  status: 'draft' | 'ready' | 'exporting' | 'exported' | 'archived';
  visibility: CreativeProjectVisibility;
  ownerId: string;
  creativeProjectId: string | null;
  version: number;
  isFavorite?: boolean;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  mine: boolean;
  canEdit: boolean;
  canDelete: boolean;
  latestRenderJob: FilmRenderJobDto | null;
}

export interface FilmProjectDetailDto extends FilmProjectSummaryDto {
  timeline: FilmTimeline;
  theme: FilmTimeline['theme'];
  rules: CompositionRules;
  audioSettings: FilmTimeline['audioSettings'];
  metadata: FilmTimeline['metadata'];
  sourceMemoryIds: string[];
  renderJobs?: FilmRenderJobDto[];
}

export interface FilmRenderJobDto {
  id: string;
  coupleId: string;
  filmId: string;
  requestedBy: string | null;
  format: 'mp4' | 'json';
  resolution: FilmResolution;
  fps: number;
  deviceTier: 'low' | 'mid' | 'high';
  status: FilmRenderJob['status'];
  progress: number;
  stage: string | null;
  request: FilmExportRequest;
  plan: FilmExportPlan;
  resultMediaId: string | null;
  resultBytes: number | null;
  error: string | null;
  attempts: number;
  startedAt: number | null;
  completedAt: number | null;
  cancelledAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface FilmViewingSessionDto {
  id: string;
  coupleId: string;
  filmId: string;
  filmTitle: string;
  filmDurationMs: number;
  hostUserId: string;
  status: 'waiting' | 'ready' | 'playing' | 'paused' | 'reconnecting' | 'ended';
  positionMs: number;
  playing: boolean;
  playbackRate: number;
  hostHeartbeatAt: number;
  participantIds: string[];
  reactions: Array<{ userId: string; kind: 'heart' | 'smile' | 'tear' | 'surprise'; atMs: number }>;
  savedExperienceMemoryId: string | null;
  createdAt: number;
  updatedAt: number;
  endedAt: number | null;
  serverTime: number;
}

export interface FilmAudioAssetDto {
  id: string;
  kind: FilmAudioTrack['kind'];
  mediaId: string | null;
  memoryId: string | null;
  label: string;
  durationMs: number | null;
  license: string | null;
  licenseNotes: string | null;
  isMusic: boolean;
  consentNote: string | null;
  createdAt: number;
}

/* Print Studio */

export interface PrintProjectDto {
  id: string;
  title: string;
  creativeProjectId: string | null;
  pageSizeKey: string;
  widthMm: number;
  heightMm: number;
  orientation: 'portrait' | 'landscape';
  marginMm: number;
  bleedMm: number;
  safeAreaMm: number;
  dpi: number;
  paperType: 'matte' | 'gloss' | 'linen' | 'cotton';
  pageCount: number;
  spec: PrintSpec;
  geometry: PrintGeometry;
  validation: PrintValidationResult | null;
  status: 'draft' | 'ready' | 'exporting' | 'exported' | 'archived';
  visibility: CreativeProjectVisibility;
  version: number;
  lastExportId: string | null;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  mine: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

/* Gifts */

export interface GiftItemDto {
  id: string;
  kind: 'photo' | 'letter' | 'voice' | 'memory' | 'dua_letter' | 'postcard';
  mediaId: string | null;
  voiceMediaId: string | null;
  memoryId: string | null;
  title: string | null;
  note: string | null;
}

export interface DigitalGiftDto {
  id: string;
  archetypeKey: string;
  templateKey: string | null;
  templateVersion: number | null;
  status: 'draft' | 'scheduled' | 'sent' | 'opened' | 'cancelled';
  senderId: string;
  recipientId: string | null;
  deliverAt: number | null;
  timezone: string;
  createdAt: number;
  updatedAt: number;
  mine: boolean;
  isSender: boolean;
  canEdit: boolean;
  sealed: boolean;
  /** Content fields are null/omitted until the gift is delivered to the recipient (or for the sender's own draft). */
  title: string | null;
  message: string | null;
  items: GiftItemDto[] | null;
  itemCount: number | null;
  sentAt: number | null;
  openedAt: number | null;
  cancelledAt: number | null;
  scheduledDelivery: ScheduledGiftDeliveryDto | null;
}

export interface ScheduledGiftDeliveryDto {
  id: string;
  giftId: string;
  deliverAt: number;
  timezone: string;
  status: 'queued' | 'processing' | 'delivered' | 'cancelled' | 'failed';
  attempts: number;
  lastError: string | null;
  createdAt: number;
  updatedAt: number;
  deliveredAt: number | null;
}

/* Admin */

export interface CreativeAdminOverviewDto {
  templates: Record<string, { total: number; published: number; draft: number; archived: number }>;
  templateTotal: number;
  assetCount: number;
  collections: number;
  projects: Record<string, number>;
  filmProjects: Record<string, number>;
  exports: Record<string, number>;
  filmRenderJobs: Record<string, number>;
  privacy: string;
}

export interface CreativeAdminTemplateDetailDto extends CreativeTemplateDto {
  versions: Array<{ id: string; version: number; note: string | null; createdBy: string | null; createdAt: number }>;
  assets: Array<{ id: string; assetKey: string; assetId: string | null; kind: string; role: string; position: number }>;
}

export interface CreativeAdminVersionDto {
  id: string;
  templateKey: string;
  version: number;
  note: string | null;
  createdBy: string | null;
  createdAt: number;
  snapshot: CreativeTemplateDef;
}
