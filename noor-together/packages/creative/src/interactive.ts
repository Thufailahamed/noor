/**
 * Interactive scrapbook objects and animated memory books.
 *
 * Objects reference authorized content; they never embed sealed capsule contents, letters or private media
 * URLs in document metadata. The mobile renderer resolves each reference through the existing authorized API
 * when the reader activates the object. Every interaction has a static, screen-reader-friendly alternative.
 */
import { createBlankLayer, defaultTextStyle, newCreativeId, normalizeTransform, type CreativeDocument, type CreativeLayer, type CreativeInteractiveElement, type CreativePage, type InteractiveObjectType } from './document';

export interface InteractiveObjectDef {
  type: InteractiveObjectType;
  label: string;
  description: string;
  icon: string;
  artworkKey: string;
  requires: Array<'media' | 'voice' | 'memory' | 'milestone' | 'capsule' | 'letter'>;
  optional: Array<'media' | 'voice' | 'memory' | 'milestone' | 'capsule' | 'letter'>;
  defaultAnimation: string;
  interactionVerb: string;
  staticFallback: string;
  accessibilityHint: string;
  /** Sealed objects only fetch content after server authorization confirms the opening date has arrived. */
  serverGated: boolean;
  provenance: string;
  license: string;
}

const PROVENANCE = 'Original NOOR Together procedural artwork';
const LICENSE = 'NOOR Together original work';

export const INTERACTIVE_OBJECTS: InteractiveObjectDef[] = [
  {
    type: 'envelope', label: 'Envelope', description: 'Opens to reveal a letter or personal message you selected.',
    icon: 'mail-open-outline', artworkKey: 'interactive-envelope', requires: ['memory', 'letter'], optional: [],
    defaultAnimation: 'envelope_open', interactionVerb: 'Open envelope', staticFallback: 'Show the selected letter beneath this object in reading order.',
    accessibilityHint: 'Opens a personal letter you selected for this page.', serverGated: false, provenance: PROVENANCE, license: LICENSE,
  },
  {
    type: 'expandable_photo', label: 'Expandable photograph', description: 'Expands a photograph into a full-screen viewer.',
    icon: 'expand-outline', artworkKey: 'interactive-photo', requires: ['media'], optional: ['memory'],
    defaultAnimation: 'zoom', interactionVerb: 'Expand photograph', staticFallback: 'Provide a labelled button to open the photograph full screen.',
    accessibilityHint: 'Opens this photograph at full screen.', serverGated: false, provenance: PROVENANCE, license: LICENSE,
  },
  {
    type: 'film_frame', label: 'Film frame', description: 'Plays an embedded video memory.',
    icon: 'film-outline', artworkKey: 'interactive-film-frame', requires: ['media'], optional: ['memory'],
    defaultAnimation: 'reveal', interactionVerb: 'Play video', staticFallback: 'Provide a standard video player control with captions where available.',
    accessibilityHint: 'Plays the video attached to this frame.', serverGated: false, provenance: PROVENANCE, license: LICENSE,
  },
  {
    type: 'voice_note', label: 'Voice note', description: 'Plays a selected voice recording.',
    icon: 'mic-outline', artworkKey: 'interactive-voice-note', requires: ['voice'], optional: ['memory'],
    defaultAnimation: 'pulse', interactionVerb: 'Play voice note', staticFallback: 'Provide play, pause and elapsed-time controls with a text label.',
    accessibilityHint: 'Plays a voice recording you selected.', serverGated: false, provenance: PROVENANCE, license: LICENSE,
  },
  {
    type: 'postcard', label: 'Flip postcard', description: 'Flips over to reveal a handwritten-style message.',
    icon: 'albums-outline', artworkKey: 'interactive-postcard', requires: [], optional: ['media'],
    defaultAnimation: 'flip', interactionVerb: 'Flip postcard', staticFallback: 'Show the message text directly beneath the postcard image.',
    accessibilityHint: 'Flips the postcard to show a written message.', serverGated: false, provenance: PROVENANCE, license: LICENSE,
  },
  {
    type: 'memory_ticket', label: 'Memory ticket', description: 'Opens a related travel memory or journal entry.',
    icon: 'ticket-outline', artworkKey: 'interactive-memory-ticket', requires: ['memory'], optional: [],
    defaultAnimation: 'slide', interactionVerb: 'Open memory ticket', staticFallback: 'Provide a link to the related memory below the ticket illustration.',
    accessibilityHint: 'Opens the travel memory linked to this ticket.', serverGated: false, provenance: PROVENANCE, license: LICENSE,
  },
  {
    type: 'decorative_flower', label: 'Decorative flower', description: 'Reveals a small note attached to a pressed flower.',
    icon: 'flower-outline', artworkKey: 'interactive-flower', requires: [], optional: [],
    defaultAnimation: 'floral_sway', interactionVerb: 'Reveal flower note', staticFallback: 'Read the short note beside the flower illustration.',
    accessibilityHint: 'Reveals a short note hidden behind this flower.', serverGated: false, provenance: PROVENANCE, license: LICENSE,
  },
  {
    type: 'timeline_marker', label: 'Timeline marker', description: 'Opens an associated relationship milestone.',
    icon: 'git-commit-outline', artworkKey: 'interactive-timeline-marker', requires: ['milestone'], optional: [],
    defaultAnimation: 'reveal', interactionVerb: 'Open milestone', staticFallback: 'Link directly to the milestone details below the marker.',
    accessibilityHint: 'Opens the relationship milestone linked to this marker.', serverGated: false, provenance: PROVENANCE, license: LICENSE,
  },
  {
    type: 'sealed_capsule', label: 'Sealed capsule', description: 'Opens only when the server confirms the capsule opening date has arrived.',
    icon: 'lock-closed-outline', artworkKey: 'interactive-sealed-capsule', requires: ['capsule'], optional: [],
    defaultAnimation: 'unfold', interactionVerb: 'Check sealed capsule', staticFallback: 'Show the capsule opening date and a button that checks authorization; never display sealed contents.',
    accessibilityHint: 'A sealed time capsule. Contents become available only after its opening date.', serverGated: true, provenance: PROVENANCE, license: LICENSE,
  },
];

