/** Renders structured scrapbook page documents. The document stays editable; previews are derived from it. */
import { fonts, radius } from '@noor-together/design-tokens';
import type { ScrapbookDocumentDto, ScrapbookDocumentElement } from '@noor-together/types';
import { Icon, MemoryMotif, MemoryPattern, Text } from '@noor-together/ui';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { MemoryImage, useMemorialColors } from './shared';

const PAPER_COLORS: Record<string, string> = {
  'paper-ivory': '#FAF3EA', 'paper-default': '#F7F2EA', 'paper-parchment': '#E9D8C7', 'paper-linen': '#F1E9DD',
  'paper-cotton-rag': '#FBF8F2', 'paper-kraft': '#D9BF9E', 'paper-vintage-paper': '#E8DAC3', 'paper-watercolor': '#F6F0E8',
  'paper-midnight': '#26334D', 'paper-blush': '#FCE8F0', 'paper-sage': '#EDF2EA', 'paper-champagne': '#F4E6D2',
  'paper-espresso': '#4A3B35', 'paper-sky': '#EDF3F8', 'paper-grid': '#FAF9F5', 'paper-dots': '#FBFAF6', 'paper-floral': '#FBF3F1',
};

export function paperColor(key: string | null | undefined): string {
  return PAPER_COLORS[key ?? ''] ?? '#FAF3EA';
}

function ShapeView({ shape, color }: { shape: string | null | undefined; color: string }) {
  const kind = shape ?? 'rect';
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
      {kind === 'circle' || kind === 'oval' ? <Ellipse cx={50} cy={50} rx={48} ry={kind === 'oval' ? 30 : 48} fill={color} /> : null}
      {kind === 'arch' ? <Path d="M8 100V44a42 42 0 0 1 84 0v56z" fill={color} /> : null}
      {kind === 'heart' ? <Path d="M50 92C16 68 8 48 14 28a20 20 0 0 1 36-4 20 20 0 0 1 36 4c6 20-2 40-36 64z" fill={color} /> : null}
      {kind === 'line' ? <Rect x={0} y={44} width={100} height={12} rx={6} fill={color} /> : null}
      {kind === 'rect' ? <Rect x={0} y={0} width={100} height={100} rx={6} fill={color} /> : null}
    </Svg>
  );
}

/** The inner visual of a single page element, scaled for a 360pt-wide canvas. */
export function ElementContent({ element, scale, paper }: { element: ScrapbookDocumentElement; scale: number; paper?: string }) {
  const c = useMemorialColors();
  const fs = (element.fontSize ?? 18) * scale;
  if (element.type === 'photo' || element.type === 'frame') {
    const hasMedia = Boolean(element.mediaId);
    const frameStyle = frameStyleFor(element.frameKey);
    if (element.voiceMediaId) {
      return (
        <View style={[styles.elementFill, styles.voiceElement, { borderRadius: element.cornerRadius ? element.cornerRadius * scale : 8, borderWidth: frameStyle.width, borderColor: frameStyle.color, backgroundColor: 'rgba(183,125,121,0.14)' }]}>
          <Icon name="mic-outline" size={22 * Math.max(0.8, scale)} color={c.rose} /><Text variant="caption" color={c.ink} numberOfLines={1}>{element.caption ?? 'Voice memory'}</Text>
        </View>
      );
    }
    return (
      <View style={[styles.elementFill, { borderRadius: element.cornerRadius ? element.cornerRadius * scale : 4, borderWidth: frameStyle.width, borderColor: frameStyle.color, overflow: 'hidden', backgroundColor: hasMedia ? '#E8DED2' : 'rgba(255,255,255,0.42)' }]}>
        {hasMedia ? <MemoryImage mediaId={element.mediaId} variant="gallery" style={StyleSheet.absoluteFill as never} label={element.alt ?? element.caption ?? 'Scrapbook photo'} video={element.mediaKind === 'video'} /> : (
          <View style={styles.placeholder}><Icon name={element.type === 'frame' ? 'scan-outline' : 'image-outline'} size={24 * Math.max(0.8, scale)} color={c.gold} /><Text variant="caption" color={c.inkMuted} numberOfLines={1}>{element.caption ?? 'Add a photograph'}</Text></View>
        )}
        {element.mediaKind === 'video' && hasMedia ? <View style={styles.videoMark}><Icon name="play" size={16} color="#FFF" /></View> : null}
        {element.caption && hasMedia ? <View style={styles.captionBand}><Text variant="caption" color="#FFF" numberOfLines={1} style={{ fontSize: Math.max(8, 9 * scale) }}>{element.caption}</Text></View> : null}
      </View>
    );
  }
  if (element.type === 'text') {
    const family = element.fontFamily === 'sans' ? fonts.body : element.fontFamily === 'hand' ? fonts.display : fonts.editorial;
    const weight = element.fontWeight === 'bold' ? 'bold' : element.fontWeight === 'semibold' ? 'semibold' : element.fontWeight === 'medium' ? 'medium' : 'regular';
    return (
      <View style={[styles.elementFill, { backgroundColor: element.background ?? 'transparent', padding: 4 * scale, borderRadius: (element.cornerRadius ?? 0) * scale, justifyContent: 'flex-start' }]}>
        <Text style={{ fontFamily: family, fontSize: fs, lineHeight: fs * (element.lineSpacing ?? 1.25), color: element.color ?? c.ink, textAlign: element.align ?? 'left', fontStyle: element.fontStyle ?? 'normal', fontWeight: weight === 'regular' ? '400' : weight === 'medium' ? '500' : weight === 'semibold' ? '600' : '700' }}>
          {element.text ?? ''}
        </Text>
      </View>
    );
  }
  if (element.type === 'shape' || element.type === 'line') return <View style={styles.elementFill}><ShapeView shape={element.type === 'line' ? 'line' : element.shape} color={element.color ?? '#C4A16D'} /></View>;
  if (element.type === 'tape') return <MemoryMotif motif="tape" width="100%" height="100%" label="Decorative tape" palette={[paper ?? '#FAF3EA', element.color ?? '#C4A16D', '#B77D79', c.ink]} opacity={element.opacity ?? 0.95} />;
  // sticker and anything decorative
  return <MemoryMotif motif={String(element.assetKey ?? 'sprig')} width="100%" height="100%" label={element.alt ?? undefined} palette={[paper ?? '#FAF3EA', element.color ?? '#B77D79', '#C4A16D', c.ink]} />;
}

