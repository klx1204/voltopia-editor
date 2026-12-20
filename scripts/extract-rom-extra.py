#!/usr/bin/env python3
"""从中文 ROM 与 52poke 数据集提取：道具扩展表、技能机表、技能机兼容表、形态表、蛋招式参考表。"""
import json, glob, re, os, sys
from pathlib import Path
from collections import defaultdict

ROOT = Path(__file__).resolve().parent.parent
ROM = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(os.environ.get('ZH_ROM', '/Users/klx1204/Library/Mobile Documents/com~apple~CloudDocs/ROM/GBC/voltopia-v0.1.0-a0aaeda2c-zh.gbc'))
DATASET = Path(os.environ.get('DATASET_DIR', '/Users/klx1204/Downloads/Pokemon Chinese/pokemon-dataset-zh/data'))
BANK = 0x4000
rom = ROM.read_bytes()
charmap = json.load(open(ROOT / 'src/data/game/charmap.json'))
revmap = {v: k for k, v in charmap.items()}
moves = [m for m in json.load(open(ROOT / 'src/data/zh/moves.json')) if isinstance(m, dict)]
move_by_id = {m['id']: m for m in moves}
move_by_zh = defaultdict(list)
for m in moves: move_by_zh[m['zh']].append(m['id'])
move_map = {int(k): v for k, v in json.load(open(ROOT / 'scripts/move_map.json')).items()}

def official(mid):
    return move_map.get(mid, mid)

def dec_tokens(data):
    s = ''; j = 0
    while j + 1 < len(data):
        c = (data[j] << 8) | data[j + 1]
        ch = revmap.get(c)
        s += ch if ch else f'<{c:04x}>'
        j += 2
    return s

# ---------------- 1. 道具扩展 421..656 ----------------
MANUAL_GLYPH = {0x01b4: 'Ｙ', 0x01b5: 'Ｚ', 0x01ac: 'Ｑ', 0x04fc: '竿', 0x1194: '缰', 0x0c09: '搜', 0x8681: '宝可梦', 0x8692: '公园', 0x094f: '寞', 0x0ffd: '执', 0x0502: '敢', 0x878f: '能力', 0x8f8f: '能力'}
def fix_name(s):
    return re.sub(r'<([0-9a-f]{4})>', lambda m: MANUAL_GLYPH.get(int(m.group(1), 16), '?'), s)

b259 = rom[259 * BANK:260 * BANK]
# 1..420 名称表（0x26a8 起），用于补齐旧表遗漏的薄荷/宝石/石板/存储碟等
p = 0x26a8
extra = {}
for i in range(1, 421):
    toks = []
    while p < len(b259) and b259[p] != 0x50:
        if b259[p] < 0x20: toks.append(b259[p]); toks.append(b259[p+1]); p += 2
        else: toks.append(b259[p]); p += 1
    if p >= len(b259): break
    p += 1
    extra[i] = fix_name(dec_tokens(toks))
# 421..656 名称表（0x3482 起）
p = 0x3482
for k in range(236):
    toks = []
    while p < len(b259) and b259[p] != 0x50:
        if b259[p] < 0x20: toks.append(b259[p]); toks.append(b259[p+1]); p += 2
        else: toks.append(b259[p]); p += 1
    if p >= len(b259): break
    p += 1
    extra[421 + k] = fix_name(dec_tokens(toks))

wiki = json.load(open(ROOT / 'src/data/zh/items-wiki.json'))
wiki_by_zh = {w['zh']: w for w in wiki}
def pocket_for(i):
    if i <= 43: return '回复'
    if i <= 63: return '道具'
    if i <= 90: return '精灵球'
    if i <= 99: return '战斗'
    if i <= 166: return '树果'
    if i <= 420: return '道具'
    if i <= 433: return '宝物'
    if i <= 525: return '超级石'
    if i <= 560: return 'Ｚ纯晶'
    if i <= 579: return '太晶碎块'
    return '重要物品'

old_items = json.load(open('/tmp/items.old.json'))
old_by_id = {x['id']: x for x in old_items}
merged = []
missing_en = []
for i in range(1, 657):
    if i in old_by_id:
        merged.append(old_by_id[i]); continue
    if i not in extra: continue
    zh = extra[i]
    w = wiki_by_zh.get(zh)
    if not w:
        # 去掉全角后缀再找
        for cand in (zh.replace('Ｚ','Z').replace('Ｙ','Y').replace('Ｑ','Q'), zh):
            if cand in wiki_by_zh: w = wiki_by_zh[cand]; break
    en = w['en'] if w else f'Item {i}'
    if not w: missing_en.append((i, zh))
    merged.append({'id': i, 'en': en, 'zh': zh, 'pocket': pocket_for(i)})
