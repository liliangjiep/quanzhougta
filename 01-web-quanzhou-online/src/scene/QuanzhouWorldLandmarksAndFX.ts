import * as THREE from 'three';
import { createSharedGltfLoader } from './sharedGltfLoader';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ArchitecturalTextures } from './ProceduralTextures';

export interface WorldInteractSpot {
  id: string;
  label: string;
  promptText: string;
  x: number;
  z: number;
  radius: number;
  kind: 'mianxianhu_stall' | 'incense' | 'fountain';
}

interface FountainJet {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  ring: number;
  phase: number;
}

interface SkyLantern {
  group: THREE.Group;
  speedY: number;
  swayPhase: number;
  age: number;
}

interface FireworkBurst {
  points: THREE.Points;
  velocities: Float32Array;
  age: number;
  maxAge: number;
}

function makePlaqueTexture(title: string, sub: string, bgHex = '#450a0a', borderHex = '#fbbf24'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);

  ctx.fillStyle = '#fef3c7';
  ctx.textAlign = 'center';
  ctx.font = 'bold 48px "Microsoft YaHei", serif';
  ctx.fillText(title, 256, 78);

  ctx.fillStyle = '#fcd34d';
  ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
  ctx.fillText(sub, 256, 124);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 1:1 真实坐标全城地标院落精修、道路桥梁无缝接驳、江滨音乐喷泉、3D 烟花孔明灯与面线糊摊位系统
 * - 彻底修复原 QuanzhouCompactCity 未挂载导致的烟花/孔明灯/香炉/喷泉/面线糊摊不可见问题
 * - 补齐开元寺紫云石埕红墙大院、晋江大桥南岸下桥引坡、洛阳桥南北石阶与蔡襄牌坊、蟳埔渔港栈桥渔船与滨海连接公路、清源山进山接驳道
 */
export class QuanzhouWorldLandmarksAndFX {
  public readonly group = new THREE.Group();
  public readonly interactables: WorldInteractSpot[] = [];

  private fountainJets: FountainJet[] = [];
  private skyLanterns: SkyLantern[] = [];
  private fireworks: FireworkBurst[] = [];
  private fishingBoats: { group: THREE.Group; baseY: number; phase: number }[] = [];
  private steamRings: THREE.Mesh[] = [];
  private loader = createSharedGltfLoader();

  constructor(
    textures: ArchitecturalTextures,
    private getElevation: (x: number, z: number) => number
  ) {
    this.group.name = 'QuanzhouWorldLandmarksAndFX';

    this.buildKaiyuanTempleCompound(textures);
    this.buildMianxianhuStall(-416, -125, 0, 'stall_west_street', '西街古早味·老泉州面线糊排档');
    this.buildMianxianhuStall(7306, 2224, 0.35, 'stall_xunpu_harbor', '蟳埔渔港·鲜蚝海鲜面线糊夜市摊');
    this.buildJinjiangBridgeSouthRamp();
    this.buildLuoyangBridgePlazas(textures);
    this.buildXunpuHarborVillageAndRoad(textures);
    this.buildQingyuanLaojunApproach(textures);
    this.buildWandaRiversideFountain(textures);
    this.mountScenicXiaobaiAndRiverBoats();
  }

