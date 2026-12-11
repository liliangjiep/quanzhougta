import { useState } from 'react';

interface Ingredient {
  id: string;
  name: string;
  emoji: string;
  priceTag: string;
}

const INGREDIENTS: Ingredient[] = [
  { id: 'curou', name: '炸醋肉', emoji: '🥩', priceTag: '+12币' },
  { id: 'dachang', name: '秘制卤大肠', emoji: '🍲', priceTag: '+15币' },
  { id: 'haili', name: '蟳埔鲜海蛎', emoji: '🦪', priceTag: '+14币' },
  { id: 'youtiao', name: '现炸脆油条', emoji: '🥖', priceTag: '+6币' },
  { id: 'xiaren', name: '东海鲜虾仁', emoji: '🦐', priceTag: '+15币' },
  { id: 'ludan', name: '五香卤蛋', emoji: '🥚', priceTag: '+8币' },
  { id: 'hujiao', name: '白胡椒粉', emoji: '🧂', priceTag: '+4币' },
  { id: 'xiangcai', name: '清香芫荽(香菜)', emoji: '🌿', priceTag: '+4币' },
];

interface CustomerOrder {
  customerName: string;
  quote: string;
  required: string[];
  basePay: number;
}

const CUSTOMER_ORDERS: CustomerOrder[] = [
  {
    customerName: '西街老街坊·陈阿伯',
    quote: '“头家早！老规矩来一碗古早味，加【炸醋肉 + 秘制卤大肠 + 现炸脆油条】，撒点【白胡椒粉】才够味！”',
    required: ['curou', 'dachang', 'youtiao', 'hujiao'],
    basePay: 52,
  },
  {
    customerName: '簪花旅拍小姐姐·小雯',
    quote: '“老板你好~ 我想尝尝海鲜面线糊，要【蟳埔鲜海蛎 + 东海鲜虾仁 + 五香卤蛋】，再加点【清香芫荽】拍照好看！”',
    required: ['haili', 'xiaren', 'ludan', 'xiangcai'],
    basePay: 58,
  },
  {
    customerName: '东海CBD超跑车友·阿凯',
    quote: '“刚跑完跨海大桥计时赛饿坏了！来碗豪华顶配：【炸醋肉 + 秘制卤大肠 + 蟳埔鲜海蛎 + 现炸脆油条】！”',
    required: ['curou', 'dachang', 'haili', 'youtiao'],
    basePay: 65,
  },
  {
    customerName: '开元寺祈福香客·林阿姨',
    quote: '“拜完东西塔过来吃碗清爽暖胃的，只要【炸醋肉 + 五香卤蛋 + 现炸脆油条】三样就好，谢谢啦！”',
    required: ['curou', 'ludan', 'youtiao'],
    basePay: 45,
  },
  {
    customerName: '南洋返乡老华侨·郑先生',
    quote: '“几十年没忘这口刺桐海丝鲜味！请加【蟳埔鲜海蛎 + 东海鲜虾仁 + 白胡椒粉】，原汁原味最鲜甜！”',
    required: ['haili', 'xiaren', 'hujiao'],
    basePay: 55,
  },
];

interface Props {
  serveCount: number;
  onServeSuccess: (customerName: string, earnedCoins: number, combo: number) => void;
  onStartDelivery: () => void;
  onClose: () => void;
}

/**
 * 泉州古早味面线糊摆摊加料互动经营弹窗（1:1 对标《柳州 Online》摆摊加料卖螺蛳粉玩法）
 */
