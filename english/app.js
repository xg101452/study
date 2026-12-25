(function () {
  'use strict';
  var D = window.ENG_DATA;
  var LS = 'eng2027_v1';
  var state = loadState();
  var vocabCat = '全部';
  var vocabQuery = '';
  var vocabHide = false;
  var v3400Query = '', v3400Letter = '全部', v3400Limit = 100;
  var K = window.KUKE_DATA || { forms: [], phrases: [], w100: [], formulas: [], tips: [] };
  var FP = window.FORMS_PRACTICE || { groups: [], items: [] };
  var PH = window.PHRASES_PRACTICE || { groups: [], items: [] };
  var phSession = null;
  var kukeTab = 'forms';
  var kukeQuery = '';
  var kukeLimit = 80;

  var ALL_GROUPS = [];
  var GMAP = {};
  var QINDEX = {};

  D.grammar.forEach(function (g) {
    ALL_GROUPS.push({ id: g.id, part: g.part, kind: 'single', title: g.title, questions: g.quiz, grammar: true, kuke: g.kuke });
  });
  if (D.exam2023) ALL_GROUPS.push(D.exam2023);
  if (D.exam2024) ALL_GROUPS.push(D.exam2024);
  ALL_GROUPS.push(D.exam2025);
  if (D.exam2026) ALL_GROUPS.push(D.exam2026);
  if (D.sichuanDiag) ALL_GROUPS.push(D.sichuanDiag);
  D.groups.forEach(function (g) { ALL_GROUPS.push(g); });
  var MOCKS = [D.mock, D.mock2].filter(Boolean);
  MOCKS.forEach(function (M, mi) {
    M.route = M.id === 'mock2' ? '#/mock/mock2' : '#/mock';
    if (M.grammar) { M.grammar.mockRoute = M.route; ALL_GROUPS.push(M.grammar); }
    M.sections.forEach(function (sec) {
      sec.groups = sec.groups.map(function (gid) {
        if (gid === M.grammar.id) return gid;
        var orig = null;
        ALL_GROUPS.forEach(function (x) { if (x.id === gid) orig = x; });
        if (!orig || orig.mock) return gid;
        var mg = {};
        Object.keys(orig).forEach(function (k) { mg[k] = orig[k]; });
        mg.id = 'mockclone' + (mi + 1) + '_' + gid; mg.part = '全真模考'; mg.mock = true; mg.mockRoute = M.route;
        ALL_GROUPS.push(mg);
        return mg.id;
      });
    });
  });
  ALL_GROUPS.forEach(function (g) {
    GMAP[g.id] = g;
    g.questions.forEach(function (q, i) {
      var qid = g.id + ':' + (i + 1);
      QINDEX[qid] = { q: q, g: g, i: i, qid: qid };
    });
  });

  function loadState() {
    var base = { ans: {}, wrong: {}, plan: {}, vocab: {}, draft: {}, kuke: {}, mocks: {}, kukePlan: {}, examVideos: {}, forms: {}, phrases: {} };
    try {
      var raw = JSON.parse(localStorage.getItem(LS) || '{}');
      Object.keys(base).forEach(function (k) { if (raw[k] && typeof raw[k] === 'object') base[k] = raw[k]; });
    } catch (e) {}
    return base;
  }
  function saveState() { try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {} }
  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmt(s) {
    return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
  }
  function backLink(g) {
    if (g.mockRoute) return g.mockRoute;
    if (g.grammar) return '#/grammar/' + g.id;
    if (g.id === 'sichuan_diag') return '#/sichuan';
    if (['s24', 's25', 's26', 'exam2023'].indexOf(g.id) >= 0) return '#/exam2025';
    var map = { '补全对话': '#/practice/dialogue', '阅读理解': '#/practice/reading', '完形填空': '#/practice/cloze', '选词填空': '#/practice/banked', '选句填空': '#/practice/optional' };
    return map[g.part] || '#/practice/optional';
  }
  function optsOf(g, q) { return q.opts && q.opts.length ? q.opts : (g.bank || []); }
  function qidOf(g, i) { return g.id + ':' + (i + 1); }
  function qIndexOf(g, i) { return g.questions[i]; }

  function groupStats(g) {
    var n = g.questions.length, answered = 0, correct = 0;
    g.questions.forEach(function (q, i) {
      var s = state.ans[qidOf(g, i)];
      if (s) { answered++; if (s.ok) correct++; }
    });
    return { n: n, answered: answered, correct: correct };
  }
  function allTasks() { return D.plan.reduce(function (arr, p) { return arr.concat(p.tasks); }, []); }
  function doneTasks() { return allTasks().filter(function (t) { return state.plan[t.id]; }).length; }
  function wrongCount() { return Object.keys(state.wrong).length; }
  function daysLeft() {
    var ms = new Date(D.meta.examDate).getTime() - Date.now();
    return Math.max(0, Math.ceil(ms / 86400000));
  }
  function wordCount(s) {
    var m = String(s || '').match(/[A-Za-z]+(?:[-'][A-Za-z]+)*/g);
    return m ? m.length : 0;
  }

  var NAV = [
    ['home', '总', '学习总览'], ['plan', '计', '90→120 计划'], ['grammar', '法', '语法 17 讲'],
    ['skills', '题', '题型技巧'], ['vocab', '词', '高频词汇'], ['kuke', '库', '库课资料'], ['practice', '练', '专项训练'],
    ['exam2025', '真', '真题 23-26'], ['sichuan', '向', '四川定向'], ['mock', '模', '全真模考'], ['writing', '写', '写作模板'], ['wrong', '错', '错题本'], ['syllabus', '纲', '考纲与课程']
  ];
  function navHTML() {
    return NAV.map(function (n) {
      var extra = n[0] === 'wrong' ? '<span class="cnt" id="navWrong" style="display:' + (wrongCount() ? 'inline' : 'none') + '">' + wrongCount() + '</span>' : '';
      return '<a href="#/' + n[0] + '" data-page="' + n[0] + '"><span class="ico">' + n[1] + '</span>' + n[2] + extra + '</a>';
    }).join('');
  }
  function updateNav(page) {
    Array.prototype.forEach.call(document.querySelectorAll('.nav a'), function (a) {
      a.classList.toggle('active', a.getAttribute('data-page') === page);
    });
    var c = document.getElementById('navWrong');
    if (c) { c.textContent = wrongCount(); c.style.display = wrongCount() ? 'inline' : 'none'; }
  }

  /* ---------- quiz rendering ---------- */
  function feedbackHTML(saved, q) {
    if (!saved) return '<div class="qfb"></div>';
    var cls = saved.ok ? 'qfb show ok' : 'qfb show bad';
    var lead = saved.ok ? '<b>✔ 回答正确。</b>' : '<b>✘ 选错了，正确答案是 ' + esc(q.ans) + '。</b>';
    return '<div class="' + cls + '">' + lead + ' ' + fmt(q.exp || '') + '</div>';
  }
  function singleQuestionHTML(g, i) {
    var q = g.questions[i], qid = qidOf(g, i), saved = state.ans[qid], opts = optsOf(g, q);
    var cls = 'qcard' + (saved ? ' answered' : '');
    var optsHTML = opts.map(function (o) {
      var k = o[0], text = o[1], oc = 'opt';
      if (saved) {
        if (k === q.ans) oc += ' correct';
        if (k === saved.picked && !saved.ok) oc += ' wrong';
      }
      return '<button type="button" class="' + oc + '" data-k="' + esc(k) + '"' + (saved ? ' disabled' : '') + '><span class="k">' + esc(k) + '.</span><span>' + esc(text) + '</span></button>';
    }).join('');
    return '<div class="' + cls + '" data-qid="' + qid + '"><div class="qhead"><span class="qno">Q' + (i + 1) + '</span><div class="qstem">' + esc(q.stem) + (q.tag ? ' <span class="tag gray" style="margin-left:4px">' + esc(q.tag) + '</span>' : '') + '</div></div><div class="opts">' + optsHTML + '</div>' + feedbackHTML(saved, q) + '</div>';
  }
  function pickGroupHTML(g) {
    var bankHTML = '<div class="bank">' + (g.bank || []).map(function (b) {
      return '<div><b>' + esc(b[0]) + '.</b> ' + esc(b[1]) + '</div>';
    }).join('') + '</div>';
    var rows = g.questions.map(function (q, i) {
      var qid = qidOf(g, i), saved = state.ans[qid];
      var val = saved ? saved.picked : '';
      var opts = '<option value="">请选择</option>' + (g.bank || []).map(function (b) {
        return '<option value="' + esc(b[0]) + '"' + (val === b[0] ? ' selected' : '') + '>' + esc(b[0]) + '. ' + esc(b[1]) + '</option>';
      }).join('');
      var cls = 'pickrow' + (saved ? (saved.ok ? ' ok' : ' bad') : '');
      var fb = saved ? '<span class="pfb">' + (saved.ok ? '✔ 正确' : '✘ 正确答案：<b>' + esc(q.ans) + '</b>') + ' · ' + esc(q.exp || '') + '</span>' : '';
      return '<div class="' + cls + '" data-qid="' + qid + '"><span class="plabel">' + esc(q.stem) + '</span><select class="picksel" data-qid="' + qid + '"' + (saved ? ' disabled' : '') + '>' + opts + '</select>' + fb + '</div>';
    }).join('');
    var stats = groupStats(g);
    var btn = stats.answered >= stats.n ? '' : '<div style="margin:8px 0 4px"><button type="button" class="btn pick-submit" data-g="' + g.id + '">提交本组答案</button></div>';
    return bankHTML + rows + btn;
  }
  function quizBlockHTML(g) {
    var headTitle = g.grammar ? '随堂自测' : g.title;
    var intro = g.intro ? '<p class="lead">' + fmt(g.intro) + '</p>' : '';
    var source = g.source ? '<p class="note">题目来源：' + esc(g.source) + '</p>' : '';
    var passage = g.passage ? '<div class="passage">' + esc(g.passage) + '</div>' : '';
    var body = g.kind === 'pick' ? pickGroupHTML(g) : g.questions.map(function (q, i) { return singleQuestionHTML(g, i); }).join('');
    return '<div class="quizblock" data-g="' + g.id + '"><div class="quiz-top"><h3>' + esc(headTitle) + '</h3><span class="scorebadge" data-score="' + g.id + '">' + scoreText(g) + '</span></div>' + intro + source + passage + body + '</div>';
  }
  function scoreText(g) {
    var s = groupStats(g);
    return '已答 ' + s.answered + '/' + s.n + ' · 答对 ' + s.correct;
  }
  function refreshGroup(gid) {
    var g = GMAP[gid]; if (!g) return;
    var el = document.querySelector('.quizblock[data-g="' + gid + '"]');
    if (el) el.outerHTML = quizBlockHTML(g);
    else {
      Array.prototype.forEach.call(document.querySelectorAll('[data-score="' + gid + '"]'), function (x) { x.textContent = scoreText(g); });
    }
  }
  function refreshAllScores() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-score]'), function (el) {
      var g = GMAP[el.getAttribute('data-score')];
      if (g) el.textContent = scoreText(g);
    });
    updateMockScore();
  }

  function handleOpt(btn) {
    var card = btn.closest('.qcard');
    if (!card || card.classList.contains('answered')) return;
    var qid = card.getAttribute('data-qid'), item = QINDEX[qid];
    if (!item) return;
    var picked = btn.getAttribute('data-k'), ok = picked === item.q.ans;
    state.ans[qid] = { picked: picked, ok: ok };
    if (ok) delete state.wrong[qid]; else state.wrong[qid] = { picked: picked };
    saveState();
    card.classList.add('answered');
    Array.prototype.forEach.call(card.querySelectorAll('.opt'), function (x) {
      x.disabled = true;
      if (x.getAttribute('data-k') === item.q.ans) x.classList.add('correct');
      if (x.getAttribute('data-k') === picked && !ok) x.classList.add('wrong');
    });
    var fb = card.querySelector('.qfb');
    if (fb) {
      fb.className = 'qfb show ' + (ok ? 'ok' : 'bad');
      fb.innerHTML = (ok ? '<b>✔ 回答正确。</b>' : '<b>✘ 选错了，正确答案是 ' + esc(item.q.ans) + '。</b>') + ' ' + fmt(item.q.exp || '');
    }
    refreshAllScores();
    var ds = document.getElementById('diagSummary'); if (ds) ds.innerHTML = diagSummaryHTML();
    updateNav(document.body.getAttribute('data-page'));
  }
  function handlePick(btn) {
    var block = btn.closest('.quizblock');
    if (!block) return;
    var gid = block.getAttribute('data-g'), g = GMAP[gid];
    if (!g) return;
    var rows = block.querySelectorAll('.pickrow');
    var pending = [];
    for (var i = 0; i < rows.length; i++) {
      var sel = rows[i].querySelector('select');
      var qid = rows[i].getAttribute('data-qid');
      if (state.ans[qid]) continue;
      var val = sel.value;
      if (!val) { sel.style.borderColor = '#b23a2e'; sel.focus(); return; }
      pending.push([qid, val]);
    }
    pending.forEach(function (p) {
      var item = QINDEX[p[0]]; if (!item) return;
      var ok = p[1] === item.q.ans;
      state.ans[p[0]] = { picked: p[1], ok: ok };
      if (ok) delete state.wrong[p[0]]; else state.wrong[p[0]] = { picked: p[1] };
    });
    saveState();
    refreshGroup(gid);
    updateMockScore();
    updateNav(document.body.getAttribute('data-page'));
  }

  /* ---------- pages ---------- */
  function hero(title, kicker, desc, crumb) {
    return '<header class="hero"><div class="wrap">' +
      (crumb ? '<div class="crumb">' + crumb + '</div>' : '') +
      '<div class="kicker">' + kicker + '</div><h1>' + title + '</h1><p>' + desc + '</p></div></header>';
  }
  function renderHome() {
    var ansKeys = Object.keys(state.ans).filter(function (k) { return k.indexOf('mockclone') !== 0; });
    var corr = ansKeys.filter(function (k) { return state.ans[k].ok; }).length;
    var rate = ansKeys.length ? Math.round(corr * 100 / ansKeys.length) : 0;
    var tasks = allTasks().length, done = doneTasks();
    var planPct = tasks ? Math.round(done * 100 / tasks) : 0;
    var targets = D.meta.targetTable.map(function (r) {
      return '<tr><td><b>' + esc(r.module) + '</b></td><td class="c num">' + r.full + '</td><td class="c num">' + r.now + '</td><td class="c num"><b>' + r.goal + '</b></td><td>' + esc(r.action) + '</td></tr>';
    }).join('');
    return '<header class="hero"><div class="wrap"><div class="homehead"><div>' +
      '<div class="kicker">2027 四川专升本 · 大学英语</div>' +
      '<h1>高考 90 → 专升本 120</h1>' +
      '<p>按四川考纲练词汇、语法和7类实考题型，目标150分制拿120分。</p>' +
      '<div class="statrow"><span class="pill">距考试 <b>' + daysLeft() + ' 天</b></span><span class="pill">满分 <b>150</b></span><span class="pill">时间 <b>120分钟</b></span><span class="pill">目标 <b>120分</b></span></div>' +
      '</div><div class="scorebox"><div><div class="from">90</div><small>高考英语</small></div><div class="arrow">→</div><div><div class="to">120</div><small>专升本目标</small></div></div></div></div></header>' +
      '<div class="wrap">' +
      '<div class="statgrid"><div class="stat"><b>' + ansKeys.length + ' / ' + D.quizCount + '</b><span>已练题目</span></div><div class="stat"><b>' + rate + '%</b><span>正确率</span></div><div class="stat"><b>' + wrongCount() + '</b><span>错题</span></div><div class="stat"><b>' + planPct + '%</b><span>16周计划</span><div class="bar"><i style="width:' + planPct + '%"></i></div></div></div>' +
      '<div class="callout"><b>今日练习：</b>变形词 已掌握 ' + fpStats().mastered + ' / 481 条 · 待巩固 ' + fpStats().review + ' · 今日到期 ' + fpStats().due + '　<a href="#/kuke/forms">练变形词 →</a>　｜　短语 已掌握 ' + phStats().mastered + ' / ' + PH.items.length + ' 条　<a href="#/kuke/phrases">练短语 →</a></div>' +
      '<div class="section"><div class="sec-h"><h2>直接开始</h2><span class="sub">点开就学</span></div><div class="grid grid-3">' +
      '<a class="qcard-link" href="#/grammar"><b>语法 17 讲</b><span>规则 + 例题 + 每讲5题以上</span><em>开始学 →</em></a>' +
      '<a class="qcard-link" href="#/vocab"><b>高频词汇</b><span>488核心词块 + 400组变形词 + 3016条大纲词表</span><em>去背词 →</em></a>' +
      '<a class="qcard-link" href="#/exam2025"><b>2024–2026 真题 Part I</b><span>四年90题 + 考点频次统计</span><em>做真题 →</em></a>' +
      '<a class="qcard-link" href="#/mock"><b>全真模考</b><span>两套150分/120分钟，自动判客观题</span><em>去模考 →</em></a>' +
      '<a class="qcard-link" href="#/practice/dialogue"><b>题型专项</b><span>阅读、完形、对话、选词、翻译、改错</span><em>去刷题 →</em></a>' +
      '<a class="qcard-link" href="#/writing"><b>写作模板</b><span>9篇范文 + 框架 + 高分句型</span><em>看范文 →</em></a>' +
      '</div></div>' +
      '<div class="section"><div class="sec-h"><h2>120分怎么来</h2><a href="#/plan" class="small">16周计划 →</a></div><div class="tablewrap"><table><thead><tr><th>题型</th><th class="c">满分</th><th class="c">起点</th><th class="c">目标</th><th>怎么提</th></tr></thead><tbody>' + targets + '<tr><td><b>合计</b></td><td class="c num"><b>150</b></td><td class="c num"><b>90</b></td><td class="c num"><b>120</b></td><td>客观题110分拿89，主观题40分拿31</td></tr></tbody></table></div></div>' +
      '<div class="foot">小野寺 · 英语提分站</div></div>';
  }

  function renderPlan() {
    var tasks = allTasks().length, done = doneTasks(), pct = tasks ? Math.round(done * 100 / tasks) : 0;
    var stages = D.plan.map(function (s) {
      var stasks = s.tasks.map(function (t) {
        var checked = state.plan[t.id] ? ' checked' : '';
        return '<label class="task' + (state.plan[t.id] ? ' done' : '') + '"><input type="checkbox" class="plan-check" data-id="' + t.id + '"' + checked + '><span>' + esc(t.t) + '</span></label>';
      }).join('');
      return '<div class="stage" style="border-left-color:' + s.color + '"><h3><span>' + esc(s.stage) + '</span><span class="weeks">' + esc(s.weeks) + '</span></h3><div class="small muted">' + esc(s.theme) + '</div><div class="goal">' + esc(s.goal) + '</div>' + stasks + '</div>';
    }).join('');
    return hero('90→120 的 16 周学习计划', 'PLAN · 每天60–90分钟', '先补词法句法，再攻题型，最后套卷冲刺。', '<a href="#/home">← 返回总览</a>') +
      '<div class="wrap"><div class="statgrid"><div class="stat"><b id="planDone">' + done + ' / ' + tasks + '</b><span>已完成任务</span><div class="bar"><i id="planBar" style="width:' + pct + '%"></i></div></div><div class="stat"><b>' + daysLeft() + ' 天</b><span>距离考试（预计4月15日）</span></div><div class="stat"><b>5 阶段</b><span>地基→句法→题型→主观题→套卷</span></div><div class="stat"><b>120 分</b><span>目标总分（满分150）</span></div></div>' +
      '<p class="note" style="margin-top:10px">打勾会保存在本机浏览器；换设备不会同步。进度只是帮助坚持，不是给别人看的。</p>' + stages +
      '<div class="section"><div class="sec-h"><h2>每天 90 分钟模板</h2></div><div class="card"><div class="tablewrap"><table><tbody>' + D.daily.map(function (d) { return '<tr><td class="num"><b>' + esc(d.time) + '</b></td><td><b>' + esc(d.task) + '</b></td><td>' + esc(d.detail) + '</td></tr>'; }).join('') + '</tbody></table></div></div></div>' +
      '<div class="foot">计划执行到第 4 周，至少完成零基础入门 + 词法 7 讲并背完 2 轮高频词；没完成就先别开新阶段。</div></div>';
  }

  function renderGrammarList() {
    var cards = D.grammar.map(function (g) {
      var s = groupStats(GMAP[g.id]);
      var p = s.n ? Math.round(s.correct * 100 / s.n) : 0;
      return '<a class="topic" href="#/grammar/' + g.id + '"><div class="top"><b>' + esc(g.title) + '</b><span class="tag ' + (g.part === '词法' ? 'pink' : 'blue') + '">' + esc(g.part) + '</span></div><div class="meta">' + esc(g.kuke) + '</div><div class="prog">随堂题 ' + s.n + ' 道 · 已答 ' + s.answered + ' · 答对 ' + s.correct + '（' + p + '%）</div></a>';
    }).join('');
    return hero('语法 17 讲', '零基础1讲 + 词法7讲 + 句法9讲', '每讲：规则 → 例句 → 易错提醒 → 例题精讲 → 随堂自测。', '<a href="#/home">← 返回总览</a>') +
      '<div class="wrap"><div class="callout">先看 g00 零基础入门，再按 g01–g16 顺序学；速查公式看 <a href="#/kuke/formulas">库课语法公式</a>。</div><div class="topic-grid" style="margin-top:14px">' + cards + '</div></div>';
  }
  function renderGrammarDetail(id) {
    var idx = -1;
    for (var i = 0; i < D.grammar.length; i++) if (D.grammar[i].id === id) idx = i;
    if (idx < 0) return renderGrammarList();
    var g = D.grammar[idx], grp = GMAP[g.id];
    var secs = g.sections.map(function (s) {
      return '<div class="article"><h3>' + esc(s.h) + '</h3><div class="body">' + fmt(s.body) + '</div></div>';
    }).join('');
    var exs = g.examples.map(function (e) {
      return '<div class="ex"><b>' + esc(e.en) + '</b><span>' + esc(e.zh) + '</span></div>';
    }).join('');
    var traps = '<div class="traps"><h3>易错提醒</h3><ul>' + g.traps.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>';
    var prev = idx > 0 ? '<a href="#/grammar/' + D.grammar[idx - 1].id + '">← ' + esc(D.grammar[idx - 1].title) + '</a>' : '';
    var next = idx < D.grammar.length - 1 ? '<a href="#/grammar/' + D.grammar[idx + 1].id + '">' + esc(D.grammar[idx + 1].title) + ' →</a>' : '';
    return hero(esc(g.title), '语法第 ' + (idx + 1) + ' / ' + D.grammar.length + ' 讲 · ' + g.part, esc(g.lead), '<a href="#/grammar">← 返回语法 17 讲</a>') +
      '<div class="wrap"><div class="subnav"><span class="tag ' + (g.part === '词法' ? 'pink' : 'blue') + '">' + esc(g.part) + '</span><span class="tag gray">' + esc(g.kuke) + '</span></div>' +
      secs + '<div class="article"><h3>例句（先读英文，再对照中文）</h3>' + exs + '</div>' + traps +
      (g.demos || []).map(function (d) { return '<div class="article"><h3>例题精讲</h3><div class="qstem" style="margin:8px 0">' + fmt(d.q) + '</div><ol class="body">' + d.steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol><div class="note"><b>答案：</b>' + esc(d.ans) + '</div></div>'; }).join('') +
      '<div class="section"><div class="sec-h"><h2>随堂自测</h2><span class="sub">做完看解析，错题自动进错题本</span></div>' + quizBlockHTML(grp) + '</div>' +
      '<div class="subnav" style="justify-content:space-between;margin-top:14px">' + prev + next + '</div></div>';
  }

  function skillPracticeLink(id) {
    var map = { sk1: '#/practice/dialogue', sk2: '#/exam2025', sk3: '#/practice/reading', sk4: '#/practice/banked', sk5: '#/practice/optional', sk6: '#/practice/cloze', sk7: '#/practice/optional', sk8: '#/practice/translate', sk9: '#/writing', sk10: '#/syllabus' };
    return map[id] || '#/practice/dialogue';
  }
  function renderSkillsList() {
    var cards = D.skills.map(function (s) {
      return '<a class="topic" href="#/skills/' + s.id + '"><div class="top"><b>' + esc(s.name) + '</b><span class="tag ' + (s.tag === '实考题型' ? 'green' : (s.tag === '备选题型' ? 'gold' : (s.tag === '考纲要求' ? 'blue' : 'pink'))) + '">' + esc(s.tag) + '</span></div><div class="meta">' + esc(s.score) + '</div><div class="prog">' + esc(s.intro) + '</div></a>';
    }).join('');
    return hero('四川专升本英语题型技巧', '题型技巧', '实考7类优先，选句填空、改错、汉译英基础覆盖。考前可看 <a href="#/kuke/tips">30条提分秘籍</a>。', '<a href="#/home">← 返回总览</a>') +
      '<div class="wrap"><div class="topic-grid">' + cards + '</div></div>';
  }
  function renderSkillsDetail(id) {
    var s = null;
    D.skills.forEach(function (x) { if (x.id === id) s = x; });
    if (!s) return renderSkillsList();
    var band = s.tag === '实考题型' ? 'green' : (s.tag === '备选题型' ? 'gold' : (s.tag === '考纲要求' ? 'blue' : 'pink'));
    return hero(esc(s.name) + ' <span style="font-size:16px;color:var(--muted);font-weight:400">' + esc(s.en) + '</span>', '题型技巧 · ' + esc(s.tag), esc(s.intro), '<a href="#/skills">← 返回题型技巧</a>') +
      '<div class="wrap"><div class="subnav"><span class="tag ' + band + '">' + esc(s.score) + '</span></div>' +
      '<div class="article"><h3>解题步骤</h3><ol class="body">' + s.steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol></div>' +
      '<div class="article"><h3>提分技巧 / 信号词</h3><ul class="body">' + s.tips.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' +
      '<div class="traps"><h3>常见失分点</h3><ul>' + s.traps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' +
      (s.demos || []).map(function (d) { return '<div class="article"><h3>例题精讲</h3><div class="qstem" style="margin:8px 0">' + fmt(d.q) + '</div><ol class="body">' + d.steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol><div class="note"><b>答案：</b>' + esc(d.ans) + '</div></div>'; }).join('') +
      '<div style="margin-top:12px"><a class="btn" href="' + skillPracticeLink(s.id) + '">去做对应练习 →</a> <a class="btn ghost" href="#/skills">返回题型列表</a></div></div>';
  }

  function vocabCats() {
    var arr = ['全部'];
    D.vocab.forEach(function (v) { if (arr.indexOf(v.cat) < 0) arr.push(v.cat); });
    return arr;
  }
  function vocabFiltered() {
    var q = vocabQuery.trim().toLowerCase();
    return D.vocab.filter(function (v) {
      if (vocabCat !== '全部' && v.cat !== vocabCat) return false;
      if (!q) return true;
      return (v.term + ' ' + v.meaning + ' ' + (v.eg || '')).toLowerCase().indexOf(q) >= 0;
    });
  }
  function vocabListHTML() {
    var list = vocabFiltered();
    if (!list.length) return '<div class="empty">没有找到匹配的词汇，换个关键词试试。</div>';
    return list.map(function (v) {
      var known = !!state.vocab[v.term];
      return '<div class="vcard"><div class="vtop"><div><div class="vterm">' + esc(v.term) + '</div><div class="small muted">' + esc(v.cat) + '</div></div><button type="button" class="vbtn' + (known ? ' on' : '') + '" data-term="' + esc(v.term) + '">' + (known ? '已掌握 ✓' : '标记掌握') + '</button></div><div class="vmean">' + esc(v.meaning) + '</div>' + (v.eg ? '<div class="veg">' + esc(v.eg) + '</div>' : '') + '</div>';
    }).join('');
  }
  function updateVocabList() {
    var el = document.getElementById('vocabList');
    if (el) { el.innerHTML = vocabListHTML(); el.classList.toggle('hidemean', vocabHide); }
    var c = document.getElementById('vocabCount');
    if (c) c.textContent = vocabFiltered().length + ' 条 · 已掌握 ' + Object.keys(state.vocab).filter(function (k) { return state.vocab[k]; }).length + ' 条';
  }
  function renderVocab() {
    var cats = vocabCats().map(function (c) {
      return '<button type="button" data-vcat="' + esc(c) + '" class="' + (c === vocabCat ? 'on' : '') + '">' + esc(c) + '</button>';
    }).join('');
    return hero('高频词汇与词块', '核心词块 + 库课变形词', '共 ' + D.vocab.length + ' 条；每天背20个，遮住释义自测。', '<a href="#/home">← 返回总览</a>') +
      '<div class="wrap"><div class="vocab-tools"><input id="vocabSearch" type="search" placeholder="搜词、释义或例句，例如：look / affect / 影响"><label class="small muted" style="display:flex;align-items:center;gap:4px"><input type="checkbox" id="vocabHide"> 遮住释义自测</label><span id="vocabCount" class="small muted"></span></div>' +
      '<div class="subnav" id="vocabCats">' + cats + '</div><div id="vocabList" class="vocab-list' + (vocabHide ? ' hidemean' : '') + '">' + vocabListHTML() + '</div>' +
      '<p class="note" style="margin-top:12px">背法：先看英文想中文 → 点“遮住释义”自测 → 能说出中文和例句里的用法才算掌握。标记状态保存在本机浏览器。库课变形词已并入上方词库，可按“库课400组变形词”分类筛着背；需要按字母系统过完整词表，打开 <a href="#/vocab3400"><b>大纲3400词表 →</b></a>；短语去 <a href="#/kuke/phrases">632个高频短语</a>。</p></div>';
  }

  function v3400Filtered() {
    var q = v3400Query.trim().toLowerCase();
    return (D.vocab3400 || []).filter(function (v) {
      if (v3400Letter !== '全部') {
        var ch = (v.term[0] || '').toUpperCase();
        if (!/[A-Z]/.test(ch) || ch !== v3400Letter) return false;
      }
      if (!q) return true;
      return (v.term + ' ' + v.meaning).toLowerCase().indexOf(q) >= 0;
    });
  }
  function v3400ListHTML() {
    var list = v3400Filtered();
    if (!list.length) return '<div class="empty">没有找到匹配的词条，换个关键词或字母试试。</div>';
    var shown = list.slice(0, v3400Limit);
    var cards = shown.map(function (v) {
      var known = !!state.vocab[v.term];
      return '<div class="vcard"><div class="vtop"><div><div class="vterm">' + esc(v.term) + '</div><div class="small muted">大纲3400词</div></div><button type="button" class="vbtn' + (known ? ' on' : '') + '" data-term="' + esc(v.term) + '">' + (known ? '已掌握 ✓' : '标记掌握') + '</button></div><div class="vmean">' + esc(v.meaning) + '</div></div>';
    }).join('');
    var more = list.length > shown.length ? '<div style="text-align:center;margin:12px 0"><button type="button" class="btn ghost" id="v3400More">加载更多（已显示 ' + shown.length + ' / ' + list.length + '）</button></div>' : '';
    return cards + more;
  }
  function updateV3400List() {
    var el = document.getElementById('v3400List');
    if (el) el.innerHTML = v3400ListHTML();
    var c = document.getElementById('v3400Count');
    if (c) c.textContent = '当前 ' + v3400Filtered().length + ' 条 · 全部 ' + (D.vocab3400 || []).length + ' 条 · 已掌握 ' + Object.keys(state.vocab).filter(function (k) { return state.vocab[k]; }).length + ' 条';
  }
  function renderVocab3400() {
    var letters = ['全部'].concat('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''));
    var tabs = letters.map(function (c) {
      return '<button type="button" data-vletter="' + c + '" class="' + (c === v3400Letter ? 'on' : '') + '">' + c + '</button>';
    }).join('');
    return hero('大纲3400词表', '库课3400词汇', '共 ' + (D.vocab3400 || []).length + ' 条；按字母筛选、搜索、标记掌握。OCR整理，个别字符可能有误差。', '<a href="#/vocab">← 返回核心词汇</a>') +
      '<div class="wrap"><div class="callout">先按字母过一遍，遮释义自测；核心词块看 <a href="#/vocab">高频词汇</a>。</div>' +
      '<div class="vocab-tools"><input id="v3400Search" type="search" placeholder="搜单词或中文释义，例如：abandon / 放弃"><span id="v3400Count" class="small muted"></span></div>' +
      '<div class="subnav" id="v3400Letters" style="flex-wrap:wrap">' + tabs + '</div><div id="v3400List" class="vocab-list">' + v3400ListHTML() + '</div></div>';
  }

  function renderPractice(tab) {
    var tabs = [['dialogue', '补全对话'], ['reading', '阅读理解'], ['cloze', '完形填空'], ['banked', '选词填空'], ['translate', '翻译'], ['optional', '备选题型']];
    if (!tabs.some(function (t) { return t[0] === tab; })) tab = 'dialogue';
    var sub = '<div class="subnav">' + tabs.map(function (t) { return '<a href="#/practice/' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + t[1] + '</a>'; }).join('') + '</div>';
    var content = '';
    if (tab === 'translate') {
      content = D.translations.map(function (t) {
        return '<div class="card" style="margin:9px 0"><span class="tag ' + (t.type === '英译汉' ? 'pink' : 'blue') + '">' + esc(t.type) + '</span><div class="qstem" style="margin:7px 0">' + esc(t.q) + '</div><details class="model"><summary>查看参考答案与要点</summary><div class="model-essay">' + esc(t.a) + '</div><div class="note">' + esc(t.note) + '</div></details></div>';
      }).join('');
    } else if (tab === 'optional') {
      content = D.groups.filter(function (g) { return g.part === '选句填空'; }).map(function (g) { return quizBlockHTML(g); }).join('') + '<div class="section"><div class="sec-h"><h2>短文改错专项（考纲备选）</h2><span class="sub">先自己找错并改，再展开答案</span></div>' +
        D.proofreading.map(function (p, i) {
          return '<div class="card" style="margin:9px 0"><div class="qstem">' + (i + 1) + '. ' + esc(p.q) + '</div><details class="model"><summary>查看改法与解析</summary><div class="model-essay"><b>改法：</b>' + esc(p.a) + '</div><div class="note">' + esc(p.exp) + '</div></details></div>';
        }).join('') + '</div>';
    } else {
      var partMap = { dialogue: '补全对话', reading: '阅读理解', cloze: '完形填空', banked: '选词填空' };
      var gs = D.groups.filter(function (g) { return g.part === partMap[tab]; });
      content = gs.map(function (g) { return quizBlockHTML(g); }).join('');
      if (tab === 'dialogue') content += '<p class="note">实考补全对话为一段长对话、5个空、7个选项（2项多余）。本站目前做了4组共20空；做完对照解析看“问句—答句”和场景词。</p>';
      if (tab === 'reading') content += '<p class="note">实考阅读共4篇、40分。这里放了6篇原创训练（说明文+记叙文）+ 2026真题回忆版阅读3篇，重点练“回原文找依据句”，不要凭感觉选。</p>';
      if (tab === 'cloze') content += '<p class="note">实考完形20空、30分；本站用10空短篇帮你练“先读首句—找上下文复现—看逻辑”。</p>';
      if (tab === 'banked') content += '<p class="note">实考选词填空10空、10分；做题顺序：标词性 → 看空格成分 → 固定搭配 → 排除已用。</p>';
    }
    return hero('专项训练', '按题型刷题', '选择题做完立即判分，错题自动进错题本。', '<a href="#/home">← 返回总览</a>') +
      '<div class="wrap">' + sub + content + '</div>';
  }

  /* ---------- mock exam ---------- */
  var activeMock = D.mock || (MOCKS[0] || null);
  function mockState(M) {
    if (!state.mocks) state.mocks = {};
    if (!state.mocks[M.id]) state.mocks[M.id] = {};
    return state.mocks[M.id];
  }
  function mockDraftKey(M) { return M.id === 'mock2' ? 'mockwriting2' : 'mockwriting'; }
  function mockScoreData(M) {
    var got = 0, total = 0, answered = 0, totalQ = 0;
    M.sections.forEach(function (sec) {
      sec.groups.forEach(function (gid) {
        var g = GMAP[gid]; if (!g) return;
        g.questions.forEach(function (q, i) {
          total += sec.per; totalQ++;
          var sv = state.ans[gid + ':' + (i + 1)];
          if (sv) { answered++; if (sv.ok) got += sec.per; }
        });
      });
    });
    return {got: Math.round(got * 10) / 10, total: total, answered: answered, totalQ: totalQ};
  }
  function mockScoreHTML(M) {
    var s = mockScoreData(M);
    return '客观题：已答 <b>' + s.answered + ' / ' + s.totalQ + '</b> 题 · 自动得分 <b>' + s.got + ' / ' + s.total + '</b>（翻译15分 + 写作25分共40分请对照参考答案自评）';
  }
  function mockTimeText(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), r = sec % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  function mockLeftSec(M) {
    var st = (state.mocks && state.mocks[M.id]) || {};
    if (st.submitted) return 0;
    if (!st.start) return M.minutes * 60;
    return Math.max(0, M.minutes * 60 - Math.floor((Date.now() - st.start) / 1000));
  }
  function updateMockScore() {
    var el = document.getElementById('mockScore');
    if (el && activeMock) el.innerHTML = mockScoreHTML(activeMock);
  }
  function mockTick() {
    if (document.body.getAttribute('data-page') !== 'mock' || !activeMock) return;
    var el = document.getElementById('mockTimer'); if (!el) return;
    var st = (state.mocks && state.mocks[activeMock.id]) || {}, total = activeMock.minutes * 60;
    if (!st.start || st.submitted) return;
    var left = total - Math.floor((Date.now() - st.start) / 1000);
    if (left <= 0) {
      st.used = total; st.submitted = true; saveState(); render(); return;
    }
    el.textContent = mockTimeText(left);
  }
  function renderMock(which) {
    var M = (which === 'mock2' && D.mock2) ? D.mock2 : D.mock;
    activeMock = M;
    var st = (state.mocks && state.mocks[M.id]) || {}, left = mockLeftSec(M);
    var timer = st.submitted ? '00:00' : mockTimeText(left);
    var tabs = MOCKS.map(function (x) {
      var href = x.id === 'mock2' ? '#/mock/mock2' : '#/mock';
      return '<a href="' + href + '" class="' + (x.id === M.id ? 'on' : '') + '">' + (x.id === 'mock2' ? '模拟卷（二）' : '模拟卷（一）') + '</a>';
    }).join('');
    var status = st.submitted
      ? '<div class="callout" style="border-left:4px solid #c96b84"><b>本卷已交卷。</b>客观题自动得分见上方；翻译和写作请展开参考答案/对照清单自评，两题共40分。想再练一次可点“重置本卷”。</div>'
      : (st.start ? '<div class="note">计时进行中：剩余时间到 0 会自动交卷；中途刷新页面会继续计时。</div>' : '<div class="note">点“开始计时”后按 120 分钟整套做；也可以先不计时直接做题。</div>');
    var btns = (st.start && !st.submitted ? '' : '<button type="button" class="btn" id="mockStart">' + (st.submitted ? '重新计时（保留答案）' : '开始计时') + '</button> ') +
      (!st.submitted ? '<button type="button" class="btn ghost" id="mockSubmit">交卷统计</button> ' : '') +
      '<button type="button" class="btn ghost" id="mockReset">重置本卷</button>';
    var sections = M.sections.map(function (sec) {
      var gs = sec.groups.map(function (gid) { return GMAP[gid] ? quizBlockHTML(GMAP[gid]) : ''; }).join('');
      return '<div class="section"><div class="sec-h"><h2>' + esc(sec.part) + '</h2><span class="sub">' + esc(sec.rule) + ' · ' + sec.score + '分</span></div>' + gs + '</div>';
    }).join('');
    var trans = M.translations.map(function (t) {
      return '<div class="card" style="margin:9px 0"><span class="tag ' + (t.type === '英译汉' ? 'pink' : 'blue') + '">' + esc(t.type) + '</span><div class="qstem" style="margin:7px 0">' + esc(t.q) + '</div><details class="model"><summary>查看参考答案与要点（每题3分，自评）</summary><div class="model-essay">' + esc(t.a) + '</div><div class="note">' + esc(t.note) + '</div></details></div>';
    }).join('');
    var w = M.writing, dk = mockDraftKey(M), draft = state.draft[dk] || '';
    var writing = '<div class="prompt"><div><span class="tag pink">短文写作</span> <span class="small muted">25分 · 约 ' + w.words + ' 词</span></div><h3 style="margin-top:6px">' + esc(w.title) + '</h3><div class="req">' + esc(w.requirement) + '</div><ul class="notes" style="color:var(--ink2);font-size:13px">' + w.outline.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><textarea class="draft" data-draft="' + dk + '" placeholder="限时 25 分钟，先列提纲再写 100 词左右；草稿自动保存…">' + esc(draft) + '</textarea><div class="draft-meta"><span>草稿自动保存在本机</span><span id="wc-' + dk + '">' + wordCount(draft) + ' 词</span></div><div class="note">自评标准：内容覆盖三个要点 9 分；结构清晰、衔接自然 8 分；语法与词汇准确 6 分；字数与卷面 2 分。写完后对照 <a href="#/writing">写作模板</a> 修改。</div></div>';
    return hero(esc(M.title), '150分 · 120分钟', '客观题110分自动判分，翻译15分+写作25分对照参考答案自评。', '<a href="#/home">← 返回总览</a>') +
      '<div class="wrap"><div class="subnav">' + tabs + '</div><div class="card"><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div style="font-size:26px;font-weight:800;color:#b8466f" id="mockTimer">' + timer + '</div><div class="small muted">剩余时间（分:秒）</div><div style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">' + btns + '</div></div><div id="mockScore" class="small" style="margin-top:8px">' + mockScoreHTML(M) + '</div>' + status + '</div>' +
      sections +
      '<div class="section"><div class="sec-h"><h2>Part VI 翻译</h2><span class="sub">5句×3分 · 共15分 · 自评</span></div>' + trans + '</div>' +
      '<div class="section"><div class="sec-h"><h2>Part VII 短文写作</h2><span class="sub">25分 · 自评</span></div>' + writing + '</div>' +
      '</div>';
  }

  var SICHUAN_GROUPS = [
    {name: '虚拟语气', tags: ['虚拟语气', '虚拟倒装'], link: '#/grammar/g13'},
    {name: '词义辨析', tags: ['词义辨析', '名词辨析', '形容词辨析', '副词辨析'], link: '#/grammar/g07'},
    {name: '固定搭配/句型/短语', tags: ['固定句型', '固定搭配', '固定短语', '动词短语'], link: '#/grammar/g07'},
    {name: '定语从句', tags: ['定语从句'], link: '#/grammar/g10'},
    {name: '倒装句', tags: ['倒装句'], link: '#/grammar/g15'},
    {name: '时态与语态', tags: ['时态', '时态语态'], link: '#/grammar/g08'},
    {name: '主谓一致', tags: ['主谓一致'], link: '#/grammar/g09'},
    {name: '从句综合', tags: ['同位语从句', '主语从句', '状语从句', '目的状语从句', '结果状语从句', '连词'], link: '#/grammar/g12'},
    {name: '非谓语动词', tags: ['非谓语动词', '使役动词'], link: '#/grammar/g14'},
    {name: '冠词/介词/代词', tags: ['冠词', '介词', '介词短语', '代词'], link: '#/grammar/g06'},
    {name: '情态动词', tags: ['情态动词推测'], link: '#/grammar/g03'},
    {name: '强调/疑问/倍数', tags: ['强调句', '反意疑问句', '特殊疑问句', '倍数表达'], link: '#/grammar/g15'},
    {name: '形式宾语', tags: ['形式宾语'], link: '#/grammar/g11'}
  ];
  function sichuanFocusHTML() {
    var exams = [['2024', D.exam2024], ['2025', D.exam2025], ['2026', D.exam2026]];
    var rows = SICHUAN_GROUPS.map(function (g) {
      var c = {'2024': 0, '2025': 0, '2026': 0};
      exams.forEach(function (y) { y[1].questions.forEach(function (q) { if (g.tags.indexOf(q.tag) >= 0) c[y[0]]++; }); });
      return {name: g.name, link: g.link, c: c, total: c['2024'] + c['2025'] + c['2026']};
    });
    rows.sort(function (a, b) { return b.total - a.total; });
    var body = rows.map(function (r) {
      return '<tr><td><a href="' + r.link + '"><b>' + esc(r.name) + '</b></a></td><td class="c num">' + r.c['2024'] + '</td><td class="c num">' + r.c['2025'] + '</td><td class="c num">' + r.c['2026'] + '</td><td class="c num"><b>' + r.total + '</b></td><td><a href="' + r.link + '">去学 →</a></td></tr>';
    }).join('');
    return '<div class="section"><div class="sec-h"><h2>四川考向：Part I 考点统计</h2><span class="sub">2024–2026 共60题</span></div><div class="tablewrap"><table><thead><tr><th>考点</th><th class="c">2024</th><th class="c">2025</th><th class="c">2026</th><th class="c">合计</th><th>对应专题</th></tr></thead><tbody>' + body + '</tbody></table></div><p class="note">优先学：词义辨析、虚拟语气、固定搭配/句型、从句、冠词/介词/代词、定语从句。</p></div>';
  }
  function diagSummaryHTML() {
    var g = GMAP['sichuan_diag']; if (!g) return '';
    var rows = g.questions.map(function (q, i) {
      var a = state.ans['sichuan_diag:' + (i + 1)];
      var st = !a ? '<span class="muted">未答</span>' : (a.ok ? '<b style="color:#2f7a4e">✔ 对</b>' : '<b style="color:#b23a2e">✘ 错</b>');
      return '<tr><td>Q' + (i + 1) + ' ' + esc(q.cat) + '</td><td class="c">' + st + '</td><td><a href="' + q.link + '">去补 →</a></td></tr>';
    }).join('');
    var wrongCats = g.questions.filter(function (q, i) { var a = state.ans['sichuan_diag:' + (i + 1)]; return a && !a.ok; }).map(function (q) { return q.cat; });
    var done = g.questions.every(function (q, i) { return !!state.ans['sichuan_diag:' + (i + 1)]; });
    var tip = !done ? '做完6题看补课顺序。' : (wrongCats.length ? '优先补：' + wrongCats.join('、') + '。' : '全对，转到下方高频考点表或直接做真题。');
    return '<div class="section"><div class="sec-h"><h2>诊断结果</h2><span class="sub">答错先补对应专题</span></div><div class="tablewrap"><table><thead><tr><th>题号 / 考点</th><th class="c">结果</th><th>对应专题</th></tr></thead><tbody>' + rows + '</tbody></table></div><p class="note">' + esc(tip) + '</p></div>';
  }
  function renderExamVideos() {
    var V = D.examVideos || {lessons: [], courseUrl: ''};
    var done = V.lessons.filter(function (x) { return !!state.examVideos[x.id]; }).length;
    var total = V.lessons.length;
    var pct = total ? Math.round(done * 100 / total) : 0;
    var rows = V.lessons.map(function (x) {
      var ok = !!state.examVideos[x.id];
      var site = x.site ? '<a href="' + x.site + '">对应真题 →</a>' : '<span class="muted">—</span>';
      return '<tr><td><b>' + esc(x.name) + '</b></td><td class="c num">' + esc(x.duration) + '</td><td class="c">' + (ok ? '<b style="color:#2f7a4e">✔ 已听</b>' : '未听') + '</td><td><button type="button" class="btn ghost small ev-know" data-key="' + esc(x.id) + '">' + (ok ? '取消' : '标记已听') + '</button></td><td>' + site + '</td></tr>';
    }).join('');
    return hero('历年真题讲解课', '库课 · 5节', '2022–2026真题讲解视频，按年份打勾。', '<a href="#/syllabus">← 返回考纲与课程</a>') +
      '<div class="wrap"><div class="card"><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><b style="font-size:22px;color:#b8466f" id="evDone">' + done + ' / ' + total + '</b><span class="small muted">已听视频</span><div style="flex:1;min-width:160px"><div class="bar"><i id="evBar" style="width:' + pct + '%"></i></div></div><a class="btn ghost small" href="' + esc(V.courseUrl) + '" target="_blank" rel="noopener">打开库课课程页</a></div><p class="note" style="margin:8px 0 0">视频在库课课程页播放；本站只做进度清单，不保存视频。</p></div>' +
      '<div class="tablewrap" style="margin-top:12px"><table><thead><tr><th>视频</th><th class="c">时长</th><th class="c">状态</th><th>进度</th><th>站内对应</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }
  function renderSichuan() {
    var quiz = D.sichuanDiag ? quizBlockHTML(GMAP['sichuan_diag']) : '';
    return hero('四川定向学', '四川考向', '先做6题诊断，再按高频考点补课。', '<a href="#/home">← 返回总览</a>') +
      '<div class="wrap">' + quiz + '<div style="margin:4px 0 8px"><button type="button" class="btn ghost small" id="diagReset">重置诊断</button></div><div id="diagSummary">' + diagSummaryHTML() + '</div>' + sichuanFocusHTML() + '</div>';
  }
  function renderExam2025() {
    var g23 = D.exam2023 ? quizBlockHTML(D.exam2023) : '';
    var g24 = D.exam2024 ? quizBlockHTML(D.exam2024) : '';
    var g26 = D.exam2026 ? quizBlockHTML(D.exam2026) : '';
    return hero('2023–2026 真题 · Part I', '四年共90题', '2023–2025按公开真题页/PDF核对；2026为公开回忆版。', '<a href="#/home">← 返回总览</a>') +
      '<div class="wrap"><div class="callout">2026翻译在 <a href="#/practice/translate">翻译专项</a>；考向诊断在 <a href="#/sichuan">四川定向</a>；真题讲解视频在 <a href="#/examvideos">历年真题讲解课</a>。</div>' +
      '<div class="section"><div class="sec-h"><h2>2023 年真题 · Part I</h2><span class="sub">30题 · 题目按公开PDF整理，答案本站核对</span></div>' + g23 + '</div>' +
      '<div class="section"><div class="sec-h"><h2>2024 年真题回忆版 · Part I</h2><span class="sub">题目、答案核对自库课公开真题页；解析为本站补充</span></div>' + g24 + '</div>' +
      '<div class="section"><div class="sec-h"><h2>2025 年真题回忆版 · Part I</h2><span class="sub">题目、答案核对自库课公开真题页；解析为本站补充</span></div>' + quizBlockHTML(D.exam2025) + '</div>' +
      '<div class="section"><div class="sec-h"><h2>2026 年真题回忆版 · Part I</h2><span class="sub">来源为公开回忆版，非官方原卷；答案与解析供练习参考</span></div>' + g26 + '</div>' +
      '</div>';
  }

  function renderWriting() {
    var grading = D.writing.grading.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');
    var tmpl = D.writing.templates.map(function (t) {
      return '<div class="card"><h3>' + esc(t.name) + '</h3><ul class="notes" style="color:var(--ink2);font-size:13px">' + t.items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
    }).join('');
    var patterns = D.writing.patterns.map(function (p) {
      return '<tr><td><b>' + esc(p.en) + '</b><br><span class="small muted">' + esc(p.zh) + '</span></td><td>' + esc(p.eg) + '</td></tr>';
    }).join('');
    var prompts = D.writing.prompts.map(function (p) {
      var draft = state.draft[p.id] || '';
      return '<div class="prompt"><div><span class="tag pink">' + esc(p.type) + '</span> <span class="small muted">参考 ' + p.words + ' 词</span></div><h3 style="margin-top:6px">' + esc(p.title) + '</h3><div class="req">' + esc(p.requirement) + '</div>' +
        '<textarea class="draft" data-draft="' + p.id + '" placeholder="先自己写 100 词左右，再展开参考范文对照…">' + esc(draft) + '</textarea><div class="draft-meta"><span>草稿自动保存在本机</span><span id="wc-' + p.id + '">' + wordCount(draft) + ' 词</span></div>' +
        '<details class="model"><summary>查看参考范文与亮点解析</summary><div class="model-essay">' + esc(p.model) + '</div><ul class="notes">' + p.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></details></div>';
    }).join('');
    return hero('短文写作', '25分 · 100词以上', '共 ' + D.writing.prompts.length + ' 篇：2025真题、建议信、通知、议论文、图表、演讲稿、申请信、概要、续写。', '<a href="#/home">← 返回总览</a>') +
      '<div class="wrap"><div class="grid grid-2"><div class="card"><h3>评分自查清单</h3><ul class="notes" style="color:var(--ink2);font-size:13.2px">' + grading + '</ul></div><div class="card"><h3>30 分钟时间分配</h3><p class="small muted" style="margin:0">审题 3 分钟 → 列提纲 4 分钟 → 写作 18 分钟 → 检查 5 分钟。先保证写完，再求句式变化；不确定的高级句型不要硬塞。</p></div></div>' +
      '<div class="section"><div class="sec-h"><h2>三个万能框架</h2><a class="small" href="#/kuke/sentences">库课100个写作高分句型 →</a></div><div class="grid grid-3">' + tmpl + '</div></div>' +
      '<div class="section"><div class="sec-h"><h2>高分句型（用对才加分）</h2></div><div class="tablewrap"><table><thead><tr><th>句型</th><th>例句</th></tr></thead><tbody>' + patterns + '</tbody></table></div></div>' +
      '<div class="section"><div class="sec-h"><h2>题目与参考范文</h2><span class="sub">先写草稿，再看范文</span></div>' + prompts + '</div></div>';
  }

  function renderWrong() {
    var keys = Object.keys(state.wrong);
    var content;
    if (!keys.length) {
      content = '<div class="empty">还没有错题。去 <a href="#/exam2025">真题 Part I</a>、<a href="#/mock">全真模考</a> 或 <a href="#/practice/dialogue">专项训练</a> 做几组题，做错的会自动收进来。</div>';
    } else {
      content = '<div class="subnav"><button type="button" class="btn ghost small" id="wrongClear">清空错题本</button></div>' + keys.map(function (qid) {
        var it = QINDEX[qid]; if (!it) return '';
        var q = it.q, g = it.g, saved = state.wrong[qid];
        var opts = optsOf(g, q).map(function (o) { return '<div>' + esc(o[0]) + '. ' + esc(o[1]) + '</div>'; }).join('');
        var stem = q.stem ? q.stem : (g.title + ' ' + q.q);
        return '<div class="wrongcard"><div class="wq"><span class="qno">' + esc(g.title) + '</span> ' + esc(stem) + '</div><div class="small muted" style="margin-top:5px;display:grid;gap:2px">' + opts + '</div><div class="wa">你的答案：<b style="color:var(--red)">' + esc(saved && saved.picked ? saved.picked : '未答') + '</b> · 正确答案：<b style="color:var(--green)">' + esc(q.ans) + '</b></div><div class="note" style="margin-top:4px">' + esc(q.exp || '') + '</div><div style="margin-top:7px"><button type="button" class="btn ghost small wrong-remove" data-qid="' + qid + '">移出错题本</button> <a class="btn ghost small" href="' + backLink(g) + '">回到练习</a></div></div>';
      }).join('');
    }
    return hero('错题本', '错题复盘', '做错的题自动收进来，做对后移出。', '<a href="#/home">← 返回总览</a>') + '<div class="wrap">' + content + '</div>';
  }

  function renderSyllabus() {
    var officialTypes = ['补全对话', '词汇与语法结构', '阅读理解', '选词填空', '选句填空', '完形填空', '短文改错', '英译汉', '汉译英', '短文写作'];
    var struct = D.meta.structure.map(function (s) {
      return '<tr><td class="num">' + esc(s.part) + '</td><td><b>' + esc(s.name) + '</b></td><td class="c num"><b>' + s.score + '分</b></td><td>' + esc(s.desc) + '</td></tr>';
    }).join('');
    var secs = D.sources.kukeSections.map(function (s, i) {
      return '<tr><td class="c num">' + (i === 0 ? '赠' : i) + '</td><td><b>' + esc(s.name) + '</b></td><td>' + esc(s.desc) + '</td></tr>';
    }).join('');
    return hero('考纲与课程', '四川专升本考纲', '按四川省大学英语考试要求和库课145课目录组织。', '<a href="#/home">← 返回总览</a>') +
      '<div class="wrap"><div class="card"><h3>官方考试基本信息</h3><p class="small" style="margin:0;color:var(--ink2)">考试时间 120 分钟，满分 150 分（客观题约70%，主观题约30%）；要求掌握约3500个常用单词及搭配、考纲附录语法项目；题型从下列10类中选择部分题型组卷：</p><div class="subnav" style="margin:9px 0 0">' + officialTypes.map(function (t) { return '<span class="tag gray">' + t + '</span>'; }).join('') + '</div></div>' +
      '<div class="section"><div class="sec-h"><h2>2024–2025 实考组卷结构（7部分 · 150分）</h2><span class="sub">2025真题 Part I/III/IV/V/VI/VII 明确标分；2024同型</span></div><div class="tablewrap"><table><thead><tr><th>部分</th><th>题型</th><th class="c">分值</th><th>说明</th></tr></thead><tbody>' + struct + '</tbody></table></div><p class="note">说明：官方考纲是“从10类题型中选择部分组卷”，所以每年题型可能有微调；2024–2025实考采用以上7部分。选句填空、短文改错、汉译英仍在考纲内，本站“题型技巧/专项训练”已做基础覆盖，但优先级低于实考7类。</p></div>' +
      '<div class="section"><div class="sec-h"><h2>库课《2027年-四川-大学英语》课程结构（145课时）</h2><a href="' + D.sources.kukeUrl + '" target="_blank" rel="noopener" class="small">打开库课课程页 →</a></div><div class="tablewrap"><table><thead><tr><th class="c">序</th><th>课程小节</th><th>内容</th></tr></thead><tbody>' + secs + '</tbody></table></div><p class="note">本站把库课的零基础入门+词法+句法压缩为17个语法专题（含零基础入门），把9类题型拆成解题步骤、专项练习和2024–2026真题Part I；库课视频里逐条展开的例句不可能全文照搬，但考点范围与题型结构一一对应。</p><p style="margin:8px 0 0"><a class="btn ghost small" href="#/kukeplan">打开145课逐课学习进度表 →</a></p></div>' +
      '<div class="section"><div class="sec-h"><h2>资料来源</h2></div><div class="card srcs"><p style="margin:0 0 6px">① ' + esc(D.sources.official) + '：<a href="' + D.sources.officialUrl + '" target="_blank" rel="noopener">查看官方 PDF</a></p><p style="margin:0 0 6px">② ' + esc(D.sources.kukeTitle) + '：<a href="' + D.sources.kukeUrl + '" target="_blank" rel="noopener">查看课程页</a></p><p style="margin:0 0 6px">③ ' + esc(D.sources.exam2025Note) + '</p><p style="margin:0">④ 库课《历年真题讲解课》（2022–2026 共5节视频）：<a href="#/examvideos">打开进度页 →</a></p></div></div>' +
      '<div class="callout"><b>怎么用本站：</b>先看 <a href="#/plan">16周计划</a> 确定阶段 → 按 <a href="#/grammar">语法17讲</a> 学规则并做随堂题 → 用 <a href="#/vocab">高频词汇</a> 每天滚动背 → 按 <a href="#/skills">题型技巧</a> 去 <a href="#/practice/dialogue">专项训练</a> → 用 <a href="#/exam2025">2024–2026真题Part I</a>、<a href="#/mock">全真模考</a> 和 <a href="#/writing">写作模板</a> 收口。错题会自动进 <a href="#/wrong">错题本</a>。</div></div>';
  }

  /* ---------- Kuke materials ---------- */
  var KUKE_TABS = [
    ['forms', '易错变形词 400组'], ['phrases', '高频短语 632'], ['sentences', '写作句型 100'],
    ['formulas', '语法公式 64'], ['tips', '提分秘籍 30']
  ];
  function kukeDefaultLimit(tab) { return tab === 'forms' ? 80 : (tab === 'phrases' ? 40 : (tab === 'sentences' ? 30 : (tab === 'formulas' ? 30 : 99))); }
  /* ---------- 易错变形词：客观练习 ---------- */
  var fpSession = null;
  function fpToday() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function fpAddDays(iso, n) { var p = iso.split('-'); var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function fpStatus(item) {
    var r = state.forms[item.id];
    if (!r || !r.seen) return 'unseen';
    if (r.dates && r.dates.length >= 3 && r.random && !r.wrong) return 'mastered';
    return 'review';
  }
  function fpGroupStatus(gid) {
    var g = FP.groups.filter(function (x) { return x.id === gid; })[0];
    if (!g || !g.targets.length) return 'unseen';
    var mastered = 0, seen = 0;
    g.targets.forEach(function (t, i) { var st = fpStatus({id: gid + '_' + i}); if (st === 'mastered') mastered++; if (st !== 'unseen') seen++; });
    if (mastered === g.targets.length) return 'mastered';
    return seen ? 'review' : 'unseen';
  }
  function fpStats() {
    var c = {mastered: 0, review: 0, unseen: 0, due: 0, wrong: 0, attempts: 0, correct: 0}; var today = fpToday();
    FP.items.forEach(function (it) {
      var st = fpStatus(it); c[st]++;
      var r = state.forms[it.id];
      if (r && r.due && r.due <= today) c.due++;
      if (r && r.wrong) c.wrong++;
      if (r) { c.attempts += (r.attempts || 0); c.correct += (r.correct || 0); }
    });
    return c;
  }
  function fpRecord(item, ok, mode) {
    var today = fpToday();
    var r = state.forms[item.id] || {dates: [], random: false, wrong: false, wrongCount: 0, attempts: 0, correct: 0, seen: true};
    r.seen = true; r.attempts++;
    if (ok) {
      r.correct++;
      if (r.dates.indexOf(today) < 0) r.dates.push(today);
      if (mode === 'random') r.random = true;
      r.wrong = false;
      var n = r.dates.length;
      var masteredNow = n >= 3 && r.random;
      r.due = fpAddDays(today, masteredNow ? 30 : (n >= 4 ? 14 : (n === 3 ? 7 : (n === 2 ? 3 : 1))));
    } else {
      r.wrong = true; r.wrongCount = (r.wrongCount || 0) + 1;
      r.dates = []; r.random = false; r.due = today;
    }
    state.forms[item.id] = r; saveState();
  }
  function fpPosLabel(pos) {
    var m = {n: '名词', v: '动词', adj: '形容词', adv: '副词', pl: '复数', sing: '单数', '反义': '反义词', '同义词': '同义词', '比较级': '比较级', '最高级': '最高级', '过去式': '过去式', '过去分词': '过去分词'};
    return m[pos] || pos || '变形';
  }
  function fpShuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function fpQuestion(item, i) {
    var type = i % 5 === 4 ? 'choice' : 'spell';
    var q = {item: item, type: type, answered: false, ok: false, picked: '', redo: false, options: []};
    if (type === 'choice') {
      var zh = item.zh, opts = [zh];
      var pool = FP.items.filter(function (x) { return x.zh !== zh && x.pos === item.pos; });
      if (pool.length < 3) pool = FP.items.filter(function (x) { return x.zh !== zh; });
      fpShuffle(pool);
      for (var k = 0; k < pool.length && opts.length < 4; k++) { if (opts.indexOf(pool[k].zh) < 0) opts.push(pool[k].zh); }
      q.options = fpShuffle(opts);
    }
    return q;
  }
  function fpRuleHint(item) {
    var w = item.word || '';
    var rules = [[/(tion|sion)$/, '词尾 -tion/-sion 常构成名词'], [/(ity|ty)$/, '词尾 -ity/-ty 常构成名词'], [/ment$/, '词尾 -ment 常构成名词'], [/ness$/, '词尾 -ness 常构成名词'], [/(ance|ence)$/, '词尾 -ance/-ence 常构成名词'], [/(able|ible)$/, '词尾 -able/-ible 常构成形容词'], [/(ful|less|ous|ive|al)$/, '词尾 -ful/-ous/-ive/-al 常构成形容词'], [/ly$/, '词尾 -ly 常构成副词'], [/(ize|ise|ify)$/, '词尾 -ize/-ify 常构成动词']];
    for (var i = 0; i < rules.length; i++) { if (rules[i][0].test(w)) return rules[i][1]; }
    return '';
  }
  function fpSelect(mode) {
    var today = fpToday(), all = FP.items.slice();
    if (mode === 'wrong') {
      var wr = all.filter(function (it) { var r = state.forms[it.id]; return r && r.wrong; });
      wr.sort(function (a, b) { return (state.forms[a.id].due || '').localeCompare(state.forms[b.id].due || ''); });
      return wr.slice(0, 10);
    }
    if (mode === 'random') {
      var seenItems = all.filter(function (it) { return fpStatus(it) !== 'unseen'; });
      return fpShuffle(seenItems).slice(0, 20);
    }
    var due = [], unseen = [], rest = [];
    all.forEach(function (it) {
      var r = state.forms[it.id], st = fpStatus(it);
      if (r && r.due && r.due <= today) due.push(it);
      else if (st === 'unseen') unseen.push(it);
      else rest.push(it);
    });
    due.sort(function (a, b) { return (state.forms[a.id].due || '').localeCompare(state.forms[b.id].due || ''); });
    var picked = due.concat(unseen, fpShuffle(rest)).slice(0, 10);
    return fpShuffle(picked);
  }
  function fpSelectRange(start, end) {
    var today = fpToday(), all = FP.items.filter(function (it) { return it.idx >= start && it.idx <= end; });
    var due = [], unseen = [], rest = [];
    all.forEach(function (it) {
      var r = state.forms[it.id], st = fpStatus(it);
      if (r && r.due && r.due <= today) due.push(it);
      else if (st === 'unseen') unseen.push(it);
      else rest.push(it);
    });
    due.sort(function (a, b) { return (state.forms[a.id].due || '').localeCompare(state.forms[b.id].due || ''); });
    return fpShuffle(due.concat(unseen, fpShuffle(rest)).slice(0, 10));
  }
  function fpStartRange() {
    var sel = document.getElementById('fpRange'); var val = sel ? sel.value : '1-50';
    var parts = val.split('-'); var items = fpSelectRange(Number(parts[0]), Number(parts[1]));
    if (!items.length) { fpSession = {empty: true, mode: 'range', emptyMsg: '这个范围没有可练内容。'}; updateFormsPractice(); return; }
    var hasNew = items.some(function (it) { return fpStatus(it) === 'unseen'; });
    fpSession = {mode: 'range', items: items.map(function (it, i) { return fpQuestion(it, i); }), idx: 0, done: false, original: items.length, phase: hasNew ? 'preview' : 'quiz', wrongItems: []};
    updateFormsPractice();
  }
  function fpStart(mode) {
    var items = fpSelect(mode);
    if (!items.length) { fpSession = {empty: true, mode: mode, emptyMsg: mode === 'wrong' ? '当前没有错题。先做今日练习。' : '还没有已练内容，先做今日练习。'}; updateFormsPractice(); return; }
    var hasNew = items.some(function (it) { return fpStatus(it) === 'unseen'; });
    fpSession = {mode: mode, items: items.map(function (it, i) { return fpQuestion(it, i); }), idx: 0, done: false, original: items.length, phase: (mode === 'daily' && hasNew) ? 'preview' : 'quiz', wrongItems: []};
    updateFormsPractice();
  }
  function fpCurrent() { return fpSession && !fpSession.done && fpSession.phase === 'quiz' ? fpSession.items[fpSession.idx] : null; }
  function fpSubmitAnswer(val) {
    var q = fpCurrent(); if (!q || q.answered) return;
    var norm = String(val || '').trim().toLowerCase().replace(/\s+/g, '');
    var ok = q.type === 'spell' ? q.item.alts.indexOf(norm) >= 0 : norm === q.item.zh.toLowerCase();
    q.answered = true; q.ok = ok; q.picked = String(val || '').trim();
    fpRecord(q.item, ok, fpSession.mode);
    if (!ok && !q.redo) { fpSession.wrongItems = fpSession.wrongItems || []; if (!fpSession.wrongItems.some(function (x) { return x.id === q.item.id; })) fpSession.wrongItems.push(q.item); var clone = fpQuestion(q.item, fpSession.items.length); clone.redo = true; fpSession.items.push(clone); }
    updateFormsPractice();
  }
  function fpNext() {
    if (!fpSession || fpSession.done) return;
    if (!fpSession.items[fpSession.idx] || !fpSession.items[fpSession.idx].answered) return;
    if (fpSession.idx + 1 < fpSession.items.length) fpSession.idx++;
    else { fpSession.done = true; updateFormsPractice(); fpRefreshList(); return; }
    updateFormsPractice();
  }
  function fpSummaryHTML() {
    var qs = fpSession.items, first = qs.filter(function (q) { return !q.redo; });
    var ok = first.filter(function (q) { return q.ok; }).length;
    var wrong = fpSession.wrongItems || [];
    var wrongHTML = wrong.length ? '<div class="fp-wrong"><b>本轮错题：</b>' + wrong.map(function (it) { return '<div>' + esc(it.base) + ' → ' + esc(fpPosLabel(it.pos)) + ' <b>' + esc(it.word) + '</b>（' + esc(it.zh) + '）</div>'; }).join('') + '</div>' : '<p class="note">本轮全对。</p>';
    return '<div class="card fp-card"><h3>练习结果</h3><p style="margin:6px 0"><b style="font-size:22px;color:#b8466f">首次答对 ' + ok + ' / ' + first.length + '</b></p>' + wrongHTML + '<div class="subnav">' + (wrong.length ? '<button type="button" class="btn small" id="fpRedoWrong">重做错题</button>' : '') + '<button type="button" class="btn ghost small" id="fpExit">返回</button></div></div>';
  }
  function fpRender() {
    if (fpSession && fpSession.empty) {
      return '<div class="card fp-card"><p class="note">' + esc(fpSession.emptyMsg || '当前没有可练内容。') + '</p><button type="button" class="btn ghost small" id="fpExit">返回</button></div>';
    }
    if (fpSession && fpSession.done) return fpSummaryHTML();
    if (!fpSession) {
      var st = fpStats();
      return '<div class="card fp-card"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><h3 style="margin:0">易错变形词练习</h3><span class="small muted">400组 · 已掌握 ' + st.mastered + ' / 481 条 · 待巩固 ' + st.review + ' · 未练 ' + st.unseen + '</span></div><p class="note" style="margin:6px 0 8px">规则：看题作答，自动判分；答错本轮重做。3 个不同日期答对且含 1 次随机抽查才算已掌握；已掌握每 30 天抽查一次。</p><div class="subnav"><button type="button" class="btn small" id="fpStartDaily">开始今日练习（10题）</button><button type="button" class="btn ghost small" id="fpStartRandom">随机抽查（20题）</button><button type="button" class="btn ghost small" id="fpStartWrong">错题重练（' + st.wrong + '）</button></div><div class="subnav" style="margin-top:6px"><select id="fpRange" class="fp-range"><option value="1-50">第1–50组</option><option value="51-100">第51–100组</option><option value="101-150">第101–150组</option><option value="151-200">第151–200组</option><option value="201-250">第201–250组</option><option value="251-300">第251–300组</option><option value="301-350">第301–350组</option><option value="351-400">第351–400组</option></select><button type="button" class="btn ghost small" id="fpStartRange">练这个范围（10题）</button></div>' + ((st.due || st.attempts) ? '<p class="small muted" style="margin:6px 0 0">' + (st.due ? '今日到期 ' + st.due + ' 条。' : '') + (st.attempts ? ' 累计答题 ' + st.attempts + ' 次，正确率 ' + Math.round(st.correct * 100 / st.attempts) + '%。' : '') + '</p>' : '') + '</div>';
    }
    if (fpSession.phase === 'preview') {
      var seenG = {};
      var rows = fpSession.items.filter(function (q) { if (fpStatus(q.item) !== 'unseen') return false; if (seenG[q.item.gid]) return false; seenG[q.item.gid] = true; return true; }).map(function (q) {
        var g = FP.groups.filter(function (x) { return x.id === q.item.gid; })[0];
        var forms = g ? g.targets.map(function (t) { return fpPosLabel(t.pos) + ' ' + t.word + '（' + t.zh + '）'; }).join('　') : q.item.word;
        return '<div class="fp-preview-row"><b>' + esc(q.item.base) + '</b>（' + esc(q.item.baseZh) + '）　' + esc(forms) + '</div>';
      }).join('');
      return '<div class="card fp-card"><h3>先看本轮新词</h3><p class="note" style="margin:6px 0 8px">先读一遍新词形，再开始做题；到期复习的旧词直接考。</p><div class="fp-preview">' + rows + '</div><div class="subnav"><button type="button" class="btn small" id="fpBeginQuiz">看完了，开始做题</button><button type="button" class="btn ghost small" id="fpExit">退出</button></div></div>';
    }
    var q = fpCurrent(); if (!q) return '';
    var total = fpSession.items.length;
    var answered = q.answered;
    var prompt;
    if (q.type === 'spell') {
      prompt = '<div class="fp-prompt"><b>' + esc(q.item.base) + '</b>（' + esc(q.item.baseZh) + '）→ ' + esc(fpPosLabel(q.item.pos)) + '：<b>______</b>（' + esc(q.item.zh) + '）</div><div class="fp-inputrow"><input id="fpInput" class="fp-input" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="输入英文变形"' + (answered ? ' disabled' : '') + '><button type="button" class="btn small" id="fpSubmit"' + (answered ? ' disabled' : '') + '>提交</button></div>';
    } else {
      var opts = q.options.map(function (o) {
        var cls = 'opt fp-opt';
        if (answered) { if (o === q.item.zh) cls += ' correct'; if (o === q.picked && !q.ok) cls += ' wrong'; }
        return '<button type="button" class="' + cls + '" data-val="' + esc(o) + '"' + (answered ? ' disabled' : '') + '>' + esc(o) + '</button>';
      }).join('');
      prompt = '<div class="fp-prompt"><b>' + esc(q.item.word) + '</b> 的中文意思是？</div><div class="fp-opts">' + opts + '</div>';
    }
    var fb = '';
    if (answered) {
      var hint = fpRuleHint(q.item);
      fb = '<div class="qfb show ' + (q.ok ? 'ok' : 'bad') + '">' + (q.ok ? '<b>✔ 答对。</b>' : '<b>✘ 答错，正确答案：' + esc(q.item.word) + '。</b>') + ' ' + esc(q.item.base) + ' → ' + esc(q.item.word) + '（' + esc(q.item.zh) + '）' + (hint ? '<br><span class="small muted">' + esc(hint) + '</span>' : '') + '</div><div style="margin-top:8px"><button type="button" class="btn small" id="fpNext">' + (fpSession.idx + 1 < total ? '下一题' : '查看结果') + '</button></div>';
    }
    return '<div class="card fp-card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span class="small muted">' + (fpSession.mode === 'random' ? '随机抽查' : (fpSession.mode === 'wrong' ? '错题重练' : (fpSession.mode === 'range' ? '范围练习' : '今日练习'))) + ' · 第 ' + (fpSession.idx + 1) + ' / ' + total + ' 题' + (q.redo ? ' · 错题重做' : '') + '</span><button type="button" class="btn ghost small" id="fpExit">退出</button></div><div class="fp-progress"><i style="width:' + Math.round(fpSession.idx * 100 / total) + '%"></i></div>' + prompt + fb + '</div>';
  }
  function updateFormsPractice() {
    var el = document.getElementById('formsPractice'); if (el) el.innerHTML = fpRender();
    var inp = document.getElementById('fpInput'); if (inp) { inp.focus(); }
  }
  function fpRefreshList() {
    var el = document.getElementById('kukeList'); if (el && kukeTab === 'forms') el.innerHTML = kukeListHTML();
  }

  function kukeItems(tab) {
    if (tab === 'forms') return K.forms.map(function (x, i) { return { n: i + 1, text: x, key: 'f' + (i + 1) }; });
    if (tab === 'phrases') return K.phrases.map(function (x) { return { n: x.n, head: x.head, text: x.body, key: 'p' + x.n }; });
    if (tab === 'sentences') return K.w100.map(function (x) { return { n: x.n, text: x.text, key: 'w' + x.n }; });
    if (tab === 'formulas') return K.formulas.map(function (x) { return { n: x.n, text: x.text, key: 'u' + x.n }; });
    return K.tips.map(function (x) { return { n: x.n, text: x.text, key: 't' + x.n }; });
  }
  function kukeListHTML() {
    var tab = kukeTab;
    var all = kukeItems(tab);
    var q = kukeQuery.trim().toLowerCase();
    var list = all.filter(function (it) {
      if (!q) return true;
      return ((it.head || '') + ' ' + it.text).toLowerCase().indexOf(q) >= 0;
    });
    var total = list.length;
    var shown = list.slice(0, kukeLimit);
    var mastered = 0;
    all.forEach(function (it) { if (state.kuke[it.key]) mastered++; });
    var cards = shown.map(function (it) {
      var on = !!state.kuke[it.key];
      var btn = tab === 'tips' ? '' : '<button type="button" class="vbtn kbtn' + (on ? ' on' : '') + '" data-key="' + it.key + '">' + (on ? '已会 ✓' : '标记已会') + '</button>';
      if (tab === 'forms') { var gst = fpGroupStatus(it.key); btn = '<span class="tag ' + (gst === 'mastered' ? 'pink' : 'gray') + '">' + (gst === 'mastered' ? '已掌握' : (gst === 'review' ? '待巩固' : '未练')) + '</span>'; }
      if (tab === 'phrases') {
        var pst = phGroupStatus(it.n); btn = '<span class="tag ' + (pst === 'mastered' ? 'pink' : 'gray') + '">' + (pst === 'mastered' ? '已掌握' : (pst === 'review' ? '待巩固' : '未练')) + '</span>';
        return '<div class="kcard"><div class="vtop"><div><span class="knum">' + it.n + '</span> <b class="khead">' + esc(it.head || '') + '</b></div>' + btn + '</div><div class="kbody">' + esc(it.text) + '</div></div>';
      }
      return '<div class="kcard"><div class="vtop"><div class="ktext"><span class="knum">' + it.n + '</span> ' + esc(it.text) + '</div>' + btn + '</div></div>';
    }).join('');
    if (!cards) cards = '<div class="empty">没有找到匹配内容，换个关键词试试。</div>';
    var more = list.length > shown.length ? '<div style="text-align:center;margin:12px 0"><button type="button" class="btn ghost" id="kukeMore">加载更多（已显示 ' + shown.length + ' / ' + total + '）</button></div>' : '';
    var countText = tab === 'forms' ? ('当前显示 ' + shown.length + ' / ' + total + ' 组 · 全部 ' + all.length + ' 组 · 已掌握 ' + fpStats().mastered + ' / 481 条变形') : (tab === 'phrases' ? ('当前显示 ' + shown.length + ' / ' + total + ' 条 · 全部 ' + all.length + ' 条 · 已掌握 ' + phStats().mastered + ' / ' + PH.items.length + ' 条短语') : ('当前显示 ' + shown.length + ' / ' + total + ' 条 · 全部 ' + all.length + ' 条 · 已标记已会 ' + mastered + ' 条'));
    return '<div class="kcount">' + countText + '</div><div class="klist">' + cards + '</div>' + more;
  }
  function updateKukeList() {
    var el = document.getElementById('kukeList');
    if (el) el.innerHTML = kukeListHTML();
  }

  /* ---------- 高频短语客观练习 ---------- */
  function phStatus(item) {
    var r = state.phrases[item.id];
    if (!r || !r.seen) return 'unseen';
    if (r.dates && r.dates.length >= 3 && r.random && !r.wrong) return 'mastered';
    return 'review';
  }
  function phStats() {
    var today = fpToday(), out = {total: PH.items.length, seen: 0, mastered: 0, review: 0, unseen: 0, due: 0, wrong: 0, attempts: 0, correct: 0};
    PH.items.forEach(function (it) {
      var r = state.phrases[it.id], st = phStatus(it);
      if (st === 'unseen') out.unseen++;
      else { out.seen++; if (st === 'mastered') out.mastered++; else out.review++; }
      if (r && r.wrong) out.wrong++;
      if (r && r.due && r.due <= today) out.due++;
      if (r) { out.attempts += (r.attempts || 0); out.correct += (r.correct || 0); }
    });
    return out;
  }
  function phGroupStatus(n) {
    var its = PH.items.filter(function (x) { return x.n === n; });
    if (!its.length) return 'unseen';
    var seen = 0, mas = 0;
    its.forEach(function (it) { var st = phStatus(it); if (st !== 'unseen') seen++; if (st === 'mastered') mas++; });
    if (!seen) return 'unseen';
    return mas === its.length ? 'mastered' : 'review';
  }
  function phMark(item, ok) {
    var r = state.phrases[item.id] || {dates: [], random: false, wrong: false, wrongCount: 0, attempts: 0, correct: 0, seen: true};
    if (!r.dates) r.dates = [];
    r.seen = true; r.attempts++;
    if (ok) {
      r.correct++;
      var today = fpToday(), n = 0;
      for (var i = 0; i < r.dates.length; i++) if (r.dates[i] !== today) n++;
      if (phSession && phSession.mode === 'random') r.random = true;
      if (r.dates.indexOf(today) < 0) r.dates.push(today);
      r.wrong = false;
      var masteredNow = r.dates.length >= 3 && r.random && !r.wrong;
      r.due = masteredNow ? fpAddDays(today, 30) : (n === 0 ? fpAddDays(today, 1) : (n === 1 ? fpAddDays(today, 3) : (n === 2 ? fpAddDays(today, 7) : fpAddDays(today, 14))));
    } else {
      r.wrong = true; r.wrongCount = (r.wrongCount || 0) + 1; r.dates = []; r.random = false; r.due = fpToday();
    }
    state.phrases[item.id] = r; saveState();
  }
  function phQuestion(item, i) {
    var dir = i % 2 === 0 ? 'en2zh' : 'zh2en';
    var field = dir === 'en2zh' ? 'zh' : 'en';
    var pool = PH.items.filter(function (x) { return x.id !== item.id && x[field] !== item[field]; });
    var same = pool.filter(function (x) { return x.n === item.n; });
    var src = same.length >= 3 ? same : pool;
    var labels = [item[field]];
    fpShuffle(src.slice()).forEach(function (x) { if (labels.length < 4 && labels.indexOf(x[field]) < 0) labels.push(x[field]); });
    if (labels.length < 4) fpShuffle(pool.slice()).forEach(function (x) { if (labels.length < 4 && labels.indexOf(x[field]) < 0) labels.push(x[field]); });
    return {item: item, dir: dir, prompt: dir === 'en2zh' ? item.en : item.zh, opts: fpShuffle(labels), answer: item[field], picked: null, answered: false, ok: false};
  }
  function phSelect(mode, startN, endN) {
    var today = fpToday(), all = PH.items.filter(function (it) { return !startN || (it.n >= startN && it.n <= endN); });
    if (mode === 'wrong') {
      var wr = all.filter(function (it) { var r = state.phrases[it.id]; return r && r.wrong; });
      wr.sort(function (a, b) { return (state.phrases[a.id].due || '').localeCompare(state.phrases[b.id].due || ''); });
      return wr.slice(0, 10);
    }
    if (mode === 'random') {
      return fpShuffle(all.filter(function (it) { return phStatus(it) !== 'unseen'; })).slice(0, 20);
    }
    var due = [], unseen = [], rest = [];
    all.forEach(function (it) {
      var r = state.phrases[it.id], st = phStatus(it);
      if (r && r.due && r.due <= today) due.push(it);
      else if (st === 'unseen') unseen.push(it);
      else rest.push(it);
    });
    due.sort(function (a, b) { return (state.phrases[a.id].due || '').localeCompare(state.phrases[b.id].due || ''); });
    return fpShuffle(due.concat(unseen, fpShuffle(rest)).slice(0, 10));
  }
  function phStart(mode, startN, endN) {
    var items = phSelect(mode, startN, endN);
    if (!items.length) { phSession = {empty: true, mode: mode, emptyMsg: mode === 'wrong' ? '当前没有短语错题。先做今日练习。' : '还没有已练短语，先做今日练习。'}; updatePhPractice(); return; }
    var hasNew = items.some(function (it) { return phStatus(it) === 'unseen'; });
    phSession = {mode: mode, items: items.map(function (it, i) { return phQuestion(it, i); }), idx: 0, done: false, original: items.length, phase: hasNew ? 'preview' : 'quiz', wrongItems: [], firstCorrect: 0};
    updatePhPractice();
  }
  function phStartRange() {
    var sel = document.getElementById('phRange'); var val = sel ? sel.value : '1-20'; var parts = val.split('-');
    phStart('range', Number(parts[0]), Number(parts[1]));
  }
  function phModeName(mode) { return mode === 'random' ? '随机抽查' : (mode === 'wrong' ? '错题重练' : (mode === 'range' ? '范围练习' : '今日练习')); }
  function phChoose(val) {
    if (!phSession || phSession.phase !== 'quiz' || phSession.done) return;
    var q = phSession.items[phSession.idx]; if (!q || q.answered) return;
    q.picked = val; q.answered = true; q.ok = val === q.answer;
    if (q.ok) phSession.firstCorrect = (phSession.firstCorrect || 0) + 1;
    phMark(q.item, q.ok);
    if (!q.ok && !phSession.wrongItems.some(function (x) { return x.id === q.item.id; })) phSession.wrongItems.push(q.item);
    updatePhPractice();
  }
  function phNext() {
    if (!phSession) return;
    if (phSession.idx + 1 < phSession.items.length) phSession.idx++;
    else { phSession.done = true; updatePhPractice(); phRefreshPhList(); return; }
    updatePhPractice();
  }
  function phSummaryHTML() {
    var total = phSession.original || phSession.items.length, first = phSession.firstCorrect || 0;
    var pct = total ? Math.round(first * 100 / total) : 0;
    var wrongs = phSession.wrongItems || [];
    return '<div class="card fp-card"><h3 style="margin:0 0 6px">本轮完成</h3><p class="note">首次答对 ' + first + ' / ' + total + '（' + pct + '%）。答错已加入错题并重做。</p>' +
      (wrongs.length ? '<div class="fp-wrong"><b>本轮错题</b>' + wrongs.map(function (it) { return '<div class="fp-preview-row">' + esc(it.en) + ' — ' + esc(it.zh) + '</div>'; }).join('') + '</div>' : '<p class="small muted">本轮全对。</p>') +
      '<div class="subnav">' + (wrongs.length ? '<button type="button" class="btn small" id="phRedoWrong">只练错题</button>' : '') + '<button type="button" class="btn ghost small" id="phExit">返回</button></div></div>';
  }
  function phRender() {
    if (phSession && phSession.empty) {
      return '<div class="card fp-card"><p class="note">' + esc(phSession.emptyMsg || '当前没有可练内容。') + '</p><button type="button" class="btn ghost small" id="phExit">返回</button></div>';
    }
    if (phSession && phSession.done) return phSummaryHTML();
    if (!phSession) {
      var st = phStats();
      return '<div class="card fp-card"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><h3 style="margin:0">高频短语练习</h3><span class="small muted">' + PH.items.length + ' 条 · 已掌握 ' + st.mastered + ' · 待巩固 ' + st.review + ' · 未练 ' + st.unseen + '</span></div><p class="note" style="margin:6px 0 8px">看英文选中文 / 看中文选英文，自动判分；答错本轮重做。3 个不同日期答对且含 1 次随机抽查才算已掌握。</p><div class="subnav"><button type="button" class="btn small" id="phStartDaily">开始今日练习（10题）</button><button type="button" class="btn ghost small" id="phStartRandom">随机抽查（20题）</button><button type="button" class="btn ghost small" id="phStartWrong">错题重练（' + st.wrong + '）</button></div><div class="subnav" style="margin-top:6px"><select id="phRange" class="fp-range"><option value="1-20">第1–20词头</option><option value="21-40">第21–40词头</option><option value="41-60">第41–60词头</option><option value="61-80">第61–80词头</option><option value="81-100">第81–100词头</option><option value="101-120">第101–120词头</option></select><button type="button" class="btn ghost small" id="phStartRange">练这个范围（10题）</button></div></div>';
    }
    if (phSession.phase === 'preview') {
      var rows = phSession.items.filter(function (q) { return phStatus(q.item) === 'unseen'; }).map(function (q) { return '<div class="fp-preview-row"><b>' + esc(q.item.en) + '</b>　' + esc(q.item.zh) + '</div>'; }).join('');
      return '<div class="card fp-card"><div class="fp-top"><span>先看本轮新短语</span><span>' + phSession.original + ' 题</span></div>' + (rows || '<p class="note">本轮都是复习内容。</p>') + '<div class="subnav" style="margin-top:10px"><button type="button" class="btn small" id="phBeginQuiz">开始答题</button><button type="button" class="btn ghost small" id="phExit">返回</button></div></div>';
    }
    var q = phSession.items[phSession.idx];
    var opts = q.opts.map(function (o) {
      var cls = 'opt ph-opt';
      if (q.answered) { if (o === q.answer) cls += ' ok'; else if (o === q.picked) cls += ' bad'; }
      return '<button type="button" class="' + cls + '" data-val="' + esc(o) + '">' + esc(o) + '</button>';
    }).join('');
    var fb = q.answered ? '<div class="qfb show ' + (q.ok ? 'ok' : 'bad') + '">' + (q.ok ? '<b>✔ 答对。</b>' : '<b>✘ 答错，正确答案：' + esc(q.answer) + '。</b>') + ' <span class="small">' + esc(q.item.en) + ' — ' + esc(q.item.zh) + '</span></div><div style="margin-top:8px"><button type="button" class="btn small" id="phNext">' + (phSession.idx + 1 < phSession.items.length ? '下一题' : '看结果') + '</button></div>' : '';
    var prompt = q.dir === 'en2zh' ? '<b>' + esc(q.prompt) + '</b> 的中文意思是？' : '“' + esc(q.prompt) + '” 的英文短语是？';
    return '<div class="card fp-card"><div class="fp-top"><span>高频短语 · ' + phModeName(phSession.mode) + '</span><span>' + (phSession.idx + 1) + ' / ' + phSession.items.length + '</span></div><div class="fp-prompt">' + prompt + '</div><div class="fp-opts">' + opts + '</div>' + fb + '</div>';
  }
  function updatePhPractice() { var el = document.getElementById('phrasesPractice'); if (el) el.innerHTML = phRender(); }
  function phRefreshPhList() { var el = document.getElementById('kukeList'); if (el && kukeTab === 'phrases') el.innerHTML = kukeListHTML(); }
  function phRefreshList() { phRefreshPhList(); }

  function renderKuke(tab) {
    var valid = KUKE_TABS.some(function (t) { return t[0] === tab; });
    if (!valid) tab = 'forms';
    if (kukeTab !== tab) { kukeQuery = ''; }
    kukeTab = tab;
    kukeLimit = kukeDefaultLimit(tab);
    var tabs = KUKE_TABS.map(function (t) { return '<a href="#/kuke/' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + t[1] + '</a>'; }).join('');
    var desc = '内容取自库课《2027年-四川-大学英语》第一章赠品讲义 PDF：400组高频易错变形词、近5年真题必背高频短语（120个词头，讲义标注632个短语）、100个写作万能高分句型、语法必背公式（PDF正文可提取64条编号公式）和30条考前提分急救秘籍。原始讲义的文字和顺序保留，只清理了页码与排版符号。';
    return hero('库课讲义资料库', 'KUKE · 库课赠品讲义原文整理', desc, '<a href="#/home">← 返回总览</a>') +
      '<div class="wrap"><div class="callout">易错变形词和高频短语都可直接练习，自动判分；其他资料先浏览，视频进度在 <a href="#/kukeplan">145课进度表</a> 打勾。</div>' +
      '<div class="subnav" style="margin-top:12px">' + tabs + '</div>' +
      (tab === 'forms' ? '<div id="formsPractice">' + fpRender() + '</div>' : '') +
      (tab === 'phrases' ? '<div id="phrasesPractice">' + phRender() + '</div>' : '') +
      '<div class="vocab-tools"><input id="kukeSearch" type="search" placeholder="搜索单词、短语、句型或公式，例如：absorb / whether / 建议"><span class="small muted">搜索会显示全部匹配项</span></div>' +
      '<div id="kukeList">' + kukeListHTML() + '</div>' +
      '<p class="note" style="margin-top:12px">来源：库课《2027年-四川-大学英语》第一章赠品资料（课时1–4、30–34讲义）。讲义封面标注“400组/632个/100个/86个/30个”，其中语法公式 PDF 可直接提取64条编号公式，其余以正文实际条目为准；本站未改写原意。</p></div>';
  }

  function kukePlanCount() {
    var total = 0, done = 0;
    (D.kukePlan || []).forEach(function (sec) { sec.lessons.forEach(function (l) { total++; if (state.kukePlan[l.n]) done++; }); });
    return {total: total, done: done};
  }
  function renderKukePlan() {
    var c = kukePlanCount();
    var pct = c.total ? Math.round(c.done * 100 / c.total) : 0;
    var secs = (D.kukePlan || []).map(function (sec) {
      var rows = sec.lessons.map(function (l) {
        var on = !!state.kukePlan[l.n];
        return '<label class="task' + (on ? ' done' : '') + '"><input type="checkbox" class="kplan-check" data-klid="' + l.n + '"' + (on ? ' checked' : '') + '><span><b>课时' + l.n + '</b> ' + esc(l.t) + '</span></label>';
      }).join('');
      return '<div class="section"><div class="sec-h"><h2>' + esc(sec.title) + ' <span class="small muted">' + esc(sec.range) + '</span></h2><a class="small" href="' + sec.link + '">' + esc(sec.linkName) + ' →</a></div><div class="card"><div class="grid grid-2" style="gap:4px 14px">' + rows + '</div></div></div>';
    }).join('');
    return hero('库课145课进度表', '145课时', '逐课打勾，每节附对应站内学习页。', '<a href="#/syllabus">← 返回考纲与课程</a>') +
      '<div class="wrap"><div class="card"><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><b style="font-size:22px;color:#b8466f" id="kplanDone">' + c.done + ' / ' + c.total + '</b><span class="small muted">已看完课时</span><div style="flex:1;min-width:160px"><div class="bar"><i id="kplanBar" style="width:' + pct + '%"></i></div></div><a class="btn ghost small" href="' + D.sources.kukeUrl + '" target="_blank" rel="noopener">打开库课课程页</a></div><p class="note" style="margin:8px 0 0">逐课打勾；每节对应站内学习页。视频未逐句转写。</p></div>' + secs + '</div>';
  }

  function render() {
    if (!location.hash) { try { history.replaceState(null, '', '#/home'); } catch (e) { location.hash = '#/home'; } }
    var route = (location.hash || '#/home').replace(/^#\/?/, '').split('/');
    var page = route[0] || 'home';
    var arg = route[1] || '';
    var html, navPage = page;
    if (page === 'home') html = renderHome();
    else if (page === 'plan') html = renderPlan();
    else if (page === 'grammar') html = arg ? renderGrammarDetail(arg) : renderGrammarList();
    else if (page === 'skills') html = arg ? renderSkillsDetail(arg) : renderSkillsList();
    else if (page === 'vocab') html = renderVocab();
    else if (page === 'vocab3400') html = renderVocab3400();
    else if (page === 'practice') html = renderPractice(arg || 'dialogue');
    else if (page === 'exam2025') html = renderExam2025();
    else if (page === 'sichuan') html = renderSichuan();
    else if (page === 'examvideos') html = renderExamVideos();
    else if (page === 'mock') html = renderMock(arg);
    else if (page === 'writing') html = renderWriting();
    else if (page === 'wrong') html = renderWrong();
    else if (page === 'kuke') html = renderKuke(arg || 'forms');
    else if (page === 'syllabus') html = renderSyllabus();
    else if (page === 'kukeplan') html = renderKukePlan();
    else { html = renderHome(); page = 'home'; navPage = 'home'; }
    document.body.setAttribute('data-page', navPage);
    document.getElementById('app').innerHTML = html;
    updateNav(navPage);
    document.title = ({
      home: '小野寺 · 英语提分站｜2027 四川专升本大学英语',
      plan: '90→120 学习计划｜小野寺英语提分站',
      grammar: '语法17讲｜小野寺英语提分站',
      skills: '题型技巧｜小野寺英语提分站',
      vocab: '高频词汇｜小野寺英语提分站',
      vocab3400: '大纲3400词表｜小野寺英语提分站',
      practice: '专项训练｜小野寺英语提分站',
      exam2025: '真题 Part I 2024-2026｜小野寺英语提分站',
      sichuan: '四川定向学｜小野寺英语提分站',
      examvideos: '历年真题讲解课｜小野寺英语提分站',
      mock: '全真模拟卷｜小野寺英语提分站',
      writing: '写作模板｜小野寺英语提分站',
      wrong: '错题本｜小野寺英语提分站',
      kuke: '库课讲义资料库｜小野寺英语提分站',
      syllabus: '考纲与课程｜小野寺英语提分站',
      kukeplan: '库课145课进度表｜小野寺英语提分站'
    })[page] || '小野寺 · 英语提分站';
    if (page === 'mock') document.title = (arg === 'mock2' ? '全真模拟卷（二）' : '全真模拟卷（一）') + '｜小野寺英语提分站';
    if (page === 'vocab') updateVocabList();
    if (page === 'vocab3400') updateV3400List();
    window.scrollTo(0, 0);
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target;
    var pho = t.closest ? t.closest('.ph-opt') : null;
    if (pho) { phChoose(pho.getAttribute('data-val')); return; }
    var fpo = t.closest ? t.closest('.fp-opt') : null;
    if (fpo) { fpSubmitAnswer(fpo.getAttribute('data-val')); return; }
    if (t.id === 'phBeginQuiz') { if (phSession) { phSession.phase = 'quiz'; updatePhPractice(); } return; }
    if (t.id === 'phStartRange') { phStartRange(); return; }
    if (t.id === 'phStartDaily') { phStart('daily'); return; }
    if (t.id === 'phStartRandom') { phStart('random'); return; }
    if (t.id === 'phStartWrong') { phStart('wrong'); return; }
    if (t.id === 'phNext') { phNext(); return; }
    if (t.id === 'phExit') { phSession = null; updatePhPractice(); phRefreshPhList(); return; }
    if (t.id === 'phRedoWrong') {
      var pwi = (phSession && phSession.wrongItems) ? phSession.wrongItems.slice(0, 10) : [];
      if (pwi.length) { phSession = {mode: 'wrong', items: pwi.map(function (it, i) { return phQuestion(it, i); }), idx: 0, done: false, original: pwi.length, phase: 'quiz', wrongItems: [], firstCorrect: 0}; updatePhPractice(); }
      else { phSession = null; phStart('wrong'); }
      return;
    }
    var opt = t.closest ? t.closest('.opt') : null;
    if (opt) { handleOpt(opt); return; }
    if (t.id === 'fpBeginQuiz') { if (fpSession) { fpSession.phase = 'quiz'; updateFormsPractice(); } return; }
    if (t.id === 'fpStartRange') { fpStartRange(); return; }
    if (t.id === 'fpStartDaily') { fpStart('daily'); return; }
    if (t.id === 'fpStartRandom') { fpStart('random'); return; }
    if (t.id === 'fpStartWrong') { fpStart('wrong'); return; }
    if (t.id === 'fpSubmit') { var fi = document.getElementById('fpInput'); fpSubmitAnswer(fi ? fi.value : ''); return; }
    if (t.id === 'fpNext') { fpNext(); return; }
    if (t.id === 'fpExit') { fpSession = null; updateFormsPractice(); fpRefreshList(); return; }
    if (t.id === 'fpRedoWrong') {
      var wi = (fpSession && fpSession.wrongItems) ? fpSession.wrongItems.slice(0, 10) : [];
      if (wi.length) { fpSession = {mode: 'wrong', items: wi.map(function (it, i) { return fpQuestion(it, i); }), idx: 0, done: false, original: wi.length, phase: 'quiz', wrongItems: []}; updateFormsPractice(); }
      else { fpSession = null; fpStart('wrong'); }
      return;
    }
    if (t.id === 'mockStart') {
      var mStart = activeMock || D.mock; var stStart = mockState(mStart);
      stStart.start = Date.now(); stStart.submitted = false; stStart.used = 0; saveState(); render(); return;
    }
    if (t.id === 'mockSubmit') {
      if (confirm('确定交卷吗？交卷后会停止计时并显示客观题得分。')) {
        var mSub = activeMock || D.mock; var stSub = mockState(mSub);
        if (stSub.start) stSub.used = Math.min(mSub.minutes * 60, Math.floor((Date.now() - stSub.start) / 1000));
        stSub.submitted = true; saveState(); render();
      }
      return;
    }
    if (t.id === 'mockReset') {
      if (confirm('确定重置本卷吗？本卷所有题目答案和作文草稿会清空，其他练习不受影响。')) {
        var mRst = activeMock || D.mock;
        mRst.sections.forEach(function (sec) { sec.groups.forEach(function (gid) {
          var g = GMAP[gid]; if (!g) return; g.questions.forEach(function (q, i) { var qid = gid + ':' + (i + 1); delete state.ans[qid]; delete state.wrong[qid]; });
        }); });
        if (state.mocks) delete state.mocks[mRst.id];
        delete state.draft[mockDraftKey(mRst)]; saveState(); render();
      }
      return;
    }
    var submit = t.closest ? t.closest('.pick-submit') : null;
    if (submit) { handlePick(submit); return; }
    var wr = t.closest ? t.closest('.wrong-remove') : null;
    if (wr) {
      var qid = wr.getAttribute('data-qid');
      delete state.wrong[qid]; delete state.ans[qid]; saveState(); render(); return;
    }
    if (t.id === 'wrongClear') {
      if (confirm('确定清空错题本吗？')) { state.wrong = {}; saveState(); render(); }
      return;
    }
    var vk = t.closest ? t.closest('.vocab-know') : null;
    if (!vk) vk = (t.classList && t.classList.contains('vbtn') && !t.classList.contains('kbtn')) ? t : null;
    if (vk) {
      var term = vk.getAttribute('data-term');
      if (state.vocab[term]) delete state.vocab[term]; else state.vocab[term] = true;
      saveState(); updateVocabList(); updateV3400List(); return;
    }
    var evb = t.closest ? t.closest('.ev-know') : null;
    if (evb) { var evk = evb.getAttribute('data-key'); if (state.examVideos[evk]) delete state.examVideos[evk]; else state.examVideos[evk] = true; saveState(); render(); return; }
    var vcat = t.getAttribute ? t.getAttribute('data-vcat') : null;
    if (vcat) {
      vocabCat = vcat;
      Array.prototype.forEach.call(document.querySelectorAll('#vocabCats button'), function (b) { b.classList.toggle('on', b.getAttribute('data-vcat') === vocabCat); });
      updateVocabList(); return;
    }
    var kb = t.closest ? t.closest('.kbtn') : null;
    if (kb) {
      var key = kb.getAttribute('data-key');
      if (state.kuke[key]) delete state.kuke[key]; else state.kuke[key] = true;
      saveState(); updateKukeList(); return;
    }
    var vl = t.getAttribute ? t.getAttribute('data-vletter') : null;
    if (vl) { v3400Letter = vl; v3400Limit = 100; Array.prototype.forEach.call(document.querySelectorAll('#v3400Letters button'), function (b) { b.classList.toggle('on', b.getAttribute('data-vletter') === v3400Letter); }); updateV3400List(); return; }
    if (t.id === 'v3400More') { v3400Limit += 200; updateV3400List(); return; }
    if (t.id === 'diagReset') { var dg = GMAP['sichuan_diag']; if (dg) dg.questions.forEach(function (q, i) { var qid = 'sichuan_diag:' + (i + 1); delete state.ans[qid]; delete state.wrong[qid]; }); saveState(); render(); return; }
    if (t.id === 'kukeMore') {
      kukeLimit += kukeTab === 'forms' ? 80 : 40;
      updateKukeList(); return;
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target && e.target.id === 'fpInput') { e.preventDefault(); fpSubmitAnswer(e.target.value); return; }
    if (e.key === 'Enter' && fpSession && !fpSession.done) { var cq = fpCurrent(); if (cq && cq.answered) { e.preventDefault(); fpNext(); } }
  });
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'vocabSearch') { vocabQuery = t.value; updateVocabList(); return; }
    if (t.id === 'kukeSearch') { kukeQuery = t.value; kukeLimit = 999; updateKukeList(); return; }
    if (t.id === 'v3400Search') { v3400Query = t.value; v3400Limit = 100; updateV3400List(); return; }
    if (t.classList && t.classList.contains('draft')) {
      var id = t.getAttribute('data-draft');
      state.draft[id] = t.value; saveState();
      var wc = document.getElementById('wc-' + id);
      if (wc) wc.textContent = wordCount(t.value) + ' 词';
    }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.classList && t.classList.contains('plan-check')) {
      var id = t.getAttribute('data-id');
      if (t.checked) state.plan[id] = true; else delete state.plan[id];
      saveState();
      var task = t.closest('.task'); if (task) task.classList.toggle('done', t.checked);
      var tasks = allTasks().length, done = doneTasks(), pct = tasks ? Math.round(done * 100 / tasks) : 0;
      var pd = document.getElementById('planDone'); if (pd) pd.textContent = done + ' / ' + tasks;
      var pb = document.getElementById('planBar'); if (pb) pb.style.width = pct + '%';
      return;
    }
    if (t.classList && t.classList.contains('kplan-check')) {
      var kl = t.getAttribute('data-klid');
      if (t.checked) state.kukePlan[kl] = true; else delete state.kukePlan[kl];
      saveState();
      var lab = t.closest('label'); if (lab) lab.classList.toggle('done', t.checked);
      var kc = kukePlanCount(), kp = kc.total ? Math.round(kc.done * 100 / kc.total) : 0;
      var kd = document.getElementById('kplanDone'); if (kd) kd.textContent = kc.done + ' / ' + kc.total;
      var kb = document.getElementById('kplanBar'); if (kb) kb.style.width = kp + '%';
      return;
    }
    if (t.id === 'vocabHide') {
      vocabHide = t.checked;
      var list = document.getElementById('vocabList');
      if (list) list.classList.toggle('hidemean', vocabHide);
    }
  });
  window.addEventListener('hashchange', render);

  document.getElementById('nav').innerHTML = navHTML();
  render();
  setInterval(mockTick, 1000);
})();