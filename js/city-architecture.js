/**
 * Phase 5.5: Procedural Architectural Geometry & Material Textures
 * Builds beveled, multi-tier photorealistic skyscrapers, mid-rise towers,
 * slender prime glass spires, and unit civic plazas — zero external models.
 */

import { THREE, RoundedBoxGeometry, mergeGeometries } from './three-cdn.js';

/**
 * Deterministic PRNG from integer coordinates (a, b) so the skyline is identical across reloads.
 */
export function hashCoords(a, b, salt = 0) {
  let h = (a * 374761393 + b * 668265263 + salt * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

/**
 * Normalize a geometry so mergeGeometries never fails on attribute/index mismatch.
 */
function prepGeo(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  // Keep only position, normal, uv
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      g.deleteAttribute(attr);
    }
  }
  return g;
}

function safeMerge(geos) {
  const prepped = geos.map(prepGeo);
  const merged = mergeGeometries(prepped, false);
  prepped.forEach((g) => g.dispose());
  return merged;
}

/**
 * Generate procedural architectural glass curtain-wall textures:
 * - colorMap: dark architectural glass panes with steel mullions & spandrel slabs
 * - roughnessMap: glossy glass (dark) vs matte concrete/steel frames (bright)
 * - emissiveMap: deterministic lit/unlit window grid glowing softly at night
 */
export function createBuildingTextures(seed = 1) {
  const w = 256;
  const h = 512;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const colCtx = colCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const roughCtx = roughCanvas.getContext('2d');

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const emCtx = emCanvas.getContext('2d');

  // Base concrete/steel frame
  colCtx.fillStyle = '#182032';
  colCtx.fillRect(0, 0, w, h);

  roughCtx.fillStyle = '#c8c8c8'; // matte mullions
  roughCtx.fillRect(0, 0, w, h);

  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, w, h);

  const cols = 8;
  const rows = 24;
  const cellW = w / cols;
  const cellH = h / rows;

  for (let r = 0; r < rows; r++) {
    const floorLitBias = 0.25 + 0.45 * hashCoords(r, seed, 11);
    for (let c = 0; c < cols; c++) {
      const padX = 4;
      const padY = 5;
      const wx = c * cellW + padX;
      const wy = r * cellH + padY;
      const ww = cellW - padX * 2;
      const wh = cellH - padY * 2;

      // Glass pane base color
      const shade = 26 + Math.floor(hashCoords(c, r, seed + 3) * 18);
      colCtx.fillStyle = `rgb(${shade}, ${shade + 10}, ${shade + 24})`;
      colCtx.fillRect(wx, wy, ww, wh);

      // Glossy glass roughness
      roughCtx.fillStyle = '#282828';
      roughCtx.fillRect(wx, wy, ww, wh);

      // Deterministic lit window fraction
      const rnd = hashCoords(c * 13 + seed, r * 7 + seed, 29);
      if (rnd < floorLitBias) {
        const brightness = 155 + Math.floor(hashCoords(c, r, 71) * 100);
        // Slightly warmer or cooler neutral white so tinting via instanceColor works cleanly
        const g = Math.min(255, brightness - 8);
        const b = Math.min(255, brightness - 22);
        emCtx.fillStyle = `rgb(${brightness}, ${g}, ${b})`;
        emCtx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }
    }

    // Spandrel floor slab accent line
    colCtx.fillStyle = '#0f1624';
    colCtx.fillRect(0, r * cellH, w, 3);
  }

  const colorMap = new THREE.CanvasTexture(colCanvas);
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.colorSpace = THREE.SRGBColorSpace;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  return { colorMap, roughnessMap, emissiveMap };
}

/**
 * Generate wet reflective asphalt street texture with lane markings,
 * sidewalks around each city block, and puddle roughness variation.
 */
