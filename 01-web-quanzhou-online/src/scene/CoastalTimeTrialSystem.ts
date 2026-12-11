import * as THREE from 'three';

export interface TimeTrialSnapshot {
  active: boolean;
  currentGate: number; // 0..totalGates-1
  totalGates: number;
  elapsedMs: number;
  bestMs: number | null;
  lastMs: number | null;
  gateLabel: string;
}

interface RaceGateDef {
  x: number;
  z: number;
  yOffset: number;
  label: string;
}

export const COASTAL_RACE_GATES: RaceGateDef[] = [
  { x: 5528, z: 2592.4, yOffset: 0.22, label: '起点 · 东海滨海CBD西口' },
  { x: 5695, z: 2592.4, yOffset: 0.22, label: 'CP2 · 海丝金融塔门前' },
  { x: 5885, z: 2592.4, yOffset: 0.22, label: 'CP3 · 东海泰禾商业街' },
  { x: 6065, z: 2592.4, yOffset: 0.22, label: 'CP4 · 泉州之眼摩天轮' },
  { x: 6218, z: 2592.4, yOffset: 8.55, label: 'CP5 · 泉州湾跨海大桥引桥顶' },
  { x: 6415, z: 2592.4, yOffset: 8.55, label: '终点 · 泉州湾跨海大桥主索塔' },
];

const PB_STORAGE_KEY = 'quanzhou-coastal-trial-pb-v1';

function makeGateBannerTexture(title: string, isFinish: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isFinish ? '#7c2d12' : '#064e3b';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = isFinish ? '#fb923c' : '#34d399';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 88);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 61);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 东海滨海大道 → 泉州湾跨海大桥 单机霓虹拱门极速计时赛系统（对标《网上南宁》kart/board/self）
 */
export class CoastalTimeTrialSystem {
  public readonly group = new THREE.Group();
  private gateMeshes: {
    holder: THREE.Group;
    ringMat: THREE.MeshStandardMaterial;
    def: RaceGateDef;
  }[] = [];

  private active = false;
  private currentGate = 0;
  private elapsedMs = 0;
  private bestMs: number | null = null;
  private lastMs: number | null = null;

