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
  setRivalStrategy,
  buildRivalStateSnapshot,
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

// Larger, lush 2:1 isometric scale for full-screen hi-bit clarity (matches Design_Revamp.jpeg!)
const ISO_HW = 38;
const ISO_HH = 19;
const WORLD_W = 2160;
const WORLD_H = 1220;
const ORIGIN_X = 980;
const ORIGIN_Y = 210;
const REVEAL_DURATION = 0.85;

function resizeCanvas() {
  canvas.width = Math.max(640, window.innerWidth);
  canvas.height = Math.max(420, window.innerHeight);
  ctx.imageSmoothingEnabled = false;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

function toIso(x, y, z = 0) {
  return [
    ORIGIN_X + (x - y) * ISO_HW,
    ORIGIN_Y + (x + y) * ISO_HH - z,
  ];
}

function tileElevation(map, tx, ty) {
  if (isWall(map, tx, ty)) return 0;
  const ch = tileAt(map, tx, ty);
  if (map.realmId === 'sky_palace') {
    if (ty <= 5 && tx >= 8 && tx <= 14) return 34;
    if (ty <= 4 && (tx <= 3 || tx >= 18)) return 30;
    if (ch === 'V') return 22;
    if (ch === 'S') return 18;
    if (ty >= 7 && ty <= 11) return 16;
    return 4;
  }

  // Abyssal Sanctum multi-tier verticality
  if (ty <= 6 && tx >= 9 && tx <= 14) return 32;
  if (ty <= 5 && (tx <= 8 || tx >= 15)) return 32;
  if (ty === 7 && tx >= 10 && tx <= 12) return 20;
  if (tx <= 4 && ty >= 6 && ty <= 10) return 24;
  if (tx >= 17 && ty >= 8 && ty <= 10) return 24;
  if (ty === 9 && tx >= 5 && tx <= 8) return 15;
  if (ty >= 8 && ty <= 10 && tx >= 9 && tx <= 14) return 8;
  if (ch === 'S' && tx >= 8 && tx <= 9) return ty === 12 ? 15 : 8;
  if (ch === 'S' && ty >= 15) return 6;
  if (tx <= 4 && ty >= 11 && ty <= 13) return 12;
  if (tx >= 14 && ty >= 11 && ty <= 17) return 5;
  return 0;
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
    return Math.max(0, 8 * (1 - t) + Math.sin(t * Math.PI) * 11);
  }
  if (map.realmId === 'abyss' && ty === 7 && tx >= 10 && tx <= 12) {
    return 32 * (1 - fy) + 8 * fy;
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
  c.strokeStyle = '#142028';
  c.lineWidth = 1.2;
  c.stroke();

  c.beginPath();
  c.moveTo(bx, by);
  c.lineTo(rx, ry);
  c.lineTo(rx, rby);
  c.lineTo(bx, bby);
  c.closePath();
  c.fillStyle = rightCol;
  c.fill();
  c.strokeStyle = '#0f1920';
  c.lineWidth = 1.2;
  c.stroke();

  c.beginPath();
  c.moveTo(tx, ty);
  c.lineTo(rx, ry);
  c.lineTo(bx, by);
  c.lineTo(lx, ly);
  c.closePath();
  c.fillStyle = topCol;
  c.fill();
  c.strokeStyle = '#1b2b34';
  c.lineWidth = 1.2;
  c.stroke();

  if (trimCol) {
    c.strokeStyle = trimCol;
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(tx, ty + 3);
    c.lineTo(rx - 7, ry);
    c.lineTo(bx, by - 3);
    c.lineTo(lx + 7, ly);
    c.closePath();
    c.stroke();
  }
}

// Luminous faceted crystal cluster with floor glow bounce
function drawCrystalCluster(c, sx, sy, colorDark, colorMid, colorHi, glowRgb, scale = 1) {
  const glow = c.createRadialGradient(sx, sy - 6 * scale, 2, sx, sy - 6 * scale, 40 * scale);
  glow.addColorStop(0, `rgba(${glowRgb}, 0.48)`);
  glow.addColorStop(1, `rgba(${glowRgb}, 0)`);
  c.fillStyle = glow;
  c.beginPath();
  c.arc(sx, sy - 6 * scale, 40 * scale, 0, Math.PI * 2);
  c.fill();

  const shards = [
    [-11, 2, 7, 17],
    [-4, -2, 9, 25],
    [6, 3, 7, 15],
  ];
  for (const [ox, oy, w, h] of shards) {
    const x = Math.round(sx + ox * scale);
    const y = Math.round(sy + oy * scale - h * scale);
    const sw = Math.round(w * scale);
    const sh = Math.round(h * scale);
    c.fillStyle = '#0d151d';
    c.fillRect(x - 2, y - 2, sw + 4, sh + 4);
    c.fillStyle = colorDark;
    c.fillRect(x, y, sw, sh);
    c.fillStyle = colorMid;
    c.fillRect(x, y, Math.ceil(sw * 0.72), Math.ceil(sh * 0.92));
    c.fillStyle = colorHi;
    c.fillRect(x + 1, y + 1, Math.max(2, Math.floor(sw * 0.38)), Math.floor(sh * 0.62));
  }
}

// Solid carved stone balustrade with plinth, thick top rail, chunky balusters & corner finial posts!
function drawBalustradeEdge(c, ax, ay, bx, by, z, isSky = false, height = 13) {
  const [x0, y0] = toIso(ax, ay, z);
  const [x1, y1] = toIso(bx, by, z);

  // Dark stone base plinth
  c.strokeStyle = isSky ? '#9e885b' : '#141f27';
  c.lineWidth = 4.5;
  c.beginPath();
  c.moveTo(x0, y0 - 1);
  c.lineTo(x1, y1 - 1);
  c.stroke();

  // Rhythmic carved balusters
  for (const t of [0.22, 0.41, 0.59, 0.78]) {
    const px = x0 + (x1 - x0) * t;
    const py = y0 + (y1 - y0) * t;
    c.strokeStyle = isSky ? '#a99775' : '#1a2831';
    c.lineWidth = 4.5;
    c.beginPath();
    c.moveTo(px, py - 1);
    c.lineTo(px, py - height);
    c.stroke();

    c.strokeStyle = isSky ? '#efe6cf' : '#657c88';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(px, py - 2);
    c.lineTo(px, py - height + 1);
    c.stroke();
  }

  // Thick carved stone top rail (dark ink outline + lit cap)
  c.strokeStyle = isSky ? '#7a643b' : '#121c24';
  c.lineWidth = 6.5;
  c.beginPath();
  c.moveTo(x0, y0 - height);
  c.lineTo(x1, y1 - height);
  c.stroke();

  c.strokeStyle = isSky ? '#f5ecd4' : '#7f99a6';
  c.lineWidth = 3.2;
  c.beginPath();
  c.moveTo(x0, y0 - height - 0.5);
  c.lineTo(x1, y1 - height - 0.5);
  c.stroke();

  // Corner newel post with carved stone ball finial at start endpoint
  c.fillStyle = isSky ? '#7a643b' : '#121c24';
  c.fillRect(Math.round(x0 - 4), Math.round(y0 - height - 4), 8, height + 5);
  c.fillStyle = isSky ? '#efe6cf' : '#6f8794';
  c.fillRect(Math.round(x0 - 3), Math.round(y0 - height - 3), 6, height + 2);
  c.fillStyle = isSky ? '#fff9e6' : '#95b1bf';
  c.fillRect(Math.round(x0 - 2), Math.round(y0 - height - 5), 4, 3);
}

// Continuous linked forged-iron fortress chain (interlocking links, anchored cleanly!)
function drawLinkedChain(c, x0, y0, x1, y1, sag = 16) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const links = Math.max(8, Math.round(dist / 12));
  const pts = [];
  for (let i = 0; i <= links; i++) {
    const t = i / links;
    pts.push([
      x0 + (x1 - x0) * t,
      y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag,
    ]);
  }

  // Dark continuous iron shadow core
  c.strokeStyle = '#0c141a';
  c.lineWidth = 7;
  c.lineCap = 'round';
  c.beginPath();
  pts.forEach(([px, py], i) => (i === 0 ? c.moveTo(px, py) : c.lineTo(px, py)));
  c.stroke();

  // Interlocking forged metal rings
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const ang = Math.atan2(by - ay, bx - ax);

    c.save();
    c.translate(mx, my);
    c.rotate(ang);
    c.strokeStyle = i % 2 === 0 ? '#687f8c' : '#4a5f6b';
    c.lineWidth = 2.4;
    c.beginPath();
    c.ellipse(0, 0, 5.5, 3, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
}

// Realistic cliff-backed cascading cavern waterfall (rock cliff + foamy fall + rising mist pool!)
function drawCliffWaterfall(c, x, y, w, h) {
  // Rugged rock cliff framing behind & beside the waterfall
  c.fillStyle = '#152732';
  c.beginPath();
  c.moveTo(x - 42, y - 34);
  c.lineTo(x + w + 46, y - 28);
  c.lineTo(x + w + 64, y + h + 30);
  c.lineTo(x - 56, y + h + 30);
  c.closePath();
  c.fill();

  // Lit rock cliff facet ridges
  c.fillStyle = '#203947';
  c.beginPath();
  c.moveTo(x - 36, y - 24);
  c.lineTo(x - 2, y - 16);
  c.lineTo(x - 8, y + h * 0.78);
  c.lineTo(x - 44, y + h * 0.85);
  c.closePath();
  c.fill();

  c.beginPath();
  c.moveTo(x + w + 2, y - 14);
  c.lineTo(x + w + 38, y - 22);
  c.lineTo(x + w + 46, y + h * 0.82);
  c.lineTo(x + w + 8, y + h * 0.76);
  c.closePath();
  c.fill();

  // Recessed wet rock channel
  c.fillStyle = '#12303c';
  c.fillRect(x - 2, y - 6, w + 4, h);

  // Cascading turquoise water curtain
  const grad = c.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, 'rgba(170, 244, 248, 0.78)');
  grad.addColorStop(0.25, 'rgba(110, 210, 224, 0.58)');
  grad.addColorStop(0.75, 'rgba(72, 165, 188, 0.34)');
  grad.addColorStop(1, 'rgba(72, 165, 188, 0)');
  c.fillStyle = grad;
  c.fillRect(x, y, w, h);

  // Crisp bright white foam streaks & top crest
  c.fillStyle = 'rgba(232, 255, 255, 0.72)';
  c.fillRect(x - 1, y - 3, w + 2, 7);
  c.fillStyle = 'rgba(218, 252, 255, 0.48)';
  c.fillRect(x + 5, y + 4, 5, h * 0.7);
  c.fillRect(x + Math.floor(w * 0.45), y + 2, 6, h * 0.78);
  c.fillRect(x + w - 10, y + 8, 4, h * 0.62);

  // Billowing mist clouds at waterfall plunge pool
  for (const [ox, oy, rad] of [
    [0, h * 0.74, w * 0.95],
    [w * 0.5, h * 0.8, w * 1.15],
    [w, h * 0.75, w * 0.9],
  ]) {
    const mist = c.createRadialGradient(x + ox, y + oy, 4, x + ox, y + oy, rad);
    mist.addColorStop(0, 'rgba(176, 238, 245, 0.32)');
    mist.addColorStop(1, 'rgba(120, 200, 215, 0)');
    c.fillStyle = mist;
    c.beginPath();
    c.arc(x + ox, y + oy, rad, 0, Math.PI * 2);
    c.fill();
  }
}

