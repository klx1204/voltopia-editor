/**
 * 伏特乐园（Pokémon Voltopia）中文版 v0.1.0 存档读写。
 *
 * 128 KB 电池存档（16 个 8 KB SRAM bank）：
 *  - 主存档：SRAM bank 1，0x2000 起（header 8 字节 + 0x1204 数据 + 0x63/0x7f 魔数 + 校验）
 *  - 备存档：SRAM bank 0，0x0689 起（同样的数据，偏移 0x1977）
 *  - 数据区（0x1204 字节）来自 5 段 WRAM：$d5a5/$db74/$dbab/WRAM3 $d000/WRAM7 $dc6c
 *
 * 修改后写回时同步主/备槽并重算 16 位校验和（数据字节累加和）。
 */
import { glyphToChar, encodeNickname } from './data';

export const SAVE_SIZE = 0x20000;
export const PAYLOAD_LEN = 0x1204;
export const SLOT_MAIN = 0x2009;
export const SLOT_BACKUP = 0x0692;

// 数据区内的区块边界（相对 0x1204 数据起点）
export const CHUNK = {
  world: 0x0000, // WRAM1 $d5a5, len 0x5cf（地图/玩家/金钱等）
  misc: 0x05cf, // WRAM1 $db74, len 0x37
  party: 0x0606, // WRAM1 $dbab, len 0x221（6 × 63 字节队伍 + 临时缓冲）
  bag: 0x0827, // WRAM3 $d000, len 0x85b
  flags: 0x1082, // WRAM7 $dc6c, len 0x182
} as const;

export const MONEY_OFF = 0x0538; // 3 字节大端（最高位保留 0）
export const MONEY_MAX = 0x3fffff; // 24 位上限；游戏内显示为 8 位数字

export const PARTY_OFF = CHUNK.party;
export const PARTY_RECORD_SIZE = 0x3f;
export const PARTY_CAPACITY = 6;

// 背包：count[itemId] = payload[0x9d0 + 2*itemId]（WRAM3 $D1A9 + 2*id）
export const BAG_TABLE_OFF = 0x09d0;
export const BAG_ITEM_MAX_ID = 656; // 游戏道具表最大编号（神秘石板）
export const BAG_STACK_MAX = 255;

export interface RecordFields {
  species: number;
  /** 形态编号（队伍记录 +0x03，盒子记录 +0x02；0 为默认形态） */
  form: number;
  /** 中文昵称（ROM 字库代码解码后的文本） */
  nickname: string;
  heldItem: number;
  moves: [number, number, number, number];
  pp: [number, number, number, number];
  tid: number;
  exp: number;
  ivs: [number, number, number, number, number, number]; // HP, Atk, Def, Spe, SpA, SpD
  evs: [number, number, number, number, number, number]; // HP, Atk, Def, Spe, SpA, SpD
  friendship: number;
  metLevel: number;
  level: number;
  stats: [number, number, number, number, number, number]; // maxHP, curHP, Atk, Def, Spe, SpA
}

/** 个体值顺序（与游戏雷达/记录一致）：HP, 攻击, 防御, 速度, 特攻, 特防 */
export const IV_STAT_ORDER = ['hp', 'atk', 'def', 'spe', 'spa', 'spd'] as const;

export function readU16(b: Uint8Array, off: number): number {
  return b[off] | (b[off + 1] << 8);
}
export function writeU16(b: Uint8Array, off: number, v: number): void {
  b[off] = v & 0xff;
  b[off + 1] = (v >> 8) & 0xff;
}
export function readU24BE(b: Uint8Array, off: number): number {
  return (b[off] << 16) | (b[off + 1] << 8) | b[off + 2];
}
export function writeU24BE(b: Uint8Array, off: number, v: number): void {
  b[off] = (v >> 16) & 0xff;
  b[off + 1] = (v >> 8) & 0xff;
  b[off + 2] = v & 0xff;
}
export function readU32LE(b: Uint8Array, off: number): number {
  return (b[off] | (b[off + 1] << 8) | (b[off + 2] << 16) | (b[off + 3] << 24)) >>> 0;
}
export function writeU32LE(b: Uint8Array, off: number, v: number): void {
  b[off] = v & 0xff;
  b[off + 1] = (v >>> 8) & 0xff;
  b[off + 2] = (v >>> 16) & 0xff;
  b[off + 3] = (v >>> 24) & 0xff;
}

