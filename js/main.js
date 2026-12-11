/**
 * Gauss City 3D — Main Application Controller
 * Integrates all 5 Phases cleanly.
 */

import { getRing } from './rings/index.js';
import { I18n } from './i18n.js';
import { GaussCityScene } from './scene.js';
import { buildQuotientRing, MAX_QUOTIENT_NORM } from './quotient.js';
import { GaussianMoatView, MOAT_STEP_OPTIONS } from './moat-view.js';
import { runExtendedEuclidean } from './euclidean.js';

const i18n = new I18n('en');

const state = {
  ring: getRing('gaussian'),
  N: 15,
  s: 1.5,
  mode: 'city', // 'city' | 'quotient' | 'moat' | 'gcd'
  layers: {
    primesGlow: true,
    primeTypes: true,
    heatmap: true,
    idealMode: false,
    associates: true,
    nonUfd: true,
  },
  selectedElement: null,
  quotientData: null,
  gcdAlpha: null,
  gcdBeta: null,
  gcdResult: null,
  gcdStepIndex: 0,
};

// DOM References
const $ = (id) => document.getElementById(id);

const els = {
  sceneContainer: $('scene-container'),
  moatOverlay: $('moat-overlay'),
  moatCanvas: $('moat-canvas'),
  controlPanel: $('control-panel'),
  inspectorPanel: $('inspector-panel'),
  cityControls: $('city-controls'),
  moatControls: $('moat-controls'),
  inspectorCity: $('inspector-city'),
  inspectorQuotient: $('inspector-quotient'),
  inspectorGcd: $('inspector-gcd'),

  btnModeCity: $('btn-mode-city'),
  btnModeQuotient: $('btn-mode-quotient'),
  btnModeMoat: $('btn-mode-moat'),
  btnModeGcd: $('btn-mode-gcd'),
  btnLang: $('btn-lang'),
  btnTogglePanel: $('btn-toggle-panel'),

  ringSelect: $('ring-select'),
  sliderN: $('slider-n'),
  valN: $('val-n'),
  sliderS: $('slider-s'),
  valS: $('val-s'),

  chkPrimesGlow: $('chk-primes-glow'),
  chkPrimeTypes: $('chk-prime-types'),
  chkHeatmap: $('chk-heatmap'),
  chkIdeal: $('chk-ideal'),
  chkAssociates: $('chk-associates'),
  chkNonUfd: $('chk-non-ufd'),
  rowNonUfd: $('row-non-ufd'),
  legendNonUfdItem: $('legend-non-ufd-item'),

  zetaValue: $('zeta-value'),
  zetaCount: $('zeta-count'),
  zetaPrincipalBadge: $('zeta-principal-badge'),

  inspectorEmpty: $('inspector-empty'),
  inspectorDetails: $('inspector-details'),
  infoElem: $('info-elem'),
  infoTypeBadge: $('info-type-badge'),
  infoNorm: $('info-norm'),
  infoOmega: $('info-omega'),
  infoIrredWarning: $('info-irred-warning'),
  infoFacLabel: $('info-fac-label'),
  infoFactorizations: $('info-factorizations'),
  infoClassNote: $('info-class-note'),
  infoAssociates: $('info-associates'),
  btnInspectQuotient: $('btn-inspect-quotient'),

  qTitle: $('q-title'),
  qFieldBadge: $('q-field-badge'),
  qStatElems: $('q-stat-elems'),
  qStatUnits: $('q-stat-units'),
  qStatZd: $('q-stat-zd'),
  qStatEdges: $('q-stat-edges'),
  qFieldDesc: $('q-field-desc'),
  btnQuotientBack: $('btn-quotient-back'),

  sliderMoatR: $('slider-moat-r'),
  valMoatR: $('val-moat-r'),
  moatStepButtons: $('moat-step-buttons'),
  moatStatus: $('moat-status'),
  moatStatTotal: $('moat-stat-total'),
  moatStatReach: $('moat-stat-reach'),
  moatStatFar: $('moat-stat-far'),
  moatStatDist: $('moat-stat-dist'),
  btnMoatBack: $('btn-moat-back'),

  gcdNotEuclidean: $('gcd-not-euclidean'),
  gcdActiveArea: $('gcd-active-area'),
  gcdPrompt: $('gcd-prompt'),
  gcdValAlpha: $('gcd-val-alpha'),
  gcdValBeta: $('gcd-val-beta'),
  gcdValRes: $('gcd-val-res'),
  gcdBezoutBox: $('gcd-bezout-box'),
  gcdBezoutEq: $('gcd-bezout-eq'),
  gcdStepsWrap: $('gcd-steps-wrap'),
  gcdStepsList: $('gcd-steps-list'),
  btnGcdReplay: $('btn-gcd-replay'),
  btnGcdReset: $('btn-gcd-reset'),

  toast: $('toast'),
};

