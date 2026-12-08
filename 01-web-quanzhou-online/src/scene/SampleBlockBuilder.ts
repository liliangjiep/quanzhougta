import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ArchitecturalTextures } from './ProceduralTextures';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SampleBlockResult {
  group: THREE.Group;
  colliders: ColliderBox[];
  emissiveMaterials: THREE.MeshStandardMaterial[];
  nightPointLights: THREE.PointLight[];
}

/**
 * 构建 1:1 零穿帮西街样板段：
 * - 一条 160m 规范街道（双车道 + 花岗岩路缘石 + 3.5m 人行道 + 路灯/树池）
 * - 一栋 1:1 精雕标杆闽南骑楼（可走进的骑楼走廊 + 玻璃橱窗室内道具 + 空调外机 + 立体瓦楞燕尾脊）
 */
export function buildWestStreetSampleBlock(textures: ArchitecturalTextures): SampleBlockResult {
  const group = new THREE.Group();
  group.name = 'WestStreetSampleBlock';

  const colliders: ColliderBox[] = [];
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const nightPointLights: THREE.PointLight[] = [];

  // ==========================================
  // 1. 严丝合缝的 160m 街道横断面
  // ==========================================
  const streetLen = 160;

  // 双车道沥青/深石板路面 (z: -5.0 ~ 5.0)
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0x2b303a,
    roughness: 0.86,
    metalness: 0.08,
  });
  const roadMesh = new THREE.Mesh(new THREE.BoxGeometry(streetLen, 0.08, 10), asphaltMat);
  roadMesh.position.set(0, -0.04, 0);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // 车道标线（中心双黄线 + 两侧白线 + 斑马线）
  const yellowLineMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.6 });
  const whiteLineMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
  for (const lz of [-0.14, 0.14]) {
    const centerLine = new THREE.Mesh(new THREE.PlaneGeometry(streetLen, 0.1), yellowLineMat);
    centerLine.rotation.x = -Math.PI / 2;
    centerLine.position.set(0, 0.01, lz);
    group.add(centerLine);
  }
  for (const lz of [-4.65, 4.65]) {
    const edgeLine = new THREE.Mesh(new THREE.PlaneGeometry(streetLen, 0.12), whiteLineMat);
    edgeLine.rotation.x = -Math.PI / 2;
    edgeLine.position.set(0, 0.01, lz);
    group.add(edgeLine);
  }
  // 斑马线
  for (const zx of [-18, 18]) {
    for (let z = -4.0; z <= 4.0; z += 0.9) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.42), whiteLineMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(zx, 0.012, z);
      group.add(stripe);
    }
  }

  // 南北两侧抬高 0.16m 的人行道 + 花岗岩路缘石
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.stoneRoadMap,
    color: 0xa8a29e,
    roughness: 0.85,
  });
  const curbMat = new THREE.MeshStandardMaterial({
    map: textures.graniteMap,
    color: 0xd6d3d1,
    roughness: 0.78,
  });

  for (const side of [-1, 1]) {
    // 人行道宽 4.2m (|z|: 5.0 ~ 9.2)
    const sw = new THREE.Mesh(new THREE.BoxGeometry(streetLen, 0.16, 4.2), sidewalkMat);
    sw.position.set(0, 0.08, side * 7.1);
    sw.receiveShadow = true;
    group.add(sw);

    // 路缘石
    const curb = new THREE.Mesh(new THREE.BoxGeometry(streetLen, 0.19, 0.28), curbMat);
    curb.position.set(0, 0.095, side * 5.14);
    curb.receiveShadow = true;
    curb.castShadow = true;
    group.add(curb);
  }

  // 街景对齐道具：复古路灯 + 行道树树池（避开标杆楼正门 x ∈ [-9, 9]）
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffc15e,
    emissiveIntensity: 1.8,
  });
  emissiveMaterials.push(bulbMat);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6840, roughness: 0.82 });

  const lampXs = [-60, -38, -14, 14, 38, 60];
  for (const lx of lampXs) {
    for (const side of [-1, 1]) {
      const lz = side * 5.65;
      const lamp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.55, 8), ironMat);
      base.position.y = 0.275;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.4, 8), ironMat);
      pole.position.y = 2.45;
      pole.castShadow = true;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.9), ironMat);
      arm.position.set(0, 4.55, -side * 0.35);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bulbMat);
      lantern.position.set(0, 4.32, -side * 0.72);
      lamp.add(base, pole, arm, lantern);
      lamp.position.set(lx, 0.16, lz);
      group.add(lamp);

      colliders.push({ minX: lx - 0.3, maxX: lx + 0.3, minZ: lz - 0.3, maxZ: lz + 0.3 });

      if (Math.abs(lx) <= 20) {
        const ptLight = new THREE.PointLight(0xffb85c, 22, 24, 1.6);
        ptLight.position.set(lx, 4.2, lz - side * 0.72);
        group.add(ptLight);
        nightPointLights.push(ptLight);
      }
    }
  }

  // 行道树与花岗岩树池
  const treeXs = [-49, -26, 26, 49];
  for (const tx of treeXs) {
    for (const side of [-1, 1]) {
      const tz = side * 5.85;
      const pit = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 1.5), curbMat);
      pit.position.set(tx, 0.27, tz);
      pit.receiveShadow = true;

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 2.8, 8), trunkMat);
      trunk.position.set(tx, 1.56, tz);
      trunk.castShadow = true;

      const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65, 1), leafMat);
      crown1.position.set(tx, 3.65, tz);
      crown1.castShadow = true;
      const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25, 1), leafMat);
      crown2.position.set(tx + 0.6, 3.25, tz - 0.4);
      crown2.castShadow = true;

      group.add(pit, trunk, crown1, crown2);
      colliders.push({ minX: tx - 0.8, maxX: tx + 0.8, minZ: tz - 0.8, maxZ: tz + 0.8 });
    }
  }

  // ==========================================
  // 2. 标杆建筑：加载 Blender 导出的写实骑楼 /models/qilou.glb
  // 严格贴齐北侧人行道外沿 (z = -9.2)
  // ==========================================
  const building = new THREE.Group();
  building.name = 'BenchmarkMinnanQilou';

  const loader = new GLTFLoader();
  loader.load(
    '/models/qilou.glb?v=2',
    (gltf) => {
      const model = gltf.scene;
      model.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });

      // 计算包围盒，精确贴齐地面 y = 0.16 与人行道外沿 z = -9.2
      const box = new THREE.Box3().setFromObject(model);
      const center = new THREE.Vector3();
      box.getCenter(center);
      model.position.x -= center.x;
      model.position.y -= box.min.y - 0.16;
      model.position.z -= box.max.z + 9.2;

      building.add(model);
    },
    undefined,
    (err) => {
      console.error('加载 qilou.glb 失败:', err);
    }
  );

  // 保留走廊 4 根立柱与后方实墙包围盒碰撞，确保可走进走廊且不穿墙
  for (const px of [-7.25, -2.4, 2.4, 7.25]) {
    colliders.push({
      minX: px - 0.36,
      maxX: px + 0.36,
      minZ: -10.0,
      maxZ: -9.2,
    });
  }
  colliders.push({ minX: -7.7, maxX: 7.7, minZ: -20.0, maxZ: -12.0 });

  group.add(building);

  return { group, colliders, emissiveMaterials, nightPointLights };
}
