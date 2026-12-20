import {
  parseSave,
  buildSave,
  readRecord,
  writeRecord,
  type RecordFields,
  type LoadedSave,
  getMoney,
  setMoney,
  listBag,
  getBagCount,
  setBagCount,
  getNatureRaw,
  setNatureRaw,
  getShiny,
  setShiny,
  getAbilitySlotRaw,
  setAbilitySlotRaw,
  getBoxAbilitySlotRaw,
  setBoxAbilitySlotRaw,
  getTmOwned,
  setTmOwned,
  listOwnedTms,
  PAYLOAD_LEN,
  decodeBoxRecord,
  encodeBoxRecord,
  readBoxSlot,
  BOX_SLOT_SIZE,
  BOX_SLOTS,
  BOX_COUNT,
  boxRecordOffset,
  readBoxOccupancy,
  writeBoxOccupancy,
  type BoxSlot,
} from './save';
import { computeStats, expForLevel, validateMon, type MonIssue } from './legality';
import { getSpecies, getMove, getNature, getItem, speciesName, moveName, itemName, natureName, natures, gameItems, getFormInfo } from './data';

export type LangMode = 'both' | 'zh' | 'en';
export type PageId = 'party' | 'boxes' | 'bag' | 'trainer' | 'checks';

export interface Toast {
  id: number;
  kind: 'ok' | 'warn' | 'err';
  text: string;
}

export { BOX_BASE, BOX_SLOT_SIZE, BOX_SLOTS, BOX_BLOCK, BOX_COUNT, type BoxSlot } from './save';

