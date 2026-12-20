<script lang="ts">
  import { gameState, type EditorState } from '../lib/state.svelte';
  import { getSpecies, getMove, getNature, speciesName } from '../lib/data';
  import { validateMon, type MonIssue, STAT_KEYS, STAT_LABELS } from '../lib/legality';

  const gs: EditorState = gameState;
  const lang = $derived(gs.lang);
  const zh = (z: string, e: string) => (lang === 'zh' ? z : lang === 'en' ? e : z);

  const partyIssues = $derived.by(() => {
    const out: Array<MonIssue & { where: string; species: number; shiny: boolean }> = [];
    for (let i = 0; i < 6; i++) {
      const rec = gs.party[i];
      if (!rec.species) continue;
      for (const it of validateMon(rec, i)) out.push({ ...it, where: zh(`队伍 ${i + 1}`, `Party ${i + 1}`), species: rec.species, shiny: gs.partySlotInfo(i)?.shiny ?? false });
    }
    return out;
  });
  const boxIssues = $derived.by(() => {
    const out: Array<MonIssue & { where: string; species: number; shiny: boolean; box: number; slot: number }> = [];
    for (const b of gs.boxes) {
      if (!b.present) continue;
      for (const it of validateMon(b.rec, b.slot)) out.push({ ...it, where: zh(`盒子 ${b.box + 1} · 第 ${b.slot + 1} 位`, `Box ${b.box + 1} · Slot ${b.slot + 1}`), species: b.rec.species, shiny: b.shiny, box: b.box, slot: b.slot });
    }
    return out;
  });
  const all = $derived([...partyIssues, ...boxIssues]);
  const errors = $derived(all.filter((x) => x.level === 'error'));
  const warns = $derived(all.filter((x) => x.level === 'warn'));

  function fixAllEvs() {
    for (let i = 0; i < 6; i++) {
      const rec = gs.party[i];
      if (!rec.species) continue;
      const cur = gs.partySlotInfo(i)?.rec;
      if (!cur) continue;
      const evs = cur.evs.slice();
      let sum = 0;
      for (let k = 0; k < 6; k++) {
        evs[k] = Math.min(252, evs[k]);
        sum += evs[k];
      }
      if (sum > 510) {
        const scale = 510 / sum;
        for (let k = 0; k < 6; k++) evs[k] = Math.floor((evs[k] * scale) / 4) * 4;
      }
      if (evs.some((v, idx) => v !== cur.evs[idx])) {
        gs.setEvs(i, evs);
        gs.recalcParty(i);
      }
    }
    for (const b of gs.boxes) {
      if (!b.present) continue;
      const evs = b.rec.evs.slice();
      let sum = 0;
      for (let k = 0; k < 6; k++) {
        evs[k] = Math.min(252, evs[k]);
        sum += evs[k];
      }
      if (sum > 510) {
        const scale = 510 / sum;
        for (let k = 0; k < 6; k++) evs[k] = Math.floor((evs[k] * scale) / 4) * 4;
      }
      if (evs.some((v, idx) => v !== b.rec.evs[idx])) gs.setBoxEvs(b.box, b.slot, evs);
    }
    gs.toast('ok', zh('已规范化全部努力值（单项 ≤252、总和 ≤510）', 'EVs normalized (≤252 each, ≤510 total)'));
  }
  function fixAllPp() {
    for (let i = 0; i < 6; i++) {
      const cur = gs.partySlotInfo(i)?.rec;
      if (!cur) continue;
      for (let k = 0; k < 4; k++) {
        if (!cur.moves[k]) continue;
        const m = getMove(cur.moves[k]);
        if (m && (cur.pp[k] > Math.floor(m.pp * 1.6) || cur.pp[k] === 0)) gs.setPp(i, k, m.pp);
      }
    }
    for (const b of gs.boxes) {
      if (!b.present) continue;
      const cur = b.rec;
      for (let k = 0; k < 4; k++) {
        if (!cur.moves[k]) continue;
        const m = getMove(cur.moves[k]);
        if (m && (cur.pp[k] > Math.floor(m.pp * 1.6) || cur.pp[k] === 0)) gs.editBox(b.box, b.slot, (r) => (r.pp[k] = m.pp));
      }
    }
    gs.toast('ok', zh('已将异常的 PP 修正为基础 PP', 'Abnormal PP reset to base PP'));
  }
  function jump(it: MonIssue & { where: string }) {
    const s = String(it.where);
    const m = s.match(/(\d+)/);
    if (s.startsWith('队伍') || s.startsWith('Party')) {
      gs.page = 'party';
      gs.partySlot = (Number(m?.[1]) || 1) - 1;
    } else if (s.startsWith('盒子') || s.startsWith('Box')) {
      gs.page = 'boxes';
    }
  }
