import assert from 'node:assert/strict';
import {
  parseMap,
  createElderMemory,
  createRun,
  tickRun,
  validateLayout,
  getGuardVisionPolygon,
  adaptElder,
} from '../src/core.js';

const map = parseMap();

// Step 1 & 6: Base map solvability & anti-deadlock checks
assert.equal(validateLayout(map, []), true, 'Base map must be solvable');
assert.equal(
  validateLayout(map, [{ x: 8, y: 5 }, { x: 8, y: 7 }]),
  false,
  'Blocking both entrances to relic must be rejected',
);
assert.equal(
  validateLayout(map, [{ x: 15, y: 5 }, { x: 15, y: 7 }, { x: 14, y: 6 }]),
  false,
  'Sealing exit must be rejected',
);

// Helper: smoothly steer player through tile waypoints (or wait objects `{ wait: sec }`) in real time
function walkWaypoints(run, elder, steps, maxSeconds = 25) {
  const dt = 1 / 60;
  let elapsed = 0;
  for (const step of steps) {
    if (step.wait) {
      let w = 0;
      while (run.status === 'playing' && w < step.wait) {
        tickRun(run, { x: 0, y: 0 }, dt, elder);
        w += dt;
        elapsed += dt;
      }
      continue;
    }
    const [tx, ty] = step;
    const gx = tx + 0.5;
    const gy = ty + 0.5;
    while (run.status === 'playing' && elapsed < maxSeconds) {
      const dx = gx - run.player.x;
      const dy = gy - run.player.y;
      if (Math.hypot(dx, dy) < 0.09) break;
      tickRun(run, { x: dx, y: dy }, dt, elder);
      elapsed += dt;
    }
    if (run.status !== 'playing') break;
  }
  return run;
}

// Guards patrol continuously and turn smoothly at corners (no instant 90-deg snap)
{
  const elder = createElderMemory();
  const run = createRun(map, elder);
  const startY = run.guards[0].y;
  let prevAngle = run.guards[0].angle;
  let sawGradualTurn = false;
  let maxSingleFrameDelta = 0;

  for (let i = 0; i < 120; i++) {
    tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
    let delta = Math.abs(run.guards[0].angle - prevAngle);
    if (delta > Math.PI) delta = Math.PI * 2 - delta;
    if (delta > 0.001 && delta < 0.2) sawGradualTurn = true;
    if (delta > maxSingleFrameDelta) maxSingleFrameDelta = delta;
    prevAngle = run.guards[0].angle;
  }

  assert.notEqual(run.guards[0].y, startY, 'Guards must move while player stands still');
  assert.equal(run.player.x, map.start[0] + 0.5, 'Idle player must stay put');
  assert.equal(sawGradualTurn, true, 'Guard must rotate gradually over multiple frames at corners');
  assert.ok(maxSingleFrameDelta < 0.1, `Guard must not snap angles (max delta=${maxSingleFrameDelta})`);
}

// Step 1, 2, 3, 4, 5, 7: Smooth real-time stealth win via North Vent -> Relic -> Exit, then Elder counters it
{
  const elder = createElderMemory();
  const run1 = createRun(map, elder);
  const ventRoute = [
    [1, 1], [7, 1], [7, 3], { wait: 1.7 }, [7, 4], [8, 4], [8, 6], // time guards, grab relic
    [8, 4], [9, 4], [9, 1], [15, 1], [15, 6], // escape via north vent
  ];

  walkWaypoints(run1, elder, ventRoute);
  assert.equal(run1.player.hasRelic, true, 'Player should grab relic');
  assert.equal(run1.status, 'won', `Player should sneak past guards and win, got ${run1.status} (${run1.loseReason})`);
  assert.ok(run1.summary.ventsUsed >= 6, 'Run logger should record vents used');
  assert.equal(run1.summary.topHabit, 'vents', 'Top habit should be vents');
  assert.equal(run1.elderCounter?.id, 'vent_wire_west', 'Elder counters vents with vent tripwire');
  assert.equal(run1.elderLine, run1.elderCounter.line, 'Post-run line matches counter');

  // Repeating the same vent route hits the Elder's tripwire on Run 2
  const run2 = createRun(map, elder);
  walkWaypoints(run2, elder, ventRoute);
  assert.equal(run2.status, 'lost', 'Repeating countered vent route must fail');
  assert.equal(run2.loseReason, 'tripwire', 'Loss reason should be tripwire');
  assert.equal(run2.elderCounter?.id, 'vent_guard', 'Second vent counter moves guard to North Vent');
  assert.equal(validateLayout(map, run2.tripwires), true, 'Layout remains solvable');
}

// Step 3: Guard vision cone catches player walking into central hall
{
  const elder = createElderMemory();
  const run = createRun(map, elder);
  walkWaypoints(run, elder, [[3, 6], [3, 7], { wait: 1.5 }], 5);
  assert.equal(run.status, 'lost', 'Walking into guard vision cone should lose');
  assert.equal(run.loseReason, 'guard', 'Loss reason should be guard');
  assert.ok(run.summary && run.elderLine.length > 0, 'Loss produces habit summary and Elder line');
}

// Step 6 stress test: 10 adaptations never create an unwinnable layout
{
  const elder = createElderMemory();
  const fakeSummary = {
    steps: 15,
    uniqueTiles: 12,
    ventsUsed: 0,
    shortcutsUsed: 0,
    wallHugSteps: 12,
    wallHugRatio: 0.8,
    topHabit: 'wall_hugging',
    scores: { vents: 0, shortcuts: 0, wall_hugging: 18, route_repeat: 2 },
    hotTiles: [{ x: 8, y: 5, count: 4 }, { x: 8, y: 7, count: 4 }, { x: 1, y: 4, count: 3 }],
    hotWallTiles: [{ x: 8, y: 5, count: 4 }, { x: 8, y: 7, count: 4 }, { x: 1, y: 4, count: 3 }],
  };
  for (let i = 0; i < 10; i++) {
    adaptElder(map, elder, fakeSummary);
    const r = createRun(map, elder);
    assert.equal(validateLayout(map, r.tripwires), true, `Layout at iteration ${i} must stay solvable`);
    for (const g of r.guards) {
      assert.ok(getGuardVisionPolygon(map, g).length > 3, 'Vision polygon computes cleanly');
    }
  }
}

console.log('ALL REAL-TIME CORE MECHANICS CHECKS PASSED');
