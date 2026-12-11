import React from 'react';

interface Props {
  onKeyChange: (code: string, pressed: boolean) => void;
  onToggleVehicle: () => void;
  onInteract: () => void;
}

/**
 * 移动端 / 触屏浏览器自适应虚拟方向键与油门刹车氮气踏板（支持多点触控零粘键）
 */
export function MobileTouchControls({ onKeyChange, onToggleVehicle, onInteract }: Props) {
  const bindHold = (code: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      onKeyChange(code, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      onKeyChange(code, false);
    },
    onPointerCancel: () => onKeyChange(code, false),
    onLostPointerCapture: () => onKeyChange(code, false),
  });

  return (
    <>
      {/* 左侧双拇指转向区（位于雷达上方，不遮挡小地图） */}
      <div
        style={{
          position: 'absolute',
          bottom: 138,
          left: 16,
          display: 'flex',
          gap: 10,
          zIndex: 22,
          userSelect: 'none',
          touchAction: 'none',
        }}
      >
        <button style={padBtnStyle(56, 56, 'rgba(15, 23, 42, 0.72)')} {...bindHold('KeyA')}>
          ◀
        </button>
        <button style={padBtnStyle(56, 56, 'rgba(15, 23, 42, 0.72)')} {...bindHold('KeyD')}>
          ▶
        </button>
      </div>

      {/* 右侧拟真油门 / 刹车 / 氮气 / 上下车虚拟踏板组（位于车速表上方） */}
      <div
        style={{
          position: 'absolute',
          bottom: 72,
          right: 16,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          gap: 8,
          zIndex: 22,
          userSelect: 'none',
          touchAction: 'none',
        }}
      >
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={onInteract}
            style={padBtnStyle(48, 38, 'rgba(2, 132, 199, 0.82)', 12)}
          >
            互动E
          </button>
          <button
            onClick={onToggleVehicle}
            style={padBtnStyle(54, 38, 'rgba(51, 65, 85, 0.82)', 12)}
          >
            上下车
          </button>
          <button
            style={padBtnStyle(58, 38, 'rgba(234, 88, 12, 0.86)', 12)}
            {...bindHold('ShiftLeft')}
          >
            ⚡氮气
          </button>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            style={padBtnStyle(54, 58, 'rgba(127, 29, 29, 0.78)', 13)}
            {...bindHold('KeyS')}
          >
            ▼刹车
          </button>
          <button
            style={padBtnStyle(64, 72, 'rgba(5, 150, 105, 0.84)', 14)}
            {...bindHold('KeyW')}
          >
            ▲油门
          </button>
        </div>
      </div>
    </>
  );
}

const padBtnStyle = (
  w: number,
  h: number,
  bg: string,
  fontSize = 18
): React.CSSProperties => ({
  width: w,
  height: h,
  borderRadius: 12,
  border: '1px solid rgba(148, 163, 184, 0.42)',
  background: bg,
  color: '#f8fafc',
  fontSize,
  fontWeight: 800,
  cursor: 'pointer',
  backdropFilter: 'blur(6px)',
  boxShadow: '0 6px 16px rgba(0,0,0,0.38)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  touchAction: 'none',
  userSelect: 'none',
});
