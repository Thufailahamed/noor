/** Professional Photo Collage Studio — Magic Layouts without AI inference (vertical slice 1). */
import {
  generateMagicLayouts, layoutToLayers, normalizeCreativeDocument, MAGIC_STYLES, type CreativeDocument, type GeneratedLayout,
  type LayoutPhotoInput, type MagicStyle,
} from '@noor-together/creative';
import { radius, space } from '@noor-together/design-tokens';
import { Button, Chip, Icon, IconButton, Loading, Row, Segmented, Stack, Surface, Text, TextField, Toggle, useToast } from '@noor-together/ui';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '../../lib/api';
import { useMe } from '../../lib/hooks';
import { deleteSecureDraft, readSecureDraft, saveSecureDraft } from '../../lib/local-drafts';
import { MemoryImage, pickAndUploadImage, downloadAndShareMedia } from '../memories/shared';
import { CreativePageView } from './renderer';
import { captureJpeg, Notice, PrivacyNote, StudioHero, StudioSection, uploadRenderedArtifact, useStudioColors, type ViewCaptureRef } from './shared';

const ASPECTS: Array<{ value: '4:5' | '1:1' | '16:9' | '4:3' | '9:16'; label: string; preset: string; width: number; height: number }> = [
  { value: '4:5', label: '4:5 Portrait', preset: 'portrait', width: 360, height: 450 },
  { value: '1:1', label: 'Square', preset: 'square', width: 360, height: 360 },
  { value: '16:9', label: '16:9 Landscape', preset: 'landscape', width: 640, height: 360 },
  { value: '4:3', label: '4:3 Classic', preset: 'traditional', width: 480, height: 360 },
  { value: '9:16', label: '9:16 Story', preset: 'story', width: 360, height: 640 },
];

const BACKGROUNDS: Array<{ key: string; label: string; color: string }> = [
  { key: 'paper-ivory', label: 'Ivory', color: '#FAF3EA' }, { key: 'paper-blush', label: 'Blush', color: '#FCE8F0' }, { key: 'paper-champagne', label: 'Champagne', color: '#F4E6D2' },
  { key: 'paper-sage', label: 'Sage', color: '#EDF2EA' }, { key: 'paper-kraft', label: 'Kraft', color: '#D9BF9E' }, { key: 'paper-midnight', label: 'Midnight', color: '#26334D' },
];
const FRAMES: Array<{ key: string | null; label: string }> = [{ key: 'frame-ivory', label: 'Ivory' }, { key: 'frame-polaroid', label: 'Polaroid' }, { key: 'frame-champagne', label: 'Champagne' }, { key: 'frame-gold-leaf', label: 'Gold' }, { key: null, label: 'None' }];
const MASKS = ['rectangle', 'rounded_rectangle', 'arch', 'oval', 'heart', 'polaroid'];

interface CollageDraft {
  title: string; subtitle: string; date: string; style: MagicStyle; aspect: (typeof ASPECTS)[number]['value']; backgroundKey: string; frameKey: string | null; maskKey: string;
  selectedIds: string[]; layout: GeneratedLayout | null; visibility: 'private' | 'shared'; projectId: string | null; projectVersion: number; includeText: boolean;
}

function createDraft(): CollageDraft {
  return { title: 'Our favourite days', subtitle: 'A little collection of us', date: new Date().toISOString().slice(0, 10), style: 'editorial', aspect: '4:5', backgroundKey: 'paper-ivory', frameKey: 'frame-ivory', maskKey: 'rectangle', selectedIds: [], layout: null, visibility: 'private', projectId: null, projectVersion: 1, includeText: true };
}

