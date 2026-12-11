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

export interface CharacterProfile {
  name: string;
  gender: 'male' | 'female';
  skinColor: number;
  hairColor: number;
  shirtColor: number;
  pantsColor: number;
  created: boolean;
}

export interface LandmarkStamp {
  id: string;
  name: string;
  area: string;
  desc: string;
  x: number;
  z: number;
  reward: number;
}

export interface DeliveryOrder {
  id: string;
  title: string;
  targetName: string;
  targetPos: { x: number; y: number; z: number };
  reward: number;
  timeLeft: number;
  stability: number;
}

export interface GameSnapshot {
  coins: number;
  xp: number;
  level: number;
  profile: CharacterProfile;
  activeOrder: DeliveryOrder | null;
  completedCount: number;
  incenseCount: number;
  fishCount: number;
  unlockedOutfits: string[];
  unlockedHats: string[];
  unlockedLandmarks: string[];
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

export const LANDMARK_STAMPS: LandmarkStamp[] = [
  { id: 'bell_tower', name: '泉州钟楼', area: '鲤城区·东西街口', desc: '1934年建成的古城十字坐标原点', x: 0, z: 0, reward: 60 },
  { id: 'west_street', name: '西街古街', area: '鲤城区·西街', desc: '泉州最早开发的古街区，烟火气十足', x: -242, z: -45, reward: 60 },
  { id: 'kaiyuan_pagodas', name: '开元寺东西塔', area: '鲤城区·西街', desc: '镇国塔与仁寿塔，宋代石构建筑巅峰', x: -454, z: -200, reward: 100 },
  { id: 'qingjing_mosque', name: '清净寺', area: '鲤城区·涂门街', desc: '中国现存最古老的伊斯兰教寺院之一', x: 343, z: 490, reward: 90 },
  { id: 'guanyue_temple', name: '通淮关岳庙', area: '鲤城区·涂门街', desc: '闽南香火最盛的武庙，重檐琉璃金脊', x: 525, z: 479, reward: 80 },
  { id: 'tianhou_palace', name: '天后宫·德济门', area: '鲤城区·南门', desc: '海内外妈祖庙之祖，见证宋元刺桐港', x: 30, z: 1225, reward: 90 },
  { id: 'puxi_wanda', name: '浦西万达广场', area: '丰泽区·江滨北路', desc: '泉州现代核心商圈与城市天际线', x: 1480, z: 1480, reward: 80 },
  { id: 'jinjiang_bridge', name: '晋江大桥', area: '丰泽区·晋江下游', desc: '跨越晋江的标志性现代斜拉大桥', x: 3110, z: 2293, reward: 100 },
  { id: 'donghai_ferris', name: '东海摩天轮', area: '丰泽区·东海泰禾', desc: '泉州之眼，俯瞰泉州湾夜景的浪漫地标', x: 6088, z: 2649, reward: 120 },
  { id: 'luoyang_bridge', name: '洛阳古桥', area: '洛江区·洛阳江', desc: '北宋蔡襄主持建造的跨海梁式大石桥', x: 8814, z: -4275, reward: 150 },
];

const DELIVERY_POOL: Omit<DeliveryOrder, 'stability'>[] = [
  {
    id: 'ord_bell',
    title: '加醋肉面线糊 + 油条',
    targetName: '泉州钟楼下',
    targetPos: { x: 0, y: 0, z: 14 },
    reward: 45,
    timeLeft: 75,
  },
  {
    id: 'ord_kaiyuan',
    title: '四果汤 + 润饼菜（双份）',
    targetName: '开元寺广场入口',
    targetPos: { x: -454, y: 0.2, z: -145 },
    reward: 65,
    timeLeft: 95,
  },
  {
    id: 'ord_qingjing',
    title: '蒜蓉枝 + 土笋冻（清净寺单）',
    targetName: '涂门街清净寺口',
    targetPos: { x: 343, y: 0.2, z: 465 },
    reward: 75,
    timeLeft: 105,
  },
  {
    id: 'ord_wanda',
    title: '冰镇石花膏（商圈加急单）',
    targetName: '浦西万达广场门口',
    targetPos: { x: 1480, y: 0.2, z: 1440 },
    reward: 110,
    timeLeft: 140,
  },
  {
    id: 'ord_guanyue',
    title: '泉州肉粽 + 贡糖礼盒',
    targetName: '涂门街通淮关岳庙口',
    targetPos: { x: 525, y: 0.2, z: 460 },
    reward: 85,
    timeLeft: 115,
  },
  {
    id: 'ord_tianhou',
    title: '海丝姜母鸭（整只热送）',
    targetName: '天后宫德济门广场',
    targetPos: { x: 30, y: 0.2, z: 1195 },
    reward: 95,
    timeLeft: 125,
  },
  {
    id: 'ord_cbd_bamboo',
    title: '精品铁观音冰美式（写字楼下午茶）',
    targetName: '东海海丝金融塔一楼大堂',
    targetPos: { x: 5695, y: 0.2, z: 2612 },
    reward: 135,
    timeLeft: 160,
  },
  {
    id: 'ord_ferris',
    title: '崇武鱼卷 + 烧肉粽双人餐',
    targetName: '东海泰禾摩天轮广场',
    targetPos: { x: 6065, y: 0.2, z: 2608 },
    reward: 150,
    timeLeft: 175,
  },
];

const SAVE_KEY = 'quanzhou-online-save-v1';

export class GameLoopManager {
  private coins = 100;
  private xp = 0;
  private profile: CharacterProfile = {
    name: '刺桐旅人',
    gender: 'male',
    skinColor: 0xf7cfa8,
    hairColor: 0x1e293b,
    shirtColor: 0xdc2626,
    pantsColor: 0x1e3a8a,
    created: false,
  };
  private activeOrder: DeliveryOrder | null = null;
  private completedCount = 0;
  private incenseCount = 0;
  private fishCount = 0;
  private unlockedOutfits = new Set<string>(['red']);
  private unlockedHats = new Set<string>(['none']);
  private unlockedLandmarks = new Set<string>();
  private currentOutfit = 'red';
  private currentHat: HatItem['id'] = 'none';
  private toast: string | null = null;
  private toastTimer = 0;
  private lastImpactAt = 0;
  private orderIndex = 0;

