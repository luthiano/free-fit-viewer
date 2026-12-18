/**
 * Free FIT Viewer — Exporters:
 * 1. Save to Google Calendar via official TEMPLATE URL (zero OAuth, follows fit2cal standard)
 * 2. Universal GPX Converter & Privacy Anonymizer (trims start/end meters, strips HR/timestamps)
 * 100% client-side, zero external dependencies.
 */

import { formatDuration, formatPace, haversineMeters } from './fit-parser.js';

// Matches fit2cal Formatter.gs emoji & activity naming conventions
export function classifyActivityStyle(activity, lang = 'pt-BR') {
  const isEn = lang === 'en';
  const sport = activity?.meta?.sportCode ?? 0;
  const sub = activity?.meta?.subSportCode ?? 0;
  const hasGps = Boolean(activity?.meta?.hasGps);

  if (sport === 1) {
    if (sub === 1 || (!hasGps && (activity?.summary?.distanceKm || 0) > 0)) {
      return { emoji: '🏃‍♂️', label: isEn ? 'Treadmill Run' : 'Corrida (Esteira)', unitMode: 'km', speedMode: 'pace' };
    }
    if (sub === 3) {
      return { emoji: '🏃‍♂️', label: isEn ? 'Trail Run' : 'Corrida em Trilha', unitMode: 'km', speedMode: 'pace' };
    }
    return { emoji: '🏃‍♂️', label: isEn ? 'Run' : 'Corrida', unitMode: 'km', speedMode: 'pace' };
  }

  if (sport === 2) {
    if (sub === 5 || sub === 6 || sub === 58 || !hasGps) {
      return { emoji: '🚴', label: isEn ? 'Indoor Cycling' : 'Ciclismo Indoor', unitMode: 'km', speedMode: 'kmh' };
    }
    if (sub === 8) {
      return { emoji: '🚵', label: 'Mountain Bike', unitMode: 'km', speedMode: 'kmh' };
    }
    if (sub === 46) {
      return { emoji: '🚴', label: isEn ? 'Gravel Ride' : 'Ciclismo Gravel', unitMode: 'km', speedMode: 'kmh' };
    }
    return { emoji: '🚴', label: isEn ? 'Cycling' : 'Ciclismo', unitMode: 'km', speedMode: 'kmh' };
  }

  if (sport === 5) {
    if (sub === 18) {
      return { emoji: '🏊', label: isEn ? 'Open Water Swim' : 'Natação (Águas Abertas)', unitMode: 'm', speedMode: 'pace100' };
    }
    return { emoji: '🏊', label: isEn ? 'Pool Swim' : 'Natação (Piscina)', unitMode: 'm', speedMode: 'pace100' };
  }

  if (sport === 10) {
    if (sub === 20) {
      return { emoji: '🏋️', label: isEn ? 'Strength Training' : 'Musculação', unitMode: 'none', speedMode: 'none' };
    }
    if (sub === 43) {
      return { emoji: '🧘', label: isEn ? 'Yoga' : 'Ioga', unitMode: 'none', speedMode: 'none' };
    }
    if (sub === 44) {
      return { emoji: '🧘', label: 'Pilates', unitMode: 'none', speedMode: 'none' };
    }
    return { emoji: '🏋️', label: isEn ? 'Workout' : 'Treino', unitMode: 'none', speedMode: 'none' };
  }

  if (sport === 11) {
    return { emoji: '🚶', label: isEn ? 'Walk' : 'Caminhada', unitMode: 'km', speedMode: 'pace' };
  }
  if (sport === 17) {
    return { emoji: '🥾', label: isEn ? 'Hike' : 'Trilha', unitMode: 'km', speedMode: 'pace' };
  }
  if (sport === 21) {
    return { emoji: '🚣', label: isEn ? 'Rowing' : 'Remo', unitMode: 'km', speedMode: 'kmh' };
  }
  if (sport === 41) {
    return { emoji: '🛶', label: isEn ? 'Kayaking' : 'Caiaque', unitMode: 'km', speedMode: 'kmh' };
  }
  if (sport === 4) {
    return { emoji: '🔥', label: isEn ? 'Fitness Workout' : 'Treino Fitness', unitMode: 'none', speedMode: 'none' };
  }
  if (sport === 6) {
    return { emoji: '🏀', label: isEn ? 'Basketball' : 'Basquete', unitMode: 'none', speedMode: 'none' };
  }
  if (sport === 7) {
    return { emoji: '⚽', label: isEn ? 'Soccer' : 'Futebol', unitMode: 'none', speedMode: 'none' };
  }
  if (sport === 8) {
    return { emoji: '🎾', label: isEn ? 'Tennis' : 'Tênis', unitMode: 'none', speedMode: 'none' };
  }

  return { emoji: '🏅', label: isEn ? 'Workout' : 'Treino', unitMode: 'km', speedMode: 'kmh' };
}