export function payloadChecksum(p: Uint8Array): number {
  let s = 0;
  for (let i = 0; i < PAYLOAD_LEN; i++) s = (s + p[i]) & 0xffff;
  return s;
}

export interface SlotCheck {
  name: 'main' | 'backup';
  offset: number;
  magicStart: number;
  magicEnd: number;
  checksumOffset: number;
  valid: boolean;
  reason: string;
}

export interface LoadedSave {
  raw: Uint8Array;
  payload: Uint8Array;
  slot: 'main' | 'backup';
  checks: SlotCheck[];
}

function checkSlot(raw: Uint8Array, name: 'main' | 'backup', base: number): { check: SlotCheck; payload: Uint8Array } {
  const payload = raw.slice(base, base + PAYLOAD_LEN);
  // 主槽：数据 0x2009..0x320C，0x2008=0x63，0x320F=0x7f，校验 0x320D-0x320E
  // 备槽：数据 0x0692..0x1895，0x0691=0x63，0x1898=0x7f，校验 0x1896-0x1897
  const magicStart = base - 1;
  const checksumOffset = base + PAYLOAD_LEN;
  const magicEnd = checksumOffset + 2;
  const stored = readU16(raw, checksumOffset);
  const calc = payloadChecksum(payload);
  let reason = '';
  if (raw[magicStart] !== 0x63) reason = '起始魔数不是 0x63';
  else if (raw[magicEnd] !== 0x7f) reason = '结束魔数不是 0x7F';
  else if (stored !== calc) reason = `校验和不匹配（存档 ${stored.toString(16)}，计算 ${calc.toString(16)}）`;
  return {
    check: { name, offset: base, magicStart, magicEnd, checksumOffset, valid: reason === '', reason },
    payload,
  };
}

export function parseSave(rawInput: ArrayBuffer | Uint8Array): LoadedSave {
  const raw = rawInput instanceof Uint8Array ? rawInput.slice() : new Uint8Array(rawInput).slice();
  if (raw.length !== SAVE_SIZE) {
    throw new Error(`存档大小应为 ${SAVE_SIZE} 字节（128 KB），当前为 ${raw.length} 字节。请上传电池存档 .sav / .srm，而不是即时存档。`);
  }
  const main = checkSlot(raw, 'main', SLOT_MAIN);
  const backup = checkSlot(raw, 'backup', SLOT_BACKUP);
  const chosen = main.check.valid ? main : backup.check.valid ? backup : null;
  if (!chosen) {
    throw new Error(
      `未找到有效的伏特乐园存档槽位。主槽：${main.check.reason}；备槽：${backup.check.reason}。请确认这是中文版 v0.1.0 的 128 KB 存档。`,
    );
  }
  return {
    raw,
    payload: chosen.payload.slice(),
    slot: chosen === main ? 'main' : 'backup',
    checks: [main.check, backup.check],
  };
}

/** 将数据区写回两份槽位（含校验和），未涉及的区域保持原样。返回新的 128 KB 存档。 */
export function buildSave(originalRaw: Uint8Array, payload: Uint8Array): Uint8Array {
  if (payload.length !== PAYLOAD_LEN) throw new Error('payload 长度错误');
  const raw = originalRaw.slice();
  const chk = payloadChecksum(payload);

  // 主槽
  raw.set(payload, SLOT_MAIN);
  raw[SLOT_MAIN - 1] = 0x63;
  raw[SLOT_MAIN + PAYLOAD_LEN] = chk & 0xff;
  raw[SLOT_MAIN + PAYLOAD_LEN + 1] = chk >> 8;
  raw[SLOT_MAIN + PAYLOAD_LEN + 2] = 0x7f;

  // 备槽
  raw.set(payload, SLOT_BACKUP);
  raw[SLOT_BACKUP - 1] = 0x63;
  raw[SLOT_BACKUP + PAYLOAD_LEN] = chk & 0xff;
  raw[SLOT_BACKUP + PAYLOAD_LEN + 1] = chk >> 8;
  raw[SLOT_BACKUP + PAYLOAD_LEN + 2] = 0x7f;
  return raw;
}

