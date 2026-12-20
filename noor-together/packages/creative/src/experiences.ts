/**
 * Emotional creative experiences:
 *  - Animated Love Cards
 *  - Digital Invitations
 *  - Digital Gifts and scheduled deliveries
 *  - Interactive Memory Room
 *  - Virtual Cinema (synchronized viewing metadata only)
 *  - Memory Globe (lightweight 2.5D projection, explicit locations only)
 *
 * All experiences are private by default. No pressure to respond is added to cards, invitations never publish
 * public RSVP pages, gifts contain only explicitly selected content, and the cinema synchronizes metadata while
 * each device streams authorized media independently.
 */
import type { CreativeAnimationType } from './document';

/* ------------------------------------------------------------------------------------------------------------
 * Animated Love Cards
 * ---------------------------------------------------------------------------------------------------------- */

export interface AnimationPresetDef {
  key: string;
  label: string;
  description: string;
  type: CreativeAnimationType;
  durationMs: number;
  delayMs: number;
  easing: 'ease_out' | 'ease_in_out' | 'gentle' | 'cinematic';
  repeat: number | 'infinite';
  reducedMotion: 'static' | 'fade';
  heavy?: boolean;
  provenance: string;
  license: string;
}

const ANIM_PROVENANCE = 'Original NOOR Together procedural animation preset';
const ANIM_LICENSE = 'NOOR Together original work';

export const ANIMATION_PRESETS: AnimationPresetDef[] = [
  { key: 'envelope-open', label: 'Envelope Opening', description: 'A paper envelope lifts open to reveal the message.', type: 'envelope_open', durationMs: 760, delayMs: 120, easing: 'ease_out', repeat: 1, reducedMotion: 'static' },
  { key: 'floral-sway', label: 'Floral Sway', description: 'A quiet botanical sprig sways gently in the corner.', type: 'floral_sway', durationMs: 5400, delayMs: 0, easing: 'ease_in_out', repeat: 'infinite', reducedMotion: 'static', heavy: true },
  { key: 'soft-fade', label: 'Soft Fade', description: 'Elements fade in gently with a short stagger.', type: 'fade', durationMs: 650, delayMs: 80, easing: 'ease_out', repeat: 1, reducedMotion: 'static' },
  { key: 'gentle-photo-reveal', label: 'Gentle Photo Reveal', description: 'A photograph settles softly into place.', type: 'reveal', durationMs: 720, delayMs: 100, easing: 'ease_out', repeat: 1, reducedMotion: 'static' },
  { key: 'paper-unfold-book', label: 'Paper Unfold', description: 'A folded card opens like a letter.', type: 'paper_unfold', durationMs: 780, delayMs: 80, easing: 'ease_in_out', repeat: 1, reducedMotion: 'static', heavy: true },
  { key: 'handwritten-reveal', label: 'Handwritten Reveal', description: 'Text appears with a soft handwritten-style sweep (immediately readable to screen readers).', type: 'handwriting', durationMs: 920, delayMs: 140, easing: 'ease_out', repeat: 1, reducedMotion: 'static' },
  { key: 'gentle-zoom', label: 'Gentle Zoom', description: 'A very slow photographic zoom.', type: 'ken_burns', durationMs: 5600, delayMs: 0, easing: 'ease_in_out', repeat: 'infinite', reducedMotion: 'static', heavy: true },
  { key: 'flip-card', label: 'Card Flip', description: 'A postcard flips to reveal a message.', type: 'flip', durationMs: 680, delayMs: 100, easing: 'ease_in_out', repeat: 1, reducedMotion: 'static' },
  { key: 'slide-up', label: 'Soft Slide Up', description: 'A quiet upward entrance with no bounce.', type: 'slide', durationMs: 580, delayMs: 80, easing: 'ease_out', repeat: 1, reducedMotion: 'static' },
  { key: 'soft-glow', label: 'Soft Glow', description: 'A gentle warm light breathes over the card.', type: 'particle_glow', durationMs: 7200, delayMs: 0, easing: 'ease_in_out', repeat: 'infinite', reducedMotion: 'static', heavy: true },
  { key: 'paper-float', label: 'Paper Float', description: 'A light card drifts softly.', type: 'paper_float', durationMs: 6400, delayMs: 0, easing: 'ease_in_out', repeat: 'infinite', reducedMotion: 'static', heavy: true },
].map((a) => ({ ...a, provenance: ANIM_PROVENANCE, license: ANIM_LICENSE })) as AnimationPresetDef[];

export function animationPreset(key: string | null | undefined): AnimationPresetDef {
  return ANIMATION_PRESETS.find((a) => a.key === key) ?? ANIMATION_PRESETS[2]!;
}

export const CARD_CATEGORIES = [
  { key: 'i_love_you', label: 'I love you' },
  { key: 'thinking_of_you', label: 'Thinking of you' },
  { key: 'thank_you', label: 'Thank you' },
  { key: 'good_morning', label: 'Good morning' },
  { key: 'good_night', label: 'Good night' },
  { key: 'anniversary', label: 'Anniversary' },
  { key: 'wedding', label: 'Wedding' },
  { key: 'encouragement', label: 'Encouragement' },
  { key: 'apology', label: 'Apology' },
  { key: 'appreciation', label: 'Appreciation' },
  { key: 'ramadan', label: 'Ramadan' },
  { key: 'eid', label: 'Eid' },
  { key: 'dua_for_spouse', label: 'Dua for my spouse' },
] as const;

