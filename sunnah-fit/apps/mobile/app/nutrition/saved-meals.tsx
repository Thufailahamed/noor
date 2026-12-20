import React from 'react';
import { Bookmark } from 'lucide-react-native';
import { PhaseTwoPreview } from '@/components/feedback/PhaseTwoPreview';

export default function SavedMealsScreen() {
  return (
    <PhaseTwoPreview
      icon={Bookmark}
      title="Saved meals"
      subtitle="Reusable meal combinations"
      description="Save frequent breakfasts, Suhoor plates or family dinners as one-tap meal templates."
      bullets={[
        'Combine multiple foods into a named meal template',
        'Log a saved meal to any day and meal type',
        'Duplicate and edit templates as your routine changes',
        'Works offline with your local diary',
      ]}
      note="Favourites and recent foods are available now for faster logging. Saved meal templates are planned for a future update."
      primaryLabel="Open favourite foods"
      primaryHref="/nutrition/favorites"
    />
  );
}
