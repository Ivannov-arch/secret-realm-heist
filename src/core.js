// Core mechanics for Secret Realm Heist — multi-realm 24x20 archipelagos, Rival AI & Elder adaptation

export const METRICS = Object.freeze({
  tileSize: 32,
  playerSpeed: 4.8,         // tiles / sec
  rivalSpeed: 3.85,         // tiles / sec (fast rival race, still interceptable by player)
  playerSlowFactor: 0.48,   // speed multiplier while slowed by Mire trap
  playerRadius: 0.28,       // tiles
  playerMaxHp: 3,           // hits before defeat
  playerInvulnDuration: 0.9, // short invincibility window after taking damage
  playerKnockbackSpeed: 2.3, // gentle smooth knockback speed (tiles / sec)
  playerKnockbackDuration: 0.14, // ~0.32 tiles total push on every non-lethal hit
  guardSpeed: 2.0,          // tiles / sec (patrol)
  guardChaseSpeed: 3.25,    // tiles / sec (chase)
  guardTurnSpeed: 2.8,      // rad / sec (patrol corner turn)
  guardChaseTurnSpeed: 6.5, // rad / sec (alert turn while chasing / tracking)
  guardSearchDuration: 2.8, // seconds sweeping last known spot before returning
  guardRadius: 0.28,        // tiles
  guardMaxHp: 3,            // hits to defeat a guard
  guardVision: 4.3,         // tiles
  guardFovHalfAngle: 0.68,  // radians (~39 deg half-angle => 78 deg cone)
  guardHearRadius: 1.25,    // close-range footstep awareness (bypassed by Stealth)
  pickupRadius: 0.52,       // tiles
  tripwireRadius: 0.32,     // tiles
  trapStunDuration: 1.1,    // seconds stunned by Bell-Stun trap
  trapSlowDuration: 3.0,    // seconds slowed by Mire-Bind trap
  stealthDuration: 1.0,     // seconds of invisibility + instant aggro drop
  stealthCooldown: 5.0,     // seconds before stealth can be used again
  attackRange: 1.45,        // tiles (generous reach, larger than guard hitbox)
  attackArcHalfAngle: Math.PI / 4, // 45 deg half-angle => 90 deg AoE arc
  attackCooldown: 0.45,     // seconds between strikes
  attackArcDuration: 0.16,  // visual slash duration
  relicThunderRadius: 3.1,  // tiles 360-deg AoE thunder stun radius
  relicThunderStun: 2.6,    // seconds guards are stunned by Relic Thunder
  relicThunderPlayerStun: 0.9, // brief stun if rival catches player in thunder
  relicThunderCooldown: 6.0, // seconds between thunder casts
  relicThunderVfxDuration: 0.48,
  maxActiveCounters: 4,
});

// Two expanded 24x20 floating Wuxia realms (scrolls smoothly with follow camera)
// Legend: ' ' = abyss/sky void, '.' = platform floor, 'V' = ledge/jade-pad flank,
// 'S' = arched bridge, 'P' = player start, 'E' = player exit, 'R' = relic,
// 'A' = rival start, 'X' = rival exit
export const REALMS = Object.freeze({
  abyss: {
    id: 'abyss',
    name: 'ABYSSAL SANCTUM',
    subtitle: 'NORTH: CAVERN TORII · SOUTH: CHAIN BRIDGES',
    relicName: 'Jade Crystal',
    rows: [
      '                        ',
      '         ......         ',
      '   E     ......   X     ',
      '   VVVVVV......VVVV     ',
      '   V     ..R...   V     ',
      '   V     ......   V     ',
      '  ...    ......   V     ',
      '  ...     ...     V     ',
      '  ...    ......  ...    ',
      '  .............  ...    ',
      '  ...    ......  ...    ',
      '   ..   SS    ......    ',
      '   ..   SS    ......    ',
      '   ..   SS    ......    ',
      '   .......    ......    ',
      '   .......SSSS....A.    ',
      '   .......SSSS......    ',
      '    ..P...    .....     ',
      '    .....               ',
      '                        ',
    ],
    baseGuards: [
      { id: 'terrace_guard', name: 'Terrace Sentinel', waypoints: [[3, 6], [3, 10]] },
      { id: 'bridge_guard', name: 'Bridge Sentinel', waypoints: [[9, 13], [9, 9], [12, 9], [9, 9]] },
      { id: 'sanctum_guard', name: 'Sanctum Sentinel', waypoints: [[10, 6], [13, 6]] },
      { id: 'east_guard', name: 'Bastion Sentinel', waypoints: [[15, 12], [18, 10], [18, 8], [18, 10]] },
    ],
    counterPool: [
      {
        id: 'vent_wire_west',
        habit: 'vents',
        type: 'tripwire',
        trapKind: 'alarm',
        pos: [3, 5],
        label: 'Bell-Stun Trap on Cavern Ledge',
        line: 'You like the cliff ledge. One step rings the bronze bell and alerts the watch.',
      },
      {
        id: 'vent_guard',
        habit: 'vents',
        type: 'guard_move',
        guardId: 'terrace_guard',
        waypoints: [[4, 3], [8, 3]],
        label: 'Terrace Sentinel holds Paifang Arch',
        line: 'You keep slipping through the Paifang gate. My sentinel waits there now.',
      },
      {
        id: 'shortcut_wire_south',
        habit: 'shortcuts',
        type: 'tripwire',
        trapKind: 'slow',
        pos: [8, 12],
        label: 'Mire-Bind Trap on Arched Bridge',
        line: 'The arched bridge grows predictable. Let spirit mire weigh down your boots.',
      },
      {
        id: 'shortcut_guard',
        habit: 'shortcuts',
        type: 'guard_move',
        guardId: 'bridge_guard',
        waypoints: [[10, 7], [12, 7]],
        label: 'Bridge Sentinel guards Sanctum Stairs',
        line: 'You charge the bridge every run. My sentinel now holds the stairs.',
      },
      {
        id: 'wall_wire_dynamic',
        habit: 'wall_hugging',
        type: 'tripwire',
        trapKind: 'damage',
        dynamic: 'wall_hug',
        fallbackPos: [4, 14],
        label: 'Blood-Silk Trap along balustrade',
        line: 'You cling to the stone railings like a shadow. Watch for blood-silk wire.',
      },
      {
        id: 'wall_wire_east',
        habit: 'wall_hugging',
        type: 'tripwire',
        trapKind: 'alarm',
        pos: [10, 3],
        label: 'Bell-Stun Trap at Sanctum Rim',
        line: 'Every balustrade you lean on now rings my alarm.',
      },
      {
        id: 'route_guard_sanctum',
        habit: 'route_repeat',
        type: 'guard_move',
        guardId: 'sanctum_guard',
        waypoints: [[10, 2], [13, 2], [13, 5], [10, 5]],
        label: 'Sentinel orbits the Jade Crystal',
        line: 'You walk the same stones twice. I shifted the watch to circle the crystal.',
      },
      {
        id: 'route_wire_dynamic',
        habit: 'route_repeat',
        type: 'tripwire',
        trapKind: 'damage',
        dynamic: 'hot_tile',
        fallbackPos: [11, 9],
        label: 'Blood-Silk Trap on favorite plaza',
        line: 'Your footsteps leave grooves in the stone. I strung crimson wire across your crossing.',
      },
    ],
  },

  sky_palace: {
    id: 'sky_palace',
    name: 'SKY PALACE',
    subtitle: 'FLANKS: JADE STEPPING PADS · CENTER: SKY BRIDGES',
    relicName: 'Celestial Sword',
    rows: [
      '                        ',
      '        .......         ',
      '  E     .......    X    ',
      '  ..VVVV...R...VVVV..   ',
      '  ..    .......    ..   ',
      '  VV    .......    VV   ',
      '  VV      SSS      VV   ',
      '  ...     SSS     ...   ',
      '  ....   .....   ....   ',
      '  ....SSS.....SSS....   ',
      '  ....SSS.....SSS....   ',
      '  ...    .....    ...   ',
      '   VV     SSS     VV    ',
      '   VV     SSS     VV    ',
      '   .....  ...  .....    ',
      '   .....VV...VV.....    ',
      '   ..P..       ..A..    ',
      '   .....       .....    ',
      '                        ',
      '                        ',
    ],
    baseGuards: [
      { id: 'west_cloud_guard', name: 'West Cloud Guard', waypoints: [[4, 8], [4, 11]] },
      { id: 'center_guard', name: 'Cloud Plaza Guard', waypoints: [[9, 9], [13, 9], [13, 10], [9, 10]] },
      { id: 'palace_guard', name: 'Palace Dais Guard', waypoints: [[9, 5], [13, 5]] },
      { id: 'east_cloud_guard', name: 'East Cloud Guard', waypoints: [[18, 8], [18, 11]] },
    ],
    counterPool: [
      {
        id: 'sky_pad_alarm',
        habit: 'vents',
        type: 'tripwire',
        trapKind: 'alarm',
        pos: [2, 6],
        label: 'Bell-Stun Seal on Jade Pads',
        line: 'You leap across the jade cloud pads. One chimes for the whole palace.',
      },
      {
        id: 'sky_pad_guard',
        habit: 'vents',
        type: 'guard_move',
        guardId: 'west_cloud_guard',
        waypoints: [[4, 3], [7, 3]],
        label: 'Cloud Guard watches North Jade Pads',
        line: 'You favor the western jade pads. A sentinel now holds the crossing.',
      },
      {
        id: 'sky_bridge_slow',
        habit: 'shortcuts',
        type: 'tripwire',
        trapKind: 'slow',
        pos: [11, 7],
        label: 'Mire-Bind Seal on Sky Bridge',
        line: 'The central sky-bridge grows predictable. Let cloud-mire slow your dash.',
      },
      {
        id: 'sky_bridge_guard',
        habit: 'shortcuts',
        type: 'guard_move',
        guardId: 'center_guard',
        waypoints: [[10, 6], [12, 6]],
        label: 'Plaza Guard holds Upper Sky Bridge',
        line: 'You rush the timber bridges every run. My guard now seals the arch.',
      },
      {
        id: 'sky_wall_damage',
        habit: 'wall_hugging',
        type: 'tripwire',
        trapKind: 'damage',
        dynamic: 'wall_hug',
        fallbackPos: [5, 14],
        label: 'Blood-Silk Seal on marble rim',
        line: 'You hug the marble rims above the clouds. Watch your step.',
      },
      {
        id: 'sky_wall_alarm',
        habit: 'wall_hugging',
        type: 'tripwire',
        trapKind: 'alarm',
        pos: [9, 2],
        label: 'Bell-Stun Seal at Palace Dais',
        line: 'Every marble cornice now answers your footsteps.',
      },
      {
        id: 'sky_route_guard',
        habit: 'route_repeat',
        type: 'guard_move',
        guardId: 'palace_guard',
        waypoints: [[9, 2], [13, 2], [13, 4], [9, 4]],
        label: 'Palace Guard circles Celestial Sword',
        line: 'You tread the same marble twice. The guard now orbits the blade.',
      },
      {
        id: 'sky_route_damage',
        habit: 'route_repeat',
        type: 'tripwire',
        trapKind: 'damage',
        dynamic: 'hot_tile',
        fallbackPos: [11, 9],
        label: 'Blood-Silk Seal on Cloud Plaza',
        line: 'Your footprints mark the marble. I laid crimson silk along your lane.',
      },
    ],
  },
});

