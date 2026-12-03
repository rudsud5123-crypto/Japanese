/* ============================================================================
   단어 데이터 — 10,341개 로딩·색인·검색·분류
   ----------------------------------------------------------------------------
   · data/words-all.json 을 직접 읽습니다(공개 배포에서는 이 파일을 빼고
     로그인 후 Supabase `words` 테이블에서 받아오도록 자동 전환됩니다).
   · 급수는 교재 표기를 기준으로 붙입니다:
       1-2권 → N2, 1-3권 → N1
       1-1권 → 분류명에 N4/N3 표기가 있으면 그 급수,
               없으면 앞부분 기초 분류 = N5, 'JLPT 빈출 기출' 구간 = N4,
               이후 확장 구간 = N3  (교재 구성 순서 기반 추정)
   ========================================================================== */
(function (global) {
  'use strict';

  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';

  function kata2hira(s) {
    return String(s || '').replace(/[\u30A1-\u30F6]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0x60);
    });
  }
  function normJP(s) {
    return kata2hira(String(s || ''))
      .replace(/[\s\u3000・,、.。()（）「」『』]/g, '')
      .toLowerCase();
  }
  function normKR(s) {
    return String(s || '')
      .replace(/[\s\u3000,，、.。()（）\[\]·\/~\-–—]/g, '')
      .toLowerCase();
  }
  function chosung(s) {
    var out = '';
    var str = String(s || '');
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) out += CHO[Math.floor((c - 0xAC00) / 588)];
      else out += str.charAt(i);
    }
    return out;
  }
  function isChosungOnly(s) {
    return /^[\u3131-\u314E]+$/.test(s);
  }

  var BOOKS = {
    'vol1-1': { id: 'vol1-1', label: '1-1권', sub: 'N5·N4·N3', name: '분류별 단어장 1-1' },
    'vol1-2': { id: 'vol1-2', label: '1-2권', sub: 'N2', name: '분류별 단어장 1-2' },
    'vol1-3': { id: 'vol1-3', label: '1-3권', sub: 'N1', name: '분류별 단어장 1-3' }
  };
  var BOOK_ORDER = ['vol1-1', 'vol1-2', 'vol1-3'];
  var LEVELS = [
    { id: 'N5', label: 'N5', desc: '입문' },
    { id: 'N4', label: 'N4', desc: '초급' },
    { id: 'N3', label: 'N3', desc: '중급' },
    { id: 'N2', label: 'N2', desc: '중상급' },
    { id: 'N1', label: 'N1', desc: '고급' }
  ];

  function levelFromName(name) {
    var m = String(name || '').match(/N([1-5])/);
    return m ? 'N' + m[1] : null;
  }

  var Data = {
    words: [],
    byKey: {},
    books: [],
    sections: [],
    sectionsByBook: {},
    state: 'idle',
    error: '',
    source: '',

    load: async function () {
      this.state = 'loading';
      var raw = null;
      var source = '';
      try {
        var res = await fetch('data/words-all.json', { cache: 'no-cache' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        raw = await res.json();
        source = 'bundle';
      } catch (e) {
        /* 공개 배포에서 데이터 파일을 뺀 경우 → 로그인 후 Supabase에서 */
        if (global.SB && SB.configured && SB.signedIn) {
          try {
            raw = await Store.loadWordsFromCloud();
            source = 'supabase';
          } catch (e2) {
            this.state = 'error';
            this.error = '단어 데이터를 불러오지 못했어요. (' + (e2.message || e2) + ')';
            return this;
          }
        } else {
          this.state = 'error';
          this.error = '단어 데이터 파일(data/words-all.json)이 없습니다. Supabase에 로그인하면 서버에서 불러옵니다.';
          return this;
        }
      }
      if (!Array.isArray(raw) || !raw.length) {
        this.state = 'error';
        this.error = '단어 데이터 형식이 올바르지 않습니다.';
        return this;
      }
      this.build(raw);
      this.state = 'ready';
      this.source = source;
      return this;
    },

    build: function (rows) {
      var words = [];
      var byKey = {};
      var sections = [];
      var sectionsByBook = { 'vol1-1': [], 'vol1-2': [], 'vol1-3': [] };
      var bookCount = { 'vol1-1': 0, 'vol1-2': 0, 'vol1-3': 0 };
      var current = null;
      var bookIdx = { 'vol1-1': 0, 'vol1-2': 0, 'vol1-3': 0 };

      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var book = r.book || r.book_id || 'vol1-1';
        var num = parseInt(r.num, 10);
        var word = {
          book: book,
          num: num,
          jp: r.jp || r.word || '',
          rd: r.rd || r.reading || '',
          pr: r.pr || r.pron || '',
          ko: r.ko || r.mean || '',
          bigo: r.bigo || r.note || '',
          pos: r.pos || '',
          category: r.category || r.section || '',
          page: parseInt(r.page, 10) || 0
        };
        word.key = book + ':' + num;
        word._jp = normJP(word.jp);
        word._rd = normJP(word.rd);
        word._pr = normKR(word.pr);
        word._ko = normKR(word.ko);
        word._cho = chosung(word.ko);

        if (!current || current.book !== book || current.category !== word.category) {
          var bi = bookIdx[book] || 0;
          var lv = levelFromName(word.category);
          if (!lv) {
            if (book === 'vol1-2') lv = 'N2';
            else if (book === 'vol1-3') lv = 'N1';
            else lv = bi <= 15 ? 'N5' : (bi <= 18 ? 'N4' : 'N3');
          }
          current = {
            id: book + ':' + num,
            book: book,
            category: word.category,
            short: word.category.replace(/\s*단어$/, ''),
            level: lv,
            start: num,
            end: num,
            count: 0,
            pages: [],
            firstPage: word.page
          };
          sections.push(current);
          (sectionsByBook[book] = sectionsByBook[book] || []).push(current);
          bookIdx[book] = bi + 1;
        }
        current.end = num;
        current.count++;
        if (current.pages.indexOf(word.page) === -1) current.pages.push(word.page);
        word.section = current.id;
        word.secIdx = sections.length - 1;
        word.lv = current.level;

        words.push(word);
        byKey[word.key] = word;
        bookCount[book] = (bookCount[book] || 0) + 1;
      }

      this.words = words;
      this.byKey = byKey;
      this.sections = sections;
      this.sectionsByBook = sectionsByBook;
      this.books = BOOK_ORDER.map(function (id) {
        return {
          id: id,
          label: BOOKS[id].label,
          sub: BOOKS[id].sub,
          name: BOOKS[id].name,
          count: bookCount[id] || 0
        };
      });
      this._resetIndexes();
    },

    _resetIndexes: function () {
      this._levelCount = {};
      this._posCount = {};
      this._bookCount = {};
      for (var i = 0; i < this.words.length; i++) {
        var w = this.words[i];
        this._levelCount[w.lv] = (this._levelCount[w.lv] || 0) + 1;
        this._posCount[w.pos] = (this._posCount[w.pos] || 0) + 1;
        this._bookCount[w.book] = (this._bookCount[w.book] || 0) + 1;
      }
    },

    get: function (key) { return this.byKey[key] || null; },
    getBy: function (book, num) { return this.byKey[book + ':' + num] || null; },
    section: function (id) {
      for (var i = 0; i < this.sections.length; i++) if (this.sections[i].id === id) return this.sections[i];
      return null;
    },
    sectionWords: function (sec) {
      if (!sec) return [];
      var out = [];
      for (var i = sec.start; i <= sec.end; i++) {
        var w = this.byKey[sec.book + ':' + i];
        if (w) out.push(w);
      }
      return out;
    },
    levelCounts: function () {
      var c = this._levelCount || {};
      return LEVELS.map(function (l) { return { id: l.id, label: l.label, desc: l.desc, count: c[l.id] || 0 }; });
    },
    posCounts: function () {
      var c = this._posCount || {};
      return Object.keys(c).map(function (p) { return { pos: p, count: c[p] }; })
        .sort(function (a, b) { return b.count - a.count; });
    },
    bookCounts: function () {
      var c = this._bookCount || {};
      return BOOK_ORDER.map(function (id) { return { id: id, count: c[id] || 0 }; });
    },

    /* 품사 대분류 */
    posGroup: function (pos) {
      var p = String(pos || '');
      if (p.indexOf('명사') === 0) return 'noun';
      if (p.indexOf('동사') === 0) return 'verb';
      if (p.indexOf('형용사') !== -1) return 'adj';
      if (p.indexOf('부사') === 0 || p.indexOf('접속사') === 0 || p.indexOf('연체사') === 0 || p.indexOf('의문사') === 0) return 'adv';
      if (p.indexOf('표현') === 0 || p.indexOf('가나어') === 0 || p.indexOf('외래어') === 0) return 'expr';
      return 'etc';
    },

    /* ---------- 검색 ---------- */
    match: function (w, tokens) {
      for (var i = 0; i < tokens.length; i++) {
        var t = tokens[i];
        if (!t) continue;
        var hit = false;
        if (/^\d+$/.test(t)) {
          hit = (w.num === parseInt(t, 10));
          if (!hit && w.page === parseInt(t, 10) && t.length <= 3) hit = true;
        } else if (/^\d+\s*쪽$/.test(t)) {
          hit = w.page === parseInt(t, 10);
        } else if (/^p\.?\d+$/i.test(t)) {
          hit = w.page === parseInt(t.replace(/[^0-9]/g, ''), 10);
        } else if (isChosungOnly(t)) {
          hit = w._cho.indexOf(t) !== -1;
        } else {
          var nk = normKR(t);
          var nj = normJP(t);
          if (nj && (w._jp.indexOf(nj) !== -1 || w._rd.indexOf(nj) !== -1)) hit = true;
          if (!hit && nk && (w._pr.indexOf(nk) !== -1 || w._ko.indexOf(nk) !== -1)) hit = true;
          if (!hit && new RegExp('^' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$').test(String(w.num))) hit = true;
        }
        if (!hit) return false;
      }
      return true;
    },

    search: function (query, options) {
      options = options || {};
      var q = String(query || '').trim();
      var tokens = q.split(/\s+/).filter(Boolean);
      var pool = options.pool || this.words;
      if (!tokens.length) return pool.slice();

      var results = [];
      for (var i = 0; i < pool.length; i++) {
        var w = pool[i];
        if (!this.match(w, tokens)) continue;
        var score = 4;
        var first = tokens[0];
        var nk = normKR(first), nj = normJP(first);
        if (/^\d+$/.test(first) && w.num === parseInt(first, 10)) score = 0;
        else if (w._jp === nj || w._pr === nk || w._ko === nk || w._rd === nj) score = 0;
        else if (w._jp.indexOf(nj) === 0 || w._ko.indexOf(nk) === 0) score = 1;
        else if (w._jp.indexOf(nj) !== -1 || w._ko.indexOf(nk) !== -1) score = 2;
        else if (w._rd.indexOf(nj) !== -1 || w._pr.indexOf(nk) !== -1) score = 3;
        results.push({ w: w, s: score });
      }
      results.sort(function (a, b) { return a.s - b.s || a.w.num - b.w.num; });
      return results.map(function (r) { return r.w; });
    },

    /* ---------- 필터 ---------- */
    filter: function (opts) {
      opts = opts || {};
      var out = this.words;
      if (opts.book && opts.book !== 'all') out = out.filter(function (w) { return w.book === opts.book; });
      if (opts.section) { var sec = this.section(opts.section); if (sec) out = out.filter(function (w) { return w.section === sec.id; }); }
      if (opts.level && opts.level !== 'all') out = out.filter(function (w) { return w.lv === opts.level; });
      if (opts.pos && opts.pos !== 'all') {
        var g = opts.pos;
        out = out.filter(function (w) { return this.posGroup(w.pos) === g; }.bind(this));
      }
      if (opts.posExact) out = out.filter(function (w) { return w.pos === opts.posExact; });
      if (opts.onlyBookmark) out = out.filter(function (w) { return Store.isBookmarked(w.key); });
      return out;
    },

    /* ---------- 무작위(퀴즈) ---------- */
    sample: function (pool, n, exclude) {
      exclude = exclude || {};
      var arr = pool.filter(function (w) { return !exclude[w.key]; });
      if (arr.length <= n) return arr.slice();
      var copy = arr.slice();
      var out = [];
      while (out.length < n && copy.length) {
        var i = Math.floor(Math.random() * copy.length);
        out.push(copy.splice(i, 1)[0]);
      }
      return out;
    },

    /* ---------- 오답 보기 ---------- */
    meaningDistractors: function (word, n) {
      var out = [];
      var pool = this.words;
      var guard = 0;
      while (out.length < n && guard < 400) {
        guard++;
        var cand = pool[Math.floor(Math.random() * pool.length)];
        if (cand.key === word.key) continue;
        if (cand.ko === word.ko) continue;
        if (cand.pos !== word.pos && Math.random() < 0.6) continue;
        if (out.some(function (x) { return x.ko === cand.ko; })) continue;
        out.push(cand);
      }
      while (out.length < n) {
        var any = pool[Math.floor(Math.random() * pool.length)];
        if (any.key !== word.key && !out.some(function (x) { return x.ko === any.ko; })) out.push(any);
      }
      return out;
    }
  };

  global.Data = Data;
})(window);
