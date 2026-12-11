import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface RideOffer {
  id: string;
  passengerName: string;
  tag: '顺风车' | '专车VIP' | '文旅快车';
  pickupName: string;
  pickupPos: { x: number; z: number };
  destName: string;
  destPos: { x: number; z: number };
  fare: number;
  tipBonus: number;
}

export interface ActiveRideState {
  offer: RideOffer;
  stage: 'to_pickup' | 'in_transit';
  comfort: number;
  distanceMeters: number;
  elapsedSec: number;
}

export const QUANZHOU_RIDE_OFFERS: RideOffer[] = [
  {
    id: 'ride_cbd_ferris',
    passengerName: '厦门高铁游客小林',
    tag: '文旅快车',
    pickupName: '东海滨海大道·公交站',
    pickupPos: { x: 5538, z: 2599 },
    destName: '东海泰禾·泉州之眼摩天轮',
    destPos: { x: 6055, z: 2598 },
    fare: 95,
    tipBonus: 35,
  },
  {
    id: 'ride_bamboo_wanda',
    passengerName: '海丝金融塔投行白领',
    tag: '专车VIP',
    pickupName: '东海海丝金融塔·正门',
    pickupPos: { x: 5695, z: 2602 },
    destName: '丰泽江滨·浦西万达广场',
    destPos: { x: 1480, z: 1438 },
    fare: 220,
    tipBonus: 65,
  },
  {
    id: 'ride_bell_kaiyuan',
    passengerName: '蟳埔簪花摄影师阿婷',
    tag: '文旅快车',
    pickupName: '鲤城泉州钟楼路口',
    pickupPos: { x: 16, z: 14 },
    destName: '西街·开元寺紫云屏前',
    destPos: { x: -435, z: -135 },
    fare: 85,
    tipBonus: 25,
  },
  {
    id: 'ride_qingjing_tianhou',
    passengerName: '南洋返乡老华侨陈伯',
    tag: '专车VIP',
    pickupName: '涂门街·清净寺口',
    pickupPos: { x: 343, z: 465 },
    destName: '中山南路·天后宫德济门',
    destPos: { x: 30, z: 1192 },
    fare: 130,
    tipBonus: 45,
  },
  {
    id: 'ride_wanda_cbd',
    passengerName: '跨境电商创业者阿杰',
    tag: '顺风车',
    pickupName: '浦西万达商圈路口',
    pickupPos: { x: 1485, z: 1435 },
    destName: '东海滨海CBD·海丝金融塔',
    destPos: { x: 5692, z: 2598 },
    fare: 210,
    tipBonus: 55,
  },
  {
    id: 'ride_cbd_luoyang',
    passengerName: '古桥纪录片导演老周',
    tag: '专车VIP',
    pickupName: '东海泰禾广场路口',
    pickupPos: { x: 5825, z: 2598 },
    destName: '洛江·北宋洛阳古桥头',
    destPos: { x: 8785, z: -4235 },
    fare: 280,
    tipBonus: 80,
  },
];

/**
 * 单机网约车/顺风车 3D 视觉导航系统（对标《网上南宁》rideTrip + 3D 冲天光柱与车前实时发光导向箭头）：
 * - 同时支持「网约车接客/送客」与「外卖配送」三维冲天光柱、地面呼吸扩散光环、路边招手乘客模型与车头悬浮 3D GPS 箭头
 */
export class NavigationAndRideVisuals {
  public readonly group = new THREE.Group();
  private beaconGroup = new THREE.Group();
  private beaconCylinder: THREE.Mesh;
  private beaconMat: THREE.MeshBasicMaterial;
  private groundRing: THREE.Mesh;
  private ringMat: THREE.MeshBasicMaterial;
  private waitingPassenger = new THREE.Group();
  private passengerRightArm: THREE.Object3D;

  private gpsArrowGroup = new THREE.Group();
  private gpsArrowMat: THREE.MeshStandardMaterial;

