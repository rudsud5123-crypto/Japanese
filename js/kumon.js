/* ============================================================================
   구몬 단어장 (js/kumon.js)
   ----------------------------------------------------------------------------
   · 구몬 일본어 공부 중 만난 단어를 날짜·호수와 함께 기록합니다.
   · 입력하면 기존 교재 단어장(1-1~1-3권 10,341개)에서
     표기 일치 → 읽기 일치 → 부분 일치 순으로 후보를 찾아 "1-1권 #123 · 15쪽"
     배지로 보여 주고, 고르면 권·번호만 참조로 저장합니다(교재 데이터는 수정 X).
   · 같은 단어를 다시 만나면 새 행을 만들지 않고 만남 기록만 쌓습니다.
   · 교재에 없는 단어는 '구몬 전용' 새 단어로 저장합니다.
   · 비로그인(데모)은 localStorage, 로그인하면 Supabase
     kumon_words · kumon_encounters 와 동기화합니다(RLS: 본인 행만).
   ========================================================================== */
(function (global) {
  'use strict';

  var LS_KEY = 'jpweb.kumon.v1';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function icon(name, cls) { return '<svg class="ic ' + (cls || '') + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>'; }
  function nf(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayStr(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function addDays(dateStr, n) {
    var p = String(dateStr).split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    d.setDate(d.getDate() + n);
    return todayStr(d);
  }
  function iso() { return new Date().toISOString(); }
  function uid() {
    if (global.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function kata2hira(s) {
    return String(s || '').replace(/[\u30A1-\u30F6]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0x60);
    });
  }
  function normJP(s) {
    return kata2hira(String(s || ''))
      .replace(/[\s\u3000・·,，、.。()（）\[\]「」『』~〜\-–—/]/g, '')
      .toLowerCase();
  }
  function normKR(s) {
    return String(s || '')
      .replace(/[\s\u3000,，、.。()（）\[\]·/~\-–—]/g, '')
      .toLowerCase();
  }
  function debounce(fn, ms) {
    var t;
    return function () {
      var a = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, a); }, ms || 150);
    };
  }
  function isDesktop() { return window.matchMedia('(min-width: 1000px)').matches; }
  function bookLabel(book) {
    return book === 'vol1-1' ? '1-1권' : book === 'vol1-2' ? '1-2권' : book === 'vol1-3' ? '1-3권' : (book || '교재');
  }
  function shortDate(d) {
    var s = String(d || '');
    return s.length >= 10 ? s.slice(5, 10) : s;
  }

  var STATUS = {
    learning: { label: '모르는 단어', cls: 'coral' },
    review: { label: '익히는 중', cls: 'amber' },
    known: { label: '외움', cls: 'sage' }
  };

  /* ==========================================================================
     저장 (로컬 · 클라우드)
     ======================================================================= */
  var db = { v: 1, words: [], lastStage: '', updatedAt: 0 };

  function load() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return;
      db = { v: 1, words: Array.isArray(d.words) ? d.words : [], lastStage: d.lastStage || '', updatedAt: d.updatedAt || 0 };
      db.words.forEach(function (w) {
        if (!Array.isArray(w.encounters)) w.encounters = [];
        if (!w.status) w.status = 'learning';
        if (!w.encounter_count) w.encounter_count = w.encounters.length || 1;
      });
    } catch (e) { console.warn('구몬 단어장을 읽지 못했습니다.', e); }
  }
  function save() {
    try {
      db.updatedAt = Date.now();
      localStorage.setItem(LS_KEY, JSON.stringify(db));
    } catch (e) { console.warn('구몬 단어장을 저장하지 못했습니다.', e); }
  }

  function cloudReady() { return !!(global.SB && SB.configured && SB.signedIn); }
  function userId() { return (global.SB && SB.userId && SB.userId()) || ''; }

  function rowToWord(r) {
    return {
      id: r.id,
      matched_book: r.matched_book || null,
      matched_num: r.matched_num === null || r.matched_num === undefined ? null : r.matched_num,
      jp: r.jp || '', rd: r.rd || '', ko: r.ko || '',
      stage: r.stage || '', memo: r.memo || '',
      status: r.status || 'learning',
      encounter_count: r.encounter_count || 1,
      last_seen_at: r.last_seen_at || todayStr(),
      created_at: r.created_at || iso(),
      updated_at: r.updated_at || iso(),
      encounters: []
    };
  }
  function rowToEnc(r) {
    return {
      id: r.id, kumon_word_id: r.kumon_word_id,
      seen_date: r.seen_date || todayStr(),
      stage: r.stage || '', memo: r.memo || '',
      created_at: r.created_at || iso()
    };
  }
  function wordToRow(w) {
    return {
      id: w.id,
      user_id: userId() || undefined,
      matched_book: w.matched_book || null,
      matched_num: w.matched_num === null || w.matched_num === undefined ? null : w.matched_num,
      jp: w.jp, rd: w.rd || '', ko: w.ko || '',
      stage: w.stage || '', memo: w.memo || '',
      status: w.status || 'learning',
      encounter_count: w.encounter_count || 1,
      last_seen_at: w.last_seen_at || todayStr(),
      created_at: w.created_at || iso(),
      updated_at: iso()
    };
  }
  function encToRow(e) {
    return {
      id: e.id, user_id: userId() || undefined,
      kumon_word_id: e.kumon_word_id,
      seen_date: e.seen_date || todayStr(),
      stage: e.stage || '', memo: e.memo || '',
      created_at: e.created_at || iso()
    };
  }

  function pushWord(w) {
    if (!cloudReady()) return Promise.resolve(null);
    var body = [wordToRow(w)];
    if (!body[0].user_id) delete body[0].user_id;
    return SB._request('/rest/v1/kumon_words?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: body
    }).then(function (rows) {
      if (rows && rows[0]) {
        var r = rows[0];
        w.updated_at = r.updated_at || w.updated_at;
        w.created_at = r.created_at || w.created_at;
        save();
      }
      S.cloudError = '';
      return rows;
    }).catch(function (e) {
      S.cloudError = e.message || '동기화 실패';
      renderSyncPill();
      throw e;
    });
  }
  function pushEncounter(e) {
    if (!cloudReady()) return Promise.resolve(null);
    var body = [encToRow(e)];
    if (!body[0].user_id) delete body[0].user_id;
    return SB._request('/rest/v1/kumon_encounters?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: body
    }).catch(function (err) {
      S.cloudError = err.message || '동기화 실패';
      renderSyncPill();
      throw err;
    });
  }
  function deleteCloud(id) {
    if (!cloudReady()) return Promise.resolve();
    return SB.remove('kumon_words', 'id=eq.' + encodeURIComponent(id)).catch(function (e) {
      S.cloudError = e.message || '동기화 실패';
      renderSyncPill();
    });
  }

  function sortEnc(a, b) { return String(b.seen_date).localeCompare(String(a.seen_date)) || String(b.created_at).localeCompare(String(a.created_at)); }
  function sortWords(a, b) { return String(b.last_seen_at).localeCompare(String(a.last_seen_at)) || String(b.updated_at).localeCompare(String(a.updated_at)); }

  function cloudPull() {
    if (!cloudReady() || S.syncing) return Promise.resolve();
    S.syncing = true;
    S.cloudError = '';
    renderSyncPill();
    return Promise.all([
      SB.selectAll('kumon_words', 'select=*&order=updated_at.asc', 1000),
      SB.selectAll('kumon_encounters', 'select=*&order=created_at.asc', 1000)
    ]).then(function (res) {
      var rows = res[0] || [], encRows = res[1] || [];
      var cloudIds = {};
      var map = {};
      db.words.forEach(function (w) { map[w.id] = w; });

      rows.forEach(function (r) {
        cloudIds[r.id] = 1;
        var c = rowToWord(r);
        var l = map[r.id];
        if (!l || String(c.updated_at) >= String(l.updated_at || '')) {
          c.encounters = l ? (l.encounters || []) : [];
          map[r.id] = c;
        }
      });

      var emap = {};
      db.words.forEach(function (w) { (w.encounters || []).forEach(function (e) { emap[e.id] = e; }); });
      encRows.forEach(function (r) { emap[r.id] = rowToEnc(r); });

      var byWord = {};
      Object.keys(emap).forEach(function (id) {
        var e = emap[id];
        (byWord[e.kumon_word_id] = byWord[e.kumon_word_id] || []).push(e);
      });

      db.words = Object.keys(map).map(function (id) {
        var w = map[id];
        w.encounters = (byWord[id] || w.encounters || []).slice().sort(sortEnc);
        if (!w.encounter_count || w.encounter_count < w.encounters.length) w.encounter_count = w.encounters.length || 1;
        return w;
      }).sort(sortWords);

      save();
      S.cloudLoaded = true;
      S.syncing = false;

      /* 이 기기에서 만든 기록 중 서버에 없는 것은 올려 둡니다 */
      var pending = db.words.filter(function (w) { return !cloudIds[w.id]; });
      if (pending.length) {
        Promise.all(pending.map(function (w) { return pushWord(w).catch(function () {}); })).then(function () {
          renderSyncPill();
        });
      }
      renderSyncPill();
      if (S.screenOn) { renderList(); renderStats(); }
      return null;
    }).catch(function (e) {
      S.syncing = false;
      S.cloudError = e.message || '동기화 실패';
      renderSyncPill();
    });
  }

  /* ==========================================================================
     교재 단어 매칭
     ======================================================================= */
  var idx = null;
  function buildIndex() {
    if (idx || !global.Data || !Data.words || !Data.words.length) return;
    var byJp = {}, byRd = {};
    Data.words.forEach(function (w) {
      if (w._jp) (byJp[w._jp] = byJp[w._jp] || []).push(w);
      if (w._rd) (byRd[w._rd] = byRd[w._rd] || []).push(w);
    });
    idx = { byJp: byJp, byRd: byRd, words: Data.words };
  }

  /* 표기 완전일치 → 읽기 완전일치 → 뜻 완전일치 → 앞부분 → 부분일치 */
  function findCandidates(q) {
    buildIndex();
    if (!idx) return [];
    var nq = normJP(q), nk = normKR(q);
    if (!nq && !nk) return [];
    var hits = [];
    var seen = {};

    function take(list, score) {
      (list || []).forEach(function (w) {
        if (seen[w.key]) return;
        seen[w.key] = 1;
        hits.push({ w: w, score: score });
      });
    }
    take(idx.byJp[nq], 0);
    take(idx.byRd[nq], 1);
    if (nk) {
      var koExact = idx.words.filter(function (w) { return w._ko === nk; });
      take(koExact, 2);
    }
    if (nq) {
      take(idx.words.filter(function (w) { return w._jp && w._jp.indexOf(nq) === 0; }), 3);
      take(idx.words.filter(function (w) { return w._rd && w._rd.indexOf(nq) === 0; }), 4);
    }
    if (nk) {
      take(idx.words.filter(function (w) { return w._ko && w._ko.indexOf(nk) === 0; }), 5);
    }
    if (nq.length > 1) {
      take(idx.words.filter(function (w) {
        return (w._jp && w._jp.indexOf(nq) > 0) || (w._rd && w._rd.indexOf(nq) > 0);
      }), 6);
    }
    if (nk.length > 1) {
      take(idx.words.filter(function (w) { return w._ko && w._ko.indexOf(nk) > 0; }), 7);
    }
    hits.sort(function (a, b) {
      if (a.score !== b.score) return a.score - b.score;
      return String(a.w.book).localeCompare(String(b.w.book)) || (a.w.num - b.w.num);
    });
    return hits.slice(0, 12).map(function (h) { return h.w; });
  }

  function recordFor(book, num) {
    for (var i = 0; i < db.words.length; i++) {
      var w = db.words[i];
      if (w.matched_book === book && Number(w.matched_num) === Number(num)) return w;
    }
    return null;
  }
  function wordById(id) {
    for (var i = 0; i < db.words.length; i++) if (db.words[i].id === id) return db.words[i];
    return null;
  }
  function matchedWord(w) {
    if (!w || !w.matched_book || !w.matched_num) return null;
    if (!global.Data || !Data.byKey) return null;
    return Data.byKey[w.matched_book + ':' + w.matched_num] || null;
  }

  /* ==========================================================================
     상태
     ======================================================================= */
  var S = {
    screenOn: false,
    q: '', addOpen: false,
    kind: 'all', status: 'all', date: 'all', stage: 'all',
    hide: false, revealed: {},
    limit: 60,
    sel: null, editDetail: false,
    syncing: false, cloudLoaded: false, cloudError: '',
    focusInput: false, caret: 0
  };
  var lastCandidates = [];

  /* ==========================================================================
     화면
     ======================================================================= */
  function inputs() {
    return {
      stage: ($('#k-stage') || {}).value || '',
      date: ($('#k-date') || {}).value || todayStr(),
      memo: ($('#k-memo') || {}).value || ''
    };
  }

  function screen() {
    var el = $('#screen-kumon');
    if (!el) return;
    S.screenOn = true;
    buildIndex();

    var today = todayStr();

    if (cloudReady() && !S.cloudLoaded && !S.syncing) cloudPull();

    var html = '';
    html += '<div class="k-wrap">';

    /* 머리말 */
    html += '<div class="k-head">' +
      '<div class="k-head-top"><span class="k-kicker">' + esc(prettyDay()) + '</span>' + syncPillHTML() + '</div>' +
      '<div class="k-title">오늘 만난 단어, 여기에</div>' +
      '<div class="k-sub">입력하면 1-1~1-3권 ' + nf((global.Data && Data.words.length) || 10341) + '개에서 찾아 드려요</div>' +
      '</div>';

    /* 요약 */
    html += '<div class="k-stats">' +
      '<div class="k-stat"><span class="ks-n num" id="k-st-total">0</span><span class="ks-l">기록한 단어</span></div>' +
      '<div class="k-stat"><span class="ks-n num" id="k-st-today">0</span><span class="ks-l">오늘 만난 단어</span></div>' +
      '<div class="k-stat"><span class="ks-n num" id="k-st-matched">0</span><span class="ks-l">교재에서 찾음</span></div>' +
      '<div class="k-stat"><span class="ks-n num" id="k-st-custom">0</span><span class="ks-l">구몬 전용</span></div>' +
      '</div>';

    /* 입력 */
    html += '<div class="k-input-card">' +
      '<div class="search k-search">' + icon('search') +
      '<input id="k-input" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" ' +
      'placeholder="일본어·읽기·뜻 입력 (예: 食べる, たべる, 먹다)" value="' + esc(S.q) + '" aria-label="구몬 단어 입력">' +
      '<button class="clr" data-action="k-clear" aria-label="입력 지우기">' + icon('x') + '</button></div>' +
      '<div class="k-meta">' +
      '<label class="k-field"><span>구몬 호수</span><input id="k-stage" type="text" autocomplete="off" placeholder="예: D-45" value="' + esc(db.lastStage || '') + '"></label>' +
      '<label class="k-field"><span>만난 날</span><input id="k-date" type="date" value="' + today + '"></label>' +
      '</div>' +
      '<div id="k-cands" class="k-cands"></div>' +
      '<div id="k-addbox" class="k-addbox"></div>' +
      '</div>';

    /* 필터 */
    html += '<div class="k-filters"' + (db.words.length ? '' : ' hidden') + '>' + filterChips() + '</div>';

    /* 목록 */
    html += '<div class="k-list-hd"><div class="k-lh-l"><b>기록한 단어</b><span class="k-lh-n num" id="k-count"></span></div>' +
      '<button class="btn sm ' + (S.hide ? 'on' : '') + '" data-action="k-hide">' + icon('eye') + (S.hide ? '뜻 가리기 중' : '뜻 가리기') + '</button></div>';
    html += '<div id="k-list"></div>';
    html += '</div>';

    el.innerHTML = html;

    var input = $('#k-input');
    if (input) {
      input.addEventListener('input', debounce(function () {
        S.q = input.value;
        renderCandidates();
      }, 120));
      input.addEventListener('compositionend', function () {
        S.q = input.value;
        renderCandidates();
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { input.value = ''; S.q = ''; renderCandidates(); }
        if (e.key === 'Enter') {
          e.preventDefault();
          var first = lastCandidates[0];
          if (first) pick(first);
          else openAdd();
        }
      });
      if (S.focusInput) {
        setTimeout(function () {
          input.focus();
          try { input.setSelectionRange(S.caret, S.caret); } catch (e) {}
        }, 40);
      }
    }
    var stageInput = $('#k-stage');
    if (stageInput && !db.lastStage) stageInput.value = '';

    renderCandidates();
    renderStats();
    renderList();
  }

  function prettyDay() {
    var d = new Date();
    var wd = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + wd + '요일 · 구몬 기록';
  }

  function renderStats() {
    var s = summary();
    var pairs = [['#k-st-total', s.total], ['#k-st-today', s.today], ['#k-st-matched', s.matched], ['#k-st-custom', s.custom]];
    pairs.forEach(function (p) {
      var el = $(p[0]);
      if (el) el.textContent = nf(p[1]);
    });
    if (global.JPApp && JPApp.updateChrome) JPApp.updateChrome();
  }

  function syncPillHTML() {
    var label, cls;
    if (!cloudReady()) { label = '이 기기에만 저장'; cls = 'local'; }
    else if (S.syncing) { label = '동기화 중…'; cls = 'sync'; }
    else if (S.cloudError) { label = '동기화 오류'; cls = 'err'; }
    else { label = '동기화됨'; cls = 'cloud'; }
    return '<span class="k-sync ' + cls + '" id="k-sync"><span class="led"></span>' + label + '</span>';
  }
  function renderSyncPill() {
    var el = $('#k-sync');
    if (!el) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = syncPillHTML();
    var nw = tmp.firstChild;
    el.className = nw.className;
    el.innerHTML = nw.innerHTML;
  }

  function filterChips() {
    var html = '<div class="chips">';
    [['all', '구분 전체'], ['matched', '교재 매칭'], ['custom', '구몬 전용']].forEach(function (k) {
      html += '<button class="chip ' + (S.kind === k[0] ? 'on' : '') + '" data-action="k-kind" data-v="' + k[0] + '">' + k[1] + '</button>';
    });
    html += '</div><div class="chips">';
    html += '<button class="chip ' + (S.status === 'all' ? 'on' : '') + '" data-action="k-status" data-v="all">상태 전체</button>';
    ['learning', 'review', 'known'].forEach(function (k) {
      html += '<button class="chip ' + (S.status === k ? 'on' : '') + '" data-action="k-status" data-v="' + k + '">' + STATUS[k].label + '</button>';
    });
    html += '</div><div class="chips">';
    [['all', '날짜 전체'], ['today', '오늘'], ['7', '최근 7일'], ['30', '최근 30일']].forEach(function (k) {
      html += '<button class="chip ' + (S.date === k[0] ? 'on' : '') + '" data-action="k-date" data-v="' + k[0] + '">' + k[1] + '</button>';
    });
    html += '</div>';

    var stages = {};
    db.words.forEach(function (w) { if (w.stage) stages[w.stage] = (stages[w.stage] || 0) + 1; });
    var stageKeys = Object.keys(stages).sort();
    if (stageKeys.length) {
      html += '<div class="chips">';
      html += '<button class="chip ' + (S.stage === 'all' ? 'on' : '') + '" data-action="k-stage" data-v="all">호수 전체</button>';
      stageKeys.slice(0, 12).forEach(function (st) {
        html += '<button class="chip ' + (S.stage === st ? 'on' : '') + '" data-action="k-stage" data-v="' + esc(st) + '">' + esc(st) + ' <span class="c num">' + stages[st] + '</span></button>';
      });
      html += '</div>';
    }
    return html;
  }

  function renderCandidates() {
    var wrap = $('#k-cands');
    var box = $('#k-addbox');
    if (!wrap) return;
    var q = String(S.q || '').trim();
    if (!q) {
      lastCandidates = [];
      wrap.innerHTML = '<div class="k-hint">' + icon('search') +
        '<div><b>단어를 입력해 보세요</b><span>표기(食べる)·읽기(たべる)·뜻(먹다) 어느 쪽으로도 찾아요.</span></div></div>';
      if (box) box.innerHTML = '';
      S.addOpen = false;
      return;
    }
    lastCandidates = findCandidates(q);
    if (!lastCandidates.length) {
      wrap.innerHTML = '<div class="k-none"><b>기존 단어장에 없는 단어예요</b>' +
        '<span>구몬에서 새로 배운 단어면 아래에서 구몬 전용으로 저장하세요.</span></div>';
      if (box) box.innerHTML = addFormHTML();
      S.addOpen = true;
      return;
    }
    var html = '<div class="k-cand-hd"><span>기존 단어장에서 ' + lastCandidates.length + '개 찾았어요</span><span class="dim small">눌러서 기록</span></div>';
    lastCandidates.forEach(function (w) {
      var rec = recordFor(w.book, w.num);
      html += '<button class="k-cand" data-action="k-pick" data-book="' + w.book + '" data-num="' + w.num + '">' +
        '<span class="kc-main"><span class="kc-jp">' + esc(w.jp) + '</span>' +
        '<span class="kc-rd">' + esc(w.rd) + '</span>' +
        '<span class="kc-ko">' + esc(w.ko) + '</span></span>' +
        '<span class="kc-side"><span class="kc-badge">' + bookLabel(w.book) + ' #' + w.num + ' · ' + w.page + '쪽</span>' +
        (rec ? '<span class="kc-hit">이미 기록 · ' + (rec.encounter_count || 1) + '번째</span>' : '<span class="kc-new">새로 기록</span>') +
        '</span></button>';
    });
    wrap.innerHTML = html;
    if (box) {
      box.innerHTML = S.addOpen ? addFormHTML() : '<button class="k-add-link" data-action="k-add-open">찾는 단어가 없어요 · 구몬 전용 새 단어로 저장</button>';
    }
  }

  function addFormHTML() {
    return '<div class="k-add-form">' +
      '<div class="k-af-hd"><b>구몬 전용 새 단어</b><span>기존 단어장에 없는 단어로 저장해요</span></div>' +
      '<div class="k-af-grid">' +
      '<label class="k-field wide"><span>표기</span><input id="k-add-jp" type="text" autocomplete="off" placeholder="예: たべる / 食べる" value="' + esc(S.q || '') + '"></label>' +
      '<label class="k-field"><span>읽기</span><input id="k-add-rd" type="text" autocomplete="off" placeholder="たべる"></label>' +
      '<label class="k-field"><span>뜻</span><input id="k-add-ko" type="text" autocomplete="off" placeholder="먹다"></label>' +
      '<label class="k-field wide"><span>메모</span><input id="k-add-memo" type="text" autocomplete="off" placeholder="예: 구몬 D단계에서 틀림"></label>' +
      '</div>' +
      '<button class="btn primary wide" data-action="k-save-new">' + icon('plus') + '구몬 전용 단어로 저장</button>' +
      '</div>';
  }

  function passes(w) {
    if (S.kind === 'matched' && !w.matched_book) return false;
    if (S.kind === 'custom' && w.matched_book) return false;
    if (S.status !== 'all' && w.status !== S.status) return false;
    if (S.stage !== 'all' && (w.stage || '') !== S.stage) return false;
    if (S.date === 'today' && w.last_seen_at !== todayStr()) return false;
    if (S.date === '7' && String(w.last_seen_at) < addDays(todayStr(), -6)) return false;
    if (S.date === '30' && String(w.last_seen_at) < addDays(todayStr(), -29)) return false;
    return true;
  }

  function renderList() {
    var el = $('#k-list');
    if (!el) return;
    var pool = db.words.filter(passes).slice().sort(sortWords);
    var countEl = $('#k-count');
    if (countEl) countEl.textContent = nf(pool.length) + '개';
    if (!pool.length) {
      el.innerHTML = '<div class="empty"><b>' + (db.words.length ? '이 조건에 맞는 단어가 없어요' : '아직 기록한 단어가 없어요') + '</b>' +
        (db.words.length ? '필터를 바꿔 보세요.' : '위에 오늘 만난 단어를 입력하면 바로 쌓여요.') + '</div>';
      return;
    }
    var shown = pool.slice(0, S.limit);
    var html = '<div class="k-rows">';
    shown.forEach(function (w) {
      var mw = matchedWord(w);
      var jp = mw ? mw.jp : w.jp;
      var rd = mw ? mw.rd : w.rd;
      var ko = mw ? mw.ko : w.ko;
      var hidden = S.hide && !S.revealed[w.id];
      var st = STATUS[w.status] || STATUS.learning;
      html += '<div class="k-row' + (hidden ? ' masked' : '') + '">' +
        '<button class="kr-main" data-action="' + (S.hide ? 'k-reveal' : 'k-open') + '" data-id="' + w.id + '">' +
        '<span class="kr-jp">' + esc(jp) + '</span>' +
        '<span class="kr-mid"><span class="kr-rd">' + esc(rd) + '</span>' +
        '<span class="kr-badges">' +
        (w.matched_book ? '<span class="badge amber">' + bookLabel(w.matched_book) + ' #' + w.matched_num + ' · ' + (mw ? mw.page : '') + '쪽</span>' : '<span class="badge">구몬 전용</span>') +
        (w.stage ? '<span class="badge">' + esc(w.stage) + '</span>' : '') +
        '<span class="badge ' + (st.cls || '') + '">' + st.label + '</span>' +
        '</span></span>' +
        '<span class="kr-right"><span class="kr-ko">' + (hidden ? '•••' : esc(ko)) + '</span>' +
        '<span class="kr-sub"><span class="num">' + (w.encounter_count || 1) + '번째</span> · ' + esc(shortDate(w.last_seen_at)) + '</span></span>' +
        '</button>' +
        '<button class="kr-open" data-action="k-open" data-id="' + w.id + '" aria-label="자세히">' + icon('right') + '</button>' +
        '</div>';
    });
    html += '</div>';
    if (pool.length > shown.length) {
      html += '<button class="btn load-more" data-action="k-more">' + (pool.length - shown.length) + '개 더 보기</button>';
    }
    el.innerHTML = html;
  }

  /* ==========================================================================
     동작
     ======================================================================= */
  function rememberStage(v) {
    if (v === undefined || v === null) return;
    db.lastStage = String(v);
    save();
  }

  function pick(w) {
    var meta = inputs();
    if (meta.stage) rememberStage(meta.stage);
    var date = meta.date || todayStr();
    var rec = recordFor(w.book, w.num);
    var enc = {
      id: uid(), seen_date: date, stage: meta.stage || '',
      memo: meta.memo || '', created_at: iso()
    };

    if (rec) {
      enc.kumon_word_id = rec.id;
      rec.encounters = (rec.encounters || []).concat([enc]).sort(sortEnc);
      rec.encounter_count = (rec.encounter_count || 1) + 1;
      if (String(date) > String(rec.last_seen_at || '')) rec.last_seen_at = date;
      if (meta.stage) rec.stage = meta.stage;
      if (meta.memo) rec.memo = meta.memo;
      rec.updated_at = iso();
      save();
      pushWord(rec).then(function () { return pushEncounter(enc); }).catch(function () {});
      toast('이미 기록된 단어예요 · ' + rec.encounter_count + '번째 만남!');
      resetInput();
      showFilters();
      renderList();
      renderStats();
      rerenderFilters();
      renderSyncPill();
      return rec;
    }

    var word = {
      id: uid(),
      matched_book: w.book, matched_num: w.num,
      jp: w.jp, rd: w.rd, ko: w.ko,
      stage: meta.stage || '', memo: meta.memo || '',
      status: 'learning', encounter_count: 1,
      last_seen_at: date,
      created_at: iso(), updated_at: iso(),
      encounters: []
    };
    enc.kumon_word_id = word.id;
    word.encounters.push(enc);
    db.words.unshift(word);
    save();
    pushWord(word).then(function () { return pushEncounter(enc); }).catch(function () {});
    toast('기록했어요 · ' + bookLabel(w.book) + ' #' + w.num + ' · ' + w.page + '쪽');
    resetInput();
    showFilters();
    renderList();
    renderStats();
    rerenderFilters();
    renderSyncPill();
    return word;
  }

  function saveNew() {
    var meta = inputs();
    var jp = ($('#k-add-jp') || {}).value || '';
    var rd = ($('#k-add-rd') || {}).value || '';
    var ko = ($('#k-add-ko') || {}).value || '';
    var memo = ($('#k-add-memo') || {}).value || meta.memo || '';
    if (!jp.trim()) { toast('표기를 적어 주세요'); return; }
    if (meta.stage) rememberStage(meta.stage);
    var date = meta.date || todayStr();
    var word = {
      id: uid(), matched_book: null, matched_num: null,
      jp: jp.trim(), rd: rd.trim(), ko: ko.trim(),
      stage: meta.stage || '', memo: memo, status: 'learning',
      encounter_count: 1, last_seen_at: date,
      created_at: iso(), updated_at: iso(), encounters: []
    };
    var enc = { id: uid(), kumon_word_id: word.id, seen_date: date, stage: meta.stage || '', memo: memo, created_at: iso() };
    word.encounters.push(enc);
    db.words.unshift(word);
    save();
    pushWord(word).then(function () { return pushEncounter(enc); }).catch(function () {});
    toast('구몬 전용 단어로 저장했어요');
    S.addOpen = false;
    resetInput();
    showFilters();
    renderList();
    renderStats();
    rerenderFilters();
    renderSyncPill();
  }

  function resetInput() {
    S.q = '';
    S.addOpen = false;
    var input = $('#k-input');
    if (input) input.value = '';
    renderCandidates();
  }

  function openDetail(id) {
    var w = wordById(id);
    if (!w) return;
    S.sel = id;
    S.editDetail = false;
    if (!global.JPApp || !JPApp.openSheet) return;
    JPApp.openSheet(detailHTML(w));
  }
  function renderDetail() {
    var w = wordById(S.sel);
    if (!w) return;
    var body = $('#sheet-body');
    if (body && $('#sheet') && !$('#sheet').hidden) body.innerHTML = detailHTML(w);
  }

  function detailHTML(w) {
    var mw = matchedWord(w);
    var jp = mw ? mw.jp : w.jp;
    var rd = mw ? mw.rd : w.rd;
    var ko = mw ? mw.ko : w.ko;
    var st = STATUS[w.status] || STATUS.learning;
    var encs = (w.encounters || []).slice().sort(sortEnc);

    var html = '<div class="k-detail">';
    html += '<div class="spread" style="margin-bottom:6px"><span class="small dim">구몬 단어 상세</span>' +
      '<button class="icon-btn" data-action="close-sheet" aria-label="닫기">' + icon('x') + '</button></div>';

    html += '<div class="kmt-jp">' + esc(jp) + '</div>' +
      '<div class="kmt-rd">' + esc(rd) + '</div>' +
      '<div class="kmt-ko">' + esc(ko) + '</div>';

    html += '<div class="kmt-tags">' +
      (w.matched_book ? '<span class="badge amber">' + bookLabel(w.matched_book) + ' #' + w.matched_num + '</span>' : '<span class="badge">구몬 전용</span>') +
      (mw ? '<span class="badge">p.' + mw.page + ' · ' + esc(mw.lv || '') + '</span>' : '') +
      '<span class="badge ' + (st.cls || '') + '">' + st.label + '</span>' +
      (w.stage ? '<span class="badge">' + esc(w.stage) + '</span>' : '') +
      '<span class="badge">' + (w.encounter_count || 1) + '번째 만남</span>' +
      '</div>';

    if (mw) {
      html += '<button class="kmt-link" data-action="k-open-word" data-key="' + mw.key + '">' +
        icon('book') + '<span><b>기존 단어장에서 보기</b><span>' + bookLabel(mw.book) + ' · ' + esc(mw.category) + ' · p.' + mw.page + '</span></span>' + icon('right') + '</button>';
    }

    html += '<div class="kmt-seg-k">이 단어, 어때요?</div><div class="seg">' +
      '<button class="' + (w.status === 'learning' ? 'on coral' : '') + '" data-action="k-set-status" data-id="' + w.id + '" data-v="learning">모르는 단어</button>' +
      '<button class="' + (w.status === 'review' ? 'on amber' : '') + '" data-action="k-set-status" data-id="' + w.id + '" data-v="review">익히는 중</button>' +
      '<button class="' + (w.status === 'known' ? 'on sage' : '') + '" data-action="k-set-status" data-id="' + w.id + '" data-v="known">외움</button>' +
      '</div>';

    if (S.editDetail) {
      html += '<div class="kmt-edit">' +
        '<label class="k-field"><span>구몬 호수</span><input id="k-d-stage" type="text" value="' + esc(w.stage || '') + '" placeholder="예: D-45"></label>' +
        '<label class="k-field wide"><span>메모</span><input id="k-d-memo" type="text" value="' + esc(w.memo || '') + '" placeholder="메모"></label>' +
        '<div class="kmt-edit-btns"><button class="btn sm ghost" data-action="k-detail-cancel">취소</button>' +
        '<button class="btn sm primary" data-action="k-detail-save" data-id="' + w.id + '">저장</button></div>' +
        '</div>';
    } else {
      html += '<div class="kmt-note"><div class="wn-k"><span>메모</span>' +
        '<button class="add" data-action="k-detail-edit">' + (w.memo ? '고치기' : '+ 쓰기') + '</button></div>' +
        (w.memo ? '<p>' + esc(w.memo) + '</p>' : '<p class="dim">아직 없어요</p>') + '</div>';
    }

    html += '<div class="kmt-enc"><div class="wn-k"><span>만남 기록 ' + encs.length + '회</span>' +
      '<span class="dim small">최근 ' + esc(w.last_seen_at) + '</span></div>' +
      '<div class="kmt-enc-list">';
    encs.slice(0, 12).forEach(function (e) {
      html += '<div class="kmt-enc-row"><span class="num">' + esc(e.seen_date) + '</span>' +
        '<span>' + (e.stage ? esc(e.stage) : '호수 없음') + '</span>' +
        (e.memo ? '<span class="dim">' + esc(e.memo) + '</span>' : '') + '</div>';
    });
    if (!encs.length) html += '<div class="dim small">아직 만남 기록이 없어요</div>';
    html += '</div></div>';

    html += '<div class="kmt-acts">' +
      '<button class="btn" data-action="k-encounter" data-id="' + w.id + '">' + icon('plus') + '오늘 또 만남</button>' +
      '<button class="btn" data-action="k-speak" data-text="' + esc(jp) + '">' + icon('speaker') + '발음</button>' +
      '<button class="btn danger" data-action="k-del" data-id="' + w.id + '">' + icon('trash') + '삭제</button>' +
      '</div>';
    html += '</div>';
    return html;
  }

  function setStatus(id, v) {
    var w = wordById(id);
    if (!w) return;
    w.status = v;
    w.updated_at = iso();
    save();
    pushWord(w).catch(function () {});
    renderList();
    renderDetail();
    renderStats();
    toast(STATUS[v].label + '으로 바꿨어요');
  }

  function addEncounter(id) {
    var w = wordById(id);
    if (!w) return;
    var meta = inputs();
    var date = todayStr();
    var enc = { id: uid(), kumon_word_id: w.id, seen_date: date, stage: (meta.stage || w.stage || ''), memo: '', created_at: iso() };
    w.encounters = (w.encounters || []).concat([enc]).sort(sortEnc);
    w.encounter_count = (w.encounter_count || 1) + 1;
    w.last_seen_at = date;
    w.updated_at = iso();
    save();
    pushWord(w).then(function () { return pushEncounter(enc); }).catch(function () {});
    renderList();
    renderDetail();
    renderStats();
    toast('오늘 만남을 한 번 더 기록했어요 · ' + w.encounter_count + '번째');
  }

  function saveDetail(id) {
    var w = wordById(id);
    if (!w) return;
    var stage = ($('#k-d-stage') || {}).value || '';
    var memo = ($('#k-d-memo') || {}).value || '';
    w.stage = stage;
    w.memo = memo;
    w.updated_at = iso();
    if (stage) rememberStage(stage);
    save();
    pushWord(w).catch(function () {});
    S.editDetail = false;
    renderList();
    renderDetail();
    toast('저장했어요');
  }

  function del(id) {
    var w = wordById(id);
    if (!w) return;
    var title = '이 단어를 지울까요?';
    var body = '만남 기록 ' + (w.encounter_count || 1) + '회도 함께 지워져요.';
    var run = function () {
      db.words = db.words.filter(function (x) { return x.id !== id; });
      save();
      deleteCloud(id);
      if (S.sel === id) { S.sel = null; if (global.JPApp) JPApp.closeSheet(); }
      renderList();
      renderStats();
      renderSyncPill();
      toast('지웠어요');
    };
    if (global.JPApp && JPApp.confirmModal) {
      JPApp.confirmModal(title, body, '지우기').then(function (ok) { if (ok) run(); });
    } else if (window.confirm(title + '\n' + body)) {
      run();
    }
  }

  function reveal(id) {
    S.revealed[id] = !S.revealed[id];
    renderList();
  }

  function toast(msg) {
    if (global.JPApp && JPApp.toast) JPApp.toast(msg);
    else {
      var t = $('#toast');
      if (!t) return;
      t.textContent = msg; t.classList.add('on');
      setTimeout(function () { t.classList.remove('on'); }, 2200);
    }
  }

  function speak(text) {
    if (!text || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'ja-JP'; u.rate = 0.92;
      window.speechSynthesis.speak(u);
    } catch (e) { /* 발음 미지원 기기는 조용히 넘어감 */ }
  }

  /* ==========================================================================
     라우터 연결
     ======================================================================= */
  function action(a, d, el) {
    switch (a) {
      case 'k-clear': resetInput(); break;
      case 'k-pick':
        buildIndex();
        var w = global.Data && Data.byKey[d.book + ':' + d.num];
        if (w) pick(w);
        break;
      case 'k-add-open':
        S.addOpen = true;
        var box = $('#k-addbox');
        if (box) box.innerHTML = addFormHTML();
        var jpInput = $('#k-add-jp');
        if (jpInput) setTimeout(function () { jpInput.focus(); }, 30);
        break;
      case 'k-save-new': saveNew(); break;
      case 'k-kind': S.kind = d.v; S.limit = 60; rerenderFilters(); renderList(); break;
      case 'k-status': S.status = d.v; S.limit = 60; rerenderFilters(); renderList(); break;
      case 'k-date': S.date = d.v; S.limit = 60; rerenderFilters(); renderList(); break;
      case 'k-stage': S.stage = d.v; S.limit = 60; rerenderFilters(); renderList(); break;
      case 'k-hide':
        S.hide = !S.hide;
        S.revealed = {};
        var body = $('#screen-kumon');
        if (body) {
          var btn = $('[data-action="k-hide"]', body);
          if (btn) {
            btn.classList.toggle('on', S.hide);
            btn.innerHTML = icon('eye') + (S.hide ? '뜻 가리기 중' : '뜻 가리기');
          }
        }
        renderList();
        break;
      case 'k-reveal': reveal(d.id); break;
      case 'k-open': openDetail(d.id); break;
      case 'k-more': S.limit += 60; renderList(); break;
      case 'k-set-status': setStatus(d.id, d.v); break;
      case 'k-encounter': addEncounter(d.id); break;
      case 'k-speak': speak(d.text); break;
      case 'k-detail-edit': S.editDetail = true; renderDetail(); break;
      case 'k-detail-cancel': S.editDetail = false; renderDetail(); break;
      case 'k-detail-save': saveDetail(d.id); break;
      case 'k-del': del(d.id); break;
      case 'k-open-word':
        if (global.JPApp) {
          JPApp.closeSheet();
          setTimeout(function () { JPApp.selectWord(d.key); }, 60);
        }
        break;
      default: break;
    }
  }
  function showFilters() {
    var f = $('#screen-kumon .k-filters');
    if (f) f.hidden = false;
  }
  function rerenderFilters() {
    var wrap = $('#screen-kumon .k-filters');
    if (wrap) wrap.innerHTML = filterChips();
  }

  function summary() {
    var today = todayStr();
    return {
      total: db.words.length,
      today: db.words.filter(function (w) { return w.last_seen_at === today; }).length,
      matched: db.words.filter(function (w) { return !!w.matched_book; }).length,
      custom: db.words.filter(function (w) { return !w.matched_book; }).length
    };
  }
  function progressInfo(id) {
    if (id !== 'kumon') return null;
    var known = db.words.filter(function (w) { return w.status === 'known'; }).length;
    return { done: known, total: Math.max(db.words.length, 1), label: '구몬 · 외운 단어 ' + known + '개' };
  }

  load();

  global.AppKumon = {
    screen: screen,
    action: action,
    summary: summary,
    progressInfo: progressInfo,
    pull: cloudPull,
    words: function () { return db.words; }
  };
})(window);
