/**
 * Free FIT Viewer - Main UI controller (100% client-side, bilingual pt-BR / en)
 *
 * Notice: .FIT (Flexible and Interoperable Data Transfer) is a proprietary format
 * owned by Garmin International, Inc. Google Drive™ is a trademark of Google LLC.
 */
import {
  parseFitArrayBuffer,
  computeHrZones,
  formatDuration,
  formatPace
} from './fit-parser.js';
import { generateSampleFitBuffer } from './sample-fit.js';
import { renderRouteSvg, renderTelemetryChart } from './charts.js';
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
} from './drive-integration.js?v=0.2.2';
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
  lastStatus: null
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

function addParsedActivity(buffer, fileName, source = 'local') {
  const activity = parseFitArrayBuffer(buffer, fileName);
  activity.source = source;
  state.activities.push(activity);
  state.activeIdx = state.activities.length - 1;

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
      addParsedActivity(buffer, file.name, 'local');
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
      addParsedActivity(result.buffer, result.name, 'google-drive');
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
    // Request token first (synchronously inside click handler when GIS is preloaded)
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

function renderFileTabs() {
  els.fileTabs.innerHTML = '';
  if (state.activities.length <= 1) {
    els.fileTabs.hidden = true;
    return;
  }
  els.fileTabs.hidden = false;
  state.activities.forEach((act, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `file-tab ${idx === state.activeIdx ? 'active' : ''}`;
    btn.textContent = act.fileName;
    btn.addEventListener('click', () => {
      state.activeIdx = idx;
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

  els.lapsSourceBadge.textContent = act.laps[0].source === 'fit'
    ? t('lapsSourceFit')
    : t('lapsSourceAuto');

  for (const lap of act.laps) {
    const tr = document.createElement('tr');
    let lapLabel;
    if (lap.source === 'fit') {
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
  const crcText = act.crcValid ? t('inspectorCrcOk') : t('inspectorCrcWarn');

  const info = getLang() === 'en'
    ? {
        file: act.fileName,
        sizeBytes: act.fileSize,
        source: origin,
        fitProtocol: hdr.protocolVersion || '—',
        fitProfile: hdr.profileVersion || '—',
        crc16Integrity: crcText,
        sport: `${sport}${subSport ? ' / ' + subSport : ''}`,
        device: act.meta.deviceLabel,
        messageCounts: act.messageCounts
      }
    : {
        arquivo: act.fileName,
        tamanhoBytes: act.fileSize,
        origem: origin,
        protocoloFIT: hdr.protocolVersion || '—',
        perfilFIT: hdr.profileVersion || '—',
        integridadeCRC16: crcText,
        esporte: `${sport}${subSport ? ' / ' + subSport : ''}`,
        dispositivo: act.meta.deviceLabel,
        contagemMensagens: act.messageCounts
      };
  els.inspectorPre.textContent = JSON.stringify(info, null, 2);
}

function renderAll() {
  if (state.activeIdx < 0 || !state.activities[state.activeIdx]) {
    els.dashboard.hidden = true;
    return;
  }

  const act = state.activities[state.activeIdx];
  els.dashboard.hidden = false;

  renderFileTabs();

  const sportLabel = getSportLabel(act.meta.sportCode);
  const subSportLabel = getSubSportLabel(act.meta.subSportCode);
  els.actTitle.textContent = `${sportLabel}${subSportLabel ? ' · ' + subSportLabel : ''}`;
  els.actSubtitle.textContent = `${formatDateLocale(act.meta.startTime)} · ${act.meta.deviceLabel} · ${act.fileName}`;
  els.actSourceBadge.textContent = act.source === 'google-drive'
    ? t('badgeSourceDrive')
    : act.source === 'demo'
      ? t('badgeSourceDemo')
      : t('badgeSourceLocal');
  els.crcBadge.textContent = act.crcValid ? t('badgeCrcOk') : t('badgeCrcWarn');
  els.crcBadge.className = `badge ${act.crcValid ? 'badge-ok' : 'badge-warn'}`;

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
}

function downloadBlob(content, fileName, mimeType) {
  const blob = new Blob([content], { type: mimeType });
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
    exportedAt: new Date().toISOString(),
    privacyNote: 'GPS coordinates omitted in summary export',
    meta: act.meta,
    summary: act.summary,
    zones: computeHrZones(act.records, state.maxHr),
    laps: act.laps
  };
  const baseName = act.fileName.replace(/\.fit$/i, '');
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
  const baseName = act.fileName.replace(/\.fit$/i, '');
  downloadBlob(header + rows.join('\n'), `${baseName}-records.csv`, 'text/csv;charset=utf-8');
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

  els.btnDemo.addEventListener('click', () => {
    hideStatus();
    try {
      const sampleBuf = generateSampleFitBuffer();
      const sampleName = getLang() === 'en' ? 'sample-run-8km.fit' : 'demo-corrida-8km.fit';
      addParsedActivity(sampleBuf, sampleName, 'demo');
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

  els.btnExportJson.addEventListener('click', exportCurrentJson);
  els.btnExportCsv.addEventListener('click', exportCurrentCsv);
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
  els.fileTabs = $('fileTabs');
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