export function createStreetTextures() {
  const size = 512;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  // Dark asphalt base
  ctx.fillStyle = '#0b101d';
  ctx.fillRect(0, 0, size, size);

  // Subtle asphalt aggregate noise
  for (let i = 0; i < 4000; i++) {
    const x = Math.floor(hashCoords(i, 1, 5) * size);
    const y = Math.floor(hashCoords(i, 2, 9) * size);
    const v = 12 + Math.floor(hashCoords(i, 3, 13) * 14);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 9})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Sidewalk pad in center of each tile (building block footprint)
  const margin = 76;
  ctx.fillStyle = '#141c2f';
  ctx.fillRect(margin, margin, size - margin * 2, size - margin * 2);
  ctx.strokeStyle = '#263450';
  ctx.lineWidth = 5;
  ctx.strokeRect(margin, margin, size - margin * 2, size - margin * 2);

  // Dashed street lane markings along tile edges
  ctx.strokeStyle = 'rgba(130, 175, 220, 0.28)';
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 18]);
  // Horizontal street centerline
  ctx.beginPath();
  ctx.moveTo(0, 18);
  ctx.lineTo(size, 18);
  ctx.moveTo(0, size - 18);
  ctx.lineTo(size, size - 18);
  // Vertical street centerline
  ctx.moveTo(18, 0);
  ctx.lineTo(18, size);
  ctx.moveTo(size - 18, 0);
  ctx.lineTo(size - 18, size);
  ctx.stroke();
  ctx.setLineDash([]);

  // Wet puddle roughness map: darker = mirror-like wet puddle, lighter = damp asphalt
  rCtx.fillStyle = '#8e8e8e';
  rCtx.fillRect(0, 0, size, size);

  // Sidewalk slightly drier
  rCtx.fillStyle = '#b4b4b4';
  rCtx.fillRect(margin, margin, size - margin * 2, size - margin * 2);

  // Organic wet puddles on the streets
  for (let i = 0; i < 18; i++) {
    const px = hashCoords(i, 10, 41) * size;
    const py = hashCoords(i, 20, 47) * size;
    const pr = 22 + hashCoords(i, 30, 53) * 52;
    const grad = rCtx.createRadialGradient(px, py, 2, px, py, pr);
    grad.addColorStop(0, 'rgba(18, 18, 18, 0.92)');
    grad.addColorStop(0.65, 'rgba(42, 42, 42, 0.6)');
    grad.addColorStop(1, 'rgba(142, 142, 142, 0)');
    rCtx.fillStyle = grad;
    rCtx.beginPath();
    rCtx.arc(px, py, pr, 0, Math.PI * 2);
    rCtx.fill();
  }

  const colorMap = new THREE.CanvasTexture(colCanvas);
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 8;

  return { colorMap, roughnessMap };
}

/**
 * Create a soft radial glow texture for street lamp sprites.
 */
export function createGlowSpriteTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  g.addColorStop(0, 'rgba(255, 240, 200, 1)');
  g.addColorStop(0.28, 'rgba(255, 205, 120, 0.72)');
  g.addColorStop(0.65, 'rgba(255, 165, 70, 0.18)');
  g.addColorStop(1, 'rgba(255, 150, 50, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Build the 4 normalized architectural building style geometries (height normalized to y in [0, 1],
 * except unit plazas which sit at fixed ground scale).
 * Returns { unit, prime, midrise, skyscraper, beacon, accent }
 * where each body geometry has origin at y = 0 (ground level) and top at y = 1.
 */
