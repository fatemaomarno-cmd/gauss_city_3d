/**
 * Phase 4: Gaussian Moat Explorer — Web Worker
 * Computes all first-quadrant Gaussian primes up to radius R (<= 1000)
 * and runs BFS from 1+i with step size k (k^2 in {2, 4, 8, 10, 18, 20, 26}).
 */

export function computeGaussianMoat(R, kSq) {
  const radius = Math.min(1000, Math.max(10, Math.floor(R)));
  const R2 = radius * radius;

  // Sieve of Eratosthenes up to R^2 (at most 1,000,000)
  const isComposite = new Uint8Array(R2 + 1);
  isComposite[0] = 1;
  isComposite[1] = 1;
  for (let p = 2; p * p <= R2; p++) {
    if (!isComposite[p]) {
      for (let m = p * p; m <= R2; m += p) {
        isComposite[m] = 1;
      }
    }
  }

  const stride = radius + 1;
  // Flat grid mapping (a, b) -> prime index (or -1 if not a Gaussian prime)
  const grid = new Int32Array(stride * stride).fill(-1);
  const primesA = [];
  const primesB = [];

  for (let a = 0; a <= radius; a++) {
    const a2 = a * a;
    const maxB = Math.floor(Math.sqrt(R2 - a2));
    for (let b = 0; b <= maxB; b++) {
      if (a === 0 && b === 0) continue;
      let isP = false;
      if (a === 0) {
        isP = b % 4 === 3 && !isComposite[b];
      } else if (b === 0) {
        isP = a % 4 === 3 && !isComposite[a];
      } else {
        isP = !isComposite[a2 + b * b];
      }
      if (isP) {
        const idx = primesA.length;
        primesA.push(a);
        primesB.push(b);
        grid[a * stride + b] = idx;
      }
    }
  }

  const totalPrimes = primesA.length;

  // Precompute integer step offsets (da, db) with 0 < da^2 + db^2 <= kSq
  const maxStep = Math.floor(Math.sqrt(kSq));
  const offsets = [];
  for (let da = -maxStep; da <= maxStep; da++) {
    for (let db = -maxStep; db <= maxStep; db++) {
      const d2 = da * da + db * db;
      if (d2 > 0 && d2 <= kSq) {
        offsets.push([da, db]);
      }
    }
  }

  // BFS from 1+i = (1, 1)
  const startIdx = grid[1 * stride + 1];
  const visited = new Uint8Array(totalPrimes);
  const parent = new Int32Array(totalPrimes).fill(-1);
  const queue = new Int32Array(totalPrimes);

  let qHead = 0;
  let qTail = 0;
  let farthestIdx = startIdx;
  let maxNorm = startIdx >= 0 ? 2 : 0;

  if (startIdx >= 0) {
    visited[startIdx] = 1;
    queue[qTail++] = startIdx;
  }

  while (qHead < qTail) {
    const curr = queue[qHead++];
    const ca = primesA[curr];
    const cb = primesB[curr];
    const norm = ca * ca + cb * cb;
    if (norm > maxNorm) {
      maxNorm = norm;
      farthestIdx = curr;
    }

    for (let i = 0; i < offsets.length; i++) {
      const na = ca + offsets[i][0];
      const nb = cb + offsets[i][1];
      if (na < 0 || nb < 0 || na > radius || nb > radius) continue;
      const nIdx = grid[na * stride + nb];
      if (nIdx >= 0 && !visited[nIdx]) {
        visited[nIdx] = 1;
        parent[nIdx] = curr;
        queue[qTail++] = nIdx;
      }
    }
  }

  // Reconstruct shortest path from 1+i to farthest reachable prime
  const path = [];
  let cur = farthestIdx;
  while (cur >= 0) {
    path.push(primesA[cur], primesB[cur]);
    cur = parent[cur];
  }
  // Reverse pairs
  const pathCoords = new Int32Array(path.length);
  for (let i = 0; i < path.length; i += 2) {
    const rev = path.length - 2 - i;
    pathCoords[i] = path[rev];
    pathCoords[i + 1] = path[rev + 1];
  }

  // Pack primes as Int32Array [a0, b0, a1, b1, ...] for fast transfer
  const allCoords = new Int32Array(totalPrimes * 2);
  for (let i = 0; i < totalPrimes; i++) {
    allCoords[i * 2] = primesA[i];
    allCoords[i * 2 + 1] = primesB[i];
  }

  return {
    radius,
    kSq,
    totalPrimes,
    reachableCount: qTail,
    farthest: farthestIdx >= 0 ? { a: primesA[farthestIdx], b: primesB[farthestIdx] } : null,
    maxDistance: Math.sqrt(maxNorm),
    allCoords,
    visited,
    pathCoords,
  };
}

// Worker message listener (only active when running in a Worker context)
if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof window === 'undefined') {
  self.onmessage = (e) => {
    const { radius, kSq, requestId } = e.data;
    const result = computeGaussianMoat(radius, kSq);
    self.postMessage(
      { requestId, ...result },
      [result.allCoords.buffer, result.visited.buffer, result.pathCoords.buffer]
    );
  };
}
