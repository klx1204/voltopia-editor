<script lang="ts">
  import { gameState, type EditorState } from '../lib/state.svelte';
  import {
    getSpecies,
    getMove,
    getItem,
    speciesList,
    moveList,
    gameItems,
    natures,
    getLegalMoves,
    getMoveSources,
    getNature,
    encodeNickname,
    NICKNAME_MAX_GLYPHS,
    getFormInfo,
    getForms,
    getAbilitySlots,
    getTm,
    tmLabel,
    TYPE_COLORS,
    TYPE_EN,
  } from '../lib/data';
  import { computeStats, checkMoveFor, STAT_KEYS, STAT_LABELS, type StatKey, expForLevel } from '../lib/legality';
  import Picker from './Picker.svelte';

  const gs: EditorState = gameState;
  const lang = $derived(gs.lang);
  const zh = (z: string, e: string) => (lang === 'zh' ? z : lang === 'en' ? e : z);
  const enSub = (e: string) => (lang === 'both' ? e : '');

  const slot = $derived(gs.partySlot);
  const info = $derived(gs.partySlotInfo(slot));
  const rec = $derived(info?.rec);
  const sp = $derived(rec ? getSpecies(rec.species) : undefined);
  const formInfo = $derived(rec ? getFormInfo(rec.species, rec.form) : null);
  const eff = $derived(formInfo ?? sp);
  const speciesForms = $derived(rec ? getForms(rec.species) : []);
  const abilitySlots = $derived(rec && sp ? getAbilitySlots(rec.species, rec.form) : []);
  const natureId = $derived(info?.nature ?? 0);
  const nature = $derived(getNature(natureId));
  const calc = $derived(
    rec && eff ? computeStats(eff.base, rec.level, rec.ivs, rec.evs, natureId) : null,
  );
  const evTotal = $derived(rec ? rec.evs.reduce((a, b) => a + b, 0) : 0);
  const issues = $derived(info?.issues ?? []);
  const moveChecks = $derived(
    rec ? [0, 1, 2, 3].map((i) => (rec.moves[i] ? checkMoveFor(rec.species, rec.level, rec.moves[i], rec.form) : null)) : [],
  );

  let speciesPicker = $state(false);
  let itemPicker = $state(false);
  let movePicker = $state<{ open: boolean; index: number }>({ open: false, index: 0 });
  let moveTab = $state<'legal' | 'level' | 'egg' | 'tm' | 'all'>('legal');
  let compactTab = $state<'basic' | 'stats' | 'moves'>('basic');

  function num(e: Event): number {
    return Number((e.currentTarget as HTMLInputElement).value) || 0;
  }

  const speciesItems = $derived(
    speciesList.map((s) => ({
      id: s.id,
      zh: s.zh,
      en: s.en,
      sub: `${s.types.join(' / ')} · HP ${s.base.hp} / Atk ${s.base.atk} / Def ${s.base.def} / SpA ${s.base.spa} / SpD ${s.base.spd} / Spe ${s.base.spe}`,
    })),
  );
  const itemItems = $derived(
    gameItems.map((it) => ({ id: it.id, zh: it.zh, en: it.en, sub: it.pocket || '', right: `#${it.id}` })),
  );
  const natureItems = $derived(
    natures.map((n) => ({
      id: n.id,
      zh: n.zh,
      en: n.en,
      sub:
        n.up && n.down
          ? `+${STAT_LABELS[n.up as StatKey].zh} −${STAT_LABELS[n.down as StatKey].zh}`
          : '无修正（Neutral）',
    })),
  );

  const moveItems = $derived.by(() => {
    if (!rec) return [];
    const lv = getLegalMoves(rec.species, rec.level, rec.form);
    const out: Array<{
      id: number;
      zh: string;
      en: string;
      sub?: string;
      right?: string;
      badge?: string;
      badgeKind?: string;
      disabled?: boolean;
    }> = [];
    const pushMove = (id: number, badge: string, badgeKind: string, right?: string) => {
      const m = getMove(id);
      if (!m) return;
      out.push({
        id,
        zh: m.zh,
        en: m.en,
        sub: `${m.type} · ${m.cat}${m.power != null ? ` · ${m.power}` : ''}${m.acc != null ? ` · ${m.acc}%` : ''} · PP ${m.pp}`,
        right,
        badge,
        badgeKind,
      });
    };
    const sources = new Map<number, string[]>();
    const addSource = (id: number, label: string) => {
      if (!id) return;
      const arr = sources.get(id) || [];
      if (!arr.includes(label)) arr.push(label);
      sources.set(id, arr);
    };
    for (const e of lv.levelUp) {
      if (e.move) addSource(e.move, `level:${e.level ?? 0}`);
    }
    for (const m of lv.egg) addSource(m, 'egg');
    for (const m of lv.tm) addSource(m, 'tm');
    for (const m of lv.tutor) addSource(m, 'tutor');

    const tags = (id: number) => sources.get(id) || [];
    const primaryBadge = (id: number, prefer?: string): { badge: string; kind: string } => {
      const t = tags(id);
      const pick = prefer && t.includes(prefer) ? prefer : t[0];
      if (pick?.startsWith('level:')) {
        const l = Number(pick.split(':')[1]);
        return { badge: l ? `Lv.${l}` : '升级', kind: 'level' };
      }
      if (pick === 'egg') return { badge: '蛋', kind: 'egg' };
      if (pick === 'tm') {
        const src = getMoveSources(rec.species, id, rec.form).find((x) => x.kind === 'tm');
        const tm = src?.tmH != null ? getTm(src.tmH) : undefined;
        return { badge: tm ? `技能机 ${tm.tag}` : '技能机', kind: 'tm' };
      }
      if (pick === 'tutor') return { badge: '教学', kind: 'tutor' };
      return { badge: '非法', kind: 'illegal' };
    };
    const want = (kind: string) => {
      if (moveTab === 'legal' || moveTab === 'all') return true;
      return (id: number) => {
        void id;
        return true;
      };
    };
    void want;
    const matches = (id: number) => {
      const t = tags(id);
      if (moveTab === 'level') return t.some((x) => x.startsWith('level:'));
      if (moveTab === 'egg') return t.includes('egg');
      if (moveTab === 'tm') return t.includes('tm');
      return true;
    };
    const chosen = moveTab === 'all' ? moveList.map((m) => m.id) : Array.from(sources.keys());
    if (moveTab === 'level') {
      // 升级招式按学习等级排序
      const lvl = new Map<number, number>();
      for (const e of lv.levelUp) {
        if (e.move && !lvl.has(e.move)) lvl.set(e.move, e.level ?? 0);
      }
      chosen.sort((a, b) => (lvl.get(a) ?? 999) - (lvl.get(b) ?? 999) || a - b);
    } else {
      chosen.sort((a, b) => a - b);
    }
    for (const id of chosen) {
      if (!id) continue;
      if (moveTab !== 'all' && !matches(id)) continue;
      const t = tags(id);
      const pref = moveTab === 'egg' ? 'egg' : moveTab === 'tm' ? 'tm' : undefined;
      const b = t.length ? primaryBadge(id, pref) : { badge: '非法', kind: 'illegal' };
      const lvls = t
        .filter((x) => x.startsWith('level:'))
        .map((x) => Number(x.split(':')[1]))
        .filter((n) => n > 0);
      const onlyLevel = t.length > 0 && t.every((x) => x.startsWith('level:'));
      const okNow = t.length > 0 && (!onlyLevel || lvls.length === 0 || Math.min(...lvls) <= rec.level);
      if (moveTab !== 'all' && !okNow) continue;
      const rights: string[] = [];
      if (lvls.length) rights.push(`Lv.${Math.min(...lvls)}`);
      if (t.includes('egg')) rights.push('蛋');
      if (t.includes('tm')) rights.push('技能机');
      if (t.includes('tutor')) rights.push('教学');
      const right = rights.length ? rights.join(' · ') : undefined;
      const shown = okNow ? b : { badge: t.length ? `需Lv.${Math.min(...lvls)}` : '非法', kind: 'illegal' };
      pushMove(id, shown.badge, shown.kind, right);
      if (!okNow) out[out.length - 1].disabled = true;
    }
    return out;
  });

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
    gs.setNickname(slot, val);
    gs.toast('ok', `昵称已改为「${val}」`);
  }
  function onSelectSpecies(id: number) {
    gs.setSpecies(slot, id);
    gs.toast('ok', `已把第 ${slot + 1} 位改为 ${getSpecies(id)?.zh ?? id}`);
  }
  function onSelectItem(id: number) {
    gs.setHeldItem(slot, id);
  }
  function onSelectMove(id: number) {
    gs.setMove(slot, movePicker.index, id);
    const chk = id ? checkMoveFor(rec!.species, rec!.level, id, rec!.form) : null;
    if (chk && !chk.ok) gs.toast('warn', chk.reasonsZh[0]);
  }
  function applyStatResetExp() {
    if (!rec) return;
    gs.editParty(slot, (r) => {
      r.exp = expForLevel(r.level);
    });
    gs.recalcParty(slot);
    gs.toast('ok', `已按 Lv.${rec.level} 估算重置经验为 ${expForLevel(rec.level)}`);
  }
  const typeColor = (t: string) => TYPE_COLORS[t] || '#888';
  const typeEn = (t: string) => TYPE_EN[t] || t;
