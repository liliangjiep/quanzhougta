import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ArchitecturalTextures } from './ProceduralTextures';

interface DemPayload {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  step: number;
  cols: number;
  rows: number;
  heights: number[];
}

interface WaterParksPayload {
  waters: { name: string; pts: [number, number][] }[];
  parks: { name: string; pts: [number, number][] }[];
  plazas: { name: string; pts: [number, number][] }[];
}

export interface RiverChannelPoint {
  x: number;
  z: number;
  halfWidth: number;
}

/**
 * 晋江干流（笋江 -> 泉州大桥 -> 浦西万达江滨 -> 刺桐大桥 -> 晋江大桥 -> 东海入海口）真实连续航道中心线
 */
export const JINJIANG_MAIN_CHANNEL: RiverChannelPoint[] = [
  { x: -3500, z: -1650, halfWidth: 95 },
  { x: -2350, z: -180, halfWidth: 105 },
  { x: -1620, z: 1120, halfWidth: 115 },
  { x: -520, z: 2050, halfWidth: 120 },
  { x: 550, z: 2140, halfWidth: 125 },
  { x: 1480, z: 2020, halfWidth: 130 },
  { x: 2350, z: 2180, halfWidth: 130 },
  { x: 3110, z: 2310, halfWidth: 125 }, // 晋江大桥正下方江心主航道
  { x: 3850, z: 2330, halfWidth: 145 }, // 现代驱逐舰巡航锚地
  { x: 4950, z: 2820, halfWidth: 170 },
  { x: 6250, z: 2920, halfWidth: 230 }, // 汇入泉州湾跨海大桥海域
];

/**
 * 洛阳江入海口航道（承接北宋洛阳古桥 x=8814, z=-4275）
 */
export const LUOYANG_RIVER_CHANNEL: RiverChannelPoint[] = [
  { x: 7750, z: -4460, halfWidth: 58 },
  { x: 8320, z: -4350, halfWidth: 62 },
  { x: 8814, z: -4275, halfWidth: 64 }, // 洛阳古桥正下方
  { x: 9450, z: -4160, halfWidth: 78 },
  { x: 10350, z: -3980, halfWidth: 105 },
];

function distToPolylineWithWidth(
  px: number,
  pz: number,
  pts: RiverChannelPoint[]
): { dist: number; halfWidth: number } {
  let bestDist = Infinity;
  let bestW = 100;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const l2 = vx * vx + vz * vz;
    const t = l2 > 0.01 ? Math.max(0, Math.min(1, ((px - a.x) * vx + (pz - a.z) * vz) / l2)) : 0;
    const cx = a.x + vx * t;
    const cz = a.z + vz * t;
    const d = Math.hypot(px - cx, pz - cz);
    if (d < bestDist) {
      bestDist = d;
      bestW = a.halfWidth * (1 - t) + b.halfWidth * t;
    }
  }
  return { dist: bestDist, halfWidth: bestW };
}

function distToSegment(px: number, pz: number, x1: number, z1: number, x2: number, z2: number): number {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const l2 = vx * vx + vz * vz;
  const t = l2 > 0.01 ? Math.max(0, Math.min(1, ((px - x1) * vx + (pz - z1) * vz) / l2)) : 0;
  return Math.hypot(px - (x1 + vx * t), pz - (z1 + vz * t));
}

