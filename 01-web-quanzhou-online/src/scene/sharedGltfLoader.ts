import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

let sharedDracoLoader: DRACOLoader | null = null;

function getSharedDracoLoader(): DRACOLoader {
  if (!sharedDracoLoader) {
    sharedDracoLoader = new DRACOLoader();
    // 使用本地托管于 public/draco/gltf/ 的 WebAssembly 解码器，无需访问外部 CDN
    sharedDracoLoader.setDecoderPath('/draco/gltf/');
    sharedDracoLoader.preload();
  }
  return sharedDracoLoader;
}

/**
 * 创建统一预挂载 Draco WASM 解码器与 Meshopt SIMD 解码器的 GLTFLoader，
 * 透明兼容普通 GLB、KHR_draco_mesh_compression 与 EXT_meshopt_compression 压缩模型。
 */
export function createSharedGltfLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  loader.setDRACOLoader(getSharedDracoLoader());
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}