export function interactiveObjectDef(type: InteractiveObjectType): InteractiveObjectDef {
  return INTERACTIVE_OBJECTS.find((o) => o.type === type) ?? INTERACTIVE_OBJECTS[0]!;
}

export function createInteractiveElement(input: {
  type: InteractiveObjectType;
  title: string;
  refs?: CreativeInteractiveElement['refs'];
  revealText?: string | null;
  transform?: Partial<{ x: number; y: number; width: number; height: number; rotation: number }>;
  accessibilityLabel?: string;
}): CreativeInteractiveElement {
  const def = interactiveObjectDef(input.type);
  const refs = input.refs ?? {};
  const cleanedRefs = input.type === 'sealed_capsule'
    ? { capsuleId: refs.capsuleId ?? null, mediaId: null, voiceMediaId: null, memoryId: null, milestoneId: null, letterId: null }
    : {
      mediaId: refs.mediaId ?? null, voiceMediaId: refs.voiceMediaId ?? null, memoryId: refs.memoryId ?? null,
      milestoneId: refs.milestoneId ?? null, capsuleId: refs.capsuleId ?? null, letterId: refs.letterId ?? null,
    };
  const title = input.title.trim().slice(0, 160) || def.label;
  return {
    type: 'interactive', transform: normalizeTransform(input.transform ?? { x: 0.3, y: 0.34, width: 0.4, height: 0.28 }),
    interactiveType: input.type, title, accessibilityLabel: (input.accessibilityLabel ?? `${def.label}: ${title}`).slice(0, 240),
    artworkKey: def.artworkKey, refs: cleanedRefs,
    revealText: input.type === 'sealed_capsule' ? null : (input.revealText?.slice(0, 4000) ?? null), animation: null,
  };
}

export function interactiveObjectToLayer(element: CreativeInteractiveElement, name?: string): CreativeLayer {
  return createBlankLayer(element, name ?? interactiveObjectDef(element.interactiveType).label);
}