function documentFromLayout(layout: GeneratedLayout, mediaIds: string[], draft: CollageDraft): CreativeDocument {
  const aspect = ASPECTS.find((a) => a.value === layout.aspect) ?? ASPECTS[0]!;
  const background = BACKGROUNDS.find((b) => b.key === draft.backgroundKey) ?? BACKGROUNDS[0]!;
  const layers = layoutToLayers(layout, mediaIds, { title: draft.title, subtitle: draft.subtitle, date: draft.date }).map((layer) => {
    if (layer.element?.type !== 'photo') return layer;
    return { ...layer, element: { ...layer.element, maskKey: draft.maskKey, frameKey: draft.maskKey === 'polaroid' ? 'frame-polaroid' : draft.frameKey } };
  });
  return normalizeCreativeDocument({
    schemaVersion: 2, kind: 'collage', title: draft.title,
    canvas: { presetKey: aspect.preset, aspect: layout.aspect === '4:5' || layout.aspect === '1:1' || layout.aspect === '16:9' || layout.aspect === '4:3' || layout.aspect === '9:16' ? layout.aspect : 'custom', width: layout.canvas.width, height: layout.canvas.height },
    exportSettings: { formats: ['jpeg', 'png', 'pdf'], defaultFormat: 'jpeg', resolution: '1080p', dpi: 150, quality: 0.95, aspect: layout.aspect as never, includeBleed: false, includeSafeArea: true, transparentBackground: false },
    pages: [{ id: 'page-1', name: layout.title, background: { type: 'paper', color: background.color, paperKey: background.key, overlayOpacity: 0.2 }, layers, transitionKey: null, bookmarked: false, interactive: false }],
  }).document;
}

