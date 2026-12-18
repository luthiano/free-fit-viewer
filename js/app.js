/**
 * Free FIT Viewer - Main UI controller (100% client-side, bilingual pt-BR / en)
 * Supports .fit, .fit.gz, .tcx, .tcx.gz, .gpx (and .gpx.gz), Save to Google Calendar (URL),
 * Clean/Anonymous GPX Converter, Shareable PNG Workout Cards, and Side-by-Side Comparison.
 *
 * Notice: .FIT and .TCX are formats of Garmin International, Inc. .GPX is an open XML schema
 * maintained by TopoGrafix. Google Drive™ and Google Calendar™ are trademarks of Google LLC.
 */
import {
  computeHrZones,
  formatDuration,
  formatPace
} from './fit-parser.js';
import {
  parseWorkoutArrayBuffer,
  stripWorkoutExtension
} from './workout-parsers.js';
import { generateSampleFitBuffer } from './sample-fit.js';
import {
  renderRouteSvg,
  renderTelemetryChart,
  renderCompareTelemetryChart
} from './charts.js';
import {
  buildGoogleCalendarUrl,
  buildSanitizedGpx,
  trimGpsPointsByMeters
} from './exporters.js';
import { renderShareCardToCanvas } from './share-card.js';
import {
  buildComparisonKpis,
  buildComparisonSplits
} from './compare.js';
import {
  getGoogleConfig,
  parseDriveOpenState,
  preloadGoogleIdentity,
  acquireSilentDriveToken,
  hasActiveDriveSession,
  clearDriveSession,
  onDriveSessionChange,
  requestDriveAccessToken,
  fetchDriveFitFile,
  openGoogleDrivePicker
} from './drive-integration.js';
import {
  initLang,
  getLang,
  setLang,
  t,
  formatDecimal,
  formatDateLocale,
  getSportLabel,
  getSubSportLabel,
  getZoneName,
  applyStaticTranslations
} from './i18n.js';

const state = {
  activities: [],
  activeIdx: -1,
  activeMetric: 'hr',
  maxHr: 185,
  privacyTrim: true,
  pendingDriveState: null,
  pendingDriveRetry: false,
  lastStatus: null,

  // Side-by-side comparison state
  compareMode: false,
  compareIdxA: 0,
  compareIdxB: 1,
  compareMetric: 'hr',

  // Share Card modal state
  shareFormat: 'story',
  shareTheme: 'dark',
  sharePrivacyTrim: true,
  shareWatermark: true
};

const els = {};

function $(id) {
  return document.getElementById(id);
}

function showStatus(keyOrMessage, type = 'info', vars = null) {
  const text = vars !== null ? t(keyOrMessage, vars) : keyOrMessage;
  state.lastStatus = vars !== null ? { key: keyOrMessage, type, vars } : { raw: keyOrMessage, type };
  els.statusBanner.textContent = text;
  els.statusBanner.className = `status-banner status-${type}`;
  els.statusBanner.hidden = false;
}

function refreshStatusLanguage() {
  if (!state.lastStatus || els.statusBanner.hidden) return;
  if (state.lastStatus.key) {
    els.statusBanner.textContent = t(state.lastStatus.key, state.lastStatus.vars);
  }
}

function hideStatus() {
  state.lastStatus = null;
  els.statusBanner.hidden = true;
}

function updateThemeToggleLabel() {
  const isDark = document.documentElement.classList.contains('theme-dark');
  els.themeToggle.textContent = isDark ? t('themeLight') : t('themeDark');
  els.themeToggle.setAttribute('aria-label', t('themeToggleLabel'));
}

function setTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.classList.toggle('theme-dark', isDark);
  updateThemeToggleLabel();
  localStorage.setItem('ffv_theme', theme);
}

function initTheme() {
  const saved = localStorage.getItem('ffv_theme');
  if (saved === 'dark' || saved === 'light') {
    setTheme(saved);
  } else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    setTheme('dark');
  } else {
    setTheme('light');
  }
}

function formatLocalizedPace(speedMs, isRunning) {
  const formatted = formatPace(speedMs, isRunning);
  if (getLang() === 'en') return formatted.replace(',', '.');
  return formatted;
}

async function addParsedActivity(buffer, fileName, source = 'local', driveMeta = null) {
  const activity = await parseWorkoutArrayBuffer(buffer, fileName);
  activity.source = source;
  if (driveMeta?.id) {
    activity.driveFileId = driveMeta.id;
    activity.driveUrl = `https://drive.google.com/file/d/${encodeURIComponent(driveMeta.id)}/view`;
  }

  state.activities.push(activity);
  state.activeIdx = state.activities.length - 1;

  if (state.activities.length === 2) {
    state.compareIdxA = 0;
    state.compareIdxB = 1;
  } else if (state.activities.length > 2) {
    state.compareIdxB = state.activeIdx;
    if (state.compareIdxA === state.compareIdxB) {
      state.compareIdxA = Math.max(0, state.activeIdx - 1);
    }
  }

  if (activity.meta.hasHr) state.activeMetric = 'hr';
  else if (activity.records.some((r) => r.speedMs)) state.activeMetric = 'pace';
  else if (activity.meta.hasAltitude) state.activeMetric = 'altitude';
  else state.activeMetric = 'cadence';

  renderAll();
}

