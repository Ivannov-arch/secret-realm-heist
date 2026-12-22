import assert from 'node:assert/strict';
import {
  METRICS,
  parseMap,
  createElderMemory,
  createRun,
  tickRun,
  activateStealth,
  triggerAttack,
  triggerRelicThunder,
  validateLayout,
  getGuardVisionPolygon,
  adaptElder,
} from '../src/core.js';

const map = parseMap();

// Step 1 & 6: Floating Abyssal Sanctum solvability & anti-deadlock checks
assert.equal(validateLayout(map, []), true, 'Base map must be solvable');
assert.equal(
  validateLayout(map, [{ x: 2, y: 2 }]),
  false,
  'Blocking the sole tile below the Cavern Exit Portal must be rejected',
);
assert.equal(
  validateLayout(map, [
    { x: 5, y: 2 },
    { x: 5, y: 4 },
    { x: 6, y: 4 },
    { x: 7, y: 4 },
  ]),
  false,
  'Blocking both Torii Gate and Sanctum Stairs must be rejected',
);
assert.equal(
  validateLayout(map, [{ x: 2, y: 3 }]),
  true,
  'Single Cavern Ledge rune trap must still leave Arched Bridge open',
);

// Helper: smoothly steer player through tile waypoints in real time (60fps ticks)
function walkWaypoints(run, elder, steps, maxSeconds = 25) {
  const dt = 1 / 60;
  let elapsed = 0;
  for (const step of steps) {
    if (step.stealth) {
      activateStealth(run);
      continue;
    }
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

// Guards patrol continuously and turn smoothly at corners (no instant snap)
{
  const elder = createElderMemory();
  const run = createRun(map, elder);
  const startY = run.guards[0].y;
  let prevAngle = run.guards[0].angle;
  let sawMoved = false;
  let sawGradualTurn = false;
  let maxSingleFrameDelta = 0;

  for (let i = 0; i < 180; i++) {
    tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
    if (Math.abs(run.guards[0].y - startY) > 0.5) sawMoved = true;
    let delta = Math.abs(run.guards[0].angle - prevAngle);
    if (delta > Math.PI) delta = Math.PI * 2 - delta;
    if (delta > 0.001 && delta < 0.2) sawGradualTurn = true;
    if (delta > maxSingleFrameDelta) maxSingleFrameDelta = delta;
    prevAngle = run.guards[0].angle;
  }

  assert.equal(sawMoved, true, 'Guards must move while player stands still');
  assert.equal(run.player.x, map.start[0] + 0.5, 'Idle player must stay put');
  assert.equal(sawGradualTurn, true, 'Guard must rotate gradually over multiple frames at corners');
  assert.ok(maxSingleFrameDelta < 0.1, `Guard must not snap angles (max delta=${maxSingleFrameDelta})`);
}

// Full heist win via Cavern Ledge + Torii Gate (V) -> Relic (8,2) -> Exit Portal (2,1), then Elder counters it
{
  const elder = createElderMemory();
  const run1 = createRun(map, elder);
  // Wait for Terrace Sentinel to turn north, slip past on the west rim, steal Crystal, escape via Portal
  const ledgeRoute = [
    [3, 10], [2, 9], { stealth: true }, [1, 8], [1, 5], [2, 4], [2, 2], [5, 2], [8, 2], // slip past sentinel, grab Relic
    [5, 2], [2, 2], [2, 1], // escape into Cavern Portal!
  ];

  walkWaypoints(run1, elder, ledgeRoute);
  assert.equal(run1.player.hasRelic, true, 'Player should grab Jade Crystal relic');
  assert.equal(run1.status, 'won', `Player should complete heist and escape, got ${run1.status} (${run1.loseReason})`);
  assert.ok(run1.summary.ventsUsed >= 5, 'Run logger should record cavern ledge tiles used');
  assert.equal(run1.summary.topHabit, 'vents', 'Top habit should be vents (cavern ledge)');
  assert.equal(run1.elderCounter?.id, 'vent_wire_west', 'Elder counters cavern ledge with rune trap at (2,3)');
  assert.equal(run1.elderLine, run1.elderCounter.line, 'Post-run line matches counter');

  // Repeating the same ledge route hits the Elder's Bell-Stun alarm trap at (2,3)
  const run2 = createRun(map, elder);
  walkWaypoints(run2, elder, ledgeRoute);
  assert.equal(run2.log.tripwiresHit, 1, 'Repeating countered ledge route triggers Elder Bell-Stun trap');
  assert.equal(run2.elderCounter?.id, 'vent_guard', 'Second ledge counter moves Terrace Sentinel to Torii Gate');
  assert.equal(validateLayout(map, run2.tripwires), true, 'Layout remains solvable');
}

// Guard contact deals 1 HP + gentle knockback on BOTH hit 1 and hit 2, and NO knockback on lethal hit 3
{
  const elder = createElderMemory();
  const run = createRun(map, elder);

  // Place player and guard cleanly in open Sanctum for deterministic 3-hit verification
  run.guards[0].alive = false;
  run.player.x = 7.5;
  run.player.y = 2.0;
  run.guards[1].x = 7.5;
  run.guards[1].y = 2.1;

  // Hit 1 -> 2 HP + knockback active
  tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.equal(run.player.hp, 2, 'Hit 1 drops HP to 2');
  assert.ok(run.player.invulnTimer > 0, 'Hit 1 grants short invincibility window');
  assert.ok(run.player.kbTimer > 0, 'Hit 1 applies gentle knockback');

  // Wait out i-frames, trigger Hit 2 -> 1 HP + knockback active AGAIN
  for (let i = 0; i < 60; i++) tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  run.guards[1].x = run.player.x;
  run.guards[1].y = run.player.y + 0.1;
  tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.equal(run.player.hp, 1, 'Hit 2 drops HP to 1');
  assert.ok(run.player.kbTimer > 0, 'Hit 2 MUST also apply knockback');

  // Wait out i-frames, trigger lethal Hit 3 -> 0 HP, NO knockback on death
  for (let i = 0; i < 60; i++) tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  run.guards[1].x = run.player.x;
  run.guards[1].y = run.player.y + 0.1;
  tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.equal(run.player.hp, 0, 'Hit 3 drops HP to 0');
  assert.equal(run.status, 'lost', 'Run ends at 0 HP');
  assert.equal(run.player.kbTimer, 0, 'No knockback on lethal hit');
  assert.equal(run.loseReason, 'guard', 'Loss reason should be guard');
}

// Three distinct trap types: Blood-Silk (damage), Bell-Stun (stun + alert guards), Mire-Bind (slow)
{
  const elder = createElderMemory();
  const run = createRun(map, elder);
  run.tripwires = [
    { id: 't_dmg', x: 6, y: 1, trapKind: 'damage', label: 'Blood-Silk', triggered: false },
    { id: 't_alm', x: 7, y: 1, trapKind: 'alarm', label: 'Bell-Stun', triggered: false },
    { id: 't_slw', x: 8, y: 1, trapKind: 'slow', label: 'Mire-Bind', triggered: false },
  ];

  // Step onto Blood-Silk (damage)
  run.player.x = 6.5;
  run.player.y = 1.5;
  tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.equal(run.player.hp, 2, 'Damage trap takes 1 HP');
  assert.equal(run.tripwires[0].triggered, true, 'Damage trap disarms');

  // Step onto Bell-Stun (alarm): stuns player AND alerts guards to investigate
  run.player.x = 7.5;
  run.player.y = 1.5;
  tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.ok(run.player.stunTimer > 0.5, 'Alarm trap stuns player');
  assert.ok(
    run.guards.every((g) => g.state === 'investigate' || g.state === 'chase'),
    'Alarm trap alerts living guards to investigate',
  );

  // Step onto Mire-Bind (slow): slows movement speed
  run.player.stunTimer = 0;
  run.player.kbTimer = 0;
  run.player.x = 8.5;
  run.player.y = 1.5;
  tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.ok(run.player.slowTimer > 2.0, 'Slow trap applies slow debuff');
}

// Relic Thunder ability: locked without relic; once holding relic, stuns nearby guards in 360-deg AoE
{
  const elder = createElderMemory();
  const run = createRun(map, elder);
  assert.equal(triggerRelicThunder(run).fired, false, 'Thunder is locked before stealing relic');

  run.player.hasRelic = true;
  run.player.x = 7.5;
  run.player.y = 2.0;
  run.guards[0].x = 9.0;
  run.guards[0].y = 2.0; // dist 1.5 <= 3.1
  run.guards[1].x = 6.0;
  run.guards[1].y = 3.0; // dist ~1.8 <= 3.1

  const res = triggerRelicThunder(run);
  assert.equal(res.fired, true, 'Relic Thunder fires when holding relic');
  assert.equal(res.stunnedCount, 2, 'Thunder stuns both nearby guards around player');
  assert.equal(run.guards[0].stunTimer, METRICS.relicThunderStun, 'Guard 0 stunned for full duration');
  assert.equal(run.guards[1].stunTimer, METRICS.relicThunderStun, 'Guard 1 stunned for full duration');
  assert.equal(triggerRelicThunder(run).fired, false, 'Thunder enforces cooldown');

  // Stunned guards stay frozen and cannot damage player on contact
  const gx = run.guards[0].x;
  run.player.x = run.guards[0].x;
  run.player.y = run.guards[0].y;
  tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.equal(run.guards[0].x, gx, 'Stunned guard does not move');
  assert.equal(run.player.hp, METRICS.playerMaxHp, 'Stunned guard cannot damage player');
}

// Escaping sight makes guard track exact last-seen spot (investigate -> search -> patrol)
{
  const elder = createElderMemory();
  const run = createRun(map, elder);
  run.guards[0].alive = false; // isolate Bridge Sentinel's tracking lifecycle

  // Let Bridge Sentinel spot us at (6,9)
  walkWaypoints(run, elder, [[6, 10], [6, 9]], 5);
  for (let i = 0; i < 300 && run.guards[1].state !== 'chase'; i++) {
    tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  }
  assert.equal(run.guards[1].state, 'chase', 'Bridge Sentinel should enter chase');
  assert.equal(run.status, 'playing', 'Player stays alive when chase begins');

  // Flee back across Entry Courtyard and up to Upper-Left Terrace (2,3) out of sight
  let sawInvestigate = false;
  let sawSearch = false;
  const fleeSteps = [[5, 10], [3, 10], [2, 9], [1, 8], [1, 5], [2, 3]];
  for (const [tx, ty] of fleeSteps) {
    const gx = tx + 0.5;
    const gy = ty + 0.5;
    for (let i = 0; i < 180 && run.status === 'playing'; i++) {
      const dx = gx - run.player.x;
      const dy = gy - run.player.y;
      if (Math.hypot(dx, dy) < 0.09) break;
      tickRun(run, { x: dx, y: dy }, 1 / 60, elder);
      if (run.guards[1].state === 'investigate') sawInvestigate = true;
      if (run.guards[1].state === 'search') sawSearch = true;
    }
  }
  assert.equal(run.status, 'playing', 'Player should outrun chasing guard');

  for (let i = 0; i < 480 && run.status === 'playing'; i++) {
    tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
    if (run.guards[1].state === 'investigate') sawInvestigate = true;
    if (run.guards[1].state === 'search') sawSearch = true;
  }
  assert.equal(run.status, 'playing', 'Player stays hidden on Upper Terrace');
  assert.equal(sawInvestigate, true, 'Guard should track last-seen spot after losing sight');
  assert.equal(sawSearch, true, 'Guard should sweep in search at last-seen spot');
  assert.equal(run.guards[1].state, 'patrol', 'Guard should return to patrol if player stays hidden');
}

// If player escapes cone but hides nearby, guard travels to last-seen spot and RE-SPOTS them!
{
  const elder = createElderMemory();
  const run = createRun(map, elder);
  // Spot player near Sanctum stairs (6, 4), then player steps around corner to (8, 3) and stops
  run.guards[1].x = 6.5;
  run.guards[1].y = 5.5;
  run.guards[1].angle = -Math.PI / 2; // facing north toward (6, 4)
  run.player.x = 6.5;
  run.player.y = 4.3;
  tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.equal(run.guards[1].state, 'chase', 'Guard spots player on stairs');

  // Dash sideways behind Sanctum edge to (8.8, 3.2) and stop — guard walks to lastKnown (6.5, 4.3) and re-spots!
  run.player.x = 8.8;
  run.player.y = 3.2;
  run.player.facingX = 1;
  run.player.facingY = 0;

  let sawLostSight = false;
  let sawReacquired = false;
  for (let i = 0; i < 360 && run.status === 'playing'; i++) {
    tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
    if (run.guards[1].state === 'investigate' || run.guards[1].state === 'search') {
      sawLostSight = true;
    }
    if (sawLostSight && run.guards[1].state === 'chase') {
      sawReacquired = true;
      break;
    }
  }
  assert.equal(sawLostSight, true, 'Guard briefly loses sight and investigates last-seen spot');
  assert.equal(sawReacquired, true, 'Guard re-spots player after reaching last-seen spot');
}

// Stealth ability (1s) immediately drops aggro, prevents re-aggro while active, enforces cooldown
{
  const elder = createElderMemory();
  const run = createRun(map, elder);
  walkWaypoints(run, elder, [[3, 10], [2, 9], [2, 8]], 5);
  for (let i = 0; i < 120 && run.guards[0].state !== 'chase'; i++) {
    tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  }
  assert.equal(run.guards[0].state, 'chase', 'Guard should be chasing before stealth');

  assert.equal(activateStealth(run), true, 'Stealth activates when ready');
  assert.equal(run.player.stealthTimer, METRICS.stealthDuration, 'Stealth lasts 1.0s');
  assert.equal(run.guards[0].state, 'patrol', 'Stealth immediately clears guard aggro');
  assert.equal(activateStealth(run), false, 'Cannot reactivate while active/on cooldown');

  for (let i = 0; i < 48; i++) tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.equal(run.status, 'playing', 'Player stays safe during 1s stealth');
  assert.equal(run.guards[0].state, 'patrol', 'Guard does not re-aggro during stealth');
}

// Strike ability: auto-faces closest guard, 90-deg AoE hits 2 guards at once, cooldown blocks spam, 3 hits defeat guard
{
  const elder = createElderMemory();
  const run = createRun(map, elder);

  // Place player in open Grand Sanctum at (7.5, 2.0) facing LEFT, with two guards to the RIGHT inside 90-deg arc
  run.player.x = 7.5;
  run.player.y = 2.0;
  run.player.facingX = -1;
  run.player.facingY = 0;
  run.guards[0].x = 8.7; // dist 1.2, angle 0
  run.guards[0].y = 2.0;
  run.guards[1].x = 8.5; // dist ~1.22, angle +35 deg
  run.guards[1].y = 2.7;

  const strike1 = triggerAttack(run);
  assert.equal(strike1.fired, true, 'First strike fires');
  assert.equal(strike1.hitCount, 2, '90-degree AoE hits both guards in arc');
  assert.ok(run.player.facingX > 0.9, 'Strike auto-faces directly toward closest guard');
  assert.equal(run.guards[0].hp, 2, 'Guard 0 HP drops to 2');
  assert.equal(run.guards[1].hp, 2, 'Guard 1 HP drops to 2');
  assert.equal(triggerAttack(run).fired, false, 'Attack cooldown blocks immediate spam');

  for (let hit = 2; hit <= 3; hit++) {
    for (let i = 0; i < 35; i++) tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
    run.guards[0].x = run.player.x + 1.0;
    run.guards[0].y = run.player.y;
    assert.equal(triggerAttack(run).fired, true, `Strike ${hit} fires after cooldown`);
  }
  assert.equal(run.guards[0].hp, 0, 'Guard 0 reaches 0 HP after 3 strikes');
  assert.equal(run.guards[0].alive, false, 'Guard 0 is defeated at 0 HP');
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
    hotTiles: [{ x: 2, y: 2, count: 4 }, { x: 6, y: 5, count: 4 }, { x: 3, y: 10, count: 3 }],
    hotWallTiles: [{ x: 2, y: 2, count: 4 }, { x: 6, y: 5, count: 4 }, { x: 3, y: 10, count: 3 }],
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

console.log('ALL ABYSSAL SANCTUM CORE CHECKS PASSED');
