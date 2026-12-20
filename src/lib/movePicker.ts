import { getLegalMoves, getMove, getMoveSources, getTm, tmLabel, moveList, type MoveSource } from './data';

export type MoveTab = 'legal' | 'level' | 'tm' | 'all';

export interface MovePickerItem {
  id: number;
  zh: string;
  en: string;
  sub: string;
  badge?: string;
  badgeKind?: string;
  group?: string;
  disabled?: boolean;
}

/**
 * 生成招式选择器的条目：
 * - 来源筛选 moveTab：合法（升级 / 技能机）、升级招式、技能机、全部招式
 * - 第二排按招式分类（物理 / 特殊 / 变化）筛选（group 字段）
 * - 右侧只显示一列来源标签（升级 Lv.xx / 技能机 属性+序号 / 两者合并）
 */
export function buildMovePickerItems(species: number, level: number, form: number, moveTab: MoveTab): MovePickerItem[] {
  const lv = getLegalMoves(species, level, form);
  const levelMap = new Map<number, number[]>();
  const tmMap = new Map<number, ReturnType<typeof getTm>[]>();
  for (const e of lv.levelUp) {
    if (!e.move) continue;
    const arr = levelMap.get(e.move) || [];
    arr.push(e.level ?? 0);
    levelMap.set(e.move, arr);
  }
  for (const m of lv.tm) {
    if (!m) continue;
    const sources = getMoveSources(species, m, form).filter((s) => s.kind === 'tm' && s.tmH != null);
    const tms = sources.map((s) => getTm(s.tmH!)).filter((t): t is NonNullable<typeof t> => !!t);
    if (tms.length) tmMap.set(m, tms);
  }
  const ids = moveTab === 'all'
    ? Array.from(new Set(moveList.map((m) => m.id).filter((x): x is number => x != null)))
    : Array.from(new Set([...levelMap.keys(), ...tmMap.keys()])).sort((a, b) => a - b);

  const minLevel = (id: number) => {
    const ls = (levelMap.get(id) || []).filter((n) => n > 0);
    return ls.length ? Math.min(...ls) : 0;
  };

  const built: Array<MovePickerItem & { sortLevel: number }> = [];
  for (const id of ids) {
    const m = getMove(id);
    if (!m) continue;
    const levels = levelMap.get(id) || [];
    const tms = tmMap.get(id) || [];
    const hasLevel = levels.length > 0;
    const hasTm = tms.length > 0;
    if (moveTab === 'level' && !hasLevel) continue;
    if (moveTab === 'tm' && !hasTm) continue;
    const min = minLevel(id);
    // 只有升级途径且未达到学习等级时不可选；技能机途径随时可选
    const okNow = (hasLevel || hasTm) && (hasTm || min === 0 || min <= level);
    if (moveTab !== 'all' && !okNow) continue;

    const parts: string[] = [];
    if (hasLevel) parts.push(min > 0 ? `升级 Lv.${min}` : '升级 Lv.1');
    if (tms.length) parts.push(`技能机 ${tms.map((t) => (t ? tmLabel(t) : '')).filter(Boolean).join(' / ')}`);
    let badge: string;
    let badgeKind: string;
    if (parts.length === 0) {
      badge = '不在来源表';
      badgeKind = 'illegal';
    } else if (!okNow) {
      badge = `需 Lv.${min}`;
      badgeKind = 'illegal';
    } else {
      badge = parts.join(' · ');
      badgeKind = hasLevel ? 'level' : 'tm';
    }
    built.push({
      id,
      zh: m.zh,
      en: m.en,
      sub: `${m.type} · ${m.cat}${m.power != null ? ` · ${m.power}` : ''}${m.acc != null ? ` · ${m.acc}%` : ''} · PP ${m.pp}`,
      badge,
      badgeKind,
      group: m.cat === '物理' || m.cat === '特殊' || m.cat === '变化' ? m.cat : m.cat?.includes('极巨') ? '特殊' : '变化',
      disabled: !okNow,
      sortLevel: min > 0 ? min : 9999,
    });
  }
  if (moveTab === 'level') built.sort((a, b) => a.sortLevel - b.sortLevel || a.id - b.id);
  else built.sort((a, b) => a.id - b.id);
  return built.map(({ sortLevel: _sortLevel, ...rest }) => rest);
}
