/**
 * 从 OpenStreetMap Overpass API 拉取泉州开元寺东西塔 & 西街周边建筑与道路数据
 * 并转换为以开元寺为原点的局部平面坐标（米），输出到 public/data/quanzhou-west-street.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = path.resolve(__dirname, '../public/data/quanzhou-west-street.json');

// 泉州开元寺核心区域中心点（约东西塔位置）
const CENTER_LAT = 24.9135;
const CENTER_LON = 118.5835;

// 拉取范围：约 700m x 700m（覆盖开元寺、西街、钟楼周边）
const LAT_DELTA = 0.0032;
const LON_DELTA = 0.0035;

const SOUTH = CENTER_LAT - LAT_DELTA;
const NORTH = CENTER_LAT + LAT_DELTA;
const WEST = CENTER_LON - LON_DELTA;
const EAST = CENTER_LON + LON_DELTA;

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

const QUERY = `
[out:json][timeout:25];
(
  way["building"](${SOUTH},${WEST},${NORTH},${EAST});
  way["highway"](${SOUTH},${WEST},${NORTH},${EAST});
  way["waterway"](${SOUTH},${WEST},${NORTH},${EAST});
);
out body;
>;
out skel qt;
`.trim();

/**
 * 经纬度转局部平面坐标（单位：米，X 朝东，Z 朝南）
 */
function latLonToMeters(lat, lon) {
  const metersPerDegLat = 111320;
  const metersPerDegLon = 111320 * Math.cos((CENTER_LAT * Math.PI) / 180);
  const x = (lon - CENTER_LON) * metersPerDegLon;
  const z = -(lat - CENTER_LAT) * metersPerDegLat;
  return [Number(x.toFixed(2)), Number(z.toFixed(2))];
}

/**
 * 解析建筑高度（米）
 */
function parseBuildingHeight(tags = {}) {
  if (tags.height) {
    const parsed = parseFloat(String(tags.height).replace(/[^\d.]/g, ''));
    if (!Number.isNaN(parsed) && parsed > 1) return Math.min(parsed, 80);
  }
  if (tags['building:levels']) {
    const levels = parseFloat(String(tags['building:levels']));
    if (!Number.isNaN(levels) && levels > 0) return Math.min(levels * 3.3, 80);
  }
  if (tags.building === 'pagoda' || tags.historic === 'pagoda') return 42;
  if (tags.building === 'temple' || tags.amenity === 'place_of_worship') return 11;
  if (tags.building === 'residential' || tags.building === 'house') return 8.5;
  if (tags.building === 'commercial' || tags.building === 'retail') return 10.5;
  return 7.5;
}

/**
 * 归类建筑风格，便于后续红砖/灰瓦/现代材质区分
 */
function classifyBuilding(tags = {}) {
  if (tags.building === 'pagoda' || tags.historic === 'pagoda') return 'pagoda';
  if (tags.building === 'temple' || tags.amenity === 'place_of_worship') return 'temple';
  if (tags.building === 'commercial' || tags.building === 'retail' || tags.shop) return 'shophouse';
  if (tags.building === 'residential' || tags.building === 'house' || tags.building === 'yes') {
    return 'minnan_house';
  }
  return 'modern';
}

async function fetchOverpassData() {
  let lastError = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      console.log(`正在请求 Overpass 接口: ${endpoint}`);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          Accept: 'application/json',
          'User-Agent': 'quanzhou-online-preview/0.1 (local-dev)',
        },
        body: `data=${encodeURIComponent(QUERY)}`,
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      return await res.json();
    } catch (err) {
      lastError = err;
      console.warn(`接口失败 (${endpoint}):`, err.message);
    }
  }
  throw lastError ?? new Error('所有 Overpass 接口均请求失败');
}

async function main() {
  const raw = await fetchOverpassData();
  const nodeMap = new Map();

  for (const el of raw.elements ?? []) {
    if (el.type === 'node') {
      nodeMap.set(el.id, [el.lat, el.lon]);
    }
  }

  const buildings = [];
  const roads = [];
  const waterways = [];

  for (const el of raw.elements ?? []) {
    if (el.type !== 'way' || !Array.isArray(el.nodes) || el.nodes.length < 2) continue;
    const tags = el.tags ?? {};
    const points = el.nodes
      .map((id) => nodeMap.get(id))
      .filter(Boolean)
      .map(([lat, lon]) => latLonToMeters(lat, lon));

    if (points.length < 2) continue;

    if (tags.building && points.length >= 3) {
      buildings.push({
        id: el.id,
        name: tags.name || tags['name:zh'] || '',
        kind: classifyBuilding(tags),
        height: parseBuildingHeight(tags),
        points,
      });
    } else if (tags.highway) {
      roads.push({
        id: el.id,
        name: tags.name || '',
        highway: tags.highway,
        points,
      });
    } else if (tags.waterway) {
      waterways.push({
        id: el.id,
        name: tags.name || '',
        points,
      });
    }
  }

  const output = {
    meta: {
      source: 'OpenStreetMap Overpass API',
      attribution: '© OpenStreetMap contributors',
      center: { lat: CENTER_LAT, lon: CENTER_LON, label: '泉州开元寺·西街片区' },
      boundsMeters: {
        width: Number(((EAST - WEST) * 111320 * Math.cos((CENTER_LAT * Math.PI) / 180)).toFixed(0)),
        height: Number(((NORTH - SOUTH) * 111320).toFixed(0)),
      },
      generatedAt: new Date().toISOString(),
    },
    buildings,
    roads,
    waterways,
  };

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, JSON.stringify(output), 'utf-8');
  console.log(
    `拉取完成: 建筑 ${buildings.length} 栋, 道路 ${roads.length} 条, 水系 ${waterways.length} 条 -> ${OUTPUT_PATH}`
  );
}

main().catch((err) => {
  console.error('拉取失败:', err);
  process.exit(1);
});