// Golden-Roofed Celestial Chinese Pavilion for Sky Palace
function drawSkyPavilion(c, tx, ty, z, scale = 1) {
  const [cx, cy] = toIso(tx + 0.5, ty + 0.5, z);
  const s = scale;
  c.save();
  c.fillStyle = '#d4c9b2';
  c.fillRect(Math.round(cx - 32 * s), Math.round(cy - 9 * s), Math.round(64 * s), Math.round(12 * s));
  c.fillStyle = '#f2ecdc';
  c.fillRect(Math.round(cx - 28 * s), Math.round(cy - 14 * s), Math.round(56 * s), Math.round(7 * s));

  c.fillStyle = '#eae1cc';
  c.fillRect(Math.round(cx - 21 * s), Math.round(cy - 40 * s), Math.round(42 * s), Math.round(27 * s));
  c.fillStyle = '#9c362c';
  for (const ox of [-23, -9, 9, 20]) {
    c.fillRect(Math.round(cx + ox * s), Math.round(cy - 41 * s), Math.round(4.5 * s), Math.round(29 * s));
  }
  c.fillStyle = '#3d2817';
  c.fillRect(Math.round(cx - 7 * s), Math.round(cy - 30 * s), Math.round(14 * s), Math.round(17 * s));

  const drawGoldRoof = (yOff, halfW, h) => {
    c.beginPath();
    c.moveTo(cx - (halfW + 11) * s, cy + (yOff + 3) * s);
    c.quadraticCurveTo(cx, cy + (yOff + 8) * s, cx + (halfW + 11) * s, cy + (yOff + 3) * s);
    c.lineTo(cx + halfW * s, cy + (yOff - h) * s);
    c.lineTo(cx - halfW * s, cy + (yOff - h) * s);
    c.closePath();
    c.fillStyle = '#dda02c';
    c.fill();
    c.strokeStyle = '#6b4712';
    c.lineWidth = 1.8;
    c.stroke();

    c.fillStyle = '#fce38a';
    c.fillRect(Math.round(cx - (halfW - 3) * s), Math.round(cy + (yOff - h + 1) * s), Math.round((halfW - 3) * 2 * s), Math.round(3.5 * s));
  };
  drawGoldRoof(-42, 27, 14);
  drawGoldRoof(-56, 18, 12);

  c.fillStyle = '#fff2b2';
  c.fillRect(Math.round(cx - 2.5 * s), Math.round(cy - 76 * s), Math.round(5 * s), Math.round(8 * s));
  c.restore();
}

function drawPixelCloud(c, x, y, scale = 1) {
  const s = scale;
  c.fillStyle = '#d3e5e2';
  c.fillRect(Math.round(x - 28 * s), Math.round(y + 3 * s), Math.round(56 * s), Math.round(14 * s));
  c.fillStyle = '#f6fbf9';
  c.fillRect(Math.round(x - 23 * s), Math.round(y - 7 * s), Math.round(46 * s), Math.round(16 * s));
  c.fillRect(Math.round(x - 12 * s), Math.round(y - 14 * s), Math.round(26 * s), Math.round(11 * s));
}

