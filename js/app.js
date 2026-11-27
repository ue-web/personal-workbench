/* =========================================================
   个人工作台 · 入口
   第 1 步：标签路由与页面框架
   第 2 步：接上 util / store，并提供 ?debug=1 存储自检
   第 3 步：待办闭环（新增 / 勾选 / 删除 / 分组 / 两种排序）
   第 5 步：收支记账、按月切换与流水汇总
   第 6 步：收支就地编辑、删除与跨月移动提示
   第 8 步：灵感的新增、就地编辑、删除与搜索 / 标签筛选
   第 10 步：概览页指标、卡片与小图
   第 11 步：备份的导出 / 导入与备份提醒
   ========================================================= */
var App = (function () {
  'use strict';

  var TABS = ['overview', 'finance', 'todo', 'ideas'];

  var TAB_META = {
    overview: { title: '概览', desc: '今天要做什么、钱花到哪、最近存了什么，一屏看完。' },
    finance:  { title: '收支', desc: '按月看流水、分类占比和最近半年的趋势。' },
    todo:     { title: '待办', desc: '按截止日期和优先级排出先后，逾期的会标出来。' },
    ideas:    { title: '灵感', desc: '随手存下想法、链接和截图，用标签和搜索找回来。' }
  };

  /* State 只是渲染快照，真实来源永远是 IndexedDB（设计 §2.4） */
  var state = {
    tab: 'overview',
    dbError: '',
    todos: [],
    todoSort: 'due',
    prio: 2,
    editingId: null,
    editPrio: null,
    month: Util.fmtMonth(new Date()),   /* 收支当前显示月份 YYYY-MM */
    finance: [],                        /* 当前月流水 */
    financeAll: [],                     /* 全部流水，6 个月柱状图要用 */
    finType: 'expense',
    finEditId: null,                    /* 正在就地编辑的流水 id */
    finEditType: 'expense',             /* 编辑态里选中的收支类型 */
    ideas: [],                          /* 全部灵感 */
    ideaKeyword: '',                    /* 灵感搜索词 */
    ideaTag: '',                        /* 灵感标签筛选，空 = 全部 */
    ideaEditId: null,                   /* 正在就地编辑的灵感 id */
    pendingImage: null,                 /* 待存图片 { blob, w, h, size, url } */
    editImage: null,                    /* 编辑态图片，同上；null = 这条没图 */
    imgTarget: 'add'                    /* 隐藏 file input 的下一次去向 */
  };

  /* ---------- 路由 ---------- */
  function parseHash() {
    var name = (location.hash || '').replace(/^#\/?/, '');
    return TABS.indexOf(name) >= 0 ? name : '';
  }

  function showTab(name, skipHash) {
    if (TABS.indexOf(name) < 0) name = 'overview';
    state.tab = name;

    TABS.forEach(function (t) {
      document.getElementById('panel-' + t).hidden = (t !== name);
    });

    Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) {
      b.classList.toggle('on', b.dataset.tab === name);
    });

    var meta = TAB_META[name];
    document.getElementById('page-title').textContent = meta.title;
    document.getElementById('page-desc').textContent = meta.desc;

    var main = document.getElementById('main');
    if (main) main.scrollTop = 0;

    if (name === 'overview') renderOverview();
    if (name === 'todo') renderTodo();
    if (name === 'finance') renderFinance();
    if (name === 'ideas') renderIdeas();

    if (!skipHash && parseHash() !== name) location.hash = '#/' + name;
  }

  /* ---------- 通用 ---------- */
  function clone(o) {
    var c = {};
    Object.keys(o).forEach(function (k) { c[k] = o[k]; });
    return c;
  }

  function dbToast(e) {
    var code = (e && e.code) || 'UNKNOWN';
    state.dbError = code;
    if (code === 'QUOTA_EXCEEDED') {
      UI.toast('本地空间满了，先导出备份再清理');
    } else if (code === 'DB_UNAVAILABLE') {
      UI.toast('本地存储用不了，数据存不下来');
    } else {
      UI.toast('操作没成功，稍后再试');
    }
  }

  /* ---------- 待办 ---------- */
  function reloadTodos() {
    return Store.all('todos').then(function (rows) {
      state.todos = rows;
    });
  }

  function findTodo(id) {
    for (var i = 0; i < state.todos.length; i++) {
      if (state.todos[i].id === id) return state.todos[i];
    }
    return null;
  }

  function renderTodo() {
    var box = document.getElementById('todo-groups');
    if (!box) return;
    box.innerHTML = Views.todo(state);

    var stats = document.getElementById('todo-stats');
    if (stats) stats.innerHTML = Views.todoStats(state);

    Views.navCounts(state);
    refreshOverview();
  }

  function showFormErr(msg) {
    var el = document.getElementById('todo-err');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
  }

  function hideFormErr() {
    var el = document.getElementById('todo-err');
    if (el) { el.textContent = ''; el.hidden = true; }
  }

  function addTodo() {
    var input = document.getElementById('todo-text');
    if (!input) return;

    var v = Valid.text(input.value, 200, '写一句要做的事', '太长了，精简到 200 字以内');
    if (!v.ok) { showFormErr(v.msg); input.focus(); return; }

    var due = Valid.dateStr(document.getElementById('todo-due').value);
    if (!due.ok) { showFormErr(due.msg); return; }

    var btn = document.querySelector('.tf-submit');
    if (btn) btn.disabled = true;

    var rec = {
      id: Util.uid(),
      text: v.value,
      due: due.value,
      priority: state.prio,
      done: 0,
      doneAt: null,
      createdAt: Date.now()
    };

    Store.put('todos', rec)
      .then(reloadTodos)
      .then(function () {
        hideFormErr();
        /* R-27：只清内容，保留日期与优先级，方便连续录入 */
        input.value = '';
        input.focus();
        renderTodo();
        UI.toast('已记下');
      })
      .catch(dbToast)
      .then(function () { if (btn) btn.disabled = false; });
  }

  function toggleTodo(id) {
    if (state.editingId) { UI.toast('先保存或取消正在编辑的那条'); return; }

    var t = findTodo(id);
    if (!t) return;

    var next = t.done ? 0 : 1;
    var rec = clone(t);
    rec.done = next;
    rec.doneAt = next ? Date.now() : null;

    Store.put('todos', rec)
      .then(reloadTodos)
      .then(function () { renderTodo(); })
      .catch(dbToast);
  }

  function delTodo(id) {
    if (state.editingId) { UI.toast('先保存或取消正在编辑的那条'); return; }

    var t = findTodo(id);
    if (!t) return;

    var brief = t.text.length > 20 ? t.text.slice(0, 20) + '…' : t.text;

    UI.confirm({
      title: '删除这条待办？',
      msg: '「' + brief + '」删掉就找不回来了。',
      okText: '删除'
    }).then(function (ok) {
      if (!ok) return;
      return Store.remove('todos', id).then(reloadTodos).then(function () {
        renderTodo();
        UI.toast('已删除');
      });
    }).catch(dbToast);
  }

  function setPrio(p) {
    state.prio = (p === 3 || p === 1) ? p : 2;
    Array.prototype.forEach.call(document.querySelectorAll('#todo-prio button'), function (b) {
      b.classList.toggle('on', Number(b.dataset.prio) === state.prio);
    });
  }

  function setSort(s) {
    /* 就地编辑时切换排序会重绘列表，把没保存的输入冲掉，先挡住 */
    if (state.editingId) { UI.toast('先保存或取消正在编辑的那条'); return; }
    state.todoSort = (s === 'priority') ? 'priority' : 'due';
    Array.prototype.forEach.call(document.querySelectorAll('#todo-sort button'), function (b) {
      b.classList.toggle('on', b.dataset.sort === state.todoSort);
    });
    renderTodo();
  }

  /* ---------- 就地编辑（R-22 / R-35） ---------- */
  function editTodo(id) {
    var t = findTodo(id);
    if (!t) return;

    state.editingId = id;
    state.editPrio = t.priority;
    renderTodo();

    var input = document.getElementById('ed-text');
    if (input) {
      input.focus();
      try { input.setSelectionRange(input.value.length, input.value.length); } catch (ignore) {}
    }
  }

  function cancelEdit() {
    if (!state.editingId) return;
    state.editingId = null;
    state.editPrio = null;
    renderTodo();
  }

  function setEditPrio(p) {
    if (!state.editingId) return;
    state.editPrio = (p === 3 || p === 1) ? p : 2;
    Array.prototype.forEach.call(document.querySelectorAll('#todo-groups .ed-prio button'), function (b) {
      b.classList.toggle('on', Number(b.dataset.eprio) === state.editPrio);
    });
  }

  function saveTodo(id) {
    var t = findTodo(id);
    if (!t) return;

    var textEl = document.getElementById('ed-text');
    var dateEl = document.getElementById('ed-date');
    var errEl = document.getElementById('ed-err');

    function fail(msg) {
      if (errEl) { errEl.textContent = msg; errEl.hidden = false; }
    }

    var v = Valid.text(textEl ? textEl.value : '', 200, '写一句要做的事', '太长了，精简到 200 字以内');
    if (!v.ok) { fail(v.msg); if (textEl) textEl.focus(); return; }

    var due = Valid.dateStr(dateEl ? dateEl.value : '');
    if (!due.ok) { fail(due.msg); return; }

    var rec = clone(t);
    rec.text = v.value;
    rec.due = due.value;
    rec.priority = state.editPrio || t.priority;

    Store.put('todos', rec)
      .then(function () {
        state.editingId = null;
        state.editPrio = null;
        return reloadTodos();
      })
      .then(function () {
        renderTodo();
        UI.toast('已保存');
      })
      .catch(dbToast);
  }

  /* ---------- 清空已完成（R-36 / R-37） ---------- */
  function clearDone() {
    if (state.editingId) { UI.toast('先保存或取消正在编辑的那条'); return; }

    var ids = state.todos
      .filter(function (t) { return t.done; })
      .map(function (t) { return t.id; });
    if (!ids.length) return;

    UI.confirm({
      title: '清空已完成？',
      msg: '将删除 ' + ids.length + ' 条已完成的记录，删了找不回来。',
      okText: '清空'
    }).then(function (ok) {
      if (!ok) return;
      return Store.removeMany('todos', ids).then(reloadTodos).then(function () {
        renderTodo();
        UI.toast('已清空 ' + ids.length + ' 条');
      });
    }).catch(dbToast);
  }

  /* ---------- 收支 ---------- */
  /* R-11：记录归属哪个月由 date 前 7 位决定，与创建时间无关 */
  function reloadFinance() {
    return Store.all('finance').then(function (rows) {
      state.financeAll = rows;
      state.finance = rows.filter(function (r) {
        return String(r.date || '').slice(0, 7) === state.month;
      });
    });
  }

  function renderFinance() {
    var lb = document.getElementById('fin-month');
    if (lb) lb.textContent = Views.monthLabel(state.month);

    var stats = document.getElementById('fin-stats');
    if (stats) stats.innerHTML = Views.finStats(state.finance);

    var list = document.getElementById('fin-list');
    if (list) list.innerHTML = Views.finList(state.finance, state);

    /* R-21：切月、增删改后四处同步，图表每次都整块重绘 */
    var charts = document.getElementById('fin-charts');
    if (charts) charts.innerHTML = Views.finCharts(state);

    refreshOverview();
  }

  /* 切换月份时把日期框对齐到该月，避免「看着 9 月记一笔，结果跑到 11 月」 */
  function syncFinDate() {
    var el = document.getElementById('fin-date');
    if (!el) return;

    if (state.month === Util.fmtMonth(new Date())) {
      el.value = Util.todayStr();
      return;
    }
    var day = Number(Util.todayStr().slice(8, 10));
    var max = Util.daysInMonth(state.month);
    el.value = state.month + '-' + Util.pad(Math.min(day, max));
  }

  function setMonth(key) {
    /* 就地编辑时切月会重绘列表，把没保存的输入冲掉，先挡住 */
    if (state.finEditId) {
      UI.toast('先保存或取消正在编辑的那条');
      return Promise.resolve();
    }
    state.month = key;
    return reloadFinance().then(function () {
      renderFinance();
      syncFinDate();
    }).catch(dbToast);
  }

  function shiftMonth(delta) {
    return setMonth(Util.addMonths(state.month, delta));
  }

  function setFinType(t) {
    state.finType = (t === 'income') ? 'income' : 'expense';
    Array.prototype.forEach.call(document.querySelectorAll('#fin-type button'), function (b) {
      b.classList.toggle('on', b.dataset.v === state.finType);
    });
    fillCategories();   /* R-14：分类整体替换并重置为第一项 */
  }

  function fillCategories() {
    var sel = document.getElementById('fin-category');
    if (!sel) return;

    var list = CATEGORIES[state.finType] || [];
    sel.innerHTML = list.map(function (c) {
      return '<option value="' + Util.esc(c) + '">' + Util.esc(c) + '</option>';
    }).join('');
    if (list.length) sel.value = list[0];
  }

  function showFinErr(msg) {
    var el = document.getElementById('fin-err');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
  }

  function hideFinErr() {
    var el = document.getElementById('fin-err');
    if (el) { el.textContent = ''; el.hidden = true; }
  }

  function addFinance() {
    if (state.finEditId) { UI.toast('先保存或取消正在编辑的那条'); return; }

    var amtEl = document.getElementById('fin-amount');
    var catEl = document.getElementById('fin-category');
    var dateEl = document.getElementById('fin-date');
    var noteEl = document.getElementById('fin-note');

    var m = Valid.money(amtEl ? amtEl.value : '');
    if (!m.ok) { showFinErr(m.msg); if (amtEl) amtEl.focus(); return; }

    var d = Valid.dateStr(dateEl ? dateEl.value : '');
    if (!d.ok) { showFinErr(d.msg); return; }
    if (!d.value) { showFinErr('选一个日期'); return; }

    var note = String(noteEl ? noteEl.value : '').trim();
    if (note.length > 200) { showFinErr('备注太长了，精简到 200 字以内'); return; }

    /* V-05：分类必须属于当前类型的预设 */
    var cats = CATEGORIES[state.finType] || [];
    var cat = catEl ? catEl.value : '';
    if (cats.indexOf(cat) < 0) cat = cats[0];

    var rec = {
      id: Util.uid(),
      type: state.finType,
      amount: m.value,
      category: cat,
      date: d.value,
      note: note,
      createdAt: Date.now()
    };

    /* R-13：日期不在当前显示月份时，保存后自动切到该月 */
    var target = d.value.slice(0, 7);
    var switched = target !== state.month;
    if (switched) state.month = target;

    var btn = document.querySelector('.ff-submit');
    if (btn) btn.disabled = true;

    Store.put('finance', rec)
      .then(reloadFinance)
      .then(function () {
        hideFinErr();
        if (amtEl) amtEl.value = '';
        if (noteEl) noteEl.value = '';
        renderFinance();
        if (amtEl) amtEl.focus();
        UI.toast(switched ? ('已记下，已切到 ' + Views.monthLabel(target)) : '已记下');
      })
      .catch(dbToast)
      .then(function () { if (btn) btn.disabled = false; });
  }

  /* ---------- 收支的就地编辑与删除（R-22 ~ R-25） ---------- */
  function findFinance(id) {
    for (var i = 0; i < state.finance.length; i++) {
      if (state.finance[i].id === id) return state.finance[i];
    }
    return null;
  }

  function editFinance(id) {
    if (state.finEditId && state.finEditId !== id) {
      UI.toast('先保存或取消正在编辑的那条');
      return;
    }
    var r = findFinance(id);
    if (!r) return;

    state.finEditId = id;
    state.finEditType = r.type === 'income' ? 'income' : 'expense';
    renderFinance();

    var el = document.getElementById('fed-amount');
    if (el) {
      el.focus();
      try { el.select(); } catch (ignore) {}
    }
  }

  function cancelFinEdit() {
    if (!state.finEditId) return;
    state.finEditId = null;
    state.finEditType = 'expense';
    renderFinance();
  }

  /* 编辑态里换收支类型：只换这一行的分类下拉，不整页重绘，免得冲掉已输入内容 */
  function setFinEditType(t) {
    if (!state.finEditId) return;
    state.finEditType = (t === 'income') ? 'income' : 'expense';

    Array.prototype.forEach.call(document.querySelectorAll('#fin-list .ed-type button'), function (b) {
      b.classList.toggle('on', b.dataset.ftype === state.finEditType);
    });

    var sel = document.getElementById('fed-cat');
    if (!sel) return;
    var list = CATEGORIES[state.finEditType] || [];
    sel.innerHTML = list.map(function (c) {
      return '<option value="' + Util.esc(c) + '">' + Util.esc(c) + '</option>';
    }).join('');
    if (list.length) sel.value = list[0];
  }

  function saveFinance(id) {
    var r = findFinance(id);
    if (!r) return;

    var amtEl = document.getElementById('fed-amount');
    var catEl = document.getElementById('fed-cat');
    var dateEl = document.getElementById('fed-date');
    var noteEl = document.getElementById('fed-note');
    var errEl = document.getElementById('fed-err');

    function fail(msg) {
      if (errEl) { errEl.textContent = msg; errEl.hidden = false; }
    }

    var m = Valid.money(amtEl ? amtEl.value : '');
    if (!m.ok) { fail(m.msg); if (amtEl) amtEl.focus(); return; }

    var d = Valid.dateStr(dateEl ? dateEl.value : '');
    if (!d.ok) { fail(d.msg); return; }
    if (!d.value) { fail('选一个日期'); return; }

    var note = String(noteEl ? noteEl.value : '').trim();
    if (note.length > 200) { fail('备注太长了，精简到 200 字以内'); return; }

    /* V-05：分类必须属于当前类型的预设 */
    var cats = CATEGORIES[state.finEditType] || [];
    var cat = catEl ? catEl.value : '';
    if (cats.indexOf(cat) < 0) cat = cats[0];

    var rec = clone(r);
    rec.type = state.finEditType;
    rec.amount = m.value;
    rec.category = cat;
    rec.date = d.value;
    rec.note = note;

    /* R-23：日期改到别的月份，保存后切过去，避免"改完看不见" */
    var target = d.value.slice(0, 7);
    var moved = target !== state.month;

    Store.put('finance', rec)
      .then(function () {
        state.finEditId = null;
        state.finEditType = 'expense';
        if (moved) state.month = target;
        return reloadFinance();
      })
      .then(function () {
        renderFinance();
        if (moved) syncFinDate();
        UI.toast(moved ? ('已保存，已移到 ' + Views.monthLabel(target)) : '已保存');
      })
      .catch(dbToast);
  }

  /* R-24 / R-25：删除二次确认，删完重算汇总与流水 */
  function delFinance(id) {
    if (state.finEditId) {
      UI.toast('先保存或取消正在编辑的那条');
      return;
    }
    var r = findFinance(id);
    if (!r) return;

    var name = r.note || r.category;
    var brief = name.length > 16 ? name.slice(0, 16) + '…' : name;

    UI.confirm({
      title: '删除这笔记录？',
      msg: '「' + brief + ' ' + Util.fmtMoney(r.amount) + '」删掉就找不回来了。',
      okText: '删除'
    }).then(function (ok) {
      if (!ok) return;
      return Store.remove('finance', id).then(reloadFinance).then(function () {
        renderFinance();
        UI.toast('已删除');
      });
    }).catch(dbToast);
  }

  /* ---------- 灵感（R-38 ~ R-51） ---------- */
  function reloadIdeas() {
    return Store.all('ideas').then(function (rows) {
      state.ideas = rows;
    });
  }

  function findIdea(id) {
    for (var i = 0; i < state.ideas.length; i++) {
      if (state.ideas[i].id === id) return state.ideas[i];
    }
    return null;
  }

  /* ---------- 灵感配图（R-38 ~ R-41） ---------- */

  /* 卡片里的图片不能靠字符串拼，得挂 objectURL；重绘前必须释放上一批，
     否则滚几次列表就泄漏几百 MB（设计 §3.3 特意点出的坑） */
  var listImgUrls = [];

  function releaseOne(item) {
    if (item && item.url) {
      try { URL.revokeObjectURL(item.url); } catch (ignore) {}
      item.url = '';
    }
  }

  function releaseListImgs() {
    for (var i = 0; i < listImgUrls.length; i++) {
      try { URL.revokeObjectURL(listImgUrls[i]); } catch (ignore) {}
    }
    listImgUrls = [];
  }

  function mountIdeaImages() {
    releaseListImgs();

    var nodes = document.querySelectorAll('#idea-list .it-img[data-img-id]');
    for (var i = 0; i < nodes.length; i++) {
      var it = findIdea(nodes[i].getAttribute('data-img-id'));
      if (!it || !it.image) continue;

      var url;
      try { url = URL.createObjectURL(it.image); } catch (e) { continue; }
      listImgUrls.push(url);

      var img = document.createElement('img');
      img.src = url;
      img.alt = '';
      img.loading = 'lazy';
      nodes[i].appendChild(img);
    }
  }

  /* R-39：长边 1200px、JPEG 0.82、白底；顺带把画布与 objectURL 都收拾干净 */
  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      var v = Valid.image(file);
      if (!v.ok) { reject({ message: v.msg }); return; }

      var src = URL.createObjectURL(file);
      var img = new Image();

      function fail(msg) {
        try { URL.revokeObjectURL(src); } catch (ignore) {}
        reject({ message: msg || '这张图读不出来，换一张试试' });
      }

      img.onload = function () {
        var w = img.naturalWidth || img.width;
        var h = img.naturalHeight || img.height;
        if (!w || !h) { fail(); return; }

        var MAX = 1200;
        var scale = Math.min(1, MAX / Math.max(w, h));
        var tw = Math.max(1, Math.round(w * scale));
        var th = Math.max(1, Math.round(h * scale));

        var cv = document.createElement('canvas');
        cv.width = tw;
        cv.height = th;

        var ctx = cv.getContext('2d');
        /* 透明 PNG 直接转 JPEG 会变黑，先铺白底 */
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, tw, th);
        ctx.drawImage(img, 0, 0, tw, th);

        cv.toBlob(function (blob) {
          try { URL.revokeObjectURL(src); } catch (ignore) {}
          cv.width = 0;
          cv.height = 0;
          if (!blob) { reject({ message: '这张图转不出来，换一张试试' }); return; }
          resolve({ blob: blob, w: tw, h: th, size: blob.size });
        }, 'image/jpeg', 0.82);
      };

      img.onerror = function () { fail(); };
      img.src = src;
    });
  }

  function handleImageFile(file, target) {
    if (target !== 'edit' && state.ideaEditId) {
      UI.toast('先保存或取消正在编辑的那条');
      return;
    }

    compressImage(file).then(function (r) {
      var item = {
        blob: r.blob, w: r.w, h: r.h, size: r.size,
        url: URL.createObjectURL(r.blob)
      };

      if (target === 'edit') {
        if (!state.ideaEditId) { releaseOne(item); return; }
        releaseOne(state.editImage);        /* R-40：再选一张 = 替换 */
        state.editImage = item;
        refreshEditImg();
      } else {
        releaseOne(state.pendingImage);
        state.pendingImage = item;
        renderPendingPreview();
      }

      hideIdeaErr();
      UI.toast('图片就绪，约 ' + Util.fileSize(item.size));
    }).catch(function (err) {
      UI.toast((err && err.message) || '这张图读不出来，换一张试试');
    });
  }

  function pickImage(target) {
    if (target === 'edit' && !state.ideaEditId) {
      UI.toast('先点「编辑」再换图');
      return;
    }
    state.imgTarget = (target === 'edit') ? 'edit' : 'add';

    var input = document.getElementById('idea-file');
    if (!input) return;
    input.value = '';      /* 同一张图选第二次也要能触发 change */
    input.click();
  }

  function removeImage(target) {
    if (target === 'edit') {
      if (!state.ideaEditId) return;
      releaseOne(state.editImage);
      state.editImage = null;
      refreshEditImg();
      UI.toast('保存后这张图就没了');
      return;
    }
    releaseOne(state.pendingImage);
    state.pendingImage = null;
    renderPendingPreview();
  }

  function renderPendingPreview() {
    var box = document.getElementById('idea-preview');
    if (!box) return;
    box.innerHTML = Views.imgPrevInner(state.pendingImage);
    box.hidden = !state.pendingImage;
  }

  function refreshEditImg() {
    var box = document.getElementById('ied-img');
    if (box) box.innerHTML = Views.imgEditInner(state.editImage);
  }

  /* Ctrl+V 粘贴截图：只接管灵感页的两个文字框，没图就完全不干扰正常粘贴 */
  function onIdeaPaste(e) {
    var t = e.target;
    if (!t || t.tagName !== 'TEXTAREA') return;
    if (t.id !== 'idea-text' && t.id !== 'ied-text') return;

    var dt = e.clipboardData || window.clipboardData;
    if (!dt) return;

    var file = null;
    var i;
    if (dt.items && dt.items.length) {
      for (i = 0; i < dt.items.length; i++) {
        if (dt.items[i].kind === 'file' && /^image\//i.test(dt.items[i].type)) {
          file = dt.items[i].getAsFile();
          if (file) break;
        }
      }
    }
    if (!file && dt.files && dt.files.length) {
      if (/^image\//i.test(dt.files[0].type)) file = dt.files[0];
    }
    if (!file) return;

    e.preventDefault();
    handleImageFile(file, t.id === 'ied-text' ? 'edit' : 'add');
  }

  function renderIdeas() {
    var bar = document.getElementById('idea-tags-bar');
    if (bar) bar.innerHTML = Views.ideaTagBar(state.ideas, state.ideaTag);

    var cnt = document.getElementById('idea-count');
    if (cnt) cnt.textContent = Views.ideaCount(state);

    var list = document.getElementById('idea-list');
    if (list) {
      list.innerHTML = Views.ideaList(state);
      mountIdeaImages();
    }

    renderPendingPreview();

    /* 就地编辑时锁住搜索框：列表会重绘，别把手里没保存的内容冲掉 */
    var search = document.getElementById('idea-search');
    if (search) search.disabled = !!state.ideaEditId;

    Views.navCounts(state);
    refreshOverview();
  }

  /* 刚存 / 刚改的这条被当前筛选挡住时自动放开筛选，避免「存完看不见」 */
  function unmaskIdea(rec) {
    if (Views.ideaFilter([rec], state.ideaKeyword, state.ideaTag).length) return false;

    state.ideaKeyword = '';
    state.ideaTag = '';
    var search = document.getElementById('idea-search');
    if (search) search.value = '';
    return true;
  }

  function showIdeaErr(msg) {
    var el = document.getElementById('idea-err');
    if (el) { el.textContent = msg; el.hidden = false; }
  }

  function hideIdeaErr() {
    var el = document.getElementById('idea-err');
    if (el) { el.textContent = ''; el.hidden = true; }
  }

  function addIdea() {
    if (state.ideaEditId) { UI.toast('先保存或取消正在编辑的那条'); return; }

    var textEl = document.getElementById('idea-text');
    var urlEl = document.getElementById('idea-url');
    var tagsEl = document.getElementById('idea-tags');

    /* V-09 */
    var t = Valid.text(textEl ? textEl.value : '', 2000, '写点什么再存', '太长了，精简到 2000 字以内');
    if (!t.ok) { showIdeaErr(t.msg); if (textEl) textEl.focus(); return; }

    /* V-10 */
    var u = Valid.url(urlEl ? urlEl.value : '');
    if (!u.ok) { showIdeaErr(u.msg); if (urlEl) urlEl.focus(); return; }

    /* V-11 */
    var tg = Valid.tags(tagsEl ? tagsEl.value : '');
    if (!tg.ok) { showIdeaErr(tg.msg); if (tagsEl) tagsEl.focus(); return; }

    var now = Date.now();
    var pic = state.pendingImage;
    var rec = {
      id: Util.uid(),
      text: t.value,
      url: u.value,
      tags: tg.value,
      image: pic ? pic.blob : null,
      imageW: pic ? pic.w : 0,
      imageH: pic ? pic.h : 0,
      createdAt: now,
      updatedAt: now
    };

    var btn = document.querySelector('.if-submit');
    if (btn) btn.disabled = true;

    Store.put('ideas', rec)
      .then(reloadIdeas)
      .then(function () {
        hideIdeaErr();
        if (textEl) textEl.value = '';
        if (urlEl) urlEl.value = '';
        if (tagsEl) tagsEl.value = '';
        releaseOne(state.pendingImage);
        state.pendingImage = null;
        var cleared = unmaskIdea(rec);
        renderIdeas();
        if (textEl) textEl.focus();
        UI.toast(cleared ? '已存下，已清空筛选' : '已存下');
      })
      .catch(dbToast)
      .then(function () { if (btn) btn.disabled = false; });
  }

  function editIdea(id) {
    if (state.ideaEditId && state.ideaEditId !== id) {
      UI.toast('先保存或取消正在编辑的那条');
      return;
    }
    var it = findIdea(id);
    if (!it) return;

    /* 把这条现有的图读到编辑态里；blob 是引用，不动原记录 */
    releaseOne(state.editImage);
    state.editImage = null;
    if (it.image) {
      try {
        state.editImage = {
          blob: it.image,
          w: it.imageW || 0,
          h: it.imageH || 0,
          size: it.image.size || 0,
          url: URL.createObjectURL(it.image)
        };
      } catch (ignore) {
        state.editImage = null;
      }
    }

    state.ideaEditId = id;
    renderIdeas();

    var el = document.getElementById('ied-text');
    if (el) {
      el.focus();
      try { el.setSelectionRange(el.value.length, el.value.length); } catch (ignore) {}
    }
  }

  function cancelIdeaEdit() {
    if (!state.ideaEditId) return;
    releaseOne(state.editImage);
    state.editImage = null;
    state.ideaEditId = null;
    renderIdeas();
  }

  function saveIdea(id) {
    var it = findIdea(id);
    if (!it) return;

    var textEl = document.getElementById('ied-text');
    var urlEl = document.getElementById('ied-url');
    var tagsEl = document.getElementById('ied-tags');

    function fail(msg) {
      var el = document.getElementById('ied-err');
      if (el) { el.textContent = msg; el.hidden = false; }
    }

    var t = Valid.text(textEl ? textEl.value : '', 2000, '写点什么再存', '太长了，精简到 2000 字以内');
    if (!t.ok) { fail(t.msg); if (textEl) textEl.focus(); return; }

    var u = Valid.url(urlEl ? urlEl.value : '');
    if (!u.ok) { fail(u.msg); if (urlEl) urlEl.focus(); return; }

    var tg = Valid.tags(tagsEl ? tagsEl.value : '');
    if (!tg.ok) { fail(tg.msg); if (tagsEl) tagsEl.focus(); return; }

    var rec = clone(it);
    rec.text = t.value;
    rec.url = u.value;
    rec.tags = tg.value;
    rec.image = (state.editImage && state.editImage.blob) || null;
    rec.imageW = rec.image ? state.editImage.w : 0;
    rec.imageH = rec.image ? state.editImage.h : 0;
    rec.updatedAt = Date.now();

    Store.put('ideas', rec)
      .then(function () {
        releaseOne(state.editImage);
        state.editImage = null;
        state.ideaEditId = null;
        return reloadIdeas();
      })
      .then(function () {
        var cleared = unmaskIdea(rec);
        renderIdeas();
        UI.toast(cleared ? '已保存，已清空筛选' : '已保存');
      })
      .catch(dbToast);
  }

  /* R-51：删除二次确认 */
  function delIdea(id) {
    if (state.ideaEditId) { UI.toast('先保存或取消正在编辑的那条'); return; }

    var it = findIdea(id);
    if (!it) return;

    var brief = it.text.length > 18 ? it.text.slice(0, 18) + '…' : it.text;

    UI.confirm({
      title: '删除这条灵感？',
      msg: '「' + brief + '」删掉就找不回来了。',
      okText: '删除'
    }).then(function (ok) {
      if (!ok) return;
      return Store.remove('ideas', id).then(reloadIdeas).then(function () {
        renderIdeas();
        UI.toast('已删除');
      });
    }).catch(dbToast);
  }

  /* R-48：再点一次已选中的标签 = 取消筛选 */
  function setIdeaTag(tag) {
    if (state.ideaEditId) { UI.toast('先保存或取消正在编辑的那条'); return; }
    var t = tag || '';
    state.ideaTag = (t && state.ideaTag === t) ? '' : t;
    renderIdeas();
  }

  /* R-46：搜索 150ms 防抖，别每敲一个字就重绘整个列表 */
  var ideaSearchTimer = null;
  function setIdeaKeyword(kw) {
    clearTimeout(ideaSearchTimer);
    ideaSearchTimer = setTimeout(function () {
      state.ideaKeyword = kw;
      renderIdeas();
    }, 150);
  }

  function clearIdeaFilter() {
    state.ideaKeyword = '';
    state.ideaTag = '';
    var search = document.getElementById('idea-search');
    if (search) search.value = '';
    renderIdeas();
  }

  /* ---------- 概览（第 10 步） ---------- */
  var ovImgUrls = [];

  function releaseOvImgs() {
    for (var i = 0; i < ovImgUrls.length; i++) {
      try { URL.revokeObjectURL(ovImgUrls[i]); } catch (ignore) {}
    }
    ovImgUrls = [];
  }

  /* 缩略图和灵感卡片同一个道理：图是 Blob，重绘前先把上一批 URL 收回来 */
  function mountOvImages() {
    releaseOvImgs();

    var nodes = document.querySelectorAll('#ov-root .ov-thumb[data-img-id]');
    for (var i = 0; i < nodes.length; i++) {
      var it = findIdea(nodes[i].getAttribute('data-img-id'));
      if (!it || !it.image) continue;

      var url;
      try { url = URL.createObjectURL(it.image); } catch (e) { continue; }
      ovImgUrls.push(url);

      var img = document.createElement('img');
      img.src = url;
      img.alt = '';
      img.loading = 'lazy';
      nodes[i].appendChild(img);
    }
  }

  /* 概览的数据全部来自 state 里已加载的全量数据，
     所以只要任一模块重载完，重画一次就能保持一致（验收要求：数字与各模块一致） */
  function renderOverview() {
    var root = document.getElementById('ov-root');
    if (!root) return;
    root.innerHTML = Views.overview(state);
    mountOvImages();
    Views.navCounts(state);
  }

  /* 数据变了但当前不在概览页时不必重画，切回来时 showTab 会渲染一次 */
  function refreshOverview() {
    if (state.tab === 'overview') renderOverview();
  }

  /* ---------- 存储自检面板（仅 ?debug=1 时出现） ---------- */
  var debugOn = /[?&]debug=1\b/.test(location.search);

  function mountDebugPanel() {
    var box = document.createElement('div');
    box.className = 'devcheck';
    box.innerHTML =
      '<div class="dc-head">存储自检'
      + '<button class="dc-close" data-act="devcheck-close" aria-label="关闭">×</button></div>'
      + '<div class="dc-body" id="dc-body">点下面按钮开始检查</div>'
      + '<button class="btn btn-sm" data-act="selftest" style="margin-top:8px">运行存储自检</button>';
    document.body.appendChild(box);
  }

  function renderReport(report) {
    var body = document.getElementById('dc-body');
    if (!body) return;

    var rows = report.steps.map(function (s) {
      return '<div class="dc-row' + (s.ok ? '' : ' bad') + '">'
        + '<span class="dc-mark">' + (s.ok ? '✓' : '×') + '</span>'
        + '<span class="dc-name">' + Util.esc(s.name) + '</span>'
        + '<span class="dc-detail">' + Util.esc(s.detail) + '</span>'
        + '</div>';
    }).join('');

    body.innerHTML = rows
      + '<div class="dc-sum' + (report.ok ? '' : ' bad') + '">'
      + (report.ok ? '全部通过' : '有失败项，看上面标 × 的行')
      + '</div>';
  }

  function runSelfTest() {
    var body = document.getElementById('dc-body');
    if (body) body.textContent = '检查中…';

    Store.selfTest().then(function (report) {
      renderReport(report);
      UI.toast(report.ok ? '存储自检通过' : '存储自检有问题');
    }).catch(function (e) {
      if (body) body.textContent = '自检没跑起来：' + (e.code || e.message || e);
    });
  }

  /* ========== 备份：导出 / 导入（设计 §5.6、§5.7） ========== */
  var backupBusy = false;

  function backupBtn(act) {
    return document.querySelector('.side-actions [data-act="' + act + '"]');
  }

  /* R-61 ~ R-63：按日历天差判断要不要变警示色 */
  function renderBackupHint() {
    var box = document.querySelector('.backup-hint');
    if (!box) return;

    Store.getMeta('lastBackupAt', 0).then(function (at) {
      var n = Number(at) || 0;
      var text = '还没有备份过';
      var warn = true;

      if (n > 0) {
        var days = Util.dayDiff(Util.fmtDate(new Date(n)), Util.todayStr());
        if (!(days > 0)) days = 0;
        text = days === 0 ? '上次备份：今天' : '上次备份：' + days + ' 天前';
        warn = days > 7;
      }

      box.className = 'backup-hint' + (warn ? ' warn' : '');
      box.innerHTML = '<span class="bh-dot"></span>' + Util.esc(text);
      box.title = n > 0 ? '上次导出：' + new Date(n).toLocaleString('zh-CN') : '还没导出过备份';
    }).catch(function () {
      /* 库都打不开时保持 HTML 里的初始文案 */
    });
  }

  function exportBackup() {
    if (backupBusy) return;
    backupBusy = true;

    var btn = backupBtn('export');
    if (btn) {
      btn.disabled = true;
      btn.textContent = '正在打包…';
    }

    Store.exportAll()
      .then(function (bundle) {
        var blob = new Blob([JSON.stringify(bundle)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'workbench-backup-' + Util.todayStr() + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        /* 下载是异步的，立刻回收会让文件变 0 字节 */
        setTimeout(function () { URL.revokeObjectURL(url); }, 5000);

        var i = bundle.counts;
        var total = i.finance + i.todos + i.ideas;
        return Store.setMeta('lastBackupAt', bundle.exportedAt).then(function () {
          renderBackupHint();
          UI.toast('已导出，共 ' + total + ' 条');
        });
      })
      .catch(function (e) {
        UI.toast(e && e.code === 'QUOTA_EXCEEDED' ? '打包失败：本地空间不够了' : '导出没成功，稍后再试一次');
        if (window.console) console.warn('export failed', e);
      })
      .then(function () {
        backupBusy = false;
        if (btn) {
          btn.disabled = false;
          btn.textContent = '导出备份';
        }
      });
  }

  function importBackup() {
    if (backupBusy) return;
    var input = document.getElementById('import-file');
    if (!input) return;

    /* R-59：先把「只合并不删除」讲清楚，再让用户选文件 */
    UI.confirm({
      title: '导入备份',
      msg: '会把文件里的记录合并进来：同一条会覆盖，缺的补上，不会删掉你现在有的数据。',
      okText: '选择文件',
      danger: false
    }).then(function (ok) {
      if (!ok) return;
      input.value = '';
      input.click();
    });
  }

  function checkBundle(bundle) {
    function bad() { throw { code: 'SCHEMA_INVALID' }; }
    if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) bad();
    if (bundle.version && Number(bundle.version) > Store.SCHEMA_VERSION) {
      throw { code: 'VERSION_TOO_NEW' };
    }
    var data = bundle.data;
    if (!data || typeof data !== 'object') bad();
    ['finance', 'todos', 'ideas'].forEach(function (k) {
      if (!Array.isArray(data[k])) bad();
    });
  }

  function importFailedMsg(code) {
    if (code === 'PARSE_ERROR') return '这个文件读不出来，可能不是备份文件';
    if (code === 'VERSION_TOO_NEW') return '备份来自更新的版本，先升级程序再导入';
    if (code === 'SCHEMA_INVALID') return '格式对不上，这不是工作台的备份文件';
    if (code === 'QUOTA_EXCEEDED') return '本地空间不够，导入没有完成';
    return '导入失败，原来的数据没有变动';
  }

  function onImportFile(e) {
    var input = e.target;
    var file = input && input.files && input.files[0];
    if (!file || backupBusy) return;

    backupBusy = true;
    var btn = backupBtn('import');
    if (btn) {
      btn.disabled = true;
      btn.textContent = '导入中…';
    }

    Promise.resolve()
      .then(function () { return file.text(); })
      .then(function (txt) {
        var bundle;
        try {
          bundle = JSON.parse(txt);
        } catch (err) {
          throw { code: 'PARSE_ERROR' };
        }
        checkBundle(bundle);
        return Store.importAll(bundle);
      })
      .then(function (res) {
        return Store.setMeta('lastImportAt', Date.now())
          .then(function () {
            return Promise.all([reloadTodos(), reloadFinance(), reloadIdeas()]);
          })
          .then(function () {
            renderTodo();
            renderFinance();
            renderIdeas();
            refreshOverview();
            renderBackupHint();
            UI.toast('导入完成：新增 ' + res.added + ' 条，更新 ' + res.updated + ' 条，跳过 ' + res.skipped + ' 条');
          });
      })
      .catch(function (err) {
        UI.toast(importFailedMsg(err && err.code));
        if (window.console) console.warn('import failed', err);
      })
      .then(function () {
        backupBusy = false;
        if (btn) {
          btn.disabled = false;
          btn.textContent = '导入备份';
        }
        if (input) input.value = '';
      });
  }

  /* ---------- 事件 ---------- */
  function onClick(e) {
    var tabBtn = e.target.closest('#tabs button');
    if (tabBtn) { showTab(tabBtn.dataset.tab); return; }

    var prioBtn = e.target.closest('#todo-prio button');
    if (prioBtn) { setPrio(Number(prioBtn.dataset.prio)); return; }

    var eprioBtn = e.target.closest('#todo-groups .ed-prio button');
    if (eprioBtn) { setEditPrio(Number(eprioBtn.dataset.eprio)); return; }

    var sortBtn = e.target.closest('#todo-sort button');
    if (sortBtn) { setSort(sortBtn.dataset.sort); return; }

    var ftypeBtn = e.target.closest('#fin-type button');
    if (ftypeBtn) { setFinType(ftypeBtn.dataset.v); return; }

    var feditBtn = e.target.closest('#fin-list .ed-type button');
    if (feditBtn) { setFinEditType(feditBtn.dataset.ftype); return; }

    var el = e.target.closest('[data-act]');
    if (!el) return;

    var act = el.dataset.act;
    if (act === 'go') { showTab(el.dataset.to); return; }
    if (act === 'toggle-todo') { toggleTodo(el.dataset.id); return; }
    if (act === 'edit-todo') { editTodo(el.dataset.id); return; }
    if (act === 'save-todo') { saveTodo(el.dataset.id); return; }
    if (act === 'cancel-edit') {
      if (state.finEditId) cancelFinEdit();
      else if (state.ideaEditId) cancelIdeaEdit();
      else cancelEdit();
      return;
    }
    if (act === 'del-todo') { delTodo(el.dataset.id); return; }
    if (act === 'clear-done') { clearDone(); return; }

    if (act === 'edit-fin') { editFinance(el.dataset.id); return; }
    if (act === 'save-fin') { saveFinance(el.dataset.id); return; }
    if (act === 'del-fin') { delFinance(el.dataset.id); return; }

    if (act === 'idea-tag') { setIdeaTag(el.dataset.tag); return; }
    if (act === 'edit-idea') { editIdea(el.dataset.id); return; }
    if (act === 'save-idea') { saveIdea(el.dataset.id); return; }
    if (act === 'del-idea') { delIdea(el.dataset.id); return; }
    if (act === 'idea-clear') { clearIdeaFilter(); return; }
    if (act === 'pick-img') { pickImage(el.dataset.target); return; }
    if (act === 'img-del') { removeImage(el.dataset.target); return; }

    if (act === 'month') { shiftMonth(Number(el.dataset.d)); return; }
    if (act === 'month-now') { setMonth(Util.fmtMonth(new Date())); return; }

    if (act === 'export') { exportBackup(); return; }
    if (act === 'import') { importBackup(); return; }
    if (act === 'selftest') { runSelfTest(); return; }
    if (act === 'devcheck-close') {
      var box = document.querySelector('.devcheck');
      if (box) box.remove();
    }
  }

  function bindForm() {
    var form = document.getElementById('todo-form');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      addTodo();
    });

    var input = document.getElementById('todo-text');
    if (input) input.addEventListener('input', hideFormErr);

    var due = document.getElementById('todo-due');
    if (due) due.addEventListener('input', hideFormErr);

    /* 就地编辑：回车保存、Esc 取消；输入时收起红字 */
    var groups = document.getElementById('todo-groups');
    if (groups) {
      groups.addEventListener('keydown', function (e) {
        if (!state.editingId) return;
        if (e.key === 'Escape') { e.preventDefault(); cancelEdit(); return; }
        if (e.key === 'Enter' && e.target && e.target.id === 'ed-text') {
          e.preventDefault();
          saveTodo(state.editingId);
        }
      });

      groups.addEventListener('input', function (e) {
        if (e.target && e.target.id === 'ed-text') {
          var err = document.getElementById('ed-err');
          if (err) { err.textContent = ''; err.hidden = true; }
        }
      });
    }
  }

  function bindFinForm() {
    var form = document.getElementById('fin-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        addFinance();
      });
    }

    ['fin-amount', 'fin-date', 'fin-note'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', hideFinErr);
    });

    /* 流水就地编辑：回车保存、Esc 取消；输入时收起红字 */
    var list = document.getElementById('fin-list');
    if (!list) return;

    list.addEventListener('keydown', function (e) {
      if (!state.finEditId) return;
      if (e.key === 'Escape') { e.preventDefault(); cancelFinEdit(); return; }
      if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') {
        e.preventDefault();
        saveFinance(state.finEditId);
      }
    });

    list.addEventListener('input', function (e) {
      var err = document.getElementById('fed-err');
      if (err) { err.textContent = ''; err.hidden = true; }
    });
  }

  function bindIdeaForm() {
    var form = document.getElementById('idea-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        addIdea();
      });
    }

    ['idea-text', 'idea-url', 'idea-tags'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', hideIdeaErr);
    });

    /* 文字是多行的，回车要能换行，所以用 Ctrl / Cmd + Enter 直接存 */
    var text = document.getElementById('idea-text');
    if (text) {
      text.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          addIdea();
        }
      });
    }

    var search = document.getElementById('idea-search');
    if (search) {
      search.addEventListener('input', function (e) { setIdeaKeyword(e.target.value); });
    }

    /* 选图：add 表单与编辑态共用同一个隐藏 input */
    var fileInput = document.getElementById('idea-file');
    if (fileInput) {
      fileInput.addEventListener('change', function () {
        var f = fileInput.files && fileInput.files[0];
        if (f) handleImageFile(f, state.imgTarget);
        fileInput.value = '';
      });
    }

    var panel = document.getElementById('panel-ideas');
    if (panel) panel.addEventListener('paste', onIdeaPaste);

    /* 就地编辑：Esc 取消、Ctrl / Cmd + Enter 保存；输入时收起红字 */
    var list = document.getElementById('idea-list');
    if (!list) return;

    list.addEventListener('keydown', function (e) {
      if (!state.ideaEditId) return;
      if (e.key === 'Escape') { e.preventDefault(); cancelIdeaEdit(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        saveIdea(state.ideaEditId);
      }
    });

    list.addEventListener('input', function () {
      var err = document.getElementById('ied-err');
      if (err) { err.textContent = ''; err.hidden = true; }
    });
  }

  /* ---------- 启动 ---------- */
  function normalizeHash(name) {
    var target = '#/' + name;
    try {
      history.replaceState(null, '', target);
    } catch (err) {
      location.hash = '/' + name;
    }
  }

  function init() {
    var name = parseHash();
    if (!name) {
      name = 'overview';
      normalizeHash(name);
    }

    showTab(name, true);
    document.addEventListener('click', onClick);
    bindForm();
    bindFinForm();
    bindIdeaForm();

    var importInput = document.getElementById('import-file');
    if (importInput) importInput.addEventListener('change', onImportFile);

    /* 收支表单初值：日期默认今天（R-12），分类按当前类型填充 */
    syncFinDate();
    fillCategories();

    window.addEventListener('hashchange', function () {
      var next = parseHash() || 'overview';
      if (next !== state.tab) showTab(next, true);
    });

    Store.open()
      .then(function () {
        return Promise.all([reloadTodos(), reloadFinance(), reloadIdeas()]);
      })
      .then(function () {
        state.dbError = '';
        renderTodo();
        renderFinance();
        renderIdeas();
        renderBackupHint();
      })
      .catch(function (e) {
        state.dbError = e.code || 'UNKNOWN';
        UI.toast('本地存储用不了，数据暂时存不下来');
      });

    if (debugOn) mountDebugPanel();
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    showTab: showTab,
    toast: UI.toast,
    state: state
  };
})();
