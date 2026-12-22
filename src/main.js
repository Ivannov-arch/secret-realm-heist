import {
  METRICS,
  REALM_IDS,
  parseMap,
  isWall,
  tileAt,
  createElderMemory,
  createRun,
  tickRun,
  activateStealth,
  triggerAttack,
  triggerRelicThunder,
  getGuardVisionPolygon,
} from './core.js';
import {
  createSpriteAtlas,
  drawHeroPortrait,
  drawElderPortrait,
} from './sprites.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const realmTitleEl = document.getElementById('realmTitle');
const realmTagEl = document.getElementById('realmTag');
const runLabel = document.getElementById('runLabel');
const timeLabel = document.getElementById('timeLabel');
const hpLabel = document.getElementById('hpLabel');
const hpBarFill = document.getElementById('hpBarFill');
const objectiveBadge = document.getElementById('objectiveBadge');
const elderLineEl = document.getElementById('elderLine');
const counterCountEl = document.getElementById('counterCount');
const counterBarFill = document.getElementById('counterBarFill');

const resultOverlay = document.getElementById('resultOverlay');
const resultTitle = document.getElementById('resultTitle');
const modalElderLine = document.getElementById('modalElderLine');
const modalMeta = document.getElementById('modalMeta');
const nextRunBtn = document.getElementById('nextRunBtn');
const attackBtn = document.getElementById('attackBtn');
const thunderBtn = document.getElementById('thunderBtn');
const stealthBtn = document.getElementById('stealthBtn');
const mapBtn = document.getElementById('mapBtn');
const restartBtn = document.getElementById('restartBtn');
const resetElderBtn = document.getElementById('resetElderBtn');
const resetElderModalBtn = document.getElementById('resetElderModalBtn');

drawHeroPortrait(document.getElementById('heroPortrait'));
drawElderPortrait(document.getElementById('elderPortrait'));

const sprites = createSpriteAtlas();

// Large 24x20 isometric world (1660x960) — scrolls smoothly inside the 920x540 viewport (pure X/Y slide!)
const ISO_HW = 32;
const ISO_HH = 16;
const WORLD_W = 1660;
const WORLD_H = 960;
const ORIGIN_X = 760;
const ORIGIN_Y = 155;
const REVEAL_DURATION = 0.85;

function toIso(x, y, z = 0) {
  return [
    ORIGIN_X + (x - y) * ISO_HW,
    ORIGIN_Y + (x + y) * ISO_HH - z,
  ];
}

// Per-realm multi-elevation profiles so platforms float in true 3D tiers
function tileElevation(map, tx, ty) {
  if (isWall(map, tx, ty)) return 0;
  const ch = tileAt(map, tx, ty);
  if (map.realmId === 'sky_palace') {
    if (ty <= 5 && tx >= 8 && tx <= 14) return 28; // Northern Golden Palace Dais
    if (ty <= 4 && (tx <= 3 || tx >= 18)) return 26; // Cloud Exit Isles
    if (ch === 'V') return 18;                       // Floating Jade Stepping Pads
    if (ch === 'S') return 15;                       // Arched Wooden Sky-Bridges
    if (ty >= 7 && ty <= 11) return 14;              // Central & Side Cloud Pavilions
    return 4;                                        // South Start Isles
  }

  // Abyssal Sanctum
  if (ty <= 6 && tx >= 9 && tx <= 14) return 26;     // Grand Central Crystal Sanctum
  if (ty <= 5 && (tx <= 8 || tx >= 15)) return 26;   // Cavern Ledges & Torii Flanks
  if (ty === 7 && tx >= 10 && tx <= 12) return 16;   // Wide Sanctum Stairs
  if (tx <= 4 && ty >= 6 && ty <= 10) return 20;     // Upper-Left Sentinel Terrace
  if (tx >= 17 && ty >= 8 && ty <= 10) return 20;    // East Cliff Terrace
  if (ty === 9 && tx >= 5 && tx <= 8) return 12;     // Mid-Left Stairs
  if (ty >= 8 && ty <= 10 && tx >= 9 && tx <= 14) return 6; // Central Crossroads Plaza
  if (ch === 'S' && tx >= 8 && tx <= 9) return ty === 12 ? 12 : 6; // Center Arched Bridge
  if (ch === 'S' && ty >= 15) return 5;              // Southern Chain Bridge
  if (tx <= 4 && ty >= 11 && ty <= 13) return 10;    // West Link Stairs
  if (tx >= 14 && ty >= 11 && ty <= 17) return 4;    // East Rival Bastion
  return 0;                                          // Southwest Entry Courtyard
}

function isStairTile(map, tx, ty) {
  if (map.realmId === 'sky_palace') return false;
  return (
    (ty === 7 && tx >= 10 && tx <= 12) ||
    (ty === 9 && tx >= 5 && tx <= 8) ||
    (tx <= 4 && ty >= 11 && ty <= 13)
  );
}

function elevationAt(map, x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  const base = tileElevation(map, tx, ty);
  const fy = y - ty;
  if (map.realmId === 'abyss' && tx >= 8 && tx <= 9 && ty >= 11 && ty <= 13) {
    const t = (y - 11) / 3;
    return Math.max(0, 6 * (1 - t) + Math.sin(t * Math.PI) * 10);
  }
  if (map.realmId === 'abyss' && ty === 7 && tx >= 10 && tx <= 12) {
    return 26 * (1 - fy) + 6 * fy;
  }
  return base;
}

function drawIsoDiamond(c, x, y, z, fill, stroke = null, lineWidth = 1) {
  const [tx, ty] = toIso(x, y, z);
  const [rx, ry] = toIso(x + 1, y, z);
  const [bx, by] = toIso(x + 1, y + 1, z);
  const [lx, ly] = toIso(x, y + 1, z);
  c.beginPath();
  c.moveTo(tx, ty);
  c.lineTo(rx, ry);
  c.lineTo(bx, by);
  c.lineTo(lx, ly);
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lineWidth;
    c.stroke();
  }
}

function drawIsoPrism(c, x, y, zBase, h, topCol, leftCol, rightCol, trimCol = null, size = 1) {
  const zTop = zBase + h;
  const [tx, ty] = toIso(x, y, zTop);
  const [rx, ry] = toIso(x + size, y, zTop);
  const [bx, by] = toIso(x + size, y + size, zTop);
  const [lx, ly] = toIso(x, y + size, zTop);

  const [, rby] = toIso(x + size, y, zBase);
  const [, bby] = toIso(x + size, y + size, zBase);
  const [, lby] = toIso(x, y + size, zBase);

  c.beginPath();
  c.moveTo(lx, ly);
  c.lineTo(bx, by);
  c.lineTo(bx, bby);
  c.lineTo(lx, lby);
  c.closePath();
  c.fillStyle = leftCol;
  c.fill();
  c.strokeStyle = 'rgba(18, 28, 36, 0.55)';
  c.lineWidth = 1;
  c.stroke();

  c.beginPath();
  c.moveTo(bx, by);
  c.lineTo(rx, ry);
  c.lineTo(rx, rby);
  c.lineTo(bx, bby);
  c.closePath();
  c.fillStyle = rightCol;
  c.fill();
  c.strokeStyle = 'rgba(14, 22, 30, 0.55)';
  c.lineWidth = 1;
  c.stroke();

  c.beginPath();
  c.moveTo(tx, ty);
  c.lineTo(rx, ry);
  c.lineTo(bx, by);
  c.lineTo(lx, ly);
  c.closePath();
  c.fillStyle = topCol;
  c.fill();
  c.strokeStyle = 'rgba(24, 38, 48, 0.45)';
  c.lineWidth = 1;
  c.stroke();

  if (trimCol) {
    c.strokeStyle = trimCol;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(tx, ty + 3);
    c.lineTo(rx - 6, ry);
    c.lineTo(bx, by - 3);
    c.lineTo(lx + 6, ly);
    c.closePath();
    c.stroke();
  }
}

function drawCrystalCluster(c, sx, sy, colorDark, colorMid, colorHi, scale = 1) {
  const shards = [
    [-8, 0, 5, 13],
    [-2, -2, 7, 19],
    [5, 1, 5, 11],
  ];
  for (const [ox, oy, w, h] of shards) {
    const x = Math.round(sx + ox * scale);
    const y = Math.round(sy + oy * scale - h * scale);
    const sw = Math.round(w * scale);
    const sh = Math.round(h * scale);
    c.fillStyle = colorDark;
    c.fillRect(x - 1, y - 1, sw + 2, sh + 2);
    c.fillStyle = colorMid;
    c.fillRect(x, y, sw, sh);
    c.fillStyle = colorHi;
    c.fillRect(x, y, Math.max(2, Math.floor(sw / 2)), Math.floor(sh * 0.65));
  }
}

function drawBalustradeEdge(c, ax, ay, bx, by, z, isSky = false, height = 9) {
  const [x0, y0] = toIso(ax, ay, z);
  const [x1, y1] = toIso(bx, by, z);

  c.strokeStyle = isSky ? '#927848' : '#18242c';
  c.lineWidth = 3.6;
  c.beginPath();
  c.moveTo(x0, y0 - height);
  c.lineTo(x1, y1 - height);
  c.stroke();

  c.strokeStyle = isSky ? '#f5e8c6' : '#738c99';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x0, y0 - height);
  c.lineTo(x1, y1 - height);
  c.stroke();

  for (const t of [0.15, 0.5, 0.85]) {
    const px = x0 + (x1 - x0) * t;
    const py = y0 + (y1 - y0) * t;
    c.strokeStyle = isSky ? '#d6c6a5' : '#4e6572';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(px, py - 1);
    c.lineTo(px, py - height);
    c.stroke();
  }
}

