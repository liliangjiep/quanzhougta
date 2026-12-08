import * as THREE from 'three';
import { ArchitecturalTextures } from './ProceduralTextures';

export interface BuildingItem {
  id: number;
  name: string;
  kind: 'pagoda' | 'temple' | 'shophouse' | 'minnan_house' | 'modern';
  height: number;
  points: [number, number][];
}

export interface RoadItem {
  id: number;
  name: string;
  highway: string;
  points: [number, number][];
}

export interface DetailedBuildResult {
  group: THREE.Group;
  emissiveMaterials: THREE.MeshStandardMaterial[];
  lanternLights: THREE.PointLight[];
  pagodaSpotTargets: THREE.Vector3[];
}

/**
 * 1:1 比例构建泉州开元寺东西塔（八角五层楼阁式石塔）
 */
export function buildKaiyuanPagoda(
  name: string,
  totalHeight: number,
  textures: ArchitecturalTextures
): { group: THREE.Group; emissiveMats: THREE.MeshStandardMaterial[] } {
  const group = new THREE.Group();
  group.name = name;
  const emissiveMats: THREE.MeshStandardMaterial[] = [];

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.graniteMap,
    color: 0xd6cfc2,
    roughness: 0.82,
    metalness: 0.06,
  });

  const eaveMat = new THREE.MeshStandardMaterial({
    color: 0xa69d8e,
    roughness: 0.78,
    metalness: 0.08,
  });

  const nicheMat = new THREE.MeshStandardMaterial({
    color: 0x3b2f26,
    emissive: 0xffaa44,
    emissiveIntensity: 0.15,
    roughness: 0.9,
  });
  emissiveMats.push(nicheMat);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    emissive: 0x6b4400,
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.75,
  });
  emissiveMats.push(goldMat);

  // 1. 须弥座八角基台
  const baseR = totalHeight * 0.165;
  const baseH1 = totalHeight * 0.055;
  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(baseR * 1.15, baseR * 1.22, baseH1, 8), stoneMat);
  base1.position.y = baseH1 / 2;
  base1.rotation.y = Math.PI / 8;
  base1.castShadow = true;
  base1.receiveShadow = true;
  group.add(base1);

  const baseH2 = totalHeight * 0.045;
  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(baseR * 0.96, baseR * 1.05, baseH2, 8), eaveMat);
  base2.position.y = baseH1 + baseH2 / 2;
  base2.rotation.y = Math.PI / 8;
  base2.castShadow = true;
  base2.receiveShadow = true;
  group.add(base2);

  // 2. 五层八角塔身 + 出檐翘角
  let currentY = baseH1 + baseH2;
  const bodyTotalH = totalHeight * 0.68;
  const layers = 5;

  for (let i = 0; i < layers; i++) {
    const scale = Math.pow(0.87, i);
    const layerH = (bodyTotalH / layers) * (1 - i * 0.04);
    const r = baseR * 0.78 * scale;

    // 塔身主体
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.95, r, layerH, 8), stoneMat);
    body.position.y = currentY + layerH / 2;
    body.rotation.y = Math.PI / 8;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // 塔身壁龛 / 拱门装饰（每层四面）
    for (let side = 0; side < 4; side++) {
      const angle = (side * Math.PI) / 2;
      const niche = new THREE.Mesh(
        new THREE.BoxGeometry(r * 0.36, layerH * 0.56, r * 0.18),
        nicheMat
      );
      niche.position.set(
        Math.sin(angle) * r * 0.88,
        currentY + layerH * 0.48,
        Math.cos(angle) * r * 0.88
      );
      niche.rotation.y = angle;
      group.add(niche);
    }

    // 八角出檐
    const eaveY = currentY + layerH;
    const eaveR = r * 1.38;
    const eave = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, eaveR, layerH * 0.2, 8), eaveMat);
    eave.position.y = eaveY;
    eave.rotation.y = Math.PI / 8;
    eave.castShadow = true;
    group.add(eave);

    // 8 个飞檐翘角
    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI) / 4 + Math.PI / 8;
      const horn = new THREE.Mesh(new THREE.ConeGeometry(r * 0.09, r * 0.34, 4), eaveMat);
      horn.position.set(
        Math.sin(ang) * (eaveR * 0.96),
        eaveY + r * 0.05,
        Math.cos(ang) * (eaveR * 0.96)
      );
      horn.rotation.z = -Math.sin(ang) * 0.95;
      horn.rotation.x = Math.cos(ang) * 0.95;
      group.add(horn);
    }

    currentY += layerH + layerH * 0.12;
  }

  // 3. 攒尖塔顶 + 铜葫芦塔刹
  const topR = baseR * 0.42;
  const roofH = totalHeight * 0.1;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(topR * 1.35, roofH, 8), eaveMat);
  roof.position.y = currentY + roofH / 2;
  roof.rotation.y = Math.PI / 8;
  roof.castShadow = true;
  group.add(roof);

  const spireH = totalHeight * 0.12;
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.48, spireH, 10), goldMat);
  spire.position.y = currentY + roofH + spireH / 2 - 0.3;
  group.add(spire);

  const gourd = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 10), goldMat);
  gourd.position.y = currentY + roofH + spireH * 0.45;
  group.add(gourd);

  return { group, emissiveMats };
}

