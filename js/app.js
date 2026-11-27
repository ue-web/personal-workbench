/* =========================================================
   个人工作台 · 入口
   第 1 步：标签路由与页面框架
   第 2 步：接上 util / store，并提供 ?debug=1 存储自检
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

  var state = { tab: 'overview', dbError: '' };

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

    if (!skipHash && parseHash() !== name) location.hash = '#/' + name;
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

  /* ---------- 事件 ---------- */
  function onClick(e) {
    var tabBtn = e.target.closest('#tabs button');
    if (tabBtn) { showTab(tabBtn.dataset.tab); return; }

    var el = e.target.closest('[data-act]');
    if (!el) return;

    var act = el.dataset.act;
    if (act === 'export' || act === 'import') {
      UI.toast('备份功能会在最后一步接入');
      return;
    }
    if (act === 'selftest') { runSelfTest(); return; }
    if (act === 'devcheck-close') {
      var box = document.querySelector('.devcheck');
      if (box) box.remove();
    }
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

    window.addEventListener('hashchange', function () {
      var next = parseHash() || 'overview';
      if (next !== state.tab) showTab(next, true);
    });

    Store.open()
      .then(function () { state.dbError = ''; })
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
