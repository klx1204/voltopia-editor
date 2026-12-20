<script lang="ts">
  import { gameState, type EditorState, type PageId } from './lib/state.svelte';
  import PartyPage from './components/PartyPage.svelte';
  import BoxesPage from './components/BoxesPage.svelte';
  import BagPage from './components/BagPage.svelte';
  import TrainerPage from './components/TrainerPage.svelte';
  import ChecksPage from './components/ChecksPage.svelte';

  const gs: EditorState = gameState;
  const lang = $derived(gs.lang);
  const zh = (z: string, e: string) => (lang === 'zh' ? z : lang === 'en' ? e : z);
  const fmt = (z: string, e: string, both: string) => (lang === 'zh' ? z : lang === 'en' ? e : both);

  const pages: Array<{ id: PageId; zh: string; en: string; glyph: string }> = [
    { id: 'party', zh: '队伍', en: 'Party', glyph: '队' },
    { id: 'boxes', zh: '盒子', en: 'Boxes', glyph: '盒' },
    { id: 'bag', zh: '背包', en: 'Bag', glyph: '包' },
    { id: 'trainer', zh: '训练家', en: 'Trainer', glyph: '¥' },
    { id: 'checks', zh: '校验', en: 'Checks', glyph: '✓' },
  ];

  let fileInput = $state<HTMLInputElement | null>(null);
  let dragOver = $state(false);

  const errorCount = $derived.by(() => {
    gs.version;
    let n = 0;
    for (let i = 0; i < 6; i++) {
      const info = gs.partySlotInfo(i);
      if (info) n += info.issues.filter((x) => x.level === 'error').length;
    }
    for (const b of gs.boxes) if (b.present) n += b.valid ? 0 : 1;
    return n;
  });

  async function onPick(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    if (f) await gs.loadFile(f);
    input.value = '';
  }
  async function onDrop(e: DragEvent) {
    e.preventDefault();
    dragOver = false;
    const f = e.dataTransfer?.files?.[0];
    if (f) await gs.loadFile(f);
  }
  function openFile() {
    fileInput?.click();
  }
  function pageTitle(id: PageId) {
    const p = pages.find((x) => x.id === id)!;
    return lang === 'en' ? p.en : lang === 'zh' ? p.zh : `${p.zh} · ${p.en}`;
  }
</script>

<svelte:head>
  <title>伏特乐园存档编辑器 · Voltopia Save Editor</title>
</svelte:head>

<div
  class="app"
  class:loaded={!!gs.loaded}
  role="application"
  ondragover={(e) => {
    e.preventDefault();
    dragOver = true;
  }}
  ondragleave={() => (dragOver = false)}
  ondrop={onDrop}