export const REALM_IDS = Object.freeze(['abyss', 'sky_palace']);
export const MAP_ROWS = REALMS.abyss.rows;
export const BASE_GUARDS = REALMS.abyss.baseGuards;
export const COUNTER_POOL = REALMS.abyss.counterPool;

const ORTHO = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export const keyOf = (x, y) => `${x},${y}`;

export function getRealm(realmId = 'abyss') {
  return REALMS[realmId] ?? REALMS.abyss;
}

export function parseMap(realmOrRows = 'abyss') {
  const realm = typeof realmOrRows === 'string' ? getRealm(realmOrRows) : null;
  const rows = realm ? realm.rows : realmOrRows;
  const grid = rows.map((r) => r.split(''));

  let start = [6, 17];
  let relic = [11, 4];
  let exit = [3, 2];
  let rivalStart = [18, 15];
  let rivalExit = [18, 2];

  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      const ch = grid[y][x];
      if (ch === 'P') start = [x, y];
      else if (ch === 'R') relic = [x, y];
      else if (ch === 'E') exit = [x, y];
      else if (ch === 'A') rivalStart = [x, y];
      else if (ch === 'X') rivalExit = [x, y];
    }
  }

  return {
    realmId: realm?.id ?? 'abyss',
    name: realm?.name ?? 'ABYSSAL SANCTUM',
    subtitle: realm?.subtitle ?? '',
    relicName: realm?.relicName ?? 'Jade Crystal',
    baseGuards: realm?.baseGuards ?? REALMS.abyss.baseGuards,
    counterPool: realm?.counterPool ?? REALMS.abyss.counterPool,
    grid,
    width: grid[0].length,
    height: grid.length,
    start,
    relic,
    exit,
    rivalStart,
    rivalExit,
  };
}

export function tileAt(map, tx, ty) {
  return map.grid[ty]?.[tx] ?? ' ';
}

export function isWall(map, tx, ty) {
  const ch = tileAt(map, tx, ty);
  return ch === '#' || ch === ' ';
}

export function isWallAdjacent(map, tx, ty) {
  return ORTHO.some(([dx, dy]) => isWall(map, tx + dx, ty + dy));
}

// Step 6: BFS path check from start -> relic -> exit (walls + traps are impassable)
export function canReach(map, from, to, blockedSet) {
  const queue = [from];
  const seen = new Set([keyOf(from[0], from[1])]);

  while (queue.length > 0) {
    const [x, y] = queue.shift();
    if (x === to[0] && y === to[1]) return true;
    for (const [dx, dy] of ORTHO) {
      const nx = x + dx;
      const ny = y + dy;
      const k = keyOf(nx, ny);
      if (seen.has(k) || isWall(map, nx, ny) || blockedSet.has(k)) continue;
      seen.add(k);
      queue.push([nx, ny]);
    }
  }
  return false;
}

export function findTilePath(map, from, to) {
  const startKey = keyOf(from[0], from[1]);
  const goalKey = keyOf(to[0], to[1]);
  if (startKey === goalKey) return [];

  const queue = [from];
  const parent = new Map([[startKey, null]]);

  while (queue.length > 0) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of ORTHO) {
      const nx = x + dx;
      const ny = y + dy;
      const k = keyOf(nx, ny);
      if (parent.has(k) || isWall(map, nx, ny)) continue;
      parent.set(k, [x, y]);
      if (k === goalKey) {
        const path = [];
        let cur = [nx, ny];
        while (cur && keyOf(cur[0], cur[1]) !== startKey) {
          path.push(cur);
          cur = parent.get(keyOf(cur[0], cur[1]));
        }
        return path.reverse();
      }
      queue.push([nx, ny]);
    }
  }
  return [];
}

export function validateLayout(map, tripwires) {
  const blocked = new Set(tripwires.map((t) => keyOf(t.x, t.y)));
  for (const pt of [map.start, map.relic, map.exit, map.rivalStart, map.rivalExit]) {
    if (blocked.has(keyOf(pt[0], pt[1]))) return false;
  }
  return (
    canReach(map, map.start, map.relic, blocked) &&
    canReach(map, map.relic, map.exit, blocked) &&
    canReach(map, map.rivalStart, map.relic, blocked) &&
    canReach(map, map.relic, map.rivalExit, blocked)
  );
}

