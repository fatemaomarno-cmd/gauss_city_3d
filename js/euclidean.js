/**
 * Phase 5: Euclidean & Extended Euclidean Algorithm for Euclidean rings (Z[i], Z[ω]).
 */

export function runExtendedEuclidean(ring, alpha, beta) {
  if (!ring.isEuclidean || typeof ring.divMod !== 'function') {
    return { error: 'NOT_EUCLIDEAN' };
  }
  if (ring.isZero(alpha) && ring.isZero(beta)) {
    return { error: 'BOTH_ZERO' };
  }

  let r0 = { a: alpha.a, b: alpha.b };
  let r1 = { a: beta.a, b: beta.b };
  let s0 = { a: 1, b: 0 };
  let s1 = { a: 0, b: 0 };
  let t0 = { a: 0, b: 0 };
  let t1 = { a: 1, b: 0 };

  const steps = [];
  const MAX_STEPS = 200;

  while (!ring.isZero(r1) && steps.length < MAX_STEPS) {
    const { q, r } = ring.divMod(r0, r1);
    steps.push({
      dividend: { ...r0 },
      divisor: { ...r1 },
      quotient: { ...q },
      remainder: { ...r },
      normDivisor: ring.norm(r1),
      normRemainder: ring.norm(r),
    });

    const sNext = ring.sub(s0, ring.multiply(q, s1));
    const tNext = ring.sub(t0, ring.multiply(q, t1));

    r0 = r1;
    r1 = r;
    s0 = s1;
    s1 = sNext;
    t0 = t1;
    t1 = tNext;
  }

  return {
    alpha,
    beta,
    gcd: r0,
    x: s0,
    y: t0,
    steps,
  };
}
