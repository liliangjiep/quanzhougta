import * as THREE from 'three';
import { createSharedGltfLoader } from './sharedGltfLoader';
import type { ColliderBox } from './SampleBlockBuilder';
import type { HatItem } from './GameLoopManager';
import type { TrafficSignalSystem } from './TrafficSignalSystem';
import type { ElevatedDeckPlatform } from './HousingAndPropertySystem';

interface TrafficCar {
  group: THREE.Group;
  axis: 'x' | 'z';
  dir: 1 | -1;
  speed: number;
  currentSpeed: number;
  minPos: number;
  maxPos: number;
}

export interface NpcWalker {
  group: THREE.Group;
  name: string;
  dialog: string;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  axis: 'x' | 'z';
  dir: 1 | -1;
  speed: number;
  minPos: number;
  maxPos: number;
}

/**
 * 像素主角与城市交通控制器（支持实时换装、戴簪花围、骑小电驴上跨江大桥、碰撞洒汤回调）
 */
export class MiniGtaController {
  public readonly group = new THREE.Group();
  public readonly playerGroup = new THREE.Group();

  private skinMat!: THREE.MeshStandardMaterial;
  private hairMat!: THREE.MeshStandardMaterial;
  private torsoMat!: THREE.MeshStandardMaterial;
  private pantsMat!: THREE.MeshStandardMaterial;
  private hatGroup = new THREE.Group();

  private playerLeftArm!: THREE.Object3D;
  private playerRightArm!: THREE.Object3D;
  private playerLeftLeg!: THREE.Object3D;
  private playerRightLeg!: THREE.Object3D;
  private playerMixer: THREE.AnimationMixer | null = null;
  private playerIdleAction: THREE.AnimationAction | null = null;
  private playerRunAction: THREE.AnimationAction | null = null;

  private scooterGroup = new THREE.Group();
  public isRidingScooter = false;

  private playerXiaobaiGroup = new THREE.Group();
  public isDrivingXiaobai = false;

  private playerCarGroup = new THREE.Group();
  public isDrivingCar = false;

  private playerTankGroup = new THREE.Group();
  public isDrivingTank = false;

  private playerWarshipGroup = new THREE.Group();
  private warshipSpawned = false;
  public isDrivingWarship = false;

  public activeVehicle: 'walk' | 'scooter' | 'xiaobai' | 'car' | 'tank' | 'warship' = 'walk';
  public currentSpeedKmh = 0;
  public currentGear = 'P';
  private carDriveSpeed = 0;
  private carSteerVisual = 0;
  private carPitchVisual = 0;
  private carWheels: THREE.Object3D[] = [];
  private supercarPaintMat: THREE.MeshPhysicalMaterial | null = null;
  private pendingCarPaintHex = 0xea580c;
  private turboMult = 1.0;

  private colliders: ColliderBox[] = [];
  private extraColliders: ColliderBox[] = [];
  private elevatedDecks: ElevatedDeckPlatform[] = [];
  private elevationSampler: (x: number, z: number) => number = () => 0;
  private waterSampler: (x: number, z: number) => boolean = () => false;
  private onImpact?: () => void;
  private velocityY = 0;
  private isGrounded = true;
  private walkPhase = 0;
  private playerYaw = Math.PI;

  private cars: TrafficCar[] = [];
  public readonly npcs: NpcWalker[] = [];

  constructor(onImpact?: () => void) {
    this.onImpact = onImpact;
    this.group.name = 'CompactMiniGta';
    this.buildPixelPlayer();
    this.buildScooter();
    this.buildPlayerXiaobai();
    this.buildPlayerCar();
    this.buildPlayerTank();
    this.buildPlayerWarship();
    this.buildLaneCars();
    this.buildCityNpcs();

    // 主角初始站在真实泉州钟楼十字路口南侧
    this.playerGroup.position.set(8, 0.16, 18);
    this.playerGroup.rotation.y = Math.PI;
    this.scooterGroup.position.set(14, 0.16, 18);
    this.group.add(
      this.playerGroup,
      this.scooterGroup,
      this.playerXiaobaiGroup,
      this.playerCarGroup,
      this.playerTankGroup,
      this.playerWarshipGroup
    );

    void this.tryLoadStylizedPlayerAndNpcs();
    void this.tryLoadExternalModel('/models/scooter.glb', this.scooterGroup, 1.45);
    void this.tryLoadExternalModel('/models/quanzhou-xiaobai.glb', this.playerXiaobaiGroup, 2.24);
    void this.tryLoadPlayerCarModel();
    void this.tryLoadPlayerTankModel();
    void this.tryLoadPlayerWarshipModel();
  }

