/* =========================================================
   工具函数
   ========================================================= */
var pad = function(n){ return String(n).padStart(2,'0'); };

function fmtDate(d){
  return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate());
}
function fmtMonth(d){
  return d.getFullYear() + '-' + pad(d.getMonth()+1);
}
function todayStr(){ return fmtDate(new Date()); }

function addDays(dateStr, n){
  var p = dateStr.split('-');
  var d = new Date(+p[0], +p[1]-1, +p[2]);
  d.setDate(d.getDate() + n);
  return fmtDate(d);
}
function parseDate(s){
  var p = String(s).split('-');
  return new Date(+p[0], +p[1]-1, +p[2]);
}
var WEEK = ['周日','周一','周二','周三','周四','周五','周六'];
function formatCN(s){
  if(!s) return '';
  var d = parseDate(s);
  return (d.getMonth()+1) + '月' + d.getDate() + '日 ' + WEEK[d.getDay()];
}
function formatShort(s){
  if(!s) return '';
  var d = parseDate(s);
  return (d.getMonth()+1) + '月' + d.getDate() + '日';
}

function esc(s){
  return String(s == null ? '' : s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

/* 金额：内部按「分」累加，避免浮点误差 */
function toCents(v){ return Math.round(Number(v) * 100); }
function fromCents(c){ return c / 100; }
function sumCents(list){ return list.reduce(function(s,r){ return s + toCents(r.amount); }, 0); }
function fmtMoney(v){
  return '¥' + Number(v).toLocaleString('zh-CN', {minimumFractionDigits:2, maximumFractionDigits:2});
}

function uid(){
  if(window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,10);
}

var toastTimer = null;
function toast(msg){
  var el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ el.classList.remove('on'); }, 2200);
}

/* =========================================================
   分类
   ========================================================= */
var CATEGORIES = {
  expense: ['餐饮','交通','购物','居住','娱乐','医疗','人情','其他'],
  income:  ['工资','奖金','兼职','理财','其他']
};
var PIE_COLORS = ['#2f5d62','#c0714f','#7c8f88','#4a6785','#b5822f','#8a6a7d','#5c8a8a','#a89b8c'];

/* =========================================================
   示例数据（相对今天生成，保证任何时候打开都像"当前"）
   ========================================================= */
function mkDateInMonth(monthOffset, day){
  var base = new Date();
  base.setDate(1);
  base.setMonth(base.getMonth() + monthOffset);
  var maxDay = new Date(base.getFullYear(), base.getMonth()+1, 0).getDate();
  var dd = Math.min(Math.max(1, day), maxDay);
  return base.getFullYear() + '-' + pad(base.getMonth()+1) + '-' + pad(dd);
}
function relDay(k){
  var d = new Date();
  return Math.max(1, d.getDate() - k);
}

function placeholderImg(label, c1, c2){
  var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220">'
    + '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
    + '<stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/>'
    + '</linearGradient></defs>'
    + '<rect width="320" height="220" fill="url(#g)"/>'
    + '<text x="160" y="118" font-size="17" fill="#ffffff" text-anchor="middle"'
    + ' font-family="sans-serif" opacity="0.92">' + label + '</text></svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function buildMock(){
  var now = Date.now();
  var T = todayStr();

  var finance = [
    {id:uid(), type:'expense', amount:28.5,  category:'餐饮', date:mkDateInMonth(0, relDay(0)),  note:'午饭 沙县',              createdAt:now-1},
    {id:uid(), type:'expense', amount:6,     category:'交通', date:mkDateInMonth(0, relDay(0)),  note:'地铁来回',               createdAt:now-2},
    {id:uid(), type:'expense', amount:199,   category:'购物', date:mkDateInMonth(0, relDay(1)),  note:'一双跑鞋，打折买的',      createdAt:now-3},
    {id:uid(), type:'expense', amount:1800,  category:'居住', date:mkDateInMonth(0, relDay(2)),  note:'房租',                   createdAt:now-4},
    {id:uid(), type:'income',  amount:12000, category:'工资', date:mkDateInMonth(0, relDay(3)),  note:'本月工资',                createdAt:now-5},
    {id:uid(), type:'expense', amount:68,    category:'娱乐', date:mkDateInMonth(0, relDay(7)),  note:'电影票两张',              createdAt:now-6},
    {id:uid(), type:'expense', amount:320,   category:'医疗', date:mkDateInMonth(0, relDay(9)),  note:'感冒药',                 createdAt:now-7},
    {id:uid(), type:'income',  amount:800,   category:'兼职', date:mkDateInMonth(0, relDay(12)), note:'周末接的活',              createdAt:now-8},
    {id:uid(), type:'expense', amount:500,   category:'人情', date:mkDateInMonth(0, relDay(17)), note:'同事婚礼份子钱',           createdAt:now-9},
    {id:uid(), type:'expense', amount:45.6,  category:'餐饮', date:mkDateInMonth(0, relDay(22)), note:'和朋友吃火锅 AA',         createdAt:now-10},

    {id:uid(), type:'expense', amount:2100,  category:'居住', date:mkDateInMonth(-1, 5),  note:'房租',         createdAt:now-20},
    {id:uid(), type:'income',  amount:11500, category:'工资', date:mkDateInMonth(-1, 3),  note:'上月工资',     createdAt:now-21},
    {id:uid(), type:'expense', amount:430,   category:'餐饮', date:mkDateInMonth(-1, 18), note:'几次聚餐',     createdAt:now-22},
    {id:uid(), type:'expense', amount:1280,  category:'购物', date:mkDateInMonth(-1, 22), note:'换了个键盘',   createdAt:now-23},

    {id:uid(), type:'income',  amount:11800, category:'工资', date:mkDateInMonth(-2, 3),  note:'再上月工资', createdAt:now-30},
    {id:uid(), type:'expense', amount:2100,  category:'居住', date:mkDateInMonth(-2, 5),  note:'房租',       createdAt:now-31},
    {id:uid(), type:'expense', amount:760,   category:'娱乐', date:mkDateInMonth(-2, 14), note:'演出票',     createdAt:now-32},

    /* 三个月前故意留空，用来演示"空列表月份" */
    {id:uid(), type:'expense', amount:1560,  category:'购物', date:mkDateInMonth(-4, 9),  note:'换了显示器', createdAt:now-50},
    {id:uid(), type:'income',  amount:9800,  category:'工资', date:mkDateInMonth(-4, 3),  note:'工资',       createdAt:now-51},

    {id:uid(), type:'expense', amount:2100,  category:'居住', date:mkDateInMonth(-5, 5),  note:'房租',       createdAt:now-60},
    {id:uid(), type:'income',  amount:9600,  category:'工资', date:mkDateInMonth(-5, 3),  note:'工资',       createdAt:now-61},
    {id:uid(), type:'expense', amount:640,   category:'人情', date:mkDateInMonth(-5, 20), note:'朋友生日礼物', createdAt:now-62}
  ];

  var todos = [
    {id:uid(), text:'把工作台的记账模块需求写清楚，并同步给相关同事确认（这条故意写得很长，用来看标题会不会撑破布局）', due:T, priority:3, done:0, createdAt:now-1},
    {id:uid(), text:'整理本周的技术笔记', due:T, priority:2, done:0, createdAt:now-2},
    {id:uid(), text:'回复客户关于接口联调的邮件', due:addDays(T,-3), priority:2, done:0, createdAt:now-3},
    {id:uid(), text:'读《设计心理学》第 3 章', due:'', priority:1, done:0, createdAt:now-4},
    {id:uid(), text:'准备周会要讲的三件事', due:addDays(T,3), priority:3, done:0, createdAt:now-5},
    {id:uid(), text:'买牛奶', due:T, priority:1, done:1, createdAt:now-6}
  ];

  var ideas = [
    {id:uid(), text:'用 CSS 变量做主题，切换成本很低，不用改一堆选择器。', url:'', tags:['前端'], image:null, createdAt:now-1},
    {id:uid(), text:'关于个人工具的一个想法：工具不该要求用户先学习它，而应该让人打开就能用。如果一个工具必须先看教程才会上手，那说明它的交互设计已经失败了。这条先记着，以后做东西的时候回头看看。', url:'', tags:['产品','思考'], image:null, createdAt:now-2},
    {id:uid(), text:'IndexedDB 的 API 文档，备用。', url:'https://developer.mozilla.org/zh-CN/docs/Web/API/IndexedDB_API', tags:['文档','前端'], image:null, createdAt:now-3},
    {id:uid(), text:'周末去的那家咖啡店，靠窗的位置下午三点有很好的光。', url:'', tags:['生活'], image:placeholderImg('示例图片','#7c8f88','#3d5450'), createdAt:now-4},
    {id:uid(), text:'配色参考：低饱和度 + 大量留白，比堆颜色高级。', url:'', tags:['设计'], image:placeholderImg('配色参考','#c49a6c','#8a6a4a'), createdAt:now-5}
  ];

  return { finance: finance, todos: todos, ideas: ideas };
}

