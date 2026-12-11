/**
 * Phase 3: Quotient Ring Z[i]/(z) using Hermite Normal Form (HNF)
 * and its Zero-Divisor Graph Γ(Z[i]/(z)).
 */

import { extendedGcdInt } from './math/number-theory.js';
import { GaussianRing } from './rings/gaussian.js';

export const MAX_QUOTIENT_NORM = 400;

/**
 * Compute column Hermite Normal Form of lattice spanned by z=(a,b) and iz=(-b,a):
 * H = [[h11, h12], [0, h22]] with h11 > 0, h22 > 0, 0 <= h12 < h11, h11*h22 = N(z).
 */
export function computeHNF(z) {
  const { a, b } = z;
  const N = a * a + b * b;
  const { g, x, y } = extendedGcdInt(b, a); // x*b + y*a = g
  const h22 = g;
  const h11 = N / g;
  const rawH12 = x * a - y * b;
  const h12 = ((rawH12 % h11) + h11) % h11;
  return { h11, h12, h22, norm: N };
}

/**
 * Reduce any Gaussian integer (u, v) modulo the HNF lattice [[h11, h12], [0, h22]].
 * Returns canonical representative { a: u', b: v' } with 0 <= u' < h11, 0 <= v' < h22.
 */
export function reduceModHNF(elem, hnf) {
  const { h11, h12, h22 } = hnf;
  const q2 = Math.floor(elem.b / h22);
  const bPrime = elem.b - q2 * h22;
  const aTemp = elem.a - q2 * h12;
  const q1 = Math.floor(aTemp / h11);
  const aPrime = aTemp - q1 * h11;
  return { a: aPrime, b: bPrime };
}

/**
 * Build the full quotient ring Z[i]/(z), classify all N(z) elements
 * (zero, units, zero-divisors), and construct the zero-divisor graph Γ(Z[i]/(z)).
 */
export function buildQuotientRing(z) {
  const N = GaussianRing.norm(z);
  if (N < 2 || N > MAX_QUOTIENT_NORM) {
    return { error: 'OUT_OF_RANGE', norm: N };
  }

  const hnf = computeHNF(z);
  const { h11, h12, h22 } = hnf;

  // Collect all N(z) canonical representatives
  const elements = [];
  const indexMap = new Map();
  for (let b = 0; b < h22; b++) {
    for (let a = 0; a < h11; a++) {
      const idx = elements.length;
      const rep = { a, b, idx, isZero: a === 0 && b === 0, isUnit: false, isZeroDivisor: false };
      elements.push(rep);
      indexMap.set(`${a},${b}`, idx);
    }
  }

  // Build multiplication table and detect zero-divisors and units
  const zeroDivisorSet = new Set();
  const edges = [];

  for (let i = 1; i < elements.length; i++) {
    const w = elements[i];
    let hasInverse = false;
    for (let j = 1; j < elements.length; j++) {
      const v = elements[j];
      const prod = reduceModHNF(GaussianRing.multiply(w, v), hnf);
      if (prod.a === 0 && prod.b === 0) {
        zeroDivisorSet.add(i);
        zeroDivisorSet.add(j);
        if (i < j) {
          edges.push([i, j]);
        }
      } else if (prod.a === 1 && prod.b === 0) {
        hasInverse = true;
      }
    }
    w.isUnit = hasInverse;
  }

  const zeroDivisors = [];
  let unitCount = 0;
  for (let i = 1; i < elements.length; i++) {
    if (zeroDivisorSet.has(i)) {
      elements[i].isZeroDivisor = true;
      zeroDivisors.push(elements[i]);
    }
    if (elements[i].isUnit) {
      unitCount++;
    }
  }

  const isField = zeroDivisors.length === 0 && unitCount === N - 1;

  // Map element index -> graph vertex index (0..zeroDivisors.length-1)
  const elemToVertex = new Map();
  zeroDivisors.forEach((el, vIdx) => elemToVertex.set(el.idx, vIdx));
  const graphEdges = edges.map(([i, j]) => [elemToVertex.get(i), elemToVertex.get(j)]);

  return {
    generator: z,
    norm: N,
    hnf,
    elements,
    unitCount,
    zeroDivisors,
    zeroDivisorCount: zeroDivisors.length,
    graphVertices: zeroDivisors,
    graphEdges,
    isField,
    reduce(elem) {
      const r = reduceModHNF(elem, hnf);
      return elements[indexMap.get(`${r.a},${r.b}`)];
    },
  };
}
