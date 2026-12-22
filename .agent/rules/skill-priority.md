# Skill Priority Rules

Project: 6-hour browser-based Wuxia/Xianxia turn-based tactical treasure heist game in pixel art.

## Always On
- Always apply `ponytail-main-e3ba2aa6-bff0420d` (YAGNI, minimal working code, zero over-engineering) across all tasks.

## Tier 1 — Active by Default (`.agent/skills/`)
Apply when working on matching areas; ignore non-web engine sections (Unity/Godot/Unreal):
- `roguelike` — run loops, turn-based state, relics, replay hooks.
- `game-feel` — hitstop, screenshake, tweens, visual/audio feedback.
- `game-ai` — patrols, sightlines, and The Elder's adaptive counters.
- `game-ui-ux` — HUD clarity, controls, diegetic telegraphs, compact flows.
- `frontend-design` — browser presentation, layout, typography, polish.

## Tier 2 — Trimmed Scope (`.agent/skills/`)
Use strictly within their trimmed 2D/isometric browser pixel-art scope:
- `level-design` — grid metrics, tension/rest pacing, BFS anti-deadlock checks.
- `create-game-assets` — palette alignment, sprite/tile normalization, `image-rendering: pixelated` / `imageSmoothingEnabled = false`.

## Tier 3 — Deferred (`.agent/skills-later/`)
Do NOT load unless explicitly requested during later development, debugging, browser testing, or launch:
- `incremental-implementation`
- `debugging-and-error-recovery`
- `browser-testing-with-devtools`
- `shipping-and-launch`
- `elevator-pitch-techniques`