function drawChainLine(c, x0, y0, x1, y1, sag = 12) {
  const steps = 11;
  c.strokeStyle = '#0d161d';
  c.lineWidth = 4.5;
  c.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = x0 + (x1 - x0) * t;
    const cy = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag;
    if (i === 0) c.moveTo(cx, cy);
    else c.lineTo(cx, cy);
  }
  c.stroke();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = x0 + (x1 - x0) * t;
    const cy = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag;
    c.fillStyle = i % 2 === 0 ? '#5c727f' : '#394b56';
    c.fillRect(Math.round(cx - 3), Math.round(cy - 2), 6, 4);
  }
}

// Golden-Roofed Celestial Chinese Pavilion (inspired by Sky Palace reference!)
function drawSkyPavilion(c, tx, ty, z, scale = 1) {
  const [cx, cy] = toIso(tx + 0.5, ty + 0.5, z);
  const s = scale;
  c.save();
  // Marble base steps
  c.fillStyle = '#d4c9b2';
  c.fillRect(Math.round(cx - 28 * s), Math.round(cy - 8 * s), Math.round(56 * s), Math.round(10 * s));
  c.fillStyle = '#efe9d8';
  c.fillRect(Math.round(cx - 24 * s), Math.round(cy - 12 * s), Math.round(48 * s), Math.round(6 * s));

  // Vermilion-gold pillars & cream pavilion walls
  c.fillStyle = '#e8dfc9';
  c.fillRect(Math.round(cx - 18 * s), Math.round(cy - 34 * s), Math.round(36 * s), Math.round(23 * s));
  c.fillStyle = '#9c362c';
  for (const ox of [-20, -8, 8, 17]) {
    c.fillRect(Math.round(cx + ox * s), Math.round(cy - 35 * s), Math.round(4 * s), Math.round(25 * s));
  }
  // Golden temple doorway
  c.fillStyle = '#3d2817';
  c.fillRect(Math.round(cx - 6 * s), Math.round(cy - 26 * s), Math.round(12 * s), Math.round(15 * s));

  // Double-tier Imperial Golden Roof with upturned eaves!
  const drawGoldRoof = (yOff, halfW, h) => {
    c.beginPath();
    c.moveTo(cx - (halfW + 9) * s, cy + (yOff + 2) * s);
    c.quadraticCurveTo(cx, cy + (yOff + 7) * s, cx + (halfW + 9) * s, cy + (yOff + 2) * s);
    c.lineTo(cx + halfW * s, cy + (yOff - h) * s);
    c.lineTo(cx - halfW * s, cy + (yOff - h) * s);
    c.closePath();
    c.fillStyle = '#d99c2b';
    c.fill();
    c.strokeStyle = '#6b4712';
    c.lineWidth = 1.6;
    c.stroke();

    // Bright gold ridge highlight
    c.fillStyle = '#fae084';
    c.fillRect(Math.round(cx - (halfW - 3) * s), Math.round(cy + (yOff - h + 1) * s), Math.round((halfW - 3) * 2 * s), Math.round(3 * s));
  };
  drawGoldRoof(-36, 23, 12);
  drawGoldRoof(-48, 15, 11);

  // Golden roof finial
  c.fillStyle = '#fff0a8';
  c.fillRect(Math.round(cx - 2 * s), Math.round(cy - 65 * s), Math.round(4 * s), Math.round(7 * s));
  c.restore();
}

// Blocky pixel cloud cluster floating around Sky Palace islands
function drawPixelCloud(c, x, y, scale = 1) {
  const s = scale;
  c.fillStyle = '#d6e6e3';
  c.fillRect(Math.round(x - 24 * s), Math.round(y + 2 * s), Math.round(48 * s), Math.round(12 * s));
  c.fillStyle = '#f5faf8';
  c.fillRect(Math.round(x - 20 * s), Math.round(y - 6 * s), Math.round(40 * s), Math.round(14 * s));
  c.fillRect(Math.round(x - 10 * s), Math.round(y - 12 * s), Math.round(22 * s), Math.round(10 * s));
}

// Bake full-world 1660x960 terrain + scenery for the active realm (cached by realmId!)
const worldCache = new Map();

