/**
 * Pure JavaScript FIT (Flexible and Interoperable Data Transfer) binary parser.
 * License: MIT
 * Zero external dependencies. Supports FIT Protocol 1.0 & 2.0, little/big-endian,
 * chained FIT files, compressed timestamp headers, developer data fields, and CRC-16 check.
 *
 * Intellectual Property Notice:
 * The .FIT (Flexible and Interoperable Data Transfer) format and protocol is a proprietary
 * technology owned by Garmin International, Inc. (Garmin Ltd. or its subsidiaries).
 * This module is an independent, clean-room read-only parser and is not affiliated with,
 * sponsored by, or endorsed by Garmin International, Inc. or any listed manufacturer.
 */

const FIT_EPOCH_MS = Date.UTC(1989, 11, 31, 0, 0, 0);
const SEMICIRCLE_TO_DEG = 180 / 2147483648;

const CRC_TABLE = [
  0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401,
  0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400
];

export function computeFitCrc(bytes, start = 0, end = bytes.length) {
  let crc = 0;
  for (let i = start; i < end; i++) {
    const byte = bytes[i];
    let tmp = CRC_TABLE[crc & 0xf];
    crc = (crc >> 4) & 0x0fff;
    crc = crc ^ tmp ^ CRC_TABLE[byte & 0xf];
    tmp = CRC_TABLE[crc & 0xf];
    crc = (crc >> 4) & 0x0fff;
    crc = crc ^ tmp ^ CRC_TABLE[(byte >> 4) & 0xf];
  }
  return crc & 0xffff;
}

// Standard numeric manufacturer IDs decoded from .fit headers.
// All company and brand names listed below are trademarks or registered trademarks
// of their respective owners (e.g., Garmin® / Garmin Ltd., Amazfit® & Zepp® / Zepp Health
// Corporation, COROS® / COROS Wearables, Inc., Polar® / Polar Electro Oy, Suunto® / Suunto Oy)
// and are used strictly in a factual, nominative manner to identify the source device.
const MANUFACTURERS = {
  1: 'Garmin',
  2: 'Garmin FR405',
  15: 'Dynastream',
  23: 'Suunto',
  32: 'Wahoo Fitness',
  38: 'Bikemate',
  41: 'Stages Cycling',
  70: 'Sigmasport',
  71: 'TomTom',
  76: 'Mio',
  89: 'Tacx',
  101: 'Magellan',
  107: 'Magene',
  115: 'Bryton',
  123: 'Polar',
  132: 'Huawei',
  255: 'Development',
  258: 'Lezyne',
  260: 'Zwift',
  263: 'Favero',
  265: 'Strava',
  267: 'Bryton',
  281: 'TrainerRoad',
  289: 'Hammerhead',
  294: 'COROS',
  297: 'Amazfit / Zepp',
  302: 'iGPSPORT',
  307: 'Huami / Zepp',
  312: 'Apple',
  315: 'Samsung',
  322: 'Amazfit / Zepp',
  339: 'Amazfit / Zepp'
};

const SPORTS = {
  0: 'Atividade Genérica',
  1: 'Corrida',
  2: 'Ciclismo',
  3: 'Transição',
  4: 'Treino Fitness',
  5: 'Natação',
  6: 'Basquete',
  7: 'Futebol',
  8: 'Tênis',
  10: 'Treinamento',
  11: 'Caminhada',
  15: 'Multiesporte',
  17: 'Trilha / Hiking',
  18: 'Multiesporte',
  21: 'Remo',
  37: 'Montanhismo',
  41: 'Caiaque',
  43: 'Piso / Esteira'
};

const SUB_SPORTS = {
  0: 'Geral',
  1: 'Esteira',
  2: 'Rua',
  3: 'Trilha',
  4: 'Pista',
  5: 'Spinning',
  6: 'Ciclismo Indoor',
  7: 'Estrada',
  8: 'Mountain Bike',
  17: 'Piscina',
  18: 'Águas Abertas',
  20: 'Treino de Força',
  26: 'Cardio',
  46: 'Gravel',
  58: 'Virtual'
};

