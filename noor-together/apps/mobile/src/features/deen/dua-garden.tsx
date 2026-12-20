/** Dua Garden: a calm, optional visual way to organise supplications. Never growth-based, scored or ranked. */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Button, Dialog, ErrorState, Loading, Row, Select, Stack, Text, TextField, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import type { DuaGardenMarkerDto } from '@noor-together/types';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { DeenCard, DeenHero, DeenNotice, DeenPill, DeenSection } from './shared';
import { GardenFlower } from './v2-art';

function GardenBoard({ markers, onPick, emptyLabel }: { markers: DuaGardenMarkerDto[]; onPick: (m: DuaGardenMarkerDto) => void; emptyLabel: string }) {
  const rows = Math.max(1, Math.ceil(markers.length / 3));
  const height = Math.max(170, rows * 132 + 42);
  return (
    <View style={[styles.board, { height }]}>
      <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 360 300" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id="dg-sky" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#EAF4EE" /><Stop offset="0.58" stopColor="#F8F2E4" /><Stop offset="1" stopColor="#D7EADB" /></LinearGradient>
          <LinearGradient id="dg-hill" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#7FAE91" /><Stop offset="1" stopColor="#3A735C" /></LinearGradient>
        </Defs>
        <Rect width={360} height={300} fill="url(#dg-sky)" />
        <Circle cx={302} cy={48} r={26} fill="#F7E4B5" opacity={0.85} />
        <Path d="M0 128c52-42 110-38 158 0 52-36 118-34 202 6v166H0z" fill="#A9CDB6" />
        <Path d="M0 172c62-34 130-30 196 2 58 28 106 26 164 8v118H0z" fill="url(#dg-hill)" />
        <Path d="M56 128c0-52 16-78 44-88M100 120c4-44 22-64 44-72" stroke="#7C5E42" strokeWidth={4} fill="none" opacity={0.5} />
        <Ellipse cx={180} cy={242} rx={72} ry={20} fill="#D8E9E0" opacity={0.75} />
        <Ellipse cx={180} cy={238} rx={50} ry={13} fill="#9EC7C7" opacity={0.75} />
        <Path d="M180 214v18" stroke="#EAF2EC" strokeWidth={4} strokeLinecap="round" />
        <Path d="M128 166c18-10 36-10 54 0M188 186c18-10 36-10 54 0M36 196c16-8 32-8 48 0" stroke="#3F7A63" strokeWidth={1.4} fill="none" opacity={0.55} />
        <Rect y={272} width={360} height={28} fill="#255745" opacity={0.75} />
      </Svg>
      {markers.length === 0 ? (
        <View style={styles.emptyWrap} pointerEvents="none"><Text variant="small" muted center>{emptyLabel}</Text></View>
      ) : null}
      <View style={styles.markerGrid}>
        {markers.map((m) => (
          <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={`${m.title}, ${m.category}, ${m.visibility === 'shared' ? 'shared' : 'private'}${m.note ? `. ${m.note}` : ''}`}
            onPress={() => onPick(m)} style={({ pressed }) => [styles.marker, { opacity: pressed ? 0.8 : 1 }]}>
            <GardenFlower flower={m.flowerKey} size={52} />
            <View style={styles.markerLabel}>
              <Text variant="caption" weight="semibold" center numberOfLines={2} color="#16352B">{m.title}</Text>
              <Text variant="caption" center numberOfLines={1} color="#3F6B58">{m.category.replace('_', ' ')}</Text>
            </View>
            <View style={{ position: 'absolute', top: 2, right: 2 }}><DeenPill label={m.visibility === 'shared' ? 'Shared' : 'Private'} tone={m.visibility === 'shared' ? 'gold' : 'soft'} /></View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function DuaGardenScreen() {
  const toast = useToast();
  const me = useMe();
  const garden = useQuery({ queryKey: ['deen', 'dua-garden'], queryFn: api.deen.duaGarden.list });
  const [editing, setEditing] = useState<DuaGardenMarkerDto | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DuaGardenMarkerDto['category']>('family');
  const [note, setNote] = useState('');
  const [flower, setFlower] = useState('jasmine');
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const paired = Boolean(me.data?.couple?.partner);
  const reset = () => { setEditing(null); setTitle(''); setNote(''); setCategory('family'); setFlower('jasmine'); setVisibility('private'); };
  const save = useAction(async () => {
    const payload = { title: title.trim(), category, note: note.trim() || null, flowerKey: flower, visibility };
    if (editing) return api.deen.duaGarden.update(editing.id, payload);
    return api.deen.duaGarden.create(payload);
  }, { invalidate: [['deen', 'dua-garden']], onDone: () => { toast({ message: editing ? 'Marker updated.' : 'Marker planted in your garden.', tone: 'success' }); reset(); } });
  const remove = useAction(async (id: string) => api.deen.duaGarden.remove(id), { invalidate: [['deen', 'dua-garden']], onDone: () => { toast({ message: 'Marker removed.', tone: 'success' }); reset(); } });
  if (garden.isLoading) return <Loading layout="cards" />;
  if (garden.isError || !garden.data) return <ErrorState message={errorText(garden.error)} onRetry={() => void garden.refetch()} />;
  const d = garden.data;
  const pick = (m: DuaGardenMarkerDto) => {
    if (!m.mine) { toast({ message: 'This marker was shared by your spouse. Only they can edit it.', tone: 'info' }); return; }
    setEditing(m); setTitle(m.title); setCategory(m.category); setNote(m.note ?? ''); setFlower(m.flowerKey); setVisibility(m.visibility);
  };
  const pickCategory = (key: DuaGardenMarkerDto['category']) => {
    setCategory(key);
    const meta = d.categories.find((x) => x.key === key);
    if (meta && !editing) setFlower(meta.flower);
  };
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="duas" eyebrow="A QUIET PLACE FOR YOUR DUAS" title="Dua Garden" body="Organise supplications by the people and hopes they carry — a visual keepsake, not a spiritual score." />
      <DeenNotice icon="leaf-outline">This garden is symbolic and optional. Flowers never grow from how often you make dua, duas are never marked accepted or rejected, Allah’s response is never represented by animation, and no currency, score or ranking exists. Private markers stay private until you explicitly share them.</DeenNotice>

      <DeenSection title="Your private garden" subtitle="Tap a marker to edit it.">
        <GardenBoard markers={d.mine} onPick={pick} emptyLabel="Your garden is quiet. Add a marker for a supplication you want to remember." />
      </DeenSection>

      {paired ? (
        <DeenSection title="Shared with you" subtitle="Only markers your spouse explicitly chose to share.">
          <GardenBoard markers={d.shared} onPick={pick} emptyLabel="No shared markers yet. Sharing is always optional." />
        </DeenSection>
      ) : <DeenNotice icon="people-outline">Pair with your spouse to share selected markers. Private markers are never shown to anyone else.</DeenNotice>}

      <DeenSection title={editing ? 'Edit marker' : 'Add a marker'} subtitle="Choose a category and flower; add a note if you wish.">
        <DeenCard>
          <Stack gap={space.sm}>
            <TextField label="Title" value={title} onChangeText={setTitle} placeholder="For ease in our home" maxLength={120} />
            <Select label="Category" value={category} onChange={(v) => pickCategory(v as DuaGardenMarkerDto['category'])} options={d.categories.map((x) => ({ value: x.key, label: x.title }))} />
            <Select label="Flower" value={flower} onChange={setFlower} options={d.flowers.map((f) => ({ value: f, label: f.replace(/^\w/, (ch) => ch.toUpperCase()) }))} />
            <TextField label="Personal note (optional)" value={note} onChangeText={setNote} placeholder="A private reminder, a name, a hope…" multiline maxLength={1200} />
            <Select label="Visibility" value={visibility} onChange={(v) => setVisibility(v as 'private' | 'shared')} options={[{ value: 'private', label: 'Only me' }, { value: 'shared', label: paired ? 'Share with my spouse' : 'Share (pair first)' }]} />
            <Row wrap gap={space.xs}>
              <Button size="sm" label={editing ? 'Save marker' : 'Add marker'} icon="flower-outline" loading={save.isPending} disabled={!title.trim() || (visibility === 'shared' && !paired)} onPress={() => save.mutate(undefined as never)} />
              {editing ? <Button size="sm" variant="outline" label="Cancel edit" onPress={reset} /> : null}
              {editing ? <Button size="sm" variant="outline" label="Remove marker" icon="trash-outline" onPress={() => setConfirmDelete(true)} /> : null}
            </Row>
          </Stack>
        </DeenCard>
      </DeenSection>
      <DeenNotice tone="gold">{d.notice}</DeenNotice>
      <Dialog visible={confirmDelete} title="Remove this marker?" body="The marker and its note will be deleted from your garden." confirmLabel="Remove" destructive loading={remove.isPending} onConfirm={() => { if (editing) remove.mutate(editing.id); setConfirmDelete(false); }} onClose={() => setConfirmDelete(false)} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  board: { borderRadius: radius.xl, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: '#B9D3C3', backgroundColor: '#EAF4EE' },
  emptyWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  markerGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: space.xs, paddingTop: space.lg },
  marker: { width: '33.33%', alignItems: 'center', paddingVertical: space.xs, minHeight: 124 },
  markerLabel: { backgroundColor: 'rgba(255,255,255,0.86)', borderRadius: radius.md, paddingHorizontal: 6, paddingVertical: 3, marginTop: -4, maxWidth: 106 },
});
