#!/usr/bin/env python3
"""从中文 ROM 解析内部招式名表（1..940），映射到 52poke 官方招式元数据，生成游戏内招式表。

存档与 ROM 学习表/技能机表使用的是 ROM 内部招式编号（例如内部 606=蹭蹭脸颊、609=死亡之翼），
而 52poke 数据使用官方编号。本脚本建立内部编号 → 官方元数据的映射，输出：
  src/data/game/moves.json  [{id(内部), officialId, zh, en, type, cat, power, acc, pp, desc}]
"""
import json, os, re, sys
from pathlib import Path
from collections import defaultdict

ROOT = Path(__file__).resolve().parent.parent
ROM = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(os.environ.get('ZH_ROM', '/Users/klx1204/Library/Mobile Documents/com~apple~CloudDocs/ROM/GBC/voltopia-v0.1.0-a0aaeda2c-zh.gbc'))
BANK = 0x4000
rom = ROM.read_bytes()
charmap = json.load(open(ROOT / 'src/data/game/charmap.json'))
rev = {v: k for k, v in charmap.items()}
official = [m for m in json.load(open(ROOT / 'src/data/zh/moves.json')) if isinstance(m, dict)]
off_by_id = {m['id']: m for m in official if m.get('id') is not None}
by_zh = defaultdict(list)
for m in official:
    if m.get('zh'):
        by_zh[m['zh']].append(m)

# 解析 ROM 内部招式名 1..940（bank 165 0x236C 起，0x50 分隔）
b = rom[165 * BANK:166 * BANK]
p = 0x236C
rom_names = {}
for mid in range(1, 941):
    toks = []
    while p < len(b) and b[p] != 0x50:
        if b[p] < 0x20:
            toks.append(b[p]); toks.append(b[p + 1]); p += 2
        else:
            toks.append(b[p]); p += 1
    if p >= len(b): raise RuntimeError('招式名表越界')
    p += 1
    s = ''; j = 0
    while j + 1 < len(toks):
        c = (toks[j] << 8) | toks[j + 1]
        s += rev.get(c, '?'); j += 2
    rom_names[mid] = s

# 手工映射：中文名有缺字/本地化差异的招式、Z 招式、超极巨招式、觉醒力量等
manual_name = {
    173: '打鼾', 557: 'Ｖ热焰', 562: '打嗝', 583: '嬉闹',
    609: '归天之翼', 628: '超级水流大漩涡', 641: 'ＤＤ金勾臂',
    701: '日光回旋下苍穹', 704: '狼啸石牙飓风暴', 844: '甩肉',
    900: '超极巨激漩泡涡',
    924: '树叶', 925: '觉醒力量', 926: '觉醒力量', 927: '觉醒力量', 928: '觉醒力量',
    929: '觉醒力量', 930: '觉醒力量', 931: '觉醒力量', 932: '觉醒力量', 933: '觉醒力量',
    934: '觉醒力量', 935: '觉醒力量', 936: '觉醒力量', 937: '觉醒力量', 938: '觉醒力量',
    939: '觉醒力量', 940: '觉醒力量',
}
# 一对 Z 招式在官方表中分物理/特殊两行，游戏内部只保留其中一行（取物理行）
z_phys = [622, 624, 626, 628, 630, 632, 634, 636, 638, 640, 642, 644, 646, 648, 650, 652, 654, 656, 658]
for i, oid in enumerate(z_phys):
    manual_name[618 + i] = off_by_id[oid]['zh']
# 专用 Z 招式
manual_id = {
    672: 695, 673: 696, 674: 697, 675: 698, 676: 699, 677: 700, 678: 701, 679: 702, 680: 703,
    700: 728, 701: 726, 702: 727, 703: 725, 704: 724, 705: 723,
    924: 670, 925: 237, 926: 237, 927: 237, 928: 237, 929: 237, 930: 237, 931: 237, 932: 237,
    933: 237, 934: 237, 935: 237, 936: 237, 937: 237, 938: 237, 939: 237, 940: 237,
}
# 超极巨招式：按去掉“超极巨/极巨”前缀后的名称匹配官方无编号条目
gmax_official = {}
for m in official:
    if m.get('id') is None and m.get('zh'):
        key = m['zh'].replace('超极巨', '').replace('极巨', '')
        gmax_official[key] = m

def resolve(mid):
    if mid in manual_id:
        oid = manual_id[mid]
        return off_by_id.get(oid) or next(m for m in official if m.get('id') is None and m['zh'].replace('超极巨', '').replace('极巨', '') == rom_names[mid].replace('极巨', '').replace('超极巨', ''))
    if 891 <= mid <= 923:
        suffix = rom_names[mid].replace('极巨', '').replace('超极巨', '').replace('?', '')
        if suffix in gmax_official:
            return gmax_official[suffix]
        # 缺字用前缀/长度近似：特判
        if mid == 900: return gmax_official.get('激漩泡涡')
        for k, v in gmax_official.items():
            if len(k) == len(rom_names[mid].replace('极巨', '')) and all(a == b or b == '?' for a, b in zip(k, rom_names[mid].replace('极巨', ''))):
                return v
    name = rom_names[mid]
    if mid in manual_name:
        name = manual_name[mid]
    if name in by_zh and len(by_zh[name]) == 1:
        return by_zh[name][0]
    # 去掉 '?' 做通配匹配（同名时优先同长度）
    if '?' in name:
        pat = re.compile('^' + name.replace('?', '.') + '$')
        cand = [m for m in official if m.get('zh') and pat.match(m['zh'])]
        if len(cand) == 1: return cand[0]
    # 官方同名但重复（如 Z 招式物理/特殊两行）取第一行
    if name in by_zh:
        return by_zh[name][0]
    return None

out = []
unmatched = []
for mid in range(1, 941):
    off = resolve(mid)
    if not off:
        unmatched.append((mid, rom_names[mid]))
        continue
    zh_internal = rom_names[mid]
    zh = zh_internal if '?' not in zh_internal else off['zh']
    # 本地化不同名时保留游戏内名称（如 死亡之翼）；有缺字使用官方中文名
    out.append({
        'id': mid,
        'officialId': off.get('id'),
        'zh': zh,
        'en': off.get('en') or f'Move {mid}',
        'type': off.get('type') or '一般',
        'cat': off.get('cat') or '变化',
        'power': off.get('power'),
        'acc': off.get('acc'),
        'pp': off.get('pp') or 0,
        'desc': off.get('desc') or '',
    })
if unmatched:
    print('UNMATCHED', len(unmatched), unmatched)
json.dump(out, open(ROOT / 'src/data/game/moves.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(f'wrote game moves: {len(out)} (unmatched {len(unmatched)})')
for mid in [606, 609, 603, 709, 867, 844, 641, 924, 925, 891, 900]:
    m = next((x for x in out if x['id'] == mid), None)
    print(mid, m and (m['zh'], m['en'], m['type'], m['officialId']))
