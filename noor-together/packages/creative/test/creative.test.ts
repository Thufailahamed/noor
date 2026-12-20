import { describe, expect, it } from 'vitest';
import {
  adaptDocumentToAspect, addLayer, addPage, alignLayers, allLayers, adjustmentsToColorMatrix, applyCollageLayout, applyTypographyPreset, buildAnniversaryMovie,
  buildAnnualRecapMovie, buildAudioMixPlan, buildBookReadingPlan, buildCollageLayouts, buildCreativeDecorAssets, buildCreativeTemplates, buildDesignDocument,
  buildImagePdf, buildLivingMemoryConfig, buildMagicLayout, buildMemoryGlobeData, buildMemoryRoomDisplay, buildRamadanEidFilm,
  buildTravelFilm, buildWeddingFilm, cameraAt, changeExportAspect, checkEditReservation, checkOptimisticSave, checkPrintResolution, cinemaExpectedPosition,
  cinemaSyncDecision, cinemaSyncPayload, collageLayoutToDocument, COLLAGE_LAYOUTS, commitFilmHistory, commitHistory, composeFilm, composeFilmAlternatives,
  computeAudioMixAt, createAudioTrack, createAutosaveState, createBlankCreativeDocument, createBlankLayer, createCinemaSession, createFilmRenderJob,
  createHistory, createInteractiveElement, createMemoryBookDocument, createPhotoElement, createTextElement, creativeCatalogCounts, creativeTemplate, curvedTextGlyphs, defaultCompositionRules,
  defaultImageAdjustments, defaultMemoryRoomConfig, defaultPrintSpec, defaultTextStyle, documentFingerprint, duplicateLayers, duplicatePage, effectiveAdjustments,
  exportDimensionsForAspect, extractMediaReferences, FILM_ASPECT_RATIOS, FILM_DEVICE_LIMITS, FILM_SCENE_TYPES, FILM_TEMPLATES, FILM_TRANSITIONS, FILTER_PRESETS,
  FONT_FAMILIES, FRAME_DEFINITIONS, fromScrapbookDocument, generateMagicLayouts, giftVisibilityForRecipient, groupLayers, hitTestPage, IDENTITY_COLOR_MATRIX,
  inspectPdf, instantiateCreativeTemplate, INTERACTIVE_OBJECTS, jpegInfo, layoutToLayers, LIVING_MEMORY_EFFECTS, MAGIC_STYLES, maskSvgPath, MASK_DEFINITIONS,
  mergeOfflineChanges, normalizeCreativeDocument, normalizeMutationQueue, normalizePrintSpec, noteLocalChange, noteSaveConflict, noteSaveFailure, noteSaveStart,
  noteSaveSuccess, pageTransitionPreset, planCreativeDocumentExport, planFilmExport, planVersionRetention, previewSteps, printGeometry, projectGlobePoint,
  redoFilmHistory, redoHistory, removeLayers, removePage, renderPlanForDocument, renderPlanForPage, reorderLayer, reorderPages, reorderScenes,
  resolveFontFamily, resolveInteractionAccess, resolveMergeConflict, resolveTextDirection, restoreFromSnapshot, sanitizeCreativeAnalyticsEvent,
  sanitizeInteractiveForPersistence, scrubTimeline, setLayerLocked, setLayerVisible, setSceneDuration, shouldAutosave, shouldCreateSnapshot, snapTransform,
  temporaryFilesToCleanup, toScrapbookDocument, TYPOGRAPHY_PRESETS, transitionCinemaSession, transitionFilmRenderJob, trimSceneMedia, undoFilmHistory, undoHistory,
  ungroupLayer, updateLayerTransform, validateCardDraft, validateFilmAudio, validateGiftAssembly, validateInvitationDraft, validatePrintProject,
  validateTextStyleForText, visualRegressionFixture, wrapText, GIFT_ARCHETYPES, CARD_CATEGORIES, INVITATION_EVENT_TYPES, ANIMATION_PRESETS, BOOK_ANIMATION_PRESETS,
  MEMORY_ROOM_OBJECTS, CREATIVE_TEMPLATE_COUNTS, PAGE_TRANSITION_PRESETS,
} from '../src/index';

function sampleDoc() {
  const doc = createBlankCreativeDocument({ kind: 'collage', title: 'Test collage', presetKey: 'portrait', width: 360, height: 450 });
  doc.id = 'cd_test';
  const photo = createPhotoElement('media_1', { transform: { x: 0.1, y: 0.1, width: 0.4, height: 0.4, rotation: 0 }, maskKey: 'arch', frameKey: 'frame-arch', focalPoint: { x: 0.4, y: 0.6 } });
  photo.adjustments = { ...defaultImageAdjustments(), warmth: 20, contrast: 10 };
  photo.filterKey = 'golden-memories';
  const text = createTextElement('Our story', { transform: { x: 0.1, y: 0.6, width: 0.8, height: 0.15, rotation: 0 }, style: { fontSize: 30, color: '#392330' } });
  const layers = [createBlankLayer(photo, 'Hero photo'), createBlankLayer(text, 'Title')];
  layers[0]!.id = 'ly_photo';
  layers[1]!.id = 'ly_text';
  doc.pages[0]!.layers = layers;
  return normalizeCreativeDocument(doc).document;
}

const PHOTO_SIZES = [
  { id: 'p1', width: 1600, height: 1200, focalPoint: { x: 0.4, y: 0.4 } },
  { id: 'p2', width: 1200, height: 1600, focalPoint: { x: 0.6, y: 0.4 } },
  { id: 'p3', width: 1200, height: 1200 },
  { id: 'p4', width: 1600, height: 900 },
  { id: 'p5', width: 1000, height: 1500 },
  { id: 'p6', width: 1200, height: 1600 },
];

