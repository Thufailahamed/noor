import React from 'react';
import { View } from 'react-native';
import { Check } from 'lucide-react-native';
import { SUPPORTED_LANGUAGES, THEME_OPTIONS } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { syncPreferencesSection } from '@/services/syncService';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';
import { SegmentedControl } from '@/components/forms/SelectionControls';
import { ToggleSwitch } from '@/components/forms/ToggleSwitch';
import { UnitSelector } from '@/components/forms/UnitSelector';

export default function AppearanceSettingsScreen() {
  const { colors, spacing, radii } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const preferences = useAppStore((state) => state.preferences);
  const updatePreferences = useAppStore((state) => state.updatePreferences);
  const setTheme = useAppStore((state) => state.setTheme);

  return (
    <AppScreen>
      <AppHeader back title="Appearance" subtitle="Theme, units, language and motion" />
      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4], gap: spacing[4] }}>
        <View>
          <AppText variant="label" weight="semibold" style={{ marginBottom: 8 }}>
            Theme
          </AppText>
          <SegmentedControl
            label="Theme"
            value={preferences.theme}
            onChange={(value) => {
              haptics.selection();
              setTheme(value);
              void syncPreferencesSection('global', { theme: value });
            }}
            options={THEME_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
          />
          <AppText variant="caption" tone="muted" style={{ marginTop: 8 }}>
            System follows your device appearance. Ramadan mode, when enabled, uses the deep emerald and gold theme.
          </AppText>
        </View>
        <View>
          <AppText variant="label" weight="semibold" style={{ marginBottom: 8 }}>
            Measurement units
          </AppText>
          <UnitSelector
            onChange={(value) => {
              updatePreferences({ units: value });
              void syncPreferencesSection('global', { units: value });
            }}
          />
          <AppText variant="caption" tone="muted" style={{ marginTop: 8 }}>
            Changes weight, height, water and distance displays immediately across the app.
          </AppText>
        </View>
      </AppCard>

      <AppText variant="cardTitle" style={{ marginBottom: spacing[2] }}>
        Preferred language
      </AppText>
      <AppText variant="supporting" tone="secondary" style={{ marginBottom: spacing[3] }}>
        Choose your preferred language. English is fully available now; additional interface translations are being prepared and your choice is saved for them.
      </AppText>
      <AppCard variant="default" padding={spacing[3]} style={{ marginBottom: spacing[4] }}>
        {SUPPORTED_LANGUAGES.map((language) => {
          const active = language.code === preferences.language;
          return (
            <PressableScale
              key={language.code}
              onPress={() => {
                if (active) return;
                updatePreferences({ language: language.code });
                void syncPreferencesSection('global', { language: language.code });
                haptics.selection();
                toast.showToast(
                  language.enabled
                    ? `${language.label} selected.`
                    : `${language.label} preference saved. Interface translation is coming in a future update; English remains visible for now.`,
                  { variant: 'info', durationMs: 3200 },
                );
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${language.label}, ${language.nativeName}${active ? ', preferred' : ''}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing[3],
                minHeight: 52,
                paddingHorizontal: spacing[2],
                borderRadius: radii.md,
                backgroundColor: active ? colors.primarySoft : 'transparent',
              }}
            >
              <View style={{ flex: 1 }}>
                <AppText variant="body" weight={active ? 'bold' : 'medium'}>
                  {language.label}
                </AppText>
                <AppText variant="caption" tone="secondary">
                  {language.nativeName} · {language.direction.toUpperCase()}
                </AppText>
              </View>
              {active ? (
                <Badge label="Preferred" tone="success" icon={Check} />
              ) : (
                <Badge label={language.enabled ? 'Available' : 'Saved for later'} tone="demo" />
              )}
            </PressableScale>
          );
        })}
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <ToggleSwitch
          label="Sound"
          description="In-app sounds and feedback tones (when available)."
          value={preferences.soundEnabled}
          onValueChange={(value) => {
            updatePreferences({ soundEnabled: value });
            void syncPreferencesSection('global', { soundEnabled: value });
          }}
        />
        <ToggleSwitch
          label="Haptic feedback"
          description="Gentle vibration for selections, scan and workout actions."
          value={preferences.hapticsEnabled}
          onValueChange={(value) => {
            updatePreferences({ hapticsEnabled: value });
            void syncPreferencesSection('global', { hapticsEnabled: value });
          }}
        />
        <ToggleSwitch
          label="Reduced motion"
          description="Minimise animations and transitions. Also respects the system accessibility setting."
          value={preferences.reducedMotion}
          onValueChange={(value) => {
            updatePreferences({ reducedMotion: value });
            void syncPreferencesSection('global', { reducedMotion: value });
          }}
        />
      </AppCard>

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[6] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
          <AppIcon icon={Check} size={15} color={colors.primaryDark} />
          <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
            Preferences are saved automatically to this device’s local database and restored on restart.
          </AppText>
        </View>
      </AppCard>
    </AppScreen>
  );
}
