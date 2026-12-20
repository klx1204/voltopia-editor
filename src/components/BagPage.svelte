<script lang="ts">
  import { gameState, type EditorState } from '../lib/state.svelte';
  import { getItem, gameItems, itemName, tmList, getTm, tmLabel, getMove, TYPE_COLORS, TYPE_EN } from '../lib/data';
  import Picker from './Picker.svelte';

  const gs: EditorState = gameState;
  const lang = $derived(gs.lang);
  const zh = (z: string, e: string) => (lang === 'zh' ? z : lang === 'en' ? e : z);

  const POCKETS = [
    { key: '全部', zh: '全部', en: 'All', icon: '∞', color: '#b8b2d8' },
    { key: '回复', zh: '回复', en: 'Medicine', icon: '✚', color: '#6ee7a8' },
    { key: '精灵球', zh: '精灵球', en: 'Poké Balls', icon: '◉', color: '#ff6b7a' },
    { key: '战斗', zh: '战斗', en: 'Battle', icon: '⚔', color: '#ffb347' },
    { key: '树果', zh: '树果', en: 'Berries', icon: '❋', color: '#7fb4ff' },
    { key: '道具', zh: '道具', en: 'Items', icon: '◆', color: '#c59bff' },
    { key: '招式学习器', zh: '招式学习器', en: 'TMs', icon: 'Ⓜ', color: '#4fe3d0' },
    { key: '宝物', zh: '宝物', en: 'Treasures', icon: '✦', color: '#ffb86b' },
    { key: '超级石', zh: '超级石', en: 'Mega Stones', icon: '◈', color: '#ff8ad8' },
    { key: 'Ｚ纯晶', zh: 'Ｚ纯晶', en: 'Z-Crystals', icon: 'Ｚ', color: '#ffe45c' },
    { key: '太晶碎块', zh: '太晶碎块', en: 'Tera Shards', icon: '❖', color: '#7de8ff' },
    { key: '重要物品', zh: '重要物品', en: 'Key Items', icon: '★', color: '#ffd23f' },
  ];
  const pocketKeys = POCKETS.map((p) => p.key);
  function pocketOf(itemId: number): string {
    const p = getItem(itemId)?.pocket || '';
    if (p === 'TM/HM' || p.includes('招式学习器')) return '招式学习器';
    if (pocketKeys.includes(p)) return p;
    return '重要物品';
  }
  let tmType = $state('all');
  function iconOf(itemId: number): string {
    const it = getItem(itemId);
    return it?.sprite || '';
  }

  let q = $state('');
  let addOpen = $state(false);

  const counts = $derived.by(() => {
    const m = new Map<number, number>();
    for (const s of gs.bag) m.set(s.itemId, s.count);
    return m;
  });
  const ownedTms = $derived.by(() => {
    gs.version;
    return new Set(gs.ownedTms());
  });
  const pocketCounts = $derived.by(() => {
    const m: Record<string, number> = {};
    for (const s of gs.bag) {
      const k = pocketOf(s.itemId);
      m[k] = (m[k] || 0) + 1;
    }
    m['全部'] = gs.bag.length;
    m['招式学习器'] = ownedTms.size;
    return m;
  });
  const tmTypeOptions = $derived(Array.from(new Set(tmList.map((t) => t.type))));
  const tmShown = $derived.by(() => {
    const kw = q.trim().toLowerCase();
    return tmList.filter((t) => {
      if (tmType !== 'all' && t.type !== tmType) return false;
      if (!kw) return true;
      const m = getMove(t.move);
      return (
        (m?.zh || '').toLowerCase().includes(kw) ||
        (m?.en || '').toLowerCase().includes(kw) ||
        String(t.move) === kw ||
        tmLabel(t, 'zh').toLowerCase().includes(kw) ||
        tmLabel(t, 'en').toLowerCase().includes(kw)
      );
    });
  });
  const inPocket = $derived(
    (gs.bagPocket === '全部' ? gs.bag : gs.bag.filter((s) => pocketOf(s.itemId) === gs.bagPocket))
      .slice()
      .sort((a, b) => a.itemId - b.itemId),
  );
  const shown = $derived.by(() => {
    const kw = q.trim().toLowerCase();
    if (!kw) return inPocket;
    return inPocket.filter((s) => {
      const it = getItem(s.itemId);
      return (
        (it?.zh || '').toLowerCase().includes(kw) ||
        (it?.en || '').toLowerCase().includes(kw) ||
        String(s.itemId) === kw
      );
    });
  });
  const totalStacks = $derived(gs.bag.length);

  const addItems = $derived.by(() => {
    // 当前口袋只允许添加该分类道具；「全部」口袋才显示全部道具
    const pool = gs.bagPocket === '全部' || gs.bagPocket === '招式学习器'
      ? gameItems
      : gameItems.filter((it) => pocketOf(it.id) === gs.bagPocket);
    return pool.map((it) => ({
      id: it.id,
      zh: it.zh,
      en: it.en,
      sub: it.pocket ? `${zh('分类', 'Pocket')}: ${it.pocket}` : '',
      right: counts.get(it.id) ? `×${counts.get(it.id)}` : '',
      badge: it.pocket || undefined,
    }));
  });

  function change(itemId: number, delta: number) {
    const cur = counts.get(itemId) ?? 0;
    const next = Math.max(0, Math.min(255, cur + delta));
    gs.setBag(itemId, next);
  }
  function onAdd(id: number) {
    const cur = counts.get(id) ?? 0;
    gs.setBag(id, Math.max(1, cur));
    if (gs.bagPocket !== '全部') gs.bagPocket = pocketOf(id);
    gs.toast('ok', `已添加 ${itemName(id, 'zh')}（${itemName(id, 'en')}）`);
  }
  /** 当前游戏内合法的最小持有数 */
  const MAX_STACK = 255;
