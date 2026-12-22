import assert from 'node:assert/strict';
import {
  METRICS,
  REALM_IDS,
  parseMap,
  createElderMemory,
  createRun,
  tickRun,
  activateStealth,
  triggerAttack,
  triggerRelicThunder,
  setRivalStrategy,
  buildRivalStateSnapshot,
  validateLayout,
  getGuardVisionPolygon,
  adaptElder,
} from '../src/core.js';
import { decideRivalPlan } from '../api/rival-ai.mjs';

// 1. Both expanded 24x20 realms parse cleanly and pass BFS solvability for Player AND Rival
for (const realmId of REALM_IDS) {
  const m = parseMap(realmId);
  assert.equal(m.width, 24, `${realmId} must be 24 tiles wide`);
  assert.equal(m.height, 20, `${realmId} must be 20 tiles tall`);
  assert.equal(validateLayout(m, []), true, `${realmId} base map must be solvable for player and rival`);
}

const abyssMap = parseMap('abyss');
const skyMap = parseMap('sky_palace');

// Anti-deadlock rejects blocking Player Exit or Rival Exit
assert.equal(
  validateLayout(abyssMap, [{ x: 3, y: 3 }]),
  false,
  'Blocking the sole tile below Player Exit in Abyssal Sanctum must be rejected',
);
assert.equal(
  validateLayout(abyssMap, [{ x: 18, y: 3 }]),
  false,
  'Blocking the sole tile below Rival Exit in Abyssal Sanctum must be rejected',
);
assert.equal(
  validateLayout(skyMap, [{ x: 2, y: 3 }]),
  false,
  'Blocking Sky Palace Player Exit must be rejected',
);

// Helper: smoothly steer player through waypoints in real time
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

// 2. Guards patrol continuously and turn smoothly at corners (no instant snap)
{
  const elder = createElderMemory();
  const run = createRun(abyssMap, elder);
  run.rival.alive = false; // isolate guard patrol check
  const startY = run.guards[0].y;
  let prevAngle = run.guards[0].angle;
  let sawMoved = false;
  let sawGradualTurn = false;
  let maxSingleFrameDelta = 0;

  for (let i = 0; i < 240; i++) {
    tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
    if (Math.abs(run.guards[0].y - startY) > 0.5) sawMoved = true;
    let delta = Math.abs(run.guards[0].angle - prevAngle);
    if (delta > Math.PI) delta = Math.PI * 2 - delta;
    if (delta > 0.001 && delta < 0.2) sawGradualTurn = true;
    if (delta > maxSingleFrameDelta) maxSingleFrameDelta = delta;
    prevAngle = run.guards[0].angle;
  }

  assert.equal(sawMoved, true, 'Guards must move while player stands still');
  assert.equal(run.player.x, abyssMap.start[0] + 0.5, 'Idle player stays safe at spawn');
  assert.equal(sawGradualTurn, true, 'Guard rotates gradually at corners');
  assert.ok(maxSingleFrameDelta < 0.1, `Guard must not snap angles (max=${maxSingleFrameDelta})`);
}

// 3. Full Player heist win on Abyssal Sanctum + Elder adaptation (Bell-Stun on Cavern Ledge)
{
  const elder = createElderMemory();
  const run1 = createRun(abyssMap, elder);
  run1.rival.alive = false;
  const ledgeRoute = [
    [4, 14], [3, 11], [2, 10], { stealth: true }, [2, 6], [3, 5], [3, 3], [9, 3], [11, 4], // steal Crystal
    [9, 3], [3, 3], [3, 2], // escape to Player Exit!
  ];
  walkWaypoints(run1, elder, ledgeRoute);
  assert.equal(run1.player.hasRelic, true, 'Player grabs Jade Crystal');
  assert.equal(run1.status, 'won', `Player should escape and win, got ${run1.status} (${run1.loseReason})`);
  assert.equal(run1.summary.topHabit, 'vents', 'Top habit should be vents (cavern ledge)');
  assert.equal(run1.elderCounter?.id, 'vent_wire_west', 'Elder counters with Bell-Stun trap at (3,5)');
  assert.equal(run1.elderLine, run1.elderCounter.line, 'Post-run line matches counter');

  // Run 2 hits Elder's Bell-Stun trap at (3,5)
  const run2 = createRun(abyssMap, elder);
  run2.rival.alive = false;
  walkWaypoints(run2, elder, ledgeRoute);
  assert.equal(run2.log.tripwiresHit, 1, 'Repeating countered ledge triggers Elder trap');
  assert.equal(validateLayout(abyssMap, run2.tripwires), true, 'Layout stays solvable');
}