async function handleLocalFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  hideStatus();

  let loaded = 0;
  const errors = [];

  for (const file of files) {
    try {
      const buffer = await file.arrayBuffer();
      await addParsedActivity(buffer, file.name, 'local');
      loaded++;
    } catch (err) {
      errors.push(`${file.name}: ${err.message}`);
    }
  }

  if (errors.length) {
    showStatus('statusLocalErrors', 'error', { errors: errors.join(' | ') });
  } else if (loaded > 1) {
    showStatus('statusLocalMultiLoaded', 'success', { count: loaded });
  }
}

function showDrivePendingBar(driveState, isRetry = false) {
  if (!driveState || !driveState.ids.length) {
    els.drivePendingBar.hidden = true;
    return;
  }
  state.pendingDriveState = driveState;
  state.pendingDriveRetry = isRetry;
  els.drivePendingText.textContent = isRetry
    ? t('drivePendingRetry')
    : t('drivePendingDefault', { count: driveState.ids.length });
  els.drivePendingBar.hidden = false;
}

function hideDrivePendingBar() {
  els.drivePendingBar.hidden = true;
}

function updateDriveSessionUi() {
  if (!els.btnDriveDisconnect) return;
  els.btnDriveDisconnect.hidden = !hasActiveDriveSession();
}

async function loadDriveFilesWithToken(driveState, token, { silentFallback = false } = {}) {
  let loaded = 0;
  const errors = [];
  let authFailed = false;

  for (const fileId of driveState.ids) {
    try {
      const resKey = driveState.resourceKeys?.[fileId] || null;
      const result = await fetchDriveFitFile(fileId, resKey, {
        token,
        loginHint: driveState.userId || null
      });
      await addParsedActivity(result.buffer, result.name, 'google-drive', { id: result.id || fileId });
      loaded++;
    } catch (err) {
      if (err.httpStatus === 401 || err.httpStatus === 403 || err.httpStatus === 404) {
        authFailed = true;
      }
      errors.push(err.message);
    }
  }

  updateDriveSessionUi();

  if (errors.length) {
    if (silentFallback && authFailed) {
      clearDriveSession({ broadcast: true, revoke: false });
      showDrivePendingBar(driveState, false);
      hideStatus();
      preloadGoogleIdentity();
      return false;
    }
    showDrivePendingBar(driveState, true);
    showStatus('statusDriveError', 'error', { errors: errors.join(' | ') });
    return false;
  }

  if (loaded > 0) {
    state.pendingDriveState = null;
    state.pendingDriveRetry = false;
    hideDrivePendingBar();
    showStatus('statusDriveLoaded', 'success', { count: loaded });
    els.dashboard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return true;
  }

  return false;
}

async function loadDriveFilesFromState(driveState, { prompt = '' } = {}) {
  if (!driveState || !driveState.ids.length) return;
  showStatus('statusDriveConnecting', 'info', { count: driveState.ids.length });

  let token;
  try {
    token = await requestDriveAccessToken({
      prompt,
      loginHint: driveState.userId || null
    });
  } catch (err) {
    if (err.message === 'GOOGLE_CLIENT_ID_MISSING') {
      showStatus('statusDriveUnavailable', 'warn', {});
      return;
    }
    showDrivePendingBar(driveState, true);
    showStatus('statusDriveError', 'error', { errors: err.message });
    return;
  }

  await loadDriveFilesWithToken(driveState, token, { silentFallback: false });
}

async function tryAutoOpenDriveState(driveState) {
  const silentToken = await acquireSilentDriveToken(driveState.userId || null);
  if (silentToken) {
    showStatus('statusDriveAutoConnecting', 'info', { count: driveState.ids.length });
    await loadDriveFilesWithToken(driveState, silentToken, { silentFallback: true });
    return;
  }

  showDrivePendingBar(driveState, false);
  preloadGoogleIdentity();
}

async function handleDriveButtonClick() {
  const cfg = getGoogleConfig();
  if (!cfg.clientId) {
    showStatus('statusDriveUnavailable', 'warn', {});
    return;
  }

  if (!cfg.apiKey) {
    try {
      showStatus('statusDriveInstallConnecting', 'info', {});
      await requestDriveAccessToken({ prompt: 'consent' });
      showStatus('statusDriveInstallDone', 'success', {});
    } catch (err) {
      showStatus('statusDriveGenericError', 'error', { error: err.message });
    }
    return;
  }

  try {
    showStatus('statusDrivePickerOpening', 'info', {});
    const picked = await openGoogleDrivePicker();
    if (!picked.length) {
      hideStatus();
      return;
    }
    await loadDriveFilesFromState({
      action: 'open',
      ids: picked.map((d) => d.id),
      resourceKeys: Object.fromEntries(
        picked.filter((d) => d.resourceKey).map((d) => [d.id, d.resourceKey])
      )
    });
  } catch (err) {
    showStatus('statusDriveGenericError', 'error', { error: err.message });
  }
}

