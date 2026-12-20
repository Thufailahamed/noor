import { routines, simulateWorld } from '../packages/types/src/world';
import assert from 'node:assert/strict';
for (const name of Object.keys(routines) as (keyof typeof routines)[]) {
  for (const days of [7, 30, 90, 180]) {
    const basic = simulateWorld(days, name),
      closet = simulateWorld(days, name, true);
    assert(closet.coins >= 0 && closet.coins <= basic.coins);
    console.log(name, days, basic.coins, closet.coins, closet.colors, basic.level);
  }
}
