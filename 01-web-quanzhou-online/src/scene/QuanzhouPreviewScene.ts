import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createArchitecturalTextures, ArchitecturalTextures } from './ProceduralTextures';
import { QuanzhouCompactCity } from './QuanzhouCompactCity';
import { MiniGtaController } from './MiniGtaController';
import { GameLoopManager, GameSnapshot, HatItem } from './GameLoopManager';

export type CameraMode = 'gta' | 'aerial';
export type TimeOfDay = 'day' | 'sunset' | 'night';
export type AerialPreset = 'overview' | 'kaiyuan' | 'weststreet' | 'bridge' | 'ferris';

export interface HudState {
  snapshot: GameSnapshot;
  cameraMode: CameraMode;
  aerialPreset: AerialPreset;
  timeOfDay: TimeOfDay;
  isRiding: boolean;
  isDrivingTank: boolean;
  isDrivingWarship: boolean;
  nearbyPrompt: string | null;
}

/**
 * 《泉州 Online》可玩闭环主场景：
 * - 紧凑零穿帮夜景城市（开元寺东西塔、钟楼、西街骑楼、跨江大桥、音乐喷泉）
 * - 骑小电驴、送面线糊外卖（碰撞洒汤）、赚钱买衣柜/簪花围、烧香、放烟花与孔明灯
 */
export class QuanzhouPreviewScene {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private controls: OrbitControls;

  private textures: ArchitecturalTextures;
  private city: QuanzhouCompactCity;
  private gtaController: MiniGtaController;
  public readonly gameLoop: GameLoopManager;

  private keys = new Set<string>();
  private rafId = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private cameraMode: CameraMode = 'gta';
  private aerialPreset: AerialPreset = 'overview';
  private timeOfDay: TimeOfDay = 'night';
  private cameraTween: {
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    progress: number;
  } | null = null;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private groundMesh!: THREE.Mesh;
  private nearbyPrompt: string | null = null;
  private onHudUpdate?: (hud: HudState) => void;
  private onPanelHotkey?: (panel: 'task' | 'wardrobe') => void;

