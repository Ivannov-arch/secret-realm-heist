// Hi-bit Wuxia pixel-art sprite & portrait generator (pre-rendered offscreen canvases)
// Unified 2px pixel scale inside 48x48 cells (24x24 effective grid): crisp, readable, not too chunky.

export const TILE_PX = 48;
const P = 2; // 1 art pixel = 2x2 canvas px

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

// Helper to draw rectangles in 2px art-pixel units
function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x * P), Math.round(y * P), Math.round(w * P), Math.round(h * P));
}

// 1. Temple flagstone floor tiles (2 subtle variants so floors read softly beneath actors)
function buildFloorTile(variant) {
  const { c, ctx } = makeCanvas(TILE_PX, TILE_PX);
  const base = variant === 0 ? '#4a5f69' : '#455963';
  const hi = '#58707b';
  const dark = '#31424b';
  const seam = '#27363e';

  px(ctx, 0, 0, 24, 24, base);
  // Subtle top/left highlight bevel + bottom/right grout seam
  px(ctx, 0, 0, 24, 1, hi);
  px(ctx, 0, 0, 1, 24, hi);
  px(ctx, 0, 23, 24, 1, seam);
  px(ctx, 23, 0, 1, 24, seam);

  // Subtle carved stone sub-slab lines
  px(ctx, 1, 11, 22, 1, dark);
  px(ctx, variant === 0 ? 12 : 9, 1, 1, 10, dark);
  px(ctx, variant === 0 ? 7 : 15, 12, 1, 11, dark);

  // Tiny wear flecks (quiet, low contrast)
  px(ctx, variant === 0 ? 4 : 18, 5, 2, 1, hi);
  px(ctx, variant === 0 ? 17 : 5, 18, 2, 1, dark);
  return c;
}

// 2. 2.5D Carved Temple Wall tile (top balustrade stone + front masonry face when floor is south)
function buildWallTile(hasFloorSouth, decor = 'none') {
  const { c, ctx } = makeCanvas(TILE_PX, TILE_PX);

  if (hasFloorSouth) {
    // Top cap (upper 14 art-px)
    px(ctx, 0, 0, 24, 14, '#5a717c');
    px(ctx, 0, 0, 24, 2, '#738d99');
    px(ctx, 0, 12, 24, 2, '#3d515c');
    // Subtle carved trim on top cap
    px(ctx, 2, 4, 20, 1, '#485d68');
    px(ctx, 2, 9, 20, 1, '#485d68');
    px(ctx, 11, 4, 2, 6, '#485d68');

    // Front vertical masonry facade (lower 10 art-px) — gives 2.5D temple depth!
    px(ctx, 0, 14, 24, 10, '#2a3b45');
    px(ctx, 0, 14, 24, 1, '#1c2830');
    px(ctx, 0, 19, 24, 1, '#1e2c34');
    px(ctx, 7, 15, 1, 4, '#1e2c34');
    px(ctx, 16, 15, 1, 4, '#1e2c34');
    px(ctx, 12, 20, 1, 4, '#1e2c34');
    // Highlight stone edges
    px(ctx, 1, 15, 5, 1, '#3b505d');
    px(ctx, 9, 15, 6, 1, '#3b505d');
    px(ctx, 18, 15, 5, 1, '#3b505d');
    px(ctx, 0, 23, 24, 1, '#141e24');
  } else {
    // Interior / cliff-top carved stone block
    px(ctx, 0, 0, 24, 24, '#24353f');
    px(ctx, 1, 1, 22, 22, '#2d414d');
    px(ctx, 1, 1, 22, 2, '#405866');
    px(ctx, 1, 21, 22, 2, '#1d2b33');
    px(ctx, 4, 5, 16, 14, '#263842');
    px(ctx, 5, 6, 14, 1, '#364c59');
  }

  // Optional decorative crystals or jade brazier mounted cleanly on wall top
  if (decor === 'cyan_crystal') {
    px(ctx, 8, 5, 3, 7, '#193545');
    px(ctx, 9, 4, 2, 7, '#4fd8eb');
    px(ctx, 9, 4, 1, 4, '#c7fbff');
    px(ctx, 12, 6, 3, 6, '#2689a8');
    px(ctx, 13, 5, 2, 6, '#6bf0ff');
    px(ctx, 13, 5, 1, 3, '#e6ffff');
    px(ctx, 6, 8, 2, 4, '#2e97b8');
  } else if (decor === 'violet_crystal') {
    px(ctx, 8, 5, 3, 7, '#341e4f');
    px(ctx, 9, 4, 2, 7, '#a855f7');
    px(ctx, 9, 4, 1, 4, '#f0d4ff');
    px(ctx, 12, 6, 3, 6, '#6b2fa0');
    px(ctx, 13, 5, 2, 6, '#c084fc');
    px(ctx, 13, 5, 1, 3, '#f7e6ff');
  } else if (decor === 'brazier') {
    // Carved stone bowl base (flame animated in main.js)
    px(ctx, 8, 8, 8, 4, '#1b272e');
    px(ctx, 9, 8, 6, 3, '#4e636e');
    px(ctx, 7, 7, 10, 2, '#69828f');
    px(ctx, 9, 7, 6, 1, '#2a3d47');
  }

  return c;
}

