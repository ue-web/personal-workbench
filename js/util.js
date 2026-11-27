/* =========================================================
   通用工具：日期 / 金额 / 转义 / id / 校验 / 轻提示
   无 DOM 依赖的部分（Util、Valid）可直接在控制台调用测试
   ========================================================= */

/* 预设分类（需求 §2.2；R-14：固定预设，不可自定义） */
var CATEGORIES = {
  expense: ['餐饮', '交通', '购物', '居住', '娱乐', '医疗', '人情', '其他'],
  income: ['工资', '奖金', '兼职', '理财', '其他']
};

var Util = (function () {
  'use strict';

  function pad(n) { return String(n).padStart(2, '0'); }

  /* ---- 日期：一律字符串 YYYY-MM-DD + 本地时区 ---- */
  function fmtDate(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function fmtMonth(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1);
  }
  function todayStr() { return fmtDate(new Date()); }

  /* 禁止 new Date('2026-11-27')：会被当成 UTC，东八区会差一天 */
  function parseDate(s) {
    var p = String(s).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  function addDays(s, n) {
    var d = parseDate(s);
    d.setDate(d.getDate() + n);
    return fmtDate(d);
  }
  var WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  function formatCN(s) {
    if (!s) return '';
    var d = parseDate(s);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + WEEK[d.getDay()];
  }
  function formatShort(s) {
    if (!s) return '';
    var d = parseDate(s);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  /* 两个 YYYY-MM-DD 之间的日历天差（b - a） */
  function dayDiff(a, b) {
    var ms = parseDate(b).getTime() - parseDate(a).getTime();
    return Math.round(ms / 86400000);
  }

  /* ---- 月份：YYYY-MM 加减与当月天数 ---- */
  function addMonths(key, n) {
    var p = String(key).split('-');
    return fmtMonth(new Date(Number(p[0]), Number(p[1]) - 1 + n, 1));
  }
  function daysInMonth(key) {
    var p = String(key).split('-');
    return new Date(Number(p[0]), Number(p[1]), 0).getDate();
  }

  /* ---- 金额：元与分互转，累加一律用分 ---- */
  /* 字符串走指数写法再取整，避免 1.005 * 100 = 100.49999 这类二进制误差 */
  function toCents(v) {
    var s = String(v == null ? '' : v).trim();
    if (/^\d+(\.\d+)?$/.test(s)) return Math.round(Number(s + 'e2'));
    return Math.round(Number(v) * 100);
  }
  function fromCents(c) { return c / 100; }
  function sumCents(list) {
    return list.reduce(function (s, item) {
      var v = (item != null && typeof item === 'object') ? item.amount : item;
      return s + toCents(v);
    }, 0);
  }
  function fmtMoney(v) {
    return '¥' + Number(v).toLocaleString('zh-CN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  /* ---- 文件体积：图片预览上的「约 128 KB」 ---- */
  function fileSize(bytes) {
    var b = Number(bytes) || 0;
    if (b < 1024) return b + ' B';
    if (b < 1048576) return Math.round(b / 1024) + ' KB';
    return (b / 1048576).toFixed(1) + ' MB';
  }

  /* ---- 文本 ---- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ---- 主键 ---- */
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  return {
    pad: pad,
    fmtDate: fmtDate,
    fmtMonth: fmtMonth,
    todayStr: todayStr,
    parseDate: parseDate,
    addDays: addDays,
    formatCN: formatCN,
    formatShort: formatShort,
    dayDiff: dayDiff,
    addMonths: addMonths,
    daysInMonth: daysInMonth,
    toCents: toCents,
    fromCents: fromCents,
    sumCents: sumCents,
    fmtMoney: fmtMoney,
    fileSize: fileSize,
    esc: esc,
    uid: uid
  };
})();


/* =========================================================
   输入校验：统一返回 { ok, value, msg }
   ========================================================= */
var Valid = (function () {
  'use strict';

  var MAX_AMOUNT = 1000000;

  /* 金额（V-01 ~ V-04） */
  function money(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return { ok: false, msg: '先填个金额' };
    var n = Number(s);
    if (!isFinite(n)) return { ok: false, msg: '金额只能是数字' };
    if (n <= 0) return { ok: false, msg: '金额要大于 0' };
    if (n > MAX_AMOUNT) return { ok: false, msg: '金额填得太大，检查一下' };
    /* V-04：超过两位小数静默四舍五入到分（用分做中转，避免浮点误差） */
    return { ok: true, value: Util.fromCents(Util.toCents(s)) };
  }

  /* 普通文本（V-07 / V-09） */
  function text(raw, max, emptyMsg, tooLongMsg) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return { ok: false, msg: emptyMsg || '内容不能为空' };
    if (max && s.length > max) {
      return { ok: false, msg: tooLongMsg || ('太长了，精简到 ' + max + ' 字以内') };
    }
    return { ok: true, value: s };
  }

  /* 链接（V-10）：空可以，非空必须 http(s) */
  function url(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return { ok: true, value: '' };
    if (!/^https?:\/\/\S+$/i.test(s)) {
      return { ok: false, msg: '链接要以 http:// 或 https:// 开头' };
    }
    if (s.length > 500) return { ok: false, msg: '链接太长了' };
    return { ok: true, value: s };
  }

  /* 标签（V-11）：中英文逗号或空白分隔，去重，最多 5 个，每个 ≤ 12 字 */
  function tags(raw) {
    var arr = String(raw == null ? '' : raw)
      .split(/[,，、\s]+/)
      .map(function (t) { return t.trim(); })
      .filter(function (t) { return t.length > 0; });

    var seen = {};
    var list = [];
    arr.forEach(function (t) {
      if (!seen[t]) { seen[t] = 1; list.push(t); }
    });

    if (list.length > 5) return { ok: false, msg: '标签最多 5 个' };
    for (var i = 0; i < list.length; i++) {
      if (list[i].length > 12) return { ok: false, msg: '单个标签别超过 12 个字' };
    }
    return { ok: true, value: list };
  }

  /* 业务日期（V-06）：空或合法 YYYY-MM-DD */
  function dateStr(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return { ok: true, value: '' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return { ok: false, msg: '日期格式不对' };
    var d = Util.parseDate(s);
    if (isNaN(d.getTime()) || Util.fmtDate(d) !== s) return { ok: false, msg: '日期不对，重新选一下' };
    return { ok: true, value: s };
  }

  /* 图片（V-08）：只收 image/*，原图不超过 10MB */
  function image(file) {
    if (!file) return { ok: false, msg: '没拿到图片文件' };
    if (!/^image\//i.test(file.type || '')) {
      return { ok: false, msg: '这不是图片文件' };
    }
    if (Number(file.size) > 10 * 1024 * 1024) {
      return { ok: false, msg: '图片太大了，换一张小一点的' };
    }
    return { ok: true, value: file };
  }

  return { money: money, text: text, url: url, tags: tags, dateStr: dateStr, image: image };
})();


/* =========================================================
   界面反馈：轻提示 + 确认弹层
   ========================================================= */
var UI = (function () {
  'use strict';

  var toastTimer = null;
  var pending = null;      /* { resolve, lastFocus } */
  var bound = false;

  function toast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('on'); }, 2200);
  }

  /* ---------- 确认弹层（设计 §5.7：不用浏览器原生 confirm） ---------- */
  function close(result) {
    var box = document.getElementById('modal');
    if (!box || box.hidden) return;

    box.hidden = true;
    var p = pending;
    pending = null;
    if (p) {
      if (p.lastFocus && p.lastFocus.focus) {
        try { p.lastFocus.focus(); } catch (ignore) {}
      }
      p.resolve(result);
    }
  }

  /* confirm({ title, msg, okText, danger }) → Promise<boolean> */
  function confirm(opts) {
    var o = (typeof opts === 'string') ? { msg: opts } : (opts || {});
    var box = document.getElementById('modal');
    if (!box) return Promise.resolve(false);

    /* 同一时刻只允许一个，前一个按「取消」收尾 */
    if (pending) close(false);

    document.getElementById('modal-title').textContent = o.title || '确认一下';
    document.getElementById('modal-msg').textContent = o.msg || '';

    var ok = document.getElementById('modal-ok');
    ok.textContent = o.okText || '确定';
    ok.className = 'btn ' + (o.danger === false ? 'btn-primary' : 'btn-danger');

    box.hidden = false;

    return new Promise(function (resolve) {
      pending = { resolve: resolve, lastFocus: document.activeElement };
      ok.focus();
    });
  }

  function bindConfirm() {
    if (bound) return;
    var box = document.getElementById('modal');
    if (!box) return;
    bound = true;

    box.addEventListener('click', function (e) {
      if (e.target.closest('#modal-ok')) { close(true); return; }
      if (e.target.closest('#modal-cancel') || e.target.closest('.modal-mask')) close(false);
    });

    document.addEventListener('keydown', function (e) {
      if (!pending) return;
      if (e.key === 'Escape') { e.preventDefault(); close(false); }
      if (e.key === 'Enter') { e.preventDefault(); close(true); }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindConfirm);
  } else {
    bindConfirm();
  }

  return { toast: toast, confirm: confirm };
})();
