/**
 * Free FIT Viewer — Unified multi-format workout loader & XML parsers (.fit, .fit.gz, .tcx, .tcx.gz, .gpx, .gpx.gz)
 * 100% client-side, zero external dependencies (uses native DecompressionStream & DOMParser).
 *
 * Notices:
 * - .FIT and .TCX are formats created by Garmin International, Inc.
 * - .GPX is an open XML schema maintained by TopoGrafix.
 * This module is an independent read-only parser with no affiliation or endorsement.
 */

import {
  parseFitArrayBuffer,
  haversineMeters,
  computeAerobicDecoupling,
  buildAutoKmSplits
} from './fit-parser.js';

export const WORKOUT_EXT_REGEX = /\.(fit|tcx|gpx)(\.gz)?$/i;

export function stripWorkoutExtension(fileName = 'workout') {
  return String(fileName).replace(/\.(fit|tcx|gpx)(\.gz)?$/i, '').replace(/\.gz$/i, '') || 'workout';
}

function isGzipBytes(bytes) {
  return bytes && bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

function hasFitSignature(bytes) {
  if (!bytes || bytes.length < 14) return false;
  return bytes[8] === 0x2e && bytes[9] === 0x46 && bytes[10] === 0x49 && bytes[11] === 0x54; // ".FIT"
}

export async function decompressGzipBuffer(buffer) {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('Este navegador não suporta descompactação gzip nativa (DecompressionStream). Atualize o navegador ou descompacte o arquivo .gz localmente.');
  }
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).arrayBuffer();
}

function detectFormat(rawBytes, fileName = '') {
  const lower = String(fileName).toLowerCase();
  if (hasFitSignature(rawBytes)) return 'fit';

  // Inspect first 1 KB as text for XML signatures
  const sampleLen = Math.min(rawBytes.length, 2048);
  let headText = '';
  try {
    headText = new TextDecoder('utf-8', { fatal: false }).decode(rawBytes.subarray(0, sampleLen));
  } catch {
    headText = '';
  }

  if (/<TrainingCenterDatabase\b/i.test(headText)) return 'tcx';
  if (/<gpx\b/i.test(headText)) return 'gpx';

  if (/\.fit(\.gz)?$/i.test(lower)) return 'fit';
  if (/\.tcx(\.gz)?$/i.test(lower)) return 'tcx';
  if (/\.gpx(\.gz)?$/i.test(lower)) return 'gpx';

  return 'unknown';
}

/**
 * Main entry point: accepts .fit, .fit.gz, .tcx, .tcx.gz, .gpx, .gpx.gz ArrayBuffer
 * and returns a normalized activity object identical in shape to parseFitArrayBuffer().
 */
export async function parseWorkoutArrayBuffer(buffer, fileName = 'workout.fit') {
  const originalSize = buffer.byteLength;
  const inputBytes = new Uint8Array(buffer);
  const wasGzip = isGzipBytes(inputBytes) || /\.gz$/i.test(fileName);

  let workingBuffer = buffer;
  if (isGzipBytes(inputBytes)) {
    workingBuffer = await decompressGzipBuffer(buffer);
  } else if (/\.gz$/i.test(fileName)) {
    // Some servers/Drive responses transparently gunzip content while keeping the .gz name
    workingBuffer = buffer;
  }

  const workingBytes = new Uint8Array(workingBuffer);
  const baseFormat = detectFormat(workingBytes, fileName);

  if (baseFormat === 'fit') {
    const activity = parseFitArrayBuffer(workingBuffer, fileName);
    activity.fileSize = originalSize;
    activity.format = wasGzip ? 'fit.gz' : 'fit';
    activity.compressed = wasGzip;
    return activity;
  }

  if (baseFormat === 'tcx') {
    const xmlText = new TextDecoder('utf-8').decode(workingBytes);
    return parseTcxXml(xmlText, fileName, {
      fileSize: originalSize,
      compressed: wasGzip
    });
  }

  if (baseFormat === 'gpx') {
    const xmlText = new TextDecoder('utf-8').decode(workingBytes);
    return parseGpxXml(xmlText, fileName, {
      fileSize: originalSize,
      compressed: wasGzip
    });
  }

  throw new Error(`Formato não suportado para "${fileName}". Use arquivos .fit, .fit.gz, .tcx, .tcx.gz ou .gpx.`);
}

