import type { LucideIcon } from 'lucide-react-native';
import {
  Activity,
  Apple,
  Award,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  CircleUserRound,
  Clock,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  HeartPulse,
  Home,
  Leaf,
  Moon,
  ScanLine,
  Sparkles,
  Target,
  Trophy,
  Utensils,
} from 'lucide-react-native';
import type { Equipment, FitnessGoal, WorkoutLocation } from '@sunnahfit/shared';

export const GOAL_ICONS: Record<FitnessGoal, LucideIcon> = {
  lose_fat: Flame,
  build_muscle: Dumbbell,
  maintain: Activity,
  improve_strength: Target,
  improve_endurance: HeartPulse,
  become_more_active: Footprints,
  healthy_habits: Leaf,
  ramadan_fitness: Moon,
  general_wellness: Sparkles,
};

export const EQUIPMENT_ICONS: Record<Equipment, LucideIcon> = {
  none: Activity,
  mat: HeartPulse,
  dumbbells: Dumbbell,
  barbells: Dumbbell,
  resistance_bands: Activity,
  kettlebell: Flame,
  pull_up_bar: Dumbbell,
  bench: Dumbbell,
  treadmill: Footprints,
  exercise_bike: HeartPulse,
  cable_machine: Dumbbell,
  full_gym: Dumbbell,
  other: Sparkles,
};

export const LOCATION_ICONS: Record<WorkoutLocation, LucideIcon> = {
  home: Home,
  gym: Dumbbell,
  outdoors: Activity,
};

export const TAB_ICONS: Record<string, LucideIcon> = {
  home: Home,
  nutrition: Apple,
  fitness: Dumbbell,
  progress: ChartNoAxesColumnIncreasing,
  scan: ScanLine,
  coach: Sparkles,
  ramadan: Moon,
  challenges: Trophy,
  profile: CircleUserRound,
  notifications: Clock,
  water: Droplets,
  meals: Utensils,
  calendar: CalendarDays,
  award: Award,
};

export const ACHIEVEMENT_ICONS: Record<string, LucideIcon> = {
  dumbbell: Dumbbell,
  utensils: Utensils,
  'calendar-check': CalendarDays,
  droplets: Droplets,
  flame: Flame,
  moon: Moon,
  trophy: Trophy,
  'heart-pulse': HeartPulse,
  sparkles: Sparkles,
};

export const STORAGE_KEYS = {
  databaseName: 'sunnahfit.db',
  secureToken: 'sunnahfit_session_token',
  appStore: 'sunnahfit.app-store.v1',
  deviceId: 'sunnahfit_device_id',
  guestId: 'sunnahfit_guest_id',
  lastAccountUserId: 'sunnahfit_last_account_user',
} as const;
