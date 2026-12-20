import type {
  ActivityLevel,
  CoachPersonality,
  DietaryPreference,
  Equipment,
  FastingType,
  FitnessExperience,
  FitnessGoal,
  FoodBudget,
  Gender,
  LanguageCode,
  MealType,
  MembershipTier,
  PrayerName,
  SubscriptionPlan,
  TextDirection,
  ThemePreference,
  WorkoutLocation,
} from './types';

export interface Option<T extends string> {
  value: T;
  label: string;
  description?: string;
  emoji?: string;
}

export const SUPPORTED_LANGUAGES: Array<{
  code: LanguageCode;
  label: string;
  nativeName: string;
  direction: TextDirection;
  enabled: boolean;
}> = [
  { code: 'en', label: 'English', nativeName: 'English', direction: 'ltr', enabled: true },
  { code: 'ar', label: 'Arabic', nativeName: 'العربية', direction: 'rtl', enabled: false },
  { code: 'id', label: 'Indonesian', nativeName: 'Bahasa Indonesia', direction: 'ltr', enabled: false },
  { code: 'ms', label: 'Malay', nativeName: 'Bahasa Melayu', direction: 'ltr', enabled: false },
  { code: 'ur', label: 'Urdu', nativeName: 'اردو', direction: 'rtl', enabled: false },
  { code: 'ta', label: 'Tamil', nativeName: 'தமிழ்', direction: 'ltr', enabled: false },
  { code: 'bn', label: 'Bengali', nativeName: 'বাংলা', direction: 'ltr', enabled: false },
  { code: 'tr', label: 'Turkish', nativeName: 'Türkçe', direction: 'ltr', enabled: false },
  { code: 'fr', label: 'French', nativeName: 'Français', direction: 'ltr', enabled: false },
];

export const THEME_OPTIONS: Array<Option<ThemePreference>> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export const GENDER_OPTIONS: Array<Option<Gender>> = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

export const GOAL_OPTIONS: Array<Option<FitnessGoal>> = [
  { value: 'lose_fat', label: 'Lose weight', description: 'Steady, sustainable progress', emoji: '📉' },
  { value: 'build_muscle', label: 'Build muscle', description: 'Strength and lean mass', emoji: '💪' },
  { value: 'maintain', label: 'Maintain my weight', description: 'Keep your current shape', emoji: '⚖️' },
  { value: 'improve_strength', label: 'Improve strength', description: 'Get stronger week by week', emoji: '🏋️' },
  { value: 'improve_endurance', label: 'Improve endurance', description: 'More energy day to day', emoji: '🏃' },
  { value: 'become_more_active', label: 'Become more active', description: 'Move more, sit less', emoji: '🚶' },
  { value: 'healthy_habits', label: 'Build healthier habits', description: 'Small routines that stick', emoji: '🌱' },
  { value: 'ramadan_fitness', label: 'Maintain fitness in Ramadan', description: 'Stay active through the month', emoji: '🌙' },
  { value: 'general_wellness', label: 'General wellness', description: 'Move well, feel better', emoji: '🌿' },
];

export const ACTIVITY_LEVEL_OPTIONS: Array<Option<ActivityLevel>> = [
  { value: 'sedentary', label: 'Mostly seated', description: 'Little movement through the day' },
  { value: 'light', label: 'Lightly active', description: 'Walks or light chores 1–2 days a week' },
  { value: 'moderate', label: 'Moderately active', description: 'Active 3–4 days a week' },
  { value: 'active', label: 'Active', description: 'Active 5–6 days a week' },
  { value: 'very_active', label: 'Very active', description: 'Physical work or daily training' },
];

export const EXPERIENCE_OPTIONS: Array<Option<FitnessExperience>> = [
  { value: 'beginner', label: 'Beginner', description: 'New or returning after a break' },
  { value: 'intermediate', label: 'Intermediate', description: 'Comfortable with the basics' },
  { value: 'advanced', label: 'Advanced', description: 'Consistent, structured training' },
];

