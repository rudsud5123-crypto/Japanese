/* ============================================================================
   4권 독해 · 5권 청해 · 6권 회화 화면
   ----------------------------------------------------------------------------
   · app.js 라우터에 'dokhae' · 'cheonghae' · 'hoehwa' 화면으로 붙습니다.
   · 데이터: js/data-vol4.js (DokhaeData) · js/data-vol5.js (CheonghaeData)
             js/data-vol6.js (HoehwaData)
   · 진도·북마크·메모는 기존 Store 를 book 접두사
     'vol4-dokhae' · 'vol5-cheonghae' · 'vol6-hoehwa' 로 함께 씁니다.
   · 오디오: 로그인 상태면 Supabase Storage 비공개 버킷(japanese-audio)의
     서명 URL/Blob URL, 로컬 개발이면 data/audio/<vol>/<파일>.
     음원이 없으면 대본을 Web Speech API(ja-JP)로 읽습니다.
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
  function norm(s) {
    return String(s || '')
      .replace(/[\u30A1-\u30F6]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0x60); })
      .replace(/[\s\u3000・·,，、.。()（）\[\]「」『』~〜\-–—/?!！？]/g, '')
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

  var BOOK4 = 'vol4-dokhae';
  var BOOK5 = 'vol5-cheonghae';
  var BOOK6 = 'vol6-hoehwa';
  var MODS = { '4': BOOK4, '5': BOOK5, '6': BOOK6 };

  var S = {
    dokhae: {
      view: 'list', kind: 'main', level: 'all', type: 'all', q: '', limit: 60,
      sel: null, openTr: {}, ans: {}, openGuide: {}, quiz: null, result: null, editing: null
    },
    cheonghae: {
      view: 'list', kind: 'main', level: 'all', q: '', limit: 60,
      sel: null, ans: {}, open: {}, dictAns: {}, extAns: {}, extOpen: {}, quiz: null, result: null
    },
    hoehwa: {
      view: 'list', part: 'all', level: 'all', q: '', limit: 60, sel: null,
      tab: 'main', openKo: {}, openRd: {}, answers: {}, openGuide: {}, editing: null
    }
  };
  var current = '';

  /* ========================================================================
     공통 조각
     ====================================================================== */
  function subjectBar(active) {
    if (window.App23 && App23.subjectBar) return App23.subjectBar(active);
    return '';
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
      'Supabase에 4·5·6권 데이터를 올리면 로그인한 기기에서 바로 열립니다. (README의 안내)</div>';
  }

  function loadingHTML(msg) {
    return '<div class="loading-wrap" style="min-height:40dvh"><div class="spinner"></div><div>' + esc(msg) + '</div></div>';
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

  function markButtons(key, mod) {
    var st = statusOf(key);
    return '<div class="seg small mseg">' +
      '<button class="' + (st.grade === 'known' ? 'on sage' : '') + '" data-action="v' + mod + '-mark" data-key="' + esc(key) + '" data-grade="good">기억해요</button>' +
      '<button class="' + (st.grade === 'review' ? 'on amber' : '') + '" data-action="v' + mod + '-mark" data-key="' + esc(key) + '" data-grade="hard">애매해요</button>' +
      '<button class="' + (st.grade === 'learning' ? 'on coral' : '') + '" data-action="v' + mod + '-mark" data-key="' + esc(key) + '" data-grade="again">몰라요</button>' +
      '</div>';
  }

  function noteBlock(key, editing, placeholder, mod) {
    var body = Store.getWordNote(key);
    if (editing === key) {
      return '<div class="md-note"><div class="wn-k"><span>메모</span></div>' +
        '<div class="note-editor"><textarea id="v46-note-input" placeholder="' + esc(placeholder) + '">' + esc(body) + '</textarea>' +
        '<div class="ne-foot"><span class="small dim">로그인하면 폰·PC에 함께 저장돼요</span>' +
        '<span class="row"><button class="btn sm ghost" data-action="v' + mod + '-note-cancel">취소</button>' +
        '<button class="btn sm primary" data-action="v' + mod + '-note-save" data-key="' + esc(key) + '">저장</button></span></div></div></div>';
    }
    return '<div class="md-note"><div class="wn-k"><span>메모</span>' +
      '<button class="add" data-action="v' + mod + '-note-edit" data-key="' + esc(key) + '">' + (body ? '고치기' : '+ 쓰기') + '</button></div>' +
      (body ? '<p>' + esc(body) + '</p>' : '<p class="dim">아직 없어요</p>') + '</div>';
  }

  function actionsRow(key, mod, extra) {
    var bm = Store.isBookmarked(key);
    return '<div class="md-acts">' +
      '<button class="btn sm ' + (bm ? 'on' : '') + '" data-action="v' + mod + '-bookmark" data-key="' + esc(key) + '">' +
      icon('star') + (bm ? '담음' : '북마크') + '</button>' +
      '<button class="btn sm" data-action="v' + mod + '-note-edit" data-key="' + esc(key) + '">' + icon('note') + '메모</button>' +
      (extra || '') + '</div>';
  }

  function speak(text, rate) {
    if (!text || !('speechSynthesis' in window)) { toast('이 기기에서는 음성 읽기를 쓸 수 없어요'); return; }
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(String(text));
      u.lang = 'ja-JP';
      u.rate = rate || 0.9;
      window.speechSynthesis.speak(u);
    } catch (e) { /* 기기 지원에 따름 */ }
  }

  function scriptText(q) {
    return (q.scriptLines || []).map(function (line) {
      var m = String(line).match(/^[^：:]{1,6}[：:]\s*(.*)$/);
      return m ? m[1] : line;
    }).join(' ');
  }

  function openSheet(html) {
    var sheetEl = $('#sheet .sheet');
    var wasOpen = $('#sheet') && !$('#sheet').hidden;
    var keep = wasOpen && sheetEl ? sheetEl.scrollTop : 0;
    $('#sheet-body').innerHTML = html;
    $('#sheet').hidden = false;
    document.body.style.overflow = 'hidden';
    if (sheetEl) sheetEl.scrollTop = wasOpen ? keep : 0;
  }
  function closeSheet() {
    $('#sheet').hidden = true;
    document.body.style.overflow = '';
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }
  function confirmAsk(title, body, okLabel) {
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

  /* ---------- 오디오 ---------- */
  var audioEl = null;
  var urlCache = {};
  var URL_TTL = 50 * 60 * 1000;
  function audioNode() {
    if (!audioEl) {
      audioEl = document.createElement('audio');
      audioEl.id = 'v46-audio';
      audioEl.preload = 'none';
      audioEl.style.display = 'none';
      document.body.appendChild(audioEl);
    }
    return audioEl;
  }
  function storageReady() { return !!(global.SB && SB.configured && SB.signedIn); }
  async function audioSrc(vol, file) {
    if (!file) return '';
    var local = 'data/audio/' + vol + '/' + file;
    if (!storageReady()) return local;
    var k = vol + '/' + file;
    if (urlCache[k] && (Date.now() - urlCache[k].at) < URL_TTL) return urlCache[k].url;
    var path = (vol === 'vol5' ? 'vol5/' : 'vol6/') + file;
    try {
      if (SB.storageSignedUrl) {
        var u = await SB.storageSignedUrl('japanese-audio', path, 3600);
        if (u) { urlCache[k] = { url: u, at: Date.now() }; return u; }
      }
    } catch (e) { /* Blob 으로 재시도 */ }
    try {
      if (SB.storageBlobUrl) {
        var b = await SB.storageBlobUrl('japanese-audio', path);
        if (b) { urlCache[k] = { url: b, at: Date.now() }; return b; }
      }
    } catch (e2) { /* 로컬 파일로 재시도 */ }
    return local;
  }
  async function playAudio(vol, file, rate) {
    if (!file) { toast('이 문항은 음원이 없어 대본 듣기를 써 주세요'); return; }
    var src = await audioSrc(vol, file);
    var a = audioNode();
    a.src = src;
    a.playbackRate = rate || 1;
    try {
      await a.play();
      toast((rate && rate < 1 ? '느린 속도로 ' : '') + '재생 중');
    } catch (e) {
      toast('재생을 시작하지 못했어요. 대본 듣기를 눌러 보세요');
    }
  }

  /* ---------- 블록(경어·부록) ---------- */
  function renderBlocks(blocks) {
    if (!blocks || !blocks.length) return '<p class="blk-p dim">내용이 없어요.</p>';
    return blocks.map(function (b) {
      var t = b.type;
      if (t === 'heading') return '<h3 class="blk-h">' + esc(b.text || b.heading) + '</h3>';
      if (t === 'paragraph') return '<p class="blk-p">' + esc(b.text) + '</p>';
      if (t === 'pattern') {
        return '<div class="blk-ex"><div class="ex-jp">' + esc(b.pattern || b.jp || '') + '</div>' +
          (b.description ? '<div class="ex-ko">' + esc(b.description) + '</div>' : '') +
          (b.ko ? '<div class="ex-ko">' + esc(b.ko) + '</div>' : '') + '</div>';
      }
      if (t === 'example') {
        return '<div class="blk-ex"><div class="ex-jp">' + esc(b.jp) + '</div>' +
          (b.reading_ko ? '<div class="ex-rd">' + esc(b.reading_ko) + '</div>' : '') +
          (b.ko ? '<div class="ex-ko">' + esc(b.ko) + '</div>' : '') + '</div>';
      }
      if (t === 'rule') return '<div class="blk rule"><div class="blk-k">규칙</div><div class="blk-t">' + esc(b.text) + '</div></div>';
      if (t === 'tip') return '<div class="blk tip"><div class="blk-k">팁</div><div class="blk-t">' + esc(b.text) + '</div></div>';
      if (t === 'warn') return '<div class="blk warn"><div class="blk-k">주의</div><div class="blk-t">' + esc(b.text) + '</div></div>';
      if (t === 'list') {
        var items = b.items || [];
        if (!items.length) return '';
        return '<ul class="blk-list">' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
      }
      if (t === 'table') return renderTable(b.rows);
      if (t === 'checklist') {
        var list = b.items && b.items.length ? b.items : String(b.text || '').split('\n').filter(Boolean);
        return '<ul class="blk-check">' + list.map(function (x) {
          return '<li><span class="cbx">' + icon('check') + '</span>' + esc(x) + '</li>';
        }).join('') + '</ul>';
      }
      return '<p class="blk-p">' + esc(b.text || b.heading || '') + '</p>';
    }).join('');
  }

  function renderTable(rows) {
    rows = rows || [];
    if (!rows.length) return '';
    var head = rows[0] || [];
    var body = rows.slice(1);
    return '<div class="blk-table"><table><thead><tr>' +
      head.map(function (c, i) { return '<th' + (i === 0 ? ' class="th0"' : '') + '>' + esc(c) + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      body.map(function (r) {
        return '<tr>' + (r || []).map(function (c, i) {
          return '<td' + (i === 0 ? ' class="td0"' : '') + '>' + esc(c) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }
  function renderTables(tables) {
    if (!tables || !tables.length) return '';
    return tables.map(function (t) { return renderTable(t); }).join('');
  }

  /* ---------- 문항 카드 (지문·청해 공용) ---------- */
  function choicesHTML(q, ans, mod, qkey) {
    var ai = (q.answerIndex >= 1 && q.answerIndex <= q.choices.length) ? q.answerIndex - 1 : 0;
    var answered = ans && ans.picked !== undefined;
    return '<div class="choices">' + q.choices.map(function (c, i) {
      var cls = '';
      if (answered) {
        if (i === ai) cls = 'correct';
        else if (i === ans.picked) cls = 'wrong';
      }
      return '<button class="choice ' + cls + '" data-action="v' + mod + '-choice" data-qkey="' + esc(qkey) + '" data-i="' + i + '"' + (answered ? ' disabled' : '') + '>' +
        '<span class="cn num">' + (i + 1) + '</span><span class="ct">' + esc(c) + '</span>' +
        (answered && i === ai ? icon('check') : '') + '</button>';
    }).join('') + '</div>';
  }

  function feedbackHTML(q, ans) {
    if (!ans || ans.picked === undefined) return '';
    var ai = (q.answerIndex >= 1 && q.answerIndex <= q.choices.length) ? q.answerIndex - 1 : 0;
    var ok = ans.picked === ai;
    return '<div class="feedback ' + (ok ? 'ok' : 'no') + '">' +
      '<div class="fb-h">' + icon(ok ? 'check' : 'x') + (ok ? '정답이에요' : '조금 달라요') + '</div>' +
      '<div class="fb-ko"><b>정답</b> · ' + esc(q.answerText || q.choices[ai] || '') + '</div>' +
      (q.explanation ? '<div class="fb-meta">' + esc(q.explanation) + '</div>' : '') +
      (q.page ? '<div class="fb-meta">p.' + q.page + '</div>' : '') +
      '</div>';
  }

  /* ========================================================================
     4권 · 독해
     ====================================================================== */
  function screenDokhae() {
    current = 'dokhae';
    if (DokhaeData.state === 'idle') {
      DokhaeData.load().then(function () {
        if (current === 'dokhae' && location.hash.indexOf('dokhae') !== -1) renderDokhae();
      });
    }
    renderDokhae();
  }

  function renderDokhae() {
    var el = $('#screen-dokhae');
    if (!el) return;
    var s = S.dokhae;

    if (DokhaeData.state !== 'ready') {
      el.innerHTML = subjectBar('dokhae') +
        (DokhaeData.state === 'error'
          ? '<div class="error-card" style="margin-top:14px"><b>불러오지 못했어요</b>' + esc(DokhaeData.error) + '</div>'
          : DokhaeData.state === 'locked'
            ? lockedHTML('4권 독해')
            : loadingHTML('4권 독해 지문 240편을 불러오는 중…'));
      return;
    }

    if (s.view === 'quiz') { renderDokhaeQuiz(); return; }

    updateTopProgress();
    var c = DokhaeData.counts();
    var total = c.passages;
    var learned = DokhaeData.passages.filter(function (p) { return Store.getProgress(BOOK4 + ':' + p.id); }).length;
    var known = DokhaeData.passages.filter(function (p) {
      var pr = Store.getProgress(BOOK4 + ':' + p.id); return pr && pr.status === 'known';
    }).length;
    var bm = Store.bookmarkKeysFor(BOOK4 + ':').length;

    var html = subjectBar('dokhae');
    html += '<div class="module-hero"><div class="mh-k">4권 · 독해</div>' +
      '<div class="mh-t">지문을 읽고 유형으로 푸는 힘</div>' +
      '<div class="mh-s">지문 ' + nf(total) + '편(본편 ' + nf(c.main) + ' · 보충 ' + nf(c.supplement) + ' · 모의 ' + nf(c.mock) + ') · 문제 ' + nf(c.questions) + '문항</div></div>';

    html += '<div class="mstats">' +
      '<div class="stat amber"><div class="st-k">학습한 지문</div><div class="st-v num">' + nf(learned) + '<small>/ ' + nf(total) + '</small></div></div>' +
      '<div class="stat"><div class="st-k">외움</div><div class="st-v num">' + nf(known) + '</div></div>' +
      '<div class="stat"><div class="st-k">북마크</div><div class="st-v num">' + nf(bm) + '</div></div>' +
      '</div>';

    html += '<div class="tabs2 v46-tabs" style="margin-top:12px">' +
      DokhaeData.kinds.map(function (k) {
        return '<button class="' + (s.kind === k.id ? 'on' : '') + '" data-action="v4-tab" data-kind="' + esc(k.id) + '">' + esc(k.label) + ' ' + nf(k.count) + '</button>';
      }).join('') +
      '<button class="' + (s.kind === 'guides' ? 'on' : '') + '" data-action="v4-tab" data-kind="guides">안내·부록 ' + nf(DokhaeData.guides.length) + '</button>' +
      '</div>';

    if (s.kind === 'guides') {
      html += '<div class="v46-guides">' + dokhaeGuidesHTML() + '</div>';
      el.innerHTML = html;
      window.scrollTo({ top: 0 });
      return;
    }

    html += '<div class="g-tools">' +
      '<div class="search">' + icon('search') +
      '<input id="v4-search" type="search" inputmode="search" autocomplete="off" placeholder="제목·본문·해석·유형으로 찾기" value="' + esc(s.q) + '" aria-label="독해 검색">' +
      '<button class="clr" data-action="v4-clear" aria-label="검색 지우기">' + icon('x') + '</button></div>' +
      '<div class="chips">' + DokhaeData.levelOptions().map(function (o) {
        return '<button class="chip ' + (s.level === o.id ? 'on' : '') + '" data-action="v4-level" data-level="' + esc(o.id) + '">' + esc(o.label) + ' <span class="c num">' + nf(o.count) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="g-select-row"><label class="g-select"><span>유형</span><select id="v4-type" aria-label="유형 필터">' +
      DokhaeData.typeOptions().map(function (o) {
        return '<option value="' + esc(o.id) + '"' + (s.type === o.id ? ' selected' : '') + '>' + esc(o.label) + ' (' + nf(o.count) + ')</option>';
      }).join('') + '</select></label>' +
      '<button class="btn sm" data-action="v4-quiz-all">' + icon('cards') + '이 조건 풀기</button></div>' +
      '</div>';

    html += '<div class="module-grid"><div class="module-col">' +
      '<div class="list-hd"><span class="lh-t"><span class="sec-name">' + esc(s.q ? '검색 결과' : (DokhaeData.kindInfo(s.kind) ? DokhaeData.kindInfo(s.kind).label : '독해 전체')) + '</span></span>' +
      '<span class="lh-c num" id="v4-count"></span></div>' +
      '<div id="v4-list"></div></div>' +
      '<div class="module-detail" id="v4-detail"></div></div>';

    el.innerHTML = html;
    bindDokhaeTools();
    renderDokhaeList();
    if (isDesktop()) renderDokhaeDetail();
  }

  function dokhaeGuidesHTML() {
    var s = S.dokhae;
    if (!DokhaeData.guides.length) return '<div class="empty"><b>안내 쪽이 없어요</b></div>';
    return DokhaeData.guides.map(function (g) {
      var open = !!s.openGuide[g.id];
      var head = '<button class="v46-acc-hd" data-action="v4-guide" data-key="' + g.id + '">' +
        '<span class="acc-t">' + esc(g.title) + '</span>' +
        '<span class="acc-r"><span class="small dim">' + esc(g.pageLabel) + '</span>' + icon(open ? 'down' : 'right') + '</span></button>';
      var body = open
        ? '<div class="v46-acc-body">' + (g.text ? '<p class="blk-p">' + esc(g.text) + '</p>' : '') + renderTables(g.tables) + '</div>'
        : '';
      return '<div class="v46-acc' + (open ? ' on' : '') + '">' + head + body + '</div>';
    }).join('');
  }

  function bindDokhaeTools() {
    var input = $('#v4-search');
    if (input) {
      input.addEventListener('input', debounce(function () {
        S.dokhae.q = input.value;
        S.dokhae.limit = 60;
        renderDokhaeList();
      }, 150));
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { input.value = ''; S.dokhae.q = ''; renderDokhaeList(); }
      });
    }
    var type = $('#v4-type');
    if (type) {
      type.addEventListener('change', function () {
        S.dokhae.type = type.value;
        S.dokhae.limit = 60;
        renderDokhae();
      });
    }
  }

  function dokhaePool() {
    var s = S.dokhae;
    return DokhaeData.filter({ q: s.q, kind: s.kind, level: s.level, type: s.type });
  }

  function renderDokhaeList() {
    var el = $('#v4-list');
    if (!el) return;
    var pool = dokhaePool();
    var shown = pool.slice(0, S.dokhae.limit);
    var countEl = $('#v4-count');
    if (countEl) countEl.textContent = nf(pool.length) + '편' + (S.dokhae.q ? ' · 전체 검색' : '');

    if (!pool.length) {
      el.innerHTML = '<div class="empty"><b>조건에 맞는 지문이 없어요</b>급수·유형을 바꾸거나 다른 말로 찾아보세요.</div>';
      if (isDesktop()) renderDokhaeDetail();
      return;
    }

    var html = '<div class="dlist">';
    shown.forEach(function (p) {
      var key = BOOK4 + ':' + p.id;
      var st = statusOf(key);
      var bm = Store.isBookmarked(key);
      html += '<button class="drow ' + (S.dokhae.sel === p.id ? 'sel' : '') + '" data-action="v4-open" data-key="' + p.id + '">' +
        '<span class="drow-no num">' + p.id + '</span>' +
        '<span class="drow-mid">' +
        '<span class="drow-t jp">' + esc(p.title) + '</span>' +
        '<span class="drow-s">' + esc(p.level) + (p.typeLabel ? ' · ' + esc(p.typeLabel) : '') +
        (p.pageLabel ? ' · ' + esc(p.pageLabel) : '') + ' · 문제 ' + p.questions.length + '</span>' +
        '</span>' +
        '<span class="drow-flag">' + (bm ? icon('star', 'star-on') : '') +
        '<span class="st ' + (st.grade === 'known' ? 'known' : st.grade === 'review' ? 'review' : st.grade === 'learning' ? 'learning' : '') + '"></span></span>' +
        '</button>';
    });
    html += '</div>';
    if (pool.length > shown.length) {
      html += '<button class="btn load-more" data-action="v4-more">' + (pool.length - shown.length) + '편 더 보기</button>';
    }
    el.innerHTML = html;
  }

  function renderDokhaeDetail() {
    var col = $('#v4-detail');
    if (!col) return;
    var p = S.dokhae.sel ? DokhaeData.passage(S.dokhae.sel) : null;
    if (!p) {
      col.innerHTML = '<div class="detail-empty">왼쪽에서 지문을 고르면<br>본문·표·문항이 여기에 펼쳐져요.</div>';
      return;
    }
    col.innerHTML = dokhaeDetailHTML(p);
  }

  function dokhaeAnswersOf(p) { return S.dokhae.ans; }

  function dokhaeDetailHTML(p) {
    var key = BOOK4 + ':' + p.id;
    var bm = Store.isBookmarked(key);
    var st = statusOf(key);
    var trOpen = !!S.dokhae.openTr[p.id];
    var ans = dokhaeAnswersOf(p);

    var html = '<div class="mdetail v46-detail">' +
      '<div class="spread"><span class="badge amber">4권 독해 · ' + esc(p.kindLabel) + ' No.' + p.id + '</span>' +
      '<span class="small dim">' + esc(p.pageLabel) + '</span></div>' +
      '<div class="md-title jp">' + esc(p.title) + '</div>' +
      '<div class="md-meta">' + esc(p.level) + (p.typeInfo ? ' · ' + esc(p.typeInfo) : '') +
      (st.grade !== 'none' ? ' · ' + esc(st.label) : '') + '</div>' +
      actionsRow(key, '4', '<button class="btn sm primary" data-action="v4-quiz-start" data-key="' + p.id + '">' + icon('cards') + '문제 ' + p.questions.length + '문항 풀기</button>');

    if (p.guide) {
      html += '<div class="blk tip" style="margin-top:12px"><div class="blk-k">읽기 안내</div><div class="blk-t">' + esc(p.guide) + '</div></div>';
    }
    if (p.condition) {
      html += '<div class="blk rule" style="margin-top:12px"><div class="blk-k">조건</div><div class="blk-t">' + esc(p.condition) + '</div></div>';
    }

    html += '<div class="v46-passage">' + p.paras.map(function (t) {
      return '<p class="v4-para">' + esc(t) + '</p>';
    }).join('') + '</div>';

    if (p.tables.length) html += '<div class="v46-tables">' + renderTables(p.tables) + '</div>';

    if (p.translations.length) {
      html += '<button class="sec-toggle ' + (trOpen ? 'on' : '') + '" data-action="v4-tr" data-key="' + p.id + '" aria-expanded="' + trOpen + '">' +
        '<span>문장별 해석</span><span class="st-r"><span class="small dim">' + p.translations.length + '문장</span>' + icon(trOpen ? 'down' : 'right') + '</span></button>';
      if (trOpen) {
        html += '<div class="v4-tr-list">' + p.translations.map(function (t, i) {
          return '<div class="v4-tr"><div class="tr-n num">' + (i + 1) + '</div><div class="tr-mid">' +
            '<div class="tr-jp jp">' + esc(t.jp) + '</div>' +
            (t.reading ? '<div class="tr-rd">' + esc(t.reading) + '</div>' : '') +
            (t.ko ? '<div class="tr-ko">' + esc(t.ko) + '</div>' : '') +
            '</div></div>';
        }).join('') + '</div>';
      }
    }

    /* 문항 */
    html += '<div class="section-hd" style="margin:18px 2px 6px"><h2>문항 ' + p.questions.length + '</h2><span class="small dim">보기를 누르면 바로 채점</span></div>';
    p.questions.forEach(function (q, i) {
      var qkey = p.id + ':' + q.num;
      var a = ans[qkey];
      html += '<div class="v46-qcard" data-qcard="' + esc(qkey) + '">' +
        '<div class="qc-hd"><span class="qc-n num">Q' + (i + 1) + '</span><span class="qc-q jp">' + esc(q.question) + '</span></div>' +
        choicesHTML({ choices: q.choices, answerIndex: q.answer_index, answerText: q.answer_text, explanation: q.explanation, page: q.page }, a, '4', qkey) +
        feedbackHTML({ choices: q.choices, answerIndex: q.answer_index, answerText: q.answer_text, explanation: q.explanation, page: q.page }, a) +
        '</div>';
    });

    html += '<div class="v46-exp"><div class="blk-k">해설</div><div class="blk-t">' + esc(p.explanation || '—') + '</div></div>';
    html += markButtons(key, '4');
    html += noteBlock(key, S.dokhae.editing, p.title + ' 독해 메모', '4');
    html += '<div class="md-next">' + dokhaePrevNext(p) + '</div>';
    html += '<div class="md-src">4권 독해 · ' + esc(p.kindLabel) + ' · ' + esc(p.pageLabel) + '</div>';
    html += '</div>';
    return html;
  }

  function dokhaePrevNext(p) {
    var pool = dokhaePool();
    var idx = pool.findIndex(function (x) { return x.id === p.id; });
    return '<button class="btn sm" data-action="v4-step" data-dir="-1"' + (idx <= 0 ? ' disabled' : '') + '>' + icon('left') + '이전</button>' +
      '<button class="btn sm" data-action="v4-step" data-dir="1"' + (idx === -1 || idx >= pool.length - 1 ? ' disabled' : '') + '>다음' + icon('right') + '</button>';
  }

  function openDokhae(id) {
    var p = DokhaeData.passage(id);
    if (!p) return;
    S.dokhae.sel = p.id;
    if (isDesktop()) {
      if (S.dokhae.view !== 'list') { S.dokhae.view = 'list'; renderDokhae(); }
      renderDokhaeDetail();
      $$('#v4-list .drow').forEach(function (r) { r.classList.toggle('sel', r.getAttribute('data-key') === String(p.id)); });
      var row = $('#v4-list .drow[data-key="' + p.id + '"]');
      if (row) row.scrollIntoView({ block: 'nearest' });
    } else {
      openSheet(dokhaeDetailHTML(p));
      $$('#v4-list .drow').forEach(function (r) { r.classList.toggle('sel', r.getAttribute('data-key') === String(p.id)); });
    }
  }

  function stepDokhae(dir) {
    var pool = dokhaePool();
    var idx = pool.findIndex(function (x) { return x.id === S.dokhae.sel; });
    if (idx === -1) return;
    var next = pool[idx + dir];
    if (!next) return;
    openDokhae(next.id);
  }

  /* ---------- 4권 퀴즈 ---------- */
  function startDokhaeQuiz(passageIds, title) {
    var qs = [];
    passageIds.forEach(function (id) {
      var p = DokhaeData.passage(id);
      if (!p) return;
      p.questions.forEach(function (q) {
        qs.push({
          passage: p, num: q.num, question: q.question, choices: q.choices,
          answerIndex: q.answer_index, answerText: q.answer_text,
          explanation: q.explanation, page: q.page, typeInfo: p.typeInfo, title: p.title
        });
      });
    });
    if (!qs.length) { toast('이 조건에는 문항이 없어요'); return; }
    var cap = 30;
    if (qs.length > cap) qs = qs.slice(0, cap);
    S.dokhae.quiz = {
      qs: qs, idx: 0, picked: null, answered: false, correct: false,
      answers: [], title: title, startedAt: Date.now()
    };
    S.dokhae.result = null;
    S.dokhae.view = 'quiz';
    closeSheet();
    renderDokhae();
  }

  function renderDokhaeQuiz() {
    var el = $('#screen-dokhae');
    var qz = S.dokhae.quiz;
    if (!qz) { S.dokhae.view = 'list'; renderDokhae(); return; }
    if (S.dokhae.result) { el.innerHTML = subjectBar('dokhae') + quizResultHTML(S.dokhae.result, '4'); window.scrollTo({ top: 0 }); return; }

    var q = qz.qs[qz.idx];
    if (!q) { finishDokhaeQuiz(); return; }
    var ai = (q.answerIndex >= 1 && q.answerIndex <= q.choices.length) ? q.answerIndex - 1 : 0;

    var html = subjectBar('dokhae');
    html += '<div class="quiz-wrap">' +
      '<div class="spread" style="margin-bottom:8px"><div class="small dim">' + esc(qz.title) + ' · p.' + q.page + '</div>' +
      '<button class="btn sm ghost" data-action="v4-quit">그만두기</button></div>' +
      '<div class="q-progress"><div class="bar"><i style="width:' + pct(qz.idx + (qz.answered ? 1 : 0), qz.qs.length) + '%"></i></div>' +
      '<span class="qn num">' + (qz.idx + 1) + ' / ' + qz.qs.length + '</span></div>' +
      '<div class="q-prompt"><div class="qp-k">' + esc(q.title) + ' · ' + esc(q.typeInfo) + '</div>' +
      '<div class="qp-jp qp-q">' + esc(q.question) + '</div></div>' +
      '<div class="choices">' + q.choices.map(function (c, i) {
        var cls = '';
        if (qz.answered) { if (i === ai) cls = 'correct'; else if (i === qz.picked) cls = 'wrong'; }
        return '<button class="choice ' + cls + '" data-action="v4-q-choice" data-i="' + i + '"' + (qz.answered ? ' disabled' : '') + '>' +
          '<span class="cn num">' + (i + 1) + '</span><span class="ct">' + esc(c) + '</span>' +
          (qz.answered && i === ai ? icon('check') : '') + '</button>';
      }).join('') + '</div>';

    if (qz.answered) {
      html += '<div class="feedback ' + (qz.correct ? 'ok' : 'no') + '">' +
        '<div class="fb-h">' + icon(qz.correct ? 'check' : 'x') + (qz.correct ? '정답이에요' : '조금 달라요') + '</div>' +
        '<div class="fb-ko"><b>정답</b> · ' + esc(q.answerText) + '</div>' +
        (q.explanation ? '<div class="fb-meta">' + esc(q.explanation) + '</div>' : '') +
        '<div class="fb-meta">p.' + q.page + '</div></div>' +
        '<div class="quiz-foot"><button class="btn solid" data-action="v4-q-next">' + (qz.idx + 1 >= qz.qs.length ? '결과 보기' : '다음 문제') + icon('right') + '</button></div>';
    }
    html += '</div>';
    el.innerHTML = html;
    window.scrollTo({ top: 0 });
  }

  function answerDokhaeQuiz(i) {
    return answerQuiz(S.dokhae, i, function () { renderDokhaeQuiz(); });
  }

  /* 퀴즈 공통 (4·5권) */
  function answerQuiz(state, i, redraw) {
    var qz = state.quiz;
    if (!qz || qz.answered) return;
    var q = qz.qs[qz.idx];
    var ai = (q.answerIndex >= 1 && q.answerIndex <= q.choices.length) ? q.answerIndex - 1 : 0;
    qz.picked = i;
    qz.correct = i === ai;
    qz.answered = true;
    qz.answers.push({ q: q, picked: i, correct: qz.correct, ai: ai });
    redraw();
  }

  function finishDokhaeQuiz() {
    var qz = S.dokhae.quiz;
    if (!qz) return;
    var correct = qz.answers.filter(function (a) { return a.correct; }).length;
    S.dokhae.result = {
      total: qz.answers.length, all: qz.qs.length, correct: correct,
      wrong: qz.answers.filter(function (a) { return !a.correct; }),
      seconds: Math.max(1, Math.round((Date.now() - qz.startedAt) / 1000)),
      title: qz.title
    };
    if (qz.answers.length) Store.logModuleQuiz('dokhae', qz.title, correct, qz.answers.length);
    renderDokhae();
  }

  function quizResultHTML(r, mod) {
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
          '<div class="rw-q">' + esc(a.q.question) + '</div>' +
          '<div class="rw-a">정답 · ' + esc(a.q.answerText) + '</div>' +
          (a.q.explanation ? '<div class="rw-ex">' + esc(a.q.explanation) + '</div>' : '') +
          '</div></div>';
      }).join('') + '</div>';
    } else {
      html += '<div class="small muted" style="margin-top:10px">전부 맞았어요.</div>';
    }
    html += '<div class="row" style="margin-top:16px;gap:8px">' +
      (r.wrong.length ? '<button class="btn primary" data-action="v' + mod + '-q-retry">' + icon('refresh') + '틀린 ' + r.wrong.length + '개 다시</button>' : '') +
      '<button class="btn" data-action="v' + mod + '-q-back">' + icon('cards') + '목록으로</button></div>' +
      '</div></div>';
    return html;
  }

  function retryQuiz(state, mod) {
    var r = state.result;
    if (!r || !r.wrong.length) return;
    state.quiz = {
      qs: r.wrong.map(function (a) { return a.q; }), idx: 0, picked: null, answered: false,
      correct: false, answers: [], title: r.title + ' · 틀린 문제', startedAt: Date.now()
    };
    state.result = null;
    state.view = 'quiz';
    if (mod === '4') renderDokhae(); else renderCheonghae();
  }

  /* ========================================================================
     5권 · 청해
     ====================================================================== */
  function screenCheonghae() {
    current = 'cheonghae';
    if (CheonghaeData.state === 'idle') {
      CheonghaeData.load().then(function () {
        if (current === 'cheonghae' && location.hash.indexOf('cheonghae') !== -1) renderCheonghae();
      });
    }
    renderCheonghae();
  }

  var C5_TABS = [
    { id: 'main', label: '본편' },
    { id: 'mock', label: '모의고사' },
    { id: 'immediate', label: '바로 풀기' },
    { id: 'dictation', label: '딕테이션' },
    { id: 'speech', label: '발화 집중' },
    { id: 'example', label: '공식 예제' }
  ];

  function renderCheonghae() {
    var el = $('#screen-cheonghae');
    if (!el) return;
    var s = S.cheonghae;

    if (CheonghaeData.state !== 'ready') {
      el.innerHTML = subjectBar('cheonghae') +
        (CheonghaeData.state === 'error'
          ? '<div class="error-card" style="margin-top:14px"><b>불러오지 못했어요</b>' + esc(CheonghaeData.error) + '</div>'
          : CheonghaeData.state === 'locked'
            ? lockedHTML('5권 청해')
            : loadingHTML('5권 청해 276문항과 음원을 불러오는 중…'));
      return;
    }

    if (s.view === 'quiz') { renderCheonghaeQuiz(); return; }

    updateTopProgress();
    var c = CheonghaeData.counts();
    var learned = CheonghaeData.questions.filter(function (q) { return Store.getProgress(BOOK5 + ':' + q.seq); }).length;
    var known = CheonghaeData.questions.filter(function (q) {
      var pr = Store.getProgress(BOOK5 + ':' + q.seq); return pr && pr.status === 'known';
    }).length;
    var bm = Store.bookmarkKeysFor(BOOK5 + ':').length;

    var html = subjectBar('cheonghae');
    html += '<div class="module-hero"><div class="mh-k">5권 · 청해</div>' +
      '<div class="mh-t">듣고, 받아 적고, 말로 잇기</div>' +
      '<div class="mh-s">문제 ' + nf(c.questions) + '문항(본편 ' + nf(c.main) + ' · 모의 ' + nf(c.mock) + ' · 바로 풀기 ' + nf(c.immediate) + ') · 딕테이션 ' + nf(c.dictation) + ' · 음원 74개</div></div>';

    html += '<div class="mstats">' +
      '<div class="stat amber"><div class="st-k">학습한 문항</div><div class="st-v num">' + nf(learned) + '<small>/ ' + nf(c.questions) + '</small></div></div>' +
      '<div class="stat"><div class="st-k">외움</div><div class="st-v num">' + nf(known) + '</div></div>' +
      '<div class="stat"><div class="st-k">북마크</div><div class="st-v num">' + nf(bm) + '</div></div>' +
      '</div>';

    html += '<div class="tabs2 v46-tabs v46-tabs6" style="margin-top:12px">' +
      C5_TABS.map(function (t) {
        var count = t.id === 'dictation' ? c.dictation : t.id === 'speech' ? c.speech : t.id === 'example' ? c.examples : (c[t.id] || 0);
        return '<button class="' + (s.kind === t.id ? 'on' : '') + '" data-action="v5-tab" data-kind="' + t.id + '">' + t.label + ' ' + nf(count) + '</button>';
      }).join('') + '</div>';

    if (s.kind === 'dictation' || s.kind === 'speech' || s.kind === 'example') {
      html += '<div class="v46-extra" id="v5-extra">' + cheonghaeExtraHTML() + '</div>';
      el.innerHTML = html;
      window.scrollTo({ top: 0 });
      return;
    }

    html += '<div class="g-tools">' +
      '<div class="search">' + icon('search') +
      '<input id="v5-search" type="search" inputmode="search" autocomplete="off" placeholder="문항·대본·해석으로 찾기" value="' + esc(s.q) + '" aria-label="청해 검색">' +
      '<button class="clr" data-action="v5-clear" aria-label="검색 지우기">' + icon('x') + '</button></div>' +
      '<div class="chips">' + CheonghaeData.levelOptions().map(function (o) {
        return '<button class="chip ' + (s.level === o.id ? 'on' : '') + '" data-action="v5-level" data-level="' + esc(o.id) + '">' + esc(o.label) + ' <span class="c num">' + nf(o.count) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="g-select-row"><span class="small dim">' + (s.kind === 'immediate' ? '음원 74개 · 보통/느린 속도' : '대본은 TTS로 들을 수 있어요') + '</span>' +
      '<button class="btn sm" data-action="v5-quiz-all">' + icon('cards') + '이 조건 풀기</button></div>' +
      '</div>';

    html += '<div class="module-grid"><div class="module-col">' +
      '<div class="list-hd"><span class="lh-t"><span class="sec-name">' + esc(tabLabel(s.kind)) + '</span></span>' +
      '<span class="lh-c num" id="v5-count"></span></div>' +
      '<div id="v5-list"></div></div>' +
      '<div class="module-detail" id="v5-detail"></div></div>';

    el.innerHTML = html;
    bindCheonghaeTools();
    renderCheonghaeList();
    if (isDesktop()) renderCheonghaeDetail();
  }

  function tabLabel(id) {
    for (var i = 0; i < C5_TABS.length; i++) if (C5_TABS[i].id === id) return C5_TABS[i].label;
    return '청해';
  }

  function bindCheonghaeTools() {
    var input = $('#v5-search');
    if (input) {
      input.addEventListener('input', debounce(function () {
        S.cheonghae.q = input.value;
        S.cheonghae.limit = 60;
        renderCheonghaeList();
      }, 150));
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { input.value = ''; S.cheonghae.q = ''; renderCheonghaeList(); }
      });
    }
  }

  function cheonghaePool() {
    var s = S.cheonghae;
    return CheonghaeData.filter({ q: s.q, kind: s.kind, level: s.level });
  }

  function renderCheonghaeList() {
    var el = $('#v5-list');
    if (!el) return;
    var pool = cheonghaePool();
    var shown = pool.slice(0, S.cheonghae.limit);
    var countEl = $('#v5-count');
    if (countEl) countEl.textContent = nf(pool.length) + '문항' + (S.cheonghae.q ? ' · 전체 검색' : '');

    if (!pool.length) {
      el.innerHTML = '<div class="empty"><b>조건에 맞는 문항이 없어요</b>급수를 바꾸거나 다른 말로 찾아보세요.</div>';
      if (isDesktop()) renderCheonghaeDetail();
      return;
    }

    var html = '<div class="clist">';
    shown.forEach(function (q) {
      var key = BOOK5 + ':' + q.seq;
      var st = statusOf(key);
      var bm = Store.isBookmarked(key);
      html += '<button class="crow ' + (S.cheonghae.sel === q.id ? 'sel' : '') + '" data-action="v5-open" data-key="' + esc(q.id) + '">' +
        '<span class="crow-no num">' + q.num + '</span>' +
        '<span class="crow-mid">' +
        '<span class="crow-t jp">' + esc(q.question) + '</span>' +
        '<span class="crow-s">' + esc(q.level) + ' · ' + esc(q.type) + ' · p.' + q.page +
        (q.audio ? ' · <b class="au">음원</b>' : '') + (q.sharedScript ? ' · 공유 대본' : '') + '</span>' +
        '</span>' +
        '<span class="crow-flag">' + (bm ? icon('star', 'star-on') : '') +
        '<span class="st ' + (st.grade === 'known' ? 'known' : st.grade === 'review' ? 'review' : st.grade === 'learning' ? 'learning' : '') + '"></span></span>' +
        '</button>';
    });
    html += '</div>';
    if (pool.length > shown.length) {
      html += '<button class="btn load-more" data-action="v5-more">' + (pool.length - shown.length) + '문항 더 보기</button>';
    }
    el.innerHTML = html;
  }

  function renderCheonghaeDetail() {
    var col = $('#v5-detail');
    if (!col) return;
    var q = S.cheonghae.sel ? CheonghaeData.question(S.cheonghae.sel) : null;
    if (!q) {
      col.innerHTML = '<div class="detail-empty">왼쪽에서 문항을 고르면<br>음원·대본·해석이 여기에 펼쳐져요.</div>';
      return;
    }
    col.innerHTML = cheonghaeDetailHTML(q);
  }

  function cheonghaeDetailHTML(q) {
    var key = BOOK5 + ':' + q.seq;
    var bm = Store.isBookmarked(key);
    var st = statusOf(key);
    var ans = S.cheonghae.ans[q.id];
    var openScript = !!S.cheonghae.open[q.id + '|script'];
    var openTrans = !!S.cheonghae.open[q.id + '|trans'];
    var openExpl = !!S.cheonghae.open[q.id + '|expl'];
    var audio = { choices: q.choices, answerIndex: q.answerIndex, answerText: q.answerText, explanation: q.explanation, page: q.page };

    var html = '<div class="mdetail v46-detail">' +
      '<div class="spread"><span class="badge amber">5권 청해 · ' + esc(q.level) + '</span>' +
      '<span class="small dim">문항 p.' + q.page + (q.scriptPage ? ' · 대본 p.' + q.scriptPage : '') + '</span></div>' +
      '<div class="md-title">' + esc(q.question) + '</div>' +
      '<div class="md-meta">' + esc(q.setId) + ' · ' + esc(q.type) + (st.grade !== 'none' ? ' · ' + esc(st.label) : '') + '</div>' +
      actionsRow(key, '5') +
      '<div class="audio-bar">' +
      (q.audio
        ? '<button class="btn sm primary" data-action="v5-play" data-file="' + esc(q.audio) + '" data-rate="1">' + icon('speaker') + '보통 속도</button>' +
          (q.audioSlow ? '<button class="btn sm" data-action="v5-play" data-file="' + esc(q.audioSlow) + '" data-rate="0.75">' + icon('clock') + '느린 속도</button>' : '')
        : '<span class="badge">음원 없음</span>') +
      '<button class="btn sm" data-action="v5-tts" data-key="' + esc(q.id) + '">' + icon('speaker') + '대본 듣기</button>' +
      '</div>' +
      (q.audioNote && !(!q.audio && q.audioNote.indexOf('음원 없음 — 대본을 TTS로 재생') === 0)
        ? '<div class="small dim" style="margin-top:-2px">' + esc(q.audioNote) + '</div>' : '') +
      (q.sharedScript ? '<div class="v46-note">' + icon('layers') + '같은 세트의 통합 문항은 하나의 대본을 함께 씁니다.</div>' : '');

    html += '<div class="v46-qbody" data-qcard="' + esc(q.id) + '">' + choicesHTML(audio, ans, '5', q.id) + feedbackHTML(audio, ans) + '</div>';

    html += '<div class="sec-toggle ' + (openScript ? 'on' : '') + '" data-action="v5-toggle" data-sec="script" data-key="' + esc(q.id) + '" aria-expanded="' + openScript + '">' +
      '<span>대본</span><span class="st-r"><span class="small dim">' + q.scriptLines.length + '줄</span>' + icon(openScript ? 'down' : 'right') + '</span></div>';
    if (openScript) {
      html += '<div class="v46-script">' + q.scriptLines.map(function (line) {
        var m = String(line).match(/^([^：:]{1,6})[：:]\s*(.*)$/);
        var who = m ? m[1] : '';
        var body = m ? m[2] : line;
        return '<div class="sc-line">' + (who ? '<span class="sc-who">' + esc(who) + '</span>' : '') +
          '<span class="sc-txt jp">' + esc(body) + '</span>' +
          '<button class="sc-spk" data-action="v5-tts-text" data-text="' + esc(body) + '" aria-label="이 줄 듣기">' + icon('speaker') + '</button></div>';
      }).join('') + '</div>';
    }

    html += '<div class="sec-toggle ' + (openTrans ? 'on' : '') + '" data-action="v5-toggle" data-sec="trans" data-key="' + esc(q.id) + '" aria-expanded="' + openTrans + '">' +
      '<span>해석</span><span class="st-r">' + icon(openTrans ? 'down' : 'right') + '</span></div>';
    if (openTrans) html += '<div class="v46-trans jp">' + esc(q.translationKo || '해석이 없어요.') + '</div>';

    html += '<div class="sec-toggle ' + (openExpl ? 'on' : '') + '" data-action="v5-toggle" data-sec="expl" data-key="' + esc(q.id) + '" aria-expanded="' + openExpl + '">' +
      '<span>해설</span><span class="st-r">' + icon(openExpl ? 'down' : 'right') + '</span></div>';
    if (openExpl) html += '<div class="v46-trans">' + esc(q.explanation || '해설이 없어요.') + '</div>';

    html += markButtons(key, '5');
    html += noteBlock(key, S.cheonghae.editing, '이 문항 메모', '5');
    html += '<div class="md-next">' + cheonghaePrevNext(q) + '</div>';
    html += '<div class="md-src">5권 청해 · ' + esc(q.setId) + ' · 문항 p.' + q.page + '</div>';
    html += '</div>';
    return html;
  }

  function cheonghaePrevNext(q) {
    var pool = cheonghaePool();
    var idx = pool.findIndex(function (x) { return x.id === q.id; });
    return '<button class="btn sm" data-action="v5-step" data-dir="-1"' + (idx <= 0 ? ' disabled' : '') + '>' + icon('left') + '이전</button>' +
      '<button class="btn sm" data-action="v5-step" data-dir="1"' + (idx === -1 || idx >= pool.length - 1 ? ' disabled' : '') + '>다음' + icon('right') + '</button>';
  }

  function openCheonghae(id) {
    var q = CheonghaeData.question(id);
    if (!q) return;
    S.cheonghae.sel = q.id;
    if (isDesktop()) {
      if (S.cheonghae.view !== 'list') { S.cheonghae.view = 'list'; renderCheonghae(); }
      renderCheonghaeDetail();
      $$('#v5-list .crow').forEach(function (r) { r.classList.toggle('sel', r.getAttribute('data-key') === q.id); });
      var row = $('#v5-list .crow[data-key="' + q.id + '"]');
      if (row) row.scrollIntoView({ block: 'nearest' });
    } else {
      openSheet(cheonghaeDetailHTML(q));
      $$('#v5-list .crow').forEach(function (r) { r.classList.toggle('sel', r.getAttribute('data-key') === q.id); });
    }
  }

  function stepCheonghae(dir) {
    var pool = cheonghaePool();
    var idx = pool.findIndex(function (x) { return x.id === S.cheonghae.sel; });
    if (idx === -1) return;
    var next = pool[idx + dir];
    if (!next) return;
    openCheonghae(next.id);
  }

  /* ---------- 5권 부가 학습 (딕테이션·발화·예제) ---------- */
  function cheonghaeExtraHTML() {
    var s = S.cheonghae;
    if (s.kind === 'dictation') return dictationHTML();
    if (s.kind === 'speech') return speechHTML();
    return exampleHTML();
  }

  function dictationHTML() {
    var list = CheonghaeData.dictation;
    if (!list.length) return '<div class="empty"><b>딕테이션이 없어요</b></div>';
    return '<div class="list-hd"><span class="lh-t">딕테이션 20 · 빈칸 받아쓰기</span><span class="lh-c num">' + list.length + '개</span></div>' +
      '<div class="v46-cards">' + list.map(function (d) {
        var st = S.cheonghae.dictAns[d.num];
        var done = st && st.checked;
        return '<div class="v46-card">' +
          '<div class="vc-hd"><span class="badge amber">' + esc(d.tag) + '</span><span class="small dim">p.' + d.page + '</span></div>' +
          '<div class="vc-jp jp">' + esc(d.sentence) + '</div>' +
          (d.hint ? '<div class="small dim">힌트 · ' + esc(d.hint) + '</div>' : '') +
          '<div class="dict-row"><input class="dict-input" id="dict-' + d.num + '" type="text" autocomplete="off" spellcheck="false" placeholder="빈칸에 들어갈 말" value="' + esc(st ? st.typed : '') + '"' + (done ? ' disabled' : '') + '>' +
          '<button class="btn sm primary" data-action="v5-dict-check" data-num="' + d.num + '">확인</button>' +
          '<button class="btn sm" data-action="v5-dict-reveal" data-num="' + d.num + '">정답</button></div>' +
          (done
            ? '<div class="feedback ' + (st.ok ? 'ok' : 'no') + '" style="margin-top:8px"><div class="fb-h">' + icon(st.ok ? 'check' : 'x') + (st.ok ? '정답이에요' : '다시 들어 보세요') + '</div>' +
              '<div class="fb-ko"><b>정답</b> · ' + esc(d.answer) + '</div>' +
              '<div class="fb-meta">' + esc(d.fullSentence) + '</div>' +
              '<div class="fb-meta">' + esc(d.source) + '</div></div>'
            : '') +
          '</div>';
      }).join('') + '</div>';
  }

  function speechHTML() {
    var list = CheonghaeData.speechFocus;
    if (!list.length) return '<div class="empty"><b>발화 집중 문항이 없어요</b></div>';
    return '<div class="list-hd"><span class="lh-t">발화 표현 집중 6 · 그림 상황에 맞는 말 고르기</span><span class="lh-c num">' + list.length + '개</span></div>' +
      '<div class="v46-cards">' + list.map(function (x) {
        var q = { choices: x.choices, answerIndex: x.answerIndex, answerText: x.answerText, explanation: x.explanation, page: x.page };
        var ans = S.cheonghae.extAns['speech:' + x.num];
        return '<div class="v46-card" data-qcard="speech:' + x.num + '">' +
          '<div class="vc-hd"><span class="badge amber">' + esc(x.level) + '</span><span class="small dim">p.' + x.page + '</span></div>' +
          '<div class="vc-sit">' + esc(x.situation) + '</div>' +
          '<div class="small dim" style="margin-top:6px">이 상황에서 할 말은?</div>' +
          choicesHTML(q, ans, '5', 'speech:' + x.num) +
          feedbackHTML(q, ans) +
          '</div>';
      }).join('') + '</div>';
  }

  function exampleHTML() {
    var list = CheonghaeData.examples;
    if (!list.length) return '<div class="empty"><b>공식 예제가 없어요</b></div>';
    return '<div class="list-hd"><span class="lh-t">공식 형식 예제 6 · 실제 시험 형식</span><span class="lh-c num">' + list.length + '개</span></div>' +
      '<div class="v46-cards">' + list.map(function (x) {
        var q = { choices: x.choices, answerIndex: x.answerIndex, answerText: x.answerText, explanation: x.explanation, page: x.page };
        var ans = S.cheonghae.extAns['example:' + x.num];
        var open = !!S.cheonghae.extOpen['example:' + x.num];
        return '<div class="v46-card" data-qcard="example:' + x.num + '">' +
          '<div class="vc-hd"><span class="badge amber">' + esc(x.tag) + '</span><span class="small dim">p.' + x.page + '</span></div>' +
          '<div class="vc-sit">' + esc(x.situation) + '</div>' +
          '<div class="vc-jp jp" style="margin-top:6px">' + esc(x.question) + '</div>' +
          choicesHTML(q, ans, '5', 'example:' + x.num) +
          feedbackHTML(q, ans) +
          '<button class="sec-toggle" data-action="v5-ext-script" data-num="' + x.num + '" aria-expanded="' + open + '">' +
          '<span>대본</span><span class="st-r">' + icon(open ? 'down' : 'right') + '</span></button>' +
          (open ? '<div class="v46-script"><div class="sc-line"><span class="sc-txt jp">' + esc(x.script) + '</span>' +
            '<button class="sc-spk" data-action="v5-tts-text" data-text="' + esc(x.script) + '" aria-label="대본 듣기">' + icon('speaker') + '</button></div></div>' : '') +
          '</div>';
      }).join('') + '</div>';
  }

  function startCheonghaeQuiz(qs, title) {
    if (!qs.length) { toast('이 조건에는 문항이 없어요'); return; }
    qs = qs.slice(0, 30).map(function (q) {
      return {
        question: q.question, choices: q.choices, answerIndex: q.answerIndex,
        answerText: q.answerText, explanation: q.explanation, page: q.page,
        typeInfo: q.level + ' · ' + q.type + ' · ' + q.setId, title: q.setId
      };
    });
    S.cheonghae.quiz = { qs: qs, idx: 0, picked: null, answered: false, correct: false, answers: [], title: title, startedAt: Date.now() };
    S.cheonghae.result = null;
    S.cheonghae.view = 'quiz';
    closeSheet();
    renderCheonghae();
  }

  function renderCheonghaeQuiz() {
    var el = $('#screen-cheonghae');
    var qz = S.cheonghae.quiz;
    if (!qz) { S.cheonghae.view = 'list'; renderCheonghae(); return; }
    if (S.cheonghae.result) { el.innerHTML = subjectBar('cheonghae') + quizResultHTML(S.cheonghae.result, '5'); window.scrollTo({ top: 0 }); return; }
    var q = qz.qs[qz.idx];
    if (!q) { finishCheonghaeQuiz(); return; }
    var ai = (q.answerIndex >= 1 && q.answerIndex <= q.choices.length) ? q.answerIndex - 1 : 0;

    var html = subjectBar('cheonghae');
    html += '<div class="quiz-wrap">' +
      '<div class="spread" style="margin-bottom:8px"><div class="small dim">' + esc(qz.title) + ' · p.' + q.page + '</div>' +
      '<button class="btn sm ghost" data-action="v5-quit">그만두기</button></div>' +
      '<div class="q-progress"><div class="bar"><i style="width:' + pct(qz.idx + (qz.answered ? 1 : 0), qz.qs.length) + '%"></i></div>' +
      '<span class="qn num">' + (qz.idx + 1) + ' / ' + qz.qs.length + '</span></div>' +
      '<div class="q-prompt"><div class="qp-k">' + esc(q.typeInfo) + '</div>' +
      '<div class="qp-jp qp-q">' + esc(q.question) + '</div></div>' +
      '<div class="choices">' + q.choices.map(function (c, i) {
        var cls = '';
        if (qz.answered) { if (i === ai) cls = 'correct'; else if (i === qz.picked) cls = 'wrong'; }
        return '<button class="choice ' + cls + '" data-action="v5-q-choice" data-i="' + i + '"' + (qz.answered ? ' disabled' : '') + '>' +
          '<span class="cn num">' + (i + 1) + '</span><span class="ct">' + esc(c) + '</span>' +
          (qz.answered && i === ai ? icon('check') : '') + '</button>';
      }).join('') + '</div>';
    if (qz.answered) {
      html += '<div class="feedback ' + (qz.correct ? 'ok' : 'no') + '"><div class="fb-h">' + icon(qz.correct ? 'check' : 'x') + (qz.correct ? '정답이에요' : '조금 달라요') + '</div>' +
        '<div class="fb-ko"><b>정답</b> · ' + esc(q.answerText) + '</div>' +
        (q.explanation ? '<div class="fb-meta">' + esc(q.explanation) + '</div>' : '') + '</div>' +
        '<div class="quiz-foot"><button class="btn solid" data-action="v5-q-next">' + (qz.idx + 1 >= qz.qs.length ? '결과 보기' : '다음 문제') + icon('right') + '</button></div>';
    }
    html += '</div>';
    el.innerHTML = html;
    window.scrollTo({ top: 0 });
  }

  function finishCheonghaeQuiz() {
    var qz = S.cheonghae.quiz;
    if (!qz) return;
    var correct = qz.answers.filter(function (a) { return a.correct; }).length;
    S.cheonghae.result = {
      total: qz.answers.length, all: qz.qs.length, correct: correct,
      wrong: qz.answers.filter(function (a) { return !a.correct; }),
      seconds: Math.max(1, Math.round((Date.now() - qz.startedAt) / 1000)), title: qz.title
    };
    if (qz.answers.length) Store.logModuleQuiz('cheonghae', qz.title, correct, qz.answers.length);
    renderCheonghae();
  }

  /* ========================================================================
     6권 · 회화
     ====================================================================== */
  function screenHoehwa() {
    current = 'hoehwa';
    if (HoehwaData.state === 'idle') {
      HoehwaData.load().then(function () {
        if (current === 'hoehwa' && location.hash.indexOf('hoehwa') !== -1) renderHoehwa();
      });
    }
    renderHoehwa();
  }

  function renderHoehwa() {
    var el = $('#screen-hoehwa');
    if (!el) return;
    var s = S.hoehwa;

    if (HoehwaData.state !== 'ready') {
      el.innerHTML = subjectBar('hoehwa') +
        (HoehwaData.state === 'error'
          ? '<div class="error-card" style="margin-top:14px"><b>불러오지 못했어요</b>' + esc(HoehwaData.error) + '</div>'
          : HoehwaData.state === 'locked'
            ? lockedHTML('6권 회화')
            : loadingHTML('6권 회화 38상황을 불러오는 중…'));
      return;
    }

    updateTopProgress();
    var c = HoehwaData.counts();
    var learned = HoehwaData.situations.filter(function (x) { return Store.getProgress(BOOK6 + ':' + x.num); }).length;
    var known = HoehwaData.situations.filter(function (x) {
      var pr = Store.getProgress(BOOK6 + ':' + x.num); return pr && pr.status === 'known';
    }).length;
    var bm = Store.bookmarkKeysFor(BOOK6 + ':').length;

    var html = subjectBar('hoehwa');
    html += '<div class="module-hero"><div class="mh-k">6권 · 회화</div>' +
      '<div class="mh-t">상황으로 익히는 말하기</div>' +
      '<div class="mh-s">상황 ' + nf(c.situations) + '개 · 대화 ' + nf(c.dialogue) + '줄 · 패턴 ' + nf(c.patterns) + ' · 말하기 테스트 ' + nf(c.speaking) + '문항</div></div>';

    html += '<div class="mstats">' +
      '<div class="stat amber"><div class="st-k">학습한 상황</div><div class="st-v num">' + nf(learned) + '<small>/ ' + nf(c.situations) + '</small></div></div>' +
      '<div class="stat"><div class="st-k">외움</div><div class="st-v num">' + nf(known) + '</div></div>' +
      '<div class="stat"><div class="st-k">북마크</div><div class="st-v num">' + nf(bm) + '</div></div>' +
      '</div>';

    html += '<div class="tabs2 v46-tabs" style="margin-top:12px">' +
      '<button class="' + (s.tab === 'main' ? 'on' : '') + '" data-action="v6-tab" data-tab="main">상황 ' + nf(c.situations) + '</button>' +
      '<button class="' + (s.tab === 'keigo' ? 'on' : '') + '" data-action="v6-tab" data-tab="keigo">경어 실전</button>' +
      '<button class="' + (s.tab === 'guides' ? 'on' : '') + '" data-action="v6-tab" data-tab="guides">부록 ' + nf(c.guides) + '</button>' +
      '</div>';

    if (s.tab === 'keigo') {
      html += '<div class="v46-keigo mdetail">' + (HoehwaData.keigo
        ? '<div class="spread"><span class="badge amber">' + esc(HoehwaData.keigo.title) + '</span><span class="small dim">' + esc(HoehwaData.keigo.pageLabel) + '</span></div>' +
          '<div class="blocks" style="margin-top:12px">' + renderBlocks(HoehwaData.keigo.blocks) + '</div>'
        : '<div class="empty"><b>경어 실전이 없어요</b></div>') + '</div>';
      el.innerHTML = html;
      window.scrollTo({ top: 0 });
      return;
    }

    if (s.tab === 'guides') {
      html += '<div class="v46-guides">' + hoehwaGuidesHTML() + '</div>';
      el.innerHTML = html;
      window.scrollTo({ top: 0 });
      return;
    }

    html += '<div class="g-tools">' +
      '<div class="search">' + icon('search') +
      '<input id="v6-search" type="search" inputmode="search" autocomplete="off" placeholder="상황·대화·패턴·표현으로 찾기" value="' + esc(s.q) + '" aria-label="회화 검색">' +
      '<button class="clr" data-action="v6-clear" aria-label="검색 지우기">' + icon('x') + '</button></div>' +
      '<div class="chips">' + HoehwaData.levelOptions().map(function (o) {
        return '<button class="chip ' + (s.level === o.id ? 'on' : '') + '" data-action="v6-level" data-level="' + esc(o.id) + '">' + esc(o.label) + ' <span class="c num">' + nf(o.count) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="g-select-row"><label class="g-select"><span>파트</span><select id="v6-part" aria-label="파트 필터">' +
      HoehwaData.partOptions().map(function (o) {
        return '<option value="' + esc(o.id) + '"' + (s.part === o.id ? ' selected' : '') + '>' + esc(o.label) + ' (' + nf(o.count) + ')</option>';
      }).join('') + '</select></label></div>' +
      '</div>';

    html += '<div class="module-grid"><div class="module-col">' +
      '<div class="list-hd"><span class="lh-t"><span class="sec-name">' + esc(s.q ? '검색 결과' : '상황 전체') + '</span></span>' +
      '<span class="lh-c num" id="v6-count"></span></div>' +
      '<div id="v6-list"></div></div>' +
      '<div class="module-detail" id="v6-detail"></div></div>';

    el.innerHTML = html;
    bindHoehwaTools();
    renderHoehwaList();
    if (isDesktop()) renderHoehwaDetail();
  }

  function hoehwaGuidesHTML() {
    var s = S.hoehwa;
    if (!HoehwaData.guides.length) return '<div class="empty"><b>부록이 없어요</b></div>';
    return HoehwaData.guides.map(function (g) {
      var open = !!s.openGuide[g.id];
      return '<div class="v46-acc' + (open ? ' on' : '') + '">' +
        '<button class="v46-acc-hd" data-action="v6-guide" data-key="' + g.id + '">' +
        '<span class="acc-t">' + esc(g.title) + '</span>' +
        '<span class="acc-r"><span class="small dim">' + esc(g.pageLabel) + '</span>' + icon(open ? 'down' : 'right') + '</span></button>' +
        (open ? '<div class="v46-acc-body">' + renderBlocks(guideBlocks(g)) + '</div>' : '') +
        '</div>';
    }).join('');
  }

  /* 부록 첫 제목이 아코디언 제목과 같으면 한 번만 보여 줍니다 */
  function guideBlocks(g) {
    var bs = (g && g.blocks) || [];
    if (bs.length && bs[0].type === 'heading' &&
        String(bs[0].text || bs[0].heading || '').trim() === String(g.title || '').trim()) {
      return bs.slice(1);
    }
    return bs;
  }

  function bindHoehwaTools() {
    var input = $('#v6-search');
    if (input) {
      input.addEventListener('input', debounce(function () {
        S.hoehwa.q = input.value;
        S.hoehwa.limit = 60;
        renderHoehwaList();
      }, 150));
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { input.value = ''; S.hoehwa.q = ''; renderHoehwaList(); }
      });
    }
    var part = $('#v6-part');
    if (part) {
      part.addEventListener('change', function () {
        S.hoehwa.part = part.value;
        S.hoehwa.limit = 60;
        renderHoehwa();
      });
    }
  }

  function hoehwaPool() {
    var s = S.hoehwa;
    return HoehwaData.filter({ q: s.q, part: s.part, level: s.level });
  }

  function renderHoehwaList() {
    var el = $('#v6-list');
    if (!el) return;
    var pool = hoehwaPool();
    var shown = pool.slice(0, S.hoehwa.limit);
    var countEl = $('#v6-count');
    if (countEl) countEl.textContent = nf(pool.length) + '상황' + (S.hoehwa.q ? ' · 전체 검색' : '');

    if (!pool.length) {
      el.innerHTML = '<div class="empty"><b>조건에 맞는 상황이 없어요</b>파트·급수를 바꾸거나 다른 말로 찾아보세요.</div>';
      if (isDesktop()) renderHoehwaDetail();
      return;
    }

    var html = '<div class="hlist">';
    shown.forEach(function (x) {
      var key = BOOK6 + ':' + x.num;
      var st = statusOf(key);
      var bm = Store.isBookmarked(key);
      html += '<button class="hrow ' + (S.hoehwa.sel === x.num ? 'sel' : '') + '" data-action="v6-open" data-key="' + x.num + '">' +
        '<span class="hrow-no num">' + x.num + '</span>' +
        '<span class="hrow-mid"><span class="hrow-t jp">' + esc(x.title) + '</span>' +
        '<span class="hrow-s">' + esc(x.level) + ' · ' + esc(x.part) + ' · ' + esc(x.pageLabel) + ' · 대화 ' + x.dialogueCount + '줄</span></span>' +
        '<span class="hrow-flag">' + (bm ? icon('star', 'star-on') : '') +
        '<span class="st ' + (st.grade === 'known' ? 'known' : st.grade === 'review' ? 'review' : st.grade === 'learning' ? 'learning' : '') + '"></span></span>' +
        '</button>';
    });
    html += '</div>';
    if (pool.length > shown.length) {
      html += '<button class="btn load-more" data-action="v6-more">' + (pool.length - shown.length) + '상황 더 보기</button>';
    }
    el.innerHTML = html;
  }

  function renderHoehwaDetail() {
    var col = $('#v6-detail');
    if (!col) return;
    var x = S.hoehwa.sel ? HoehwaData.situation(S.hoehwa.sel) : null;
    if (!x) {
      col.innerHTML = '<div class="detail-empty">왼쪽에서 상황을 고르면<br>대화·패턴·말하기 테스트가 여기에 펼쳐져요.</div>';
      return;
    }
    col.innerHTML = hoehwaDetailHTML(x);
  }

  function hoehwaDetailHTML(x) {
    var key = BOOK6 + ':' + x.num;
    var bm = Store.isBookmarked(key);
    var st = statusOf(key);
    var showKo = !!S.hoehwa.openKo[x.num];
    var showRd = S.hoehwa.openRd[x.num] !== false; /* 기본: 후리가나 표시 */

    var html = '<div class="mdetail v46-detail v6-detail">' +
      '<div class="spread"><span class="badge amber">6권 회화 · No.' + x.num + '</span>' +
      '<span class="small dim">' + esc(x.pageLabel) + '</span></div>' +
      '<div class="md-title jp">' + esc(x.title) + '</div>' +
      '<div class="md-meta">' + esc(x.level) + ' · ' + esc(x.part) + (st.grade !== 'none' ? ' · ' + esc(st.label) : '') + '</div>' +
      (x.goal ? '<div class="blk tip" style="margin-top:10px"><div class="blk-k">목표</div><div class="blk-t">' + esc(x.goal) + '</div></div>' : '') +
      actionsRow(key, '6');

    /* 대화 도구 */
    html += '<div class="audio-bar">' +
      (x.audio
        ? '<button class="btn sm primary" data-action="v6-play" data-file="' + esc(x.audio) + '" data-rate="1">' + icon('speaker') + '음원 재생</button>'
        : '<span class="badge">음원 없음</span>') +
      '<button class="btn sm" data-action="v6-dialog-tts" data-key="' + x.num + '">' + icon('speaker') + '대화 전체 듣기</button>' +
      '</div>' +
      '<div class="view-bar">' +
      '<button class="btn sm ' + (showRd ? 'on' : '') + '" data-action="v6-rd" data-key="' + x.num + '">' + icon('eye') + '후리가나</button>' +
      '<button class="btn sm ' + (showKo ? 'on' : '') + '" data-action="v6-ko" data-key="' + x.num + '">' + icon('note') + '해석</button>' +
      '</div>';

    html += '<div class="v6-lines">' + x.dialogue.map(function (d) {
      return '<div class="v6-line">' +
        '<div class="v6-who">' + esc(d.speaker || '—') + '</div>' +
        '<div class="v6-body">' +
        '<div class="v6-jp jp">' + esc(d.jp) +
        '<button class="sc-spk" data-action="v6-tts" data-text="' + esc(d.jp) + '" aria-label="이 줄 듣기">' + icon('speaker') + '</button></div>' +
        (showRd && d.reading ? '<div class="v6-rd">' + esc(d.reading) + '</div>' : '') +
        (showKo && d.ko ? '<div class="v6-ko">' + esc(d.ko) + '</div>' : '') +
        '</div></div>';
    }).join('') + '</div>';

    if (x.patterns.length) {
      html += '<div class="section-hd" style="margin:18px 2px 6px"><h2>핵심 패턴 ' + x.patterns.length + '</h2><span class="small dim">패턴을 눌러 예문까지</span></div>';
      html += x.patterns.map(function (p) {
        return '<div class="v6-pattern">' +
          '<div class="vp-hd"><span class="vp-p jp">' + esc(p.pattern) + '</span>' +
          '<button class="sc-spk" data-action="v6-tts" data-text="' + esc(p.pattern) + '" aria-label="패턴 듣기">' + icon('speaker') + '</button></div>' +
          (p.description ? '<div class="vp-d">' + esc(p.description) + '</div>' : '') +
          '<div class="vp-ex">' + p.examples.map(function (e) {
            return '<div class="vp-ex-row"><div class="ve-jp jp">' + esc(e.jp) + '</div>' +
              (showRd && e.reading ? '<div class="ve-rd">' + esc(e.reading) + '</div>' : '') +
              (showKo && e.ko ? '<div class="ve-ko">' + esc(e.ko) + '</div>' : '') + '</div>';
          }).join('') + '</div></div>';
      }).join('');
    }

    if (x.substitution.length) {
      html += '<div class="section-hd" style="margin:18px 2px 6px"><h2>교체 연습</h2><span class="small dim">' + x.substitution.length + '개</span></div>';
      html += '<div class="v6-subs">' + x.substitution.map(function (s2) {
        return '<div class="v6-sub"><div class="vs-l">' + esc(s2.label) + '</div>' +
          '<div class="vs-jp jp">' + esc(s2.jp) + '</div>' +
          (showRd && s2.reading ? '<div class="vs-rd">' + esc(s2.reading) + '</div>' : '') +
          (showKo && s2.ko ? '<div class="vs-ko">' + esc(s2.ko) + '</div>' : '') + '</div>';
      }).join('') + '</div>';
    }

    if (x.shadowingPoint) {
      html += '<div class="blk rule" style="margin-top:12px"><div class="blk-k">섀도잉 포인트</div><div class="blk-t">' + esc(x.shadowingPoint) + '</div></div>';
    }

    if (x.vocab.length) {
      html += '<div class="section-hd" style="margin:18px 2px 6px"><h2>어휘 ' + x.vocab.length + '</h2><span class="small dim">눌러서 듣기</span></div>';
      html += '<div class="v6-vocab">' + x.vocab.map(function (v) {
        return '<button class="vv" data-action="v6-tts" data-text="' + esc(v.jp) + '">' +
          '<span class="vv-jp jp">' + esc(v.jp) + '</span>' +
          '<span class="vv-rd">' + esc(v.reading) + '</span>' +
          '<span class="vv-ko">' + esc(v.ko) + '</span></button>';
      }).join('') + '</div>';
    }

    if (x.tip) html += '<div class="blk tip" style="margin-top:12px"><div class="blk-k">팁</div><div class="blk-t">' + esc(x.tip) + '</div></div>';

    if (x.modelAnswer) {
      html += '<div class="v6-model"><div class="vm-k">모범 답 예시</div>' +
        '<div class="vm-jp jp">' + esc(x.modelAnswer.jp) + '</div>' +
        (x.modelAnswer.reading ? '<div class="vm-rd">' + esc(x.modelAnswer.reading) + '</div>' : '') +
        (x.modelAnswer.ko ? '<div class="vm-ko">' + esc(x.modelAnswer.ko) + '</div>' : '') +
        '<button class="btn sm" data-action="v6-tts" data-text="' + esc(x.modelAnswer.jp) + '">' + icon('speaker') + '듣기</button></div>';
    }

    if (x.speakingTest.length) {
      html += '<div class="section-hd" style="margin:18px 2px 6px"><h2>말하기 테스트 ' + x.speakingTest.length + '</h2><span class="small dim">답을 말한 뒤 확인</span></div>';
      html += '<div class="v6-tests">' + x.speakingTest.map(function (t) {
        var a = S.hoehwa.answers[x.num + ':' + t.num] || {};
        return '<div class="v6-test">' +
          '<div class="vt-q"><span class="vt-n num">Q' + t.num + '</span>' + esc(t.prompt) + '</div>' +
          (a.shown
            ? '<div class="vt-a jp">' + esc(t.answer) + '</div>' +
              '<div class="row" style="gap:6px;margin-top:8px">' +
              '<button class="btn sm ' + (a.ok === true ? 'on sage' : '') + '" data-action="v6-test-mark" data-key="' + x.num + '" data-num="' + t.num + '" data-ok="1">말했어요</button>' +
              '<button class="btn sm ' + (a.ok === false ? 'on' : '') + '" data-action="v6-test-mark" data-key="' + x.num + '" data-num="' + t.num + '" data-ok="0">더 연습</button>' +
              '</div>'
            : '<button class="btn sm" data-action="v6-test-reveal" data-key="' + x.num + '" data-num="' + t.num + '">모범 답 보기</button>') +
          '</div>';
      }).join('') + '</div>';
    }

    if (x.cultureNote) html += '<div class="blk" style="margin-top:12px"><div class="blk-k">문화 노트</div><div class="blk-t">' + esc(x.cultureNote) + '</div></div>';

    html += markButtons(key, '6');
    html += noteBlock(key, S.hoehwa.editing, x.title + ' 회화 메모', '6');
    html += '<div class="md-next">' + hoehwaPrevNext(x) + '</div>';
    html += '<div class="md-src">6권 회화 · ' + esc(x.part) + ' · ' + esc(x.pageLabel) + '</div>';
    html += '</div>';
    return html;
  }

  function hoehwaPrevNext(x) {
    var pool = hoehwaPool();
    var idx = pool.findIndex(function (y) { return y.num === x.num; });
    return '<button class="btn sm" data-action="v6-step" data-dir="-1"' + (idx <= 0 ? ' disabled' : '') + '>' + icon('left') + '이전</button>' +
      '<button class="btn sm" data-action="v6-step" data-dir="1"' + (idx === -1 || idx >= pool.length - 1 ? ' disabled' : '') + '>다음' + icon('right') + '</button>';
  }

  function openHoehwa(num) {
    var x = HoehwaData.situation(num);
    if (!x) return;
    S.hoehwa.sel = x.num;
    if (isDesktop()) {
      if (S.hoehwa.tab !== 'main') { S.hoehwa.tab = 'main'; renderHoehwa(); }
      renderHoehwaDetail();
      $$('#v6-list .hrow').forEach(function (r) { r.classList.toggle('sel', r.getAttribute('data-key') === String(x.num)); });
      var row = $('#v6-list .hrow[data-key="' + x.num + '"]');
      if (row) row.scrollIntoView({ block: 'nearest' });
    } else {
      openSheet(hoehwaDetailHTML(x));
      $$('#v6-list .hrow').forEach(function (r) { r.classList.toggle('sel', r.getAttribute('data-key') === String(x.num)); });
    }
  }

  function stepHoehwa(dir) {
    var pool = hoehwaPool();
    var idx = pool.findIndex(function (y) { return y.num === S.hoehwa.sel; });
    if (idx === -1) return;
    var next = pool[idx + dir];
    if (!next) return;
    openHoehwa(next.num);
  }

  /* ========================================================================
     상세 다시 그리기 (북마크·메모·표시 후)
     ====================================================================== */
  function redrawDetail(mod) {
    updateTopProgress();
    if (mod === '4') {
      if (S.dokhae.view !== 'list') return;
      renderDokhaeList();
      if (isDesktop()) renderDokhaeDetail();
      else if (S.dokhae.sel) openSheet(dokhaeDetailHTML(DokhaeData.passage(S.dokhae.sel)));
    } else if (mod === '5') {
      if (S.cheonghae.view !== 'list') return;
      renderCheonghaeList();
      if (isDesktop()) renderCheonghaeDetail();
      else if (S.cheonghae.sel) openSheet(cheonghaeDetailHTML(CheonghaeData.question(S.cheonghae.sel)));
    } else if (mod === '6') {
      if (S.hoehwa.tab !== 'main') return;
      renderHoehwaList();
      if (isDesktop()) renderHoehwaDetail();
      else if (S.hoehwa.sel) openSheet(hoehwaDetailHTML(HoehwaData.situation(S.hoehwa.sel)));
    }
  }

  /* ---------- 인라인 채점 (상세 안 문항) ---------- */
  function inlineAnswer(btn, state, mod) {
    var choices = btn.closest('.choices');
    if (!choices) return;
    var card = btn.closest('[data-qcard]');
    var qkey = btn.getAttribute('data-qkey');
    var i = parseInt(btn.getAttribute('data-i'), 10);

    var q = null;
    if (mod === '4') {
      var parts = String(qkey).split(':');
      var p = DokhaeData.passage(parts[0]);
      if (p) {
        var qn = parseInt(parts[1], 10);
        for (var k = 0; k < p.questions.length; k++) if (p.questions[k].num === qn) q = p.questions[k];
      }
      if (q) {
        q = { choices: q.choices, answerIndex: q.answer_index, answerText: q.answer_text, explanation: q.explanation, page: q.page };
        S.dokhae.ans[qkey] = { picked: i };
        Store.mark(BOOK4 + ':' + parts[0], i === ((q.answerIndex || 1) - 1) ? 'good' : 'again');
      }
    } else if (mod === '5') {
      var prefix = String(qkey).split(':')[0];
      if (prefix === 'speech' || prefix === 'example') {
        var n = parseInt(String(qkey).split(':')[1], 10);
        var src = prefix === 'speech'
          ? CheonghaeData.speechFocus.filter(function (x) { return x.num === n; })[0]
          : CheonghaeData.examples.filter(function (x) { return x.num === n; })[0];
        if (src) {
          q = { choices: src.choices, answerIndex: src.answerIndex, answerText: src.answerText, explanation: src.explanation, page: src.page };
          S.cheonghae.extAns[qkey] = { picked: i };
        }
      } else {
        var cq = CheonghaeData.question(qkey);
        if (cq) {
          q = { choices: cq.choices, answerIndex: cq.answerIndex, answerText: cq.answerText, explanation: cq.explanation, page: cq.page };
          S.cheonghae.ans[qkey] = { picked: i };
          Store.mark(BOOK5 + ':' + cq.seq, i === (cq.answerIndex - 1) ? 'good' : 'again');
        }
      }
    }
    if (!q) return;

    var ai = (q.answerIndex >= 1 && q.answerIndex <= q.choices.length) ? q.answerIndex - 1 : 0;
    $$('.choice', choices).forEach(function (b, idx) {
      b.disabled = true;
      b.classList.remove('correct', 'wrong');
      if (idx === ai) b.classList.add('correct');
      else if (idx === i) b.classList.add('wrong');
      if (idx === ai && !b.querySelector('.ic')) b.insertAdjacentHTML('beforeend', icon('check'));
    });
    if (card && !card.querySelector('.feedback')) {
      choices.insertAdjacentHTML('afterend', feedbackHTML(q, { picked: i }));
    }
    updateTopProgress();
  }

  /* ========================================================================
     액션
     ====================================================================== */
  function action(a, d) {
    var mod = a.charAt(1);
    var cmd = a.slice(3);

    /* ---------- 공통 ---------- */
    if (cmd === 'bookmark') {
      var on = Store.toggleBookmark(d.key);
      toast(on ? '북마크에 담았어요' : '북마크를 뺐어요');
      redrawDetail(mod);
      return;
    }
    if (cmd === 'mark') {
      Store.mark(d.key, d.grade);
      toast(d.grade === 'good' ? '기억해요로 표시했어요' : d.grade === 'hard' ? '애매해요로 표시했어요' : '몰라요로 표시했어요');
      redrawDetail(mod);
      return;
    }
    if (cmd === 'note-edit') {
      if (mod === '4') S.dokhae.editing = d.key;
      if (mod === '5') S.cheonghae.editing = d.key;
      if (mod === '6') S.hoehwa.editing = d.key;
      redrawDetail(mod);
      var ta = $('#v46-note-input');
      if (ta) { try { ta.focus({ preventScroll: true }); } catch (e) { ta.focus(); } }
      return;
    }
    if (cmd === 'note-cancel') {
      if (mod === '4') S.dokhae.editing = null;
      if (mod === '5') S.cheonghae.editing = null;
      if (mod === '6') S.hoehwa.editing = null;
      redrawDetail(mod);
      return;
    }
    if (cmd === 'note-save') {
      var inp = $('#v46-note-input');
      Store.setWordNote(d.key, inp ? inp.value : '');
      if (mod === '4') S.dokhae.editing = null;
      if (mod === '5') S.cheonghae.editing = null;
      if (mod === '6') S.hoehwa.editing = null;
      toast('메모를 저장했어요');
      redrawDetail(mod);
      return;
    }
    if (cmd === 'speak') { speak(d.text); return; }

    /* ---------- 4권 ---------- */
    if (mod === '4') {
      switch (cmd) {
        case 'tab':
          S.dokhae.kind = d.kind; S.dokhae.limit = 60; S.dokhae.sel = null;
          renderDokhae(); return;
        case 'level':
          S.dokhae.level = d.level; S.dokhae.limit = 60; renderDokhae(); return;
        case 'clear':
          S.dokhae.q = ''; renderDokhae(); return;
        case 'more':
          S.dokhae.limit += 60; renderDokhaeList(); return;
        case 'open': openDokhae(parseInt(d.key, 10)); return;
        case 'step': stepDokhae(parseInt(d.dir, 10)); return;
        case 'tr':
          S.dokhae.openTr[d.key] = !S.dokhae.openTr[d.key];
          redrawDetail('4'); return;
        case 'guide':
          S.dokhae.openGuide[d.key] = !S.dokhae.openGuide[d.key];
          var gwrap = $('#screen-dokhae .v46-guides') || $('.v46-guides');
          if (gwrap) gwrap.innerHTML = dokhaeGuidesHTML();
          return;
        case 'choice': inlineAnswer(arguments[2] || lastEl, S.dokhae, '4'); return;
        case 'quiz-start': {
          var p1 = DokhaeData.passage(d.key);
          if (!p1) return;
          startDokhaeQuiz([p1.id], (p1.kindLabel + ' ' + p1.id + ' · ' + p1.title));
          return;
        }
        case 'quiz-all': {
          var ids = dokhaePool().map(function (p) { return p.id; });
          if (!ids.length) { toast('이 조건에는 지문이 없어요'); return; }
          startDokhaeQuiz(ids, tabLabelDokhae(S.dokhae.kind) + ' · ' + (S.dokhae.q ? '검색 결과' : '현재 조건'));
          return;
        }
        case 'q-choice': answerDokhaeQuiz(parseInt(d.i, 10)); return;
        case 'q-next':
          if (S.dokhae.quiz && S.dokhae.quiz.idx + 1 >= S.dokhae.quiz.qs.length) finishDokhaeQuiz();
          else if (S.dokhae.quiz) {
            S.dokhae.quiz.idx++; S.dokhae.quiz.answered = false; S.dokhae.quiz.picked = null; S.dokhae.quiz.correct = false;
            renderDokhaeQuiz();
          }
          return;
        case 'q-retry': retryQuiz(S.dokhae, '4'); return;
        case 'q-back':
          S.dokhae.view = 'list'; S.dokhae.quiz = null; S.dokhae.result = null; renderDokhae(); return;
        case 'quit':
          confirmAsk('그만둘까요?', '지금까지 푼 문제 기록은 남아요.', '그만두기').then(function (ok) {
            if (!ok) return;
            S.dokhae.quiz = null; S.dokhae.result = null; S.dokhae.view = 'list'; renderDokhae();
          });
          return;
        default: return;
      }
    }

    /* ---------- 5권 ---------- */
    if (mod === '5') {
      switch (cmd) {
        case 'tab':
          S.cheonghae.kind = d.kind; S.cheonghae.limit = 60; S.cheonghae.sel = null;
          renderCheonghae(); return;
        case 'level':
          S.cheonghae.level = d.level; S.cheonghae.limit = 60; renderCheonghae(); return;
        case 'clear':
          S.cheonghae.q = ''; renderCheonghae(); return;
        case 'more':
          S.cheonghae.limit += 60; renderCheonghaeList(); return;
        case 'open': openCheonghae(d.key); return;
        case 'step': stepCheonghae(parseInt(d.dir, 10)); return;
        case 'toggle': {
          var k = d.key + '|' + d.sec;
          S.cheonghae.open[k] = !S.cheonghae.open[k];
          redrawDetail('5'); return;
        }
        case 'play': playAudio('vol5', d.file, parseFloat(d.rate) || 1); return;
        case 'tts': {
          var q5 = CheonghaeData.question(d.key);
          if (q5) speak(scriptText(q5));
          return;
        }
        case 'tts-text': speak(d.text); return;
        case 'choice': inlineAnswer(arguments[2] || lastEl, S.cheonghae, '5'); return;
        case 'dict-check': {
          var num = parseInt(d.num, 10);
          var item = dictationByNum(num);
          if (!item) return;
          var input = $('#dict-' + num);
          var typed = input ? input.value : '';
          var ok = norm(typed) === norm(item.answer) || (!!norm(typed) && norm(item.answer).indexOf(norm(typed)) === 0 && norm(typed).length >= 2);
          S.cheonghae.dictAns[num] = { typed: typed, checked: true, ok: ok };
          var wrap = $('#v5-extra');
          if (wrap) wrap.innerHTML = cheonghaeExtraHTML();
          return;
        }
        case 'dict-reveal': {
          var n2 = parseInt(d.num, 10);
          var it2 = dictationByNum(n2);
          if (!it2) return;
          S.cheonghae.dictAns[n2] = { typed: '', checked: true, ok: false };
          var w2 = $('#v5-extra');
          if (w2) w2.innerHTML = cheonghaeExtraHTML();
          return;
        }
        case 'ext-script':
          S.cheonghae.extOpen['example:' + d.num] = !S.cheonghae.extOpen['example:' + d.num];
          var we = $('#v5-extra');
          if (we) we.innerHTML = cheonghaeExtraHTML();
          return;
        case 'quiz-all': {
          var list = cheonghaePool();
          if (!list.length) { toast('이 조건에는 문항이 없어요'); return; }
          startCheonghaeQuiz(list, tabLabel(S.cheonghae.kind) + ' · ' + (S.cheonghae.q ? '검색 결과' : S.cheonghae.level));
          return;
        }
        case 'q-choice':
          answerQuiz(S.cheonghae, parseInt(d.i, 10), function () { renderCheonghaeQuiz(); });
          return;
        case 'q-next':
          if (S.cheonghae.quiz && S.cheonghae.quiz.idx + 1 >= S.cheonghae.quiz.qs.length) finishCheonghaeQuiz();
          else if (S.cheonghae.quiz) {
            S.cheonghae.quiz.idx++; S.cheonghae.quiz.answered = false; S.cheonghae.quiz.picked = null; S.cheonghae.quiz.correct = false;
            renderCheonghaeQuiz();
          }
          return;
        case 'q-retry': retryQuiz(S.cheonghae, '5'); return;
        case 'q-back':
          S.cheonghae.view = 'list'; S.cheonghae.quiz = null; S.cheonghae.result = null; renderCheonghae(); return;
        case 'quit':
          confirmAsk('그만둘까요?', '지금까지 푼 문제 기록은 남아요.', '그만두기').then(function (ok) {
            if (!ok) return;
            S.cheonghae.quiz = null; S.cheonghae.result = null; S.cheonghae.view = 'list'; renderCheonghae();
          });
          return;
        default: return;
      }
    }

    /* ---------- 6권 ---------- */
    if (mod === '6') {
      switch (cmd) {
        case 'tab':
          S.hoehwa.tab = d.tab; S.hoehwa.sel = null; renderHoehwa(); return;
        case 'level':
          S.hoehwa.level = d.level; S.hoehwa.limit = 60; renderHoehwa(); return;
        case 'clear':
          S.hoehwa.q = ''; renderHoehwa(); return;
        case 'more':
          S.hoehwa.limit += 60; renderHoehwaList(); return;
        case 'open': openHoehwa(parseInt(d.key, 10)); return;
        case 'step': stepHoehwa(parseInt(d.dir, 10)); return;
        case 'rd':
          S.hoehwa.openRd[d.key] = S.hoehwa.openRd[d.key] === false ? true : false;
          redrawDetail('6'); return;
        case 'ko':
          S.hoehwa.openKo[d.key] = !S.hoehwa.openKo[d.key];
          redrawDetail('6'); return;
        case 'play': playAudio('vol6', d.file, parseFloat(d.rate) || 1); return;
        case 'tts': speak(d.text); return;
        case 'dialog-tts': {
          var sx = HoehwaData.situation(d.key);
          if (sx) speak(sx.dialogue.map(function (l) { return l.jp; }).join(' '));
          return;
        }
        case 'test-reveal': {
          var kk = d.key + ':' + d.num;
          S.hoehwa.answers[kk] = { shown: true };
          redrawDetail('6'); return;
        }
        case 'test-mark': {
          var kk2 = d.key + ':' + d.num;
          var ok = d.ok === '1';
          S.hoehwa.answers[kk2] = { shown: true, ok: ok };
          Store.mark(BOOK6 + ':' + parseInt(d.key, 10), ok ? 'good' : 'again');
          toast(ok ? '말했어요로 표시했어요' : '한 번 더 연습해 볼게요');
          redrawDetail('6'); return;
        }
        case 'guide':
          S.hoehwa.openGuide[d.key] = !S.hoehwa.openGuide[d.key];
          var gw = $('#screen-hoehwa .v46-guides') || $('.v46-guides');
          if (gw) gw.innerHTML = hoehwaGuidesHTML();
          return;
        default: return;
      }
    }
  }

  function dictationByNum(n) {
    for (var i = 0; i < CheonghaeData.dictation.length; i++) if (CheonghaeData.dictation[i].num === n) return CheonghaeData.dictation[i];
    return null;
  }

  function tabLabelDokhae(kind) {
    if (kind === 'guides') return '안내·부록';
    var info = DokhaeData.kindInfo(kind);
    return info ? info.label : '독해';
  }

  /* 클릭 이벤트의 원소를 inlineAnswer 로 넘기기 위한 보관 */
  var lastEl = null;

  /* ========================================================================
     진도 / 공개
     ====================================================================== */
  function moduleProgress(which) {
    if (which === 'dokhae') {
      if (DokhaeData.state !== 'ready') return null;
      return { done: Store.moduleProgressCount(BOOK4 + ':'), total: DokhaeData.passages.length, label: '독해 진도' };
    }
    if (which === 'cheonghae') {
      if (CheonghaeData.state !== 'ready') return null;
      return {
        done: Store.moduleProgressCount(BOOK5 + ':'),
        total: CheonghaeData.questions.length, label: '청해 진도'
      };
    }
    if (which === 'hoehwa') {
      if (HoehwaData.state !== 'ready') return null;
      return { done: Store.moduleProgressCount(BOOK6 + ':'), total: HoehwaData.situations.length, label: '회화 진도' };
    }
    return null;
  }

  function updateTopProgress() {
    var info = moduleProgress(current);
    var el = $('#tb-progress');
    if (!info || !el) return;
    var v = info.total ? Math.round(info.done / info.total * 100) : 0;
    el.innerHTML = v + '%<small>' + info.label + '</small>';
  }

  /* app.js 가 클릭 원소를 넘겨 줄 수 있도록 action 시그니처를 (a, d, el) 로 유지 */
  function handleAction(a, d, el) {
    lastEl = el || null;
    if (a === 'v4-choice' || a === 'v5-choice') {
      if (!lastEl) return;
      inlineAnswer(lastEl, a.charAt(1) === '4' ? S.dokhae : S.cheonghae, a.charAt(1));
      return;
    }
    action(a, d, el);
  }

  global.App46 = {
    screen: function (which) {
      if (which === 'dokhae') screenDokhae();
      else if (which === 'cheonghae') screenCheonghae();
      else if (which === 'hoehwa') screenHoehwa();
    },
    action: handleAction,
    progressInfo: moduleProgress,
    stats: function () {
      return {
        dokhae: { state: DokhaeData.state, passages: DokhaeData.passages.length, questions: DokhaeData.counts().questions, guides: DokhaeData.guides.length },
        cheonghae: { state: CheonghaeData.state, questions: CheonghaeData.questions.length, dictation: CheonghaeData.dictation.length, audio: CheonghaeData.questions.filter(function (q) { return !!q.audio; }).length },
        hoehwa: { state: HoehwaData.state, situations: HoehwaData.situations.length, dialogue: HoehwaData.counts().dialogue, patterns: HoehwaData.counts().patterns, speaking: HoehwaData.counts().speaking, guides: HoehwaData.guides.length }
      };
    },
    reset: function () {
      S.dokhae = { view: 'list', kind: 'main', level: 'all', type: 'all', q: '', limit: 60, sel: null, openTr: {}, ans: {}, openGuide: {}, quiz: null, result: null, editing: null };
      S.cheonghae = { view: 'list', kind: 'main', level: 'all', q: '', limit: 60, sel: null, ans: {}, open: {}, dictAns: {}, extAns: {}, extOpen: {}, quiz: null, result: null };
      S.hoehwa = { view: 'list', part: 'all', level: 'all', q: '', limit: 60, sel: null, tab: 'main', openKo: {}, openRd: {}, answers: {}, openGuide: {}, editing: null };
    }
  };
})(window);
