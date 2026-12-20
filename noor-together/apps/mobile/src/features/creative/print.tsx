/** Print Studio: print specs, safe areas/bleed, validation and device-rendered PDF pages. */
import { PRINT_PAGE_SIZES, normalizePrintSpec, printGeometry, type PrintSpec } from '@noor-together/creative';
import { radius, space } from '@noor-together/design-tokens';
import type { CreativeDocument, PrintProjectDto } from '@noor-together/types';
import { Button, Chip, Dialog, ErrorState, Icon, IconButton, Loading, Row, Segmented, Sheet, Stack, Surface, Text, TextField, useToast } from '@noor-together/ui';
import { router } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '../../lib/api';
import { useMe } from '../../lib/hooks';
import { downloadAndShareMedia, pickAndUploadImage } from '../memories/shared';
import { CreativePageView } from './renderer';
import { captureJpeg, Notice, PrivacyNote, StudioHero, StudioSection, uploadRenderedArtifact, useStudioColors, type ViewCaptureRef } from './shared';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const PAPER: Array<PrintProjectDto['paperType']> = ['matte', 'gloss', 'linen', 'cotton'];
const DPI_CHOICES = [150, 300, 600];

interface PrintForm {
  id: string | null;
  title: string;
  pageSizeKey: string;
  widthMm: string;
  heightMm: string;
  orientation: 'portrait' | 'landscape';
  marginMm: string;
  bleedMm: string;
  safeAreaMm: string;
  dpi: number;
  paperType: PrintProjectDto['paperType'];
  pageCount: number;
  visibility: 'private' | 'shared';
  creativeProjectId: string | null;
  status: 'draft' | 'ready';
}

function formFromProject(project: PrintProjectDto): PrintForm {
  return {
    id: project.id, title: project.title, pageSizeKey: project.pageSizeKey, widthMm: String(project.widthMm), heightMm: String(project.heightMm),
    orientation: project.orientation, marginMm: String(project.marginMm), bleedMm: String(project.bleedMm), safeAreaMm: String(project.safeAreaMm),
    dpi: project.dpi, paperType: project.paperType, pageCount: project.pageCount, visibility: project.visibility,
    creativeProjectId: project.creativeProjectId, status: project.status === 'ready' || project.status === 'exported' || project.status === 'exporting' ? 'ready' : 'draft',
  };
}

function emptyForm(): PrintForm {
  return {
    id: null, title: '', pageSizeKey: 'a4', widthMm: '210', heightMm: '297', orientation: 'portrait', marginMm: '10', bleedMm: '0',
    safeAreaMm: '6', dpi: 300, paperType: 'matte', pageCount: 1, visibility: 'private', creativeProjectId: null, status: 'draft',
  };
}