function formatNumLocale(val, digits, lang) {
  const s = Number(val).toFixed(digits);
  return lang === 'en' ? s : s.replace('.', ',');
}

function formatShortDurationForTitle(sec) {
  const totalMin = Math.max(1, Math.round((sec || 0) / 60));
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h}h ${String(m).padStart(2, '0')}min` : `${h}h`;
}

function formatSwimPace100m(speedMs) {
  if (!speedMs || speedMs <= 0.1) return '—';
  const secPer100 = 100 / speedMs;
  const m = Math.floor(secPer100 / 60);
  const s = Math.round(secPer100 % 60);
  if (s === 60) return `${m + 1}:00 /100m`;
  return `${m}:${String(s).padStart(2, '0')} /100m`;
}

/**
 * Builds the Google Calendar event title following the fit2cal convention:
 * - Outdoor/distance: "🏃‍♂️ Corrida · 8,2 km (47 min)"
 * - Pool swim: "🏊 Natação (Piscina) · 1.500 m (35 min)"
 * - Indoor/strength: "🏋️ Musculação · 52 min"
 */
export function buildFit2CalTitle(activity, lang = 'pt-BR') {
  const style = classifyActivityStyle(activity, lang);
  const s = activity.summary;
  const durStr = formatShortDurationForTitle(s.timerSec || s.elapsedSec || 60);

  if (style.unitMode === 'm' && s.distanceKm > 0.01) {
    const meters = Math.round(s.distanceKm * 1000);
    const metersStr = lang === 'en' ? meters.toLocaleString('en-US') : meters.toLocaleString('pt-BR');
    return `${style.emoji} ${style.label} · ${metersStr} m (${durStr})`;
  }

  if (style.unitMode === 'km' && s.distanceKm >= 0.05) {
    const distStr = formatNumLocale(s.distanceKm, 1, lang);
    return `${style.emoji} ${style.label} · ${distStr} km (${durStr})`;
  }

  return `${style.emoji} ${style.label} · ${durStr}`;
}

/**
 * Builds the event description following fit2cal format (zero raw GPS coordinates).
 * Includes clickable Google Drive file link when opened from Google Drive.
 */
export function buildFit2CalDescription(activity, lang = 'pt-BR') {
  const isEn = lang === 'en';
  const style = classifyActivityStyle(activity, lang);
  const s = activity.summary;
  const lines = [];

  lines.push(`${isEn ? 'Activity' : 'Modalidade'}: ${style.emoji} ${style.label}`);

  if (s.distanceKm >= 0.01) {
    if (style.unitMode === 'm') {
      const m = Math.round(s.distanceKm * 1000);
      lines.push(`${isEn ? 'Distance' : 'Distância'}: ${m} m`);
    } else {
      lines.push(`${isEn ? 'Distance' : 'Distância'}: ${formatNumLocale(s.distanceKm, 2, lang)} km`);
    }
  }

  const moveStr = formatDuration(s.timerSec);
  const elapStr = formatDuration(s.elapsedSec);
  if (s.elapsedSec > s.timerSec + 10) {
    lines.push(`${isEn ? 'Duration' : 'Duração'}: ${moveStr} (${isEn ? 'elapsed' : 'decorrido'}: ${elapStr})`);
  } else {
    lines.push(`${isEn ? 'Duration' : 'Duração'}: ${moveStr}`);
  }

  if (s.avgSpeedMs && s.avgSpeedMs > 0.1 && style.speedMode !== 'none') {
    if (style.speedMode === 'pace100') {
      lines.push(`${isEn ? 'Avg pace' : 'Ritmo médio'}: ${formatSwimPace100m(s.avgSpeedMs)}`);
    } else if (style.speedMode === 'pace') {
      const pace = formatPace(s.avgSpeedMs, true);
      lines.push(`${isEn ? 'Avg pace' : 'Ritmo médio'}: ${isEn ? pace.replace(',', '.') : pace}`);
    } else {
      lines.push(`${isEn ? 'Avg speed' : 'Velocidade média'}: ${formatNumLocale(s.avgSpeedMs * 3.6, 1, lang)} km/h`);
    }
  }

  if (s.avgHr != null) {
    const maxPart = s.maxHr != null ? ` · ${isEn ? 'max' : 'máx'} ${s.maxHr} bpm` : '';
    lines.push(`${isEn ? 'Heart rate' : 'Frequência cardíaca'}: ${isEn ? 'avg' : 'média'} ${s.avgHr} bpm${maxPart}`);
  }

  if (s.totalAscent != null && s.totalAscent > 0) {
    const descPart = s.totalDescent != null && s.totalDescent > 0
      ? ` · -${Math.round(s.totalDescent)} m`
      : '';
    lines.push(`${isEn ? 'Elevation' : 'Elevação'}: +${Math.round(s.totalAscent)} m${descPart}`);
  }

  if (s.avgCadence != null) {
    lines.push(`${isEn ? 'Avg cadence' : 'Cadência média'}: ${s.avgCadence} ${s.cadenceUnit}`);
  }

  if (s.avgPower != null && s.avgPower > 0) {
    lines.push(`${isEn ? 'Avg power' : 'Potência média'}: ${s.avgPower} W`);
  }

  if (s.calories != null && s.calories > 0) {
    lines.push(`${isEn ? 'Calories' : 'Calorias'}: ${s.calories} kcal`);
  }

  if (activity.meta.deviceLabel) {
    lines.push(`${isEn ? 'Device' : 'Dispositivo'}: ${activity.meta.deviceLabel}`);
  }

  lines.push('');

  if (activity.driveFileId) {
    const driveUrl = activity.driveUrl || `https://drive.google.com/file/d/${encodeURIComponent(activity.driveFileId)}/view`;
    lines.push(`${isEn ? 'Workout file (Google Drive)' : 'Arquivo do treino (Google Drive)'}: ${driveUrl}`);
  } else {
    lines.push(`${isEn ? 'Workout file' : 'Arquivo do treino'}: ${activity.fileName}`);
  }

  lines.push('');
  lines.push(isEn
    ? 'Created with Free FIT Viewer (https://luthiano.com/free-fit-viewer/)'
    : 'Criado via Free FIT Viewer (https://luthiano.com/free-fit-viewer/)');

  return lines.join('\n');
}