let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 3200);
}

// Initialize 3D Scene
const cityScene = new GaussCityScene(els.sceneContainer, {
  onSelectElement(elem) {
    handleElementClick(elem);
  },
});

// Initialize Phase 4 Moat View (lazy compute on first open)
let moatInitialized = false;
const moatView = new GaussianMoatView(
  els.moatCanvas,
  (result) => {
    els.moatStatTotal.textContent = result.totalPrimes.toLocaleString();
    els.moatStatReach.textContent = result.reachableCount.toLocaleString();
    els.moatStatFar.textContent = result.farthest
      ? `${result.farthest.a} + ${result.farthest.b}i`
      : '—';
    els.moatStatDist.textContent = result.maxDistance.toFixed(2);
  },
  (computing) => {
    els.moatStatus.classList.toggle('hidden', !computing);
  }
);

// Build Moat Step Size Buttons
function renderMoatStepButtons() {
  els.moatStepButtons.innerHTML = '';
  for (const opt of MOAT_STEP_OPTIONS) {
    const btn = document.createElement('button');
    btn.className = `step-btn${opt.kSq === moatView.kSq ? ' active' : ''}`;
    btn.textContent = opt.label;
    btn.title = `k ≈ ${opt.approx}`;
    btn.addEventListener('click', () => {
      moatView.compute(moatView.radius, opt.kSq);
      renderMoatStepButtons();
    });
    els.moatStepButtons.appendChild(btn);
  }
}

// =========================================================================
// I18N / RTL
// =========================================================================
function applyTranslations() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    el.textContent = i18n.t(key);
  });
  // Refresh dynamic panels
  if (state.selectedElement) renderElementInspector(state.selectedElement);
  if (state.quotientData) renderQuotientInspector(state.quotientData);
  renderGcdPanel();
}

// =========================================================================
// ZETA PANEL & RING SYNC
// =========================================================================
function updateZetaPanel() {
  const { sum, count } = cityScene.computeZetaPartialSum();
  els.zetaValue.textContent = sum.toFixed(6);
  els.zetaCount.textContent = count.toLocaleString();
  els.zetaPrincipalBadge.classList.toggle('hidden', state.ring.isUFD);
}

function syncRingUI() {
  const isNonUfd = !state.ring.isUFD;
  els.rowNonUfd.classList.toggle('hidden', !isNonUfd);
  els.legendNonUfdItem.classList.toggle('hidden', !isNonUfd);
  els.zetaPrincipalBadge.classList.toggle('hidden', !isNonUfd);
}

function rebuildCity() {
  syncRingUI();
  cityScene.rebuildCity(state.ring, state.N, state.s, state.layers);
  updateZetaPanel();
  if (state.mode === 'gcd') {
    resetGcdSelection();
  }
}

// =========================================================================
// ELEMENT SELECTION & INSPECTOR
// =========================================================================
function handleElementClick(elem) {
  if (state.mode === 'gcd') {
    handleGcdPick(elem);
    return;
  }
  state.selectedElement = elem;
  renderElementInspector(elem);
}

