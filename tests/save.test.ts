import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  parseSave,
  buildSave,
  readRecord,
  writeRecord,
  getMoney,
  setMoney,
  listBag,
  getShiny,
  setShiny,
  getNatureRaw,
  setNatureRaw,
  readBoxSlot,
  readBoxOccupancy,
  writeBoxOccupancy,
} from '../src/lib/save';

const TMP_DIR = process.env.TMPDIR || '/tmp';

const ZH = process.env.ZH_SAV || '/Users/klx1204/Library/Mobile Documents/com~apple~CloudDocs/ROM/voltopia-v0.1.0-a0aaeda2c-zh.sav';
const EN = process.env.EN_SAV || '/Users/klx1204/Downloads/voltopia-editor/Pokemon Voltopia (v0.1.0).sav';

test('中文存档解析（盒子中的皮皮已换入队伍，暴鲤龙已放入盒子）', () => {
  const s = parseSave(fs.readFileSync(ZH));
  assert.equal(s.slot, 'main');
  assert.equal(s.checks.every((c) => c.valid), true);
  assert.equal(getMoney(s.payload), 59422);
  const party = Array.from({ length: 6 }, (_, i) => readRecord(s.payload, i));
  assert.deepEqual(party.map((p) => p.species), [35, 56, 12, 34, 17, 25]);
  assert.deepEqual(party.map((p) => p.level), [13, 24, 22, 23, 24, 26]);
  // 队伍第 1 位：皮皮 Lv.13，认真性格
  assert.deepEqual(party[0].moves, [383, 500, 227, 495]);
  assert.deepEqual(party[0].pp, [20, 10, 5, 15]);
  assert.deepEqual(party[0].ivs, [21, 6, 24, 22, 14, 27]);
  assert.deepEqual(party[0].evs, [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(party[0].stats, [43, 43, 17, 20, 16, 22]);
  assert.equal(party[0].exp, 1757);
  assert.equal(party[0].tid, 39594);
  assert.equal(party[0].friendship, 70);
  assert.equal(party[0].metLevel, 13);
  assert.equal(getNatureRaw(s.payload, 0), 12); // 认真（第三世代编号 12）
  assert.equal(getShiny(s.payload, 0), false);
  // 第 2 位：猴怪（猪王）怕寂寞，持有硬石头
  assert.equal(party[1].heldItem, 206);
  assert.equal(party[1].exp, 14225);
  assert.equal(getNatureRaw(s.payload, 1), 1);
  assert.equal(party[5].heldItem, 204); // 皮卡丘 电气球
  assert.equal(getNatureRaw(s.payload, 5), 14); // 天真
  // 背包
  const bag = listBag(s.payload);
  const m = new Map(bag.map((b) => [b.itemId, b.count]));
  assert.equal(m.get(1), 2); assert.equal(m.get(14), 4); assert.equal(m.get(15), 9);
  assert.equal(m.get(65), 5); assert.equal(m.get(69), 1); assert.equal(m.get(71), 10);
  assert.equal(m.get(99), 1); assert.equal(m.get(106), 7);
  assert.equal(m.get(185), 1); assert.equal(m.get(190), 1); assert.equal(m.get(207), 1);
  assert.equal(m.get(36), 112); assert.equal(m.get(378), 2); assert.equal(m.get(72), 10);
  assert.equal(m.get(230), 1); assert.equal(m.get(293), 1);
  assert.equal(bag.length, 18);
});

test('英文存档解析（新游戏）', () => {
  const s = parseSave(fs.readFileSync(EN));
  assert.equal(getMoney(s.payload), 3000);
  const p = readRecord(s.payload, 0);
  assert.equal(p.species, 25); assert.equal(p.level, 5); assert.equal(p.tid, 3820);
  assert.deepEqual(p.moves, [84, 45, 39, 0]);
  assert.equal(readRecord(s.payload, 1).species, 0);
});

test('盒子 1：20 个槽位 + 占位列表（只显示列表里的 4 只）', () => {
  const s = parseSave(fs.readFileSync(ZH));
  // 占位列表（主/备副本一致）：[1,2,3,4] → 槽位 0,1,2,3
  assert.deepEqual(readBoxOccupancy(s.raw), [0, 1, 2, 3]);
  assert.deepEqual(Array.from(s.raw.slice(0x3210, 0x3218)), [1, 2, 3, 4, 0, 0, 0, 0]);
  assert.deepEqual(Array.from(s.raw.slice(0x3690, 0x3698)), [1, 2, 3, 4, 0, 0, 0, 0]);
  const slots = Array.from({ length: 20 }, (_, i) => readBoxSlot(s.raw, 0, i));
  assert.deepEqual(slots.filter((x) => x.present).map((x) => x.rec.species), [35, 74, 27, 130]);
  assert.equal(slots[0].rec.level, 13);
  assert.equal(slots[1].rec.level, 11);
  assert.equal(slots[1].shiny, true);
  assert.equal(slots[1].rec.heldItem, 197); // 不变之石
  assert.equal(slots[2].rec.level, 13);
  // 槽位 4（1 起始编号 5）：暴鲤龙 Lv.20 闪光、爽朗，原队伍能力值
  const gy = slots[3];
  assert.equal(gy.rec.level, 20);
  assert.equal(gy.shiny, true);
  assert.equal(gy.nature, 13);
  assert.deepEqual(gy.rec.ivs, [31, 31, 20, 31, 20, 20]);
  assert.deepEqual(gy.rec.evs, [0, 44, 0, 52, 0, 0]);
  assert.deepEqual(gy.rec.moves, [82, 423, 44, 0]);
  // 槽位 5、6（编号 5、6）在 SRAM 里还残留旧记录（巴大蝶、皮皮），但不在占位列表里 → 不显示
  assert.equal(slots[4].present, false);
  assert.equal(slots[5].present, false);
  assert.equal(readBoxSlot(s.raw, 0, 19).present, false);
});

test('占位列表决定盒子显示：把残留槽位加回列表后立即可见', () => {
  const s = parseSave(fs.readFileSync(ZH));
  const raw = s.raw.slice();
  writeBoxOccupancy(raw, [0, 4]);
  assert.deepEqual(Array.from(raw.slice(0x3210, 0x3214)), [1, 5, 0, 0]);
  assert.deepEqual(Array.from(raw.slice(0x3690, 0x3694)), [1, 5, 0, 0]);
  const slots = Array.from({ length: 20 }, (_, i) => readBoxSlot(raw, 0, i));
  assert.deepEqual(slots.filter((x) => x.present).map((x) => x.rec.species), [35, 12]);
});

test('写回双槽位与校验和（不改动盒子区域）', () => {
  const s = parseSave(fs.readFileSync(ZH));
  const p = s.payload.slice();
  setMoney(p, 123456);
  const r = readRecord(p, 0);
  r.level = 50; r.exp = 125000; r.ivs = [31, 31, 31, 31, 31, 31];
  writeRecord(p, 0, r);
  setShiny(p, 1, true);
  setNatureRaw(p, 1, 13);
  const out = buildSave(s.raw, p);
  assert.equal(out.length, 0x20000);
  const s2 = parseSave(out);
  assert.equal(s2.checks[0].valid, true);
  assert.equal(s2.checks[1].valid, true);
  assert.equal(getMoney(s2.payload), 123456);
  const r2 = readRecord(s2.payload, 0);
  assert.equal(r2.level, 50); assert.equal(r2.exp, 125000); assert.deepEqual(r2.ivs, [31, 31, 31, 31, 31, 31]);
  assert.equal(getShiny(s2.payload, 1), true);
  assert.equal(getNatureRaw(s2.payload, 1), 13);
  // 盒子区域与占位列表保持原样
  assert.deepEqual(readBoxOccupancy(s2.raw), [0, 1, 2, 3]);
  assert.equal(readBoxSlot(s2.raw, 0, 3).rec.species, 130);
  fs.writeFileSync(TMP_DIR + '/voltopia-test-export.sav', out);
});
