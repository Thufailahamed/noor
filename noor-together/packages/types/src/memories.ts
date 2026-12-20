/** Our Memories DTOs shared by API, mobile and admin. */

export type MemoryVisibility = 'private' | 'shared';
export type MemoryStatus = 'draft' | 'active' | 'archived';
export type MemoryMediaKind = 'image' | 'video' | 'audio';
export type StoredMediaStatus = 'pending' | 'uploading' | 'processing' | 'available' | 'failed' | 'archived' | 'pending_deletion' | 'deleted';

export interface MediaVariantDto {
  kind: 'original' | 'thumbnail' | 'gallery' | 'fullscreen' | 'preview' | 'export';
  mime: string;
  bytes: number;
  width: number | null;
  height: number | null;
}

export interface MediaAssetDto {
  id: string;
  kind: MemoryMediaKind | 'export';
  mime: string;
  bytes: number;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  takenAt: number | null;
  originalName: string | null;
  status: StoredMediaStatus;
  ownerId: string;
  visibility: 'private' | 'couple';
  favorite: boolean;
  metadataRemoved: boolean;
  createdAt: number;
  deletedAt?: number | null;
  variants?: MediaVariantDto[];
}

export interface MemoryLocationDto {
  label: string | null;
  city: string | null;
  country: string | null;
  precision: 'none' | 'approximate' | 'city' | 'country';
  latitude: number | null;
  longitude: number | null;
}

export interface MemoryMediaDto {
  id: string;
  role: 'gallery' | 'voice' | 'video' | 'cover';
  kind: MemoryMediaKind;
  mime: string;
  bytes: number;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  takenAt: number | null;
  caption: string | null;
  altText: string | null;
  position: number;
  favorite: boolean;
  createdAt: number;
}

