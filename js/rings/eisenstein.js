/**
 * Eisenstein Integers Z[ω] = { a + b*ω : a, b ∈ Z }, ω = e^(2πi/3), ω^2 = -1 - ω.
 * Implements the shared Ring interface.
 */

import { isRationalPrime, factorInteger, eisensteinSplitPrime } from '../math/number-theory.js';

const UNITS = [
  { a: 1, b: 0 },
  { a: -1, b: 0 },
  { a: 0, b: 1 },
  { a: 0, b: -1 },
  { a: 1, b: 1 },   // -ω^2
  { a: -1, b: -1 }, // ω^2
];

const SQRT3_HALF = Math.sqrt(3) / 2;

export const EisensteinRing = {
  id: 'eisenstein',
  symbol: 'ℤ[ω]',
  nameKey: 'ring_eisenstein',
  isUFD: true,
  isEuclidean: true,
  supportsQuotient: false,
  supportsMoat: false,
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
    return z.a * z.a - z.a * z.b + z.b * z.b;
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

  /**
   * (a + bω)(c + dω) = (ac - bd) + (ad + bc - bd)ω
   */
  multiply(x, y) {
    return {
      a: x.a * y.a - x.b * y.b,
      b: x.a * y.b + x.b * y.a - x.b * y.b,
    };
  },

  /**
   * Exact division x / y in Z[ω], or null if y does not divide x.
   * Conjugate of c + dω is (c - d) - dω.
   * x * conj(y) = (ac - ad + bd) + (bc - ad)ω.
   */
  exactDivide(x, y) {
    const ny = this.norm(y);
    if (ny === 0) return null;
    const ra = x.a * y.a - x.a * y.b + x.b * y.b;
    const rb = x.b * y.a - x.a * y.b;
    if (ra % ny !== 0 || rb % ny !== 0) return null;
    return { a: ra / ny, b: rb / ny };
  },

  /**
   * Euclidean division: nearest quotient q = round(x / y), r = x - q*y with N(r) < N(y).
   */
  divMod(x, y) {
    const ny = this.norm(y);
    const qa = Math.round((x.a * y.a - x.a * y.b + x.b * y.b) / ny);
    const qb = Math.round((x.b * y.a - x.a * y.b) / ny);
    const q = { a: qa, b: qb };
    const r = this.sub(x, this.multiply(q, y));
    return { q, r };
  },

  /**
   * Unique associate in the 60-degree fundamental sector: a > b >= 0.
   */
  canonicalAssociate(z) {
    if (this.isZero(z)) return { a: 0, b: 0 };
    for (const u of UNITS) {
      const m = this.multiply(z, u);
      if (m.a > m.b && m.b >= 0) return m;
    }
    return z;
  },

  isCanonicalPrincipalRep(z) {
    return z.a > z.b && z.b >= 0;
  },

  associates(z) {
    if (this.isZero(z)) return [{ a: 0, b: 0 }];
    return UNITS.map((u) => this.multiply(z, u));
  },

  /**
   * Eisenstein prime iff:
   * - N(z) is a rational prime (3 or p ≡ 1 mod 3), OR
   * - z is an associate of a rational prime p ≡ 2 (mod 3).
   */
  isPrime(z) {
    const { a, b } = z;
    if (a === 0 && b === 0) return false;
    const n = this.norm(z);
    if (n === 1) return false;
    if (isRationalPrime(n)) return true;
    // Inert primes: associates of p ≡ 2 (mod 3) have (b===0), (a===0), or (a===b)
    if (b === 0) {
      const p = Math.abs(a);
      return p % 3 === 2 && isRationalPrime(p);
    }
    if (a === 0) {
      const p = Math.abs(b);
      return p % 3 === 2 && isRationalPrime(p);
    }
    if (a === b) {
      const p = Math.abs(a);
      return p % 3 === 2 && isRationalPrime(p);
    }
    return false;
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
    if (n === 3) return 'ramified';
    if (isRationalPrime(n)) return 'split';
    return 'inert';
  },

  /**
   * Ω(z) from norm: p = 3 -> k, p ≡ 1 (mod 3) -> k, p ≡ 2 (mod 3) -> k/2.
   */
  omega(z) {
    const n = this.norm(z);
    if (n <= 1) return 0;
    const facs = factorInteger(n);
    let total = 0;
    for (const { p, k } of facs) {
      if (p === 3 || p % 3 === 1) {
        total += k;
      } else {
        total += k / 2;
      }
    }
    return total;
  },

  /**
   * Full prime factorization in Z[ω].
   */
  factorize(z) {
    const n = this.norm(z);
    if (n === 0) return { unit: { a: 0, b: 0 }, factors: [], isUnique: true, allFactorizations: [] };
    if (n === 1) return { unit: { a: z.a, b: z.b }, factors: [], isUnique: true, allFactorizations: [] };

    let rem = { a: z.a, b: z.b };
    const intFacs = factorInteger(n);
    const factors = [];

    for (const { p } of intFacs) {
      if (p === 3) {
        const pi = { a: 1, b: -1 }; // 1 - ω
        let exp = 0;
        let q;
        while ((q = this.exactDivide(rem, pi)) !== null) {
          rem = q;
          exp++;
        }
        if (exp > 0) factors.push({ elem: pi, exp });
      } else if (p % 3 === 2) {
        const pi = { a: p, b: 0 };
        let exp = 0;
        let q;
        while ((q = this.exactDivide(rem, pi)) !== null) {
          rem = q;
          exp++;
        }
        if (exp > 0) factors.push({ elem: pi, exp });
      } else {
        // p ≡ 1 (mod 3): splits as (a + bω) and its conjugate ((a-b) - bω)
        const pair = eisensteinSplitPrime(p);
        const pi1 = { a: pair.a, b: pair.b };
        const pi2 = { a: pair.a - pair.b, b: -pair.b };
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
   * Hexagonal layout: position = a*(1, 0) + b*(-1/2, √3/2)
   */
  layoutPosition(z) {
    return {
      x: z.a - 0.5 * z.b,
      z: -(z.b * SQRT3_HALF),
    };
  },

  format(z) {
    const { a, b } = z;
    if (a === 0 && b === 0) return '0';
    if (b === 0) return `${a}`;
    if (a === 0) {
      if (b === 1) return 'ω';
      if (b === -1) return '-ω';
      return `${b}ω`;
    }
    const sign = b > 0 ? ' + ' : ' - ';
    const absB = Math.abs(b);
    const imag = absB === 1 ? 'ω' : `${absB}ω`;
    return `${a}${sign}${imag}`;
  },

  formatCompact(z) {
    const { a, b } = z;
    if (a === 0 && b === 0) return '0';
    if (b === 0) return `${a}`;
    if (a === 0) {
      if (b === 1) return 'ω';
      if (b === -1) return '-ω';
      return `${b}ω`;
    }
    const sign = b > 0 ? '+' : '-';
    const absB = Math.abs(b);
    const imag = absB === 1 ? 'ω' : `${absB}ω`;
    return `${a}${sign}${imag}`;
  },

  formatUnitSymbol(u) {
    if (u.a === 1 && u.b === 0) return '';
    if (u.a === -1 && u.b === 0) return '-';
    if (u.a === 0 && u.b === 1) return 'ω·';
    if (u.a === 0 && u.b === -1) return '(-ω)·';
    if (u.a === 1 && u.b === 1) return '(-ω²)·';
    if (u.a === -1 && u.b === -1) return 'ω²·';
    return `(${this.formatCompact(u)})·`;
  },

  formatFactorization(facResult) {
    const { unit, factors } = facResult;
    if (factors.length === 0) return this.format(unit);
    const prefix = this.formatUnitSymbol(unit);
    const parts = factors.map(({ elem, exp }) => {
      const s = this.formatCompact(elem);
      const needsParens = elem.a !== 0 && elem.b !== 0;
      const base = needsParens ? `(${s})` : s;
      return exp > 1 ? `${base}^${exp}` : base;
    });
    return prefix + parts.join('·');
  },
};
