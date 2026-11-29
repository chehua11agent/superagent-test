/* 下载并切分 Kokoro 离线语音资产；模型 89MB，首次执行后写入 prototype/listening-vocab/kokoro/。 */
import { createWriteStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { join } from 'node:path';

const dir = join(process.cwd(), 'prototype/listening-vocab/kokoro');
const base = 'https://hf-mirror.com/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main';
const ort = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.5/dist';
const files = [
  ['config.json', `${base}/config.json`],
  ['tokenizer.json', `${base}/tokenizer.json`],
  ['tokenizer_config.json', `${base}/tokenizer_config.json`],
  ['voices/af_heart.bin', `${base}/voices/af_heart.bin`],
  ['ort/ort-wasm-simd-threaded.jsep.mjs', `${ort}/ort-wasm-simd-threaded.jsep.mjs`],
  ['ort/ort-wasm-simd-threaded.jsep.wasm', `${ort}/ort-wasm-simd-threaded.jsep.wasm`]
];
await mkdir(join(dir, 'voices'), { recursive: true });
await mkdir(join(dir, 'ort'), { recursive: true });
for (const [name, url] of files) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  await writeFile(join(dir, name), Buffer.from(await res.arrayBuffer()));
  console.log('wrote', name);
}
const modelUrl = `${base}/onnx/model_quantized.onnx`;
const res = await fetch(modelUrl);
const data = Buffer.from(await res.arrayBuffer());
const size = 23_000_000;
for (let i = 0; i * size < data.length; i += 1) {
  const part = data.subarray(i * size, (i + 1) * size);
  await writeFile(join(dir, `model.part${i}`), part);
  console.log('wrote', `model.part${i}`, part.length);
}
