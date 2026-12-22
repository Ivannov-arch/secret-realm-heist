// Core mechanics for Secret Realm Heist — real-time smooth movement & Elder AI (zero DOM deps)

export const METRICS = Object.freeze({
  tileSize: 32,
  playerSpeed: 4.8,       // tiles / sec
  playerRadius: 0.28,     // tiles (fits smoothly through 1-tile vents/doors)
  guardSpeed: 2.3,        // tiles / sec
  guardTurnSpeed: 2.8,    // rad / sec (~0.56s for 90 deg corner, ~1.12s for 180 deg)
  guardRadius: 0.28,      // tiles
  guardVision: 3.8,       // tiles
  guardFovHalfAngle: 0.42, // radians (~24 deg half-angle => 48 deg cone)
  pickupRadius: 0.46,     // tiles
  tripwireRadius: 0.30,   // tiles
  maxActiveCounters: 4,
});

export const MAP_ROWS = [
  '#################',
  '#..VVVVVVVVVVV..#',
  '#.#.###.#.###.#.#',
  '#.#.....#.....#.#',
  '#...##.....##...#',
  '#.#....#.#....#.#',
  '#P.....#R#.....E#',
  '#.#...........#.#',
  '#...##..#..##...#',
  '#.#.....#.....#.#',
  '#.#.###.#.###.#.#',
  '#..SSSSSSSSSSS..#',
  '#################',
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
  return map.grid[ty]?.[tx] ?? '#';
}

export function isWall(map, tx, ty) {
  return tileAt(map, tx, ty) === '#';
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

// Waypoint patrol loops (tile coordinates; guards move smoothly between tile centers)
export const BASE_GUARDS = [
  {
    id: 'west_guard',
    name: 'West Disciple',
    waypoints: [
      [6, 5], [6, 7], [3, 7], [3, 5],
    ],
  },
  {
    id: 'east_guard',
    name: 'East Disciple',
    waypoints: [
      [10, 7], [13, 7], [13, 5], [10, 5],
    ],
  },
];

// Fixed counter pool for The Elder (Step 5 & 7)
export const COUNTER_POOL = [
  {
    id: 'vent_wire_west',
    habit: 'vents',
    type: 'tripwire',
    pos: [5, 1],
    label: 'Tripwire in North Vent',
    line: 'You like the vents. I strung silk-wire through the rafters.',
  },
  {
    id: 'vent_guard',
    habit: 'vents',
    type: 'guard_move',
    guardId: 'west_guard',
    waypoints: [[7, 1], [13, 1]],
    label: 'West Disciple patrols North Vent',
    line: 'You keep crawling through the vents. My disciple waits up north.',
  },
  {
    id: 'shortcut_wire_south',
    habit: 'shortcuts',
    type: 'tripwire',
    pos: [5, 11],
    label: 'Tripwire in South Shortcut',
    line: 'The southern shortcut grows predictable. Mind the wire.',
  },
  {
    id: 'shortcut_guard',
    habit: 'shortcuts',
    type: 'guard_move',
    guardId: 'east_guard',
    waypoints: [[13, 11], [7, 11]],
    label: 'East Disciple patrols South Shortcut',
    line: 'You favor the southern passage. A guard now walks it.',
  },
  {
    id: 'wall_wire_dynamic',
    habit: 'wall_hugging',
    type: 'tripwire',
    dynamic: 'wall_hug',
    fallbackPos: [1, 4],
    label: 'Tripwire along hugged wall',
    line: 'You cling to the walls like a shadow. Watch your footing.',
  },
  {
    id: 'wall_wire_east',
    habit: 'wall_hugging',
    type: 'tripwire',
    pos: [15, 4],
    label: 'Tripwire on East Wall',
    line: 'Every wall you lean on now bites back.',
  },
  {
    id: 'route_guard_sanctum',
    habit: 'route_repeat',
    type: 'guard_move',
    guardId: 'west_guard',
    waypoints: [[6, 4], [10, 4]],
    label: 'West Disciple guards Sanctum North',
    line: 'You walk the same stones twice. I shifted the watch to meet you.',
  },
  {
    id: 'route_wire_dynamic',
    habit: 'route_repeat',
    type: 'tripwire',
    dynamic: 'hot_tile',
    fallbackPos: [8, 7],
    label: 'Tripwire on favorite lane',
    line: 'Your footsteps leave grooves in the floor. I trapped your lane.',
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
    };
  });
}

