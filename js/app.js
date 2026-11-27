/* =========================================================
   个人工作台 · 入口
   第 1 步：标签路由与页面框架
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

  var state = { tab: 'overview' };

  /* ---------- 轻提示 ---------- */
  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('on'); }, 2200);
  }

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

  /* ---------- 事件 ---------- */
  function onClick(e) {
    var tabBtn = e.target.closest('#tabs button');
    if (tabBtn) { showTab(tabBtn.dataset.tab); return; }

    var el = e.target.closest('[data-act]');
    if (!el) return;

    var act = el.dataset.act;
    if (act === 'export' || act === 'import') {
      toast('备份功能会在最后一步接入');
    }
  }

  /* ---------- 启动 ---------- */
  function normalizeHash(name) {
    var target = '#/' + name;
    try {
      history.replaceState(null, '', target);
    } catch (err) {
      /* file:// 协议下部分浏览器不允许 replaceState，退回直接改 hash */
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
  }

  document.addEventListener('DOMContentLoaded', init);

  return { showTab: showTab, toast: toast, state: state };
})();