// Essential Global Message Numbers and field definitions
const MESSAGE_SCHEMAS = {
  0: {
    name: 'file_id',
    fields: {
      0: { name: 'type' },
      1: { name: 'manufacturer' },
      2: { name: 'product' },
      3: { name: 'serial_number' },
      4: { name: 'time_created', type: 'timestamp' },
      8: { name: 'product_name' }
    }
  },
  18: {
    name: 'session',
    fields: {
      253: { name: 'timestamp', type: 'timestamp' },
      2: { name: 'start_time', type: 'timestamp' },
      5: { name: 'sport' },
      6: { name: 'sub_sport' },
      7: { name: 'total_elapsed_time', scale: 1000 },
      8: { name: 'total_timer_time', scale: 1000 },
      9: { name: 'total_distance', scale: 100 },
      11: { name: 'total_calories' },
      14: { name: 'avg_speed', scale: 1000 },
      15: { name: 'max_speed', scale: 1000 },
      16: { name: 'avg_heart_rate' },
      17: { name: 'max_heart_rate' },
      18: { name: 'avg_cadence' },
      19: { name: 'max_cadence' },
      20: { name: 'avg_power' },
      21: { name: 'max_power' },
      22: { name: 'total_ascent' },
      23: { name: 'total_descent' },
      24: { name: 'total_training_effect', scale: 10 },
      26: { name: 'num_laps' },
      34: { name: 'normalized_power' },
      57: { name: 'avg_temperature' },
      64: { name: 'min_heart_rate' },
      124: { name: 'enhanced_avg_speed', scale: 1000 },
      125: { name: 'enhanced_max_speed', scale: 1000 },
      126: { name: 'enhanced_avg_altitude', scale: 5, offset: 500 },
      127: { name: 'enhanced_min_altitude', scale: 5, offset: 500 },
      128: { name: 'enhanced_max_altitude', scale: 5, offset: 500 }
    }
  },
  19: {
    name: 'lap',
    fields: {
      253: { name: 'timestamp', type: 'timestamp' },
      2: { name: 'start_time', type: 'timestamp' },
      7: { name: 'total_elapsed_time', scale: 1000 },
      8: { name: 'total_timer_time', scale: 1000 },
      9: { name: 'total_distance', scale: 100 },
      11: { name: 'total_calories' },
      13: { name: 'avg_speed', scale: 1000 },
      14: { name: 'max_speed', scale: 1000 },
      15: { name: 'avg_heart_rate' },
      16: { name: 'max_heart_rate' },
      17: { name: 'avg_cadence' },
      18: { name: 'max_cadence' },
      19: { name: 'avg_power' },
      20: { name: 'max_power' },
      21: { name: 'total_ascent' },
      22: { name: 'total_descent' },
      25: { name: 'sport' },
      110: { name: 'enhanced_avg_speed', scale: 1000 },
      111: { name: 'enhanced_max_speed', scale: 1000 }
    }
  },
  20: {
    name: 'record',
    fields: {
      253: { name: 'timestamp', type: 'timestamp' },
      0: { name: 'position_lat', type: 'semicircles' },
      1: { name: 'position_long', type: 'semicircles' },
      2: { name: 'altitude', scale: 5, offset: 500 },
      3: { name: 'heart_rate' },
      4: { name: 'cadence' },
      5: { name: 'distance', scale: 100 },
      6: { name: 'speed', scale: 1000 },
      7: { name: 'power' },
      13: { name: 'temperature' },
      39: { name: 'vertical_oscillation', scale: 10 },
      41: { name: 'stance_time', scale: 10 },
      53: { name: 'fractional_cadence', scale: 128 },
      73: { name: 'enhanced_speed', scale: 1000 },
      78: { name: 'enhanced_altitude', scale: 5, offset: 500 },
      85: { name: 'step_length', scale: 10 }
    }
  },
  21: {
    name: 'event',
    fields: {
      253: { name: 'timestamp', type: 'timestamp' },
      0: { name: 'event' },
      1: { name: 'event_type' },
      3: { name: 'data' }
    }
  },
  23: {
    name: 'device_info',
    fields: {
      253: { name: 'timestamp', type: 'timestamp' },
      0: { name: 'device_index' },
      1: { name: 'device_type' },
      2: { name: 'manufacturer' },
      3: { name: 'serial_number' },
      4: { name: 'product' },
      5: { name: 'software_version', scale: 100 },
      25: { name: 'source_type' },
      27: { name: 'product_name' }
    }
  },
  34: {
    name: 'activity',
    fields: {
      253: { name: 'timestamp', type: 'timestamp' },
      0: { name: 'total_timer_time', scale: 1000 },
      1: { name: 'num_sessions' },
      2: { name: 'type' },
      5: { name: 'local_timestamp', type: 'timestamp' }
    }
  }
};

