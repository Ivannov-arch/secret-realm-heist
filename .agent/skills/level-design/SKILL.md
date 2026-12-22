---
name: level-design
description: >-
  Design compact 2D/isometric turn-based pixel-art heist arenas: grid layout
  metrics, tension/rest pacing, and critical path/gating validation so treasure
  and exit routes remain fair and never deadlocked. Use when designing or
  validating realm maps, corridors, cover, traps, guard patrols, or escape paths.
enabled: true
---

# Level Design (Compact 2D/Isometric Turn-Based Heist)

Design every realm as a readable, replayable grid arena where players sneak in, steal the relic, and escape while **The Elder** adapts traps and patrols. Keep layouts data-driven and verifiable—every tile dimension and route rule must derive from gameplay constants.

## Core Workflow

1. **Lock grid metrics first.** Define tile size, step/dash range, relic reach, and guard sight range as constants beside the map data. Never eyeball corridor width, cover gaps, or patrol coverage.
2. **Author the critical path plus flanks.** Connect `entry -> relic -> exit` with at least two distinct approaches (e.g., direct corridor + flanking/vent shortcut) so the player can outsmart adaptive counters on repeat runs.
3. **Pace tension and rest.** Alternate high-tension patrol/trap lanes with safe cover or breather pockets. Introduce each guard pattern or trap type in low-risk sight before combining them.
4. **Validate reachability after every adaptation.** Whenever The Elder places traps or locks a shortcut, run a BFS/flood-fill check to prove both the relic and exit stay reachable without unavoidable soft-locks or deadlocks.

## Patterns

### 1. Grid Layout Metrics (TS/JS)

```ts
export const METRICS = {
  tileSize: 16,          // native pixel-art grid cell (rendered at integer scale)
  moveRange: 1,          // standard turn step (tiles)
  dashRange: 2,          // unlocked Wuxia dash distance (tiles)
  guardVision: 4,        // default patrol sightline (tiles)
  minCorridorWidth: 2,   // wide enough for jukes; reserve 1-tile vents for risk/reward
  safePocketRadius: 1,   // cover tiles outside direct patrol lines
} as const;
```

Size choke points, cover pillars, and patrol spacing from these constants. If `dashRange` or `guardVision` changes, re-check sightline intersections and flank spacing.

### 2. Tension / Rest Pacing Beats

```ts
export const ARENA_BEATS = [
  { zone: "entry_courtyard", type: "teach",   intensity: 0.1 }, // safe read of guard cone
  { zone: "west_gallery",    type: "tension", intensity: 0.6 }, // patrol + cover pillars
  { zone: "alcove_cover",    type: "rest",    intensity: 0.1 }, // breather + flank choice
  { zone: "relic_sanctum",   type: "climax",  intensity: 0.9 }, // high-value guard + trap
  { zone: "escape_lane",     type: "tension", intensity: 0.7 }, // readable sprint to exit
] as const;
```

Avoid flat wall-to-wall danger. Every high-intensity lane should border at least one breather tile where the player can pause, read patrol rhythm, or pivot to an alternate route.

### 3. Critical Path & Gating Validation (Anti-Deadlock BFS)

```ts
// Prove entry -> relic -> exit stays solvable after placing traps/gates.
export function canReach(
  grid: string[][],
  start: [number, number],
  goal: [number, number],
  isPassable: (cell: string) => boolean,
): boolean {
  const queue: [number, number][] = [start];
  const seen = new Set([`${start[0]},${start[1]}`]);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  while (queue.length > 0) {
    const [x, y] = queue.shift()!;
    if (x === goal[0] && y === goal[1]) return true;
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;
      if (!seen.has(key) && isPassable(grid[ny]?.[nx] ?? "#")) {
        seen.add(key);
        queue.push([nx, ny]);
      }
    }
  }
  return false;
}
// Reject any trap/gate placement that fails canReach(entry, relic) or canReach(relic, exit).
```

Model optional gates (keys, switches, vents) as explicit prerequisites: only traverse a gated tile if its trigger is reachable earlier on the same flood fill.

## Pitfalls

- **Deadlocked treasure or exit:** Placing an adaptive trap or sealed gate across the sole choke point breaks the run. Always keep a validated path open (and ideally a second flank).
- **One-route arenas:** Without alternate loops or side shortcuts, The Elder's counter feels unfair instead of inviting a clever bait or route switch.
- **Unreadable sightlines:** Cluttered pillars or inconsistent tile sizes hide guard vision cones. Keep cover silhouettes distinct from passable floor tiles.
- **Flat pacing:** Packing every tile with overlapping patrols removes tactical rest and anticipation. Give players deliberate safe reads before danger zones.

## References

- `references/pacing-and-flow.md` — deeper tension/rest pacing notes (apply only 2D grid sections).
