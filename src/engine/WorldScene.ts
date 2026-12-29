import Phaser from 'phaser';
import {
  Animal,
  Citizen,
  CreatorTool,
  GameSettings,
  SelectionTarget,
  WorldState,
} from '../types/world';
import { applyCreatorTool, getTileAt, stepWorldSimulation } from '../simulation/engine';
import {
  buildAnimalTextures,
  buildStructureTextures,
  buildTileTextures,
  drawCitizenFrameCanvas,
  TILE_PX,
} from './pixelTextures';
import { soundFx } from './audio';

export interface SceneCallbacks {
  onSelect: (target: SelectionTarget | null) => void;
  onWorldTickUi: (snapshot: {
    year: number;
    season: string;
    population: number;
    villageCount: number;
    civCount: number;
    hasMilestones: number;
  }) => void;
  onMilestone: (title: string, summary: string) => void;
  onWorldModified: () => void;
}

const MAX_CACHE_CITIZEN_PALETTES = 200;

export class WorldScene extends Phaser.Scene {
  private world: WorldState | null = null;
  private settings: GameSettings = {
    showBorders: true,
    showLabels: true,
    showClouds: true,
    showGrid: false,
    sfxEnabled: true,
    sfxVolume: 0.35,
    autoSave: true,
  };
  private tool: CreatorTool = 'inspect';
  private brushSize = 2;
  private speedMultiplier = 1;
  private selection: SelectionTarget | null = null;
  private callbacks: SceneCallbacks;
  private ambientMode = false;

  private tileCanvases = new Map<string, HTMLCanvasElement>();
  private structureCanvases = new Map<string, HTMLCanvasElement>();
  private animalCanvases = new Map<string, HTMLCanvasElement>();
  private citizenTextureKeys = new Set<string>();

  private terrainCanvas: HTMLCanvasElement | null = null;
  private terrainCtx: CanvasRenderingContext2D | null = null;
  private terrainImage: Phaser.GameObjects.Image | null = null;

  private borderGraphics: Phaser.GameObjects.Graphics | null = null;
  private cursorGraphics: Phaser.GameObjects.Graphics | null = null;
  private cloudGraphics: Phaser.GameObjects.Graphics | null = null;
  private overlayGraphics: Phaser.GameObjects.Graphics | null = null;

  private citizenSprites = new Map<string, Phaser.GameObjects.Image>();
  private animalSprites = new Map<string, Phaser.GameObjects.Image>();
  private buildingSprites: Phaser.GameObjects.Image[] = [];
  private labelTexts = new Map<string, Phaser.GameObjects.Text>();
  private clouds: { x: number; y: number; w: number; h: number; speed: number }[] = [];

  private keys: { [k: string]: Phaser.Input.Keyboard.Key } = {};
  private isDraggingPan = false;
  private isPainting = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private dragDist = 0;
  private activePinchDist = 0;
  private hoverTileX = -1;
  private hoverTileY = -1;
  private animClock = 0;
  private uiSyncAccum = 0;
  private borderDirty = true;
  private structuresDirty = true;
  private waterFlashAccum = 0;

  constructor(callbacks: SceneCallbacks) {
    super({ key: 'WorldScene' });
    this.callbacks = callbacks;
  }

  public create(): void {
    this.tileCanvases = buildTileTextures();
    this.structureCanvases = buildStructureTextures();
    this.animalCanvases = buildAnimalTextures();

    this.structureCanvases.forEach((canvas, key) => {
      if (!this.textures.exists(key)) this.textures.addCanvas(key, canvas);
    });
    this.animalCanvases.forEach((canvas, key) => {
      if (!this.textures.exists(key)) this.textures.addCanvas(key, canvas);
    });

    this.borderGraphics = this.add.graphics().setDepth(2);
    this.overlayGraphics = this.add.graphics().setDepth(500);
    this.cloudGraphics = this.add.graphics().setDepth(600);
    this.cursorGraphics = this.add.graphics().setDepth(700);

    if (this.input.keyboard) {
      this.keys = {
        W: this.input.keyboard.addKey('W'),
        A: this.input.keyboard.addKey('A'),
        S: this.input.keyboard.addKey('S'),
        D: this.input.keyboard.addKey('D'),
        UP: this.input.keyboard.addKey('UP'),
        DOWN: this.input.keyboard.addKey('DOWN'),
        LEFT: this.input.keyboard.addKey('LEFT'),
        RIGHT: this.input.keyboard.addKey('RIGHT'),
        SHIFT: this.input.keyboard.addKey('SHIFT'),
      };
    }

    // Enable multi-touch for pinch-to-zoom on Android/mobile
    this.input.addPointer(1);

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.ambientMode || !this.world) return;
      this.lastPointerX = pointer.x;
      this.lastPointerY = pointer.y;
      this.dragDist = 0;

