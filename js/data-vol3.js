/* ============================================================================
   3권 한자 데이터 — 한자 2,209자 · 부록 퀴즈 168문항 · 강희부수 214 · 숙자훈 40
   ----------------------------------------------------------------------------
   · 로컬 개발: data/vol3-hanja.json (배포 시 제외, .gitignore)
   · 배포: 로그인 후 Supabase `kanji_entries` / `kanji_quizzes` /
     `kanji_radicals` / `kanji_jukujikun` 테이블에서 내려받습니다.
   ========================================================================== */
(function (global) {
  'use strict';

  function arr(v) {
    if (v === null || v === undefined) return [];
    if (Array.isArray(v)) return v;
    if (typeof v === 'string') {
      var t = v.trim();
      if (!t) return [];
      if (t.charAt(0) === '[' || t.charAt(0) === '{') {
        try {
          var p = JSON.parse(t);
          if (Array.isArray(p)) return p;
          if (p && typeof p === 'object') return Object.keys(p).map(function (k) { return p[k]; });
          return [];
        } catch (e) { /* 아래 PostgreSQL 배열 표기 처리 */ }
      }
      if (t.charAt(0) === '{' && t.charAt(t.length - 1) === '}') {
        return t.slice(1, -1).split(',').map(function (x) { return x.replace(/^"|"$/g, '').trim(); }).filter(Boolean);
      }
      return [v];
    }
    return [v];
  }
  function str(v) { return v === null || v === undefined ? '' : String(v); }
  function num(v) { var n = parseInt(v, 10); return isNaN(n) ? 0 : n; }
  function kata2hira(s) {
    return String(s || '').replace(/[\u30A1-\u30F6]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0x60);
    });
  }
  function compact(s) {
    return kata2hira(String(s || ''))
      .replace(/[\s\u3000・·,，、.。()（）\[\]「」『』~〜\-–—/.]/g, '')
      .toLowerCase();
  }

  var LEVEL_ORDER = ['N5', 'N4', 'N3', 'N2', 'N1', 'N1 추가'];
  var QUIZ_ORDER = ['appendix4-reading', 'appendix7-real', 'appendix7-extended', 'appendix3-counters'];
  var QUIZ_TITLE = {
    'appendix4-reading': '부록 4 · 급수별 읽기 점검',
    'appendix7-real': '부록 7 · 실전 읽기·표기',
    'appendix7-extended': '부록 7 · 유형 확장',
    'appendix3-counters': '부록 3 · 숫자·조수사'
  };
  var QUIZ_DESC = {
    'appendix4-reading': '대표 단어의 읽기와 뜻을 확인해요',
    'appendix7-real': '실제 시험처럼 읽기·표기를 골라요',
    'appendix7-extended': '단어의 성립·문맥 규정·유의 표현·용법',
    'appendix3-counters': '날짜·개수 읽기'
  };

  function entry(r) {
    var e = {
      num: num(r.num),
      levelNum: num(r.level_num),
      kanji: str(r.kanji),
      level: str(r.level),
      strokes: num(r.strokes),
      on: str(r.on_reading !== undefined ? r.on_reading : r.on),
      kun: str(r.kun_reading !== undefined ? r.kun_reading : r.kun),
      meaning: str(r.meaning),
      word: str(r.word),
      wordReading: str(r.word_reading),
      wordMeaning: str(r.word_meaning),
      caution: str(r.caution),
      shape: str(r.shape),
      radical: str(r.radical),
      radicalName: str(r.radical_name),
      radicalText: str(r.radical_text),
      selfRadical: str(r.self_radical),
      hint: str(r.hint),
      page: num(r.page)
    };
    e._hay = compact([
      e.kanji, e.on, e.kun, e.meaning, e.word, e.wordReading, e.wordMeaning,
      e.radical, e.radicalName, e.radicalText, e.level, e.num, e.strokes, e.page
    ].join(' '));
    return e;
  }

  function quiz(r) {
    var q = {
      set: str(r.set || r.set_id),
      level: str(r.level),
      num: num(r.num),
      type: str(r.type || 'multiple_choice'),
      kind: str(r.kind),
      question: str(r.question),
      choices: arr(r.choices).map(str),
      answerIndex: num(r.answer_index),
      answerText: str(r.answer_text),
      answerReading: str(r.answer_reading),
      answerMeaning: str(r.answer_meaning),
      answerWord: str(r.answer_word),
      explanation: str(r.explanation),
      page: num(r.page)
    };
    q.id = q.set + '#' + q.num;
    return q;
  }

  var KanjiData = {
    state: 'idle',
    error: '',
    source: '',
    entries: [],
    byNum: {},
    quizzes: [],
    bySet: {},
    radicals: [],
    jukujikun: [],
    sets: [],

    load: async function () {
      if (this.state === 'ready' || this.state === 'loading') return this;
      this.state = 'loading';
      this.error = '';
      try {
        var res = await fetch('data/vol3-hanja.json', { cache: 'no-cache' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        var raw = await res.json();
        if (raw && typeof raw === 'string') raw = JSON.parse(raw);
        this.build(raw);
        this.source = 'bundle';
        this.state = 'ready';
        return this;
      } catch (e) {
        if (global.SB && SB.configured && SB.signedIn) {
          try {
            var cloud = await this.loadCloud();
            this.build(cloud);
            this.source = 'supabase';
            this.state = 'ready';
            return this;
          } catch (e2) {
            this.state = 'error';
            this.error = '3권 한자 데이터를 서버에서 불러오지 못했어요. (' + (e2.message || e2) + ')';
            return this;
          }
        }
        this.state = 'locked';
        return this;
      }
    },

    loadCloud: async function () {
      var e = await SB.selectAll('kanji_entries', 'select=*&order=num.asc', 1000);
      var q = await SB.selectAll('kanji_quizzes', 'select=*&order=set_id.asc,num.asc', 1000);
      var r = await SB.selectAll('kanji_radicals', 'select=*&order=num.asc', 500);
      var j = await SB.selectAll('kanji_jukujikun', 'select=*&order=num.asc', 500);
      return { entries: e || [], quizzes: q || [], radicals: r || [], jukujikun: j || [] };
    },

    build: function (raw) {
      raw = raw || {};
      var entries = [];
      var byNum = {};
      arr(raw.entries).forEach(function (r) {
        var e = entry(r);
        if (!e.kanji) return;
        entries.push(e);
        byNum[e.num] = e;
      });
      entries.sort(function (a, b) { return a.num - b.num; });

      var quizzes = arr(raw.quizzes).map(quiz);
      var bySet = {};
      quizzes.forEach(function (q) { (bySet[q.set] = bySet[q.set] || []).push(q); });
      Object.keys(bySet).forEach(function (k) {
        bySet[k].sort(function (a, b) { return a.num - b.num; });
      });

      var sets = QUIZ_ORDER.filter(function (id) { return bySet[id]; }).map(function (id) {
        return {
          id: id,
          title: QUIZ_TITLE[id] || id,
          desc: QUIZ_DESC[id] || '',
          count: bySet[id].length,
          kinds: bySet[id].reduce(function (acc, q) { if (q.kind && acc.indexOf(q.kind) === -1) acc.push(q.kind); return acc; }, [])
        };
      });
      Object.keys(bySet).forEach(function (id) {
        if (QUIZ_ORDER.indexOf(id) !== -1) return;
        sets.push({ id: id, title: id, desc: '', count: bySet[id].length, kinds: [] });
      });

      var radicals = arr(raw.radicals).map(function (r) {
        return { num: num(r.num), radical: str(r.radical), name: str(r.name), page: num(r.page) };
      }).sort(function (a, b) { return a.num - b.num; });

      var jukujikun = arr(raw.jukujikun).map(function (r, i) {
        return { num: i + 1, word: str(r.word), reading: str(r.reading), meaning: str(r.meaning), page: num(r.page) };
      });

      this.entries = entries;
      this.byNum = byNum;
      this.quizzes = quizzes;
      this.bySet = bySet;
      this.sets = sets;
      this.radicals = radicals;
      this.jukujikun = jukujikun;
      return this;
    },

    entry: function (n) { return this.byNum[num(n)] || null; },
    setQuizzes: function (id) { return (this.bySet[id] || []).slice(); },
    levelOptions: function () {
      var c = {};
      this.entries.forEach(function (e) { c[e.level] = (c[e.level] || 0) + 1; });
      var out = [{ id: 'all', label: '전체', count: this.entries.length }];
      LEVEL_ORDER.forEach(function (l) { out.push({ id: l, label: l, count: c[l] || 0 }); });
      Object.keys(c).forEach(function (l) { if (LEVEL_ORDER.indexOf(l) === -1) out.push({ id: l, label: l, count: c[l] }); });
      return out;
    },
    radicalOptions: function () {
      var c = {};
      this.entries.forEach(function (e) { if (e.radical) c[e.radical] = (c[e.radical] || 0) + 1; });
      return [{ id: 'all', label: '부수 전체', count: this.entries.length }].concat(
        this.radicals.filter(function (r) { return c[r.radical]; }).map(function (r) {
          return { id: r.radical, label: r.radical + ' ' + r.name, count: c[r.radical] };
        })
      );
    },

    match: function (e, tokens) {
      for (var i = 0; i < tokens.length; i++) {
        var t = tokens[i];
        if (!t) continue;
        if (/^\d+$/.test(t)) {
          var n = parseInt(t, 10);
          if (e.num !== n && e.page !== n && e.strokes !== n) return false;
          continue;
        }
        if (e._hay.indexOf(compact(t)) === -1) return false;
      }
      return true;
    },

    filter: function (opts) {
      opts = opts || {};
      var q = str(opts.q).trim();
      var tokens = q ? q.split(/\s+/).filter(Boolean) : [];
      return this.entries.filter(function (e) {
        if (opts.level && opts.level !== 'all' && e.level !== opts.level) return false;
        if (opts.radical && opts.radical !== 'all' && e.radical !== opts.radical) return false;
        if (tokens.length && !KanjiData.match(e, tokens)) return false;
        return true;
      });
    }
  };

  global.KanjiData = KanjiData;
})(window);
