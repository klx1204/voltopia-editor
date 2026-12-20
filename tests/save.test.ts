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
  getAbilitySlotRaw,
  setAbilitySlotRaw,
  getTmOwned,
  setTmOwned,
  listOwnedTms,
  TM_BITSET_OFF,
  BAG_ITEM_MAX_ID,
  readBoxSlot,
  readBoxOccupancy,
  writeBoxOccupancy,
  decodeBoxRecord,
  encodeBoxRecord,
  BOX_SLOT_SIZE,
  PARTY_NAMES_OFF,
} from '../src/lib/save';
import { checkMoveFor } from '../src/lib/legality';
import { encodeNickname, getLearnset, getLegalMoves, getMoveSources, canLearnTm, compatibleTmMoves, getForms, getFormInfo, getAbilitySlots, getItem, gameItems, tmList, learnsets, getMove } from '../src/lib/data';
import { buildMovePickerItems } from '../src/lib/movePicker';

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
  // 扩展后的道具表包含宝物 / 重要物品
  assert.equal(m.get(424), 2); assert.equal(m.get(580), 1);
  assert.equal(m.get(606), 1); assert.equal(m.get(615), 1); assert.equal(m.get(632), 1);
  assert.equal(bag.length, 23);
  assert.equal(gameItems.length, 656); assert.equal(BAG_ITEM_MAX_ID, 656);
  assert.equal(getItem(656)?.zh, '神秘石板');
  assert.equal(getItem(424)?.pocket, '宝物');
  assert.equal(getItem(590)?.pocket, '重要物品');
  assert.equal(getItem(586)?.zh, '秘密钥匙');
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

test('真实 ROM 学习表（含形态）与合法性检查', () => {
  const pika = getLearnset(25);
  assert.ok(pika && pika.levelUp.length > 0);
  // 默认形态 Lv.24 可学高速移动（可学等级 24）
  assert.equal(checkMoveFor(25, 24, 97).ok, true);
  // 高速移动在 ROM 中既是升级招式（形态 1 为 Lv.27）也是技能机
  assert.equal(checkMoveFor(25, 27, 97, 1).ok, true);
  const src97 = getMoveSources(25, 97, 1);
  assert.ok(src97.some((s) => s.kind === 'level' && s.level === 27));
  assert.ok(src97.some((s) => s.kind === 'tm'));
  const alt = getLegalMoves(25, 26, 1);
  assert.equal(alt.levelUp.some((e) => e.move === 97 && e.level === 27), true);
  // 仅升级来源的招式仍受等级限制：摔打（默认形态 Lv.28）
  assert.equal(checkMoveFor(25, 27, 21, 0).ok, false);
  assert.equal(checkMoveFor(25, 28, 21, 0).ok, true);
  // 暴鲤龙 ROM 学习表含龙之怒(82)/咬住(44)/冰冻牙(423)
  for (const m of [82, 423, 44]) assert.equal(checkMoveFor(130, 20, m).ok, true, `move ${m}`);
  assert.equal(checkMoveFor(130, 20, 100).ok, false);
  // 存档/学习表/技能机统一使用 ROM 内部招式编号（不再混用官方编号）
  assert.equal(getMove(606)?.zh, '蹭蹭脸颊'); // 官方 #609 Nuzzle
  assert.equal(getMove(609)?.zh, '死亡之翼'); // 官方 #613 Oblivion Wing
  assert.equal(getMove(709)?.zh, '闪闪雷光');
  // 闪闪雷光不在皮卡丘 ROM 学习表 / 技能机兼容表里
  assert.equal(checkMoveFor(25, 26, 709, 1).ok, false);
  // 苍炎刃鬼 Lv.48 悔念剑（ROM 内部 #867）合法
  assert.equal(getMove(867)?.zh, '悔念剑');
  assert.equal(checkMoveFor(937, 48, 867).ok, true);
  assert.ok(getMoveSources(937, 867).some((s) => s.kind === 'level' && s.level === 48));
  // 炽焰咆哮虎 DD 金勾臂（内部 #641）、轻身鳕 甩肉（内部 #844）
  assert.equal(checkMoveFor(727, 50, 641).ok, true);
  assert.equal(checkMoveFor(976, 50, 844).ok, true);
  // 皮肤/新叶喵自定义招式 924 树叶在招式表中
  assert.equal(getMoveSources(152, 924).some((s) => s.kind === 'level'), true);
});