// ---------------------------------------------------------------------------
// 中文昵称（ROM 字库代码，2 字节大端；0x50 填充）
//  - 队伍昵称表：payload 偏移 0x7c3 起，6 条 × 13 字节（6 个字形槽 + 1 字节填充）
//  - 盒子记录内昵称：每条 69 字节记录的 0x39..0x44（6 个字形槽）
// ---------------------------------------------------------------------------
export const PARTY_NAMES_OFF = 0x07c3;
export const PARTY_NAME_SIZE = 13;
export const BOX_NAME_OFF = 0x39;
export const BOX_NAME_SIZE = 12;

export function decodeGlyphField(buf: Uint8Array, off: number, bytes: number): string {
  let out = '';
  for (let i = 0; i + 1 < bytes; i += 2) {
    const hi = buf[off + i];
    if (hi === 0x50) break;
    const code = (hi << 8) | buf[off + i + 1];
    if (!code) break;
    const ch = glyphToChar(code);
    if (ch) out += ch;
  }
  return out;
}

export function encodeGlyphField(buf: Uint8Array, off: number, bytes: number, text: string) {
  buf.fill(0x50, off, off + bytes);
  const res = encodeNickname(text);
  res.codes.forEach((code, i) => {
    if (i * 2 + 1 < bytes) {
      buf[off + i * 2] = (code >> 8) & 0xff;
      buf[off + i * 2 + 1] = code & 0xff;
    }
  });
  return res;
}

// ---------------------------------------------------------------------------
// 训练家
// ---------------------------------------------------------------------------
export function getMoney(p: Uint8Array): number {
  return readU24BE(p, MONEY_OFF);
}
export function setMoney(p: Uint8Array, v: number): void {
  const clamped = Math.max(0, Math.min(MONEY_MAX, Math.floor(v)));
  writeU24BE(p, MONEY_OFF, clamped);
}

// ---------------------------------------------------------------------------
// 队伍
// ---------------------------------------------------------------------------
export function recordOffset(slot: number): number {
  return PARTY_OFF + slot * PARTY_RECORD_SIZE;
}

export function readRecord(p: Uint8Array, slot: number): RecordFields {
  const o = recordOffset(slot);
  const ivWord = readU32LE(p, o + 0x13);
  const ivs = [0, 1, 2, 3, 4, 5].map((i) => (ivWord >>> (5 * i)) & 31) as RecordFields['ivs'];
  return {
    species: readU16(p, o + 0x01),
    form: p[o + 0x03],
    nickname: decodeGlyphField(p, PARTY_NAMES_OFF + slot * PARTY_NAME_SIZE, PARTY_NAME_SIZE),
    heldItem: readU16(p, o + 0x04),
    moves: [readU16(p, o + 0x06), readU16(p, o + 0x08), readU16(p, o + 0x0a), readU16(p, o + 0x0c)],
    pp: [p[o + 0x20], p[o + 0x21], p[o + 0x22], p[o + 0x23]],
    tid: (p[o + 0x0e] << 8) | p[o + 0x0f],
    exp: readU24BE(p, o + 0x10),
    ivs,
    evs: [p[o + 0x17], p[o + 0x18], p[o + 0x19], p[o + 0x1a], p[o + 0x1b], p[o + 0x1c]],
    friendship: readU16(p, o + 0x24),
    metLevel: p[o + 0x26],
    level: p[o + 0x28],
    stats: [
      readU16(p, o + 0x33),
      readU16(p, o + 0x35),
      readU16(p, o + 0x37),
      readU16(p, o + 0x39),
      readU16(p, o + 0x3b),
      readU16(p, o + 0x3d),
    ],
  };
}

export function writeRecord(p: Uint8Array, slot: number, r: RecordFields): void {
  const o = recordOffset(slot);
  writeU16(p, o + 0x01, r.species);
  p[o + 0x03] = (r.form ?? 0) & 0xff;
  writeU16(p, o + 0x04, r.heldItem);
  for (let i = 0; i < 4; i++) {
    writeU16(p, o + 0x06 + i * 2, r.moves[i]);
    p[o + 0x20 + i] = r.pp[i] & 0xff;
  }
  p[o + 0x0e] = (r.tid >> 8) & 0xff;
  p[o + 0x0f] = r.tid & 0xff;
  writeU24BE(p, o + 0x10, r.exp);
  // IV 位域只改低 30 位，保留最高 2 位
  const ivWord = readU32LE(p, o + 0x13);
  let low = 0;
  for (let i = 0; i < 6; i++) low |= (r.ivs[i] & 31) << (5 * i);
  writeU32LE(p, o + 0x13, ((ivWord >>> 30) << 30) | (low >>> 0));
  for (let i = 0; i < 6; i++) p[o + 0x17 + i] = r.evs[i] & 0xff;
  writeU16(p, o + 0x24, r.friendship);
  p[o + 0x26] = r.metLevel & 0xff;
  p[o + 0x28] = r.level & 0xff;
  const statOffs = [0x33, 0x35, 0x37, 0x39, 0x3b, 0x3d];
  for (let i = 0; i < 6; i++) writeU16(p, o + statOffs[i], r.stats[i] & 0xffff);
  if (r.nickname !== undefined) encodeGlyphField(p, PARTY_NAMES_OFF + slot * PARTY_NAME_SIZE, PARTY_NAME_SIZE, r.nickname);
}

