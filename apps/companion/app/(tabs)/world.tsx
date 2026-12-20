import { Management } from '../../src/companion/management';
import { useState } from 'react';
import { useNow } from '../../src/life';
import { trips } from '../../src/companion/journey';
import { Chips, Toggle, Note } from '../../src/kit';
import { TextInput } from 'react-native';
import { radius, spacing } from '../../src/design';
import { say } from '../../src/companion/dialogue';
import { ACCESSORIES, ENVIRONMENTS, type AccessoryId, type EnvironmentId } from '../../src/companion/model';
import { ColorPicker, PersonalityPicker, SpeciesPicker } from '../../src/companion/pickers';
import { Scene } from '../../src/companion/scene';
import { useCompanion } from '../../src/companion/store';
import type { StringKey } from '../../src/i18n';
import { fill } from '../../src/i18n-life';
import { LinkRow, SectionCard, SubScreen } from '../../src/kit';
import { useStore, useT } from '../../src/store';
import { T, usePalette } from '../../src/ui';

const ACCESSORY_LABEL: Record<AccessoryId, StringKey> = {
  none: 'cNone',
  scarf: 'cScarf',
  flower: 'cFlower',
  cap: 'cCap',
};
const PLACE_LABEL: Record<EnvironmentId, StringKey> = {
  garden: 'cGarden',
  oasis: 'cOasis',
  mountain: 'cMountain',
  seaside: 'cSeaside',
};

