/** Animated love cards and private invitations: pressure-free composition, original templates, previews and device renders. */
import {
  ANIMATION_PRESETS, CARD_CATEGORIES, INVITATION_EVENT_TYPES, invitationShareText, validateCardDraft, validateInvitationDraft,
  type CardCategoryKey, type CardDraft, type InvitationDraft, type InvitationEventType,
} from '@noor-together/creative';
import { radius, space } from '@noor-together/design-tokens';
import type { CreativeProjectDetailDto, CreativeProjectSummaryDto, CreativeTemplateDto } from '@noor-together/types';
import { Button, Chip, ErrorState, Icon, IconButton, Loading, Row, Segmented, Stack, Surface, Text, TextField, useToast } from '@noor-together/ui';
import { router } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '../../lib/api';
import { downloadAndShareMedia, pickAndUploadImage } from '../memories/shared';
import { CreativePageView } from './renderer';
import { captureJpeg, Notice, PrivacyNote, StudioHero, StudioSection, uploadRenderedArtifact, useStudioColors, type ViewCaptureRef } from './shared';

function RenderedDesign({ project, title }: { project: CreativeProjectDetailDto; title?: string }) {
  const c = useStudioColors();
  const toast = useToast();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const document = project.document;
  if (!document) return <Notice tone="warning">This project has no design document yet.</Notice>;
  const exportImage = async () => {
    setBusy(true);
    try {
      const width = 1080; const height = Math.round(width * (document.canvas.height / document.canvas.width));
      const uri = await captureJpeg(ref as unknown as ViewCaptureRef, { width, height, quality: 0.95 });
      const media = await uploadRenderedArtifact(uri, 'image/jpeg', { kind: 'image', originalName: `${project.title}.jpg`, width, height });
      const job = await api.creative.exports.create({ kind: project.kind === 'invitation' ? 'invitation' : 'card', projectId: project.id, format: 'jpeg', resolution: '1080p', title: project.title });
      const done = await api.creative.exports.complete(job.id, { mediaId: media.id, width, height, pageCount: 1 });
      await downloadAndShareMedia(done.resultMediaId ?? media.id, 'image/jpeg', `${project.title}.jpg`);
      toast({ message: 'Design exported as JPEG.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(false);
  };
  return (
    <Stack gap={space.sm}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="cardTitle" color={c.ink}>{title ?? project.title}</Text>
        <Text variant="caption" color={c.gold}>{document.pages.length} page · {document.canvas.width}×{document.canvas.height} logical</Text>
      </Row>
      <View style={{ alignItems: 'center' }}>
        <View ref={ref} collapsable={false} style={{ width: 300, borderRadius: 6, overflow: 'hidden' }}>
          <CreativePageView document={document} pageIndex={0} width={300} />
        </View>
      </View>
      <Row wrap gap={space.xs}>
        <Button size="sm" icon="download-outline" label="Export JPEG" loading={busy} onPress={() => void exportImage()} />
        <Button size="sm" variant="outline" icon="create-outline" label="Edit in Creative Studio" onPress={() => router.push({ pathname: '/memories/creative-editor', params: { id: project.id } })} />
        <Button size="sm" variant="outline" icon="print-outline" label="Print Studio" onPress={() => router.push('/memories/print-studio')} />
      </Row>
      <Notice tone="info">Rendered on this device from the same document used by the editor. Exported files are private until you share them yourself.</Notice>
    </Stack>
  );
}

function ProjectChip({ project, onPress }: { project: CreativeProjectSummaryDto; onPress: () => void }) {
  const c = useStudioColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${project.title}`} onPress={onPress} style={[styles.projectChip, { borderColor: c.line, backgroundColor: c.panel }]}>
      <Icon name={project.kind === 'invitation' ? 'mail-outline' : 'heart-outline'} size={18} color={c.gold} />
      <Stack gap={1} style={{ flex: 1 }}>
        <Text variant="caption" weight="semibold" color={c.ink} numberOfLines={1}>{project.title}</Text>
        <Text variant="caption" color={c.muted} numberOfLines={1}>{project.visibility === 'shared' ? 'Shared' : 'Private'} · {project.pageCount} page{project.pageCount === 1 ? '' : 's'} · v{project.version}</Text>
      </Stack>
      <Icon name="chevron-forward" size={16} color={c.muted} />
    </Pressable>
  );
}

export function LoveCardsScreen() {
  const c = useStudioColors();
  const toast = useToast();
  const [category, setCategory] = useState<CardCategoryKey>('i_love_you');
  const [templateKey, setTemplateKey] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [signature, setSignature] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [mediaId, setMediaId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<CreativeProjectDetailDto | null>(null);

  const templatesQuery = useQuery({ queryKey: ['creative', 'templates', 'cards'], queryFn: () => api.creative.templates.list({ category: 'love_card', limit: 60, sort: 'featured' }) });
  const listQuery = useQuery({ queryKey: ['creative', 'projects', 'cards'], queryFn: () => api.creative.projects.list({ kind: 'card', limit: 20, sort: 'recent' }) });

  const categoryMeta = CARD_CATEGORIES.find((item) => item.key === category)!;
  const templates = useMemo(() => {
    const all = templatesQuery.data?.items ?? [];
    const matching = all.filter((t) => t.collection === `cards_${category}`);
    return matching.length ? matching : all.slice(0, 4);
  }, [templatesQuery.data, category]);
  const template: CreativeTemplateDto | null = templates.find((t) => t.key === templateKey) ?? templates[0] ?? null;

  const draft: CardDraft = { category, message, signature: signature || null, recipientName: recipientName || null, mediaId, templateKey: template?.key ?? null };
  const validation = validateCardDraft(draft);

  const attachPhoto = async () => {
    setUploading(true);
    try {
      const media = await pickAndUploadImage();
      if (media) setMediaId(media.id);
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setUploading(false);
  };

  const createCard = async () => {
    if (!validation.ok) { toast({ message: validation.errors[0]!, tone: 'error' }); return; }
    if (!template) { toast({ message: 'Card templates are still loading. Try again in a moment.', tone: 'error' }); return; }
    setBusy(true);
    try {
      const cardTitle = title.trim() || `${categoryMeta.label} card${recipientName.trim() ? ` for ${recipientName.trim()}` : ''}`;
      const fullMessage = `${message.trim()}${signature.trim() ? `\n— ${signature.trim()}` : ''}`;
      const project = await api.creative.projects.create({
        title: cardTitle, kind: 'card', visibility: 'shared', templateKey: template.key, templateVersion: template.version, sourceType: 'template',
        text: { title: cardTitle, message: fullMessage, names: recipientName.trim() || undefined, date: new Date().toISOString().slice(0, 10) },
        mediaIds: mediaId ? [mediaId] : [],
      });
      setCreated(project);
      await listQuery.refetch();
      setTitle(''); setMessage(''); setSignature(''); setRecipientName(''); setMediaId(null);
      toast({ message: 'Card created privately for the two of you.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(false);
  };

  const openExisting = async (id: string) => {
    try { setCreated(await api.creative.projects.get(id)); } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
  };

  const previewTemplateAnim = template?.animation.defaultKey ? ANIMATION_PRESETS.find((a) => a.key === template.animation.defaultKey) : null;

  return (
    <Stack gap={space.lg}>
      <StudioHero eyebrow="ANIMATED CARDS" title="Say it softly, in your own words." body="Fifty original animated card designs across love, thanks, encouragement, Ramadan, Eid and personal duas. A card is a gift — your spouse is never asked to respond, keep a streak or score anything.">
        <Row wrap gap={space.xs} style={{ marginTop: space.sm }}>
          <Button size="sm" variant="outline" icon="color-palette-outline" label="Creative Studio" onPress={() => router.push('/memories/creative')} />
          <Button size="sm" variant="outline" icon="book-outline" label="Read Memory Book" onPress={() => router.push('/memories/memory-book')} />
        </Row>
      </StudioHero>
      <PrivacyNote>Cards are private to your couple space. No open tracking, read receipts or response requests are created. Religious wording is always typed by you — NOOR Together never generates Quranic text, duas or calligraphy.</PrivacyNote>

      {created ? (
        <StudioSection title="Your new card" subtitle="Preview and export, or keep editing layers in Creative Studio.">
          <Surface tone="surface" style={[styles.panel, { backgroundColor: c.panel, borderColor: c.line }]}>
            <RenderedDesign project={created} />
            <Button size="sm" variant="outline" label="Close preview" onPress={() => setCreated(null)} />
          </Surface>
        </StudioSection>
      ) : null}

      <StudioSection title="Choose a card" subtitle="Every category has original designs; choose the one that feels like you.">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 4 }}>
          {CARD_CATEGORIES.map((item) => <Chip key={item.key} label={item.label} selected={category === item.key} onPress={() => { setCategory(item.key); setTemplateKey(null); setCreated(null); }} />)}
        </ScrollView>
        {templatesQuery.isLoading ? <Loading layout="cards" /> : templatesQuery.isError ? <ErrorState message={errorText(templatesQuery.error)} onRetry={() => void templatesQuery.refetch()} /> : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingBottom: 4 }}>
            {templates.map((t) => (
              <Pressable key={t.key} accessibilityRole="button" accessibilityLabel={`Choose card design ${t.title}`} onPress={() => setTemplateKey(t.key)}
                style={[styles.designCard, { borderColor: (template?.key === t.key) ? c.gold : c.line, backgroundColor: t.colorPalette[0] ?? '#FAF3EA' }]}>
                <Icon name={category === 'ramadan' ? 'moon-outline' : category === 'eid' ? 'gift-outline' : 'heart-outline'} size={26} color={t.colorPalette[1] ?? '#C4A16D'} />
                <Text variant="caption" weight="semibold" color={t.colorPalette[0] === '#1E2A44' || t.colorPalette[0] === '#2B2730' ? '#FAF3EA' : '#392330'} numberOfLines={2} style={{ textAlign: 'center', paddingHorizontal: 6 }}>{t.title}</Text>
                <Text variant="caption" color={t.colorPalette[0] === '#1E2A44' || t.colorPalette[0] === '#2B2730' ? '#D9B4A0' : '#7C6A60'} numberOfLines={1}>{t.supportedDimensions[0]?.aspect ?? ''} · {t.entitlement === 'plus_future' ? 'Future Plus' : 'Included'}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
        {template ? <Text variant="caption" color={c.muted}>{template.title} · {template.description}{previewTemplateAnim ? ` Motion: ${previewTemplateAnim.label} (reduced motion shows static).` : ''}</Text> : null}
      </StudioSection>

      <StudioSection title="Write your card" subtitle={`${categoryMeta.label} · pressure-free, no response requested`}>
        <Surface tone="surface" style={[styles.panel, { backgroundColor: c.panel, borderColor: c.line }]}>
          <TextField label="Card heading (optional)" value={title} onChangeText={setTitle} maxLength={120} placeholder={`${categoryMeta.label}`} />
          <TextField label="Your message" value={message} onChangeText={setMessage} multiline maxLength={2000} placeholder={category === 'dua_for_spouse' ? 'Write your own dua in your own words…' : 'Write something only you would say…'} />
          <Row gap={space.sm}>
            <View style={{ flex: 1 }}><TextField label="For (optional)" value={recipientName} onChangeText={setRecipientName} maxLength={80} placeholder="My love" /></View>
            <View style={{ flex: 1 }}><TextField label="Signature (optional)" value={signature} onChangeText={setSignature} maxLength={80} placeholder="Always yours" /></View>
          </Row>
          <Row wrap gap={space.xs}>
            <Button size="sm" variant="outline" icon="image-outline" label={mediaId ? 'Replace photograph' : 'Add a photograph (optional)'} loading={uploading} onPress={() => void attachPhoto()} />
            {mediaId ? <Button size="sm" variant="outline" label="Remove photo" onPress={() => setMediaId(null)} /> : null}
          </Row>
          {validation.errors.map((err) => <Notice key={err} tone="warning">{err}</Notice>)}
          {validation.notices.map((note) => <Notice key={note} tone="info">{note}</Notice>)}
          <Button icon="heart-outline" label="Create card" loading={busy} onPress={() => void createCard()} />
        </Surface>
      </StudioSection>

      <StudioSection title="Your cards" subtitle="Previously created card projects.">
        {listQuery.isLoading ? <Loading layout="list" /> : (listQuery.data?.items.length ?? 0) === 0 ? <Notice tone="info">No cards yet. Create one above — you can export it as a JPEG or keep editing it.</Notice> : (
          <Stack gap={space.xs}>
            {(listQuery.data?.items ?? []).map((project) => <ProjectChip key={project.id} project={project} onPress={() => void openExisting(project.id)} />)}
          </Stack>
        )}
      </StudioSection>
    </Stack>
  );
}

export function InvitationsScreen() {
  const c = useStudioColors();
  const toast = useToast();
  const [eventType, setEventType] = useState<InvitationEventType>('nikah');
  const [templateKey, setTemplateKey] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [hostNames, setHostNames] = useState('');
  const [names, setNames] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('');
  const [venue, setVenue] = useState('');
  const [message, setMessage] = useState('');
  const [dressCode, setDressCode] = useState('');
  const [contactDetails, setContactDetails] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<CreativeProjectDetailDto | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const templatesQuery = useQuery({ queryKey: ['creative', 'templates', 'invitations'], queryFn: () => api.creative.templates.list({ category: 'invitation', limit: 40, sort: 'featured' }) });
  const listQuery = useQuery({ queryKey: ['creative', 'projects', 'invitations'], queryFn: () => api.creative.projects.list({ kind: 'invitation', limit: 20, sort: 'recent' }) });

  const eventMeta = INVITATION_EVENT_TYPES.find((e) => e.key === eventType)!;
  const templates = useMemo(() => {
    const all = templatesQuery.data?.items ?? [];
    const matching = all.filter((t) => t.collection === `invitation_${eventType}`);
    return matching.length ? matching : all.slice(0, 4);
  }, [templatesQuery.data, eventType]);
  const template: CreativeTemplateDto | null = templates.find((t) => t.key === templateKey) ?? templates[0] ?? null;

  const draft: InvitationDraft = { eventType, title, hostNames: hostNames || null, names: names || null, date, time: time || null, venue, message: message || null, dressCode: dressCode || null, contactDetails: contactDetails || null, templateKey: template?.key ?? null };
  const validation = validateInvitationDraft(draft);

  const attachPhoto = async () => {
    setUploading(true);
    try { const media = await pickAndUploadImage(); if (media) setPhotoId(media.id); } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setUploading(false);
  };

  const createInvitation = async () => {
    if (!validation.ok) { toast({ message: validation.errors[0]!, tone: 'error' }); return; }
    if (!template) { toast({ message: 'Invitation templates are still loading. Try again in a moment.', tone: 'error' }); return; }
    setBusy(true);
    try {
      const dateLine = `${date}${time.trim() ? ` · ${time.trim()}` : ''}`;
      const hosts = hostNames.trim() || names.trim();
      const fullMessage = `${message.trim()}${dressCode.trim() ? `\nDress code: ${dressCode.trim()}` : ''}`;
      const project = await api.creative.projects.create({
        title: title.trim(), kind: 'invitation', visibility, templateKey: template.key, templateVersion: template.version, sourceType: 'template',
        text: { title: title.trim(), message: fullMessage || undefined, date: dateLine, names: hosts || undefined },
        mediaIds: photoId ? [photoId] : [],
      });
      // Fill venue/contact placeholders in the instantiated design document, preserving everything else.
      let enriched = project;
      if (project.document) {
        const venueLine = `${venue.trim()}${contactDetails.trim() ? ` · ${contactDetails.trim()}` : ''}`;
        const nextDoc = {
          ...project.document,
          pages: project.document.pages.map((page) => ({
            ...page,
            layers: page.layers.map((layer) => {
              if (layer.kind !== 'element' || layer.element?.type !== 'text') return layer;
              const text = layer.element.text;
              if (/venue|contact/i.test(text)) return { ...layer, element: { ...layer.element, text: venueLine || text } };
              if (hosts && /hosted by|names/i.test(layer.name) && !/^venue/i.test(text)) return layer;
              return layer;
            }),
          })),
        };
        enriched = await api.creative.projects.saveDocument(project.id, { document: nextDoc, baseVersion: project.version, note: 'Invitation details' });
      }
      setCreated(enriched);
      await listQuery.refetch();
      toast({ message: 'Invitation design saved privately. Share the text or image only when you choose.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(false);
  };

  const shareInvitation = async () => {
    if (!validation.ok) { toast({ message: validation.errors[0]!, tone: 'error' }); return; }
    try {
      await Share.share({ message: invitationShareText(draft) });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
  };

  const openExisting = async (id: string) => {
    try { setCreated(await api.creative.projects.get(id)); } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
  };

  return (
    <Stack gap={space.lg}>
      <StudioHero eyebrow="INVITATIONS" title="Gather the people you love." body="Private Nikah, wedding, engagement, family, Eid, iftar, anniversary and custom invitations in original animated designs. No public RSVP website is created — contact details appear only where you write them.">
        <Row wrap gap={space.xs} style={{ marginTop: space.sm }}>
          <Button size="sm" variant="outline" icon="color-palette-outline" label="Creative Studio" onPress={() => router.push('/memories/creative')} />
          <Button size="sm" variant="outline" icon="print-outline" label="Print Studio" onPress={() => router.push('/memories/print-studio')} />
        </Row>
      </StudioHero>
      <PrivacyNote>Invitations live privately inside NOOR Together. Sharing text or exporting an image is always your explicit action. Never enter sensitive details you would not want on a printed card.</PrivacyNote>

      {created ? (
        <StudioSection title="Your invitation" subtitle="Preview, export as JPEG, print, or copy the plain-text summary.">
          <Surface tone="surface" style={[styles.panel, { backgroundColor: c.panel, borderColor: c.line }]}>
            <RenderedDesign project={created} />
            <Row wrap gap={space.xs}>
              <Button size="sm" variant="secondary" icon="share-outline" label="Share invitation text" onPress={() => void shareInvitation()} />
              <Button size="sm" variant="outline" label="Close preview" onPress={() => setCreated(null)} />
            </Row>
            <Text variant="caption" color={c.muted}>Share text uses the current form fields; edit the form and tap again to update. Sharing opens your device share sheet — NOOR Together does not track who receives it.</Text>
          </Surface>
        </StudioSection>
      ) : null}

      <StudioSection title="1 · Occasion & design" subtitle="Each occasion has original designs; all text is yours.">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 4 }}>
          {INVITATION_EVENT_TYPES.map((event) => <Chip key={event.key} label={event.label} selected={eventType === event.key} onPress={() => { setEventType(event.key); setTemplateKey(null); setCreated(null); }} />)}
        </ScrollView>
        {templatesQuery.isLoading ? <Loading layout="cards" /> : templatesQuery.isError ? <ErrorState message={errorText(templatesQuery.error)} onRetry={() => void templatesQuery.refetch()} /> : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingBottom: 4 }}>
            {templates.map((t) => (
              <Pressable key={t.key} accessibilityRole="button" accessibilityLabel={`Choose invitation design ${t.title}`} onPress={() => setTemplateKey(t.key)}
                style={[styles.designCard, { borderColor: template?.key === t.key ? c.gold : c.line, backgroundColor: t.colorPalette[0] ?? '#FAF3EA' }]}>
                <Icon name="mail-open-outline" size={25} color={t.colorPalette[1] ?? '#C4A16D'} />
                <Text variant="caption" weight="semibold" color={t.colorPalette[0] === '#1E2A44' || t.colorPalette[0] === '#2B2730' ? '#FAF3EA' : '#392330'} numberOfLines={2} style={{ textAlign: 'center', paddingHorizontal: 6 }}>{t.title}</Text>
                <Text variant="caption" color={t.colorPalette[0] === '#1E2A44' || t.colorPalette[0] === '#2B2730' ? '#D9B4A0' : '#7C6A60'} numberOfLines={1}>{t.supportedDimensions[0]?.aspect ?? ''} · {t.entitlement === 'plus_future' ? 'Future Plus' : 'Included'}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
        {template ? <Text variant="caption" color={c.muted}>{template.title} · {template.description}</Text> : null}
      </StudioSection>

      <StudioSection title="2 · Details" subtitle={`${eventMeta.label} · fill only what you want guests to see`}>
        <Surface tone="surface" style={[styles.panel, { backgroundColor: c.panel, borderColor: c.line }]}>
          <TextField label="Invitation title" value={title} onChangeText={setTitle} maxLength={160} placeholder={eventType === 'nikah' ? 'Nikah of Aisha & Yusuf' : 'Join us for…'} />
          <Row gap={space.sm}>
            <View style={{ flex: 1 }}><TextField label="Hosts (optional)" value={hostNames} onChangeText={setHostNames} maxLength={140} placeholder="The Rahman and Khan families" /></View>
            <View style={{ flex: 1 }}><TextField label="Names (optional)" value={names} onChangeText={setNames} maxLength={140} placeholder="Aisha & Yusuf" /></View>
          </Row>
          <Row gap={space.sm}>
            <View style={{ flex: 1 }}><TextField label="Event date (YYYY-MM-DD)" value={date} onChangeText={setDate} maxLength={10} placeholder="2026-06-12" /></View>
            <View style={{ flex: 1 }}><TextField label="Time (optional)" value={time} onChangeText={setTime} maxLength={40} placeholder="7:30 PM" /></View>
          </Row>
          <TextField label="Venue or location" value={venue} onChangeText={setVenue} maxLength={200} placeholder="Garden Hall, Manchester" />
          <TextField label="Message (optional)" value={message} onChangeText={setMessage} multiline maxLength={1500} placeholder="Your own words, duas or welcome…" />
          <Row gap={space.sm}>
            <View style={{ flex: 1 }}><TextField label="Dress code (optional)" value={dressCode} onChangeText={setDressCode} maxLength={80} placeholder="Formal, modest" /></View>
            <View style={{ flex: 1 }}><TextField label="Contact (optional)" value={contactDetails} onChangeText={setContactDetails} maxLength={300} placeholder="RSVP by message to…" /></View>
          </Row>
          <Row wrap gap={space.xs}>
            <Button size="sm" variant="outline" icon="image-outline" label={photoId ? 'Replace photograph' : 'Add photograph (optional)'} loading={uploading} onPress={() => void attachPhoto()} />
            {photoId ? <Button size="sm" variant="outline" label="Remove photo" onPress={() => setPhotoId(null)} /> : null}
          </Row>
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Who can see the saved design?</Text>
            <Segmented value={visibility} onChange={(v) => setVisibility(v as 'private' | 'shared')} label="Invitation visibility" options={[{ value: 'private', label: 'Only me' }, { value: 'shared', label: 'Share with spouse' }]} />
          </Stack>
          {validation.errors.map((err) => <Notice key={err} tone="warning">{err}</Notice>)}
          {validation.notices.map((note) => <Notice key={note} tone="info">{note}</Notice>)}
          <Row wrap gap={space.xs}>
            <Button icon="mail-outline" label="Create invitation design" loading={busy} onPress={() => void createInvitation()} />
            <Button variant="secondary" icon="share-outline" label="Share text only" onPress={() => void shareInvitation()} />
          </Row>
        </Surface>
      </StudioSection>

      <StudioSection title="Saved invitations" subtitle="Invitation projects you have designed.">
        {listQuery.isLoading ? <Loading layout="list" /> : (listQuery.data?.items.length ?? 0) === 0 ? <Notice tone="info">No saved invitations yet.</Notice> : (
          <Stack gap={space.xs}>
            {(listQuery.data?.items ?? []).map((project) => <ProjectChip key={project.id} project={project} onPress={() => void openExisting(project.id)} />)}
          </Stack>
        )}
      </StudioSection>
    </Stack>
  );
}

const styles = StyleSheet.create({
  panel: { gap: space.sm, padding: space.md, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  projectChip: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space.sm },
  designCard: { width: 142, minHeight: 104, borderRadius: radius.lg, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: space.sm },
});