export interface InteractiveValidationResult {
  ok: boolean;
  missing: Array<'media' | 'voice' | 'memory' | 'milestone' | 'capsule' | 'letter'>;
  warnings: string[];
}

export function validateInteractiveObject(element: CreativeInteractiveElement): InteractiveValidationResult {
  const def = interactiveObjectDef(element.interactiveType);
  const refMap: Record<InteractiveObjectDef['requires'][number], string | null | undefined> = {
    media: element.refs.mediaId, voice: element.refs.voiceMediaId, memory: element.refs.memoryId,
    milestone: element.refs.milestoneId, capsule: element.refs.capsuleId, letter: element.refs.letterId,
  };
  const hasRequired = def.requires.length === 0 || def.requires.some((ref) => Boolean(refMap[ref]));
  const missing = hasRequired ? [] : def.requires;
  const warnings: string[] = [];
  if (element.interactiveType === 'sealed_capsule' && element.revealText) warnings.push('Sealed capsule revealed text must never be embedded in the document.');
  if (element.interactiveType === 'envelope' && !element.revealText && !element.refs.letterId && !element.refs.memoryId) warnings.push('Envelope has no letter reference yet.');
  return { ok: hasRequired, missing, warnings };
}

export interface InteractionAccessResult {
  allowed: boolean;
  reason: 'ok' | 'missing_reference' | 'server_authorization_required' | 'sealed_until_open' | 'unauthorized';
  message: string;
  showContent: boolean;
  fetchRoute: string | null;
}

/**
 * Resolves whether an interaction may be opened in the reader. `serverAuthorized` is supplied after the
 * reader checks the authorized API (capsule open state, media accessibility, memory visibility).
 */
export function resolveInteractionAccess(element: CreativeInteractiveElement, context: { authorized: boolean; serverAuthorized?: boolean; opened?: boolean }): InteractionAccessResult {
  const def = interactiveObjectDef(element.interactiveType);
  const validation = validateInteractiveObject(element);
  if (!validation.ok) {
    // Envelopes, flowers, postcards and similar reveal objects may hold user-authored text without an external reference.
    const textOnlyAllowed = (element.interactiveType === 'envelope' && Boolean(element.revealText)) || ['postcard', 'decorative_flower'].includes(element.interactiveType);
    if (!textOnlyAllowed) return { allowed: false, reason: 'missing_reference', message: 'This keepsake is not linked to content yet.', showContent: false, fetchRoute: null };
    if (!context.authorized) return { allowed: false, reason: 'unauthorized', message: 'This content is not shared with you.', showContent: false, fetchRoute: null };
    return { allowed: true, reason: 'ok', message: def.interactionVerb, showContent: true, fetchRoute: null };
  }
  if (def.serverGated) {
    if (!context.authorized) return { allowed: false, reason: 'unauthorized', message: 'This sealed capsule is private to its owners.', showContent: false, fetchRoute: null };
    if (!context.serverAuthorized) {
      return { allowed: false, reason: 'server_authorization_required', message: 'This capsule is sealed. The server checks the opening date before anything is shown.', showContent: false, fetchRoute: `/memories/capsules/${element.refs.capsuleId}` };
    }
    if (!context.opened) {
      return { allowed: false, reason: 'sealed_until_open', message: 'This capsule opens on its chosen date.', showContent: false, fetchRoute: `/memories/capsules/${element.refs.capsuleId}` };
    }
    return { allowed: true, reason: 'ok', message: 'Capsule opened.', showContent: true, fetchRoute: `/memories/capsules/${element.refs.capsuleId}` };
  }
  if (!context.authorized) return { allowed: false, reason: 'unauthorized', message: 'This content is not shared with you.', showContent: false, fetchRoute: null };
  return { allowed: true, reason: 'ok', message: def.interactionVerb, showContent: true, fetchRoute: routeForReference(element) };
}

