"""
从 AWS Open Data Terrarium 公开高程瓦片 (zoom=12) 采样泉州 14km × 10km 真实海拔网格
- 原点 (0, 0) 位于泉州钟楼 (24.9126, 118.5872)
- 覆盖 X ∈ [-3500, 10500], Z ∈ [-4500, 5500]，网格步长 100m (141 × 101)
- 解码公式: elevation = (R * 256 + G + B / 256) - 32768
"""
import io
import json
import math
import os
import urllib.request
from PIL import Image

CENTER_LAT = 24.9126
CENTER_LON = 118.5872
M_PER_LAT = 111320.0
M_PER_LON = 111320.0 * math.cos(math.radians(CENTER_LAT))

MIN_X, MAX_X = -3500, 10500
MIN_Z, MAX_Z = -4500, 5500
STEP = 100
ZOOM = 12

OUT_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "../public/data/quanzhou-dem.json")
)


def latlon_to_tile_pixel(lat, lon, z):
    n = 2 ** z
    xtile_f = (lon + 180.0) / 360.0 * n
    lat_rad = math.radians(lat)
    ytile_f = (1.0 - math.log(math.tan(lat_rad) + 1.0 / math.cos(lat_rad)) / math.pi) / 2.0 * n
    tx = int(math.floor(xtile_f))
    ty = int(math.floor(ytile_f))
    px = min(255, max(0, int((xtile_f - tx) * 256)))
    py = min(255, max(0, int((ytile_f - ty) * 256)))
    return tx, ty, px, py


def main():
    cols = (MAX_X - MIN_X) // STEP + 1  # 141
    rows = (MAX_Z - MIN_Z) // STEP + 1  # 101

    tile_cache = {}

    def get_tile(tx, ty):
        k = (tx, ty)
        if k not in tile_cache:
            url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{ZOOM}/{tx}/{ty}.png"
            req = urllib.request.Request(url, headers={"User-Agent": "quanzhou-online/1.0"})
            data = urllib.request.urlopen(req, timeout=20).read()
            tile_cache[k] = Image.open(io.BytesIO(data)).convert("RGB")
        return tile_cache[k]

    heights = []
    min_h = 1e9
    max_h = -1e9

    for iz in range(rows):
        z = MIN_Z + iz * STEP
        lat = CENTER_LAT - z / M_PER_LAT
        for ix in range(cols):
            x = MIN_X + ix * STEP
            lon = CENTER_LON + x / M_PER_LON
            tx, ty, px, py = latlon_to_tile_pixel(lat, lon, ZOOM)
            img = get_tile(tx, ty)
            r, g, b = img.getpixel((px, py))
            elev = (r * 256.0 + g + b / 256.0) - 32768.0
            # 将钟楼/市区基准平地海拔(~8m)压平到 0m，保留山体起伏
            h = round(max(0.0, elev - 8.0), 1)
            heights.append(h)
            min_h = min(min_h, h)
            max_h = max(max_h, h)

    payload = {
        "minX": MIN_X,
        "maxX": MAX_X,
        "minZ": MIN_Z,
        "maxZ": MAX_Z,
        "step": STEP,
        "cols": cols,
        "rows": rows,
        "heights": heights,
    }
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f)
    print(f"DEM 采样完成: {cols}x{rows} ({len(heights)} 点), 使用瓦片 {len(tile_cache)} 张, 海拔范围 [{min_h}m ~ {max_h}m] -> {OUT_PATH}")


if __name__ == "__main__":
    main()