function readFieldValue(view, bytes, offset, size, baseType, littleEndian) {
  const typeNum = baseType & 0x1f;

  // String
  if (typeNum === 7) {
    let end = offset;
    const limit = Math.min(offset + size, bytes.length);
    while (end < limit && bytes[end] !== 0) end++;
    try {
      const text = new TextDecoder('utf-8').decode(bytes.subarray(offset, end)).trim();
      return text.length > 0 ? text : null;
    } catch {
      return null;
    }
  }

  // Determine single element size
  const elemSizes = {
    0: 1, 1: 1, 2: 1, 3: 2, 4: 2, 5: 4, 6: 4,
    8: 4, 9: 8, 10: 1, 11: 2, 12: 4, 13: 1, 14: 8, 15: 8, 16: 8
  };
  const elemSize = elemSizes[typeNum] || 1;
  if (size < elemSize || offset + elemSize > bytes.length) return null;

  // For array fields, read first element for scalar metrics
  let val = null;
  switch (typeNum) {
    case 0: // enum
    case 2: // uint8
    case 13: // byte
      val = view.getUint8(offset);
      return val === 0xff ? null : val;
    case 1: // sint8
      val = view.getInt8(offset);
      return val === 0x7f ? null : val;
    case 3: // sint16
      val = view.getInt16(offset, littleEndian);
      return val === 0x7fff ? null : val;
    case 4: // uint16
      val = view.getUint16(offset, littleEndian);
      return val === 0xffff ? null : val;
    case 5: // sint32
      val = view.getInt32(offset, littleEndian);
      return val === 0x7fffffff ? null : val;
    case 6: // uint32
      val = view.getUint32(offset, littleEndian);
      return val === 0xffffffff ? null : val;
    case 8: // float32
      val = view.getFloat32(offset, littleEndian);
      return Number.isNaN(val) ? null : val;
    case 9: // float64
      val = view.getFloat64(offset, littleEndian);
      return Number.isNaN(val) ? null : val;
    case 10: // uint8z
      val = view.getUint8(offset);
      return val === 0 ? null : val;
    case 11: // uint16z
      val = view.getUint16(offset, littleEndian);
      return val === 0 ? null : val;
    case 12: // uint32z
      val = view.getUint32(offset, littleEndian);
      return val === 0 ? null : val;
    case 14: // sint64
    case 15: // uint64
    case 16: // uint64z
      if (typeof view.getBigUint64 === 'function') {
        const big = typeNum === 14
          ? view.getBigInt64(offset, littleEndian)
          : view.getBigUint64(offset, littleEndian);
        return Number(big);
      }
      return null;
    default:
      return null;
  }
}

function applyFieldTransform(rawVal, fieldDef) {
  if (rawVal === null || rawVal === undefined) return null;
  if (!fieldDef) return rawVal;
  if (fieldDef.type === 'timestamp') {
    if (rawVal < 0x10000000) return null;
    return new Date(FIT_EPOCH_MS + rawVal * 1000);
  }
  if (fieldDef.type === 'semicircles') {
    return rawVal * SEMICIRCLE_TO_DEG;
  }
  let v = rawVal;
  if (fieldDef.scale) v = v / fieldDef.scale;
  if (fieldDef.offset) v = v - fieldDef.offset;
  return v;
}

