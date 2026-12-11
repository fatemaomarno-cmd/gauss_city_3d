/**
 * Ring Z[√-5] = { a + b√-5 : a, b ∈ Z }
 * Not a Unique Factorization Domain (class number h = 2, half-factorial domain).
 * Implements the shared Ring interface.
 */

import { isRationalPrime, divisors } from '../math/number-theory.js';

const UNITS = [
  { a: 1, b: 0 },
  { a: -1, b: 0 },
];

// Scaled √5 for readable rectangular lattice spacing
const LAYOUT_Y_SCALE = Math.sqrt(5) * 0.6;

// Caches for fast rendering at N up to 40
const normElementsCache = new Map();
const irredCache = new Map();
const factorCache = new Map();

/**
 * Find all canonical elements (a > 0, or a === 0 && b > 0) with norm a^2 + 5b^2 = d.
 */
function canonicalElementsOfNorm(d) {
  if (normElementsCache.has(d)) return normElementsCache.get(d);
  const res = [];
  const maxB = Math.floor(Math.sqrt(d / 5));
  for (let b = 0; b <= maxB; b++) {
    const rem = d - 5 * b * b;
    const a = Math.round(Math.sqrt(rem));
    if (a * a === rem) {
      if (a > 0) {
        res.push({ a, b });
        if (b > 0) res.push({ a, b: -b });
      } else if (b > 0) {
        res.push({ a: 0, b });
      }
    }
  }
  normElementsCache.set(d, res);
  return res;
}

function canonicalize(z) {
  if (z.a < 0 || (z.a === 0 && z.b < 0)) {
    return { a: -z.a, b: -z.b };
  }
  return { a: z.a, b: z.b };
}

function compareElems(x, y) {
  const nx = x.a * x.a + 5 * x.b * x.b;
  const ny = y.a * y.a + 5 * y.b * y.b;
  if (nx !== ny) return nx - ny;
  if (x.a !== y.a) return x.a - y.a;
  return x.b - y.b;
}

