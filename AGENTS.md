# Agent Instructions

Follow `.agent/rules/skill-priority.md` for all work in this repo (6-hour browser-based Wuxia/Xianxia turn-based pixel-art treasure heist).

## Skill Loading Priority
- Always apply `.agent/skills/ponytail-main-e3ba2aa6-bff0420d/SKILL.md` (YAGNI, minimal working code, zero over-engineering).
- Apply Tier 1 skills in `.agent/skills/` by default for matching areas (ignore Unity/Godot/Unreal sections):
  `roguelike`, `game-feel`, `game-ai`, `game-ui-ux`, `frontend-design`.
- Apply Tier 2 skills in `.agent/skills/` strictly within their trimmed 2D/isometric pixel-art web scope:
  `level-design`, `create-game-assets`.
- Do NOT load Tier 3 skills from `.agent/skills-later/` unless explicitly requested:
  `incremental-implementation`, `debugging-and-error-recovery`, `browser-testing-with-devtools`, `shipping-and-launch`, `elevator-pitch-techniques`.

## Later-Phase Activation
When explicitly asked for a later phase, read the matching file directly from `.agent/skills-later/<skill>/SKILL.md`.
