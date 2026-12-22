# Review — Version A (*The Elder's Ledger*)

## Round 1 Findings & Fixes
1. **Duplicate baked-in title & menu buttons in `s01_hook.html` and `s08_endcard.html`:** `hero-page.png` contained the rendered UI title/buttons, which caused ghosted text behind our animated Cinzel end card and also triggered the 2.4 MB inline asset warning. **Fix:** Extracted the clean text-free JPEG background directly from `hero page.html` (`hero-bg-clean.jpg`, 309 KB) and swapped both scenes to it.
2. **Pre-flash tinting in `s05_elder_read.html` (50s) and `s06_bluff_payoff.html` (65.5s):** GSAP `immediateRender` applied the starting flash opacity (`0.48` gold / `0.52` cyan) before the tween start times. **Fix:** Added `immediateRender: false` on `#s05-flash`, `#s05-elder-stage`, `#s05-bell-ring`, and `#s06-flash`.
3. **Caption contrast in `s01_hook.html` (9.5s):** *Two Cultivators. One Relic.* overlapped the bright action dock. **Fix:** Added an aged-brass & jade left-accent slate plaque matching the game HUD.
4. **Lint cleanup:** Cleared all 12 warnings (0 errors, 0 warnings) by adding `immediateRender: false` on exit tweens and `data-hf-media-start-basis="local"` on nested `<video>` clips.
5. **Gameplay capture timing:** Switched from wall-clock capture to a deterministic 30fps virtual clock (`performance.now` / `requestAnimationFrame` hook) and trimmed `<video>` `data-playback-rate` so zero end-run modals interrupt gameplay shots.

## Round 2 Visual Verification (Approved for Render)
- All 4 local `.woff2` fonts (`Cinzel` 700–900, `Alegreya Sans` 500, 500i, 700) loaded cleanly.
- Verified clean snapshots at `1.5s`, `9.5s`, `18s`, `27.5s`, `38s`, `50s`, `59.5s`, `65.5s`, `71s`, `78.5s`, `87s`, and `89.75s`.
- Audio mastered two-pass FFmpeg loudnorm (target `-14 LUFS`, `-1.5 dBTP`). Note: audio quality was verified by numeric measurement, not direct ear listening.
