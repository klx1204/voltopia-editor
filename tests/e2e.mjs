// 浏览器端到端测试：使用本机 Microsoft Edge（headless）+ playwright-core
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const URL = process.env.URL || 'http://127.0.0.1:5199/';
const ZH = process.env.ZH_SAV || '/Users/klx1204/Library/Mobile Documents/com~apple~CloudDocs/ROM/voltopia-v0.1.0-a0aaeda2c-zh.sav';
const SRM = process.env.ZH_SRM || '/Users/klx1204/Library/Mobile Documents/com~apple~CloudDocs/ROM/voltopia-v0.1.0-a0aaeda2c-zh.srm';
const OUT = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'voltopia-e2e-'));
const EDGE = '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';
const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERR ' + e.message));
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond, extra }); console.log((cond ? 'PASS' : 'FAIL'), name, extra); };

await page.goto(URL, { waitUntil: 'networkidle' });
await page.screenshot({ path: `${OUT}/01-landing.png` });
await page.setInputFiles('input[type=file]', ZH);
await page.waitForSelector('.mon-item');
ok('载入存档并显示 6 只队伍', (await page.locator('.mon-item').count()) === 6);
ok('初始金钱/ID/性格数值正确', (await page.locator('.info-card .kv b').first().innerText()).includes('39594'));
// 中文昵称：读取 / 编辑
ok('读取队伍中文昵称', (await page.locator('.mon-item').first().innerText()).includes('妙蛙种子'));
const nickInput = page.locator('.mon-head input[placeholder*="中文昵称"]').first();
ok('昵称输入框显示当前昵称', (await nickInput.inputValue()) === '妙蛙种子');
await nickInput.fill('小智');
await nickInput.press('Tab');
await page.waitForTimeout(250);
ok('修改中文昵称后队伍列表同步', (await page.locator('.mon-item').first().innerText()).includes('小智'));
// 昵称恢复默认种族名
await page.getByRole('button', { name: /默认名/ }).first().click();
await page.waitForTimeout(200);
ok('昵称一键恢复默认种族名', (await nickInput.inputValue()) === '皮皮');
// 特性切换
const abilityBtns = page.locator('.mon-head .ability-list button');
ok('特性槽按钮显示 3 个', (await abilityBtns.count()) === 3);
await abilityBtns.nth(0).click();
await page.waitForTimeout(150);
ok('切换皮皮特性到槽 1（迷人之躯）', (await abilityBtns.nth(0).getAttribute('class'))?.includes('btn-primary'));
await abilityBtns.nth(1).click();
await page.waitForTimeout(100);


// 6V
await page.getByRole('button', { name: '6V', exact: true }).click();
await page.waitForTimeout(200);
const ivInputs = page.locator('.stat-table .s-iv input[type=number]');
const ivs = await ivInputs.evaluateAll((els) => els.map((e) => e.value));
ok('6V 按钮把六项个体值设为 31', ivs.join(',') === '31,31,31,31,31,31', ivs.join(','));
ok('能力值按 6V 重算（皮皮攻击 17→20）', (await page.locator('.stat-table .stat-row').nth(2).locator('.s-cur').innerText()).includes('20'));

// 5V+0攻
await page.getByRole('button', { name: /5V \+ 0/ }).click();
await page.waitForTimeout(150);
const ivs2 = await ivInputs.evaluateAll((els) => els.map((e) => e.value));
ok('5V+0攻 设置正确', ivs2.join(',') === '31,0,31,31,31,31', ivs2.join(','));
await page.getByRole('button', { name: /252 速 \/ 252 特攻/ }).click();
await page.waitForTimeout(150);
const evsQuick = await page.locator('.stat-table .s-ev input[type=number]').evaluateAll((els) => els.map((e) => e.value));
ok('252速+252特攻快捷设置正确', evsQuick.join(',') === '0,0,0,252,252,0', evsQuick.join(','));
// EV 总和超过 510 时仍可输入（只报错不锁死）
const evInputs = page.locator('.stat-table .s-ev input[type=number]');
await evInputs.nth(1).fill('252'); await evInputs.nth(1).press('Tab'); await page.waitForTimeout(120);
await evInputs.nth(2).fill('252'); await evInputs.nth(2).press('Tab'); await page.waitForTimeout(120);
const evsOver = await evInputs.evaluateAll((els) => els.map((e) => e.value));
ok('EV 总和 756 仍可输入未锁死', evsOver.join(',') === '0,252,252,252,252,0' && !(await evInputs.nth(3).isDisabled()), evsOver.join(','));
ok('EV 超 510 显示红色错误提示', (await page.locator('.stat-card .section-title .pill').first().getAttribute('class'))?.includes('pill-red'));
await page.getByRole('button', { name: /清空努力值/ }).click();
await page.waitForTimeout(150);

