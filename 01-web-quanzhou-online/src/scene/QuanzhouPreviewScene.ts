import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { createSharedGltfLoader } from './sharedGltfLoader';
import { createArchitecturalTextures, ArchitecturalTextures } from './ProceduralTextures';
import { QuanzhouTerrainAndWater } from './QuanzhouTerrainAndWater';
import { OsmTileWorld } from './OsmTileWorld';
import { QuanzhouShowcaseBoulevard } from './QuanzhouShowcaseBoulevard';
import { QuanzhouWorldLandmarksAndFX } from './QuanzhouWorldLandmarksAndFX';
import { QuanzhouLandmarkStreetscapes } from './QuanzhouLandmarkStreetscapes';
import { createFacadeInteriorMaterial, updateAllFacadeMaterials } from './FacadeInteriorShader';
import { buildQuanzhouRoadSignsGroup, getQuanzhouLocationLabel } from './QuanzhouSignposts';
import { CORE_QUANZHOU_INTERSECTIONS, TrafficSignalSystem } from './TrafficSignalSystem';
import { MiniGtaController } from './MiniGtaController';
import {
  CAR_PAINT_CATALOG,
  CharacterProfile,
  CustomWaypoint,
  GameLoopManager,
  GameSnapshot,
  HatItem,
} from './GameLoopManager';
import { NavigationAndRideVisuals } from './NavigationAndRideSystem';
import { AudioAndWeatherSystem, WeatherKind } from './AudioAndWeatherSystem';
import {
  QUANZHOU_STREET_SITES,
  StreetStoresAndPerformers,
} from './StreetStoresAndPerformers';
import {
  CoastalTimeTrialSystem,
  TimeTrialSnapshot,
} from './CoastalTimeTrialSystem';
import {
  HousingAndPropertyVisuals,
  QUANZHOU_PROPERTIES,
} from './HousingAndPropertySystem';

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
  activeVehicle: 'walk' | 'scooter' | 'xiaobai' | 'car' | 'tank' | 'warship';
  speedKmh: number;
  gearLabel: string;
  locationLabel: string;
  playerPos: { x: number; z: number };
  playerYaw: number;
  nearbyPrompt: string | null;
  weather: WeatherKind;
  soundMuted: boolean;
  radioPlaying: boolean;
  navTargetDist: number | null;
  timeTrial: TimeTrialSnapshot;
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
  private terrainWater: QuanzhouTerrainAndWater;
  private osmWorld: OsmTileWorld;
  private boulevard: QuanzhouShowcaseBoulevard | null = null;
  private worldFX: QuanzhouWorldLandmarksAndFX | null = null;
  private streetscapes: QuanzhouLandmarkStreetscapes | null = null;
  private trafficSignals: TrafficSignalSystem | null = null;
  private streetSites: StreetStoresAndPerformers | null = null;
  private timeTrial: CoastalTimeTrialSystem | null = null;
  private housingVisuals: HousingAndPropertyVisuals | null = null;
  private navVisuals: NavigationAndRideVisuals;
  private audioWeather: AudioAndWeatherSystem;
  private realLandmarksGroup = new THREE.Group();
  private skyDome!: THREE.Mesh;
  private physicalSky!: Sky;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private gtaController: MiniGtaController;
  public readonly gameLoop: GameLoopManager;

  private keys = new Set<string>();
  private rafId = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private cameraMode: CameraMode = 'gta';
  private aerialPreset: AerialPreset = 'overview';
  private timeOfDay: TimeOfDay = 'sunset';
  private cameraTween: {
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    progress: number;
  } | null = null;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private sunOffset = new THREE.Vector3(80, 140, 60);
  private groundMesh!: THREE.Mesh;
  private hudSyncTimer = 0;
  private nearbyPrompt: string | null = null;
  private onHudUpdate?: (hud: HudState) => void;
  private onPanelHotkey?: (panel: 'task' | 'wardrobe' | 'ride' | 'map' | 'stall') => void;

  constructor(
    container: HTMLElement,
    onHudUpdate?: (hud: HudState) => void,
    onPanelHotkey?: (panel: 'task' | 'wardrobe' | 'ride' | 'map' | 'stall') => void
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

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.3, 14000);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;

    // 接入 RoomEnvironment IBL 环境光贴图，提升金属、水面与建筑材质写实质感
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();
    // 确保挂载前清空旧 canvas，避免 HMR / StrictMode 残留黑画布遮挡视口
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.25, 0.35, 0.9);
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

    // 1. 严格 1:1 真实泉州 DEM 山体地形 + 连续晋江/洛阳江/泉州湾水系 + 贴地湖泊公园广场
    this.terrainWater = new QuanzhouTerrainAndWater(this.textures);
    this.scene.add(this.terrainWater.group);

    // 2. 14km × 10km 1:1 真实泉州 OSM 流式瓦片世界（防河道长楼 + 跨江自动高架桥墩 + 3D 假室内高楼/骑楼）
    this.osmWorld = new OsmTileWorld(this.textures, (x, z) =>
      this.terrainWater.getElevationAt(x, z)
    );
    this.osmWorld.setWaterQueries(
      (x, z) => this.terrainWater.isWaterAt(x, z),
      (x, z) => this.terrainWater.isWaterOrParkAt(x, z)
    );
    this.osmWorld.setExclusionZones(
      [
        { x: 0, z: 0, r: 42 },
        { x: -454, z: -210, r: 132 },
        { x: 1480, z: 1875, r: 46 },
        { x: 3110, z: 2320, r: 150 },
        { x: 5270, z: 2590, r: 145 },
        { x: 5390, z: 2590, r: 145 },
        { x: 5510, z: 2590, r: 145 },
        { x: 5630, z: 2590, r: 145 },
        { x: 5750, z: 2590, r: 145 },
        { x: 5870, z: 2590, r: 145 },
        { x: 5990, z: 2590, r: 145 },
        { x: 6100, z: 2590, r: 145 },
        { x: 5960, z: 2660, r: 58 },
        { x: 6088, z: 2649.4, r: 62 },
        { x: 6315, z: 2590, r: 175 },
        { x: 7330, z: 2225, r: 120 },
        { x: 618, z: -1765, r: 65 },
        { x: 8814, z: -4275, r: 135 },
        ...CORE_QUANZHOU_INTERSECTIONS.map((it) => ({ x: it.x, z: it.z, r: 18 })),
      ],
      [
        // 1. 钟楼十字街口（东街 + 中山南北路精雕骑楼区）
        { minX: -28, maxX: 168, minZ: -26, maxZ: 26 },
        { minX: -26, maxX: 26, minZ: -148, maxZ: 166 },
        // 2. 西街 520m 千年骑楼步行长街走廊 + 开元寺东西塔大院与北后院净空
        { minX: -355, maxX: -12, minZ: -142, maxZ: 22 },
        { minX: -588, maxX: -328, minZ: -358, maxZ: -75 },
        // 3. 涂门街（千年清净寺 + 通淮关岳庙）435m 完整历史长街（彻底清除古寺后方贴脸白方块楼！）
        { minX: 215, maxX: 652, minZ: 398, maxZ: 576 },
        // 4. 天后宫 · 德济门宋元遗址大广场
        { minX: -78, maxX: 138, minZ: 1128, maxZ: 1335 },
        // 5. 浦西万达商业综合体、宝洲—江滨连接中轴与丰泽江滨公园 360m 亲水绿道
        { minX: 1386, maxX: 1574, minZ: 1435, maxZ: 1575 },
        { minX: 1462, maxX: 1498, minZ: 1565, maxZ: 1815 },
        { minX: 1295, maxX: 1665, minZ: 1806, maxZ: 1898 },
        // 6. 清源山盘山景观公路、山门石牌坊与老君岩半山拜台
        { minX: 525, maxX: 716, minZ: -1835, maxZ: -1475 },
        // 7. 晋江大桥南北岸立交互通桥头广场与东海摩天轮滨海游乐广场
        { minX: 2995, maxX: 3225, minZ: 2080, maxZ: 2568 },
        { minX: 6008, maxX: 6168, minZ: 2602, maxZ: 2730 },
      ]
    );
    this.scene.add(this.osmWorld.group, this.realLandmarksGroup);

    this.gameLoop = new GameLoopManager(() => this.emitHud());

    this.gtaController = new MiniGtaController(() => {
      this.gameLoop.handleCollisionImpact();
    });
    this.gtaController.setElevationSampler((x, z) => this.terrainWater.getElevationAt(x, z));
    this.gtaController.setWaterSampler((x, z) => this.terrainWater.isWaterAt(x, z));
    const initSnap = this.gameLoop.getSnapshot();
    this.gtaController.applyProfileAppearance(
      initSnap.profile.skinColor,
      initSnap.profile.hairColor,
      initSnap.profile.shirtColor,
      initSnap.profile.pantsColor,
      initSnap.currentHat
    );
    const savedPaint = CAR_PAINT_CATALOG.find((p) => p.id === initSnap.currentCarPaint);
    if (savedPaint) {
      this.gtaController.setCarPaintColor(savedPaint.hex);
    }
    this.navVisuals = new NavigationAndRideVisuals();
    this.audioWeather = new AudioAndWeatherSystem();
    this.scene.add(this.gtaController.group, this.navVisuals.group, this.audioWeather.rainGroup);

    void Promise.all([this.terrainWater.init(), this.osmWorld.init()]).then(() => {
      this.boulevard = new QuanzhouShowcaseBoulevard(this.textures, (x, z) =>
        this.terrainWater.getElevationAt(x, z)
      );
      this.worldFX = new QuanzhouWorldLandmarksAndFX(this.textures, (x, z) =>
        this.terrainWater.getElevationAt(x, z)
      );
      this.streetscapes = new QuanzhouLandmarkStreetscapes(this.textures, (x, z) =>
        this.terrainWater.getElevationAt(x, z)
      );
      this.trafficSignals = new TrafficSignalSystem((x, z) =>
        this.terrainWater.getElevationAt(x, z)
      );
      this.streetSites = new StreetStoresAndPerformers((x, z) =>
        this.terrainWater.getElevationAt(x, z)
      );
      this.timeTrial = new CoastalTimeTrialSystem((x, z) =>
        this.terrainWater.getElevationAt(x, z)
      );
      this.housingVisuals = new HousingAndPropertyVisuals((x, z) =>
        this.terrainWater.getElevationAt(x, z)
      );
      this.gtaController.setElevatedDecks(this.housingVisuals.elevatedDecks);
      this.scene.add(
        this.boulevard.group,
        this.worldFX.group,
        this.streetscapes.group,
        this.trafficSignals.group,
        this.streetSites.group,
        this.timeTrial.group,
        this.housingVisuals.group
      );
      this.gtaController.setColliders([
        ...this.boulevard.colliders,
        ...this.streetscapes.colliders,
      ]);

      this.setTimeOfDay(this.timeOfDay);
      this.mountRealLandmarks();
      this.realLandmarksGroup.add(
        buildQuanzhouRoadSignsGroup((x, z) => this.terrainWater.getElevationAt(x, z))
      );
      // 默认开局直接停在东海滨海 CBD 景观大道驾驶闽C橙色超跑，呈现晚霞+春笋玻璃塔+湿润反光马路高画质视野
      this.enterCbdDriveShowcase();
    });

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
    const d = 175;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 520;
    this.sunLight.shadow.bias = -0.00045;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.textures.grassLawnMap.repeat.set(320, 260);
    this.groundMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(18000, 14000),
      new THREE.MeshStandardMaterial({
        map: this.textures.grassLawnMap,
        color: 0x162235,
        roughness: 0.92,
      })
    );
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.set(3500, -0.35, 500);
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    // 夜景星空兜底球 + 物理大气散射 Sky（白天/黄金晚霞实时渲染与环境反射）
    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(4800, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0x0b1633, side: THREE.BackSide, fog: false })
    );
    this.skyDome.visible = false;
    this.scene.add(this.skyDome);

    this.physicalSky = new Sky();
    this.physicalSky.scale.setScalar(9000);
    const skyUniforms = this.physicalSky.material.uniforms;
    skyUniforms['turbidity'].value = 8.5;
    skyUniforms['rayleigh'].value = 2.5;
    skyUniforms['mieCoefficient'].value = 0.005;
    skyUniforms['mieDirectionalG'].value = 0.82;
    this.scene.add(this.physicalSky);
  }

  private updatePhysicalSkyAndEnv(elevationDeg: number, azimuthDeg: number, turbidity: number, rayleigh: number) {
    const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
    const theta = THREE.MathUtils.degToRad(azimuthDeg);
    const sunVec = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);

    const u = this.physicalSky.material.uniforms;
    u['turbidity'].value = turbidity;
    u['rayleigh'].value = rayleigh;
    u['sunPosition'].value.copy(sunVec);

    // 实时将物理天空烘焙为全局 PMREM 环境反射贴图，使玻璃幕墙、湿路面与跑车车漆反射完全统一
    const envScene = new THREE.Scene();
    const envSky = new Sky();
    envSky.scale.setScalar(100);
    envSky.material.uniforms['turbidity'].value = turbidity;
    envSky.material.uniforms['rayleigh'].value = rayleigh;
    envSky.material.uniforms['mieCoefficient'].value = 0.005;
    envSky.material.uniforms['mieDirectionalG'].value = 0.82;
    envSky.material.uniforms['sunPosition'].value.copy(sunVec);
    envScene.add(envSky);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const rt = pmrem.fromScene(envScene, 0.02);
    if (this.envRenderTarget) this.envRenderTarget.dispose();
    this.envRenderTarget = rt;
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = 1.15;
    pmrem.dispose();
    envSky.geometry.dispose();
    envSky.material.dispose();
  }

  private mountRealLandmarks() {
    const loader = createSharedGltfLoader();
    const placeGlb = (url: string, x: number, z: number, rotY = 0, yOff = 0) => {
      void loader.loadAsync(url).then((gltf) => {
        const model = gltf.scene;
        const y = this.terrainWater.getElevationAt(x, z) + yOff;
        model.position.set(x, y, z);
        model.rotation.y = rotY;
        model.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        this.realLandmarksGroup.add(model);
      }).catch(() => {});
    };

    placeGlb('/models/bell-tower.glb', 0, 0, 0);
    placeGlb('/models/east-pagoda.glb', -363.5, -200.4, 0);
    placeGlb('/models/west-pagoda.glb', -545.2, -200.4, 0);
    placeGlb('/models/kaiyuan-gate.glb', -454, -145, 0);
    placeGlb('/models/kaiyuan-hall.glb', -454, -275, 0);
    placeGlb('/models/qingjing-mosque.glb', 343.3, 489.8, 0);
    placeGlb('/models/guanyue-temple.glb', 525, 479, 0);
    placeGlb('/models/tianhou-palace.glb', 30.3, 1224.5, 0);
    placeGlb('/models/laojun-rock.glb', 618, -1765, 0, 0.2);
    placeGlb('/models/xunpu-oyster-house.glb', 7330, 2204, 0, 0.16);

    // 浦西万达广场 & 东海泰禾广场双子塔商业综合体（为塔楼注入深钢青蓝 3D 假室内视差玻璃幕墙着色器！）
    const mallGlassFacade = createFacadeInteriorMaterial({
      tintHex: 0x245d87,
      enableGroundShop: false,
      envMapIntensity: 1.35,
    });
    void loader.loadAsync('/models/mall-plaza.glb').then((gltf) => {
      gltf.scene.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
          if (m.name.includes('GlassFacade_MallTowers')) {
            m.material = mallGlassFacade.material;
          }
        }
      });
      const wanda = gltf.scene;
      wanda.position.set(1480, this.terrainWater.getElevationAt(1480, 1480), 1480);
      const taihe = gltf.scene.clone(true);
      taihe.position.set(5960, this.terrainWater.getElevationAt(5960, 2660), 2660);
      taihe.rotation.y = 0.2;
      this.realLandmarksGroup.add(wanda, taihe);
    }).catch(() => {});

    // 晋江大桥（固定基准高程 y=0.3m, rotY=0 横跨 z=2310 晋江深水主航道，南北引桥双向无缝通车）
    void loader.loadAsync('/models/bridge.glb').then((gltf) => {
      const jjBridge = gltf.scene;
      jjBridge.position.set(3110, 0.3, 2198);
      jjBridge.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      this.realLandmarksGroup.add(jjBridge);
    }).catch(() => {});

    // 晋江下游主航道巡航驱逐舰地标（紧邻晋江大桥东侧蔚蓝江面）
    void loader.loadAsync('/models/warship.glb').then((gltf) => {
      const ship = gltf.scene;
      ship.position.set(3750, 0.12, 2330);
      ship.rotation.y = 0.06;
      ship.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      this.realLandmarksGroup.add(ship);
    }).catch(() => {});

    // 北宋洛阳古桥（固定水面基准 y=0.0m, rotY=0 横跨 z=-4275 洛阳江入海口航道，南北接宋代石阶与蔡襄牌坊）
    void loader.loadAsync('/models/luoyang-bridge.glb').then((gltf) => {
      const lyBridge = gltf.scene;
      lyBridge.position.set(8814, 0.0, -4275);
      lyBridge.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      this.realLandmarksGroup.add(lyBridge);
    }).catch(() => {});

    // 泉州湾跨海大桥（固定基准高程 y=1.0m，使西侧 -160m 引桥在 x=6155 与东海滨海 CBD 大道无缝平顺衔接！）
    void loader.loadAsync('/models/quanzhou-bay-bridge.glb').then((gltf) => {
      const bayBridge = gltf.scene;
      bayBridge.position.set(6315, 1.0, 2590);
      bayBridge.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      this.realLandmarksGroup.add(bayBridge);
    }).catch(() => {});

    // 东海泰禾摩天轮（真实经纬度位置 + 夜景霓虹灯环）
    void loader.loadAsync('/models/ferris-wheel.glb').then((gltf) => {
      const wheel = gltf.scene;
      const y = this.terrainWater.getElevationAt(6088, 2649.4);
      wheel.position.set(6088, y, 2649.4);
      wheel.rotation.y = -0.35;
      const ringGroup = new THREE.Group();
      ringGroup.position.set(0, 35.2, 0);
      const neonPink = new THREE.MeshStandardMaterial({ color: 0xff4ecd, emissive: 0xff4ecd, emissiveIntensity: 2.2 });
      const neonBlue = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 2.0 });
      for (const zOff of [-2.4, 2.4]) {
        const r1 = new THREE.Mesh(new THREE.TorusGeometry(26.4, 0.36, 8, 64), neonPink);
        r1.position.z = zOff;
        const r2 = new THREE.Mesh(new THREE.TorusGeometry(20.5, 0.25, 8, 48), neonBlue);
        r2.position.z = zOff * 0.85;
        ringGroup.add(r1, r2);
      }
      wheel.add(ringGroup);
      this.realLandmarksGroup.add(wheel);
    }).catch(() => {});
  }

  setTimeOfDay(time: TimeOfDay) {
    this.timeOfDay = time;
    this.terrainWater.setTimeOfDay(time);
    this.osmWorld.setTimeOfDay(time);
    this.boulevard?.setTimeOfDay(time);
    updateAllFacadeMaterials(time, this.elapsed);
    const groundMat = this.groundMesh.material as THREE.MeshStandardMaterial;
    const skyMat = this.skyDome.material as THREE.MeshBasicMaterial;

    if (time === 'day') {
      this.physicalSky.visible = true;
      this.skyDome.visible = false;
      this.updatePhysicalSkyAndEnv(40, 142, 4.8, 1.7);
      // 压制白天过曝死白：降低直射+半球光与环境光叠加峰值，让古建红砖、蚝壳墙、花岗岩与阴影层次清晰锐利！
      this.scene.environmentIntensity = 0.68;
      this.renderer.toneMappingExposure = 0.80;
      this.scene.fog = new THREE.FogExp2(0xb8cde0, 0.00028);
      this.hemiLight.intensity = 0.58;
      this.hemiLight.color.setHex(0xdbeafe);
      this.sunLight.intensity = 1.48;
      this.sunLight.color.setHex(0xfff4e0);
      this.sunOffset.set(125, 175, 95);
      groundMat.color.setHex(0x5f8d5a);
      this.bloomPass.strength = 0.08;
    } else if (time === 'sunset') {
      this.physicalSky.visible = true;
      this.skyDome.visible = false;
      // 太阳移至侧后偏左低仰角 (elevation 3.2°, azimuth 8°)，使面向 +X (azimuth 90°) 的镜头呈现柔和暖金杏色晚霞而非刺眼泛白太阳核！
      this.updatePhysicalSkyAndEnv(3.2, 8, 9.2, 2.75);
      this.renderer.toneMappingExposure = 0.86;
      this.scene.fog = new THREE.FogExp2(0xd6a98a, 0.00036);
      this.hemiLight.intensity = 0.82;
      this.hemiLight.color.setHex(0xfed7aa);
      this.sunLight.intensity = 1.85;
      this.sunLight.color.setHex(0xf97316);
      this.sunOffset.set(55, 58, 165);
      groundMat.color.setHex(0x47553b);
      this.bloomPass.strength = 0.13;
    } else {
      this.physicalSky.visible = false;
      this.skyDome.visible = true;
      this.renderer.toneMappingExposure = 0.96;
      this.scene.background = new THREE.Color(0x0b1633);
      skyMat.color.setHex(0x0b1633);
      this.scene.environmentIntensity = 0.48;
      this.scene.fog = new THREE.FogExp2(0x0b1633, 0.00045);
      this.hemiLight.intensity = 0.72;
      this.hemiLight.color.setHex(0x4f6db8);
      this.sunLight.intensity = 0.65;
      this.sunLight.color.setHex(0x9ec5ff);
      this.sunOffset.set(80, 140, 60);
      groundMat.color.setHex(0x162235);
      this.bloomPass.strength = 0.48;
    }
    this.emitHud();
    this.syncWeatherToMaterials();
  }

  private syncWeatherToMaterials() {
    const w = this.audioWeather?.weather ?? 'drizzle';
    this.osmWorld.setRoadWetness(w);
    if (this.boulevard) {
      const fogHex =
        this.timeOfDay === 'day' ? 0xcbdceb : this.timeOfDay === 'sunset' ? 0xd6a98a : 0x0b1633;
      const baseDensity =
        this.timeOfDay === 'day' ? 0.00026 : this.timeOfDay === 'sunset' ? 0.00036 : 0.00045;
      const density = w === 'rain' ? baseDensity * 1.45 : baseDensity;
      const reflStrength = w === 'clear' ? 0.12 : w === 'drizzle' ? 0.74 : 0.95;
      this.boulevard.wetReflector.syncAtmosphere(fogHex, density, reflStrength);
      this.scene.fog = new THREE.FogExp2(fogHex, density);
    }
  }

  public cycleWeather(): WeatherKind {
    const next = this.audioWeather.cycleWeather();
    this.syncWeatherToMaterials();
    const label = next === 'clear' ? '☀️ 晴朗干燥路面' : next === 'drizzle' ? '🌦️ 雨后微湿水镜' : '🌧️ 刺桐阵雨天气';
    this.gameLoop.showToast(`天气已切换为：${label}`, 2.4);
    this.emitHud();
    return next;
  }

  public toggleMute(): boolean {
    const muted = this.audioWeather.toggleMute();
    this.emitHud();
    return muted;
  }

  public toggleRadio(): boolean {
    const playing = this.audioWeather.toggleRadio();
    this.gameLoop.showToast(
      playing ? '📻 已开启车载电台：FM 90.4 刺桐夜航轻音乐' : '📻 已关闭车载电台',
      2.2
    );
    this.emitHud();
    return playing;
  }

  public startRideOrder(offerId?: string) {
    const p = this.gtaController.playerGroup.position;
    const offer = this.gameLoop.startRideOrder(offerId, { x: p.x, z: p.z });
    if (offer) {
      if (this.gtaController.activeVehicle === 'walk') {
        this.gtaController.summonVehicle('car');
      }
      this.audioWeather.playChime('pickup');
    }
    this.emitHud();
  }

  public cancelRideOrder() {
    this.gameLoop.cancelRideOrder();
    this.emitHud();
  }

  public selectCarPaint(paintId: string) {
    const item = this.gameLoop.selectOrBuyCarPaint(paintId);
    if (item) {
      this.gtaController.setCarPaintColor(item.hex);
      this.audioWeather.playChime('coin');
    }
    this.emitHud();
  }

  public triggerInteract() {
    this.handleInteract();
  }

  public setVirtualKey(code: string, pressed: boolean) {
    if (pressed) {
      this.keys.add(code);
    } else {
      this.keys.delete(code);
    }
  }

  public toggleVehicleAction() {
    this.gtaController.toggleVehicle();
    this.emitHud();
  }

  public startCoastalTimeTrial() {
    if (!this.timeTrial) return;
    const sx = 5510;
    const sz = 2592.4;
    const sy = this.terrainWater.getElevationAt(sx, sz) + 0.22;
    this.gtaController.playerGroup.position.set(sx, sy, sz);
    if (this.gtaController.activeVehicle !== 'car') {
      this.gtaController.summonVehicle('car');
    }
    this.gtaController.setYaw(Math.PI / 2);
    this.cameraMode = 'gta';
    this.cameraTween = null;
    this.camera.position.set(sx - 5.35, sy + 1.64, sz);
    this.controls.target.set(sx + 5.0, sy + 1.38, sz);
    this.controls.update();
    this.timeTrial.startRace();
    this.audioWeather.playChime('pickup');
    this.gameLoop.showToast('🏁 滨海跨海极速计时赛开跑！穿过 6 座霓虹拱门冲上泉州湾跨海大桥！', 3.8);
    this.emitHud();
  }

  public cancelCoastalTimeTrial() {
    this.timeTrial?.cancelRace();
    this.gameLoop.showToast('已退出当前计时赛');
    this.emitHud();
  }

  public buyOrVisitProperty(propId: string) {
    const prop = QUANZHOU_PROPERTIES.find((p) => p.id === propId);
    if (!prop) return;
    const ok = this.gameLoop.buyProperty(prop);
    if (!ok) return;

    this.audioWeather.playChime('coin');
    // 切换步行模式进入私家古厝庭院或 86m 高空云端海景豪宅露台！
    if (this.gtaController.activeVehicle !== 'walk') {
      this.gtaController.summonVehicle('walk');
    }
    this.cameraMode = 'gta';
    this.cameraTween = null;
    // 先复位高度再采样，避免从 86m 云端豪宅传送至地面小院时沿用高空层判定
    this.gtaController.playerGroup.position.set(prop.spawnPos.x, prop.spawnPos.y, prop.spawnPos.z);
    const actualY =
      prop.spawnPos.y > 30
        ? prop.spawnPos.y
        : Math.max(prop.spawnPos.y, this.gtaController.getFloorHeight(prop.spawnPos.x, prop.spawnPos.z));
    this.gtaController.playerGroup.position.set(prop.spawnPos.x, actualY, prop.spawnPos.z);
    const yawToView = Math.atan2(
      prop.lookTarget.x - prop.spawnPos.x,
      prop.lookTarget.z - prop.spawnPos.z
    );
    this.gtaController.setYaw(yawToView);
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 22;
    this.camera.position.set(
      prop.spawnPos.x - Math.sin(yawToView) * 5.2,
      actualY + 2.6,
      prop.spawnPos.z - Math.cos(yawToView) * 5.2
    );
    this.controls.target.set(
      prop.spawnPos.x + Math.sin(yawToView) * 4,
      actualY + 1.6,
      prop.spawnPos.z + Math.cos(yawToView) * 4
    );
    this.controls.update();
    this.osmWorld.updateAround(prop.spawnPos.x, prop.spawnPos.z, 2);
    this.emitHud();
  }

  /**
   * 一键进入东海 CBD 滨海大道超跑视角（1:1 复刻参考视频：晚霞 + 湿沥青实时高楼倒影 + 龙门架绿牌 + 春笋肋柱塔 + 曲面超跑追尾）
   */
  public enterCbdDriveShowcase() {
    if (this.timeOfDay !== 'sunset') {
      this.setTimeOfDay('sunset');
    }
    const sx = 5496;
    const sz = 2592.4;
    const sy = this.terrainWater.getElevationAt(sx, sz) + 0.22;
    this.gtaController.playerGroup.position.set(sx, sy, sz);
    if (this.gtaController.activeVehicle !== 'car') {
      this.gtaController.summonVehicle('car');
    }
    this.gtaController.setYaw(Math.PI / 2);
    this.cameraMode = 'gta';
    this.cameraTween = null;
    this.controls.minDistance = 3.5;
    this.controls.maxDistance = 16;
    // 贴地微仰角电影感追尾机位（完整拍入超跑尾部、湿路面高楼倒影、跨路绿牌与 156m 春笋塔全貌）
    this.camera.fov = 58;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(sx - 5.35, sy + 1.64, sz);
    this.controls.target.set(sx + 5.0, sy + 1.38, sz);
    this.controls.update();
    this.osmWorld.updateAround(sx, sz, 2);
    this.gtaController.setExtraColliders(this.osmWorld.activeColliders);
    this.emitHud();
  }

  public getLoadedRoads(): [number, [number, number][]][] {
    return this.osmWorld.getLoadedRoads();
  }

  public getWaterPolygons(): { name: string; pts: [number, number][] }[] {
    return this.terrainWater.waterPolygons;
  }

  public setCustomWaypoint(wp: CustomWaypoint | null) {
    this.gameLoop.setCustomWaypoint(wp);
    if (wp) {
      this.audioWeather.playChime('pickup');
    }
    this.emitHud();
  }

  public serveMianxianhuBowl(customerName: string, earnedCoins: number, combo: number) {
    this.audioWeather.playChime('coin');
    this.gameLoop.rewardStallServe(customerName, earnedCoins, combo);
    this.emitHud();
  }

  private emitHud() {
    const snap = this.gameLoop.getSnapshot();
    const p = this.gtaController.playerGroup.position;
    const elev = this.terrainWater.getElevationAt(p.x, p.z);

    let navTargetDist: number | null = null;
    if (snap.activeRide) {
      const tp =
        snap.activeRide.stage === 'to_pickup'
          ? snap.activeRide.offer.pickupPos
          : snap.activeRide.offer.destPos;
      navTargetDist = Math.round(Math.hypot(tp.x - p.x, tp.z - p.z));
    } else if (snap.activeOrder) {
      navTargetDist = Math.round(
        Math.hypot(snap.activeOrder.targetPos.x - p.x, snap.activeOrder.targetPos.z - p.z)
      );
    } else if (snap.customWaypoint) {
      navTargetDist = Math.round(
        Math.hypot(snap.customWaypoint.x - p.x, snap.customWaypoint.z - p.z)
      );
    }

    this.onHudUpdate?.({
      snapshot: snap,
      cameraMode: this.cameraMode,
      aerialPreset: this.aerialPreset,
      timeOfDay: this.timeOfDay,
      isRiding: this.gtaController.isRidingScooter,
      isDrivingTank: this.gtaController.isDrivingTank,
      isDrivingWarship: this.gtaController.isDrivingWarship,
      activeVehicle: this.gtaController.activeVehicle,
      speedKmh: this.gtaController.currentSpeedKmh,
      gearLabel: this.gtaController.currentGear,
      locationLabel: getQuanzhouLocationLabel(p.x, p.z, elev),
      playerPos: { x: p.x, z: p.z },
      playerYaw: this.gtaController.playerGroup.rotation.y,
      nearbyPrompt: this.nearbyPrompt,
      weather: this.audioWeather?.weather ?? 'drizzle',
      soundMuted: this.audioWeather?.soundMuted ?? false,
      radioPlaying: this.audioWeather?.radioPlaying ?? false,
      navTargetDist,
      timeTrial: this.timeTrial
        ? this.timeTrial.getSnapshot()
        : {
            active: false,
            currentGate: 0,
            totalGates: 6,
            elapsedMs: 0,
            bestMs: null,
            lastMs: null,
            gateLabel: '',
          },
    });
  }

  public summonVehicle(kind: 'walk' | 'scooter' | 'xiaobai' | 'car' | 'tank' | 'warship') {
    const active = this.gtaController.summonVehicle(kind);
    if (this.cameraMode !== 'gta') {
      this.cameraMode = 'gta';
      this.cameraTween = null;
    }
    const p = this.gtaController.playerGroup.position;
    this.controls.target.set(p.x, p.y + 1.6, p.z);
    if (active === 'warship') {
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

  public applyProfile(next: Partial<CharacterProfile>) {
    this.gameLoop.setProfile(next);
    const snap = this.gameLoop.getSnapshot();
    this.gtaController.applyProfileAppearance(
      snap.profile.skinColor,
      snap.profile.hairColor,
      snap.profile.shirtColor,
      snap.profile.pantsColor,
      snap.currentHat
    );
  }

  public photoLandmark() {
    const p = this.gtaController.playerGroup.position;
    return this.gameLoop.photoLandmark(p.x, p.z);
  }

  public spinWheel() {
    return this.gameLoop.spinWheel();
  }

  public goFishing() {
    return this.gameLoop.goFishing();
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
      overview: { pos: [-260, 260, 420], target: [0, 10, -100] },
      kaiyuan: { pos: [-280, 105, -25], target: [-454, 22, -205] },
      weststreet: { pos: [-110, 52, 35], target: [-242, 12, -45] },
      bridge: { pos: [2920, 115, 2140], target: [3110, 18, 2320] },
      ferris: { pos: [5910, 95, 2470], target: [6088, 30, 2649] },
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

  teleportTo(x: number, z: number, label?: string, lookYaw = Math.PI) {
    if (this.gtaController.isDrivingWarship) {
      this.gtaController.summonVehicle('walk');
    }
    // 传送到古城步行老街或地标门前广场时若非驾车展示段，保持清爽步行或保留当前陆地载具但归零车速
    this.gtaController.playerGroup.position.set(x, 0, z);
    const y = this.gtaController.getFloorHeight(x, z);
    this.gtaController.playerGroup.position.set(x, y, z);
    this.gtaController.setYaw(lookYaw);
    this.osmWorld.updateAround(x, z, 2);
    this.gtaController.setExtraColliders(this.osmWorld.activeColliders);
    this.cameraMode = 'gta';
    this.cameraTween = null;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 24;
    const fx = Math.sin(lookYaw);
    const fz = Math.cos(lookYaw);
    this.camera.position.set(x - fx * 8.2, y + 3.1, z - fz * 8.2);
    this.controls.target.set(x + fx * 6.5, y + 2.3, z + fz * 6.5);
    this.controls.update();
    this.emitHud();
    if (label) {
      this.gameLoop.showToast(`⚡ 已传送至：${label}`, 2.4);
    }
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
    // 沿当前相机视线正前方 34m 处连放两簇礼花，确保车载追尾与步行第三人称视角下 100% 落入画面黄金仰角！
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    fwd.y = 0;
    if (fwd.lengthSq() < 0.01) fwd.set(0, 0, 1);
    fwd.normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);

    const cx = p.x + fwd.x * 34;
    const cz = p.z + fwd.z * 34;
    this.worldFX?.launchFirework(cx - right.x * 6, p.y, cz - right.z * 6, 13);
    this.worldFX?.launchFirework(cx + right.x * 7, p.y, cz + right.z * 7, 17);
    this.audioWeather.playChime('coin');
    this.gameLoop.showToast('🎆 在刺桐城夜空绽放了绚丽双响礼花！', 2.0);
  }

  triggerSkyLantern() {
    const p = this.gtaController.playerGroup.position;
    this.worldFX?.launchSkyLantern(p.x, p.y, p.z);
    this.gameLoop.showToast('🏮 放飞了一盏闽南祈福孔明灯！', 2.0);
  }

  private handleInteract() {
    const p = this.gtaController.playerGroup.position;

    // 1. 沿街美宜佳 24H 便利店、老字号四果汤茶铺与南音/二胡街头艺人互动
    for (const spot of QUANZHOU_STREET_SITES) {
      if (Math.hypot(p.x - spot.x, p.z - spot.z) <= spot.radius) {
        const ok = this.gameLoop.interactStreetSite(spot);
        if (ok) {
          this.audioWeather.playChime(spot.kind === 'performer' ? 'nanyin' : 'coin');
        }
        return;
      }
    }

    // 2. 西街/蟳埔古早味面线糊摆摊、开元寺紫云大殿香炉与江滨音乐喷泉互动
    if (this.worldFX) {
      for (const inter of this.worldFX.interactables) {
        const dist = Math.hypot(p.x - inter.x, p.z - inter.z);
        if (dist <= inter.radius) {
          if (inter.kind === 'mianxianhu_stall') {
            this.keys.clear();
            this.onPanelHotkey?.('stall');
            return;
          }
          if (inter.kind === 'incense') {
            this.audioWeather.playChime('nanyin');
            this.gameLoop.prayIncense();
            return;
          }
          if (inter.kind === 'fountain') {
            this.worldFX.launchFirework(inter.x, p.y, inter.z + 12);
            this.worldFX.launchFirework(inter.x - 16, p.y + 4, inter.z + 16);
            this.worldFX.launchFirework(inter.x + 16, p.y + 4, inter.z + 16);
            this.audioWeather.playChime('coin');
            this.gameLoop.showToast('🎆 江滨音乐喷泉三连盛大江景烟花绽放！');
            return;
          }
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

    for (const spot of QUANZHOU_STREET_SITES) {
      if (Math.hypot(p.x - spot.x, p.z - spot.z) <= spot.radius) {
        nextPrompt = spot.promptText;
        break;
      }
    }

    if (!nextPrompt && this.worldFX) {
      for (const inter of this.worldFX.interactables) {
        if (Math.hypot(p.x - inter.x, p.z - inter.z) <= inter.radius) {
          nextPrompt = inter.promptText;
          break;
        }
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
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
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
    } else if (e.code === 'KeyT') {
      this.keys.clear();
      this.onPanelHotkey?.('ride');
    } else if (e.code === 'KeyM') {
      this.keys.clear();
      this.onPanelHotkey?.('map');
    } else if (e.code === 'KeyR') {
      this.toggleRadio();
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
    this.gtaController.update(
      dt,
      this.keys,
      cameraYaw,
      this.cameraMode === 'gta',
      this.trafficSignals ?? undefined
    );

    if (this.cameraMode === 'gta') {
      const moved = this.gtaController.playerGroup.position.clone().sub(prevPos);
      this.camera.position.add(moved);
      const isCar = this.gtaController.activeVehicle === 'car';
      const targetYOffset = isCar ? 0.65 : 1.5;
      this.controls.target.set(
        this.gtaController.playerGroup.position.x,
        this.gtaController.playerGroup.position.y + targetYOffset,
        this.gtaController.playerGroup.position.z
      );
      if (isCar) {
        // 高速行驶动态拉伸镜头 FOV 增强速度冲击感
        const targetFov = 58 + Math.min(7, this.gtaController.currentSpeedKmh * 0.042);
        if (Math.abs(this.camera.fov - targetFov) > 0.05) {
          this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6));
          this.camera.updateProjectionMatrix();
        }
      }
    }

    const p = this.gtaController.playerGroup.position;
    if (this.gameLoop.checkDeliveryArrival(p.x, p.z)) {
      this.audioWeather.playChime('coin');
    }
    if (this.gameLoop.checkWaypointArrival(p.x, p.z)) {
      this.audioWeather.playChime('pickup');
    }
    const rideEvt = this.gameLoop.checkRideProgress(p.x, p.z, this.gtaController.currentSpeedKmh);
    if (rideEvt === 'pickup') {
      this.audioWeather.playChime('pickup');
    } else if (rideEvt === 'dropoff') {
      this.audioWeather.playChime('coin');
    }
    this.gameLoop.update(dt);
    const liveSnap = this.gameLoop.getSnapshot();
    this.gtaController.setTurboMultiplier(liveSnap.turboBuffLeft > 0 ? 1.18 : 1.0);
    this.updateNearbyPrompt();

    // 更新 3D 冲天导航光柱与车前全息 GPS 引导箭头（同时支持网约车、外卖与大地图自由标点导航）
    let navTarget: {
      x: number;
      z: number;
      groundY: number;
      kind: 'pickup' | 'dropoff' | 'delivery' | 'waypoint';
    } | null = null;
    if (liveSnap.activeRide) {
      const isPickup = liveSnap.activeRide.stage === 'to_pickup';
      const tp = isPickup ? liveSnap.activeRide.offer.pickupPos : liveSnap.activeRide.offer.destPos;
      navTarget = {
        x: tp.x,
        z: tp.z,
        groundY: this.gtaController.getFloorHeight(tp.x, tp.z),
        kind: isPickup ? 'pickup' : 'dropoff',
      };
    } else if (liveSnap.activeOrder) {
      const tp = liveSnap.activeOrder.targetPos;
      navTarget = {
        x: tp.x,
        z: tp.z,
        groundY: this.gtaController.getFloorHeight(tp.x, tp.z),
        kind: 'delivery',
      };
    } else if (liveSnap.customWaypoint) {
      const wp = liveSnap.customWaypoint;
      navTarget = {
        x: wp.x,
        z: wp.z,
        groundY: this.gtaController.getFloorHeight(wp.x, wp.z),
        kind: 'waypoint',
      };
    }
    this.navVisuals.update(this.elapsed, p, navTarget);
    this.streetSites?.update(this.elapsed);
    this.housingVisuals?.update(dt);
    this.timeTrial?.update(
      dt,
      p,
      this.gtaController.activeVehicle !== 'walk',
      (gateIdx, total) => {
        this.audioWeather.playChime('pickup');
        this.gameLoop.showToast(`⚡ 检查点 ${gateIdx}/${total} 通过！继续全速冲刺！`, 1.8);
      },
      (timeMs, isRecord, rewardCoins) => {
        this.audioWeather.playChime('coin');
        this.gameLoop.rewardTimeTrialFinish(timeMs, isRecord, rewardCoins);
      }
    );
    this.audioWeather.update(
      dt,
      this.camera.position,
      this.gtaController.activeVehicle,
      this.gtaController.currentSpeedKmh,
      this.gtaController.currentGear
    );

    const streamFocus = this.cameraMode === 'aerial' ? this.controls.target : p;
    this.skyDome.position.set(streamFocus.x, 0, streamFocus.z);
    this.physicalSky.position.set(streamFocus.x, 0, streamFocus.z);
    // 让 2048x2048 实时阴影方向光始终跟随当前玩家街区（4m 步进防阴影边缘闪烁），确保全城 14x10km 任何地标都有立体阴影！
    const snapSunX = Math.round(streamFocus.x / 4) * 4;
    const snapSunZ = Math.round(streamFocus.z / 4) * 4;
    this.sunLight.target.position.set(snapSunX, streamFocus.y, snapSunZ);
    this.sunLight.position.set(
      snapSunX + this.sunOffset.x,
      streamFocus.y + this.sunOffset.y,
      snapSunZ + this.sunOffset.z
    );
    this.sunLight.target.updateMatrixWorld();
    this.osmWorld.updateAround(streamFocus.x, streamFocus.z, 2);
    this.gtaController.setExtraColliders(this.osmWorld.activeColliders);
    this.terrainWater.update(dt);
    this.boulevard?.update(dt, this.trafficSignals ?? undefined);
    this.trafficSignals?.update(dt, {
      x: p.x,
      z: p.z,
      speedKmh: this.gtaController.currentSpeedKmh,
      inRoadVehicle:
        this.gtaController.activeVehicle === 'car' ||
        this.gtaController.activeVehicle === 'xiaobai' ||
        this.gtaController.activeVehicle === 'scooter' ||
        this.gtaController.activeVehicle === 'tank',
      onCivilWaitReward: (interName) => this.gameLoop.rewardCivilRedLightWait(interName),
      onRedLightFlash: (interName) => this.gameLoop.notifyRedLightCameraFlash(interName),
    });
    updateAllFacadeMaterials(this.timeOfDay, this.elapsed);

    this.worldFX?.update(dt, this.elapsed);
    this.controls.update();
    // 实时更新东海滨海大道湿沥青平面镜面反射（高楼、绿树、跨路绿牌与迎面来车大灯真实倒影）
    this.boulevard?.wetReflector.renderReflection(this.renderer, this.scene, this.camera);
    this.composer.render();

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.2) {
      this.hudSyncTimer = 0;
      this.emitHud();
    }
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
    this.boulevard?.dispose();
    this.worldFX?.dispose();
    this.streetscapes?.dispose();
    this.trafficSignals?.dispose();
    this.streetSites?.dispose();
    this.timeTrial?.dispose();
    this.housingVisuals?.dispose();
    this.navVisuals.dispose();
    this.audioWeather.dispose();
    if (this.envRenderTarget) this.envRenderTarget.dispose();
    this.terrainWater.dispose();
    this.osmWorld.dispose();
    this.textures.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
