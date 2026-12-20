/** Professional mobile scrapbook editor: structured documents, gestures, accessible controls, undo/redo, autosave and conflict recovery. */
import {
  alignmentGuides, createBlankDocument, duplicateElementInDocument, newElementId, normalizePageDocument, removeElement, reorderElements, upsertElement,
  type PageDocument, type PageElement,
} from '@noor-together/memories';
import { fonts, memoriesCollections, radius, space } from '@noor-together/design-tokens';
import type { DecorAssetDto, MemoryMediaDto, ScrapbookDocumentDto, ScrapbookTemplateDto } from '@noor-together/types';
import {
  Button, Chip, Dialog, ErrorState, Icon, IconButton, Loading, MemoryMotif, Row, Screen, Segmented, Sheet, Stack, Surface, Text, TextField,
  useTheme, useToast,
} from '@noor-together/ui';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { ApiFailure } from '@noor-together/api-client';
import { api, errorText } from '../../lib/api';
import { deleteSecureDraft, readSecureDraft, saveSecureDraft } from '../../lib/local-drafts';
import { useMe, useOffline } from '../../lib/hooks';
import {
  formatClock, MemoriesHero, MemoryImage, MemoryVoicePlayer, pickAndUploadImage, pickAndUploadVideo, uploadAudioUri, useInvalidateMemories,
  useMemorialColors, useMemoryQuery, useVoiceRecorder,
} from './shared';
import { ElementContent, ScrapbookPageView, paperColor } from './page-view';

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const TEXTS_FONTS: Array<{ value: NonNullable<PageElement['fontFamily']>; label: string }> = [{ value: 'serif', label: 'Serif' }, { value: 'sans', label: 'Sans' }, { value: 'hand', label: 'Handwriting' }];
const COLORS = ['#4C3B32', '#26334D', '#B77D79', '#C4A16D', '#FAF3EA', '#FFFFFF', '#24262B'];
const PAPERS = ['paper-default', 'paper-ivory', 'paper-parchment', 'paper-linen', 'paper-blush', 'paper-sage', 'paper-midnight', 'paper-kraft', 'paper-vintage-paper', 'paper-watercolor'];
const BG_COLORS = [undefined, '#FAF3EA', '#26334D', '#FCE8F0', '#E9D8C7', '#EDF2EA'] as const;

function baseElement(partial: Partial<PageElement> & Pick<PageElement, 'type' | 'x' | 'y' | 'w' | 'h'>): PageElement {
  return { id: newElementId(), rotation: 0, z: 0, opacity: 1, ...partial };
}

function EditableElement({ element, canvasW, canvasH, selected, locked, paper, onSelect, onGestureBegin, onLiveUpdate, onGestureEnd }: {
  element: PageElement; canvasW: number; canvasH: number; selected: boolean; locked: boolean; paper: string;
  onSelect: () => void; onGestureBegin: () => void; onLiveUpdate: (patch: Partial<PageElement>) => void; onGestureEnd: () => void;
}) {
  const c = useMemorialColors();
  const ref = useRef({ element, canvasW, canvasH, locked, onSelect, onGestureBegin, onLiveUpdate, onGestureEnd });
  ref.current = { element, canvasW, canvasH, locked, onSelect, onGestureBegin, onLiveUpdate, onGestureEnd };
  const starts = useRef({ x: 0, y: 0, w: 0, h: 0, r: 0 });
  const scale = canvasW / 360;

  const gestures = useMemo(() => {
    const begin = () => {
      const cur = ref.current.element;
      starts.current = { x: cur.x, y: cur.y, w: cur.w, h: cur.h, r: cur.rotation ?? 0 };
      ref.current.onSelect();
      ref.current.onGestureBegin();
    };
    const pan = Gesture.Pan().runOnJS(true).minDistance(0).onBegin(begin).onUpdate((e) => {
      const cur = ref.current; const s = starts.current;
      const nx = clamp(s.x + e.translationX / Math.max(1, cur.canvasW), 0, 1 - cur.element.w);
      const ny = clamp(s.y + e.translationY / Math.max(1, cur.canvasH), 0, 1 - cur.element.h);
      cur.onLiveUpdate({ x: nx, y: ny });
    }).onEnd(() => ref.current.onGestureEnd()).onFinalize(() => ref.current.onGestureEnd());
    const pinch = Gesture.Pinch().runOnJS(true).onBegin(begin).onUpdate((e) => {
      const cur = ref.current; const s = starts.current;
      const nw = clamp(s.w * e.scale, 0.05, 1); const nh = clamp(s.h * e.scale, 0.05, 1);
      cur.onLiveUpdate({ w: nw, h: nh, x: clamp(s.x, 0, 1 - nw), y: clamp(s.y, 0, 1 - nh) });
    }).onEnd(() => ref.current.onGestureEnd());
    const rotate = Gesture.Rotation().runOnJS(true).onBegin(begin).onUpdate((e) => {
      const cur = ref.current; const s = starts.current;
      cur.onLiveUpdate({ rotation: clamp(s.r + (e.rotation * 180) / Math.PI, -180, 180) });
    }).onEnd(() => ref.current.onGestureEnd());
    return Gesture.Simultaneous(pan, pinch, rotate);
  }, [element.id]);

  return (
    <GestureDetector gesture={locked ? Gesture.Tap().runOnJS(true).onBegin(() => ref.current.onSelect()) : gestures}>
      <View
        style={{
          position: 'absolute', left: element.x * canvasW, top: element.y * canvasH, width: element.w * canvasW, height: element.h * canvasH,
          transform: [{ rotate: `${element.rotation ?? 0}deg` }], opacity: element.opacity ?? 1, zIndex: element.z,
        }}>
        <View pointerEvents="none" style={[styles.elementInner, selected && { borderColor: c.rose, borderWidth: 2, borderStyle: 'dashed', padding: 1 }]}>
          <ElementContent element={element} scale={scale} paper={paper} />
        </View>
        {selected ? <View pointerEvents="none" style={[styles.handle, { backgroundColor: c.rose, borderColor: '#FFF' }]}><Icon name={locked ? 'lock-closed' : 'move'} size={12} color="#FFF" /></View> : null}
      </View>
    </GestureDetector>
  );
}