/**
 * 性格编号：记录偏移 0x1e 的低 5 位，编号与第三世代内部顺序一致（0 勤奋 … 13 爽朗 … 24 浮躁）。
 * 0x1e 的高 3 位另有用途（特性槽等），写入时保留。
 */
export const NATURE_OFF = 0x1e;
export const NATURE_BIT_SHIFT = 0;
export const NATURE_BIT_MASK = 0x1f;

/** 闪光标记：记录偏移 0x1d 的 bit7（待游戏内验证）。 */
export const SHINY_OFF = 0x1d;
export const SHINY_MASK = 0x80;
export function getShiny(p: Uint8Array, slot: number): boolean {
  return (p[recordOffset(slot) + SHINY_OFF] & SHINY_MASK) !== 0;
}
export function setShiny(p: Uint8Array, slot: number, on: boolean): void {
  const o = recordOffset(slot) + SHINY_OFF;
  p[o] = on ? p[o] | SHINY_MASK : p[o] & ~SHINY_MASK;
}

export function getNatureRaw(p: Uint8Array, slot: number): number {
  return p[recordOffset(slot) + NATURE_OFF] & 0x1f;
}
export function setNatureRaw(p: Uint8Array, slot: number, id: number): void {
  const o = recordOffset(slot) + NATURE_OFF;
  p[o] = (p[o] & 0xe0) | (id & 0x1f);
}

// ---------------------------------------------------------------------------
// 特性槽（记录 +0x1E / 盒子 +0x1D 的 bit5–6；低 5 位为性格，bit7 保留）
// ---------------------------------------------------------------------------
export function getAbilitySlotRaw(p: Uint8Array, slot: number): number {
  return (p[recordOffset(slot) + NATURE_OFF] >> 5) & 0x03;
}
export function setAbilitySlotRaw(p: Uint8Array, slot: number, idx: number): void {
  const o = recordOffset(slot) + NATURE_OFF;
  p[o] = (p[o] & 0x9f) | ((idx & 0x03) << 5);
}
export function getBoxAbilitySlotRaw(rawRec: Uint8Array): number {
  return (rawRec[0x1d] >> 5) & 0x03;
}
export function setBoxAbilitySlotRaw(rawRec: Uint8Array, idx: number): void {
  rawRec[0x1d] = (rawRec[0x1d] & 0x9f) | ((idx & 0x03) << 5);
}

// ---------------------------------------------------------------------------
// 技能机位图（世界区 0x53F..0x561，共 280 位，LSB-first）
// ---------------------------------------------------------------------------
export const TM_BITSET_OFF = 0x53f;
export const TM_COUNT = 280;
export function getTmOwned(p: Uint8Array, h: number): boolean {
  if (h < 0 || h >= TM_COUNT) return false;
  const off = TM_BITSET_OFF + (h >> 3);
  return ((p[off] >> (h & 7)) & 1) === 1;
}
export function setTmOwned(p: Uint8Array, h: number, on: boolean): void {
  if (h < 0 || h >= TM_COUNT) return;
  const off = TM_BITSET_OFF + (h >> 3);
  const bit = 1 << (h & 7);
  p[off] = on ? (p[off] | bit) & 0xff : p[off] & (~bit & 0xff);
}
export function listOwnedTms(p: Uint8Array): number[] {
  const out: number[] = [];
  for (let h = 0; h < TM_COUNT; h++) if (getTmOwned(p, h)) out.push(h);
  return out;
}

