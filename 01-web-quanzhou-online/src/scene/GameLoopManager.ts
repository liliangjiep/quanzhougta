export interface OutfitItem {
  id: string;
  name: string;
  price: number;
  shirtColor: number;
  pantsColor: number;
}

export interface HatItem {
  id: 'none' | 'zanhua' | 'straw' | 'helmet';
  name: string;
  price: number;
}

export interface DeliveryOrder {
  id: string;
  title: string;
  targetName: string;
  targetPos: { x: number; y: number; z: number };
  reward: number;
  timeLeft: number;
  stability: number; // 0 ~ 100 汤碗稳定度
}

export interface GameSnapshot {
  coins: number;
  activeOrder: DeliveryOrder | null;
  completedCount: number;
  incenseCount: number;
  unlockedOutfits: string[];
  unlockedHats: string[];
  currentOutfit: string;
  currentHat: HatItem['id'];
  toast: string | null;
}

export const OUTFIT_CATALOG: OutfitItem[] = [
  { id: 'red', name: '闽南红马甲（默认）', price: 0, shirtColor: 0xdc2626, pantsColor: 0x1e3a8a },
  { id: 'huian', name: '惠安海风蓝衫', price: 40, shirtColor: 0x0284c7, pantsColor: 0x0f172a },
  { id: 'night', name: '西街夜市黑潮服', price: 65, shirtColor: 0x1f2937, pantsColor: 0x111827 },
  { id: 'gold', name: '刺桐锦鲤限定装', price: 120, shirtColor: 0xd97706, pantsColor: 0x78350f },
];

export const HAT_CATALOG: HatItem[] = [
  { id: 'none', name: '默认发型', price: 0 },
  { id: 'zanhua', name: '蟳埔簪花围', price: 50 },
  { id: 'helmet', name: '电驴安全头盔', price: 30 },
  { id: 'straw', name: '渔村竹编斗笠', price: 45 },
];

const DELIVERY_POOL: Omit<DeliveryOrder, 'stability'>[] = [
  {
    id: 'ord_bell',
    title: '加醋肉面线糊 + 油条',
    targetName: '泉州钟楼下',
    targetPos: { x: 0, y: 0, z: 14 },
    reward: 35,
    timeLeft: 65,
  },
  {
    id: 'ord_kaiyuan',
    title: '四果汤 + 润饼菜（双份）',
    targetName: '开元寺广场入口',
    targetPos: { x: -71, y: 0.2, z: -18 },
    reward: 45,
    timeLeft: 75,
  },
  {
    id: 'ord_fountain',
    title: '冰镇石花膏（夜游情侣单）',
    targetName: '晋江音乐喷泉观景台',
    targetPos: { x: 58, y: 0.1, z: 98 },
    reward: 50,
    timeLeft: 80,
  },
  {
    id: 'ord_bridge',
    title: '热乎烧肉粽（大桥值班单）',
    targetName: '跨江大桥中心观景台',
    targetPos: { x: 0, y: 6.5, z: 218 },
    reward: 65,
    timeLeft: 95,
  },
];

export class GameLoopManager {
  private coins = 50;
  private activeOrder: DeliveryOrder | null = null;
  private completedCount = 0;
  private incenseCount = 0;
  private unlockedOutfits = new Set<string>(['red']);
  private unlockedHats = new Set<string>(['none']);
  private currentOutfit = 'red';
  private currentHat: HatItem['id'] = 'none';
  private toast: string | null = null;
  private toastTimer = 0;
  private lastImpactAt = 0;
  private orderIndex = 0;

  private onChange?: (snap: GameSnapshot) => void;

  constructor(onChange?: (snap: GameSnapshot) => void) {
    this.onChange = onChange;
  }

  getSnapshot(): GameSnapshot {
    return {
      coins: this.coins,
      activeOrder: this.activeOrder ? { ...this.activeOrder } : null,
      completedCount: this.completedCount,
      incenseCount: this.incenseCount,
      unlockedOutfits: Array.from(this.unlockedOutfits),
      unlockedHats: Array.from(this.unlockedHats),
      currentOutfit: this.currentOutfit,
      currentHat: this.currentHat,
      toast: this.toast,
    };
  }

  private emit() {
    this.onChange?.(this.getSnapshot());
  }

  showToast(msg: string, duration = 3.2) {
    this.toast = msg;
    this.toastTimer = duration;
    this.emit();
  }

