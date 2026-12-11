import React, { useEffect, useRef, useState } from 'react';
import { CustomWaypoint, LANDMARK_STAMPS } from '../scene/GameLoopManager';
import { QUANZHOU_PROPERTIES } from '../scene/HousingAndPropertySystem';
import { QUANZHOU_STREET_SITES } from '../scene/StreetStoresAndPerformers';
import {
  JINJIANG_MAIN_CHANNEL,
  LUOYANG_RIVER_CHANNEL,
} from '../scene/QuanzhouTerrainAndWater';
import { getQuanzhouLocationLabel } from '../scene/QuanzhouSignposts';

interface Props {
  playerPos: { x: number; z: number };
  unlockedLandmarks: string[];
  ownedProperties: string[];
  customWaypoint: CustomWaypoint | null;
  waterPolygons: { name: string; pts: [number, number][] }[];
  loadedRoads: [number, [number, number][]][];
  onSetWaypoint: (wp: CustomWaypoint | null) => void;
  onTeleport: (x: number, z: number, label?: string) => void;
  onClose: () => void;
}

const WORLD_MIN_X = -3500;
const WORLD_MAX_X = 10500;
const WORLD_MIN_Z = -4500;
const WORLD_MAX_Z = 5500;

// 全城骨干路网（使大地图在未流式加载远端瓦片处也呈现完整清晰的泉州交通骨架）
const CITY_TRUNK_ROADS: [number, number][][] = [
  [[-2600, -45], [-454, -45], [0, 0], [1480, 120], [3110, 1480]], // 西街-东街-温陵路-津淮街
  [[618, -1765], [617, -1665], [150, -900], [0, 0], [30, 1225], [-180, 2050]], // 清源山-中山北路-钟楼-中山南路-天后宫
  [[0, 0], [343, 475], [525, 475], [1480, 720], [1480, 1480], [1480, 1920]], // 涂门街-浦西万达
  [[-450, 1960], [1480, 1920], [3110, 2198], [5235, 2590], [6155, 2590], [6475, 2590]], // 江滨北路-晋江大桥-东海滨海大道-泉州湾跨海大桥
  [[3110, 2198], [3110, 2458], [2600, 3200]], // 晋江大桥跨江南北线
  [[6035, 2542], [6260, 2450], [6680, 2320], [7080, 2210], [7330, 2170], [7550, 2200]], // 东海至蟳埔沿海景观路
  [[1480, 120], [3200, -950], [5800, -2450], [8450, -3950], [8814, -4195], [8814, -4355]], // 城东安吉路-洛阳大道-北宋洛阳古桥
];

/**
 * 《泉州 Online》14×10km 全城交互式路网卫星大地图（按 M 键开关，对标《网上南宁》全城大地图）：
 * - 支持滚轮缩放、鼠标拖拽平移、点击任意坐标或地标一键「设为 3D 光柱 GPS 导航」或「直接传送前往」
 */
