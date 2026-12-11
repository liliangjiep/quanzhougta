import { useEffect, useRef, useState } from 'react';
import {
  CAR_PAINT_CATALOG,
  HAT_CATALOG,
  LANDMARK_STAMPS,
  OUTFIT_CATALOG,
} from './scene/GameLoopManager';
import { QUANZHOU_RIDE_OFFERS } from './scene/NavigationAndRideSystem';
import { QUANZHOU_PROPERTIES } from './scene/HousingAndPropertySystem';
import {
  AerialPreset,
  HudState,
  QuanzhouPreviewScene,
} from './scene/QuanzhouPreviewScene';
import { MiniMapRadar } from './components/MiniMapRadar';
import { CharacterCreatorModal } from './components/CharacterCreatorModal';
import { MobileTouchControls } from './components/MobileTouchControls';
import { WorldMapModal } from './components/WorldMapModal';
import { StreetStallModal } from './components/StreetStallModal';

type PanelKind =
  | 'none'
  | 'task'
  | 'wardrobe'
  | 'stamps'
  | 'garage'
  | 'creator'
  | 'ride'
  | 'housing'
  | 'map'
  | 'stall';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<QuanzhouPreviewScene | null>(null);

  const [hud, setHud] = useState<HudState | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [openPanel, setOpenPanel] = useState<PanelKind>('none');
  const [hideUi, setHideUi] = useState(false);
  // 默认折叠为清爽单行顶栏，避免大块黑面板遮挡天际线（点「全城菜单」或按 Tab 展开完整面板）
  const [hudCollapsed, setHudCollapsed] = useState(true);
  const [showTouchPad, setShowTouchPad] = useState(() =>
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 860)
  );

  useEffect(() => {
    const onTab = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setHudCollapsed((v) => !v);
      }
    };
    window.addEventListener('keydown', onTab);
    return () => window.removeEventListener('keydown', onTab);
  }, []);

  useEffect(() => {
    if (!mountRef.current) return;
    try {
      const game = new QuanzhouPreviewScene(
        mountRef.current,
        (nextHud) => setHud(nextHud),
        (panel) => setOpenPanel((cur) => (cur === panel ? 'none' : panel))
      );
      sceneRef.current = game;
      return () => {
        game.dispose();
        sceneRef.current = null;
      };
    } catch (err) {
      console.error('场景初始化失败:', err);
      setInitError(err instanceof Error ? `${err.message}\n${err.stack}` : String(err));
    }
  }, []);

  const snap = hud?.snapshot;
  const showFirstCreator = Boolean(snap && !snap.profile.created);

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden' }}>
      <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

      {initError && (
        <div
          style={{
            position: 'absolute',
            inset: 24,
            background: 'rgba(127, 29, 29, 0.94)',
            color: '#fecaca',
            padding: 20,
            borderRadius: 12,
            fontFamily: 'monospace',
            fontSize: 13,
            whiteSpace: 'pre-wrap',
            zIndex: 100,
          }}
        >
          {`WebGL 场景初始化报错：\n${initError}`}
        </div>
      )}

      {snap && (showFirstCreator || openPanel === 'creator') && (
        <CharacterCreatorModal
          initialProfile={snap.profile}
          initialHat={snap.currentHat}
          isFirstTime={showFirstCreator}
          onClose={() => setOpenPanel('none')}
          onConfirm={(profile, hat) => {
            sceneRef.current?.applyProfile(profile);
            sceneRef.current?.selectHat(hat);
            setOpenPanel('none');
          }}
        />
      )}

      {hideUi && (
        <button
          onClick={() => setHideUi(false)}
          style={{
            position: 'absolute',
            top: 14,
            right: 14,
            padding: '6px 12px',
            borderRadius: 8,
            border: '1px solid #475569',
            background: 'rgba(15, 23, 42, 0.8)',
            color: '#f8fafc',
            cursor: 'pointer',
            zIndex: 30,
          }}
        >
          显示界面
        </button>
      )}

      {!hideUi && snap && (
        <>
          {/* 左上角清爽沉浸顶栏（默认精简一行不挡高楼天际线，点击或按 Tab 展开完整传送与玩法抽屉） */}
          <div
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              padding: hudCollapsed ? '6px 11px' : '10px 12px',
              borderRadius: 10,
              background: 'rgba(10, 18, 28, 0.78)',
              border: '1px solid rgba(148, 163, 184, 0.24)',
              color: '#f8fafc',
              backdropFilter: 'blur(10px)',
              boxShadow: '0 6px 20px rgba(0,0,0,0.36)',
              fontSize: 11,
              lineHeight: 1.45,
              width: hudCollapsed ? 'auto' : 272,
              zIndex: 15,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', marginBottom: hudCollapsed ? 0 : 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>
                {snap.profile.name} <span style={{ color: '#38bdf8', fontSize: 10 }}>Lv.{snap.level}</span>
              </span>
              <span style={{ color: '#fbbf24', fontWeight: 700, fontSize: 11 }}>{snap.coins}币</span>
              <span style={{ color: '#99f6e4', fontSize: 10.5 }}>📍{hud.locationLabel}</span>
              {hudCollapsed && (
                <>
                  <button
                    onClick={() => setOpenPanel(openPanel === 'map' ? 'none' : 'map')}
                    style={compactBtnStyle('#0d9488')}
                  >
                    🗺️地图(M)
                  </button>
                  <button
                    onClick={() => sceneRef.current?.enterCbdDriveShowcase()}
                    style={compactBtnStyle('#ea580c')}
                  >
                    🏎️东海CBD
                  </button>
                  <button
                    onClick={() => setOpenPanel(openPanel === 'ride' ? 'none' : 'ride')}
                    style={compactBtnStyle('#059669')}
                  >
                    🚕顺风车
                  </button>
                  <button
                    onClick={() => setOpenPanel(openPanel === 'stall' ? 'none' : 'stall')}
                    style={compactBtnStyle('#b45309')}
                  >
                    🍜摆摊
                  </button>
                  <button
                    onClick={() =>
                      hud.timeTrial.active
                        ? sceneRef.current?.cancelCoastalTimeTrial()
                        : sceneRef.current?.startCoastalTimeTrial()
                    }
                    style={compactBtnStyle('#d97706')}
                  >
                    {hud.timeTrial.active ? '⏹️退赛' : '🏁计时赛'}
                  </button>
                  <button
                    onClick={() => setOpenPanel(openPanel === 'housing' ? 'none' : 'housing')}
                    style={compactBtnStyle('#7c3aed')}
                  >
                    🏠豪宅
                  </button>
                  <button
                    onClick={() => sceneRef.current?.cycleWeather()}
                    style={compactBtnStyle('#0369a1')}
                  >
                    {hud.weather === 'clear' ? '☀️晴' : hud.weather === 'drizzle' ? '🌦️湿' : '🌧️雨'}
                  </button>
                  <button
                    onClick={() => setOpenPanel(openPanel === 'garage' ? 'none' : 'garage')}
                    style={compactBtnStyle('#0284c7')}
                  >
                    车库
                  </button>
                </>
              )}
              <button
                onClick={() => setHudCollapsed((v) => !v)}
                style={{
                  padding: '2px 8px',
                  borderRadius: 6,
                  border: '1px solid rgba(148,163,184,0.4)',
                  background: 'rgba(30, 41, 59, 0.88)',
                  color: '#e2e8f0',
                  cursor: 'pointer',
                  fontSize: 10,
                  marginLeft: 'auto',
                }}
              >
                {hudCollapsed ? '菜单(Tab)▾' : '收起▴'}
              </button>
            </div>

            {!hudCollapsed && (
              <>
                <div style={{ fontSize: 10, color: '#7dd3fc', marginBottom: 4 }}>
                  📍 {hud.locationLabel} ｜ {hud.speedKmh} km/h
                </div>
                <div style={{ fontSize: 10, opacity: 0.82, marginBottom: 5 }}>
                  印章 {snap.unlockedLandmarks.length}/{LANDMARK_STAMPS.length} ｜ 顺风车 {snap.rideCount} ｜ 摆摊 {snap.stallServeCount} ｜ 外卖 {snap.completedCount}
                  {snap.turboBuffLeft > 0 && (
                    <span style={{ color: '#34d399', marginLeft: 6 }}>⚡氮气提速 {snap.turboBuffLeft}s</span>
                  )}
                </div>

                {/* 核心玩法按钮 */}
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 5 }}>
                  <button onClick={() => setOpenPanel(openPanel === 'map' ? 'none' : 'map')} style={compactBtnStyle('#0d9488')}>
                    🗺️全城地图(M)
                  </button>
                  <button onClick={() => setOpenPanel(openPanel === 'ride' ? 'none' : 'ride')} style={compactBtnStyle('#059669')}>
                    🚕顺风车(T)
                  </button>
                  <button onClick={() => setOpenPanel(openPanel === 'stall' ? 'none' : 'stall')} style={compactBtnStyle('#b45309')}>
                    🍜摆摊面线糊
                  </button>
                  <button onClick={() => sceneRef.current?.startCoastalTimeTrial()} style={compactBtnStyle('#d97706')}>
                    🏁跨海计时赛
                  </button>
                  <button onClick={() => setOpenPanel(openPanel === 'housing' ? 'none' : 'housing')} style={compactBtnStyle('#7c3aed')}>
                    🏠置业买房
                  </button>
                  <button onClick={() => setOpenPanel(openPanel === 'garage' ? 'none' : 'garage')} style={compactBtnStyle('#0284c7')}>
                    车库/喷漆
                  </button>
                  <button onClick={() => setOpenPanel(openPanel === 'stamps' ? 'none' : 'stamps')} style={compactBtnStyle('#6d28d9')}>
                    打卡/休闲
                  </button>
                  <button onClick={() => setOpenPanel(openPanel === 'task' ? 'none' : 'task')} style={compactBtnStyle('#ea580c')}>
                    外卖(Z)
                  </button>
                  <button onClick={() => setOpenPanel(openPanel === 'wardrobe' ? 'none' : 'wardrobe')} style={compactBtnStyle('#db2777')}>
                    衣柜(C)
                  </button>
                  <button onClick={() => sceneRef.current?.cycleWeather()} style={compactBtnStyle('#0369a1')}>
                    {hud.weather === 'clear' ? '☀️晴天' : hud.weather === 'drizzle' ? '🌦️微湿' : '🌧️阵雨'}
                  </button>
                  <button
                    onClick={() => sceneRef.current?.setCameraMode(hud.cameraMode === 'gta' ? 'aerial' : 'gta')}
                    style={compactBtnStyle('#2563eb')}
                  >
                    {hud.cameraMode === 'gta' ? '航拍(V)' : '人物(V)'}
                  </button>
                </div>

                {/* 昼夜切换 */}
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 5 }}>
                  <button onClick={() => sceneRef.current?.setTimeOfDay('day')} style={compactBtnStyle(hud.timeOfDay === 'day' ? '#0284c7' : '#334155')}>
                    白天
                  </button>
                  <button onClick={() => sceneRef.current?.setTimeOfDay('sunset')} style={compactBtnStyle(hud.timeOfDay === 'sunset' ? '#ea580c' : '#334155')}>
                    傍晚
                  </button>
                  <button onClick={() => sceneRef.current?.setTimeOfDay('night')} style={compactBtnStyle(hud.timeOfDay === 'night' ? '#4338ca' : '#334155')}>
                    夜景
                  </button>
                  <button onClick={() => sceneRef.current?.photoLandmark()} style={compactBtnStyle('#059669')}>
                    📷打卡
                  </button>
                </div>

                {/* 1:1 真实地标传送 */}
                <div style={{ fontSize: 10, opacity: 0.72, marginBottom: 2 }}>地标传送（1:1真实坐标）：</div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 5 }}>
                  <button
                    onClick={() => sceneRef.current?.enterCbdDriveShowcase()}
                    style={{ ...teleBtnStyle, background: '#ea580c', borderColor: '#fb923c', color: '#fff', fontWeight: 700 }}
                  >
                    🏎️东海CBD飙车
                  </button>
                  <button onClick={() => sceneRef.current?.teleportTo(0, 24, '泉州钟楼十字街口', Math.PI)} style={teleBtnStyle}>钟楼</button>
                  <button onClick={() => sceneRef.current?.teleportTo(-198, -66.2, '西街千年骑楼步行街', Math.atan2(-322, -118))} style={teleBtnStyle}>西街</button>
                  <button onClick={() => sceneRef.current?.teleportTo(-352, -148, '开元寺东西塔大院', Math.atan2(-108, -72))} style={teleBtnStyle}>东西塔</button>
                  <button onClick={() => sceneRef.current?.teleportTo(343.3, 526, '涂门街·千年清净寺', Math.PI)} style={teleBtnStyle}>清净寺</button>
                  <button onClick={() => sceneRef.current?.teleportTo(525, 516, '涂门街·通淮关岳庙', Math.PI)} style={teleBtnStyle}>关岳庙</button>
                  <button onClick={() => sceneRef.current?.teleportTo(30.3, 1282, '天后宫·德济门遗址广场', Math.PI)} style={teleBtnStyle}>天后宫</button>
                  <button onClick={() => sceneRef.current?.teleportTo(1480, 1554, '浦西万达商业广场', Math.PI)} style={teleBtnStyle}>万达广场</button>
                  <button onClick={() => sceneRef.current?.teleportTo(1480, 1842, '丰泽江滨公园·音乐喷泉绿道', 0)} style={teleBtnStyle}>音乐喷泉</button>
                  <button onClick={() => sceneRef.current?.teleportTo(3110, 2494, '晋江大桥南岸立交桥头', Math.PI)} style={teleBtnStyle}>晋江大桥</button>
                  <button onClick={() => sceneRef.current?.teleportTo(6088, 2704, '东海之眼·摩天轮滨海公园', Math.PI)} style={teleBtnStyle}>东海摩天轮</button>
                  <button onClick={() => sceneRef.current?.teleportTo(6260, 2592.4, '泉州湾跨海大桥', Math.PI / 2)} style={teleBtnStyle}>跨海大桥</button>
                  <button onClick={() => sceneRef.current?.teleportTo(7330, 2232, '蟳埔民俗村·蚝壳厝', Math.PI)} style={teleBtnStyle}>蟳埔蚝壳厝</button>
                  <button onClick={() => sceneRef.current?.teleportTo(618, -1744, '清源山盘山路·宋代老君岩', Math.PI)} style={teleBtnStyle}>清源山老君岩</button>
                  <button onClick={() => sceneRef.current?.teleportTo(8814, -4198, '北宋洛阳古桥桥头', Math.PI)} style={teleBtnStyle}>洛阳桥</button>
                </div>

                {/* 航拍机位 */}
                <div style={{ fontSize: 10, opacity: 0.72, marginBottom: 2 }}>航拍视角：</div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {(
                    [
                      ['overview', '全城'],
                      ['kaiyuan', '东西塔'],
                      ['weststreet', '西街'],
                      ['bridge', '晋江大桥'],
                      ['ferris', '摩天轮'],
                    ] as [AerialPreset, string][]
                  ).map(([key, label]) => {
                    const active = hud.cameraMode === 'aerial' && hud.aerialPreset === key;
                    return (
                      <button
                        key={key}
                        onClick={() => sceneRef.current?.flyAerialPreset(key)}
                        style={{
                          ...teleBtnStyle,
                          background: active ? '#2563eb' : 'rgba(30, 41, 59, 0.8)',
                          borderColor: active ? '#60a5fa' : '#475569',
                          color: '#fff',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* 右上角轻量车载电台 / 音效 / 拍照快捷条 */}
          <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 4, zIndex: 15 }}>
            <button
              onClick={() => sceneRef.current?.toggleRadio()}
              style={actionBtnStyle(hud.radioPlaying ? 'rgba(139, 92, 246, 0.92)' : 'rgba(30, 41, 59, 0.82)')}
            >
              {hud.radioPlaying ? '📻FM90.4' : '📻电台(R)'}
            </button>
            <button
              onClick={() => sceneRef.current?.toggleMute()}
              style={actionBtnStyle('rgba(30, 41, 59, 0.82)')}
            >
              {hud.soundMuted ? '🔇静音' : '🔊声浪'}
            </button>
            <button onClick={() => sceneRef.current?.photoLandmark()} style={actionBtnStyle('rgba(5, 150, 105, 0.85)')}>
              📷打卡
            </button>
            <button onClick={() => sceneRef.current?.triggerFirework()} style={actionBtnStyle('rgba(217, 119, 6, 0.85)')}>
              烟花(G)
            </button>
            <button
              onClick={() => setShowTouchPad((v) => !v)}
              style={actionBtnStyle(showTouchPad ? 'rgba(2, 132, 199, 0.92)' : 'rgba(30, 41, 59, 0.82)')}
            >
              📱触屏
            </button>
            <button onClick={() => setHideUi(true)} style={actionBtnStyle('rgba(30, 41, 59, 0.82)')}>
              纯净
            </button>
          </div>

          {/* 左下角真实 OSM 路网水系车载街道雷达（点击或按 M 打开全城大地图） */}
          <div style={{ position: 'absolute', bottom: 14, left: 14, zIndex: 15 }}>
            <MiniMapRadar
              playerPos={hud.playerPos}
              playerYaw={hud.playerYaw}
              unlockedLandmarks={snap.unlockedLandmarks}
              activeOrder={snap.activeOrder}
              activeRide={snap.activeRide}
              customWaypoint={snap.customWaypoint}
              loadedRoads={sceneRef.current?.getLoadedRoads()}
              waterPolygons={sceneRef.current?.getWaterPolygons()}
              onOpenWorldMap={() => setOpenPanel(openPanel === 'map' ? 'none' : 'map')}
            />
          </div>

          {/* 右下角拟真自动挡位与数字车速仪表（1:1 对标参考视频右下角 D2 / 62 km/h 仪表） */}
          <div
            style={{
              position: 'absolute',
              bottom: 14,
              right: 16,
              display: 'flex',
              alignItems: 'baseline',
              gap: 10,
              padding: '8px 14px',
              borderRadius: 10,
              background: 'rgba(7, 16, 24, 0.78)',
              border: '1px solid rgba(148, 163, 184, 0.25)',
              backdropFilter: 'blur(8px)',
              color: '#f8fafc',
              fontFamily: '"Segoe UI", "Microsoft YaHei", monospace',
              boxShadow: '0 6px 20px rgba(0,0,0,0.4)',
              zIndex: 15,
            }}
          >
            <span
              style={{
                padding: '2px 7px',
                borderRadius: 5,
                background: hud.gearLabel.startsWith('D') ? 'rgba(234, 88, 12, 0.9)' : 'rgba(51, 65, 85, 0.9)',
                color: '#fff',
                fontWeight: 800,
                fontSize: 13,
                letterSpacing: 0.5,
              }}
            >
              {hud.gearLabel}
            </span>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
              <span style={{ fontSize: 26, fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
                {hud.speedKmh}
              </span>
              <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>km/h</span>
            </div>
          </div>

          {/* 滨海跨海大桥霓虹极速计时赛实时秒表条 */}
          {hud.timeTrial.active && (
            <div
              style={{
                position: 'absolute',
                top: 52,
                right: 14,
                padding: '8px 14px',
                borderRadius: 10,
                background: 'rgba(15, 23, 42, 0.92)',
                border: '1px solid #fbbf24',
                color: '#f8fafc',
                fontSize: 12,
                boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
                zIndex: 17,
              }}
            >
              <div style={{ fontWeight: 800, color: '#fbbf24', fontSize: 14 }}>
                🏁 滨海跨海赛：{(hud.timeTrial.elapsedMs / 1000).toFixed(2)}s
              </div>
              <div style={{ fontSize: 11, color: '#cbd5e1' }}>
                下一拱门 ({hud.timeTrial.currentGate + 1}/{hud.timeTrial.totalGates})：{hud.timeTrial.gateLabel}
              </div>
              {hud.timeTrial.bestMs !== null && (
                <div style={{ fontSize: 10, color: '#34d399' }}>
                  个人最佳 PB：{(hud.timeTrial.bestMs / 1000).toFixed(2)}s
                </div>
              )}
            </div>
          )}

          {/* 移动端 / 触屏虚拟方向键与油门刹车踏板 */}
          {showTouchPad && (
            <MobileTouchControls
              onKeyChange={(code, pressed) => sceneRef.current?.setVirtualKey(code, pressed)}
              onToggleVehicle={() => sceneRef.current?.toggleVehicleAction()}
              onInteract={() => sceneRef.current?.triggerInteract()}
            />
          )}

          {/* 当前进行中的网约车/顺风车实时 3D 导航条 */}
          {snap.activeRide && (
            <div
              style={{
                position: 'absolute',
                top: 52,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '7px 15px',
                borderRadius: 10,
                background:
                  snap.activeRide.stage === 'to_pickup'
                    ? 'rgba(6, 78, 59, 0.92)'
                    : 'rgba(124, 45, 18, 0.92)',
                border:
                  snap.activeRide.stage === 'to_pickup'
                    ? '1px solid #34d399'
                    : '1px solid #fb923c',
                color: '#fff',
                fontSize: 12,
                boxShadow: '0 6px 20px rgba(0,0,0,0.42)',
                zIndex: 16,
                whiteSpace: 'nowrap',
              }}
            >
              {snap.activeRide.stage === 'to_pickup' ? (
                <>
                  <strong>🚕 前往接驾：</strong>
                  {snap.activeRide.offer.pickupName}（乘客：{snap.activeRide.offer.passengerName}）｜
                  <strong> 距绿色光柱 {hud.navTargetDist ?? 0}m</strong>
                </>
              ) : (
                <>
                  <strong>🏁 载客行程中：</strong>
                  开往 <strong>{snap.activeRide.offer.destName}</strong> ｜ 距橙色光柱{' '}
                  <strong>{hud.navTargetDist ?? 0}m</strong> ｜ 舒适度 {snap.activeRide.comfort}% ｜ 预计{' '}
                  +{snap.activeRide.offer.fare + snap.activeRide.offer.tipBonus}币
                </>
              )}
            </div>
          )}

          {/* 当前进行中的外卖任务悬浮条 */}
          {snap.activeOrder && (
            <div
              style={{
                position: 'absolute',
                top: snap.activeRide ? 92 : 52,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '7px 14px',
                borderRadius: 10,
                background: 'rgba(124, 45, 18, 0.92)',
                border: '1px solid #fb923c',
                color: '#fff',
                fontSize: 12,
                boxShadow: '0 6px 20px rgba(0,0,0,0.4)',
                zIndex: 16,
              }}
            >
              <strong>外卖进行中：</strong>
              {snap.activeOrder.title} → <strong>{snap.activeOrder.targetName}</strong> ｜ 距目标{' '}
              {hud.navTargetDist ?? 0}m ｜ 剩余 {Math.ceil(snap.activeOrder.timeLeft)}s ｜ 稳定度{' '}
              {snap.activeOrder.stability}%
            </div>
          )}

          {/* 大地图自由 GPS 导航提示条 */}
          {!snap.activeRide && !snap.activeOrder && snap.customWaypoint && (
            <div
              style={{
                position: 'absolute',
                top: 52,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '6px 14px',
                borderRadius: 10,
                background: 'rgba(12, 74, 110, 0.92)',
                border: '1px solid #38bdf8',
                color: '#f0f9ff',
                fontSize: 12,
                boxShadow: '0 6px 20px rgba(0,0,0,0.42)',
                zIndex: 16,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <span>
                📍 <strong>GPS 导航中：</strong>前往 <strong>{snap.customWaypoint.label}</strong> ｜ 距蓝色光柱{' '}
                <strong>{hud.navTargetDist ?? 0}m</strong>
              </span>
              <button
                onClick={() => sceneRef.current?.setCustomWaypoint(null)}
                style={compactBtnStyle('#334155')}
              >
                结束导航
              </button>
            </div>
          )}

          {/* 靠近沿街便利店/茶铺/街头艺人交互提示（支持按 E 或直接鼠标点击！） */}
          {hud.nearbyPrompt && (
            <button
              onClick={() => sceneRef.current?.triggerInteract()}
              style={{
                position: 'absolute',
                bottom: 58,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '8px 18px',
                borderRadius: 999,
                background: 'rgba(15, 23, 42, 0.92)',
                border: '1px solid #38bdf8',
                color: '#e0f2fe',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
                zIndex: 18,
              }}
            >
              {hud.nearbyPrompt}
            </button>
          )}

          {/* Toast */}
          {snap.toast && (
            <div
              style={{
                position: 'absolute',
                bottom: 112,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '8px 16px',
                borderRadius: 10,
                background: 'rgba(6, 78, 59, 0.94)',
                border: '1px solid #34d399',
                color: '#ecfdf5',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {snap.toast}
            </div>
          )}

          {/* 底部操作提示 */}
          <div
            style={{
              position: 'absolute',
              bottom: 10,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '4px 12px',
              borderRadius: 999,
              background: 'rgba(9, 15, 32, 0.75)',
              color: '#cbd5e1',
              fontSize: 11,
              whiteSpace: 'nowrap',
            }}
          >
            WASD 驾驶 ｜ Shift 加速 ｜ M 全城地图 ｜ E 摆摊/进店 ｜ T 顺风车 ｜ G 烟花 ｜ Tab 全城菜单
          </div>

          {/* 14×10km 全城交互式卫星路网大地图 (按 M 键开关) */}
          {openPanel === 'map' && (
            <WorldMapModal
              playerPos={hud.playerPos}
              unlockedLandmarks={snap.unlockedLandmarks}
              ownedProperties={snap.ownedProperties}
              customWaypoint={snap.customWaypoint}
              waterPolygons={sceneRef.current?.getWaterPolygons() ?? []}
              loadedRoads={sceneRef.current?.getLoadedRoads() ?? []}
              onSetWaypoint={(wp) => sceneRef.current?.setCustomWaypoint(wp)}
              onTeleport={(x, z, label) => sceneRef.current?.teleportTo(x, z, label)}
              onClose={() => setOpenPanel('none')}
            />
          )}

          {/* 泉州古早味面线糊摆摊加料经营小游戏弹窗 */}
          {openPanel === 'stall' && (
            <StreetStallModal
              serveCount={snap.stallServeCount}
              onServeSuccess={(customerName, earnedCoins, combo) =>
                sceneRef.current?.serveMianxianhuBowl(customerName, earnedCoins, combo)
              }
              onStartDelivery={() => sceneRef.current?.gameLoop.startDeliveryOrder()}
              onClose={() => setOpenPanel('none')}
            />
          )}

          {/* 刺桐置业 · 单机房产与 86m 云端海景顶层豪宅弹窗 */}
          {openPanel === 'housing' && (
            <div style={{ ...modalStyle, width: 430, maxHeight: '82vh', overflowY: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <strong style={{ fontSize: 15 }}>🏠 刺桐置业 · 私家古厝与云端海景豪宅（已拥有 {snap.ownedProperties.length}/3）</strong>
                <button onClick={() => setOpenPanel('none')} style={closeBtnStyle}>✕</button>
              </div>
              <p style={{ fontSize: 11, color: '#cbd5e1', marginBottom: 10 }}>
                购置泉州房产后可随时进入私家庭院或 86m 高空全景玻璃海景露台（内置 360° 旋转金色超跑空中展台），并自动享每分钟被动租金收入！
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {QUANZHOU_PROPERTIES.map((prop) => {
                  const owned = snap.ownedProperties.includes(prop.id);
                  return (
                    <div
                      key={prop.id}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 10,
                        background: owned ? 'rgba(6, 78, 59, 0.45)' : 'rgba(30, 41, 59, 0.85)',
                        border: owned ? '1px solid #34d399' : '1px solid #475569',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700 }}>
                          {owned ? '🏡 ' : '🔑 '}
                          {prop.name}
                        </div>
                        <div style={{ fontSize: 10, color: '#94a3b8', marginBottom: 2 }}>{prop.area}</div>
                        <div style={{ fontSize: 11, color: '#e2e8f0' }}>{prop.desc}</div>
                        <div style={{ fontSize: 11, color: '#fbbf24', marginTop: 3, fontWeight: 700 }}>
                          {owned ? `已置业（租金 +${prop.rentPerMin} 币/分钟）` : `售价：${prop.price} 闽南币`}
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          sceneRef.current?.buyOrVisitProperty(prop.id);
                          setOpenPanel('none');
                        }}
                        style={{ ...actionBtnStyle(owned ? '#059669' : '#7c3aed'), flexShrink: 0 }}
                      >
                        {owned ? '进入豪宅' : '立即购入'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 刺桐出行 · 单机网约车/顺风车接单大厅 */}
          {openPanel === 'ride' && (
            <div style={{ ...modalStyle, width: 430, maxHeight: '80vh', overflowY: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <strong style={{ fontSize: 15 }}>🚕 刺桐出行 · 全城网约车接单台（已完成 {snap.rideCount} 单）</strong>
                <button onClick={() => setOpenPanel('none')} style={closeBtnStyle}>✕</button>
              </div>
              <p style={{ fontSize: 11, color: '#cbd5e1', marginBottom: 10 }}>
                接单后跟随 3D 绿色冲天光柱与车头 GPS 箭头前往接乘客，平稳送达橙色终点光柱赚取丰厚车费与五星小费！
              </p>
              {snap.activeRide && (
                <div style={{ marginBottom: 10, padding: '8px 10px', borderRadius: 8, background: 'rgba(124,45,18,0.5)', border: '1px solid #fb923c', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12 }}>当前行程：{snap.activeRide.offer.passengerName} → {snap.activeRide.offer.destName}</span>
                  <button onClick={() => sceneRef.current?.cancelRideOrder()} style={compactBtnStyle('#dc2626')}>取消行程</button>
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {QUANZHOU_RIDE_OFFERS.map((of) => {
                  const distPickup = Math.round(Math.hypot(of.pickupPos.x - hud.playerPos.x, of.pickupPos.z - hud.playerPos.z));
                  return (
                    <div
                      key={of.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: 'rgba(30, 41, 59, 0.85)',
                        border: '1px solid #334155',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 700 }}>
                          <span style={{ color: '#34d399', marginRight: 5 }}>[{of.tag}]</span>
                          {of.passengerName}
                          <span style={{ fontSize: 10, color: '#94a3b8', marginLeft: 6 }}>距你 {distPickup}m</span>
                        </div>
                        <div style={{ fontSize: 11, color: '#e2e8f0' }}>
                          {of.pickupName} → <strong>{of.destName}</strong>
                        </div>
                        <div style={{ fontSize: 10, color: '#fbbf24' }}>
                          车费 +{of.fare} 币 ｜ 平稳五星小费 +{of.tipBonus} 币
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          sceneRef.current?.startRideOrder(of.id);
                          setOpenPanel('none');
                        }}
                        style={actionBtnStyle('#059669')}
                      >
                        抢单
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 车库选车 + 超跑金属清漆喷涂工坊弹窗 */}
          {openPanel === 'garage' && (
            <div style={{ ...modalStyle, width: 410 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                <strong style={{ fontSize: 15 }}>刺桐车库 · 载具与超跑喷漆工坊</strong>
                <button onClick={() => setOpenPanel('none')} style={closeBtnStyle}>✕</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
                {(
                  [
                    ['scooter', '🛵 电动小电驴', '街头灵活穿梭 100km/h'],
                    ['xiaobai', '🚐 泉州小白观光车', '古城经典电动巴士'],
                    ['car', '🏎️ 城市宽体超跑', 'D1~D6 自动挡 + 声浪'],
                    ['tank', '🪖 主战坦克', '全城重装巡游'],
                    ['warship', '🚢 现代驱逐舰', '晋江下游航道破浪'],
                    ['walk', '🚶 下车步行', '回到步行漫游模式'],
                  ] as const
                ).map(([id, title, sub]) => {
                  const active = hud.activeVehicle === id;
                  return (
                    <button
                      key={id}
                      onClick={() => {
                        sceneRef.current?.summonVehicle(id);
                      }}
                      style={{
                        textAlign: 'left',
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: active ? '1px solid #38bdf8' : '1px solid #334155',
                        background: active ? '#0369a1' : '#1e293b',
                        color: '#f8fafc',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 12 }}>{title}</div>
                      <div style={{ fontSize: 10, opacity: 0.78 }}>{sub}</div>
                    </button>
                  );
                })}
              </div>

              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                🎨 超跑金属清漆定制（当前余额：{snap.coins} 币）
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {CAR_PAINT_CATALOG.map((pt) => {
                  const unlocked = snap.unlockedCarPaints.includes(pt.id);
                  const active = snap.currentCarPaint === pt.id;
                  const cssHex = `#${pt.hex.toString(16).padStart(6, '0')}`;
                  return (
                    <button
                      key={pt.id}
                      onClick={() => sceneRef.current?.selectCarPaint(pt.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '7px 9px',
                        borderRadius: 8,
                        border: active ? '2px solid #38bdf8' : '1px solid #475569',
                        background: '#1e293b',
                        color: '#f8fafc',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <span
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: '50%',
                          background: cssHex,
                          border: '1px solid rgba(255,255,255,0.6)',
                          flexShrink: 0,
                        }}
                      />
                      <div style={{ fontSize: 11 }}>
                        <div style={{ fontWeight: 600 }}>{pt.name}</div>
                        <div style={{ fontSize: 10, color: unlocked ? '#34d399' : '#fbbf24' }}>
                          {active ? '当前车漆' : unlocked ? '已解锁' : `${pt.price} 闽南币`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 世遗打卡册 + 幸运转盘 + 钓鱼弹窗 */}
          {openPanel === 'stamps' && (
            <div style={{ ...modalStyle, width: 420, maxHeight: '80vh', overflowY: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                <strong style={{ fontSize: 15 }}>
                  泉州世遗打卡册 ({snap.unlockedLandmarks.length}/{LANDMARK_STAMPS.length})
                </strong>
                <button onClick={() => setOpenPanel('none')} style={closeBtnStyle}>✕</button>
              </div>

              <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                <button onClick={() => sceneRef.current?.photoLandmark()} style={{ ...actionBtnStyle('#059669'), flex: 1 }}>
                  📷 当前位置打卡拍照
                </button>
                <button onClick={() => sceneRef.current?.spinWheel()} style={{ ...actionBtnStyle('#d97706'), flex: 1 }}>
                  🎡 幸运转盘 (20币)
                </button>
                <button onClick={() => sceneRef.current?.goFishing()} style={{ ...actionBtnStyle('#0284c7'), flex: 1 }}>
                  🎣 晋江垂钓 (+币)
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {LANDMARK_STAMPS.map((lm) => {
                  const unlocked = snap.unlockedLandmarks.includes(lm.id);
                  return (
                    <div
                      key={lm.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '7px 10px',
                        borderRadius: 8,
                        background: unlocked ? 'rgba(6, 78, 59, 0.45)' : 'rgba(30, 41, 59, 0.75)',
                        border: unlocked ? '1px solid #10b981' : '1px solid #334155',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 700 }}>
                          {unlocked ? '✅ ' : '🔒 '}
                          {lm.name} <span style={{ fontSize: 10, color: '#94a3b8' }}>({lm.area})</span>
                        </div>
                        <div style={{ fontSize: 10, color: '#cbd5e1' }}>{lm.desc} · 奖励 +{lm.reward}币</div>
                      </div>
                      <button
                        onClick={() => {
                          sceneRef.current?.teleportTo(lm.x, lm.z + 28, lm.name);
                          setOpenPanel('none');
                        }}
                        style={teleBtnStyle}
                      >
                        前往
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 外卖任务弹窗 */}
          {openPanel === 'task' && (
            <div style={modalStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <strong style={{ fontSize: 15 }}>西街外卖跑腿</strong>
                <button onClick={() => setOpenPanel('none')} style={closeBtnStyle}>✕</button>
              </div>
              <p style={{ fontSize: 12, opacity: 0.85, marginBottom: 10 }}>
                骑上小电驴或小白观光车，把泉州小吃稳稳送到指定地点。注意别撞墙洒汤！
              </p>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => { sceneRef.current?.gameLoop.startDeliveryOrder(); setOpenPanel('none'); }} style={actionBtnStyle('#ea580c')}>
                  接新外卖单
                </button>
                {snap.activeOrder && (
                  <button onClick={() => sceneRef.current?.gameLoop.cancelOrder()} style={actionBtnStyle('#475569')}>
                    放弃当前单
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 换装衣柜 + 捏脸入口弹窗 */}
          {openPanel === 'wardrobe' && (
            <div style={modalStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                <strong style={{ fontSize: 15 }}>换装衣柜 · 闽南币 {snap.coins}</strong>
                <button onClick={() => setOpenPanel('none')} style={closeBtnStyle}>✕</button>
              </div>
              <button
                onClick={() => setOpenPanel('creator')}
                style={{ ...actionBtnStyle('#0284c7'), width: '100%', marginBottom: 10 }}
              >
                🎨 重新捏脸 / 修改昵称与肤色
              </button>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>服饰</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 12 }}>
                {OUTFIT_CATALOG.map((item) => {
                  const unlocked = snap.unlockedOutfits.includes(item.id);
                  const active = snap.currentOutfit === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => sceneRef.current?.selectOutfit(item.id)}
                      style={{
                        padding: '7px 8px',
                        borderRadius: 7,
                        border: active ? '2px solid #38bdf8' : '1px solid #475569',
                        background: '#1e293b',
                        color: '#f8fafc',
                        cursor: 'pointer',
                        fontSize: 11,
                        textAlign: 'left',
                      }}
                    >
                      <div>{item.name}</div>
                      <div style={{ color: unlocked ? '#34d399' : '#fbbf24' }}>
                        {active ? '穿戴中' : unlocked ? '已拥有' : `${item.price} 闽南币`}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>头饰（含蟳埔簪花围）</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {HAT_CATALOG.map((item) => {
                  const unlocked = snap.unlockedHats.includes(item.id);
                  const active = snap.currentHat === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => sceneRef.current?.selectHat(item.id)}
                      style={{
                        padding: '7px 8px',
                        borderRadius: 7,
                        border: active ? '2px solid #f472b6' : '1px solid #475569',
                        background: '#1e293b',
                        color: '#f8fafc',
                        cursor: 'pointer',
                        fontSize: 11,
                        textAlign: 'left',
                      }}
                    >
                      <div>{item.name}</div>
                      <div style={{ color: unlocked ? '#34d399' : '#fbbf24' }}>
                        {active ? '佩戴中' : unlocked ? '已拥有' : `${item.price} 闽南币`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const teleBtnStyle: React.CSSProperties = {
  padding: '2px 6px',
  borderRadius: 5,
  border: '1px solid #475569',
  background: 'rgba(30, 41, 59, 0.8)',
  color: '#e2e8f0',
  cursor: 'pointer',
  fontSize: 10,
};

const compactBtnStyle = (bg: string): React.CSSProperties => ({
  padding: '3px 7px',
  borderRadius: 5,
  border: 'none',
  background: bg,
  color: '#fff',
  cursor: 'pointer',
  fontWeight: 600,
  fontSize: 11,
});

const actionBtnStyle = (bg: string): React.CSSProperties => ({
  padding: '5px 10px',
  borderRadius: 7,
  border: 'none',
  background: bg,
  color: '#fff',
  cursor: 'pointer',
  fontWeight: 600,
  fontSize: 11,
});

const modalStyle: React.CSSProperties = {
  position: 'absolute',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  width: 360,
  maxWidth: '92vw',
  padding: '16px 18px',
  borderRadius: 14,
  background: 'rgba(15, 23, 42, 0.94)',
  border: '1px solid #475569',
  color: '#f8fafc',
  boxShadow: '0 16px 40px rgba(0,0,0,0.55)',
  zIndex: 20,
};

const closeBtnStyle: React.CSSProperties = {
  background: 'transparent',
  border: 'none',
  color: '#94a3b8',
  fontSize: 16,
  cursor: 'pointer',
};
