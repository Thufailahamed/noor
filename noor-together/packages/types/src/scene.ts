/** Renderer-independent scene model. A layered 2D, isometric or 3D renderer implements SceneRenderer. */
export const roomKeys = ['living', 'bedroom', 'reading', 'kitchen', 'garden', 'courtyard'] as const;
export type RoomKey = (typeof roomKeys)[number];

export interface PlacedItem {
  id: string;
  itemKey: string;
  /** Grid cell, not pixels, so every renderer can project it. */
  x: number;
  y: number;
  layer: number;
  rotation: 0 | 90 | 180 | 270;
}

export interface SceneModel {
  room: RoomKey;
  theme: string;
  timeOfDay: 'dawn' | 'day' | 'dusk' | 'night';
  weather: 'clear' | 'rain' | 'snow';
  items: PlacedItem[];
  version: number;
}

export interface SceneRenderer<View = unknown> {
  render(scene: SceneModel, size: { width: number; height: number }): View;
}

export interface LayoutChange {
  baseVersion: number;
  items: PlacedItem[];
}

export interface HomeSync {
  load(room: RoomKey): Promise<SceneModel>;
  /** Rejects with version_conflict when baseVersion is stale; the caller reloads and reapplies. */
  save(room: RoomKey, change: LayoutChange): Promise<SceneModel>;
}

export const timeOfDayFor = (hour: number): SceneModel['timeOfDay'] =>
  hour < 5 ? 'night' : hour < 8 ? 'dawn' : hour < 17 ? 'day' : hour < 20 ? 'dusk' : 'night';
