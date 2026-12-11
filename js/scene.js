/**
 * Gauss City 3D — Three.js Cyberpunk Night City Renderer
 * Covers:
 * - Phase 1: InstancedMesh towers, starfield, fog, UnrealBloomPass, norm heatmap,
 *            prime type colors, zeta-linked intensity, ideal sublattice lines, associates highlight
 * - Phase 2: Plug-in Ring layouts (square, hexagonal, rectangular) & pulsing red non-UFD layer
 * - Phase 3: Animated Quotient Ring folding + 3D force-directed Zero-Divisor Graph Γ(Z[i]/(z))
 * - Phase 5: Animated Euclidean Algorithm light beams & remainder highlights
 */

import {
  THREE,
  OrbitControls,
  EffectComposer,
  RenderPass,
  UnrealBloomPass,
  OutputPass,
} from './three-cdn.js';

const COLORS = {
  bg: 0x040610,
  ramified: new THREE.Color(0xffbe0b),       // Gold
  split: new THREE.Color(0x00f5ff),          // Cyan
  inert: new THREE.Color(0xff2a9d),          // Magenta
  primeUniform: new THREE.Color(0x00e5ff),   // Unified prime cyan
  irredNotPrime: new THREE.Color(0xff6b2b),  // Warm neon orange-amber
  unit: new THREE.Color(0xd8b4fe),           // Electric lavender-white
  compositeLow: new THREE.Color(0x162447),   // Deep cyberpunk navy
  compositeMid: new THREE.Color(0x1f3a68),   // Steel blue
  nonUfdPulse: new THREE.Color(0xff1744),    // Crimson pulse
  idealHighlight: new THREE.Color(0x39ff14), // Neon matrix green
  assocHighlight: new THREE.Color(0xffe600), // Bright electric gold
  gcdAlpha: new THREE.Color(0x00f5ff),
  gcdBeta: new THREE.Color(0xff2a9d),
  gcdRem: new THREE.Color(0xffbe0b),
  gcdFinal: new THREE.Color(0x39ff14),
  quotientZero: new THREE.Color(0xffffff),
  quotientUnit: new THREE.Color(0x00f5ff),
  quotientZD: new THREE.Color(0xff2a9d),
};

export class GaussCityScene {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.onSelectElement = callbacks.onSelectElement || (() => {});
    this.onHoverElement = callbacks.onHoverElement || (() => {});

    this.ring = null;
    this.N = 15;
    this.s = 1.5;
    this.layers = {
      primesGlow: true,
      primeTypes: true,
      heatmap: true,
      idealMode: false,
      associates: true,
      nonUfd: true,
    };

    this.mode = 'city'; // 'city' | 'quotient' | 'gcd'
    this.elements = [];
    this.elemIndexByKey = new Map();
    this.elemMeta = []; // precomputed { norm, omega, pType, isPrime, isIrred, isNonUfd, pos }
    this.selectedElement = null;

    // Quotient mode state
    this.quotientData = null;
    this.quotientFoldT = 0; // 0 = city, 1 = folded
    this.quotientTargetPositions = null;
    this.quotientGroup = new THREE.Group();
    this.zdNodes = [];
    this.zdEdges = [];
    this.zdNodeMeshes = [];
    this.zdEdgeLine = null;

    // GCD mode state
    this.gcdGroup = new THREE.Group();
    this.gcdAnim = null;

    // Overlay groups
    this.idealGroup = new THREE.Group();
    this.assocGroup = new THREE.Group();
    this.selectionMarker = null;

    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._pointerDownPos = null;
    this._clock = new THREE.Clock();
    this._rafId = null;
    this._paused = false;