json.dump(merged, open(ROOT / 'src/data/game/items.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(f'items: {len(merged)} (new {len(merged)-len(old_items)}), no-en {len(missing_en)}', missing_en[:12])

# ---------------- 2. 技能机表 280 + 兼容表 ----------------
tm_raw = [rom[0x1133c + 2*i] | (rom[0x1133c + 2*i + 1] << 8) for i in range(280)]
tms = []
type_count = defaultdict(int)
for h, raw in enumerate(tm_raw):
    oid = official(raw)
    m = move_by_id.get(oid)
    typ = m['type'] if m else '一般'
    type_count[typ] += 1
    tms.append({'h': h, 'move': oid, 'type': typ, 'tag': type_count[typ]})
json.dump(tms, open(ROOT / 'src/data/game/tms.json', 'w'), ensure_ascii=False, separators=(',', ':'))

TM_TABLE = 0x378d66
STRIDE = 37
compat = []
for sp in range(1, 1026):
    rec = rom[TM_TABLE + (sp - 1) * STRIDE: TM_TABLE + (sp - 1) * STRIDE + 35]
    compat.append(rec.hex())
json.dump(compat, open(ROOT / 'src/data/game/tmcompat.json', 'w'), separators=(',', ':'))
print('tms:', len(tms), 'compat rows:', len(compat))

# ---------------- 3. 形态表 ----------------
game_forms = defaultdict(list)
b201 = rom[201 * BANK:202 * BANK]
n = 0
while True:
    e = b201[0x7f6 + 3*n: 0x7f6 + 3*n + 3]
    sp = e[0] | (e[1] << 8)
    if sp == 0xffff: break
    game_forms[sp].append(e[2]); n += 1

ds = {}
for f in glob.glob(str(DATASET / 'pokemon' / '*.json')):
    d = json.load(open(f))
    ds[int(d['pokedex_id'])] = d

PREFIX_EN = [('洗翠', 'Hisuian'), ('阿罗拉', 'Alolan'), ('伽勒尔', 'Galarian'), ('帕底亚', 'Paldean'),
             ('超级', 'Mega'), ('超极巨化', 'Gigantamax'), ('搭档', 'Partner'), ('永恒之花', 'Eternal Flower')]
def en_form(zh, sp_en, f):
    for k, v in PREFIX_EN:
        if k in zh:
            return zh.replace(k, v + ' ') if k == '永恒之花' else (sp_en + ' (' + v + ')')
    # 简单处理“洗翠风速狗”等前缀替换为后缀不完美，构造明确英文
    for k, v in PREFIX_EN[:4]:
        if zh.startswith(k): return f'{v} {sp_en}'
    return f'{sp_en} (Form {f})'

def pnum(s):
    v = re.sub(r'[^0-9]', '', str(s or '0'))
    return int(v or 0)

def base_from(data):
    g = lambda k: pnum(data.get(k))
    return {'hp': g('hp'), 'atk': g('attack'), 'def': g('defense'), 'spe': g('speed'), 'spa': g('sp_attack'), 'spd': g('sp_defense')}

forms_out = {}
for sp, gfs in sorted(game_forms.items()):
    d = ds.get(sp)
    if not d: continue
    dforms = d.get('forms', [])
    base_stats = base_from(d['stats'][0]['data']) if d.get('stats') else None
    entries = []
    special = {
        25: [3, 4], # 搭档皮卡丘, 超极巨化皮卡丘
        658: [1, 2, None],
    }
    for f in gfs:
        ds_idx = f if f < len(dforms) else None
        if sp in special:
            ds_idx = special[sp][f-1] if f-1 < len(special[sp]) else None
        if sp == 479: ds_idx = f if f < len(dforms) else None
        if ds_idx is None or ds_idx >= len(dforms):
            zh = f'{d["name_zh"]}（形态{f}）'
            en = f'{d["name_en"]} (Form {f})'
            types = dforms[0].get('types', []) if dforms else []
            abilities = [a['name'] for a in dforms[0].get('abilities', [])] if dforms else []
            base = base_stats
        else:
            df = dforms[ds_idx]
            zh = df.get('name') or f'{d["name_zh"]}（形态{f}）'
            en = en_form(zh, d['name_en'], f)
            types = df.get('types', [])
            abilities = [a['name'] for a in df.get('abilities', [])]
            base = None
            # 按 stats[].form 名称匹配
            for st in d.get('stats', []):
                nm = st.get('form', '')
                if nm and (nm == zh or zh.replace(d['name_zh'], '').strip()[:2] in nm or nm.startswith('一般') and f == 0):
                    base = base_from(st['data']); break
            if base is None:
                base = base_stats
        entries.append({'form': f, 'zh': zh, 'en': en, 'types': types, 'abilities': abilities, 'base': base})
    forms_out[str(sp)] = entries
json.dump(forms_out, open(ROOT / 'src/data/game/forms.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('forms species with alt forms:', len(forms_out), 'entries:', sum(len(v) for v in forms_out.values()))

# ---------------- 4. 蛋招式参考（52poke 数据集） ----------------
egg_out = {}
for sp, d in sorted(ds.items()):
    em = d.get('egg_moves') or []
    data = em[0].get('data', []) if em else []
    ids = []
    for x in data:
        cand = move_by_zh.get(x.get('name'))
        if cand and cand[0] not in ids: ids.append(cand[0])
    if ids: egg_out[str(sp)] = ids
json.dump(egg_out, open(ROOT / 'src/data/game/eggMoves.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('egg species:', len(egg_out))
