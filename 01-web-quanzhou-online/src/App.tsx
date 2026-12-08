import { useEffect, useRef, useState } from 'react';
import {
  CameraMode,
  QuanzhouPreviewScene,
  TimeOfDay,
} from './scene/QuanzhouPreviewScene';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<QuanzhouPreviewScene | null>(null);

  const [time, setTime] = useState<TimeOfDay>('morning');
  const [cameraMode, setCameraMode] = useState<CameraMode>('inspect');
  const [riding, setRiding] = useState(false);

  useEffect(() => {
    if (!mountRef.current) return;
    const preview = new QuanzhouPreviewScene(mountRef.current, (mode, isRiding) => {
      setCameraMode(mode);
      setRiding(isRiding);
    });
    sceneRef.current = preview;

    return () => {
      preview.dispose();
      sceneRef.current = null;
    };
  }, []);

  const handleTime = (next: TimeOfDay) => {
    setTime(next);
    sceneRef.current?.applyTimeOfDay(next);
  };

  const handleMode = (next: CameraMode) => {
    setCameraMode(next);
    sceneRef.current?.setCameraMode(next);
  };

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh' }}>
      <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

      <div
        style={{
          position: 'absolute',
          top: 16,
          left: 16,
          padding: '14px 16px',
          borderRadius: 12,
          background: time === 'night' ? 'rgba(11, 19, 38, 0.86)' : 'rgba(255, 255, 255, 0.9)',
          color: time === 'night' ? '#f8fafc' : '#1e293b',
          backdropFilter: 'blur(8px)',
          boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
          maxWidth: 340,
          fontSize: 13,
          lineHeight: 1.6,
        }}
      >
        <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>
          泉州 Online · 1:1 样板街区（1条街 + 1栋楼）
        </div>
        <div style={{ opacity: 0.88, marginBottom: 10 }}>
          严丝合缝双车道 + 花岗岩人行道 + 可走进的闽南骑楼走廊
        </div>

        {/* 视角切换 */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
          <button
            onClick={() => handleMode('inspect')}
            style={{
              padding: '6px 11px',
              borderRadius: 7,
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              background: cameraMode === 'inspect' ? '#2563eb' : '#cbd5e1',
              color: cameraMode === 'inspect' ? '#fff' : '#1e293b',
            }}
          >
            建筑近景检视
          </button>
          <button
            onClick={() => handleMode('gta')}
            style={{
              padding: '6px 11px',
              borderRadius: 7,
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              background: cameraMode === 'gta' ? '#16a34a' : '#cbd5e1',
              color: cameraMode === 'gta' ? '#fff' : '#1e293b',
            }}
          >
            {riding ? '骑小电驴中 (F下车)' : '像素人走进走廊 (V)'}
          </button>
        </div>

        {/* 时辰光影 */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          <button
            onClick={() => handleTime('morning')}
            style={{
              padding: '5px 10px',
              borderRadius: 7,
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              background: time === 'morning' ? '#0284c7' : '#cbd5e1',
              color: time === 'morning' ? '#fff' : '#1e293b',
            }}
          >
            清晨
          </button>
          <button
            onClick={() => handleTime('sunset')}
            style={{
              padding: '5px 10px',
              borderRadius: 7,
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              background: time === 'sunset' ? '#ea580c' : '#cbd5e1',
              color: time === 'sunset' ? '#fff' : '#1e293b',
            }}
          >
            傍晚
          </button>
          <button
            onClick={() => handleTime('night')}
            style={{
              padding: '5px 10px',
              borderRadius: 7,
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              background: time === 'night' ? '#4338ca' : '#cbd5e1',
              color: time === 'night' ? '#fff' : '#1e293b',
            }}
          >
            夜景
          </button>
          <button
            onClick={() => sceneRef.current?.exportGLB()}
            style={{
              padding: '5px 10px',
              borderRadius: 7,
              border: 'none',
              background: '#10b981',
              color: '#fff',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            导出 .GLB
          </button>
        </div>

        <div style={{ fontSize: 12, opacity: 0.78 }}>
          {cameraMode === 'gta'
            ? '操作：WASD 过马路进骑楼走廊 / Shift 跑 / Space 跳 / F 骑楼旁小电驴'
            : '操作：左键旋转近看建筑细节 / 右键平移 / 滚轮放大 / 按 V 切像素人'}
        </div>
      </div>
    </div>
  );
}
