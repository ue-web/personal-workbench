/* =========================================================
   数据层：IndexedDB 封装
   对外只暴露 Promise 接口，不依赖 DOM，不依赖其他模块（设计 §7.1）
   ========================================================= */

var Store = (function () {
  'use strict';

  var DB_NAME = 'workbench';
  var DB_VERSION = 1;
  var SCHEMA_VERSION = 1;

  var db = null;
  var opening = null;

  /* ---------- 错误约定（设计 §7.2） ---------- */
  function makeError(code, message, detail) {
    return { code: code, message: message || '', detail: detail || '' };
  }

  function mapError(e) {
    if (!e) return makeError('UNKNOWN', '未知错误');
    var name = e.name || '';
    var code = e.code;

    if (name === 'QuotaExceededError' || code === 22) return makeError('QUOTA_EXCEEDED', e.message);
    if (name === 'DataCloneError' || name === 'DataError' || code === 25) {
      return makeError('SCHEMA_INVALID', e.message);
    }
    if (name === 'VersionError') return makeError('VERSION_TOO_NEW', e.message);
    if (name === 'AbortError') return makeError('UNKNOWN', e.message || '事务被中止');
    return makeError('UNKNOWN', e.message || String(e));
  }

  /* ---------- 打开数据库 ---------- */
  function open() {
    if (db) return Promise.resolve(db);
    if (opening) return opening;

    opening = new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(makeError('DB_UNAVAILABLE', '当前浏览器不支持本地存储'));
        return;
      }

      var req;
      try {
        req = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (e) {
        reject(makeError('DB_UNAVAILABLE', e.message));
        return;
      }

      req.onupgradeneeded = function (ev) {
        var d = ev.target.result;
        var old = ev.oldVersion;

        if (old < 1) {
          var finance = d.createObjectStore('finance', { keyPath: 'id' });
          finance.createIndex('date', 'date', { unique: false });

          var todos = d.createObjectStore('todos', { keyPath: 'id' });
          todos.createIndex('done', 'done', { unique: false });
          todos.createIndex('due', 'due', { unique: false });

          var ideas = d.createObjectStore('ideas', { keyPath: 'id' });
          ideas.createIndex('createdAt', 'createdAt', { unique: false });

          d.createObjectStore('meta', { keyPath: 'key' });
        }
        /* 将来：if (old < 2) { ... 只做加法 ... } */
      };

      req.onsuccess = function () {
        db = req.result;
        db.onversionchange = function () { db.close(); db = null; };
        resolve(db);
      };

      req.onerror = function () { reject(mapError(req.error)); };

      req.onblocked = function () {
        reject(makeError('DB_UNAVAILABLE', '数据库被其他标签页占用，请关掉其他页面后重试'));
      };
    });

    return opening;
  }

  /* ---------- 单请求 → Promise ---------- */
  function requestPromise(request) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(mapError(request.error)); };
    });
  }

  /* ---------- 读写 ---------- */
  function all(storeName) {
    return open().then(function (d) {
      return requestPromise(d.transaction(storeName, 'readonly').objectStore(storeName).getAll());
    }).then(function (rows) {
      return rows || [];
    });
  }

  function get(storeName, id) {
    return open().then(function (d) {
      return requestPromise(d.transaction(storeName, 'readonly').objectStore(storeName).get(id));
    });
  }

  function put(storeName, record) {
    var copy = {};
    Object.keys(record).forEach(function (k) { copy[k] = record[k]; });
    copy.updatedAt = Date.now();
    if (!copy.createdAt) copy.createdAt = copy.updatedAt;

    return open().then(function (d) {
      return new Promise(function (resolve, reject) {
        var tx;
        try {
          tx = d.transaction(storeName, 'readwrite');
        } catch (e) {
          reject(mapError(e));
          return;
        }
        tx.oncomplete = function () { resolve(copy); };
        tx.onerror = function () { reject(mapError(tx.error)); };
        tx.onabort = function () { reject(mapError(tx.error)); };

        try {
          tx.objectStore(storeName).put(copy);
        } catch (e) {
          try { tx.abort(); } catch (ignore) {}
          reject(mapError(e));
        }
      });
    });
  }

  function remove(storeName, id) {
    return removeMany(storeName, [id]);
  }

  function removeMany(storeName, ids) {
    var list = ids || [];

    return open().then(function (d) {
      return new Promise(function (resolve, reject) {
        var tx;
        try {
          tx = d.transaction(storeName, 'readwrite');
        } catch (e) {
          reject(mapError(e));
          return;
        }

        tx.oncomplete = function () { resolve(list.length); };
        tx.onerror = function () { reject(mapError(tx.error)); };
        tx.onabort = function () { reject(mapError(tx.error)); };

        try {
          var os = tx.objectStore(storeName);
          list.forEach(function (id) { os.delete(id); });
        } catch (e) {
          try { tx.abort(); } catch (ignore) {}
          reject(mapError(e));
        }
      });
    });
  }

  function clear(storeName) {
    return open().then(function (d) {
      return new Promise(function (resolve, reject) {
        var tx;
        try {
          tx = d.transaction(storeName, 'readwrite');
        } catch (e) {
          reject(mapError(e));
          return;
        }

        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(mapError(tx.error)); };
        tx.onabort = function () { reject(mapError(tx.error)); };

        try {
          tx.objectStore(storeName).clear();
        } catch (e) {
          try { tx.abort(); } catch (ignore) {}
          reject(mapError(e));
        }
      });
    });
  }

  /* ---------- meta ---------- */
  function getMeta(key, dflt) {
    return get('meta', key).then(function (row) {
      return row && row.value !== undefined ? row.value : dflt;
    });
  }

  function setMeta(key, value) {
    return put('meta', { key: key, value: value });
  }

  /* ========== 导出 / 导入（设计 §5.6、§6.6） ========== */
  var BUNDLE_APP = 'workbench';
  var DATA_STORES = ['finance', 'todos', 'ideas'];

  /* Blob → dataURL（导出用） */
  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result)); };
      reader.onerror = function () { reject(mapError(reader.error)); };
      reader.readAsDataURL(blob);
    });
  }

  /* dataURL → Blob（导入用）；手写解码，不依赖 fetch(data:) */
  function dataUrlToBlob(dataUrl) {
    var m = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/.exec(String(dataUrl || ''));
    if (!m) return null;
    try {
      var bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: m[1] || 'application/octet-stream' });
    } catch (e) {
      return null;
    }
  }

  /* ---------- 记录规范化：补默认值、丢未知字段，判不合法返回 null ---------- */
  function num(v, dflt) {
    var n = Number(v);
    return isFinite(n) ? n : dflt;
  }
  function str(v, max) {
    var s = (v == null ? '' : String(v)).trim();
    return (max && s.length > max) ? s.slice(0, max) : s;
  }
  function isDateStr(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var p = s.split('-');
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return !isNaN(d.getTime())
      && d.getFullYear() === Number(p[0])
      && d.getMonth() + 1 === Number(p[1])
      && d.getDate() === Number(p[2]);
  }
  function stamp(v, dflt) {
    var n = num(v, 0);
    return n > 0 ? n : dflt;
  }

  function normFinance(v, now) {
    if (!v || typeof v !== 'object') return null;
    var id = str(v.id, 80);
    if (!id) return null;
    var type = (v.type === 'income') ? 'income' : (v.type === 'expense' ? 'expense' : '');
    if (!type) return null;
    var amount = Math.round(num(v.amount, 0) * 100) / 100;
    if (!(amount > 0)) return null;
    var date = str(v.date, 10);
    if (!isDateStr(date)) return null;
    var created = stamp(v.createdAt, now);
    return {
      id: id,
      type: type,
      amount: amount,
      category: str(v.category, 20) || '其他',
      date: date,
      note: str(v.note, 200),
      createdAt: created,
      updatedAt: stamp(v.updatedAt, created)
    };
  }

  function normTodo(v, now) {
    if (!v || typeof v !== 'object') return null;
    var id = str(v.id, 80);
    if (!id) return null;
    var text = str(v.text, 200);
    if (!text) return null;

    var due = str(v.due, 10);
    if (due && !isDateStr(due)) due = '';

    var prio = Math.round(num(v.priority, 2));
    if ([1, 2, 3].indexOf(prio) < 0) prio = 2;

    var created = stamp(v.createdAt, now);
    var done = (v.done === 1 || v.done === true || v.done === '1') ? 1 : 0;

    return {
      id: id,
      text: text,
      due: due,
      priority: prio,
      done: done,
      doneAt: done ? stamp(v.doneAt, created) : null,
      createdAt: created,
      updatedAt: stamp(v.updatedAt, created)
    };
  }

  /* 图片由调用方在事务外解码后塞进 rec.image，这里只管其它字段 */
  function normIdea(v, now) {
    if (!v || typeof v !== 'object') return null;
    var id = str(v.id, 80);
    if (!id) return null;
    var text = str(v.text, 2000);
    if (!text) return null;

    var url = str(v.url, 500);
    if (url && !/^https?:\/\/\S+$/i.test(url)) url = '';

    var tags = Array.isArray(v.tags) ? v.tags : [];
    var seen = {};
    var list = [];
    tags.forEach(function (t) {
      var s = str(t, 12);
      if (!s || seen[s] || list.length >= 5) return;
      seen[s] = 1;
      list.push(s);
    });

    var created = stamp(v.createdAt, now);
    return {
      id: id,
      text: text,
      url: url,
      tags: list,
      image: null,
      imageW: Math.max(0, Math.round(num(v.imageW, 0))),
      imageH: Math.max(0, Math.round(num(v.imageH, 0))),
      createdAt: created,
      updatedAt: stamp(v.updatedAt, created)
    };
  }

  /* ---------- 导出全量（图片逐张串行转 base64） ---------- */
  function exportAll() {
    return open().then(function () {
      return Promise.all([all('finance'), all('todos'), all('ideas')]);
    }).then(function (res) {
      var finance = res[0];
      var todos = res[1];
      var ideas = res[2];
      var out = [];

      return ideas.reduce(function (chain, item) {
        return chain.then(function () {
          var rec = {};
          Object.keys(item).forEach(function (k) { rec[k] = item[k]; });
          if (!rec.image || typeof rec.image !== 'object') {
            rec.image = null;
            out.push(rec);
            return null;
          }
          return blobToDataUrl(rec.image).then(function (dataUrl) {
            rec.image = dataUrl;
            out.push(rec);
          }, function () {
            /* 单张图读废不影响整包导出，只是这条没图 */
            rec.image = null;
            out.push(rec);
          });
        });
      }, Promise.resolve()).then(function () {
        return {
          app: BUNDLE_APP,
          version: SCHEMA_VERSION,
          exportedAt: Date.now(),
          counts: {
            finance: finance.length,
            todos: todos.length,
            ideas: ideas.length
          },
          data: { finance: finance, todos: todos, ideas: out }
        };
      });
    });
  }

  /* ---------- 导入（合并：同 id 覆盖、缺的补上、绝不删除） ---------- */
  function importAll(bundle) {
    var src = (bundle && bundle.data) || {};
    var now = Date.now();
    var skipped = 0;

    function pick(list) { return Array.isArray(list) ? list : []; }

    var plan = { finance: [], todos: [], ideas: [] };

    pick(src.finance).forEach(function (v) {
      var rec = normFinance(v, now);
      if (rec) plan.finance.push(rec); else skipped++;
    });

    pick(src.todos).forEach(function (v) {
      var rec = normTodo(v, now);
      if (rec) plan.todos.push(rec); else skipped++;
    });

    var picQueue = [];
    pick(src.ideas).forEach(function (v) {
      var rec = normIdea(v, now);
      if (!rec) { skipped++; return; }
      plan.ideas.push(rec);
      if (v.image && typeof v.image === 'string') picQueue.push({ rec: rec, raw: v.image });
    });

    /* 图片必须在事务外解码：事务里一旦 await，事务会自动提交，回滚就失效了 */
    picQueue.forEach(function (p) {
      var blob = dataUrlToBlob(p.raw);
      if (blob) {
        p.rec.image = blob;
      } else {
        p.rec.image = null;
        p.rec.imageW = 0;
        p.rec.imageH = 0;
      }
    });

    return open().then(function (d) {
      return new Promise(function (resolve, reject) {
        var tx;
        try {
          tx = d.transaction(DATA_STORES, 'readwrite');
        } catch (e) {
          reject(mapError(e));
          return;
        }

        var result = { added: 0, updated: 0, skipped: skipped };
        var keys = {};
        var waiting = DATA_STORES.length;
        var failed = false;

        function fail(e) {
          if (failed) return;
          failed = true;
          try { tx.abort(); } catch (ignore) {}
          reject(mapError(e));
        }

        function write() {
          try {
            DATA_STORES.forEach(function (name) {
              var os = tx.objectStore(name);
              plan[name].forEach(function (rec) {
                if (keys[name][rec.id]) {
                  result.updated++;
                } else {
                  result.added++;
                  keys[name][rec.id] = 1;
                }
                os.put(rec);
              });
            });
          } catch (e) {
            fail(e);
          }
        }

        tx.oncomplete = function () { if (!failed) resolve(result); };
        tx.onerror = function () { if (!failed) { failed = true; reject(mapError(tx.error)); } };
        tx.onabort = function () { if (!failed) { failed = true; reject(mapError(tx.error)); } };

        DATA_STORES.forEach(function (name) {
          var req;
          try {
            req = tx.objectStore(name).getAllKeys();
          } catch (e) {
            fail(e);
            return;
          }
          req.onsuccess = function () {
            keys[name] = {};
            (req.result || []).forEach(function (k) { keys[name][k] = 1; });
            waiting--;
            if (waiting === 0) write();
          };
          req.onerror = function () { fail(req.error); };
        });
      });
    });
  }

  /* ---------- 自检（?debug=1 时由界面调用） ---------- */
  function selfTest() {
    var report = { ok: true, steps: [], usage: '', counter: 0 };
    var ids = ['selftest-a', 'selftest-b'];

    function step(name, fn) {
      return Promise.resolve()
        .then(fn)
        .then(function (detail) {
          report.steps.push({ name: name, ok: true, detail: detail || '' });
        })
        .catch(function (e) {
          report.ok = false;
          report.steps.push({
            name: name,
            ok: false,
            detail: (e && (e.code || e.message)) || '失败'
          });
        });
    }

    return step('打开数据库', function () {
      return open().then(function () { return DB_NAME + ' v' + DB_VERSION; });
    })
      .then(function () {
        return step('写入 2 条临时记录', function () {
          var now = Date.now();
          return put('todos', {
            id: ids[0], text: '自检记录 A', due: '', priority: 2,
            done: 0, doneAt: null, createdAt: now
          }).then(function () {
            return put('todos', {
              id: ids[1], text: '自检记录 B', due: '', priority: 1,
              done: 0, doneAt: null, createdAt: now
            });
          }).then(function () { return '2 条'; });
        });
      })
      .then(function () {
        return step('读回并校验', function () {
          return all('todos').then(function (rows) {
            var mine = rows.filter(function (r) { return ids.indexOf(r.id) >= 0; });
            if (mine.length !== 2) throw new Error('只读到 ' + mine.length + ' 条');
            return '读到 ' + mine.length + ' 条';
          });
        });
      })
      .then(function () {
        return step('按 id 单条读取', function () {
          return get('todos', ids[0]).then(function (row) {
            if (!row || row.text !== '自检记录 A') throw new Error('内容不符');
            return row.text;
          });
        });
      })
      .then(function () {
        return step('更新后再次读取', function () {
          return get('todos', ids[1]).then(function (row) {
            row.text = '自检记录 B（已改）';
            return put('todos', row);
          }).then(function () {
            return get('todos', ids[1]);
          }).then(function (row) {
            if (!row || row.text !== '自检记录 B（已改）') throw new Error('没改成功');
            return '内容已更新';
          });
        });
      })
      .then(function () {
        return step('批量删除临时记录', function () {
          return removeMany('todos', ids).then(function (n) {
            return all('todos').then(function (rows) {
              var left = rows.filter(function (r) { return ids.indexOf(r.id) >= 0; });
              if (left.length) throw new Error('还剩 ' + left.length + ' 条没删掉');
              return '已删 ' + n + ' 条，未留残留';
            });
          });
        });
      })
      .then(function () {
        return step('meta 读写（用于验证刷新后仍在）', function () {
          return getMeta('selftestCount', 0).then(function (n) {
            var next = Number(n) + 1;
            report.counter = next;
            return setMeta('selftestCount', next).then(function () {
              return getMeta('selftestCount', 0);
            }).then(function (back) {
              if (Number(back) !== next) throw new Error('读回不一致');
              return '累计运行 ' + next + ' 次';
            });
          });
        });
      })
      .then(function () {
        return step('读取存储占用', function () {
          if (!navigator.storage || !navigator.storage.estimate) return '浏览器不支持查询';
          return navigator.storage.estimate().then(function (est) {
            var used = est.usage || 0;
            report.usage = used;
            return (used / 1024 < 1024)
              ? Math.round(used / 1024) + ' KB'
              : (used / 1048576).toFixed(2) + ' MB';
          });
        });
      })
      /* 兜底清理：任何一步失败也要把临时记录删干净 */
      .then(function () {
        return removeMany('todos', ids).catch(function () {});
      })
      .then(function () { return report; });
  }

  return {
    open: open,
    all: all,
    get: get,
    put: put,
    remove: remove,
    removeMany: removeMany,
    clear: clear,
    getMeta: getMeta,
    setMeta: setMeta,
    exportAll: exportAll,
    importAll: importAll,
    selfTest: selfTest,
    SCHEMA_VERSION: SCHEMA_VERSION
  };
})();