>
  <!-- 顶栏 -->
  <header class="topbar">
    <div class="brand" role="presentation" onclick={() => gs.loaded && (gs.page = 'party')}>
      <div class="bolt" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="21" height="21"><path d="M13.5 1.5 3.8 13.2h6.1L7.6 22.5l11-13h-6.5z" fill="#1b1400" /></svg>
      </div>
      <div class="brand-txt">
        <div class="brand-name">伏特乐园<span>存档编辑器</span></div>
        <div class="brand-sub">VOLTOPIA SAVE EDITOR</div>
      </div>
    </div>

    {#if gs.loaded}
      <div class="file-chip" title={gs.fileName}>
        <span class="fc-dot" class:dirty={gs.dirty}></span>
        <span class="fc-name">{gs.fileName}</span>
        <span class="pill pill-green fc-badge">{zh('已载入', 'Loaded')}</span>
      </div>
      <div class="top-actions">
        <div class="seg" role="group" aria-label="显示语言">
          <button class:on={gs.lang === 'both'} onclick={() => gs.setLang('both')}>中英</button>
          <button class:on={gs.lang === 'zh'} onclick={() => gs.setLang('zh')}>中</button>
          <button class:on={gs.lang === 'en'} onclick={() => gs.setLang('en')}>EN</button>
        </div>
        <button class="btn btn-ghost btn-sm undo-btn" onclick={() => gs.undo()} disabled={!gs.canUndo} title="撤销">↶</button>
        <button class="btn btn-ghost btn-sm undo-btn" onclick={() => gs.redo()} disabled={!gs.canRedo} title="重做">↷</button>
        <button class="btn btn-sm btn-load" onclick={openFile}>{zh('更换存档', 'Open')}</button>
        <button class="btn btn-primary btn-sm dl-btn" onclick={() => gs.download()}>↓ <span>{zh('导出存档', 'Export')}</span></button>
      </div>
    {:else}
      <div class="top-actions">
        <div class="seg" role="group" aria-label="显示语言">
          <button class:on={gs.lang === 'both'} onclick={() => gs.setLang('both')}>中英</button>
          <button class:on={gs.lang === 'zh'} onclick={() => gs.setLang('zh')}>中</button>
          <button class:on={gs.lang === 'en'} onclick={() => gs.setLang('en')}>EN</button>
        </div>
      </div>
    {/if}
  </header>

  {#if !gs.loaded}
    <!-- 首页 / 上传 -->
    <main class="landing">
      <div class="hero">
        <div class="hero-kicker"><span class="k-line"></span>POKÉMON VOLTOPIA · 中文版 v0.1.0</div>
        <h1>
          {#if lang === 'en'}
            Your adventure,<br /><em>under your control.</em>
          {:else}
            你的伏特乐园冒险，<br /><em>由你亲手改写。</em>
          {/if}
        </h1>
        <p class="hero-lead">
          {#if lang === 'en'}
            A complete save editor for the Chinese version of Pokémon Voltopia. Party &amp; PC boxes, IV/EV, shiny, natures, moves by source, held items and bag — with in-game legality checks. Everything runs locally in your browser.
          {:else}
            为《宝可梦 伏特乐园》中文版打造的完整存档编辑器：队伍与电脑盒子、个体值/努力值、闪光、性格、特性切换、地区形态、按来源筛选的招式（升级 / 蛋招式 / 技能机）与学习等级、持有物和背包技能机，并内置游戏内规则校验。所有解析与修改都在你的浏览器本地完成。
          {/if}
        </p>
        <div class="hero-cta">
          <button class="btn btn-primary btn-lg" onclick={openFile}>↑ {zh('载入存档（.sav / .srm）', 'Load save (.sav / .srm)')}</button>
          <span class="muted hero-note">{zh('也可以把文件拖到页面任意位置', 'or drop the file anywhere on this page')}</span>
        </div>
        {#if gs.error}
          <div class="err-banner" role="alert">
            <b>{zh('无法读取这个存档：', 'Could not read this save: ')}</b>{gs.error}
          </div>
        {/if}
        <div class="feature-row">
          <div class="feat"><span class="fi" style="--c:#ffd23f">6V</span><div><b>{zh('一键个体值', 'One-tap IVs')}</b><p>{zh('6V 或 5V + 0 攻击，自动重算能力值', '6V or 5V+0 Atk, stats recalculated')}</p></div></div>
          <div class="feat"><span class="fi" style="--c:#4fe3d0">招</span><div><b>{zh('按来源学招式', 'Moves by source')}</b><p>{zh('升级（含等级）/ 蛋 / TM/HM / 教学', 'Level-up with level, egg, TM/HM, tutor')}</p></div></div>
          <div class="feat"><span class="fi" style="--c:#ff5d7a">盒</span><div><b>{zh('电脑盒子', 'PC Boxes')}</b><p>{zh('查看、编辑与新建盒中宝可梦', 'View, edit and create boxed Pokémon')}</p></div></div>
          <div class="feat"><span class="fi" style="--c:#b28dff">包</span><div><b>{zh('分页背包', 'Pocket bag')}</b><p>{zh('回复 / 精灵球 / 战斗 / 树果 / 道具…', 'Medicine, balls, battle, berries, items…')}</p></div></div>
        </div>
      </div>
      <div class="hero-art" aria-hidden="true">
        <div class="card-art">
          <div class="art-top"><span class="art-dot"></span><span class="art-dot"></span><span class="art-dot"></span><span class="art-title">voltopia.sav</span></div>
          <div class="art-mon">
            <div class="art-avatar">皮</div>
            <div class="art-info">
              <b>皮卡丘 <span>Pikachu</span></b>
              <div class="art-chips"><i>电</i><i class="star">★ 闪光</i><i>天真</i></div>
            </div>
            <div class="art-lv">Lv.26</div>
          </div>
          <div class="art-stats">
            <div><span>HP</span><b>67</b><i style="width:86%"></i></div>
            <div><span>Atk</span><b>54</b><i style="width:70%"></i></div>
            <div><span>Spe</span><b>86</b><i style="width:96%"></i></div>
          </div>
          <div class="art-ivs">
            <span>IV</span>
            <div class="art-ivgrid">
              {#each [31, 31, 31, 31, 31, 31] as v}<b>{v}</b>{/each}
            </div>
          </div>
          <div class="art-moves">
            <span>电击波</span><span>十万伏特</span><span>电光一闪</span><span class="empty">＋</span>
          </div>
        </div>
      </div>
      <footer class="land-foot">
        <span>{zh('非官方粉丝工具 · 与任天堂 / Game Freak / The Pokémon Company 无关', 'Unofficial fan tool · not affiliated with Nintendo, Game Freak or The Pokémon Company')}</span>
        <span>·</span>
        <span>{zh('请先备份原存档', 'Back up your save first')}</span>
      </footer>
    </main>
  {:else}
    <div class="shell">
      <aside class="side">
        <nav class="nav" aria-label="主导航">
          {#each pages as p (p.id)}
            <button class="nav-item" class:active={gs.page === p.id} onclick={() => (gs.page = p.id)}>
              <span class="nav-glyph">{p.glyph}</span>
              <span class="nav-txt"><b>{lang === 'en' ? p.en : p.zh}</b>{#if lang === 'both'}<em>{p.en}</em>{/if}</span>
              {#if p.id === 'checks' && errorCount > 0}<span class="nav-badge mono">{errorCount}</span>{/if}
            </button>
          {/each}
        </nav>
        <div class="side-foot">
          <div class="save-ok">
            <span class="ok-dot"></span>
            <span>{zh('主 / 备槽位同步写回', 'Dual-slot write-back')}</span>
          </div>
          <p>{zh('修改只保存在内存中，点击「导出存档」才会下载新文件。', 'Edits stay in memory until you press Export.')}</p>
        </div>
      </aside>

      <main class="content">
        <div class="page-head">
          <div>
            <div class="crumb">{zh('伏特乐园', 'Voltopia')} <span>/</span> {pageTitle(gs.page)}</div>
            <h1>{pageTitle(gs.page)}</h1>
          </div>
          <div class="page-meta">
            {#if gs.dirty}<span class="pill pill-volt">● {zh('有未导出的修改', 'Edited')}</span>{:else}<span class="pill pill-muted">{zh('未修改', 'No edits')}</span>{/if}
          </div>
        </div>

        {#if gs.page === 'party'}
          <PartyPage />
        {:else if gs.page === 'boxes'}
          <BoxesPage />
        {:else if gs.page === 'bag'}
          <BagPage />
        {:else if gs.page === 'trainer'}
          <TrainerPage />
        {:else if gs.page === 'checks'}
          <ChecksPage />
        {/if}
      </main>
    </div>

    <!-- 手机 / 平板底部标签栏 -->
    <nav class="tabbar" aria-label="底部导航">
      {#each pages as p (p.id)}
        <button class:active={gs.page === p.id} onclick={() => (gs.page = p.id)}>
          <span class="tb-glyph">{p.glyph}</span>
          <span class="tb-label">{lang === 'en' ? p.en : p.zh}</span>
          {#if p.id === 'checks' && errorCount > 0}<i class="tb-badge"></i>{/if}
        </button>
      {/each}
    </nav>
  {/if}

  {#if dragOver}
    <div class="drop-veil">
      <div class="drop-box">
        <div class="drop-ico">↓</div>
        <b>{zh('松开以载入存档', 'Drop to load save')}</b>
        <span>{zh('128 KB 电池存档（.sav / .srm）', '128 KB battery save (.sav / .srm)')}</span>
      </div>
    </div>
  {/if}

  <input bind:this={fileInput} type="file" accept=".sav,.srm,.SaveRAM,.bin,application/octet-stream" hidden onchange={onPick} />

  <div class="toasts" aria-live="polite">
    {#each gs.toasts as t (t.id)}
      <div class="toast {t.kind}"><span>{t.kind === 'ok' ? '✓' : t.kind === 'warn' ? '!' : '✕'}</span>{t.text}</div>
    {/each}
  </div>
</div>

<style>
  .app {
    min-height: 100vh;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
  }
  /* ---------- 顶栏 ---------- */
  .topbar {
    position: sticky;
    top: 0;
    z-index: 50;
    height: 64px;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 22px;
    background: rgba(16, 14, 26, 0.82);
    backdrop-filter: blur(16px);
    border-bottom: 1px solid rgba(51, 44, 87, 0.7);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: none;
    cursor: pointer;
    user-select: none;
  }
  .bolt {
    width: 38px;
    height: 38px;
    border-radius: 12px;
    display: grid;
    place-items: center;
    background: linear-gradient(160deg, #ffe063, var(--volt) 45%, #f09b00);
    box-shadow: 0 6px 18px rgba(255, 180, 0, 0.3);
  }
  .brand-name {
    font-size: 16px;
    font-weight: 850;
    letter-spacing: 0.01em;
    line-height: 1.15;
    white-space: nowrap;
  }
  .brand-name span {
    margin-left: 6px;
    color: var(--text-2);
    font-weight: 650;
    font-size: 13px;
  }
  .brand-sub {
    font-size: 9px;
    letter-spacing: 0.22em;
    color: var(--muted);
    font-weight: 700;
    line-height: 1.4;
  }
  .file-chip {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    margin-left: 8px;
    padding: 6px 9px 6px 12px;
    background: rgba(255, 255, 255, 0.045);
    border: 1px solid var(--line);
    border-radius: 99px;
    font-size: 13px;
  }
  .fc-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--green);
    flex: none;
  }
  .fc-dot.dirty {
    background: var(--volt);
    box-shadow: 0 0 0 3px rgba(255, 210, 63, 0.2);
  }
  .fc-name {
    max-width: 250px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-2);
    font-weight: 600;
  }
  .fc-badge {
    font-size: 11px;
    padding: 1px 8px;
  }
  .top-actions {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 7px;
    flex: none;
  }
  .seg {
    display: flex;
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid var(--line);
    border-radius: 11px;
    padding: 3px;
    height: 36px;
  }
  .seg button {
    padding: 0 9px;
    border-radius: 8px;
    font-size: 12px;
    font-weight: 700;
    color: var(--muted);
    white-space: nowrap;
  }
  .seg button:hover {
    color: var(--text);
  }
  .seg button.on {
    background: var(--panel-3);
    color: var(--volt);
  }
  .undo-btn {
    width: 34px;
    padding: 0;
    font-size: 16px;
    height: 36px;
  }
  .btn-load {
    height: 36px;
  }
  .dl-btn {
    height: 36px;
    padding: 0 13px;
  }

  /* ---------- 首页 ---------- */
  .landing {
    flex: 1;
    width: 100%;
    max-width: 1240px;
    margin: 0 auto;
    padding: clamp(26px, 5vw, 64px) clamp(18px, 4vw, 40px) 28px;
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
    gap: clamp(24px, 4vw, 56px);
    align-items: center;
    position: relative;
  }
  .hero-kicker {
    display: flex;
    align-items: center;
    gap: 9px;
    font-size: 11.5px;
    font-weight: 750;
    letter-spacing: 0.16em;
    color: var(--volt);
    margin-bottom: 16px;
  }
  .k-line {
    width: 26px;
    height: 2px;
    background: var(--volt);
    border-radius: 2px;
  }
  .hero h1 {
    margin: 0 0 16px;
    font-size: clamp(34px, 5.2vw, 58px);
    line-height: 1.14;
    font-weight: 850;
    letter-spacing: 0.005em;
  }
  .hero h1 em {
    font-style: normal;
    background: linear-gradient(90deg, var(--volt), #ff9e5e 55%, var(--pink));
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
  .hero-lead {
    font-size: clamp(14.5px, 1.35vw, 16.5px);
    line-height: 1.75;
    color: var(--text-2);
    max-width: 600px;
    margin: 0 0 24px;
  }
  .hero-cta {
    display: flex;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
  }
  .btn-lg {
    height: 50px;
    padding: 0 24px;
    font-size: 16px;
    border-radius: 15px;
  }
  .hero-note {
    font-size: 13px;
  }
  .err-banner {
    margin-top: 16px;
    padding: 11px 14px;
    border-radius: 12px;
    background: rgba(255, 107, 107, 0.1);
    border: 1px solid rgba(255, 107, 107, 0.35);
    color: #ffc0c0;
    font-size: 13.5px;
    line-height: 1.6;
    max-width: 620px;
  }
  .feature-row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-top: 28px;
    max-width: 640px;
  }
  .feat {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    padding: 11px 12px;
    background: rgba(28, 24, 48, 0.62);
    border: 1px solid var(--line);
    border-radius: 14px;
  }
  .fi {
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 10px;
    display: grid;
    place-items: center;
    font-size: 13px;
    font-weight: 850;
    color: #14111f;
    background: var(--c);
  }
  .feat b {
    display: block;
    font-size: 13.5px;
    font-weight: 750;
    line-height: 1.35;
  }
  .feat p {
    margin: 2px 0 0;
    font-size: 11.5px;
    color: var(--muted);
    line-height: 1.45;
  }
  .hero-art {
    display: flex;
    justify-content: center;
  }
  .card-art {
    width: min(380px, 100%);
    background: linear-gradient(165deg, #262048, #181430 70%);
    border: 1px solid var(--line-strong);
    border-radius: 24px;
    padding: 18px;
    box-shadow:
      0 30px 80px rgba(0, 0, 0, 0.5),
      0 0 0 6px rgba(255, 255, 255, 0.025);
    transform: rotate(1.3deg);
  }
  .art-top {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-bottom: 14px;
  }
  .art-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--line-strong);
  }
  .art-title {
    margin-left: 8px;
    font-family: var(--mono);
    font-size: 11px;
    color: var(--muted);
  }
  .art-mon {
    display: flex;
    align-items: center;
    gap: 11px;
    margin-bottom: 14px;
  }
  .art-avatar {
    width: 54px;
    height: 54px;
    border-radius: 16px;
    display: grid;
    place-items: center;
    font-size: 23px;
    font-weight: 850;
    color: #241a00;
    background: linear-gradient(160deg, #ffe063, var(--volt));
  }
  .art-info {
    flex: 1;
    min-width: 0;
  }
  .art-info b {
    font-size: 17px;
    font-weight: 800;
  }
  .art-info b span {
    font-size: 11.5px;
    color: var(--muted);
    font-weight: 500;
    margin-left: 5px;
  }
  .art-chips {
    display: flex;
    gap: 4px;
    margin-top: 5px;
    flex-wrap: wrap;
  }
  .art-chips i {
    font-style: normal;
    font-size: 10.5px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.08);
    color: var(--text-2);
  }
  .art-chips i:first-child {
    background: rgba(232, 192, 32, 0.25);
    color: #ffe486;
  }
  .art-chips i.star {
    background: rgba(255, 93, 122, 0.2);
    color: #ffb3c1;
  }
  .art-lv {
    font-family: var(--mono);
    font-weight: 700;
    font-size: 15px;
    color: var(--volt);
  }
  .art-stats {
    display: flex;
    flex-direction: column;
    gap: 7px;
    margin-bottom: 12px;
  }
  .art-stats div {
    display: grid;
    grid-template-columns: 34px 32px 1fr;
    align-items: center;
    gap: 8px;
    font-size: 11.5px;
    color: var(--muted);
  }
  .art-stats b {
    font-family: var(--mono);
    color: var(--text);
    font-size: 12.5px;
  }
  .art-stats i {
    height: 6px;
    border-radius: 99px;
    background: linear-gradient(90deg, var(--volt), var(--pink));
    display: block;
  }
  .art-ivs {
    display: flex;
    align-items: center;
    gap: 9px;
    font-size: 11px;
    font-weight: 750;
    color: var(--muted);
    margin-bottom: 12px;
  }
  .art-ivgrid {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 4px;
    flex: 1;
  }
  .art-ivgrid b {
    text-align: center;
    font-family: var(--mono);
    font-size: 12px;
    padding: 4px 0;
    border-radius: 7px;
    background: rgba(255, 210, 63, 0.13);
    color: var(--volt);
    border: 1px solid rgba(255, 210, 63, 0.25);
  }
  .art-moves {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 5px;
  }
  .art-moves span {
    font-size: 11.5px;
    font-weight: 650;
    padding: 6px 8px;
    border-radius: 9px;
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid var(--line);
    color: var(--text-2);
  }
  .art-moves span.empty {
    color: var(--muted);
    border-style: dashed;
    text-align: center;
  }
  .land-foot {
    grid-column: 1 / -1;
    display: flex;
    justify-content: center;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 11.5px;
    color: var(--muted);
    padding-top: 16px;
    text-align: center;
  }

  /* ---------- 应用外壳 ---------- */
  .shell {
    flex: 1;
    display: grid;
    grid-template-columns: 212px minmax(0, 1fr);
    gap: 0;
    width: 100%;
    max-width: 1500px;
    margin: 0 auto;
    padding: 0 22px;
  }
  .side {
    position: sticky;
    top: 64px;
    align-self: start;
    height: calc(100vh - 64px);
    padding: 22px 14px 18px 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .nav {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .nav-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 11px;
    border-radius: 13px;
    text-align: left;
    color: var(--text-2);
    border: 1px solid transparent;
    transition:
      background 0.12s ease,
      color 0.12s ease,
      border-color 0.12s ease;
    position: relative;
  }
  .nav-item:hover {
    background: rgba(255, 255, 255, 0.05);
    color: var(--text);
  }
  .nav-item.active {
    background: linear-gradient(180deg, rgba(255, 210, 63, 0.15), rgba(255, 210, 63, 0.06));
    border-color: rgba(255, 210, 63, 0.4);
    color: var(--text);
  }
  .nav-glyph {
    width: 32px;
    height: 32px;
    flex: none;
    border-radius: 10px;
    display: grid;
    place-items: center;
    background: var(--panel-3);
    font-size: 14px;
    font-weight: 800;
    color: var(--text-2);
  }
  .nav-item.active .nav-glyph {
    background: var(--volt);
    color: #241a00;
  }
  .nav-txt {
    display: flex;
    flex-direction: column;
    line-height: 1.25;
  }
  .nav-txt b {
    font-size: 14.5px;
    font-weight: 750;
  }
  .nav-txt em {
    font-style: normal;
    font-size: 10.5px;
    color: var(--muted);
  }
  .nav-badge {
    margin-left: auto;
    background: rgba(255, 107, 107, 0.2);
    color: #ffadad;
    border-radius: 99px;
    font-size: 11px;
    font-weight: 750;
    padding: 1px 7px;
  }
  .side-foot {
    margin-top: auto;
    padding: 12px;
    background: rgba(28, 24, 48, 0.6);
    border: 1px solid var(--line);
    border-radius: 13px;
  }
  .save-ok {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 12px;
    font-weight: 700;
    color: var(--text-2);
  }
  .ok-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--green);
    box-shadow: 0 0 0 3px rgba(124, 224, 122, 0.18);
  }
  .side-foot p {
    margin: 7px 0 0;
    font-size: 11px;
    line-height: 1.55;
    color: var(--muted);
  }
  .content {
    min-width: 0;
    padding: 20px 0 46px 10px;
  }
  .page-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;
  }
  .crumb {
    font-size: 11.5px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--muted);
    margin-bottom: 2px;
  }
  .crumb span {
    opacity: 0.5;
    margin: 0 3px;
  }
  .page-head h1 {
    margin: 0;
    font-size: clamp(23px, 2.6vw, 30px);
    font-weight: 850;
    letter-spacing: 0.01em;
    line-height: 1.2;
  }
  .page-meta {
    padding-bottom: 4px;
  }
  .tabbar {
    display: none;
  }

  /* 拖拽遮罩 */
  .drop-veil {
    position: fixed;
    inset: 0;
    z-index: 200;
    background: rgba(10, 8, 20, 0.82);
    backdrop-filter: blur(8px);
    display: grid;
    place-items: center;
    pointer-events: none;
  }
  .drop-box {
    border: 2px dashed var(--volt);
    border-radius: 24px;
    padding: 38px 54px;
    text-align: center;
    background: rgba(255, 210, 63, 0.08);
    display: flex;
    flex-direction: column;
    gap: 6px;
    align-items: center;
  }
  .drop-ico {
    font-size: 34px;
    color: var(--volt);
    font-weight: 800;
  }
  .drop-box b {
    font-size: 19px;
  }
  .drop-box span {
    font-size: 13px;
    color: var(--muted);
  }

  /* toast */
  .toasts {
    position: fixed;
    right: 18px;
    bottom: 18px;
    z-index: 300;
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: min(380px, calc(100vw - 36px));
  }
  .toast {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    padding: 10px 13px;
    border-radius: 12px;
    background: #26204a;
    border: 1px solid var(--line-strong);
    font-size: 13px;
    font-weight: 600;
    box-shadow: var(--shadow);
    animation: toastIn 0.22s ease;
    line-height: 1.45;
  }
  .toast span {
    font-weight: 850;
  }
  .toast.ok span {
    color: var(--green);
  }
  .toast.warn {
    border-color: rgba(255, 210, 63, 0.45);
  }
  .toast.warn span {
    color: var(--volt);
  }
  .toast.err {
    border-color: rgba(255, 107, 107, 0.5);
  }
  .toast.err span {
    color: var(--red);
  }
  @keyframes toastIn {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }

  /* ---------- 响应式 ---------- */
  @media (max-width: 1180px) {
    .fc-name {
      max-width: 160px;
    }
    .brand-name span {
      display: none;
    }
  }
  @media (max-width: 980px) {
    .landing {
      grid-template-columns: 1fr;
    }
    .hero-art {
      display: none;
    }
    .shell {
      grid-template-columns: 1fr;
      padding: 0 16px;
    }
    .side {
      display: none;
    }
    .content {
      padding: 16px 0 96px;
    }
    .tabbar {
      display: flex;
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 60;
      background: rgba(18, 15, 31, 0.94);
      backdrop-filter: blur(16px);
      border-top: 1px solid var(--line);
      padding: 6px 8px calc(6px + env(safe-area-inset-bottom, 0px));
      justify-content: space-around;
      gap: 2px;
    }
    .tabbar button {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      padding: 5px 2px;
      border-radius: 12px;
      color: var(--muted);
      position: relative;
      max-width: 96px;
    }
    .tb-glyph {
      width: 30px;
      height: 26px;
      display: grid;
      place-items: center;
      border-radius: 9px;
      font-size: 15px;
      font-weight: 800;
    }
    .tb-label {
      font-size: 10.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .tabbar button.active {
      color: var(--volt);
    }
    .tabbar button.active .tb-glyph {
      background: rgba(255, 210, 63, 0.16);
    }
    .tb-badge {
      position: absolute;
      top: 3px;
      right: calc(50% - 20px);
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--red);
    }
    .toasts {
      bottom: 86px;
      right: 12px;
    }
  }
  @media (max-width: 760px) {
    .topbar {
      height: 56px;
      padding: 0 12px;
      gap: 8px;
    }
    .bolt {
      width: 32px;
      height: 32px;
      border-radius: 10px;
    }
    .brand-name {
      font-size: 14px;
    }
    .brand-sub {
      display: none;
    }
    .file-chip {
      display: none;
    }
    .top-actions {
      gap: 4px;
    }
    .seg {
      height: 32px;
      padding: 2px;
    }
    .seg button {
      padding: 0 7px;
      font-size: 11px;
    }
    .undo-btn {
      display: none;
    }
    .btn-load {
      height: 32px;
      padding: 0 8px;
      font-size: 12px;
    }
    .dl-btn {
      height: 32px;
      padding: 0 10px;
      font-size: 12.5px;
    }
    .page-head {
      margin-bottom: 12px;
    }
    .page-meta {
      display: none;
    }
    .content {
      padding-top: 12px;
    }
    .hero-cta .btn-lg {
      width: 100%;
    }
    .feature-row {
      grid-template-columns: 1fr;
    }
    .landing {
      padding-top: 22px;
    }
  }
  @media (max-width: 420px) {
    .brand-name {
      font-size: 13px;
    }
    .dl-btn span {
      display: none;
    }
    .dl-btn {
      padding: 0 11px;
    }
  }
</style>
