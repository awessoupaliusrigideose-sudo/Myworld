import { BiomeType, ClimateType } from '../types/world';

export const TILE_PX = 16;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Generates crisp 16x16 pixel-art tile textures with 4 organic variants per biome.
 */
export function buildTileTextures(): Map<string, HTMLCanvasElement> {
  const map = new Map<string, HTMLCanvasElement>();
  const biomes: BiomeType[] = [
    'deep_ocean', 'ocean', 'coast', 'plains', 'forest', 'desert',
    'mountain', 'snow_peak', 'river', 'lake', 'swamp', 'volcano',
  ];
  const climates: ClimateType[] = ['polar', 'temperate', 'arid', 'tropical'];

  for (const biome of biomes) {
    for (const climate of climates) {
      for (let v = 0; v < 4; v++) {
        const key = `tile_${biome}_${climate}_${v}`;
        const [c, ctx] = makeCanvas(TILE_PX, TILE_PX);
        drawBiomeTile(ctx, biome, climate, v);
        map.set(key, c);
      }
    }
  }
  return map;
}

function drawBiomeTile(ctx: CanvasRenderingContext2D, biome: BiomeType, climate: ClimateType, v: number) {
  const seed = biome.length * 101 + climate.length * 37 + v * 17;
  const rand = (i: number) => hash(seed + i * 13.7);

  if (biome === 'deep_ocean') {
    px(ctx, 0, 0, 16, 16, '#13304d');
    for (let i = 0; i < 6; i++) {
      const wx = Math.floor(rand(i) * 12);
      const wy = Math.floor(rand(i + 10) * 14);
      px(ctx, wx, wy, 3 + (i % 2), 1, i % 3 === 0 ? '#1c446b' : '#0f263e');
    }
    return;
  }

  if (biome === 'ocean') {
    px(ctx, 0, 0, 16, 16, '#1c4d78');
    for (let i = 0; i < 7; i++) {
      const wx = Math.floor(rand(i + 2) * 12);
      const wy = Math.floor(rand(i + 20) * 14);
      px(ctx, wx, wy, 3, 1, i % 2 === 0 ? '#2b6b9c' : '#174063');
    }
    if (v === 1 || v === 3) px(ctx, 4 + v, 6, 4, 1, '#5095c2');
    return;
  }

  if (biome === 'river' || biome === 'lake') {
    px(ctx, 0, 0, 16, 16, biome === 'river' ? '#2c7ea8' : '#256b96');
    for (let i = 0; i < 5; i++) {
      px(ctx, Math.floor(rand(i) * 12), Math.floor(rand(i + 11) * 14), 3, 1, i % 2 === 0 ? '#4ca3cf' : '#1f5a7e');
    }
    px(ctx, 2 + (v * 2) % 8, 3 + (v * 3) % 8, 2, 1, '#84cbe8');
    return;
  }

  if (biome === 'coast') {
    const sand = climate === 'polar' ? '#adbac2' : '#d2bc8c';
    const sandDark = climate === 'polar' ? '#8e9ea8' : '#bba16f';
    const grass = climate === 'polar' ? '#8ea39a' : climate === 'arid' ? '#c2ab6d' : '#709c5a';
    px(ctx, 0, 0, 16, 16, sand);
    for (let i = 0; i < 12; i++) {
      px(ctx, Math.floor(rand(i) * 15), Math.floor(rand(i + 30) * 15), 1, 1, rand(i + 50) > 0.5 ? sandDark : '#e3d1a6');
    }
    // Subtle grass patch on edge
    px(ctx, 0, 0, 5 + v, 3, grass);
    px(ctx, 1, 3, 3, 1, grass);
    return;
  }

  if (biome === 'plains') {
    const base =
      climate === 'polar' ? '#8ca897' :
      climate === 'tropical' ? '#5e9649' :
      climate === 'arid' ? '#9fa65b' : '#6b9d50';
    const dark =
      climate === 'polar' ? '#769180' :
      climate === 'tropical' ? '#4d823a' :
      climate === 'arid' ? '#8a904b' : '#588740';
    const light =
      climate === 'polar' ? '#a5bfb0' :
      climate === 'tropical' ? '#75b05d' :
      climate === 'arid' ? '#b8bf6c' : '#83b864';

    px(ctx, 0, 0, 16, 16, base);
    for (let i = 0; i < 14; i++) {
      const gx = Math.floor(rand(i) * 15);
      const gy = Math.floor(rand(i + 20) * 15);
      px(ctx, gx, gy, 1, 1 + (i % 2), i % 3 === 0 ? light : dark);
    }
    if (v === 2) {
      px(ctx, 5, 9, 1, 1, '#e8d874');
      px(ctx, 11, 5, 1, 1, '#e88b98');
    } else if (v === 3) {
      px(ctx, 3, 4, 2, 1, dark);
      px(ctx, 10, 11, 2, 1, light);
    }
    return;
  }

  if (biome === 'forest') {
    const floor = climate === 'polar' ? '#5d7c6d' : climate === 'tropical' ? '#336b38' : '#44753d';
    const canopy1 = climate === 'polar' ? '#3b6154' : climate === 'tropical' ? '#245c2c' : '#2d5c2b';
    const canopy2 = climate === 'polar' ? '#537d6b' : climate === 'tropical' ? '#3d8242' : '#457d3b';
    const highlight = climate === 'polar' ? '#8db0a2' : '#65a152';
    const trunk = '#5c3f28';

    px(ctx, 0, 0, 16, 16, floor);
    // Draw 2 or 3 crisp pixel trees
    const trees = v % 2 === 0 ? [[3, 4], [10, 6], [6, 11]] : [[4, 6], [11, 4], [9, 11]];
    for (const [tx, ty] of trees) {
      px(ctx, tx - 1, ty + 2, 4, 2, 'rgba(0,0,0,0.22)');
      px(ctx, tx, ty + 1, 2, 3, trunk);
      px(ctx, tx - 2, ty - 2, 6, 4, canopy1);
      px(ctx, tx - 1, ty - 4, 4, 3, canopy2);
      px(ctx, tx, ty - 4, 2, 1, highlight);
    }
    return;
  }

  if (biome === 'desert') {
    px(ctx, 0, 0, 16, 16, '#d9b875');
    for (let y = 2; y < 15; y += 4) {
      px(ctx, (y + v) % 4, y, 10, 1, '#c7a25c');
      px(ctx, (y + v + 2) % 5, y - 1, 8, 1, '#e8cb8e');
    }
    if (v === 1) {
      // tiny cactus
      px(ctx, 7, 7, 2, 5, '#4c8043');
      px(ctx, 6, 8, 1, 2, '#4c8043');
      px(ctx, 9, 9, 1, 2, '#4c8043');
    } else if (v === 3) {
      px(ctx, 10, 10, 2, 1, '#a8844c');
      px(ctx, 4, 5, 1, 1, '#a8844c');
    }
    return;
  }

  if (biome === 'swamp') {
    px(ctx, 0, 0, 16, 16, '#485e46');
    px(ctx, 2, 5, 5, 3, '#39544f');
    px(ctx, 9, 9, 5, 4, '#39544f');
    px(ctx, 3, 6, 2, 1, '#58786e');
    px(ctx, 11, 10, 2, 1, '#58786e');
    for (let i = 0; i < 6; i++) {
      px(ctx, Math.floor(rand(i) * 14), Math.floor(rand(i + 9) * 14), 1, 2, '#627d4a');
    }
    return;
  }

  if (biome === 'mountain') {
    px(ctx, 0, 0, 16, 16, '#65696e');
    // Ground slope
    px(ctx, 0, 11, 16, 5, '#53575c');
    // Mountain peak triangle
    for (let r = 0; r < 11; r++) {
      const half = Math.floor(r * 0.65) + 1;
      px(ctx, 8 - half, 2 + r, half, 1, '#8c9299');
      px(ctx, 8, 2 + r, half, 1, '#4b4f54');
    }
    // Rocky ridge highlight
    px(ctx, 7, 2, 2, 2, '#aeb5bd');
    px(ctx, 6, 4, 2, 2, '#9fa6ad');
    if (v === 2) px(ctx, 3, 12, 3, 2, '#7d8287');
    return;
  }

  if (biome === 'snow_peak') {
    px(ctx, 0, 0, 16, 16, '#6c7782');
    for (let r = 0; r < 12; r++) {
      const half = Math.floor(r * 0.65) + 1;
      px(ctx, 8 - half, 1 + r, half, 1, r < 6 ? '#f0f5fa' : '#96a2ad');
      px(ctx, 8, 1 + r, half, 1, r < 6 ? '#c8d6e3' : '#535c66');
    }
    px(ctx, 7, 1, 2, 2, '#ffffff');
    return;
  }

  if (biome === 'volcano') {
    px(ctx, 0, 0, 16, 16, '#403433');
    for (let r = 0; r < 12; r++) {
      const half = Math.floor(r * 0.68) + 2;
      px(ctx, 8 - half, 2 + r, half, 1, '#544340');
      px(ctx, 8, 2 + r, half, 1, '#2f2423');
    }
    // Glowing crater lava
    px(ctx, 6, 2, 4, 2, '#e85d2a');
    px(ctx, 7, 2, 2, 1, '#ffb838');
    // Lava stream
    px(ctx, 8, 4, 1, 4 + (v % 2), '#e85d2a');
    px(ctx, 7, 7 + (v % 2), 1, 3, '#c4421d');
    return;
  }
}

