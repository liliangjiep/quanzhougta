import { useEffect, useRef, useState } from 'react';
import {
  HAT_CATALOG,
  OUTFIT_CATALOG,
} from './scene/GameLoopManager';
import {
  AerialPreset,
  HudState,
  QuanzhouPreviewScene,
} from './scene/QuanzhouPreviewScene';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<QuanzhouPreviewScene | null>(null);

  const [hud, setHud] = useState<HudState | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [openPanel, setOpenPanel] = useState<'none' | 'task' | 'wardrobe'>('none');
  const [hideUi, setHideUi] = useState(false);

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

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden' }}>
      <div ref={mountRef} style={{ width: '100%', height: '100%' }} />
      {initError && (
        <pre
          style={{
            position: 'absolute',
            inset: 20,
            padding: 16,
            background: '#1e1b4b',
            color: '#fca5a5',
            overflow: 'auto',
            zIndex: 99,
          }}
        >
          {initError}
        </pre>
      )}

      {/* 拍照纯享模式恢复按钮 */}
      {hideUi && (
        <button
          onClick={() => setHideUi(false)}
          style={{
            position: 'absolute',
            top: 16,
            right: 16,
            padding: '6px 12px',
            borderRadius: 8,
            border: 'none',
            background: 'rgba(15, 23, 42, 0.7)',
            color: '#fff',
            cursor: 'pointer',
          }}
        >
          显示界面
        </button>
      )}

      {!hideUi && snap && (
        <>
          {/* 左上角玩家信息与传送 */}
          <div
            style={{
              position: 'absolute',
              top: 14,
              left: 14,
              padding: '12px 14px',
              borderRadius: 12,
              background: 'rgba(9, 15, 32, 0.84)',
              color: '#f8fafc',
              backdropFilter: 'blur(10px)',
              boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
              fontSize: 13,
              lineHeight: 1.6,
              width: 310,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>泉州 Online · 刺桐城</span>
              <span style={{ color: '#fbbf24', fontWeight: 700 }}>{snap.coins} 闽南币</span>
            </div>
            <div style={{ fontSize: 12, opacity: 0.85, marginBottom: 8 }}>
              已完成外卖：{snap.completedCount} 单 ｜ 烧香祈福：{snap.incenseCount} 次 ｜{' '}
              {hud.isDrivingWarship
                ? '驾驶军舰中'
                : hud.isDrivingTank
                  ? '驾驶坦克中'
                  : hud.isRiding
                    ? '骑小电驴中'
                    : '步行中'}
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              <button
                onClick={() => setOpenPanel(openPanel === 'task' ? 'none' : 'task')}
                style={{
                  padding: '5px 10px',
                  borderRadius: 7,
                  border: 'none',
                  background: '#ea580c',
                  color: '#fff',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                外卖任务 (Z)
              </button>
              <button
                onClick={() => setOpenPanel(openPanel === 'wardrobe' ? 'none' : 'wardrobe')}
                style={{
                  padding: '5px 10px',
                  borderRadius: 7,
                  border: 'none',
                  background: '#db2777',
                  color: '#fff',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                换装衣柜 (C)
              </button>
              <button
                onClick={() =>
                  sceneRef.current?.setCameraMode(hud.cameraMode === 'gta' ? 'aerial' : 'gta')
                }
                style={{
                  padding: '5px 10px',
                  borderRadius: 7,
                  border: 'none',
                  background: '#2563eb',
                  color: '#fff',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                {hud.cameraMode === 'gta' ? '全景航拍 (V)' : '回像素人 (V)'}
              </button>
              <button
                onClick={() => sceneRef.current?.summonTank()}
                style={{
                  padding: '5px 10px',
                  borderRadius: 7,
                  border: 'none',
                  background: hud.isDrivingTank ? '#dc2626' : '#4d7c0f',
                  color: '#fff',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                {hud.isDrivingTank ? '下坦克 (F)' : '召唤坦克'}
              </button>
              <button
                onClick={() => sceneRef.current?.summonWarship()}
                style={{
                  padding: '5px 10px',
                  borderRadius: 7,
                  border: 'none',
                  background: hud.isDrivingWarship ? '#dc2626' : '#0369a1',
                  color: '#fff',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                {hud.isDrivingWarship ? '下军舰 (F)' : '开军舰'}
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              <button
                onClick={() => sceneRef.current?.setTimeOfDay('day')}
                style={{
                  padding: '4px 10px',
                  borderRadius: 6,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 600,
                  background: hud.timeOfDay === 'day' ? '#0284c7' : '#334155',
                  color: '#fff',
                }}
              >
                白天
              </button>
              <button
                onClick={() => sceneRef.current?.setTimeOfDay('sunset')}
                style={{
                  padding: '4px 10px',
                  borderRadius: 6,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 600,
                  background: hud.timeOfDay === 'sunset' ? '#ea580c' : '#334155',
                  color: '#fff',
                }}
              >
                傍晚
              </button>
              <button
                onClick={() => sceneRef.current?.setTimeOfDay('night')}
                style={{
                  padding: '4px 10px',
                  borderRadius: 6,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 600,
                  background: hud.timeOfDay === 'night' ? '#4338ca' : '#334155',
                  color: '#fff',
                }}
              >
                夜景
              </button>
            </div>

            {/* 快捷传送 */}
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 8 }}>
              <button
                onClick={() => sceneRef.current?.teleportTo(24, -44)}
                style={teleBtnStyle}
              >
                西街面线糊摊
              </button>
              <button
                onClick={() => sceneRef.current?.teleportTo(-71, -28)}
                style={teleBtnStyle}
              >
                开元寺东西塔
              </button>
              <button
                onClick={() => sceneRef.current?.teleportTo(58, 96)}
                style={teleBtnStyle}
              >
                江边音乐喷泉
              </button>
              <button
                onClick={() => sceneRef.current?.teleportTo(0, 180)}
                style={teleBtnStyle}
              >
                跨江大桥
              </button>
            </div>

            {/* 航拍机位角度选择 */}
            <div style={{ fontSize: 11, opacity: 0.78, marginBottom: 4 }}>航拍角度：</div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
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
          </div>

          {/* 右下角拍照与互动按钮（避免窄屏与左上角面板重叠） */}
          <div style={{ position: 'absolute', bottom: 52, right: 14, display: 'flex', gap: 8 }}>
            <button
              onClick={() => sceneRef.current?.triggerFirework()}
              style={actionBtnStyle('#f59e0b')}
            >
              放烟花 (G)
            </button>
            <button
              onClick={() => sceneRef.current?.triggerSkyLantern()}
              style={actionBtnStyle('#ef4444')}
            >
              放孔明灯 (L)
            </button>
            <button
              onClick={() => setHideUi(true)}
              style={actionBtnStyle('#334155')}
            >
              隐藏UI拍照
            </button>
          </div>

          {/* 顶部中央外卖订单状态条 */}
          {snap.activeOrder && (
            <div
              style={{
                position: 'absolute',
                top: 14,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '10px 18px',
                borderRadius: 12,
                background: 'rgba(15, 23, 42, 0.9)',
                border: '1px solid rgba(250, 204, 21, 0.5)',
                color: '#fff',
                fontSize: 13,
                minWidth: 320,
                textAlign: 'center',
              }}
            >
              <div style={{ fontWeight: 700, color: '#fde047', marginBottom: 4 }}>
                配送中：{snap.activeOrder.title} → {snap.activeOrder.targetName}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span>剩余时间：{Math.ceil(snap.activeOrder.timeLeft)} 秒</span>
                <span>奖励：+{snap.activeOrder.reward} 币</span>
                <span style={{ color: snap.activeOrder.stability < 45 ? '#f87171' : '#4ade80' }}>
                  汤碗稳定度：{snap.activeOrder.stability}%
                </span>
              </div>
            </div>
          )}

          {/* Toast 通知 */}
          {snap.toast && (
            <div
              style={{
                position: 'absolute',
                top: snap.activeOrder ? 88 : 20,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '9px 18px',
                borderRadius: 999,
                background: 'rgba(234, 88, 12, 0.95)',
                color: '#fff',
                fontWeight: 600,
                fontSize: 13,
                boxShadow: '0 6px 20px rgba(0,0,0,0.35)',
              }}
            >
              {snap.toast}
            </div>
          )}

          {/* 附近互动提示 */}
          {hud.nearbyPrompt && (
            <div
              style={{
                position: 'absolute',
                bottom: 58,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '8px 18px',
                borderRadius: 10,
                background: 'rgba(22, 163, 74, 0.92)',
                color: '#fff',
                fontWeight: 700,
                fontSize: 14,
              }}
            >
              {hud.nearbyPrompt}
            </div>
          )}

          {/* 底部快捷键提示栏 */}
          <div
            style={{
              position: 'absolute',
              bottom: 12,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '6px 16px',
              borderRadius: 999,
              background: 'rgba(9, 15, 32, 0.78)',
              color: '#cbd5e1',
              fontSize: 12,
              whiteSpace: 'nowrap',
            }}
          >
            WASD 移动 / Shift 加速 / Space 跳 / F 骑小电驴 / E 互动 / Z 外卖 / C 换装 / G 烟花 / L 孔明灯 / V 切换视角
          </div>

          {/* Z 外卖任务弹窗 */}
          {openPanel === 'task' && (
            <div style={modalStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                <b style={{ fontSize: 16 }}>西街外卖接单站 (Z)</b>
                <button onClick={() => setOpenPanel('none')} style={closeBtnStyle}>
                  ✕
                </button>
              </div>
              <p style={{ fontSize: 12, opacity: 0.8, marginTop: 0 }}>
                骑小电驴送面线糊/四果汤到指定金色光柱地标。撞到墙或柱子会洒汤扣稳定度！
              </p>
              {snap.activeOrder ? (
                <div>
                  <div style={{ marginBottom: 10 }}>
                    当前任务：<b>{snap.activeOrder.title}</b> → {snap.activeOrder.targetName}
                  </div>
                  <button
                    onClick={() => sceneRef.current?.gameLoop.cancelOrder()}
                    style={actionBtnStyle('#dc2626')}
                  >
                    放弃当前订单
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => {
                    sceneRef.current?.gameLoop.startDeliveryOrder();
                    setOpenPanel('none');
                  }}
                  style={actionBtnStyle('#ea580c')}
                >
                  立即接一单（送到随机泉州地标）
                </button>
              )}
            </div>
          )}

          {/* C 换装衣柜弹窗 */}
          {openPanel === 'wardrobe' && (
            <div style={modalStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                <b style={{ fontSize: 16 }}>泉州换装衣柜 (C) · 余额 {snap.coins} 币</b>
                <button onClick={() => setOpenPanel('none')} style={closeBtnStyle}>
                  ✕
                </button>
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>服装款式</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 12 }}>
                {OUTFIT_CATALOG.map((o) => {
                  const owned = snap.unlockedOutfits.includes(o.id);
                  const active = snap.currentOutfit === o.id;
                  return (
                    <button
                      key={o.id}
                      onClick={() => sceneRef.current?.selectOutfit(o.id)}
                      style={{
                        padding: '7px 8px',
                        borderRadius: 8,
                        border: active ? '2px solid #facc15' : '1px solid #475569',
                        background: active ? '#1e293b' : '#0f172a',
                        color: '#fff',
                        cursor: 'pointer',
                        fontSize: 12,
                        textAlign: 'left',
                      }}
                    >
                      <div>{o.name}</div>
                      <div style={{ fontSize: 11, color: owned ? '#4ade80' : '#fbbf24' }}>
                        {active ? '已穿戴' : owned ? '点击换上' : `${o.price} 闽南币`}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>泉州特色头饰</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {HAT_CATALOG.map((h) => {
                  const owned = snap.unlockedHats.includes(h.id);
                  const active = snap.currentHat === h.id;
                  return (
                    <button
                      key={h.id}
                      onClick={() => sceneRef.current?.selectHat(h.id)}
                      style={{
                        padding: '7px 8px',
                        borderRadius: 8,
                        border: active ? '2px solid #facc15' : '1px solid #475569',
                        background: active ? '#1e293b' : '#0f172a',
                        color: '#fff',
                        cursor: 'pointer',
                        fontSize: 12,
                        textAlign: 'left',
                      }}
                    >
                      <div>{h.name}</div>
                      <div style={{ fontSize: 11, color: owned ? '#4ade80' : '#fbbf24' }}>
                        {active ? '已佩戴' : owned ? '点击佩戴' : `${h.price} 闽南币`}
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
  padding: '4px 8px',
  borderRadius: 6,
  border: '1px solid #475569',
  background: 'rgba(30, 41, 59, 0.8)',
  color: '#e2e8f0',
  cursor: 'pointer',
  fontSize: 11,
};

const actionBtnStyle = (bg: string): React.CSSProperties => ({
  padding: '6px 12px',
  borderRadius: 8,
  border: 'none',
  background: bg,
  color: '#fff',
  cursor: 'pointer',
  fontWeight: 600,
  fontSize: 12,
});

const modalStyle: React.CSSProperties = {
  position: 'absolute',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  width: 360,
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
