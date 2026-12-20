/** Shared Creative Studio mobile primitives: editorial palette, cards, capture/upload helpers and authorized images. */
import type { CreativeProjectSummaryDto, CreativeTemplateDto } from '@noor-together/types';
import { radius, space } from '@noor-together/design-tokens';
import { Button, Chip, Icon, MemoryMotif, MemoryPattern, MemoriesSprig, PressableScale, Row, Stack, Surface, Text, useTheme } from '@noor-together/ui';
import { captureRef } from 'react-native-view-shot';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import type { ComponentRef, RefObject } from 'react';
import { api } from '../../lib/api';

export const STUDIO = {
  charcoal: '#25252C', ivory: '#FAF3EA', champagne: '#D9B4A0', gold: '#C4A16D', rose: '#B77D79', lavender: '#A69BCB', espresso: '#624B43',
  paper: '#FFFDF8', line: '#E7DCCF', ink: '#2B2220', muted: '#7C6A60', sage: '#8E9E86', navy: '#26334D', blush: '#FCE8F0', parchment: '#F4EADC',
} as const;

export function useStudioColors() {
  const { scheme, colors } = useTheme();
  const dark = scheme === 'dark';
  return {
    scheme, theme: colors, dark,
    bg: dark ? '#18171C' : STUDIO.ivory,
    panel: dark ? '#232229' : STUDIO.paper,
    panelAlt: dark ? '#2C2A33' : '#F3EADF',
    ink: dark ? '#F7F0E6' : STUDIO.ink,
    muted: dark ? '#B9AFA5' : STUDIO.muted,
    line: dark ? '#3B3741' : STUDIO.line,
    gold: dark ? '#D8B984' : '#A4803F',
    charcoal: STUDIO.charcoal,
    canvasBg: dark ? '#111015' : '#EDE4D8',
    studioPanel: '#25252C',
    studioText: '#FAF3EA',
  };
}

/** Editorial header used across the Creative Studio. */
export function StudioHero({ eyebrow, title, body, children, dark }: { eyebrow: string; title: string; body?: string; children?: React.ReactNode; dark?: boolean }) {
  const c = useStudioColors();
  return (
    <View style={[styles.hero, { backgroundColor: dark ? c.studioPanel : c.panelAlt, borderColor: c.line }]}>
      <MemoriesSprig width={58} height={28} />
      <Text variant="label" color={dark ? STUDIO.champagne : c.gold}>{eyebrow.toUpperCase()}</Text>
      <Text variant="display" color={dark ? STUDIO.ivory : c.ink} style={{ fontSize: 34, lineHeight: 39 }}>{title}</Text>
      {body ? <Text color={dark ? '#D8CEC2' : c.muted} style={{ lineHeight: 23, maxWidth: 620 }}>{body}</Text> : null}
      {children}
    </View>
  );
}

export function StudioSection({ title, subtitle, action, onAction, children }: { title: string; subtitle?: string; action?: string; onAction?: () => void; children?: React.ReactNode }) {
  const c = useStudioColors();
  return (
    <Stack gap={space.sm}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end', gap: space.sm }}>
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="editorial" color={c.ink} style={{ fontSize: 25, lineHeight: 30 }}>{title}</Text>
          {subtitle ? <Text variant="small" color={c.muted}>{subtitle}</Text> : null}
        </Stack>
        {action && onAction ? <Button size="sm" variant="outline" label={action} onPress={onAction} /> : null}
      </Row>
      {children}
    </Stack>
  );
}

export function PrivacyNote({ children, icon = 'lock-closed-outline' }: { children: React.ReactNode; icon?: string }) {
  const c = useStudioColors();
  return (
    <View style={[styles.privacy, { backgroundColor: c.panel, borderColor: c.line }]}>
      <Icon name={icon} size={17} color={c.gold} />
      <Text variant="caption" color={c.muted} style={{ flex: 1, lineHeight: 18 }}>{children}</Text>
    </View>
  );
}