export const EQUIPMENT_OPTIONS: Array<Option<Equipment>> = [
  { value: 'none', label: 'No equipment', description: 'Bodyweight only' },
  { value: 'mat', label: 'Exercise mat', description: 'Floor and mobility work' },
  { value: 'dumbbells', label: 'Dumbbells', description: 'Adjustable or fixed pairs' },
  { value: 'barbells', label: 'Barbells', description: 'Barbell strength training' },
  { value: 'resistance_bands', label: 'Resistance bands', description: 'Loops or tubes' },
  { value: 'kettlebell', label: 'Kettlebell', description: 'Swings, carries, squats' },
  { value: 'pull_up_bar', label: 'Pull-up bar', description: 'Doorway or wall bar' },
  { value: 'bench', label: 'Bench', description: 'Flat or adjustable bench' },
  { value: 'treadmill', label: 'Treadmill', description: 'Indoor walking or running' },
  { value: 'exercise_bike', label: 'Exercise bike', description: 'Low-impact indoor cycling' },
  { value: 'cable_machine', label: 'Cable machine', description: 'Guided resistance work' },
  { value: 'full_gym', label: 'Full gym access', description: 'Machines and free weights' },
  { value: 'other', label: 'Other equipment', description: 'Anything else you use' },
];

export const LOCATION_OPTIONS: Array<Option<WorkoutLocation>> = [
  { value: 'home', label: 'At home', description: 'Quiet, private and convenient' },
  { value: 'gym', label: 'At the gym', description: 'Full equipment access' },
  { value: 'outdoors', label: 'Outdoors', description: 'Walks, runs and fresh air' },
];

export const DIETARY_OPTIONS: Array<Option<DietaryPreference>> = [
  { value: 'halal', label: 'Halal', description: 'Halal meals and ingredients' },
  { value: 'high_protein', label: 'High protein', description: 'Protein with every meal' },
  { value: 'vegetarian', label: 'Vegetarian', description: 'No meat or fish' },
  { value: 'vegan', label: 'Vegan', description: 'Plant-based only' },
  { value: 'pescatarian', label: 'Pescatarian', description: 'Fish and plant-based' },
  { value: 'dairy_free', label: 'Dairy free', description: 'No milk or dairy' },
  { value: 'gluten_free', label: 'Gluten free', description: 'No gluten-containing grains' },
  { value: 'nut_free', label: 'Nut free', description: 'No tree nuts or peanuts' },
  { value: 'low_carb', label: 'Lower carb', description: 'Fewer starchy carbohydrates' },
];

export const CUISINE_OPTIONS = [
  'Arabic',
  'Emirati',
  'Saudi',
  'Lebanese',
  'Egyptian',
  'Turkish',
  'Indian',
  'Pakistani',
  'Sri Lankan',
  'Bangladeshi',
  'Malaysian',
  'Indonesian',
  'Mediterranean',
  'Western',
  'African',
  'International',
] as const;

export const CUISINE_CATALOG: Array<{
  id: (typeof CUISINE_OPTIONS)[number];
  label: string;
  exampleDish: string;
  foodCuisines: string[];
}> = [
  { id: 'Arabic', label: 'Arabic', exampleDish: 'Chicken mandi', foodCuisines: ['Middle Eastern'] },
  { id: 'Emirati', label: 'Emirati', exampleDish: 'Machboos', foodCuisines: ['Middle Eastern'] },
  { id: 'Saudi', label: 'Saudi', exampleDish: 'Kabsa', foodCuisines: ['Middle Eastern'] },
  { id: 'Lebanese', label: 'Lebanese', exampleDish: 'Mixed grill', foodCuisines: ['Middle Eastern', 'Mediterranean'] },
  { id: 'Egyptian', label: 'Egyptian', exampleDish: 'Koshari', foodCuisines: ['Middle Eastern', 'Mediterranean'] },
  { id: 'Turkish', label: 'Turkish', exampleDish: 'Grilled kebabs', foodCuisines: ['Turkish', 'Mediterranean'] },
  { id: 'Indian', label: 'Indian', exampleDish: 'Chicken biryani', foodCuisines: ['South Asian'] },
  { id: 'Pakistani', label: 'Pakistani', exampleDish: 'Biryani', foodCuisines: ['South Asian'] },
  { id: 'Sri Lankan', label: 'Sri Lankan', exampleDish: 'Rice and curry', foodCuisines: ['South Asian'] },
  { id: 'Bangladeshi', label: 'Bangladeshi', exampleDish: 'Fish curry', foodCuisines: ['South Asian'] },
  { id: 'Malaysian', label: 'Malaysian', exampleDish: 'Nasi lemak', foodCuisines: ['Malay', 'Indonesian'] },
  { id: 'Indonesian', label: 'Indonesian', exampleDish: 'Nasi goreng', foodCuisines: ['Indonesian'] },
  { id: 'Mediterranean', label: 'Mediterranean', exampleDish: 'Grilled fish bowl', foodCuisines: ['Mediterranean'] },
  { id: 'Western', label: 'Western', exampleDish: 'Oats and eggs', foodCuisines: ['Western'] },
  { id: 'African', label: 'African', exampleDish: 'Lentil stew', foodCuisines: ['East African', 'North African'] },
  { id: 'International', label: 'International', exampleDish: 'Mixed bowls', foodCuisines: ['Middle Eastern', 'South Asian', 'Mediterranean', 'Western', 'Indonesian'] },
];

