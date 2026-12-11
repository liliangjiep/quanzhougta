import * as THREE from 'three';
import { createSharedGltfLoader } from './sharedGltfLoader';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ArchitecturalTextures } from './ProceduralTextures';
import type { ColliderBox } from './SampleBlockBuilder';
import { createFacadeInteriorMaterial } from './FacadeInteriorShader';
import { WetRoadReflector } from './WetRoadReflector';
import type { TrafficSignalSystem } from './TrafficSignalSystem';

interface BoulevardTrafficCar {
  group: THREE.Group;
  dir: 1 | -1;
  laneZ: number;
  baseSpeed: number;
  currentSpeed: number;
  minX: number;
  maxX: number;
}

const CBD_CROSS_XS = [5595, 5811, 6035];
function nearCbdIntersection(x: number, pad = 13.8): boolean {
  return CBD_CROSS_XS.some((cx) => Math.abs(x - cx) < pad);
}

function makeGantrySignTexture(cnTitle: string, enSub: string, arrow = '↑'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#065f46';
  ctx.fillRect(0, 0, 1024, 320);

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 996, 292);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = 'bold 84px "Microsoft YaHei", sans-serif';
  ctx.fillText(cnTitle, 58, 155);

  ctx.fillStyle = '#d1fae5';
  ctx.font = 'bold 34px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.fillText(enSub, 62, 238);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 140px "Microsoft YaHei", sans-serif';
  ctx.fillText(arrow, 895, 205);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createArrowDecalGeo(): THREE.BufferGeometry {
  const shaft = new THREE.BoxGeometry(0.38, 0.016, 3.2);
  shaft.translate(0, 0, 0.75);
  const wingL = new THREE.BoxGeometry(0.34, 0.016, 1.55);
  wingL.rotateY(-0.52);
  wingL.translate(-0.36, 0, -0.85);
  const wingR = new THREE.BoxGeometry(0.34, 0.016, 1.55);
  wingR.rotateY(0.52);
  wingR.translate(0.36, 0, -0.85);
  const merged = mergeGeometries([shaft, wingL, wingR], false)!;
  shaft.dispose();
  wingL.dispose();
  wingR.dispose();
  return merged;
}

/**
 * 泉州东海滨海 CBD 景观大道（1:1 引擎级复刻参考视频与《网上南宁》）：
 * - 雨后湿沥青实时平面镜面反射双向四车道 (WetRoadReflector) + 国标双黄线/白虚线/直行箭头
 * - 横跨车道钢构悬臂指路绿牌 + 现代弧臂路灯 + 发光青绿玻璃公交候车亭
 * - Blender 5.3 精雕摩天楼群（156m连续回转肋柱春笋塔 + L型错层甲级写字楼群 + 立柱分隔商业裙楼）+ 3D 假室内视差着色器
 * - Blender 自然分枝叶片簇行道树阵 + Blender 曲面流线轿跑双向亮灯车流
 */
export class QuanzhouShowcaseBoulevard {
  public readonly group = new THREE.Group();
  public readonly colliders: ColliderBox[] = [];
  public readonly wetReflector: WetRoadReflector;
  private cars: BoulevardTrafficCar[] = [];
  private treeSlots: THREE.Group[] = [];

  constructor(textures: ArchitecturalTextures, getElevation: (x: number, z: number) => number) {
    this.group.name = 'QuanzhouShowcaseBoulevard';
    const baseY = getElevation(5700, 2590);

    const asphalt = textures.asphaltRoadMap.clone();
    asphalt.needsUpdate = true;
    const wetRough = textures.wetRoadRoughnessMap.clone();
    wetRough.needsUpdate = true;

    this.wetReflector = new WetRoadReflector({
      width: 20,
      length: 920,
      centerX: 5695,
      centerZ: 2590,
      surfaceY: baseY + 0.22,
      asphaltMap: asphalt,
      wetRoughnessMap: wetRough,
    });
    this.group.add(this.wetReflector.mesh);

    this.buildRoadBedAndMarkings(textures, baseY);
    this.buildOverheadGantrySigns(baseY);
    this.buildStreetFurnitureAndLamps(baseY);
    this.buildSkylineEnsemble(baseY);
    this.buildTreeAvenue(textures, baseY);
    this.buildActiveTrafficCars(baseY);
  }

