import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ColliderBox } from './SampleBlockBuilder';
import { createArchitecturalTextures, ArchitecturalTextures } from './ProceduralTextures';
import { createFacadeInteriorMaterial } from './FacadeInteriorShader';

export interface OsmLandmarkAnchor {
  id: string;
  name: string;
  x: number;
  z: number;
}

export interface OsmTileIndex {
  meta: {
    center: { lat: number; lon: number; label: string };
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    tileSize: number;
    totalTiles: number;
    totalBuildings: number;
    totalRoads: number;
    totalWater: number;
  };
  landmarks: OsmLandmarkAnchor[];
  tiles: string[];
}

interface RawTileData {
  tx: number;
  tz: number;
  b: [number, number, [number, number][]][];
  r: [number, number, [number, number][]][];
  w: [number, [number, number][]][];
}

interface LoadedTile {
  key: string;
  group: THREE.Group;
  colliders: ColliderBox[];
  roads: [number, [number, number][]][];
}

function normalizeGeoForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') {
      g.deleteAttribute(name);
    }
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  return g;
}

/**
 * 按真实世界米制尺度重算建筑外立面 UV（1 UV = bayW 米宽 × floorH 米层高），
 * 确保任意尺寸与旋转角的高楼、骑楼窗户比例 100% 规整，完美驱动 3D 假室内视差着色器
 */
function applyWorldMetricFacadeUVs(
  geo: THREE.BufferGeometry,
  baseY: number,
  bayW = 2.4,
  floorH = 3.8
): THREE.BufferGeometry {
  const g = normalizeGeoForMerge(geo);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const norm = g.attributes.normal as THREE.BufferAttribute;
  const uvArr = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i);
    const wy = pos.getY(i);
    const wz = pos.getZ(i);
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);

    if (Math.abs(ny) > 0.72) {
      uvArr[i * 2] = wx / bayW;
      uvArr[i * 2 + 1] = wz / bayW;
    } else {
      const hLen = Math.hypot(nx, nz) || 1.0;
      const tx = -nz / hLen;
      const tz = nx / hLen;
      uvArr[i * 2] = (wx * tx + wz * tz) / bayW;
      uvArr[i * 2 + 1] = Math.max(0, wy - baseY) / floorH;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  return g;
}

function safeMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  const norm = geos.map((g) => normalizeGeoForMerge(g));
  const merged = mergeGeometries(norm, false);
  for (const n of norm) n.dispose();
  return merged;
}

function makeWorldTex(tex: THREE.CanvasTexture, repeatX = 0.2, repeatY = 0.2): THREE.CanvasTexture {
  const c = tex.clone();
  c.needsUpdate = true;
  c.repeat.set(repeatX, repeatY);
  return c;
}

/**
 * 自然分叉树干与一级侧枝几何体（替换单根直棍）
 */
function createBranchingTrunkGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const main = new THREE.CylinderGeometry(0.15, 0.25, 2.4, 8);
  main.translate(0, 1.2, 0);
  parts.push(main);

  const branches: [number, number, number, number, number][] = [
    [0.42, 2.75, 0.20, -0.45, 0.18],
    [-0.40, 2.80, 0.22, 0.42, 0.22],
    [0.15, 2.72, -0.42, 0.15, -0.45],
    [-0.22, 2.85, -0.35, -0.25, -0.38],
  ];
  for (const [x, y, z, rz, rx] of branches) {
    const b = new THREE.CylinderGeometry(0.06, 0.12, 1.35, 6);
    b.rotateZ(rz);
    b.rotateX(rx);
    b.translate(x, y, z);
    parts.push(b);
  }
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return merged;
}

/**
 * 多角度交叉镂空叶片簇树冠几何体（配合 foliageLeafMap alphaTest 呈现真实枝叶剪影）
 */
function createLeafyCardCanopyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const centers: [number, number, number, number][] = [
    [0.0, 0.45, 0.0, 2.2],
    [-0.95, 0.05, 0.55, 1.85],
    [0.95, 0.10, -0.48, 1.9],
    [0.32, 0.0, 0.98, 1.8],
    [-0.38, 0.12, -0.92, 1.8],
    [-0.45, 0.85, 0.28, 1.75],
    [0.52, 0.78, -0.25, 1.75],
  ];
  let idx = 0;
  for (const [cx, cy, cz, sz] of centers) {
    for (let k = 0; k < 3; k++) {
      const card = new THREE.PlaneGeometry(sz, sz);
      card.rotateY((idx * 1.15 + k * 1.05) % (Math.PI * 2));
      card.rotateX(0.35 + (k % 2) * 0.55);
      card.translate(cx, cy, cz);
      parts.push(card);
      idx++;
    }
  }
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return merged;
}

function createModernPoleGeo(): THREE.BufferGeometry {
  const shaft = new THREE.CylinderGeometry(0.09, 0.14, 6.6, 8);
  shaft.translate(0, 3.3, 0);
  const arm = new THREE.BoxGeometry(1.7, 0.1, 0.12);
  arm.rotateZ(0.18);
  arm.translate(0.76, 6.55, 0);
  const merged = mergeGeometries([shaft, arm], false)!;
  shaft.dispose();
  arm.dispose();
  return merged;
}

/**
 * 1:1 真实泉州 14km×10km OSM 地理瓦片世界（引擎级升级版）：
 * - 全城现代高楼接入 3D 假室内视差着色器 + 真实米制等比 UV + 多体块退台、转角立柱肋条、镂空框架塔冠与一层通透商铺
 * - 古城街区生成带花岗岩立柱廊道、二楼跨街挑楼与闽南双坡瓦顶的立体骑楼（零裸圆柱、零光秃方柱）
 * - 雨后微湿反光国标道路、分枝镂空叶片行道树阵与挑臂现代路灯
 */
export class OsmTileWorld {
  public readonly group = new THREE.Group();
  public index: OsmTileIndex | null = null;
  public readonly activeColliders: ColliderBox[] = [];

  private validKeys = new Set<string>();
  private loadedTiles = new Map<string, LoadedTile>();
  private loadingKeys = new Set<string>();
  private lastCenterTile = '';
  private exclusionZones: { x: number; z: number; r: number }[] = [];
  private exclusionRects: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  private getElevation: (x: number, z: number) => number;
  private isWaterFn: (x: number, z: number) => boolean = () => false;
  private isWaterOrParkFn: (x: number, z: number) => boolean = () => false;

