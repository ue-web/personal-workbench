/* =========================================================
   通用工具：日期 / 金额 / 转义 / id / 校验 / 轻提示
   无 DOM 依赖的部分（Util、Valid）可直接在控制台调用测试
   ========================================================= */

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
    toCents: toCents,
    fromCents: fromCents,
    sumCents: sumCents,
    fmtMoney: fmtMoney,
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

  return { money: money, text: text, url: url, tags: tags, dateStr: dateStr };
})();


/* =========================================================
   界面反馈：轻提示
   ========================================================= */
var UI = (function () {
  'use strict';

  var timer = null;

  function toast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(timer);
    timer = setTimeout(function () { el.classList.remove('on'); }, 2200);
  }

  return { toast: toast };
})();
