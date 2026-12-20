export {
  getAvailableWorkoutCategories,
  getDashboardConfiguration,
  getMissingProfileInformation,
  getPreferredCuisineOrder,
  getPreferredMeasurementUnits,
  getPreferredMealCategories,
  getProfileCompletionPercent,
  getVisibleDashboardSections,
} from '../rules';

export function mergePreferenceSection<T extends Record<string, unknown>>(
  current: T,
  patch: Partial<T>,
): T {
  return { ...current, ...patch };
}