/**
 * 构建泉州钟楼（拱门底座 + 四面时钟 + 绿瓦攒尖亭顶）
 */
export function buildBellTower(): { group: THREE.Group; emissiveMats: THREE.MeshStandardMaterial[] } {
  const group = new THREE.Group();
  group.name = '泉州钟楼';
  const emissiveMats: THREE.MeshStandardMaterial[] = [];

  const whiteWall = new THREE.MeshStandardMaterial({
    color: 0xf1ece1,
    roughness: 0.72,
  });
  const archVoid = new THREE.MeshStandardMaterial({
    color: 0x2a2420,
    emissive: 0xffb35c,
    emissiveIntensity: 0.2,
  });
  emissiveMats.push(archVoid);

  const clockMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e7,
    emissive: 0xffe0a3,
    emissiveIntensity: 0.4,
  });
  emissiveMats.push(clockMat);

  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x2f5d50,
    roughness: 0.65,
  });

  // 底座四角柱（形成四面通行拱门效果）
  const pillarGeo = new THREE.BoxGeometry(2.1, 5.2, 2.1);
  const offsets: [number, number][] = [
    [-2.4, -2.4],
    [2.4, -2.4],
    [-2.4, 2.4],
    [2.4, 2.4],
  ];
  for (const [px, pz] of offsets) {
    const p = new THREE.Mesh(pillarGeo, whiteWall);
    p.position.set(px, 2.6, pz);
    p.castShadow = true;
    p.receiveShadow = true;
    group.add(p);
  }

  // 二层钟楼主体
  const upper = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.6, 6.4), whiteWall);
  upper.position.y = 7.4;
  upper.castShadow = true;
  group.add(upper);

  // 四面圆形时钟
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.25, 20), clockMat);
    dial.rotation.x = Math.PI / 2;
    dial.rotation.z = angle;
    dial.position.set(Math.sin(angle) * 3.25, 7.6, Math.cos(angle) * 3.25);
    group.add(dial);
  }

  // 顶部攒尖亭顶
  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 4.2, 4), roofMat);
  roof.position.y = 11.8;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  group.add(roof);

  return { group, emissiveMats };
}

/**
 * 从 OSM 多边形提取中心点、主方向角与长宽包围盒
 */
