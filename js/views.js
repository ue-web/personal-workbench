/* =========================================================
   视图层：输入 State，输出 HTML 字符串
   不读写数据库，不绑定事件（设计 §2.3）
   第 3 步：待办列表与侧栏计数
   第 4 步：待办统计条、就地编辑、清空已完成入口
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
    navCounts: navCounts
  };
})();