/* =========================================================
   应用状态（纯内存，刷新即重置）
   ========================================================= */
var State = {
  tab: 'overview',
  month: fmtMonth(new Date()),
  formType: 'expense',
  todoSort: 'due',
  ideaKeyword: '',
  ideaTag: '',
  pendingImage: null
};

var mock = buildMock();
State.finance = mock.finance;
State.todos = mock.todos;
State.ideas = mock.ideas;

/* =========================================================
   图表（手写 SVG）
   ========================================================= */
function pieSVG(items){
  var total = items.reduce(function(s,i){ return s + i.value; }, 0);
  if(!total) return '';
  var size = 150, cx = size/2, cy = size/2, r = 62;

  if(items.length === 1){
    return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 '+size+' '+size+'">'
      + '<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="'+items[0].color+'"/>'
      + '<text x="'+cx+'" y="'+(cy+4)+'" text-anchor="middle" font-size="11" fill="#fff" font-family="sans-serif">100%</text>'
      + '</svg>';
  }

  var a = -Math.PI/2;
  var paths = items.map(function(it){
    var ang = it.value / total * Math.PI * 2;
    var x1 = cx + r*Math.cos(a), y1 = cy + r*Math.sin(a);
    var a2 = a + ang;
    var x2 = cx + r*Math.cos(a2), y2 = cy + r*Math.sin(a2);
    var large = ang > Math.PI ? 1 : 0;
    var d = 'M'+cx+' '+cy+' L'+x1.toFixed(2)+' '+y1.toFixed(2)
      + ' A'+r+' '+r+' 0 '+large+' 1 '+x2.toFixed(2)+' '+y2.toFixed(2)+' Z';
    a = a2;
    var pct = Math.round(it.value/total*100);
    return '<path d="'+d+'" fill="'+it.color+'" stroke="#ffffff" stroke-width="1.5">'
      + '<title>'+esc(it.label)+' '+pct+'%</title></path>';
  }).join('');

  return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 '+size+' '+size+'">'+paths+'</svg>';
}

function barsSVG(series){
  var W = 620, H = 190, padL = 8, padR = 8, padT = 16, padB = 34;
  var innerW = W - padL - padR, innerH = H - padT - padB;
  var max = 0;
  series.forEach(function(m){ max = Math.max(max, m.income, m.expense); });
  if(max === 0) max = 1;

  var groupW = innerW / series.length;
  var barW = Math.min(20, groupW/2 - 5);

  var out = '<rect x="0" y="'+(padT+innerH)+'" width="'+W+'" height="1" fill="#e4ded5"/>';

  series.forEach(function(m, i){
    var gx = padL + groupW*i;
    var cx = gx + groupW/2;
    var hIn = m.income / max * innerH;
    var hEx = m.expense / max * innerH;

    out += '<rect x="'+(cx-barW-2).toFixed(1)+'" y="'+(padT+innerH-hIn).toFixed(1)+'" width="'+barW+'" height="'+hIn.toFixed(1)+'" rx="3" fill="#3f7a5e" opacity="0.85"><title>'+esc(m.label)+' 收入 '+fmtMoney(m.income)+'</title></rect>';
    out += '<rect x="'+(cx+2).toFixed(1)+'" y="'+(padT+innerH-hEx).toFixed(1)+'" width="'+barW+'" height="'+hEx.toFixed(1)+'" rx="3" fill="#b4543f" opacity="0.85"><title>'+esc(m.label)+' 支出 '+fmtMoney(m.expense)+'</title></rect>';
    out += '<text x="'+cx.toFixed(1)+'" y="'+(H-14)+'" text-anchor="middle" font-size="11" fill="#6f6a63" font-family="sans-serif">'+esc(m.label)+'</text>';
  });

  return '<svg width="100%" height="'+H+'" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="xMidYMid meet">'+out+'</svg>';
}

