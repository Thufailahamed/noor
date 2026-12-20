import { Redirect } from 'expo-router';

/** AI study now lives in the Learn tab; this keeps the old address working. */
export default function Study() {
  return <Redirect href="/learn" />;
}