export function buildTripwires(activeCounters) {
  return activeCounters
    .filter((c) => c.type === 'tripwire')
    .map((c) => ({ id: c.id, x: c.pos[0], y: c.pos[1], label: c.label }));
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

export function canGuardSeePoint(map, guard, px, py) {
  const dx = px - guard.x;
  const dy = py - guard.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= METRICS.playerRadius + METRICS.guardRadius * 0.85) return true;
  if (dist > METRICS.guardVision) return false;
  const diff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - guard.angle));
  if (diff > METRICS.guardFovHalfAngle) return false;
  return hasLineOfSight(map, guard.x, guard.y, px, py);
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
      hasRelic: false,
      lastTileKey: keyOf(sx, sy),
    },
    guards,
    tripwires,
    log: {
      steps: 0,
      tilesVisited: { [keyOf(sx, sy)]: 1 },
      wallHugTiles: {},
      wallHugSteps: 0,
      ventsUsed: 0,
      shortcutsUsed: 0,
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
  const len = Math.hypot(ix, iy);
  if (len < 0.001) return;

  const vx = (ix / len) * METRICS.playerSpeed * dt;
  const vy = (iy / len) * METRICS.playerSpeed * dt;
  const r = METRICS.playerRadius;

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

function moveGuard(guard, dt) {
  let timeLeft = dt;
  let safety = 4;
  while (timeLeft > 0.00001 && safety-- > 0) {
    const [wx, wy] = guard.waypoints[guard.targetIdx];
    const tx = wx + 0.5;
    const ty = wy + 0.5;
    const dx = tx - guard.x;
    const dy = ty - guard.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 0.001) {
      guard.targetIdx = (guard.targetIdx + 1) % guard.waypoints.length;
      continue;
    }

    const desiredAngle = Math.atan2(dy, dx);
    const diff = normalizeAngle(desiredAngle - guard.angle);

    // Rotate smoothly in place before walking along the new segment
    if (Math.abs(diff) > 0.03) {
      const maxTurn = METRICS.guardTurnSpeed * timeLeft;
      if (Math.abs(diff) <= maxTurn) {
        guard.angle = desiredAngle;
        timeLeft -= Math.abs(diff) / METRICS.guardTurnSpeed;
      } else {
        guard.angle = normalizeAngle(guard.angle + Math.sign(diff) * maxTurn);
        timeLeft = 0;
      }
      continue;
    }

    guard.angle = desiredAngle;
    const step = METRICS.guardSpeed * timeLeft;
    if (dist <= step) {
      guard.x = tx;
      guard.y = ty;
      timeLeft -= dist / METRICS.guardSpeed;
      guard.targetIdx = (guard.targetIdx + 1) % guard.waypoints.length;
    } else {
      guard.x += (dx / dist) * step;
      guard.y += (dy / dist) * step;
      timeLeft = 0;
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

  // 3. Move guards continuously (independent of player movement!)
  for (const g of run.guards) {
    moveGuard(g, clampedDt);
  }

  // 4. Relic pickup
  if (!run.player.hasRelic) {
    const rx = run.map.relic[0] + 0.5;
    const ry = run.map.relic[1] + 0.5;
    if (Math.hypot(run.player.x - rx, run.player.y - ry) <= METRICS.pickupRadius) {
      run.player.hasRelic = true;
    }
  }

  // 5. Tripwire check
  for (const wire of run.tripwires) {
    const wx = wire.x + 0.5;
    const wy = wire.y + 0.5;
    if (Math.hypot(run.player.x - wx, run.player.y - wy) <= METRICS.tripwireRadius) {
      return finishRun(run, elderMemory, 'lost', 'tripwire', {
        type: 'tripwire',
        x: wx,
        y: wy,
      });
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

  // 7. Guard sightline / contact check
  for (const g of run.guards) {
    if (canGuardSeePoint(run.map, g, run.player.x, run.player.y)) {
      return finishRun(run, elderMemory, 'lost', 'guard', {
        type: 'guard',
        guardId: g.id,
        x: g.x,
        y: g.y,
      });
    }
  }

  return run;
}