export function parseFitArrayBuffer(arrayBuffer, fileName = 'activity.fit') {
  if (!arrayBuffer || arrayBuffer.byteLength < 14) {
    throw new Error('Arquivo muito pequeno para ser um .FIT válido.');
  }

  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);

  const parsed = {
    fileName,
    fileSize: bytes.length,
    headers: [],
    crcValid: true,
    fileIds: [],
    deviceInfos: [],
    activities: [],
    sessions: [],
    laps: [],
    records: [],
    events: [],
    messageCounts: {}
  };

  let fileOffset = 0;

  while (fileOffset + 12 <= bytes.length) {
    const headerSize = bytes[fileOffset];
    if (headerSize < 12 || fileOffset + headerSize > bytes.length) {
      if (parsed.headers.length > 0) break;
      throw new Error('Cabeçalho .FIT inválido (tamanho inesperado).');
    }

    const sig = String.fromCharCode(
      bytes[fileOffset + 8],
      bytes[fileOffset + 9],
      bytes[fileOffset + 10],
      bytes[fileOffset + 11]
    );
    if (sig !== '.FIT') {
      if (parsed.headers.length > 0) break;
      throw new Error('Assinatura ".FIT" não encontrada. Confirme se o arquivo é realmente um .fit.');
    }

    const protocolVersion = bytes[fileOffset + 1];
    const profileVersion = view.getUint16(fileOffset + 2, true);
    const dataSize = view.getUint32(fileOffset + 4, true);

    let headerCrcOk = true;
    if (headerSize >= 14) {
      const storedHeaderCrc = view.getUint16(fileOffset + 12, true);
      if (storedHeaderCrc !== 0) {
        const calc = computeFitCrc(bytes, fileOffset, fileOffset + 12);
        headerCrcOk = calc === storedHeaderCrc;
      }
    }

    const dataStart = fileOffset + headerSize;
    const dataEnd = Math.min(dataStart + dataSize, bytes.length);

    let fileCrcOk = true;
    if (dataEnd + 2 <= bytes.length) {
      const storedFileCrc = view.getUint16(dataEnd, true);
      if (storedFileCrc !== 0) {
        const calc = computeFitCrc(bytes, fileOffset, dataEnd);
        fileCrcOk = calc === storedFileCrc;
      }
    }

    if (!headerCrcOk || !fileCrcOk) parsed.crcValid = false;

    parsed.headers.push({
      headerSize,
      protocolVersion: `${protocolVersion >> 4}.${protocolVersion & 0x0f}`,
      profileVersion: (profileVersion / 100).toFixed(2),
      dataSize,
      headerCrcOk,
      fileCrcOk
    });

    const localDefinitions = new Map();
    let cursor = dataStart;
    let lastTimestampRaw = 0;

    while (cursor < dataEnd) {
      const recordHeader = bytes[cursor++];
      const isCompressedTs = (recordHeader & 0x80) !== 0;

      if (!isCompressedTs && (recordHeader & 0x40) !== 0) {
        // Definition message
        const localMsgType = recordHeader & 0x0f;
        const hasDevFields = (recordHeader & 0x20) !== 0;

        if (cursor + 5 > dataEnd) break;
        cursor += 1; // reserved
        const arch = bytes[cursor++];
        const littleEndian = arch === 0;
        const globalMsgNum = view.getUint16(cursor, littleEndian);
        cursor += 2;
        const numFields = bytes[cursor++];

        const fields = [];
        for (let f = 0; f < numFields && cursor + 3 <= dataEnd; f++) {
          fields.push({
            num: bytes[cursor++],
            size: bytes[cursor++],
            baseType: bytes[cursor++]
          });
        }

        const devFields = [];
        if (hasDevFields && cursor < dataEnd) {
          const numDevFields = bytes[cursor++];
          for (let d = 0; d < numDevFields && cursor + 3 <= dataEnd; d++) {
            devFields.push({
              num: bytes[cursor++],
              size: bytes[cursor++],
              devDataIndex: bytes[cursor++]
            });
          }
        }

        localDefinitions.set(localMsgType, {
          globalMsgNum,
          littleEndian,
          fields,
          devFields
        });
        continue;
      }

      // Data message (normal or compressed timestamp)
      const localMsgType = isCompressedTs ? ((recordHeader >> 5) & 0x03) : (recordHeader & 0x0f);
      const def = localDefinitions.get(localMsgType);
      if (!def) {
        break;
      }

      const schema = MESSAGE_SCHEMAS[def.globalMsgNum];
      const msgKey = schema ? schema.name : `msg_${def.globalMsgNum}`;
      parsed.messageCounts[msgKey] = (parsed.messageCounts[msgKey] || 0) + 1;

      const obj = schema ? {} : null;

      if (isCompressedTs && lastTimestampRaw > 0) {
        const timeOffset = recordHeader & 0x1f;
        if (timeOffset >= (lastTimestampRaw & 0x1f)) {
          lastTimestampRaw = (lastTimestampRaw & ~0x1f) + timeOffset;
        } else {
          lastTimestampRaw = (lastTimestampRaw & ~0x1f) + 0x20 + timeOffset;
        }
        if (obj) {
          obj.timestamp = new Date(FIT_EPOCH_MS + lastTimestampRaw * 1000);
        }
      }

      for (let f = 0; f < def.fields.length; f++) {
        const fd = def.fields[f];
        if (cursor + fd.size > dataEnd) {
          cursor = dataEnd;
          break;
        }

        if (fd.num === 253) {
          const tsRaw = readFieldValue(view, bytes, cursor, fd.size, fd.baseType, def.littleEndian);
          if (tsRaw !== null && tsRaw >= 0x10000000) {
            lastTimestampRaw = tsRaw;
          }
        }

        if (obj && schema.fields[fd.num]) {
          const fieldSpec = schema.fields[fd.num];
          const rawVal = readFieldValue(view, bytes, cursor, fd.size, fd.baseType, def.littleEndian);
          const transformed = applyFieldTransform(rawVal, fieldSpec);
          if (transformed !== null) {
            obj[fieldSpec.name] = transformed;
          }
        }
        cursor += fd.size;
      }

      // Skip developer fields cleanly so stream stays aligned
      for (let d = 0; d < def.devFields.length; d++) {
        cursor += def.devFields[d].size;
      }

      if (obj) {
        switch (def.globalMsgNum) {
          case 0: parsed.fileIds.push(obj); break;
          case 18: parsed.sessions.push(obj); break;
          case 19: parsed.laps.push(obj); break;
          case 20: parsed.records.push(obj); break;
          case 21: parsed.events.push(obj); break;
          case 23: parsed.deviceInfos.push(obj); break;
          case 34: parsed.activities.push(obj); break;
        }
      }
    }

    fileOffset = dataEnd + 2;
  }

  return buildActivitySummary(parsed);
}

