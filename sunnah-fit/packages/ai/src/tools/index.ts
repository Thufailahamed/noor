import type { ToolDefinition } from '../types';

/**
 * Tools are declarative and never executed directly by the model.
 * State-changing tools require explicit confirmation from the user.
 */
export const AI_TOOLS: ToolDefinition[] = [
  {
    name: 'get_dashboard_summary',
    description: 'Read today’s aggregated nutrition, hydration and activity summary.',
    requiresConfirmation: false,
    risk: 'low',
  },
  {
    name: 'search_foods',
    description: 'Search the food catalogue for candidate items.',
    requiresConfirmation: false,
    risk: 'low',
  },
  {
    name: 'log_meal',
    description: 'Add foods to the user’s local diary. Requires confirmation before writing.',
    requiresConfirmation: true,
    risk: 'medium',
  },
  {
    name: 'add_hydration',
    description: 'Add a water entry to the local diary. Requires confirmation.',
    requiresConfirmation: true,
    risk: 'low',
  },
  {
    name: 'create_meal_plan',
    description: 'Draft a meal plan preview. Saving or applying it requires confirmation.',
    requiresConfirmation: true,
    risk: 'medium',
  },
  {
    name: 'create_workout_plan',
    description: 'Draft a workout plan preview. Saving it requires confirmation.',
    requiresConfirmation: true,
    risk: 'medium',
  },
  {
    name: 'adjust_schedule_preview',
    description: 'Preview schedule adjustments without committing them.',
    requiresConfirmation: true,
    risk: 'low',
  },
];

export const TOOL_BY_NAME: Record<string, ToolDefinition> = Object.fromEntries(
  AI_TOOLS.map((tool) => [tool.name, tool]),
);

export function requiresConfirmation(toolName: string): boolean {
  return TOOL_BY_NAME[toolName]?.requiresConfirmation ?? true;
}