function getFormatBadgeInfo(act) {
  const fmt = (act.format || 'fit').toLowerCase();
  if (fmt === 'fit.gz') {
    return {
      text: act.crcValid ? t('badgeFormatFitGzOk') : t('badgeFormatFitGzWarn'),
      ok: act.crcValid
    };
  }
  if (fmt === 'tcx') return { text: t('badgeFormatTcx'), ok: true };
  if (fmt === 'tcx.gz') return { text: t('badgeFormatTcxGz'), ok: true };
  if (fmt === 'gpx') return { text: t('badgeFormatGpx'), ok: true };
  if (fmt === 'gpx.gz') return { text: t('badgeFormatGpxGz'), ok: true };
  return {
    text: act.crcValid ? t('badgeCrcOk') : t('badgeCrcWarn'),
    ok: act.crcValid
  };
}

function renderFileTabs() {
  els.fileTabs.innerHTML = '';
  const hasMultiple = state.activities.length > 1;
  els.fileTabsBar.hidden = !hasMultiple;
  els.btnToggleCompare.hidden = !hasMultiple;

  if (!hasMultiple) {
    state.compareMode = false;
    return;
  }

  els.btnToggleCompare.classList.toggle('active', state.compareMode);
  els.btnToggleCompare.textContent = state.compareMode ? t('btnCompareActive') : t('btnCompareMode');

  state.activities.forEach((act, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `file-tab ${!state.compareMode && idx === state.activeIdx ? 'active' : ''}`;
    btn.textContent = act.fileName;
    btn.addEventListener('click', () => {
      state.activeIdx = idx;
      state.compareMode = false;
      renderAll();
    });
    els.fileTabs.appendChild(btn);
  });
}

function renderKpis(act) {
  const s = act.summary;
  const isRun = act.meta.isRunning;

  const cards = [
    {
      label: t('kpiDistance'),
      val: s.distanceKm > 0 ? formatDecimal(s.distanceKm, 2) : '—',
      unit: s.distanceKm > 0 ? 'km' : '',
      sub: t('kpiRecordsDecoded', { count: s.recordCount })
    },
    {
      label: t('kpiDuration'),
      val: formatDuration(s.timerSec),
      unit: '',
      sub: s.elapsedSec > s.timerSec + 5
        ? t('kpiTotalElapsed', { time: formatDuration(s.elapsedSec) })
        : t('kpiMovingTime')
    },
    {
      label: isRun ? t('kpiAvgPace') : t('kpiAvgSpeed'),
      val: formatLocalizedPace(s.avgSpeedMs, isRun),
      unit: '',
      sub: s.decouplingPct != null
        ? t('kpiDecoupling', { val: `${s.decouplingPct > 0 ? '+' : ''}${formatDecimal(s.decouplingPct, 1)}` })
        : t('kpiNoDecoupling')
    },
    {
      label: t('kpiHr'),
      val: s.avgHr != null ? `${s.avgHr}` : '—',
      unit: s.avgHr != null ? 'bpm' : '',
      sub: s.maxHr != null ? t('kpiPeakHr', { hr: s.maxHr }) : t('kpiNoHrSensor')
    },
    {
      label: t('kpiElevation'),
      val: s.totalAscent != null ? `${Math.round(s.totalAscent)}` : '—',
      unit: s.totalAscent != null ? 'm' : '',
      sub: s.totalDescent != null ? t('kpiDescent', { m: Math.round(s.totalDescent) }) : t('kpiAltimeterGps')
    },
    {
      label: t('kpiCadenceCal'),
      val: s.avgCadence != null ? `${s.avgCadence}` : (s.calories != null ? `${s.calories}` : '—'),
      unit: s.avgCadence != null ? s.cadenceUnit : (s.calories != null ? 'kcal' : ''),
      sub: s.avgCadence != null && s.calories != null
        ? t('kpiCaloriesEst', { kcal: s.calories })
        : (s.avgPower ? t('kpiAvgPower', { w: s.avgPower }) : t('kpiExtraMetric'))
    }
  ];

  els.kpiGrid.innerHTML = '';
  for (const c of cards) {
    const div = document.createElement('div');
    div.className = 'kpi-card';
    div.innerHTML = `
      <div class="kpi-label"></div>
      <div class="kpi-val"><span></span><small></small></div>
      <div class="kpi-sub"></div>
    `;
    div.querySelector('.kpi-label').textContent = c.label;
    div.querySelector('.kpi-val span').textContent = c.val;
    div.querySelector('.kpi-val small').textContent = c.unit ? ` ${c.unit}` : '';
    div.querySelector('.kpi-sub').textContent = c.sub;
    els.kpiGrid.appendChild(div);
  }
}

function renderZones(act) {
  const zData = computeHrZones(act.records, state.maxHr);
  els.zonesContainer.innerHTML = '';

  if (zData.totalSec === 0) {
    const p = document.createElement('p');
    p.className = 'muted-note';
    p.textContent = t('zonesEmpty');
    els.zonesContainer.appendChild(p);
    return;
  }

  for (const z of zData.zones) {
    const row = document.createElement('div');
    row.className = 'zone-row';
    row.innerHTML = `
      <div class="zone-meta">
        <span class="zone-name"></span>
        <span class="zone-range"></span>
        <span class="zone-time"></span>
      </div>
      <div class="zone-track"><div class="zone-fill"></div></div>
    `;
    row.querySelector('.zone-name').textContent = getZoneName(z.id);
    row.querySelector('.zone-range').textContent = z.id === 'Z5' ? `≥ ${z.minBpm} bpm` : `${z.minBpm}–${z.maxBpm} bpm`;
    row.querySelector('.zone-time').textContent = `${formatDuration(z.seconds)} (${formatDecimal(z.pct, 1)}%)`;
    const fill = row.querySelector('.zone-fill');
    fill.style.width = `${Math.max(z.pct > 0 ? 2 : 0, z.pct)}%`;
    fill.style.background = z.color;
    els.zonesContainer.appendChild(row);
  }
}

