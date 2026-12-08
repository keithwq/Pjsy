// Compatibility re-export facade backed by the single spatial source of truth (src/world/campusRegistry.js)
export {
  INTERACTIVE_SEATS,
  PODIUMS,
  CAMPUS_SPACES,
  resolveWalkCollision,
  sampleGroundFast as sampleGround,
  getWalkableMeshes,
  findSparsePath,
} from '../world/campusRegistry.js';

import { sampleGroundFast, getWalkableMeshes, findSparsePath } from '../world/campusRegistry.js';

export function getGroundHeight(x, z, era = 'modern') {
  return sampleGroundFast(x, z, era).y;
}

export function getTerrainEngine() {
  return {
    sampleGround: sampleGroundFast,
    getWalkableMeshes,
    findWalkPath: findSparsePath,
  };
}