test('中文昵称读取与写回（队伍 / 盒子）', () => {
  const s = parseSave(fs.readFileSync(ZH));
  const party = Array.from({ length: 6 }, (_, i) => readRecord(s.payload, i).nickname);
  assert.deepEqual(party, ['妙蛙种子', '猪王', '巴大蝶', '尼多王', '比比鸟', '皮卡丘']);
  const boxes = Array.from({ length: 4 }, (_, i) => readBoxSlot(s.raw, 0, i).rec.nickname);
  assert.deepEqual(boxes, ['皮皮', '小拳石', '穿山鼠', '暴鲤龙']);
  // 编码：小智 -> 2 个字库码；超长/未收录字符要报告
  const enc = encodeNickname('小智');
  assert.equal(enc.codes.length, 2);
  assert.deepEqual(enc.unsupported, []);
  assert.equal(encodeNickname('小智小霞小刚小茂小蓝').tooLong, true);
  assert.deepEqual(encodeNickname('A').unsupported, ['A']);
  // 写回队伍昵称
  const p = s.payload.slice();
  const r = readRecord(p, 0);
  r.nickname = '小智';
  writeRecord(p, 0, r);
  assert.equal(readRecord(p, 0).nickname, '小智');
  assert.equal(p[PARTY_NAMES_OFF], 0x0d); // 小 = 0x0db2? 校验首字节不为 0x50
  // 写回盒子昵称
  const rawRec = s.raw.slice(0x4000, 0x4000 + BOX_SLOT_SIZE);
  const rec = decodeBoxRecord(rawRec);
  assert.equal(rec.nickname, '皮皮');
  rec.nickname = '小拳石王';
  encodeBoxRecord(rawRec, rec);
  assert.equal(decodeBoxRecord(rawRec).nickname, '小拳石王');
  // 用带昵称的完整数据写回并重新解析
  const raw2 = s.raw.slice();
  raw2.set(rawRec, 0x4000);
  const out = buildSave(raw2, p);
  const s2 = parseSave(out);
  assert.equal(readRecord(s2.payload, 0).nickname, '小智');
  assert.equal(readBoxSlot(s2.raw, 0, 0).rec.nickname, '小拳石王');
});


test('技能机位图与 ROM 兼容表', () => {
  const s = parseSave(fs.readFileSync(ZH));
  const owned = new Set(listOwnedTms(s.payload));
  // .sav 当前持有 14 个技能机（一般 7 + 水/地面/飞行/岩石/恶/钢/妖精各 1）
  assert.equal(owned.size, 14);
  for (const h of [0, 3, 7, 17, 28, 31, 41, 68, 161, 177, 218, 245, 259, 272]) assert.equal(owned.has(h), true, `H${h}`);
  assert.equal(owned.has(104), false); // 十万伏特
  assert.equal(tmList.length, 280);
  // ROM 兼容表：皮卡丘可学十万伏特(#H104)但不能学喷射火焰(#H54)；尼多王可学喷射火焰
  assert.equal(canLearnTm(25, 104), true);
  assert.equal(canLearnTm(25, 54), false);
  assert.equal(canLearnTm(34, 54), true);
  assert.ok(compatibleTmMoves(25).includes(85)); // 十万伏特
  assert.ok(!compatibleTmMoves(25).includes(53)); // 喷射火焰
  // 在 0x53F 位图上增删技能机并保留原有位
  const p = s.payload.slice();
  setTmOwned(p, 104, true);
  assert.equal(getTmOwned(p, 104), true);
  assert.equal(p[TM_BITSET_OFF + (104 >> 3)] & (1 << (104 & 7)), 1 << (104 & 7));
  assert.equal(listOwnedTms(p).length, 15);
  setTmOwned(p, 104, false);
  assert.equal(listOwnedTms(p).length, 14);
  // 蛋招式不再作为来源通过校验（如伊布不会因参考蛋招式表而学会悔念剑 #867）
  assert.ok(!getMoveSources(133, 867).some((x) => x.kind === 'egg'));
  assert.equal(checkMoveFor(133, 20, 867).ok, false);
});

test('特性槽位于记录 +0x1E 的 bit5–6，保留性格与 bit7', () => {
  const s = parseSave(fs.readFileSync(ZH));
  assert.equal(getAbilitySlotRaw(s.payload, 5), 2); // 皮卡丘：避雷针（隐藏特性槽）
  assert.equal(getAbilitySlotRaw(s.payload, 0), 1); // 皮皮：魔法防守
  assert.deepEqual(getAbilitySlots(25), ['静电', '静电', '避雷针']);
  assert.deepEqual(getAbilitySlots(35), ['迷人之躯', '魔法防守', '友情防守']);
  const p = s.payload.slice();
  const off = 0x606 + 5 * 0x3f + 0x1e;
  const before = p[off];
  setAbilitySlotRaw(p, 5, 0);
  assert.equal(getAbilitySlotRaw(p, 5), 0);
  assert.equal(p[off] & 0x1f, before & 0x1f); // 性格保留
  assert.equal(p[off] & 0x80, before & 0x80);
  assert.equal(getNatureRaw(p, 5), getNatureRaw(s.payload, 5));
  setAbilitySlotRaw(p, 5, 2);
  assert.equal(getAbilitySlotRaw(p, 5), 2);
  assert.equal(p[off], before);
});