  constructor(
    container: HTMLElement,
    onHudUpdate?: (hud: HudState) => void,
    onPanelHotkey?: (panel: 'task' | 'wardrobe') => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onPanelHotkey = onPanelHotkey;
    this.textures = createArchitecturalTextures();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070e20);
    this.scene.fog = new THREE.FogExp2(0x070e20, 0.0011);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(50, width / height, 0.3, 1800);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    // 确保挂载前清空旧 canvas，避免 HMR / StrictMode 残留黑画布遮挡视口
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.62, 0.4, 0.78);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    this.controls.addEventListener('start', () => {
      this.cameraTween = null;
    });

    this.setupLightsAndGround();

    this.city = new QuanzhouCompactCity(this.textures);
    this.scene.add(this.city.group);

    this.gameLoop = new GameLoopManager(() => this.emitHud());

    this.gtaController = new MiniGtaController(() => {
      this.gameLoop.handleCollisionImpact();
    });
    this.gtaController.setColliders(this.city.colliders);
    this.scene.add(this.gtaController.group);

    this.setCameraMode('gta');

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onClearKeys);
    window.addEventListener('contextmenu', this.onClearKeys);
    document.addEventListener('visibilitychange', this.onClearKeys);

    this.emitHud();
    this.animate();
  }

  private setupLightsAndGround() {
    this.hemiLight = new THREE.HemisphereLight(0x4f6db8, 0x1e293b, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0x9ec5ff, 0.65);
    this.sunLight.position.set(80, 140, 60);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const d = 160;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    this.groundMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1800, 1800),
      new THREE.MeshStandardMaterial({
        map: this.textures.grassLawnMap,
        color: 0x162235,
        roughness: 0.92,
      })
    );
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = -0.08;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);
  }

  setTimeOfDay(time: TimeOfDay) {
    this.timeOfDay = time;
    this.city.setTimeOfDay(time);
    const groundMat = this.groundMesh.material as THREE.MeshStandardMaterial;

    if (time === 'day') {
      this.scene.fog = new THREE.FogExp2(0xdbeafe, 0.00065);
      this.hemiLight.intensity = 1.05;
      this.hemiLight.color.setHex(0xe0f2fe);
      this.sunLight.intensity = 2.1;
      this.sunLight.color.setHex(0xfff5e4);
      this.sunLight.position.set(110, 160, 80);
      groundMat.color.setHex(0x74a36e);
      this.bloomPass.strength = 0.08;
    } else if (time === 'sunset') {
      this.scene.fog = new THREE.FogExp2(0x7c2d12, 0.00095);
      this.hemiLight.intensity = 0.78;
      this.hemiLight.color.setHex(0xfdba74);
      this.sunLight.intensity = 1.9;
      this.sunLight.color.setHex(0xfb923c);
      this.sunLight.position.set(-140, 48, 70);
      groundMat.color.setHex(0x47553b);
      this.bloomPass.strength = 0.36;
    } else {
      this.scene.fog = new THREE.FogExp2(0x070e20, 0.0011);
      this.hemiLight.intensity = 0.72;
      this.hemiLight.color.setHex(0x4f6db8);
      this.sunLight.intensity = 0.65;
      this.sunLight.color.setHex(0x9ec5ff);
      this.sunLight.position.set(80, 140, 60);
      groundMat.color.setHex(0x162235);
      this.bloomPass.strength = 0.62;
    }
    this.emitHud();
  }

  private emitHud() {
    const snap = this.gameLoop.getSnapshot();
    this.city.setDeliveryTarget(snap.activeOrder ? snap.activeOrder.targetPos : null);
    this.onHudUpdate?.({
      snapshot: snap,
      cameraMode: this.cameraMode,
      aerialPreset: this.aerialPreset,
      timeOfDay: this.timeOfDay,
      isRiding: this.gtaController.isRidingScooter,
      isDrivingTank: this.gtaController.isDrivingTank,
      isDrivingWarship: this.gtaController.isDrivingWarship,
      nearbyPrompt: this.nearbyPrompt,
    });
  }

  setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    this.cameraTween = null;
    if (mode === 'gta') {
      const onShip = this.gtaController.isDrivingWarship;
      this.controls.minDistance = onShip ? 24 : 4;
      this.controls.maxDistance = onShip ? 90 : 18;
      const p = this.gtaController.playerGroup.position;
      this.controls.target.set(p.x, p.y + 1.6, p.z);
      if (onShip) {
        this.camera.position.set(p.x - 42, 22, p.z + 36);
      } else {
        this.camera.position.set(p.x + 2, p.y + 4.2, p.z - 9);
      }
    } else {
      this.flyAerialPreset(this.aerialPreset);
      return;
    }
    this.emitHud();
  }

  summonTank() {
    if (this.cameraMode !== 'gta') {
      this.setCameraMode('gta');
    }
    this.gtaController.summonAndDriveTank();
    this.controls.minDistance = 4;
    this.controls.maxDistance = 18;
    this.emitHud();
  }

  summonWarship() {
    const driving = this.gtaController.summonAndDriveWarship();
    if (this.cameraMode !== 'gta') {
      this.cameraMode = 'gta';
      this.cameraTween = null;
    }
    const p = this.gtaController.playerGroup.position;
    this.controls.target.set(p.x, p.y + 1.6, p.z);
    if (driving) {
      this.controls.minDistance = 24;
      this.controls.maxDistance = 90;
      this.camera.position.set(p.x - 42, 22, p.z + 36);
    } else {
      this.controls.minDistance = 4;
      this.controls.maxDistance = 18;
      this.camera.position.set(p.x + 2, p.y + 4.2, p.z - 9);
    }
    this.emitHud();
  }

  flyAerialPreset(preset: AerialPreset) {
    this.cameraMode = 'aerial';
    this.aerialPreset = preset;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 420;

    const presets: Record<AerialPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
      overview: { pos: [-125, 72, 20], target: [10, 16, 150] },
      kaiyuan: { pos: [-26, 52, 24], target: [-71, 16, -66] },
      weststreet: { pos: [14, 24, -18], target: [58, 6, -50] },
      bridge: { pos: [85, 38, 128], target: [-8, 22, 220] },
      ferris: { pos: [45, 42, 265], target: [115, 28, 365] },
    };
    const p = presets[preset];
    this.cameraTween = {
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(...p.pos),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(...p.target),
      progress: 0,
    };
    this.emitHud();
  }

  teleportTo(x: number, z: number) {
    const y = this.gtaController.getFloorHeight(x, z);
    this.gtaController.playerGroup.position.set(x, y, z);
    this.setCameraMode('gta');
  }

  selectOutfit(id: string) {
    const item = this.gameLoop.selectOrBuyOutfit(id);
    if (item) {
      const snap = this.gameLoop.getSnapshot();
      this.gtaController.applyAppearance(item.shirtColor, item.pantsColor, snap.currentHat);
    }
  }

  selectHat(id: HatItem['id']) {
    const item = this.gameLoop.selectOrBuyHat(id);
    if (item) {
      const snap = this.gameLoop.getSnapshot();
      const shirt =
        id === 'zanhua' || id === 'helmet' || id === 'straw' || id === 'none'
          ? snap.currentOutfit
          : 'red';
      // 重新应用当前衣服与新头饰
      const outfit = this.gameLoop.selectOrBuyOutfit(shirt);
      if (outfit) {
        this.gtaController.applyAppearance(outfit.shirtColor, outfit.pantsColor, id);
      }
    }
  }

  triggerFirework() {
    const p = this.gtaController.playerGroup.position;
    this.city.launchFirework(p.x, p.z);
    this.gameLoop.showToast('在晋江上空放了一束烟花！', 2.0);
  }

  triggerSkyLantern() {
    const p = this.gtaController.playerGroup.position;
    this.city.launchSkyLantern(p.x, p.z);
    this.gameLoop.showToast('放飞了一盏祈福孔明灯！', 2.0);
  }

  private handleInteract() {
    const p = this.gtaController.playerGroup.position;
    for (const inter of this.city.interactables) {
      const dist = Math.hypot(p.x - inter.x, p.z - inter.z);
      if (dist <= inter.radius) {
        if (inter.kind === 'stall') {
          this.gameLoop.startDeliveryOrder();
          return;
        }
        if (inter.kind === 'incense') {
          this.gameLoop.prayIncense();
          return;
        }
        if (inter.kind === 'fountain') {
          this.city.launchFirework(58, 126);
          this.gameLoop.showToast('正在江边欣赏音乐喷泉与烟花！');
          return;
        }
      }
    }

    for (const npc of this.gtaController.npcs) {
      const dist = Math.hypot(p.x - npc.group.position.x, p.z - npc.group.position.z);
      if (dist < 4.5) {
        this.gameLoop.showToast(`${npc.name}：${npc.dialog}`, 4.0);
        return;
      }
    }
  }

  private updateNearbyPrompt() {
    const p = this.gtaController.playerGroup.position;
    let nextPrompt: string | null = null;

    for (const inter of this.city.interactables) {
      if (inter.kind === 'delivery') continue;
      if (Math.hypot(p.x - inter.x, p.z - inter.z) <= inter.radius) {
        nextPrompt =
          inter.kind === 'stall'
            ? '按 [E] 在西街面线糊摊接外卖单'
            : inter.kind === 'incense'
            ? '按 [E] 在开元寺香炉烧香祈福'
            : '按 [E] 在音乐喷泉观景台放烟花';
        break;
      }
    }

    if (!nextPrompt) {
      for (const npc of this.gtaController.npcs) {
        if (Math.hypot(p.x - npc.group.position.x, p.z - npc.group.position.z) < 4.5) {
          nextPrompt = `按 [E] 和「${npc.name}」对话`;
          break;
        }
      }
    }

    if (nextPrompt !== this.nearbyPrompt) {
      this.nearbyPrompt = nextPrompt;
      this.emitHud();
    }
  }

  private onResize = () => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
  };

  private onClearKeys = () => {
    this.keys.clear();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.isComposing) return;
    this.keys.add(e.code);
    if (e.code === 'KeyV') {
      this.keys.clear();
      this.setCameraMode(this.cameraMode === 'gta' ? 'aerial' : 'gta');
    } else if (e.code === 'KeyF') {
      const wasShip = this.gtaController.isDrivingWarship;
      this.gtaController.toggleVehicle();
      if (wasShip && !this.gtaController.isDrivingWarship) {
        this.controls.minDistance = 4;
        this.controls.maxDistance = 18;
        const p = this.gtaController.playerGroup.position;
        this.controls.target.set(p.x, p.y + 1.6, p.z);
        this.camera.position.set(p.x + 2, p.y + 4.2, p.z - 9);
      }
      this.emitHud();
    } else if (e.code === 'KeyE') {
      this.handleInteract();
    } else if (e.code === 'KeyG') {
      this.triggerFirework();
    } else if (e.code === 'KeyL') {
      this.triggerSkyLantern();
    } else if (e.code === 'KeyZ') {
      this.keys.clear();
      this.onPanelHotkey?.('task');
    } else if (e.code === 'KeyC') {
      this.keys.clear();
      this.onPanelHotkey?.('wardrobe');
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private animate = () => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    if (this.cameraTween && this.cameraMode === 'aerial') {
      this.cameraTween.progress = Math.min(1, this.cameraTween.progress + dt * 1.6);
      const t = 1 - Math.pow(1 - this.cameraTween.progress, 3);
      this.camera.position.lerpVectors(this.cameraTween.fromPos, this.cameraTween.toPos, t);
      this.controls.target.lerpVectors(this.cameraTween.fromTarget, this.cameraTween.toTarget, t);
      if (this.cameraTween.progress >= 1) {
        this.cameraTween = null;
      }
    }

    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    const cameraYaw = Math.atan2(camDir.x, camDir.z) + Math.PI;

    const prevPos = this.gtaController.playerGroup.position.clone();
    this.gtaController.update(dt, this.keys, cameraYaw, this.cameraMode === 'gta');

    if (this.cameraMode === 'gta') {
      const moved = this.gtaController.playerGroup.position.clone().sub(prevPos);
      this.camera.position.add(moved);
      this.controls.target.set(
        this.gtaController.playerGroup.position.x,
        this.gtaController.playerGroup.position.y + 1.6,
        this.gtaController.playerGroup.position.z
      );
    }

    const p = this.gtaController.playerGroup.position;
    this.gameLoop.checkDeliveryArrival(p.x, p.z);
    this.gameLoop.update(dt);
    this.updateNearbyPrompt();

    this.city.update(dt, this.elapsed, this.camera.position);
    this.controls.update();
    this.composer.render();
  };

  dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onClearKeys);
    window.removeEventListener('contextmenu', this.onClearKeys);
    document.removeEventListener('visibilitychange', this.onClearKeys);
    this.controls.dispose();
    this.textures.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
