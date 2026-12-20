import speciesRaw from '../data/zh/species.json';
import movesRaw from '../data/zh/moves.json';
import abilitiesRaw from '../data/zh/abilities.json';
import wikiItemsRaw from '../data/zh/items-wiki.json';
import naturesRaw from '../data/zh/natures.json';
import gameItemsRaw from '../data/game/items.json';
import learnsetsRaw from '../data/game/learnsets.json';

export interface Species {
  id: number;
  zh: string;
  en: string;
  types: string[];
  category: string;
  abilities: string[];
  base: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  exp100: string;
  genderRatio: Record<string, number> | null;
  eggGroups: string[];
}
export interface Move {
  id: number;
  zh: string;
  en: string;
  type: string;
  cat: string;
  power: number | null;
  acc: number | null;
  pp: number;
  desc: string;
}
export interface Ability {
  id: number;
  zh: string;
  en: string;
  desc: string;
}
export interface WikiItem {
  zh: string;
  en: string;
  pocket: string;
  cats: string[];
  desc: string;
}
export interface Nature {
  id: number;
  zh: string;
  en: string;
  up: string | null;
  down: string | null;
}
export interface GameItem {
  id: number;
  zh: string;
  en: string;
  pocket?: string;
  desc?: string;
  sprite?: string;
}
export interface LearnsetEntry {
  level?: number;
  move: number;
}
export interface Learnset {
  levelUp: LearnsetEntry[];
  egg: number[];
  tm: number[];
  tutor: number[];
}

export const speciesList = speciesRaw as Species[];
export const moveList = movesRaw as Move[];
export const abilityList = abilitiesRaw as Ability[];
export const wikiItems = wikiItemsRaw as WikiItem[];
export const natures = naturesRaw as Nature[];

const speciesMap = new Map<number, Species>(speciesList.map((s) => [s.id, s]));
const moveMap = new Map<number, Move>(moveList.map((m) => [m.id, m]));
const abilityMap = new Map<number, Ability>(abilityList.map((a) => [a.id, a]));
const natureMap = new Map<number, Nature>(natures.map((n) => [n.id, n]));

export const gameItems = (gameItemsRaw as GameItem[]).slice().sort((a, b) => a.id - b.id);
const itemMap = new Map<number, GameItem>(gameItems.map((x) => [x.id, x]));

export function getSpecies(id: number): Species | undefined {
  return speciesMap.get(id);
}
export function getMove(id: number): Move | undefined {
  return moveMap.get(id);
}
export function getAbility(id: number): Ability | undefined {
  return abilityMap.get(id);
}
export function getNature(id: number): Nature | undefined {
  return natureMap.get(id);
}
export function getItem(id: number): GameItem | undefined {
  return itemMap.get(id);
}
export function speciesName(id: number, lang: 'zh' | 'en' = 'zh'): string {
  const s = speciesMap.get(id);
  if (!s) return `#${String(id).padStart(4, '0')}`;
  return lang === 'zh' ? s.zh : s.en;
}
export function moveName(id: number, lang: 'zh' | 'en' = 'zh'): string {
  if (!id) return lang === 'zh' ? '（空）' : '(empty)';
  const m = moveMap.get(id);
  if (!m) return `#${id}`;
  return lang === 'zh' ? m.zh : m.en;
}
export function itemName(id: number, lang: 'zh' | 'en' = 'zh'): string {
  if (!id) return lang === 'zh' ? '无' : 'None';
  const it = itemMap.get(id);
  const zh = it?.zh || `道具 #${id}`;
  const en = it?.en || `Item #${id}`;
  return lang === 'zh' ? zh : en;
}
export function natureName(id: number, lang: 'zh' | 'en' = 'zh'): string {
  const n = natureMap.get(id);
  if (!n) return `#${id}`;
  return lang === 'zh' ? n.zh : n.en;
}

export const learnsets = learnsetsRaw as unknown as Record<string, Learnset>;

export function getLearnset(speciesId: number): Learnset | undefined {
  return learnsets[String(speciesId)];
}

export interface MoveSource {
  kind: 'level' | 'egg' | 'tm' | 'tutor';
  level?: number;
}

/** 返回某宝可梦可学会某招式的所有途径（可能多种）。 */
export function getMoveSources(speciesId: number, moveId: number): MoveSource[] {
  if (!moveId) return [];
  const ls = learnsets[String(speciesId)];
  if (!ls) return [];
  const out: MoveSource[] = [];
  for (const e of ls.levelUp) if (e.move === moveId && e.level != null) out.push({ kind: 'level', level: e.level });
  if (ls.egg.includes(moveId)) out.push({ kind: 'egg' });
  if (ls.tm.includes(moveId)) out.push({ kind: 'tm' });
  if (ls.tutor.includes(moveId)) out.push({ kind: 'tutor' });
  return out;
}

/** 某宝可梦在指定等级可用的全部招式（升级 + 蛋 + TM/HM + 教学），按来源分组。 */
export function getLegalMoves(speciesId: number, level: number) {
  const ls = learnsets[String(speciesId)];
  const levelUp: LearnsetEntry[] = [];
  const egg: number[] = [];
  const tm: number[] = [];
  const tutor: number[] = [];
  if (ls) {
    const seen = new Set<number>();
    for (const e of ls.levelUp) {
      if (e.move && !seen.has(e.move)) {
        seen.add(e.move);
        levelUp.push(e);
      }
    }
    for (const m of ls.egg) if (m && !egg.includes(m)) egg.push(m);
    for (const m of ls.tm) if (m && !tm.includes(m)) tm.push(m);
    for (const m of ls.tutor) if (m && !tutor.includes(m)) tutor.push(m);
  }
  return { levelUp, egg, tm, tutor };
}

export const TYPE_COLORS: Record<string, string> = {
  一般: '#9a9a86',
  火: '#f08030',
  水: '#4f8fe8',
  电: '#e8c020',
  草: '#6cbf4a',
  冰: '#72cfd4',
  格斗: '#c8503a',
  毒: '#a45cb8',
  地面: '#d0a848',
  飞行: '#8fa8e8',
  超能力: '#f05f8a',
  虫: '#9aad2c',
  岩石: '#b8a048',
  幽灵: '#6a5aa8',
  龙: '#6a4ae8',
  恶: '#5a4a42',
  钢: '#9aa0b0',
  妖精: '#e890c0',
};
export const TYPE_EN: Record<string, string> = {
  一般: 'Normal', 火: 'Fire', 水: 'Water', 电: 'Electric', 草: 'Grass', 冰: 'Ice', 格斗: 'Fighting', 毒: 'Poison',
  地面: 'Ground', 飞行: 'Flying', 超能力: 'Psychic', 虫: 'Bug', 岩石: 'Rock', 幽灵: 'Ghost', 龙: 'Dragon',
  恶: 'Dark', 钢: 'Steel', 妖精: 'Fairy',
};