export const TRAINING_PREFERENCE_OPTIONS: Array<Option<import('./types').TrainingPreference>> = [
  { value: 'gym', label: 'Gym workouts' },
  { value: 'home', label: 'Home workouts' },
  { value: 'outdoor', label: 'Outdoor workouts' },
  { value: 'walking', label: 'Walking' },
  { value: 'running', label: 'Running' },
  { value: 'strength', label: 'Strength training' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'mobility', label: 'Mobility' },
  { value: 'mixed', label: 'Mixed training' },
];

export const WORKOUT_TIME_OPTIONS: Array<Option<import('./types').WorkoutTimeOfDay>> = [
  { value: 'early_morning', label: 'Early morning' },
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'evening', label: 'Evening' },
  { value: 'after_isha', label: 'After Isha' },
  { value: 'flexible', label: 'Flexible' },
];

export const RAMADAN_FOCUS_OPTIONS: Array<Option<import('./types').RamadanFocus>> = [
  { value: 'maintain_fitness', label: 'Maintain my current fitness' },
  { value: 'stay_active', label: 'Stay active' },
  { value: 'maintain_strength', label: 'Maintain existing strength' },
  { value: 'meal_planning', label: 'Improve meal planning' },
  { value: 'hydration', label: 'Track hydration' },
  { value: 'habits', label: 'Build consistent habits' },
  { value: 'daily_schedule', label: 'Manage my daily schedule' },
];

export const RAMADAN_WORKOUT_PERIOD_OPTIONS: Array<Option<import('./types').RamadanWorkoutPeriod>> = [
  { value: 'before_suhoor', label: 'Before Suhoor' },
  { value: 'after_fajr', label: 'After Fajr' },
  { value: 'before_iftar', label: 'Before Iftar' },
  { value: 'after_iftar', label: 'After Iftar' },
  { value: 'after_taraweeh', label: 'After Taraweeh' },
  { value: 'flexible', label: 'Flexible' },
  { value: 'none', label: 'No scheduled workouts' },
];

export const COOKING_PREFERENCE_OPTIONS: Array<Option<import('./types').CookingPreference>> = [
  { value: 'cook_at_home', label: 'I cook at home' },
  { value: 'family_meals', label: 'I eat with my family' },
  { value: 'order_frequently', label: 'I order food frequently' },
  { value: 'restaurants', label: 'I eat at restaurants' },
  { value: 'meal_prep', label: 'I prepare meals in advance' },
  { value: 'mixed', label: 'Mixed routine' },
];

export const PERSONAL_CONSTRAINT_OPTIONS: Array<Option<import('./types').PersonalConstraint>> = [
  { value: 'limited_mobility', label: 'Limited mobility', description: 'I prefer adapted movement.' },
  { value: 'exercise_restrictions', label: 'Exercise restrictions', description: 'I have limits I want respected.' },
  { value: 'professional_dietary_guidance', label: 'Existing professional dietary guidance', description: 'I follow advice from a qualified professional.' },
  { value: 'avoid_automated_targets', label: 'Avoid automated nutrition targets', description: 'I prefer not to see calculated targets.' },
  { value: 'prefer_low_impact', label: 'Prefer low-impact exercise', description: 'Gentler sessions suit me best.' },
  { value: 'avoid_weight_focus', label: 'Avoid weight-focused features', description: 'Focus on movement and consistency instead.' },
];

export const ALLERGY_OPTIONS = [
  'Peanuts',
  'Tree nuts',
  'Dairy',
  'Eggs',
  'Fish',
  'Shellfish',
  'Soy',
  'Wheat',
  'Sesame',
  'Other',
] as const;