// 切换宝可梦
await page.locator('.mon-item').nth(1).click();
await page.waitForTimeout(150);
ok('切换到猴怪显示 Lv.24 性格怕寂寞', (await page.locator('.mon-head').innerText()).includes('Lonely') && (await page.locator('.info-card').innerText()).includes('43674') === false);

// 招式选择器
await page.locator('.move-slot').first().click();
await page.waitForSelector('.sheet');
const tabs = await page.locator('.extra-bar button').allInnerTexts();
ok('招式选择器有合法/升级/技能机/全部分区且无蛋招式', tabs.some((t) => t.includes('合法')) && tabs.some((t) => t.includes('升级')) && !tabs.some((t) => t.includes('蛋')) && tabs.some((t) => t.includes('技能机')) && tabs.some((t) => t.includes('全部')), tabs.join('/'));
await page.locator('.extra-bar button', { hasText: '升级招式' }).click();
await page.waitForTimeout(150);
const listText = await page.locator('.sheet .list').innerText();
ok('升级招式列表包含等级', /Lv\.\d+/.test(listText));
await page.screenshot({ path: `${OUT}/02-move-picker.png` });
// 搜索并选择招式
await page.locator('.sheet input.search').fill('Low');
await page.waitForTimeout(150);
const rowCount = await page.locator('.sheet .list .row:not(.clear-row)').count();
ok('招式搜索有结果（Low）', rowCount > 0, String(rowCount));
await page.screenshot({ path: `${OUT}/03-move-search.png` });
// 第二排分类应为全部 / 物理 / 特殊 / 变化
const catChips = (await page.locator('.sheet .filters .chip').allInnerTexts()).map((x) => x.replace(/\s*\d+$/, '').trim());
ok('招式分类第二排为全部/物理/特殊/变化', catChips.join(',') === '全部,物理,特殊,变化', catChips.join(','));
await page.locator('.sheet .filters .chip', { hasText: '物理' }).click();
await page.waitForTimeout(120);
const physOnly = await page.locator('.sheet .list .row:not(.clear-row) .row-sub').allInnerTexts();
ok('按物理分类筛选后只显示物理招式', physOnly.length > 0 && physOnly.every((t) => t.includes('· 物理')), String(physOnly.length));
await page.locator('.sheet .head button[aria-label="关闭"]').click();
await page.waitForTimeout(150);
// 皮卡丘：搭档形态特性应为 静电/避雷针（不是“无”）
await page.locator('.mon-item').nth(5).click();
await page.waitForTimeout(150);
const pikaAbilities = await page.locator('.mon-head .ability-list').innerText();
ok('搭档皮卡丘特性显示静电/避雷针且不含无', pikaAbilities.includes('静电') && pikaAbilities.includes('避雷针') && !pikaAbilities.includes('无'), pikaAbilities.replace(/\n/g, ' '));
// 技能机来源只显示一列且不与右侧重复
await page.locator('.move-slot').first().click();
await page.waitForSelector('.sheet');
await page.locator('.extra-bar button', { hasText: '技能机（' }).click();
await page.waitForTimeout(150);
const tmFirstRow = page.locator('.sheet .list .row:not(.clear-row)').first();
ok('技能机招式行右侧只有单列来源', (await tmFirstRow.locator('.row-right').count()) === 0 && (await tmFirstRow.locator('.badge').innerText()).startsWith('技能机 '), (await tmFirstRow.locator('.badge').innerText()));
await page.locator('.sheet .head button[aria-label="关闭"]').click();
await page.waitForTimeout(150);
// 给搭档皮卡丘第 4 招选择“蹭蹭脸颊”，写回应为 ROM 内部编号 606（不是官方 #609 死亡之翼）
await page.locator('.move-slot').nth(3).click();
await page.waitForSelector('.sheet');
await page.locator('.sheet input.search').fill('蹭蹭脸颊');
await page.waitForTimeout(150);
const nuzzleRow = page.locator('.sheet .list .row:not(.clear-row)', { hasText: '蹭蹭脸颊' }).first();
ok('招式搜索可找到蹭蹭脸颊', (await nuzzleRow.count()) > 0);
await nuzzleRow.click();
await page.waitForTimeout(200);
ok('皮卡丘第 4 招显示为蹭蹭脸颊', (await page.locator('.move-slot').nth(3).innerText()).includes('蹭蹭脸颊') && !(await page.locator('.move-slot').nth(3).innerText()).includes('死亡之翼'));