export default function World() {
  const t = useT();
  const p = usePalette();
  const language = useStore((s) => s.language);
  const { profile, setProfile, activeDays, trip, inventory, depart, returnHome } = useCompanion();
  const ar = language === 'ar';
  const now = useNow(trip ? 1000 : 60000);
  const [returned, setReturned] = useState(false);
  const current = trips.find((x) => x[0] === trip?.id);
  const seconds = trip ? Math.max(0, Math.ceil((trip.end - now.getTime()) / 1000)) : 0;
  const days = activeDays.length;

  const item = (id: string, label: StringKey, needed: number, selected: boolean, choose: () => void) => {
    const locked = days < needed && !inventory.includes(id);
    return (
      <LinkRow
        key={id}
        icon={locked ? 'lock-closed-outline' : selected ? 'checkmark-circle' : 'ellipse-outline'}
        title={t(label)}
        detail={locked ? fill(t('cUnlockAt'), { n: needed }) : undefined}
        onPress={() => !locked && choose()}
      />
    );
  };

  return (
    <SubScreen tab title={t('tabWorld')}>
      <Scene
        preview
        profile={profile}
        mood={returned ? 'returning' : 'idle'}
        line={
          returned
            ? ar
              ? 'عدت ومعي هدية!'
              : 'I brought a little gift back!'
            : say('tap', profile.personality, language)
        }
        height={330}
      />
      {profile.species === 'sheep' && profile.quality !== 'flat' ? (
        <Note>{ar ? 'اسحب للتدوير، وقرّب بإصبعين.' : 'Drag to rotate. Pinch to zoom. Changes save automatically.'}</Note>
      ) : null}
      <SectionCard title={ar ? 'رحلات الاستكشاف' : 'Adventures'}>
        <T variant="caption">
          {ar ? 'المجموعة' : 'Collection'} · {inventory.length} / {trips.length} · {ar ? 'المستوى' : 'Level'}{' '}
          {inventory.length + 1}
        </T>
        {trip && current ? (
          <>
            <T>
              {current[ar ? 2 : 1]} · {Math.floor(seconds / 60)}m {seconds % 60}s
            </T>
            {!seconds ? (
              <LinkRow
                icon="gift-outline"
                title={ar ? 'استلام الهدية' : 'Welcome back & collect'}
                onPress={() => {
                  returnHome();
                  setReturned(true);
                }}
              />
            ) : null}
          </>
        ) : (
          trips.map(([id, en, arabic, min, reward]) => {
            const owned = inventory.includes(reward);
            const gift =
              reward === 'festival'
                ? ar
                  ? 'زينة'
                  : 'Festive lights'
                : reward === 'flower' || reward === 'cap'
                  ? t(ACCESSORY_LABEL[reward])
                  : t(PLACE_LABEL[reward]);
            return (
              <LinkRow
                key={id}
                title={ar ? arabic : en}
                icon={owned ? 'checkmark-circle' : 'compass-outline'}
                detail={min + (ar ? ' دقائق' : ' min') + ' · ' + gift}
                onPress={() => {
                  setReturned(false);
                  depart(id);
                }}
              />
            );
          })
        )}
      </SectionCard>
      <SectionCard title={ar ? 'المشهد' : 'Scene'}>
        <Chips
          options={(['auto', 'dawn', 'day', 'dusk', 'night'] as const).map((key, i) => ({
            key,
            label: (ar ? ['تلقائي', 'فجر', 'نهار', 'غروب', 'ليل'] : ['Auto', 'Dawn', 'Day', 'Dusk', 'Night'])[i]!,
          }))}
          value={profile.phase ?? 'auto'}
          onChange={(phase) => setProfile({ phase })}
        />
        <Chips
          options={(['auto', 'low', 'flat'] as const).map((key, i) => ({
            key,
            label: (ar ? ['ثلاثي الأبعاد', 'اقتصادي', 'ثنائي الأبعاد'] : ['3D', 'Low power', '2D'])[i]!,
          }))}
          value={profile.quality ?? 'auto'}
          onChange={(quality) => setProfile({ quality })}
        />
        <Toggle
          label={ar ? 'تقليل الحركة' : 'Reduce motion'}
          value={!!profile.still}
          onChange={(still) => setProfile({ still })}
        />
        <Toggle
          label={ar ? 'دفتر التأملات' : 'Reflection journal'}
          value={!!profile.journal}
          onChange={(journal) => setProfile({ journal })}
        />
        <Toggle
          label={ar ? 'يراعات' : 'Fireflies'}
          value={profile.particles !== false}
          onChange={(particles) => setProfile({ particles })}
        />
        {inventory.includes('festival') ? (
          <Toggle
            label={ar ? 'زينة' : 'Festive lights'}
            value={!!profile.festival}
            onChange={(festival) => setProfile({ festival })}
          />
        ) : null}
        <Toggle
          label={ar ? 'عرض معدل الإطارات' : 'Show preview frame rate'}
          value={!!profile.stats}
          onChange={(stats) => setProfile({ stats })}
        />
      </SectionCard>
      <T variant="caption" secondary>
        {fill(t('cActiveDays'), { n: days })}
      </T>
      <SectionCard title={t('cCharacter')}>
        <SpeciesPicker />
        <TextInput
          value={profile.name}
          onEndEditing={(e) => setProfile({ name: e.nativeEvent.text.trim() || 'Lulu' })}
          onChangeText={(name) => setProfile({ name: name.slice(0, 20) })}
          accessibilityLabel={t('cName')}
          placeholder={t('cName')}
          style={{ borderWidth: 1, borderColor: p.border, borderRadius: radius.md, padding: spacing.md, color: p.text }}
        />
        <ColorPicker />
      </SectionCard>
      <SectionCard title={t('cPersonality')}>
        <PersonalityPicker />
      </SectionCard>
      <SectionCard title={t('cWardrobe')}>
        {ACCESSORIES.map((a) =>
          item(a.id, ACCESSORY_LABEL[a.id], a.days, profile.accessory === a.id, () => setProfile({ accessory: a.id })),
        )}
      </SectionCard>
      <SectionCard title={t('cPlaces')}>
        {ENVIRONMENTS.map((e) =>
          item(e.id, PLACE_LABEL[e.id], e.days, profile.environment === e.id, () =>
            setProfile({ environment: e.id, festival: false }),
          ),
        )}
      </SectionCard>
      <Management />
    </SubScreen>
  );
}
