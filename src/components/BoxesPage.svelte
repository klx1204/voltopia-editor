<script lang="ts">
  import { gameState, BOX_COUNT, BOX_SLOTS, type EditorState } from '../lib/state.svelte';
  import { getSpecies, getMove, getItem, speciesList, moveList, gameItems, natures, getLegalMoves, getMoveSources, getNature, encodeNickname, NICKNAME_MAX_GLYPHS, TYPE_COLORS, TYPE_EN, getFormInfo, getForms, getAbilitySlots, getTm, tmLabel } from '../lib/data';
  import { checkMoveFor, STAT_KEYS, STAT_LABELS, type StatKey, expForLevel, validateMon } from '../lib/legality';
  import Picker from './Picker.svelte';

  const gs: EditorState = gameState;
  const lang = $derived(gs.lang);
  const zh = (z: string, e: string) => (lang === 'zh' ? z : lang === 'en' ? e : z);

  const box = $derived(gs.boxIndex);
  const slot = $derived(gs.boxSlot);
  const info = $derived(gs.boxSlotInfo(box, slot));
  const rec = $derived(info?.rec);
  const present = $derived(!!info?.present);
  const sp = $derived(rec && present ? getSpecies(rec.species) : undefined);
  const formInfo = $derived(rec && present ? getFormInfo(rec.species, rec.form) : null);
  const eff = $derived(formInfo ?? sp);
  const speciesForms = $derived(rec && present ? getForms(rec.species) : []);
  const abilitySlots = $derived(rec && sp ? getAbilitySlots(rec.species, rec.form) : []);
  const boxAbilitySlot = $derived((info as { abilitySlot?: number } | null)?.abilitySlot ?? 0);
  const natureId = $derived(info?.nature ?? 0);
  const nature = $derived(getNature(natureId));
  const slots = $derived(Array.from({ length: BOX_SLOTS }, (_, s) => gs.boxSlotInfo(box, s)!));
  const occupied = $derived(slots.filter((s) => s.present).length);
  const occSlots = $derived(slots.filter((s) => s.present));
  const boxCounts = $derived.by(() => {
    const out: number[] = [];
    for (let b = 0; b < BOX_COUNT; b++) {
      let n = 0;
      for (let s = 0; s < BOX_SLOTS; s++) if (gs.boxSlotInfo(b, s)?.present) n++;
      out.push(n);
    }
    return out;
  });

  let picker = $state<'' | 'species' | 'newSpecies' | 'item' | 'move'>('');
  let newSpecies = $state(133);
  let newForm = $state(0);
  const newForms = $derived(getForms(newSpecies));
  let moveIndex = $state(0);
  let moveTab = $state<'legal' | 'level' | 'egg' | 'tm' | 'all'>('legal');
  let compactTab = $state<'basic' | 'stats' | 'moves'>('basic');

  const typeColor = (t: string) => TYPE_COLORS[t] || '#888';
  const typeEn = (t: string) => TYPE_EN[t] || t;
  function num(e: Event) {
    return Number((e.currentTarget as HTMLInputElement).value) || 0;
  }

  const speciesItems = $derived(
    speciesList.map((s) => ({ id: s.id, zh: s.zh, en: s.en, sub: `${s.types.join(' / ')} · HP ${s.base.hp} / Atk ${s.base.atk} / Def ${s.base.def} / SpA ${s.base.spa} / SpD ${s.base.spd} / Spe ${s.base.spe}` })),
  );
  const itemItems = $derived(gameItems.map((it) => ({ id: it.id, zh: it.zh, en: it.en, sub: it.pocket || '', right: `#${it.id}` })));

  const moveItems = $derived.by(() => {
    if (!rec) return [];
    const lv = getLegalMoves(rec.species, rec.level, rec.form);
    const sources = new Map<number, string[]>();
    const add = (id: number, label: string) => {
      if (!id) return;
      const a = sources.get(id) || [];
      if (!a.includes(label)) a.push(label);
      sources.set(id, a);
    };
    for (const e of lv.levelUp) if (e.move) add(e.move, `level:${e.level ?? 0}`);
    for (const m of lv.egg) add(m, 'egg');
    for (const m of lv.tm) add(m, 'tm');
    for (const m of lv.tutor) add(m, 'tutor');
    const tags = (id: number) => sources.get(id) || [];
    const chosen = moveTab === 'all' ? moveList.map((m) => m.id).filter((x) => x != null) : Array.from(sources.keys());
    const lvlMap = new Map<number, number>();
    for (const e of lv.levelUp) if (e.move && !lvlMap.has(e.move)) lvlMap.set(e.move, e.level ?? 0);
    if (moveTab === 'level') chosen.sort((a, b) => (lvlMap.get(a) ?? 999) - (lvlMap.get(b) ?? 999) || a - b);
    else chosen.sort((a, b) => a - b);
    const out = [];
    for (const id of chosen) {
      const t = tags(id);
      if (moveTab === 'level' && !t.some((x) => x.startsWith('level:'))) continue;
      if (moveTab === 'egg' && !t.includes('egg')) continue;
      if (moveTab === 'tm' && !t.includes('tm')) continue;
      const m = getMove(id);
      if (!m) continue;
      let badge = '非法', kind = 'illegal', right: string | undefined;
      if (t.length) {
        const prefer = moveTab === 'egg' ? 'egg' : moveTab === 'tm' ? 'tm' : undefined;
        const first = prefer && t.includes(prefer) ? prefer : t[0];
        if (first.startsWith('level:')) {
          const l = Number(first.split(':')[1]);
          badge = l ? `Lv.${l}` : '升级';
          kind = 'level';
        } else if (first === 'egg') {
          badge = '蛋';
          kind = 'egg';
        } else if (first === 'tm') {
          const src = getMoveSources(rec.species, id, rec.form).find((x) => x.kind === 'tm');
          const tm = src?.tmH != null ? getTm(src.tmH) : undefined;
          badge = tm ? `技能机 ${tm.tag}` : '技能机';
          kind = 'tm';
        } else {
          badge = '教学';
          kind = 'tutor';
        }
        const rights: string[] = [];
        const ls = t.filter((x) => x.startsWith('level:')).map((x) => Number(x.split(':')[1])).filter((n) => n > 0);
        if (ls.length) rights.push(`Lv.${Math.min(...ls)}`);
        if (t.includes('egg')) rights.push('蛋');
        if (t.includes('tm')) rights.push('技能机');
        if (t.includes('tutor')) rights.push('教学');
        right = rights.length ? rights.join(' · ') : undefined;
      }
      const lvlsAll = t.filter((x) => x.startsWith('level:')).map((x) => Number(x.split(':')[1])).filter((n) => n > 0);
      const onlyLevel = t.length > 0 && t.every((x) => x.startsWith('level:'));
      const okNow = t.length > 0 && (!onlyLevel || lvlsAll.length === 0 || Math.min(...lvlsAll) <= rec.level);
      if (moveTab !== 'all' && !okNow) continue;
      const shownBadge = okNow ? badge : t.length ? `需Lv.${Math.min(...lvlsAll)}` : '非法';
      out.push({ id, zh: m.zh, en: m.en, sub: `${m.type} · ${m.cat}${m.power != null ? ` · ${m.power}` : ''} · PP ${m.pp}`, badge: shownBadge, badgeKind: okNow ? kind : 'illegal', right, disabled: !okNow });
    }
    return out;
  });

  const allSlots = $derived(gs.boxes);

  function selectSlot(b: number, s: number) {
    gs.boxIndex = b;
    gs.boxSlot = s;
    compactTab = 'basic';
  }
  function create() {
    gs.createBoxMon(box, slot, undefined, { species: newSpecies, form: newForm });
  }
  function applyNickname(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    if (!rec) return;
    const val = input.value.trim();
    if (!val) {
      gs.toast('warn', '昵称不能为空');
      input.value = rec.nickname;
      return;
    }
    const enc = encodeNickname(val);
    if (enc.unsupported.length) {
      gs.toast('warn', `这些字不在游戏字库中：${enc.unsupported.join('')}`);
      input.value = rec.nickname;
      return;
    }
    if (enc.tooLong) {
      gs.toast('warn', `中文昵称最多 ${NICKNAME_MAX_GLYPHS} 个字`);
      input.value = rec.nickname;
      return;
    }
    gs.setBoxNickname(box, slot, val);
    gs.toast('ok', `昵称已改为「${val}」`);
  }
  function onPick(id: number) {
    if (!rec) return;
    if (picker === 'species') {
      gs.editBox(box, slot, (r) => { r.species = id; r.form = 0; r.nickname = getSpecies(id)?.zh ?? ''; });
      gs.toast('ok', `已改为 ${getSpecies(id)?.zh ?? id}`);
    } else if (picker === 'newSpecies') {
      newSpecies = id; newForm = 0;
    } else if (picker === 'item') {
      gs.setBoxHeld(box, slot, id);
    } else if (picker === 'move') {
      gs.setBoxMove(box, slot, moveIndex, id);
      const chk = id ? checkMoveFor(rec.species, rec.level, id, rec.form) : null;
      if (chk && !chk.ok) gs.toast('warn', chk.reasonsZh[0]);
    }
    picker = '';
  }
  const boxIssues = $derived(present && rec ? validateMon(rec, slot) : []);
  const boxMoveChecks = $derived(rec ? [0, 1, 2, 3].map((i) => (rec.moves[i] ? checkMoveFor(rec.species, rec.level, rec.moves[i], rec.form) : null)) : []);