function routeForReference(element: CreativeInteractiveElement): string | null {
  const { refs, interactiveType } = element;
  if (interactiveType === 'timeline_marker' && refs.milestoneId) return `/memories/story?milestone=${encodeURIComponent(refs.milestoneId)}`;
  if (interactiveType === 'expandable_photo' && refs.mediaId) return `/memories/gallery?media=${encodeURIComponent(refs.mediaId)}`;
  if (interactiveType === 'voice_note' && refs.voiceMediaId) return `/memories/gallery?voice=${encodeURIComponent(refs.voiceMediaId)}`;
  if (refs.memoryId) return `/memories/memory?id=${encodeURIComponent(refs.memoryId)}`;
  if (refs.mediaId) return `/memories/gallery?media=${encodeURIComponent(refs.mediaId)}`;
  if (refs.voiceMediaId) return `/memories/gallery?voice=${encodeURIComponent(refs.voiceMediaId)}`;
  return null;
}

/** Strips any sealed content keys defensively before persistence (normalisation already ignores unknown fields). */
export function sanitizeInteractiveForPersistence(element: CreativeInteractiveElement): CreativeInteractiveElement {
  if (element.interactiveType !== 'sealed_capsule') return element;
  return {
    ...element, revealText: null,
    refs: { capsuleId: element.refs.capsuleId ?? null, mediaId: null, voiceMediaId: null, memoryId: null, milestoneId: null, letterId: null },
  };
}

/* ------------------------------------------------------------------------------------------------------------
 * Animated memory books and page transitions
 * ---------------------------------------------------------------------------------------------------------- */

export interface PageTransitionPreset {
  key: string;
  label: string;
  description: string;
  kind: 'page_turn' | 'fade' | 'unfold' | 'dissolve' | 'soft_slide' | 'none';
  durationMs: number;
  easing: 'gentle' | 'ease_in_out' | 'cinematic';
  prefersReducedMotion: 'instant' | 'crossfade';
  heavy?: boolean;
}

export const PAGE_TRANSITION_PRESETS: PageTransitionPreset[] = [
  { key: 'paper-page-turn', label: 'Gentle Page Turn', description: 'A soft paper curl from right to left.', kind: 'page_turn', durationMs: 640, easing: 'gentle', prefersReducedMotion: 'crossfade', heavy: true },
  { key: 'soft-fade', label: 'Soft Fade', description: 'Quiet crossfade between pages.', kind: 'fade', durationMs: 420, easing: 'gentle', prefersReducedMotion: 'crossfade' },
  { key: 'cinematic-dissolve', label: 'Cinematic Dissolve', description: 'Slow film-like dissolve.', kind: 'dissolve', durationMs: 760, easing: 'cinematic', prefersReducedMotion: 'crossfade' },
  { key: 'paper-unfold', label: 'Paper Unfold', description: 'A fold-out letter unfolding.', kind: 'unfold', durationMs: 700, easing: 'gentle', prefersReducedMotion: 'crossfade', heavy: true },
  { key: 'soft-slide', label: 'Soft Slide', description: 'A restrained slide with no bounce.', kind: 'soft_slide', durationMs: 460, easing: 'ease_in_out', prefersReducedMotion: 'crossfade' },
  { key: 'instant', label: 'Instant', description: 'No transition; ideal for static reading.', kind: 'none', durationMs: 0, easing: 'gentle', prefersReducedMotion: 'instant' },
];

export function pageTransitionPreset(key: string | null | undefined): PageTransitionPreset {
  return PAGE_TRANSITION_PRESETS.find((p) => p.key === key) ?? PAGE_TRANSITION_PRESETS[1]!;
}

export interface BookAnimationPreset {
  key: string;
  label: string;
  description: string;
  animationType: string;
  durationMs: number;
  delayMs: number;
  easing: 'gentle' | 'ease_in_out' | 'ease_out' | 'linear';
  repeat: number | 'infinite';
  reducedMotion: 'static' | 'fade';
  heavy?: boolean;
}