export function PrintStudioScreen() {
  const c = useStudioColors();
  const toast = useToast();
  const me = useMe().data;
  const [sheet, setSheet] = useState(false);
  const [form, setForm] = useState<PrintForm>(emptyForm);
  const [saveBusy, setSaveBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PrintProjectDto | null>(null);
  const [renderProject, setRenderProject] = useState<PrintProjectDto | null>(null);
  const [renderDoc, setRenderDoc] = useState<CreativeDocument | null>(null);
  const [renderPageIndex, setRenderPageIndex] = useState(0);
  const [renderStatus, setRenderStatus] = useState<string | null>(null);
  const [uploadedPages, setUploadedPages] = useState<string[]>([]);
  const previewRef = useRef<ComponentRef<typeof View>>(null);
  const captureRefObj = previewRef as unknown as ViewCaptureRef;

  const printQuery = useQuery({ queryKey: ['creative', 'print-projects'], queryFn: () => api.creative.printProjects.list() });
  const projectsQuery = useQuery({ queryKey: ['creative', 'projects', 'print-picker'], queryFn: () => api.creative.projects.list({ limit: 40, sort: 'recent' }) });

  const patch = (p: Partial<PrintForm>) => setForm((prev) => ({ ...prev, ...p }));

  const selectPageSize = (key: string) => {
    const preset = PRINT_PAGE_SIZES.find((p) => p.key === key);
    patch({ pageSizeKey: key, ...(preset && !preset.custom ? { widthMm: String(preset.widthMm), heightMm: String(preset.heightMm) } : null) });
  };

  const openCreate = () => { setForm(emptyForm()); setUploadedPages([]); setSheet(true); };
  const openEdit = (project: PrintProjectDto) => { setForm(formFromProject(project)); setUploadedPages([]); setSheet(true); };

  const buildSpec = (): PrintSpec => normalizePrintSpec({
    pageSizeKey: form.pageSizeKey,
    widthMm: form.pageSizeKey === 'custom' ? Number(form.widthMm) : undefined,
    heightMm: form.pageSizeKey === 'custom' ? Number(form.heightMm) : undefined,
    orientation: form.orientation, marginMm: Number(form.marginMm), bleedMm: Number(form.bleedMm), safeAreaMm: Number(form.safeAreaMm),
    dpi: form.dpi, paperType: form.paperType, proofed: form.status === 'ready',
  });
  const liveGeometry = useMemo(() => printGeometry(buildSpec()), [form]);

  const save = async () => {
    if (!form.title.trim()) { toast({ message: 'Give this print project a title.', tone: 'error' }); return; }
    const spec = buildSpec();
    const payload = {
      title: form.title.trim(), pageSizeKey: spec.pageSizeKey, widthMm: spec.widthMm, heightMm: spec.heightMm, orientation: spec.orientation,
      marginMm: spec.marginMm, bleedMm: spec.bleedMm, safeAreaMm: spec.safeAreaMm, dpi: spec.dpi, paperType: spec.paperType,
      pageCount: Math.max(1, Math.min(100, form.pageCount)), visibility: form.visibility, status: form.status,
      creativeProjectId: form.creativeProjectId,
    };
    setSaveBusy(true);
    try {
      if (form.id) await api.creative.printProjects.update(form.id, payload);
      else await api.creative.printProjects.create(payload);
      await printQuery.refetch();
      setSheet(false);
      toast({ message: form.id ? 'Print settings updated.' : 'Print project created.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setSaveBusy(false);
  };

  const remove = async () => {
    if (!deleteTarget) return;
    try {
      await api.creative.printProjects.remove(deleteTarget.id);
      setDeleteTarget(null);
      await printQuery.refetch();
      toast({ message: 'Print project removed. Linked creative projects are untouched.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
  };

  const uploadPrintPage = async () => {
    try {
      const media = await pickAndUploadImage();
      if (media) {
        if (uploadedPages.length >= 100) { toast({ message: 'PDF exports are limited to 100 pages.', tone: 'error' }); return; }
        setUploadedPages((prev) => [...prev, media.id]);
      }
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
  };

  const renderPdf = async (project: PrintProjectDto, linkUploadedPages: string[] = []) => {
    setRenderProject(project);
    setRenderStatus('Preparing pages…');
    setUploadedPages(linkUploadedPages);
    setRenderDoc(null);
    setRenderPageIndex(0);
    try {
      const mediaIds: string[] = [];
      let linkedDocument: CreativeDocument | null = null;
      if (project.creativeProjectId) {
        setRenderStatus('Loading linked design…');
        const detail = await api.creative.projects.get(project.creativeProjectId);
        linkedDocument = detail.document;
        if (!linkedDocument) throw new Error('The linked creative project has no document to print yet.');
        setRenderDoc(linkedDocument);
        const geo = project.geometry ?? printGeometry(project.spec);
        const width = Math.min(6000, Math.max(1200, geo.pixelWidth));
        const height = Math.round(width * (linkedDocument.canvas.height / linkedDocument.canvas.width));
        for (let i = 0; i < linkedDocument.pages.length; i++) {
          if (i >= 100) break;
          setRenderPageIndex(i);
          setRenderStatus(`Rendering page ${i + 1} of ${Math.min(100, linkedDocument.pages.length)} at ${project.dpi} DPI…`);
          await wait(260);
          if (!previewRef.current) throw new Error('The print preview is not ready yet.');
          const uri = await captureJpeg(captureRefObj, { width, height, quality: 0.94 });
          const uploaded = await uploadRenderedArtifact(uri, 'image/jpeg', { kind: 'image', originalName: `print-page-${i + 1}.jpg`, width, height });
          mediaIds.push(uploaded.id);
        }
      }
      for (const id of linkUploadedPages) mediaIds.push(id);
      if (!mediaIds.length) throw new Error('Link a creative project with pages or add at least one rendered page JPEG first.');
      setRenderStatus('Assembling printable PDF…');
      const job = await api.creative.exports.create({
        kind: 'print_project', projectId: project.creativeProjectId, printProjectId: project.id, format: 'pdf',
        resolution: 'print', aspect: project.pageSizeKey, dpi: project.dpi, includeBleed: project.bleedMm > 0,
        title: project.title, pageMediaIds: mediaIds,
      });
      if (job.status === 'completed' && job.resultMediaId) {
        await downloadAndShareMedia(job.resultMediaId, 'application/pdf', `${project.title}.pdf`);
        setRenderStatus(null);
        setRenderProject(null);
        await printQuery.refetch();
        toast({ message: `PDF ready with ${mediaIds.length} page${mediaIds.length === 1 ? '' : 's'}.`, tone: 'success' });
      } else {
        setRenderStatus(`PDF export was queued (${job.stage ?? job.status}). Check Recent exports in Creative Studio.`);
      }
    } catch (error) {
      setRenderStatus(null);
      setRenderProject(null);
      setRenderDoc(null);
      toast({ message: errorText(error), tone: 'error' });
    }
  };

  const items = printQuery.data?.items ?? [];

  return (
    <Stack gap={space.lg}>
      <StudioHero eyebrow="PRINT STUDIO" title="Designed for paper, checked before you print." body="Prepare A4, US Letter, square photo books, cards and posters with safe areas, bleed and DPI checks. Pages render on your device; the server assembles a real PDF from your own uploaded page images.">
        <Row wrap gap={space.xs} style={{ marginTop: space.sm }}>
          <Button size="sm" icon="add-outline" label="New print project" onPress={openCreate} />
          <Button size="sm" variant="outline" icon="color-palette-outline" label="Creative Studio" onPress={() => router.push('/memories/creative')} />
        </Row>
      </StudioHero>
      <PrivacyNote>Print projects follow the same private-by-default rules as Creative Studio. Use “Proof read” only when you have personally reviewed a test page; NOOR Together never claims professional print certification or guarantees paper colour.</PrivacyNote>

      <StudioSection title="Print projects" subtitle="Choose a size and safe area, link a design, then export a raster PDF at your selected DPI.">
        {printQuery.isLoading ? <Loading layout="cards" /> : printQuery.isError ? <ErrorState message={errorText(printQuery.error)} onRetry={() => void printQuery.refetch()} /> : items.length === 0 ? (
          <Surface tone="surface" style={[styles.empty, { backgroundColor: c.panel, borderColor: c.line }]}>
            <Icon name="print-outline" size={28} color={c.gold} />
            <Text variant="cardTitle" color={c.ink}>No print projects yet</Text>
            <Text variant="small" color={c.muted} center>Create a print spec, link a Creative Studio design (or upload rendered page JPEGs) and export a PDF.</Text>
            <Button size="sm" label="New print project" onPress={openCreate} />
          </Surface>
        ) : (
          <Stack gap={space.sm}>
            {items.map((project) => {
              const validation = project.validation;
              const geometry = project.geometry ?? printGeometry(project.spec);
              const warnings = validation?.warnings ?? [];
              return (
                <Surface key={project.id} tone="surface" style={[styles.card, { backgroundColor: c.panel, borderColor: c.line }]}>
                  <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: space.sm }}>
                    <Stack gap={2} style={{ flex: 1 }}>
                      <Text variant="cardTitle" color={c.ink}>{project.title}</Text>
                      <Text variant="caption" color={c.muted}>
                        {PRINT_PAGE_SIZES.find((p) => p.key === project.pageSizeKey)?.label ?? project.pageSizeKey} · {project.orientation} · {project.pageCount} page{project.pageCount === 1 ? '' : 's'} · {project.dpi} DPI · {project.paperType}
                      </Text>
                      <Text variant="caption" color={c.gold}>
                        Media box {Math.round(geometry.mediaBoxMm.width)} × {Math.round(geometry.mediaBoxMm.height)} mm · {geometry.pixelWidth} × {geometry.pixelHeight} px · {project.visibility === 'shared' ? 'Shared' : 'Only me'} · {project.status}
                      </Text>
                    </Stack>
                    <Row gap={4}>
                      {project.canEdit ? <IconButton icon="create-outline" label={`Edit print project ${project.title}`} size={34} onPress={() => openEdit(project)} /> : null}
                      {project.canDelete ? <IconButton icon="trash-outline" label={`Delete print project ${project.title}`} size={34} onPress={() => setDeleteTarget(project)} /> : null}
                    </Row>
                  </Row>
                  {validation && !validation.valid ? <Notice tone="warning">{validation.errors.join(' ')}</Notice> : null}
                  {warnings.length ? <Text variant="caption" color={c.muted}>{warnings.slice(0, 3).join(' ')}</Text> : null}
                  <Row wrap gap={space.xs}>
                    <Button size="sm" icon="document-text-outline" label={project.creativeProjectId ? 'Render linked pages to PDF' : 'Add page images'} onPress={() => { if (project.creativeProjectId) void renderPdf(project); else { setRenderProject(project); setUploadedPages([]); setRenderStatus('Add rendered page JPEGs below, then build the PDF.'); } }} />
                    {project.creativeProjectId ? <Button size="sm" variant="outline" icon="color-palette-outline" label="Open design" onPress={() => router.push({ pathname: '/memories/creative-editor', params: { id: project.creativeProjectId! } })} /> : null}
                  </Row>
                </Surface>
              );
            })}
          </Stack>
        )}
      </StudioSection>

      {renderProject ? (
        <StudioSection title={`PDF render · ${renderProject.title}`} subtitle={renderStatus ?? 'Review the page preview, then build your PDF.'}>
          <Surface tone="surface" style={[styles.renderPanel, { backgroundColor: c.panel, borderColor: c.line }]}>
            {renderDoc ? (
              <>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text variant="caption" color={c.muted}>Page {renderPageIndex + 1} of {renderDoc.pages.length}</Text>
                  <Row gap={4}>
                    <IconButton icon="chevron-back-outline" label="Previous print page" size={32} disabled={renderPageIndex <= 0} onPress={() => setRenderPageIndex((i) => Math.max(0, i - 1))} />
                    <IconButton icon="chevron-forward-outline" label="Next print page" size={32} disabled={renderPageIndex >= renderDoc.pages.length - 1} onPress={() => setRenderPageIndex((i) => Math.min(renderDoc.pages.length - 1, i + 1))} />
                  </Row>
                </Row>
                <View ref={previewRef} collapsable={false} style={{ alignItems: 'center', paddingVertical: space.sm }}>
                  <CreativePageView document={renderDoc} pageIndex={renderPageIndex} width={Math.min(360, Math.max(250, (renderProject.geometry?.pixelWidth ?? 1240) * 0.26))} />
                </View>
              </>
            ) : (
              <Stack gap={space.sm}>
                <Text variant="small" color={c.ink}>No linked creative project. Add page JPEGs rendered on this device (one image per PDF page, in order).</Text>
                <Row wrap gap={space.xs}>
                  <Button size="sm" variant="secondary" icon="image-outline" label="Add rendered page JPEG" onPress={() => void uploadPrintPage()} />
                  <Button size="sm" variant="outline" label="Clear pages" disabled={!uploadedPages.length} onPress={() => setUploadedPages([])} />
                </Row>
                <Text variant="caption" color={c.muted}>{uploadedPages.length} page image{uploadedPages.length === 1 ? '' : 's'} ready. Target {renderProject.geometry?.pixelWidth} × {renderProject.geometry?.pixelHeight} px at {renderProject.dpi} DPI.</Text>
              </Stack>
            )}
            <Row wrap gap={space.xs}>
              <Button size="sm" icon="document-text-outline" label="Build PDF" loading={Boolean(renderStatus && renderStatus.includes('…')) && (Boolean(renderDoc) || uploadedPages.length > 0)} disabled={Boolean(renderDoc) ? false : uploadedPages.length === 0} onPress={() => void renderPdf(renderProject, uploadedPages)} />
              <Button size="sm" variant="outline" label="Cancel" onPress={() => { setRenderProject(null); setRenderDoc(null); setRenderStatus(null); setUploadedPages([]); }} />
            </Row>
          </Surface>
        </StudioSection>
      ) : null}

      <Sheet visible={sheet} title={form.id ? 'Edit print settings' : 'New print project'} subtitle="Changes recalculate geometry immediately. Nothing is printed automatically." onClose={() => setSheet(false)} footer={<Button label={form.id ? 'Save changes' : 'Create print project'} loading={saveBusy} onPress={() => void save()} />}>
        <Stack gap={space.sm}>
          <TextField label="Project title" value={form.title} onChangeText={(title) => patch({ title })} maxLength={160} placeholder="Our wedding book — A4" />
          <Text variant="small" weight="semibold" color={c.ink}>Page size</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs }}>
            {PRINT_PAGE_SIZES.map((size) => <Chip key={size.key} label={size.label} selected={form.pageSizeKey === size.key} onPress={() => selectPageSize(size.key)} />)}
          </ScrollView>
          {form.pageSizeKey === 'custom' ? (
            <Row gap={space.sm}>
              <View style={{ flex: 1 }}><TextField label="Width (mm)" value={form.widthMm} onChangeText={(widthMm) => patch({ widthMm })} keyboardType="number-pad" /></View>
              <View style={{ flex: 1 }}><TextField label="Height (mm)" value={form.heightMm} onChangeText={(heightMm) => patch({ heightMm })} keyboardType="number-pad" /></View>
            </Row>
          ) : null}
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Orientation</Text>
            <Segmented value={form.orientation} onChange={(v) => patch({ orientation: v as PrintForm['orientation'] })} label="Orientation" options={[{ value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Landscape' }]} />
          </Stack>
          <Row gap={space.sm}>
            <View style={{ flex: 1 }}><TextField label="Margin (mm)" value={form.marginMm} onChangeText={(marginMm) => patch({ marginMm })} keyboardType="number-pad" maxLength={4} /></View>
            <View style={{ flex: 1 }}><TextField label="Bleed (mm)" value={form.bleedMm} onChangeText={(bleedMm) => patch({ bleedMm })} keyboardType="number-pad" maxLength={4} /></View>
            <View style={{ flex: 1 }}><TextField label="Safe area (mm)" value={form.safeAreaMm} onChangeText={(safeAreaMm) => patch({ safeAreaMm })} keyboardType="number-pad" maxLength={4} /></View>
          </Row>
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Resolution</Text>
            <Row wrap gap={space.xs}>{DPI_CHOICES.map((dpi) => <Chip key={dpi} label={`${dpi} DPI`} selected={form.dpi === dpi} onPress={() => patch({ dpi })} />)}</Row>
          </Stack>
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Paper</Text>
            <Row wrap gap={space.xs}>{PAPER.map((paperType) => <Chip key={paperType} label={paperType} selected={form.paperType === paperType} onPress={() => patch({ paperType })} />)}</Row>
          </Stack>
          <Row gap={space.sm}>
            <View style={{ flex: 1 }}>
              <TextField label="Pages" value={String(form.pageCount)} onChangeText={(value) => patch({ pageCount: Math.max(1, Math.min(100, Number(value.replace(/[^0-9]/g, '')) || 1)) })} keyboardType="number-pad" maxLength={3} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="small" weight="semibold" color={c.ink}>Status</Text>
              <Segmented value={form.status} onChange={(v) => patch({ status: v as PrintForm['status'] })} label="Print status" options={[{ value: 'draft', label: 'Draft' }, { value: 'ready', label: 'Proof read' }]} />
            </View>
          </Row>
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Visibility</Text>
            <Segmented value={form.visibility} onChange={(v) => patch({ visibility: v as PrintForm['visibility'] })} label="Print project visibility" options={[{ value: 'private', label: 'Only me' }, { value: 'shared', label: 'Share with spouse' }]} />
          </Stack>
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Linked creative project (optional)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs }}>
              <Chip label="None" selected={!form.creativeProjectId} onPress={() => patch({ creativeProjectId: null })} />
              {(projectsQuery.data?.items ?? []).map((project) => <Chip key={project.id} label={`${project.title} · ${project.pageCount}p`} selected={form.creativeProjectId === project.id} onPress={() => patch({ creativeProjectId: project.id })} />)}
            </ScrollView>
          </Stack>
          <Notice tone="info">
            Trim {liveGeometry.trimMm.width} × {liveGeometry.trimMm.height} mm · Media box {Math.round(liveGeometry.mediaBoxMm.width)} × {Math.round(liveGeometry.mediaBoxMm.height)} mm · {liveGeometry.pixelWidth} × {liveGeometry.pixelHeight} px. Rendered JPEG pages are embedded as raster images; text is not selectable.
          </Notice>
          {liveGeometry.warnings.length ? <Notice tone="warning">{liveGeometry.warnings.join(' ')}</Notice> : null}
        </Stack>
      </Sheet>

      <Dialog visible={Boolean(deleteTarget)} title="Delete print project?" body="This removes the print settings only. Your creative project, memories and media stay untouched." confirmLabel="Delete" destructive onConfirm={() => void remove()} onClose={() => setDeleteTarget(null)} />
      {me?.couple ? null : <Notice tone="warning">Pair with your spouse to use Creative Studio projects.</Notice>}
    </Stack>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: space.sm, padding: space.xl, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  card: { gap: space.sm, padding: space.md, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  renderPanel: { gap: space.sm, padding: space.md, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
});
