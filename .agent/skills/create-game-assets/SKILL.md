---
name: create-game-assets
description: >-
  Maintain crisp, cohesive 2D/isometric browser pixel-art assets: palette
  alignment, sprite/tileset/icon normalization, QA scripts, and pixel-sharp
  HTML/Canvas/WebGL rendering. Use when creating, normalizing, or rendering
  sprites, tilesets, UI icons, or pixel-art styling.
enabled: true
---

# Create Game Assets (Browser Pixel Art)

Keep every sprite, tile, and icon crisp, legible, and visually unified on a fast hackathon schedule. Skip heavy upfront art-direction documents—lock a tight palette and grid, normalize deterministically, and render with zero smoothing.

## 1. Visual Consistency & Palette Alignment

- **One pixel grid:** Pick a single base tile/sprite unit (e.g., `16×16` or `32×32`) and stick to it across characters, props, relics, and tiles.
- **Consistent view & light:** Keep one camera projection (top-down or 2D isometric), one light direction (e.g., top-left), and one outline weight across all assets.
- **Compact value-hierarchical palette:** Reuse a shared palette so floors and walls stay lower-contrast/muted while interactive actors (player, guards, relics, traps, exit) pop cleanly in silhouette and value.
- **Produce as families:** Derive new frames, variants, and tiles directly from an approved base sprite/tile so proportions, line weight, and palette never drift.

## 2. Sprite, Tileset & Icon Normalization

- **Exact dimensions & stable anchors:** Crop sprites to exact cell dimensions and lock foot/baseline anchors across idle, move, dash, and hit frames so animations never jitter.
- **Clean alpha transparency:** Strip semi-transparent fringes and accidental baked backgrounds. Verify edges over both light and dark floor tiles.
- **Seamless tilesets:** Verify floor and wall tiles repeat cleanly in a `3×3` grid with no harsh seams or distracting repetition.
- **UI icons & text:** Keep HUD text code-native (crisp web/pixel font). Draw small geometric status icons on the same grid (or crisp SVG) so they read sharply at target scale.

### Bundled Raster QA Scripts

Requires Python 3.10+ and Pillow (`python -m pip install -r scripts/requirements.txt`). Run relative to this skill folder:

```bash
python scripts/asset_report.py assets/player-idle.png \
  --expect-size 32x32 --require-alpha --max-colors 32 --json

python scripts/build_preview_sheet.py output/sprites/*.png \
  --out output/preview-sheet.png --columns 4 --cell-size 128
```

## 3. Crisp Pixel-Art Browser Rendering

- **CSS scaling (DOM / Canvas element):** Use integer display scaling whenever possible and disable interpolation:
  ```css
  canvas, img.pixel-art {
    image-rendering: -moz-crisp-edges;
    image-rendering: crisp-edges;
    image-rendering: pixelated;
  }
  ```
- **Canvas 2D:** Disable smoothing on init **and after every canvas resize** (resizing resets context state):
  ```ts
  ctx.imageSmoothingEnabled = false;
  // Snap draw positions to whole pixels to prevent sub-pixel shimmer:
  ctx.drawImage(sprite, Math.round(x), Math.round(y));
  ```
- **WebGL / PixiJS (if used):** Set texture filtering to `NEAREST`, disable mipmaps, and snap camera/sprite positions to integer pixels (or texel increments).

## Quality Gate Checklist

- **Cohesion:** Same pixel grid, view angle, light direction, outline treatment, and shared palette across actors, tiles, and UI icons.
- **Gameplay read:** Player, guards, vision cues, relics, traps, and exit are instantly distinguishable at actual browser scale over real floor tiles.
- **Technical fit:** Exact cell dimensions, clean alpha (no halos), stable animation baselines, seamless `3×3` tiles, and verified non-smoothed rendering (`image-rendering: pixelated`, `imageSmoothingEnabled = false`).

## References

- `references/raster-pipeline.md` — sprites, animation strips, and tileset packing details (ignore non-web engine import sections).
