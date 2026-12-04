/* ============================================================================
   5권 청해 데이터 — 문제 276문항(본편 180 · 모의 56 · 바로 풀기 40)
                        딕테이션 20 · 발화 집중 6 · 공식 예제 6
   ----------------------------------------------------------------------------
   · 로컬 개발: data/vol5-cheonghae.json + data/audio/vol5/*.mp3 (.gitignore)
   · 배포: 로그인 후 Supabase `cheonghae_questions` / `cheonghae_extras` 테이블과
     비공개 Storage 버킷 `japanese-audio`(vol5/<파일명>)에서 받습니다.
   · 음원이 없는 문항은 대본을 Web Speech API(ja-JP)로 읽어 줍니다.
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
        try { var a = JSON.parse(t); if (Array.isArray(a)) return a; } catch (e) { /* 무시 */ }
      }
      if (t.charAt(0) === '{') {
        try {
          var o = JSON.parse(t);
          if (Array.isArray(o)) return o;
          if (o && typeof o === 'object') return Object.keys(o).map(function (k) { return o[k]; });
        } catch (e2) { /* PostgreSQL 배열 표기 */ }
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
  function bool(v) {
    if (typeof v === 'boolean') return v;
    var s = str(v).toLowerCase();
    return s === 'true' || s === 't' || s === '1';
  }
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
  function pagesLabel(p) {
    var n = num(p);
    return n ? 'p.' + n : '';
  }

  var KIND_ORDER = [
    { id: 'main', label: '본편', desc: '급수별 본편 듣기' },
    { id: 'mock', label: '모의고사', desc: '실전 모의' },
    { id: 'immediate', label: '바로 풀기', desc: '음원 제공' }
  ];
  var LEVEL_ORDER = ['N5', 'N4', 'N3', 'N2', 'N1'];

  var CheonghaeData = {
    state: 'idle',
    error: '',
    source: '',
    questions: [],
    byId: {},
    bySet: {},
    sets: [],
    dictation: [],
    speechFocus: [],
    examples: [],
    levels: [],
    kinds: [],
    _counts: null,

    load: async function () {
      if (this.state === 'ready' || this.state === 'loading') return this;
      if (gateActive()) { this.state = 'locked'; return this; }
      this.state = 'loading';
      this.error = '';
      try {
        var res = await fetch('data/vol5-cheonghae.json', { cache: 'no-cache' });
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
            this.error = '5권 청해 데이터를 서버에서 불러오지 못했어요. (' + (e2.message || e2) + ')';
            return this;
          }
        }
        this.state = 'locked';
        return this;
      }
    },

    loadCloud: async function () {
      var qRows = await SB.selectAll('cheonghae_questions', 'select=*&order=ord.asc', 500);
      var eRows = await SB.selectAll('cheonghae_extras', 'select=*&order=kind.asc,num.asc', 200);
      var out = { questions: [], dictation: [], speech_focus: [], official_examples: [] };
      (qRows || []).forEach(function (r) {
        out.questions.push({
          set: r.set_id, kind: r.kind, level: r.level, num: r.num, type: r.type,
          question: r.question, choices: arr(r.choices), answer_index: r.answer_index,
          answer_text: r.answer_text, explanation: r.explanation, script_lines: arr(r.script_lines),
          translation_ko: r.translation_ko, shared_script: r.shared_script,
          page: r.page, script_page: r.script_page, audio: r.audio, audio_slow: r.audio_slow,
          audio_note: r.audio_note
        });
      });
      (eRows || []).forEach(function (r) {
        var row = {
          num: r.num, tag: r.tag, level: r.level, situation: r.situation, sentence: r.sentence,
          hint: r.hint, source: r.source, answer: r.answer, full_sentence: r.full_sentence,
          question: r.question, choices: arr(r.choices), answer_index: r.answer_index,
          answer_text: r.answer_text, script: r.script, explanation: r.explanation, page: r.page
        };
        if (r.kind === 'dictation') out.dictation.push(row);
        else if (r.kind === 'speech') out.speech_focus.push(row);
        else out.official_examples.push(row);
      });
      return out;
    },

    build: function (raw) {
      raw = raw || {};
      var questions = [];
      var byId = {};
      var bySet = {};
      arr(raw.questions).forEach(function (r, i) {
        var q = {
          seq: i + 1,
          id: str(r.set) + '#' + num(r.num),
          setId: str(r.set),
          kind: str(r.kind || (str(r.set).indexOf('immediate') === 0 ? 'immediate' : str(r.set).indexOf('mock') === 0 ? 'mock' : 'main')),
          level: str(r.level),
          num: num(r.num),
          type: str(r.type),
          question: str(r.question),
          choices: arr(r.choices).map(str),
          answerIndex: num(r.answer_index),
          answerText: str(r.answer_text),
          explanation: str(r.explanation),
          scriptLines: arr(r.script_lines).map(str).filter(Boolean),
          translationKo: str(r.translation_ko),
          sharedScript: bool(r.shared_script),
          page: num(r.page),
          scriptPage: num(r.script_page),
          audio: r.audio ? str(r.audio) : '',
          audioSlow: r.audio_slow ? str(r.audio_slow) : '',
          audioNote: str(r.audio_note),
          ord: i
        };
        q.pageLabel = pagesLabel(q.page);
        q._hay = compact([q.id, q.setId, q.level, q.type, q.question, q.choices.join(' '),
          q.answerText, q.explanation, q.scriptLines.join(' '), q.translationKo].join(' '));
        questions.push(q);
        byId[q.id] = q;
        (bySet[q.setId] = bySet[q.setId] || []).push(q);
      });
      Object.keys(bySet).forEach(function (k) {
        bySet[k].sort(function (a, b) { return a.num - b.num; });
      });

      var levels = [];
      var lCount = {};
      var kinds = [];
      var kCount = {};
      questions.forEach(function (q) {
        if (!lCount[q.level]) { lCount[q.level] = 0; levels.push(q.level); }
        lCount[q.level]++;
        if (!kCount[q.kind]) { kCount[q.kind] = 0; kinds.push(q.kind); }
        kCount[q.kind]++;
      });

      this.questions = questions;
      this.byId = byId;
      this.bySet = bySet;
      this.levels = LEVEL_ORDER.filter(function (l) { return lCount[l]; })
        .map(function (l) { return { id: l, label: l, count: lCount[l] }; });
      this.kinds = KIND_ORDER.filter(function (k) { return kCount[k.id]; })
        .map(function (k) {
          var o = { id: k.id, label: k.label, desc: k.desc, count: kCount[k.id] };
          return o;
        });
      this.sets = Object.keys(bySet).sort(function (a, b) {
        var ai = QUESTIONS_SET_ORDER.indexOf(a), bi = QUESTIONS_SET_ORDER.indexOf(b);
        if (ai !== bi) return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
        return a.localeCompare(b);
      }).map(function (id) {
        var list = bySet[id];
        return {
          id: id, level: list[0].level, kind: list[0].kind, count: list.length,
          title: setTitle(id, list)
        };
      });

      this.dictation = arr(raw.dictation).map(function (r, i) {
        var d = {
          num: num(r.num) || i + 1, tag: str(r.tag), sentence: str(r.sentence), hint: str(r.hint),
          source: str(r.source), answer: str(r.answer), fullSentence: str(r.full_sentence),
          page: num(r.page)
        };
        d.id = 'dictation#' + d.num;
        d._hay = compact([d.tag, d.sentence, d.hint, d.source, d.answer, d.fullSentence].join(' '));
        return d;
      });
      this.speechFocus = arr(raw.speech_focus).map(function (r, i) {
        var s = {
          num: num(r.num) || i + 1, level: str(r.level), situation: str(r.situation),
          choices: arr(r.choices).map(str), answerIndex: num(r.answer_index),
          answerText: str(r.answer_text), explanation: str(r.explanation), page: num(r.page)
        };
        s.id = 'speech#' + s.num;
        s._hay = compact([s.level, s.situation, s.choices.join(' '), s.answerText, s.explanation].join(' '));
        return s;
      });
      this.examples = arr(raw.official_examples).map(function (r, i) {
        var e = {
          num: num(r.num) || i + 1, tag: str(r.tag), situation: str(r.situation), question: str(r.question),
          choices: arr(r.choices).map(str), answerIndex: num(r.answer_index), answerText: str(r.answer_text),
          script: str(r.script), explanation: str(r.explanation), page: num(r.page)
        };
        e.id = 'example#' + e.num;
        e._hay = compact([e.tag, e.situation, e.question, e.choices.join(' '), e.script, e.explanation].join(' '));
        return e;
      });

      this._counts = {
        questions: questions.length,
        main: kCount.main || 0, mock: kCount.mock || 0, immediate: kCount.immediate || 0,
        dictation: this.dictation.length, speech: this.speechFocus.length, examples: this.examples.length
      };
      return this;
    },

    question: function (id) { return this.byId[id] || null; },
    setQuestions: function (setId) { return (this.bySet[setId] || []).slice(); },
    counts: function () {
      if (this._counts) return this._counts;
      return { questions: this.questions.length, main: 0, mock: 0, immediate: 0, dictation: this.dictation.length, speech: this.speechFocus.length, examples: this.examples.length };
    },
    levelOptions: function () {
      return [{ id: 'all', label: '급수 전체', count: this.questions.length }].concat(this.levels);
    },
    filter: function (opts) {
      opts = opts || {};
      var q = str(opts.q).trim();
      var tokens = q ? q.split(/\s+/).filter(Boolean) : [];
      return this.questions.filter(function (x) {
        if (opts.kind && opts.kind !== 'all' && x.kind !== opts.kind) return false;
        if (opts.level && opts.level !== 'all' && x.level !== opts.level) return false;
        for (var i = 0; i < tokens.length; i++) {
          var t = tokens[i];
          if (!t) continue;
          if (/^\d+$/.test(t)) {
            if (x.num !== parseInt(t, 10) && x.page !== parseInt(t, 10)) return false;
            continue;
          }
          if (x._hay.indexOf(compact(t)) === -1) return false;
        }
        return true;
      });
    },
    filterExtras: function (kind, q) {
      var list = kind === 'dictation' ? this.dictation : kind === 'speech' ? this.speechFocus : this.examples;
      var tokens = str(q).trim() ? str(q).trim().split(/\s+/).filter(Boolean) : [];
      if (!tokens.length) return list.slice();
      return list.filter(function (x) {
        for (var i = 0; i < tokens.length; i++) {
          if (x._hay.indexOf(compact(tokens[i])) === -1) return false;
        }
        return true;
      });
    }
  };

  /* 세트 표시 순서: 본편 N5→N1, 모의 N5→N1, 바로 풀기 N5→N1 */
  var QUESTIONS_SET_ORDER = [];
  ['main', 'mock', 'immediate'].forEach(function (kind) {
    ['N5', 'N4', 'N3', 'N2', 'N1'].forEach(function (lv) {
      QUESTIONS_SET_ORDER.push(kind + '-' + lv);
    });
  });

  function setTitle(id, list) {
    var kind = list[0].kind;
    var base = kind === 'main' ? '본편' : kind === 'mock' ? '모의고사' : '바로 풀기';
    var types = [];
    list.forEach(function (q) { if (types.indexOf(q.type) === -1) types.push(q.type); });
    return base + ' ' + list[0].level + ' · ' + list.length + '문항' + (types.length ? ' · ' + types.join('/') : '');
  }

  CheonghaeData.pagesLabel = pagesLabel;
  global.CheonghaeData = CheonghaeData;
})(window);
