import { games } from '@noor-together/content';
import { space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import type { GameKey } from '@noor-together/types';
import { Button, Chip, DevelopmentNote, GameCover, Pill, Row, Stack, Text } from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { ApiFailure } from '@noor-together/api-client';
import { api, errorText } from '../../lib/api';
import { useMe } from '../../lib/hooks';

/** Game details and the invitation form. Only offers options the game's rules actually support. */
export function Invite() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const game = games.find((g) => g.key === id) ?? games[0]!;
  const key = game.key as GameKey;
  const partner = useMe().data?.couple?.partner?.displayName ?? t('common.spouse');
  const catalog = useQuery({ queryKey: ['gameCatalog'], queryFn: api.games.catalog, staleTime: 300_000 });
  const info = catalog.data?.items.find((g) => g.key === key);
  const modes = info?.modes ?? ['sync', 'async'];
  const [mode, setMode] = useState<'sync' | 'async'>('async');
  const [theme, setTheme] = useState('wood');
  const [orderCount,setOrderCount]=useState<3|4|5>(3);
  const [frames,setFrames]=useState<3|5|10>(5);
  const [bowlingScoring,setBowlingScoring]=useState<'arcade'|'standard'>('standard');
  const [target,setTarget]=useState<4|6|8>(6);
  const [puzzleStyle,setPuzzleStyle]=useState<'swap'|'jigsaw'>('jigsaw');
  const [pieceCount,setPieceCount]=useState<12|24|48|96>(12);
  const [boardSize, setBoardSize] = useState<3 | 4>(3);
  const [series, setSeries] = useState<1 | 3 | 5>(3);
  const [ticTheme, setTicTheme] = useState<'bloom' | 'moon' | 'classic'>('bloom');
  const [level, setLevel] = useState(0);
  const [rounds, setRounds] = useState(6);
  const [size, setSize] = useState<'4x4' | '4x6'>('4x4');
  const [memoryChallenge,setMemoryChallenge]=useState(false);
  const [variant, setVariant] = useState<'turns' | 'coop'>('turns');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const levels = info?.levels ?? [];
  const config = key === 'cozy-cafe' ? { orders: orderCount } : ['garden-together','treasure-hunt','escape-room','build-together'].includes(key) ? { level } : key === 'cozy-bowling' ? { frames, scoring:bowlingScoring } : key === 'word-builder' ? { target } : key === 'match-together' ? { level } : key === 'dream-home' ? { challenge: level } : key === 'puzzle' ? { size: boardSize, style:puzzleStyle, pieces:pieceCount } : key === 'tic-tac-toe' ? { series, theme: ticTheme } : key === 'connect-four' ? { theme } : key === 'mini-golf' ? { course: level } : key === 'cooking-together' ? { recipe: level } : key === 'memory-match' ? { size, variant, collection: level, challenge:memoryChallenge } : { rounds: key === 'drawing' ? Math.min(rounds, 8) : rounds };

  const invite = async () => {
    setBusy(true);
    setError(null);
    try {
      const s = await api.games.create({ gameKey: key, mode: modes.includes(mode) ? mode : modes[0]!, config });
      router.replace(`/play/session?sid=${s.id}`);
    } catch (e) {
      if (e instanceof ApiFailure && e.code === 'game_in_progress') {
        // Resume the open one instead of making a duplicate.
        const open = (await api.games.sessions()).open.find((o) => o.gameKey === key);
        if (open) return router.replace(`/play/session?sid=${open.id}`);
      }
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack gap={space.lg}>
      <Stack gap={space.xs}>
        <Text variant="title">{t(`games.${game.key}`)}</Text>
        <Row gap={space.xs} wrap>
          <Pill label={t('play.minutes', { count: info?.estimatedMinutes ?? game.minutes })} icon="time-outline" />
          <Pill label={t(`play.categories.${game.category}`)} tone="accentSoft" icon="pricetag-outline" />
        </Row>
        {info?.tagline ? <Text muted>{info.tagline}</Text> : null}
      </Stack>
      <View style={{ alignSelf: 'center', width: '100%', maxWidth: 210 }}>
        <GameCover id={game.key} colors={game.art.colors} pattern={game.art.pattern} icon={game.icon} height={190} glyph={64} />
      </View>
      {info?.available ? (
        <Stack gap={space.md}>
          <Text variant="headline">{t('gamesUi.mode')}</Text>
          <Row gap={space.xs} wrap>{modes.map((m) => <Chip key={m} label={t(`gamesUi.${m}`)} selected={mode === m} onPress={() => setMode(m)} />)}</Row>
          {key === 'cozy-cafe' ? <Row wrap gap={space.xs}>{([3,4,5] as const).map(n=><Chip key={n} label={`${n} orders`} selected={orderCount===n} onPress={()=>setOrderCount(n)}/>)}</Row> : key === 'cozy-bowling' ? <Stack gap={space.xs}><Row wrap gap={space.xs}><Chip label="Ten-pin scoring" selected={bowlingScoring==='standard'} onPress={()=>setBowlingScoring('standard')}/><Chip label="Arcade scoring" selected={bowlingScoring==='arcade'} onPress={()=>setBowlingScoring('arcade')}/></Row><Row wrap gap={space.xs}>{([3,5,10] as const).map(n=><Chip key={n} label={`${n} frames`} selected={frames===n} onPress={()=>setFrames(n)}/>)}</Row></Stack> : key === 'word-builder' ? <Row wrap gap={space.xs}>{([4,6,8] as const).map(n=><Chip key={n} label={`${n} words`} selected={target===n} onPress={()=>setTarget(n)}/>)}</Row> : key === 'puzzle' ? <Stack gap={space.xs}><Text variant="headline">Puzzle style</Text><Row wrap gap={space.xs}><Chip label="Classic jigsaw" selected={puzzleStyle==='jigsaw'} onPress={()=>setPuzzleStyle('jigsaw')}/><Chip label="Tile swap" selected={puzzleStyle==='swap'} onPress={()=>setPuzzleStyle('swap')}/></Row>{puzzleStyle==='jigsaw'?<Row wrap gap={space.xs}>{([12,24,48,96] as const).map(n=><Chip key={n} label={`${n} pieces`} selected={pieceCount===n} onPress={()=>setPieceCount(n)}/>)}</Row>:<Row wrap gap={space.xs}>{([3,4] as const).map(n => <Chip key={n} label={`${n}×${n} puzzle`} selected={boardSize === n} onPress={() => setBoardSize(n)} />)}</Row>}</Stack> : key === 'tic-tac-toe' ? <Stack gap={space.xs}><Text variant="headline">Series length</Text><Row wrap gap={space.xs}>{([1,3,5] as const).map(n => <Chip key={n} label={n === 1 ? 'Single round' : `Best of ${n}`} selected={series === n} onPress={() => setSeries(n)} />)}</Row><Text variant="headline">Board theme</Text><Row wrap gap={space.xs}>{(['bloom','moon','classic'] as const).map(name => <Chip key={name} label={name} selected={ticTheme === name} onPress={() => setTicTheme(name)} />)}</Row></Stack> : key === 'date-roulette' || key === 'daily-mini' ? <Text muted>Relax and explore together.</Text> : key === 'bingo' ? <Text muted>Complete a shared line of memories.</Text> : key === 'connect-four' ? <Row wrap gap={space.xs}>{['wood', 'ocean', 'blossom', 'garden', 'moonlight', 'gold'].map(name => <Chip key={name} label={name[0]!.toUpperCase() + name.slice(1)} selected={theme === name} onPress={() => setTheme(name)} />)}</Row> : key === 'mini-golf' || key === 'cooking-together' || key === 'dream-home' || key === 'match-together' || ['garden-together','treasure-hunt','escape-room','build-together'].includes(key) ? <Stack gap={space.xs}>
            <Text variant="headline">{key === 'mini-golf' ? 'Choose a course' : key === 'dream-home' ? 'Choose a room' : key === 'cooking-together' ? 'Choose a recipe' : 'Choose a challenge'}</Text>
            <Text center>{levels[level]?.title ?? `${key === 'mini-golf' ? 'Course' : key === 'dream-home' ? 'Room' : key === 'cooking-together' ? 'Recipe' : 'Level'} ${level + 1}`}</Text>
            <Row gap={space.xs} wrap>{levels.map((item) => <Chip key={item.id} label={String(item.id + 1)} selected={level === item.id} onPress={() => setLevel(item.id)} />)}</Row>
          </Stack> : key === 'secret-message' ? <Text muted>Two notes, one from each of you.</Text> : key === 'memory-match' ? (
            <>
              <Row gap={space.xs} wrap>
                <Chip label={t('gamesUi.sizeSmall')} selected={size === '4x4'} onPress={() => setSize('4x4')} />
                <Chip label={t('gamesUi.sizeLarge')} selected={size === '4x6'} onPress={() => setSize('4x6')} />
              </Row>
              <Row gap={space.xs} wrap>
                <Chip label={t('gamesUi.turns')} selected={variant === 'turns'} onPress={() => setVariant('turns')} />
                <Chip label={t('gamesUi.coop')} selected={variant === 'coop'} onPress={() => setVariant('coop')} />
              </Row>
              <Row wrap gap={space.xs}><Chip label="Relaxed" selected={!memoryChallenge} onPress={()=>setMemoryChallenge(false)}/><Chip label="Move challenge" selected={memoryChallenge} onPress={()=>setMemoryChallenge(true)}/></Row><Text variant="headline">Choose a card collection</Text>
              <Text>{levels[level]?.title ?? 'Dream Home'}</Text>
              <Row wrap gap={space.xs}>{levels.map(item=><Chip key={item.id} label={item.title} selected={level===item.id} onPress={()=>setLevel(item.id)}/>)}</Row>
            </>
          ) : (
            <Row gap={space.xs} wrap>{[4, 6, 8].map((n) => <Chip key={n} label={t('gamesUi.roundsCount', { count: n })} selected={rounds === n} onPress={() => setRounds(n)} />)}</Row>
          )}
          {error ? <Text color="#B3261E" accessibilityLiveRegion="polite">{error}</Text> : null}
          <Button label={t('gamesUi.invite', { name: partner })} icon="paper-plane-outline" loading={busy} onPress={invite} />
          {['connect-four','tic-tac-toe','mini-golf','cozy-bowling'].includes(key) ? <Stack gap={space.xs}>
            <Button label="Play together on this device" variant="outline" onPress={() => router.push(`/play/local?id=${key}&kind=local&settings=${encodeURIComponent(JSON.stringify(config))}`)} />
            {['connect-four','tic-tac-toe'].includes(key) ? <Button label="Practice against computer" variant="outline" onPress={() => router.push(`/play/local?id=${key}&kind=computer&settings=${encodeURIComponent(JSON.stringify(config))}`)} /> : null}
          </Stack> : null}
          {key==='memory-match'?<Button label="Practice on this device" variant="outline" onPress={()=>router.push(`/play/local?id=memory-match&kind=solo&settings=${encodeURIComponent(JSON.stringify(config))}`)}/>:null}
          <View><Text variant="caption" muted>{['connect-four', 'mini-golf', 'cooking-together'].includes(key) ? 'Your progress is saved as you play.' : t('gamesUi.hostNote')}</Text></View>
        </Stack>
      ) : (
        <DevelopmentNote title={t('play.devTitle')} body={t('play.devBody')} />
      )}
    </Stack>
  );
}