// 背包
await page.locator('.nav-item', { hasText: '背包' }).click();
await page.waitForSelector('.stack');
const stacksReply = await page.locator('.stack').count();
ok('回复分类显示 6 种道具', stacksReply === 6, String(stacksReply));
// 回复口袋添加道具只应出现回复道具
await page.locator('.bag-head .btn-primary').click();
await page.waitForSelector('.sheet');
await page.locator('.sheet input.search').fill('大师球');
await page.waitForTimeout(150);
ok('回复口袋添加道具不显示精灵球', (await page.locator('.sheet .list .row:not(.clear-row)').count()) === 0);
await page.keyboard.press('Escape');
await page.waitForTimeout(120);
// 精灵球口袋添加道具
await page.locator('.pocket', { hasText: '精灵球' }).click();
await page.waitForTimeout(120);
await page.locator('.bag-head .btn-primary').click();
await page.waitForSelector('.sheet');
await page.locator('.sheet input.search').fill('大师球');
await page.waitForTimeout(150);
const addRow = page.locator('.sheet .list .row', { hasText: '大师球' }).first();
ok('精灵球口袋添加道具搜索命中大师球', (await addRow.count()) > 0);
await addRow.click();
await page.waitForTimeout(200);
ok('添加大师球后保持在精灵球分类', (await page.locator('.pocket.active').innerText()).includes('精灵球'));
ok('精灵球分类包含大师球', (await page.locator('.bag-list').innerText()).includes('大师球'));
await page.screenshot({ path: `${OUT}/04-bag.png` });
// 超级石口袋只能添加超级石
await page.locator('.pocket', { hasText: '超级石' }).click();
await page.waitForTimeout(120);
await page.locator('.bag-head .btn-primary').click();
await page.waitForSelector('.sheet');
await page.locator('.sheet input.search').fill('大师球');
await page.waitForTimeout(120);
ok('超级石口袋添加道具不显示大师球', (await page.locator('.sheet .list .row:not(.clear-row)').count()) === 0);
await page.locator('.sheet input.search').fill('妙蛙花');
await page.waitForTimeout(120);
ok('超级石口袋添加道具可搜索妙蛙花进化石', (await page.locator('.sheet .list .row:not(.clear-row)').count()) > 0);
await page.keyboard.press('Escape');
await page.waitForTimeout(120);
// 全部口袋可看/添加全部
await page.locator('.pocket', { hasText: '全部' }).first().click();
await page.waitForTimeout(120);
ok('全部口袋包含普通道具与精灵球', (await page.locator('.bag-list').innerText()).includes('大师球') && (await page.locator('.bag-list').innerText()).includes('伤药'));
await page.locator('.bag-head .btn-primary').click();
await page.waitForSelector('.sheet');
await page.locator('.sheet input.search').fill('大师球');
await page.waitForTimeout(120);
ok('全部口袋添加道具可显示全部道具', (await page.locator('.sheet .list .row:not(.clear-row)').count()) > 0);
await page.keyboard.press('Escape');
await page.waitForTimeout(120);
// 切换树果
await page.locator('.pocket', { hasText: '树果' }).click();
await page.waitForTimeout(150);
ok('树果分类显示橙橙果 ×7', (await page.locator('.stack').first().locator('input').inputValue()) === '7');
// 招式学习器口袋
await page.locator('.pocket', { hasText: '招式学习器' }).click();
await page.waitForTimeout(150);
ok('技能机口袋列出 280 个技能机位', (await page.locator('.tm-row').count()) === 280);
ok('技能机口袋显示已持有一般 7 个等条目', (await page.locator('.tm-row.owned').count()) === 14);
await page.locator('.tm-row').filter({ hasText: '十万伏特' }).click();
await page.waitForTimeout(150);
ok('点击可添加十万伏特技能机', (await page.locator('.tm-row.owned').count()) === 15);
await page.screenshot({ path: `${OUT}/04b-tm-pocket.png` });
// 宝物分类
await page.locator('.pocket', { hasText: '宝物' }).click();
await page.waitForTimeout(150);
ok('宝物口袋显示大蘑菇', (await page.locator('.bag-list').innerText()).includes('大蘑菇'));