// 4. Shadow Thief Rival AI: races for Relic, uses abilities, reaches Rival Exit -> player loses ('rival')
{
  const elder = createElderMemory();
  const run = createRun(skyMap, elder);
  // Keep guards out of the way to test Rival's full Relic -> Rival Exit race deterministically
  for (const g of run.guards) g.alive = false;

  let rivalGrabbedRelic = false;
  for (let i = 0; i < 1200 && run.status === 'playing'; i++) {
    tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
    if (run.rival.hasRelic) rivalGrabbedRelic = true;
  }
  assert.equal(rivalGrabbedRelic, true, 'Rival AI must navigate to and steal the Relic');
  assert.equal(run.status, 'lost', 'Rival escaping with Relic must end run as loss');
  assert.equal(run.loseReason, 'rival', 'Loss reason must be rival');
}

// 5. Rival AI uses Stealth, Qi Strike, Relic Thunder, and drops the Relic when KO'd by player!
{
  const elder = createElderMemory();
  const run = createRun(skyMap, elder);

  // Place Rival near guard & carrying Relic -> Rival triggers Relic Thunder to stun nearby guard!
  run.rival.x = 11.5;
  run.rival.y = 3.5;
  run.rival.hasRelic = true;
  run.relicHolder = 'rival';
  run.guards[2].x = 11.5;
  run.guards[2].y = 5.0; // dist 1.5 <= 3.1
  tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.ok(run.guards[2].stunTimer > 0, 'Rival must use Relic Thunder to stun nearby guard');
  assert.ok(run.rival.relicCooldown > 0, 'Rival Thunder enters cooldown');

  // Place Player beside Rival and KO Rival with 3 Qi Strikes -> Rival drops Relic on the spot!
  for (const g of run.guards) g.alive = false;
  run.rival.stunTimer = 0;
  for (let hit = 1; hit <= 3; hit++) {
    run.player.attackCooldown = 0;
    run.rival.invulnTimer = 0;
    run.rival.stealthTimer = 0;
    run.player.x = run.rival.x - 0.9;
    run.player.y = run.rival.y;
    const res = triggerAttack(run, elder);
    assert.equal(res.fired, true, `Player strike ${hit} hits Rival`);
  }
  assert.equal(run.rival.alive, false, 'Rival is KO’d at 0 HP');
  assert.equal(run.rival.hasRelic, false, 'KO’d Rival no longer holds Relic');
  assert.equal(run.relicHolder, 'none', 'Relic drops back to unclaimed on Rival KO');
}

// 6. Guard contact deals 1 HP + gentle knockback on hit 1 & 2, NO knockback on lethal hit 3
{
  const elder = createElderMemory();
  const run = createRun(abyssMap, elder);
  run.rival.alive = false;
  for (let i = 1; i < run.guards.length; i++) run.guards[i].alive = false;

  run.player.x = 11.5;
  run.player.y = 4.0;
  run.guards[0].x = 11.5;
  run.guards[0].y = 4.1;

  tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.equal(run.player.hp, 2, 'Hit 1 drops HP to 2');
  assert.ok(run.player.kbTimer > 0, 'Hit 1 applies gentle knockback');

  for (let i = 0; i < 60; i++) tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  run.guards[0].x = run.player.x;
  run.guards[0].y = run.player.y + 0.1;
  tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.equal(run.player.hp, 1, 'Hit 2 drops HP to 1');
  assert.ok(run.player.kbTimer > 0, 'Hit 2 also applies gentle knockback');

  for (let i = 0; i < 60; i++) tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  run.guards[0].x = run.player.x;
  run.guards[0].y = run.player.y + 0.1;
  tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.equal(run.player.hp, 0, 'Hit 3 drops HP to 0');
  assert.equal(run.status, 'lost', 'Run ends at 0 HP');
  assert.equal(run.player.kbTimer, 0, 'No knockback on lethal hit');
}

