import * as THREE from 'three';

export interface StreetSiteSpot {
  id: string;
  name: string;
  kind: 'convenience' | 'teashop' | 'performer';
  x: number;
  z: number;
  rotY: number;
  radius: number;
  promptText: string;
  actionDesc: string;
  cost: number;
}

export const QUANZHOU_STREET_SITES: StreetSiteSpot[] = [
  {
    id: 'meiyijia_cbd',
    name: '美宜佳 24H 便利店（东海CBD店）',
    kind: 'convenience',
    x: 5662,
    z: 2608.5,
    rotY: Math.PI,
    radius: 13,
    promptText: '按 [E] 进「美宜佳 24H 便利店」买冰镇功能饮（12币·氮气提速增益）',
    actionDesc: '购买冰镇海丝气泡饮，开启 120 秒涡轮提速增益 +20 经验！',
    cost: 12,
  },
  {
    id: 'nanyin_cbd',
    name: '滨海步道·南音二胡街头艺人',
    kind: 'performer',
    x: 5546,
    z: 2576.5,
    rotY: 0,
    radius: 14,
    promptText: '按 [E] 驻足听「闽南南音二胡艺人」演奏并打赏（5币·幸运祈福）',
    actionDesc: '聆听一曲《百鸟归巢》南音古调，心情舒畅 +35 经验！',
    cost: 5,
  },
  {
    id: 'meiyijia_wanda',
    name: '美宜佳 24H 便利店（浦西万达店）',
    kind: 'convenience',
    x: 1465,
    z: 1445,
    rotY: Math.PI,
    radius: 13,
    promptText: '按 [E] 进「美宜佳万达店」买冰镇冷泡茶（12币·氮气提速增益）',
    actionDesc: '喝下冰镇安溪铁观音冷泡茶，开启 120 秒涡轮提速增益 +20 经验！',
    cost: 12,
  },
  {
    id: 'bingzhengtang_west',
    name: '西街老字号·秉正堂石花膏',
    kind: 'teashop',
    x: -222,
    z: -35,
    rotY: 0,
    radius: 12,
    promptText: '按 [E] 品尝「西街秉正堂四果汤石花膏」（15币·恢复满状态+30经验）',
    actionDesc: '吃了一碗冰爽蜂蜜石花膏四果汤，地道古早味 +30 经验！',
    cost: 15,
  },
  {
    id: 'chahang_bell',
    name: '钟楼东街口·刺桐工夫茶铺',
    kind: 'teashop',
    x: 28,
    z: -14,
    rotY: 0,
    radius: 12,
    promptText: '按 [E] 在「刺桐工夫茶铺」喝茶歇脚（10币·+25经验）',
    actionDesc: '茶香四溢，老板笑着招呼：“来泉州半城烟火半城仙！” +25 经验',
    cost: 10,
  },
  {
    id: 'erhu_qingjing',
    name: '涂门街·古城二胡老艺人',
    kind: 'performer',
    x: 356,
    z: 472,
    rotY: 0,
    radius: 13,
    promptText: '按 [E] 听「涂门街老艺人」拉二胡并打赏（5币·+35经验）',
    actionDesc: '琴声悠扬回荡在千年涂门街骑楼下，获赠 +35 经验！',
    cost: 5,
  },
];

function makeStoreSignTexture(
  title: string,
  sub: string,
  style: 'meiyijia' | 'teashop'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  if (style === 'meiyijia') {
    // 经典红白双色 24H 便利店灯箱门头
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 355, 128);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(355, 0, 157, 128);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(0, 114, 512, 14);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, 26, 76);

    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 42px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('24H', 434, 62);
    ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
    ctx.fillText(sub, 434, 96);
  } else {
    // 闽南老字号黑底金字雕花木匾
    ctx.fillStyle = '#29150c';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 112);

    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 46px "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 256, 66);
    ctx.fillStyle = '#fbbf24';
    ctx.font = '24px "Microsoft YaHei", sans-serif';
    ctx.fillText(sub, 256, 102);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 沿街连锁便利店、泉州老字号茶铺与街头南音/二胡艺人 3D 场景组件（对标《网上南宁》meiyijia / StoreSites / streetErhuSite）
 */
export class StreetStoresAndPerformers {
  public readonly group = new THREE.Group();
  private performerArms: THREE.Mesh[] = [];
  private noteRings: THREE.Mesh[] = [];

  constructor(getElevation: (x: number, z: number) => number) {
    this.group.name = 'QuanzhouStreetStoresAndPerformers';

    for (const spot of QUANZHOU_STREET_SITES) {
      const y = getElevation(spot.x, spot.z) + (spot.x > 5200 ? 0.30 : 0.16);
      if (spot.kind === 'convenience') {
        this.buildConvenienceKiosk(spot, y);
      } else if (spot.kind === 'teashop') {
        this.buildMinnanTeaShop(spot, y);
      } else {
        this.buildStreetPerformer(spot, y);
      }
    }
  }