// 3. North Vent tile (recessed abyssal grate channel)
function buildVentTile() {
  const { c, ctx } = makeCanvas(TILE_PX, TILE_PX);
  px(ctx, 0, 0, 24, 24, '#213742');
  px(ctx, 1, 1, 22, 22, '#162730');
  // Recessed iron-jade bars
  for (let y = 3; y <= 19; y += 4) {
    px(ctx, 2, y, 20, 2, '#2d4d5c');
    px(ctx, 2, y, 20, 1, '#447285');
  }
  // Rim bevel
  px(ctx, 0, 0, 24, 1, '#3d5e6d');
  px(ctx, 0, 23, 24, 1, '#0f1b22');
  px(ctx, 2, 2, 2, 20, '#365463');
  px(ctx, 20, 2, 2, 20, '#365463');
  return c;
}

// 4. South Shortcut tile (warm timber-and-brass temple bridge)
function buildShortcutTile() {
  const { c, ctx } = makeCanvas(TILE_PX, TILE_PX);
  px(ctx, 0, 0, 24, 24, '#3a2c22');
  // Timber planks
  for (let x = 1; x < 23; x += 5) {
    px(ctx, x, 2, 4, 20, '#6a4e38');
    px(ctx, x, 2, 1, 20, '#85654a');
    px(ctx, x + 3, 2, 1, 20, '#4d3726');
  }
  // Top & bottom brass-accented stone rails
  px(ctx, 0, 0, 24, 2, '#4d5d66');
  px(ctx, 0, 22, 24, 2, '#323f47');
  px(ctx, 3, 1, 2, 1, '#c89e4e');
  px(ctx, 19, 1, 2, 1, '#c89e4e');
  px(ctx, 3, 22, 2, 1, '#c89e4e');
  px(ctx, 19, 22, 2, 1, '#c89e4e');
  return c;
}