// ---------------------------------------------------------------------------
// 背包
// ---------------------------------------------------------------------------
export function bagCountOffset(itemId: number): number {
  return BAG_TABLE_OFF + 2 * itemId;
}
export function getBagCount(p: Uint8Array, itemId: number): number {
  return p[bagCountOffset(itemId)];
}
export function setBagCount(p: Uint8Array, itemId: number, count: number): void {
  if (itemId < 1 || itemId > BAG_ITEM_MAX_ID) throw new Error('道具编号超出范围');
  p[bagCountOffset(itemId)] = Math.max(0, Math.min(BAG_STACK_MAX, Math.floor(count)));
}
export function listBag(p: Uint8Array): Array<{ itemId: number; count: number }> {
  const out: Array<{ itemId: number; count: number }> = [];
  for (let id = 1; id <= BAG_ITEM_MAX_ID; id++) {
    const c = p[bagCountOffset(id)];
    if (c > 0) out.push({ itemId: id, count: c });
  }
  return out;
}

// ---------------------------------------------------------------------------
// 电脑盒子（实测：1 个盒子、20 个槽位）
//   · 槽位记录：SRAM bank 2（文件偏移 0x4000 起），20 × 69 字节（0x0000–0x0563）
//     每个记录 = 47 字节宝可梦数据（字段偏移比队伍记录整体提前 1 字节，没有记录头 key 与能力值）
//     + 22 字节名称瓦片缓存。未使用的槽位通常是 0xFF，也可能残留已移出宝可梦的旧数据。
//   · 占位列表：SRAM bank 1（文件偏移 0x3210 起，备份副本 0x3690 起），
//     每字节是 1 起始的槽位编号（1..20），按盒子内显示顺序排列，0 表示列表结束。
//     只有出现在占位列表里的槽位才会在游戏中显示；移出宝可梦会把它从列表里删掉。
// ---------------------------------------------------------------------------
export const BOX_BASE = 0x4000;
export const BOX_SLOT_SIZE = 69;
export const BOX_SLOTS = 20;
export const BOX_BLOCK = BOX_SLOT_SIZE * BOX_SLOTS; // 1380 (0x564)
export const BOX_COUNT = 1;
export const BOX_OCC_MAIN = 0x3210; // SRAM bank 1 主列表
export const BOX_OCC_BACKUP = 0x3690; // SRAM bank 1 备份列表
export const BOX_OCC_LEN = BOX_SLOTS;

export interface BoxSlot {
  box: number;
  slot: number;
  present: boolean;
  rec: RecordFields;
  shiny: boolean;
  nature: number;
  valid: boolean;
}

/** 读取盒子占位列表，返回 0 起始的槽位编号（按显示顺序）。 */
export function readBoxOccupancy(raw: Uint8Array): number[] {
  const out: number[] = [];
  for (let i = 0; i < BOX_OCC_LEN; i++) {
    const v = raw[BOX_OCC_MAIN + i];
    if (v === 0) break;
    if (v >= 1 && v <= BOX_SLOTS && !out.includes(v - 1)) out.push(v - 1);
  }
  return out;
}

/** 写入盒子占位列表（主列表与备份列表同步，剩余位置清零）。 */
export function writeBoxOccupancy(raw: Uint8Array, slots: number[]): void {
  const clean: number[] = [];
  for (const s of slots) {
    if (s >= 0 && s < BOX_SLOTS && !clean.includes(s)) clean.push(s);
  }
  raw.fill(0, BOX_OCC_MAIN, BOX_OCC_MAIN + BOX_OCC_LEN);
  raw.fill(0, BOX_OCC_BACKUP, BOX_OCC_BACKUP + BOX_OCC_LEN);
  clean.forEach((s, i) => {
    raw[BOX_OCC_MAIN + i] = s + 1;
    raw[BOX_OCC_BACKUP + i] = s + 1;
  });
}

export function boxRecordOffset(slot: number): number {
  return BOX_BASE + slot * BOX_SLOT_SIZE;
}

export function readU16LE(b: Uint8Array, o: number) {
  return b[o] | (b[o + 1] << 8);
}
export function writeU16LE(b: Uint8Array, o: number, v: number) {
  b[o] = v & 0xff;
  b[o + 1] = (v >> 8) & 0xff;
}

