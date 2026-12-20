/** Professional Creative Studio canvas editor: pages, layers, transforms, typography, photo editing, masks, shapes, interactive objects, history, autosave and export. */
import {
  addLayer, addPage, alignLayers, allLayers, commitHistory, createBlankCreativeDocument, createBlankLayer, createHistory, createInteractiveElement, createPhotoElement, createTextElement,
  deserializeLayers, distributeLayers, documentFingerprint, duplicateLayers, duplicatePage, FILTER_PRESETS, FRAME_DEFINITIONS, groupLayers, hitTestPage, INTERACTIVE_OBJECTS,
  MASK_DEFINITIONS, normalizeCreativeDocument, redoHistory, removeLayers, removePage, reorderLayer, reorderPages, serializeLayers, setLayerLocked, setLayerVisible, snapTransform,
  undoHistory, ungroupLayer, updateLayer, updateLayerTransform, type CreativeDocument, type CreativeElement, type CreativeLayer, type CreativePage, type CreativeTransform,
  type ImageAdjustments, type SnapGuide,
} from '@noor-together/creative';
import { radius, space } from '@noor-together/design-tokens';
import { ApiFailure } from '@noor-together/api-client';
import type { CreativeCommentDto, CreativeProjectDetailDto, CreativeVersionDetailDto } from '@noor-together/types';
import { Button, Chip, Dialog, ErrorState, Icon, IconButton, Loading, Row, Segmented, Sheet, Stack, Surface, Text, TextField, useToast } from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '../../lib/api';
import { useMe, useOffline } from '../../lib/hooks';
import { deleteSecureDraft, readSecureDraft, saveSecureDraft } from '../../lib/local-drafts';
import { MemoryImage, downloadAndShareMedia, pickAndUploadImage, pickAndUploadVideo } from '../memories/shared';
import { CreativePageView, type InteractiveReveal } from './renderer';
import { captureJpeg, capturePng, Notice, PrivacyNote, StudioHero, uploadRenderedArtifact, useStudioColors, type ViewCaptureRef } from './shared';