export const BOOK_ANIMATION_PRESETS: BookAnimationPreset[] = [
  { key: 'gentle-photo-reveal', label: 'Gentle Photograph Reveal', description: 'A photograph fades and settles into its frame.', animationType: 'reveal', durationMs: 700, delayMs: 80, easing: 'ease_out', repeat: 1, reducedMotion: 'static' },
  { key: 'handwritten-reveal', label: 'Handwritten Text Reveal', description: 'A note appears with a soft handwriting-style sweep (text stays readable immediately for screen readers).', animationType: 'handwriting', durationMs: 900, delayMs: 120, easing: 'ease_out', repeat: 1, reducedMotion: 'static' },
  { key: 'floral-sway', label: 'Floral Sway', description: 'A subtle, slow botanical sway.', animationType: 'floral_sway', durationMs: 5200, delayMs: 0, easing: 'ease_in_out', repeat: 'infinite', reducedMotion: 'static', heavy: true },
  { key: 'paper-float', label: 'Paper Float', description: 'A light paper card drifts gently.', animationType: 'paper_float', durationMs: 6000, delayMs: 0, easing: 'ease_in_out', repeat: 'infinite', reducedMotion: 'static', heavy: true },
  { key: 'envelope-open', label: 'Envelope Opening', description: 'Reveals a letter when the reader opens an envelope.', animationType: 'envelope_open', durationMs: 720, delayMs: 0, easing: 'ease_out', repeat: 1, reducedMotion: 'static' },
  { key: 'paper-unfold-book', label: 'Paper Unfolding', description: 'A fold-out page gently opens.', animationType: 'paper_unfold', durationMs: 760, delayMs: 0, easing: 'ease_in_out', repeat: 1, reducedMotion: 'static', heavy: true },
  { key: 'soft-lighting', label: 'Soft Lighting', description: 'A slow warm light gradient breathes over the page.', animationType: 'particle_glow', durationMs: 8000, delayMs: 0, easing: 'ease_in_out', repeat: 'infinite', reducedMotion: 'static', heavy: true },
  { key: 'subtle-particles', label: 'Subtle Particles', description: 'A few drifting dust motes or petals kept very faint.', animationType: 'particle_glow', durationMs: 9000, delayMs: 0, easing: 'linear', repeat: 'infinite', reducedMotion: 'static', heavy: true },
];

export function bookAnimationPreset(key: string | null | undefined): BookAnimationPreset {
  return BOOK_ANIMATION_PRESETS.find((p) => p.key === key) ?? BOOK_ANIMATION_PRESETS[0]!;
}

export function defaultPageTransitionForDocument(document: CreativeDocument): string {
  if (document.kind === 'memory_book' || document.kind === 'wedding_book' || document.kind === 'scrapbook') return 'paper-page-turn';
  if (document.kind === 'card' || document.kind === 'invitation') return 'soft-fade';
  return 'soft-fade';
}

export interface BookReadingPlan {
  mode: 'animated' | 'static';
  reduceMotion: boolean;
  pageCount: number;
  currentPageId: string | null;
  pages: Array<{
    pageId: string;
    index: number;
    transitionKey: string;
    transition: PageTransitionPreset;
    transitionDurationMs: number;
    animations: Array<{ layerId: string; animationType: string; durationMs: number; delayMs: number; reducedMotionFallback: 'static' | 'fade' }>;
    interactiveObjects: Array<{ layerId: string; type: InteractiveObjectType; title: string; accessibilityLabel: string }>;
  }>;
  /** Pages to mount lazily (current ± 1) to avoid loading a large book simultaneously. */
  mountedPageIds: string[];
  accessibilitySummary: string;
}

/**
 * Builds the deterministic reading plan for an animated memory book. Uses lazy page windows, respects
 * reduced-motion/static reading, and provides static alternatives for every interactive object.
 */
