/**
 * 使用 ToAPIs (toapis.cn) 为方案 1 生成泉州写实街景看板/古建门面贴图
 * 需先在系统或终端设置环境变量 TOAPIS_API_KEY
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/textures/toapi');

const API_KEY = process.env.TOAPIS_API_KEY;
if (!API_KEY) {
  console.error('未检测到环境变量 TOAPIS_API_KEY，请先设置后再运行。');
  process.exit(1);
}

const PROMPTS = [
  {
    file: 'quanzhou-shop-sign-1.png',
    prompt:
      'Photorealistic storefront signboard of an old Quanzhou Minnan snack shop at night, warm glowing lantern light, traditional Chinese calligraphy reading 西街面线糊, weathered red brick wall texture, straight front view, clean architectural texture',
    size: '16:9',
  },
  {
    file: 'quanzhou-arcade-facade.png',
    prompt:
      'Photorealistic front elevation texture of Quanzhou Zhongshan Road Nanyang style arcade building (Qilou) at night, warm indoor shop lights, carved plaster arches, wooden shutters, straight orthographic texture',
    size: '1:1',
  },
];

async function generateOne(item) {
  console.log(`正在请求 ToAPIs 生成贴图: ${item.file} ...`);
  const createRes = await fetch('https://toapis.cn/v1/images/generations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-image-2',
      prompt: item.prompt,
      size: item.size,
      resolution: '1k',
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
      await fs.writeFile(path.join(OUT_DIR, item.file), buf);
      console.log(`已保存: ${path.join(OUT_DIR, item.file)}`);
      return;
    }
    if (data.status === 'failed') {
      throw new Error(`任务失败: ${JSON.stringify(data)}`);
    }
  }
  throw new Error('轮询超时');
}

async function main() {
  for (const item of PROMPTS) {
    await generateOne(item);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