function angleBetween(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

export function buildGuards(activeCounters, baseGuards = BASE_GUARDS) {
  const overrides = new Map();
  for (const c of activeCounters) {
    if (c.type === 'guard_move') overrides.set(c.guardId, c.waypoints);
  }
  return baseGuards.map((g) => {
    const waypoints = overrides.get(g.id) ?? g.waypoints;
    const [wx0, wy0] = waypoints[0];
    const [wx1, wy1] = waypoints[1 % waypoints.length];
    return {
      id: g.id,
      name: g.name,
      waypoints,
      targetIdx: 1 % waypoints.length,
      x: wx0 + 0.5,
      y: wy0 + 0.5,
      angle: angleBetween(wx0, wy0, wx1, wy1),
      hp: METRICS.guardMaxHp,
      maxHp: METRICS.guardMaxHp,
      alive: true,
      hitFlashTimer: 0,
      stunTimer: 0,
      state: 'patrol', // 'patrol' | 'chase' | 'investigate' | 'search'
      targetKind: null, // 'player' | 'rival' | null
      lastKnown: null,
      lastSeenHeading: 0,
      lastPathGoalKey: null,
      navPath: [],
      searchTimer: 0,
      searchBaseAngle: 0,
    };
  });
}

export function buildTripwires(activeCounters) {
  return activeCounters
    .filter((c) => c.type === 'tripwire')
    .map((c) => ({
      id: c.id,
      x: c.pos[0],
      y: c.pos[1],
      trapKind: c.trapKind ?? 'damage', // 'damage' | 'alarm' | 'slow'
      label: c.label,
      triggered: false,
    }));
}

// ponytail: fixed-step raymarch (0.08 tile step); swap to grid DDA if ray count grows large
export function castSightRay(map, ox, oy, angle, maxDist = METRICS.guardVision) {
  const step = 0.08;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let d = 0;
  while (d < maxDist) {
    const next = Math.min(d + step, maxDist);
    const nx = ox + dx * next;
    const ny = oy + dy * next;
    if (isWall(map, Math.floor(nx), Math.floor(ny))) {
      return [ox + dx * d, oy + dy * d];
    }
    d = next;
  }
  return [ox + dx * maxDist, oy + dy * maxDist];
}

export function hasLineOfSight(map, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) return true;
  const steps = Math.ceil(dist / 0.1);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = ax + dx * t;
    const y = ay + dy * t;
    if (isWall(map, Math.floor(x), Math.floor(y))) return false;
  }
  return true;
}

export function getGuardVisionPolygon(map, guard, rayCount = 18) {
  const pts = [[guard.x, guard.y]];
  const start = guard.angle - METRICS.guardFovHalfAngle;
  const span = METRICS.guardFovHalfAngle * 2;
  for (let i = 0; i <= rayCount; i++) {
    const a = start + (span * i) / rayCount;
    pts.push(castSightRay(map, guard.x, guard.y, a, METRICS.guardVision));
  }
  return pts;
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function isTouchingGuard(guard, px, py) {
  return Math.hypot(px - guard.x, py - guard.y) <= METRICS.playerRadius + METRICS.guardRadius * 0.9;
}

export function canGuardSeePoint(map, guard, px, py) {
  const dx = px - guard.x;
  const dy = py - guard.y;
  const dist = Math.hypot(dx, dy);
  if (dist > METRICS.guardVision) return false;
  if (dist < 0.001) return true;
  if (!hasLineOfSight(map, guard.x, guard.y, px, py)) return false;
  if (dist <= METRICS.guardHearRadius) return true;
  const diff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - guard.angle));
  return diff <= METRICS.guardFovHalfAngle;
}

export function createElderMemory() {
  return {
    runCount: 0,
    wins: 0,
    losses: 0,
    activeCounters: [],
    lastCounter: null,
    lastLine: '',
    lastSummary: null,
    habitTotals: { vents: 0, shortcuts: 0, wall_hugging: 0, route_repeat: 0 },
  };
}

function createFighter(x, y, facingX) {
  return {
    x: x + 0.5,
    y: y + 0.5,
    facingX,
    facingY: 0,
    hp: METRICS.playerMaxHp,
    maxHp: METRICS.playerMaxHp,
    alive: true,
    invulnTimer: 0,
    hitFlashTimer: 0,
    stunTimer: 0,
    slowTimer: 0,
    kbVx: 0,
    kbVy: 0,
    kbTimer: 0,
    hasRelic: false,
    stealthTimer: 0,
    stealthCooldown: 0,
    attackCooldown: 0,
    relicCooldown: 0,
  };
}

export function createRun(map, elderMemory) {
  const guards = buildGuards(elderMemory.activeCounters, map.baseGuards);
  const tripwires = buildTripwires(elderMemory.activeCounters);
  const [sx, sy] = map.start;
  const [rx, ry] = map.rivalStart;
  const [relX, relY] = map.relic;

  const player = {
    ...createFighter(sx, sy, 1),
    lastTileKey: keyOf(sx, sy),
  };

  const rival = {
    ...createFighter(rx, ry, -1),
    name: 'Shadow Thief',
    navPath: [],
    lastGoalKey: null,
    repathTimer: 0,
    strategy: 'rush_relic', // LLM-guided: 'rush_relic'|'flank_relic'|'intercept_player'|'escape_exit'|'ambush'
    preferAbility: 'none',  // LLM-guided: 'none'|'stealth'|'strike'|'thunder'
    flankReached: false,
    aiProvider: 'local',
  };

  return {
    map,
    runNumber: elderMemory.runCount + 1,
    status: 'playing', // 'playing' | 'won' | 'lost'
    loseReason: null,  // 'guard' | 'tripwire' | 'rival' | null
    caughtBy: null,
    elapsed: 0,
    relicPos: { x: relX + 0.5, y: relY + 0.5 }, // dynamic if dropped by KO'd rival!
    relicHolder: 'none', // 'none' | 'player' | 'rival'
    player,
    rival,
    guards,
    tripwires,
    slashes: [],       // [{ owner, x, y, angle, timer, hitCount }]
    thunders: [],      // [{ owner, x, y, timer, targets: [{x, y}] }]
    lastSlash: null,   // convenience pointer to latest player slash
    lastThunder: null, // convenience pointer to latest thunder
    lastEvent: null,
    eventTick: 0,
    damageTick: 0,
    log: {
      steps: 0,
      tilesVisited: { [keyOf(sx, sy)]: 1 },
      wallHugTiles: {},
      wallHugSteps: 0,
      ventsUsed: 0,
      shortcutsUsed: 0,
      stealthUsed: 0,
      attacksUsed: 0,
      tripwiresHit: 0,
    },
    summary: null,
    elderLine: '',
    elderCounter: null,
  };
}

// Step 4: Produce a structured habit summary from the run log
export function summarizeRun(run) {
  const { log } = run;
  const uniqueTiles = Object.keys(log.tilesVisited).length;
  const wallHugRatio = log.steps > 0 ? +(log.wallHugSteps / log.steps).toFixed(2) : 0;

  const forbidden = new Set([
    keyOf(run.map.start[0], run.map.start[1]),
    keyOf(run.map.relic[0], run.map.relic[1]),
    keyOf(run.map.exit[0], run.map.exit[1]),
    keyOf(run.map.rivalStart[0], run.map.rivalStart[1]),
    keyOf(run.map.rivalExit[0], run.map.rivalExit[1]),
  ]);

  const sortTiles = (counts) =>
    Object.entries(counts)
      .filter(([k]) => !forbidden.has(k))
      .sort((a, b) => b[1] - a[1])
      .map(([k, count]) => {
        const [x, y] = k.split(',').map(Number);
        return { x, y, count };
      });

  const hotTiles = sortTiles(log.tilesVisited);
  const hotWallTiles = sortTiles(log.wallHugTiles);

  const scores = {
    vents: log.ventsUsed >= 3 ? log.ventsUsed * 6 : log.ventsUsed * 2,
    shortcuts: log.shortcutsUsed >= 3 ? log.shortcutsUsed * 6 : log.shortcutsUsed * 2,
    wall_hugging:
      log.wallHugSteps >= 5 && wallHugRatio >= 0.6 ? Math.round(log.wallHugSteps * 1.2) : 0,
    route_repeat: Math.max(1, (hotTiles[0]?.count ?? 1) * 3),
  };

  const topHabit = Object.entries(scores).sort((a, b) => b[1] - a[1])[0][0];

  return {
    steps: log.steps,
    uniqueTiles,
    ventsUsed: log.ventsUsed,
    shortcutsUsed: log.shortcutsUsed,
    wallHugSteps: log.wallHugSteps,
    wallHugRatio,
    topHabit,
    scores,
    hotTiles: hotTiles.slice(0, 5),
    hotWallTiles: hotWallTiles.slice(0, 5),
  };
}