function getFootprintOBB(points: [number, number][]) {
  let cx = 0;
  let cz = 0;
  for (const [x, z] of points) {
    cx += x;
    cz += z;
  }
  cx /= points.length;
  cz /= points.length;

  // 以最长边作为建筑主朝向
  let bestAngle = 0;
  let maxLenSq = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, z1] = points[i];
    const [x2, z2] = points[(i + 1) % points.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz;
    if (lenSq > maxLenSq) {
      maxLenSq = lenSq;
      bestAngle = Math.atan2(dz, dx);
    }
  }

  const cos = Math.cos(-bestAngle);
  const sin = Math.sin(-bestAngle);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;

  for (const [x, z] of points) {
    const dx = x - cx;
    const dz = z - cz;
    const u = dx * cos - dz * sin;
    const v = dx * sin + dz * cos;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  return {
    cx,
    cz,
    angle: -bestAngle,
    width: Math.max(4.5, maxU - minU),
    depth: Math.max(4.5, maxV - minV),
  };
}

/**
 * 创建带燕尾脊的双坡灰瓦屋顶
 */
function createPitchedRoof(
  width: number,
  depth: number,
  roofHeight: number,
  textures: ArchitecturalTextures,
  withSwallowTail: boolean
): THREE.Group {
  const roofGroup = new THREE.Group();

  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.greyTileMap,
    bumpMap: textures.greyTileBump,
    bumpScale: 0.25,
    color: 0x525a63,
    roughness: 0.85,
  });

  // 用三角柱拉伸双坡屋顶
  const span = depth;
  const shape = new THREE.Shape();
  shape.moveTo(-span / 2 - 0.45, 0);
  shape.lineTo(span / 2 + 0.45, 0);
  shape.lineTo(0, roofHeight);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width + 0.7,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -(width + 0.7) / 2);
  geo.rotateY(Math.PI / 2);

  const roofMesh = new THREE.Mesh(geo, roofMat);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  roofGroup.add(roofMesh);

  // 屋脊 + 闽南燕尾脊
  const ridgeMat = new THREE.MeshStandardMaterial({
    color: withSwallowTail ? 0xb4432f : 0x737b84,
    roughness: 0.7,
  });
  const ridge = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.9, 0.35, 0.38),
    ridgeMat
  );
  ridge.position.y = roofHeight + 0.1;
  roofGroup.add(ridge);

  if (withSwallowTail) {
    const tailGeo = new THREE.ConeGeometry(0.24, 1.35, 4);
    for (const dir of [-1, 1]) {
      const tail = new THREE.Mesh(tailGeo, ridgeMat);
      tail.position.set(dir * (width / 2 + 0.65), roofHeight + 0.52, 0);
      tail.rotation.z = -dir * 0.72;
      roofGroup.add(tail);
    }
  }

  return roofGroup;
}

/**
 * 根据建筑类型生成精细化建筑（骑楼 / 闽南红砖古厝 / 寺院 / 现代建筑）
 */
