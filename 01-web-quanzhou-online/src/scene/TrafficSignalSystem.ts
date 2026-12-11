import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type SignalColor = 'green' | 'yellow' | 'red';

export interface SignalPhaseState {
  color: SignalColor;
  secondsLeft: number;
  blinkOn: boolean;
}

export interface IntersectionNodeConfig {
  id: string;
  name: string;
  x: number;
  z: number;
  ewHalfSpan: number; // 东西向停止线距路口中心距离
  nsHalfSpan: number; // 南北向停止线距路口中心距离
  roadWidthEW: number;
  roadWidthNS: number;
  phaseOffset: number;
  buildCrossRoadStub?: boolean; // 是否为东海大道生成横向交汇柏油支路
}

interface SignalHeadVisual {
  axis: 'ew' | 'ns';
  redMat: THREE.MeshStandardMaterial;
  yellowMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
  countdownCanvas: HTMLCanvasElement;
  countdownCtx: CanvasRenderingContext2D;
  countdownTex: THREE.CanvasTexture;
  lastKey: string;
  flashMat: THREE.MeshStandardMaterial;
}

interface IntersectionRuntime {
  cfg: IntersectionNodeConfig;
  baseY: number;
  heads: SignalHeadVisual[];
  flashTimer: number;
  playerWasBeforeLine: boolean;
  rewardedThisRed: boolean;
  penalizedThisRed: boolean;
  waitTimer: number;
}

export const CORE_QUANZHOU_INTERSECTIONS: IntersectionNodeConfig[] = [
  {
    id: 'cbd_west_cross',
    name: '东海滨海大道·法石路口',
    x: 5595,
    z: 2590,
    ewHalfSpan: 13.5,
    nsHalfSpan: 13.5,
    roadWidthEW: 20,
    roadWidthNS: 15,
    phaseOffset: 19, // 开局前 14 秒东西向红灯倒计时，直观展示红灯跳秒与 AI 轿车停止线排队！
    buildCrossRoadStub: true,
  },
  {
    id: 'cbd_east_cross',
    name: '东海滨海大道·海丝金融塔路口',
    x: 5811,
    z: 2590,
    ewHalfSpan: 13.5,
    nsHalfSpan: 13.5,
    roadWidthEW: 20,
    roadWidthNS: 15,
    phaseOffset: 2,
    buildCrossRoadStub: true,
  },
  {
    id: 'cbd_ferris_cross',
    name: '东海泰禾·摩天轮十字路口',
    x: 6035,
    z: 2590,
    ewHalfSpan: 13.5,
    nsHalfSpan: 13.5,
    roadWidthEW: 20,
    roadWidthNS: 15,
    phaseOffset: 11,
    buildCrossRoadStub: true,
  },
  {
    id: 'bell_tower_cross',
    name: '鲤城钟楼·东西中山十字路口',
    x: 0,
    z: 0,
    ewHalfSpan: 13.0,
    nsHalfSpan: 13.0,
    roadWidthEW: 16,
    roadWidthNS: 16,
    phaseOffset: 6,
  },
  {
    id: 'west_kaiyuan_cross',
    name: '西街·新华北路开元寺路口',
    x: -380,
    z: -45,
    ewHalfSpan: 11.5,
    nsHalfSpan: 11.5,
    roadWidthEW: 14,
    roadWidthNS: 14,
    phaseOffset: 15,
  },
  {
    id: 'tumen_qingjing_cross',
    name: '涂门街·清净寺关岳庙路口',
    x: 420,
    z: 475,
    ewHalfSpan: 12.0,
    nsHalfSpan: 12.0,
    roadWidthEW: 16,
    roadWidthNS: 14,
    phaseOffset: 24,
  },
  {
    id: 'tianhou_south_cross',
    name: '中山南路·天后宫德济门路口',
    x: 30,
    z: 1185,
    ewHalfSpan: 11.5,
    nsHalfSpan: 11.5,
    roadWidthEW: 14,
    roadWidthNS: 14,
    phaseOffset: 9,
  },
  {
    id: 'wanda_jiangbin_cross',
    name: '丰泽江滨北路·浦西万达路口',
    x: 1480,
    z: 1435,
    ewHalfSpan: 13.5,
    nsHalfSpan: 13.5,
    roadWidthEW: 18,
    roadWidthNS: 16,
    phaseOffset: 21,
  },
];

