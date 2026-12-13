/**
 * Free FIT Viewer - Main UI controller (100% client-side)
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
  saveSessionGoogleConfig,
  parseDriveOpenState,
  requestDriveAccessToken,
  fetchDriveFitFile,
  openGoogleDrivePicker
} from './drive-integration.js';

const state = {
  activities: [],
  activeIdx: -1,
  activeMetric: 'hr',
  maxHr: 185,
  privacyTrim: true,
  pendingDriveState: null
};

const els = {};

function $(id) {
  return document.getElementById(id);
}

function showStatus(message, type = 'info') {
  els.statusBanner.textContent = message;
  els.statusBanner.className = `status-banner status-${type}`;
  els.statusBanner.hidden = false;
}

function hideStatus() {
  els.statusBanner.hidden = true;
}

function setTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.classList.toggle('theme-dark', isDark);
  els.themeToggle.textContent = isDark ? '☀ Claro' : '☾ Escuro';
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

function formatDatePt(date) {
  if (!date) return 'Data não informada';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function addParsedActivity(buffer, fileName, source = 'local') {
  const activity = parseFitArrayBuffer(buffer, fileName);
  activity.source = source;
  state.activities.push(activity);
  state.activeIdx = state.activities.length - 1;

  // Choose sensible initial chart metric available in this file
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
    showStatus(`Alguns arquivos falharam: ${errors.join(' | ')}`, 'error');
  } else if (loaded > 1) {
    showStatus(`${loaded} arquivos .fit carregados localmente no navegador.`, 'success');
  }
}

function showDrivePendingBar(driveState, message = '') {
  if (!driveState || !driveState.ids.length) {
    els.drivePendingBar.hidden = true;
    return;
  }
  state.pendingDriveState = driveState;
  const count = driveState.ids.length;
  els.drivePendingText.textContent = message || `${count} arquivo(s) recebido(s) do Google Drive. Clique para autorizar e abrir localmente no navegador.`;
  els.drivePendingBar.hidden = false;
}

function hideDrivePendingBar() {
  els.drivePendingBar.hidden = true;
}

async function loadDriveFilesFromState(driveState) {
  if (!driveState || !driveState.ids.length) return;
  showStatus(`Conectando ao Google Drive para abrir ${driveState.ids.length} arquivo(s)...`, 'info');

  let loaded = 0;
  const errors = [];

  for (const fileId of driveState.ids) {
    try {
      const resKey = driveState.resourceKeys?.[fileId] || null;
      const result = await fetchDriveFitFile(fileId, resKey);
      addParsedActivity(result.buffer, result.name, 'google-drive');
      loaded++;
    } catch (err) {
      if (err.message === 'GOOGLE_CLIENT_ID_MISSING') {
        showDrivePendingBar(driveState, 'Arquivo recebido do Google Drive. Configure o Google Client ID para abrir.');
        openDriveConfigDialog('Recebemos um arquivo vindo do Google Drive, mas o Google Client ID (modo Testing) ainda não foi informado.');
        showStatus('Informe o Google Client ID na configuração do Drive para concluir a abertura.', 'warn');
        return;
      }
      errors.push(err.message);
    }
  }

  if (errors.length) {
    showDrivePendingBar(driveState, 'Não foi possível concluir a abertura automática (ex.: popup bloqueado). Clique no botão ao lado para autorizar e abrir:');
    showStatus(`Erro ao abrir do Google Drive: ${errors.join(' | ')}`, 'error');
  } else if (loaded > 0) {
    state.pendingDriveState = null;
    hideDrivePendingBar();
    showStatus(`${loaded} arquivo(s) .fit carregado(s) do Google Drive diretamente na memória do navegador.`, 'success');
  }
}

async function handleDriveButtonClick() {
  const cfg = getGoogleConfig();
  if (!cfg.clientId) {
    openDriveConfigDialog(
      'Configure o Google Client ID (e opcionalmente a API Key para o seletor de arquivos) do seu projeto em modo Testing no Google Cloud.'
    );
    return;
  }

  // Without a Google Picker API Key, connect/install the app into Google Drive ("Open with")
  if (!cfg.apiKey) {
    try {
      showStatus('Conectando ao Google Drive (escopos mínimos drive.file e drive.install)...', 'info');
      await requestDriveAccessToken({ prompt: 'consent' });
      showStatus('Google Drive conectado! Agora clique com o botão direito em qualquer .fit no Google Drive e escolha "Abrir com → Free FIT Viewer". (Para abrir o seletor aqui na página, informe também uma API Key em ⚙ Drive.)', 'success');
    } catch (err) {
      showStatus(`Google Drive: ${err.message}`, 'error');
    }
    return;
  }

  try {
    showStatus('Abrindo seletor do Google Drive...', 'info');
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
    showStatus(`Google Drive: ${err.message}`, 'error');
  }
}

function openDriveConfigDialog(hintText = '') {
  const cfg = getGoogleConfig();
  els.cfgClientId.value = cfg.clientId;
  els.cfgApiKey.value = cfg.apiKey;
  els.cfgAppId.value = cfg.appId;
  els.cfgHint.textContent = hintText || 'Estes valores ficam apenas na sessão atual do navegador (sessionStorage) para testes em modo Testing no Google Cloud.';
  els.driveModal.hidden = false;
}

function closeDriveConfigDialog() {
  els.driveModal.hidden = true;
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
      label: 'Distância',
      val: s.distanceKm > 0 ? `${s.distanceKm.toFixed(2).replace('.', ',')}` : '—',
      unit: s.distanceKm > 0 ? 'km' : '',
      sub: `${s.recordCount} registros decodificados`
    },
    {
      label: 'Tempo de treino',
      val: formatDuration(s.timerSec),
      unit: '',
      sub: s.elapsedSec > s.timerSec + 5 ? `Total decorrido: ${formatDuration(s.elapsedSec)}` : 'Tempo em movimento'
    },
    {
      label: isRun ? 'Ritmo médio' : 'Velocidade média',
      val: formatPace(s.avgSpeedMs, isRun),
      unit: '',
      sub: s.decouplingPct != null ? `Deriva Pa:Hr: ${s.decouplingPct > 0 ? '+' : ''}${String(s.decouplingPct).replace('.', ',')}%` : 'Sem cálculo de deriva'
    },
    {
      label: 'FC média / máx',
      val: s.avgHr != null ? `${s.avgHr}` : '—',
      unit: s.avgHr != null ? 'bpm' : '',
      sub: s.maxHr != null ? `Pico: ${s.maxHr} bpm` : 'Sem sensor de FC'
    },
    {
      label: 'Ganho de elevação',
      val: s.totalAscent != null ? `${Math.round(s.totalAscent)}` : '—',
      unit: s.totalAscent != null ? 'm' : '',
      sub: s.totalDescent != null ? `Descida: ${Math.round(s.totalDescent)} m` : 'Altímetro / GPS'
    },
    {
      label: 'Cadência / Calorias',
      val: s.avgCadence != null ? `${s.avgCadence}` : (s.calories != null ? `${s.calories}` : '—'),
      unit: s.avgCadence != null ? s.cadenceUnit : (s.calories != null ? 'kcal' : ''),
      sub: s.avgCadence != null && s.calories != null ? `${s.calories} kcal estimadas` : (s.avgPower ? `${s.avgPower} W médios` : 'Métrica complementar')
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
    p.textContent = 'Este arquivo não possui dados de frequência cardíaca para calcular zonas.';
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
    row.querySelector('.zone-name').textContent = z.name;
    row.querySelector('.zone-range').textContent = z.id === 'Z5' ? `≥ ${z.minBpm} bpm` : `${z.minBpm}–${z.maxBpm} bpm`;
    row.querySelector('.zone-time').textContent = `${formatDuration(z.seconds)} (${String(z.pct).replace('.', ',')}%)`;
    const fill = row.querySelector('.zone-fill');
    fill.style.width = `${Math.max(z.pct > 0 ? 2 : 0, z.pct)}%`;
    fill.style.background = z.color;
    els.zonesContainer.appendChild(row);
  }
}

function renderLaps(act) {
  els.lapsBody.innerHTML = '';
  const isRun = act.meta.isRunning;

  if (!act.laps.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'muted-note';
    td.textContent = 'Sem parciais disponíveis neste arquivo.';
    tr.appendChild(td);
    els.lapsBody.appendChild(tr);
    return;
  }

  els.lapsSourceBadge.textContent = act.laps[0].source === 'fit' ? 'Laps nativos (.fit)' : 'Splits automáticos (1 km)';

  for (const lap of act.laps) {
    const tr = document.createElement('tr');
    const cols = [
      lap.label,
      `${lap.distanceKm.toFixed(2).replace('.', ',')} km`,
      formatDuration(lap.timeSec),
      formatPace(lap.avgSpeedMs, isRun),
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
  const info = {
    arquivo: act.fileName,
    tamanhoBytes: act.fileSize,
    origem: act.source === 'google-drive' ? 'Google Drive (drive.file)' : act.source === 'demo' ? 'Binário .FIT sintético (Demo)' : 'Arquivo local',
    protocoloFIT: hdr.protocolVersion || '—',
    perfilFIT: hdr.profileVersion || '—',
    integridadeCRC16: act.crcValid ? 'OK' : 'Aviso (CRC divergente ou zerado)',
    esporte: `${act.meta.sportLabel}${act.meta.subSportLabel ? ' / ' + act.meta.subSportLabel : ''}`,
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

  els.actTitle.textContent = `${act.meta.sportLabel}${act.meta.subSportLabel ? ' · ' + act.meta.subSportLabel : ''}`;
  els.actSubtitle.textContent = `${formatDatePt(act.meta.startTime)} · ${act.meta.deviceLabel} · ${act.fileName}`;
  els.actSourceBadge.textContent = act.source === 'google-drive'
    ? 'Google Drive'
    : act.source === 'demo'
      ? 'Demo (.fit sintético)'
      : 'Local (.fit)';
  els.crcBadge.textContent = act.crcValid ? 'FIT CRC OK' : 'FIT lido (CRC parcial)';
  els.crcBadge.className = `badge ${act.crcValid ? 'badge-ok' : 'badge-warn'}`;

  renderKpis(act);

  renderRouteSvg(els.routeSvg, act.gpsPoints, {
    trimEndsPct: state.privacyTrim ? 0.03 : 0,
    showMarkers: true
  });

  // Update metric buttons
  els.metricButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.metric === state.activeMetric);
  });
  renderTelemetryChart(els.chartSvg, els.chartReadout, act, state.activeMetric);

  renderZones(act);
  renderLaps(act);
  renderInspector(act);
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

  els.fileInput.addEventListener('change', (e) => {
    handleLocalFiles(e.target.files);
    e.target.value = '';
  });

  els.btnLocalFile.addEventListener('click', () => els.fileInput.click());
  els.btnDrive.addEventListener('click', handleDriveButtonClick);
  els.btnDriveSettings.addEventListener('click', () => openDriveConfigDialog());
  els.btnDriveAuthorizeOpen.addEventListener('click', async () => {
    if (state.pendingDriveState) {
      await loadDriveFilesFromState(state.pendingDriveState);
    }
  });

  els.btnDemo.addEventListener('click', () => {
    hideStatus();
    try {
      const sampleBuf = generateSampleFitBuffer();
      addParsedActivity(sampleBuf, 'demo-corrida-8km.fit', 'demo');
      showStatus('Treino demonstrativo decodificado a partir de um arquivo .FIT binário real gerado na memória.', 'success');
    } catch (err) {
      showStatus(`Erro ao gerar demo: ${err.message}`, 'error');
    }
  });

  // Drag & drop anywhere on dropzone or window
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

  els.btnCloseModal.addEventListener('click', closeDriveConfigDialog);
  els.driveModal.addEventListener('click', (e) => {
    if (e.target === els.driveModal) closeDriveConfigDialog();
  });

  els.driveConfigForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    saveSessionGoogleConfig({
      clientId: els.cfgClientId.value,
      apiKey: els.cfgApiKey.value,
      appId: els.cfgAppId.value
    });
    closeDriveConfigDialog();
    showStatus('Configuração do Google Drive salva nesta sessão.', 'success');

    if (state.pendingDriveState) {
      await loadDriveFilesFromState(state.pendingDriveState);
    }
  });
}

function init() {
  els.themeToggle = $('themeToggle');
  els.dropZone = $('dropZone');
  els.fileInput = $('fileInput');
  els.btnLocalFile = $('btnLocalFile');
  els.btnDrive = $('btnDrive');
  els.btnDriveSettings = $('btnDriveSettings');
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
  els.inspectorPre = $('inspectorPre');
  els.btnExportJson = $('btnExportJson');
  els.btnExportCsv = $('btnExportCsv');
  els.driveModal = $('driveModal');
  els.btnCloseModal = $('btnCloseModal');
  els.driveConfigForm = $('driveConfigForm');
  els.cfgClientId = $('cfgClientId');
  els.cfgApiKey = $('cfgApiKey');
  els.cfgAppId = $('cfgAppId');
  els.cfgHint = $('cfgHint');

  initTheme();
  bindEvents();

  // Check if opened directly from Google Drive ("Open with")
  // Show a 1-click button immediately so browser popup blockers never trap OAuth
  const driveState = parseDriveOpenState();
  if (driveState) {
    showDrivePendingBar(driveState);
  }
}

document.addEventListener('DOMContentLoaded', init);
