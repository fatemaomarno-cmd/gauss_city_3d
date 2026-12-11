/**
 * Phase 6: Critical Strip View — Dedekind Zeta Zeros & Riemann Hypothesis
 * - 3D glowing terrain of clamped log|ζ_K(σ + it)| with neon critical line & zero pillars
 * - 2D plot of |ζ_K(1/2 + it)| with ζ and β zeros in distinct colors
 * - Prime ideal race π_K(x) vs Li(x) up to 10^6 with ±c√x log x GRH band
 * - Chebyshev's bias chart (p ≡ 3 mod 4 vs p ≡ 1 mod 4)
 */

import { THREE, OrbitControls } from './three-cdn.js';

export class CriticalStripView {
  constructor(domRefs, callbacks = {}) {
    this.dom = domRefs;
    this.onZerosUpdated = callbacks.onZerosUpdated || (() => {});
    this.onStatus = callbacks.onStatus || (() => {});

    this.tMax = 35;
    this.bandC = 0.5;
    this.stripData = null;
    this.primeData = null;
    this.requestId = 0;
    this._paused = true;
    this._rafId = null;

    this.worker = new Worker(new URL('./zeta-worker.js', import.meta.url), {
      type: 'module',
    });
    this.worker.onmessage = (e) => {
      const msg = e.data;
      if (msg.type === 'strip') {
        if (msg.requestId !== this.requestId) return;
        this.stripData = msg;
        this.onStatus(false);
        this._buildTerrain(msg);
        this.renderCriticalLinePlot();
        this.onZerosUpdated(msg);
      } else if (msg.type === 'primes') {
        this.primeData = msg;
        this.renderPrimeRaceChart();
        this.renderChebyshevChart();
      }
    };

    this._init3D();
    this._animate();
  }