/* =========================================================
   渲染 · 概览
   ========================================================= */
function metricItem(label, value, to, tone){
  return '<div class="metric-item" data-act="go" data-to="'+to+'">'
    + '<span class="mi-label">'+esc(label)+'</span>'
    + '<span class="mi-value'+(tone ? ' '+tone : '')+'">'+value+'</span>'
    + '</div>';
}

function hbarRows(items, total){
  if(!items.length){
    return '<div class="empty"><div class="ico">○</div><div>这个月还没有支出记录</div>'
      + '<div class="sub">在下面「记一笔」里填个金额试试</div></div>';
  }
  return '<div class="hbar-list">' + items.map(function(it){
    var pct = total > 0 ? it.value / total * 100 : 0;
    return '<div class="hbar-row">'
      + '<span class="hbar-label">'+esc(it.label)+'</span>'
      + '<span class="hbar-track"><span class="hbar-fill" style="width:'
      +   Math.max(pct, 1.5).toFixed(1) + '%;background:'+it.color+'"></span></span>'
      + '<span class="hbar-val">'+fmtMoney(it.value)+'</span>'
      + '</div>';
  }).join('') + '</div>';
}

function weekBarsHTML(){
  var days = [], max = 0;
  for(var i = 6; i >= 0; i--){
    var d = new Date();
    d.setDate(d.getDate() - i);
    var key = fmtDate(d);
    var v = fromCents(sumCents(State.finance.filter(function(r){
      return r.type === 'expense' && r.date === key;
    })));
    if(v > max) max = v;
    days.push({ key:key, label:WEEK[d.getDay()].slice(1), v:v, isToday:(i === 0) });
  }
  var total = days.reduce(function(s,d){ return s + d.v; }, 0);
  if(max === 0){
    return { html:'<div class="empty"><div class="ico">▤</div><div>这 7 天没有支出</div></div>', total:0 };
  }
  var html = '<div class="week-bars">' + days.map(function(d){
    var h = d.v > 0 ? Math.max(d.v / max * 100, 5) : 0;
    return '<div class="wb-col">'
      + '<span class="wb-val">'+(d.v > 0 ? Math.round(d.v) : '')+'</span>'
      + '<span class="wb-track"><span class="wb-bar'+(d.isToday ? ' today' : '')
      +   '" style="height:'+h.toFixed(1)+'%"></span></span>'
      + '<span class="wb-lb'+(d.isToday ? ' today' : '')+'">'+d.label+'</span>'
      + '</div>';
  }).join('') + '</div>';
  return { html:html, total:total };
}

