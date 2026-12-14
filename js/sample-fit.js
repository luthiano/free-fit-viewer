/**
 * Generates a valid synthetic binary .FIT file in memory for instant 1-click demo
 * and parser self-testing. Uses zero personal data (fictional park loop) and the
 * neutral FIT Development manufacturer ID (255) so no third-party brand is misattributed.
 *
 * Notice: .FIT (Flexible and Interoperable Data Transfer) is a proprietary format
 * owned by Garmin International, Inc.
 */
import { computeFitCrc } from './fit-parser.js';

const FIT_EPOCH_MS = Date.UTC(1989, 11, 31, 0, 0, 0);
const DEG_TO_SEMICIRCLE = 2147483648 / 180;

class ByteWriter {
  constructor() {
    this.chunks = [];
  }
  u8(v) { this.chunks.push(v & 0xff); }
  u16(v) {
    this.chunks.push(v & 0xff, (v >> 8) & 0xff);
  }
  u32(v) {
    this.chunks.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff);
  }
  i32(v) { this.u32(v | 0); }
  str(text, len) {
    for (let i = 0; i < len; i++) {
      this.chunks.push(i < text.length ? text.charCodeAt(i) & 0x7f : 0);
    }
  }
  toUint8Array() {
    return new Uint8Array(this.chunks);
  }
}

function writeDef(w, localId, globalMsgNum, fields) {
  w.u8(0x40 | (localId & 0x0f));
  w.u8(0); // reserved
  w.u8(0); // little-endian
  w.u16(globalMsgNum);
  w.u8(fields.length);
  for (const [num, size, baseType] of fields) {
    w.u8(num);
    w.u8(size);
    w.u8(baseType);
  }
}

export function generateSampleFitBuffer() {
  const data = new ByteWriter();
  const startUnix = Math.floor((Date.UTC(2026, 11, 12, 9, 0, 0) - FIT_EPOCH_MS) / 1000);

  // 1. file_id (global 0, local 0)
  writeDef(data, 0, 0, [
    [0, 1, 0x00], // type = 4 (activity)
    [1, 2, 0x84], // manufacturer = 255 (Development — neutral synthetic demo)
    [4, 4, 0x86], // time_created
    [8, 16, 0x07] // product_name
  ]);
  data.u8(0);
  data.u8(4);
  data.u16(255);
  data.u32(startUnix);
  data.str('Demo Watch FIT', 16);

  // 2. record (global 20, local 1)
  writeDef(data, 1, 20, [
    [253, 4, 0x86], // timestamp
    [0, 4, 0x85],   // position_lat
    [1, 4, 0x85],   // position_long
    [2, 2, 0x84],   // altitude (scale 5, offset 500)
    [3, 1, 0x02],   // heart_rate
    [4, 1, 0x02],   // cadence (single foot)
    [5, 4, 0x86],   // distance (scale 100)
    [6, 2, 0x84]    // speed (scale 1000)
  ]);

  // 8 km demo run, 500 points (every 5 seconds -> ~41m 40s)
  const totalPoints = 500;
  const stepSec = 5;
  let distM = 0;
  let ascentM = 0;
  let prevAlt = 18;
  let hrSum = 0;
  let hrMax = 0;
  let cadSum = 0;

  // Fictional neutral synthetic loop near (0, 0) scaled like a real park loop
  const baseLat = -3.745;
  const baseLon = -38.495;

  for (let i = 0; i < totalPoints; i++) {
    const progress = i / (totalPoints - 1);
    const ts = startUnix + i * stepSec;

    // Gentle pace progression from ~5:35/km to ~5:05/km
    const speedMs = 2.98 + 0.28 * progress + 0.12 * Math.sin(progress * Math.PI * 6);
    if (i > 0) distM += speedMs * stepSec;

    const alt = 18 + 14 * Math.sin(progress * Math.PI * 2) + 4 * Math.sin(progress * Math.PI * 7);
    if (alt > prevAlt) ascentM += (alt - prevAlt);
    prevAlt = alt;

    const hr = Math.round(126 + 24 * progress + 6 * Math.sin(progress * Math.PI * 5));
    hrSum += hr;
    if (hr > hrMax) hrMax = hr;

    const cadSingle = Math.round(85 + 3 * progress + Math.sin(progress * Math.PI * 8));
    cadSum += cadSingle;

    // Closed scenic figure-loop
    const angle = progress * Math.PI * 2;
    const lat = baseLat + 0.0085 * Math.sin(angle) + 0.002 * Math.sin(angle * 2);
    const lon = baseLon + 0.0115 * Math.cos(angle) - 0.0025 * Math.sin(angle * 3);

    data.u8(1);
    data.u32(ts);
    data.i32(Math.round(lat * DEG_TO_SEMICIRCLE));
    data.i32(Math.round(lon * DEG_TO_SEMICIRCLE));
    data.u16(Math.round((alt + 500) * 5));
    data.u8(hr);
    data.u8(cadSingle);
    data.u32(Math.round(distM * 100));
    data.u16(Math.round(speedMs * 1000));
  }

  const totalSec = (totalPoints - 1) * stepSec;
  const avgSpeed = distM / totalSec;
  const avgHr = Math.round(hrSum / totalPoints);
  const avgCad = Math.round(cadSum / totalPoints);

  // 3. session (global 18, local 2)
  writeDef(data, 2, 18, [
    [253, 4, 0x86], // timestamp
    [2, 4, 0x86],   // start_time
    [5, 1, 0x00],   // sport = 1 (running)
    [6, 1, 0x00],   // sub_sport = 2 (street)
    [7, 4, 0x86],   // total_elapsed_time
    [8, 4, 0x86],   // total_timer_time
    [9, 4, 0x86],   // total_distance
    [11, 2, 0x84],  // total_calories
    [14, 2, 0x84],  // avg_speed
    [16, 1, 0x02],  // avg_heart_rate
    [17, 1, 0x02],  // max_heart_rate
    [18, 1, 0x02],  // avg_cadence
    [22, 2, 0x84]   // total_ascent
  ]);
  data.u8(2);
  data.u32(startUnix + totalSec);
  data.u32(startUnix);
  data.u8(1);
  data.u8(2);
  data.u32(totalSec * 1000);
  data.u32(totalSec * 1000);
  data.u32(Math.round(distM * 100));
  data.u16(542);
  data.u16(Math.round(avgSpeed * 1000));
  data.u8(avgHr);
  data.u8(hrMax);
  data.u8(avgCad);
  data.u16(Math.round(ascentM));

  const payload = data.toUint8Array();

  // Build 14-byte FIT header + payload + 2-byte file CRC
  const full = new Uint8Array(14 + payload.length + 2);
  const hv = new DataView(full.buffer);
  full[0] = 14;         // header size
  full[1] = 0x20;       // protocol version 2.0
  hv.setUint16(2, 2140, true); // profile version 21.40
  hv.setUint32(4, payload.length, true);
  full[8] = 46;  // '.'
  full[9] = 70;  // 'F'
  full[10] = 73; // 'I'
  full[11] = 84; // 'T'
  const headerCrc = computeFitCrc(full, 0, 12);
  hv.setUint16(12, headerCrc, true);

  full.set(payload, 14);
  const fileCrc = computeFitCrc(full, 0, 14 + payload.length);
  hv.setUint16(14 + payload.length, fileCrc, true);

  return full.buffer;
}