function renderLaps(act) {
  els.lapsBody.innerHTML = '';
  const isRun = act.meta.isRunning;

  if (els.colPaceHeader) {
    els.colPaceHeader.textContent = isRun ? t('colPace') : t('colSpeed');
  }

  if (!act.laps.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'muted-note';
    td.textContent = t('lapsEmpty');
    tr.appendChild(td);
    els.lapsBody.appendChild(tr);
    return;
  }

  const isNative = act.laps[0].source === 'fit' || act.laps[0].source === 'tcx';
  els.lapsSourceBadge.textContent = isNative
    ? t('lapsSourceFit')
    : t('lapsSourceAuto');

  for (const lap of act.laps) {
    const tr = document.createElement('tr');
    let lapLabel;
    if (lap.source === 'fit' || lap.source === 'tcx') {
      lapLabel = t('lapLabelFit', { n: lap.index });
    } else if (lap.distanceKm < 0.98) {
      lapLabel = t('lapLabelAutoPartial', { n: lap.index, dist: formatDecimal(lap.distanceKm, 2) });
    } else {
      lapLabel = t('lapLabelAutoKm', { n: lap.index });
    }

    const cols = [
      lapLabel,
      `${formatDecimal(lap.distanceKm, 2)} km`,
      formatDuration(lap.timeSec),
      formatLocalizedPace(lap.avgSpeedMs, isRun),
      lap.avgHr != null ? `${lap.avgHr} bpm` : '—',
      lap.avgCadence != null ? `${lap.avgCadence} ${act.summary.cadenceUnit}` : '—'
    ];
    for (const val of cols) {
      const td = document.createElement('td');
      td.textContent = val;
      tr.appendChild(td);
    }
    els.lapsBody.appendChild(tr);
  }
}

function renderInspector(act) {
  const hdr = act.headers[0] || {};
  const sport = getSportLabel(act.meta.sportCode);
  const subSport = getSubSportLabel(act.meta.subSportCode);
  const origin = act.source === 'google-drive'
    ? t('inspectorOriginDrive')
    : act.source === 'demo'
      ? t('inspectorOriginDemo')
      : t('inspectorOriginLocal');
  const formatTag = (act.format || 'fit').toUpperCase();
  const isFit = formatTag.startsWith('FIT');
  const crcText = act.crcValid ? t('inspectorCrcOk') : t('inspectorCrcWarn');

  const info = getLang() === 'en'
    ? {
        file: act.fileName,
        format: formatTag,
        sizeBytes: act.fileSize,
        source: origin,
        ...(isFit
          ? {
              fitProtocol: hdr.protocolVersion || '—',
              fitProfile: hdr.profileVersion || '—',
              crc16Integrity: crcText
            }
          : {
              xmlDetails: hdr
            }),
        sport: `${sport}${subSport ? ' / ' + subSport : ''}`,
        device: act.meta.deviceLabel,
        counts: act.messageCounts
      }
    : {
        arquivo: act.fileName,
        formato: formatTag,
        tamanhoBytes: act.fileSize,
        origem: origin,
        ...(isFit
          ? {
              protocoloFIT: hdr.protocolVersion || '—',
              perfilFIT: hdr.profileVersion || '—',
              integridadeCRC16: crcText
            }
          : {
              detalhesXML: hdr
            }),
        esporte: `${sport}${subSport ? ' / ' + subSport : ''}`,
        dispositivo: act.meta.deviceLabel,
        contagens: act.messageCounts
      };
  els.inspectorPre.textContent = JSON.stringify(info, null, 2);
}

// ============================================================================
// Side-by-Side Comparison Panel (Ghost Overlay)
// ============================================================================

function populateCompareSelectors() {
  const makeLabel = (act, idx) => {
    const dist = act.summary.distanceKm > 0.05 ? ` (${formatDecimal(act.summary.distanceKm, 1)} km)` : '';
    return `#${idx + 1} · ${act.fileName}${dist}`;
  };

  [els.compareSelectA, els.compareSelectB].forEach((sel, which) => {
    sel.innerHTML = '';
    state.activities.forEach((act, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = makeLabel(act, idx);
      sel.appendChild(opt);
    });
    const desired = which === 0 ? state.compareIdxA : state.compareIdxB;
    sel.value = String(Math.min(state.activities.length - 1, Math.max(0, desired)));
  });
}