function renderElementInspector(elem) {
  const ring = state.ring;
  els.inspectorEmpty.classList.add('hidden');
  els.inspectorDetails.classList.remove('hidden');

  els.infoElem.textContent = ring.format(elem);
  const norm = ring.norm(elem);
  const omega = ring.omega(elem);
  const pType = ring.primeType(elem);

  els.infoNorm.textContent = norm.toLocaleString();
  els.infoOmega.textContent = String(omega);

  // Badge styling & label
  const badgeMap = {
    unit: { key: 'type_unit', cls: 'unit' },
    ramified: { key: 'type_ramified', cls: 'ramified' },
    split: { key: 'type_split', cls: '' },
    inert: { key: 'type_inert', cls: 'inert' },
    irreducible_not_prime: { key: 'type_irreducible_not_prime', cls: 'irred' },
    composite: { key: 'type_composite', cls: 'composite' },
  };
  const bInfo = badgeMap[pType] || badgeMap.composite;
  els.infoTypeBadge.textContent = i18n.t(bInfo.key);
  els.infoTypeBadge.className = `type-badge ${bInfo.cls}`;

  // Irreducible-but-not-prime warning in Z[√-5]
  els.infoIrredWarning.classList.toggle('hidden', pType !== 'irreducible_not_prime');

  // Factorizations
  const fac = ring.factorize(elem);
  els.infoFacLabel.textContent =
    !ring.isUFD && fac.allFactorizations.length > 1
      ? i18n.t('info_factorizations_all')
      : i18n.t('info_factorization');

  els.infoFactorizations.innerHTML = '';
  if (fac.allFactorizations.length === 0) {
    const div = document.createElement('div');
    div.className = 'fac-pill';
    div.textContent = `${ring.format(elem)} (${i18n.t('type_unit')})`;
    els.infoFactorizations.appendChild(div);
  } else {
    const isMulti = fac.allFactorizations.length > 1;
    for (const f of fac.allFactorizations) {
      const div = document.createElement('div');
      div.className = `fac-pill${isMulti ? ' non-unique' : ''}`;
      div.textContent = `${ring.format(elem)} = ${ring.formatFactorization(f)}`;
      els.infoFactorizations.appendChild(div);
    }
  }

  // Class number h = 2 note in Z[√-5]
  els.infoClassNote.classList.toggle('hidden', ring.isUFD);

  // Associates
  els.infoAssociates.innerHTML = '';
  for (const a of ring.associates(elem)) {
    const chip = document.createElement('span');
    chip.className = 'assoc-chip';
    chip.textContent = ring.format(a);
    els.infoAssociates.appendChild(chip);
  }

  // Direct Quotient button (Phase 3, available in Z[i] with 2 <= N(z) <= 400)
  const canQuotient = ring.supportsQuotient && norm >= 2 && norm <= MAX_QUOTIENT_NORM;
  els.btnInspectQuotient.classList.toggle('hidden', !canQuotient);
}

// =========================================================================
// MODE SWITCHING
// =========================================================================
function setMode(newMode) {
  if (newMode === 'quotient') {
    if (!state.ring.supportsQuotient) {
      showToast(i18n.t('quotient_only_gaussian'));
      return;
    }
    const target = state.selectedElement || { a: 5, b: 0 };
    const norm = state.ring.norm(target);
    if (norm < 2 || norm > MAX_QUOTIENT_NORM) {
      showToast(i18n.t('quotient_limit_error'));
      return;
    }
    state.selectedElement = target;
    const qData = buildQuotientRing(target);
    if (qData.error) {
      showToast(i18n.t('quotient_limit_error'));
      return;
    }
    state.quotientData = qData;
    els.moatOverlay.classList.add('hidden');
    cityScene.setPaused(false);
    cityScene.enterQuotientMode(qData);
    renderQuotientInspector(qData);
  } else if (newMode === 'moat') {
    cityScene.exitQuotientMode(false);
    cityScene.clearGcdAnimation();
    cityScene.setPaused(true);
    els.moatOverlay.classList.remove('hidden');
    requestAnimationFrame(() => {
      moatView.resize();
      if (!moatInitialized) {
        moatInitialized = true;
        moatView.compute(moatView.radius, moatView.kSq);
      }
    });
  } else if (newMode === 'gcd') {
    els.moatOverlay.classList.add('hidden');
    cityScene.setPaused(false);
    cityScene.exitQuotientMode(false);
    resetGcdSelection();
  } else {
    // 'city'
    els.moatOverlay.classList.add('hidden');
    cityScene.setPaused(false);
    cityScene.exitQuotientMode(false);
    cityScene.clearGcdAnimation();
  }

  state.mode = newMode;
  updateModeUI();
}