export type CardCategoryKey = (typeof CARD_CATEGORIES)[number]['key'];

export interface CardDraft {
  category: CardCategoryKey;
  message: string;
  signature?: string | null;
  recipientName?: string | null;
  mediaId?: string | null;
  voiceMediaId?: string | null;
  animationKey?: string | null;
  templateKey?: string | null;
  /** Cards never request a reply or track whether the spouse opened them. */
  requireResponse?: false;
}

export interface CardPolicyResult { ok: boolean; errors: string[]; notices: string[]; pressureFree: true }

export function validateCardDraft(draft: CardDraft): CardPolicyResult {
  const errors: string[] = [];
  if (!CARD_CATEGORIES.some((c) => c.key === draft.category)) errors.push('Choose a card category.');
  if (!draft.message?.trim() && !draft.voiceMediaId) errors.push('Write a short personal message or record a voice note.');
  if (draft.message && draft.message.length > 2000) errors.push('Keep the message under 2000 characters.');
  const notices = ['Cards are a gift, not a request. Your spouse is never asked to respond or keep a streak. You control delivery and can save the card as a keepsake.'];
  if (draft.category === 'dua_for_spouse') notices.push('Write your dua in your own words. NOOR Together never generates Arabic religious text or presents decorative text as verified scripture.');
  if (draft.category === 'ramadan' || draft.category === 'eid') notices.push('Religious wording is entirely yours; templates do not add Quranic verses, duas or calligraphy.');
  return { ok: errors.length === 0, errors, notices, pressureFree: true };
}

export function cardRecipientContent(card: CardDraft & { id: string; senderId: string; createdAt: number }) {
  return {
    id: card.id, category: card.category, message: card.message.trim(), signature: card.signature?.trim() || null,
    recipientName: card.recipientName?.trim() || null, mediaId: card.mediaId ?? null, voiceMediaId: card.voiceMediaId ?? null,
    animationKey: animationPreset(card.animationKey).key, templateKey: card.templateKey ?? null,
    senderId: card.senderId, createdAt: card.createdAt, pressureFree: true as const,
    notice: 'No response is required. This card is a quiet gift.',
  };
}

/* ------------------------------------------------------------------------------------------------------------
 * Digital Invitations
 * ---------------------------------------------------------------------------------------------------------- */

export const INVITATION_EVENT_TYPES = [
  { key: 'nikah', label: 'Nikah' }, { key: 'wedding', label: 'Wedding' }, { key: 'engagement', label: 'Engagement' },
  { key: 'family_gathering', label: 'Family gathering' }, { key: 'eid_gathering', label: 'Eid gathering' },
  { key: 'iftar_gathering', label: 'Iftar gathering' }, { key: 'anniversary', label: 'Anniversary celebration' }, { key: 'custom', label: 'Custom event' },
] as const;

export type InvitationEventType = (typeof INVITATION_EVENT_TYPES)[number]['key'];

export interface InvitationDraft {
  eventType: InvitationEventType;
  title: string;
  hostNames?: string | null;
  names?: string | null;
  date: string;
  time?: string | null;
  venue: string;
  message?: string | null;
  contactDetails?: string | null;
  dressCode?: string | null;
  templateKey?: string | null;
  animated?: boolean;
}

export interface InvitationPolicyResult { ok: boolean; errors: string[]; notices: string[]; publicRsvpCreated: false }

