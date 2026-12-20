import type { AdminPermission } from '@sunnahfit/config';

export interface NavItem {
  label: string;
  href: string;
  icon: string;
  permission: AdminPermission;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const ADMIN_NAV: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ label: 'Overview', href: '/', icon: 'layout-dashboard', permission: 'overview:read' }],
  },
  {
    label: 'Growth',
    items: [
      { label: 'Users', href: '/users', icon: 'users', permission: 'users:read' },
      { label: 'Subscriptions', href: '/subscriptions', icon: 'credit-card', permission: 'subscriptions:read' },
      { label: 'Revenue', href: '/revenue', icon: 'trending-up', permission: 'revenue:read' },
    ],
  },
  {
    label: 'Content',
    items: [
      { label: 'Nutrition database', href: '/nutrition-database', icon: 'database', permission: 'nutrition:read' },
      { label: 'Foods', href: '/foods', icon: 'apple', permission: 'nutrition:read' },
      { label: 'Recipes', href: '/recipes', icon: 'chef-hat', permission: 'nutrition:read' },
      { label: 'Exercises', href: '/exercises', icon: 'dumbbell', permission: 'fitness:read' },
      { label: 'Workout programs', href: '/workout-programs', icon: 'layers', permission: 'fitness:read' },
      { label: 'Meal programs', href: '/meal-programs', icon: 'utensils', permission: 'nutrition:read' },
      { label: 'Ramadan content', href: '/ramadan-content', icon: 'moon', permission: 'content:read' },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { label: 'AI usage', href: '/ai-usage', icon: 'sparkles', permission: 'ai:read' },
      { label: 'AI expenses', href: '/ai-expenses', icon: 'receipt', permission: 'ai:read' },
    ],
  },
  {
    label: 'Engagement',
    items: [
      { label: 'Challenges', href: '/challenges', icon: 'trophy', permission: 'challenges:read' },
      { label: 'Notifications', href: '/notifications', icon: 'bell', permission: 'notifications:read' },
      { label: 'Support tickets', href: '/support-tickets', icon: 'life-buoy', permission: 'support:read' },
    ],
  },
  {
    label: 'System',
    items: [
      { label: 'Audit logs', href: '/audit-logs', icon: 'scroll-text', permission: 'audit:read' },
      { label: 'Settings', href: '/settings', icon: 'settings', permission: 'settings:read' },
    ],
  },
];
