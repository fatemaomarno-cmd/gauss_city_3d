/**
 * Phase 6: Deterministic Miller Primality Test under GRH (Bach's Bound)
 * Supports arbitrary-precision BigInt integers up to ~40 digits.
 */

function modPow(base, exp, mod) {
  let result = 1n;
  let b = base % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    b = (b * b) % mod;
    e >>= 1n;
  }
  return result;
}

/**
 * Natural logarithm of a positive BigInt (accurate to ~15 digits).
 */
function bigIntLn(n) {
  const s = n.toString();
  const len = s.length;
  const head = Number(s.slice(0, Math.min(15, len)));
  return Math.log(head) + (len - Math.min(15, len)) * Math.LN10;
}

/**
 * Run Miller's primality test on BigInt n with all bases a <= min(n-1, floor(2 * (ln n)^2)).
 * Returns { n, isPrime, witness, bound, basesTried, steps (capped summary) }.
 */
export function runMillerTest(input) {
  let n;
  try {
    const cleaned = String(input).trim().replace(/[_\s,]/g, '');
    if (!/^\d+$/.test(cleaned)) {
      return { error: 'INVALID_INPUT' };
    }
    if (cleaned.length > 42) {
      return { error: 'TOO_LARGE' };
    }
    n = BigInt(cleaned);
  } catch {
    return { error: 'INVALID_INPUT' };
  }

  if (n < 2n) {
    return {
      n: n.toString(),
      isPrime: false,
      witness: null,
      bound: 0,
      basesTried: [],
      totalBasesTested: 0,
      note: 'n < 2',
    };
  }
  if (n === 2n || n === 3n) {
    return {
      n: n.toString(),
      isPrime: true,
      witness: null,
      bound: Number(n - 1n),
      basesTried: [],
      totalBasesTested: 0,
    };
  }
  if (n % 2n === 0n) {
    return {
      n: n.toString(),
      isPrime: false,
      witness: 2,
      bound: 2,
      basesTried: [{ a: 2, passed: false, reason: 'even' }],
      totalBasesTested: 1,
    };
  }

  // Factor n - 1 = 2^r * d with d odd
  let d = n - 1n;
  let r = 0;
  while ((d & 1n) === 0n) {
    d >>= 1n;
    r++;
  }

  const lnN = bigIntLn(n);
  const bachBound = Math.floor(2 * lnN * lnN);
  const maxBase = n - 1n < BigInt(bachBound) ? Number(n - 1n) : bachBound;

  const basesTried = [];
  let totalBasesTested = 0;

  for (let a = 2; a <= maxBase; a++) {
    const aBig = BigInt(a);
    totalBasesTested++;

    let x = modPow(aBig, d, n);
    let passed = x === 1n || x === n - 1n;

    if (!passed) {
      for (let j = 1; j < r; j++) {
        x = (x * x) % n;
        if (x === n - 1n) {
          passed = true;
          break;
        }
      }
    }

    // Store first 120 bases + any failing witness so UI stays snappy for 40-digit primes
    if (basesTried.length < 120 || !passed) {
      basesTried.push({ a, passed });
    }

    if (!passed) {
      return {
        n: n.toString(),
        isPrime: false,
        witness: a,
        bound: maxBase,
        basesTried,
        totalBasesTested,
      };
    }
  }

  return {
    n: n.toString(),
    isPrime: true,
    witness: null,
    bound: maxBase,
    basesTried,
    totalBasesTested,
  };
}