function renderOverview(){
  var T = todayStr();
  var curM = fmtMonth(new Date());

  var open = State.todos.filter(function(t){ return !t.done; });
  var doneList = State.todos.filter(function(t){ return t.done; });
  var todayList = open.filter(function(t){ return t.due && t.due <= T; })
    .sort(function(a,b){
      if(a.due !== b.due) return a.due < b.due ? -1 : 1;
      return b.priority - a.priority;
    });

  var mf = State.finance.filter(function(r){ return r.date.slice(0,7) === curM; });
  var expRows = mf.filter(function(r){ return r.type === 'expense'; });
  var incRows = mf.filter(function(r){ return r.type === 'income'; });
  var exp = fromCents(sumCents(expRows));
  var inc = fromCents(sumCents(incRows));

  /* ---- 顶部指标条 ---- */
  document.getElementById('metric-strip').innerHTML =
      metricItem('待处理待办', todayList.length + ' <em>件</em>', 'todo', 'tone-red')
    + metricItem('本月支出', fmtMoney(exp), 'finance', 'tone-red')
    + metricItem('本月结余', fmtMoney(inc - exp), 'finance', 'tone-green')
    + metricItem('本月记账', mf.length + ' <em>笔</em>', 'finance')
    + metricItem('灵感库存', State.ideas.length + ' <em>条</em>', 'ideas', 'tone-blue')
    + metricItem('已完成', doneList.length + ' <em>件</em>', 'todo');

  /* ---- 今日待办 ---- */
  document.getElementById('ov-todo-num').innerHTML =
    todayList.length + '<small>件要处理</small>';

  var ovT = document.getElementById('ov-todo-list');
  if(!todayList.length){
    ovT.innerHTML = '<div class="ov-item" style="color:#6f6a63">今天没有待办，休息一下</div>';
  } else {
    ovT.innerHTML = todayList.slice(0, 5).map(function(t){
      var color = t.priority === 3 ? '#b4543f' : (t.priority === 2 ? '#b5822f' : '#6f6a63');
      var late = t.due && t.due < T ? '（已逾期）' : '';
      return '<div class="ov-item"><span class="pdot" style="background:'+color+';color:'+color+'"></span>'
        + '<span class="txt">'+esc(t.text)+late+'</span></div>';
    }).join('');
  }

  /* ---- 本月收支 ---- */
  document.getElementById('ov-money').innerHTML =
      '<div><div class="m-label">收入</div><div class="m-val v-income">'+fmtMoney(inc)+'</div></div>'
    + '<div><div class="m-label">支出</div><div class="m-val v-expense">'+fmtMoney(exp)+'</div></div>'
    + '<div><div class="m-label">结余</div><div class="m-val">'+fmtMoney(inc - exp)+'</div></div>';

  var tail = '';
  if(!mf.length){
    tail = '<div class="ov-item" style="color:#6f6a63">这个月还没记账</div>';
  } else {
    var sortedExp = expRows.slice().sort(function(a,b){ return toCents(b.amount) - toCents(a.amount); });
    var top = sortedExp[0];
    tail = '<div class="ov-item"><span class="pdot" style="background:#b4543f"></span>'
         + '<span class="txt">共 '+mf.length+' 笔，日均支出 '
         + fmtMoney(exp / Math.max(1, new Date().getDate())) + '</span></div>'
      + (top
        ? '<div class="ov-item"><span class="pdot" style="background:#b5822f;color:#b5822f"></span>'
          + '<span class="txt">最大一笔 '+fmtMoney(top.amount)+' · '+esc(top.category)+'</span></div>'
        : '');
  }
  document.getElementById('ov-finance-tail').innerHTML = tail;

  /* ---- 最近灵感 ---- */
  var sortedIdea = State.ideas.slice().sort(function(a,b){ return b.createdAt - a.createdAt; });
  document.getElementById('ov-idea-num').innerHTML = State.ideas.length + '<small>条记录</small>';

  var ovI = document.getElementById('ov-idea-list');
  if(!sortedIdea.length){
    ovI.innerHTML = '<div class="ov-item" style="color:#6f6a63">还没有存过灵感</div>';
  } else {
    ovI.innerHTML = sortedIdea.slice(0, 4).map(function(it){
      var txt = it.text.length > 34 ? it.text.slice(0, 34) + '…' : it.text;
      return '<div class="ov-item"><span class="pdot" style="background:#6f6a63"></span>'
        + '<span class="txt">'+esc(txt)+'</span></div>';
    }).join('');
  }

  var withImg = sortedIdea.filter(function(it){ return it.image; }).slice(0, 4);
  document.getElementById('ov-idea-thumbs').innerHTML = withImg.length
    ? withImg.map(function(it){ return '<img class="thumb" src="'+it.image+'" alt="">'; }).join('')
    : '<div class="thumb-empty"></div>';

  /* ---- 本月支出构成 ---- */
  var byCat = {};
  expRows.forEach(function(r){ byCat[r.category] = (byCat[r.category] || 0) + toCents(r.amount); });
  var catItems = Object.keys(byCat).map(function(k){
    return { label:k, value:fromCents(byCat[k]) };
  }).sort(function(a,b){ return b.value - a.value; }).slice(0, 6);
  catItems.forEach(function(it,i){ it.color = PIE_COLORS[i % PIE_COLORS.length]; });

  document.getElementById('ov-cat-bars').innerHTML = hbarRows(catItems, exp);
  document.getElementById('ov-cat-total').textContent = '合计 ' + fmtMoney(exp);

  /* ---- 最近 7 天支出 ---- */
  var wk = weekBarsHTML();
  document.getElementById('ov-week').innerHTML = wk.html;
  document.getElementById('ov-week-total').textContent = '合计 ' + fmtMoney(wk.total);

  updateNavCounts();
}

/* =========================================================
   渲染 · 收支
   ========================================================= */
function monthLabel(key){
  var p = key.split('-');
  return p[0] + '年' + Number(p[1]) + '月';
}

function pieBlock(items, emptyText){
  var total = items.reduce(function(s,i){ return s + i.value; }, 0);
  if(!total){
    return '<div class="empty"><div class="ico">○</div><div>'+esc(emptyText)+'</div></div>';
  }
  var legend = items.map(function(it){
    var pct = Math.round(it.value / total * 100);
    return '<div class="lg-row">'
      + '<span class="lg-dot" style="background:'+it.color+';color:'+it.color+'"></span>'
      + '<span class="lg-lb">'+esc(it.label)+' <em>'+it.count+' 笔</em></span>'
      + '<span class="lg-pct">'+fmtMoney(it.value)+' · '+pct+'%</span>'
      + '</div>';
  }).join('');
  return '<div class="pie-flex">'
    + '<div class="pie-svg">'+pieSVG(items)+'</div>'
    + '<div class="legend">'+legend+'</div>'
    + '</div>';
}

function finRow(r){
  var isExp = r.type === 'expense';
  return '<div class="row">'
    + '<span class="cat-chip">'+esc(r.category)+'</span>'
    + '<div class="r-main"><div class="r-title">'+esc(r.note || r.category)+'</div></div>'
    + '<div class="r-amt '+(isExp ? 'v-expense' : 'v-income')+'">'
    +   (isExp ? '−' : '+') + fmtMoney(r.amount) + '</div>'
    + '<div class="r-actions"><button class="btn btn-ghost btn-sm" '
    +   'data-act="del-finance" data-id="'+r.id+'">删除</button></div>'
    + '</div>';
}