function getTripwireCandidates(template, map, summary, occupiedKeys) {
  const raw = [];
  if (template.dynamic === 'wall_hug') {
    for (const t of summary.hotWallTiles) raw.push([t.x, t.y]);
    if (template.fallbackPos) raw.push(template.fallbackPos);
  } else if (template.dynamic === 'hot_tile') {
    for (const t of summary.hotTiles) raw.push([t.x, t.y]);
    if (template.fallbackPos) raw.push(template.fallbackPos);
  } else if (template.pos) {
    raw.push(template.pos);
  }
  return raw.filter(([x, y]) => !isWall(map, x, y) && !occupiedKeys.has(keyOf(x, y)));
}

function segmentTiles(waypoints) {
  const keys = new Set();
  for (let i = 0; i < waypoints.length; i++) {
    const [ax, ay] = waypoints[i];
    const [bx, by] = waypoints[(i + 1) % waypoints.length];
    const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1);
    for (let s = 0; s <= steps; s++) {
      const tx = Math.round(ax + ((bx - ax) * s) / steps);
      const ty = Math.round(ay + ((by - ay) * s) / steps);
      keys.add(keyOf(tx, ty));
    }
  }
  return keys;
}

// Step 5, 6, 7: The Elder picks a valid counter for the top habit and returns its post-run line
export function adaptElder(map, elderMemory, summary) {
  const pool = map.counterPool ?? COUNTER_POOL;
  elderMemory.runCount += 1;
  elderMemory.habitTotals[summary.topHabit] =
    (elderMemory.habitTotals[summary.topHabit] ?? 0) + 1;
  elderMemory.lastSummary = summary;

  const habitOrder = Object.entries(summary.scores)
    .sort((a, b) => b[1] - a[1])
    .map(([h]) => h);

  const orderedPool = [];
  for (const h of habitOrder) {
    for (const c of pool) {
      if (c.habit === h) orderedPool.push(c);
    }
  }

  const existingTripwires = buildTripwires(elderMemory.activeCounters);
  const existingIds = new Set(elderMemory.activeCounters.map((c) => c.id));
  const currentGuards = buildGuards(elderMemory.activeCounters, map.baseGuards);
  const guardSpawns = new Set(
    currentGuards.map((g) => keyOf(Math.floor(g.x), Math.floor(g.y))),
  );
  const wireKeys = new Set(existingTripwires.map((t) => keyOf(t.x, t.y)));
  const blockedForPlacement = new Set([
    keyOf(map.start[0], map.start[1]),
    keyOf(map.relic[0], map.relic[1]),
    keyOf(map.exit[0], map.exit[1]),
    keyOf(map.rivalStart[0], map.rivalStart[1]),
    keyOf(map.rivalExit[0], map.rivalExit[1]),
    ...guardSpawns,
    ...wireKeys,
  ]);

  let chosen = null;

  for (const template of orderedPool) {
    if (existingIds.has(template.id)) continue;

    if (template.type === 'tripwire') {
      const positions = getTripwireCandidates(template, map, summary, blockedForPlacement);
      const nextActive = elderMemory.activeCounters.slice();
      if (nextActive.length >= METRICS.maxActiveCounters) nextActive.shift();

      for (const pos of positions) {
        const candidate = { ...template, pos };
        const testTripwires = buildTripwires([...nextActive, candidate]);
        if (!validateLayout(map, testTripwires)) continue;

        nextActive.push(candidate);
        elderMemory.activeCounters = nextActive;
        chosen = candidate;
        break;
      }
      if (chosen) break;
    }

    if (template.type === 'guard_move') {
      const patrolTiles = segmentTiles(template.waypoints);
      const hitsWire = [...patrolTiles].some((k) => wireKeys.has(k));
      if (hitsWire) continue;

      const nextActive = elderMemory.activeCounters.filter(
        (c) => !(c.type === 'guard_move' && c.guardId === template.guardId),
      );
      if (nextActive.length >= METRICS.maxActiveCounters) nextActive.shift();
      const candidate = { ...template };
      nextActive.push(candidate);
      elderMemory.activeCounters = nextActive;
      chosen = candidate;
      break;
    }
  }

  if (!chosen) {
    elderMemory.lastCounter = null;
    elderMemory.lastLine = 'Every trick you know is already answered. Find a new path.';
    return { counter: null, line: elderMemory.lastLine };
  }

  elderMemory.lastCounter = chosen;
  elderMemory.lastLine = chosen.line;
  return { counter: chosen, line: chosen.line };
}

function collidesWithWall(map, x, y, r) {
  const minX = Math.floor(x - r);
  const maxX = Math.floor(x + r);
  const minY = Math.floor(y - r);
  const maxY = Math.floor(y + r);
  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      if (isWall(map, tx, ty)) return true;
    }
  }
  return false;
}

function moveFighter(map, actor, ix, iy, baseSpeed, dt) {
  const r = METRICS.playerRadius;

  if (actor.kbTimer > 0) {
    const kbx = actor.kbVx * dt;
    const kby = actor.kbVy * dt;
    if (!collidesWithWall(map, actor.x + kbx, actor.y, r)) actor.x += kbx;
    if (!collidesWithWall(map, actor.x, actor.y + kby, r)) actor.y += kby;
    return;
  }

  if (actor.stunTimer > 0) return;

  const len = Math.hypot(ix, iy);
  if (len < 0.001) return;

  const speed = baseSpeed * (actor.slowTimer > 0 ? METRICS.playerSlowFactor : 1);
  const vx = (ix / len) * speed * dt;
  const vy = (iy / len) * speed * dt;

  actor.facingX = ix / len;
  actor.facingY = iy / len;

  if (vx !== 0) {
    const nx = actor.x + vx;
    if (!collidesWithWall(map, nx, actor.y, r)) {
      actor.x = nx;
    } else if (iy === 0) {
      const centerY = Math.floor(actor.y) + 0.5;
      const diff = centerY - actor.y;
      if (Math.abs(diff) > 0.01 && Math.abs(diff) < 0.35) {
        const nudge = Math.sign(diff) * Math.min(Math.abs(diff), Math.abs(vx));
        if (!collidesWithWall(map, actor.x, actor.y + nudge, r)) actor.y += nudge;
      }
    }
  }

  if (vy !== 0) {
    const ny = actor.y + vy;
    if (!collidesWithWall(map, actor.x, ny, r)) {
      actor.y = ny;
    } else if (ix === 0) {
      const centerX = Math.floor(actor.x) + 0.5;
      const diff = centerX - actor.x;
      if (Math.abs(diff) > 0.01 && Math.abs(diff) < 0.35) {
        const nudge = Math.sign(diff) * Math.min(Math.abs(diff), Math.abs(vy));
        if (!collidesWithWall(map, actor.x + nudge, actor.y, r)) actor.x += nudge;
      }
    }
  }
}

function steerTowardPoint(guard, tx, ty, speed, turnSpeed, dt, rotateInPlace) {
  const dx = tx - guard.x;
  const dy = ty - guard.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) return { arrived: true, timeUsed: 0 };

  const desiredAngle = Math.atan2(dy, dx);
  const diff = normalizeAngle(desiredAngle - guard.angle);
  const maxTurn = turnSpeed * dt;

  if (rotateInPlace && Math.abs(diff) > 0.03) {
    if (Math.abs(diff) <= maxTurn) {
      guard.angle = desiredAngle;
      return { arrived: false, timeUsed: Math.abs(diff) / turnSpeed };
    }
    guard.angle = normalizeAngle(guard.angle + Math.sign(diff) * maxTurn);
    return { arrived: false, timeUsed: dt };
  }

  if (Math.abs(diff) <= maxTurn) guard.angle = desiredAngle;
  else guard.angle = normalizeAngle(guard.angle + Math.sign(diff) * maxTurn);

  const step = speed * dt;
  if (dist <= step) {
    guard.x = tx;
    guard.y = ty;
    return { arrived: true, timeUsed: dist / speed };
  }
  guard.x += (dx / dist) * step;
  guard.y += (dy / dist) * step;
  return { arrived: false, timeUsed: dt };
}

