import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createArchitecturalTextures, ArchitecturalTextures } from './ProceduralTextures';
import { buildWestStreetSampleBlock } from './SampleBlockBuilder';
import { MiniGtaController } from './MiniGtaController';

export type TimeOfDay = 'morning' | 'sunset' | 'night';
export type CameraMode = 'inspect' | 'gta';

/**
 * 泉州 Online · 1:1 精雕样板小区块（一条街 + 一栋标杆闽南骑楼）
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
  private sampleGroup: THREE.Group;
  private gtaController: MiniGtaController;
  private emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  private nightPointLights: THREE.PointLight[] = [];

  private groundMesh!: THREE.Mesh;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;

  private keys = new Set<string>();
  private rafId = 0;
  private clock = new THREE.Clock();
  private cameraMode: CameraMode = 'inspect';
  private onModeCallback?: (mode: CameraMode, riding: boolean) => void;

  constructor(container: HTMLElement, onModeCallback?: (mode: CameraMode, riding: boolean) => void) {
    this.container = container;
    this.onModeCallback = onModeCallback;
    this.textures = createArchitecturalTextures();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc8dff2);
    this.scene.fog = new THREE.FogExp2(0xc8dff2, 0.0022);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.2, 1200);
    // 默认近景斜 45 度正对标杆闽南骑楼与街道
    this.camera.position.set(16, 8.5, 14);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    container.appendChild(this.renderer.domElement);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.15, 0.35, 0.85);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.minDistance = 2.5;
    this.controls.maxDistance = 120;
    this.controls.target.set(0, 3.8, -10);

    this.setupLightsAndGround();

    const sample = buildWestStreetSampleBlock(this.textures);
    this.sampleGroup = sample.group;
    this.emissiveMaterials = sample.emissiveMaterials;
    this.nightPointLights = sample.nightPointLights;
    this.scene.add(this.sampleGroup);

    this.gtaController = new MiniGtaController();
    this.gtaController.setColliders(sample.colliders);
    this.scene.add(this.gtaController.group);

    this.applyTimeOfDay('morning');

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    this.animate();
  }

  private setupLightsAndGround() {
    this.hemiLight = new THREE.HemisphereLight(0xe6f2ff, 0x8c7b6b, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4e2, 2.0);
    this.sunLight.position.set(28, 42, 26);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 160;
    const d = 55;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.scene.add(this.sunLight);

    const groundGeo = new THREE.PlaneGeometry(500, 500);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xbcb6aa,
      roughness: 0.95,
      metalness: 0.02,
    });
    this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = -0.08;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);
  }

  applyTimeOfDay(time: TimeOfDay) {
    const groundMat = this.groundMesh.material as THREE.MeshStandardMaterial;

    if (time === 'morning') {
      this.scene.background = new THREE.Color(0xc8dff2);
      this.scene.fog = new THREE.FogExp2(0xc8dff2, 0.0022);
      this.hemiLight.intensity = 0.95;
      this.hemiLight.color.setHex(0xe6f2ff);
      this.sunLight.intensity = 2.0;
      this.sunLight.color.setHex(0xfff4e2);
      this.sunLight.position.set(28, 42, 26);
      groundMat.color.setHex(0xbcb6aa);
      this.bloomPass.strength = 0.06;
      for (const m of this.emissiveMaterials) m.emissiveIntensity = 0.1;
      for (const l of this.nightPointLights) l.intensity = 0;
    } else if (time === 'sunset') {
      this.scene.background = new THREE.Color(0xd99b78);
      this.scene.fog = new THREE.FogExp2(0xd99b78, 0.0028);
      this.hemiLight.intensity = 0.72;
      this.hemiLight.color.setHex(0xffcdb2);
      this.sunLight.intensity = 2.1;
      this.sunLight.color.setHex(0xff9e5e);
      this.sunLight.position.set(-45, 16, 22);
      groundMat.color.setHex(0x8c7b70);
      this.bloomPass.strength = 0.22;
      for (const m of this.emissiveMaterials) m.emissiveIntensity = 0.65;
      for (const l of this.nightPointLights) l.intensity = 14;
    } else {
      this.scene.background = new THREE.Color(0x0b1326);
      this.scene.fog = new THREE.FogExp2(0x0b1326, 0.003);
      this.hemiLight.intensity = 0.42;
      this.hemiLight.color.setHex(0x3b5998);
      this.sunLight.intensity = 0.35;
      this.sunLight.color.setHex(0x7aa2ff);
      groundMat.color.setHex(0x1e293b);
      this.bloomPass.strength = 0.42;
      for (const m of this.emissiveMaterials) m.emissiveIntensity = 1.25;
      for (const l of this.nightPointLights) l.intensity = 28;
    }
  }

  setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    if (mode === 'gta') {
      this.controls.minDistance = 3.5;
      this.controls.maxDistance = 16;
      const p = this.gtaController.playerGroup.position;
      this.controls.target.set(p.x, p.y + 1.6, p.z);
      this.camera.position.set(p.x + 2, p.y + 3.2, p.z + 6.5);
    } else {
      this.controls.minDistance = 2.5;
      this.controls.maxDistance = 120;
      this.resetInspectCamera();
    }
    this.onModeCallback?.(this.cameraMode, this.gtaController.isRidingScooter);
  }

  resetInspectCamera() {
    this.camera.position.set(16, 8.5, 14);
    this.controls.target.set(0, 3.8, -10);
    this.controls.update();
  }

  exportGLB() {
    const exporter = new GLTFExporter();
    exporter.parse(
      this.sampleGroup,
      (result) => {
        const blob =
          result instanceof ArrayBuffer
            ? new Blob([result], { type: 'model/gltf-binary' })
            : new Blob([JSON.stringify(result)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'quanzhou-west-street-sample.glb';
        a.click();
        URL.revokeObjectURL(url);
      },
      (err) => console.error('GLB 导出失败:', err),
      { binary: true }
    );
  }

  private onResize = () => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (e.code === 'KeyV') {
      this.setCameraMode(this.cameraMode === 'inspect' ? 'gta' : 'inspect');
    } else if (e.code === 'KeyF' && this.cameraMode === 'gta') {
      this.gtaController.toggleScooter();
      this.onModeCallback?.(this.cameraMode, this.gtaController.isRidingScooter);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private animate = () => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);

    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    const cameraYaw = Math.atan2(camDir.x, camDir.z) + Math.PI;

    const prevPlayerPos = this.gtaController.playerGroup.position.clone();
    this.gtaController.update(dt, this.keys, cameraYaw, this.cameraMode === 'gta');

    if (this.cameraMode === 'gta') {
      const moved = this.gtaController.playerGroup.position.clone().sub(prevPlayerPos);
      this.camera.position.add(moved);
      this.controls.target.set(
        this.gtaController.playerGroup.position.x,
        this.gtaController.playerGroup.position.y + 1.6,
        this.gtaController.playerGroup.position.z
      );
    }

    this.controls.update();
    this.composer.render();
  };

  dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.controls.dispose();
    this.textures.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