  /**
   * 加载 Blender 5.3 圆润 3D 潮流市民精模 (/models/stylized-citizen.glb)，全面替换主角与全城 NPC 方块火柴人，
   * 同时完整绑定捏脸肤色、发色、服饰换装材质、头顶簪花围挂点与肩胯四肢摆动关节！
   */
  private async tryLoadStylizedPlayerAndNpcs() {
    try {
      const gltf = await createSharedGltfLoader().loadAsync('/models/stylized-citizen.glb');
      const proto = gltf.scene;

      // 1. 升级主角模型
      const playerModel = proto.clone(true);
      playerModel.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
          if (m.name.includes('Char_Head') || m.name.includes('Char_Arm')) {
            m.material = this.skinMat;
          } else if (m.name.includes('Char_Hair')) {
            m.material = this.hairMat;
          } else if (m.name.includes('Char_Torso')) {
            m.material = this.torsoMat;
          } else if (m.name.includes('Char_Leg')) {
            m.material = this.pantsMat;
          }
        }
        if (c.name === 'Char_ArmL') this.playerLeftArm = c;
        if (c.name === 'Char_ArmR') this.playerRightArm = c;
        if (c.name === 'Char_LegL') this.playerLeftLeg = c;
        if (c.name === 'Char_LegR') this.playerRightLeg = c;
      });

      this.hatGroup.position.set(0, 1.84, 0);
      while (this.playerGroup.children.length > 0) {
        this.playerGroup.remove(this.playerGroup.children[0]);
      }
      this.playerGroup.add(playerModel, this.hatGroup);

      // 2. 全面升级全城所有步行 NPC 为圆润 3D 市民人偶（含西街/蟳埔簪花女头顶精致簪花围！）
      const npcHairColors = [0x374151, 0x18181b, 0x4b5563, 0x1e293b, 0x27272a, 0x334155];
      const npcPantsColors = [0x1e293b, 0x312e81, 0x1f2937, 0x0f172a, 0x3730a3, 0x1e3a8a];
      const npcShirtColors = [0xf59e0b, 0xec4899, 0x10b981, 0x6366f1, 0xf43f5e, 0x0ea5e9];

      for (let i = 0; i < this.npcs.length; i++) {
        const npcRec = this.npcs[i];
        const clone = proto.clone(true);
        const sMat = new THREE.MeshStandardMaterial({ color: 0xf6cba3, roughness: 0.65 });
        const hMat = new THREE.MeshStandardMaterial({ color: npcHairColors[i % npcHairColors.length], roughness: 0.72 });
        const tMat = new THREE.MeshStandardMaterial({ color: npcShirtColors[i % npcShirtColors.length], roughness: 0.65 });
        const pMat = new THREE.MeshStandardMaterial({ color: npcPantsColors[i % npcPantsColors.length], roughness: 0.78 });

        clone.traverse((c) => {
          const m = c as THREE.Mesh;
          if (m.isMesh) {
            m.castShadow = true;
            if (m.name.includes('Char_Head') || m.name.includes('Char_Arm')) m.material = sMat;
            else if (m.name.includes('Char_Hair')) m.material = hMat;
            else if (m.name.includes('Char_Torso')) m.material = tMat;
            else if (m.name.includes('Char_Leg')) m.material = pMat;
          }
          if (c.name === 'Char_LegL') npcRec.leftLeg = c;
          if (c.name === 'Char_LegR') npcRec.rightLeg = c;
          if (c.name === 'Char_ArmL') npcRec.leftArm = c;
          if (c.name === 'Char_ArmR') npcRec.rightArm = c;
        });

        // 为「簪花小妹」与「蟳埔簪花阿婆」戴上圆润立体蟳埔簪花围花环
        if (npcRec.name.includes('簪花')) {
          const crown = this.createZanhuaCrownGroup();
          crown.position.set(0, 1.84, 0);
          clone.add(crown);
        }

        while (npcRec.group.children.length > 0) {
          npcRec.group.remove(npcRec.group.children[0]);
        }
        npcRec.group.add(clone);
      }
    } catch {
      // 回退至内置模型
    }
  }

  private createZanhuaCrownGroup(): THREE.Group {
    const crown = new THREE.Group();
    const flowerColors = [0xf43f5e, 0xfbbf24, 0xf472b6, 0xfb7185, 0xc084fc, 0xfef08a];
    const centerMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.4 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const col = flowerColors[i % flowerColors.length];
      const petal = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 10, 8),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.22, roughness: 0.5 })
      );
      petal.scale.set(1.1, 0.72, 1.1);
      petal.position.set(Math.cos(a) * 0.225, 0.02 + (i % 2) * 0.018, Math.sin(a) * 0.235);
      const bud = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), centerMat);
      bud.position.set(Math.cos(a) * 0.235, 0.048 + (i % 2) * 0.018, Math.sin(a) * 0.245);
      crown.add(petal, bud);
    }
    return crown;
  }

  private async tryLoadExternalModel(url: string, targetGroup: THREE.Group, targetHeight: number) {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || ct.includes('text/html')) return;
      const gltf = await createSharedGltfLoader().loadAsync(url);
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);
      if (size.y > 0.01) {
        model.scale.setScalar(targetHeight / size.y);
      }
      const scaledBox = new THREE.Box3().setFromObject(model);
      model.position.y -= scaledBox.min.y;
      while (targetGroup.children.length > 0) {
        targetGroup.remove(targetGroup.children[0]);
      }
      targetGroup.add(model);
    } catch {
      // 未放置外部模型时保留内置模型
    }
  }

  setColliders(colliders: ColliderBox[]) {
    this.colliders = colliders;
  }

  setExtraColliders(colliders: ColliderBox[]) {
    this.extraColliders = colliders;
  }

  setElevatedDecks(decks: ElevatedDeckPlatform[]) {
    this.elevatedDecks = decks;
  }

  setElevationSampler(fn: (x: number, z: number) => number) {
    this.elevationSampler = fn;
  }

  setWaterSampler(fn: (x: number, z: number) => boolean) {
    this.waterSampler = fn;
  }

  private buildPixelPlayer() {
    this.skinMat = new THREE.MeshStandardMaterial({ color: 0xf7cfa8, roughness: 0.7 });
    this.hairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    this.torsoMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 });
    this.pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.8 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.56), this.skinMat);
    head.position.y = 1.85;
    head.castShadow = true;
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.22, 0.6), this.hairMat);
    hair.position.set(0, 2.1, 0);
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.05), eyeMat);
    eyeL.position.set(-0.12, 1.87, 0.28);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.05), eyeMat);
    eyeR.position.set(0.12, 1.87, 0.28);

    // 头饰挂点
    this.hatGroup.position.set(0, 2.18, 0);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.34), this.torsoMat);
    torso.position.y = 1.2;
    torso.castShadow = true;

    const armGeo = new THREE.BoxGeometry(0.2, 0.68, 0.22);
    armGeo.translate(0, -0.3, 0);
    this.playerLeftArm = new THREE.Mesh(armGeo, this.skinMat);
    this.playerLeftArm.position.set(-0.42, 1.5, 0);
    this.playerRightArm = new THREE.Mesh(armGeo, this.skinMat);
    this.playerRightArm.position.set(0.42, 1.5, 0);

    const legGeo = new THREE.BoxGeometry(0.24, 0.76, 0.26);
    legGeo.translate(0, -0.38, 0);
    this.playerLeftLeg = new THREE.Mesh(legGeo, this.pantsMat);
    this.playerLeftLeg.position.set(-0.15, 0.8, 0);
    this.playerRightLeg = new THREE.Mesh(legGeo, this.pantsMat);
    this.playerRightLeg.position.set(0.15, 0.8, 0);

    this.playerGroup.add(
      head,
      hair,
      eyeL,
      eyeR,
      this.hatGroup,
      torso,
      this.playerLeftArm,
      this.playerRightArm,
      this.playerLeftLeg,
      this.playerRightLeg
    );
  }

  applyProfileAppearance(
    skinColor: number,
    hairColor: number,
    shirtColor: number,
    pantsColor: number,
    hat: HatItem['id']
  ) {
    this.skinMat.color.setHex(skinColor);
    this.hairMat.color.setHex(hairColor);
    this.applyAppearance(shirtColor, pantsColor, hat);
  }

  /**
   * 实时换装：服装颜色 + 头饰（含泉州特色蟳埔簪花围）
   */
  applyAppearance(shirtColor: number, pantsColor: number, hat: HatItem['id']) {
    this.torsoMat.color.setHex(shirtColor);
    this.pantsMat.color.setHex(pantsColor);

    while (this.hatGroup.children.length > 0) {
      this.hatGroup.remove(this.hatGroup.children[0]);
    }

    if (hat === 'zanhua') {
      // 蟳埔簪花围：圆润双层立体花瓣与花蕊花环
      this.hatGroup.add(this.createZanhuaCrownGroup());
    } else if (hat === 'helmet') {
      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(0.255, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.15 })
      );
      helmet.position.y = -0.06;
      this.hatGroup.add(helmet);
    } else if (hat === 'straw') {
      const brim = new THREE.Mesh(
        new THREE.ConeGeometry(0.48, 0.22, 20),
        new THREE.MeshStandardMaterial({ color: 0xd6b370, roughness: 0.82 })
      );
      brim.position.y = 0.08;
      this.hatGroup.add(brim);
    }
  }

  private buildScooter() {
    this.scooterGroup.position.set(16, 0.16, -8);
    this.scooterGroup.rotation.y = -Math.PI / 2;

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.4, metalness: 0.3 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff3b0,
      emissiveIntensity: 2.0,
    });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 1.8), bodyMat);
    chassis.position.y = 0.52;
    const frontColumn = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.9, 0.24), bodyMat);
    frontColumn.position.set(0, 0.96, 0.68);
    const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.08, 0.1), darkMat);
    handlebar.position.set(0, 1.38, 0.68);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.12), lampMat);
    lamp.position.set(0, 1.2, 0.84);

    const wheelF = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 12), darkMat);
    wheelF.rotation.z = Math.PI / 2;
    wheelF.position.set(0, 0.26, 0.65);
    const wheelB = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 12), darkMat);
    wheelB.rotation.z = Math.PI / 2;
    wheelB.position.set(0, 0.26, -0.65);

    this.scooterGroup.add(chassis, frontColumn, handlebar, lamp, wheelF, wheelB);
  }

  private buildLaneCars() {
    const headLampMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff8d6,
      emissiveIntensity: 2.2,
    });
    const tailLampMat = new THREE.MeshStandardMaterial({
      color: 0xff2222,
      emissive: 0xff1e1e,
      emissiveIntensity: 2.0,
    });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827 });

    const makeCar = (color: number) => {
      const car = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 0.65, 4.1),
        new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.35 })
      );
      body.position.y = 0.65;
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(1.62, 0.56, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.5 })
      );
      cabin.position.set(0, 1.22, -0.15);

      for (const sx of [-0.62, 0.62]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.1), headLampMat);
        hl.position.set(sx, 0.66, 2.08);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.1), tailLampMat);
        tl.position.set(sx, 0.66, -2.08);
        car.add(hl, tl);
      }
      for (const wz of [-1.25, 1.25]) {
        for (const wx of [-0.88, 0.88]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 10), wheelMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.34, wz);
          car.add(w);
        }
      }
      car.add(body, cabin);
      return car;
    };

    const ewConfigs: { color: number; dir: 1 | -1; z: number; x: number; min: number; max: number }[] = [
      // 钟楼东街双向车流（避开钟楼圆岛 R=4.2m 与西街步行骑楼区）
      { color: 0xef4444, dir: 1, z: 3.6, x: 28, min: 16, max: 155 },
      { color: 0xf8fafc, dir: 1, z: 3.6, x: 92, min: 16, max: 155 },
      { color: 0x3b82f6, dir: -1, z: -3.6, x: 125, min: 16, max: 155 },
      { color: 0xf59e0b, dir: -1, z: -3.6, x: 58, min: 16, max: 155 },
      // 涂门街（千年清净寺—通淮关岳庙）双向车流
      { color: 0x10b981, dir: 1, z: 527.6, x: 310, min: 242, max: 622 },
      { color: 0xa855f7, dir: -1, z: 520.4, x: 540, min: 242, max: 622 },
    ];
    for (const c of ewConfigs) {
      const m = makeCar(c.color);
      m.position.set(c.x, 0, c.z);
      m.rotation.y = c.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      this.group.add(m);
      this.cars.push({ group: m, axis: 'x', dir: c.dir, speed: 12.5, currentSpeed: 12.5, minPos: c.min, maxPos: c.max });
    }

    // 异步替换为 Blender 曲面流线轿跑模型 /models/traffic-sedan.glb
    void createSharedGltfLoader().loadAsync('/models/traffic-sedan.glb').then((gltf) => {
      for (let i = 0; i < this.cars.length; i++) {
        const clone = gltf.scene.clone(true);
        const col = ewConfigs[i].color;
        clone.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = true;
            if (mesh.name.includes('Car_Paint')) {
              mesh.material = new THREE.MeshPhysicalMaterial({
                color: col,
                metalness: 0.46,
                roughness: 0.14,
                clearcoat: 1.0,
                clearcoatRoughness: 0.06,
              });
            }
          }
        });
        const holder = this.cars[i].group;
        while (holder.children.length > 0) holder.remove(holder.children[0]);
        holder.add(clone);
      }
    }).catch(() => {});

    // 在宝洲街万达广场前主干道加入 1 辆巡逻主战坦克 (/models/tank.glb)
    void createSharedGltfLoader().loadAsync('/models/tank.glb').then((gltf) => {
      const tank = gltf.scene;
      tank.position.set(1435, 2.2, 1556);
      tank.rotation.y = Math.PI / 2;
      tank.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) c.castShadow = true;
      });
      this.group.add(tank);
      this.cars.push({ group: tank, axis: 'x', dir: 1, speed: 6.5, currentSpeed: 6.5, minPos: 1395, maxPos: 1565 });
    }).catch(() => {});
  }

  private buildCityNpcs() {
    const configs = [
      {
        name: '西街阿嬷',
        dialog: '“后生仔慢点走哦，西街老铺的面线糊加醋肉才正宗！”',
        x: -435,
        z: -113,
        axis: 'x' as const,
        min: -482,
        max: -378,
        color: 0xf59e0b,
      },
      {
        name: '簪花小妹',
        dialog: '“在西街抬头就能拍到东西双塔！按 C 打开衣柜就能戴簪花围啦~”',
        x: -395,
        z: -122,
        axis: 'x' as const,
        min: -458,
        max: -362,
        color: 0xec4899,
      },
      {
        name: '老泉州伯',
        dialog: '“涂门街一边是千年清净寺，一边是香火最旺的关岳庙！”',
        x: 495,
        z: 513,
        axis: 'x' as const,
        min: 445,
        max: 545,
        color: 0x10b981,
      },
      {
        name: '游客小陈',
        dialog: '“1934年的泉州钟楼真是古城地标，往西走就是热闹的西街骑楼！”',
        x: 36,
        z: 9.2,
        axis: 'x' as const,
        min: 18,
        max: 96,
        color: 0x6366f1,
      },
      {
        name: '蟳埔簪花阿婆',
        dialog: '“来蟳埔看千年蚝壳厝，吃碗刚上岸的鲜蚝面线糊再出海吹风咯！”',
        x: 7322,
        z: 2196,
        axis: 'x' as const,
        min: 7304,
        max: 7348,
        color: 0xf43f5e,
      },
      {
        name: '清源山茶客老林',
        dialog: '“老君岩道法自然，站在这半山石埕可以俯瞰整座刺桐古城！”',
        x: 614,
        z: -1750,
        axis: 'x' as const,
        min: 598,
        max: 634,
        color: 0x0ea5e9,
      },
    ];
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf7cfa8 });

    for (const c of configs) {
      const npc = new THREE.Group();
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.52), skinMat);
      head.position.y = 1.8;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.7, 0.32),
        new THREE.MeshStandardMaterial({ color: c.color })
      );
      body.position.y = 1.15;
      const legGeo = new THREE.BoxGeometry(0.22, 0.74, 0.22);
      legGeo.translate(0, -0.37, 0);
      const legMat = new THREE.MeshStandardMaterial({ color: 0x334155 });
      const leftLeg = new THREE.Mesh(legGeo, legMat);
      leftLeg.position.set(-0.14, 0.78, 0);
      const rightLeg = new THREE.Mesh(legGeo, legMat);
      rightLeg.position.set(0.14, 0.78, 0);

      npc.add(head, body, leftLeg, rightLeg);
      npc.position.set(c.x, 0.2, c.z);
      npc.rotation.y = Math.PI / 2;
      this.group.add(npc);
      this.npcs.push({
        group: npc,
        name: c.name,
        dialog: c.dialog,
        leftLeg,
        rightLeg,
        axis: c.axis,
        dir: 1,
        speed: 1.8,
        minPos: c.min,
        maxPos: c.max,
      });
    }
  }

  private buildPlayerXiaobai() {
    this.playerXiaobaiGroup.visible = false;
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.15 });
    const blueStripMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.4, emissive: 0x0284c7, emissiveIntensity: 0.25 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.7 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.8 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.35, 3.6), whiteMat);
    body.position.y = 0.95;
    body.castShadow = true;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.24, 3.62), blueStripMat);
    strip.position.y = 0.72;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.22, 3.4), whiteMat);
    roof.position.y = 2.05;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.65, 3.1), glassMat);
    cabin.position.y = 1.68;
    for (const [wx, wz] of [[-0.85, 1.1], [0.85, 1.1], [-0.85, -1.1], [0.85, -1.1]]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.32, wz);
      this.playerXiaobaiGroup.add(wheel);
    }
    for (const lx of [-0.55, 0.55]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.1), lightMat);
      lamp.position.set(lx, 0.65, 1.82);
      this.playerXiaobaiGroup.add(lamp);
    }
    this.playerXiaobaiGroup.add(body, strip, roof, cabin);
  }

  public setCarPaintColor(hex: number) {
    this.pendingCarPaintHex = hex;
    if (this.supercarPaintMat) {
      this.supercarPaintMat.color.setHex(hex);
    }
  }

  public setTurboMultiplier(mult: number) {
    this.turboMult = mult;
  }

  public setYaw(yaw: number) {
    this.playerYaw = yaw;
    this.carDriveSpeed = 0;
    this.currentSpeedKmh = 0;
    this.currentGear = this.isDrivingCar ? 'D1' : 'P';
    this.playerGroup.rotation.y = yaw;
    if (this.isDrivingCar) this.playerCarGroup.rotation.set(0, yaw, 0);
    if (this.isDrivingXiaobai) this.playerXiaobaiGroup.rotation.y = yaw;
    if (this.isDrivingTank) this.playerTankGroup.rotation.y = yaw;
    if (this.isRidingScooter) this.scooterGroup.rotation.y = yaw;
  }

  private buildPlayerCar() {
    this.playerCarGroup.visible = false;
    // 参考视频同款亮橙色汽车级清漆材质 (clearcoat 镜面反光)
    const orangePaint = new THREE.MeshPhysicalMaterial({
      color: 0xea580c,
      metalness: 0.42,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.7,
    });
    const carbonBlack = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.35,
      metalness: 0.5,
    });
    const darkGlass = new THREE.MeshPhysicalMaterial({
      color: 0x090d16,
      roughness: 0.08,
      metalness: 0.85,
      clearcoat: 1.0,
    });
    const tailRed = new THREE.MeshStandardMaterial({
      color: 0xff1e38,
      emissive: 0xff1e38,
      emissiveIntensity: 3.0,
    });
    const headWhite = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff7ed,
      emissiveIntensity: 2.8,
    });
    const rimMetal = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.88, roughness: 0.2 });

    // 主宽体低趴底盘 (+Z 为车头, -Z 为车尾)
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.44, 4.46), orangePaint);
    lowerHull.position.y = 0.44;
    lowerHull.castShadow = true;

    // 两侧宽体肩线翼子板
    for (const sx of [-0.94, 0.94]) {
      const fender = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.38, 4.28), orangePaint);
      fender.position.set(sx, 0.54, 0);
      fender.castShadow = true;
      this.playerCarGroup.add(fender);
    }

    // 流线锥台溜背座舱（上窄下宽，告别生硬方盒子车顶）+ 橙色流线顶盖
    const cabinGeo = new THREE.CylinderGeometry(0.92, 1.24, 0.46, 4);
    cabinGeo.rotateY(Math.PI / 4);
    cabinGeo.scale(1.0, 1.0, 1.38);
    const cabin = new THREE.Mesh(cabinGeo, darkGlass);
    cabin.position.set(0, 0.85, 0.12);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.06, 1.18), orangePaint);
    roof.position.set(0, 1.09, 0.16);

    // 后背黑色横条百叶引擎盖（复刻视频超跑背部黑色格栅！）
    for (let i = 0; i < 5; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.05, 0.16), carbonBlack);
      slat.position.set(0, 0.98 - i * 0.055, -0.72 - i * 0.22);
      slat.rotation.x = 0.18;
      this.playerCarGroup.add(slat);
    }

    // 车尾碳纤维下扩散器 + 车尾黑色饰板
    const rearPanel = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.34, 0.12), carbonBlack);
    rearPanel.position.set(0, 0.56, -2.21);
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.18, 0.22), carbonBlack);
    diffuser.position.set(0, 0.27, -2.18);

    // 锋利回旋镖式左右高亮红尾灯 + 贯穿细灯条
    const centerBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.045, 0.06), tailRed);
    centerBar.position.set(0, 0.67, -2.25);
    for (const sx of [-0.66, 0.66]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.08), tailRed);
      tl.position.set(sx, 0.66, -2.25);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.09, 0.12), headWhite);
      hl.position.set(sx * 1.1, 0.54, 2.22);
      // 外后视镜
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.14), orangePaint);
      mirror.position.set(sx * 1.56, 0.84, 0.65);
      this.playerCarGroup.add(tl, hl, mirror);
    }

    // 泉州蓝牌「闽C·QZ888」
    const plateCanvas = document.createElement('canvas');
    plateCanvas.width = 256;
    plateCanvas.height = 80;
    const pCtx = plateCanvas.getContext('2d')!;
    pCtx.fillStyle = '#1d4ed8';
    pCtx.fillRect(0, 0, 256, 80);
    pCtx.strokeStyle = '#ffffff';
    pCtx.lineWidth = 4;
    pCtx.strokeRect(4, 4, 248, 72);
    pCtx.fillStyle = '#ffffff';
    pCtx.font = 'bold 42px "Microsoft YaHei", sans-serif';
    pCtx.textAlign = 'center';
    pCtx.fillText('闽C·QZ888', 128, 55);
    const plateTex = new THREE.CanvasTexture(plateCanvas);
    plateTex.colorSpace = THREE.SRGBColorSpace;
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35 });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.16), plateMat);
    plate.rotation.y = Math.PI;
    plate.position.set(0, 0.44, -2.275);

    // 运动轮毂与宽胎 + 双边四出排气管
    for (const [wx, wz] of [[-0.98, 1.36], [0.98, 1.36], [-0.98, -1.36], [0.98, -1.36]]) {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.28, 16), carbonBlack);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(wx, 0.34, wz);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.29, 12), rimMetal);
      rim.rotation.z = Math.PI / 2;
      rim.position.set(wx, 0.34, wz);
      this.playerCarGroup.add(tire, rim);
    }
    for (const ex of [-0.52, -0.38, 0.38, 0.52]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 10), rimMetal);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(ex, 0.27, -2.26);
      this.playerCarGroup.add(pipe);
    }

    this.playerCarGroup.add(lowerHull, cabin, roof, rearPanel, diffuser, centerBar, plate);
  }

  private async tryLoadPlayerCarModel() {
    try {
      const res = await fetch('/models/supercar.glb', { method: 'HEAD' });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || ct.includes('text/html')) return;
      const gltf = await createSharedGltfLoader().loadAsync('/models/supercar.glb');
      const car = gltf.scene;
      this.carWheels = [];

      const orangeClearcoat = new THREE.MeshPhysicalMaterial({
        color: this.pendingCarPaintHex,
        metalness: 0.45,
        roughness: 0.11,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.95,
      });
      this.supercarPaintMat = orangeClearcoat;
      const cabinDarkGlass = new THREE.MeshPhysicalMaterial({
        color: 0x060a12,
        metalness: 0.85,
        roughness: 0.04,
        clearcoat: 1.0,
        envMapIntensity: 2.1,
      });

      car.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
          if (m.name.includes('Supercar_Body') || m.name.includes('Supercar_RoofAndMirrors')) {
            m.material = orangeClearcoat;
          } else if (m.name.includes('Supercar_GlassCabin')) {
            m.material = cabinDarkGlass;
          } else if (m.name.startsWith('Wheel_')) {
            this.carWheels.push(m);
          }
        }
      });

      // 叠加高清矢量中文字体「闽C·QZ888」车尾蓝牌
      const plateCanvas = document.createElement('canvas');
      plateCanvas.width = 256;
      plateCanvas.height = 80;
      const pCtx = plateCanvas.getContext('2d')!;
      pCtx.fillStyle = '#1d4ed8';
      pCtx.fillRect(0, 0, 256, 80);
      pCtx.strokeStyle = '#ffffff';
      pCtx.lineWidth = 5;
      pCtx.strokeRect(4, 4, 248, 72);
      pCtx.fillStyle = '#ffffff';
      pCtx.font = 'bold 42px "Microsoft YaHei", sans-serif';
      pCtx.textAlign = 'center';
      pCtx.fillText('闽C·QZ888', 128, 55);
      const plateTex = new THREE.CanvasTexture(plateCanvas);
      plateTex.colorSpace = THREE.SRGBColorSpace;
      const plateMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.49, 0.155),
        new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.3 })
      );
      plateMesh.rotation.y = Math.PI;
      plateMesh.position.set(0, 0.41, -2.275);
      car.add(plateMesh);

      while (this.playerCarGroup.children.length > 0) {
        this.playerCarGroup.remove(this.playerCarGroup.children[0]);
      }
      this.playerCarGroup.add(car);
    } catch {
      // 保留内置清漆超跑兜底
    }
  }

  private buildPlayerTank() {
    this.playerTankGroup.visible = false;
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3f4d36, roughness: 0.7, metalness: 0.3 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.85, 3.8), bodyMat);
    hull.position.y = 0.65;
    hull.castShadow = true;
    const turret = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.6, 1.7), bodyMat);
    turret.position.set(0, 1.35, -0.15);
    turret.castShadow = true;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.3, 10), darkMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 1.38, 1.5);
    barrel.castShadow = true;
    this.playerTankGroup.add(hull, turret, barrel);
  }

  private async tryLoadPlayerTankModel() {
    try {
      const gltf = await createSharedGltfLoader().loadAsync('/models/tank.glb');
      const tank = gltf.scene;
      tank.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) c.castShadow = true;
      });
      while (this.playerTankGroup.children.length > 0) {
        this.playerTankGroup.remove(this.playerTankGroup.children[0]);
      }
      this.playerTankGroup.add(tank);
    } catch {
      // 保留简易占位坦克模型
    }
  }

  private buildPlayerWarship() {
    this.playerWarshipGroup.visible = false;
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6, metalness: 0.35 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(52, 4.5, 11), hullMat);
    hull.position.y = 2.2;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(14, 7, 8), deckMat);
    bridge.position.set(2, 7.5, 0);
    this.playerWarshipGroup.add(hull, bridge);
  }

  private async tryLoadPlayerWarshipModel() {
    try {
      const gltf = await createSharedGltfLoader().loadAsync('/models/warship.glb');
      const ship = gltf.scene;
      ship.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) c.castShadow = true;
      });
      while (this.playerWarshipGroup.children.length > 0) {
        this.playerWarshipGroup.remove(this.playerWarshipGroup.children[0]);
      }
      this.playerWarshipGroup.add(ship);
    } catch {
      // 保留简易占位军舰
    }
  }

  /**
   * 统一载具召唤入口（支持：小电驴 / 泉州小白观光车 / 城市跑车 / 主战坦克 / 现代军舰 / 下车步行）
   */
  summonVehicle(kind: 'walk' | 'scooter' | 'xiaobai' | 'car' | 'tank' | 'warship'): 'walk' | 'scooter' | 'xiaobai' | 'car' | 'tank' | 'warship' {
    if (kind === 'walk' || this.activeVehicle === kind) {
      this.exitCurrentVehicle();
      return 'walk';
    }
    if (this.activeVehicle !== 'walk') {
      this.exitCurrentVehicle();
    }
    if (kind === 'warship') {
      this.summonAndDriveWarship();
      this.activeVehicle = 'warship';
      return 'warship';
    }
    if (kind === 'tank') {
      this.summonAndDriveTank();
      this.activeVehicle = 'tank';
      return 'tank';
    }
    const floorY = this.getFloorHeight(this.playerGroup.position.x, this.playerGroup.position.z);
    if (kind === 'scooter') {
      this.isRidingScooter = true;
      this.scooterGroup.position.set(this.playerGroup.position.x, floorY, this.playerGroup.position.z);
      this.scooterGroup.rotation.y = this.playerYaw;
      this.activeVehicle = 'scooter';
      return 'scooter';
    }
    if (kind === 'xiaobai') {
      this.isDrivingXiaobai = true;
      this.playerXiaobaiGroup.position.set(this.playerGroup.position.x, floorY, this.playerGroup.position.z);
      this.playerXiaobaiGroup.rotation.y = this.playerYaw;
      this.playerXiaobaiGroup.visible = true;
      this.playerGroup.visible = false;
      this.activeVehicle = 'xiaobai';
      return 'xiaobai';
    }
    this.isDrivingCar = true;
    this.playerCarGroup.position.set(this.playerGroup.position.x, floorY, this.playerGroup.position.z);
    this.playerCarGroup.rotation.y = this.playerYaw;
    this.playerCarGroup.visible = true;
    this.playerGroup.visible = false;
    this.activeVehicle = 'car';
    return 'car';
  }

  private exitCurrentVehicle() {
    if (this.isDrivingWarship) {
      this.isDrivingWarship = false;
      this.playerGroup.visible = true;
      const landY = this.getFloorHeight(3110, 2100);
      this.playerGroup.position.set(3110, landY, 2100);
      this.velocityY = 0;
      this.isGrounded = true;
    } else if (this.isDrivingTank) {
      this.isDrivingTank = false;
      this.playerGroup.visible = true;
      this.playerGroup.position.x += 2.2;
    } else if (this.isDrivingXiaobai) {
      this.isDrivingXiaobai = false;
      this.playerGroup.visible = true;
      this.playerGroup.position.x += 1.6;
    } else if (this.isDrivingCar) {
      this.isDrivingCar = false;
      this.playerGroup.visible = true;
      this.playerGroup.position.x += 1.8;
    } else if (this.isRidingScooter) {
      this.isRidingScooter = false;
      this.playerGroup.position.x += 1.0;
    }
    this.activeVehicle = 'walk';
    this.carDriveSpeed = 0;
    this.currentSpeedKmh = 0;
    this.currentGear = 'P';
  }

  /**
   * 一键开军舰：将玩家切换至晋江水面并驾驶驱逐舰（再点则回到晋江大桥）
   */
  summonAndDriveWarship(): boolean {
    if (this.isDrivingWarship) {
      return this.toggleVehicle();
    }
    if (this.isDrivingTank) {
      this.isDrivingTank = false;
      this.playerTankGroup.position.set(
        this.playerGroup.position.x,
        this.getFloorHeight(this.playerGroup.position.x, this.playerGroup.position.z),
        this.playerGroup.position.z
      );
      this.playerTankGroup.rotation.y = this.playerYaw;
    }
    if (this.isRidingScooter) {
      this.isRidingScooter = false;
      this.scooterGroup.position.copy(this.playerGroup.position);
      this.scooterGroup.rotation.y = this.playerYaw;
    }

    if (!this.warshipSpawned) {
      this.playerWarshipGroup.position.set(3620, 0.12, 2320);
      this.playerYaw = Math.PI / 2;
      this.playerWarshipGroup.rotation.y = this.playerYaw - Math.PI / 2;
      this.warshipSpawned = true;
    } else {
      this.playerYaw = this.playerWarshipGroup.rotation.y + Math.PI / 2;
    }

    this.playerWarshipGroup.visible = true;
    this.isDrivingWarship = true;
    this.playerGroup.visible = false;
    this.playerGroup.position.set(
      this.playerWarshipGroup.position.x,
      4.0,
      this.playerWarshipGroup.position.z
    );
    return true;
  }

  /**
   * 一键召唤坦克到玩家当前位置并直接上车驾驶（若已在驾驶则下车）
   */
  summonAndDriveTank(): boolean {
    if (this.isDrivingWarship) {
      this.toggleVehicle();
    }
    if (this.isDrivingTank) {
      return this.toggleVehicle();
    }
    if (this.isRidingScooter) {
      this.isRidingScooter = false;
      this.scooterGroup.position.copy(this.playerGroup.position);
      this.scooterGroup.rotation.y = this.playerYaw;
    }
    const floorY = this.getFloorHeight(
      this.playerGroup.position.x,
      this.playerGroup.position.z
    );
    this.playerTankGroup.position.set(
      this.playerGroup.position.x,
      floorY,
      this.playerGroup.position.z
    );
    this.playerTankGroup.rotation.y = this.playerYaw;
    this.playerTankGroup.visible = true;
    this.isDrivingTank = true;
    this.playerGroup.visible = false;
    return true;
  }

  toggleVehicle(): boolean {
    if (this.activeVehicle !== 'walk') {
      this.exitCurrentVehicle();
      return false;
    }
    if (this.playerTankGroup.visible) {
      const tankDist = this.playerGroup.position.distanceTo(this.playerTankGroup.position);
      if (tankDist < 5.5) {
        this.isDrivingTank = true;
        this.activeVehicle = 'tank';
        this.playerGroup.visible = false;
        this.playerGroup.position.copy(this.playerTankGroup.position);
        this.playerYaw = this.playerTankGroup.rotation.y;
        return true;
      }
    }
    if (this.playerXiaobaiGroup.visible && this.playerGroup.position.distanceTo(this.playerXiaobaiGroup.position) < 5) {
      this.isDrivingXiaobai = true;
      this.activeVehicle = 'xiaobai';
      this.playerGroup.visible = false;
      this.playerGroup.position.copy(this.playerXiaobaiGroup.position);
      this.playerYaw = this.playerXiaobaiGroup.rotation.y;
      return true;
    }
    if (this.playerCarGroup.visible && this.playerGroup.position.distanceTo(this.playerCarGroup.position) < 5) {
      this.isDrivingCar = true;
      this.activeVehicle = 'car';
      this.playerGroup.visible = false;
      this.playerGroup.position.copy(this.playerCarGroup.position);
      this.playerYaw = this.playerCarGroup.rotation.y;
      return true;
    }
    const dist = this.playerGroup.position.distanceTo(this.scooterGroup.position);
    if (dist < 4.5) {
      this.isRidingScooter = true;
      this.activeVehicle = 'scooter';
      return true;
    }
    return false;
  }

  toggleScooter(): boolean {
    return this.toggleVehicle();
  }

  /**
   * 精确地面高度计算（支持 86m/52m 高空豪宅露台、泉州湾跨海大桥、晋江大桥、洛阳古桥、蟳埔海港木栈桥、跨江高架及 14×10km DEM 海拔）
   */
  public getFloorHeight(x: number, z: number): number {
    // 1. 高空海景豪宅悬挑露台检测
    const curY = this.playerGroup.position.y;
    for (const dk of this.elevatedDecks) {
      if (
        curY >= dk.surfaceY - 3.5 &&
        x >= dk.minX - 0.8 &&
        x <= dk.maxX + 0.8 &&
        z >= dk.minZ - 0.8 &&
        z <= dk.maxZ + 0.8
      ) {
        return dk.surfaceY;
      }
    }

    // 2. 泉州湾跨海大桥（挂载中心 x=6315, z=2590：西侧 6155..6215 引桥缓坡，6215..6475 为 9.58m 跨海主桥面）
    if (x > 6155 && x <= 6475 && Math.abs(z - 2590) <= 11.2) {
      if (x < 6215) {
        const t = (x - 6155) / 60.0;
        return 1.22 + t * (9.58 - 1.22);
      }
      return 9.58;
    }

    // 3. 泉州晋江大桥（挂载于 x=3110, y=0.3, z=2198, rotY=0：北引桥 2198..2224，主桥面 2224..2424 高 6.82m，南引桥 2424..2458）
    if (Math.abs(x - 3110) <= 7.8 && z >= 2198 && z <= 2458) {
      const northLand = Math.max(1.82, this.elevationSampler(3110, 2196) + 0.22);
      const southLand = Math.max(1.82, this.elevationSampler(3110, 2460) + 0.22);
      if (z < 2224) {
        const t = (z - 2198) / 26.0;
        return northLand + t * (6.82 - northLand);
      }
      if (z <= 2424) {
        return 6.82;
      }
      const t = (2458 - z) / 34.0;
      return southLand + t * (6.82 - southLand);
    }

    // 4. 北宋洛阳古桥（挂载于 x=8814, y=0, z=-4275, rotY=0：北石阶 -4355..-4335，宋石桥面 -4335..-4215 高 3.68m，南石阶 -4215..-4195）
    if (Math.abs(x - 8814) <= 3.6 && z >= -4355 && z <= -4195) {
      if (z < -4335) {
        const t = (z + 4355) / 20.0;
        return 1.54 + t * (3.68 - 1.54);
      }
      if (z <= -4215) {
        return 3.68;
      }
      const t = (-4195 - z) / 20.0;
      return 1.54 + t * (3.68 - 1.54);
    }

    // 5. 蟳埔渔港观海木栈桥、清源山老君岩水平石埕拜台与东海摩天轮滨海花岗岩广场顶面精确托举（消除 DEM 网格边缘双线性插值斜率）
    if (Math.abs(x - 7330) <= 4.3 && z >= 2325 && z <= 2416) {
      return 1.72;
    }
    if (Math.abs(x - 618) <= 29.2 && Math.abs(z + 1765) <= 29.2) {
      return this.elevationSampler(618, -1765) + 0.22;
    }
    if (Math.abs(x - 6088) <= 74 && Math.abs(z - 2665) <= 58.5) {
      return Math.max(1.0, this.elevationSampler(6088, 2665)) + 0.21;
    }

    const base = this.elevationSampler(x, z);
    if (x >= 5235 && x <= 6155 && Math.abs(z - 2590) <= 16.5) {
      return base + 0.22;
    }

    // 6. 全城 OSM 跨江大桥（刺桐大桥/田安大桥/泉州大桥/笋江桥）托举与水面防坠底保护
    if (this.waterSampler(x, z) || base < -0.25) {
      if (curY >= 3.2) {
        return 5.96;
      }
      return 0.22;
    }
    return base + 0.16;
  }

  private resolveCollisions(nx: number, nz: number): [number, number] {
      const r = this.isDrivingTank ? 1.45 : (this.isDrivingCar || this.isDrivingXiaobai) ? 1.15 : this.isRidingScooter ? 0.68 : 0.44;
    let x = nx;
    let z = nz;
    let collided = false;

    for (const boxList of [this.colliders, this.extraColliders]) {
      for (const box of boxList) {
        const closestX = Math.max(box.minX, Math.min(x, box.maxX));
        const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
        const dx = x - closestX;
        const dz = z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < r * r) {
          collided = true;
          const dist = Math.sqrt(distSq) || 0.001;
          const push = r - dist;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        }
      }
    }

    if (collided) {
      this.onImpact?.();
    }

    // 若玩家正处于高空海景豪宅露台，钢化玻璃护栏自动提供安全边界防止坠落
    const curY = this.playerGroup.position.y;
    for (const dk of this.elevatedDecks) {
      if (curY >= dk.surfaceY - 2.0 && Math.abs(x - (dk.minX + dk.maxX) * 0.5) < 25 && Math.abs(z - (dk.minZ + dk.maxZ) * 0.5) < 25) {
        x = THREE.MathUtils.clamp(x, dk.minX, dk.maxX);
        z = THREE.MathUtils.clamp(z, dk.minZ, dk.maxZ);
        break;
      }
    }

    return [THREE.MathUtils.clamp(x, -3480, 10480), THREE.MathUtils.clamp(z, -4480, 5480)];
  }

  update(
    dt: number,
    keys: Set<string>,
    cameraYaw: number,
    thirdPersonActive: boolean,
    signalSystem?: TrafficSignalSystem
  ) {
    if (thirdPersonActive) {
      let moveX = 0;
      let moveZ = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;

      const isMoving = moveX !== 0 || moveZ !== 0;

      if (this.isDrivingWarship) {
        if (isMoving) {
          const inputAngle = Math.atan2(moveX, moveZ);
          this.playerYaw = cameraYaw + inputAngle;
          const shipSpeed = 38;
          const candX = THREE.MathUtils.clamp(
            this.playerWarshipGroup.position.x + Math.sin(this.playerYaw) * shipSpeed * dt,
            -3200,
            9800
          );
          const candZ = THREE.MathUtils.clamp(
            this.playerWarshipGroup.position.z + Math.cos(this.playerYaw) * shipSpeed * dt,
            -3800,
            4200
          );
          // 仅允许驱逐舰在晋江/泉州湾真实深水航道内航行，防止冲上陆地穿模
          if (this.waterSampler(candX, candZ) || this.elevationSampler(candX, candZ) < 0.0) {
            this.playerWarshipGroup.position.set(candX, 0.12, candZ);
          }
          this.playerWarshipGroup.rotation.y = this.playerYaw - Math.PI / 2;
        }
        this.playerGroup.position.set(
          this.playerWarshipGroup.position.x,
          4.0,
          this.playerWarshipGroup.position.z
        );
        this.currentSpeedKmh = isMoving ? Math.round(35 * 1.94) : 0; // 节/kmh显示
        this.currentGear = isMoving ? 'D3' : 'N';
      } else if (this.isDrivingCar) {
        // 拟真跑车驾驶动力学：渐进油门/刹车、平滑转向角、车身加减速俯仰与过弯微侧倾、自动升降挡 (D1~D6)
        const isSprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
        const maxFwd = (isSprint ? 54 : 38) * this.turboMult;
        const throttle = -moveZ;
        const prevSpeed = this.carDriveSpeed;

        if (throttle > 0) {
          const accel = (this.carDriveSpeed < 0 ? 52 : isSprint ? 36 : 28) * this.turboMult;
          this.carDriveSpeed = Math.min(maxFwd, this.carDriveSpeed + accel * dt);
        } else if (throttle < 0) {
          const decel = this.carDriveSpeed > 0.5 ? 48 : 14;
          this.carDriveSpeed = Math.max(-14, this.carDriveSpeed - decel * dt);
        } else {
          // 松油门自然滑行阻尼
          const drag = 11 * dt;
          if (Math.abs(this.carDriveSpeed) <= drag) this.carDriveSpeed = 0;
          else this.carDriveSpeed -= Math.sign(this.carDriveSpeed) * drag;
        }

        // 转向随速度平滑响应（原地不乱转，行驶中顺滑转向）
        const speedFactor = Math.min(1, Math.abs(this.carDriveSpeed) / 4.5);
        const turnDir = this.carDriveSpeed >= -0.1 ? 1 : -1;
        const steerRate = 1.85 * (1.0 - Math.min(0.42, Math.abs(this.carDriveSpeed) / 90));
        if (moveX !== 0 && speedFactor > 0.04) {
          this.playerYaw -= moveX * steerRate * speedFactor * turnDir * dt;
        }
        this.playerGroup.rotation.y = this.playerYaw;

        if (Math.abs(this.carDriveSpeed) > 0.01) {
          const targetX = this.playerGroup.position.x + Math.sin(this.playerYaw) * this.carDriveSpeed * dt;
          const targetZ = this.playerGroup.position.z + Math.cos(this.playerYaw) * this.carDriveSpeed * dt;
          const [rx, rz] = this.resolveCollisions(targetX, targetZ);
          if (Math.hypot(rx - targetX, rz - targetZ) > 0.08) {
            this.carDriveSpeed *= 0.45;
          }
          this.playerGroup.position.x = rx;
          this.playerGroup.position.z = rz;
        }

        const floorY = this.getFloorHeight(this.playerGroup.position.x, this.playerGroup.position.z);
        this.playerGroup.position.y = floorY + 0.7;
        this.playerCarGroup.position.set(this.playerGroup.position.x, floorY, this.playerGroup.position.z);

        // 车身俯仰与侧倾动态反馈
        const accelG = (this.carDriveSpeed - prevSpeed) / Math.max(dt, 0.008);
        const targetPitch = THREE.MathUtils.clamp(-accelG * 0.0012, -0.032, 0.035);
        const targetRoll = THREE.MathUtils.clamp(moveX * speedFactor * 0.038, -0.045, 0.045);
        this.carPitchVisual = THREE.MathUtils.lerp(this.carPitchVisual, targetPitch, Math.min(1, dt * 10));
        this.carSteerVisual = THREE.MathUtils.lerp(this.carSteerVisual, targetRoll, Math.min(1, dt * 10));

        this.playerCarGroup.rotation.order = 'YXZ';
        this.playerCarGroup.rotation.set(this.carPitchVisual, this.playerYaw, this.carSteerVisual);

        const kmh = Math.round(Math.abs(this.carDriveSpeed) * 3.6);
        this.currentSpeedKmh = kmh;
        if (this.carDriveSpeed < -0.5) {
          this.currentGear = 'R';
        } else if (kmh < 1) {
          this.currentGear = 'D1';
        } else if (kmh < 28) {
          this.currentGear = 'D1';
        } else if (kmh < 56) {
          this.currentGear = 'D2';
        } else if (kmh < 86) {
          this.currentGear = 'D3';
        } else if (kmh < 118) {
          this.currentGear = 'D4';
        } else if (kmh < 150) {
          this.currentGear = 'D5';
        } else {
          this.currentGear = 'D6';
        }
      } else {
        const isSprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const inVehicle =
        this.isDrivingTank || this.isDrivingXiaobai || this.isDrivingCar || this.isRidingScooter;
      const baseSpeed = this.isDrivingCar
        ? 38
        : this.isDrivingXiaobai
          ? 20
          : this.isDrivingTank
            ? 24
            : this.isRidingScooter
              ? 28
              : 7.5;
      const speed = isSprint ? baseSpeed * 1.65 : baseSpeed;
      this.currentSpeedKmh = isMoving ? Math.round(speed * 3.6) : 0;
      this.currentGear = !inVehicle ? 'P' : isMoving ? (this.currentSpeedKmh > 55 ? 'D2' : 'D1') : 'N';

      if (isMoving) {
        const inputAngle = Math.atan2(moveX, moveZ);
        this.playerYaw = cameraYaw + inputAngle;
        this.playerGroup.rotation.y = this.playerYaw;

        const targetX = this.playerGroup.position.x + Math.sin(this.playerYaw) * speed * dt;
        const targetZ = this.playerGroup.position.z + Math.cos(this.playerYaw) * speed * dt;
        const [rx, rz] = this.resolveCollisions(targetX, targetZ);
        this.playerGroup.position.x = rx;
        this.playerGroup.position.z = rz;

        this.walkPhase += dt * (inVehicle ? 0 : isSprint ? 13 : 9);
      } else {
        this.walkPhase = 0;
      }

      if (keys.has('Space') && this.isGrounded && !inVehicle) {
        this.velocityY = 7.2;
        this.isGrounded = false;
      }
      this.velocityY -= 18 * dt;
      this.playerGroup.position.y += this.velocityY * dt;

      const floorY = this.getFloorHeight(
        this.playerGroup.position.x,
        this.playerGroup.position.z
      );
      if (this.playerGroup.position.y <= floorY) {
        this.playerGroup.position.y = floorY;
        this.velocityY = 0;
        this.isGrounded = true;
      }

      if (this.playerMixer) {
        this.playerMixer.update(dt);
        if (this.playerRunAction && this.playerIdleAction && this.playerRunAction !== this.playerIdleAction) {
          if (isMoving && !inVehicle) {
            if (!this.playerRunAction.isRunning()) {
              this.playerIdleAction.fadeOut(0.15);
              this.playerRunAction.reset().fadeIn(0.15).play();
            }
          } else if (!this.playerIdleAction.isRunning()) {
            this.playerRunAction.fadeOut(0.15);
            this.playerIdleAction.reset().fadeIn(0.15).play();
          }
        }
      } else {
        const swing = inVehicle ? 0 : Math.sin(this.walkPhase) * 0.6;
        this.playerLeftArm.rotation.x = swing;
        this.playerRightArm.rotation.x = -swing;
        this.playerLeftLeg.rotation.x = -swing;
        this.playerRightLeg.rotation.x = swing;
      }

      if (this.isDrivingTank) {
        this.playerTankGroup.position.set(
          this.playerGroup.position.x,
          floorY,
          this.playerGroup.position.z
        );
        this.playerTankGroup.rotation.y = this.playerYaw;
        this.playerGroup.position.y = floorY + 0.9;
      } else if (this.isDrivingXiaobai) {
        this.playerXiaobaiGroup.position.set(
          this.playerGroup.position.x,
          floorY,
          this.playerGroup.position.z
        );
        this.playerXiaobaiGroup.rotation.y = this.playerYaw;
        this.playerGroup.position.y = floorY + 0.8;
      } else if (this.isDrivingCar) {
        this.playerCarGroup.position.set(
          this.playerGroup.position.x,
          floorY,
          this.playerGroup.position.z
        );
        this.playerCarGroup.rotation.y = this.playerYaw;
        this.playerGroup.position.y = floorY + 0.7;
      } else if (this.isRidingScooter) {
        this.scooterGroup.position.set(
          this.playerGroup.position.x,
          floorY,
          this.playerGroup.position.z
        );
        this.scooterGroup.rotation.y = this.playerYaw;
        this.playerGroup.position.y = floorY + 0.42;
      }
      }
    }

    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      const cx = c.group.position.x;
      const cz = c.group.position.z;
      let mustStopDist = Infinity;

      if (signalSystem && c.axis === 'x') {
        const stopX = signalSystem.getEastWestRedStopLine(cx, cz, c.dir);
        if (stopX !== null) {
          const dLine = (stopX - cx) * c.dir - 2.6;
          if (dLine > -1.0 && dLine < mustStopDist) {
            mustStopDist = Math.max(0, dLine);
          }
        }
      }

      for (let j = 0; j < this.cars.length; j++) {
        if (i === j) continue;
        const other = this.cars[j];
        if (other.dir !== c.dir || Math.abs(other.group.position.z - cz) > 0.8) continue;
        const gap = (other.group.position.x - cx) * c.dir - 7.2;
        if (gap > -3.5 && gap < 28 && gap < mustStopDist) {
          mustStopDist = Math.max(0, gap);
        }
      }

      if (mustStopDist < 20) {
        const desired = mustStopDist < 0.35 ? 0 : Math.min(c.speed, mustStopDist * 0.85);
        c.currentSpeed =
          c.currentSpeed > desired
            ? Math.max(desired, c.currentSpeed - 20 * dt)
            : Math.min(desired, c.currentSpeed + 11 * dt);
      } else {
        c.currentSpeed = Math.min(c.speed, c.currentSpeed + 12 * dt);
      }

      c.group.position.x += c.dir * c.currentSpeed * dt;
      if (c.dir === 1 && c.group.position.x > c.maxPos) c.group.position.x = c.minPos;
      if (c.dir === -1 && c.group.position.x < c.minPos) c.group.position.x = c.maxPos;
      c.group.position.y = this.elevationSampler(c.group.position.x, c.group.position.z) + 0.16;
    }

    for (const n of this.npcs) {
      n.group.position.x += n.dir * n.speed * dt;
      if (n.dir === 1 && n.group.position.x > n.maxPos) {
        n.dir = -1;
        n.group.rotation.y = -Math.PI / 2;
      } else if (n.dir === -1 && n.group.position.x < n.minPos) {
        n.dir = 1;
        n.group.rotation.y = Math.PI / 2;
      }
      n.group.position.y = this.elevationSampler(n.group.position.x, n.group.position.z) + 0.16;
      const t = performance.now() * 0.007;
      const legSwing = Math.sin(t) * 0.45;
      n.leftLeg.rotation.x = legSwing;
      n.rightLeg.rotation.x = -legSwing;
      if (n.leftArm) n.leftArm.rotation.x = -legSwing * 0.75;
      if (n.rightArm) n.rightArm.rotation.x = legSwing * 0.75;
    }
  }
}
