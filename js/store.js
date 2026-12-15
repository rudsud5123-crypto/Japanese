/* ============================================================================
   저장소 — localStorage 데모 모드 + Supabase 동기화 엔진
   ----------------------------------------------------------------------------
   · UI는 항상 이 저장소만 바라봅니다(즉시 반응).
   · config.js에 Supabase 값이 있고 로그인하면, 바뀐 기록을 밀어 올리고
     포커스/주기적으로 원격 기록을 당겨옵니다(폰 ↔ PC).
   · 개인 메모·오답·진도는 로그인한 본인 행만 RLS로 보호됩니다.
   ========================================================================== */
(function (global) {
  'use strict';

  var LS_KEY = 'jpweb.data.v1';
  var INTERVALS = [1, 3, 7, 21];     /* 간격반복: 1·3·7·21일 */
  var QUIZ_LOG_MAX = 3000;
  var RECENT_MAX = 24;
  var DAILY_KEEP = 60;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  /* 단어장(1-1·1-2·1-3권) 키만 세는 데 씁니다.
     2권 문법('vol2-grammar:12')·3권 한자('vol3-kanji:34')는 같은 테이블을
     book 접두사로 나눠 쓰므로, 단어 집계에서는 빼야 숫자가 맞습니다. */
  function isWordKey(k) { return String(k).indexOf('vol1-') === 0; }
  function hasPrefix(k, prefix) { return String(k).indexOf(prefix) === 0; }
  function dstr(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function addDays(dateStr, n) {
    var p = dateStr.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    d.setDate(d.getDate() + n);
    return dstr(d);
  }
  function iso() { return new Date().toISOString(); }
  function uid() {
    if (global.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function blank() {
    return {
      v: 1,
      progress: {},
      bookmarks: {},
      pageNotes: {},
      wordNotes: {},
      clearWrong: {},
      quizLog: [],
      moduleQuiz: {},
      settings: { theme: 'dark', size: 'md', goal: 20, lastBook: 'vol1-1' },
      daily: {},
      recent: [],
      pending: { progress: {}, bookmarks: {}, pageNotes: {}, wordNotes: {}, quizLog: {}, settings: false },
      lastSync: 0,
      createdAt: iso()
    };
  }

  var data = blank();
  var listeners = [];
  var syncState = 'demo';       /* demo | signed-out | syncing | cloud | error */
  var syncError = '';
  var flushing = false;
  var flushTimer = null;
  var pullTimer = null;
  var lastPull = 0;
  var mergedOnLogin = false;

  /* ---------- 저장/불러오기 ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return;
      data = Object.assign(blank(), d);
      data.settings = Object.assign(blank().settings, d.settings || {});
      data.pending = Object.assign(blank().pending, d.pending || {});
      if (!data.moduleQuiz || typeof data.moduleQuiz !== 'object') data.moduleQuiz = {};
      if (!Array.isArray(data.quizLog)) data.quizLog = [];
      if (!Array.isArray(data.recent)) data.recent = [];
    } catch (e) {
      console.warn('저장 데이터를 읽지 못했습니다.', e);
    }
  }
  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(data)); }
    catch (e) { console.warn('저장 공간이 부족합니다.', e); }
  }
  function emit(type) {
    listeners.forEach(function (fn) { try { fn(type); } catch (e) { console.warn(e); } });
  }
  function changed(type) { save(); emit(type || 'data'); }

  /* ---------- 날짜/통계 도우미 ---------- */
  function today() { return dstr(new Date()); }
  function day(dateStr) {
    var t = dateStr || today();
    if (!data.daily[t]) data.daily[t] = { seen: 0, quiz: 0, correct: 0, keys: {}, books: {} };
    if (!data.daily[t].keys) data.daily[t].keys = {};
    return data.daily[t];
  }
  function pruneDaily() {
    var keys = Object.keys(data.daily).sort();
    while (keys.length > DAILY_KEEP) { delete data.daily[keys.shift()]; }
  }

  /* ---------- 동기화 큐 ---------- */
  function queue(kind, key) {
    if (!data.pending[kind]) data.pending[kind] = {};
    data.pending[kind][key] = 1;
  }
  function queueAll() {
    Object.keys(data.progress).forEach(function (k) { queue('progress', k); });
    Object.keys(data.bookmarks).forEach(function (k) { queue('bookmarks', k); });
    Object.keys(data.pageNotes).forEach(function (k) { queue('pageNotes', k); });
    Object.keys(data.wordNotes).forEach(function (k) { queue('wordNotes', k); });
    data.quizLog.forEach(function (q) { queue('quizLog', q.id); });
    data.pending.settings = true;
  }
  function scheduleFlush(delay) {
    if (!SB.signedIn) return;
    clearTimeout(flushTimer);
    flushTimer = setTimeout(function () { Store.flush().catch(function () {}); }, delay || 700);
  }

  function keyOf(book, num) { return book + ':' + num; }
  function parseKey(key) {
    var i = key.lastIndexOf(':');
    return { book: key.slice(0, i), num: parseInt(key.slice(i + 1), 10) };
  }

  function progressRow(k) {
    var p = data.progress[k];
    if (!p) return null;
    var key = parseKey(k);
    return {
      user_id: SB.userId(), book: key.book, num: key.num,
      status: p.status || 'learning', step: p.step || 0,
      due_at: p.due || null, seen: p.seen || 0,
      correct: p.correct || 0, wrong: p.wrong || 0,
      updated_at: p.updated || iso()
    };
  }
  function bookmarkRow(k) {
    var b = data.bookmarks[k];
    if (!b) return null;
    var key = parseKey(k);
    return { user_id: SB.userId(), book: key.book, num: key.num, created_at: b.at || iso() };
  }
  function pageNoteRow(k) {
    var n = data.pageNotes[k];
    if (!n) return null;
    var i = k.lastIndexOf(':');
    return {
      user_id: SB.userId(), book: k.slice(0, i), page: parseInt(k.slice(i + 1), 10),
      body: n.body, updated_at: n.updated || iso()
    };
  }
  function wordNoteRow(k) {
    var n = data.wordNotes[k];
    if (!n || !n.body) return null;
    var key = parseKey(k);
    return { user_id: SB.userId(), book: key.book, num: key.num, body: n.body, updated_at: n.updated || iso() };
  }
  function quizRow(id) {
    var q = null;
    for (var i = 0; i < data.quizLog.length; i++) if (data.quizLog[i].id === id) { q = data.quizLog[i]; break; }
    if (!q) return null;
    var key = parseKey(q.key);
    return {
      id: q.id, user_id: SB.userId(), book: key.book, num: key.num,
      mode: q.mode || 'choice', correct: !!q.correct, created_at: q.at || iso()
    };
  }

  var Store = {
    INTERVALS: INTERVALS,

    init: function () {
      load();
      this.applyTheme(data.settings.theme || 'dark');
      return this;
    },

    /* ---------- 구독 ---------- */
    onChange: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; },
    syncInfo: function () {
      return { state: syncState, error: syncError, lastSync: data.lastSync, email: SB.email(), signedIn: SB.signedIn, configured: SB.configured };
    },

    /* ---------- 테마 ---------- */
    applyTheme: function (mode) {
      var m = mode || data.settings.theme || 'dark';
      var actual = m;
      if (m === 'auto') {
        actual = (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
      }
      document.documentElement.setAttribute('data-theme', actual);
      return actual;
    },
    setTheme: function (mode) {
      data.settings.theme = mode;
      this.applyTheme(mode);
      changed('theme');
      scheduleFlush(1200);
    },

    /* ---------- 진도 ---------- */
    getProgress: function (key) { return data.progress[key] || null; },
    progressCount: function () { return Object.keys(data.progress).filter(isWordKey).length; },
    knownCount: function () {
      var n = 0;
      Object.keys(data.progress).forEach(function (k) { if (isWordKey(k) && data.progress[k].status === 'known') n++; });
      return n;
    },
    mark: function (key, grade) {
      var t = today();
      var p = data.progress[key] || { status: 'learning', step: 0, due: t, seen: 0, correct: 0, wrong: 0 };
      var step = p.step || 0;
      if (grade === 'good') {
        step = Math.min(step + 1, INTERVALS.length);
        p.due = addDays(t, INTERVALS[step - 1]);
      } else if (grade === 'hard') {
        step = Math.max(1, step - 1);
        p.due = addDays(t, 1);
      } else {
        step = 0;
        p.due = t;
      }
      p.step = step;
      p.lastGrade = grade;
      p.status = step >= INTERVALS.length ? 'known' : (step > 0 ? 'review' : 'learning');
      p.seen = (p.seen || 0) + 0;
      p.updated = iso();
      data.progress[key] = p;
      queue('progress', key);
      changed('progress');
      scheduleFlush();
      return p;
    },
    clearProgress: function (key) {
      delete data.progress[key];
      queue('progress', key);
      changed('progress');
      scheduleFlush();
    },

    /* ---------- 학습한 날짜/최근 ---------- */
    seen: function (key) {
      var d = day();
      if (!d.keys[key]) { d.keys[key] = 1; d.seen = (d.seen || 0) + 1; }
      data.recent = data.recent.filter(function (r) { return r.key !== key; });
      data.recent.unshift({ key: key, at: Date.now() });
      if (data.recent.length > RECENT_MAX) data.recent.length = RECENT_MAX;
      pruneDaily();
      changed('seen');
    },
    todayStats: function () {
      var d = day();
      return { seen: d.seen || 0, quiz: d.quiz || 0, correct: d.correct || 0, keys: Object.keys(d.keys || {}).length };
    },
    recent: function () { return data.recent.slice(); },

    /* ---------- 북마크 ---------- */
    isBookmarked: function (key) { return !!data.bookmarks[key]; },
    toggleBookmark: function (key) {
      if (data.bookmarks[key]) delete data.bookmarks[key];
      else data.bookmarks[key] = { at: iso() };
      queue('bookmarks', key);
      changed('bookmark');
      scheduleFlush();
      return !!data.bookmarks[key];
    },
    bookmarkKeys: function () { return Object.keys(data.bookmarks).filter(isWordKey); },
    bookmarkKeysFor: function (prefix) { return Object.keys(data.bookmarks).filter(function (k) { return hasPrefix(k, prefix); }); },
    moduleProgressCount: function (prefix) { return Object.keys(data.progress).filter(function (k) { return hasPrefix(k, prefix); }).length; },

    /* ---------- 메모 ---------- */
    pageKey: function (book, page) { return book + ':' + page; },
    getPageNote: function (book, page) { var n = data.pageNotes[this.pageKey(book, page)]; return n ? n.body : ''; },
    setPageNote: function (book, page, body) {
      var k = this.pageKey(book, page);
      body = (body || '').trim();
      if (body) data.pageNotes[k] = { body: body, updated: iso() };
      else delete data.pageNotes[k];
      queue('pageNotes', k);
      changed('note');
      scheduleFlush();
    },
    pageNoteList: function () {
      return Object.keys(data.pageNotes).map(function (k) {
        var i = k.lastIndexOf(':');
        return { key: k, book: k.slice(0, i), page: parseInt(k.slice(i + 1), 10), body: data.pageNotes[k].body, updated: data.pageNotes[k].updated };
      }).sort(function (a, b) { return (b.updated || '').localeCompare(a.updated || ''); });
    },
    getWordNote: function (key) { var n = data.wordNotes[key]; return n ? n.body : ''; },
    setWordNote: function (key, body) {
      body = (body || '').trim();
      if (body) data.wordNotes[key] = { body: body, updated: iso() };
      else delete data.wordNotes[key];
      queue('wordNotes', key);
      changed('note');
      scheduleFlush();
    },
    wordNoteList: function () {
      return Object.keys(data.wordNotes).map(function (k) {
        return { key: k, body: data.wordNotes[k].body, updated: data.wordNotes[k].updated };
      }).sort(function (a, b) { return (b.updated || '').localeCompare(a.updated || ''); });
    },

    /* ---------- 퀴즈 기록 ---------- */
    logQuiz: function (key, mode, correct) {
      var entry = { id: uid(), key: key, mode: mode, correct: !!correct, at: iso() };
      data.quizLog.unshift(entry);
      if (data.quizLog.length > QUIZ_LOG_MAX) data.quizLog.length = QUIZ_LOG_MAX;
      queue('quizLog', entry.id);

      var d = day();
      d.quiz = (d.quiz || 0) + 1;
      if (correct) d.correct = (d.correct || 0) + 1;

      var p = data.progress[key] || { status: 'learning', step: 0, due: today(), seen: 0, correct: 0, wrong: 0 };
      if (correct) p.correct = (p.correct || 0) + 1;
      else p.wrong = (p.wrong || 0) + 1;
      p.updated = iso();
      data.progress[key] = p;
      queue('progress', key);

      this.mark(key, correct ? 'good' : 'again');
      changed('quiz');
      return entry;
    },
    quizStats: function () {
      var all = data.quizLog.filter(function (q) { return isWordKey(q.key); });
      var correct = all.filter(function (q) { return q.correct; }).length;
      return { total: all.length, correct: correct, rate: all.length ? Math.round(correct / all.length * 100) : 0 };
    },
    quizLog: function () { return data.quizLog.slice(); },

    /* ---------- 2·3권 세트별 퀴즈 기록 ---------- */
    moduleQuiz: function (module, key) {
      var rec = data.moduleQuiz[module + '|' + key];
      return rec ? { correct: rec.correct || 0, total: rec.total || 0, at: rec.at || '' } : null;
    },
    logModuleQuiz: function (module, key, correct, total) {
      var prev = data.moduleQuiz[module + '|' + key];
      /* 같은 세트를 다시 풀면 더 잘 나온 기록을 남깁니다 */
      if (!prev || correct > prev.correct || (correct === prev.correct && total > prev.total)) {
        data.moduleQuiz[module + '|' + key] = { correct: correct, total: total, at: iso() };
      }
      changed('module-quiz');
    },

    /* ---------- 오답노트 ---------- */
    wrongList: function () {
      var map = {};
      data.quizLog.forEach(function (q) {
        if (q.correct) return;
        if (!isWordKey(q.key)) return;
        var cleared = data.clearWrong[q.key] || 0;
        if (new Date(q.at).getTime() <= cleared) return;
        if (!map[q.key]) map[q.key] = { key: q.key, count: 0, last: q.at };
        map[q.key].count++;
        if (q.at > map[q.key].last) map[q.key].last = q.at;
      });
      return Object.keys(map).map(function (k) { return map[k]; })
        .sort(function (a, b) { return (b.last || '').localeCompare(a.last || ''); });
    },
    addWrong: function (key) {
      data.quizLog.unshift({ id: uid(), key: key, mode: 'manual', correct: false, at: iso() });
      data.quizLog.length = Math.min(data.quizLog.length, QUIZ_LOG_MAX);
      queue('quizLog', data.quizLog[0].id);
      var p = data.progress[key] || { status: 'learning', step: 0, due: today(), seen: 0, correct: 0, wrong: 0 };
      p.wrong = (p.wrong || 0) + 1;
      p.updated = iso();
      data.progress[key] = p;
      queue('progress', key);
      changed('wrong');
      scheduleFlush();
    },
    clearWrong: function (key) {
      data.clearWrong[key] = Date.now();
      changed('wrong');
    },
    clearAllWrong: function () {
      var now = Date.now();
      Object.keys(data.progress).forEach(function (k) { if (data.progress[k].wrong) data.clearWrong[k] = now; });
      changed('wrong');
    },

    /* ---------- 복습 ---------- */
    dueList: function () {
      var t = today();
      return Object.keys(data.progress).filter(function (k) {
        if (!isWordKey(k)) return false;
        var p = data.progress[k];
        return p.due && p.due <= t;
      }).map(function (k) {
        return { key: k, step: data.progress[k].step || 0, due: data.progress[k].due, status: data.progress[k].status };
      }).sort(function (a, b) { return a.due.localeCompare(b.due); });
    },
    dueCount: function () { return this.dueList().length; },

    /* ---------- 설정 ---------- */
    settings: function () { return data.settings; },
    saveSettings: function (patch) {
      data.settings = Object.assign({}, data.settings, patch || {});
      data.pending.settings = true;
      changed('settings');
      scheduleFlush(1200);
    },
    setLastBook: function (book) { data.settings.lastBook = book; save(); },

    /* ---------- 내보내기/가져오기/초기화 ---------- */
    exportJSON: function () {
      var d = clone(data);
      delete d.pending;
      return JSON.stringify({
        app: 'japanese-web-app', version: 1, exportedAt: iso(), data: d
      }, null, 2);
    },
    importJSON: function (text) {
      var parsed = JSON.parse(text);
      var d = parsed && parsed.data ? parsed.data : parsed;
      if (!d || typeof d !== 'object' || (!d.progress && !d.bookmarks)) {
        throw new Error('이 앱에서 내보낸 백업 파일이 아니에요.');
      }
      data = Object.assign(blank(), d);
      data.settings = Object.assign(blank().settings, d.settings || {});
      data.pending = blank().pending;
      queueAll();
      this.applyTheme(data.settings.theme);
      changed('import');
      scheduleFlush(500);
    },
    reset: function () {
      data = blank();
      save();
      this.applyTheme(data.settings.theme);
      changed('reset');
    },

    /* ========================================================================
       Supabase 동기화
       ====================================================================== */
    setSyncState: function (s, err) {
      syncState = s; syncError = err || '';
      emit('sync');
    },

    login: async function (email) {
      await SB.sendMagicLink(email);
    },

    afterAuth: async function () {
      if (!SB.configured) { this.setSyncState('demo'); return; }
      if (!SB.signedIn) { this.setSyncState('signed-out'); return; }
      this.setSyncState('syncing');
      try {
        if (!mergedOnLogin) {
          mergedOnLogin = true;
          if (Object.keys(data.progress).length || Object.keys(data.bookmarks).length ||
              Object.keys(data.pageNotes).length || Object.keys(data.wordNotes).length) {
            queueAll();
          }
        }
        await this.flush();
        await this.pull();
        this.setSyncState('cloud');
        this.startAutoPull();
      } catch (e) {
        console.warn('동기화 실패', e);
        this.setSyncState('error', e.message || '동기화 오류');
      }
    },

    logout: async function () {
      await SB.signOut();
      clearInterval(pullTimer);
      this.setSyncState(SB.configured ? 'signed-out' : 'demo');
      emit('sync');
    },

    flush: async function () {
      if (!SB.signedIn) return;
      if (flushing) return;
      var uidNow = SB.userId();
      if (!uidNow) return;
      flushing = true;
      try {
        var pKeys = Object.keys(data.pending.progress);
        if (pKeys.length) {
          var rows = pKeys.map(progressRow).filter(Boolean);
          if (rows.length) await SB.upsert('progress', rows, 'user_id,book,num');
          data.pending.progress = {};
          save();
        }
        var bKeys = Object.keys(data.pending.bookmarks);
        if (bKeys.length) {
          var ups = []; var dels = [];
          bKeys.forEach(function (k) { var r = bookmarkRow(k); if (r) ups.push(r); else dels.push(k); });
          if (ups.length) await SB.upsert('bookmarks', ups, 'user_id,book,num');
          for (var i = 0; i < dels.length; i++) {
            var dk = parseKey(dels[i]);
            await SB.remove('bookmarks', 'user_id=eq.' + uidNow + '&book=eq.' + encodeURIComponent(dk.book) + '&num=eq.' + dk.num);
          }
          data.pending.bookmarks = {};
          save();
        }
        var pnKeys = Object.keys(data.pending.pageNotes);
        if (pnKeys.length) {
          var nUps = []; var nDels = [];
          pnKeys.forEach(function (k) { var r = pageNoteRow(k); if (r) nUps.push(r); else nDels.push(k); });
          if (nUps.length) await SB.upsert('notes', nUps, 'user_id,book,page');
          for (var j = 0; j < nDels.length; j++) {
            var pk = nDels[j].lastIndexOf(':');
            await SB.remove('notes', 'user_id=eq.' + uidNow + '&book=eq.' + encodeURIComponent(nDels[j].slice(0, pk)) + '&page=eq.' + nDels[j].slice(pk + 1));
          }
          data.pending.pageNotes = {};
          save();
        }
        var wnKeys = Object.keys(data.pending.wordNotes);
        if (wnKeys.length) {
          var wUps = []; var wDels = [];
          wnKeys.forEach(function (k) { var r = wordNoteRow(k); if (r) wUps.push(r); else wDels.push(k); });
          if (wUps.length) await SB.upsert('word_notes', wUps, 'user_id,book,num');
          for (var m = 0; m < wDels.length; m++) {
            var wk = parseKey(wDels[m]);
            await SB.remove('word_notes', 'user_id=eq.' + uidNow + '&book=eq.' + encodeURIComponent(wk.book) + '&num=eq.' + wk.num);
          }
          data.pending.wordNotes = {};
          save();
        }
        var qIds = Object.keys(data.pending.quizLog);
        if (qIds.length) {
          var qRows = qIds.map(quizRow).filter(Boolean);
          if (qRows.length) await SB.upsert('quiz_log', qRows, 'id');
          data.pending.quizLog = {};
          save();
        }
        if (data.pending.settings) {
          await SB.upsert('settings', [{
            user_id: uidNow,
            goal: data.settings.goal || 20,
            updated_at: iso()
          }], 'user_id');
          data.pending.settings = false;
          save();
        }
        this.setSyncState('cloud');
      } catch (e) {
        this.setSyncState('error', e.message || '업로드 실패');
        throw e;
      } finally {
        flushing = false;
      }
    },

    pull: async function () {
      if (!SB.signedIn) return;
      this.setSyncState('syncing');
      try {
        var res = await Promise.all([
          SB.selectAll('progress', 'select=*'),
          SB.selectAll('bookmarks', 'select=*'),
          SB.selectAll('notes', 'select=*'),
          SB.selectAll('word_notes', 'select=*'),
          SB.select('settings', 'select=*&limit=1'),
          SB.select('quiz_log', 'select=*&order=created_at.desc&limit=2000')
        ]);
        var prog = res[0] || [], bm = res[1] || [], notes = res[2] || [], wn = res[3] || [], st = res[4] || [], log = res[5] || [];

        var pm = {};
        prog.forEach(function (r) {
          pm[keyOf(r.book, r.num)] = {
            status: r.status || 'learning', step: r.step || 0, due: r.due_at,
            seen: r.seen || 0, correct: r.correct || 0, wrong: r.wrong || 0,
            updated: r.updated_at || iso()
          };
        });
        Object.keys(data.pending.progress).forEach(function (k) {
          if (data.progress[k]) pm[k] = data.progress[k]; else delete pm[k];
        });
        data.progress = pm;

        var bmm = {};
        bm.forEach(function (r) { bmm[keyOf(r.book, r.num)] = { at: r.created_at || iso() }; });
        Object.keys(data.pending.bookmarks).forEach(function (k) {
          if (data.bookmarks[k]) bmm[k] = data.bookmarks[k]; else delete bmm[k];
        });
        data.bookmarks = bmm;

        var nm = {};
        notes.forEach(function (r) { nm[keyOf(r.book, r.page)] = { body: r.body || '', updated: r.updated_at || iso() }; });
        Object.keys(data.pending.pageNotes).forEach(function (k) {
          if (data.pageNotes[k]) nm[k] = data.pageNotes[k]; else delete nm[k];
        });
        data.pageNotes = nm;

        var wnm = {};
        wn.forEach(function (r) { wnm[keyOf(r.book, r.num)] = { body: r.body || '', updated: r.updated_at || iso() }; });
        Object.keys(data.pending.wordNotes).forEach(function (k) {
          if (data.wordNotes[k]) wnm[k] = data.wordNotes[k]; else delete wnm[k];
        });
        data.wordNotes = wnm;

        if (st && st[0] && !data.pending.settings) {
          if (st[0].goal) data.settings.goal = st[0].goal;
        }

        var byId = {};
        log.forEach(function (r) {
          byId[r.id] = { id: r.id, key: keyOf(r.book, r.num), mode: r.mode || 'choice', correct: !!r.correct, at: r.created_at };
        });
        data.quizLog.forEach(function (q) { if (data.pending.quizLog[q.id] || !byId[q.id]) byId[q.id] = q; });
        data.quizLog = Object.keys(byId).map(function (k) { return byId[k]; })
          .sort(function (a, b) { return (b.at || '').localeCompare(a.at || ''); })
          .slice(0, QUIZ_LOG_MAX);

        data.lastSync = Date.now();
        lastPull = Date.now();
        save();
        this.setSyncState('cloud');
        emit('sync-data');
      } catch (e) {
        this.setSyncState('error', e.message || '동기화 실패');
        throw e;
      }
    },

    syncNow: async function () {
      if (!SB.signedIn) return;
      await this.flush();
      await this.pull();
    },

    startAutoPull: function () {
      var self = this;
      clearInterval(pullTimer);
      pullTimer = setInterval(function () {
        if (!SB.signedIn) return;
        if (document.visibilityState !== 'visible') return;
        if (Date.now() - lastPull < 20000) return;
        self.pull().catch(function () {});
      }, 45000);
    },

    onVisible: function () {
      if (!SB.signedIn) return;
      if (Date.now() - lastPull < 15000) return;
      this.pull().catch(function () {});
    },

    /* 단어 데이터가 Supabase에 있는 경우(공개 배포) 받아오기 */
    loadWordsFromCloud: async function () {
      var rows = await SB.selectAll('words', 'select=book,num,jp,rd,pr,ko,bigo,pos,category,page&order=book.asc,num.asc', 1000);
      return rows;
    }
  };

  global.Store = Store;
})(window);
