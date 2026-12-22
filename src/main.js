import {
  METRICS,
  parseMap,
  createElderMemory,
  createRun,
  tickRun,
  getGuardVisionPolygon,
} from './core.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const runLabel = document.getElementById('runLabel');
const timeLabel = document.getElementById('timeLabel');
const objectiveBadge = document.getElementById('objectiveBadge');
const elderLineEl = document.getElementById('elderLine');
const counterCountEl = document.getElementById('counterCount');

const resultOverlay = document.getElementById('resultOverlay');
const resultTitle = document.getElementById('resultTitle');
const modalElderLine = document.getElementById('modalElderLine');
const modalMeta = document.getElementById('modalMeta');
const nextRunBtn = document.getElementById('nextRunBtn');
const restartBtn = document.getElementById('restartBtn');
const resetElderBtn = document.getElementById('resetElderBtn');
const resetElderModalBtn = document.getElementById('resetElderModalBtn');

const T = METRICS.tileSize;
const REVEAL_DURATION = 0.85; // seconds to show death/win moment before modal opens
const map = parseMap();
let elderMemory = createElderMemory();
let run = createRun(map, elderMemory);
let lastStatus = run.status;
let lastHasRelic = run.player.hasRelic;
let lastFrameTime = performance.now();
let revealTimer = 0;
let modalShown = false;
let shakeTrauma = 0;
let shakeClock = 0;

const heldKeys = new Set();

function readInput() {
  let x = 0;
  let y = 0;
  if (heldKeys.has('ArrowLeft') || heldKeys.has('KeyA')) x -= 1;
  if (heldKeys.has('ArrowRight') || heldKeys.has('KeyD')) x += 1;
  if (heldKeys.has('ArrowUp') || heldKeys.has('KeyW')) y -= 1;
  if (heldKeys.has('ArrowDown') || heldKeys.has('KeyS')) y += 1;
  return { x, y };
}

function startNextRun() {
  run = createRun(map, elderMemory);
  lastStatus = run.status;
  lastHasRelic = run.player.hasRelic;
  revealTimer = 0;
  modalShown = false;
  shakeTrauma = 0;
  heldKeys.clear();
  resultOverlay.hidden = true;
  syncHud();
}

function resetElder() {
  elderMemory = createElderMemory();
  startNextRun();
}