function renderFinance(){
  document.getElementById('month-label').textContent = monthLabel(State.month);

  var mf = State.finance.filter(function(r){ return r.date.slice(0,7) === State.month; });
  var expRows = mf.filter(function(r){ return r.type === 'expense'; });
  var incRows = mf.filter(function(r){ return r.type === 'income'; });
  var inc = fromCents(sumCents(incRows));
  var exp = fromCents(sumCents(expRows));

  document.getElementById('sum-row').innerHTML =
      '<div class="sum-box"><div class="l">收入</div><div class="v v-income">'+fmtMoney(inc)+'</div></div>'
    + '<div class="sum-box"><div class="l">支出</div><div class="v v-expense">'+fmtMoney(exp)+'</div></div>'
    + '<div class="sum-box"><div class="l">结余</div><div class="v">'+fmtMoney(inc - exp)+'</div></div>'
    + '<div class="sum-box"><div class="l">笔数</div><div class="v">'+mf.length+'</div></div>';

  /* 饼图 + 明细 */
  ['expense','income'].forEach(function(type){
    var rows = type === 'expense' ? expRows : incRows;
    var agg = {};
    rows.forEach(function(r){
      if(!agg[r.category]) agg[r.category] = { cents:0, count:0 };
      agg[r.category].cents += toCents(r.amount);
      agg[r.category].count += 1;
    });
    var items = Object.keys(agg).map(function(k){
      return { label:k, value:fromCents(agg[k].cents), count:agg[k].count };
    }).sort(function(a,b){ return b.value - a.value; });
    items.forEach(function(it,i){ it.color = PIE_COLORS[i % PIE_COLORS.length]; });

    document.getElementById('pie-' + type).innerHTML =
      pieBlock(items, type === 'expense' ? '这个月还没有支出记录' : '这个月还没有收入记录');
  });
  document.getElementById('exp-total').textContent = expRows.length + ' 笔 · ' + fmtMoney(exp);
  document.getElementById('inc-total').textContent = incRows.length + ' 笔 · ' + fmtMoney(inc);

  /* 6 个月柱状图 */
  var series = [];
  for(var i = 5; i >= 0; i--){
    var d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    var key = fmtMonth(d);
    var rows = State.finance.filter(function(r){ return r.date.slice(0,7) === key; });
    series.push({
      label: (d.getMonth() + 1) + '月',
      income:  fromCents(sumCents(rows.filter(function(r){ return r.type === 'income'; }))),
      expense: fromCents(sumCents(rows.filter(function(r){ return r.type === 'expense'; })))
    });
  }
  document.getElementById('bars-wrap').innerHTML =
      '<div class="bar-legend">'
    + '<span><i style="background:#3f7a5e"></i>收入</span>'
    + '<span><i style="background:#b4543f"></i>支出</span>'
    + '<span class="bl-extra">单位：元</span>'
    + '</div>' + barsSVG(series);

  /* 流水：按日期分组 */
  var sortedF = mf.slice().sort(function(a,b){
    if(a.date !== b.date) return a.date < b.date ? 1 : -1;
    return b.createdAt - a.createdAt;
  });

  var listEl = document.getElementById('finance-list');
  if(!sortedF.length){
    listEl.innerHTML = '<div class="empty"><div class="ico">▤</div>'
      + '<div>这个月还没有记账</div>'
      + '<div class="sub">在上面「记一笔」里填个金额试试</div></div>';
    return;
  }

  var groups = {};
  sortedF.forEach(function(r){ (groups[r.date] = groups[r.date] || []).push(r); });

  listEl.innerHTML = Object.keys(groups).sort().reverse().map(function(day){
    var rows = groups[day];
    var dExp = fromCents(sumCents(rows.filter(function(r){ return r.type === 'expense'; })));
    var dInc = fromCents(sumCents(rows.filter(function(r){ return r.type === 'income'; })));
    var parts = [];
    if(dExp > 0) parts.push('支出 ' + fmtMoney(dExp));
    if(dInc > 0) parts.push('收入 ' + fmtMoney(dInc));
    return '<div class="day-head">'
      + '<span class="dh-date">'+formatCN(day)+'</span>'
      + '<span class="dh-sum">'+parts.join(' · ')+'</span>'
      + '</div>'
      + '<div class="list">' + rows.map(finRow).join('') + '</div>';
  }).join('');
}

/* =========================================================
   渲染 · 待办
   ========================================================= */
function statItem(label, value, tone){
  return '<div class="stat-item">'
    + '<span class="si-label">'+esc(label)+'</span>'
    + '<span class="si-value'+(tone ? ' '+tone : '')+'">'+value+'</span>'
    + '</div>';
}

