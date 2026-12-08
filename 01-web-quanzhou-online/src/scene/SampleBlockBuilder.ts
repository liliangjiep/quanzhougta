import * as THREE from 'three';
import { ArchitecturalTextures } from './ProceduralTextures';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SampleBlockResult {
  group: THREE.Group;
  colliders: ColliderBox[];
  emissiveMaterials: THREE.MeshStandardMaterial[];
  nightPointLights: THREE.PointLight[];
}

/**
 * 构建 1:1 零穿帮西街样板段：
 * - 一条 160m 规范街道（双车道 + 花岗岩路缘石 + 3.5m 人行道 + 路灯/树池）
 * - 一栋 1:1 精雕标杆闽南骑楼（可走进的骑楼走廊 + 玻璃橱窗室内道具 + 空调外机 + 立体瓦楞燕尾脊）
 */
export function buildWestStreetSampleBlock(textures: ArchitecturalTextures): SampleBlockResult {
  const group = new THREE.Group();
  group.name = 'WestStreetSampleBlock';

  const colliders: ColliderBox[] = [];
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const nightPointLights: THREE.PointLight[] = [];

  // ==========================================
  // 1. 严丝合缝的 160m 街道横断面
  // ==========================================
  const streetLen = 160;

  // 双车道沥青/深石板路面 (z: -5.0 ~ 5.0)
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0x2b303a,
    roughness: 0.86,
    metalness: 0.08,
  });
  const roadMesh = new THREE.Mesh(new THREE.BoxGeometry(streetLen, 0.08, 10), asphaltMat);
  roadMesh.position.set(0, -0.04, 0);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // 车道标线（中心双黄线 + 两侧白线 + 斑马线）
  const yellowLineMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.6 });
  const whiteLineMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
  for (const lz of [-0.14, 0.14]) {
    const centerLine = new THREE.Mesh(new THREE.PlaneGeometry(streetLen, 0.1), yellowLineMat);
    centerLine.rotation.x = -Math.PI / 2;
    centerLine.position.set(0, 0.01, lz);
    group.add(centerLine);
  }
  for (const lz of [-4.65, 4.65]) {
    const edgeLine = new THREE.Mesh(new THREE.PlaneGeometry(streetLen, 0.12), whiteLineMat);
    edgeLine.rotation.x = -Math.PI / 2;
    edgeLine.position.set(0, 0.01, lz);
    group.add(edgeLine);
  }
  // 斑马线
  for (const zx of [-18, 18]) {
    for (let z = -4.0; z <= 4.0; z += 0.9) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.42), whiteLineMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(zx, 0.012, z);
      group.add(stripe);
    }
  }

  // 南北两侧抬高 0.16m 的人行道 + 花岗岩路缘石
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.stoneRoadMap,
    color: 0xa8a29e,
    roughness: 0.85,
  });
  const curbMat = new THREE.MeshStandardMaterial({
    map: textures.graniteMap,
    color: 0xd6d3d1,
    roughness: 0.78,
  });

  for (const side of [-1, 1]) {
    // 人行道宽 4.2m (|z|: 5.0 ~ 9.2)
    const sw = new THREE.Mesh(new THREE.BoxGeometry(streetLen, 0.16, 4.2), sidewalkMat);
    sw.position.set(0, 0.08, side * 7.1);
    sw.receiveShadow = true;
    group.add(sw);

    // 路缘石
    const curb = new THREE.Mesh(new THREE.BoxGeometry(streetLen, 0.19, 0.28), curbMat);
    curb.position.set(0, 0.095, side * 5.14);
    curb.receiveShadow = true;
    curb.castShadow = true;
    group.add(curb);
  }

  // 街景对齐道具：复古路灯 + 行道树树池（避开标杆楼正门 x ∈ [-9, 9]）
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffc15e,
    emissiveIntensity: 1.8,
  });
  emissiveMaterials.push(bulbMat);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6840, roughness: 0.82 });

  const lampXs = [-60, -38, -14, 14, 38, 60];
  for (const lx of lampXs) {
    for (const side of [-1, 1]) {
      const lz = side * 5.65;
      const lamp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.55, 8), ironMat);
      base.position.y = 0.275;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.4, 8), ironMat);
      pole.position.y = 2.45;
      pole.castShadow = true;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.9), ironMat);
      arm.position.set(0, 4.55, -side * 0.35);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bulbMat);
      lantern.position.set(0, 4.32, -side * 0.72);
      lamp.add(base, pole, arm, lantern);
      lamp.position.set(lx, 0.16, lz);
      group.add(lamp);

      colliders.push({ minX: lx - 0.3, maxX: lx + 0.3, minZ: lz - 0.3, maxZ: lz + 0.3 });

      if (Math.abs(lx) <= 20) {
        const ptLight = new THREE.PointLight(0xffb85c, 22, 24, 1.6);
        ptLight.position.set(lx, 4.2, lz - side * 0.72);
        group.add(ptLight);
        nightPointLights.push(ptLight);
      }
    }
  }

  // 行道树与花岗岩树池
  const treeXs = [-49, -26, 26, 49];
  for (const tx of treeXs) {
    for (const side of [-1, 1]) {
      const tz = side * 5.85;
      const pit = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 1.5), curbMat);
      pit.position.set(tx, 0.27, tz);
      pit.receiveShadow = true;

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 2.8, 8), trunkMat);
      trunk.position.set(tx, 1.56, tz);
      trunk.castShadow = true;

      const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65, 1), leafMat);
      crown1.position.set(tx, 3.65, tz);
      crown1.castShadow = true;
      const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25, 1), leafMat);
      crown2.position.set(tx + 0.6, 3.25, tz - 0.4);
      crown2.castShadow = true;

      group.add(pit, trunk, crown1, crown2);
      colliders.push({ minX: tx - 0.8, maxX: tx + 0.8, minZ: tz - 0.8, maxZ: tz + 0.8 });
    }
  }

  // ==========================================
  // 2. 标杆建筑：1:1 精雕闽南骑楼古厝
  // 严格贴齐北侧人行道外沿 (z = -9.2)
  // ==========================================
  const building = new THREE.Group();
  building.name = 'BenchmarkMinnanQilou';

  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.redBrickMap,
    bumpMap: textures.redBrickBump,
    bumpScale: 0.14,
    roughness: 0.8,
  });
  const plasterMat = new THREE.MeshStandardMaterial({
    color: 0xebe4d8,
    roughness: 0.78,
  });
  const graniteMat = new THREE.MeshStandardMaterial({
    map: textures.graniteMap,
    color: 0xcfc9be,
    roughness: 0.82,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c3622,
    roughness: 0.72,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x93c5fd,
    transparent: true,
    opacity: 0.32,
    roughness: 0.1,
    metalness: 0.1,
  });

  // 建筑台基：比人行道(0.16m)高 0.08m，即 y = 0.24m，z: -20.2 ~ -9.2，x: -7.8 ~ 7.8
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.24, 11.0), graniteMat);
  plinth.position.set(0, 0.12, -14.7);
  plinth.receiveShadow = true;
  building.add(plinth);

  // 2.1 一层骑楼走廊（4 根带柱础的立柱，走廊内部 z: -12.4 ~ -9.2 完全通透可进入！）
  const pillarXs = [-7.3, -2.45, 2.45, 7.3];
  const pillarZ = -9.6;
  for (const px of pillarXs) {
    // 柱础
    const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.38, 0.66), graniteMat);
    pBase.position.set(px, 0.24 + 0.19, pillarZ);
    pBase.castShadow = true;
    pBase.receiveShadow = true;
    // 柱身
    const pShaft = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.35, 0.46), plasterMat);
    pShaft.position.set(px, 0.24 + 0.38 + 1.675, pillarZ);
    pShaft.castShadow = true;
    pShaft.receiveShadow = true;
    // 柱头
    const pCap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.62), graniteMat);
    pCap.position.set(px, 0.24 + 3.85, pillarZ);
    building.add(pBase, pShaft, pCap);

    // 柱子碰撞体
    colliders.push({
      minX: px - 0.35,
      maxX: px + 0.35,
      minZ: pillarZ - 0.35,
      maxZ: pillarZ + 0.35,
    });
  }

  // 骑楼走廊顶部过梁与木天花板
  const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.42, 0.56), plasterMat);
  frontBeam.position.set(0, 4.18, pillarZ);
  frontBeam.castShadow = true;
  const corridorCeiling = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.18, 3.3), woodMat);
  corridorCeiling.position.set(0, 4.32, -10.85);
  corridorCeiling.receiveShadow = true;
  building.add(frontBeam, corridorCeiling);

  // 走廊吸顶暖光灯
  for (const cx of [-4.8, 0, 4.8]) {
    const downlight = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 12), bulbMat);
    downlight.position.set(cx, 4.21, -10.9);
    building.add(downlight);
  }

  // 2.2 一层真实店面与室内道具（z: -20.0 ~ -12.4）
  // 后墙、左右山墙（带花岗岩勒脚）
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(15.2, 4.1, 0.36), brickMat);
  backWall.position.set(0, 0.24 + 2.05, -19.82);
  backWall.castShadow = true;
  backWall.receiveShadow = true;

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.1, 7.6), brickMat);
  leftWall.position.set(-7.42, 0.24 + 2.05, -16.1);
  leftWall.castShadow = true;

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.1, 7.6), brickMat);
  rightWall.position.set(7.42, 0.24 + 2.05, -16.1);
  rightWall.castShadow = true;

  // 店内地板与暖色内墙
  const shopFloor = new THREE.Mesh(
    new THREE.BoxGeometry(14.5, 0.04, 7.2),
    new THREE.MeshStandardMaterial({ color: 0x78553a, roughness: 0.8 })
  );
  shopFloor.position.set(0, 0.26, -16.1);
  shopFloor.receiveShadow = true;

  // 正面店面隔断（z = -12.4）：中间留 2.6m 宽大门洞，左右是落地玻璃橱窗
  const frontWallL = new THREE.Mesh(new THREE.BoxGeometry(6.1, 1.0, 0.28), graniteMat);
  frontWallL.position.set(-4.35, 0.24 + 0.5, -12.4);
  const frontWallR = new THREE.Mesh(new THREE.BoxGeometry(6.1, 1.0, 0.28), graniteMat);
  frontWallR.position.set(4.35, 0.24 + 0.5, -12.4);

  const glassL = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.3, 0.06), glassMat);
  glassL.position.set(-4.35, 0.24 + 2.15, -12.4);
  const glassR = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.3, 0.06), glassMat);
  glassR.position.set(4.35, 0.24 + 2.15, -12.4);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.85, 0.34), plasterMat);
  lintel.position.set(0, 3.92, -12.4);

  // 店内家具道具（柜台 + 汤锅 + 桌椅 + 暖光吊灯），透过玻璃清晰可见
  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.95, 0.85), woodMat);
  counter.position.set(-4.2, 0.75, -14.2);
  const potMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.85, roughness: 0.25 });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.36, 16), potMat);
  pot.position.set(-3.4, 1.4, -14.2);

  for (const tx of [2.8, 5.2]) {
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.74, 0.9), woodMat);
    table.position.set(tx, 0.63, -14.5);
    building.add(table);
  }
  const shopInteriorLight = new THREE.PointLight(0xffbe6b, 26, 16, 1.4);
  shopInteriorLight.position.set(0, 3.2, -14.5);
  building.add(shopInteriorLight);
  nightPointLights.push(shopInteriorLight);

  building.add(
    backWall,
    leftWall,
    rightWall,
    shopFloor,
    frontWallL,
    frontWallR,
    glassL,
    glassR,
    lintel,
    counter,
    pot
  );

  // 店面主体包围盒碰撞（走廊 -12.4 ~ -9.2 留空可走！）
  colliders.push({ minX: -7.65, maxX: 7.65, minZ: -20.1, maxZ: -12.2 });

  // 2.3 门头木框招牌（「西街老铺 · 面线糊」）与红灯笼
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 128;
  const sCtx = signCanvas.getContext('2d')!;
  sCtx.fillStyle = '#4a1812';
  sCtx.fillRect(0, 0, 512, 128);
  sCtx.strokeStyle = '#d9a441';
  sCtx.lineWidth = 8;
  sCtx.strokeRect(8, 8, 496, 112);
  sCtx.fillStyle = '#fde68a';
  sCtx.font = 'bold 46px "Microsoft YaHei", serif';
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  sCtx.fillText('西街老铺 · 面线糊', 256, 66);

  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissiveMap: signTex,
    emissive: new THREE.Color(0xffd27d),
    emissiveIntensity: 0.45,
    roughness: 0.5,
  });
  emissiveMaterials.push(signMat);

  const signboard = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 0.16), signMat);
  signboard.position.set(0, 3.85, -9.22);
  building.add(signboard);

  // 门口两盏红灯笼
  const redLanternMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xff4422,
    emissiveIntensity: 1.3,
    roughness: 0.5,
  });
  emissiveMaterials.push(redLanternMat);
  for (const lx of [-2.45, 2.45]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 6), woodMat);
    cord.position.set(lx, 3.65, -9.1);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), redLanternMat);
    body.scale.set(1, 0.85, 1);
    body.position.set(lx, 3.32, -9.1);
    building.add(cord, body);
  }

  // 右侧外墙空调外机（接地气的生活细节）
  const acUnit = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.62, 0.34),
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.6 })
  );
  acUnit.position.set(6.2, 3.2, -12.15);
  const acFan = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.04, 16),
    new THREE.MeshStandardMaterial({ color: 0x374151 })
  );
  acFan.rotation.x = Math.PI / 2;
  acFan.position.set(6.05, 3.2, -11.97);
  building.add(acUnit, acFan);

  // 2.4 二层立面（覆盖整个骑楼上方：z: -20.0 ~ -9.4, y: 4.4 ~ 8.3）
  const floor2 = new THREE.Mesh(new THREE.BoxGeometry(15.4, 3.9, 10.6), brickMat);
  floor2.position.set(0, 6.35, -14.7);
  floor2.castShadow = true;
  floor2.receiveShadow = true;
  building.add(floor2);

  // 左右两侧“出砖入石”花岗岩角柱
  for (const cx of [-7.55, 7.55]) {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.9, 10.7), graniteMat);
    corner.position.set(cx, 6.35, -14.7);
    building.add(corner);
  }

  // 二层 3 扇精细百叶木窗 + 窗台
  const winGlowMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0xffc978,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  emissiveMaterials.push(winGlowMat);

  for (const wx of [-4.8, 0, 4.8]) {
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.26), graniteMat);
    sill.position.set(wx, 5.25, -9.32);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.0, 0.12), woodMat);
    frame.position.set(wx, 6.3, -9.35);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.72, 0.14), winGlowMat);
    pane.position.set(wx, 6.3, -9.33);
    building.add(sill, frame, pane);
  }

  // 二层中间挑出小阳台 + 花岗岩栏杆
  const balconySlab = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 1.1), graniteMat);
  balconySlab.position.set(0, 4.45, -8.85);
  balconySlab.castShadow = true;
  const railFront = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 0.14), graniteMat);
  railFront.position.set(0, 5.35, -8.38);
  for (let rx = -2.1; rx <= 2.1; rx += 0.6) {
    const baluster = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.12), graniteMat);
    baluster.position.set(rx, 4.92, -8.38);
    building.add(baluster);
  }
  building.add(balconySlab, railFront);

  // 2.5 斜坡灰瓦屋顶 + 立体瓦脊 + 闽南燕尾脊 (y: 8.3 ~ 11.4)
  const roofH = 2.9;
  const roofSpan = 11.6;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-roofSpan / 2, 0);
  roofShape.lineTo(roofSpan / 2, 0);
  roofShape.lineTo(0, roofH);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 16.0, bevelEnabled: false });
  roofGeo.translate(0, 0, -8.0);
  roofGeo.rotateY(Math.PI / 2);

  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.greyTileMap,
    bumpMap: textures.greyTileBump,
    bumpScale: 0.25,
    color: 0x4b5563,
    roughness: 0.85,
  });
  const roofMesh = new THREE.Mesh(roofGeo, roofMat);
  roofMesh.position.set(0, 8.3, -14.7);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  building.add(roofMesh);

  // 正脊 + 两端高高翘起的闽南燕尾脊
  const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x993224, roughness: 0.72 });
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.36, 0.42), ridgeMat);
  ridge.position.set(0, 8.3 + roofH + 0.1, -14.7);
  building.add(ridge);

  for (const dir of [-1, 1]) {
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.55, 4), ridgeMat);
    tail.position.set(dir * 8.45, 8.3 + roofH + 0.65, -14.7);
    tail.rotation.z = -dir * 0.78;
    building.add(tail);
  }

  group.add(building);

  return { group, colliders, emissiveMaterials, nightPointLights };
}