export function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function buildActivitySummary(parsed) {
  const session = parsed.sessions[0] || {};
  const fileId = parsed.fileIds[0] || {};
  const primaryDevice = parsed.deviceInfos.find((d) => d.device_index === 0) || parsed.deviceInfos[0] || {};

  const sportCode = session.sport ?? 0;
  const subSportCode = session.sub_sport ?? 0;
  const isRunning = sportCode === 1 || sportCode === 11 || sportCode === 17;
  const sportLabel = SPORTS[sportCode] || `Esporte #${sportCode}`;
  const subSportLabel = subSportCode ? (SUB_SPORTS[subSportCode] || '') : '';

  const mfgCode = fileId.manufacturer ?? primaryDevice.manufacturer;
  const manufacturer = MANUFACTURERS[mfgCode] || (mfgCode ? `Fabricante #${mfgCode}` : 'Dispositivo FIT');
  const productName = primaryDevice.product_name || fileId.product_name || '';
  const alreadyHasBrand = productName && (
    productName.toLowerCase().includes(manufacturer.toLowerCase()) ||
    (manufacturer === 'Amazfit / Zepp' && /amazfit|zepp/i.test(productName))
  );
  const deviceLabel = productName
    ? (alreadyHasBrand ? productName : `${manufacturer} · ${productName}`)
    : manufacturer;

  // Normalize records
  let cumulativeDist = 0;
  let prevLat = null;
  let prevLon = null;
  const firstTs = parsed.records.find((r) => r.timestamp)?.timestamp?.getTime() || session.start_time?.getTime() || null;

  const records = parsed.records.map((r, idx) => {
    const speedMs = r.enhanced_speed ?? r.speed ?? null;
    const altitudeM = r.enhanced_altitude ?? r.altitude ?? null;
    const hr = r.heart_rate ?? null;
    let cadence = r.cadence ?? null;
    if (cadence !== null && r.fractional_cadence) {
      cadence += r.fractional_cadence;
    }

    let distM = r.distance ?? null;
    if (distM === null && r.position_lat != null && r.position_long != null) {
      if (prevLat !== null && prevLon !== null) {
        cumulativeDist += haversineMeters(prevLat, prevLon, r.position_lat, r.position_long);
      }
      distM = cumulativeDist;
    } else if (distM !== null) {
      cumulativeDist = distM;
    }

    if (r.position_lat != null && r.position_long != null) {
      prevLat = r.position_lat;
      prevLon = r.position_long;
    }

    const elapsedSec = (r.timestamp && firstTs)
      ? Math.max(0, (r.timestamp.getTime() - firstTs) / 1000)
      : idx;

    return {
      idx,
      t: elapsedSec,
      timestamp: r.timestamp || null,
      lat: r.position_lat ?? null,
      lon: r.position_long ?? null,
      distM,
      speedMs,
      altitudeM,
      hr,
      cadence,
      power: r.power ?? null,
      temperature: r.temperature ?? null
    };
  });

  // Detect running single-foot cadence (e.g., 75-105 rpm) and convert to spm (x2)
  const validCadences = records.map((r) => r.cadence).filter((c) => c !== null && c > 0);
  const rawAvgCadence = validCadences.length
    ? validCadences.reduce((a, b) => a + b, 0) / validCadences.length
    : (session.avg_cadence ?? null);
  const doubleRunningCadence = isRunning && rawAvgCadence !== null && rawAvgCadence >= 50 && rawAvgCadence <= 115;

  if (doubleRunningCadence) {
    records.forEach((r) => {
      if (r.cadence !== null) r.cadence = Math.round(r.cadence * 2);
    });
  }

  // Totals & KPIs with fallbacks from records
  const totalDistanceM = session.total_distance
    ?? (records.length ? (records[records.length - 1].distM || 0) : 0);
  const totalTimerSec = session.total_timer_time
    ?? session.total_elapsed_time
    ?? (records.length ? records[records.length - 1].t : 0);
  const totalElapsedSec = session.total_elapsed_time ?? totalTimerSec;

  const avgSpeedMs = session.enhanced_avg_speed
    ?? session.avg_speed
    ?? (totalTimerSec > 0 && totalDistanceM > 0 ? totalDistanceM / totalTimerSec : null);

  const validHrs = records.map((r) => r.hr).filter((v) => v !== null && v > 30);
  const avgHr = session.avg_heart_rate
    ?? (validHrs.length ? Math.round(validHrs.reduce((a, b) => a + b, 0) / validHrs.length) : null);
  const maxHr = session.max_heart_rate
    ?? (validHrs.length ? Math.max(...validHrs) : null);

  const avgCadence = session.avg_cadence != null
    ? Math.round(doubleRunningCadence ? session.avg_cadence * 2 : session.avg_cadence)
    : (rawAvgCadence != null ? Math.round(doubleRunningCadence ? rawAvgCadence * 2 : rawAvgCadence) : null);

  // Elevation gain fallback
  let totalAscent = session.total_ascent ?? null;
  let totalDescent = session.total_descent ?? null;
  if (totalAscent === null) {
    let up = 0;
    let down = 0;
    let lastAlt = null;
    for (const r of records) {
      if (r.altitudeM !== null) {
        if (lastAlt !== null) {
          const diff = r.altitudeM - lastAlt;
          if (diff > 0.6) up += diff;
          else if (diff < -0.6) down += Math.abs(diff);
        }
        lastAlt = r.altitudeM;
      }
    }
    if (lastAlt !== null) {
      totalAscent = Math.round(up);
      totalDescent = Math.round(down);
    }
  }

  // Aerobic decoupling (Pa:Hr)
  const decouplingPct = computeAerobicDecoupling(records);

  // Laps (explicit FIT laps or auto 1km splits)
  const laps = buildLaps(parsed.laps, records, doubleRunningCadence);

  // GPS Track
  const gpsPoints = records.filter((r) => r.lat !== null && r.lon !== null);

  return {
    fileName: parsed.fileName,
    fileSize: parsed.fileSize,
    format: 'fit',
    compressed: false,
    crcValid: parsed.crcValid,
    headers: parsed.headers,
    messageCounts: parsed.messageCounts,
    meta: {
      sportCode,
      subSportCode,
      sportLabel,
      subSportLabel,
      isRunning,
      manufacturer,
      deviceLabel,
      startTime: session.start_time || fileId.time_created || (records[0]?.timestamp || null),
      hasGps: gpsPoints.length >= 2,
      hasHr: validHrs.length >= 2,
      hasAltitude: records.some((r) => r.altitudeM !== null),
      hasCadence: validCadences.length >= 2,
      hasPower: records.some((r) => r.power !== null)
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
      totalAscent,
      totalDescent,
      calories: session.total_calories ?? null,
      avgPower: session.avg_power ?? null,
      decouplingPct,
      recordCount: records.length,
      lapCount: laps.length
    },
    laps,
    records,
    gpsPoints
  };
}

