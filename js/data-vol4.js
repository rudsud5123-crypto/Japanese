/* ============================================================================
   4권 독해 데이터 — 지문 240편(본편 190 · 보충 36 · 모의고사 14) · 문제 669문항
   ----------------------------------------------------------------------------
   · 로컬 개발: data/vol4-dokhae.json (배포 시 제외, .gitignore)
   · 배포: 로그인 후 Supabase `dokhae_passages` / `dokhae_questions` /
     `dokhae_guides` 테이블에서 내려받습니다(anon 차단, authenticated만).
   · 비로그인 상태(SB.configured && !SB.signedIn)에서는 매직링크 화면만 보여 주고
     교재 데이터를 읽지 않습니다. (localhost 는 번들 JSON 으로 개발)
   ========================================================================== */
(function (global) {
  'use strict';

  function arr(v) {
    if (v === null || v === undefined) return [];
    if (Array.isArray(v)) return v;
    if (typeof v === 'string') {
      var t = v.trim();
      if (!t) return [];
      if (t.charAt(0) === '[') {
        try {
          var a = JSON.parse(t);
          if (Array.isArray(a)) return a;
        } catch (e) { /* 아래에서 빈 배열 */ }
      }
      if (t.charAt(0) === '{') {
        try {
          var o = JSON.parse(t);
          if (Array.isArray(o)) return o;
          if (o && typeof o === 'object') return Object.keys(o).map(function (k) { return o[k]; });
        } catch (e2) { /* PostgreSQL 배열 표기 {a,b} */ }
        if (t.charAt(t.length - 1) === '}') {
          return t.slice(1, -1).split(',').map(function (x) { return x.replace(/^"|"$/g, '').trim(); }).filter(Boolean);
        }
      }
      return [];
    }
    if (typeof v === 'object') return Object.keys(v).map(function (k) { return v[k]; });
    return [];
  }
  function str(v) { return v === null || v === undefined ? '' : String(v); }
  function num(v) { var n = parseInt(v, 10); return isNaN(n) ? 0 : n; }
  function isLocalDev() {
    var h = (global.location && location.hostname) || '';
    return h === '127.0.0.1' || h === 'localhost' || h === '::1' || h === '';
  }
  function gateActive() {
    return !!(global.SB && SB.configured && !SB.signedIn && !isLocalDev());
  }
  function kata2hira(s) {
    return String(s || '').replace(/[\u30A1-\u30F6]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0x60);
    });
  }
  function compact(s) {
    return kata2hira(String(s || ''))
      .replace(/[\s\u3000・·,，、.。()（）\[\]「」『』~〜\-–—/]/g, '')
      .toLowerCase();
  }
  function pagesLabel(pages) {
    var p = arr(pages).map(num).filter(Boolean);
    if (!p.length) return '';
    p.sort(function (a, b) { return a - b; });
    if (p.length === 1) return 'p.' + p[0];
    return 'p.' + p[0] + '~' + p[p.length - 1];
  }
  function levelShort(level) {
    var m = String(level || '').match(/N[1-5]/);
    return m ? m[0] : '공통';
  }
  function typeLabel(info) {
    var s = str(info).trim();
    if (!s) return '';
    var m = s.match(/^유형\s*:\s*([^·]+)/);
    if (m) return m[1].trim();
    if (s.indexOf('제한 시간') === 0) return '모의고사';
    if (s.indexOf('답') === 0) return '';
    if (s.indexOf('조건') === 0) return '정보 검색';
    return s.split('·')[0].trim();
  }
  function kindLabel(kind) {
    return kind === 'main' ? '본편' : kind === 'mock' ? '모의고사' : kind === 'supplement' ? '보충' : kind;
  }

  var LEVEL_ORDER = ['N5', 'N4', 'N3', 'N2', 'N1', '공통'];

  var DokhaeData = {
    state: 'idle',
    error: '',
    source: '',
    passages: [],
    byId: {},
    guides: [],
    kinds: [],
    levels: [],
    types: [],
    _counts: null,

    load: async function () {
      if (this.state === 'ready' || this.state === 'loading') return this;
      if (gateActive()) { this.state = 'locked'; return this; }
      this.state = 'loading';
      this.error = '';
      try {
        var res = await fetch('data/vol4-dokhae.json', { cache: 'no-cache' });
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
            this.error = '4권 독해 데이터를 서버에서 불러오지 못했어요. (' + (e2.message || e2) + ')';
            return this;
          }
        }
        this.state = 'locked';
        return this;
      }
    },

    loadCloud: async function () {
      var pRows = await SB.selectAll('dokhae_passages', 'select=*&order=ord.asc', 500);
      var qRows = await SB.selectAll('dokhae_questions', 'select=*&order=passage_id.asc,num.asc', 1000);
      var gRows = await SB.selectAll('dokhae_guides', 'select=*&order=ord.asc', 200);
      var byPassage = {};
      (qRows || []).forEach(function (r) {
        var pid = num(r.passage_id);
        (byPassage[pid] = byPassage[pid] || []).push({
          num: num(r.num), question: str(r.question), choices: arr(r.choices),
          answer_index: num(r.answer_index), answer_text: str(r.answer_text),
          explanation: str(r.explanation), page: num(r.page)
        });
      });
      return {
        passages: (pRows || []).map(function (r) {
          return {
            id: num(r.id), key: str(r.key), kind: str(r.kind), num: r.num === null ? null : num(r.num),
            title: str(r.title), level: str(r.level), type_info: str(r.type_info),
            condition: str(r.condition),
            pages: arr(r.pages), passage: arr(r.passage), tables: arr(r.tables),
            guide: str(r.guide), explanation: str(r.explanation),
            translations: arr(r.translations), questions: byPassage[num(r.id)] || []
          };
        }),
        guides: (gRows || []).map(function (r) {
          return { id: num(r.id), title: str(r.title), pages: arr(r.pages), text: str(r.text), tables: arr(r.tables) };
        })
      };
    },

    build: function (raw) {
      raw = raw || {};
      var passages = [];
      var byId = {};
      arr(raw.passages).forEach(function (r, i) {
        var pages = arr(r.pages).map(num).filter(Boolean);
        var qs = arr(r.questions).map(function (q) {
          return {
            num: num(q.num), question: str(q.question), choices: arr(q.choices).map(str),
            answer_index: num(q.answer_index), answer_text: str(q.answer_text),
            explanation: str(q.explanation), page: num(q.page)
          };
        });
        /* 보충·모의 일부 지문은 type_info 자리에 답·조건·제한 시간 메모가 들어 있습니다.
           그대로 유형처럼 보이면 답이 새므로 뜻에 맞는 자리로 옮깁니다. */
        var ti = str(r.type_info).trim();
        var explanation = str(r.explanation);
        var condition = '';
        if (/^답\s*:/.test(ti)) {
          /* 답 메모가 해설보다 온전합니다(일부 해설은 답 문장 뒤만 잘려 있음). */
          explanation = ti.replace(/^답\s*:\s*/, '');
          ti = '';
        } else if (/^조건\s*:/.test(ti)) {
          condition = ti.replace(/^조건\s*:\s*/, '');
          ti = '';
        } else if (/^제한 시간\s*:/.test(ti)) {
          condition = ti;
          ti = '';
        }
        var p = {
          id: num(r.id !== undefined ? r.id : r.passage_id),
          key: str(r.key || r.id),
          kind: str(r.kind || 'main'),
          num: r.num === null || r.num === undefined ? null : num(r.num),
          title: str(r.title),
          level: str(r.level),
          levelShort: levelShort(r.level),
          typeInfo: ti,
          typeLabel: typeLabel(ti),
          condition: condition,
          pages: pages,
          paras: arr(r.passage).map(function (x) { return typeof x === 'string' ? x : (x && (x.text || x.jp)) || ''; }).filter(Boolean),
          tables: arr(r.tables),
          guide: str(r.guide),
          explanation: explanation,
          translations: arr(r.translations).map(function (t) {
            return { jp: str(t && t.jp), reading: str(t && (t.reading_ko || t.reading)), ko: str(t && t.ko) };
          }).filter(function (t) { return t.jp || t.ko; }),
          questions: qs,
          ord: i
        };
        p.pageLabel = pagesLabel(pages);
        p.kindLabel = kindLabel(p.kind);
        p._hay = compact([
          p.id, p.title, p.level, p.typeInfo, p.condition, p.guide, p.explanation,
          p.paras.join(' '),
          p.translations.map(function (t) { return t.jp + ' ' + t.ko + ' ' + t.reading; }).join(' '),
          p.questions.map(function (q) { return q.question + ' ' + q.choices.join(' '); }).join(' ')
        ].join(' '));
        passages.push(p);
        byId[p.id] = p;
      });

      var kinds = [];
      var kCount = {};
      var levels = [];
      var lCount = {};
      var types = [];
      var tCount = {};
      passages.forEach(function (p) {
        if (!kCount[p.kind]) { kCount[p.kind] = 0; kinds.push(p.kind); }
        kCount[p.kind]++;
        if (!lCount[p.levelShort]) { lCount[p.levelShort] = 0; levels.push(p.levelShort); }
        lCount[p.levelShort]++;
        if (p.typeLabel) {
          if (!tCount[p.typeLabel]) { tCount[p.typeLabel] = 0; types.push(p.typeLabel); }
          tCount[p.typeLabel]++;
        }
      });

      this.passages = passages;
      this.byId = byId;
      this.kinds = ['main', 'mock', 'supplement'].filter(function (k) { return kCount[k]; })
        .map(function (k) { return { id: k, label: kindLabel(k), count: kCount[k] }; });
      this.levels = LEVEL_ORDER.filter(function (l) { return lCount[l]; })
        .map(function (l) { return { id: l, label: l, count: lCount[l] }; });
      this.types = types.map(function (t) { return { id: t, label: t, count: tCount[t] }; });
      this._counts = {
        passages: passages.length,
        questions: passages.reduce(function (a, p) { return a + p.questions.length; }, 0),
        main: kCount.main || 0, mock: kCount.mock || 0, supplement: kCount.supplement || 0
      };
      this.guides = arr(raw.guides).map(function (g, i) {
        return {
          id: i + 1, title: str(g.title), pages: arr(g.pages).map(num).filter(Boolean),
          text: str(g.text), tables: arr(g.tables), pageLabel: pagesLabel(g.pages)
        };
      });
      return this;
    },

    passage: function (id) { return this.byId[num(id)] || null; },

    kindInfo: function (k) {
      for (var i = 0; i < this.kinds.length; i++) if (this.kinds[i].id === k) return this.kinds[i];
      return null;
    },
    levelOptions: function () {
      return [{ id: 'all', label: '급수 전체', count: this.passages.length }].concat(this.levels);
    },
    typeOptions: function () {
      return [{ id: 'all', label: '유형 전체', count: this._counts ? this._counts.passages : 0 }].concat(this.types);
    },
    counts: function () {
      if (this._counts) return this._counts;
      var q = 0;
      this.passages.forEach(function (p) { q += p.questions.length; });
      return { passages: this.passages.length, questions: q, main: 0, mock: 0, supplement: 0 };
    },

    inKind: function (kind) { return this.passages.filter(function (p) { return p.kind === kind; }); },

    match: function (p, tokens) {
      for (var i = 0; i < tokens.length; i++) {
        var t = tokens[i];
        if (!t) continue;
        if (/^\d+$/.test(t)) {
          if (p.id !== parseInt(t, 10) && p.pages.indexOf(parseInt(t, 10)) === -1) return false;
          continue;
        }
        if (p._hay.indexOf(compact(t)) === -1) return false;
      }
      return true;
    },

    filter: function (opts) {
      opts = opts || {};
      var q = str(opts.q).trim();
      var tokens = q ? q.split(/\s+/).filter(Boolean) : [];
      var self = this;
      return this.passages.filter(function (p) {
        if (opts.kind && opts.kind !== 'all' && p.kind !== opts.kind) return false;
        if (opts.level && opts.level !== 'all' && p.levelShort !== opts.level) return false;
        if (opts.type && opts.type !== 'all' && p.typeLabel !== opts.type) return false;
        if (tokens.length && !self.match(p, tokens)) return false;
        return true;
      });
    },

    pagesLabel: pagesLabel,
    levelShort: levelShort
  };

  global.DokhaeData = DokhaeData;
})(window);
