// Upgraded 64x64 hi-bit Wuxia pixel-art sprites & portraits (inspired by Design_Revamp.jpeg)
// Unified 2px art-pixel grid inside 64x64 cells (32x32 art grid): crisp silhouettes & ink outlines.

export const TILE_PX = 48;
const SPRITE_PX = 64;
const P = 2; // 1 art pixel = 2x2 canvas pixels

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x * P), Math.round(y * P), Math.round(w * P), Math.round(h * P));
}

// 1. Jade Swordsman (Heroic 32x32 art-grid Wuxia martial stance, wide bamboo hat, flowing jade sash)
function buildPlayerSprite(stealthed = false) {
  const { c, ctx } = makeCanvas(SPRITE_PX, SPRITE_PX);
  const ink = stealthed ? '#123642' : '#0f181f';
  const hatHi = stealthed ? '#80e6e8' : '#e8c77b';
  const hatMid = stealthed ? '#4db6c2' : '#c79c4c';
  const hatDark = stealthed ? '#2b7887' : '#8a6227';
  const robeHi = stealthed ? '#99f7ee' : '#f0f6f3';
  const robeMid = stealthed ? '#65cfc9' : '#cfdcd7';
  const robeDark = stealthed ? '#3d999c' : '#8ea39d';
  const jade = stealthed ? '#a8fff6' : '#259e79';
  const jadeHi = stealthed ? '#e0fffe' : '#57d9ae';

  // Soft ground shadow ellipse
  ctx.fillStyle = 'rgba(7, 15, 22, 0.5)';
  ctx.beginPath();
  ctx.ellipse(32, 54, 15, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wide martial-arts stance boots & dark trousers
  px(ctx, 10, 24, 4, 4, ink);
  px(ctx, 18, 24, 4, 4, ink);
  px(ctx, 11, 25, 2, 2, '#2d3f4a');
  px(ctx, 19, 25, 2, 2, '#2d3f4a');
  px(ctx, 11, 21, 10, 4, ink);
  px(ctx, 12, 22, 3, 3, '#1e303b');
  px(ctx, 17, 22, 3, 3, '#1e303b');

  // Flowing white Wuxia robe tails + fluttering jade ribbon (left side like Design_Revamp!)
  px(ctx, 5, 16, 6, 3, ink);
  px(ctx, 6, 17, 5, 1, jade);
  px(ctx, 4, 18, 4, 2, jadeHi);
  px(ctx, 10, 14, 12, 9, ink);
  px(ctx, 11, 15, 10, 7, robeHi);
  px(ctx, 11, 19, 10, 3, robeMid);
  px(ctx, 13, 20, 6, 2, robeDark);

  // Jade diagonal chest wrap & waist belt
  px(ctx, 12, 15, 4, 4, jade);
  px(ctx, 11, 18, 10, 2, jade);
  px(ctx, 13, 18, 6, 1, jadeHi);
  px(ctx, 15, 19, 2, 3, jadeHi); // hanging sash tail

  // Face peeking beneath conical hat
  px(ctx, 12, 11, 8, 4, ink);
  px(ctx, 13, 12, 6, 3, stealthed ? '#94d9de' : '#ecc19b');
  px(ctx, 14, 13, 1, 1, ink);
  px(ctx, 17, 13, 1, 1, ink);
  // Dark hair locks falling beside collar
  px(ctx, 11, 12, 2, 4, ink);
  px(ctx, 19, 12, 2, 3, ink);

  // Iconic wide conical woven bamboo hat (bamboo weave lines + highlight)
  px(ctx, 6, 9, 20, 4, ink);
  px(ctx, 8, 7, 16, 3, ink);
  px(ctx, 11, 5, 10, 3, ink);
  px(ctx, 14, 4, 4, 2, ink);

  px(ctx, 7, 10, 18, 2, hatDark);
  px(ctx, 9, 8, 14, 2, hatMid);
  px(ctx, 12, 6, 8, 2, hatHi);
  px(ctx, 15, 5, 2, 1, '#fff0c4');
  // Subtle bamboo rim sheen
  px(ctx, 9, 11, 14, 1, hatMid);
  px(ctx, 12, 9, 8, 1, hatHi);

  return c;
}

// 2. Temple Sentinel (Armored Wuxia Guard with gold trim, crested helmet & jade skirt)
function buildGuardSprite(flashing = false) {
  const { c, ctx } = makeCanvas(SPRITE_PX, SPRITE_PX);
  const ink = flashing ? '#fff7d6' : '#0f171d';
  const steelHi = flashing ? '#ffffff' : '#d0dfe6';
  const steel = flashing ? '#ffffff' : '#8fa5b0';
  const steelDark = flashing ? '#ffe494' : '#4f646e';
  const goldHi = flashing ? '#fff9d6' : '#f2ca68';
  const gold = flashing ? '#ffe082' : '#c99338';
  const tunic = flashing ? '#ffe082' : '#2a6158';
  const tunicDark = flashing ? '#ffd066' : '#1b423c';

  // Ground shadow
  ctx.fillStyle = 'rgba(7, 14, 20, 0.5)';
  ctx.beginPath();
  ctx.ellipse(32, 55, 15, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Armored greaves & boots
  px(ctx, 10, 24, 4, 4, ink);
  px(ctx, 18, 24, 4, 4, ink);
  px(ctx, 11, 25, 2, 2, steelDark);
  px(ctx, 19, 25, 2, 2, steelDark);

  // Jade armored skirt + lamellar tassets
  px(ctx, 10, 20, 12, 5, ink);
  px(ctx, 11, 21, 10, 3, tunic);
  px(ctx, 11, 23, 10, 1, tunicDark);
  px(ctx, 13, 21, 6, 3, gold);
  px(ctx, 14, 21, 4, 2, steel);

  // Broad armored torso & golden pauldrons
  px(ctx, 8, 13, 16, 8, ink);
  px(ctx, 9, 14, 14, 6, steel);
  px(ctx, 11, 14, 10, 4, steelHi);
  px(ctx, 11, 18, 10, 2, gold); // ornate golden belt
  px(ctx, 14, 17, 4, 3, goldHi); // central buckle
  // Layered shoulder pauldrons
  px(ctx, 8, 13, 4, 4, gold);
  px(ctx, 20, 13, 4, 4, gold);
  px(ctx, 9, 13, 2, 2, goldHi);
  px(ctx, 21, 13, 2, 2, goldHi);

  // Stern face & crested Wuxia steel-and-gold helmet
  px(ctx, 11, 6, 10, 8, ink);
  px(ctx, 12, 10, 8, 3, flashing ? '#ffffff' : '#e0b38b');
  px(ctx, 13, 11, 2, 1, ink);
  px(ctx, 17, 11, 2, 1, ink);
  // Helmet cheekguards + dome + gold brow band
  px(ctx, 11, 9, 2, 4, steelDark);
  px(ctx, 19, 9, 2, 4, steelDark);
  px(ctx, 12, 6, 8, 4, steel);
  px(ctx, 13, 6, 6, 2, steelHi);
  px(ctx, 12, 9, 8, 1, goldHi);
  // Flowing white horsehair helmet plume
  px(ctx, 14, 2, 4, 4, ink);
  px(ctx, 15, 3, 2, 3, '#edf3f5');
  px(ctx, 17, 4, 2, 2, '#c5d4db');

  return c;
}

// 3. Shadow Thief Rival (Crouched hooded midnight-violet assassin with glowing amber eyes)
function buildRivalSprite(stealthed = false, flashing = false) {
  const { c, ctx } = makeCanvas(SPRITE_PX, SPRITE_PX);
  const ink = flashing ? '#fff7d6' : stealthed ? '#261b47' : '#0d0b17';
  const cloakHi = flashing ? '#fff0a8' : stealthed ? '#9b8fe8' : '#58508c';
  const cloak = flashing ? '#ffffff' : stealthed ? '#7063b8' : '#3a3463';
  const cloakDark = flashing ? '#ffe082' : stealthed ? '#463b80' : '#211d3b';
  const trim = flashing ? '#ffffff' : '#8966cf';

  ctx.fillStyle = 'rgba(10, 8, 22, 0.5)';
  ctx.beginPath();
  ctx.ellipse(32, 54, 15, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Agile crouched boots & legs
  px(ctx, 9, 24, 4, 4, ink);
  px(ctx, 19, 24, 4, 4, ink);
  px(ctx, 10, 21, 12, 4, ink);
  px(ctx, 11, 22, 4, 3, cloakDark);
  px(ctx, 17, 22, 4, 3, cloakDark);

  // Flowing ragged shadow cloak & scarf
  px(ctx, 21, 16, 6, 3, ink);
  px(ctx, 22, 17, 4, 1, trim);
  px(ctx, 9, 13, 14, 9, ink);
  px(ctx, 10, 14, 12, 7, cloak);
  px(ctx, 10, 18, 12, 3, cloakDark);
  px(ctx, 11, 14, 10, 2, cloakHi);
  px(ctx, 11, 17, 10, 1, trim);

  // Deep pointed shadow cowl
  px(ctx, 10, 5, 12, 10, ink);
  px(ctx, 11, 6, 10, 8, cloak);
  px(ctx, 12, 6, 8, 2, cloakHi);
  px(ctx, 12, 9, 8, 5, '#0c0a17');

  // Piercing glowing golden-amber eyes
  px(ctx, 13, 11, 2, 1, '#ffbe3b');
  px(ctx, 17, 11, 2, 1, '#ffbe3b');
  px(ctx, 13, 11, 1, 1, '#fff3bf');
  px(ctx, 17, 11, 1, 1, '#fff3bf');

  return c;
}

// 4. Faceted Glowing Cyan Spirit Crystal (Abyssal Sanctum Relic)
function buildRelicCrystal() {
  const { c, ctx } = makeCanvas(SPRITE_PX, SPRITE_PX);
  px(ctx, 13, 4, 6, 20, '#104959');
  px(ctx, 11, 8, 10, 13, '#176d82');
  px(ctx, 12, 6, 8, 16, '#30c7d9');
  px(ctx, 13, 7, 6, 14, '#7bf7ff');
  px(ctx, 14, 7, 3, 10, '#e3ffff');
  px(ctx, 15, 5, 2, 3, '#ffffff');
  return c;
}

// 5. Floating Jade Celestial Sword (Sky Palace Relic)
function buildRelicSword() {
  const { c, ctx } = makeCanvas(SPRITE_PX, SPRITE_PX);
  for (let i = 0; i < 14; i++) {
    px(ctx, 21 - i, 5 + i, 4, 4, '#145952');
    px(ctx, 21 - i, 5 + i, 3, 3, '#52f0c3');
    px(ctx, 22 - i, 5 + i, 1, 2, '#ecfffb');
  }
  px(ctx, 6, 17, 8, 3, '#734f18');
  px(ctx, 7, 17, 6, 2, '#f5cc64');
  px(ctx, 5, 21, 4, 4, '#b88530');
  px(ctx, 4, 23, 3, 3, '#ffe799');
  return c;
}

// 6. Sharp 64x64 HUD Portraits matching Design_Revamp.jpeg!
export function drawHeroPortrait(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, '#2a4d5c');
  g.addColorStop(1, '#14262f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const ink = '#0e171d';
  // Robe shoulders & jade collar
  px(ctx, 5, 22, 22, 10, ink);
  px(ctx, 6, 23, 20, 9, '#edf4f0');
  px(ctx, 12, 23, 8, 9, '#239472');
  px(ctx, 14, 24, 4, 8, '#54d9af');

  // Neck, sharp jaw, dark Wuxia hair
  px(ctx, 10, 12, 12, 12, ink);
  px(ctx, 11, 14, 10, 9, '#efc39e');
  px(ctx, 11, 20, 10, 3, '#d9a47c');
  // Hair framing face
  px(ctx, 9, 13, 3, 10, '#141e26');
  px(ctx, 20, 13, 3, 9, '#141e26');
  px(ctx, 11, 13, 10, 3, '#1a2630');
  // Sharp determined eyes & brows
  px(ctx, 12, 16, 3, 1, ink);
  px(ctx, 17, 16, 3, 1, ink);
  px(ctx, 13, 17, 2, 1, '#142530');
  px(ctx, 17, 17, 2, 1, '#142530');
  px(ctx, 14, 20, 4, 1, '#b57b5c');

  // Iconic wide bamboo straw hat
  px(ctx, 1, 10, 30, 5, ink);
  px(ctx, 4, 7, 24, 4, ink);
  px(ctx, 9, 4, 14, 4, ink);
  px(ctx, 13, 3, 6, 2, ink);

  px(ctx, 2, 11, 28, 3, '#9c7130');
  px(ctx, 5, 8, 22, 3, '#c79b4b');
  px(ctx, 10, 5, 12, 3, '#e8c77a');
  px(ctx, 14, 4, 4, 1, '#fff0c4');
  // Hat rim weave lines
  px(ctx, 4, 12, 24, 1, '#b5873d');
}

export function drawElderPortrait(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, '#292447');
  g.addColorStop(1, '#121024');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const ink = '#0b0914';
  // Cloaked shoulders
  px(ctx, 4, 21, 24, 11, ink);
  px(ctx, 5, 22, 22, 10, '#363059');
  px(ctx, 9, 23, 14, 9, '#231f3d');
  px(ctx, 10, 22, 12, 2, '#5c528f');

  // Deep shadow hood
  px(ctx, 6, 4, 20, 19, ink);
  px(ctx, 7, 5, 18, 17, '#453e6e');
  px(ctx, 9, 6, 14, 3, '#635996');
  px(ctx, 9, 9, 14, 13, '#100e1c');
  px(ctx, 10, 11, 12, 10, '#090812');

  // Piercing glowing golden-amber eyes
  px(ctx, 11, 14, 4, 2, '#e69524');
  px(ctx, 17, 14, 4, 2, '#e69524');
  px(ctx, 12, 14, 2, 1, '#fff0a8');
  px(ctx, 18, 14, 2, 1, '#fff0a8');
}

export function createSpriteAtlas() {
  return {
    player: buildPlayerSprite(false),
    playerStealth: buildPlayerSprite(true),
    rival: buildRivalSprite(false, false),
    rivalStealth: buildRivalSprite(true, false),
    rivalFlash: buildRivalSprite(false, true),
    guard: buildGuardSprite(false),
    guardFlash: buildGuardSprite(true),
    relicCrystal: buildRelicCrystal(),
    relicSword: buildRelicSword(),
  };
}