export function CollageStudioScreen() {
  const c = useStudioColors();
  const toast = useToast();
  const me = useMe().data;
  const draftKey = me ? `noor.creative.collage.${me.user.id}` : null;
  const [draft, setDraft] = useState<CollageDraft>(createDraft);
  const [uploaded, setUploaded] = useState<Array<{ id: string; width: number; height: number; name: string }>>([]);
  const [alternatives, setAlternatives] = useState<GeneratedLayout[]>([]);
  const [altIndex, setAltIndex] = useState(0);
  const [includeText, setIncludeText] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [seed, setSeed] = useState(1);
  const previewRef = useRef<React.ComponentRef<typeof View>>(null);
  const captureRefObj = previewRef as unknown as ViewCaptureRef;
  const restoreRan = useRef(false);

  const memories = useQuery({ queryKey: ['memories', 'list', 'collage-picker'], queryFn: () => api.memories.list({ limit: 60 }) });
  const photos = useMemo(() => {
    const map = new Map<string, { id: string; width: number; height: number; caption: string | null }>();
    for (const memory of memories.data?.items ?? []) {
      for (const media of memory.media) {
        if (media.kind !== 'image' || map.has(media.id)) continue;
        map.set(media.id, { id: media.id, width: media.width ?? 1200, height: media.height ?? 1600, caption: media.caption ?? memory.title });
      }
    }
    for (const item of uploaded) if (!map.has(item.id)) map.set(item.id, { id: item.id, width: item.width || 1200, height: item.height || 1600, caption: item.name });
    return [...map.values()];
  }, [memories.data, uploaded]);

  // Restore a local encrypted offline draft once the user id is known.
  useEffect(() => {
    if (!draftKey || restoreRan.current) return;
    restoreRan.current = true;
    void readSecureDraft<CollageDraft>(draftKey).then((saved) => {
      if (!saved) return;
      setDraft({ ...createDraft(), ...saved, selectedIds: Array.isArray(saved.selectedIds) ? saved.selectedIds : [], layout: saved.layout ?? null });
      setAlternatives(saved.layout ? [saved.layout] : []);
      setIncludeText(saved.includeText ?? true);
      setRestored(true);
    });
  }, [draftKey]);

  // Save local offline draft without binary media or contact with the network.
  useEffect(() => {
    if (!draftKey) return;
    const timer = setTimeout(() => { void saveSecureDraft(draftKey, { ...draft, layout: draft.layout }); }, 600);
    return () => clearTimeout(timer);
  }, [draftKey, draft]);

  const togglePhoto = (id: string) => {
    setDraft((prev) => {
      const exists = prev.selectedIds.includes(id);
      const selectedIds = exists ? prev.selectedIds.filter((x) => x !== id) : prev.selectedIds.length >= 14 ? prev.selectedIds : [...prev.selectedIds, id];
      return { ...prev, selectedIds, layout: null };
    });
    setAlternatives([]);
    setAltIndex(0);
  };

  const uploadPhoto = async () => {
    setBusy('upload');
    try {
      const media = await pickAndUploadImage();
      if (media) {
        setUploaded((prev) => [...prev, { id: media.id, width: media.width ?? 1200, height: media.height ?? 1600, name: media.originalName ?? 'Photo' }]);
        setDraft((prev) => ({ ...prev, selectedIds: prev.selectedIds.length < 14 ? [...prev.selectedIds, media.id] : prev.selectedIds }));
        toast({ message: 'Photograph added privately.', tone: 'success' });
      }
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const layoutPhotos: LayoutPhotoInput[] = useMemo(() => draft.selectedIds.map((id) => {
    const found = photos.find((p) => p.id === id);
    return { id, width: found?.width ?? 1200, height: found?.height ?? 1600, focalPoint: { x: 0.5, y: 0.5 } };
  }), [draft.selectedIds, photos]);

  const generate = (nextSeed = seed) => {
    if (!draft.selectedIds.length) { toast({ message: 'Choose at least one photograph first.', tone: 'error' }); return; }
    setGenerating(true);
    try {
      const results = generateMagicLayouts({
        photos: layoutPhotos, count: draft.selectedIds.length, aspect: draft.aspect, style: draft.style, seed: nextSeed,
        includeText, text: { title: draft.title, subtitle: draft.subtitle, date: draft.date },
      });
      if (!results.length) throw new Error('No layout could be generated for these photos.');
      setAlternatives(results); setAltIndex(0);
      setDraft((prev) => ({ ...prev, layout: results[0]! }));
    } catch (error) { toast({ message: error instanceof Error ? error.message : 'Layout generation failed.', tone: 'error' }); }
    setGenerating(false);
  };

  const regenerate = () => { const next = seed + 1; setSeed(next); generate(next); };

  const selectAlternative = (index: number) => {
    setAltIndex(index);
    const layout = alternatives[index];
    if (layout) setDraft((prev) => ({ ...prev, layout }));
  };

  const patchDraft = (patch: Partial<CollageDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    if (patch.style !== undefined || patch.aspect !== undefined || patch.subtitle !== undefined || patch.title !== undefined || patch.date !== undefined) {
      // Keep the current alternative geometry while typing; geometry changes only on Generate.
    }
  };

  const document = useMemo(() => draft.layout ? documentFromLayout(draft.layout, draft.selectedIds, draft) : null, [draft]);

  const persistProject = useCallback(async (): Promise<{ id: string; version: number } | null> => {
    const current = document;
    if (!current) return null;
    if (draft.projectId) {
      try {
        const saved = await api.creative.projects.update(draft.projectId, { title: draft.title, baseVersion: draft.projectVersion });
        const savedDoc = await api.creative.projects.saveDocument(draft.projectId, { document: current, baseVersion: saved.version, snapshotKind: 'manual', note: 'Collage studio save' });
        setDraft((prev) => ({ ...prev, projectVersion: savedDoc.version }));
        return { id: draft.projectId, version: savedDoc.version };
      } catch (error) {
        if (error instanceof Error && 'code' in error && (error as { code?: string }).code === 'version_conflict') {
          const latest = await api.creative.projects.get(draft.projectId);
          setDraft((prev) => ({ ...prev, projectVersion: latest.version }));
          toast({ message: 'This collage changed elsewhere. Reload the project and save again.', tone: 'error' });
          return null;
        }
        throw error;
      }
    }
    const created = await api.creative.projects.create({
      title: draft.title, kind: 'collage', visibility: draft.visibility, sourceType: 'photos', document: current,
    });
    setDraft((prev) => ({ ...prev, projectId: created.id, projectVersion: created.version }));
    return { id: created.id, version: created.version };
  }, [document, draft.projectId, draft.projectVersion, draft.title, draft.visibility]);

  const save = async (): Promise<{ id: string; version: number } | null> => {
    if (!document) { toast({ message: 'Generate a layout before saving.', tone: 'error' }); return null; }
    setBusy('save');
    try {
      const result = await persistProject();
      if (result) {
        toast({ message: 'Collage saved to your Creative Studio.', tone: 'success' });
        if (draftKey) void deleteSecureDraft(draftKey);
      }
      setBusy(null);
      return result;
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); setBusy(null); return null; }
  };

  const exportJpeg = async () => {
    if (!document) { toast({ message: 'Generate a layout before exporting.', tone: 'error' }); return; }
    setBusy('export');
    try {
      const persisted = await persistProject();
      if (!persisted) { setBusy(null); return; }
      const aspect = ASPECTS.find((a) => a.value === draft.aspect) ?? ASPECTS[0]!;
      const width = 1080; const height = Math.round(width * (aspect.height / aspect.width));
      const uri = await captureJpeg(captureRefObj, { width, height, quality: 0.95 });
      const uploadedMedia = await uploadRenderedArtifact(uri, 'image/jpeg', { kind: 'image', originalName: 'collage-export.jpg', width, height });
      const job = await api.creative.exports.create({ kind: 'collage', projectId: persisted.id, format: 'jpeg', resolution: '1080p', title: draft.title });
      const completed = await api.creative.exports.complete(job.id, { mediaId: uploadedMedia.id, width, height });
      const artifactId = completed.resultMediaId ?? uploadedMedia.id;
      await downloadAndShareMedia(artifactId, 'image/jpeg', `${draft.title}.jpg`);
      toast({ message: 'High-resolution collage exported.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const style = MAGIC_STYLES.find((s) => s.key === draft.style);
  const alternativeDocs = useMemo(() => alternatives.map((layout) => documentFromLayout(layout, draft.selectedIds, { ...draft, layout })), [alternatives, draft]);

  return (
    <Stack gap={space.lg}>
      <StudioHero eyebrow="PHOTO COLLAGE STUDIO" title="A handful of photographs, arranged beautifully." body="Choose photographs, pick a mood and see several original arrangements. Magic Layouts are deterministic — no AI model ever sees your photos.">
        <Row wrap gap={space.xs} style={{ marginTop: space.sm }}>
          <Button size="sm" icon="sparkles-outline" label={draft.layout ? 'Regenerate layouts' : 'Generate layouts'} loading={generating} onPress={() => (draft.layout ? regenerate() : generate())} />
          <Button size="sm" variant="outline" icon="images-outline" label="Add photo" loading={busy === 'upload'} onPress={() => void uploadPhoto()} />
        </Row>
      </StudioHero>
      {restored ? <Notice tone="success">Restored your offline draft from this device. Nothing was uploaded until you save.</Notice> : null}
      <PrivacyNote>Photographs load with your private session headers and are never sent to external design or AI services. Magic Layouts use only photo count, dimensions, orientation and focal points.</PrivacyNote>

      {document && draft.layout ? (
        <StudioSection title="Your collage" subtitle="Tap an alternative below to switch. Preview and export use the same layout arithmetic.">
          <Surface tone="surface" style={[styles.canvasShell, { backgroundColor: c.canvasBg, borderColor: c.line }]}>
            <View ref={previewRef} collapsable={false} style={styles.canvasWrap}>
              <CreativePageView document={document} pageIndex={0} width={340} />
            </View>
          </Surface>
          <Row wrap gap={space.xs} style={{ justifyContent: 'center' }}>
            <Button size="sm" icon="download-outline" label="Export JPEG" loading={busy === 'export'} onPress={() => void exportJpeg()} />
            <Button size="sm" variant="secondary" icon="save-outline" label={draft.projectId ? 'Save changes' : 'Save project'} loading={busy === 'save'} onPress={() => void save()} />
            <Button size="sm" variant="outline" icon="create-outline" label="Edit layers" disabled={!draft.projectId} onPress={() => draft.projectId ? router.push({ pathname: '/memories/creative-editor', params: { id: draft.projectId } }) : toast({ message: 'Save the collage first, then open it in the full editor.', tone: 'info' })} />
            {draft.projectId ? <Button size="sm" variant="outline" icon="albums-outline" label="Open saved" onPress={() => router.push({ pathname: '/memories/creative-editor', params: { id: draft.projectId } })} /> : null}
          </Row>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: 4 }}>
            {alternatives.map((layout, index) => (
              <Pressable key={layout.key} accessibilityRole="button" accessibilityLabel={`Layout alternative ${index + 1}: ${layout.title}`} onPress={() => selectAlternative(index)}
                style={[styles.altCard, { borderColor: altIndex === index ? c.gold : c.line, backgroundColor: c.panel }]}>
                {alternativeDocs[index] && draft.selectedIds.length ? <CreativePageView document={alternativeDocs[index]!} pageIndex={0} width={128} /> : null}
                <Text variant="caption" color={altIndex === index ? c.gold : c.muted} numberOfLines={1} style={{ padding: 6 }}>{layout.title}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </StudioSection>
      ) : null}

      <StudioSection title="1 · Choose photographs" subtitle={`${draft.selectedIds.length} selected${draft.selectedIds.length > 1 ? ' · tap to remove' : ''}. Use the order you select to guide the arrangement.`}>
        <Row wrap gap={space.xs}>
          <Chip label="Add from device" selected={false} onPress={() => void uploadPhoto()} />
          <Chip label={photos.length > 6 ? 'Select first 6' : `Select ${photos.length}`} selected={false} onPress={() => { setDraft((prev) => ({ ...prev, selectedIds: photos.slice(0, 6).map((p) => p.id), layout: null })); setAlternatives([]); }} />
          {draft.selectedIds.length ? <Chip label="Clear selection" selected={false} onPress={() => { setDraft((prev) => ({ ...prev, selectedIds: [], layout: null })); setAlternatives([]); }} /> : null}
        </Row>
        {memories.isLoading ? <Loading layout="cards" /> : photos.length === 0 ? (
          <Notice tone="warning">No photographs yet. Add photos to a memory or upload one here, privately.</Notice>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingBottom: 4 }}>
            {photos.map((photo) => {
              const index = draft.selectedIds.indexOf(photo.id);
              const selected = index >= 0;
              return (
                <Pressable key={photo.id} accessibilityRole="checkbox" accessibilityState={{ checked: selected }} accessibilityLabel={`${selected ? 'Selected photo' : 'Photo'} ${photo.caption ?? ''}`} onPress={() => togglePhoto(photo.id)}
                  style={[styles.photoTile, { borderColor: selected ? c.gold : c.line, backgroundColor: c.panel }]}>
                  <View style={styles.photoThumb}>
                    <MemoryImage mediaId={photo.id} variant="thumbnail" style={StyleSheet.absoluteFill as never} label={photo.caption ?? 'Private photograph'} />
                    {selected ? <View style={[styles.photoOrder, { backgroundColor: c.gold }]}><Text variant="caption" weight="bold" color="#FFF">{index + 1}</Text></View> : null}
                  </View>
                  <Text variant="caption" color={c.muted} numberOfLines={1} style={{ paddingHorizontal: 4, paddingVertical: 4 }}>{photo.caption ?? 'Photo'}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </StudioSection>

      <StudioSection title="2 · Style & words" subtitle={style?.description ?? 'Pick a mood, then generate.'}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingBottom: 4 }}>
          {MAGIC_STYLES.map((s) => <Chip key={s.key} label={s.label} selected={draft.style === s.key} onPress={() => patchDraft({ style: s.key })} />)}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs }}>
          {ASPECTS.map((a) => <Chip key={a.value} label={a.label} selected={draft.aspect === a.value} onPress={() => patchDraft({ aspect: a.value })} />)}
        </ScrollView>
        <TextField label="Title (optional)" value={draft.title} onChangeText={(title) => patchDraft({ title })} maxLength={120} placeholder="Our favourite days" />
        <TextField label="Subtitle (optional)" value={draft.subtitle} onChangeText={(subtitle) => patchDraft({ subtitle })} maxLength={160} placeholder="A little collection of us" />
        <TextField label="Date (optional)" value={draft.date} onChangeText={(date) => patchDraft({ date })} maxLength={40} placeholder="2026" />
        <Row style={{ justifyContent: 'space-between' }}><Text variant="small" color={c.ink}>Include title & date</Text><Toggle value={includeText} onChange={setIncludeText} label="Include text placeholders" /></Row>
        <Button icon="sparkles-outline" label={draft.layout ? 'Generate with these settings' : 'Generate layouts'} loading={generating} onPress={() => generate(seed)} />
      </StudioSection>

      <StudioSection title="3 · Make it yours" subtitle="Background, frame and crop mask apply immediately to the preview and export.">
        <Stack gap={space.xs}>
          <Text variant="small" weight="semibold" color={c.ink}>Background paper</Text>
          <Row wrap gap={space.xs}>
            {BACKGROUNDS.map((bg) => <Pressable key={bg.key} accessibilityRole="button" accessibilityLabel={`Background ${bg.label}`} onPress={() => patchDraft({ backgroundKey: bg.key })} style={[styles.swatch, { backgroundColor: bg.color, borderColor: draft.backgroundKey === bg.key ? c.gold : c.line, borderWidth: draft.backgroundKey === bg.key ? 3 : 1 }]} />)}
          </Row>
        </Stack>
        <Stack gap={space.xs}>
          <Text variant="small" weight="semibold" color={c.ink}>Photograph frame</Text>
          <Row wrap gap={space.xs}>{FRAMES.map((f) => <Chip key={f.label} label={f.label} selected={draft.frameKey === f.key} onPress={() => patchDraft({ frameKey: f.key })} />)}</Row>
        </Stack>
        <Stack gap={space.xs}>
          <Text variant="small" weight="semibold" color={c.ink}>Crop mask</Text>
          <Row wrap gap={space.xs}>{MASKS.map((m) => <Chip key={m} label={m.replaceAll('_', ' ')} selected={draft.maskKey === m} onPress={() => patchDraft({ maskKey: m })} />)}</Row>
        </Stack>
        <Stack gap={space.xs}>
          <Text variant="small" weight="semibold" color={c.ink}>Visibility when saved</Text>
          <Segmented value={draft.visibility} onChange={(v) => patchDraft({ visibility: v as 'private' | 'shared' })} label="Collage visibility" options={[{ value: 'private', label: 'Only me' }, { value: 'shared', label: 'Share with spouse' }]} />
        </Stack>
        <Row gap={space.xs} wrap>
          <IconButton icon="refresh-outline" label="Regenerate alternative layouts" size={40} onPress={() => { const next = seed + 1; setSeed(next); generate(next); }} />
          <Text variant="caption" color={c.muted} style={{ flex: 1, alignSelf: 'center' }}>Spacing and composition vary by distinct structural layout, never colour-only copies. Layout seed {seed}.</Text>
        </Row>
      </StudioSection>
    </Stack>
  );
}

const styles = StyleSheet.create({
  canvasShell: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, padding: space.md, alignItems: 'center' },
  canvasWrap: { borderRadius: 6, overflow: 'hidden', shadowColor: '#1E1A16', shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 5 },
  altCard: { borderRadius: radius.lg, borderWidth: 1.5, overflow: 'hidden', alignItems: 'center' },
  photoTile: { width: 112, borderRadius: radius.md, borderWidth: 2, overflow: 'hidden' },
  photoThumb: { height: 112, overflow: 'hidden' },
  photoOrder: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 40, height: 40, borderRadius: 20 },
});