function getWorldBackdrop(map) {
  if (worldCache.has(map.realmId)) return worldCache.get(map.realmId);

  const c = document.createElement('canvas');
  c.width = WORLD_W;
  c.height = WORLD_H;
  const bctx = c.getContext('2d');
  bctx.imageSmoothingEnabled = false;
  const isSky = map.realmId === 'sky_palace';

  if (isSky) {
    // SKY PALACE backdrop: sunlit celestial teal sky + soft cloud sea + distant golden cloud peaks!
    const bg = bctx.createLinearGradient(0, 0, 0, WORLD_H);
    bg.addColorStop(0, '#5aa8ad');
    bg.addColorStop(0.45, '#82c4c0');
    bg.addColorStop(0.8, '#bce0d8');
    bg.addColorStop(1, '#e4f2eb');
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Pale sunlit halo in upper sky
    const sun = bctx.createRadialGradient(1180, 120, 12, 1180, 120, 180);
    sun.addColorStop(0, 'rgba(255, 250, 224, 0.55)');
    sun.addColorStop(1, 'rgba(255, 250, 224, 0)');
    bctx.fillStyle = sun;
    bctx.beginPath();
    bctx.arc(1180, 120, 180, 0, Math.PI * 2);
    bctx.fill();

    // Distant floating cloud mountain silhouettes
    const peaks = [
      [280, 420, 170, 210],
      [620, 320, 150, 185],
      [1120, 310, 180, 210],
      [1420, 430, 190, 230],
    ];
    for (const [px, py, pw, ph] of peaks) {
      bctx.fillStyle = 'rgba(72, 146, 154, 0.28)';
      bctx.beginPath();
      bctx.moveTo(px - pw, py);
      bctx.quadraticCurveTo(px - pw * 0.3, py - ph, px + pw * 0.1, py - ph * 0.96);
      bctx.quadraticCurveTo(px + pw * 0.6, py - ph * 0.35, px + pw, py);
      bctx.closePath();
      bctx.fill();
    }

    // Scattered blocky pixel clouds floating around the archipelago
    const clouds = [
      [340, 360, 1.3], [520, 220, 1.0], [1050, 230, 1.2], [1280, 370, 1.4],
      [250, 620, 1.5], [1320, 650, 1.4], [820, 820, 1.6], [560, 760, 1.2],
      [1110, 770, 1.3], [740, 140, 1.1],
    ];
    for (const [cx, cy, s] of clouds) drawPixelCloud(bctx, cx, cy, s);
  } else {
    // ABYSSAL SANCTUM backdrop: deep Wuxia shanshui peaks, spirit moon, cliff pagoda, waterfalls & plum-pine trees!
    const bg = bctx.createLinearGradient(0, 0, 0, WORLD_H);
    bg.addColorStop(0, '#09151d');
    bg.addColorStop(0.45, '#122733');
    bg.addColorStop(1, '#071016');
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Pale jade spirit moon
    const moon = bctx.createRadialGradient(1180, 140, 12, 1180, 140, 160);
    moon.addColorStop(0, 'rgba(218, 248, 240, 0.25)');
    moon.addColorStop(1, 'rgba(116, 206, 204, 0)');
    bctx.fillStyle = moon;
    bctx.beginPath();
    bctx.arc(1180, 140, 160, 0, Math.PI * 2);
    bctx.fill();
    bctx.fillStyle = 'rgba(235, 252, 245, 0.36)';
    bctx.beginPath();
    bctx.arc(1180, 136, 24, 0, Math.PI * 2);
    bctx.fill();

    // Distant karst peaks
    const drawPeak = (cx, baseY, w, h, color) => {
      bctx.fillStyle = color;
      bctx.beginPath();
      bctx.moveTo(cx - w, baseY);
      bctx.quadraticCurveTo(cx - w * 0.45, baseY - h * 0.9, cx - w * 0.12, baseY - h);
      bctx.quadraticCurveTo(cx + w * 0.15, baseY - h * 1.04, cx + w * 0.35, baseY - h * 0.68);
      bctx.quadraticCurveTo(cx + w * 0.7, baseY - h * 0.3, cx + w, baseY);
      bctx.closePath();
      bctx.fill();
    };
    drawPeak(320, 400, 150, 260, '#132833');
    drawPeak(560, 340, 130, 220, '#152d39');
    drawPeak(1040, 330, 140, 230, '#132833');
    drawPeak(1310, 410, 170, 260, '#162f3b');

    // Distant cliffside Chinese Pagoda
    const px = 1310;
    const py = 225;
    bctx.fillStyle = '#0e1d26';
    for (let tier = 0; tier < 3; tier++) {
      const tw = 40 - tier * 8;
      const ty = py - tier * 17;
      bctx.beginPath();
      bctx.moveTo(px - tw / 2 - 8, ty - 2);
      bctx.quadraticCurveTo(px, ty + 4, px + tw / 2 + 8, ty - 2);
      bctx.lineTo(px + tw / 2 - 1, ty - 10);
      bctx.lineTo(px - tw / 2 + 1, ty - 10);
      bctx.closePath();
      bctx.fill();
      bctx.fillRect(px - tw / 2 + 4, ty - 1, tw - 8, 13);
      bctx.fillStyle = 'rgba(255, 200, 104, 0.72)';
      bctx.fillRect(px - 2, ty + 2, 4, 5);
      bctx.fillStyle = '#0e1d26';
    }
    bctx.fillRect(px - 1, py - 56, 2, 15);

    // Four cascading abyss waterfalls
    const drawWaterfall = (x, y, w, h) => {
      const grad = bctx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, 'rgba(130, 224, 238, 0.4)');
      grad.addColorStop(0.65, 'rgba(76, 168, 190, 0.18)');
      grad.addColorStop(1, 'rgba(56, 128, 152, 0)');
      bctx.fillStyle = grad;
      bctx.fillRect(x, y, w, h);
      bctx.fillStyle = 'rgba(205, 250, 255, 0.34)';
      bctx.fillRect(x + 4, y, 4, h * 0.75);
      bctx.fillRect(x + Math.floor(w / 2), y + 4, 3, h * 0.8);
    };
    drawWaterfall(260, 440, 40, 260);
    drawWaterfall(660, 320, 36, 240);
    drawWaterfall(1080, 340, 36, 240);
    drawWaterfall(1340, 490, 46, 280);

    // Glowing cavern crystals
    const [clx, cly] = toIso(2.1, 2.2, 30);
    drawCrystalCluster(bctx, clx - 16, cly + 10, '#341954', '#a855f7', '#f0d4ff', 1.1);
    const [crx, cry] = toIso(4.4, 1.5, 30);
    drawCrystalCluster(bctx, crx + 8, cry + 12, '#144459', '#4dd8f0', '#d8fcff', 1.05);
    const [erx, ery] = toIso(19.2, 2.2, 30);
    drawCrystalCluster(bctx, erx + 12, ery + 10, '#341954', '#a855f7', '#f0d4ff', 1.05);
  }

  // Draw all floating platform tiles in back-to-front Painter's order (x + y)
  for (let sum = 0; sum <= map.width + map.height - 2; sum++) {
    for (let x = 0; x < map.width; x++) {
      const y = sum - x;
      if (y < 0 || y >= map.height) continue;
      const ch = map.grid[y][x];
      if (ch === ' ' || ch === '#') continue;

      const z = tileElevation(map, x, y);
      const isBridge = ch === 'S';
      const isFlank = ch === 'V';
      const stairs = isStairTile(map, x, y);
      const slabH = isBridge ? 10 : isSky ? 22 : 28;
      const zBottom = z - slabH;

      const southVoid = isWall(map, x, y + 1) || tileElevation(map, x, y + 1) < z;
      const eastVoid = isWall(map, x + 1, y) || tileElevation(map, x + 1, y) < z;

      const [tx, ty] = toIso(x, y, z);
      const [rx, ry] = toIso(x + 1, y, z);
      const [bx, by] = toIso(x + 1, y + 1, z);
      const [lx, ly] = toIso(x, y + 1, z);

      // Left-front extruded cliff/marble face
      if (southVoid) {
        const [, lby] = toIso(x, y + 1, zBottom);
        const [, bby] = toIso(x + 1, y + 1, zBottom);
        bctx.beginPath();
        bctx.moveTo(lx, ly);
        bctx.lineTo(bx, by);
        bctx.lineTo(bx, bby);
        bctx.lineTo(lx, lby);
        bctx.closePath();
        bctx.fillStyle = isSky
          ? isBridge
            ? '#6b4226'
            : isFlank
              ? '#3b8269'
              : '#b8c3cc'
          : isBridge
            ? '#4a5f6b'
            : '#2d404b';
        bctx.fill();
        bctx.strokeStyle = isSky ? 'rgba(65, 88, 102, 0.5)' : '#121d24';
        bctx.lineWidth = 1;
        bctx.stroke();

        // Trim band
        bctx.strokeStyle = isSky ? '#dec78e' : '#4f6875';
        bctx.beginPath();
        bctx.moveTo(lx + 1, ly + 4);
        bctx.lineTo(bx - 1, by + 4);
        bctx.stroke();
      }

      // Right-front extruded cliff/marble face (darker shadow)
      if (eastVoid) {
        const [, bby] = toIso(x + 1, y + 1, zBottom);
        const [, rby] = toIso(x + 1, y, zBottom);
        bctx.beginPath();
        bctx.moveTo(bx, by);
        bctx.lineTo(rx, ry);
        bctx.lineTo(rx, rby);
        bctx.lineTo(bx, bby);
        bctx.closePath();
        bctx.fillStyle = isSky
          ? isBridge
            ? '#52301b'
            : isFlank
              ? '#2b6350'
              : '#91a1ad'
          : isBridge
            ? '#354852'
            : '#1e2c35';
        bctx.fill();
        bctx.strokeStyle = isSky ? 'rgba(55, 76, 88, 0.5)' : '#0e171d';
        bctx.lineWidth = 1;
        bctx.stroke();
      }

      // Top walkable diamond surface
      let fill;
      let stroke;
      if (isSky) {
        if (isFlank) {
          // Carved Jade Cloud Stepping Pad (matching Sky Palace green rune squares!)
          fill = (x + y) % 2 === 0 ? '#57b090' : '#4fa384';
          stroke = '#c7f2df';
        } else if (isBridge) {
          // Warm Arched Wooden Sky-Bridge
          fill = '#946138';
          stroke = '#59371d';
        } else {
          // White Celestial Marble Flagstones with warm golden-sandstone grout
          fill = (x + y) % 2 === 0 ? '#f2ecdc' : '#e8e1ce';
          stroke = '#c7b897';
        }
      } else {
        if (isFlank) {
          fill = (x + y) % 2 === 0 ? '#45606b' : '#3e5762';
          stroke = '#293e47';
        } else if (isBridge) {
          fill = '#6b7e87';
          stroke = '#3c4f59';
        } else {
          fill = (x + y) % 2 === 0 ? '#5c727d' : '#546a75';
          stroke = '#344650';
        }
      }

      drawIsoDiamond(bctx, x, y, z, fill, stroke, 1);

      // Ornate jade inner border on Sky Palace jade pads
      if (isSky && isFlank) {
        const [cx, cy] = toIso(x + 0.5, y + 0.5, z);
        bctx.strokeStyle = 'rgba(218, 255, 240, 0.65)';
        bctx.lineWidth = 1.2;
        bctx.beginPath();
        bctx.ellipse(cx, cy, 12, 6, 0, 0, Math.PI * 2);
        bctx.stroke();
      }

      // Timber plank lines on Sky Palace wooden bridges
      if (isSky && isBridge) {
        bctx.strokeStyle = '#6e4524';
        bctx.lineWidth = 1.4;
        const horizontal = y === 9 || y === 10;
        for (const f of [0.25, 0.5, 0.75]) {
          const [ax, ay] = horizontal ? toIso(x + f, y + 0.08, z) : toIso(x + 0.08, y + f, z);
          const [cx, cy] = horizontal ? toIso(x + f, y + 0.92, z) : toIso(x + 0.92, y + f, z);
          bctx.beginPath();
          bctx.moveTo(ax, ay);
          bctx.lineTo(cx, cy);
          bctx.stroke();
        }
      }

      // Stair step lines
      if (stairs) {
        bctx.strokeStyle = '#2c3d46';
        bctx.lineWidth = 1.6;
        const alongX = y === 9;
        for (const f of [0.25, 0.5, 0.75]) {
          const [sx0, sy0] = alongX ? toIso(x + f, y + 0.06, z) : toIso(x + 0.06, y + f, z);
          const [sx1, sy1] = alongX ? toIso(x + f, y + 0.94, z) : toIso(x + 0.94, y + f, z);
          bctx.beginPath();
          bctx.moveTo(sx0, sy0);
          bctx.lineTo(sx1, sy1);
          bctx.stroke();
        }
      }

      // Glowing starting tiles around Player spawn P & Rival spawn A
      const [px0, py0] = map.start;
      if (Math.abs(x - px0) + Math.abs(y - py0) <= 1) {
        drawIsoDiamond(bctx, x, y, z + 0.4, 'rgba(92, 224, 248, 0.22)', 'rgba(130, 240, 255, 0.7)', 1.5);
      }
      const [rx0, ry0] = map.rivalStart;
      if (Math.abs(x - rx0) + Math.abs(y - ry0) <= 1) {
        drawIsoDiamond(bctx, x, y, z + 0.4, 'rgba(176, 102, 255, 0.22)', 'rgba(210, 150, 255, 0.7)', 1.5);
      }

      // Back balustrades along north-west and north-east platform rims
      if (!stairs && !isFlank && !isBridge) {
        if (isWall(map, x - 1, y)) drawBalustradeEdge(bctx, x, y, x, y + 1, z, isSky, 9);
        if (isWall(map, x, y - 1)) drawBalustradeEdge(bctx, x, y, x + 1, y, z, isSky, 9);
      }
    }
  }

  // Realm-specific iconic architecture & ornaments
  if (isSky) {
    // Golden-Roofed Celestial Chinese Pavilions crowning key Sky Palace terraces!
    drawSkyPavilion(bctx, 11, 1, 28, 1.15); // Grand Northern Celestial Palace behind the Sword Relic
    drawSkyPavilion(bctx, 4, 15, 4, 0.85);  // Southwest Player Pavilion
    drawSkyPavilion(bctx, 18, 15, 4, 0.85); // Southeast Rival Pavilion
    drawSkyPavilion(bctx, 3, 7, 14, 0.72);  // West Cloud Shrine
    drawSkyPavilion(bctx, 19, 7, 14, 0.72); // East Cloud Shrine
  } else {
    // Abyssal hanging chains anchoring the extended floating islands
    const [c1x, c1y] = toIso(9, 17, -14);
    const [c2x, c2y] = toIso(14, 16, -14);
    drawChainLine(bctx, c1x, c1y, c1x - 90, c1y + 90, 14);
    drawChainLine(bctx, c2x, c2y, c2x + 110, c2y + 95, 14);
    const [c3x, c3y] = toIso(2, 9, 4);
    drawChainLine(bctx, c3x, c3y, c3x - 110, c3y + 60, 14);
    const [c4x, c4y] = toIso(19, 12, -8);
    drawChainLine(bctx, c4x, c4y, c4x + 120, c4y + 55, 14);

    // Entry courtyard dragon pillar, crimson banner, chest & bronze ding cauldron
    const [px, py] = toIso(3.5, 14.3, 0);
    bctx.fillStyle = '#1a2730';
    bctx.fillRect(Math.round(px - 7), Math.round(py - 46), 14, 46);
    bctx.fillStyle = '#5f7785';
    bctx.fillRect(Math.round(px - 6), Math.round(py - 45), 12, 44);
    bctx.fillStyle = '#c93832';
    bctx.fillRect(Math.round(px - 11), Math.round(py - 40), 4, 20);
    bctx.fillStyle = '#e5bd63';
    bctx.fillRect(Math.round(px - 11), Math.round(py - 20), 4, 4);

    const [cx, cy] = toIso(4.5, 14.4, 0);
    bctx.fillStyle = '#8c572b';
    bctx.fillRect(Math.round(cx - 9), Math.round(cy - 12), 18, 12);
    bctx.fillStyle = '#c89e4e';
    bctx.fillRect(Math.round(cx - 9), Math.round(cy - 7), 18, 2);

    // Purple crystal pedestal on Sanctum NW rim
    drawIsoPrism(bctx, 9.1, 1.1, 26, 6, '#5f7784', '#384c57', '#25353e', '#86a2b0', 0.8);
    const [vcx, vcy] = toIso(9.5, 1.5, 33);
    drawCrystalCluster(bctx, vcx, vcy, '#3b1c5e', '#b25cff', '#f4dcff', 0.85);
  }

  worldCache.set(map.realmId, c);
  return c;
}