// Bake full-world terrain + rocky cliffs + waterfalls + carved stone platforms ONCE per realm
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
    const bg = bctx.createLinearGradient(0, 0, 0, WORLD_H);
    bg.addColorStop(0, '#59a8ad');
    bg.addColorStop(0.45, '#84c7c2');
    bg.addColorStop(0.8, '#bee2da');
    bg.addColorStop(1, '#e8f5ef');
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, WORLD_W, WORLD_H);

    const sun = bctx.createRadialGradient(1480, 150, 14, 1480, 150, 220);
    sun.addColorStop(0, 'rgba(255, 250, 224, 0.58)');
    sun.addColorStop(1, 'rgba(255, 250, 224, 0)');
    bctx.fillStyle = sun;
    bctx.beginPath();
    bctx.arc(1480, 150, 220, 0, Math.PI * 2);
    bctx.fill();

    const peaks = [
      [340, 520, 220, 260],
      [760, 410, 190, 230],
      [1420, 400, 220, 260],
      [1780, 540, 240, 280],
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

    const clouds = [
      [380, 440, 1.5], [640, 270, 1.2], [1340, 280, 1.4], [1640, 470, 1.6],
      [300, 780, 1.8], [1680, 820, 1.7], [1040, 1020, 1.9], [700, 940, 1.5],
      [1400, 950, 1.6], [920, 175, 1.3],
    ];
    for (const [cx, cy, s] of clouds) drawPixelCloud(bctx, cx, cy, s);
  } else {
    // Rich Sculpted Abyssal Cavern Backdrop (layered rocky cliffs, stalactites, crystal veins & waterfalls!)
    const bg = bctx.createLinearGradient(0, 0, 0, WORLD_H);
    bg.addColorStop(0, '#09151e');
    bg.addColorStop(0.38, '#142d3a');
    bg.addColorStop(0.75, '#0f232e');
    bg.addColorStop(1, '#071118');
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Sculpted layered cavern rock walls framing the entire abyss perimeter (eliminates empty dark void!)
    const drawRockWall = (pts, fill, hiFill) => {
      bctx.fillStyle = fill;
      bctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? bctx.moveTo(x, y) : bctx.lineTo(x, y)));
      bctx.closePath();
      bctx.fill();
      bctx.strokeStyle = '#0c1820';
      bctx.lineWidth = 2;
      bctx.stroke();

      // Subtle rim-lit stone facet along upper ridge
      if (hiFill && pts.length >= 3) {
        bctx.strokeStyle = hiFill;
        bctx.lineWidth = 2;
        bctx.beginPath();
        bctx.moveTo(pts[0][0], pts[0][1] + 2);
        bctx.lineTo(pts[1][0], pts[1][1] + 2);
        bctx.lineTo(pts[2][0], pts[2][1] + 2);
        bctx.stroke();
      }
    };

    // Left cavern cliff massif & terraced stone ledges
    drawRockWall(
      [[0, 0], [520, 0], [440, 260], [340, 440], [260, 660], [180, 860], [320, 1080], [0, WORLD_H]],
      '#132732',
      '#284959',
    );
    drawRockWall(
      [[0, 220], [280, 320], [240, 560], [140, 760], [220, 990], [0, WORLD_H]],
      '#1b3442',
      '#355c6e',
    );
    // Lower-left rugged rock crags anchoring the left cliff chains!
    drawRockWall(
      [[190, 840], [360, 770], [490, 870], [460, 1080], [170, 1120]],
      '#172e3a',
      '#34596b',
    );
    drawRockWall(
      [[380, 920], [520, 860], [640, 960], [600, 1180], [340, 1180]],
      '#12242e',
      '#294a59',
    );

    // Upper cavern roof cliff & hanging rocky stalactites
    drawRockWall(
      [[380, 0], [1780, 0], [1680, 250], [1340, 190], [1020, 235], [700, 185], [460, 255]],
      '#162c38',
      '#2e5161',
    );
    const stalactites = [
      [480, 140, 34, 90], [610, 120, 28, 76], [820, 145, 36, 95], [1080, 130, 30, 82],
      [1260, 140, 40, 102], [1490, 135, 32, 85], [1640, 150, 38, 96],
    ];
    for (const [sx, sy, sw, sh] of stalactites) {
      drawRockWall(
        [[sx - sw, 0], [sx + sw, 0], [sx + sw * 0.4, sy], [sx, sy + sh], [sx - sw * 0.45, sy]],
        '#1b3340',
        '#325869',
      );
    }

    // Right cavern cliff massif & jagged lower-right chasm spires
    drawRockWall(
      [[1640, 0], [WORLD_W, 0], [WORLD_W, WORLD_H], [1480, WORLD_H], [1560, 890], [1710, 620], [1620, 340]],
      '#142834',
      '#2b4c5c',
    );
    drawRockWall(
      [[1740, 460], [WORLD_W, 380], [WORLD_W, WORLD_H], [1580, WORLD_H], [1660, 760]],
      '#1b3442',
      '#355c6e',
    );

    // Pale jade spirit moon + distant cliffside pagoda peeking through cavern cleft
    const moon = bctx.createRadialGradient(1480, 150, 12, 1480, 150, 170);
    moon.addColorStop(0, 'rgba(220, 250, 242, 0.25)');
    moon.addColorStop(1, 'rgba(116, 206, 204, 0)');
    bctx.fillStyle = moon;
    bctx.beginPath();
    bctx.arc(1480, 150, 170, 0, Math.PI * 2);
    bctx.fill();

    // Dramatic Cliff-Backed Cascading Waterfalls
    const [wf1x, wf1y] = toIso(1.2, 11.2, 10);
    drawCliffWaterfall(bctx, wf1x - 16, wf1y - 40, 46, 260);
    const [wf2x, wf2y] = toIso(6.2, 6.2, 16);
    drawCliffWaterfall(bctx, wf2x - 18, wf2y - 30, 42, 240);
    const [wf3x, wf3y] = toIso(15.2, 6.5, 16);
    drawCliffWaterfall(bctx, wf3x - 16, wf3y - 30, 42, 240);
    const [wf4x, wf4y] = toIso(18.5, 14.5, 0);
    drawCliffWaterfall(bctx, wf4x + 10, wf4y - 20, 52, 270);

    // Abyssal rising ground mist band across bottom chasm
    const abyssMist = bctx.createLinearGradient(0, WORLD_H - 320, 0, WORLD_H);
    abyssMist.addColorStop(0, 'rgba(85, 160, 178, 0)');
    abyssMist.addColorStop(0.55, 'rgba(85, 160, 178, 0.2)');
    abyssMist.addColorStop(1, 'rgba(30, 68, 82, 0.48)');
    bctx.fillStyle = abyssMist;
    bctx.fillRect(0, WORLD_H - 320, WORLD_W, 320);

    // Luminous cavern crystals & embedded crystal veins on rock cliffs (matches Design_Revamp!)
    const [clx, cly] = toIso(2.0, 2.2, 34);
    drawCrystalCluster(bctx, clx - 18, cly + 12, '#401d66', '#b05cff', '#f4dcff', '186, 104, 255', 1.2);
    const [crx, cry] = toIso(4.5, 1.4, 34);
    drawCrystalCluster(bctx, crx + 8, cry + 12, '#144c63', '#4ee0f7', '#e0fdff', '96, 232, 255', 1.15);
    const [erx, ery] = toIso(19.3, 2.2, 34);
    drawCrystalCluster(bctx, erx + 12, ery + 12, '#401d66', '#b05cff', '#f4dcff', '186, 104, 255', 1.15);
    // Flanking cavern ledge crystals in lower-left, upper-left & right cliffs
    drawCrystalCluster(bctx, 310, 815, '#144c63', '#4ee0f7', '#e0fdff', '96, 232, 255', 1.05);
    drawCrystalCluster(bctx, 215, 595, '#401d66', '#b05cff', '#f4dcff', '186, 104, 255', 0.85);
    drawCrystalCluster(bctx, 1140, 180, '#144c63', '#4ee0f7', '#e0fdff', '96, 232, 255', 0.8);
    drawCrystalCluster(bctx, 1715, 420, '#401d66', '#b05cff', '#f4dcff', '186, 104, 255', 0.95);
  }

  // Draw all floating platforms with brick masonry, meander cornice & rocky cliff crags underneath!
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
      const slabH = isBridge ? 14 : isSky ? 26 : 34;
      const zBottom = z - slabH;

      const southVoid = isWall(map, x, y + 1) || tileElevation(map, x, y + 1) < z;
      const eastVoid = isWall(map, x + 1, y) || tileElevation(map, x + 1, y) < z;

      const [tx, ty] = toIso(x, y, z);
      const [rx, ry] = toIso(x + 1, y, z);
      const [bx, by] = toIso(x + 1, y + 1, z);
      const [lx, ly] = toIso(x, y + 1, z);

      // Rugged rocky cliff crag jutting beneath Abyssal floating outer platforms
      if (!isSky && !isBridge && (southVoid || eastVoid) && (x + y) % 2 === 0) {
        const [, bby] = toIso(x + 1, y + 1, zBottom);
        const [, lby] = toIso(x, y + 1, zBottom);
        const [, rby] = toIso(x + 1, y, zBottom);
        bctx.fillStyle = '#14232c';
        bctx.beginPath();
        bctx.moveTo(lx + 4, lby - 2);
        bctx.lineTo(bx, bby + 22);
        bctx.lineTo(rx - 4, rby - 2);
        bctx.lineTo(bx, bby - 4);
        bctx.closePath();
        bctx.fill();
      }

      // Left-front extruded carved stone masonry face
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
            ? '#704528'
            : isFlank
              ? '#3d876d'
              : '#bdc8d1'
          : isBridge
            ? '#526873'
            : '#364b57';
        bctx.fill();
        bctx.strokeStyle = isSky ? 'rgba(65, 88, 102, 0.55)' : '#121c24';
        bctx.lineWidth = 1.2;
        bctx.stroke();

        // Ornate carved stone cornice + Chinese meander (回) frieze + brick courses!
        bctx.strokeStyle = isSky ? '#e3cb91' : '#6a8594';
        bctx.lineWidth = 1.6;
        bctx.beginPath();
        bctx.moveTo(lx + 1, ly + 5);
        bctx.lineTo(bx - 1, by + 5);
        bctx.stroke();

        if (!isSky && !isBridge && slabH >= 24) {
          // Carved stone meander scroll motifs along the cornice frieze
          bctx.strokeStyle = '#536c7a';
          bctx.lineWidth = 1.2;
          for (const t of [0.22, 0.52, 0.8]) {
            const fx = lx + (bx - lx) * t;
            const fy = ly + (by - ly) * t + 9;
            bctx.strokeRect(Math.round(fx - 3), Math.round(fy - 2), 6, 4);
          }
          // Stone block courses underneath
          bctx.strokeStyle = 'rgba(14, 24, 32, 0.6)';
          bctx.lineWidth = 1.1;
          bctx.beginPath();
          bctx.moveTo(lx + 1, ly + 15);
          bctx.lineTo(bx - 1, by + 15);
          bctx.moveTo(lx + 1, ly + 25);
          bctx.lineTo(bx - 1, by + 25);
          const mx = (lx + bx) * 0.5;
          const my = (ly + by) * 0.5;
          bctx.moveTo(mx, my + 15);
          bctx.lineTo(mx, my + 25);
          bctx.stroke();
        }
      }

      // Right-front extruded carved stone masonry face (deeper shadow)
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
            ? '#54321c'
            : isFlank
              ? '#2c6652'
              : '#94a4b0'
          : isBridge
            ? '#3b4f59'
            : '#22323c';
        bctx.fill();
        bctx.strokeStyle = isSky ? 'rgba(55, 76, 88, 0.55)' : '#0d161d';
        bctx.lineWidth = 1.2;
        bctx.stroke();

        bctx.strokeStyle = isSky ? '#c7af77' : '#435866';
        bctx.lineWidth = 1.4;
        bctx.beginPath();
        bctx.moveTo(bx + 1, by + 5);
        bctx.lineTo(rx - 1, ry + 5);
        bctx.stroke();
      }

      // Warm-slate / marble temple flagstones (matches Design_Revamp's rich stone tone!)
      let fill;
      let stroke;
      if (isSky) {
        if (isFlank) {
          fill = (x + y) % 2 === 0 ? '#57b090' : '#4fa384';
          stroke = '#cbf5e2';
        } else if (isBridge) {
          fill = '#99643a';
          stroke = '#59371d';
        } else {
          fill = (x + y) % 2 === 0 ? '#f3eddd' : '#e9e2cf';
          stroke = '#c7b897';
        }
      } else {
        if (isFlank) {
          fill = (x + y) % 2 === 0 ? '#4d6873' : '#455f6a';
          stroke = '#2b404a';
        } else if (isBridge) {
          fill = (x + y) % 2 === 0 ? '#74878f' : '#6c7f87';
          stroke = '#3c4e57';
        } else {
          // Warm weathered slate-stone flagstones matching Design_Revamp.jpeg!
          fill = (x + y) % 2 === 0 ? '#687c82' : '#5f737a';
          stroke = '#3a4c54';
        }
      }

      drawIsoDiamond(bctx, x, y, z, fill, stroke, 1.1);

      // Subtle inner tile highlight, weathered cracks & subtle moss flecks
      bctx.strokeStyle = isSky ? 'rgba(255, 255, 255, 0.4)' : 'rgba(196, 214, 214, 0.3)';
      bctx.lineWidth = 1;
      bctx.beginPath();
      bctx.moveTo(lx + 4, ly);
      bctx.lineTo(tx, ty + 1.5);
      bctx.lineTo(rx - 4, ry);
      bctx.stroke();

      if (!isSky && !isBridge && !stairs && (x * 7 + y * 13) % 5 === 0) {
        // Subtle weathered stone crack + tiny emerald moss tuft
        const [cx, cy] = toIso(x + 0.5, y + 0.5, z);
        bctx.strokeStyle = 'rgba(24, 36, 44, 0.45)';
        bctx.lineWidth = 1;
        bctx.beginPath();
        bctx.moveTo(cx - 8, cy - 2);
        bctx.lineTo(cx - 2, cy + 1);
        bctx.lineTo(cx + 5, cy - 1);
        bctx.stroke();
        bctx.fillStyle = 'rgba(72, 148, 126, 0.42)';
        bctx.fillRect(Math.round(cx - 12), Math.round(cy + 2), 4, 2);
      }

      if (isSky && isFlank) {
        const [cx, cy] = toIso(x + 0.5, y + 0.5, z);
        bctx.strokeStyle = 'rgba(224, 255, 242, 0.72)';
        bctx.lineWidth = 1.4;
        bctx.beginPath();
        bctx.ellipse(cx, cy, 14, 7, 0, 0, Math.PI * 2);
        bctx.stroke();
      }

      if (isSky && isBridge) {
        bctx.strokeStyle = '#6e4524';
        bctx.lineWidth = 1.6;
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

      if (stairs) {
        bctx.strokeStyle = '#283842';
        bctx.lineWidth = 1.8;
        const alongX = y === 9;
        for (const f of [0.22, 0.48, 0.74]) {
          const [sx0, sy0] = alongX ? toIso(x + f, y + 0.06, z) : toIso(x + 0.06, y + f, z);
          const [sx1, sy1] = alongX ? toIso(x + f, y + 0.94, z) : toIso(x + 0.94, y + f, z);
          bctx.beginPath();
          bctx.moveTo(sx0, sy0);
          bctx.lineTo(sx1, sy1);
          bctx.stroke();
        }
      }

      // Luminous blue-cyan tactical grid tiles around Player Spawn P (matches Design_Revamp!)
      const [px0, py0] = map.start;
      if (Math.abs(x - px0) + Math.abs(y - py0) <= 2 && Math.abs(x - px0) <= 1 && Math.abs(y - py0) <= 1) {
        drawIsoDiamond(bctx, x, y, z + 0.5, 'rgba(92, 218, 248, 0.28)', '#8cf5ff', 1.8);
      }
      const [rx0, ry0] = map.rivalStart;
      if (Math.abs(x - rx0) + Math.abs(y - ry0) <= 1) {
        drawIsoDiamond(bctx, x, y, z + 0.5, 'rgba(176, 102, 255, 0.25)', '#d49eff', 1.8);
      }

      // Back carved stone balustrades with corner finial posts
      if (!stairs && !isFlank && !isBridge) {
        if (isWall(map, x - 1, y)) drawBalustradeEdge(bctx, x, y, x, y + 1, z, isSky, 13);
        if (isWall(map, x, y - 1)) drawBalustradeEdge(bctx, x, y, x + 1, y, z, isSky, 13);
      }
    }
  }

  // Realm-specific landmarks & linked iron chains
  if (isSky) {
    drawSkyPavilion(bctx, 11, 1, 34, 1.25);
    drawSkyPavilion(bctx, 4, 15, 4, 0.92);
    drawSkyPavilion(bctx, 18, 15, 4, 0.92);
    drawSkyPavilion(bctx, 3, 7, 16, 0.8);
    drawSkyPavilion(bctx, 19, 7, 16, 0.8);
  } else {
    // Curved dark stone bridge arch underneath the Center Arched Bridge (x=8..9, y=11..13)
    const [a0x, a0y] = toIso(10, 11, -2);
    const [a1x, a1y] = toIso(10, 14, -2);
    const [midX, midY] = toIso(10, 12.5, 4);
    bctx.strokeStyle = '#3f5460';
    bctx.lineWidth = 9;
    bctx.beginPath();
    bctx.moveTo(a0x, a0y + 6);
    bctx.quadraticCurveTo(midX + 8, midY - 14, a1x, a1y + 8);
    bctx.stroke();
    bctx.strokeStyle = '#142028';
    bctx.lineWidth = 2;
    bctx.stroke();

    // Iconic foreground chain-suspended floating stone island + rock-anchored chains (NO chains ending in air!)
    {
      // Foreground-left rock-anchored chain (anchored firmly into the sculpted lower-left cliff crag!)
      const [c1x, c1y] = toIso(6.5, 18.2, -16);
      drawLinkedChain(bctx, c1x, c1y, 445, 895, 16);

      // Upper-left terrace chain anchored into left cavern rock massif!
      const [c3x, c3y] = toIso(2.0, 9.2, 6);
      drawLinkedChain(bctx, c3x, c3y, 240, 625, 18);

      // Scenic Chain-Suspended Floating Stone Island in the bottom-right chasm (directly from Design_Revamp!)
      const [fTopX, fTopY] = toIso(13.2, 18.2, -20);
      const [fRightX, fRightY] = toIso(15.2, 18.2, -20);
      const [fLeftX, fLeftY] = toIso(13.2, 20.2, -20);
      const [fBotX, fBotY] = toIso(15.2, 20.2, -20);
      const [anc1x, anc1y] = toIso(9.2, 17.5, -14);
      const [anc2x, anc2y] = toIso(15.5, 16.8, -10);

      drawLinkedChain(bctx, anc1x, anc1y, fLeftX + 12, fLeftY - 4, 14);
      drawLinkedChain(bctx, anc2x, anc2y, fRightX - 8, fRightY - 4, 14);
      drawLinkedChain(bctx, fBotX, fBotY + 12, 1610, 1080, 10);
      drawLinkedChain(bctx, fLeftX + 16, fLeftY + 14, 590, 1090, 12);

      // Floating 2x2 carved stone island with craggy rock underside
      drawIsoPrism(bctx, 13.2, 18.2, -46, 24, '#687c82', '#364b57', '#22323c', '#8ea8b5', 2.0);
      const [c4x, c4y] = toIso(19.6, 12.2, -8);
      drawLinkedChain(bctx, c4x, c4y, 1735, 650, 16);
    }

    // Sculpted Twin Dragon Stone Pillars, Iron-Bound Chest, Red Pouch & Celadon Vases (matches Design_Revamp!)
    const drawDragonColumn = (gx, gy, z) => {
      const [px, py] = toIso(gx, gy, z);
      bctx.fillStyle = '#121d24';
      bctx.fillRect(Math.round(px - 11), Math.round(py - 64), 22, 64);
      bctx.fillStyle = '#5f7782';
      bctx.fillRect(Math.round(px - 9), Math.round(py - 62), 18, 60);
      bctx.fillStyle = '#7e99a6';
      bctx.fillRect(Math.round(px - 9), Math.round(py - 62), 6, 58);
      // Carved dragon spiral bands
      bctx.fillStyle = '#3b4f59';
      for (let sy = -52; sy <= -14; sy += 11) {
        bctx.fillRect(Math.round(px - 8), Math.round(py + sy), 16, 3);
      }
      // Ornate capital & plinth
      bctx.fillStyle = '#121d24';
      bctx.fillRect(Math.round(px - 14), Math.round(py - 68), 28, 7);
      bctx.fillRect(Math.round(px - 13), Math.round(py - 6), 26, 7);
      bctx.fillStyle = '#8aa6b3';
      bctx.fillRect(Math.round(px - 12), Math.round(py - 66), 24, 4);
      bctx.fillRect(Math.round(px - 11), Math.round(py - 4), 22, 4);
    };
    drawDragonColumn(3.3, 14.2, 0);
    drawDragonColumn(5.3, 14.2, 0);

    // Chunky Wooden Treasure Chest, Red Silk Pouch & Celadon Jade Vases between pillars
    const [cx, cy] = toIso(4.3, 14.3, 0);
    bctx.fillStyle = '#1d120b';
    bctx.fillRect(Math.round(cx - 14), Math.round(cy - 18), 28, 19);
    bctx.fillStyle = '#8f592c';
    bctx.fillRect(Math.round(cx - 12), Math.round(cy - 16), 24, 15);
    bctx.fillStyle = '#b0723a';
    bctx.fillRect(Math.round(cx - 12), Math.round(cy - 16), 24, 6);
    bctx.fillStyle = '#e0b85c';
    bctx.fillRect(Math.round(cx - 12), Math.round(cy - 10), 24, 3);
    bctx.fillRect(Math.round(cx - 3), Math.round(cy - 11), 6, 6);

    // Red drawstring gold pouch
    bctx.fillStyle = '#290d0d';
    bctx.beginPath();
    bctx.arc(cx - 21, cy - 4, 8, 0, Math.PI * 2);
    bctx.fill();
    bctx.fillStyle = '#c93832';
    bctx.beginPath();
    bctx.arc(cx - 21, cy - 4, 6.5, 0, Math.PI * 2);
    bctx.fill();
    bctx.fillStyle = '#f2c864';
    bctx.fillRect(Math.round(cx - 24), Math.round(cy - 11), 6, 2);

    // Celadon jade ceramic vases
    bctx.fillStyle = '#162829';
    bctx.fillRect(Math.round(cx + 16), Math.round(cy - 21), 11, 20);
    bctx.fillStyle = '#8ec2b4';
    bctx.fillRect(Math.round(cx + 18), Math.round(cy - 19), 7, 16);
    bctx.fillStyle = '#c5ebe0';
    bctx.fillRect(Math.round(cx + 18), Math.round(cy - 18), 3, 12);

    bctx.fillStyle = '#162829';
    bctx.fillRect(Math.round(cx + 28), Math.round(cy - 14), 9, 13);
    bctx.fillStyle = '#7eb5a7';
    bctx.fillRect(Math.round(cx + 29), Math.round(cy - 12), 7, 10);

    // Purple Crystal Shrine on Sanctum NW corner
    drawIsoPrism(bctx, 9.1, 1.1, 32, 7, '#6b828e', '#3d525e', '#263640', '#96b2bf', 0.85);
    const [vcx, vcy] = toIso(9.5, 1.5, 40);
    drawCrystalCluster(bctx, vcx, vcy, '#401d66', '#b862ff', '#f5deff', '186, 104, 255', 0.95);
  }

  worldCache.set(map.realmId, c);
  return c;
}