      if (pointer.rightButtonDown() || pointer.middleButtonDown()) {
        this.isDraggingPan = true;
        return;
      }

      if (this.tool.startsWith('brush_')) {
        this.isPainting = true;
        this.handleBrushAtScreen(pointer.x, pointer.y);
      } else {
        this.isDraggingPan = true;
      }
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.ambientMode || !this.world) return;

      // Two-finger pinch zoom
      const p1 = this.input.pointer1;
      const p2 = this.input.pointer2;
      if (p1.isDown && p2.isDown) {
        const dist = Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y);
        if (this.activePinchDist > 0) {
          const factor = dist / this.activePinchDist;
          this.setZoomClamped(this.cameras.main.zoom * factor);
        }
        this.activePinchDist = dist;
        return;
      }
      this.activePinchDist = 0;

      const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      this.hoverTileX = Math.floor(worldPoint.x / TILE_PX);
      this.hoverTileY = Math.floor(worldPoint.y / TILE_PX);

      if (this.isPainting && pointer.isDown) {
        this.handleBrushAtScreen(pointer.x, pointer.y);
        return;
      }

      if (this.isDraggingPan && pointer.isDown) {
        const dx = pointer.x - this.lastPointerX;
        const dy = pointer.y - this.lastPointerY;
        this.dragDist += Math.hypot(dx, dy);
        this.cameras.main.scrollX -= dx / this.cameras.main.zoom;
        this.cameras.main.scrollY -= dy / this.cameras.main.zoom;
        this.lastPointerX = pointer.x;
        this.lastPointerY = pointer.y;
      }
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (this.ambientMode || !this.world) return;
      const wasClick = this.dragDist < 7 && !this.isPainting;
      this.isDraggingPan = false;
      this.isPainting = false;
      this.activePinchDist = 0;

      if (wasClick) {
        this.handleClickAtScreen(pointer.x, pointer.y);
      }
    });

    this.input.on('wheel', (pointer: Phaser.Input.Pointer, _objs: unknown, _dx: number, dy: number) => {
      if (this.ambientMode || !this.world) return;
      const cam = this.cameras.main;
      const before = cam.getWorldPoint(pointer.x, pointer.y);
      const factor = dy > 0 ? 0.87 : 1.15;
      this.setZoomClamped(cam.zoom * factor);
      const after = cam.getWorldPoint(pointer.x, pointer.y);
      cam.scrollX += before.x - after.x;
      cam.scrollY += before.y - after.y;
    });

    this.cameras.main.setBackgroundColor('#0b1118');
    if (this.world) {
      this.rebuildWorldVisuals(true);
    }
  }

  public loadWorld(world: WorldState, ambient = false): void {
    this.world = world;
    this.ambientMode = ambient;
    this.selection = null;
    this.borderDirty = true;
    this.structuresDirty = true;

    this.initClouds();
    if (this.sys && this.sys.isActive()) {
      this.rebuildWorldVisuals(true);
    }
  }

  public setAmbientMode(ambient: boolean): void {
    this.ambientMode = ambient;
  }

  public setTool(tool: CreatorTool): void {
    this.tool = tool;
  }

  public setBrushSize(size: number): void {
    this.brushSize = Math.max(1, Math.min(4, size));
  }

  public setSpeed(speed: number): void {
    this.speedMultiplier = speed;
  }

  public setSettings(settings: GameSettings): void {
    this.settings = settings;
    soundFx.enabled = settings.sfxEnabled;
    soundFx.volume = settings.sfxVolume;
    this.borderDirty = true;
    this.structuresDirty = true;
  }

  public setSelection(target: SelectionTarget | null): void {
    this.selection = target;
  }

  public focusOnTile(tx: number, ty: number, zoom?: number): void {
    const cam = this.cameras.main;
    if (!cam) return;
    if (zoom !== undefined) {
      this.setZoomClamped(zoom);
    }
    cam.centerOn(tx * TILE_PX, ty * TILE_PX);
  }

  public zoomBy(factor: number): void {
    this.setZoomClamped(this.cameras.main.zoom * factor);
  }

  public resetCamera(): void {
    if (!this.world || !this.cameras.main) return;
    const mapW = this.world.width * TILE_PX;
    const mapH = this.world.height * TILE_PX;
    const fitZoom = Math.min(this.scale.width / mapW, this.scale.height / mapH) * 0.94;
    this.cameras.main.setZoom(Math.max(0.55, Math.min(2.0, fitZoom)));
    this.cameras.main.centerOn(mapW / 2, mapH / 2);
  }

  public possessCitizen(citizenId: string | null): void {
    if (!this.world) return;
    for (const c of this.world.citizens) {
      c.controlledByPlayer = c.id === citizenId;
    }
    if (citizenId) {
      const target = this.world.citizens.find((c) => c.id === citizenId && c.alive);
      if (target) {
        this.selection = { kind: 'citizen', id: target.id };
        this.focusOnTile(target.x, target.y, Math.max(2.6, this.cameras.main.zoom));
      }
    }
  }

  private setZoomClamped(z: number): void {
    if (!this.cameras.main) return;
    this.cameras.main.setZoom(Phaser.Math.Clamp(z, 0.45, 4.5));
  }

  private initClouds(): void {
    if (!this.world) return;
    const w = this.world.width * TILE_PX;
    const h = this.world.height * TILE_PX;
    this.clouds = Array.from({ length: 12 }, (_, i) => ({
      x: (i * w) / 12,
      y: ((i * 137) % Math.max(1, h)),
      w: 58 + (i % 4) * 28,
      h: 22 + (i % 3) * 10,
      speed: 6 + (i % 5) * 3,
    }));
  }

  private rebuildWorldVisuals(recenter: boolean): void {
    if (!this.world) return;

    // Clean previous dynamic objects
    this.citizenSprites.forEach((s) => s.destroy());
    this.citizenSprites.clear();
    this.animalSprites.forEach((s) => s.destroy());
    this.animalSprites.clear();
    this.buildingSprites.forEach((s) => s.destroy());
    this.buildingSprites = [];
    this.labelTexts.forEach((t) => t.destroy());
    this.labelTexts.clear();

    const mapW = this.world.width * TILE_PX;
    const mapH = this.world.height * TILE_PX;

    // Create/refresh offscreen terrain canvas
    this.terrainCanvas = document.createElement('canvas');
    this.terrainCanvas.width = mapW;
    this.terrainCanvas.height = mapH;
    this.terrainCtx = this.terrainCanvas.getContext('2d')!;
    this.terrainCtx.imageSmoothingEnabled = false;

    this.redrawAllTerrain();

    const texKey = 'genesis_terrain_map';
    if (this.textures.exists(texKey)) {
      this.textures.remove(texKey);
    }
    this.textures.addCanvas(texKey, this.terrainCanvas);

    if (this.terrainImage) {
      this.terrainImage.destroy();
    }
    this.terrainImage = this.add.image(0, 0, texKey).setOrigin(0, 0).setDepth(0);

    this.borderDirty = true;
    this.structuresDirty = true;

    if (recenter) {
      this.resetCamera();
    }
  }

  private redrawAllTerrain(): void {
    if (!this.world || !this.terrainCtx) return;
    for (let y = 0; y < this.world.height; y++) {
      for (let x = 0; x < this.world.width; x++) {
        this.drawTileOnCanvas(x, y);
      }
    }
  }

  private drawTileOnCanvas(x: number, y: number): void {
    if (!this.world || !this.terrainCtx) return;
    const tile = getTileAt(this.world, x, y);
    if (!tile) return;
    const key = `tile_${tile.biome}_${tile.climate}_${tile.variant}`;
    const src = this.tileCanvases.get(key);
    if (src) {
      this.terrainCtx.drawImage(src, x * TILE_PX, y * TILE_PX);
    }
  }

  private refreshTerrainTextureRegion(): void {
    const texKey = 'genesis_terrain_map';
    if (!this.terrainCanvas || !this.textures.exists(texKey)) return;
    const tex = this.textures.get(texKey);
    if ('refresh' in tex && typeof tex.refresh === 'function') {
      tex.refresh();
    }
  }

  private handleBrushAtScreen(sx: number, sy: number): void {
    if (!this.world) return;
    const wp = this.cameras.main.getWorldPoint(sx, sy);
    const tx = Math.floor(wp.x / TILE_PX);
    const ty = Math.floor(wp.y / TILE_PX);
    const res = applyCreatorTool(this.world, this.tool, tx, ty, this.brushSize);
    if (res.modified) {
      const r = this.brushSize;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          this.drawTileOnCanvas(tx + dx, ty + dy);
        }
      }
      this.refreshTerrainTextureRegion();
      this.borderDirty = true;
      this.structuresDirty = true;
      soundFx.brush();
      this.callbacks.onWorldModified();
    }
  }

  private handleClickAtScreen(sx: number, sy: number): void {
    if (!this.world) return;
    const wp = this.cameras.main.getWorldPoint(sx, sy);
    const tx = wp.x / TILE_PX;
    const ty = wp.y / TILE_PX;

    if (this.tool.startsWith('spawn_')) {
      const res = applyCreatorTool(this.world, this.tool, Math.floor(tx), Math.floor(ty), 1);
      if (res.modified) {
        this.borderDirty = true;
        this.structuresDirty = true;
        soundFx.spawn();
        this.callbacks.onWorldModified();
        if (this.tool === 'spawn_citizen' && res.spawnedId) {
          this.selection = { kind: 'citizen', id: res.spawnedId };
          this.callbacks.onSelect(this.selection);
        } else if (this.tool === 'spawn_village' && res.spawnedId) {
          this.selection = { kind: 'village', id: res.spawnedId };
          this.callbacks.onSelect(this.selection);
        }
      }
      return;
    }

    // Direct control mode: click citizen to possess, or click ground to move currently possessed citizen
    if (this.tool === 'control') {
      const currentControlled = this.world.citizens.find((c) => c.alive && c.controlledByPlayer);
      const clickedCitizen = this.findNearestCitizen(tx, ty, 1.3);
      if (clickedCitizen && clickedCitizen.id !== currentControlled?.id) {
        this.possessCitizen(clickedCitizen.id);
        this.callbacks.onSelect({ kind: 'citizen', id: clickedCitizen.id });
        soundFx.select();
        return;
      }
      if (currentControlled) {
        currentControlled.targetX = tx;
        currentControlled.targetY = ty;
        return;
      }
    }

    // Inspect mode: citizen > village > tile
    const cit = this.findNearestCitizen(tx, ty, 1.25);
    if (cit) {
      this.selection = { kind: 'citizen', id: cit.id };
      this.callbacks.onSelect(this.selection);
      soundFx.select();
      return;
    }

    const vil = this.world.villages.find((v) => Math.hypot(v.x - tx, v.y - ty) <= 1.8);
    if (vil) {
      this.selection = { kind: 'village', id: vil.id };
      this.callbacks.onSelect(this.selection);
      soundFx.select();
      return;
    }

    const ix = Math.floor(tx);
    const iy = Math.floor(ty);
    if (getTileAt(this.world, ix, iy)) {
      this.selection = { kind: 'tile', x: ix, y: iy };
      this.callbacks.onSelect(this.selection);
      soundFx.select();
    }
  }

  private findNearestCitizen(tx: number, ty: number, maxDist: number): Citizen | null {
    if (!this.world) return null;
    let best: Citizen | null = null;
    let bestDist = maxDist;
    for (const c of this.world.citizens) {
      if (!c.alive) continue;
      const d = Math.hypot(c.x - tx, c.y - ty);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  }

  private getCitizenTextureKey(c: Citizen, frame: 'idle' | 'walk1' | 'walk2' | 'work' | 'rest' | 'celebrate' | 'fight'): string {
    const isAged = c.age >= 60;
    const isChild = c.age < 14;
    const key = `cit_${c.appearance.skinTone}_${c.appearance.hairColor}_${c.appearance.tunicColor}_${frame}_${isAged ? 'a' : 'n'}_${isChild ? 'c' : 'g'}`;
    if (!this.textures.exists(key)) {
      if (this.citizenTextureKeys.size > MAX_CACHE_CITIZEN_PALETTES * 4) {
        // Re-use closest fallback if cache explodes
        const fallback = Array.from(this.citizenTextureKeys)[0];
        if (fallback) return fallback;
      }
      const canvas = drawCitizenFrameCanvas(
        c.appearance.skinTone,
        c.appearance.hairColor,
        c.appearance.tunicColor,
        frame,
        isAged,
        isChild
      );
      this.textures.addCanvas(key, canvas);
      this.citizenTextureKeys.add(key);
    }
    return key;
  }

  private drawBordersAndGrid(): void {
    if (!this.world || !this.borderGraphics) return;
    const g = this.borderGraphics;
    g.clear();

    if (this.settings.showGrid) {
      g.lineStyle(1, 0xffffff, 0.08);
      for (let x = 0; x <= this.world.width; x++) {
        g.lineBetween(x * TILE_PX, 0, x * TILE_PX, this.world.height * TILE_PX);
      }
      for (let y = 0; y <= this.world.height; y++) {
        g.lineBetween(0, y * TILE_PX, this.world.width * TILE_PX, y * TILE_PX);
      }
    }

    if (!this.settings.showBorders) return;

    const civColors = new Map<string, number>();
    for (const civ of this.world.civilizations) {
      civColors.set(civ.id, Phaser.Display.Color.HexStringToColor(civ.color).color);
    }

    for (let y = 0; y < this.world.height; y++) {
      for (let x = 0; x < this.world.width; x++) {
        const tile = this.world.tiles[y * this.world.width + x];
        if (!tile.ownerCivId) continue;
        const col = civColors.get(tile.ownerCivId) ?? 0xe09f3e;

        // Subtle tinted territory wash
        g.fillStyle(col, 0.14);
        g.fillRect(x * TILE_PX, y * TILE_PX, TILE_PX, TILE_PX);

        // Crisp border strokes where owner changes
        g.lineStyle(1.5, col, 0.78);
        const top = getTileAt(this.world, x, y - 1);
        const bottom = getTileAt(this.world, x, y + 1);
        const left = getTileAt(this.world, x - 1, y);
        const right = getTileAt(this.world, x + 1, y);
        if (!top || top.ownerCivId !== tile.ownerCivId) {
          g.lineBetween(x * TILE_PX, y * TILE_PX, (x + 1) * TILE_PX, y * TILE_PX);
        }
        if (!bottom || bottom.ownerCivId !== tile.ownerCivId) {
          g.lineBetween(x * TILE_PX, (y + 1) * TILE_PX, (x + 1) * TILE_PX, (y + 1) * TILE_PX);
        }
        if (!left || left.ownerCivId !== tile.ownerCivId) {
          g.lineBetween(x * TILE_PX, y * TILE_PX, x * TILE_PX, (y + 1) * TILE_PX);
        }
        if (!right || right.ownerCivId !== tile.ownerCivId) {
          g.lineBetween((x + 1) * TILE_PX, y * TILE_PX, (x + 1) * TILE_PX, (y + 1) * TILE_PX);
        }
      }
    }
  }

  private rebuildStructuresAndLabels(): void {
    if (!this.world) return;
    this.buildingSprites.forEach((s) => s.destroy());
    this.buildingSprites = [];
    this.labelTexts.forEach((t) => t.destroy());
    this.labelTexts.clear();

    const offsets = [
      [0, 0],
      [-1.3, 0.4],
      [1.3, 0.5],
      [-0.7, -1.1],
      [0.9, -1.0],
      [-1.6, -0.7],
      [1.7, -0.5],
      [0.1, 1.3],
    ];

    for (const v of this.world.villages) {
      const civ = this.world.civilizations.find((c) => c.id === v.civId);
      const centerKey = v.tier === 'Campement' ? 'bld_hut' : v.buildings.monument > 0 ? 'bld_hall' : 'bld_hall';
      const mainImg = this.add.image(v.x * TILE_PX, v.y * TILE_PX, centerKey).setOrigin(0.5, 0.85);
      mainImg.setDepth(Math.floor(v.y * TILE_PX));
      this.buildingSprites.push(mainImg);

      const extraCount = Math.min(offsets.length - 1, Math.max(1, v.buildings.huts));
      for (let i = 1; i <= extraCount; i++) {
        const [ox, oy] = offsets[i];
        const bx = (v.x + ox) * TILE_PX;
        const by = (v.y + oy) * TILE_PX;
        const key = i === 1 && v.buildings.academy > 0 ? 'bld_academy' : v.tier === 'Campement' ? 'bld_hut' : 'bld_house';
        const img = this.add.image(bx, by, key).setOrigin(0.5, 0.85);
        img.setDepth(Math.floor(by));
        this.buildingSprites.push(img);
      }

      if (this.settings.showLabels && !this.ambientMode) {
        const label = this.add
          .text(v.x * TILE_PX, v.y * TILE_PX - 20, `${civ?.bannerSymbol ?? ''} ${v.name}`, {
            fontFamily: 'Plus Jakarta Sans, sans-serif',
            fontSize: '10px',
            fontStyle: '600',
            color: '#f8f3e8',
            backgroundColor: 'rgba(11, 17, 24, 0.72)',
            padding: { x: 4, y: 2 },
          })
          .setOrigin(0.5, 1)
          .setDepth(550);
        this.labelTexts.set(v.id, label);
      }
    }
  }

  private syncDynamicEntities(): void {
    if (!this.world) return;

    // Citizens
    const aliveIds = new Set<string>();
    const walkFrame: 'walk1' | 'walk2' = Math.floor(this.animClock * 7) % 2 === 0 ? 'walk1' : 'walk2';

    for (const c of this.world.citizens) {
      if (!c.alive) continue;
      aliveIds.add(c.id);

      let frame: 'idle' | 'walk1' | 'walk2' | 'work' | 'rest' | 'celebrate' | 'fight' = 'idle';
      if (c.action === 'walk' || c.action === 'run') frame = walkFrame;
      else if (c.action === 'work' || c.action === 'build') frame = Math.floor(this.animClock * 4) % 2 === 0 ? 'work' : 'idle';
      else if (c.action === 'rest') frame = 'rest';
      else if (c.action === 'celebrate') frame = Math.floor(this.animClock * 6) % 2 === 0 ? 'celebrate' : 'idle';
      else if (c.action === 'fight') frame = Math.floor(this.animClock * 5) % 2 === 0 ? 'fight' : 'idle';

      const texKey = this.getCitizenTextureKey(c, frame);
      let sprite = this.citizenSprites.get(c.id);
      if (!sprite) {
        sprite = this.add.image(c.x * TILE_PX, c.y * TILE_PX, texKey).setOrigin(0.5, 0.85);
        this.citizenSprites.set(c.id, sprite);
      } else if (sprite.texture.key !== texKey) {
        sprite.setTexture(texKey);
      }

      sprite.setPosition(c.x * TILE_PX, c.y * TILE_PX);
      sprite.setFlipX(c.facing === 'left');
      sprite.setDepth(Math.floor(c.y * TILE_PX) + 2);
    }

    // Remove dead/pruned sprites
    for (const [id, sprite] of this.citizenSprites.entries()) {
      if (!aliveIds.has(id)) {
        sprite.destroy();
        this.citizenSprites.delete(id);
      }
    }

    // Animals
    const animalIds = new Set<string>();
    for (const a of this.world.animals) {
      animalIds.add(a.id);
      let sp = this.animalSprites.get(a.id);
      const texKey = `ani_${a.species}`;
      if (!sp) {
        sp = this.add.image(a.x * TILE_PX, a.y * TILE_PX, texKey).setOrigin(0.5, 0.85);
        this.animalSprites.set(a.id, sp);
      }
      const bob = Math.hypot(a.targetX - a.x, a.targetY - a.y) > 0.15 ? Math.sin(this.animClock * 10 + a.x) * 1.1 : 0;
      sp.setPosition(a.x * TILE_PX, a.y * TILE_PX + bob);
      sp.setFlipX(a.facing === 'left');
      sp.setDepth(Math.floor(a.y * TILE_PX) + 1);
    }
    for (const [id, sp] of this.animalSprites.entries()) {
      if (!animalIds.has(id)) {
        sp.destroy();
        this.animalSprites.delete(id);
      }
    }
  }

  private drawOverlays(dt: number): void {
    if (!this.world) return;

    // Selection & controlled highlights
    if (this.overlayGraphics) {
      const og = this.overlayGraphics;
      og.clear();

      // Highlight selected entity
      if (this.selection) {
        if (this.selection.kind === 'citizen' && this.selection.id) {
          const c = this.world.citizens.find((it) => it.id === this.selection?.id && it.alive);
          if (c) {
            const pulse = 7 + Math.sin(this.animClock * 6) * 1.5;
            og.lineStyle(1.6, c.controlledByPlayer ? 0x57cc99 : 0xf0be59, 0.95);
            og.strokeCircle(c.x * TILE_PX, c.y * TILE_PX - 3, pulse);
          }
        } else if (this.selection.kind === 'village' && this.selection.id) {
          const v = this.world.villages.find((it) => it.id === this.selection?.id);
          if (v) {
            og.lineStyle(1.8, 0xf0be59, 0.85);
            og.strokeCircle(v.x * TILE_PX, v.y * TILE_PX, v.radius * TILE_PX);
          }
        } else if (this.selection.kind === 'tile' && this.selection.x !== undefined && this.selection.y !== undefined) {
          og.lineStyle(1.5, 0xf0be59, 0.9);
          og.strokeRect(this.selection.x * TILE_PX, this.selection.y * TILE_PX, TILE_PX, TILE_PX);
        }
      }

      // Highlight leaders with subtle crown pip above head
      for (const c of this.world.citizens) {
        if (!c.alive || !c.isLeader) continue;
        og.fillStyle(0xf0be59, 0.95);
        og.fillRect(c.x * TILE_PX - 2, c.y * TILE_PX - 17, 4, 2);
      }

      // Highlight controlled citizen indicator ring even if unselected
      const possessed = this.world.citizens.find((c) => c.alive && c.controlledByPlayer);
      if (possessed) {
        og.lineStyle(2, 0x57cc99, 0.9);
        og.strokeCircle(possessed.x * TILE_PX, possessed.y * TILE_PX - 2, 9);
      }
    }

    // Soft drifting cloud shadows
    if (this.cloudGraphics) {
      const cg = this.cloudGraphics;
      cg.clear();
      if (this.settings.showClouds) {
        const mapW = this.world.width * TILE_PX;
        cg.fillStyle(0x0b1118, 0.12);
        for (const cl of this.clouds) {
          cl.x += cl.speed * dt;
          if (cl.x > mapW + cl.w) cl.x = -cl.w;
          cg.fillRoundedRect(cl.x, cl.y, cl.w, cl.h, 8);
        }
      }
    }

    // Creator brush reticle
    if (this.cursorGraphics) {
      const cur = this.cursorGraphics;
      cur.clear();
      if (!this.ambientMode && this.hoverTileX >= 0 && this.hoverTileY >= 0 && this.hoverTileX < this.world.width && this.hoverTileY < this.world.height) {
        if (this.tool.startsWith('brush_')) {
          const r = Math.max(0, this.brushSize - 1);
          cur.lineStyle(1.5, 0xf0be59, 0.9);
          cur.strokeRect(
            (this.hoverTileX - r) * TILE_PX,
            (this.hoverTileY - r) * TILE_PX,
            (r * 2 + 1) * TILE_PX,
            (r * 2 + 1) * TILE_PX
          );
        } else if (this.tool.startsWith('spawn_')) {
          cur.lineStyle(1.5, 0x57cc99, 0.9);
          cur.strokeRect(this.hoverTileX * TILE_PX, this.hoverTileY * TILE_PX, TILE_PX, TILE_PX);
        }
      }
    }
  }

  public override update(_time: number, deltaMs: number): void {
    if (!this.world) return;
    const dt = Math.min(0.05, deltaMs / 1000);
    this.animClock += dt;

    // Gentle camera drift in ambient main menu mode
    if (this.ambientMode) {
      const mapW = this.world.width * TILE_PX;
      const mapH = this.world.height * TILE_PX;
      const ox = Math.sin(this.animClock * 0.12) * mapW * 0.08;
      const oy = Math.cos(this.animClock * 0.09) * mapH * 0.06;
      this.cameras.main.centerOn(mapW / 2 + ox, mapH / 2 + oy);
    }

    // Keyboard handling (pan camera OR move possessed citizen)
    let ctrlDx = 0;
    let ctrlDy = 0;
    const sprint = Boolean(this.keys.SHIFT?.isDown);
    if (!this.ambientMode && !this.isTypingInInput()) {
      if (this.keys.A?.isDown || this.keys.LEFT?.isDown) ctrlDx -= 1;
      if (this.keys.D?.isDown || this.keys.RIGHT?.isDown) ctrlDx += 1;
      if (this.keys.W?.isDown || this.keys.UP?.isDown) ctrlDy -= 1;
      if (this.keys.S?.isDown || this.keys.DOWN?.isDown) ctrlDy += 1;

      const possessed = this.world.citizens.find((c) => c.alive && c.controlledByPlayer);
      if (possessed) {
        if (ctrlDx !== 0 || ctrlDy !== 0) {
          this.cameras.main.centerOn(possessed.x * TILE_PX, possessed.y * TILE_PX);
        }
      } else if (ctrlDx !== 0 || ctrlDy !== 0) {
        const panSpeed = (260 / this.cameras.main.zoom) * dt;
        this.cameras.main.scrollX += ctrlDx * panSpeed;
        this.cameras.main.scrollY += ctrlDy * panSpeed;
      }
    }

    const { yearChanged, newMilestones } = stepWorldSimulation(
      this.world,
      dt,
      this.ambientMode ? 0.6 : this.speedMultiplier,
      { dx: ctrlDx, dy: ctrlDy, sprint }
    );

    if (yearChanged) {
      this.borderDirty = true;
      this.structuresDirty = true;
    }

    if (newMilestones.length > 0 && !this.ambientMode) {
      soundFx.milestone();
      for (const m of newMilestones) {
        this.callbacks.onMilestone(m.title, m.summary);
      }
    }

    if (this.borderDirty) {
      this.drawBordersAndGrid();
      this.borderDirty = false;
    }
    if (this.structuresDirty) {
      this.rebuildStructuresAndLabels();
      this.structuresDirty = false;
    }

    this.syncDynamicEntities();
    this.drawOverlays(dt);

    // Occasional subtle shimmer refresh
    this.waterFlashAccum += dt;
    if (this.waterFlashAccum > 1.8) {
      this.waterFlashAccum = 0;
      for (const label of this.labelTexts.values()) {
        label.setVisible(this.settings.showLabels && this.cameras.main.zoom >= 0.72 && !this.ambientMode);
      }
    }

    // Throttle React HUD sync to ~3 times per second
    this.uiSyncAccum += dt;
    if (this.uiSyncAccum >= 0.35 && !this.ambientMode) {
      this.uiSyncAccum = 0;
      this.callbacks.onWorldTickUi({
        year: Math.floor(this.world.year),
        season: this.world.season,
        population: this.world.citizens.filter((c) => c.alive).length,
        villageCount: this.world.villages.length,
        civCount: this.world.civilizations.length,
        hasMilestones: this.world.milestones.length,
      });
    }
  }

  private isTypingInInput(): boolean {
    const active = document.activeElement;
    if (!active) return false;
    const tag = active.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select';
  }
}