describe('Creative document model', () => {
  it('normalizes untrusted input into bounded v2 documents', () => {
    const { document, issues } = normalizeCreativeDocument({
      schemaVersion: 99, id: 'bad id', title: 'x'.repeat(300), kind: 'scrapbook',
      canvas: { width: 10, height: 999999, background: { type: 'solid', color: 'javascript:alert(1)' } },
      pages: [{ id: 'p1', layers: [
        { id: 'dup', kind: 'element', element: { type: 'text', text: 'hello', x: 0.9, y: 0.9, width: 0.5, height: 0.5, fontSize: 9999, color: 'url(x)' } },
        { id: 'dup', kind: 'element', element: { type: 'photo', mediaId: 'bad id!!', maskKey: 'heart' } },
        { id: 'bad', kind: 'element', element: { type: 'unknown' } },
        { id: 'grp', kind: 'group', children: [{ id: 'child', kind: 'element', element: { type: 'shape', shape: 'heart' } }] },
      ] }, { id: 'p1', layers: [] }],
    });
    expect(document.schemaVersion).toBe(2);
    expect(document.canvas.width).toBe(64);
    expect(document.canvas.height).toBe(20000);
    expect(document.canvas.background.color).toBe('#FAF3EA');
    expect(document.title.length).toBe(160);
    expect(document.pages[0]!.layers.length).toBe(3);
    const flat = allLayers(document.pages[0]!.layers);
    const textLayer = flat.find((l) => l.element?.type === 'text')!;
    if (textLayer.element?.type === 'text') {
      expect(textLayer.element.transform.x + textLayer.element.transform.width).toBeLessThanOrEqual(1.0000001);
      expect(textLayer.element.style.fontSize).toBe(480);
      expect(textLayer.element.style.color).toBe('#392330');
    }
    const photoLayer = flat.find((l) => l.element?.type === 'photo')!;
    if (photoLayer.element?.type === 'photo') expect(photoLayer.element.mediaId).toBeNull();
    expect(issues.length).toBeGreaterThan(0);
  });

  it('converts legacy scrapbook v1 documents and extracts media references', () => {
    const legacy = {
      schemaVersion: 1 as const, backgroundKey: 'paper-ivory', elements: [
        { id: 'p1', type: 'photo' as const, x: 0.1, y: 0.1, w: 0.5, h: 0.4, rotation: 0, z: 1, opacity: 1, mediaId: 'm1', voiceMediaId: 'v1', memoryId: 'mem1', crop: { x: 0, y: 0, scale: 1.5 }, frameKey: 'frame-arch' },
        { id: 't1', type: 'text' as const, x: 0.1, y: 0.6, w: 0.8, h: 0.1, rotation: 0, z: 2, opacity: 1, text: 'Hello', fontFamily: 'serif' as const, fontSize: 24 },
      ],
    };
    const doc = fromScrapbookDocument(legacy, { kind: 'scrapbook', title: 'Legacy' });
    expect(doc.pages[0]!.layers.length).toBe(2);
    const refs = extractMediaReferences(doc);
    expect(refs.mediaIds).toEqual(['m1', 'v1']);
    expect(refs.memoryIds).toEqual(['mem1']);
    const back = toScrapbookDocument(doc);
    expect(back.elements.some((e) => e.type === 'photo' && e.mediaId === 'm1')).toBe(true);
    expect(back.elements.some((e) => e.type === 'text' && e.text === 'Hello')).toBe(true);
  });

  it('supports layer editing, grouping, locking, ordering, duplication and deletion', () => {
    let doc = sampleDoc();
    const pageId = doc.pages[0]!.id;
    doc = addLayer(doc, pageId, createBlankLayer(createPhotoElement('media_2', { transform: { x: 0.55, y: 0.1, width: 0.35, height: 0.35, rotation: 0 } }), 'Second'));
    expect(doc.pages[0]!.layers.length).toBe(3);
    doc = setLayerLocked(doc, pageId, 'ly_photo', true);
    expect(allLayers(doc.pages[0]!.layers).find((l) => l.id === 'ly_photo')!.locked).toBe(true);
    doc = setLayerVisible(doc, pageId, 'ly_text', false);
    expect(allLayers(doc.pages[0]!.layers).find((l) => l.id === 'ly_text')!.visible).toBe(false);
    doc = reorderLayer(doc, pageId, 'ly_photo', 'front');
    expect(doc.pages[0]!.layers[doc.pages[0]!.layers.length - 1]!.id).toBe('ly_photo');
    const dup = duplicateLayers(doc, pageId, ['ly_photo']);
    expect(dup.newIds.length).toBe(1);
    expect(dup.document.pages[0]!.layers.length).toBe(4);
    const grouped = groupLayers(dup.document, pageId, ['ly_photo', dup.newIds[0]!], 'Pair');
    expect(grouped.groupId).toBeTruthy();
    expect(grouped.document.pages[0]!.layers.some((l) => l.kind === 'group' && l.children.length === 2)).toBe(true);
    const ungrouped = ungroupLayer(grouped.document, pageId, grouped.groupId!);
    expect(ungrouped.pages[0]!.layers.some((l) => l.kind === 'group')).toBe(false);
    expect(allLayers(removeLayers(ungrouped, pageId, ['ly_text']).pages[0]!.layers).some((l) => l.id === 'ly_text')).toBe(false);
  });

  it('hit-tests transformed/rotated elements and respects visibility', () => {
    const doc = sampleDoc();
    const page = doc.pages[0]!;
    expect(hitTestPage(page, { x: 0.3, y: 0.3 }, doc.canvas)?.layer.id).toBe('ly_photo');
    expect(hitTestPage(page, { x: 0.9, y: 0.05 }, doc.canvas)).toBeNull();
    const rotated = updateLayerTransform(doc, page.id, 'ly_photo', { rotation: 45 });
    expect(hitTestPage(rotated.pages[0]!, { x: 0.11, y: 0.11 }, rotated.canvas)?.layer.id).not.toBe('ly_photo');
    expect(hitTestPage(rotated.pages[0]!, { x: 0.3, y: 0.3 }, rotated.canvas)?.layer.id).toBe('ly_photo');
    const hidden = setLayerVisible(doc, page.id, 'ly_photo', false);
    expect(hitTestPage(hidden.pages[0]!, { x: 0.3, y: 0.3 }, hidden.canvas)?.layer.id).not.toBe('ly_photo');
  });

  it('snaps, aligns, undo/redo and page operations work', () => {
    let doc = sampleDoc();
    const pageId = doc.pages[0]!.id;
    const layer = doc.pages[0]!.layers[0]!;
    const proposed = { ...layer.element!.transform, x: 0.006, y: 0.1 };
    const snapped = snapTransform(doc.pages[0]!, layer.id, proposed, 0.02);
    expect(snapped.transform.x).toBe(0);
    expect(snapped.guides.some((g) => g.axis === 'x' && g.kind === 'page')).toBe(true);
    doc = addLayer(doc, pageId, createBlankLayer(createTextElement('Two', { transform: { x: 0.3, y: 0.7, width: 0.2, height: 0.1, rotation: 0 } }), 'Two'));
    const secondId = doc.pages[0]!.layers[1]!.id;
    doc = alignLayers(doc, pageId, ['ly_photo', secondId], 'left');
    expect(doc.pages[0]!.layers[1]!.element!.transform.x).toBeCloseTo(0.1, 5);
    let history = createHistory(sampleDoc(), 3);
    history = commitHistory(history, doc, 'move');
    const undone = undoHistory(history);
    expect(undone.present.pages[0]!.layers.length).toBe(history.past[0]!.pages[0]!.layers.length);
    expect(redoHistory(undone).present.pages[0]!.layers.length).toBe(history.present.pages[0]!.layers.length);
    const addedPage = addPage(doc, { name: 'Page 2' });
    expect(addedPage.document.pages.length).toBe(2);
    const dupPage = duplicatePage(addedPage.document, addedPage.pageId);
    expect(dupPage.document.pages.length).toBe(3);
    expect(removePage(dupPage.document, dupPage.pageId!).pages.length).toBe(2);
    expect(reorderPages(addedPage.document, [addedPage.pageId, addedPage.document.pages[0]!.id]).pages[0]!.id).toBe(addedPage.pageId);
  });

  it('adapts aspect ratios without stretching and shares preview/export arithmetic', () => {
    const doc = sampleDoc();
    const result = adaptDocumentToAspect(doc, 640, 360, 'contain');
    expect(result.document.canvas.width).toBe(640);
    expect(result.document.canvas.height).toBe(360);
    expect(doc.canvas.width).toBe(360);
    const photo = allLayers(result.document.pages[0]!.layers).find((l) => l.element?.type === 'photo')!.element!;
    const oldRatio = (0.4 * 360) / (0.4 * 450);
    const newRatio = (photo.transform.width * 640) / (photo.transform.height * 360);
    expect(Math.abs(newRatio - oldRatio)).toBeLessThan(0.02);
    const changed = changeExportAspect(doc, '16:9', 'contain');
    expect(changed.originalPreserved).toBe(true);
    expect(changed.document.canvas.height).toBeLessThan(changed.document.canvas.width);
    const preview = renderPlanForPage(doc, 0, { targetWidthPx: 360, variant: 'preview' });
    const exported = renderPlanForPage(doc, 0, { targetWidthPx: 2160, variant: 'export' });
    expect(exported.widthPx / preview.widthPx).toBe(6);
    expect(exported.layers[0]!.boundsPx.width / preview.layers[0]!.boundsPx.width).toBeCloseTo(6, 4);
    expect(exported.layers[1]!.text!.fontSizePx / preview.layers[1]!.text!.fontSizePx).toBeCloseTo(6, 4);
    expect(renderPlanForDocument(doc).length).toBe(1);
    expect(visualRegressionFixture(doc, { widthPx: 360 })).toEqual(visualRegressionFixture(doc, { widthPx: 360 }));
    const plan = planCreativeDocumentExport(doc, { format: 'png', resolution: '1080p' });
    expect(plan.supported).toBe(true);
    expect(plan.requiresDeviceRendering).toBe(true);
    expect(exportDimensionsForAspect('9:16', '1080p')).toEqual({ width: 1080, height: 1920, aspect: '9:16' });
  });
});

function validateArabicText() { return validateTextStyleForText('قصةنا', defaultTextStyle({ fontKey: 'cormorant' })); }