function updateModeUI() {
  els.btnModeCity.classList.toggle('active', state.mode === 'city');
  els.btnModeQuotient.classList.toggle('active', state.mode === 'quotient');
  els.btnModeMoat.classList.toggle('active', state.mode === 'moat');
  els.btnModeGcd.classList.toggle('active', state.mode === 'gcd');

  els.cityControls.classList.toggle('hidden', state.mode === 'moat');
  els.moatControls.classList.toggle('hidden', state.mode !== 'moat');

  els.inspectorPanel.classList.toggle('hidden', state.mode === 'moat');
  els.inspectorCity.classList.toggle('hidden', state.mode !== 'city');
  els.inspectorQuotient.classList.toggle('hidden', state.mode !== 'quotient');
  els.inspectorGcd.classList.toggle('hidden', state.mode !== 'gcd');
}

// =========================================================================
// PHASE 3: QUOTIENT INSPECTOR
// =========================================================================
function renderQuotientInspector(qData) {
  const zStr = state.ring.format(qData.generator);
  els.qTitle.textContent = `ℤ[i]/(${zStr})`;
  els.qStatElems.textContent = String(qData.elements.length);
  els.qStatUnits.textContent = String(qData.unitCount);
  els.qStatZd.textContent = String(qData.zeroDivisorCount);
  els.qStatEdges.textContent = String(qData.graphEdges.length);

  els.qFieldBadge.textContent = qData.isField ? 'Field' : 'Ring with Zero-Divisors';
  els.qFieldBadge.className = `type-badge ${qData.isField ? 'field-yes' : 'inert'}`;
  els.qFieldDesc.textContent = i18n.t(
    qData.isField ? 'quotient_field_yes' : 'quotient_field_no'
  );
}

// =========================================================================
// PHASE 5: EUCLIDEAN ALGORITHM (GCD)
// =========================================================================
function resetGcdSelection() {
  state.gcdAlpha = null;
  state.gcdBeta = null;
  state.gcdResult = null;
  state.gcdStepIndex = 0;
  cityScene.clearGcdAnimation();
  renderGcdPanel();
}

function handleGcdPick(elem) {
  if (!state.ring.isEuclidean) return;

  if (!state.gcdAlpha) {
    state.gcdAlpha = elem;
    cityScene.selectElement(elem);
    renderGcdPanel();
    return;
  }

  if (!state.gcdBeta) {
    state.gcdBeta = elem;
    const res = runExtendedEuclidean(state.ring, state.gcdAlpha, state.gcdBeta);
    state.gcdResult = res;
    state.gcdStepIndex = 0;
    renderGcdPanel();
    cityScene.startGcdAnimation(res, (stepIdx) => {
      state.gcdStepIndex = stepIdx;
      highlightGcdStep(stepIdx);
    });
    return;
  }

  // Third click starts a fresh pair with this element as alpha
  resetGcdSelection();
  state.gcdAlpha = elem;
  cityScene.selectElement(elem);
  renderGcdPanel();
}

function renderGcdPanel() {
  const ring = state.ring;
  const isEuc = ring.isEuclidean;
  els.gcdNotEuclidean.classList.toggle('hidden', isEuc);
  els.gcdActiveArea.classList.toggle('hidden', !isEuc);
  if (!isEuc) return;

  els.gcdValAlpha.textContent = state.gcdAlpha ? ring.format(state.gcdAlpha) : '—';
  els.gcdValBeta.textContent = state.gcdBeta ? ring.format(state.gcdBeta) : '—';

  if (!state.gcdAlpha) {
    els.gcdPrompt.textContent = i18n.t('gcd_pick_alpha');
    els.gcdPrompt.classList.remove('hidden');
  } else if (!state.gcdBeta) {
    els.gcdPrompt.textContent = i18n.t('gcd_pick_beta');
    els.gcdPrompt.classList.remove('hidden');
  } else {
    els.gcdPrompt.classList.add('hidden');
  }

  if (state.gcdResult && !state.gcdResult.error) {
    const res = state.gcdResult;
    els.gcdValRes.textContent = ring.format(res.gcd);
    els.gcdBezoutBox.classList.remove('hidden');
    els.gcdBezoutEq.textContent =
      `(${ring.formatCompact(res.x)})·(${ring.formatCompact(res.alpha)}) + ` +
      `(${ring.formatCompact(res.y)})·(${ring.formatCompact(res.beta)}) = ${ring.formatCompact(res.gcd)}`;

    els.gcdStepsWrap.classList.remove('hidden');
    els.btnGcdReplay.classList.remove('hidden');
    els.gcdStepsList.innerHTML = '';

    res.steps.forEach((st, idx) => {
      const li = document.createElement('li');
      li.dataset.step = String(idx);
      li.textContent =
        `${ring.formatCompact(st.dividend)} = (${ring.formatCompact(st.quotient)})·(${ring.formatCompact(st.divisor)}) + ${ring.formatCompact(st.remainder)}`;
      els.gcdStepsList.appendChild(li);
    });
    highlightGcdStep(state.gcdStepIndex);
  } else {
    els.gcdValRes.textContent = '—';
    els.gcdBezoutBox.classList.add('hidden');
    els.gcdStepsWrap.classList.add('hidden');
    els.btnGcdReplay.classList.add('hidden');
  }
}

