import type { BiomeType, ClimateType, TileData, WorldArchetype, WorldConfig } from '../types/world.ts';
import { createRng, fbm2D } from './rng.ts';

export function isLandBiome(biome: BiomeType): boolean {
  return (
    biome !== 'deep_ocean' &&
    biome !== 'ocean' &&
    biome !== 'river' &&
    biome !== 'lake'
  );
}

export function isWalkableBiome(biome: BiomeType): boolean {
  return (
    biome === 'coast' ||
    biome === 'plains' ||
    biome === 'forest' ||
    biome === 'desert' ||
    biome === 'swamp'
  );
}

export function isWaterBiome(biome: BiomeType): boolean {
  return biome === 'deep_ocean' || biome === 'ocean' || biome === 'river' || biome === 'lake';
}

export function biomeLabel(biome: BiomeType): string {
  switch (biome) {
    case 'deep_ocean': return 'Océan profond';
    case 'ocean': return 'Océan';
    case 'coast': return 'Littoral';
    case 'plains': return 'Plaine';
    case 'forest': return 'Forêt';
    case 'desert': return 'Désert';
    case 'mountain': return 'Montagne';
    case 'snow_peak': return 'Sommet enneigé';
    case 'river': return 'Rivière';
    case 'lake': return 'Lac';
    case 'swamp': return 'Marécage';
    case 'volcano': return 'Volcan';
  }
}

export function climateLabel(climate: ClimateType): string {
  switch (climate) {
    case 'polar': return 'Polaire';
    case 'temperate': return 'Tempéré';
    case 'arid': return 'Aride';
    case 'tropical': return 'Tropical';
  }
}

function getArchetypeMask(
  nx: number, // -1..1
  ny: number, // -1..1
  archetype: WorldArchetype,
  seed: number
): number {
  const dist = Math.sqrt(nx * nx + ny * ny);
  switch (archetype) {
    case 'pangaea':
      return 1 - Math.pow(dist * 0.92, 2.2);
    case 'archipelago': {
      const warp = fbm2D(nx * 2.4 + 10, ny * 2.4 + 10, seed + 503, 3);
      return warp * 0.95 - dist * 0.45 - 0.14;
    }
    case 'oceanic': {
      const islands = fbm2D(nx * 3.1 + 4, ny * 3.1 + 7, seed + 911, 3);
      return islands * 0.88 - dist * 0.35 - 0.25;
    }
    case 'continents':
    default: {
      // Two broad continental masses with ocean channel and coastal fade
      const c1 = Math.max(0, 1 - Math.hypot((nx + 0.42) * 1.35, ny * 1.15));
      const c2 = Math.max(0, 1 - Math.hypot((nx - 0.44) * 1.32, (ny - 0.08) * 1.12));
      const edgeFade = Math.max(0, 1 - Math.pow(Math.max(Math.abs(nx), Math.abs(ny)) * 1.04, 3));
      return Math.max(c1, c2) * 0.85 * edgeFade + 0.08 * edgeFade - 0.15;
    }
  }
}

