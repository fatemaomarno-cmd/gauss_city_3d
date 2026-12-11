/**
 * Elementary number theory utilities used across all rings.
 */

const primeCache = new Map();

/**
 * Deterministic primality test for non-negative integers up to 2^53.
 * @param {number} n
 * @returns {boolean}
 */
export function isRationalPrime(n) {
  if (!Number.isInteger(n) || n < 2) return false;
  if (n === 2 || n === 3) return true;
  if (n % 2 === 0 || n % 3 === 0) return false;
  if (n < 100000 && primeCache.has(n)) return primeCache.get(n);

  let isP = true;
  for (let i = 5; i * i <= n; i += 6) {
    if (n % i === 0 || n % (i + 2) === 0) {
      isP = false;
      break;
    }
  }
  if (n < 100000) primeCache.set(n, isP);
  return isP;
}

/**
 * Prime factorization of a positive integer n >= 1.
 * Returns array of { p, k } sorted ascending by p.
 * @param {number} n
 * @returns {Array<{p: number, k: number}>}
 */
export function factorInteger(n) {
  const factors = [];
  let rem = Math.abs(Math.trunc(n));
  if (rem <= 1) return factors;

  let k = 0;
  while (rem % 2 === 0) {
    rem /= 2;
    k++;
  }
  if (k > 0) factors.push({ p: 2, k });

  for (let d = 3; d * d <= rem; d += 2) {
    if (rem % d === 0) {
      let count = 0;
      while (rem % d === 0) {
        rem /= d;
        count++;
      }
      factors.push({ p: d, k: count });
    }
  }
  if (rem > 1) {
    factors.push({ p: rem, k: 1 });
  }
  return factors;
}

/**
 * Greatest common divisor of two integers (always non-negative).
 */
export function gcdInt(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b !== 0) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

/**
 * Extended Euclidean algorithm for integers: returns { g, x, y } with g = a*x + b*y, g >= 0.
 */
export function extendedGcdInt(a, b) {
  let oldR = a, r = b;
  let oldS = 1, s = 0;
  let oldT = 0, t = 1;
  while (r !== 0) {
    const q = Math.trunc(oldR / r);
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
    [oldT, t] = [t, oldT - q * t];
  }
  if (oldR < 0) {
    return { g: -oldR, x: -oldS, y: -oldT };
  }
  return { g: oldR, x: oldS, y: oldT };
}

/**
 * All positive divisors of n, sorted ascending.
 */
export function divisors(n) {
  const small = [];
  const large = [];
  for (let d = 1; d * d <= n; d++) {
    if (n % d === 0) {
      small.push(d);
      if (d * d !== n) large.push(n / d);
    }
  }
  large.reverse();
  return small.concat(large);
}

/**
 * Express a prime p ≡ 1 (mod 4) as x^2 + y^2 with x > y > 0.
 */
export function sumOfTwoSquares(p) {
  for (let x = Math.floor(Math.sqrt(p)); x >= 1; x--) {
    const rem = p - x * x;
    if (rem <= 0) continue;
    const y = Math.round(Math.sqrt(rem));
    if (y * y === rem && x > y) {
      return { x, y };
    }
  }
  return null;
}

/**
 * Express a prime p ≡ 1 (mod 3) as a^2 - ab + b^2 with a > b > 0.
 */
export function eisensteinSplitPrime(p) {
  const limit = Math.ceil(Math.sqrt((4 * p) / 3)) + 2;
  for (let a = 1; a <= limit; a++) {
    for (let b = 1; b < a; b++) {
      if (a * a - a * b + b * b === p) {
        return { a, b };
      }
    }
  }
  return null;
}