</script>

<div class="party-layout">
  <!-- 队伍列表 -->
  <aside class="roster">
    <div class="roster-head">
      <div>
        <div class="roster-title">{zh('同行队伍', 'Party')}</div>
        <div class="muted roster-sub">{zh('最多 6 只 · 点击切换', 'Up to 6 · tap to switch')}</div>
      </div>
      <span class="pill pill-volt mono">{gs.party.filter((p) => p.species > 0).length}/6</span>
    </div>
    <div class="roster-list">
      {#each gs.party as p, i (i)}
        {@const psp = getSpecies(p.species)}
        {@const pinfo = gs.partySlotInfo(i)}
        {@const pn = getNature(pinfo?.nature ?? 0)}
        <button class="mon-item" class:active={i === slot} onclick={() => (gs.partySlot = i)}>
          <span class="slot-no mono">{i + 1}</span>
          <span class="mon-avatar" style="--c:{psp ? typeColor(psp.types[0]) : '#555'}">
            {#if psp}{psp.zh.slice(0, 1)}{:else}·{/if}
          </span>
          <span class="mon-main">
            <span class="mon-name">
              {#if psp}
                {lang === 'en' ? psp.en : (pinfo?.rec.nickname || psp.zh)}
                {#if lang !== 'en' && pinfo?.rec.nickname && pinfo.rec.nickname !== psp.zh}<span class="en-inline">{psp.zh}</span>{/if}
                {#if pinfo?.shiny}<span class="star" title="闪光">★</span>{/if}
              {:else}
                <span class="muted">{zh('空槽位', 'Empty slot')}</span>
              {/if}
            </span>
            <span class="mon-sub">
              {#if psp}
                Lv.<span class="mono">{p.level}</span>
                <span class="dot">·</span>
                <span class="nature-txt">{lang === 'en' ? pn?.en : pn?.zh}</span>
                {#if lang === 'both' && pn}<span class="en-mini">{pn.en}</span>{/if}
              {:else}
                {zh('未使用', 'Unused')}
              {/if}
            </span>
            {#if psp}
              <span class="hpbar"><i style="width:{Math.round(((pinfo?.rec.stats[1] ?? 1) / Math.max(1, pinfo?.rec.stats[0] ?? 1)) * 100)}%; background:{(((pinfo?.rec.stats[1] ?? 1) / Math.max(1, pinfo?.rec.stats[0] ?? 1)) > 0.5 ? '#6fdc6a' : '#ffb347')}"></i></span>
            {/if}
          </span>
          {#if pinfo?.issues.some((x) => x.level === 'error')}
            <span class="err-dot" title="存在不合法项">!</span>
          {/if}
        </button>
      {/each}
    </div>
  </aside>

  <!-- 编辑区 -->
  {#if rec && sp}
    <section class="editor">
      <!-- 头部 -->
      <div class="card mon-head">
        <div class="mon-head-top">
          <div class="mon-title">
            <div class="mon-title-row">
              <h2>{lang === 'en' ? sp.en : sp.zh}{#if lang === 'both'}<span class="en-h">{sp.en}</span>{/if}</h2>
              <span class="mono muted">#{String(sp.id).padStart(4, '0')}</span>
              {#if rec.form > 0 && formInfo}<span class="pill pill-cyan">{lang === 'en' ? formInfo.en : formInfo.zh}</span>{/if}
              {#if info?.shiny}<span class="pill pill-volt">★ {zh('闪光', 'Shiny')}</span>{/if}
            </div>
            <div class="types-row">
              {#each eff?.types ?? sp.types as t}
                <span class="type-badge" style="--c:{typeColor(t)}"><b>{lang === 'en' ? typeEn(t) : t}</b>{#if lang === 'both'}<em>{typeEn(t)}</em>{/if}</span>
              {/each}
              <span class="pill pill-muted">{sp.category}</span>
            </div>
          </div>
          <div class="head-actions">
            <button class="btn btn-cyan btn-sm" onclick={() => (speciesPicker = true)}>{zh('更换种族', 'Change species')}</button>
            <button class="btn btn-sm" class:btn-primary={info?.shiny} onclick={() => gs.setShiny(slot, !info?.shiny)}>
              ★ {zh('闪光', 'Shiny')}
            </button>
          </div>
        </div>

        <div class="compact-tabs">
          <button class:active={compactTab === 'basic'} onclick={() => (compactTab = 'basic')}>{zh('基础', 'Basics')}</button>
          <button class:active={compactTab === 'stats'} onclick={() => (compactTab = 'stats')}>{zh('能力 · IV/EV', 'Stats · IV/EV')}</button>
          <button class:active={compactTab === 'moves'} onclick={() => (compactTab = 'moves')}>{zh('招式', 'Moves')}</button>
        </div>

        <div class="head-grid" class:mobile-hide={compactTab !== 'basic'}>
          <div class="head-cells">
            <div class="cell">
              <span class="field-label">{zh('中文昵称', 'Nickname')} <span class="muted small">≤{NICKNAME_MAX_GLYPHS} 字</span></span>
              <div class="exp-row">
                <input class="input" type="text" value={rec.nickname} maxlength={NICKNAME_MAX_GLYPHS} placeholder={zh('输入中文昵称…', 'Chinese nickname…')} onchange={applyNickname} />
                <button class="btn btn-sm" onclick={() => gs.resetNickname(slot)} title={zh('恢复为默认种族名', 'Reset to species name')}>{zh('默认名', 'Default')}</button>
              </div>
            </div>
            <label class="cell">
              <span class="field-label">{zh('等级', 'Level')}</span>
              <div class="stepper">
                <button class="step-btn" onclick={() => gs.setLevel(slot, rec.level - 1)} aria-label="减一级">−</button>
                <input class="input num" type="number" min="1" max="100" value={rec.level} onchange={(e) => gs.setLevel(slot, num(e))} />
                <button class="step-btn" onclick={() => gs.setLevel(slot, rec.level + 1)} aria-label="加一级">+</button>
              </div>
            </label>
            <label class="cell">
              <span class="field-label">
                {zh('性格', 'Nature')}
                {#if nature}<span class="pill pill-volt tiny">{lang === 'en' ? nature.en : nature.zh}</span>{/if}
              </span>
              <select class="input" value={natureId} onchange={(e) => gs.setNature(slot, Number((e.currentTarget as HTMLSelectElement).value))}>
                {#each natures as n (n.id)}
                  <option value={n.id}>{n.zh} · {n.en}{n.up && n.down ? ` (${STAT_LABELS[n.up as StatKey].short}+ / ${STAT_LABELS[n.down as StatKey].short}−)` : ' (—)'}</option>
                {/each}
              </select>
            </label>
            <label class="cell">
              <span class="field-label">{zh('持有物', 'Held item')}</span>
              <button class="input picker-btn" onclick={() => (itemPicker = true)}>
                <span class="pick-name">{rec.heldItem ? (lang === 'en' ? getItem(rec.heldItem)?.en ?? `#${rec.heldItem}` : getItem(rec.heldItem)?.zh ?? `道具 #${rec.heldItem}`) : zh('无', 'None')}</span>
                {#if rec.heldItem && lang !== 'en'}<span class="en-mini">{getItem(rec.heldItem)?.en ?? ''}</span>{/if}
                <span class="caret">▾</span>
              </button>
            </label>
            <label class="cell">
              <span class="field-label">{zh('亲密度', 'Friendship')} <span class="mono muted">{rec.friendship}</span></span>
              <input class="range" type="range" min="0" max="255" value={rec.friendship} oninput={(e) => gs.setFriend(slot, num(e))} />
            </label>
            <label class="cell">
              <span class="field-label">{zh('经验值', 'Experience')} <span class="mono muted">{rec.exp}</span></span>
              <div class="exp-row">
                <input class="input num" type="number" min="0" max="16777215" value={rec.exp} onchange={(e) => gs.editParty(slot, (r) => (r.exp = Math.max(0, Math.min(0xffffff, num(e)))))} />
                <button class="btn btn-sm" title="按等级 n³ 估算" onclick={applyStatResetExp}>{zh('估算', 'Est.')}</button>
              </div>
            </label>
            {#if speciesForms.length}
              <label class="cell">
                <span class="field-label">{zh('形态', 'Form')}</span>
                <select class="input" value={rec.form} onchange={(e) => gs.setForm(slot, Number((e.currentTarget as HTMLSelectElement).value))}>
                  <option value={0}>{sp.zh}（{zh('默认形态', 'Base form')}）</option>
                  {#each speciesForms as f (f.form)}
                    <option value={f.form}>{f.zh} · {f.en}</option>
                  {/each}
                </select>
              </label>
            {/if}
            <div class="cell">
              <span class="field-label">{zh('特性', 'Ability')} <span class="muted small">{zh('点击切换特性槽', 'Tap a slot')}</span></span>
              <div class="ability-list">
                {#each abilitySlots as a, ai (ai)}
                  <button class="btn btn-sm" class:btn-primary={(info?.abilitySlot ?? 0) === ai} onclick={() => gs.setAbilitySlot(slot, ai)} title={ai === 2 ? zh('隐藏特性', 'Hidden ability') : `${zh('特性', 'Ability')} ${ai + 1}`}>
                    {ai === 2 ? '隐藏' : `特性${ai + 1}`}：{a}
                  </button>
                {/each}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 能力值 + IV/EV -->
      <div class="two-col" class:mobile-hide={compactTab !== 'stats'}>
        <div class="card stat-card">
          <div class="section-title">
            <span>{zh('能力值与个体 / 努力值', 'Stats · IV / EV')}</span>
            <span class="pill" class:pill-red={evTotal > 510} class:pill-green={evTotal <= 510}>
              EV <span class="mono">{evTotal}</span>/510
            </span>
          </div>
          <div class="stat-quick">
            <button class="btn btn-primary btn-sm" onclick={() => gs.quickIvs(slot, '6v')}>6V</button>
            <button class="btn btn-cyan btn-sm" onclick={() => gs.quickIvs(slot, '5v0atk')}>5V + 0 攻击</button>
            <button class="btn btn-sm" onclick={() => gs.setEvs(slot, [0, 252, 0, 252, 0, 0])}>252 速 / 252 攻</button>
            <button class="btn btn-sm" onclick={() => gs.setEvs(slot, [0, 0, 0, 252, 252, 0])}>252 速 / 252 特攻</button>
            <button class="btn btn-sm" onclick={() => gs.setEvs(slot, [0, 0, 0, 0, 0, 0])}>{zh('清空努力值', 'Clear EVs')}</button>
          </div>
          <div class="stat-table">
            <div class="stat-row stat-head-row">
              <span class="s-name">{zh('能力', 'Stat')}</span>
              <span class="s-cur">{zh('当前', 'Now')}</span>
              <span class="s-iv">{zh('个体 IV', 'IV 0–31')}</span>
              <span class="s-ev">{zh('努力 EV', 'EV 0–252')}</span>
            </div>
            {#each STAT_KEYS as key, i (key)}
              {@const cval = calc ? (calc as unknown as Record<string, number>)[key] : 0}
              <div class="stat-row">
                <span class="s-name">
                  <b>{STAT_LABELS[key].zh}</b>
                  {#if lang === 'both'}<span class="en-mini">{STAT_LABELS[key].en}</span>{/if}
                  {#if nature?.up === key}<span class="arrow up">▲</span>{:else if nature?.down === key}<span class="arrow down">▼</span>{/if}
                </span>
                <span class="s-cur mono">
                  {#if key === 'hp'}
                    {rec.stats[1]}<span class="muted">/{rec.stats[0]}</span>
                  {:else if key === 'atk'}
                    {rec.stats[2]}
                  {:else if key === 'def'}
                    {rec.stats[3]}
                  {:else if key === 'spe'}
                    {rec.stats[4]}
                  {:else if key === 'spa'}
                    {rec.stats[5]}
                  {:else}
                    <span class="muted" title="游戏内即时计算，不存档">{cval}</span>
                  {/if}
                </span>
                <span class="s-iv">
                  <input class="range" type="range" min="0" max="31" value={rec.ivs[i]} oninput={(e) => { const v = rec.ivs.slice(); v[i] = num(e); gs.setIvs(slot, v); }} />
                  <input class="input num mini-num" type="number" min="0" max="31" value={rec.ivs[i]} onchange={(e) => { const v = rec.ivs.slice(); v[i] = Math.max(0, Math.min(31, num(e))); gs.setIvs(slot, v); }} />
                </span>
                <span class="s-ev">
                  <input class="range" type="range" min="0" max="252" step="4" value={rec.evs[i]} oninput={(e) => { const v = rec.evs.slice(); v[i] = num(e); gs.setEvs(slot, v); }} />
                  <input class="input num mini-num" type="number" min="0" max="252" step="4" value={rec.evs[i]} onchange={(e) => { const v = rec.evs.slice(); v[i] = Math.max(0, Math.min(252, num(e))); gs.setEvs(slot, v); }} />
                </span>
              </div>
            {/each}
          </div>
          <p class="hint">
            {zh('修改等级、性格、种族或 IV/EV 后会自动按标准公式重算能力值（HP 保留已损失比例）。特防由游戏即时计算。', 'Stats are recalculated automatically from level, nature, species, IVs and EVs. Sp. Def is computed in-game and not stored.')}
          </p>
        </div>

        <div class="card info-card">
          <div class="section-title"><span>{zh('档案', 'Profile')}</span></div>
          <div class="kv"><span>ID No.</span><b class="mono">{String(rec.tid).padStart(5, '0')}</b></div>
          <div class="kv"><span>{zh('遇见等级', 'Met level')}</span><b class="mono">Lv.{rec.metLevel}</b></div>
          <div class="kv"><span>{zh('经验值', 'EXP')}</span><b class="mono">{rec.exp}</b></div>
          <div class="kv"><span>{zh('升级估算', 'Est. Lv')}</span><b class="mono">{rec.level} → {expForLevel(rec.level)} exp</b></div>
          <hr class="hr" />
          <div class="section-title" style="margin-bottom:8px"><span>{zh('本槽检查', 'Slot checks')}</span></div>
          {#if issues.length === 0}
            <div class="ok-box">✓ {zh('未发现问题', 'No issues found')}</div>
          {:else}
            <ul class="issue-list">
              {#each issues as it}
                <li class:err={it.level === 'error'} class:warn={it.level === 'warn'}>
                  <span>{it.level === 'error' ? '✕' : '!'}</span>
                  <span>{lang === 'en' ? it.en : it.zh}{#if lang === 'both' && it.level === 'error'}<span class="en-mini">{it.en}</span>{/if}</span>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      </div>

      <!-- 招式 -->
      <div class="card moves-card" class:mobile-hide={compactTab !== 'moves'}>
        <div class="section-title">
          <span>{zh('招式（4 格）', 'Moves (4 slots)')}</span>
          <span class="muted small">{zh('点击招式可浏览该宝可梦的 ROM 真实学习表', 'Tap a slot to browse the ROM learnset')}</span>
        </div>
        <div class="move-grid">
          {#each [0, 1, 2, 3] as mi (mi)}
            {@const mid = rec.moves[mi]}
            {@const m = getMove(mid)}
            {@const chk = moveChecks[mi]}
            <button class="move-slot" class:illegal={mid > 0 && chk && !chk.ok} class:empty={!mid} onclick={() => { movePicker = { open: true, index: mi }; moveTab = 'legal'; }}>
              <span class="mv-idx mono">{mi + 1}</span>
              <span class="mv-body">
                {#if m}
                  <span class="mv-name">
                    {lang === 'en' ? m.en : m.zh}
                    {#if lang === 'both'}<span class="en-mini">{m.en}</span>{/if}
                  </span>
                  <span class="mv-tags">
                    <span class="type-badge sm" style="--c:{typeColor(m.type)}"><b>{lang === 'en' ? typeEn(m.type) : m.type}</b></span>
                    <span class="pill pill-muted">{m.cat === '物理' ? zh('物理', 'Physical') : m.cat === '特殊' ? zh('特殊', 'Special') : zh('变化', 'Status')}</span>
                    {#if m.power != null}<span class="pill pill-muted">威力 {m.power}</span>{/if}
                    {#if chk?.ok}
                      {#each chk.sources.slice(0, 2) as s}
                        <span class="pill" class:pill-cyan={s.kind === 'level'} class:pill-volt={s.kind === 'egg'} class:pill-pink={s.kind === 'tm'} class:pill-green={s.kind === 'tutor'}>
                          {s.kind === 'level' ? `升级 Lv.${s.level}` : s.kind === 'egg' ? '蛋招式' : s.kind === 'tm' ? `技能机${s.tmH != null ? ' ' + tmLabel(getTm(s.tmH)!) : ''}` : '教学'}
                        </span>
                      {/each}
                    {:else if mid > 0}
                      <span class="pill pill-volt">! {zh('参考表外 · 原招式', 'Not in ref. learnset')}</span>
                    {/if}
                  </span>
                {:else}
                  <span class="mv-name muted">{zh('空招式格 · 点击添加', 'Empty · tap to add')}</span>
                {/if}
              </span>
              {#if m}
                <span class="mv-pp" onclick={(e) => e.stopPropagation()} role="presentation">
                  <span class="muted small">PP</span>
                  <input class="input num pp-input" type="number" min="0" max="99" value={rec.pp[mi]} onchange={(e) => gs.setPp(slot, mi, num(e))} onclick={(e) => e.stopPropagation()} />
                  <span class="muted small">/ {m.pp}</span>
                </span>
              {/if}
            </button>
          {/each}
        </div>
        {#if issues.some((x) => x.field === 'move')}
          <ul class="issue-list" style="margin-top:10px">
            {#each issues.filter((x) => x.field === 'move') as it}
              <li class:err={it.level === 'error'} class:warn={it.level === 'warn'}>
                <span>{it.level === 'error' ? '✕' : '!'}</span>
                <span>{lang === 'en' ? it.en : it.zh}</span>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    </section>
  {:else}
    <section class="card editor empty-editor">
      <div class="empty-big">{zh('这个槽位是空的', 'This slot is empty')}</div>
      <p class="muted">{zh('选择其他同行宝可梦进行编辑。', 'Pick another party Pokémon to edit.')}</p>
    </section>
  {/if}
</div>

<Picker open={speciesPicker} title={zh('选择宝可梦', 'Choose species')} subtitle={zh('中英文名或全国图鉴编号均可搜索', 'Search by Chinese, English or National Dex number')} items={speciesItems} selected={rec?.species ?? 0} onSelect={onSelectSpecies} onClose={() => (speciesPicker = false)} />
<Picker open={itemPicker} title={zh('选择持有物', 'Choose held item')} subtitle={zh('数据来自游戏道具表', 'From the game item table')} items={itemItems} selected={rec?.heldItem ?? 0} allowClear clearLabel={zh('无持有物', 'No item')} onSelect={onSelectItem} onClose={() => (itemPicker = false)} />
<Picker
  open={movePicker.open}
  title={zh(`第 ${movePicker.index + 1} 招 · 选择招式`, `Move slot ${movePicker.index + 1} · Choose move`)}
  subtitle={sp ? zh(`${sp.zh} 可学习的招式（按来源筛选）`, `Moves learnable by ${sp.en} (filter by source)`) : ''}
  items={moveItems}
  selected={rec?.moves[movePicker.index] ?? 0}
  allowClear
  clearLabel={zh('清空该招式', 'Clear this move')}
  extra={moveTabs}
  onSelect={onSelectMove}
  onClose={() => (movePicker.open = false)}
/>

{#snippet moveTabs()}
  {#each [['legal', '合法'], ['level', '升级'], ['egg', '蛋招式'], ['tm', '技能机'], ['all', '全部']] as [k, label] (k)}
    <button class:active={moveTab === k} onclick={() => (moveTab = k as typeof moveTab)}>{k === 'legal' ? zh('合法（升级/蛋/技能机）', 'Legal (level/egg/TM)') : k === 'level' ? zh('升级招式（含等级）', 'Level-up moves') : k === 'egg' ? zh('蛋招式（参考）', 'Egg moves (ref.)') : k === 'tm' ? zh('技能机（ROM 兼容）', 'TMs (ROM compat)') : zh('全部招式（含表外）', 'All moves (incl. illegal)')}</button>
  {/each}
{/snippet}

<style>
  .party-layout {
    display: grid;
    grid-template-columns: 300px minmax(0, 1fr);
    gap: 18px;
    align-items: start;
  }
  .roster {
    position: sticky;
    top: 86px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    max-width: 100%;
  }
  .roster-list {
    max-width: 100%;
  }
  .roster-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 4px;
  }
  .roster-title {
    font-size: 17px;
    font-weight: 800;
  }
  .roster-sub {
    font-size: 12px;
  }
  .roster-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .mon-item {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    text-align: left;
    padding: 10px 12px 10px 8px;
    background: linear-gradient(180deg, rgba(36, 31, 61, 0.9), rgba(28, 24, 48, 0.95));
    border: 1px solid var(--line);
    border-radius: 15px;
    transition:
      border-color 0.12s ease,
      transform 0.12s ease,
      background 0.12s ease;
  }
  .mon-item:hover {
    border-color: var(--line-strong);
    transform: translateY(-1px);
  }
  .mon-item.active {
    border-color: var(--volt);
    background: linear-gradient(180deg, rgba(255, 210, 63, 0.13), rgba(36, 31, 61, 0.95));
    box-shadow: 0 0 0 3px rgba(255, 210, 63, 0.1);
  }
  .slot-no {
    width: 18px;
    text-align: center;
    font-size: 12px;
    color: var(--muted);
    flex: none;
  }
  .mon-avatar {
    width: 42px;
    height: 42px;
    flex: none;
    border-radius: 12px;
    display: grid;
    place-items: center;
    font-weight: 800;
    font-size: 18px;
    color: #fff;
    background: color-mix(in srgb, var(--c) 55%, #1b1730);
    border: 1px solid color-mix(in srgb, var(--c) 70%, #fff 10%);
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
  }
  .mon-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .mon-name {
    font-weight: 750;
    font-size: 15px;
    display: flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .star {
    color: var(--volt);
    font-size: 13px;
  }
  .mon-sub {
    font-size: 12.5px;
    color: var(--text-2);
    display: flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
    overflow: hidden;
  }
  .dot {
    color: var(--muted);
  }
  .en-mini {
    font-size: 11.5px;
    color: var(--muted);
    font-weight: 500;
    margin-left: 4px;
  }
  .nature-txt {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .hpbar {
    height: 4px;
    border-radius: 99px;
    background: rgba(255, 255, 255, 0.09);
    overflow: hidden;
    margin-top: 3px;
    display: block;
  }
  .hpbar i {
    display: block;
    height: 100%;
    border-radius: 99px;
  }
  .err-dot {
    flex: none;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: rgba(255, 107, 107, 0.2);
    color: #ff9b9b;
    font-size: 12px;
    font-weight: 800;
  }

  .editor {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-width: 0;
  }
  .empty-editor {
    padding: 60px 20px;
    text-align: center;
  }
  .empty-big {
    font-size: 18px;
    font-weight: 800;
  }
  .mon-head {
    padding: 18px 18px 16px;
  }
  .mon-head-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 14px;
  }
  .mon-title-row {
    display: flex;
    align-items: center;
    gap: 9px;
    flex-wrap: wrap;
  }
  .mon-title h2 {
    margin: 0;
    font-size: clamp(22px, 2.4vw, 28px);
    font-weight: 850;
    letter-spacing: 0.01em;
    line-height: 1.2;
  }
  .en-h {
    margin-left: 10px;
    font-size: 0.52em;
    color: var(--muted);
    font-weight: 600;
    letter-spacing: 0.02em;
  }
  .types-row {
    display: flex;
    gap: 6px;
    align-items: center;
    flex-wrap: wrap;
    margin-top: 8px;
  }
  .type-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 9px;
    border-radius: 7px;
    font-size: 12.5px;
    background: color-mix(in srgb, var(--c) 78%, #000 20%);
    color: #fff;
    border: 1px solid color-mix(in srgb, var(--c) 60%, #fff 25%);
    line-height: 1.5;
  }
  .type-badge b {
    font-weight: 700;
  }
  .type-badge em {
    font-style: normal;
    font-size: 10.5px;
    opacity: 0.82;
    font-weight: 600;
  }
  .type-badge.sm {
    font-size: 11px;
    padding: 1px 7px;
  }
  .head-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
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
  .head-cells {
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
  }
  .stepper {
    display: flex;
    gap: 5px;
  }
  .stepper .input {
    text-align: center;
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
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
  }
  .range::-moz-range-track {
    height: 6px;
    border-radius: 99px;
    background: linear-gradient(90deg, var(--volt), var(--pink));
  }
  .range::-moz-range-thumb {
    width: 13px;
    height: 13px;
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
    gap: 5px;
    flex-wrap: wrap;
    padding-top: 4px;
  }
  .two-col {
    display: grid;
    grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
    gap: 16px;
    align-items: start;
  }
  .stat-card,
  .info-card,
  .moves-card {
    padding: 16px 18px;
  }
  .stat-quick {
    display: flex;
    gap: 7px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .stat-table {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .stat-row {
    display: grid;
    grid-template-columns: 104px 92px minmax(0, 1fr) minmax(0, 1fr);
    align-items: center;
    gap: 10px;
    padding: 6px 6px;
    border-radius: 10px;
  }
  .stat-row:not(.stat-head-row):hover {
    background: rgba(255, 255, 255, 0.035);
  }
  .stat-head-row {
    font-size: 11.5px;
    font-weight: 700;
    color: var(--muted);
    padding-bottom: 2px;
  }
  .s-name {
    font-size: 13.5px;
    font-weight: 650;
    white-space: nowrap;
  }
  .s-name b {
    font-weight: 750;
  }
  .s-cur {
    font-size: 15px;
    font-weight: 700;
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
  .arrow {
    font-size: 10px;
    margin-left: 3px;
  }
  .arrow.up {
    color: #ff8e8e;
  }
  .arrow.down {
    color: #7fb4ff;
  }
  .hint {
    font-size: 12px;
    color: var(--muted);
    margin: 10px 0 0;
    line-height: 1.6;
  }
  .kv {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 7px 0;
    border-bottom: 1px dashed rgba(255, 255, 255, 0.06);
    font-size: 13.5px;
    color: var(--text-2);
  }
  .kv b {
    color: var(--text);
  }
  .ok-box {
    background: rgba(124, 224, 122, 0.1);
    border: 1px solid rgba(124, 224, 122, 0.3);
    color: #b4f2b2;
    padding: 10px 12px;
    border-radius: 11px;
    font-weight: 650;
    font-size: 13.5px;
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
    align-items: flex-start;
    padding: 7px 9px;
    border-radius: 9px;
    line-height: 1.45;
  }
  .issue-list li.err {
    background: rgba(255, 107, 107, 0.1);
    color: #ffb3b3;
    border: 1px solid rgba(255, 107, 107, 0.25);
  }
  .issue-list li.warn {
    background: rgba(255, 210, 63, 0.08);
    color: #ffe3a1;
    border: 1px solid rgba(255, 210, 63, 0.22);
  }
  .small {
    font-size: 12px;
  }
  .tiny {
    font-size: 11px;
    padding: 1px 7px;
  }
  .moves-card .section-title .muted {
    font-weight: 500;
    font-size: 12.5px;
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
    transition:
      border-color 0.12s ease,
      background 0.12s ease;
    min-width: 0;
  }
  .move-slot:hover {
    border-color: var(--volt);
    background: #18142c;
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
  .mv-pp {
    flex: none;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .pp-input {
    width: 46px;
    height: 32px;
    padding: 0 4px;
    text-align: center;
    font-size: 13px;
  }
  .move-tabs-bar {
    display: none;
  }

  /* ---------- 响应式 ---------- */
  @media (max-width: 1240px) {
    .party-layout {
      grid-template-columns: 260px minmax(0, 1fr);
    }
    .two-col {
      grid-template-columns: 1fr;
    }
  }
  @media (max-width: 980px) {
    .party-layout {
      grid-template-columns: 1fr;
    }
    .roster {
      position: static;
    }
    .roster-list {
      flex-direction: row;
      overflow-x: auto;
      padding-bottom: 4px;
      scroll-snap-type: x mandatory;
    }
    .mon-item {
      min-width: 208px;
      scroll-snap-align: start;
    }
    .roster-list::-webkit-scrollbar {
      height: 5px;
    }
    .head-cells {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @media (max-width: 720px) {
    .compact-tabs {
      display: flex;
    }
    .mobile-hide {
      display: none !important;
    }
    .head-cells {
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .stat-row {
      grid-template-columns: 76px 62px minmax(0, 1fr) minmax(0, 1fr);
      gap: 6px;
      padding: 6px 2px;
    }
    .s-name {
      font-size: 12.5px;
    }
    .s-cur {
      font-size: 13.5px;
    }
    .mini-num {
      width: 46px;
      height: 30px;
      font-size: 12px;
    }
    .stat-head-row {
      font-size: 10.5px;
    }
    .move-grid {
      grid-template-columns: 1fr;
    }
    .mon-head {
      padding: 14px;
    }
    .stat-card,
    .info-card,
    .moves-card {
      padding: 14px;
    }
  }
  @media (max-width: 420px) {
    .head-cells {
      grid-template-columns: 1fr;
    }
    .stat-row {
      grid-template-columns: 70px 58px minmax(0, 1fr) minmax(0, 1fr);
    }
  }
</style>
