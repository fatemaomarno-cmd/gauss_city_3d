/**
 * Phase 4: Gaussian Moat Explorer View
 * High-DPI 2D Canvas visualization of first-quadrant Gaussian primes up to R <= 1000,
 * powered by a Web Worker BFS from 1+i.
 */

export const MOAT_STEP_OPTIONS = [
  { label: '√2', kSq: 2, approx: 1.414 },
  { label: '2', kSq: 4, approx: 2.0 },
  { label: '√8', kSq: 8, approx: 2.828 },
  { label: '√10', kSq: 10, approx: 3.162 },
  { label: '√18', kSq: 18, approx: 4.243 },
  { label: '√20', kSq: 20, approx: 4.472 },
  { label: '√26', kSq: 26, approx: 5.099 },
];

export class GaussianMoatView {
  constructor(canvas, onResult, onStatus) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onResult = onResult || (() => {});
    this.onStatus = onStatus || (() => {});

    this.radius = 250;
    this.kSq = 8; // √8 default — shows a dramatic finite connected component!
    this.data = null;
    this.requestId = 0;

    // Camera pan/zoom in lattice coordinates
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this._dragging = false;
    this._lastPt = null;

    this.worker = new Worker(new URL('./moat-worker.js', import.meta.url), {
      type: 'module',
    });
    this.worker.onmessage = (e) => {
      const msg = e.data;
      if (msg.requestId !== this.requestId) return;
      this.data = msg;
      this.onStatus(false);
      this.onResult(msg);
      this.render();
    };

    this._bindEvents();
  }

  _bindEvents() {
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      this.zoom = Math.max(0.5, Math.min(24, this.zoom * factor));
      this.render();
    }, { passive: false });

    this.canvas.addEventListener('pointerdown', (e) => {
      this._dragging = true;
      this._lastPt = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointermove', (e) => {
      if (!this._dragging || !this._lastPt) return;
      this.panX += e.clientX - this._lastPt.x;
      this.panY += e.clientY - this._lastPt.y;
      this._lastPt = { x: e.clientX, y: e.clientY };
      this.render();
    });
    window.addEventListener('pointerup', () => {
      this._dragging = false;
      this._lastPt = null;
    });
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.render();
  }

  compute(radius = this.radius, kSq = this.kSq) {
    this.radius = radius;
    this.kSq = kSq;
    this.requestId++;
    this.onStatus(true);
    this.worker.postMessage({
      requestId: this.requestId,
      radius: this.radius,
      kSq: this.kSq,
    });
  }

  resetView() {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.render();
  }

  render() {
    const w = this.canvas.parentElement.clientWidth || window.innerWidth;
    const h = this.canvas.parentElement.clientHeight || window.innerHeight;
    const ctx = this.ctx;

    // Deep cyberpunk night background
    ctx.fillStyle = '#040610';
    ctx.fillRect(0, 0, w, h);

    if (!this.data) return;

    const pad = 54;
    const baseScale = (Math.min(w, h) - pad * 2) / this.data.radius;
    const scale = baseScale * this.zoom;

    const originX = pad + (w - pad * 2 - this.data.radius * baseScale) * 0.5 + this.panX;
    const originY = h - pad - (h - pad * 2 - this.data.radius * baseScale) * 0.5 + this.panY;

    const toScreenX = (a) => originX + a * scale;
    const toScreenY = (b) => originY - b * scale;

    // Concentric distance rings
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.1)';
    ctx.lineWidth = 1;
    const ringCount = 5;
    for (let i = 1; i <= ringCount; i++) {
      const rr = (this.data.radius * i) / ringCount;
      ctx.beginPath();
      ctx.arc(originX, originY, rr * scale, -Math.PI / 2, 0);
      ctx.stroke();

      ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.fillText(`R=${Math.round(rr)}`, originX + rr * scale - 18, originY + 15);
    }

    // Axes
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.28)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(originX + this.data.radius * scale + 12, originY);
    ctx.moveTo(originX, originY);
    ctx.lineTo(originX, originY - this.data.radius * scale - 12);
    ctx.stroke();

    // Draw all first-quadrant Gaussian primes
    const { allCoords, visited, totalPrimes, pathCoords } = this.data;
    const ptSize = Math.max(1.3, Math.min(4.8, scale * 0.52));

    // Unreachable primes (dim slate-blue)
    ctx.fillStyle = 'rgba(71, 102, 160, 0.42)';
    for (let i = 0; i < totalPrimes; i++) {
      if (visited[i]) continue;
      const sx = toScreenX(allCoords[i * 2]);
      const sy = toScreenY(allCoords[i * 2 + 1]);
      if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue;
      ctx.fillRect(sx - ptSize * 0.5, sy - ptSize * 0.5, ptSize, ptSize);
    }

    // Reachable primes (glowing electric cyan)
    ctx.fillStyle = '#00f5ff';
    const rSize = ptSize * 1.15;
    for (let i = 0; i < totalPrimes; i++) {
      if (!visited[i]) continue;
      const sx = toScreenX(allCoords[i * 2]);
      const sy = toScreenY(allCoords[i * 2 + 1]);
      if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue;
      ctx.fillRect(sx - rSize * 0.5, sy - rSize * 0.5, rSize, rSize);
    }

    // Draw shortest path from 1+i to farthest reachable prime
    if (pathCoords.length >= 4) {
      ctx.save();
      ctx.strokeStyle = '#ffbe0b';
      ctx.shadowColor = '#ff2a9d';
      ctx.shadowBlur = 12;
      ctx.lineWidth = Math.max(1.8, Math.min(3.5, scale * 0.35));
      ctx.beginPath();
      ctx.moveTo(toScreenX(pathCoords[0]), toScreenY(pathCoords[1]));
      for (let i = 2; i < pathCoords.length; i += 2) {
        ctx.lineTo(toScreenX(pathCoords[i]), toScreenY(pathCoords[i + 1]));
      }
      ctx.stroke();
      ctx.restore();
    }

    // Start marker (1+i)
    const sx0 = toScreenX(1);
    const sy0 = toScreenY(1);
    ctx.fillStyle = '#39ff14';
    ctx.beginPath();
    ctx.arc(sx0, sy0, 5, 0, Math.PI * 2);
    ctx.fill();

    // Farthest reachable prime marker
    if (this.data.farthest) {
      const fx = toScreenX(this.data.farthest.a);
      const fy = toScreenY(this.data.farthest.b);
      ctx.save();
      ctx.strokeStyle = '#ff2a9d';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#ff2a9d';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(fx, fy, 7.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffbe0b';
      ctx.beginPath();
      ctx.arc(fx, fy, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  dispose() {
    this.worker.terminate();
  }
}