function todoRowHTML(t, T){
  var overdue = !t.done && t.due && t.due < T;
  var dueTxt = t.due ? formatCN(t.due) : '没定日期';
  var prioCls = 'prio-' + t.priority;
  var prioTxt = t.priority === 3 ? '高' : (t.priority === 2 ? '中' : '低');

  return '<div class="row todo-row'+(overdue ? ' overdue' : '')+(t.done ? ' done' : '')+'">'
    + '<button class="chk'+(t.done ? ' on' : '')+'" data-act="toggle-todo" data-id="'+t.id+'" aria-label="完成">'
    +   (t.done ? '<svg width="11" height="11" viewBox="0 0 12 12">'
        + '<path d="M2 6.2 L4.8 9 L10 3.4" fill="none" stroke="currentColor" '
        + 'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '')
    + '</button>'
    + '<div class="r-main">'
    +   '<div class="r-title">'+esc(t.text)+'</div>'
    +   '<div class="r-sub">'
    +     '<span class="prio '+prioCls+'">'+prioTxt+'</span>'
    +     '<span class="due-txt">'+esc(dueTxt)+(overdue ? ' · 已逾期' : '')+'</span>'
    +   '</div>'
    + '</div>'
    + '<div class="r-actions"><button class="btn btn-ghost btn-sm" '
    +   'data-act="del-todo" data-id="'+t.id+'">删除</button></div>'
    + '</div>';
}

function renderTodos(){
  var T = todayStr();
  var open = State.todos.filter(function(t){ return !t.done; });
  var done = State.todos.filter(function(t){ return t.done; });
  var overdue = open.filter(function(t){ return t.due && t.due < T; });
  var todayDue = open.filter(function(t){ return t.due === T; });

  document.getElementById('todo-stats').innerHTML =
      statItem('未完成', open.length, 'tone-dark')
    + statItem('今天到期', todayDue.length, 'tone-accent')
    + statItem('已逾期', overdue.length, 'tone-red')
    + statItem('已完成', done.length, 'tone-green');

  var groups = [];

  if(State.todoSort === 'priority'){
    open.sort(function(a,b){
      if(b.priority !== a.priority) return b.priority - a.priority;
      if(!a.due && !b.due) return 0;
      if(!a.due) return 1;
      if(!b.due) return -1;
      return a.due < b.due ? -1 : 1;
    });
    groups.push({ title:'未完成（按优先级）', items:open });
  } else {
    var gOverdue = [], gToday = [], gWeek = [], gLater = [], gNone = [];
    open.forEach(function(t){
      if(!t.due) gNone.push(t);
      else if(t.due < T) gOverdue.push(t);
      else if(t.due === T) gToday.push(t);
      else if(t.due <= addDays(T, 7)) gWeek.push(t);
      else gLater.push(t);
    });
    function byDue(a,b){
      if(a.due !== b.due) return a.due < b.due ? -1 : 1;
      return b.priority - a.priority;
    }
    gOverdue.sort(byDue); gToday.sort(byDue); gWeek.sort(byDue); gLater.sort(byDue);
    gNone.sort(function(a,b){ return b.priority - a.priority; });

    groups.push({ title:'已逾期', items:gOverdue, tone:'red' });
    groups.push({ title:'今天', items:gToday });
    groups.push({ title:'本周内', items:gWeek });
    groups.push({ title:'以后', items:gLater });
    groups.push({ title:'没定日期', items:gNone });
  }

  done.sort(function(a,b){ return (b.doneAt || 0) - (a.doneAt || 0); });
  groups.push({ title:'已完成', items:done, muted:true });

  var html = '';
  groups.forEach(function(g){
    if(!g.items.length) return;
    html += '<div class="todo-group-title'+(g.tone === 'red' ? ' red' : '')+(g.muted ? ' muted' : '')+'">'
      + esc(g.title) + '<span class="cnt">'+g.items.length+'</span></div>'
      + '<div class="list">' + g.items.map(function(t){ return todoRowHTML(t, T); }).join('') + '</div>';
  });

  if(!html){
    html = '<div class="empty"><div class="ico">✓</div><div>还没有任何待办</div>'
      + '<div class="sub">在上面输入框写一件试试</div></div>';
  } else if(!open.length && done.length){
    html = '<div class="empty"><div class="ico">✓</div><div>未完成的事都做完了</div></div>' + html;
  }

  document.getElementById('todo-groups').innerHTML = html;

  updateNavCounts();
}

/* =========================================================
   渲染 · 灵感
   ========================================================= */
function ideaDate(ts){
  var d = new Date(ts);
  return (d.getMonth() + 1) + '月' + d.getDate() + '日';
}

function renderIdeas(){
  /* 标签栏 */
  var tagCount = {};
  State.ideas.forEach(function(it){
    (it.tags || []).forEach(function(tg){ tagCount[tg] = (tagCount[tg] || 0) + 1; });
  });
  var allTags = Object.keys(tagCount).sort();

  document.getElementById('tag-bar').innerHTML =
      '<span class="lb">标签</span>'
    + '<button class="tag'+(State.ideaTag === '' ? ' active' : '')+'" '
    +   'data-act="pick-tag" data-tag="">全部 <em>'+State.ideas.length+'</em></button>'
    + allTags.map(function(tg){
        return '<button class="tag'+(State.ideaTag === tg ? ' active' : '')+'" '
          + 'data-act="pick-tag" data-tag="'+esc(tg)+'">'+esc(tg)
          + ' <em>'+tagCount[tg]+'</em></button>';
      }).join('');

  /* 过滤 */
  var kw = State.ideaKeyword.trim().toLowerCase();
  var list = State.ideas.filter(function(it){
    if(State.ideaTag && (it.tags || []).indexOf(State.ideaTag) < 0) return false;
    if(!kw) return true;
    var hay = (it.text + ' ' + (it.url || '') + ' ' + (it.tags || []).join(' ')).toLowerCase();
    return hay.indexOf(kw) >= 0;
  }).sort(function(a,b){ return b.createdAt - a.createdAt; });

  var el = document.getElementById('idea-list');
  if(!list.length){
    var isFiltering = kw || State.ideaTag;
    el.innerHTML = '<div class="empty"><div class="ico">✦</div>'
      + '<div>'+(isFiltering ? '没有匹配的灵感' : '还没有存过灵感')+'</div>'
      + '<div class="sub">'+(isFiltering ? '换个关键词，或点「全部」看所有标签' : '在上面写点东西，顺手打个标签')+'</div>'
      + '</div>';
    return;
  }

  el.innerHTML = list.map(function(it){
    var img = it.image ? '<div class="it-cover"><img src="'+it.image+'" alt="灵感配图"></div>' : '';
    var link = it.url
      ? '<a class="idea-link" href="'+esc(it.url)+'" target="_blank" rel="noopener noreferrer">'
        + esc(it.url) + '</a>'
      : '';
    var tags = (it.tags && it.tags.length)
      ? '<div class="tags">' + it.tags.map(function(tg){
          return '<button class="tag" data-act="pick-tag" data-tag="'+esc(tg)+'">#'+esc(tg)+'</button>';
        }).join('') + '</div>'
      : '';

    return '<div class="idea-tile'+(it.image ? ' has-img' : '')+'">'
      + img
      + '<div class="it-body">'
      +   '<div class="idea-text">'+esc(it.text)+'</div>'
      +   link
      +   tags
      + '</div>'
      + '<div class="it-foot">'
      +   '<span class="it-date">'+ideaDate(it.createdAt)+'</span>'
      +   '<button class="btn btn-ghost btn-sm" data-act="del-idea" data-id="'+it.id+'">删除</button>'
      + '</div>'
      + '</div>';
  }).join('');

  updateNavCounts();
}

/* =========================================================
   标签切换
   ========================================================= */
var TABS = ['overview','finance','todo','ideas'];

var TAB_META = {
  overview: { title:'概览', desc:'今天要做什么、钱花到哪、最近存了什么，一屏看完。' },
  finance:  { title:'收支', desc:'按月看流水、分类占比和最近半年的趋势。' },
  todo:     { title:'待办', desc:'按截止日期和优先级排出先后，逾期的会标出来。' },
  ideas:    { title:'灵感', desc:'随手存下想法、链接和截图，用标签和搜索找回来。' }
};

function updateNavCounts(){
  var open = State.todos.filter(function(t){ return !t.done; });
  var T = todayStr();
  var overdue = open.filter(function(t){ return t.due && t.due < T; });

  var tb = document.getElementById('nb-todo');
  if(tb){
    tb.textContent = open.length;
    tb.hidden = !open.length;
    tb.classList.toggle('warn', overdue.length > 0);
    tb.title = overdue.length ? ('其中 ' + overdue.length + ' 件已逾期') : '';
  }
  var ib = document.getElementById('nb-ideas');
  if(ib){
    ib.textContent = State.ideas.length;
    ib.hidden = !State.ideas.length;
  }
}

function showTab(name, skipHash){
  if(TABS.indexOf(name) < 0) name = 'overview';
  State.tab = name;

  TABS.forEach(function(t){
    document.getElementById('panel-' + t).hidden = (t !== name);
  });
  Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function(b){
    b.classList.toggle('on', b.dataset.tab === name);
  });

  var meta = TAB_META[name];
  var tEl = document.getElementById('page-title');
  var dEl = document.getElementById('page-desc');
  if(tEl) tEl.textContent = meta.title;
  if(dEl) dEl.textContent = meta.desc;

  if(name === 'overview') renderOverview();
  if(name === 'finance')  renderFinance();
  if(name === 'todo')     renderTodos();
  if(name === 'ideas')    renderIdeas();

  updateNavCounts();

  var mainEl = document.getElementById('main');
  if(mainEl) mainEl.scrollTop = 0;

  if(!skipHash) location.hash = '#/' + name;
}

