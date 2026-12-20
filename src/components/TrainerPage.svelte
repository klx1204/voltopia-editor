<script lang="ts">
  import { gameState, type EditorState } from '../lib/state.svelte';
  import { MONEY_MAX } from '../lib/save';

  const gs: EditorState = gameState;
  const lang = $derived(gs.lang);
  const zh = (z: string, e: string) => (lang === 'zh' ? z : lang === 'en' ? e : z);
  const money = $derived(gs.money);
  const partyCount = $derived(gs.party.filter((p) => p.species > 0).length);
  const bagCount = $derived(gs.bag.length);
  const boxCount = $derived(gs.boxes.filter((b) => b.present).length);

  let moneyText = $state('');
  $effect(() => {
    moneyText = String(money);
  });
  function applyMoney(v: number) {
    gs.setMoney(v);
    gs.toast('ok', `零花钱已设为 ¥${gs.money}`);
  }
  function onMoneyInput(e: Event) {
    const v = Math.max(0, Math.min(MONEY_MAX, Math.floor(Number((e.currentTarget as HTMLInputElement).value) || 0)));
    applyMoney(v);
  }
</script>

<div class="trainer-layout">
  <div class="card money-card">
    <div class="mc-glow"></div>
    <div class="mc-label">{zh('零花钱', 'Money')} <span class="en-mini">Pokédollars</span></div>
    <div class="mc-value">
      <span class="yen">¥</span>
      <input class="mc-input mono" inputmode="numeric" value={moneyText} oninput={(e) => (moneyText = (e.currentTarget as HTMLInputElement).value.replace(/[^0-9]/g, ''))} onchange={onMoneyInput} aria-label="零花钱" />
    </div>
    <div class="mc-range muted mono">0 – {MONEY_MAX.toLocaleString()} · 3 字节大端（0x0538）</div>
    <div class="mc-presets">
      <button class="btn" onclick={() => applyMoney(9999)}>9,999</button>
      <button class="btn" onclick={() => applyMoney(99999)}>99,999</button>
      <button class="btn btn-v" onclick={() => applyMoney(999999)}>999,999</button>
      <button class="btn btn-cyan" onclick={() => applyMoney(9999999)}>9,999,999</button>
      <button class="btn" onclick={() => applyMoney(0)}>{zh('归零', 'Zero')}</button>
    </div>
    <p class="hint">{zh('零花钱上限取决于 3 字节字段（16,777,215），游戏内显示为 ¥ 加数字。点击下方按钮或直接输入后回车。', 'The 24-bit field allows up to 16,777,215. Type a value and press Enter, or use a preset.')}</p>
  </div>

  <div class="side-col">
    <div class="card summary-card">
      <div class="section-title"><span>{zh('存档概览', 'Save overview')}</span></div>
      <div class="ov-grid">
        <div class="ov"><div class="ov-n mono">{partyCount}<span>/6</span></div><div class="ov-l">{zh('同行宝可梦', 'Party')}</div></div>
        <div class="ov"><div class="ov-n mono">{boxCount}</div><div class="ov-l">{zh('盒中宝可梦', 'In boxes')}</div></div>
        <div class="ov"><div class="ov-n mono">{bagCount}</div><div class="ov-l">{zh('背包道具种数', 'Bag stacks')}</div></div>
      </div>
      <hr class="hr" />
      <div class="kv"><span>{zh('文件名', 'File')}</span><b class="mono ell">{gs.fileName || '—'}</b></div>
      <div class="kv"><span>{zh('大小', 'Size')}</span><b class="mono">{gs.loaded ? '131,072 B (128 KB)' : '—'}</b></div>
      <div class="kv"><span>{zh('数据区', 'Payload')}</span><b class="mono">0x1204 · 2 槽位同步</b></div>
      <div class="kv"><span>{zh('校验和', 'Checksum')}</span><b class="mono">16-bit 累加和</b></div>
      <div class="kv"><span>{zh('修改状态', 'State')}</span><b>{gs.dirty ? zh('有未导出的修改', 'Unsaved edits') : zh('与载入时一致', 'Unchanged')}</b></div>
    </div>
    <div class="card note-card">
      <div class="note-title">ℹ {zh('关于训练家姓名', 'Trainer name')}</div>
      <p>{zh('游戏内姓名、图鉴与徽章等字段使用双字节字形码，本编辑器会原样保留这些数据，不做改动。需要修改姓名时建议在游戏内输入。', 'Names, Pokédex flags and badges use 2-byte glyph codes. They are preserved untouched. Edit the trainer name in-game if needed.')}</p>
    </div>
  </div>
