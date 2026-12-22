// Core mechanics for Secret Realm Heist — real-time smooth movement & Elder AI (zero DOM deps)

export const METRICS = Object.freeze({
  tileSize: 32,
  playerSpeed: 4.8,       // tiles / sec
  playerSlowFactor: 0.48, // speed multiplier while slowed by Mire trap
  playerRadius: 0.28,     // tiles (fits smoothly through 1-tile vents/doors)
  playerMaxHp: 3,         // hits before defeat
  playerInvulnDuration: 0.9, // short invincibility window after taking damage
  playerKnockbackSpeed: 2.3, // gentle smooth knockback speed (tiles / sec)
  playerKnockbackDuration: 0.14, // ~0.32 tiles total push on every non-lethal hit
  guardSpeed: 2.0,        // tiles / sec (patrol — slightly toned down)
  guardChaseSpeed: 3.25,  // tiles / sec (chase — slightly toned down)
  guardTurnSpeed: 2.8,    // rad / sec (patrol corner turn)
  guardChaseTurnSpeed: 6.5, // rad / sec (alert turn while chasing / tracking)
  guardSearchDuration: 2.8, // seconds sweeping last known spot before returning
  guardRadius: 0.28,      // tiles
  guardMaxHp: 3,          // hits to defeat a guard
  guardVision: 4.3,       // tiles (wider reach while keeping entry spawn safe)
  guardFovHalfAngle: 0.68, // radians (~39 deg half-angle => 78 deg cone)
  guardHearRadius: 1.25,  // close-range footstep awareness (bypassed by Stealth)
  pickupRadius: 0.46,     // tiles
  tripwireRadius: 0.30,   // tiles
  trapStunDuration: 1.1,  // seconds player is stunned by Bell-Stun trap
  trapSlowDuration: 3.0,  // seconds player is slowed by Mire-Bind trap
  stealthDuration: 1.0,   // seconds of invisibility + instant aggro drop
  stealthCooldown: 5.0,   // seconds before stealth can be used again
  attackRange: 1.45,      // tiles (generous reach, larger than guard hitbox)
  attackArcHalfAngle: Math.PI / 4, // 45 deg half-angle => 90 deg AoE arc
  attackCooldown: 0.45,   // seconds between strikes (prevents infinite hits/sec)
  attackArcDuration: 0.16, // visual slash duration
  relicThunderRadius: 3.1, // tiles 360-deg AoE thunder stun radius
  relicThunderStun: 2.6,  // seconds guards are stunned by Relic Thunder
  relicThunderCooldown: 6.0, // seconds between thunder casts
  relicThunderVfxDuration: 0.48, // visual lightning & shockwave duration
  maxActiveCounters: 4,
});

// Open multi-platform floating Abyssal Sanctum (matches reference artwork layout)
// ' ' = open abyss chasm, '.' = temple stone, 'V' = cavern ledge / Torii flank,
// 'S' = arched stone bridge, 'P' = start courtyard, 'R' = crystal sanctum, 'E' = cavern portal
export const MAP_ROWS = [
  '     ......  ',
  '  E  ......  ',
  '  VVVV..R..  ',
  '  V  ......  ',
  '  V  ...     ',
  ' ... ....    ',
  ' ........    ',
  ' ... SS      ',
  ' ... SS      ',
  '  .. SS      ',
  '  ......     ',
  '   .....     ',
  '   .P..      ',
  '             ',
];

const ORTHO = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export const keyOf = (x, y) => `${x},${y}`;

