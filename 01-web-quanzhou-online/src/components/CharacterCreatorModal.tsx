import { useState } from 'react';
import { CharacterProfile, HatItem } from '../scene/GameLoopManager';

interface Props {
  initialProfile: CharacterProfile;
  initialHat: HatItem['id'];
  onConfirm: (profile: Partial<CharacterProfile>, hat: HatItem['id']) => void;
  onClose?: () => void;
  isFirstTime?: boolean;
}

const SKIN_OPTIONS = [
  { label: '自然白', color: 0xf7cfa8 },
  { label: '小麦色', color: 0xe2ad7d },
  { label: '古铜色', color: 0xb97c4b },
];

const HAIR_OPTIONS = [
  { label: '乌黑', color: 0x1e293b },
  { label: '深棕', color: 0x5c4033 },
  { label: '银灰', color: 0x94a3b8 },
  { label: '海蓝', color: 0x2563eb },
];

const SHIRT_OPTIONS = [
  { label: '闽南红', color: 0xdc2626 },
  { label: '刺桐蓝', color: 0x0284c7 },
  { label: '夜市黑', color: 0x1f2937 },
  { label: '锦鲤金', color: 0xd97706 },
  { label: '清净绿', color: 0x059669 },
];

const HAT_OPTIONS: { id: HatItem['id']; label: string }[] = [
  { id: 'none', label: '默认发型' },
  { id: 'zanhua', label: '蟳埔簪花围' },
  { id: 'straw', label: '渔村竹斗笠' },
  { id: 'helmet', label: '安全头盔' },
];

export function CharacterCreatorModal({
  initialProfile,
  initialHat,
  onConfirm,
  onClose,
  isFirstTime = false,
}: Props) {
  const [name, setName] = useState(initialProfile.name || '刺桐旅人');
  const [gender, setGender] = useState<'male' | 'female'>(initialProfile.gender);
  const [skinColor, setSkinColor] = useState(initialProfile.skinColor);
  const [hairColor, setHairColor] = useState(initialProfile.hairColor);
  const [shirtColor, setShirtColor] = useState(initialProfile.shirtColor);
  const [hat, setHat] = useState<HatItem['id']>(initialHat);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: 'rgba(2, 6, 23, 0.72)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 50,
      }}
    >
      <div
        style={{
          width: 380,
          maxWidth: '92vw',
          background: 'rgba(15, 23, 42, 0.96)',
          border: '1px solid #475569',
          borderRadius: 14,
          padding: '18px 20px',
          color: '#f8fafc',
          boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 700 }}>泉州 Online · 角色创建</div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>定制你的刺桐城漫游造型（本地自动存档）</div>
          </div>
          {!isFirstTime && onClose && (
            <button
              onClick={onClose}
              style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: 18, cursor: 'pointer' }}
            >
              ✕
            </button>
          )}
        </div>

        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 4 }}>玩家昵称</div>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={14}
            placeholder="输入你的昵称"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '7px 10px',
              borderRadius: 7,
              border: '1px solid #475569',
              background: '#0f172a',
              color: '#fff',
              fontSize: 13,
            }}
          />
        </div>

        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 4 }}>体型风格</div>
          <div style={{ display: 'flex', gap: 8 }}>
            {(['male', 'female'] as const).map((g) => (
              <button
                key={g}
                onClick={() => setGender(g)}
                style={{
                  flex: 1,
                  padding: '6px 0',
                  borderRadius: 7,
                  border: gender === g ? '1px solid #38bdf8' : '1px solid #334155',
                  background: gender === g ? '#0369a1' : '#1e293b',
                  color: '#fff',
                  cursor: 'pointer',
                  fontSize: 12,
                }}
              >
                {g === 'male' ? '少年（俊朗）' : '少女（灵动）'}
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 4 }}>肤色与发色</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
            {SKIN_OPTIONS.map((s) => (
              <button
                key={s.label}
                onClick={() => setSkinColor(s.color)}
                style={{
                  padding: '4px 9px',
                  borderRadius: 6,
                  border: skinColor === s.color ? '2px solid #38bdf8' : '1px solid #334155',
                  background: `#${s.color.toString(16).padStart(6, '0')}`,
                  color: '#0f172a',
                  fontWeight: 700,
                  fontSize: 11,
                  cursor: 'pointer',
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {HAIR_OPTIONS.map((h) => (
              <button
                key={h.label}
                onClick={() => setHairColor(h.color)}
                style={{
                  padding: '4px 9px',
                  borderRadius: 6,
                  border: hairColor === h.color ? '2px solid #38bdf8' : '1px solid #334155',
                  background: `#${h.color.toString(16).padStart(6, '0')}`,
                  color: '#fff',
                  fontSize: 11,
                  cursor: 'pointer',
                }}
              >
                发·{h.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 4 }}>初始上衣配色</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {SHIRT_OPTIONS.map((sh) => (
              <button
                key={sh.label}
                onClick={() => setShirtColor(sh.color)}
                style={{
                  padding: '4px 9px',
                  borderRadius: 6,
                  border: shirtColor === sh.color ? '2px solid #fbbf24' : '1px solid #334155',
                  background: `#${sh.color.toString(16).padStart(6, '0')}`,
                  color: '#fff',
                  fontSize: 11,
                  cursor: 'pointer',
                }}
              >
                {sh.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 4 }}>泉州特色头饰</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {HAT_OPTIONS.map((ht) => (
              <button
                key={ht.id}
                onClick={() => setHat(ht.id)}
                style={{
                  padding: '5px 9px',
                  borderRadius: 6,
                  border: hat === ht.id ? '1px solid #f472b6' : '1px solid #334155',
                  background: hat === ht.id ? '#be185d' : '#1e293b',
                  color: '#fff',
                  fontSize: 11,
                  cursor: 'pointer',
                }}
              >
                {ht.label}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() =>
            onConfirm(
              {
                name: name.trim() || '刺桐旅人',
                gender,
                skinColor,
                hairColor,
                shirtColor,
                created: true,
              },
              hat
            )
          }
          style={{
            width: '100%',
            padding: '10px 0',
            borderRadius: 8,
            border: 'none',
            background: 'linear-gradient(90deg, #0284c7, #2563eb)',
            color: '#fff',
            fontWeight: 700,
            fontSize: 14,
            cursor: 'pointer',
          }}
        >
          {isFirstTime ? '进入泉州古城（1:1 开放世界）' : '保存角色造型'}
        </button>
      </div>
    </div>
  );
}