function renderCompareView() {
  if (!state.compareMode || state.activities.length < 2) {
    els.comparePanel.hidden = true;
    els.singleView.hidden = false;
    return;
  }

  els.comparePanel.hidden = false;
  els.singleView.hidden = true;

  populateCompareSelectors();
  const actA = state.activities[state.compareIdxA] || state.activities[0];
  const actB = state.activities[state.compareIdxB] || state.activities[1];

  // KPI delta cards
  const kpis = buildComparisonKpis(actA, actB);
  els.compareKpiGrid.innerHTML = '';
  for (const item of kpis) {
    const card = document.createElement('div');
    card.className = 'compare-kpi-card';
    card.innerHTML = `
      <div class="kpi-label"></div>
      <div class="compare-kpi-row"><span><i class="compare-dot compare-dot-a"></i>A</span><strong class="cmp-a"></strong></div>
      <div class="compare-kpi-row"><span><i class="compare-dot compare-dot-b"></i>B</span><strong class="cmp-b"></strong></div>
      <span class="compare-delta"></span>
    `;
    card.querySelector('.kpi-label').textContent = item.label;
    card.querySelector('.cmp-a').textContent = item.valA;
    card.querySelector('.cmp-b').textContent = item.valB;
    const badge = card.querySelector('.compare-delta');
    badge.textContent = `Δ ${item.delta}`;
    badge.classList.add(`delta-${item.tone}`);
    els.compareKpiGrid.appendChild(card);
  }

  // Telemetry overlay chart
  els.compareMetricButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.compareMetric === state.compareMetric);
  });
  renderCompareTelemetryChart(els.compareChartSvg, els.compareChartReadout, actA, actB, state.compareMetric);

  // Split-by-split comparison table
  const isRun = actA.meta.isRunning && actB.meta.isRunning;
  els.cmpColPaceA.textContent = isRun ? t('cmpColPaceA') : t('cmpColSpeedA');
  els.cmpColPaceB.textContent = isRun ? t('cmpColPaceB') : t('cmpColSpeedB');

  const rows = buildComparisonSplits(actA, actB);
  els.compareSplitsBody.innerHTML = '';
  if (!rows.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 7;
    td.className = 'muted-note';
    td.textContent = t('lapsEmpty');
    tr.appendChild(td);
    els.compareSplitsBody.appendChild(tr);
    return;
  }

  for (const r of rows) {
    const tr = document.createElement('tr');
    const cells = [
      { text: r.label },
      { text: r.paceA },
      { text: r.paceB },
      { text: r.paceDeltaText, tone: r.paceDeltaTone },
      { text: r.hrA },
      { text: r.hrB },
      { text: r.hrDeltaText, tone: r.hrDeltaTone }
    ];
    for (const c of cells) {
      const td = document.createElement('td');
      if (c.tone) {
        const span = document.createElement('span');
        span.className = `compare-delta delta-${c.tone}`;
        span.textContent = c.text;
        td.appendChild(span);
      } else {
        td.textContent = c.text;
      }
      tr.appendChild(td);
    }
    els.compareSplitsBody.appendChild(tr);
  }
}

function renderAll() {
  if (state.activeIdx < 0 || !state.activities[state.activeIdx]) {
    els.dashboard.hidden = true;
    return;
  }

  const act = state.activities[state.activeIdx];
  els.dashboard.hidden = false;

  renderFileTabs();

  if (state.compareMode && state.activities.length >= 2) {
    renderCompareView();
    return;
  }

  els.comparePanel.hidden = true;
  els.singleView.hidden = false;

  const sportLabel = getSportLabel(act.meta.sportCode);
  const subSportLabel = getSubSportLabel(act.meta.subSportCode);
  const titleBase = `${sportLabel}${subSportLabel ? ' · ' + subSportLabel : ''}`;
  els.actTitle.textContent = act.meta.activityName && act.meta.activityName !== titleBase
    ? `${titleBase} — ${act.meta.activityName}`
    : titleBase;
  els.actSubtitle.textContent = `${formatDateLocale(act.meta.startTime)} · ${act.meta.deviceLabel} · ${act.fileName}`;
  els.actSourceBadge.textContent = act.source === 'google-drive'
    ? t('badgeSourceDrive')
    : act.source === 'demo'
      ? t('badgeSourceDemo')
      : t('badgeSourceLocal');

  const fmtBadge = getFormatBadgeInfo(act);
  els.crcBadge.textContent = fmtBadge.text;
  els.crcBadge.className = `badge ${fmtBadge.ok ? 'badge-ok' : 'badge-warn'}`;

  els.btnExportGpx.disabled = !act.meta.hasGps;
  els.btnExportGpx.title = act.meta.hasGps ? '' : t('gpxNoGpsError');

  renderKpis(act);

  renderRouteSvg(els.routeSvg, act.gpsPoints, {
    trimEndsPct: state.privacyTrim ? 0.03 : 0,
    showMarkers: true
  });

  els.metricButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.metric === state.activeMetric);
  });
  renderTelemetryChart(els.chartSvg, els.chartReadout, act, state.activeMetric);

  renderZones(act);
  renderLaps(act);
  renderInspector(act);
}

function applyLanguageUI() {
  applyStaticTranslations();
  updateThemeToggleLabel();
  refreshStatusLanguage();
  if (state.pendingDriveState) {
    showDrivePendingBar(state.pendingDriveState, state.pendingDriveRetry);
  }
  renderAll();
  if (els.shareCardModal?.open) {
    refreshShareCardPreview();
  }
  if (els.gpxExportModal?.open) {
    refreshGpxPreviewStats();
  }
}