export function Notice({ children, tone = 'info' }: { children: React.ReactNode; tone?: 'info' | 'warning' | 'success' }) {
  const c = useStudioColors();
  const bg = tone === 'warning' ? (c.dark ? '#3B2D22' : '#FBF0E2') : tone === 'success' ? (c.dark ? '#21322A' : '#EAF2E8') : c.panelAlt;
  return <View style={[styles.privacy, { backgroundColor: bg, borderColor: c.line }]}><Icon name={tone === 'warning' ? 'alert-circle-outline' : tone === 'success' ? 'checkmark-circle-outline' : 'information-circle-outline'} size={17} color={c.gold} /><Text variant="caption" color={c.ink} style={{ flex: 1, lineHeight: 18 }}>{children}</Text></View>;
}

export function EmptyStudio({ icon, title, body, action, onAction }: { icon: string; title: string; body: string; action?: string; onAction?: () => void }) {
  const c = useStudioColors();
  return (
    <Surface tone="surface" style={[styles.empty, { backgroundColor: c.panel, borderColor: c.line }]}>
      <View style={[styles.emptyIcon, { backgroundColor: c.panelAlt }]}><Icon name={icon} size={26} color={c.gold} /></View>
      <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>{title}</Text>
      <Text variant="small" color={c.muted} center style={{ maxWidth: 360, lineHeight: 20 }}>{body}</Text>
      {action && onAction ? <Button size="sm" label={action} onPress={onAction} /> : null}
    </Surface>
  );
}

/** Visual template preview card (procedural artwork, never a copyrighted thumbnail). */
export function TemplateCard({ template, selected, onPress, width = 156 }: { template: CreativeTemplateDto; selected?: boolean; onPress: () => void; width?: number }) {
  const c = useStudioColors();
  const bg = template.preview.backgroundKey.includes('midnight') || template.preview.backgroundKey.includes('espresso') ? '#222B3D' : template.colorPalette[0] ?? STUDIO.ivory;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`Template ${template.title}${template.entitlement === 'plus_future' ? ', future Plus collection' : ''}`} onPress={onPress} style={{ width }}
      contentStyle={[styles.tplCard, { backgroundColor: bg, borderColor: selected ? c.gold : c.line }]}>
      <View style={styles.tplArt}>
        <MemoryPattern patternKey={template.collection.split('_')[0] ?? 'linen'} palette={template.colorPalette.length >= 2 ? template.colorPalette : [bg, STUDIO.gold, STUDIO.espresso]} width={width} height={132} opacity={0.28} />
        <View style={styles.tplMotif}><MemoryMotif motif={template.preview.motifKey} width={72} height={72} palette={template.colorPalette.length >= 2 ? template.colorPalette : [bg, STUDIO.gold, STUDIO.rose, STUDIO.ink]} /></View>
        {template.favorited ? <View style={[styles.favDot, { backgroundColor: c.gold }]}><Icon name="heart" size={11} color="#FFF" /></View> : null}
      </View>
      <View style={{ padding: space.xs, gap: 2 }}>
        <Text variant="caption" weight="semibold" color={bg === '#222B3D' ? STUDIO.ivory : STUDIO.ink} numberOfLines={1}>{template.title}</Text>
        <Text variant="caption" color={bg === '#222B3D' ? '#D5C8B8' : STUDIO.muted} numberOfLines={1}>{template.category.replaceAll('_', ' ')} · v{template.version}</Text>
        {template.entitlement === 'plus_future' ? <Text variant="caption" color={c.gold}>Future Plus collection</Text> : null}
      </View>
    </PressableScale>
  );
}

