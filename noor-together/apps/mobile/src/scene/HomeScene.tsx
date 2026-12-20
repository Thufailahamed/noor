import { template, starter, type Layout, type SceneModel, type SceneRenderer } from '@noor-together/types';
import type { ReactNode } from 'react';
import { Artwork } from './SalonView';
export const starterScene = (theme: string, timeOfDay: SceneModel['timeOfDay']): SceneModel => ({
  theme,
  timeOfDay,
  room: 'living',
  weather: 'clear',
  version: 0,
  items: Object.entries(starter).map(([itemKey, [x, y]]) => ({
    id: itemKey,
    itemKey,
    x,
    y,
    rotation: itemKey === 'chair' ? 90 : 0,
    layer: 0,
  })),
});
export const layered2D: SceneRenderer<ReactNode> = {
  render(scene, size) {
    const layout: Layout = {
      ...template,
      wall: scene.theme === 'sage' || scene.theme === 'rose' ? scene.theme : 'cream',
      time: scene.timeOfDay === 'night' ? 'night' : 'afternoon',
      items: scene.items.map((p) => ({ ...p, key: p.itemKey, on: true })),
    };
    return <Artwork layout={layout} size={Math.min(size.width, size.height)} />;
  },
};