function followNavPath(guard, speed, turnSpeed, dt, rotateInPlace) {
  let timeLeft = dt;
  let safety = 4;
  while (timeLeft > 0.00001 && guard.navPath.length > 0 && safety-- > 0) {
    const [nx, ny] = guard.navPath[0];
    const res = steerTowardPoint(guard, nx + 0.5, ny + 0.5, speed, turnSpeed, timeLeft, rotateInPlace);
    timeLeft -= res.timeUsed;
    if (res.arrived) guard.navPath.shift();
  }
  return guard.navPath.length === 0;
}

function pushEntity(map, entity, dx, dy, amount, radius) {
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return;
  const nx = entity.x + (dx / len) * amount;
  const ny = entity.y + (dy / len) * amount;
  if (!collidesWithWall(map, nx, entity.y, radius)) entity.x = nx;
  if (!collidesWithWall(map, entity.x, ny, radius)) entity.y = ny;
}

function recordRunEvent(run, kind, x, y, text) {
  run.eventTick += 1;
  run.lastEvent = { tick: run.eventTick, kind, x, y, text };
}

// Shared stealth activation used by BOTH Player and Shadow Thief Rival!
function activateFighterStealth(run, actor, owner) {
  if (run.status !== 'playing' || !actor.alive) return false;
  if (actor.stealthTimer > 0 || actor.stealthCooldown > 0) return false;

  actor.stealthTimer = METRICS.stealthDuration;
  actor.stealthCooldown = METRICS.stealthCooldown;
  if (owner === 'player') run.log.stealthUsed += 1;

  for (const g of run.guards) {
    if (!g.alive) continue;
    if (g.state !== 'patrol' && (g.targetKind === owner || g.targetKind === null)) {
      g.state = 'patrol';
      g.targetKind = null;
      g.lastKnown = null;
      g.lastPathGoalKey = null;
      g.searchTimer = 0;
      const wp = g.waypoints[g.targetIdx];
      g.navPath = findTilePath(run.map, [Math.floor(g.x), Math.floor(g.y)], wp);
    }
  }
  if (owner === 'rival') {
    recordRunEvent(run, 'rival', actor.x, actor.y, 'RIVAL VEIL!');
  }
  return true;
}

export function activateStealth(run) {
  return activateFighterStealth(run, run.player, 'player');
}

function applyFighterDamage(run, elderMemory, actor, owner, reason, source) {
  if (!actor.alive || actor.invulnTimer > 0) return false;

  actor.hp = Math.max(0, actor.hp - 1);
  actor.hitFlashTimer = 0.2;

  if (owner === 'player') {
    run.damageTick += 1;
    recordRunEvent(run, 'damage', actor.x, actor.y, '-1 HP');
    if (actor.hp <= 0) {
      actor.alive = false;
      actor.kbTimer = 0;
      finishRun(run, elderMemory, 'lost', reason, source);
      return true;
    }
  } else {
    recordRunEvent(run, 'rival', actor.x, actor.y, actor.hp <= 0 ? 'RIVAL KO!' : 'RIVAL -1');
    if (actor.hp <= 0) {
      actor.alive = false;
      actor.kbTimer = 0;
      if (actor.hasRelic) {
        // Rival drops the Relic on KO so the player can claim it!
        actor.hasRelic = false;
        run.relicHolder = 'none';
        run.relicPos = { x: actor.x, y: actor.y };
        recordRunEvent(run, 'relic', actor.x, actor.y, 'RELIC DROPPED!');
      }
      return true;
    }
  }

  actor.invulnTimer = METRICS.playerInvulnDuration;
  let dx = actor.x - source.x;
  let dy = actor.y - source.y;
  let len = Math.hypot(dx, dy);
  if (len < 0.01) {
    dx = -actor.facingX || 1;
    dy = -actor.facingY || 0;
    len = Math.hypot(dx, dy) || 1;
  }
  actor.kbVx = (dx / len) * METRICS.playerKnockbackSpeed;
  actor.kbVy = (dy / len) * METRICS.playerKnockbackSpeed;
  actor.kbTimer = METRICS.playerKnockbackDuration;
  return true;
}

// Shared 90-degree AoE Qi Strike used by BOTH Player and Shadow Thief Rival!
function performFighterAttack(run, elderMemory, actor, owner) {
  if (run.status !== 'playing' || !actor.alive || actor.stunTimer > 0) {
    return { fired: false, hitCount: 0, defeatedCount: 0 };
  }
  if (actor.attackCooldown > 0) return { fired: false, hitCount: 0, defeatedCount: 0 };

  const opponent = owner === 'player' ? run.rival : run.player;
  const candidates = run.guards.filter((g) => g.alive);
  if (opponent.alive && opponent.stealthTimer <= 0) candidates.push(opponent);

  let closest = null;
  let closestDist = Infinity;
  for (const c of candidates) {
    const d = Math.hypot(c.x - actor.x, c.y - actor.y);
    if (d < closestDist) {
      closestDist = d;
      closest = c;
    }
  }

  let attackAngle = Math.atan2(actor.facingY, actor.facingX);
  if (closest) {
    attackAngle = Math.atan2(closest.y - actor.y, closest.x - actor.x);
    actor.facingX = Math.cos(attackAngle);
    actor.facingY = Math.sin(attackAngle);
  }

  actor.stealthTimer = 0;
  actor.attackCooldown = METRICS.attackCooldown;
  if (owner === 'player') run.log.attacksUsed += 1;

  const reach = METRICS.attackRange + METRICS.guardRadius;
  let hitCount = 0;
  let defeatedCount = 0;

  for (const g of run.guards) {
    if (!g.alive) continue;
    const dx = g.x - actor.x;
    const dy = g.y - actor.y;
    const dist = Math.hypot(dx, dy);
    if (dist > reach) continue;

    const pointBlank = dist <= METRICS.playerRadius + METRICS.guardRadius * 1.1;
    const angleDiff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - attackAngle));
    if (!pointBlank && angleDiff > METRICS.attackArcHalfAngle) continue;
    if (!hasLineOfSight(run.map, actor.x, actor.y, g.x, g.y)) continue;

    g.hp = Math.max(0, g.hp - 1);
    g.hitFlashTimer = 0.18;
    hitCount += 1;

    if (g.hp <= 0) {
      g.alive = false;
      g.state = 'patrol';
      defeatedCount += 1;
    } else {
      pushEntity(run.map, g, dx, dy, 0.35, METRICS.guardRadius);
      g.state = 'chase';
      g.targetKind = owner;
      g.lastKnown = { x: actor.x, y: actor.y };
      g.searchTimer = 0;
    }
  }

  // Player & Rival can also strike each other directly!
  if (opponent.alive && opponent.stealthTimer <= 0) {
    const dx = opponent.x - actor.x;
    const dy = opponent.y - actor.y;
    const dist = Math.hypot(dx, dy);
    const pointBlank = dist <= METRICS.playerRadius * 2.1;
    const angleDiff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - attackAngle));
    if (
      dist <= reach &&
      (pointBlank || angleDiff <= METRICS.attackArcHalfAngle) &&
      hasLineOfSight(run.map, actor.x, actor.y, opponent.x, opponent.y)
    ) {
      const oppOwner = owner === 'player' ? 'rival' : 'player';
      const damaged = applyFighterDamage(
        run,
        elderMemory,
        opponent,
        oppOwner,
        oppOwner === 'player' ? 'rival' : 'guard',
        { type: owner, x: actor.x, y: actor.y },
      );
      if (damaged) {
        hitCount += 1;
        if (!opponent.alive) defeatedCount += 1;
      }
    }
  }

  const slash = {
    owner,
    x: actor.x,
    y: actor.y,
    angle: attackAngle,
    timer: METRICS.attackArcDuration,
    hitCount,
  };
  run.slashes.push(slash);
  if (owner === 'player') run.lastSlash = slash;

  return { fired: true, hitCount, defeatedCount };
}