export function buildDetailedBuilding(
  b: BuildingItem,
  textures: ArchitecturalTextures
): { group: THREE.Group; emissiveMats: THREE.MeshStandardMaterial[] } {
  const { cx, cz, angle, width, depth } = getFootprintOBB(b.points);
  const group = new THREE.Group();
  group.name = b.name || `building_${b.id}`;
  group.position.set(cx, 0, cz);
  group.rotation.y = angle;

  const emissiveMats: THREE.MeshStandardMaterial[] = [];
  const w = Math.min(width, 36);
  const d = Math.min(depth, 28);
  const h = Math.max(5.5, b.height);

  if (b.kind === 'shophouse' || (b.kind === 'minnan_house' && h >= 9.5)) {
    // 泉州骑楼：一层柱廊 + 招牌 + 二三层带窗立面 + 坡屋顶
    const groundH = Math.min(3.8, h * 0.38);
    const upperH = h - groundH;

    // 一层退进店面
    const shopMat = new THREE.MeshStandardMaterial({
      color: 0x3b2f26,
      emissive: 0xffb347,
      emissiveIntensity: 0.18,
      roughness: 0.85,
    });
    emissiveMats.push(shopMat);
    const shopBody = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, groundH, d * 0.76), shopMat);
    shopBody.position.y = groundH / 2;
    shopBody.castShadow = true;
    shopBody.receiveShadow = true;
    group.add(shopBody);

    // 骑楼前后柱廊
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0xe6dfd3,
      roughness: 0.75,
    });
    const cols = Math.max(2, Math.floor(w / 4.2));
    for (let i = 0; i <= cols; i++) {
      const px = -w / 2 + 0.4 + (i * (w - 0.8)) / cols;
      for (const pz of [-d / 2 + 0.35, d / 2 - 0.35]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.42, groundH, 0.42), pillarMat);
        pillar.position.set(px, groundH / 2, pz);
        pillar.castShadow = true;
        group.add(pillar);
      }
    }

    // 二三层主体（带窗格与夜间发光）
    const upperMat = new THREE.MeshStandardMaterial({
      map: textures.facadeDayMap,
      emissiveMap: textures.facadeNightEmissive,
      emissive: new THREE.Color(0xffc978),
      emissiveIntensity: 0.12,
      color: 0xf4eee4,
      roughness: 0.78,
    });
    emissiveMats.push(upperMat);
    const upperBody = new THREE.Mesh(new THREE.BoxGeometry(w, upperH, d), upperMat);
    upperBody.position.y = groundH + upperH / 2;
    upperBody.castShadow = true;
    upperBody.receiveShadow = true;
    group.add(upperBody);

    // 门头招牌灯箱
    const signMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xef4444,
      emissiveIntensity: 0.25,
    });
    emissiveMats.push(signMat);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w * 0.55, 5.2), 0.75, 0.25), signMat);
    sign.position.set(0, groundH - 0.25, d / 2 + 0.12);
    group.add(sign);

    const roof = createPitchedRoof(w, d, Math.min(2.6, d * 0.24), textures, false);
    roof.position.y = h;
    group.add(roof);
  } else if (b.kind === 'temple') {
    // 寺院古建：花岗岩台基 + 朱红墙体 + 双层灰瓦大屋顶
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(w + 1.4, 1.1, d + 1.4),
      new THREE.MeshStandardMaterial({ map: textures.graniteMap, roughness: 0.85 })
    );
    base.position.y = 0.55;
    base.receiveShadow = true;
    group.add(base);

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x9e2a22,
      roughness: 0.75,
    });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.68, d * 0.88), wallMat);
    wall.position.y = 1.1 + (h * 0.68) / 2;
    wall.castShadow = true;
    group.add(wall);

    const roof = createPitchedRoof(w * 1.06, d * 1.06, Math.min(4.2, d * 0.34), textures, true);
    roof.position.y = 1.1 + h * 0.68;
    group.add(roof);
  } else {
    // 闽南红砖古厝（默认最能代表泉州风貌）
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.3, 0.9, d + 0.3),
      new THREE.MeshStandardMaterial({ map: textures.graniteMap, color: 0xcbc5b9, roughness: 0.85 })
    );
    plinth.position.y = 0.45;
    plinth.receiveShadow = true;
    group.add(plinth);

    const brickMat = new THREE.MeshStandardMaterial({
      map: textures.redBrickMap,
      bumpMap: textures.redBrickBump,
      bumpScale: 0.18,
      roughness: 0.82,
    });
    const wallH = h - 0.9;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), brickMat);
    wall.position.y = 0.9 + wallH / 2;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    // 窗户自发光点缀
    const winMat = new THREE.MeshStandardMaterial({
      map: textures.facadeDayMap,
      emissiveMap: textures.facadeNightEmissive,
      emissive: new THREE.Color(0xffc978),
      emissiveIntensity: 0.12,
    });
    emissiveMats.push(winMat);
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, Math.min(wallH * 0.65, 3.2), d * 0.6), winMat);
    winBand.position.y = 0.9 + wallH * 0.55;
    group.add(winBand);

    const roof = createPitchedRoof(w, d, Math.min(2.8, d * 0.28), textures, true);
    roof.position.y = h;
    group.add(roof);
  }

  return { group, emissiveMats };
}

/**
 * 构建青石板主干道、行道树与夜间灯笼串，并在空白主街补全骑楼
 */
