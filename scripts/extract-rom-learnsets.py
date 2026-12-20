#!/usr/bin/env python3
"""从《宝可梦 伏特乐园》v0.1.0 ROM 提取真实招式学习表。

ROM 结构（已用游戏内升级学招式验证）：
  · 学习表指针表：bank 286（0x11E），文件偏移 bank*0x4000 + 0x1848，
    共 1450 条 × 3 字节 = [bank_low, ptr_lo, ptr_hi]。
    若 ptr < 0x4000，表示高 256 bank 的窗口偏移（实际 CPU 地址 = ptr + 0x4000，
    实际 bank = bank_low + 0x100）；否则 bank = bank_low、CPU 地址 = ptr。
  · 每个学习表记录：从指针开始，每条 3 字节 [level(低7位), move_lo, move_hi(低7位)]，
    遇到 level==0 结束。index 1..1025 对应全国图鉴 1..1025；
    index 1026+ 是形态（form）学习表，由 bank 201 的 CPU 0x47F6（bank 内偏移 0x07F6）表映射：
    每条 3 字节 [species_lo, species_hi, form]，遇到 species==0xFFFF 结束；
    第 n 条映射到学习表 index 1026+n。
"""
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ROM = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(os.environ.get('ZH_ROM', '/Users/klx1204/Library/Mobile Documents/com~apple~CloudDocs/ROM/GBC/voltopia-v0.1.0-a0aaeda2c-zh.gbc'))
OUT = ROOT / 'src/data/game/learnsets.json'
BANK = 0x4000
MOVE_MAP = {int(k): v for k, v in json.load(open(ROOT / 'scripts/move_map.json')).items()}


def main():
    rom = ROM.read_bytes()
    # 指针表
    b286 = rom[286 * BANK:287 * BANK]
    off = 0x1848
    pointers = []
    for i in range(1450):
        e = b286[off + 3 * i:off + 3 * i + 3]
        ptr = e[1] | (e[2] << 8)
        bank = e[0] + (0x100 if ptr < 0x4000 else 0)
        addr = ptr + 0x4000 if ptr < 0x4000 else ptr
        pointers.append((bank, addr))

    def parse_record(index):
        bank, addr = pointers[index]
        b = rom[bank * BANK:(bank + 1) * BANK]
        p = addr - 0x4000
        moves = []
        while p + 2 < len(b):
            lv = b[p]
            if lv == 0:
                break
            raw_move = (b[p + 1] | (b[p + 2] << 8)) & 0x7fff
            move = MOVE_MAP.get(raw_move, raw_move)
            moves.append({'move': move, 'level': lv & 0x7f})
            p += 3
            if len(moves) > 200:
                raise RuntimeError(f'记录 {index} 过长')
        return moves

    # 形态表
    b201 = rom[201 * BANK:202 * BANK]
    foff = 0x07F6  # CPU 0x47F6，bank 内偏移
    form_entries = []
    n = 0
    while True:
        e = b201[foff + 3 * n:foff + 3 * n + 3]
        species = e[0] | (e[1] << 8)
        if species == 0xFFFF:
            break
        form_entries.append((species, e[2]))
        n += 1

    out = {}
    for sp in range(1, 1026):
        out[str(sp)] = {'levelUp': parse_record(sp)}
    for i, (species, form) in enumerate(form_entries):
        out[f'{species}:{form}'] = {'levelUp': parse_record(1026 + i)}

    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    total_moves = sum(len(v['levelUp']) for v in out.values())
    print(f'wrote {OUT.relative_to(ROOT)}: {len(out)} learnsets '
          f'(1025 species + {len(form_entries)} forms), {total_moves} entries')


if __name__ == '__main__':
    main()
