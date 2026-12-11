import * as THREE from 'three';

export interface FacadeShaderUniforms {
  uNightMix: { value: number };
  uTime: { value: number };
  uEnableGroundShop: { value: number };
  uTint: { value: THREE.Color };
}

export interface FacadeInteriorMaterialHandle {
  material: THREE.MeshPhysicalMaterial;
  uniforms: FacadeShaderUniforms;
}

const activeHandles: FacadeInteriorMaterialHandle[] = [];

/**
 * 同步全局所有 3D 假室内幕墙材质的昼夜发光强度与时间
 */
export function updateAllFacadeMaterials(timeOfDay: 'day' | 'sunset' | 'night', elapsed = 0) {
  const nightMix = timeOfDay === 'day' ? 0.24 : timeOfDay === 'sunset' ? 0.74 : 1.0;
  for (const h of activeHandles) {
    h.uniforms.uNightMix.value = nightMix;
    h.uniforms.uTime.value = elapsed;
  }
}

/**
 * 对标《网上南宁》NativeMaterialRegistry 的 3D 假室内视差幕墙着色器 (Interior Mapping)：
 * - 切线空间 Ray-Box 实时投射 3.6m 进深 3D 虚拟房间（天花板发光 LED 灯盘、冷暖隔墙、办公桌剪影、随机百叶窗）
 * - 0.22m 窗框凹陷视差 + 立体银白铝合金竖挺与深蓝灰层间梁带
 * - 可选底层 (y < 5.2m) 自动切换通透落地商铺/大堂暖光门厅与门头招牌灯带
 * - 外层叠加钢化玻璃 Fresnel 物理天空环境反射
 */
