import * as THREE from 'three';
import { createSharedGltfLoader } from './sharedGltfLoader';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ArchitecturalTextures } from './ProceduralTextures';
import type { ColliderBox } from './SampleBlockBuilder';

interface QilouPlacement {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scaleX?: number;
  scaleY?: number;
  shopName?: string;
}

interface PropPlacement {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
}

function makeShopBannerTexture(name: string, sub: string, theme: 'red' | 'dark' | 'blue'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = theme === 'red' ? '#6b1212' : theme === 'blue' ? '#0f3460' : '#241409';
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 128);

  ctx.fillStyle = '#fef3c7';
  ctx.textAlign = 'center';
  ctx.font = 'bold 50px "Microsoft YaHei", serif';
  ctx.fillText(name, 256, 76);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
  ctx.fillText(sub, 256, 118);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 泉州核心传送地标完整街区实景构建器（彻底解决地标孤立戳在蓝灰空地上或被杂乱方块遮挡的问题）：
 * 1. 泉州钟楼十字街口（东街 + 中山北路 + 中山南路 + 环岛斑马线 + 四角连绵南洋红砖骑楼 + 古榕街灯）
 * 2. 520m 西街千年青石板步行骑楼长街（钟楼直通开元寺紫云屏大照壁，两侧 58 栋三连拱红砖骑楼、老字号发光店招与跨街红灯笼串，抬头直视双塔凌空）
 * 3. 涂门街世遗长廊（千年清净寺 + 通淮关岳庙 405m 双向四车道林荫骑楼大街与寺前白石拜埕广场）
 * 4. 天后宫 · 德济门宋元石城垣遗址广场（护城河三孔宋代石拱桥 + 考古条石城基 + 天后路骑楼）
 * 5. 浦西万达现代商业广场与宝洲街四车道林荫大道（几何花岗岩前广场 + 镜面涌泉水景 + 发光精神堡垒）
 * 6. 清源山盘山景观公路 + 山门四柱三间石牌坊 + 老君岩青石望柱护栏与双翼六角飞檐凉亭
 * 7. 丰泽江滨公园 360m 亲水生态绿道 + 汉白玉驳岸石栏杆 + 观江双亭 + 万达至江滨纵向连接大道
 * 8. 晋江大桥南北岸立交互通桥头广场 + 引桥防撞护栏门架路牌 + 东海摩天轮滨海花岗岩乐园广场
 */
export class QuanzhouLandmarkStreetscapes {
  public readonly group = new THREE.Group();
  public readonly colliders: ColliderBox[] = [];

  private qilouSlots: QilouPlacement[] = [];
  private treeSlots: PropPlacement[] = [];
  private lampSlots: PropPlacement[] = [];
  private kioskSlots: PropPlacement[] = [];
  private xiaobaiSlots: PropPlacement[] = [];
  private riverBoatSlots: PropPlacement[] = [];

  private asphaltMat: THREE.MeshStandardMaterial;
  private stoneStreetMat: THREE.MeshStandardMaterial;
  private granitePlazaMat: THREE.MeshStandardMaterial;
  private curbMat: THREE.MeshStandardMaterial;
  private yellowLineMat: THREE.MeshStandardMaterial;
  private whiteLineMat: THREE.MeshStandardMaterial;
  private redBrickMat: THREE.MeshStandardMaterial;
  private lanternGlowMat: THREE.MeshStandardMaterial;