  startDeliveryOrder() {
    if (this.activeOrder) {
      this.showToast(`当前已有订单：送到「${this.activeOrder.targetName}」`);
      return;
    }
    const tpl = DELIVERY_POOL[this.orderIndex % DELIVERY_POOL.length];
    this.orderIndex++;
    this.activeOrder = { ...tpl, stability: 100 };
    this.showToast(`接单成功！请将「${tpl.title}」送到 ${tpl.targetName}（注意别撞墙洒汤）`);
    this.emit();
  }

  cancelOrder() {
    if (!this.activeOrder) return;
    this.activeOrder = null;
    this.showToast('已取消当前外卖订单');
    this.emit();
  }

  /**
   * 碰撞时触发洒汤判定
   */
  handleCollisionImpact() {
    if (!this.activeOrder) return;
    const now = performance.now();
    if (now - this.lastImpactAt < 900) return;
    this.lastImpactAt = now;

    this.activeOrder.stability = Math.max(0, this.activeOrder.stability - 20);
    if (this.activeOrder.stability <= 0) {
      this.coins = Math.max(0, this.coins - 15);
      this.activeOrder = null;
      this.showToast('汤全洒光了！顾客差评扣除 15 闽南币');
    } else {
      this.showToast(`磕碰了一下！汤碗稳定度降至 ${this.activeOrder.stability}%`);
    }
    this.emit();
  }

  /**
   * 检测是否到达外卖送达点
   */
  checkDeliveryArrival(px: number, pz: number): boolean {
    if (!this.activeOrder) return false;
    const t = this.activeOrder.targetPos;
    const dist = Math.hypot(px - t.x, pz - t.z);
    if (dist < 6.5) {
      const bonus = this.activeOrder.stability >= 80 ? 10 : 0;
      const earned = this.activeOrder.reward + bonus;
      this.coins += earned;
      this.completedCount++;
      const name = this.activeOrder.targetName;
      this.activeOrder = null;
      this.showToast(
        bonus > 0
          ? `送达「${name}」！汤碗完好获好评，赚取 +${earned} 闽南币`
          : `送达「${name}」！赚取 +${earned} 闽南币`
      );
      this.emit();
      return true;
    }
    return false;
  }

  prayIncense() {
    this.incenseCount++;
    const blessings = [
      '在开元寺烧香祈福：愿你风调雨顺，骑车不洒汤！',
      '阿伯路过点赞：“年轻人有心了，东西塔保佑你赚大钱！”',
      '祈福完成，香火袅袅，获赠好运彩蛋 +5 闽南币！',
    ];
    if (this.incenseCount === 1) {
      this.coins += 5;
    }
    this.showToast(blessings[(this.incenseCount - 1) % blessings.length]);
    this.emit();
  }

  selectOrBuyOutfit(id: string): OutfitItem | null {
    const item = OUTFIT_CATALOG.find((o) => o.id === id);
    if (!item) return null;
    if (!this.unlockedOutfits.has(id)) {
      if (this.coins < item.price) {
        this.showToast(`闽南币不足！还需要 ${item.price - this.coins} 币（去送外卖赚吧）`);
        return null;
      }
      this.coins -= item.price;
      this.unlockedOutfits.add(id);
      this.showToast(`已购买并换上「${item.name}」！`);
    } else {
      this.showToast(`已切换服装「${item.name}」`);
    }
    this.currentOutfit = id;
    this.emit();
    return item;
  }

  selectOrBuyHat(id: HatItem['id']): HatItem | null {
    const item = HAT_CATALOG.find((h) => h.id === id);
    if (!item) return null;
    if (!this.unlockedHats.has(id)) {
      if (this.coins < item.price) {
        this.showToast(`闽南币不足！还需要 ${item.price - this.coins} 币`);
        return null;
      }
      this.coins -= item.price;
      this.unlockedHats.add(id);
      this.showToast(`已购买并佩戴「${item.name}」！`);
    } else {
      this.showToast(`已佩戴「${item.name}」`);
    }
    this.currentHat = id;
    this.emit();
    return item;
  }

  update(dt: number) {
    let dirty = false;
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toast = null;
        dirty = true;
      }
    }
    if (this.activeOrder) {
      const prevSec = Math.ceil(this.activeOrder.timeLeft);
      this.activeOrder.timeLeft -= dt;
      if (this.activeOrder.timeLeft <= 0) {
        this.coins = Math.max(0, this.coins - 10);
        this.activeOrder = null;
        this.showToast('外卖超时未送达，顾客退单扣除 10 闽南币！');
        return;
      }
      if (Math.ceil(this.activeOrder.timeLeft) !== prevSec) {
        dirty = true;
      }
    }
    if (dirty) {
      this.emit();
    }
  }
}
