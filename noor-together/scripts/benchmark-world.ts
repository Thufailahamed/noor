import { starter, openTiles, path, type Placement } from '../packages/types/src/index';
const room = Object.entries(starter).map(([key, [x, y]]): Placement => ({
  id: key,
  key,
  x,
  y,
  rotation: key === 'chair' ? 90 : 0,
  on: true,
}));
let total = 0;
const start = performance.now();
for (let i = 0; i < 10000; i++) {
  const open = openTiles(room);
  total += path(open, 99, open[i % open.length]!).length;
}
console.log('10000 grid builds and routes, steps', total, 'elapsed ms', performance.now() - start);