/** Steam-punk free project card with cover motif, status and export status. */
export function ProjectCard({ project, onPress, width = 158 }: { project: CreativeProjectSummaryDto; onPress: () => void; width?: number }) {
  const c = useStudioColors();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`Open ${project.title}`} onPress={onPress} style={{ width }}
      contentStyle={[styles.projectCard, { backgroundColor: c.panel, borderColor: c.line }]}>
      <View style={[styles.projectCover, { backgroundColor: c.panelAlt }]}>
        <MemoryMotif motif={project.kind === 'collage' ? 'flower' : project.kind === 'memory_book' ? 'book' : project.kind === 'gift' ? 'gift' : 'ribbon'} width={66} height={66} palette={[c.panelAlt, c.gold, STUDIO.rose, c.ink]} />
        {project.isFavorite ? <View style={[styles.favDot, { backgroundColor: STUDIO.rose }]}><Icon name="heart" size={11} color="#FFF" /></View> : null}
        {project.visibility === 'shared' ? <View style={[styles.sharedBadge, { backgroundColor: c.panel }]}><Icon name="people-outline" size={11} color={c.gold} /></View> : null}
      </View>
      <Stack gap={2} style={{ padding: space.xs }}>
        <Text variant="caption" weight="semibold" color={c.ink} numberOfLines={2}>{project.title}</Text>
        <Text variant="caption" color={c.muted} numberOfLines={1}>{project.kind.replaceAll('_', ' ')} · {project.pageCount} page{project.pageCount === 1 ? '' : 's'}</Text>
        {project.exportStatus ? <Text variant="caption" color={project.exportStatus === 'failed' ? '#B4493F' : c.gold}>Export {project.exportStatus}</Text> : null}
      </Stack>
    </PressableScale>
  );
}

/** Uploads a device-rendered JPEG/PNG or video artifact through the authorized private media pipeline. */
export async function uploadRenderedArtifact(uri: string, mime: string, options: { kind?: 'image' | 'video' | 'export'; originalName?: string; width?: number | null; height?: number | null; durationMs?: number | null } = {}) {
  const response = await fetch(uri);
  const data = await response.arrayBuffer();
  const uploaded = await api.memories.media.upload(data, mime, {
    kind: options.kind ?? (mime.startsWith('video/') ? 'video' : 'image'), originalName: options.originalName ?? (mime.startsWith('video/') ? 'film.mp4' : 'rendered.jpg'),
    width: options.width ?? null, height: options.height ?? null, durationMs: options.durationMs ?? null, metadataRemoved: true,
  });
  return uploaded.media;
}

/** Captures a React Native view into a device JPEG (same renderer as preview). */
export type ViewCaptureRef = RefObject<ComponentRef<typeof View> | null>;

export async function captureJpeg(ref: ViewCaptureRef, options: { width?: number; height?: number; quality?: number } = {}): Promise<string> {
  if (!ref.current) throw new Error('The canvas is not ready to capture yet.');
  return captureRef(ref as unknown as Parameters<typeof captureRef>[0], {
    format: 'jpg', quality: options.quality ?? 0.94, result: 'tmpfile',
    ...(options.width ? { width: options.width } : null), ...(options.height ? { height: options.height } : null),
  });
}

/** Captures a real PNG (lossless). The format must match what is uploaded and declared to the server. */
export async function capturePng(ref: ViewCaptureRef, options: { width?: number; height?: number } = {}): Promise<string> {
  if (!ref.current) throw new Error('The canvas is not ready to capture yet.');
  return captureRef(ref as unknown as Parameters<typeof captureRef>[0], {
    format: 'png', result: 'tmpfile',
    ...(options.width ? { width: options.width } : null), ...(options.height ? { height: options.height } : null),
  });
}

export async function downloadJobArtifactToCache(mediaId: string, mime: string) {
  const { downloadAndShareMedia } = await import('../memories/shared');
  return downloadAndShareMedia(mediaId, mime);
}

export const CREATIVE_KIND_LABEL: Record<string, string> = {
  scrapbook: 'Scrapbook', collage: 'Collage', card: 'Card', invitation: 'Invitation', poster: 'Poster', memory_book: 'Interactive memory book',
  wedding_book: 'Wedding book', travel_journal: 'Travel journal', printable: 'Printable', social: 'Social design', gift: 'Digital gift', timeline_poster: 'Story poster', film: 'Film',
};

export function creativeStudioStyles() {
  return {
    chipRow: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: space.xs },
    studioToolbar: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 6, alignItems: 'center' as const },
  };
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.xs, overflow: 'hidden' },
  privacy: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: space.sm },
  empty: { alignItems: 'center', gap: space.sm, padding: space.xl, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  tplCard: { borderRadius: radius.lg, borderWidth: 1.5, overflow: 'hidden' },
  tplArt: { height: 132, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tplMotif: { position: 'absolute' },
  favDot: { position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  projectCard: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  projectCover: { height: 116, alignItems: 'center', justifyContent: 'center' },
  sharedBadge: { position: 'absolute', top: 8, left: 8, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
