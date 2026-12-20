import React from 'react';
import { Ruler } from 'lucide-react-native';
import { PhaseTwoPreview } from '@/components/feedback/PhaseTwoPreview';

export default function BodyMeasurementsScreen() {
  return (
    <PhaseTwoPreview
      icon={Ruler}
      title="Body measurements"
      subtitle="Private local tracking"
      description="Track waist, chest, hips, arms, thighs and optional body-fat estimates alongside your weight trend."
      bullets={[
        'Gentle, private tracking with no public sharing',
        'Trend lines and before/after comparisons',
        'Optional reminders that you control',
        'Clear separation between measurements and medical advice',
      ]}
      note="This phase supports weight logging. Measurement tracking is planned for a future update and will be private by default."
      primaryLabel="Log weight instead"
      primaryHref="/progress/weight"
    />
  );
}