export const ZSqrtNeg5Ring = {
  id: 'sqrt5',
  symbol: 'ℤ[√-5]',
  nameKey: 'ring_sqrt5',
  isUFD: false,
  isEuclidean: false,
  supportsQuotient: false,
  supportsMoat: false,
  classNumber: 2,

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
    return z.a * z.a + 5 * z.b * z.b;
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
      a: (x.a * y.a - 5 * x.b * y.b) || 0,
      b: (x.a * y.b + x.b * y.a) || 0,
    };
  },

  exactDivide(x, y) {
    const ny = this.norm(y);
    if (ny === 0) return null;
    const ra = x.a * y.a + 5 * x.b * y.b;
    const rb = x.b * y.a - x.a * y.b;
    if (ra % ny !== 0 || rb % ny !== 0) return null;
    return { a: ra / ny, b: rb / ny };
  },

  canonicalAssociate(z) {
    if (this.isZero(z)) return { a: 0, b: 0 };
    return canonicalize(z);
  },

  isCanonicalPrincipalRep(z) {
    return z.a > 0 || (z.a === 0 && z.b > 0);
  },

  associates(z) {
    if (this.isZero(z)) return [{ a: 0, b: 0 }];
    return UNITS.map((u) => this.multiply(z, u));
  },

  /**
   * z is irreducible iff nonzero, nonunit, and has no divisor w with 1 < N(w) < N(z).
   */
  isIrreducible(z) {
    const n = this.norm(z);
    if (n <= 1) return false;
    if (isRationalPrime(n)) return true;

    const c = canonicalize(z);
    const k = `${c.a},${c.b}`;
    if (irredCache.has(k)) return irredCache.get(k);

    const divs = divisors(n);
    let irred = true;
    for (const d of divs) {
      if (d <= 1 || d * d > n) continue;
      const cands = canonicalElementsOfNorm(d);
      for (const w of cands) {
        if (this.exactDivide(c, w) !== null) {
          irred = false;
          break;
        }
      }
      if (!irred) break;
    }

    irredCache.set(k, irred);
    return irred;
  },

  /**
   * In Z[√-5], an element is PRIME iff:
   * - N(z) is a rational prime (p = 5 ramified, or p ≡ 1, 9 mod 20 split), OR
   * - z = ±p where p is an inert rational prime (p ≡ 11, 13, 17, 19 mod 20).
   */
  isPrime(z) {
    const n = this.norm(z);
    if (n <= 1) return false;
    if (isRationalPrime(n)) return true;
    if (z.b === 0) {
      const p = Math.abs(z.a);
      if (isRationalPrime(p)) {
        const mod20 = p % 20;
        return mod20 === 11 || mod20 === 13 || mod20 === 17 || mod20 === 19;
      }
    }
    return false;
  },

  /**
   * Prime / irreducible classification:
   * 'unit' | 'ramified' | 'split' | 'inert' | 'irreducible_not_prime' | 'composite'
   */
  primeType(z) {
    const n = this.norm(z);
    if (n === 1) return 'unit';
    if (this.isPrime(z)) {
      if (n === 5) return 'ramified';
      if (isRationalPrime(n)) return 'split';
      return 'inert';
    }
    if (this.isIrreducible(z)) return 'irreducible_not_prime';
    return 'composite';
  },

  /**
   * Find ALL distinct factorizations of z into irreducibles (up to order and ±1 units).
   */
  factorize(z) {
    const n = this.norm(z);
    if (n === 0) {
      return { unit: { a: 0, b: 0 }, factors: [], isUnique: true, allFactorizations: [] };
    }
    if (n === 1) {
      return { unit: { a: z.a, b: z.b }, factors: [], isUnique: true, allFactorizations: [] };
    }

    const c = canonicalize(z);
    const cacheKey = `${c.a},${c.b}`;
    let canonicalLists = factorCache.get(cacheKey);

    if (!canonicalLists) {
      canonicalLists = this._findAllCanonicalFactorizations(c, null);
      factorCache.set(cacheKey, canonicalLists);
    }

    // Reconstruct each factorization with exact unit sign ±1 and grouped exponents
    const allFactorizations = canonicalLists.map((list) => {
      let prod = { a: 1, b: 0 };
      for (const f of list) prod = this.multiply(prod, f);
      const unit = this.equals(prod, z) ? { a: 1, b: 0 } : { a: -1, b: 0 };

      // Group identical factors into { elem, exp }
      const grouped = [];
      for (const f of list) {
        const last = grouped[grouped.length - 1];
        if (last && this.equals(last.elem, f)) {
          last.exp++;
        } else {
          grouped.push({ elem: f, exp: 1 });
        }
      }
      return { unit, factors: grouped };
    });

    return {
      unit: allFactorizations[0].unit,
      factors: allFactorizations[0].factors,
      isUnique: allFactorizations.length <= 1,
      allFactorizations,
    };
  },

  _findAllCanonicalFactorizations(z, minElem) {
    if (this.isIrreducible(z)) {
      const c = canonicalize(z);
      if (minElem && compareElems(c, minElem) < 0) return [];
      return [[c]];
    }

    const n = this.norm(z);
    const divs = divisors(n);
    const irredDivisors = [];

    for (const d of divs) {
      if (d <= 1 || d >= n) continue;
      // Since we build in sorted norm order, the smallest factor has norm <= sqrt(n)
      if (d * d > n) break;
      const cands = canonicalElementsOfNorm(d);
      for (const w of cands) {
        if (minElem && compareElems(w, minElem) < 0) continue;
        if (!this.isIrreducible(w)) continue;
        const q = this.exactDivide(z, w);
        if (q !== null) {
          irredDivisors.push({ w, q });
        }
      }
    }

    irredDivisors.sort((u, v) => compareElems(u.w, v.w));

    const results = [];
    for (const { w, q } of irredDivisors) {
      const subLists = this._findAllCanonicalFactorizations(canonicalize(q), w);
      for (const sub of subLists) {
        results.push([w, ...sub]);
      }
    }
    return results;
  },

  /**
   * Height = length of a factorization into irreducibles.
   * Because class number h = 2, all factorizations have the same length!
   */
  omega(z) {
    const n = this.norm(z);
    if (n <= 1) return 0;
    if (this.isIrreducible(z)) return 1;
    const fac = this.factorize(z);
    let len = 0;
    for (const { exp } of fac.factors) len += exp;
    return len;
  },

  hasNonUniqueFactorization(z) {
    const n = this.norm(z);
    if (n <= 1 || this.isIrreducible(z)) return false;
    return !this.factorize(z).isUnique;
  },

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

  layoutPosition(z) {
    return {
      x: z.a,
      z: -(z.b * LAYOUT_Y_SCALE),
    };
  },

  format(z) {
    const { a, b } = z;
    if (a === 0 && b === 0) return '0';
    if (b === 0) return `${a}`;
    if (a === 0) {
      if (b === 1) return '√-5';
      if (b === -1) return '-√-5';
      return `${b}√-5`;
    }
    const sign = b > 0 ? ' + ' : ' - ';
    const absB = Math.abs(b);
    const imag = absB === 1 ? '√-5' : `${absB}√-5`;
    return `${a}${sign}${imag}`;
  },

  formatCompact(z) {
    const { a, b } = z;
    if (a === 0 && b === 0) return '0';
    if (b === 0) return `${a}`;
    if (a === 0) {
      if (b === 1) return '√-5';
      if (b === -1) return '-√-5';
      return `${b}√-5`;
    }
    const sign = b > 0 ? '+' : '-';
    const absB = Math.abs(b);
    const imag = absB === 1 ? '√-5' : `${absB}√-5`;
    return `${a}${sign}${imag}`;
  },

  formatFactorization(facResult) {
    const { unit, factors } = facResult;
    if (factors.length === 0) return this.format(unit);
    const prefix = unit.a === -1 ? '-' : '';
    const parts = factors.map(({ elem, exp }) => {
      const s = this.formatCompact(elem);
      const needsParens = elem.a !== 0 && elem.b !== 0;
      const base = needsParens ? `(${s})` : s;
      return exp > 1 ? `${base}^${exp}` : base;
    });
    return prefix + parts.join('·');
  },
};
