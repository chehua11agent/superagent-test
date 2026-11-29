#!/usr/bin/env node
// 把公开歌单导入成「歌名 + 2607 词命中索引」，不保存歌词全文/音频。
// 用法：
//   node scripts/import-playlist.mjs --url "https://music.163.com/#/playlist?id=75182300"
//   node scripts/import-playlist.mjs --url "https://y.qq.com/n/ryqq/playlist/9814799541" --songs qq-songs.json
// QQ 歌单页是 JS 渲染且旧接口有反爬，脚本不绕过；QQ 需要提供歌曲列表 JSON（title/artist）。
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const dataDir = path.join(root, 'data/cet4-listening');
const words = JSON.parse(await readFile(path.join(dataDir, 'words.json'), 'utf8')).words;
const ids = new Set(words.map((word) => word.id));
const tokenRe = /[a-z]+(?:'[a-z]+)?/g;

function matchWords(text) {
  const lower = String(text || '').toLowerCase().replace(/’/g, "'");
  return [...new Set((lower.match(tokenRe) || []).filter((token) => ids.has(token)))].sort();
}

function arg(name, fallback = '') {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

async function json(url, referer = '') {
  const response = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', ...(referer ? { Referer: referer } : {}) } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.json();
}

async function importNetease(url) {
  const id = (url.match(/playlist\?id=(\d+)/) || url.match(/playlist\/(\d+)/) || [])[1];
  if (!id) throw new Error('网易云链接里没有 playlist id');
  const detail = await json(`https://music.163.com/api/playlist/detail?id=${id}`, 'https://music.163.com/');
  const result = detail.result;
  const songs = [];
  for (const track of result.tracks || []) {
    const lyric = await json(`https://music.163.com/api/song/lyric?id=${track.id}&lv=1&kv=1&tv=-1`, 'https://music.163.com/');
    const text = `${track.name} ${(track.artists || []).map((a) => a.name).join(' ')} ${lyric?.lrc?.lyric || ''}`;
    songs.push({ title: track.name, artist: (track.artists || []).map((a) => a.name).join('/'), id: track.id, url: `https://music.163.com/#/song?id=${track.id}`, words: matchWords(text) });
  }
  return { id: `ne-${id}`, platform: 'netease', url, title: result.name, owner: result.creator?.nickname || '', songs };
}

async function importQQ(url, songsPath) {
  const id = (url.match(/playlist\/(\d+)/) || url.match(/disstid=(\d+)/) || [])[1];
  if (!id) throw new Error('QQ 链接里没有 playlist id');
  if (!songsPath) throw new Error('QQ 歌单需要 --songs songs.json（[{title, artist}]）；脚本不绕过反爬');
  const list = JSON.parse(await readFile(path.resolve(songsPath), 'utf8'));
  const songs = [];
  for (const song of list) {
    const keyword = encodeURIComponent(`${song.title} ${song.artist}`);
    const search = await json(`https://c.y.qq.com/soso/fcgi-bin/client_search_cp?p=1&n=1&w=${keyword}&format=json`, 'https://y.qq.com/');
    const found = search?.data?.song?.list?.[0];
    if (!found) continue;
    const lyric = await json(`https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=${found.songmid}&format=json&nobase64=1`, 'https://y.qq.com/');
    const text = `${song.title} ${song.artist} ${lyric?.lyric || ''}`;
    songs.push({ title: song.title, artist: song.artist, mid: found.songmid, url: `https://y.qq.com/n/ryqq/songDetail/${found.songmid}`, words: matchWords(text) });
  }
  return { id: `qq-${id}`, platform: 'qq', url, title: arg('--title', 'QQ 歌单'), owner: arg('--owner', ''), songs };
}

const url = arg('--url');
if (!url) {
  console.error('用法：node scripts/import-playlist.mjs --url <歌单链接> [--songs qq-songs.json]');
  process.exit(1);
}
const platform = arg('--platform', url.includes('music.163.com') || url.includes('163cn') ? 'netease' : 'qq');
const playlist = platform === 'netease' ? await importNetease(url) : await importQQ(url, arg('--songs'));
const target = path.join(dataDir, 'playlists.json');
const doc = JSON.parse(await readFile(target, 'utf8'));
const existing = doc.playlists.findIndex((entry) => entry.id === playlist.id);
if (existing >= 0) doc.playlists[existing] = playlist; else doc.playlists.push(playlist);
await writeFile(target, `${JSON.stringify(doc, null, 1)}\n`);
console.log(`导入 ${playlist.title}：${playlist.songs.length} 首，${new Set(playlist.songs.flatMap((song) => song.words)).size} 个四级词 → ${target}`);