export function computeAerobicDecoupling(records) {
  const valid = records.filter((r) => r.hr && r.hr > 60 && r.speedMs && r.speedMs > 0.8);
  if (valid.length < 20) return null;

  const mid = Math.floor(valid.length / 2);
  const firstHalf = valid.slice(0, mid);
  const secondHalf = valid.slice(mid);

  const avg = (arr, fn) => arr.reduce((acc, item) => acc + fn(item), 0) / arr.length;
  const ef1 = avg(firstHalf, (r) => r.speedMs) / avg(firstHalf, (r) => r.hr);
  const ef2 = avg(secondHalf, (r) => r.speedMs) / avg(secondHalf, (r) => r.hr);
  if (!ef1 || !Number.isFinite(ef1) || !Number.isFinite(ef2)) return null;

  return +(((ef1 - ef2) / ef1) * 100).toFixed(1);
}

function buildLaps(rawLaps, records, doubleRunningCadence) {
  if (rawLaps && rawLaps.length > 1) {
    return rawLaps.map((lap, idx) => {
      const distM = lap.total_distance ?? 0;
      const timeSec = lap.total_timer_time ?? lap.total_elapsed_time ?? 0;
      const avgSpeedMs = lap.enhanced_avg_speed ?? lap.avg_speed ?? (timeSec > 0 ? distM / timeSec : null);
      const cad = lap.avg_cadence != null
        ? Math.round(doubleRunningCadence ? lap.avg_cadence * 2 : lap.avg_cadence)
        : null;
      return {
        index: idx + 1,
        label: `Lap ${idx + 1}`,
        distanceKm: distM / 1000,
        timeSec,
        avgSpeedMs,
        avgHr: lap.avg_heart_rate ?? null,
        maxHr: lap.max_heart_rate ?? null,
        avgCadence: cad,
        ascent: lap.total_ascent ?? null,
        source: 'fit'
      };
    });
  }

  // Generate automatic 1 km splits from records
  return buildAutoKmSplits(records);
}