const SHAPE_OPTIONS: Array<{ value: Extract<CreativeElement, { type: 'shape' }>['shape']; label: string }> = [
  { value: 'rect', label: 'Rectangle' }, { value: 'rounded_rect', label: 'Rounded' }, { value: 'circle', label: 'Circle' }, { value: 'oval', label: 'Oval' },
  { value: 'arch', label: 'Arch' }, { value: 'heart', label: 'Heart' }, { value: 'line', label: 'Line' }, { value: 'torn_paper', label: 'Torn paper' }, { value: 'star', label: 'Star' },
];
const TEXT_COLORS = ['#392330', '#4C3B32', '#624B43', '#FAF3EA', '#FAF3EA', '#C4A16D', '#B77D79', '#4263EB', '#25252C'];
const FONT_OPTIONS: Array<{ value: string; label: string }> = [{ value: 'cormorant', label: 'Serif' }, { value: 'cormorant_italic', label: 'Handwritten italic' }, { value: 'jakarta', label: 'Sans' }, { value: 'naskh', label: 'Arabic Naskh' }, { value: 'sans_arabic', label: 'Arabic Sans' }];
const ADJUST_KEYS: Array<{ key: keyof ImageAdjustments; label: string; min: number; max: number; step: number }> = [
  { key: 'exposure', label: 'Exposure', min: -100, max: 100, step: 5 }, { key: 'brightness', label: 'Brightness', min: -100, max: 100, step: 5 },
  { key: 'contrast', label: 'Contrast', min: -100, max: 100, step: 5 }, { key: 'saturation', label: 'Saturation', min: -100, max: 100, step: 5 },
  { key: 'warmth', label: 'Warmth', min: -100, max: 100, step: 5 }, { key: 'tint', label: 'Tint', min: -100, max: 100, step: 5 },
  { key: 'highlights', label: 'Highlights', min: -100, max: 100, step: 5 }, { key: 'shadows', label: 'Shadows', min: -100, max: 100, step: 5 },
  { key: 'vignette', label: 'Vignette', min: 0, max: 100, step: 5 }, { key: 'blur', label: 'Blur', min: 0, max: 100, step: 5 }, { key: 'sharpness', label: 'Sharpness', min: 0, max: 100, step: 5 },
];
type SaveMode = 'page' | 'document';
type SheetKind = 'add' | 'layers' | 'history' | 'export' | 'comments' | 'interactive' | null;
const clamp = (n: number) => Math.max(0, Math.min(0.98, Math.round(n * 1000) / 1000));
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function CreativeEditorScreen() {
  const params = useLocalSearchParams<{ id?: string; library?: string }>();
  const projectId = typeof params.id === 'string' ? params.id : null;
  const c = useStudioColors();
  const toast = useToast();
  const me = useMe().data;
  const offline = useOffline();
  const [doc, setDoc] = useState<CreativeDocument | null>(null);
  const [projectMeta, setProjectMeta] = useState<CreativeProjectDetailDto | null>(null);
  const [pageId, setPageId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [multiSelect, setMultiSelect] = useState(false);
  const [hist, setHist] = useState(() => createHistory(createBlankCreativeDocument()));
  const [baseVersion, setBaseVersion] = useState(0);
  const [pageIdOther] = useState<null>(null);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'unsaved' | 'saving' | 'offline' | 'error' | 'conflict'>('saved');
  const [saveMode, setSaveMode] = useState<SaveMode>('page');
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [zoom, setZoom] = useState(1);
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<{ document: CreativeDocument; baseVersion: number } | null>(null);
  const [conflict, setConflict] = useState<{ message: string } | null>(null);
  const [interactiveType, setInteractiveType] = useState('envelope');
  const [interactiveTitle, setInteractiveTitle] = useState('A little surprise');
  const [interactiveText, setInteractiveText] = useState('');
  const [versions, setVersions] = useState<Array<{ id: string; version: number; kind: string; scope: string; pageId: string | null; createdAt: number; createdBy: string | null; note: string | null; stats: Record<string, number> }>>([]);
  const [versionPreview, setVersionPreview] = useState<CreativeVersionDetailDto | null>(null);
  const [comments, setComments] = useState<CreativeCommentDto[]>([]);
  const [commentText, setCommentText] = useState('');
  const [shapeChoice, setShapeChoice] = useState<(typeof SHAPE_OPTIONS)[number]['value']>('arch');
  const [calm, setCalm] = useState(false);

  const docRef = useRef<CreativeDocument | null>(null);
  const histRef = useRef(hist);
  const pageIdRef = useRef<string | null>(null);
  const selectedRef = useRef<string[]>([]);
  const baseVersionRef = useRef(0);
  const savedFpRef = useRef<string | null>(null);
  const remotePageVersionRef = useRef<Record<string, number>>({});
  const saveModeRef = useRef<SaveMode>('page');
  const canvasBoxRef = useRef({ width: 320, height: 426 });
  const dragRef = useRef<{ pageId: string; startDoc: CreativeDocument; layerId: string | null; startTransform: { x: number; y: number; width: number; height: number; rotation: number; flipX: boolean; flipY: boolean } | null; moved: boolean; startX: number; startY: number } | null>(null);
  const editSessionRef = useRef<{ pageId: string; id: string; expiresAt: number } | null>(null);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadingIdRef = useRef<string | null>(null);
  const previewRef = useRef<React.ComponentRef<typeof View>>(null);
  const captureRefObj = previewRef as unknown as ViewCaptureRef;
  const [canvasBox, setCanvasBox] = useState({ width: 320, height: 426 });
  const draftKey = me && projectId ? `noor.creative.project.${me.user.id}.${projectId}` : null;

  const projectQuery = useQuery({ queryKey: ['creative', 'project', projectId], queryFn: () => api.creative.projects.get(projectId!), enabled: Boolean(projectId), refetchOnWindowFocus: false });
  const assetsQuery = useQuery({ queryKey: ['creative', 'assets', 'editor'], queryFn: () => api.creative.assets.list({ limit: 40 }), enabled: sheet === 'add' });
  const mediaQuery = useQuery({ queryKey: ['memories', 'list', 'editor-media'], queryFn: () => api.memories.list({ limit: 30 }), enabled: sheet === 'add' });

  const getCurrentPage = useCallback((): CreativePage | null => {
    const d = docRef.current;
    if (!d) return null;
    return d.pages.find((p) => p.id === pageIdRef.current) ?? d.pages[0] ?? null;
  }, []);

  const syncDocState = useCallback((next: CreativeDocument) => {
    docRef.current = next; setDoc(next);
  }, []);

  const hydrate = useCallback((remote: CreativeProjectDetailDto, documentOverride?: CreativeDocument, versionOverride?: number) => {
    const document = documentOverride ?? (remote.document ? normalizeCreativeDocument(remote.document).document : createBlankCreativeDocument({ title: remote.title, kind: remote.kind }));
    syncDocState(document);
    setProjectMeta(remote);
    const firstPageId = remote.pages[0]?.id && document.pages.some((p) => p.id === remote.pages[0]!.id) ? remote.pages[0]!.id : document.pages[0]!.id;
    pageIdRef.current = firstPageId; setPageId(firstPageId);
    selectedRef.current = []; setSelected([]);
    baseVersionRef.current = versionOverride ?? remote.version; setBaseVersion(versionOverride ?? remote.version);
    remotePageVersionRef.current = Object.fromEntries(remote.pages.map((p) => [p.id, p.version]));
    savedFpRef.current = documentFingerprint(document);
    const initialHistory = createHistory(document); histRef.current = initialHistory; setHist(initialHistory);
    setSaveStatus('saved'); setSaveMode('page'); saveModeRef.current = 'page'; setGuides([]); setPendingDraft(null); setConflict(null);
    loadingIdRef.current = projectId ?? null;
  }, [projectId, syncDocState]);

  // Load the project once, preferring an unsaved local draft when present (offline recovery).
  useEffect(() => {
    if (!projectQuery.data || !projectId) return;
    if (loadingIdRef.current === projectId) return;
    void (async () => {
      const remote = projectQuery.data;
      let local: { document?: CreativeDocument; baseVersion?: number } | null = null;
      if (draftKey) { try { local = await readSecureDraft<{ document: CreativeDocument; baseVersion: number }>(draftKey); } catch { local = null; } }
      if (local?.document && documentFingerprint(normalizeCreativeDocument(local.document).document) !== documentFingerprint(normalizeCreativeDocument(remote.document ?? {}).document)) {
        hydrate(remote);
        setPendingDraft({ document: normalizeCreativeDocument(local.document).document, baseVersion: local.baseVersion ?? remote.version });
      } else hydrate(remote);
    })();
  }, [projectQuery.data, projectId, draftKey, hydrate]);

  const draftKeyPersist = useCallback((next: CreativeDocument, version: number) => {
    if (draftKey) void saveSecureDraft(draftKey, { document: next, baseVersion: version });
  }, [draftKey]);

  const recordChange = useCallback((next: CreativeDocument, label: string, mode: SaveMode = 'page') => {
    const normalized = normalizeCreativeDocument(next, { id: docRef.current?.id, title: docRef.current?.title, kind: docRef.current?.kind }).document;
    syncDocState(normalized);
    const committed = commitHistory(histRef.current, normalized, label);
    histRef.current = committed; setHist(committed);
    if (mode === 'document') saveModeRef.current = 'document';
    setSaveMode(saveModeRef.current);
    setSaveStatus('unsaved');
    draftKeyPersist(normalized, baseVersionRef.current);
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => { void saveRef.current?.(false); }, 11_000);
  }, [draftKeyPersist, syncDocState]);

  const saveRef = useRef<((manual: boolean) => Promise<boolean>) | null>(null);
  const ensurePageSession = useCallback(async (targetPageId: string): Promise<string | undefined> => {
    const existing = editSessionRef.current;
    if (existing && existing.pageId === targetPageId && existing.expiresAt > Date.now() + 10_000) return existing.id;
    const page = docRef.current?.pages.find((p) => p.id === targetPageId);
    if (!page) return undefined;
    try {
      const session = await api.creative.projects.acquireEditSession(projectId!, targetPageId, remotePageVersionRef.current[targetPageId] ?? 1);
      editSessionRef.current = { pageId: targetPageId, id: session.id, expiresAt: session.expiresAt };
      return session.id;
    } catch (error) {
      if (error instanceof ApiFailure && error.code === 'page_locked') return undefined;
      throw error;
    }
  }, [projectId]);
  const refreshMetaAfterSave = useCallback((remote: CreativeProjectDetailDto) => {
    setProjectMeta(remote);
    remotePageVersionRef.current = Object.fromEntries(remote.pages.map((p) => [p.id, p.version]));
    setVersions((prev) => prev);
  }, []);

  const save2 = useCallback(async (manual: boolean): Promise<boolean> => {
    const current = docRef.current; const currentPageId = pageIdRef.current;
    if (!current || !projectId || !currentPageId) return false;
    if (!manual && saveStatus === 'saved') return true;
    setSaveStatus('saving');
    const page = current.pages.find((p) => p.id === currentPageId) ?? current.pages[0]!;
    const isServerPage = Boolean(remotePageVersionRef.current[page.id]);
    try {
      if (saveModeRef.current === 'page' && isServerPage) {
        const sessionId = await ensurePageSession(page.id);
        const saved = await api.creative.projects.savePage(projectId, page.id, { page, baseVersion: remotePageVersionRef.current[page.id] ?? 1, editSessionId: sessionId, note: manual ? 'Saved in Creative Studio' : undefined });
        remotePageVersionRef.current[page.id] = saved.version;
        baseVersionRef.current = saved.projectVersion;
        setBaseVersion(saved.projectVersion);
        setProjectMeta((prev) => prev ? { ...prev, version: saved.projectVersion, pages: prev.pages.map((p) => p.id === page.id ? { ...p, version: saved.version } : p) } : prev);
        savedFpRef.current = documentFingerprint(current);
        setSaveStatus('saved'); saveModeRef.current = 'page'; setSaveMode('page'); setDirty(false);
        if (draftKey) void deleteSecureDraft(draftKey);
        if (manual) toast({ message: 'Saved.', tone: 'success' });
        return true;
      }
      const saved = await api.creative.projects.saveDocument(projectId, { document: current, baseVersion: baseVersionRef.current, snapshotKind: manual ? 'manual' : 'autosave', note: manual ? 'Manual save point' : 'Autosave' });
      baseVersionRef.current = saved.version; setBaseVersion(saved.version);
      remotePageVersionRef.current = Object.fromEntries(saved.pages.map((p) => [p.id, p.version]));
      setProjectMeta(saved);
      if (saved.document) syncDocState(saved.document);
      savedFpRef.current = documentFingerprint(saved.document ?? current);
      setSaveStatus('saved'); saveModeRef.current = 'page'; setSaveMode('page'); setDirty(false);
      if (draftKey) void deleteSecureDraft(draftKey);
      if (manual) toast({ message: 'Saved a new version.', tone: 'success' });
      return true;
    } catch (error) {
      if (error instanceof ApiFailure && ['version_conflict', 'page_locked', 'edit_session_invalid'].includes(error.code)) {
        setSaveStatus('conflict');
        editSessionRef.current = null;
        setConflict({ message: error.code === 'page_locked' ? 'Your spouse is editing this page right now. Your changes are kept safely as a local draft.' : error.code === 'edit_session_invalid' ? 'Your edit reservation expired. Try saving again or save a local draft.' : 'Another device saved a newer version. Compare before overwriting.' });
        if (draftKey) draftKeyPersist(current, baseVersionRef.current);
      } else {
        setSaveStatus(offline ? 'offline' : 'error');
        if (manual) toast({ message: offline ? 'You are offline. Your draft is kept securely on this device.' : errorText(error), tone: 'error' });
        if (draftKey) draftKeyPersist(current, baseVersionRef.current);
      }
      return false;
    }
  }, [projectId, saveStatus, ensurePageSession, draftKey, draftKeyPersist, syncDocState, toast, offline]);
  saveRef.current = save2;
  const [dirty, setDirty] = useState(false);
  void dirty;
  useEffect(() => () => { if (editSessionRef.current && projectId) void api.creative.projects.releaseEditSession(projectId, editSessionRef.current.pageId).catch(() => undefined); if (syncTimerRef.current) clearTimeout(syncTimerRef.current); }, [projectId]);

  const reloadFromServer = async () => {
    if (!projectId) return;
    setBusy('reload');
    try {
      const latest = await api.creative.projects.get(projectId);
      remotePageVersionRef.current = Object.fromEntries(latest.pages.map((p) => [p.id, p.version]));
      hydrate(latest);
      if (draftKey) void deleteSecureDraft(draftKey);
      toast({ message: 'Loaded the latest saved version.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const restoreLocalDraft = () => {
    if (!pendingDraft) return;
    const document = pendingDraft.document;
    syncDocState(document);
    if (!document.pages.some((p) => p.id === pageIdRef.current)) { pageIdRef.current = document.pages[0]!.id; setPageId(document.pages[0]!.id); }
    const h = createHistory(document); histRef.current = h; setHist(h);
    setSaveStatus('unsaved'); setSaveMode('document'); saveModeRef.current = 'document'; setPendingDraft(null);
  };

  const undo = () => {
    const next = undoHistory(histRef.current);
    if (next.present === histRef.current.present) return;
    histRef.current = next; setHist(next); syncDocState(next.present); setSaveStatus('unsaved'); draftKeyPersist(next.present, baseVersionRef.current);
  };
  const redo = () => {
    const next = redoHistory(histRef.current);
    if (next.present === histRef.current.present) return;
    histRef.current = next; setHist(next); syncDocState(next.present); setSaveStatus('unsaved'); draftKeyPersist(next.present, baseVersionRef.current);
  };

  const effectivePageId = pageIdRef.current ?? doc?.pages[0]?.id ?? null;
  const page = doc?.pages.find((p) => p.id === effectivePageId) ?? doc?.pages[0] ?? null;
  const flatLayers = useMemo(() => (page ? allLayers(page.layers).filter((l) => l.kind === 'element') : []), [page]);
  const selectedOne = selected.length === 1 ? allLayers(page?.layers ?? []).find((l) => l.id === selected[0]) ?? null : null;

  const patchLayerElement = (layerId: string, updater: (el: CreativeElement) => CreativeElement, label = 'Edit element', mode: SaveMode = 'page') => {
    const d = docRef.current; if (!d || !pageIdRef.current) return;
    recordChange(updateLayer(d, pageIdRef.current, layerId, (layer) => layer.element ? { ...layer, element: updater(layer.element) } : layer), label, mode);
  };
  const patchTransform = (layerId: string, patch: Partial<CreativeTransform>, label = 'Transform') => {
    const d = docRef.current; if (!d || !pageIdRef.current) return;
    recordChange(updateLayerTransform(d, pageIdRef.current, layerId, patch), label, 'page');
  };
  const toggleSelection = (layerId: string) => {
    setSelected((prev) => {
      const next = multiSelect ? (prev.includes(layerId) ? prev.filter((id) => id !== layerId) : [...prev, layerId]) : [layerId];
      selectedRef.current = next; return next;
    });
  };

  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (event) => {
      const dragPage = getCurrentPage(); if (!dragPage) return;
      const chosen = selectedRef.current.length === 1 ? allLayers(dragPage.layers).find((l) => l.id === selectedRef.current[0] && l.kind === 'element') : null;
      dragRef.current = {
        pageId: dragPage.id, startDoc: docRef.current!, layerId: chosen && !chosen.locked ? chosen.id : null,
        startTransform: chosen?.element ? { ...chosen.element.transform } : null, moved: false,
        startX: event.nativeEvent.locationX, startY: event.nativeEvent.locationY,
      };
    },
    onPanResponderMove: (_event, gesture) => {
      const drag = dragRef.current; if (!drag || !drag.layerId || !drag.startTransform) return;
      if (!drag.moved && Math.abs(gesture.dx) + Math.abs(gesture.dy) < 5) return;
      drag.moved = true;
      const box = canvasBoxRef.current;
      const dx = gesture.dx / Math.max(1, box.width); const dy = gesture.dy / Math.max(1, box.height);
      const pageNow = docRef.current?.pages.find((p) => p.id === drag.pageId); if (!pageNow) return;
      const proposed = { ...drag.startTransform, x: clamp(drag.startTransform.x + dx), y: clamp(drag.startTransform.y + dy) };
      const snapped = snapTransform(pageNow, drag.layerId, proposed, 0.015);
      setGuides(snapped.guides);
      const next = updateLayerTransform(docRef.current!, drag.pageId, drag.layerId, snapped.transform);
      syncDocState(next);
    },
    onPanResponderRelease: () => {
      const drag = dragRef.current; dragRef.current = null; setGuides([]);
      if (!drag) return;
      if (!drag.moved) {
        const box = canvasBoxRef.current; const hitPage = getCurrentPage();
        if (!hitPage) return;
        const hit = hitTestPage(hitPage, { x: drag.startX / Math.max(1, box.width), y: drag.startY / Math.max(1, box.height) }, docRef.current!.canvas);
        if (hit && hit.layer.kind === 'element') toggleSelection(hit.layer.id); else { selectedRef.current = []; setSelected([]); }
        return;
      }
      if (drag.startDoc && docRef.current) {
        const committed = commitHistory(histRef.current, docRef.current, 'Move layer');
        histRef.current = committed; setHist(committed);
        setSaveStatus('unsaved'); saveModeRef.current = 'page'; setSaveMode('page');
        draftKeyPersist(docRef.current, baseVersionRef.current);
        if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
        syncTimerRef.current = setTimeout(() => { void saveRef.current?.(false); }, 11_000);
      }
    },
    onPanResponderTerminate: () => { dragRef.current = null; setGuides([]); },
  }), [getCurrentPage, syncDocState, draftKeyPersist]);

  const act = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const addText = () => { const d = docRef.current; const pid = pageIdRef.current; if (!d || !pid) return; const layer = createBlankLayer(createTextElement('Write something meaningful…', { transform: { x: 0.14, y: 0.38, width: 0.72, height: 0.16, rotation: 0 }, style: { fontSize: 24, align: 'center', color: '#392330' } }), 'Text'); recordChange(addLayer(d, pid, layer), 'Add text'); selectedRef.current = [layer.id]; setSelected([layer.id]); setSheet(null); };
  const addPhotoFromMedia = (mediaId: string | null, mediaKind: 'image' | 'video' = 'image') => { const d = docRef.current; const pid = pageIdRef.current; if (!d || !pid) return; const layer = createBlankLayer(createPhotoElement(mediaId, { transform: { x: 0.14, y: 0.16, width: 0.72, height: 0.48, rotation: 0 }, mediaKind, maskKey: 'rounded_rectangle', frameKey: 'frame-ivory' }), 'Photograph'); recordChange(addLayer(d, pid, layer), 'Add photo'); selectedRef.current = [layer.id]; setSelected([layer.id]); setSheet(null); };
  const uploadPhoto = () => act('photo', async () => { const media = await pickAndUploadImage(); if (media) addPhotoFromMedia(media.id); });
  const addShape = () => {
    const d = docRef.current; const pid = pageIdRef.current; if (!d || !pid) return;
    const shape = shapeChoice;
    const layer = createBlankLayer({ type: 'shape', transform: { x: 0.28, y: 0.32, width: 0.44, height: 0.3, rotation: 0, flipX: false, flipY: false }, shape, fill: '#C4A16D', stroke: null, cornerRadius: 12, shadow: null, animation: null }, shape.replaceAll('_', ' '));
    recordChange(addLayer(d, pid, layer), 'Add shape'); selectedRef.current = [layer.id]; setSelected([layer.id]); setSheet(null);
  };
  const addAssetLayer = (assetKey: string, kind: 'sticker' | 'tape' | 'frame') => {
    const d = docRef.current; const pid = pageIdRef.current; if (!d || !pid) return;
    const element: CreativeElement = kind === 'sticker'
      ? { type: 'sticker', transform: { x: 0.68, y: 0.12, width: 0.18, height: 0.16, rotation: -4, flipX: false, flipY: false }, assetKey, tint: null, opacity: 0.95, animation: null }
      : kind === 'tape'
        ? { type: 'tape', transform: { x: 0.36, y: 0.08, width: 0.28, height: 0.06, rotation: -3, flipX: false, flipY: false }, assetKey, color: null, animation: null }
        : { type: 'frame', transform: { x: 0.14, y: 0.16, width: 0.72, height: 0.48, rotation: 0, flipX: false, flipY: false }, frameKey: assetKey, mediaId: null, fit: 'cover', cornerRadius: 0, animation: null };
    const layer = createBlankLayer(element, kind);
    recordChange(addLayer(d, pid, layer), `Add ${kind}`); selectedRef.current = [layer.id]; setSelected([layer.id]); setSheet(null);
  };
  const addInteractiveFromSheet = () => act('interactive', async () => {
    const d = docRef.current; const pid = pageIdRef.current; if (!d || !pid) return;
    const type = interactiveType as Parameters<typeof createInteractiveElement>[0]['type'];
    let refs: Parameters<typeof createInteractiveElement>[0]['refs'] = {};
    let revealText = interactiveText.trim() || null;
    if (type === 'expandable_photo') { const media = await pickAndUploadImage(); if (!media) return; refs = { mediaId: media.id }; revealText = null; }
    else if (type === 'film_frame') { const media = await pickAndUploadVideo(); if (!media) return; refs = { mediaId: media.id }; revealText = null; }
    else if (type === 'voice_note') { const voices = await api.memories.voiceMemories(); const audio = voices.items.flatMap((m) => m.media).find((x) => x.kind === 'audio'); if (!audio) { toast({ message: 'Record a voice memory first.', tone: 'error' }); return; } refs = { voiceMediaId: audio.id }; revealText = null; }
    else if (type === 'timeline_marker') { const ms = await api.memories.milestones({}); const m = ms.items[0]; if (!m) { toast({ message: 'Add a milestone in Our Story first.', tone: 'error' }); return; } refs = { milestoneId: m.id }; }
    else if (type === 'sealed_capsule') { const caps = await api.memories.capsules().list(); const cap = caps.items.find((x) => x.status !== 'draft' && x.status !== 'cancelled'); if (!cap) { toast({ message: 'Seal a time capsule first. Sealed contents are never embedded in the book.', tone: 'error' }); return; } refs = { capsuleId: cap.id }; revealText = null; }
    const element = createInteractiveElement({ type, title: interactiveTitle.trim() || INTERACTIVE_OBJECTS.find((o) => o.type === type)?.label || 'Keepsake', refs, revealText, transform: { x: 0.28, y: 0.3, width: 0.44, height: 0.3, rotation: 0 } });
    const layer = createBlankLayer(element, element.title);
    recordChange(addLayer(d, pid, layer), 'Add interactive keepsake'); selectedRef.current = [layer.id]; setSelected([layer.id]); setInteractiveText(''); setSheet(null);
  });

  const selectedOps = {
    nudge: (dx: number, dy: number) => { const d = docRef.current; const pid = pageIdRef.current; const l = selectedOne; if (!d || !pid || !l?.element || l.locked) return; patchTransform(l.id, { x: clamp(l.element.transform.x + dx), y: clamp(l.element.transform.y + dy) }, 'Move layer'); },
    resize: (delta: number) => { const d = docRef.current; const pid = pageIdRef.current; const l = selectedOne; if (!d || !pid || !l?.element || l.locked) return; patchTransform(l.id, { width: clamp(l.element.transform.width + delta), height: clamp(l.element.transform.height + delta) }, 'Resize layer'); },
    rotate: (delta: number) => { const l = selectedOne; if (!l?.element || l.locked) return; patchTransform(l.id, { rotation: Math.max(-360, Math.min(360, l.element.transform.rotation + delta)) }, 'Rotate layer'); },
    order: (dir: 'front' | 'back' | 'forward' | 'backward') => { const d = docRef.current; if (!d || !pageIdRef.current || !selectedOne) return; recordChange(reorderLayer(d, pageIdRef.current, selectedOne.id, dir), 'Reorder layer'); },
    duplicate: () => { const d = docRef.current; if (!d || !pageIdRef.current || !selectedOne) return; const result = duplicateLayers(d, pageIdRef.current, [selectedOne.id]); recordChange(result.document, 'Duplicate layer'); selectedRef.current = result.newIds; setSelected(result.newIds); },
    remove: () => { const d = docRef.current; if (!d || !pageIdRef.current || !selected.length) return; recordChange(removeLayers(d, pageIdRef.current, selected), 'Delete layer'); selectedRef.current = []; setSelected([]); setSheet(null); },
    lock: () => { const d = docRef.current; if (!d || !pageIdRef.current || !selectedOne) return; recordChange(setLayerLocked(d, pageIdRef.current, selectedOne.id, !selectedOne.locked), selectedOne.locked ? 'Unlock layer' : 'Lock layer'); },
    hide: () => { const d = docRef.current; if (!d || !pageIdRef.current || !selectedOne) return; recordChange(setLayerVisible(d, pageIdRef.current, selectedOne.id, !selectedOne.visible), 'Toggle layer visibility'); },
    copy: () => { const layers = page?.layers.filter((l) => selected.includes(l.id)) ?? []; if (layers.length) { setClipboard(serializeLayers(layers)); toast({ message: 'Copied selection.', tone: 'success' }); } },
    paste: () => { const d = docRef.current; const pid = pageIdRef.current; if (!d || !pid || !clipboard) return; const layers = deserializeLayers(clipboard); let next = d; for (const layer of layers) next = addLayer(next, pid, layer); recordChange(next, 'Paste layers'); selectedRef.current = layers.map((l) => l.id); setSelected(selectedRef.current); },
    group: () => { const d = docRef.current; if (!d || !pageIdRef.current || selected.length < 2) return; const result = groupLayers(d, pageIdRef.current, selected, 'Group'); if (result.groupId) { recordChange(result.document, 'Group layers'); selectedRef.current = [result.groupId]; setSelected([result.groupId]); } },
    ungroup: () => { const d = docRef.current; if (!d || !pageIdRef.current || selectedOne?.kind !== 'group') return; const children = selectedOne.children.map((ch) => ch.id); recordChange(ungroupLayer(d, pageIdRef.current, selectedOne.id), 'Ungroup layers'); selectedRef.current = children; setSelected(children); },
    align: (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => { const d = docRef.current; if (!d || !pageIdRef.current || selected.length < 2) return; recordChange(alignLayers(d, pageIdRef.current, selected, mode), `Align ${mode}`); },
    distribute: (axis: 'horizontal' | 'vertical') => { const d = docRef.current; if (!d || !pageIdRef.current || selected.length < 3) return; recordChange(distributeLayers(d, pageIdRef.current, selected, axis), `Distribute ${axis}`); },
  };

  const pages = doc?.pages ?? [];
  const switchPage = async (nextId: string) => {
    const currentDoc = docRef.current;
    // If the current page has unsaved edits, persist the whole document once before leaving so edits made on
    // an earlier page are never dropped by a later page-only save.
    if (currentDoc && savedFpRef.current !== documentFingerprint(currentDoc)) {
      saveModeRef.current = 'document'; setSaveMode('document');
      await saveRef.current?.(false);
    }
    if (editSessionRef.current && projectId && editSessionRef.current.pageId !== nextId) { try { await api.creative.projects.releaseEditSession(projectId, editSessionRef.current.pageId); } catch { /* reservation may already be expired */ } editSessionRef.current = null; }
    pageIdRef.current = nextId; setPageId(nextId); selectedRef.current = []; setSelected([]); setGuides([]); saveModeRef.current = 'page'; setSaveMode('page');
  };
  const addBlankPage = () => { const d = docRef.current; if (!d) return; const result = addPage(d, { name: `Page ${d.pages.length + 1}` }); recordChange(result.document, 'Add page', 'document'); void switchPage(result.pageId); setSaveMode('document'); };
  const dupPage = () => { const d = docRef.current; if (!d || !page) return; const result = duplicatePage(d, page.id); if (result.pageId) { recordChange(result.document, 'Duplicate page', 'document'); void switchPage(result.pageId); setSaveMode('document'); } };
  const deletePage = () => { const d = docRef.current; if (!d || !page || d.pages.length <= 1) return; const next = removePage(d, page.id); recordChange(next, 'Delete page', 'document'); void switchPage(next.pages[0]!.id); setSaveMode('document'); };
  const movePage = (dir: -1 | 1) => { const d = docRef.current; if (!d || !page) return; const index = d.pages.findIndex((p) => p.id === page.id); const target = index + dir; if (target < 0 || target >= d.pages.length) return; const ids = d.pages.map((p) => p.id); const [id] = ids.splice(index, 1); ids.splice(target, 0, id!); recordChange(reorderPages(d, ids), 'Reorder pages', 'document'); setSaveMode('document'); };

  const openHistory = () => act('history', async () => {
    if (!projectId) return;
    const res = await api.creative.projects.versions(projectId, { limit: 40 });
    setVersions(res.items.map((v) => ({ ...v, stats: v.stats ?? {} }))); setVersionPreview(null); setSheet('history');
  });
  const openComments = () => act('comments', async () => {
    if (!projectId) return;
    const res = await api.creative.projects.comments(projectId);
    setComments(res.items); setSheet('comments');
  });
  const previewVersion = (versionId: string) => act('version', async () => { if (!projectId) return; const detail = await api.creative.projects.version(projectId, versionId); setVersionPreview(detail); });
  const restoreVersion = (versionId: string) => act('restore', async () => {
    if (!projectId || !docRef.current) return;
    if (!globalThis.confirm || globalThis.confirm('Restore this version as a new version? Current history is preserved.')) {
      await api.creative.projects.restoreVersion(projectId, versionId, { baseVersion: baseVersionRef.current });
    }
    const latest = await api.creative.projects.get(projectId);
    remotePageVersionRef.current = Object.fromEntries(latest.pages.map((p) => [p.id, p.version]));
    hydrate(latest); if (draftKey) void deleteSecureDraft(draftKey); setVersionPreview(null); setSheet(null);
    toast({ message: 'Previous version restored as a new version.', tone: 'success' });
  });
  const postComment = () => act('comment', async () => {
    if (!projectId || !commentText.trim()) return;
    await api.creative.projects.addComment(projectId, { pageId: pageIdRef.current, body: commentText.trim() });
    setCommentText('');
    const res = await api.creative.projects.comments(projectId); setComments(res.items);
  });

  const exportCurrentImage = (format: 'jpeg' | 'png') => act('export-image', async () => {
    if (!docRef.current || !projectId || !previewRef.current) return;
    setExporting(format);
    await save2(true);
    const width = 2160; const height = Math.round(width * (docRef.current.canvas.height / docRef.current.canvas.width));
    // Selection outlines are hidden while `exporting` is set (see preview below); give the
    // re-render a frame to land before capturing so outlines never leak into exported files.
    await wait(120);
    const mime = format === 'png' ? 'image/png' : 'image/jpeg';
    const uri = format === 'png'
      ? await capturePng(captureRefObj, { width, height })
      : await captureJpeg(captureRefObj, { width, height, quality: 0.94 });
    const uploaded = await uploadRenderedArtifact(uri, mime, { kind: 'image', originalName: `page.${format === 'png' ? 'png' : 'jpg'}`, width, height });
    const job = await api.creative.exports.create({ kind: 'scrapbook_page', projectId, format, resolution: '1080p', title: docRef.current.title, pages: [Math.max(0, docRef.current.pages.findIndex((p) => p.id === pageIdRef.current))] });
    const completed = await api.creative.exports.complete(job.id, { mediaId: uploaded.id, width, height, pageCount: 1 });
    await downloadAndShareMedia(completed.resultMediaId ?? uploaded.id, mime, `${docRef.current.title}.${format === 'png' ? 'png' : 'jpg'}`);
    setExporting(null); toast({ message: 'Page exported.', tone: 'success' });
  }).finally(() => setExporting(null));

  const exportPrintablePdf = () => act('export-pdf', async () => {
    if (!docRef.current || !projectId) return;
    setExporting('pdf');
    await save2(true);
    const mediaIds: string[] = [];
    const total = docRef.current.pages.length;
    const originalPage = pageIdRef.current;
    for (let i = 0; i < total; i++) {
      const target = docRef.current.pages[i]!;
      pageIdRef.current = target.id; setPageId(target.id); await wait(240);
      const width = 2480; const height = Math.round(width * (docRef.current.canvas.height / docRef.current.canvas.width));
      const uri = await captureJpeg(captureRefObj, { width, height, quality: 0.92 });
      const uploaded = await uploadRenderedArtifact(uri, 'image/jpeg', { kind: 'image', originalName: `page-${i + 1}.jpg`, width, height });
      mediaIds.push(uploaded.id);
    }
    if (originalPage) { pageIdRef.current = originalPage; setPageId(originalPage); }
    const job = await api.creative.exports.create({ kind: 'scrapbook_book', projectId, format: 'pdf', aspect: 'a4', dpi: 300, pageMediaIds: mediaIds, title: docRef.current.title });
    if (job.status === 'completed' && job.resultMediaId) await downloadAndShareMedia(job.resultMediaId, 'application/pdf', `${docRef.current.title}.pdf`);
    else toast({ message: 'PDF export was queued. Retry from Recent exports if it does not finish.', tone: 'info' });
    setExporting(null); setSheet(null);
  }).finally(() => setExporting(null));

  const handleInteraction = (reveal: InteractiveReveal) => {
    const el = reveal.element;
    if (el.interactiveType === 'sealed_capsule') {
      toast({ message: 'Sealed capsule. Contents become readable only after the server confirms its opening date in the capsule screen.', tone: 'info' });
      if (el.refs.capsuleId) router.push({ pathname: '/memories/capsule', params: { id: el.refs.capsuleId } });
      return;
    }
    if (el.revealText) toast({ message: el.revealText.slice(0, 180), tone: 'success' });
    else if (el.refs.memoryId) router.push({ pathname: '/memories/memory', params: { id: el.refs.memoryId } });
    else toast({ message: el.accessibilityLabel, tone: 'info' });
  };

  if (!projectId) {
    return (
      <Stack gap={space.lg}>
        <StudioHero eyebrow="CREATIVE EDITOR" title="Choose a project to edit." body="Open a saved project from your Creative Studio library or start a new one."><Button label="Open Creative Studio" onPress={() => router.replace('/memories/creative')} /></StudioHero>
      </Stack>
    );
  }
  if (projectQuery.isLoading && !doc) return <Loading layout="cards" />;
  if (projectQuery.isError && !doc) return <ErrorState message={errorText(projectQuery.error)} onRetry={() => void projectQuery.refetch()} />;
  if (!doc || !page) return <ErrorState message="This project has no editable pages." onRetry={() => void reloadFromServer()} />;

  const canvasAvailable = Math.max(280, Math.min(Dimensions.get('window').width - 36, 430)) * zoom;
  const previewWidth = Math.round(canvasAvailable);
  const previewHeight = Math.round(previewWidth * (doc.canvas.height / doc.canvas.width));
  const sel = selectedOne?.element ?? null;
  const selLayer = selectedOne;
  const hasSelection = selected.length > 0;

  return (
    <Stack gap={space.md}>
      <Surface tone="surface" style={[styles.topBar, { backgroundColor: c.panel, borderColor: c.line }]}>
        <Stack gap={2} style={{ flex: 1, minWidth: 150 }}>
          <Text variant="caption" color={c.gold} numberOfLines={1}>CREATIVE STUDIO · {projectMeta?.kind?.replaceAll('_', ' ') ?? doc.kind.replaceAll('_', ' ')}</Text>
          <Text variant="editorial" color={c.ink} numberOfLines={1} style={{ fontSize: 22 }}>{projectMeta?.title ?? doc.title}</Text>
          <Text variant="caption" color={saveStatus === 'saved' ? c.gold : saveStatus === 'conflict' || saveStatus === 'error' ? '#B4493F' : c.muted}>
            {saveStatus === 'saved' ? `Saved · v${baseVersion}` : saveStatus === 'saving' ? 'Saving…' : saveStatus === 'conflict' ? 'Conflict — local draft kept' : saveStatus === 'offline' ? 'Offline — local draft kept' : saveStatus === 'error' ? 'Save failed — local draft kept' : `Unsaved · v${baseVersion}`}
          </Text>
        </Stack>
        <Row wrap gap={4} style={{ justifyContent: 'flex-end' }}>
          <IconButton icon="arrow-undo-outline" label="Undo" size={36} onPress={undo} />
          <IconButton icon="arrow-redo-outline" label="Redo" size={36} onPress={redo} />
          <IconButton icon="save-outline" label="Save project" size={36} onPress={() => void save2(true)} />
          <IconButton icon="time-outline" label="Version history" size={36} onPress={() => void openHistory()} />
          <IconButton icon="layers-outline" label="Layers" size={36} onPress={() => setSheet('layers')} />
          <IconButton icon="chatbubble-ellipses-outline" label="Comments" size={36} onPress={() => void openComments()} />
          <IconButton icon="share-outline" label="Export" size={36} onPress={() => setSheet('export')} />
        </Row>
      </Surface>

      {offline ? <Notice tone="warning">You are offline. Editing and local drafts work on this device; changes sync when you reconnect.</Notice> : null}
      {pendingDraft ? (
        <Notice tone="warning">An unsaved local draft exists on this device. <Text variant="caption" weight="bold" color={c.gold} onPress={restoreLocalDraft}> Restore local draft</Text> or reload from the server below.
          <Text variant="caption" color={c.gold} onPress={() => { setPendingDraft(null); if (draftKey) void deleteSecureDraft(draftKey); }}> Discard draft</Text>
        </Notice>
      ) : null}
      {projectMeta && projectMeta.visibility === 'shared' ? <Notice tone="info">Shared project. You and your spouse can both edit pages; page reservations and optimistic versions prevent silent overwrites.</Notice> : null}

      <StudioPageStrip pages={pages} pageId={page.id} onSelect={(id) => void switchPage(id)} onAdd={addBlankPage} onDuplicate={dupPage} onDelete={deletePage} onMove={movePage} />

      <View style={[styles.stage, { backgroundColor: calm ? '#111015' : c.canvasBg }]}>
        <Row style={{ justifyContent: 'space-between', marginBottom: space.xs }}>
          <Row gap={4}>
            <IconButton icon="remove-outline" label="Zoom out" size={34} onPress={() => setZoom((z) => Math.max(0.7, Math.round((z - 0.1) * 10) / 10))} />
            <Text variant="caption" color={calm ? '#E9DED1' : c.muted} style={{ alignSelf: 'center' }}>{Math.round(zoom * 100)}%</Text>
            <IconButton icon="add-outline" label="Zoom in" size={34} onPress={() => setZoom((z) => Math.min(1.6, Math.round((z + 0.1) * 10) / 10))} />
          </Row>
          <Row gap={4}>
            <Chip label={calm ? 'Light stage' : 'Dark stage'} selected={calm} onPress={() => setCalm((v) => !v)} />
            <Chip label="Multi-select" selected={multiSelect} onPress={() => setMultiSelect((v) => !v)} />
          </Row>
        </Row>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingBottom: space.xs }}>
          <View
            {...panResponder.panHandlers}
            onLayout={(event) => { const { width, height } = event.nativeEvent.layout; canvasBoxRef.current = { width, height }; setCanvasBox({ width, height }); }}
            style={{ width: previewWidth, height: previewHeight, borderRadius: 4, overflow: 'hidden', backgroundColor: '#FFF' }}
          >
            <View ref={previewRef} collapsable={false} style={{ width: previewWidth, height: previewHeight }}>
              <CreativePageView document={doc} page={page} width={previewWidth} selectedIds={selected} showSelection={exporting === null} interactive reduceMotion={false} onInteractivePress={handleInteraction} />
            </View>
            {guides.map((guide, index) => (
              <View key={index} pointerEvents="none" style={[styles.guide, guide.axis === 'x' ? { left: `${guide.at * 100}%`, top: 0, bottom: 0, width: 1 } : { top: `${guide.at * 100}%`, left: 0, right: 0, height: 1 }, { backgroundColor: guide.kind === 'center' ? '#4263EB' : '#D45D8C' }]} />
            ))}
          </View>
        </ScrollView>
        {selected.length > 0 ? (
          <Row wrap gap={4} style={{ justifyContent: 'center', marginTop: space.xs }}>
            <IconButton icon="arrow-back-outline" label="Move left" size={34} onPress={() => selectedOps.nudge(-0.02, 0)} />
            <IconButton icon="arrow-forward-outline" label="Move right" size={34} onPress={() => selectedOps.nudge(0.02, 0)} />
            <IconButton icon="arrow-up-outline" label="Move up" size={34} onPress={() => selectedOps.nudge(0, -0.02)} />
            <IconButton icon="arrow-down-outline" label="Move down" size={34} onPress={() => selectedOps.nudge(0, 0.02)} />
            <IconButton icon="resize-outline" label="Make larger" size={34} onPress={() => selectedOps.resize(0.03)} />
            <IconButton icon="contract-outline" label="Make smaller" size={34} onPress={() => selectedOps.resize(-0.03)} />
            <IconButton icon="refresh-outline" label="Rotate left" size={34} onPress={() => selectedOps.rotate(-5)} />
            <IconButton icon="reload-outline" label="Rotate right" size={34} onPress={() => selectedOps.rotate(5)} />
            <IconButton icon={selLayer?.locked ? 'lock-closed-outline' : 'lock-open-outline'} label={selLayer?.locked ? 'Unlock layer' : 'Lock layer'} size={34} onPress={selectedOps.lock} />
            <IconButton icon={selLayer?.visible === false ? 'eye-off-outline' : 'eye-outline'} label="Toggle visibility" size={34} onPress={selectedOps.hide} />
            <IconButton icon="copy-outline" label="Copy" size={34} onPress={selectedOps.copy} />
            {clipboard ? <IconButton icon="clipboard-outline" label="Paste" size={34} onPress={selectedOps.paste} /> : null}
            <IconButton icon="copy-outline" label="Duplicate layer" size={34} onPress={selectedOps.duplicate} />
            <IconButton icon="trash-outline" label="Delete layer" size={34} onPress={selectedOps.remove} />
          </Row>
        ) : null}
        {selected.length > 1 ? (
          <Row wrap gap={4} style={{ justifyContent: 'center', marginTop: 4 }}>
            {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as const).map((mode) => <Chip key={mode} label={`Align ${mode}`} selected={false} onPress={() => selectedOps.align(mode)} />)}
            <Chip label="Group" selected={false} onPress={selectedOps.group} />
            <Chip label="Distribute H" selected={false} onPress={() => selectedOps.distribute('horizontal')} />
            <Chip label="Distribute V" selected={false} onPress={() => selectedOps.distribute('vertical')} />
          </Row>
        ) : null}
      </View>

      {sel && selLayer ? (
        <Surface tone="surface" style={[styles.inspector, { backgroundColor: c.panel, borderColor: c.line }]}>
          <Row style={{ justifyContent: 'space-between' }}><Text variant="cardTitle" color={c.ink}>{sel.type === 'photo' ? 'Photograph' : sel.type === 'text' ? 'Text' : sel.type === 'shape' ? 'Shape' : sel.type === 'interactive' ? 'Interactive keepsake' : sel.type[0]!.toUpperCase() + sel.type.slice(1)} · {selLayer.name}</Text><Text variant="caption" color={c.muted}>opacity {Math.round(selLayer.opacity * 100)}%</Text></Row>
          <Row wrap gap={4}>
            <IconButton icon="remove-outline" label="Lower opacity" size={34} onPress={() => recordChange(updateLayer(docRef.current!, page.id, selLayer.id, (l) => ({ ...l, opacity: Math.max(0.05, Math.round((l.opacity - 0.1) * 100) / 100) })), 'Lower opacity')} />
            <IconButton icon="add-outline" label="Raise opacity" size={34} onPress={() => recordChange(updateLayer(docRef.current!, page.id, selLayer.id, (l) => ({ ...l, opacity: Math.min(1, Math.round((l.opacity + 0.1) * 100) / 100) })), 'Raise opacity')} />
            <Button size="sm" variant="outline" label="Front" onPress={() => selectedOps.order('front')} />
            <Button size="sm" variant="outline" label="Back" onPress={() => selectedOps.order('back')} />
            <Button size="sm" variant="outline" label="Forward" onPress={() => selectedOps.order('forward')} />
            <Button size="sm" variant="outline" label="Backward" onPress={() => selectedOps.order('backward')} />
            {selectedOne?.kind === 'group' ? <Button size="sm" variant="outline" label="Ungroup" onPress={selectedOps.ungroup} /> : null}
          </Row>

          {sel.type === 'text' ? (
            <Stack gap={space.sm}>
              <TextField label="Text" value={sel.text} onChangeText={(text) => patchLayerElement(selLayer.id, (el) => el.type === 'text' ? { ...el, text } : el, 'Edit text')} multiline maxLength={2000} />
              <Row wrap gap={4}>{FONT_OPTIONS.map((f) => <Chip key={f.value} label={f.label} selected={sel.style.fontKey === f.value} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'text' ? { ...el, style: { ...el.style, fontKey: f.value, fontStyle: f.value === 'cormorant_italic' ? 'italic' : 'normal' } } : el, 'Change font')} />)}</Row>
              <Row wrap gap={4}>
                {[12, 16, 20, 24, 32, 42, 54].map((size) => <Chip key={size} label={`${size}pt`} selected={Math.round(sel.style.fontSize) === size} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'text' ? { ...el, style: { ...el.style, fontSize: size } } : el, 'Change font size')} />)}
              </Row>
              <Row wrap gap={4}>
                {(['regular', 'medium', 'semibold', 'bold'] as const).map((weight) => <Chip key={weight} label={weight} selected={sel.style.fontWeight === weight} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'text' ? { ...el, style: { ...el.style, fontWeight: weight } } : el, 'Change weight')} />)}
                {(['left', 'center', 'right'] as const).map((align) => <Chip key={align} label={align} selected={sel.style.align === align} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'text' ? { ...el, style: { ...el.style, align } } : el, 'Change alignment')} />)}
              </Row>
              <Row wrap gap={4}>
                {TEXT_COLORS.map((color) => <Pressable key={color} accessibilityRole="button" accessibilityLabel={`Text colour ${color}`} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'text' ? { ...el, style: { ...el.style, color } } : el, 'Change text colour')} style={[styles.colorDot, { backgroundColor: color, borderColor: sel.style.color === color ? c.gold : c.line }]} />)}
              </Row>
              <Row wrap gap={4}>
                <Button size="sm" variant="outline" label={sel.style.direction === 'rtl' ? 'RTL active' : 'RTL / Arabic'} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'text' ? { ...el, style: { ...el.style, direction: el.style.direction === 'rtl' ? 'auto' : 'rtl', fontKey: el.style.direction === 'rtl' ? 'cormorant' : 'naskh', align: el.style.direction === 'rtl' ? 'left' : 'right' } } : el, 'Set text direction')} />
                <Button size="sm" variant="outline" label="Line spacing +" onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'text' ? { ...el, style: { ...el.style, lineHeight: Math.min(2.5, sel.style.lineHeight + 0.1) } } : el, 'Line spacing')} />
                <Button size="sm" variant="outline" label="Line spacing −" onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'text' ? { ...el, style: { ...el.style, lineHeight: Math.max(0.8, sel.style.lineHeight - 0.1) } } : el, 'Line spacing')} />
                <Button size="sm" variant="outline" label="Letter spacing +" onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'text' ? { ...el, style: { ...el.style, letterSpacing: sel.style.letterSpacing + 0.5 } } : el, 'Letter spacing')} />
                <Button size="sm" variant={sel.style.background ? 'primary' : 'outline'} label="Background" onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'text' ? { ...el, style: { ...el.style, background: el.style.background ? null : '#F4EADC', padding: el.style.background ? 0 : 8, cornerRadius: el.style.background ? 0 : 8 } } : el, 'Toggle text background')} />
                <Button size="sm" variant={sel.style.curved ? 'primary' : 'outline'} label="Curved text" onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'text' ? { ...el, style: { ...el.style, curved: el.style.curved ? null : { arcDegrees: 70 } } } : el, 'Toggle curved text')} />
              </Row>
            </Stack>
          ) : null}

          {sel.type === 'photo' ? (
            <Stack gap={space.sm}>
              <Row wrap gap={4}>
                {sel.mediaId ? <Button size="sm" variant="outline" label="Replace photo" onPress={() => act('replace', async () => { const media = await pickAndUploadImage(); if (media) patchLayerElement(selLayer.id, (el) => el.type === 'photo' ? { ...el, mediaId: media.id } : el, 'Replace photo'); })} /> : <Button size="sm" label="Add photo" onPress={() => act('replace', async () => { const media = await pickAndUploadImage(); if (media) patchLayerElement(selLayer.id, (el) => el.type === 'photo' ? { ...el, mediaId: media.id } : el, 'Add photo'); })} />}
                <Button size="sm" variant="outline" label="Reset adjustments" onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'photo' ? { ...el, adjustments: { exposure: 0, brightness: 0, contrast: 0, saturation: 0, warmth: 0, tint: 0, highlights: 0, shadows: 0, sharpness: 0, vignette: 0, blur: 0, opacity: 1 }, filterKey: null } : el, 'Reset photo edits')} />
              </Row>
              <Text variant="caption" color={c.muted}>Original photographs are never overwritten. Adjustments and filters stay editable parameters.</Text>
              <Row wrap gap={4}>
                <Chip label="Original" selected={!sel.filterKey} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'photo' ? { ...el, filterKey: null } : el, 'Remove filter')} />
                {FILTER_PRESETS.map((filter) => <Chip key={filter.key} label={filter.name} selected={sel.filterKey === filter.key} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'photo' ? { ...el, filterKey: filter.key } : el, 'Apply filter')} />)}
              </Row>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 2 }}>
                {ADJUST_KEYS.map((adj) => {
                  const value = sel.adjustments[adj.key];
                  return (
                    <View key={adj.key} style={[styles.adjustBox, { borderColor: c.line, backgroundColor: c.panelAlt }]}>
                      <Text variant="caption" color={c.muted}>{adj.label}</Text>
                      <Row gap={4}><IconButton icon="remove-outline" label={`Decrease ${adj.label}`} size={26} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'photo' ? { ...el, adjustments: { ...el.adjustments, [adj.key]: Math.max(adj.min, el.adjustments[adj.key] - adj.step) } } : el, `Adjust ${adj.label}`)} /><Text variant="caption" weight="semibold" color={c.ink}>{Math.round(value)}</Text><IconButton icon="add-outline" label={`Increase ${adj.label}`} size={26} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'photo' ? { ...el, adjustments: { ...el.adjustments, [adj.key]: Math.min(adj.max, el.adjustments[adj.key] + adj.step) } } : el, `Adjust ${adj.label}`)} /></Row>
                    </View>
                  );
                })}
              </ScrollView>
              <Text variant="small" weight="semibold" color={c.ink}>Masks</Text>
              <Row wrap gap={4}>{MASK_DEFINITIONS.map((mask) => <Chip key={mask.key} label={mask.label} selected={sel.maskKey === mask.key} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'photo' ? { ...el, maskKey: mask.key } : el, 'Change mask')} />)}</Row>
              <Text variant="small" weight="semibold" color={c.ink}>Frames</Text>
              <Row wrap gap={4}><Chip label="No frame" selected={!sel.frameKey} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'photo' ? { ...el, frameKey: null } : el, 'Remove frame')} />{FRAME_DEFINITIONS.map((frame) => <Chip key={frame.key} label={frame.name} selected={sel.frameKey === frame.key} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'photo' ? { ...el, frameKey: frame.key } : el, 'Change frame')} />)}</Row>
              <Text variant="small" weight="semibold" color={c.ink}>Crop & focal point (no face detection — you choose)</Text>
              <Row wrap gap={4}>
                <Button size="sm" variant="outline" label="Crop zoom +" onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'photo' ? { ...el, crop: { x: el.crop?.x ?? 0, y: el.crop?.y ?? 0, scale: Math.min(4, (el.crop?.scale ?? 1) + 0.15) } } : el, 'Crop zoom')} />
                <Button size="sm" variant="outline" label="Crop zoom −" onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'photo' ? { ...el, crop: { x: el.crop?.x ?? 0, y: el.crop?.y ?? 0, scale: Math.max(1, (el.crop?.scale ?? 1) - 0.15) } } : el, 'Crop zoom')} />
                <Button size="sm" variant="outline" label="Flip ↔" onPress={() => patchTransform(selLayer.id, { flipX: !sel.transform.flipX }, 'Flip photo')} />
                <Button size="sm" variant="outline" label="Focal left" onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'photo' ? { ...el, focalPoint: { x: Math.max(0, (el.focalPoint?.x ?? 0.5) - 0.1), y: el.focalPoint?.y ?? 0.5 } } : el, 'Focal point')} />
                <Button size="sm" variant="outline" label="Focal right" onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'photo' ? { ...el, focalPoint: { x: Math.min(1, (el.focalPoint?.x ?? 0.5) + 0.1), y: el.focalPoint?.y ?? 0.5 } } : el, 'Focal point')} />
              </Row>
            </Stack>
          ) : null}

          {sel.type === 'shape' ? (
            <Stack gap={space.xs}>
              <Row wrap gap={4}>{SHAPE_OPTIONS.map((s) => <Chip key={s.value} label={s.label} selected={sel.shape === s.value} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'shape' ? { ...el, shape: s.value } : el, 'Change shape')} />)}</Row>
              <Row wrap gap={4}>{['#C4A16D', '#D9B4A0', '#B77D79', '#A69BCB', '#FAF3EA', '#26334D', '#8E9E86', '#392330'].map((color) => <Pressable key={color} accessibilityRole="button" accessibilityLabel={`Fill ${color}`} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'shape' ? { ...el, fill: color } : el, 'Change shape fill')} style={[styles.colorDot, { backgroundColor: color, borderColor: sel.fill === color ? c.gold : c.line }]} />)}</Row>
              <Row wrap gap={4}><Button size="sm" variant="outline" label="Corner radius +" onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'shape' ? { ...el, cornerRadius: Math.min(180, el.cornerRadius + 8) } : el, 'Corner radius')} /><Button size="sm" variant="outline" label="Corner radius −" onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'shape' ? { ...el, cornerRadius: Math.max(0, el.cornerRadius - 8) } : el, 'Corner radius')} /><Button size="sm" variant="outline" label={sel.stroke ? 'Remove outline' : 'Add outline'} onPress={() => patchLayerElement(selLayer.id, (el) => el.type === 'shape' ? { ...el, stroke: el.stroke ? null : { color: '#FAF3EA', width: 4 } } : el, 'Toggle outline')} /></Row>
            </Stack>
          ) : null}

          {sel.type === 'interactive' ? (
            <Stack gap={space.xs}>
              <TextField label="Interactive keepsake title" value={sel.title} onChangeText={(title) => patchLayerElement(selLayer.id, (el) => el.type === 'interactive' ? { ...el, title, accessibilityLabel: `${el.interactiveType.replaceAll('_', ' ')}: ${title}` } : el, 'Rename keepsake')} maxLength={160} />
              {sel.interactiveType !== 'sealed_capsule' ? <TextField label="Revealed note (optional)" value={sel.revealText ?? ''} onChangeText={(revealText) => patchLayerElement(selLayer.id, (el) => el.type === 'interactive' ? { ...el, revealText: revealText || null } : el, 'Edit revealed note')} multiline maxLength={1200} /> : <Notice tone="warning">Sealed capsule objects store only an authorized capsule reference — never its contents, title or opening date in document metadata.</Notice>}
              <Text variant="caption" color={c.muted}>Accessibility: {sel.accessibilityLabel}. Static readers get a readable note instead of relying on animation.</Text>
            </Stack>
          ) : null}

          {sel.type === 'sticker' || sel.type === 'tape' || sel.type === 'frame' || sel.type === 'video' || sel.type === 'audio' ? <Text variant="caption" color={c.muted}>Use the transform controls above to move, resize and rotate. {sel.type === 'audio' ? 'Voice memories have a readable label fallback.' : ''}</Text> : null}
        </Surface>
      ) : null}

      <Row wrap gap={space.xs} style={{ justifyContent: 'center' }}>
        <Button size="sm" variant="secondary" icon="add-outline" label="Add" onPress={() => setSheet('add')} />
        <Button size="sm" variant="outline" icon="layers-outline" label="Layers" onPress={() => setSheet('layers')} />
        <Button size="sm" variant="outline" icon="time-outline" label="History" onPress={() => void openHistory()} />
        <Button size="sm" variant="primary" icon="save-outline" label={saveStatus === 'saved' ? 'Saved' : 'Save now'} loading={saveStatus === 'saving'} onPress={() => void save2(true)} />
      </Row>

      <PrivacyNote>Autosave keeps an encrypted local draft on this device and saves meaningful changes to your private project. Drag moves, numeric buttons and layer ops share the same unified document model used for export.</PrivacyNote>

      {/* Add elements */}
      <Sheet visible={sheet === 'add'} title="Add to page" subtitle="Everything stays editable — photographs, text, shapes, original stickers and interactive keepsakes." onClose={() => setSheet(null)}>
        <Stack gap={space.md}>
          <Row wrap gap={space.xs}>
            <Button size="sm" icon="text-outline" label="Text" onPress={addText} />
            <Button size="sm" icon="image-outline" label="Photo from device" loading={busy === 'photo'} onPress={() => void uploadPhoto()} />
            <Button size="sm" variant="outline" icon="shapes-outline" label="Add shape" onPress={addShape} />
          </Row>
          <Row wrap gap={space.xs}>{SHAPE_OPTIONS.map((s) => <Chip key={s.value} label={s.label} selected={shapeChoice === s.value} onPress={() => setShapeChoice(s.value)} />)}</Row>
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Photographs already in your private memories</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {(mediaQuery.data?.items ?? []).flatMap((m) => m.media.filter((x) => x.kind === 'image').map((x) => ({ id: x.id, title: m.title }))).filter((x, i, arr) => arr.findIndex((y) => y.id === x.id) === i).slice(0, 20).map((x) => (
                <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={`Add photo ${x.title}`} onPress={() => addPhotoFromMedia(x.id)} style={[styles.mediaTile, { borderColor: c.line }]}>
                  <MemoryImage mediaId={x.id} variant="thumbnail" style={{ width: 78, height: 78 }} label={x.title} />
                </Pressable>
              ))}
            </ScrollView>
          </Stack>
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Original decorative assets</Text>
            <Row wrap gap={4}>
              {(assetsQuery.data?.items ?? []).slice(0, 16).map((asset) => (
                <Pressable key={asset.id} accessibilityRole="button" accessibilityLabel={`Add asset ${asset.name}`} onPress={() => addAssetLayer(asset.key, asset.kind === 'tape' ? 'tape' : asset.kind === 'frame' ? 'frame' : 'sticker')} style={[styles.assetChip, { borderColor: c.line, backgroundColor: c.panelAlt }]}>
                  <Text variant="caption" color={c.ink} numberOfLines={1}>{asset.name}</Text>
                </Pressable>
              ))}
            </Row>
          </Stack>
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Interactive keepsake (accessible static fallback included)</Text>
            <Row wrap gap={4}>{INTERACTIVE_OBJECTS.map((o) => <Chip key={o.type} label={o.label} selected={interactiveType === o.type} onPress={() => setInteractiveType(o.type)} />)}</Row>
            <TextField label="Keepsake title" value={interactiveTitle} onChangeText={setInteractiveTitle} maxLength={120} />
            {interactiveType !== 'sealed_capsule' && !['expandable_photo', 'film_frame', 'voice_note', 'timeline_marker'].includes(interactiveType) ? <TextField label="Revealed note or message" value={interactiveText} onChangeText={setInteractiveText} multiline maxLength={1200} placeholder="Write the letter or postcard message…" /> : null}
            <Button size="sm" variant="secondary" label="Add interactive keepsake" loading={busy === 'interactive'} onPress={() => void addInteractiveFromSheet()} />
          </Stack>
        </Stack>
      </Sheet>

      {/* Layers */}
      <Sheet visible={sheet === 'layers'} title="Layers" subtitle="Hit-testing follows rotation, opacity and z-order. Hidden layers stay hidden in exports." onClose={() => setSheet(null)}>
        <Stack gap={space.xs}>
          <Row wrap gap={4}>
            <Chip label="Multi-select" selected={multiSelect} onPress={() => setMultiSelect((v) => !v)} />
            <Button size="sm" variant="outline" label="Bring front" disabled={!hasSelection} onPress={() => selectedOps.order('front')} />
            <Button size="sm" variant="outline" label="Back" disabled={!hasSelection} onPress={() => selectedOps.order('back')} />
            <Button size="sm" variant="outline" label="Forward" disabled={!hasSelection} onPress={() => selectedOps.order('forward')} />
            <Button size="sm" variant="outline" label="Backward" disabled={!hasSelection} onPress={() => selectedOps.order('backward')} />
          </Row>
          {[...flatLayers].reverse().map((layer) => {
            const active = selected.includes(layer.id);
            return (
              <View key={layer.id} style={[styles.layerRow, { borderColor: active ? c.gold : c.line, backgroundColor: active ? c.panelAlt : c.panel }]}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Select layer ${layer.name}`} onPress={() => toggleSelection(layer.id)} style={{ flex: 1 }}>
                  <Text variant="caption" weight="semibold" color={c.ink} numberOfLines={1}>{layer.name}</Text>
                  <Text variant="caption" color={c.muted}>{layer.element?.type ?? layer.kind} · z {allLayers(page.layers).findIndex((l) => l.id === layer.id)}</Text>
                </Pressable>
                <IconButton icon={layer.visible ? 'eye-outline' : 'eye-off-outline'} label={`${layer.visible ? 'Hide' : 'Show'} ${layer.name}`} size={30} onPress={() => recordChange(setLayerVisible(docRef.current!, page.id, layer.id, !layer.visible), 'Toggle layer visibility')} />
                <IconButton icon={layer.locked ? 'lock-closed-outline' : 'lock-open-outline'} label={`${layer.locked ? 'Unlock' : 'Lock'} ${layer.name}`} size={30} onPress={() => recordChange(setLayerLocked(docRef.current!, page.id, layer.id, !layer.locked), 'Toggle layer lock')} />
              </View>
            );
          })}
          {flatLayers.length === 0 ? <Text variant="small" color={c.muted}>This page is empty. Use Add to place a photograph or text.</Text> : null}
        </Stack>
      </Sheet>

      {/* History */}
      <Sheet visible={sheet === 'history'} title="Version history" subtitle="Restoring creates a new version; history is never rewritten. Autosaves are pruned after 60." onClose={() => { setSheet(null); setVersionPreview(null); }}>
        <Stack gap={space.sm}>
          {versionPreview ? (
            <Stack gap={space.xs}>
              <Row style={{ justifyContent: 'space-between' }}><Text variant="cardTitle" color={c.ink}>Preview v{versionPreview.version} · {versionPreview.kind}</Text><Button size="sm" variant="outline" label="Close preview" onPress={() => setVersionPreview(null)} /></Row>
              <View style={{ alignItems: 'center' }}>
                {(() => {
                  const snap = versionPreview.document as CreativeDocument;
                  const previewDoc = versionPreview.scope === 'page' && !Array.isArray((versionPreview.document as unknown as CreativeDocument).pages)
                    ? { ...doc, pages: doc.pages.map((p) => p.id === versionPreview.pageId ? { ...(versionPreview.document as unknown as CreativePage), id: p.id } : p) }
                    : snap;
                  return previewDoc.pages?.length ? <CreativePageView document={previewDoc} pageIndex={0} width={230} /> : <Text variant="small" color={c.muted}>Preview unavailable for this version.</Text>;
                })()}
              </View>
              <Button size="sm" label="Restore this version" loading={busy === 'restore'} onPress={() => void restoreVersion(versionPreview.id)} />
            </Stack>
          ) : null}
          {versions.map((v) => (
            <View key={v.id} style={[styles.layerRow, { borderColor: c.line, backgroundColor: c.panel }]}>
              <Stack gap={1} style={{ flex: 1 }}>
                <Text variant="caption" weight="semibold" color={c.ink}>{v.scope === 'page' ? 'Page' : 'Document'} v{v.version} · {v.kind}{v.pageId ? ' · page edit' : ''}</Text>
                <Text variant="caption" color={c.muted}>{new Date(v.createdAt).toLocaleString()} {v.note ? `· ${v.note}` : ''}</Text>
              </Stack>
              <Button size="sm" variant="outline" label="Preview" onPress={() => previewVersion(v.id)} />
              <Button size="sm" variant="outline" label="Restore" loading={busy === 'restore'} onPress={() => void restoreVersion(v.id)} />
            </View>
          ))}
          {versions.length === 0 ? <Text variant="small" color={c.muted}>No saved versions yet. Save a manual checkpoint or let autosave capture one.</Text> : null}
        </Stack>
      </Sheet>

      {/* Comments */}
      <Sheet visible={sheet === 'comments'} title="Comments" subtitle="Optional notes for collaborating with your spouse. Comments stay private to the couple." onClose={() => setSheet(null)}>
        <Stack gap={space.sm}>
          <TextField label={`Comment on ${page.name}`} value={commentText} onChangeText={setCommentText} multiline maxLength={1200} placeholder="A gentle note about this page…" />
          <Button size="sm" label="Post comment" loading={busy === 'comment'} disabled={!commentText.trim()} onPress={() => void postComment()} />
          {comments.map((comment) => (
            <View key={comment.id} style={[styles.layerRow, { borderColor: c.line, backgroundColor: c.panel }]}>
              <Stack gap={1} style={{ flex: 1 }}><Text variant="caption" weight="semibold" color={c.ink}>{comment.mine ? 'You' : 'Your spouse'} · {comment.resolvedAt ? 'Resolved' : 'Open'}</Text><Text variant="small" color={c.ink}>{comment.body}</Text><Text variant="caption" color={c.muted}>{new Date(comment.createdAt).toLocaleString()}</Text></Stack>
              {!comment.resolvedAt && projectId ? <IconButton icon="checkmark-circle-outline" label="Resolve comment" size={32} onPress={() => act('resolve', async () => { await api.creative.projects.resolveComment(projectId, comment.id); const res = await api.creative.projects.comments(projectId); setComments(res.items); })} /> : null}
              {comment.mine ? <IconButton icon="trash-outline" label="Delete comment" size={32} onPress={() => act('delete-comment', async () => { await api.creative.projects.deleteComment(projectId, comment.id); const res = await api.creative.projects.comments(projectId); setComments(res.items); })} /> : null}
            </View>
          ))}
          {comments.length === 0 ? <Text variant="small" color={c.muted}>No comments yet.</Text> : null}
        </Stack>
      </Sheet>

      {/* Export */}
      <Sheet visible={sheet === 'export'} title="Export" subtitle="Preview and export use the same document arithmetic. Exports are private files you can download or share yourself." onClose={() => setSheet(null)}>
        <Stack gap={space.md}>
          <Notice>Exported files are not automatically published. Already downloaded or externally shared files cannot be recalled. Large PDF exports render every page at print resolution.</Notice>
          <Button icon="image-outline" label="Export current page as JPEG" loading={exporting === 'jpeg'} onPress={() => void exportCurrentImage('jpeg')} />
          <Button icon="image-outline" variant="secondary" label="Export current page as PNG" loading={exporting === 'png'} onPress={() => void exportCurrentImage('png')} />
          <Button icon="document-text-outline" variant="secondary" label={`Export printable PDF (${pages.length} page${pages.length === 1 ? '' : 's'}, A4 300 DPI)`} loading={exporting === 'pdf'} onPress={() => void exportPrintablePdf()} />
          <Text variant="caption" color={c.muted}>MP3/MP4 film exports live in the Memory Film Studio. PDF pages are rendered on this device at 2480 px wide and assembled on the server into a real PDF file.</Text>
        </Stack>
      </Sheet>

      <Dialog visible={Boolean(conflict)} title="Save conflict" body={conflict?.message ?? 'Another version exists.'} confirmLabel="Load latest" onConfirm={() => { setConflict(null); void reloadFromServer(); }} onClose={() => { setConflict(null); toast({ message: 'Kept your local draft.', tone: 'info' }); }} />
      <Dialog visible={Boolean(pendingDraft)} title="Local draft found" body="An unsaved draft from this device is available. Restore it or discard it and keep the server version." confirmLabel="Restore draft" onConfirm={restoreLocalDraft} onClose={() => { setPendingDraft(null); if (draftKey) void deleteSecureDraft(draftKey); }} />
    </Stack>
  );
}

function StudioPageStrip({ pages, pageId, onSelect, onAdd, onDuplicate, onDelete, onMove }: { pages: CreativePage[]; pageId: string; onSelect: (id: string) => void; onAdd: () => void; onDuplicate: () => void; onDelete: () => void; onMove: (dir: -1 | 1) => void }) {
  const c = useStudioColors();
  return (
    <Stack gap={space.xs}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 2 }}>
        {pages.map((p, i) => (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Page ${i + 1}: ${p.name}`} onPress={() => onSelect(p.id)} style={[styles.pageChip, { borderColor: p.id === pageId ? c.gold : c.line, backgroundColor: p.id === pageId ? c.panelAlt : c.panel }]}>
            <Text variant="caption" weight="semibold" color={p.id === pageId ? c.gold : c.ink}>{i + 1}. {p.name}</Text>
            <Text variant="caption" color={c.muted}>{p.layers.length} layer{p.layers.length === 1 ? '' : 's'}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Row wrap gap={4}>
        <Button size="sm" variant="outline" icon="add-outline" label="Blank page" onPress={onAdd} />
        <Button size="sm" variant="outline" icon="copy-outline" label="Duplicate page" onPress={onDuplicate} />
        <IconButton icon="chevron-back-outline" label="Move page earlier" size={32} onPress={() => onMove(-1)} />
        <IconButton icon="chevron-forward-outline" label="Move page later" size={32} onPress={() => onMove(1)} />
        <Button size="sm" variant="outline" icon="trash-outline" label="Delete page" disabled={pages.length <= 1} onPress={onDelete} />
      </Row>
    </Stack>
  );
}

const styles = StyleSheet.create({
  topBar: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.xl, padding: space.sm, flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' },
  stage: { borderRadius: radius.xl, padding: space.sm },
  guide: { position: 'absolute', opacity: 0.9 },
  inspector: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.xl, padding: space.md, gap: space.sm },
  colorDot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2 },
  adjustBox: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: 8, paddingVertical: 4, alignItems: 'center', minWidth: 112 },
  pageChip: { borderWidth: 1.5, borderRadius: radius.md, paddingHorizontal: space.sm, paddingVertical: 6, minWidth: 112 },
  layerRow: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: radius.md, padding: space.xs },
  mediaTile: { borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  assetChip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 6, maxWidth: 170 },
});