  constructor(getElevation: (x: number, z: number) => number) {
    this.group.name = 'CoastalTimeTrialSystem';
    try {
      const saved = localStorage.getItem(PB_STORAGE_KEY);
      if (saved && Number.isFinite(Number(saved))) {
        this.bestMs = Number(saved);
      }
    } catch {
      // 忽略本地存储读取异常
    }

    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.78,
      roughness: 0.25,
    });

    COASTAL_RACE_GATES.forEach((def, idx) => {
      const holder = new THREE.Group();
      const groundY = getElevation(def.x, def.z) + def.yOffset;
      holder.position.set(def.x, groundY, 2590);

      const isStart = idx === 0;
      const isFinish = idx === COASTAL_RACE_GATES.length - 1;
      const baseHex = isFinish ? 0xf97316 : isStart ? 0x10b981 : 0x38bdf8;

      const ringMat = new THREE.MeshStandardMaterial({
        color: baseHex,
        emissive: baseHex,
        emissiveIntensity: isStart ? 2.4 : 0.9,
        roughness: 0.2,
      });

      // 横跨双向四车道的霓虹赛事龙门拱架（宽 21m，高 7.2m，不遮挡上方交通指路绿牌）
      for (const sz of [-10.4, 10.4]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 6.4, 12), pillarMat);
        post.position.set(0, 3.2, sz);
        const neonStrip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 5.8, 0.22), ringMat);
        neonStrip.position.set(0, 3.1, sz > 0 ? sz - 0.2 : sz + 0.2);
        holder.add(post, neonStrip);
      }

      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 21.2), ringMat);
      topBeam.position.set(0, 6.35, 0);
      holder.add(topBeam);

      if (isStart || isFinish) {
        const bannerTex = makeGateBannerTexture(
          isStart ? '🏁 滨海跨海计时赛 · 起点' : '🏆 泉州湾跨海大桥 · 终点',
          isFinish
        );
        const banner = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 1.35, 9.6),
          new THREE.MeshStandardMaterial({
            map: bannerTex,
            emissiveMap: bannerTex,
            emissive: new THREE.Color(0xffffff),
            emissiveIntensity: 0.85,
          })
        );
        banner.position.set(-0.15, 5.65, 0);
        holder.add(banner);
      }

      this.group.add(holder);
      this.gateMeshes.push({ holder, ringMat, def });
    });
  }

  public startRace() {
    this.active = true;
    this.currentGate = 1; // 起点立即激活，直奔 CP2
    this.elapsedMs = 0;
    this.refreshGateHighlights();
  }

  public cancelRace() {
    this.active = false;
    this.currentGate = 0;
    this.refreshGateHighlights();
  }

  private refreshGateHighlights() {
    this.gateMeshes.forEach((gm, idx) => {
      if (!this.active) {
        gm.ringMat.emissiveIntensity = idx === 0 ? 2.4 : 0.65;
      } else if (idx === this.currentGate) {
        gm.ringMat.emissiveIntensity = 3.8;
      } else if (idx < this.currentGate) {
        gm.ringMat.emissiveIntensity = 0.25;
      } else {
        gm.ringMat.emissiveIntensity = 1.1;
      }
    });
  }

  public getSnapshot(): TimeTrialSnapshot {
    const targetDef = COASTAL_RACE_GATES[Math.min(this.currentGate, COASTAL_RACE_GATES.length - 1)];
    return {
      active: this.active,
      currentGate: this.currentGate,
      totalGates: COASTAL_RACE_GATES.length,
      elapsedMs: Math.round(this.elapsedMs),
      bestMs: this.bestMs,
      lastMs: this.lastMs,
      gateLabel: targetDef.label,
    };
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    inVehicle: boolean,
    onCheckpoint: (gateIdx: number, total: number) => void,
    onFinish: (timeMs: number, isNewRecord: boolean, rewardCoins: number) => void
  ) {
    if (!inVehicle) return;

    // 未开赛时：驾车高速穿过 1 号起点龙门架自动触发计时开赛！
    if (!this.active) {
      const startDef = COASTAL_RACE_GATES[0];
      if (
        Math.abs(playerPos.x - startDef.x) < 4.5 &&
        Math.abs(playerPos.z - 2590) < 10.5
      ) {
        this.startRace();
        onCheckpoint(1, COASTAL_RACE_GATES.length);
      }
      return;
    }

    this.elapsedMs += dt * 1000;
    const target = COASTAL_RACE_GATES[this.currentGate];
    if (!target) return;

    if (
      Math.abs(playerPos.x - target.x) < 7.5 &&
      Math.abs(playerPos.z - 2590) < 11.2
    ) {
      if (this.currentGate >= COASTAL_RACE_GATES.length - 1) {
        // 冲过跨海大桥终点线！
        const finalMs = Math.round(this.elapsedMs);
        this.lastMs = finalMs;
        const isRecord = this.bestMs === null || finalMs < this.bestMs;
        if (isRecord) {
          this.bestMs = finalMs;
          try {
            localStorage.setItem(PB_STORAGE_KEY, String(finalMs));
          } catch {
            // 忽略存储限制
          }
        }
        const reward = (finalMs < 26000 ? 180 : 110) + (isRecord ? 60 : 0);
        this.active = false;
        this.currentGate = 0;
        this.refreshGateHighlights();
        onFinish(finalMs, isRecord, reward);
      } else {
        this.currentGate++;
        this.refreshGateHighlights();
        onCheckpoint(this.currentGate, COASTAL_RACE_GATES.length);
      }
    }
  }

  public dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) m.geometry.dispose();
    });
  }
}