export function buildAutoKmSplits(records) {
  const splits = [];
  if (!records.length) return splits;

  let splitStartIdx = 0;
  let nextKm = 1000;
  let splitNum = 1;

  for (let i = 1; i < records.length; i++) {
    const d = records[i].distM ?? 0;
    const isLast = i === records.length - 1;
    if (d >= nextKm || (isLast && d - (records[splitStartIdx].distM ?? 0) >= 80)) {
      const slice = records.slice(splitStartIdx, i + 1);
      const startD = records[splitStartIdx].distM ?? 0;
      const distM = Math.max(0, d - startD);
      const timeSec = Math.max(1, records[i].t - records[splitStartIdx].t);
      const hrs = slice.map((r) => r.hr).filter((v) => v !== null && v > 30);
      const cads = slice.map((r) => r.cadence).filter((v) => v !== null && v > 0);
      splits.push({
        index: splitNum,
        label: isLast && d < nextKm ? `Parcial ${splitNum} (${(distM / 1000).toFixed(2)} km)` : `Km ${splitNum}`,
        distanceKm: distM / 1000,
        timeSec,
        avgSpeedMs: distM / timeSec,
        avgHr: hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null,
        maxHr: hrs.length ? Math.max(...hrs) : null,
        avgCadence: cads.length ? Math.round(cads.reduce((a, b) => a + b, 0) / cads.length) : null,
        ascent: null,
        source: 'auto'
      });
      splitStartIdx = i;
      nextKm += 1000;
      splitNum++;
    }
  }
  return splits;
}

