import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseSave, buildSave, readRecord, writeRecord, getMoney, setMoney, listBag, getBagCount, getShiny, setShiny, getNatureRaw, setNatureRaw, PARTY_RECORD_SIZE, PAYLOAD_LEN } from '../src/lib/save';
import { decodeBoxRecord, readBoxSlot, BOX_BASE, BOX_BLOCK, BOX_SLOT_SIZE } from '../src/lib/save';

const ZH = process.env.ZH_SAV || '/Users/klx1204/Library/Mobile Documents/com~apple~CloudDocs/ROM/voltopia-v0.1.0-a0aaeda2c-zh.sav';
const EN = process.env.EN_SAV || '/Users/klx1204/Downloads/voltopia-editor/Pokemon Voltopia (v0.1.0).sav';
const TMP = process.env.TMPDIR || '/tmp';

test('中文存档解析', () => {
  const s = parseSave(fs.readFileSync(ZH));
  assert.equal(s.slot, 'main');
  assert.equal(s.checks.every((c) => c.valid), true);
  assert.equal(getMoney(s.payload), 59422);
  const party = Array.from({ length: 6 }, (_, i) => readRecord(s.payload, i));
  assert.deepEqual(party.map((p) => p.species), [130, 56, 12, 34, 17, 25]);
  assert.deepEqual(party.map((p) => p.level), [20, 24, 22, 23, 24, 26]);
  assert.deepEqual(party[0].moves, [82, 423, 44, 0]);
  assert.deepEqual(party[0].pp, [10, 15, 25, 0]);
  assert.deepEqual(party[0].ivs, [31, 31, 20, 31, 20, 20]);
  assert.deepEqual(party[0].evs, [0, 44, 0, 52, 0, 0]);
  assert.deepEqual(party[0].stats, [74, 74, 63, 40, 50, 29]);
  assert.equal(party[0].exp, 10344);
  assert.equal(party[0].tid, 39594);
  assert.equal(party[0].friendship, 118);
  assert.equal(party[0].metLevel, 10);
  assert.equal(getNatureRaw(s.payload, 0), 13); // 爽朗
  assert.equal(getNatureRaw(s.payload, 1), 1); // 怕寂寞
  assert.equal(getNatureRaw(s.payload, 5), 14); // 天真
  assert.equal(getShiny(s.payload, 0), true);
  assert.equal(getShiny(s.payload, 1), false);
  assert.equal(party[1].heldItem, 206);
  assert.equal(party[5].heldItem, 204);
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

test('盒子 1 记录解析', () => {
  const s = parseSave(fs.readFileSync(ZH));
  const slots = Array.from({ length: 6 }, (_, i) => readBoxSlot(s.raw, 0, i));
  assert.deepEqual(slots.map((x) => x.rec.species), [35, 74, 27, 1, 12, 35]);
  assert.equal(slots[0].rec.level, 13);
  assert.equal(slots[1].rec.level, 11);
  assert.equal(slots[1].shiny, true);
  assert.equal(slots[2].rec.level, 13);
  assert.equal(slots[5].rec.level, 13);
  assert.equal(slots[0].rec.exp, 1757);
  assert.equal(decodeBoxRecord(s.raw.slice(0x40cf, 0x40cf + 69)).level, 15);
});

test('写回双槽位与校验和', () => {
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
  fs.writeFileSync(TMP + '/voltopia-test-export.sav', out);
});
