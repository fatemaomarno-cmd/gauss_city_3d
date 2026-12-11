/**
 * Phase 6: Critical Strip Web Worker
 * Computes:
 * 1. 3D landscape of log|ζ_K(σ + it)| over 0 < σ < 1, 0 < t <= T
 * 2. Critical line |ζ_K(1/2 + it)| profile and refined zeros of ζ(s) and β(s)
 * 3. Prime ideal race π_K(x) vs Li(x) up to x = 10^6
 * 4. Chebyshev's bias race: primes p ≡ 3 (mod 4) vs p ≡ 1 (mod 4) up to 10^6
 */

import {
  zeta,
  beta,
  dedekindZetaQi,
  cAbs,
  findCriticalLineZeros,
} from './math/complex.js';

/**
 * Logarithmic integral Li(x) = ∫_2^x dt / ln(t) via composite Simpson's rule.
 */
export function Li(x) {
  if (x <= 2) return 0;
  const steps = 200;
  const h = (x - 2) / steps;
  let sum = 1 / Math.log(2) + 1 / Math.log(x);
  for (let i = 1; i < steps; i++) {
    const t = 2 + i * h;
    sum += (i % 2 === 0 ? 2 : 4) / Math.log(t);
  }
  return (sum * h) / 3;
}

/**
 * Compute exact π_K(x) and Chebyshev bias samples up to maxX (default 1,000,000).
 * π_K(x) counts prime ideals of Z[i] with norm <= x:
 * - (1+i) once with norm 2
 * - two ideals of norm p for each p ≡ 1 (mod 4), p <= x
 * - one ideal of norm p^2 for each p ≡ 3 (mod 4), p^2 <= x
 */
export function computePrimeIdealAndBias(maxX = 1000000) {
  const isComposite = new Uint8Array(maxX + 1);
  isComposite[0] = 1;
  isComposite[1] = 1;
  for (let p = 2; p * p <= maxX; p++) {
    if (!isComposite[p]) {
      for (let m = p * p; m <= maxX; m += p) {
        isComposite[m] = 1;
      }
    }
  }

  // Generate ~220 log/linear sample checkpoints up to maxX
  const checkpoints = [];
  const numSamples = 220;
  for (let i = 1; i <= numSamples; i++) {
    const u = i / numSamples;
    // Mix log and linear so both small x and large x up to 10^6 look crisp
    const x = Math.round(10 * Math.pow(maxX / 10, u));
    if (checkpoints.length === 0 || x > checkpoints[checkpoints.length - 1]) {
      checkpoints.push(x);
    }
  }
  if (checkpoints[checkpoints.length - 1] !== maxX) checkpoints.push(maxX);

  const raceData = [];
  const biasData = [];

  let piK = 0;
  let pi3 = 0; // inert p ≡ 3 (mod 4)
  let pi1 = 0; // split p ≡ 1 (mod 4)
  let nextCpIdx = 0;

  for (let n = 2; n <= maxX; n++) {
    if (!isComposite[n]) {
      if (n === 2) {
        piK += 1; // (1+i) has norm 2
      } else if (n % 4 === 1) {
        piK += 2; // two prime ideals of norm p
        pi1 += 1;
      } else {
        // n ≡ 3 (mod 4): contributes 1 to Chebyshev π_3(x), and ideal norm is p^2
        pi3 += 1;
      }
    }
    // Check if n is p^2 for a prime p ≡ 3 (mod 4)
    const root = Math.round(Math.sqrt(n));
    if (root * root === n && root >= 3 && root % 4 === 3 && !isComposite[root]) {
      piK += 1;
    }

    while (nextCpIdx < checkpoints.length && n === checkpoints[nextCpIdx]) {
      const liVal = Li(n);
      raceData.push({ x: n, piK, li: liVal });
      biasData.push({ x: n, pi3, pi1, diff: pi3 - pi1 });
      nextCpIdx++;
    }
  }

  return { raceData, biasData };
}

/**
 * Direct count of π_K(x) for verification checks.
 */
export function countPiKDirect(x) {
  const isComposite = new Uint8Array(x + 1);
  isComposite[0] = 1;
  isComposite[1] = 1;
  for (let p = 2; p * p <= x; p++) {
    if (!isComposite[p]) {
      for (let m = p * p; m <= x; m += p) isComposite[m] = 1;
    }
  }
  let count = 0;
  if (x >= 2) count += 1; // (1+i)
  for (let p = 3; p <= x; p += 2) {
    if (isComposite[p]) continue;
    if (p % 4 === 1) count += 2;
    else if (p * p <= x) count += 1;
  }
  return count;
}

/**
 * Compute the full Critical Strip surface + critical line + zeros up to tMax.
 */
export function computeCriticalStrip(tMax = 35, sigmaSteps = 34, tSteps = 140) {
  const T = Math.min(60, Math.max(10, tMax));
  const sMin = 0.06;
  const sMax = 0.94;
  const tMin = 0.5;

  // 1. 3D landscape grid: heights[ti * sigmaSteps + si] = clamped log|ζ_K(σ + it)|
  const heights = new Float32Array(sigmaSteps * tSteps);
  for (let ti = 0; ti < tSteps; ti++) {
    const t = tMin + (ti / (tSteps - 1)) * (T - tMin);
    for (let si = 0; si < sigmaSteps; si++) {
      const sigma = sMin + (si / (sigmaSteps - 1)) * (sMax - sMin);
      const val = cAbs(dedekindZetaQi(sigma, t));
      const logV = Math.log(Math.max(1e-4, val));
      // Clamp to [-4.5, 3.2] for clean terrain height
      heights[ti * sigmaSteps + si] = Math.max(-4.5, Math.min(3.2, logV));
    }
  }

  // 2. 2D critical line curve |ζ_K(1/2 + it)|
  const lineSamples = Math.min(600, Math.max(240, Math.round(T * 10)));
  const lineT = new Float32Array(lineSamples);
  const lineAbs = new Float32Array(lineSamples);
  for (let i = 0; i < lineSamples; i++) {
    const t = 0.2 + (i / (lineSamples - 1)) * (T - 0.2);
    lineT[i] = t;
    lineAbs[i] = cAbs(dedekindZetaQi(0.5, t));
  }

  // 3. Zeros of ζ(1/2 + it) and β(1/2 + it) separately
  const zetaZeros = findCriticalLineZeros((t) => cAbs(zeta(0.5, t)), T, 0.08, 1e-6);
  const betaZeros = findCriticalLineZeros((t) => cAbs(beta(0.5, t)), T, 0.08, 1e-6);

  return {
    tMax: T,
    tMin,
    sMin,
    sMax,
    sigmaSteps,
    tSteps,
    heights,
    lineT,
    lineAbs,
    zetaZeros,
    betaZeros,
  };
}

// Web Worker message handler
if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof window === 'undefined') {
  let cachedPrimeData = null;

  self.onmessage = (e) => {
    const { type, requestId, tMax } = e.data;
    if (type === 'strip') {
      const strip = computeCriticalStrip(tMax);
      self.postMessage(
        { type: 'strip', requestId, ...strip },
        [strip.heights.buffer, strip.lineT.buffer, strip.lineAbs.buffer]
      );
    } else if (type === 'primes') {
      if (!cachedPrimeData) {
        cachedPrimeData = computePrimeIdealAndBias(1000000);
      }
      self.postMessage({ type: 'primes', requestId, ...cachedPrimeData });
    }
  };
}