// 盒子
await page.locator('.nav-item', { hasText: '盒子' }).click();
await page.waitForSelector('.slot-card');
ok('盒子 1 共 20 个槽位', (await page.locator('.slot-card').count()) === 20);
ok('盒子只显示占位列表里的 4 只', (await page.locator('.slot-card.filled').count()) === 4);
ok('盒子首位为皮皮 Lv.13', (await page.locator('.slot-card').first().innerText()).includes('皮皮') && (await page.locator('.slot-card').first().innerText()).includes('Lv.13'));
await page.locator('.slot-card').nth(1).click();
await page.waitForTimeout(150);
ok('第二位小拳石带闪光标记', (await page.locator('.box-editor .be-title').innerText()).includes('闪光'));
ok('第四位是闪光暴鲤龙 Lv.20', (await page.locator('.slot-card.filled').nth(3).innerText()).includes('暴鲤龙') && (await page.locator('.slot-card.filled').nth(3).innerText()).includes('Lv.20'));
const boxNick = page.locator('.box-editor input[placeholder*="中文昵称"]').first();
ok('盒子昵称显示为小拳石', (await boxNick.inputValue()) === '小拳石');
await boxNick.fill('小拳石王');
await boxNick.press('Tab');
await page.waitForTimeout(400);
ok('盒子昵称修改生效', (await boxNick.inputValue()) === '小拳石王');

await page.screenshot({ path: `${OUT}/05-boxes.png` });
// 盒子 6V
await page.locator('.box-editor').getByRole('button', { name: '6V', exact: true }).click();
await page.waitForTimeout(150);
const boxIvs = await page.locator('.box-editor .s-iv input[type=number]').evaluateAll((els) => els.map((e) => e.value));
ok('盒子 6V 生效', boxIvs.join(',') === '31,31,31,31,31,31', boxIvs.join(','));
// 在空的第 5 位新建一只宝可梦，占位列表应追加 5
await page.locator('.slot-card').nth(4).click();
await page.waitForTimeout(150);
await page.getByRole('button', { name: /在此新建宝可梦/ }).click();
await page.waitForTimeout(250);
ok('在空格新建后盒子有 5 只', (await page.locator('.slot-card.filled').count()) === 5);
ok('新宝可梦默认是 Lv.5 伊布', (await page.locator('.box-editor .be-title').innerText()).includes('伊布') && (await page.locator('.box-editor .be-grid input[type=number]').first().inputValue()) === '5');
await page.screenshot({ path: `${OUT}/05b-boxes-new.png` });
// 盒子新宝可梦可选地区形态：新建洗翠风速狗
await page.locator('.slot-card').nth(5).click();
await page.waitForTimeout(120);
await page.locator('.empty-create-row .picker-btn').click();
await page.waitForSelector('.sheet');
await page.locator('.sheet input.search').fill('风速狗');
await page.waitForTimeout(120);
await page.locator('.sheet .list .row', { hasText: '风速狗' }).first().click();
await page.waitForTimeout(150);
const formSel = page.locator('.empty-create-row select');
ok('选择风速狗后出现形态选择', await formSel.count() === 1);
await formSel.selectOption('1');
await page.getByRole('button', { name: /在此新建宝可梦/ }).click();
await page.waitForTimeout(200);
ok('新建洗翠风速狗成功', (await page.locator('.box-editor .be-title').innerText()).includes('风速狗') && (await page.locator('.box-editor .be-title').innerText()).includes('洗翠风速狗'));
const boxAbilityBtns = page.locator('.box-editor .ability-list button');
ok('盒子特性槽按钮显示 3 个', (await boxAbilityBtns.count()) === 3);
await boxAbilityBtns.nth(2).click();
await page.waitForTimeout(150);
ok('盒子切换隐藏特性生效', (await boxAbilityBtns.nth(2).getAttribute('class'))?.includes('btn-primary'));
await page.getByRole('button', { name: /默认名/ }).last().click();
await page.waitForTimeout(150);
ok('盒子昵称可恢复默认种族名', (await page.locator('.box-editor input[placeholder*="中文昵称"]').first().inputValue()) === '风速狗');
await page.screenshot({ path: `${OUT}/05c-boxes-form.png` });


