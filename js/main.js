/**
 * Gauss City 3D — Main Application Controller
 * Integrates Phases 1–6 (Core City, Ring Switcher, Quotient Ring, Gaussian Moat,
 * Animated Euclidean GCD, Photorealistic City Controls, and Critical Strip / RH).
 */

import { getRing } from './rings/index.js';
import { I18n } from './i18n.js';
import { GaussCityScene } from './scene.js';
import { buildQuotientRing, MAX_QUOTIENT_NORM } from './quotient.js';
import { GaussianMoatView, MOAT_STEP_OPTIONS } from './moat-view.js';
import { runExtendedEuclidean } from './euclidean.js';
import { CriticalStripView } from './critical-strip.js';
import { runMillerTest } from './miller.js';

const i18n = new I18n('en');

const state = {
  ring: getRing('gaussian'),
  N: 15,
  s: 1.5,
  quality: 'medium',
  isDay: false,
  mode: 'city', // 'city' | 'quotient' | 'moat' | 'gcd' | 'critical'
  layers: {
    primesGlow: true,
    primeTypes: true,
    heatmap: false,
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

const $ = (id) => document.getElementById(id);

const els = {
  sceneContainer: $('scene-container'),
  hoverLabel: $('hover-label'),
  moatOverlay: $('moat-overlay'),
  moatCanvas: $('moat-canvas'),
  csOverlay: $('critical-strip-overlay'),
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
  btnModeCritical: $('btn-mode-critical'),
  btnDayNight: $('btn-day-night'),
  btnLang: $('btn-lang'),
  btnTogglePanel: $('btn-toggle-panel'),

  ringSelect: $('ring-select'),
  qualitySelect: $('quality-select'),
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

  // Phase 6 Critical Strip elements
  csLandscape: $('cs-landscape'),
  csLineCanvas: $('cs-line-canvas'),
  csRaceCanvas: $('cs-race-canvas'),
  csBiasCanvas: $('cs-bias-canvas'),
  csStatus: $('cs-status'),
  sliderCsT: $('slider-cs-t'),
  valCsT: $('val-cs-t'),
  sliderCsC: $('slider-cs-c'),
  valCsC: $('val-cs-c'),
  csZetaZerosList: $('cs-zeta-zeros-list'),
  csBetaZerosList: $('cs-beta-zeros-list'),
  btnCsBack: $('btn-cs-back'),

  millerInput: $('miller-input'),
  btnMillerRun: $('btn-miller-run'),
  btnMillerNorm: $('btn-miller-norm'),
  millerOutput: $('miller-output'),

  toast: $('toast'),
};

let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 3200);
}

// Initialize Photorealistic 3D City Scene
const cityScene = new GaussCityScene(els.sceneContainer, {
  onSelectElement(elem) {
    handleElementClick(elem);
  },
  onHoverElement(elem, cx, cy) {
    if (!elem || state.mode === 'quotient' || state.mode === 'moat' || state.mode === 'critical') {
      els.hoverLabel.classList.add('hidden');
      return;
    }
    const r = state.ring;
    els.hoverLabel.textContent = `${r.format(elem)}  ·  N=${r.norm(elem)}  ·  Ω=${r.omega(elem)}`;
    els.hoverLabel.style.left = `${cx}px`;
    els.hoverLabel.style.top = `${cy}px`;
    els.hoverLabel.classList.remove('hidden');
  },
});

// Phase 4: Moat View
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