export function decodeBoxRecord(rawRec: Uint8Array): RecordFields {
  const species = readU16LE(rawRec, 0x00);
  const form = rawRec[0x02];
  const heldItem = readU16LE(rawRec, 0x03);
  const moves = [0, 1, 2, 3].map((i) => readU16LE(rawRec, 0x05 + i * 2));
  const tid = (rawRec[0x0d] << 8) | rawRec[0x0e];
  const exp = (rawRec[0x0f] << 16) | (rawRec[0x10] << 8) | rawRec[0x11];
  const ivWord = rawRec[0x12] | (rawRec[0x13] << 8) | (rawRec[0x14] << 16) | (rawRec[0x15] << 24);
  const ivs = [0, 1, 2, 3, 4, 5].map((i) => (ivWord >>> (5 * i)) & 31);
  const evs = Array.from(rawRec.slice(0x16, 0x1c));
  const pp = Array.from(rawRec.slice(0x1f, 0x23));
  const friendship = readU16LE(rawRec, 0x23);
  const metLevel = rawRec[0x25];
  const level = rawRec[0x27];
  return {
    species,
    form,
    nickname: decodeGlyphField(rawRec, BOX_NAME_OFF, BOX_NAME_SIZE),
    heldItem,
    moves: moves as RecordFields['moves'],
    pp: pp as RecordFields['pp'],
    tid,
    exp,
    ivs: ivs as RecordFields['ivs'],
    evs: evs as RecordFields['evs'],
    friendship,
    metLevel,
    level,
    stats: [0, 0, 0, 0, 0, 0],
  };
}

export function encodeBoxRecord(rawRec: Uint8Array, rec: RecordFields): void {
  writeU16LE(rawRec, 0x00, rec.species);
  rawRec[0x02] = (rec.form ?? 0) & 0xff;
  writeU16LE(rawRec, 0x03, rec.heldItem);
  for (let i = 0; i < 4; i++) {
    writeU16LE(rawRec, 0x05 + i * 2, rec.moves[i]);
    rawRec[0x1f + i] = rec.pp[i] & 0xff;
  }
  rawRec[0x0d] = (rec.tid >> 8) & 0xff;
  rawRec[0x0e] = rec.tid & 0xff;
  rawRec[0x0f] = (rec.exp >> 16) & 0xff;
  rawRec[0x10] = (rec.exp >> 8) & 0xff;
  rawRec[0x11] = rec.exp & 0xff;
  const oldIv = rawRec[0x12] | (rawRec[0x13] << 8) | (rawRec[0x14] << 16) | (rawRec[0x15] << 24);
  let low = 0;
  for (let i = 0; i < 6; i++) low |= (rec.ivs[i] & 31) << (5 * i);
  const ivWord = ((oldIv >>> 30) << 30) | (low >>> 0);
  rawRec[0x12] = ivWord & 0xff;
  rawRec[0x13] = (ivWord >>> 8) & 0xff;
  rawRec[0x14] = (ivWord >>> 16) & 0xff;
  rawRec[0x15] = (ivWord >>> 24) & 0xff;
  for (let i = 0; i < 6; i++) rawRec[0x16 + i] = rec.evs[i] & 0xff;
  writeU16LE(rawRec, 0x23, rec.friendship);
  rawRec[0x25] = rec.metLevel & 0xff;
  rawRec[0x27] = rec.level & 0xff;
  if (rec.nickname !== undefined) encodeGlyphField(rawRec, BOX_NAME_OFF, BOX_NAME_SIZE, rec.nickname);
}

/** 槽位是否在占位列表中；未占用的槽位即使残留旧记录也会返回 present=false。 */
export function isBoxSlotPresent(raw: Uint8Array, slot: number): boolean {
  return readBoxOccupancy(raw).includes(slot);
}

export function readBoxSlot(raw: Uint8Array, box: number, slot: number): BoxSlot {
  const occ = box === 0 ? readBoxOccupancy(raw) : [];
  const present = occ.includes(slot);
  const off = boxRecordOffset(slot);
  const rawRec = raw.slice(off, off + BOX_SLOT_SIZE);
  const rec = decodeBoxRecord(rawRec);
  const valid = present && rec.species >= 1 && rec.species <= 1025 && rec.level >= 1 && rec.level <= 100;
  return {
    box,
    slot,
    present,
    rec,
    shiny: present && (rawRec[0x1c] & 0x80) !== 0,
    nature: rawRec[0x1d] & 0x1f,
    valid,
  };
}