// ============================================================================
// XML Helpers (namespace-agnostic)
// ============================================================================

function parseXmlDocument(xmlText, formatLabel) {
  if (typeof DOMParser !== 'function') {
    throw new Error(`DOMParser indisponível para ler ${formatLabel}.`);
  }
  const clean = xmlText.charCodeAt(0) === 0xfeff ? xmlText.slice(1) : xmlText;
  const doc = new DOMParser().parseFromString(clean.trim(), 'application/xml');
  const parserErr = doc.getElementsByTagName('parsererror');
  if (parserErr && parserErr.length > 0) {
    throw new Error(`XML ${formatLabel} inválido ou corrompido.`);
  }
  return doc;
}

function findEls(root, localName) {
  if (!root) return [];
  const nsList = root.getElementsByTagNameNS ? root.getElementsByTagNameNS('*', localName) : [];
  if (nsList && nsList.length) return Array.from(nsList);
  const plain = root.getElementsByTagName ? root.getElementsByTagName(localName) : [];
  return Array.from(plain || []);
}

function getFirstElText(root, localName) {
  const list = findEls(root, localName);
  if (!list.length) return '';
  return (list[0].textContent || '').trim();
}

function getFirstElNum(root, localName) {
  const txt = getFirstElText(root, localName);
  if (!txt) return null;
  const n = Number(txt.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function getDirectChildEl(parent, localName) {
  if (!parent || !parent.children) return null;
  const target = localName.toLowerCase();
  for (let i = 0; i < parent.children.length; i++) {
    const ch = parent.children[i];
    const ln = (ch.localName || ch.nodeName || '').replace(/^.*:/, '').toLowerCase();
    if (ln === target) return ch;
  }
  return null;
}

function mapXmlSportType(rawSport, rawName = '') {
  const text = `${rawSport || ''} ${rawName || ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (/trail.?run|corrida.*trilha/.test(text)) return { sportCode: 1, subSportCode: 3 };
  if (/treadmill|esteira|virtual.?run/.test(text)) return { sportCode: 1, subSportCode: 1 };
  if (/\brun\b|running|corrida/.test(text)) return { sportCode: 1, subSportCode: 0 };

  if (/indoor.?cycl|spinning|virtual.?ride|rolo|zwift/.test(text)) return { sportCode: 2, subSportCode: 6 };
  if (/mountain.?bike|\bmtb\b/.test(text)) return { sportCode: 2, subSportCode: 8 };
  if (/gravel/.test(text)) return { sportCode: 2, subSportCode: 46 };
  if (/bik|cycl|ride|ciclismo|pedalada/.test(text)) return { sportCode: 2, subSportCode: 7 };

  if (/swim|natacao/.test(text)) return { sportCode: 5, subSportCode: /open|mar|aberta/.test(text) ? 18 : 17 };
  if (/hike|hiking|trilha/.test(text)) return { sportCode: 17, subSportCode: 0 };
  if (/walk|caminhada/.test(text)) return { sportCode: 11, subSportCode: 0 };
  if (/strength|weight|musculacao/.test(text)) return { sportCode: 10, subSportCode: 20 };
  if (/row|remo/.test(text)) return { sportCode: 21, subSportCode: 0 };
  if (/kayak|caiaque/.test(text)) return { sportCode: 41, subSportCode: 0 };
  if (/workout|training|treino|fitness/.test(text)) return { sportCode: 10, subSportCode: 0 };

  return { sportCode: 0, subSportCode: 0 };
}

function computeSmoothedSpeeds(records) {
  const n = records.length;
  if (n < 2) return;

  // Fill missing speedMs using a 5-point centered window to damp GPS jitter
  const halfWin = 2;
  for (let i = 0; i < n; i++) {
    if (records[i].speedMs != null && Number.isFinite(records[i].speedMs)) continue;
    const lo = Math.max(0, i - halfWin);
    const hi = Math.min(n - 1, i + halfWin);
    const dt = records[hi].t - records[lo].t;
    const d0 = records[lo].distM;
    const d1 = records[hi].distM;
    if (dt > 0.5 && d0 != null && d1 != null && d1 >= d0) {
      const spd = (d1 - d0) / dt;
      // Reject unrealistic GPS spikes (> 35 m/s = 126 km/h)
      if (spd >= 0 && spd <= 35) {
        records[i].speedMs = spd;
      }
    }
  }
}

function computeElevationGainLoss(records, thresholdM = 2.0) {
  let up = 0;
  let down = 0;
  let anchorAlt = null;
  for (let i = 0; i < records.length; i++) {
    const alt = records[i].altitudeM;
    if (alt == null || !Number.isFinite(alt)) continue;
    if (anchorAlt === null) {
      anchorAlt = alt;
      continue;
    }
    const diff = alt - anchorAlt;
    if (diff >= thresholdM) {
      up += diff;
      anchorAlt = alt;
    } else if (diff <= -thresholdM) {
      down += Math.abs(diff);
      anchorAlt = alt;
    }
  }
  if (anchorAlt === null) return { totalAscent: null, totalDescent: null };
  return { totalAscent: Math.round(up), totalDescent: Math.round(down) };
}

function finalizeXmlActivity({
  fileName,
  fileSize,
  format,
  compressed,
  sportCode,
  subSportCode,
  deviceLabel,
  startTime,
  records,
  nativeLaps,
  lapSummary,
  extraMeta
}) {
  const isRunning = sportCode === 1 || sportCode === 11 || sportCode === 17;

  // Normalize single-foot running cadence (50-115 -> x2 spm)
  const validCadences = records.map((r) => r.cadence).filter((c) => c != null && c > 0);
  const rawAvgCadence = validCadences.length
    ? validCadences.reduce((a, b) => a + b, 0) / validCadences.length
    : (lapSummary?.avgCadence ?? null);
  const doubleRunningCadence = isRunning && rawAvgCadence !== null && rawAvgCadence >= 50 && rawAvgCadence <= 115;

  if (doubleRunningCadence) {
    records.forEach((r) => {
      if (r.cadence != null) r.cadence = Math.round(r.cadence * 2);
    });
  }

  computeSmoothedSpeeds(records);

  const lastRec = records.length ? records[records.length - 1] : null;
  const totalDistanceM = (lapSummary?.totalDistanceM > 0)
    ? lapSummary.totalDistanceM
    : (lastRec?.distM || 0);

  const rawElapsedSec = lastRec ? lastRec.t : 0;
  const totalTimerSec = (lapSummary?.totalTimerSec > 0) ? lapSummary.totalTimerSec : rawElapsedSec;
  const totalElapsedSec = Math.max(totalTimerSec, rawElapsedSec);

  const avgSpeedMs = (totalTimerSec > 0 && totalDistanceM > 0)
    ? totalDistanceM / totalTimerSec
    : null;

  const validHrs = records.map((r) => r.hr).filter((v) => v != null && v > 30);
  const avgHr = validHrs.length
    ? Math.round(validHrs.reduce((a, b) => a + b, 0) / validHrs.length)
    : (lapSummary?.avgHr ?? null);
  const maxHr = validHrs.length
    ? Math.max(...validHrs)
    : (lapSummary?.maxHr ?? null);

  const avgCadence = rawAvgCadence != null
    ? Math.round(doubleRunningCadence ? rawAvgCadence * 2 : rawAvgCadence)
    : null;

  const validPowers = records.map((r) => r.power).filter((v) => v != null && v > 0);
  const avgPower = validPowers.length
    ? Math.round(validPowers.reduce((a, b) => a + b, 0) / validPowers.length)
    : null;

  const elev = computeElevationGainLoss(records, 2.0);
  const decouplingPct = computeAerobicDecoupling(records);

  let laps = [];
  if (nativeLaps && nativeLaps.length > 1) {
    laps = nativeLaps.map((lap, idx) => ({
      ...lap,
      index: idx + 1,
      avgCadence: lap.avgCadence != null
        ? Math.round(doubleRunningCadence ? lap.avgCadence * 2 : lap.avgCadence)
        : null
    }));
  } else {
    laps = buildAutoKmSplits(records);
  }

  const gpsPoints = records.filter((r) => r.lat !== null && r.lon !== null);

  return {
    fileName,
    fileSize,
    format,
    compressed,
    crcValid: true,
    headers: [
      {
        format: format.toUpperCase(),
        compressed,
        ...(extraMeta || {})
      }
    ],
    messageCounts: {
      trackpoints: records.length,
      laps: nativeLaps ? nativeLaps.length : 0,
      gpsPoints: gpsPoints.length
    },
    meta: {
      sportCode,
      subSportCode,
      sportLabel: '',
      subSportLabel: '',
      isRunning,
      manufacturer: deviceLabel,
      deviceLabel,
      startTime: startTime || (records[0]?.timestamp || null),
      hasGps: gpsPoints.length >= 2,
      hasHr: validHrs.length >= 2,
      hasAltitude: records.some((r) => r.altitudeM !== null),
      hasCadence: validCadences.length >= 2,
      hasPower: validPowers.length >= 2,
      activityName: extraMeta?.activityName || ''
    },
    summary: {
      distanceKm: totalDistanceM / 1000,
      timerSec: totalTimerSec,
      elapsedSec: totalElapsedSec,
      avgSpeedMs,
      avgHr,
      maxHr,
      avgCadence,
      cadenceUnit: isRunning ? 'spm' : 'rpm',
      totalAscent: elev.totalAscent,
      totalDescent: elev.totalDescent,
      calories: lapSummary?.calories ?? null,
      avgPower,
      decouplingPct,
      recordCount: records.length,
      lapCount: laps.length
    },
    laps,
    records,
    gpsPoints
  };
}

// ============================================================================
// TCX Parser (Training Center XML)
// ============================================================================

export function parseTcxXml(xmlText, fileName = 'workout.tcx', { fileSize = xmlText.length, compressed = false } = {}) {
  const doc = parseXmlDocument(xmlText, 'TCX');
  const activities = findEls(doc, 'Activity');
  if (!activities.length) {
    throw new Error('Arquivo .TCX sem elementos <Activity>.');
  }

  const actEl = activities[0];
  const rawSport = actEl.getAttribute('Sport') || '';
  const notes = getFirstElText(actEl, 'Notes');
  const idText = getFirstElText(actEl, 'Id');
  const creatorEl = findEls(actEl, 'Creator')[0] || findEls(doc, 'Author')[0];
  const deviceLabel = (creatorEl && getFirstElText(creatorEl, 'Name')) || 'TCX XML';
  const { sportCode, subSportCode } = mapXmlSportType(rawSport, notes || fileName);

  const lapEls = findEls(actEl, 'Lap');
  const records = [];
  const nativeLaps = [];

  let firstTsMs = null;
  let cumulativeDistM = 0;
  let prevLat = null;
  let prevLon = null;
  let sumLapTimerSec = 0;
  let sumLapDistM = 0;
  let sumCalories = 0;
  let hasCalories = false;
  let lapHrWeighted = 0;
  let lapHrTime = 0;
  let lapMaxHr = null;

  const startDateFromId = idText ? new Date(idText) : null;
  const validIdDate = startDateFromId && !Number.isNaN(startDateFromId.getTime()) ? startDateFromId : null;

  for (let li = 0; li < lapEls.length; li++) {
    const lapEl = lapEls[li];
    const lapStartAttr = lapEl.getAttribute('StartTime');
    const lapStartDate = lapStartAttr ? new Date(lapStartAttr) : null;
    if (firstTsMs === null && lapStartDate && !Number.isNaN(lapStartDate.getTime())) {
      firstTsMs = lapStartDate.getTime();
    }

    const lapTimeSec = getFirstElNum(lapEl, 'TotalTimeSeconds') || 0;
    const lapDistM = getFirstElNum(lapEl, 'DistanceMeters') || 0;
    const lapCalories = getFirstElNum(lapEl, 'Calories');
    const avgHrNode = getDirectChildEl(lapEl, 'AverageHeartRateBpm');
    const maxHrNode = getDirectChildEl(lapEl, 'MaximumHeartRateBpm');
    const lapAvgHr = avgHrNode ? getFirstElNum(avgHrNode, 'Value') : null;
    const lapPeakHr = maxHrNode ? getFirstElNum(maxHrNode, 'Value') : null;
    const lapCadence = getFirstElNum(lapEl, 'Cadence');

    sumLapTimerSec += lapTimeSec;
    sumLapDistM += lapDistM;
    if (lapCalories != null) {
      sumCalories += lapCalories;
      hasCalories = true;
    }
    if (lapAvgHr != null && lapTimeSec > 0) {
      lapHrWeighted += lapAvgHr * lapTimeSec;
      lapHrTime += lapTimeSec;
    }
    if (lapPeakHr != null) {
      lapMaxHr = lapMaxHr === null ? lapPeakHr : Math.max(lapMaxHr, lapPeakHr);
    }

    if (lapTimeSec > 0 || lapDistM > 0) {
      nativeLaps.push({
        index: li + 1,
        label: `Lap ${li + 1}`,
        distanceKm: lapDistM / 1000,
        timeSec: lapTimeSec,
        avgSpeedMs: lapTimeSec > 0 && lapDistM > 0 ? lapDistM / lapTimeSec : null,
        avgHr: lapAvgHr != null ? Math.round(lapAvgHr) : null,
        maxHr: lapPeakHr != null ? Math.round(lapPeakHr) : null,
        avgCadence: lapCadence != null ? Math.round(lapCadence) : null,
        ascent: null,
        source: 'tcx'
      });
    }

    const tpEls = findEls(lapEl, 'Trackpoint');
    for (let ti = 0; ti < tpEls.length; ti++) {
      const tp = tpEls[ti];
      const timeStr = getFirstElText(tp, 'Time');
      const ts = timeStr ? new Date(timeStr) : null;
      const validTs = ts && !Number.isNaN(ts.getTime()) ? ts : null;
      if (firstTsMs === null && validTs) {
        firstTsMs = validTs.getTime();
      }

      const posEl = findEls(tp, 'Position')[0];
      const lat = posEl ? getFirstElNum(posEl, 'LatitudeDegrees') : null;
      const lon = posEl ? getFirstElNum(posEl, 'LongitudeDegrees') : null;
      const validGps = lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

      const altitudeM = getFirstElNum(tp, 'AltitudeMeters');
      let distM = getFirstElNum(tp, 'DistanceMeters');
      if (distM == null && validGps) {
        if (prevLat !== null && prevLon !== null) {
          cumulativeDistM += haversineMeters(prevLat, prevLon, lat, lon);
        }
        distM = cumulativeDistM;
      } else if (distM != null) {
        cumulativeDistM = Math.max(cumulativeDistM, distM);
      }

      if (validGps) {
        prevLat = lat;
        prevLon = lon;
      }

      const hrEl = findEls(tp, 'HeartRateBpm')[0];
      const hr = hrEl ? getFirstElNum(hrEl, 'Value') : null;
      const cad = getFirstElNum(tp, 'Cadence') ?? getFirstElNum(tp, 'RunCadence');
      const speedMs = getFirstElNum(tp, 'Speed');
      const power = getFirstElNum(tp, 'Watts');

      const elapsedSec = (validTs && firstTsMs !== null)
        ? Math.max(0, (validTs.getTime() - firstTsMs) / 1000)
        : records.length;

      records.push({
        idx: records.length,
        t: elapsedSec,
        timestamp: validTs,
        lat: validGps ? lat : null,
        lon: validGps ? lon : null,
        distM,
        speedMs: speedMs != null && speedMs >= 0 ? speedMs : null,
        altitudeM,
        hr: hr != null ? Math.round(hr) : null,
        cadence: cad != null ? Math.round(cad) : null,
        power: power != null ? Math.round(power) : null,
        temperature: null
      });
    }
  }

  if (!records.length && !nativeLaps.length) {
    throw new Error('Arquivo .TCX não contém pontos de trilha nem voltas válidas.');
  }

  return finalizeXmlActivity({
    fileName,
    fileSize,
    format: compressed ? 'tcx.gz' : 'tcx',
    compressed,
    sportCode,
    subSportCode,
    deviceLabel,
    startTime: validIdDate || (firstTsMs !== null ? new Date(firstTsMs) : null),
    records,
    nativeLaps,
    lapSummary: {
      totalDistanceM: sumLapDistM,
      totalTimerSec: sumLapTimerSec,
      calories: hasCalories ? Math.round(sumCalories) : null,
      avgHr: lapHrTime > 0 ? Math.round(lapHrWeighted / lapHrTime) : null,
      maxHr: lapMaxHr != null ? Math.round(lapMaxHr) : null
    },
    extraMeta: {
      xmlSport: rawSport || 'Other',
      activityName: notes || ''
    }
  });
}

// ============================================================================
// GPX Parser (GPS Exchange Format 1.0 / 1.1)
// ============================================================================

export function parseGpxXml(xmlText, fileName = 'workout.gpx', { fileSize = xmlText.length, compressed = false } = {}) {
  const doc = parseXmlDocument(xmlText, 'GPX');
  const gpxEl = findEls(doc, 'gpx')[0] || doc.documentElement;
  const creator = (gpxEl && gpxEl.getAttribute('creator')) || 'GPX XML';

  const trkEl = findEls(doc, 'trk')[0];
  const rteEl = findEls(doc, 'rte')[0];
  const metaEl = findEls(doc, 'metadata')[0];

  const activityName = (trkEl && getFirstElText(trkEl, 'name'))
    || (rteEl && getFirstElText(rteEl, 'name'))
    || (metaEl && getFirstElText(metaEl, 'name'))
    || '';
  const rawType = (trkEl && getFirstElText(trkEl, 'type'))
    || (rteEl && getFirstElText(rteEl, 'type'))
    || '';

  const { sportCode, subSportCode } = mapXmlSportType(rawType, `${activityName} ${fileName}`);

  let pointEls = findEls(doc, 'trkpt');
  if (!pointEls.length) {
    pointEls = findEls(doc, 'rtept');
  }
  if (!pointEls.length) {
    throw new Error('Arquivo .GPX não contém pontos <trkpt> ou <rtept>.');
  }

  const records = [];
  let firstTsMs = null;
  let cumulativeDistM = 0;
  let prevLat = null;
  let prevLon = null;

  for (let i = 0; i < pointEls.length; i++) {
    const pt = pointEls[i];
    const lat = Number(pt.getAttribute('lat'));
    const lon = Number(pt.getAttribute('lon'));
    const validGps = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
    if (!validGps) continue;

    if (prevLat !== null && prevLon !== null) {
      const seg = haversineMeters(prevLat, prevLon, lat, lon);
      // Guard against crazy single-point GPS teleports (> 500 m in 1 step) unless no timestamps
      if (seg < 5000) {
        cumulativeDistM += seg;
      }
    }
    prevLat = lat;
    prevLon = lon;

    const timeStr = getFirstElText(pt, 'time');
    const ts = timeStr ? new Date(timeStr) : null;
    const validTs = ts && !Number.isNaN(ts.getTime()) ? ts : null;
    if (firstTsMs === null && validTs) {
      firstTsMs = validTs.getTime();
    }

    const altitudeM = getFirstElNum(pt, 'ele');
    const hr = getFirstElNum(pt, 'hr') ?? getFirstElNum(pt, 'heartrate');
    const cad = getFirstElNum(pt, 'cad') ?? getFirstElNum(pt, 'cadence');
    const power = getFirstElNum(pt, 'power') ?? getFirstElNum(pt, 'watts');
    const temp = getFirstElNum(pt, 'atemp') ?? getFirstElNum(pt, 'temp');
    const speedMs = getFirstElNum(pt, 'speed');

    const elapsedSec = (validTs && firstTsMs !== null)
      ? Math.max(0, (validTs.getTime() - firstTsMs) / 1000)
      : records.length;

    records.push({
      idx: records.length,
      t: elapsedSec,
      timestamp: validTs,
      lat,
      lon,
      distM: cumulativeDistM,
      speedMs: speedMs != null && speedMs >= 0 ? speedMs : null,
      altitudeM,
      hr: hr != null ? Math.round(hr) : null,
      cadence: cad != null ? Math.round(cad) : null,
      power: power != null ? Math.round(power) : null,
      temperature: temp
    });
  }

  if (!records.length) {
    throw new Error('Nenhuma coordenada válida encontrada no arquivo .GPX.');
  }

  const metaTimeStr = metaEl ? getFirstElText(metaEl, 'time') : '';
  const metaTime = metaTimeStr ? new Date(metaTimeStr) : null;
  const startTime = (firstTsMs !== null ? new Date(firstTsMs) : null)
    || (metaTime && !Number.isNaN(metaTime.getTime()) ? metaTime : null);

  return finalizeXmlActivity({
    fileName,
    fileSize,
    format: compressed ? 'gpx.gz' : 'gpx',
    compressed,
    sportCode,
    subSportCode,
    deviceLabel: creator,
    startTime,
    records,
    nativeLaps: [],
    lapSummary: null,
    extraMeta: {
      xmlType: rawType || 'GPX',
      activityName
    }
  });
}