export function generateMapTiles(config: WorldConfig): TileData[] {
  const { width, height, seed, archetype, climateBalance, volcanoCount } = config;
  const rng = createRng(seed ^ 0x9e3779b9);
  const tiles: TileData[] = new Array(width * height);

  const climateTempBias =
    climateBalance === 'warm' ? 0.18 : climateBalance === 'cold' ? -0.18 : 0;
  const climateMoistBias =
    climateBalance === 'lush' ? 0.18 : climateBalance === 'warm' ? -0.06 : 0;

  const freqE = archetype === 'archipelago' ? 0.115 : 0.085;
  const freqM = 0.095;

  for (let y = 0; y < height; y++) {
    const ny = (y / (height - 1)) * 2 - 1;
    const latTemp = 1 - Math.abs(ny); // 1 at equator, 0 at poles

    for (let x = 0; x < width; x++) {
      const nx = (x / (width - 1)) * 2 - 1;
      const baseNoise = fbm2D(x * freqE, y * freqE, seed, 5);
      const ridgeNoise = 1 - Math.abs(fbm2D(x * 0.12, y * 0.12, seed + 311, 3) * 2 - 1);
      const mask = getArchetypeMask(nx, ny, archetype, seed);

      const elevation = Math.max(
        0,
        Math.min(1, baseNoise * 0.68 + ridgeNoise * 0.14 + mask * 0.56)
      );

      const moistNoise = fbm2D(x * freqM + 20, y * freqM + 35, seed + 701, 4);
      const moisture = Math.max(0, Math.min(1, moistNoise + climateMoistBias));

      const tempNoise = fbm2D(x * 0.06, y * 0.06, seed + 1231, 2);
      const temp = Math.max(
        0,
        Math.min(1, latTemp * 0.78 + tempNoise * 0.24 - Math.max(0, elevation - 0.65) * 0.8 + climateTempBias)
      );

      let climate: ClimateType = 'temperate';
      if (temp < 0.26) climate = 'polar';
      else if (temp > 0.68 && moisture < 0.42) climate = 'arid';
      else if (temp > 0.62 && moisture >= 0.55) climate = 'tropical';

      let biome: BiomeType = 'plains';
      if (elevation < 0.30) {
        biome = 'deep_ocean';
      } else if (elevation < 0.43) {
        biome = 'ocean';
      } else if (elevation < 0.47) {
        biome = 'coast';
      } else if (elevation > 0.84) {
        biome = 'snow_peak';
      } else if (elevation > 0.73) {
        biome = 'mountain';
      } else if (moisture > 0.70 && elevation < 0.56) {
        biome = 'swamp';
      } else if (moisture < 0.33 && temp > 0.42) {
        biome = 'desert';
      } else if (moisture > 0.50) {
        biome = 'forest';
      } else {
        biome = 'plains';
      }

      const fertility =
        biome === 'plains'
          ? 0.85
          : biome === 'coast'
            ? 0.65
            : biome === 'forest'
              ? 0.72
              : biome === 'swamp'
                ? 0.45
                : biome === 'desert'
                  ? 0.15
                  : 0.05;

      const resourceWood = biome === 'forest' ? 10 : biome === 'plains' ? 2 : biome === 'swamp' ? 3 : 0;
      const resourceFood =
        biome === 'plains' ? 8 : biome === 'coast' ? 7 : biome === 'forest' ? 5 : biome === 'swamp' ? 4 : 1;
      const resourceStone =
        biome === 'mountain' ? 12 : biome === 'snow_peak' ? 10 : biome === 'plains' ? 1 : 0;

      tiles[y * width + x] = {
        x,
        y,
        biome,
        climate,
        elevation,
        moisture,
        fertility,
        variant: Math.floor(rng() * 4),
        ownerCivId: null,
        villageId: null,
        resourceWood,
        resourceFood,
        resourceStone,
      };
    }
  }

  // Carve rivers from highlands down to the ocean or lakes
  const peakCandidates = tiles
    .filter((t) => t.elevation > 0.67 && t.elevation < 0.86)
    .sort((a, b) => b.elevation - a.elevation);

  const riverTargetCount = Math.max(2, Math.floor((width * height) / 700));
  let riversCarved = 0;

  for (let attempt = 0; attempt < 40 && riversCarved < riverTargetCount; attempt++) {
    if (peakCandidates.length === 0) break;
    const start = peakCandidates[Math.floor(rng() * Math.min(40, peakCandidates.length))];
    let cx = start.x;
    let cy = start.y;
    const visited = new Set<number>();
    const path: TileData[] = [];

    for (let step = 0; step < 50; step++) {
      const idx = cy * width + cx;
      if (visited.has(idx)) break;
      visited.add(idx);
      const current = tiles[idx];
      if (current.biome === 'ocean' || current.biome === 'deep_ocean') break;
      path.push(current);

      const neighbors = [
        [cx - 1, cy],
        [cx + 1, cy],
        [cx, cy - 1],
        [cx, cy + 1],
      ].filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < width && ny < height);

      if (neighbors.length === 0) break;
      let best = tiles[neighbors[0][1] * width + neighbors[0][0]];
      for (const [nx, ny] of neighbors) {
        const nt = tiles[ny * width + nx];
        if (nt.elevation < best.elevation) {
          best = nt;
        }
      }

      if (best.elevation >= current.elevation) {
        // Form a small inland lake if trapped
        if (path.length >= 4 && current.elevation < 0.72) {
          current.biome = 'lake';
          current.fertility = 0;
        }
        break;
      }
      cx = best.x;
      cy = best.y;
    }

    if (path.length >= 5) {
      for (const tile of path) {
        if (tile.biome !== 'mountain' && tile.biome !== 'snow_peak' && tile.biome !== 'lake') {
          tile.biome = 'river';
          tile.moisture = 1;
        }
      }
      riversCarved++;
    }
  }

  // Place volcanoes on high mountain spots
  const volcanoCandidates = tiles.filter((t) => t.biome === 'mountain' || t.biome === 'snow_peak');
  let placedVolcanoes = 0;
  for (let i = 0; i < volcanoCount * 10 && placedVolcanoes < volcanoCount; i++) {
    if (volcanoCandidates.length === 0) break;
    const candidate = volcanoCandidates[Math.floor(rng() * volcanoCandidates.length)];
    if (candidate.biome === 'volcano') continue;
    candidate.biome = 'volcano';
    candidate.elevation = Math.max(candidate.elevation, 0.88);
    candidate.fertility = 0.05;
    candidate.resourceStone = 16;
    placedVolcanoes++;
  }

  // If no volcanoes landed on mountains (e.g. oceanic map), drop one on an inland tile
  if (volcanoCount > 0 && placedVolcanoes === 0) {
    const land = tiles.filter((t) => isLandBiome(t.biome));
    if (land.length > 0) {
      const target = land[Math.floor(rng() * land.length)];
      target.biome = 'volcano';
      target.elevation = 0.88;
      target.resourceStone = 16;
    }
  }

  // Ensure adjacent tiles around rivers get higher fertility
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = tiles[y * width + x];
      if (t.biome === 'river' || t.biome === 'lake') {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < width && ny < height) {
              const neighbor = tiles[ny * width + nx];
              if (neighbor.biome === 'plains' || neighbor.biome === 'forest') {
                neighbor.fertility = Math.min(1, neighbor.fertility + 0.15);
                neighbor.resourceFood = Math.min(12, neighbor.resourceFood + 2);
              }
            }
          }
        }
      }
    }
  }

  return tiles;
}