  private buildingMats: THREE.Material[];
  private roofMat: THREE.MeshStandardMaterial;
  private modernFrameMat: THREE.MeshStandardMaterial;
  private roadMats: THREE.MeshStandardMaterial[];
  private sidewalkMat: THREE.MeshStandardMaterial;
  private yellowLineMat: THREE.MeshStandardMaterial;
  private whiteLineMat: THREE.MeshStandardMaterial;
  private waterMat: THREE.MeshStandardMaterial;
  private poleMat: THREE.MeshStandardMaterial;
  private lampHeadMat: THREE.MeshStandardMaterial;
  private trunkMat: THREE.MeshStandardMaterial;
  private foliageMat: THREE.MeshStandardMaterial;
  private clonedTextures: THREE.CanvasTexture[] = [];

  private poleGeo: THREE.BufferGeometry;
  private lampGeo = new THREE.BoxGeometry(0.55, 0.12, 0.24);
  private trunkGeo: THREE.BufferGeometry;
  private foliageGeo: THREE.BufferGeometry;

  constructor(textures?: ArchitecturalTextures, getElevation?: (x: number, z: number) => number) {
    this.group.name = 'OsmTileWorld';
    this.getElevation = getElevation ?? (() => 0);
    const tex = textures ?? createArchitecturalTextures();

    this.poleGeo = createModernPoleGeo();
    this.trunkGeo = createBranchingTrunkGeo();
    this.foliageGeo = createLeafyCardCanopyGeo();

    const brickMap = makeWorldTex(tex.redBrickMap, 0.85, 0.85);
    const brickBump = makeWorldTex(tex.redBrickBump, 0.85, 0.85);
    const facadeDay = makeWorldTex(tex.facadeDayMap, 0.95, 0.95);
    const facadeNight = makeWorldTex(tex.facadeNightEmissive, 0.95, 0.95);
    const roofTex = makeWorldTex(tex.greyTileMap, 0.45, 0.45);
    const asphaltTex = makeWorldTex(tex.asphaltRoadMap, 0.25, 0.25);
    const wetRough = makeWorldTex(tex.wetRoadRoughnessMap, 0.18, 0.18);
    const stoneTex = makeWorldTex(tex.stoneRoadMap, 0.28, 0.28);
    const swTex = makeWorldTex(tex.sidewalkTileMap, 0.35, 0.35);

    this.clonedTextures.push(
      brickMap,
      brickBump,
      facadeDay,
      facadeNight,
      roofTex,
      asphaltTex,
      wetRough,
      stoneTex,
      swTex
    );

    // 3=全城现代高楼直接采用深钢青蓝 3D 假室内视差 + 一楼自动通透商铺门厅着色器！
    const cityGlassFacade = createFacadeInteriorMaterial({
      tintHex: 0x265d86,
      enableGroundShop: true,
      envMapIntensity: 1.35,
    });

    this.buildingMats = [
      new THREE.MeshStandardMaterial({
        map: brickMap,
        bumpMap: brickBump,
        bumpScale: 0.22,
        emissiveMap: facadeNight,
        emissive: new THREE.Color(0xffd28a),
        emissiveIntensity: 0.42,
        roughness: 0.72,
      }),
      new THREE.MeshStandardMaterial({
        map: facadeDay,
        emissiveMap: facadeNight,
        emissive: new THREE.Color(0xffe0a6),
        emissiveIntensity: 0.62,
        roughness: 0.65,
      }),
      new THREE.MeshStandardMaterial({
        map: brickMap,
        color: 0xb91c1c,
        emissiveMap: facadeNight,
        emissive: new THREE.Color(0xffb347),
        emissiveIntensity: 0.52,
        roughness: 0.7,
      }),
      cityGlassFacade.material,
    ];

    this.roofMat = new THREE.MeshStandardMaterial({
      map: roofTex,
      color: 0x4b5563,
      roughness: 0.72,
      metalness: 0.15,
    });

    // 现代高楼外框架铝立柱、层间腰梁与镂空塔冠金属材质 + 古城花岗岩骑楼立柱复用
    this.modernFrameMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.32,
      metalness: 0.75,
    });

    this.roadMats = [
      new THREE.MeshStandardMaterial({
        map: asphaltTex,
        roughnessMap: wetRough,
        color: 0x1e252f,
        roughness: 0.19,
        metalness: 0.22,
        envMapIntensity: 1.6,
      }),
      new THREE.MeshStandardMaterial({
        map: asphaltTex,
        roughnessMap: wetRough,
        color: 0x252e3a,
        roughness: 0.24,
        metalness: 0.18,
        envMapIntensity: 1.4,
      }),
      new THREE.MeshStandardMaterial({
        map: asphaltTex,
        color: 0x313c4a,
        roughness: 0.42,
        metalness: 0.08,
      }),
      new THREE.MeshStandardMaterial({ map: stoneTex, color: 0x6b635b, roughness: 0.85 }),
    ];

    this.sidewalkMat = new THREE.MeshStandardMaterial({
      map: swTex,
      color: 0x94a3b8,
      roughness: 0.6,
    });

    this.yellowLineMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.25,
      roughness: 0.38,
    });

    this.whiteLineMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.38,
    });

    this.waterMat = new THREE.MeshStandardMaterial({
      color: 0x0c4a6e,
      roughness: 0.1,
      metalness: 0.84,
    });

    this.poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.82, roughness: 0.24 });
    this.lampHeadMat = new THREE.MeshStandardMaterial({
      color: 0xfff7ed,
      emissive: 0xffedd5,
      emissiveIntensity: 1.8,
    });
    this.trunkMat = new THREE.MeshStandardMaterial({ color: 0x4e3629, roughness: 0.88 });
    this.foliageMat = new THREE.MeshStandardMaterial({
      map: tex.foliageLeafMap,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.72,
    });
  }

  public setRoadWetness(weather: 'clear' | 'drizzle' | 'rain') {
    if (weather === 'clear') {
      this.roadMats[0].roughness = 0.56;
      this.roadMats[0].envMapIntensity = 0.65;
      this.roadMats[1].roughness = 0.62;
      this.roadMats[1].envMapIntensity = 0.55;
    } else if (weather === 'drizzle') {
      this.roadMats[0].roughness = 0.19;
      this.roadMats[0].envMapIntensity = 1.6;
      this.roadMats[1].roughness = 0.24;
      this.roadMats[1].envMapIntensity = 1.4;
    } else {
      this.roadMats[0].roughness = 0.09;
      this.roadMats[0].envMapIntensity = 2.05;
      this.roadMats[1].roughness = 0.13;
      this.roadMats[1].envMapIntensity = 1.85;
    }
  }

  public setTimeOfDay(time: 'day' | 'sunset' | 'night') {
    const m0 = this.buildingMats[0] as THREE.MeshStandardMaterial;
    const m1 = this.buildingMats[1] as THREE.MeshStandardMaterial;
    const m2 = this.buildingMats[2] as THREE.MeshStandardMaterial;
    if (time === 'day') {
      m0.emissiveIntensity = 0.03;
      m1.emissiveIntensity = 0.05;
      m2.emissiveIntensity = 0.03;
      this.lampHeadMat.emissiveIntensity = 0.15;
    } else if (time === 'sunset') {
      m0.emissiveIntensity = 0.35;
      m1.emissiveIntensity = 0.55;
      m2.emissiveIntensity = 0.45;
      this.lampHeadMat.emissiveIntensity = 1.6;
    } else {
      m0.emissiveIntensity = 0.85;
      m1.emissiveIntensity = 1.05;
      m2.emissiveIntensity = 0.9;
      this.lampHeadMat.emissiveIntensity = 2.4;
    }
  }

  public setExclusionZones(
    zones: { x: number; z: number; r: number }[],
    rects: { minX: number; maxX: number; minZ: number; maxZ: number }[] = []
  ) {
    this.exclusionZones = zones;
    this.exclusionRects = rects;
  }

  public setWaterQueries(
    isWater: (x: number, z: number) => boolean,
    isWaterOrPark: (x: number, z: number) => boolean
  ) {
    this.isWaterFn = isWater;
    this.isWaterOrParkFn = isWaterOrPark;
  }

  public getLoadedRoads(): [number, [number, number][]][] {
    const out: [number, [number, number][]][] = [];
    for (const tile of this.loadedTiles.values()) {
      for (const r of tile.roads) out.push(r);
    }
    return out;
  }

  public async init(): Promise<OsmTileIndex | null> {
    try {
      const res = await fetch('/data/tiles/index.json');
      if (!res.ok) return null;
      const idx = (await res.json()) as OsmTileIndex;
      this.index = idx;
      this.validKeys = new Set(idx.tiles);
      return idx;
    } catch {
      return null;
    }
  }

  public updateAround(worldX: number, worldZ: number, radiusTiles = 2) {
    if (!this.index) return;
    const ts = this.index.meta.tileSize;
    const cx = Math.floor(worldX / ts);
    const cz = Math.floor(worldZ / ts);
    const centerKey = `${cx}_${cz}`;
    if (centerKey === this.lastCenterTile) return;
    this.lastCenterTile = centerKey;

    const needed = new Set<string>();
    for (let dz = -radiusTiles; dz <= radiusTiles; dz++) {
      for (let dx = -radiusTiles; dx <= radiusTiles; dx++) {
        const k = `${cx + dx}_${cz + dz}`;
        if (this.validKeys.has(k)) {
          needed.add(k);
        }
      }
    }

    let changed = false;
    for (const [k, tile] of this.loadedTiles.entries()) {
      if (!needed.has(k)) {
        this.group.remove(tile.group);
        tile.group.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh && mesh.geometry && !this.isSharedGeo(mesh.geometry)) {
            mesh.geometry.dispose();
          }
        });
        this.loadedTiles.delete(k);
        changed = true;
      }
    }
    if (changed) {
      this.rebuildActiveColliders();
    }

    for (const k of needed) {
      if (!this.loadedTiles.has(k) && !this.loadingKeys.has(k)) {
        void this.loadTile(k);
      }
    }
  }

  private isSharedGeo(geo: THREE.BufferGeometry): boolean {
    return geo === this.poleGeo || geo === this.lampGeo || geo === this.trunkGeo || geo === this.foliageGeo;
  }

  private async loadTile(key: string) {
    this.loadingKeys.add(key);
    try {
      const res = await fetch(`/data/tiles/t_${key}.json`);
      if (!res.ok) return;
      const raw = (await res.json()) as RawTileData;
      const tile = this.buildTileMesh(key, raw);
      this.loadedTiles.set(key, tile);
      this.group.add(tile.group);
      this.rebuildActiveColliders();
    } catch {
      // 忽略单瓦片异常
    } finally {
      this.loadingKeys.delete(key);
    }
  }

  private rebuildActiveColliders() {
    this.activeColliders.length = 0;
    for (const tile of this.loadedTiles.values()) {
      for (const c of tile.colliders) {
        this.activeColliders.push(c);
      }
    }
  }

  private isExcluded(x: number, z: number): boolean {
    for (const rc of this.exclusionRects) {
      if (x >= rc.minX && x <= rc.maxX && z >= rc.minZ && z <= rc.maxZ) return true;
    }
    for (const zItem of this.exclusionZones) {
      const dx = x - zItem.x;
      const dz = z - zItem.z;
      if (dx * dx + dz * dz < zItem.r * zItem.r) return true;
    }
    return false;
  }

  /**
   * 构造带立体退台、转角铝肋立柱、层间腰线与屋顶镂空框架塔冠的现代玻璃幕墙大厦（彻底告别光秃方柱）
   */
  private pushDetailedModernTower(
    bx: number,
    by: number,
    bz: number,
    bw: number,
    bd: number,
    bh: number,
    yaw: number,
    hash: number,
    glassBucket: THREE.BufferGeometry[],
    frameBucket: THREE.BufferGeometry[],
    roofBucket: THREE.BufferGeometry[]
  ) {
    const placePart = (w: number, h: number, d: number, ox: number, oy: number, oz: number) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(ox, oy, oz);
      g.rotateY(yaw);
      g.translate(bx, by, bz);
      return g;
    };

    // 1. 二层挑高宽裙楼 + 迎宾门头挑檐
    const podH = 7.6;
    glassBucket.push(applyWorldMetricFacadeUVs(placePart(bw + 3.2, podH, bd + 2.6, 0, podH * 0.5, 0), by));
    frameBucket.push(placePart(bw + 3.8, 0.45, bd + 3.2, 0, podH, 0));

    // 2. 主塔身 + 四角与中轴立体铝合金竖向明框立挺
    const mainH = Math.max(15.2, bh - podH);
    glassBucket.push(applyWorldMetricFacadeUVs(placePart(bw, mainH, bd, 0, podH + mainH * 0.5, 0), by));

    for (const sx of [-1, 0, 1]) {
      for (const sz of [-1, 1]) {
        if (sx === 0 && hash % 2 === 0) continue;
        frameBucket.push(
          placePart(0.42, mainH + 3.2, 0.42, sx * (bw * 0.49), podH + (mainH + 3.2) * 0.5, sz * (bd * 0.49))
        );
      }
    }

    // 中腰避难层立体金属环框
    if (mainH > 26) {
      frameBucket.push(placePart(bw + 0.55, 0.85, bd + 0.55, 0, podH + mainH * 0.55, 0));
    }

    // 3. 错位咬合副体块或高区退台塔冠 + 镂空门式铝合金顶框 + 屋顶核心机房
    const topW = bw * 0.72;
    const topD = bd * 0.72;
    const topH = 9.5 + (hash % 4) * 3.8;
    const offX = ((hash % 3) - 1) * (bw * 0.1);
    const topBase = podH + mainH;

    glassBucket.push(
      applyWorldMetricFacadeUVs(placePart(topW, topH, topD, offX, topBase + topH * 0.5, 0), by)
    );
    // 屋顶镂空门式冠顶横梁与立柱
    const crownTop = topBase + topH + 3.0;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        frameBucket.push(
          placePart(0.45, 3.0, 0.45, offX + sx * topW * 0.48, topBase + topH + 1.5, sz * topD * 0.48)
        );
      }
    }
    frameBucket.push(placePart(topW + 0.6, 0.45, topD + 0.6, offX, crownTop, 0));
    roofBucket.push(placePart(topW * 0.52, 2.4, topD * 0.52, offX, topBase + topH + 1.2, 0));
  }

  /**
   * 构造带底层花岗岩柱廊、二三层跨街挑楼与闽南双坡灰瓦燕尾脊的古城立体骑楼
   */
  private pushDetailedMinnanQilou(
    bx: number,
    by: number,
    bz: number,
    bw: number,
    bd: number,
    bh: number,
    yaw: number,
    wallBucket: THREE.BufferGeometry[],
    pillarBucket: THREE.BufferGeometry[],
    roofBucket: THREE.BufferGeometry[]
  ) {
    const placePart = (w: number, h: number, d: number, ox: number, oy: number, oz: number) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(ox, oy, oz);
      g.rotateY(yaw);
      g.translate(bx, by, bz);
      return g;
    };

    // 一层内退骑楼店面 (高 3.8m，正面内收 2.2m 留出步行骑楼柱廊)
    const groundH = 3.8;
    wallBucket.push(
      applyWorldMetricFacadeUVs(placePart(bw - 0.4, groundH, bd - 2.2, 0, groundH * 0.5, 1.1), by, 3.2, 3.8)
    );

    // 沿街 4 根花岗岩骑楼方柱
    for (let c = 0; c < 4; c++) {
      const px = -bw * 0.46 + (c / 3) * (bw * 0.92);
      pillarBucket.push(placePart(0.48, groundH, 0.48, px, groundH * 0.5, -bd * 0.46));
    }

    // 二三层外挑骑楼主体 + 阳台腰线
    const upperH = Math.max(4.5, bh - groundH);
    wallBucket.push(
      applyWorldMetricFacadeUVs(placePart(bw, upperH, bd, 0, groundH + upperH * 0.5, 0), by, 3.2, 3.6)
    );
    pillarBucket.push(placePart(bw + 0.5, 0.32, bd + 0.5, 0, groundH, 0));

    // 闽南双坡硬山灰瓦屋顶 + 微微翘起的屋脊梁
    const slopeAngle = 0.34;
    const halfD = bd * 0.55;
    for (const side of [-1, 1]) {
      const slope = new THREE.BoxGeometry(bw + 1.1, 0.28, halfD);
      slope.rotateX(side * slopeAngle);
      slope.translate(0, bh + 0.65, side * (bd * 0.24));
      slope.rotateY(yaw);
      slope.translate(bx, by, bz);
      roofBucket.push(slope);
    }
    pillarBucket.push(placePart(bw + 1.4, 0.34, 0.36, 0, bh + 1.22, 0));
  }

  private buildTileMesh(key: string, raw: RawTileData): LoadedTile {
    const tileGroup = new THREE.Group();
    tileGroup.name = `OsmTile_${key}`;
    const colliders: ColliderBox[] = [];

    const buildingGeos: THREE.BufferGeometry[][] = [[], [], [], []];
    const roofGeos: THREE.BufferGeometry[] = [];
    const frameGeos: THREE.BufferGeometry[] = [];

    const roadSegs: { x1: number; z1: number; x2: number; z2: number; halfW: number }[] = [];
    for (const [, width, pts] of raw.r) {
      for (let i = 0; i < pts.length - 1; i++) {
        roadSegs.push({
          x1: pts[i][0],
          z1: pts[i][1],
          x2: pts[i + 1][0],
          z2: pts[i + 1][1],
          halfW: width * 0.5 + 4.5,
        });
      }
    }

    const hitsAnyRoad = (px: number, pz: number, radius: number): boolean => {
      for (const s of roadSegs) {
        const vx = s.x2 - s.x1;
        const vz = s.z2 - s.z1;
        const l2 = vx * vx + vz * vz;
        const t = l2 > 0.01 ? Math.max(0, Math.min(1, ((px - s.x1) * vx + (pz - s.z1) * vz) / l2)) : 0;
        const cx = s.x1 + vx * t;
        const cz = s.z1 + vz * t;
        if (Math.hypot(px - cx, pz - cz) < s.halfW + radius) return true;
      }
      return false;
    };

    // 1. 真实 OSM 建筑轮廓（赋予真实米制等比 UV + 高楼退台女儿墙机房冠顶）
    for (const [kind, height, pts] of raw.b) {
      if (pts.length < 3) continue;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const [px, pz] of pts) {
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (pz < minZ) minZ = pz;
        if (pz > maxZ) maxZ = pz;
      }
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      if (this.isExcluded(cx, cz)) continue;
      if (
        this.isWaterFn(cx, cz) ||
        this.isWaterFn(minX, minZ) ||
        this.isWaterFn(maxX, maxZ)
      ) {
        continue;
      }

      const baseY = this.getElevation(cx, cz);
      if (baseY < -0.25) continue;
      // 清源山国家风景名胜区核心山体 (z < -1700, x ∈ [-600, 2200]) 严禁出现突兀高楼，保持纯粹苍翠山脉天际线
      const inQingyuanCore = cz < -1700 && cx > -600 && cx < 2200;
      if (inQingyuanCore && (cz < -1735 || baseY > 19)) continue;

      const inHeritageZone =
        (cx > -1650 && cx < 1150 && cz > -1200 && cz < 1980) ||
        inQingyuanCore ||
        Math.hypot(cx - 7330, cz - 2215) < 920 ||
        Math.hypot(cx - 8814, cz + 4275) < 1600;
      const h = inQingyuanCore
        ? Math.min(9.5, Math.max(6.5, height))
        : inHeritageZone
        ? Math.min(18, Math.max(7.6, height))
        : Math.max(15.2, height);
      // 鲤城古城、清源山麓、蟳埔渔村与洛阳古桥周边保留闽南红砖/骑楼风貌，丰泽/东海现代城区采用 3D 假室内玻璃幕墙
      const effectiveKind = inHeritageZone ? (kind === 3 ? (height > 14 ? 1 : 0) : kind) : 3;

      const shape = new THREE.Shape();
      shape.moveTo(pts[0][0], -pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        shape.lineTo(pts[i][0], -pts[i][1]);
      }
      shape.closePath();

      const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, steps: 1 });
      bodyGeo.rotateX(-Math.PI / 2);
      if (baseY > 0.01) bodyGeo.translate(0, baseY, 0);

      const bayW = effectiveKind === 3 ? 2.4 : 3.2;
      const floorH = effectiveKind === 3 ? 3.8 : 3.6;
      buildingGeos[effectiveKind % 4].push(applyWorldMetricFacadeUVs(bodyGeo, baseY, bayW, floorH));

      // 屋顶挑檐女儿墙框 + 高层建筑自动生成退台顶冠与设备层（告别光秃平顶）
      const roofGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.9,
        bevelEnabled: true,
        bevelThickness: 0.32,
        bevelSize: 0.35,
        bevelSegments: 1,
        steps: 1,
      });
      roofGeo.rotateX(-Math.PI / 2);
      roofGeo.translate(0, baseY + h, 0);
      if (effectiveKind === 3) {
        frameGeos.push(roofGeo);
        const spanW = Math.max(6, (maxX - minX) * 0.58);
        const spanD = Math.max(6, (maxZ - minZ) * 0.58);
        if (h >= 20 && spanW < 65 && spanD < 65) {
          const crownH = Math.min(14, h * 0.24);
          const crown = new THREE.BoxGeometry(spanW, crownH, spanD);
          crown.translate(cx, baseY + h + crownH * 0.5, cz);
          buildingGeos[3].push(applyWorldMetricFacadeUVs(crown, baseY, 2.4, 3.8));
          const cap = new THREE.BoxGeometry(spanW + 0.6, 0.5, spanD + 0.6);
          cap.translate(cx, baseY + h + crownH + 0.25, cz);
          frameGeos.push(cap);
        }
      } else {
        roofGeos.push(roofGeo);
      }

      colliders.push({ minX, maxX, minZ, maxZ });
    }

    // 2. 道路、标线、分枝叶片行道树与沿街立体高楼/骑楼自动补全
    const roadGeos: THREE.BufferGeometry[][] = [[], [], [], []];
    const sidewalkGeos: THREE.BufferGeometry[] = [];
    const yellowGeos: THREE.BufferGeometry[] = [];
    const whiteGeos: THREE.BufferGeometry[] = [];
    const lampTransforms: { x: number; y: number; z: number; rotY: number }[] = [];
    const treeTransforms: { x: number; y: number; z: number; scale: number }[] = [];

    // 自动识别当前瓦片内主次干道 (lvl <= 1) 的真实交叉路口，铺设国标斑马线与停止线
    interface MajorNodeArm {
      ux: number;
      uz: number;
      width: number;
    }
    const nodeBuckets = new Map<string, { x: number; z: number; arms: MajorNodeArm[] }>();
    for (const [lvl, , pts] of raw.r) {
      if (lvl > 1 || pts.length < 2) continue;
      const w = lvl === 0 ? 18 : 13;
      for (let i = 0; i < pts.length; i++) {
        const [px, pz] = pts[i];
        const keyGrid = `${Math.round(px / 5)}_${Math.round(pz / 5)}`;
        let bucket = nodeBuckets.get(keyGrid);
        if (!bucket) {
          bucket = { x: px, z: pz, arms: [] };
          nodeBuckets.set(keyGrid, bucket);
        }
        const neighbors: [number, number][] = [];
        if (i > 0) neighbors.push(pts[i - 1]);
        if (i < pts.length - 1) neighbors.push(pts[i + 1]);
        for (const [nxp, nzp] of neighbors) {
          const d = Math.hypot(nxp - px, nzp - pz);
          if (d > 2.5) {
            bucket.arms.push({ ux: (nxp - px) / d, uz: (nzp - pz) / d, width: w });
          }
        }
      }
    }

    const placedJunctions: { x: number; z: number }[] = [];
    for (const b of nodeBuckets.values()) {
      if (b.arms.length < 3 || this.isExcluded(b.x, b.z)) continue;
      // 判定是否存在两条夹角明显的交汇道路 (|sin(theta)| > 0.48)
      let isRealCross = false;
      for (let a = 0; a < b.arms.length && !isRealCross; a++) {
        for (let c = a + 1; c < b.arms.length; c++) {
          const crossVal = Math.abs(b.arms[a].ux * b.arms[c].uz - b.arms[a].uz * b.arms[c].ux);
          if (crossVal > 0.48) {
            isRealCross = true;
            break;
          }
        }
      }
      if (!isRealCross) continue;
      if (placedJunctions.some((j) => Math.hypot(j.x - b.x, j.z - b.z) < 32)) continue;
      placedJunctions.push({ x: b.x, z: b.z });

      const jy = this.getElevation(b.x, b.z) + 0.255;
      // 对去重后的各方向分支铺设斑马线与停止线
      const usedDirs: MajorNodeArm[] = [];
      for (const arm of b.arms) {
        if (usedDirs.some((u) => u.ux * arm.ux + u.uz * arm.uz > 0.82)) continue;
        usedDirs.push(arm);
        const distCross = 10.5;
        const cx = b.x + arm.ux * distCross;
        const cz = b.z + arm.uz * distCross;
        const armYaw = Math.atan2(arm.ux, arm.uz);
        const halfRoad = arm.width * 0.5 - 1.0;

        for (let lat = -halfRoad; lat <= halfRoad; lat += 1.08) {
          const stripe = new THREE.BoxGeometry(0.45, 0.025, 2.8);
          stripe.translate(lat, 0, 0);
          stripe.rotateY(armYaw);
          stripe.translate(cx, jy, cz);
          whiteGeos.push(stripe);
        }

        const stopDist = distCross + 2.1;
        const stopBar = new THREE.BoxGeometry(arm.width * 0.45, 0.025, 0.38);
        stopBar.translate(-arm.width * 0.23, 0, 0);
        stopBar.rotateY(armYaw);
        stopBar.translate(b.x + arm.ux * stopDist, jy, b.z + arm.uz * stopDist);
        whiteGeos.push(stopBar);
      }
    }

    const hitsAnyBuilding = (px: number, pz: number, r: number): boolean => {
      for (const c of colliders) {
        if (px + r > c.minX && px - r < c.maxX && pz + r > c.minZ && pz - r < c.maxZ) return true;
      }
      return false;
    };

    const computeRoadSurfaceY = (rx: number, rz: number, lvl: number): { y: number; overWater: boolean } => {
      const rawH = this.getElevation(rx, rz);
      const inW = this.isWaterFn(rx, rz) || rawH < -0.25;
      if (lvl <= 1) {
        if (inW) return { y: 5.8, overWater: true };
        // 近岸引桥缓坡平滑衔接：当周边 28m 内临近深水航道时自动线性抬升桥头坡度
        const nearW =
          this.isWaterFn(rx + 26, rz) ||
          this.isWaterFn(rx - 26, rz) ||
          this.isWaterFn(rx, rz + 26) ||
          this.isWaterFn(rx, rz - 26);
        if (nearW && rawH < 4.5) {
          return { y: Math.max(rawH, 3.1), overWater: false };
        }
      }
      return { y: rawH, overWater: inW };
    };

    for (const [lvl, rawWidth, pts] of raw.r) {
      const width = lvl === 0 ? 18 : lvl === 1 ? 13 : rawWidth;
      const yOffset = 0.14 + (3 - Math.min(lvl, 3)) * 0.03;
      let distSincePier = 0;

      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, z1] = pts[i];
        const [x2, z2] = pts[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        if (len < 1.0) continue;

        const mx = (x1 + x2) * 0.5;
        const mz = (z1 + z2) * 0.5;
        // 精雕历史街区（钟楼十字街/西街/涂门街/天后宫/万达前广场/东海大道/三大跨海跨江大桥）跳过重叠瓦片粗糙路面
        if (
          this.isExcluded(mx, mz) ||
          (mx >= 5235 && mx <= 6490 && Math.abs(mz - 2590) < 32) ||
          Math.hypot(mx - 3110, mz - 2310) < 135 ||
          Math.hypot(mx - 8814, mz + 4275) < 110
        ) {
          continue;
        }

        const s1 = computeRoadSurfaceY(x1, z1, lvl);
        const s2 = computeRoadSurfaceY(x2, z2, lvl);
        const midWater = this.isWaterFn(mx, mz) || this.getElevation(mx, mz) < -0.25;
        const isBridgeSpan = lvl <= 1 && (s1.overWater || s2.overWater || midWater);

        // 细碎街巷/步道禁止横穿深水江面
        if (lvl >= 2 && (s1.overWater || s2.overWater || midWater)) {
          continue;
        }

        const y1 = isBridgeSpan ? Math.max(s1.y, midWater ? 5.8 : s1.y) : s1.y;
        const y2 = isBridgeSpan ? Math.max(s2.y, midWater ? 5.8 : s2.y) : s2.y;
        const my = (y1 + y2) * 0.5;
        const yaw = Math.atan2(dx, dz);
        const pitch = -Math.atan2(y2 - y1, len);

        const euler = new THREE.Euler(pitch, yaw, 0, 'YXZ');
        const mat4 = new THREE.Matrix4().makeRotationFromEuler(euler);
        mat4.setPosition(mx, my + yOffset, mz);

        const deckThick = isBridgeSpan ? 0.65 : 0.16;
        const seg = new THREE.BoxGeometry(width, deckThick, len + width * 0.42);
        if (isBridgeSpan) seg.translate(0, -0.24, 0);
        seg.applyMatrix4(mat4);
        roadGeos[lvl % 4].push(seg);

        // 跨江高架桥自动补齐两侧混凝土防撞护栏与水中双柱桥墩
        if (isBridgeSpan) {
          for (const side of [-1, 1]) {
            const rail = new THREE.BoxGeometry(0.42, 0.92, len + 0.8);
            rail.translate(side * (width * 0.5 + 0.25), 0.42, 0);
            rail.applyMatrix4(mat4);
            frameGeos.push(rail);
          }
          distSincePier += len;
          if (midWater && distSincePier >= 26) {
            distSincePier = 0;
            const pierH = my + 2.2;
            const nxP = -dz / len;
            const nzP = dx / len;
            for (const side of [-1, 1]) {
              const pier = new THREE.CylinderGeometry(0.82, 0.96, pierH, 10);
              pier.translate(
                mx + nxP * (width * 0.32) * side,
                my - pierH * 0.5 - 0.2,
                mz + nzP * (width * 0.32) * side
              );
              frameGeos.push(pier);
            }
          }
        }

        if (lvl <= 1 && len >= 10) {
          const swW = isBridgeSpan ? 1.8 : 3.2;
          for (const side of [-1, 1]) {
            const sw = new THREE.BoxGeometry(swW, 0.24, len + 1.2);
            sw.translate(side * (width * 0.5 + swW * 0.5), 0.05, 0);
            sw.applyMatrix4(mat4);
            sidewalkGeos.push(sw);
          }

          for (const off of [-0.22, 0.22]) {
            const yLine = new THREE.BoxGeometry(0.14, 0.03, len);
            yLine.translate(off, 0.095, 0);
            yLine.applyMatrix4(mat4);
            yellowGeos.push(yLine);
          }

          if (lvl === 0 && len >= 14) {
            const dashCount = Math.floor(len / 8);
            for (let d = 0; d < dashCount; d++) {
              const localZ = -len * 0.5 + d * 8 + 4;
              for (const laneX of [-width * 0.25, width * 0.25]) {
                const dash = new THREE.BoxGeometry(0.15, 0.03, 3.6);
                dash.translate(laneX, 0.095, localZ);
                dash.applyMatrix4(mat4);
                whiteGeos.push(dash);
              }
            }
          }

          const nx = -dz / len;
          const nz = dx / len;
          const treeOffset = width * 0.5 + 1.65;
          const treeCount = Math.min(20, Math.floor(len / 14));
          for (let s = 1; s <= treeCount; s++) {
            const t = s / (treeCount + 1);
            const px = x1 + dx * t;
            const pz = z1 + dz * t;
            for (const side of [-1, 1]) {
              const tx = px + nx * treeOffset * side;
              const tz = pz + nz * treeOffset * side;
              if (!this.isExcluded(tx, tz)) {
                if (isBridgeSpan) {
                  // 跨江大桥桥面只立高杆路灯，不在桥面上种树
                  if (s % 2 === 0) {
                    lampTransforms.push({
                      x: px + nx * (width * 0.5 + 0.4) * side,
                      y: my,
                      z: pz + nz * (width * 0.5 + 0.4) * side,
                      rotY: yaw + (side === 1 ? Math.PI : 0),
                    });
                  }
                } else if (!this.isWaterFn(tx, tz)) {
                  const ty = this.getElevation(tx, tz);
                  if (ty >= 0) {
                    treeTransforms.push({ x: tx, y: ty, z: tz, scale: 0.9 + ((s * 7) % 5) * 0.07 });
                    if (s % 2 === 0) {
                      lampTransforms.push({
                        x: px + nx * (width * 0.5 + 0.55) * side,
                        y: ty,
                        z: pz + nz * (width * 0.5 + 0.55) * side,
                        rotY: yaw + (side === 1 ? Math.PI : 0),
                      });
                    }
                  }
                }
              }
            }
          }

          // 自动沿街补齐立体建筑群（严禁落入水域或公园草坪，跨江桥段不补建筑！）
          if (!isBridgeSpan && len >= 32) {
            const infillStep = 36;
            const bCount = Math.min(8, Math.floor(len / infillStep));
            for (let b = 1; b <= bCount; b++) {
              const t = (b - 0.5) / bCount;
              const px = x1 + dx * t;
              const pz = z1 + dz * t;
              // 清源山风景名胜区山麓及以北禁止自动补齐沿街高楼，露出背后连绵苍翠清源山脉！
              if (pz < -1520 && px > -800 && px < 2400) continue;
              const inOld =
                (px > -1650 && px < 1150 && pz > -1200 && pz < 1980) ||
                Math.hypot(px - 7330, pz - 2215) < 920 ||
                Math.hypot(px - 8814, pz + 4275) < 1600;

              for (const side of [-1, 1]) {
                const distOut = inOld ? width * 0.5 + 11.8 : width * 0.5 + 21.0;
                const bx = px + nx * distOut * side;
                const bz = pz + nz * distOut * side;
                const by = this.getElevation(bx, bz);
                if (by > 28 || by < 0.25) continue;
                const halfFoot = inOld ? 7.8 : 13.5;
                if (this.isExcluded(bx, bz)) continue;
                if (
                  this.isWaterOrParkAtCheck(bx, bz, halfFoot) ||
                  hitsAnyRoad(bx, bz, halfFoot * 0.85) ||
                  hitsAnyBuilding(bx, bz, halfFoot)
                ) {
                  continue;
                }

                const hash = Math.abs(Math.floor(bx * 13 + bz * 29)) % 100;
                // 使建筑正立面朝向当前道路方向
                const faceRoadYaw = yaw + (side === 1 ? Math.PI / 2 : -Math.PI / 2);

                if (inOld) {
                  const bw = 13.2 + (hash % 4) * 1.6;
                  const bd = 11.5 + (hash % 3) * 1.4;
                  const bh = 10.8 + (hash % 3) * 3.6;
                  this.pushDetailedMinnanQilou(
                    bx,
                    by,
                    bz,
                    bw,
                    bd,
                    bh,
                    faceRoadYaw,
                    buildingGeos[hash % 2 === 0 ? 1 : 0],
                    frameGeos,
                    roofGeos
                  );
                } else {
                  const bw = 19.2 + (hash % 4) * 2.4;
                  const bd = 16.8 + ((hash * 3) % 4) * 2.4;
                  const bh = 34.2 + (hash % 7) * 11.4;
                  this.pushDetailedModernTower(
                    bx,
                    by,
                    bz,
                    bw,
                    bd,
                    bh,
                    faceRoadYaw,
                    hash,
                    buildingGeos[3],
                    frameGeos,
                    roofGeos
                  );
                }
                colliders.push({
                  minX: bx - halfFoot,
                  maxX: bx + halfFoot,
                  minZ: bz - halfFoot,
                  maxZ: bz + halfFoot,
                });
              }
            }
          }
        }
      }
    }

    for (let k = 0; k < buildingGeos.length; k++) {
      const merged = safeMerge(buildingGeos[k]);
      if (merged) {
        const mesh = new THREE.Mesh(merged, this.buildingMats[k]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        tileGroup.add(mesh);
      }
    }

    const mergedFrame = safeMerge(frameGeos);
    if (mergedFrame) {
      const mesh = new THREE.Mesh(mergedFrame, this.modernFrameMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      tileGroup.add(mesh);
    }

    const mergedRoof = safeMerge(roofGeos);
    if (mergedRoof) {
      const mesh = new THREE.Mesh(mergedRoof, this.roofMat);
      mesh.castShadow = true;
      tileGroup.add(mesh);
    }

    for (let k = 0; k < roadGeos.length; k++) {
      const merged = safeMerge(roadGeos[k]);
      if (merged) {
        const mesh = new THREE.Mesh(merged, this.roadMats[k]);
        mesh.receiveShadow = true;
        tileGroup.add(mesh);
      }
    }

    const mergedSw = safeMerge(sidewalkGeos);
    if (mergedSw) {
      const mesh = new THREE.Mesh(mergedSw, this.sidewalkMat);
      mesh.receiveShadow = true;
      tileGroup.add(mesh);
    }

    const mergedY = safeMerge(yellowGeos);
    if (mergedY) tileGroup.add(new THREE.Mesh(mergedY, this.yellowLineMat));

    const mergedW = safeMerge(whiteGeos);
    if (mergedW) tileGroup.add(new THREE.Mesh(mergedW, this.whiteLineMat));

    const dummy = new THREE.Object3D();
    if (lampTransforms.length > 0) {
      const poles = new THREE.InstancedMesh(this.poleGeo, this.poleMat, lampTransforms.length);
      const lamps = new THREE.InstancedMesh(this.lampGeo, this.lampHeadMat, lampTransforms.length);
      lampTransforms.forEach((pt, idx) => {
        dummy.position.set(pt.x, pt.y, pt.z);
        dummy.rotation.set(0, pt.rotY - Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poles.setMatrixAt(idx, dummy.matrix);

        const lx = pt.x + Math.cos(pt.rotY) * 1.52;
        const lz = pt.z - Math.sin(pt.rotY) * 1.52;
        dummy.position.set(lx, pt.y + 6.62, lz);
        dummy.updateMatrix();
        lamps.setMatrixAt(idx, dummy.matrix);
      });
      poles.instanceMatrix.needsUpdate = true;
      lamps.instanceMatrix.needsUpdate = true;
      tileGroup.add(poles, lamps);
    }

    if (treeTransforms.length > 0) {
      const trunks = new THREE.InstancedMesh(this.trunkGeo, this.trunkMat, treeTransforms.length);
      const canopies = new THREE.InstancedMesh(this.foliageGeo, this.foliageMat, treeTransforms.length);
      treeTransforms.forEach((pt, idx) => {
        dummy.position.set(pt.x, pt.y, pt.z);
        dummy.rotation.set(0, idx * 1.3, 0);
        dummy.scale.setScalar(pt.scale);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(pt.x, pt.y + 3.45 * pt.scale, pt.z);
        dummy.scale.setScalar(pt.scale);
        dummy.updateMatrix();
        canopies.setMatrixAt(idx, dummy.matrix);
      });
      trunks.instanceMatrix.needsUpdate = true;
      canopies.instanceMatrix.needsUpdate = true;
      canopies.castShadow = true;
      tileGroup.add(trunks, canopies);
    }

    // 3. 支流河道水系（贴合当地真实 DEM 高程，避免被埋入地下）
    const waterGeos: THREE.BufferGeometry[] = [];
    for (const [isArea, pts] of raw.w) {
      if (pts.length < 2) continue;
      if (isArea && pts.length >= 3) {
        const p0 = pts[0];
        const pN = pts[pts.length - 1];
        if (Math.hypot(p0[0] - pN[0], p0[1] - pN[1]) > 140) continue;
        const shape = new THREE.Shape();
        shape.moveTo(pts[0][0], -pts[0][1]);
        let sumH = 0;
        for (let i = 0; i < pts.length; i++) {
          if (i > 0) shape.lineTo(pts[i][0], -pts[i][1]);
          sumH += this.getElevation(pts[i][0], pts[i][1]);
        }
        shape.closePath();
        const wy = Math.max(0.24, sumH / pts.length + 0.06);
        const geo = new THREE.ShapeGeometry(shape);
        geo.rotateX(-Math.PI / 2);
        geo.translate(0, wy, 0);
        waterGeos.push(geo);
      } else {
        for (let i = 0; i < pts.length - 1; i++) {
          const [x1, z1] = pts[i];
          const [x2, z2] = pts[i + 1];
          const dx = x2 - x1;
          const dz = z2 - z1;
          const len = Math.hypot(dx, dz);
          if (len < 1) continue;
          const mx = (x1 + x2) * 0.5;
          const mz = (z1 + z2) * 0.5;
          const wy = Math.max(0.24, this.getElevation(mx, mz) + 0.05);
          const seg = new THREE.BoxGeometry(10, 0.06, len + 2.5);
          seg.rotateY(Math.atan2(dx, dz));
          seg.translate(mx, wy, mz);
          waterGeos.push(seg);
        }
      }
    }
    const mergedWater = safeMerge(waterGeos);
    if (mergedWater) {
      tileGroup.add(new THREE.Mesh(mergedWater, this.waterMat));
    }

    const compactRoads: [number, [number, number][]][] = raw.r.map(([lvl, , pts]) => [lvl, pts]);
    return { key, group: tileGroup, colliders, roads: compactRoads };
  }

  private isWaterOrParkAtCheck(bx: number, bz: number, halfFoot: number): boolean {
    return (
      this.isWaterOrParkFn(bx, bz) ||
      this.isWaterFn(bx - halfFoot, bz - halfFoot) ||
      this.isWaterFn(bx + halfFoot, bz - halfFoot) ||
      this.isWaterFn(bx - halfFoot, bz + halfFoot) ||
      this.isWaterFn(bx + halfFoot, bz + halfFoot)
    );
  }

  public dispose() {
    for (const tile of this.loadedTiles.values()) {
      tile.group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry && !this.isSharedGeo(mesh.geometry)) {
          mesh.geometry.dispose();
        }
      });
    }
    this.loadedTiles.clear();
    for (const t of this.clonedTextures) t.dispose();
    for (const m of this.buildingMats) m.dispose();
    this.roofMat.dispose();
    this.modernFrameMat.dispose();
    for (const m of this.roadMats) m.dispose();
    this.sidewalkMat.dispose();
    this.yellowLineMat.dispose();
    this.whiteLineMat.dispose();
    this.waterMat.dispose();
    this.poleMat.dispose();
    this.lampHeadMat.dispose();
    this.trunkMat.dispose();
    this.foliageMat.dispose();
    this.poleGeo.dispose();
    this.lampGeo.dispose();
    this.trunkGeo.dispose();
    this.foliageGeo.dispose();
  }
}
