import * as THREE from 'three';
import type { ColliderBox } from './SampleBlockBuilder';

interface TrafficCar {
  group: THREE.Group;
  dir: 1 | -1;
  speed: number;
  laneZ: number;
}

interface NpcWalker {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  dir: 1 | -1;
  speed: number;
  sideZ: number;
}

/**
 * 样板段简化 GTA 控制器：
 * - 主角碰撞体防穿墙/防穿柱（可走进骑楼走廊）
 * - 车辆严格沿双车道中心线行驶
 * - 路人严格在人行道散步
 */
export class MiniGtaController {
  public readonly group = new THREE.Group();
  public readonly playerGroup = new THREE.Group();
  private playerLeftArm!: THREE.Mesh;
  private playerRightArm!: THREE.Mesh;
  private playerLeftLeg!: THREE.Mesh;
  private playerRightLeg!: THREE.Mesh;

  private scooterGroup = new THREE.Group();
  public isRidingScooter = false;

  private colliders: ColliderBox[] = [];
  private velocityY = 0;
  private isGrounded = true;
  private walkPhase = 0;
  private playerYaw = Math.PI;

  private cars: TrafficCar[] = [];
  private npcs: NpcWalker[] = [];

  constructor() {
    this.group.name = 'SampleMiniGta';
    this.buildPixelPlayer();
    this.buildScooter();
    this.buildLaneCars();
    this.buildSidewalkNpcs();

    // 主角初始站在南侧人行道，面向北侧标杆骑楼
    this.playerGroup.position.set(0, 0.16, 6.8);
    this.playerGroup.rotation.y = Math.PI;
    this.group.add(this.playerGroup, this.scooterGroup);
  }

  setColliders(colliders: ColliderBox[]) {
    this.colliders = colliders;
  }

