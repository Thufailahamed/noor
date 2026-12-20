import React from 'react';
import { ChefHat } from 'lucide-react-native';
import { PhaseTwoPreview } from '@/components/feedback/PhaseTwoPreview';

export default function CreateRecipeScreen() {
  return (
    <PhaseTwoPreview
      icon={ChefHat}
      title="Create recipe"
      subtitle="Build meals from ingredients"
      description="Turn your favourite halal meals into reusable recipes with per-serving nutrition calculated from ingredients."
      bullets={[
        'Add ingredients from the food library or your custom foods',
        'Set servings and see calories and macros per serving',
        'Save recipes to your meal planner and shopping list',
        'Clearly separate estimated and verified nutrition records',
      ]}
      note="This phase supports manual meal logging and custom foods. Recipe building is planned for a future update."
      primaryLabel="Log a meal instead"
      primaryHref="/nutrition/food-search"
    />
  );
}
