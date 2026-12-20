import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Check, ShoppingBasket } from 'lucide-react-native';
import { SHOPPING_LIST_PREVIEW } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';

export default function ShoppingListScreen() {
  const router = useRouter();
  const { colors, spacing, radii } = useTheme();
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  const toggle = (item: string) => setChecked((current) => ({ ...current, [item]: !current[item] }));
  const totalItems = SHOPPING_LIST_PREVIEW.reduce((sum, section) => sum + section.items.length, 0);
  const checkedCount = Object.values(checked).filter(Boolean).length;

  return (
    <AppScreen>
      <AppHeader back title="Shopping list" subtitle="Preview · saving and smart quantities coming later" />
      <AppCard variant="feature" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
          <View style={{ width: 46, height: 46, borderRadius: radii.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <AppIcon icon={ShoppingBasket} size={22} color={colors.primaryDark} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AppText variant="cardTitle">Starter halal grocery list</AppText>
              <Badge label="Preview" tone="demo" />
            </View>
            <AppText variant="caption" tone="secondary">
              {checkedCount} of {totalItems} items checked · tap to tick off
            </AppText>
          </View>
        </View>
        <AppText variant="supporting" tone="secondary" style={{ marginTop: spacing[3] }}>
          This preview shows how grocery planning will group items. Saving lists, adjusting household quantities and syncing to your meal plan are planned for a future update.
        </AppText>
        <AppButton
          label="Ask Maryam for a shopping list"
          size="sm"
          variant="secondary"
          onPress={() => router.push('/coach?prompt=Make%20a%20shopping%20list' as never)}
          style={{ marginTop: spacing[4] }}
        />
      </AppCard>

      <View style={{ gap: spacing[3] }}>
        {SHOPPING_LIST_PREVIEW.map((section) => (
          <AppCard key={section.heading} variant="default" padding={spacing[4]}>
            <AppText variant="cardTitle" style={{ fontSize: 16, marginBottom: spacing[2] }}>
              {section.heading}
            </AppText>
            {section.items.map((item, index) => {
              const isChecked = Boolean(checked[item]);
              return (
                <PressableScale
                  key={item}
                  onPress={() => toggle(item)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isChecked }}
                  accessibilityLabel={item}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing[3],
                    minHeight: 46,
                    borderTopWidth: index === 0 ? 0 : 1,
                    borderTopColor: colors.border,
                  }}
                >
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 8,
                      borderWidth: isChecked ? 0 : 1.5,
                      borderColor: colors.borderStrong,
                      backgroundColor: isChecked ? colors.primary : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {isChecked ? <AppIcon icon={Check} size={15} color={colors.onPrimary} strokeWidth={2.8} /> : null}
                  </View>
                  <AppText variant="body" weight="medium" tone={isChecked ? 'muted' : 'primary'} style={{ textDecorationLine: isChecked ? 'line-through' : 'none' }}>
                    {item}
                  </AppText>
                </PressableScale>
              );
            })}
          </AppCard>
        ))}
      </View>
      <AppText variant="caption" tone="muted" style={{ marginTop: spacing[4], marginBottom: spacing[6] }}>
        Checkbox state is local to this preview and is not saved yet.
      </AppText>
    </AppScreen>
  );
}