  _init3D() {
    const container = this.dom.landscapeContainer;
    const w = container.clientWidth || 640;
    const h = container.clientHeight || 360;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040712);
    this.scene.fog = new THREE.FogExp2(0x040712, 0.016);

    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 250);
    this.camera.position.set(16, 13, 18);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.target.set(0, 1.2, 0);

    this.scene.add(new THREE.AmbientLight(0x6b8cce, 1.15));
    const dl = new THREE.DirectionalLight(0xcce4ff, 1.3);
    dl.position.set(14, 24, 10);
    this.scene.add(dl);

    // Subtle ground grid
    const grid = new THREE.GridHelper(44, 44, 0x102848, 0x09162b);
    grid.position.y = -0.02;
    this.scene.add(grid);

    this.terrainGroup = new THREE.Group();
    this.scene.add(this.terrainGroup);
  }

  setPaused(paused) {
    this._paused = paused;
    if (!paused) {
      this.resize();
    }
  }

  resize() {
    const c = this.dom.landscapeContainer;
    const w = c.clientWidth || 640;
    const h = c.clientHeight || 340;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);

    this.renderCriticalLinePlot();
    this.renderPrimeRaceChart();
    this.renderChebyshevChart();
  }

  computeStrip(tMax = this.tMax) {
    this.tMax = tMax;
    this.requestId++;
    this.onStatus(true);
    this.worker.postMessage({ type: 'strip', requestId: this.requestId, tMax: this.tMax });
  }

  ensurePrimeData() {
    if (this.primeData) {
      this.renderPrimeRaceChart();
      this.renderChebyshevChart();
      return;
    }
    this.worker.postMessage({ type: 'primes', requestId: 0 });
  }

  setBandC(c) {
    this.bandC = c;
    this.renderPrimeRaceChart();
  }

  _clearTerrain() {
    while (this.terrainGroup.children.length > 0) {
      const ch = this.terrainGroup.children[0];
      this.terrainGroup.remove(ch);
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material) ch.material.dispose();
    }
  }

  _buildTerrain(data) {
    this._clearTerrain();

    const { sigmaSteps, tSteps, heights, sMin, sMax, tMin, tMax, zetaZeros, betaZeros } = data;
    const widthX = 11;  // σ in [0, 1] -> x in [-5.5, 5.5]
    const depthZ = 28;  // t in [tMin, tMax] -> z in [-14, 14]
    const minH = -4.5;
    const maxH = 3.2;

    const mapSigmaToX = (sigma) => (sigma - 0.5) * widthX;
    const mapTToZ = (t) => ((t - tMin) / (tMax - tMin) - 0.5) * depthZ;
    const mapValToY = (logV) => ((logV - minH) / (maxH - minH)) * 5.2;

    const geo = new THREE.BufferGeometry();
    const verts = new Float32Array(sigmaSteps * tSteps * 3);
    const cols = new Float32Array(sigmaSteps * tSteps * 3);
    const col = new THREE.Color();

    for (let ti = 0; ti < tSteps; ti++) {
      const t = tMin + (ti / (tSteps - 1)) * (tMax - tMin);
      const wz = mapTToZ(t);
      for (let si = 0; si < sigmaSteps; si++) {
        const sigma = sMin + (si / (sigmaSteps - 1)) * (sMax - sMin);
        const wx = mapSigmaToX(sigma);
        const idx = ti * sigmaSteps + si;
        const logV = heights[idx];
        const wy = mapValToY(logV);

        verts[idx * 3] = wx;
        verts[idx * 3 + 1] = wy;
        verts[idx * 3 + 2] = wz;

        // Height-based glowing terrain palette: deep zero wells -> midnight -> cyan -> gold peaks
        const normY = (logV - minH) / (maxH - minH);
        if (normY < 0.25) {
          col.setHex(0xff2a9d).lerp(new THREE.Color(0x162447), normY / 0.25);
        } else if (normY < 0.65) {
          col.setHex(0x162447).lerp(new THREE.Color(0x00d9ff), (normY - 0.25) / 0.4);
        } else {
          col.setHex(0x00d9ff).lerp(new THREE.Color(0xffbe0b), (normY - 0.65) / 0.35);
        }
        cols[idx * 3] = col.r;
        cols[idx * 3 + 1] = col.g;
        cols[idx * 3 + 2] = col.b;
      }
    }

    const indices = [];
    for (let ti = 0; ti < tSteps - 1; ti++) {
      for (let si = 0; si < sigmaSteps - 1; si++) {
        const a = ti * sigmaSteps + si;
        const b = a + 1;
        const c = a + sigmaSteps;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const surfMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.38,
      metalness: 0.35,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    this.terrainGroup.add(new THREE.Mesh(geo, surfMat));

    // Subtle wireframe overlay
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x38e8ff,
      wireframe: true,
      transparent: true,
      opacity: 0.14,
    });
    this.terrainGroup.add(new THREE.Mesh(geo, wireMat));

    // Critical line σ = 1/2 as a glowing neon avenue along the ground
    const aveGeo = new THREE.PlaneGeometry(0.32, depthZ + 1);
    const aveMat = new THREE.MeshBasicMaterial({
      color: 0x00f5ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    const avenue = new THREE.Mesh(aveGeo, aveMat);
    avenue.rotation.x = -Math.PI / 2;
    avenue.position.y = 0.04;
    this.terrainGroup.add(avenue);

    // Zero light pillars on σ = 1/2: cyan for ζ(s) zeros, gold-magenta for β(s) zeros
    const pillarGeo = new THREE.CylinderGeometry(0.06, 0.12, 6.4, 10, 1, true);
    const zetaMat = new THREE.MeshBasicMaterial({
      color: 0x00f5ff,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const betaMat = new THREE.MeshBasicMaterial({
      color: 0xffbe0b,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    for (const z of zetaZeros) {
      const m = new THREE.Mesh(pillarGeo, zetaMat);
      m.position.set(0, 3.2, mapTToZ(z.t));
      this.terrainGroup.add(m);
    }
    for (const b of betaZeros) {
      const m = new THREE.Mesh(pillarGeo, betaMat);
      m.position.set(0, 3.2, mapTToZ(b.t));
      this.terrainGroup.add(m);
    }
  }

  _prepCanvas(canvas) {
    const parent = canvas.parentElement;
    const w = parent.clientWidth || 420;
    const h = parent.clientHeight || 190;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  renderCriticalLinePlot() {
    if (!this.stripData || !this.dom.lineCanvas) return;
    const { ctx, w, h } = this._prepCanvas(this.dom.lineCanvas);
    const { lineT, lineAbs, tMax, zetaZeros, betaZeros } = this.stripData;

    ctx.fillStyle = '#050a18';
    ctx.fillRect(0, 0, w, h);

    const padL = 38, padR = 14, padT = 16, padB = 26;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    let maxY = 1;
    for (let i = 0; i < lineAbs.length; i++) {
      if (lineAbs[i] > maxY) maxY = lineAbs[i];
    }
    maxY = Math.min(maxY * 1.1, 14);

    const toX = (t) => padL + (t / tMax) * pw;
    const toY = (v) => padT + ph - (Math.min(v, maxY) / maxY) * ph;

    // Gridlines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const gy = padT + (ph * i) / 4;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + pw, gy);
      ctx.stroke();
    }

    // Curve |ζ_K(1/2 + it)|
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < lineT.length; i++) {
      const x = toX(lineT[i]);
      const y = toY(lineAbs[i]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Mark ζ zeros (cyan) and β zeros (gold)
    for (const z of zetaZeros) {
      const x = toX(z.t);
      ctx.fillStyle = '#00f5ff';
      ctx.beginPath();
      ctx.arc(x, toY(0), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const b of betaZeros) {
      const x = toX(b.t);
      ctx.fillStyle = '#ffbe0b';
      ctx.beginPath();
      ctx.arc(x, toY(0), 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Axis ticks
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText('0', padL - 14, padT + ph + 3);
    ctx.fillText(maxY.toFixed(1), 4, padT + 8);
    for (let t = 0; t <= tMax; t += 10) {
      ctx.fillText(String(t), toX(t) - 6, h - 8);
    }
  }

  renderPrimeRaceChart() {
    if (!this.primeData || !this.dom.raceCanvas) return;
    const { ctx, w, h } = this._prepCanvas(this.dom.raceCanvas);
    const data = this.primeData.raceData;

    ctx.fillStyle = '#050a18';
    ctx.fillRect(0, 0, w, h);

    const padL = 48, padR = 14, padT = 18, padB = 26;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    const maxX = data[data.length - 1].x;
    const c = this.bandC;

    // Plot error π_K(x) - Li(x) against ± c * √x * ln(x)
    let maxAbsY = 50;
    for (const d of data) {
      const err = Math.abs(d.piK - d.li);
      const band = c * Math.sqrt(d.x) * Math.log(d.x);
      if (err > maxAbsY) maxAbsY = err;
      if (band > maxAbsY) maxAbsY = band;
    }
    maxAbsY *= 1.08;

    const toX = (x) => padL + (x / maxX) * pw;
    const toY = (v) => padT + ph / 2 - (v / maxAbsY) * (ph / 2);

    // Zero baseline (Li(x))
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, toY(0));
    ctx.lineTo(padL + pw, toY(0));
    ctx.stroke();
    ctx.setLineDash([]);

    // Shaded GRH error band ± c * √x * ln(x)
    ctx.fillStyle = 'rgba(0, 245, 255, 0.13)';
    ctx.beginPath();
    for (let i = 0; i < data.length; i++) {
      const d = data[i];
      const b = c * Math.sqrt(d.x) * Math.log(d.x);
      const x = toX(d.x);
      const y = toY(b);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let i = data.length - 1; i >= 0; i--) {
      const d = data[i];
      const b = -c * Math.sqrt(d.x) * Math.log(d.x);
      ctx.lineTo(toX(d.x), toY(b));
    }
    ctx.closePath();
    ctx.fill();

    // Actual π_K(x) - Li(x) curve
    ctx.strokeStyle = '#ffbe0b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < data.length; i++) {
      const d = data[i];
      const x = toX(d.x);
      const y = toY(d.piK - d.li);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Labels
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText(`+${Math.round(maxAbsY)}`, 4, padT + 10);
    ctx.fillText('0', padL - 12, toY(0) + 3);
    ctx.fillText(`-${Math.round(maxAbsY)}`, 4, padT + ph);
    ctx.fillText('0', padL, h - 8);
    ctx.fillText('500k', toX(maxX / 2) - 14, h - 8);
    ctx.fillText('10⁶', toX(maxX) - 16, h - 8);
  }

  renderChebyshevChart() {
    if (!this.primeData || !this.dom.biasCanvas) return;
    const { ctx, w, h } = this._prepCanvas(this.dom.biasCanvas);
    const data = this.primeData.biasData;

    ctx.fillStyle = '#050a18';
    ctx.fillRect(0, 0, w, h);

    const padL = 44, padR = 14, padT = 18, padB = 26;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const maxX = data[data.length - 1].x;

    let minD = -10, maxD = 10;
    for (const d of data) {
      if (d.diff < minD) minD = d.diff;
      if (d.diff > maxD) maxD = d.diff;
    }
    const span = Math.max(Math.abs(minD), Math.abs(maxD)) * 1.15;

    const toX = (x) => padL + (x / maxX) * pw;
    const toY = (v) => padT + ph * 0.72 - (v / span) * (ph * 0.65);

    // Zero line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, toY(0));
    ctx.lineTo(padL + pw, toY(0));
    ctx.stroke();
    ctx.setLineDash([]);

    // Fill area under π_3(x) - π_1(x)
    ctx.fillStyle = 'rgba(255, 42, 157, 0.18)';
    ctx.beginPath();
    ctx.moveTo(toX(data[0].x), toY(0));
    for (const d of data) ctx.lineTo(toX(d.x), toY(d.diff));
    ctx.lineTo(toX(data[data.length - 1].x), toY(0));
    ctx.closePath();
    ctx.fill();

    // Curve π_3(x) - π_1(x)
    ctx.strokeStyle = '#ff3da6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < data.length; i++) {
      const x = toX(data[i].x);
      const y = toY(data[i].diff);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText(`+${Math.round(span)}`, 4, padT + 10);
    ctx.fillText('0', padL - 12, toY(0) + 3);
    ctx.fillText('π₃(x) − π₁(x) > 0 (inert leads)', padL + 8, padT + 12);
    ctx.fillText('10⁶', toX(maxX) - 16, h - 8);
  }

  _animate() {
    this._rafId = requestAnimationFrame(() => this._animate());
    if (this._paused) return;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this.worker.terminate();
    this.renderer.dispose();
  }
}