const CYCLE_SECONDS = 36; // 0..15 EW绿(15s), 15..18 EW黄(3s), 18..33 NS绿(15s), 33..36 NS黄(3s)

function evalCycle(t: number): { ew: SignalPhaseState; ns: SignalPhaseState } {
  const m = ((t % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
  const blinkOn = Math.floor(t * 3.2) % 2 === 0;

  if (m < 15) {
    return {
      ew: { color: 'green', secondsLeft: Math.max(1, Math.ceil(15 - m)), blinkOn: true },
      ns: { color: 'red', secondsLeft: Math.max(1, Math.ceil(18 - m)), blinkOn: true },
    };
  }
  if (m < 18) {
    return {
      ew: { color: 'yellow', secondsLeft: Math.max(1, Math.ceil(18 - m)), blinkOn },
      ns: { color: 'red', secondsLeft: Math.max(1, Math.ceil(18 - m)), blinkOn: true },
    };
  }
  if (m < 33) {
    return {
      ew: { color: 'red', secondsLeft: Math.max(1, Math.ceil(36 - m)), blinkOn: true },
      ns: { color: 'green', secondsLeft: Math.max(1, Math.ceil(33 - m)), blinkOn: true },
    };
  }
  return {
    ew: { color: 'red', secondsLeft: Math.max(1, Math.ceil(36 - m)), blinkOn: true },
    ns: { color: 'yellow', secondsLeft: Math.max(1, Math.ceil(36 - m)), blinkOn },
  };
}

function drawCountdownCanvas(
  ctx: CanvasRenderingContext2D,
  color: SignalColor,
  sec: number,
  blinkOn: boolean
) {
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 118, 118);

  if (color === 'yellow' && !blinkOn) return;

  const hex = color === 'green' ? '#10b981' : color === 'yellow' ? '#fbbf24' : '#ff2438';
  ctx.fillStyle = hex;
  ctx.shadowColor = hex;
  ctx.shadowBlur = 12;
  ctx.font = 'bold 74px "Segoe UI", "Consolas", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const txt = sec < 10 ? `0${sec}` : `${sec}`;
  ctx.fillText(txt, 64, 67);
  ctx.shadowBlur = 0;
}

/**
 * 全城动态红绿灯信号时钟、国标十字斑马线停止线、AI 等红灯查询与单机电子眼反馈系统（对标《网上南宁》SignalClock）
 */
export class TrafficSignalSystem {
  public readonly group = new THREE.Group();
  private runtimes: IntersectionRuntime[] = [];
  private clockSec = 0;

  private readonly poleMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.82,
    roughness: 0.24,
  });
  private readonly boxMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.45,
    roughness: 0.45,
  });
  private readonly stripeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe2e8f0,
    emissiveIntensity: 0.14,
    roughness: 0.34,
  });
  private readonly crossRoadMat = new THREE.MeshStandardMaterial({
    color: 0x1e252f,
    roughness: 0.2,
    metalness: 0.2,
    envMapIntensity: 1.5,
  });

  constructor(getElevation: (x: number, z: number) => number) {
    this.group.name = 'QuanzhouTrafficSignalSystem';
    for (const cfg of CORE_QUANZHOU_INTERSECTIONS) {
      const baseY = getElevation(cfg.x, cfg.z);
      const rt = this.buildIntersection(cfg, baseY);
      this.runtimes.push(rt);
    }
    this.update(0.016);
  }

  private buildIntersection(cfg: IntersectionNodeConfig, baseY: number): IntersectionRuntime {
    const interGroup = new THREE.Group();
    interGroup.name = `SignalIntersection_${cfg.id}`;
    const yRoad = cfg.buildCrossRoadStub ? baseY + 0.234 : baseY + 0.25;

    // 1. 东海大道横向交汇柏油支路（打通南北街口，形成真实十字路口）
    if (cfg.buildCrossRoadStub) {
      const crossStub = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.roadWidthNS, 0.21, 96),
        this.crossRoadMat
      );
      crossStub.position.set(cfg.x, baseY + 0.108, cfg.z);
      crossStub.receiveShadow = true;
      crossStub.userData.excludePlanarReflection = true;
      interGroup.add(crossStub);
    }

    // 2. 四向国标斑马线 (Zebra Crosswalk) + 白色停止线 (Stop Line)
    const whiteGeos: THREE.BufferGeometry[] = [];
    const stripeLen = 3.2;
    const stripeW = 0.48;
    const stripeGap = 1.05;

    // 东西向两端斑马线 (沿 Z 轴排列条纹) 与停止线
    for (const dirX of [-1, 1]) {
      const crossX = cfg.x + dirX * (cfg.ewHalfSpan - 2.1);
      const stopX = cfg.x + dirX * cfg.ewHalfSpan;
      const halfW = cfg.roadWidthEW * 0.5 - 0.9;
      for (let zOff = -halfW; zOff <= halfW; zOff += stripeGap) {
        const bar = new THREE.BoxGeometry(stripeLen, 0.016, stripeW);
        bar.translate(crossX, yRoad, cfg.z + zOff);
        whiteGeos.push(bar);
      }
      // 仅对驶入路口的半幅车道画横向停止线
      const stopCenterZ = dirX === -1 ? cfg.z + cfg.roadWidthEW * 0.25 : cfg.z - cfg.roadWidthEW * 0.25;
      const stopLine = new THREE.BoxGeometry(0.42, 0.018, cfg.roadWidthEW * 0.46);
      stopLine.translate(stopX, yRoad, stopCenterZ);
      whiteGeos.push(stopLine);
    }

    // 南北向两端斑马线 (沿 X 轴排列条纹) 与停止线
    for (const dirZ of [-1, 1]) {
      const crossZ = cfg.z + dirZ * (cfg.nsHalfSpan - 2.1);
      const stopZ = cfg.z + dirZ * cfg.nsHalfSpan;
      const halfW = cfg.roadWidthNS * 0.5 - 0.9;
      for (let xOff = -halfW; xOff <= halfW; xOff += stripeGap) {
        const bar = new THREE.BoxGeometry(stripeW, 0.016, stripeLen);
        bar.translate(cfg.x + xOff, yRoad, crossZ);
        whiteGeos.push(bar);
      }
      const stopCenterX = dirZ === -1 ? cfg.x - cfg.roadWidthNS * 0.25 : cfg.x + cfg.roadWidthNS * 0.25;
      const stopLine = new THREE.BoxGeometry(cfg.roadWidthNS * 0.46, 0.018, 0.42);
      stopLine.translate(stopCenterX, yRoad, stopZ);
      whiteGeos.push(stopLine);
    }

    const mergedCrosswalk = mergeGeometries(whiteGeos, false);
    for (const g of whiteGeos) g.dispose();
    if (mergedCrosswalk) {
      const cwMesh = new THREE.Mesh(mergedCrosswalk, this.stripeMat);
      cwMesh.userData.excludePlanarReflection = true;
      interGroup.add(cwMesh);
    }

    // 3. 四向悬臂八角红绿灯杆 + 三色高亮 LED 灯盘 + 实时跳秒倒计时屏 + 电子警察补光灯
    const heads: SignalHeadVisual[] = [];
    const mountConfigs: {
      px: number;
      pz: number;
      rotY: number;
      axis: 'ew' | 'ns';
    }[] = [
      // 面向东行车辆 (+X 驶来，立于路口东侧右方南角，灯面朝 -X => rotY = -PI/2)
      {
        px: cfg.x + cfg.ewHalfSpan + 1.5,
        pz: cfg.z + cfg.roadWidthEW * 0.5 + 1.1,
        rotY: -Math.PI / 2,
        axis: 'ew',
      },
      // 面向西行车辆 (-X 驶来，立于路口西侧右方北角，灯面朝 +X => rotY = +PI/2)
      {
        px: cfg.x - cfg.ewHalfSpan - 1.5,
        pz: cfg.z - cfg.roadWidthEW * 0.5 - 1.1,
        rotY: Math.PI / 2,
        axis: 'ew',
      },
      // 面向南行车辆 (+Z 驶来，灯面朝 -Z => rotY = PI)
      {
        px: cfg.x - cfg.roadWidthNS * 0.5 - 1.1,
        pz: cfg.z + cfg.nsHalfSpan + 1.5,
        rotY: Math.PI,
        axis: 'ns',
      },
      // 面向北行车辆 (-Z 驶来，灯面朝 +Z => rotY = 0)
      {
        px: cfg.x + cfg.roadWidthNS * 0.5 + 1.1,
        pz: cfg.z - cfg.nsHalfSpan - 1.5,
        rotY: 0,
        axis: 'ns',
      },
    ];

    for (const mc of mountConfigs) {
      const rig = new THREE.Group();
      rig.position.set(mc.px, baseY, mc.pz);
      rig.rotation.y = mc.rotY;

      // 竖向八角银灰立柱 + 挑出车道的水平双悬臂
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.21, 6.8, 8), this.poleMat);
      pole.position.y = 3.4;
      pole.castShadow = true;

      const armLen = 6.2;
      const armTop = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.16, 0.16), this.poleMat);
      armTop.position.set(-armLen * 0.5, 6.45, 0);
      const armBot = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.12, 0.12), this.poleMat);
      armBot.position.set(-armLen * 0.5, 5.95, 0);

      // 信号灯黑壳灯箱 (面向本地 +Z)
      const housing = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.66, 0.34), this.boxMat);
      housing.position.set(-4.1, 6.2, 0.12);

      const redMat = new THREE.MeshStandardMaterial({
        color: 0x3b0a0e,
        emissive: 0xff1e2e,
        emissiveIntensity: 0.08,
        roughness: 0.2,
      });
      const yellowMat = new THREE.MeshStandardMaterial({
        color: 0x3b2a06,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.08,
        roughness: 0.2,
      });
      const greenMat = new THREE.MeshStandardMaterial({
        color: 0x052e1c,
        emissive: 0x10b981,
        emissiveIntensity: 0.08,
        roughness: 0.2,
      });

      const lampGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.08, 16);
      lampGeo.rotateX(Math.PI / 2);

      const redLamp = new THREE.Mesh(lampGeo, redMat);
      redLamp.position.set(-4.68, 6.2, 0.28);
      const yellowLamp = new THREE.Mesh(lampGeo, yellowMat);
      yellowLamp.position.set(-4.1, 6.2, 0.28);
      const greenLamp = new THREE.Mesh(lampGeo, greenMat);
      greenLamp.position.set(-3.52, 6.2, 0.28);

      // LED 数字跳秒倒计时显示屏
      const countdownCanvas = document.createElement('canvas');
      countdownCanvas.width = 128;
      countdownCanvas.height = 128;
      const countdownCtx = countdownCanvas.getContext('2d')!;
      const countdownTex = new THREE.CanvasTexture(countdownCanvas);
      countdownTex.colorSpace = THREE.SRGBColorSpace;

      const timerBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.28), this.boxMat);
      timerBox.position.set(-2.55, 6.2, 0.12);
      const timerScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.70, 0.70),
        new THREE.MeshStandardMaterial({
          map: countdownTex,
          emissiveMap: countdownTex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 1.45,
          roughness: 0.25,
        })
      );
      timerScreen.position.set(-2.55, 6.2, 0.27);

      // 电子警察抓拍机与闪光补光灯
      const camUnit = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.42), this.poleMat);
      camUnit.position.set(-5.5, 6.58, 0.16);
      const flashMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 0.1,
      });
      const flashLamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.08), flashMat);
      flashLamp.position.set(-5.5, 6.58, 0.39);

      rig.add(
        pole,
        armTop,
        armBot,
        housing,
        redLamp,
        yellowLamp,
        greenLamp,
        timerBox,
        timerScreen,
        camUnit,
        flashLamp
      );
      interGroup.add(rig);

      heads.push({
        axis: mc.axis,
        redMat,
        yellowMat,
        greenMat,
        countdownCanvas,
        countdownCtx,
        countdownTex,
        lastKey: '',
        flashMat,
      });
    }

    this.group.add(interGroup);
    return {
      cfg,
      baseY,
      heads,
      flashTimer: 0,
      playerWasBeforeLine: false,
      rewardedThisRed: false,
      penalizedThisRed: false,
      waitTimer: 0,
    };
  }

  /**
   * 查询东西向车道车辆在位置 x 处前方最近的红/黄灯停止线 X 坐标（若绿灯畅通返回 null）
   */
  public getEastWestRedStopLine(
    x: number,
    z: number,
    dirX: 1 | -1
  ): number | null {
    let nearestStop: number | null = null;
    let minDist = Infinity;

    for (const rt of this.runtimes) {
      if (Math.abs(z - rt.cfg.z) > rt.cfg.roadWidthEW * 0.75) continue;
      const phases = evalCycle(this.clockSec + rt.cfg.phaseOffset);
      if (phases.ew.color === 'green') continue;

      // 东行(+1) 停止线在路口西侧 (cfg.x - ewHalfSpan)；西行(-1) 停止线在路口东侧 (cfg.x + ewHalfSpan)
      const stopX = dirX === 1 ? rt.cfg.x - rt.cfg.ewHalfSpan : rt.cfg.x + rt.cfg.ewHalfSpan;
      const distAhead = (stopX - x) * dirX;
      if (distAhead >= -1.5 && distAhead < 55 && distAhead < minDist) {
        minDist = distAhead;
        nearestStop = stopX;
      }
    }
    return nearestStop;
  }

  public update(
    dt: number,
    playerState?: {
      x: number;
      z: number;
      speedKmh: number;
      inRoadVehicle: boolean;
      onCivilWaitReward: (intersectionName: string) => void;
      onRedLightFlash: (intersectionName: string) => void;
    }
  ) {
    this.clockSec += dt;

    for (const rt of this.runtimes) {
      const phases = evalCycle(this.clockSec + rt.cfg.phaseOffset);
      if (rt.flashTimer > 0) {
        rt.flashTimer = Math.max(0, rt.flashTimer - dt);
      }

      for (const h of rt.heads) {
        const st = h.axis === 'ew' ? phases.ew : phases.ns;
        const yOn = st.color === 'yellow' && st.blinkOn;
        h.redMat.emissiveIntensity = st.color === 'red' ? 4.2 : 0.06;
        h.yellowMat.emissiveIntensity = yOn ? 3.8 : 0.06;
        h.greenMat.emissiveIntensity = st.color === 'green' ? 4.0 : 0.06;
        h.flashMat.emissiveIntensity = rt.flashTimer > 0 ? 8.5 : 0.1;

        const key = `${st.color}_${st.secondsLeft}_${st.blinkOn ? 1 : 0}`;
        if (h.lastKey !== key) {
          h.lastKey = key;
          drawCountdownCanvas(h.countdownCtx, st.color, st.secondsLeft, st.blinkOn);
          h.countdownTex.needsUpdate = true;
        }
      }

      // 玩家驾车经过核心路口红绿灯检测（文明停车等灯奖励 vs 闯红灯电子眼闪光彩蛋）
      if (playerState && playerState.inRoadVehicle) {
        const dx = playerState.x - rt.cfg.x;
        const dz = playerState.z - rt.cfg.z;
        if (Math.abs(dz) <= rt.cfg.roadWidthEW * 0.55 && Math.abs(dx) < 36) {
          if (phases.ew.color !== 'red') {
            rt.rewardedThisRed = false;
            rt.penalizedThisRed = false;
            rt.waitTimer = 0;
          } else {
            const absDx = Math.abs(dx);
            const inStopZone = absDx >= rt.cfg.ewHalfSpan - 1.5 && absDx <= rt.cfg.ewHalfSpan + 14;
            if (inStopZone) {
              rt.playerWasBeforeLine = true;
              if (playerState.speedKmh <= 2 && !rt.rewardedThisRed) {
                rt.waitTimer += dt;
                if (rt.waitTimer >= 1.8) {
                  rt.rewardedThisRed = true;
                  playerState.onCivilWaitReward(rt.cfg.name);
                }
              }
            } else if (
              absDx < rt.cfg.ewHalfSpan - 3.5 &&
              rt.playerWasBeforeLine &&
              !rt.penalizedThisRed &&
              playerState.speedKmh > 22
            ) {
              rt.penalizedThisRed = true;
              rt.flashTimer = 0.28;
              playerState.onRedLightFlash(rt.cfg.name);
            }
          }
        } else if (Math.hypot(dx, dz) > 45) {
          rt.playerWasBeforeLine = false;
        }
      }
    }
  }

  public dispose() {
    for (const rt of this.runtimes) {
      for (const h of rt.heads) {
        h.countdownTex.dispose();
        h.redMat.dispose();
        h.yellowMat.dispose();
        h.greenMat.dispose();
        h.flashMat.dispose();
      }
    }
    this.poleMat.dispose();
    this.boxMat.dispose();
    this.stripeMat.dispose();
    this.crossRoadMat.dispose();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) m.geometry.dispose();
    });
  }
}