  private buildPixelPlayer() {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf7cfa8, roughness: 0.7 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.7 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.8 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.56), skinMat);
    head.position.y = 1.85;
    head.castShadow = true;
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.22, 0.6), hairMat);
    hair.position.set(0, 2.1, 0);
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.05), eyeMat);
    eyeL.position.set(-0.12, 1.87, 0.28);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.05), eyeMat);
    eyeR.position.set(0.12, 1.87, 0.28);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.34), shirtMat);
    torso.position.y = 1.2;
    torso.castShadow = true;

    const armGeo = new THREE.BoxGeometry(0.2, 0.68, 0.22);
    armGeo.translate(0, -0.3, 0);
    this.playerLeftArm = new THREE.Mesh(armGeo, skinMat);
    this.playerLeftArm.position.set(-0.42, 1.5, 0);
    this.playerRightArm = new THREE.Mesh(armGeo, skinMat);
    this.playerRightArm.position.set(0.42, 1.5, 0);

    const legGeo = new THREE.BoxGeometry(0.24, 0.76, 0.26);
    legGeo.translate(0, -0.38, 0);
    this.playerLeftLeg = new THREE.Mesh(legGeo, pantsMat);
    this.playerLeftLeg.position.set(-0.15, 0.8, 0);
    this.playerRightLeg = new THREE.Mesh(legGeo, pantsMat);
    this.playerRightLeg.position.set(0.15, 0.8, 0);

    this.playerGroup.add(
      head,
      hair,
      eyeL,
      eyeR,
      torso,
      this.playerLeftArm,
      this.playerRightArm,
      this.playerLeftLeg,
      this.playerRightLeg
    );
  }

  private buildScooter() {
    // 停在标杆楼右侧人行道旁
    this.scooterGroup.position.set(10.5, 0.16, -6.9);
    this.scooterGroup.rotation.y = -Math.PI / 2;

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.4, metalness: 0.3 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff3b0,
      emissiveIntensity: 1.5,
    });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.42, 1.75), bodyMat);
    chassis.position.y = 0.52;
    chassis.castShadow = true;
    const frontColumn = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.9, 0.24), bodyMat);
    frontColumn.position.set(0, 0.96, 0.68);
    const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.08, 0.1), darkMat);
    handlebar.position.set(0, 1.38, 0.68);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.1), lampMat);
    lamp.position.set(0, 1.2, 0.82);

    const wheelF = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 12), darkMat);
    wheelF.rotation.z = Math.PI / 2;
    wheelF.position.set(0, 0.26, 0.65);
    const wheelB = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 12), darkMat);
    wheelB.rotation.z = Math.PI / 2;
    wheelB.position.set(0, 0.26, -0.65);

    this.scooterGroup.add(chassis, frontColumn, handlebar, lamp, wheelF, wheelB);
  }

  /**
   * 仅在主车道 (z = ±2.45) 规范行驶的 4 辆精细车辆
   */
  private buildLaneCars() {
    const configs: { color: number; dir: 1 | -1; laneZ: number; startX: number; speed: number }[] = [
      { color: 0xef4444, dir: 1, laneZ: 2.45, startX: -55, speed: 12 },
      { color: 0xf8fafc, dir: 1, laneZ: 2.45, startX: 15, speed: 12 },
      { color: 0x3b82f6, dir: -1, laneZ: -2.45, startX: 50, speed: 13 },
      { color: 0xf59e0b, dir: -1, laneZ: -2.45, startX: -20, speed: 13 },
    ];

    const headLampMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff8d6,
      emissiveIntensity: 1.8,
    });
    const tailLampMat = new THREE.MeshStandardMaterial({
      color: 0xff2222,
      emissive: 0xff1e1e,
      emissiveIntensity: 1.6,
    });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827 });

    for (const cfg of configs) {
      const car = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 0.65, 4.1),
        new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.35, metalness: 0.35 })
      );
      body.position.y = 0.65;
      body.castShadow = true;

      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(1.62, 0.56, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.5 })
      );
      cabin.position.set(0, 1.22, -0.15);
      cabin.castShadow = true;

      for (const sx of [-0.62, 0.62]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.1), headLampMat);
        hl.position.set(sx, 0.66, 2.08);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.1), tailLampMat);
        tl.position.set(sx, 0.66, -2.08);
        car.add(hl, tl);
      }
      for (const wz of [-1.25, 1.25]) {
        for (const wx of [-0.88, 0.88]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12), wheelMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.34, wz);
          car.add(w);
        }
      }

      car.add(body, cabin);
      car.position.set(cfg.startX, 0, cfg.laneZ);
      car.rotation.y = cfg.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      this.group.add(car);
      this.cars.push({ group: car, dir: cfg.dir, speed: cfg.speed, laneZ: cfg.laneZ });
    }
  }

  /**
   * 仅在人行道散步的 4 个像素路人 NPC
   */
  private buildSidewalkNpcs() {
    const configs: { x: number; sideZ: number; dir: 1 | -1; color: number }[] = [
      { x: -30, sideZ: -7.5, dir: 1, color: 0x10b981 },
      { x: 25, sideZ: -7.5, dir: -1, color: 0xec4899 },
      { x: -18, sideZ: 7.4, dir: 1, color: 0xf59e0b },
      { x: 32, sideZ: 7.4, dir: -1, color: 0x6366f1 },
    ];
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf7cfa8 });

    for (const c of configs) {
      const npc = new THREE.Group();
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.52), skinMat);
      head.position.y = 1.8;
      head.castShadow = true;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.7, 0.32),
        new THREE.MeshStandardMaterial({ color: c.color })
      );
      body.position.y = 1.15;
      body.castShadow = true;

      const legGeo = new THREE.BoxGeometry(0.22, 0.74, 0.22);
      legGeo.translate(0, -0.37, 0);
      const legMat = new THREE.MeshStandardMaterial({ color: 0x334155 });
      const leftLeg = new THREE.Mesh(legGeo, legMat);
      leftLeg.position.set(-0.14, 0.78, 0);
      const rightLeg = new THREE.Mesh(legGeo, legMat);
      rightLeg.position.set(0.14, 0.78, 0);

      npc.add(head, body, leftLeg, rightLeg);
      npc.position.set(c.x, 0.16, c.sideZ);
      npc.rotation.y = c.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      this.group.add(npc);
      this.npcs.push({ group: npc, leftLeg, rightLeg, dir: c.dir, speed: 1.9, sideZ: c.sideZ });
    }
  }

  toggleScooter(): boolean {
    if (this.isRidingScooter) {
      this.isRidingScooter = false;
      this.scooterGroup.position.copy(this.playerGroup.position);
      this.scooterGroup.rotation.y = this.playerYaw;
      this.playerGroup.position.x += 1.0;
      return false;
    }
    const dist = this.playerGroup.position.distanceTo(this.scooterGroup.position);
    if (dist < 4.0) {
      this.isRidingScooter = true;
      return true;
    }
    return false;
  }

  private getFloorHeight(z: number): number {
    if (z <= -9.2) return 0.24; // 骑楼台基
    if (Math.abs(z) >= 5.0) return 0.16; // 人行道
    return 0; // 马路
  }

  private resolveCollisions(nx: number, nz: number): [number, number] {
    const r = this.isRidingScooter ? 0.65 : 0.42;
    let x = nx;
    let z = nz;
    for (const box of this.colliders) {
      const closestX = Math.max(box.minX, Math.min(x, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < r * r) {
        const dist = Math.sqrt(distSq) || 0.001;
        const push = r - dist;
        x += (dx / dist) * push;
        z += (dz / dist) * push;
      }
    }
    return [THREE.MathUtils.clamp(x, -76, 76), THREE.MathUtils.clamp(z, -24, 16)];
  }

  update(dt: number, keys: Set<string>, cameraYaw: number, thirdPersonActive: boolean) {
    if (thirdPersonActive) {
      let moveX = 0;
      let moveZ = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;

      const isMoving = moveX !== 0 || moveZ !== 0;
      const isSprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const speed = this.isRidingScooter ? 18 : isSprint ? 10 : 5.6;

      if (isMoving) {
        const inputAngle = Math.atan2(moveX, moveZ);
        this.playerYaw = cameraYaw + inputAngle;
        this.playerGroup.rotation.y = this.playerYaw;

        const targetX = this.playerGroup.position.x + Math.sin(this.playerYaw) * speed * dt;
        const targetZ = this.playerGroup.position.z + Math.cos(this.playerYaw) * speed * dt;
        const [rx, rz] = this.resolveCollisions(targetX, targetZ);
        this.playerGroup.position.x = rx;
        this.playerGroup.position.z = rz;

        this.walkPhase += dt * (this.isRidingScooter ? 0 : isSprint ? 13 : 8.5);
      } else {
        this.walkPhase = 0;
      }

      if (keys.has('Space') && this.isGrounded && !this.isRidingScooter) {
        this.velocityY = 6.8;
        this.isGrounded = false;
      }
      this.velocityY -= 18 * dt;
      this.playerGroup.position.y += this.velocityY * dt;

      const floorY = this.getFloorHeight(this.playerGroup.position.z);
      if (this.playerGroup.position.y <= floorY) {
        this.playerGroup.position.y = floorY;
        this.velocityY = 0;
        this.isGrounded = true;
      }

      const swing = this.isRidingScooter ? 0 : Math.sin(this.walkPhase) * 0.6;
      this.playerLeftArm.rotation.x = swing;
      this.playerRightArm.rotation.x = -swing;
      this.playerLeftLeg.rotation.x = -swing;
      this.playerRightLeg.rotation.x = swing;

      if (this.isRidingScooter) {
        this.scooterGroup.position.set(
          this.playerGroup.position.x,
          floorY,
          this.playerGroup.position.z
        );
        this.scooterGroup.rotation.y = this.playerYaw;
        this.playerGroup.position.y = floorY + 0.42;
      }
    }

    // 车辆在双车道平稳循环行驶
    for (const c of this.cars) {
      c.group.position.x += c.dir * c.speed * dt;
      if (c.dir === 1 && c.group.position.x > 76) c.group.position.x = -76;
      if (c.dir === -1 && c.group.position.x < -76) c.group.position.x = 76;
    }

    // 人行道 NPC 散步
    for (const n of this.npcs) {
      n.group.position.x += n.dir * n.speed * dt;
      if (n.dir === 1 && n.group.position.x > 65) {
        n.dir = -1;
        n.group.rotation.y = -Math.PI / 2;
      } else if (n.dir === -1 && n.group.position.x < -65) {
        n.dir = 1;
        n.group.rotation.y = Math.PI / 2;
      }
      const t = performance.now() * 0.008;
      n.leftLeg.rotation.x = Math.sin(t) * 0.48;
      n.rightLeg.rotation.x = -Math.sin(t) * 0.48;
    }
  }
}
