import React, { useEffect, useState } from 'react';
import { Alert, BackHandler, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Camera, Check, ImagePlus, Trash2 } from 'lucide-react-native';
import { GOAL_OPTIONS, type FitnessGoal } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { updateProfile as saveProfile } from '@/services/authService';
import { chooseProfilePhoto, removeProfilePhoto } from '@/services/profilePhotoService';
import { syncPreferencesSection } from '@/services/syncService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { AppAvatar } from '@/components/ui/AppAvatar';
import { PressableScale } from '@/components/ui/PressableScale';
import { AppIcon } from '@/components/ui/AppIcon';
import { AlertDialog } from '@/components/feedback/Modals';
import { HeightSelector, NumberInput, SelectInput, TextInput } from '@/components/forms';

const AVATAR_COLORS = ['#007A50', '#4B94FF', '#FF914D', '#AE8BF5', '#42B8F5', '#DDB569', '#EC4899', '#14B8A6'];

export default function EditProfileScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const profile = useAppStore((state) => state.profile);
  const goals = useAppStore((state) => state.goals);
  const units = useAppStore((state) => state.preferences.units);
  const updateGoals = useAppStore((state) => state.updateGoals);

  const [displayName, setDisplayName] = useState(profile.preferredName ?? profile.displayName);
  const [goal, setGoal] = useState<FitnessGoal>(goals.objective);
  const [age, setAge] = useState(profile.age ? String(profile.age) : '');
  const [countryCode, setCountryCode] = useState(profile.countryCode ?? '');
  const [gender, setGender] = useState(profile.gender ?? 'prefer_not_to_say');
  const [heightCm, setHeightCm] = useState(profile.heightCm ?? 170);
  const [avatarColor, setAvatarColor] = useState(profile.avatarColor ?? '#007A50');
  const [error, setError] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState<'library' | 'camera' | 'remove' | null>(null);
  const [discardVisible, setDiscardVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  const isDirty =
    displayName.trim() !== (profile.preferredName ?? profile.displayName) ||
    goal !== goals.objective ||
    age !== (profile.age ? String(profile.age) : '') ||
    countryCode !== (profile.countryCode ?? '') ||
    gender !== (profile.gender ?? 'prefer_not_to_say') ||
    heightCm !== (profile.heightCm ?? 170) ||
    avatarColor !== (profile.avatarColor ?? '#007A50');

  const requestBack = () => {
    if (isDirty) setDiscardVisible(true);
    else router.back();
  };

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isDirty) {
        setDiscardVisible(true);
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [isDirty]);

  const handlePhoto = async (source: 'library' | 'camera') => {
    if (photoBusy) return;
    setPhotoBusy(source);
    const result = await chooseProfilePhoto(source);
    setPhotoBusy(null);
    if (result.cancelled) return;
    if (!result.ok) {
      haptics.error();
      toast.showToast(result.message ?? 'Could not update profile photo.', { variant: 'error', durationMs: 4200 });
      return;
    }
    haptics.success();
    toast.showToast(result.message ?? 'Profile photo updated.', { variant: 'success' });
  };

  const handleRemovePhoto = async () => {
    if (photoBusy) return;
    setPhotoBusy('remove');
    const result = await removeProfilePhoto();
    setPhotoBusy(null);
    if (!result.ok) {
      haptics.error();
      toast.showToast(result.message ?? 'Could not remove profile photo.', { variant: 'error' });
      return;
    }
    haptics.success();
    toast.showToast(result.message ?? 'Profile photo removed.', { variant: 'success' });
  };

  const save = async () => {
    if (saving) return;
    if (!displayName.trim()) {
      setError('Enter your preferred name.');
      return;
    }
    const ageNumber = age.trim() ? Number(age) : undefined;
    if (ageNumber !== undefined && (!Number.isFinite(ageNumber) || ageNumber < 13 || ageNumber > 110)) {
      setError('Enter an age between 13 and 110, or leave it blank.');
      return;
    }
    if (countryCode && !/^[A-Z]{2}$/.test(countryCode)) {
      setError('Enter a two-letter country code, or leave it blank.');
      return;
    }
    setSaving(true);
    setError(null);
    const patch = {
      displayName: displayName.trim(),
      preferredName: displayName.trim(),
      age: ageNumber,
      countryCode: countryCode || undefined,
      gender: gender as typeof profile.gender,
      heightCm,
      avatarColor,
    };
    await saveProfile(patch);
    updateGoals({ objective: goal });
    useAppStore.getState().updateOnboardingData({
      preferredName: displayName.trim(),
      name: displayName.trim(),
      goal,
      age: ageNumber,
      countryCode: countryCode || undefined,
      gender: gender as typeof profile.gender,
      heightCm,
    });
    await syncPreferencesSection('fitness', { fitnessGoal: { primary: goal } });
    setSaving(false);
    haptics.success();
    toast.showToast('Profile updated', { variant: 'success' });
    router.back();
  };

  return (
    <AppScreen
      scroll
      keyboardAvoiding
      footer={<AppButton label="Save profile" onPress={() => void save()} size="lg" loading={saving} />}
    >
      <AppHeader back onBack={requestBack} title="Edit profile" subtitle="Your private profile, photo and goals" />

      <AppCard variant="default" padding={spacing[5]} style={{ alignItems: 'center', gap: spacing[3], marginBottom: spacing[4] }}>
        <AppAvatar
          name={profile.displayName}
          size={96}
          color={avatarColor}
          imageUrl={profile.avatarLocalUri}
          ring
          accessibilityLabel="Profile photograph preview"
        />
        <AppText variant="caption" tone="secondary" align="center">
          {useAppStore.getState().auth.isGuest
            ? 'Guest photos stay on this device until you create an account.'
            : 'Photos are cropped, re-encoded without EXIF metadata and stored privately.'}
        </AppText>
        <View style={{ flexDirection: 'row', gap: spacing[2], width: '100%' }}>
          <AppButton
            label="Gallery"
            icon={ImagePlus}
            size="sm"
            variant="secondary"
            loading={photoBusy === 'library'}
            disabled={photoBusy != null}
            onPress={() => void handlePhoto('library')}
            style={{ flex: 1 }}
          />
          <AppButton
            label="Camera"
            icon={Camera}
            size="sm"
            variant="secondary"
            loading={photoBusy === 'camera'}
            disabled={photoBusy != null}
            onPress={() => void handlePhoto('camera')}
            style={{ flex: 1 }}
          />
        </View>
        {profile.avatarLocalUri || profile.avatarUrl ? (
          <AppButton
            label="Remove photo"
            icon={Trash2}
            size="sm"
            variant="ghost"
            loading={photoBusy === 'remove'}
            disabled={photoBusy != null}
            onPress={() => void handleRemovePhoto()}
          />
        ) : null}
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[4], marginBottom: spacing[4] }}>
        <TextInput
          label="Preferred name"
          value={displayName}
          onChangeText={(value) => {
            setDisplayName(value);
            setError(null);
          }}
          maxLength={60}
          required
        />
        <SelectInput
          label="Primary fitness goal"
          value={goal}
          onChange={setGoal}
          options={GOAL_OPTIONS.map((option) => ({ value: option.value, label: option.label, description: option.description }))}
        />
        <NumberInput
          label="Age (optional)"
          value={age}
          onChangeText={setAge}
          decimal={false}
          placeholder="e.g. 29"
          suffix="years"
          hint="Age 13–17 uses age-appropriate general guidance only."
        />
        <TextInput
          label="Country code (optional)"
          value={countryCode}
          onChangeText={(value) => setCountryCode(value.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 2))}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={2}
          placeholder="e.g. LK"
          hint="Used for locale and formatting suggestions, never to infer financial status."
        />
        <SelectInput
          label="Calculation information (optional)"
          value={gender}
          onChange={(value) => setGender(value as typeof gender)}
          options={[
            { value: 'male', label: 'Male' },
            { value: 'female', label: 'Female' },
            { value: 'prefer_not_to_say', label: 'Prefer not to say' },
          ]}
          hint="Only used if future nutrition formulas need it."
        />
        <View style={{ gap: 8 }}>
          <AppText variant="label" weight="semibold">
            Avatar colour (used when no photograph is set)
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {AVATAR_COLORS.map((color) => {
              const selected = color === avatarColor;
              return (
                <PressableScale
                  key={color}
                  onPress={() => setAvatarColor(color)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Choose avatar colour ${color}`}
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 21,
                    backgroundColor: color,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: selected ? 3 : 0,
                    borderColor: colors.textPrimary,
                  }}
                >
                  {selected ? <AppIcon icon={Check} size={18} color="#FFFFFF" strokeWidth={2.8} /> : null}
                </PressableScale>
              );
            })}
          </View>
        </View>
      </AppCard>

      <AppCard variant="default" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <HeightSelector valueCm={heightCm} onChange={setHeightCm} units={units} label="Height" />
      </AppCard>

      {error ? (
        <AppText variant="supporting" color={colors.error} style={{ marginBottom: spacing[4] }} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      <AppText variant="caption" tone="muted" style={{ marginBottom: spacing[6] }}>
        Email, password, connected sign-in methods and active sessions are managed from Settings → Account. Other preferences can be edited from Settings without losing your progress.
      </AppText>

      <AlertDialog
        visible={discardVisible}
        title="Discard unsaved changes?"
        message="Your edits to your profile have not been saved."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        destructive
        onConfirm={() => {
          setDiscardVisible(false);
          router.back();
        }}
        onCancel={() => setDiscardVisible(false)}
      />
    </AppScreen>
  );
}
