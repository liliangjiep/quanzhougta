import { useEffect, useRef } from 'react';
import { LANDMARK_STAMPS, DeliveryOrder } from '../scene/GameLoopManager';
import type { ActiveRideState } from '../scene/NavigationAndRideSystem';
import { QUANZHOU_STREET_SITES } from '../scene/StreetStoresAndPerformers';

interface Props {
  playerPos: { x: number; z: number };
  unlockedLandmarks: string[];
  activeOrder: DeliveryOrder | null;
  activeRide?: ActiveRideState | null;
  onTeleport?: (x: number, z: number) => void;
}

/**
 * 沉浸式左下角街道雷达小地图（1:1 对标参考视频与《网上南宁》深墨绿半透明车载雷达 + 接客/外卖引导线）
 */
export function MiniMapRadar({ playerPos, unlockedLandmarks, activeOrder, activeRide }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // 局部车载导航缩放视图（以玩家为中心展示周围 2.6km × 1.8km 街区与地标方位）
    const spanX = 2800;
    const spanZ = 1950;
    const toRadar = (wx: number, wz: number): [number, number] => [
      w * 0.5 + ((wx - playerPos.x) / spanX) * w,
      h * 0.5 + ((wz - playerPos.z) / spanZ) * h,
    ];

    // 深墨绿雷达底盘
    ctx.fillStyle = '#071a18';
    ctx.fillRect(0, 0, w, h);

    // 街道比例尺细网格（随玩家位置实时滚动！）
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.13)';
    ctx.lineWidth = 1;
    const gridStep = 400;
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

    // 晋江主航道水域带
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.36)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    const riverPts: [number, number][] = [
      [-3200, 1300],
      [-500, 1450],
      [1500, 2100],
      [3500, 2500],
      [6500, 3100],
      [9800, 3200],
    ];
    riverPts.forEach(([rx, rz], idx) => {
      const [mx, my] = toRadar(rx, rz);
      if (idx === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.stroke();

    // 城市主干道骨架示意线（西街-东街、中山路、刺桐路、东海滨海CBD大道）
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
    ctx.lineWidth = 2.4;
    const arterials: [[number, number], [number, number]][] = [
      [[-1200, -45], [1600, -10]],
      [[0, -1100], [35, 1600]],
      [[1480, -600], [3110, 2293]],
      [[3110, 2293], [5250, 2590]],
      [[5235, 2590], [6300, 2590]],
    ];
    for (const [p0, p1] of arterials) {
      const [x0, y0] = toRadar(p0[0], p0[1]);
      const [x1, y1] = toRadar(p1[0], p1[1]);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    // 10 大泉州世遗与核心地标点
    for (const lm of LANDMARK_STAMPS) {
      const [lx, ly] = toRadar(lm.x, lm.z);
      if (lx < -6 || lx > w + 6 || ly < -6 || ly > h + 6) continue;
      const unlocked = unlockedLandmarks.includes(lm.id);
      ctx.fillStyle = unlocked ? '#34d399' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(lx, ly, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 沿街美宜佳便利店 / 老字号茶铺 / 街头艺人青蓝标点
    for (const st of QUANZHOU_STREET_SITES) {
      const [sx, sy] = toRadar(st.x, st.z);
      if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue;
      ctx.fillStyle = st.kind === 'performer' ? '#c084fc' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    const cx = w * 0.5;
    const cy = h * 0.5;

    // 网约车接客/送客或外卖配送引导虚线
    if (activeRide) {
      const isPickup = activeRide.stage === 'to_pickup';
      const tp = isPickup ? activeRide.offer.pickupPos : activeRide.offer.destPos;
      const [tx, ty] = toRadar(tp.x, tp.z);
      ctx.strokeStyle = isPickup ? '#10b981' : '#f97316';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = isPickup ? '#34d399' : '#fb923c';
      ctx.beginPath();
      ctx.arc(tx, ty, 3.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (activeOrder) {
      const [tx, ty] = toRadar(activeOrder.targetPos.x, activeOrder.targetPos.z);
      ctx.strokeStyle = '#fb7185';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 玩家中心光标与雷达扫描光晕
    ctx.fillStyle = 'rgba(45, 212, 191, 0.24)';
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2dd4bf';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }, [playerPos.x, playerPos.z, unlockedLandmarks, activeOrder, activeRide]);

  return (
    <div
      style={{
        borderRadius: 8,
        overflow: 'hidden',
        border: '1px solid rgba(45, 212, 191, 0.32)',
        background: 'rgba(7, 26, 24, 0.86)',
        boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
        backdropFilter: 'blur(6px)',
      }}
    >
      <canvas ref={canvasRef} width={148} height={96} style={{ display: 'block' }} />
      <div
        style={{
          fontSize: 10,
          color: '#99f6e4',
          padding: '2px 7px',
          display: 'flex',
          justifyContent: 'space-between',
          background: 'rgba(4, 15, 14, 0.85)',
          fontFamily: 'monospace',
        }}
      >
        <span>14×10km 泉州</span>
        <span>{Math.round(playerPos.x)},{Math.round(playerPos.z)}</span>
      </div>
    </div>
  );
}
