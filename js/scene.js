/**
 * Gauss City 3D — Phase 5.5 Photorealistic Architectural Night Skyline Renderer
 * Features:
 * - 4 procedural beveled architectural styles (Unit Plazas, Prime Glass Spires,
 *   Mid-Rise Setback Towers, Multi-Tier Skyscrapers) via InstancedMesh per style
 * - Glass curtain-wall facades with per-building window glow encoded through LIGHT (not paint)
 * - Wet reflective asphalt streets with lane markings, sidewalks, and glowing street lamps
 * - PMREMGenerator + RoomEnvironment IBL, PCFSoftShadowMap moonlight, gradient night sky + stars
 * - Optional Day / Night toggle (Three.js Sky shader in Day mode)
 * - Post-processing: OutlinePass, tuned UnrealBloomPass, subtle Vignette, FXAA, ACESFilmic
 * - Quality presets (Low / Medium / High)
 * - Smooth camera fly-to on click, hover floating label, thin glowing trails for Ideals & Quotient Graph
 * - Full support for Z[i], Z[ω], Z[√-5], Quotient Ring Mode, and Animated Euclidean GCD
 */

import {
  THREE,
  OrbitControls,
  EffectComposer,
  RenderPass,
  UnrealBloomPass,
  OutlinePass,
  ShaderPass,
  OutputPass,
  FXAAShader,
  RoomEnvironment,
  Sky,
} from './three-cdn.js';

import {
  hashCoords,
  createBuildingTextures,
  createStreetTextures,
  createGlowSpriteTexture,
  createArchitecturalGeometries,
} from './city-architecture.js';

const COLORS = {
  ramified: new THREE.Color(0xffbe0b),       // Gold
  split: new THREE.Color(0x00f0ff),          // Cyan
  inert: new THREE.Color(0xff3da6),          // Magenta
  primeUniform: new THREE.Color(0x38e8ff),   // Unified prime cyan
  irredNotPrime: new THREE.Color(0xff7838),  // Warm neon amber-orange
  unit: new THREE.Color(0xd8b4fe),           // Soft lavender-white plaza glow
  warmWindow: new THREE.Color(0xffdba4),     // Realistic warm interior office light
  nonUfdPulse: new THREE.Color(0xff204e),    // Crimson pulse
  idealHighlight: new THREE.Color(0x39ff14), // Luminous green
  assocHighlight: new THREE.Color(0xffe066), // Warm gold
  gcdAlpha: new THREE.Color(0x00f0ff),
  gcdBeta: new THREE.Color(0xff3da6),
  gcdRem: new THREE.Color(0xffbe0b),
  gcdFinal: new THREE.Color(0x39ff14),
  quotientZero: new THREE.Color(0xe2e8f0),
  quotientUnit: new THREE.Color(0x00f0ff),
  quotientZD: new THREE.Color(0xff3da6),
};

const VignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    offset: { value: 1.05 },
    darkness: { value: 0.72 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float offset;
    uniform float darkness;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec2 uv = (vUv - vec2(0.5)) * vec2(offset);
      float vig = clamp(1.0 - dot(uv, uv) * darkness, 0.0, 1.0);
      gl_FragColor = vec4(texel.rgb * mix(0.62, 1.0, vig), texel.a);
    }
  `,
};

const NightSkyShader = {
  uniforms: {
    topColor: { value: new THREE.Color(0x02050f) },
    midColor: { value: new THREE.Color(0x07122a) },
    horizonColor: { value: new THREE.Color(0x13264d) },
  },
  vertexShader: `
    varying vec3 vWorldPosition;
    void main() {
      vec4 worldPosition = modelMatrix * vec4(position, 1.0);
      vWorldPosition = worldPosition.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPosition;
    }
  `,
  fragmentShader: `
    uniform vec3 topColor;
    uniform vec3 midColor;
    uniform vec3 horizonColor;
    varying vec3 vWorldPosition;
    void main() {
      float h = normalize(vWorldPosition).y;
      float t1 = smoothstep(-0.05, 0.22, h);
      float t2 = smoothstep(0.18, 0.75, h);
      vec3 col = mix(horizonColor, midColor, t1);
      col = mix(col, topColor, t2);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Create a glass curtain-wall MeshPhysicalMaterial where instanceColor tints
 * ONLY the glowing emissive windows (light, not paint), while the facade itself
 * remains realistic dark reflective architectural glass & steel.
 */
function createArchitecturalWindowMaterial(textures, isDay = false) {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xffffff),
    map: textures.colorMap,
    roughnessMap: textures.roughnessMap,
    roughness: 0.65,
    metalness: 0.48,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: textures.emissiveMap,
    emissiveIntensity: isDay ? 0.04 : 1.65,
    envMapIntensity: 1.3,
  });

  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
        vec3 instGlowColor = vec3(1.0);
        #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
          instGlowColor = vColor.rgb;
        #endif
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
        #ifdef USE_EMISSIVEMAP
          vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
          totalEmissiveRadiance *= emissiveColor.rgb * instGlowColor;
        #endif
        `
      );
  };
  mat.customProgramCacheKey = () => 'gauss-arch-window-v1';
  return mat;
}

export class GaussCityScene {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.onSelectElement = callbacks.onSelectElement || (() => {});
    this.onHoverElement = callbacks.onHoverElement || (() => {});

    this.ring = null;
    this.N = 15;
    this.s = 1.5;
    this.quality = 'medium'; // 'low' | 'medium' | 'high'
    this.isDay = false;
    this.layers = {
      primesGlow: true,
      primeTypes: true,
      heatmap: false, // default subtle off so wet streets shine, user can toggle ON anytime
      idealMode: false,
      associates: true,
      nonUfd: true,
    };

    this.mode = 'city'; // 'city' | 'quotient' | 'gcd'
    this.elements = [];
    this.elemIndexByKey = new Map();
    this.elemMeta = [];
    this.selectedElement = null;
    this.hoveredIndex = -1;

    // Style InstancedMeshes
    this.styleMeshes = {}; // { unit, prime, midrise, skyscraper }
    this.styleBuckets = { unit: [], prime: [], midrise: [], skyscraper: [] };
    this.beaconMesh = null;
    this.accentMesh = null;
    this.streetLampPoints = null;
    this.outlineProxyMesh = null;
    this.archGeos = null;

    // Camera fly-to state
    this.flyAnim = null;

    // Quotient mode state
    this.quotientData = null;
    this.quotientFoldT = 0;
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

    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._pointerDownPos = null;
    this._clock = new THREE.Clock();
    this._rafId = null;
    this._paused = false;

    this._initThree();
    this._initTexturesAndMaterials();
    this._initEnvironment();
    this._initPostProcessing();
    this._bindEvents();
    this.setQuality(this.quality);
    this._animate();
  }

  _initThree() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040814);
    this.scene.fog = new THREE.FogExp2(0x060c1d, 0.0105);

    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.15, 500);
    this.camera.position.set(17, 11.5, 19.5);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.container.appendChild(this.renderer.domElement);

    // Image-Based Lighting (PMREMGenerator + RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // OrbitControls (desktop + mobile touch)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.478;
    this.controls.minDistance = 3.5;
    this.controls.maxDistance = 135;
    this.controls.target.set(0, 1.2, 0);

    // Cancel fly-to immediately if user manually orbits/pans
    this.controls.addEventListener('start', () => {
      this.flyAnim = null;
    });
  }

  _initTexturesAndMaterials() {
    this.buildingTex = createBuildingTextures(7);
    this.streetTex = createStreetTextures();
    this.lampTex = createGlowSpriteTexture();

    this.windowMat = createArchitecturalWindowMaterial(this.buildingTex, this.isDay);

    this.unitPlazaMat = new THREE.MeshStandardMaterial({
      color: 0x1b2438,
      roughness: 0.32,
      metalness: 0.45,
      emissive: new THREE.Color(0x9f7aea),
      emissiveIntensity: 0.55,
    });

    this.beaconMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });

    this.accentMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
  }

  _initEnvironment() {
    // Lights
    this.hemiLight = new THREE.HemisphereLight(0x5274b8, 0x0b1224, 0.72);
    this.scene.add(this.hemiLight);

    // Moonlight (or Sun in Day mode) with soft shadows
    this.mainLight = new THREE.DirectionalLight(0xa8c8ff, 1.45);
    this.mainLight.position.set(24, 38, 18);
    this.mainLight.castShadow = true;
    this.mainLight.shadow.mapSize.set(1024, 1024);
    this.mainLight.shadow.camera.near = 5;
    this.mainLight.shadow.camera.far = 140;
    const d = 34;
    this.mainLight.shadow.camera.left = -d;
    this.mainLight.shadow.camera.right = d;
    this.mainLight.shadow.camera.top = d;
    this.mainLight.shadow.camera.bottom = -d;
    this.mainLight.shadow.bias = -0.0005;
    this.scene.add(this.mainLight);

    // Subtle horizon rim light for night architectural readability
    this.fillLight = new THREE.DirectionalLight(0x3a6ea5, 0.55);
    this.fillLight.position.set(-28, 14, -22);
    this.scene.add(this.fillLight);

    // Gradient Night Sky Dome
    const skyDomeGeo = new THREE.SphereGeometry(260, 32, 20);
    const skyDomeMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(NightSkyShader.uniforms),
      vertexShader: NightSkyShader.vertexShader,
      fragmentShader: NightSkyShader.fragmentShader,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.nightSkyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
    this.scene.add(this.nightSkyDome);

    // Daytime Three.js Sky Shader (hidden at night)
    this.daySky = new Sky();
    this.daySky.scale.setScalar(300);
    const skyU = this.daySky.material.uniforms;
    skyU['turbidity'].value = 4.5;
    skyU['rayleigh'].value = 1.6;
    skyU['mieCoefficient'].value = 0.005;
    skyU['mieDirectionalG'].value = 0.8;
    const sunVec = new THREE.Vector3().setFromSphericalCoords(
      1,
      THREE.MathUtils.degToRad(62),
      THREE.MathUtils.degToRad(35)
    );
    skyU['sunPosition'].value.copy(sunVec);
    this.daySky.visible = false;
    this.scene.add(this.daySky);

    // Starfield
    const starCount = 1800;
    const starPos = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xbce7ff),
      new THREE.Color(0xffd6f0),
      new THREE.Color(0xfff0c2),
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 135 + Math.random() * 100;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.86 + 0.06);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) + 4;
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
      size: 0.72,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.starfield = new THREE.Points(starGeo, starMat);
    this.scene.add(this.starfield);

    // Wet reflective asphalt street ground
    const groundSize = 260;
    this.streetTex.colorMap.repeat.set(groundSize, groundSize);
    this.streetTex.roughnessMap.repeat.set(groundSize, groundSize);
    const groundGeo = new THREE.PlaneGeometry(groundSize, groundSize);
    this.groundMat = new THREE.MeshStandardMaterial({
      map: this.streetTex.colorMap,
      roughnessMap: this.streetTex.roughnessMap,
      roughness: 0.52,
      metalness: 0.45,
      envMapIntensity: 1.35,
    });
    this.groundMesh = new THREE.Mesh(groundGeo, this.groundMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = -0.01;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    // Norm Heatmap overlay plane
    this.heatmapCanvas = document.createElement('canvas');
    this.heatmapCanvas.width = 512;
    this.heatmapCanvas.height = 512;
    this.heatmapTexture = new THREE.CanvasTexture(this.heatmapCanvas);
    const heatGeo = new THREE.PlaneGeometry(1, 1);
    const heatMat = new THREE.MeshBasicMaterial({
      map: this.heatmapTexture,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    this.heatmapMesh = new THREE.Mesh(heatGeo, heatMat);
    this.heatmapMesh.rotation.x = -Math.PI / 2;
    this.heatmapMesh.position.y = 0.008;
    this.scene.add(this.heatmapMesh);

    // Subtle origin plaza medallion (0)
    const originGeo = new THREE.RingGeometry(0.18, 0.32, 32);
    const originMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.5,
    });
    this.originRing = new THREE.Mesh(originGeo, originMat);
    this.originRing.rotation.x = -Math.PI / 2;
    this.originRing.position.y = 0.015;
    this.scene.add(this.originRing);

    // Selection ring marker
    const selGeo = new THREE.RingGeometry(0.42, 0.54, 32);
    const selMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    this.selectionMarker = new THREE.Mesh(selGeo, selMat);
    this.selectionMarker.rotation.x = -Math.PI / 2;
    this.selectionMarker.position.y = 0.04;
    this.selectionMarker.visible = false;
    this.scene.add(this.selectionMarker);

    // Invisible proxy mesh used solely to drive OutlinePass silhouette on the selected building
    this.outlineProxyMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 1, 0.5),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.scene.add(this.outlineProxyMesh);

    // Overlay groups
    this.scene.add(this.idealGroup);
    this.scene.add(this.assocGroup);
    this.scene.add(this.quotientGroup);
    this.scene.add(this.gcdGroup);
  }

  _initPostProcessing() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    // Crisp selection silhouette highlight
    this.outlinePass = new OutlinePass(new THREE.Vector2(w, h), this.scene, this.camera);
    this.outlinePass.downSampleRatio = 2;
    this.outlinePass.edgeStrength = 3.2;
    this.outlinePass.edgeGlow = 0.55;
    this.outlinePass.edgeThickness = 1.4;
    this.outlinePass.visibleEdgeColor.set('#00f5ff');
    this.outlinePass.hiddenEdgeColor.set('#0b2a4a');
    this.composer.addPass(this.outlinePass);

    // Tuned architectural bloom (glowing windows + beacons without washing out the city)
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      0.42, // strength
      0.35, // radius
      0.42  // threshold
    );
    this.composer.addPass(this.bloomPass);

    // Subtle cinematic vignette
    this.vignettePass = new ShaderPass(VignetteShader);
    this.composer.addPass(this.vignettePass);

    // FXAA anti-aliasing
    this.fxaaPass = new ShaderPass(FXAAShader);
    this._updateFxaaResolution(w, h);
    this.composer.addPass(this.fxaaPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  _updateFxaaResolution(w, h) {
    if (!this.fxaaPass) return;
    const pr = this.renderer.getPixelRatio();
    this.fxaaPass.material.uniforms['resolution'].value.set(1 / (w * pr), 1 / (h * pr));
  }

  setQuality(level) {
    this.quality = level;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    if (level === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.mainLight.castShadow = false;
      this.groundMat.envMapIntensity = 0.35;
      this.groundMat.roughness = 0.85;
      this.bloomPass.strength = 0.25;
      this.fxaaPass.enabled = false;
      this.vignettePass.enabled = false;
    } else if (level === 'high') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.shadowMap.enabled = true;
      this.mainLight.castShadow = true;
      this.mainLight.shadow.mapSize.set(2048, 2048);
      if (this.mainLight.shadow.map) {
        this.mainLight.shadow.map.dispose();
        this.mainLight.shadow.map = null;
      }
      this.groundMat.envMapIntensity = 1.65;
      this.groundMat.roughness = 0.42;
      this.bloomPass.strength = this.isDay ? 0.16 : 0.45;
      this.fxaaPass.enabled = true;
      this.vignettePass.enabled = true;
    } else {
      // medium
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.mainLight.castShadow = true;
      this.mainLight.shadow.mapSize.set(1024, 1024);
      if (this.mainLight.shadow.map) {
        this.mainLight.shadow.map.dispose();
        this.mainLight.shadow.map = null;
      }
      this.groundMat.envMapIntensity = 1.2;
      this.groundMat.roughness = 0.55;
      this.bloomPass.strength = this.isDay ? 0.14 : 0.4;
      this.fxaaPass.enabled = true;
      this.vignettePass.enabled = true;
    }

    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this._updateFxaaResolution(w, h);
  }

  setDayMode(isDay) {
    this.isDay = !!isDay;
    this.nightSkyDome.visible = !this.isDay;
    this.starfield.visible = !this.isDay;
    this.daySky.visible = this.isDay;
    if (this.streetLampPoints) this.streetLampPoints.visible = !this.isDay && this.mode !== 'quotient';

    if (this.isDay) {
      this.scene.fog.color.setHex(0x9fc2e6);
      this.scene.fog.density = 0.0055;
      this.hemiLight.color.setHex(0xdceeff);
      this.hemiLight.groundColor.setHex(0x4a5568);
      this.hemiLight.intensity = 1.25;
      this.mainLight.color.setHex(0xfff5e0);
      this.mainLight.intensity = 2.4;
      this.fillLight.intensity = 0.4;
      this.windowMat.emissiveIntensity = 0.04;
      this.unitPlazaMat.emissiveIntensity = 0.15;
      this.bloomPass.strength = 0.14;
      this.renderer.toneMappingExposure = 1.0;
    } else {
      this.scene.fog.color.setHex(0x060c1d);
      this.scene.fog.density = 0.0105;
      this.hemiLight.color.setHex(0x5274b8);
      this.hemiLight.groundColor.setHex(0x0b1224);
      this.hemiLight.intensity = 0.72;
      this.mainLight.color.setHex(0xa8c8ff);
      this.mainLight.intensity = 1.45;
      this.fillLight.intensity = 0.55;
      this.windowMat.emissiveIntensity = 1.55;
      this.unitPlazaMat.emissiveIntensity = 0.55;
      this.bloomPass.strength = this.quality === 'low' ? 0.25 : 0.42;
      this.renderer.toneMappingExposure = 1.08;
    }
  }

  _bindEvents() {
    this._onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
      this._updateFxaaResolution(w, h);
    };
    window.addEventListener('resize', this._onResize);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      this._pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    dom.addEventListener('pointermove', (e) => {
      if (this._paused || this.mode === 'quotient') return;
      this._hoverAt(e.clientX, e.clientY);
    });

    dom.addEventListener('pointerleave', () => {
      this.hoveredIndex = -1;
      this.onHoverElement(null, 0, 0);
    });

    dom.addEventListener('pointerup', (e) => {
      if (!this._pointerDownPos) return;
      const dx = e.clientX - this._pointerDownPos.x;
      const dy = e.clientY - this._pointerDownPos.y;
      this._pointerDownPos = null;
      if (dx * dx + dy * dy > 36) return;

      this._pickAt(e.clientX, e.clientY);
    });
  }

  _raycastCity(clientX, clientY) {
    const meshes = Object.values(this.styleMeshes).filter(Boolean);
    if (meshes.length === 0) return -1;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this._pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this._raycaster.setFromCamera(this._pointer, this.camera);
    const hits = this._raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return -1;

    const hit = hits[0];
    const styleKey = hit.object.userData.styleKey;
    const bucket = this.styleBuckets[styleKey];
    if (!bucket || hit.instanceId === undefined) return -1;
    return bucket[hit.instanceId] ?? -1;
  }

  _hoverAt(clientX, clientY) {
    const idx = this._raycastCity(clientX, clientY);
    if (idx !== this.hoveredIndex) {
      this.hoveredIndex = idx;
    }
    if (idx >= 0) {
      this.renderer.domElement.style.cursor = 'pointer';
      this.onHoverElement(this.elements[idx], clientX, clientY);
    } else {
      this.renderer.domElement.style.cursor = 'grab';
      this.onHoverElement(null, 0, 0);
    }
  }

  _pickAt(clientX, clientY) {
    if (this.mode === 'quotient') return;
    const idx = this._raycastCity(clientX, clientY);
    if (idx >= 0 && this.elements[idx]) {
      const elem = this.elements[idx];
      this.selectElement(elem, true);
      this.onSelectElement(elem);
    }
  }

  setPaused(paused) {
    this._paused = paused;
  }

  _buildingHeight(meta) {
    if (meta.omega === 0) return 1.0; // plaza sits at fixed ground scale
    const podium = 0.28;
    const floorH = 0.72;
    if (meta.omega === 1) return podium + 1.45; // slender prime glass tower
    return podium + meta.omega * floorH;
  }

  _styleForMeta(meta) {
    if (meta.omega === 0) return 'unit';
    if (meta.omega === 1) return 'prime';
    if (meta.omega <= 3) return 'midrise';
    return 'skyscraper';
  }

  /**
   * Rebuild the entire architectural city for a given ring and grid radius N.
   */
  rebuildCity(ring, N, s, layers) {
    this.ring = ring;
    this.N = N;
    this.s = s;
    if (layers) this.layers = { ...this.layers, ...layers };

    this.exitQuotientMode(true);
    this.clearGcdAnimation();
    this.flyAnim = null;

    this.elements = ring.elements(N);
    this.elemIndexByKey.clear();
    this.elemMeta = new Array(this.elements.length);
    this.styleBuckets = { unit: [], prime: [], midrise: [], skyscraper: [] };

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

      // Deterministic footprint variation per z (stable across reloads)
      const h1 = hashCoords(z.a, z.b, 1);
      const h2 = hashCoords(z.a, z.b, 2);
      const h3 = hashCoords(z.a, z.b, 3);
      const scaleX = omega === 0 ? 1.0 : 0.84 + h1 * 0.24;
      const scaleZ = omega === 0 ? 1.0 : 0.84 + h2 * 0.24;
      const rotY =
        ring.id === 'eisenstein'
          ? Math.floor(h3 * 6) * (Math.PI / 3)
          : Math.floor(h3 * 4) * (Math.PI / 2);

      const meta = {
        norm,
        omega,
        pType,
        isPrime,
        isIrred,
        isNonUfd,
        pos,
        scaleX,
        scaleZ,
        rotY,
        style: null,
        localIdx: 0,
      };
      meta.style = this._styleForMeta(meta);
      meta.localIdx = this.styleBuckets[meta.style].length;
      this.styleBuckets[meta.style].push(i);
      this.elemMeta[i] = meta;
    }

    // Dispose old instanced meshes & geometries
    for (const key of Object.keys(this.styleMeshes)) {
      const m = this.styleMeshes[key];
      if (m) {
        this.scene.remove(m);
        m.dispose();
      }
    }
    this.styleMeshes = {};

    if (this.beaconMesh) {
      this.scene.remove(this.beaconMesh);
      this.beaconMesh.dispose();
    }
    if (this.accentMesh) {
      this.scene.remove(this.accentMesh);
      this.accentMesh.dispose();
    }
    if (this.streetLampPoints) {
      this.scene.remove(this.streetLampPoints);
      this.streetLampPoints.geometry.dispose();
      this.streetLampPoints.material.dispose();
    }
    if (this.archGeos) {
      Object.values(this.archGeos).forEach((g) => g.dispose());
    }

    // Build architectural geometries (hexagonal for Z[ω], rectilinear/beveled for Z[i] & Z[√-5])
    this.archGeos = createArchitecturalGeometries(ring.id === 'eisenstein');

    for (const styleKey of ['unit', 'prime', 'midrise', 'skyscraper']) {
      const count = this.styleBuckets[styleKey].length;
      if (count === 0) continue;
      const mat = styleKey === 'unit' ? this.unitPlazaMat : this.windowMat;
      const mesh = new THREE.InstancedMesh(this.archGeos[styleKey], mat, count);
      mesh.userData.styleKey = styleKey;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = styleKey !== 'unit';
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.styleMeshes[styleKey] = mesh;
    }

    // Rooftop glowing beacon spheres (one per element, scaled to 0 when not needed)
    this.beaconMesh = new THREE.InstancedMesh(
      this.archGeos.beacon,
      this.beaconMat,
      this.elements.length
    );
    this.beaconMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.beaconMesh);

    // Thin glowing rooftop accent strips for composites & non-UFD elements
    this.accentMesh = new THREE.InstancedMesh(
      this.archGeos.accent,
      this.accentMat,
      this.elements.length
    );
    this.accentMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.accentMesh);

    // Street lamps at intersections (emissive sprite points — zero real lights!)
    this._buildStreetLamps(maxCoord);

    this._updateHeatmap(maxCoord);
    this.updateCityVisuals();

    // Update shadow camera frustum to cover city
    const shadowBound = Math.max(24, maxCoord + 6);
    this.mainLight.shadow.camera.left = -shadowBound;
    this.mainLight.shadow.camera.right = shadowBound;
    this.mainLight.shadow.camera.top = shadowBound;
    this.mainLight.shadow.camera.bottom = -shadowBound;
    this.mainLight.shadow.camera.updateProjectionMatrix();
    this.renderer.shadowMap.needsUpdate = true;

    // Re-apply selection if still in grid
    if (this.selectedElement && this.elemIndexByKey.has(ring.key(this.selectedElement))) {
      this.selectElement(this.selectedElement, false);
    } else {
      this.selectedElement = null;
      this.selectionMarker.visible = false;
      this.outlinePass.selectedObjects = [];
      this._clearGroup(this.idealGroup);
      this._clearGroup(this.assocGroup);
    }
  }

  _buildStreetLamps(maxCoord) {
    const step = this.N > 24 ? 3 : 2;
    const pts = [];
    const lim = Math.min(Math.ceil(maxCoord), 42);
    for (let x = -lim; x <= lim; x += step) {
      for (let z = -lim; z <= lim; z += step) {
        pts.push(x + 0.5, 0.22, z + 0.5);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.42,
      map: this.lampTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.streetLampPoints = new THREE.Points(geo, mat);
    this.streetLampPoints.visible = !this.isDay && this.mode !== 'quotient';
    this.scene.add(this.streetLampPoints);
  }

  _updateHeatmap(maxCoord) {
    const size = 512;
    const ctx = this.heatmapCanvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const span = maxCoord + 1.5;

    const maxNorm = Math.max(4, this.ring.norm({ a: this.N, b: this.N }));
    const logMax = Math.log(maxNorm + 1);

    for (let py = 0; py < size; py++) {
      const wz = ((py / (size - 1)) * 2 - 1) * span;
      for (let px = 0; px < size; px++) {
        const wx = ((px / (size - 1)) * 2 - 1) * span;
        let normVal;
        if (this.ring.id === 'sqrt5') {
          const bApprox = -wz / (Math.sqrt(5) * 0.6);
          normVal = wx * wx + 5 * bApprox * bApprox;
        } else {
          normVal = wx * wx + wz * wz;
        }
        const t = Math.min(1, Math.log(normVal + 1) / logMax);

        let r, g, b, a;
        if (t < 0.35) {
          const u = t / 0.35;
          r = Math.round(0 + u * 180);
          g = Math.round(230 - u * 170);
          b = Math.round(255 - u * 35);
          a = Math.round(135 - u * 25);
        } else if (t < 0.72) {
          const u = (t - 0.35) / 0.37;
          r = Math.round(180 - u * 130);
          g = Math.round(60 - u * 45);
          b = Math.round(220 - u * 120);
          a = Math.round(110 - u * 50);
        } else {
          const u = (t - 0.72) / 0.28;
          r = Math.round(50 * (1 - u));
          g = Math.round(15 * (1 - u));
          b = Math.round(100 * (1 - u));
          a = Math.round(60 * (1 - u));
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

  updateCityVisuals(pulsePhase = 0) {
    if (!this.ring || this.elements.length === 0) return;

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

    const pulse = 0.5 + 0.5 * Math.sin(pulsePhase * 4.0);
    const windowCol = new THREE.Color();
    const beaconCol = new THREE.Color();
    const accentCol = new THREE.Color();

    for (let i = 0; i < this.elements.length; i++) {
      const z = this.elements[i];
      const meta = this.elemMeta[i];
      const k = this.ring.key(z);
      const h = this._buildingHeight(meta);

      // Transform for building style mesh (origin at y = 0)
      this._dummy.position.set(meta.pos.x, 0, meta.pos.z);
      this._dummy.rotation.set(0, meta.rotY, 0);
      this._dummy.scale.set(meta.scaleX, h, meta.scaleZ);
      this._dummy.updateMatrix();
      const sMesh = this.styleMeshes[meta.style];
      if (sMesh) sMesh.setMatrixAt(meta.localIdx, this._dummy.matrix);

      // Light intensity ∝ N(z)^(-s)
      const rawZeta = Math.pow(meta.norm, -this.s);
      const intensity = Math.min(1.0, Math.pow(rawZeta, 0.34));

      const isInIdeal = idealKeys.has(k);
      const isAssoc = assocKeys.has(k);
      const isSelected = this.selectedElement && this.ring.equals(z, this.selectedElement);

      let showBeacon = false;
      let beaconY = h;
      let showAccent = false;
      let accentY = h * 0.92;

      if (meta.pType === 'unit') {
        windowCol.copy(COLORS.unit).multiplyScalar(0.85 + 0.35 * intensity);
        beaconCol.copy(COLORS.unit).multiplyScalar(1.35);
        showBeacon = true;
        beaconY = 0.28;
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

        const primeBoost = this.layers.primesGlow ? 1.35 : 0.65;
        // Prime windows glow with prime-type light color!
        windowCol.copy(base).multiplyScalar((0.38 + 0.95 * intensity) * primeBoost);
        beaconCol.copy(base).multiplyScalar((0.75 + 1.15 * intensity) * primeBoost);
        showBeacon = true;
        beaconY = h * 1.07; // sits at tip of spire
      } else {
        // Composite buildings: neutral warm office window light + thin colored accent strip
        windowCol.copy(COLORS.warmWindow).multiplyScalar(0.28 + 0.85 * intensity);
        accentCol.setHex(0x4cc9f0).multiplyScalar(0.32 + 0.55 * intensity);
        showAccent = true;
        accentY = meta.omega >= 4 ? h * 0.79 : h * 0.66;
      }

      // Non-unique factorization crimson pulse (Phase 2b)
      if (!this.ring.isUFD && this.layers.nonUfd && meta.isNonUfd) {
        const pf = 0.6 + 0.85 * pulse;
        windowCol.lerp(COLORS.nonUfdPulse, 0.72).multiplyScalar(pf);
        accentCol.copy(COLORS.nonUfdPulse).multiplyScalar(1.4 * pf);
        showAccent = true;
      }

      // Ideal mode highlighting
      if (this.layers.idealMode && this.selectedElement) {
        if (isInIdeal) {
          windowCol.copy(COLORS.idealHighlight).multiplyScalar(1.35);
          beaconCol.copy(COLORS.idealHighlight).multiplyScalar(1.65);
          showBeacon = true;
          beaconY = meta.omega === 0 ? 0.28 : h * 1.04;
        } else {
          windowCol.multiplyScalar(0.14);
          beaconCol.multiplyScalar(0.12);
          accentCol.multiplyScalar(0.12);
        }
      }

      // Associates highlight
      if (this.layers.associates && isAssoc) {
        windowCol.lerp(COLORS.assocHighlight, 0.6).multiplyScalar(1.25);
        beaconCol.copy(COLORS.assocHighlight).multiplyScalar(1.6);
        showBeacon = true;
        beaconY = meta.omega === 0 ? 0.28 : h * 1.06;
      }

      if (isSelected) {
        windowCol.multiplyScalar(1.35);
      }

      if (sMesh) sMesh.setColorAt(meta.localIdx, windowCol);

      // Update beacon sphere
      if (showBeacon) {
        const bScale = meta.omega === 0 ? 1.1 : 1.0 + 0.3 * intensity;
        this._dummy.position.set(meta.pos.x, beaconY, meta.pos.z);
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.scale.setScalar(bScale);
        this._dummy.updateMatrix();
        this.beaconMesh.setMatrixAt(i, this._dummy.matrix);
        this.beaconMesh.setColorAt(i, beaconCol);
      } else {
        this._dummy.position.set(0, -50, 0);
        this._dummy.scale.setScalar(0.0001);
        this._dummy.updateMatrix();
        this.beaconMesh.setMatrixAt(i, this._dummy.matrix);
      }

      // Update composite accent strip
      if (showAccent) {
        this._dummy.position.set(meta.pos.x, accentY, meta.pos.z);
        this._dummy.rotation.set(0, meta.rotY, 0);
        this._dummy.scale.set(meta.scaleX * 1.02, 1, meta.scaleZ * 1.02);
        this._dummy.updateMatrix();
        this.accentMesh.setMatrixAt(i, this._dummy.matrix);
        this.accentMesh.setColorAt(i, accentCol);
      } else {
        this._dummy.position.set(0, -50, 0);
        this._dummy.scale.setScalar(0.0001);
        this._dummy.updateMatrix();
        this.accentMesh.setMatrixAt(i, this._dummy.matrix);
      }
    }

    for (const m of Object.values(this.styleMeshes)) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    this.beaconMesh.instanceMatrix.needsUpdate = true;
    if (this.beaconMesh.instanceColor) this.beaconMesh.instanceColor.needsUpdate = true;
    this.accentMesh.instanceMatrix.needsUpdate = true;
    if (this.accentMesh.instanceColor) this.accentMesh.instanceColor.needsUpdate = true;
  }

  selectElement(elem, flyTo = false) {
    this.selectedElement = elem;
    if (!elem || !this.ring) {
      this.selectionMarker.visible = false;
      this.outlinePass.selectedObjects = [];
      this._clearGroup(this.idealGroup);
      this._clearGroup(this.assocGroup);
      return;
    }

    const idx = this.elemIndexByKey.get(this.ring.key(elem));
    const meta = idx !== undefined ? this.elemMeta[idx] : null;
    const pos = this.ring.layoutPosition(elem);

    this.selectionMarker.position.set(pos.x, 0.04, pos.z);
    this.selectionMarker.visible = true;

    // Position outline proxy mesh to wrap the selected building for OutlinePass
    if (meta && this.archGeos) {
      const h = this._buildingHeight(meta);
      this.outlineProxyMesh.geometry = this.archGeos[meta.style];
      this.outlineProxyMesh.position.set(pos.x, 0, pos.z);
      this.outlineProxyMesh.rotation.set(0, meta.rotY, 0);
      this.outlineProxyMesh.scale.set(meta.scaleX * 1.01, h * 1.005, meta.scaleZ * 1.01);
      this.outlineProxyMesh.updateMatrixWorld();
      this.outlinePass.selectedObjects = [this.outlineProxyMesh];

      // Smooth camera fly-to on click
      if (flyTo) {
        const target = new THREE.Vector3(pos.x, Math.max(0.8, h * 0.45), pos.z);
        const curOffset = this.camera.position.clone().sub(this.controls.target);
        const dist = THREE.MathUtils.clamp(curOffset.length(), 8, 18);
        curOffset.normalize().multiplyScalar(dist);
        curOffset.y = Math.max(5.5, Math.min(13, curOffset.y));
        const endCam = target.clone().add(curOffset);

        this.flyAnim = {
          t: 0,
          duration: 0.75,
          startPos: this.camera.position.clone(),
          endPos: endCam,
          startTarget: this.controls.target.clone(),
          endTarget: target,
        };
      }
    }

    this.updateCityVisuals();
    this._refreshSelectionOverlays();
  }

  _refreshSelectionOverlays() {
    this._clearGroup(this.idealGroup);
    this._clearGroup(this.assocGroup);
    if (!this.selectedElement || !this.ring || this.mode === 'quotient') return;

    // Ideal sublattice thin glowing light trails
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
      multiples.set('0,0', {
        el: { a: 0, b: 0 },
        meta: { pos: { x: 0, z: 0 }, omega: 0 },
        q: { a: 0, b: 0 },
      });

      const lineVerts = [];
      const neighborDirs = [
        [1, 0],
        [0, 1],
      ];
      if (this.ring.id === 'eisenstein') neighborDirs.push([1, 1]);

      for (const [, node] of multiples) {
        const p1 = node.meta.pos;
        const y1 = 0.16;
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
          opacity: 0.78,
        });
        this.idealGroup.add(new THREE.LineSegments(geo, mat));
      }
    }

    // Associates connecting luminous ring
    if (this.layers.associates) {
      const assocs = this.ring.associates(this.selectedElement);
      const pts = [];
      for (const u of assocs) {
        const pos = this.ring.layoutPosition(u);
        pts.push(new THREE.Vector3(pos.x, 0.24, pos.z));
        const ringGeo = new THREE.RingGeometry(0.38, 0.46, 24);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xffe066,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
          toneMapped: false,
        });
        const m = new THREE.Mesh(ringGeo, ringMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(pos.x, 0.05, pos.z);
        this.assocGroup.add(m);
      }
      if (pts.length >= 2) {
        pts.sort((p, q) => Math.atan2(p.z, p.x) - Math.atan2(q.z, q.x));
        pts.push(pts[0].clone());
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({
          color: 0xffe066,
          transparent: true,
          opacity: 0.65,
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
    this.outlinePass.selectedObjects = [];
    this.heatmapMesh.visible = false;
    if (this.streetLampPoints) this.streetLampPoints.visible = false;

    this.mode = 'quotient';
    this.quotientData = quotientData;
    this.quotientFoldT = 0;

    const { h11, h22 } = quotientData.hnf;
    const spacing = Math.max(0.9, Math.min(1.5, 14 / Math.max(h11, h22)));
    const offsetX = ((h11 - 1) * spacing) / 2;
    const offsetZ = ((h22 - 1) * spacing) / 2;

    const classPositions = quotientData.elements.map((el) => ({
      x: el.a * spacing - offsetX,
      z: -(el.b * spacing - offsetZ),
      el,
    }));

    this.quotientTargetPositions = this.elements.map((z) => {
      const cls = quotientData.reduce(z);
      return classPositions[cls.idx];
    });

    // Architectural glowing island platform for the quotient city
    const platW = h11 * spacing + 1.5;
    const platD = h22 * spacing + 1.5;
    const platGeo = new THREE.BoxGeometry(platW, 0.16, platD);
    const platMat = new THREE.MeshStandardMaterial({
      color: 0x0c1528,
      roughness: 0.35,
      metalness: 0.65,
    });
    const plat = new THREE.Mesh(platGeo, platMat);
    plat.position.y = -0.07;
    plat.receiveShadow = true;
    this.quotientGroup.add(plat);

    const borderEdges = new THREE.EdgesGeometry(platGeo);
    const borderLine = new THREE.LineSegments(
      borderEdges,
      new THREE.LineBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.7 })
    );
    borderLine.position.y = -0.07;
    this.quotientGroup.add(borderLine);

    this._initZeroDivisorGraph(quotientData);

    const camDist = Math.max(12, Math.max(platW, platD) * 1.45);
    this.flyAnim = {
      t: 0,
      duration: 0.85,
      startPos: this.camera.position.clone(),
      endPos: new THREE.Vector3(camDist * 0.72, camDist * 0.65, camDist * 0.88),
      startTarget: this.controls.target.clone(),
      endTarget: new THREE.Vector3(0, quotientData.zeroDivisorCount > 0 ? 4.2 : 1.0, 0),
    };
  }

  _initZeroDivisorGraph(qData) {
    this.zdNodes = [];
    this.zdEdges = qData.graphEdges;
    this.zdNodeMeshes = [];
    this.zdEdgeLine = null;

    const n = qData.graphVertices.length;
    if (n === 0) return;

    const baseHeight = 6.2;
    const radius = Math.min(6.4, 1.8 + Math.sqrt(n) * 0.85);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < n; i++) {
      const yNorm = n === 1 ? 0 : 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
      const theta = goldenAngle * i;
      this.zdNodes.push({
        pos: new THREE.Vector3(
          Math.cos(theta) * r * radius,
          baseHeight + yNorm * radius * 0.52,
          Math.sin(theta) * r * radius
        ),
        vel: new THREE.Vector3(),
        elem: qData.graphVertices[i],
      });
    }

    const sphereGeo = new THREE.SphereGeometry(n > 40 ? 0.16 : 0.24, 16, 16);
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff3da6,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.position.copy(this.zdNodes[i].pos);
      this.quotientGroup.add(mesh);
      this.zdNodeMeshes.push(mesh);
    }

    if (this.zdEdges.length > 0) {
      const positions = new Float32Array(this.zdEdges.length * 6);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0x38e8ff,
        transparent: true,
        opacity: 0.58,
      });
      this.zdEdgeLine = new THREE.LineSegments(geo, mat);
      this.quotientGroup.add(this.zdEdgeLine);
    }
  }

  _stepQuotientAnimation(dt, elapsed) {
    if (!this.quotientData) return;

    if (this.quotientFoldT < 1) {
      this.quotientFoldT = Math.min(1, this.quotientFoldT + dt * 1.2);
      const ease = 1 - Math.pow(1 - this.quotientFoldT, 3);

      for (let i = 0; i < this.elements.length; i++) {
        const meta = this.elemMeta[i];
        const target = this.quotientTargetPositions[i];
        const cls = target.el;

        const x = THREE.MathUtils.lerp(meta.pos.x, target.x, ease);
        const z = THREE.MathUtils.lerp(meta.pos.z, target.z, ease);
        const startH = this._buildingHeight(meta);
        const endH = cls.isZero ? 0.6 : cls.isZeroDivisor ? 2.4 : 1.5;
        const h = THREE.MathUtils.lerp(startH, endH, ease);

        const isPrimary = this.elements[i].a === cls.a && this.elements[i].b === cls.b;
        const scaleXZ = isPrimary ? 0.92 : Math.max(0.0001, (1 - ease) * 0.85);
        const scaleY = isPrimary ? h : Math.max(0.0001, h * (1 - ease));

        this._dummy.position.set(x, isPrimary ? 0 : -ease * 0.2, z);
        this._dummy.rotation.set(0, meta.rotY, 0);
        this._dummy.scale.set(scaleXZ, scaleY, scaleXZ);
        this._dummy.updateMatrix();
        const sMesh = this.styleMeshes[meta.style];
        if (sMesh) {
          sMesh.setMatrixAt(meta.localIdx, this._dummy.matrix);
          const c = cls.isZero
            ? COLORS.quotientZero
            : cls.isZeroDivisor
              ? COLORS.quotientZD
              : COLORS.quotientUnit;
          sMesh.setColorAt(meta.localIdx, c);
        }

        // Update beacons for primary classes
        if (isPrimary) {
          this._dummy.position.set(x, h * 1.04, z);
          this._dummy.scale.setScalar(cls.isZeroDivisor ? 1.2 : 0.85);
          this._dummy.updateMatrix();
          this.beaconMesh.setMatrixAt(i, this._dummy.matrix);
          this.beaconMesh.setColorAt(
            i,
            cls.isZero ? COLORS.quotientZero : cls.isZeroDivisor ? COLORS.quotientZD : COLORS.quotientUnit
          );
        } else {
          this._dummy.position.set(0, -50, 0);
          this._dummy.scale.setScalar(0.0001);
          this._dummy.updateMatrix();
          this.beaconMesh.setMatrixAt(i, this._dummy.matrix);
        }

        // Hide composite accent strips during quotient mode
        this._dummy.position.set(0, -50, 0);
        this._dummy.scale.setScalar(0.0001);
        this._dummy.updateMatrix();
        this.accentMesh.setMatrixAt(i, this._dummy.matrix);
      }

      for (const m of Object.values(this.styleMeshes)) {
        if (!m) continue;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
      this.beaconMesh.instanceMatrix.needsUpdate = true;
      if (this.beaconMesh.instanceColor) this.beaconMesh.instanceColor.needsUpdate = true;
      this.accentMesh.instanceMatrix.needsUpdate = true;
    }

    // Step 3D force-directed layout for Zero-Divisor Graph
    const n = this.zdNodes.length;
    if (n === 0) return;

    const center = new THREE.Vector3(0, 6.4, 0);
    const repulsion = n > 40 ? 1.5 : 3.0;
    const springLen = n > 40 ? 2.4 : 2.9;
    const springK = 0.045;
    const gravity = 0.026;
    const damping = 0.86;
    const diff = new THREE.Vector3();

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

    for (let e = 0; e < this.zdEdges.length; e++) {
      const [u, v] = this.zdEdges[e];
      diff.subVectors(this.zdNodes[v].pos, this.zdNodes[u].pos);
      const dist = Math.max(0.01, diff.length());
      const f = (dist - springLen) * springK;
      diff.normalize().multiplyScalar(f);
      this.zdNodes[u].vel.add(diff);
      this.zdNodes[v].vel.sub(diff);
    }

    for (let i = 0; i < n; i++) {
      const node = this.zdNodes[i];
      diff.subVectors(center, node.pos).multiplyScalar(gravity);
      node.vel.add(diff);
      node.vel.multiplyScalar(damping);
      node.pos.add(node.vel);
      if (node.pos.y < 3.4) node.pos.y = 3.4;

      const bob = Math.sin(elapsed * 1.8 + i * 0.7) * 0.05;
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
      if (this.streetLampPoints) this.streetLampPoints.visible = !this.isDay;
      this.updateCityVisuals();
      this._refreshSelectionOverlays();
      this.controls.target.set(0, 1.2, 0);
    }
  }

  // =========================================================================
  // PHASE 5: ANIMATED EUCLIDEAN ALGORITHM (GCD)
  // =========================================================================

  startGcdAnimation(gcdResult, onStepCallback) {
    this.clearGcdAnimation();
    if (!gcdResult || gcdResult.error) return;
    this.mode = 'gcd';

    this.gcdAnim = {
      result: gcdResult,
      stepIndex: 0,
      stepElapsed: 0,
      stepDuration: 1.3,
      onStepCallback: onStepCallback || (() => {}),
      beamMesh: null,
      curve: null,
    };

    this._addGcdPillar(gcdResult.alpha, COLORS.gcdAlpha, 1.0);
    this._addGcdPillar(gcdResult.beta, COLORS.gcdBeta, 1.0);
    this.gcdAnim.onStepCallback(0);
  }

  _addGcdPillar(elem, color, scale = 1.0) {
    const pos = this.ring.layoutPosition(elem);
    const ringGeo = new THREE.RingGeometry(0.42 * scale, 0.58 * scale, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(pos.x, 0.14, pos.z);
    this.gcdGroup.add(ringMesh);

    const beamGeo = new THREE.CylinderGeometry(0.11 * scale, 0.19 * scale, 5.5, 16, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.28,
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

    if (!anim.beamMesh) {
      const orbGeo = new THREE.SphereGeometry(0.24, 16, 16);
      const orbMat = new THREE.MeshBasicMaterial({
        color: COLORS.gcdRem,
        toneMapped: false,
      });
      anim.beamMesh = new THREE.Mesh(orbGeo, orbMat);
      this.gcdGroup.add(anim.beamMesh);

      const start = new THREE.Vector3(fromPos.x, 1.6, fromPos.z);
      const end = new THREE.Vector3(toPos.x, 1.6, toPos.z);
      const mid = start.clone().lerp(end, 0.5);
      mid.y += Math.max(2.6, start.distanceTo(end) * 0.3);

      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      anim.curve = curve;
      const pts = curve.getPoints(36);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({
        color: this.ring.isZero(step.remainder) ? COLORS.gcdFinal : COLORS.gcdRem,
        transparent: true,
        opacity: 0.88,
      });
      this.gcdGroup.add(new THREE.Line(lineGeo, lineMat));
    }

    if (anim.curve && anim.beamMesh) {
      anim.beamMesh.position.copy(anim.curve.getPoint(t));
    }

    if (t >= 1) {
      if (anim.beamMesh) {
        this.gcdGroup.remove(anim.beamMesh);
        anim.beamMesh.geometry.dispose();
        anim.beamMesh.material.dispose();
        anim.beamMesh = null;
      }

      if (this.ring.isZero(step.remainder)) {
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

    // Smooth camera fly-to
    if (this.flyAnim) {
      this.flyAnim.t = Math.min(1, this.flyAnim.t + dt / this.flyAnim.duration);
      const ease = 1 - Math.pow(1 - this.flyAnim.t, 3);
      this.camera.position.lerpVectors(this.flyAnim.startPos, this.flyAnim.endPos, ease);
      this.controls.target.lerpVectors(this.flyAnim.startTarget, this.flyAnim.endTarget, ease);
      if (this.flyAnim.t >= 1) this.flyAnim = null;
    }

    this.controls.update();

    if (this.starfield && !this.isDay) {
      this.starfield.rotation.y = elapsed * 0.004;
    }

    if (this.selectionMarker && this.selectionMarker.visible) {
      const sc = 1 + 0.08 * Math.sin(elapsed * 4.2);
      this.selectionMarker.scale.set(sc, sc, 1);
    }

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
    if (this.envRT) this.envRT.dispose();
    this.renderer.dispose();
  }
}