export function triggerAttack(run, elderMemory = null) {
  return performFighterAttack(run, elderMemory, run.player, 'player');
}

// Shared Relic Thunder ability used by BOTH Player and Shadow Thief Rival!
function performFighterThunder(run, actor, owner) {
  if (run.status !== 'playing' || !actor.alive) return { fired: false, stunnedCount: 0 };
  if (!actor.hasRelic) return { fired: false, stunnedCount: 0 };
  if (actor.relicCooldown > 0 || actor.stunTimer > 0) return { fired: false, stunnedCount: 0 };

  actor.relicCooldown = METRICS.relicThunderCooldown;
  actor.stealthTimer = 0;

  const targets = [];
  for (const g of run.guards) {
    if (!g.alive) continue;
    const dx = g.x - actor.x;
    const dy = g.y - actor.y;
    if (Math.hypot(dx, dy) > METRICS.relicThunderRadius) continue;

    g.stunTimer = METRICS.relicThunderStun;
    g.hitFlashTimer = 0.25;
    pushEntity(run.map, g, dx, dy, 0.28, METRICS.guardRadius);
    targets.push({ x: g.x, y: g.y });
  }

  // Also briefly stuns the opposing thief if caught inside the thunder radius!
  const opponent = owner === 'player' ? run.rival : run.player;
  if (opponent.alive) {
    const dx = opponent.x - actor.x;
    const dy = opponent.y - actor.y;
    if (Math.hypot(dx, dy) <= METRICS.relicThunderRadius) {
      opponent.stunTimer = Math.max(opponent.stunTimer, METRICS.relicThunderPlayerStun);
      targets.push({ x: opponent.x, y: opponent.y });
    }
  }

  const thunder = {
    owner,
    x: actor.x,
    y: actor.y,
    timer: METRICS.relicThunderVfxDuration,
    targets,
  };
  run.thunders.push(thunder);
  run.lastThunder = thunder;
  recordRunEvent(
    run,
    owner === 'player' ? 'thunder' : 'rival',
    actor.x,
    actor.y,
    owner === 'player'
      ? targets.length > 0
        ? `THUNDER STUN ×${targets.length}!`
        : 'JADE THUNDER!'
      : 'RIVAL THUNDER!',
  );

  return { fired: true, stunnedCount: targets.length };
}

export function triggerRelicThunder(run) {
  return performFighterThunder(run, run.player, 'player');
}

function triggerTrap(run, elderMemory, wire, actor, owner) {
  const wx = wire.x + 0.5;
  const wy = wire.y + 0.5;
  wire.triggered = true;
  if (owner === 'player') run.log.tripwiresHit += 1;

  if (wire.trapKind === 'alarm') {
    actor.stunTimer = Math.max(actor.stunTimer, METRICS.trapStunDuration);
    for (const g of run.guards) {
      if (!g.alive || g.stunTimer > 0) continue;
      if (g.state !== 'chase') g.state = 'investigate';
      g.targetKind = owner;
      g.lastKnown = { x: wx, y: wy };
      g.lastSeenHeading = Math.atan2(actor.facingY, actor.facingX);
      g.lastPathGoalKey = null;
      g.searchTimer = 0;
    }
    recordRunEvent(run, 'alarm', wx, wy, owner === 'player' ? 'STUNNED! ALARM!' : 'RIVAL ALARM!');
    return;
  }

  if (wire.trapKind === 'slow') {
    actor.slowTimer = Math.max(actor.slowTimer, METRICS.trapSlowDuration);
    recordRunEvent(run, 'slow', wx, wy, owner === 'player' ? 'SLOWED!' : 'RIVAL SLOWED!');
    return;
  }

  applyFighterDamage(run, elderMemory, actor, owner, 'tripwire', { type: 'tripwire', x: wx, y: wy });
}

function updateGuard(map, guard, player, rival, dt) {
  const seesPlayer =
    player.alive && player.stealthTimer <= 0 && canGuardSeePoint(map, guard, player.x, player.y);
  const seesRival =
    rival.alive && rival.stealthTimer <= 0 && canGuardSeePoint(map, guard, rival.x, rival.y);

  let seenTarget = null;
  let seenKind = null;
  if (seesPlayer && seesRival) {
    const dp = Math.hypot(player.x - guard.x, player.y - guard.y);
    const dr = Math.hypot(rival.x - guard.x, rival.y - guard.y);
    seenTarget = dp <= dr ? player : rival;
    seenKind = dp <= dr ? 'player' : 'rival';
  } else if (seesPlayer) {
    seenTarget = player;
    seenKind = 'player';
  } else if (seesRival) {
    seenTarget = rival;
    seenKind = 'rival';
  }

  if (seenTarget) {
    guard.state = 'chase';
    guard.targetKind = seenKind;
    guard.lastKnown = { x: seenTarget.x, y: seenTarget.y };
    guard.lastSeenHeading = Math.atan2(seenTarget.facingY, seenTarget.facingX);
    guard.searchTimer = 0;
  } else if (guard.state === 'chase') {
    guard.state = 'investigate';
  }

  if (guard.state === 'chase' || guard.state === 'investigate') {
    const target = guard.lastKnown ?? { x: player.x, y: player.y };
    const directSight = hasLineOfSight(map, guard.x, guard.y, target.x, target.y);

    if (
      directSight &&
      !collidesWithWall(
        map,
        (guard.x + target.x) * 0.5,
        (guard.y + target.y) * 0.5,
        METRICS.guardRadius * 0.6,
      )
    ) {
      guard.navPath = [];
      guard.lastPathGoalKey = null;
      const res = steerTowardPoint(
        guard,
        target.x,
        target.y,
        METRICS.guardChaseSpeed,
        METRICS.guardChaseTurnSpeed,
        dt,
        false,
      );
      if (res.arrived && !seenTarget) {
        guard.state = 'search';
        guard.searchTimer = METRICS.guardSearchDuration;
        guard.searchBaseAngle = guard.lastSeenHeading;
      }
      return;
    }

    const goalTile = [Math.floor(target.x), Math.floor(target.y)];
    const goalKey = keyOf(goalTile[0], goalTile[1]);
    if (guard.lastPathGoalKey !== goalKey || guard.navPath.length === 0) {
      guard.lastPathGoalKey = goalKey;
      guard.navPath = findTilePath(map, [Math.floor(guard.x), Math.floor(guard.y)], goalTile);
    }

    const done = followNavPath(guard, METRICS.guardChaseSpeed, METRICS.guardChaseTurnSpeed, dt, false);
    if (done && !seenTarget) {
      guard.state = 'search';
      guard.searchTimer = METRICS.guardSearchDuration;
      guard.searchBaseAngle = guard.lastSeenHeading;
      guard.lastPathGoalKey = null;
    }
    return;
  }

  if (guard.state === 'search') {
    guard.searchTimer -= dt;
    const progress = 1 - Math.max(0, guard.searchTimer) / METRICS.guardSearchDuration;
    const sweepOffset = Math.sin(progress * Math.PI * 2.2) * 1.75;
    const targetAngle = normalizeAngle(guard.searchBaseAngle + sweepOffset);
    const diff = normalizeAngle(targetAngle - guard.angle);
    const maxTurn = METRICS.guardTurnSpeed * 1.45 * dt;
    guard.angle =
      Math.abs(diff) <= maxTurn
        ? targetAngle
        : normalizeAngle(guard.angle + Math.sign(diff) * maxTurn);

    if (guard.searchTimer <= 0) {
      guard.state = 'patrol';
      guard.targetKind = null;
      guard.lastKnown = null;
      guard.lastPathGoalKey = null;
      const wp = guard.waypoints[guard.targetIdx];
      guard.navPath = findTilePath(map, [Math.floor(guard.x), Math.floor(guard.y)], wp);
    }
    return;
  }

  if (guard.navPath.length > 0) {
    followNavPath(guard, METRICS.guardSpeed, METRICS.guardTurnSpeed, dt, true);
    return;
  }

  let timeLeft = dt;
  let safety = 4;
  while (timeLeft > 0.00001 && safety-- > 0) {
    const [wx, wy] = guard.waypoints[guard.targetIdx];
    const res = steerTowardPoint(
      guard,
      wx + 0.5,
      wy + 0.5,
      METRICS.guardSpeed,
      METRICS.guardTurnSpeed,
      timeLeft,
      true,
    );
    timeLeft -= res.timeUsed;
    if (res.arrived) {
      guard.targetIdx = (guard.targetIdx + 1) % guard.waypoints.length;
    }
  }
}

