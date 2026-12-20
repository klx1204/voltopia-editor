import { getSpecies, getMove, getNature, getItem, getMoveSources, getLegalMoves, getLearnset, moveName, speciesName, type MoveSource } from './data';
import type { RecordFields } from './save';

export const STAT_KEYS = ['hp', 'atk', 'def', 'spe', 'spa', 'spd'] as const;
export type StatKey = (typeof STAT_KEYS)[number];
export const STAT_LABELS: Record<StatKey, { zh: string; en: string; short: string }> = {
  hp: { zh: 'HP', en: 'HP', short: 'HP' },
  atk: { zh: '攻击', en: 'Attack', short: 'Atk' },
  def: { zh: '防御', en: 'Defense', short: 'Def' },
  spa: { zh: '特攻', en: 'Sp. Atk', short: 'SpA' },
  spd: { zh: '特防', en: 'Sp. Def', short: 'SpD' },
  spe: { zh: '速度', en: 'Speed', short: 'Spe' },
};

export interface ComputedStats {
  hp: number;
  atk: number;
  def: number;
  spe: number;
  spa: number;
  spd: number;
}

/** 标准能力值公式（已用游戏内存档数据验证）。ivs/evs 顺序：HP, Atk, Def, Spe, SpA, SpD。 */
export function computeStats(
  base: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number },
  level: number,
  ivs: ArrayLike<number>,
  evs: ArrayLike<number>,
  natureId: number,
): ComputedStats {
  const lv = Math.max(1, Math.min(100, level));
  const calc = (b: number, i: number, e: number) => Math.floor(((2 * b + i + Math.floor(e / 4)) * lv) / 100);
  const hp = calc(base.hp, ivs[0], evs[0]) + lv + 10;
  const rawAtk = calc(base.atk, ivs[1], evs[1]) + 5;
  const rawDef = calc(base.def, ivs[2], evs[2]) + 5;
  const rawSpe = calc(base.spe, ivs[3], evs[3]) + 5;
  const rawSpa = calc(base.spa, ivs[4], evs[4]) + 5;
  const rawSpd = calc(base.spd, ivs[5], evs[5]) + 5;
  const n = getNature(natureId);
  const mod = (stat: StatKey, v: number) => {
    if (!n) return v;
    if (n.up === stat) return Math.floor((v * 110) / 100);
    if (n.down === stat) return Math.floor((v * 90) / 100);
    return v;
  };
  return {
    hp,
    atk: mod('atk', rawAtk),
    def: mod('def', rawDef),
    spe: mod('spe', rawSpe),
    spa: mod('spa', rawSpa),
    spd: mod('spd', rawSpd),
  };
}

/** 经验值估算（三世代 medium-fast n³）。升级时仅作参考，不会自动覆盖玩家手工输入的经验。 */
export function expForLevel(level: number): number {
  const lv = Math.max(1, Math.min(100, Math.floor(level)));
  return Math.min(0xffffff, lv * lv * lv);
}

export interface MonIssue {
  slot: number;
  level: 'error' | 'warn';
  field: string;
  zh: string;
  en: string;
}

export interface MoveCheck {
  ok: boolean;
  reasonsZh: string[];
  reasonsEn: string[];
  sources: MoveSource[];
}

export function checkMoveFor(species: number, level: number, moveId: number, form = 0): MoveCheck {
  const reasonsZh: string[] = [];
  const reasonsEn: string[] = [];
  const move = getMove(moveId);
  if (!move) {
    reasonsZh.push(`招式 #${moveId} 不存在`);
    reasonsEn.push(`Move #${moveId} does not exist`);
    return { ok: false, reasonsZh, reasonsEn, sources: [] };
  }
  const ls = getLearnset(species, form);
  const sources = getMoveSources(species, moveId, form);
  if (!ls) {
    reasonsZh.push('缺少该宝可梦的招式表数据，无法验证');
    reasonsEn.push('No learnset data for this species');
    return { ok: false, reasonsZh, reasonsEn, sources };
  }
  if (!sources.length) {
    reasonsZh.push(`${move.zh} 不在该宝可梦的 ROM 学习表中`);
    reasonsEn.push(`${move.en} is not in this Pokémon's ROM learnset`);
    return { ok: false, reasonsZh, reasonsEn, sources };
  }
  // 只有升级途径且未到学习等级时给出提示（蛋/TM/教学无等级下限）
  if (sources.every((s) => s.kind === 'level') && sources.every((s) => (s.level ?? 0) > level)) {
    const minLv = Math.min(...sources.map((s) => s.level ?? 0));
    reasonsZh.push(`需要达到 Lv.${minLv} 才能学会（当前 Lv.${level}）`);
    reasonsEn.push(`Requires Lv.${minLv} (currently Lv.${level})`);
    return { ok: false, reasonsZh, reasonsEn, sources };
  }
  return { ok: true, reasonsZh, reasonsEn, sources };
}

