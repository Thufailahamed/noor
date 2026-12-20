/**
 * Structured creative document renderer for the Creative Studio (React Native + SVG).
 * Preview, device-rendered image/PDF captures and the animated book reader all draw the same plan produced by
 * `renderPlanForPage` in @noor-together/creative, so positions, typography scale, masks, filters and layer order
 * stay consistent across preview and export. Photographs load only via authorized private media headers.
 */
import type { CreativeDocument, CreativeElement, CreativePage, RenderLayer, RenderPlan } from '@noor-together/creative';
import { renderPlanForPage } from '@noor-together/creative';
import { MemoryImage } from '../memories/shared';
import { MemoryPattern, MemoryMotif, Icon, Text } from '@noor-together/ui';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path, Line } from 'react-native-svg';
import { STUDIO } from './shared';

const SHAPE_TO_MASK: Record<string, string> = {
  rect: 'rectangle', rounded_rect: 'rounded_rectangle', circle: 'circle', oval: 'oval', arch: 'arch', heart: 'heart',
  star: 'islamic_geometric', diamond: 'rounded_rectangle', triangle: 'rounded_rectangle', banner: 'rectangle', wave: 'torn_paper',
  torn_paper: 'torn_paper', line: 'rectangle',
};

const MOTIF_FOR_ASSET: Array<[RegExp, string]> = [
  [/wedding|ring|vow/i, 'anniversary'], [/nikah|arch|islamic/i, 'lantern'], [/botanical|flower|rose|leaf|spruce|sprig/i, 'flower'],
  [/ramadan|lantern|crescent/i, 'lantern'], [/eid|gift|festive|garland/i, 'gift'], [/travel|compass|postcard/i, 'travel'],
  [/home|house|frame|teapot/i, 'home'], [/heart|love|seal|ribbon/i, 'heart'], [/letter|envelope|stamp/i, 'letter'], [/bird/i, 'bird'],
];

function motifFor(assetKey: string | null | undefined): string {
  if (!assetKey) return 'flower';
  for (const [pattern, motif] of MOTIF_FOR_ASSET) if (pattern.test(assetKey)) return motif;
  return 'flower';
}

export interface InteractiveReveal {
  layerId: string;
  element: Extract<CreativeElement, { type: 'interactive' }>;
}

export interface CreativePageViewProps {
  document: CreativeDocument;
  page?: CreativePage | null;
  pageIndex?: number;
  /** Optional fixed render width in logical pixels (used for capture/export previews). */
  width?: number;
  reduceMotion?: boolean;
  interactive?: boolean;
  onInteractivePress?: (reveal: InteractiveReveal) => void;
  /** Show a subtle grid & selection outline for the editor (never captured in export). */
  selectedIds?: string[];
  onLayerPress?: (layerId: string) => void;
  showSelection?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function CreativePageView({ document, page: pageProp, pageIndex = 0, width: fixedWidth, reduceMotion, interactive = false, onInteractivePress, selectedIds = [], onLayerPress, showSelection, style }: CreativePageViewProps) {
  const [measuredWidth, setMeasuredWidth] = useState(fixedWidth ?? 320);
  const width = fixedWidth ?? measuredWidth;
  const page = pageProp ?? document.pages[pageIndex] ?? document.pages[0];
  const ratio = document.canvas.height / document.canvas.width;
  const height = Math.max(1, Math.round(width * ratio));
  const plan = useMemo<RenderPlan | null>(() => {
    if (!page) return null;
    return renderPlanForPage(document, page, { targetWidthPx: Math.max(120, Math.round(width)), variant: 'preview', reduceMotion: Boolean(reduceMotion) });
  }, [document, page, width, reduceMotion]);
  const onLayout = (event: LayoutChangeEvent) => {
    if (fixedWidth) return;
    const next = Math.round(event.nativeEvent.layout.width);
    if (next > 0 && Math.abs(next - measuredWidth) > 2) setMeasuredWidth(next);
  };
  if (!page || !plan) return <View style={[styles.emptyCanvas, { width, height }]} />;
  const scale = width / Math.max(1, plan.widthPx);
  return (
    <View onLayout={onLayout} style={[{ width: fixedWidth ?? '100%', aspectRatio: 1 / ratio, backgroundColor: page.background.color, overflow: 'hidden' }, style]} collapsable={false} accessibilityLabel={`Creative page ${page.name}`}>
      {page.background.type === 'pattern' || page.background.type === 'paper' ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <MemoryPattern patternKey={page.background.patternKey ?? page.background.paperKey ?? 'linen'} palette={[page.background.color, page.background.secondaryColor ?? STUDIO.champagne, STUDIO.espresso]} width={width} height={height} opacity={0.24} />
        </View>
      ) : null}
      {plan.layers.map((layer, index) => (
        <RenderedLayer
          key={layer.id + index} layer={layer} scale={scale} width={width} height={height} reduceMotion={Boolean(reduceMotion)}
          interactive={interactive} selected={showSelection && selectedIds.includes(layer.id)}
          onPress={onLayerPress ? () => onLayerPress(layer.id) : undefined}
          onInteractivePress={onInteractivePress ? (el) => onInteractivePress({ layerId: layer.id, element: el }) : undefined}
        />
      ))}
    </View>
  );
}

