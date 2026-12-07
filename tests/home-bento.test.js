/* 首頁 Bento 版：主角格／造訪格／補滿最後一排、篩選與搜尋、我的最愛、加入主畫面
   統計端點與 GitHub Pages 在測試環境都連不到，一律攔下來。 */
const { chromium } = require('playwright-core');
const { LOGIN, chromePath } = require('./env');
let pass = 0, fail = 0;
function ok(n, c, d){ if(c){pass++;console.log('  ✓',n+(d?'  → '+d:''));} else {fail++;console.log('  ✗ FAIL:',n+(d?'  → '+d:''));} }

const STATS = { visits: 1284, apps: { 'case-marker': 128, 'live-poll': 25, 'dental-trauma-guide': 41,
  'pdf-toolbox': 96, 'endo-ppt-generator': 30, 'dentfigure': 12, 'short-link': 8 } };
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const LINE = IOS.replace('Safari/604.1', 'Safari Line/14.0.0');
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: IOS };

/* stats：物件＝每次都回它；null＝一律連不上；函式＝依請求參數決定（回 null 代表這次連不上）
   seen：有給的話，記下每次送出的參數（不含 callback） */
async function newCtx(browser, { stats = STATS, opts = {}, prefs = {}, init, seen } = {}){
  const ctx = await browser.newContext(opts);
  let live = false; // 第一次載入（清 localStorage 之前）不算
  await ctx.route('https://script.google.com/**', async route => {
    const u = new URL(route.request().url());
    const params = Object.fromEntries([...u.searchParams].filter(([k]) => k !== 'callback'));
    if (live && seen) seen.push(params);
    const data = typeof stats === 'function' ? stats(params) : stats;
    if (!data) return route.abort();
    await route.fulfill({ contentType: 'text/javascript', body: `${u.searchParams.get('callback')}(${JSON.stringify(data)});` });
  });
  // 開啟 App 的新分頁不用真的載入工具（它們有自己的測試）
  await ctx.route('**/apps/**', r => r.fulfill({ contentType: 'text/html', body: '<title>stub</title>' }));
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.on('pageerror', e => { fail++; console.log('  ✗ PAGE ERROR:', e.message); });
  await page.goto(LOGIN);
  await page.evaluate(p => {
    localStorage.clear();
    localStorage.setItem('nckuh_endo_authed', '1');
    Object.entries(p).forEach(([k, v]) => localStorage.setItem(k, v));
  }, prefs);
  live = true;
  await page.reload();
  await page.waitForSelector('.app-card');
  await page.waitForTimeout(stats ? 500 : 900);
  return { ctx, page };
}

const featureSlug = p => p.$eval('.tile.feature .app-hits', e => e.dataset.slug);
const shown = (p, sel) => p.$eval(sel, e => getComputedStyle(e).display !== 'none').catch(() => false);

/* 中間有沒有空洞：除了最後一排，每一列的磚塊寬度加總要等於整列
   （建置中那格只佔一格，最後一排可以沒排滿） */
const holes = p => p.evaluate(() => {
  const g = document.getElementById('appGroups');
  const gr = g.getBoundingClientRect();
  const tiles = [...g.children].map(t => t.getBoundingClientRect());
  const tops = [...new Set(tiles.map(r => Math.round(r.top)))].sort((a, b) => a - b);
  const bad = [];
  tops.slice(0, -1).forEach(t => {
    // 主角格跨兩列：凡是蓋到這一列的磚塊都算進來
    const covering = tiles.filter(r => r.top <= t + 1 && r.bottom > t + 2);
    const w = covering.reduce((s, r) => s + r.width, 0);
    const gap = parseFloat(getComputedStyle(g).columnGap) * (covering.length - 1);
    if (Math.abs(w + gap - gr.width) > 2) bad.push(`y=${t} 寬 ${Math.round(w + gap)}/${Math.round(gr.width)}`);
  });
  return bad;
});