  constructor() {
    this.group.name = 'NavigationAndRideVisuals';

    // 1. 远距离可见的半透明渐变冲天导航光柱 (高 85m) + 地面动态扩散光圈
    this.beaconMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cylGeo = new THREE.CylinderGeometry(2.6, 3.8, 85, 24, 1, true);
    cylGeo.translate(0, 42.5, 0);
    this.beaconCylinder = new THREE.Mesh(cylGeo, this.beaconMat);
    this.beaconCylinder.userData.excludePlanarReflection = true;

    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringGeo = new THREE.RingGeometry(3.2, 4.4, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.groundRing = new THREE.Mesh(ringGeo, this.ringMat);
    this.groundRing.position.y = 0.28;
    this.groundRing.userData.excludePlanarReflection = true;

    // 路边等候招手乘客小人
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.48, 0.48),
      new THREE.MeshStandardMaterial({ color: 0xf7cfa8 })
    );
    head.position.y = 1.72;
    const coat = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.72, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9 })
    );
    coat.position.y = 1.1;
    const legs = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.74, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x1e293b })
    );
    legs.position.y = 0.38;
    const armGeo = new THREE.BoxGeometry(0.18, 0.62, 0.18);
    armGeo.translate(0, 0.26, 0);
    this.passengerRightArm = new THREE.Mesh(
      armGeo,
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9 })
    );
    this.passengerRightArm.position.set(0.38, 1.38, 0);
    this.passengerRightArm.rotation.z = -0.45;
    this.waitingPassenger.add(head, coat, legs, this.passengerRightArm);
    this.waitingPassenger.position.set(1.6, 0, 0);

    // 异步升级为 Blender 5.3 圆润 3D 潮流市民乘客精模（绑定右肩挥手叫车关节）
    void new GLTFLoader().loadAsync('/models/stylized-citizen.glb').then((gltf) => {
      const model = gltf.scene;
      const jacketMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.6 });
      model.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          if (m.name.includes('Char_Torso')) m.material = jacketMat;
        }
        if (c.name === 'Char_ArmR') {
          this.passengerRightArm = c;
        }
      });
      while (this.waitingPassenger.children.length > 0) {
        this.waitingPassenger.remove(this.waitingPassenger.children[0]);
      }
      this.waitingPassenger.add(model);
    }).catch(() => {});

    this.beaconGroup.add(this.beaconCylinder, this.groundRing, this.waitingPassenger);
    this.beaconGroup.visible = false;

    // 2. 玩家车头前方悬浮 3D 全息发光导向箭头（实时指向当前接驾点/送达点）
    this.gpsArrowMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 2.2,
      roughness: 0.2,
      transparent: true,
      opacity: 0.9,
    });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.95), this.gpsArrowMat);
    shaft.position.z = -0.25;
    const headCone = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.72, 4), this.gpsArrowMat);
    headCone.rotation.x = Math.PI / 2;
    headCone.rotation.z = Math.PI / 4;
    headCone.position.z = 0.48;
    this.gpsArrowGroup.add(shaft, headCone);
    this.gpsArrowGroup.visible = false;
    this.gpsArrowGroup.userData.excludePlanarReflection = true;

    this.group.add(this.beaconGroup, this.gpsArrowGroup);
  }

  public update(
    elapsed: number,
    playerPos: THREE.Vector3,
    target: {
      x: number;
      z: number;
      groundY: number;
      kind: 'pickup' | 'dropoff' | 'delivery' | 'waypoint';
    } | null
  ) {
    if (!target) {
      this.beaconGroup.visible = false;
      this.gpsArrowGroup.visible = false;
      return;
    }

    this.beaconGroup.visible = true;
    this.beaconGroup.position.set(target.x, target.groundY, target.z);

    // 接乘客用翠绿光柱，地图自由导航用冰川蓝光柱，送客终点/外卖终点用暖金橙光柱
    const hex =
      target.kind === 'pickup'
        ? 0x10b981
        : target.kind === 'waypoint'
        ? 0x38bdf8
        : 0xf97316;
    this.beaconMat.color.setHex(hex);
    this.ringMat.color.setHex(hex);
    this.gpsArrowMat.color.setHex(hex);
    this.gpsArrowMat.emissive.setHex(hex);

    const pulse = 0.88 + Math.sin(elapsed * 4.2) * 0.16;
    this.groundRing.scale.setScalar(pulse);
    this.beaconMat.opacity = 0.26 + Math.sin(elapsed * 3.0) * 0.08;

    // 仅在待接乘客阶段显示路边挥手乘客
    this.waitingPassenger.visible = target.kind === 'pickup';
    if (target.kind === 'pickup') {
      this.passengerRightArm.rotation.x = -2.45;
      this.passengerRightArm.rotation.z = -0.35 + Math.sin(elapsed * 7.5) * 0.35;
      this.waitingPassenger.lookAt(playerPos.x, target.groundY, playerPos.z);
    }

    // 玩家上方/车前 3.6m 悬浮 GPS 导向箭头指向目标
    const dx = target.x - playerPos.x;
    const dz = target.z - playerPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 14) {
      this.gpsArrowGroup.visible = true;
      const yaw = Math.atan2(dx, dz);
      this.gpsArrowGroup.position.set(
        playerPos.x + Math.sin(yaw) * 3.4,
        playerPos.y + 2.35 + Math.sin(elapsed * 3.6) * 0.12,
        playerPos.z + Math.cos(yaw) * 3.4
      );
      this.gpsArrowGroup.rotation.y = yaw;
    } else {
      this.gpsArrowGroup.visible = false;
    }
  }

  public dispose() {
    this.beaconCylinder.geometry.dispose();
    this.groundRing.geometry.dispose();
    this.beaconMat.dispose();
    this.ringMat.dispose();
    this.gpsArrowMat.dispose();
  }
}
