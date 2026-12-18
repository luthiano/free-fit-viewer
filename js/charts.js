/**
 * Lightweight zero-dependency SVG visualizations for Free FIT Viewer:
 * - Normalized route silhouette (privacy-first, zero street tiles or external map calls)
 * - Interactive multi-metric telemetry chart (HR, Pace/Speed, Altitude, Cadence)
 */
import { formatDuration, formatPace } from './fit-parser.js';
import { t, formatDecimal } from './i18n.js';

function downsample(records, maxPoints = 220) {
  if (records.length <= maxPoints) return records;
  const step = records.length / maxPoints;
  const out = [];
  for (let i = 0; i < maxPoints; i++) {
    out.push(records[Math.min(records.length - 1, Math.floor(i * step))]);
  }
  if (out[out.length - 1] !== records[records.length - 1]) {
    out.push(records[records.length - 1]);
  }
  return out;
}

export function renderRouteSvg(svgEl, gpsPoints, { trimEndsPct = 0, showMarkers = true } = {}) {
  svgEl.innerHTML = '';
  if (!gpsPoints || gpsPoints.length < 2) {
    const ns = 'http://www.w3.org/2000/svg';
    const txt = document.createElementNS(ns, 'text');
    txt.setAttribute('x', '50%');
    txt.setAttribute('y', '50%');
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('fill', 'var(--ink-muted)');
    txt.setAttribute('font-size', '13');
    txt.textContent = t('routeNoGps');
    svgEl.appendChild(txt);
    return;
  }

  let pts = gpsPoints;
  if (trimEndsPct > 0 && pts.length > 20) {
    const cut = Math.floor(pts.length * trimEndsPct);
    pts = pts.slice(cut, pts.length - cut);
  }
  pts = downsample(pts, 260);

  // Project lat/lon with equirectangular cosine correction
  const avgLatRad = (pts.reduce((s, p) => s + p.lat, 0) / pts.length) * (Math.PI / 180);
  const cosLat = Math.cos(avgLatRad) || 1;
  const projected = pts.map((p) => ({ x: p.lon * cosLat, y: -p.lat }));

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of projected) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const w = 320;
  const h = 220;
  const pad = 22;
  const spanX = Math.max(1e-7, maxX - minX);
  const spanY = Math.max(1e-7, maxY - minY);
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
  const offsetX = (w - spanX * scale) / 2;
  const offsetY = (h - spanY * scale) / 2;

  const coords = projected.map((p) => [
    +(offsetX + (p.x - minX) * scale).toFixed(1),
    +(offsetY + (p.y - minY) * scale).toFixed(1)
  ]);

  const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c[0]} ${c[1]}`).join(' ');
  const first = coords[0];
  const last = coords[coords.length - 1];

  const ns = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs) => {
    const el = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
    return el;
  };

  for (let gx = 40; gx < w; gx += 40) {
    svgEl.appendChild(mk('line', { x1: gx, y1: 0, x2: gx, y2: h, stroke: 'var(--border)', 'stroke-opacity': '0.45', 'stroke-width': 1 }));
  }
  for (let gy = 40; gy < h; gy += 40) {
    svgEl.appendChild(mk('line', { x1: 0, y1: gy, x2: w, y2: gy, stroke: 'var(--border)', 'stroke-opacity': '0.45', 'stroke-width': 1 }));
  }

  svgEl.appendChild(mk('path', {
    d: pathD,
    fill: 'none',
    stroke: 'var(--teal)',
    'stroke-width': 6,
    'stroke-opacity': '0.18',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round'
  }));

  svgEl.appendChild(mk('path', {
    d: pathD,
    fill: 'none',
    stroke: 'var(--teal)',
    'stroke-width': 2.8,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round'
  }));

  if (showMarkers) {
    svgEl.appendChild(mk('circle', {
      cx: first[0], cy: first[1], r: 5,
      fill: '#14a88d', stroke: 'var(--surface)', 'stroke-width': 2
    }));
    svgEl.appendChild(mk('circle', {
      cx: last[0], cy: last[1], r: 5,
      fill: 'var(--navy)', stroke: 'var(--surface)', 'stroke-width': 2
    }));
  }
}

const METRIC_META = {
  hr: {
    labelKey: 'metricHrLong',
    unit: 'bpm',
    color: '#e05263',
    extract: (r) => (r.hr != null && r.hr > 30 ? r.hr : null),
    format: (v) => `${Math.round(v)} bpm`,
    invert: false,
    nonNegative: true
  },
  pace: {
    labelKey: 'metricPaceLong',
    unit: '',
    color: '#009aab',
    extract: (r, isRunning) => {
      if (!r.speedMs || r.speedMs <= 0.4) return null;
      return isRunning ? Math.min(900, 1000 / r.speedMs) : r.speedMs * 3.6;
    },
    format: (v, isRunning) => {
      if (!isRunning) return `${formatDecimal(v, 1)} km/h`;
      const m = Math.floor(v / 60);
      const s = Math.round(v % 60);
      if (s === 60) return `${m + 1}:00 /km`;
      return `${m}:${String(s).padStart(2, '0')} /km`;
    },
    invert: true,
    nonNegative: true
  },
  altitude: {
    labelKey: 'metricAltitudeLong',
    unit: 'm',
    color: '#2b7de9',
    extract: (r) => r.altitudeM,
    format: (v) => `${Math.round(v)} m`,
    invert: false,
    nonNegative: false
  },
  cadence: {
    labelKey: 'metricCadenceLong',
    unit: 'spm',
    color: '#8b5cf6',
    extract: (r) => (r.cadence != null && r.cadence > 0 ? r.cadence : null),
    format: (v, isRunning) => `${Math.round(v)} ${isRunning ? 'spm' : 'rpm'}`,
    invert: false,
    nonNegative: true
  }
};

export function renderTelemetryChart(svgEl, readoutEl, activity, metricKey) {
  svgEl.innerHTML = '';
  const meta = METRIC_META[metricKey] || METRIC_META.hr;
  const metricLabel = t(meta.labelKey);
  const isRunning = activity.meta.isRunning;
  const invertY = metricKey === 'pace' && isRunning;

  const rawPoints = activity.records
    .map((r) => ({
      rec: r,
      x: r.distM != null ? r.distM / 1000 : r.t / 60,
      y: meta.extract(r, isRunning)
    }))
    .filter((p) => p.y != null && Number.isFinite(p.y));

  if (rawPoints.length < 2) {
    const ns = 'http://www.w3.org/2000/svg';
    const txt = document.createElementNS(ns, 'text');
    txt.setAttribute('x', '50%');
    txt.setAttribute('y', '50%');
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('fill', 'var(--ink-muted)');
    txt.setAttribute('font-size', '13');
    txt.textContent = t('chartNoSeries', { metric: metricLabel.toLowerCase() });
    svgEl.appendChild(txt);
    if (readoutEl) readoutEl.textContent = t('chartNoDataReadout');
    return;
  }

  const pts = downsample(rawPoints, 240);
  const w = 680;
  const h = 210;
  const padL = 48;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const minX = pts[0].x;
  const maxX = Math.max(minX + 0.01, pts[pts.length - 1].x);
  const ys = pts.map((p) => p.y);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);
  if (Math.abs(maxY - minY) < 1e-4) {
    minY -= 1;
    maxY += 1;
  } else {
    const margin = (maxY - minY) * 0.08;
    minY -= margin;
    maxY += margin;
  }
  if (meta.nonNegative && minY < 0) {
    minY = 0;
  }

  const mapX = (x) => padL + ((x - minX) / (maxX - minX)) * plotW;
  const mapY = (y) => {
    const ratio = (y - minY) / (maxY - minY);
    return invertY ? padT + ratio * plotH : padT + (1 - ratio) * plotH;
  };

  const ns = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs, text) => {
    const el = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
    if (text != null) el.textContent = text;
    return el;
  };

  const defs = mk('defs', {});
  const gradId = `grad-${metricKey}`;
  const grad = mk('linearGradient', { id: gradId, x1: '0', y1: '0', x2: '0', y2: '1' });
  grad.appendChild(mk('stop', { offset: '0%', 'stop-color': meta.color, 'stop-opacity': '0.28' }));
  grad.appendChild(mk('stop', { offset: '100%', 'stop-color': meta.color, 'stop-opacity': '0.02' }));
  defs.appendChild(grad);
  svgEl.appendChild(defs);

  for (let i = 0; i <= 3; i++) {
    const frac = i / 3;
    const val = invertY ? (minY + frac * (maxY - minY)) : (maxY - frac * (maxY - minY));
    const yPos = padT + frac * plotH;
    svgEl.appendChild(mk('line', {
      x1: padL, y1: yPos, x2: w - padR, y2: yPos,
      stroke: 'var(--border)', 'stroke-dasharray': i === 3 ? '' : '3 3'
    }));
    let labelTxt;
    if (metricKey === 'pace' && isRunning) {
      const m = Math.floor(val / 60);
      const s = Math.round(val % 60);
      labelTxt = s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, '0')}`;
    } else {
      labelTxt = `${Math.round(val)}`;
    }
    svgEl.appendChild(mk('text', {
      x: padL - 7, y: yPos + 3.5, 'text-anchor': 'end',
      fill: 'var(--ink-muted)', 'font-size': 10.5
    }, labelTxt));
  }

  const useDist = activity.records.some((r) => r.distM != null && r.distM > 0);
  for (let i = 0; i <= 4; i++) {
    const frac = i / 4;
    const val = minX + frac * (maxX - minX);
    const xPos = padL + frac * plotW;
    const txt = useDist ? `${formatDecimal(val, 1)} km` : `${Math.round(val)} min`;
    svgEl.appendChild(mk('text', {
      x: xPos, y: h - 7, 'text-anchor': i === 0 ? 'start' : i === 4 ? 'end' : 'middle',
      fill: 'var(--ink-muted)', 'font-size': 10.5
    }, txt));
  }

  const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(p.x).toFixed(1)} ${mapY(p.y).toFixed(1)}`).join(' ');
  const areaD = `${lineD} L${mapX(pts[pts.length - 1].x).toFixed(1)} ${(padT + plotH).toFixed(1)} L${mapX(pts[0].x).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  svgEl.appendChild(mk('path', { d: areaD, fill: `url(#${gradId})` }));
  svgEl.appendChild(mk('path', {
    d: lineD, fill: 'none', stroke: meta.color,
    'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
  }));

  const vLine = mk('line', {
    x1: 0, y1: padT, x2: 0, y2: padT + plotH,
    stroke: 'var(--ink-muted)', 'stroke-dasharray': '3 3', opacity: 0
  });
  const dot = mk('circle', {
    cx: 0, cy: 0, r: 4.5,
    fill: 'var(--surface)', stroke: meta.color, 'stroke-width': 2.5, opacity: 0
  });
  svgEl.appendChild(vLine);
  svgEl.appendChild(dot);

  const avgY = ys.reduce((a, b) => a + b, 0) / ys.length;
  const defaultReadout = t('chartDefaultReadout', { avg: meta.format(avgY, isRunning) });
  if (readoutEl) readoutEl.textContent = defaultReadout;

  const overlay = mk('rect', {
    x: padL, y: padT, width: plotW, height: plotH,
    fill: 'transparent', style: 'cursor: crosshair'
  });

  overlay.addEventListener('mousemove', (evt) => {
    const rect = svgEl.getBoundingClientRect();
    const relX = ((evt.clientX - rect.left) / rect.width) * w;
    const clamped = Math.max(padL, Math.min(padL + plotW, relX));
    const frac = (clamped - padL) / plotW;
    const targetX = minX + frac * (maxX - minX);

    let lo = 0;
    let hi = pts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pts[mid].x < targetX) lo = mid + 1;
      else hi = mid;
    }
    const p = pts[lo];
    const px = mapX(p.x);
    const py = mapY(p.y);

    vLine.setAttribute('x1', String(px));
    vLine.setAttribute('x2', String(px));
    vLine.setAttribute('opacity', '1');
    dot.setAttribute('cx', String(px));
    dot.setAttribute('cy', String(py));
    dot.setAttribute('opacity', '1');

    if (readoutEl) {
      const distStr = p.rec.distM != null ? `${formatDecimal(p.rec.distM / 1000, 2)} km` : '';
      const timeStr = formatDuration(p.rec.t);
      const hrStr = p.rec.hr != null && p.rec.hr > 30 ? ` · ${t('chartHrPrefix')} ${p.rec.hr} bpm` : '';
      const paceStr = p.rec.speedMs ? ` · ${formatPace(p.rec.speedMs, isRunning)}` : '';
      readoutEl.textContent = `${distStr ? distStr + ' · ' : ''}${timeStr} · ${metricLabel}: ${meta.format(p.y, isRunning)}${metricKey !== 'hr' ? hrStr : ''}${metricKey !== 'pace' ? paceStr : ''}`;
    }
  });

  overlay.addEventListener('mouseleave', () => {
    vLine.setAttribute('opacity', '0');
    dot.setAttribute('opacity', '0');
    if (readoutEl) readoutEl.textContent = defaultReadout;
  });

  svgEl.appendChild(overlay);
}

