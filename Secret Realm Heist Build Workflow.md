# Secret Realm Heist: Build Workflow

Build order: the smallest playable heist first, then The Elder, then polish. Each track ends with a check to pass before moving on.

## 1. Core Mechanics

| Step | Build | Done when |
| --- | --- | --- |
| 1 | One fixed tile map, top-down movement, walls | You can walk from entrance to relic to exit |
| 2 | Heist loop: grab relic, escape, win, lose, restart | A full run works with placeholder art |
| 3 | Basic guards: patrol and sightline | You can be caught, and can sneak past |
| 4 | Run logger: tiles visited, wall-hugging, shortcuts and vents used | Each run produces a habit summary |
| 5 | The Elder: top habit picks a counter from a fixed pool (guard move, tripwire) | Repeating a route gets it countered |
| 6 | Path check from start to relic to exit after placing counters; reject blocking layouts | No layout is unwinnable |
| 7 | One post-run line tied to the chosen counter | The line matches what changed |

**Later:** Daily Heist, Endless and Ghost modes. Daily and Ghost need a way to share maps or habit profiles.

## 2. Planned Features & Constraints

Start after Core steps 1–3.

1. **HP buffer:** one hit does not end the run.
2. **Relic combat:** use the relic as a weapon, with a carry limit of 1. Decide first whether using it uses it up.
3. **Guard skills:** add one active skill with a visible warning before it fires.
4. **Level design:** add rooms, at least two routes to the relic and a risky shortcut, so The Elder has choices to counter.
5. **Presentation:** short skippable intro, then Wuxia art replacing placeholders.

**Check:** a new player understands why they were hit or countered.

## 3. Prototype (2-Minute Demo)

1. Lock one realm and keep habit memory across runs.
2. **Run 1:** the player takes a favorite route.
3. **Run 2:** The Elder counters it and says its line. Unlock dash here.
4. **Run 3:** the player baits The Elder and escapes.
5. Playtest with someone new, time it, and cut anything that pushes it past 2 minutes.
6. Record a backup video in case the live demo fails.

Your plan has one replayed stage but introduces dash on “Stage 2”. This workflow assumes that means the second run of the same stage.

**Cut first if behind:** intro, extra guard skills, relic combat.

## 4. Multi-Stage Progression (Only If Time Remains)

1. Save The Elder’s profile, relics, tools and best times between stages.
2. Build a second fixed map that reuses the same counter pool.
3. Add pebbles, then let The Elder counter pebbles and dash.
4. Add a final stage that applies the full habit profile.

**Check:** a habit from the first stage is visibly punished on a later one.