  public setTimeOfDay(time: 'day' | 'sunset' | 'night') {
    if (time === 'day') {
      this.wetReflector.syncAtmosphere(0xcbdceb, 0.00026, 0.64);
    } else if (time === 'sunset') {
      this.wetReflector.syncAtmosphere(0xc99f86, 0.00042, 0.76);
    } else {
      this.wetReflector.syncAtmosphere(0x0b1633, 0.00045, 0.82);
    }
  }

  private buildRoadBedAndMarkings(textures: ArchitecturalTextures, baseY: number) {
    const startX = 5235;
    const endX = 6155;
    const len = endX - startX;
    const cx = (startX + endX) * 0.5;
    const cz = 2590;
    const roadW = 20;

    // 底层结构路基（防边缘缝隙漏光）
    const bed = new THREE.Mesh(
      new THREE.BoxGeometry(len, 0.20, roadW + 0.4),
      new THREE.MeshStandardMaterial({ color: 0x181e26, roughness: 0.8 })
    );
    bed.position.set(cx, baseY + 0.10, cz);
    bed.userData.excludePlanarReflection = true;
    this.group.add(bed);

    // 两侧凸起灰白花岗岩路缘石与宽阔步行街广场砖
    const swTex = textures.sidewalkTileMap.clone();
    swTex.needsUpdate = true;
    swTex.repeat.set(190, 6);
    const swMat = new THREE.MeshStandardMaterial({
      map: swTex,
      color: 0x9ca3af,
      roughness: 0.54,
      metalness: 0.08,
    });
    const curbMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.45 });

    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(len, 0.34, 0.45), curbMat);
      curb.position.set(cx, baseY + 0.17, cz + side * (roadW * 0.5 + 0.22));
      // 铺满人行道直至建筑柱廊基座（消除草地裸露断层！）
      const sw = new THREE.Mesh(new THREE.BoxGeometry(len, 0.32, 34.0), swMat);
      sw.position.set(cx, baseY + 0.16, cz + side * (roadW * 0.5 + 17.2));
      sw.receiveShadow = true;
      this.group.add(curb, sw);
    }

    // 中央国标双黄实线（在十字路口中心自动断开，符合真实城市交规标线！）
    const yellowMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.24,
      roughness: 0.32,
    });
    const yellowSegs: [number, number][] = [
      [startX, 5581.2],
      [5608.8, 5797.2],
      [5824.8, 6021.2],
      [6048.8, endX],
    ];
    for (const [sx0, sx1] of yellowSegs) {
      const slen = sx1 - sx0;
      const scx = (sx0 + sx1) * 0.5;
      for (const zOff of [-0.25, 0.25]) {
        const yLine = new THREE.Mesh(new THREE.BoxGeometry(slen, 0.015, 0.15), yellowMat);
        yLine.position.set(scx, baseY + 0.232, cz + zOff);
        yLine.userData.excludePlanarReflection = true;
        this.group.add(yLine);
      }
    }

    // 车道白色分道虚线 + 路边白实线 + 地面国标直行导向大箭头 ↑（均自动避让十字路口盒区）
    const whiteMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.12,
      roughness: 0.32,
    });
    const whiteGeos: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      for (const [sx0, sx1] of yellowSegs) {
        const edgeLine = new THREE.BoxGeometry(sx1 - sx0, 0.015, 0.15);
        edgeLine.translate((sx0 + sx1) * 0.5, baseY + 0.232, cz + side * (roadW * 0.5 - 0.48));
        whiteGeos.push(edgeLine);
      }

      for (let x = startX + 8; x < endX - 8; x += 11) {
        if (nearCbdIntersection(x, 15.5)) continue;
        const dash = new THREE.BoxGeometry(4.4, 0.015, 0.15);
        dash.translate(x, baseY + 0.232, cz + side * 4.8);
        whiteGeos.push(dash);
      }
    }

    const baseArrow = createArrowDecalGeo();
    for (let x = startX + 52; x < endX - 40; x += 58) {
      if (!nearCbdIntersection(x, 18.5)) {
        for (const laneZ of [2.4, 7.2]) {
          const a1 = baseArrow.clone();
          a1.rotateY(-Math.PI / 2);
          a1.translate(x, baseY + 0.232, cz + laneZ);
          whiteGeos.push(a1);
        }
      }
      if (!nearCbdIntersection(x + 26, 18.5)) {
        for (const laneZ of [-2.4, -7.2]) {
          const a2 = baseArrow.clone();
          a2.rotateY(Math.PI / 2);
          a2.translate(x + 26, baseY + 0.232, cz + laneZ);
          whiteGeos.push(a2);
        }
      }
    }
    baseArrow.dispose();

    const mergedWhite = mergeGeometries(whiteGeos, false);
    for (const g of whiteGeos) g.dispose();
    if (mergedWhite) {
      const whiteMesh = new THREE.Mesh(mergedWhite, whiteMat);
      whiteMesh.userData.excludePlanarReflection = true;
      this.group.add(whiteMesh);
    }
  }

  private buildOverheadGantrySigns(baseY: number) {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 });
    const signs = [
      { x: 5556, cn: '东海泰禾广场', en: 'DONGHAI TAIHE PLAZA', arrow: '↑' },
      { x: 5772, cn: '泉州之眼摩天轮', en: 'QUANZHOU EYE FERRIS WHEEL', arrow: '↑' },
      { x: 5992, cn: '泉州湾跨海大桥', en: 'QUANZHOU BAY BRIDGE  2km', arrow: '↗' },
    ];

    for (const s of signs) {
      const g = new THREE.Group();
      g.position.set(s.x, baseY, 2590);

      const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.29, 8.8, 14), steelMat);
      postR.position.set(0, 4.4, 10.9);
      postR.castShadow = true;

      // 桁架式双横梁悬臂结构
      const beamTop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 13.6), steelMat);
      beamTop.position.set(0, 8.25, 4.4);
      const beamBot = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.30, 13.6), steelMat);
      beamBot.position.set(0, 6.55, 4.4);

      const tex = makeGantrySignTexture(s.cn, s.en, s.arrow);
      const boardMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.28,
        roughness: 0.32,
      });
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.85, 9.4), boardMat);
      board.position.set(-0.20, 7.4, 4.45);
      board.castShadow = true;

      g.add(postR, beamTop, beamBot, board);
      this.group.add(g);
    }
  }

  private buildStreetFurnitureAndLamps(baseY: number) {
    // 1. 两侧弧形现代挑臂路灯（每隔 26m 对称布置，复刻视频马路两侧高挑银灰路灯杆）
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.24 });
    const lampGlow = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xffe4b5,
      emissiveIntensity: 2.2,
    });

    const poleGeos: THREE.BufferGeometry[] = [];
    const glowGeos: THREE.BufferGeometry[] = [];
    for (let x = 5260; x <= 6110; x += 26) {
      if (nearCbdIntersection(x, 14.5)) continue;
      for (const side of [-1, 1]) {
        const pz = 2590 + side * 10.75;
        const shaft = new THREE.CylinderGeometry(0.08, 0.13, 8.4, 8);
        shaft.translate(x, baseY + 4.2, pz);
        poleGeos.push(shaft);

        const arm = new THREE.BoxGeometry(0.10, 0.10, 2.3);
        arm.rotateX(side * 0.22);
        arm.translate(x, baseY + 8.35, pz - side * 1.05);
        poleGeos.push(arm);

        const head = new THREE.BoxGeometry(0.36, 0.08, 0.65);
        head.translate(x, baseY + 8.48, pz - side * 2.05);
        glowGeos.push(head);
      }
    }
    const mergedPoles = mergeGeometries(poleGeos, false);
    const mergedGlows = mergeGeometries(glowGeos, false);
    for (const g of poleGeos) g.dispose();
    for (const g of glowGeos) g.dispose();
    if (mergedPoles) this.group.add(new THREE.Mesh(mergedPoles, poleMat));
    if (mergedGlows) this.group.add(new THREE.Mesh(mergedGlows, lampGlow));

    // 2. 右侧人行道现代青绿发光玻璃公交候车亭（1:1 复刻参考视频 00:00 右侧人行道青色公交站台！）
    const shelterFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.28 });
    const adBoxMat = new THREE.MeshStandardMaterial({
      color: 0x5eead4,
      emissive: 0x14b8a6,
      emissiveIntensity: 1.55,
      roughness: 0.2,
    });
    const shelterGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x99f6e4,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.45,
    });

    for (const sx of [5538, 5672, 5842]) {
      const sh = new THREE.Group();
      sh.position.set(sx, baseY + 0.32, 2604.2);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.16, 2.1), shelterFrameMat);
      roof.position.y = 3.05;
      const backGlass = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.5, 0.08), shelterGlassMat);
      backGlass.position.set(-0.8, 1.55, 0.82);
      const adPanel = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.35, 0.22), adBoxMat);
      adPanel.position.set(2.35, 1.52, 0.75);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.48), shelterFrameMat);
      bench.position.set(-0.8, 0.56, 0.45);
      sh.add(roof, backGlass, adPanel, bench);
      this.group.add(sh);
    }
  }

  private buildSkylineEnsemble(baseY: number) {
    const loader = createSharedGltfLoader();

    // 为高精度摩天楼玻璃主体注入深钢青蓝 3D 假室内视差着色器（1:1 对标参考视频蓝青色通透玻璃幕墙）
    const bambooFacade = createFacadeInteriorMaterial({
      tintHex: 0x266391,
      enableGroundShop: false,
      envMapIntensity: 1.35,
    });
    const officeFacadeBlue = createFacadeInteriorMaterial({
      tintHex: 0x22557d,
      enableGroundShop: false,
      envMapIntensity: 1.3,
    });
    const officeFacadeSteel = createFacadeInteriorMaterial({
      tintHex: 0x2f698a,
      enableGroundShop: false,
      envMapIntensity: 1.3,
    });

    const upgradeTowerMaterials = (root: THREE.Object3D, facadeMat: THREE.Material) => {
      root.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
        const n = m.name;
        if (
          n.includes('GlassFacade_BambooBody') ||
          n.includes('GlassFacade_HQVolumes') ||
          n.includes('GlassFacade_TwinTowers')
        ) {
          m.material = facadeMat;
        }
      });
    };

    // 1. 核心地标：海丝金融塔（置于右侧中景 x=5695，略收高度比例使柔美收尖皇冠塔顶完整收入追尾镜头，1:1 复刻视频春笋构图！）
    void loader.loadAsync('/models/cbd-bamboo-tower.glb').then((gltf) => {
      const mainBamboo = gltf.scene;
      upgradeTowerMaterials(mainBamboo, bambooFacade.material);
      mainBamboo.position.set(5695, baseY, 2637);
      mainBamboo.scale.set(0.92, 0.80, 0.92);
      this.group.add(mainBamboo);

      // 远景天际线副塔
      const farBamboo = mainBamboo.clone(true);
      farBamboo.position.set(6045, baseY, 2642);
      farBamboo.scale.set(0.82, 0.72, 0.82);
      this.group.add(farBamboo);
    }).catch(() => {});
    this.colliders.push({ minX: 5695 - 16, maxX: 5695 + 16, minZ: 2637 - 16, maxZ: 2637 + 16 });

    // 2. 右侧（滨海 CBD 商务区侧）错层甲级玻璃写字楼群 + 左侧开阔滨海林荫海岸天际线（1:1 复刻参考视频左开阔金杏晚霞、右摩天楼簇构图！）
    const hqPlacements: { x: number; z: number; rotY: number; sy: number; sxz: number; altMat?: boolean }[] = [
      // 道路右侧第一排错层玻璃大厦群（春笋前后错落簇拥）
      { x: 5562, z: 2639, rotY: Math.PI, sy: 0.72, sxz: 0.94 },
      { x: 5628, z: 2640, rotY: Math.PI, sy: 0.86, sxz: 0.98, altMat: true },
      { x: 5776, z: 2639, rotY: Math.PI, sy: 0.92, sxz: 1.0 },
      { x: 5918, z: 2640, rotY: Math.PI, sy: 0.80, sxz: 0.96, altMat: true },
      // 右侧第二排纵深摩天楼群（营造饱满 CBD 天际线层次）
      { x: 5602, z: 2684, rotY: Math.PI, sy: 0.98, sxz: 1.02, altMat: true },
      { x: 5748, z: 2688, rotY: Math.PI, sy: 1.06, sxz: 1.04 },
      { x: 5885, z: 2685, rotY: Math.PI, sy: 0.94, sxz: 1.0 },
      // 左侧仅在远景偏北保留稀疏低矮天际轮廓，把左上方大片金杏色晚霞天空完整留出来！
      { x: 5890, z: 2515, rotY: 0, sy: 0.58, sxz: 0.92, altMat: true },
      { x: 6030, z: 2518, rotY: 0, sy: 0.68, sxz: 0.95 },
    ];

    void loader.loadAsync('/models/cbd-stepped-hq.glb').then((gltf) => {
      const protoA = gltf.scene;
      const protoB = gltf.scene.clone(true);
      upgradeTowerMaterials(protoA, officeFacadeBlue.material);
      upgradeTowerMaterials(protoB, officeFacadeSteel.material);

      for (const p of hqPlacements) {
        const inst = (p.altMat ? protoB : protoA).clone(true);
        inst.position.set(p.x, baseY, p.z);
        inst.rotation.y = p.rotY;
        inst.scale.set(p.sxz, p.sy, p.sxz);
        this.group.add(inst);
      }
    }).catch(() => {});

    for (const p of hqPlacements) {
      this.colliders.push({ minX: p.x - 20, maxX: p.x + 20, minZ: p.z - 14, maxZ: p.z + 14 });
    }

    // 3. 右侧商业裙楼双子综合写字楼穿插排布
    const twinPlacements: { x: number; z: number; rotY: number; sy: number }[] = [
      { x: 5495, z: 2641, rotY: Math.PI, sy: 0.72 },
      { x: 5846, z: 2640, rotY: Math.PI, sy: 0.86 },
      { x: 5988, z: 2641, rotY: Math.PI, sy: 0.78 },
      { x: 5960, z: 2518, rotY: 0, sy: 0.65 },
    ];

    void loader.loadAsync('/models/cbd-twin-podium-tower.glb').then((gltf) => {
      const proto = gltf.scene;
      upgradeTowerMaterials(proto, officeFacadeSteel.material);
      for (const p of twinPlacements) {
        const inst = proto.clone(true);
        inst.position.set(p.x, baseY, p.z);
        inst.rotation.y = p.rotY;
        inst.scale.set(1.0, p.sy, 1.0);
        this.group.add(inst);
      }
    }).catch(() => {});

    for (const p of twinPlacements) {
      this.colliders.push({ minX: p.x - 21, maxX: p.x + 21, minZ: p.z - 14, maxZ: p.z + 14 });
    }
  }

  private buildTreeAvenue(_textures: ArchitecturalTextures, baseY: number) {
    // 沿人行道树池每隔 13.5m 布置 Blender 自然分枝 + 多层镂空叶片簇行道树
    const pitMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.8 });
    const pitGeos: THREE.BufferGeometry[] = [];

    let idx = 0;
    for (let x = 5265; x <= 6115; x += 13.5) {
      if (nearCbdIntersection(x, 14.5)) continue;
      for (const side of [-1, 1]) {
        const tz = 2590 + side * 12.1;
        const pit = new THREE.BoxGeometry(1.5, 0.06, 1.5);
        pit.translate(x, baseY + 0.33, tz);
        pitGeos.push(pit);

        const slot = new THREE.Group();
        slot.position.set(x, baseY + 0.30, tz);
        slot.rotation.y = (idx * 1.37) % (Math.PI * 2);
        const sc = 0.92 + (idx % 5) * 0.06;
        slot.scale.set(sc, sc * (0.95 + (idx % 3) * 0.05), sc);
        this.group.add(slot);
        this.treeSlots.push(slot);
        idx++;
      }
    }
    const mergedPits = mergeGeometries(pitGeos, false);
    for (const g of pitGeos) g.dispose();
    if (mergedPits) this.group.add(new THREE.Mesh(mergedPits, pitMat));

    void createSharedGltfLoader().loadAsync('/models/lush-street-tree.glb').then((gltf) => {
      const proto = gltf.scene;
      proto.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
          const mat = m.material as THREE.MeshStandardMaterial;
          if (m.name.includes('Leaf')) {
            mat.alphaTest = 0.4;
            mat.side = THREE.DoubleSide;
            mat.transparent = false;
            mat.needsUpdate = true;
          }
        }
      });
      for (const slot of this.treeSlots) {
        slot.add(proto.clone(true));
      }
    }).catch(() => {});
  }

  private buildActiveTrafficCars(baseY: number) {
    // 双向流线曲面轿跑车流（含左侧迎面驶来的酒红轿跑 + 右侧前方珍珠白轿跑，1:1 复刻视频 00:00 构图！）
    const configs: { x: number; laneZ: number; dir: 1 | -1; speed: number; color: number }[] = [
      // 对向迎面来车 (-X 西行，亮雪白前大灯并在湿路面形成清晰光柱倒影)
      { x: 5518, laneZ: -2.4, dir: -1, speed: 18, color: 0x9f1239 }, // 酒红金属漆迎面轿跑
      { x: 5645, laneZ: -7.2, dir: -1, speed: 16, color: 0xf8fafc },
      { x: 5775, laneZ: -2.4, dir: -1, speed: 21, color: 0x475569 },
      { x: 5915, laneZ: -7.2, dir: -1, speed: 19, color: 0x1e40af },
      { x: 6045, laneZ: -2.4, dir: -1, speed: 20, color: 0xe2e8f0 },
      // 同向东行车流 (+X 东行，亮贯穿式红尾灯)
      { x: 5542, laneZ: 7.2, dir: 1, speed: 15, color: 0xf8fafc },   // 右前方珍珠白轿跑
      { x: 5685, laneZ: 2.4, dir: 1, speed: 18, color: 0x94a3b8 },
      { x: 5820, laneZ: 7.2, dir: 1, speed: 16, color: 0x334155 },
      { x: 5960, laneZ: 2.4, dir: 1, speed: 20, color: 0xf1f5f9 },
      { x: 5380, laneZ: 7.2, dir: 1, speed: 17, color: 0x0284c7 },
    ];

    for (const cfg of configs) {
      const holder = new THREE.Group();
      holder.position.set(cfg.x, baseY + 0.22, 2590 + cfg.laneZ);
      // traffic-sedan.glb 本地 +Z 为车头：东行(+X) 旋转 +PI/2，西行(-X) 旋转 -PI/2
      holder.rotation.y = cfg.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      this.group.add(holder);
      this.cars.push({
        group: holder,
        dir: cfg.dir,
        laneZ: cfg.laneZ,
        baseSpeed: cfg.speed,
        currentSpeed: cfg.speed,
        minX: 5250,
        maxX: 6130,
      });
    }

    void createSharedGltfLoader().loadAsync('/models/traffic-sedan.glb').then((gltf) => {
      const proto = gltf.scene;
      this.cars.forEach((carItem, idx) => {
        const col = configs[idx].color;
        const inst = proto.clone(true);
        inst.traverse((c) => {
          const m = c as THREE.Mesh;
          if (m.isMesh) {
            m.castShadow = true;
            m.receiveShadow = true;
            if (m.name.includes('Car_Paint')) {
              m.material = new THREE.MeshPhysicalMaterial({
                color: col,
                metalness: 0.48,
                roughness: 0.14,
                clearcoat: 1.0,
                clearcoatRoughness: 0.06,
                envMapIntensity: 1.75,
              });
            }
          }
        });
        carItem.group.add(inst);
      });
    }).catch(() => {});
  }

  public update(dt: number, signalSystem?: TrafficSignalSystem) {
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      const cx = c.group.position.x;
      const cz = 2590 + c.laneZ;

      let mustStopDist = Infinity;

      // 1. 检测前方路口红/黄灯停止线
      if (signalSystem) {
        const stopX = signalSystem.getEastWestRedStopLine(cx, cz, c.dir);
        if (stopX !== null) {
          const distToLine = (stopX - cx) * c.dir - 2.8;
          if (distToLine > -1.2 && distToLine < mustStopDist) {
            mustStopDist = Math.max(0, distToLine);
          }
        }
      }

      // 2. 检测同车道前车距离，防止等红灯时追尾穿模
      for (let j = 0; j < this.cars.length; j++) {
        if (i === j) continue;
        const other = this.cars[j];
        if (other.dir !== c.dir || Math.abs(other.laneZ - c.laneZ) > 0.8) continue;
        const gap = (other.group.position.x - cx) * c.dir - 7.4;
        if (gap > -4.0 && gap < 32 && gap < mustStopDist) {
          mustStopDist = Math.max(0, gap);
        }
      }

      // 平顺加减速控制
      if (mustStopDist < 24) {
        const desiredSpeed = mustStopDist < 0.35 ? 0 : Math.min(c.baseSpeed, mustStopDist * 0.85);
        if (c.currentSpeed > desiredSpeed) {
          c.currentSpeed = Math.max(desiredSpeed, c.currentSpeed - 22 * dt);
        } else {
          c.currentSpeed = Math.min(desiredSpeed, c.currentSpeed + 12 * dt);
        }
      } else {
        c.currentSpeed = Math.min(c.baseSpeed, c.currentSpeed + 14 * dt);
      }

      c.group.position.x += c.dir * c.currentSpeed * dt;
      if (c.dir === 1 && c.group.position.x > c.maxX) c.group.position.x = c.minX;
      if (c.dir === -1 && c.group.position.x < c.minX) c.group.position.x = c.maxX;
    }
  }

  public dispose() {
    this.wetReflector.dispose();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) m.geometry.dispose();
    });
  }
}
