import * as THREE from 'three';

/**
 * 对标《网上南宁》VegetationRoomClip 的雨后湿沥青马路实时平面镜面反射系统 (Planar Reflection)：
 * - 使用 0.5x 分辨率斜裁剪镜像相机 (Oblique Clip-Plane Mirror Camera) 实时捕获路面上方的高楼、绿树、跨路绿牌与迎面车灯倒影
 * - 结合沥青颗粒贴图、水膜粗糙度斑驳贴图与纵向水纹微法线扰动，按菲涅尔掠射角 (Fresnel) 自然混合真实倒影与深黑柏油质感
 */
export class WetRoadReflector {
  public readonly mesh: THREE.Mesh;
  public readonly material: THREE.ShaderMaterial;
  private renderTarget: THREE.WebGLRenderTarget;
  private virtualCamera = new THREE.PerspectiveCamera();
  private textureMatrix = new THREE.Matrix4();

  private readonly reflectorPlane = new THREE.Plane();
  private readonly normal = new THREE.Vector3(0, 1, 0);
  private readonly reflectorWorldPosition = new THREE.Vector3();
  private readonly cameraWorldPosition = new THREE.Vector3();
  private readonly rotationMatrix = new THREE.Matrix4();
  private readonly lookAtPosition = new THREE.Vector3(0, 0, -1);
  private readonly clipPlane = new THREE.Vector4();
  private readonly view = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly q = new THREE.Vector4();

  constructor(opts: {
    width: number;
    length: number;
    centerX: number;
    centerZ: number;
    surfaceY: number;
    asphaltMap: THREE.Texture;
    wetRoughnessMap: THREE.Texture;
  }) {
    this.renderTarget = new THREE.WebGLRenderTarget(512, 512, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.HalfFloatType,
      depthBuffer: true,
    });
    this.renderTarget.texture.name = 'WetAsphaltPlanarReflection';

