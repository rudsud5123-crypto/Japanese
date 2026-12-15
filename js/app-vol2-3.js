/* ============================================================================
   2권 문법 · 3권 한자 화면
   ----------------------------------------------------------------------------
   · app.js 의 라우터에 'grammar' · 'kanji' 화면으로 붙습니다.
   · 데이터: js/data-vol2.js (GrammarData) / js/data-vol3.js (KanjiData)
   · 진도·북마크·메모는 기존 Store 를 book 접두사 'vol2-grammar' · 'vol3-kanji'
     로 함께 씁니다(그래서 폰·PC 동기화가 그대로 됩니다).
   ========================================================================== */
(function (global) {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function icon(name, cls) { return '<svg class="ic ' + (cls || '') + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>'; }
  function nf(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
  function isDesktop() { return window.matchMedia('(min-width: 1000px)').matches; }
  function kata2hira(s) {
    return String(s || '').replace(/[\u30A1-\u30F6]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0x60);
    });
  }
  function norm(s) {
    return kata2hira(String(s || ''))
      .replace(/[\s\u3000・·,，、.。()（）\[\]「」『』~〜\-–—/]/g, '')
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

  var GRAMMAR_BOOK = 'vol2-grammar';
  var KANJI_BOOK = 'vol3-kanji';

  var S = {
    grammar: { view: 'list', q: '', stage: 'all', level: 'all', tag: 'all', limit: 60, sel: null, quiz: null, result: null },
    kanji: { view: 'list', q: '', level: 'all', radical: 'all', limit: 80, sel: null, appxTab: 'quiz', appxQ: '', quiz: null, result: null, editing: null },
    gEditing: null
  };
  var current = '';

  /* ========================================================================
     공통 조각
     ====================================================================== */
  function subjectBar(active) {
    var items = [
      { id: 'words', label: '단어', sub: '1~3권' },
      { id: 'grammar', label: '문법', sub: '2권' },
      { id: 'kanji', label: '한자', sub: '3권' },
      { id: 'dokhae', label: '독해', sub: '4권' },
      { id: 'cheonghae', label: '청해', sub: '5권' },
      { id: 'hoehwa', label: '회화', sub: '6권' }
    ];
    return '<div class="subject-switch" role="tablist" aria-label="교재 전환">' +
      items.map(function (it) {
        return '<button role="tab" aria-selected="' + (active === it.id) + '" class="' + (active === it.id ? 'on' : '') + '" data-action="go" data-nav="' + it.id + '">' +
          '<b>' + it.label + '</b><span>' + it.sub + '</span></button>';
      }).join('') + '</div>';
  }

  function lockedHTML(what) {
    if (global.SB && SB.configured && !SB.signedIn) {
      return '<div class="auth-card" style="margin-top:14px">' +
        '<div class="ac-top">' + icon('lock') +
        '<div><div class="ac-t">' + esc(what) + '는 로그인 뒤에 열려요</div>' +
        '<div class="ac-s">교재 내용은 공개 파일에 넣지 않고, 로그인한 본인만 서버에서 받아요</div></div></div>' +
        '<div class="ac-body"><div class="field"><label for="email-input">이메일</label>' +
        '<input id="email-input" type="email" inputmode="email" autocomplete="email" placeholder="rudsud5123@gmail.com"></div>' +
        '<div class="auth-actions"><button class="btn primary" data-action="send-magic-link">' + icon('arrow-right') + '매직링크 받기</button></div>' +
        '<div class="ac-note">메일로 온 링크를 누르면 로그인되고, 이 화면이 그대로 열립니다.</div></div></div>';
    }
    return '<div class="empty" style="margin-top:14px"><b>' + esc(what) + ' 데이터가 아직 서버에 없어요</b>' +
      'Supabase에 2·3권 데이터를 올리면 로그인한 기기에서 바로 열립니다. (README의 5번 안내)</div>';
  }

  function statusOf(key) {
    var p = Store.getProgress(key);
    if (!p) return { label: '처음', cls: '', grade: 'none' };
    return {
      label: p.status === 'known' ? '외움' : p.status === 'review' ? '복습 중' : '학습 중',
      cls: p.status === 'known' ? 'sage' : p.status === 'review' ? 'amber' : '',
      grade: p.lastGrade === 'good' ? 'known' : p.lastGrade === 'hard' ? 'review' : p.lastGrade === 'again' ? 'learning' : p.status
    };
  }

  function markButtons(key, small) {
    var st = statusOf(key);
    return '<div class="seg ' + (small ? 'small' : '') + ' mseg">' +
      '<button class="' + (st.grade === 'known' ? 'on sage' : '') + '" data-action="m-mark" data-kind="' + current + '" data-key="' + key + '" data-grade="good">기억해요</button>' +
      '<button class="' + (st.grade === 'review' ? 'on amber' : '') + '" data-action="m-mark" data-kind="' + current + '" data-key="' + key + '" data-grade="hard">애매해요</button>' +
      '<button class="' + (st.grade === 'learning' ? 'on coral' : '') + '" data-action="m-mark" data-kind="' + current + '" data-key="' + key + '" data-grade="again">몰라요</button>' +
      '</div>';
  }

  function noteBlock(key, editing, placeholder) {
    var body = Store.getWordNote(key);
    if (editing === key) {
      return '<div class="md-note"><div class="wn-k"><span>메모</span></div>' +
        '<div class="note-editor"><textarea id="m-note-input" placeholder="' + esc(placeholder) + '">' + esc(body) + '</textarea>' +
        '<div class="ne-foot"><span class="small dim">로그인하면 폰·PC에 함께 저장돼요</span>' +
        '<span class="row"><button class="btn sm ghost" data-action="m-note-cancel" data-kind="' + current + '">취소</button>' +
        '<button class="btn sm primary" data-action="m-note-save" data-kind="' + current + '" data-key="' + key + '">저장</button></span></div></div></div>';
    }
    return '<div class="md-note"><div class="wn-k"><span>메모</span>' +
      '<button class="add" data-action="m-note-edit" data-kind="' + current + '" data-key="' + key + '">' + (body ? '고치기' : '+ 쓰기') + '</button></div>' +
      (body ? '<p>' + esc(body) + '</p>' : '<p class="dim">아직 없어요</p>') + '</div>';
  }

  function speak(text) {
    if (!text || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'ja-JP';
      u.rate = 0.9;
      window.speechSynthesis.speak(u);
    } catch (e) { /* 발음은 기기 지원에 따름 */ }
  }

  function openSheet23(html) {
    $('#sheet-body').innerHTML = html;
    $('#sheet').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeSheet23() {
    $('#sheet').hidden = true;
    document.body.style.overflow = '';
  }

  /* ========================================================================
     문법 — 목록
     ====================================================================== */
  function screenGrammar() {
    current = 'grammar';
    if (GrammarData.state === 'idle') {
      GrammarData.load().then(function () {
        if (current === 'grammar' && location.hash.replace(/^#\/?/, '').split('?')[0] === 'grammar') renderGrammar();
      });
    }
    renderGrammar();
  }

  function renderGrammar() {
    var el = $('#screen-grammar');
    if (!el) return;
    var s = S.grammar;

    if (GrammarData.state !== 'ready') {
      el.innerHTML = subjectBar('grammar') +
        (GrammarData.state === 'error'
          ? '<div class="error-card" style="margin-top:14px"><b>불러오지 못했어요</b>' + esc(GrammarData.error) + '</div>'
          : GrammarData.state === 'locked'
            ? lockedHTML('2권 문법')
            : '<div class="loading-wrap" style="min-height:40dvh"><div class="spinner"></div><div>2권 문법 161항목을 불러오는 중…</div></div>');
      return;
    }

    if (s.view === 'quiz') { renderGrammarQuiz(); return; }

    updateTopProgress();
    var total = GrammarData.items.length;
    var learned = GrammarData.items.filter(function (it) { return Store.getProgress(GRAMMAR_BOOK + ':' + it.id); }).length;
    var known = GrammarData.items.filter(function (it) { var p = Store.getProgress(GRAMMAR_BOOK + ':' + it.id); return p && p.status === 'known'; }).length;
    var qc = GrammarData.countByType();
    var bm = Store.bookmarkKeysFor(GRAMMAR_BOOK + ':').length;

    var html = subjectBar('grammar');
    html += '<div class="module-hero"><div class="mh-k">2권 · 문법</div>' +
      '<div class="mh-t">동사 활용부터 N1 문형까지</div>' +
      '<div class="mh-s">항목 ' + nf(total) + '개 · 확인문제 ' + nf(GrammarData.questions.length) + '문항</div></div>';

    html += '<div class="mstats">' +
      '<div class="stat amber"><div class="st-k">학습한 항목</div><div class="st-v num">' + nf(learned) + '<small>/ ' + nf(total) + '</small></div></div>' +
      '<div class="stat"><div class="st-k">외움</div><div class="st-v num">' + nf(known) + '</div></div>' +
      '<div class="stat"><div class="st-k">북마크</div><div class="st-v num">' + nf(bm) + '</div></div>' +
      '</div>';

    html += '<div class="tabs2" style="margin-top:12px">' +
      '<button class="' + (s.view === 'list' ? 'on' : '') + '" data-action="m-g-view" data-view="list">문법 항목 ' + nf(total) + '</button>' +
      '<button class="' + (s.view === 'sets' ? 'on' : '') + '" data-action="m-g-view" data-view="sets">확인문제 ' + nf(GrammarData.questions.length) + '</button>' +
      '</div>';

    if (s.view === 'sets') {
      html += '<div class="set-wrap">' + grammarSetsHTML() + '</div>';
      el.innerHTML = html;
      window.scrollTo({ top: 0 });
      return;
    }

    /* 도구 */
    html += '<div class="g-tools">' +
      '<div class="search">' + icon('search') +
      '<input id="g-search" type="search" inputmode="search" autocomplete="off" placeholder="문형·뜻·태그·본문으로 찾기" value="' + esc(s.q) + '" aria-label="문법 검색">' +
      '<button class="clr" data-action="m-g-clear" aria-label="검색 지우기">' + icon('x') + '</button></div>' +
      '<div class="g-select-row">' +
      '<label class="g-select"><span>단계</span><select id="g-stage" aria-label="단계 필터">' +
      GrammarData.stageOptions().map(function (o) {
        return '<option value="' + esc(o.id) + '"' + (s.stage === o.id ? ' selected' : '') + '>' + esc(o.label) + ' (' + nf(o.count) + ')</option>';
      }).join('') + '</select></label>' +
      '<span class="g-qtype small dim">' + qc.form_choice + ' 형식 · ' + qc.sentence_ordering + ' 조립 · ' + qc.text_grammar + ' 글</span>' +
      '</div>' +
      '<div class="chips">' + GrammarData.levelOptions().map(function (o) {
        return '<button class="chip ' + (s.level === o.id ? 'on' : '') + '" data-action="m-g-level" data-level="' + esc(o.id) + '">' + esc(o.label) + ' <span class="c num">' + nf(o.count) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="chips">' + GrammarData.tagOptions().map(function (o) {
        return '<button class="chip ' + (s.tag === o.id ? 'on' : '') + '" data-action="m-g-tag" data-tag="' + esc(o.id) + '">' + esc(o.label) + ' <span class="c num">' + nf(o.count) + '</span></button>';
      }).join('') + '</div>' +
      '</div>';

    html += '<div class="module-grid"><div class="module-col">' +
      '<div class="list-hd"><span class="lh-t"><span class="sec-name">' + esc(s.q ? '검색 결과' : (s.stage !== 'all' ? s.stage : '문법 전체')) + '</span></span>' +
      '<span class="lh-c num" id="g-count"></span></div>' +
      '<div id="g-list"></div></div>' +
      '<div class="module-detail" id="g-detail"></div></div>';

    el.innerHTML = html;
    bindGrammarTools();
    renderGrammarList();
    if (isDesktop()) renderGrammarDetail();
  }

  function bindGrammarTools() {
    var input = $('#g-search');
    if (input) {
      input.addEventListener('input', debounce(function () {
        S.grammar.q = input.value;
        S.grammar.limit = 60;
        renderGrammarList();
      }, 140));
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { input.value = ''; S.grammar.q = ''; renderGrammarList(); }
      });
    }
    var stage = $('#g-stage');
    if (stage) {
      stage.addEventListener('change', function () {
        S.grammar.stage = stage.value;
        S.grammar.limit = 60;
        renderGrammar();
      });
    }
  }

  function grammarPool() {
    var s = S.grammar;
    return GrammarData.filter({ q: s.q, stage: s.stage, level: s.level, tag: s.tag });
  }

  function renderGrammarList() {
    var el = $('#g-list');
    if (!el) return;
    var pool = grammarPool();
    var shown = pool.slice(0, S.grammar.limit);
    var countEl = $('#g-count');
    if (countEl) countEl.textContent = nf(pool.length) + '개' + (S.grammar.q ? ' · 전체 검색' : '');

    if (!pool.length) {
      el.innerHTML = '<div class="empty"><b>조건에 맞는 항목이 없어요</b>단계·급수·태그를 바꾸거나 다른 말로 찾아보세요.</div>';
      if (isDesktop()) renderGrammarDetail();
      return;
    }

    var html = '<div class="mlist">';
    shown.forEach(function (it) {
      var key = GRAMMAR_BOOK + ':' + it.id;
      var st = statusOf(key);
      var bm = Store.isBookmarked(key);
      html += '<button class="mrow ' + (S.grammar.sel === it.id ? 'sel' : '') + '" data-action="m-g-open" data-key="' + it.id + '">' +
        '<span class="mrow-no num">' + it.id + '</span>' +
        '<span class="mrow-mid"><span class="mrow-t">' + esc(it.title) + '</span>' +
        '<span class="mrow-s">' + esc(it.stage) + (it.pageLabel ? ' · ' + esc(it.pageLabel) : '') + '</span>' +
        '<span class="mrow-tags">' +
        it.levels.map(function (l) { return '<span class="badge amber">' + esc(l) + '</span>'; }).join('') +
        it.tags.map(function (t) { return '<span class="badge">' + esc(t) + '</span>'; }).join('') +
        '</span></span>' +
        '<span class="mrow-flag">' + (bm ? icon('star', 'star-on') : '') +
        '<span class="st ' + (st.grade === 'known' ? 'known' : st.grade === 'review' ? 'review' : st.grade === 'learning' ? 'learning' : '') + '"></span></span>' +
        '</button>';
    });
    html += '</div>';
    if (pool.length > shown.length) {
      html += '<button class="btn load-more" data-action="m-g-more">' + (pool.length - shown.length) + '개 더 보기</button>';
    }
    el.innerHTML = html;
    $$('#g-list .mrow').forEach(function (r) {
      r.classList.toggle('sel', String(S.grammar.sel) === r.getAttribute('data-key'));
    });
  }

  function renderGrammarDetail() {
    var col = $('#g-detail');
    if (!col) return;
    var it = S.grammar.sel ? GrammarData.item(S.grammar.sel) : null;
    if (!it) {
      col.innerHTML = '<div class="detail-empty">왼쪽에서 문법 항목을 고르면<br>규칙·예문·주의점이 여기에 펼쳐져요.</div>';
      return;
    }
    col.innerHTML = grammarDetailHTML(it);
  }

  function grammarDetailHTML(it) {
    var key = GRAMMAR_BOOK + ':' + it.id;
    var bm = Store.isBookmarked(key);
    var st = statusOf(key);
    var html = '<div class="mdetail">' +
      '<div class="spread"><span class="badge amber">2권 문법 · No.' + it.id + '</span>' +
      '<span class="small dim">' + esc(it.pageLabel) + '</span></div>' +
      '<div class="md-title">' + esc(it.title) + '</div>' +
      '<div class="md-meta">' + esc(it.stage) +
      (it.levels.length ? ' · ' + it.levels.map(esc).join(' / ') : '') +
      (st.grade !== 'none' ? ' · ' + esc(st.label) : '') + '</div>' +
      '<div class="md-acts">' +
      '<button class="btn sm ' + (bm ? 'on' : '') + '" data-action="m-bookmark" data-kind="grammar" data-key="' + key + '">' + icon('star') + (bm ? '담음' : '북마크') + '</button>' +
      '<button class="btn sm" data-action="m-note-edit" data-kind="grammar" data-key="' + key + '">' + icon('note') + '메모</button>' +
      '</div>' +
      '<div class="blocks" style="margin-top:14px">' + renderBlocks(it.blocks) + '</div>' +
      markButtons(key) +
      noteBlock(key, S.gEditing, it.title + '에 대한 메모') +
      '<div class="md-next">' + grammarPrevNext(it) + '</div>' +
      '<div class="md-src">2권 문법 · ' + esc(it.stage) + ' · ' + esc(it.pageLabel) + '</div>' +
      '</div>';
    return html;
  }

  function grammarPrevNext(it) {
    var pool = grammarPool();
    var idx = pool.findIndex(function (x) { return x.id === it.id; });
    return '<button class="btn sm" data-action="m-g-step" data-dir="-1"' + (idx <= 0 ? ' disabled' : '') + '>' + icon('left') + '이전</button>' +
      '<button class="btn sm" data-action="m-g-step" data-dir="1"' + (idx === -1 || idx >= pool.length - 1 ? ' disabled' : '') + '>다음' + icon('right') + '</button>';
  }

  /* ---------- 문법 블록 ---------- */
  function renderBlocks(blocks) {
    if (!blocks || !blocks.length) return '<p class="blk-p dim">본문이 없어요.</p>';
    return blocks.map(function (b) {
      var t = b.type;
      if (t === 'heading') return '<h3 class="blk-h">' + esc(b.text || b.heading) + '</h3>';
      if (t === 'paragraph') return '<p class="blk-p">' + esc(b.text) + '</p>';
      if (t === 'rule') return callout('rule', '접속 · 규칙', b.text);
      if (t === 'warn') return callout('warn', '주의', b.text);
      if (t === 'tip') return callout('tip', '팁', b.text);
      if (t === 'list') {
        var items = b.items || [];
        if (!items.length) return '';
        return '<ul class="blk-list">' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
      }
      if (t === 'example') {
        return '<div class="blk-ex"><div class="ex-jp">' + esc(b.jp) + '</div>' +
          (b.reading_ko ? '<div class="ex-rd">' + esc(b.reading_ko) + '</div>' : '') +
          (b.ko ? '<div class="ex-ko">' + esc(b.ko) + '</div>' : '') + '</div>';
      }
      if (t === 'table') {
        var rows = b.rows || [];
        if (!rows.length) return '';
        var head = rows[0];
        var body = rows.slice(1);
        return '<div class="blk-table"><table><thead><tr>' +
          head.map(function (c, i) { return '<th' + (i === 0 ? ' class="th0"' : '') + '>' + esc(c) + '</th>'; }).join('') +
          '</tr></thead><tbody>' +
          body.map(function (r) {
            return '<tr>' + r.map(function (c, i) { return '<td' + (i === 0 ? ' class="td0"' : '') + '>' + esc(c) + '</td>'; }).join('') + '</tr>';
          }).join('') + '</tbody></table></div>';
      }
      if (t === 'checklist') {
        var list = b.items && b.items.length ? b.items : String(b.text || '').split('\n').filter(Boolean);
        return '<ul class="blk-check">' + list.map(function (x) {
          return '<li><span class="cbx">' + icon('check') + '</span>' + esc(x) + '</li>';
        }).join('') + '</ul>';
      }
      return '<p class="blk-p">' + esc(b.text || b.heading || '') + '</p>';
    }).join('');
  }
  function callout(kind, label, text) {
    return '<div class="blk ' + kind + '"><div class="blk-k">' + esc(label) + '</div><div class="blk-t">' + esc(text) + '</div></div>';
  }

  /* ========================================================================
     문법 — 확인문제
     ====================================================================== */
  function grammarSetsHTML() {
    var groups = GrammarData.groups();
    var html = '';
    groups.forEach(function (g) {
      html += '<div class="set-group"><div class="set-hd"><h3>' + esc(g.title) + '</h3><span class="small dim">' + g.sets.length + '세트' + (g.desc ? ' · ' + esc(g.desc) : '') + '</span></div>';
      html += '<div class="set-list">';
      g.sets.forEach(function (set) {
        var rec = Store.moduleQuiz('grammar', set.id);
        html += '<button class="set-card" data-action="m-g-set-start" data-set="' + esc(set.id) + '">' +
          '<span class="set-mid"><span class="set-t">' + esc(set.title) + '</span>' +
          '<span class="set-s">' + set.count + '문항' + (set.pageLabel ? ' · ' + esc(set.pageLabel) : '') + '</span></span>' +
          (rec ? '<span class="set-rec num">' + rec.correct + '/' + rec.total + '</span>' : '<span class="set-go">' + icon('right') + '</span>') +
          '</button>';
      });
      html += '</div></div>';
    });
    return html;
  }

  function startGrammarSet(setId) {
    var set = GrammarData.set(setId);
    var qs = GrammarData.setQuestions(setId);
    if (!set || !qs.length) return;
    S.grammar.quiz = {
      setId: setId, title: set.title, qs: qs, idx: 0,
      picked: null, answered: false, correct: false, revealed: false,
      answers: [], startedAt: Date.now()
    };
    S.grammar.result = null;
    S.grammar.view = 'quiz';
    renderGrammar();
  }

  function renderGrammarQuiz() {
    var el = $('#screen-grammar');
    var qz = S.grammar.quiz;
    if (!qz) { S.grammar.view = 'list'; renderGrammar(); return; }
    if (S.grammar.result) { el.innerHTML = subjectBar('grammar') + grammarResultHTML(); window.scrollTo({ top: 0 }); return; }

    var q = qz.qs[qz.idx];
    if (!q) { finishGrammarQuiz(); return; }
    var ai = (q.answer_index >= 1 && q.answer_index <= q.choices.length) ? q.answer_index - 1 : 0;
    var typeLabel = q.type === 'sentence_ordering' ? '문장 조립 ★' : q.type === 'text_grammar' ? '글의 문법' : '형식 판단';

    var html = subjectBar('grammar');
    html += '<div class="quiz-wrap">' +
      '<div class="spread" style="margin-bottom:8px"><div class="small dim">' + esc(qz.title) + ' · ' + typeLabel + ' · p.' + q.page + '</div>' +
      '<button class="btn sm ghost" data-action="m-quiz-quit">그만두기</button></div>' +
      '<div class="q-progress"><div class="bar"><i style="width:' + pct(qz.idx + (qz.answered ? 1 : 0), qz.qs.length) + '%"></i></div>' +
      '<span class="qn num">' + (qz.idx + 1) + ' / ' + qz.qs.length + '</span></div>';

    if (q.passage) {
      html += '<div class="passage"><div class="pg-k">지문</div>' + esc(q.passage) + '</div>';
    }

    html += '<div class="q-prompt' + (q.type === 'text_grammar' && !q.question ? ' mini' : '') + '">' +
      '<div class="qp-k">' + (q.type === 'sentence_ordering' ? '★ 자리에 들어갈 말은?' : q.type === 'text_grammar' ? (q.question ? '빈칸에 들어갈 말은?' : '지문의 빈칸에 들어갈 말은?') : '빈칸에 들어갈 말은?') + '</div>' +
      (q.question ? '<div class="qp-jp qp-q">' + esc(q.question) + '</div>' : '') + '</div>';

    html += '<div class="choices">' + q.choices.map(function (c, i) {
      var cls = '';
      if (qz.answered) {
        if (i === ai) cls = 'correct';
        else if (i === qz.picked) cls = 'wrong';
      }
      return '<button class="choice ' + cls + '" data-action="m-q-choice" data-i="' + i + '"' + (qz.answered ? ' disabled' : '') + '>' +
        '<span class="cn num">' + (i + 1) + '</span><span class="ct">' + esc(c) + '</span>' +
        (qz.answered && i === ai ? icon('check') : '') + '</button>';
    }).join('') + '</div>';

    if (qz.answered) {
      html += '<div class="feedback ' + (qz.correct ? 'ok' : 'no') + '">' +
        '<div class="fb-h">' + icon(qz.correct ? 'check' : 'x') + (qz.correct ? '정답이에요' : '조금 달라요') + '</div>' +
        '<div class="fb-ko"><b>정답</b> · ' + esc(q.answer_text || q.choices[ai] || '') + '</div>' +
        (q.explanation ? '<div class="fb-meta">' + esc(q.explanation) + '</div>' : '') +
        '<div class="fb-meta">p.' + q.page + (q.star_piece ? ' · ★ = ' + esc(q.star_piece) : '') + '</div>' +
        '</div>' +
        '<div class="quiz-foot"><button class="btn solid" data-action="m-q-next">' + (qz.idx + 1 >= qz.qs.length ? '결과 보기' : '다음 문제') + icon('right') + '</button></div>';
    }

    html += '</div>';
    el.innerHTML = html;
    window.scrollTo({ top: 0 });
  }

  function answerGrammarChoice(i) {
    var qz = S.grammar.quiz;
    if (!qz || qz.answered) return;
    var q = qz.qs[qz.idx];
    var ai = (q.answer_index >= 1 && q.answer_index <= q.choices.length) ? q.answer_index - 1 : 0;
    qz.picked = i;
    qz.correct = i === ai;
    qz.answered = true;
    qz.answers.push({ q: q, picked: i, correct: qz.correct, ai: ai });
    renderGrammarQuiz();
  }

  function nextGrammarQuestion() {
    var qz = S.grammar.quiz;
    if (!qz) return;
    if (qz.idx + 1 >= qz.qs.length) { finishGrammarQuiz(); return; }
    qz.idx++;
    qz.answered = false;
    qz.correct = false;
    qz.picked = null;
    renderGrammarQuiz();
  }

  function finishGrammarQuiz() {
    var qz = S.grammar.quiz;
    if (!qz) return;
    var correct = qz.answers.filter(function (a) { return a.correct; }).length;
    S.grammar.result = {
      total: qz.answers.length, all: qz.qs.length, correct: correct,
      wrong: qz.answers.filter(function (a) { return !a.correct; }),
      seconds: Math.max(1, Math.round((Date.now() - qz.startedAt) / 1000)),
      setId: qz.setId, title: qz.title
    };
    if (qz.answers.length) Store.logModuleQuiz('grammar', qz.setId, correct, qz.answers.length);
    renderGrammar();
  }

  function grammarResultHTML() {
    var r = S.grammar.result;
    var rate = r.total ? Math.round(r.correct / r.total * 100) : 0;
    var C = 2 * Math.PI * 52;
    var off = C * (1 - rate / 100);
    var html = '<div class="quiz-wrap"><div class="result-card">' +
      '<div class="result-ring"><svg width="120" height="120">' +
      '<circle class="rr-bg" cx="60" cy="60" r="52" fill="none" stroke-width="7"/>' +
      '<circle class="rr-fg" cx="60" cy="60" r="52" fill="none" stroke-width="7" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg>' +
      '<div class="rr-t"><b class="num">' + rate + '%</b><span>' + r.correct + ' / ' + r.total + '</span></div></div>' +
      '<div class="rc-t">' + (rate >= 90 ? '아주 좋아요!' : rate >= 70 ? '잘하고 있어요' : rate >= 40 ? '조금씩 늘고 있어요' : '해설을 한 번 더 읽어 봐요') + '</div>' +
      '<div class="rc-s">' + esc(r.title) + ' · ' + (r.seconds >= 60 ? Math.round(r.seconds / 60) + '분' : r.seconds + '초') + '</div>';
    if (r.wrong.length) {
      html += '<div class="result-list">' + r.wrong.map(function (a) {
        return '<div class="result-row wrong-row"><div class="rw-mid">' +
          '<div class="rw-q">' + esc(a.q.question || (a.q.passage || '').slice(0, 40)) + '</div>' +
          '<div class="rw-a">정답 · ' + esc(a.q.answer_text) + '</div>' +
          (a.q.explanation ? '<div class="rw-ex">' + esc(a.q.explanation) + '</div>' : '') +
          '</div></div>';
      }).join('') + '</div>';
    } else {
      html += '<div class="small muted" style="margin-top:10px">전부 맞았어요.</div>';
    }
    html += '<div class="row" style="margin-top:16px;gap:8px">' +
      (r.wrong.length ? '<button class="btn primary" data-action="m-g-retry">' + icon('refresh') + '틀린 ' + r.wrong.length + '개 다시</button>' : '') +
      '<button class="btn" data-action="m-g-back">' + icon('cards') + '다른 세트</button></div>' +
      '</div></div>';
    return html;
  }

  function retryGrammarWrong() {
    var r = S.grammar.result;
    if (!r || !r.wrong.length) return;
    var qs = r.wrong.map(function (a) { return a.q; });
    S.grammar.quiz = {
      setId: r.setId, title: r.title + ' · 틀린 문제', qs: qs, idx: 0,
      picked: null, answered: false, correct: false, answers: [], startedAt: Date.now()
    };
    S.grammar.result = null;
    S.grammar.view = 'quiz';
    renderGrammar();
  }

  /* ========================================================================
     한자
     ====================================================================== */
  function screenKanji() {
    current = 'kanji';
    if (KanjiData.state === 'idle') {
      KanjiData.load().then(function () {
        if (current === 'kanji' && location.hash.replace(/^#\/?/, '').split('?')[0] === 'kanji') renderKanji();
      });
    }
    renderKanji();
  }

  function renderKanji() {
    var el = $('#screen-kanji');
    if (!el) return;
    var s = S.kanji;

    if (KanjiData.state !== 'ready') {
      el.innerHTML = subjectBar('kanji') +
        (KanjiData.state === 'error'
          ? '<div class="error-card" style="margin-top:14px"><b>불러오지 못했어요</b>' + esc(KanjiData.error) + '</div>'
          : KanjiData.state === 'locked'
            ? lockedHTML('3권 한자')
            : '<div class="loading-wrap" style="min-height:40dvh"><div class="spinner"></div><div>3권 한자 2,209자를 불러오는 중…</div></div>');
      return;
    }

    if (s.view === 'quiz') { renderKanjiQuiz(); return; }

    updateTopProgress();
    var total = KanjiData.entries.length;
    var learned = KanjiData.entries.filter(function (e) { return Store.getProgress(KANJI_BOOK + ':' + e.num); }).length;
    var known = KanjiData.entries.filter(function (e) { var p = Store.getProgress(KANJI_BOOK + ':' + e.num); return p && p.status === 'known'; }).length;
    var bm = Store.bookmarkKeysFor(KANJI_BOOK + ':').length;

    var html = subjectBar('kanji');
    html += '<div class="module-hero"><div class="mh-k">3권 · 한자</div>' +
      '<div class="mh-t">획·부수·음훈으로 익히는 한자</div>' +
      '<div class="mh-s">한자 ' + nf(total) + '자 · 부록 퀴즈 ' + nf(KanjiData.quizzes.length) + '문항 · 부수 214 · 숙자훈 40</div></div>';

    html += '<div class="mstats">' +
      '<div class="stat amber"><div class="st-k">학습한 한자</div><div class="st-v num">' + nf(learned) + '<small>/ ' + nf(total) + '</small></div></div>' +
      '<div class="stat"><div class="st-k">외움</div><div class="st-v num">' + nf(known) + '</div></div>' +
      '<div class="stat"><div class="st-k">북마크</div><div class="st-v num">' + nf(bm) + '</div></div>' +
      '</div>';

    html += '<div class="tabs2" style="margin-top:12px">' +
      '<button class="' + (s.view === 'list' ? 'on' : '') + '" data-action="m-k-view" data-view="list">한자 ' + nf(total) + '</button>' +
      '<button class="' + (s.view === 'appx' ? 'on' : '') + '" data-action="m-k-view" data-view="appx">부록 · 부수</button>' +
      '</div>';

    if (s.view === 'appx') {
      html += '<div id="k-appx">' + kanjiAppxHTML() + '</div>';
      el.innerHTML = html;
      bindKanjiAppx();
      window.scrollTo({ top: 0 });
      return;
    }

    html += '<div class="g-tools">' +
      '<div class="search">' + icon('search') +
      '<input id="k-search" type="search" inputmode="search" autocomplete="off" placeholder="한자·음독·훈독·뜻·단어로 찾기" value="' + esc(s.q) + '" aria-label="한자 검색">' +
      '<button class="clr" data-action="m-k-clear" aria-label="검색 지우기">' + icon('x') + '</button></div>' +
      '<div class="chips">' + KanjiData.levelOptions().map(function (o) {
        return '<button class="chip ' + (s.level === o.id ? 'on' : '') + '" data-action="m-k-level" data-level="' + esc(o.id) + '">' + esc(o.label) + ' <span class="c num">' + nf(o.count) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="g-select-row"><label class="g-select"><span>부수</span><select id="k-radical" aria-label="부수 필터">' +
      KanjiData.radicalOptions().map(function (o) {
        return '<option value="' + esc(o.id) + '"' + (s.radical === o.id ? ' selected' : '') + '>' + esc(o.label) + ' (' + nf(o.count) + ')</option>';
      }).join('') + '</select></label></div>' +
      '</div>';

    html += '<div class="module-grid"><div class="module-col">' +
      '<div class="list-hd"><span class="lh-t"><span class="sec-name">' + esc(s.q ? '검색 결과' : (s.level !== 'all' ? s.level : '한자 전체')) + '</span></span>' +
      '<span class="lh-c num" id="k-count"></span></div>' +
      '<div id="k-list"></div></div>' +
      '<div class="module-detail" id="k-detail"></div></div>';

    el.innerHTML = html;
    bindKanjiTools();
    renderKanjiList();
    if (isDesktop()) renderKanjiDetail();
  }

  function bindKanjiTools() {
    var input = $('#k-search');
    if (input) {
      input.addEventListener('input', debounce(function () {
        S.kanji.q = input.value;
        S.kanji.limit = 80;
        renderKanjiList();
      }, 140));
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { input.value = ''; S.kanji.q = ''; renderKanjiList(); }
      });
    }
    var rad = $('#k-radical');
    if (rad) {
      rad.addEventListener('change', function () {
        S.kanji.radical = rad.value;
        S.kanji.limit = 80;
        renderKanji();
      });
    }
  }

  function kanjiPool() {
    var s = S.kanji;
    return KanjiData.filter({ q: s.q, level: s.level, radical: s.radical });
  }

  function renderKanjiList() {
    var el = $('#k-list');
    if (!el) return;
    var pool = kanjiPool();
    var shown = pool.slice(0, S.kanji.limit);
    var countEl = $('#k-count');
    if (countEl) countEl.textContent = nf(pool.length) + '자' + (S.kanji.q ? ' · 전체 검색' : '');

    if (!pool.length) {
      el.innerHTML = '<div class="empty"><b>조건에 맞는 한자가 없어요</b>음독은 가타카나/히라가나 모두 찾아요. 뜻·대표단어로도 찾아보세요.</div>';
      if (isDesktop()) renderKanjiDetail();
      return;
    }

    var html = '<div class="klist">';
    shown.forEach(function (e) {
      var key = KANJI_BOOK + ':' + e.num;
      var st = statusOf(key);
      var bm = Store.isBookmarked(key);
      html += '<button class="krow ' + (S.kanji.sel === e.num ? 'sel' : '') + '" data-action="m-k-open" data-key="' + e.num + '">' +
        '<span class="krow-kanji">' + esc(e.kanji) + '</span>' +
        '<span class="krow-mid"><span class="krow-rd">' + esc(e.on || '—') + (e.kun ? '<span class="dim"> · ' + esc(e.kun) + '</span>' : '') + '</span>' +
        '<span class="krow-ko">' + esc(e.meaning) + '</span>' +
        '<span class="krow-word">' + esc(e.word) + (e.wordReading ? ' (' + esc(e.wordReading) + ')' : '') + '</span></span>' +
        '<span class="krow-right"><span class="badge ' + (e.level === 'N1 추가' ? '' : 'amber') + '">' + esc(e.level) + '</span>' +
        '<span class="krow-meta">' + e.strokes + '획 · p.' + e.page + '</span></span>' +
        '<span class="krow-flag">' + (bm ? icon('star', 'star-on') : '') +
        '<span class="st ' + (st.grade === 'known' ? 'known' : st.grade === 'review' ? 'review' : st.grade === 'learning' ? 'learning' : '') + '"></span></span>' +
        '</button>';
    });
    html += '</div>';
    if (pool.length > shown.length) {
      html += '<button class="btn load-more" data-action="m-k-more">' + (pool.length - shown.length) + '자 더 보기</button>';
    }
    el.innerHTML = html;
    $$('#k-list .krow').forEach(function (r) {
      r.classList.toggle('sel', String(S.kanji.sel) === r.getAttribute('data-key'));
    });
  }

  function renderKanjiDetail() {
    var col = $('#k-detail');
    if (!col) return;
    var e = S.kanji.sel ? KanjiData.entry(S.kanji.sel) : null;
    if (!e) {
      col.innerHTML = '<div class="detail-empty">왼쪽에서 한자를 고르면<br>음훈·부수·모양·대표단어가 여기에 펼쳐져요.</div>';
      return;
    }
    col.innerHTML = kanjiDetailHTML(e);
  }

  function kanjiDetailHTML(e) {
    var key = KANJI_BOOK + ':' + e.num;
    var bm = Store.isBookmarked(key);
    var st = statusOf(key);
    var html = '<div class="mdetail kdetail">' +
      '<div class="spread"><span class="badge amber">3권 한자 · No.' + e.num + '</span>' +
      '<span class="small dim">p.' + e.page + ' · ' + e.strokes + '획</span></div>' +
      '<div class="kd-hero"><div class="kd-kanji">' + esc(e.kanji) + '</div>' +
      '<div class="kd-side"><div class="kd-level"><span class="badge amber">' + esc(e.level) + '</span>' +
      (st.grade !== 'none' ? '<span class="badge ' + st.cls + '">' + esc(st.label) + '</span>' : '') + '</div>' +
      '<div class="kd-mean">' + esc(e.meaning) + '</div>' +
      '<button class="btn sm" data-action="m-speak" data-text="' + esc(e.word) + '">' + icon('speaker') + '대표단어 발음</button>' +
      '</div></div>';

    html += '<div class="kd-grid">' +
      kv('음독', e.on) + kv('훈독', e.kun) +
      kv('부수', e.radicalText || (e.radical + ' ' + e.radicalName)) + kv('획수', e.strokes + '획') +
      '</div>';
    if (e.selfRadical) html += '<div class="kd-note"><span class="badge sage">자체부수</span> 이 글자 자체가 부수예요.</div>';

    html += '<div class="kd-word"><div class="kd-k">대표 단어</div>' +
      '<div class="kd-word-jp">' + esc(e.word) + '</div>' +
      '<div class="kd-word-rd">' + esc(e.wordReading) + '</div>' +
      '<div class="kd-word-ko">' + esc(e.wordMeaning) + '</div></div>';

    if (e.shape) html += '<div class="kd-row"><div class="kd-k">모양</div><div class="kd-v">' + esc(e.shape) + '</div></div>';
    if (e.hint) html += '<div class="kd-row hint"><div class="kd-k">유추</div><div class="kd-v">' + esc(e.hint) + '</div></div>';
    if (e.caution) html += '<div class="kd-row caution"><div class="kd-k">주의</div><div class="kd-v">' + esc(e.caution) + '</div></div>';

    html += '<div class="md-acts">' +
      '<button class="btn sm ' + (bm ? 'on' : '') + '" data-action="m-bookmark" data-kind="kanji" data-key="' + key + '">' + icon('star') + (bm ? '담음' : '북마크') + '</button>' +
      '<button class="btn sm" data-action="m-note-edit" data-kind="kanji" data-key="' + key + '">' + icon('note') + '메모</button>' +
      '</div>';

    html += markButtons(key);
    html += noteBlock(key, S.kanji.editing, e.kanji + ' 공부 메모');
    html += '<div class="md-next">' + kanjiPrevNext(e) + '</div>';
    html += '<div class="md-src">3권 한자 · ' + esc(e.level) + ' · p.' + e.page + '</div>';
    html += '</div>';
    return html;
  }
  function kv(k, v) {
    return '<div class="kd-kv"><div class="kd-k">' + esc(k) + '</div><div class="kd-v">' + esc(v || '—') + '</div></div>';
  }
  function kanjiPrevNext(e) {
    var pool = kanjiPool();
    var idx = pool.findIndex(function (x) { return x.num === e.num; });
    return '<button class="btn sm" data-action="m-k-step" data-dir="-1"' + (idx <= 0 ? ' disabled' : '') + '>' + icon('left') + '이전</button>' +
      '<button class="btn sm" data-action="m-k-step" data-dir="1"' + (idx === -1 || idx >= pool.length - 1 ? ' disabled' : '') + '>다음' + icon('right') + '</button>';
  }

  /* ========================================================================
     한자 — 부록
     ====================================================================== */
  function kanjiAppxHTML() {
    var s = S.kanji;
    var html = '<div class="tabs2" style="margin-top:12px">' +
      [['quiz', '부록 퀴즈 168'], ['radicals', '강희부수 214'], ['jukujikun', '숙자훈 40']].map(function (x) {
        return '<button class="' + (s.appxTab === x[0] ? 'on' : '') + '" data-action="m-k-appx" data-tab="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div>';

    if (s.appxTab === 'radicals' || s.appxTab === 'jukujikun') {
      html += '<div class="g-tools"><div class="search">' + icon('search') +
        '<input id="k-appx-search" type="search" autocomplete="off" placeholder="부수·이름·단어로 찾기" value="' + esc(s.appxQ) + '" aria-label="부록 검색">' +
        '<button class="clr" data-action="m-k-appx-clear" aria-label="검색 지우기">' + icon('x') + '</button></div></div>';
    }
    html += '<div id="k-appx-body">' + kanjiAppxBody() + '</div>';
    return html;
  }

  function kanjiAppxBody() {
    var s = S.kanji;
    if (s.appxTab === 'quiz') {
      var html = '<div class="set-group"><div class="set-hd"><h3>부록 퀴즈</h3><span class="small dim">168문항 · 4세트</span></div><div class="set-list">';
      KanjiData.sets.forEach(function (set) {
        var rec = Store.moduleQuiz('kanji', set.id);
        html += '<button class="set-card" data-action="m-k-set-start" data-set="' + esc(set.id) + '">' +
          '<span class="set-mid"><span class="set-t">' + esc(set.title) + '</span>' +
          '<span class="set-s">' + esc(set.desc || '') + '</span>' +
          '<span class="set-s dim">' + set.count + '문항' + (set.kinds.length ? ' · ' + esc(set.kinds.join(' / ')) : '') + '</span></span>' +
          (rec ? '<span class="set-rec num">' + rec.correct + '/' + rec.total + '</span>' : '<span class="set-go">' + icon('right') + '</span>') +
          '</button>';
      });
      html += '</div></div>';
      return html;
    }
    if (s.appxTab === 'radicals') {
      var q = norm(s.appxQ);
      var rows = KanjiData.radicals.filter(function (r) {
        if (!q) return true;
        return norm(r.radical + r.name + r.num).indexOf(q) !== -1;
      });
      return '<div class="list-hd"><span class="lh-t">강희부수 214</span><span class="lh-c num">' + rows.length + '개</span></div>' +
        '<div class="rad-table"><table><thead><tr><th>No.</th><th>부수</th><th>이름</th><th>쪽</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><td class="num">' + r.num + '</td><td class="rad">' + esc(r.radical) + '</td><td>' + esc(r.name) + '</td><td class="num dim">' + r.page + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    var q2 = norm(s.appxQ);
    var rows2 = KanjiData.jukujikun.filter(function (r) {
      if (!q2) return true;
      return norm(r.word + r.reading + r.meaning).indexOf(q2) !== -1;
    });
    return '<div class="list-hd"><span class="lh-t">숙자훈 40</span><span class="lh-c num">' + rows2.length + '개</span></div>' +
      '<div class="rad-table"><table><thead><tr><th>단어</th><th>읽기</th><th>뜻</th><th>쪽</th></tr></thead><tbody>' +
      rows2.map(function (r) {
        return '<tr><td class="rad jp">' + esc(r.word) + '</td><td class="jp">' + esc(r.reading) + '</td><td>' + esc(r.meaning) + '</td><td class="num dim">' + r.page + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function bindKanjiAppx() {
    var input = $('#k-appx-search');
    if (!input) return;
    input.addEventListener('input', debounce(function () {
      S.kanji.appxQ = input.value;
      var body = $('#k-appx-body');
      if (body) body.innerHTML = kanjiAppxBody();
    }, 140));
  }

  /* ========================================================================
     한자 — 부록 퀴즈
     ====================================================================== */
  function startKanjiSet(setId) {
    var set = null;
    KanjiData.sets.forEach(function (x) { if (x.id === setId) set = x; });
    var qs = KanjiData.setQuizzes(setId);
    if (!set || !qs.length) return;
    S.kanji.quiz = {
      setId: setId, title: set.title, qs: qs, idx: 0,
      picked: null, answered: false, correct: false, revealed: false,
      typedReading: '', typedMeaning: '', answers: [], startedAt: Date.now()
    };
    S.kanji.result = null;
    S.kanji.view = 'quiz';
    renderKanji();
  }

  function renderKanjiQuiz() {
    var el = $('#screen-kanji');
    var qz = S.kanji.quiz;
    if (!qz) { S.kanji.view = 'appx'; renderKanji(); return; }
    if (S.kanji.result) { el.innerHTML = subjectBar('kanji') + kanjiResultHTML(); window.scrollTo({ top: 0 }); return; }

    var q = qz.qs[qz.idx];
    if (!q) { finishKanjiQuiz(); return; }
    var isRecall = q.type === 'recall';
    var ai = (q.answerIndex >= 1 && q.answerIndex <= q.choices.length) ? q.answerIndex - 1 : 0;

    var html = subjectBar('kanji');
    html += '<div class="quiz-wrap"><div class="spread" style="margin-bottom:8px">' +
      '<div class="small dim">' + esc(qz.title) + (q.kind ? ' · ' + esc(q.kind) : '') + ' · p.' + q.page + '</div>' +
      '<button class="btn sm ghost" data-action="m-quiz-quit">그만두기</button></div>' +
      '<div class="q-progress"><div class="bar"><i style="width:' + pct(qz.idx + (qz.answered ? 1 : 0), qz.qs.length) + '%"></i></div>' +
      '<span class="qn num">' + (qz.idx + 1) + ' / ' + qz.qs.length + '</span></div>' +
      '<div class="q-prompt"><div class="qp-k">' + (isRecall ? '이 단어의 읽기와 뜻은?' : '보기에서 고르세요') + '</div>' +
      '<div class="qp-jp">' + esc(q.question) + '</div></div>';

    if (isRecall) {
      html += '<div class="recall">' +
        '<label class="recall-f"><span>읽기 (히라가나)</span><input id="kq-reading" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="よみかた" value="' + esc(qz.typedReading) + '"' + (qz.answered || qz.revealed ? ' disabled' : '') + '></label>' +
        '<label class="recall-f"><span>뜻 (한국어)</span><input id="kq-meaning" type="text" autocomplete="off" spellcheck="false" placeholder="뜻" value="' + esc(qz.typedMeaning) + '"' + (qz.answered || qz.revealed ? ' disabled' : '') + '></label>' +
        (qz.answered || qz.revealed ? '' :
          '<div class="recall-acts"><button class="btn primary wide" data-action="m-k-recall-submit">확인</button>' +
          '<button class="btn wide" data-action="m-k-reveal">정답 보기</button></div>') +
        '</div>';
    } else {
      html += '<div class="choices">' + q.choices.map(function (c, i) {
        var cls = '';
        if (qz.answered) {
          if (i === ai) cls = 'correct';
          else if (i === qz.picked) cls = 'wrong';
        }
        return '<button class="choice ' + cls + '" data-action="m-kq-choice" data-i="' + i + '"' + (qz.answered ? ' disabled' : '') + '>' +
          '<span class="cn num">' + (i + 1) + '</span><span class="ct">' + esc(c) + '</span>' +
          (qz.answered && i === ai ? icon('check') : '') + '</button>';
      }).join('') + '</div>';
    }

    if (qz.answered) {
      html += '<div class="feedback ' + (qz.correct ? 'ok' : 'no') + '">' +
        '<div class="fb-h">' + icon(qz.correct ? 'check' : 'x') + (qz.correct ? '정답이에요' : '조금 달라요') + '</div>' +
        answerLines(q) +
        (q.explanation ? '<div class="fb-meta">' + esc(q.explanation) + '</div>' : '') +
        '</div><div class="quiz-foot"><button class="btn solid" data-action="m-kq-next">' + (qz.idx + 1 >= qz.qs.length ? '결과 보기' : '다음 문제') + icon('right') + '</button></div>';
    } else if (qz.revealed) {
      html += '<div class="feedback no"><div class="fb-h">' + icon('eye') + '정답</div>' + answerLines(q) +
        '<div class="row" style="margin-top:12px;gap:8px"><button class="btn sm" data-action="m-k-self" data-ok="1">맞았어요</button>' +
        '<button class="btn sm" data-action="m-k-self" data-ok="0">틀렸어요</button></div></div>';
    }
    html += '</div>';
    el.innerHTML = html;
    if (isRecall && !qz.answered && !qz.revealed) {
      var inp = $('#kq-reading');
      var rIn = $('#kq-reading'), mIn = $('#kq-meaning');
      if (inp) inp.focus();
      if (rIn) rIn.addEventListener('input', function () { qz.typedReading = rIn.value; });
      if (mIn) mIn.addEventListener('input', function () { qz.typedMeaning = mIn.value; });
    }
    window.scrollTo({ top: 0 });
  }

  function answerLines(q) {
    var out = '';
    if (q.type === 'recall') {
      out += '<div class="fb-ko"><b>읽기</b> · ' + esc(q.answerReading || '—') + '</div>' +
        '<div class="fb-ko"><b>뜻</b> · ' + esc(q.answerMeaning || '—') + '</div>';
    } else {
      out += '<div class="fb-ko"><b>정답</b> · ' + esc(q.answerText || (q.choices[q.answerIndex - 1] || '')) + '</div>';
      if (q.answerReading) out += '<div class="fb-meta">읽기 ' + esc(q.answerReading) + (q.answerMeaning ? ' · ' + esc(q.answerMeaning) : '') + '</div>';
    }
    return out;
  }

  function kanaAlternatives(s) {
    return String(s || '').split(/[·\/、,]/).map(norm).filter(Boolean);
  }
  function meaningAlternatives(s) {
    return String(s || '').split(/[,，、\/·]/).map(norm).filter(Boolean);
  }

  function submitKanjiRecall() {
    var qz = S.kanji.quiz;
    if (!qz || qz.answered) return;
    var q = qz.qs[qz.idx];
    var rEl = $('#kq-reading'), mEl = $('#kq-meaning');
    var reading = rEl ? rEl.value.trim() : '';
    var meaning = mEl ? mEl.value.trim() : '';
    if (!reading && !meaning) { alert('읽기나 뜻을 적어 보세요'); return; }
    qz.typedReading = reading;
    qz.typedMeaning = meaning;
    var okR = kanaAlternatives(q.answerReading).some(function (a) { return a === norm(reading); });
    var okM = meaningAlternatives(q.answerMeaning).some(function (a) {
      var t = norm(meaning);
      return a === t || (t.length >= 2 && a.indexOf(t) !== -1) || (a.length >= 2 && t.indexOf(a) !== -1);
    });
    qz.correct = okR && okM;
    qz.answered = true;
    qz.fieldOk = { reading: okR, meaning: okM };
    qz.answers.push({ q: q, correct: qz.correct });
    renderKanjiQuiz();
    var fb = $('#screen-kanji .feedback');
    if (fb) fb.insertAdjacentHTML('beforeend', '<div class="fb-meta">읽기 ' + (okR ? '✓' : '✕') + ' · 뜻 ' + (okM ? '✓' : '✕') + '</div>');
  }

  function answerKanjiChoice(i) {
    var qz = S.kanji.quiz;
    if (!qz || qz.answered) return;
    var q = qz.qs[qz.idx];
    var ai = (q.answerIndex >= 1 && q.answerIndex <= q.choices.length) ? q.answerIndex - 1 : 0;
    qz.picked = i;
    qz.correct = i === ai;
    qz.answered = true;
    qz.answers.push({ q: q, correct: qz.correct });
    renderKanjiQuiz();
  }

  function revealKanjiAnswer() {
    var qz = S.kanji.quiz;
    if (!qz || qz.answered) return;
    var rEl = $('#kq-reading'), mEl = $('#kq-meaning');
    if (rEl) qz.typedReading = rEl.value;
    if (mEl) qz.typedMeaning = mEl.value;
    qz.revealed = true;
    renderKanjiQuiz();
  }

  function gradeKanjiSelf(ok) {
    var qz = S.kanji.quiz;
    if (!qz || qz.answered) return;
    qz.correct = !!ok;
    qz.answered = true;
    qz.answers.push({ q: qz.qs[qz.idx], correct: !!ok });
    renderKanjiQuiz();
  }

  function nextKanjiQuestion() {
    var qz = S.kanji.quiz;
    if (!qz) return;
    if (qz.idx + 1 >= qz.qs.length) { finishKanjiQuiz(); return; }
    qz.idx++;
    qz.answered = false;
    qz.correct = false;
    qz.picked = null;
    qz.revealed = false;
    qz.typedReading = '';
    qz.typedMeaning = '';
    qz.fieldOk = null;
    renderKanjiQuiz();
  }

  function finishKanjiQuiz() {
    var qz = S.kanji.quiz;
    if (!qz) return;
    var correct = qz.answers.filter(function (a) { return a.correct; }).length;
    S.kanji.result = {
      total: qz.answers.length, all: qz.qs.length, correct: correct,
      wrong: qz.answers.filter(function (a) { return !a.correct; }),
      seconds: Math.max(1, Math.round((Date.now() - qz.startedAt) / 1000)),
      setId: qz.setId, title: qz.title
    };
    if (qz.answers.length) Store.logModuleQuiz('kanji', qz.setId, correct, qz.answers.length);
    renderKanji();
  }

  function kanjiResultHTML() {
    var r = S.kanji.result;
    var rate = r.total ? Math.round(r.correct / r.total * 100) : 0;
    var html = '<div class="quiz-wrap"><div class="result-card">' +
      '<div class="rc-n num">' + r.correct + ' / ' + r.total + '</div>' +
      '<div class="rc-t">' + (rate >= 90 ? '아주 좋아요!' : rate >= 70 ? '잘하고 있어요' : rate >= 40 ? '조금씩 늘고 있어요' : '해설을 한 번 더 읽어 봐요') + '</div>' +
      '<div class="rc-s">' + esc(r.title) + ' · ' + (r.seconds >= 60 ? Math.round(r.seconds / 60) + '분' : r.seconds + '초') + '</div>';
    if (r.wrong.length) {
      html += '<div class="result-list">' + r.wrong.map(function (a) {
        var q = a.q;
        return '<div class="result-row wrong-row"><div class="rw-mid">' +
          '<div class="rw-q">' + esc(q.question) + '</div>' +
          '<div class="rw-a">' + (q.type === 'recall' ? esc(q.answerReading) + ' · ' + esc(q.answerMeaning) : '정답 · ' + esc(q.answerText)) + '</div>' +
          (q.explanation ? '<div class="rw-ex">' + esc(q.explanation) + '</div>' : '') +
          '</div></div>';
      }).join('') + '</div>';
    }
    html += '<div class="row" style="margin-top:16px;gap:8px">' +
      (r.wrong.length ? '<button class="btn primary" data-action="m-k-retry">' + icon('refresh') + '틀린 ' + r.wrong.length + '개 다시</button>' : '') +
      '<button class="btn" data-action="m-k-back">' + icon('cards') + '부록 목록</button></div></div></div>';
    return html;
  }

  function retryKanjiWrong() {
    var r = S.kanji.result;
    if (!r || !r.wrong.length) return;
    S.kanji.quiz = {
      setId: r.setId, title: r.title + ' · 틀린 문제', qs: r.wrong.map(function (a) { return a.q; }), idx: 0,
      picked: null, answered: false, correct: false, revealed: false,
      typedReading: '', typedMeaning: '', answers: [], startedAt: Date.now()
    };
    S.kanji.result = null;
    S.kanji.view = 'quiz';
    renderKanji();
  }

  /* ========================================================================
     액션
     ====================================================================== */
  function action(a, d, el) {
    var kind = d.kind === 'kanji' ? 'kanji' : 'grammar';
    switch (a) {
      /* 공통 */
      case 'm-bookmark': {
        var on = Store.toggleBookmark(d.key);
        toast23(on ? '북마크에 담았어요' : '북마크를 뺐어요');
        break;
      }
      case 'm-mark': {
        Store.mark(d.key, d.grade);
        toast23(d.grade === 'good' ? '기억해요로 표시했어요' : d.grade === 'hard' ? '애매해요로 표시했어요' : '몰라요로 표시했어요');
        break;
      }
      case 'm-note-edit':
        if (kind === 'kanji') S.kanji.editing = d.key; else S.gEditing = d.key;
        break;
      case 'm-note-cancel':
        if (kind === 'kanji') S.kanji.editing = null; else S.gEditing = null;
        break;
      case 'm-note-save': {
        var inp = $('#m-note-input');
        Store.setWordNote(d.key, inp ? inp.value : '');
        if (kind === 'kanji') S.kanji.editing = null; else S.gEditing = null;
        toast23('메모를 저장했어요');
        break;
      }
      case 'm-speak': speak(d.text); return;
      case 'm-quiz-quit':
        confirm23('그만둘까요?', '지금까지 푼 문제 기록은 남아요.', '그만두기').then(function (ok) {
          if (!ok) return;
          if (current === 'kanji') { S.kanji.quiz = null; S.kanji.result = null; S.kanji.view = 'appx'; renderKanji(); }
          else { S.grammar.quiz = null; S.grammar.result = null; S.grammar.view = 'sets'; renderGrammar(); }
        });
        return;

      /* 문법 */
      case 'm-g-view':
        S.grammar.view = d.view; S.grammar.result = null; S.grammar.quiz = null;
        renderGrammar(); return;
      case 'm-g-open': openGrammar(d.key); return;
      case 'm-g-step': stepGrammar(parseInt(d.dir, 10)); return;
      case 'm-g-level': S.grammar.level = d.level; S.grammar.limit = 60; renderGrammar(); return;
      case 'm-g-tag': S.grammar.tag = d.tag; S.grammar.limit = 60; renderGrammar(); return;
      case 'm-g-clear': S.grammar.q = ''; renderGrammar(); return;
      case 'm-g-more': S.grammar.limit += 60; renderGrammarList(); return;
      case 'm-g-set-start': startGrammarSet(d.set); return;
      case 'm-q-choice': answerGrammarChoice(parseInt(d.i, 10)); return;
      case 'm-q-next': nextGrammarQuestion(); return;
      case 'm-g-retry': retryGrammarWrong(); return;
      case 'm-g-back': S.grammar.view = 'sets'; S.grammar.quiz = null; S.grammar.result = null; renderGrammar(); return;

      /* 한자 */
      case 'm-k-view': S.kanji.view = d.view; S.kanji.result = null; S.kanji.quiz = null; renderKanji(); return;
      case 'm-k-open': openKanji(d.key); return;
      case 'm-k-step': stepKanji(parseInt(d.dir, 10)); return;
      case 'm-k-level': S.kanji.level = d.level; S.kanji.limit = 80; renderKanji(); return;
      case 'm-k-clear': S.kanji.q = ''; renderKanji(); return;
      case 'm-k-more': S.kanji.limit += 80; renderKanjiList(); return;
      case 'm-k-appx': S.kanji.appxTab = d.tab; S.kanji.appxQ = ''; renderKanji(); return;
      case 'm-k-appx-clear': S.kanji.appxQ = ''; renderKanji(); return;
      case 'm-k-set-start': startKanjiSet(d.set); return;
      case 'm-kq-choice': answerKanjiChoice(parseInt(d.i, 10)); return;
      case 'm-k-recall-submit': submitKanjiRecall(); return;
      case 'm-k-reveal': revealKanjiAnswer(); return;
      case 'm-k-self': gradeKanjiSelf(d.ok === '1'); return;
      case 'm-kq-next': nextKanjiQuestion(); return;
      case 'm-k-retry': retryKanjiWrong(); return;
      case 'm-k-back': S.kanji.view = 'appx'; S.kanji.quiz = null; S.kanji.result = null; renderKanji(); return;
      default: return;
    }
    /* 상태가 바뀐 뒤 다시 그리기 */
    updateTopProgress();
    if (current === 'kanji') {
      if (S.kanji.view === 'list') {
        if (S.kanji.sel) {
          if (isDesktop()) renderKanjiDetail();
          else openSheet23(kanjiDetailHTML(KanjiData.entry(S.kanji.sel)));
        }
        renderKanjiList();
      }
    } else {
      if (S.grammar.view === 'list') {
        if (S.grammar.sel) {
          if (isDesktop()) renderGrammarDetail();
          else openSheet23(grammarDetailHTML(GrammarData.item(S.grammar.sel)));
        }
        renderGrammarList();
      }
    }
  }

  function openGrammar(id) {
    var it = GrammarData.item(id);
    if (!it) return;
    S.grammar.sel = it.id;
    if (isDesktop()) {
      if (S.grammar.view !== 'list') { S.grammar.view = 'list'; renderGrammar(); }
      renderGrammarDetail();
      var row = $('#g-list .mrow[data-key="' + it.id + '"]');
      if (row) row.scrollIntoView({ block: 'nearest' });
      renderGrammarList();
      $$('#g-list .mrow').forEach(function (r) { r.classList.toggle('sel', r.getAttribute('data-key') === String(it.id)); });
    } else {
      openSheet23(grammarDetailHTML(it));
      S.grammar.limit = Math.max(S.grammar.limit, 0);
      $$('#g-list .mrow').forEach(function (r) { r.classList.toggle('sel', r.getAttribute('data-key') === String(it.id)); });
    }
  }

  function stepGrammar(dir) {
    var pool = grammarPool();
    var idx = pool.findIndex(function (x) { return x.id === S.grammar.sel; });
    if (idx === -1) return;
    var next = pool[idx + dir];
    if (!next) return;
    openGrammar(next.id);
  }

  function openKanji(n) {
    var e = KanjiData.entry(n);
    if (!e) return;
    S.kanji.sel = e.num;
    if (isDesktop()) {
      if (S.kanji.view !== 'list') { S.kanji.view = 'list'; renderKanji(); }
      renderKanjiDetail();
      $$('#k-list .krow').forEach(function (r) { r.classList.toggle('sel', r.getAttribute('data-key') === String(e.num)); });
      var row = $('#k-list .krow[data-key="' + e.num + '"]');
      if (row) row.scrollIntoView({ block: 'nearest' });
    } else {
      openSheet23(kanjiDetailHTML(e));
      $$('#k-list .krow').forEach(function (r) { r.classList.toggle('sel', r.getAttribute('data-key') === String(e.num)); });
    }
  }

  function stepKanji(dir) {
    var pool = kanjiPool();
    var idx = pool.findIndex(function (x) { return x.num === S.kanji.sel; });
    if (idx === -1) return;
    var next = pool[idx + dir];
    if (!next) return;
    if (next.num > S.kanji.limit) S.kanji.limit = next.num + 40;
    openKanji(next.num);
  }

  /* ---------- 토스트/확인 (app.js 와 같은 모양) ---------- */
  var toastTimer = null;
  function toast23(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }
  function confirm23(title, body, okLabel) {
    return new Promise(function (resolve) {
      var m = $('#modal');
      if (!m) { resolve(true); return; }
      m.hidden = false;
      m.innerHTML = '<div class="modal-card"><h3>' + esc(title) + '</h3><p>' + esc(body) + '</p>' +
        '<div class="mc-acts"><button class="btn ghost" data-mc="0">취소</button><button class="btn danger" data-mc="1">' + esc(okLabel || '확인') + '</button></div></div>';
      function done(v) { m.hidden = true; m.innerHTML = ''; m.removeEventListener('click', h); resolve(v); }
      function h(e) {
        var b = e.target.closest('[data-mc]');
        if (!b) { if (e.target === m) done(false); return; }
        done(b.getAttribute('data-mc') === '1');
      }
      m.addEventListener('click', h);
    });
  }

  function moduleProgress(kind) {
    if (kind === 'grammar') {
      if (GrammarData.state !== 'ready') return null;
      return { done: Store.moduleProgressCount(GRAMMAR_BOOK + ':'), total: GrammarData.items.length, label: '문법 진도' };
    }
    if (KanjiData.state !== 'ready') return null;
    return { done: Store.moduleProgressCount(KANJI_BOOK + ':'), total: KanjiData.entries.length, label: '한자 진도' };
  }
  function updateTopProgress() {
    var info = moduleProgress(current);
    var el = $('#tb-progress');
    if (!info || !el) return;
    var v = info.total ? Math.round(info.done / info.total * 100) : 0;
    el.innerHTML = v + '%<small>' + info.label + '</small>';
  }

  global.App23 = {
    progressInfo: moduleProgress,
    screen: function (which) {
      if (which === 'grammar') screenGrammar();
      else if (which === 'kanji') screenKanji();
    },
    action: action,
    subjectBar: subjectBar,
    stats: function () {
      return {
        grammar: { state: GrammarData.state, items: GrammarData.items.length, questions: GrammarData.questions.length },
        kanji: { state: KanjiData.state, entries: KanjiData.entries.length, quizzes: KanjiData.quizzes.length }
      };
    }
  };
})(window);