export function StreetStallModal({
  serveCount,
  onServeSuccess,
  onStartDelivery,
  onClose,
}: Props) {
  const [orderIdx, setOrderIdx] = useState(() => serveCount % CUSTOMER_ORDERS.length);
  const [selected, setSelected] = useState<string[]>([]);
  const [combo, setCombo] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  const curOrder = CUSTOMER_ORDERS[orderIdx % CUSTOMER_ORDERS.length];

  const toggleItem = (id: string) => {
    setFeedback(null);
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleServe = () => {
    const reqSet = new Set(curOrder.required);
    const selSet = new Set(selected);
    const exactMatch =
      reqSet.size === selSet.size && curOrder.required.every((r) => selSet.has(r));

    if (!exactMatch) {
      const missing = curOrder.required
        .filter((r) => !selSet.has(r))
        .map((r) => INGREDIENTS.find((i) => i.id === r)?.name)
        .filter(Boolean);
      const extra = selected
        .filter((s) => !reqSet.has(s))
        .map((s) => INGREDIENTS.find((i) => i.id === s)?.name)
        .filter(Boolean);
      const parts: string[] = [];
      if (missing.length > 0) parts.push(`少加了：${missing.join('、')}`);
      if (extra.length > 0) parts.push(`多放了：${extra.join('、')}`);
      setCombo(0);
      setFeedback(`⚠️ 顾客摆手提醒：${parts.join('；')}！请按点单调整配料再出餐~`);
      return;
    }

    const nextCombo = combo + 1;
    const bonus = Math.min(40, (nextCombo - 1) * 10);
    const totalPay = curOrder.basePay + bonus;
    setCombo(nextCombo);
    onServeSuccess(curOrder.customerName, totalPay, nextCombo);
    setFeedback(`✅ 完美出餐！味道正宗获赞 +${totalPay} 闽南币（当前 ${nextCombo} 连击加成！）`);
    setSelected([]);
    setOrderIdx((idx) => idx + 1);
  };

  return (
    <div
      style={{
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: 'min(460px, 92vw)',
        padding: '16px 18px',
        borderRadius: 14,
        background: 'rgba(20, 14, 10, 0.96)',
        border: '1px solid #f59e0b',
        color: '#fef3c7',
        boxShadow: '0 18px 48px rgba(0,0,0,0.68)',
        zIndex: 35,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <div>
          <strong style={{ fontSize: 16, color: '#fbbf24' }}>
            🍜 泉州古早味面线糊 · 街头摆摊经营（已售 {serveCount} 碗）
          </strong>
          {combo > 0 && (
            <span
              style={{
                marginLeft: 8,
                padding: '2px 7px',
                borderRadius: 999,
                background: '#dc2626',
                color: '#fff',
                fontSize: 11,
                fontWeight: 700,
              }}
            >
              🔥 {combo} 连击好评
            </span>
          )}
        </div>
        <button
          onClick={onClose}
          style={{
            border: 'none',
            background: 'rgba(255,255,255,0.12)',
            color: '#fef3c7',
            borderRadius: 6,
            padding: '3px 8px',
            cursor: 'pointer',
          }}
        >
          ✕
        </button>
      </div>

      {/* 当前排队食客点单气泡 */}
      <div
        style={{
          padding: '10px 12px',
          borderRadius: 10,
          background: 'rgba(120, 53, 15, 0.45)',
          border: '1px solid rgba(251, 191, 36, 0.45)',
          marginBottom: 12,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
          <strong style={{ color: '#fde68a' }}>👤 排队食客：{curOrder.customerName}</strong>
          <span style={{ color: '#34d399', fontWeight: 700 }}>
            本单可赚 +{curOrder.basePay + Math.min(40, combo * 10)} 币
          </span>
        </div>
        <div style={{ fontSize: 12.5, lineHeight: 1.5, color: '#fffbeb' }}>{curOrder.quote}</div>
      </div>

      {/* 8 宫格闽南地道配料台 */}
      <div style={{ fontSize: 11, color: '#fcd34d', marginBottom: 6 }}>
        点击下方配料碟加入滚烫大骨面线糊碗中（已选 {selected.length} 样）：
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 7,
          marginBottom: 12,
        }}
      >
        {INGREDIENTS.map((ing) => {
          const active = selected.includes(ing.id);
          return (
            <button
              key={ing.id}
              onClick={() => toggleItem(ing.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: 9,
                border: active ? '2px solid #fbbf24' : '1px solid rgba(251, 191, 36, 0.25)',
                background: active ? 'rgba(217, 119, 6, 0.48)' : 'rgba(41, 27, 18, 0.85)',
                color: '#fffbeb',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: active ? 700 : 500,
              }}
            >
              <span>
                {ing.emoji} {ing.name}
              </span>
              <span style={{ fontSize: 10, color: active ? '#fef08a' : '#d6d3d1' }}>
                {active ? '✓ 已下锅' : ing.priceTag}
              </span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          style={{
            padding: '7px 10px',
            borderRadius: 8,
            background: feedback.startsWith('✅') ? 'rgba(6, 78, 59, 0.7)' : 'rgba(127, 29, 29, 0.7)',
            color: '#fff',
            fontSize: 11.5,
            marginBottom: 10,
          }}
        >
          {feedback}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8 }}>
        <button
          onClick={handleServe}
          style={{
            flex: 2,
            padding: '9px 14px',
            borderRadius: 9,
            border: 'none',
            background: 'linear-gradient(135deg, #ea580c, #d97706)',
            color: '#fff',
            fontWeight: 800,
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          🔥 舀汤出餐收钱
        </button>
        <button
          onClick={() => setSelected([])}
          style={{
            padding: '9px 12px',
            borderRadius: 9,
            border: '1px solid #78350f',
            background: '#291b12',
            color: '#fde68a',
            fontSize: 12,
            cursor: 'pointer',
          }}
        >
          清空重配
        </button>
        <button
          onClick={() => {
            onStartDelivery();
            onClose();
          }}
          style={{
            padding: '9px 11px',
            borderRadius: 9,
            border: '1px solid #059669',
            background: 'rgba(6, 78, 59, 0.85)',
            color: '#d1fae5',
            fontSize: 11.5,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          🛵 接外卖单
        </button>
      </div>
    </div>
  );
}