    const geo = new THREE.PlaneGeometry(opts.length, opts.width);
    geo.rotateX(-Math.PI / 2);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uReflMap: { value: this.renderTarget.texture },
        uTextureMatrix: { value: this.textureMatrix },
        uAsphaltMap: { value: opts.asphaltMap },
        uRoughMap: { value: opts.wetRoughnessMap },
        uAsphaltRepeat: { value: new THREE.Vector2(165, 4) },
        uRoughRepeat: { value: new THREE.Vector2(85, 3) },
        uReflStrength: { value: 0.72 },
        uFogColor: { value: new THREE.Color(0xc99f86) },
        uFogDensity: { value: 0.00038 },
      },
      vertexShader: `
        uniform mat4 uTextureMatrix;
        varying vec4 vReflUv;
        varying vec2 vRoadUv;
        varying vec3 vWorldPos;

        void main() {
          vRoadUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vReflUv = uTextureMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform sampler2D uReflMap;
        uniform sampler2D uAsphaltMap;
        uniform sampler2D uRoughMap;
        uniform vec2 uAsphaltRepeat;
        uniform vec2 uRoughRepeat;
        uniform float uReflStrength;
        uniform vec3 uFogColor;
        uniform float uFogDensity;

        varying vec4 vReflUv;
        varying vec2 vRoadUv;
        varying vec3 vWorldPos;

        void main() {
          // 深邃雨后湿黑柏油底色（确保白色导向箭头、虚线与双黄线高对比度清晰醒目）
          vec3 asphalt = texture2D(uAsphaltMap, vRoadUv * uAsphaltRepeat).rgb * 0.26 + vec3(0.035, 0.042, 0.052);
          float roughSample = texture2D(uRoughMap, vRoadUv * uRoughRepeat).r;
          float puddleMask = smoothstep(0.42, 0.10, roughSample);

          // 纵向各向异性 5-Tap 粗糙度拉丝模糊采样（消除水面正弦波纹，还原真实潮湿柏油马路柔和竖向拉丝倒影！）
          float blurSpan = (0.006 + roughSample * 0.022) * vReflUv.w;
          vec3 refl = vec3(0.0);
          refl += texture2DProj(uReflMap, max(vReflUv + vec4(0.0, -2.0 * blurSpan, 0.0, 0.0), vec4(0.001))).rgb * 0.15;
          refl += texture2DProj(uReflMap, max(vReflUv + vec4(0.0, -1.0 * blurSpan, 0.0, 0.0), vec4(0.001))).rgb * 0.24;
          refl += texture2DProj(uReflMap, max(vReflUv, vec4(0.001))).rgb * 0.22;
          refl += texture2DProj(uReflMap, max(vReflUv + vec4(0.0,  1.0 * blurSpan, 0.0, 0.0), vec4(0.001))).rgb * 0.24;
          refl += texture2DProj(uReflMap, max(vReflUv + vec4(0.0,  2.0 * blurSpan, 0.0, 0.0), vec4(0.001))).rgb * 0.15;

          // 适度克制的菲涅尔潮湿柏油反射强度 (0.14 ~ 0.44)，既清晰映出摩天楼与车灯又不变成积水河面
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float cosTheta = clamp(viewDir.y, 0.0, 1.0);
          float fresnel = 0.12 + 0.55 * pow(1.0 - cosTheta, 2.4);
          float reflFactor = clamp(fresnel * uReflStrength * (0.48 + 0.52 * puddleMask), 0.0, 0.46);

          // 车道中央车辙微压光带
          float laneZ = abs(vRoadUv.y - 0.5) * 20.0;
          float tireTrack = exp(-pow(laneZ - 2.4, 2.0) * 0.45) + exp(-pow(laneZ - 7.2, 2.0) * 0.45);
          asphalt *= (0.90 + 0.16 * tireTrack);
          reflFactor = clamp(reflFactor + tireTrack * 0.06, 0.0, 0.50);

          vec3 col = mix(asphalt, refl, reflFactor);

          float dist = length(cameraPosition - vWorldPos);
          float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
          col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = 'WetRoadPlanarReflector';
    this.mesh.position.set(opts.centerX, opts.surfaceY, opts.centerZ);
    this.mesh.userData.excludePlanarReflection = true;
  }

  public syncAtmosphere(fogColorHex: number, fogDensity: number, strength = 0.74) {
    this.material.uniforms.uFogColor.value.setHex(fogColorHex);
    this.material.uniforms.uFogDensity.value = fogDensity;
    this.material.uniforms.uReflStrength.value = strength;
  }

  /**
   * 在主场景 composer.render() 之前调用：若相机位于东海滨海大道视野范围内则实时刷新路面平面倒影
   */
  public renderReflection(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera
  ) {
    if (!this.mesh.visible) return;
    // 距离大道超过 850m 时自动休眠，零额外 GPU 开销
    if (
      camera.position.x < 4700 ||
      camera.position.x > 6650 ||
      Math.abs(camera.position.z - this.mesh.position.z) > 520
    ) {
      return;
    }

    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const targetW = Math.max(256, Math.floor(size.x * 0.5));
    const targetH = Math.max(256, Math.floor(size.y * 0.5));
    if (this.renderTarget.width !== targetW || this.renderTarget.height !== targetH) {
      this.renderTarget.setSize(targetW, targetH);
    }

    this.reflectorWorldPosition.setFromMatrixPosition(this.mesh.matrixWorld);
    this.cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld);
    // 相机在路面以下时不渲染
    if (this.cameraWorldPosition.y <= this.reflectorWorldPosition.y + 0.1) return;

    this.rotationMatrix.extractRotation(this.mesh.matrixWorld);
    this.normal.set(0, 1, 0).applyMatrix4(this.rotationMatrix);

    this.view.subVectors(this.reflectorWorldPosition, this.cameraWorldPosition);
    if (this.view.dot(this.normal) > 0) return;

    this.view.reflect(this.normal).negate();
    this.view.add(this.reflectorWorldPosition);

    this.rotationMatrix.extractRotation(camera.matrixWorld);
    this.lookAtPosition.set(0, 0, -1).applyMatrix4(this.rotationMatrix).add(this.cameraWorldPosition);

    this.target.subVectors(this.reflectorWorldPosition, this.lookAtPosition);
    this.target.reflect(this.normal).negate().add(this.reflectorWorldPosition);

    this.virtualCamera.position.copy(this.view);
    this.virtualCamera.up.set(0, 1, 0).applyMatrix4(this.rotationMatrix).reflect(this.normal);
    this.virtualCamera.lookAt(this.target);
    this.virtualCamera.near = camera.near;
    this.virtualCamera.far = camera.far;
    this.virtualCamera.fov = camera.fov;
    this.virtualCamera.aspect = camera.aspect;
    this.virtualCamera.updateMatrixWorld();
    this.virtualCamera.projectionMatrix.copy(camera.projectionMatrix);

    // 更新 UV 投影矩阵
    this.textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    this.textureMatrix.multiply(this.virtualCamera.projectionMatrix);
    this.textureMatrix.multiply(this.virtualCamera.matrixWorldInverse);
    this.textureMatrix.multiply(this.mesh.matrixWorld);

    // Oblique 裁剪平面：严格裁掉路面以下的地下网格，杜绝重影穿帮
    this.reflectorPlane.setFromNormalAndCoplanarPoint(this.normal, this.reflectorWorldPosition);
    this.reflectorPlane.applyMatrix4(this.virtualCamera.matrixWorldInverse);
    this.clipPlane.set(
      this.reflectorPlane.normal.x,
      this.reflectorPlane.normal.y,
      this.reflectorPlane.normal.z,
      this.reflectorPlane.constant
    );

    const projectionMatrix = this.virtualCamera.projectionMatrix;
    const elements = projectionMatrix.elements;
    this.q.x = (Math.sign(this.clipPlane.x) + elements[8]) / elements[0];
    this.q.y = (Math.sign(this.clipPlane.y) + elements[9]) / elements[5];
    this.q.z = -1.0;
    this.q.w = (1.0 + elements[10]) / elements[14];

    this.clipPlane.multiplyScalar(2.0 / this.clipPlane.dot(this.q));
    elements[2] = this.clipPlane.x;
    elements[6] = this.clipPlane.y;
    elements[10] = this.clipPlane.z + 1.0 - 0.02;
    elements[14] = this.clipPlane.w;

    // 临时隐藏路面自身及标记了 excludePlanarReflection 的贴地标线
    const hiddenObjs: THREE.Object3D[] = [];
    scene.traverseVisible((obj) => {
      if (obj.userData?.excludePlanarReflection) {
        hiddenObjs.push(obj);
      }
    });
    for (const o of hiddenObjs) o.visible = false;

    const prevRenderTarget = renderer.getRenderTarget();
    const prevXrEnabled = renderer.xr.enabled;
    const prevShadowAutoUpdate = renderer.shadowMap.autoUpdate;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;

    renderer.setRenderTarget(this.renderTarget);
    renderer.state.buffers.depth.setMask(true);
    if (renderer.autoClear === false) renderer.clear();
    renderer.render(scene, this.virtualCamera);

    renderer.xr.enabled = prevXrEnabled;
    renderer.shadowMap.autoUpdate = prevShadowAutoUpdate;
    renderer.setRenderTarget(prevRenderTarget);
    for (const o of hiddenObjs) o.visible = true;
  }

  public dispose() {
    this.renderTarget.dispose();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
