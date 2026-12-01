/* 生物統計學習導覽的端到端測試

   v2.1 併入 App 中心時修掉的幾個錯，這裡釘住不讓它回來：
   · 選了一個主題後，側欄的其他主題點不動（重繪後沒重新綁定）
   · 分類標題第一次點不會收合（初始化綁了兩次，切換兩次＝沒變）
   · 搜尋「Kaplan」找不到 Kaplan-Meier（標題沒轉小寫）
   · 「選擇題正確率」把只打開詳解的計算／解釋題也算進分母
   · 生命表題目的欄位空白被 HTML 吃掉，表格對不齊
   另外驗算題目詳解裡的數字（生命表、診斷試驗、OR 信賴區間）——
   改內容時如果算錯，測試會直接指出是哪一格。 */
const { chromium } = require('playwright-core');
const { BASE, LOGIN, chromePath, OUT } = require('./env');
const path = require('path');

const APP = BASE + '/apps/biostat-guide/index.html';
let pass = 0, fail = 0;
function ok(n, c, d){ if(c){pass++;console.log('  ✓',n+(d!==undefined?'  → '+d:''));} else {fail++;console.log('  ✗ FAIL:',n+(d!==undefined?'  → '+d:''));} }

async function newCtx(browser, opts = {}){
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, ...opts });
  // 首頁統計連不到 Google，一律攔掉
  await ctx.route('https://script.google.com/**', r =>
    r.fulfill({ status: 200, contentType: 'text/javascript', body: 'void 0;' }));
  return ctx;
}
async function authedPage(ctx){
  const p = await ctx.newPage();
  await p.goto(LOGIN);
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('nckuh_endo_authed', '1'); });
  return p;
}
const title = p => p.$eval('.c-title', e => e.textContent).catch(() => '(歡迎頁)');
const topicCount = p => p.$$eval('#nav .topic-btn', a => a.length);

