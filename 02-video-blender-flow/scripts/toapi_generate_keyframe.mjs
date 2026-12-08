/**
 * 使用 ToAPIs (toapis.cn) 生成泉州电影级实拍参考图 / Flow V2V 首帧图
 * 需设置环境变量 TOAPIS_API_KEY
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../output');
const API_KEY = process.env.TOAPIS_API_KEY;

if (!API_KEY) {
  console.error('未检测到环境变量 TOAPIS_API_KEY，请先设置后再运行。');
  process.exit(1);
}

const PROMPT =
  'Photorealistic Unreal Engine 5 style third-person game screenshot, back view of a young woman wearing traditional Quanzhou Xunpu floral hairpin headdress (Zanhuawei) walking down a damp cobblestone alley in Quanzhou West Street, weathered Minnan red brick houses, outdoor AC units, red lanterns, Kaiyuan Temple stone pagoda in misty background, overcast cinematic lighting, 4k realistic textures';

async function main() {
  console.log('正在调用 ToAPIs 生成电影级首帧参考图...');
  const createRes = await fetch('https://toapis.cn/v1/images/generations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-image-2',
      prompt: PROMPT,
      size: '16:9',
      resolution: '2k',
      n: 1,
    }),
  });
  if (!createRes.ok) {
    throw new Error(`创建任务失败: ${createRes.status} ${await createRes.text()}`);
  }
  const task = await createRes.json();

  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const pollRes = await fetch(`https://toapis.cn/v1/images/generations/${task.id}`, {
      headers: { Authorization: `Bearer ${API_KEY}` },
    });
    const data = await pollRes.json();
    if (data.status === 'completed') {
      const url = data.result?.data?.[0]?.url;
      if (!url) throw new Error('返回结果缺少图片 URL');
      const imgRes = await fetch(url);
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