// 训练家
await page.locator('.nav-item', { hasText: '训练家' }).click();
await page.waitForSelector('.mc-input');
await page.getByRole('button', { name: '999,999', exact: true }).click();
await page.waitForTimeout(150);
ok('金钱快捷 999,999 生效', (await page.locator('.mc-input').inputValue()) === '999999');
await page.screenshot({ path: `${OUT}/06-trainer.png` });

// 校验
await page.locator('.nav-item', { hasText: '校验' }).click();
await page.waitForSelector('.checks-head');
ok('校验页无错误', (await page.locator('.stat-strip .strip-card.bad .strip-n').innerText()) === '0');

// 导出
const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.dl-btn').click()]);
const dlPath = `${OUT}/exported.sav`;
await download.saveAs(dlPath);
ok('导出文件名为 *_EDITED.sav', download.suggestedFilename().endsWith('_EDITED.sav'), download.suggestedFilename());
ok('导出文件为 131072 字节', fs.statSync(dlPath).size === 131072, String(fs.statSync(dlPath).size));
const exportedRaw = fs.readFileSync(dlPath);
const pikachuOff = 0x2009 + 0x606 + 5 * 0x3f;
const exportedFourthMove = exportedRaw[pikachuOff + 6 + 3 * 2] | (exportedRaw[pikachuOff + 6 + 3 * 2 + 1] << 8);
ok('导出存档中皮卡丘第 4 招为内部编号 606（蹭蹭脸颊）', exportedFourthMove === 606, String(exportedFourthMove));
fs.writeFileSync(`${OUT}/result.json`, JSON.stringify({ results, errors, out: OUT, exported: dlPath }, null, 2));

// .srm 导入（导出仍为 .sav）
if (fs.existsSync(SRM)) {
  const pSrm = await ctx.newPage();
  await pSrm.goto(URL, { waitUntil: 'networkidle' });
  await pSrm.setInputFiles('input[type=file]', SRM);
  await pSrm.waitForSelector('.mon-item');
  ok('.srm 存档可正常导入', (await pSrm.locator('.mon-head').innerText()).includes('皮卡丘') && (await pSrm.locator('.mon-item').filter({ hasText: '皮卡丘' }).count()) === 1 && (await pSrm.locator('.mon-item').filter({ hasText: '空槽位' }).count()) === 5);
  const [dlSrm] = await Promise.all([pSrm.waitForEvent('download'), pSrm.locator('.dl-btn').click()]);
  ok('.srm 导入后导出为 *_EDITED.sav', dlSrm.suggestedFilename().endsWith('_EDITED.sav'), dlSrm.suggestedFilename());
  await pSrm.close();
}

// 响应式截图
for (const [name, w, h] of [['mobile-390x844', 390, 844], ['mobile-landscape-844x390', 844, 390], ['tablet-768x1024', 768, 1024], ['tablet-landscape-1024x768', 1024, 768]]) {
  const p2 = await ctx.newPage();
  await p2.setViewportSize({ width: w, height: h });
  await p2.goto(URL, { waitUntil: 'networkidle' });
  await p2.setInputFiles('input[type=file]', ZH);
  await p2.waitForSelector('.mon-item');
  await p2.waitForTimeout(300);
  const overflow = await p2.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(`响应式 ${name} 无横向溢出`, overflow <= 1, `overflow=${overflow}`);
  await p2.screenshot({ path: `${OUT}/r-${name}-party.png` });
  if (w < 980) {
    await p2.locator('.tabbar button', { hasText: '背包' }).click();
  } else {
    await p2.locator('.nav-item', { hasText: '背包' }).click();
  }
  await p2.waitForTimeout(300);
  const overflow2 = await p2.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(`响应式 ${name} 背包无横向溢出`, overflow2 <= 1, `overflow=${overflow2}`);
  await p2.screenshot({ path: `${OUT}/r-${name}-bag.png` });
  await p2.close();
}

ok('无控制台/页面错误', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed, artifacts: ${OUT}`);
if (failed.length) process.exit(1);