function downloadBlob(content, fileName, mimeType) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function exportCurrentJson() {
  const act = state.activities[state.activeIdx];
  if (!act) return;
  const sanitized = {
    fileName: act.fileName,
    format: act.format || 'fit',
    exportedAt: new Date().toISOString(),
    privacyNote: 'GPS coordinates omitted in summary export',
    meta: act.meta,
    summary: act.summary,
    zones: computeHrZones(act.records, state.maxHr),
    laps: act.laps
  };
  const baseName = stripWorkoutExtension(act.fileName);
  downloadBlob(JSON.stringify(sanitized, null, 2), `${baseName}-summary.json`, 'application/json');
}

function exportCurrentCsv() {
  const act = state.activities[state.activeIdx];
  if (!act) return;
  const header = 'elapsed_sec,distance_m,speed_ms,heart_rate_bpm,altitude_m,cadence\n';
  const rows = act.records.map((r) => [
    r.t.toFixed(1),
    r.distM != null ? r.distM.toFixed(1) : '',
    r.speedMs != null ? r.speedMs.toFixed(3) : '',
    r.hr != null ? r.hr : '',
    r.altitudeM != null ? r.altitudeM.toFixed(1) : '',
    r.cadence != null ? r.cadence : ''
  ].join(','));
  const baseName = stripWorkoutExtension(act.fileName);
  downloadBlob(header + rows.join('\n'), `${baseName}-records.csv`, 'text/csv;charset=utf-8');
}

function openSaveToGoogleCalendar() {
  const act = state.activities[state.activeIdx];
  if (!act) return;
  const url = buildGoogleCalendarUrl(act, getLang());
  window.open(url, '_blank', 'noopener,noreferrer');
  showStatus('calendarOpenedStatus', 'success', {});
}

// ============================================================================
// Share Card Modal (PNG Canvas)
// ============================================================================

function refreshShareCardPreview() {
  const act = state.activities[state.activeIdx];
  if (!act) return;

  els.shareFormatButtons.forEach((b) => b.classList.toggle('active', b.dataset.cardFormat === state.shareFormat));
  els.shareThemeButtons.forEach((b) => b.classList.toggle('active', b.dataset.cardTheme === state.shareTheme));
  els.sharePreviewStage.classList.toggle('checkerboard', state.shareTheme === 'transparent');

  renderShareCardToCanvas(els.shareCardCanvas, act, {
    format: state.shareFormat,
    theme: state.shareTheme,
    privacyTrim: state.sharePrivacyTrim,
    showWatermark: state.shareWatermark,
    lang: getLang()
  });
}

function openShareCardModal() {
  const act = state.activities[state.activeIdx];
  if (!act) return;
  state.sharePrivacyTrim = state.privacyTrim;
  els.sharePrivacyTrim.checked = state.sharePrivacyTrim;
  els.shareWatermark.checked = state.shareWatermark;
  els.shareFeedback.textContent = '';
  refreshShareCardPreview();
  if (typeof els.shareCardModal.showModal === 'function') {
    els.shareCardModal.showModal();
  } else {
    els.shareCardModal.setAttribute('open', '');
  }
}

function downloadShareCardPng() {
  const act = state.activities[state.activeIdx];
  if (!act) return;
  const baseName = stripWorkoutExtension(act.fileName);
  els.shareCardCanvas.toBlob((blob) => {
    if (!blob) return;
    downloadBlob(blob, `${baseName}-card-${state.shareFormat}.png`, 'image/png');
    els.shareFeedback.textContent = t('shareDownloadedOk');
  }, 'image/png');
}

