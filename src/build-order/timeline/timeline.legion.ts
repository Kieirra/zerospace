import type { BuildEntity } from '../build-order.types.ts';
import type { TimelineItem } from './timeline.types.ts';

// A Terror Tank or a Dreadnought, a unit built like a building, and its turrets: their own colors (Mazar 2026-12-02).
export const toLegion = (entity: BuildEntity): Pick<TimelineItem, 'legion'> => {
  if (entity.category === 'turret') return { legion: 'turret' };
  return (entity.maxTurrets ?? 0) > 0 ? { legion: 'machine' } : {};
};
