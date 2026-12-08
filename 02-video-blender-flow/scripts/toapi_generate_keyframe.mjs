/**
 * 使用 ToAPIs (toapis.cn) 生成泉州电影级实拍参考图 / Flow V2V 首帧图
 * 支持自动读取环境变量 IMAGE_API_KEY 或 TOAPIS_API_KEY（切勿硬编码）
 * 若存在 ../output/quanzhou_clay_frame1.png，则自动上传并走图生图对齐构图
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../output');
const BASE_URL = (process.env.IMAGE_API_BASE || 'https://toapis.cn/v1').replace(/\/+$/, '');
const API_KEY = process.env.IMAGE_API_KEY || process.env.TOAPIS_API_KEY || '';

if (!API_KEY) {
  console.error('未检测到环境变量 IMAGE_API_KEY 或 TOAPIS_API_KEY，请先设置后再运行。');
  process.exit(1);
}

const TEXT_PROMPT =
  'Photorealistic Unreal Engine 5 style third-person game screenshot, back view of a young woman wearing traditional Quanzhou Xunpu floral hairpin headdress (Zanhuawei) walking down a damp cobblestone alley in Quanzhou West Street, weathered Minnan red brick houses, outdoor AC units, red lanterns, Kaiyuan Temple stone pagoda in misty background, overcast cinematic lighting, 4k realistic textures';

const I2I_PROMPT =
  'Transform this 3D grey clay street layout into photorealistic Unreal Engine 5 style real-time footage while strictly preserving the exact camera angle, building geometry, and perspective. Back view of a young woman wearing traditional Quanzhou Xunpu floral hairpin headdress (Zanhuawei) walking along damp cobblestone alley in Quanzhou West Street, weathered Minnan red brick walls, wooden shutters, hanging red lanterns, Kaiyuan stone pagoda in misty distance, overcast cinematic daylight, puddle reflections, 4k realistic textures';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function uploadRefImage(filePath) {
  const buf = await fs.readFile(filePath);
  const fd = new FormData();
  fd.append('file', new Blob([new Uint8Array(buf)], { type: 'image/png' }), 'clay_frame1.png');
  const res = await fetch(`${BASE_URL}/uploads/images`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: fd,
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json();
  const url = json.data?.url || json.url;
  if (!res.ok || !url) {
    throw new Error(`上传参考图失败: ${res.status} ${JSON.stringify(json)}`);
  }
  return url;
}

async function createTaskWithModel(model, payload) {
  return fetch(`${BASE_URL}/images/generations`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...payload, model }),
    signal: AbortSignal.timeout(30_000),
  });
}

async function main() {
  const frame1Path = path.join(OUT_DIR, 'quanzhou_clay_frame1.png');
  let imageUrls = [];
  let prompt = TEXT_PROMPT;

  let hasFrame1 = false;
  try {
    await fs.access(frame1Path);
    hasFrame1 = true;
  } catch {
    hasFrame1 = false;
  }

  if (hasFrame1) {
    console.log('检测到灰模首帧图，正在上传用于图生图构图对齐...');
    const refUrl = await uploadRefImage(frame1Path);
    imageUrls = [refUrl];
    prompt = I2I_PROMPT;
    console.log('灰模首帧上传成功，已启用构图对齐模式。');
  } else {
    console.log('未检测到 quanzhou_clay_frame1.png，使用纯文生图模式。');
  }

  const models = ['gpt-image-2.6-flare-official', 'gpt-image-2-official'];
  const basePayload = {
    prompt,
    size: '16:9',
    n: 1,
    resolution: '2k',
    response_format: 'url',
    ...(imageUrls.length ? { image_urls: imageUrls } : {}),
  };

  let createRes = null;
  let lastErrText = '';
  for (const model of models) {
    console.log(`正在提交 ToAPIs 生图任务（模型: ${model}）...`);
    createRes = await createTaskWithModel(model, basePayload);
    if (createRes.ok) break;
    lastErrText = await createRes.text();
    if (createRes.status !== 404 && createRes.status < 500) {
      throw new Error(`创建任务失败: ${createRes.status} ${lastErrText}`);
    }
    console.warn(`模型 ${model} 返回 ${createRes.status}，尝试回退下一个模型...`);
  }

  if (!createRes || !createRes.ok) {
    throw new Error(`所有模型均创建任务失败: ${createRes?.status} ${lastErrText}`);
  }

  const task = await createRes.json();
  const taskId = task.id ?? task.task_id;
  if (!taskId) {
    throw new Error(`响应缺少任务 ID: ${JSON.stringify(task)}`);
  }

  for (let i = 0; i < 100; i++) {
    await sleep(i < 10 ? 1800 : 3000);
    const pollRes = await fetch(`${BASE_URL}/images/generations/${taskId}`, {
      headers: { Authorization: `Bearer ${API_KEY}` },
      signal: AbortSignal.timeout(20_000),
    });
    const data = await pollRes.json();
    if (data.status === 'completed') {
      const url = data.result?.data?.[0]?.url;
      if (!url) throw new Error('返回结果缺少图片 URL');
      const imgRes = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      const buf = Buffer.from(await imgRes.arrayBuffer());
      await fs.mkdir(OUT_DIR, { recursive: true });
      const outPath = path.join(OUT_DIR, 'quanzhou_flow_keyframe.png');
      await fs.writeFile(outPath, buf);
      console.log(`已保存首帧参考图: ${outPath}`);
      return;
    }
    if (data.status === 'failed') {
      throw new Error(`生成失败: ${JSON.stringify(data)}`);
    }
  }
  throw new Error('轮询超时');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
