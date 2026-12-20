// 生成编辑器使用的双语数据表（来源：Pokemon Chinese/pokemon-dataset-zh，52poke 数据集）
// 用法：node scripts/build-data.mjs [dataset-data-dir]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const src =
  process.argv[2] ||
  '/Users/klx1204/Downloads/Pokemon Chinese/pokemon-dataset-zh/data';
const outDir = path.join(root, 'src/data/zh');
fs.mkdirSync(outDir, { recursive: true });

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

// ---------- 宝可梦 ----------
const pokemonDir = path.join(src, 'pokemon');
const species = [];
const missing = [];
for (const file of fs.readdirSync(pokemonDir).filter((f) => f.endsWith('.json')).sort()) {
  try {
    const d = readJson(path.join(pokemonDir, file));
    const id = parseInt(d.pokedex_id, 10);
    if (!Number.isFinite(id)) continue;
    const form = Array.isArray(d.forms) && d.forms[0] ? d.forms[0] : {};
    const st = Array.isArray(d.stats) && d.stats[0] ? d.stats[0].data : {};
    const g = (k) => parseInt(String(st[k] ?? '0').replace(/[^0-9]/g, ''), 10) || 0;
    species.push({
      id,
      zh: d.name_zh,
      en: d.name_en,
      types: form.types || [],
      category: form.category || '',
      abilities: (form.abilities || []).map((a) => a.name),
      base: {
        hp: g('hp'),
        atk: g('attack'),
        def: g('defense'),
        spe: g('speed'),
        spa: g('sp_attack'),
        spd: g('sp_defense'),
      },
      exp100: form.experience_100 || '',
      genderRatio: form.gender_ratio || null,
      eggGroups: form.egg_groups || [],
    });
  } catch (e) {
    missing.push(file + ': ' + e.message);
  }
}
species.sort((a, b) => a.id - b.id);
fs.writeFileSync(path.join(outDir, 'species.json'), JSON.stringify(species));
console.log('species', species.length, 'missing', missing.length, missing.slice(0, 3));
const badBase = species.filter((s) => !s.base.hp);

// ---------- 招式 ----------
const moveList = readJson(path.join(src, 'move_list.json'));
const moves = moveList
  .map((m) => ({
    id: parseInt(m.id, 10),
    zh: m.name_zh,
    en: m.name_en,
    type: m.type,
    cat: m.category,
    power: m.power === '—' || m.power === '-' || m.power == null ? null : parseInt(m.power, 10),
    acc: m.accuracy === '—' || m.accuracy === '-' || m.accuracy == null ? null : parseInt(m.accuracy, 10),
    pp: parseInt(String(m.pp).replace(/[^0-9]/g, ''), 10) || 0,
    desc: m.description || '',
  }))
  .sort((a, b) => a.id - b.id);
fs.writeFileSync(path.join(outDir, 'moves.json'), JSON.stringify(moves));
console.log('moves', moves.length, 'maxId', moves.at(-1)?.id);

// ---------- 特性 ----------
const abilityList = readJson(path.join(src, 'ability_list.json'));
const abilities = abilityList
  .map((a) => ({ id: parseInt(a.id, 10), zh: a.name_zh, en: a.name_en, desc: a.description || '' }))
  .sort((a, b) => a.id - b.id);
fs.writeFileSync(path.join(outDir, 'abilities.json'), JSON.stringify(abilities));
console.log('abilities', abilities.length);

// ---------- 道具 ----------
function flattenItems(node, pathArr, out) {
  if (Array.isArray(node)) {
    for (const c of node) flattenItems(c, pathArr, out);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const cat = node.name || '';
  const nextPath = cat ? [...pathArr, cat] : pathArr;
  if (node.type === 'item') {
    out.push({
      zh: node.name_zh,
      en: node.name_en,
      pocket: nextPath[0] || '',
      cats: nextPath.slice(1),
      desc: node.description || '',
    });
  }
  for (const c of node.children || []) flattenItems(c, nextPath, out);
}
const items = [];
flattenItems(readJson(path.join(src, 'item_list.json')), [], items);
fs.writeFileSync(path.join(outDir, 'items-wiki.json'), JSON.stringify(items));
console.log('items(wiki)', items.length);

// ---------- 性格 ----------
// 顺序使用游戏内性格编号（待游戏验证/映射后更新 natures.json）
const natures = [
  ['勤奋', 'Hardy', null, null],
  ['怕寂寞', 'Lonely', 'atk', 'def'],
  ['勇敢', 'Brave', 'atk', 'spe'],
  ['固执', 'Adamant', 'atk', 'spa'],
  ['顽皮', 'Naughty', 'atk', 'spd'],
  ['大胆', 'Bold', 'def', 'atk'],
  ['坦率', 'Docile', null, null],
  ['悠闲', 'Relaxed', 'def', 'spe'],
  ['淘气', 'Impish', 'def', 'spa'],
  ['乐天', 'Lax', 'def', 'spd'],
  ['胆小', 'Timid', 'spe', 'atk'],
  ['急躁', 'Hasty', 'spe', 'def'],
  ['认真', 'Serious', null, null],
  ['爽朗', 'Jolly', 'spe', 'spa'],
  ['天真', 'Naive', 'spe', 'spd'],
  ['内敛', 'Modest', 'spa', 'atk'],
  ['慢吞吞', 'Mild', 'spa', 'def'],
  ['冷静', 'Quiet', 'spa', 'spe'],
  ['害羞', 'Bashful', null, null],
  ['马虎', 'Rash', 'spa', 'spd'],
  ['温和', 'Calm', 'spd', 'atk'],
  ['温顺', 'Gentle', 'spd', 'def'],
  ['自大', 'Sassy', 'spd', 'spe'],
  ['慎重', 'Careful', 'spd', 'spa'],
  ['浮躁', 'Quirky', null, null],
];
fs.writeFileSync(
  path.join(outDir, 'natures.json'),
  JSON.stringify(natures.map(([zh, en, up, down], i) => ({ id: i, zh, en, up, down }))),
);
console.log('done; species with zero base:', badBase.length);