/**
 * Generates crisp pixel-art building sprites for villages & cities.
 */
export function buildStructureTextures(): Map<string, HTMLCanvasElement> {
  const map = new Map<string, HTMLCanvasElement>();

  // Hut / Campement
  {
    const [c, ctx] = makeCanvas(16, 16);
    px(ctx, 2, 12, 12, 3, 'rgba(0,0,0,0.28)');
    px(ctx, 3, 8, 10, 6, '#9c7852');
    px(ctx, 6, 10, 4, 4, '#3d2a1c');
    px(ctx, 2, 7, 12, 2, '#c28d48');
    px(ctx, 4, 5, 8, 2, '#d19d56');
    px(ctx, 6, 3, 4, 2, '#e0b16c');
    map.set('bld_hut', c);
  }

  // Village house
  {
    const [c, ctx] = makeCanvas(16, 16);
    px(ctx, 1, 13, 14, 3, 'rgba(0,0,0,0.3)');
    px(ctx, 2, 7, 12, 7, '#dfd3bd');
    px(ctx, 2, 7, 1, 7, '#b3a38a');
    px(ctx, 6, 10, 4, 4, '#5e3c24');
    px(ctx, 4, 9, 2, 2, '#ffd670');
    px(ctx, 10, 9, 2, 2, '#ffd670');
    px(ctx, 1, 5, 14, 3, '#9e473a');
    px(ctx, 3, 3, 10, 2, '#b85648');
    px(ctx, 5, 2, 6, 1, '#cf6a5b');
    map.set('bld_house', c);
  }

  // Town hall / Keep
  {
    const [c, ctx] = makeCanvas(20, 20);
    px(ctx, 2, 16, 16, 3, 'rgba(0,0,0,0.32)');
    px(ctx, 3, 7, 14, 10, '#c7c2b8');
    px(ctx, 3, 7, 2, 10, '#9c968c');
    px(ctx, 8, 12, 4, 5, '#473121');
    px(ctx, 5, 9, 2, 3, '#ffdc7d');
    px(ctx, 13, 9, 2, 3, '#ffdc7d');
    // Battlements
    px(ctx, 2, 5, 3, 2, '#b5afa4');
    px(ctx, 7, 5, 6, 2, '#b5afa4');
    px(ctx, 15, 5, 3, 2, '#b5afa4');
    // Banner tower
    px(ctx, 8, 2, 4, 4, '#8f4038');
    px(ctx, 9, 0, 1, 4, '#f2e8d5');
    px(ctx, 10, 0, 3, 2, '#e09f3e');
    map.set('bld_hall', c);
  }

  // Academy / Monument tower
  {
    const [c, ctx] = makeCanvas(20, 24);
    px(ctx, 4, 20, 12, 3, 'rgba(0,0,0,0.32)');
    px(ctx, 5, 11, 10, 10, '#d9d4c7');
    px(ctx, 6, 5, 8, 6, '#e6e1d5');
    px(ctx, 8, 15, 4, 6, '#4b5563');
    px(ctx, 8, 8, 4, 3, '#63a8c9');
    px(ctx, 5, 3, 10, 2, '#3d5e7a');
    px(ctx, 7, 1, 6, 2, '#4d7799');
    px(ctx, 9, 0, 2, 1, '#f0be59');
    map.set('bld_academy', c);
  }

  return map;
}

