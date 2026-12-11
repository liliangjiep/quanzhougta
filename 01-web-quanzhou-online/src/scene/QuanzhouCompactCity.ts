import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { createSharedGltfLoader } from './sharedGltfLoader';
import { ArchitecturalTextures } from './ProceduralTextures';
import { buildKaiyuanPagoda } from './LandmarkBuilders';
import type { ColliderBox } from './SampleBlockBuilder';

interface FountainJet {
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  phase: number;
}

interface SkyLantern {
  group: THREE.Group;
  speedY: number;
  swayPhase: number;
  age: number;
}

interface FireworkBurst {
  points: THREE.Points;
  velocities: Float32Array;
  age: number;
  maxAge: number;
}

export interface InteractablePoint {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  kind: 'stall' | 'incense' | 'fountain' | 'delivery';
}

/**
 * 紧凑型零穿帮《泉州 Online》夜景城市：
 * - 严格按坐标分区的十字主干道 + 跨江斜坡拱桥
 * - 西北区：开元寺广场（东西塔 + 烧香炉）
 * - 东北区：西街石板步行街（整齐红砖骑楼 + 面线糊摊）
 * - 中央：泉州钟楼（四柱跨路口，不挡车道）
 * - 南侧：晋江水面 + 发光拱桥 + 音乐喷泉 + 烟花/孔明灯
 * - 外围：严格避开核心区的夜景亮灯天际线
 */
export class QuanzhouCompactCity {
  public readonly group = new THREE.Group();
  public readonly colliders: ColliderBox[] = [];
  public readonly interactables: InteractablePoint[] = [];

  private fountainJets: FountainJet[] = [];
  private skyLanterns: SkyLantern[] = [];
  private fireworks: FireworkBurst[] = [];
  private neonSignMesh!: THREE.Mesh;
  private goalBeacon!: THREE.Group;
  private emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  private skyMat!: THREE.ShaderMaterial;
  private starsPoints!: THREE.Points;
  private outerSkylineMat!: THREE.MeshStandardMaterial;
  private outerPodiumMat!: THREE.MeshStandardMaterial;
  private water!: Water;
  private wheelRotor: THREE.Object3D | null = null;
  private boats: { group: THREE.Group; dir: 1 | -1; speed: number }[] = [];
  private bridgeGroup = new THREE.Group();

  constructor(textures: ArchitecturalTextures) {
    this.group.name = 'QuanzhouCompactCity';
    this.buildNightSkyDome();
    this.buildRoadsAndSidewalks(textures);
    this.buildBellTowerCenter();
    this.buildKaiyuanTemplePlaza(textures);
    this.buildWestStreetDistrict(textures);
    this.buildRiverBridgeAndFountain(textures);
    this.buildOuterSkyline(textures);
    this.buildNeonSkySign();
    this.buildGoalBeacon();
  }

