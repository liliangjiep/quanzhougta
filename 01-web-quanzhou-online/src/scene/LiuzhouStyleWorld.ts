import * as THREE from 'three';
import { ArchitecturalTextures } from './ProceduralTextures';

interface FireworkBurst {
  points: THREE.Points;
  velocities: Float32Array;
  age: number;
  maxAge: number;
  origin: THREE.Vector3;
  paletteColor: THREE.Color;
}

/**
 * 打造《柳州 Online》同款大格局夜景：
 * 2km 级城市高楼天际线 + 晋江水面 + 发光跨江拱桥 + 空中霓虹大字 + 动态烟花
 */
export class LiuzhouStyleWorld {
  public readonly group = new THREE.Group();
  private waterMesh!: THREE.Mesh;
  private fireworks: FireworkBurst[] = [];
  private fireworkTimer = 0;
  private skylineMesh!: THREE.InstancedMesh;
  private skylineMat!: THREE.MeshStandardMaterial;
  private bridgeGlowMats: THREE.MeshStandardMaterial[] = [];
  private neonSignMesh!: THREE.Mesh;

  constructor(textures: ArchitecturalTextures) {
    this.group.name = 'LiuzhouStyleWorld';
    this.buildSkyline(textures);
    this.buildRiverAndEmbankment();
    this.buildGlowingArchBridge();
    this.buildNeonSkySign();
    this.buildToapiBillboard();
  }