</script>

<div class="bag-layout">
  <div class="card bag-main">
    <div class="bag-head">
      <div>
        <h2>{zh('背包', 'Bag')}</h2>
        <div class="muted sub">{lang === 'en' ? `${totalStacks} item stacks · counts written straight to the save` : `共 ${totalStacks} 种道具 · 计数直接写入存档`}</div>
      </div>
      {#if gs.bagPocket !== '招式学习器'}
        <button class="btn btn-primary" onclick={() => (addOpen = true)}>＋ {zh(`添加到${gs.bagPocket}`, `Add to ${gs.bagPocket}`)}</button>
      {/if}
    </div>

    <div class="pockets" role="tablist" aria-label="Bag pockets">
      {#each POCKETS as p (p.key)}
        {@const n = pocketCounts[p.key] || 0}
        <button class="pocket" class:active={gs.bagPocket === p.key} onclick={() => { gs.bagPocket = p.key; q = ''; }} role="tab" aria-selected={gs.bagPocket === p.key} style="--c:{p.color}">
          <span class="pocket-ico">{p.icon}</span>
          <span class="pocket-txt">
            <b>{lang === 'en' ? p.en : p.zh}</b>
            {#if lang === 'both'}<em>{p.en}</em>{/if}
          </span>
          {#if n > 0}<span class="pocket-n mono">{n}</span>{/if}
        </button>
      {/each}
    </div>

    <div class="bag-search">
      <span class="search-ico">⌕</span>
      <input class="input" placeholder={zh('在当前分类中搜索（中文 / English / 编号）', 'Filter this pocket (Chinese / English / ID)')} bind:value={q} />
      {#if q}<button class="clr" onclick={() => (q = '')} aria-label="清空">✕</button>{/if}
    </div>

    {#if gs.bagPocket === '招式学习器'}
      <div class="tm-panel">
        <div class="tm-types">
          <button class:active={tmType === 'all'} class="chip" onclick={() => (tmType = 'all')}>{zh('全部', 'All')} {tmList.length}</button>
          {#each tmTypeOptions as ty (ty)}
            <button class:active={tmType === ty} class="chip" onclick={() => (tmType = ty)} style="--c:{TYPE_COLORS[ty] || '#888'}">
              {lang === 'en' ? TYPE_EN[ty] || ty : ty}
            </button>
          {/each}
        </div>
        <div class="tm-list">
          {#each tmShown as t (t.h)}
            {@const m = getMove(t.move)}
            {@const owned = ownedTms.has(t.h)}
            <button class="tm-row" class:owned onclick={() => gs.setTmOwned(t.h, !owned)} title={owned ? zh('点击移除该技能机', 'Click to remove') : zh('点击添加该技能机', 'Click to add')}>
              <span class="tm-type" style="--c:{TYPE_COLORS[t.type] || '#888'}">{lang === 'en' ? TYPE_EN[t.type] || t.type : t.type}</span>
              <span class="tm-main">
                <b>{lang === 'en' ? m?.en ?? `Move #${t.move}` : m?.zh ?? `招式 #${t.move}`}</b>
                {#if lang === 'both' && m}<em>{m.en}</em>{/if}
                <small>{tmLabel(t, lang === 'en' ? 'en' : 'zh')} · 招式 #{t.move}</small>
              </span>
              <span class="tm-state" class:on={owned}>{owned ? zh('已持有', 'Owned') : zh('未持有', 'Add')}</span>
            </button>
          {:else}
            <div class="empty">
              <div class="empty-big">{zh('没有匹配的技能机', 'No matching TMs')}</div>
              <p class="muted">{zh('换个关键词或属性筛选试试。', 'Try another keyword or type.')}</p>
            </div>
          {/each}
        </div>
      </div>
    {:else}
    <div class="bag-list">
      {#each shown as s (s.itemId)}
        {@const it = getItem(s.itemId)}
        <div class="stack">
          <span class="stack-ico" style="--c:{it?.pocket === '回复' ? '#6ee7a8' : it?.pocket === '精灵球' ? '#ff6b7a' : it?.pocket === '树果' ? '#7fb4ff' : '#c59bff'}">
            {#if iconOf(s.itemId)}
              <img src={iconOf(s.itemId)} alt="" loading="lazy" />
            {:else}{it?.zh?.slice(0, 1) ?? '?'}{/if}
          </span>
          <span class="stack-main">
            <span class="stack-name">
              {lang === 'en' ? it?.en ?? `Item #${s.itemId}` : it?.zh ?? `道具 #${s.itemId}`}
              {#if lang === 'both' && it}<span class="en-inline">{it.en}</span>{/if}
            </span>
            <span class="stack-meta mono">#{s.itemId}{#if it?.pocket} · {it.pocket}{/if}</span>
          </span>
          <span class="stack-ctrl">
            <button class="qbtn" onclick={() => change(s.itemId, -1)} disabled={s.count <= 0} aria-label="减少一个">−</button>
            <input class="input num qty" type="number" min="0" max={MAX_STACK} value={s.count} onchange={(e) => gs.setBag(s.itemId, Math.max(0, Math.min(MAX_STACK, Number((e.currentTarget as HTMLInputElement).value) || 0)))} />
            <button class="qbtn" onclick={() => change(s.itemId, 1)} disabled={s.count >= MAX_STACK} aria-label="增加一个">+</button>
          </span>
          <button class="del" title="移除该道具" onclick={() => gs.setBag(s.itemId, 0)}>✕</button>
        </div>
      {:else}
        <div class="empty">
          <div class="empty-big">{q ? zh('没有匹配的道具', 'No matching items') : zh('这个分类还是空的', 'This pocket is empty')}</div>
          <p class="muted">{q ? zh('换个关键词试试。', 'Try another keyword.') : zh('点击右上角「添加道具」从游戏道具表中挑选。', 'Use “Add item” to pick from the game item table.')}</p>
          {#if !q && gs.bagPocket !== '招式学习器'}<button class="btn btn-primary" onclick={() => (addOpen = true)}>＋ {zh('添加道具', 'Add item')}</button>{/if}
        </div>
      {/each}
    </div>
    {/if}
  </div>

  <aside class="bag-side">
    <div class="card tip-card">
      <div class="tip-title">💡 {zh('背包说明', 'About the bag')}</div>
      <p>{zh('普通道具数量保存在 0x9D0 + 2×道具编号，单格上限 255；技能机保存在 0x53F–0x561 的 280 位位图中（点击即可添加/移除）。', 'Regular item counts live at 0x9D0 + 2×itemID (max 255). TMs are stored in the 280-bit bitmap at 0x53F–0x561; click to add/remove.')}</p>
      <hr class="hr" />
      <div class="tip-row"><span>{zh('分类', 'Pockets')}</span><b>{zh('按游戏道具表分类自动归档', 'Auto-grouped by the game item table')}</b></div>
      <div class="tip-row"><span>{zh('合法上限', 'Max stack')}</span><b class="mono">255</b></div>
      <div class="tip-row"><span>{zh('中文 / 英文搜索', 'Search')}</span><b>{zh('支持名称与编号', 'Name or ID')}</b></div>
    </div>
  </aside>
</div>

<Picker
  open={addOpen}
  title={gs.bagPocket === '全部' ? zh('添加道具（全部分类）', 'Add item (all pockets)') : zh(`添加道具 · ${gs.bagPocket}`, `Add item · ${gs.bagPocket}`)}
  subtitle={zh('从游戏道具表中选择，中英文或编号搜索', 'Pick from the game item table; search Chinese, English or ID')}
  items={addItems}
  selected={0}
  onSelect={onAdd}
  onClose={() => (addOpen = false)}
/>

<style>
  .bag-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 300px;
    gap: 18px;
    align-items: start;
  }
  .bag-main {
    padding: 18px;
    min-width: 0;
  }
  .bag-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 14px;
  }
  .bag-head h2 {
    margin: 0 0 3px;
    font-size: 23px;
    font-weight: 850;
  }
  .sub {
    font-size: 12.5px;
  }
  .pockets {
    display: flex;
    gap: 7px;
    overflow-x: auto;
    padding-bottom: 6px;
    margin-bottom: 10px;
  }
  .pocket {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 11px;
    border-radius: 13px;
    background: #15122a;
    border: 1px solid var(--line);
    white-space: nowrap;
    color: var(--text-2);
    transition:
      border-color 0.12s ease,
      background 0.12s ease;
    flex: none;
  }
  .pocket:hover {
    border-color: var(--line-strong);
  }
  .pocket.active {
    border-color: var(--c);
    background: color-mix(in srgb, var(--c) 13%, #15122a);
    color: var(--text);
  }
  .pocket-ico {
    width: 26px;
    height: 26px;
    display: grid;
    place-items: center;
    border-radius: 8px;
    background: color-mix(in srgb, var(--c) 22%, transparent);
    color: var(--c);
    font-size: 14px;
    font-weight: 700;
  }
  .pocket-txt {
    display: flex;
    flex-direction: column;
    text-align: left;
    line-height: 1.2;
  }
  .pocket-txt b {
    font-size: 13px;
    font-weight: 700;
  }
  .pocket-txt em {
    font-style: normal;
    font-size: 10px;
    color: var(--muted);
  }
  .pocket-n {
    font-size: 11px;
    background: rgba(255, 255, 255, 0.09);
    border-radius: 99px;
    padding: 1px 6px;
    color: var(--text-2);
  }
  .bag-search {
    position: relative;
    margin-bottom: 10px;
  }
  .bag-search .input {
    height: 40px;
    padding-left: 34px;
    padding-right: 34px;
  }
  .bag-search .search-ico {
    position: absolute;
    left: 11px;
    top: 50%;
    transform: translateY(-52%);
    color: var(--muted);
    font-size: 17px;
  }
  .bag-search .clr {
    position: absolute;
    right: 6px;
    top: 50%;
    transform: translateY(-50%);
    width: 28px;
    height: 28px;
    border-radius: 8px;
    color: var(--muted);
  }
  .bag-list {
    display: flex;
    flex-direction: column;
    gap: 7px;
    max-height: 62vh;
    overflow-y: auto;
    padding-right: 2px;
  }
  .stack {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 10px;
    background: #141125;
    border: 1px solid var(--line);
    border-radius: 13px;
    transition: border-color 0.12s ease;
  }
  .stack:hover {
    border-color: var(--line-strong);
  }
  .stack-ico {
    width: 38px;
    height: 38px;
    flex: none;
    border-radius: 11px;
    display: grid;
    place-items: center;
    font-weight: 800;
    font-size: 16px;
    color: #fff;
    background: color-mix(in srgb, var(--c) 40%, #1c1830);
    border: 1px solid color-mix(in srgb, var(--c) 55%, transparent);
    overflow: hidden;
  }
  .stack-ico img {
    width: 32px;
    height: 32px;
    object-fit: contain;
    image-rendering: pixelated;
  }
  .stack-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .stack-name {
    font-weight: 700;
    font-size: 14.5px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .en-inline {
    margin-left: 7px;
    font-size: 12px;
    color: var(--muted);
    font-weight: 500;
  }
  .stack-meta {
    font-size: 11px;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .stack-ctrl {
    flex: none;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .qbtn {
    width: 32px;
    height: 32px;
    border-radius: 9px;
    background: var(--panel-3);
    border: 1px solid var(--line-strong);
    font-size: 17px;
    font-weight: 700;
    color: var(--text);
  }
  .qbtn:hover:not(:disabled) {
    border-color: var(--volt);
    color: var(--volt);
  }
  .qty {
    width: 54px;
    height: 32px;
    text-align: center;
    padding: 0 4px;
    font-size: 13px;
  }
  .del {
    flex: none;
    width: 30px;
    height: 30px;
    border-radius: 9px;
    color: var(--muted);
  }
  .del:hover {
    background: rgba(255, 107, 107, 0.15);
    color: #ff9e9e;
  }
  .empty {
    text-align: center;
    padding: 44px 12px;
  }
  .empty-big {
    font-size: 16px;
    font-weight: 750;
    margin-bottom: 4px;
  }
  .empty p {
    margin: 0 0 14px;
    font-size: 13px;
  }
  .bag-side {
    position: sticky;
    top: 86px;
  }
  .tip-card {
    padding: 16px;
  }
  .tip-title {
    font-weight: 800;
    font-size: 15px;
    margin-bottom: 8px;
  }
  .tip-card p {
    font-size: 13px;
    color: var(--text-2);
    line-height: 1.65;
    margin: 0;
  }
  .tip-row {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    font-size: 12.5px;
    padding: 5px 0;
    color: var(--muted);
  }
  .tip-row b {
    color: var(--text-2);
    font-weight: 600;
    text-align: right;
  }
  @media (max-width: 1080px) {
    .bag-layout {
      grid-template-columns: 1fr;
    }
    .bag-side {
      position: static;
    }
  }
  @media (max-width: 560px) {
    .bag-main {
      padding: 14px;
    }
    .stack {
      flex-wrap: wrap;
    }
    .stack-main {
      flex-basis: calc(100% - 60px);
    }
    .stack-ctrl {
      margin-left: 48px;
    }
    .del {
      margin-left: auto;
    }
    .bag-list {
      max-height: none;
      overflow: visible;
    }
  }

  .tm-panel { display: flex; flex-direction: column; gap: 10px; min-height: 0; }
  .tm-types { display: flex; flex-wrap: wrap; gap: 6px; }
  .tm-types .chip { padding: 5px 10px; border-radius: 999px; border: 1px solid var(--line); background: transparent; color: var(--text); font-size: 12px; cursor: pointer; }
  .tm-types .chip.active { background: var(--c, var(--accent)); color: #14121e; border-color: transparent; font-weight: 700; }
  .tm-list { display: flex; flex-direction: column; gap: 6px; overflow: auto; max-height: 56vh; padding-right: 4px; }
  .tm-row { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; padding: 9px 11px; border-radius: 12px; border: 1px solid var(--line); background: var(--panel-2); color: var(--text); cursor: pointer; }
  .tm-row:hover { border-color: var(--line-strong); }
  .tm-row.owned { border-color: #4fe3d0; background: rgba(79, 227, 208, 0.1); }
  .tm-type { flex: 0 0 54px; text-align: center; font-size: 11px; font-weight: 700; padding: 4px 6px; border-radius: 8px; background: var(--c, #888); color: #14121e; }
  .tm-main { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .tm-main b { font-size: 14px; }
  .tm-main em { font-style: normal; font-size: 11px; color: var(--muted); }
  .tm-main small { font-size: 11px; color: var(--muted); }
  .tm-state { flex: 0 0 auto; font-size: 12px; padding: 4px 9px; border-radius: 999px; border: 1px solid var(--line); color: var(--muted); }
  .tm-state.on { background: #4fe3d0; color: #14121e; border-color: transparent; font-weight: 700; }
</style>
