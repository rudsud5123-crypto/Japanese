/* ============================================================================
   6권 회화 데이터 — 상황 38개 · 대화 313줄 · 패턴 76개 · 말하기 테스트 114문항
                       경어 실전(keigo) · 부록 가이드 14
   ----------------------------------------------------------------------------
   · 로컬 개발: data/vol6-hoehwa.json + data/audio/vol6/*.mp3 (.gitignore)
   · 배포: 로그인 후 Supabase `hoehwa_situations` / `hoehwa_extras` 테이블과
     비공개 Storage 버킷 `japanese-audio`(vol6/<파일명>)에서 받습니다.
   · 음원은 상황 1~7만 있고, 나머지는 대화문을 TTS(ja-JP)로 읽어 줍니다.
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
    return p.length > 1 ? 'p.' + p[0] + '~' + p[p.length - 1] : 'p.' + p[0];
  }
  function normalizeBlock(b) {
    if (!b || typeof b !== 'object') return { type: 'paragraph', text: str(b) };
    var out = { type: str(b.type || 'paragraph') };
    ['text', 'heading', 'jp', 'reading_ko', 'ko', 'pattern', 'description'].forEach(function (k) {
      if (b[k] !== undefined) out[k] = str(b[k]);
    });
    if (b.rows !== undefined) out.rows = arr(b.rows);
    if (b.items !== undefined) out.items = arr(b.items);
    if (b.examples !== undefined) out.examples = arr(b.examples);
    return out;
  }
  function blocksText(blocks) {
    return arr(blocks).map(function (b) {
      if (!b || typeof b !== 'object') return str(b);
      var o = [b.text, b.heading, b.pattern, b.description].filter(Boolean).join(' ');
      arr(b.items).forEach(function (x) { o += ' ' + str(x); });
      arr(b.rows).forEach(function (r) { o += ' ' + arr(r).join(' '); });
      return o;
    }).join(' ');
  }

  var LEVEL_ORDER = ['N5', 'N4', 'N3', 'N2', 'N1'];

  var HoehwaData = {
    state: 'idle',
    error: '',
    source: '',
    situations: [],
    byNum: {},
    parts: [],
    levels: [],
    keigo: null,
    guides: [],
    _counts: null,

    load: async function () {
      if (this.state === 'ready' || this.state === 'loading') return this;
      if (gateActive()) { this.state = 'locked'; return this; }
      this.state = 'loading';
      this.error = '';
      try {
        var res = await fetch('data/vol6-hoehwa.json', { cache: 'no-cache' });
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
            this.error = '6권 회화 데이터를 서버에서 불러오지 못했어요. (' + (e2.message || e2) + ')';
            return this;
          }
        }
        this.state = 'locked';
        return this;
      }
    },

    loadCloud: async function () {
      var sRows = await SB.selectAll('hoehwa_situations', 'select=*&order=num.asc', 200);
      var eRows = await SB.selectAll('hoehwa_extras', 'select=*&order=ord.asc', 100);
      var keigo = null;
      var guides = [];
      (eRows || []).forEach(function (r) {
        var row = { title: str(r.title), pages: arr(r.pages), page: r.page, blocks: arr(r.blocks) };
        if (r.kind === 'keigo') keigo = row;
        else guides.push(row);
      });
      return {
        situations: (sRows || []).map(function (r) {
          return {
            num: r.num, title: r.title, level: r.level, goal: r.goal, part: r.part,
            pages: arr(r.pages), dialogue: arr(r.dialogue), patterns: arr(r.patterns),
            substitution: arr(r.substitution), shadowing_point: r.shadowing_point, vocab: arr(r.vocab),
            tip: r.tip, model_answer: r.model_answer,
            speaking_test: arr(r.speaking_test), culture_note: r.culture_note, audio: r.audio
          };
        }),
        keigo: keigo,
        guides: guides
      };
    },

    build: function (raw) {
      raw = raw || {};
      var situations = [];
      var byNum = {};
      arr(raw.situations).forEach(function (r, i) {
        var s = {
          num: num(r.num) || i + 1,
          title: str(r.title),
          level: str(r.level),
          levelShort: (String(r.level || '').match(/N[1-5]/) || ['공통'])[0],
          goal: str(r.goal),
          part: str(r.part),
          pages: arr(r.pages).map(num).filter(Boolean),
          dialogue: arr(r.dialogue).map(function (d) {
            return { speaker: str(d && d.speaker), jp: str(d && d.jp), reading: str(d && d.reading), ko: str(d && d.ko) };
          }).filter(function (d) { return d.jp; }),
          patterns: arr(r.patterns).map(function (p) {
            return {
              pattern: str(p && p.pattern), description: str(p && p.description),
              examples: arr(p && p.examples).map(function (e) {
                return { jp: str(e && e.jp), reading: str(e && e.reading), ko: str(e && e.ko) };
              })
            };
          }),
          substitution: arr(r.substitution).map(function (x) {
            return { label: str(x && x.label), jp: str(x && x.jp), reading: str(x && x.reading), ko: str(x && x.ko) };
          }),
          shadowingPoint: str(r.shadowing_point),
          vocab: arr(r.vocab).map(function (v) {
            return { jp: str(v && v.jp), reading: str(v && v.reading), ko: str(v && v.ko) };
          }),
          tip: str(r.tip),
          modelAnswer: (function (m) {
            if (!m) return null;
            if (Array.isArray(m)) m = m[0];
            if (typeof m === 'string') {
              var t = m.trim();
              if (!t) return null;
              try { m = JSON.parse(t); } catch (e) { return null; }
              if (Array.isArray(m)) m = m[0];
            }
            if (!m || typeof m !== 'object') return null;
            return { jp: str(m.jp), reading: str(m.reading), ko: str(m.ko) };
          })(r.model_answer),
          speakingTest: arr(r.speaking_test).map(function (t) {
            return { num: num(t && t.num), prompt: str(t && (t.prompt_ko || t.prompt)), answer: str(t && (t.answer_jp || t.answer)) };
          }).filter(function (t) { return t.prompt || t.answer; }),
          cultureNote: str(r.culture_note),
          audio: r.audio ? str(r.audio) : ''
        };
        s.pageLabel = pagesLabel(s.pages);
        s.dialogueCount = s.dialogue.length;
        s._hay = compact([
          s.num, s.title, s.level, s.goal, s.part, s.shadowingPoint, s.tip, s.cultureNote,
          s.dialogue.map(function (d) { return d.jp + ' ' + d.reading + ' ' + d.ko; }).join(' '),
          s.patterns.map(function (p) { return p.pattern + ' ' + p.description + ' ' + p.examples.map(function (e) { return e.jp + ' ' + e.ko; }).join(' '); }).join(' '),
          s.substitution.map(function (x) { return x.label + ' ' + x.jp + ' ' + x.ko; }).join(' '),
          s.vocab.map(function (v) { return v.jp + ' ' + v.reading + ' ' + v.ko; }).join(' '),
          s.speakingTest.map(function (t) { return t.prompt + ' ' + t.answer; }).join(' ')
        ].join(' '));
        situations.push(s);
        byNum[s.num] = s;
      });

      var parts = [];
      var pCount = {};
      var levels = [];
      var lCount = {};
      situations.forEach(function (s) {
        if (!pCount[s.part]) { pCount[s.part] = 0; parts.push(s.part); }
        pCount[s.part]++;
        if (!lCount[s.levelShort]) { lCount[s.levelShort] = 0; levels.push(s.levelShort); }
        lCount[s.levelShort]++;
      });

      this.situations = situations;
      this.byNum = byNum;
      this.parts = parts.map(function (p) { return { id: p, label: p, count: pCount[p] }; });
      this.levels = LEVEL_ORDER.filter(function (l) { return lCount[l]; })
        .map(function (l) { return { id: l, label: l, count: lCount[l] }; });

      this.keigo = raw.keigo && raw.keigo.blocks ? {
        title: str(raw.keigo.title) || '경어 실전',
        pages: arr(raw.keigo.pages).map(num).filter(Boolean),
        blocks: arr(raw.keigo.blocks).map(normalizeBlock),
        pageLabel: pagesLabel(raw.keigo.pages)
      } : null;

      this.guides = arr(raw.guides).map(function (g, i) {
        var b = arr(g.blocks).map(normalizeBlock);
        return {
          id: i + 1,
          title: str(g.title) || ('부록 ' + (i + 1)),
          page: num(g.page),
          pages: arr(g.pages).map(num).filter(Boolean),
          blocks: b,
          pageLabel: pagesLabel(g.pages || [g.page]),
          _hay: compact(str(g.title) + ' ' + blocksText(b))
        };
      });

      this._counts = {
        situations: situations.length,
        dialogue: situations.reduce(function (a, s) { return a + s.dialogue.length; }, 0),
        patterns: situations.reduce(function (a, s) { return a + s.patterns.length; }, 0),
        speaking: situations.reduce(function (a, s) { return a + s.speakingTest.length; }, 0),
        guides: this.guides.length
      };
      return this;
    },

    situation: function (n) { return this.byNum[num(n)] || null; },
    counts: function () {
      if (this._counts) return this._counts;
      return { situations: this.situations.length, dialogue: 0, patterns: 0, speaking: 0, guides: this.guides.length };
    },
    partOptions: function () {
      return [{ id: 'all', label: '파트 전체', count: this.situations.length }].concat(this.parts);
    },
    levelOptions: function () {
      return [{ id: 'all', label: '급수 전체', count: this.situations.length }].concat(this.levels);
    },
    filter: function (opts) {
      opts = opts || {};
      var tokens = str(opts.q).trim() ? str(opts.q).trim().split(/\s+/).filter(Boolean) : [];
      return this.situations.filter(function (s) {
        if (opts.part && opts.part !== 'all' && s.part !== opts.part) return false;
        if (opts.level && opts.level !== 'all' && s.levelShort !== opts.level) return false;
        for (var i = 0; i < tokens.length; i++) {
          var t = tokens[i];
          if (!t) continue;
          if (/^\d+$/.test(t)) { if (s.num !== parseInt(t, 10) && s.pages.indexOf(parseInt(t, 10)) === -1) return false; continue; }
          if (s._hay.indexOf(compact(t)) === -1) return false;
        }
        return true;
      });
    }
  };

  HoehwaData.pagesLabel = pagesLabel;
  global.HoehwaData = HoehwaData;
})(window);
