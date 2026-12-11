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

/**
 * 严格 1:1 真实地理的泉州地形山体 + 水系 + 公园广场渲染器
 * - 地形来自 /data/quanzhou-dem.json (清源山、大坪山、桃花山、晋江平原)
 * - 水系/公园/广场来自 /data/quanzhou-water-parks.json
 */
export class QuanzhouTerrainAndWater {
  public readonly group = new THREE.Group();
  private dem: DemPayload | null = null;
  private terrainMat: THREE.MeshStandardMaterial;
  private waterMat: THREE.MeshStandardMaterial;
  private parkMat: THREE.MeshStandardMaterial;
  private plazaMat: THREE.MeshStandardMaterial;
  private waterNormalMap: THREE.CanvasTexture;

  constructor(textures: ArchitecturalTextures) {
    this.group.name = 'QuanzhouTerrainAndWater';
    this.waterNormalMap = textures.waterNormalMap;

    this.terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
    });

    this.waterMat = new THREE.MeshStandardMaterial({
      color: 0x0e7490,
      normalMap: textures.waterNormalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.12,
      metalness: 0.78,
    });

    const grassTex = textures.grassLawnMap.clone();
    grassTex.needsUpdate = true;
    grassTex.repeat.set(0.05, 0.05);
    this.parkMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      color: 0x2d6a4f,
      roughness: 0.9,
    });

    const stoneTex = textures.stoneRoadMap.clone();
    stoneTex.needsUpdate = true;
    stoneTex.repeat.set(0.12, 0.12);
    this.plazaMat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: 0x9ca3af,
      roughness: 0.85,
    });
  }

  public async init(): Promise<void> {
    await Promise.all([this.loadDem(), this.loadWaterAndParks()]);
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

  private async loadDem() {
    try {
      const res = await fetch('/data/quanzhou-dem.json');
      if (!res.ok) return;
      const dem = (await res.json()) as DemPayload;
      // 东海 CBD 滨海平原 (5100..6160) 整平至海拔 1.0m，向东入海口 (6160..6950) 下沉为 -1.4m 海床以容纳泉州湾跨海大桥海面航道
      for (let iz = 0; iz < dem.rows; iz++) {
        const wz = dem.minZ + iz * dem.step;
        for (let ix = 0; ix < dem.cols; ix++) {
          const wx = dem.minX + ix * dem.step;
          if (wx > 6160 && wx <= 6950 && wz >= 2150 && wz <= 3150) {
            dem.heights[iz * dem.cols + ix] = -1.4;
          } else if (wx >= 4850 && wx <= 6160 && wz >= 2150 && wz <= 3000) {
            if (wx >= 5100 && wz >= 2350 && wz <= 2820) {
              dem.heights[iz * dem.cols + ix] = 1.0;
            } else {
              const dxEdge = wx - 4850;
              const dzEdge = Math.min(wz - 2150, 3000 - wz);
              const blend = Math.min(1, Math.min(dxEdge, dzEdge) / 250);
              const orig = dem.heights[iz * dem.cols + ix] ?? 0;
              dem.heights[iz * dem.cols + ix] = Number((orig * (1 - blend) + 1.0 * blend).toFixed(2));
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

      const flatCol = new THREE.Color(0x2d3748); // 平原城区地面底色
      const hillCol = new THREE.Color(0x2f5e42); // 山脚坡地
      const peakCol = new THREE.Color(0x1e462f); // 山顶深林
      const c = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const iz = Math.floor(i / dem.cols);
        const ix = i % dem.cols;
        const h = dem.heights[iz * dem.cols + ix] ?? 0;
        // 轻微下沉 0.12m 让城区平面道路和广场稳稳压在地形上方不 Z-fighting
        pos.setY(i, h - 0.12);

        if (h < 3) {
          c.copy(flatCol);
        } else if (h < 60) {
          c.copy(flatCol).lerp(hillCol, (h - 3) / 57);
        } else {
          c.copy(hillCol).lerp(peakCol, Math.min(1, (h - 60) / 220));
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

      // 泉州湾入海口波光海面（完整承接泉州湾跨海大桥双塔主跨）
      const baySeaGeo = new THREE.PlaneGeometry(880, 1060);
      baySeaGeo.rotateX(-Math.PI / 2);
      const baySea = new THREE.Mesh(baySeaGeo, this.waterMat);
      baySea.position.set(6575, 0.16, 2620);
      this.group.add(baySea);
    } catch {
      // 忽略 DEM 加载失败
    }
  }

  private async loadWaterAndParks() {
    try {
      const res = await fetch('/data/quanzhou-water-parks.json');
      if (!res.ok) return;
      const data = (await res.json()) as WaterParksPayload;

      this.buildPolygonLayer(data.waters, 0.03, this.waterMat);
      this.buildPolygonLayer(data.parks, 0.04, this.parkMat);
      this.buildPolygonLayer(data.plazas, 0.05, this.plazaMat);
    } catch {
      // 忽略加载失败
    }
  }

  private buildPolygonLayer(
    items: { name: string; pts: [number, number][] }[],
    y: number,
    mat: THREE.MeshStandardMaterial
  ) {
    const geos: THREE.BufferGeometry[] = [];
    for (const item of items) {
      if (item.pts.length < 3) continue;
      const shape = new THREE.Shape();
      shape.moveTo(item.pts[0][0], -item.pts[0][1]);
      for (let i = 1; i < item.pts.length; i++) {
        shape.lineTo(item.pts[i][0], -item.pts[i][1]);
      }
      shape.closePath();
      const g = new THREE.ShapeGeometry(shape);
      g.rotateX(-Math.PI / 2);
      g.translate(0, y, 0);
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
