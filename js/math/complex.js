/**
 * Pure JS Complex Arithmetic + Borwein-Accelerated Dedekind Zeta Evaluator
 * for Q(i): ζ_K(s) = ζ(s) · β(s), where β(s) = L(s, χ_4).
 */

export function cAdd(a, b) {
  return [a[0] + b[0], a[1] + b[1]];
}

export function cSub(a, b) {
  return [a[0] - b[0], a[1] - b[1]];
}

export function cMul(a, b) {
  return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
}

export function cDiv(a, b) {
  const denom = b[0] * b[0] + b[1] * b[1];
  return [
    (a[0] * b[0] + a[1] * b[1]) / denom,
    (a[1] * b[0] - a[0] * b[1]) / denom,
  ];
}

export function cAbs(a) {
  return Math.hypot(a[0], a[1]);
}

/**
 * Compute base^(-s) = exp(-s * ln(base)) for real base > 0 and complex s = [re, im].
 */
export function realPowNegComplex(base, re, im) {
  const lnB = Math.log(base);
  const mag = Math.exp(-re * lnB);
  const angle = -im * lnB;
  return [mag * Math.cos(angle), mag * Math.sin(angle)];
}

// Cache normalized Borwein weights w_k = (d_n - d_k) / d_n for each n
const borweinCache = new Map();

function getBorweinWeights(n) {
  let weights = borweinCache.get(n);
  if (weights) return weights;

  // c_k = n * (n+k-1)! * 4^k / ((n-k)! * (2k)!)
  // Recurrence: c_0 = 1, c_{k+1} = c_k * 2*(n-k)*(n+k) / ((2k+1)*(k+1))
  const d = new Float64Array(n + 1);
  let c = 1.0;
  d[0] = 1.0;
  for (let k = 0; k < n; k++) {
    c = (c * 2.0 * (n - k) * (n + k)) / ((2 * k + 1) * (k + 1));
    d[k + 1] = d[k] + c;
  }
  const dn = d[n];
  weights = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    weights[k] = (dn - d[k]) / dn;
  }
  borweinCache.set(n, weights);
  return weights;
}

/**
 * Adaptive Borwein term count based on |Im(s)|.
 * Accurate to < 1e-10 across 0 < Re(s) < 1 and 0 <= |Im(s)| <= 60.
 */
export function adaptiveTerms(im) {
  const absT = Math.abs(im);
  return Math.min(115, Math.max(24, Math.ceil(1.35 * absT + 24)));
}

/**
 * Dirichlet eta function η(s) = Σ_{k>=0} (-1)^k / (k+1)^s via Borwein acceleration.
 */
export function eta(re, im) {
  const n = adaptiveTerms(im);
  const w = getBorweinWeights(n);
  let sumRe = 0;
  let sumIm = 0;
  for (let k = 0; k < n; k++) {
    const sign = (k & 1) === 0 ? 1 : -1;
    const wk = sign * w[k];
    const m = k + 1;
    const lnM = Math.log(m);
    const mag = Math.exp(-re * lnM);
    const ang = -im * lnM;
    sumRe += wk * mag * Math.cos(ang);
    sumIm += wk * mag * Math.sin(ang);
  }
  return [sumRe, sumIm];
}

/**
 * Riemann zeta function ζ(s) = η(s) / (1 - 2^(1-s)).
 */
export function zeta(re, im) {
  const e = eta(re, im);
  // 2^(1-s) = exp((1-re)*ln2) * (cos(-im*ln2) + i sin(-im*ln2))
  const ln2 = Math.LN2;
  const mag = Math.exp((1 - re) * ln2);
  const ang = -im * ln2;
  const denom = [1 - mag * Math.cos(ang), -mag * Math.sin(ang)];
  return cDiv(e, denom);
}

/**
 * Dirichlet beta function β(s) = L(s, χ_4) = Σ_{k>=0} (-1)^k / (2k+1)^s via Borwein acceleration.
 */
export function beta(re, im) {
  const n = adaptiveTerms(im);
  const w = getBorweinWeights(n);
  let sumRe = 0;
  let sumIm = 0;
  for (let k = 0; k < n; k++) {
    const sign = (k & 1) === 0 ? 1 : -1;
    const wk = sign * w[k];
    const m = 2 * k + 1;
    const lnM = Math.log(m);
    const mag = Math.exp(-re * lnM);
    const ang = -im * lnM;
    sumRe += wk * mag * Math.cos(ang);
    sumIm += wk * mag * Math.sin(ang);
  }
  return [sumRe, sumIm];
}

/**
 * Dedekind zeta function of Q(i): ζ_K(s) = ζ(s) · β(s).
 */
export function dedekindZetaQi(re, im) {
  return cMul(zeta(re, im), beta(re, im));
}

/**
 * Golden-section search to minimize f(t) on [a, b].
 */
export function goldenSectionMin(fn, a, b, tol = 1e-9) {
  const phi = (Math.sqrt(5) - 1) / 2;
  let x1 = b - phi * (b - a);
  let x2 = a + phi * (b - a);
  let f1 = fn(x1);
  let f2 = fn(x2);

  for (let iter = 0; iter < 65 && b - a > tol; iter++) {
    if (f1 < f2) {
      b = x2;
      x2 = x1;
      f2 = f1;
      x1 = b - phi * (b - a);
      f1 = fn(x1);
    } else {
      a = x1;
      x1 = x2;
      f1 = f2;
      x2 = a + phi * (b - a);
      f2 = fn(x2);
    }
  }
  const tMin = (a + b) / 2;
  return { t: tMin, val: fn(tMin) };
}

/**
 * Scan Re(s) = 1/2 for 0 < t <= T to locate zeros of fn(t) = |f(1/2 + it)|.
 */
export function findCriticalLineZeros(absFn, tMax, step = 0.08, acceptTol = 1e-6) {
  const zeros = [];
  const tStart = 0.2;
  let prevT = tStart;
  let prevV = absFn(prevT);
  let currT = tStart + step;
  let currV = absFn(currT);

  for (let nextT = currT + step; nextT <= tMax + step; nextT += step) {
    const nextV = absFn(nextT);
    if (currV < prevV && currV < nextV && currT <= tMax) {
      const refined = goldenSectionMin(absFn, prevT, nextT, 1e-9);
      if (refined.val < acceptTol && refined.t <= tMax) {
        if (zeros.length === 0 || Math.abs(refined.t - zeros[zeros.length - 1].t) > 0.05) {
          zeros.push(refined);
        }
      }
    }
    prevT = currT;
    prevV = currV;
    currT = nextT;
    currV = nextV;
  }
  return zeros;
}