async function copyShareCardPng() {
  if (!navigator.clipboard?.write || typeof window.ClipboardItem !== 'function') {
    els.shareFeedback.textContent = t('shareCopyUnsupported');
    return;
  }
  try {
    const blob = await new Promise((resolve) => els.shareCardCanvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Canvas empty');
    await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
    els.shareFeedback.textContent = t('shareCopiedOk');
  } catch {
    els.shareFeedback.textContent = t('shareCopyUnsupported');
  }
}

// ============================================================================
// GPX Converter & Anonymizer Modal
// ============================================================================

function refreshGpxPreviewStats() {
  const act = state.activities[state.activeIdx];
  if (!act || !act.meta.hasGps) return;
  const trimMeters = Number(els.gpxTrimSelect.value) || 0;
  const trimmed = trimGpsPointsByMeters(act.gpsPoints, trimMeters);
  els.gpxPreviewStats.textContent = t('gpxStatsSummary', {
    exported: trimmed.length,
    original: act.gpsPoints.length,
    trimmed: Math.max(0, act.gpsPoints.length - trimmed.length)
  });
}

function openGpxModal() {
  const act = state.activities[state.activeIdx];
  if (!act) return;
  if (!act.meta.hasGps) {
    showStatus('gpxNoGpsError', 'warn', {});
    return;
  }
  els.gpxTrimSelect.value = state.privacyTrim ? '300' : '0';
  refreshGpxPreviewStats();
  if (typeof els.gpxExportModal.showModal === 'function') {
    els.gpxExportModal.showModal();
  } else {
    els.gpxExportModal.setAttribute('open', '');
  }
}

function confirmGpxDownload() {
  const act = state.activities[state.activeIdx];
  if (!act) return;
  const trimMeters = Number(els.gpxTrimSelect.value) || 0;
  const result = buildSanitizedGpx(act, {
    trimMeters,
    stripHr: els.gpxStripHr.checked,
    stripCadence: els.gpxStripCadence.checked,
    stripTimestamps: els.gpxStripTimestamps.checked,
    lang: getLang()
  });
  const baseName = stripWorkoutExtension(act.fileName);
  const suffix = trimMeters > 0 || els.gpxStripTimestamps.checked ? '-clean' : '';
  downloadBlob(result.xml, `${baseName}${suffix}.gpx`, 'application/gpx+xml;charset=utf-8');
  closeModalById('gpxExportModal');
}

function closeModalById(id) {
  const dlg = $(id);
  if (!dlg) return;
  if (typeof dlg.close === 'function' && dlg.open) {
    dlg.close();
  } else {
    dlg.removeAttribute('open');
  }
}

function bindEvents() {
  els.themeToggle.addEventListener('click', () => {
    const next = document.documentElement.classList.contains('theme-dark') ? 'light' : 'dark';
    setTheme(next);
  });

  els.langButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      setLang(btn.dataset.langBtn);
      applyLanguageUI();
    });
  });

  els.fileInput.addEventListener('change', (e) => {
    handleLocalFiles(e.target.files);
    e.target.value = '';
  });

  els.btnLocalFile.addEventListener('click', () => els.fileInput.click());
  els.btnDrive.addEventListener('pointerenter', () => preloadGoogleIdentity(), { once: true });
  els.btnDrive.addEventListener('focus', () => preloadGoogleIdentity(), { once: true });
  els.btnDrive.addEventListener('click', handleDriveButtonClick);
  els.btnDriveAuthorizeOpen.addEventListener('click', () => {
    if (state.pendingDriveState) {
      loadDriveFilesFromState(state.pendingDriveState);
    }
  });
  els.btnDriveDisconnect.addEventListener('click', () => {
    clearDriveSession({ broadcast: true, revoke: true });
    updateDriveSessionUi();
    showStatus('statusDriveDisconnected', 'info', {});
  });

  els.btnDemo.addEventListener('click', async () => {
    hideStatus();
    try {
      const sampleBuf = generateSampleFitBuffer();
      const sampleName = getLang() === 'en' ? 'sample-run-8km.fit' : 'demo-corrida-8km.fit';
      await addParsedActivity(sampleBuf, sampleName, 'demo');
      showStatus('statusDemoLoaded', 'success', {});
    } catch (err) {
      showStatus('statusDemoError', 'error', { error: err.message });
    }
  });

  const dz = els.dropZone;
  ['dragenter', 'dragover'].forEach((evName) => {
    dz.addEventListener(evName, (e) => {
      e.preventDefault();
      dz.classList.add('drag-over');
    });
  });
  ['dragleave', 'drop'].forEach((evName) => {
    dz.addEventListener(evName, (e) => {
      e.preventDefault();
      dz.classList.remove('drag-over');
    });
  });
  dz.addEventListener('drop', (e) => {
    handleLocalFiles(e.dataTransfer?.files);
  });

  els.metricButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeMetric = btn.dataset.metric;
      renderAll();
    });
  });

  els.maxHrInput.addEventListener('input', () => {
    const v = Number(els.maxHrInput.value);
    if (v >= 130 && v <= 230) {
      state.maxHr = v;
      if (state.activeIdx >= 0) renderZones(state.activities[state.activeIdx]);
    }
  });

  els.privacyTrimToggle.addEventListener('change', () => {
    state.privacyTrim = els.privacyTrimToggle.checked;
    if (state.activeIdx >= 0) {
      renderRouteSvg(els.routeSvg, state.activities[state.activeIdx].gpsPoints, {
        trimEndsPct: state.privacyTrim ? 0.03 : 0,
        showMarkers: true
      });
    }
  });

  // Exports, Google Calendar & WOW tools
  els.btnExportJson.addEventListener('click', exportCurrentJson);
  els.btnExportCsv.addEventListener('click', exportCurrentCsv);
  els.btnExportGpx.addEventListener('click', openGpxModal);
  els.btnSaveCalendar.addEventListener('click', openSaveToGoogleCalendar);
  els.btnShareCard.addEventListener('click', openShareCardModal);

  // Comparison mode controls
  els.btnToggleCompare.addEventListener('click', () => {
    if (state.activities.length < 2) return;
    state.compareMode = !state.compareMode;
    renderAll();
  });
  els.btnCompareClose.addEventListener('click', () => {
    state.compareMode = false;
    renderAll();
  });
  els.compareSelectA.addEventListener('change', () => {
    state.compareIdxA = Number(els.compareSelectA.value);
    renderCompareView();
  });
  els.compareSelectB.addEventListener('change', () => {
    state.compareIdxB = Number(els.compareSelectB.value);
    renderCompareView();
  });
  els.btnCompareSwap.addEventListener('click', () => {
    const tmp = state.compareIdxA;
    state.compareIdxA = state.compareIdxB;
    state.compareIdxB = tmp;
    renderCompareView();
  });
  els.compareMetricButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.compareMetric = btn.dataset.compareMetric;
      renderCompareView();
    });
  });

  // Share Card Modal events
  els.shareFormatButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.shareFormat = btn.dataset.cardFormat;
      refreshShareCardPreview();
    });
  });
  els.shareThemeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.shareTheme = btn.dataset.cardTheme;
      refreshShareCardPreview();
    });
  });
  els.sharePrivacyTrim.addEventListener('change', () => {
    state.sharePrivacyTrim = els.sharePrivacyTrim.checked;
    refreshShareCardPreview();
  });
  els.shareWatermark.addEventListener('change', () => {
    state.shareWatermark = els.shareWatermark.checked;
    refreshShareCardPreview();
  });
  els.btnShareDownload.addEventListener('click', downloadShareCardPng);
  els.btnShareCopy.addEventListener('click', copyShareCardPng);

  // GPX Modal events
  els.gpxTrimSelect.addEventListener('change', refreshGpxPreviewStats);
  els.btnConfirmGpxDownload.addEventListener('click', confirmGpxDownload);

  // Close buttons & backdrop click on modals
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModalById(btn.dataset.closeModal));
  });
  [els.shareCardModal, els.gpxExportModal].forEach((dlg) => {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) closeModalById(dlg.id);
    });
  });
}