export function buildStreetsAndProps(
  roads: RoadItem[],
  existingBuildings: BuildingItem[],
  textures: ArchitecturalTextures
): DetailedBuildResult {
  const group = new THREE.Group();
  group.name = 'StreetsAndProps';
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const lanternLights: THREE.PointLight[] = [];

  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.stoneRoadMap,
    color: 0x737b85,
    roughness: 0.85,
  });

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6f44, roughness: 0.82 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xff4d2d,
    emissiveIntensity: 0.35,
  });
  emissiveMaterials.push(lanternMat);

  let treeCount = 0;
  let lanternCount = 0;
  let fillerCount = 0;

  // 简化判断点附近是否已有建筑
  const hasBuildingNear = (x: number, z: number, minDist = 14) => {
    for (const b of existingBuildings) {
      const [bx, bz] = b.points[0];
      if (Math.hypot(bx - x, bz - z) < minDist) return true;
    }
    return false;
  };

  for (const r of roads) {
    const isMain = ['primary', 'secondary', 'tertiary', 'pedestrian', 'unclassified'].includes(r.highway);
    const roadWidth = isMain ? 7.5 : 4.2;

    for (let i = 0; i < r.points.length - 1; i++) {
      const [x1, z1] = r.points[i];
      const [x2, z2] = r.points[i + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 1.5) continue;

      const angle = Math.atan2(dz, dx);
      const seg = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.5, roadWidth), roadMat);
      seg.rotation.x = -Math.PI / 2;
      seg.rotation.z = -angle;
      seg.position.set((x1 + x2) / 2, 0.06, (z1 + z2) / 2);
      seg.receiveShadow = true;
      group.add(seg);

      // 主街沿线按间距补行道树、灯笼、以及空缺处的骑楼
      if (isMain && len > 14) {
        const nx = -dz / len;
        const nz = dx / len;
        const midX = (x1 + x2) / 2;
        const midZ = (z1 + z2) / 2;

        if (treeCount < 75) {
          const tree = new THREE.Group();
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 2.4, 6), trunkMat);
          trunk.position.y = 1.2;
          const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 1), leafMat);
          crown.position.y = 3.4;
          crown.castShadow = true;
          tree.add(trunk, crown);
          tree.position.set(midX + nx * (roadWidth * 0.72), 0, midZ + nz * (roadWidth * 0.72));
          group.add(tree);
          treeCount++;
        }

        if (lanternCount < 50) {
          const lx = midX - nx * (roadWidth * 0.65);
          const lz = midZ - nz * (roadWidth * 0.65);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.2, 6), trunkMat);
          pole.position.set(lx, 2.1, lz);
          const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), lanternMat);
          lantern.position.set(lx, 4.1, lz);
          group.add(pole, lantern);
          lanternCount++;
        }

        // 若 OSM 在这段主街两侧缺失建筑，沿街补全骑楼，让街道更饱满
        if (fillerCount < 32) {
          for (const side of [-1, 1]) {
            const bx = midX + nx * side * (roadWidth * 0.5 + 8.5);
            const bz = midZ + nz * side * (roadWidth * 0.5 + 8.5);
            if (!hasBuildingNear(bx, bz, 13)) {
              const fakeItem: BuildingItem = {
                id: 900000 + fillerCount,
                name: '西街骑楼',
                kind: fillerCount % 3 === 0 ? 'minnan_house' : 'shophouse',
                height: 8.5 + (fillerCount % 3) * 1.8,
                points: [
                  [bx - 5, bz - 4],
                  [bx + 5, bz - 4],
                  [bx + 5, bz + 4],
                  [bx - 5, bz + 4],
                ],
              };
              const built = buildDetailedBuilding(fakeItem, textures);
              built.group.rotation.y = -angle;
              group.add(built.group);
              emissiveMaterials.push(...built.emissiveMats);
              fillerCount++;
            }
          }
        }
      }
    }
  }

  return {
    group,
    emissiveMaterials,
    lanternLights,
    pagodaSpotTargets: [],
  };
}
