/**
 * Free FIT Viewer — Workout Share Card Generator (100% client-side Canvas 2D)
 * Formats: Story 9:16 (1080x1920), Square 1:1 (1080x1080), Wide 16:9 (1600x900)
 * Themes: Dark (Navy/Teal), Light (Editorial), Transparent (PNG alpha for Stories overlay)
 * Privacy-first: honors privacyTrimToggle on route silhouette; zero server calls.
 */

import { formatDuration, formatPace } from './fit-parser.js';
import { classifyActivityStyle } from './exporters.js';
import { formatDateLocale, formatDecimal } from './i18n.js';

const PRESETS = {
  story: { w: 1080, h: 1920 },
  square: { w: 1080, h: 1080 },
  wide: { w: 1600, h: 900 }
};

const PALETTES = {
  dark: {
    bgTop: '#081320',
    bgMid: '#0e243a',
    bgBot: '#091b2c',
    accent: '#18c4d6',
    accentGlow: 'rgba(24, 196, 214, 0.36)',
    accentAlt: '#38ef7d',
    ink: '#f4f9ff',
    inkSoft: 'rgba(226, 240, 252, 0.78)',
    inkMuted: 'rgba(180, 206, 230, 0.62)',
    cardBg: 'rgba(255, 255, 255, 0.06)',
    cardBorder: 'rgba(255, 255, 255, 0.14)',
    grid: 'rgba(255, 255, 255, 0.06)',
    textShadow: 'rgba(0, 0, 0, 0.25)'
  },
  light: {
    bgTop: '#f5f9fd',
    bgMid: '#edf5fb',
    bgBot: '#e3eff8',
    accent: '#008c9e',
    accentGlow: 'rgba(0, 140, 158, 0.24)',
    accentAlt: '#123456',
    ink: '#0f2236',
    inkSoft: '#35506b',
    inkMuted: '#607891',
    cardBg: 'rgba(255, 255, 255, 0.84)',
    cardBorder: 'rgba(18, 52, 86, 0.12)',
    grid: 'rgba(18, 52, 86, 0.06)',
    textShadow: 'rgba(255, 255, 255, 0)'
  },
  transparent: {
    bgTop: null,
    accent: '#22e3f5',
    accentGlow: 'rgba(34, 227, 245, 0.55)',
    accentAlt: '#ffffff',
    ink: '#ffffff',
    inkSoft: 'rgba(255, 255, 255, 0.9)',
    inkMuted: 'rgba(255, 255, 255, 0.78)',
    cardBg: 'rgba(8, 19, 32, 0.38)',
    cardBorder: 'rgba(255, 255, 255, 0.26)',
    grid: null,
    textShadow: 'rgba(0, 0, 0, 0.62)'
  }
};

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawRouteInBox(ctx, gpsPoints, box, palette, privacyTrim) {
  let pts = gpsPoints || [];
  if (privacyTrim && pts.length > 20) {
    const cut = Math.floor(pts.length * 0.03);
    pts = pts.slice(cut, pts.length - cut);
  }
  if (pts.length < 2) return false;

  // Downsample for clean stroke
  if (pts.length > 360) {
    const step = pts.length / 360;
    const sampled = [];
    for (let i = 0; i < 360; i++) {
      sampled.push(pts[Math.min(pts.length - 1, Math.floor(i * step))]);
    }
    sampled.push(pts[pts.length - 1]);
    pts = sampled;
  }

  const avgLatRad = (pts.reduce((s, p) => s + p.lat, 0) / pts.length) * (Math.PI / 180);
  const cosLat = Math.cos(avgLatRad) || 1;
  const proj = pts.map((p) => ({ x: p.lon * cosLat, y: -p.lat }));

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of proj) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const pad = Math.min(box.w, box.h) * 0.1;
  const spanX = Math.max(1e-7, maxX - minX);
  const spanY = Math.max(1e-7, maxY - minY);
  const scale = Math.min((box.w - pad * 2) / spanX, (box.h - pad * 2) / spanY);
  const offX = box.x + (box.w - spanX * scale) / 2;
  const offY = box.y + (box.h - spanY * scale) / 2;

  const coords = proj.map((p) => [
    offX + (p.x - minX) * scale,
    offY + (p.y - minY) * scale
  ]);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer glow stroke
  ctx.beginPath();
  coords.forEach((c, idx) => (idx === 0 ? ctx.moveTo(c[0], c[1]) : ctx.lineTo(c[0], c[1])));
  ctx.strokeStyle = palette.accentGlow;
  ctx.lineWidth = Math.max(14, box.w * 0.022);
  ctx.stroke();

  // Main sharp route stroke
  ctx.beginPath();
  coords.forEach((c, idx) => (idx === 0 ? ctx.moveTo(c[0], c[1]) : ctx.lineTo(c[0], c[1])));
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = Math.max(6, box.w * 0.0095);
  ctx.stroke();

  // Start & end markers
  const first = coords[0];
  const last = coords[coords.length - 1];
  const r = Math.max(9, box.w * 0.013);

  ctx.beginPath();
  ctx.arc(first[0], first[1], r, 0, Math.PI * 2);
  ctx.fillStyle = '#14b898';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(last[0], last[1], r, 0, Math.PI * 2);
  ctx.fillStyle = palette.accentAlt;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.restore();
  return true;
}

