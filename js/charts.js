/* =========================================================
   图表层：纯函数，输入数据输出 SVG / HTML 字符串
   依赖 util.js（Util.esc / Util.fmtMoney），不读 State、不写 DOM
   第 7 步：收支双饼图 + 最近 6 个月双色柱
   ========================================================= */

var Charts = (function () {
  'use strict';

  /* R-18：8 色池，低饱和，和暖白纸感 + 墨色文字搭得上 */
  var PIE_COLORS = [
    '#b4543f', '#2f5d62', '#c49a6c', '#7d8f69',
    '#6b8ca3', '#a4786b', '#8d7f9e', '#8a8271'
  ];

  function f(n) { return Number(n).toFixed(2); }
  function money(cents) { return Util.fmtMoney(Number(cents) / 100); }

  /* ---------- 饼图（圆环 + 图例） ---------- */
  var SIZE = 176;
  var CX = SIZE / 2;
  var CY = SIZE / 2;
  var R_OUT = 76;
  var R_IN = 48;

  function arcPath(rOut, rIn, a0, a1) {
    var large = (a1 - a0) > Math.PI ? 1 : 0;
    var x0 = CX + rOut * Math.cos(a0);
    var y0 = CY + rOut * Math.sin(a0);
    var x1 = CX + rOut * Math.cos(a1);
    var y1 = CY + rOut * Math.sin(a1);
    var x2 = CX + rIn * Math.cos(a1);
    var y2 = CY + rIn * Math.sin(a1);
    var x3 = CX + rIn * Math.cos(a0);
    var y3 = CY + rIn * Math.sin(a0);

    return 'M' + f(x0) + ' ' + f(y0)
      + 'A' + rOut + ' ' + rOut + ' 0 ' + large + ' 1 ' + f(x1) + ' ' + f(y1)
      + 'L' + f(x2) + ' ' + f(y2)
      + 'A' + rIn + ' ' + rIn + ' 0 ' + large + ' 0 ' + f(x3) + ' ' + f(y3)
      + 'Z';
  }

  function pieSvg(items, total) {
    var out = '';

    if (items.length === 1) {
      /* 单分类画整环，避免 360° 圆弧退化成一个点 */
      out = '<circle cx="' + CX + '" cy="' + CY + '" r="' + R_OUT + '" fill="' + items[0].color + '"/>'
        + '<circle cx="' + CX + '" cy="' + CY + '" r="' + R_IN + '" class="pie-hole"/>';
    } else {
      var a = -Math.PI / 2;   /* 12 点方向起笔，顺时针 */
      var paths = items.map(function (it) {
        var ang = it.value / total * Math.PI * 2;
        var d = arcPath(R_OUT, R_IN, a, a + ang);
        a += ang;
        var pct = Math.round(it.value / total * 100);
        return '<path d="' + d + '" fill="' + it.color + '" class="pie-slice">'
          + '<title>' + Util.esc(it.label) + ' ' + money(it.value) + ' · ' + pct + '%</title>'
          + '</path>';
      }).join('');
      out = paths;
    }

    var amt = money(total);
    out += '<text x="' + CX + '" y="' + (CY - 3) + '" text-anchor="middle" class="pie-total-lb">合计</text>'
      + '<text x="' + CX + '" y="' + (CY + 15) + '" text-anchor="middle"'
      + ' class="pie-total' + (amt.length > 9 ? ' sm' : '') + '">' + Util.esc(amt) + '</text>';

    return '<svg class="pie-svg" viewBox="0 0 ' + SIZE + ' ' + SIZE + '"'
      + ' width="' + SIZE + '" height="' + SIZE + '" role="img">' + out + '</svg>';
  }

  function legend(items, total) {
    return items.map(function (it) {
      var pct = Math.round(it.value / total * 100);
      return '<div class="lg-row">'
        + '<span class="lg-dot" style="background:' + it.color + '"></span>'
        + '<span class="lg-lb">' + Util.esc(it.label)
        + (it.count ? '<em>' + it.count + ' 笔</em>' : '') + '</span>'
        + '<span class="lg-val">' + money(it.value) + '</span>'
        + '<span class="lg-pct">' + pct + '%</span>'
        + '</div>';
    }).join('');
  }

  /* items: [{label, value(分), count, color}]，合计为 0 时返回空态 */
  function pie(items, opts) {
    var o = opts || {};
    var list = (items || []).filter(function (it) { return it.value > 0; });
    var total = list.reduce(function (s, it) { return s + it.value; }, 0);

    if (!total) {
      return '<div class="chart-empty">'
        + '<span class="ce-ico">○</span>'
        + '<span>' + Util.esc(o.empty || '这个月还没有记录') + '</span>'
        + '</div>';
    }

    return '<div class="pie-wrap">'
      + '<div class="pie-fig">' + pieSvg(list, total) + '</div>'
      + '<div class="legend">' + legend(list, total) + '</div>'
      + '</div>';
  }

  /* ---------- 柱状图（6 组双色） ---------- */
  var BW = 640;
  var BH = 200;
  var PAD_T = 12;
  var PAD_B = 42;

  /* series: [{label, title, income(分), expense(分)}] */
  function bars(series, opts) {
    var o = opts || {};
    var list = series || [];
    if (!list.length) return '<div class="chart-empty">没有可显示的月份</div>';

    var innerW = BW - 12;
    var innerH = BH - PAD_T - PAD_B;
    var baseY = PAD_T + innerH;
    var groupW = innerW / list.length;

    var max = 0;
    list.forEach(function (m) { max = Math.max(max, m.income, m.expense); });
    if (!max) max = 1;

    var barW = Math.max(8, Math.min(22, groupW / 2 - 6));
    var out = '';

    /* 两条参考线 + 基线，方便比较高低 */
    out += '<line class="chart-grid" x1="6" y1="' + f(PAD_T) + '" x2="' + (BW - 6) + '" y2="' + f(PAD_T) + '"/>';
    out += '<line class="chart-grid" x1="6" y1="' + f(PAD_T + innerH / 2) + '" x2="' + (BW - 6) + '"'
      + ' y2="' + f(PAD_T + innerH / 2) + '"/>';
    out += '<line class="chart-base" x1="6" y1="' + f(baseY) + '" x2="' + (BW - 6) + '" y2="' + f(baseY) + '"/>';

    list.forEach(function (m, i) {
      var gx = 6 + groupW * i;
      var cx = gx + groupW / 2;
      var has = m.income > 0 || m.expense > 0;

      function bar(x, val, cls, name) {
        var h = val > 0 ? Math.max(2, val / max * innerH) : 0;
        if (!h) {
          /* R-20：没数据的月份画一根贴地的细柱，避免整组消失 */
          return '<rect x="' + f(x) + '" y="' + f(baseY - 2) + '" width="' + f(barW) + '" height="2"'
            + ' rx="1" class="bar-zero"/>';
        }
        return '<rect x="' + f(x) + '" y="' + f(baseY - h) + '" width="' + f(barW) + '" height="' + f(h) + '"'
          + ' rx="3" class="' + cls + '">'
          + '<title>' + Util.esc(m.title || m.label) + ' ' + name + ' ' + money(val) + '</title>'
          + '</rect>';
      }

      out += bar(cx - barW - 1.5, m.income, 'bar-in', '收入');
      out += bar(cx + 1.5, m.expense, 'bar-ex', '支出');

      out += '<text x="' + f(cx) + '" y="' + (BH - 22) + '" text-anchor="middle"'
        + ' class="chart-lb' + (i === o.active ? ' on' : '') + '">' + Util.esc(m.label) + '</text>';

      if (!has) {
        out += '<text x="' + f(cx) + '" y="' + (BH - 7) + '" text-anchor="middle" class="chart-zero">¥0.00</text>';
      }
    });

    return '<svg class="bar-svg" viewBox="0 0 ' + BW + ' ' + BH + '"'
      + ' width="100%" height="' + BH + '" preserveAspectRatio="xMidYMid meet" role="img">' + out + '</svg>';
  }

  return { PIE_COLORS: PIE_COLORS, pie: pie, bars: bars };
})();
