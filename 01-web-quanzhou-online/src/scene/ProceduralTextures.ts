import * as THREE from 'three';

export interface ArchitecturalTextures {
  redBrickMap: THREE.CanvasTexture;
  redBrickBump: THREE.CanvasTexture;
  greyTileMap: THREE.CanvasTexture;
  greyTileBump: THREE.CanvasTexture;
  graniteMap: THREE.CanvasTexture;
  facadeDayMap: THREE.CanvasTexture;
  facadeNightEmissive: THREE.CanvasTexture;
  skyscraperNightEmissive: THREE.CanvasTexture;
  stoneRoadMap: THREE.CanvasTexture;
  asphaltRoadMap: THREE.CanvasTexture;
  grassLawnMap: THREE.CanvasTexture;
  waterNormalMap: THREE.CanvasTexture;
  sidewalkTileMap: THREE.CanvasTexture;
  glassCurtainMap: THREE.CanvasTexture;
  wetRoadRoughnessMap: THREE.CanvasTexture;
  foliageLeafMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function toRepeatTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  return tex;
}

/**
 * 生成闽南红砖、灰瓦、花岗岩、骑楼立面、现代高楼夜景亮灯网格与石板路纹理
 */
export function createArchitecturalTextures(): ArchitecturalTextures {
  // 1. 闽南红砖墙
  const [brickCanvas, bCtx] = makeCanvas(256, 256);
  const [brickBumpCanvas, bbCtx] = makeCanvas(256, 256);
  bCtx.fillStyle = '#c8bfb4';
  bCtx.fillRect(0, 0, 256, 256);
  bbCtx.fillStyle = '#333333';
  bbCtx.fillRect(0, 0, 256, 256);

  const rows = 12;
  const cols = 6;
  const rowH = 256 / rows;
  const colW = 256 / cols;
  const brickPalette = ['#a63a28', '#b8432e', '#943121', '#c14b34', '#8b2e20'];

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW / 2);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset + 2;
      const y = r * rowH + 2;
      const w = colW - 4;
      const h = rowH - 4;
      bCtx.fillStyle = brickPalette[(r * 7 + c * 3 + 12) % brickPalette.length];
      bCtx.fillRect(x, y, w, h);
      bbCtx.fillStyle = '#dcdcdc';
      bbCtx.fillRect(x, y, w, h);
    }
  }
  const redBrickMap = toRepeatTexture(brickCanvas, 2, 2, true);
  const redBrickBump = toRepeatTexture(brickBumpCanvas, 2, 2, false);

  // 2. 闽南灰瓦
  const [tileCanvas, tCtx] = makeCanvas(256, 256);
  const [tileBumpCanvas, tbCtx] = makeCanvas(256, 256);
  tCtx.fillStyle = '#3d444d';
  tCtx.fillRect(0, 0, 256, 256);
  tbCtx.fillStyle = '#666666';
  tbCtx.fillRect(0, 0, 256, 256);

  const ribCount = 16;
  const ribW = 256 / ribCount;
  for (let i = 0; i < ribCount; i++) {
    const x = i * ribW;
    const grad = tCtx.createLinearGradient(x, 0, x + ribW, 0);
    grad.addColorStop(0, '#2a3038');
    grad.addColorStop(0.45, '#555e69');
    grad.addColorStop(1, '#262b32');
    tCtx.fillStyle = grad;
    tCtx.fillRect(x, 0, ribW, 256);

    const bGrad = tbCtx.createLinearGradient(x, 0, x + ribW, 0);
    bGrad.addColorStop(0, '#222222');
    bGrad.addColorStop(0.5, '#eeeeee');
    bGrad.addColorStop(1, '#222222');
    tbCtx.fillStyle = bGrad;
    tbCtx.fillRect(x, 0, ribW, 256);
  }
  const greyTileMap = toRepeatTexture(tileCanvas, 3, 2, true);
  const greyTileBump = toRepeatTexture(tileBumpCanvas, 3, 2, false);

  // 3. 花岗岩条石
  const [graniteCanvas, gCtx] = makeCanvas(256, 256);
  gCtx.fillStyle = '#bfb9ae';
  gCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 10; r++) {
    const y = r * 25.6;
    const offset = (r % 2) * 32;
    for (let c = -1; c < 5; c++) {
      const shade = 175 + ((r * 13 + c * 17) % 28);
      gCtx.fillStyle = `rgb(${shade}, ${shade - 5}, ${shade - 12})`;
      gCtx.fillRect(c * 64 + offset + 1, y + 1, 62, 23.6);
    }
  }
  const graniteMap = toRepeatTexture(graniteCanvas, 2, 2, true);

  // 4. 骑楼立面窗格
  const [facadeCanvas, fCtx] = makeCanvas(256, 256);
  const [emissiveCanvas, eCtx] = makeCanvas(256, 256);
  fCtx.fillStyle = '#dfd8cc';
  fCtx.fillRect(0, 0, 256, 256);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 256, 256);

  const cellW = 64;
  const cellH = 64;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const wx = c * cellW + 14;
      const wy = r * cellH + 12;
      const ww = cellW - 28;
      const wh = cellH - 22;
      fCtx.fillStyle = '#5c4033';
      fCtx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      fCtx.fillStyle = '#2d3b48';
      fCtx.fillRect(wx, wy, ww, wh);
      if ((r * 11 + c * 7) % 10 < 7) {
        eCtx.fillStyle = (r + c) % 3 === 0 ? '#ffd27d' : '#ffae52';
        eCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      }
    }
  }
  const facadeDayMap = toRepeatTexture(facadeCanvas, 1, 1, true);
  const facadeNightEmissive = toRepeatTexture(emissiveCanvas, 1, 1, true);

  // 5. 城市高楼夜景万家灯火矩阵（柳州Online风核心贴图）
  const [skyCanvas, sCtx] = makeCanvas(256, 512);
  sCtx.fillStyle = '#050914';
  sCtx.fillRect(0, 0, 256, 512);
  const winColors = ['#ffe08a', '#ffb85c', '#82d4ff', '#ffd599', '#e2f1ff'];
  for (let r = 0; r < 32; r++) {
    for (let c = 0; c < 12; c++) {
      const hash = (r * 37 + c * 53 + r * c * 11) % 100;
      if (hash < 42) {
        sCtx.fillStyle = winColors[hash % winColors.length];
        sCtx.fillRect(c * 21 + 4, r * 16 + 4, 13, 8);
      } else {
        sCtx.fillStyle = '#0d1528';
        sCtx.fillRect(c * 21 + 4, r * 16 + 4, 13, 8);
      }
    }
  }
  const skyscraperNightEmissive = toRepeatTexture(skyCanvas, 1, 1, true);

  // 6. 青石板路面
  const [roadCanvas, rCtx] = makeCanvas(256, 256);
  rCtx.fillStyle = '#333b46';
  rCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    const y = r * 32;
    const off = (r % 2) * 24;
    for (let c = -1; c < 6; c++) {
      const v = 56 + ((r * 5 + c * 9) % 16);
      rCtx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 10})`;
      rCtx.fillRect(c * 48 + off + 2, y + 2, 44, 28);
    }
  }
  const stoneRoadMap = toRepeatTexture(roadCanvas, 2, 16, true);

  // 7. 城市沥青路面（带细微砂石颗粒）
  const [asphaltCanvas, aCtx] = makeCanvas(256, 256);
  aCtx.fillStyle = '#262b34';
  aCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const v = 32 + ((i * 29) % 26);
    aCtx.fillStyle = `rgb(${v}, ${v + 3}, ${v + 8})`;
    aCtx.fillRect(x, y, 2, 2);
  }
  const asphaltRoadMap = toRepeatTexture(asphaltCanvas, 12, 2, true);

  // 8. 滨江与街区绿化草坪纹理（细粒度多层草簇）
  const [grassCanvas, grCtx] = makeCanvas(512, 512);
  grCtx.fillStyle = '#32633a';
  grCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = (i * 97 + ((i * 13) % 19)) % 512;
    const y = (i * 53 + ((i * 29) % 23)) % 512;
    grCtx.fillStyle = i % 3 === 0 ? '#3f7b48' : i % 3 === 1 ? '#26502d' : '#4f8d54';
    grCtx.fillRect(x, y, 2, 4);
  }
  const grassLawnMap = toRepeatTexture(grassCanvas, 28, 28, true);

  // 9. 晋江水面波纹法线贴图（用于双向滚动产生波光粼粼）
  const [waterNormCanvas, wnCtx] = makeCanvas(256, 256);
  const imgData = wnCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const dx =
        Math.cos(u * 3 + v * 2) * 0.45 +
        Math.cos(u * 7 - v * 5) * 0.3 +
        Math.cos(u * 13 + v * 9) * 0.25;
      const dy =
        Math.sin(u * 2 - v * 4) * 0.45 +
        Math.sin(u * 6 + v * 8) * 0.3 +
        Math.sin(u * 11 - v * 12) * 0.25;
      const idx = (y * 256 + x) * 4;
      imgData.data[idx] = Math.floor((dx * 0.5 + 0.5) * 255);
      imgData.data[idx + 1] = Math.floor((dy * 0.5 + 0.5) * 255);
      imgData.data[idx + 2] = 240;
      imgData.data[idx + 3] = 255;
    }
  }
  wnCtx.putImageData(imgData, 0, 0);
  const waterNormalMap = toRepeatTexture(waterNormCanvas, 18, 6, false);

  // 10. 人行道花岗岩方砖贴图
  const [swCanvas, swCtx] = makeCanvas(256, 256);
  swCtx.fillStyle = '#8b929b';
  swCtx.fillRect(0, 0, 256, 256);
  const tileSz = 32;
  for (let ty = 0; ty < 8; ty++) {
    for (let tx = 0; tx < 8; tx++) {
      const shade = 148 + (((tx * 17 + ty * 31) % 16) - 8);
      swCtx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 5})`;
      swCtx.fillRect(tx * tileSz + 1, ty * tileSz + 1, tileSz - 2, tileSz - 2);
    }
  }
  const sidewalkTileMap = toRepeatTexture(swCanvas, 24, 4, true);

  // 11. 现代高楼钢蓝玻璃幕墙 + 银灰铝合金窗框贴图（对标深圳春笋/写字楼）
  const [gcCanvas, gcCtx] = makeCanvas(256, 256);
  gcCtx.fillStyle = '#335c7d';
  gcCtx.fillRect(0, 0, 256, 256);
  const gCols = 8;
  const gRows = 8;
  const gw = 256 / gCols;
  const gh = 256 / gRows;
  for (let r = 0; r < gRows; r++) {
    for (let c = 0; c < gCols; c++) {
      const hVal = (r * 29 + c * 17) % 100;
      const grad = gcCtx.createLinearGradient(c * gw, r * gh, c * gw + gw, r * gh + gh);
      if (hVal < 25) {
        grad.addColorStop(0, '#4c7ea3');
        grad.addColorStop(1, '#2b4f6e');
      } else if (hVal < 60) {
        grad.addColorStop(0, '#3a6b8e');
        grad.addColorStop(1, '#23425c');
      } else {
        grad.addColorStop(0, '#5a8eb3');
        grad.addColorStop(1, '#31597a');
      }
      gcCtx.fillStyle = grad;
      gcCtx.fillRect(c * gw + 2, r * gh + 2, gw - 4, gh - 4);
      // 铝合金竖挺与横梁
      gcCtx.strokeStyle = '#94aebf';
      gcCtx.lineWidth = 2;
      gcCtx.strokeRect(c * gw + 1, r * gh + 1, gw - 2, gh - 2);
    }
    // 楼板层间深色隔带
    gcCtx.fillStyle = '#1b3145';
    gcCtx.fillRect(0, r * gh, 256, 3);
  }
  const glassCurtainMap = toRepeatTexture(gcCanvas, 1, 1, true);

  // 12. 雨后微湿沥青粗糙度斑驳贴图（深色=水膜镜面低粗糙度，浅色=沥青微粒）
  const [wrCanvas, wrCtx] = makeCanvas(256, 256);
  wrCtx.fillStyle = '#383838'; // 平均 roughness ~ 0.22
  wrCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) {
    const rx = (i * 73) % 256;
    const ry = (i * 137) % 256;
    const rr = 10 + (i % 26);
    const g = wrCtx.createRadialGradient(rx, ry, 1, rx, ry, rr);
    const dark = i % 3 === 0;
    g.addColorStop(0, dark ? 'rgba(14,14,14,0.65)' : 'rgba(92,92,92,0.45)');
    g.addColorStop(1, 'rgba(56,56,56,0)');
    wrCtx.fillStyle = g;
    wrCtx.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);
  }
  const wetRoadRoughnessMap = toRepeatTexture(wrCanvas, 16, 16, false);

  // 13. 亚热带香樟/榕树多层镂空叶片簇贴图（Alpha Cutout 告别塑料绿球）
  const [lfCanvas, lfCtx] = makeCanvas(256, 256);
  lfCtx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 210; i++) {
    const ang = ((i * 137.5) % 360) * (Math.PI / 180);
    const rad = Math.pow(((i * 73) % 100) / 100, 0.62) * 102;
    const lx = 128 + Math.cos(ang) * rad;
    const ly = 128 + Math.sin(ang) * rad;
    const rx = 9 + (i % 8);
    const ry = 5.5 + (i % 5);
    const sun = Math.max(0, Math.min(1, (1 - ly / 256) * 0.72 + ((i % 7) - 3) * 0.05));
    const r = Math.round(32 + sun * 56);
    const g = Math.round(78 + sun * 86);
    const b = Math.round(30 + sun * 28);
    lfCtx.save();
    lfCtx.translate(lx, ly);
    lfCtx.rotate((i * 47) % Math.PI);
    lfCtx.fillStyle = `rgb(${r},${g},${b})`;
    lfCtx.beginPath();
    lfCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    lfCtx.fill();
    lfCtx.restore();
  }
  const foliageLeafMap = new THREE.CanvasTexture(lfCanvas);
  foliageLeafMap.colorSpace = THREE.SRGBColorSpace;
  foliageLeafMap.anisotropy = 4;

  return {
    redBrickMap,
    redBrickBump,
    greyTileMap,
    greyTileBump,
    graniteMap,
    facadeDayMap,
    facadeNightEmissive,
    skyscraperNightEmissive,
    stoneRoadMap,
    asphaltRoadMap,
    grassLawnMap,
    waterNormalMap,
    sidewalkTileMap,
    glassCurtainMap,
    wetRoadRoughnessMap,
    foliageLeafMap,
    dispose: () => {
      redBrickMap.dispose();
      redBrickBump.dispose();
      greyTileMap.dispose();
      greyTileBump.dispose();
      graniteMap.dispose();
      facadeDayMap.dispose();
      facadeNightEmissive.dispose();
      skyscraperNightEmissive.dispose();
      stoneRoadMap.dispose();
      asphaltRoadMap.dispose();
      grassLawnMap.dispose();
      waterNormalMap.dispose();
      sidewalkTileMap.dispose();
      glassCurtainMap.dispose();
      wetRoadRoughnessMap.dispose();
      foliageLeafMap.dispose();
    },
  };
}