export function buildBookReadingPlan(document: CreativeDocument, options: { currentPageId?: string | null; reduceMotion?: boolean; staticMode?: boolean; windowSize?: number } = {}): BookReadingPlan {
  const reduceMotion = Boolean(options.reduceMotion);
  const staticMode = reduceMotion || Boolean(options.staticMode);
  const currentIndex = Math.max(0, options.currentPageId ? document.pages.findIndex((p) => p.id === options.currentPageId) : 0);
  const currentPageId = document.pages[currentIndex]?.id ?? null;
  const windowSize = Math.max(1, Math.min(2, options.windowSize ?? 1));
  const from = Math.max(0, currentIndex - windowSize);
  const to = Math.min(document.pages.length - 1, currentIndex + windowSize);
  const mountedPageIds = document.pages.slice(from, to + 1).map((p) => p.id);
  const pages = document.pages.map((page, index) => {
    const transition = pageTransitionPreset(page.transitionKey ?? defaultPageTransitionForDocument(document));
    const animations: BookReadingPlan['pages'][number]['animations'] = [];
    const interactiveObjects: BookReadingPlan['pages'][number]['interactiveObjects'] = [];
    const visit = (layers: CreativeLayer[], hidden = false) => {
      for (const layer of layers) {
        if (!layer.visible || hidden) continue;
        if (layer.kind === 'group') { visit(layer.children, false); continue; }
        const el = layer.element;
        if (!el) continue;
        if (el.animation) {
          animations.push({
            layerId: layer.id, animationType: staticMode ? 'none' : el.animation.type,
            durationMs: staticMode ? 0 : el.animation.durationMs, delayMs: staticMode ? 0 : el.animation.delayMs,
            reducedMotionFallback: 'static',
          });
        }
        if (el.type === 'interactive') {
          interactiveObjects.push({ layerId: layer.id, type: el.interactiveType, title: el.title, accessibilityLabel: el.accessibilityLabel });
        }
      }
    };
    visit(page.layers);
    return {
      pageId: page.id, index, transitionKey: transition.key, transition,
      transitionDurationMs: staticMode ? 0 : transition.durationMs,
      animations, interactiveObjects,
    };
  });
  return {
    mode: staticMode ? 'static' : 'animated', reduceMotion, pageCount: document.pages.length, currentPageId, pages, mountedPageIds,
    accessibilitySummary: staticMode
      ? 'Static reading mode. Every page is shown immediately with readable text and labelled controls.'
      : 'Animated reading mode with gentle transitions. Reduced-motion readers receive an instant static presentation.',
  };
}