export function parseMap(rows = MAP_ROWS) {
  const grid = rows.map((r) => r.split(''));
  let start = [1, 6];
  let relic = [8, 6];
  let exit = [15, 6];

  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      const ch = grid[y][x];
      if (ch === 'P') start = [x, y];
      else if (ch === 'R') relic = [x, y];
      else if (ch === 'E') exit = [x, y];
    }
  }
  return {
    grid,
    width: grid[0].length,
    height: grid.length,
    start,
    relic,
    exit,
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

// Step 6: BFS path check from start -> relic -> exit (walls + tripwires are impassable)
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

// Shortest orthogonal tile path (used for guard chase around corners & patrol return)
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
  if (
    blocked.has(keyOf(map.start[0], map.start[1])) ||
    blocked.has(keyOf(map.relic[0], map.relic[1])) ||
    blocked.has(keyOf(map.exit[0], map.exit[1]))
  ) {
    return false;
  }
  return (
    canReach(map, map.start, map.relic, blocked) &&
    canReach(map, map.relic, map.exit, blocked)
  );
}

// Waypoint patrol loops matching reference guard placements (Upper-Left Terrace + Arched Bridge)
export const BASE_GUARDS = [
  {
    id: 'west_guard',
    name: 'Terrace Sentinel',
    waypoints: [
      [2, 5], [2, 7],
    ],
  },
  {
    id: 'east_guard',
    name: 'Bridge Sentinel',
    waypoints: [
      [6, 8], [6, 6], [7, 5], [6, 6],
    ],
  },
];

// Fixed counter pool for The Elder tailored to the floating Abyssal Sanctum
// Trap kinds: 'damage' (Blood-Silk -1 HP), 'alarm' (Bell-Stun + alerts guards), 'slow' (Mire-Bind)
export const COUNTER_POOL = [
  {
    id: 'vent_wire_west',
    habit: 'vents',
    type: 'tripwire',
    trapKind: 'alarm',
    pos: [2, 3],
    label: 'Bell-Stun Trap on Cavern Ledge',
    line: 'You like the cliff ledge. One step rings the bronze bell and freezes your stride.',
  },
  {
    id: 'vent_guard',
    habit: 'vents',
    type: 'guard_move',
    guardId: 'west_guard',
    waypoints: [[3, 2], [5, 2]],
    label: 'Terrace Sentinel guards Torii Gate',
    line: 'You keep slipping through the timber gate. My sentinel waits there now.',
  },
  {
    id: 'shortcut_wire_south',
    habit: 'shortcuts',
    type: 'tripwire',
    trapKind: 'slow',
    pos: [5, 8],
    label: 'Mire-Bind Trap on Arched Bridge',
    line: 'The arched bridge grows predictable. Let spirit mire weigh down your boots.',
  },
  {
    id: 'shortcut_guard',
    habit: 'shortcuts',
    type: 'guard_move',
    guardId: 'east_guard',
    waypoints: [[5, 4], [7, 4]],
    label: 'Bridge Sentinel holds Sanctum Stairs',
    line: 'You charge the bridge every run. My sentinel now holds the stairs.',
  },
  {
    id: 'wall_wire_dynamic',
    habit: 'wall_hugging',
    type: 'tripwire',
    trapKind: 'damage',
    dynamic: 'wall_hug',
    fallbackPos: [3, 10],
    label: 'Blood-Silk Trap along balustrade',
    line: 'You cling to the stone railings like a shadow. Watch for blood-silk wire.',
  },
  {
    id: 'wall_wire_east',
    habit: 'wall_hugging',
    type: 'tripwire',
    trapKind: 'alarm',
    pos: [6, 2],
    label: 'Bell-Stun Trap at Sanctum Rim',
    line: 'Every balustrade you lean on now rings my alarm.',
  },
  {
    id: 'route_guard_sanctum',
    habit: 'route_repeat',
    type: 'guard_move',
    guardId: 'east_guard',
    waypoints: [[6, 1], [9, 1], [9, 3], [6, 3]],
    label: 'Sentinel orbits the Jade Crystal',
    line: 'You walk the same stones twice. I shifted the watch to the crystal.',
  },
  {
    id: 'route_wire_dynamic',
    habit: 'route_repeat',
    type: 'tripwire',
    trapKind: 'damage',
    dynamic: 'hot_tile',
    fallbackPos: [6, 5],
    label: 'Blood-Silk Trap on favorite landing',
    line: 'Your footsteps leave grooves in the stone. I strung crimson wire across your crossing.',
  },
];