  /**
   * 在古城核心区外围与江对岸生成 680 栋高低错落的城市夜景楼宇
   */
  private buildSkyline(textures: ArchitecturalTextures) {
    const count = 680;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.skylineMat = new THREE.MeshStandardMaterial({
      color: 0x162033,
      emissiveMap: textures.skyscraperNightEmissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.05,
      roughness: 0.55,
      metalness: 0.25,
    });

    this.skylineMesh = new THREE.InstancedMesh(geo, this.skylineMat, count);
    this.skylineMesh.castShadow = false;
    this.skylineMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    let placed = 0;
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    while (placed < count) {
      const rx = (nextRand() - 0.5) * 2100;
      const rz = (nextRand() - 0.5) * 2100;

      // 避开中心古城保护区（-280..280, -240..200）和晋江水域（z: 200..690）
      if (Math.abs(rx) < 290 && rz > -250 && rz < 210) continue;
      if (rz >= 195 && rz <= 695) continue;
      // 避开跨江大桥引桥通道
      if (Math.abs(rx) < 38 && rz > 160 && rz < 820) continue;

      const w = 14 + nextRand() * 24;
      const d = 14 + nextRand() * 24;
      // 江对岸（z > 700）与东侧新区楼更高，形成天际线层次
      const isCbd = rz > 680 || rx > 420 || rx < -420;
      const h = isCbd ? 32 + Math.pow(nextRand(), 1.6) * 115 : 14 + nextRand() * 36;

      dummy.position.set(rx, h / 2, rz);
      dummy.scale.set(w, h, d);
      dummy.rotation.y = Math.floor(nextRand() * 4) * (Math.PI / 2) + (nextRand() - 0.5) * 0.08;
      dummy.updateMatrix();
      this.skylineMesh.setMatrixAt(placed, dummy.matrix);
      placed++;
    }

    this.skylineMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.skylineMesh);
  }

  /**
   * 晋江江面与两岸发光滨江长廊
   */
  private buildRiverAndEmbankment() {
    // 水面（略带反光与深蓝夜景水色）
    const waterGeo = new THREE.PlaneGeometry(2600, 480, 32, 8);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x081b33,
      emissive: 0x051428,
      emissiveIntensity: 0.45,
      roughness: 0.12,
      metalness: 0.86,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.set(0, -0.35, 445);
    this.group.add(this.waterMesh);

    // 两岸防洪堤青蓝色/暖金色轮廓灯带
    const northLightMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.6,
    });
    const southLightMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
    });
    this.bridgeGlowMats.push(northLightMat, southLightMat);

    const northStrip = new THREE.Mesh(new THREE.BoxGeometry(2400, 0.7, 1.4), northLightMat);
    northStrip.position.set(0, 0.45, 205);
    const southStrip = new THREE.Mesh(new THREE.BoxGeometry(2400, 0.7, 1.4), southLightMat);
    southStrip.position.set(0, 0.45, 685);
    this.group.add(northStrip, southStrip);
  }

  /**
   * 柳州大桥同款：多跨发光双肋拱形跨江大桥
   */
  private buildGlowingArchBridge() {
    const bridgeGroup = new THREE.Group();
    bridgeGroup.name = 'QuanzhouGlowingBridge';

    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.6,
    });
    const neonOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xff7b29,
      emissive: 0xff6a1a,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const neonGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
    });
    const pierMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    this.bridgeGlowMats.push(neonOrangeMat, neonGoldMat);

    // 桥面长 560m（z: 170 ~ 730），宽 18m
    const bridgeLen = 560;
    const bridgeZCenter = 450;
    const deckY = 12;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(18, 1.6, bridgeLen), deckMat);
    deck.position.set(0, deckY, bridgeZCenter);
    deck.receiveShadow = true;
    bridgeGroup.add(deck);

    // 桥面两侧通长发光灯带
    for (const sideX of [-9.1, 9.1]) {
      const sideStrip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, bridgeLen), neonGoldMat);
      sideStrip.position.set(sideX, deckY + 0.6, bridgeZCenter);
      bridgeGroup.add(sideStrip);
    }

    // 3 跨大拱门（每跨 140m）
    const spanCenters = [280, 450, 620];
    for (const cz of spanCenters) {
      // 桥墩
      const pier = new THREE.Mesh(new THREE.BoxGeometry(20, deckY + 4, 5), pierMat);
      pier.position.set(0, (deckY - 2) / 2, cz - 75);
      bridgeGroup.add(pier);

      // 左右两侧发光拱肋
      for (const sideX of [-8.2, 8.2]) {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sideX, deckY, cz - 72),
          new THREE.Vector3(sideX, deckY + 26, cz - 36),
          new THREE.Vector3(sideX, deckY + 38, cz),
          new THREE.Vector3(sideX, deckY + 26, cz + 36),
          new THREE.Vector3(sideX, deckY, cz + 72),
        ]);
        const archGeo = new THREE.TubeGeometry(curve, 36, 0.85, 8, false);
        const arch = new THREE.Mesh(archGeo, neonOrangeMat);
        bridgeGroup.add(arch);

        // 竖向吊杆
        for (let s = -48; s <= 48; s += 16) {
          const t = (s + 72) / 144;
          const pt = curve.getPoint(t);
          const rodH = pt.y - deckY;
          if (rodH > 1) {
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, rodH, 6), neonGoldMat);
            rod.position.set(sideX, deckY + rodH / 2, pt.z);
            bridgeGroup.add(rod);
          }
        }
      }
    }

    // 桥面水中倒影发光带（增强柳州大桥水面倒影视觉冲击）
    const reflectGeo = new THREE.PlaneGeometry(24, 520);
    const reflectMat = new THREE.MeshBasicMaterial({
      color: 0xff7b29,
      transparent: true,
      opacity: 0.22,
    });
    const reflect = new THREE.Mesh(reflectGeo, reflectMat);
    reflect.rotation.x = -Math.PI / 2;
    reflect.position.set(0, -0.28, bridgeZCenter);
    bridgeGroup.add(reflect);

    this.group.add(bridgeGroup);
  }

  /**
   * 空中霓虹大字：「泉州 Online ✦ 刺桐城」
   */
  private buildNeonSkySign() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 1024, 256);

    ctx.shadowColor = '#ff8a3d';
    ctx.shadowBlur = 24;
    ctx.strokeStyle = '#ffd1a3';
    ctx.lineWidth = 4;
    ctx.font = 'bold 92px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText('泉州 Online · 刺桐城', 512, 118);

    ctx.fillStyle = '#fff5e6';
    ctx.fillText('泉州 Online · 刺桐城', 512, 118);

    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 14;
    ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#bae6fd';
    ctx.fillText('世遗古城 · 东西塔 · 西街 · 晋江夜游', 512, 198);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.neonSignMesh = new THREE.Mesh(new THREE.PlaneGeometry(240, 60), mat);
    this.neonSignMesh.position.set(0, 118, 560);
    this.group.add(this.neonSignMesh);
  }

  /**
   * 如果存在 ToAPIs 生成的写实店招，自动加载贴到西街口发光看板
   */
  private buildToapiBillboard() {
    const loader = new THREE.TextureLoader();
    loader.load(
      '/textures/toapi/quanzhou-shop-sign-1.png',
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        const board = new THREE.Mesh(
          new THREE.PlaneGeometry(14, 8),
          new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
        );
        board.position.set(-22, 8.5, 86);
        this.group.add(board);
      },
      undefined,
      () => {
        // 未生成 toapi 贴图时静默忽略
      }
    );
  }

  private spawnFirework() {
    const count = 90;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const origin = new THREE.Vector3(
      (Math.random() - 0.5) * 380,
      95 + Math.random() * 55,
      360 + Math.random() * 240
    );
    const palettes = [0xff6b6b, 0xfeca57, 0x48dbfb, 0xff9ff3, 0xff9f43];
    const paletteColor = new THREE.Color(palettes[Math.floor(Math.random() * palettes.length)]);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = origin.x;
      positions[i * 3 + 1] = origin.y;
      positions[i * 3 + 2] = origin.z;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 18 + Math.random() * 24;
      velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      velocities[i * 3 + 1] = Math.cos(phi) * speed;
      velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: paletteColor,
      size: 3.4,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    this.group.add(points);

    this.fireworks.push({
      points,
      velocities,
      age: 0,
      maxAge: 2.2,
      origin,
      paletteColor,
    });
  }

  setNightMode(isNight: boolean) {
    this.skylineMat.emissiveIntensity = isNight ? 1.15 : 0.05;
    this.skylineMat.color.setHex(isNight ? 0x162033 : 0xbec9d6);
    for (const m of this.bridgeGlowMats) {
      m.emissiveIntensity = isNight ? 2.0 : 0.25;
    }
    this.neonSignMesh.visible = isNight;
  }

  update(dt: number, isNight: boolean, cameraPos: THREE.Vector3) {
    // 空中霓虹大字始终微微朝向相机
    this.neonSignMesh.lookAt(cameraPos.x, this.neonSignMesh.position.y, cameraPos.z);

    if (!isNight) return;

    this.fireworkTimer += dt;
    if (this.fireworkTimer > 1.1 && this.fireworks.length < 5) {
      this.fireworkTimer = 0;
      this.spawnFirework();
    }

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
        fw.velocities[p * 3 + 1] -= 12 * dt; // 重力下落
        fw.velocities[p * 3] *= 0.985;
        fw.velocities[p * 3 + 2] *= 0.985;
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