// 7. Three distinct trap types: damage, alarm (stun + alert), slow
{
  const elder = createElderMemory();
  const run = createRun(abyssMap, elder);
  run.rival.alive = false;
  run.tripwires = [
    { id: 't_dmg', x: 10, y: 2, trapKind: 'damage', label: 'Blood-Silk', triggered: false },
    { id: 't_alm', x: 11, y: 2, trapKind: 'alarm', label: 'Bell-Stun', triggered: false },
    { id: 't_slw', x: 12, y: 2, trapKind: 'slow', label: 'Mire-Bind', triggered: false },
  ];

  run.player.x = 10.5;
  run.player.y = 2.5;
  tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.equal(run.player.hp, 2, 'Damage trap takes 1 HP');

  run.player.x = 11.5;
  run.player.y = 2.5;
  tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.ok(run.player.stunTimer > 0.5, 'Alarm trap stuns player');
  assert.ok(
    run.guards.every((g) => g.state === 'investigate' || g.state === 'chase'),
    'Alarm trap alerts all living guards',
  );

  run.player.stunTimer = 0;
  run.player.kbTimer = 0;
  run.player.x = 12.5;
  run.player.y = 2.5;
  tickRun(run, { x: 0, y: 0 }, 1 / 60, elder);
  assert.ok(run.player.slowTimer > 2.0, 'Slow trap slows player');
}

// 8. Player Relic Thunder + 90-deg Strike AoE + Stealth + Anti-deadlock stress on BOTH realms
{
  const elder = createElderMemory();
  const run = createRun(skyMap, elder);
  run.rival.alive = false;

  assert.equal(triggerRelicThunder(run).fired, false, 'Thunder locked before stealing relic');
  run.player.hasRelic = true;
  run.relicHolder = 'player';
  run.player.x = 11.0;
  run.player.y = 3.5;
  run.guards[2].x = 12.0;
  run.guards[2].y = 3.5;
  const th = triggerRelicThunder(run);
  assert.equal(th.fired, true, 'Player Relic Thunder fires');
  assert.equal(th.stunnedCount, 1, 'Thunder stuns nearby guard');
  assert.equal(run.guards[2].stunTimer, METRICS.relicThunderStun, 'Guard stunned for full duration');

  // Stress test Elder adaptation across both realms
  const fakeSummary = {
    steps: 20,
    uniqueTiles: 16,
    ventsUsed: 0,
    shortcutsUsed: 0,
    wallHugSteps: 14,
    wallHugRatio: 0.75,
    topHabit: 'wall_hugging',
    scores: { vents: 0, shortcuts: 0, wall_hugging: 18, route_repeat: 2 },
    hotTiles: [{ x: 11, y: 9, count: 4 }, { x: 10, y: 3, count: 4 }],
    hotWallTiles: [{ x: 11, y: 9, count: 4 }, { x: 10, y: 3, count: 4 }],
  };
  for (const m of [abyssMap, skyMap]) {
    const em = createElderMemory();
    for (let i = 0; i < 8; i++) {
      adaptElder(m, em, fakeSummary);
      const r = createRun(m, em);
      assert.equal(validateLayout(m, r.tripwires), true, `${m.realmId} iter ${i} stays solvable`);
      for (const g of r.guards) {
        assert.ok(getGuardVisionPolygon(m, g).length > 3, 'Guard vision computes cleanly');
      }
    }
  }
}

// 9. LLM Rival strategy interface & fallback handler (no network required in unit tests)
{
  const elder = createElderMemory();
  const run = createRun(abyssMap, elder);
  const snap = buildRivalStateSnapshot(run);
  assert.equal(snap.realm, 'ABYSSAL SANCTUM', 'Snapshot includes active realm');
  assert.equal(snap.rivalHasRelic, false, 'Snapshot tracks rival relic status');

  setRivalStrategy(run, { strategy: 'flank_relic', preferAbility: 'stealth', taunt: 'Watch the cliffs!' }, 'gemini');
  assert.equal(run.rival.strategy, 'flank_relic', 'Rival adopts LLM strategy');
  assert.equal(run.rival.preferAbility, 'stealth', 'Rival adopts LLM ability bias');
  assert.equal(run.rival.aiProvider, 'gemini', 'Rival records active LLM provider');

  const fb = await decideRivalPlan(snap, {});
  assert.equal(fb.provider, 'fallback', 'Missing keys cleanly fall back to local tactical plan');
  assert.equal(fb.plan.strategy, 'rush_relic', 'Fallback returns valid strategy');
}

console.log('ALL MULTI-REALM + RIVAL AI CHECKS PASSED');