/**
 * Generates crisp pixel-art animal sprites (deer, sheep, wolf).
 */
export function buildAnimalTextures(): Map<string, HTMLCanvasElement> {
  const map = new Map<string, HTMLCanvasElement>();

  // Sheep
  {
    const [c, ctx] = makeCanvas(12, 12);
    px(ctx, 2, 9, 8, 2, 'rgba(0,0,0,0.22)');
    px(ctx, 3, 4, 6, 4, '#f2ede4');
    px(ctx, 4, 3, 4, 1, '#ffffff');
    px(ctx, 8, 4, 3, 3, '#38322c');
    px(ctx, 4, 8, 1, 2, '#38322c');
    px(ctx, 7, 8, 1, 2, '#38322c');
    map.set('ani_sheep', c);
  }

  // Deer
  {
    const [c, ctx] = makeCanvas(14, 14);
    px(ctx, 3, 11, 8, 2, 'rgba(0,0,0,0.22)');
    px(ctx, 3, 6, 7, 3, '#a66e3c');
    px(ctx, 8, 3, 3, 4, '#a66e3c');
    px(ctx, 10, 3, 2, 2, '#8c572b');
    // antlers
    px(ctx, 9, 1, 1, 2, '#d4b88c');
    px(ctx, 10, 1, 1, 1, '#d4b88c');
    px(ctx, 4, 9, 1, 3, '#734522');
    px(ctx, 8, 9, 1, 3, '#734522');
    map.set('ani_deer', c);
  }

  // Wolf
  {
    const [c, ctx] = makeCanvas(14, 12);
    px(ctx, 2, 9, 10, 2, 'rgba(0,0,0,0.24)');
    px(ctx, 3, 5, 7, 3, '#6b727a');
    px(ctx, 9, 4, 3, 3, '#535961');
    px(ctx, 10, 3, 1, 1, '#3c4047');
    px(ctx, 11, 5, 1, 1, '#e8e8e8');
    px(ctx, 1, 6, 2, 1, '#6b727a');
    px(ctx, 4, 8, 1, 2, '#3c4047');
    px(ctx, 8, 8, 1, 2, '#3c4047');
    map.set('ani_wolf', c);
  }

  return map;
}