function toGoogleCalendarUtcStamp(date) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return (
    d.getUTCFullYear() +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    'T' +
    pad(d.getUTCHours()) +
    pad(d.getUTCMinutes()) +
    pad(d.getUTCSeconds()) +
    'Z'
  );
}

/**
 * Generates an official Google Calendar TEMPLATE URL (opens pre-filled event creation form).
 * Zero OAuth scopes required.
 */
export function buildGoogleCalendarUrl(activity, lang = 'pt-BR') {
  const start = activity.meta.startTime instanceof Date && !Number.isNaN(activity.meta.startTime.getTime())
    ? activity.meta.startTime
    : new Date();
  const durationSec = Math.max(60, activity.summary.elapsedSec || activity.summary.timerSec || 60);
  const end = new Date(start.getTime() + durationSec * 1000);

  const title = buildFit2CalTitle(activity, lang);
  let details = buildFit2CalDescription(activity, lang);

  // Keep well within safe browser URL length limits
  if (details.length > 1400) {
    details = `${details.slice(0, 1397)}...`;
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${toGoogleCalendarUtcStamp(start)}/${toGoogleCalendarUtcStamp(end)}`,
    details
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

// ============================================================================
// Universal GPX Converter + Privacy Anonymizer
// ============================================================================

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Trims start and end of a GPS track by real distance in meters (privacy fence).
 * Never returns fewer than 2 points if the original track has >= 2 points.
 */
export function trimGpsPointsByMeters(gpsPoints, trimMeters = 0) {
  if (!gpsPoints || gpsPoints.length < 2 || !trimMeters || trimMeters <= 0) {
    return gpsPoints || [];
  }

  // Compute cumulative distance along GPS points
  const cum = new Array(gpsPoints.length);
  cum[0] = 0;
  for (let i = 1; i < gpsPoints.length; i++) {
    cum[i] = cum[i - 1] + haversineMeters(
      gpsPoints[i - 1].lat,
      gpsPoints[i - 1].lon,
      gpsPoints[i].lat,
      gpsPoints[i].lon
    );
  }

  const totalDist = cum[cum.length - 1];
  // If track is shorter than 2.2x trimMeters, cap trim to 15% from each end so route remains visible
  const effectiveTrim = totalDist > trimMeters * 2.2 ? trimMeters : totalDist * 0.15;

  let startIdx = 0;
  while (startIdx < gpsPoints.length - 2 && cum[startIdx] < effectiveTrim) {
    startIdx++;
  }

  const endLimit = totalDist - effectiveTrim;
  let endIdx = gpsPoints.length - 1;
  while (endIdx > startIdx + 1 && cum[endIdx] > endLimit) {
    endIdx--;
  }

  return gpsPoints.slice(startIdx, endIdx + 1);
}

/**
 * Exports any loaded workout (with GPS) to a clean GPX 1.1 XML string with privacy controls.
 */
export function buildSanitizedGpx(activity, {
  trimMeters = 300,
  stripHr = false,
  stripCadence = false,
  stripTimestamps = false,
  stripElevation = false,
  lang = 'pt-BR'
} = {}) {
  const rawGps = activity?.gpsPoints || [];
  if (rawGps.length < 2) {
    throw new Error(lang === 'en'
      ? 'This workout does not contain GPS coordinates to export as GPX.'
      : 'Este treino não possui coordenadas GPS para exportar em GPX.');
  }

  const pts = trimGpsPointsByMeters(rawGps, trimMeters);
  const style = classifyActivityStyle(activity, lang);
  const trkName = activity.meta.activityName || `${style.label}${trimMeters > 0 ? (lang === 'en' ? ' (Privacy Trimmed)' : ' (Privacidade)') : ''}`;

  const useExtensions = (!stripHr && pts.some((p) => p.hr != null && p.hr > 30))
    || (!stripCadence && pts.some((p) => p.cadence != null && p.cadence > 0));

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<gpx version="1.1" creator="Free FIT Viewer (luthiano.com/free-fit-viewer)" xmlns="http://www.topografix.com/GPX/1/1"${useExtensions ? ' xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"' : ''}>`,
    '  <metadata>',
    `    <name>${escapeXml(trkName)}</name>`,
    `    <desc>${escapeXml(lang === 'en' ? 'Exported locally by Free FIT Viewer (zero upload)' : 'Exportado localmente pelo Free FIT Viewer (zero upload)')}</desc>`,
  ];

  if (!stripTimestamps && pts[0]?.timestamp instanceof Date) {
    lines.push(`    <time>${pts[0].timestamp.toISOString()}</time>`);
  }

  lines.push('  </metadata>');
  lines.push('  <trk>');
  lines.push(`    <name>${escapeXml(trkName)}</name>`);
  lines.push(`    <type>${escapeXml(style.label)}</type>`);
  lines.push('    <trkseg>');

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const latStr = Number(p.lat).toFixed(6);
    const lonStr = Number(p.lon).toFixed(6);
    const inner = [];

    if (!stripElevation && p.altitudeM != null && Number.isFinite(p.altitudeM)) {
      inner.push(`        <ele>${Number(p.altitudeM).toFixed(1)}</ele>`);
    }
    if (!stripTimestamps && p.timestamp instanceof Date && !Number.isNaN(p.timestamp.getTime())) {
      inner.push(`        <time>${p.timestamp.toISOString()}</time>`);
    }

    const extLines = [];
    if (!stripHr && p.hr != null && p.hr > 30) {
      extLines.push(`            <gpxtpx:hr>${Math.round(p.hr)}</gpxtpx:hr>`);
    }
    if (!stripCadence && p.cadence != null && p.cadence > 0) {
      extLines.push(`            <gpxtpx:cad>${Math.round(p.cadence)}</gpxtpx:cad>`);
    }
    if (extLines.length) {
      inner.push('        <extensions>');
      inner.push('          <gpxtpx:TrackPointExtension>');
      inner.push(...extLines);
      inner.push('          </gpxtpx:TrackPointExtension>');
      inner.push('        </extensions>');
    }

    if (inner.length) {
      lines.push(`      <trkpt lat="${latStr}" lon="${lonStr}">`);
      lines.push(...inner);
      lines.push('      </trkpt>');
    } else {
      lines.push(`      <trkpt lat="${latStr}" lon="${lonStr}" />`);
    }
  }

  lines.push('    </trkseg>');
  lines.push('  </trk>');
  lines.push('</gpx>');

  return {
    xml: lines.join('\n'),
    originalPoints: rawGps.length,
    exportedPoints: pts.length,
    trimmedPoints: rawGps.length - pts.length
  };
}
