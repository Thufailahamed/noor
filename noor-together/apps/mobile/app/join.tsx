import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useSession } from '../src/lib/state';

export default function JoinLink() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const status = useSession((s) => s.status);
  useEffect(() => {
    if (code) useSession.setState({ pendingCode: code });
  }, [code]);
  return <Redirect href={status === 'in' ? '/onboarding/join' : '/'} />;
}