export function frameStyleFor(frameKey: string | null | undefined): { width: number; color: string; radius: number } {
  const key = (frameKey ?? '').toLowerCase();
  if (key.includes('gold')) return { width: 5, color: '#C4A16D', radius: 4 };
  if (key.includes('film')) return { width: 7, color: '#2B2622', radius: 2 };
  if (key.includes('ivory') || key.includes('lace')) return { width: 6, color: '#FFFFFF', radius: 6 };
  if (key.includes('botanical')) return { width: 4, color: '#8E9E86', radius: 12 };
  if (key.includes('vintage')) return { width: 4, color: '#7C5F48', radius: 3 };
  if (key.includes('minimal')) return { width: 1.5, color: '#D8D2C8', radius: 2 };
  if (key.includes('arch')) return { width: 5, color: '#B77D79', radius: 40 };
  if (key.includes('linen')) return { width: 5, color: '#E8DFD2', radius: 6 };
  return { width: 3, color: '#E9D8C7', radius: 6 };
}

/** Renders a page. In reading mode a press can open a linked memory. */
export function ScrapbookPageView({ document, width, paper, onElementPress, selectedId, showGuides }: {
  document: ScrapbookDocumentDto; width: number; paper?: string; onElementPress?: (element: ScrapbookDocumentElement) => void; selectedId?: string | null; showGuides?: boolean;
}) {
  const c = useMemorialColors();
  const height = Math.round(width * (4 / 3));
  const scale = width / 360;
  const bg = document.backgroundTint ?? paper ?? paperColor(document.backgroundKey);
  return (
    <View style={{ width, height, backgroundColor: bg, borderRadius: radius.sm, overflow: 'hidden' }}>
      <MemoryPattern patternKey={document.backgroundKey.replace(/^paper-/, '')} palette={[bg, '#C4A16D', '#B77D79']} width={width} height={height} opacity={0.32} />
      {showGuides ? (
        <>
          {[1, 2].map((i) => <View key={`v${i}`} pointerEvents="none" style={{ position: 'absolute', left: (width / 3) * i, top: 0, bottom: 0, width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(66,99,235,0.18)' }} />)}
          {[1, 2, 3].map((i) => <View key={`h${i}`} pointerEvents="none" style={{ position: 'absolute', top: (height / 4) * i, left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(66,99,235,0.18)' }} />)}
        </>
      ) : null}
      {[...document.elements].sort((a, b) => a.z - b.z).map((element) => (
        <View
          key={element.id}
          pointerEvents={onElementPress ? 'auto' : 'none'}
          onTouchEnd={onElementPress && (element.memoryId || element.type === 'photo' || element.type === 'text') ? () => onElementPress(element) : undefined}
          style={{
            position: 'absolute', left: element.x * width, top: element.y * height, width: element.w * width, height: element.h * height,
            transform: [{ rotate: `${element.rotation ?? 0}deg` }], opacity: element.opacity ?? 1, zIndex: element.z,
          }}>
          <ElementContent element={element} scale={scale} paper={bg} />
          {selectedId === element.id ? <View pointerEvents="none" style={[styles.selection, { borderColor: c.rose }]} /> : null}
        </View>
      ))}
      {document.elements.length === 0 ? (
        <View style={styles.emptyPage}><Icon name="albums-outline" size={28} color={c.gold} /><Text variant="small" color={c.inkMuted}>An empty page, ready for a photograph.</Text></View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  elementFill: { width: '100%', height: '100%' },
  voiceElement: { alignItems: 'center', justifyContent: 'center', gap: 4, padding: 4 },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8 },
  videoMark: { position: 'absolute', right: 8, top: 8, width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(20,16,14,0.7)', alignItems: 'center', justifyContent: 'center' },
  captionBand: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 6, paddingVertical: 4, backgroundColor: 'rgba(24,20,18,0.55)' },
  selection: { position: 'absolute', inset: -3, borderWidth: 2, borderRadius: 6, borderStyle: 'dashed' },
  emptyPage: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
});