(async () => {
  const browser = await chromium.launch({ executablePath: chromePath() });

  console.log('— 登入保護 —');
  {
    const ctx = await newCtx(browser);
    const p = await ctx.newPage();
    await p.goto(APP);
    await p.waitForURL(u => !/biostat-guide/.test(u.toString()), { timeout: 5000 }).catch(() => {});
    ok('沒登入直開工具頁會被導回登入頁', !/biostat-guide/.test(p.url()), p.url().replace(BASE, ''));
    await ctx.close();
  }

  const ctx = await newCtx(browser);
  const p = await authedPage(ctx);
  const outside = [], errors = [];
  p.on('request', r => { const u = r.url(); if (!u.startsWith(BASE) && !u.startsWith('data:')) outside.push(u); });
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(APP);
  await p.waitForSelector('#nav .topic-btn');

  console.log('— 載入 —');
  ok('標題是「生物統計學習導覽 v2.1」', await p.title() === '生物統計學習導覽 v2.1', await p.title());
  ok('不連任何外部網址（含 Google Fonts）', outside.length === 0, outside.join(', ') || '無');
  ok('「← App 中心」連回首頁', await p.$eval('.home-link', a => a.getAttribute('href')) === '../../');
  ok('歡迎頁有版權列與版本', /©Tso KY - All Rights Reserved · v2\.1/.test(await p.textContent('.welcome .copy')));
  ok('歡迎頁註明案例數字為教學示意', /教學示意/.test(await p.textContent('.w-desc')));

  console.log('— 資料完整性 —');
  const data = await p.evaluate(() => ({
    nTopics: TOPICS.length, nQ: QUESTIONS.length,
    learnLabel: document.getElementById('btn-learn').textContent,
    quizLabel: document.getElementById('btn-quiz').textContent,
    badRelated: TOPICS.flatMap(t => (t.related || []).filter(r => !T[r]).map(r => t.id + '→' + r)),
    badCat: TOPICS.filter(t => !CATS.some(c => c.id === t.cat)).map(t => t.id),
    dupTopic: TOPICS.map(t => t.id).filter((id, i, a) => a.indexOf(id) !== i),
    dupQ: QUESTIONS.map(q => q.id).filter((id, i, a) => a.indexOf(id) !== i),
    badMc: QUESTIONS.filter(q => q.type === 'mc' && !(q.ans >= 0 && q.ans < q.opts.length)).map(q => q.id),
    emptyTopic: TOPICS.filter(t => !t.concept || !t.formulas.length || !t.pitfalls.length || !t.caseText).map(t => t.id),
  }));
  ok('分頁標籤的主題數與資料相符', data.learnLabel.includes(String(data.nTopics)), data.learnLabel + ' / ' + data.nTopics);
  ok('分頁標籤的題數與資料相符', data.quizLabel.includes(String(data.nQ)), data.quizLabel + ' / ' + data.nQ);
  ok('「相關主題」都指到存在的主題', !data.badRelated.length, data.badRelated.join(', ') || '全部對得到');
  ok('每個主題都屬於某個分類', !data.badCat.length, data.badCat.join(', ') || 'OK');
  ok('主題與題目代號沒有重複', !data.dupTopic.length && !data.dupQ.length);
  ok('選擇題的正解索引都在選項範圍內', !data.badMc.length, data.badMc.join(', ') || 'OK');
  ok('每個主題的概念／公式／案例／誤用都有內容', !data.emptyTopic.length, data.emptyTopic.join(', ') || 'OK');

  console.log('— 側欄 —');
  {
    const n0 = await topicCount(p);
    await p.click('#nav .cat-header[data-cat="foundation"]');
    const n1 = await topicCount(p);
    ok('分類標題第一次點就收合', n1 < n0, n0 + ' → ' + n1);
    await p.click('#nav .cat-header[data-cat="foundation"]');
    ok('再點一次展開回來', await topicCount(p) === n0);

    await p.click('#nav .topic-btn[data-topic="descriptive"]');
    ok('點側欄主題 → 描述統計', await title(p) === '描述統計');
    await p.click('#nav .topic-btn[data-topic="probability"]');
    ok('選過主題後側欄還點得動 → 機率論基礎', await title(p) === '機率論基礎', await title(p));
    await p.click('#nav .topic-btn[data-topic="ci"]');
    ok('第三次 → 信賴區間', await title(p) === '信賴區間', await title(p));
    await p.click('#nav .cat-header[data-cat="survival"]');
    ok('選過主題後分類標題也能收合', !(await p.$('#nav .topic-btn[data-topic="km"]')));
    await p.click('#nav .cat-header[data-cat="survival"]');

    await p.click('.article .related-chip[data-topic="hypothesis"]');
    ok('點「相關主題」切到假設檢定', await title(p) === '假設檢定');
    await p.click('.article .pg-r');
    ok('「下一個主題」→ 相關分析', await title(p) === '相關分析', await title(p));

    // 每次切換只該重繪一次（側欄與內文各綁一次的話，點相關主題會跑兩次）
    await p.evaluate(() => { window.__n = 0; const f = renderMain; window.renderMain = function(){ window.__n++; return f.apply(this, arguments); }; });
    await p.click('.article .related-chip[data-topic="linear"]');
    const renders = await p.evaluate(() => window.__n);
    ok('點一次相關主題只重繪一次', renders === 1, renders + ' 次');
    ok('主題頁有版權列', !!(await p.$('.article .copy')));
  }

  console.log('— 搜尋 —');
  for (const kw of ['Kaplan', 'kaplan', 'KAPLAN']) {
    await p.fill('#search', kw);
    const hits = await p.$$eval('#nav .topic-btn', a => a.map(x => x.textContent));
    ok(`搜尋「${kw}」找得到 Kaplan-Meier 曲線`, hits.includes('Kaplan-Meier 曲線'), hits.join('、') || '找不到');
  }
  await p.fill('#search', '傾向分數');
  ok('中文關鍵字也找得到（傾向分數 → PSM）', (await p.$$eval('#nav .topic-btn', a => a.map(x => x.textContent))).some(t => t.includes('PSM')));
  await p.fill('#search', '');
  ok('清空搜尋後列回 42 個主題', await topicCount(p) === data.nTopics);
  await p.click('#nav .topic-btn[data-topic="km"]');
  ok('搜尋後側欄仍可點', await title(p) === 'Kaplan-Meier 曲線');

  console.log('— 瀏覽進度 —');
  {
    const prog = await p.textContent('#prog-text');
    await p.reload(); await p.waitForSelector('#nav .topic-btn');
    ok('已瀏覽數重新整理後還在', await p.textContent('#prog-text') === prog, prog);
    ok('瀏覽過的主題有標記', await p.$eval('#nav .topic-btn[data-topic="km"]', b => b.classList.contains('visited')));
  }

  console.log('— 考試練習 —');
  {
    await p.click('#btn-quiz');
    ok('考試首頁有版權列', !!(await p.$('.quiz-home .copy')));
    ok('切到考試模式時側欄收起', await p.$eval('#sidebar', s => getComputedStyle(s).display) === 'none');
    await p.click('[data-qid="q1"]'); await p.click('[data-opt="1"]');           // 答對
    ok('選擇題答對標綠、出現詳解', await p.$('.opt.correct') && await p.$('.explain-box'));
    await p.click('#q-next');                                                     // q2
    await p.click('[data-opt="0"]');                                              // 答錯（正解是 1）
    ok('答錯的選項標紅、正解標綠', !!(await p.$('.opt.wrong')) && !!(await p.$('.opt.correct')));
    await p.click('[data-qid="q16"]'); await p.click('#show-ans');               // 只打開計算題詳解
    ok('計算題按「顯示詳解」展開', await p.$eval('#ans-box', b => getComputedStyle(b).display) === 'block');
    await p.click('#q-home');
    const cards = await p.$$eval('.qh-card', cs => cs.map(c => c.querySelector('.qh-num').textContent));
    ok('已作答 3（含打開詳解的計算題）', cards[3] === '3', cards[3]);
    ok('答對 1', cards[4] === '1', cards[4]);
    ok('選擇題正確率只算選擇題：1/2 = 50%', cards[5] === '50%', cards[5]);
    // 只答對 1 題選擇題＋打開 1 題計算題：舊版會算成 1/2
    await p.evaluate(() => { localStorage.setItem('biostat_v2_quiz', JSON.stringify({ q1: { chosen: 1, correct: true }, q16: { correct: null } })); });
    await p.reload(); await p.click('#btn-quiz');
    const c2 = await p.$$eval('.qh-card .qh-num', ns => ns.map(n => n.textContent));
    ok('答對 1/1 選擇題＋開 1 題詳解 → 100%（不是 50%）', c2[5] === '100%', c2[5]);
    ok('側欄統計同一個正確率', (await p.textContent('.quiz-stats')).includes('100%'));
    p.once('dialog', d => d.accept());
    await p.click('#reset-quiz');
    ok('重置作答紀錄', (await p.$$eval('.qh-card .qh-num', ns => ns.map(n => n.textContent)))[3] === '0');
  }

  console.log('— 生命表題目的表格對齊 —');
  {
    await p.click('[data-qid="q17"]'); await p.click('#show-ans');
    const q = await p.$$eval('.q-text .tbl', ts => ts.map(t => ({ text: t.textContent, ws: getComputedStyle(t).whiteSpace, ff: getComputedStyle(t).fontFamily })));
    ok('題目表格 8 列都保留空白', q.length === 8 && q.every(r => r.ws === 'pre'), q.length + ' 列');
    ok('題目表格用等寬字', q.length > 0 && /Mono|Courier|monospace/i.test(q[0].ff), q[0] && q[0].ff);
    ok('欄位空白沒被吃掉', q.some(r => r.text === '0     23    0     5'));
    const a = await p.$$eval('.calc-step .tbl', ts => ts.length);
    ok('詳解表格 8 列', a === 8, a);
    // 同一欄的字要在同一個水平位置（等寬字才對得齊）
    const xs = await p.evaluate(() => [...document.querySelectorAll('.calc-step .tbl')].slice(1).map(el => {
      const r = document.createRange(); const t = el.firstChild; const i = t.textContent.lastIndexOf(' ') + 1;
      r.setStart(t, i); r.setEnd(t, i + 1); return Math.round(r.getBoundingClientRect().left);
    }));
    ok('S(t) 那一欄 7 列左緣對齊', new Set(xs).size === 1, xs.join(','));
    await p.screenshot({ path: path.join(OUT, 'biostat-q17.png') });
    // 其他題目不受影響：沒有表格的題目不該出現 .tbl
    await p.click('[data-qid="q20"]');
    ok('沒有表格的題目不套用表格樣式', !(await p.$('.q-text .tbl')));
  }

  console.log('— 詳解的數字驗算 —');
  {
    const Q = await p.evaluate(() => Object.fromEntries(QUESTIONS.map(q => [q.id, q])));
    // q17 生命表：從題目的表格重算，逐列對照詳解的 S(t)
    const rows = Q.q17.q.split('\n').filter(l => /^\d+\s+\d+/.test(l)).map(l => l.trim().split(/\s+/).map(Number));
    const ansRows = Q.q17.ans.split('\n').filter(l => /^\d+\s+\d+\s+\d+\s+[\d.]+/.test(l)).map(l => l.trim().split(/\s+/));
    let S = 1; const bad = [];
    rows.forEach(([t, n, w, d], i) => {
      const nn = n - w / 2; S *= 1 - d / nn;
      const want = S.toFixed(4), got = ansRows[i] && ansRows[i][7];
      if (want !== got) bad.push(`t=${t} 應為 ${want}，詳解寫 ${got}`);
    });
    ok('q17 生命表 S(t) 每列都對（4 位小數）', rows.length === 7 && !bad.length, bad.join('；') || '7 列皆對');
    // q16 OR 與信賴區間
    const b = 0.03890, se = 0.01189, f3 = x => Math.exp(x).toFixed(3);
    const ci1 = `(${f3(b - 1.96 * se)}, ${f3(b + 1.96 * se)})`, ci2 = `(${f3(2 * (b - 1.96 * se))}, ${f3(2 * (b + 1.96 * se))})`;
    ok('q16 每包 OR 的 95% CI ' + ci1, Q.q16.ans.includes(ci1));
    ok('q16 兩包 OR 的 95% CI ' + ci2, Q.q16.ans.includes(ci2));
    ok('q16 的 p 值不是 < 0.001（z=3.27 → p≈0.001）', !/z = 0\.03890\/0\.01189 = 3\.27，p < 0\.001/.test(Q.q16.ans));
    // q18 PPV／NPV
    const ppv = (se, sp, pr) => se * pr / (se * pr + (1 - sp) * (1 - pr)), npv = (se, sp, pr) => sp * (1 - pr) / (sp * (1 - pr) + (1 - se) * pr);
    const pc = x => (x * 100).toFixed(1) + '%';
    for (const pr of [0.15, 0.01]) {
      const P = pc(ppv(.85, .92, pr)), N = pc(npv(.85, .92, pr));
      ok(`q18 盛行率 ${pr * 100}%：PPV ${P}、NPV ${N}`, Q.q18.ans.includes(P) && Q.q18.ans.includes(N));
    }
    // q21 估計邊際均值四捨五入
    for (const [g, bg] of [[2, -0.003], [1, 0.839], [3, 0]]) {
      const v = (3.785 + bg + 0.113 * 28.72).toFixed(2);
      ok(`q21 組 ${g} 的邊際均值 ≈ ${v} 磅`, Q.q21.ans.includes(`≈ ${v} 磅`));
    }
    ok('q21 不再引用 App 裡沒有的「Table 4」', !Q.q21.ans.includes('Table 4'));
  }

  ok('沒有任何頁面錯誤', errors.length === 0, errors.join(' | ') || '無');
  await ctx.close();

  console.log('— 手機 375px —');
  {
    const m = await newCtx(browser, { viewport: { width: 375, height: 740 } });
    const mp = await authedPage(m);
    await mp.goto(APP); await mp.waitForSelector('#nav .topic-btn');
    const sw = () => mp.evaluate(() => document.documentElement.scrollWidth);
    ok('歡迎頁沒有橫向捲動', await sw() <= 375, await sw());
    // 比中心線：連結是垂直置中的文字，上緣本來就跟撐滿高度的按鈕不同
    const tb = await mp.$$eval('.topbar > *', es => es.map(e => { const r = e.getBoundingClientRect(); return Math.round(r.top + r.height / 2); }));
    ok('頂列三個按鈕在同一列', Math.max(...tb) - Math.min(...tb) <= 2, tb.join(','));
    const wrap = await mp.$$eval('.topbar > *', es => es.map(e => e.getBoundingClientRect().height));
    ok('頂列文字沒有折成兩行', wrap.every(h => h <= 44), wrap.join(','));
    await mp.click('#nav .topic-btn[data-topic="ci"]');
    ok('主題頁沒有橫向捲動', await sw() <= 375, await sw());
    const lastY = await mp.evaluate(() => { const ys = [...document.querySelectorAll('.article .sec, .article .pager, .article .copy')].map(e => [e.className, e.getBoundingClientRect().top]); ys.sort((x, y) => x[1] - y[1]); return ys[ys.length - 1][0]; });
    ok('手機版版權列排在最底下（不被重新排序拉到最上面）', /copy/.test(lastY), lastY);
    await mp.screenshot({ path: path.join(OUT, 'biostat-mobile-topic.png') });
    await mp.click('#btn-quiz'); await mp.click('[data-qid="q17"]'); await mp.click('#show-ans');
    ok('生命表題目整頁沒有橫向捲動（表格在框內捲）', await sw() <= 375, await sw());
    await mp.screenshot({ path: path.join(OUT, 'biostat-mobile-q17.png'), fullPage: true });
    await m.close();
  }

  console.log('— 首頁卡片 —');
  {
    const h = await newCtx(browser);
    const hp = await authedPage(h);
    await hp.goto(LOGIN);
    await hp.waitForSelector('.app-card');
    const card = await hp.$('.app-card:has-text("生物統計學習導覽")');
    ok('首頁有「生物統計學習導覽」卡片', !!card);
    if (card) {
      ok('放在「手機」分類', /手機/.test(await card.textContent()));
      ok('卡片圖示是線條統計圖示（不是 emoji）', !!(await card.$('.app-icon svg use[href="#i-stats"]')) && await card.getAttribute('data-ic') === 'stats');
      const [np] = await Promise.all([h.waitForEvent('page'), card.click({ force: true })]);
      await np.waitForLoadState('domcontentloaded');
      ok('點卡片開新分頁到工具頁', /apps\/biostat-guide\/index\.html/.test(np.url()), np.url().replace(BASE, ''));
      ok('新分頁標題正確', await np.title() === '生物統計學習導覽 v2.1', await np.title());
    }
    await h.close();
  }

  await browser.close();
  console.log('\n  通過 ' + pass + ' 項，失敗 ' + fail + ' 項');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