export interface MemoryDto {
  id: string;
  coupleId: string;
  authorId: string;
  title: string;
  description: string | null;
  personalNotes: string | null;
  happenedOn: string;
  happenedAt: number | null;
  timezone: string;
  category: string;
  tags: string[];
  visibility: MemoryVisibility;
  status: MemoryStatus;
  isFavorite: boolean;
  isFirst: boolean;
  coverMediaId: string | null;
  milestoneId: string | null;
  albumIds: string[];
  scrapbookIds: string[];
  location: MemoryLocationDto | null;
  media: MemoryMediaDto[];
  createdAt: number;
  updatedAt: number;
  version: number;
  mine: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export interface MemoryCategoryDto {
  key: string; name: string; description: string; icon: string; position: number;
}

export interface MemoryDraftInput {
  title: string;
  description?: string | null;
  personalNotes?: string | null;
  happenedOn: string;
  happenedAt?: number | null;
  timezone?: string;
  category?: string;
  tags?: string[];
  visibility?: MemoryVisibility;
  status?: MemoryStatus;
  coverMediaId?: string | null;
  milestoneId?: string | null;
  media?: Array<{ mediaId: string; role?: MemoryMediaDto['role']; caption?: string | null; altText?: string | null; position?: number }>;
  location?: { label?: string | null; city?: string | null; country?: string | null; precision?: MemoryLocationDto['precision']; latitude?: number | null; longitude?: number | null } | null;
  albumIds?: string[];
  scrapbookIds?: string[];
  isFirst?: boolean;
  isFavorite?: boolean;
}

export interface MemoryListDto {
  items: MemoryDto[];
  nextCursor: string | null;
  total: number;
}

export interface MemoryPreferencesDto {
  resurfacingEnabled: boolean;
  onThisDayEnabled: boolean;
  anniversariesEnabled: boolean;
  capsuleRemindersEnabled: boolean;
  exportNotificationsEnabled: boolean;
  includePrivateInOwnRecap: boolean;
  updatedAt: number | null;
}

export interface OnThisDayGroup {
  key: string;
  label: string;
  date: string;
  items: MemoryDto[];
}

export interface OnThisDayDto {
  groups: OnThisDayGroup[];
  preferences: MemoryPreferencesDto;
  hiddenMemoryIds: string[];
  excludedAlbumIds: string[];
}

export interface AnniversaryDateDto {
  id: string;
  kind: 'wedding' | 'nikah' | 'custom';
  title: string;
  date: string;
  month: number;
  day: number;
  year: number | null;
  calendar: 'gregorian' | 'hijri';
  yearly: boolean;
  enabled: boolean;
  nextOn: string;
  daysUntil: number;
  years: number | null;
}

export interface AnniversarySettingsDto {
  enabled: boolean;
  remindersEnabled: boolean;
  celebrationTypes: string[];
  themeKey: string;
}

export interface AnniversaryPresentationItemDto {
  kind: 'memory' | 'milestone' | 'message' | 'voice' | 'photo';
  refId: string | null;
  title: string;
  body: string | null;
  mediaId: string | null;
  memoryId: string | null;
  caption: string | null;
  date: string | null;
}

export interface AnniversaryPresentationDto {
  id: string;
  title: string;
  subtitle: string | null;
  anniversaryId: string | null;
  eventDate: string | null;
  themeKey: string;
  coverMediaId: string | null;
  items: AnniversaryPresentationItemDto[];
  status: 'draft' | 'ready' | 'presented';
  updatedAt: number;
  createdAt: number;
}

export interface AnniversaryOverviewDto {
  settings: AnniversarySettingsDto;
  dates: AnniversaryDateDto[];
  upcoming: AnniversaryDateDto | null;
  presentation: AnniversaryPresentationDto | null;
  eligibleMemories: MemoryDto[];
}

export interface AlbumCoverSettingsDto {
  mediaId: string | null;
  cropX: number;
  cropY: number;
  cropScale: number;
  frameStyle: string;
  backgroundKey: string;
}

export interface AlbumDto {
  id: string;
  name: string;
  description: string | null;
  templateKey: string | null;
  category: string | null;
  coverMediaId: string | null;
  coverSettings: AlbumCoverSettingsDto;
  status: 'active' | 'archived';
  visibility: MemoryVisibility;
  ownerId: string;
  members: Array<{ userId: string; role: 'owner' | 'contributor' }>;
  mediaCount: number;
  createdAt: number;
  updatedAt: number;
  mine: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export interface AlbumMediaItemDto {
  id: string;
  mediaId: string;
  memoryId: string | null;
  caption: string | null;
  position: number;
  favorite: boolean;
  addedBy: string;
  createdAt: number;
  asset: MediaAssetDto;
}

export interface AlbumDetailDto extends AlbumDto {
  items: AlbumMediaItemDto[];
  contributions: Array<{ userId: string; count: number }>;
}

export interface AlbumTemplateDto {
  key: string; name: string; description: string; category: string;
}

/* Scrapbooks */

export interface ScrapbookDocumentElement {
  id: string;
  type: 'photo' | 'text' | 'sticker' | 'frame' | 'shape' | 'tape' | 'line';
  x: number; y: number; w: number; h: number; rotation: number; z: number; opacity: number;
  locked?: boolean; mediaId?: string | null; mediaKind?: 'image' | 'video'; caption?: string | null; alt?: string | null;
  crop?: { x: number; y: number; scale: number } | null; text?: string | null; fontFamily?: 'serif' | 'sans' | 'hand';
  fontSize?: number; fontWeight?: 'regular' | 'medium' | 'semibold' | 'bold'; fontStyle?: 'normal' | 'italic';
  lineSpacing?: number; color?: string | null; align?: 'left' | 'center' | 'right'; background?: string | null;
  assetKey?: string | null; frameKey?: string | null; shape?: string | null; memoryId?: string | null;
  voiceMediaId?: string | null; cornerRadius?: number; decorative?: boolean;
}

export interface ScrapbookDocumentDto {
  schemaVersion: 1;
  backgroundKey: string;
  backgroundTint?: string | null;
  elements: ScrapbookDocumentElement[];
}

export interface ScrapbookCoverDto {
  title: string;
  subtitle: string | null;
  coupleNames: string | null;
  coverMediaId: string | null;
  dateRange: string | null;
  styleKey: string;
  backgroundKey: string;
  patternKey: string | null;
  illustrationKey: string | null;
  typography: 'serif' | 'sans';
  palette: string[];
}

export interface ScrapbookPageDto {
  id: string;
  scrapbookId: string;
  index: number;
  templateKey: string | null;
  backgroundKey: string;
  document: ScrapbookDocumentDto;
  version: number;
  updatedBy: string | null;
  updatedAt: number;
  previewMediaId: string | null;
  lockedBy: string | null;
  lockExpiresAt: number | null;
  bookmarked: boolean;
}

export interface ScrapbookSummaryDto {
  id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  coverMediaId: string | null;
  cover: ScrapbookCoverDto;
  paletteKey: string;
  templateKey: string | null;
  styleKey: string;
  visibility: MemoryVisibility;
  status: 'draft' | 'published' | 'archived';
  pageCount: number;
  version: number;
  ownerId: string;
  lastEditedBy: string | null;
  createdAt: number;
  updatedAt: number;
  mine: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export interface ScrapbookDetailDto extends ScrapbookSummaryDto {
  pages: ScrapbookPageDto[];
  bookmarks: string[];
  comments: ScrapbookCommentDto[];
}

export interface ScrapbookCommentDto {
  id: string; pageId: string | null; authorId: string; body: string; createdAt: number; resolvedAt: number | null; mine: boolean;
}

export interface ScrapbookPageVersionDto {
  id: string; pageId: string; version: number; document: ScrapbookDocumentDto; createdBy: string | null; createdAt: number; note: string | null;
}

export interface ScrapbookEditSessionDto {
  id: string; pageId: string; userId: string; acquiredAt: number; expiresAt: number; baseVersion: number;
}

export interface ScrapbookTemplateDto {
  key: string; collection: string; name: string; description: string; pageSize: 'portrait' | 'square' | 'landscape';
  layout: ScrapbookDocumentDto; palette: string[]; decorations: string[]; premium: boolean; status: string; version: number; position: number;
  provenance: string; license: string;
}

export interface CoverTemplateDto {
  key: string; name: string; style: string; description: string; palette: string[]; patternKey: string; textureKey: string;
  illustrationKey: string; premium: boolean; position: number;
}

export interface DecorAssetDto {
  id: string; kind: string; key: string; name: string; collection: string; description: string; data: Record<string, unknown>;
  premium: boolean; status: string; position: number; provenance: string; license: string;
}

/* Timeline, milestones, firsts */

export interface MilestoneMediaDto {
  id: string; kind: MemoryMediaKind; mime: string; bytes: number; caption: string | null; position: number; width: number | null; height: number | null; durationMs: number | null;
}

export interface MilestoneDto {
  id: string;
  title: string;
  description: string | null;
  category: string;
  customCategory: string | null;
  happenedOn: string;
  location: MemoryLocationDto | null;
  coverMediaId: string | null;
  media: MilestoneMediaDto[];
  illustrationKey: string | null;
  isFirst: boolean;
  isVisible: boolean;
  isFavorite: boolean;
  sortOrder: number;
  relatedScrapbookId: string | null;
  createdAt: number;
  updatedAt: number;
  mine: boolean;
}

export interface TimelineEntryDto {
  id: string;
  kind: 'milestone' | 'memory' | 'custom';
  refId: string;
  title: string;
  description: string | null;
  happenedOn: string;
  category: string;
  isFirst: boolean;
  coverMediaId: string | null;
  illustrationKey: string | null;
  visibility: MemoryVisibility;
  mediaCount: number;
  memory: MemoryDto | null;
}

export interface TimelineDto {
  items: TimelineEntryDto[];
  years: Array<{ year: number; count: number }>;
  milestones: MilestoneDto[];
  firsts: MilestoneDto[];
}

export interface TravelCollectionDto {
  id: string;
  title: string;
  destination: string;
  country: string | null;
  coverMediaId: string | null;
  startDate: string | null;
  endDate: string | null;
  notes: string | null;
  status: 'active' | 'archived';
  memoryCount: number;
  memories?: MemoryDto[];
  createdAt: number;
  updatedAt: number;
}

export interface MemoryMapPinDto {
  memoryId: string; title: string; placeLabel: string | null; city: string | null; country: string | null;
  precision: MemoryLocationDto['precision']; latitude: number | null; longitude: number | null; coverMediaId: string | null; happenedOn: string;
}

export interface MemoryMapDto {
  pins: MemoryMapPinDto[];
  places: Array<{ city: string | null; country: string | null; count: number; coverMediaId: string | null }>;
  travel: Array<{ id: string; title: string; destination: string; startDate: string | null; endDate: string | null }>;
  notice: string;
}

/* Calendar */

export interface MemoryCalendarDayDto {
  date: string;
  memories: MemoryDto[];
  milestones: Array<{ id: string; title: string; category: string; isFirst: boolean }>;
  anniversaries: Array<{ title: string; years: number | null }>;
  capsules: Array<{ id: string; title: string; openOn: string; status: string }>;
}

export interface MemoryCalendarDto {
  month: string;
  timeZone: string;
  today: string;
  hijri: string | null;
  days: Record<string, MemoryCalendarDayDto>;
}

/* Time capsules */

export interface TimeCapsuleItemDto {
  id: string;
  kind: 'letter' | 'photo' | 'video' | 'voice' | 'aspiration' | 'goal' | 'reflection' | 'scrapbook_page' | 'memory';
  title: string | null;
  body: string | null;
  mediaId: string | null;
  memoryId: string | null;
  scrapbookPageId: string | null;
  futureLetterId: string | null;
  position: number;
  createdAt: number;
  asset?: MediaAssetDto | null;
}

export interface TimeCapsuleDto {
  id: string;
  title: string;
  description: string | null;
  capsuleStyleKey: string;
  openOn: string;
  openAt: number;
  timezone: string;
  status: 'draft' | 'sealed' | 'opened' | 'cancelled';
  sealedAt: number | null;
  openedAt: number | null;
  openedBy: string | null;
  itemCount: number;
  createdAt: number;
  updatedAt: number;
  mine: boolean;
  canEdit: boolean;
  /** Only present for drafts (owner) or opened capsules. Sealed content is never sent early. */
  items?: TimeCapsuleItemDto[];
}

/* Films */

export interface MemoryFilmItemDto {
  id: string;
  position: number;
  kind: 'photo' | 'video' | 'title' | 'text' | 'date' | 'voice';
  mediaId: string | null;
  memoryId: string | null;
  title: string | null;
  body: string | null;
  caption: string | null;
  date: string | null;
  durationMs: number | null;
  panZoom: string | null;
  transition: string | null;
}

export interface FilmTimelineItemDto {
  id: string;
  kind: MemoryFilmItemDto['kind'];
  startMs: number;
  endMs: number;
  durationMs: number;
  transition: string;
  panZoom: string;
  title?: string | null;
  caption?: string | null;
  mediaId?: string | null;
}

export interface FilmTimelineDto {
  templateKey: string;
  aspectRatio: string;
  transitionStyle: string;
  items: FilmTimelineItemDto[];
  totalDurationMs: number;
  maxDurationMs: number;
}

export interface MemoryFilmDto {
  id: string;
  title: string;
  templateKey: string;
  themeKey: string;
  aspectRatio: '16:9' | '9:16' | '1:1' | '4:5';
  transitionStyle: string;
  durationMs: number;
  audioMediaId: string | null;
  status: 'draft' | 'ready' | 'exporting' | 'exported' | 'failed';
  items: MemoryFilmItemDto[];
  timeline?: FilmTimelineDto;
  createdAt: number;
  updatedAt: number;
}

/* Recaps */

export interface AnnualRecapItemDto {
  type: 'memory' | 'milestone' | 'travel' | 'scrapbook' | 'album' | 'letter' | 'activity';
  refId: string;
  title: string;
  subtitle: string | null;
  date: string | null;
  mediaId: string | null;
  caption?: string | null;
}

export interface AnnualRecapDto {
  id: string;
  year: number;
  title: string;
  note: string | null;
  status: 'draft' | 'published';
  items: AnnualRecapItemDto[];
  message: string | null;
  hopes: string | null;
  createdAt: number;
  updatedAt: number;
  publishedAt: number | null;
}

export interface AnnualRecapCandidateDto {
  type: AnnualRecapItemDto['type'];
  refId: string;
  title: string;
  subtitle: string | null;
  date: string | null;
  mediaId: string | null;
  eligible: boolean;
  reason: string | null;
}

/* Exports & keepsakes */

export interface MemoryExportJobDto {
  id: string;
  kind: 'keepsake' | 'scrapbook_book' | 'scrapbook_page' | 'wedding_book' | 'album_export' | 'film_export' | 'timeline_poster' | 'travel_book';
  refId: string | null;
  format: 'png' | 'jpeg' | 'pdf' | 'json' | 'mp4';
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  resultMediaId: string | null;
  resultPayload: Record<string, unknown> | null;
  error: string | null;
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
}

export interface KeepsakeDto {
  id: string;
  kind: 'photo_collage' | 'anniversary_card' | 'wedding_card' | 'memory_postcard' | 'travel_postcard' | 'dua_card' | 'scrapbook_page' | 'milestone_card' | 'timeline_poster' | 'annual_highlights';
  title: string;
  templateKey: string | null;
  config: Record<string, unknown>;
  exportJobId: string | null;
  resultMediaId: string | null;
  createdAt: number;
  updatedAt: number;
}

/* Storage & lifecycle */

export interface StorageSummaryDto {
  usedBytes: number;
  reservedBytes: number;
  limitBytes: number;
  availableBytes: number;
  percentUsed: number;
  byKind: { image: number; video: number; audio: number; exports: number; other: number };
  pendingUploads: number;
  recentlyDeletedBytes: number;
  plus: boolean;
  planKey: string;
  warning: string | null;
  policy: { recentlyDeletedDays: number; graceDays: number; readOnlyAfterExpiry: boolean };
}

export interface StorageTransactionDto {
  id: string; kind: string; bytes: number; note: string | null; createdAt: number;
}

export interface MediaUploadSessionDto {
  id: string;
  mime: string;
  kind: MemoryMediaKind | 'export';
  declaredBytes: number;
  reservedBytes: number;
  status: 'pending' | 'uploading' | 'processing' | 'completed' | 'failed' | 'expired' | 'aborted';
  expiresAt: number;
  mediaId: string | null;
  uploadUrl: string;
  createdAt: number;
}

export interface DeletedMediaDto extends MediaAssetDto {
  deleteAfter: number;
  referenced: boolean;
}

/* Virtual home */

export interface MemoryFrameDto {
  id: string;
  frameKey: string;
  styleKey: string;
  placement: 'wall' | 'desk' | 'shelf' | 'chest' | 'postcard_board' | 'digital_frame';
  roomKey: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  memoryId: string | null;
  mediaId: string | null;
  slideshowEnabled: boolean;
  slideshowIntervalSeconds: number;
  cropX: number;
  cropY: number;
  cropScale: number;
  caption: string | null;
  createdAt: number;
  updatedAt: number;
  asset: MediaAssetDto | null;
}

export interface MemoryGardenPlantDto {
  id: string;
  plantKey: string;
  name: string;
  note: string | null;
  plantedOn: string;
  memoryId: string | null;
  markerKey: string | null;
  flowerKey: string;
  position: number;
  createdAt: number;
  updatedAt: number;
  coverMediaId: string | null;
}

/* Sharing & privacy */

export interface MemorySharingEventDto {
  id: string; resourceType: string; resourceId: string; actorId: string | null; action: string; createdAt: number;
}

export interface MemoriesPrivacyDto {
  policy: {
    defaultVisibility: string;
    privateContent: string[];
    sharedOnlyWhenAuthorized: string[];
    endToEndEncryption: false;
    transportEncryption: true;
    adminAccessToPrivateContent: false;
    aiProcessingOfPrivateContent: false;
    externalMapTracking: false;
    sealedCapsuleNotice: string;
    unlinkBehavior: string;
    deletionBehavior: string;
  };
  events: MemorySharingEventDto[];
}

/* Dashboard */

export interface MemoriesDashboardDto {
  featured: MemoryDto | null;
  recent: MemoryDto[];
  onThisDay: OnThisDayDto;
  upcomingAnniversaries: AnniversaryDateDto[];
  firsts: MilestoneDto[];
  albums: AlbumDto[];
  scrapbooks: ScrapbookSummaryDto[];
  capsules: TimeCapsuleDto[];
  voiceMemories: MemoryDto[];
  timeline: TimelineEntryDto[];
  map: MemoryMapDto;
  annualHighlights: { year: number; items: MemoryDto[] } | null;
  storage: StorageSummaryDto;
  hasContent: boolean;
  onboarding: { suggestions: Array<{ key: string; title: string; body: string; route: string }> };
}

export interface WeddingBookSectionDto {
  key: string;
  title: string;
  body: string | null;
  enabled: boolean;
  memoryIds: string[];
  mediaIds: string[];
  milestoneIds: string[];
  position: number;
}

export interface WeddingBookDto {
  id: string;
  title: string;
  subtitle: string | null;
  coverStyleKey: string;
  coverMediaId: string | null;
  date: string | null;
  sections: WeddingBookSectionDto[];
  updatedAt: number;
}
