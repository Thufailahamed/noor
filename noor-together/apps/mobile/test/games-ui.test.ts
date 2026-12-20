import { hasKey } from '@noor-together/localization';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CANVAS, MAX_BATCH_NUMBERS, PALETTE, StrokeBatcher, toPath } from '../src/features/games/stroke-batcher';

describe('stroke batcher', () => {
  it('clamps, drops tiny moves and signals a full batch', () => {
    const b = new StrokeBatcher('s-test');
    expect(b.add(-50, 5000)).toBe(false);
    expect(b.take()).toEqual([0, CANVAS]);
    b.add(100, 100);
    b.add(101, 101);
    expect(b.size).toBe(2);
    let full = false;
    for (let i = 0; i < MAX_BATCH_NUMBERS && !full; i++) full = b.add(200 + i * 5, 300);
    expect(full).toBe(true);
    expect(b.take()!.length).toBeLessThanOrEqual(MAX_BATCH_NUMBERS + 2);
  });
  it('never emits a batch the server would reject', () => {
    const b = new StrokeBatcher('s-test');
    const sent: number[][] = [];
    for (let i = 0; i < 500; i++) if (b.add((i * 7) % 1000, (i * 13) % 1000)) sent.push(b.take()!);
    const rest = b.take(true);
    if (rest) sent.push(rest);
    for (const batch of sent) {
      expect(batch.length % 2).toBe(0);
      expect(batch.length).toBeGreaterThanOrEqual(2);
      expect(batch.length).toBeLessThanOrEqual(400);
      expect(batch.every((n) => Number.isInteger(n) && n >= 0 && n <= CANVAS)).toBe(true);
    }
  });
  it('turns a single tap into a dot and scales paths', () => {
    const b = new StrokeBatcher('s-test');
    b.add(500, 500);
    expect(b.take(true)).toEqual([500, 500, 500, 500]);
    expect(toPath([0, 0, 1000, 1000], 200)).toBe('M0.0 0.0 L200.0 200.0');
    expect(PALETTE).toHaveLength(12);
  });
});

describe('game screen copy', () => {
  it('has every gamesUi string the game screens use', () => {
    const files = readdirSync('src/features/games').filter((f) => f.endsWith('.tsx')).map((f) => readFileSync(`src/features/games/${f}`, 'utf8')).join('\n') + readFileSync('app/(tabs)/play.tsx', 'utf8');
    const direct = [...files.matchAll(/t\('(gamesUi\.[\w.]+)'/g)].map((m) => m[1]!);
    const dynamic = ['gamesUi.drPen', 'gamesUi.drBrush', 'gamesUi.drEraser', 'gamesUi.sync', 'gamesUi.async', 'gamesUi.declined', 'gamesUi.cancelled', 'gamesUi.expired'];
    for (const key of [...direct, ...dynamic]) expect(hasKey(key), key).toBe(true);
    expect(direct.length).toBeGreaterThan(30);
  });
});

describe('game catalog wiring and memory artwork', () => {
  it('has a registered mobile board for every game key', async () => {
    const { gameKeys } = await import('@noor-together/types');
    const { listGames } = await import('@noor-together/game-engine');
    expect(new Set(listGames().map(g=>g.key))).toEqual(new Set(gameKeys));
    const source=readFileSync('src/features/games/SessionScreen.tsx','utf8');
    const registry=source.slice(source.indexOf('const boards:'),source.indexOf('const home'));
    for(const key of gameKeys)expect(registry).toMatch(new RegExp(`(?:'${key}'|${key}):`));
  });
  it('ships an original local illustration for every themed memory symbol', async () => {
    const {memoryCollections}=await import('@noor-together/game-engine');
    const arts=readFileSync('../../packages/ui/src/artwork.tsx','utf8');
    const mapping=arts.slice(arts.indexOf('export const memoryArt'));
    for(const collection of memoryCollections)for(const symbol of collection.symbols){
      const match=mapping.match(new RegExp(`'${symbol}': require\\('\\./artwork/([^']+)'\\)`));
      expect(match, `${collection.title}: ${symbol}`).toBeTruthy();
      if(match)expect(readFileSync(`../../packages/ui/src/artwork/${match[1]}`).length).toBeGreaterThan(100);
    }
  });
});