</div>

<style>
  .trainer-layout {
    display: grid;
    grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
    gap: 18px;
    align-items: start;
  }
  .money-card {
    position: relative;
    overflow: hidden;
    padding: 26px 24px 22px;
  }
  .mc-glow {
    position: absolute;
    width: 360px;
    height: 360px;
    right: -120px;
    top: -180px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(255, 210, 63, 0.22), transparent 65%);
    pointer-events: none;
  }
  .mc-label {
    font-size: 13px;
    font-weight: 700;
    color: var(--text-2);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .en-mini {
    font-size: 11px;
    color: var(--muted);
    font-weight: 500;
    margin-left: 4px;
    text-transform: none;
  }
  .mc-value {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 12px 0 4px;
  }
  .yen {
    font-size: clamp(28px, 4vw, 42px);
    font-weight: 850;
    color: var(--volt);
  }
  .mc-input {
    flex: 1;
    min-width: 0;
    width: 100%;
    background: transparent;
    border: none;
    border-bottom: 2px dashed rgba(255, 210, 63, 0.35);
    font-size: clamp(34px, 6vw, 58px);
    font-weight: 800;
    color: var(--text);
    letter-spacing: 0.02em;
    padding: 0 0 4px;
    line-height: 1.1;
  }
  .mc-input:focus {
    border-bottom-color: var(--volt);
    outline: none;
  }
  .mc-range {
    font-size: 11.5px;
    margin-bottom: 16px;
  }
  .mc-presets {
    display: flex;
    gap: 7px;
    flex-wrap: wrap;
  }
  .btn-v {
    background: linear-gradient(180deg, #ffe063, var(--volt) 55%, var(--volt-deep));
    border-color: #ffea9a;
    color: #241a00;
    font-weight: 750;
  }
  .hint {
    font-size: 12.5px;
    color: var(--muted);
    line-height: 1.65;
    margin: 16px 0 0;
  }
  .side-col {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .summary-card,
  .note-card {
    padding: 16px 18px;
  }
  .ov-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }
  .ov {
    background: #141125;
    border: 1px solid var(--line);
    border-radius: 13px;
    padding: 11px 8px;
    text-align: center;
  }
  .ov-n {
    font-size: 23px;
    font-weight: 800;
    color: var(--volt);
    line-height: 1.2;
  }
  .ov-n span {
    font-size: 13px;
    color: var(--muted);
    font-weight: 600;
  }
  .ov-l {
    font-size: 11.5px;
    color: var(--muted);
    margin-top: 2px;
  }
  .kv {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    align-items: center;
    padding: 6px 0;
    border-bottom: 1px dashed rgba(255, 255, 255, 0.06);
    font-size: 13px;
    color: var(--muted);
  }
  .kv b {
    color: var(--text-2);
    font-weight: 600;
  }
  .ell {
    max-width: 62%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .note-title {
    font-weight: 800;
    font-size: 14px;
    margin-bottom: 6px;
  }
  .note-card p {
    margin: 0;
    font-size: 12.5px;
    line-height: 1.7;
    color: var(--text-2);
  }
  @media (max-width: 980px) {
    .trainer-layout {
      grid-template-columns: 1fr;
    }
  }
  @media (max-width: 520px) {
    .money-card {
      padding: 18px 16px;
    }
    .mc-presets .btn {
      flex: 1 1 calc(33% - 7px);
    }
  }
</style>