export function WorldMapModal({
  playerPos,
  unlockedLandmarks,
  ownedProperties,
  customWaypoint,
  waterPolygons,
  loadedRoads,
  onSetWaypoint,
  onTeleport,
  onClose,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zoom, setZoom] = useState(1.15);
  const [center, setCenter] = useState<{ x: number; z: number }>(() => ({
    x: Math.max(-1200, Math.min(7500, playerPos.x)),
    z: Math.max(-2500, Math.min(3500, playerPos.z)),
  }));
  const [selectedSpot, setSelectedSpot] = useState<{ label: string; x: number; z: number }>({
    label: getQuanzhouLocationLabel(playerPos.x, playerPos.z, 2),
    x: Math.round(playerPos.x),
    z: Math.round(playerPos.z),
  });

  const dragRef = useRef<{ dragging: boolean; moved: boolean; startX: number; startY: number; cx: number; cz: number }>({
    dragging: false,
    moved: false,
    startX: 0,
    startY: 0,
    cx: 0,
    cz: 0,
  });

  const worldSpanX = (WORLD_MAX_X - WORLD_MIN_X) / zoom;
  const worldSpanZ = (WORLD_MAX_Z - WORLD_MIN_Z) / zoom;

  const worldToScreen = (wx: number, wz: number, w: number, h: number): [number, number] => [
    w * 0.5 + ((wx - center.x) / worldSpanX) * w,
    h * 0.5 + ((wz - center.z) / worldSpanZ) * h,
  ];

  const screenToWorld = (sx: number, sy: number, w: number, h: number): [number, number] => [
    center.x + ((sx - w * 0.5) / w) * worldSpanX,
    center.z + ((sy - h * 0.5) / h) * worldSpanZ,
  ];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // 1. 陆地与清源山脉地形底色
    ctx.fillStyle = '#0b1922';
    ctx.fillRect(0, 0, w, h);

    // 清源山生态山脉绿区轮廓示意
    const [mtX, mtY] = worldToScreen(1100, -3200, w, h);
    const mtGrad = ctx.createRadialGradient(mtX, mtY, 12, mtX, mtY, (2400 / worldSpanX) * w);
    mtGrad.addColorStop(0, 'rgba(22, 101, 52, 0.52)');
    mtGrad.addColorStop(0.65, 'rgba(20, 83, 45, 0.25)');
    mtGrad.addColorStop(1, 'rgba(11, 25, 34, 0)');
    ctx.fillStyle = mtGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. 经纬公里网格线
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.10)';
    ctx.lineWidth = 1;
    for (let gx = -3000; gx <= 10000; gx += 1000) {
      const [sx] = worldToScreen(gx, 0, w, h);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, h);
      ctx.stroke();
    }
    for (let gz = -4000; gz <= 5000; gz += 1000) {
      const [, sy] = worldToScreen(0, gz, w, h);
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
      ctx.stroke();
    }

    // 3. 泉州湾入海口海域 + 内陆湖泊 + 晋江/洛阳江连续水系
    ctx.fillStyle = 'rgba(14, 165, 233, 0.34)';
    const [b0x, b0y] = worldToScreen(6165, 2160, w, h);
    const [b1x, b1y] = worldToScreen(10500, 4200, w, h);
    ctx.fillRect(b0x, b0y, b1x - b0x, b1y - b0y);
    // 抠出蟳埔民俗村滨海半岛
    ctx.fillStyle = '#0f232c';
    const [xp0x, xp0y] = worldToScreen(7020, 2060, w, h);
    const [xp1x, xp1y] = worldToScreen(7680, 2360, w, h);
    ctx.fillRect(xp0x, xp0y, xp1x - xp0x, xp1y - xp0y);

    ctx.fillStyle = 'rgba(14, 165, 233, 0.42)';
    for (const poly of waterPolygons) {
      ctx.beginPath();
      poly.pts.forEach(([px, pz], idx) => {
        const [sx, sy] = worldToScreen(px, pz, w, h);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(14, 165, 233, 0.55)';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const ch of [JINJIANG_MAIN_CHANNEL, LUOYANG_RIVER_CHANNEL]) {
      ctx.lineWidth = Math.max(4, ((ch === JINJIANG_MAIN_CHANNEL ? 240 : 125) / worldSpanX) * w);
      ctx.beginPath();
      ch.forEach((pt, idx) => {
        const [sx, sy] = worldToScreen(pt.x, pt.z, w, h);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }

    // 4. 全城骨干道路 + 已流式加载的精细街道
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.48)';
    ctx.lineWidth = 2.2;
    for (const road of CITY_TRUNK_ROADS) {
      ctx.beginPath();
      road.forEach(([rx, rz], idx) => {
        const [sx, sy] = worldToScreen(rx, rz, w, h);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }

    for (const [lvl, pts] of loadedRoads) {
      if (pts.length < 2) continue;
      ctx.strokeStyle = lvl <= 1 ? 'rgba(226, 232, 240, 0.75)' : 'rgba(148, 163, 184, 0.36)';
      ctx.lineWidth = lvl === 0 ? 2.2 : 1.1;
      ctx.beginPath();
      pts.forEach(([rx, rz], idx) => {
        const [sx, sy] = worldToScreen(rx, rz, w, h);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }

    // 5. 房产豪宅标点（紫色菱形）
    for (const prop of QUANZHOU_PROPERTIES) {
      const [px, py] = worldToScreen(prop.spawnPos.x, prop.spawnPos.z, w, h);
      const owned = ownedProperties.includes(prop.id);
      ctx.fillStyle = owned ? '#a78bfa' : '#7c3aed';
      ctx.fillRect(px - 4, py - 4, 8, 8);
    }

    // 沿街商铺/茶铺/艺人
    for (const st of QUANZHOU_STREET_SITES) {
      const [sx, sy] = worldToScreen(st.x, st.z, w, h);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(sx, sy, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. 13 大泉州标志性地标与中文标签
    ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    for (const lm of LANDMARK_STAMPS) {
      const [lx, ly] = worldToScreen(lm.x, lm.z, w, h);
      if (lx < -30 || lx > w + 30 || ly < -20 || ly > h + 20) continue;
      const unlocked = unlockedLandmarks.includes(lm.id);
      ctx.fillStyle = unlocked ? '#10b981' : '#f59e0b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, ly, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.shadowBlur = 4;
      ctx.fillText(lm.name, lx + 8, ly + 4);
      ctx.shadowBlur = 0;
    }

    // 7. 当前 GPS 自由导航标点 + 玩家与目标连线
    const [plX, plY] = worldToScreen(playerPos.x, playerPos.z, w, h);
    if (customWaypoint) {
      const [wx, wy] = worldToScreen(customWaypoint.x, customWaypoint.z, w, h);
      ctx.strokeStyle = '#38bdf8';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(plX, plY);
      ctx.lineTo(wx, wy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(wx, wy, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 当前点击选中十字准星
    const [selX, selY] = worldToScreen(selectedSpot.x, selectedSpot.z, w, h);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(selX, selY, 9, 0, Math.PI * 2);
    ctx.stroke();

    // 8. 玩家实时蓝绿脉冲坐标点
    ctx.fillStyle = 'rgba(45, 212, 191, 0.28)';
    ctx.beginPath();
    ctx.arc(plX, plY, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2dd4bf';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(plX, plY, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }, [
    zoom,
    center,
    playerPos,
    unlockedLandmarks,
    ownedProperties,
    customWaypoint,
    selectedSpot,
    waterPolygons,
    loadedRoads,
  ]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (dragRef.current.moved) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const sy = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const [wx, wz] = screenToWorld(sx, sy, canvas.width, canvas.height);

    // 若点击靠近某个地标则自动吸附至该地标最佳落点
    let picked = {
      label: getQuanzhouLocationLabel(wx, wz, 2),
      x: Math.round(Math.max(WORLD_MIN_X + 40, Math.min(WORLD_MAX_X - 40, wx))),
      z: Math.round(Math.max(WORLD_MIN_Z + 40, Math.min(WORLD_MAX_Z - 40, wz))),
    };
    const snapRadius = 260 / zoom;
    for (const lm of LANDMARK_STAMPS) {
      if (Math.hypot(wx - lm.x, wz - lm.z) < snapRadius) {
        picked = { label: lm.name, x: lm.x, z: lm.z };
        break;
      }
    }
    setSelectedSpot(picked);
  };

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: 'rgba(2, 6, 14, 0.76)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 45,
      }}
    >
      <div
        style={{
          width: 'min(920px, 94vw)',
          background: 'rgba(10, 20, 32, 0.96)',
          border: '1px solid rgba(56, 189, 248, 0.35)',
          borderRadius: 14,
          padding: '14px 16px',
          color: '#f8fafc',
          boxShadow: '0 18px 50px rgba(0,0,0,0.65)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <div>
            <strong style={{ fontSize: 16 }}>🗺️ 泉州 Online · 14×10km 全城交互式卫星路网大地图 (按 M 键开关)</strong>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>
              滚轮缩放 / 按住拖拽浏览全城 ｜ 左键点击任意地标或道路即可设置 3D 冲天光柱 GPS 导航或一键传送
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              onClick={() => setZoom((z) => Math.min(4.5, Number((z * 1.35).toFixed(2))))}
              style={mapCtrlBtn('#1e293b')}
            >
              ➕ 放大
            </button>
            <button
              onClick={() => setZoom((z) => Math.max(0.85, Number((z / 1.35).toFixed(2))))}
              style={mapCtrlBtn('#1e293b')}
            >
              ➖ 缩小
            </button>
            <button
              onClick={() => {
                setCenter({ x: playerPos.x, z: playerPos.z });
                setZoom(2.2);
              }}
              style={mapCtrlBtn('#0369a1')}
            >
              🎯 定位我
            </button>
            <button onClick={onClose} style={mapCtrlBtn('#334155')}>
              ✕ 关闭
            </button>
          </div>
        </div>

        <div style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid #1e293b', marginBottom: 10 }}>
          <canvas
            ref={canvasRef}
            width={888}
            height={440}
            onClick={handleCanvasClick}
            onWheel={(e) => {
              e.preventDefault();
              setZoom((z) =>
                Math.max(0.85, Math.min(4.8, Number((e.deltaY < 0 ? z * 1.2 : z / 1.2).toFixed(2))))
              );
            }}
            onMouseDown={(e) => {
              dragRef.current = {
                dragging: true,
                moved: false,
                startX: e.clientX,
                startY: e.clientY,
                cx: center.x,
                cz: center.z,
              };
            }}
            onMouseMove={(e) => {
              if (!dragRef.current.dragging || !canvasRef.current) return;
              const dx = e.clientX - dragRef.current.startX;
              const dy = e.clientY - dragRef.current.startY;
              if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
              const rect = canvasRef.current.getBoundingClientRect();
              setCenter({
                x: dragRef.current.cx - (dx / rect.width) * worldSpanX,
                z: dragRef.current.cz - (dy / rect.height) * worldSpanZ,
              });
            }}
            onMouseUp={() => {
              dragRef.current.dragging = false;
            }}
            onMouseLeave={() => {
              dragRef.current.dragging = false;
            }}
            style={{ width: '100%', height: 'auto', display: 'block', cursor: 'crosshair' }}
          />
        </div>

        {/* 底部选中坐标操作栏 */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            padding: '8px 12px',
            borderRadius: 10,
            background: 'rgba(15, 23, 42, 0.9)',
            border: '1px solid #334155',
          }}
        >
          <div style={{ fontSize: 12 }}>
            <span style={{ color: '#fbbf24', fontWeight: 700 }}>已选目标：{selectedSpot.label}</span>
            <span style={{ color: '#94a3b8', marginLeft: 10 }}>
              坐标 ({selectedSpot.x}, {selectedSpot.z}) ｜ 距你{' '}
              {Math.round(Math.hypot(selectedSpot.x - playerPos.x, selectedSpot.z - playerPos.z))}m
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {customWaypoint && (
              <button onClick={() => onSetWaypoint(null)} style={mapCtrlBtn('#475569')}>
                清除导航
              </button>
            )}
            <button
              onClick={() => {
                onSetWaypoint(selectedSpot);
                onClose();
              }}
              style={mapCtrlBtn('#0284c7')}
            >
              📍 设为 3D 光柱 GPS 导航
            </button>
            <button
              onClick={() => {
                onTeleport(selectedSpot.x, selectedSpot.z, selectedSpot.label);
                onClose();
              }}
              style={mapCtrlBtn('#059669')}
            >
              ⚡ 立即传送前往
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function mapCtrlBtn(bg: string): React.CSSProperties {
  return {
    padding: '6px 12px',
    borderRadius: 7,
    border: '1px solid rgba(255,255,255,0.16)',
    background: bg,
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  };
}