describe('Typography, photograph pipeline, masks and print checks', () => {
  it('ships licensed OFL fonts, presets, RTL/Arabic handling, wrapping and curved text', () => {
    expect(Object.keys(FONT_FAMILIES).length).toBeGreaterThanOrEqual(4);
    expect(Object.values(FONT_FAMILIES).every((f) => f.license.license === 'SIL Open Font License 1.1' && f.bundled)).toBe(true);
    expect(TYPOGRAPHY_PRESETS.length).toBeGreaterThanOrEqual(16);
    const cats = new Set(TYPOGRAPHY_PRESETS.map((p) => p.category));
    for (const c of ['wedding', 'romantic', 'travel', 'anniversary', 'ramadan', 'eid', 'minimal', 'vintage', 'editorial']) expect(cats.has(c as never)).toBe(true);
    expect(resolveTextDirection('Our story')).toBe('ltr');
    expect(resolveTextDirection('قصة')).toBe('rtl');
    expect(resolveTextDirection('Our قصة', 'ltr')).toBe('ltr');
    expect(resolveFontFamily('jakarta', 'bold')).toBe('PlusJakartaSans_700Bold');
    expect(applyTypographyPreset({}, 'arabic-body').direction).toBe('rtl');
    expect(wrapText('A long line of text that should wrap neatly inside a narrow column', 120, { fontSize: 16, letterSpacing: 0, fontWeight: 'regular' }).lines.length).toBeGreaterThan(1);
    expect(curvedTextGlyphs('Love', 80, -60).length).toBe(4);
    expect(validateArabicText().warnings.length).toBeGreaterThan(0);
  });

  it('ships original filters, masks, frames and print resolution checks', () => {
    const requiredFilters = ['wedding-ivory', 'golden-memories', 'soft-romance', 'vintage-film', 'midnight-blue', 'warm-home', 'travel-editorial', 'botanical', 'ramadan-lantern', 'timeless-bw'];
    expect(FILTER_PRESETS.map((f) => f.key)).toEqual(requiredFilters);
    expect(FILTER_PRESETS.every((f) => f.provenance.includes('Original NOOR') && f.license.length > 0)).toBe(true);
    const requiredMasks = ['rectangle', 'rounded_rectangle', 'circle', 'oval', 'heart', 'arch', 'polaroid', 'film_strip', 'botanical', 'torn_paper', 'islamic_geometric', 'custom_path'];
    expect(MASK_DEFINITIONS.map((m) => m.key)).toEqual(requiredMasks);
    for (const mask of requiredMasks) expect(maskSvgPath(mask, 200, 150)!.length, mask).toBeGreaterThan(5);
    expect(FRAME_DEFINITIONS.length).toBeGreaterThanOrEqual(12);
    expect(checkPrintResolution({ width: 2400, height: 3000 }, 4, 5, 300).status).toBe('ok');
    expect(checkPrintResolution({ width: 600, height: 800 }, 8, 10, 300).status).toBe('warning');
    expect(checkPrintResolution(null, 4, 5).status).toBe('warning');
    const neutral = adjustmentsToColorMatrix(defaultImageAdjustments(), null);
    expect(neutral.every((v, i) => Math.abs(v - IDENTITY_COLOR_MATRIX[i]!) < 1e-6)).toBe(true);
    expect(effectiveAdjustments({ saturation: -20 }, 'timeless-bw').saturation).toBe(-100);
  });
});

describe('Magic Layouts, collage catalog, templates and assets', () => {
  it('generates deterministic bounded layouts with alternatives and focal points', () => {
    const layouts = generateMagicLayouts({ photos: PHOTO_SIZES, aspect: '4:5', includeText: true, text: { title: 'Our day', date: '2026' }, seed: 7 });
    expect(layouts.length).toBeGreaterThanOrEqual(4);
    expect(new Set(layouts.map((l) => l.key)).size).toBe(layouts.length);
    for (const layout of layouts) {
      expect(layout.slots.length).toBe(PHOTO_SIZES.length);
      for (const slot of layout.slots) {
        expect(slot.rect.x).toBeGreaterThanOrEqual(0);
        expect(slot.rect.y).toBeGreaterThanOrEqual(0);
        expect(slot.rect.x + slot.rect.width).toBeLessThanOrEqual(1.001);
        expect(slot.rect.y + slot.rect.height).toBeLessThanOrEqual(1.001);
      }
      expect(layout.slots[0]!.focalPoint).toEqual({ x: 0.4, y: 0.4 });
      expect(layout.textSlots.some((t) => t.role === 'title')).toBe(true);
    }
    const again = buildMagicLayout({ style: 'editorial', photos: PHOTO_SIZES, aspect: '4:5', seed: 7 });
    expect(again).toEqual(buildMagicLayout({ style: 'editorial', photos: PHOTO_SIZES, aspect: '4:5', seed: 7 }));
    expect(MAGIC_STYLES.length).toBeGreaterThanOrEqual(15);
    expect(layoutToLayers(again, PHOTO_SIZES.map((p) => `media_${p.id}`), { title: 'Our day' }).filter((l) => l.element?.type === 'photo').length).toBe(6);
  });

  it('ships 100 distinct collage layouts across 10 families', () => {
    const layouts = buildCollageLayouts();
    expect(layouts.length).toBe(100);
    expect(COLLAGE_LAYOUTS.length).toBe(100);
    expect(new Set(layouts.map((l) => l.key)).size).toBe(100);
    expect(new Set(layouts.map((l) => l.family)).size).toBe(10);
    expect(new Set(layouts.map((l) => JSON.stringify(l.slots.map((s) => [s.x.toFixed(3), s.y.toFixed(3), s.width.toFixed(3), s.height.toFixed(3)])))).size).toBe(100);
    for (const layout of layouts) {
      expect(layout.slots.length).toBe(layout.photoCount);
      expect(layout.slots.every((s) => s.width > 0.02 && s.height > 0.02 && s.x >= 0 && s.y >= 0 && s.x + s.width <= 1.001 && s.y + s.height <= 1.001)).toBe(true);
    }
    const doc = collageLayoutToDocument(layouts[0]!, ['m1', 'm2', 'm3']);
    expect(doc.pages[0]!.layers.length).toBe(layouts[0]!.photoCount);
    expect(applyCollageLayout(layouts[0]!, ['m1', 'm2', 'm3']).length).toBe(layouts[0]!.photoCount);
  });

  it('builds the full versioned template inventory and instantiates every category', () => {
    const templates = buildCreativeTemplates();
    const expected = { scrapbook_page: 150, scrapbook_cover: 50, collage: 100, wedding: 50, anniversary: 50, love_card: 50, ramadan: 30, eid: 30, travel: 30, invitation: 30, film: 25, annual_recap: 20, gift: 20 };
    expect(templates.length).toBe(635);
    expect(CREATIVE_TEMPLATE_COUNTS).toEqual(expected);
    for (const [category, count] of Object.entries(expected)) expect(templates.filter((t) => t.category === category).length, category).toBe(count);
    expect(new Set(templates.map((t) => t.key)).size).toBe(templates.length);
    expect(templates.every((t) => t.licensing.provenance.length > 0 && t.licensing.license.length > 0 && t.version >= 1)).toBe(true);
    expect(templates.every((t) => t.editablePlaceholders.length > 0 && t.supportedDimensions.length > 0 && t.preview.motifKey.length > 0)).toBe(true);
    const counts = creativeCatalogCounts();
    expect(counts.totalDecorAssets).toBeGreaterThanOrEqual(300);
    expect(counts.filmTemplates).toBe(25);
    expect(counts.collageLayouts).toBe(100);
    const representativeKeys = [
      templates.find((t) => t.engine.kind === 'scrapbook_legacy')!.key, 'creative-page-editorial-01', 'creative-cover-01', 'collage-grid-02-1', 'wedding-layout-01',
      'wedding-design-01', 'anniversary-layout-01', 'anniversary-design-01', 'travel-layout-01', 'travel-design-01', 'invitation-nikah-01', 'love-card-i-love-you-01',
      'ramadan-design-01', 'eid-design-01', 'annual-template-01', 'gift-box-of-memories-01', templates.find((t) => t.category === 'film')!.key,
    ];
    for (const key of representativeKeys) {
      const tpl = creativeTemplate(key);
      expect(tpl, key).toBeTruthy();
      const inst = instantiateCreativeTemplate(key, { title: 'Test', mediaIds: ['m1', 'm2', 'm3'], text: { title: 'Our story', date: '2026' } });
      expect(inst, key).toBeTruthy();
      expect(inst!.document || inst!.filmTemplateKey || inst!.giftConfig || inst!.annualConfig).toBeTruthy();
      if (inst!.document) expect(inst!.document.metadata.template?.key).toBe(key);
    }
    expect(buildDesignDocument({ kind: 'card', title: 'Card', aspect: '4:5', style: 'arch', palette: ['#FAF3EA', '#C4A16D', '#392330', '#624B43'], motifKey: 'heart', titlePlaceholder: 'Our card', messagePlaceholder: 'A message', datePlaceholder: '2026' }).pages[0]!.layers.length).toBeGreaterThan(3);
  });

  it('adds original searchable decorative assets with provenance', () => {
    const assets = buildCreativeDecorAssets();
    expect(assets.length).toBeGreaterThanOrEqual(80);
    expect(new Set(assets.map((a) => a.key)).size).toBe(assets.length);
    expect(assets.every((a) => a.provenance.includes('Original NOOR') && a.license.length > 0 && a.tags.length > 0)).toBe(true);
    const kinds = new Set(assets.map((a) => a.kind));
    for (const kind of ['botanical', 'ribbon', 'envelope', 'gift_box', 'paper_texture', 'islamic_geometric', 'travel_illustration', 'eid_decoration', 'wedding_decoration']) expect(kinds.has(kind)).toBe(true);
  });
});

