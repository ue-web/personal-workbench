/* =========================================================
   视图层：输入 State，输出 HTML 字符串
   不读写数据库，不绑定事件（设计 §2.3）
   第 3 步：待办列表与侧栏计数
   第 4 步：待办统计条、就地编辑、清空已完成入口
   第 5 步：收支月份标题、月度汇总、按日期分组的流水
   第 6 步：收支流水行内的编辑 / 删除入口与编辑态表单
   第 7 步：支出 / 收入双饼图与最近 6 个月柱状图
   第 8 步：灵感的卡片列表、搜索 / 标签筛选与就地编辑
   第 9 步：灵感配图的卡片 / 预览块
   第 10 步：概览页六项指标、三张卡片与两块小图
   ========================================================= */

var Views = (function () {
  'use strict';

  var PRIO_TXT = { 3: '高', 2: '中', 1: '低' };

  /* ---------- 待办 ---------- */

  /* R-32：两种排序只在组内生效，不改变分组归属 */
  function cmpDue(a, b) {
    if (a.due !== b.due) return a.due < b.due ? -1 : 1;
    return b.priority - a.priority;
  }
  function cmpPrio(a, b) {
    if (b.priority !== a.priority) return b.priority - a.priority;
    if (!a.due && !b.due) return 0;
    if (!a.due) return 1;
    if (!b.due) return -1;
    return a.due < b.due ? -1 : 1;
  }

  /* R-30：未完成按时间分五段 */
  function bucketOf(t, today) {
    if (!t.due) return 'none';
    if (t.due < today) return 'overdue';
    if (t.due === today) return 'today';
    if (t.due <= Util.addDays(today, 7)) return 'week';
    return 'later';
  }

  function dueText(t, today) {
    if (!t.due) return '';
    if (t.done) return Util.formatShort(t.due);
    if (t.due < today) return Util.formatShort(t.due) + ' · 已逾期';
    if (t.due === today) return '今天到期';
    return Util.formatCN(t.due);
  }

  /* 统计条四项（需求 §2.3〔建议〕） */
  function todoStats(state) {
    var today = Util.todayStr();
    var open = (state.todos || []).filter(function (t) { return !t.done; });
    var overdue = open.filter(function (t) { return t.due && t.due < today; });
    var todayDue = open.filter(function (t) { return t.due === today; });
    var done = (state.todos || []).filter(function (t) { return t.done; });

    function item(label, val, tone) {
      return '<div class="stat">'
        + '<span class="stat-lb">' + label + '</span>'
        + '<span class="stat-val' + (tone ? ' ' + tone : '') + '">' + val + '</span>'
        + '</div>';
    }

    return item('未完成', open.length, '')
      + item('今天到期', todayDue.length, 'accent')
      + item('已逾期', overdue.length, overdue.length ? 'warn' : '')
      + item('已完成', done.length, 'ok');
  }

  /* 就地编辑行（R-22 / R-35）：整行换成表单，字段预填原值 */
  function editRow(t, prio) {
    var cur = prio || t.priority;

    function pbtn(v, label) {
      return '<button type="button" data-eprio="' + v + '"'
        + (cur === v ? ' class="on"' : '') + '>' + label + '</button>';
    }

    return '<div class="row todo-row editing" data-edit-id="' + Util.esc(t.id) + '">'
      + '<div class="edit-box">'
      + '<input type="text" class="input ed-text" id="ed-text" maxlength="200"'
      + ' placeholder="要做什么" value="' + Util.esc(t.text) + '">'
      + '<div class="ed-line">'
      + '<input type="date" class="input ed-date" id="ed-date" value="' + Util.esc(t.due) + '">'
      + '<div class="seg ed-prio" role="group" aria-label="优先级">'
      + pbtn(3, '高') + pbtn(2, '中') + pbtn(1, '低')
      + '</div>'
      + '<span class="ed-spacer"></span>'
      + '<button type="button" class="btn btn-primary btn-sm" data-act="save-todo"'
      + ' data-id="' + Util.esc(t.id) + '">保存</button>'
      + '<button type="button" class="btn btn-sm" data-act="cancel-edit">取消</button>'
      + '</div>'
      + '<div class="form-err" id="ed-err" hidden></div>'
      + '</div>'
      + '</div>';
  }

  function todoRow(t, today, editingId, editPrio) {
    if (editingId === t.id) return editRow(t, editPrio);

    var overdue = !t.done && t.due && t.due < today;
    var cls = 'todo-row' + (overdue ? ' overdue' : '') + (t.done ? ' done' : '');
    var due = dueText(t, today);

    return '<div class="row ' + cls + '">'
      + '<button class="chk' + (t.done ? ' on' : '') + '" data-act="toggle-todo"'
      + ' data-id="' + Util.esc(t.id) + '" aria-label="' + (t.done ? '取消完成' : '标记完成') + '">'
      + '<svg viewBox="0 0 12 12" aria-hidden="true">'
      + '<path d="M2 6.2 L4.8 9 L10 3.4"/></svg>'
      + '</button>'
      + '<div class="r-main">'
      + '<div class="r-title">' + Util.esc(t.text) + '</div>'
      + '<div class="r-meta">'
      + '<span class="prio p' + t.priority + '">' + PRIO_TXT[t.priority] + '</span>'
      + (due ? '<span class="due">' + Util.esc(due) + '</span>' : '')
      + '</div>'
      + '</div>'
      + '<div class="r-actions">'
      + '<button class="btn btn-ghost btn-sm" data-act="edit-todo" data-id="'
      + Util.esc(t.id) + '">编辑</button>'
      + '<button class="btn btn-ghost btn-sm" data-act="del-todo" data-id="'
      + Util.esc(t.id) + '">删除</button>'
      + '</div>'
      + '</div>';
  }

  function todoGroup(title, items, today, opts, state) {
    if (!items.length) return '';   /* R-31：空分组不显示标题 */
    var o = opts || {};
    return '<div class="grp-title' + (o.tone ? ' ' + o.tone : '') + '">'
      + '<span class="gt-name">' + Util.esc(title) + '</span>'
      + '<span class="grp-cnt">' + items.length + '</span>'
      + '<span class="gt-line"></span>'
      + (o.action || '')
      + '</div>'
      + '<div class="list">'
      + items.map(function (t) {
        return todoRow(t, today, state.editingId, state.editPrio);
      }).join('')
      + '</div>';
  }

  function todo(state) {
    var today = Util.todayStr();
    var open = state.todos.filter(function (t) { return !t.done; });
    var done = state.todos.filter(function (t) { return t.done; });

    var groups = { overdue: [], today: [], week: [], later: [], none: [] };
    open.forEach(function (t) { groups[bucketOf(t, today)].push(t); });

    var cmp = state.todoSort === 'priority' ? cmpPrio : cmpDue;
    Object.keys(groups).forEach(function (k) { groups[k].sort(cmp); });
    done.sort(function (a, b) { return (b.doneAt || 0) - (a.doneAt || 0); });

    if (!state.todos.length) {
      return '<div class="empty">'
        + '<div class="empty-ico">✓</div>'
        + '<div class="empty-main">还没有待办</div>'
        + '<div class="empty-sub">在上面写一件要做的事，按回车就记下了</div>'
        + '</div>';
    }

    var html = '';
    if (!open.length) {
      html += '<div class="empty empty-lite">'
        + '<div class="empty-main">未完成的事都做完了</div>'
        + '</div>';
    }
    html += todoGroup('已逾期', groups.overdue, today, { tone: 'red' }, state);
    html += todoGroup('今天', groups.today, today, {}, state);
    html += todoGroup('本周内', groups.week, today, {}, state);
    html += todoGroup('以后', groups.later, today, {}, state);
    html += todoGroup('没定日期', groups.none, today, {}, state);
    html += todoGroup('已完成', done, today, {
      tone: 'muted',
      /* R-36：有已完成时给清空入口 */
      action: done.length
        ? '<button class="btn btn-sm btn-ghost gt-act" data-act="clear-done">清空已完成</button>'
        : ''
    }, state);

    return html;
  }

  /* ---------- 收支 ---------- */

  function monthLabel(key) {
    var p = String(key).split('-');
    return p[0] + '年' + Number(p[1]) + '月';
  }

  /* 负数要显示成 −¥12.00，而不是 ¥-12.00 */
  function money(cents) {
    var s = Util.fmtMoney(Math.abs(cents) / 100);
    return cents < 0 ? '−' + s : s;
  }

  /* R-16：月度汇总四项；R-10：求和一律先转「分」再累加 */
  function finStats(rows) {
    var inc = 0;
    var exp = 0;

    (rows || []).forEach(function (r) {
      if (r.type === 'income') inc += Util.toCents(r.amount);
      else exp += Util.toCents(r.amount);
    });

    var bal = inc - exp;

    function cell(lb, val, cls) {
      return '<div class="stat">'
        + '<span class="stat-lb">' + lb + '</span>'
        + '<span class="stat-val' + (cls ? ' ' + cls : '') + '">' + val + '</span>'
        + '</div>';
    }

    return cell('本月收入', money(inc), inc ? 'ok' : '')
      + cell('本月支出', money(exp), exp ? 'warn' : '')
      /* R-07：结余允许为负，负数用支出色 */
      + cell('结余', money(bal), bal < 0 ? 'warn' : (bal > 0 ? 'ok' : ''))
      + cell('本月笔数', (rows || []).length + ' 笔', '');
  }

  /* 收支编辑态（R-22）：整行换成表单，字段预填原值 */
  function finEditRow(r, editType) {
    var type = editType === 'income' ? 'income' : 'expense';
    var cats = CATEGORIES[type] || [];

    var opts = cats.map(function (c) {
      return '<option value="' + Util.esc(c) + '"'
        + (c === r.category ? ' selected' : '') + '>' + Util.esc(c) + '</option>';
    }).join('');

    function tbtn(v, label) {
      return '<button type="button" data-ftype="' + v + '"'
        + (type === v ? ' class="on"' : '') + '>' + label + '</button>';
    }

    return '<div class="row fin-row editing" data-edit-id="' + Util.esc(r.id) + '">'
      + '<div class="edit-box">'
      + '<div class="ed-line">'
      + '<div class="seg ed-type" role="group" aria-label="收支类型">'
      + tbtn('expense', '支出') + tbtn('income', '收入')
      + '</div>'
      + '<input type="text" class="input ed-amount" id="fed-amount" inputmode="decimal"'
      + ' aria-label="金额" value="' + Util.esc(Number(r.amount).toFixed(2)) + '">'
      + '<select class="input ed-cat" id="fed-cat" aria-label="分类">' + opts + '</select>'
      + '<input type="date" class="input ed-date" id="fed-date" aria-label="日期"'
      + ' value="' + Util.esc(r.date) + '">'
      + '</div>'
      + '<div class="ed-line">'
      + '<input type="text" class="input ed-note" id="fed-note" maxlength="200"'
      + ' placeholder="备注（可不填）" value="' + Util.esc(r.note || '') + '">'
      + '<span class="ed-spacer"></span>'
      + '<button type="button" class="btn btn-primary btn-sm" data-act="save-fin"'
      + ' data-id="' + Util.esc(r.id) + '">保存</button>'
      + '<button type="button" class="btn btn-sm" data-act="cancel-edit">取消</button>'
      + '</div>'
      + '<div class="form-err" id="fed-err" hidden></div>'
      + '</div>'
      + '</div>';
  }

  function finRow(r, state) {
    if (state && state.finEditId === r.id) return finEditRow(r, state.finEditType);

    var isExp = r.type === 'expense';
    /* R-15：备注为空时主标题回退显示分类名；此时不再重复显示分类标签 */
    var title = r.note || r.category;
    var chip = r.note
      ? '<span class="cat-chip">' + Util.esc(r.category) + '</span>'
      : '';

    return '<div class="row fin-row">'
      + chip
      + '<div class="r-main"><div class="r-title">' + Util.esc(title) + '</div></div>'
      + '<div class="r-amt ' + (isExp ? 'exp' : 'inc') + '">'
      + (isExp ? '−' : '+') + Util.fmtMoney(r.amount) + '</div>'
      + '<div class="r-actions">'
      + '<button class="btn btn-ghost btn-sm" data-act="edit-fin" data-id="'
      + Util.esc(r.id) + '">编辑</button>'
      + '<button class="btn btn-ghost btn-sm" data-act="del-fin" data-id="'
      + Util.esc(r.id) + '">删除</button>'
      + '</div>'
      + '</div>';
  }

  /* 流水：日期倒序；同一天内后记的排上面 */
  function finList(rows, state) {
    var list = (rows || []).slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    if (!list.length) {
      return '<div class="empty">'
        + '<div class="empty-ico">¥</div>'
        + '<div class="empty-main">这个月还没有记账</div>'
        + '<div class="empty-sub">在上面填个金额，点「记一笔」就记下了</div>'
        + '</div>';
    }

    var groups = {};
    var order = [];
    list.forEach(function (r) {
      if (!groups[r.date]) { groups[r.date] = []; order.push(r.date); }
      groups[r.date].push(r);
    });

    return order.map(function (day) {
      var dayRows = groups[day];
      var exp = 0;
      var inc = 0;

      dayRows.forEach(function (r) {
        if (r.type === 'income') inc += Util.toCents(r.amount);
        else exp += Util.toCents(r.amount);
      });

      var parts = [];
      if (exp) parts.push('支出 ' + money(exp));
      if (inc) parts.push('收入 ' + money(inc));

      return '<div class="day-head">'
        + '<span class="dh-date">' + Util.esc(Util.formatCN(day)) + '</span>'
        + '<span class="dh-sum">' + parts.join(' · ') + '</span>'
        + '</div>'
        + '<div class="list">' + dayRows.map(function (r) {
          return finRow(r, state);
        }).join('') + '</div>';
    }).join('');
  }

  /* ---------- 图表数据 ---------- */

  /* 按分类汇总当月流水（R-10：先转分再累加）
     R-18：超过 8 类时第 8 个起并入「其他」，颜色池只有 8 个 */
  function catStats(rows, type) {
    var map = {};
    var order = [];

    (rows || []).forEach(function (r) {
      if (r.type !== type) return;
      var c = r.category || '其他';
      if (!map[c]) { map[c] = { label: c, value: 0, count: 0 }; order.push(c); }
      map[c].value += Util.toCents(r.amount);
      map[c].count++;
    });

    var items = order.map(function (c) { return map[c]; })
      .sort(function (a, b) { return b.value - a.value; });

    if (items.length > 8) {
      var top = items.slice(0, 7);
      var other = null;
      top.forEach(function (it) { if (it.label === '其他') other = it; });
      if (!other) { other = { label: '其他', value: 0, count: 0 }; top.push(other); }
      items.slice(7).forEach(function (it) {
        other.value += it.value;
        other.count += it.count;
      });
      items = top;
    }

    return items;
  }

  /* R-20：以当前选中月结尾往前 5 个月，共 6 组；某月无数据给 0 */
  function sixMonths(rows, month) {
    var map = {};
    (rows || []).forEach(function (r) {
      var key = String(r.date || '').slice(0, 7);
      if (!map[key]) map[key] = { income: 0, expense: 0 };
      if (r.type === 'income') map[key].income += Util.toCents(r.amount);
      else map[key].expense += Util.toCents(r.amount);
    });

    var series = [];
    for (var i = 5; i >= 0; i--) {
      var key = Util.addMonths(month, -i);
      var m = map[key] || { income: 0, expense: 0 };
      var y = key.slice(0, 4);
      var mo = Number(key.slice(5, 7));
      series.push({
        label: mo + '月',
        title: y + '年' + mo + '月',
        income: m.income,
        expense: m.expense
      });
    }
    return series;
  }

  function finCharts(state) {
    var exp = catStats(state.finance, 'expense');
    var inc = catStats(state.finance, 'income');

    exp.forEach(function (it, i) { it.color = Charts.PIE_COLORS[i % 8]; });
    /* 收入侧错开 3 位取色，两块饼并排时不至于撞成一样的配色 */
    inc.forEach(function (it, i) { it.color = Charts.PIE_COLORS[(i + 3) % 8]; });

    return '<div class="grid-2">'
      + '<div class="card">'
      + '<div class="card-head"><span class="card-title">支出构成</span>'
      + '<span class="card-sub">' + Util.esc(monthLabel(state.month)) + '</span></div>'
      + Charts.pie(exp, { empty: '这个月还没有支出记录' })
      + '</div>'
      + '<div class="card">'
      + '<div class="card-head"><span class="card-title">收入构成</span>'
      + '<span class="card-sub">' + Util.esc(monthLabel(state.month)) + '</span></div>'
      + Charts.pie(inc, { empty: '这个月还没有收入记录' })
      + '</div>'
      + '</div>'
      + '<div class="card" style="margin-top:14px">'
      + '<div class="card-head"><span class="card-title">最近 6 个月</span>'
      + '<span class="card-sub">'
      + '<span class="lg-key in"></span>收入'
      + '<span class="lg-key ex"></span>支出'
      + '<span class="bl-extra">单位：元</span>'
      + '</span></div>'
      + Charts.bars(sixMonths(state.financeAll, state.month), { active: 5 })
      + '</div>';
  }

  /* ---------- 概览（第 10 步） ---------- */

  /* R-05：今日待办 = 今天到期 + 已逾期，不是「所有未完成」 */
  function todayTodos(todos, today) {
    return (todos || []).filter(function (t) {
      return !t.done && t.due && t.due <= today;
    }).sort(cmpDue);
  }

  /* 最近 7 天支出（含今天），给迷你柱用 */
  function last7Days(rows, today) {
    var map = {};
    (rows || []).forEach(function (r) {
      if (r.type !== 'expense') return;
      var k = String(r.date || '');
      map[k] = (map[k] || 0) + Util.toCents(r.amount);
    });

    var names = '日一二三四五六';
    var days = [];
    for (var i = 6; i >= 0; i--) {
      var k = Util.addDays(today, -i);
      days.push({
        date: k,
        label: i === 0 ? '今天' : names.charAt(Util.parseDate(k).getDay()),
        value: map[k] || 0,
        today: i === 0
      });
    }
    return days;
  }

  function cut(s, n) {
    var t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    return t.length > n ? t.slice(0, n) + '…' : t;
  }

  function metricItem(lb, val, unit, to, tone) {
    return '<button type="button" class="metric-item" data-act="go" data-to="' + to + '">'
      + '<span class="mi-lb">' + lb + '</span>'
      + '<span class="mi-val' + (tone ? ' ' + tone : '') + '">' + val
      + (unit ? '<em>' + unit + '</em>' : '') + '</span>'
      + '</button>';
  }

  function ovHead(color, title, more) {
    return '<div class="ov-head">'
      + '<span class="ov-dot" style="background:' + color + '"></span>'
      + '<span class="ov-title">' + title + '</span>'
      + '<span class="ov-more">' + more + ' ›</span>'
      + '</div>';
  }

  function overview(state) {
    var today = Util.todayStr();
    var cur = Util.fmtMonth(new Date());
    var todos = state.todos || [];
    var rows = state.financeAll || [];
    var ideas = state.ideas || [];

    var open = todos.filter(function (t) { return !t.done; });
    var done = todos.filter(function (t) { return t.done; });
    var todayList = todayTodos(todos, today);

    var monthRows = rows.filter(function (r) {
      return String(r.date || '').slice(0, 7) === cur;
    });
    var expCents = 0;
    var incCents = 0;
    monthRows.forEach(function (r) {
      if (r.type === 'income') incCents += Util.toCents(r.amount);
      else expCents += Util.toCents(r.amount);
    });
    var balance = incCents - expCents;

    /* R-18 只约束饼图；概览占比条取前 6 类，够看又不至于挤 */
    var cats = catStats(monthRows, 'expense').slice(0, 6);
    cats.forEach(function (it, i) { it.color = Charts.PIE_COLORS[i % 8]; });

    var days = last7Days(rows, today);
    var weekTotal = days.reduce(function (s, d) { return s + d.value; }, 0);

    var latest = ideas.slice().sort(function (a, b) {
      return (b.createdAt || 0) - (a.createdAt || 0);
    }).slice(0, 3);

    /* ---- 六项指标 ---- */
    var strip = metricItem('待处理', open.length, '件', 'todo', open.length ? '' : 'dim')
      + metricItem('本月支出', money(expCents), '', 'finance', expCents ? 'ex' : 'dim')
      + metricItem('本月结余', money(balance), '', 'finance',
        balance < 0 ? 'ex' : (balance > 0 ? 'in' : 'dim'))
      + metricItem('本月记账', monthRows.length, '笔', 'finance', monthRows.length ? '' : 'dim')
      + metricItem('灵感存货', ideas.length, '条', 'ideas', ideas.length ? 'ac' : 'dim')
      + metricItem('已完成', done.length, '件', 'todo', done.length ? 'ok' : 'dim');

    /* ---- 今日待办 ---- */
    var todoList = todayList.length
      ? todayList.slice(0, 3).map(function (t) {
        var late = Util.dayDiff(t.due, today);
        var tag = late > 0
          ? '<span class="ov-tag late">逾期 ' + late + ' 天</span>'
          : '<span class="ov-tag">今天</span>';
        return '<div class="ov-item">'
          + '<span class="ov-pri p' + (t.priority || 1) + '"></span>'
          + '<span class="ov-txt">' + Util.esc(cut(t.text, 24)) + '</span>'
          + tag
          + '</div>';
      }).join('')
      : '<div class="ov-note">今天没有到期或逾期的事，喘口气。</div>';

    /* ---- 本月收支 ---- */
    var dayOfMonth = new Date().getDate();
    var finTail = monthRows.length
      ? '<div class="ov-item"><span class="ov-k">记账</span>'
        + '<span class="ov-txt">共 ' + monthRows.length + ' 笔 · 日均支出 '
        + money(Math.round(expCents / Math.max(1, dayOfMonth))) + '</span></div>'
        + (function () {
          var top = null;
          monthRows.forEach(function (r) {
            if (r.type !== 'expense') return;
            if (!top || Util.toCents(r.amount) > Util.toCents(top.amount)) top = r;
          });
          return top
            ? '<div class="ov-item"><span class="ov-k">最大一笔</span>'
              + '<span class="ov-txt">' + money(Util.toCents(top.amount))
              + ' · ' + Util.esc(top.category || '其他') + '</span></div>'
            : '';
        })()
      : '<div class="ov-note">这个月还没记账，点进来记第一笔。</div>';

    /* ---- 最近灵感 ---- */
    var ideaList = latest.length
      ? latest.map(function (it) {
        return '<div class="ov-item">'
          + '<span class="ov-dot-sm"></span>'
          + '<span class="ov-txt">' + Util.esc(cut(it.text || '（只有一张图）', 22)) + '</span>'
          + '</div>';
      }).join('')
      : '<div class="ov-note">还没有存过灵感，看到好句子就扔进来。</div>';

    var thumbs = latest.filter(function (it) { return it.image; })
      .map(function (it) {
        return '<span class="ov-thumb" data-img-id="' + Util.esc(it.id) + '"></span>';
      }).join('');

    return '<div class="metric-strip">' + strip + '</div>'

      + '<div class="grid-3 ov-cards">'
      + '<div class="card ov-card" data-act="go" data-to="todo">'
      + ovHead('var(--expense)', '今日待办', '去待办')
      + '<div class="ov-big">' + todayList.length + '<small>件要处理</small></div>'
      + '<div class="ov-list">' + todoList + '</div>'
      + '</div>'

      + '<div class="card ov-card" data-act="go" data-to="finance">'
      + ovHead('var(--income)', '本月收支', '去收支')
      + '<div class="ov-money">'
      + '<div class="om"><span class="om-lb">收入</span>'
      + '<span class="om-val inc">' + money(incCents) + '</span></div>'
      + '<div class="om"><span class="om-lb">支出</span>'
      + '<span class="om-val exp">' + money(expCents) + '</span></div>'
      + '<div class="om"><span class="om-lb">结余</span>'
      + '<span class="om-val' + (balance < 0 ? ' exp' : '') + '">' + money(balance) + '</span></div>'
      + '</div>'
      + '<div class="ov-list">' + finTail + '</div>'
      + '</div>'

      + '<div class="card ov-card" data-act="go" data-to="ideas">'
      + ovHead('var(--accent)', '最近灵感', '去灵感')
      + '<div class="ov-big">' + ideas.length + '<small>条存货</small></div>'
      + '<div class="ov-list">' + ideaList + '</div>'
      + (thumbs ? '<div class="ov-thumbs">' + thumbs + '</div>' : '')
      + '</div>'
      + '</div>'

      + '<div class="grid-2 ov-charts">'
      + '<div class="card">'
      + '<div class="card-head"><span class="card-title">本月支出构成</span>'
      + '<span class="card-sub">' + Util.esc(monthLabel(cur)) + ' · 合计 ' + money(expCents) + '</span></div>'
      + Charts.hbars(cats, { empty: '这个月还没有支出记录' })
      + '</div>'
      + '<div class="card">'
      + '<div class="card-head"><span class="card-title">最近 7 天支出</span>'
      + '<span class="card-sub">合计 ' + money(weekTotal) + '</span></div>'
      + Charts.weekBars(days, { empty: '这 7 天没有支出' })
      + '</div>'
      + '</div>';
  }

  /* ---------- 灵感 ---------- */

  /* 今年只写「11月27日」，跨年补上年份，免得看不出是哪一年的想法 */
  function ideaDate(ts) {
    var d = new Date(ts || 0);
    if (isNaN(d.getTime())) return '';
    var md = (d.getMonth() + 1) + '月' + d.getDate() + '日';
    return d.getFullYear() === new Date().getFullYear()
      ? md
      : (d.getFullYear() + '年' + md);
  }

  /* R-45：文字、链接、标签都不区分大小写，包含即命中 */
  function ideaMatched(it, kw) {
    if (!kw) return true;
    var hay = (String(it.text || '') + ' ' + String(it.url || '') + ' '
      + (it.tags || []).join(' ')).toLowerCase();
    return hay.indexOf(kw) >= 0;
  }

  /* R-47：先按标签筛，再在结果里搜；一律按 createdAt 倒序 */
  function ideaFilter(ideas, keyword, tag) {
    var kw = String(keyword || '').trim().toLowerCase();
    return (ideas || []).filter(function (it) {
      if (tag && (it.tags || []).indexOf(tag) < 0) return false;
      return ideaMatched(it, kw);
    }).sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
  }

  /* R-48：每个标签带条数，条数多的排前面，同条数按笔画外的字典序 */
  function tagCounts(ideas) {
    var map = {};
    (ideas || []).forEach(function (it) {
      (it.tags || []).forEach(function (t) { map[t] = (map[t] || 0) + 1; });
    });
    return Object.keys(map).map(function (t) {
      return { tag: t, count: map[t] };
    }).sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.tag < b.tag ? -1 : 1;
    });
  }

  function ideaTagBar(ideas, active) {
    var list = tagCounts(ideas);
    if (!list.length) return '';

    return '<span class="tb-lb">标签</span>'
      + '<button type="button" class="tag' + (active ? '' : ' on') + '"'
      + ' data-act="idea-tag" data-tag="">全部<em>' + (ideas || []).length + '</em></button>'
      + list.map(function (x) {
        return '<button type="button" class="tag' + (active === x.tag ? ' on' : '') + '"'
          + ' data-act="idea-tag" data-tag="' + Util.esc(x.tag) + '">'
          + Util.esc(x.tag) + '<em>' + x.count + '</em></button>';
      }).join('');
  }

  /* 灵感库右上角的条数说明：有筛选时同时给出筛出数与总数 */
  function ideaCount(state) {
    var total = (state.ideas || []).length;
    var shown = ideaFilter(state.ideas, state.ideaKeyword, state.ideaTag).length;
    if (shown === total) return total ? ('共 ' + total + ' 条') : '';
    return '筛出 ' + shown + ' / 共 ' + total + ' 条';
  }

  /* 图片预览条：objectURL 由 app 层创建后传进来，这层只拼字符串（R-40 一条一个） */
  function imgPrevInner(item) {
    if (!item || !item.url) return '';
    return '<div class="prev">'
      + '<img class="prev-img" src="' + Util.esc(item.url) + '" alt="">'
      + '<span class="prev-meta">约 ' + Util.esc(Util.fileSize(item.size)) + '</span>'
      + '<button type="button" class="btn btn-ghost btn-sm" data-act="img-del"'
      + ' data-target="add">移除这张图</button>'
      + '</div>';
  }

  /* 编辑态里的图片块：没图给「加一张」，有图给「换一张 / 移除」 */
  function imgEditInner(item) {
    if (item && item.url) {
      return '<div class="prev prev-ed">'
        + '<img class="prev-img" src="' + Util.esc(item.url) + '" alt="">'
        + '<span class="prev-meta">约 ' + Util.esc(Util.fileSize(item.size)) + '</span>'
        + '<button type="button" class="btn btn-ghost btn-sm" data-act="pick-img"'
        + ' data-target="edit">换一张</button>'
        + '<button type="button" class="btn btn-ghost btn-sm" data-act="img-del"'
        + ' data-target="edit">移除</button>'
        + '</div>';
    }
    return '<div class="prev prev-ed prev-empty">'
      + '<button type="button" class="btn btn-ghost btn-sm" data-act="pick-img"'
      + ' data-target="edit">加一张图</button>'
      + '<span class="if-hint">或按 Ctrl+V 粘贴截图</span>'
      + '</div>';
  }

  function ideaTile(it) {
    /* R-43：链接新窗口打开并带 noopener；只认 http(s)，脏数据不渲染成可点链接 */
    var url = String(it.url || '');
    var link = /^https?:\/\//i.test(url)
      ? '<a class="idea-link" href="' + Util.esc(url) + '"'
        + ' target="_blank" rel="noopener noreferrer">' + Util.esc(url) + '</a>'
      : '';

    var tags = (it.tags && it.tags.length)
      ? '<div class="tags">' + it.tags.map(function (t) {
          return '<button type="button" class="tag" data-act="idea-tag" data-tag="'
            + Util.esc(t) + '">#' + Util.esc(t) + '</button>';
        }).join('') + '</div>'
      : '';

    /* 图片是 Blob，字符串里放不进去：留个占位，渲染完由 app 层挂 <img> 与 objectURL */
    var pic = it.image
      ? '<div class="it-img" data-img-id="' + Util.esc(it.id) + '"></div>'
      : '';

    return '<div class="idea-tile">'
      + pic
      + '<div class="it-body">'
      + '<div class="idea-text">' + Util.esc(it.text) + '</div>'
      + link + tags
      + '</div>'
      + '<div class="it-foot">'
      + '<span class="it-date">' + Util.esc(ideaDate(it.createdAt)) + '</span>'
      + '<span class="it-acts">'
      + '<button type="button" class="btn btn-ghost btn-sm" data-act="edit-idea"'
      + ' data-id="' + Util.esc(it.id) + '">编辑</button>'
      + '<button type="button" class="btn btn-ghost btn-sm" data-act="del-idea"'
      + ' data-id="' + Util.esc(it.id) + '">删除</button>'
      + '</span>'
      + '</div>'
      + '</div>';
  }

  /* R-50：就地展开，文字 / 链接 / 标签 / 图片都可改 */
  function ideaEditTile(it, state) {
    return '<div class="idea-tile editing" data-edit-id="' + Util.esc(it.id) + '">'
      + '<div class="it-body">'
      + '<textarea class="area ed-it-text" id="ied-text" rows="4" maxlength="2000">'
      + Util.esc(it.text) + '</textarea>'
      + '<input type="text" class="input ed-it-field" id="ied-url" maxlength="500"'
      + ' placeholder="链接（可不填）" value="' + Util.esc(it.url || '') + '">'
      + '<input type="text" class="input ed-it-field" id="ied-tags" maxlength="100"'
      + ' placeholder="标签（逗号或空格分隔，最多 5 个）"'
      + ' value="' + Util.esc((it.tags || []).join(', ')) + '">'
      + '<div class="ed-img-box" id="ied-img">'
      + imgEditInner((state && state.editImage) || null)
      + '</div>'
      + '<div class="form-err" id="ied-err" hidden></div>'
      + '</div>'
      + '<div class="it-foot">'
      + '<span class="it-date">' + Util.esc(ideaDate(it.createdAt)) + '</span>'
      + '<span class="it-acts">'
      + '<button type="button" class="btn btn-primary btn-sm" data-act="save-idea"'
      + ' data-id="' + Util.esc(it.id) + '">保存</button>'
      + '<button type="button" class="btn btn-sm" data-act="cancel-edit">取消</button>'
      + '</span>'
      + '</div>'
      + '</div>';
  }

  function ideaList(state) {
    var list = ideaFilter(state.ideas, state.ideaKeyword, state.ideaTag);

    if (!list.length) {
      var filtering = String(state.ideaKeyword || '').trim() || state.ideaTag;
      if (!filtering) {
        return '<div class="empty">'
          + '<div class="empty-ico">✦</div>'
          + '<div class="empty-main">还没有存过灵感</div>'
          + '<div class="empty-sub">在上面写点东西，顺手打个标签，以后好找</div>'
          + '</div>';
      }
      /* R-49：无结果给一次清空筛选的出口 */
      return '<div class="empty">'
        + '<div class="empty-ico">✦</div>'
        + '<div class="empty-main">没有匹配的灵感</div>'
        + '<div class="empty-sub">换个关键词，或点「全部」看所有标签</div>'
        + '<button type="button" class="btn btn-sm empty-btn" data-act="idea-clear">清空筛选</button>'
        + '</div>';
    }

    return list.map(function (it) {
      return state.ideaEditId === it.id ? ideaEditTile(it, state) : ideaTile(it);
    }).join('');
  }

  /* ---------- 侧栏计数 ---------- */
  function navCounts(state) {
    var today = Util.todayStr();
    var open = (state.todos || []).filter(function (t) { return !t.done; });
    var overdue = open.filter(function (t) { return t.due && t.due < today; });

    var el = document.getElementById('cnt-todo');
    if (el) {
      el.textContent = open.length;
      el.hidden = open.length === 0;
      el.classList.toggle('warn', overdue.length > 0);
      el.title = overdue.length ? (overdue.length + ' 条已逾期') : '';
    }

    var ideaEl = document.getElementById('cnt-ideas');
    if (ideaEl) {
      var total = (state.ideas || []).length;
      ideaEl.textContent = total;
      ideaEl.hidden = total === 0;
      ideaEl.title = total ? (total + ' 条灵感') : '';
    }
  }

  return {
    overview: overview,
    todo: todo,
    todoStats: todoStats,
    monthLabel: monthLabel,
    finStats: finStats,
    finList: finList,
    finCharts: finCharts,
    ideaFilter: ideaFilter,
    ideaTagBar: ideaTagBar,
    ideaCount: ideaCount,
    ideaList: ideaList,
    imgPrevInner: imgPrevInner,
    imgEditInner: imgEditInner,
    navCounts: navCounts
  };
})();