// Per-realm Elder memory persisted in localStorage so Home "Continue" / "New game" work cleanly
const SAVE_KEY = 'srh_save_v1';
const isNewGame = new URLSearchParams(location.search).get('new') === '1';
if (isNewGame) {
  try { localStorage.removeItem(SAVE_KEY); } catch {}
  history.replaceState(null, '', 'play.html');
}

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.elderByRealm) return parsed;
  } catch {}
  return null;
}

function persistSave() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ activeRealmIdx, elderByRealm }));
  } catch {}
}

const saved = loadSave();
let activeRealmIdx = saved ? Math.min(saved.activeRealmIdx ?? 0, REALM_IDS.length - 1) : 0;
let map = parseMap(REALM_IDS[activeRealmIdx]);
const elderByRealm = {
  abyss: saved?.elderByRealm?.abyss ?? createElderMemory(),
  sky_palace: saved?.elderByRealm?.sky_palace ?? createElderMemory(),
};
let elderMemory = elderByRealm[map.realmId];
let run = createRun(map, elderMemory);
persistSave();

// Smooth sliding follow camera (pure X/Y translation — NEVER rotates or zooms!)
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
let rivalSpeech = { text: 'The relic is mine first.', timer: 4.5 };
let rivalAiInFlight = false;
let rivalAiTimer = 0.6;
let rivalApiAvailable = true;
const sparks = [];
const floatTexts = [];

