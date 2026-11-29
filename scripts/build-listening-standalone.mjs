#!/usr/bin/env node
// 生成单文件版原型，方便用 htmlpreview / 文件分享直接打开。
// 输出：prototype/listening-vocab/standalone.html
import { readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'prototype/listening-vocab');

const html = await readFile(join(DIR, 'index.html'), 'utf8');
const css = await readFile(join(DIR, 'styles.css'), 'utf8');
const scripts = {
  'data.js': await readFile(join(DIR, 'data.js'), 'utf8'),
  'srs.js': await readFile(join(DIR, 'srs.js'), 'utf8'),
  'questions.js': await readFile(join(DIR, 'questions.js'), 'utf8'),
  'kokoro-loader.js': await readFile(join(DIR, 'kokoro-loader.js'), 'utf8'),
  'app.js': await readFile(join(DIR, 'app.js'), 'utf8')
};

const safeScript = (source) => source.replace(/<\/script/gi, '<\\/script');

let out = html
  .replace('<link rel="stylesheet" href="styles.css" />', () => `<style>\n${css}\n</style>`);

for (const [name, source] of Object.entries(scripts)) {
  out = out.replace(`<script src="${name}"></script>`, () => `<script>\n${safeScript(source)}\n</script>`);
}

out = out.replace(
  '<title>LISTEN//CET4 · 四级听力词汇 15 天冲刺</title>',
  '<title>LISTEN//CET4 · 四级听力词汇 15 天冲刺</title>\n    <meta name="description" content="CET-4 听力词汇本地练习页（单文件版）" />'
);

await writeFile(join(DIR, 'standalone.html'), out);
console.log(`wrote ${join(DIR, 'standalone.html')} (${(out.length / 1024).toFixed(0)} KiB)`);
