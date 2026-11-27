/* =========================================================
   视图层：输入 State，输出 HTML 字符串
   不读写数据库，不绑定事件（设计 §2.3）
   第 3 步：待办列表与侧栏计数
   第 4 步：待办统计条、就地编辑、清空已完成入口
   第 5 步：收支月份标题、月度汇总、按日期分组的流水
   第 6 步：收支流水行内的编辑 / 删除入口与编辑态表单
   第 7 步：支出 / 收入双饼图与最近 6 个月柱状图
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

  /* ---------- 侧栏计数 ---------- */
  function navCounts(state) {
    var today = Util.todayStr();
    var open = (state.todos || []).filter(function (t) { return !t.done; });
    var overdue = open.filter(function (t) { return t.due && t.due < today; });

    var el = document.getElementById('cnt-todo');
    if (!el) return;
    el.textContent = open.length;
    el.hidden = open.length === 0;
    el.classList.toggle('warn', overdue.length > 0);
    el.title = overdue.length ? (overdue.length + ' 条已逾期') : '';
  }

  return {
    todo: todo,
    todoStats: todoStats,
    monthLabel: monthLabel,
    finStats: finStats,
    finList: finList,
    finCharts: finCharts,
    navCounts: navCounts
  };
})();