// Apply LLM-generated tactical directive to the Shadow Thief Rival
export function setRivalStrategy(run, plan, provider = 'llm') {
  if (!run?.rival || !plan) return false;
  if (plan.strategy) run.rival.strategy = plan.strategy;
  if (plan.preferAbility) run.rival.preferAbility = plan.preferAbility;
  run.rival.aiProvider = provider;
  run.rival.repathTimer = 0; // immediately recompute path for new strategy
  return true;
}

// Compact JSON state snapshot sent to POST /api/rival-ai
export function buildRivalStateSnapshot(run) {
  const rv = run.rival;
  const pl = run.player;
  const livingGuards = run.guards.filter((g) => g.alive);
  const chasingRival = livingGuards.filter((g) => g.state === 'chase' && g.targetKind === 'rival').length;
  const minGuardDist = livingGuards.reduce(
    (min, g) => Math.min(min, Math.hypot(g.x - rv.x, g.y - rv.y)),
    99,
  );
  return {
    realm: run.map.name,
    relicName: run.map.relicName,
    elapsed: +run.elapsed.toFixed(1),
    relicHolder: run.relicHolder,
    rivalHasRelic: rv.hasRelic,
    playerHasRelic: pl.hasRelic,
    rivalHp: rv.hp,
    playerHp: pl.hp,
    distToPlayer: +Math.hypot(pl.x - rv.x, pl.y - rv.y).toFixed(1),
    distToRelic: +Math.hypot(run.relicPos.x - rv.x, run.relicPos.y - rv.y).toFixed(1),
    distToExit: +Math.hypot(run.map.rivalExit[0] + 0.5 - rv.x, run.map.rivalExit[1] + 0.5 - rv.y).toFixed(1),
    guardsChasingRival: chasingRival,
    nearestGuardDist: minGuardDist < 90 ? +minGuardDist.toFixed(1) : null,
    rivalAbilitiesReady: {
      stealth: rv.stealthCooldown <= 0 && rv.stealthTimer <= 0,
      strike: rv.attackCooldown <= 0,
      thunder: rv.hasRelic && rv.relicCooldown <= 0,
    },
    activeTraps: run.tripwires.filter((w) => !w.triggered).length,
  };
}

// Rival AI ("Shadow Thief") decision loop — combines LLM strategy with 60fps execution & all 3 player abilities!
function updateRival(run, elderMemory, dt) {
  const rival = run.rival;
  if (!rival.alive || run.status !== 'playing') return;

  // 1. Choose navigation target from LLM strategy (with safe hard fallbacks)
  let goalX;
  let goalY;
  if (rival.hasRelic) {
    goalX = run.map.rivalExit[0] + 0.5;
    goalY = run.map.rivalExit[1] + 0.5;
  } else if (rival.strategy === 'intercept_player' && run.player.alive) {
    goalX = run.player.x;
    goalY = run.player.y;
  } else if (rival.strategy === 'ambush') {
    // Ambush between Relic and Player Exit
    const ax = Math.round((run.map.exit[0] + run.map.relic[0]) / 2);
    const ay = Math.round((run.map.exit[1] + run.map.relic[1]) / 2);
    if (!isWall(run.map, ax, ay)) {
      goalX = ax + 0.5;
      goalY = ay + 0.5;
    } else {
      goalX = run.relicPos.x;
      goalY = run.relicPos.y;
    }
  } else if (rival.strategy === 'flank_relic' && run.relicHolder === 'none' && !rival.flankReached) {
    // Route around the outer eastern cliff/jade-pad flank before swooping onto the Relic
    const flank = run.map.realmId === 'sky_palace' ? [19, 5] : [18, 5];
    if (Math.hypot(flank[0] + 0.5 - rival.x, flank[1] + 0.5 - rival.y) < 1.2) {
      rival.flankReached = true;
      goalX = run.relicPos.x;
      goalY = run.relicPos.y;
    } else {
      goalX = flank[0] + 0.5;
      goalY = flank[1] + 0.5;
    }
  } else if (run.relicHolder === 'none') {
    goalX = run.relicPos.x;
    goalY = run.relicPos.y;
  } else {
    goalX = run.player.x;
    goalY = run.player.y;
  }

  // 2. Tactical ability decisions (honoring LLM preferAbility + reactive reflexes!)
  const chasingGuards = run.guards.filter(
    (g) => g.alive && g.stunTimer <= 0 && g.state === 'chase' && g.targetKind === 'rival',
  );
  const nearbyGuards = run.guards.filter(
    (g) => g.alive && g.stunTimer <= 0 && Math.hypot(g.x - rival.x, g.y - rival.y) <= METRICS.relicThunderRadius - 0.3,
  );
  const distToPlayer = Math.hypot(run.player.x - rival.x, run.player.y - rival.y);

  // Use Relic Thunder if holding relic and guards/player close in (or LLM requested thunder!)
  if (
    rival.hasRelic &&
    rival.relicCooldown <= 0 &&
    rival.stunTimer <= 0 &&
    (nearbyGuards.length > 0 ||
      (run.player.alive && distToPlayer <= 2.4) ||
      (rival.preferAbility === 'thunder' && (nearbyGuards.length > 0 || distToPlayer <= 3.1)))
  ) {
    performFighterThunder(run, rival, 'rival');
    if (rival.preferAbility === 'thunder') rival.preferAbility = 'none';
  }

  // Use Shadow Veil stealth when chased closely OR when LLM prefers stealth near any guard
  const wantsStealth =
    chasingGuards.some((g) => Math.hypot(g.x - rival.x, g.y - rival.y) <= 2.6) ||
    (rival.preferAbility === 'stealth' && nearbyGuards.length > 0);
  if (wantsStealth && rival.stealthCooldown <= 0 && rival.stealthTimer <= 0) {
    activateFighterStealth(run, rival, 'rival');
    if (rival.preferAbility === 'stealth') rival.preferAbility = 'none';
  }

  // Use Qi Strike against close guards OR against the player (when carrying relic, intercepting, or LLM requested strike!)
  if (rival.attackCooldown <= 0 && rival.stunTimer <= 0) {
    const closeGuard = run.guards.some(
      (g) =>
        g.alive &&
        g.stunTimer <= 0 &&
        Math.hypot(g.x - rival.x, g.y - rival.y) <= METRICS.attackRange &&
        hasLineOfSight(run.map, rival.x, rival.y, g.x, g.y),
    );
    const aggressiveVsPlayer =
      run.player.hasRelic ||
      rival.strategy === 'intercept_player' ||
      rival.preferAbility === 'strike';
    const strikePlayer =
      run.player.alive &&
      run.player.stealthTimer <= 0 &&
      aggressiveVsPlayer &&
      distToPlayer <= METRICS.attackRange &&
      hasLineOfSight(run.map, rival.x, rival.y, run.player.x, run.player.y);

    if (closeGuard || strikePlayer) {
      performFighterAttack(run, elderMemory, rival, 'rival');
      if (run.status !== 'playing') return;
    }
  }

  // 3. Navigate cleanly via BFS pathing
  rival.repathTimer -= dt;
  const goalTile = [Math.floor(goalX), Math.floor(goalY)];
  const goalKey = keyOf(goalTile[0], goalTile[1]);
  if (rival.lastGoalKey !== goalKey || rival.navPath.length === 0 || rival.repathTimer <= 0) {
    rival.lastGoalKey = goalKey;
    rival.repathTimer = 0.4;
    rival.navPath = findTilePath(run.map, [Math.floor(rival.x), Math.floor(rival.y)], goalTile);
  }

  let steerX = goalX - rival.x;
  let steerY = goalY - rival.y;
  if (rival.navPath.length > 0) {
    const [nx, ny] = rival.navPath[0];
    const tx = nx + 0.5;
    const ty = ny + 0.5;
    if (Math.hypot(tx - rival.x, ty - rival.y) < 0.22) {
      rival.navPath.shift();
    }
    if (rival.navPath.length > 0) {
      steerX = rival.navPath[0][0] + 0.5 - rival.x;
      steerY = rival.navPath[0][1] + 0.5 - rival.y;
    }
  }

  moveFighter(run.map, rival, steerX, steerY, METRICS.rivalSpeed, dt);
}

