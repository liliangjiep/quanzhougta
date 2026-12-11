/**
 * 从 OpenStreetMap Overpass API 分段拉取 14km × 10km 泉州真实地理数据（约 140 平方公里）
 * - 坐标原点 (0, 0) 位于泉州钟楼十字路口 (24.9126, 118.5872)
 * - 覆盖范围：X ∈ [-3500, +10500]（14km），Z ∈ [-4500, +5500]（10km）
 *   包含：泉州古城（东西塔/西街/钟楼/清净寺/天后宫）、西湖、晋江大桥群、东海摩天轮、蟳埔村、洛阳桥
 * - 支持断点缓存（scripts/.osm_cache/），并切分为 400m × 400m 静态流式瓦片输出到 public/data/tiles/
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.resolve(__dirname, '.osm_cache');
const TILES_DIR = path.resolve(__dirname, '../public/data/tiles');

// 原点：泉州钟楼十字路口
const CENTER_LAT = 24.9126;
const CENTER_LON = 118.5872;

const METERS_PER_DEG_LAT = 111320;
const METERS_PER_DEG_LON = 111320 * Math.cos((CENTER_LAT * Math.PI) / 180);

// 14km × 10km 真实范围（单位：米，X 朝东，Z 朝南）
const MIN_X = -3500;
const MAX_X = 10500;
const MIN_Z = -4500; // 北
const MAX_Z = 5500;  // 南

const FETCH_STEP = 2000; // 2km × 2km 分段拉取
const TILE_SIZE = 400;   // 400m × 400m 瓦片

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

function metersToLatLon(x, z) {
  const lat = CENTER_LAT - z / METERS_PER_DEG_LAT;
  const lon = CENTER_LON + x / METERS_PER_DEG_LON;
  return [lat, lon];
}

function latLonToMeters(lat, lon) {
  const x = (lon - CENTER_LON) * METERS_PER_DEG_LON;
  const z = -(lat - CENTER_LAT) * METERS_PER_DEG_LAT;
  return [Number(x.toFixed(1)), Number(z.toFixed(1))];
}

function parseBuildingHeight(tags = {}) {
  if (tags.height) {
    const parsed = parseFloat(String(tags.height).replace(/[^\d.]/g, ''));
    if (!Number.isNaN(parsed) && parsed > 1) return Math.min(Number(parsed.toFixed(1)), 140);
  }
  if (tags['building:levels']) {
    const levels = parseFloat(String(tags['building:levels']));
    if (!Number.isNaN(levels) && levels > 0) return Math.min(Number((levels * 3.2).toFixed(1)), 140);
  }
  if (tags.building === 'pagoda' || tags.historic === 'pagoda') return 44;
  if (tags.building === 'temple' || tags.amenity === 'place_of_worship') return 11;
  if (tags.building === 'commercial' || tags.building === 'retail' || tags.shop) return 11;
  if (tags.building === 'apartments') return 22;
  if (tags.building === 'residential' || tags.building === 'house') return 9.5;
  return 8.5;
}

// 0=minnan_house, 1=shophouse, 2=temple, 3=modern
function classifyBuildingCode(tags = {}) {
  if (tags.building === 'temple' || tags.amenity === 'place_of_worship') return 2;
  if (tags.building === 'commercial' || tags.building === 'retail' || tags.shop) return 1;
  if (tags.building === 'apartments' || tags.building === 'office' || tags.building === 'public') return 3;
  return 0;
}

// 道路分级：[levelCode, widthMeters]
// 0=主干道(16m), 1=次干道(11m), 2=支路/街巷(7m), 3=步行街/小巷(4.5m)
function classifyRoad(hw) {
  if (['motorway', 'trunk', 'primary', 'motorway_link', 'trunk_link', 'primary_link'].includes(hw)) {
    return [0, 16];
  }
  if (['secondary', 'secondary_link', 'tertiary', 'tertiary_link'].includes(hw)) {
    return [1, 11];
  }
  if (['residential', 'unclassified', 'service'].includes(hw)) {
    return [2, 7];
  }
  return [3, 4.5];
}

async function queryOverpass(south, west, north, east) {
  const query = `
[out:json][timeout:60];
(
  way["building"](${south},${west},${north},${east});
  way["highway"~"motorway|trunk|primary|secondary|tertiary|residential|unclassified|pedestrian|living_street"](${south},${west},${north},${east});
  way["waterway"~"river|canal|stream"](${south},${west},${north},${east});
  way["natural"="water"](${south},${west},${north},${east});
);
out body;
>;
out skel qt;
`.trim();

  let lastErr = null;
  for (let attempt = 0; attempt < OVERPASS_ENDPOINTS.length * 2; attempt++) {
    const endpoint = OVERPASS_ENDPOINTS[attempt % OVERPASS_ENDPOINTS.length];
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          Accept: 'application/json',
          'User-Agent': 'quanzhou-online-osm/0.2',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(65000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw lastErr ?? new Error('Overpass 请求失败');
}

async function fetchBlock(ix, iz, x0, z0, x1, z1) {
  const cacheFile = path.join(CACHE_DIR, `b_${ix}_${iz}.json`);
  try {
    const existing = await fs.readFile(cacheFile, 'utf-8');
    return JSON.parse(existing);
  } catch {
    // 缓存不存在，请求 Overpass
  }

  const [north, west] = metersToLatLon(x0, z0);
  const [south, east] = metersToLatLon(x1, z1);

  try {
    const json = await queryOverpass(south, west, north, east);
    await fs.writeFile(cacheFile, JSON.stringify(json), 'utf-8');
    return json;
  } catch {
    // 大块超时则自动拆成 4 个 1km×1km 子块分别拉取再合并
    console.warn(`区块 (${ix},${iz}) 超时，自动拆分为 4 个 1km×1km 子块拉取...`);
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const subBoxes = [
      [x0, z0, mx, mz],
      [mx, z0, x1, mz],
      [x0, mz, mx, z1],
      [mx, mz, x1, z1],
    ];
    const elements = [];
    for (const [sx0, sz0, sx1, sz1] of subBoxes) {
      const [sn, sw] = metersToLatLon(sx0, sz0);
      const [ss, se] = metersToLatLon(sx1, sz1);
      try {
        const sub = await queryOverpass(ss, sw, sn, se);
        if (Array.isArray(sub.elements)) elements.push(...sub.elements);
      } catch (e) {
        console.warn(`  子块跳过:`, e.message);
      }
      await new Promise((r) => setTimeout(r, 400));
    }
    const merged = { elements };
    await fs.writeFile(cacheFile, JSON.stringify(merged), 'utf-8');
    return merged;
  }
}

function getOrCreateTile(tileMap, tx, tz) {
  const key = `${tx}_${tz}`;
  let tile = tileMap.get(key);
  if (!tile) {
    tile = { tx, tz, b: [], r: [], w: [] };
    tileMap.set(key, tile);
  }
  return tile;
}

async function main() {
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.mkdir(TILES_DIR, { recursive: true });

  const cols = Math.ceil((MAX_X - MIN_X) / FETCH_STEP);
  const rows = Math.ceil((MAX_Z - MIN_Z) / FETCH_STEP);
  const totalBlocks = cols * rows;
  console.log(`准备分段拉取泉州 14km×10km OSM 数据，共 ${totalBlocks} 个 2km×2km 区块...`);

  const tileMap = new Map();
  const seenWays = new Set();
  let totalBuildings = 0;
  let totalRoads = 0;
  let totalWater = 0;

  let done = 0;
  for (let iz = 0; iz < rows; iz++) {
    for (let ix = 0; ix < cols; ix++) {
      const x0 = MIN_X + ix * FETCH_STEP;
      const x1 = Math.min(MAX_X, x0 + FETCH_STEP);
      const z0 = MIN_Z + iz * FETCH_STEP;
      const z1 = Math.min(MAX_Z, z0 + FETCH_STEP);

      done++;
      const raw = await fetchBlock(ix, iz, x0, z0, x1, z1);
      const nodeMap = new Map();
      for (const el of raw.elements ?? []) {
        if (el.type === 'node') {
          nodeMap.set(el.id, [el.lat, el.lon]);
        }
      }

      for (const el of raw.elements ?? []) {
        if (el.type !== 'way' || seenWays.has(el.id) || !Array.isArray(el.nodes) || el.nodes.length < 2) {
          continue;
        }
        seenWays.add(el.id);

        const tags = el.tags ?? {};
        const pts = el.nodes
          .map((id) => nodeMap.get(id))
          .filter(Boolean)
          .map(([lat, lon]) => latLonToMeters(lat, lon));
        if (pts.length < 2) continue;

        if (tags.building && pts.length >= 3) {
          // 简化过密轮廓节点，最多保留 16 个点减轻前端压力
          let poly = pts;
          if (poly.length > 16) {
            const step = Math.ceil(poly.length / 16);
            poly = poly.filter((_, idx) => idx % step === 0);
          }
          const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
          const cz = poly.reduce((s, p) => s + p[1], 0) / poly.length;
          if (cx < MIN_X || cx > MAX_X || cz < MIN_Z || cz > MAX_Z) continue;
          const tx = Math.floor(cx / TILE_SIZE);
          const tz = Math.floor(cz / TILE_SIZE);
          getOrCreateTile(tileMap, tx, tz).b.push([
            classifyBuildingCode(tags),
            parseBuildingHeight(tags),
            poly,
          ]);
          totalBuildings++;
        } else if (tags.highway) {
          const [lvl, width] = classifyRoad(tags.highway);
          // 道路按段中心分配到对应瓦片（若跨瓦片，每段都归入其所在瓦片，保证道路连续）
          const touched = new Set();
          for (let i = 0; i < pts.length - 1; i++) {
            const mx = (pts[i][0] + pts[i + 1][0]) * 0.5;
            const mz = (pts[i][1] + pts[i + 1][1]) * 0.5;
            if (mx < MIN_X || mx > MAX_X || mz < MIN_Z || mz > MAX_Z) continue;
            const tx = Math.floor(mx / TILE_SIZE);
            const tz = Math.floor(mz / TILE_SIZE);
            const k = `${tx}_${tz}`;
            if (!touched.has(k)) {
              touched.add(k);
              getOrCreateTile(tileMap, tx, tz).r.push([lvl, width, pts]);
            }
          }
          totalRoads++;
        } else if (tags.waterway || tags.natural === 'water') {
          const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
          const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
          if (cx < MIN_X || cx > MAX_X || cz < MIN_Z || cz > MAX_Z) continue;
          const tx = Math.floor(cx / TILE_SIZE);
          const tz = Math.floor(cz / TILE_SIZE);
          getOrCreateTile(tileMap, tx, tz).w.push([tags.natural === 'water' ? 1 : 0, pts]);
          totalWater++;
        }
      }

      console.log(`[${done}/${totalBlocks}] 区块 (${ix},${iz}) 完成 | 累计 建筑:${totalBuildings} 道路:${totalRoads} 水系:${totalWater}`);
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  // 写入非空瓦片与索引
  const validTileKeys = [];
  for (const [key, tile] of tileMap.entries()) {
    if (tile.b.length === 0 && tile.r.length === 0 && tile.w.length === 0) continue;
    validTileKeys.push(key);
    await fs.writeFile(path.join(TILES_DIR, `t_${key}.json`), JSON.stringify(tile), 'utf-8');
  }

  // 核心真实地标经纬度转局部坐标锚点（供 3D 场景与快捷传送精确对齐）
  const landmarkGeo = [
    { id: 'bell_tower', name: '泉州钟楼', lat: 24.9126, lon: 118.5872 },
    { id: 'kaiyuan_east', name: '开元寺东塔（镇国塔）', lat: 24.9144, lon: 118.5836 },
    { id: 'kaiyuan_west', name: '开元寺西塔（仁寿塔）', lat: 24.9144, lon: 118.5818 },
    { id: 'west_street', name: '西街', lat: 24.9130, lon: 118.5848 },
    { id: 'qingjing', name: '清净寺', lat: 24.9082, lon: 118.5906 },
    { id: 'tianhou', name: '天后宫·德济门', lat: 24.9016, lon: 118.5875 },
    { id: 'jinjiang_bridge', name: '晋江大桥', lat: 24.8920, lon: 118.6180 },
    { id: 'donghai_ferris', name: '东海泰禾摩天轮', lat: 24.8888, lon: 118.6475 },
    { id: 'xunpu', name: '蟳埔村', lat: 24.8928, lon: 118.6598 },
    { id: 'luoyang_bridge', name: '洛阳桥', lat: 24.9510, lon: 118.6745 },
  ];

  const landmarks = landmarkGeo.map((lm) => {
    const [x, z] = latLonToMeters(lm.lat, lm.lon);
    return { id: lm.id, name: lm.name, x, z };
  });

  const indexData = {
    meta: {
      source: 'OpenStreetMap Overpass API',
      attribution: '© OpenStreetMap contributors',
      center: { lat: CENTER_LAT, lon: CENTER_LON, label: '泉州钟楼' },
      bounds: { minX: MIN_X, maxX: MAX_X, minZ: MIN_Z, maxZ: MAX_Z },
      tileSize: TILE_SIZE,
      totalTiles: validTileKeys.length,
      totalBuildings,
      totalRoads,
      totalWater,
      generatedAt: new Date().toISOString(),
    },
    landmarks,
    tiles: validTileKeys,
  };

  await fs.writeFile(path.join(TILES_DIR, 'index.json'), JSON.stringify(indexData), 'utf-8');
  console.log(`\n切片全部完成！有效瓦片 ${validTileKeys.length} 块，建筑 ${totalBuildings} 栋，道路 ${totalRoads} 条 -> ${TILES_DIR}`);
}

main().catch((err) => {
  console.error('拉取失败:', err);
  process.exit(1);
});
