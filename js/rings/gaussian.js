/**
 * Gaussian Integers Z[i] = { a + b*i : a, b ∈ Z }
 * Implements the shared Ring interface.
 */

import { isRationalPrime, factorInteger, sumOfTwoSquares } from '../math/number-theory.js';

const UNITS = [
  { a: 1, b: 0 },
  { a: -1, b: 0 },
  { a: 0, b: 1 },
  { a: 0, b: -1 },
];

export const GaussianRing = {
  id: 'gaussian',
  symbol: 'ℤ[i]',
  nameKey: 'ring_gaussian',
  isUFD: true,
  isEuclidean: true,
  supportsQuotient: true,
  supportsMoat: true,
  classNumber: 1,

  key(z) {
    return `${z.a},${z.b}`;
  },

  equals(x, y) {
    return x.a === y.a && x.b === y.b;
  },

  isZero(z) {
    return z.a === 0 && z.b === 0;
  },

  norm(z) {
    return z.a * z.a + z.b * z.b;
  },

  units() {
    return UNITS;
  },

  isUnit(z) {
    return this.norm(z) === 1;
  },

  add(x, y) {
    return { a: x.a + y.a, b: x.b + y.b };
  },

  sub(x, y) {
    return { a: x.a - y.a, b: x.b - y.b };
  },

  multiply(x, y) {
    return {
      a: x.a * y.a - x.b * y.b,
      b: x.a * y.b + x.b * y.a,
    };
  },

  /**
   * Exact division x / y if y divides x, else null.
   */
  exactDivide(x, y) {
    const ny = this.norm(y);
    if (ny === 0) return null;
    const ra = x.a * y.a + x.b * y.b;
    const rb = x.b * y.a - x.a * y.b;
    if (ra % ny !== 0 || rb % ny !== 0) return null;
    return { a: ra / ny, b: rb / ny };
  },

  /**
   * Euclidean division: nearest quotient q = round(x / y), r = x - q*y with N(r) < N(y).
   */
  divMod(x, y) {
    const ny = this.norm(y);
    const qa = Math.round((x.a * y.a + x.b * y.b) / ny);
    const qb = Math.round((x.b * y.a - x.a * y.b) / ny);
    const q = { a: qa, b: qb };
    const r = this.sub(x, this.multiply(q, y));
    return { q, r };
  },

  /**
   * Canonical associate in the first quadrant: a > 0, b >= 0.
   */
  canonicalAssociate(z) {
    if (this.isZero(z)) return { a: 0, b: 0 };
    for (const u of UNITS) {
      const m = this.multiply(z, u);
      if (m.a > 0 && m.b >= 0) return m;
    }
    return z;
  },

  isCanonicalPrincipalRep(z) {
    return z.a > 0 && z.b >= 0;
  },

  associates(z) {
    if (this.isZero(z)) return [{ a: 0, b: 0 }];
    return UNITS.map((u) => this.multiply(z, u));
  },

  /**
   * z is a Gaussian prime iff:
   * - a != 0, b != 0 and a^2 + b^2 is a rational prime, OR
   * - one of a, b is 0 and the other's abs value is a rational prime p ≡ 3 (mod 4).
   */
  isPrime(z) {
    const { a, b } = z;
    if (a === 0 && b === 0) return false;
    if (a === 0) {
      const p = Math.abs(b);
      return p % 4 === 3 && isRationalPrime(p);
    }
    if (b === 0) {
      const p = Math.abs(a);
      return p % 4 === 3 && isRationalPrime(p);
    }
    return isRationalPrime(a * a + b * b);
  },

  isIrreducible(z) {
    return this.isPrime(z);
  },

  /**
   * Prime type: 'unit' | 'ramified' | 'split' | 'inert' | 'composite'
   */
  primeType(z) {
    const n = this.norm(z);
    if (n === 1) return 'unit';
    if (!this.isPrime(z)) return 'composite';
    if (n === 2) return 'ramified';
    if (z.a === 0 || z.b === 0) return 'inert';
    return 'split';
  },

  /**
   * Ω(z): number of prime factors with multiplicity.
   * Factor N(z): p = 2 -> k, p ≡ 1 (mod 4) -> k, p ≡ 3 (mod 4) -> k/2.
   */
  omega(z) {
    const n = this.norm(z);
    if (n <= 1) return 0;
    const facs = factorInteger(n);
    let total = 0;
    for (const { p, k } of facs) {
      if (p === 2 || p % 4 === 1) {
        total += k;
      } else {
        total += k / 2;
      }
    }
    return total;
  },

  /**
   * Full prime factorization of z into u * prod(pi^e).
   * Returns { unit, factors: Array<{ elem, exp }>, factorizations: [...] }
   */
  factorize(z) {
    const n = this.norm(z);
    if (n === 0) return { unit: { a: 0, b: 0 }, factors: [], isUnique: true, allFactorizations: [] };
    if (n === 1) return { unit: { a: z.a, b: z.b }, factors: [], isUnique: true, allFactorizations: [] };

    let rem = { a: z.a, b: z.b };
    const intFacs = factorInteger(n);
    const factors = [];

    for (const { p } of intFacs) {
      if (p === 2) {
        const pi = { a: 1, b: 1 };
        let exp = 0;
        let q;
        while ((q = this.exactDivide(rem, pi)) !== null) {
          rem = q;
          exp++;
        }
        if (exp > 0) factors.push({ elem: pi, exp });
      } else if (p % 4 === 3) {
        const pi = { a: p, b: 0 };
        let exp = 0;
        let q;
        while ((q = this.exactDivide(rem, pi)) !== null) {
          rem = q;
          exp++;
        }
        if (exp > 0) factors.push({ elem: pi, exp });
      } else {
        // p ≡ 1 (mod 4): splits as (x + yi)(x - yi)
        const pair = sumOfTwoSquares(p);
        const pi1 = { a: pair.x, b: pair.y };
        const pi2 = { a: pair.x, b: -pair.y };
        let exp1 = 0;
        let q;
        while ((q = this.exactDivide(rem, pi1)) !== null) {
          rem = q;
          exp1++;
        }
        if (exp1 > 0) factors.push({ elem: pi1, exp: exp1 });

        let exp2 = 0;
        while ((q = this.exactDivide(rem, pi2)) !== null) {
          rem = q;
          exp2++;
        }
        if (exp2 > 0) factors.push({ elem: pi2, exp: exp2 });
      }
    }

    return {
      unit: rem,
      factors,
      isUnique: true,
      allFactorizations: [{ unit: rem, factors }],
    };
  },

  /**
   * Generate all nonzero elements with |a|, |b| <= N.
   */
  elements(N) {
    const list = [];
    for (let a = -N; a <= N; a++) {
      for (let b = -N; b <= N; b++) {
        if (a === 0 && b === 0) continue;
        list.push({ a, b });
      }
    }
    return list;
  },

  /**
   * 2D ground layout position (x, z) in world units.
   */
  layoutPosition(z) {
    return { x: z.a, z: -z.b };
  },

  /**
   * Format z as human-readable string like "2 + 3i", "-i", "5".
   */
  format(z) {
    const { a, b } = z;
    if (a === 0 && b === 0) return '0';
    if (b === 0) return `${a}`;
    if (a === 0) {
      if (b === 1) return 'i';
      if (b === -1) return '-i';
      return `${b}i`;
    }
    const sign = b > 0 ? ' + ' : ' - ';
    const absB = Math.abs(b);
    const imag = absB === 1 ? 'i' : `${absB}i`;
    return `${a}${sign}${imag}`;
  },

  formatCompact(z) {
    const { a, b } = z;
    if (a === 0 && b === 0) return '0';
    if (b === 0) return `${a}`;
    if (a === 0) {
      if (b === 1) return 'i';
      if (b === -1) return '-i';
      return `${b}i`;
    }
    const sign = b > 0 ? '+' : '-';
    const absB = Math.abs(b);
    const imag = absB === 1 ? 'i' : `${absB}i`;
    return `${a}${sign}${imag}`;
  },

  formatFactorization(facResult) {
    const { unit, factors } = facResult;
    if (factors.length === 0) return this.format(unit);
    let prefix = '';
    if (unit.a === -1 && unit.b === 0) prefix = '-';
    else if (unit.a === 0 && unit.b === 1) prefix = 'i·';
    else if (unit.a === 0 && unit.b === -1) prefix = '(-i)·';

    const parts = factors.map(({ elem, exp }) => {
      const s = this.formatCompact(elem);
      const needsParens = elem.a !== 0 && elem.b !== 0;
      const base = needsParens ? `(${s})` : s;
      return exp > 1 ? `${base}^${exp}` : base;
    });
    return prefix + parts.join('·');
  },
};