function renderAll(){
  renderOverview();
  renderFinance();
  renderTodos();
  renderIdeas();
}

/* =========================================================
   分类下拉
   ========================================================= */
function fillCategories(type){
  var sel = document.getElementById('f-category');
  sel.innerHTML = CATEGORIES[type].map(function(c){
    return '<option value="'+c+'">'+c+'</option>';
  }).join('');
}

/* =========================================================
   事件
   ========================================================= */
document.addEventListener('click', function(e){
  var tabBtn = e.target.closest('#tabs button');
  if(tabBtn){ showTab(tabBtn.dataset.tab); return; }

  var el = e.target.closest('[data-act]');
  if(!el) return;
  var act = el.dataset.act;

  /* 概览卡片跳转 */
  if(act === 'go'){ showTab(el.dataset.to); return; }

  /* 月份切换 */
  if(act === 'month'){
    var d = parseInt(el.dataset.d, 10);
    var p = State.month.split('-');
    var dt = new Date(+p[0], +p[1]-1 + d, 1);
    State.month = fmtMonth(dt);
    renderFinance();
    return;
  }

  /* 记一笔 */
  if(act === 'add-finance'){
    var amountEl = document.getElementById('f-amount');
    var errEl = document.getElementById('f-err');
    var raw = amountEl.value.trim();
    var val = Number(raw);

    if(!raw){ errEl.textContent = '请填一个金额'; errEl.classList.add('on'); amountEl.focus(); return; }
    if(isNaN(val)){ errEl.textContent = '金额要填数字'; errEl.classList.add('on'); amountEl.focus(); return; }
    if(val <= 0){ errEl.textContent = '金额要大于 0（0 和负数记不了账）'; errEl.classList.add('on'); amountEl.focus(); return; }

    errEl.classList.remove('on');

    var dateVal = document.getElementById('f-date').value || todayStr();
    State.finance.push({
      id: uid(),
      type: State.formType,
      amount: Math.round(val * 100) / 100,
      category: document.getElementById('f-category').value,
      date: dateVal,
      note: document.getElementById('f-note').value.trim(),
      createdAt: Date.now()
    });

    /* 记完自动跳到这一笔所在的月份 */
    State.month = dateVal.slice(0,7);

    amountEl.value = '';
    document.getElementById('f-note').value = '';
    renderFinance();
    renderOverview();
    toast('记好了：' + (State.formType === 'expense' ? '支出 ' : '收入 ') + fmtMoney(Math.round(val*100)/100));
    return;
  }

  /* 删除收支 */
  if(act === 'del-finance'){
    var fid = el.dataset.id;
    if(confirm('确定删除这笔记录？删了找不回来。')){
      State.finance = State.finance.filter(function(r){ return r.id !== fid; });
      renderFinance();
      renderOverview();
      toast('已删除');
    }
    return;
  }

  /* 加待办 */
  if(act === 'add-todo'){
    var tEl = document.getElementById('t-text');
    var tErr = document.getElementById('t-err');
    var txt = tEl.value.trim();
    if(!txt){ tErr.textContent = '先写一件要做的事'; tErr.classList.add('on'); tEl.focus(); return; }
    tErr.classList.remove('on');

    State.todos.push({
      id: uid(),
      text: txt,
      due: document.getElementById('t-due').value || '',
      priority: parseInt(document.getElementById('t-prio').value, 10),
      done: 0,
      createdAt: Date.now()
    });

    tEl.value = '';
    document.getElementById('t-due').value = '';
    renderTodos();
    renderOverview();
    toast('已加到清单');
    return;
  }

  /* 勾选 / 取消 */
  if(act === 'toggle-todo'){
    var tid = el.dataset.id;
    State.todos.forEach(function(t){
      if(t.id === tid){ t.done = t.done ? 0 : 1; t.doneAt = t.done ? Date.now() : null; }
    });
    renderTodos();
    renderOverview();
    return;
  }

  /* 删除待办 */
  if(act === 'del-todo'){
    var did = el.dataset.id;
    if(confirm('确定删除这件事？')){
      State.todos = State.todos.filter(function(t){ return t.id !== did; });
      renderTodos();
      renderOverview();
      toast('已删除');
    }
    return;
  }

  /* 选图片 */
  if(act === 'pick-img'){
    document.getElementById('i-file').click();
    return;
  }

  /* 存灵感 */
  if(act === 'add-idea'){
    var iText = document.getElementById('i-text');
    var iErr = document.getElementById('i-err');
    var text = iText.value.trim();
    var url = document.getElementById('i-url').value.trim();

    if(!text && !State.pendingImage){
      iErr.textContent = '写点什么，或者先选一张图片';
      iErr.classList.add('on');
      iText.focus();
      return;
    }
    if(url && !/^https?:\/\//i.test(url)){
      iErr.textContent = '链接要以 http:// 或 https:// 开头，否则点不开';
      iErr.classList.add('on');
      return;
    }
    iErr.classList.remove('on');

    var tags = document.getElementById('i-tags').value.split(/[,，]/)
      .map(function(s){ return s.trim(); })
      .filter(function(s){ return s; });

    State.ideas.push({
      id: uid(),
      text: text,
      url: url,
      tags: tags,
      image: State.pendingImage,
      createdAt: Date.now()
    });

    iText.value = '';
    document.getElementById('i-url').value = '';
    document.getElementById('i-tags').value = '';
    State.pendingImage = null;
    document.getElementById('i-preview').innerHTML = '';

    renderIdeas();
    renderOverview();
    toast('已存下');
    return;
  }

  /* 点标签筛选 */
  if(act === 'pick-tag'){
    State.ideaTag = el.dataset.tag || '';
    renderIdeas();
    return;
  }

  /* 删除灵感 */
  if(act === 'del-idea'){
    var iid = el.dataset.id;
    if(confirm('确定删除这条灵感？')){
      State.ideas = State.ideas.filter(function(it){ return it.id !== iid; });
      renderIdeas();
      renderOverview();
      toast('已删除');
    }
    return;
  }

  /* 备份（原型未实现） */
  if(act === 'export'){ toast('原型阶段：导出备份还没接真实逻辑'); return; }
  if(act === 'import'){ toast('原型阶段：导入备份还没接真实逻辑'); return; }
});