  /**
   * 渐层星空夜穹（支持白天/傍晚/夜晚动态变色 + 星空粒子）
   */
  private buildNightSkyDome() {
    const skyGeo = new THREE.SphereGeometry(950, 32, 20);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x030712) },
        bottomColor: { value: new THREE.Color(0x1a284d) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          float t = pow(max(h, 0.0), 0.55);
          gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
        }
      `,
    });
    this.group.add(new THREE.Mesh(skyGeo, this.skyMat));

    const starCount = 650;
    const pos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.15 + Math.random() * 0.85);
      const r = 820;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starsPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe2e8f0, size: 2.2, transparent: true, opacity: 0.75 })
    );
    this.group.add(this.starsPoints);
  }

  /**
   * 若 public/models/ 下存在对应 .glb（且非 HTML 404 回退），则自动加载替换简模
   */
  private async tryReplaceWithGlb(url: string, targetGroup: THREE.Group, targetHeight: number) {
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
        const scale = targetHeight / size.y;
        model.scale.setScalar(scale);
      }
      const scaledBox = new THREE.Box3().setFromObject(model);
      const center = new THREE.Vector3();
      scaledBox.getCenter(center);
      model.position.x -= center.x;
      model.position.z -= center.z;
      model.position.y -= scaledBox.min.y;

      while (targetGroup.children.length > 0) {
        targetGroup.remove(targetGroup.children[0]);
      }
      targetGroup.add(model);
    } catch {
      // 未放置外部模型时静默保留内置模型
    }
  }

  /**
   * 1. 严格分区的十字主干道、人行道、草坪绿化带与路灯榕树
   */
  private buildRoadsAndSidewalks(textures: ArchitecturalTextures) {
    const roadMat = new THREE.MeshStandardMaterial({
      map: textures.asphaltRoadMap,
      color: 0x3b4252,
      roughness: 0.86,
    });
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: textures.sidewalkTileMap,
      color: 0xcbd5e1,
      roughness: 0.84,
    });
    const curbMat = new THREE.MeshStandardMaterial({
      map: textures.graniteMap,
      color: 0xd6d3d1,
      roughness: 0.78,
    });
    const grassMat = new THREE.MeshStandardMaterial({
      map: textures.grassLawnMap,
      color: 0x6ba368,
      roughness: 0.94,
    });
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });

    // 东西主干道 (z: -6 ~ 6, x: -120 ~ 120)
    const ewRoad = new THREE.Mesh(new THREE.BoxGeometry(240, 0.08, 12), roadMat);
    ewRoad.position.set(0, -0.04, 0);
    ewRoad.receiveShadow = true;
    this.group.add(ewRoad);

    // 东西人行道 + 花岗岩路缘石
    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(240, 0.16, 4), sidewalkMat);
      sw.position.set(0, 0.08, side * 8);
      sw.receiveShadow = true;
      const curb = new THREE.Mesh(new THREE.BoxGeometry(240, 0.19, 0.25), curbMat);
      curb.position.set(0, 0.095, side * 6.12);
      curb.receiveShadow = true;
      this.group.add(sw, curb);
    }

    // 南北主干道 (x: -6 ~ 6, z: -110 ~ 95) + 路缘石
    const nsRoad = new THREE.Mesh(new THREE.BoxGeometry(12, 0.08, 205), roadMat);
    nsRoad.position.set(0, -0.04, -7.5);
    nsRoad.receiveShadow = true;
    this.group.add(nsRoad);
    for (const side of [-1, 1]) {
      const nsCurb = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.19, 205), curbMat);
      nsCurb.position.set(side * 6.12, 0.095, -7.5);
      this.group.add(nsCurb);
    }

    // 东西/南北黄线 + 白色路边线 + 四向斑马线
    const ewLine = new THREE.Mesh(new THREE.PlaneGeometry(240, 0.18), lineMat);
    ewLine.rotation.x = -Math.PI / 2;
    ewLine.position.set(0, 0.01, 0);
    const nsLine = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 205), lineMat);
    nsLine.rotation.x = -Math.PI / 2;
    nsLine.position.set(0, 0.01, -7.5);
    this.group.add(ewLine, nsLine);

    for (const side of [-1, 1]) {
      const ewEdge = new THREE.Mesh(new THREE.PlaneGeometry(240, 0.12), whiteMat);
      ewEdge.rotation.x = -Math.PI / 2;
      ewEdge.position.set(0, 0.01, side * 5.6);
      this.group.add(ewEdge);
    }

    for (const zx of [-13, 13]) {
      for (let z = -4.5; z <= 4.5; z += 1.05) {
        const zStripe = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.46), whiteMat);
        zStripe.rotation.x = -Math.PI / 2;
        zStripe.position.set(zx, 0.012, z);
        this.group.add(zStripe);
      }
    }
    for (const zz of [-13, 13]) {
      for (let x = -4.5; x <= 4.5; x += 1.05) {
        const xStripe = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 3.0), whiteMat);
        xStripe.rotation.x = -Math.PI / 2;
        xStripe.position.set(x, 0.012, zz);
        this.group.add(xStripe);
      }
    }

    // 道路南侧滨江绿化草坪带 (z: 10 ~ 86) + 十字石板公园步道
    for (const gx of [-63, 63]) {
      const lawn = new THREE.Mesh(new THREE.BoxGeometry(114, 0.14, 76), grassMat);
      lawn.position.set(gx, 0.07, 48);
      lawn.receiveShadow = true;
      const walkPath = new THREE.Mesh(new THREE.BoxGeometry(114, 0.16, 4.5), sidewalkMat);
      walkPath.position.set(gx, 0.08, 48);
      walkPath.receiveShadow = true;
      this.group.add(lawn, walkPath);
    }

    // 沿东西大道与滨江大道摆放 Blender 精雕路灯与泉州大榕树
    const loader = createSharedGltfLoader();
    void loader.loadAsync('/models/street-lamp.glb').then((gltf) => {
      for (let x = -96; x <= 96; x += 24) {
        if (Math.abs(x) < 12) continue;
        for (const [lz, rotY] of [
          [-7.5, 0],
          [7.5, Math.PI],
          [94, Math.PI],
        ] as [number, number][]) {
          const lamp = gltf.scene.clone(true);
          lamp.position.set(x, 0.16, lz);
          lamp.rotation.y = rotY;
          this.group.add(lamp);
        }
      }
    }).catch(() => {});

    void loader.loadAsync('/models/banyan-tree.glb').then((gltf) => {
      for (let x = -84; x <= 84; x += 28) {
        if (Math.abs(x) < 14) continue;
        for (const tz of [18, 82]) {
          const tree = gltf.scene.clone(true);
          tree.position.set(x, 0.14, tz);
          tree.rotation.y = (x * 0.7) % (Math.PI * 2);
          tree.traverse((c) => {
            if ((c as THREE.Mesh).isMesh) c.castShadow = true;
          });
          this.group.add(tree);
        }
      }
    }).catch(() => {});

    // 南侧滨江大道 (z: 86 ~ 104, x: -120 ~ 120)
    const riverside = new THREE.Mesh(new THREE.BoxGeometry(240, 0.18, 18), sidewalkMat);
    riverside.position.set(0, 0.09, 95);
    riverside.receiveShadow = true;
    this.group.add(riverside);

    // 滨江护栏灯带（x: -120..-9 和 9..120，中间留给上桥引桥）
    const railGlowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.4,
    });
    this.emissiveMaterials.push(railGlowMat);
    for (const [rx, rw] of [
      [-64.5, 111],
      [64.5, 111],
    ]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.85, 0.4), railGlowMat);
      rail.position.set(rx, 0.6, 103.8);
      this.group.add(rail);
      this.colliders.push({
        minX: rx - rw / 2,
        maxX: rx + rw / 2,
        minZ: 103.3,
        maxZ: 104.3,
      });
    }
  }

  /**
   * 2. 十字路口中央：泉州钟楼（四柱跨在人行道角上，中间车流畅通）
   */
  private buildBellTowerCenter() {
    const tower = new THREE.Group();
    tower.name = 'QuanzhouBellTower';

    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xede8dc, roughness: 0.72 });
    const clockMat = new THREE.MeshStandardMaterial({
      color: 0xfff8e7,
      emissive: 0xffd27d,
      emissiveIntensity: 1.1,
    });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x1f5143, roughness: 0.65 });
    this.emissiveMaterials.push(clockMat);

    // 四根大柱刚好落在十字路口四角安全岛 (x=±7.2, z=±7.2)
    for (const px of [-7.2, 7.2]) {
      for (const pz of [-7.2, 7.2]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.4, 6.2, 1.4), whiteMat);
        p.position.set(px, 3.1, pz);
        p.castShadow = true;
        tower.add(p);
        this.colliders.push({
          minX: px - 0.8,
          maxX: px + 0.8,
          minZ: pz - 0.8,
          maxZ: pz + 0.8,
        });
      }
    }

    // 悬空二层钟楼楼体（y = 6.2 ~ 10.6，下方净高 6.2m 车人畅通）
    const upper = new THREE.Mesh(new THREE.BoxGeometry(15.6, 4.4, 15.6), whiteMat);
    upper.position.y = 8.4;
    upper.castShadow = true;
    tower.add(upper);

    // 四面大时钟
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.3, 24), clockMat);
      dial.rotation.x = Math.PI / 2;
      dial.rotation.z = a;
      dial.position.set(Math.sin(a) * 7.9, 8.6, Math.cos(a) * 7.9);
      tower.add(dial);
    }

    const roof = new THREE.Mesh(new THREE.ConeGeometry(12.2, 5.2, 4), roofMat);
    roof.position.y = 13.2;
    roof.rotation.y = Math.PI / 4;
    tower.add(roof);

    this.group.add(tower);
    void this.tryReplaceWithGlb('/models/bell-tower.glb', tower, 15.5);
    this.interactables.push({
      id: 'belltower',
      label: '泉州钟楼',
      x: 0,
      z: 14,
      radius: 6,
      kind: 'delivery',
    });
  }

  /**
   * 3. 西北区：开元寺广场（东西塔 + 烧香祈福炉）
   */
  private buildKaiyuanTemplePlaza(textures: ArchitecturalTextures) {
    const plazaMat = new THREE.MeshStandardMaterial({
      map: textures.graniteMap,
      color: 0x6b7280,
      roughness: 0.88,
    });
    // 广场区域 x: -138 ~ -14, z: -122 ~ -14（124m x 108m 宽阔庭院，中轴 x = -71）
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(124, 0.2, 108), plazaMat);
    plaza.position.set(-76, 0.1, -68);
    plaza.receiveShadow = true;
    this.group.add(plaza);

    // 东塔（镇国塔 48m）与西塔（仁寿塔 44m），中心距拉大到 70m
    const eastPagoda = buildKaiyuanPagoda('镇国塔（东塔）', 48, textures);
    eastPagoda.group.position.set(-36, 0.2, -68);
    const westPagoda = buildKaiyuanPagoda('仁寿塔（西塔）', 44, textures);
    westPagoda.group.position.set(-106, 0.2, -68);
    this.group.add(eastPagoda.group, westPagoda.group);
    this.emissiveMaterials.push(...eastPagoda.emissiveMats, ...westPagoda.emissiveMats);
    void this.tryReplaceWithGlb('/models/east-pagoda.glb', eastPagoda.group, 48);
    void this.tryReplaceWithGlb('/models/west-pagoda.glb', westPagoda.group, 44);

    // 双塔底座碰撞（东塔半径 8.5m，西塔混元精模底座宽 30m 碰撞半径 12.5m）
    this.colliders.push({ minX: -36 - 8.5, maxX: -36 + 8.5, minZ: -68 - 8.5, maxZ: -68 + 8.5 });
    this.colliders.push({ minX: -106 - 12.5, maxX: -106 + 12.5, minZ: -68 - 12.5, maxZ: -68 + 12.5 });
    for (const px of [-36, -106]) {
      const spot = new THREE.PointLight(0xffb347, 65, 85, 1.35);
      spot.position.set(px, 26, -48);
      this.group.add(spot);
    }

    // 烧香祈福香炉（x = -71, z = -34）
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x78350f,
      metalness: 0.65,
      roughness: 0.35,
    });
    const glowCoalMat = new THREE.MeshStandardMaterial({
      color: 0xff4500,
      emissive: 0xff5500,
      emissiveIntensity: 1.8,
    });
    this.emissiveMaterials.push(glowCoalMat);

    const censer = new THREE.Group();
    const cBase = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 0.8, 12), bronzeMat);
    cBase.position.y = 0.6;
    const cPot = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.0, 1.3, 16), bronzeMat);
    cPot.position.y = 1.65;
    const cCoal = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.15, 16), glowCoalMat);
    cCoal.position.y = 2.3;
    censer.add(cBase, cPot, cCoal);
    censer.position.set(-71, 0.2, -34);
    this.group.add(censer);
    this.colliders.push({ minX: -73, maxX: -69, minZ: -36, maxZ: -32 });

    // 开元寺山门（x = -71, z = -16）与大雄宝殿（x = -71, z = -94）
    const templeLoader = createSharedGltfLoader();
    void templeLoader.loadAsync('/models/kaiyuan-gate.glb').then((gltf) => {
      const gate = gltf.scene;
      gate.position.set(-71, 0.2, -16);
      gate.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      this.group.add(gate);
    }).catch(() => {});

    void templeLoader.loadAsync('/models/kaiyuan-hall.glb').then((gltf) => {
      const hall = gltf.scene;
      hall.position.set(-71, 0.2, -94);
      hall.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      this.group.add(hall);
    }).catch(() => {});

    // 山门左右实墙与大雄宝殿碰撞体（山门中门洞 x: -74..-68 留空可走）
    this.colliders.push({ minX: -82.5, maxX: -74.2, minZ: -20.5, maxZ: -11.5 });
    this.colliders.push({ minX: -67.8, maxX: -59.5, minZ: -20.5, maxZ: -11.5 });
    this.colliders.push({ minX: -89.0, maxX: -53.0, minZ: -105.0, maxZ: -83.0 });

    // 开元寺朱红围墙与灰瓦墙顶（围合 124m x 108m 宽阔庭院）
    const wallRedMat = new THREE.MeshStandardMaterial({ color: 0x922b21, roughness: 0.8 });
    const wallCapMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.85 });
    const wallSegments: { x: number; z: number; w: number; d: number }[] = [
      { x: -106.25, z: -14.6, w: 63.5, d: 0.8 },  // 南墙左段
      { x: -40.75, z: -14.6, w: 53.5, d: 0.8 },   // 南墙右段
      { x: -138.0, z: -68.0, w: 0.8, d: 108.0 },  // 西墙
      { x: -14.0, z: -68.0, w: 0.8, d: 108.0 },   // 东墙
      { x: -76.0, z: -122.0, w: 124.8, d: 0.8 },  // 北墙
    ];
    for (const seg of wallSegments) {
      const wMesh = new THREE.Mesh(new THREE.BoxGeometry(seg.w, 3.2, seg.d), wallRedMat);
      wMesh.position.set(seg.x, 1.8, seg.z);
      wMesh.castShadow = true;
      wMesh.receiveShadow = true;
      const capMesh = new THREE.Mesh(new THREE.BoxGeometry(seg.w + 0.3, 0.35, seg.d + 0.3), wallCapMat);
      capMesh.position.set(seg.x, 3.55, seg.z);
      this.group.add(wMesh, capMesh);
      this.colliders.push({
        minX: seg.x - seg.w * 0.5,
        maxX: seg.x + seg.w * 0.5,
        minZ: seg.z - seg.d * 0.5,
        maxZ: seg.z + seg.d * 0.5,
      });
    }

    this.interactables.push({
      id: 'kaiyuan_incense',
      label: '开元寺祈福香炉',
      x: -71,
      z: -30,
      radius: 4.5,
      kind: 'incense',
    });
    this.interactables.push({
      id: 'kaiyuan_gate',
      label: '开元寺山门口',
      x: -71,
      z: -11.5,
      radius: 5.5,
      kind: 'delivery',
    });
  }

  /**
   * 4. 东北区：西街石板步行街（整齐排列的红砖骑楼 + 面线糊摊）
   */
  private buildWestStreetDistrict(textures: ArchitecturalTextures) {
    const streetFloor = new THREE.Mesh(
      new THREE.BoxGeometry(88, 0.2, 82),
      new THREE.MeshStandardMaterial({
        map: textures.stoneRoadMap,
        color: 0x57534e,
        roughness: 0.88,
      })
    );
    streetFloor.position.set(58, 0.1, -55);
    streetFloor.receiveShadow = true;
    this.group.add(streetFloor);

    const brickMat = new THREE.MeshStandardMaterial({
      map: textures.redBrickMap,
      bumpMap: textures.redBrickBump,
      bumpScale: 0.14,
      roughness: 0.82,
    });
    const facadeMat = new THREE.MeshStandardMaterial({
      map: textures.facadeDayMap,
      emissiveMap: textures.facadeNightEmissive,
      emissive: new THREE.Color(0xffc978),
      emissiveIntensity: 1.05,
      color: 0xe7e0d4,
    });
    const tileMat = new THREE.MeshStandardMaterial({
      map: textures.greyTileMap,
      color: 0x374151,
      roughness: 0.85,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xff4522,
      emissiveIntensity: 1.6,
    });
    this.emissiveMaterials.push(facadeMat, lanternMat);

    // 沿步行街 (z = -50) 北排 (z = -68) 和南排 (z = -32) 整齐各摆 4 栋精雕骑楼，绝对不挡路！
    const qilouSlots: { bx: number; bz: number; rotY: number }[] = [];
    const xList = [26, 46, 66, 86];
    for (const bx of xList) {
      for (const bz of [-68, -32]) {
        const rotY = bz < -50 ? 0 : Math.PI;
        qilouSlots.push({ bx, bz, rotY });
        this.colliders.push({
          minX: bx - 7.7,
          maxX: bx + 7.7,
          minZ: bz - 6.2,
          maxZ: bz + 6.2,
        });
      }
    }

    // 异步加载 Blender 精雕版 west-qilou.glb 并克隆摆放到 8 个槽位
    void createSharedGltfLoader().loadAsync('/models/west-qilou.glb').then((gltf) => {
      for (const slot of qilouSlots) {
        const clone = gltf.scene.clone(true);
        clone.position.set(slot.bx, 0.2, slot.bz);
        clone.rotation.y = slot.rotY;
        clone.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        this.group.add(clone);
      }
    }).catch(() => {
      // 兜底保留简化建筑
      for (const slot of qilouSlots) {
        const house = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(15, 7.6, 12), brickMat);
        body.position.y = 3.8;
        const win = new THREE.Mesh(new THREE.BoxGeometry(15.1, 4.2, 12.1), facadeMat);
        win.position.y = 4.6;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(10.8, 3.0, 4), tileMat);
        roof.position.y = 9.1;
        roof.rotation.y = Math.PI / 4;
        const l1 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), lanternMat);
        l1.position.set(-4, 3.2, slot.bz < -50 ? 6.4 : -6.4);
        const l2 = l1.clone();
        l2.position.x = 4;
        house.add(body, win, roof, l1, l2);
        house.position.set(slot.bx, 0.2, slot.bz);
        this.group.add(house);
      }
    });

    // 西街面线糊外卖摊位（x = 24, z = -49）
    const stall = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
    const cart = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 1.5), woodMat);
    cart.position.y = 0.75;
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.15, 2.2),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, emissive: 0x7f1d1d, emissiveIntensity: 0.5 })
    );
    canopy.position.y = 2.65;
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.4, 0.45, 14),
      new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.8 })
    );
    pot.position.set(-0.6, 1.5, 0);
    stall.add(cart, canopy, pot);
    stall.position.set(24, 0.2, -49);
    this.group.add(stall);
    this.colliders.push({ minX: 22.2, maxX: 25.8, minZ: -50, maxZ: -48 });

    this.interactables.push({
      id: 'west_street_stall',
      label: '西街面线糊摊（接外卖单）',
      x: 24,
      z: -45,
      radius: 4.5,
      kind: 'stall',
    });
  }

  /**
   * 5. 晋江水域（Three.js 官方 Water 实时波浪镜面反射 + 夜游船 + 石砌堤岸）+ 晋江大桥 + 音乐喷泉 + 对岸摩天轮与 CBD
   */
  private buildRiverBridgeAndFountain(textures: ArchitecturalTextures) {
    const waterGeo = new THREE.PlaneGeometry(1800, 236);
    this.water = new Water(waterGeo, {
      textureWidth: 1024,
      textureHeight: 1024,
      waterNormals: textures.waterNormalMap,
      sunDirection: new THREE.Vector3(0.45, 0.5, 0.55),
      sunColor: 0xbae6fd,
      waterColor: 0x0f3b78,
      distortionScale: 2.8,
      fog: true,
    });
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.set(0, -0.32, 222);
    this.group.add(this.water);

    // 江面加载 1 艘现代军舰 + 2 艘观光游船东西向缓缓航行
    const boatLoader = createSharedGltfLoader();
    void boatLoader.loadAsync('/models/warship.glb').then((gltf) => {
      const ship = gltf.scene;
      ship.position.set(-75, -0.35, 255);
      this.group.add(ship);
      this.boats.push({ group: ship, dir: 1, speed: 4.5 });
    }).catch(() => {});

    void boatLoader.loadAsync('/models/cruise-boat.glb').then((gltf) => {
      for (const [bx, bz, dir] of [
        [-110, 152, 1],
        [95, 198, -1],
      ] as [number, number, 1 | -1][]) {
        const boat = gltf.scene.clone(true);
        boat.position.set(bx, -0.32, bz);
        if (dir === -1) boat.rotation.y = Math.PI;
        this.group.add(boat);
        this.boats.push({ group: boat, dir, speed: 7.0 });
      }
    }).catch(() => {});

    // 南岸加载「泉州之眼」巨型摩天轮（含霓虹灯环与夜景自发光）与 4 栋滨江 CBD 地标写字楼
    const riversideLoader = createSharedGltfLoader();
    void riversideLoader.loadAsync('/models/ferris-wheel.glb').then((gltf) => {
      const wheel = gltf.scene;
      wheel.position.set(115, 0, 365);
      wheel.rotation.y = -0.35;
      wheel.traverse((c) => {
        const mesh = c as THREE.Mesh;
        if (mesh.isMesh && mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            const std = m as THREE.MeshStandardMaterial;
            if (std && 'emissive' in std) {
              if (std.map) std.emissiveMap = std.map;
              std.emissive = new THREE.Color(0xffffff);
              std.emissiveIntensity = 0.45;
              this.emissiveMaterials.push(std);
            }
          }
        }
        if (c.name === 'Wheel_Rotor') {
          this.wheelRotor = c;
        }
      });

      // 为摩天轮添加双环彩色霓虹灯带与 24 颗发光灯珠
      const lightRingGroup = new THREE.Group();
      lightRingGroup.position.set(0, 35.2, 0);
      const outerNeonMat = new THREE.MeshStandardMaterial({
        color: 0xff4ecd,
        emissive: 0xff4ecd,
        emissiveIntensity: 2.2,
      });
      const innerNeonMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 2.0,
      });
      this.emissiveMaterials.push(outerNeonMat, innerNeonMat);

      for (const zOff of [-2.4, 2.4]) {
        const outerRing = new THREE.Mesh(new THREE.TorusGeometry(26.4, 0.36, 8, 64), outerNeonMat);
        outerRing.position.z = zOff;
        const innerRing = new THREE.Mesh(new THREE.TorusGeometry(20.5, 0.25, 8, 48), innerNeonMat);
        innerRing.position.z = zOff * 0.85;
        lightRingGroup.add(outerRing, innerRing);
      }

      const bulbColors = [0xff4ecd, 0x38bdf8, 0xfbbf24, 0x34d399];
      const bulbMats = bulbColors.map((col) => {
        const mat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 2.6,
        });
        this.emissiveMaterials.push(mat);
        return mat;
      });
      const bulbGeo = new THREE.SphereGeometry(0.42, 8, 8);
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        const bulb = new THREE.Mesh(bulbGeo, bulbMats[i % bulbMats.length]);
        bulb.position.set(Math.cos(ang) * 26.4, Math.sin(ang) * 26.4, 0);
        lightRingGroup.add(bulb);
      }

      const hubGlow = new THREE.PointLight(0xff7ce5, 160, 140, 1.2);
      hubGlow.position.set(0, 0, 8);
      const hubGlowBack = new THREE.PointLight(0x38bdf8, 120, 140, 1.2);
      hubGlowBack.position.set(0, 0, -8);
      lightRingGroup.add(hubGlow, hubGlowBack);

      wheel.add(lightRingGroup);
      if (!this.wheelRotor) {
        this.wheelRotor = lightRingGroup;
      }
      this.group.add(wheel);
    }).catch(() => {});

    void riversideLoader.loadAsync('/models/cbd-tower.glb').then((gltf) => {
      const cbdPlacements: [number, number, number][] = [
        [-95, 378, 1.0],
        [-50, 388, 1.25],
        [54, 385, 1.15],
        [172, 382, 0.92],
      ];
      for (const [cx, cz, scale] of cbdPlacements) {
        const clone = gltf.scene.clone(true);
        clone.position.set(cx, 0, cz);
        clone.scale.setScalar(scale);
        this.group.add(clone);
      }
    }).catch(() => {});

    // 南北花岗岩斜坡防洪堤（避免水岸生硬断层）
    const bankMat = new THREE.MeshStandardMaterial({
      map: textures.graniteMap,
      color: 0x9ca3af,
      roughness: 0.85,
    });
    const northBank = new THREE.Mesh(new THREE.BoxGeometry(1800, 1.4, 3.2), bankMat);
    northBank.position.set(0, -0.2, 105.2);
    northBank.rotation.x = 0.35;
    const southBank = new THREE.Mesh(new THREE.BoxGeometry(1800, 1.8, 4.0), bankMat);
    southBank.position.set(0, -0.1, 339.0);
    southBank.rotation.x = -0.35;
    this.group.add(northBank, southBank);

    // 跨江大桥：优先加载 Blender 精雕版 /models/bridge.glb
    this.bridgeGroup.position.set(0, 0, 92);
    this.group.add(this.bridgeGroup);
    void createSharedGltfLoader().loadAsync('/models/bridge.glb').then((gltf) => {
      const m = gltf.scene;
      m.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      this.bridgeGroup.add(m);
    }).catch(() => {});

    // 桥下水中倒影发光带
    const reflect = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 200),
      new THREE.MeshBasicMaterial({ color: 0xff7b29, transparent: true, opacity: 0.18 })
    );
    reflect.rotation.x = -Math.PI / 2;
    reflect.position.set(0, -0.27, 218);
    this.group.add(reflect);

    // 精雕音乐喷泉（位于东侧江面 x = 58, z = 128）：三层花岗岩水池台座 + 射灯 + 40 根交叉/主副水柱
    const fountainGroup = new THREE.Group();
    fountainGroup.position.set(58, -0.2, 128);
    const poolGranite = new THREE.MeshStandardMaterial({
      map: textures.graniteMap,
      color: 0xb0b8c2,
      roughness: 0.8,
    });
    const poolOuter = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 15.2, 0.9, 32), poolGranite);
    poolOuter.position.y = 0.25;
    const poolMid = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.0, 1.2, 28), poolGranite);
    poolMid.position.y = 0.55;
    const poolCore = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 1.6, 20), poolGranite);
    poolCore.position.y = 0.8;
    fountainGroup.add(poolOuter, poolMid, poolCore);

    // 环形水下七彩射灯座
    const fPalette = [0x38bdf8, 0xa855f7, 0xf43f5e, 0x22d3ee, 0xfacc15];
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const col = fPalette[i % fPalette.length];
      const lampMat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 2.0,
      });
      this.emissiveMaterials.push(lampMat);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 0.25, 8), lampMat);
      lamp.position.set(Math.cos(ang) * 12.6, 0.72, Math.sin(ang) * 12.6);
      fountainGroup.add(lamp);
    }
    this.group.add(fountainGroup);

    // 喷泉水柱：中心主水柱 + 中圈 14 根斜水拱 + 外圈 24 根律动水柱
    const makeJet = (bx: number, bz: number, rTop: number, rBot: number, col: number, phase: number, tiltX = 0, tiltZ = 0) => {
      const jetMat = new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: col,
        emissiveIntensity: 1.45,
        transparent: true,
        opacity: 0.82,
      });
      this.emissiveMaterials.push(jetMat);
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, 1, 8), jetMat);
      jet.position.set(bx, 0.5, bz);
      jet.rotation.set(tiltX, 0, tiltZ);
      this.group.add(jet);
      this.fountainJets.push({ mesh: jet, baseX: bx, baseZ: bz, phase });
    };

    makeJet(58, 128, 0.35, 0.85, 0x38bdf8, 0);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      makeJet(
        58 + Math.cos(a) * 6.8,
        128 + Math.sin(a) * 6.8,
        0.16,
        0.38,
        fPalette[i % fPalette.length],
        i * 0.55,
        Math.sin(a) * 0.22,
        -Math.cos(a) * 0.22
      );
    }
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      makeJet(
        58 + Math.cos(a) * 12.6,
        128 + Math.sin(a) * 12.6,
        0.14,
        0.34,
        fPalette[(i + 2) % fPalette.length],
        i * 0.35
      );
    }

    this.interactables.push({
      id: 'fountain_plaza',
      label: '音乐喷泉观景台',
      x: 58,
      z: 98,
      radius: 6,
      kind: 'fountain',
    });
    this.interactables.push({
      id: 'bridge_north',
      label: '跨江大桥桥头',
      x: 0,
      z: 90,
      radius: 5.5,
      kind: 'delivery',
    });
    this.interactables.push({
      id: 'bridge_center',
      label: '跨江大桥中心观景台',
      x: 0,
      z: 218,
      radius: 6.5,
      kind: 'delivery',
    });
  }

  /**
   * 6. 远景三段式现代大厦群（裙楼底座 + 玻璃幕墙主楼 + 屋顶塔冠/女儿墙）
   */
  private buildOuterSkyline(textures: ArchitecturalTextures) {
    const count = 360;
    this.outerSkylineMat = new THREE.MeshStandardMaterial({
      color: 0x3b4c6b,
      emissiveMap: textures.skyscraperNightEmissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.05,
      roughness: 0.35,
      metalness: 0.45,
    });
    this.outerPodiumMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.8,
    });

    const towerInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.outerSkylineMat, count);
    const podiumInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.outerPodiumMat, count);
    const crownInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.outerPodiumMat, count);
    const dummy = new THREE.Object3D();

    let placed = 0;
    let seed = 2026;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    while (placed < count) {
      const rx = (rand() - 0.5) * 1400;
      const rz = (rand() - 0.5) * 1400;
      if (Math.abs(rx) < 160 && rz > -145 && rz < 110) continue;
      if (rx > -195 && rx < 0 && rz > -185 && rz < 110) continue;
      if (rz >= 98 && rz <= 355) continue;
      if (Math.abs(rx) < 22) continue;

      const w = 15 + rand() * 20;
      const d = 15 + rand() * 20;
      const h = rz > 350 ? 36 + Math.pow(rand(), 1.5) * 95 : 18 + rand() * 45;
      const rotY = Math.floor(rand() * 4) * (Math.PI / 2);

      // 裙楼底座
      dummy.position.set(rx, 3.0, rz);
      dummy.scale.set(w * 1.18, 6.0, d * 1.18);
      dummy.rotation.y = rotY;
      dummy.updateMatrix();
      podiumInst.setMatrixAt(placed, dummy.matrix);

      // 主塔楼
      dummy.position.set(rx, 6.0 + (h - 6.0) * 0.5, rz);
      dummy.scale.set(w, h - 6.0, d);
      dummy.updateMatrix();
      towerInst.setMatrixAt(placed, dummy.matrix);

      // 屋顶女儿墙/塔冠
      dummy.position.set(rx, h + 1.4, rz);
      dummy.scale.set(w * 0.62, 2.8, d * 0.62);
      dummy.updateMatrix();
      crownInst.setMatrixAt(placed, dummy.matrix);

      placed++;
    }
    podiumInst.instanceMatrix.needsUpdate = true;
    towerInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    this.group.add(podiumInst, towerInst, crownInst);
  }

  private buildNeonSkySign() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 220;
    const ctx = canvas.getContext('2d')!;
    ctx.shadowColor = '#ff8a3d';
    ctx.shadowBlur = 22;
    ctx.strokeStyle = '#ffd1a3';
    ctx.lineWidth = 4;
    ctx.font = 'bold 88px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText('泉州 Online · 刺桐城', 512, 95);
    ctx.fillStyle = '#fff5e6';
    ctx.fillText('泉州 Online · 刺桐城', 512, 95);

    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 12;
    ctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#bae6fd';
    ctx.fillText('开元寺 · 西街 · 钟楼 · 音乐喷泉', 512, 168);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.neonSignMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 39),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false })
    );
    this.neonSignMesh.position.set(0, 88, 290);
    this.group.add(this.neonSignMesh);
  }

  private buildGoalBeacon() {
    this.goalBeacon = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 55, 16, 1, true), beamMat);
    beam.position.y = 27.5;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.8, 2.5, 24),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.25;
    this.goalBeacon.add(beam, ring);
    this.goalBeacon.visible = false;
    this.group.add(this.goalBeacon);
  }

  setDeliveryTarget(pos: { x: number; y: number; z: number } | null) {
    if (!pos) {
      this.goalBeacon.visible = false;
      return;
    }
    this.goalBeacon.visible = true;
    this.goalBeacon.position.set(pos.x, pos.y, pos.z);
  }

  /**
   * 玩家放烟花 (G 键)
   */
  launchFirework(nearX: number, nearZ: number) {
    const count = 85;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const ox = nearX + (Math.random() - 0.5) * 40;
    const oy = 48 + Math.random() * 28;
    const oz = Math.max(nearZ + 25, 125) + Math.random() * 45;
    const palettes = [0xff6b6b, 0xfeca57, 0x48dbfb, 0xff9ff3, 0xff9f43];
    const col = palettes[Math.floor(Math.random() * palettes.length)];

    for (let i = 0; i < count; i++) {
      positions[i * 3] = ox;
      positions[i * 3 + 1] = oy;
      positions[i * 3 + 2] = oz;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = 14 + Math.random() * 18;
      velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * spd;
      velocities[i * 3 + 1] = Math.cos(phi) * spd;
      velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * spd;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: col,
      size: 3.0,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    this.group.add(points);
    this.fireworks.push({ points, velocities, age: 0, maxAge: 2.2 });
  }

  /**
   * 玩家放孔明灯 (L 键)
   */
  launchSkyLantern(x: number, z: number) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.3, 0.9, 8),
      new THREE.MeshStandardMaterial({
        color: 0xffedd5,
        emissive: 0xff7b29,
        emissiveIntensity: 2.2,
      })
    );
    g.add(body);
    g.position.set(x, 2.2, z);
    this.group.add(g);
    this.skyLanterns.push({
      group: g,
      speedY: 2.6 + Math.random() * 1.2,
      swayPhase: Math.random() * Math.PI * 2,
      age: 0,
    });
  }

  setTimeOfDay(time: 'day' | 'sunset' | 'night') {
    const waterUniforms = this.water.material.uniforms;
    if (time === 'day') {
      this.skyMat.uniforms.topColor.value.setHex(0x38bdf8);
      this.skyMat.uniforms.bottomColor.value.setHex(0xe0f2fe);
      this.starsPoints.visible = false;
      this.neonSignMesh.visible = false;
      this.outerSkylineMat.emissiveIntensity = 0.04;
      this.outerSkylineMat.color.setHex(0x94a3b8);
      this.outerPodiumMat.color.setHex(0xcbd5e1);
      waterUniforms['waterColor'].value.setHex(0x0284c7);
      waterUniforms['sunColor'].value.setHex(0xffffff);
      waterUniforms['sunDirection'].value.set(0.5, 0.7, 0.4).normalize();
      for (const m of this.emissiveMaterials) m.emissiveIntensity = 0.12;
    } else if (time === 'sunset') {
      this.skyMat.uniforms.topColor.value.setHex(0x312e81);
      this.skyMat.uniforms.bottomColor.value.setHex(0xf97316);
      this.starsPoints.visible = false;
      this.neonSignMesh.visible = true;
      this.outerSkylineMat.emissiveIntensity = 0.55;
      this.outerSkylineMat.color.setHex(0x334155);
      this.outerPodiumMat.color.setHex(0x475569);
      waterUniforms['waterColor'].value.setHex(0x1d4ed8);
      waterUniforms['sunColor'].value.setHex(0xfdba74);
      waterUniforms['sunDirection'].value.set(-0.7, 0.25, 0.5).normalize();
      for (const m of this.emissiveMaterials) m.emissiveIntensity = 0.9;
    } else {
      this.skyMat.uniforms.topColor.value.setHex(0x030712);
      this.skyMat.uniforms.bottomColor.value.setHex(0x1a284d);
      this.starsPoints.visible = true;
      this.neonSignMesh.visible = true;
      this.outerSkylineMat.emissiveIntensity = 1.05;
      this.outerSkylineMat.color.setHex(0x162033);
      this.outerPodiumMat.color.setHex(0x1e293b);
      waterUniforms['waterColor'].value.setHex(0x0f3b78);
      waterUniforms['sunColor'].value.setHex(0xbae6fd);
      waterUniforms['sunDirection'].value.set(0.45, 0.5, 0.55).normalize();
      for (const m of this.emissiveMaterials) m.emissiveIntensity = 1.5;
    }
  }

  update(dt: number, elapsed: number, cameraPos: THREE.Vector3) {
    this.neonSignMesh.lookAt(cameraPos.x, this.neonSignMesh.position.y, cameraPos.z);

    // 推进 Three.js Water 波浪动画
    this.water.material.uniforms['time'].value += dt * 0.55;

    // 泉州之眼摩天轮缓缓自转
    if (this.wheelRotor) {
      this.wheelRotor.rotation.z += dt * 0.08;
    }

    // 晋江夜游船航行
    for (const b of this.boats) {
      b.group.position.x += b.dir * b.speed * dt;
      if (b.dir === 1 && b.group.position.x > 260) b.group.position.x = -260;
      if (b.dir === -1 && b.group.position.x < -260) b.group.position.x = 260;
    }

    // 音乐喷泉律动
    for (const f of this.fountainJets) {
      const h = 4 + Math.abs(Math.sin(elapsed * 2.4 + f.phase)) * 18;
      f.mesh.scale.set(1, h, 1);
      f.mesh.position.y = h / 2;
    }

    // 孔明灯缓缓升空
    for (let i = this.skyLanterns.length - 1; i >= 0; i--) {
      const l = this.skyLanterns[i];
      l.age += dt;
      l.group.position.y += l.speedY * dt;
      l.group.position.x += Math.sin(elapsed * 1.2 + l.swayPhase) * 0.6 * dt;
      if (l.age > 24) {
        this.group.remove(l.group);
        this.skyLanterns.splice(i, 1);
      }
    }

    // 烟花物理下落
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const fw = this.fireworks[i];
      fw.age += dt;
      if (fw.age >= fw.maxAge) {
        this.group.remove(fw.points);
        fw.points.geometry.dispose();
        (fw.points.material as THREE.Material).dispose();
        this.fireworks.splice(i, 1);
        continue;
      }
      const posAttr = fw.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let p = 0; p < posAttr.count; p++) {
        fw.velocities[p * 3 + 1] -= 10 * dt;
        posAttr.setXYZ(
          p,
          posAttr.getX(p) + fw.velocities[p * 3] * dt,
          posAttr.getY(p) + fw.velocities[p * 3 + 1] * dt,
          posAttr.getZ(p) + fw.velocities[p * 3 + 2] * dt
        );
      }
      posAttr.needsUpdate = true;
      (fw.points.material as THREE.PointsMaterial).opacity = 1 - fw.age / fw.maxAge;
    }
  }
}