describe('Interactive scrapbook objects and animated books', () => {
  it('registers all interactive types with static fallbacks and sealed capsule gating', () => {
    expect(INTERACTIVE_OBJECTS.map((o) => o.type)).toEqual(['envelope', 'expandable_photo', 'film_frame', 'voice_note', 'postcard', 'memory_ticket', 'decorative_flower', 'timeline_marker', 'sealed_capsule']);
    expect(INTERACTIVE_OBJECTS.every((o) => o.staticFallback.length > 20 && o.provenance.includes('Original NOOR'))).toBe(true);
    const sealed = createInteractiveElement({ type: 'sealed_capsule', title: 'Our capsule', refs: { capsuleId: 'cap1', memoryId: 'leak', mediaId: 'leak' }, revealText: 'secret contents' });
    expect(sealed.revealText).toBeNull();
    expect(sealed.refs).toEqual({ capsuleId: 'cap1', mediaId: null, voiceMediaId: null, memoryId: null, milestoneId: null, letterId: null });
    expect(sanitizeInteractiveForPersistence(sealed).revealText).toBeNull();
    expect(resolveInteractionAccess(sealed, { authorized: true, serverAuthorized: false }).allowed).toBe(false);
    expect(resolveInteractionAccess(sealed, { authorized: true, serverAuthorized: true, opened: false }).reason).toBe('sealed_until_open');
    expect(resolveInteractionAccess(sealed, { authorized: true, serverAuthorized: true, opened: true }).allowed).toBe(true);
    const envelope = createInteractiveElement({ type: 'envelope', title: 'A letter', refs: { memoryId: 'mem1' } });
    expect(resolveInteractionAccess(envelope, { authorized: false }).allowed).toBe(false);
    expect(resolveInteractionAccess(envelope, { authorized: true }).allowed).toBe(true);
  });

  it('builds lazy, reduced-motion-aware animated book reading plans', () => {
    expect(PAGE_TRANSITION_PRESETS.length).toBeGreaterThanOrEqual(6);
    expect(pageTransitionPreset('paper-page-turn').prefersReducedMotion).toBe('crossfade');
    expect(BOOK_ANIMATION_PRESETS.every((p) => p.reducedMotion === 'static')).toBe(true);
    const book = createMemoryBookDocument({ title: 'Our Book', coverMediaId: 'cover1', pages: Array.from({ length: 8 }, (_, i) => ({ name: `P${i + 2}`, text: `Page ${i + 2}`, mediaId: `m${i}` })) });
    expect(book.pages.length).toBe(9);
    const plan = buildBookReadingPlan(book, { currentPageId: book.pages[4]!.id, windowSize: 1 });
    expect(plan.mode).toBe('animated');
    expect(plan.mountedPageIds.length).toBe(3);
    expect(plan.pages.every((p) => p.transitionDurationMs > 0)).toBe(true);
    const staticPlan = buildBookReadingPlan(book, { reduceMotion: true, currentPageId: book.pages[2]!.id });
    expect(staticPlan.mode).toBe('static');
    expect(staticPlan.pages.every((p) => p.transitionDurationMs === 0)).toBe(true);
    expect(staticPlan.accessibilitySummary).toContain('Static reading mode');
  });
});

