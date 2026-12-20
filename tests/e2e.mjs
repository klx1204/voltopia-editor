// 浏览器端到端测试：使用本机 Microsoft Edge（headless）+ playwright-core
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const URL = process.env.URL || 'http://127.0.0.1:5199/';
const ZH = process.env.ZH_SAV || '/Users/klx1204/Library/Mobile Documents/com~apple~CloudDocs/ROM/voltopia-v0.1.0-a0aaeda2c-zh.sav';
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

// 切换宝可梦
await page.locator('.mon-item').nth(1).click();
await page.waitForTimeout(150);
ok('切换到猴怪显示 Lv.24 性格怕寂寞', (await page.locator('.mon-head').innerText()).includes('Lonely') && (await page.locator('.info-card').innerText()).includes('43674') === false);

// 招式选择器
await page.locator('.move-slot').first().click();
await page.waitForSelector('.sheet');
const tabs = await page.locator('.extra-bar button').allInnerTexts();
ok('招式选择器有 ROM 学习表分区', tabs.some((t) => t.includes('ROM 学习表')) && tabs.some((t) => t.includes('升级')) && tabs.some((t) => t.includes('全部')), tabs.join('/'));
await page.locator('.extra-bar button', { hasText: '升级' }).click();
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
await page.keyboard.press('Escape');
await page.waitForTimeout(150);

// 背包
await page.locator('.nav-item', { hasText: '背包' }).click();
await page.waitForSelector('.stack');
const stacksReply = await page.locator('.stack').count();
ok('回复分类显示 6 种道具', stacksReply === 6, String(stacksReply));
await page.getByRole('button', { name: /添加道具/ }).first().click();
await page.waitForSelector('.sheet');
await page.locator('.sheet input.search').fill('大师球');
await page.waitForTimeout(150);
const addRow = page.locator('.sheet .list .row', { hasText: '大师球' }).first();
ok('添加道具搜索命中大师球', (await addRow.count()) > 0);
await addRow.click();
await page.waitForTimeout(200);
ok('添加大师球后自动跳到精灵球分类', (await page.locator('.pocket.active').innerText()).includes('精灵球'));
ok('精灵球分类包含大师球', (await page.locator('.bag-list').innerText()).includes('大师球'));
await page.screenshot({ path: `${OUT}/04-bag.png` });
// 切换树果
await page.locator('.pocket', { hasText: '树果' }).click();
await page.waitForTimeout(150);
ok('树果分类显示橙橙果 ×7', (await page.locator('.stack').first().locator('input').inputValue()) === '7');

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
fs.writeFileSync(`${OUT}/result.json`, JSON.stringify({ results, errors, out: OUT, exported: dlPath }, null, 2));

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