export function createFacadeInteriorMaterial(opts?: {
  tintHex?: number;
  enableGroundShop?: boolean;
  envMapIntensity?: number;
}): FacadeInteriorMaterialHandle {
  const uniforms: FacadeShaderUniforms = {
    uNightMix: { value: 0.78 },
    uTime: { value: 0 },
    uEnableGroundShop: { value: opts?.enableGroundShop ? 1.0 : 0.0 },
    uTint: { value: new THREE.Color(opts?.tintHex ?? 0x2b5b84) },
  };

  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0.35,
    clearcoat: 0.92,
    clearcoatRoughness: 0.06,
    envMapIntensity: opts?.envMapIntensity ?? 1.45,
  });

  material.customProgramCacheKey = () =>
    `qz_facade_interior_v2_${opts?.enableGroundShop ? 'shop' : 'pure'}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNightMix = uniforms.uNightMix;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uEnableGroundShop = uniforms.uEnableGroundShop;
    shader.uniforms.uTint = uniforms.uTint;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vQzWorldPos;
        varying vec3 vQzWorldNorm;
        varying vec3 vQzFacadeT;
        varying vec3 vQzFacadeB;
        varying vec2 vQzFacadeUv;`
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vQzFacadeUv = uv;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 qzWp = modelMatrix * vec4(transformed, 1.0);
        vQzWorldPos = qzWp.xyz;
        vec3 qzWn = normalize(mat3(modelMatrix) * objectNormal);
        vQzWorldNorm = qzWn;
        vec3 qzUp = vec3(0.0, 1.0, 0.0);
        vec3 qzT = cross(qzUp, qzWn);
        float qzTLen = length(qzT);
        vQzFacadeT = qzTLen > 1e-4 ? (qzT / qzTLen) : vec3(1.0, 0.0, 0.0);
        vQzFacadeB = normalize(cross(qzWn, vQzFacadeT));`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uNightMix;
        uniform float uTime;
        uniform float uEnableGroundShop;
        uniform vec3 uTint;
        varying vec3 vQzWorldPos;
        varying vec3 vQzWorldNorm;
        varying vec3 vQzFacadeT;
        varying vec3 vQzFacadeB;
        varying vec2 vQzFacadeUv;

        float qzHash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        vec3 qzTraceOfficeRoom(vec2 paneUv, vec3 rd, vec2 cellId, float isShopFloor) {
          float depth = isShopFloor > 0.5 ? 1.25 : 0.88;
          float tBack = depth / rd.z;
          float tX = ((rd.x > 0.0 ? (1.0 - paneUv.x) : -paneUv.x)) / (abs(rd.x) + 1e-4);
          float tY = ((rd.y > 0.0 ? (1.0 - paneUv.y) : -paneUv.y)) / (abs(rd.y) + 1e-4);
          float tHit = min(tBack, min(tX, tY));
          vec3 hit = vec3(paneUv, 0.0) + rd * tHit;

          // 相邻双开间共享同一间办公室概率，避免碎棋盘格感
          vec2 suiteId = vec2(floor(cellId.x * 0.5), cellId.y);
          float hRoom = qzHash12(suiteId + vec2(3.7, 9.1));
          float hFloor = qzHash12(vec2(cellId.y, 17.3));
          float hColor = qzHash12(suiteId + vec2(41.2, 12.8));

          // 室内色温：暖白高管办公室 / 日光白研发层 / 冰蓝会议室
          vec3 warmLight = vec3(1.0, 0.85, 0.60);
          vec3 coolLight = vec3(0.78, 0.91, 1.0);
          vec3 neutralLight = vec3(0.96, 0.95, 0.90);
          vec3 roomTone = hColor < 0.45 ? warmLight : (hColor < 0.82 ? neutralLight : coolLight);
          if (isShopFloor > 0.5) {
            roomTone = mix(vec3(1.0, 0.83, 0.55), vec3(1.0, 0.93, 0.80), hColor);
          }

          vec3 surfCol = vec3(0.10, 0.14, 0.20);
          float lightPanel = 0.0;

          if (abs(tHit - tY) < 1e-3) {
            if (rd.y > 0.0) {
              // 仰视天花板：2x2 嵌入式发光 LED 格栅灯盘（从马路低机位仰看摩天楼最核心的真实细节！）
              vec2 cGrid = fract(hit.xz * vec2(2.0, 2.2));
              float padX = smoothstep(0.16, 0.22, cGrid.x) * (1.0 - smoothstep(0.78, 0.84, cGrid.x));
              float padZ = smoothstep(0.18, 0.25, cGrid.y) * (1.0 - smoothstep(0.75, 0.82, cGrid.y));
              lightPanel = padX * padZ;
              surfCol = mix(vec3(0.24, 0.28, 0.34), roomTone * 1.65, lightPanel);
            } else {
              // 俯视室内地面与办公工位剪影
              float desk = step(0.28, fract(hit.x * 1.5)) * step(0.35, fract(hit.z * 1.8));
              surfCol = mix(vec3(0.15, 0.18, 0.22), vec3(0.07, 0.09, 0.12), desk * 0.7);
            }
          } else if (abs(tHit - tBack) < 1e-3) {
            // 室内后背景墙 + 电脑屏幕/展柜横向光带 + 墙顶洗墙灯渐变
            float ceilWash = smoothstep(0.35, 1.0, hit.y);
            float screenBand = smoothstep(0.34, 0.38, hit.y) * (1.0 - smoothstep(0.54, 0.58, hit.y))
                             * step(0.25, fract(hit.x * 2.0 + hRoom));
            surfCol = roomTone * (0.28 + 0.52 * ceilWash) + roomTone * screenBand * 0.48;
          } else {
            // 左右隔断侧墙（受天花灯漫反射照亮）
            float sideWash = smoothstep(0.2, 0.98, hit.y) * (1.0 - hit.z / (depth + 0.2) * 0.45);
            surfCol = roomTone * (0.22 + 0.48 * sideWash);
          }

          // 进深环境光遮蔽 (AO)
          float ao = 1.0 - clamp(hit.z / (depth * 1.35), 0.0, 0.52);
          surfCol *= ao;

          // 随机半拉办公百叶窗 (约 28% 房间放下百叶帘)
          float hasBlinds = step(0.72, qzHash12(cellId + vec2(8.3, 2.9))) * (1.0 - isShopFloor);
          float blindLen = 0.25 + 0.48 * qzHash12(cellId + vec2(19.1, 5.4));
          if (hasBlinds > 0.5 && paneUv.y > (1.0 - blindLen)) {
            float slats = 0.72 + 0.28 * sin(paneUv.y * 95.0);
            surfCol = mix(surfCol, roomTone * 0.58 * slats, 0.82);
          }

          // 房间亮灯率：整层加班亮灯权重 + 单间随机开关
          float litProb = mix(0.28, 0.72, hFloor);
          float isLit = isShopFloor > 0.5 ? 1.0 : step(1.0 - litProb, hRoom);
          float dayInterior = 0.30; // 白天也能隐约看到室内进深天花结构
          float nightVal = mix(0.12, 0.95 + lightPanel * 0.65, isLit);
          float brightness = mix(dayInterior, nightVal, uNightMix);

          return surfCol * brightness;
        }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 qzN = normalize(vQzWorldNorm);
        float qzIsWall = 1.0 - step(0.72, abs(qzN.y));

        if (qzIsWall > 0.5) {
          vec2 cellId = floor(vQzFacadeUv);
          vec2 fuv = fract(vQzFacadeUv);
          vec3 viewRay = normalize(vQzWorldPos - cameraPosition);
          vec3 rd = vec3(
            dot(viewRay, normalize(vQzFacadeT)),
            dot(viewRay, normalize(vQzFacadeB)),
            max(0.08, -dot(viewRay, qzN))
          );

          // 判定是否为沿街一楼通透商铺/门厅层
          float isShop = uEnableGroundShop * (1.0 - step(1.35, vQzFacadeUv.y));

          // 单元式幕墙：层间深蓝灰铝扣板横梁 + 银灰铝合金竖挺明框
          float spandrelH = isShop > 0.5 ? 0.16 : 0.14;
          float mullionW = isShop > 0.5 ? 0.065 : 0.055;
          bool inSpandrel = (fuv.y < spandrelH * 0.55) || (fuv.y > 1.0 - spandrelH);
          bool inMullion = (fuv.x < mullionW) || (fuv.x > 1.0 - mullionW);

          if (isShop > 0.5 && fuv.y > 0.76 && fuv.y < 0.94 && !inMullion) {
            // 一楼商铺门头灯箱招牌条（柔和暖金/青蓝品牌横招）
            float signHash = qzHash12(vec2(floor(cellId.x * 0.5), 3.1));
            vec3 signBg = signHash < 0.5 ? vec3(0.11, 0.24, 0.42) : vec3(0.32, 0.15, 0.10);
            float textBar = smoothstep(0.18, 0.24, fuv.x) * (1.0 - smoothstep(0.76, 0.82, fuv.x))
                          * smoothstep(0.81, 0.83, fuv.y) * (1.0 - smoothstep(0.88, 0.90, fuv.y));
            diffuseColor.rgb = mix(signBg, vec3(1.0, 0.92, 0.72), textBar * 0.85);
          } else if (inMullion) {
            // 银灰阳极氧化铝合金竖向幕墙龙骨（带侧面立体明暗斜角）
            float edgeShade = 0.78 + 0.26 * sin((fuv.x / max(mullionW, 0.01)) * 3.14159);
            diffuseColor.rgb = vec3(0.68, 0.74, 0.80) * edgeShade;
          } else if (inSpandrel) {
            // 深灰蓝层间防火铝板腰线
            diffuseColor.rgb = vec3(0.12, 0.18, 0.25);
          } else {
            // 玻璃净开口区：0.22m 窗框凹陷视差 + 3D 假室内投射 + 钢蓝镀膜玻璃反射底色
            vec2 paneUv = vec2(
              (fuv.x - mullionW) / (1.0 - 2.0 * mullionW),
              (fuv.y - spandrelH * 0.55) / (1.0 - spandrelH * 1.55)
            );
            // 窗框上沿与侧沿投射到玻璃上的立体微阴影
            float frameShadow = smoothstep(0.0, 0.07, paneUv.x)
                              * smoothstep(0.0, 0.09, 1.0 - paneUv.y);

            vec3 roomCol = qzTraceOfficeRoom(clamp(paneUv, 0.001, 0.999), rd, cellId, isShop);
            float cosV = clamp(-dot(viewRay, qzN), 0.0, 1.0);
            float fresnel = 0.14 + 0.62 * pow(1.0 - cosV, 2.8);

            // 深邃钢青蓝镀膜中空玻璃底色（与金杏色晚霞形成参考视频同款冷蓝高楼质感！）
            float paneHash = qzHash12(cellId + vec2(5.1, 11.7));
            vec3 glassTint = uTint * (0.55 + 0.28 * paneHash + 0.22 * (1.0 - paneUv.y));
            diffuseColor.rgb = mix(glassTint * 0.65 + roomCol * frameShadow * 0.35, glassTint * 1.15, fresnel);
            totalEmissiveRadiance += roomCol * frameShadow * (1.0 - fresnel * 0.55) * 1.15;
          }
        } else {
          // 建筑屋顶水平混凝土/深灰防水层
          diffuseColor.rgb = vec3(0.22, 0.26, 0.31);
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        if (1.0 - step(0.72, abs(normalize(vQzWorldNorm).y)) > 0.5) {
          vec2 qzF = fract(vQzFacadeUv);
          bool qzFrame = (qzF.x < 0.055) || (qzF.x > 0.945) || (qzF.y < 0.08) || (qzF.y > 0.86);
          roughnessFactor = qzFrame ? 0.28 : 0.055;
        } else {
          roughnessFactor = 0.72;
        }`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        if (1.0 - step(0.72, abs(normalize(vQzWorldNorm).y)) > 0.5) {
          vec2 qzF = fract(vQzFacadeUv);
          bool qzFrame = (qzF.x < 0.055) || (qzF.x > 0.945) || (qzF.y < 0.08) || (qzF.y > 0.86);
          metalnessFactor = qzFrame ? 0.86 : 0.78;
        } else {
          metalnessFactor = 0.15;
        }`
      );
  };

  const handle = { material, uniforms };
  activeHandles.push(handle);
  return handle;
}