describe('Film engine, composition and specialty builders', () => {
  it('defines 14 scene types, 15 transitions, camera presets and Living Memories constraints', () => {
    expect(FILM_SCENE_TYPES.length).toBe(14);
    expect(FILM_TRANSITIONS.length).toBe(15);
    expect(FILM_TRANSITIONS.every((t) => t.flashSafe && t.provenance.includes('Original NOOR'))).toBe(true);
    expect(new Set(FILM_TRANSITIONS.map((t) => t.key)).size).toBe(15);
    expect(FILM_TEMPLATES.length).toBe(25);
    expect(new Set(FILM_TEMPLATES.map((t) => t.key)).size).toBe(25);
    expect(FILM_ASPECT_RATIOS.length).toBe(6);
    expect(cameraAt('slow_zoom_in', 1).scale).toBeGreaterThan(cameraAt('slow_zoom_in', 0).scale);
    expect(cameraAt('focus_reveal', 0).blurPx).toBeGreaterThan(0);
    expect(cameraAt('focus_reveal', 1).blurPx).toBe(0);
    expect(LIVING_MEMORY_EFFECTS.some((e) => e.key === 'falling_petals')).toBe(true);
    const lm = buildLivingMemoryConfig({ photoMediaId: 'p1', effects: ['slow_camera', 'falling_petals', 'film_grain'], intensity: 0.6, seed: 4 });
    expect(lm.constraints).toEqual({ animatesFaces: false, simulatesSpeech: false, depictsRealEventAsRecording: false, decorativeOnly: true });
    expect(lm.disclosure).toContain('do not animate people');
    expect(lm.particles.length).toBeGreaterThan(0);
    expect(lm.particles.length).toBeLessThanOrEqual(40);
    expect(buildLivingMemoryConfig({ photoMediaId: 'p1', effects: ['slow_camera', 'falling_petals', 'film_grain'], intensity: 0.6, seed: 4 })).toEqual(lm);
  });

  it('composes deterministic target-length films with silent default audio and alternatives', () => {
    const input = {
      title: 'Our Year', subtitle: 'Aisha & Bilal', coupleNames: 'Aisha & Bilal', date: '2026-01-01', templateKey: 'film-wedding-story',
      aspectRatio: '16:9' as const, targetDurationMs: 60_000,
      media: [
        { id: 'i1', kind: 'photo' as const, mediaId: 'm1', memoryId: 'mem1', title: 'The beginning', caption: 'Where it started', chapter: 'beginnings' as const },
        { id: 'i2', kind: 'photo' as const, mediaId: 'm2', memoryId: 'mem2', chapter: 'special_day' as const },
        { id: 'i3', kind: 'photo' as const, mediaId: 'm3', memoryId: 'mem3', chapter: 'special_day' as const },
        { id: 'i4', kind: 'video' as const, mediaId: 'v1', memoryId: 'mem4', durationMs: 5000, chapter: 'favorites' as const },
        { id: 'i5', kind: 'letter' as const, title: 'A letter', body: 'A short letter to us.', chapter: 'favorites' as const },
        { id: 'i6', kind: 'quote' as const, title: 'Our vow', body: 'We choose each other.', chapter: 'life' as const },
      ],
    };
    const result = composeFilm(input);
    expect(result.timeline.scenes.length).toBeGreaterThan(3);
    expect(result.timeline.durationMs).toBe(60_000);
    expect(result.selectionSummary.targetDurationMs).toBe(60_000);
    expect(result.timeline.audioTracks.length).toBe(0);
    expect(buildAudioMixPlan(result.timeline).silent).toBe(true);
    expect(result.timeline.scenes[0]!.type).toBe('opening_title');
    expect(result.template.key).toBe('film-wedding-story');
    expect(result.timeline.tracks.map((t) => t.kind).sort()).toEqual(['animation', 'audio', 'overlay', 'photo', 'scene', 'text', 'transition', 'video'].sort());
    const again = composeFilm(input);
    expect(again.timeline.scenes.map((s) => [s.type, s.durationMs, s.startMs, s.text.headline, s.text.caption])).toEqual(result.timeline.scenes.map((s) => [s.type, s.durationMs, s.startMs, s.text.headline, s.text.caption]));
    const alts = composeFilmAlternatives(input, 2);
    expect(alts.length).toBe(2);
    expect(alts[0]!.timeline.metadata.variation).not.toBe(alts[1]!.timeline.metadata.variation);
    expect(scrubTimeline(result.timeline, 0).scene?.id).toBe(result.timeline.scenes[0]!.id);
    expect(previewSteps(result.timeline, 5000).length).toBeGreaterThan(2);
  });

  it('edits timeline scenes, trims video, scrubs transitions and supports undo/redo', () => {
    const base = composeFilm({ title: 'Editable', templateKey: 'film-story', targetDurationMs: 30_000, media: [
      { id: 'a', kind: 'photo', mediaId: 'm1', chapter: 'beginnings' }, { id: 'b', kind: 'video', mediaId: 'v1', durationMs: 8000, chapter: 'life' },
    ] }).timeline;
    const sceneId = base.scenes[1]!.id;
    const shorter = setSceneDuration(base, sceneId, 3000);
    expect(shorter.scenes[1]!.durationMs).toBe(3000);
    expect(shorter.durationMs).toBeLessThan(base.durationMs);
    const reordered = reorderScenes(base, [base.scenes[base.scenes.length - 1]!.id, ...base.scenes.slice(0, -1).map((s) => s.id)]);
    expect(reordered.scenes[0]!.endMs).toBe(reordered.scenes[0]!.durationMs);
    const videoScene = base.scenes.find((s) => s.type === 'video_highlight')!;
    const trimmed = trimSceneMedia(base, videoScene.id, videoScene.media[0]!.id, 1000, 4000, true);
    expect(trimmed.scenes.find((s) => s.id === videoScene.id)!.durationMs).toBe(3000);
    let hist = createFilmState(base);
    hist = commitFilmHistory(hist, shorter);
    expect(undoFilmHistory(hist).present.durationMs).toBe(base.durationMs);
    expect(redoFilmHistory(undoFilmHistory(hist)).present.durationMs).toBe(shorter.durationMs);
    const transitionable = base.scenes.find((s, i) => i > 0 && s.transitionIn)!;
    const state = scrubTimeline(base, transitionable.startMs + 10);
    expect(state.transition?.key).toBe(transitionable.transitionIn!.key);
    expect(state.cameraMovement).toBeTruthy();
  });

  it('handles audio mixing, ducking, fades, licence checks and Quran recitation policy', () => {
    const base = composeFilm({ title: 'Audio', templateKey: 'film-story', targetDurationMs: 30_000, media: [{ id: 'a', kind: 'photo', mediaId: 'm1', chapter: 'life' }] }).timeline;
    const narration = createAudioTrack({ kind: 'narration', mediaId: 'n1', startMs: 2000, durationMs: 8000, volume: 1 });
    const music = createAudioTrack({ kind: 'licensed', mediaId: 'mu1', startMs: 0, durationMs: 20_000, volume: 0.5, license: 'CC0 original', isMusic: true, duckUnderNarration: true });
    const withAudio = { ...base, audioTracks: [narration, music] };
    expect(computeAudioMixAt(withAudio, 3000).find((e) => e.trackId === music.id)!.ducked).toBe(true);
    expect(computeAudioMixAt(withAudio, 3000).find((e) => e.trackId === music.id)!.gain).toBeLessThan(0.5);
    expect(computeAudioMixAt(withAudio, 100).find((e) => e.trackId === music.id)!.gain).toBeLessThan(0.5);
    expect(validateFilmAudio([createAudioTrack({ kind: 'licensed', mediaId: 'x', license: null, isMusic: true })]).some((i) => i.includes('licence'))).toBe(true);
    const quran = createAudioTrack({ kind: 'quran_recitation', mediaId: 'q', label: 'Quran recitation', isMusic: false });
    expect(validateFilmAudio([quran, createAudioTrack({ kind: 'licensed', mediaId: 'mu', license: 'LIC', isMusic: true })]).some((i) => i.includes('Quran'))).toBe(true);
    const seasonal = buildRamadanEidFilm({ templateKey: 'film-first-ramadan', title: 'Ramadan', media: [{ id: 'p', kind: 'photo', mediaId: 'm1', caption: 'Iftar at home' }], quranRecitation: { mediaId: 'q1', durationMs: 20_000 }, selectedMusic: { mediaId: 'mu', license: 'LIC', durationMs: 20_000 } });
    expect(seasonal.timeline.audioTracks.some((t) => t.kind === 'quran_recitation')).toBe(true);
    expect(seasonal.timeline.audioTracks.some((t) => t.isMusic)).toBe(false);
    expect(seasonal.warnings.some((w) => w.includes('Background music'))).toBe(true);
    expect(seasonal.timeline.metadata.notices.some((n) => n.includes('merit'))).toBe(true);
  });

  it('builds anniversary, wedding, travel and annual films with explicit content only', () => {
    const ann = buildAnniversaryMovie({
      coupleNames: 'Aisha & Bilal', anniversaryDate: '2026-05-01', years: 5, duration: 'standard',
      memories: [
        { id: 'm1', title: 'Early walk', date: '2021-03-02', mediaIds: ['p1'], chapter: 'beginnings' },
        { id: 'm2', title: 'Nikah day', date: '2021-05-01', mediaIds: ['p2'], kind: 'nikah', chapter: 'special_day' },
        { id: 'm3', title: 'Our kitchen', mediaIds: ['p3'], kind: 'travel', chapter: 'life' },
        { id: 'm4', title: 'Favourite', mediaIds: ['p4', 'p5'], favorite: true, voiceMediaId: 'v1', chapter: 'favorites' },
        { id: 'm5', title: 'Future', kind: 'letter', personalMessage: 'To our future.', chapter: 'future' },
      ],
      futureLetters: [{ id: 'l1', title: 'In five years', body: 'Dear us, keep going.', selectedByOwner: true }, { id: 'l2', title: 'Private', body: 'Not selected', selectedByOwner: false }],
      closingMessage: 'Here is to us.',
    });
    expect(ann.timeline.durationMs).toBe(60_000);
    expect(ann.selectionSummary.durationWithinTarget).toBe(true);
    expect(ann.timeline.scenes.some((s) => s.text.body === 'Dear us, keep going.')).toBe(true);
    expect(ann.timeline.scenes.some((s) => s.text.body === 'Not selected')).toBe(false);
    expect(ann.timeline.metadata.notices.some((n) => n.includes('left out'))).toBe(true);
    expect(ann.timeline.scenes.some((s) => s.text.headline === 'Here is to us.')).toBe(true);
    expect(ann.chapters.some((c) => c.key === 'special_day')).toBe(true);
    const shortAnn = buildAnniversaryMovie({ coupleNames: 'A & B', anniversaryDate: '2026-05-01', duration: 'short', memories: [{ id: 'x', title: 'One', mediaIds: ['p1'] }] });
    expect(shortAnn.timeline.durationMs).toBeLessThanOrEqual(30_000);
    expect(shortAnn.warnings.some((w) => w.includes('could not be matched exactly'))).toBe(true);
    const extendedAnn = buildAnniversaryMovie({ coupleNames: 'A & B', anniversaryDate: '2026-05-01', duration: 'extended', memories: [{ id: 'x', title: 'One', mediaIds: ['p1'] }, { id: 'y', title: 'Two', mediaIds: ['p2'] }, { id: 'z', title: 'Three', mediaIds: ['p3'] }] });
    expect(extendedAnn.timeline.durationMs).toBeLessThanOrEqual(120_000);
    expect(extendedAnn.warnings.some((w) => w.includes('could not be matched exactly'))).toBe(true);

    expect(GIFT_ARCHETYPES.length).toBe(8);
    const wedding = buildWeddingFilm({ templateKey: 'film-nikah', coupleNames: 'A & B', date: '2026-05-01', media: [{ id: 'w1', kind: 'photo', mediaId: 'p1', title: 'Nikah', chapter: 'special_day' }], narration: [{ mediaId: 'narr1', label: 'Narration' }], preferences: { palette: ['#FBF6EA', '#C9A86A'], typographyPreset: 'ramadan-card' } });
    expect(wedding.timeline.audioTracks.some((t) => t.kind === 'narration')).toBe(true);
    expect(wedding.timeline.theme.background).toBe('#FBF6EA');
    expect(wedding.warnings.some((w) => w.includes('never assumed'))).toBe(true);

    const travel = buildTravelFilm({
      destination: 'Istanbul', startDate: '2025-04-01', endDate: '2025-04-07',
      media: [{ id: 't1', kind: 'photo', mediaId: 'p1', title: 'Blue Mosque courtyard', caption: 'Morning light' }],
      locations: [{ name: 'Istanbul', country: 'Türkiye', latitude: 41.0082, longitude: 28.9784, date: '2025-04-01' }, { name: 'Üsküdar', country: 'Türkiye', latitude: 41.0222, longitude: 29.0153 }],
      routeAnimation: true, notes: 'Tea by the water.',
    });
    expect(travel.timeline.scenes.some((s) => s.type === 'travel_postcard')).toBe(true);
    expect(travel.timeline.scenes.some((s) => typeof s.metadata.routeLocations === 'string' && String(s.metadata.routeLocations).includes('Üsküdar'))).toBe(true);
    expect(travel.timeline.metadata.notices.some((n) => n.includes('does not track'))).toBe(true);
    const travelNoRoute = buildTravelFilm({ destination: 'Unknown', media: [{ id: 't2', kind: 'photo', mediaId: 'p1' }], locations: [{ name: 'One place' }], routeAnimation: true });
    expect(travelNoRoute.warnings.some((w) => w.includes('not fabricated') || w.includes('needs at least two'))).toBe(true);
    expect(travelNoRoute.timeline.scenes.some((s) => s.metadata.routeLocations)).toBe(false);

    const annual = buildAnnualRecapMovie({
      year: 2026, title: 'Our 2026', coupleNames: 'A & B', targetDurationMs: 60_000,
      items: [
        { id: 'y1', kind: 'photo', eligible: true, date: '2026-02-02', favorite: true, mediaId: 'p1', title: 'Favourite photo' },
        { id: 'y2', kind: 'photo', eligible: true, date: '2025-12-31', mediaId: 'p2', title: 'Last year' },
        { id: 'y3', kind: 'photo', eligible: false, date: '2026-03-01', mediaId: 'p3', title: 'Private ineligible' },
        { id: 'y4', kind: 'travel', eligible: true, date: '2026-06-01', category: 'travel', mediaId: 'p4', title: 'Istanbul' },
        { id: 'y5', kind: 'photo', eligible: true, date: '2026-07-07', category: 'celebrations', mediaId: 'p5', title: 'Eid' },
        { id: 'y6', kind: 'photo', eligible: true, date: '2026-08-08', favorite: true, mediaId: 'p6', title: 'Removed by user' },
      ],
      excludeItemIds: ['y6'], hopesMessage: 'More quiet mornings together.', closingMessage: 'Thank you for this year.',
    });
    expect(annual.timeline.durationMs).toBeLessThanOrEqual(60_000);
    expect(annual.warnings.some((w) => w.includes('could not be matched exactly'))).toBe(true);
    expect(annual.excluded.some((e) => e.id === 'y2' && e.reason === 'wrong_year')).toBe(true);
    expect(annual.excluded.some((e) => e.id === 'y3' && e.reason === 'ineligible')).toBe(true);
    expect(annual.excluded.some((e) => e.id === 'y6' && e.reason === 'manually_excluded')).toBe(true);
    expect(annual.review.length).toBe(annual.timeline.scenes.length);
    expect(annual.notice).toContain('No relationship score is calculated');
    expect(annual.sections.length).toBe(4);
    expect(annual.timeline.scenes.some((s) => s.text.body === 'More quiet mornings together.')).toBe(true);
  });

  it('plans device-safe video exports and runs the render job state machine', () => {
    const timeline = composeFilm({ title: 'Export film', templateKey: 'film-story', targetDurationMs: 30_000, media: [{ id: 'p1', kind: 'photo', mediaId: 'm1', chapter: 'life' }] }).timeline;
    const highPlan = planFilmExport(timeline, { format: 'mp4', resolution: '1080p' }, { platform: 'ios', tier: 'high', nativeModuleAvailable: true, freeStorageBytes: 2_000_000_000 });
    expect(highPlan.supported).toBe(true);
    expect(highPlan.requiredNativeModule).toBe('NoorStudio');
    expect(highPlan.config.videoCodec).toBe('h264');
    expect(highPlan.config.audioCodec).toBe('aac');
    expect(highPlan.config.width % 2).toBe(0);
    expect(highPlan.segments.length).toBe(timeline.scenes.length);
    expect(highPlan.limits.maxDurationMs).toBe(FILM_DEVICE_LIMITS.high.maxDurationMs);
    expect(planFilmExport(timeline, { format: 'mp4', resolution: '4k' }, { platform: 'ios', tier: 'high', nativeModuleAvailable: true }).supported).toBe(false);
    expect(planFilmExport(timeline, { format: 'mp4', resolution: '1080p' }, { platform: 'ios', tier: 'high', nativeModuleAvailable: false }).reason).toBe('native_renderer_unavailable');
    expect(planFilmExport(timeline, { format: 'mp4', resolution: '1080p' }, { platform: 'web', tier: 'high', nativeModuleAvailable: true }).supported).toBe(false);
    expect(planFilmExport(timeline, { format: 'mp4', resolution: '1080p' }, { platform: 'android', tier: 'low', nativeModuleAvailable: true }).reason).toBe('resolution_exceeds_device_limit');
    const jsonPlan = planFilmExport(timeline, { format: 'json', resolution: '720p' }, { platform: 'ios', tier: 'low', nativeModuleAvailable: false });
    expect(jsonPlan.supported).toBe(true);
    expect(jsonPlan.config.videoCodec).toBeNull();
    const longTimeline = { ...timeline, durationMs: 400_000, scenes: Array.from({ length: 20 }, (_, i) => ({ ...timeline.scenes[0]!, id: `s${i}`, startMs: i * 20_000, endMs: (i + 1) * 20_000, durationMs: 20_000 })) };
    expect(planFilmExport(longTimeline, { format: 'mp4', resolution: '720p' }, { platform: 'ios', tier: 'low', nativeModuleAvailable: true }).reason).toBe('duration_exceeds_device_limit');

    let job = createFilmRenderJob('job1', timeline.id, { format: 'mp4', resolution: '1080p' }, 'high', 1000);
    expect(job.status).toBe('queued');
    job = transitionFilmRenderJob(job, { type: 'start' }, 1100);
    expect(job.status).toBe('preparing');
    expect(job.attempts).toBe(1);
    job = transitionFilmRenderJob(job, { type: 'phase', status: 'rendering' }, 1200);
    job = transitionFilmRenderJob(job, { type: 'progress', progress: 42.5 }, 1300);
    job = transitionFilmRenderJob(job, { type: 'progress', progress: 10 }, 1400);
    expect(job.progress).toBe(42.5);
    job = transitionFilmRenderJob(job, { type: 'fail', error: 'out of memory' }, 1500);
    expect(job.status).toBe('failed');
    expect(job.canRetry).toBe(true);
    job = transitionFilmRenderJob(job, { type: 'retry' }, 1600);
    expect(job.status).toBe('queued');
    expect(job.progress).toBe(0);
    job = transitionFilmRenderJob(job, { type: 'start' }, 1700);
    expect(temporaryFilesToCleanup(job).length).toBeGreaterThan(0);
    job = transitionFilmRenderJob(job, { type: 'cancel' }, 1800);
    expect(job.status).toBe('cancelled');
    expect(temporaryFilesToCleanup(job)).toEqual([]);
    let completing = transitionFilmRenderJob(createFilmRenderJob('job2', timeline.id, { format: 'mp4', resolution: '720p' }, 'mid', 2000), { type: 'start' }, 2100);
    completing = transitionFilmRenderJob(completing, { type: 'complete', mediaId: 'media_out', bytes: 1234 }, 5100);
    expect(completing.status).toBe('completed');
    expect(completing.resultMediaId).toBe('media_out');
    expect(completing.phaseTimingsMs.total).toBe(3000);
  });
});