  constructor(
    textures: ArchitecturalTextures,
    private getElevation: (x: number, z: number) => number
  ) {
    this.group.name = 'QuanzhouLandmarkStreetscapes';

    const aspTex = textures.asphaltRoadMap.clone();
    aspTex.needsUpdate = true;
    aspTex.repeat.set(0.25, 0.25);
    this.asphaltMat = new THREE.MeshStandardMaterial({
      map: aspTex,
      color: 0x222934,
      roughness: 0.42,
      metalness: 0.12,
    });

    const slateTex = textures.stoneRoadMap.clone();
    slateTex.needsUpdate = true;
    slateTex.repeat.set(26, 4);
    this.stoneStreetMat = new THREE.MeshStandardMaterial({
      map: slateTex,
      color: 0x8d8a84,
      roughness: 0.78,
    });

    const swTex = textures.sidewalkTileMap.clone();
    swTex.needsUpdate = true;
    swTex.repeat.set(22, 18);
    this.granitePlazaMat = new THREE.MeshStandardMaterial({
      map: swTex,
      color: 0xa8a49d,
      roughness: 0.74,
    });

    this.curbMat = new THREE.MeshStandardMaterial({
      map: textures.graniteMap,
      color: 0xcbd5e1,
      roughness: 0.65,
    });

    this.yellowLineMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.2,
      roughness: 0.4,
    });

    this.whiteLineMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.4,
    });

    this.redBrickMat = new THREE.MeshStandardMaterial({
      map: textures.redBrickMap,
      bumpMap: textures.redBrickBump,
      bumpScale: 0.18,
      color: 0x991b1b,
      roughness: 0.74,
    });

    this.lanternGlowMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xff2a1a,
      emissiveIntensity: 2.1,
      roughness: 0.35,
    });

    this.buildBellTowerCrossroad();
    this.buildWestStreetPedestrianArcade();
    this.buildTumenHeritageBoulevard();
    this.buildTianhouDejimenPlaza();
    this.buildPuxiWandaCommercialPlaza();
    this.buildQingyuanMountainScenicRoad();
    this.buildFengzeRiversideGreenway();
    this.buildJinjiangBridgeInterchangeAndFerrisPlaza();

    void this.loadSharedModelsIntoSlots();
  }

  private addQilouRow(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    baseY: number,
    faceDirX: number,
    faceDirZ: number,
    shopNames: string[],
    step = 15.4
  ) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const count = Math.max(1, Math.floor(len / step));
    // west-qilou.glb 三连拱正立面朝局部 +Z：旋转 rotY 后正面法向精确指向 (faceDirX, faceDirZ)
    const rotY = Math.atan2(faceDirX, faceDirZ);

    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      const sy = 0.94 + ((i * 7) % 4) * 0.05;
      const shop = shopNames.length > 0 ? shopNames[i % shopNames.length] : undefined;
      this.qilouSlots.push({
        x: px,
        y: baseY,
        z: pz,
        rotY,
        scaleX: (len / count) / 15.1,
        scaleY: sy,
        shopName: i % 2 === 0 ? shop : undefined,
      });
      this.colliders.push({
        minX: px - 6.2,
        maxX: px + 6.2,
        minZ: pz - 6.2,
        maxZ: pz + 6.2,
      });
    }
  }

  /**
   * 1. 泉州钟楼十字骑楼街口 (0, 0) —— 东街 + 中山北路 + 中山南路 + 四角红砖骑楼与环岛斑马线
   */
  private buildBellTowerCrossroad() {
    const baseY = this.getElevation(0, 0);
    const g = new THREE.Group();

    // 底层宽幅花岗岩街区基底（覆盖 x:-32..168, z:-148..168，彻底消除钟楼周边蓝灰空地！）
    const swNS = new THREE.Mesh(new THREE.BoxGeometry(46, 0.22, 316), this.granitePlazaMat);
    swNS.position.set(0, baseY + 0.09, 10);
    swNS.receiveShadow = true;
    const swEW = new THREE.Mesh(new THREE.BoxGeometry(196, 0.22, 46), this.granitePlazaMat);
    swEW.position.set(74, baseY + 0.09, 0);
    swEW.receiveShadow = true;
    g.add(swNS, swEW);

    // 十字路口柏油机动车道（中山路 x=0 宽 15m，东街 z=0 宽 15m，钟楼中心直径 24m 宽阔环岛路口）
    const roadNS = new THREE.Mesh(new THREE.BoxGeometry(15, 0.24, 316), this.asphaltMat);
    roadNS.position.set(0, baseY + 0.11, 10);
    roadNS.receiveShadow = true;
    const roadEast = new THREE.Mesh(new THREE.BoxGeometry(168, 0.24, 15), this.asphaltMat);
    roadEast.position.set(84, baseY + 0.11, 0);
    roadEast.receiveShadow = true;
    const roundBox = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, 0.245, 32), this.asphaltMat);
    roundBox.position.set(0, baseY + 0.112, 0);
    roundBox.receiveShadow = true;
    g.add(roadNS, roadEast, roundBox);

    // 双黄线与四向国标斑马线
    const markY = baseY + 0.24;
    const yellowGeos: THREE.BufferGeometry[] = [];
    const whiteGeos: THREE.BufferGeometry[] = [];
    for (const off of [-0.22, 0.22]) {
      const eY = new THREE.BoxGeometry(142, 0.02, 0.14);
      eY.translate(92, markY, off);
      const nY = new THREE.BoxGeometry(0.14, 0.02, 124);
      nY.translate(off, markY, -82);
      const sY = new THREE.BoxGeometry(0.14, 0.02, 138);
      sY.translate(off, markY, 92);
      yellowGeos.push(eY, nY, sY);
    }
    // 十字四向斑马线
    for (let t = -6.0; t <= 6.0; t += 1.1) {
      for (const dir of [-16.5, 16.5]) {
        const zEW = new THREE.BoxGeometry(3.2, 0.02, 0.46);
        zEW.translate(dir, markY, t);
        const zNS = new THREE.BoxGeometry(0.46, 0.02, 3.2);
        zNS.translate(t, markY, dir);
        whiteGeos.push(zEW, zNS);
      }
    }
    g.add(
      new THREE.Mesh(mergeGeometries(yellowGeos, false)!, this.yellowLineMat),
      new THREE.Mesh(mergeGeometries(whiteGeos, false)!, this.whiteLineMat)
    );
    yellowGeos.forEach((x) => x.dispose());
    whiteGeos.forEach((x) => x.dispose());

    // 东街南北两侧连绵红砖骑楼（三连拱柱廊与发光老字号招牌全部正对东街中心 z=0）
    const bellShops = ['泉州钟楼百货', '东街肉粽老铺', '鲤城侨光影院', '刺桐南洋茶行', '中山路金店', '古早味麻糍铺'];
    this.addQilouRow(24, -14.2, 158, -14.2, baseY + 0.18, 0, 1, bellShops); // 东街北侧朝南 (+Z)
    this.addQilouRow(24, 14.2, 158, 14.2, baseY + 0.18, 0, -1, bellShops); // 东街南侧朝北 (-Z)

    // 中山北路 & 中山南路东西两侧连绵红砖骑楼（全部正对中山路中心 x=0）
    this.addQilouRow(-14.2, -138, -14.2, -24, baseY + 0.18, 1, 0, bellShops); // 中山北路西侧朝东 (+X)
    this.addQilouRow(14.2, -138, 14.2, -24, baseY + 0.18, -1, 0, bellShops); // 中山北路东侧朝西 (-X)
    this.addQilouRow(-14.2, 24, -14.2, 156, baseY + 0.18, 1, 0, bellShops); // 中山南路西侧朝东 (+X)
    this.addQilouRow(14.2, 24, 14.2, 156, baseY + 0.18, -1, 0, bellShops); // 中山南路东侧朝西 (-X)

    // 沿街古榕树与复古街灯
    for (let d = 28; d <= 148; d += 28) {
      for (const s of [-8.4, 8.4]) {
        this.lampSlots.push({ x: d, y: baseY + 0.18, z: s, rotY: s > 0 ? Math.PI : 0, scale: 1.0 });
        this.lampSlots.push({ x: s, y: baseY + 0.18, z: d, rotY: s > 0 ? -Math.PI / 2 : Math.PI / 2, scale: 1.0 });
        if (d <= 125) {
          this.lampSlots.push({ x: s, y: baseY + 0.18, z: -d, rotY: s > 0 ? -Math.PI / 2 : Math.PI / 2, scale: 1.0 });
        }
      }
      if (d % 56 === 0) {
        this.treeSlots.push({ x: d + 10, y: baseY + 0.18, z: -9.2, rotY: d, scale: 0.95 });
        this.treeSlots.push({ x: -9.2, y: baseY + 0.18, z: d + 8, rotY: d * 0.7, scale: 0.95 });
      }
    }

    // 钟楼中心安全岛碰撞保护
    this.colliders.push({ minX: -3.2, maxX: 3.2, minZ: -3.2, maxZ: 3.2 });
    this.group.add(g);
  }

  /**
   * 2. 520m 泉州西街千年青石板骑楼步行老街 + 开元寺「紫云屏」大照壁广场
   * 轴线：钟楼西口 (-14, 0) -> 裴巷口 (-340, -118) -> 开元寺紫云屏广场 (-454, -118) -> 西塔街段 (-565, -118)
   */
  private buildWestStreetPedestrianArcade() {
    const baseY = this.getElevation(-240, -80);
    const g = new THREE.Group();

    const westShops = [
      '亚佛润饼皮老铺',
      '侯阿婆烧肉粽',
      '秉正堂石花膏',
      '吴氏手工麻糍',
      '老记古早面线糊',
      '勤阿姨现炸芋头饼',
      '莓超疯·观塔天台',
      '鲤城西街文创馆',
    ];

    const buildArcadeSegment = (
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      skipNorthKaiyuanGate = false
    ) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      const nx = -dz / len;
      const nz = dx / len;
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;

      // 底层 40m 宽花岗岩骑楼底座坪 + 中央 13.5m 宽千年青石条石板步行古街
      const baseSlab = new THREE.Mesh(new THREE.BoxGeometry(40, 0.20, len + 16), this.granitePlazaMat);
      baseSlab.position.set(mx, baseY + 0.08, mz);
      baseSlab.rotation.y = yaw;
      baseSlab.receiveShadow = true;

      const stoneRoad = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.23, len + 12), this.stoneStreetMat);
      stoneRoad.position.set(mx, baseY + 0.105, mz);
      stoneRoad.rotation.y = yaw;
      stoneRoad.receiveShadow = true;
      g.add(baseSlab, stoneRoad);

      // 两侧青石路缘排水石条
      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, len + 10), this.curbMat);
        curb.position.set(mx + nx * 6.9 * side, baseY + 0.13, mz + nz * 6.9 * side);
        curb.rotation.y = yaw;
        g.add(curb);
      }

      // 横跨西街上空的喜庆闽南红灯笼串 (每隔 22m 一串，每串 5 盏暖红圆灯笼)
      const lanternGeos: THREE.BufferGeometry[] = [];
      const wireGeos: THREE.BufferGeometry[] = [];
      const stringCount = Math.floor(len / 22);
      for (let s = 1; s <= stringCount; s++) {
        const t = s / (stringCount + 1);
        const cx = x1 + dx * t;
        const cz = z1 + dz * t;
        const wire = new THREE.BoxGeometry(15.2, 0.03, 0.03);
        wire.rotateY(yaw);
        wire.translate(cx, baseY + 6.5, cz);
        wireGeos.push(wire);

        for (const lat of [-5.2, -2.6, 0, 2.6, 5.2]) {
          const sag = 0.36 * (1 - (lat / 6.0) * (lat / 6.0));
          const lan = new THREE.SphereGeometry(0.26, 10, 8);
          lan.scale(1, 1.24, 1);
          lan.translate(cx + nx * lat, baseY + 6.38 - sag, cz + nz * lat);
          lanternGeos.push(lan);
        }

        if (s % 2 === 1) {
          this.lampSlots.push({
            x: cx + nx * 7.2,
            y: baseY + 0.18,
            z: cz + nz * 7.2,
            rotY: yaw - Math.PI / 2,
            scale: 0.95,
          });
          this.lampSlots.push({
            x: cx - nx * 7.2,
            y: baseY + 0.18,
            z: cz - nz * 7.2,
            rotY: yaw + Math.PI / 2,
            scale: 0.95,
          });
        }
      }
      if (lanternGeos.length > 0) {
        g.add(new THREE.Mesh(mergeGeometries(lanternGeos, false)!, this.lanternGlowMat));
        g.add(
          new THREE.Mesh(
            mergeGeometries(wireGeos, false)!,
            new THREE.MeshBasicMaterial({ color: 0x1e293b })
          )
        );
        lanternGeos.forEach((x) => x.dispose());
        wireGeos.forEach((x) => x.dispose());
      }

      // 南北两侧三连拱红砖骑楼排列 (距离中心线 ±13.6m，三连拱花岗岩柱廊与店招全部正对青石板街心!)
      if (!skipNorthKaiyuanGate) {
        this.addQilouRow(
          x1 + nx * 13.6,
          z1 + nz * 13.6,
          x2 + nx * 13.6,
          z2 + nz * 13.6,
          baseY + 0.18,
          -nx,
          -nz,
          westShops
        );
        this.addQilouRow(
          x1 - nx * 13.6,
          z1 - nz * 13.6,
          x2 - nx * 13.6,
          z2 - nz * 13.6,
          baseY + 0.18,
          nx,
          nz,
          westShops
        );
      } else {
        // 开元寺门前段 (-340 -> -568, z=-118)
        // 南侧 (z = -104.4)：正面朝北 (0, -1)，在 x=-454 留出 32m 宽紫云屏照壁广场
        this.addQilouRow(-346, -104.4, -432, -104.4, baseY + 0.18, 0, -1, westShops);
        this.addQilouRow(-476, -104.4, -562, -104.4, baseY + 0.18, 0, -1, westShops);
        // 北侧 (z = -131.6)：正面朝南 (0, +1)，留出开元寺山门拜埕 (-418..-490)
        this.addQilouRow(-346, -131.6, -408, -131.6, baseY + 0.18, 0, 1, westShops);
        this.addQilouRow(-500, -131.6, -562, -131.6, baseY + 0.18, 0, 1, westShops);
      }
    };

    // 第一段：钟楼西口 (-18, 0) 直连开元寺东段裴巷口 (-340, -118)
    buildArcadeSegment(-18, 0, -340, -118, false);
    // 第二段：开元寺山门紫云屏段 (-340, -118) -> (-568, -118)
    buildArcadeSegment(-340, -118, -568, -118, true);

    // 开元寺山门正南广场铺装 + 标志性「紫云屏」闽南出砖入石红砖燕尾脊大照壁 (-454, -101) + 双古榕
    const ziyunPlaza = new THREE.Mesh(new THREE.BoxGeometry(84, 0.22, 46), this.granitePlazaMat);
    ziyunPlaza.position.set(-454, baseY + 0.095, -124);
    ziyunPlaza.receiveShadow = true;
    g.add(ziyunPlaza);

    const screenWall = new THREE.Group();
    screenWall.position.set(-454, baseY + 0.2, -100.5);
    const wallBase = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.75, 1.35), this.curbMat);
    wallBase.position.y = 0.38;
    const wallBody = new THREE.Mesh(new THREE.BoxGeometry(15.6, 4.6, 0.95), this.redBrickMat);
    wallBody.position.y = 2.95;
    wallBody.castShadow = true;
    const wallCap = new THREE.Mesh(
      new THREE.BoxGeometry(17.4, 0.55, 1.55),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 })
    );
    wallCap.position.y = 5.45;
    const plaqueTex = makeShopBannerTexture('紫 云 屏', '唐垂拱二年 · 泉州大开元寺', 'red');
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.55, 0.18),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        emissiveMap: plaqueTex,
        emissive: new THREE.Color(0xffe4b5),
        emissiveIntensity: 0.55,
      })
    );
    plaque.position.set(0, 3.35, -0.52);
    screenWall.add(wallBase, wallBody, wallCap, plaque);
    g.add(screenWall);
    this.colliders.push({ minX: -462.5, maxX: -445.5, minZ: -101.5, maxZ: -99.5 });

    // 紫云屏两侧参天古榕树（移开东段骑楼范围避免树冠穿墙）
    this.treeSlots.push({ x: -437, y: baseY + 0.2, z: -105, rotY: 0.4, scale: 1.45 });
    this.treeSlots.push({ x: -471, y: baseY + 0.2, z: -105, rotY: 2.1, scale: 1.45 });
    this.treeSlots.push({ x: -420, y: baseY + 0.2, z: -125, rotY: 1.2, scale: 1.2 });

    this.group.add(g);
  }

  /**
   * 3. 涂门街世遗长廊（千年清净寺 343.3, 489.8 + 通淮关岳庙 525, 479）完整 410m 双向四车道骑楼大街
   */
  private buildTumenHeritageBoulevard() {
    const baseY = this.getElevation(435, 515);
    const g = new THREE.Group();

    // 420m x 98m 完整花岗岩街区基底与两大古寺门前开阔白石拜埕广场（彻底覆盖蓝灰空地！）
    const plazaSlab = new THREE.Mesh(new THREE.BoxGeometry(425, 0.20, 98), this.granitePlazaMat);
    plazaSlab.position.set(435, baseY + 0.08, 510);
    plazaSlab.receiveShadow = true;

    // 涂门街双向四车道柏油大道 (z = 524, 宽 16m)
    const road = new THREE.Mesh(new THREE.BoxGeometry(425, 0.24, 16), this.asphaltMat);
    road.position.set(435, baseY + 0.11, 524);
    road.receiveShadow = true;
    g.add(plazaSlab, road);

    // 双黄线、车道白虚线与清净寺/关岳庙门前过街斑马线
    const markY = baseY + 0.24;
    for (const off of [-0.22, 0.22]) {
      const yLine = new THREE.Mesh(new THREE.BoxGeometry(420, 0.02, 0.15), this.yellowLineMat);
      yLine.position.set(435, markY, 524 + off);
      g.add(yLine);
    }
    const wGeos: THREE.BufferGeometry[] = [];
    for (let x = 235; x <= 630; x += 10) {
      for (const lz of [520, 528]) {
        const dash = new THREE.BoxGeometry(4.2, 0.02, 0.15);
        dash.translate(x, markY, lz);
        wGeos.push(dash);
      }
    }
    for (const crossX of [318, 498]) {
      for (let zOff = -6.8; zOff <= 6.8; zOff += 1.1) {
        const bar = new THREE.BoxGeometry(3.2, 0.02, 0.46);
        bar.translate(crossX, markY, 524 + zOff);
        wGeos.push(bar);
      }
    }
    g.add(new THREE.Mesh(mergeGeometries(wGeos, false)!, this.whiteLineMat));
    wGeos.forEach((x) => x.dispose());

    const tumenShops = ['好成财泉州牛排', '涂门街清净茶庄', '通淮状元香烛铺', '刺桐锡雕老字号', '津味古早牛肉馆', '海丝香料博物馆'];
    // 南侧全线连绵 25 栋红砖骑楼 (z = 542, 正面朝北 0, -1)
    this.addQilouRow(236, 542, 630, 542, baseY + 0.18, 0, -1, tumenShops);
    // 北侧骑楼分段镶嵌在清净寺 (343.3) 与关岳庙 (525) 两侧 (z = 502, 正面朝南 0, +1)
    this.addQilouRow(236, 502, 314, 502, baseY + 0.18, 0, 1, tumenShops);
    this.addQilouRow(374, 502, 494, 502, baseY + 0.18, 0, 1, tumenShops);
    this.addQilouRow(556, 502, 630, 502, baseY + 0.18, 0, 1, tumenShops);

    // 清净寺与关岳庙北侧后院参天古榕背景林，烘托刺桐古刹天际线
    for (const [bx, bz] of [[325, 454], [343, 450], [362, 454], [506, 444], [544, 444]]) {
      this.treeSlots.push({ x: bx, y: baseY + 0.18, z: bz, rotY: bx * 0.3, scale: 1.48 });
    }

    // 涂门街两侧行道古榕树与复古街灯
    for (let x = 245; x <= 625; x += 26) {
      this.lampSlots.push({ x, y: baseY + 0.18, z: 515.2, rotY: 0, scale: 1.0 });
      this.lampSlots.push({ x, y: baseY + 0.18, z: 532.8, rotY: Math.PI, scale: 1.0 });
      if (Math.abs(x - 343) > 22 && Math.abs(x - 525) > 22) {
        this.treeSlots.push({ x, y: baseY + 0.18, z: 513.8, rotY: x * 0.4, scale: 1.08 });
      }
      this.treeSlots.push({ x: x + 12, y: baseY + 0.18, z: 534.0, rotY: x * 0.6, scale: 1.05 });
    }

    this.group.add(g);
  }

  /**
   * 4. 天后宫 · 德济门宋元石城垣遗址广场 (30.3, 1224.5) —— 护城河三孔宋代石拱桥 + 城门遗址 + 天后路骑楼
   */
  private buildTianhouDejimenPlaza() {
    const baseY = this.getElevation(30.3, 1255);
    const g = new THREE.Group();

    // 150m x 125m 花岗岩大遗址广场 + 南侧德济门外横街 (z = 1308)
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(156, 0.20, 128), this.granitePlazaMat);
    plaza.position.set(30.3, baseY + 0.08, 1255);
    plaza.receiveShadow = true;
    const southRoad = new THREE.Mesh(new THREE.BoxGeometry(156, 0.24, 14), this.asphaltMat);
    southRoad.position.set(30.3, baseY + 0.11, 1308);
    southRoad.receiveShadow = true;
    g.add(plaza, southRoad);

    // 世遗「德济门宋元古城门遗址」双翼花岗岩条石残城垣 + 古护城河景观水渠 + 宋代三孔石梁桥 (中心 30.3, 1276)
    const moatWater = new THREE.Mesh(
      new THREE.BoxGeometry(68, 0.14, 11),
      new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.14, metalness: 0.75 })
    );
    moatWater.position.set(30.3, baseY + 0.15, 1276);
    g.add(moatWater);

    // 横跨古护城河的三孔花岗岩御道石桥（连通南广场与天后宫山门！）
    const stoneBridge = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.45, 13.5), this.curbMat);
    stoneBridge.position.set(30.3, baseY + 0.30, 1276);
    g.add(stoneBridge);
    for (const sx of [-5.0, 5.0]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.85, 13.5), this.curbMat);
      rail.position.set(30.3 + sx, baseY + 0.82, 1276);
      g.add(rail);
    }
    // 城门东西两翼宋元条石瓮城城垣基座与「德济门遗址」石碑
    for (const side of [-1, 1]) {
      const ruinWall = new THREE.Mesh(new THREE.BoxGeometry(22, 2.35, 5.6), this.curbMat);
      ruinWall.position.set(30.3 + side * 19.5, baseY + 1.25, 1266);
      ruinWall.castShadow = true;
      g.add(ruinWall);
    }
    const steleTex = makeShopBannerTexture('德济门遗址', '宋元泉州古城南门 · 世界遗产点', 'dark');
    const stele = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 1.35, 0.32),
      new THREE.MeshStandardMaterial({ map: steleTex })
    );
    stele.position.set(16.5, baseY + 1.1, 1285);
    g.add(stele);

    // 广场东西两翼天后路红砖骑楼（正对中央德济门遗址广场）与后院古榕树
    const tianhouShops = ['天后路妈祖平安饼', '德济门老泉州姜母鸭', '聚宝街海丝瓷器行', '李贽故居茗茶坊'];
    this.addQilouRow(-30, 1212, -30, 1292, baseY + 0.18, 1, 0, tianhouShops);
    this.addQilouRow(90, 1212, 90, 1292, baseY + 0.18, -1, 0, tianhouShops);
    for (const [tx, tz] of [[-12, 1255], [72, 1255], [-10, 1292], [70, 1292], [8, 1172], [30, 1168], [54, 1172]]) {
      this.treeSlots.push({ x: tx, y: baseY + 0.18, z: tz, rotY: tx, scale: 1.35 });
    }

    this.group.add(g);
  }

  /**
   * 5. 浦西万达现代商业广场与宝洲街四车道林荫大道 (1480, 1480)
   */
  private buildPuxiWandaCommercialPlaza() {
    const baseY = this.getElevation(1480, 1515);
    const g = new THREE.Group();

    // 180m x 110m 现代花岗岩商业广场（彻底覆盖商场周边的深蓝灰 DEM 空地！）
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(186, 0.22, 118), this.granitePlazaMat);
    plaza.position.set(1480, baseY + 0.09, 1506);
    plaza.receiveShadow = true;

    // 宝洲街双向四车道沥青大道 (z = 1552, 宽 18m)
    const road = new THREE.Mesh(new THREE.BoxGeometry(186, 0.25, 18), this.asphaltMat);
    road.position.set(1480, baseY + 0.115, 1552);
    road.receiveShadow = true;
    g.add(plaza, road);

    for (const off of [-0.24, 0.24]) {
      const yLine = new THREE.Mesh(new THREE.BoxGeometry(184, 0.02, 0.16), this.yellowLineMat);
      yLine.position.set(1480, baseY + 0.25, 1552 + off);
      g.add(yLine);
    }

    // 广场中央现代圆形黑金大理石水景花坛 + 商业中心发光导视精神堡垒 (Totem Pylon)
    const fountainRim = new THREE.Mesh(
      new THREE.CylinderGeometry(6.8, 7.2, 0.55, 32),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.5 })
    );
    fountainRim.position.set(1480, baseY + 0.42, 1524);
    const waterDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(6.3, 6.3, 0.12, 32),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.45, roughness: 0.1 })
    );
    waterDisc.position.set(1480, baseY + 0.68, 1524);

    // 11m 高发光商业精神堡垒立牌
    const pylon = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 11.2, 0.75),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.75, roughness: 0.22 })
    );
    pylon.position.set(1506, baseY + 5.7, 1536);
    const pylonTex = makeShopBannerTexture('浦西商业广场', 'PUXI URBAN PLAZA · 购物中心', 'blue');
    const pylonSign = new THREE.Mesh(
      new THREE.BoxGeometry(2.48, 2.2, 0.82),
      new THREE.MeshStandardMaterial({
        map: pylonTex,
        emissiveMap: pylonTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.7,
      })
    );
    pylonSign.position.set(1506, baseY + 8.6, 1536);
    g.add(fountainRim, waterDisc, pylon, pylonSign);

    for (let x = 1405; x <= 1555; x += 22) {
      // 留出万达广场正门中轴开阔迎宾视线，避免路灯立在传送镜头正中央
      if (Math.abs(x - 1480) < 20 || Math.abs(x + 8 - 1480) < 16) continue;
      this.treeSlots.push({ x, y: baseY + 0.2, z: 1540.5, rotY: x * 0.5, scale: 1.05 });
      this.lampSlots.push({ x: x + 8, y: baseY + 0.2, z: 1541.5, rotY: 0, scale: 1.1 });
    }

    this.group.add(g);
  }

  /**
   * 通用石雕望柱护栏构建辅助（用于江滨驳岸、老君岩拜台、登山御道与摩天轮海滨看台）
   */
  private buildStoneBalustrade(
    target: THREE.Group,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    yBase: number,
    postSpacing = 3.6
  ) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.8) return;
    const yaw = Math.atan2(dx, dz);
    const geos: THREE.BufferGeometry[] = [];

    // 底部地袱石 + 中部拦板横梁 + 顶部寻杖扶手
    for (const [h, w, yOff] of [
      [0.18, 0.34, 0.09],
      [0.12, 0.20, 0.54],
      [0.14, 0.26, 0.92],
    ]) {
      const bar = new THREE.BoxGeometry(w, h, len);
      bar.rotateY(yaw);
      bar.translate((x1 + x2) * 0.5, yBase + yOff, (z1 + z2) * 0.5);
      geos.push(bar);
    }

    const posts = Math.max(2, Math.round(len / postSpacing) + 1);
    for (let i = 0; i < posts; i++) {
      const t = i / (posts - 1);
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      const post = new THREE.BoxGeometry(0.32, 1.12, 0.32);
      post.rotateY(yaw);
      post.translate(px, yBase + 0.56, pz);
      const finial = new THREE.SphereGeometry(0.18, 8, 6);
      finial.translate(px, yBase + 1.18, pz);
      geos.push(post, finial);
    }

    const merged = mergeGeometries(geos, false);
    geos.forEach((x) => x.dispose());
    if (merged) {
      const mesh = new THREE.Mesh(merged, this.curbMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      target.add(mesh);
    }
  }

  /**
   * 通用闽南朱红六角重檐飞脊观景凉亭（用于清源山老君岩拜台与丰泽江滨公园水岸）
   */
  private buildMinnanHexPavilion(x: number, yBase: number, z: number): THREE.Group {
    const pav = new THREE.Group();
    pav.position.set(x, yBase, z);

    const colMat = new THREE.MeshStandardMaterial({ color: 0x8b1e1e, roughness: 0.55 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.68 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.6, roughness: 0.35 });

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.4, 0.42, 6), this.curbMat);
    plinth.position.y = 0.21;
    plinth.receiveShadow = true;
    pav.add(plinth);

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const cx = Math.cos(ang) * 3.25;
      const cz = Math.sin(ang) * 3.25;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 3.2, 10), colMat);
      col.position.set(cx, 2.0, cz);
      col.castShadow = true;
      pav.add(col);

      // 亭内美人靠坐凳（留出南北进出通道）
      if (i !== 1 && i !== 4) {
        const nextAng = ((i + 1) / 6) * Math.PI * 2 + Math.PI / 6;
        const nx = Math.cos(nextAng) * 3.25;
        const nz = Math.sin(nextAng) * 3.25;
        const bench = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 3.1), colMat);
        bench.position.set((cx + nx) * 0.5, 0.62, (cz + nz) * 0.5);
        bench.rotation.y = Math.atan2(nx - cx, nz - cz);
        pav.add(bench);
      }
    }

    const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(4.95, 1.35, 6), roofMat);
    lowerRoof.position.y = 4.15;
    lowerRoof.castShadow = true;
    const upperNeck = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.65, 0.65, 6), colMat);
    upperNeck.position.y = 4.85;
    const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(3.45, 1.45, 6), roofMat);
    upperRoof.position.y = 5.75;
    upperRoof.castShadow = true;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), goldMat);
    finial.position.y = 6.58;

    pav.add(lowerRoof, upperNeck, upperRoof, finial);
    return pav;
  }

  /**
   * 6. 清源山盘山景观公路 + 5A 山门石雕牌坊 + 老君岩拜台青石护栏与双翼六角凉亭 (618, -1765)
   */
  private buildQingyuanMountainScenicRoad() {
    const g = new THREE.Group();

    // 蜿蜒盘山双车道柏油景观公路（按每 12m 细分采样 DEM 贴地爬升，外侧带花岗岩山崖防撞栏）
    const waypoints: [number, number][] = [
      [548, -1480],
      [568, -1542],
      [592, -1596],
      [618, -1638],
      [656, -1678],
      [682, -1726],
      [696, -1784],
    ];
    const finePts: [number, number, number][] = [];
    for (let i = 0; i < waypoints.length - 1; i++) {
      const [x1, z1] = waypoints[i];
      const [x2, z2] = waypoints[i + 1];
      const segLen = Math.hypot(x2 - x1, z2 - z1);
      const steps = Math.max(2, Math.ceil(segLen / 12));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const px = x1 + (x2 - x1) * t;
        const pz = z1 + (z2 - z1) * t;
        finePts.push([px, this.getElevation(px, pz) + 0.16, pz]);
      }
    }
    const lastWp = waypoints[waypoints.length - 1];
    finePts.push([lastWp[0], this.getElevation(lastWp[0], lastWp[1]) + 0.16, lastWp[1]]);

    const roadGeos: THREE.BufferGeometry[] = [];
    const yellowGeos: THREE.BufferGeometry[] = [];
    const guardGeos: THREE.BufferGeometry[] = [];

    for (let i = 0; i < finePts.length - 1; i++) {
      const [x1, y1, z1] = finePts[i];
      const [x2, y2, z2] = finePts[i + 1];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dz = z2 - z1;
      const horiz = Math.hypot(dx, dz);
      const len3d = Math.hypot(horiz, dy);
      const yaw = Math.atan2(dx, dz);
      const pitch = -Math.atan2(dy, horiz);
      const euler = new THREE.Euler(pitch, yaw, 0, 'YXZ');
      const m4 = new THREE.Matrix4().makeRotationFromEuler(euler);
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      m4.setPosition(mx, my, mz);

      const seg = new THREE.BoxGeometry(10.4, 0.24, len3d + 1.8);
      seg.applyMatrix4(m4);
      roadGeos.push(seg);

      const yLine = new THREE.BoxGeometry(0.22, 0.27, len3d + 1.2);
      yLine.applyMatrix4(m4);
      yellowGeos.push(yLine);

      // 盘山公路两侧山崖花岗岩防撞护栏与反光柱
      const nx = -dz / (horiz || 1);
      const nz = dx / (horiz || 1);
      for (const side of [-1, 1]) {
        const railM = new THREE.Matrix4().makeRotationFromEuler(euler);
        railM.setPosition(mx + nx * 5.35 * side, my + 0.45, mz + nz * 5.35 * side);
        const rail = new THREE.BoxGeometry(0.34, 0.68, len3d + 1.0);
        rail.applyMatrix4(railM);
        guardGeos.push(rail);
      }
      if (i % 2 === 0) {
        this.lampSlots.push({
          x: mx + nx * 5.8,
          y: my - 0.1,
          z: mz + nz * 5.8,
          rotY: yaw - Math.PI / 2,
          scale: 0.95,
        });
      }
    }

    g.add(
      new THREE.Mesh(mergeGeometries(roadGeos, false)!, this.asphaltMat),
      new THREE.Mesh(mergeGeometries(yellowGeos, false)!, this.yellowLineMat),
      new THREE.Mesh(mergeGeometries(guardGeos, false)!, this.curbMat)
    );
    roadGeos.forEach((x) => x.dispose());
    yellowGeos.forEach((x) => x.dispose());
    guardGeos.forEach((x) => x.dispose());

    // 清源山山门前迎宾广场 (618, -1650) + 四柱三间石雕冲天山门大牌坊 (618, -1658)
    const gateY = this.getElevation(618, -1654);
    const gatePlaza = new THREE.Mesh(new THREE.BoxGeometry(46, 0.24, 34), this.granitePlazaMat);
    gatePlaza.position.set(618, gateY + 0.08, -1652);
    gatePlaza.receiveShadow = true;
    g.add(gatePlaza);

    const arch = new THREE.Group();
    arch.position.set(618, gateY + 0.18, -1658);
    for (const [px, h] of [
      [-8.2, 6.8],
      [-3.8, 8.2],
      [3.8, 8.2],
      [8.2, 6.8],
    ]) {
      const drum = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.3), this.curbMat);
      drum.position.set(px, 0.45, 0);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.62, h, 0.62), this.curbMat);
      pillar.position.set(px, h * 0.5, 0);
      pillar.castShadow = true;
      arch.add(drum, pillar);
    }
    const mainLintel = new THREE.Mesh(
      new THREE.BoxGeometry(18.2, 0.72, 1.15),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })
    );
    mainLintel.position.set(0, 6.45, 0);
    const centerCap = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.85, 1.35),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.68 })
    );
    centerCap.position.set(0, 7.95, 0);
    const qyTex = makeShopBannerTexture('清源山 · 第一山', '国家5A级风景名胜区 · 宋代老君造像', 'dark');
    const qyBoard = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 1.55, 0.26),
      new THREE.MeshStandardMaterial({
        map: qyTex,
        emissiveMap: qyTex,
        emissive: new THREE.Color(0xffe4b5),
        emissiveIntensity: 0.62,
      })
    );
    qyBoard.position.set(0, 7.12, 0);
    arch.add(mainLintel, centerCap, qyBoard);
    g.add(arch);

    // 山门旁候客「泉州小白」接驳车与迎客古榕
    this.xiaobaiSlots.push({ x: 602, y: gateY + 0.18, z: -1648, rotY: 0.4, scale: 1.0 });
    this.treeSlots.push({ x: 598, y: gateY + 0.18, z: -1660, rotY: 0.6, scale: 1.35 });
    this.treeSlots.push({ x: 638, y: gateY + 0.18, z: -1660, rotY: 2.1, scale: 1.35 });

    // 老君岩半山拜台 (618, -1765) 三面青石雕花望柱护栏 + 登山御道双侧石栏 + 双翼朱红六角观山凉亭
    const terraceY = this.getElevation(618, -1765) + 0.2;
    this.buildStoneBalustrade(g, 590, -1792, 590, -1737, terraceY);
    this.buildStoneBalustrade(g, 646, -1792, 646, -1737, terraceY);
    this.buildStoneBalustrade(g, 590, -1737, 612.2, -1737, terraceY);
    this.buildStoneBalustrade(g, 623.8, -1737, 646, -1737, terraceY);

    // 登山御道两侧坡面扶手石栏与山道庭院灯 (z: -1662 -> -1737)
    for (let z = -1666; z >= -1730; z -= 16) {
      const zNext = Math.max(-1736, z - 16);
      const yMid = (this.getElevation(618, z) + this.getElevation(618, zNext)) * 0.5 + 0.18;
      this.buildStoneBalustrade(g, 613.0, z, 613.0, zNext, yMid, 4.0);
      this.buildStoneBalustrade(g, 623.0, z, 623.0, zNext, yMid, 4.0);
      this.lampSlots.push({ x: 612.2, y: yMid, z: (z + zNext) * 0.5, rotY: Math.PI / 2, scale: 0.9 });
      this.lampSlots.push({ x: 623.8, y: yMid, z: (z + zNext) * 0.5, rotY: -Math.PI / 2, scale: 0.9 });
    }

    g.add(
      this.buildMinnanHexPavilion(602.5, terraceY, -1754),
      this.buildMinnanHexPavilion(633.5, terraceY, -1754)
    );
    this.treeSlots.push({ x: 593, y: terraceY, z: -1776, rotY: 0.9, scale: 1.4 });
    this.treeSlots.push({ x: 643, y: terraceY, z: -1776, rotY: 2.3, scale: 1.4 });

    this.group.add(g);
  }

  /**
   * 7. 丰泽江滨公园 360m 亲水生态绿道 + 汉白玉驳岸栏杆 + 观江双亭 + 万达至江滨纵向连接大道 (1480, 1875)
   */
  private buildFengzeRiversideGreenway() {
    const baseY = Math.max(0.9, this.getElevation(1480, 1855));
    const g = new THREE.Group();

    // 1. 晋江北岸 360m 花岗岩防洪驳岸石墙 + 360m×62m 滨江公园花岗岩大广场 (x: 1300..1660, z: 1828..1890)
    const seawall = new THREE.Mesh(new THREE.BoxGeometry(364, baseY + 1.8, 2.4), this.curbMat);
    seawall.position.set(1480, (baseY - 1.4) * 0.5, 1889.6);
    const parkPlaza = new THREE.Mesh(new THREE.BoxGeometry(364, 0.22, 62), this.granitePlazaMat);
    parkPlaza.position.set(1480, baseY + 0.08, 1859);
    parkPlaza.receiveShadow = true;
    g.add(seawall, parkPlaza);

    // 沿江岸线连续 360m 汉白玉石雕望柱亲水护栏 (z = 1889.2)
    for (let x = 1300; x < 1660; x += 45) {
      this.buildStoneBalustrade(g, x, 1889.2, x + 45, 1889.2, baseY + 0.18, 3.75);
    }

    // 2. 360m 铁锈红透水塑胶生态慢跑/骑行绿道 (z = 1844, 宽 5.4m) + 两侧翠绿草坪花坛带
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.78 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.88 });
    const greenway = new THREE.Mesh(new THREE.BoxGeometry(360, 0.25, 5.4), trackMat);
    greenway.position.set(1480, baseY + 0.105, 1844);
    greenway.receiveShadow = true;
    g.add(greenway);

    const dashGeos: THREE.BufferGeometry[] = [];
    for (let x = 1306; x <= 1654; x += 6) {
      const d = new THREE.BoxGeometry(2.6, 0.02, 0.14);
      d.translate(x, baseY + 0.24, 1844);
      dashGeos.push(d);
    }
    g.add(new THREE.Mesh(mergeGeometries(dashGeos, false)!, this.whiteLineMat));
    dashGeos.forEach((x) => x.dispose());

    for (const lx of [1365, 1418, 1542, 1595]) {
      const bedRim = new THREE.Mesh(new THREE.BoxGeometry(38, 0.36, 8.5), this.curbMat);
      bedRim.position.set(lx, baseY + 0.22, 1854);
      const grass = new THREE.Mesh(new THREE.BoxGeometry(36.8, 0.40, 7.3), lawnMat);
      grass.position.set(lx, baseY + 0.24, 1854);
      g.add(bedRim, grass);
    }

    // 3. 音乐喷泉东西两翼对称朱红重檐观江凉亭 + 24H 滨江现代茶歇便利店 + 晋江水面游弋彩绘木渔船
    g.add(
      this.buildMinnanHexPavilion(1442, baseY + 0.18, 1873),
      this.buildMinnanHexPavilion(1518, baseY + 0.18, 1873)
    );
    this.kioskSlots.push({ x: 1544, y: baseY + 0.2, z: 1835, rotY: 0, scale: 1.0 });
    this.riverBoatSlots.push({ x: 1446, y: 0.24, z: 1928, rotY: 1.42, scale: 1.05 });
    this.riverBoatSlots.push({ x: 1524, y: 0.24, z: 1952, rotY: -1.65, scale: 1.0 });

    // 4. 江滨北路双向四车道林荫景观大道 (z = 1820) + 浦西万达直达江滨公园纵向四车道中轴大道 (x = 1480, z: 1552..1820)
    const jiangbinRoad = new THREE.Mesh(new THREE.BoxGeometry(364, 0.25, 16), this.asphaltMat);
    jiangbinRoad.position.set(1480, baseY + 0.11, 1820);
    jiangbinRoad.receiveShadow = true;
    g.add(jiangbinRoad);
    for (const off of [-0.22, 0.22]) {
      const yl = new THREE.Mesh(new THREE.BoxGeometry(362, 0.02, 0.15), this.yellowLineMat);
      yl.position.set(1480, baseY + 0.245, 1820 + off);
      g.add(yl);
    }

    // 万达至江滨纵向连接大道（按 24m 分段贴合地形高程，两侧配齐行道榕树与路灯）
    for (let z = 1564; z <= 1808; z += 24) {
      const ySeg = this.getElevation(1480, z);
      const linkSeg = new THREE.Mesh(new THREE.BoxGeometry(16, 0.24, 25.5), this.asphaltMat);
      linkSeg.position.set(1480, ySeg + 0.11, z);
      linkSeg.receiveShadow = true;
      const linkSwL = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.20, 25.5), this.granitePlazaMat);
      linkSwL.position.set(1469.8, ySeg + 0.09, z);
      const linkSwR = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.20, 25.5), this.granitePlazaMat);
      linkSwR.position.set(1490.2, ySeg + 0.09, z);
      const linkYl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 25.2), this.yellowLineMat);
      linkYl.position.set(1480, ySeg + 0.12, z);
      g.add(linkSeg, linkSwL, linkSwR, linkYl);

      this.treeSlots.push({ x: 1469.5, y: ySeg + 0.18, z, rotY: z * 0.3, scale: 1.05 });
      this.treeSlots.push({ x: 1490.5, y: ySeg + 0.18, z, rotY: z * 0.5, scale: 1.05 });
      if (z % 48 === 28) {
        this.lampSlots.push({ x: 1471.2, y: ySeg + 0.18, z: z + 8, rotY: Math.PI / 2, scale: 1.05 });
        this.lampSlots.push({ x: 1488.8, y: ySeg + 0.18, z: z + 8, rotY: -Math.PI / 2, scale: 1.05 });
      }
    }

    for (let x = 1312; x <= 1648; x += 24) {
      if (Math.abs(x - 1480) > 18) {
        this.treeSlots.push({ x, y: baseY + 0.18, z: 1837.5, rotY: x * 0.4, scale: 1.12 });
      }
      if (Math.abs(x - 1480) > 46) {
        this.treeSlots.push({ x, y: baseY + 0.18, z: 1883.5, rotY: x * 0.7, scale: 1.18 });
      }
      this.lampSlots.push({ x: x + 6, y: baseY + 0.18, z: 1886.8, rotY: Math.PI, scale: 1.0 });
      this.lampSlots.push({ x, y: baseY + 0.18, z: 1829.2, rotY: 0, scale: 1.05 });
    }

    this.group.add(g);
  }

  /**
   * 8. 晋江大桥南北立交互通桥头广场与引道防撞护栏 (3110, 2310) + 东海摩天轮滨海游乐广场 (6088, 2665)
   */
  private buildJinjiangBridgeInterchangeAndFerrisPlaza() {
    const g = new THREE.Group();
    const steelBlueMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      metalness: 0.65,
      roughness: 0.3,
    });
    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.88 });

    // --- A. 晋江大桥南岸立交桥头互通广场 (z: 2456..2565) 与北岸立交桥头广场 (z: 2080..2198) ---
    for (const side of ['south', 'north'] as const) {
      const isSouth = side === 'south';
      const zCenter = isSouth ? 2508 : 2142;
      const baseY = Math.max(1.2, this.getElevation(3110, zCenter));

      // 桥头十字立交基底花岗岩广场 + 纵向引桥主干道 + 东西向滨江互通干道
      const interchangePad = new THREE.Mesh(new THREE.BoxGeometry(190, 0.20, 108), this.granitePlazaMat);
      interchangePad.position.set(3110, baseY + 0.07, zCenter);
      interchangePad.receiveShadow = true;

      const mainApproach = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.25, 112), this.asphaltMat);
      mainApproach.position.set(3110, baseY + 0.11, zCenter);
      mainApproach.receiveShadow = true;

      const crossAvenue = new THREE.Mesh(new THREE.BoxGeometry(240, 0.25, 16.0), this.asphaltMat);
      crossAvenue.position.set(3110, baseY + 0.11, zCenter);
      crossAvenue.receiveShadow = true;

      const ylNS = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.27, 110), this.yellowLineMat);
      ylNS.position.set(3110, baseY + 0.12, zCenter);
      const ylEW = new THREE.Mesh(new THREE.BoxGeometry(236, 0.27, 0.26), this.yellowLineMat);
      ylEW.position.set(3110, baseY + 0.12, zCenter);
      g.add(interchangePad, mainApproach, crossAvenue, ylNS, ylEW);

      // 四角立交生态草坪绿岛与防撞路缘 + 浓荫榕树群
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const ix = 3110 + sx * 38;
          const iz = zCenter + sz * 28;
          const islandRim = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 15.2, 0.38, 24), this.curbMat);
          islandRim.position.set(ix, baseY + 0.22, iz);
          const islandGrass = new THREE.Mesh(new THREE.CylinderGeometry(13.6, 13.6, 0.42, 24), lawnMat);
          islandGrass.position.set(ix, baseY + 0.24, iz);
          g.add(islandRim, islandGrass);
          this.treeSlots.push({ x: ix, y: baseY + 0.35, z: iz, rotY: ix + iz, scale: 1.32 });
          this.treeSlots.push({ x: ix + sx * 8, y: baseY + 0.35, z: iz + sz * 5, rotY: ix, scale: 1.08 });
        }
      }

      // 引桥口两侧高规格混凝土防撞墙 + 蓝色钢结构防抛护栏 + 高速级门架绿底指路牌
      const gateZ = isSouth ? 2472 : 2182;
      const gantry = new THREE.Group();
      gantry.position.set(3110, baseY + 0.18, gateZ);
      const postMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.3 });
      for (const px of [-9.4, 9.4]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 6.8, 12), postMat);
        post.position.set(px, 3.4, 0);
        gantry.add(post);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.38, 0.38), postMat);
      beam.position.set(0, 6.3, 0);
      const signTex = makeShopBannerTexture(
        isSouth ? '⬆ 晋江大桥 · 中心市区' : '⬇ 晋江大桥 · 晋江南岸',
        'JINJIANG BRIDGE · 丰海路 / 江滨大道互通',
        'blue'
      );
      const signMesh = new THREE.Mesh(
        new THREE.BoxGeometry(11.6, 2.05, 0.24),
        new THREE.MeshStandardMaterial({
          map: signTex,
          emissiveMap: signTex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.48,
        })
      );
      signMesh.position.set(0, 6.15, 0);
      gantry.add(beam, signMesh);
      g.add(gantry);

      for (let x = 3010; x <= 3210; x += 28) {
        if (Math.abs(x - 3110) > 16) {
          this.lampSlots.push({ x, y: baseY + 0.18, z: zCenter - 9.2, rotY: 0, scale: 1.08 });
          this.lampSlots.push({ x, y: baseY + 0.18, z: zCenter + 9.2, rotY: Math.PI, scale: 1.08 });
        }
      }
    }

    // 南引桥斜坡 (z: 2424..2458, 顶高 6.82m -> 1.82m) 双侧升级蓝色钢构护栏立柱 + 全桥南北对称高杆桥灯序列
    const rampPitch = Math.atan2(5.0, 34);
    const rampRailGroup = new THREE.Group();
    rampRailGroup.position.set(3110, 4.05, 2441);
    rampRailGroup.rotation.x = rampPitch;
    const rampLen = Math.hypot(34, 5.0);
    for (const sx of [-7.15, 7.15]) {
      const topTube = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, rampLen), steelBlueMat);
      topTube.position.set(sx, 1.28, 0);
      rampRailGroup.add(topTube);
      for (let rz = -15; rz <= 15; rz += 3.75) {
        const stanchion = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.16), steelBlueMat);
        stanchion.position.set(sx, 1.02, rz);
        rampRailGroup.add(stanchion);
      }
    }
    g.add(rampRailGroup);

    // 主桥面与引桥两侧跨江对称路灯 (z: 2230..2420, 桥面顶高 y=7.1m)
    for (let bz = 2232; bz <= 2416; bz += 23) {
      this.lampSlots.push({ x: 3102.9, y: 7.05, z: bz, rotY: Math.PI / 2, scale: 1.05 });
      this.lampSlots.push({ x: 3117.1, y: 7.05, z: bz, rotY: -Math.PI / 2, scale: 1.05 });
    }

    // --- B. 东海摩天轮滨海游乐花岗岩广场 (6088, 2665) ---
    const ferrisY = Math.max(1.0, this.getElevation(6088, 2665));
    const ferrisPlaza = new THREE.Mesh(new THREE.BoxGeometry(148, 0.22, 118), this.granitePlazaMat);
    ferrisPlaza.position.set(6088, ferrisY + 0.08, 2665);
    ferrisPlaza.receiveShadow = true;
    g.add(ferrisPlaza);

    // 摩天轮南侧临海观景汉白玉护栏 (z = 2722)
    for (let x = 6018; x < 6158; x += 35) {
      this.buildStoneBalustrade(g, x, 2722, x + 35, 2722, ferrisY + 0.18, 3.5);
    }

    // 东海之眼摩天轮发光迎宾拱门 (6088, 2681) + 24H 现代便利店 + 环广场古榕与路灯
    const fwGate = new THREE.Group();
    fwGate.position.set(6088, ferrisY + 0.18, 2681);
    for (const px of [-6.4, 6.4]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 6.2, 14), steelBlueMat);
      col.position.set(px, 3.1, 0);
      fwGate.add(col);
    }
    const fwTex = makeShopBannerTexture('东海之眼 · 摩天轮公园', 'QUANZHOU BAY FERRIS WHEEL PLAZA', 'blue');
    const fwSign = new THREE.Mesh(
      new THREE.BoxGeometry(13.6, 1.55, 0.34),
      new THREE.MeshStandardMaterial({
        map: fwTex,
        emissiveMap: fwTex,
        emissive: new THREE.Color(0xe0f2fe),
        emissiveIntensity: 0.72,
      })
    );
    fwSign.position.set(0, 5.85, 0);
    fwGate.add(fwSign);
    g.add(fwGate);

    this.kioskSlots.push({ x: 6118, y: ferrisY + 0.2, z: 2678, rotY: -0.5, scale: 1.0 });
    for (const [tx, tz] of [
      [6046, 2686],
      [6130, 2686],
      [6042, 2642],
      [6134, 2642],
    ]) {
      this.treeSlots.push({ x: tx, y: ferrisY + 0.2, z: tz, rotY: tx * 0.4, scale: 1.25 });
      this.lampSlots.push({ x: tx + 6, y: ferrisY + 0.2, z: tz + 4, rotY: 0, scale: 1.05 });
    }

    this.group.add(g);
  }

  /**
   * 异步批量克隆挂载高精度 west-qilou.glb（含 512px 红砖贴图与三连拱柱廊）、古榕树与复古铸铁街灯
   */
  private async loadSharedModelsIntoSlots() {
    const loader = createSharedGltfLoader();

    // 1. 连绵闽南红砖南洋骑楼群 + 老字号门头店招
    try {
      const qilouGltf = await loader.loadAsync('/models/west-qilou.glb');
      const proto = qilouGltf.scene;
      proto.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });

      const bannerCache = new Map<string, THREE.MeshStandardMaterial>();
      const getBannerMat = (name: string) => {
        let mat = bannerCache.get(name);
        if (!mat) {
          const tex = makeShopBannerTexture(name, '泉州古城传统名店', 'dark');
          mat = new THREE.MeshStandardMaterial({
            map: tex,
            emissiveMap: tex,
            emissive: new THREE.Color(0xffe4b5),
            emissiveIntensity: 0.52,
            roughness: 0.4,
          });
          bannerCache.set(name, mat);
        }
        return mat;
      };
      const bannerGeo = new THREE.BoxGeometry(4.2, 1.05, 0.16);

      for (const slot of this.qilouSlots) {
        const inst = proto.clone(true);
        inst.position.set(slot.x, slot.y, slot.z);
        inst.rotation.y = slot.rotY;
        inst.scale.set(slot.scaleX ?? 1.0, slot.scaleY ?? 1.0, 1.0);
        if (slot.shopName) {
          const sign = new THREE.Mesh(bannerGeo, getBannerMat(slot.shopName));
          // 悬挂在一层中央拱券门楣正上方 (z = +5.85)
          sign.position.set(0, 3.85, 5.88);
          inst.add(sign);
        }
        this.group.add(inst);
      }
    } catch {
      // 忽略模型缺失
    }

    // 2. 闽南浓荫古榕树群
    try {
      const treeGltf = await loader.loadAsync('/models/lush-street-tree.glb');
      const treeProto = treeGltf.scene;
      treeProto.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
          const mat = m.material as THREE.MeshStandardMaterial;
          if (m.name.includes('Leaf')) {
            mat.alphaTest = 0.4;
            mat.side = THREE.DoubleSide;
          }
        }
      });
      for (const t of this.treeSlots) {
        const inst = treeProto.clone(true);
        inst.position.set(t.x, t.y, t.z);
        inst.rotation.y = t.rotY;
        inst.scale.setScalar(t.scale);
        this.group.add(inst);
      }
    } catch {
      // 忽略模型缺失
    }

    // 3. 复古铸铁街灯群
    try {
      const lampGltf = await loader.loadAsync('/models/street-lamp.glb');
      const lampProto = lampGltf.scene;
      for (const l of this.lampSlots) {
        const inst = lampProto.clone(true);
        inst.position.set(l.x, l.y, l.z);
        inst.rotation.y = l.rotY;
        inst.scale.setScalar(l.scale);
        this.group.add(inst);
      }
    } catch {
      // 忽略模型缺失
    }

    // 4. 现代 24H 便利店茶歇亭、泉州小白接驳车与江面彩绘木渔船
    try {
      if (this.kioskSlots.length > 0) {
        const kioskGltf = await loader.loadAsync('/models/modern-convenience-kiosk.glb');
        for (const k of this.kioskSlots) {
          const inst = kioskGltf.scene.clone(true);
          inst.position.set(k.x, k.y, k.z);
          inst.rotation.y = k.rotY;
          inst.scale.setScalar(k.scale);
          this.group.add(inst);
        }
      }
      if (this.xiaobaiSlots.length > 0) {
        const xbGltf = await loader.loadAsync('/models/quanzhou-xiaobai.glb');
        for (const xb of this.xiaobaiSlots) {
          const inst = xbGltf.scene.clone(true);
          inst.position.set(xb.x, xb.y, xb.z);
          inst.rotation.y = xb.rotY;
          inst.scale.setScalar(xb.scale);
          this.group.add(inst);
        }
      }
      if (this.riverBoatSlots.length > 0) {
        const boatGltf = await loader.loadAsync('/models/minnan-fishing-boat.glb');
        for (const b of this.riverBoatSlots) {
          const inst = boatGltf.scene.clone(true);
          inst.position.set(b.x, b.y, b.z);
          inst.rotation.y = b.rotY;
          inst.scale.setScalar(b.scale);
          this.group.add(inst);
        }
      }
    } catch {
      // 忽略模型缺失
    }
  }

  public dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) m.geometry.dispose();
    });
    this.asphaltMat.dispose();
    this.stoneStreetMat.dispose();
    this.granitePlazaMat.dispose();
    this.curbMat.dispose();
    this.yellowLineMat.dispose();
    this.whiteLineMat.dispose();
    this.redBrickMat.dispose();
    this.lanternGlowMat.dispose();
  }
}
