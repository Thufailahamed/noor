import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Compass } from 'lucide-react-native';
import { AppScreen } from '@/components/ui/AppScreen';
import { EmptyState } from '@/components/feedback/Feedback';

export default function NotFoundScreen() {
  const router = useRouter();
  return (
    <AppScreen edges={['top', 'bottom', 'left', 'right']} contentContainerStyle={{ flex: 1, justifyContent: 'center' }}>
      <EmptyState
        icon={Compass}
        title="We couldn’t find that page"
        body="The screen may have moved. Let’s get you back to your dashboard."
        actionLabel="Go to dashboard"
        onAction={() => router.replace('/home')}
      />
    </AppScreen>
  );
}
