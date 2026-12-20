<script lang="ts">
  import type { Snippet } from 'svelte';
  interface PickerItem {
    id: number;
    zh: string;
    en: string;
    sub?: string;
    right?: string;
    badge?: string;
    badgeKind?: string;
    group?: string;
    disabled?: boolean;
  }
  let {
    open = false,
    title = '选择',
    subtitle = '',
    items = [] as PickerItem[],
    selected = 0,
    allowClear = false,
    clearLabel = '清空',
    extra = undefined as Snippet | undefined,
    onSelect,
    onClose,
  }: {
    open?: boolean;
    title?: string;
    subtitle?: string;
    items?: PickerItem[];
    selected?: number;
    allowClear?: boolean;
    clearLabel?: string;
    extra?: Snippet;
    onSelect: (id: number) => void;
    onClose: () => void;
  } = $props();

  let q = $state('');
  let filter = $state<'all' | string>('all');
  let filterOptions = $state<Array<{ key: string; label: string }>>([]);
  let inputEl = $state<HTMLInputElement | null>(null);

  $effect(() => {
    if (open) {
      q = '';
      filter = 'all';
      const opts = new Map<string, string>();
      const useGroup = items.some((it) => it.group !== undefined);
      for (const it of items) {
        const key = useGroup ? it.group : it.badge;
        if (key && !opts.has(key)) opts.set(key, key);
      }
      let entries = Array.from(opts.entries());
      if (useGroup) {
        const order = ['物理', '特殊', '变化'];
        entries = entries.sort((a, b) => {
          const ia = order.indexOf(a[0]);
          const ib = order.indexOf(b[0]);
          return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
        });
      }
      filterOptions = entries.map(([key, label]) => ({ key, label }));
      queueMicrotask(() => inputEl?.focus());
    }
  });

  const filtered = $derived.by(() => {
    const kw = q.trim().toLowerCase();
    const useGroup = items.some((it) => it.group !== undefined);
    return items.filter((it) => {
      const key = useGroup ? it.group : it.badge;
      if (filter !== 'all' && key !== filter) return false;
      if (!kw) return true;
      return (
        it.zh.toLowerCase().includes(kw) ||
        it.en.toLowerCase().includes(kw) ||
        String(it.id) === kw ||
        String(it.id).padStart(4, '0').includes(kw) ||
        (it.sub || '').toLowerCase().includes(kw) ||
        (it.badge || '').toLowerCase().includes(kw) ||
        (it.group || '').toLowerCase().includes(kw)
      );
    });
  });

  function pick(id: number) {
    onSelect(id);
    onClose();
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose();
    if (e.key === 'Enter' && filtered.length === 1 && !filtered[0].disabled) pick(filtered[0].id);
  }
</script>

