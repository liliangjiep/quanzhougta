import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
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
 */
export class QuanzhouLandmarkStreetscapes {
  public readonly group = new THREE.Group();
  public readonly colliders: ColliderBox[] = [];

  private qilouSlots: QilouPlacement[] = [];
  private treeSlots: PropPlacement[] = [];
  private lampSlots: PropPlacement[] = [];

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
   * 异步批量克隆挂载高精度 west-qilou.glb（含 512px 红砖贴图与三连拱柱廊）、古榕树与复古铸铁街灯
   */
  private async loadSharedModelsIntoSlots() {
    const loader = new GLTFLoader();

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
