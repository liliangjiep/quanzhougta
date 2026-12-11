import { useEffect, useRef } from 'react';
import { CustomWaypoint, DeliveryOrder, LANDMARK_STAMPS } from '../scene/GameLoopManager';
import type { ActiveRideState } from '../scene/NavigationAndRideSystem';
import { QUANZHOU_STREET_SITES } from '../scene/StreetStoresAndPerformers';
import {
  JINJIANG_MAIN_CHANNEL,
  LUOYANG_RIVER_CHANNEL,
} from '../scene/QuanzhouTerrainAndWater';

interface Props {
  playerPos: { x: number; z: number };
  playerYaw: number;
  unlockedLandmarks: string[];
  activeOrder: DeliveryOrder | null;
  activeRide?: ActiveRideState | null;
  customWaypoint?: CustomWaypoint | null;
  loadedRoads?: [number, [number, number][]][];
  waterPolygons?: { name: string; pts: [number, number][] }[];
  onOpenWorldMap?: () => void;
}

/**
 * 沉浸式左下角真实 OSM 路网水系车载雷达小地图（点击或按 M 打开 14×10km 全城交互大地图）
 */
export function MiniMapRadar({
  playerPos,
  playerYaw,
  unlockedLandmarks,
  activeOrder,
  activeRide,
  customWaypoint,
  loadedRoads,
  waterPolygons,
  onOpenWorldMap,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // 局部高精车载导航视图（1.5km × 1.05km 街区尺度，清晰显示周围每一条真实 OSM 道路）
    const spanX = 1560;
    const spanZ = 1060;
    const toRadar = (wx: number, wz: number): [number, number] => [
      w * 0.5 + ((wx - playerPos.x) / spanX) * w,
      h * 0.5 + ((wz - playerPos.z) / spanZ) * h,
    ];

    // 1. 深墨绿车载雷达底盘
    ctx.fillStyle = '#071a18';
    ctx.fillRect(0, 0, w, h);

    // 2. 比例尺网格
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.10)';
    ctx.lineWidth = 1;
    const gridStep = 300;
    const startGx = Math.floor((playerPos.x - spanX * 0.5) / gridStep) * gridStep;
    for (let gx = startGx; gx <= playerPos.x + spanX * 0.5; gx += gridStep) {
      const [sx] = toRadar(gx, playerPos.z);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, h);
      ctx.stroke();
    }
    const startGz = Math.floor((playerPos.z - spanZ * 0.5) / gridStep) * gridStep;
    for (let gz = startGz; gz <= playerPos.z + spanZ * 0.5; gz += gridStep) {
      const [, sy] = toRadar(playerPos.x, gz);
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
      ctx.stroke();
    }

    // 3. 真实水系渲染（泉州湾海域 + 晋江/洛阳江连续航道 + 西湖/东湖等内陆湖泊）
    ctx.fillStyle = 'rgba(14, 165, 233, 0.34)';
    const [bayX0, bayY0] = toRadar(6165, 2160);
    const [bayX1, bayY1] = toRadar(8600, 3800);
    ctx.fillRect(bayX0, bayY0, bayX1 - bayX0, bayY1 - bayY0);

    if (waterPolygons && waterPolygons.length > 0) {
      for (const poly of waterPolygons) {
        const p0 = poly.pts[0];
        if (Math.abs(p0[0] - playerPos.x) > spanX * 1.4 && Math.abs(p0[1] - playerPos.z) > spanZ * 1.4) {
          continue;
        }
        ctx.beginPath();
        for (let i = 0; i < poly.pts.length; i++) {
          const [sx, sy] = toRadar(poly.pts[i][0], poly.pts[i][1]);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.strokeStyle = 'rgba(14, 165, 233, 0.44)';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const channel of [JINJIANG_MAIN_CHANNEL, LUOYANG_RIVER_CHANNEL]) {
      ctx.lineWidth = channel === JINJIANG_MAIN_CHANNEL ? 22 : 12;
      ctx.beginPath();
      channel.forEach((pt, idx) => {
        const [mx, my] = toRadar(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      });
      ctx.stroke();
    }

    // 4. 实时绘制周围已加载 OSM 瓦片的真实街道网络！
    if (loadedRoads && loadedRoads.length > 0) {
      for (const [lvl, pts] of loadedRoads) {
        if (pts.length < 2) continue;
        ctx.strokeStyle =
          lvl === 0
            ? 'rgba(226, 232, 240, 0.72)'
            : lvl === 1
            ? 'rgba(148, 163, 184, 0.56)'
            : 'rgba(100, 116, 139, 0.34)';
        ctx.lineWidth = lvl === 0 ? 2.4 : lvl === 1 ? 1.6 : 0.9;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const [rx, ry] = toRadar(pts[i][0], pts[i][1]);
          if (i === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.stroke();
      }
    }

    // 东海滨海大道、跨海大桥与蟳埔沿海景观路高亮干线
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.68)';
    ctx.lineWidth = 2.4;
    const highlightCorridors: [number, number][][] = [
      [
        [5235, 2590],
        [6475, 2590],
      ],
      [
        [6035, 2542],
        [6260, 2450],
        [6680, 2320],
        [7080, 2210],
        [7330, 2170],
      ],
    ];
    for (const seg of highlightCorridors) {
      ctx.beginPath();
      seg.forEach(([px, pz], idx) => {
        const [sx, sy] = toRadar(px, pz);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }

    // 5. 13 大泉州地标点
    for (const lm of LANDMARK_STAMPS) {
      const [lx, ly] = toRadar(lm.x, lm.z);
      if (lx < -6 || lx > w + 6 || ly < -6 || ly > h + 6) continue;
      const unlocked = unlockedLandmarks.includes(lm.id);
      ctx.fillStyle = unlocked ? '#34d399' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(lx, ly, 3.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // 沿街美宜佳便利店 / 老字号茶铺 / 街头艺人
    for (const st of QUANZHOU_STREET_SITES) {
      const [sx, sy] = toRadar(st.x, st.z);
      if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue;
      ctx.fillStyle = st.kind === 'performer' ? '#c084fc' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const cx = w * 0.5;
    const cy = h * 0.5;

    // 6. 网约车接客/送客、外卖配送或自由 GPS 标点引导虚线
    let guideTarget: { x: number; z: number; color: string } | null = null;
    if (activeRide) {
      const isPickup = activeRide.stage === 'to_pickup';
      const tp = isPickup ? activeRide.offer.pickupPos : activeRide.offer.destPos;
      guideTarget = { x: tp.x, z: tp.z, color: isPickup ? '#10b981' : '#f97316' };
    } else if (activeOrder) {
      guideTarget = { x: activeOrder.targetPos.x, z: activeOrder.targetPos.z, color: '#fb7185' };
    } else if (customWaypoint) {
      guideTarget = { x: customWaypoint.x, z: customWaypoint.z, color: '#38bdf8' };
    }

    if (guideTarget) {
      const [tx, ty] = toRadar(guideTarget.x, guideTarget.z);
      ctx.strokeStyle = guideTarget.color;
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = guideTarget.color;
      ctx.beginPath();
      ctx.arc(THREE.clampFallback(tx, 5, w - 5), THREE.clampFallback(ty, 5, h - 5), 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. 玩家朝向视野扇区 + 箭头光标
    const dirX = Math.sin(playerYaw);
    const dirY = Math.cos(playerYaw);
    const headingAng = Math.atan2(dirY, dirX);

    ctx.fillStyle = 'rgba(45, 212, 191, 0.22)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 17, headingAng - 0.46, headingAng + 0.46);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2dd4bf';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }, [
    playerPos.x,
    playerPos.z,
    playerYaw,
    unlockedLandmarks,
    activeOrder,
    activeRide,
    customWaypoint,
    loadedRoads,
    waterPolygons,
  ]);

  return (
    <div
      onClick={onOpenWorldMap}
      title="点击或按 M 打开 14×10km 全城交互大地图"
      style={{
        borderRadius: 8,
        overflow: 'hidden',
        border: '1px solid rgba(45, 212, 191, 0.36)',
        background: 'rgba(7, 26, 24, 0.88)',
        boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
        backdropFilter: 'blur(6px)',
        cursor: 'pointer',
      }}
    >
      <canvas ref={canvasRef} width={164} height={106} style={{ display: 'block' }} />
      <div
        style={{
          fontSize: 10,
          color: '#99f6e4',
          padding: '2px 7px',
          display: 'flex',
          justifyContent: 'space-between',
          background: 'rgba(4, 15, 14, 0.88)',
          fontFamily: 'monospace',
        }}
      >
        <span>🗺️全城地图(M)</span>
        <span>
          {Math.round(playerPos.x)},{Math.round(playerPos.z)}
        </span>
      </div>
    </div>
  );
}

const THREE = {
  clampFallback(v: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, v));
  },
};
