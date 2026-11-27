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
    selfTest: selfTest,
    SCHEMA_VERSION: SCHEMA_VERSION
  };
})();
