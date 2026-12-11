import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface PropertyListing {
  id: string;
  name: string;
  area: string;
  desc: string;
  price: number;
  rentPerMin: number;
  spawnPos: { x: number; y: number; z: number };
  lookTarget: { x: number; y: number; z: number };
}

export interface ElevatedDeckPlatform {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  surfaceY: number;
}

export const QUANZHOU_PROPERTIES: PropertyListing[] = [
  {
    id: 'west_courtyard',
    name: '西街·刺桐红砖燕尾脊古厝小院',
    area: '鲤城区·西街核心区',
    desc: '推门可见开元寺双塔，配闽南红砖茶庭石桌与私家停车坪（每分钟租金 +18币）',
    price: 160,
    rentPerMin: 18,
    spawnPos: { x: -196, y: 5.75, z: -53 },
    lookTarget: { x: -240, y: 16, z: -85 },
  },
  {
    id: 'wanda_sky_deck',
    name: '丰泽江滨·万达 52m 临江大平层露台',
    area: '丰泽区·浦西万达商圈',
    desc: '52米高空悬挑无边际玻璃观景露台，俯瞰晋江与丰泽楼群（每分钟租金 +35币）',
    price: 320,
    rentPerMin: 35,
    spawnPos: { x: 1480, y: 53.2, z: 1465 },
    lookTarget: { x: 1560, y: 35, z: 1620 },
  },
  {
    id: 'cbd_cloud_penthouse',
    name: '东海CBD·86m 云端海景豪宅与空中车展厅',
    area: '丰泽区·东海滨海大道',
    desc: '86米高空全景玻璃悬挑会客厅 + 旋转超跑空中展台，俯瞰春笋塔与跨海大桥（每分钟租金 +60币）',
    price: 480,
    rentPerMin: 60,
    spawnPos: { x: 5648, y: 86.6, z: 2623 },
    lookTarget: { x: 5745, y: 58, z: 2592 },
  },
];

/**
 * 单机房产置业与 86m 云端海景顶层豪宅实体空间构建器（对标《网上南宁》progression/housing）：
 * - 在东海 CBD 86m 高空与浦西万达 52m 高空构建可真实站立漫步的全景玻璃观景露台、发光大理石吧台、现代沙发与空中旋转超跑展台
 */
export class HousingAndPropertyVisuals {
  public readonly group = new THREE.Group();
  public readonly elevatedDecks: ElevatedDeckPlatform[] = [];
  private turntable: THREE.Group | null = null;

  constructor(getElevation: (x: number, z: number) => number) {
    this.group.name = 'QuanzhouHousingVisuals';
    this.buildWestStreetCourtyard(getElevation(-196, -54));
    this.buildSkyPenthouseDeck(1480, 52.8, 1466, 18, 14, false);
    this.buildSkyPenthouseDeck(5648, 86.2, 2624, 24, 16, true);
  }

