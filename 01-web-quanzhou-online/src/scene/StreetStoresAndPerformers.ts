import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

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
  private performerBows: THREE.Object3D[] = [];
  private noteRings: THREE.Mesh[] = [];
  private loader = new GLTFLoader();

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

    // 挂载 Blender 5.3 现代圆角铝板落地玻璃 24H 便利店精模（含多层发光冷柜、收银岛台与店外遮阳伞咖啡圆桌）
    void this.loader.loadAsync('/models/modern-convenience-kiosk.glb').then((gltf) => {
      const kiosk = gltf.scene;
      kiosk.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      g.add(kiosk);
    }).catch(() => {});

    // 标志性发光红白门头中文灯箱
    const signTex = makeStoreSignTexture('美宜佳 MEIYIJIA', '便利店', 'meiyijia');
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.95,
      roughness: 0.25,
    });
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.92, 0.28), signMat);
    signBox.position.set(0, 3.65, 2.32);

    g.add(signBox);
    this.group.add(g);
  }

  private buildMinnanTeaShop(spot: StreetSiteSpot, baseY: number) {
    const g = new THREE.Group();
    g.position.set(spot.x, baseY, spot.z);
    g.rotation.y = spot.rotY;

    // 挂载 Blender 5.3 闽南飞檐弧面青瓦木构古早味茶铺精模（含雕花挂落、不锈钢双锅、玻璃橱窗与八仙桌圆鼓凳）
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

    const signTex = makeStoreSignTexture(
      spot.id.includes('bingzheng') ? '秉正堂 · 四果汤' : '刺桐工夫茶铺',
      '泉州传统老字号',
      'teashop'
    );
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(4.1, 0.85, 0.18),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color(0xffe4b5),
        emissiveIntensity: 0.82,
      })
    );
    signBoard.position.set(0, 2.86, 1.16);

    g.add(signBoard);
    this.group.add(g);
  }

  private buildStreetPerformer(spot: StreetSiteSpot, baseY: number) {
    const g = new THREE.Group();
    g.position.set(spot.x, baseY, spot.z);
    g.rotation.y = spot.rotY;

    // 街头演出波斯红毯 + 实木圆鼓凳 + Blender 5.3 圆润 3D 南音艺人坐姿拉二胡精模
    const rug = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.1, 0.04, 28),
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.82 })
    );
    rug.position.y = 0.02;

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c2d16, roughness: 0.65 });
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.46, 16), woodMat);
    stool.position.set(0, 0.23, -0.08);

    // 精雕二胡（六角共鸣琴筒 + 琴杆 + 双琴轴 + 琴弓）
    const erhuGroup = new THREE.Group();
    erhuGroup.position.set(-0.14, 0.72, 0.24);
    const soundBox = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 6), woodMat);
    soundBox.rotation.x = Math.PI / 2;
    const erhuNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.96, 10), woodMat);
    erhuNeck.position.y = 0.48;
    erhuGroup.add(soundBox, erhuNeck);

    const bow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.76, 8),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.5 })
    );
    bow.rotation.z = Math.PI / 2;
    bow.position.set(0.08, 0.86, 0.30);
    this.performerBows.push(bow);

    void this.loader.loadAsync('/models/stylized-citizen.glb').then((gltf) => {
      const artist = gltf.scene;
      artist.position.set(0, -0.30, 0); // 屈膝坐于圆鼓凳高度
      const robeMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.65 });
      artist.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          if (m.name.includes('Char_Torso')) m.material = robeMat;
        }
        if (c.name === 'Char_LegL' || c.name === 'Char_LegR') {
          c.rotation.x = -1.25; // 坐姿屈腿
        }
        if (c.name === 'Char_ArmL') {
          c.rotation.x = -0.95; // 左手扶琴杆按弦
        }
        if (c.name === 'Char_ArmR') {
          c.rotation.x = -0.85; // 右手执弓
        }
      });
      g.add(artist);
    }).catch(() => {});

    // 复古弯钩暖黄宫灯立架
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.048, 2.45, 12), poleMat);
    lampPole.position.set(-1.18, 1.22, -0.35);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 16, 12),
      new THREE.MeshStandardMaterial({
        color: 0xffedd5,
        emissive: 0xf97316,
        emissiveIntensity: 2.5,
      })
    );
    bulb.scale.set(1, 1.22, 1);
    bulb.position.set(-1.18, 2.38, -0.35);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.15, 2.42, 32),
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

    g.add(rug, stool, erhuGroup, bow, lampPole, bulb, ring);
    this.group.add(g);
  }

  public update(elapsed: number) {
    for (let i = 0; i < this.performerBows.length; i++) {
      // 模拟艺人悠扬往复拉二胡琴弓动作
      this.performerBows[i].position.x = 0.08 + Math.sin(elapsed * 3.8 + i) * 0.16;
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