function highlightGcdStep(activeIdx) {
  const items = els.gcdStepsList.querySelectorAll('li');
  items.forEach((li, idx) => {
    li.classList.toggle('active-step', idx === activeIdx);
    li.classList.toggle('done-step', idx < activeIdx);
  });
}

// =========================================================================
// EVENT LISTENERS
// =========================================================================
els.btnModeCity.addEventListener('click', () => setMode('city'));
els.btnModeQuotient.addEventListener('click', () => setMode('quotient'));
els.btnModeMoat.addEventListener('click', () => setMode('moat'));
els.btnModeGcd.addEventListener('click', () => setMode('gcd'));
els.btnInspectQuotient.addEventListener('click', () => setMode('quotient'));
els.btnQuotientBack.addEventListener('click', () => setMode('city'));
els.btnMoatBack.addEventListener('click', () => setMode('city'));

els.btnLang.addEventListener('click', () => {
  i18n.setLang(i18n.lang === 'en' ? 'ar' : 'en');
  applyTranslations();
});

els.btnTogglePanel.addEventListener('click', () => {
  els.controlPanel.classList.toggle('mobile-collapsed');
});

els.ringSelect.addEventListener('change', (e) => {
  state.ring = getRing(e.target.value);
  state.selectedElement = null;
  els.inspectorDetails.classList.add('hidden');
  els.inspectorEmpty.classList.remove('hidden');
  if (state.mode === 'quotient') {
    setMode('city');
  }
  rebuildCity();
});

els.sliderN.addEventListener('input', (e) => {
  state.N = Number(e.target.value);
  els.valN.textContent = String(state.N);
  rebuildCity();
});

els.sliderS.addEventListener('input', (e) => {
  state.s = Number(e.target.value);
  els.valS.textContent = state.s.toFixed(2);
  cityScene.setZetaExponent(state.s);
  updateZetaPanel();
});

const layerBindings = [
  ['chkPrimesGlow', 'primesGlow'],
  ['chkPrimeTypes', 'primeTypes'],
  ['chkHeatmap', 'heatmap'],
  ['chkIdeal', 'idealMode'],
  ['chkAssociates', 'associates'],
  ['chkNonUfd', 'nonUfd'],
];
for (const [elKey, layerKey] of layerBindings) {
  els[elKey].addEventListener('change', (e) => {
    state.layers[layerKey] = e.target.checked;
    cityScene.setLayers(state.layers);
  });
}

// Moat radius slider
let moatDebounce = null;
els.sliderMoatR.addEventListener('input', (e) => {
  const r = Number(e.target.value);
  els.valMoatR.textContent = String(r);
  clearTimeout(moatDebounce);
  moatDebounce = setTimeout(() => {
    moatView.compute(r, moatView.kSq);
  }, 120);
});

window.addEventListener('resize', () => {
  if (state.mode === 'moat') moatView.resize();
});

// GCD buttons
els.btnGcdReset.addEventListener('click', resetGcdSelection);
els.btnGcdReplay.addEventListener('click', () => {
  if (!state.gcdResult) return;
  state.gcdStepIndex = 0;
  cityScene.startGcdAnimation(state.gcdResult, (stepIdx) => {
    state.gcdStepIndex = stepIdx;
    highlightGcdStep(stepIdx);
  });
});

// =========================================================================
// BOOT
// =========================================================================
renderMoatStepButtons();
applyTranslations();
rebuildCity();

// Pre-select 2+i on initial load so the user immediately sees rich inspector data
const initialElem = { a: 2, b: 1 };
cityScene.selectElement(initialElem);
state.selectedElement = initialElem;
renderElementInspector(initialElem);