function createFilmState(initial: Parameters<typeof commitFilmHistory>[0]['present']) {
  return { past: [] as typeof initial[], present: initial, future: [] as typeof initial[], max: 30 };
}

describe('Animated cards, invitations, gifts, memory room, cinema and globe', () => {
  it('validates pressure-free cards and original animation presets', () => {
    expect(CARD_CATEGORIES.length).toBe(13);
    expect(ANIMATION_PRESETS.length).toBeGreaterThanOrEqual(10);
    expect(ANIMATION_PRESETS.every((p) => p.provenance.includes('Original NOOR') && p.reducedMotion === 'static')).toBe(true);
    expect(validateCardDraft({ category: 'i_love_you', message: 'Thinking of you today.', requireResponse: false }).pressureFree).toBe(true);
    expect(validateCardDraft({ category: 'i_love_you', message: '' }).ok).toBe(false);
    expect(validateCardDraft({ category: 'dua_for_spouse', message: 'My own words.' }).notices.some((n) => n.includes('never generates'))).toBe(true);
    expect(validateCardDraft({ category: 'ramadan', message: 'Ramadan Mubarak' }).notices.some((n) => n.includes('entirely yours'))).toBe(true);
  });

  it('validates private invitations without public RSVP creation', () => {
    expect(INVITATION_EVENT_TYPES.length).toBe(8);
    const draft = { eventType: 'nikah' as const, title: 'Our Nikah', names: 'Aisha & Bilal', date: '2026-05-01', time: '16:00', venue: 'Family hall', contactDetails: 'Call us', hostNames: 'The families' };
    const res = validateInvitationDraft(draft);
    expect(res.ok).toBe(true);
    expect(res.publicRsvpCreated).toBe(false);
    expect(res.notices.some((n) => n.includes('No public RSVP'))).toBe(true);
    expect(validateInvitationDraft({ ...draft, venue: '' }).ok).toBe(false);
    expect(invitationShareTextSafe(draft)).toContain('Our Nikah');
  });

  it('validates gift assembly, scheduling visibility and policy', () => {
    expect(GIFT_ARCHETYPES.length).toBe(8);
    const now = 1_700_000_000_000;
    const good = validateGiftAssembly({ archetypeKey: 'box_of_memories', title: 'For you', items: [{ id: 'i1', kind: 'photo', mediaId: 'm1', authorized: true }], deliverAt: now + 86_400_000 }, now);
    expect(good.ok).toBe(true);
    expect(good.scheduled).toBe(true);
    expect(good.notices.some((n) => n.includes('sealed gift notice'))).toBe(true);
    expect(validateGiftAssembly({ archetypeKey: 'box_of_memories', title: 'For you', items: [{ id: 'i1', kind: 'photo', authorized: false }] }, now).ok).toBe(false);
    expect(validateGiftAssembly({ archetypeKey: 'personalized_photo_frame', title: 'Frame', items: Array.from({ length: 4 }, (_, i) => ({ id: `i${i}`, kind: 'photo' as const, authorized: true })) }, now).ok).toBe(false);
    expect(giftVisibilityForRecipient({ status: 'scheduled', deliverAt: now + 1000, title: 'Secret title', message: 'Secret message', itemCount: 3 }, false, now)).toEqual({ canViewContents: false, canViewSealedNotice: true, sessionReason: 'sealed_until_delivery' });
    expect(giftVisibilityForRecipient({ status: 'sent', deliverAt: now - 1000, title: 'T', itemCount: 3 }, false, now).canViewContents).toBe(true);
    expect(giftVisibilityForRecipient({ status: 'cancelled', deliverAt: null, title: 'T', itemCount: 0 }, false, now).canViewContents).toBe(false);
  });

  it('builds Memory Room displays from explicitly shared content only', () => {
    expect(MEMORY_ROOM_OBJECTS.length).toBe(11);
    expect(MEMORY_ROOM_OBJECTS.every((o) => o.originalArtwork && o.accessibilityLabel.length > 5)).toBe(true);
    expect(defaultMemoryRoomConfig().objects.length).toBe(11);
    const display = buildMemoryRoomDisplay({
      frames: [{ id: 'f1', memoryId: 'm1', mediaId: 'i1', caption: 'Shared', visibility: 'shared' }, { id: 'f2', memoryId: 'm2', mediaId: 'i2', caption: 'Private', visibility: 'private' }],
      scrapbooks: [{ id: 's1', title: 'Shared', visibility: 'shared', status: 'published' }, { id: 's2', title: 'Private', visibility: 'private', status: 'published' }],
      voiceMemories: [{ id: 'v1', title: 'Shared voice', mediaId: 'a1', shared: true }, { id: 'v2', title: 'Private voice', mediaId: 'a2', shared: false }],
    });
    expect(display.objects.find((o) => o.key === 'wedding_photo_wall')!.count).toBe(1);
    expect(display.objects.find((o) => o.key === 'scrapbook_bookshelf')!.count).toBe(1);
    expect(display.objects.find((o) => o.key === 'voice_memory_player')!.count).toBe(1);
    expect(display.notice).toContain('Private content never appears');
  });

  it('runs synchronized virtual cinema sessions with metadata-only sync', () => {
    let session = createCinemaSession({ id: 'c1', filmId: 'f1', hostUserId: 'u1', now: 1000 });
    expect(session.status).toBe('waiting');
    session = transitionCinemaSession(session, { type: 'join', userId: 'u2', now: 1100 });
    expect(session.participantIds).toEqual(['u1', 'u2']);
    session = transitionCinemaSession(session, { type: 'ready', userId: 'u1', now: 1200 });
    session = transitionCinemaSession(session, { type: 'play', userId: 'u1', positionMs: 0, now: 2000 });
    expect(session.status).toBe('playing');
    expect(cinemaExpectedPosition({ positionMs: 0, playing: true, playbackRate: 1, updatedAt: 2000, serverTime: 2000 }, 5000)).toBe(3000);
    expect(cinemaSyncDecision(3100, 3000, 600).action).toBe('none');
    expect(cinemaSyncDecision(5000, 3000, 600).action).toBe('seek');
    session = transitionCinemaSession(session, { type: 'heartbeat', userId: 'u1', positionMs: 3000, playing: true, now: 5000 });
    expect(session.positionMs).toBe(3000);
    session = transitionCinemaSession(session, { type: 'pause', userId: 'u1', positionMs: 3500, now: 6000 });
    expect(session.playing).toBe(false);
    session = transitionCinemaSession(session, { type: 'seek', userId: 'u2', positionMs: 4000, now: 6200 });
    expect(session.positionMs).toBe(4000);
    session = transitionCinemaSession(session, { type: 'react', userId: 'u2', kind: 'heart', atMs: 4100, now: 6300 });
    expect(session.reactions.length).toBe(1);
    session = transitionCinemaSession(session, { type: 'disconnect', now: 7000 });
    expect(session.status).toBe('reconnecting');
    session = transitionCinemaSession(session, { type: 'reconnect', now: 8000 });
    expect(session.status).toBe('ready');
    const payload = cinemaSyncPayload(session, 'u1');
    expect(payload.mediaStreamedIndependently).toBe(true);
    expect(JSON.stringify(payload)).not.toContain('http');
    session = transitionCinemaSession(session, { type: 'save_memory', memoryId: 'mem9', now: 8500 });
    expect(session.savedExperienceMemoryId).toBe('mem9');
    session = transitionCinemaSession(session, { type: 'end', userId: 'u1', now: 9000 });
    expect(session.status).toBe('ended');
  });

  it('aggregates a private Memory Globe from explicit locations only', () => {
    const globe = buildMemoryGlobeData({
      memories: [
        { id: 'a', label: 'Istanbul', city: 'Istanbul', country: 'Türkiye', precision: 'approximate', latitude: 41.0082, longitude: 28.9784, date: '2025-04-01', memoryId: 'm1', mediaId: 'i1', tripId: 't1' },
        { id: 'b', label: 'Istanbul', city: 'Istanbul', country: 'Türkiye', precision: 'approximate', latitude: 41.0082, longitude: 28.9784, date: '2025-04-01', memoryId: 'm2', mediaId: 'i2', tripId: 't1' },
        { id: 'c', label: 'Makkah', city: 'Makkah', country: 'Saudi Arabia', precision: 'city', date: '2025-04-05', memoryId: 'm3', tripId: 't1' },
        { id: 'd', label: 'Cairo', city: 'Cairo', country: 'Egypt', precision: 'country', date: '2024-01-01' },
      ],
      trips: [{ id: 't1', title: 'Spring trip', destination: 'Istanbul', locationIds: ['b', 'c'] }],
    });
    expect(globe.points.length).toBe(3);
    const istanbul = globe.points.find((p) => p.city === 'Istanbul')!;
    expect(istanbul.memoryCount).toBe(2);
    expect(istanbul.memoryIds).toEqual(['m1', 'm2']);
    expect(globe.points.find((p) => p.city === 'Makkah')!.approximate).toBe(true);
    expect(globe.trips[0]!.connections.length).toBe(1);
    expect(globe.usesPreciseGps).toBe(false);
    expect(globe.notice).toContain('No continuous location tracking');
    expect(buildMemoryGlobeData({ memories: [{ id: 'a', label: 'Istanbul', city: 'Istanbul', date: '2025-04-01', precision: 'approximate', latitude: 41, longitude: 29 }], year: 2024 }).points.length).toBe(0);
    expect(projectGlobePoint({ latitude: 0, longitude: 0 }, 0, 200, 200).x).toBeCloseTo(100, 0);
    expect(projectGlobePoint({ latitude: 0, longitude: 0 }, 0, 200, 200).visible).toBe(true);
    expect(projectGlobePoint({ latitude: 0, longitude: 180 }, 0, 200, 200).visible).toBe(false);
  });
});