{#if open}
  <div class="overlay" role="presentation" onclick={(e) => e.target === e.currentTarget && onClose()}>
    <div class="sheet" role="dialog" aria-modal="true" aria-label={title}>
      <div class="head">
        <div>
          <div class="title">{title}</div>
          {#if subtitle}<div class="muted sub">{subtitle}</div>{/if}
        </div>
        <button class="btn btn-ghost btn-icon" onclick={onClose} aria-label="关闭">✕</button>
      </div>
      <div class="searchbar">
        <span class="search-ico">⌕</span>
        <input
          bind:this={inputEl}
          class="input search"
          placeholder="搜索中文名 / English name / 编号…"
          bind:value={q}
          onkeydown={onKey}
        />
        {#if q}<button class="clear" onclick={() => (q = '')} aria-label="清空搜索">✕</button>{/if}
      </div>
      {#if extra}
        <div class="extra-bar">{@render extra()}</div>
      {/if}
      {#if filterOptions.length > 1}
        <div class="filters">
          <button class:active={filter === 'all'} class="chip" onclick={() => (filter = 'all')}>全部 {items.length}</button>
          {#each filterOptions as o (o.key)}
            <button class:active={filter === o.key} class="chip" onclick={() => (filter = o.key)}>{o.label}</button>
          {/each}
        </div>
      {/if}
      <div class="list">
        {#if allowClear}
          <button class="row clear-row" onclick={() => pick(0)}>
            <span class="row-name">{clearLabel}</span>
          </button>
        {/if}
        {#each filtered as it (it.id)}
          <button
            class="row"
            class:selected={it.id === selected}
            class:disabled={it.disabled}
            disabled={it.disabled}
            onclick={() => pick(it.id)}
          >
            <span class="row-id mono">{String(it.id).padStart(4, '0')}</span>
            <span class="row-main">
              <span class="row-name">{it.zh}{#if it.en}<span class="en-inline">{it.en}</span>{/if}</span>
              {#if it.sub}<span class="row-sub">{it.sub}</span>{/if}
            </span>
            {#if it.badge}<span class="badge" data-kind={it.badgeKind || ''}>{it.badge}</span>{/if}
            {#if it.right}<span class="row-right mono">{it.right}</span>{/if}
            {#if it.id === selected}<span class="tick">✓</span>{/if}
          </button>
        {:else}
          <div class="empty">
            <div class="empty-big">没有匹配的结果</div>
            <div class="muted">换个关键词试试，中英文或编号都可以搜索。</div>
          </div>
        {/each}
      </div>
    </div>
  </div>
{/if}

<style>
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 100;
    background: rgba(8, 6, 16, 0.72);
    backdrop-filter: blur(6px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    animation: fade 0.15s ease;
  }
  .sheet {
    width: min(680px, 100%);
    height: min(78vh, 760px);
    display: flex;
    flex-direction: column;
    background: var(--panel);
    border: 1px solid var(--line-strong);
    border-radius: 20px;
    box-shadow: 0 30px 90px rgba(0, 0, 0, 0.6);
    overflow: hidden;
    animation: pop 0.18s ease;
  }
  .head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding: 16px 18px 10px;
    gap: 10px;
  }
  .title {
    font-size: 17px;
    font-weight: 800;
    letter-spacing: 0.01em;
  }
  .sub {
    font-size: 12.5px;
    margin-top: 2px;
  }
  .searchbar {
    position: relative;
    margin: 6px 18px 8px;
  }
  .search {
    height: 44px;
    padding-left: 38px;
    padding-right: 36px;
    font-size: 15px;
    border-radius: 13px;
  }
  .search-ico {
    position: absolute;
    left: 13px;
    top: 50%;
    transform: translateY(-52%);
    font-size: 19px;
    color: var(--muted);
    pointer-events: none;
  }
  .clear {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    width: 28px;
    height: 28px;
    border-radius: 8px;
    color: var(--muted);
  }
  .clear:hover {
    background: rgba(255, 255, 255, 0.08);
    color: var(--text);
  }
  .extra-bar {
    display: flex;
    gap: 6px;
    padding: 0 18px 6px;
    overflow-x: auto;
    flex-wrap: nowrap;
  }
  .extra-bar :global(button) {
    padding: 5px 11px;
    border-radius: 99px;
    font-size: 12.5px;
    font-weight: 650;
    color: var(--text-2);
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid transparent;
    white-space: nowrap;
  }
  .extra-bar :global(button.active) {
    background: rgba(79, 227, 208, 0.13);
    border-color: rgba(79, 227, 208, 0.45);
    color: #9ff5ea;
  }
  .filters {
    display: flex;
    gap: 6px;
    padding: 2px 18px 10px;
    overflow-x: auto;
    flex-wrap: nowrap;
  }
  .chip {
    padding: 5px 11px;
    border-radius: 99px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text-2);
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid transparent;
    white-space: nowrap;
  }
  .chip:hover {
    background: rgba(255, 255, 255, 0.09);
  }
  .chip.active {
    background: rgba(255, 210, 63, 0.14);
    border-color: rgba(255, 210, 63, 0.45);
    color: var(--volt);
  }
  .list {
    flex: 1;
    overflow-y: auto;
    padding: 4px 10px 12px;
    overscroll-behavior: contain;
  }
  .row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    text-align: left;
    padding: 9px 10px;
    border-radius: 11px;
    transition: background 0.1s ease;
  }
  .row:hover:not(.disabled),
  .row:focus-visible {
    background: rgba(255, 255, 255, 0.07);
  }
  .row.selected {
    background: rgba(255, 210, 63, 0.1);
  }
  .row.disabled {
    opacity: 0.4;
  }
  .clear-row {
    color: var(--pink);
    font-weight: 600;
  }
  .row-id {
    width: 38px;
    flex: none;
    font-size: 12px;
    color: var(--muted);
  }
  .row-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .row-name {
    font-size: 14.5px;
    font-weight: 650;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .en-inline {
    margin-left: 8px;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--muted);
  }
  .row-sub {
    font-size: 12px;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .row-right {
    font-size: 12px;
    color: var(--text-2);
    white-space: nowrap;
  }
  .badge {
    flex: none;
    font-size: 11px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.08);
    color: var(--text-2);
    white-space: nowrap;
  }
  .badge[data-kind='level'] {
    background: rgba(79, 227, 208, 0.14);
    color: #9ff5ea;
  }
  .badge[data-kind='egg'] {
    background: rgba(255, 210, 63, 0.14);
    color: var(--volt);
  }
  .badge[data-kind='tm'] {
    background: rgba(110, 168, 255, 0.16);
    color: #b4d2ff;
  }
  .badge[data-kind='tutor'] {
    background: rgba(178, 141, 255, 0.18);
    color: #d8c6ff;
  }
  .badge[data-kind='illegal'] {
    background: rgba(255, 107, 107, 0.16);
    color: #ffadad;
  }
  .tick {
    color: var(--volt);
    font-weight: 800;
  }
  .empty {
    text-align: center;
    padding: 46px 16px;
  }
  .empty-big {
    font-size: 16px;
    font-weight: 700;
    margin-bottom: 4px;
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
  @keyframes pop {
    from {
      opacity: 0;
      transform: translateY(10px) scale(0.985);
    }
  }
  @media (max-width: 640px) {
    .overlay {
      padding: 0;
      align-items: flex-end;
    }
    .sheet {
      width: 100%;
      height: 88vh;
      height: 88dvh;
      border-radius: 20px 20px 0 0;
      border-bottom: none;
    }
  }
</style>