export function ScrapbookEditorScreen() {
  const { id, page } = useLocalSearchParams<{ id?: string; page?: string }>();
  const c = useMemorialColors();
  const toast = useToast();
  const offline = useOffline();
  const me = useMe();
  const invalidate = useInvalidateMemories();
  const bookId = id ?? '';
  const book = useMemoryQuery(['scrapbook', bookId], () => api.memories.scrapbooks().get(bookId), { enabled: Boolean(bookId) });
  const templates = useMemoryQuery(['scrapbookTemplates'], () => api.memories.scrapbookTemplates());
  const assets = useMemoryQuery(['assetsAll'], () => api.memories.assets());
  const mediaLibrary = useMemoryQuery(['list', 'editor-media'], () => api.memories.list({ limit: 60 }));
  const voices = useMemoryQuery(['voice-list'], () => api.memories.voiceMemories());
  const recorder = useVoiceRecorder();

  const [pageId, setPageId] = useState<string | null>(page || null);
  const pageIdRef = useRef<string | null>(page || null);
  const loadedRef = useRef<string | null>(null);
  const bookIdRef = useRef(bookId);
  bookIdRef.current = bookId;
  const [doc, setDoc] = useState<PageDocument | null>(null);
  const docRef = useRef<PageDocument | null>(null);
  docRef.current = doc;
  const [version, setVersion] = useState(1);
  const versionRef = useRef(1);
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;
  const [saveStatus, setSaveStatus] = useState<'saved' | 'dirty' | 'saving' | 'local' | 'error'>('saved');
  const savedJsonRef = useRef('');
  const sessionRef = useRef<string | null>(null);
  const savingRef = useRef(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [past, setPast] = useState<PageDocument[]>([]);
  const [future, setFuture] = useState<PageDocument[]>([]);
  const [guides, setGuides] = useState<Array<{ axis: 'x' | 'y'; at: number }>>([]);
  const [preview, setPreview] = useState(false);
  const [canvas, setCanvas] = useState({ w: Math.min(Dimensions.get('window').width - 24, 520), h: 0 });
  const [conflictOpen, setConflictOpen] = useState(false);
  const [deletePageOpen, setDeletePageOpen] = useState(false);
  const sheetRef = useRef<string | null>(null);
  const [sheet, setSheetState] = useState<string | null>(null);
  const setSheet = (value: string | null) => { sheetRef.current = value; setSheetState(value); };
  const [styleOpen, setStyleOpen] = useState(false);
  const [textSheetOpen, setTextSheetOpen] = useState(false);
  const [elementsOpen, setElementsOpen] = useState(false);
  const [pagesOpen, setPagesOpen] = useState(false);
  const [textDraft, setTextDraft] = useState('');
  const draftKey = me.data && pageId ? `noor.scrapbook.page.${me.data.user.id}.${bookId}.${pageId}` : null;
  const currentPage = book.data?.pages.find((p) => p.id === pageId) ?? null;
  const selected = doc?.elements.find((e) => e.id === selectedId) ?? null;

  // Refresh page list when returning from the template gallery (stable callback to avoid refetch loops).
  const bookRefetchRef = useRef(book.refetch);
  bookRefetchRef.current = book.refetch;
  useFocusEffect(useCallback(() => {
    if (!bookId) return;
    const timer = setTimeout(() => { void bookRefetchRef.current(); }, 60);
    return () => clearTimeout(timer);
  }, [bookId]));

  // Choose initial page and load documents from the server / local draft.
  useEffect(() => {
    if (!book.data) return;
    if (!pageIdRef.current && book.data.pages.length) {
      pageIdRef.current = book.data.pages[0]!.id;
      setPageId(book.data.pages[0]!.id);
      return;
    }
    const target = pageIdRef.current;
    if (!target) { setDoc(null); return; }
    const p = book.data.pages.find((x) => x.id === target);
    if (!p) { setDoc(null); return; }
    if (loadedRef.current === target) return;
    let cancelled = false;
    const serverDoc = normalizePageDocument(p.document).document;
    void (async () => {
      let nextDoc = serverDoc; let restored = false;
      if (draftKey) {
        try {
          const local = await readSecureDraft<{ document?: unknown }>(draftKey);
          if (local?.document) {
            const localDoc = normalizePageDocument(local.document).document;
            if (JSON.stringify(localDoc) !== JSON.stringify(serverDoc)) { nextDoc = localDoc; restored = true; }
          }
        } catch { /* ignore local draft read errors */ }
      }
      if (cancelled) return;
      loadedRef.current = target;
      setDoc(nextDoc);
      docRef.current = nextDoc;
      const v = p.version;
      versionRef.current = v; setVersion(v);
      savedJsonRef.current = JSON.stringify(serverDoc);
      setDirty(restored); setSaveStatus(restored ? 'local' : 'saved'); setPast([]); setFuture([]); setSelectedId(null); setGuides([]);
      if (restored) toast({ message: 'Restored your unsaved draft for this page from this device.', tone: 'info' });
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.data, pageId, draftKey]);

  const localSave = useCallback(async () => {
    if (!draftKey || !docRef.current) return;
    await saveSecureDraft(draftKey, { document: docRef.current, baseVersion: versionRef.current });
  }, [draftKey]);

  // Save local draft quickly and autosave meaningful server changes after a quiet moment.
  useEffect(() => {
    if (!dirty || !doc || !pageId) return;
    const localTimer = setTimeout(() => { void localSave(); }, 450);
    const saveTimer = setTimeout(() => { void saveNow(false); }, 1700);
    return () => { clearTimeout(localTimer); clearTimeout(saveTimer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, dirty, pageId, preview]);

  const refreshFromServer = async () => {
    const fresh = await api.memories.scrapbooks().get(bookId);
    const p = fresh.pages.find((x) => x.id === pageIdRef.current);
    if (p) {
      const serverDoc = normalizePageDocument(p.document).document;
      loadedRef.current = p.id;
      setDoc(serverDoc); docRef.current = serverDoc;
      versionRef.current = p.version; setVersion(p.version);
      savedJsonRef.current = JSON.stringify(serverDoc);
      setDirty(false); setSaveStatus('saved'); setPast([]); setFuture([]); setGuides([]); setSelectedId(null);
      if (draftKey) await deleteSecureDraft(draftKey);
    }
    await book.refetch();
  };

  const saveNow = useCallback(async (manual: boolean): Promise<boolean> => {
    const current = docRef.current; const currentPageId = pageIdRef.current;
    if (!current || !currentPageId) return false;
    if (JSON.stringify(current) === savedJsonRef.current) { setDirty(false); setSaveStatus('saved'); return true; }
    if (savingRef.current) return false;
    savingRef.current = true;
    setSaveStatus('saving');
    try {
      if (offline) {
        await localSave();
        setSaveStatus('local');
        if (manual) toast({ message: 'Saved on this device. It will sync when you are back online.', tone: 'info' });
        return false;
      }
      if (!sessionRef.current) {
        try {
          const session = await api.memories.scrapbooks().acquireEditSession(bookIdRef.current, currentPageId, versionRef.current);
          sessionRef.current = session.id;
        } catch (error) {
          if (error instanceof ApiFailure && (error.code === 'page_locked' || error.code === 'version_conflict')) {
            savingRef.current = false;
            setSaveStatus('error');
            if (error.code === 'page_locked') { toast({ message: 'Your spouse is editing this page right now. Your changes are kept on this device.', tone: 'info' }); await localSave(); }
            else setConflictOpen(true);
            return false;
          }
          throw error;
        }
      }
      const snapshot = JSON.stringify(current);
      const saved = await api.memories.scrapbooks().savePage(bookIdRef.current, currentPageId, {
        document: current as unknown as ScrapbookDocumentDto, baseVersion: versionRef.current, editSessionId: sessionRef.current ?? undefined, note: manual ? 'Saved in editor' : undefined,
      });
      sessionRef.current = null;
      versionRef.current = saved.version; setVersion(saved.version);
      if (JSON.stringify(docRef.current) === snapshot) {
        savedJsonRef.current = snapshot; setDirty(false); setSaveStatus('saved');
        if (draftKey) await deleteSecureDraft(draftKey);
      }
      if (manual) toast({ message: 'Saved.', tone: 'success' });
      return true;
    } catch (error) {
      sessionRef.current = null;
      if (error instanceof ApiFailure && (error.code === 'version_conflict' || error.code === 'page_locked' || error.code === 'edit_session_expired')) {
        setSaveStatus('error');
        if (error.code === 'version_conflict') setConflictOpen(true);
        else { toast({ message: error.message, tone: 'info' }); await localSave(); }
      } else {
        setSaveStatus('local');
        await localSave();
        if (manual) toast({ message: `${errorText(error)} Your page is kept on this device.`, tone: 'error' });
      }
      return false;
    } finally {
      savingRef.current = false;
    }
  }, [draftKey, localSave, offline, toast]);

  // Upload a fresh media variant and select it in the editor.
  const [uploading, setUploading] = useState<string | null>(null);
  const addUploaded = async (kind: 'photo' | 'video') => {
    setUploading(kind);
    try {
      const uploaded = kind === 'photo' ? await pickAndUploadImage() : await pickAndUploadVideo();
      if (uploaded && doc) {
        const el = baseElement({ type: 'photo', x: 0.2, y: 0.2, w: 0.6, h: 0.42, mediaId: uploaded.id, mediaKind: kind === 'video' ? 'video' : 'image', frameKey: 'frame-ivory', caption: null, z: doc.elements.length });
        commitDoc(upsertElement(doc, el)); setSelectedId(el.id); setSheet(null);
      }
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setUploading(null);
  };

  const commitDoc = (next: PageDocument, history = true) => {
    if (!doc) return;
    if (history) { setPast((p) => [...p.slice(-29), doc]); setFuture([]); }
    setDoc(next); docRef.current = next; setDirty(true); setSaveStatus('dirty'); dirtyRef.current = true;
  };
  const patchSelected = (patch: Partial<PageElement>, history = true) => {
    if (!doc || !selectedId) return;
    const next = { ...doc, elements: doc.elements.map((e) => e.id === selectedId ? { ...e, ...patch } : e) };
    commitDoc(next, history);
  };
  const livePatch = (id: string, patch: Partial<PageElement>) => {
    const current = docRef.current; if (!current) return;
    const target = current.elements.find((e) => e.id === id); if (!target) return;
    let nextTarget = { ...target, ...patch };
    let nextGuides: Array<{ axis: 'x' | 'y'; at: number }> = [];
    if (patch.x !== undefined || patch.y !== undefined) {
      const candidateDoc = { ...current, elements: current.elements.map((e) => e.id === id ? nextTarget : e) };
      const found = alignmentGuides(candidateDoc, id, 0.018);
      nextGuides = found.filter((g) => g.kind !== 'center' || g.at === 0.5).slice(0, 4);
      for (const g of found) {
        if (g.axis === 'x' && patch.x !== undefined) {
          const anchors = [nextTarget.x, nextTarget.x + nextTarget.w / 2, nextTarget.x + nextTarget.w];
          const closest = anchors.reduce((a, b) => (Math.abs(b - g.at) < Math.abs(a - g.at) ? b : a));
          nextTarget = { ...nextTarget, x: clamp(nextTarget.x + (g.at - closest), 0, 1 - nextTarget.w) };
        }
        if (g.axis === 'y' && patch.y !== undefined) {
          const anchors = [nextTarget.y, nextTarget.y + nextTarget.h / 2, nextTarget.y + nextTarget.h];
          const closest = anchors.reduce((a, b) => (Math.abs(b - g.at) < Math.abs(a - g.at) ? b : a));
          nextTarget = { ...nextTarget, y: clamp(nextTarget.y + (g.at - closest), 0, 1 - nextTarget.h) };
        }
      }
    }
    setGuides(nextGuides);
    const next = { ...current, elements: current.elements.map((e) => e.id === id ? nextTarget : e) };
    setDoc(next); docRef.current = next; setDirty(true); dirtyRef.current = true;
    if (saveStatus === 'saved') setSaveStatus('dirty');
  };
  const beginGesture = () => { if (doc) { setPast((p) => [...p.slice(-29), doc]); setFuture([]); } };

  const undo = () => {
    if (!past.length || !doc) return;
    const previous = past[past.length - 1]!;
    setPast(past.slice(0, -1)); setFuture([doc, ...future].slice(0, 30));
    setDoc(previous); docRef.current = previous; setDirty(true); setSaveStatus('dirty'); setSelectedId(null);
  };
  const redo = () => {
    if (!future.length || !doc) return;
    const next = future[0]!;
    setFuture(future.slice(1)); setPast([...past.slice(-29), doc]);
    setDoc(next); docRef.current = next; setDirty(true); setSaveStatus('dirty'); setSelectedId(null);
  };

  const switchPage = async (nextId: string) => {
    if (!nextId || nextId === pageIdRef.current) return;
    if (dirtyRef.current) await saveNow(false);
    loadedRef.current = null;
    pageIdRef.current = nextId; setPageId(nextId); setSelectedId(null); setDoc(null); docRef.current = null; setGuides([]); setPagesOpen(false);
  };

  useEffect(() => () => { if (dirtyRef.current) void localSave(); }, [localSave]);

  if (!id) return <ErrorState message="No scrapbook selected." onRetry={() => router.replace('/memories/scrapbooks')} />;
  if (book.isLoading) return <Loading layout="cards" />;
  if (book.isError || !book.data) return <ErrorState message={errorText(book.error)} onRetry={() => void book.refetch()} />;
  const b = book.data;
  if (!b.canEdit) return <ErrorState message="You cannot edit this scrapbook." onRetry={() => router.back()} />;
  const pageIndex = b.pages.findIndex((p) => p.id === pageId);
  const paper = paperColor(doc?.backgroundKey ?? b.cover.palette[0]);
  const measure = (w: number) => { if (w > 0 && Math.abs(w - canvas.w) > 1) setCanvas({ w, h: Math.round(w * 4 / 3) }); };
  const canvasH = canvas.w * 4 / 3;

  const addBlankPage = async () => {
    try { const p = await api.memories.scrapbooks().addPage(b.id, {}); await book.refetch(); await switchPage(p.id); toast({ message: 'Blank page added.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const duplicatePage = async () => {
    if (!pageId) return;
    try { await saveNow(false); const p = await api.memories.scrapbooks().duplicatePage(b.id, pageId); await book.refetch(); await switchPage(p.id); toast({ message: 'Page duplicated.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const deletePage = async () => {
    if (!pageId) return;
    try {
      await api.memories.scrapbooks().deletePage(b.id, pageId);
      setDeletePageOpen(false);
      if (draftKey) await deleteSecureDraft(draftKey);
      loadedRef.current = null; setDoc(null); docRef.current = null; pageIdRef.current = null; setPageId(null);
      await book.refetch();
      toast({ message: 'Page deleted.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const reorderPage = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= b.pages.length) return;
    const ids = b.pages.map((p) => p.id);
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    try { await api.memories.scrapbooks().reorderPages(b.id, ids); await book.refetch(); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };

  // Element creation.
  const addElement = (partial: Partial<PageElement> & Pick<PageElement, 'type' | 'x' | 'y' | 'w' | 'h'>) => {
    if (!doc) return;
    const el = baseElement({ ...partial, z: doc.elements.length });
    commitDoc(upsertElement(doc, el));
    setSelectedId(el.id);
    setSheet(null);
  };
  const addText = () => {
    if (!doc) return;
    const el = baseElement({ type: 'text', x: 0.12, y: 0.38, w: 0.76, h: 0.18, text: 'Write here…', fontFamily: 'serif', fontSize: 22, fontWeight: 'regular', fontStyle: 'normal', lineSpacing: 1.3, color: '#4C3B32', align: 'left', background: null, cornerRadius: 0 });
    const next = upsertElement(doc, el);
    setPast((p) => [...p.slice(-29), doc]); setFuture([]); setDoc(next); docRef.current = next; setDirty(true);
    setSelectedId(el.id); setTextDraft(el.text ?? ''); setTextSheetOpen(true); setSheet(null);
  };
  const applyAsset = (asset: DecorAssetDto, kind: 'sticker' | 'frame' | 'tape') => {
    if (kind === 'frame') addElement({ type: 'frame', x: 0.16, y: 0.18, w: 0.68, h: 0.5, frameKey: asset.key, caption: 'Add a photograph' });
    else if (kind === 'tape') addElement({ type: 'tape', x: 0.32, y: 0.08, w: 0.26, h: 0.07, assetKey: asset.key, rotation: -4 });
    else addElement({ type: 'sticker', x: 0.36, y: 0.32, w: 0.26, h: 0.26, assetKey: asset.key });
  };
  const addVoiceFromMedia = (mediaId: string, caption: string) => {
    addElement({ type: 'photo', x: 0.18, y: 0.34, w: 0.64, h: 0.24, voiceMediaId: mediaId, caption, cornerRadius: 10 });
  };
  const attachVoice = async () => {
    if (!recorder.local) return;
    setUploading('voice');
    try { const up = await uploadAudioUri(recorder.local.uri, recorder.local.durationMs); if (up) { addVoiceFromMedia(up.id, 'Voice memory'); recorder.setLocal(null); } }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setUploading(null);
  };
  const uploadNewVoice = async () => {
    setUploading('voice');
    try {
      const local = await recorder.stop();
      if (local) { const up = await uploadAudioUri(local.uri, local.durationMs); if (up) { addVoiceFromMedia(up.id, 'Voice memory'); recorder.setLocal(null); } }
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setUploading(null);
  };
  const openTextEditor = (el: PageElement) => { setSelectedId(el.id); setTextDraft(el.text ?? ''); setTextSheetOpen(true); };
  const applyText = () => {
    if (!doc || !selectedId) return;
    const next = { ...doc, elements: doc.elements.map((e) => e.id === selectedId ? { ...e, text: textDraft.slice(0, 2000) } : e) };
    setDoc(next); docRef.current = next; setDirty(true); setSaveStatus('dirty'); setTextSheetOpen(false);
  };
  const assetList = (kind: string) => (assets.data?.items ?? []).filter((a) => a.kind === kind);
  const mediaItems: Array<{ media: MemoryMediaDto; memoryTitle: string }> = (mediaLibrary.data?.items ?? []).flatMap((m) => m.media.map((media) => ({ media, memoryTitle: m.title })));
  const voiceItems: Array<{ id: string; title: string }> = (voices.data?.items ?? []).flatMap((m) => m.media.filter((x) => x.kind === 'audio').map((x) => ({ id: x.id, title: m.title })));

  if (preview) {
    return (
      <Screen title="Page preview" onBack={() => setPreview(false)} scroll={false}>
        <Stack gap={space.sm} style={{ alignItems: 'center', flex: 1, justifyContent: 'center' }}>
          {doc ? <ScrapbookPageView document={doc as unknown as ScrapbookDocumentDto} width={canvas.w} paper={paper} /> : null}
          <Row gap={space.xs}><Button size="sm" variant="secondary" label="Back to editing" onPress={() => setPreview(false)} /><Button size="sm" variant="outline" label="Save now" onPress={() => void saveNow(true)} /></Row>
        </Stack>
      </Screen>
    );
  }

  return (
    <Stack gap={space.sm}>
      <Row style={{ justifyContent: 'space-between' }} align="center">
        <Row gap={4} align="center">
          <IconButton icon="chevron-back" label="Back to scrapbook" variant="filled" size={38} onPress={async () => { if (dirtyRef.current) await saveNow(false); router.back(); }} />
          <Stack gap={0}>
            <Text variant="caption" color={c.inkMuted} numberOfLines={1}>{b.title}</Text>
            <Text variant="small" weight="semibold" color={c.ink}>Page {(pageIndex < 0 ? 0 : pageIndex) + 1} of {b.pages.length}</Text>
          </Stack>
        </Row>
        <Row gap={2}>
          <IconButton icon="arrow-undo-outline" label="Undo" size={36} disabled={!past.length} onPress={undo} />
          <IconButton icon="arrow-redo-outline" label="Redo" size={36} disabled={!future.length} onPress={redo} />
          <IconButton icon="eye-outline" label="Preview page" size={36} onPress={() => { void saveNow(false); setPreview(true); }} />
          <Button size="sm" variant="primary" label={saveStatus === 'saving' ? 'Saving…' : 'Save'} onPress={() => void saveNow(true)} />
        </Row>
      </Row>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="caption" color={saveStatus === 'error' ? c.rose : saveStatus === 'local' ? c.gold : c.inkMuted}>
          {saveStatus === 'saved' ? 'All changes saved' : saveStatus === 'saving' ? 'Saving changes…' : saveStatus === 'local' ? 'Saved on this device · will sync' : saveStatus === 'error' ? 'Save needs attention' : 'Unsaved changes'}
        </Text>
        <Row gap={4}>
          <IconButton icon="list-outline" label="Elements list" size={34} onPress={() => setElementsOpen(true)} />
          <IconButton icon="documents-outline" label="Pages" size={34} onPress={() => setPagesOpen(true)} />
        </Row>
      </Row>
      {offline ? <Surface tone="rewardSoft" style={{ padding: space.xs }}><Text variant="caption" color={c.gold}>You are offline. Edits are kept on this device and sync when connection returns.</Text></Surface> : null}
      {currentPage?.lockedBy && currentPage.lockedBy !== me.data?.user.id && (currentPage.lockExpiresAt ?? 0) > Date.now() ? (
        <Surface tone="rewardSoft" style={{ padding: space.xs }}><Text variant="caption" color={c.gold}>Your spouse is also editing this page. Saves are version-checked so nothing is overwritten silently.</Text></Surface>
      ) : null}

      {!pageId || !doc ? (
        <Surface tone="surface" style={{ alignItems: 'center', gap: space.sm, padding: space.xl }}>
          <Icon name="book-outline" size={32} color={c.gold} />
          <Text variant="editorial" color={c.ink}>This book has no pages yet</Text>
          <Text variant="small" color={c.inkMuted} center>Add a blank page or begin from one of 100 original templates.</Text>
          <Row gap={space.xs} wrap style={{ justifyContent: 'center' }}>
            <Button size="sm" label="Add blank page" onPress={() => void addBlankPage()} />
            <Button size="sm" variant="secondary" label="Choose a template" onPress={() => router.push({ pathname: '/memories/scrapbook-templates', params: { bookId: b.id } })} />
          </Row>
        </Surface>
      ) : (
        <>
          <View style={{ alignItems: 'center' }}>
            <View onLayout={(e) => measure(e.nativeEvent.layout.width)} style={[styles.canvasShell, { borderColor: c.line }]}>
              <View style={{ width: canvas.w, height: canvasH, backgroundColor: paper, overflow: 'hidden' }}>
                <Pressable accessibilityLabel="Deselect element" onPress={() => setSelectedId(null)} style={StyleSheet.absoluteFill}>
                  <ScrapbookPageView document={{ ...(doc as unknown as ScrapbookDocumentDto), elements: [] }} width={canvas.w} paper={paper} showGuides />
                </Pressable>
                {[...doc.elements].sort((a, b2) => a.z - b2.z).map((element) => (
                  <EditableElement key={element.id} element={element} canvasW={canvas.w} canvasH={canvasH} selected={element.id === selectedId} locked={Boolean(element.locked)} paper={paper}
                    onSelect={() => setSelectedId(element.id)} onGestureBegin={beginGesture} onLiveUpdate={(patch) => livePatch(element.id, patch)} onGestureEnd={() => setGuides([])} />
                ))}
                {guides.map((g, i) => (
                  <View key={i} pointerEvents="none" style={g.axis === 'x' ? { position: 'absolute', left: g.at * canvas.w, top: 0, bottom: 0, width: 1, backgroundColor: c.rose } : { position: 'absolute', top: g.at * canvasH, left: 0, right: 0, height: 1, backgroundColor: c.rose }} />
                ))}
              </View>
            </View>
          </View>

          {selected ? (
            <Surface tone="surface" style={[styles.toolbar, { borderColor: c.line }]}>
              <Row wrap gap={2}>
                <IconButton icon="copy-outline" label="Duplicate element" size={36} onPress={() => { const res = duplicateElementInDocument(doc, selected.id); commitDoc(res.document); if (res.element) setSelectedId(res.element.id); }} />
                <IconButton icon="trash-outline" label="Delete element" size={36} onPress={() => { commitDoc(removeElement(doc, selected.id)); setSelectedId(null); }} />
                <IconButton icon={selected.locked ? 'lock-closed' : 'lock-open-outline'} label={selected.locked ? 'Unlock element' : 'Lock element'} size={36} selected={selected.locked} onPress={() => patchSelected({ locked: !selected.locked })} />
                <IconButton icon="arrow-up-circle-outline" label="Bring forward" size={36} onPress={() => commitDoc(reorderElements(doc, selected.id, 'forward'))} />
                <IconButton icon="arrow-down-circle-outline" label="Send backward" size={36} onPress={() => commitDoc(reorderElements(doc, selected.id, 'backward'))} />
                <IconButton icon="chevron-up" label="Nudge up" size={36} onPress={() => patchSelected({ y: clamp(selected.y - 0.02, 0, 1 - selected.h) })} />
                <IconButton icon="chevron-down" label="Nudge down" size={36} onPress={() => patchSelected({ y: clamp(selected.y + 0.02, 0, 1 - selected.h) })} />
                <IconButton icon="chevron-back" label="Nudge left" size={36} onPress={() => patchSelected({ x: clamp(selected.x - 0.02, 0, 1 - selected.w) })} />
                <IconButton icon="chevron-forward" label="Nudge right" size={36} onPress={() => patchSelected({ x: clamp(selected.x + 0.02, 0, 1 - selected.w) })} />
                <IconButton icon="resize-outline" label="Make larger" size={36} onPress={() => { const w = clamp(selected.w + 0.03, 0.05, 1); const h = clamp(selected.h + 0.03, 0.05, 1); patchSelected({ w, h, x: clamp(selected.x, 0, 1 - w), y: clamp(selected.y, 0, 1 - h) }); }} />
                <IconButton icon="contract-outline" label="Make smaller" size={36} onPress={() => patchSelected({ w: clamp(selected.w - 0.03, 0.05, 1), h: clamp(selected.h - 0.03, 0.05, 1) })} />
                <IconButton icon="refresh-outline" label="Rotate left" size={36} onPress={() => patchSelected({ rotation: clamp((selected.rotation ?? 0) - 5, -180, 180) })} />
                <IconButton icon="reload-outline" label="Rotate right" size={36} onPress={() => patchSelected({ rotation: clamp((selected.rotation ?? 0) + 5, -180, 180) })} />
                {selected.type === 'text' ? <Button size="sm" variant="secondary" icon="text-outline" label="Edit text" onPress={() => openTextEditor(selected)} /> : null}
                <Button size="sm" variant="outline" icon="color-palette-outline" label="Style" onPress={() => setStyleOpen(true)} />
              </Row>
              <Text variant="caption" color={c.inkMuted}>Drag to move, pinch to resize, rotate with two fingers — or use the accessible buttons above. Selected: {selected.type}.</Text>
            </Surface>
          ) : <Text variant="caption" color={c.inkMuted} center>Tap an element to edit it. Pinch to resize and twist to rotate. Use the Elements list for an accessible alternative.</Text>}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.addBar}>
            <Button size="sm" variant="secondary" icon="image-outline" label="Photo" onPress={() => setSheet('photo')} />
            <Button size="sm" variant="secondary" icon="text-outline" label="Text" onPress={addText} />
            <Button size="sm" variant="secondary" icon="happy-outline" label="Sticker" onPress={() => setSheet('sticker')} />
            <Button size="sm" variant="secondary" icon="scan-outline" label="Frame" onPress={() => setSheet('frame')} />
            <Button size="sm" variant="secondary" icon="shapes-outline" label="Shape" onPress={() => addElement({ type: 'shape', x: 0.3, y: 0.36, w: 0.4, h: 0.24, shape: 'arch', color: '#C4A16D' })} />
            <Button size="sm" variant="secondary" icon="remove-outline" label="Tape" onPress={() => setSheet('tape')} />
            <Button size="sm" variant="secondary" icon="mic-outline" label="Voice" onPress={() => setSheet('voice')} />
            <Button size="sm" variant="secondary" icon="color-fill-outline" label="Background" onPress={() => setSheet('background')} />
            <Button size="sm" variant="outline" icon="grid-outline" label="Add template page" onPress={async () => { await saveNow(false); router.push({ pathname: '/memories/scrapbook-templates', params: { bookId: b.id } }); }} />
          </ScrollView>
          <Row gap={space.xs} wrap style={{ justifyContent: 'center' }}>
            <Button size="sm" variant="outline" icon="add-circle-outline" label="Blank page" onPress={() => void addBlankPage()} />
            <Button size="sm" variant="outline" icon="copy-outline" label="Duplicate page" onPress={() => void duplicatePage()} />
            <Button size="sm" variant="outline" icon="trash-outline" label="Delete page" onPress={() => setDeletePageOpen(true)} />
            {pageIndex > 0 ? <Button size="sm" variant="outline" icon="chevron-back" label="Previous page" onPress={() => void switchPage(b.pages[pageIndex - 1]!.id)} /> : null}
            {pageIndex >= 0 && pageIndex < b.pages.length - 1 ? <Button size="sm" variant="outline" icon="chevron-forward" label="Next page" onPress={() => void switchPage(b.pages[pageIndex + 1]!.id)} /> : null}
          </Row>
        </>
      )}

      {/* Photo picker */}
      <Sheet visible={sheet === 'photo'} title="Add a photograph or video" subtitle="Choose from your private library or upload something new." onClose={() => setSheet(null)}>
        <Stack gap={space.sm}>
          <Row gap={space.xs} wrap>
            <Button size="sm" icon="image-outline" label={uploading === 'photo' ? 'Uploading…' : 'Upload photo'} loading={uploading === 'photo'} onPress={() => void addUploaded('photo')} />
            <Button size="sm" variant="secondary" icon="videocam-outline" label={uploading === 'video' ? 'Uploading…' : 'Upload video'} loading={uploading === 'video'} onPress={() => void addUploaded('video')} />
          </Row>
          <View style={styles.pickerGrid}>
            {mediaItems.filter((x) => x.media.kind === 'image' || x.media.kind === 'video').map(({ media, memoryTitle }) => (
              <Pressable key={media.id} accessibilityRole="button" accessibilityLabel={`Use photo from ${memoryTitle}`} onPress={() => addElement({ type: 'photo', x: 0.18, y: 0.2, w: 0.64, h: 0.42, mediaId: media.id, mediaKind: media.kind === 'video' ? 'video' : 'image', frameKey: 'frame-ivory', caption: media.caption ?? null })}
                style={[styles.pickerTile, { borderColor: c.line }]}>
                <MemoryImage mediaId={media.id} variant="thumbnail" style={{ width: '100%', height: 82 }} label={memoryTitle} video={media.kind === 'video'} />
              </Pressable>
            ))}
          </View>
          {mediaItems.filter((x) => x.media.kind === 'image' || x.media.kind === 'video').length === 0 ? <Text variant="small" color={c.inkMuted}>No photos yet. Upload one above.</Text> : null}
        </Stack>
      </Sheet>

      {/* Sticker / frame / tape asset pickers */}
      {(['sticker', 'frame', 'tape'] as const).map((kind) => (
        <Sheet key={kind} visible={sheet === kind} title={kind === 'sticker' ? 'Stickers' : kind === 'frame' ? 'Photo frames' : 'Decorative tapes'} subtitle="Original NOOR illustrations." onClose={() => setSheet(null)}>
          <View style={styles.pickerGrid}>
            {assetList(kind).map((asset) => (
              <Pressable key={asset.id} accessibilityRole="button" accessibilityLabel={asset.name} onPress={() => applyAsset(asset, kind)} style={[styles.assetTile, { borderColor: c.line, backgroundColor: c.paper }]}>
                <MemoryMotif motif={kind === 'frame' ? asset.data.style as string ?? 'voice' : kind === 'tape' ? `tape-${asset.data.motif ?? asset.key}` : asset.key} width={64} height={64} palette={Array.isArray(asset.data.palette) ? asset.data.palette as string[] : undefined} label={asset.name} />
                <Text variant="caption" color={c.inkMuted} numberOfLines={1} center>{asset.name}</Text>
              </Pressable>
            ))}
          </View>
        </Sheet>
      ))}

      {/* Voice sheet */}
      <Sheet visible={sheet === 'voice'} title="Voice memory" subtitle="Record your own voice or choose a recording you already saved." onClose={() => setSheet(null)}>
        <Stack gap={space.md}>
          <Text variant="caption" color={c.inkMuted}>Only record people who have given consent. Recordings are never sent to external AI transcription services.</Text>
          {recorder.recording ? (
            <Surface tone="primarySoft" style={{ gap: space.xs }}>
              <Text variant="cardTitle" color={c.ink}>{recorder.paused ? 'Paused' : 'Recording'} · {formatClock(recorder.seconds * 1000)}</Text>
              <Row gap={space.xs}>
                <Button size="sm" variant="outline" icon={recorder.paused ? 'play-outline' : 'pause-outline'} label={recorder.paused ? 'Resume' : 'Pause'} onPress={recorder.pause} />
                <Button size="sm" icon="stop-outline" label="Stop & attach" loading={uploading === 'voice'} onPress={() => void uploadNewVoice()} />
              </Row>
            </Surface>
          ) : recorder.local ? (
            <Row gap={space.xs} wrap>
              <Button size="sm" icon="attach-outline" label={uploading === 'voice' ? 'Uploading…' : 'Attach recording'} loading={uploading === 'voice'} onPress={() => void attachVoice()} />
              <Button size="sm" variant="outline" label="Discard" onPress={() => recorder.setLocal(null)} />
            </Row>
          ) : (
            <Button variant="secondary" icon="mic-outline" label="Record a voice memory" onPress={async () => { const err = await recorder.start(); if (err) toast({ message: err, tone: 'error' }); }} />
          )}
          <Text variant="small" weight="semibold" color={c.ink}>Or choose a saved voice memory</Text>
          <Stack gap={space.xs}>
            {voiceItems.map((v) => <Button key={v.id} size="sm" variant="outline" icon="mic-outline" label={v.title} onPress={() => addVoiceFromMedia(v.id, v.title)} />)}
            {voiceItems.length === 0 ? <Text variant="small" color={c.inkMuted}>No saved voice memories yet.</Text> : null}
          </Stack>
        </Stack>
      </Sheet>

      {/* Background sheet */}
      <Sheet visible={sheet === 'background'} title="Page background" subtitle="Choose an original paper texture." onClose={() => setSheet(null)}>
        <Row wrap gap={space.xs}>
          {PAPERS.map((key) => (
            <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Background ${key.replace('paper-', '')}`} onPress={() => { if (doc) commitDoc({ ...doc, backgroundKey: key, backgroundTint: null }); setSheet(null); }}
              style={[styles.paperSwatch, { backgroundColor: paperColor(key), borderColor: doc?.backgroundKey === key ? c.rose : c.line }]}>
              <Text variant="caption" color="#4C3B32">{key.replace('paper-', '')}</Text>
            </Pressable>
          ))}
        </Row>
      </Sheet>

      {/* Text editor sheet */}
      <Sheet visible={textSheetOpen} title="Edit text" subtitle="Font, size, colour and alignment are fully editable." onClose={() => setTextSheetOpen(false)}
        footer={<Button label="Apply text" onPress={applyText} />}>
        <Stack gap={space.md}>
          <TextField label="Text" value={textDraft} onChangeText={setTextDraft} multiline maxLength={2000} placeholder="Write something…" />
          {selected ? (
            <>
              <Row wrap gap={space.xs}>{TEXTS_FONTS.map((f) => <Chip key={f.value} label={f.label} selected={(selected.fontFamily ?? 'serif') === f.value} onPress={() => patchSelected({ fontFamily: f.value }, false)} />)}</Row>
              <Row gap={space.xs} align="center">
                <Text variant="small" color={c.ink}>Size {selected.fontSize ?? 18}</Text>
                <Button size="sm" variant="outline" label="−" onPress={() => patchSelected({ fontSize: clamp((selected.fontSize ?? 18) - 2, 8, 96) })} />
                <Button size="sm" variant="outline" label="+" onPress={() => patchSelected({ fontSize: clamp((selected.fontSize ?? 18) + 2, 8, 96) })} />
              </Row>
              <Row wrap gap={space.xs}>{(['regular', 'medium', 'semibold', 'bold'] as const).map((w) => <Chip key={w} label={w} selected={(selected.fontWeight ?? 'regular') === w} onPress={() => patchSelected({ fontWeight: w })} />)}</Row>
              <Row wrap gap={space.xs}>{(['left', 'center', 'right'] as const).map((a) => <Chip key={a} label={a} selected={(selected.align ?? 'left') === a} onPress={() => patchSelected({ align: a })} />)}</Row>
              <Row wrap gap={space.xs}>{COLORS.map((hex) => <Pressable key={hex} accessibilityRole="button" accessibilityLabel={`Text colour ${hex}`} onPress={() => patchSelected({ color: hex })} style={[styles.colorSwatch, { backgroundColor: hex, borderColor: selected.color === hex ? c.rose : c.line }]} />)}</Row>
              <Row gap={space.xs} align="center">
                <Text variant="small" color={c.ink}>Line spacing {(selected.lineSpacing ?? 1.25).toFixed(2)}</Text>
                <Button size="sm" variant="outline" label="−" onPress={() => patchSelected({ lineSpacing: clamp((selected.lineSpacing ?? 1.25) - 0.1, 0.8, 2.5) })} />
                <Button size="sm" variant="outline" label="+" onPress={() => patchSelected({ lineSpacing: clamp((selected.lineSpacing ?? 1.25) + 0.1, 0.8, 2.5) })} />
              </Row>
              <Row wrap gap={space.xs}>{BG_COLORS.map((bg, i) => <Chip key={i} label={bg ? bg : 'None'} selected={(selected.background ?? undefined) === bg} onPress={() => patchSelected({ background: bg ?? null })} />)}</Row>
            </>
          ) : null}
        </Stack>
      </Sheet>

      {/* Style sheet for non-text elements */}
      <Sheet visible={styleOpen} title={selected?.type === 'text' ? 'Text style' : 'Element style'} onClose={() => setStyleOpen(false)}>
        {selected ? (
          <Stack gap={space.md}>
            {selected.type === 'text' ? (
              <>
                <TextField label="Text" value={selected.text ?? ''} onChangeText={(text) => patchSelected({ text }, false)} multiline maxLength={2000} />
                <Row wrap gap={space.xs}>{TEXTS_FONTS.map((f) => <Chip key={f.value} label={f.label} selected={(selected.fontFamily ?? 'serif') === f.value} onPress={() => patchSelected({ fontFamily: f.value })} />)}</Row>
              </>
            ) : null}
            {selected.type === 'photo' || selected.type === 'frame' ? (
              <>
                <TextField label="Caption (also used for screen readers)" value={selected.caption ?? ''} onChangeText={(caption) => patchSelected({ caption }, false)} maxLength={300} />
                <TextField label="Accessible description" value={selected.alt ?? ''} onChangeText={(alt) => patchSelected({ alt }, false)} maxLength={300} />
                {selected.type === 'photo' && selected.mediaId ? <Row gap={space.xs} align="center"><Text variant="small" color={c.ink}>Crop zoom {(selected.crop?.scale ?? 1).toFixed(1)}×</Text><Button size="sm" variant="outline" label="−" onPress={() => patchSelected({ crop: { x: selected.crop?.x ?? 0, y: selected.crop?.y ?? 0, scale: clamp((selected.crop?.scale ?? 1) - 0.2, 1, 4) } })} /><Button size="sm" variant="outline" label="+" onPress={() => patchSelected({ crop: { x: selected.crop?.x ?? 0, y: selected.crop?.y ?? 0, scale: clamp((selected.crop?.scale ?? 1) + 0.2, 1, 4) } })} /></Row> : null}
                <Row wrap gap={space.xs}>{['frame-champagne', 'frame-ivory', 'frame-gold-leaf', 'frame-film', 'frame-minimal', 'frame-linen', 'frame-vintage', 'frame-botanical'].map((key) => <Chip key={key} label={key.replace('frame-', '').replace('-', ' ')} selected={selected.frameKey === key} onPress={() => patchSelected({ frameKey: key })} />)}</Row>
              </>
            ) : null}
            {selected.type === 'shape' || selected.type === 'line' ? (
              <>
                <Row wrap gap={space.xs}>{(['rect', 'circle', 'oval', 'arch', 'heart', 'line'] as const).map((s) => <Chip key={s} label={s} selected={(selected.shape ?? 'rect') === s} onPress={() => patchSelected({ shape: s })} />)}</Row>
                <Row wrap gap={space.xs}>{COLORS.map((hex) => <Pressable key={hex} accessibilityRole="button" accessibilityLabel={`Shape colour ${hex}`} onPress={() => patchSelected({ color: hex })} style={[styles.colorSwatch, { backgroundColor: hex, borderColor: selected.color === hex ? c.rose : c.line }]} />)}</Row>
              </>
            ) : null}
            {selected.type === 'sticker' || selected.type === 'tape' ? (
              <Row wrap gap={space.xs}>{COLORS.map((hex) => <Pressable key={hex} accessibilityRole="button" accessibilityLabel={`Accent colour ${hex}`} onPress={() => patchSelected({ color: hex })} style={[styles.colorSwatch, { backgroundColor: hex, borderColor: selected.color === hex ? c.rose : c.line }]} />)}</Row>
            ) : null}
            <Row gap={space.xs} align="center">
              <Text variant="small" color={c.ink}>Opacity {Math.round((selected.opacity ?? 1) * 100)}%</Text>
              <Button size="sm" variant="outline" label="−" onPress={() => patchSelected({ opacity: clamp((selected.opacity ?? 1) - 0.1, 0.1, 1) })} />
              <Button size="sm" variant="outline" label="+" onPress={() => patchSelected({ opacity: clamp((selected.opacity ?? 1) + 0.1, 0.1, 1) })} />
            </Row>
            <Row gap={space.xs}><Button size="sm" variant="outline" label="Bring to front" onPress={() => commitDoc(reorderElements(doc!, selected.id, 'front'))} /><Button size="sm" variant="outline" label="Send to back" onPress={() => commitDoc(reorderElements(doc!, selected.id, 'back'))} /></Row>
          </Stack>
        ) : <Text variant="small" color={c.inkMuted}>Select an element first.</Text>}
      </Sheet>

      {/* Accessible element list */}
      <Sheet visible={elementsOpen} title="Elements on this page" subtitle="Select an element without using gestures." onClose={() => setElementsOpen(false)}>
        <Stack gap={space.xs}>
          {(doc?.elements ?? []).slice().sort((a, b2) => b2.z - a.z).map((el) => (
            <Pressable key={el.id} accessibilityRole="button" accessibilityLabel={`Select ${el.type}${el.text ? `: ${el.text.slice(0, 40)}` : ''}`} onPress={() => { setSelectedId(el.id); setElementsOpen(false); }}
              style={[styles.listRow, { borderColor: el.id === selectedId ? c.rose : c.line, backgroundColor: c.paper }]}>
              <Icon name={el.type === 'text' ? 'text-outline' : el.type === 'photo' ? 'image-outline' : el.type === 'sticker' ? 'happy-outline' : el.type === 'shape' ? 'shapes-outline' : el.type === 'tape' ? 'remove-outline' : 'scan-outline'} size={18} color={c.gold} />
              <Stack gap={1} style={{ flex: 1 }}><Text variant="small" weight="semibold" color={c.ink}>{el.type}{el.locked ? ' · locked' : ''}</Text><Text variant="caption" color={c.inkMuted} numberOfLines={1}>{el.text || el.caption || el.assetKey || el.frameKey || 'Element'}</Text></Stack>
            </Pressable>
          ))}
          {(doc?.elements ?? []).length === 0 ? <Text variant="small" color={c.inkMuted}>This page is empty. Add something with the buttons above.</Text> : null}
        </Stack>
      </Sheet>

      {/* Pages sheet */}
      <Sheet visible={pagesOpen} title="Pages" subtitle="Switch, reorder, add or remove pages." onClose={() => setPagesOpen(false)}>
        <Stack gap={space.xs}>
          {b.pages.map((p, i) => (
            <View key={p.id} style={[styles.listRow, { borderColor: p.id === pageId ? c.rose : c.line, backgroundColor: c.paper }]}>
              <Text variant="label" color={c.gold}>PAGE {i + 1}</Text>
              <Text variant="small" color={c.ink} style={{ flex: 1 }} numberOfLines={1}>{p.document.elements.find((e) => e.type === 'text' && e.text)?.text || 'Visual page'}</Text>
              <Row gap={2}>
                <IconButton icon="arrow-up-outline" label={`Move page ${i + 1} earlier`} size={32} disabled={i === 0} onPress={() => void reorderPage(i, -1)} />
                <IconButton icon="arrow-down-outline" label={`Move page ${i + 1} later`} size={32} disabled={i === b.pages.length - 1} onPress={() => void reorderPage(i, 1)} />
                <Button size="sm" variant={p.id === pageId ? 'primary' : 'outline'} label={p.id === pageId ? 'Open' : 'Go'} onPress={() => void switchPage(p.id)} />
              </Row>
            </View>
          ))}
          <Row gap={space.xs} wrap style={{ marginTop: space.sm }}>
            <Button size="sm" icon="add-circle-outline" label="Blank page" onPress={() => void addBlankPage()} />
            <Button size="sm" variant="secondary" icon="grid-outline" label="From template" onPress={() => router.push({ pathname: '/memories/scrapbook-templates', params: { bookId: b.id } })} />
          </Row>
        </Stack>
      </Sheet>

      <Dialog visible={conflictOpen} title="This page changed elsewhere" body="Your spouse or another device saved a newer version of this page. Nothing was overwritten. Reload the latest version, or keep your edits as a local draft and continue offline." confirmLabel="Reload latest version" loading={false} onConfirm={() => { setConflictOpen(false); void refreshFromServer(); }} onClose={() => { setConflictOpen(false); setSaveStatus('local'); void localSave(); }} />
      <Dialog visible={deletePageOpen} title="Delete this page?" body="Only this page is removed. The rest of the scrapbook and all original media stay safe." confirmLabel="Delete page" destructive onConfirm={() => void deletePage()} onClose={() => setDeletePageOpen(false)} />
    </Stack>
  );
}

export function ScrapbookTemplatesScreen() {
  const { bookId } = useLocalSearchParams<{ bookId?: string }>();
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const templates = useMemoryQuery(['scrapbookTemplates'], () => api.memories.scrapbookTemplates());
  const [collection, setCollection] = useState<string>('all');
  const [preview, setPreview] = useState<ScrapbookTemplateDto | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const collections = Object.keys(memoriesCollections);
  const width = Math.min((Dimensions.get('window').width - 54) / 2, 220);
  const useTemplate = async (tpl: ScrapbookTemplateDto) => {
    if (!bookId) { router.push('/memories/scrapbooks'); return; }
    setBusy(tpl.key);
    try {
      await api.memories.scrapbooks().addPage(bookId, { templateKey: tpl.key });
      await invalidate();
      toast({ message: `“${tpl.name}” added to your scrapbook.`, tone: 'success' });
      router.back();
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };

  if (templates.isLoading) return <Loading layout="grid" />;
  if (templates.isError || !templates.data) return <ErrorState message={errorText(templates.error)} onRetry={() => void templates.refetch()} />;
  const items = templates.data.items.filter((t) => collection === 'all' || t.collection === collection);
  return (
    <Stack gap={space.md}>
      <MemoriesHero eyebrow="ORIGINAL TEMPLATE COLLECTION" title="100 pages, ten collections." body="Wedding elegance, Our Nikah, botanical, travel, vintage, Ramadan, Eid, anniversary luxury, everyday and modern minimalism. Every layout is original and editable." />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingVertical: 4 }}>
        <Chip label="All 100" selected={collection === 'all'} onPress={() => setCollection('all')} />
        {collections.map((key) => <Chip key={key} label={memoriesCollections[key as keyof typeof memoriesCollections].name} selected={collection === key} onPress={() => setCollection(key)} />)}
      </ScrollView>
      <View style={styles.templateGrid}>
        {items.map((tpl) => {
          const palette = (memoriesCollections[tpl.collection as keyof typeof memoriesCollections] ?? memoriesCollections.wedding_elegance);
          return (
            <View key={tpl.key} style={[styles.templateCard, { borderColor: c.line, backgroundColor: c.paper }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Preview template ${tpl.name}`} onPress={() => setPreview(tpl)}>
                <ScrapbookPageView document={tpl.layout} width={width} paper={tpl.palette[0] ?? palette.paper} />
              </Pressable>
              <Stack gap={2} style={{ padding: 8 }}>
                <Text variant="caption" color={c.gold} numberOfLines={1}>{palette.name.toUpperCase()}{tpl.premium ? ' · PLUS' : ''}</Text>
                <Text variant="cardTitle" color={c.ink} numberOfLines={2}>{tpl.name}</Text>
                <Text variant="caption" color={c.inkMuted} numberOfLines={2}>{tpl.description}</Text>
                <Button size="sm" variant={bookId ? 'primary' : 'outline'} label={busy === tpl.key ? 'Adding…' : bookId ? 'Use in scrapbook' : 'Create a scrapbook'} loading={busy === tpl.key} onPress={() => void useTemplate(tpl)} />
              </Stack>
            </View>
          );
        })}
      </View>
      <Sheet visible={Boolean(preview)} title={preview?.name ?? 'Template'} subtitle={preview ? preview.description : undefined} onClose={() => setPreview(null)}
        footer={preview ? <Button label={bookId ? 'Add to my scrapbook' : 'Create a scrapbook to use this page'} loading={busy === preview.key} onPress={() => void useTemplate(preview)} /> : undefined}>
        {preview ? (
          <Stack gap={space.sm} style={{ alignItems: 'center' }}>
            <ScrapbookPageView document={preview.layout} width={Math.min(Dimensions.get('window').width - 72, 320)} paper={preview.palette[0]} />
            <Text variant="caption" color={c.inkMuted}>Provenance: {preview.provenance} · {preview.license}</Text>
            <Text variant="small" color={c.ink}>Decorative assets: {preview.decorations.join(', ')}</Text>
          </Stack>
        ) : null}
      </Sheet>
    </Stack>
  );
}

const styles = StyleSheet.create({
  canvasShell: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth * 2, overflow: 'hidden', width: '100%', maxWidth: 540 },
  elementInner: { flex: 1, borderRadius: 4 },
  handle: { position: 'absolute', right: -10, top: -10, width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  toolbar: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 2, padding: space.xs, gap: space.xs },
  addBar: { gap: space.xs, paddingVertical: 4 },
  pickerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  pickerTile: { width: 92, height: 84, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth * 2, overflow: 'hidden' },
  assetTile: { width: 104, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth * 2, padding: 6, alignItems: 'center', gap: 4 },
  paperSwatch: { width: 104, height: 72, borderRadius: radius.md, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  colorSwatch: { width: 38, height: 38, borderRadius: 19, borderWidth: 2 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: radius.md, padding: space.sm },
  templateGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  templateCard: { width: '48%', borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 2, overflow: 'hidden' },
});
