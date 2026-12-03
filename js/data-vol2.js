/* ============================================================================
   2권 문법 데이터 — 항목 161개 · 확인문제 381문항
   ----------------------------------------------------------------------------
   · 로컬 개발: data/vol2-munbeop.json (배포 시 제외, .gitignore)
   · 배포: 로그인 후 Supabase `grammar_sets` / `grammar_items` /
     `grammar_questions` 테이블에서 내려받습니다(anon 차단, authenticated만).
   · 원천 JSON 구조는 downloads/japanese/vol2_6/README-webapp-vol2-6.md 참고.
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
        } catch (e) { /* PostgreSQL 배열 표기({a,b})는 아래에서 처리 */ }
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
      .replace(/[\s\u3000・·,，、.。()（）\[\]「」『』~〜\-–—/]/g, '')
      .toLowerCase();
  }

  var GROUP_RULES = [
    { id: 'stage', title: '단계별 연습', desc: '0~6단계', test: function (s) { return s.indexOf('stage-') === 0; } },
    { id: 'appendix', title: '부록·기출 유형', desc: '미니 퀴즈 · 급수별 기출', test: function (s) { return s === 'mini-quiz' || s.indexOf('gichul-') === 0; } },
    { id: 'final', title: 'N1 마무리', desc: '총정리 뒤 실전', test: function (s) { return s === 'n1-final'; } },
    { id: 'deep', title: '심화 연습', desc: '급수별 20문항', test: function (s) { return s.indexOf('deep-') === 0; } },
    { id: 'mock', title: '모의고사', desc: 'N5~N1', test: function (s) { return s.indexOf('mock-') === 0; } },
    { id: 'levelup', title: '레벨업 실전', desc: '전 급수', test: function (s) { return s === 'n1-levelup' || s.indexOf('levelup-') === 0; } },
    { id: 'immediate', title: '바로 푸는 문제', desc: '책에서 바로', test: function (s) { return s.indexOf('immediate-') === 0; } }
  ];

  function blockText(b) {
    if (!b || typeof b !== 'object') return str(b);
    var out = [];
    if (b.text) out.push(b.text);
    if (b.heading) out.push(b.heading);
    if (b.items) out.push(arr(b.items).join(' '));
    if (b.rows) arr(b.rows).forEach(function (r) { out.push(arr(r).join(' ')); });
    if (b.jp) out.push(b.jp);
    if (b.reading_ko) out.push(b.reading_ko);
    if (b.ko) out.push(b.ko);
    return out.join(' ');
  }

  function normalizeBlock(b) {
    if (!b || typeof b !== 'object') return { type: 'paragraph', text: str(b) };
    var t = str(b.type || 'paragraph');
    var out = { type: t };
    if (b.text !== undefined) out.text = str(b.text);
    if (b.jp !== undefined) out.jp = str(b.jp);
    if (b.reading_ko !== undefined) out.reading_ko = str(b.reading_ko);
    if (b.ko !== undefined) out.ko = str(b.ko);
    if (b.rows !== undefined) out.rows = arr(b.rows);
    if (b.items !== undefined) out.items = arr(b.items);
    if (b.heading !== undefined) out.heading = str(b.heading);
    return out;
  }

  function pagesLabel(pages) {
    var p = arr(pages).map(num).filter(Boolean);
    if (!p.length) return '';
    p.sort(function (a, b) { return a - b; });
    if (p.length === 1) return 'p.' + p[0];
    var ranges = [];
    var start = p[0], prev = p[0];
    for (var i = 1; i < p.length; i++) {
      if (p[i] === prev + 1) { prev = p[i]; continue; }
      ranges.push(start === prev ? String(start) : start + '~' + prev);
      start = prev = p[i];
    }
    ranges.push(start === prev ? String(start) : start + '~' + prev);
    return 'p.' + ranges.join(', ');
  }

  var GrammarData = {
    state: 'idle',
    error: '',
    source: '',
    items: [],
    byId: {},
    sets: [],
    setById: {},
    questions: [],
    bySet: {},
    stageList: [],
    tagList: [],
    _groups: null,

    load: async function () {
      if (this.state === 'ready' || this.state === 'loading') return this;
      this.state = 'loading';
      this.error = '';
      try {
        var res = await fetch('data/vol2-munbeop.json', { cache: 'no-cache' });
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
            this.error = '2권 문법 데이터를 서버에서 불러오지 못했어요. (' + (e2.message || e2) + ')';
            return this;
          }
        }
        this.state = 'locked';
        return this;
      }
    },

    loadCloud: async function () {
      var sRows = await SB.selectAll('grammar_sets', 'select=*&order=ord.asc', 500);
      var iRows = await SB.selectAll('grammar_items', 'select=*&order=item_id.asc', 500);
      var qRows = await SB.selectAll('grammar_questions', 'select=*&order=set_id.asc,num.asc', 1000);
      return {
        sets: (sRows || []).map(function (r) {
          return { set: r.set_id, title: r.title, pages: arr(r.pages), count: r.item_count };
        }),
        items: (iRows || []).map(function (r) {
          return {
            id: r.item_id, title: r.title, stage: r.stage, levels: arr(r.levels), tags: arr(r.tags),
            pages: arr(r.pages), connection: r.connection, meaning: r.meaning,
            examples: arr(r.examples), blocks: arr(r.blocks)
          };
        }),
        questions: (qRows || []).map(function (r) {
          return {
            set: r.set_id, num: r.num, type: r.type, section: r.section, question: r.question,
            passage: r.passage, choices: arr(r.choices), star_piece: r.star_piece,
            answer_index: r.answer_index, answer_text: r.answer_text, explanation: r.explanation, page: r.page
          };
        })
      };
    },

    build: function (raw) {
      raw = raw || {};
      var self = this;
      var items = [];
      var byId = {};
      (arr(raw.items)).forEach(function (r) {
        var pages = arr(r.pages).map(num).filter(Boolean);
        var it = {
          id: num(r.id !== undefined ? r.id : r.item_id),
          title: str(r.title),
          stage: str(r.stage),
          levels: arr(r.levels).map(str).filter(Boolean),
          tags: arr(r.tags).map(str).filter(Boolean),
          pages: pages,
          connection: str(r.connection),
          meaning: str(r.meaning),
          examples: arr(r.examples),
          blocks: arr(r.blocks).map(normalizeBlock)
        };
        it.pageLabel = pagesLabel(pages);
        var hay = [it.id, it.title, it.stage, it.levels.join(' '), it.tags.join(' '), it.connection, it.meaning, pages.join(' ')]
          .concat(it.blocks.map(blockText)).join(' ');
        it._hay = compact(hay);
        items.push(it);
        byId[it.id] = it;
      });

      var qs = [];
      var bySet = {};
      arr(raw.questions).forEach(function (r) {
        var q = {
          set: str(r.set),
          num: num(r.num),
          type: str(r.type || 'form_choice'),
          section: str(r.section),
          question: str(r.question),
          passage: str(r.passage),
          choices: arr(r.choices).map(str),
          star_piece: str(r.star_piece),
          answer_index: num(r.answer_index),
          answer_text: str(r.answer_text),
          explanation: str(r.explanation),
          page: num(r.page)
        };
        q.id = q.set + '#' + q.num;
        qs.push(q);
        (bySet[q.set] = bySet[q.set] || []).push(q);
      });
      Object.keys(bySet).forEach(function (k) {
        bySet[k].sort(function (a, b) { return a.num - b.num; });
      });

      var sets = [];
      var setById = {};
      arr(raw.sets).forEach(function (r, i) {
        var id = str(r.set || r.set_id);
        var s = {
          id: id,
          title: str(r.title) || id,
          pages: arr(r.pages).map(num).filter(Boolean),
          count: (bySet[id] || []).length || num(r.count),
          ord: i
        };
        s.pageLabel = pagesLabel(s.pages);
        sets.push(s);
        setById[id] = s;
      });
      /* sets 에 없는 세트가 문제에 있으면 뒤에 붙입니다 */
      Object.keys(bySet).forEach(function (id) {
        if (setById[id]) return;
        var s = { id: id, title: id, pages: [], count: bySet[id].length, ord: sets.length, pageLabel: '' };
        sets.push(s); setById[id] = s;
      });

      var stages = [];
      var stageCount = {};
      var tags = [];
      var tagCount = {};
      items.forEach(function (it) {
        if (!stageCount[it.stage]) { stageCount[it.stage] = 0; stages.push(it.stage); }
        stageCount[it.stage]++;
        it.tags.forEach(function (t) {
          if (!tagCount[t]) { tagCount[t] = 0; tags.push(t); }
          tagCount[t]++;
        });
      });

      this.items = items;
      this.byId = byId;
      this.questions = qs;
      this.bySet = bySet;
      this.sets = sets;
      this.setById = setById;
      this.stageList = stages.map(function (s) { return { name: s, count: stageCount[s] }; });
      this.tagList = tags.map(function (t) { return { name: t, count: tagCount[t] }; });
      this._groups = null;
      return this;
    },

    item: function (id) { return this.byId[num(id)] || null; },
    set: function (id) { return this.setById[id] || null; },
    setQuestions: function (id) { return (this.bySet[id] || []).slice(); },
    countByType: function () {
      var c = { form_choice: 0, sentence_ordering: 0, text_grammar: 0 };
      this.questions.forEach(function (q) { if (!c[q.type]) c[q.type] = 0; c[q.type]++; });
      return c;
    },
    levelOptions: function () {
      var order = ['N5', 'N4', 'N3', 'N2', 'N1'];
      var counts = {};
      var none = 0;
      this.items.forEach(function (it) {
        if (!it.levels.length) { none++; return; }
        it.levels.forEach(function (l) { counts[l] = (counts[l] || 0) + 1; });
      });
      var out = [{ id: 'all', label: '전체', count: this.items.length }];
      order.forEach(function (l) { out.push({ id: l, label: l, count: counts[l] || 0 }); });
      out.push({ id: 'none', label: '공통', count: none });
      return out;
    },
    stageOptions: function () {
      return [{ id: 'all', label: '단계 전체', count: this.items.length }].concat(
        this.stageList.map(function (s) { return { id: s.name, label: s.name, count: s.count }; })
      );
    },
    tagOptions: function () {
      return [{ id: 'all', label: '태그 전체', count: this.items.length }].concat(
        this.tagList.map(function (t) { return { id: t.name, label: t.name, count: t.count }; })
      );
    },

    match: function (it, tokens) {
      for (var i = 0; i < tokens.length; i++) {
        var t = tokens[i];
        if (!t) continue;
        if (/^\d+$/.test(t)) {
          var n = parseInt(t, 10);
          if (it.id !== n && it.pages.indexOf(n) === -1) return false;
          continue;
        }
        if (it._hay.indexOf(compact(t)) === -1) return false;
      }
      return true;
    },

    filter: function (opts) {
      opts = opts || {};
      var q = str(opts.q).trim();
      var tokens = q ? q.split(/\s+/).filter(Boolean) : [];
      return this.items.filter(function (it) {
        if (opts.stage && opts.stage !== 'all' && it.stage !== opts.stage) return false;
        if (opts.level && opts.level !== 'all') {
          if (opts.level === 'none') { if (it.levels.length) return false; }
          else if (it.levels.indexOf(opts.level) === -1) return false;
        }
        if (opts.tag && opts.tag !== 'all' && it.tags.indexOf(opts.tag) === -1) return false;
        if (tokens.length && !GrammarData.match(it, tokens)) return false;
        return true;
      });
    },

    groups: function () {
      if (this._groups) return this._groups;
      var used = {};
      var groups = GROUP_RULES.map(function (g) {
        var sets = GrammarData.sets.filter(function (s) { if (g.test(s.id)) { used[s.id] = 1; return true; } return false; });
        return { id: g.id, title: g.title, desc: g.desc, sets: sets };
      });
      var rest = this.sets.filter(function (s) { return !used[s.id]; });
      if (rest.length) groups.push({ id: 'etc', title: '그 밖의 문제', desc: '', sets: rest });
      this._groups = groups.filter(function (g) { return g.sets.length; });
      return this._groups;
    },

    pagesLabel: pagesLabel
  };

  global.GrammarData = GrammarData;
})(window);