  /**
   * 在泉州钟楼与西街口停放精致「泉州小白」敞篷观光车，并在晋江大桥、洛阳古桥江面布置闽南彩绘翘头渔船
   */
  private mountScenicXiaobaiAndRiverBoats() {
    void this.loader.loadAsync('/models/quanzhou-xiaobai.glb').then((gltf) => {
      const spots: [number, number, number][] = [
        [26, -5.2, -Math.PI / 2], // 钟楼东街口候客小白
        [-388, -121.5, -Math.PI / 2], // 西街紫云屏广场候客小白
        [7348, 2170, -0.25], // 蟳埔民俗村牌坊口观光小白
      ];
      for (const [x, z, ry] of spots) {
        const xb = gltf.scene.clone(true);
        xb.position.set(x, this.getElevation(x, z) + 0.16, z);
        xb.rotation.y = ry;
        xb.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        this.group.add(xb);
      }
    }).catch(() => {});

    void this.loader.loadAsync('/models/minnan-fishing-boat.glb').then((gltf) => {
      const riverBoats: [number, number, number][] = [
        [3055, 2295, 1.35], // 晋江大桥西侧江面
        [3175, 2345, -1.45], // 晋江大桥东侧江面
        [8782, -4265, 1.48], // 北宋洛阳古桥西侧洛阳江面
        [8848, -4288, -1.62], // 北宋洛阳古桥东侧洛阳江面
      ];
      for (let i = 0; i < riverBoats.length; i++) {
        const [bx, bz, ry] = riverBoats[i];
        const boat = gltf.scene.clone(true);
        boat.position.set(bx, 0.24, bz);
        boat.rotation.y = ry;
        boat.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) c.castShadow = true;
        });
        this.group.add(boat);
        this.fishingBoats.push({ group: boat, baseY: 0.24, phase: i * 1.7 });
      }
    }).catch(() => {});
  }

  /**
   * 1. 开元寺紫云大院（花岗岩条石大拜庭 + 闽南红砖围墙 + 发光紫云宝鼎香炉 + 东西塔须弥护栏）
   */
  private buildKaiyuanTempleCompound(textures: ArchitecturalTextures) {
    const baseY = this.getElevation(-454, -205);
    const compound = new THREE.Group();
    compound.position.set(-454, baseY, -210);

    const stoneTex = textures.stoneRoadMap.clone();
    stoneTex.needsUpdate = true;
    stoneTex.repeat.set(28, 22);
    const courtyardMat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: 0xbab5ad,
      roughness: 0.8,
    });
    const redWallMat = new THREE.MeshStandardMaterial({
      map: textures.redBrickMap,
      color: 0x991b1b,
      roughness: 0.72,
    });
    const roofTileMat = new THREE.MeshStandardMaterial({
      color: 0x374151,
      roughness: 0.75,
    });
    const graniteMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.65 });
    const bronzeGlow = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      metalness: 0.75,
      roughness: 0.3,
      emissive: 0xf97316,
      emissiveIntensity: 0.65,
    });

    // 236m x 168m 泉州白石板大院地坪
    const floor = new THREE.Mesh(new THREE.BoxGeometry(236, 0.24, 168), courtyardMat);
    floor.position.set(0, 0.08, 0);
    floor.receiveShadow = true;
    compound.add(floor);

    // 红砖宫墙（南侧中央留出 32m 宽紫云山门通道）
    const wallGeos: THREE.BufferGeometry[] = [];
    const capGeos: THREE.BufferGeometry[] = [];
    const pushWall = (w: number, d: number, x: number, z: number) => {
      const wg = new THREE.BoxGeometry(w, 3.4, d);
      wg.translate(x, 1.7, z);
      wallGeos.push(wg);
      const cg = new THREE.BoxGeometry(w + 0.5, 0.38, d + 0.5);
      cg.translate(x, 3.55, z);
      capGeos.push(cg);
    };
    pushWall(236, 0.8, 0, -83.5); // 北院墙
    pushWall(0.8, 168, -117.5, 0); // 西院墙
    pushWall(0.8, 168, 117.5, 0); // 东院墙
    pushWall(98, 0.8, -68.5, 83.5); // 南院墙西段
    pushWall(98, 0.8, 68.5, 83.5); // 南院墙东段

    const mergedWalls = mergeGeometries(wallGeos, false);
    const mergedCaps = mergeGeometries(capGeos, false);
    for (const g of wallGeos) g.dispose();
    for (const g of capGeos) g.dispose();
    if (mergedWalls) compound.add(new THREE.Mesh(mergedWalls, redWallMat));
    if (mergedCaps) compound.add(new THREE.Mesh(mergedCaps, roofTileMat));

    // 东西双塔八角花岗岩拜台基座（东塔 dx = +90.5, dz = +9.6；西塔 dx = -91.2, dz = +9.6）
    for (const tx of [-91.2, 90.5]) {
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 17.8, 0.55, 8), graniteMat);
      plinth.position.set(tx, 0.32, 9.6);
      plinth.receiveShadow = true;
      compound.add(plinth);
    }

    // 中轴拜庭紫云青铜大香炉 (-454, -180)
    const censer = new THREE.Group();
    censer.position.set(0, 0.2, 30);
    const basePed = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 0.45, 12), graniteMat);
    basePed.position.y = 0.22;
    const cauldron = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.05, 1.35, 16), bronzeGlow);
    cauldron.position.y = 1.1;
    const ember = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.15, 16),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xff5500, emissiveIntensity: 2.6 })
    );
    ember.position.y = 1.75;
    censer.add(basePed, cauldron, ember);
    compound.add(censer);

    this.group.add(compound);
    this.interactables.push({
      id: 'kaiyuan_incense',
      label: '开元寺紫云宝鼎香炉',
      promptText: '按 [E] 在「开元寺大雄宝殿前香炉」上香祈福（+15经验）',
      x: -454,
      z: -180,
      radius: 13,
      kind: 'incense',
    });
  }

  /**
   * 2. 泉州特色古早味面线糊街头大排档（采用 Blender 5.3 飞檐弧面青瓦木构小吃亭精模 + 摆摊加料互动！）
   */
  private buildMianxianhuStall(x: number, z: number, rotY: number, id: string, title: string) {
    const baseY = this.getElevation(x, z);
    const g = new THREE.Group();
    g.position.set(x, baseY, z);
    g.rotation.y = rotY;

    void this.loader.loadAsync('/models/minnan-street-stall.glb').then((gltf) => {
      const stall = gltf.scene;
      stall.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      g.add(stall);
    }).catch(() => {});

    // 汤锅升腾热气光圈
    const steam = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.34, 18),
      new THREE.MeshBasicMaterial({
        color: 0xfffbeb,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    steam.rotation.x = -Math.PI / 2;
    steam.position.set(-0.75, 1.65, 0.05);
    this.steamRings.push(steam);

    const signTex = makePlaqueTexture('古早味面线糊 · 摆摊', '醋肉 · 卤大肠 · 蟳埔海蛎 · 油条');
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(4.1, 0.82, 0.16),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color(0xffe4b5),
        emissiveIntensity: 0.85,
      })
    );
    signBoard.position.set(0, 2.86, 1.15);

    g.add(steam, signBoard);
    this.group.add(g);

    this.interactables.push({
      id,
      label: title,
      promptText: `按 [E] 在「${title}」摆摊加料卖面线糊赚钱（或按 Z 接外卖）`,
      x,
      z,
      radius: 11,
      kind: 'mianxianhu_stall',
    });
  }

  /**
   * 3. 晋江大桥南岸下桥引坡补齐（与 bridge.glb 南端 z=2424, y=6.8m 毫米级平顺衔接，实现南北双向通车）
   */
  private buildJinjiangBridgeSouthRamp() {
    // bridge.glb 挂载于 (3110, 0.3, 2198), 主桥面南端 z=2424 (顶面 y=6.82m) 平顺下接 z=2458 南岸立交路面 (顶面 y=1.82m)
    const dropH = 5.0;
    const rampLen = Math.hypot(34, dropH);
    const pitch = Math.atan2(dropH, 34);
    const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.55 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.7 });

    const rampGroup = new THREE.Group();
    rampGroup.position.set(3110, 4.05, 2441);
    rampGroup.rotation.x = pitch;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.55, rampLen), asphaltMat);
    rampGroup.add(deck);
    for (const sx of [-7.1, 7.1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.95, rampLen), concreteMat);
      rail.position.set(sx, 0.55, 0);
      rampGroup.add(rail);
    }
    this.group.add(rampGroup);
  }

  /**
   * 4. 北宋洛阳古桥（万安桥）南北桥头条石踏道斜坡 + 蔡襄祠石牌坊与洛阳古街红砖骑楼
   */
  private buildLuoyangBridgePlazas(textures: ArchitecturalTextures) {
    // luoyang-bridge.glb 挂载于 (8814, 0.0, -4275), rotY = 0 -> 桥面 z ∈ [-4335, -4215], 顶高 y = 3.65m
    const stoneMat = new THREE.MeshStandardMaterial({
      map: textures.stoneRoadMap,
      color: 0x9ca3af,
      roughness: 0.85,
    });
    const redWoodMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.7 });

    // 南北两端精确顶点对齐引桥斜坡（绕 +X 旋转 +pitch 使 +Z 端向下、-Z 端向上，南端 dir=+1 用 +pitch，北端 dir=-1 用 -pitch！）
    const slopeLen = Math.hypot(20, 2.13);
    const pitch = Math.atan2(2.13, 20);
    for (const dir of [-1, 1]) {
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.60, slopeLen), stoneMat);
      ramp.position.set(8814, 2.28, -4275 + dir * 70);
      ramp.rotation.x = dir * pitch;
      this.group.add(ramp);
    }

    // 南桥头古街石板广场 + 蔡襄纪念牌坊 + 洛阳桥头宋风红砖骑楼古铺
    const southPlaza = new THREE.Mesh(new THREE.BoxGeometry(72, 0.25, 56), stoneMat);
    southPlaza.position.set(8814, 1.52, -4168);
    southPlaza.receiveShadow = true;
    const northPlaza = new THREE.Mesh(new THREE.BoxGeometry(56, 0.25, 42), stoneMat);
    northPlaza.position.set(8814, 1.52, -4382);
    const linkStreet = new THREE.Mesh(new THREE.BoxGeometry(360, 0.22, 12), stoneMat);
    linkStreet.position.set(8645, 1.52, -4172);
    this.group.add(southPlaza, northPlaza, linkStreet);

    void this.loader.loadAsync('/models/west-qilou.glb').then((gltf) => {
      const spots: [number, number, number][] = [
        [8792, -4166, Math.PI / 2],
        [8792, -4182, Math.PI / 2],
        [8836, -4166, -Math.PI / 2],
        [8836, -4182, -Math.PI / 2],
      ];
      for (const [qx, qz, ry] of spots) {
        const ql = gltf.scene.clone(true);
        ql.position.set(qx, 1.62, qz);
        ql.rotation.y = ry;
        ql.scale.setScalar(0.92);
        this.group.add(ql);
      }
    }).catch(() => {});

    // 宋代四柱三间石牌坊（立于南岸引桥南口 -4192，净宽穿过引桥道）
    const arch = new THREE.Group();
    arch.position.set(8814, 1.6, -4190);
    for (const px of [-5.2, 5.2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.2, 0.55), stoneMat);
      col.position.set(px, 3.1, 0);
      arch.add(col);
    }
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.75, 0.85), redWoodMat);
    topBeam.position.set(0, 6.2, 0);
    const plaqueTex = makePlaqueTexture('万安桥 · 洛阳古桥', '北宋皇祐五年 · 中国四大古桥');
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 1.25, 0.22),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        emissiveMap: plaqueTex,
        emissive: new THREE.Color(0xffe4b5),
        emissiveIntensity: 0.55,
      })
    );
    plaque.position.set(0, 5.35, 0);
    arch.add(topBeam, plaque);
    this.group.add(arch);
  }

  /**
   * 5. 蟳埔民俗村蚝壳厝聚落、簪花围牌坊、观海渔港栈道渔船 + 东海至蟳埔沿海景观柏油大道
   */
  private buildXunpuHarborVillageAndRoad(textures: ArchitecturalTextures) {
    // 东海摩天轮路口 (6035, 2590) -> 蟳埔民俗村牌坊 (7330, 2172) 沿海景观连接公路（彻底打通东海与蟳埔路网！）
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: textures.asphaltRoadMap,
      color: 0x252e3a,
      roughness: 0.38,
    });
    const roadPts: [number, number][] = [
      [6035, 2542],
      [6260, 2450],
      [6680, 2320],
      [7080, 2210],
      [7330, 2170],
      [7480, 2175],
    ];
    const roadGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < roadPts.length - 1; i++) {
      const [x1, z1] = roadPts[i];
      const [x2, z2] = roadPts[i + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const y1 = this.getElevation(x1, z1) + 0.18;
      const y2 = this.getElevation(x2, z2) + 0.18;
      const euler = new THREE.Euler(-Math.atan2(y2 - y1, len), Math.atan2(dx, dz), 0, 'YXZ');
      const m4 = new THREE.Matrix4().makeRotationFromEuler(euler);
      m4.setPosition((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
      const seg = new THREE.BoxGeometry(13, 0.18, len + 5);
      seg.applyMatrix4(m4);
      roadGeos.push(seg);
    }
    const mergedRoad = mergeGeometries(roadGeos, false);
    for (const g of roadGeos) g.dispose();
    if (mergedRoad) this.group.add(new THREE.Mesh(mergedRoad, asphaltMat));

    // 蟳埔古村石板广场 + 精雕蚝壳厝古巷聚落 + 村口「蟳埔民俗村·簪花围」牌坊
    const baseY = this.getElevation(7330, 2204);
    const stoneMat = new THREE.MeshStandardMaterial({
      map: textures.stoneRoadMap,
      color: 0xa8a29e,
      roughness: 0.85,
    });
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.72 });
    const woodPierMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.8 });

    const villagePlaza = new THREE.Mesh(new THREE.BoxGeometry(135, 0.22, 165), stoneMat);
    villagePlaza.position.set(7330, baseY + 0.08, 2245);
    villagePlaza.receiveShadow = true;
    this.group.add(villagePlaza);

    // 两侧伴生蚝壳红砖古厝聚落（直接克隆 Blender 5.3 精雕生蚝壳鳞片墙燕尾脊古厝，零简陋方块屋！）
    void this.loader.loadAsync('/models/xunpu-oyster-house.glb').then((gltf) => {
      const sideHouses: [number, number, number, number][] = [
        [7288, 2208, 0.35, 0.82],
        [7372, 2208, -0.35, 0.85],
        [7292, 2252, 0.12, 0.88],
        [7368, 2254, -0.15, 0.84],
      ];
      for (const [hx, hz, ry, sc] of sideHouses) {
        const inst = gltf.scene.clone(true);
        inst.position.set(hx, baseY + 0.18, hz);
        inst.rotation.y = ry;
        inst.scale.setScalar(sc);
        inst.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        this.group.add(inst);
      }
    }).catch(() => {});

    // 村口双檐飞翘雕花红木石础牌坊（北移至 7330, 2156，留出宽阔无遮挡村前晒埕！）
    const gate = new THREE.Group();
    gate.position.set(7330, baseY + 0.15, 2156);
    for (const px of [-5.2, 5.2]) {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.75, 8), stoneMat);
      ped.position.set(px, 0.38, 0);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 6.4, 14), brickMat);
      col.position.set(px, 3.4, 0);
      gate.add(ped, col);
    }
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(12.2, 0.42, 1.35),
      new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.72 })
    );
    roofCap.position.set(0, 6.65, 0);
    const ridgeTop = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.32, 0.36), brickMat);
    ridgeTop.position.set(0, 6.96, 0);
    const gateTex = makePlaqueTexture('蟳埔民俗村 · 簪花围', '千年蚝壳厝 · 海丝渔女风情');
    const gateBoard = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 1.48, 0.28),
      new THREE.MeshStandardMaterial({
        map: gateTex,
        emissiveMap: gateTex,
        emissive: new THREE.Color(0xffe4b5),
        emissiveIntensity: 0.78,
      })
    );
    gateBoard.position.set(0, 5.45, 0);
    gate.add(roofCap, ridgeTop, gateBoard);
    this.group.add(gate);

    // 南岸伸入泉州湾渔港的观海木栈桥与护栏立桩 (z: 2325 -> 2415)
    const pier = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.32, 92), woodPierMat);
    pier.position.set(7330, 1.55, 2370);
    this.group.add(pier);
    for (let pz = 2332; pz <= 2412; pz += 12) {
      for (const px of [-3.9, 3.9]) {
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 4.2, 10), woodPierMat);
        pile.position.set(7330 + px, 0.5, pz);
        this.group.add(pile);
      }
    }

    // 4 艘随海浪轻轻摇曳的 Blender 5.3 闽南彩绘翘头福船木渔船（带弯曲船壳、龙目船眼、竹篷与桅杆渔火）
    void this.loader.loadAsync('/models/minnan-fishing-boat.glb').then((gltf) => {
      const boatOffsets: [number, number, number][] = [
        [7312, 2398, 0.25],
        [7348, 2394, -0.35],
        [7368, 2422, 0.65],
        [7295, 2426, -0.55],
      ];
      for (let i = 0; i < boatOffsets.length; i++) {
        const [bx, bz, ry] = boatOffsets[i];
        const boat = gltf.scene.clone(true);
        boat.position.set(bx, 0.24, bz);
        boat.rotation.y = ry;
        boat.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) c.castShadow = true;
        });
        this.group.add(boat);
        this.fishingBoats.push({ group: boat, baseY: 0.24, phase: i * 2.1 });
      }
    }).catch(() => {});
  }

  /**
   * 6. 清源山南麓·宋代老君岩景区石埕拜台与进山接驳山道（背靠清源山翠绿主峰 618, -1765）
   */
  private buildQingyuanLaojunApproach(textures: ArchitecturalTextures) {
    const baseY = this.getElevation(618, -1765);
    const stoneMat = new THREE.MeshStandardMaterial({
      map: textures.stoneRoadMap,
      color: 0xa8a29e,
      roughness: 0.85,
    });

    const terrace = new THREE.Mesh(new THREE.BoxGeometry(58, 0.3, 58), stoneMat);
    terrace.position.set(618, baseY + 0.06, -1765);
    terrace.receiveShadow = true;
    this.group.add(terrace);

    // 连接南侧泉山路 (618, -1665) 至老君岩山门拜台 (618, -1738) 的登山石板御道
    const yRoad = this.getElevation(618, -1665);
    const len = 76;
    const dy = baseY - yRoad;
    const approach = new THREE.Mesh(new THREE.BoxGeometry(10, 0.28, Math.hypot(len, dy)), stoneMat);
    approach.position.set(618, (baseY + yRoad) * 0.5 + 0.1, -1702);
    approach.rotation.x = Math.atan2(dy, len);
    this.group.add(approach);

    // 老君岩后方清源山苍翠山林与嶙峋山石背景群（营造纯粹苍翠山麓道境）
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x1b4332, roughness: 0.85 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a321f, roughness: 0.9 });
    const pineGeos: THREE.BufferGeometry[] = [];
    const trunkGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 36; i++) {
      const ang = Math.PI + (i / 35 - 0.5) * 2.2; // 环绕北侧山坡
      const rad = 32 + (i % 5) * 14;
      const tx = 618 + Math.sin(ang) * rad;
      const tz = -1765 + Math.cos(ang) * rad;
      const ty = this.getElevation(tx, tz);
      const sc = 1.1 + (i % 4) * 0.35;
      const trk = new THREE.CylinderGeometry(0.18 * sc, 0.28 * sc, 2.8 * sc, 7);
      trk.translate(tx, ty + 1.4 * sc, tz);
      trunkGeos.push(trk);
      const crown1 = new THREE.ConeGeometry(2.2 * sc, 4.5 * sc, 8);
      crown1.translate(tx, ty + 4.2 * sc, tz);
      const crown2 = new THREE.ConeGeometry(1.7 * sc, 3.6 * sc, 8);
      crown2.translate(tx, ty + 6.4 * sc, tz);
      pineGeos.push(crown1, crown2);
    }
    const mTrunks = mergeGeometries(trunkGeos, false);
    const mPines = mergeGeometries(pineGeos, false);
    for (const g of trunkGeos) g.dispose();
    for (const g of pineGeos) g.dispose();
    if (mTrunks) this.group.add(new THREE.Mesh(mTrunks, trunkMat));
    if (mPines) this.group.add(new THREE.Mesh(mPines, pineMat));
  }

  /**
   * 7. 浦西万达江滨亲水广场 · 24 柱音乐激光喷泉水秀（位于晋江北岸 1480, 1875）
   */
  private buildWandaRiversideFountain(textures: ArchitecturalTextures) {
    const fx = 1480;
    const fz = 1875;
    const baseY = Math.max(0.8, this.getElevation(fx, fz));
    const g = new THREE.Group();
    g.position.set(fx, baseY, fz);

    const stoneMat = new THREE.MeshStandardMaterial({
      map: textures.stoneRoadMap,
      color: 0x94a3b8,
      roughness: 0.72,
    });
    const poolRimMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.65,
      roughness: 0.25,
    });

    const plaza = new THREE.Mesh(new THREE.BoxGeometry(56, 0.35, 38), stoneMat);
    plaza.receiveShadow = true;
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 14.2, 0.65, 32), poolRimMat);
    pool.position.y = 0.25;
    const poolWater = new THREE.Mesh(
      new THREE.CylinderGeometry(12.8, 12.8, 0.1, 32),
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.65,
        roughness: 0.1,
      })
    );
    poolWater.position.y = 0.58;
    g.add(plaza, pool, poolWater);

    const jetColors = [0x38bdf8, 0xf472b6, 0xfbbf24, 0x34d399];
    const jetGeo = new THREE.CylinderGeometry(0.16, 0.32, 1.0, 8);
    jetGeo.translate(0, 0.5, 0);

    for (let ring = 0; ring < 2; ring++) {
      const count = ring === 0 ? 8 : 16;
      const rad = ring === 0 ? 4.2 : 9.4;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2;
        const mat = new THREE.MeshStandardMaterial({
          color: 0xe0f2fe,
          emissive: jetColors[(i + ring) % jetColors.length],
          emissiveIntensity: 1.85,
          transparent: true,
          opacity: 0.86,
        });
        const jet = new THREE.Mesh(jetGeo, mat);
        jet.position.set(Math.cos(ang) * rad, 0.6, Math.sin(ang) * rad);
        g.add(jet);
        this.fountainJets.push({ mesh: jet, mat, ring, phase: i * 0.55 + ring * 1.4 });
      }
    }

    this.group.add(g);
    this.interactables.push({
      id: 'riverside_fountain',
      label: '丰泽江滨·音乐喷泉水秀广场',
      promptText: '按 [E] 在「江滨音乐喷泉观景台」燃放盛大江景礼花！',
      x: fx,
      z: fz - 12,
      radius: 18,
      kind: 'fountain',
    });
  }

  /**
   * 8. 全城任意视角正前方高可见度 3D 璀璨礼花绽放（按 G 键或按钮触发）
   */
  public launchFirework(x: number, yBase: number, z: number, customHeight?: number) {
    const count = 160;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);

    const palette = [
      new THREE.Color(0xff4ecd),
      new THREE.Color(0x38bdf8),
      new THREE.Color(0xfbbf24),
      new THREE.Color(0x34d399),
      new THREE.Color(0xff5e7e),
      new THREE.Color(0xfffbeb),
    ];
    const mainCol = palette[Math.floor(Math.random() * (palette.length - 1))];
    const subCol = palette[(Math.floor(Math.random() * (palette.length - 1)) + 2) % palette.length];
    const coreCol = palette[5];
    const burstY = yBase + (customHeight ?? 14 + Math.random() * 8);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = x;
      positions[i * 3 + 1] = burstY;
      positions[i * 3 + 2] = z;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = 7 + Math.random() * 14;
      velocities[i * 3] = spd * Math.sin(phi) * Math.cos(theta);
      velocities[i * 3 + 1] = spd * Math.cos(phi) + 2.5;
      velocities[i * 3 + 2] = spd * Math.sin(phi) * Math.sin(theta);

      const c = i % 5 === 0 ? coreCol : i % 2 === 0 ? subCol : mainCol;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    // 赋予大包围球防止视锥裁剪误剔除动态扩散粒子
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, burstY, z), 90);

    const mat = new THREE.PointsMaterial({
      size: 3.8,
      vertexColors: true,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.userData.excludePlanarReflection = true;
    this.group.add(points);
    this.fireworks.push({ points, velocities, age: 0, maxAge: 2.6 });
  }

  /**
   * 9. 全城任意地点放飞暖橙祈福孔明灯（按 L 键触发）
   */
  public launchSkyLantern(x: number, yBase: number, z: number) {
    const lantern = new THREE.Group();
    lantern.position.set(
      x + (Math.random() - 0.5) * 6,
      yBase + 2.4,
      z + (Math.random() - 0.5) * 6
    );
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.28, 1.05, 10),
      new THREE.MeshStandardMaterial({
        color: 0xffedd5,
        emissive: 0xf97316,
        emissiveIntensity: 2.4,
        roughness: 0.4,
      })
    );
    const flame = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    flame.position.y = -0.45;
    lantern.add(body, flame);
    this.group.add(lantern);

    this.skyLanterns.push({
      group: lantern,
      speedY: 3.4 + Math.random() * 1.4,
      swayPhase: Math.random() * Math.PI * 2,
      age: 0,
    });
  }

  public update(dt: number, elapsed: number) {
    // 1. 音乐喷泉律动升降
    for (const j of this.fountainJets) {
      const wave = Math.sin(elapsed * 3.4 + j.phase) * 0.5 + 0.5;
      const h = (j.ring === 0 ? 6.5 : 3.8) + wave * (j.ring === 0 ? 11.5 : 6.8);
      j.mesh.scale.y = h;
    }

    // 2. 面线糊汤锅热气升腾动画
    for (let i = 0; i < this.steamRings.length; i++) {
      const s = this.steamRings[i];
      const t = (elapsed * 0.75 + i * 0.5) % 1;
      s.position.y = 1.65 + t * 0.85;
      s.scale.setScalar(0.8 + t * 1.1);
      (s.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.5;
    }

    // 3. 蟳埔渔港彩绘渔船海浪轻摇
    for (const b of this.fishingBoats) {
      b.group.position.y = b.baseY + Math.sin(elapsed * 1.8 + b.phase) * 0.08;
      b.group.rotation.z = Math.sin(elapsed * 1.5 + b.phase) * 0.045;
    }

    // 4. 祈福孔明灯冉冉升空
    for (let i = this.skyLanterns.length - 1; i >= 0; i--) {
      const l = this.skyLanterns[i];
      l.age += dt;
      l.group.position.y += l.speedY * dt;
      l.group.position.x += Math.sin(elapsed * 1.2 + l.swayPhase) * 0.6 * dt;
      if (l.age > 26) {
        this.group.remove(l.group);
        this.skyLanterns.splice(i, 1);
      }
    }

    // 5. 3D 烟花重力散落与渐隐
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const fw = this.fireworks[i];
      fw.age += dt;
      if (fw.age >= fw.maxAge) {
        this.group.remove(fw.points);
        fw.points.geometry.dispose();
        (fw.points.material as THREE.Material).dispose();
        this.fireworks.splice(i, 1);
        continue;
      }
      const pos = fw.points.geometry.attributes.position as THREE.BufferAttribute;
      for (let p = 0; p < pos.count; p++) {
        fw.velocities[p * 3 + 1] -= 9.5 * dt;
        pos.setXYZ(
          p,
          pos.getX(p) + fw.velocities[p * 3] * dt,
          pos.getY(p) + fw.velocities[p * 3 + 1] * dt,
          pos.getZ(p) + fw.velocities[p * 3 + 2] * dt
        );
      }
      pos.needsUpdate = true;
      (fw.points.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - fw.age / fw.maxAge);
    }
  }

  public dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) m.geometry.dispose();
    });
  }
}