</script>

<div class="checks-layout">
  <div class="card checks-head">
    <div class="ch-left">
      <div class="shield" class:bad={errors.length > 0} class:warn={errors.length === 0 && warns.length > 0}>
        {errors.length === 0 && warns.length === 0 ? '✓' : errors.length > 0 ? '✕' : '!'}
      </div>
      <div>
        <h2>{errors.length === 0 && warns.length === 0 ? zh('全部通过', 'All clear') : errors.length === 0 ? zh('没有错误，但有提示', 'No errors, some warnings') : zh(`发现 ${errors.length} 个合法性问题`, `${errors.length} legality issue${errors.length > 1 ? 's' : ''}`)}</h2>
        <p class="muted">{zh('按游戏内规则检查：个体/努力值范围与总和、等级、性格、招式来源与 PP、持有物。', 'Checks in-game rules: IV/EV ranges & totals, level, nature, move sources & PP, held items.')}</p>
      </div>
    </div>
    <div class="ch-actions">
      <button class="btn btn-cyan btn-sm" onclick={fixAllEvs}>{zh('规范化努力值', 'Normalize EVs')}</button>
      <button class="btn btn-sm" onclick={fixAllPp}>{zh('修正异常 PP', 'Fix PP')}</button>
    </div>
  </div>

  <div class="stat-strip">
    <div class="strip-card"><span class="strip-n mono">{gs.party.filter((p) => p.species).length}</span><span class="strip-l">{zh('同行宝可梦', 'Party')}</span></div>
    <div class="strip-card"><span class="strip-n mono">{gs.boxes.filter((b) => b.present).length}</span><span class="strip-l">{zh('盒中宝可梦', 'In boxes')}</span></div>
    <div class="strip-card bad"><span class="strip-n mono">{errors.length}</span><span class="strip-l">{zh('错误', 'Errors')}</span></div>
    <div class="strip-card warn"><span class="strip-n mono">{warns.length}</span><span class="strip-l">{zh('提示', 'Warnings')}</span></div>
  </div>

  {#if all.length === 0}
    <div class="card empty-ok">
      <div class="big-check">✓</div>
      <h3>{zh('所有宝可梦都符合游戏规则', 'Every Pokémon passes the checks')}</h3>
      <p class="muted">{zh('包括招式来源（升级等级 / 蛋 / TM/HM / 教学）、努力值总和与单项上限、PP 与持有物。', 'Move sources (level-up level / egg / TM/HM / tutor), EV limits, PP and held items all look good.')}</p>
    </div>
  {:else}
    <div class="card issue-card">
      <div class="section-title"><span>{zh('问题列表', 'Issues')}</span><span class="muted small">{all.length} 项</span></div>
      <div class="issue-rows">
        {#each all as it (it.where + it.field + it.zh)}
          {@const sp = getSpecies(it.species)}
          <button class="irow" class:err={it.level === 'error'} class:warn={it.level === 'warn'} onclick={() => jump(it)}>
            <span class="iico">{it.level === 'error' ? '✕' : '!'}</span>
            <span class="imain">
              <span class="iw"><b>{it.where}</b> · {lang === 'en' ? sp?.en : sp?.zh ?? '?'} <span class="muted">#{String(it.species).padStart(4, '0')}</span></span>
              <span class="imsg">{lang === 'en' ? it.en : it.zh}{#if lang === 'both' && it.level === 'error'}<span class="en-mini">{it.en}</span>{/if}</span>
            </span>
            <span class="ijump">{zh('前往', 'Open')} →</span>
          </button>
        {/each}
      </div>
    </div>
  {/if}

  <div class="card note">
    <div class="section-title"><span>{zh('检查范围说明', 'What is checked')}</span></div>
    <div class="note-grid">
      <div><b>IV / EV</b><p>{zh('个体值 0–31；努力值单项 0–252 且总和 ≤510。', 'IV 0–31; EV ≤252 per stat and ≤510 total.')}</p></div>
      <div><b>{zh('等级与经验', 'Level & EXP')}</b><p>{zh('等级 1–100；经验值 24 位字段可编辑，不会因版本差异误报。', 'Level 1–100; EXP is a 24-bit field and freely editable.')}</p></div>
      <div><b>{zh('招式来源', 'Move sources')}</b><p>{zh('升级招式会校验是否达到学习等级；蛋 / TM/HM / 教学招式不设等级下限。', 'Level-up moves must be learned at or below the current level; egg/TM/tutor moves have no level gate.')}</p></div>
      <div><b>{zh('PP 与持有物', 'PP & items')}</b><p>{zh('PP 不超过基础 PP 的 160%，持有物需在道具表中。', 'PP must not exceed 160% of base PP; held items must exist in the item table.')}</p></div>
    </div>
  </div>
</div>

<style>
  .checks-layout {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .checks-head {
    padding: 18px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
  }
  .ch-left {
    display: flex;
    gap: 14px;
    align-items: center;
    min-width: 0;
  }
  .shield {
    width: 56px;
    height: 56px;
    flex: none;
    border-radius: 17px;
    display: grid;
    place-items: center;
    font-size: 26px;
    font-weight: 850;
    background: rgba(124, 224, 122, 0.14);
    color: #9ef09c;
    border: 1px solid rgba(124, 224, 122, 0.4);
  }
  .shield.bad {
    background: rgba(255, 107, 107, 0.14);
    color: #ff9b9b;
    border-color: rgba(255, 107, 107, 0.45);
  }
  .shield.warn {
    background: rgba(255, 210, 63, 0.14);
    color: var(--volt);
    border-color: rgba(255, 210, 63, 0.4);
  }
  .checks-head h2 {
    margin: 0 0 2px;
    font-size: 21px;
    font-weight: 850;
  }
  .checks-head p {
    margin: 0;
    font-size: 12.5px;
    line-height: 1.55;
  }
  .ch-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .stat-strip {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
  }
  .strip-card {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 12px 14px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 14px;
  }
  .strip-n {
    font-size: 23px;
    font-weight: 800;
    color: var(--volt);
    line-height: 1.2;
  }
  .strip-card.bad .strip-n {
    color: #ff8f8f;
  }
  .strip-card.warn .strip-n {
    color: #ffd98a;
  }
  .strip-l {
    font-size: 12px;
    color: var(--muted);
  }
  .empty-ok {
    text-align: center;
    padding: 40px 20px;
  }
  .big-check {
    width: 68px;
    height: 68px;
    margin: 0 auto 12px;
    border-radius: 22px;
    display: grid;
    place-items: center;
    font-size: 32px;
    font-weight: 850;
    background: rgba(124, 224, 122, 0.14);
    color: #9ef09c;
    border: 1px solid rgba(124, 224, 122, 0.4);
  }
  .empty-ok h3 {
    margin: 0 0 6px;
    font-size: 19px;
    font-weight: 800;
  }
  .empty-ok p {
    max-width: 560px;
    margin: 0 auto;
    font-size: 13px;
    line-height: 1.65;
  }
  .issue-card {
    padding: 16px 18px;
  }
  .small {
    font-size: 12px;
    font-weight: 500;
  }
  .issue-rows {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .irow {
    display: flex;
    align-items: center;
    gap: 10px;
    text-align: left;
    padding: 10px 12px;
    border-radius: 12px;
    border: 1px solid transparent;
    transition:
      background 0.12s ease,
      border-color 0.12s ease;
  }
  .irow.err {
    background: rgba(255, 107, 107, 0.08);
    border-color: rgba(255, 107, 107, 0.22);
  }
  .irow.warn {
    background: rgba(255, 210, 63, 0.07);
    border-color: rgba(255, 210, 63, 0.2);
  }
  .irow:hover {
    border-color: var(--line-strong);
  }
  .iico {
    width: 26px;
    height: 26px;
    flex: none;
    border-radius: 8px;
    display: grid;
    place-items: center;
    font-size: 13px;
    font-weight: 800;
  }
  .irow.err .iico {
    background: rgba(255, 107, 107, 0.2);
    color: #ffadad;
  }
  .irow.warn .iico {
    background: rgba(255, 210, 63, 0.18);
    color: var(--volt);
  }
  .imain {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .iw {
    font-size: 13px;
    color: var(--text-2);
  }
  .iw b {
    color: var(--text);
  }
  .imsg {
    font-size: 13.5px;
    font-weight: 600;
  }
  .en-mini {
    margin-left: 8px;
    font-size: 11.5px;
    color: var(--muted);
    font-weight: 500;
  }
  .ijump {
    flex: none;
    font-size: 12px;
    color: var(--muted);
    white-space: nowrap;
  }
  .note {
    padding: 16px 18px;
  }
  .note-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .note-grid b {
    font-size: 13px;
    color: var(--text);
  }
  .note-grid p {
    margin: 3px 0 0;
    font-size: 12.5px;
    color: var(--muted);
    line-height: 1.6;
  }
  @media (max-width: 700px) {
    .stat-strip {
      grid-template-columns: repeat(2, 1fr);
    }
    .note-grid {
      grid-template-columns: 1fr;
    }
    .ijump {
      display: none;
    }
    .checks-head {
      padding: 14px;
    }
  }
</style>