// Phase 6: Critical Strip View (lazy computed on first open)
let csInitialized = false;
const csView = new CriticalStripView(
  {
    landscapeContainer: els.csLandscape,
    lineCanvas: els.csLineCanvas,
    raceCanvas: els.csRaceCanvas,
    biasCanvas: els.csBiasCanvas,
  },
  {
    onStatus(computing) {
      els.csStatus.classList.toggle('hidden', !computing);
    },
    onZerosUpdated(data) {
      els.csZetaZerosList.innerHTML = '';
      for (const z of data.zetaZeros) {
        const s = document.createElement('span');
        s.className = 'zero-chip zeta';
        s.textContent = z.t.toFixed(6);
        els.csZetaZerosList.appendChild(s);
      }
      els.csBetaZerosList.innerHTML = '';
      for (const b of data.betaZeros) {
        const s = document.createElement('span');
        s.className = 'zero-chip beta';
        s.textContent = b.t.toFixed(6);
        els.csBetaZerosList.appendChild(s);
      }
    },
  }
);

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
  els.btnDayNight.textContent = i18n.t(state.isDay ? 'night_mode' : 'day_mode');
  els.millerInput.placeholder = i18n.t('miller_placeholder');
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

  els.infoIrredWarning.classList.toggle('hidden', pType !== 'irreducible_not_prime');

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

  els.infoClassNote.classList.toggle('hidden', ring.isUFD);

  els.infoAssociates.innerHTML = '';
  for (const a of ring.associates(elem)) {
    const chip = document.createElement('span');
    chip.className = 'assoc-chip';
    chip.textContent = ring.format(a);
    els.infoAssociates.appendChild(chip);
  }

  const canQuotient = ring.supportsQuotient && norm >= 2 && norm <= MAX_QUOTIENT_NORM;
  els.btnInspectQuotient.classList.toggle('hidden', !canQuotient);
}

// =========================================================================
// MODE SWITCHING
// =========================================================================
function setMode(newMode) {
  els.hoverLabel.classList.add('hidden');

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
    els.csOverlay.classList.add('hidden');
    csView.setPaused(true);
    cityScene.setPaused(false);
    cityScene.enterQuotientMode(qData);
    renderQuotientInspector(qData);
  } else if (newMode === 'moat') {
    cityScene.exitQuotientMode(false);
    cityScene.clearGcdAnimation();
    cityScene.setPaused(true);
    csView.setPaused(true);
    els.csOverlay.classList.add('hidden');
    els.moatOverlay.classList.remove('hidden');
    requestAnimationFrame(() => {
      moatView.resize();
      if (!moatInitialized) {
        moatInitialized = true;
        moatView.compute(moatView.radius, moatView.kSq);
      }
    });
  } else if (newMode === 'critical') {
    cityScene.exitQuotientMode(false);
    cityScene.clearGcdAnimation();
    cityScene.setPaused(true);
    els.moatOverlay.classList.add('hidden');
    els.csOverlay.classList.remove('hidden');
    requestAnimationFrame(() => {
      csView.setPaused(false);
      if (!csInitialized) {
        csInitialized = true;
        csView.computeStrip(csView.tMax);
        csView.ensurePrimeData();
        runMillerUI();
      }
    });
  } else if (newMode === 'gcd') {
    els.moatOverlay.classList.add('hidden');
    els.csOverlay.classList.add('hidden');
    csView.setPaused(true);
    cityScene.setPaused(false);
    cityScene.exitQuotientMode(false);
    resetGcdSelection();
  } else {
    els.moatOverlay.classList.add('hidden');
    els.csOverlay.classList.add('hidden');
    csView.setPaused(true);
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
  els.btnModeCritical.classList.toggle('active', state.mode === 'critical');

  const isCritical = state.mode === 'critical';
  els.controlPanel.classList.toggle('hidden', isCritical);
  els.inspectorPanel.classList.toggle('hidden', isCritical || state.mode === 'moat');

  els.cityControls.classList.toggle('hidden', state.mode === 'moat');
  els.moatControls.classList.toggle('hidden', state.mode !== 'moat');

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
    cityScene.selectElement(elem, false);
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

  resetGcdSelection();
  state.gcdAlpha = elem;
  cityScene.selectElement(elem, false);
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
// PHASE 6: MILLER PRIMALITY TOOL
// =========================================================================
function runMillerUI() {
  const raw = els.millerInput.value;
  const res = runMillerTest(raw);
  els.millerOutput.classList.remove('hidden');

  if (res.error) {
    els.millerOutput.innerHTML = `<div class="miller-verdict composite">Invalid input (enter a positive integer up to 40 digits).</div>`;
    return;
  }

  const verdictText = res.isPrime ? i18n.t('miller_prime') : i18n.t('miller_composite');
  const witnessHtml = res.witness
    ? ` &nbsp;·&nbsp; ${i18n.t('miller_witness')}: <strong class="mono">${res.witness}</strong>`
    : '';

  const basePills = res.basesTried
    .map((b) => `<span class="base-pill${b.passed ? '' : ' fail'}">a=${b.a}${b.passed ? ' ✓' : ' ✗'}</span>`)
    .join('');
  const extraNote =
    res.totalBasesTested > res.basesTried.length
      ? `<span class="base-pill">… +${res.totalBasesTested - res.basesTried.length} more bases passed</span>`
      : '';

  els.millerOutput.innerHTML = `
    <div class="miller-verdict ${res.isPrime ? 'prime' : 'composite'}">${verdictText}</div>
    <div class="info-note" style="margin-bottom:4px">
      n = <span class="mono">${res.n}</span> &nbsp;·&nbsp;
      ${i18n.t('miller_bound')}: <strong class="mono">${res.bound}</strong> &nbsp;·&nbsp;
      ${i18n.t('miller_bases_tested')}: <strong class="mono">${res.totalBasesTested}</strong>${witnessHtml}
    </div>
    <div class="miller-bases">${basePills}${extraNote}</div>
  `;
}

// =========================================================================
// EVENT LISTENERS
// =========================================================================
els.btnModeCity.addEventListener('click', () => setMode('city'));
els.btnModeQuotient.addEventListener('click', () => setMode('quotient'));
els.btnModeMoat.addEventListener('click', () => setMode('moat'));
els.btnModeGcd.addEventListener('click', () => setMode('gcd'));
els.btnModeCritical.addEventListener('click', () => setMode('critical'));
els.btnInspectQuotient.addEventListener('click', () => setMode('quotient'));
els.btnQuotientBack.addEventListener('click', () => setMode('city'));
els.btnMoatBack.addEventListener('click', () => setMode('city'));
els.btnCsBack.addEventListener('click', () => setMode('city'));

els.btnDayNight.addEventListener('click', () => {
  state.isDay = !state.isDay;
  cityScene.setDayMode(state.isDay);
  els.btnDayNight.textContent = i18n.t(state.isDay ? 'night_mode' : 'day_mode');
});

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
  if (state.mode === 'quotient') setMode('city');
  rebuildCity();
});

