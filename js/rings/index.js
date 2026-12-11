import { GaussianRing } from './gaussian.js';
import { EisensteinRing } from './eisenstein.js';
import { ZSqrtNeg5Ring } from './z-sqrt-neg5.js';

export const RINGS = {
  gaussian: GaussianRing,
  eisenstein: EisensteinRing,
  sqrt5: ZSqrtNeg5Ring,
};

export const RING_LIST = [GaussianRing, EisensteinRing, ZSqrtNeg5Ring];

export function getRing(id) {
  return RINGS[id] || GaussianRing;
}
