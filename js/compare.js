/**
 * Free FIT Viewer — Side-by-Side Workout Comparison (Compare / Ghost Overlay)
 * Computes KPI deltas (A vs B) and split-by-split comparison rows.
 * 100% client-side, zero dependencies.
 */

import { formatDuration, formatPace } from './fit-parser.js';
import { formatDecimal, getLang, t } from './i18n.js';

function formatSignedDuration(deltaSec) {
  if (deltaSec == null || !Number.isFinite(deltaSec)) return '—';
  const sign = deltaSec > 0 ? '+' : deltaSec < 0 ? '-' : '';
  const abs = Math.abs(Math.round(deltaSec));
  if (abs === 0) return '0s';
  if (abs < 60) return `${sign}${abs}s`;
  const m = Math.floor(abs / 60);
  const s = abs % 60;
  return `${sign}${m}m ${String(s).padStart(2, '0')}s`;
}

function formatPaceDelta(speedA, speedB, isRunning) {
  if (!speedA || !speedB || speedA <= 0.1 || speedB <= 0.1) {
    return { text: '—', tone: 'neutral' };
  }
  if (isRunning) {
    // Pace in sec/km: lower in A than B is faster (better = positive)
    const secA = 1000 / speedA;
    const secB = 1000 / speedB;
    const diff = Math.round(secA - secB);
    if (Math.abs(diff) === 0) return { text: '0s/km', tone: 'neutral' };
    const sign = diff > 0 ? '+' : '-';
    const abs = Math.abs(diff);
    const txt = abs >= 60
      ? `${sign}${Math.floor(abs / 60)}m${String(abs % 60).padStart(2, '0')}s/km`
      : `${sign}${abs}s/km`;
    return { text: txt, tone: diff < 0 ? 'good' : 'bad' };
  }

  // Cycling/other speed in km/h: higher in A than B is faster (better = positive)
  const kmhA = speedA * 3.6;
  const kmhB = speedB * 3.6;
  const diff = kmhA - kmhB;
  if (Math.abs(diff) < 0.05) return { text: '0 km/h', tone: 'neutral' };
  const sign = diff > 0 ? '+' : '';
  return { text: `${sign}${formatDecimal(diff, 1)} km/h`, tone: diff > 0 ? 'good' : 'bad' };
}

function formatLocalizedSpeed(speedMs, isRunning) {
  const s = formatPace(speedMs, isRunning);
  return getLang() === 'en' ? s.replace(',', '.') : s;
}

export function buildComparisonKpis(actA, actB) {
  const sA = actA.summary;
  const sB = actB.summary;
  const isRun = actA.meta.isRunning && actB.meta.isRunning;

  const distDiff = (sA.distanceKm || 0) - (sB.distanceKm || 0);
  const timeDiff = (sA.timerSec || 0) - (sB.timerSec || 0);
  const paceDelta = formatPaceDelta(sA.avgSpeedMs, sB.avgSpeedMs, isRun);
  const hrDiff = (sA.avgHr != null && sB.avgHr != null) ? sA.avgHr - sB.avgHr : null;
  const ascDiff = (sA.totalAscent != null && sB.totalAscent != null)
    ? Math.round(sA.totalAscent - sB.totalAscent)
    : null;

  return [
    {
      label: t('kpiDistance'),
      valA: sA.distanceKm > 0 ? `${formatDecimal(sA.distanceKm, 2)} km` : '—',
      valB: sB.distanceKm > 0 ? `${formatDecimal(sB.distanceKm, 2)} km` : '—',
      delta: Math.abs(distDiff) >= 0.01
        ? `${distDiff > 0 ? '+' : ''}${formatDecimal(distDiff, 2)} km`
        : '0 km',
      tone: 'neutral'
    },
    {
      label: t('kpiDuration'),
      valA: formatDuration(sA.timerSec),
      valB: formatDuration(sB.timerSec),
      delta: formatSignedDuration(timeDiff),
      tone: Math.abs(distDiff) < 0.25 && Math.abs(timeDiff) > 2
        ? (timeDiff < 0 ? 'good' : 'bad')
        : 'neutral'
    },
    {
      label: isRun ? t('kpiAvgPace') : t('kpiAvgSpeed'),
      valA: formatLocalizedSpeed(sA.avgSpeedMs, isRun),
      valB: formatLocalizedSpeed(sB.avgSpeedMs, isRun),
      delta: paceDelta.text,
      tone: paceDelta.tone
    },
    {
      label: t('kpiHr'),
      valA: sA.avgHr != null ? `${sA.avgHr} bpm` : '—',
      valB: sB.avgHr != null ? `${sB.avgHr} bpm` : '—',
      delta: hrDiff != null ? `${hrDiff > 0 ? '+' : ''}${hrDiff} bpm` : '—',
      tone: hrDiff != null && Math.abs(hrDiff) >= 2 ? (hrDiff < 0 ? 'good' : 'bad') : 'neutral'
    },
    {
      label: t('kpiElevation'),
      valA: sA.totalAscent != null ? `+${Math.round(sA.totalAscent)} m` : '—',
      valB: sB.totalAscent != null ? `+${Math.round(sB.totalAscent)} m` : '—',
      delta: ascDiff != null ? `${ascDiff > 0 ? '+' : ''}${ascDiff} m` : '—',
      tone: 'neutral'
    }
  ];
}

export function buildComparisonSplits(actA, actB) {
  const isRun = actA.meta.isRunning && actB.meta.isRunning;
  const maxLaps = Math.max(actA.laps.length, actB.laps.length);
  const rows = [];

  for (let i = 0; i < maxLaps; i++) {
    const lA = actA.laps[i] || null;
    const lB = actB.laps[i] || null;
    const pDelta = (lA && lB)
      ? formatPaceDelta(lA.avgSpeedMs, lB.avgSpeedMs, isRun)
      : { text: '—', tone: 'neutral' };
    const hrDelta = (lA?.avgHr != null && lB?.avgHr != null) ? lA.avgHr - lB.avgHr : null;

    rows.push({
      label: `#${i + 1}`,
      paceA: lA ? formatLocalizedSpeed(lA.avgSpeedMs, isRun) : '—',
      paceB: lB ? formatLocalizedSpeed(lB.avgSpeedMs, isRun) : '—',
      paceDeltaText: pDelta.text,
      paceDeltaTone: pDelta.tone,
      hrA: lA?.avgHr != null ? `${lA.avgHr} bpm` : '—',
      hrB: lB?.avgHr != null ? `${lB.avgHr} bpm` : '—',
      hrDeltaText: hrDelta != null ? `${hrDelta > 0 ? '+' : ''}${hrDelta} bpm` : '—',
      hrDeltaTone: hrDelta != null && Math.abs(hrDelta) >= 2 ? (hrDelta < 0 ? 'good' : 'bad') : 'neutral'
    });
  }

  return rows;
}