</script>

<div class="box-layout">
  <!-- 盒子选择 + 槽位 -->
  <aside class="box-side">
    <div class="card box-picker">
      <div class="box-picker-head">
        <div>
          <div class="side-title">{zh('电脑盒子', 'PC Boxes')}</div>
          <div class="muted side-sub">{zh('盒子 1 · 20 个槽位', 'Box 1 · 20 slots')}</div>
        </div>
        <span class="pill pill-volt mono">{occupied}/20</span>
      </div>
      <hr class="hr" />
      <div class="slot-list">
        {#if occSlots.length === 0}<div class="side-empty">{zh('盒子里还没有宝可梦', 'No Pokémon in this box yet')}</div>{/if}
        {#each occSlots as s (s.slot)}
          {@const ssp = s.present ? getSpecies(s.rec.species) : undefined}
          <button class="bslot" class:active={s.slot === slot} onclick={() => selectSlot(box, s.slot)}>
            <span class="slot-no mono">{s.slot + 1}</span>
            {#if ssp}
              <span class="bslot-avatar" style="--c:{typeColor(ssp.types[0])}">{ssp.zh.slice(0, 1)}</span>
              <span class="bslot-main">
                <span class="bslot-name">{lang === 'en' ? ssp.en : (s.rec.nickname || ssp.zh)}{#if s.shiny}<span class="star">★</span>{/if}</span>
                <span class="bslot-sub">Lv.<span class="mono">{s.rec.level}</span> · {lang === 'en' ? getNature(s.nature)?.en : getNature(s.nature)?.zh}</span>
              </span>
            {:else}
              <span class="bslot-empty">{zh('空位', 'Empty')}</span>
            {/if}
          </button>
        {/each}
      </div>
    </div>
  </aside>

  <!-- 当前盒子槽位 + 编辑 -->
  <section class="box-content">
    <div class="card box-grid-card">
      <div class="section-title">
        <span>{zh(`盒子 ${box + 1}`, `Box ${box + 1}`)} <span class="muted small">· {occupied}/20</span></span>
        <span class="muted small">{zh('点击槽位编辑', 'Tap a slot to edit')}</span>
      </div>
      <div class="slot-grid">
        {#each slots as s (s.slot)}
          {@const ssp = s.present ? getSpecies(s.rec.species) : undefined}
          <button class="slot-card" class:active={s.slot === slot} class:filled={!!ssp} onclick={() => { selectSlot(box, s.slot); compactTab = 'basic'; }}>
            <span class="slot-top mono">#{s.slot + 1}</span>
            {#if ssp}
              <span class="slot-avatar" style="--c:{typeColor(ssp.types[0])}">{ssp.zh.slice(0, 1)}</span>
              <span class="slot-name">{lang === 'en' ? ssp.en : (s.rec.nickname || ssp.zh)}</span>
              <span class="slot-en">{lang === 'both' ? ssp.en : `#${String(ssp.id).padStart(4, '0')}`}</span>
              <span class="slot-meta">
                <span class="mono">Lv.{s.rec.level}</span>
                {#if s.shiny}<span class="star">★</span>{/if}
              </span>
            {:else}
              <span class="slot-plus">＋</span>
              <span class="slot-name muted">{zh('空位', 'Empty')}</span>
              <span class="slot-en">{zh('点击后新建', 'Tap to create')}</span>
            {/if}
          </button>
        {/each}
      </div>
    </div>

    {#if present && rec && info}
      <div class="card box-editor">
        <div class="be-head">
          <div>
            <div class="be-title">
              {#if sp}
                <h3>{lang === 'en' ? sp.en : sp.zh}{#if lang === 'both'}<span class="en-h">{sp.en}</span>{/if}</h3>
                <span class="mono muted">#{String(sp.id).padStart(4, '0')}</span>
                {#if rec.form > 0 && formInfo}<span class="pill pill-cyan">{lang === 'en' ? formInfo.en : formInfo.zh}</span>{/if}
                {#if info.shiny}<span class="pill pill-volt">★ {zh('闪光', 'Shiny')}</span>{/if}
              {:else}
                <h3>{zh('未知宝可梦', 'Unknown Pokémon')}</h3>
              {/if}
            </div>
            <div class="muted small">{zh(`盒子 ${box + 1} · 第 ${slot + 1} 位`, `Box ${box + 1} · Slot ${slot + 1}`)}</div>
          </div>
          <div class="be-actions">
            <button class="btn btn-sm" class:btn-primary={info.shiny} onclick={() => gs.setBoxShiny(box, slot, !info.shiny)}>★ {zh('闪光', 'Shiny')}</button>
            <button class="btn btn-sm btn-cyan" onclick={() => (picker = 'species')}>{zh('更换种族', 'Species')}</button>
            <button class="btn btn-sm btn-danger" onclick={() => { if (confirm(zh('确定清空这个盒子槽位吗？', 'Clear this box slot?'))) { gs.clearBoxSlot(box, slot); compactTab = 'basic'; } }}>{zh('清空', 'Clear')}</button>
          </div>
        </div>

        <div class="compact-tabs">
          <button class:active={compactTab === 'basic'} onclick={() => (compactTab = 'basic')}>{zh('基础', 'Basics')}</button>
          <button class:active={compactTab === 'stats'} onclick={() => (compactTab = 'stats')}>{zh('能力 · IV/EV', 'Stats · IV/EV')}</button>
          <button class:active={compactTab === 'moves'} onclick={() => (compactTab = 'moves')}>{zh('招式', 'Moves')}</button>
        </div>

        {#if sp}
          <div class="be-section" class:mobile-hide={compactTab !== 'basic'}>
            <div class="be-grid">
              <div class="cell">
                <span class="field-label">{zh('中文昵称', 'Nickname')} <span class="muted small">≤{NICKNAME_MAX_GLYPHS} 字</span></span>
                <div class="exp-row">
                  <input class="input" type="text" value={rec.nickname} maxlength={NICKNAME_MAX_GLYPHS} placeholder={zh('输入中文昵称…', 'Chinese nickname…')} onchange={applyNickname} />
                  <button class="btn btn-sm" onclick={() => gs.setBoxNicknameReset(box, slot)}>{zh('默认名', 'Default')}</button>
                </div>
              </div>
              <label class="cell">
                <span class="field-label">{zh('等级', 'Level')}</span>
                <div class="stepper">
                  <button class="step-btn" onclick={() => gs.setBoxLevel(box, slot, rec.level - 1)}>−</button>
                  <input class="input num" type="number" min="1" max="100" value={rec.level} onchange={(e) => gs.setBoxLevel(box, slot, num(e))} />
                  <button class="step-btn" onclick={() => gs.setBoxLevel(box, slot, rec.level + 1)}>+</button>
                </div>
              </label>
              <label class="cell">
                <span class="field-label">{zh('性格', 'Nature')} {#if nature}<span class="pill pill-volt tiny">{lang === 'en' ? nature.en : nature.zh}</span>{/if}</span>
                <select class="input" value={natureId} onchange={(e) => gs.setBoxNature(box, slot, Number((e.currentTarget as HTMLSelectElement).value))}>
                  {#each natures as n (n.id)}
                    <option value={n.id}>{n.zh} · {n.en}{n.up && n.down ? ` (${STAT_LABELS[n.up as StatKey].short}+ / ${STAT_LABELS[n.down as StatKey].short}−)` : ' (—)'}</option>
                  {/each}
                </select>
              </label>
              <label class="cell">
                <span class="field-label">{zh('持有物', 'Held item')}</span>
                <button class="input picker-btn" onclick={() => (picker = 'item')}>
                  <span class="pick-name">{rec.heldItem ? (lang === 'en' ? getItem(rec.heldItem)?.en ?? `#${rec.heldItem}` : getItem(rec.heldItem)?.zh ?? `道具 #${rec.heldItem}`) : zh('无', 'None')}</span>
                  {#if rec.heldItem && lang !== 'en'}<span class="en-mini">{getItem(rec.heldItem)?.en ?? ''}</span>{/if}
                  <span class="caret">▾</span>
                </button>
              </label>
              <label class="cell">
                <span class="field-label">{zh('亲密度', 'Friendship')} <span class="mono muted">{rec.friendship}</span></span>
                <input class="range" type="range" min="0" max="255" value={rec.friendship} oninput={(e) => gs.setBoxFriend(box, slot, num(e))} />
              </label>
              <label class="cell">
                <span class="field-label">{zh('经验值', 'EXP')} <span class="mono muted">{rec.exp}</span></span>
                <div class="exp-row">
                  <input class="input num" type="number" min="0" max="16777215" value={rec.exp} onchange={(e) => gs.editBox(box, slot, (r) => (r.exp = Math.max(0, Math.min(0xffffff, num(e)))))} />
                  <button class="btn btn-sm" onclick={() => gs.editBox(box, slot, (r) => (r.exp = expForLevel(r.level)))}>{zh('估算', 'Est.')}</button>
                </div>
              </label>
              {#if speciesForms.length}
                <label class="cell">
                  <span class="field-label">{zh('形态', 'Form')}</span>
                  <select class="input" value={rec.form} onchange={(e) => gs.setBoxForm(box, slot, Number((e.currentTarget as HTMLSelectElement).value))}>
                    <option value={0}>{sp.zh}（{zh('默认形态', 'Base form')}）</option>
                    {#each speciesForms as f (f.form)}
                      <option value={f.form}>{f.zh} · {f.en}</option>
                    {/each}
                  </select>
                </label>
              {/if}
              <div class="cell">
                <span class="field-label">{zh('属性 / 特性', 'Types / Ability')}</span>
                <div class="ability-list">
                  {#each eff?.types ?? sp.types as t}<span class="type-badge sm" style="--c:{typeColor(t)}"><b>{lang === 'en' ? typeEn(t) : t}</b></span>{/each}
                  {#each abilitySlots as a, ai (ai)}
                    <button class="btn btn-sm" class:btn-primary={boxAbilitySlot === ai} onclick={() => gs.setBoxAbilitySlot(box, slot, ai)} title={ai === 2 ? zh('隐藏特性', 'Hidden ability') : `${zh('特性', 'Ability')} ${ai + 1}`}>
                      {ai === 2 ? '隐藏' : `特性${ai + 1}`}：{a}
                    </button>
                  {/each}
                </div>
              </div>
            </div>
          </div>

          <div class="be-section" class:mobile-hide={compactTab !== 'stats'}>
            <div class="section-title"><span>{zh('个体值 / 努力值', 'IV / EV')}</span><span class="pill" class:pill-red={rec.evs.reduce((a, b) => a + b, 0) > 510} class:pill-green={rec.evs.reduce((a, b) => a + b, 0) <= 510}>EV <span class="mono">{rec.evs.reduce((a, b) => a + b, 0)}</span>/510</span></div>
            <div class="stat-quick">
              <button class="btn btn-primary btn-sm" onclick={() => gs.quickBoxIvs(box, slot, '6v')}>6V</button>
              <button class="btn btn-cyan btn-sm" onclick={() => gs.quickBoxIvs(box, slot, '5v0atk')}>5V + 0 攻击</button>
              <button class="btn btn-sm" onclick={() => gs.setBoxEvs(box, slot, [0, 252, 0, 252, 0, 0])}>252 速 / 252 攻</button>
              <button class="btn btn-sm" onclick={() => gs.setBoxEvs(box, slot, [0, 0, 0, 252, 252, 0])}>252 速 / 252 特攻</button>
              <button class="btn btn-sm" onclick={() => gs.setBoxEvs(box, slot, [0, 0, 0, 0, 0, 0])}>{zh('清空努力值', 'Clear EVs')}</button>
            </div>
            <div class="stat-table">
              <div class="stat-row stat-head-row"><span>{zh('能力', 'Stat')}</span><span>IV 0–31</span><span>EV 0–252</span><span></span></div>
              {#each STAT_KEYS as key, i (key)}
                <div class="stat-row three">
                  <span class="s-name"><b>{STAT_LABELS[key].zh}</b>{#if lang === 'both'}<span class="en-mini">{STAT_LABELS[key].en}</span>{/if}</span>
                  <span class="s-iv">
                    <input class="range" type="range" min="0" max="31" value={rec.ivs[i]} oninput={(e) => { const v = rec.ivs.slice(); v[i] = num(e); gs.setBoxIvs(box, slot, v); }} />
                    <input class="input num mini-num" type="number" min="0" max="31" value={rec.ivs[i]} onchange={(e) => { const v = rec.ivs.slice(); v[i] = Math.max(0, Math.min(31, num(e))); gs.setBoxIvs(box, slot, v); }} />
                  </span>
                  <span class="s-ev">
                    <input class="range" type="range" min="0" max="252" step="4" value={rec.evs[i]} oninput={(e) => { const v = rec.evs.slice(); v[i] = num(e); gs.setBoxEvs(box, slot, v); }} />
                    <input class="input num mini-num" type="number" min="0" max="252" step="4" value={rec.evs[i]} onchange={(e) => { const v = rec.evs.slice(); v[i] = Math.max(0, Math.min(252, num(e))); gs.setBoxEvs(box, slot, v); }} />
                  </span>
                  <span></span>
                </div>
              {/each}
            </div>
          </div>

          <div class="be-section" class:mobile-hide={compactTab !== 'moves'}>
            <div class="section-title"><span>{zh('招式（4 格）', 'Moves (4 slots)')}</span></div>
            <div class="move-grid">
              {#each [0, 1, 2, 3] as mi (mi)}
                {@const mid = rec.moves[mi]}
                {@const m = getMove(mid)}
                {@const chk = boxMoveChecks[mi]}
                <button class="move-slot" class:illegal={mid > 0 && chk && !chk.ok} class:empty={!mid} onclick={() => { moveIndex = mi; picker = 'move'; moveTab = 'legal'; }}>
                  <span class="mv-idx mono">{mi + 1}</span>
                  <span class="mv-body">
                    {#if m}
                      <span class="mv-name">{lang === 'en' ? m.en : m.zh}{#if lang === 'both'}<span class="en-mini">{m.en}</span>{/if}</span>
                      <span class="mv-tags">
                        <span class="type-badge sm" style="--c:{typeColor(m.type)}"><b>{lang === 'en' ? typeEn(m.type) : m.type}</b></span>
                        {#if chk?.ok}
                          {#each chk.sources.slice(0, 2) as s}
                            <span class="pill" class:pill-cyan={s.kind === 'level'} class:pill-volt={s.kind === 'egg'} class:pill-pink={s.kind === 'tm'} class:pill-green={s.kind === 'tutor'}>
                              {s.kind === 'level' ? `升级 Lv.${s.level}` : s.kind === 'egg' ? '蛋招式' : s.kind === 'tm' ? `技能机${s.tmH != null ? ' ' + tmLabel(getTm(s.tmH)!) : ''}` : '教学'}
                            </span>
                          {/each}
                        {:else if mid > 0}
                          <span class="pill pill-volt">! {zh('参考表外 · 原招式', 'Not in ref. learnset')}</span>
                        {/if}
                        <span class="pill pill-muted">PP {rec.pp[mi]}/{m.pp}</span>
                      </span>
                    {:else}
                      <span class="mv-name muted">{zh('空招式格 · 点击添加', 'Empty · tap to add')}</span>
                    {/if}
                  </span>
                </button>
              {/each}
            </div>
          </div>

          <div class="be-checks">
            {#if boxIssues.length === 0}
              <span class="ok-inline">✓ {zh('该宝可梦未发现合法性问题', 'No legality issues found')}</span>
            {:else}
              <ul class="issue-list">
                {#each boxIssues as it}
                  <li class:err={it.level === 'error'} class:warn={it.level === 'warn'}><span>{it.level === 'error' ? '✕' : '!'}</span><span>{lang === 'en' ? it.en : it.zh}</span></li>
                {/each}
              </ul>
            {/if}
          </div>
        {:else}
          <div class="unknown-box">
            <p>{zh('这个槽位的数据不是有效的宝可梦记录。', 'This slot does not contain a valid Pokémon record.')}</p>
            <button class="btn btn-danger" onclick={() => gs.clearBoxSlot(box, slot)}>{zh('清空该槽位', 'Clear slot')}</button>
          </div>
        {/if}
      </div>
    {:else}
      <div class="card box-editor empty-box">
        <div class="empty-avatar">＋</div>
        <h3>{zh(`盒子 ${box + 1} · 第 ${slot + 1} 位是空的`, `Box ${box + 1} · Slot ${slot + 1} is empty`)}</h3>
        <p class="muted">{zh('选择种族与形态后新建（默认 Lv.5 伊布，创建后可继续编辑等级、IV/EV、招式和闪光）。', 'Pick a species and form, then create (defaults to Lv.5 Eevee; level, IV/EV, moves and shininess can be edited afterwards).')}</p>
        <div class="empty-create-row">
          <button class="input picker-btn" onclick={() => (picker = 'newSpecies')}>
            <span class="pick-name">{getSpecies(newSpecies)?.zh ?? newSpecies} · {getSpecies(newSpecies)?.en ?? ''}</span>
            <span class="caret">▾</span>
          </button>
          {#if newForms.length}
            <select class="input" value={newForm} onchange={(e) => (newForm = Number((e.currentTarget as HTMLSelectElement).value))}>
              <option value={0}>{getSpecies(newSpecies)?.zh}（{zh('默认形态', 'Base form')}）</option>
              {#each newForms as f (f.form)}
                <option value={f.form}>{f.zh} · {f.en}</option>
              {/each}
            </select>
          {/if}
        </div>
        <button class="btn btn-primary" onclick={create}>＋ {zh('在此新建宝可梦', 'Create Pokémon here')}</button>
      </div>
    {/if}
  </section>
</div>

<Picker open={picker === 'species'} title={zh('选择宝可梦', 'Choose species')} subtitle={zh('将替换盒子中该槽位的种族', 'Replaces the species in this box slot')} items={speciesItems} selected={rec?.species ?? 0} onSelect={onPick} onClose={() => (picker = '')} />
<Picker open={picker === 'newSpecies'} title={zh('选择新宝可梦种族', 'Choose species for new Pokémon')} subtitle={zh('选择后还可挑选地区形态', 'You can pick a regional form next')} items={speciesItems} selected={newSpecies} onSelect={onPick} onClose={() => (picker = '')} />
<Picker open={picker === 'item'} title={zh('选择持有物', 'Choose held item')} subtitle={zh('数据来自游戏道具表', 'From the game item table')} items={itemItems} selected={rec?.heldItem ?? 0} allowClear clearLabel={zh('无持有物', 'No item')} onSelect={onPick} onClose={() => (picker = '')} />
<Picker
  open={picker === 'move'}
  title={zh(`第 ${moveIndex + 1} 招 · 选择招式`, `Move slot ${moveIndex + 1} · Choose move`)}
  subtitle={sp ? zh(`${sp.zh} 可学习的招式（按来源筛选）`, `Moves learnable by ${sp.en} (filter by source)`) : ''}
  items={moveItems}
  selected={rec?.moves[moveIndex] ?? 0}
  allowClear
  clearLabel={zh('清空该招式', 'Clear this move')}
  extra={moveTabs}
  onSelect={onPick}
  onClose={() => (picker = '')}
/>

{#snippet moveTabs()}
  {#each [['legal', '合法'], ['level', '升级'], ['egg', '蛋招式'], ['tm', '技能机'], ['all', '全部']] as [k, label] (k)}
    <button class:active={moveTab === k} onclick={() => (moveTab = k as typeof moveTab)}>{k === 'legal' ? zh('合法（升级/蛋/技能机）', 'Legal (level/egg/TM)') : k === 'level' ? zh('升级招式（含等级）', 'Level-up moves') : k === 'egg' ? zh('蛋招式（参考）', 'Egg moves (ref.)') : k === 'tm' ? zh('技能机（ROM 兼容）', 'TMs (ROM compat)') : zh('全部招式（含表外）', 'All moves (incl. illegal)')}</button>
  {/each}
{/snippet}

<style>
  .box-layout {
    display: grid;
    grid-template-columns: 292px minmax(0, 1fr);
    gap: 18px;
    align-items: start;
  }
  .box-side {
    position: sticky;
    top: 86px;
    min-width: 0;
    max-width: 100%;
  }
  .box-layout > * {
    min-width: 0;
  }
  .box-picker {
    padding: 15px;
  }
  .box-picker-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
  }
  .side-title {
    font-weight: 800;
    font-size: 16px;
  }
  .side-sub {
    font-size: 12px;
  }
  .box-chips {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 5px;
  }
  .box-chip {
    position: relative;
    height: 34px;
    border-radius: 9px;
    background: #141125;
    border: 1px solid var(--line);
    font-size: 12.5px;
    font-weight: 650;
    color: var(--text-2);
  }
  .box-chip:hover {
    border-color: var(--line-strong);
  }
  .box-chip.active {
    background: rgba(255, 210, 63, 0.16);
    border-color: var(--volt);
    color: var(--volt);
  }
  .dot-n {
    position: absolute;
    top: -4px;
    right: -4px;
    min-width: 15px;
    height: 15px;
    border-radius: 99px;
    background: var(--pink);
    color: #fff;
    font-size: 9.5px;
    font-style: normal;
    font-weight: 800;
    display: grid;
    place-items: center;
    padding: 0 3px;
  }
  .slot-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .bslot {
    display: flex;
    align-items: center;
    gap: 9px;
    text-align: left;
    padding: 7px 9px;
    border-radius: 11px;
    background: #141125;
    border: 1px solid var(--line);
    min-height: 48px;
  }
  .bslot:hover {
    border-color: var(--line-strong);
  }
  .bslot.active {
    border-color: var(--volt);
    background: rgba(255, 210, 63, 0.08);
  }
  .slot-no {
    width: 16px;
    font-size: 11px;
    color: var(--muted);
    text-align: center;
  }
  .bslot-avatar {
    width: 32px;
    height: 32px;
    border-radius: 9px;
    flex: none;
    display: grid;
    place-items: center;
    font-weight: 800;
    font-size: 14px;
    color: #fff;
    background: color-mix(in srgb, var(--c) 55%, #1b1730);
    border: 1px solid color-mix(in srgb, var(--c) 70%, #fff 10%);
  }
  .bslot-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    line-height: 1.3;
  }
  .bslot-name {
    font-weight: 700;
    font-size: 13.5px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bslot-sub {
    font-size: 11.5px;
    color: var(--muted);
  }
  .bslot-empty {
    font-size: 12.5px;
    color: var(--muted);
  }
  .star {
    color: var(--volt);
    margin-left: 4px;
  }
  .box-content {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-width: 0;
  }
  .box-grid-card {
    padding: 16px 18px;
  }
  .small {
    font-size: 12px;
    font-weight: 500;
  }
  .slot-grid {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 9px;
  }
  .side-empty {
    font-size: 12.5px;
    color: var(--muted);
    padding: 10px 2px;
  }
  .slot-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 12px 8px 10px;
    border-radius: 14px;
    background: #141125;
    border: 1px dashed var(--line-strong);
    position: relative;
    min-height: 142px;
    transition:
      border-color 0.12s ease,
      transform 0.12s ease,
      background 0.12s ease;
  }
  .slot-card.filled {
    border-style: solid;
    background: linear-gradient(180deg, #191530, #141125);
  }
  .slot-card:hover {
    transform: translateY(-1px);
    border-color: var(--volt);
  }
  .slot-card.active {
    border-style: solid;
    border-color: var(--volt);
    box-shadow: 0 0 0 3px rgba(255, 210, 63, 0.12);
    background: linear-gradient(180deg, rgba(255, 210, 63, 0.12), #141125);
  }
  .slot-top {
    position: absolute;
    top: 7px;
    left: 9px;
    font-size: 10.5px;
    color: var(--muted);
  }
  .slot-avatar {
    width: 52px;
    height: 52px;
    border-radius: 15px;
    display: grid;
    place-items: center;
    font-size: 22px;
    font-weight: 850;
    color: #fff;
    background: color-mix(in srgb, var(--c) 58%, #1b1730);
    border: 1px solid color-mix(in srgb, var(--c) 72%, #fff 12%);
    margin-top: 6px;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
  }
  .slot-plus {
    width: 52px;
    height: 52px;
    border-radius: 15px;
    display: grid;
    place-items: center;
    font-size: 24px;
    color: var(--line-strong);
    border: 1px dashed var(--line-strong);
    margin-top: 6px;
  }
  .slot-name {
    font-weight: 750;
    font-size: 14.5px;
    max-width: 100%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .slot-en {
    font-size: 11px;
    color: var(--muted);
    max-width: 100%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .slot-meta {
    font-size: 12px;
    color: var(--text-2);
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .box-editor {
    padding: 18px;
  }
  .be-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 14px;
  }
  .be-title {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .be-title h3 {
    margin: 0;
    font-size: 22px;
    font-weight: 850;
  }
  .en-h {
    margin-left: 8px;
    font-size: 0.52em;
    color: var(--muted);
    font-weight: 600;
  }
  .be-actions {
    display: flex;
    gap: 7px;
    flex-wrap: wrap;
  }
  .be-section {
    margin-top: 14px;
  }
  .be-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }
  .cell {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .cell .field-label {
    margin-bottom: 5px;
    flex-wrap: wrap;
  }
  .tiny {
    font-size: 11px;
    padding: 1px 7px;
  }
  .stepper {
    display: flex;
    gap: 5px;
  }
  .step-btn {
    flex: none;
    width: 38px;
    height: 38px;
    border-radius: 10px;
    background: #120f21;
    border: 1px solid var(--line);
    font-size: 18px;
    font-weight: 700;
    color: var(--text-2);
  }
  .step-btn:hover {
    border-color: var(--volt);
    color: var(--volt);
  }
  .picker-btn {
    display: flex;
    align-items: center;
    text-align: left;
    gap: 6px;
    cursor: pointer;
  }
  .pick-name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .caret {
    color: var(--muted);
    font-size: 12px;
  }
  .en-mini {
    font-size: 11px;
    color: var(--muted);
    font-weight: 500;
    margin-left: 4px;
  }
  .range {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 22px;
    background: transparent;
    cursor: pointer;
  }
  .range::-webkit-slider-runnable-track {
    height: 6px;
    border-radius: 99px;
    background: linear-gradient(90deg, var(--volt), var(--pink));
    opacity: 0.85;
  }
  .range::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 17px;
    height: 17px;
    margin-top: -5.5px;
    border-radius: 50%;
    background: #fff;
    border: 3px solid var(--volt);
  }
  .exp-row {
    display: flex;
    gap: 6px;
  }
  .ability-list {
    display: flex;
    gap: 4px;
    flex-wrap: wrap;
    padding-top: 4px;
  }
  .type-badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: 7px;
    font-size: 12px;
    background: color-mix(in srgb, var(--c) 78%, #000 20%);
    color: #fff;
    border: 1px solid color-mix(in srgb, var(--c) 60%, #fff 25%);
  }
  .type-badge.sm {
    font-size: 11px;
    padding: 1px 7px;
  }
  .stat-quick {
    display: flex;
    gap: 7px;
    flex-wrap: wrap;
    margin-bottom: 10px;
  }
  .stat-table {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .stat-row {
    display: grid;
    grid-template-columns: 120px minmax(0, 1fr) minmax(0, 1fr) 0px;
    gap: 10px;
    align-items: center;
    padding: 5px 4px;
    border-radius: 10px;
  }
  .stat-row:hover:not(.stat-head-row) {
    background: rgba(255, 255, 255, 0.035);
  }
  .stat-head-row {
    font-size: 11.5px;
    font-weight: 700;
    color: var(--muted);
  }
  .s-name {
    font-size: 13.5px;
    white-space: nowrap;
  }
  .s-iv,
  .s-ev {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
  }
  .mini-num {
    width: 56px;
    height: 32px;
    padding: 0 6px;
    flex: none;
    font-size: 13px;
  }
  .move-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .move-slot {
    display: flex;
    align-items: center;
    gap: 10px;
    text-align: left;
    padding: 11px 12px;
    border-radius: 13px;
    background: #141125;
    border: 1px solid var(--line);
    min-width: 0;
  }
  .move-slot:hover {
    border-color: var(--volt);
  }
  .move-slot.illegal {
    border-color: rgba(255, 107, 107, 0.55);
    background: rgba(255, 107, 107, 0.07);
  }
  .move-slot.empty {
    border-style: dashed;
  }
  .mv-idx {
    width: 24px;
    height: 24px;
    flex: none;
    border-radius: 8px;
    display: grid;
    place-items: center;
    background: var(--panel-3);
    font-size: 12px;
    color: var(--text-2);
  }
  .mv-body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .mv-name {
    font-weight: 750;
    font-size: 15px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .mv-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: center;
  }
  .mv-tags .pill {
    font-size: 10.5px;
    padding: 1px 6px;
  }
  .be-checks {
    margin-top: 14px;
  }
  .ok-inline {
    font-size: 13px;
    color: #b4f2b2;
    font-weight: 650;
  }
  .issue-list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 13px;
  }
  .issue-list li {
    display: flex;
    gap: 7px;
    padding: 6px 9px;
    border-radius: 9px;
  }
  .issue-list li.err {
    background: rgba(255, 107, 107, 0.1);
    color: #ffb3b3;
  }
  .issue-list li.warn {
    background: rgba(255, 210, 63, 0.08);
    color: #ffe3a1;
  }
  .empty-box {
    text-align: center;
    padding: 40px 20px;
  }
  .empty-box h3 {
    margin: 8px 0 6px;
    font-size: 19px;
    font-weight: 800;
  }
  .empty-box p {
    max-width: 520px;
    margin: 0 auto 16px;
    font-size: 13.5px;
    line-height: 1.65;
  }
  .empty-avatar {
    width: 64px;
    height: 64px;
    margin: 0 auto;
    border-radius: 18px;
    border: 1px dashed var(--line-strong);
    display: grid;
    place-items: center;
    font-size: 30px;
    color: var(--line-strong);
  }
  .unknown-box {
    text-align: center;
    padding: 20px 10px;
  }
  .compact-tabs {
    display: none;
    gap: 6px;
    margin-bottom: 12px;
    background: rgba(0, 0, 0, 0.22);
    padding: 4px;
    border-radius: 12px;
  }
  .compact-tabs button {
    flex: 1;
    height: 34px;
    border-radius: 9px;
    font-size: 13px;
    font-weight: 700;
    color: var(--text-2);
  }
  .compact-tabs button.active {
    background: var(--panel-3);
    color: var(--volt);
  }
  @media (max-width: 1080px) {
    .box-layout {
      grid-template-columns: 1fr;
    }
    .box-side {
      position: static;
    }
    .slot-list {
      flex-direction: row;
      overflow-x: auto;
      padding-bottom: 4px;
    }
    .bslot {
      min-width: 158px;
      flex: none;
    }
  }
  @media (max-width: 760px) {
    .slot-grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .be-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .compact-tabs {
      display: flex;
    }
    .mobile-hide {
      display: none !important;
    }
    .move-grid {
      grid-template-columns: 1fr;
    }
    .box-editor,
    .box-grid-card {
      padding: 14px;
    }
  }
  @media (max-width: 480px) {
    .slot-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .slot-card {
      min-height: 122px;
      padding: 10px 4px 8px;
    }
    .slot-avatar, .slot-plus {
      width: 42px;
      height: 42px;
      font-size: 18px;
      border-radius: 12px;
    }
    .be-grid {
      grid-template-columns: 1fr;
    }
    .stat-row {
      grid-template-columns: 84px minmax(0, 1fr) minmax(0, 1fr) 0px;
      gap: 6px;
    }
    .mini-num {
      width: 46px;
      height: 30px;
      font-size: 12px;
    }
  }
  .empty-create-row { display:flex; flex-wrap:wrap; gap:8px; justify-content:center; max-width:560px; margin:0 auto 14px; }
  .empty-create-row .picker-btn { flex:1 1 200px; }
  .empty-create-row select { flex:1 1 180px; }
</style>