function tickFighterTimers(actor, dt) {
  if (actor.stealthTimer > 0) actor.stealthTimer = Math.max(0, actor.stealthTimer - dt);
  if (actor.stealthCooldown > 0) actor.stealthCooldown = Math.max(0, actor.stealthCooldown - dt);
  if (actor.invulnTimer > 0) actor.invulnTimer = Math.max(0, actor.invulnTimer - dt);
  if (actor.hitFlashTimer > 0) actor.hitFlashTimer = Math.max(0, actor.hitFlashTimer - dt);
  if (actor.stunTimer > 0) actor.stunTimer = Math.max(0, actor.stunTimer - dt);
  if (actor.slowTimer > 0) actor.slowTimer = Math.max(0, actor.slowTimer - dt);
  if (actor.kbTimer > 0) actor.kbTimer = Math.max(0, actor.kbTimer - dt);
  if (actor.attackCooldown > 0) actor.attackCooldown = Math.max(0, actor.attackCooldown - dt);
  if (actor.relicCooldown > 0) actor.relicCooldown = Math.max(0, actor.relicCooldown - dt);
}

function finishRun(run, elderMemory, status, loseReason = null, caughtBy = null) {
  run.status = status;
  run.loseReason = loseReason;
  run.caughtBy = caughtBy;
  if (elderMemory) {
    if (status === 'won') elderMemory.wins += 1;
    else elderMemory.losses += 1;
    const summary = summarizeRun(run);
    const { counter, line } = adaptElder(run.map, elderMemory, summary);
    run.summary = summary;
    run.elderCounter = counter;
    run.elderLine = line;
  }
  return run;
}

// Real-time simulation step (call each animation frame with clamped dt)
export function tickRun(run, input, dt, elderMemory) {
  if (run.status !== 'playing') return run;
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  run.elapsed += clampedDt;

  tickFighterTimers(run.player, clampedDt);
  tickFighterTimers(run.rival, clampedDt);

  for (let i = run.slashes.length - 1; i >= 0; i--) {
    run.slashes[i].timer -= clampedDt;
    if (run.slashes[i].timer <= 0) run.slashes.splice(i, 1);
  }
  run.lastSlash = run.slashes.find((s) => s.owner === 'player') ?? null;

  for (let i = run.thunders.length - 1; i >= 0; i--) {
    run.thunders[i].timer -= clampedDt;
    if (run.thunders[i].timer <= 0) run.thunders.splice(i, 1);
  }
  run.lastThunder = run.thunders[run.thunders.length - 1] ?? null;

  // 1. Move player smoothly
  moveFighter(run.map, run.player, input.x ?? 0, input.y ?? 0, METRICS.playerSpeed, clampedDt);

  // 2. Log player tile transitions for The Elder's habit profile
  const tx = Math.floor(run.player.x);
  const ty = Math.floor(run.player.y);
  const tileKey = keyOf(tx, ty);
  if (tileKey !== run.player.lastTileKey) {
    run.player.lastTileKey = tileKey;
    run.log.steps += 1;
    run.log.tilesVisited[tileKey] = (run.log.tilesVisited[tileKey] ?? 0) + 1;

    const ch = tileAt(run.map, tx, ty);
    if (ch === 'V') run.log.ventsUsed += 1;
    else if (ch === 'S') run.log.shortcutsUsed += 1;
    else if (isWallAdjacent(run.map, tx, ty)) {
      run.log.wallHugSteps += 1;
      run.log.wallHugTiles[tileKey] = (run.log.wallHugTiles[tileKey] ?? 0) + 1;
    }
  }

  // 3. Update Shadow Thief Rival AI
  updateRival(run, elderMemory, clampedDt);
  if (run.status !== 'playing') return run;

  // 4. Update living guards (stunned guards cannot move or spot!)
  for (const g of run.guards) {
    if (g.hitFlashTimer > 0) g.hitFlashTimer = Math.max(0, g.hitFlashTimer - clampedDt);
    if (!g.alive) continue;
    if (g.stunTimer > 0) {
      g.stunTimer = Math.max(0, g.stunTimer - clampedDt);
      continue;
    }
    updateGuard(run.map, g, run.player, run.rival, clampedDt);
  }

  // 5. Relic pickup (race between Player & Shadow Thief Rival!)
  if (run.relicHolder === 'none') {
    const rx = run.relicPos.x;
    const ry = run.relicPos.y;
    if (Math.hypot(run.player.x - rx, run.player.y - ry) <= METRICS.pickupRadius) {
      run.player.hasRelic = true;
      run.relicHolder = 'player';
      recordRunEvent(run, 'relic', rx, ry, 'THUNDER UNLOCKED [E]');
    } else if (
      run.rival.alive &&
      Math.hypot(run.rival.x - rx, run.rival.y - ry) <= METRICS.pickupRadius
    ) {
      run.rival.hasRelic = true;
      run.relicHolder = 'rival';
      recordRunEvent(run, 'rival', rx, ry, 'RIVAL STOLE RELIC!');
    }
  }

  // 6. Elder Trap check (both Player and Rival can trip seals!)
  for (const wire of run.tripwires) {
    if (wire.triggered) continue;
    const wx = wire.x + 0.5;
    const wy = wire.y + 0.5;
    if (Math.hypot(run.player.x - wx, run.player.y - wy) <= METRICS.tripwireRadius) {
      triggerTrap(run, elderMemory, wire, run.player, 'player');
      if (run.status !== 'playing') return run;
    } else if (
      run.rival.alive &&
      Math.hypot(run.rival.x - wx, run.rival.y - wy) <= METRICS.tripwireRadius
    ) {
      triggerTrap(run, elderMemory, wire, run.rival, 'rival');
    }
  }

  // 7. Win / Rival Win checks
  if (run.player.hasRelic) {
    const ex = run.map.exit[0] + 0.5;
    const ey = run.map.exit[1] + 0.5;
    if (Math.hypot(run.player.x - ex, run.player.y - ey) <= METRICS.pickupRadius) {
      return finishRun(run, elderMemory, 'won', null, null);
    }
  }
  if (run.rival.alive && run.rival.hasRelic) {
    const rx = run.map.rivalExit[0] + 0.5;
    const ry = run.map.rivalExit[1] + 0.5;
    if (Math.hypot(run.rival.x - rx, run.rival.y - ry) <= METRICS.pickupRadius) {
      return finishRun(run, elderMemory, 'lost', 'rival', {
        type: 'rival',
        x: run.rival.x,
        y: run.rival.y,
      });
    }
  }

  // 8. Guard physical contact check against both Player & Rival
  for (const g of run.guards) {
    if (!g.alive || g.stunTimer > 0) continue;
    if (
      run.player.stealthTimer <= 0 &&
      run.player.invulnTimer <= 0 &&
      isTouchingGuard(g, run.player.x, run.player.y)
    ) {
      applyFighterDamage(run, elderMemory, run.player, 'player', 'guard', {
        type: 'guard',
        guardId: g.id,
        x: g.x,
        y: g.y,
      });
      if (run.status !== 'playing') return run;
    }
    if (
      run.rival.alive &&
      run.rival.stealthTimer <= 0 &&
      run.rival.invulnTimer <= 0 &&
      isTouchingGuard(g, run.rival.x, run.rival.y)
    ) {
      applyFighterDamage(run, elderMemory, run.rival, 'rival', 'guard', {
        type: 'guard',
        guardId: g.id,
        x: g.x,
        y: g.y,
      });
    }
  }

  return run;
}