function RenderedLayer({ layer, scale, width, height, reduceMotion, interactive, selected, onPress, onInteractivePress }: {
  layer: RenderLayer; scale: number; width: number; height: number; reduceMotion: boolean; interactive: boolean; selected?: boolean;
  onPress?: () => void; onInteractivePress?: (element: Extract<CreativeElement, { type: 'interactive' }>) => void;
}) {
  const el = layer.element;
  const t = el.transform;
  const box: ViewStyle = {
    position: 'absolute', left: `${t.x * 100}%`, top: `${t.y * 100}%`, width: `${t.width * 100}%`, height: `${t.height * 100}%`,
    opacity: layer.opacity, transform: [{ rotate: `${t.rotation}deg` }, { scaleX: t.flipX ? -1 : 1 }, { scaleY: t.flipY ? -1 : 1 }],
  };
  const selectable = onPress ? <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Select layer ${layer.name}`} style={StyleSheet.absoluteFill} /> : null;
  const border = selected ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 2, borderColor: '#4263EB', borderStyle: 'dashed' }]} /> : null;

  if (el.type === 'photo') {
    const radius = el.maskKey === 'circle' ? 999 : el.maskKey === 'oval' ? 999 : el.maskKey === 'arch' ? Math.min(width, height) * 0.4 : el.maskKey === 'heart' ? 24 : el.cornerRadius * scale;
    const maskStyle: ViewStyle = { borderRadius: radius, overflow: 'hidden', borderTopLeftRadius: el.maskKey === 'arch' ? Math.max(width, height) * 0.55 : radius, borderTopRightRadius: el.maskKey === 'arch' ? Math.max(width, height) * 0.55 : radius };
    const frame = layer.frame;
    return (
      <View style={box}>
        <View style={[StyleSheet.absoluteFill, maskStyle, { backgroundColor: layer.adjustments ? '#E7DCCF' : '#D9CBB9' }]}>
          {el.mediaId ? (
            <MemoryImage mediaId={el.mediaId} variant="gallery" style={StyleSheet.absoluteFill as never} label={layer.accessibilityLabel ?? 'Private photograph'} />
          ) : (
            <View style={[StyleSheet.absoluteFill, styles.photoPlaceholder]}><Icon name="image-outline" size={22} color="#8C7A6D" /><Text variant="caption" color="#7C6A60">Photograph</Text></View>
          )}
          {layer.adjustments?.overlays.map((overlay, i) => (
            <View key={i} pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: overlay.color, opacity: overlay.opacity }]} />
          ))}
          {el.maskKey === 'film_strip' ? <FilmSprockets /> : null}
        </View>
        {frame ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: Math.max(1, (frame.borderWidth * scale) / 2), borderColor: frame.borderColor, borderRadius: radius + 2 }, frame.ornament === 'lace' ? { borderStyle: 'dotted' } : null]} />
        ) : null}
        {el.caption ? <Text variant="caption" numberOfLines={1} style={[styles.photoCaption, { fontSize: Math.max(8, 10 * scale) }]} color="#4C3B32">{el.caption}</Text> : null}
        {selectable}{border}
      </View>
    );
  }

  if (el.type === 'text') {
    const tx = layer.text;
    if (!tx) return null;
    const pad = tx.paddingPx;
    return (
      <View style={[box, { backgroundColor: tx.background ?? 'transparent', borderRadius: tx.cornerRadiusPx, padding: pad, overflow: 'hidden', justifyContent: tx.verticalAlign === 'middle' ? 'center' : tx.verticalAlign === 'bottom' ? 'flex-end' : 'flex-start' }]}>
        <Text
          accessibilityRole="text"
          style={{
            fontFamily: tx.fontFamily, fontSize: tx.fontSizePx, lineHeight: Math.max(tx.fontSizePx, tx.lineHeightPx), letterSpacing: tx.letterSpacingPx,
            color: tx.color, textAlign: tx.align as 'left' | 'center' | 'right', writingDirection: tx.direction, fontWeight: '400',
            textShadowColor: el.style.shadow ? el.style.shadow.color : 'transparent', textShadowRadius: el.style.shadow ? Math.max(1, (el.style.shadow.blur * scale) / 3) : 0,
          }}
          numberOfLines={40}
        >
          {el.text}
        </Text>
        {selectable}{border}
      </View>
    );
  }

  if (el.type === 'shape') {
    const shapeKey = SHAPE_TO_MASK[el.shape] ?? 'rectangle';
    return (
      <View style={box}>
        {el.shape === 'line' ? (
          <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none"><Line x1="0" y1="50" x2="100" y2="50" stroke={el.stroke?.color ?? el.fill ?? STUDIO.gold} strokeWidth={Math.max(1, (el.stroke?.width ?? 2))} /></Svg>
        ) : (
          <Svg width="100%" height="100%" viewBox={`0 0 ${Math.max(1, width)} ${Math.max(1, height)}`} preserveAspectRatio="none">
            <Path d={shapePath(shapeKey, Math.max(1, width), Math.max(1, height), el.cornerRadius)} fill={el.fill ?? 'transparent'} stroke={el.stroke?.color ?? 'none'} strokeWidth={(el.stroke?.width ?? 0) * scale} />
          </Svg>
        )}
        {selectable}{border}
      </View>
    );
  }

  if (el.type === 'frame') {
    const inner = el.frameKey ? layer.frame : null;
    return (
      <View style={[box, { borderWidth: Math.max(2, ((inner?.borderWidth ?? 8) * scale) / 1.2), borderColor: inner?.borderColor ?? STUDIO.champagne, borderRadius: el.cornerRadius * scale, backgroundColor: 'transparent' }]}>
        {el.mediaId ? <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: el.cornerRadius * scale }]}><MemoryImage mediaId={el.mediaId} variant="gallery" style={StyleSheet.absoluteFill as never} label="Framed photograph" /></View> : null}
        {selectable}{border}
      </View>
    );
  }

  if (el.type === 'sticker') {
    return (
      <View style={[box, { alignItems: 'center', justifyContent: 'center' }]}>
        <MemoryMotif motif={motifFor(el.assetKey)} width={Math.max(12, width * t.width)} height={Math.max(12, height * t.height)} palette={[el.tint ?? STUDIO.champagne, STUDIO.gold, STUDIO.rose, STUDIO.ink]} />
        {selectable}{border}
      </View>
    );
  }

  if (el.type === 'tape') {
    return (
      <View style={[box, { backgroundColor: el.color ?? '#D9B4A0', opacity: Math.min(0.78, layer.opacity), borderRadius: 2 }]}>
        {selectable}{border}
      </View>
    );
  }

  if (el.type === 'vector') {
    return (
      <View style={box}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none"><Path d={el.path} fill={el.fill ?? 'none'} stroke={el.stroke?.color ?? 'none'} strokeWidth={el.stroke?.width ?? 1} /></Svg>
        {selectable}{border}
      </View>
    );
  }

  if (el.type === 'interactive') {
    const icon = el.interactiveType === 'envelope' ? 'mail-open-outline' : el.interactiveType === 'voice_note' ? 'mic-outline' : el.interactiveType === 'sealed_capsule' ? 'lock-closed-outline' : el.interactiveType === 'film_frame' ? 'film-outline' : el.interactiveType === 'postcard' ? 'albums-outline' : el.interactiveType === 'timeline_marker' ? 'git-commit-outline' : 'flower-outline';
    return (
      <View style={box}>
        <Pressable
          accessibilityRole="button" accessibilityLabel={el.accessibilityLabel}
          onPress={() => { if (interactive && onInteractivePress) onInteractivePress(el); else onPress?.(); }}
          style={[StyleSheet.absoluteFill, styles.interactiveObject, { borderColor: STUDIO.gold, backgroundColor: el.interactiveType === 'sealed_capsule' ? '#2B2730' : '#FAF3EA' }]}
        >
          <Icon name={icon} size={Math.max(15, Math.min(28, width * 0.06))} color={el.interactiveType === 'sealed_capsule' ? STUDIO.champagne : STUDIO.espresso} />
          <Text variant="caption" numberOfLines={2} style={{ fontSize: Math.max(8, Math.min(12, width * 0.025)), textAlign: 'center' }} color={el.interactiveType === 'sealed_capsule' ? STUDIO.ivory : STUDIO.espresso}>{el.title}</Text>
        </Pressable>
        {selectable}{border}
      </View>
    );
  }

  if (el.type === 'video') {
    return (
      <View style={[box, { backgroundColor: '#201E24', overflow: 'hidden', borderRadius: 4 }]}>
        {el.posterMediaId ? <MemoryImage mediaId={el.posterMediaId} variant="thumbnail" style={StyleSheet.absoluteFill as never} label="Video poster" /> : null}
        <View style={[StyleSheet.absoluteFill, styles.videoPlaceholder]}>
          <Icon name="play-circle" size={Math.max(20, Math.min(40, width * 0.09))} color="#FFF" />
          {el.caption ? <Text variant="caption" color="#FFF" numberOfLines={2}>{el.caption}</Text> : null}
        </View>
        {selectable}{border}
      </View>
    );
  }

  if (el.type === 'audio') {
    const bars = Array.from({ length: 18 }, (_, i) => 0.25 + ((el.waveformSeed * (i + 3) * 17) % 70) / 100);
    return (
      <View style={[box, styles.audioObject]}>
        <Icon name="mic-outline" size={16} color={STUDIO.espresso} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, flex: 1, height: 20 }}>
          {bars.map((h, i) => <View key={i} style={{ width: 2, height: Math.max(3, h * 18), backgroundColor: STUDIO.gold, borderRadius: 1 }} />)}
        </View>
        {selectable}{border}
      </View>
    );
  }
  return <View style={box}>{selectable}{border}</View>;
}

function FilmSprockets() {
  return (
    <View pointerEvents="none" style={styles.sprockets}>
      {Array.from({ length: 7 }, (_, i) => <View key={i} style={styles.sprocket} />)}
    </View>
  );
}

function shapePath(maskKey: string, width: number, height: number, cornerRadius: number): string {
  if (maskKey === 'circle') { const r = Math.min(width, height) / 2; return `M${width / 2 - r} ${height / 2} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0 Z`; }
  if (maskKey === 'oval') { return `M0 ${height / 2} A${width / 2} ${height / 2} 0 1 0 ${width} ${height / 2} A${width / 2} ${height / 2} 0 1 0 0 ${height / 2} Z`; }
  if (maskKey === 'heart') return `M${width / 2} ${height * 0.92} C${width * 0.15} ${height * 0.68} 0 ${height * 0.48} 0 ${height * 0.3} C0 ${height * 0.12} ${width * 0.14} 0 ${width * 0.28} 0 C${width * 0.39} 0 ${width * 0.47} ${height * 0.08} ${width / 2} ${height * 0.19} C${width * 0.53} ${height * 0.08} ${width * 0.61} 0 ${width * 0.72} 0 C${width * 0.86} 0 ${width} ${height * 0.12} ${width} ${height * 0.3} C${width} ${height * 0.48} ${width * 0.85} ${height * 0.68} ${width / 2} ${height * 0.92} Z`;
  if (maskKey === 'arch') return `M0 ${height} V${height * 0.36} Q0 0 ${width / 2} 0 Q${width} 0 ${width} ${height * 0.36} V${height} Z`;
  if (maskKey === 'torn_paper') return `M0 4 L${width * 0.12} 0 L${width * 0.26} 5 L${width * 0.4} 1 L${width * 0.55} 6 L${width * 0.7} 1 L${width * 0.85} 5 L${width} 0 V${height - 4} L${width * 0.88} ${height} L${width * 0.72} ${height - 5} L${width * 0.55} ${height} L${width * 0.38} ${height - 4} L${width * 0.2} ${height} L0 ${height - 3} Z`;
  const r = Math.min(cornerRadius, width / 2, height / 2);
  return `M${r} 0 H${width - r} Q${width} 0 ${width} ${r} V${height - r} Q${width} ${height} ${width - r} ${height} H${r} Q0 ${height} 0 ${height - r} V${r} Q0 0 ${r} 0 Z`;
}

const styles = StyleSheet.create({
  emptyCanvas: { backgroundColor: STUDIO.paper, borderRadius: 6 },
  photoPlaceholder: { alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: '#E9DFD3' },
  photoCaption: { position: 'absolute', bottom: 4, left: 4, right: 4, textAlign: 'center', backgroundColor: 'rgba(255,253,248,0.8)', borderRadius: 3, paddingHorizontal: 3 },
  sprockets: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'space-around', paddingVertical: 3 },
  sprocket: { height: 3, marginHorizontal: 3, backgroundColor: 'rgba(250,243,234,0.6)', borderRadius: 1 },
  interactiveObject: { borderWidth: 1.5, borderRadius: 10, alignItems: 'center', justifyContent: 'center', gap: 4, padding: 6 },
  videoPlaceholder: { alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: 'rgba(20,18,24,0.35)' },
  audioObject: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F4EADC', borderRadius: 12, paddingHorizontal: 8, borderWidth: 1, borderColor: STUDIO.champagne, overflow: 'hidden' },
});