function renderMap() {
  ctx.imageSmoothingEnabled = false;
  ctx.save();

  // Decaying trauma^2 camera offset shake (visual only)
  if (shakeTrauma > 0) {
    const mag = shakeTrauma * shakeTrauma * 6;
    const ox = Math.sin(shakeClock * 38) * mag;
    const oy = Math.cos(shakeClock * 47) * mag;
    ctx.translate(ox, oy);
  }

  ctx.fillStyle = '#0c1015';
  ctx.fillRect(-10, -10, canvas.width + 20, canvas.height + 20);

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const ch = map.grid[y][x];
      const px = x * T;
      const py = y * T;

      if (ch === '#') {
        ctx.fillStyle = '#252f3b';
        ctx.fillRect(px, py, T, T);
        ctx.fillStyle = '#334152';
        ctx.fillRect(px, py, T, 4);
        ctx.fillRect(px, py, 4, T);
        ctx.fillStyle = '#182029';
        ctx.fillRect(px, py + T - 4, T, 4);
        continue;
      }

      ctx.fillStyle = (x + y) % 2 === 0 ? '#151b22' : '#131920';
      ctx.fillRect(px, py, T, T);

      if (ch === 'V') {
        ctx.fillStyle = '#193542';
        ctx.fillRect(px + 2, py + 2, T - 4, T - 4);
        ctx.fillStyle = '#3f9db5';
        for (let gy = 6; gy < T - 4; gy += 6) {
          ctx.fillRect(px + 5, py + gy, T - 10, 2);
        }
      } else if (ch === 'S') {
        ctx.fillStyle = '#362718';
        ctx.fillRect(px + 2, py + 2, T - 4, T - 4);
        ctx.fillStyle = '#d48c46';
        ctx.fillRect(px + 6, py + 14, T - 12, 4);
      } else if (ch === 'P') {
        ctx.strokeStyle = '#3f6e8c';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 4, py + 4, T - 8, T - 8);
      } else if (ch === 'E') {
        ctx.fillStyle = run.player.hasRelic ? '#1f5443' : '#1b2b27';
        ctx.fillRect(px + 2, py + 2, T - 4, T - 4);
        ctx.strokeStyle = run.player.hasRelic ? '#4fd1a5' : '#355c50';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 4, py + 4, T - 8, T - 8);
        ctx.fillStyle = run.player.hasRelic ? '#a3ffe0' : '#4a7a6c';
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('E', px + T / 2, py + T / 2 + 1);
      }
    }
  }

  // Smooth wall-occluded guard vision cones
  for (const g of run.guards) {
    const isKiller = run.status === 'lost' && run.caughtBy?.guardId === g.id;
    const poly = getGuardVisionPolygon(map, g, 20);
    ctx.beginPath();
    poly.forEach(([vx, vy], i) => {
      const sx = vx * T;
      const sy = vy * T;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.fillStyle = isKiller ? 'rgba(255, 68, 68, 0.52)' : 'rgba(224, 90, 90, 0.25)';
    ctx.fill();
    ctx.strokeStyle = isKiller ? 'rgba(255, 190, 120, 0.95)' : 'rgba(224, 90, 90, 0.55)';
    ctx.lineWidth = isKiller ? 2.5 : 1.5;
    ctx.stroke();
  }

  // Elder tripwires
  for (const wire of run.tripwires) {
    const px = wire.x * T;
    const py = wire.y * T;
    ctx.strokeStyle = '#ff4d94';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 4);
    ctx.lineTo(px + T - 4, py + T - 4);
    ctx.moveTo(px + T - 4, py + 4);
    ctx.lineTo(px + 4, py + T - 4);
    ctx.stroke();

    ctx.fillStyle = '#ffd1e3';
    ctx.fillRect(px + 3, py + 3, 4, 4);
    ctx.fillRect(px + T - 7, py + T - 7, 4, 4);
  }

  // Relic (if still on pedestal)
  if (!run.player.hasRelic) {
    const [rx, ry] = map.relic;
    const cx = (rx + 0.5) * T;
    const cy = (ry + 0.5) * T;
    const pulse = 1 + Math.sin(run.elapsed * 5) * 0.08;
    ctx.fillStyle = 'rgba(240, 195, 94, 0.22)';
    ctx.beginPath();
    ctx.arc(cx, cy, 11 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f0c35e';
    ctx.fillRect(Math.round(cx - 6), Math.round(cy - 8), 12, 16);
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(Math.round(cx - 3), Math.round(cy - 5), 6, 5);
  }

  // Guards (smooth sub-tile position)
  for (const g of run.guards) {
    const cx = g.x * T;
    const cy = g.y * T;
    const r = METRICS.guardRadius * T;

    ctx.fillStyle = '#b83737';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff8080';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
    ctx.fill();

    // Facing indicator
    ctx.fillStyle = '#fff0b3';
    ctx.beginPath();
    ctx.arc(
      cx + Math.cos(g.angle) * (r * 0.72),
      cy + Math.sin(g.angle) * (r * 0.72),
      2.5,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  // Player (smooth sub-tile position)
  {
    const cx = run.player.x * T;
    const cy = run.player.y * T;
    const r = METRICS.playerRadius * T;

    if (run.player.hasRelic) {
      ctx.strokeStyle = '#f0c35e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = '#258fb8';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#56d6ff';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e6fbff';
    ctx.beginPath();
    ctx.arc(
      cx + run.player.facingX * (r * 0.55),
      cy + run.player.facingY * (r * 0.55),
      2.2,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  // Death / win visual callout so the player clearly sees what happened before the modal
  if (run.status === 'lost' && run.caughtBy) {
    const px = run.player.x * T;
    const py = run.player.y * T;
    const pulse = 1 + Math.sin(shakeClock * 18) * 0.2;

    if (run.caughtBy.type === 'guard') {
      const gx = run.caughtBy.x * T;
      const gy = run.caughtBy.y * T;

      // Detection beam from killer guard to player
      ctx.strokeStyle = '#ffdf70';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.setLineDash([]);

      // Alert "!" above spotting guard
      ctx.fillStyle = '#ff4d4d';
      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('!', gx, gy - 14);
    }

    // Impact ring around caught player
    ctx.strokeStyle = run.caughtBy.type === 'tripwire' ? '#ff4d94' : '#ff4d4d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, 14 * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function syncHud() {
  runLabel.textContent = `Run #${run.runNumber}`;
  timeLabel.textContent = `Time: ${run.elapsed.toFixed(1)}s`;

  if (run.player.hasRelic) {
    objectiveBadge.textContent = 'ESCAPE TO EXIT';
    objectiveBadge.className = 'badge escape';
  } else {
    objectiveBadge.textContent = 'STEAL RELIC';
    objectiveBadge.className = 'badge objective';
  }

  elderLineEl.textContent = elderMemory.lastLine
    ? `The Elder: "${elderMemory.lastLine}"`
    : 'The Elder studies your first footsteps...';
  counterCountEl.textContent = `Counters: ${elderMemory.activeCounters.length}`;

  if (run.status === 'playing' || !modalShown) {
    resultOverlay.hidden = true;
    return;
  }

  resultOverlay.hidden = false;
  if (run.status === 'won') {
    resultTitle.textContent = 'RELIC STOLEN — ESCAPED';
    resultTitle.className = 'won';
  } else if (run.loseReason === 'tripwire') {
    resultTitle.textContent = 'CAUGHT — ELDER TRIPWIRE';
    resultTitle.className = 'lost';
  } else {
    resultTitle.textContent = 'CAUGHT — GUARD SIGHTLINE';
    resultTitle.className = 'lost';
  }

  modalElderLine.textContent = `"${run.elderLine}"`;

  const s = run.summary;
  const counterText = run.elderCounter
    ? `${run.elderCounter.label} (${run.elderCounter.type === 'tripwire' ? 'Tripwire' : 'Guard Move'})`
    : 'No new counter (map already guarded)';

  modalMeta.innerHTML = `
    <div><strong>Next Run Change:</strong> ${counterText}</div>
    <div><strong>Top Habit:</strong> ${s.topHabit.replace('_', ' ')}</div>
    <div><strong>Run Summary:</strong> ${run.elapsed.toFixed(1)}s · ${s.uniqueTiles} tiles · Vents ${s.ventsUsed} · Shortcuts ${s.shortcutsUsed} · Wall-hug ${Math.round(s.wallHugRatio * 100)}%</div>
  `;
  nextRunBtn.focus();
}

function frame(now) {
  const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
  lastFrameTime = now;
  shakeClock += dt;
  if (shakeTrauma > 0) shakeTrauma = Math.max(0, shakeTrauma - dt * 2.4);

  if (run.status === 'playing') {
    tickRun(run, readInput(), dt, elderMemory);
    timeLabel.textContent = `Time: ${run.elapsed.toFixed(1)}s`;
    if (run.player.hasRelic !== lastHasRelic || run.status !== lastStatus) {
      lastHasRelic = run.player.hasRelic;
      lastStatus = run.status;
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

  heldKeys.add(e.code);
});

window.addEventListener('keyup', (e) => {
  heldKeys.delete(e.code);
});

window.addEventListener('blur', () => {
  heldKeys.clear();
});

nextRunBtn.addEventListener('click', startNextRun);
restartBtn.addEventListener('click', startNextRun);
resetElderBtn.addEventListener('click', resetElder);
resetElderModalBtn.addEventListener('click', resetElder);

syncHud();
requestAnimationFrame(frame);
