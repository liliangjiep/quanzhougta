import * as THREE from 'three';

export interface RoadSignConfig {
  title: string;
  sub: string;
  x: number;
  z: number;
  rotY?: number;
  kind?: 'street' | 'highway';
}

export const QUANZHOU_ROAD_SIGNS: RoadSignConfig[] = [
  { title: '西街', sub: 'West Street · 开元寺 300m', x: -24, z: -12, rotY: 0, kind: 'street' },
  { title: '中山北路', sub: 'Zhongshan N. Rd', x: 10, z: -18, rotY: Math.PI / 2, kind: 'street' },
  { title: '东街', sub: 'East Street', x: 35, z: -10, rotY: 0, kind: 'street' },
  { title: '开元寺 · 紫云屏', sub: 'Kaiyuan Temple', x: -420, z: -125, rotY: 0, kind: 'highway' },
  { title: '涂门街', sub: 'Tumen St · 清净寺 / 关岳庙', x: 310, z: 465, rotY: 0, kind: 'highway' },
  { title: '中山南路 · 天后宫', sub: 'Tianhou Palace', x: 15, z: 1185, rotY: 0, kind: 'street' },
  { title: '刺桐路', sub: 'Citong Road', x: 1750, z: 320, rotY: Math.PI / 2, kind: 'street' },
  { title: '浦西万达广场', sub: 'Puxi Wanda Plaza', x: 1420, z: 1430, rotY: 0, kind: 'highway' },
  { title: '晋江大桥', sub: 'Jinjiang Bridge ->', x: 2980, z: 2150, rotY: 0.4, kind: 'highway' },
  { title: '东海泰禾 · 泉州之眼', sub: 'Donghai Taihe Mall', x: 5980, z: 2560, rotY: 0, kind: 'highway' },
  { title: '蟳埔民俗村', sub: 'Xunpu Village · 簪花围', x: 7285, z: 2170, rotY: 0, kind: 'highway' },
  { title: '清源山 · 老君岩', sub: 'Qingyuan Mt · Laojun Rock', x: 608, z: -1685, rotY: 0, kind: 'highway' },
  { title: '洛阳古桥', sub: 'Luoyang Bridge · 宋代石桥', x: 8795, z: -4170, rotY: 0, kind: 'highway' },
];

/**
 * 根据实时世界坐标返回当前所处泉州真实区县与街道名称
 */
export function getQuanzhouLocationLabel(x: number, z: number, elev: number): string {
  if (x > 6150 && x <= 6520 && Math.abs(z - 2590) < 160) return '泉州湾 · 泉州湾跨海大桥';
  if (x >= 5200 && x <= 6200 && Math.abs(z - 2595) < 220) return '丰泽区 · 东海滨海CBD大道';
  if (Math.hypot(x - 618, z + 1765) < 260) return '清源山 · 宋代老君岩造像';
  if (z < -650 && elev > 35) return '清源山 · 国家风景名胜区';
  if (x > 1200 && z > 1500 && z < 3800 && elev < 1.5 && Math.hypot(x - 6088, z - 2649) > 350) {
    return '晋江下游 / 泉州湾水域';
  }
  if (Math.hypot(x, z) < 90) return '鲤城区 · 泉州钟楼';
  if (Math.hypot(x + 454, z + 200) < 220) return '鲤城区 · 开元寺东西塔';
  if (x > -500 && x < -10 && Math.abs(z + 45) < 120) return '鲤城区 · 西街历史文化街区';
  if (Math.hypot(x - 343, z - 490) < 140) return '鲤城区 · 涂门街清净寺';
  if (Math.hypot(x - 525, z - 479) < 120) return '鲤城区 · 通淮关岳庙';
  if (Math.hypot(x - 30, z - 1225) < 180) return '鲤城区 · 天后宫德济门';
  if (Math.hypot(x - 1480, z - 1480) < 350) return '丰泽区 · 浦西万达商圈';
  if (Math.hypot(x - 3110, z - 2293) < 420) return '丰泽区 · 晋江大桥';
  if (Math.hypot(x - 6088, z - 2649) < 450) return '丰泽区 · 东海泰禾摩天轮';
  if (Math.hypot(x - 7330, z - 2204) < 450) return '丰泽区 · 蟳埔民俗村';
  if (Math.hypot(x - 8814, z + 4275) < 550) return '洛江区 · 洛阳古桥';
  if (x < 1200 && z < 1600) return '鲤城区 · 泉州古城';
  if (z > 2800 && x < 4500) return '晋江市 · 晋江南岸';
  if (x >= 1200 && z < -1500) return '洛江区 / 城东片区';
  return '丰泽区 · 泉州中心城区';
}

function makeSignTexture(title: string, sub: string, kind: 'street' | 'highway'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = kind === 'highway' ? '#047857' : '#1d4ed8';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 236);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 58px "Microsoft YaHei", sans-serif';
  ctx.fillText(title, 256, 118);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '28px "Microsoft YaHei", sans-serif';
  ctx.fillText(sub, 256, 184);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildQuanzhouRoadSignsGroup(
  getElevation: (x: number, z: number) => number
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'QuanzhouRoadSigns';
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.3 });
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.14, 5.4, 8);

  for (const cfg of QUANZHOU_ROAD_SIGNS) {
    const y = getElevation(cfg.x, cfg.z);
    const holder = new THREE.Group();
    holder.position.set(cfg.x, y, cfg.z);
    holder.rotation.y = cfg.rotY ?? 0;

    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 2.7;
    pole.castShadow = true;

    const tex = makeSignTexture(cfg.title, cfg.sub, cfg.kind ?? 'street');
    const boardMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.45,
      roughness: 0.4,
    });
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.4, 0.18), boardMat);
    board.position.y = 5.4;
    board.castShadow = true;

    holder.add(pole, board);
    group.add(holder);
  }
  return group;
}