// Per-realm Elder memory so switching realms preserves each realm's adaptations cleanly
let activeRealmIdx = 0;
let map = parseMap(REALM_IDS[activeRealmIdx]);
const elderByRealm = {
  abyss: createElderMemory(),
  sky_palace: createElderMemory(),
};
let elderMemory = elderByRealm[map.realmId];
let run = createRun(map, elderMemory);

// Sliding Follow Camera (ONLY X/Y sliding — never rotates or scales!)
let camX = 0;
let camY = 0;

function snapCameraToPlayer() {
  const [px, py] = toIso(run.player.x, run.player.y, elevationAt(map, run.player.x, run.player.y));
  camX = Math.max(0, Math.min(WORLD_W - canvas.width, px - canvas.width / 2));
  camY = Math.max(0, Math.min(WORLD_H - canvas.height, py - canvas.height / 2));
}
snapCameraToPlayer();

let lastStatus = run.status;
let lastHasRelic = run.player.hasRelic;
let lastRelicHolder = run.relicHolder;
let lastDamageTick = run.damageTick;
let lastEventTick = run.eventTick;
let lastFrameTime = performance.now();
let revealTimer = 0;
let modalShown = false;
let shakeTrauma = 0;
let damageFlashTimer = 0;
let visualClock = 0;
let stealthBurst = null;
const sparks = [];
const floatTexts = [];

const ambientMotes = Array.from({ length: 24 }, (_, i) => ({
  x: (i * 73) % WORLD_W,
  y: (i * 43) % WORLD_H,
  speed: 8 + (i % 5) * 3,
  phase: i * 0.9,
  gold: i % 3 === 0,
}));

const heldKeys = new Set();

function readInput() {
  let sx = 0;
  let sy = 0;
  if (heldKeys.has('ArrowLeft') || heldKeys.has('KeyA')) sx -= 1;
  if (heldKeys.has('ArrowRight') || heldKeys.has('KeyD')) sx += 1;
  if (heldKeys.has('ArrowUp') || heldKeys.has('KeyW')) sy -= 1;
  if (heldKeys.has('ArrowDown') || heldKeys.has('KeyS')) sy += 1;
  return { x: sx + sy, y: sy - sx };
}

function spawnSparks(x, y, color, count = 8) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const sp = 1.4 + Math.random() * 2.2;
    sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.28, maxLife: 0.28, color });
  }
}

function spawnFloatText(x, y, text, color) {
  floatTexts.push({
    x,
    y,
    z: elevationAt(map, x, y) + 34,
    text,
    color,
    life: 1.05,
    maxLife: 1.05,
  });
}

function triggerStealth() {
  if (activateStealth(run)) {
    stealthBurst = { x: run.player.x, y: run.player.y, t: 0 };
    spawnSparks(run.player.x, run.player.y, '#7cf7ff', 10);
    syncAbilityButtons();
  }
}

function triggerStrike() {
  const res = triggerAttack(run, elderMemory);
  if (res.fired) {
    if (res.hitCount > 0) {
      shakeTrauma = Math.min(1, shakeTrauma + 0.45);
      spawnSparks(
        run.player.x + run.player.facingX * 0.9,
        run.player.y + run.player.facingY * 0.9,
        '#ffe58f',
        10,
      );
    }
    syncAbilityButtons();
  }
}

function triggerThunder() {
  const res = triggerRelicThunder(run);
  if (res.fired) {
    shakeTrauma = Math.min(1, shakeTrauma + 0.65);
    spawnSparks(run.player.x, run.player.y, '#8ef7ff', 16);
    for (const t of run.lastThunder?.targets ?? []) {
      spawnSparks(t.x, t.y, '#ffe478', 12);
    }
    syncAbilityButtons();
  }
}

function startNextRun() {
  run = createRun(map, elderMemory);
  lastStatus = run.status;
  lastHasRelic = run.player.hasRelic;
  lastRelicHolder = run.relicHolder;
  lastDamageTick = run.damageTick;
  lastEventTick = run.eventTick;
  revealTimer = 0;
  modalShown = false;
  shakeTrauma = 0;
  damageFlashTimer = 0;
  stealthBurst = null;
  sparks.length = 0;
  floatTexts.length = 0;
  heldKeys.clear();
  resultOverlay.hidden = true;
  snapCameraToPlayer();
  syncHud();
}

function switchRealm() {
  activeRealmIdx = (activeRealmIdx + 1) % REALM_IDS.length;
  map = parseMap(REALM_IDS[activeRealmIdx]);
  elderMemory = elderByRealm[map.realmId];
  startNextRun();
}

function resetElder() {
  elderByRealm[map.realmId] = createElderMemory();
  elderMemory = elderByRealm[map.realmId];
  startNextRun();
}