/**
 * Generates an animated citizen sprite sheet (8 frames? We draw crisp 12x16 single base frames keyed by palette).
 * Frames handle idle, walkA, walkB, work/build, rest, celebrate, fight, aged.
 */
export function drawCitizenFrameCanvas(
  skinTone: string,
  hairColor: string,
  tunicColor: string,
  frame: 'idle' | 'walk1' | 'walk2' | 'work' | 'rest' | 'celebrate' | 'fight',
  isAged: boolean,
  isChild: boolean
): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(12, 16);
  const scaleY = isChild ? 1 : 0;
  const top = frame === 'rest' ? 6 : frame === 'celebrate' ? 1 : 2 + scaleY;
  const hair = isAged ? '#d9dfe6' : hairColor;

  // Ground shadow
  px(ctx, 3, 14, 6, 2, 'rgba(0,0,0,0.32)');

  // Head
  px(ctx, 4, top, 4, 4, skinTone);
  // Hair
  px(ctx, 3, top - 1, 6, 2, hair);
  px(ctx, 3, top, 1, 2, hair);
  // Eyes
  px(ctx, 5, top + 2, 1, 1, '#1a1614');
  px(ctx, 7, top + 2, 1, 1, '#1a1614');

  if (frame === 'rest') {
    px(ctx, 3, top + 4, 6, 4, tunicColor);
    px(ctx, 2, top + 6, 8, 2, '#47362b');
    return c;
  }

  // Torso
  const torsoH = isChild ? 4 : 5;
  px(ctx, 3, top + 4, 6, torsoH, tunicColor);
  // Belt
  px(ctx, 3, top + 4 + torsoH - 1, 6, 1, '#3d2c1e');

  // Arms based on action
  if (frame === 'celebrate') {
    px(ctx, 1, top + 1, 2, 3, skinTone);
    px(ctx, 9, top + 1, 2, 3, skinTone);
  } else if (frame === 'work') {
    px(ctx, 2, top + 4, 1, 3, tunicColor);
    px(ctx, 9, top + 2, 2, 3, skinTone);
    // Tool (hammer/pick)
    px(ctx, 10, top, 1, 4, '#6e4e2e');
    px(ctx, 9, top, 3, 1, '#b8c0c9');
  } else if (frame === 'fight') {
    px(ctx, 2, top + 4, 2, 2, tunicColor);
    px(ctx, 9, top + 4, 2, 2, skinTone);
    // Sword/spear
    px(ctx, 10, top + 1, 1, 6, '#d9e2ec');
    px(ctx, 9, top + 5, 3, 1, '#c99b38');
  } else {
    px(ctx, 2, top + 4, 1, 3, tunicColor);
    px(ctx, 9, top + 4, 1, 3, tunicColor);
  }

  // Legs
  const legY = top + 4 + torsoH;
  if (frame === 'walk1') {
    px(ctx, 3, legY, 2, 3, '#3b2e26');
    px(ctx, 7, legY + 1, 2, 2, '#29201a');
  } else if (frame === 'walk2') {
    px(ctx, 3, legY + 1, 2, 2, '#29201a');
    px(ctx, 7, legY, 2, 3, '#3b2e26');
  } else {
    px(ctx, 4, legY, 1, 3, '#3b2e26');
    px(ctx, 7, legY, 1, 3, '#3b2e26');
  }

  return c;
}