function angleBetween(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

export function buildGuards(activeCounters) {
  const overrides = new Map();
  for (const c of activeCounters) {
    if (c.type === 'guard_move') overrides.set(c.guardId, c.waypoints);
  }
  return BASE_GUARDS.map((g) => {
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

// Raycast in tile space; returns hit point [x, y] stopping at walls or maxDist
// ponytail: fixed-step raymarch (0.08 tile step); swap to grid DDA if map/ray count grows large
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
  // Close-range footstep awareness even outside cone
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

export function createRun(map, elderMemory) {
  const guards = buildGuards(elderMemory.activeCounters);
  const tripwires = buildTripwires(elderMemory.activeCounters);
  const [sx, sy] = map.start;

  return {
    map,
    runNumber: elderMemory.runCount + 1,
    status: 'playing', // 'playing' | 'won' | 'lost'
    loseReason: null,  // 'guard' | 'tripwire' | null
    caughtBy: null,    // { type: 'guard'|'tripwire', guardId?, x, y } | null
    elapsed: 0,
    player: {
      x: sx + 0.5,
      y: sy + 0.5,
      facingX: 1,
      facingY: 0,
      hp: METRICS.playerMaxHp,
      maxHp: METRICS.playerMaxHp,
      invulnTimer: 0,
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
      lastTileKey: keyOf(sx, sy),
    },
    guards,
    tripwires,
    lastSlash: null,   // { x, y, angle, timer, hitCount }
    lastThunder: null, // { x, y, timer, targets: [{x, y}] }
    lastEvent: null,   // { tick, kind, x, y, text } for floating UI callouts
    eventTick: 0,
    damageTick: 0,     // increments whenever player takes a hit (for red flash / shake)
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
  elderMemory.runCount += 1;
  elderMemory.habitTotals[summary.topHabit] =
    (elderMemory.habitTotals[summary.topHabit] ?? 0) + 1;
  elderMemory.lastSummary = summary;

  const habitOrder = Object.entries(summary.scores)
    .sort((a, b) => b[1] - a[1])
    .map(([h]) => h);

  const orderedPool = [];
  for (const h of habitOrder) {
    for (const c of COUNTER_POOL) {
      if (c.habit === h) orderedPool.push(c);
    }
  }

  const existingTripwires = buildTripwires(elderMemory.activeCounters);
  const existingIds = new Set(elderMemory.activeCounters.map((c) => c.id));
  const currentGuards = buildGuards(elderMemory.activeCounters);
  const guardSpawns = new Set(
    currentGuards.map((g) => keyOf(Math.floor(g.x), Math.floor(g.y))),
  );
  const wireKeys = new Set(existingTripwires.map((t) => keyOf(t.x, t.y)));
  const blockedForPlacement = new Set([
    keyOf(map.start[0], map.start[1]),
    keyOf(map.relic[0], map.relic[1]),
    keyOf(map.exit[0], map.exit[1]),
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

function movePlayer(map, player, ix, iy, dt) {
  const r = METRICS.playerRadius;

  // Apply smooth wall-sliding knockback first (works cleanly on every non-lethal hit, even near railings!)
  if (player.kbTimer > 0) {
    const kbx = player.kbVx * dt;
    const kby = player.kbVy * dt;
    if (!collidesWithWall(map, player.x + kbx, player.y, r)) player.x += kbx;
    if (!collidesWithWall(map, player.x, player.y + kby, r)) player.y += kby;
    return;
  }

  // Rooted while stunned by Bell-Stun trap
  if (player.stunTimer > 0) return;

  const len = Math.hypot(ix, iy);
  if (len < 0.001) return;

  const speed = METRICS.playerSpeed * (player.slowTimer > 0 ? METRICS.playerSlowFactor : 1);
  const vx = (ix / len) * speed * dt;
  const vy = (iy / len) * speed * dt;

  player.facingX = ix / len;
  player.facingY = iy / len;

  // Axis-separated movement for smooth wall sliding
  if (vx !== 0) {
    const nx = player.x + vx;
    if (!collidesWithWall(map, nx, player.y, r)) {
      player.x = nx;
    } else if (iy === 0) {
      // Subtle corner-assist nudge into 1-tile doorways/vents
      const centerY = Math.floor(player.y) + 0.5;
      const diff = centerY - player.y;
      if (Math.abs(diff) > 0.01 && Math.abs(diff) < 0.35) {
        const nudge = Math.sign(diff) * Math.min(Math.abs(diff), Math.abs(vx));
        if (!collidesWithWall(map, player.x, player.y + nudge, r)) {
          player.y += nudge;
        }
      }
    }
  }

  if (vy !== 0) {
    const ny = player.y + vy;
    if (!collidesWithWall(map, player.x, ny, r)) {
      player.y = ny;
    } else if (ix === 0) {
      const centerX = Math.floor(player.x) + 0.5;
      const diff = centerX - player.x;
      if (Math.abs(diff) > 0.01 && Math.abs(diff) < 0.35) {
        const nudge = Math.sign(diff) * Math.min(Math.abs(diff), Math.abs(vy));
        if (!collidesWithWall(map, player.x + nudge, player.y, r)) {
          player.x += nudge;
        }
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

  // Smoothly turn while moving (used in chase)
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

export function activateStealth(run) {
  if (run.status !== 'playing') return false;
  if (run.player.stealthTimer > 0 || run.player.stealthCooldown > 0) return false;

  run.player.stealthTimer = METRICS.stealthDuration;
  run.player.stealthCooldown = METRICS.stealthCooldown;
  run.log.stealthUsed += 1;

  // Immediately clear aggro on all living chasing / searching guards
  for (const g of run.guards) {
    if (!g.alive) continue;
    if (g.state !== 'patrol') {
      g.state = 'patrol';
      g.lastKnown = null;
      g.lastPathGoalKey = null;
      g.searchTimer = 0;
      const wp = g.waypoints[g.targetIdx];
      g.navPath = findTilePath(run.map, [Math.floor(g.x), Math.floor(g.y)], wp);
    }
  }
  return true;
}

function pushEntity(map, entity, dx, dy, amount, radius) {
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return;
  const nx = entity.x + (dx / len) * amount;
  const ny = entity.y + (dy / len) * amount;
  if (!collidesWithWall(map, nx, entity.y, radius)) entity.x = nx;
  if (!collidesWithWall(map, entity.x, ny, radius)) entity.y = ny;
}

export function triggerAttack(run) {
  if (run.status !== 'playing' || run.player.stunTimer > 0) {
    return { fired: false, hitCount: 0, defeatedCount: 0 };
  }
  if (run.player.attackCooldown > 0) return { fired: false, hitCount: 0, defeatedCount: 0 };

  // Auto-face directly toward the closest living guard
  let closest = null;
  let closestDist = Infinity;
  for (const g of run.guards) {
    if (!g.alive) continue;
    const d = Math.hypot(g.x - run.player.x, g.y - run.player.y);
    if (d < closestDist) {
      closestDist = d;
      closest = g;
    }
  }

  let attackAngle = Math.atan2(run.player.facingY, run.player.facingX);
  if (closest) {
    attackAngle = Math.atan2(closest.y - run.player.y, closest.x - run.player.x);
    run.player.facingX = Math.cos(attackAngle);
    run.player.facingY = Math.sin(attackAngle);
  }

  // Swinging breaks stealth and starts attack delay
  run.player.stealthTimer = 0;
  run.player.attackCooldown = METRICS.attackCooldown;
  run.log.attacksUsed += 1;

  // Hit every living guard inside the generous 90-degree AoE arc (and with clear LOS)
  const reach = METRICS.attackRange + METRICS.guardRadius;
  let hitCount = 0;
  let defeatedCount = 0;

  for (const g of run.guards) {
    if (!g.alive) continue;
    const dx = g.x - run.player.x;
    const dy = g.y - run.player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > reach) continue;

    const pointBlank = dist <= METRICS.playerRadius + METRICS.guardRadius * 1.1;
    const angleDiff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - attackAngle));
    if (!pointBlank && angleDiff > METRICS.attackArcHalfAngle) continue;
    if (!hasLineOfSight(run.map, run.player.x, run.player.y, g.x, g.y)) continue;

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
      g.lastKnown = { x: run.player.x, y: run.player.y };
      g.searchTimer = 0;
    }
  }

  run.lastSlash = {
    x: run.player.x,
    y: run.player.y,
    angle: attackAngle,
    timer: METRICS.attackArcDuration,
    hitCount,
  };

  return { fired: true, hitCount, defeatedCount };
}

function recordRunEvent(run, kind, x, y, text) {
  run.eventTick += 1;
  run.lastEvent = { tick: run.eventTick, kind, x, y, text };
}

// Relic Thunder ability: available while holding the stolen Jade Crystal, stuns all nearby guards
export function triggerRelicThunder(run) {
  if (run.status !== 'playing') return { fired: false, stunnedCount: 0 };
  if (!run.player.hasRelic) return { fired: false, stunnedCount: 0 };
  if (run.player.relicCooldown > 0 || run.player.stunTimer > 0) {
    return { fired: false, stunnedCount: 0 };
  }

  run.player.relicCooldown = METRICS.relicThunderCooldown;
  run.player.stealthTimer = 0;

  const targets = [];
  for (const g of run.guards) {
    if (!g.alive) continue;
    const dx = g.x - run.player.x;
    const dy = g.y - run.player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > METRICS.relicThunderRadius) continue;

    g.stunTimer = METRICS.relicThunderStun;
    g.hitFlashTimer = 0.25;
    pushEntity(run.map, g, dx, dy, 0.28, METRICS.guardRadius);
    targets.push({ x: g.x, y: g.y });
  }

  run.lastThunder = {
    x: run.player.x,
    y: run.player.y,
    timer: METRICS.relicThunderVfxDuration,
    targets,
  };
  recordRunEvent(
    run,
    'thunder',
    run.player.x,
    run.player.y,
    targets.length > 0 ? `THUNDER STUN ×${targets.length}!` : 'JADE THUNDER!',
  );

  return { fired: true, stunnedCount: targets.length };
}

function applyPlayerDamage(run, elderMemory, reason, source) {
  if (run.player.invulnTimer > 0) return false;

  run.player.hp = Math.max(0, run.player.hp - 1);
  run.damageTick += 1;
  recordRunEvent(run, 'damage', run.player.x, run.player.y, '-1 HP');

  // No knockback on lethal hit (clean death reveal)
  if (run.player.hp <= 0) {
    run.player.kbTimer = 0;
    finishRun(run, elderMemory, 'lost', reason, source);
    return true;
  }

  // Smooth gentle knockback + short invincibility window on EVERY non-lethal hit
  run.player.invulnTimer = METRICS.playerInvulnDuration;
  let dx = run.player.x - source.x;
  let dy = run.player.y - source.y;
  let len = Math.hypot(dx, dy);
  if (len < 0.01) {
    dx = -run.player.facingX || 1;
    dy = -run.player.facingY || 0;
    len = Math.hypot(dx, dy) || 1;
  }
  run.player.kbVx = (dx / len) * METRICS.playerKnockbackSpeed;
  run.player.kbVy = (dy / len) * METRICS.playerKnockbackSpeed;
  run.player.kbTimer = METRICS.playerKnockbackDuration;
  return true;
}

function triggerTrap(run, elderMemory, wire) {
  const wx = wire.x + 0.5;
  const wy = wire.y + 0.5;
  wire.triggered = true;
  run.log.tripwiresHit += 1;

  if (wire.trapKind === 'alarm') {
    // Bell-Stun Trap: roots player briefly and draws all living guards to investigate!
    run.player.stunTimer = Math.max(run.player.stunTimer, METRICS.trapStunDuration);
    for (const g of run.guards) {
      if (!g.alive || g.stunTimer > 0) continue;
      if (g.state !== 'chase') g.state = 'investigate';
      g.lastKnown = { x: wx, y: wy };
      g.lastSeenHeading = Math.atan2(run.player.facingY, run.player.facingX);
      g.lastPathGoalKey = null;
      g.searchTimer = 0;
    }
    recordRunEvent(run, 'alarm', wx, wy, 'STUNNED! ALARM!');
    return;
  }

  if (wire.trapKind === 'slow') {
    // Mire-Bind Trap: slows player movement speed
    run.player.slowTimer = Math.max(run.player.slowTimer, METRICS.trapSlowDuration);
    recordRunEvent(run, 'slow', wx, wy, 'SLOWED!');
    return;
  }

  // Default 'damage' (Blood-Silk Trap): deals 1 HP damage
  applyPlayerDamage(run, elderMemory, 'tripwire', { type: 'tripwire', x: wx, y: wy });
}

function updateGuard(map, guard, player, dt) {
  const seesPlayer =
    player.stealthTimer <= 0 && canGuardSeePoint(map, guard, player.x, player.y);

  if (seesPlayer) {
    guard.state = 'chase';
    guard.lastKnown = { x: player.x, y: player.y };
    guard.lastSeenHeading = Math.atan2(player.facingY, player.facingX);
    guard.searchTimer = 0;
  } else if (guard.state === 'chase') {
    // Player slipped out of sight: keep tracking directly to the exact last-seen spot!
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
      if (res.arrived && !seesPlayer) {
        guard.state = 'search';
        guard.searchTimer = METRICS.guardSearchDuration;
        // Start sweeping centered on the direction the player was fleeing!
        guard.searchBaseAngle = guard.lastSeenHeading;
      }
      return;
    }

    // Recompute BFS path only when goal tile changes or path is empty
    const goalTile = [Math.floor(target.x), Math.floor(target.y)];
    const goalKey = keyOf(goalTile[0], goalTile[1]);
    if (guard.lastPathGoalKey !== goalKey || guard.navPath.length === 0) {
      guard.lastPathGoalKey = goalKey;
      guard.navPath = findTilePath(map, [Math.floor(guard.x), Math.floor(guard.y)], goalTile);
    }

    const done = followNavPath(guard, METRICS.guardChaseSpeed, METRICS.guardChaseTurnSpeed, dt, false);
    if (done && !seesPlayer) {
      guard.state = 'search';
      guard.searchTimer = METRICS.guardSearchDuration;
      guard.searchBaseAngle = guard.lastSeenHeading;
      guard.lastPathGoalKey = null;
    }
    return;
  }

  if (guard.state === 'search') {
    guard.searchTimer -= dt;
    // Wide ~200-deg sweep centered on player's escape heading to re-acquire them!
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
      guard.lastKnown = null;
      guard.lastPathGoalKey = null;
      const wp = guard.waypoints[guard.targetIdx];
      guard.navPath = findTilePath(map, [Math.floor(guard.x), Math.floor(guard.y)], wp);
    }
    return;
  }

  // 'patrol' state: finish any return path first, then follow patrol loop with smooth corner turns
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

function finishRun(run, elderMemory, status, loseReason = null, caughtBy = null) {
  run.status = status;
  run.loseReason = loseReason;
  run.caughtBy = caughtBy;
  if (status === 'won') elderMemory.wins += 1;
  else elderMemory.losses += 1;

  const summary = summarizeRun(run);
  const { counter, line } = adaptElder(run.map, elderMemory, summary);
  run.summary = summary;
  run.elderCounter = counter;
  run.elderLine = line;
  return run;
}

// Real-time simulation step (call each animation frame with clamped dt)
export function tickRun(run, input, dt, elderMemory) {
  if (run.status !== 'playing') return run;
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  run.elapsed += clampedDt;

  if (run.player.stealthTimer > 0) {
    run.player.stealthTimer = Math.max(0, run.player.stealthTimer - clampedDt);
  }
  if (run.player.stealthCooldown > 0) {
    run.player.stealthCooldown = Math.max(0, run.player.stealthCooldown - clampedDt);
  }
  if (run.player.invulnTimer > 0) {
    run.player.invulnTimer = Math.max(0, run.player.invulnTimer - clampedDt);
  }
  if (run.player.stunTimer > 0) {
    run.player.stunTimer = Math.max(0, run.player.stunTimer - clampedDt);
  }
  if (run.player.slowTimer > 0) {
    run.player.slowTimer = Math.max(0, run.player.slowTimer - clampedDt);
  }
  if (run.player.kbTimer > 0) {
    run.player.kbTimer = Math.max(0, run.player.kbTimer - clampedDt);
  }
  if (run.player.attackCooldown > 0) {
    run.player.attackCooldown = Math.max(0, run.player.attackCooldown - clampedDt);
  }
  if (run.player.relicCooldown > 0) {
    run.player.relicCooldown = Math.max(0, run.player.relicCooldown - clampedDt);
  }
  if (run.lastSlash) {
    run.lastSlash.timer -= clampedDt;
    if (run.lastSlash.timer <= 0) run.lastSlash = null;
  }
  if (run.lastThunder) {
    run.lastThunder.timer -= clampedDt;
    if (run.lastThunder.timer <= 0) run.lastThunder = null;
  }

  // 1. Move player smoothly
  movePlayer(run.map, run.player, input.x ?? 0, input.y ?? 0, clampedDt);

  // 2. Log tile transitions for The Elder's habit profile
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

  // 3. Update living guards continuously (stunned guards cannot move or spot!)
  for (const g of run.guards) {
    if (g.hitFlashTimer > 0) g.hitFlashTimer = Math.max(0, g.hitFlashTimer - clampedDt);
    if (!g.alive) continue;
    if (g.stunTimer > 0) {
      g.stunTimer = Math.max(0, g.stunTimer - clampedDt);
      continue;
    }
    updateGuard(run.map, g, run.player, clampedDt);
  }

  // 4. Relic pickup
  if (!run.player.hasRelic) {
    const rx = run.map.relic[0] + 0.5;
    const ry = run.map.relic[1] + 0.5;
    if (Math.hypot(run.player.x - rx, run.player.y - ry) <= METRICS.pickupRadius) {
      run.player.hasRelic = true;
      recordRunEvent(run, 'relic', rx, ry, 'THUNDER UNLOCKED [E]');
    }
  }

  // 5. Elder Trap check (Blood-Silk damage | Bell-Stun + alarm | Mire-Bind slow)
  for (const wire of run.tripwires) {
    if (wire.triggered) continue;
    const wx = wire.x + 0.5;
    const wy = wire.y + 0.5;
    if (Math.hypot(run.player.x - wx, run.player.y - wy) <= METRICS.tripwireRadius) {
      triggerTrap(run, elderMemory, wire);
      if (run.status !== 'playing') return run;
    }
  }

  // 6. Win at exit with relic
  if (run.player.hasRelic) {
    const ex = run.map.exit[0] + 0.5;
    const ey = run.map.exit[1] + 0.5;
    if (Math.hypot(run.player.x - ex, run.player.y - ey) <= METRICS.pickupRadius) {
      return finishRun(run, elderMemory, 'won', null, null);
    }
  }

  // 7. Guard physical contact check (stunned guards cannot hurt you; stealth & i-frames protect)
  if (run.player.stealthTimer <= 0 && run.player.invulnTimer <= 0) {
    for (const g of run.guards) {
      if (!g.alive || g.stunTimer > 0) continue;
      if (isTouchingGuard(g, run.player.x, run.player.y)) {
        applyPlayerDamage(run, elderMemory, 'guard', {
          type: 'guard',
          guardId: g.id,
          x: g.x,
          y: g.y,
        });
        break;
      }
    }
  }

  return run;
}
