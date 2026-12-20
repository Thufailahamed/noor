import React from 'react';
import { ThemeProvider } from '@/theme';
import { MealTypeLogScreen } from '@/features/ramadan/MealTypeLogScreen';

export default function SuhoorScreen() {
  return (
    <ThemeProvider forceScheme="ramadan">
      <MealTypeLogScreen mealType="suhoor" subtitle="Pre-dawn meal · Sample schedule uses 05:10 suhoor end" />
    </ThemeProvider>
  );
}