function pointInPolygon2D(px: number, pz: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const zi = pts[i][1];
    const xj = pts[j][0];
    const zj = pts[j][1];
    const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * 严格 1:1 真实地理的泉州地形山体 + 完整水系（晋江/洛阳江/泉州湾/西湖/东湖）+ 贴地公园广场渲染器
 * - 彻底解决水系/公园/广场被 DEM 高程埋地、未闭合多边形拉三角线、跨海/跨江无水面以及河道长高楼问题
 */
export class QuanzhouTerrainAndWater {
  public readonly group = new THREE.Group();
  public waterPolygons: { name: string; pts: [number, number][] }[] = [];
  private dem: DemPayload | null = null;
  private terrainMat: THREE.MeshStandardMaterial;
  private waterMat: THREE.MeshStandardMaterial;
  private parkMat: THREE.MeshStandardMaterial;
  private plazaMat: THREE.MeshStandardMaterial;
  private waterNormalMap: THREE.CanvasTexture;

  // 50m 分辨率 O(1) 水域与公园空间查询网格 (覆盖 X: -3500..10500, Z: -4500..5500 => 281 x 201)
  private readonly maskMinX = -3500;
  private readonly maskMinZ = -4500;
  private readonly maskStep = 40;
  private readonly maskCols = 352;
  private readonly maskRows = 252;
  private landMask = new Uint8Array(352 * 252); // 0=陆地, 1=水域, 2=公园绿地

  constructor(textures: ArchitecturalTextures) {
    this.group.name = 'QuanzhouTerrainAndWater';
    this.waterNormalMap = textures.waterNormalMap;

    this.terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.93,
      metalness: 0.02,
    });

    this.waterMat = new THREE.MeshStandardMaterial({
      color: 0x0e7490,
      normalMap: textures.waterNormalMap,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughness: 0.11,
      metalness: 0.8,
    });

    const grassTex = textures.grassLawnMap.clone();
    grassTex.needsUpdate = true;
    grassTex.repeat.set(0.05, 0.05);
    this.parkMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      color: 0x2d6a4f,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const stoneTex = textures.stoneRoadMap.clone();
    stoneTex.needsUpdate = true;
    stoneTex.repeat.set(0.12, 0.12);
    this.plazaMat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: 0x9ca3af,
      roughness: 0.84,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  }

  public async init(): Promise<void> {
    const [demRes, wpRes] = await Promise.all([
      fetch('/data/quanzhou-dem.json').catch(() => null),
      fetch('/data/quanzhou-water-parks.json').catch(() => null),
    ]);
    const demData = demRes && demRes.ok ? ((await demRes.json()) as DemPayload) : null;
    const wpData = wpRes && wpRes.ok ? ((await wpRes.json()) as WaterParksPayload) : null;

    const cleanWaters = this.cleanPolygonList(wpData?.waters ?? [], 150);
    const cleanParks = this.cleanPolygonList(wpData?.parks ?? [], 180);
    const cleanPlazas = this.cleanPolygonList(wpData?.plazas ?? [], 160);
    this.waterPolygons = cleanWaters;

    if (demData) {
      this.terraformAndBuildDem(demData, cleanWaters);
    }
    this.populateSpatialMask(cleanWaters, cleanParks);
    this.buildContinuousRiversAndBay();
    this.buildDrapedWaterParksAndPlazas(cleanWaters, cleanParks, cleanPlazas);
  }

  private cleanPolygonList(
    items: { name: string; pts: [number, number][] }[],
    maxCloseGap: number
  ): { name: string; pts: [number, number][] }[] {
    const out: { name: string; pts: [number, number][] }[] = [];
    for (const item of items) {
      if (!item.pts || item.pts.length < 4) continue;
      const p0 = item.pts[0];
      const pN = item.pts[item.pts.length - 1];
      // 剔除首尾未闭合的 OSM multipolygon 单边折线，杜绝 closePath 横跨陆地拉出诡异大三角
      if (Math.hypot(p0[0] - pN[0], p0[1] - pN[1]) > maxCloseGap) continue;
      // 仅保留在 14x10km 有效视域附近的多边形
      let inRange = false;
      for (const [x, z] of item.pts) {
        if (x >= -3600 && x <= 10600 && z >= -4600 && z <= 5600) {
          inRange = true;
          break;
        }
      }
      if (inRange) out.push(item);
    }
    return out;
  }

  private isBaySeaRegion(wx: number, wz: number): boolean {
    // 泉州湾入海口与蟳埔外海（保留蟳埔村滨海半岛 wx in 7050..7650, wz < 2360 为 1.8m 陆地渔村台地）
    if (wx > 6165 && wx <= 7050 && wz >= 2340 && wz <= 3600) return true;
    if (wx > 7050 && wx <= 8200 && wz >= 2390 && wz <= 3800) return true;
    if (wx > 6165 && wx <= 6980 && wz >= 2160 && wz <= 2340) return true; // 跨海大桥北侧海湾面
    return false;
  }

  private terraformAndBuildDem(dem: DemPayload, cleanWaters: { name: string; pts: [number, number][] }[]) {
    // 重点世遗与商圈平地台地（消除坡度造成的建筑底座半边悬空与街道起伏断裂）
    const flatPads: { x: number; z: number; rInner: number; rOuter: number; targetH: number }[] = [
      { x: -210, z: -85, rInner: 430, rOuter: 560, targetH: 6.0 }, // 泉州钟楼—520m西街—开元寺东西塔统一水平古城核心台地
      { x: 435, z: 505, rInner: 240, rOuter: 340, targetH: 6.5 }, // 涂门街（千年清净寺—通淮关岳庙）完整历史长街台地
      { x: 30.3, z: 1245, rInner: 135, rOuter: 220, targetH: 3.2 }, // 天后宫·德济门宋元遗址广场台地
      { x: 1480, z: 1505, rInner: 145, rOuter: 250, targetH: 2.0 }, // 浦西万达商圈与宝洲街前广场
      { x: 1480, z: 1848, rInner: 185, rOuter: 260, targetH: 2.2 }, // 丰泽江滨公园亲水绿道与音乐喷泉驳岸台地
      { x: 3110, z: 2135, rInner: 85, rOuter: 155, targetH: 1.6 }, // 晋江大桥北岸立交桥头台地
      { x: 3110, z: 2505, rInner: 95, rOuter: 170, targetH: 1.6 }, // 晋江大桥南岸立交桥头公园台地
      { x: 6088, z: 2665, rInner: 92, rOuter: 165, targetH: 1.2 }, // 东海摩天轮滨海游乐广场台地
      { x: 618, z: -1765, rInner: 68, rOuter: 148, targetH: 18.5 }, // 清源山南麓·宋代老君岩半山观景台地
      { x: 618, z: -1648, rInner: 48, rOuter: 110, targetH: 9.2 }, // 清源山景区山门牌坊与盘山接驳台地
      { x: 7330, z: 2215, rInner: 195, rOuter: 350, targetH: 1.8 }, // 蟳埔民俗村蚝壳厝滨海渔村台地
      { x: 8814, z: -4175, rInner: 115, rOuter: 220, targetH: 1.5 }, // 洛阳桥南岸蔡襄祠古街广场
      { x: 8814, z: -4375, rInner: 105, rOuter: 210, targetH: 1.5 }, // 洛阳桥北岸古街台地
    ];

    for (let iz = 0; iz < dem.rows; iz++) {
      const wz = dem.minZ + iz * dem.step;
      for (let ix = 0; ix < dem.cols; ix++) {
        const wx = dem.minX + ix * dem.step;
        let h = dem.heights[iz * dem.cols + ix] ?? 0;

        // 1. 丰泽江滨 -> 东海滨海 CBD -> 蟳埔丰海路 连续平坦滨海交通走廊（彻底打通东西向 82m 山脊阻隔！）
        const dWestLink = distToSegment(wx, wz, 2950, 2050, 5235, 2590);
        if (dWestLink < 340) {
          const t = dWestLink <= 150 ? 1 : 1 - (dWestLink - 150) / 190;
          h = h * (1 - t) + 1.4 * t;
        }
        const dCbd = distToSegment(wx, wz, 5150, 2590, 6160, 2590);
        if (dCbd < 460) {
          const t = dCbd <= 250 ? 1 : 1 - (dCbd - 250) / 210;
          h = h * (1 - t) + 1.0 * t;
        }
        const dXunpuRoad = distToSegment(wx, wz, 6080, 2450, 7550, 2240);
        if (dXunpuRoad < 320) {
          const t = dXunpuRoad <= 145 ? 1 : 1 - (dXunpuRoad - 145) / 175;
          h = h * (1 - t) + 1.8 * t;
        }

        // 2. 重点地标院落与景区平地台地融合
        for (const pad of flatPads) {
          const d = Math.hypot(wx - pad.x, wz - pad.z);
          if (d < pad.rOuter) {
            const t = d <= pad.rInner ? 1 : 1 - (d - pad.rInner) / (pad.rOuter - pad.rInner);
            const smooth = t * t * (3 - 2 * t);
            h = h * (1 - smooth) + pad.targetH * smooth;
          }
        }

        // 3. 泉州湾入海口海域、晋江主航道、洛阳江入海口航道下挖真实河床/海床 (-1.6m)
        if (this.isBaySeaRegion(wx, wz)) {
          h = -1.6;
        } else {
          const jj = distToPolylineWithWidth(wx, wz, JINJIANG_MAIN_CHANNEL);
          // 已修筑直立花岗岩防洪石堤的三大滨江景区（丰泽江滨公园、晋江大桥南北立交桥头、东海摩天轮广场）岸上保持水平广场高程，不拉斜坡
          const onVerticalSeawallDeck =
            (wx >= 1295 && wx <= 1665 && wz <= 1889) ||
            (wx >= 3005 && wx <= 3215 && (wz <= 2196 || wz >= 2456)) ||
            (wx >= 6010 && wx <= 6166 && wz <= 2722);
          if (jj.dist < jj.halfWidth + 115) {
            if (jj.dist <= jj.halfWidth) {
              h = -1.6;
            } else if (!onVerticalSeawallDeck) {
              const t = (jj.dist - jj.halfWidth) / 115;
              h = -1.6 * (1 - t) + Math.min(h, 1.8 + t * 4.0) * t;
            }
          }

          const ly = distToPolylineWithWidth(wx, wz, LUOYANG_RIVER_CHANNEL);
          if (ly.dist < ly.halfWidth + 90) {
            if (ly.dist <= ly.halfWidth) {
              h = -1.5;
            } else {
              const t = (ly.dist - ly.halfWidth) / 90;
              h = -1.5 * (1 - t) + Math.min(h, 1.5 + t * 3.0) * t;
            }
          }
        }

        dem.heights[iz * dem.cols + ix] = Number(h.toFixed(2));
      }
    }

    // 对西湖等大型内陆湖泊内部采样点适度压平湖盆，防止山脚刺穿湖面
    for (const w of cleanWaters) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [px, pz] of w.pts) {
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (pz < minZ) minZ = pz;
        if (pz > maxZ) maxZ = pz;
      }
      if (maxX - minX < 110 && maxZ - minZ < 110) continue;
      const ix0 = Math.max(0, Math.floor((minX - dem.minX) / dem.step));
      const ix1 = Math.min(dem.cols - 1, Math.ceil((maxX - dem.minX) / dem.step));
      const iz0 = Math.max(0, Math.floor((minZ - dem.minZ) / dem.step));
      const iz1 = Math.min(dem.rows - 1, Math.ceil((maxZ - dem.minZ) / dem.step));
      for (let iz = iz0; iz <= iz1; iz++) {
        const wz = dem.minZ + iz * dem.step;
        for (let ix = ix0; ix <= ix1; ix++) {
          const wx = dem.minX + ix * dem.step;
          if (pointInPolygon2D(wx, wz, w.pts)) {
            dem.heights[iz * dem.cols + ix] = Math.min(dem.heights[iz * dem.cols + ix], 0.4);
          }
        }
      }
    }

    this.dem = dem;

    const width = dem.maxX - dem.minX;
    const depth = dem.maxZ - dem.minZ;
    const cx = (dem.minX + dem.maxX) * 0.5;
    const cz = (dem.minZ + dem.maxZ) * 0.5;

    const geo = new THREE.PlaneGeometry(width, depth, dem.cols - 1, dem.rows - 1);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const seabedCol = new THREE.Color(0x0c344a); // 河床海床深青蓝
    const flatCol = new THREE.Color(0x2d3748); // 平原城区地面底色
    const hillCol = new THREE.Color(0x2f5e42); // 山脚翠绿坡地
    const peakCol = new THREE.Color(0x1e462f); // 清源山深林主峰
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const iz = Math.floor(i / dem.cols);
      const ix = i % dem.cols;
      const h = dem.heights[iz * dem.cols + ix] ?? 0;
      pos.setY(i, h - 0.14);

      if (h < -0.2) {
        c.copy(seabedCol);
      } else if (h < 3.5) {
        c.copy(flatCol);
      } else if (h < 58) {
        c.copy(flatCol).lerp(hillCol, (h - 3.5) / 54.5);
      } else {
        c.copy(hillCol).lerp(peakCol, Math.min(1, (h - 58) / 210));
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, this.terrainMat);
    mesh.position.set(cx, 0, cz);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  private populateSpatialMask(
    cleanWaters: { name: string; pts: [number, number][] }[],
    cleanParks: { name: string; pts: [number, number][] }[]
  ) {
    // 1. 写入晋江主航道、洛阳江航道与泉州湾海域
    for (let rz = 0; rz < this.maskRows; rz++) {
      const wz = this.maskMinZ + rz * this.maskStep;
      for (let rx = 0; rx < this.maskCols; rx++) {
        const wx = this.maskMinX + rx * this.maskStep;
        if (this.isBaySeaRegion(wx, wz)) {
          this.landMask[rz * this.maskCols + rx] = 1;
          continue;
        }
        const jj = distToPolylineWithWidth(wx, wz, JINJIANG_MAIN_CHANNEL);
        if (jj.dist <= jj.halfWidth + 14) {
          this.landMask[rz * this.maskCols + rx] = 1;
          continue;
        }
        const ly = distToPolylineWithWidth(wx, wz, LUOYANG_RIVER_CHANNEL);
        if (ly.dist <= ly.halfWidth + 12) {
          this.landMask[rz * this.maskCols + rx] = 1;
        }
      }
    }

    // 2. 写入公园绿地 (2) 与内陆湖泊水系 (1，优先级高于公园)
    const rasterizePolys = (polys: { pts: [number, number][] }[], code: 1 | 2) => {
      for (const poly of polys) {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const [px, pz] of poly.pts) {
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (pz < minZ) minZ = pz;
          if (pz > maxZ) maxZ = pz;
        }
        const x0 = Math.max(0, Math.floor((minX - this.maskMinX) / this.maskStep));
        const x1 = Math.min(this.maskCols - 1, Math.ceil((maxX - this.maskMinX) / this.maskStep));
        const z0 = Math.max(0, Math.floor((minZ - this.maskMinZ) / this.maskStep));
        const z1 = Math.min(this.maskRows - 1, Math.ceil((maxZ - this.maskMinZ) / this.maskStep));
        for (let rz = z0; rz <= z1; rz++) {
          const wz = this.maskMinZ + rz * this.maskStep;
          for (let rx = x0; rx <= x1; rx++) {
            const wx = this.maskMinX + rx * this.maskStep;
            if (pointInPolygon2D(wx, wz, poly.pts)) {
              this.landMask[rz * this.maskCols + rx] = code;
            }
          }
        }
      }
    };

    rasterizePolys(cleanParks, 2);
    rasterizePolys(cleanWaters, 1);
  }

  /**
   * O(1) 判断世界坐标是否处于水域（供 OsmTileWorld 严禁河中长楼与自动抬升跨江桥梁）
   */
  public isWaterAt(x: number, z: number): boolean {
    const rx = Math.round((x - this.maskMinX) / this.maskStep);
    const rz = Math.round((z - this.maskMinZ) / this.maskStep);
    if (rx < 0 || rx >= this.maskCols || rz < 0 || rz >= this.maskRows) return false;
    return this.landMask[rz * this.maskCols + rx] === 1;
  }

  /**
   * O(1) 判断世界坐标是否处于水域或公园绿地（防止自动补全高楼侵占公园草坪或水面）
   */
  public isWaterOrParkAt(x: number, z: number): boolean {
    const rx = Math.round((x - this.maskMinX) / this.maskStep);
    const rz = Math.round((z - this.maskMinZ) / this.maskStep);
    if (rx < 0 || rx >= this.maskCols || rz < 0 || rz >= this.maskRows) return false;
    return this.landMask[rz * this.maskCols + rx] !== 0;
  }

  /**
   * 构建连续无断层的晋江干流、洛阳江入海口、泉州湾跨海大桥与蟳埔渔港波光海面
   */
  private buildContinuousRiversAndBay() {
    const waterGeos: THREE.BufferGeometry[] = [];

    const pushRibbon = (pts: RiverChannelPoint[], waterY: number) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        const w = (a.halfWidth + b.halfWidth) * 1.12;
        const seg = new THREE.PlaneGeometry(w * 2, len + w * 0.9);
        seg.rotateX(-Math.PI / 2);
        seg.rotateY(Math.atan2(dx, dz));
        seg.translate((a.x + b.x) * 0.5, waterY, (a.z + b.z) * 0.5);
        waterGeos.push(seg);
      }
    };

    pushRibbon(JINJIANG_MAIN_CHANNEL, 0.22);
    pushRibbon(LUOYANG_RIVER_CHANNEL, 0.22);

    // 泉州湾跨海大桥海域 + 蟳埔渔港外海
    const bayMain = new THREE.PlaneGeometry(920, 1500);
    bayMain.rotateX(-Math.PI / 2);
    bayMain.translate(6605, 0.22, 2890);
    waterGeos.push(bayMain);

    const xunpuHarbor = new THREE.PlaneGeometry(1350, 1420);
    xunpuHarbor.rotateX(-Math.PI / 2);
    xunpuHarbor.translate(7620, 0.22, 3090);
    waterGeos.push(xunpuHarbor);

    const merged = mergeGeometries(waterGeos, false);
    for (const g of waterGeos) g.dispose();
    if (merged) {
      const mesh = new THREE.Mesh(merged, this.waterMat);
      this.group.add(mesh);
    }
  }

  /**
   * 贴合 DEM 真实海拔构建内陆湖泊水库（西湖/东湖/百源清池等）、公园绿地与石板广场（100% 消除被 DEM 埋地！）
   */
  private buildDrapedWaterParksAndPlazas(
    waters: { name: string; pts: [number, number][] }[],
    parks: { name: string; pts: [number, number][] }[],
    plazas: { name: string; pts: [number, number][] }[]
  ) {
    // 1. 内陆湖泊水系：取湖岸采样点高程置平水面，稳稳高于下沉后的湖床
    const lakeGeos: THREE.BufferGeometry[] = [];
    for (const item of waters) {
      const shape = new THREE.Shape();
      shape.moveTo(item.pts[0][0], -item.pts[0][1]);
      let minElev = Infinity;
      let sumElev = 0;
      for (let i = 0; i < item.pts.length; i++) {
        const [px, pz] = item.pts[i];
        if (i > 0) shape.lineTo(px, -pz);
        const eh = this.getElevationAt(px, pz);
        if (eh < minElev) minElev = eh;
        sumElev += eh;
      }
      shape.closePath();
      const avgElev = sumElev / item.pts.length;
      const waterY = Math.max(0.22, Math.min(avgElev, minElev + 1.2) + 0.08);
      const g = new THREE.ShapeGeometry(shape);
      g.rotateX(-Math.PI / 2);
      g.translate(0, waterY, 0);
      lakeGeos.push(g);
    }
    if (lakeGeos.length > 0) {
      const mergedLakes = mergeGeometries(lakeGeos, false);
      for (const g of lakeGeos) g.dispose();
      if (mergedLakes) {
        this.group.add(new THREE.Mesh(mergedLakes, this.waterMat));
      }
    }

    // 2. 公园绿地与广场：对三角网格每个顶点逐点采样 DEM 海拔贴地包裹，零埋地零悬空
    const buildDrapedLayer = (
      items: { name: string; pts: [number, number][] }[],
      liftY: number,
      mat: THREE.MeshStandardMaterial
    ) => {
      const geos: THREE.BufferGeometry[] = [];
      for (const item of items) {
        const shape = new THREE.Shape();
        shape.moveTo(item.pts[0][0], -item.pts[0][1]);
        for (let i = 1; i < item.pts.length; i++) {
          shape.lineTo(item.pts[i][0], -item.pts[i][1]);
        }
        shape.closePath();
        const g = new THREE.ShapeGeometry(shape);
        g.rotateX(-Math.PI / 2);
        const pos = g.attributes.position as THREE.BufferAttribute;
        for (let vi = 0; vi < pos.count; vi++) {
          const vx = pos.getX(vi);
          const vz = pos.getZ(vi);
          pos.setY(vi, this.getElevationAt(vx, vz) + liftY);
        }
        g.computeVertexNormals();
        geos.push(g);
      }
      if (geos.length === 0) return;
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (merged) {
        const mesh = new THREE.Mesh(merged, mat);
        mesh.receiveShadow = true;
        this.group.add(mesh);
      }
    };

    buildDrapedLayer(parks, 0.05, this.parkMat);
    buildDrapedLayer(plazas, 0.09, this.plazaMat);
  }

  public getElevationAt(x: number, z: number): number {
    if (!this.dem) return 0;
    const { minX, minZ, step, cols, rows, heights } = this.dem;
    const fx = (x - minX) / step;
    const fz = (z - minZ) / step;
    const ix = Math.max(0, Math.min(cols - 2, Math.floor(fx)));
    const iz = Math.max(0, Math.min(rows - 2, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - ix));
    const tz = Math.max(0, Math.min(1, fz - iz));

    const h00 = heights[iz * cols + ix] ?? 0;
    const h10 = heights[iz * cols + ix + 1] ?? 0;
    const h01 = heights[(iz + 1) * cols + ix] ?? 0;
    const h11 = heights[(iz + 1) * cols + ix + 1] ?? 0;

    const h0 = h00 * (1 - tx) + h10 * tx;
    const h1 = h01 * (1 - tx) + h11 * tx;
    return h0 * (1 - tz) + h1 * tz;
  }

  public setTimeOfDay(time: 'day' | 'sunset' | 'night') {
    if (time === 'day') {
      this.terrainMat.color.setHex(0xffffff);
      this.waterMat.color.setHex(0x0ea5e9);
      this.parkMat.color.setHex(0x40916c);
      this.plazaMat.color.setHex(0xd6d3d1);
    } else if (time === 'sunset') {
      this.terrainMat.color.setHex(0xd8b4a0);
      this.waterMat.color.setHex(0x164e63);
      this.parkMat.color.setHex(0x2d6a4f);
      this.plazaMat.color.setHex(0xa8a29e);
    } else {
      this.terrainMat.color.setHex(0x5b6b82);
      this.waterMat.color.setHex(0x0c4a6e);
      this.parkMat.color.setHex(0x1b4332);
      this.plazaMat.color.setHex(0x6b7280);
    }
  }

  public update(dt: number) {
    this.waterNormalMap.offset.x += dt * 0.025;
    this.waterNormalMap.offset.y += dt * 0.012;
  }

  public dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) m.geometry.dispose();
    });
    this.terrainMat.dispose();
    this.waterMat.dispose();
    this.parkMat.dispose();
    this.plazaMat.dispose();
  }
}