    this._initThree();
    this._initEnvironment();
    this._bindEvents();
    this._animate();
  }

  _initThree() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COLORS.bg);
    this.scene.fog = new THREE.FogExp2(COLORS.bg, 0.0115);

    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 500);
    this.camera.position.set(17, 11.5, 19);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.container.appendChild(this.renderer.domElement);

    // Post-processing bloom
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      0.56, // strength
      0.38, // radius
      0.34  // threshold
    );
    this.outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);

    // OrbitControls (desktop + mobile touch)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 140;
    this.controls.target.set(0, 0.8, 0);
  }

  _initEnvironment() {
    // Lights
    const ambient = new THREE.AmbientLight(0x3a4a7a, 1.3);
    this.scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0x9ec5ff, 1.1);
    dirLight.position.set(20, 40, 20);
    this.scene.add(dirLight);

    const rimCyan = new THREE.PointLight(0x00f5ff, 2.2, 80);
    rimCyan.position.set(-22, 14, -22);
    this.scene.add(rimCyan);

    const rimMagenta = new THREE.PointLight(0xff2a9d, 2.0, 80);
    rimMagenta.position.set(22, 12, 22);
    this.scene.add(rimMagenta);

    // Starfield
    const starCount = 1800;
    const starPos = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0x9be7ff),
      new THREE.Color(0xffb3e6),
      new THREE.Color(0xffe699),
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 110 + Math.random() * 140;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.85 + 0.05); // mostly upper hemisphere
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) + 8;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const c = palette[i % palette.length];
      starColors[i * 3] = c.r;
      starColors[i * 3 + 1] = c.g;
      starColors[i * 3 + 2] = c.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.75,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.starfield = new THREE.Points(starGeo, starMat);
    this.scene.add(this.starfield);

    // Ground plane (base dark asphalt)
    const groundGeo = new THREE.PlaneGeometry(320, 320);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x050814,
      roughness: 0.85,
      metalness: 0.35,
    });
    this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = -0.04;
    this.scene.add(this.groundMesh);

    // Norm Heatmap plane (dynamic texture updated per ring & N)
    this.heatmapCanvas = document.createElement('canvas');
    this.heatmapCanvas.width = 512;
    this.heatmapCanvas.height = 512;
    this.heatmapTexture = new THREE.CanvasTexture(this.heatmapCanvas);
    const heatGeo = new THREE.PlaneGeometry(1, 1);
    const heatMat = new THREE.MeshBasicMaterial({
      map: this.heatmapTexture,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.heatmapMesh = new THREE.Mesh(heatGeo, heatMat);
    this.heatmapMesh.rotation.x = -Math.PI / 2;
    this.heatmapMesh.position.y = -0.015;
    this.scene.add(this.heatmapMesh);

    // Subtle origin beacon (0)
    const originGeo = new THREE.RingGeometry(0.18, 0.34, 32);
    const originMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
    });
    this.originRing = new THREE.Mesh(originGeo, originMat);
    this.originRing.rotation.x = -Math.PI / 2;
    this.originRing.position.y = 0.02;
    this.scene.add(this.originRing);

    // Selection ring marker
    const selGeo = new THREE.RingGeometry(0.42, 0.56, 32);
    const selMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
    });
    this.selectionMarker = new THREE.Mesh(selGeo, selMat);
    this.selectionMarker.rotation.x = -Math.PI / 2;
    this.selectionMarker.position.y = 0.06;
    this.selectionMarker.visible = false;
    this.scene.add(this.selectionMarker);

    // Overlay groups
    this.scene.add(this.idealGroup);
    this.scene.add(this.assocGroup);
    this.scene.add(this.quotientGroup);
    this.scene.add(this.gcdGroup);
  }

  _bindEvents() {
    this._onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
    };
    window.addEventListener('resize', this._onResize);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      this._pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    dom.addEventListener('pointerup', (e) => {
      if (!this._pointerDownPos) return;
      const dx = e.clientX - this._pointerDownPos.x;
      const dy = e.clientY - this._pointerDownPos.y;
      this._pointerDownPos = null;
      if (dx * dx + dy * dy > 36) return; // dragged to orbit

      this._pickAt(e.clientX, e.clientY);
    });
  }

  _pickAt(clientX, clientY) {
    if (!this.buildingMesh || this.mode === 'quotient') return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this._pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this._raycaster.setFromCamera(this._pointer, this.camera);
    const hits = this._raycaster.intersectObject(this.buildingMesh, false);
    if (hits.length > 0 && hits[0].instanceId !== undefined) {
      const idx = hits[0].instanceId;
      const elem = this.elements[idx];
      if (elem) {
        this.selectElement(elem);
        this.onSelectElement(elem);
      }
    }
  }

  setPaused(paused) {
    this._paused = paused;
  }

  /**
   * Rebuild the city for a given ring and grid radius N.
   */
  rebuildCity(ring, N, s, layers) {
    this.ring = ring;
    this.N = N;
    this.s = s;
    if (layers) this.layers = { ...this.layers, ...layers };

    this.exitQuotientMode(true);
    this.clearGcdAnimation();

    this.elements = ring.elements(N);
    this.elemIndexByKey.clear();
    this.elemMeta = new Array(this.elements.length);

    let maxCoord = 1;
    for (let i = 0; i < this.elements.length; i++) {
      const z = this.elements[i];
      this.elemIndexByKey.set(ring.key(z), i);
      const norm = ring.norm(z);
      const omega = ring.omega(z);
      const pType = ring.primeType(z);
      const isPrime = ring.isPrime(z);
      const isIrred = ring.isIrreducible(z);
      const isNonUfd = !ring.isUFD && ring.hasNonUniqueFactorization(z);
      const pos = ring.layoutPosition(z);
      maxCoord = Math.max(maxCoord, Math.abs(pos.x), Math.abs(pos.z));

      this.elemMeta[i] = { norm, omega, pType, isPrime, isIrred, isNonUfd, pos };
    }

    // Dispose old meshes
    if (this.buildingMesh) {
      this.scene.remove(this.buildingMesh);
      this.buildingMesh.geometry.dispose();
      this.buildingMesh.material.dispose();
    }
    if (this.capMesh) {
      this.scene.remove(this.capMesh);
      this.capMesh.geometry.dispose();
      this.capMesh.material.dispose();
    }
    if (this.gridHelper) {
      this.scene.remove(this.gridHelper);
      this.gridHelper.geometry.dispose();
      this.gridHelper.material.dispose();
    }

    // Subtle cyberpunk street grid
    const gridSize = Math.ceil(maxCoord * 2 + 4);
    this.gridHelper = new THREE.GridHelper(gridSize, Math.min(gridSize, 80), 0x0e2a47, 0x091628);
    this.gridHelper.position.y = -0.005;
    this.scene.add(this.gridHelper);

    // Building InstancedMesh
    const count = this.elements.length;
    const width = ring.id === 'eisenstein' ? 0.54 : 0.62;
    const buildingGeo =
      ring.id === 'eisenstein'
        ? new THREE.CylinderGeometry(width * 0.56, width * 0.56, 1, 6)
        : new THREE.BoxGeometry(width, 1, width);

    const buildingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.55,
    });
    this.buildingMesh = new THREE.InstancedMesh(buildingGeo, buildingMat, count);
    this.buildingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.buildingMesh);

    // Rooftop neon cap InstancedMesh (drives selective UnrealBloomPass glow!)
    const capGeo =
      ring.id === 'eisenstein'
        ? new THREE.CylinderGeometry(width * 0.58, width * 0.58, 0.12, 6)
        : new THREE.BoxGeometry(width * 1.03, 0.12, width * 1.03);
    const capMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    this.capMesh = new THREE.InstancedMesh(capGeo, capMat, count);
    this.capMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.capMesh);

    this._updateHeatmap(maxCoord);
    this.updateCityVisuals();

    // Re-apply selection if still in grid
    if (this.selectedElement && this.elemIndexByKey.has(ring.key(this.selectedElement))) {
      this.selectElement(this.selectedElement);
    } else {
      this.selectedElement = null;
      this.selectionMarker.visible = false;
      this._clearGroup(this.idealGroup);
      this._clearGroup(this.assocGroup);
    }
  }

  _updateHeatmap(maxCoord) {
    const size = 512;
    const ctx = this.heatmapCanvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const span = maxCoord + 1.5;

    // Max norm in view for log scaling
    const maxNorm = Math.max(4, this.ring.norm({ a: this.N, b: this.N }));
    const logMax = Math.log(maxNorm + 1);

    for (let py = 0; py < size; py++) {
      const wz = ((py / (size - 1)) * 2 - 1) * span;
      for (let px = 0; px < size; px++) {
        const wx = ((px / (size - 1)) * 2 - 1) * span;
        // Approximate continuous norm at (wx, wz)
        let normVal;
        if (this.ring.id === 'sqrt5') {
          const bApprox = -wz / (Math.sqrt(5) * 0.6);
          normVal = wx * wx + 5 * bApprox * bApprox;
        } else {
          // Both Z[i] and Z[ω] have Euclidean radius^2 = norm!
          normVal = wx * wx + wz * wz;
        }
        const t = Math.min(1, Math.log(normVal + 1) / logMax);

        // Cyberpunk thermal gradient: bright cyan-gold core -> magenta -> deep violet -> obsidian
        let r, g, b, a;
        if (t < 0.35) {
          const u = t / 0.35;
          r = Math.round(0 + u * 180);
          g = Math.round(230 - u * 170);
          b = Math.round(255 - u * 35);
          a = Math.round(145 - u * 25);
        } else if (t < 0.72) {
          const u = (t - 0.35) / 0.37;
          r = Math.round(180 - u * 130);
          g = Math.round(60 - u * 45);
          b = Math.round(220 - u * 120);
          a = Math.round(120 - u * 55);
        } else {
          const u = (t - 0.72) / 0.28;
          r = Math.round(50 * (1 - u));
          g = Math.round(15 * (1 - u));
          b = Math.round(100 * (1 - u));
          a = Math.round(65 * (1 - u));
        }

        const idx = (py * size + px) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = a;
      }
    }
    ctx.putImageData(img, 0, 0);
    this.heatmapTexture.needsUpdate = true;

    const planeSize = span * 2;
    this.heatmapMesh.scale.set(planeSize, planeSize, 1);
    this.heatmapMesh.visible = this.layers.heatmap && this.mode !== 'quotient';
  }

  /**
   * Compute live Dedekind zeta partial sum over one representative per principal ideal in the visible grid.
   */
  computeZetaPartialSum() {
    if (!this.ring) return { sum: 0, count: 0 };
    const seen = new Set();
    let sum = 0;
    for (let i = 0; i < this.elements.length; i++) {
      const z = this.elements[i];
      const rep = this.ring.canonicalAssociate(z);
      const k = this.ring.key(rep);
      if (seen.has(k)) continue;
      seen.add(k);
      const n = this.elemMeta[i].norm;
      sum += Math.pow(n, -this.s);
    }
    return { sum, count: seen.size };
  }

  setZetaExponent(s) {
    this.s = s;
    if (this.mode !== 'quotient') {
      this.updateCityVisuals();
    }
  }

  setLayers(layers) {
    this.layers = { ...this.layers, ...layers };
    this.heatmapMesh.visible = this.layers.heatmap && this.mode !== 'quotient';
    if (this.mode !== 'quotient') {
      this.updateCityVisuals();
      this._refreshSelectionOverlays();
    }
  }

  _buildingHeight(meta) {
    if (meta.omega === 0) return 0.14; // flat glowing unit tile
    if (meta.omega === 1) return 1.35; // prime / irreducible obelisk
    return 0.55 + meta.omega * 0.85;   // composite skyscraper scaled by Ω(z)
  }

  /**
   * Update all instance transforms and colors according to s, layers, and selection.
   */
  updateCityVisuals(pulsePhase = 0) {
    if (!this.buildingMesh || !this.ring) return;

    const idealKeys = new Set();
    const assocKeys = new Set();
    if (this.selectedElement) {
      if (this.layers.associates) {
        for (const u of this.ring.associates(this.selectedElement)) {
          assocKeys.add(this.ring.key(u));
        }
      }
      if (this.layers.idealMode) {
        for (const z of this.elements) {
          if (this.ring.exactDivide(z, this.selectedElement) !== null) {
            idealKeys.add(this.ring.key(z));
          }
        }
      }
    }

    const pulse = 0.5 + 0.5 * Math.sin(pulsePhase * 4.2);

    for (let i = 0; i < this.elements.length; i++) {
      const z = this.elements[i];
      const meta = this.elemMeta[i];
      const k = this.ring.key(z);
      const h = this._buildingHeight(meta);

      // Position building
      this._dummy.position.set(meta.pos.x, h / 2, meta.pos.z);
      this._dummy.scale.set(1, h, 1);
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.updateMatrix();
      this.buildingMesh.setMatrixAt(i, this._dummy.matrix);

      // Rooftop glowing cap
      this._dummy.position.set(meta.pos.x, h + 0.06, meta.pos.z);
      this._dummy.scale.set(1, 1, 1);
      this._dummy.updateMatrix();
      this.capMesh.setMatrixAt(i, this._dummy.matrix);

      // Light intensity ∝ N(z)^(-s)
      // Scale into a visually rich range while strictly honoring monotonic N(z)^(-s) falloff
      const rawZeta = Math.pow(meta.norm, -this.s);
      const intensity = Math.min(1.0, Math.pow(rawZeta, 0.36));

      const isInIdeal = idealKeys.has(k);
      const isAssoc = assocKeys.has(k);
      const isSelected = this.selectedElement && this.ring.equals(z, this.selectedElement);

      let bodyColor = this._color;
      let capColor = new THREE.Color();

      if (meta.pType === 'unit') {
        bodyColor.copy(COLORS.unit).multiplyScalar(0.55 + 0.4 * intensity);
        capColor.copy(COLORS.unit).multiplyScalar(1.1);
      } else if (meta.isIrred) {
        const base = this.layers.primeTypes
          ? meta.pType === 'ramified'
            ? COLORS.ramified
            : meta.pType === 'split'
              ? COLORS.split
              : meta.pType === 'inert'
                ? COLORS.inert
                : COLORS.irredNotPrime
          : COLORS.primeUniform;

        const primeBoost = this.layers.primesGlow ? 1.18 : 0.65;
        bodyColor.copy(base).multiplyScalar(0.32 + 0.55 * intensity);
        capColor.copy(base).multiplyScalar((0.42 + 0.92 * intensity) * primeBoost);
      } else {
        // Composite tower
        const t = Math.min(1, (meta.omega - 2) / 5);
        bodyColor.copy(COLORS.compositeLow).lerp(COLORS.compositeMid, t);
        bodyColor.multiplyScalar(0.65 + 0.85 * intensity);
        capColor.copy(COLORS.compositeMid).multiplyScalar(0.35 + 0.6 * intensity);
      }

      // Non-unique factorization crimson pulse (Phase 2b)
      if (!this.ring.isUFD && this.layers.nonUfd && meta.isNonUfd) {
        const pFactor = 0.55 + 0.85 * pulse;
        bodyColor.lerp(COLORS.nonUfdPulse, 0.55 + 0.25 * pulse);
        capColor.copy(COLORS.nonUfdPulse).multiplyScalar(1.15 * pFactor);
      }

      // Ideal mode dimming / highlighting
      if (this.layers.idealMode && this.selectedElement) {
        if (isInIdeal) {
          bodyColor.lerp(COLORS.idealHighlight, 0.5);
          capColor.copy(COLORS.idealHighlight).multiplyScalar(1.7);
        } else {
          bodyColor.multiplyScalar(0.18);
          capColor.multiplyScalar(0.12);
        }
      }

      // Associates highlight
      if (this.layers.associates && isAssoc) {
        bodyColor.lerp(COLORS.assocHighlight, 0.45);
        capColor.copy(COLORS.assocHighlight).multiplyScalar(1.85);
      }

      if (isSelected) {
        capColor.setHex(0xffffff).multiplyScalar(2.4);
      }

      this.buildingMesh.setColorAt(i, bodyColor);
      this.capMesh.setColorAt(i, capColor);
    }

    this.buildingMesh.instanceMatrix.needsUpdate = true;
    this.capMesh.instanceMatrix.needsUpdate = true;
    if (this.buildingMesh.instanceColor) this.buildingMesh.instanceColor.needsUpdate = true;
    if (this.capMesh.instanceColor) this.capMesh.instanceColor.needsUpdate = true;
  }

  selectElement(elem) {
    this.selectedElement = elem;
    if (!elem || !this.ring) {
      this.selectionMarker.visible = false;
      this._clearGroup(this.idealGroup);
      this._clearGroup(this.assocGroup);
      return;
    }

    const pos = this.ring.layoutPosition(elem);
    this.selectionMarker.position.set(pos.x, 0.06, pos.z);
    this.selectionMarker.visible = true;

    this.updateCityVisuals();
    this._refreshSelectionOverlays();
  }

  _refreshSelectionOverlays() {
    this._clearGroup(this.idealGroup);
    this._clearGroup(this.assocGroup);
    if (!this.selectedElement || !this.ring || this.mode === 'quotient') return;

    // Ideal sublattice connecting light lines
    if (this.layers.idealMode) {
      const z = this.selectedElement;
      const multiples = new Map();
      for (let i = 0; i < this.elements.length; i++) {
        const el = this.elements[i];
        const q = this.ring.exactDivide(el, z);
        if (q !== null) {
          multiples.set(`${q.a},${q.b}`, { el, meta: this.elemMeta[i], q });
        }
      }
      // Include origin (0,0) as part of the lattice lines
      multiples.set('0,0', { el: { a: 0, b: 0 }, meta: { pos: { x: 0, z: 0 }, omega: 0 }, q: { a: 0, b: 0 } });

      const lineVerts = [];
      const neighborDirs = [
        [1, 0],
        [0, 1],
      ];
      if (this.ring.id === 'eisenstein') {
        neighborDirs.push([1, 1]);
      }

      for (const [, node] of multiples) {
        const p1 = node.meta.pos;
        const y1 = 0.25;
        for (const [da, db] of neighborDirs) {
          const nb = multiples.get(`${node.q.a + da},${node.q.b + db}`);
          if (nb) {
            lineVerts.push(p1.x, y1, p1.z, nb.meta.pos.x, y1, nb.meta.pos.z);
          }
        }
      }

      if (lineVerts.length > 0) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(lineVerts, 3));
        const mat = new THREE.LineBasicMaterial({
          color: 0x39ff14,
          transparent: true,
          opacity: 0.85,
        });
        this.idealGroup.add(new THREE.LineSegments(geo, mat));
      }
    }

    // Associates connecting neon ring & pillars
    if (this.layers.associates) {
      const assocs = this.ring.associates(this.selectedElement);
      const pts = [];
      for (const u of assocs) {
        const pos = this.ring.layoutPosition(u);
        pts.push(new THREE.Vector3(pos.x, 0.35, pos.z));
        const ringGeo = new THREE.RingGeometry(0.36, 0.48, 24);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xffe600,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
        });
        const m = new THREE.Mesh(ringGeo, ringMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(pos.x, 0.08, pos.z);
        this.assocGroup.add(m);
      }
      if (pts.length >= 2) {
        // Sort by angle around origin for a clean polygon
        pts.sort((p, q) => Math.atan2(p.z, p.x) - Math.atan2(q.z, q.x));
        pts.push(pts[0].clone());
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({
          color: 0xffe600,
          transparent: true,
          opacity: 0.75,
        });
        this.assocGroup.add(new THREE.Line(geo, mat));
      }
    }
  }

  // =========================================================================
  // PHASE 3: QUOTIENT RING MODE + 3D FORCE-DIRECTED ZERO-DIVISOR GRAPH
  // =========================================================================

  enterQuotientMode(quotientData) {
    this.clearGcdAnimation();
    this._clearGroup(this.idealGroup);
    this._clearGroup(this.assocGroup);
    this._clearGroup(this.quotientGroup);
    this.selectionMarker.visible = false;
    this.heatmapMesh.visible = false;

    this.mode = 'quotient';
    this.quotientData = quotientData;
    this.quotientFoldT = 0;

    const { h11, h22 } = quotientData.hnf;
    const spacing = Math.max(0.85, Math.min(1.5, 14 / Math.max(h11, h22)));
    const offsetX = ((h11 - 1) * spacing) / 2;
    const offsetZ = ((h22 - 1) * spacing) / 2;

    // Precompute canonical grid position for each class
    const classPositions = quotientData.elements.map((el) => ({
      x: el.a * spacing - offsetX,
      z: -(el.b * spacing - offsetZ),
      el,
    }));

    // Map each building in the full city to its folded canonical class target
    this.quotientTargetPositions = this.elements.map((z) => {
      const cls = quotientData.reduce(z);
      return classPositions[cls.idx];
    });

    // Build glowing base platform for the quotient city
    const platW = h11 * spacing + 1.4;
    const platD = h22 * spacing + 1.4;
    const platGeo = new THREE.BoxGeometry(platW, 0.12, platD);
    const platMat = new THREE.MeshStandardMaterial({
      color: 0x0b132b,
      roughness: 0.4,
      metalness: 0.7,
    });
    const plat = new THREE.Mesh(platGeo, platMat);
    plat.position.y = -0.06;
    this.quotientGroup.add(plat);

    const borderEdges = new THREE.EdgesGeometry(platGeo);
    const borderLine = new THREE.LineSegments(
      borderEdges,
      new THREE.LineBasicMaterial({ color: 0x00f5ff, transparent: true, opacity: 0.75 })
    );
    borderLine.position.y = -0.06;
    this.quotientGroup.add(borderLine);

    // Build 3D force-directed Zero-Divisor Graph Γ(Z[i]/(z)) floating above the city
    this._initZeroDivisorGraph(quotientData);

    // Smoothly frame the quotient city + floating graph
    const camDist = Math.max(12, Math.max(platW, platD) * 1.45);
    this.camera.position.set(camDist * 0.75, camDist * 0.72, camDist * 0.9);
    this.controls.target.set(0, quotientData.zeroDivisorCount > 0 ? 4.2 : 1.0, 0);
  }

  _initZeroDivisorGraph(qData) {
    this.zdNodes = [];
    this.zdEdges = qData.graphEdges;
    this.zdNodeMeshes = [];
    this.zdEdgeLine = null;

    const n = qData.graphVertices.length;
    if (n === 0) return;

    const baseHeight = 6.2;
    const radius = Math.min(6.5, 1.8 + Math.sqrt(n) * 0.85);

    // Initialize node positions on a 3D golden-angle sphere above the quotient city
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const yNorm = n === 1 ? 0 : 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
      const theta = goldenAngle * i;
      this.zdNodes.push({
        pos: new THREE.Vector3(
          Math.cos(theta) * r * radius,
          baseHeight + yNorm * radius * 0.55,
          Math.sin(theta) * r * radius
        ),
        vel: new THREE.Vector3(),
        elem: qData.graphVertices[i],
      });
    }

    // Create glowing spheres for zero-divisor vertices
    const sphereGeo = new THREE.SphereGeometry(n > 40 ? 0.18 : 0.28, 16, 16);
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff2a9d,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.position.copy(this.zdNodes[i].pos);
      this.quotientGroup.add(mesh);
      this.zdNodeMeshes.push(mesh);
    }

    // Create glowing edges for w*v ≡ 0
    if (this.zdEdges.length > 0) {
      const positions = new Float32Array(this.zdEdges.length * 6);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0x00f5ff,
        transparent: true,
        opacity: 0.65,
      });
      this.zdEdgeLine = new THREE.LineSegments(geo, mat);
      this.quotientGroup.add(this.zdEdgeLine);
    }
  }

  _stepQuotientAnimation(dt, elapsed) {
    if (!this.quotientData || !this.buildingMesh) return;

    // 1. Fold city buildings smoothly into canonical quotient classes
    if (this.quotientFoldT < 1) {
      this.quotientFoldT = Math.min(1, this.quotientFoldT + dt * 1.15);
      const ease = 1 - Math.pow(1 - this.quotientFoldT, 3);

      for (let i = 0; i < this.elements.length; i++) {
        const meta = this.elemMeta[i];
        const target = this.quotientTargetPositions[i];
        const cls = target.el;

        const x = THREE.MathUtils.lerp(meta.pos.x, target.x, ease);
        const z = THREE.MathUtils.lerp(meta.pos.z, target.z, ease);
        const startH = this._buildingHeight(meta);
        const endH = cls.isZero ? 0.25 : cls.isZeroDivisor ? 2.1 : 1.2;
        const h = THREE.MathUtils.lerp(startH, endH, ease);

        // Only keep the first representative per class visible at full scale once folded
        const isPrimary =
          this.elements[i].a === cls.a && this.elements[i].b === cls.b;
        const scaleXZ = isPrimary ? 1.0 : Math.max(0.001, 1 - ease * 0.99);

        this._dummy.position.set(x, h / 2, z);
        this._dummy.scale.set(scaleXZ, h, scaleXZ);
        this._dummy.updateMatrix();
        this.buildingMesh.setMatrixAt(i, this._dummy.matrix);

        this._dummy.position.set(x, h + 0.06, z);
        this._dummy.scale.set(scaleXZ, 1, scaleXZ);
        this._dummy.updateMatrix();
        this.capMesh.setMatrixAt(i, this._dummy.matrix);

        // Color by quotient ring role
        const c = cls.isZero
          ? COLORS.quotientZero
          : cls.isZeroDivisor
            ? COLORS.quotientZD
            : COLORS.quotientUnit;
        this._color.copy(c).multiplyScalar(cls.isZero ? 0.8 : 0.65);
        this.buildingMesh.setColorAt(i, this._color);
        this._color.copy(c).multiplyScalar(cls.isZeroDivisor ? 1.85 : 1.35);
        this.capMesh.setColorAt(i, this._color);
      }

      this.buildingMesh.instanceMatrix.needsUpdate = true;
      this.capMesh.instanceMatrix.needsUpdate = true;
      if (this.buildingMesh.instanceColor) this.buildingMesh.instanceColor.needsUpdate = true;
      if (this.capMesh.instanceColor) this.capMesh.instanceColor.needsUpdate = true;
    }

    // 2. Step 3D force-directed layout for Zero-Divisor Graph
    const n = this.zdNodes.length;
    if (n === 0) return;

    const center = new THREE.Vector3(0, 6.4, 0);
    const repulsion = n > 40 ? 1.6 : 3.2;
    const springLen = n > 40 ? 2.4 : 3.0;
    const springK = 0.045;
    const gravity = 0.025;
    const damping = 0.86;
    const diff = new THREE.Vector3();

    // Repulsion (cap iterations for huge graphs)
    if (n <= 120) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          diff.subVectors(this.zdNodes[i].pos, this.zdNodes[j].pos);
          const distSq = Math.max(0.25, diff.lengthSq());
          const force = repulsion / distSq;
          diff.normalize().multiplyScalar(force * dt);
          this.zdNodes[i].vel.add(diff);
          this.zdNodes[j].vel.sub(diff);
        }
      }
    }

    // Spring attraction along edges
    for (let e = 0; e < this.zdEdges.length; e++) {
      const [u, v] = this.zdEdges[e];
      diff.subVectors(this.zdNodes[v].pos, this.zdNodes[u].pos);
      const dist = Math.max(0.01, diff.length());
      const f = (dist - springLen) * springK;
      diff.normalize().multiplyScalar(f);
      this.zdNodes[u].vel.add(diff);
      this.zdNodes[v].vel.sub(diff);
    }

    // Centering gravity + gentle float
    for (let i = 0; i < n; i++) {
      const node = this.zdNodes[i];
      diff.subVectors(center, node.pos).multiplyScalar(gravity);
      node.vel.add(diff);
      node.vel.multiplyScalar(damping);
      node.pos.add(node.vel);
      // Keep above the city
      if (node.pos.y < 3.4) node.pos.y = 3.4;

      const bob = Math.sin(elapsed * 1.8 + i * 0.7) * 0.06;
      this.zdNodeMeshes[i].position.set(node.pos.x, node.pos.y + bob, node.pos.z);
    }

    if (this.zdEdgeLine) {
      const attr = this.zdEdgeLine.geometry.attributes.position;
      for (let e = 0; e < this.zdEdges.length; e++) {
        const [u, v] = this.zdEdges[e];
        const pu = this.zdNodeMeshes[u].position;
        const pv = this.zdNodeMeshes[v].position;
        attr.setXYZ(e * 2, pu.x, pu.y, pu.z);
        attr.setXYZ(e * 2 + 1, pv.x, pv.y, pv.z);
      }
      attr.needsUpdate = true;
    }
  }

  exitQuotientMode(silent = false) {
    if (this.mode === 'quotient') {
      this.mode = 'city';
    }
    this.quotientData = null;
    this.quotientTargetPositions = null;
    this._clearGroup(this.quotientGroup);
    this.zdNodes = [];
    this.zdEdges = [];
    this.zdNodeMeshes = [];
    this.zdEdgeLine = null;

    if (!silent && this.ring) {
      this.heatmapMesh.visible = this.layers.heatmap;
      this.updateCityVisuals();
      this._refreshSelectionOverlays();
      this.controls.target.set(0, 0.8, 0);
    }
  }

  // =========================================================================
  // PHASE 5: ANIMATED EUCLIDEAN ALGORITHM (GCD)
  // =========================================================================

  startGcdAnimation(gcdResult, onStepCallback) {
    this.clearGcdAnimation();
    if (!gcdResult || gcdResult.error) return;
    this.mode = 'gcd';

    // Build list of waypoints: alpha -> beta -> r1 -> r2 -> ... -> gcd
    const nodes = [gcdResult.alpha, gcdResult.beta];
    for (const st of gcdResult.steps) {
      if (!this.ring.isZero(st.remainder)) {
        nodes.push(st.remainder);
      }
    }

    this.gcdAnim = {
      result: gcdResult,
      nodes,
      stepIndex: 0,
      stepElapsed: 0,
      stepDuration: 1.35,
      onStepCallback: onStepCallback || (() => {}),
      beamMesh: null,
      activeArcPts: [],
      trails: [],
    };

    // Place initial glowing beacons on alpha and beta
    this._addGcdPillar(gcdResult.alpha, COLORS.gcdAlpha, 1.0);
    this._addGcdPillar(gcdResult.beta, COLORS.gcdBeta, 1.0);
    this.gcdAnim.onStepCallback(0);
  }

  _addGcdPillar(elem, color, scale = 1.0) {
    const pos = this.ring.layoutPosition(elem);
    const ringGeo = new THREE.RingGeometry(0.42 * scale, 0.62 * scale, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(pos.x, 0.14, pos.z);
    this.gcdGroup.add(ringMesh);

    const beamGeo = new THREE.CylinderGeometry(0.14 * scale, 0.24 * scale, 5.5, 16, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    const pillar = new THREE.Mesh(beamGeo, beamMat);
    pillar.position.set(pos.x, 2.75, pos.z);
    this.gcdGroup.add(pillar);
  }

  _stepGcdAnimation(dt) {
    const anim = this.gcdAnim;
    if (!anim || !this.ring) return;

    const totalSteps = anim.result.steps.length;
    if (anim.stepIndex >= totalSteps) return;

    anim.stepElapsed += dt;
    const t = Math.min(1, anim.stepElapsed / anim.stepDuration);

    const step = anim.result.steps[anim.stepIndex];
    const fromPos = this.ring.layoutPosition(step.dividend);
    const toElem = this.ring.isZero(step.remainder) ? step.divisor : step.remainder;
    const toPos = this.ring.layoutPosition(toElem);

    // Create traveling light beam particle & trail for this step
    if (!anim.beamMesh) {
      const orbGeo = new THREE.SphereGeometry(0.28, 16, 16);
      const orbMat = new THREE.MeshBasicMaterial({
        color: COLORS.gcdRem,
        toneMapped: false,
      });
      anim.beamMesh = new THREE.Mesh(orbGeo, orbMat);
      this.gcdGroup.add(anim.beamMesh);

      // Permanent arc curve
      const start = new THREE.Vector3(fromPos.x, 1.5, fromPos.z);
      const end = new THREE.Vector3(toPos.x, 1.5, toPos.z);
      const mid = start.clone().lerp(end, 0.5);
      mid.y += Math.max(2.5, start.distanceTo(end) * 0.32);

      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      anim.curve = curve;
      const pts = curve.getPoints(36);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({
        color: this.ring.isZero(step.remainder) ? COLORS.gcdFinal : COLORS.gcdRem,
        transparent: true,
        opacity: 0.9,
      });
      const arcLine = new THREE.Line(lineGeo, lineMat);
      this.gcdGroup.add(arcLine);
    }

    // Move glowing orb along the Bezier arc
    if (anim.curve && anim.beamMesh) {
      const p = anim.curve.getPoint(t);
      anim.beamMesh.position.copy(p);
    }

    if (t >= 1) {
      // Remove traveling orb
      if (anim.beamMesh) {
        this.gcdGroup.remove(anim.beamMesh);
        anim.beamMesh.geometry.dispose();
        anim.beamMesh.material.dispose();
        anim.beamMesh = null;
      }

      if (this.ring.isZero(step.remainder)) {
        // Highlight final GCD pillar!
        this._addGcdPillar(anim.result.gcd, COLORS.gcdFinal, 1.45);
      } else {
        this._addGcdPillar(step.remainder, COLORS.gcdRem, 1.0);
      }

      anim.stepIndex++;
      anim.stepElapsed = 0;
      anim.onStepCallback(anim.stepIndex);
    }
  }

  clearGcdAnimation() {
    this.gcdAnim = null;
    this._clearGroup(this.gcdGroup);
    if (this.mode === 'gcd') {
      this.mode = 'city';
    }
  }

  _clearGroup(group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }
  }

  _animate() {
    this._rafId = requestAnimationFrame(() => this._animate());
    if (this._paused) return;

    const dt = Math.min(0.05, this._clock.getDelta());
    const elapsed = this._clock.elapsedTime;

    this.controls.update();

    // Subtle starfield drift
    if (this.starfield) {
      this.starfield.rotation.y = elapsed * 0.006;
    }

    // Pulse selection marker
    if (this.selectionMarker && this.selectionMarker.visible) {
      const sc = 1 + 0.1 * Math.sin(elapsed * 4.5);
      this.selectionMarker.scale.set(sc, sc, 1);
    }

    // Pulse non-UFD elements in Z[√-5]
    if (
      this.mode !== 'quotient' &&
      this.ring &&
      !this.ring.isUFD &&
      this.layers.nonUfd
    ) {
      this.updateCityVisuals(elapsed);
    }

    if (this.mode === 'quotient') {
      this._stepQuotientAnimation(dt, elapsed);
    } else if (this.mode === 'gcd') {
      this._stepGcdAnimation(dt);
    }

    this.composer.render();
  }

  dispose() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    window.removeEventListener('resize', this._onResize);
    this.renderer.dispose();
  }
}