  private buildConvenienceKiosk(spot: StreetSiteSpot, baseY: number) {
    const g = new THREE.Group();
    g.position.set(spot.x, baseY, spot.z);
    g.rotation.y = spot.rotY;

    const frameMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, metalness: 0.2 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.08,
      transparent: true,
      opacity: 0.45,
    });
    const fridgeGlow = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xbae6fd,
      emissiveIntensity: 1.8,
    });

    // 便利店精致独立玻璃亭体 (宽 7.4m x 深 4.2m x 高 3.8m)
    const shell = new THREE.Mesh(new THREE.BoxGeometry(7.4, 3.6, 4.0), frameMat);
    shell.position.set(0, 1.8, -1.2);
    shell.castShadow = true;

    // 正面落地通透玻璃橱窗与内部发光饮料冷柜
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(6.6, 2.6, 0.12), glassMat);
    frontGlass.position.set(0, 1.35, 0.84);
    const fridge = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.2, 0.6), fridgeGlow);
    fridge.position.set(0, 1.25, -0.4);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.4, 0.18), darkMat);
    doorFrame.position.set(0, 1.2, 0.85);

    // 标志性发光红白门头灯箱
    const signTex = makeStoreSignTexture('美宜佳 MEIYIJIA', '便利店', 'meiyijia');
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.95,
      roughness: 0.25,
    });
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.05, 0.42), signMat);
    signBox.position.set(0, 3.35, 0.92);

    g.add(shell, frontGlass, fridge, doorFrame, signBox);
    this.group.add(g);
  }

  private buildMinnanTeaShop(spot: StreetSiteSpot, baseY: number) {
    const g = new THREE.Group();
    g.position.set(spot.x, baseY, spot.z);
    g.rotation.y = spot.rotY;

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.72 });
    const warmCounter = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.35,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xff2e2e,
      emissiveIntensity: 2.2,
    });

    const stall = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.4, 3.2), woodMat);
    stall.position.set(0, 1.7, -0.8);
    stall.castShadow = true;

    const counter = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.1, 0.8), warmCounter);
    counter.position.set(0, 0.65, 0.65);

    const signTex = makeStoreSignTexture(
      spot.id.includes('bingzheng') ? '秉正堂 · 四果汤' : '刺桐工夫茶铺',
      '泉州传统老字号',
      'teashop'
    );
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 1.0, 0.28),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color(0xffe4b5),
        emissiveIntensity: 0.75,
      })
    );
    signBoard.position.set(0, 3.15, 0.88);

    // 左右两盏闽南红灯笼
    for (const lx of [-2.5, 2.5]) {
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), lanternMat);
      lantern.scale.set(1, 1.22, 1);
      lantern.position.set(lx, 2.48, 1.05);
      g.add(lantern);
    }

    g.add(stall, counter, signBoard);
    this.group.add(g);
  }

  private buildStreetPerformer(spot: StreetSiteSpot, baseY: number) {
    const g = new THREE.Group();
    g.position.set(spot.x, baseY, spot.z);
    g.rotation.y = spot.rotY;

    // 街头演出红毯 + 暖光落地灯串立架 + 坐姿拉琴艺人 + 地面呼吸音符光圈
    const rug = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.1, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.85 })
    );
    rug.position.y = 0.02;

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
    const stool = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 0.55), woodMat);
    stool.position.y = 0.24;

    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.68, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.7 })
    );
    torso.position.set(0, 0.82, 0);
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.46, 0.46),
      new THREE.MeshStandardMaterial({ color: 0xf7cfa8 })
    );
    head.position.set(0, 1.42, 0);

    // 二胡/南音琴杆与往复拉弓手臂
    const erhuNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.15, 8), woodMat);
    erhuNeck.position.set(-0.18, 1.15, 0.28);
    const bowArmGeo = new THREE.BoxGeometry(0.65, 0.14, 0.14);
    const bowArm = new THREE.Mesh(
      bowArmGeo,
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 })
    );
    bowArm.position.set(0.15, 0.96, 0.30);
    this.performerArms.push(bowArm);

    // 暖黄灯笼立杆
    const lampPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.05, 2.45, 8),
      new THREE.MeshStandardMaterial({ color: 0x334155 })
    );
    lampPole.position.set(-1.15, 1.22, -0.35);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 10),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 2.6,
      })
    );
    bulb.position.set(-1.15, 2.42, -0.35);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.15, 2.42, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    this.noteRings.push(ring);

    g.add(rug, stool, torso, head, erhuNeck, bowArm, lampPole, bulb, ring);
    this.group.add(g);
  }

  public update(elapsed: number) {
    for (let i = 0; i < this.performerArms.length; i++) {
      // 模拟艺人悠扬往复拉二胡琴弓动作
      this.performerArms[i].position.x = 0.12 + Math.sin(elapsed * 3.8 + i) * 0.18;
    }
    for (let i = 0; i < this.noteRings.length; i++) {
      const s = 0.94 + Math.sin(elapsed * 2.8 + i) * 0.08;
      this.noteRings[i].scale.setScalar(s);
    }
  }

  public dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) m.geometry.dispose();
    });
  }
}