  private buildWestStreetCourtyard(baseY: number) {
    const g = new THREE.Group();
    g.position.set(-196, baseY, -54);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.7 });
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.68 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.65 });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xff2e2e,
      emissive: 0xff2424,
      emissiveIntensity: 2.2,
    });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.28, 10), stoneMat);
    floor.position.y = 0.14;
    // 红砖矮院墙与八角石茶桌
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(12, 2.2, 0.4), brickMat);
    backWall.position.set(0, 1.1, -4.8);
    const table = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.85, 0.78, 8), woodMat);
    table.position.set(0, 0.65, -1.2);
    for (const sx of [-1.45, 1.45]) {
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.46, 8), stoneMat);
      stool.position.set(sx, 0.48, -1.2);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), lanternMat);
      lantern.position.set(sx * 2.8, 2.35, -4.5);
      g.add(stool, lantern);
    }

    g.add(floor, backWall, table);
    this.group.add(g);
  }

  private buildSkyPenthouseDeck(
    cx: number,
    deckY: number,
    cz: number,
    w: number,
    d: number,
    withCarShowroom: boolean
  ) {
    const g = new THREE.Group();
    g.position.set(cx, deckY, cz);

    const floorMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      roughness: 0.18,
      metalness: 0.35,
      clearcoat: 0.85,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.85,
      roughness: 0.2,
    });
    const glassRailMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      roughness: 0.05,
      metalness: 0.1,
      transparent: true,
      opacity: 0.36,
    });
    const warmLedMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.0,
    });
    const sofaMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });

    // 悬挑空中豪宅大理石地台 + 底部金色轮廓洗墙灯带
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.55, d), floorMat);
    slab.receiveShadow = true;
    const ledTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.14, d + 0.16), warmLedMat);
    ledTrim.position.y = -0.22;

    // 顶棚流线铝合金遮阳廊架 (Pergola Canopy)
    const roofCanopy = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.28, d * 0.65), frameMat);
    roofCanopy.position.set(0, 4.2, 2.2);
    for (const px of [-w * 0.4, w * 0.4]) {
      for (const pz of [-0.5, d * 0.42]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 4.2, 12), frameMat);
        col.position.set(px, 2.1, pz);
        g.add(col);
      }
    }

    // 四周无边际钢化玻璃安全护栏 (高 1.25m)
    const railFront = new THREE.Mesh(new THREE.BoxGeometry(w, 1.22, 0.08), glassRailMat);
    railFront.position.set(0, 0.88, -d * 0.5 + 0.05);
    const railBack = new THREE.Mesh(new THREE.BoxGeometry(w, 1.22, 0.08), glassRailMat);
    railBack.position.set(0, 0.88, d * 0.5 - 0.05);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.22, d), glassRailMat);
    railL.position.set(-w * 0.5 + 0.05, 0.88, 0);
    const railR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.22, d), glassRailMat);
    railR.position.set(w * 0.5 - 0.05, 0.88, 0);

    // 现代海景会客沙发组与发光大理石香槟吧台
    const sofaMain = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.72, 1.35), sofaMat);
    sofaMain.position.set(-4.2, 0.62, 2.8);
    const barIsland = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.05, 1.1), frameMat);
    barIsland.position.set(-4.2, 0.8, -1.6);
    const barLight = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.95), warmLedMat);
    barLight.position.set(-4.2, 1.34, -1.6);

    g.add(slab, ledTrim, roofCanopy, railFront, railBack, railL, railR, sofaMain, barIsland, barLight);

    // 86m 东海云端豪宅专属：360° 发光旋转超跑空中展台 (Sky Showroom Turntable)
    if (withCarShowroom) {
      const stageRing = new THREE.Mesh(
        new THREE.CylinderGeometry(3.4, 3.6, 0.18, 32),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.2 })
      );
      stageRing.position.set(5.2, 0.36, 0.5);
      const neonHalo = new THREE.Mesh(
        new THREE.TorusGeometry(3.45, 0.07, 8, 48),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x38bdf8,
          emissiveIntensity: 2.8,
        })
      );
      neonHalo.rotation.x = Math.PI / 2;
      neonHalo.position.set(5.2, 0.44, 0.5);

      const turntable = new THREE.Group();
      turntable.position.set(5.2, 0.45, 0.5);
      this.turntable = turntable;

      void new GLTFLoader().loadAsync('/models/supercar.glb').then((gltf) => {
        const showCar = gltf.scene;
        const goldPaint = new THREE.MeshPhysicalMaterial({
          color: 0xf59e0b,
          metalness: 0.65,
          roughness: 0.09,
          clearcoat: 1.0,
          envMapIntensity: 2.1,
        });
        showCar.traverse((c) => {
          const m = c as THREE.Mesh;
          if (m.isMesh && m.name.includes('Supercar_Body')) {
            m.material = goldPaint;
          }
        });
        turntable.add(showCar);
      }).catch(() => {});

      g.add(stageRing, neonHalo, turntable);
    }

    this.group.add(g);
    this.elevatedDecks.push({
      minX: cx - w * 0.5 + 0.6,
      maxX: cx + w * 0.5 - 0.6,
      minZ: cz - d * 0.5 + 0.6,
      maxZ: cz + d * 0.5 - 0.6,
      surfaceY: deckY + 0.28,
    });
  }

  public update(dt: number) {
    if (this.turntable) {
      this.turntable.rotation.y += dt * 0.45;
    }
  }

  public dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) m.geometry.dispose();
    });
  }
}