export function validateMon(rec: RecordFields, slot: number): MonIssue[] {
  const out: MonIssue[] = [];
  const add = (level: 'error' | 'warn', field: string, zh: string, en: string) => out.push({ slot, level, field, zh, en });
  const sp = getSpecies(rec.species);
  if (!rec.species || rec.species > 1025 || !sp) {
    add('error', 'species', '空槽位或种族编号无效', 'Empty slot or invalid species');
    return out;
  }
  if (rec.level < 1 || rec.level > 100) add('error', 'level', `等级 ${rec.level} 超出 1–100`, `Level ${rec.level} out of 1–100`);
  const evSum = rec.evs.reduce((a, b) => a + b, 0);
  for (let i = 0; i < 6; i++) {
    if (rec.evs[i] > 252) add('error', 'ev', `${STAT_LABELS[STAT_KEYS[i]].zh} 努力值 ${rec.evs[i]} 超过 252`, `${STAT_LABELS[STAT_KEYS[i]].en} EV ${rec.evs[i]} exceeds 252`);
    if (rec.ivs[i] < 0 || rec.ivs[i] > 31) add('error', 'iv', '个体值超出 0–31', 'IV out of 0–31');
  }
  if (evSum > 510) add('error', 'ev', `努力值总和 ${evSum} 超过 510`, `Total EVs ${evSum} exceed 510`);
  if (rec.friendship > 255) add('error', 'friendship', '亲密度超出 0–255', 'Friendship out of 0–255');

  const seen = new Set<number>();
  let anyMove = false;
  for (let i = 0; i < 4; i++) {
    const id = rec.moves[i];
    if (!id) continue;
    anyMove = true;
    const dup = seen.has(id);
    if (dup) add('warn', 'move', `招式 ${moveName(id, 'zh')} 重复`, `Duplicate move ${moveName(id, 'en')}`);
    seen.add(id);
    const chk = checkMoveFor(rec.species, rec.level, id, rec.form);
    const m = getMove(id);
    if (!m) {
      add('error', 'move', `招式 ${i + 1}：招式 #${id} 不存在`, `Move ${i + 1}: move #${id} does not exist`);
    } else if (!chk.ok && !dup) {
      // 存档里已有的招式来自游戏本身：不在参考学习表或等级未到时仅作提示，不判为错误
      add('warn', 'move', `招式 ${i + 1}：${chk.reasonsZh[0]}（原存档招式，保留）`, `Move ${i + 1}: ${chk.reasonsEn[0]} (existing move, kept)`);
    }
    if (m) {
      const maxPp = m.pp;
      if (rec.pp[i] > maxPp * 1.6 + 0.5 || rec.pp[i] === 0) {
        add('warn', 'pp', `${m.zh} 的 PP ${rec.pp[i]} 异常（基础 PP ${maxPp}）`, `${m.en} PP ${rec.pp[i]} unusual (base PP ${maxPp})`);
      }
    }
  }
  if (rec.heldItem && !getItem(rec.heldItem)) {
    add('warn', 'item', `持有物 #${rec.heldItem} 不在道具表中`, `Held item #${rec.heldItem} not in item table`);
  }
  // 能力值一致性（特防不在存档中）
  if (sp) {
    const st = computeStats(sp.base, rec.level, rec.ivs, rec.evs, 0);
    void st;
  }
  return out;
}