(async () => {
  const browser = await chromium.launch({ executablePath: chromePath() });

  /* ───────── 一、便當盒版面 ───────── */
  {
    const { ctx, page } = await newCtx(browser, { opts: { viewport: { width: 1280, height: 900 } } });
    console.log('— 版面（電腦，四欄）—');
    ok('主角格是瀏覽次數最高的 App', await featureSlug(page) === 'case-marker', await featureSlug(page));
    ok('主角格掛「🔥 最多人用」', /最多人用/.test(await page.$eval('.tile.feature', e => e.textContent)));
    ok('主角格顯示大數字 128', /128/.test(await page.$eval('.tile.feature .app-hits', e => e.textContent)));
    ok('造訪格顯示 1,284', (await page.$eval('#statVisits', e => e.textContent)) === '1,284');
    ok('建置中合併成一格「1 個工具建置中」',
       (await page.$$('.tile.wip')).length === 1 && /1 個工具建置中/.test(await page.$eval('.tile.wip', e => e.textContent)));
    ok('除了最後一排都排滿、中間沒有空洞', (await holes(page)).length === 0, (await holes(page)).join('; ') || '無空洞');
    const w = await page.evaluate(() => ({
      wip: document.querySelector('.tile.wip').getBoundingClientRect().width,
      app: document.querySelector('.tile.app-card:not(.wip):not(.feature)').getBoundingClientRect().width }));
    ok('建置中只佔一格（跟一般磚塊一樣寬）', Math.abs(w.wip - w.app) < 1, `${Math.round(w.wip)} / ${Math.round(w.app)}`);
    ok('線條圖示：主角格是 <svg>', !!(await page.$('.tile.feature .app-icon svg')));
    ok('記住最多人用的 App（下次統計回來前先用）',
       await page.evaluate(() => localStorage.getItem('nckuh_endo_hot')) === 'case-marker');
    ok('icon 填 emoji 也照樣顯示', await page.evaluate(() => iconHtml('🚑') === '🚑' && iconHtml('camera').includes('<svg')));
    ok('不認得的代號當文字顯示、不會變成空白 svg', await page.evaluate(() => iconHtml('nope') === 'nope'));
    ok('頁首說明：8 個上線、1 個建置中', /8 個工具上線中 · 1 個建置中/.test(await page.$eval('#heroSub', e => e.textContent)));

    console.log('— 鍵盤：Tab 到磚塊按 Enter 會開啟 —');
    await page.focus('.tile.feature');
    const [np] = await Promise.all([ctx.waitForEvent('page'), page.keyboard.press('Enter')]);
    ok('開到主角格的 App', /case-marker/.test(np.url()), np.url().replace(/^.*\/apps/, 'apps'));
    await np.close();

    console.log('— 篩選 —');
    await page.click('#viewSeg [data-view=mobile]');
    let names = await page.$$eval('.app-card:not(.wip) .app-name', ns => ns.map(n => n.childNodes[0].textContent.trim()));
    ok('手機：只剩五個手機 App', names.length === 5 && names.includes('即時投票') && names.includes('縮網址') && names.includes('生物統計學習導覽') && !names.includes('PDF工具箱'), names.join('、'));
    ok('手機：沒有建置中那格（手機的佔位已換成縮網址）', !(await page.$('.tile.wip')));
    ok('手機：有分類說明', await shown(page, '#viewDesc'));
    ok('手機：整齊排列（沒有主角格）', !(await page.$('.tile.feature')));
    await page.click('#viewSeg [data-view=desktop]');
    names = await page.$$eval('.app-card:not(.wip) .app-name', ns => ns.map(n => n.childNodes[0].textContent.trim()));
    ok('電腦：三個電腦 App', names.length === 3 && names.includes('PDF工具箱'), names.join('、'));
    ok('電腦：建置中只算電腦那格', /1 個工具建置中/.test(await page.$eval('.tile.wip', e => e.textContent)));
    ok('篩選鈕數字：全部 8／手機 5／電腦 3',
       (await page.$$eval('#viewSeg .n', ns => ns.map(n => n.textContent))).slice(0, 3).join() === '8,5,3');
    await page.click('#viewSeg [data-view=all]');

    console.log('— 搜尋 —');
    await page.fill('#appSearch', 'PDF');
    ok('搜 PDF：只剩 PDF工具箱', (await page.$$('.app-card:not(.wip)')).length === 1);
    await page.fill('#appSearch', '不存在的工具zzz');
    ok('搜不到時顯示提示', await shown(page, '#emptyHint'));
    await page.fill('#appSearch', '');
    ok('清空搜尋恢復主角格', !!(await page.$('.tile.feature')));
    await ctx.close();
  }

  /* ───────── 二、統計連不上 ───────── */
  {
    console.log('— 統計連不上：主角格改用最新上架、造訪格拿掉 —');
    const { ctx, page } = await newCtx(browser, { stats: null, opts: { viewport: { width: 1280, height: 900 } } });
    const newest = await page.evaluate(() => NEWEST_SLUG);
    ok('主角格＝最新上架', await featureSlug(page) === newest, newest);
    ok('沒有造訪格', !(await page.$('#statsBar')));
    ok('仍然沒有空洞', (await holes(page)).length === 0, (await holes(page)).join('; ') || '無空洞');
    await ctx.close();

    const r = await newCtx(browser, { stats: null, prefs: { nckuh_endo_hot: 'pdf-toolbox' }, opts: { viewport: { width: 1280, height: 900 } } });
    ok('有記住上次最多人用的 → 先用它當主角格', await featureSlug(r.page) === 'pdf-toolbox');
    await r.ctx.close();
  }

  /* ───────── 二之二、連不上時顯示上次的數字（使用者回報「看不到人次」）───────── */
  {
    const desk = { viewport: { width: 1280, height: 900 } };
    console.log('— 統計成功 → 存下這次的數字 —');
    {
      const { ctx, page } = await newCtx(browser, { opts: desk });
      const c = await page.evaluate(() => JSON.parse(localStorage.getItem('nckuh_endo_stats') || 'null'));
      ok('存了造訪人次與各 App 次數', c && c.visits === 1284 && c.apps['pdf-toolbox'] === 96, JSON.stringify(c).slice(0, 80));
      ok('有記錄時間', c && Math.abs(Date.now() - c.at) < 60000);
      ok('正常時不顯示「上次更新」', !(await page.$('#statsBar .stale')));
      await ctx.close();
    }

    console.log('— 統計連不上、但有上次的數字 —');
    const at = new Date(2026, 11, 2, 14, 30).getTime();
    const cache = JSON.stringify({ at, visits: 999, apps: { 'case-marker': 50, 'pdf-toolbox': 70 } });
    {
      const { ctx, page } = await newCtx(browser, { stats: null, opts: desk, prefs: { nckuh_endo_stats: cache } });
      ok('造訪格還在', !!(await page.$('#statsBar')));
      ok('顯示上次的人次 999', (await page.$eval('#statVisits', e => e.textContent)) === '999');
      const note = await page.$eval('#statsBar', e => e.textContent);
      ok('註明「上次更新」與時間', /上次更新 12\/2 14:30/.test(note), note.replace(/\s+/g, ' '));
      ok('各 App 也顯示上次的瀏覽次數', /瀏覽\s*50\s*次/.test(await page.$eval('.app-hits[data-slug=case-marker]', e => e.textContent)));
      ok('主角格用上次最多人用的', await featureSlug(page) === 'pdf-toolbox');
      ok('中間沒有空洞', (await holes(page)).length === 0, (await holes(page)).join('; ') || '無空洞');
      await ctx.close();
    }

    console.log('— 有上次的數字、這次也連得上 → 換成最新的 —');
    {
      const { ctx, page } = await newCtx(browser, { opts: desk, prefs: { nckuh_endo_stats: cache } });
      ok('人次換成最新的 1,284', (await page.$eval('#statVisits', e => e.textContent)) === '1,284');
      ok('不顯示「上次更新」', !(await page.$('#statsBar .stale')));
      await ctx.close();
    }

    console.log('— 第一次逾時 → 用唯讀請求重試，不重複計數 —');
    {
      const seen = [];
      const { ctx, page } = await newCtx(browser, { opts: desk, seen,
        stats: (q) => q.event === 'visit' ? null : STATS });
      await page.waitForTimeout(500);
      ok('重試成功，顯示最新人次', (await page.$eval('#statVisits', e => e.textContent)) === '1,284');
      ok('visit 只送了一次', seen.filter(q => q.event === 'visit').length === 1, JSON.stringify(seen));
      ok('重試那次不帶 event（只讀、不加一）', seen.some(q => !q.event));
      await ctx.close();
    }

    console.log('— 存的資料壞掉 —');
    {
      const { ctx, page } = await newCtx(browser, { stats: null, opts: desk, prefs: { nckuh_endo_stats: '{壞掉' } });
      ok('首頁照常、沒有造訪格', (await page.$$('.app-card')).length > 0 && !(await page.$('#statsBar')));
      await ctx.close();
    }
  }

  /* ───────── 三、我的最愛 ───────── */
  {
    console.log('— 我的最愛 —');
    const { ctx, page } = await newCtx(browser, { opts: { viewport: { width: 1280, height: 900 } } });
    ok('一開始顯示「怎麼用」提示', /右上角的 ☆/.test(await page.$eval('#favStrip', e => e.textContent)));
    await page.click('.app-card:has-text("PDF工具箱") .fav');
    await page.click('.app-card:has-text("即時投票") .fav');
    ok('星星變成已加入', await page.$eval('.app-card:has-text("PDF工具箱") .fav', e => e.getAttribute('aria-pressed')) === 'true');
    ok('存進 localStorage（依加入順序）',
       await page.evaluate(() => localStorage.getItem('nckuh_endo_favs')) === '["pdf-toolbox","live-poll"]');
    let chips = await page.$$eval('#favStrip .fav-chip', cs => cs.map(c => c.textContent.trim()));
    ok('最上面多一排我的最愛', chips.join() === 'PDF工具箱,即時投票', chips.join('、'));
    ok('篩選鈕「最愛 2」', (await page.$eval('#viewSeg [data-view=fav] .n', e => e.textContent)) === '2');

    await page.reload(); await page.waitForSelector('.app-card'); await page.waitForTimeout(400);
    chips = await page.$$eval('#favStrip .fav-chip', cs => cs.map(c => c.textContent.trim()));
    ok('重新整理後還在', chips.join() === 'PDF工具箱,即時投票');

    const [np] = await Promise.all([ctx.waitForEvent('page'), page.click('#favStrip .fav-chip >> nth=0')]);
    ok('點最愛直接開啟', /pdf-toolbox/.test(np.url()));
    await np.close();

    await page.click('#viewSeg [data-view=fav]');
    const names = await page.$$eval('.app-card:not(.wip) .app-name', ns => ns.map(n => n.childNodes[0].textContent.trim()));
    ok('「我的最愛」篩選只顯示兩個', names.join() === 'PDF工具箱,即時投票', names.join('、'));
    ok('篩選時不重複顯示最愛那一排', await page.$eval('#favStrip', e => e.hidden));
    await page.click('.app-card:has-text("PDF工具箱") .fav');
    await page.click('.app-card:has-text("即時投票") .fav');
    ok('全部移除後顯示空狀態', /還沒有最愛的工具/.test(await page.$eval('#appGroups', e => e.textContent)));
    ok('localStorage 清成空陣列', await page.evaluate(() => localStorage.getItem('nckuh_endo_favs')) === '[]');

    await page.evaluate(() => localStorage.setItem('nckuh_endo_favs', '["已下架的工具","dentfigure","{壞掉'));
    await page.reload(); await page.waitForSelector('.app-card');
    ok('壞掉的資料不會讓首頁掛掉', (await page.$$('.app-card')).length > 0);
    await page.evaluate(() => localStorage.setItem('nckuh_endo_favs', '["已下架的工具","dentfigure"]'));
    await page.reload(); await page.waitForSelector('.app-card'); await page.waitForTimeout(300);
    chips = await page.$$eval('#favStrip .fav-chip', cs => cs.map(c => c.textContent.trim()));
    ok('下架的 App 自動略過', chips.join() === 'DentFigure 臨床組圖', chips.join('、'));

    await page.evaluate(() => localStorage.setItem('nckuh_endo_favs', '[]'));
    await page.reload(); await page.waitForSelector('#favStrip .tip-x');
    await page.click('#favStrip .tip-x');
    await page.reload(); await page.waitForSelector('.app-card'); await page.waitForTimeout(300);
    ok('「怎麼用」提示關掉後不再出現', await page.$eval('#favStrip', e => e.hidden));
    await ctx.close();
  }

  /* ───────── 四、加入主畫面 ───────── */
  {
    console.log('— 電腦版 Chrome —');
    const { ctx, page } = await newCtx(browser, { opts: { viewport: { width: 1280, height: 900 } } });
    ok('頂欄有「加入主畫面」', await shown(page, '#installBtn'));
    ok('電腦不顯示手機提示列', !(await shown(page, '#installTip')));
    await page.click('#installBtn');
    ok('教學框打開', await page.$eval('#installSheet', d => d.open));
    ok('預設選「電腦」', await page.$eval('.plat-tabs [aria-selected=true]', b => b.dataset.plat) === 'desktop');
    ok('只顯示電腦步驟', await shown(page, '.steps[data-plat=desktop]') && !(await shown(page, '.steps[data-plat=ios]')));
    ok('沒有安裝事件時不顯示一鍵按鈕', !(await shown(page, '#oneTapInstall')));
    ok('有列出可單獨加入的工具', /案例標記工具.*牙外傷處置指南/.test(await page.$eval('#pwaAppsNote', e => e.textContent)));
    await page.click('.plat-tabs [data-plat=ios]');
    ok('切到 iPhone 分頁', await shown(page, '.steps[data-plat=ios]') && !(await shown(page, '.steps[data-plat=desktop]')));
    await page.click('#sheetClose');
    ok('× 關閉', !(await page.$eval('#installSheet', d => d.open)));

    console.log('— 瀏覽器給了安裝事件（Android／電腦 Chrome）→ 一鍵加入 —');
    await page.evaluate(() => {
      window.__prompted = 0;
      const e = new Event('beforeinstallprompt', { cancelable: true });
      e.prompt = () => { window.__prompted++; return Promise.resolve(); };
      e.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(e);
    });
    await page.click('#installBtn');
    ok('出現一鍵加入', await shown(page, '#oneTapInstall'));
    await page.click('#oneTapInstall');
    await page.waitForTimeout(200);
    ok('呼叫了瀏覽器的安裝視窗', await page.evaluate(() => window.__prompted) === 1);
    ok('接受後教學框自動關閉', !(await page.$eval('#installSheet', d => d.open)));
    await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    ok('安裝完成有提示', /已加入/.test(await page.$eval('#toast', e => e.textContent)));
    await ctx.close();
  }
  {
    console.log('— iPhone Safari —');
    const { page, ctx } = await newCtx(browser, { opts: PHONE });
    ok('手機顯示「加到桌面」提示列', await shown(page, '#installTip'));
    ok('頁面沒有橫向捲動', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    ok('四顆篩選鈕都在畫面內',
       await page.$eval('#viewSeg', s => s.scrollWidth <= s.clientWidth + 1));
    ok('手機兩欄中間也沒有空洞', (await holes(page)).length === 0, (await holes(page)).join('; ') || '無空洞');
    const mw = await page.evaluate(() => ({
      wip: document.querySelector('.tile.wip').getBoundingClientRect().width,
      app: document.querySelector('.tile.app-card:not(.wip):not(.feature)').getBoundingClientRect().width }));
    ok('手機上建置中也只佔一格', Math.abs(mw.wip - mw.app) < 1, `${Math.round(mw.wip)} / ${Math.round(mw.app)}`);
    await page.click('#installTipGo');
    ok('預設選 iPhone 分頁', await page.$eval('.plat-tabs [aria-selected=true]', b => b.dataset.plat) === 'ios');
    ok('Safari 不顯示 LINE 警告', !(await shown(page, '#inAppWarn')));
    ok('步驟有「加入主畫面」', /加入主畫面/.test(await page.$eval('.steps[data-plat=ios]', e => e.textContent)));
    await page.mouse.click(5, 5); // 點背景
    ok('點背景關閉', !(await page.$eval('#installSheet', d => d.open)));
    await page.click('#installTipClose');
    await page.reload(); await page.waitForSelector('.app-card'); await page.waitForTimeout(300);
    ok('關掉提示列後不再出現', !(await shown(page, '#installTip')));
    ok('頂欄按鈕還在（隨時找得到教學）', await shown(page, '#installBtn'));
    await ctx.close();
  }
  {
    console.log('— 從 LINE 打開 —');
    const { page, ctx } = await newCtx(browser, { opts: { ...PHONE, userAgent: LINE } });
    await page.click('#installTipGo');
    ok('提醒 LINE 內建瀏覽器不能加', await shown(page, '#inAppWarn') && /LINE/.test(await page.$eval('#inAppWarn', e => e.textContent)));
    const href = await page.$eval('#openExternal', a => a.href);
    ok('「用瀏覽器開啟」帶 openExternalBrowser=1', /\?openExternalBrowser=1$/.test(href) && !/index\.html/.test(href), href);
    await ctx.close();
  }
  {
    console.log('— 已經從桌面圖示打開（standalone）—');
    const { page, ctx } = await newCtx(browser, { opts: PHONE,
      init: () => { Object.defineProperty(navigator, 'standalone', { get: () => true }); } });
    ok('不再顯示「加入主畫面」按鈕', !(await shown(page, '#installBtn')));
    ok('不再顯示提示列', !(await shown(page, '#installTip')));
    await ctx.close();
  }

  /* ───────── 五、深色模式與圖示色系 ───────── */
  {
    console.log('— 深色模式：主角格不能整片反白（使用者回報過刺眼）—');
    const { ctx, page } = await newCtx(browser, { opts: { viewport: { width: 1280, height: 900 }, colorScheme: 'dark' } });
    const lum = await page.evaluate(() => {
      // 量背景色的相對亮度（主角格是漸層＋底色，取最後一層底色）
      const L = (el) => {
        const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g).map(Number);
        const f = (c) => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
        return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]);
      };
      return { feat: L(document.querySelector('.tile.feature')), stat: L(document.querySelector('.tile.stat')),
               open: L(document.querySelector('.tile:not(.feature) .app-btn.open')), body: L(document.body) };
    });
    ok('主角格是深色', lum.feat < 0.08, lum.feat.toFixed(3));
    ok('造訪格是深色', lum.stat < 0.08, lum.stat.toFixed(3));
    ok('開啟圓鈕不是亮白', lum.open < 0.1, lum.open.toFixed(3));
    ok('頁面底色是深色', lum.body < 0.02, lum.body.toFixed(3));
    const ics = await page.$$eval('.tile.app-card:not(.wip)', ts => ts.map(t => t.dataset.ic));
    ok('每張磚塊都帶色系代號', ics.length === 8 && ics.every(Boolean) && !ics.includes('emoji'), ics.join(','));
    const colors = await page.$$eval('.tile.app-card:not(.wip):not(.feature) .app-icon', es => es.map(e => getComputedStyle(e).color));
    ok('各 App 圖示顏色不同', new Set(colors).size === colors.length, colors.length + ' 種');
    await ctx.close();
  }

  await browser.close();
  console.log(`\n通過 ${pass}，失敗 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