  private onChange?: (snap: GameSnapshot) => void;

  constructor(onChange?: (snap: GameSnapshot) => void) {
    this.onChange = onChange;
    this.loadSave();
  }

  private loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (typeof d.coins === 'number') this.coins = d.coins;
      if (typeof d.xp === 'number') this.xp = d.xp;
      if (typeof d.completedCount === 'number') this.completedCount = d.completedCount;
      if (typeof d.incenseCount === 'number') this.incenseCount = d.incenseCount;
      if (typeof d.fishCount === 'number') this.fishCount = d.fishCount;
      if (d.profile) this.profile = { ...this.profile, ...d.profile };
      if (Array.isArray(d.unlockedOutfits)) this.unlockedOutfits = new Set(d.unlockedOutfits);
      if (Array.isArray(d.unlockedHats)) this.unlockedHats = new Set(d.unlockedHats);
      if (Array.isArray(d.unlockedLandmarks)) this.unlockedLandmarks = new Set(d.unlockedLandmarks);
      if (typeof d.currentOutfit === 'string') this.currentOutfit = d.currentOutfit;
      if (typeof d.currentHat === 'string') this.currentHat = d.currentHat as HatItem['id'];
    } catch {
      // 忽略损坏存档
    }
  }

  private saveProgress() {
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          coins: this.coins,
          xp: this.xp,
          profile: this.profile,
          completedCount: this.completedCount,
          incenseCount: this.incenseCount,
          fishCount: this.fishCount,
          unlockedOutfits: Array.from(this.unlockedOutfits),
          unlockedHats: Array.from(this.unlockedHats),
          unlockedLandmarks: Array.from(this.unlockedLandmarks),
          currentOutfit: this.currentOutfit,
          currentHat: this.currentHat,
        })
      );
    } catch {
      // 忽略存储限制
    }
  }

  getSnapshot(): GameSnapshot {
    return {
      coins: this.coins,
      xp: this.xp,
      level: Math.floor(this.xp / 100) + 1,
      profile: { ...this.profile },
      activeOrder: this.activeOrder ? { ...this.activeOrder } : null,
      completedCount: this.completedCount,
      incenseCount: this.incenseCount,
      fishCount: this.fishCount,
      unlockedOutfits: Array.from(this.unlockedOutfits),
      unlockedHats: Array.from(this.unlockedHats),
      unlockedLandmarks: Array.from(this.unlockedLandmarks),
      currentOutfit: this.currentOutfit,
      currentHat: this.currentHat,
      toast: this.toast,
    };
  }

  private emit() {
    this.saveProgress();
    this.onChange?.(this.getSnapshot());
  }

  setProfile(next: Partial<CharacterProfile>) {
    this.profile = { ...this.profile, ...next, created: true };
    this.emit();
  }

  showToast(msg: string, duration = 3.2) {
    this.toast = msg;
    this.toastTimer = duration;
    this.onChange?.(this.getSnapshot());
  }

  startDeliveryOrder() {
    if (this.activeOrder) {
      this.showToast(`当前已有订单：送到「${this.activeOrder.targetName}」`);
      return;
    }
    const tpl = DELIVERY_POOL[this.orderIndex % DELIVERY_POOL.length];
    this.orderIndex++;
    this.activeOrder = { ...tpl, stability: 100 };
    this.showToast(`接单成功！请将「${tpl.title}」送到 ${tpl.targetName}`);
    this.emit();
  }

  cancelOrder() {
    if (!this.activeOrder) return;
    this.activeOrder = null;
    this.showToast('已取消当前外卖订单');
    this.emit();
  }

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

  checkDeliveryArrival(px: number, pz: number): boolean {
    if (!this.activeOrder) return false;
    const t = this.activeOrder.targetPos;
    const dist = Math.hypot(px - t.x, pz - t.z);
    if (dist < 18) {
      const bonus = this.activeOrder.stability >= 80 ? 15 : 0;
      const earned = this.activeOrder.reward + bonus;
      this.coins += earned;
      this.xp += 30;
      this.completedCount++;
      const name = this.activeOrder.targetName;
      this.activeOrder = null;
      this.showToast(
        bonus > 0
          ? `送达「${name}」！汤碗完好获好评 +${earned} 币`
          : `送达「${name}」！赚取 +${earned} 闽南币`
      );
      this.emit();
      return true;
    }
    return false;
  }

  /**
   * 世遗地标打卡拍照（距离地标 < 120m 即可打卡解锁印章）
   */
  photoLandmark(px: number, pz: number): LandmarkStamp | null {
    let nearest: LandmarkStamp | null = null;
    let bestD = Infinity;
    for (const lm of LANDMARK_STAMPS) {
      const d = Math.hypot(px - lm.x, pz - lm.z);
      if (d < 130 && d < bestD) {
        bestD = d;
        nearest = lm;
      }
    }
    if (!nearest) {
      this.showToast('附近 130m 内暂无地标可打卡，传送或前往钟楼/东西塔/清净寺/摩天轮试试！');
      return null;
    }
    if (this.unlockedLandmarks.has(nearest.id)) {
      this.coins += 10;
      this.xp += 5;
      this.showToast(`重温「${nearest.name}」合影留念！获 +10 闽南币`);
    } else {
      this.unlockedLandmarks.add(nearest.id);
      this.coins += nearest.reward;
      this.xp += 40;
      this.showToast(`解锁泉州地标印章「${nearest.name}」！+${nearest.reward} 闽南币 +40 经验`);
    }
    this.emit();
    return nearest;
  }

  spinWheel(): number {
    const cost = 20;
    if (this.coins < cost) {
      this.showToast('转盘需要 20 闽南币，去打卡或送一单外卖吧！');
      return 0;
    }
    const prizes = [10, 25, 40, 68, 88, 168];
    const win = prizes[Math.floor(Math.random() * prizes.length)];
    this.coins = this.coins - cost + win;
    this.xp += 15;
    this.showToast(`幸运转盘抽中 ${win} 闽南币！（净赚 ${win - cost >= 0 ? '+' : ''}${win - cost}）`);
    this.emit();
    return win;
  }

  goFishing(): string {
    const catches = [
      { name: '崇武鲜鱼卷原材料', val: 25 },
      { name: '晋江七星鲈鱼', val: 38 },
      { name: '东海红膏蟳', val: 65 },
      { name: '宋元海丝铜钱古董', val: 95 },
    ];
    const item = catches[Math.floor(Math.random() * catches.length)];
    this.fishCount++;
    this.coins += item.val;
    this.xp += 20;
    this.showToast(`晋江垂钓收获「${item.name}」！售出 +${item.val} 闽南币`);
    this.emit();
    return item.name;
  }

  prayIncense() {
    this.incenseCount++;
    this.xp += 15;
    const blessings = [
      '在开元寺烧香祈福：愿你风调雨顺，骑车不洒汤！',
      '阿伯路过点赞：“年轻人有心了，东西塔保佑你赚大钱！”',
      '祈福完成，香火袅袅，获赠好运彩蛋 +10 闽南币！',
    ];
    this.coins += 10;
    this.showToast(blessings[(this.incenseCount - 1) % blessings.length]);
    this.emit();
  }

  rewardCivilRedLightWait(intersectionName: string) {
    this.coins += 8;
    this.xp += 12;
    this.showToast(`🚦 在「${intersectionName}」文明停车等红灯，奖励 +8 闽南币！`, 3.0);
    this.emit();
  }

  notifyRedLightCameraFlash(intersectionName: string) {
    this.showToast(`📸 「${intersectionName}」电子警察闪光抓拍：红灯请减速礼让（单机免扣分）`, 3.2);
  }

  selectOrBuyOutfit(id: string): OutfitItem | null {
    const item = OUTFIT_CATALOG.find((o) => o.id === id);
    if (!item) return null;
    if (!this.unlockedOutfits.has(id)) {
      if (this.coins < item.price) {
        this.showToast(`闽南币不足！还需要 ${item.price - this.coins} 币`);
        return null;
      }
      this.coins -= item.price;
      this.unlockedOutfits.add(id);
      this.showToast(`已购买并换上「${item.name}」！`);
    } else {
      this.showToast(`已切换服装「${item.name}」`);
    }
    this.currentOutfit = id;
    this.profile.shirtColor = item.shirtColor;
    this.profile.pantsColor = item.pantsColor;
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
      this.onChange?.(this.getSnapshot());
    }
  }
}