function drawBrazier(tx, ty) {
  const z = tileElevation(map, tx, ty);
  const [cx, cy] = toIso(tx + 0.5, ty + 0.5, z + 6);
  const flick = Math.sin(visualClock * 9 + tx * 2.1 + ty);
  const isSky = map.realmId === 'sky_palace';

  ctx.fillStyle = isSky ? '#8c6e35' : '#243540';
  ctx.fillRect(Math.round(cx - 5), Math.round(cy - 6), 10, 10);
  ctx.fillStyle = isSky ? '#f2cc6b' : '#5e7682';
  ctx.fillRect(Math.round(cx - 7), Math.round(cy - 9), 14, 4);

  const glowR = 28 + flick * 3;
  const grad = ctx.createRadialGradient(cx, cy - 14, 2, cx, cy - 14, glowR);
  grad.addColorStop(0, isSky ? 'rgba(255, 224, 128, 0.55)' : 'rgba(130, 255, 220, 0.5)');
  grad.addColorStop(1, isSky ? 'rgba(255, 196, 82, 0)' : 'rgba(64, 214, 172, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy - 14, glowR, 0, Math.PI * 2);
  ctx.fill();

  const fy = Math.round(cy - 19 - flick * 1.5);
  ctx.fillStyle = isSky ? '#f5b041' : '#38d9a9';
  ctx.fillRect(Math.round(cx - 3), fy, 6, 9);
  ctx.fillStyle = '#fff5cc';
  ctx.fillRect(Math.round(cx - 1), fy + 2, 2, 4);
}

function drawPaifangGate(tx, ty) {
  const z = tileElevation(map, tx, ty);
  const [lx, ly] = toIso(tx + 0.05, ty - 0.15, z);
  const [rx, ry] = toIso(tx + 0.05, ty + 0.95, z);
  const mx = (lx + rx) / 2;
  const my = (ly + ry) / 2;
  const sway = Math.sin(visualClock * 2.8) * 1.5;

  ctx.save();
  ctx.fillStyle = '#241412';
  ctx.fillRect(Math.round(lx - 4), Math.round(ly - 44), 7, 44);
  ctx.fillRect(Math.round(rx - 4), Math.round(ry - 44), 7, 44);
  ctx.fillStyle = '#732924';
  ctx.fillRect(Math.round(lx - 3), Math.round(ly - 43), 5, 42);
  ctx.fillRect(Math.round(rx - 3), Math.round(ry - 43), 5, 42);

  ctx.strokeStyle = '#181416';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(lx - 11, ly - 46);
  ctx.quadraticCurveTo(mx, my - 41, rx + 11, ry - 46);
  ctx.stroke();

  ctx.strokeStyle = '#475963';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(lx - 10, ly - 47);
  ctx.quadraticCurveTo(mx, my - 42, rx + 10, ry - 47);
  ctx.stroke();

  ctx.fillStyle = '#1d140e';
  ctx.fillRect(Math.round(mx - 8), Math.round(my - 40), 16, 9);
  ctx.strokeStyle = '#e3bc64';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(Math.round(mx - 8), Math.round(my - 40), 16, 9);

  for (const [hx, hy] of [
    [lx + 6, ly - 31],
    [rx - 6, ry - 31],
  ]) {
    ctx.fillStyle = '#d9382e';
    ctx.fillRect(Math.round(hx - 3 + sway), Math.round(hy + 3), 6, 8);
    ctx.fillStyle = '#ffcf70';
    ctx.fillRect(Math.round(hx - 2 + sway), Math.round(hy + 2), 4, 2);
  }
  ctx.restore();
}

function drawPortal(pos, isRivalPortal) {
  const [ex, ey] = pos;
  const z = tileElevation(map, ex, ey);
  const open = isRivalPortal ? run.rival.hasRelic : run.player.hasRelic;
  const pulse = 0.86 + Math.sin(visualClock * 4.5) * 0.14;
  const [cx, cy] = toIso(ex + 0.5, ey + 0.5, z);
  const isSky = map.realmId === 'sky_palace';

  ctx.save();
  ctx.fillStyle = isSky ? '#d6c59e' : '#31444f';
  ctx.beginPath();
  ctx.arc(cx, cy - 22, 19, Math.PI, 0);
  ctx.lineTo(cx + 19, cy + 2);
  ctx.lineTo(cx - 19, cy + 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = isSky ? '#80683c' : '#162229';
  ctx.lineWidth = 2;
  ctx.stroke();

  const rgb = isRivalPortal ? '192, 110, 255' : '84, 240, 186';
  const core = isRivalPortal ? (open ? '#f0d4ff' : '#a86ee6') : open ? '#d4fff0' : '#7ae3be';
  const grad = ctx.createRadialGradient(cx, cy - 14, 2, cx, cy - 14, (open ? 36 : 22) * pulse);
  grad.addColorStop(0, open ? 'rgba(255, 255, 255, 0.95)' : `rgba(${rgb}, 0.72)`);
  grad.addColorStop(0.5, `rgba(${rgb}, ${open ? 0.72 : 0.4})`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy - 14, (open ? 36 : 22) * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy - 21, 13, Math.PI, 0);
  ctx.lineTo(cx + 13, cy + 1);
  ctx.lineTo(cx - 13, cy + 1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = isRivalPortal ? '#e8c4ff' : open ? '#b8ffea' : '#f2e8cc';
  ctx.strokeStyle = '#0d1920';
  ctx.lineWidth = 3;
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center';
  const text = isRivalPortal ? 'RIVAL EXIT' : open ? 'ESCAPE PORTAL' : 'YOUR EXIT';
  ctx.strokeText(text, cx, cy - 45);
  ctx.fillText(text, cx, cy - 45);
  ctx.restore();
}

function drawTripwireRune(wire) {
  const z = tileElevation(map, wire.x, wire.y);
  const pulse = 0.78 + Math.sin(visualClock * 5 + wire.x) * 0.22;
  const [cx, cy] = toIso(wire.x + 0.5, wire.y + 0.5, z + 0.5);

  const palette =
    wire.trapKind === 'alarm'
      ? { glow: '255, 190, 59', fill: 'rgba(240, 175, 45, 0.28)', border: '#ffd670', glyph: '#fff0b3' }
      : wire.trapKind === 'slow'
        ? { glow: '182, 107, 255', fill: 'rgba(155, 76, 235, 0.3)', border: '#d89eff', glyph: '#f0d4ff' }
        : { glow: '255, 90, 110', fill: 'rgba(225, 58, 78, 0.3)', border: '#ff7d8d', glyph: '#ffd4da' };

  ctx.save();
  if (wire.triggered) ctx.globalAlpha = 0.2;

  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 28);
  glow.addColorStop(0, `rgba(${palette.glow}, ${0.5 * pulse})`);
  glow.addColorStop(1, `rgba(${palette.glow}, 0)`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 28, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  drawIsoDiamond(ctx, wire.x, wire.y, z + 0.6, palette.fill, palette.border, 2);

  ctx.strokeStyle = palette.glyph;
  ctx.lineWidth = 1.6;
  if (wire.trapKind === 'alarm') {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 14, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, 7, 3.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (wire.trapKind === 'slow') {
    ctx.beginPath();
    for (let i = 0; i <= 18; i++) {
      const a = i * 0.55;
      const r = (i / 18) * 14;
      const sx = cx + Math.cos(a) * r;
      const sy = cy + Math.sin(a) * r * 0.5;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  } else {
    const [tx, ty] = toIso(wire.x + 0.14, wire.y + 0.14, z + 0.6);
    const [bx, by] = toIso(wire.x + 0.86, wire.y + 0.86, z + 0.6);
    const [rx, ry] = toIso(wire.x + 0.86, wire.y + 0.14, z + 0.6);
    const [lx, ly] = toIso(wire.x + 0.14, wire.y + 0.86, z + 0.6);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(bx, by);
    ctx.moveTo(rx, ry);
    ctx.lineTo(lx, ly);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRelicActor() {
  const [pedX, pedY] = map.relic;
  const pz = tileElevation(map, pedX, pedY);
  const isSky = map.realmId === 'sky_palace';

  // Pedestal stays at the sanctum center
  drawIsoPrism(
    ctx,
    pedX + 0.04,
    pedY + 0.04,
    pz,
    5,
    isSky ? '#f5e7be' : '#68828f',
    isSky ? '#cfa95b' : '#3c515c',
    isSky ? '#9e7932' : '#263640',
    isSky ? '#fff7d6' : '#8faab8',
    0.92,
  );
  drawIsoPrism(ctx, pedX + 0.18, pedY + 0.18, pz + 5, 5, '#63deb8', '#2e9c80', '#1d6958', '#b8ffea', 0.64);

  // Draw the Relic itself at run.relicPos whenever unclaimed (supports Rival dropping it on KO!)
  if (run.relicHolder === 'none') {
    const rz = elevationAt(map, run.relicPos.x, run.relicPos.y);
    const hover = Math.sin(visualClock * 3.5) * 3.5;
    const [cx, cy] = toIso(run.relicPos.x, run.relicPos.y, rz + 22 + hover);

    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 40);
    glow.addColorStop(0, 'rgba(205, 255, 255, 0.88)');
    glow.addColorStop(0.45, 'rgba(72, 224, 220, 0.34)');
    glow.addColorStop(1, 'rgba(72, 224, 220, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 40, 0, Math.PI * 2);
    ctx.fill();

    const relicSprite = isSky ? sprites.relicSword : sprites.relicCrystal;
    ctx.drawImage(relicSprite, Math.round(cx - 24), Math.round(cy - 22), 48, 48);
  }
}

function drawGuardActor(g) {
  const z = elevationAt(map, g.x, g.y);
  const [cx, cy] = toIso(g.x, g.y, z);

  if (!g.alive) {
    ctx.save();
    ctx.globalAlpha = 0.36;
    ctx.fillStyle = '#152028';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a0b8c4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy - 4);
    ctx.lineTo(cx + 6, cy + 4);
    ctx.moveTo(cx + 6, cy - 4);
    ctx.lineTo(cx - 6, cy + 4);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const isStunned = g.stunTimer > 0;
  const bob = isStunned
    ? Math.sin(visualClock * 36) * 1.2
    : Math.sin(visualClock * (g.state === 'chase' || g.state === 'investigate' ? 14 : 7) + g.x) * 1.5;
  const sprite = g.hitFlashTimer > 0 ? sprites.guardFlash : sprites.guard;

  const [hx, hy] = toIso(g.x + Math.cos(g.angle) * 0.55, g.y + Math.sin(g.angle) * 0.55, z + 13);
  const [lx, ly] = toIso(
    g.x + Math.cos(g.angle - 0.85) * 0.42,
    g.y + Math.sin(g.angle - 0.85) * 0.42,
    z + 11,
  );

  ctx.strokeStyle = '#4a3a2a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 13 + bob);
  ctx.lineTo(hx, hy + bob);
  ctx.stroke();
  ctx.fillStyle = '#dbe9f0';
  ctx.beginPath();
  ctx.arc(hx, hy + bob, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.drawImage(sprite, Math.round(cx - 22), Math.round(cy - 36 + bob), 44, 44);

  const lGlow = ctx.createRadialGradient(lx, ly + bob, 2, lx, ly + bob, 24);
  lGlow.addColorStop(0, 'rgba(255, 186, 74, 0.62)');
  lGlow.addColorStop(1, 'rgba(255, 150, 40, 0)');
  ctx.fillStyle = lGlow;
  ctx.beginPath();
  ctx.arc(lx, ly + bob, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#bf6417';
  ctx.fillRect(Math.round(lx - 3), Math.round(ly - 4 + bob), 7, 9);
  ctx.fillStyle = '#ffcf6e';
  ctx.fillRect(Math.round(lx - 2), Math.round(ly - 2 + bob), 5, 5);

  // 3-pip HP bar
  const pipW = 6;
  const gap = 2;
  const totalW = g.maxHp * pipW + (g.maxHp - 1) * gap;
  const startX = Math.round(cx - totalW / 2);
  const barY = Math.round(cy + 6);
  ctx.fillStyle = 'rgba(11, 19, 24, 0.88)';
  ctx.fillRect(startX - 2, barY - 2, totalW + 4, 7);
  for (let i = 0; i < g.maxHp; i++) {
    ctx.fillStyle = i < g.hp ? '#ff6961' : '#31414b';
    ctx.fillRect(startX + i * (pipW + gap), barY, pipW, 3);
  }

  if (isStunned) {
    ctx.strokeStyle = '#8ef7ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 33, 14, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let k = 0; k < 2; k++) {
      const a = visualClock * 7 + k * Math.PI;
      ctx.fillStyle = '#ffe985';
      ctx.fillRect(Math.round(cx + Math.cos(a) * 14 - 2), Math.round(cy - 33 + Math.sin(a) * 5 - 2), 4, 4);
    }
  } else if (g.state === 'chase' || g.state === 'investigate' || g.state === 'search') {
    ctx.fillStyle = g.state === 'chase' ? '#ff5742' : '#f2c968';
    ctx.strokeStyle = '#0e171e';
    ctx.lineWidth = 3;
    ctx.font = 'bold 18px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const label = g.state === 'chase' ? '!' : '?';
    ctx.strokeText(label, cx, cy - 36);
    ctx.fillText(label, cx, cy - 36);
  }
}

function drawRivalActor() {
  const rv = run.rival;
  const z = elevationAt(map, rv.x, rv.y);
  const [cx, cy] = toIso(rv.x, rv.y, z);

  if (!rv.alive) {
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.strokeStyle = '#c48bff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy - 4);
    ctx.lineTo(cx + 7, cy + 4);
    ctx.moveTo(cx + 7, cy - 4);
    ctx.lineTo(cx - 7, cy + 4);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const isStealthed = rv.stealthTimer > 0;
  const isInvuln = rv.invulnTimer > 0;
  const blinkDim = isInvuln && Math.floor(rv.invulnTimer * 18) % 2 === 0;
  const bob = Math.sin(visualClock * 13) * 1.8;

  // Violet shadow aura underfoot
  const aura = ctx.createRadialGradient(cx, cy, 2, cx, cy, 24);
  aura.addColorStop(0, rv.hasRelic ? 'rgba(218, 120, 255, 0.58)' : 'rgba(155, 92, 235, 0.36)');
  aura.addColorStop(1, 'rgba(155, 92, 235, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 24, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  if (isStealthed) ctx.globalAlpha = 0.45;
  else if (blinkDim) ctx.globalAlpha = 0.52;

  // Twin glowing cyan daggers
  const [dx, dy] = toIso(rv.x + rv.facingX * 0.55, rv.y + rv.facingY * 0.55, z + 12);
  ctx.strokeStyle = '#6cf2ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 4, cy - 12 + bob);
  ctx.lineTo(dx, dy + bob);
  ctx.stroke();

  const sprite =
    rv.hitFlashTimer > 0 ? sprites.rivalFlash : isStealthed ? sprites.rivalStealth : sprites.rival;
  ctx.drawImage(sprite, Math.round(cx - 22), Math.round(cy - 36 + bob), 44, 44);

  if (rv.hasRelic) {
    const ox = cx + Math.cos(visualClock * 4.2) * 16;
    const oy = cy - 24 + Math.sin(visualClock * 4.2) * 6;
    ctx.fillStyle = '#7cf7ff';
    ctx.fillRect(Math.round(ox - 3), Math.round(oy - 4), 6, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(ox - 1), Math.round(oy - 2), 2, 4);
  }
  ctx.restore();

  // Rival 3-pip violet HP bar & tag
  const pipW = 6;
  const gap = 2;
  const totalW = rv.maxHp * pipW + (rv.maxHp - 1) * gap;
  const startX = Math.round(cx - totalW / 2);
  const barY = Math.round(cy + 6);
  ctx.fillStyle = 'rgba(11, 19, 24, 0.88)';
  ctx.fillRect(startX - 2, barY - 2, totalW + 4, 7);
  for (let i = 0; i < rv.maxHp; i++) {
    ctx.fillStyle = i < rv.hp ? '#c47dff' : '#31414b';
    ctx.fillRect(startX + i * (pipW + gap), barY, pipW, 3);
  }

  ctx.fillStyle = rv.hasRelic ? '#ff99ff' : '#d6b3ff';
  ctx.strokeStyle = '#0e131f';
  ctx.lineWidth = 3;
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.strokeText(rv.hasRelic ? 'RIVAL ★' : 'RIVAL', cx, cy - 38);
  ctx.fillText(rv.hasRelic ? 'RIVAL ★' : 'RIVAL', cx, cy - 38);
}

function drawPlayerActor() {
  const z = elevationAt(map, run.player.x, run.player.y);
  const [cx, cy] = toIso(run.player.x, run.player.y, z);
  const isStealthed = run.player.stealthTimer > 0;
  const isInvuln = run.player.invulnTimer > 0;
  const blinkDim = isInvuln && Math.floor(run.player.invulnTimer * 18) % 2 === 0;
  const moving = heldKeys.size > 0 && run.status === 'playing';
  const bob = moving ? Math.sin(visualClock * 16) * 2 : Math.sin(visualClock * 3.5) * 0.8;

  const tileGlow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 24);
  tileGlow.addColorStop(0, run.player.hasRelic ? 'rgba(110, 250, 225, 0.52)' : 'rgba(92, 220, 255, 0.38)');
  tileGlow.addColorStop(1, 'rgba(92, 220, 255, 0)');
  ctx.fillStyle = tileGlow;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 24, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  if (isStealthed) ctx.globalAlpha = 0.46;
  else if (blinkDim) ctx.globalAlpha = 0.5;

  const [bx, by] = toIso(
    run.player.x + run.player.facingX * 0.62,
    run.player.y + run.player.facingY * 0.62,
    z + 13,
  );
  ctx.strokeStyle = isStealthed ? '#9cf8ff' : '#43d9f0';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + 3, cy - 13 + bob);
  ctx.lineTo(bx, by + bob);
  ctx.stroke();

  ctx.strokeStyle = '#e8ffff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx + 3, cy - 13 + bob);
  ctx.lineTo(bx, by + bob);
  ctx.stroke();

  const sprite = isStealthed ? sprites.playerStealth : sprites.player;
  ctx.drawImage(sprite, Math.round(cx - 22), Math.round(cy - 36 + bob), 44, 44);

  if (run.player.hasRelic) {
    const ox = cx + Math.cos(visualClock * 3.8) * 16;
    const oy = cy - 24 + Math.sin(visualClock * 3.8) * 6;
    ctx.fillStyle = '#7cf7ff';
    ctx.fillRect(Math.round(ox - 3), Math.round(oy - 4), 6, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(ox - 1), Math.round(oy - 2), 2, 4);
  }
  ctx.restore();

  if (isStealthed) {
    const frac = run.player.stealthTimer / METRICS.stealthDuration;
    ctx.strokeStyle = '#7ef5ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy - 15, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.stroke();
  }
  if (run.player.stunTimer > 0) {
    ctx.strokeStyle = '#ffd670';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 12, 18, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (run.player.slowTimer > 0) {
    ctx.strokeStyle = '#c47dff';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 18, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawLightningBolt(x0, y0, x1, y1, alpha, colorOuter) {
  const segs = 6;
  const pts = [[x0, y0]];
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const jitter = (i % 2 === 0 ? 1 : -1) * (10 + Math.sin(visualClock * 60 + i * 3) * 6);
    pts.push([x0 + (x1 - x0) * t + jitter, y0 + (y1 - y0) * t]);
  }
  pts.push([x1, y1]);

  ctx.save();
  ctx.strokeStyle = colorOuter;
  ctx.lineWidth = 6;
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.stroke();

  ctx.strokeStyle = `rgba(255, 250, 214, ${alpha})`;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.stroke();
  ctx.restore();
}

// Off-screen edge compass indicator so big scrolling realms stay effortless to navigate
function drawEdgeIndicator(worldX, worldY, label, color) {
  const sx = worldX - camX;
  const sy = worldY - camY;
  if (sx >= 24 && sx <= canvas.width - 24 && sy >= 24 && sy <= canvas.height - 24) return;

  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const angle = Math.atan2(sy - cy, sx - cx);
  const pad = 28;
  const ix = Math.max(pad, Math.min(canvas.width - pad, sx));
  const iy = Math.max(pad, Math.min(canvas.height - pad, sy));

  ctx.save();
  ctx.translate(ix, iy);
  ctx.fillStyle = 'rgba(12, 20, 27, 0.85)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-4, -5);
  ctx.lineTo(-4, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#091117';
  ctx.lineWidth = 3;
  ctx.strokeText(label, ix, iy + 22);
  ctx.fillStyle = color;
  ctx.fillText(label, ix, iy + 22);
  ctx.restore();
}

function renderMap() {
  ctx.imageSmoothingEnabled = false;
  const isSky = map.realmId === 'sky_palace';
  const backdrop = getWorldBackdrop(map);

  ctx.save();
  // Pure X/Y sliding camera translation (ZERO rotation or zoom!)
  const shakeX = shakeTrauma > 0 ? Math.sin(visualClock * 38) * shakeTrauma * shakeTrauma * 7 : 0;
  const shakeY = shakeTrauma > 0 ? Math.cos(visualClock * 47) * shakeTrauma * shakeTrauma * 7 : 0;
  ctx.translate(Math.round(-camX + shakeX), Math.round(-camY + shakeY));

  // 1. Baked full-world realm terrain & scenery
  ctx.drawImage(backdrop, 0, 0);

  // Subtle drifting spirit embers / clouds
  for (const m of ambientMotes) {
    const my = (m.y - visualClock * m.speed + WORLD_H * 20) % WORLD_H;
    const mx = m.x + Math.sin(visualClock * 1.4 + m.phase) * 12;
    const alpha = 0.25 + Math.sin(visualClock * 2.5 + m.phase) * 0.14;
    ctx.fillStyle = isSky
      ? `rgba(255, 250, 224, ${alpha * 1.4})`
      : m.gold
        ? `rgba(255, 214, 120, ${alpha})`
        : `rgba(130, 248, 224, ${alpha})`;
    ctx.fillRect(Math.round(mx), Math.round(my), 3, 3);
  }

  // 2. Elder trap seals
  for (const wire of run.tripwires) drawTripwireRune(wire);

  // 3. Guard vision cones + Last-Seen tracking reticles
  for (const g of run.guards) {
    if (!g.alive || g.stunTimer > 0) continue;
    const isKiller = run.status === 'lost' && run.caughtBy?.guardId === g.id;
    const poly = getGuardVisionPolygon(map, g, 22);
    ctx.beginPath();
    poly.forEach(([vx, vy], i) => {
      const vz = elevationAt(map, vx, vy) + 1;
      const [sx, sy] = toIso(vx, vy, vz);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();

    if (isKiller) {
      ctx.fillStyle = 'rgba(255, 68, 62, 0.52)';
      ctx.strokeStyle = 'rgba(255, 212, 130, 0.95)';
      ctx.lineWidth = 2.5;
    } else if (g.state === 'chase') {
      ctx.fillStyle = 'rgba(255, 92, 54, 0.36)';
      ctx.strokeStyle = 'rgba(255, 162, 102, 0.85)';
      ctx.lineWidth = 2;
    } else if (g.state === 'investigate' || g.state === 'search') {
      ctx.fillStyle = 'rgba(242, 198, 96, 0.32)';
      ctx.strokeStyle = 'rgba(242, 198, 96, 0.78)';
      ctx.lineWidth = 1.6;
    } else {
      ctx.fillStyle = 'rgba(220, 74, 66, 0.3)';
      ctx.strokeStyle = 'rgba(242, 104, 92, 0.75)';
      ctx.lineWidth = 1.6;
    }
    ctx.fill();
    ctx.stroke();

    if ((g.state === 'investigate' || g.state === 'search') && g.lastKnown) {
      const lz = elevationAt(map, g.lastKnown.x, g.lastKnown.y) + 1;
      const [lx, ly] = toIso(g.lastKnown.x, g.lastKnown.y, lz);
      const [gx, gy] = toIso(g.x, g.y, elevationAt(map, g.x, g.y) + 2);
      const pulse = 0.75 + Math.sin(visualClock * 7) * 0.25;

      ctx.save();
      ctx.strokeStyle = `rgba(242, 202, 98, ${0.45 * pulse})`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(lx, ly);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = `rgba(248, 214, 118, ${0.85 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(lx, ly, 12 * pulse, 6 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 4. All active 90-degree Qi-Blade slash arcs (Player AND Rival!)
  for (const s of run.slashes) {
    const sz = elevationAt(map, s.x, s.y) + 9;
    const alpha = Math.max(0, s.timer / METRICS.attackArcDuration);
    const [ox, oy] = toIso(s.x, s.y, sz);
    const segs = 14;
    const a0 = s.angle - METRICS.attackArcHalfAngle;
    const a1 = s.angle + METRICS.attackArcHalfAngle;
    const isRival = s.owner === 'rival';

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    for (let i = 0; i <= segs; i++) {
      const a = a0 + ((a1 - a0) * i) / segs;
      const [px, py] = toIso(
        s.x + Math.cos(a) * METRICS.attackRange,
        s.y + Math.sin(a) * METRICS.attackRange,
        sz,
      );
      ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = isRival
      ? `rgba(198, 118, 255, ${alpha * 0.42})`
      : s.hitCount > 0
        ? `rgba(255, 224, 118, ${alpha * 0.45})`
        : `rgba(116, 245, 255, ${alpha * 0.34})`;
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const a = a0 + ((a1 - a0) * i) / segs;
      const [px, py] = toIso(
        s.x + Math.cos(a) * METRICS.attackRange,
        s.y + Math.sin(a) * METRICS.attackRange,
        sz,
      );
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = isRival
      ? `rgba(235, 195, 255, ${alpha})`
      : s.hitCount > 0
        ? `rgba(255, 244, 185, ${alpha})`
        : `rgba(195, 252, 255, ${alpha})`;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();
  }

  // 5. Painter's-algorithm depth sort (Portals, Gates, Braziers, Relic, Rival, Guards, Player & foreground balustrades)
  const renderQueue = [
    { depth: map.exit[0] + map.exit[1] + 0.3, draw: () => drawPortal(map.exit, false) },
    { depth: map.rivalExit[0] + map.rivalExit[1] + 0.3, draw: () => drawPortal(map.rivalExit, true) },
    { depth: run.relicPos.x + run.relicPos.y + 0.2, draw: drawRelicActor },
    { depth: run.player.x + run.player.y + 0.15, draw: drawPlayerActor },
    { depth: run.rival.x + run.rival.y + 0.15, draw: drawRivalActor },
    ...run.guards.map((g) => ({ depth: g.x + g.y + 0.15, draw: () => drawGuardActor(g) })),
  ];

  if (!isSky) {
    renderQueue.push({ depth: 9.05 + 3.5, draw: () => drawPaifangGate(9, 3) });
    renderQueue.push({ depth: 14.9 + 3.5, draw: () => drawPaifangGate(15, 3) });
    renderQueue.push({ depth: 2 + 6 + 0.4, draw: () => drawBrazier(2, 6) });
    renderQueue.push({ depth: 13 + 1 + 0.4, draw: () => drawBrazier(13, 1) });
    renderQueue.push({ depth: 17 + 8 + 0.4, draw: () => drawBrazier(17, 8) });
  } else {
    renderQueue.push({ depth: 9 + 2 + 0.4, draw: () => drawBrazier(9, 2) });
    renderQueue.push({ depth: 13 + 2 + 0.4, draw: () => drawBrazier(13, 2) });
    renderQueue.push({ depth: 10 + 8 + 0.4, draw: () => drawBrazier(10, 8) });
    renderQueue.push({ depth: 12 + 8 + 0.4, draw: () => drawBrazier(12, 8) });
  }

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (isWall(map, x, y) || isStairTile(map, x, y)) continue;
      const ch = tileAt(map, x, y);
      if (ch === 'V' || ch === 'S') continue;
      const z = tileElevation(map, x, y);
      if (isWall(map, x, y + 1)) {
        renderQueue.push({
          depth: x + y + 1.45,
          draw: () => drawBalustradeEdge(ctx, x, y + 1, x + 1, y + 1, z, isSky, 8),
        });
      }
      if (isWall(map, x + 1, y)) {
        renderQueue.push({
          depth: x + y + 1.45,
          draw: () => drawBalustradeEdge(ctx, x + 1, y, x + 1, y + 1, z, isSky, 8),
        });
      }
    }
  }

  renderQueue.sort((a, b) => a.depth - b.depth);
  for (const item of renderQueue) item.draw();

  // 6. All active Relic Jade Thunder AoE shockwaves & lightning bolts (Player & Rival!)
  for (const th of run.thunders) {
    const frac = Math.max(0, th.timer / METRICS.relicThunderVfxDuration);
    const expand = 1 - frac;
    const tz = elevationAt(map, th.x, th.y) + 2;
    const [tx, ty] = toIso(th.x, th.y, tz);
    const isRival = th.owner === 'rival';

    const rx = METRICS.relicThunderRadius * ISO_HW * (0.35 + expand * 0.65);
    const ry = METRICS.relicThunderRadius * ISO_HH * (0.35 + expand * 0.65);
    ctx.save();
    ctx.fillStyle = isRival
      ? `rgba(204, 118, 255, ${frac * 0.24})`
      : `rgba(116, 245, 255, ${frac * 0.22})`;
    ctx.beginPath();
    ctx.ellipse(tx, ty, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isRival
      ? `rgba(235, 195, 255, ${frac * 0.95})`
      : `rgba(210, 255, 255, ${frac * 0.95})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(tx, ty, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const strikePoints =
      th.targets.length > 0
        ? th.targets
        : [
            { x: th.x + 1.4, y: th.y - 0.6 },
            { x: th.x - 1.4, y: th.y + 0.6 },
            { x: th.x, y: th.y - 1.5 },
          ];
    const outerCol = isRival
      ? `rgba(198, 118, 255, ${frac * 0.85})`
      : `rgba(110, 245, 255, ${frac * 0.85})`;
    for (const pt of strikePoints) {
      const [bx, by] = toIso(pt.x, pt.y, elevationAt(map, pt.x, pt.y) + 6);
      drawLightningBolt(bx + 18, Math.max(0, camY - 20), bx, by, frac, outerCol);
    }
  }

  // 7. Stealth mist ring, sparks & floating callouts
  if (stealthBurst) {
    const p = Math.min(1, stealthBurst.t / 0.3);
    const sz = elevationAt(map, stealthBurst.x, stealthBurst.y) + 8;
    const [sx, sy] = toIso(stealthBurst.x, stealthBurst.y, sz);
    ctx.strokeStyle = `rgba(124, 247, 255, ${(1 - p) * 0.85})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(sx, sy, (0.4 + p * 1.1) * ISO_HW, (0.4 + p * 1.1) * ISO_HH, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const sp of sparks) {
    const a = Math.max(0, sp.life / sp.maxLife);
    const sz = elevationAt(map, sp.x, sp.y) + 12;
    const [sx, sy] = toIso(sp.x, sp.y, sz);
    ctx.fillStyle = sp.color;
    ctx.globalAlpha = a;
    ctx.fillRect(Math.round(sx - 2), Math.round(sy - 2), 4, 4);
  }
  ctx.globalAlpha = 1;

  for (const ft of floatTexts) {
    const a = Math.max(0, ft.life / ft.maxLife);
    const rise = (1 - a) * 26;
    const [fx, fy] = toIso(ft.x, ft.y, ft.z + rise);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#091117';
    ctx.lineWidth = 3.5;
    ctx.strokeText(ft.text, fx, fy);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, fx, fy);
    ctx.restore();
  }

  // 8. Death callout beam & ring
  if (run.status === 'lost' && run.caughtBy) {
    const pz = elevationAt(map, run.player.x, run.player.y) + 12;
    const [px, py] = toIso(run.player.x, run.player.y, pz);
    const pulse = 1 + Math.sin(visualClock * 18) * 0.2;

    if (run.caughtBy.type === 'guard' || run.caughtBy.type === 'rival') {
      const gz = elevationAt(map, run.caughtBy.x, run.caughtBy.y) + 12;
      const [gx, gy] = toIso(run.caughtBy.x, run.caughtBy.y, gz);
      ctx.strokeStyle = '#ffdf70';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.strokeStyle = run.caughtBy.type === 'rival' ? '#d48aff' : '#ff574d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, 20 * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  // Screen-space off-screen waypoint compass arrows (Relic / Exit / Rival)
  if (run.status === 'playing') {
    if (run.relicHolder === 'none') {
      const [rx, ry] = toIso(run.relicPos.x, run.relicPos.y, elevationAt(map, run.relicPos.x, run.relicPos.y) + 12);
      drawEdgeIndicator(rx, ry, 'RELIC', '#7cf7ff');
    } else if (run.player.hasRelic) {
      const [ex, ey] = toIso(map.exit[0] + 0.5, map.exit[1] + 0.5, tileElevation(map, map.exit[0], map.exit[1]) + 12);
      drawEdgeIndicator(ex, ey, 'EXIT', '#6ef0c3');
    }
    if (run.rival.alive) {
      const [rvx, rvy] = toIso(run.rival.x, run.rival.y, elevationAt(map, run.rival.x, run.rival.y) + 12);
      drawEdgeIndicator(rvx, rvy, run.rival.hasRelic ? 'RIVAL ★' : 'RIVAL', '#d48aff');
    }
  }

  // Screen-space light red edge flash on hit
  if (damageFlashTimer > 0) {
    const alpha = (damageFlashTimer / 0.3) * 0.34;
    const flash = ctx.createRadialGradient(
      canvas.width / 2,
      canvas.height / 2,
      canvas.height * 0.28,
      canvas.width / 2,
      canvas.height / 2,
      canvas.width * 0.62,
    );
    flash.addColorStop(0, `rgba(225, 48, 42, ${alpha * 0.32})`);
    flash.addColorStop(1, `rgba(225, 36, 36, ${alpha})`);
    ctx.fillStyle = flash;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

function syncAbilityButtons() {
  if (run.player.attackCooldown > 0) {
    attackBtn.textContent = `Qi Strike (${run.player.attackCooldown.toFixed(1)}s)`;
    attackBtn.className = '';
    attackBtn.disabled = true;
  } else {
    attackBtn.textContent = 'Qi Strike [F]';
    attackBtn.className = 'primary';
    attackBtn.disabled = run.status !== 'playing';
  }

  if (!run.player.hasRelic) {
    thunderBtn.textContent = `Need ${map.relicName.split(' ')[1]} [E]`;
    thunderBtn.className = '';
    thunderBtn.disabled = true;
  } else if (run.player.relicCooldown > 0) {
    thunderBtn.textContent = `Thunder (${run.player.relicCooldown.toFixed(1)}s)`;
    thunderBtn.className = '';
    thunderBtn.disabled = true;
  } else {
    thunderBtn.textContent = 'Jade Thunder [E]';
    thunderBtn.className = 'thunder-ready';
    thunderBtn.disabled = run.status !== 'playing';
  }

  if (run.player.stealthTimer > 0) {
    stealthBtn.textContent = `Veil ${run.player.stealthTimer.toFixed(1)}s`;
    stealthBtn.className = 'stealth-active';
    stealthBtn.disabled = true;
  } else if (run.player.stealthCooldown > 0) {
    stealthBtn.textContent = `Shadow Veil (${run.player.stealthCooldown.toFixed(1)}s)`;
    stealthBtn.className = '';
    stealthBtn.disabled = true;
  } else {
    stealthBtn.textContent = 'Shadow Veil [Space]';
    stealthBtn.className = 'primary';
    stealthBtn.disabled = run.status !== 'playing';
  }

  const nextRealm = parseMap(REALM_IDS[(activeRealmIdx + 1) % REALM_IDS.length]);
  mapBtn.textContent = `Map: ${nextRealm.name === 'SKY PALACE' ? 'Sky Palace' : 'Abyss'} [M]`;
}

function syncHud() {
  realmTitleEl.textContent = map.name;
  realmTagEl.textContent = map.subtitle;
  runLabel.textContent = `RUN ${run.runNumber}`;
  timeLabel.textContent = `${run.elapsed.toFixed(1)}s`;

  const hpPct = (run.player.hp / run.player.maxHp) * 100;
  hpBarFill.style.width = `${hpPct}%`;
  hpBarFill.className = run.player.hp <= 1 ? 'bar-fill hp low' : 'bar-fill hp';
  hpLabel.textContent = `${run.player.hp} / ${run.player.maxHp}`;

  const activeCount = elderMemory.activeCounters.length;
  counterBarFill.style.width = `${(activeCount / METRICS.maxActiveCounters) * 100}%`;
  counterCountEl.textContent = `${activeCount} / ${METRICS.maxActiveCounters}`;

  syncAbilityButtons();

  if (run.player.hasRelic) {
    objectiveBadge.textContent = 'ESCAPE TO YOUR PORTAL';
    objectiveBadge.className = 'objective-pill escape';
  } else if (run.relicHolder === 'rival') {
    objectiveBadge.textContent = 'STOP RIVAL — STEAL IT BACK!';
    objectiveBadge.className = 'objective-pill';
  } else {
    objectiveBadge.textContent = `STEAL THE ${map.relicName.toUpperCase()}`;
    objectiveBadge.className = 'objective-pill';
  }

  elderLineEl.textContent = elderMemory.lastLine
    ? `The Elder: "${elderMemory.lastLine}"`
    : 'The Elder studies your footsteps while the Shadow Thief races for the relic...';

  if (run.status === 'playing' || !modalShown) {
    resultOverlay.hidden = true;
    return;
  }

  resultOverlay.hidden = false;
  if (run.status === 'won') {
    resultTitle.textContent = `${map.relicName.toUpperCase()} STOLEN — ESCAPED`;
    resultTitle.className = 'won';
  } else if (run.loseReason === 'rival') {
    resultTitle.textContent = 'SHADOW THIEF ESCAPED FIRST';
    resultTitle.className = 'lost';
  } else if (run.loseReason === 'tripwire') {
    resultTitle.textContent = 'SNARED BY THE ELDER';
    resultTitle.className = 'lost';
  } else {
    resultTitle.textContent = 'STRUCK DOWN BY SENTINELS';
    resultTitle.className = 'lost';
  }

  modalElderLine.textContent = `"${run.elderLine}"`;

  const s = run.summary;
  const counterText = run.elderCounter
    ? `${run.elderCounter.label} (${run.elderCounter.type === 'tripwire' ? 'Rune Trap' : 'Guard Shift'})`
    : 'No new counter (realm already fortified)';

  modalMeta.innerHTML = `
    <div><strong>Next Run Adaptation:</strong> ${counterText}</div>
    <div><strong>Detected Habit:</strong> ${s.topHabit.replace('_', ' ')}</div>
    <div><strong>Run Summary:</strong> ${run.elapsed.toFixed(1)}s · ${s.uniqueTiles} tiles · Flanks ${s.ventsUsed} · Bridges ${s.shortcutsUsed} · Rail-hug ${Math.round(s.wallHugRatio * 100)}%</div>
  `;
  nextRunBtn.focus();
}

function frame(now) {
  const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
  lastFrameTime = now;
  visualClock += dt;

  if (shakeTrauma > 0) shakeTrauma = Math.max(0, shakeTrauma - dt * 2.4);
  if (damageFlashTimer > 0) damageFlashTimer = Math.max(0, damageFlashTimer - dt);
  if (stealthBurst) {
    stealthBurst.t += dt;
    if (stealthBurst.t >= 0.3) stealthBurst = null;
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const sp = sparks[i];
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.life -= dt;
    if (sp.life <= 0) sparks.splice(i, 1);
  }
  for (let i = floatTexts.length - 1; i >= 0; i--) {
    floatTexts[i].life -= dt;
    if (floatTexts[i].life <= 0) floatTexts.splice(i, 1);
  }

  if (run.status === 'playing') {
    tickRun(run, readInput(), dt, elderMemory);
    timeLabel.textContent = `${run.elapsed.toFixed(1)}s`;
    syncAbilityButtons();

    if (run.damageTick !== lastDamageTick) {
      lastDamageTick = run.damageTick;
      shakeTrauma = Math.min(1, shakeTrauma + 0.72);
      damageFlashTimer = 0.3;
      spawnSparks(run.player.x, run.player.y, '#ff5c57', 12);
      syncHud();
    }
    if (run.eventTick !== lastEventTick && run.lastEvent) {
      lastEventTick = run.eventTick;
      const ev = run.lastEvent;
      const color =
        ev.kind === 'damage'
          ? '#ff7a75'
          : ev.kind === 'alarm'
            ? '#ffd670'
            : ev.kind === 'slow' || ev.kind === 'rival'
              ? '#dca3ff'
              : '#9cf8ff';
      spawnFloatText(ev.x, ev.y, ev.text, color);
    }
    if (
      run.player.hasRelic !== lastHasRelic ||
      run.relicHolder !== lastRelicHolder ||
      run.status !== lastStatus
    ) {
      lastHasRelic = run.player.hasRelic;
      lastRelicHolder = run.relicHolder;
      lastStatus = run.status;
      if (run.player.hasRelic) {
        spawnSparks(run.player.x, run.player.y, '#7cf7ff', 14);
      }
      if (run.status !== 'playing') {
        revealTimer = run.status === 'lost' ? REVEAL_DURATION : 0.45;
        modalShown = false;
        if (run.status === 'lost') shakeTrauma = 1.0;
      }
      syncHud();
    }
  } else if (!modalShown) {
    revealTimer -= dt;
    if (revealTimer <= 0) {
      modalShown = true;
      syncHud();
    }
  }

  // Smooth pure X/Y sliding follow camera centered on player
  const [px, py] = toIso(run.player.x, run.player.y, elevationAt(map, run.player.x, run.player.y));
  const targetCamX = Math.max(0, Math.min(WORLD_W - canvas.width, px - canvas.width / 2));
  const targetCamY = Math.max(0, Math.min(WORLD_H - canvas.height, py - canvas.height / 2));
  const lerp = Math.min(1, dt * 7.5);
  camX += (targetCamX - camX) * lerp;
  camY += (targetCamY - camY) * lerp;

  renderMap();
  requestAnimationFrame(frame);
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }

  if (run.status !== 'playing') {
    if (e.code === 'Enter' || e.code === 'KeyR') {
      e.preventDefault();
      startNextRun();
    }
    return;
  }

  if (e.code === 'KeyR') {
    e.preventDefault();
    startNextRun();
    return;
  }

  if (e.code === 'KeyM') {
    e.preventDefault();
    switchRealm();
    return;
  }

  if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    if (!e.repeat) triggerStealth();
    return;
  }

  if (e.code === 'KeyF' || e.code === 'KeyJ') {
    if (!e.repeat) triggerStrike();
    return;
  }

  if (e.code === 'KeyE' || e.code === 'KeyQ') {
    if (!e.repeat) triggerThunder();
    return;
  }

  heldKeys.add(e.code);
});

window.addEventListener('keyup', (e) => {
  heldKeys.delete(e.code);
});

window.addEventListener('blur', () => {
  heldKeys.clear();
});

nextRunBtn.addEventListener('click', startNextRun);
attackBtn.addEventListener('click', triggerStrike);
thunderBtn.addEventListener('click', triggerThunder);
stealthBtn.addEventListener('click', triggerStealth);
mapBtn.addEventListener('click', switchRealm);
restartBtn.addEventListener('click', startNextRun);
resetElderBtn.addEventListener('click', resetElder);
resetElderModalBtn.addEventListener('click', resetElder);

syncHud();
requestAnimationFrame(frame);
