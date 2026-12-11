/**
 * 专门从 OSM 拉取 14km×10km 泉州真实大面积水系（晋江/洛阳江/西湖，含 relation multipolygon）与公园/广场
 * 输出到 public/data/quanzhou-water-parks.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '../public/data/quanzhou-water-parks.json');

const CENTER_LAT = 24.9126;
const CENTER_LON = 118.5872;
const M_PER_LAT = 111320;
const M_PER_LON = 111320 * Math.cos((CENTER_LAT * Math.PI) / 180);

const MIN_X = -3500;
const MAX_X = 10500;
const MIN_Z = -4500;
const MAX_Z = 5500;

function metersToLatLon(x, z) {
  return [CENTER_LAT - z / M_PER_LAT, CENTER_LON + x / M_PER_LON];
}

function latLonToMeters(lat, lon) {
  return [
    Number(((lon - CENTER_LON) * M_PER_LON).toFixed(1)),
    Number((-(lat - CENTER_LAT) * M_PER_LAT).toFixed(1)),
  ];
}

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

async function main() {
  const [north, west] = metersToLatLon(MIN_X, MIN_Z);
  const [south, east] = metersToLatLon(MAX_X, MAX_Z);

  const query = `
[out:json][timeout:60];
(
  way["natural"="water"](${south},${west},${north},${east});
  relation["natural"="water"](${south},${west},${north},${east});
  way["waterway"="riverbank"](${south},${west},${north},${east});
  way["leisure"~"park|garden|stadium"](${south},${west},${north},${east});
  relation["leisure"~"park|garden|stadium"](${south},${west},${north},${east});
  way["landuse"="grass"](${south},${west},${north},${east});
  way["amenity"="place_of_worship"](${south},${west},${north},${east});
);
out body;
>;
out skel qt;
`.trim();

  let data = null;
  for (const ep of ENDPOINTS) {
    try {
      console.log('正在拉取水系与公共场地(含 relation):', ep);
      const res = await fetch(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(65000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      data = await res.json();
      if ((data.elements?.length ?? 0) > 0) break;
    } catch (e) {
      console.warn('失败:', e.message);
    }
  }
  if (!data) throw new Error('水系与公共场地拉取失败');

  const nodeMap = new Map();
  const wayMap = new Map();
  for (const el of data.elements ?? []) {
    if (el.type === 'node') nodeMap.set(el.id, [el.lat, el.lon]);
    if (el.type === 'way') wayMap.set(el.id, el);
  }

  const waters = [];
  const parks = [];
  const plazas = [];
  const usedWays = new Set();

  function simplify(pts, maxPts = 64) {
    if (pts.length <= maxPts) return pts;
    const step = Math.ceil(pts.length / maxPts);
    return pts.filter((_, i) => i % step === 0);
  }

  function wayToPts(w) {
    if (!w || !Array.isArray(w.nodes)) return [];
    return w.nodes
      .map((id) => nodeMap.get(id))
      .filter(Boolean)
      .map(([lat, lon]) => latLonToMeters(lat, lon));
  }

  // 先处理 relation 中的 outer ways
  for (const el of data.elements ?? []) {
    if (el.type !== 'relation' || !Array.isArray(el.members)) continue;
    const tags = el.tags ?? {};
    const isWater = tags.natural === 'water' || tags.waterway === 'riverbank';
    const isPark = !isWater;
    for (const m of el.members) {
      if (m.type === 'way' && m.role === 'outer') {
        const w = wayMap.get(m.ref);
        if (!w) continue;
        usedWays.add(w.id);
        const pts = simplify(wayToPts(w), 64);
        if (pts.length < 3) continue;
        if (isWater) waters.push({ name: tags.name || '', pts });
        else if (isPark) parks.push({ name: tags.name || '', pts });
      }
    }
  }

  // 再处理独立 way
  for (const el of data.elements ?? []) {
    if (el.type !== 'way' || usedWays.has(el.id)) continue;
    const tags = el.tags ?? {};
    const pts = simplify(wayToPts(el), 48);
    if (pts.length < 3) continue;
    if (tags.natural === 'water' || tags.waterway === 'riverbank') {
      waters.push({ name: tags.name || '', pts });
    } else if (tags.amenity === 'place_of_worship' || tags.leisure === 'stadium') {
      plazas.push({ name: tags.name || '', pts });
    } else if (tags.leisure || tags.landuse) {
      parks.push({ name: tags.name || '', pts });
    }
  }

  await fs.writeFile(OUT_PATH, JSON.stringify({ waters, parks, plazas }), 'utf-8');
  console.log(`完成: 真实水域 ${waters.length} 块, 公园绿地 ${parks.length} 块, 公共广场/宗教院落 ${plazas.length} 块`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