/* 类型切换 */
document.getElementById('seg-type').addEventListener('click', function(e){
  var b = e.target.closest('button');
  if(!b) return;
  State.formType = b.dataset.v;
  Array.prototype.forEach.call(this.querySelectorAll('button'), function(x){
    x.classList.toggle('on', x === b);
  });
  fillCategories(State.formType);
});

/* 排序切换 */
document.getElementById('seg-sort').addEventListener('click', function(e){
  var b = e.target.closest('button');
  if(!b) return;
  State.todoSort = b.dataset.v;
  Array.prototype.forEach.call(this.querySelectorAll('button'), function(x){
    x.classList.toggle('on', x === b);
  });
  renderTodos();
});

/* 待办回车提交 */
document.getElementById('t-text').addEventListener('keydown', function(e){
  if(e.key === 'Enter'){ e.preventDefault(); document.querySelector('[data-act="add-todo"]').click(); }
});

/* 搜索（防抖） */
var searchTimer = null;
document.getElementById('i-search').addEventListener('input', function(){
  var v = this.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(function(){
    State.ideaKeyword = v;
    renderIdeas();
  }, 220);
});

/* 选图 → 压缩 */
document.getElementById('i-file').addEventListener('change', function(){
  var f = this.files && this.files[0];
  if(f) handleImage(f);
  this.value = '';
});

/* 粘贴图片 */
document.getElementById('i-text').addEventListener('paste', function(e){
  var items = (e.clipboardData && e.clipboardData.items) || [];
  for(var i = 0; i < items.length; i++){
    if(items[i].kind === 'file' && items[i].type.indexOf('image/') === 0){
      var f = items[i].getAsFile();
      if(f){ e.preventDefault(); handleImage(f); return; }
    }
  }
});

function handleImage(file){
  if(!/^image\//.test(file.type)){ toast('这不是图片文件'); return; }
  if(file.size > 10 * 1024 * 1024){ toast('图片太大了，换一张小一点的'); return; }

  var src = URL.createObjectURL(file);
  var img = new Image();
  img.onload = function(){
    var maxEdge = 1200;
    var scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    var w = Math.round(img.naturalWidth * scale);
    var h = Math.round(img.naturalHeight * scale);

    var canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    var dataURL = canvas.toDataURL('image/jpeg', 0.82);

    State.pendingImage = dataURL;
    var kb = Math.round(dataURL.length * 0.75 / 1024);
    document.getElementById('i-preview').innerHTML =
      '<div style="display:flex;align-items:center;gap:12px">'
      + '<img src="'+dataURL+'" style="width:120px;height:88px;object-fit:cover;border-radius:8px;border:1px solid #e4ded5" alt="预览">'
      + '<div style="font-size:12.5px;color:#6f6a63">已压缩，约 '+kb+' KB<br>'
      + '<button class="btn btn-sm btn-ghost" data-act="drop-img" style="margin-top:4px;padding-left:0">移除这张图</button></div>'
      + '</div>';

    URL.revokeObjectURL(src);
    canvas.width = 0; canvas.height = 0;
  };
  img.onerror = function(){
    toast('这张图读不出来，换一张试试');
    URL.revokeObjectURL(src);
  };
  img.src = src;
}

/* 移除待存图片 */
document.addEventListener('click', function(e){
  var b = e.target.closest('[data-act="drop-img"]');
  if(!b) return;
  State.pendingImage = null;
  document.getElementById('i-preview').innerHTML = '';
});

/* hash 路由 */
window.addEventListener('hashchange', function(){
  var name = (location.hash || '').replace('#/', '');
  if(name !== State.tab) showTab(name, true);
});

/* =========================================================
   原型说明文本
   ========================================================= */
document.getElementById('proto-note-body').innerHTML =
    '<div><span class="ok">已真实处理</span>：标签切换与地址栏记忆、记一笔后流水与汇总与图表同步更新、待办新增/勾选/删除/排序、'
  + '灵感的搜索与标签筛选与新增删除、金额按「分」累加（不会出现 0.30000000000000004）、金额 0 或负数被拦截、'
  + '链接只接受 http/https、图片真的会压缩（长边 1200px、转 JPEG）。</div>'
  + '<div style="margin-top:8px"><span class="mock">模拟数据</span>：所有收支、待办、灵感记录都是打开页面时随机生成的示例，'
  + '刷新后回到初始状态；顶部的「上次备份：3 天前」是写死的。</div>'
  + '<div style="margin-top:8px"><span class="mock">尚未实现</span>：数据持久化（刷新即丢）、导出/导入备份、编辑已有记录、'
  + '灵感图片的粘贴在部分浏览器下可能不触发。</div>'
  + '<div style="margin-top:8px">想回到干净状态：直接按 <code>F5</code> 刷新即可。</div>';

/* =========================================================
   启动
   ========================================================= */
(function init(){
  fillCategories('expense');
  document.getElementById('f-date').value = todayStr();

  var initial = (location.hash || '').replace('#/', '');
  showTab(TABS.indexOf(initial) >= 0 ? initial : 'overview', true);
})();