export const DISLIKED_INGREDIENT_OPTIONS = [
  'Onions',
  'Tomatoes',
  'Garlic',
  'Mushrooms',
  'Eggplant',
  'Olives',
  'Coriander',
  'Spicy food',
  'Red meat',
  'Seafood',
] as const;

export const BUDGET_OPTIONS: Array<Option<FoodBudget>> = [
  { value: 'budget', label: 'Budget-friendly', description: 'Simple, affordable staples' },
  { value: 'balanced', label: 'Balanced', description: 'A practical weekly shop' },
  { value: 'flexible', label: 'Flexible', description: 'More variety and convenience' },
];

export const FASTING_TYPE_OPTIONS: Array<Option<FastingType>> = [
  { value: 'ramadan', label: 'Ramadan', description: 'The obligatory month of fasting' },
  { value: 'monday_thursday', label: 'Mondays & Thursdays', description: 'Voluntary weekly fasts' },
  { value: 'white_days', label: 'White days', description: '13th, 14th and 15th of the Hijri month' },
  { value: 'shawwal', label: 'Shawwal', description: 'Six days following Ramadan' },
  { value: 'arafah', label: 'Day of Arafah', description: 'Voluntary fast for non-pilgrims' },
  { value: 'ashura', label: 'Ashura', description: 'Voluntary fast on the 10th of Muharram' },
  { value: 'makeup', label: 'Makeup fasts', description: 'Making up missed Ramadan days' },
  { value: 'custom', label: 'Custom fast', description: 'Your own chosen days' },
];

export const MEAL_TYPE_META: Record<
  MealType,
  { label: string; shortLabel: string; timeHint: string; emoji: string }
> = {
  breakfast: { label: 'Breakfast', shortLabel: 'Breakfast', timeHint: 'Start your day', emoji: '🌅' },
  lunch: { label: 'Lunch', shortLabel: 'Lunch', timeHint: 'Midday fuel', emoji: '☀️' },
  dinner: { label: 'Dinner', shortLabel: 'Dinner', timeHint: 'Wind down', emoji: '🌙' },
  snack: { label: 'Snacks', shortLabel: 'Snack', timeHint: 'Light bites', emoji: '🍎' },
  suhoor: { label: 'Suhoor', shortLabel: 'Suhoor', timeHint: 'Pre-dawn meal', emoji: '🌌' },
  iftar: { label: 'Iftar', shortLabel: 'Iftar', timeHint: 'Break your fast', emoji: '🌇' },
};

export const PRAYER_LABELS: Record<PrayerName, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

export const COACH_PERSONALITIES: CoachPersonality[] = [
  {
    id: 'zayd',
    name: 'Zayd',
    tagline: 'Strength & discipline',
    description: 'Direct, structured coaching for consistent training and progressive strength.',
    accent: '#34D399',
    avatarKey: 'zayd',
    greeting: 'Ready to train with purpose? Tell me what you want to work on today.',
  },
  {
    id: 'rayyan',
    name: 'Rayyan',
    tagline: 'Everyday fitness',
    description: 'Practical movement, walking and sustainable routines for real life.',
    accent: '#38BDF8',
    avatarKey: 'rayyan',
    greeting: 'Let’s make movement fit your day. What would help most right now?',
  },
  {
    id: 'amina',
    name: 'Amina',
    tagline: 'Supportive wellness',
    description: 'Gentle encouragement for habits, recovery, sleep and balance.',
    accent: '#F59E42',
    avatarKey: 'amina',
    greeting: 'Salam, I’m here to help you build steady, kind habits. Where are you starting?',
  },
  {
    id: 'maryam',
    name: 'Maryam',
    tagline: 'Nutrition & meal planning',
    description: 'Halal meal ideas, balanced plates and practical grocery planning.',
    accent: '#A78BFA',
    avatarKey: 'maryam',
    greeting: 'Tell me what you’re planning to eat and I’ll help you balance the plate.',
  },
];