export function createArchitecturalGeometries(isHex = false) {
  const segs = 1; // crisp architectural chamfer with 4x fewer triangles

  // 1. UNIT PLAZA / FOUNTAIN (Ω = 0)
  const unitParts = [];
  const plinth = isHex
    ? new THREE.CylinderGeometry(0.36, 0.39, 0.1, 6)
    : new RoundedBoxGeometry(0.66, 0.1, 0.66, segs, 0.03);
  plinth.translate(0, 0.05, 0);
  unitParts.push(plinth);

  const basinRim = new THREE.TorusGeometry(0.21, 0.035, 6, isHex ? 6 : 12);
  basinRim.rotateX(Math.PI / 2);
  basinRim.translate(0, 0.11, 0);
  unitParts.push(basinRim);

  const fountainCore = new THREE.CylinderGeometry(0.05, 0.08, 0.16, 8);
  fountainCore.translate(0, 0.16, 0);
  unitParts.push(fountainCore);
  const unitGeo = safeMerge(unitParts);
  unitParts.forEach((g) => g.dispose());

  // 2. PRIME GLASS SPIRE TOWER (Ω = 1) — normalized height 1.0
  const primeParts = [];
  const pPodium = isHex
    ? new THREE.CylinderGeometry(0.31, 0.33, 0.16, 6)
    : new RoundedBoxGeometry(0.56, 0.16, 0.56, segs, 0.035);
  pPodium.translate(0, 0.08, 0);
  primeParts.push(pPodium);

  const pShaft = isHex
    ? new THREE.CylinderGeometry(0.21, 0.24, 0.62, 6)
    : new RoundedBoxGeometry(0.4, 0.62, 0.4, segs, 0.04);
  pShaft.translate(0, 0.16 + 0.31, 0);
  primeParts.push(pShaft);

  const pCrown = isHex
    ? new THREE.CylinderGeometry(0.12, 0.2, 0.11, 6)
    : new RoundedBoxGeometry(0.28, 0.11, 0.28, segs, 0.03);
  pCrown.translate(0, 0.78 + 0.055, 0);
  primeParts.push(pCrown);

  // Slender antenna spire reaching y = 1.08
  const pSpire = new THREE.CylinderGeometry(0.012, 0.028, 0.22, 8);
  pSpire.translate(0, 0.89 + 0.11, 0);
  primeParts.push(pSpire);

  const primeGeo = safeMerge(primeParts);
  primeParts.forEach((g) => g.dispose());

  // 3. MID-RISE TOWER (Ω = 2–3) — base podium + 2 stepped setbacks + vertical fins
  const midParts = [];
  const mPodium = isHex
    ? new THREE.CylinderGeometry(0.34, 0.36, 0.14, 6)
    : new RoundedBoxGeometry(0.62, 0.14, 0.62, segs, 0.03);
  mPodium.translate(0, 0.07, 0);
  midParts.push(mPodium);

  const mTier1 = isHex
    ? new THREE.CylinderGeometry(0.28, 0.3, 0.52, 6)
    : new RoundedBoxGeometry(0.52, 0.52, 0.52, segs, 0.035);
  mTier1.translate(0, 0.14 + 0.26, 0);
  midParts.push(mTier1);

  // Balcony / ledge collar
  const mLedge = isHex
    ? new THREE.CylinderGeometry(0.31, 0.31, 0.03, 6)
    : new RoundedBoxGeometry(0.56, 0.03, 0.56, 1, 0.01);
  mLedge.translate(0, 0.66, 0);
  midParts.push(mLedge);

  const mTier2 = isHex
    ? new THREE.CylinderGeometry(0.22, 0.24, 0.31, 6)
    : new RoundedBoxGeometry(0.4, 0.31, 0.4, segs, 0.03);
  mTier2.translate(0, 0.675 + 0.155, 0);
  midParts.push(mTier2);

  // Vertical architectural fins on sides
  if (!isHex) {
    for (const sx of [-0.27, 0.27]) {
      const fin = new THREE.BoxGeometry(0.03, 0.5, 0.14);
      fin.translate(sx, 0.39, 0);
      midParts.push(fin);
    }
  }

  const midriseGeo = safeMerge(midParts);
  midParts.forEach((g) => g.dispose());

  // 4. SKYSCRAPER (Ω >= 4) — podium + 3 narrowing setbacks + crown ribs + mechanical unit
  const skyParts = [];
  const sPodium = isHex
    ? new THREE.CylinderGeometry(0.36, 0.38, 0.11, 6)
    : new RoundedBoxGeometry(0.66, 0.11, 0.66, segs, 0.03);
  sPodium.translate(0, 0.055, 0);
  skyParts.push(sPodium);

  const sTier1 = isHex
    ? new THREE.CylinderGeometry(0.31, 0.33, 0.38, 6)
    : new RoundedBoxGeometry(0.58, 0.38, 0.58, segs, 0.035);
  sTier1.translate(0, 0.11 + 0.19, 0);
  skyParts.push(sTier1);

  const sTier2 = isHex
    ? new THREE.CylinderGeometry(0.25, 0.27, 0.3, 6)
    : new RoundedBoxGeometry(0.46, 0.3, 0.46, segs, 0.03);
  sTier2.translate(0, 0.49 + 0.15, 0);
  skyParts.push(sTier2);

  const sTier3 = isHex
    ? new THREE.CylinderGeometry(0.18, 0.2, 0.17, 6)
    : new RoundedBoxGeometry(0.34, 0.17, 0.34, segs, 0.025);
  sTier3.translate(0, 0.79 + 0.085, 0);
  skyParts.push(sTier3);

  // Rooftop mechanical penthouse + helipad ring
  const sMech = new RoundedBoxGeometry(0.16, 0.045, 0.16, 1, 0.01);
  sMech.translate(0, 0.96 + 0.0225, 0);
  skyParts.push(sMech);

  const sHeli = new THREE.TorusGeometry(0.11, 0.012, 6, 16);
  sHeli.rotateX(Math.PI / 2);
  sHeli.translate(0, 1.008, 0);
  skyParts.push(sHeli);

  const skyscraperGeo = safeMerge(skyParts);
  skyParts.forEach((g) => g.dispose());

  // 5. Beacon / accent strip geometry (sits on top of towers)
  const beaconSphere = new THREE.SphereGeometry(0.068, 12, 12);
  const accentCollar = isHex
    ? new THREE.CylinderGeometry(0.24, 0.24, 0.06, 6)
    : new RoundedBoxGeometry(0.42, 0.055, 0.42, 1, 0.015);

  return {
    unit: unitGeo,
    prime: primeGeo,
    midrise: midriseGeo,
    skyscraper: skyscraperGeo,
    beacon: beaconSphere,
    accent: accentCollar,
  };
}