// 5. Jade Swordsman (Player) sprite — crisp 24x24 art-px Wuxia hero with bamboo hat & cyan qi-sword
function buildPlayerSprite(stealthed = false) {
  const { c, ctx } = makeCanvas(TILE_PX, TILE_PX);
  const outline = stealthed ? '#163847' : '#131d24';
  const hatTop = stealthed ? '#4fa8b8' : '#d8b264';
  const hatMid = stealthed ? '#357b8c' : '#b58b42';
  const hatDark = stealthed ? '#235563' : '#7d5b24';
  const robe = stealthed ? '#63d1c2' : '#e6efe9';
  const robeShade = stealthed ? '#3c9699' : '#b7cac2';
  const sash = stealthed ? '#a6fff8' : '#2ea67e';

  // Ground shadow
  ctx.fillStyle = 'rgba(8, 16, 22, 0.45)';
  ctx.beginPath();
  ctx.ellipse(24, 39, 11, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Boots / stance
  px(ctx, 8, 18, 3, 3, outline);
  px(ctx, 13, 18, 3, 3, outline);
  px(ctx, 9, 18, 2, 2, '#2a3942');
  px(ctx, 13, 18, 2, 2, '#2a3942');

  // Flowing Wuxia tunic & jade sash
  px(ctx, 7, 11, 10, 8, outline);
  px(ctx, 8, 12, 8, 6, robe);
  px(ctx, 8, 15, 8, 3, robeShade);
  // Jade waist sash + fluttering ribbon
  px(ctx, 8, 14, 8, 2, sash);
  px(ctx, 5, 13, 3, 2, sash);
  px(ctx, 4, 14, 2, 1, '#6ef0c3');

  // Iconic conical woven bamboo hat (top-down 3/4 view)
  px(ctx, 5, 7, 14, 5, outline);
  px(ctx, 6, 5, 12, 3, outline);
  px(ctx, 8, 3, 8, 3, outline);
  px(ctx, 10, 2, 4, 2, outline);

  px(ctx, 6, 8, 12, 3, hatDark);
  px(ctx, 7, 6, 10, 3, hatMid);
  px(ctx, 9, 4, 6, 3, hatTop);
  px(ctx, 11, 3, 2, 2, '#f2d99b');

  // Subtle woven hat rim highlight
  px(ctx, 7, 10, 10, 1, hatTop);

  return c;
}

// 6. Temple Sentinel (Guard) sprite — armored Wuxia guard with gold trim & crest
function buildGuardSprite(flashing = false) {
  const { c, ctx } = makeCanvas(TILE_PX, TILE_PX);
  const outline = flashing ? '#fff7d6' : '#131b21';
  const steel = flashing ? '#ffffff' : '#8ea2ad';
  const steelHi = flashing ? '#ffffff' : '#bdd0da';
  const steelDark = flashing ? '#ffe082' : '#536670';
  const gold = flashing ? '#fff7d6' : '#d6a54b';
  const tunic = flashing ? '#ffe082' : '#2f5952';

  // Ground shadow
  ctx.fillStyle = 'rgba(8, 14, 20, 0.45)';
  ctx.beginPath();
  ctx.ellipse(24, 40, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Boots
  px(ctx, 8, 18, 3, 3, outline);
  px(ctx, 13, 18, 3, 3, outline);

  // Armored body & jade-teal under-tunic
  px(ctx, 6, 10, 12, 9, outline);
  px(ctx, 7, 11, 10, 7, steel);
  px(ctx, 7, 15, 10, 3, tunic);
  px(ctx, 8, 12, 8, 3, steelHi);
  // Gold breastplate & pauldrons
  px(ctx, 6, 11, 3, 3, gold);
  px(ctx, 15, 11, 3, 3, gold);
  px(ctx, 10, 14, 4, 2, gold);

  // Face & crested Wuxia helmet
  px(ctx, 8, 4, 8, 7, outline);
  px(ctx, 9, 8, 6, 3, flashing ? '#ffffff' : '#e0b48c'); // face
  px(ctx, 10, 9, 1, 1, '#1a2229'); // eyes
  px(ctx, 13, 9, 1, 1, '#1a2229');
  // Helmet dome + gold brow + plume
  px(ctx, 8, 5, 8, 3, steelDark);
  px(ctx, 9, 5, 6, 2, steelHi);
  px(ctx, 9, 7, 6, 1, gold);
  px(ctx, 11, 2, 2, 3, '#e8edf0'); // white horsehair crest

  return c;
}

// 7. Jade Spirit Crystal on Lotus Pedestal (Relic)
function buildRelicPedestal() {
  const { c, ctx } = makeCanvas(TILE_PX, TILE_PX);
  // Stone dais base
  px(ctx, 4, 14, 16, 8, '#1a2830');
  px(ctx, 5, 15, 14, 6, '#4b616c');
  px(ctx, 6, 14, 12, 2, '#6b8591');
  // Carved jade lotus petals
  px(ctx, 6, 12, 12, 4, '#246b62');
  px(ctx, 7, 12, 10, 3, '#4fd1a5');
  px(ctx, 9, 11, 6, 2, '#9bfae0');
  return c;
}

function buildRelicCrystal() {
  const { c, ctx } = makeCanvas(TILE_PX, TILE_PX);
  // Faceted glowing cyan-jade crystal
  px(ctx, 10, 2, 4, 12, '#1c6d7a');
  px(ctx, 9, 4, 6, 8, '#2cb8c9');
  px(ctx, 10, 3, 4, 10, '#6cf2ff');
  px(ctx, 11, 4, 2, 7, '#d9ffff');
  px(ctx, 11, 2, 2, 2, '#ffffff');
  return c;
}

// Celestial Jade Sword Relic for Sky Palace (inspired by Sky Palace reference!)
function buildRelicSword() {
  const { c, ctx } = makeCanvas(TILE_PX, TILE_PX);
  // Diagonal glowing jade-emerald sword blade with imperial gold crossguard
  for (let i = 0; i < 11; i++) {
    px(ctx, 16 - i, 4 + i, 3, 3, '#1a6e63');
    px(ctx, 16 - i, 4 + i, 2, 2, '#5cf2c8');
    px(ctx, 16 - i, 4 + i, 1, 1, '#e6fff9');
  }
  // Gold crossguard & hilt
  px(ctx, 5, 13, 6, 2, '#7d561c');
  px(ctx, 6, 13, 4, 2, '#f5cc64');
  px(ctx, 4, 16, 3, 3, '#b88530');
  px(ctx, 3, 18, 2, 2, '#ffe594');
  return c;
}

// Shadow Thief Rival sprite — hooded dark-violet assassin with glowing amber eyes
function buildRivalSprite(stealthed = false, flashing = false) {
  const { c, ctx } = makeCanvas(TILE_PX, TILE_PX);
  const outline = flashing ? '#fff7d6' : stealthed ? '#2b1f4d' : '#110e1c';
  const cloak = flashing ? '#ffffff' : stealthed ? '#7568b8' : '#3d3766';
  const cloakHi = flashing ? '#ffe999' : stealthed ? '#a69cf0' : '#59518c';
  const cloakDark = flashing ? '#ffe082' : stealthed ? '#4c4285' : '#252142';

  // Ground shadow
  ctx.fillStyle = 'rgba(10, 8, 20, 0.45)';
  ctx.beginPath();
  ctx.ellipse(24, 39, 11, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Boots
  px(ctx, 8, 18, 3, 3, outline);
  px(ctx, 13, 18, 3, 3, outline);

  // Dark assassin cloak & fluttering scarf
  px(ctx, 6, 10, 12, 9, outline);
  px(ctx, 7, 11, 10, 7, cloak);
  px(ctx, 7, 15, 10, 3, cloakDark);
  px(ctx, 8, 11, 8, 2, cloakHi);
  px(ctx, 16, 12, 3, 2, '#7f57c2');

  // Deep shadow hood
  px(ctx, 7, 3, 10, 9, outline);
  px(ctx, 8, 4, 8, 7, cloak);
  px(ctx, 9, 4, 6, 2, cloakHi);
  px(ctx, 9, 6, 6, 5, '#12101f');

  // Piercing glowing amber eyes
  px(ctx, 10, 8, 2, 1, '#ffbe3b');
  px(ctx, 13, 8, 2, 1, '#ffbe3b');
  return c;
}

// 8. Portraits for top HUD cards (Jade Swordsman & The Elder)
export function drawHeroPortrait(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1b2e38';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle sky-teal halo
  ctx.fillStyle = '#24414f';
  ctx.fillRect(4, 4, 40, 40);

  // Robe shoulders
  px(ctx, 4, 17, 16, 7, '#131d24');
  px(ctx, 5, 18, 14, 6, '#e6efe9');
  px(ctx, 9, 18, 6, 6, '#2ea67e');
  px(ctx, 10, 18, 4, 5, '#54c99f');

  // Neck & face
  px(ctx, 8, 10, 8, 8, '#131d24');
  px(ctx, 9, 11, 6, 6, '#ecc19c');
  px(ctx, 9, 11, 6, 2, '#1d2730'); // dark hair fringe
  px(ctx, 10, 13, 1, 1, '#131d24'); // sharp eyes
  px(ctx, 13, 13, 1, 1, '#131d24');
  px(ctx, 11, 15, 2, 1, '#b57b5c');

  // Wide woven bamboo hat
  px(ctx, 1, 8, 22, 4, '#131d24');
  px(ctx, 4, 6, 16, 3, '#131d24');
  px(ctx, 8, 4, 8, 3, '#131d24');
  px(ctx, 2, 9, 20, 2, '#9e7534');
  px(ctx, 5, 7, 14, 2, '#c99f51');
  px(ctx, 9, 5, 6, 2, '#e6c57a');
}

export function drawElderPortrait(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#191b2e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#252440';
  ctx.fillRect(4, 4, 40, 40);

  // Cloaked shoulders
  px(ctx, 3, 16, 18, 8, '#11101d');
  px(ctx, 4, 17, 16, 7, '#343054');
  px(ctx, 7, 18, 10, 6, '#24213b');

  // Deep shadow hood
  px(ctx, 5, 4, 14, 14, '#11101d');
  px(ctx, 6, 5, 12, 12, '#3f3a63');
  px(ctx, 7, 6, 10, 10, '#2a2645');
  px(ctx, 8, 8, 8, 8, '#100f1a');

  // Glowing golden-amber eyes studying you
  px(ctx, 9, 11, 2, 2, '#f5b041');
  px(ctx, 13, 11, 2, 2, '#f5b041');
  px(ctx, 10, 11, 1, 1, '#fff3c4');
  px(ctx, 14, 11, 1, 1, '#fff3c4');
}

export function createSpriteAtlas() {
  return {
    floors: [buildFloorTile(0), buildFloorTile(1)],
    wallFront: buildWallTile(true, 'none'),
    wallFrontBrazier: buildWallTile(true, 'brazier'),
    wallTop: buildWallTile(false, 'none'),
    wallTopCyan: buildWallTile(false, 'cyan_crystal'),
    wallTopViolet: buildWallTile(false, 'violet_crystal'),
    vent: buildVentTile(),
    shortcut: buildShortcutTile(),
    player: buildPlayerSprite(false),
    playerStealth: buildPlayerSprite(true),
    rival: buildRivalSprite(false, false),
    rivalStealth: buildRivalSprite(true, false),
    rivalFlash: buildRivalSprite(false, true),
    guard: buildGuardSprite(false),
    guardFlash: buildGuardSprite(true),
    relicPedestal: buildRelicPedestal(),
    relicCrystal: buildRelicCrystal(),
    relicSword: buildRelicSword(),
  };
}