export function computeHrZones(records, maxHr = 185) {
  const bounds = [
    { id: 'Z1', name: 'Z1 Recuperação', min: 0, max: 0.6, color: '#8ab4d6' },
    { id: 'Z2', name: 'Z2 Aeróbica', min: 0.6, max: 0.7, color: '#009aab' },
    { id: 'Z3', name: 'Z3 Tempo', min: 0.7, max: 0.8, color: '#2b7de9' },
    { id: 'Z4', name: 'Z4 Limiar', min: 0.8, max: 0.9, color: '#e69138' },
    { id: 'Z5', name: 'Z5 Máximo', min: 0.9, max: 2.0, color: '#d94848' }
  ];
  const totals = bounds.map((b) => ({
    ...b,
    minBpm: Math.round(b.min * maxHr),
    maxBpm: b.max > 1 ? maxHr : Math.round(b.max * maxHr),
    seconds: 0,
    pct: 0
  }));

  let totalSec = 0;
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    if (r.hr == null || r.hr <= 30) continue;
    const dt = i > 0 ? Math.min(15, Math.max(1, r.t - records[i - 1].t)) : 1;
    const ratio = r.hr / maxHr;
    const bucket = totals.find((z) => ratio < z.max) || totals[totals.length - 1];
    bucket.seconds += dt;
    totalSec += dt;
  }

  if (totalSec > 0) {
    totals.forEach((z) => {
      z.pct = +((z.seconds / totalSec) * 100).toFixed(1);
    });
  }

  return { totalSec, maxHr, zones: totals };
}

export function formatDuration(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s`;
  }
  return `${m}:${String(sec).padStart(2, '0')}`;
}

export function formatPace(speedMs, isRunning = true) {
  if (!speedMs || speedMs <= 0.1 || !Number.isFinite(speedMs)) return '—';
  if (!isRunning) {
    return `${(speedMs * 3.6).toFixed(1).replace('.', ',')} km/h`;
  }
  const secPerKm = 1000 / speedMs;
  if (secPerKm > 1800) return '—';
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  if (s === 60) return `${m + 1}:00 /km`;
  return `${m}:${String(s).padStart(2, '0')} /km`;
}