/**
 * Side-by-side / Ghost Overlay telemetry comparison chart for 2 workouts
 * aligned by Distance (km) or Elapsed Time (min) for indoor workouts.
 */
export function renderCompareTelemetryChart(svgEl, readoutEl, actA, actB, metricKey) {
  svgEl.innerHTML = '';
  const meta = METRIC_META[metricKey] || METRIC_META.hr;
  const metricLabel = t(meta.labelKey);
  const isRunning = actA.meta.isRunning && actB.meta.isRunning;
  const invertY = metricKey === 'pace' && isRunning;

  const useDist = actA.records.some((r) => r.distM != null && r.distM > 0)
    && actB.records.some((r) => r.distM != null && r.distM > 0);

  const toSeries = (act) => downsample(
    act.records
      .map((r) => ({
        rec: r,
        x: useDist ? (r.distM != null ? r.distM / 1000 : null) : r.t / 60,
        y: meta.extract(r, isRunning)
      }))
      .filter((p) => p.x != null && p.y != null && Number.isFinite(p.x) && Number.isFinite(p.y)),
    220
  );

  const ptsA = toSeries(actA);
  const ptsB = toSeries(actB);

  const ns = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs, text) => {
    const el = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
    if (text != null) el.textContent = text;
    return el;
  };

  if (ptsA.length < 2 && ptsB.length < 2) {
    svgEl.appendChild(mk('text', {
      x: '50%', y: '50%', 'text-anchor': 'middle',
      fill: 'var(--ink-muted)', 'font-size': 13
    }, t('chartNoSeries', { metric: metricLabel.toLowerCase() })));
    if (readoutEl) readoutEl.textContent = t('chartNoDataReadout');
    return;
  }

  const w = 680;
  const h = 230;
  const padL = 48;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const allPts = [...ptsA, ...ptsB];
  const minX = Math.min(...allPts.map((p) => p.x));
  const maxX = Math.max(minX + 0.01, ...allPts.map((p) => p.x));
  let minY = Math.min(...allPts.map((p) => p.y));
  let maxY = Math.max(...allPts.map((p) => p.y));
  if (Math.abs(maxY - minY) < 1e-4) {
    minY -= 1;
    maxY += 1;
  } else {
    const margin = (maxY - minY) * 0.08;
    minY -= margin;
    maxY += margin;
  }
  if (meta.nonNegative && minY < 0) minY = 0;

  const mapX = (x) => padL + ((x - minX) / (maxX - minX)) * plotW;
  const mapY = (y) => {
    const ratio = (y - minY) / (maxY - minY);
    return invertY ? padT + ratio * plotH : padT + (1 - ratio) * plotH;
  };

  // Horizontal grid + Y labels
  for (let i = 0; i <= 3; i++) {
    const frac = i / 3;
    const val = invertY ? (minY + frac * (maxY - minY)) : (maxY - frac * (maxY - minY));
    const yPos = padT + frac * plotH;
    svgEl.appendChild(mk('line', {
      x1: padL, y1: yPos, x2: w - padR, y2: yPos,
      stroke: 'var(--border)', 'stroke-dasharray': i === 3 ? '' : '3 3'
    }));
    let labelTxt;
    if (metricKey === 'pace' && isRunning) {
      const m = Math.floor(val / 60);
      const s = Math.round(val % 60);
      labelTxt = s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, '0')}`;
    } else {
      labelTxt = `${Math.round(val)}`;
    }
    svgEl.appendChild(mk('text', {
      x: padL - 7, y: yPos + 3.5, 'text-anchor': 'end',
      fill: 'var(--ink-muted)', 'font-size': 10.5
    }, labelTxt));
  }

  // X axis labels
  for (let i = 0; i <= 4; i++) {
    const frac = i / 4;
    const val = minX + frac * (maxX - minX);
    const xPos = padL + frac * plotW;
    const txt = useDist ? `${formatDecimal(val, 1)} km` : `${Math.round(val)} min`;
    svgEl.appendChild(mk('text', {
      x: xPos, y: h - 8, 'text-anchor': i === 0 ? 'start' : i === 4 ? 'end' : 'middle',
      fill: 'var(--ink-muted)', 'font-size': 10.5
    }, txt));
  }

  const colorA = '#009aab';
  const colorB = '#e05263';

  const drawPath = (pts, color, dashed) => {
    if (pts.length < 2) return;
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(p.x).toFixed(1)} ${mapY(p.y).toFixed(1)}`).join(' ');
    svgEl.appendChild(mk('path', {
      d,
      fill: 'none',
      stroke: color,
      'stroke-width': dashed ? 2.1 : 2.4,
      'stroke-dasharray': dashed ? '6 4' : '',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round'
    }));
  };

  drawPath(ptsB, colorB, true);
  drawPath(ptsA, colorA, false);

  const vLine = mk('line', {
    x1: 0, y1: padT, x2: 0, y2: padT + plotH,
    stroke: 'var(--ink-muted)', 'stroke-dasharray': '3 3', opacity: 0
  });
  const dotA = mk('circle', { cx: 0, cy: 0, r: 4.5, fill: 'var(--surface)', stroke: colorA, 'stroke-width': 2.5, opacity: 0 });
  const dotB = mk('circle', { cx: 0, cy: 0, r: 4.5, fill: 'var(--surface)', stroke: colorB, 'stroke-width': 2.5, opacity: 0 });
  svgEl.appendChild(vLine);
  svgEl.appendChild(dotA);
  svgEl.appendChild(dotB);

  const findClosest = (pts, targetX) => {
    if (!pts.length) return null;
    if (targetX < pts[0].x || targetX > pts[pts.length - 1].x) return null;
    let lo = 0;
    let hi = pts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pts[mid].x < targetX) lo = mid + 1;
      else hi = mid;
    }
    return pts[lo];
  };

  const defaultReadout = t('compareChartHint');
  if (readoutEl) readoutEl.textContent = defaultReadout;

  const overlay = mk('rect', {
    x: padL, y: padT, width: plotW, height: plotH,
    fill: 'transparent', style: 'cursor: crosshair'
  });

  overlay.addEventListener('mousemove', (evt) => {
    const rect = svgEl.getBoundingClientRect();
    const relX = ((evt.clientX - rect.left) / rect.width) * w;
    const clamped = Math.max(padL, Math.min(padL + plotW, relX));
    const frac = (clamped - padL) / plotW;
    const targetX = minX + frac * (maxX - minX);

    vLine.setAttribute('x1', String(clamped));
    vLine.setAttribute('x2', String(clamped));
    vLine.setAttribute('opacity', '1');

    const pA = findClosest(ptsA, targetX);
    const pB = findClosest(ptsB, targetX);

    if (pA) {
      dotA.setAttribute('cx', String(mapX(pA.x)));
      dotA.setAttribute('cy', String(mapY(pA.y)));
      dotA.setAttribute('opacity', '1');
    } else {
      dotA.setAttribute('opacity', '0');
    }

    if (pB) {
      dotB.setAttribute('cx', String(mapX(pB.x)));
      dotB.setAttribute('cy', String(mapY(pB.y)));
      dotB.setAttribute('opacity', '1');
    } else {
      dotB.setAttribute('opacity', '0');
    }

    if (readoutEl) {
      const xLabel = useDist ? `${formatDecimal(targetX, 2)} km` : `${formatDecimal(targetX, 1)} min`;
      const strA = pA ? meta.format(pA.y, isRunning) : '—';
      const strB = pB ? meta.format(pB.y, isRunning) : '—';
      readoutEl.textContent = `${xLabel} · A: ${strA}  vs  B: ${strB}`;
    }
  });

  overlay.addEventListener('mouseleave', () => {
    vLine.setAttribute('opacity', '0');
    dotA.setAttribute('opacity', '0');
    dotB.setAttribute('opacity', '0');
    if (readoutEl) readoutEl.textContent = defaultReadout;
  });

  svgEl.appendChild(overlay);
}