function invitationShareTextSafe(draft: Parameters<typeof validateInvitationDraft>[0]) {
  return [draft.title, draft.venue].join(' ');
}

describe('Print Studio, collaboration, analytics and fixtures', () => {
  it('calculates print geometry, validates resolution and builds a valid multi-page JPEG PDF', () => {
    const a4 = printGeometry(defaultPrintSpec({ pageSizeKey: 'a4', bleedMm: 3, marginMm: 10, safeAreaMm: 5, dpi: 300 }));
    expect(a4.mediaBoxPt.width).toBeGreaterThan(590);
    expect(a4.pixelWidth).toBeGreaterThan(2400);
    expect(a4.safeAreaNormalized.x).toBeGreaterThan(0);
    expect(a4.safeAreaMm.width).toBeLessThan(210);
    expect(printGeometry(defaultPrintSpec({ pageSizeKey: 'letter', dpi: 300 })).trimMm.width).toBeCloseTo(215.9, 1);
    expect(normalizePrintSpec({ pageSizeKey: 'custom', widthMm: 200, heightMm: 200, dpi: 300 }).widthMm).toBe(200);
    const doc = sampleDoc();
    const validation = validatePrintProject(defaultPrintSpec({ pageSizeKey: 'a4' }), { document: doc, mediaDimensions: { media_1: { width: 800, height: 800 } } });
    expect(validation.valid).toBe(true);
    expect(validation.mediaChecks.length).toBeGreaterThan(0);
    expect(validation.mediaChecks[0]!.status).not.toBe('ok');
    expect(validation.warnings.length).toBeGreaterThan(0);
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x02, 0x00, 0x03, 0x01, 0x01, 0x11, 0x00, 0xff, 0xd9]);
    expect(jpegInfo(jpeg)).toEqual({ width: 3, height: 2, components: 1, bits: 8 });
    const pdf = buildImagePdf([{ jpeg }, { jpeg }, { jpeg, widthPt: 612, heightPt: 792 }], { title: 'Our Book' });
    const info = inspectPdf(pdf);
    expect(info.validHeader).toBe(true);
    expect(info.pageCount).toBe(3);
    expect(info.hasXref).toBe(true);
    expect(info.hasEof).toBe(true);
    expect(info.imageCount).toBe(3);
    expect(info.mediaBoxes.length).toBe(3);
    expect(buildImagePdf([{ jpeg }])).toEqual(buildImagePdf([{ jpeg }]));
    expect(() => buildImagePdf([])).toThrow();
    const plan = planCreativeDocumentExport(doc, { format: 'pdf', aspect: 'a4', dpi: 300 });
    expect(plan.printSpec?.dpi).toBe(300);
    expect(plan.sharedRenderPlan).toBe(true);
  });

  it('supports snapshot policies, optimistic saves, three-way merge, reservations and autosave', () => {
    const base = sampleDoc();
    const changed = updateLayerTransform(base, base.pages[0]!.id, 'ly_photo', { x: 0.2 });
    expect(shouldCreateSnapshot(null, base, { reason: 'autosave', lastSnapshotAt: 0, now: 1000 }).create).toBe(true);
    expect(shouldCreateSnapshot(base, base, { reason: 'autosave', lastSnapshotAt: 0, now: 1000 }).create).toBe(false);
    expect(shouldCreateSnapshot(base, changed, { reason: 'autosave', lastSnapshotAt: 999_000, now: 1_000_000, intervalMs: 12_000 }).create).toBe(false);
    expect(shouldCreateSnapshot(base, changed, { reason: 'manual', lastSnapshotAt: 999_000, now: 1_000_000 }).create).toBe(true);
    const snapshot = { id: 'v1', projectId: 'p1', documentId: 'd1', pageId: null, version: 1, fingerprint: documentFingerprint(base), createdAt: 1000, createdBy: 'u1', note: null, kind: 'manual' as const, important: true, document: base, stats: { pages: 1, layers: 2, bytes: 100 } };
    const retention = planVersionRetention([snapshot, { ...snapshot, id: 'v2', version: 2, kind: 'autosave', important: false, createdAt: 2000 }, { ...snapshot, id: 'v3', version: 3, kind: 'autosave', important: false, createdAt: 3000 }], { maxVersions: 2 });
    expect(retention.keepIds).toContain('v1');
    expect(retention.pruneIds).not.toContain('v1');
    const restored = restoreFromSnapshot({ ...base, version: 5 }, { document: base, version: 1 });
    expect(restored.document.version).toBe(6);
    expect(restored.note).toContain('v1');
    expect(checkOptimisticSave(1, { ...base, version: 2 }, changed).code).toBe('version_conflict');
    expect(checkOptimisticSave(2, { ...base, version: 2 }, base).code).toBe('no_change');
    expect(checkOptimisticSave(2, { ...base, version: 2 }, changed).ok).toBe(true);
    const local = updateLayerTransform(base, base.pages[0]!.id, 'ly_photo', { x: 0.25 });
    const remote = updateLayerTransform(base, base.pages[0]!.id, 'ly_text', { x: 0.15 });
    const merged = mergeOfflineChanges(base, local, remote);
    expect(merged.requiresConfirmation).toBe(true);
    expect(merged.conflicts.length).toBe(1);
    const resolved = resolveMergeConflict(merged, [{ conflictIndex: 0, choice: 'local' }], local, remote);
    expect(resolved.remainingConflicts).toBe(0);
    expect(allLayers(resolved.document.pages[0]!.layers).find((l) => l.id === 'ly_photo')!.element!.transform.x).toBeCloseTo(0.25, 5);
    const addedLocal = addPage(base, { name: 'Local page' }).document;
    const auto = mergeOfflineChanges(base, addedLocal, remote);
    expect(auto.requiresConfirmation).toBe(false);
    expect(auto.document.pages.length).toBe(2);
    expect(allLayers(auto.document.pages[0]!.layers).find((l) => l.id === 'ly_text')!.element!.transform.x).toBeCloseTo(0.15, 5);
    expect(checkEditReservation({ lockedBy: null, expiresAt: null, userId: 'u1', now: 1000 }).canEdit).toBe(true);
    expect(checkEditReservation({ lockedBy: 'u2', expiresAt: 200_000, userId: 'u1', now: 1000 }).lockedByOther).toBe(true);
    expect(checkEditReservation({ lockedBy: 'u2', expiresAt: 1000, userId: 'u1', now: 100_000 }).canEdit).toBe(true);
    expect(checkEditReservation({ lockedBy: 'u1', expiresAt: 200_000, userId: 'u1', now: 1000 }).lockedByMe).toBe(true);
    let autosave = createAutosaveState(base, 0);
    expect(shouldAutosave(autosave, 1000)).toBe(false);
    autosave = noteLocalChange(autosave, changed, 1000);
    expect(autosave.status).toBe('unsaved');
    expect(shouldAutosave(autosave, 3000)).toBe(true);
    autosave = noteSaveStart(autosave);
    expect(autosave.status).toBe('saving');
    autosave = noteSaveSuccess(autosave, changed, 3500);
    expect(autosave.status).toBe('saved');
    expect(autosave.dirty).toBe(false);
    autosave = noteSaveFailure(noteLocalChange(autosave, base, 4000), 'offline', true);
    expect(autosave.status).toBe('offline');
    expect(noteSaveConflict(autosave).status).toBe('conflict');
  });

  it('deduplicates offline mutation queues and strips content from analytics', () => {
    const queue = normalizeMutationQueue([
      { mutationId: 'm1', documentId: 'd1', kind: 'save_page', baseVersion: 1, clientId: 'c1', userId: 'u1', createdAt: 10, pageId: 'p1' },
      { mutationId: 'm2', documentId: 'd1', kind: 'save_page', baseVersion: 1, clientId: 'c1', userId: 'u1', createdAt: 20, pageId: 'p1' },
      { mutationId: 'm1', documentId: 'd1', kind: 'save_page', baseVersion: 1, clientId: 'c1', userId: 'u1', createdAt: 10, pageId: 'p1' },
      { mutationId: 'm3', documentId: 'd1', kind: 'update_project', baseVersion: 1, clientId: 'c1', userId: 'u1', createdAt: 30 },
    ]);
    expect(queue.length).toBe(2);
    expect(queue[0]!.mutationId).toBe('m2');
    expect(sanitizeCreativeAnalyticsEvent('creative_export_succeeded', { format: 'mp4', resolution: '1080p', templateKey: 'film-story', durationMs: 45000, caption: 'private caption', title: 'Secret', mediaId: 'm1' })).toEqual({
      name: 'creative_export_succeeded', properties: { format: 'mp4', resolution: '1080p', templateKey: 'film-story', durationMs: 45000 },
    });
    expect(sanitizeCreativeAnalyticsEvent('not_allowed', { format: 'mp4' })).toBeNull();
    expect(sanitizeCreativeAnalyticsEvent('creative_project_created', { category: 'contains spaces', title: 'private' })).toEqual({ name: 'creative_project_created', properties: {} });
    expect(sanitizeCreativeAnalyticsEvent('creative_template_selected', { templateKey: '<script>' })).toEqual({ name: 'creative_template_selected', properties: {} });
    expect(defaultCompositionRules().pace).toBe('standard');
  });
});