function drawIndoorHrWaveInBox(ctx, records, box, palette, lang) {
  const hrPts = (records || []).filter((r) => r.hr != null && r.hr > 30);
  if (hrPts.length < 4) {
    // Minimal emblem for indoor workouts with neither GPS nor HR
    ctx.save();
    ctx.fillStyle = palette.inkMuted;
    ctx.font = `600 ${Math.round(box.h * 0.08)}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lang === 'en' ? 'Indoor Workout' : 'Treino Indoor', box.x + box.w / 2, box.y + box.h / 2);
    ctx.restore();
    return;
  }

  let pts = hrPts;
  if (pts.length > 160) {
    const step = pts.length / 160;
    const sampled = [];
    for (let i = 0; i < 160; i++) sampled.push(pts[Math.floor(i * step)]);
    sampled.push(pts[pts.length - 1]);
    pts = sampled;
  }

  const hrs = pts.map((p) => p.hr);
  const minHr = Math.min(...hrs) - 5;
  const maxHr = Math.max(...hrs) + 5;
  const span = Math.max(10, maxHr - minHr);
  const padX = box.w * 0.08;
  const padY = box.h * 0.2;
  const plotW = box.w - padX * 2;
  const plotH = box.h - padY * 2;

  ctx.save();
  ctx.beginPath();
  pts.forEach((p, idx) => {
    const x = box.x + padX + (idx / (pts.length - 1)) * plotW;
    const y = box.y + padY + (1 - (p.hr - minHr) / span) * plotH;
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = '#ff5a6e';
  ctx.lineWidth = Math.max(5, box.w * 0.008);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(255, 90, 110, 0.45)';
  ctx.shadowBlur = 16;
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.fillStyle = palette.inkMuted;
  ctx.font = `700 ${Math.round(box.w * 0.028)}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(lang === 'en' ? 'HEART RATE PROFILE' : 'PERFIL DE FREQUÊNCIA CARDÍACA', box.x + box.w / 2, box.y + box.h - padY * 0.45);
  ctx.restore();
}

export function renderShareCardToCanvas(canvas, activity, {
  format = 'story',
  theme = 'dark',
  privacyTrim = true,
  showWatermark = true,
  lang = 'pt-BR'
} = {}) {
  const preset = PRESETS[format] || PRESETS.story;
  const palette = PALETTES[theme] || PALETTES.dark;
  const { w, h } = preset;

  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const fontStack = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, sans-serif';
  const isEn = lang === 'en';
  const style = classifyActivityStyle(activity, lang);
  const s = activity.summary;
  const isRun = activity.meta.isRunning;

  // 1. Background
  if (palette.bgTop) {
    const grad = ctx.createLinearGradient(0, 0, w * 0.4, h);
    grad.addColorStop(0, palette.bgTop);
    grad.addColorStop(0.55, palette.bgMid);
    grad.addColorStop(1, palette.bgBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle radial ambient glow
    const rad = ctx.createRadialGradient(w * 0.78, h * 0.22, 10, w * 0.78, h * 0.22, Math.max(w, h) * 0.55);
    rad.addColorStop(0, palette.accentGlow);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);

    // Faint grid pattern
    if (palette.grid) {
      ctx.strokeStyle = palette.grid;
      ctx.lineWidth = 1;
      const step = 90;
      for (let gx = step; gx < w; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = step; gy < h; gy += step) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }
    }
  }

  // Build KPI list (4 main stats)
  const paceRaw = formatPace(s.avgSpeedMs, isRun);
  const paceDisplay = isEn ? paceRaw.replace(',', '.') : paceRaw;

  const primaryStat = s.distanceKm >= 0.05
    ? {
        label: isEn ? 'DISTANCE' : 'DISTÂNCIA',
        value: `${formatDecimal(s.distanceKm, 2)}`,
        unit: 'km'
      }
    : {
        label: isEn ? 'DURATION' : 'DURAÇÃO',
        value: formatDuration(s.timerSec),
        unit: ''
      };

  const secondaryStats = [
    s.distanceKm >= 0.05
      ? { label: isEn ? 'TIME' : 'TEMPO', value: formatDuration(s.timerSec) }
      : { label: isEn ? 'CALORIES' : 'CALORIAS', value: s.calories ? `${s.calories} kcal` : '—' },
    {
      label: isRun ? (isEn ? 'AVG PACE' : 'RITMO MÉDIO') : (isEn ? 'AVG SPEED' : 'VELOCIDADE'),
      value: paceDisplay
    },
    {
      label: isEn ? 'AVG HEART RATE' : 'FC MÉDIA',
      value: s.avgHr != null ? `${s.avgHr} bpm` : '—'
    },
    s.totalAscent != null && s.totalAscent > 0
      ? { label: isEn ? 'ELEVATION GAIN' : 'ELEVAÇÃO', value: `+${Math.round(s.totalAscent)} m` }
      : { label: isEn ? 'CALORIES' : 'CALORIAS', value: s.calories ? `${s.calories} kcal` : '—' }
  ];

  const dateText = formatDateLocale(activity.meta.startTime);
  const titleText = `${style.emoji} ${style.label}`;
  const isWide = format === 'wide';
  const padX = Math.round(w * 0.07);
  const padY = Math.round(h * 0.065);

  ctx.save();
  if (theme === 'transparent') {
    ctx.shadowColor = palette.textShadow;
    ctx.shadowBlur = 12;
  }

  if (isWide) {
    // 16:9 Split Layout: Left = Title + Hero KPI + 2x2 Grid, Right = Route Visual
    const leftW = Math.round((w - padX * 2) * 0.50);
    const rightX = padX + leftW + Math.round(w * 0.035);
    const rightW = w - padX - rightX;

    // Header
    ctx.fillStyle = palette.accent;
    ctx.font = `800 32px ${fontStack}`;
    ctx.fillText(titleText.toUpperCase(), padX, padY + 34);

    ctx.fillStyle = palette.inkMuted;
    ctx.font = `600 24px ${fontStack}`;
    ctx.fillText(dateText, padX, padY + 74);

    // Hero KPI
    ctx.fillStyle = palette.inkMuted;
    ctx.font = `700 22px ${fontStack}`;
    ctx.fillText(primaryStat.label, padX, padY + 165);

    ctx.fillStyle = palette.ink;
    ctx.font = `900 128px ${fontStack}`;
    ctx.fillText(primaryStat.value, padX, padY + 290);
    if (primaryStat.unit) {
      const valW = ctx.measureText(primaryStat.value).width;
      ctx.fillStyle = palette.accent;
      ctx.font = `800 46px ${fontStack}`;
      ctx.fillText(primaryStat.unit, padX + valW + 14, padY + 290);
    }

    // 2x2 Metric Cards
    const cardGap = 20;
    const cardW = (leftW - cardGap) / 2;
    const cardH = 148;
    const gridY = padY + 355;

    secondaryStats.forEach((st, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = padX + col * (cardW + cardGap);
      const cy = gridY + row * (cardH + cardGap);

      ctx.save();
      ctx.shadowBlur = 0;
      drawRoundedRect(ctx, cx, cy, cardW, cardH, 22);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = palette.inkMuted;
      ctx.font = `700 20px ${fontStack}`;
      ctx.fillText(st.label, cx + 24, cy + 44);

      ctx.fillStyle = palette.ink;
      ctx.font = `800 42px ${fontStack}`;
      ctx.fillText(st.value, cx + 24, cy + 108);
    });

    // Right Visual Box
    const routeBox = { x: rightX, y: padY + 30, w: rightW, h: h - padY * 2 - 90 };
    if (theme !== 'transparent') {
      ctx.save();
      ctx.shadowBlur = 0;
      drawRoundedRect(ctx, routeBox.x, routeBox.y, routeBox.w, routeBox.h, 30);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    const drewRoute = drawRouteInBox(ctx, activity.gpsPoints, routeBox, palette, privacyTrim);
    if (!drewRoute) {
      drawIndoorHrWaveInBox(ctx, activity.records, routeBox, palette, lang);
    }
  } else {
    // Story (9:16) or Square (1:1) Vertical Layout
    const isStory = format === 'story';
    const contentW = w - padX * 2;

    // Header
    ctx.fillStyle = palette.accent;
    ctx.font = `800 ${isStory ? 38 : 30}px ${fontStack}`;
    ctx.fillText(titleText.toUpperCase(), padX, padY + (isStory ? 44 : 32));

    ctx.fillStyle = palette.inkMuted;
    ctx.font = `600 ${isStory ? 28 : 22}px ${fontStack}`;
    ctx.fillText(dateText, padX, padY + (isStory ? 92 : 68));

    // Visual Box (Route or HR Wave)
    const routeY = padY + (isStory ? 145 : 98);
    const routeH = isStory ? Math.round(h * 0.39) : Math.round(h * 0.37);
    const routeBox = { x: padX, y: routeY, w: contentW, h: routeH };

    if (theme !== 'transparent') {
      ctx.save();
      ctx.shadowBlur = 0;
      drawRoundedRect(ctx, routeBox.x, routeBox.y, routeBox.w, routeBox.h, 32);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    const drewRoute = drawRouteInBox(ctx, activity.gpsPoints, routeBox, palette, privacyTrim);
    if (!drewRoute) {
      drawIndoorHrWaveInBox(ctx, activity.records, routeBox, palette, lang);
    }

    // Hero KPI
    const heroY = routeY + routeH + (isStory ? 90 : 58);
    ctx.fillStyle = palette.inkMuted;
    ctx.font = `700 ${isStory ? 26 : 20}px ${fontStack}`;
    ctx.fillText(primaryStat.label, padX, heroY);

    ctx.fillStyle = palette.ink;
    ctx.font = `900 ${isStory ? 156 : 112}px ${fontStack}`;
    const heroValY = heroY + (isStory ? 146 : 104);
    ctx.fillText(primaryStat.value, padX, heroValY);
    if (primaryStat.unit) {
      const valW = ctx.measureText(primaryStat.value).width;
      ctx.fillStyle = palette.accent;
      ctx.font = `800 ${isStory ? 56 : 42}px ${fontStack}`;
      ctx.fillText(primaryStat.unit, padX + valW + 16, heroValY);
    }

    // 2x2 Metric Grid
    const gridY = heroValY + (isStory ? 66 : 36);
    const cardGap = isStory ? 24 : 18;
    const cardW = (contentW - cardGap) / 2;
    const cardH = isStory ? 172 : 122;

    secondaryStats.forEach((st, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = padX + col * (cardW + cardGap);
      const cy = gridY + row * (cardH + cardGap);

      ctx.save();
      ctx.shadowBlur = 0;
      drawRoundedRect(ctx, cx, cy, cardW, cardH, 24);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = palette.inkMuted;
      ctx.font = `700 ${isStory ? 23 : 18}px ${fontStack}`;
      ctx.fillText(st.label, cx + 28, cy + (isStory ? 52 : 38));

      ctx.fillStyle = palette.ink;
      ctx.font = `800 ${isStory ? 48 : 36}px ${fontStack}`;
      ctx.fillText(st.value, cx + 28, cy + (isStory ? 124 : 90));
    });
  }

  // Footer Watermark (optional) & Privacy Badge
  const footerY = h - Math.round(padY * 0.55);
  if (showWatermark) {
    ctx.fillStyle = palette.inkMuted;
    ctx.font = `700 ${format === 'square' ? 20 : 24}px ${fontStack}`;
    ctx.textAlign = 'left';
    ctx.fillText('Free FIT Viewer · luthiano.com/free-fit-viewer', padX, footerY);
  }

  if (privacyTrim && activity.gpsPoints && activity.gpsPoints.length > 20) {
    ctx.fillStyle = palette.inkMuted;
    ctx.font = `600 ${format === 'square' ? 18 : 22}px ${fontStack}`;
    ctx.textAlign = 'right';
    ctx.fillText(isEn ? 'Privacy trim active' : 'Recorte de privacidade ativo', w - padX, footerY);
  }

  ctx.restore();
}
