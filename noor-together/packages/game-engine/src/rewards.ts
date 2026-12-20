import type { GameInfo, GameOutcome } from './types';

export interface RewardRule { coins: number; xp: number; dailyLimit: number }
export interface RewardGrant { coins: number; xp: number; reason: 'completed' | 'daily_limit' }

/**
 * Rewards depend on finishing a server-validated session, never on winning, on the score,
 * or on what anyone wrote. `override` comes from `reward_definitions` so balance is configurable.
 */
export function rewardFor(info: GameInfo, _outcome: GameOutcome, earnedToday: number, override?: Partial<RewardRule>): RewardGrant {
  const rule: RewardRule = { coins: override?.coins ?? info.reward.coins, xp: override?.xp ?? info.reward.xp, dailyLimit: override?.dailyLimit ?? 5 };
  if (earnedToday >= rule.dailyLimit) return { coins: 0, xp: 0, reason: 'daily_limit' };
  return { coins: rule.coins, xp: rule.xp, reason: 'completed' };
}
