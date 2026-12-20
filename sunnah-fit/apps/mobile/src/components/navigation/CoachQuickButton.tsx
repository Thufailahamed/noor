import React from 'react';
import { useRouter } from 'expo-router';
import { Sparkles } from 'lucide-react-native';
import { IconButton } from '@/components/ui/AppButton';

/** Header shortcut that keeps the AI coach one tap away without overlapping navigation. */
export function CoachQuickButton() {
  const router = useRouter();
  return (
    <IconButton
      icon={Sparkles}
      accessibilityLabel="Open AI coach demonstration"
      variant="surface"
      onPress={() => router.push('/coach')}
    />
  );
}