/** Creates a complete interactive animated memory book document with cover, content pages and optional interactive keepsakes. */
export function createMemoryBookDocument(input: { title: string; coverMediaId?: string | null; pages?: Array<{ name?: string; text?: string; mediaId?: string | null }>; rtl?: boolean }): CreativeDocument {
  const now = Date.now();
  const cover: CreativePage = {
    id: newCreativeId('pg'), name: 'Cover', index: 0, transitionKey: 'paper-page-turn',
    background: { type: 'paper', color: '#FAF3EA', paperKey: 'paper-champagne', overlayOpacity: 0.25 },
    layers: [], bookmarked: false, interactive: true,
  };
  if (input.coverMediaId) {
    cover.layers.push(createBlankLayer({
      type: 'photo', transform: normalizeTransform({ x: 0.12, y: 0.1, width: 0.76, height: 0.52 }), mediaId: input.coverMediaId, mediaKind: 'image', caption: null, alt: 'Book cover photograph',
      crop: null, focalPoint: { x: 0.5, y: 0.5 }, adjustments: { exposure: 0, brightness: 0, contrast: 0, saturation: 0, warmth: 0, tint: 0, highlights: 0, shadows: 0, sharpness: 0, vignette: 0, blur: 0, opacity: 1 },
      filterKey: null, maskKey: 'arch', frameKey: 'frame-arch', fit: 'cover', cornerRadius: 0, border: null, shadow: null, rotationAdjust: 0, flipHorizontal: false, flipVertical: false,
      memoryId: null, voiceMediaId: null, interactive: false, animation: null, lockedAdjustments: false,
    }, 'Cover photograph'));
  }
  cover.layers.push(createBlankLayer({
    type: 'text', transform: normalizeTransform({ x: 0.12, y: 0.68, width: 0.76, height: 0.12 }), text: input.title,
    style: defaultTextStyle({ fontKey: 'cormorant', fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 32, align: 'center', color: '#392330', lineHeight: 1.15 }), memoryId: null, animation: null,
  }, 'Book title'));
  const contentPages: CreativePage[] = (input.pages && input.pages.length ? input.pages : [{ name: 'Our story', text: 'Write your first page…' }]).slice(0, 120).map((p, index) => {
    const layers: CreativeLayer[] = [];
    if (p.mediaId) {
      layers.push(createBlankLayer({
        type: 'photo', transform: normalizeTransform({ x: 0.1, y: 0.09, width: 0.8, height: 0.5 }), mediaId: p.mediaId, mediaKind: 'image', caption: null, alt: `Photograph on page ${index + 2}`,
        crop: null, focalPoint: { x: 0.5, y: 0.5 }, adjustments: { exposure: 0, brightness: 0, contrast: 0, saturation: 0, warmth: 0, tint: 0, highlights: 0, shadows: 0, sharpness: 0, vignette: 0, blur: 0, opacity: 1 },
        filterKey: null, maskKey: 'rectangle', frameKey: 'frame-ivory', fit: 'cover', cornerRadius: 0, border: null, shadow: null, rotationAdjust: 0, flipHorizontal: false, flipVertical: false,
        memoryId: null, voiceMediaId: null, interactive: false, animation: { type: 'reveal', durationMs: 700, delayMs: 80, easing: 'ease_out', direction: 'normal', repeat: 1, trigger: 'page_enter', presetKey: 'gentle-photo-reveal' }, lockedAdjustments: false,
      }, 'Page photograph'));
    }
    if (p.text) layers.push(createBlankLayer({
      type: 'text', transform: normalizeTransform({ x: 0.12, y: p.mediaId ? 0.64 : 0.2, width: 0.76, height: p.mediaId ? 0.26 : 0.5 }), text: p.text,
      style: defaultTextStyle({ fontKey: 'cormorant', fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 20, align: 'center', color: '#4C3B32', lineHeight: 1.5 }), memoryId: null,
      animation: { type: 'handwriting', durationMs: 900, delayMs: 120, easing: 'ease_out', direction: 'normal', repeat: 1, trigger: 'page_enter', presetKey: 'handwritten-reveal' },
    }, 'Page text'));
    return {
      id: newCreativeId('pg'), name: p.name ?? `Page ${index + 2}`, index: index + 1,
      background: { type: 'paper', color: '#FAF3EA', paperKey: 'paper-cotton-rag', overlayOpacity: 0.2 },
      layers, transitionKey: 'paper-page-turn', bookmarked: false, interactive: true,
    };
  });
  const pages = [cover, ...contentPages].map((p, i) => ({ ...p, index: i }));
  return {
    schemaVersion: 2, id: newCreativeId('cd'), kind: 'memory_book', title: input.title,
    metadata: { createdAt: now, updatedAt: now, description: 'An interactive memory book.', language: input.rtl ? 'ar' : 'en', rtl: Boolean(input.rtl), tags: ['memory_book'], template: null, source: { type: 'blank', id: null } },
    canvas: { presetKey: 'scrapbook', aspect: 'custom', width: 360, height: 480, unit: 'pt', background: { type: 'paper', color: '#FAF3EA', paperKey: 'paper-champagne' } },
    pages, exportSettings: { formats: ['pdf', 'png', 'jpeg'], defaultFormat: 'pdf', aspect: 'custom', resolution: 'print', dpi: 300, quality: 0.92, includeBleed: false, includeSafeArea: true, transparentBackground: false },
    version: 1,
  };
}

/** Human-readable list of all interactive elements in a document for accessibility review. */
export function listInteractiveObjects(document: CreativeDocument): Array<{ pageId: string; pageIndex: number; layerId: string; element: CreativeInteractiveElement }> {
  const out: Array<{ pageId: string; pageIndex: number; layerId: string; element: CreativeInteractiveElement }> = [];
  const visit = (page: CreativePage, layers: CreativeLayer[]) => {
    for (const layer of layers) {
      if (layer.kind === 'group') visit(page, layer.children);
      else if (layer.element?.type === 'interactive' && layer.visible) out.push({ pageId: page.id, pageIndex: page.index, layerId: layer.id, element: layer.element });
    }
  };
  for (const page of document.pages) visit(page, page.layers);
  return out;
}