els.qualitySelect.addEventListener('change', (e) => {
  state.quality = e.target.value;
  cityScene.setQuality(state.quality);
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

// Critical Strip sliders & Miller tool
let csDebounce = null;
els.sliderCsT.addEventListener('input', (e) => {
  const T = Number(e.target.value);
  els.valCsT.textContent = String(T);
  clearTimeout(csDebounce);
  csDebounce = setTimeout(() => csView.computeStrip(T), 120);
});

els.sliderCsC.addEventListener('input', (e) => {
  const c = Number(e.target.value);
  els.valCsC.textContent = c.toFixed(2);
  csView.setBandC(c);
});

els.btnMillerRun.addEventListener('click', runMillerUI);
els.millerInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') runMillerUI();
});

document.querySelectorAll('[data-miller-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    els.millerInput.value = btn.getAttribute('data-miller-preset');
    runMillerUI();
  });
});

els.btnMillerNorm.addEventListener('click', () => {
  const elem = state.selectedElement || { a: 2, b: 1 };
  const norm = state.ring.norm(elem);
  els.millerInput.value = String(norm);
  runMillerUI();
});

window.addEventListener('resize', () => {
  if (state.mode === 'moat') moatView.resize();
  if (state.mode === 'critical') csView.resize();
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

// Optional URL hash/query params for quick deep-linking or preview verification (?ring=eisenstein&mode=quotient)
function applyUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const ringParam = params.get('ring');
  if (ringParam && ['gaussian', 'eisenstein', 'sqrt5'].includes(ringParam)) {
    state.ring = getRing(ringParam);
    els.ringSelect.value = ringParam;
  }
  const dayParam = params.get('day');
  if (dayParam === '1') {
    state.isDay = true;
    cityScene.setDayMode(true);
  }
}

// =========================================================================
// BOOT
// =========================================================================
applyUrlParams();
renderMoatStepButtons();
applyTranslations();
rebuildCity();

const initialElem = state.ring.id === 'sqrt5' ? { a: 6, b: 0 } : { a: 2, b: 1 };
cityScene.selectElement(initialElem, false);
state.selectedElement = initialElem;
renderElementInspector(initialElem);

const urlMode = new URLSearchParams(window.location.search).get('mode');
if (urlMode && ['quotient', 'moat', 'gcd', 'critical'].includes(urlMode)) {
  if (urlMode === 'quotient') {
    state.selectedElement = { a: 5, b: 0 };
  }
  setMode(urlMode);
}
