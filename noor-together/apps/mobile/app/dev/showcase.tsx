/**
 * Development only: every design system component and state, in either palette and either mode.
 * Labels here are component names, not product copy.
 */
import { games } from '@noor-together/content';
import type { PaletteName } from '@noor-together/design-tokens';
import {
  Panorama, scenes, Avatar, Bubble, Button, Calendar, Checkbox, Chip, CodeInput, ComingSoon, CoupleAvatars, DateField, DevelopmentNote, Dialog, EmptyState, ErrorState, Fab,
  GameCard, GeometricBand, GoalCard, Grid, IconButton, Illustration, IllustrationFrame, illustrationNames, ItemCard, ListGroup, ListRow, Loading, LogoMark,
  MediaUpload, MemoryCard, MoodSelector, OfflineBanner, PasswordField, PermissionPrompt, Pill, PresenceDot, ProgressBar, ProgressRing, QuestionCard,
  RewardChip, Row, Screen, SearchField, Section, Segmented, Select, Sheet, Skeleton, StatTile, SubscriptionCard, Surface, Text, TextField, ThemeProvider,
  TimeField, Toggle, useToast,
} from '@noor-together/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { layered2D, starterScene } from '../../src/scene/HomeScene';

function Catalog({ palette, mode, setPalette, setMode }: {
  palette: PaletteName; mode: 'light' | 'dark'; setPalette: (p: PaletteName) => void; setMode: (m: 'light' | 'dark') => void;
}) {
  const toast = useToast();
  const [sheet, setSheet] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [on, setOn] = useState(true);
  const [check, setCheck] = useState(false);
  const [mood, setMood] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<number | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [plan, setPlan] = useState<string | null>(null);
  const noop = () => {};
  const game = games[0]!;
  return (
    <View style={{ flex: 1 }}>
      <Screen title="Design system" eyebrow="Development" onBack={() => router.back()}>
        <Section title="Theme">
          <Segmented label="Palette" value={palette} onChange={setPalette} options={[{ value: 'ocean', label: 'Azure Blue', icon: 'water-outline' }, { value: 'rose', label: 'Blossom Pink', icon: 'flower-outline' }]} />
          <Segmented label="Mode" value={mode} onChange={setMode} options={[{ value: 'light', label: 'Light', icon: 'sunny-outline' }, { value: 'dark', label: 'Dark', icon: 'moon-outline' }]} />
        </Section>
        <Section title="Type">
          <Text variant="display">Display</Text><Text variant="title">Title</Text><Text variant="headline">Headline</Text><Text variant="heading">Heading</Text>
          <Text variant="cardTitle">Card title</Text><Text>Body</Text><Text variant="small" muted>Small muted</Text><Text variant="caption" subtle>Caption subtle</Text>
          <Text variant="label">Label</Text><Text variant="numeric">1,234</Text>
          <Text variant="arabic">{'السلام عليكم'}</Text>
        </Section>
        <Section title="Buttons">
          <Button label="Primary" onPress={noop} icon="heart" /><Button label="Secondary" variant="secondary" onPress={noop} /><Button label="Outline" variant="outline" onPress={noop} />
          <Button label="Tertiary" variant="tertiary" onPress={noop} /><Button label="Danger" variant="danger" onPress={noop} />
          <Row><Button label="Medium" size="md" onPress={noop} /><Button label="Small" size="sm" onPress={noop} /></Row>
          <Button label="Loading" loading /><Button label="Disabled" disabled />
          <Row>
            <IconButton icon="heart-outline" label="Plain" onPress={noop} /><IconButton icon="heart-outline" label="Tonal" variant="tonal" onPress={noop} />
            <IconButton icon="heart" label="Filled" variant="filled" onPress={noop} /><IconButton icon="heart" label="Primary" variant="primary" onPress={noop} />
            <IconButton icon="heart" label="Disabled" disabled onPress={noop} /><PresenceDot online />
          </Row>
          <Row wrap><Pill label="Status" /><Pill label="Accent" tone="accentSoft" icon="sparkles" /><ComingSoon /><Chip label="Chip" onPress={noop} /><Chip label="Selected" selected count={3} onPress={noop} /></Row>
        </Section>
        <Section title="Inputs">
          <TextField label="Text" hint="Hint text" /><TextField label="With error" error="Something is wrong" /><PasswordField label="Password" /><SearchField value="" onChangeText={noop} />
          <CodeInput label="Code" value={code} onChange={setCode} />
          <Select label="Select" value={choice} onChange={setChoice} options={[{ value: 'one', label: 'One' }, { value: 'two', label: 'Two' }]} />
          <DateField label="Date" value={date} onChange={setDate} /><TimeField label="Time" value={time} onChange={setTime} />
          <Toggle label="Toggle" hint="Hint" value={on} onChange={setOn} /><Toggle label="Disabled" value={false} onChange={noop} disabled />
          <Checkbox label="Checkbox" value={check} onChange={setCheck} />
        </Section>
        <Section title="Overlays">
          <Button label="Bottom sheet" variant="secondary" onPress={() => setSheet(true)} />
          <Button label="Confirmation dialog" variant="secondary" onPress={() => setDialog(true)} />
          <Row>
            <Button size="sm" label="Toast" variant="outline" onPress={() => toast({ message: 'Saved', tone: 'success' })} />
            <Button size="sm" label="Error" variant="outline" onPress={() => toast({ message: 'Could not save', tone: 'error' })} />
          </Row>
        </Section>
        <Section title="Couple">
          <Row><Avatar name="Aisha" role="wife" /><Avatar name="Bilal" role="husband" /><Avatar name="Sam" /></Row>
          <Row><CoupleAvatars me="Aisha" partner="Bilal" myRole="wife" partnerRole="husband" linked /><CoupleAvatars me="Aisha" partner={null} /></Row>
          <QuestionCard eyebrow="Today" category="Gratitude" question="What made you smile today?"><Button label="Answer" onPress={noop} /></QuestionCard>
          <MoodSelector value={mood} onChange={setMood} />
          <Bubble text="From them" name="Bilal" role="husband" /><Bubble text="From me" name="Aisha" role="wife" mine />
        </Section>
        <Section title="Cards">
          <GameCard wide id={game.key} title="Featured game" icon={game.icon} art={game.art} meta="Take turns · 10 min" status="In development" onPress={noop} />
          <Grid>{games.slice(1).map((g) => <GameCard key={g.key} id={g.key} title={g.key} icon={g.icon} art={g.art} meta={`${g.minutes} min`} premium={g.category === 'create'} onPress={noop} />)}</Grid>
          <Grid>{[<ItemCard key="i" title="Item" icon="bed-outline" />, <ItemCard key="l" title="Locked" icon="bed-outline" locked />]}</Grid>
          <MemoryCard title="Memory" date="1 May" /><GoalCard title="Goal" progress={0.4} meta="4 of 10" />
          <Row><RewardChip icon="ellipse-outline" amount={20} label="Coins" /><RewardChip icon="sparkles-outline" amount={80} label="Points" /></Row>
          <Grid>{[<StatTile key="a" value="128" label="Days" icon="calendar-outline" />, <StatTile key="b" value="12" label="Answers" icon="chatbubble-outline" />]}</Grid>
          <ProgressBar value={0.6} label="Progress" /><Row><ProgressRing value={0.7} label="Ring" /></Row>
          <SubscriptionCard title="Plus" price="$39.99 / year" detail="Billed yearly" selected={plan === 'y'} onPress={() => setPlan('y')} />
          <SubscriptionCard title="Plus" price="$4.99 / month" detail="Billed monthly" selected={plan === 'm'} onPress={() => setPlan('m')} />
          <ListGroup title="List group">
            <ListRow icon="star-outline" title="List row" subtitle="Subtitle" onPress={noop} />
            <ListRow icon="trash-outline" title="Destructive" destructive onPress={noop} />
          </ListGroup>
          <Surface><Calendar selected={date} onSelect={setDate} /></Surface>
        </Section>
        <Section title="Illustrations">
          <Row><LogoMark size={56} /></Row>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {illustrationNames.map((n) => <View key={n} style={{ alignItems: 'center' }}><Illustration name={n} width={140} /><Text variant="caption" muted>{n}</Text></View>)}
          </ScrollView>
          <GeometricBand />
          {(Object.keys(scenes) as Array<keyof typeof scenes>).map((name) => <Panorama key={name} name={name} />)}
        </Section>
        <Section title="States and media">
          <IllustrationFrame label="Room">{layered2D.render(starterScene('rose', 'night'), { width: 320, height: 240 })}</IllustrationFrame>
          <MediaUpload label="Add photo" onPick={noop} /><Skeleton /><Loading layout="cards" /><OfflineBanner visible />
          <DevelopmentNote />
          <PermissionPrompt title="Permission" body="Why we ask" allowLabel="Allow" laterLabel="Not now" onAllow={noop} onLater={noop} />
          <EmptyState icon="images-outline" title="Empty" body="Nothing here yet" actionLabel="Add" onAction={noop} /><ErrorState message="Error state" onRetry={noop} />
        </Section>
      </Screen>
      <Fab icon="add" label="Floating action" onPress={() => toast({ message: 'Floating action' })} />
      <Sheet visible={sheet} title="Sheet" subtitle="Subtitle" onClose={() => setSheet(false)}><Text>Sheet content</Text></Sheet>
      <Dialog visible={dialog} title="Confirm?" body="A confirmation dialog." onConfirm={() => setDialog(false)} onClose={() => setDialog(false)} />
    </View>
  );
}

export default function Showcase() {
  const [palette, setPalette] = useState<PaletteName>('ocean');
  const [mode, setMode] = useState<'light' | 'dark'>('light');
  return (
    <ThemeProvider appearance={mode} palette={palette}>
      <Catalog palette={palette} mode={mode} setPalette={setPalette} setMode={setMode} />
    </ThemeProvider>
  );
}
