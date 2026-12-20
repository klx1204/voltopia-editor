// 生成招式学习表（来源：pokemon-dataset-zh 的 learnable_moves / machine_moves / egg_moves）
// 作者未公布 Voltopia 自有学习表，这里用 52poke 数据集作为游戏内合法性参考。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = process.argv[2] || '/Users/klx1204/Downloads/Pokemon Chinese/pokemon-dataset-zh/data';
const out = path.join(root, 'src/data/game/learnsets.json');
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const moveList = read(path.join(src, 'move_list.json'));
const nameToId = new Map();
for (const m of moveList) if (/^\d+$/.test(String(m.id))) nameToId.set(m.name_zh, parseInt(m.id, 10));

const result = {};
let unmatched = 0;
const files = fs.readdirSync(path.join(src, 'pokemon')).filter((f) => f.endsWith('.json'));
for (const f of files) {
  const d = read(path.join(src, 'pokemon', f));
  const id = parseInt(d.pokedex_id, 10);
  if (!Number.isFinite(id)) continue;
  const levelUpMap = new Map();
  const firstForm = (arr) => (Array.isArray(arr) && arr[0] ? arr[0].data || [] : []);
  for (const e of firstForm(d.learnable_moves)) {
    const mid = nameToId.get(e.name);
    if (!mid) {
      unmatched++;
      continue;
    }
    let lv = parseInt(String(e.level), 10);
    if (!Number.isFinite(lv)) lv = 1; // “—” 表示进化/初始招式，按 Lv.1 处理
    if (!levelUpMap.has(mid) || lv < levelUpMap.get(mid)) levelUpMap.set(mid, lv);
  }
  const levelUp = Array.from(levelUpMap.entries())
    .map(([move, level]) => ({ move, level }))
    .sort((a, b) => a.level - b.level || a.move - b.move);
  const egg = [];
  for (const e of firstForm(d.egg_moves)) {
    const mid = nameToId.get(e.name);
    if (mid && !egg.includes(mid)) egg.push(mid);
  }
  const tm = [];
  for (const e of firstForm(d.machine_moves)) {
    const mid = nameToId.get(e.name);
    if (mid && !tm.includes(mid)) tm.push(mid);
  }
  // 教学/其他：learnable 中不属于升级、蛋、TM 的招式
  const tutor = [];
  const known = new Set([...levelUpMap.keys(), ...egg, ...tm]);
  for (const e of firstForm(d.learnable_moves)) {
    const mid = nameToId.get(e.name);
    if (mid && !known.has(mid) && !tutor.includes(mid)) tutor.push(mid);
  }
  result[String(id)] = { levelUp, egg: egg.sort((a, b) => a - b), tm: tm.sort((a, b) => a - b), tutor: tutor.sort((a, b) => a - b) };
}
fs.writeFileSync(out, JSON.stringify(result));
const sizes = Object.values(result);
console.log(
  'learnsets',
  Object.keys(result).length,
  'avg levelUp',
  (sizes.reduce((a, s) => a + s.levelUp.length, 0) / sizes.length).toFixed(1),
  'avg egg',
  (sizes.reduce((a, s) => a + s.egg.length, 0) / sizes.length).toFixed(1),
  'avg tm',
  (sizes.reduce((a, s) => a + s.tm.length, 0) / sizes.length).toFixed(1),
  'avg tutor',
  (sizes.reduce((a, s) => a + s.tutor.length, 0) / sizes.length).toFixed(1),
  'unmatched move names',
  unmatched,
);
// 检查已知存档中的招式
const check = (id, moves) => {
  const ls = result[String(id)];
  return moves.map((m) => {
    const t = [];
    if (ls.levelUp.some((e) => e.move === m)) t.push('lv');
    if (ls.egg.includes(m)) t.push('egg');
    if (ls.tm.includes(m)) t.push('tm');
    if (ls.tutor.includes(m)) t.push('tutor');
    return `${m}:${t.join('/') || 'NONE'}`;
  });
};
console.log('Gyarados', check(130, [82, 423, 44]));
console.log('Mankey', check(56, [282, 523, 317, 490]));
console.log('Clefairy', check(35, [383, 500, 227, 495]));
console.log('Bulbasaur', check(1, [73, 75, 77, 79]));
console.log('Pikachu lv26', check(25, [84, 45, 39]));