export const DEMO_NUTRITION_TARGETS = {
  dailyCalorieTarget: 2200,
  proteinTargetG: 150,
  carbTargetG: 250,
  fatTargetG: 67,
  waterTargetMl: 2500,
  weeklyWorkoutTarget: 4,
} as const;

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'free',
    name: 'Free',
    description: 'Core tracking to build your foundation.',
    priceCents: 0,
    currency: 'USD',
    interval: 'none',
    features: [
      'Manual meal logging',
      'Basic workout library',
      'Hydration & weight tracking',
      'Sample prayer schedule',
      'Daily dashboard',
    ],
    isDemoPrice: true,
  },
  {
    id: 'monthly',
    name: 'Monthly Premium',
    description: 'Full access, billed month to month.',
    priceCents: 799,
    currency: 'USD',
    interval: 'month',
    features: [
      'AI food analysis',
      'Personalized meal plans',
      'Adaptive workouts',
      'Advanced AI coaching',
      'Advanced Ramadan programs',
      'Detailed analytics',
      'Grocery planning',
    ],
    isDemoPrice: true,
  },
  {
    id: 'annual',
    name: 'Annual Premium',
    description: 'Full access with the best ongoing value.',
    priceCents: 3999,
    currency: 'USD',
    interval: 'year',
    badge: 'Best value',
    features: [
      'Everything in Monthly Premium',
      'Priority AI coaching queue',
      'Seasonal programs',
      'Yearly progress report',
    ],
    isDemoPrice: true,
  },
  {
    id: 'ramadan_pass',
    name: 'Ramadan Pass',
    description: 'Premium Ramadan tools for the blessed month.',
    priceCents: 999,
    currency: 'USD',
    interval: 'one_time',
    badge: 'Seasonal',
    features: [
      'Ramadan meal planner',
      'Suhoor & iftar guidance',
      'Ramadan active programs',
      'Fasting insights & Eid summary',
    ],
    isDemoPrice: true,
  },
];

export const PREMIUM_FEATURES: Array<{ title: string; description: string; feature: string }> = [
  {
    title: 'AI food analysis',
    description: 'Turn a meal photo into an editable nutrition estimate.',
    feature: 'ai_food_analysis',
  },
  {
    title: 'Personalized meal plans',
    description: 'Halal weekly plans shaped around your goals and budget.',
    feature: 'personalized_meal_plans',
  },
  {
    title: 'Adaptive workouts',
    description: 'Sessions that adjust to your schedule and recovery.',
    feature: 'adaptive_workouts',
  },
  {
    title: 'Advanced AI coaching',
    description: 'Deeper check-ins with structured action plans.',
    feature: 'advanced_ai_coaching',
  },
  {
    title: 'Advanced Ramadan programs',
    description: 'Suhoor, iftar and movement support through the month.',
    feature: 'advanced_ramadan_programs',
  },
  {
    title: 'Detailed analytics',
    description: 'Long-range trends across weight, nutrition and strength.',
    feature: 'detailed_analytics',
  },
  {
    title: 'Grocery planning',
    description: 'Turn your meal plan into an organised shopping list.',
    feature: 'grocery_planning',
  },
];

export const MEMBERSHIP_LABELS: Record<MembershipTier, string> = {
  free: 'Free',
  monthly: 'Monthly Premium',
  annual: 'Annual Premium',
  ramadan_pass: 'Ramadan Pass',
};

export const DEFAULT_NOTIFICATION_PREFS = {
  workoutReminders: true,
  mealReminders: true,
  hydrationReminders: true,
  prayerReminders: false,
  ramadanReminders: true,
  weeklyReport: true,
} as const;

export const DEFAULT_PRIVACY_PREFS = {
  aiProcessing: false,
  analytics: false,
  healthDataSync: false,
  allowProgressPhotoAnalysis: false,
} as const;

export const DEFAULT_DASHBOARD_LAYOUT = [
  { id: 'nutrition', visible: true },
  { id: 'quickActions', visible: true },
  { id: 'prayer', visible: true },
  { id: 'workout', visible: true },
  { id: 'hydration', visible: true },
  { id: 'coach', visible: true },
  { id: 'activity', visible: true },
  { id: 'weekly', visible: true },
] as const;

export const WEEK_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const WEEK_DAYS_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const AI_DISCLAIMER =
  'Demonstration response only. Sunnah Fit AI is not connected yet and does not provide medical advice.';
export const DEMO_DATA_DISCLAIMER =
  'Demonstration data for product preview. Values are illustrative and not personalised medical or nutrition advice.';
export const PRAYER_SAMPLE_DISCLAIMER =
  'Sample prayer times for demonstration only. Confirm times with your local mosque or a trusted calculation authority.';
export const RELIGIOUS_DATES_DISCLAIMER =
  'Sample Hijri dates and fasting times for demonstration only. Local moon sighting and religious authority guidance take precedence.';