function init() {
  initLang();

  els.themeToggle = $('themeToggle');
  els.btnDriveDisconnect = $('btnDriveDisconnect');
  els.langButtons = Array.from(document.querySelectorAll('[data-lang-btn]'));
  els.dropZone = $('dropZone');
  els.fileInput = $('fileInput');
  els.btnLocalFile = $('btnLocalFile');
  els.btnDrive = $('btnDrive');
  els.btnDemo = $('btnDemo');
  els.statusBanner = $('statusBanner');
  els.drivePendingBar = $('drivePendingBar');
  els.drivePendingText = $('drivePendingText');
  els.btnDriveAuthorizeOpen = $('btnDriveAuthorizeOpen');
  els.dashboard = $('dashboard');
  els.fileTabsBar = $('fileTabsBar');
  els.fileTabs = $('fileTabs');
  els.btnToggleCompare = $('btnToggleCompare');
  els.singleView = $('singleView');
  els.actTitle = $('actTitle');
  els.actSubtitle = $('actSubtitle');
  els.actSourceBadge = $('actSourceBadge');
  els.crcBadge = $('crcBadge');
  els.kpiGrid = $('kpiGrid');
  els.routeSvg = $('routeSvg');
  els.privacyTrimToggle = $('privacyTrimToggle');
  els.chartSvg = $('chartSvg');
  els.chartReadout = $('chartReadout');
  els.metricButtons = Array.from(document.querySelectorAll('[data-metric]'));
  els.maxHrInput = $('maxHrInput');
  els.zonesContainer = $('zonesContainer');
  els.lapsBody = $('lapsBody');
  els.lapsSourceBadge = $('lapsSourceBadge');
  els.colPaceHeader = $('colPaceHeader');
  els.inspectorPre = $('inspectorPre');
  els.btnExportJson = $('btnExportJson');
  els.btnExportCsv = $('btnExportCsv');
  els.btnExportGpx = $('btnExportGpx');
  els.btnSaveCalendar = $('btnSaveCalendar');
  els.btnShareCard = $('btnShareCard');

  // Compare panel elements
  els.comparePanel = $('comparePanel');
  els.btnCompareClose = $('btnCompareClose');
  els.compareSelectA = $('compareSelectA');
  els.compareSelectB = $('compareSelectB');
  els.btnCompareSwap = $('btnCompareSwap');
  els.compareKpiGrid = $('compareKpiGrid');
  els.compareChartSvg = $('compareChartSvg');
  els.compareChartReadout = $('compareChartReadout');
  els.compareMetricButtons = Array.from(document.querySelectorAll('[data-compare-metric]'));
  els.cmpColPaceA = $('cmpColPaceA');
  els.cmpColPaceB = $('cmpColPaceB');
  els.compareSplitsBody = $('compareSplitsBody');

  // Share Card modal elements
  els.shareCardModal = $('shareCardModal');
  els.sharePreviewStage = $('sharePreviewStage');
  els.shareCardCanvas = $('shareCardCanvas');
  els.shareFormatButtons = Array.from(document.querySelectorAll('[data-card-format]'));
  els.shareThemeButtons = Array.from(document.querySelectorAll('[data-card-theme]'));
  els.sharePrivacyTrim = $('sharePrivacyTrim');
  els.shareWatermark = $('shareWatermark');
  els.btnShareDownload = $('btnShareDownload');
  els.btnShareCopy = $('btnShareCopy');
  els.shareFeedback = $('shareFeedback');

  // GPX modal elements
  els.gpxExportModal = $('gpxExportModal');
  els.gpxTrimSelect = $('gpxTrimSelect');
  els.gpxStripHr = $('gpxStripHr');
  els.gpxStripCadence = $('gpxStripCadence');
  els.gpxStripTimestamps = $('gpxStripTimestamps');
  els.gpxPreviewStats = $('gpxPreviewStats');
  els.btnConfirmGpxDownload = $('btnConfirmGpxDownload');

  initTheme();
  applyLanguageUI();
  bindEvents();
  updateDriveSessionUi();
  onDriveSessionChange(() => updateDriveSessionUi());

  const driveState = parseDriveOpenState();
  if (driveState) {
    tryAutoOpenDriveState(driveState);
  }
}

document.addEventListener('DOMContentLoaded', init);
