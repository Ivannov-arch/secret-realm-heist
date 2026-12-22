import {
  METRICS,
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
const restartBtn = document.getElementById('restartBtn');
const resetElderBtn = document.getElementById('resetElderBtn');
const resetElderModalBtn = document.getElementById('resetElderModalBtn');

drawHeroPortrait(document.getElementById('heroPortrait'));
drawElderPortrait(document.getElementById('elderPortrait'));

const map = parseMap();
const sprites = createSpriteAtlas();

// 2:1 Isometric projection tuned for the 13x14 floating Abyssal Sanctum inside 920x540
const ISO_HW = 32;
const ISO_HH = 16;
const ORIGIN_X = Math.round(canvas.width / 2 - ((map.width - map.height) * ISO_HW) / 2) + 8;
const ORIGIN_Y = 78;
const REVEAL_DURATION = 0.85;

function toIso(x, y, z = 0) {
  return [
    ORIGIN_X + (x - y) * ISO_HW,
    ORIGIN_Y + (x + y) * ISO_HH - z,
  ];
}

// Multi-tier platform elevation map (pixels) matching the reference screenshot's verticality
function tileElevation(tx, ty) {
  if (isWall(map, tx, ty)) return 0;
  if (ty <= 3 && tx >= 5) return 26;                // Grand Relic Sanctum (high terrace)
  if (ty <= 4 && tx <= 4) return 26;                // Cavern Portal Ledge & Torii approach
  if (ty === 4 && tx >= 5 && tx <= 7) return 15;    // Wide Sanctum Stairs
  if (tx <= 3 && ty >= 5 && ty <= 8) return 20;     // Upper-Left Sentinel Terrace
  if (tx === 4 && ty === 6) return 12;              // Mid-Left Terrace Stairs
  if (tx >= 5 && tx <= 8 && ty >= 5 && ty <= 6) return 4; // Mid-Center Crossroads Landing
  if (tx >= 5 && tx <= 6 && ty >= 7 && ty <= 9) {   // Arched Stone Bridge
    return ty === 8 ? 11 : 6;
  }
  if (tx >= 2 && tx <= 3 && ty === 9) return 10;    // West Link Stairs
  return 0;                                         // Bottom-Left Entry Courtyard
}

function isStairTile(tx, ty) {
  return (
    (ty === 4 && tx >= 5 && tx <= 7) ||
    (tx === 4 && ty === 6) ||
    (tx >= 2 && tx <= 3 && ty === 9)
  );
}

// Smoothly sample elevation at continuous (x, y) so actors climb stairs & bridge arch cleanly
function elevationAt(x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  const base = tileElevation(tx, ty);
  const fx = x - tx;
  const fy = y - ty;

  // Blend smoothly along the dominant stair/bridge slope axis
  if (ty === 4 && tx >= 5 && tx <= 7) return 26 * (1 - fy) + 4 * fy;
  if (tx === 4 && ty === 6) return 20 * (1 - fx) + 4 * fx;
  if (tx >= 2 && tx <= 3 && ty === 9) return 20 * (1 - fy) + 0 * fy;
  if (tx >= 5 && tx <= 6 && ty >= 7 && ty <= 9) {
    // Parabolic arch from y=7 (z=4) -> crest y=8.5 (z=12) -> y=10 (z=0)
    const t = (y - 7) / 3;
    return Math.max(0, 4 * (1 - t) + Math.sin(t * Math.PI) * 10);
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
  c.strokeStyle = '#101a21';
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
  c.strokeStyle = '#1d2d37';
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

// Delicate carved stone balustrade along one edge of a floating tile
function drawBalustradeEdge(c, ax, ay, bx, by, z, height = 10) {
  const [x0, y0] = toIso(ax, ay, z);
  const [x1, y1] = toIso(bx, by, z);

  // Dark rail underside + carved stone balusters
  c.strokeStyle = '#18242c';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(x0, y0 - height);
  c.lineTo(x1, y1 - height);
  c.stroke();

  c.strokeStyle = '#738c99';
  c.lineWidth = 2.2;
  c.beginPath();
  c.moveTo(x0, y0 - height);
  c.lineTo(x1, y1 - height);
  c.stroke();

  // Base curb
  c.strokeStyle = '#364a55';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x0, y0 - 1);
  c.lineTo(x1, y1 - 1);
  c.stroke();

  // 3 vertical stone posts along the edge
  for (const t of [0.1, 0.5, 0.9]) {
    const px = x0 + (x1 - x0) * t;
    const py = y0 + (y1 - y0) * t;
    c.strokeStyle = '#4e6572';
    c.lineWidth = 2.2;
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

// Bake static Abyssal Cavern, Waterfalls, Floating Platforms, Arched Bridge & Chains ONCE
const backdropCanvas = document.createElement('canvas');
backdropCanvas.width = canvas.width;
backdropCanvas.height = canvas.height;

(function bakeSanctuaryBackdrop() {
  const bctx = backdropCanvas.getContext('2d');
  bctx.imageSmoothingEnabled = false;

  // 1. Deep Wuxia Mountain-Mist & Abyssal Cavern Backdrop (Shanshui ink peaks + pagoda + pine/plum trees)
  const bg = bctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, '#0a1720');
  bg.addColorStop(0.32, '#132a36');
  bg.addColorStop(0.65, '#112530');
  bg.addColorStop(1, '#071016');
  bctx.fillStyle = bg;
  bctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle pale jade spirit-moon glow behind distant peaks
  const moonGlow = bctx.createRadialGradient(755, 66, 8, 755, 66, 110);
  moonGlow.addColorStop(0, 'rgba(218, 248, 240, 0.24)');
  moonGlow.addColorStop(0.45, 'rgba(116, 206, 204, 0.1)');
  moonGlow.addColorStop(1, 'rgba(116, 206, 204, 0)');
  bctx.fillStyle = moonGlow;
  bctx.beginPath();
  bctx.arc(755, 66, 110, 0, Math.PI * 2);
  bctx.fill();
  bctx.fillStyle = 'rgba(235, 252, 245, 0.35)';
  bctx.beginPath();
  bctx.arc(755, 62, 19, 0, Math.PI * 2);
  bctx.fill();

  // Layered distant Chinese Karst Mountain Silhouettes (Guilin/Xianxia peaks)
  const drawKarstPeak = (cx, baseY, w, h, color) => {
    bctx.fillStyle = color;
    bctx.beginPath();
    bctx.moveTo(cx - w, baseY);
    bctx.quadraticCurveTo(cx - w * 0.45, baseY - h * 0.9, cx - w * 0.12, baseY - h);
    bctx.quadraticCurveTo(cx + w * 0.15, baseY - h * 1.04, cx + w * 0.35, baseY - h * 0.68);
    bctx.quadraticCurveTo(cx + w * 0.7, baseY - h * 0.3, cx + w, baseY);
    bctx.closePath();
    bctx.fill();
  };
  drawKarstPeak(115, 235, 95, 190, '#132833');
  drawKarstPeak(245, 220, 80, 165, '#152d39');
  drawKarstPeak(675, 210, 95, 170, '#132833');
  drawKarstPeak(835, 240, 105, 195, '#162f3b');

  // Distant cliffside Chinese Pagoda silhouette with curved eaves & warm amber window lights
  {
    const px = 832;
    const py = 112;
    bctx.fillStyle = '#0e1d26';
    for (let tier = 0; tier < 3; tier++) {
      const tw = 34 - tier * 7;
      const ty = py - tier * 15;
      // Curved pagoda roof eaves
      bctx.beginPath();
      bctx.moveTo(px - tw / 2 - 7, ty - 2);
      bctx.quadraticCurveTo(px, ty + 3, px + tw / 2 + 7, ty - 2);
      bctx.lineTo(px + tw / 2 - 1, ty - 9);
      bctx.lineTo(px - tw / 2 + 1, ty - 9);
      bctx.closePath();
      bctx.fill();
      // Pagoda story body
      bctx.fillRect(px - tw / 2 + 4, ty - 1, tw - 8, 12);
      // Warm glowing lantern window
      bctx.fillStyle = 'rgba(255, 200, 104, 0.7)';
      bctx.fillRect(px - 2, ty + 2, 4, 5);
      bctx.fillStyle = '#0e1d26';
    }
    // Pagoda spire
    bctx.fillRect(px - 1, py - 51, 2, 13);
  }

  // Soft misty cloud ribbon drifting between distant peaks and cavern cliffs
  const cloudBand = bctx.createLinearGradient(0, 130, 0, 250);
  cloudBand.addColorStop(0, 'rgba(130, 205, 215, 0)');
  cloudBand.addColorStop(0.5, 'rgba(130, 205, 215, 0.11)');
  cloudBand.addColorStop(1, 'rgba(130, 205, 215, 0)');
  bctx.fillStyle = cloudBand;
  bctx.fillRect(0, 130, canvas.width, 120);

  // Foreground jagged cavern cliff walls framing top-left, top-center & right
  bctx.fillStyle = '#182b36';
  bctx.beginPath();
  bctx.moveTo(0, 0);
  bctx.lineTo(590, 0);
  bctx.lineTo(490, 128);
  bctx.lineTo(350, 106);
  bctx.lineTo(190, 175);
  bctx.lineTo(95, 290);
  bctx.lineTo(0, 345);
  bctx.closePath();
  bctx.fill();

  bctx.fillStyle = '#203744';
  const crags = [
    [0, 0, 140, 180],
    [160, 0, 290, 135],
    [390, 0, 560, 118],
  ];
  for (const [x0, y0, x1, y1] of crags) {
    bctx.beginPath();
    bctx.moveTo(x0, y0);
    bctx.lineTo(x1, y0);
    bctx.lineTo((x0 + x1) * 0.52, y1);
    bctx.lineTo(x0 + 18, y1 * 0.72);
    bctx.closePath();
    bctx.fill();
  }

  // Gnarled Chinese Wuxia Cliffside Pine & Plum Blossom Trees clinging to left & right ledges
  const drawWuxiaTree = (x, y, dir, blossoms) => {
    bctx.strokeStyle = '#141c21';
    bctx.lineWidth = 6;
    bctx.lineCap = 'round';
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.quadraticCurveTo(x + dir * 24, y - 16, x + dir * 56, y - 10);
    bctx.stroke();

    bctx.strokeStyle = '#2d373d';
    bctx.lineWidth = 3;
    bctx.stroke();

    // Sub-branch
    bctx.strokeStyle = '#182228';
    bctx.lineWidth = 3.5;
    bctx.beginPath();
    bctx.moveTo(x + dir * 24, y - 11);
    bctx.quadraticCurveTo(x + dir * 36, y - 28, x + dir * 64, y - 28);
    bctx.stroke();

    // Layered pine/blossom canopy pads
    const pads = [
      [x + dir * 34, y - 22, 22, 9],
      [x + dir * 58, y - 30, 24, 9],
      [x + dir * 56, y - 11, 20, 8],
    ];
    for (const [px, py, rx, ry] of pads) {
      bctx.fillStyle = '#16353a';
      bctx.beginPath();
      bctx.ellipse(px, py + 2, rx + 2, ry + 2, 0, 0, Math.PI * 2);
      bctx.fill();
      bctx.fillStyle = '#27595c';
      bctx.beginPath();
      bctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      bctx.fill();
      if (blossoms) {
        // Subtle Chinese plum blossoms
        bctx.fillStyle = '#f2b8c6';
        bctx.fillRect(Math.round(px - 8), Math.round(py - 4), 4, 4);
        bctx.fillRect(Math.round(px + 4), Math.round(py - 2), 4, 4);
        bctx.fillStyle = '#ffe5ec';
        bctx.fillRect(Math.round(px - 2), Math.round(py - 5), 3, 3);
        bctx.fillRect(Math.round(px + 9), Math.round(py - 1), 3, 3);
      }
    }
  };
  drawWuxiaTree(16, 178, 1, true);   // Left cliff plum-pine leaning over waterfall
  drawWuxiaTree(908, 250, -1, true); // Right cliff plum-pine leaning over chasm

  // 2. Three Cascading Cavern Waterfalls (left chasm, center-left behind bridge, bottom-right abyss)
  const drawWaterfall = (x, y, w, h) => {
    const grad = bctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, 'rgba(130, 224, 238, 0.42)');
    grad.addColorStop(0.65, 'rgba(76, 168, 190, 0.22)');
    grad.addColorStop(1, 'rgba(56, 128, 152, 0)');
    bctx.fillStyle = grad;
    bctx.fillRect(x, y, w, h);

    // Bright foam streaks
    bctx.fillStyle = 'rgba(205, 250, 255, 0.35)';
    bctx.fillRect(x + 4, y, 4, h * 0.75);
    bctx.fillRect(x + w - 10, y + 6, 3, h * 0.65);
    bctx.fillRect(x + Math.floor(w / 2) - 1, y + 2, 3, h * 0.85);
    // Mist pool at waterfall base
    const mist = bctx.createRadialGradient(x + w / 2, y + h * 0.78, 4, x + w / 2, y + h * 0.78, w * 1.3);
    mist.addColorStop(0, 'rgba(155, 225, 238, 0.22)');
    mist.addColorStop(1, 'rgba(155, 225, 238, 0)');
    bctx.fillStyle = mist;
    bctx.beginPath();
    bctx.arc(x + w / 2, y + h * 0.78, w * 1.3, 0, Math.PI * 2);
    bctx.fill();
  };
  drawWaterfall(66, 200, 36, 210);     // Far-left waterfall
  drawWaterfall(372, 160, 32, 175);    // Center-chasm waterfall under bridge
  drawWaterfall(770, 300, 44, 235);    // Bottom-right cascading waterfall

  // Cavern background crystal clusters (flanking the portal & cliffs exactly like reference!)
  const [pLeftX, pLeftY] = toIso(1.1, 1.3, 30);
  drawCrystalCluster(bctx, pLeftX - 18, pLeftY + 12, '#341954', '#a855f7', '#f0d4ff', 1.1);
  const [pRightX, pRightY] = toIso(3.4, 0.6, 30);
  drawCrystalCluster(bctx, pRightX + 6, pRightY + 14, '#144459', '#4dd8f0', '#d8fcff', 1.05);
  drawCrystalCluster(bctx, 56, 232, '#144459', '#4dd8f0', '#d8fcff', 0.95);
  drawCrystalCluster(bctx, 868, 185, '#341954', '#9d4edd', '#e7c6ff', 0.9);

  // 3. Draw floating platforms in strict back-to-front Painter's order (x + y)
  for (let sum = 0; sum <= map.width + map.height - 2; sum++) {
    for (let x = 0; x < map.width; x++) {
      const y = sum - x;
      if (y < 0 || y >= map.height) continue;
      const ch = map.grid[y][x];
      if (ch === ' ' || ch === '#') continue;

      const z = tileElevation(x, y);
      const isBridge = ch === 'S';
      const isLedge = ch === 'V';
      const stairs = isStairTile(x, y);

      // Platform cliff thickness (extruded stone slab below every floating tile!)
      const slabH = isBridge ? 11 : 28;
      const zBottom = z - slabH;

      // Determine visible front faces (only draw side cliff face if neighbor is abyss or lower)
      const southVoid = isWall(map, x, y + 1) || tileElevation(x, y + 1) < z;
      const eastVoid = isWall(map, x + 1, y) || tileElevation(x + 1, y) < z;

      const [tx, ty] = toIso(x, y, z);
      const [rx, ry] = toIso(x + 1, y, z);
      const [bx, by] = toIso(x + 1, y + 1, z);
      const [lx, ly] = toIso(x, y + 1, z);

      // Left-front extruded cliff/arch face (south-west side)
      if (southVoid) {
        const [, lby] = toIso(x, y + 1, zBottom);
        const [, bby] = toIso(x + 1, y + 1, zBottom);
        bctx.beginPath();
        bctx.moveTo(lx, ly);
        bctx.lineTo(bx, by);
        bctx.lineTo(bx, bby);
        bctx.lineTo(lx, lby);
        bctx.closePath();
        bctx.fillStyle = isBridge ? '#4a5f6b' : '#2d404b';
        bctx.fill();
        bctx.strokeStyle = '#121d24';
        bctx.lineWidth = 1;
        bctx.stroke();

        // Carved stone meander trim near top of cliff face
        bctx.strokeStyle = '#4f6875';
        bctx.beginPath();
        bctx.moveTo(lx + 1, ly + 5);
        bctx.lineTo(bx - 1, by + 5);
        bctx.stroke();
      }

      // Right-front extruded cliff face (south-east side, darker shadow)
      if (eastVoid) {
        const [, bby] = toIso(x + 1, y + 1, zBottom);
        const [, rby] = toIso(x + 1, y, zBottom);
        bctx.beginPath();
        bctx.moveTo(bx, by);
        bctx.lineTo(rx, ry);
        bctx.lineTo(rx, rby);
        bctx.lineTo(bx, bby);
        bctx.closePath();
        bctx.fillStyle = isBridge ? '#354852' : '#1e2c35';
        bctx.fill();
        bctx.strokeStyle = '#0e171d';
        bctx.lineWidth = 1;
        bctx.stroke();
      }

      // Top walkable diamond surface
      let fill = (x + y) % 2 === 0 ? '#5c727d' : '#546a75';
      let stroke = '#344650';
      if (isLedge) {
        fill = (x + y) % 2 === 0 ? '#45606b' : '#3e5762';
        stroke = '#293e47';
      } else if (isBridge) {
        fill = '#6b7e87';
        stroke = '#3c4f59';
      } else if (stairs) {
        fill = '#596f7a';
      }

      drawIsoDiamond(bctx, x, y, z, fill, stroke, 1);

      // Subtle bevel highlight on top edges
      bctx.strokeStyle = 'rgba(155, 190, 205, 0.28)';
      bctx.lineWidth = 1;
      bctx.beginPath();
      bctx.moveTo(lx + 3, ly);
      bctx.lineTo(tx, ty + 1);
      bctx.lineTo(rx - 3, ry);
      bctx.stroke();

      // Carved step lines on staircase tiles
      if (stairs) {
        bctx.strokeStyle = '#2c3d46';
        bctx.lineWidth = 1.6;
        const alongX = x === 4 && y === 6;
        for (const f of [0.25, 0.5, 0.75]) {
          const [sx0, sy0] = alongX ? toIso(x + f, y + 0.06, z) : toIso(x + 0.06, y + f, z);
          const [sx1, sy1] = alongX ? toIso(x + f, y + 0.94, z) : toIso(x + 0.94, y + f, z);
          bctx.beginPath();
          bctx.moveTo(sx0, sy0);
          bctx.lineTo(sx1, sy1);
          bctx.stroke();
        }
      }

      // Glowing blue-jade starting diamond tiles around Entry Spawn P (matching reference!)
      if (x >= 3 && x <= 5 && y >= 11 && y <= 12 && !isWall(map, x, y)) {
        if (Math.abs(x - 4) + Math.abs(y - 12) <= 1) {
          drawIsoDiamond(bctx, x, y, z + 0.4, 'rgba(92, 224, 248, 0.22)', 'rgba(130, 240, 255, 0.65)', 1.5);
        }
      }

      // Back balustrades along north-west (x-1 void) and north-east (y-1 void) platform rims
      if (!stairs && !isLedge) {
        if (isWall(map, x - 1, y)) drawBalustradeEdge(bctx, x, y, x, y + 1, z, 10);
        if (isWall(map, x, y - 1)) drawBalustradeEdge(bctx, x, y, x + 1, y, z, 10);
      }
    }
  }

  // 4. Curved stone arch vault underneath the center Arched Stone Bridge (x=5..6, y=7..9)
  {
    const [a0x, a0y] = toIso(7, 7, -4);
    const [a1x, a1y] = toIso(7, 10, -4);
    const [midX, midY] = toIso(7, 8.5, 1);
    bctx.strokeStyle = '#384c57';
    bctx.lineWidth = 7;
    bctx.beginPath();
    bctx.moveTo(a0x, a0y + 6);
    bctx.quadraticCurveTo(midX + 6, midY - 12, a1x, a1y + 8);
    bctx.stroke();

    bctx.strokeStyle = '#18242c';
    bctx.lineWidth = 2;
    bctx.stroke();
  }

  // 5. Scenic Chain-Suspended Floating Stone Platform in bottom-right chasm (iconic reference landmark!)
  {
    // Anchor chains from Mid-Center Landing & Sanctum down to floating island
    const [c1x, c1y] = toIso(8, 6.5, -2);
    const [c2x, c2y] = toIso(10.5, 3.5, 16);
    const [fTopX, fTopY] = toIso(9.8, 7.6, -16);
    const [fRightX, fRightY] = toIso(11.6, 7.6, -16);
    const [fLeftX, fLeftY] = toIso(9.8, 9.4, -16);
    const [fBotX, fBotY] = toIso(11.6, 9.4, -16);

    drawChainLine(bctx, c1x, c1y, fLeftX, fLeftY, 10);
    drawChainLine(bctx, c2x, c2y, fRightX, fRightY, 14);
    drawChainLine(bctx, fBotX - 4, fBotY + 14, fBotX + 60, canvas.height, 4);
    drawChainLine(bctx, fLeftX + 6, fLeftY + 14, fLeftX - 50, canvas.height, 4);

    // Floating 2x2 stone island
    drawIsoPrism(bctx, 9.8, 7.6, -34, 18, '#5a707c', '#2d404b', '#1d2b34', '#7b97a6', 1.8);
    // Decorative chain on far-left terrace too (matching reference left chain)
    const [ltX, ltY] = toIso(1, 7.5, 6);
    drawChainLine(bctx, ltX, ltY, 18, ltY + 46, 12);
  }

  // 6. Entry Courtyard decorative props (back-left pillar, treasure chest, red pouch & jade vases)
  {
    const [px, py] = toIso(2.3, 10.1, 0);
    // Carved stone dragon pillar + hanging crimson Wuxia silk banner
    bctx.fillStyle = '#1a2730';
    bctx.fillRect(Math.round(px - 7), Math.round(py - 46), 14, 46);
    bctx.fillStyle = '#5f7785';
    bctx.fillRect(Math.round(px - 6), Math.round(py - 45), 12, 44);
    bctx.fillStyle = '#7f9ba8';
    bctx.fillRect(Math.round(px - 8), Math.round(py - 48), 16, 5);
    bctx.fillRect(Math.round(px - 7), Math.round(py - 4), 14, 4);
    // Crimson silk banner & gold tassel hanging beside pillar
    bctx.fillStyle = '#8f2424';
    bctx.fillRect(Math.round(px - 12), Math.round(py - 41), 5, 22);
    bctx.fillStyle = '#c93832';
    bctx.fillRect(Math.round(px - 11), Math.round(py - 40), 3, 19);
    bctx.fillStyle = '#e5bd63';
    bctx.fillRect(Math.round(px - 11), Math.round(py - 20), 3, 4);

    // Bronze Incense Cauldron (Ding) near courtyard edge
    const [dx, dy] = toIso(5.8, 12.1, 0);
    bctx.fillStyle = '#221c15';
    bctx.fillRect(Math.round(dx - 7), Math.round(dy - 11), 14, 10);
    bctx.fillStyle = '#8c6e3d';
    bctx.fillRect(Math.round(dx - 6), Math.round(dy - 10), 12, 8);
    bctx.fillStyle = '#d4ad5c';
    bctx.fillRect(Math.round(dx - 8), Math.round(dy - 12), 16, 2);

    // Wooden treasure chest with brass trim
    const [cx, cy] = toIso(3.2, 10.2, 0);
    bctx.fillStyle = '#29190f';
    bctx.fillRect(Math.round(cx - 10), Math.round(cy - 13), 20, 14);
    bctx.fillStyle = '#8c572b';
    bctx.fillRect(Math.round(cx - 9), Math.round(cy - 12), 18, 12);
    bctx.fillStyle = '#c89e4e';
    bctx.fillRect(Math.round(cx - 9), Math.round(cy - 7), 18, 2);
    bctx.fillRect(Math.round(cx - 2), Math.round(cy - 8), 4, 4);

    // Red silk loot pouch + jade ceramic vases
    bctx.fillStyle = '#b8322c';
    bctx.beginPath();
    bctx.arc(cx - 15, cy - 2, 5, 0, Math.PI * 2);
    bctx.fill();
    bctx.fillStyle = '#9ac4b8';
    bctx.fillRect(Math.round(cx + 12), Math.round(cy - 13), 6, 11);
    bctx.fillRect(Math.round(cx + 19), Math.round(cy - 9), 5, 7);
  }

  // 7. Purple Crystal Pedestal on Sanctum North-West corner (matching reference!)
  {
    drawIsoPrism(bctx, 6.1, 0.1, 26, 6, '#5f7784', '#384c57', '#25353e', '#86a2b0', 0.8);
    const [vcx, vcy] = toIso(6.5, 0.5, 33);
    drawCrystalCluster(bctx, vcx, vcy, '#3b1c5e', '#b25cff', '#f4dcff', 0.85);
  }
})();

let elderMemory = createElderMemory();
let run = createRun(map, elderMemory);
let lastStatus = run.status;
let lastHasRelic = run.player.hasRelic;
let lastDamageTick = run.damageTick;
let lastEventTick = run.eventTick;
let lastFrameTime = performance.now();
let revealTimer = 0;
let modalShown = false;
let shakeTrauma = 0;
let damageFlashTimer = 0; // light red edge flash when taking damage
let visualClock = 0;
let stealthBurst = null;
const sparks = [];
const floatTexts = []; // { x, y, z, text, color, life, maxLife }

// Gentle ambient drifting Wuxia spirit embers rising from the misty abyss
const ambientMotes = Array.from({ length: 18 }, (_, i) => ({
  x: (i * 53) % canvas.width,
  y: (i * 37) % canvas.height,
  speed: 8 + (i % 5) * 3,
  phase: i * 0.9,
  gold: i % 3 === 0,
}));

const heldKeys = new Set();

// Screen-aligned isometric WASD: Up moves visually UP, Right moves visually RIGHT!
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
    z: elevationAt(x, y) + 34,
    text,
    color,
    life: 1.0,
    maxLife: 1.0,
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
  const res = triggerAttack(run);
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
  syncHud();
}

function resetElder() {
  elderMemory = createElderMemory();
  startNextRun();
}

// Flickering Jade-Flame Braziers matching the reference's eerie emerald torches
function drawBrazier(tx, ty) {
  const z = tileElevation(tx, ty);
  const [cx, cy] = toIso(tx + 0.5, ty + 0.5, z + 6);
  const flick = Math.sin(visualClock * 9 + tx * 2.1 + ty);

  // Stone pedestal & bowl
  ctx.fillStyle = '#243540';
  ctx.fillRect(Math.round(cx - 6), Math.round(cy - 6), 12, 10);
  ctx.fillStyle = '#5e7682';
  ctx.fillRect(Math.round(cx - 8), Math.round(cy - 9), 16, 4);

  const glowR = 32 + flick * 3;
  const grad = ctx.createRadialGradient(cx, cy - 14, 2, cx, cy - 14, glowR);
  grad.addColorStop(0, 'rgba(130, 255, 220, 0.52)');
  grad.addColorStop(0.5, 'rgba(64, 214, 172, 0.16)');
  grad.addColorStop(1, 'rgba(64, 214, 172, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy - 14, glowR, 0, Math.PI * 2);
  ctx.fill();

  const fy = Math.round(cy - 20 - flick * 1.5);
  ctx.fillStyle = '#38d9a9';
  ctx.fillRect(Math.round(cx - 4), fy, 8, 10);
  ctx.fillStyle = '#9bfae0';
  ctx.fillRect(Math.round(cx - 2), fy + 1, 4, 7);
  ctx.fillStyle = '#eafffa';
  ctx.fillRect(Math.round(cx - 1), fy + 3, 2, 4);
}

// Ornate Chinese Paifang Archway with upturned eaves, golden plaque & swaying crimson lanterns
function drawToriiGate() {
  const z = tileElevation(5, 2);
  const [lx, ly] = toIso(5.05, 1.85, z);
  const [rx, ry] = toIso(5.05, 2.95, z);
  const mx = (lx + rx) / 2;
  const my = (ly + ry) / 2;
  const sway = Math.sin(visualClock * 2.8) * 1.6;

  ctx.save();
  // Lacquered vermilion-brown timber pillars
  ctx.fillStyle = '#241412';
  ctx.fillRect(Math.round(lx - 4), Math.round(ly - 44), 7, 44);
  ctx.fillRect(Math.round(rx - 4), Math.round(ry - 44), 7, 44);
  ctx.fillStyle = '#732924';
  ctx.fillRect(Math.round(lx - 3), Math.round(ly - 43), 5, 42);
  ctx.fillRect(Math.round(rx - 3), Math.round(ry - 43), 5, 42);

  // Curved upturned Chinese Paifang eaves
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

  // Secondary lacquered beam + golden plaque
  ctx.strokeStyle = '#852e28';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(lx - 2, ly - 33);
  ctx.lineTo(rx + 2, ry - 33);
  ctx.stroke();

  ctx.fillStyle = '#1d140e';
  ctx.fillRect(Math.round(mx - 8), Math.round(my - 40), 16, 9);
  ctx.strokeStyle = '#e3bc64';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(Math.round(mx - 8), Math.round(my - 40), 16, 9);
  ctx.fillStyle = '#f5d98e';
  ctx.fillRect(Math.round(mx - 4), Math.round(my - 36), 8, 2);

  // Hanging swaying crimson silk lanterns
  for (const [hx, hy] of [
    [lx + 6, ly - 31],
    [rx - 6, ry - 31],
  ]) {
    const lGlow = ctx.createRadialGradient(hx + sway, hy + 8, 1, hx + sway, hy + 8, 16);
    lGlow.addColorStop(0, 'rgba(255, 118, 72, 0.55)');
    lGlow.addColorStop(1, 'rgba(255, 92, 52, 0)');
    ctx.fillStyle = lGlow;
    ctx.beginPath();
    ctx.arc(hx + sway, hy + 8, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#d9382e';
    ctx.fillRect(Math.round(hx - 3 + sway), Math.round(hy + 3), 6, 8);
    ctx.fillStyle = '#ffcf70';
    ctx.fillRect(Math.round(hx - 2 + sway), Math.round(hy + 2), 4, 2);
    ctx.fillRect(Math.round(hx - 1 + sway), Math.round(hy + 11), 2, 4);
  }
  ctx.restore();
}

// Glowing Emerald Cavern Exit Portal at top-center (2, 1)
function drawExitPortal() {
  const [ex, ey] = map.exit;
  const z = tileElevation(ex, ey);
  const open = run.player.hasRelic;
  const pulse = 0.86 + Math.sin(visualClock * 4.5) * 0.14;
  const [cx, cy] = toIso(ex + 0.5, ey + 0.5, z);

  // Carved arched stone cavern gateway
  ctx.save();
  ctx.fillStyle = '#31444f';
  ctx.beginPath();
  ctx.arc(cx, cy - 22, 19, Math.PI, 0);
  ctx.lineTo(cx + 19, cy + 2);
  ctx.lineTo(cx - 19, cy + 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#162229';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner luminous jade portal opening (always softly glowing; intensifies once relic stolen!)
  const grad = ctx.createRadialGradient(cx, cy - 14, 2, cx, cy - 14, (open ? 36 : 22) * pulse);
  grad.addColorStop(0, open ? 'rgba(235, 255, 246, 1)' : 'rgba(190, 255, 228, 0.8)');
  grad.addColorStop(0.5, open ? 'rgba(84, 240, 186, 0.72)' : 'rgba(68, 196, 152, 0.42)');
  grad.addColorStop(1, 'rgba(68, 196, 152, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy - 14, (open ? 36 : 22) * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = open ? '#d4fff0' : '#7ae3be';
  ctx.beginPath();
  ctx.arc(cx, cy - 21, 13, Math.PI, 0);
  ctx.lineTo(cx + 13, cy + 1);
  ctx.lineTo(cx - 13, cy + 1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = open ? '#b8ffea' : '#96c9b8';
  ctx.strokeStyle = '#0d1920';
  ctx.lineWidth = 3;
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.strokeText(open ? 'ESCAPE PORTAL' : 'EXIT PORTAL', cx, cy - 45);
  ctx.fillText(open ? 'ESCAPE PORTAL' : 'EXIT PORTAL', cx, cy - 45);
  ctx.restore();
}

// Distinct Elder Trap Seals: Blood-Silk (damage, crimson) | Bell-Stun (alarm, amber) | Mire-Bind (slow, violet)
function drawTripwireRune(wire) {
  const z = tileElevation(wire.x, wire.y);
  const pulse = 0.78 + Math.sin(visualClock * 5 + wire.x) * 0.22;
  const [cx, cy] = toIso(wire.x + 0.5, wire.y + 0.5, z + 0.5);

  const palette =
    wire.trapKind === 'alarm'
      ? { glow: '255, 190, 59', fill: 'rgba(240, 175, 45, 0.26)', border: '#ffd670', glyph: '#fff0b3' }
      : wire.trapKind === 'slow'
        ? { glow: '182, 107, 255', fill: 'rgba(155, 76, 235, 0.28)', border: '#d89eff', glyph: '#f0d4ff' }
        : { glow: '255, 90, 110', fill: 'rgba(225, 58, 78, 0.28)', border: '#ff7d8d', glyph: '#ffd4da' };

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
    // Concentric resonating bronze-bell rings
    ctx.beginPath();
    ctx.ellipse(cx, cy, 14, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, 7, 3.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (wire.trapKind === 'slow') {
    // Spirit-mire snare spiral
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
    // Blood-silk crossed blade wire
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

// Giant Cyan Spirit Crystal on Carved Jade Lotus Pedestal (Relic centerpiece!)
function drawRelicActor() {
  const [rx, ry] = map.relic;
  const z = tileElevation(rx, ry);

  // Two-tier carved stone & jade lotus pedestal
  drawIsoPrism(ctx, rx + 0.04, ry + 0.04, z, 5, '#68828f', '#3c515c', '#263640', '#8faab8', 0.92);
  drawIsoPrism(ctx, rx + 0.18, ry + 0.18, z + 5, 5, '#63deb8', '#2e9c80', '#1d6958', '#b8ffea', 0.64);

  if (!run.player.hasRelic) {
    const hover = Math.sin(visualClock * 3.5) * 3.5;
    const [cx, cy] = toIso(rx + 0.5, ry + 0.5, z + 22 + hover);

    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 40);
    glow.addColorStop(0, 'rgba(205, 255, 255, 0.88)');
    glow.addColorStop(0.45, 'rgba(72, 224, 220, 0.34)');
    glow.addColorStop(1, 'rgba(72, 224, 220, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 40, 0, Math.PI * 2);
    ctx.fill();

    ctx.drawImage(sprites.relicCrystal, Math.round(cx - 24), Math.round(cy - 22), 48, 48);
  }
}

function drawGuardActor(g) {
  const z = elevationAt(g.x, g.y);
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

  // Halberd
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

  // Guard sprite
  ctx.drawImage(sprite, Math.round(cx - 22), Math.round(cy - 36 + bob), 44, 44);

  // Warm amber lantern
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
    // Crackling Jade-Thunder stun arcs & dizzy sparks above stunned guard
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

function drawPlayerActor() {
  const z = elevationAt(run.player.x, run.player.y);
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

  // Cyan Qi-sword blade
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

  // Player trap status indicators (Bell-Stun rings / Mire-Slow ring)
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

// Sky-splitting Jade Lightning bolt helper
function drawLightningBolt(x0, y0, x1, y1, alpha) {
  const segs = 6;
  const pts = [[x0, y0]];
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const jitter = (i % 2 === 0 ? 1 : -1) * (10 + Math.sin(visualClock * 60 + i * 3) * 6);
    pts.push([x0 + (x1 - x0) * t + jitter, y0 + (y1 - y0) * t]);
  }
  pts.push([x1, y1]);

  ctx.save();
  ctx.strokeStyle = `rgba(110, 245, 255, ${alpha * 0.8})`;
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

function renderMap() {
  ctx.imageSmoothingEnabled = false;
  ctx.save();

  if (shakeTrauma > 0) {
    const mag = shakeTrauma * shakeTrauma * 7;
    ctx.translate(Math.sin(visualClock * 38) * mag, Math.cos(visualClock * 47) * mag);
  }

  // 1. Baked Wuxia mountains, pagoda, waterfalls, floating stone tiers, arched bridge & chains
  ctx.drawImage(backdropCanvas, 0, 0);

  // Subtle drifting spirit embers in the abyss mist
  for (const m of ambientMotes) {
    const my = (m.y - visualClock * m.speed + canvas.height * 20) % canvas.height;
    const mx = m.x + Math.sin(visualClock * 1.4 + m.phase) * 10;
    const alpha = 0.22 + Math.sin(visualClock * 2.5 + m.phase) * 0.14;
    ctx.fillStyle = m.gold ? `rgba(255, 214, 120, ${alpha})` : `rgba(130, 248, 224, ${alpha})`;
    ctx.fillRect(Math.round(mx), Math.round(my), 3, 3);
  }

  // 2. Floor-projected Elder trap seals
  for (const wire of run.tripwires) drawTripwireRune(wire);

  // 3. Floor-projected crimson guard vision cones (disabled while stunned by Jade Thunder!)
  for (const g of run.guards) {
    if (!g.alive || g.stunTimer > 0) continue;
    const isKiller = run.status === 'lost' && run.caughtBy?.guardId === g.id;
    const poly = getGuardVisionPolygon(map, g, 22);
    ctx.beginPath();
    poly.forEach(([vx, vy], i) => {
      const vz = elevationAt(vx, vy) + 1;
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

    // Subtle pulsing "Last Seen" tracking reticle when guard lost sight & is investigating
    if ((g.state === 'investigate' || g.state === 'search') && g.lastKnown) {
      const lz = elevationAt(g.lastKnown.x, g.lastKnown.y) + 1;
      const [lx, ly] = toIso(g.lastKnown.x, g.lastKnown.y, lz);
      const [gx, gy] = toIso(g.x, g.y, elevationAt(g.x, g.y) + 2);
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

  // 4. Floor-projected 90-degree Qi-Blade slash crescent
  if (run.lastSlash) {
    const s = run.lastSlash;
    const sz = elevationAt(s.x, s.y) + 9;
    const alpha = Math.max(0, s.timer / METRICS.attackArcDuration);
    const [ox, oy] = toIso(s.x, s.y, sz);
    const segs = 14;
    const a0 = s.angle - METRICS.attackArcHalfAngle;
    const a1 = s.angle + METRICS.attackArcHalfAngle;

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
    ctx.fillStyle = s.hitCount > 0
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
    ctx.strokeStyle = s.hitCount > 0
      ? `rgba(255, 244, 185, ${alpha})`
      : `rgba(195, 252, 255, ${alpha})`;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();
  }

  // 5. Painter's-algorithm depth sort: Portal, Torii, Braziers, Relic, Guards, Player & front balustrades
  const renderQueue = [
    { depth: map.exit[0] + map.exit[1] + 0.3, draw: drawExitPortal },
    { depth: 5.05 + 2.5, draw: drawToriiGate },
    { depth: 1 + 5 + 0.4, draw: () => drawBrazier(1, 5) },
    { depth: 9 + 0 + 0.4, draw: () => drawBrazier(9, 0) },
    { depth: map.relic[0] + map.relic[1] + 0.9, draw: drawRelicActor },
    { depth: run.player.x + run.player.y + 0.15, draw: drawPlayerActor },
    ...run.guards.map((g) => ({ depth: g.x + g.y + 0.15, draw: () => drawGuardActor(g) })),
  ];

  // Delicate foreground balustrades along front-facing platform rims (never obscure actors!)
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (isWall(map, x, y) || isStairTile(x, y)) continue;
      const ch = tileAt(map, x, y);
      if (ch === 'V') continue;
      const z = tileElevation(x, y);
      if (isWall(map, x, y + 1)) {
        renderQueue.push({
          depth: x + y + 1.45,
          draw: () => drawBalustradeEdge(ctx, x, y + 1, x + 1, y + 1, z, 9),
        });
      }
      if (isWall(map, x + 1, y)) {
        renderQueue.push({
          depth: x + y + 1.45,
          draw: () => drawBalustradeEdge(ctx, x + 1, y, x + 1, y + 1, z, 9),
        });
      }
    }
  }

  renderQueue.sort((a, b) => a.depth - b.depth);
  for (const item of renderQueue) item.draw();

  // 6. Relic Jade Thunder AoE shockwave & sky-to-ground lightning bolts!
  if (run.lastThunder) {
    const th = run.lastThunder;
    const frac = Math.max(0, th.timer / METRICS.relicThunderVfxDuration);
    const expand = 1 - frac;
    const tz = elevationAt(th.x, th.y) + 2;
    const [tx, ty] = toIso(th.x, th.y, tz);

    // Expanding isometric shockwave ring across exact 3.1-tile AoE radius
    const rx = METRICS.relicThunderRadius * ISO_HW * (0.35 + expand * 0.65);
    const ry = METRICS.relicThunderRadius * ISO_HH * (0.35 + expand * 0.65);
    ctx.save();
    ctx.fillStyle = `rgba(116, 245, 255, ${frac * 0.22})`;
    ctx.beginPath();
    ctx.ellipse(tx, ty, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(210, 255, 255, ${frac * 0.95})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(tx, ty, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Jagged lightning bolts striking around the player + directly onto every stunned guard
    const strikePoints =
      th.targets.length > 0
        ? th.targets
        : [
            { x: th.x + 1.4, y: th.y - 0.6 },
            { x: th.x - 1.4, y: th.y + 0.6 },
            { x: th.x, y: th.y - 1.5 },
          ];
    for (const pt of strikePoints) {
      const [bx, by] = toIso(pt.x, pt.y, elevationAt(pt.x, pt.y) + 6);
      drawLightningBolt(bx + 18, 0, bx, by, frac);
    }
  }

  // 7. Stealth mist ring, sparks & floating status callouts
  if (stealthBurst) {
    const p = Math.min(1, stealthBurst.t / 0.3);
    const sz = elevationAt(stealthBurst.x, stealthBurst.y) + 8;
    const [sx, sy] = toIso(stealthBurst.x, stealthBurst.y, sz);
    ctx.strokeStyle = `rgba(124, 247, 255, ${(1 - p) * 0.85})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(sx, sy, (0.4 + p * 1.1) * ISO_HW, (0.4 + p * 1.1) * ISO_HH, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const sp of sparks) {
    const a = Math.max(0, sp.life / sp.maxLife);
    const sz = elevationAt(sp.x, sp.y) + 12;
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

  // 8. Death callout beam & ring before modal opens
  if (run.status === 'lost' && run.caughtBy) {
    const pz = elevationAt(run.player.x, run.player.y) + 12;
    const [px, py] = toIso(run.player.x, run.player.y, pz);
    const pulse = 1 + Math.sin(visualClock * 18) * 0.2;

    if (run.caughtBy.type === 'guard') {
      const gz = elevationAt(run.caughtBy.x, run.caughtBy.y) + 12;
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

    ctx.strokeStyle = run.caughtBy.type === 'tripwire' ? '#ff697a' : '#ff574d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, 20 * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  // Light red edge flash whenever player takes a hit (unshaken screen-space overlay)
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
    thunderBtn.textContent = 'Need Crystal [E]';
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
}

function syncHud() {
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
    objectiveBadge.textContent = 'ESCAPE TO CAVERN PORTAL';
    objectiveBadge.className = 'objective-pill escape';
  } else {
    objectiveBadge.textContent = 'STEAL THE JADE CRYSTAL';
    objectiveBadge.className = 'objective-pill';
  }

  elderLineEl.textContent = elderMemory.lastLine
    ? `The Elder: "${elderMemory.lastLine}"`
    : 'The Elder studies your first footsteps from the shadows...';

  if (run.status === 'playing' || !modalShown) {
    resultOverlay.hidden = true;
    return;
  }

  resultOverlay.hidden = false;
  if (run.status === 'won') {
    resultTitle.textContent = 'CRYSTAL STOLEN — ESCAPED';
    resultTitle.className = 'won';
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
    <div><strong>Run Summary:</strong> ${run.elapsed.toFixed(1)}s · ${s.uniqueTiles} tiles · Ledge ${s.ventsUsed} · Bridge ${s.shortcutsUsed} · Rail-hug ${Math.round(s.wallHugRatio * 100)}%</div>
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
            : ev.kind === 'slow'
              ? '#dca3ff'
              : '#9cf8ff';
      spawnFloatText(ev.x, ev.y, ev.text, color);
    }
    if (run.player.hasRelic !== lastHasRelic || run.status !== lastStatus) {
      lastHasRelic = run.player.hasRelic;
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
restartBtn.addEventListener('click', startNextRun);
resetElderBtn.addEventListener('click', resetElder);
resetElderModalBtn.addEventListener('click', resetElder);

syncHud();
requestAnimationFrame(frame);