// Non-blocking call to server-side /api/rival-ai (uses .env LLM keys safely off-client)
async function pollRivalAI(triggerReason) {
  if (!rivalApiAvailable || rivalAiInFlight || run.status !== 'playing' || !run.rival.alive) return;
  rivalAiInFlight = true;
  const activeRun = run;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch('/api/rival-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...buildRivalStateSnapshot(activeRun), trigger: triggerReason }),
      signal: controller.signal,
    });
    if (res.status === 404 || res.status === 405 || res.status === 501) {
      // Running under a static-only server (e.g. python http.server) — fall back silently
      rivalApiAvailable = false;
      return;
    }
    if (!res.ok) return;
    const data = await res.json();
    if (activeRun !== run || run.status !== 'playing') return;
    if (data?.plan) {
      setRivalStrategy(run, data.plan, data.provider || 'llm');
      if (data.plan.taunt) {
        rivalSpeech = { text: data.plan.taunt, timer: 4.2 };
      }
    }
  } catch {
    // Network / timeout error: local 60fps AI keeps running seamlessly
  } finally {
    clearTimeout(timeoutId);
    rivalAiInFlight = false;
  }
}

const ambientMotes = Array.from({ length: 28 }, (_, i) => ({
  x: (i * 83) % WORLD_W,
  y: (i * 47) % WORLD_H,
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
    z: elevationAt(map, x, y) + 42,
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
  rivalSpeech = { text: `The ${map.relicName.toLowerCase()} is mine first.`, timer: 4.5 };
  rivalAiTimer = 0.5;
  sparks.length = 0;
  floatTexts.length = 0;
  heldKeys.clear();
  resultOverlay.hidden = true;
  snapCameraToPlayer();
  syncHud();
  pollRivalAI('run_start');
}

function switchRealm() {
  activeRealmIdx = (activeRealmIdx + 1) % REALM_IDS.length;
  map = parseMap(REALM_IDS[activeRealmIdx]);
  elderMemory = elderByRealm[map.realmId];
  persistSave();
  startNextRun();
}

function resetElder() {
  elderByRealm[map.realmId] = createElderMemory();
  elderMemory = elderByRealm[map.realmId];
  persistSave();
  startNextRun();
}

function drawBrazier(tx, ty) {
  const z = tileElevation(map, tx, ty);
  const [cx, cy] = toIso(tx + 0.5, ty + 0.5, z + 6);
  const flick = Math.sin(visualClock * 9 + tx * 2.1 + ty);
  const isSky = map.realmId === 'sky_palace';

  ctx.fillStyle = '#121d24';
  ctx.fillRect(Math.round(cx - 8), Math.round(cy - 10), 16, 14);
  ctx.fillStyle = isSky ? '#a8843b' : '#4a606b';
  ctx.fillRect(Math.round(cx - 6), Math.round(cy - 9), 12, 12);
  ctx.fillStyle = isSky ? '#f5d273' : '#738e9c';
  ctx.fillRect(Math.round(cx - 9), Math.round(cy - 12), 18, 4);

  const glowR = 42 + flick * 4;
  const grad = ctx.createRadialGradient(cx, cy - 18, 2, cx, cy - 18, glowR);
  grad.addColorStop(0, isSky ? 'rgba(255, 224, 128, 0.58)' : 'rgba(130, 255, 220, 0.58)');
  grad.addColorStop(0.5, isSky ? 'rgba(255, 196, 82, 0.16)' : 'rgba(64, 214, 172, 0.2)');
  grad.addColorStop(1, isSky ? 'rgba(255, 196, 82, 0)' : 'rgba(64, 214, 172, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy - 18, glowR, 0, Math.PI * 2);
  ctx.fill();

  const fy = Math.round(cy - 25 - flick * 2);
  ctx.fillStyle = isSky ? '#f5b041' : '#32d9a8';
  ctx.fillRect(Math.round(cx - 5), fy, 10, 12);
  ctx.fillStyle = isSky ? '#ffe596' : '#a8ffea';
  ctx.fillRect(Math.round(cx - 3), fy + 2, 6, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(Math.round(cx - 1), fy + 4, 2, 4);
}

function drawPaifangGate(tx, ty) {
  const z = tileElevation(map, tx, ty);
  const [lx, ly] = toIso(tx + 0.05, ty - 0.15, z);
  const [rx, ry] = toIso(tx + 0.05, ty + 0.95, z);
  const mx = (lx + rx) / 2;
  const my = (ly + ry) / 2;
  const sway = Math.sin(visualClock * 2.8) * 1.6;

  ctx.save();
  ctx.fillStyle = '#1c100f';
  ctx.fillRect(Math.round(lx - 5), Math.round(ly - 54), 9, 54);
  ctx.fillRect(Math.round(rx - 5), Math.round(ry - 54), 9, 54);
  ctx.fillStyle = '#752b24';
  ctx.fillRect(Math.round(lx - 4), Math.round(ly - 53), 7, 52);
  ctx.fillRect(Math.round(rx - 4), Math.round(ry - 53), 7, 52);

  // Curved upturned timber roof eaves
  ctx.strokeStyle = '#141115';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(lx - 13, ly - 56);
  ctx.quadraticCurveTo(mx, my - 50, rx + 13, ry - 56);
  ctx.stroke();

  ctx.strokeStyle = '#485a64';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(lx - 12, ly - 57);
  ctx.quadraticCurveTo(mx, my - 51, rx + 12, ry - 57);
  ctx.stroke();

  ctx.strokeStyle = '#8a322a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(lx - 2, ly - 40);
  ctx.lineTo(rx + 2, ry - 40);
  ctx.stroke();

  // Golden calligraphy plaque
  ctx.fillStyle = '#1c130d';
  ctx.fillRect(Math.round(mx - 10), Math.round(my - 48), 20, 10);
  ctx.strokeStyle = '#e8c166';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(Math.round(mx - 10), Math.round(my - 48), 20, 10);

  // Hanging swaying crimson silk lanterns
  for (const [hx, hy] of [
    [lx + 8, ly - 38],
    [rx - 8, ry - 38],
  ]) {
    const lGlow = ctx.createRadialGradient(hx + sway, hy + 10, 1, hx + sway, hy + 10, 20);
    lGlow.addColorStop(0, 'rgba(255, 128, 72, 0.55)');
    lGlow.addColorStop(1, 'rgba(255, 92, 52, 0)');
    ctx.fillStyle = lGlow;
    ctx.beginPath();
    ctx.arc(hx + sway, hy + 10, 20, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#d9382e';
    ctx.fillRect(Math.round(hx - 4 + sway), Math.round(hy + 4), 8, 10);
    ctx.fillStyle = '#ffcf70';
    ctx.fillRect(Math.round(hx - 3 + sway), Math.round(hy + 3), 6, 2);
    ctx.fillRect(Math.round(hx - 1 + sway), Math.round(hy + 14), 2, 5);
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
  ctx.fillStyle = isSky ? '#d6c59e' : '#354a57';
  ctx.beginPath();
  ctx.arc(cx, cy - 26, 23, Math.PI, 0);
  ctx.lineTo(cx + 23, cy + 2);
  ctx.lineTo(cx - 23, cy + 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = isSky ? '#80683c' : '#121d24';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const rgb = isRivalPortal ? '192, 110, 255' : '84, 240, 186';
  const core = isRivalPortal ? (open ? '#f0d4ff' : '#a86ee6') : open ? '#dcfff2' : '#7ae8c2';
  const grad = ctx.createRadialGradient(cx, cy - 16, 3, cx, cy - 16, (open ? 46 : 28) * pulse);
  grad.addColorStop(0, open ? 'rgba(255, 255, 255, 0.96)' : `rgba(${rgb}, 0.78)`);
  grad.addColorStop(0.5, `rgba(${rgb}, ${open ? 0.72 : 0.42})`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy - 16, (open ? 46 : 28) * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy - 25, 16, Math.PI, 0);
  ctx.lineTo(cx + 16, cy + 1);
  ctx.lineTo(cx - 16, cy + 1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = isRivalPortal ? '#e8c4ff' : open ? '#b8ffea' : '#f2e8cc';
  ctx.strokeStyle = '#0d1920';
  ctx.lineWidth = 3.5;
  ctx.font = 'bold 11px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  const text = isRivalPortal ? 'RIVAL EXIT' : open ? 'ESCAPE PORTAL' : 'YOUR EXIT';
  ctx.strokeText(text, cx, cy - 53);
  ctx.fillText(text, cx, cy - 53);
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

  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34);
  glow.addColorStop(0, `rgba(${palette.glow}, ${0.55 * pulse})`);
  glow.addColorStop(1, `rgba(${palette.glow}, 0)`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 34, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  drawIsoDiamond(ctx, wire.x, wire.y, z + 0.6, palette.fill, palette.border, 2.2);

  ctx.strokeStyle = palette.glyph;
  ctx.lineWidth = 1.8;
  if (wire.trapKind === 'alarm') {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 17, 8.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, 8, 4, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (wire.trapKind === 'slow') {
    ctx.beginPath();
    for (let i = 0; i <= 18; i++) {
      const a = i * 0.55;
      const r = (i / 18) * 17;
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

  // Sculpted stone plinth
  drawIsoPrism(
    ctx,
    pedX + 0.02,
    pedY + 0.02,
    pz,
    7,
    isSky ? '#f5e7be' : '#6c8591',
    isSky ? '#cfa95b' : '#3d535e',
    isSky ? '#9e7932' : '#263640',
    isSky ? '#fff7d6' : '#96b4c2',
    0.96,
  );

  // Blooming multi-petal carved Jade Lotus flower (matches Design_Revamp centerpiece!)
  const [lcx, lcy] = toIso(pedX + 0.5, pedY + 0.5, pz + 11);
  const petalAngles = [0, 0.78, 1.57, 2.35, 3.14, 3.92, 4.71, 5.5];
  for (const a of petalAngles) {
    const px = lcx + Math.cos(a) * 14;
    const py = lcy + Math.sin(a) * 7;
    ctx.fillStyle = '#1b5e54';
    ctx.beginPath();
    ctx.ellipse(px, py + 1, 8, 5, a * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5ee8c0';
    ctx.beginPath();
    ctx.ellipse(px, py, 6.5, 4, a * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c8fff0';
    ctx.beginPath();
    ctx.ellipse(px, py - 1, 3.5, 2, a * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  if (run.relicHolder === 'none') {
    const rz = elevationAt(map, run.relicPos.x, run.relicPos.y);
    const hover = Math.sin(visualClock * 3.5) * 4;
    const [cx, cy] = toIso(run.relicPos.x, run.relicPos.y, rz + 30 + hover);

    const glow = ctx.createRadialGradient(cx, cy, 3, cx, cy, 58);
    glow.addColorStop(0, 'rgba(220, 255, 255, 0.94)');
    glow.addColorStop(0.45, 'rgba(72, 232, 224, 0.38)');
    glow.addColorStop(1, 'rgba(72, 232, 224, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 58, 0, Math.PI * 2);
    ctx.fill();

    const relicSprite = isSky ? sprites.relicSword : sprites.relicCrystal;
    ctx.drawImage(relicSprite, Math.round(cx - 32), Math.round(cy - 30), 64, 64);

    // Subtle rising cyan spirit sparkles around the Relic
    for (let i = 0; i < 4; i++) {
      const a = visualClock * 2.4 + (i * Math.PI) / 2;
      const sx = cx + Math.cos(a) * 20;
      const sy = cy - 6 + Math.sin(a * 1.4) * 14;
      ctx.fillStyle = '#e0ffff';
      ctx.fillRect(Math.round(sx - 1.5), Math.round(sy - 1.5), 3, 3);
    }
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
    ctx.ellipse(cx, cy, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a0b8c4';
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

  const isStunned = g.stunTimer > 0;
  const bob = isStunned
    ? Math.sin(visualClock * 36) * 1.4
    : Math.sin(visualClock * (g.state === 'chase' || g.state === 'investigate' ? 14 : 7) + g.x) * 1.6;
  const sprite = g.hitFlashTimer > 0 ? sprites.guardFlash : sprites.guard;

  // Crescent-blade Ji Halberd & hanging ornate paper lantern
  const [hx, hy] = toIso(g.x + Math.cos(g.angle) * 0.65, g.y + Math.sin(g.angle) * 0.65, z + 20);
  const [lx, ly] = toIso(
    g.x + Math.cos(g.angle - 0.85) * 0.48,
    g.y + Math.sin(g.angle - 0.85) * 0.48,
    z + 15,
  );

  // Tall halberd shaft + steel spearhead & crescent blade
  ctx.strokeStyle = '#3b2b1d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 4, cy - 6 + bob);
  ctx.lineTo(hx, hy - 12 + bob);
  ctx.stroke();
  ctx.fillStyle = '#e1eff5';
  ctx.beginPath();
  ctx.moveTo(hx, hy - 20 + bob);
  ctx.lineTo(hx + 5, hy - 10 + bob);
  ctx.lineTo(hx - 4, hy - 10 + bob);
  ctx.closePath();
  ctx.fill();

  // Heroic 60x60 armored Sentinel sprite
  ctx.drawImage(sprite, Math.round(cx - 30), Math.round(cy - 49 + bob), 60, 60);

  // Warm glowing ornate paper lantern hanging beside guard
  const lGlow = ctx.createRadialGradient(lx, ly + bob, 2, lx, ly + bob, 32);
  lGlow.addColorStop(0, 'rgba(255, 192, 82, 0.68)');
  lGlow.addColorStop(0.55, 'rgba(255, 148, 40, 0.2)');
  lGlow.addColorStop(1, 'rgba(255, 148, 40, 0)');
  ctx.fillStyle = lGlow;
  ctx.beginPath();
  ctx.arc(lx, ly + bob, 32, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#6b3610';
  ctx.fillRect(Math.round(lx - 4), Math.round(ly - 6 + bob), 9, 12);
  ctx.fillStyle = '#ffbe4a';
  ctx.fillRect(Math.round(lx - 3), Math.round(ly - 4 + bob), 7, 8);
  ctx.fillStyle = '#fff5cc';
  ctx.fillRect(Math.round(lx - 1), Math.round(ly - 2 + bob), 3, 4);

  // Crisp 3-pip HP bar
  const pipW = 7;
  const gap = 2;
  const totalW = g.maxHp * pipW + (g.maxHp - 1) * gap;
  const startX = Math.round(cx - totalW / 2);
  const barY = Math.round(cy + 8);
  ctx.fillStyle = 'rgba(11, 19, 24, 0.9)';
  ctx.fillRect(startX - 2, barY - 2, totalW + 4, 8);
  for (let i = 0; i < g.maxHp; i++) {
    ctx.fillStyle = i < g.hp ? '#ff6961' : '#31414b';
    ctx.fillRect(startX + i * (pipW + gap), barY, pipW, 4);
  }

  if (isStunned) {
    ctx.strokeStyle = '#8ef7ff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 46, 16, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let k = 0; k < 2; k++) {
      const a = visualClock * 7 + k * Math.PI;
      ctx.fillStyle = '#ffe985';
      ctx.fillRect(Math.round(cx + Math.cos(a) * 16 - 2), Math.round(cy - 46 + Math.sin(a) * 6 - 2), 4, 4);
    }
  } else if (g.state === 'chase' || g.state === 'investigate' || g.state === 'search') {
    ctx.fillStyle = g.state === 'chase' ? '#ff5742' : '#f2c968';
    ctx.strokeStyle = '#0e171e';
    ctx.lineWidth = 3.5;
    ctx.font = 'bold 20px Cinzel, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const label = g.state === 'chase' ? '!' : '?';
    ctx.strokeText(label, cx, cy - 48);
    ctx.fillText(label, cx, cy - 48);
  }
}

// Diegetic comic-style speech bubble (matches "The crystal is mine first." in Design_Revamp.jpeg!)
function drawSpeechBubble(cx, cy, text) {
  ctx.save();
  ctx.font = '700 13px "Alegreya Sans", sans-serif';
  const padX = 12;
  const w = Math.max(120, Math.ceil(ctx.measureText(text).width) + padX * 2);
  const h = 28;
  const bx = Math.round(cx - w / 2);
  const by = Math.round(cy - h - 10);

  ctx.fillStyle = '#f8f9fa';
  ctx.strokeStyle = '#18242e';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(bx, by, w, h, 7);
  ctx.fill();
  ctx.stroke();

  // Speech pointer tail
  ctx.beginPath();
  ctx.moveTo(cx - 6, by + h - 1);
  ctx.lineTo(cx, by + h + 8);
  ctx.lineTo(cx + 6, by + h - 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#131d26';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, by + h / 2 + 1);
  ctx.restore();
}

function drawRivalActor() {
  const rv = run.rival;
  const z = elevationAt(map, rv.x, rv.y);
  const [cx, cy] = toIso(rv.x, rv.y, z);

  if (!rv.alive) {
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.strokeStyle = '#c48bff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 4);
    ctx.lineTo(cx + 8, cy + 4);
    ctx.moveTo(cx + 8, cy - 4);
    ctx.lineTo(cx - 8, cy + 4);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const isStealthed = rv.stealthTimer > 0;
  const isInvuln = rv.invulnTimer > 0;
  const blinkDim = isInvuln && Math.floor(rv.invulnTimer * 18) % 2 === 0;
  const bob = Math.sin(visualClock * 13) * 1.8;

  const aura = ctx.createRadialGradient(cx, cy, 2, cx, cy, 30);
  aura.addColorStop(0, rv.hasRelic ? 'rgba(218, 120, 255, 0.6)' : 'rgba(155, 92, 235, 0.36)');
  aura.addColorStop(1, 'rgba(155, 92, 235, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 30, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  if (isStealthed) ctx.globalAlpha = 0.45;
  else if (blinkDim) ctx.globalAlpha = 0.52;

  // Dual glowing cyan assassin daggers
  const [dx, dy] = toIso(rv.x + rv.facingX * 0.6, rv.y + rv.facingY * 0.6, z + 15);
  ctx.strokeStyle = '#6cf2ff';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy - 16 + bob);
  ctx.lineTo(dx, dy + bob);
  ctx.stroke();

  const sprite =
    rv.hitFlashTimer > 0 ? sprites.rivalFlash : isStealthed ? sprites.rivalStealth : sprites.rival;
  ctx.drawImage(sprite, Math.round(cx - 30), Math.round(cy - 49 + bob), 60, 60);

  if (rv.hasRelic) {
    const ox = cx + Math.cos(visualClock * 4.2) * 20;
    const oy = cy - 30 + Math.sin(visualClock * 4.2) * 7;
    ctx.fillStyle = '#7cf7ff';
    ctx.fillRect(Math.round(ox - 4), Math.round(oy - 5), 8, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(ox - 1), Math.round(oy - 3), 2, 5);
  }
  ctx.restore();

  const pipW = 7;
  const gap = 2;
  const totalW = rv.maxHp * pipW + (rv.maxHp - 1) * gap;
  const startX = Math.round(cx - totalW / 2);
  const barY = Math.round(cy + 8);
  ctx.fillStyle = 'rgba(11, 19, 24, 0.9)';
  ctx.fillRect(startX - 2, barY - 2, totalW + 4, 8);
  for (let i = 0; i < rv.maxHp; i++) {
    ctx.fillStyle = i < rv.hp ? '#c47dff' : '#31414b';
    ctx.fillRect(startX + i * (pipW + gap), barY, pipW, 4);
  }

  const aiTag = rv.aiProvider && rv.aiProvider !== 'local' && rv.aiProvider !== 'fallback' ? ' · AI' : '';
  const rivalTag = rv.hasRelic ? `RIVAL ★${aiTag}` : `RIVAL${aiTag}`;
  ctx.fillStyle = rv.hasRelic ? '#ff99ff' : '#dfc2ff';
  ctx.strokeStyle = '#0e131f';
  ctx.lineWidth = 3.2;
  ctx.font = 'bold 11px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.strokeText(rivalTag, cx, cy - 50);
  ctx.fillText(rivalTag, cx, cy - 50);

  if (rivalSpeech && rivalSpeech.timer > 0) {
    drawSpeechBubble(cx, cy - 58, rivalSpeech.text);
  }
}

function drawPlayerActor() {
  const z = elevationAt(map, run.player.x, run.player.y);
  const [cx, cy] = toIso(run.player.x, run.player.y, z);
  const isStealthed = run.player.stealthTimer > 0;
  const isInvuln = run.player.invulnTimer > 0;
  const blinkDim = isInvuln && Math.floor(run.player.invulnTimer * 18) % 2 === 0;
  const moving = heldKeys.size > 0 && run.status === 'playing';
  const bob = moving ? Math.sin(visualClock * 16) * 2.2 : Math.sin(visualClock * 3.5) * 0.9;

  const tileGlow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 30);
  tileGlow.addColorStop(0, run.player.hasRelic ? 'rgba(110, 250, 225, 0.55)' : 'rgba(92, 224, 255, 0.42)');
  tileGlow.addColorStop(1, 'rgba(92, 224, 255, 0)');
  ctx.fillStyle = tileGlow;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 30, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  if (isStealthed) ctx.globalAlpha = 0.46;
  else if (blinkDim) ctx.globalAlpha = 0.5;

  // Glowing cyan Qi-sword blade
  const [bx, by] = toIso(
    run.player.x + run.player.facingX * 0.72,
    run.player.y + run.player.facingY * 0.72,
    z + 18,
  );
  ctx.strokeStyle = isStealthed ? '#9cf8ff' : '#3ee0f7';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + 4, cy - 17 + bob);
  ctx.lineTo(bx, by + bob);
  ctx.stroke();

  ctx.strokeStyle = '#f0ffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + 4, cy - 17 + bob);
  ctx.lineTo(bx, by + bob);
  ctx.stroke();

  // Heroic 60x60 Jade Swordsman sprite
  const sprite = isStealthed ? sprites.playerStealth : sprites.player;
  ctx.drawImage(sprite, Math.round(cx - 30), Math.round(cy - 49 + bob), 60, 60);

  if (run.player.hasRelic) {
    const ox = cx + Math.cos(visualClock * 3.8) * 20;
    const oy = cy - 30 + Math.sin(visualClock * 3.8) * 7;
    ctx.fillStyle = '#7cf7ff';
    ctx.fillRect(Math.round(ox - 4), Math.round(oy - 5), 8, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(ox - 1), Math.round(oy - 3), 2, 5);
  }
  ctx.restore();

  if (isStealthed) {
    const frac = run.player.stealthTimer / METRICS.stealthDuration;
    ctx.strokeStyle = '#7ef5ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy - 20, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.stroke();
  }
  if (run.player.stunTimer > 0) {
    ctx.strokeStyle = '#ffd670';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 16, 22, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (run.player.slowTimer > 0) {
    ctx.strokeStyle = '#c47dff';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 22, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawLightningBolt(x0, y0, x1, y1, alpha, colorOuter) {
  const segs = 6;
  const pts = [[x0, y0]];
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const jitter = (i % 2 === 0 ? 1 : -1) * (12 + Math.sin(visualClock * 60 + i * 3) * 6);
    pts.push([x0 + (x1 - x0) * t + jitter, y0 + (y1 - y0) * t]);
  }
  pts.push([x1, y1]);

  ctx.save();
  ctx.strokeStyle = colorOuter;
  ctx.lineWidth = 7;
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.stroke();

  ctx.strokeStyle = `rgba(255, 250, 214, ${alpha})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.stroke();
  ctx.restore();
}

function drawEdgeIndicator(worldX, worldY, label, color) {
  const sx = worldX - camX;
  const sy = worldY - camY;
  const marginTop = 104;
  const marginBot = 92;
  const marginSide = 44;
  if (
    sx >= marginSide &&
    sx <= canvas.width - marginSide &&
    sy >= marginTop &&
    sy <= canvas.height - marginBot
  ) {
    return;
  }

  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const angle = Math.atan2(sy - cy, sx - cx);
  const ix = Math.max(marginSide, Math.min(canvas.width - marginSide, sx));
  const iy = Math.max(marginTop, Math.min(canvas.height - marginBot, sy));

  ctx.save();
  ctx.translate(ix, iy);
  ctx.fillStyle = 'rgba(11, 20, 27, 0.9)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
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
  ctx.font = 'bold 11px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#091117';
  ctx.lineWidth = 3.5;
  ctx.strokeText(label, ix, iy + 25);
  ctx.fillStyle = color;
  ctx.fillText(label, ix, iy + 25);
  ctx.restore();
}

function renderMap() {
  ctx.imageSmoothingEnabled = false;
  const isSky = map.realmId === 'sky_palace';
  const backdrop = getWorldBackdrop(map);

  ctx.save();
  const shakeX = shakeTrauma > 0 ? Math.sin(visualClock * 38) * shakeTrauma * shakeTrauma * 7 : 0;
  const shakeY = shakeTrauma > 0 ? Math.cos(visualClock * 47) * shakeTrauma * shakeTrauma * 7 : 0;
  ctx.translate(Math.round(-camX + shakeX), Math.round(-camY + shakeY));

  ctx.drawImage(backdrop, 0, 0);

  // Subtle drifting spirit embers / clouds
  for (const m of ambientMotes) {
    const my = (m.y - visualClock * m.speed + WORLD_H * 20) % WORLD_H;
    const mx = m.x + Math.sin(visualClock * 1.4 + m.phase) * 14;
    const alpha = 0.25 + Math.sin(visualClock * 2.5 + m.phase) * 0.14;
    ctx.fillStyle = isSky
      ? `rgba(255, 250, 224, ${alpha * 1.4})`
      : m.gold
        ? `rgba(255, 214, 120, ${alpha})`
        : `rgba(130, 248, 224, ${alpha})`;
    ctx.fillRect(Math.round(mx), Math.round(my), 3, 3);
  }

  for (const wire of run.tripwires) drawTripwireRune(wire);

  // Guard vision cones + Last-Seen tracking reticles
  for (const g of run.guards) {
    if (!g.alive || g.stunTimer > 0) continue;
    const isKiller = run.status === 'lost' && run.caughtBy?.guardId === g.id;
    const poly = getGuardVisionPolygon(map, g, 24);
    ctx.beginPath();
    poly.forEach(([vx, vy], i) => {
      const vz = elevationAt(map, vx, vy) + 1.2;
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
      ctx.strokeStyle = 'rgba(255, 162, 102, 0.88)';
      ctx.lineWidth = 2.2;
    } else if (g.state === 'investigate' || g.state === 'search') {
      ctx.fillStyle = 'rgba(242, 198, 96, 0.32)';
      ctx.strokeStyle = 'rgba(242, 198, 96, 0.8)';
      ctx.lineWidth = 1.8;
    } else {
      ctx.fillStyle = 'rgba(224, 72, 64, 0.32)';
      ctx.strokeStyle = 'rgba(248, 108, 96, 0.8)';
      ctx.lineWidth = 1.8;
    }
    ctx.fill();
    ctx.stroke();

    if ((g.state === 'investigate' || g.state === 'search') && g.lastKnown) {
      const lz = elevationAt(map, g.lastKnown.x, g.lastKnown.y) + 1;
      const [lx, ly] = toIso(g.lastKnown.x, g.lastKnown.y, lz);
      const [gx, gy] = toIso(g.x, g.y, elevationAt(map, g.x, g.y) + 2);
      const pulse = 0.75 + Math.sin(visualClock * 7) * 0.25;

      ctx.save();
      ctx.strokeStyle = `rgba(242, 202, 98, ${0.48 * pulse})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(lx, ly);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = `rgba(248, 214, 118, ${0.88 * pulse})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(lx, ly, 14 * pulse, 7 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Active 90-degree Qi-Blade slash arcs (Player & Rival)
  for (const s of run.slashes) {
    const sz = elevationAt(map, s.x, s.y) + 11;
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
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  // Painter's-algorithm depth sort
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
          draw: () => drawBalustradeEdge(ctx, x, y + 1, x + 1, y + 1, z, isSky, 12),
        });
      }
      if (isWall(map, x + 1, y)) {
        renderQueue.push({
          depth: x + y + 1.45,
          draw: () => drawBalustradeEdge(ctx, x + 1, y, x + 1, y + 1, z, isSky, 12),
        });
      }
    }
  }

  renderQueue.sort((a, b) => a.depth - b.depth);
  for (const item of renderQueue) item.draw();

  // Active Relic Jade Thunder AoE shockwaves & lightning bolts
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
    ctx.lineWidth = 4;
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
      const [bx, by] = toIso(pt.x, pt.y, elevationAt(map, pt.x, pt.y) + 8);
      drawLightningBolt(bx + 18, Math.max(0, camY - 20), bx, by, frac, outerCol);
    }
  }

  // Stealth mist ring, sparks & floating callouts
  if (stealthBurst) {
    const p = Math.min(1, stealthBurst.t / 0.3);
    const sz = elevationAt(map, stealthBurst.x, stealthBurst.y) + 8;
    const [sx, sy] = toIso(stealthBurst.x, stealthBurst.y, sz);
    ctx.strokeStyle = `rgba(124, 247, 255, ${(1 - p) * 0.85})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(sx, sy, (0.4 + p * 1.1) * ISO_HW, (0.4 + p * 1.1) * ISO_HH, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const sp of sparks) {
    const a = Math.max(0, sp.life / sp.maxLife);
    const sz = elevationAt(map, sp.x, sp.y) + 14;
    const [sx, sy] = toIso(sp.x, sp.y, sz);
    ctx.fillStyle = sp.color;
    ctx.globalAlpha = a;
    ctx.fillRect(Math.round(sx - 2), Math.round(sy - 2), 4, 4);
  }
  ctx.globalAlpha = 1;

  for (const ft of floatTexts) {
    const a = Math.max(0, ft.life / ft.maxLife);
    const rise = (1 - a) * 30;
    const [fx, fy] = toIso(ft.x, ft.y, ft.z + rise);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = 'bold 14px Cinzel, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#091117';
    ctx.lineWidth = 4;
    ctx.strokeText(ft.text, fx, fy);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, fx, fy);
    ctx.restore();
  }

  // Death callout beam & ring
  if (run.status === 'lost' && run.caughtBy) {
    const pz = elevationAt(map, run.player.x, run.player.y) + 14;
    const [px, py] = toIso(run.player.x, run.player.y, pz);
    const pulse = 1 + Math.sin(visualClock * 18) * 0.2;

    if (run.caughtBy.type === 'guard' || run.caughtBy.type === 'rival') {
      const gz = elevationAt(map, run.caughtBy.x, run.caughtBy.y) + 14;
      const [gx, gy] = toIso(run.caughtBy.x, run.caughtBy.y, gz);
      ctx.strokeStyle = '#ffdf70';
      ctx.lineWidth = 2.8;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.strokeStyle = run.caughtBy.type === 'rival' ? '#d48aff' : '#ff574d';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(px, py, 24 * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  // Subtle dark theatrical edge vignette in Abyssal Sanctum
  if (!isSky) {
    const vig = ctx.createRadialGradient(
      canvas.width / 2,
      canvas.height / 2,
      canvas.height * 0.38,
      canvas.width / 2,
      canvas.height / 2,
      canvas.width * 0.65,
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(4, 10, 15, 0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Screen-space off-screen waypoint compass arrows
  if (run.status === 'playing') {
    if (run.relicHolder === 'none') {
      const [rx, ry] = toIso(run.relicPos.x, run.relicPos.y, elevationAt(map, run.relicPos.x, run.relicPos.y) + 14);
      drawEdgeIndicator(rx, ry, 'RELIC', '#7cf7ff');
    } else if (run.player.hasRelic) {
      const [ex, ey] = toIso(map.exit[0] + 0.5, map.exit[1] + 0.5, tileElevation(map, map.exit[0], map.exit[1]) + 14);
      drawEdgeIndicator(ex, ey, 'EXIT', '#6ef0c3');
    }
    if (run.rival.alive) {
      const [rvx, rvy] = toIso(run.rival.x, run.rival.y, elevationAt(map, run.rival.x, run.rival.y) + 14);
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
  mapBtn.textContent = `${nextRealm.name === 'SKY PALACE' ? 'Sky Palace' : 'Abyss'} [M]`;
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
    : 'The Elder watches silently while the Shadow Thief races for the relic...';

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
  if (rivalSpeech && rivalSpeech.timer > 0) rivalSpeech.timer -= dt;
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

    // Periodic non-blocking LLM strategy update every ~5.5s
    rivalAiTimer -= dt;
    if (rivalAiTimer <= 0) {
      rivalAiTimer = 5.5;
      pollRivalAI('periodic');
    }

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
      if (run.relicHolder === 'rival' && lastRelicHolder !== 'rival') {
        rivalSpeech = { text: 'Too slow, swordsman!', timer: 3.2 };
        pollRivalAI('rival_stole_relic');
      } else if (run.relicHolder === 'player' && lastRelicHolder !== 'player') {
        pollRivalAI('player_stole_relic');
      }
      lastHasRelic = run.player.hasRelic;
      lastRelicHolder = run.relicHolder;
      lastStatus = run.status;
      if (run.player.hasRelic) {
        spawnSparks(run.player.x, run.player.y, '#7cf7ff', 14);
      }
      if (run.status !== 'playing') {
        persistSave();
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
pollRivalAI('initial');
requestAnimationFrame(frame);