export class EditorState {
  loaded = $state<LoadedSave | null>(null);
  raw = $state<Uint8Array | null>(null);
  payload: Uint8Array | null = null;
  fileName = $state('');
  version = $state(0);
  dirty = $state(false);
  page = $state<PageId>('party');
  lang = $state<LangMode>('both');
  partySlot = $state(0);
  boxIndex = $state(0);
  boxSlot = $state(0);
  bagPocket = $state('回复');
  error = $state('');
  toasts = $state<Toast[]>([]);
  undoStack: Uint8Array[] = [];
  redoStack: Uint8Array[] = [];
  private toastSeq = 0;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (typeof localStorage !== 'undefined') {
      const l = localStorage.getItem('voltopia.lang');
      if (l === 'both' || l === 'zh' || l === 'en') this.lang = l;
    }
  }

  setLang(l: LangMode) {
    this.lang = l;
    try {
      localStorage.setItem('voltopia.lang', l);
    } catch {}
  }

  toast(kind: Toast['kind'], text: string) {
    const id = ++this.toastSeq;
    this.toasts = [...this.toasts, { id, kind, text }];
    setTimeout(() => {
      this.toasts = this.toasts.filter((t) => t.id !== id);
    }, 3200);
  }

  async loadFile(file: File) {
    this.error = '';
    try {
      const buf = await file.arrayBuffer();
      this.loadFromBuffer(buf, file.name);
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
      this.loaded = null;
      this.payload = null;
      this.raw = null;
    }
  }

  loadFromBuffer(buf: ArrayBuffer | Uint8Array, name: string) {
    const loaded = parseSave(buf);
    this.loaded = loaded;
    this.raw = loaded.raw;
    this.payload = loaded.payload;
    this.fileName = name || 'voltopia.sav';
    this.dirty = false;
    this.version++;
    this.undoStack = [];
    this.redoStack = [];
    this.partySlot = 0;
    this.boxSlot = 0;
    this.toast('ok', `已载入 ${this.fileName}（${loaded.slot === 'main' ? '主存档' : '备用存档'}槽位有效）`);
  }

  loadDemo(payload: Uint8Array, raw: Uint8Array, name: string) {
    this.loaded = parseSave(raw.slice());
    this.raw = raw;
    this.payload = payload;
    this.fileName = name;
    this.dirty = false;
    this.version++;
    this.undoStack = [];
    this.redoStack = [];
  }

  close() {
    this.loaded = null;
    this.raw = null;
    this.payload = null;
    this.fileName = '';
    this.dirty = false;
    this.undoStack = [];
    this.redoStack = [];
  }

  private persistSoon() {
    this.dirty = true;
    this.version++;
    this.pushUndo();
  }

  private pushUndo() {
    if (!this.payload) return;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.saveTimer = setTimeout(() => {
      // 延迟合并连续输入（滑块拖动等）为单个撤销点
      if (this.payload) {
        this.undoStack.push(this.payload.slice());
        if (this.undoStack.length > 40) this.undoStack.shift();
        this.redoStack = [];
      }
      this.saveTimer = null;
    }, 450);
    this.dirty = true;
    this.version++;
  }

  undo() {
    if (!this.payload || !this.undoStack.length) return;
    const cur = this.payload.slice();
    const prev = this.undoStack.pop()!;
    this.redoStack.push(cur);
    this.payload = prev;
    this.version++;
    this.dirty = true;
  }
  redo() {
    if (!this.payload || !this.redoStack.length) return;
    const cur = this.payload.slice();
    const nxt = this.redoStack.pop()!;
    this.undoStack.push(cur);
    this.payload = nxt;
    this.version++;
    this.dirty = true;
  }
  get canUndo() {
    return this.undoStack.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }

  // ---------------- 派生数据 ----------------
  get party(): RecordFields[] {
    this.version;
    if (!this.payload) return [];
    return Array.from({ length: 6 }, (_, i) => readRecord(this.payload!, i));
  }
  get money(): number {
    this.version;
    return this.payload ? getMoney(this.payload) : 0;
  }
  get bag(): Array<{ itemId: number; count: number }> {
    this.version;
    return this.payload ? listBag(this.payload) : [];
  }
  get checks(): unknown[] {
    this.version;
    return this.loaded?.checks ?? [];
  }
  get boxes(): BoxSlot[] {
    this.version;
    if (!this.raw) return [];
    return Array.from({ length: BOX_COUNT }, (_, b) =>
      Array.from({ length: BOX_SLOTS }, (_, s) => readBoxSlot(this.raw!, b, s)),
    ).flat();
  }
  partySlotInfo(slot: number) {
    this.version;
    if (!this.payload) return null;
    const rec = readRecord(this.payload, slot);
    return {
      rec,
      shiny: getShiny(this.payload, slot),
      nature: getNatureRaw(this.payload, slot),
      abilitySlot: getAbilitySlotRaw(this.payload, slot),
      issues: validateMon(rec, slot),
    };
  }
  boxSlotInfo(box: number, slot: number) {
    this.version;
    if (!this.raw) return null;
    const s = readBoxSlot(this.raw, box, slot);
    const off = boxRecordOffset(slot);
    const rawRec = this.raw.slice(off, off + BOX_SLOT_SIZE);
    return { ...s, abilitySlot: getBoxAbilitySlotRaw(rawRec) };
  }

  // ---------------- 队伍操作 ----------------
  editParty(slot: number, fn: (rec: RecordFields) => void) {
    if (!this.payload) return;
    const rec = readRecord(this.payload, slot);
    fn(rec);
    writeRecord(this.payload, slot, rec);
    this.persistSoon();
  }

  /** 重新计算六项能力值并写回（特防在游戏中是即时计算的，记录里不存）。 */
  recalcParty(slot: number, opts: { fullHeal?: boolean } = {}) {
    if (!this.payload) return;
    const rec = readRecord(this.payload, slot);
    const nature = getNatureRaw(this.payload, slot);
    const info = getFormInfo(rec.species, rec.form);
    if (!info) return;
    const stats = computeStats(info.base, rec.level, rec.ivs, rec.evs, nature);
    const oldMax = rec.stats[0] || 1;
    const oldCur = rec.stats[1] || oldMax;
    const dmg = Math.max(0, oldMax - oldCur);
    const newMax = stats.hp;
    const newCur = opts.fullHeal ? newMax : Math.max(1, Math.min(newMax, newMax - dmg));
    rec.stats = [newMax, newCur, stats.atk, stats.def, stats.spe, stats.spa];
    writeRecord(this.payload, slot, rec);
    this.persistSoon();
  }

  setLevel(slot: number, level: number) {
    const lv = Math.max(1, Math.min(100, Math.floor(level)));
    this.editParty(slot, (r) => {
      r.level = lv;
      r.exp = expForLevel(lv);
    });
    this.recalcParty(slot, { fullHeal: true });
  }

  setNature(slot: number, natureId: number) {
    if (!this.payload) return;
    setNatureRaw(this.payload, slot, natureId);
    this.recalcParty(slot);
  }
  setShiny(slot: number, on: boolean) {
    if (!this.payload) return;
    setShiny(this.payload, slot, on);
    this.persistSoon();
  }
  setAbilitySlot(slot: number, idx: number) {
    if (!this.payload) return;
    setAbilitySlotRaw(this.payload, slot, idx);
    this.persistSoon();
  }
  setForm(slot: number, form: number) {
    this.editParty(slot, (r) => {
      r.form = form;
    });
    this.recalcParty(slot);
  }
  setNickname(slot: number, name: string) {
    this.editParty(slot, (r) => {
      r.nickname = name;
    });
  }
  resetNickname(slot: number) {
    if (!this.payload) return;
    const rec = readRecord(this.payload, slot);
    const sp = getSpecies(rec.species);
    if (!sp) return;
    this.setNickname(slot, sp.zh);
    this.toast('ok', `昵称已恢复为「${sp.zh}」`);
  }
  setIvs(slot: number, ivs: number[]) {
    this.editParty(slot, (r) => {
      r.ivs = ivs.slice(0, 6) as RecordFields['ivs'];
    });
    this.recalcParty(slot);
  }
  setEvs(slot: number, evs: number[]) {
    this.editParty(slot, (r) => {
      r.evs = evs.map((v) => Math.max(0, Math.min(252, Math.floor(v / 4) * 4))) as RecordFields['evs'];
    });
    this.recalcParty(slot);
  }
  quickIvs(slot: number, mode: '6v' | '5v0atk' | 'zero') {
    const ivs = mode === '6v' ? [31, 31, 31, 31, 31, 31] : mode === '5v0atk' ? [31, 0, 31, 31, 31, 31] : [0, 0, 0, 0, 0, 0];
    this.setIvs(slot, ivs);
    this.toast('ok', mode === '6v' ? '已设置为 6V（六项个体值 31）' : mode === '5v0atk' ? '已设置为 5V + 0 攻击' : '已清空个体值');
  }
  setFriend(slot: number, v: number) {
    this.editParty(slot, (r) => {
      r.friendship = Math.max(0, Math.min(255, Math.floor(v)));
    });
  }
  setHeldItem(slot: number, itemId: number) {
    this.editParty(slot, (r) => {
      r.heldItem = itemId;
    });
  }
  setMove(slot: number, moveSlot: number, moveId: number) {
    this.editParty(slot, (r) => {
      r.moves[moveSlot] = moveId;
      const m = getMove(moveId);
      r.pp[moveSlot] = moveId ? m?.pp ?? 0 : 0;
    });
  }
  setPp(slot: number, moveSlot: number, pp: number) {
    this.editParty(slot, (r) => {
      r.pp[moveSlot] = Math.max(0, Math.min(99, Math.floor(pp)));
    });
  }
  setSpecies(slot: number, species: number) {
    this.editParty(slot, (r) => {
      r.species = species;
      r.form = 0;
      r.nickname = getSpecies(species)?.zh ?? '';
    });
    this.recalcParty(slot);
  }

  // ---------------- 盒子操作 ----------------
  editBox(box: number, slot: number, fn: (rec: RecordFields, rawRec: Uint8Array) => void) {
    if (!this.raw) return;
    void box;
    const off = boxRecordOffset(slot);
    const rawRec = this.raw.slice(off, off + BOX_SLOT_SIZE);
    const rec = decodeBoxRecord(rawRec);
    fn(rec, rawRec);
    encodeBoxRecord(rawRec, rec);
    this.raw.set(rawRec, off);
    this.pushUndoBox();
  }
  private boxTimer: ReturnType<typeof setTimeout> | null = null;
  private pushUndoBox() {
    if (this.boxTimer) clearTimeout(this.boxTimer);
    this.boxTimer = setTimeout(() => {
      if (this.payload) {
        this.undoStack.push(this.payload.slice());
        if (this.undoStack.length > 40) this.undoStack.shift();
        this.redoStack = [];
      }
      this.boxTimer = null;
    }, 450);
    this.dirty = true;
    this.version++;
  }
  setBoxNickname(box: number, slot: number, name: string) {
    this.editBox(box, slot, (rec) => {
      rec.nickname = name;
    });
  }
  setBoxShiny(box: number, slot: number, on: boolean) {
    this.editBox(box, slot, (rec, rawRec) => {
      const b = rawRec[0x1c];
      rawRec[0x1c] = on ? b | 0x80 : b & 0x7f;
      void rec;
    });
  }
  setBoxAbilitySlot(box: number, slot: number, idx: number) {
    this.editBox(box, slot, (_rec, rawRec) => {
      setBoxAbilitySlotRaw(rawRec, idx);
    });
  }
  setBoxForm(box: number, slot: number, form: number) {
    this.editBox(box, slot, (rec) => {
      rec.form = form;
    });
  }
  setBoxNicknameReset(box: number, slot: number) {
    const info = this.boxSlotInfo(box, slot);
    if (!info) return;
    const sp = getSpecies(info.rec.species);
    if (!sp) return;
    this.setBoxNickname(box, slot, sp.zh);
    this.toast('ok', `昵称已恢复为「${sp.zh}」`);
  }
  recalcBox(box: number, slot: number) {
    this.editBox(box, slot, (rec, rawRec) => {
      const nature = rawRec[0x1d] & 0x1f;
      const info = getFormInfo(rec.species, rec.form);
      if (!info) return;
      const st = computeStats(info.base, rec.level, rec.ivs, rec.evs, nature);
      // 盒子记录不存能力值（取出时由游戏计算）；这里只确保等级/经验等字段有效
      void st;
    });
  }
  setBoxLevel(box: number, slot: number, level: number) {
    const lv = Math.max(1, Math.min(100, Math.floor(level)));
    this.editBox(box, slot, (rec) => {
      rec.level = lv;
      rec.exp = expForLevel(lv);
    });
  }
  setBoxNature(box: number, slot: number, natureId: number) {
    this.editBox(box, slot, (_rec, rawRec) => {
      rawRec[0x1d] = (rawRec[0x1d] & 0xe0) | (natureId & 0x1f);
    });
  }
  setBoxIvs(box: number, slot: number, ivs: number[]) {
    this.editBox(box, slot, (rec) => {
      rec.ivs = ivs.slice(0, 6) as RecordFields['ivs'];
    });
  }
  setBoxEvs(box: number, slot: number, evs: number[]) {
    this.editBox(box, slot, (rec) => {
      rec.evs = evs.map((v) => Math.max(0, Math.min(252, Math.floor(v / 4) * 4))) as RecordFields['evs'];
    });
  }
  quickBoxIvs(box: number, slot: number, mode: '6v' | '5v0atk' | 'zero') {
    const ivs = mode === '6v' ? [31, 31, 31, 31, 31, 31] : mode === '5v0atk' ? [31, 0, 31, 31, 31, 31] : [0, 0, 0, 0, 0, 0];
    this.setBoxIvs(box, slot, ivs);
    this.toast('ok', mode === '6v' ? '已设置为 6V' : mode === '5v0atk' ? '已设置为 5V + 0 攻击' : '已清空个体值');
  }
  setBoxMove(box: number, slot: number, moveSlot: number, moveId: number) {
    this.editBox(box, slot, (rec) => {
      rec.moves[moveSlot] = moveId;
      rec.pp[moveSlot] = moveId ? getMove(moveId)?.pp ?? 0 : 0;
    });
  }
  setBoxHeld(box: number, slot: number, itemId: number) {
    this.editBox(box, slot, (rec) => {
      rec.heldItem = itemId;
    });
  }
  setBoxFriend(box: number, slot: number, v: number) {
    this.editBox(box, slot, (rec) => {
      rec.friendship = Math.max(0, Math.min(255, Math.floor(v)));
    });
  }
  /** 在指定空槽位新建一只宝可梦，并把它加入盒子占位列表。 */
  createBoxMon(box: number, slot: number, template?: RecordFields, opts?: { species?: number; form?: number }) {
    if (!this.raw) return;
    void box;
    const off = boxRecordOffset(slot);
    const rawRec = new Uint8Array(BOX_SLOT_SIZE); // 其余字节保持 0（与游戏内生成的记录一致）
    rawRec.fill(0x50, 0x2f, BOX_SLOT_SIZE); // 名称瓦片缓存默认空白
    rawRec.set([0x0e, 0x85, 0x10, 0x7c], 0x2f); // 名称行前导瓦片
    const spId = opts?.species ?? 133;
    const form = opts?.form ?? 0;
    const rec: RecordFields = template
      ? structuredClone(template)
      : {
          species: spId,
          form,
          nickname: getSpecies(spId)?.zh ?? '伊布',
          heldItem: 0,
          moves: [33, 45, 39, 0],
          pp: [35, 30, 30, 0],
          tid: this.party[0]?.tid ?? 0x9aaa,
          exp: expForLevel(5),
          ivs: [31, 31, 31, 31, 31, 31],
          evs: [0, 0, 0, 0, 0, 0],
          friendship: 70,
          metLevel: 5,
          level: 5,
          stats: [0, 0, 0, 0, 0, 0],
        };
    rawRec[0x1c] = 0x00; // 不闪光
    rawRec[0x1d] = 0x00; // 默认勤奋（第三世代编号 0）
    rawRec[0x26] = 0x88; // 记录模板标记（与野生/盒中宝可梦一致）
    rawRec[0x28] = 0x05; // 记录模板字段
    rawRec[0x29] = 0x90;
    rawRec[0x2a] = 0x04;
    encodeBoxRecord(rawRec, rec);
    this.raw.set(rawRec, off);
    const occ = readBoxOccupancy(this.raw);
    if (!occ.includes(slot)) occ.push(slot);
    writeBoxOccupancy(this.raw, occ);
    this.pushUndoBox();
    this.toast('ok', `已在盒子 1 第 ${slot + 1} 位新建宝可梦`);
  }
  /** 从盒子移除：清空记录并把它从占位列表里删除（主列表与备份列表同步）。 */
  clearBoxSlot(box: number, slot: number) {
    if (!this.raw) return;
    void box;
    const off = boxRecordOffset(slot);
    this.raw.fill(0xff, off, off + BOX_SLOT_SIZE);
    const occ = readBoxOccupancy(this.raw).filter((s) => s !== slot);
    writeBoxOccupancy(this.raw, occ);
    this.pushUndoBox();
    this.toast('ok', `已从盒子 1 移除第 ${slot + 1} 位`);
  }

  // ---------------- 技能机 ----------------
  isTmOwned(h: number): boolean {
    return this.payload ? getTmOwned(this.payload, h) : false;
  }
  ownedTms(): number[] {
    if (!this.payload) return [];
    return listOwnedTms(this.payload);
  }
  setTmOwned(h: number, on: boolean) {
    if (!this.payload) return;
    setTmOwned(this.payload, h, on);
    this.persistSoon();
  }

  // ---------------- 背包 / 金钱 ----------------
  setBag(itemId: number, count: number) {
    if (!this.payload) return;
    setBagCount(this.payload, itemId, count);
    this.persistSoon();
  }
  setMoney(v: number) {
    if (!this.payload) return;
    setMoney(this.payload, v);
    this.persistSoon();
  }

  // ---------------- 导出 ----------------
  buildOutput(): Uint8Array | null {
    if (!this.raw || !this.payload) return null;
    // 用自身 raw（含盒子改动）作为基底，写回主/备存档槽
    const rawWithBoxes = this.raw.slice();
    return buildSave(rawWithBoxes, this.payload);
  }

  download() {
    const out = this.buildOutput();
    if (!out) return;
    const blob = new Blob([out as BlobPart], { type: 'application/octet-stream' });
    const base = this.fileName.replace(/\.(sav|srm|SaveRAM)$/i, '');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${base}_EDITED.sav`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    this.toast('ok', `已导出 ${a.download}`);
  }

  resetEdits() {
    if (!this.raw) return;
    // 丢弃修改：重新解析原始 raw（但 raw 已含盒子修改，这里用当前 raw 重载槽位）
    try {
      const fresh = parseSave(this.raw);
      this.payload = fresh.payload;
      this.version++;
      this.dirty = false;
      this.toast('ok', '已从当前文件重新载入存档数据');
    } catch {}
  }
}

export const gameState = new EditorState();