test('地区形态数据与学习表（风速狗洗翠形态等）', () => {
  const arcanine = getForms(59);
  assert.equal(arcanine.length, 1);
  assert.equal(arcanine[0].form, 1);
  assert.equal(arcanine[0].zh, '洗翠风速狗');
  assert.deepEqual(arcanine[0].types, ['火', '岩石']);
  assert.equal(getForms(58)[0].zh, '洗翠卡蒂狗');
  assert.equal(getForms(26).length, 3); // 阿罗拉雷丘 + 超级雷丘 X/Y
  const growlithe = getLearnset(58, 1);
  assert.ok(growlithe && growlithe.levelUp.length > 0);
});

test('.srm 电池存档与 .sav 同格式可导入', () => {
  const SRM = process.env.ZH_SRM || '/Users/klx1204/Library/Mobile Documents/com~apple~CloudDocs/ROM/voltopia-v0.1.0-a0aaeda2c-zh.srm';
  if (!fs.existsSync(SRM)) return;
  const s = parseSave(fs.readFileSync(SRM));
  assert.equal(s.slot, 'main');
  assert.equal(getMoney(s.payload), 3000);
  const p = readRecord(s.payload, 0);
  assert.equal(p.species, 25); assert.equal(p.form, 1); assert.equal(p.level, 5);
});


test('招式选择器分类与来源标签（物理/特殊/变化 + 单一来源列）', () => {
  const all = buildMovePickerItems(937, 100, 0, 'all');
  assert.deepEqual(Array.from(new Set(all.map((i) => i.group))).sort(), ['变化', '特殊', '物理'].sort());
  const bitter = all.find((i) => i.id === 867);
  assert.ok(bitter);
  assert.equal(bitter.badge, '升级 Lv.48');
  assert.equal(bitter.group, '物理');
  assert.equal((bitter as unknown as Record<string, unknown>).right, undefined);
  const tmItems = buildMovePickerItems(25, 100, 1, 'tm');
  assert.ok(tmItems.length > 0);
  for (const it of tmItems) {
    assert.ok(it.badge?.includes('技能机'), `${it.zh}: ${it.badge}`);
    assert.ok(!it.badge?.includes('升级 Lv.') || it.badge?.includes('技能机'));
  }
  const first = tmItems.find((i) => i.badge?.startsWith('技能机 '));
  assert.ok(first && /^技能机 [^ ]+\d+$/.test(first.badge!));
});

test('搭档皮卡丘特性回退到种族特性槽（静电/避雷针）', () => {
  const pika1 = getFormInfo(25, 1);
  assert.ok(pika1);
  assert.ok(!pika1.abilities.includes('无'));
  assert.deepEqual(getAbilitySlots(25, 1), ['静电', '静电', '避雷针']);
  assert.equal(getForms(25)[0].form, 1);
  assert.equal(getForms(25)[0].zh, '搭档皮卡丘');
  // 424 个形态全部有独立（或回退）学习表条目
  const formKeys = Object.keys(learnsets).filter((k) => k.includes(':'));
  assert.equal(formKeys.length, 424);
  assert.ok(getLearnset(25, 1)?.levelUp.some((e) => e.move === 417 && e.level === 1));
});


test('洗翠卡蒂狗：升级可学岩崩（Lv.48），岩石技能机全部不可学', () => {
  // 升级表：仅岩崩 #157 为岩石属性，Lv.48
  const ls = getLearnset(58, 1);
  const rockLevel = (ls?.levelUp || []).filter((e) => {
    const m = getMove(e.move);
    return m?.type === '岩石';
  });
  assert.equal(rockLevel.length, 1);
  assert.equal(rockLevel[0].move, 157);
  assert.equal(rockLevel[0].level, 48);
  // 11 个岩石技能机（H215..225）全部不兼容
  for (let h = 215; h <= 225; h++) assert.equal(canLearnTm(58, h), false, `H${h}`);
  assert.equal(compatibleTmMoves(58).some((id) => getMove(id)?.type === '岩石'), false);
  // 未到 Lv.48 时在「合法 / 升级」页也显示为灰色可选（需 Lv.48），不再被隐藏
  const at20 = buildMovePickerItems(58, 20, 1, 'legal').find((i) => i.id === 157);
  assert.ok(at20);
  assert.equal(at20.disabled, true);
  assert.equal(at20.badge, '需 Lv.48');
  assert.equal(at20.group, '物理');
  const at48 = buildMovePickerItems(58, 48, 1, 'legal').find((i) => i.id === 157);
  assert.ok(at48);
  assert.equal(at48.disabled, false);
  assert.equal(at48.badge, '升级 Lv.48');
});