export function validateInvitationDraft(draft: InvitationDraft): InvitationPolicyResult {
  const errors: string[] = [];
  if (!INVITATION_EVENT_TYPES.some((e) => e.key === draft.eventType)) errors.push('Choose an invitation type.');
  if (!draft.title?.trim()) errors.push('Add a title for the invitation.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date ?? '')) errors.push('Choose a valid event date.');
  if (!draft.venue?.trim()) errors.push('Add a venue or location entered by you.');
  if ((draft.contactDetails?.length ?? 0) > 300) errors.push('Keep contact details under 300 characters.');
  if ((draft.message?.length ?? 0) > 1500) errors.push('Keep the personal message under 1500 characters.');
  return {
    ok: errors.length === 0, errors,
    notices: [
      'Invitations stay private inside NOOR Together until you explicitly export or share them yourself.',
      'No public RSVP website or event page is created in this phase. Contact details are shown only where you typed them.',
    ],
    publicRsvpCreated: false,
  };
}

/** Renders the invitation as a plain text summary for sharing via the device share sheet. */
export function invitationShareText(draft: InvitationDraft): string {
  const lines = [draft.title.trim()];
  if (draft.hostNames?.trim()) lines.push(`Hosted by ${draft.hostNames.trim()}`);
  if (draft.names?.trim()) lines.push(draft.names.trim());
  lines.push(`${draft.date}${draft.time?.trim() ? ` · ${draft.time.trim()}` : ''}`);
  lines.push(draft.venue.trim());
  if (draft.dressCode?.trim()) lines.push(`Dress code: ${draft.dressCode.trim()}`);
  if (draft.message?.trim()) lines.push('', draft.message.trim());
  if (draft.contactDetails?.trim()) lines.push('', `Contact: ${draft.contactDetails.trim()}`);
  return lines.join('\n').slice(0, 4000);
}

/* ------------------------------------------------------------------------------------------------------------
 * Digital Gifts and scheduled delivery
 * ---------------------------------------------------------------------------------------------------------- */

export interface GiftArchetypeDef {
  key: string;
  label: string;
  description: string;
  container: 'box' | 'bouquet' | 'letters' | 'scrapbook' | 'chest' | 'frame' | 'album' | 'envelope_collection';
  itemKinds: Array<'photo' | 'letter' | 'voice' | 'memory' | 'dua_letter' | 'postcard'>;
  interactionStyle: string;
  maxItems: number;
  decorationKey: string;
  motifKey: string;
}

export const GIFT_ARCHETYPES: GiftArchetypeDef[] = [
  { key: 'box_of_memories', label: 'A Box of Memories', description: 'A keepsake box that opens to reveal selected photographs and notes one by one.', container: 'box', itemKinds: ['photo', 'letter', 'memory'], interactionStyle: 'lift_lid_reveal_cards', maxItems: 12, decorationKey: 'creative:gift_box:gift-box-ivory', motifKey: 'gift' },
  { key: 'bouquet_of_photographs', label: 'A Bouquet of Photographs', description: 'Paper-wrapped flower stems, each holding a selected photograph.', container: 'bouquet', itemKinds: ['photo', 'letter'], interactionStyle: 'unfurl_bouquet', maxItems: 9, decorationKey: 'creative:botanical:botanical-wildflower-bunch', motifKey: 'flower' },
  { key: 'love_letters_collection', label: 'A Collection of Love Letters', description: 'A ribbon-tied stack of selected letters, opened in any order.', container: 'letters', itemKinds: ['letter', 'memory'], interactionStyle: 'ribbon_untie_letter_stack', maxItems: 8, decorationKey: 'creative:ribbon:ribbon-blush-bow', motifKey: 'letter' },
  { key: 'miniature_scrapbook', label: 'A Miniature Scrapbook', description: 'A tiny handmade album with selected photographs and captions.', container: 'scrapbook', itemKinds: ['photo', 'letter', 'postcard'], interactionStyle: 'page_turn_book', maxItems: 10, decorationKey: 'creative:washi_tape:washi-rose', motifKey: 'book' },
  { key: 'anniversary_treasure_chest', label: 'An Anniversary Treasure Chest', description: 'A chest that opens to reveal selected highlights from your years.', container: 'chest', itemKinds: ['photo', 'letter', 'voice', 'memory'], interactionStyle: 'unlock_latch_reveal_grid', maxItems: 15, decorationKey: 'creative:gift_box:gift-chest-anniversary', motifKey: 'seal' },
  { key: 'personalized_photo_frame', label: 'A Personalised Photo Frame', description: 'A framed photograph with rotating captions and an optional voice note.', container: 'frame', itemKinds: ['photo', 'voice', 'letter'], interactionStyle: 'frame_tilt_and_caption_reveal', maxItems: 3, decorationKey: 'frame-ivory', motifKey: 'frame' },
  { key: 'travel_memory_collection', label: 'A Travel Memory Collection', description: 'A suitcase of selected postcards, tickets and photographs from a journey.', container: 'album', itemKinds: ['photo', 'postcard', 'memory'], interactionStyle: 'suitcase_open_postcard_stack', maxItems: 12, decorationKey: 'creative:travel_illustration:travel-vintage-suitcase', motifKey: 'compass' },
  { key: 'dua_letter_collection', label: 'A Dua Letter Collection', description: 'An envelope collection for personal duas you wrote for your spouse.', container: 'envelope_collection', itemKinds: ['dua_letter', 'letter'], interactionStyle: 'envelopes_fan_and_open', maxItems: 7, decorationKey: 'creative:envelope:envelope-gold-seal', motifKey: 'envelope' },
];

export function giftArchetype(key: string): GiftArchetypeDef | null {
  return GIFT_ARCHETYPES.find((g) => g.key === key) ?? null;
}

export interface GiftItemInput {
  id: string;
  kind: 'photo' | 'letter' | 'voice' | 'memory' | 'dua_letter' | 'postcard';
  mediaId?: string | null;
  voiceMediaId?: string | null;
  memoryId?: string | null;
  title?: string | null;
  note?: string | null;
  /** Server must confirm reference authorization before a gift item can ever be read. */
  authorized?: boolean;
}

export interface GiftAssemblyInput {
  archetypeKey: string;
  title: string;
  message?: string | null;
  recipientId?: string | null;
  items: GiftItemInput[];
  deliverAt?: number | null;
  timezone?: string;
}

export interface GiftValidationResult { ok: boolean; errors: string[]; notices: string[]; scheduled: boolean }

export function validateGiftAssembly(input: GiftAssemblyInput, now = Date.now()): GiftValidationResult {
  const errors: string[] = [];
  const arch = giftArchetype(input.archetypeKey);
  if (!arch) errors.push('Choose a gift style.');
  if (!input.title?.trim()) errors.push('Give your gift a title.');
  if (!input.items.length) errors.push('Select at least one memory, photograph, letter or voice note for the gift.');
  if (arch && input.items.length > arch.maxItems) errors.push(`${arch.label} holds up to ${arch.maxItems} items. Choose fewer items or another gift style.`);
  if (arch) {
    const wrong = input.items.find((item) => !arch.itemKinds.includes(item.kind));
    if (wrong) errors.push(`${arch.label} does not support ${wrong.kind.replace('_', ' ')} items.`);
  }
  if (input.items.some((item) => item.authorized === false)) errors.push('Some selected items are private or not shared with your spouse.');
  if (input.deliverAt !== undefined && input.deliverAt !== null) {
    if (!Number.isFinite(input.deliverAt) || input.deliverAt < 0) errors.push('Choose a valid delivery date.');
    else if (input.deliverAt > now + 5 * 365 * 86_400_000) errors.push('Schedule delivery within the next five years.');
  }
  const scheduled = Boolean(input.deliverAt && input.deliverAt > now);
  return {
    ok: errors.length === 0, errors, scheduled,
    notices: [
      'Only content you explicitly select is included. Private drafts and unshared memories are never attached.',
      scheduled ? 'Before the delivery time, the recipient sees only a sealed gift notice — never the title, message or items.' : 'Your gift will be available to your spouse immediately after you send it.',
      'Already downloaded or externally shared files cannot be recalled. You can cancel a scheduled gift before delivery.',
    ],
  };
}

/** What the recipient may see for a gift depending on status and delivery time. Server enforces the same rule. */
export function giftVisibilityForRecipient(input: { status: 'draft' | 'scheduled' | 'sent' | 'opened' | 'cancelled'; deliverAt: number | null; title: string; message?: string | null; itemCount: number }, viewerIsSender: boolean, now = Date.now()): { canViewContents: boolean; canViewSealedNotice: boolean; sessionReason: string } {
  if (input.status === 'cancelled') return { canViewContents: false, canViewSealedNotice: false, sessionReason: 'cancelled' };
  if (input.status === 'sent' || input.status === 'opened') return { canViewContents: true, canViewSealedNotice: false, sessionReason: 'delivered' };
  if (input.status === 'draft' && viewerIsSender) return { canViewContents: true, canViewSealedNotice: false, sessionReason: 'sender_draft' };
  if (input.status === 'scheduled' || input.status === 'draft' || (input.deliverAt !== null && input.deliverAt > now)) {
    return { canViewContents: false, canViewSealedNotice: true, sessionReason: 'sealed_until_delivery' };
  }
  return { canViewContents: false, canViewSealedNotice: false, sessionReason: 'unavailable' };
}

export const GIFT_POLICY_NOTICE = 'Digital gifts are personal keepsakes, never paid randomized rewards, loot boxes or gambling mechanics.';

/* ------------------------------------------------------------------------------------------------------------
 * Interactive Memory Room
 * ---------------------------------------------------------------------------------------------------------- */

export interface MemoryRoomObjectDef {
  key: string;
  label: string;
  description: string;
  category: 'wall' | 'display' | 'shelf' | 'furniture' | 'player' | 'projector' | 'cabinet';
  defaultPlacement: { x: number; y: number; scale: number };
  supportsCustomization: Array<'color' | 'frame' | 'material' | 'size' | 'photo' | 'caption'>;
  contentSource: 'frames' | 'scrapbooks' | 'films' | 'voice_memories' | 'timeline' | 'postcards' | 'garden' | 'keepsakes' | 'memories';
  interaction: string;
  accessibilityLabel: string;
  motifKey: string;
  originalArtwork: boolean;
}

export const MEMORY_ROOM_OBJECTS: MemoryRoomObjectDef[] = [
  { key: 'wedding_photo_wall', label: 'Wedding Photograph Wall', description: 'A gallery wall of explicitly shared wedding and Nikah photographs.', category: 'wall', defaultPlacement: { x: 0.2, y: 0.22, scale: 1 }, supportsCustomization: ['frame', 'size', 'photo'], contentSource: 'frames', interaction: 'open_gallery_wall', accessibilityLabel: 'Open the wedding photograph wall', motifKey: 'frame', originalArtwork: true },
  { key: 'anniversary_display', label: 'Anniversary Display', description: 'A small pedestal showing your chosen anniversary date and selected presentation.', category: 'display', defaultPlacement: { x: 0.68, y: 0.34, scale: 1 }, supportsCustomization: ['color', 'frame', 'caption'], contentSource: 'timeline', interaction: 'open_anniversary', accessibilityLabel: 'Open the anniversary display', motifKey: 'seal', originalArtwork: true },
  { key: 'travel_souvenir_shelf', label: 'Travel Souvenir Shelf', description: 'Postcards and small souvenirs from trips you selected to display.', category: 'shelf', defaultPlacement: { x: 0.2, y: 0.62, scale: 1 }, supportsCustomization: ['material', 'size', 'caption'], contentSource: 'postcards', interaction: 'open_travel_shelf', accessibilityLabel: 'Open the travel souvenir shelf', motifKey: 'compass', originalArtwork: true },
  { key: 'scrapbook_bookshelf', label: 'Scrapbook Bookshelf', description: 'A shelf of shared scrapbooks ready to read.', category: 'shelf', defaultPlacement: { x: 0.42, y: 0.64, scale: 1 }, supportsCustomization: ['material', 'color', 'size'], contentSource: 'scrapbooks', interaction: 'open_bookshelf', accessibilityLabel: 'Open the scrapbook bookshelf', motifKey: 'book', originalArtwork: true },
  { key: 'digital_photo_frame', label: 'Digital Photograph Frame', description: 'A frame that cycles only through shared memories selected for display.', category: 'display', defaultPlacement: { x: 0.45, y: 0.27, scale: 1 }, supportsCustomization: ['frame', 'size', 'photo'], contentSource: 'frames', interaction: 'open_frame_viewer', accessibilityLabel: 'Open the digital photograph frame', motifKey: 'frame', originalArtwork: true },
  { key: 'memory_chest', label: 'Memory Chest', description: 'A chest holding keepsakes and time capsules chosen for sharing.', category: 'furniture', defaultPlacement: { x: 0.76, y: 0.64, scale: 1 }, supportsCustomization: ['material', 'color', 'size'], contentSource: 'keepsakes', interaction: 'open_chest', accessibilityLabel: 'Open the memory chest', motifKey: 'gift', originalArtwork: true },
  { key: 'voice_memory_player', label: 'Voice Memory Player', description: 'A vintage audio player for shared voice memories.', category: 'player', defaultPlacement: { x: 0.58, y: 0.56, scale: 1 }, supportsCustomization: ['color', 'material', 'size'], contentSource: 'voice_memories', interaction: 'open_voice_player', accessibilityLabel: 'Open the voice memory player', motifKey: 'music', originalArtwork: true },
  { key: 'timeline_display', label: 'Timeline Display', description: 'A framed relationship timeline of shared milestones.', category: 'display', defaultPlacement: { x: 0.82, y: 0.28, scale: 1 }, supportsCustomization: ['frame', 'color', 'size'], contentSource: 'timeline', interaction: 'open_timeline', accessibilityLabel: 'Open the relationship timeline display', motifKey: 'ribbon', originalArtwork: true },
  { key: 'film_projector', label: 'Film Projector', description: 'A projector that opens the Virtual Cinema for saved memory films.', category: 'projector', defaultPlacement: { x: 0.32, y: 0.5, scale: 1 }, supportsCustomization: ['color', 'material', 'size'], contentSource: 'films', interaction: 'open_virtual_cinema', accessibilityLabel: 'Open the film projector and Virtual Cinema', motifKey: 'film', originalArtwork: true },
  { key: 'postcard_collection', label: 'Postcard Collection', description: 'A rotating postcard rack of shared travel postcards.', category: 'display', defaultPlacement: { x: 0.14, y: 0.44, scale: 1 }, supportsCustomization: ['frame', 'size'], contentSource: 'postcards', interaction: 'open_postcards', accessibilityLabel: 'Open the postcard collection', motifKey: 'postcard', originalArtwork: true },
  { key: 'keepsake_cabinet', label: 'Decorative Keepsake Cabinet', description: 'A glass cabinet for shared keepsake books and cards.', category: 'cabinet', defaultPlacement: { x: 0.88, y: 0.56, scale: 1 }, supportsCustomization: ['material', 'color', 'size'], contentSource: 'keepsakes', interaction: 'open_cabinet', accessibilityLabel: 'Open the keepsake cabinet', motifKey: 'cabinet', originalArtwork: true },
];

export interface MemoryRoomConfig {
  theme: 'ivory_museum' | 'midnight_gallery' | 'botanical_conservatory' | 'warm_library';
  wallColor: string;
  floorColor: string;
  objects: Array<{ key: string; x: number; y: number; scale: number; color?: string | null; frameKey?: string | null; material?: string | null; caption?: string | null; photoMediaId?: string | null; visible: boolean }>;
}

export function defaultMemoryRoomConfig(): MemoryRoomConfig {
  return {
    theme: 'ivory_museum', wallColor: '#FAF3EA', floorColor: '#D9B4A0',
    objects: MEMORY_ROOM_OBJECTS.map((o) => ({ key: o.key, x: o.defaultPlacement.x, y: o.defaultPlacement.y, scale: o.defaultPlacement.scale, color: null, frameKey: null, material: null, caption: null, photoMediaId: null, visible: true })),
  };
}

/** Only shared, explicitly selected content should be passed into this aggregator by the server/client. */
export function buildMemoryRoomDisplay(input: {
  config?: MemoryRoomConfig | null;
  frames?: Array<{ id: string; memoryId: string | null; mediaId: string | null; caption: string | null; visibility?: string }>;
  scrapbooks?: Array<{ id: string; title: string; visibility: string; status: string }>;
  films?: Array<{ id: string; title: string; status: string; visibility?: string }>;
  voiceMemories?: Array<{ id: string; title: string; mediaId: string; shared: boolean }>;
  postcards?: Array<{ id: string; title: string; mediaId: string | null; shared: boolean }>;
  keepsakes?: Array<{ id: string; title: string; kind: string; shared: boolean }>;
  timeline?: Array<{ id: string; title: string; happenedOn: string; shared: boolean }>;
}): { config: MemoryRoomConfig; objects: Array<MemoryRoomObjectDef & { placement: MemoryRoomConfig['objects'][number]; content: unknown[]; count: number }>; notice: string } {
  const config = input.config ?? defaultMemoryRoomConfig();
  const sharedFrames = (input.frames ?? []).filter((f) => f.visibility !== 'private');
  const objects = MEMORY_ROOM_OBJECTS.map((def) => {
    const placement = config.objects.find((o) => o.key === def.key) ?? { key: def.key, x: def.defaultPlacement.x, y: def.defaultPlacement.y, scale: def.defaultPlacement.scale, color: null, frameKey: null, material: null, caption: null, photoMediaId: null, visible: true };
    let content: unknown[] = [];
    if (def.contentSource === 'frames') content = sharedFrames;
    else if (def.contentSource === 'scrapbooks') content = (input.scrapbooks ?? []).filter((s) => s.visibility === 'shared' && s.status !== 'archived');
    else if (def.contentSource === 'films') content = (input.films ?? []).filter((f) => f.visibility !== 'private');
    else if (def.contentSource === 'voice_memories') content = (input.voiceMemories ?? []).filter((v) => v.shared);
    else if (def.contentSource === 'postcards') content = (input.postcards ?? []).filter((p) => p.shared);
    else if (def.contentSource === 'keepsakes') content = (input.keepsakes ?? []).filter((k) => k.shared);
    else if (def.contentSource === 'timeline') content = (input.timeline ?? []).filter((t) => t.shared);
    return { ...def, placement, content, count: content.length };
  });
  return { config, objects, notice: 'The Memory Room shows only memories, scrapbooks, films and recordings explicitly selected for shared display. Private content never appears here.' };
}

/* ------------------------------------------------------------------------------------------------------------
 * Virtual Cinema — synchronized viewing metadata (no video bytes over WebSocket)
 * ---------------------------------------------------------------------------------------------------------- */

export interface CinemaSessionState {
  id: string;
  filmId: string;
  hostUserId: string;
  status: 'waiting' | 'ready' | 'playing' | 'paused' | 'reconnecting' | 'ended';
  positionMs: number;
  playing: boolean;
  playbackRate: number;
  updatedAt: number;
  serverTime: number;
  hostHeartbeatAt: number;
  participantIds: string[];
  reactions: Array<{ userId: string; kind: 'heart' | 'smile' | 'tear' | 'surprise'; atMs: number }>;
  savedExperienceMemoryId: string | null;
}

export interface CinemaSyncPayload {
  sessionId: string;
  filmId: string;
  status: CinemaSessionState['status'];
  positionMs: number;
  playing: boolean;
  playbackRate: number;
  serverTime: number;
  updatedBy: string;
  /** Never include media URLs or bytes — each device streams authorized media through the private media API. */
  mediaStreamedIndependently: true;
}

export function createCinemaSession(input: { id: string; filmId: string; hostUserId: string; now: number }): CinemaSessionState {
  return {
    id: input.id, filmId: input.filmId, hostUserId: input.hostUserId, status: 'waiting', positionMs: 0, playing: false,
    playbackRate: 1, updatedAt: input.now, serverTime: input.now, hostHeartbeatAt: input.now, participantIds: [input.hostUserId], reactions: [], savedExperienceMemoryId: null,
  };
}

/** Computes expected playback position on a device after network delay. */
export function cinemaExpectedPosition(state: Pick<CinemaSessionState, 'positionMs' | 'playing' | 'playbackRate' | 'updatedAt' | 'serverTime'>, now: number, localClockOffsetMs = 0): number {
  const nowOnServer = now + localClockOffsetMs;
  if (!state.playing) return state.positionMs;
  const elapsed = Math.max(0, nowOnServer - state.updatedAt);
  return Math.max(0, Math.round(state.positionMs + elapsed * state.playbackRate));
}

/** Drift-corrected sync decision for the viewing client. */
export function cinemaSyncDecision(localPositionMs: number, serverPositionMs: number, thresholdMs = 600): { action: 'none' | 'seek' | 'resync_clock'; driftMs: number; targetMs: number } {
  const drift = Math.round(localPositionMs - serverPositionMs);
  if (Math.abs(drift) <= thresholdMs) return { action: 'none', driftMs: drift, targetMs: serverPositionMs };
  return { action: 'seek', driftMs: drift, targetMs: serverPositionMs };
}

export function transitionCinemaSession(state: CinemaSessionState, event:
  | { type: 'join'; userId: string; now: number }
  | { type: 'leave'; userId: string; now: number }
  | { type: 'ready'; userId: string; now: number }
  | { type: 'play'; userId: string; positionMs?: number; now: number }
  | { type: 'pause'; userId: string; positionMs: number; now: number }
  | { type: 'seek'; userId: string; positionMs: number; now: number }
  | { type: 'heartbeat'; userId: string; positionMs: number; playing: boolean; now: number }
  | { type: 'disconnect'; now: number }
  | { type: 'reconnect'; now: number }
  | { type: 'react'; userId: string; kind: CinemaSessionState['reactions'][number]['kind']; atMs: number; now: number }
  | { type: 'save_memory'; memoryId: string; now: number }
  | { type: 'end'; userId: string; now: number },
): CinemaSessionState {
  const stamp = (patch: Partial<CinemaSessionState>): CinemaSessionState => ({ ...state, ...patch, updatedAt: event.now, serverTime: event.now });
  switch (event.type) {
    case 'join':
      return stamp({ participantIds: [...new Set([...state.participantIds, event.userId])], status: state.status === 'waiting' ? 'ready' : state.status });
    case 'leave':
      return stamp({ participantIds: state.participantIds.filter((id) => id !== event.userId), status: state.status === 'waiting' ? 'waiting' : state.status });
    case 'ready':
      return stamp({ status: state.status === 'waiting' ? 'ready' : state.status, participantIds: [...new Set([...state.participantIds, event.userId])] });
    case 'play':
      return stamp({ status: 'playing', playing: true, positionMs: Math.max(0, Math.round(event.positionMs ?? state.positionMs)), playbackRate: state.playbackRate || 1, hostHeartbeatAt: event.now });
    case 'pause':
      return stamp({ status: 'paused', playing: false, positionMs: Math.max(0, Math.round(event.positionMs)) });
    case 'seek':
      return stamp({ positionMs: Math.max(0, Math.round(event.positionMs)) });
    case 'heartbeat':
      if (event.userId !== state.hostUserId) return state;
      return stamp({ positionMs: Math.max(0, Math.round(event.positionMs)), playing: event.playing, status: event.playing ? 'playing' : state.status === 'playing' ? 'paused' : state.status, hostHeartbeatAt: event.now });
    case 'disconnect':
      return stamp({ status: state.status === 'ended' ? 'ended' : 'reconnecting', playing: false });
    case 'reconnect':
      return stamp({ status: state.status === 'ended' ? 'ended' : state.positionMs > 0 ? 'ready' : 'waiting' });
    case 'react':
      // Reactions are voluntary gestures, never required receipts or read indicators.
      return stamp({ reactions: [...state.reactions, { userId: event.userId, kind: event.kind, atMs: Math.max(0, Math.round(event.atMs)) }].slice(-60) });
    case 'save_memory':
      return stamp({ savedExperienceMemoryId: event.memoryId.slice(0, 80) });
    case 'end':
      return stamp({ status: 'ended', playing: false });
    default: return state;
  }
}

export function cinemaSyncPayload(state: CinemaSessionState, updatedBy: string): CinemaSyncPayload {
  return {
    sessionId: state.id, filmId: state.filmId, status: state.status, positionMs: state.positionMs, playing: state.playing,
    playbackRate: state.playbackRate, serverTime: state.serverTime, updatedBy, mediaStreamedIndependently: true,
  };
}

/** Host timeout detection used to re-enable local controls after an interruption. */
export function cinemaHostTimedOut(state: CinemaSessionState, now: number, timeoutMs = 15_000): boolean {
  return state.playing && now - state.hostHeartbeatAt > timeoutMs;
}

/* ------------------------------------------------------------------------------------------------------------
 * Memory Globe — lightweight 2.5D projection
 * ---------------------------------------------------------------------------------------------------------- */

export interface GlobeLocationInput {
  id: string;
  label: string;
  city?: string | null;
  country?: string | null;
  precision: 'approximate' | 'city' | 'country';
  latitude?: number | null;
  longitude?: number | null;
  date?: string | null;
  memoryId?: string | null;
  mediaId?: string | null;
  tripId?: string | null;
}

export interface GlobePoint { id: string; label: string; city: string | null; country: string | null; precision: GlobeLocationInput['precision']; latitude: number; longitude: number; memoryCount: number; memoryIds: string[]; mediaIds: string[]; tripIds: string[]; dates: string[]; approximate: boolean }

export interface MemoryGlobeData {
  points: GlobePoint[];
  trips: Array<{ id: string; title: string; destination: string; points: GlobePoint[]; connections: Array<[string, string]> }>;
  availableYears: number[];
  renderer: '2.5d_projected_wireframe';
  notice: string;
  usesPreciseGps: false;
}

/** Builds globe data only from voluntary explicit location labels/approximate coordinates on memories. */
export function buildMemoryGlobeData(input: { memories: GlobeLocationInput[]; trips?: Array<{ id: string; title: string; destination: string; startDate?: string | null; endDate?: string | null; locationIds?: string[] }>; year?: number | null }): MemoryGlobeData {
  const all = input.memories.filter((m) => m.label || m.city || m.country || (typeof m.latitude === 'number' && typeof m.longitude === 'number'));
  const years = new Set<number>();
  for (const m of all) if (m.date && /^\d{4}/.test(m.date)) years.add(Number(m.date.slice(0, 4)));
  const filtered = input.year ? all.filter((m) => (m.date ? Number(m.date.slice(0, 4)) === input.year : true)) : all;
  const points = new Map<string, GlobePoint>();
  const inputIdToPointKey = new Map<string, string>();
  const countryCenters = new Map<string, { lat: number; lng: number }>();
  for (const loc of filtered) {
    const key = `${(loc.city ?? loc.label).toLowerCase()}|${(loc.country ?? '').toLowerCase()}`;
    inputIdToPointKey.set(loc.id, key);
    const lat = typeof loc.latitude === 'number' && loc.precision === 'approximate' ? Math.round(Math.max(-90, Math.min(90, loc.latitude)) * 100) / 100 : null;
    const lng = typeof loc.longitude === 'number' && loc.precision === 'approximate' ? Math.round(Math.max(-180, Math.min(180, loc.longitude)) * 100) / 100 : null;
    const existing = points.get(key);
    if (existing) {
      existing.memoryCount += 1;
      if (loc.memoryId) existing.memoryIds.push(loc.memoryId);
      if (loc.mediaId) existing.mediaIds.push(loc.mediaId);
      if (loc.tripId) existing.tripIds.push(loc.tripId);
      if (loc.date) existing.dates.push(loc.date);
      continue;
    }
    // Country-level memories without coordinates use a deterministic indexed placeholder position (never GPS).
    if (lat === null || lng === null) countryCenters.set(key, { lat: 0, lng: 0 });
    points.set(key, {
      id: key, label: loc.label || loc.city || loc.country || 'A place', city: loc.city ?? null, country: loc.country ?? null, precision: loc.precision,
      latitude: lat ?? 0, longitude: lng ?? 0, memoryCount: 1,
      memoryIds: loc.memoryId ? [loc.memoryId] : [], mediaIds: loc.mediaId ? [loc.mediaId] : [], tripIds: loc.tripId ? [loc.tripId] : [], dates: loc.date ? [loc.date] : [],
      approximate: loc.precision !== 'approximate' || lat === null,
    });
  }
  const trips = (input.trips ?? []).map((trip) => {
    const tripPoints = [...points.values()].filter((p) => p.tripIds.includes(trip.id) || (p.city && trip.destination && p.city.toLowerCase() === trip.destination.toLowerCase()));
    const connections: Array<[string, string]> = [];
    // Connections only between places explicitly listed for the same trip, in the order supplied.
    const orderedIds = trip.locationIds ?? tripPoints.map((p) => p.id);
    const ordered = orderedIds.map((id) => points.get(id) ?? points.get(inputIdToPointKey.get(id) ?? '')).filter((p, i, arr): p is GlobePoint => Boolean(p) && arr.indexOf(p) === i);
    for (let i = 0; i < ordered.length - 1; i++) connections.push([ordered[i]!.id, ordered[i + 1]!.id]);
    return { id: trip.id, title: trip.title, destination: trip.destination, points: tripPoints, connections };
  });
  return {
    points: [...points.values()], trips, availableYears: [...years].sort((a, b) => b - a),
    renderer: '2.5d_projected_wireframe', usesPreciseGps: false,
    notice: 'Only approximate places you chose to add to memories or trips are shown. No continuous location tracking, precise GPS metadata or fabricated travel routes are used.',
  };
}

/** Projects latitude/longitude onto an orthographic 2.5D globe for a canvas size and rotation. */
export function projectGlobePoint(point: { latitude: number; longitude: number }, rotationDeg: number, width: number, height: number, tiltDeg = 15): { x: number; y: number; visible: boolean; depth: number } {
  const radius = Math.min(width, height) * 0.42;
  const cx = width / 2; const cy = height / 2;
  const lat = (Math.max(-90, Math.min(90, point.latitude)) * Math.PI) / 180;
  const lng = ((point.longitude + rotationDeg) * Math.PI) / 180;
  const tilt = (tiltDeg * Math.PI) / 180;
  const x0 = Math.cos(lat) * Math.sin(lng);
  const y0 = Math.sin(lat);
  const z0 = Math.cos(lat) * Math.cos(lng);
  const y1 = y0 * Math.cos(tilt) - z0 * Math.sin(tilt);
  const z1 = y0 * Math.sin(tilt) + z0 * Math.cos(tilt);
  return { x: Math.round((cx + x0 * radius) * 100) / 100, y: Math.round((cy - y1 * radius) * 100) / 100, visible: z1 > -0.05, depth: Math.round(z1 * 1000) / 1000 };
}

/** Generates original procedural graticule lines for the globe (no third-party map tiles/datasets). */
export function globeGraticule(width: number, height: number, rotationDeg: number, tiltDeg = 15): Array<Array<{ x: number; y: number; visible: boolean }>> {
  const lines: Array<Array<{ x: number; y: number; visible: boolean }>> = [];
  for (let lat = -60; lat <= 60; lat += 30) {
    const line: Array<{ x: number; y: number; visible: boolean }> = [];
    for (let lng = -180; lng <= 180; lng += 12) line.push(projectGlobePoint({ latitude: lat, longitude: lng }, rotationDeg, width, height, tiltDeg));
    lines.push(line);
  }
  for (let lng = -180; lng < 180; lng += 30) {
    const line: Array<{ x: number; y: number; visible: boolean }> = [];
    for (let lat = -78; lat <= 78; lat += 12) line.push(projectGlobePoint({ latitude: lat, longitude: lng }, rotationDeg, width, height, tiltDeg));
    lines.push(line);
  }
  return lines;
}
