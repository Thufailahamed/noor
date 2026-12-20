import { roomIcons } from '@noor-together/content';
import { radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { roomKeys } from '@noor-together/types';
import { Grid, Icon, Pill, Stack, Surface, Text, useTheme } from '@noor-together/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { ImageBackground, Pressable, View } from 'react-native';
import { SharedHome } from '../../scene/SharedHome';
import { PetPage, WorldBook, useWorld } from '../../scene/WorldBook';

import { useMe } from '../../lib/hooks';
const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));

function Rooms() {
  const { colors } = useTheme();
  const [garden, openGarden] = useState(false);
  const model = useWorld(useMe().data?.couple?.id ?? '', 'Garden');
  if (garden)
    return (
      <Stack gap={14}>
        <Pressable
          accessibilityRole="button"
          onPress={() => openGarden(false)}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text weight="bold" color={colors.primaryText}>
            {t('decor.rooms')}
          </Text>
        </Pressable>
        <WorldBook model={model} inline />
      </Stack>
    );
  return (
    <Stack gap={16}>
      {(['living', 'garden'] as const).map((r) => (
        <Pressable
          key={r}
          accessibilityRole="button"
          onPress={() => (r === 'living' ? router.navigate('/home') : openGarden(true))}
          style={({ pressed }) => ({
            opacity: pressed ? 0.8 : 1,
            borderRadius: 24,
            overflow: 'hidden',
            backgroundColor: colors.surface,
          })}
        >
          <ImageBackground
            source={
              r === 'living' ? require('../../../assets/salon-v1.png') : require('../../../assets/terrace.png')
            }
            style={{ height: 145, backgroundColor: colors.stage }}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 }}>
            <Icon name={r === 'living' ? 'home-outline' : 'leaf-outline'} size={22} color={colors.primaryText} />
            <Text variant="cardTitle" style={{ flex: 1 }}>
              {t(('rooms.' + r) as 'rooms.living' | 'rooms.garden')}
            </Text>
            <Icon name="chevron-forward" size={18} color={colors.textMuted} />
          </View>
        </Pressable>
      ))}
      <Grid>
        {roomKeys
          .filter((r) => r !== 'living' && r !== 'garden')
          .map((r) => {
            return (
              <Surface
                key={r}
                label={`${t(`rooms.${r}`)}, ${t('common.locked')}`}
                style={{ flex: 1, gap: space.xs }}
              >
                <View
                  style={{
                    height: 88,
                    borderRadius: radius.md,
                    backgroundColor: colors.surfaceMuted,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name={`${roomIcons[r]}-outline`} size={30} color={colors.textSubtle} />
                </View>
                <Text variant="cardTitle">{t(`rooms.${r}`)}</Text>
                <Pill label={t('decor.roomLater')} tone={'surfaceMuted'} icon={'lock-closed'} />
              </Surface>
            );
          })}
      </Grid>
    </Stack>
  );
}

export const home = {
  rooms: () => (
    <Stack>
      <Rooms />
    </Stack>
  ),
  inventory: () => <SharedHome initial="Inventory" onExit={back} />,
  catalog: () => <SharedHome initial="Store" onExit={back} />,
  store: () => <SharedHome initial="Store" onExit={back} />,
  pets: PetPage,
  customize: () => <SharedHome initial="Style" onExit={back} />,
};
