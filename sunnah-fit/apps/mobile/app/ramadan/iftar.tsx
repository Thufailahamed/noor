import React from 'react';
import { ThemeProvider } from '@/theme';
import { MealTypeLogScreen } from '@/features/ramadan/MealTypeLogScreen';

export default function IftarScreen() {
  return (
    <ThemeProvider forceScheme="ramadan">
      <MealTypeLogScreen mealType="iftar" subtitle="Break your fast · Sample schedule uses 18:12 iftar" />
    </ThemeProvider>
  );
}
