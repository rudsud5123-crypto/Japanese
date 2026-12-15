/* ============================================================================
   일본어 공부 웹앱 — 화면·라우팅·퀴즈·복습
   ----------------------------------------------------------------------------
   폰: 상단바 + 5탭(홈/단어장/퀴즈/복습·노트/전체·설정) + 상세 바텀시트
   PC: 좌측 사이드바 + 단어장 2단(목록/상세)
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- 짧은 도우미 ---------- */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function icon(name, cls) { return '<svg class="ic ' + (cls || '') + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>'; }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
  function pctTxt(a, b) {
    if (!b || !a) return '0';
    var v = a / b * 100;
    if (v < 1) return v.toFixed(1);
    return String(Math.round(v));
  }
  function nf(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function levelBook(level) {
    if (level === 'N2') return 'vol1-2';
    if (level === 'N1') return 'vol1-3';
    if (level === 'N5' || level === 'N4' || level === 'N3') return 'vol1-1';
    return null;
  }

  function isDesktop() { return window.matchMedia('(min-width: 1000px)').matches; }
  function todayStr() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function prettyDate() {
    var d = new Date();
    var w = ['일', '월', '화', '수', '목', '금', '토'];
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + w[d.getDay()] + '요일';
  }
  function normKR(s) {
    return String(s || '').replace(/[\s\u3000,，、.。()（）\[\]·\/~\-–—]/g, '').toLowerCase();
  }
  function normJP(s) {
    return String(s || '')
      .replace(/[\u30A1-\u30F6]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0x60); })
      .replace(/[\s\u3000・,、.。()（）「」『』]/g, '').toLowerCase();
  }
  function bigoExtra(w) {
    var b = (w.bigo || '').trim();
    if (!b) return '';
    if (w.pos && b.indexOf(w.pos) === 0) {
      b = b.slice(w.pos.length).replace(/^[\s·,]+/, '');
    }
    return b;
  }

  function dueLabel(due) {
    var d = new Date(due + 'T00:00:00');
    var t = new Date(todayStr() + 'T00:00:00');
    var n = Math.round((t - d) / 86400000);
    if (n <= 0) return '오늘';
    return n + '일 지남';
  }

  function timeAgo(ts) {
    if (!ts) return '아직 없음';
    var diff = Date.now() - (typeof ts === 'number' ? ts : new Date(ts).getTime());
    if (diff < 60000) return '방금';
    if (diff < 3600000) return Math.floor(diff / 60000) + '분 전';
    if (diff < 86400000) return Math.floor(diff / 3600000) + '시간 전';
    return Math.floor(diff / 86400000) + '일 전';
  }

  var NAV = [
    { id: 'home', label: '홈', title: '홈', kicker: '일본어 공부 · 단어·문법·한자·독해·청해·회화' },
    { id: 'words', label: '단어장', title: '단어장', kicker: '10,341개 단어' },
    { id: 'kumon', label: '구몬 단어장', title: '구몬 단어장', kicker: '구몬에서 만난 단어 · 교재 자동 매칭' },
    { id: 'grammar', label: '문법 2권', title: '2권 문법', kicker: '항목 161 · 확인문제 381' },
    { id: 'kanji', label: '한자 3권', title: '3권 한자', kicker: '2,209자 · 부록 퀴즈 168' },
    { id: 'dokhae', label: '독해 4권', title: '4권 독해', kicker: '지문 240편 · 문제 669' },
    { id: 'cheonghae', label: '청해 5권', title: '5권 청해', kicker: '문제 276 · 딕테이션 20 · 음원 74' },
    { id: 'hoehwa', label: '회화 6권', title: '6권 회화', kicker: '상황 38 · 패턴 76 · 말하기 114' },
    { id: 'quiz', label: '퀴즈', title: '퀴즈', kicker: '객관식 · 주관식' },
    { id: 'review', label: '복습·노트', title: '복습·노트', kicker: '간격반복 · 오답 · 메모' },
    { id: 'more', label: '전체·설정', title: '전체·설정', kicker: '계정 · 동기화 · 데이터' }
  ];

  var State = {
    screen: 'home',
    ready: false,
    words: {
      book: 'vol1-1', section: null, q: '', level: 'all', pos: 'all',
      onlyBookmark: false, onlyWrong: false, limit: 80
    },
    selected: null,
    editor: null,          /* {type:'word'|'page', key} */
    quiz: null,            /* 진행 중 퀴즈 */
    quizCfg: { scope: 'section', direction: 'jp2ko', type: 'choice', count: 10, level: 'all' },
    quizResult: null,
    review: { tab: 'due', editing: null },
    flash: null,
    loginSent: '',
    busy: false
  };

  /* ========================================================================
     부팅
     ====================================================================== */
  var booted = false;
  async function boot() {
    if (booted) return;
    booted = true;
    Store.init();
    var cfg = window.JP_CONFIG || {};
    SB.init(cfg.supabaseUrl || '', cfg.supabaseAnonKey || '');

    var returned = false;
    try { returned = await SB.consumeRedirect(); } catch (e) { console.warn(e); }

    applyType(Store.settings().size);
    syncThemeButton();
    bindGlobal();
    renderLoading();

    await Data.load();
    if (Data.state !== 'ready') { renderFatal(); return; }
    State.ready = true;

    routeFromHash();
    renderAll();

    if (SB.configured) {
      if (SB.signedIn) {
        if (returned) toast('로그인됐어요 · 기록을 동기화하는 중');
        await Store.afterAuth();
        renderAll();
      } else {
        Store.setSyncState('signed-out');
      }
    } else {
      Store.setSyncState('demo');
    }
    Store.startAutoPull();
  }

  function renderLoading() {
    var s = $('#screen-home');
    s.innerHTML = '<div class="loading-wrap"><div class="spinner"></div><div>단어 10,341개를 불러오는 중…</div></div>';
  }

  function renderFatal() {
    var s = $('#screen-home');
    if (SB.configured && !SB.signedIn) {
      var sentMsg = State.loginSent
        ? '<div class="ac-note" style="color:var(--accent);font-weight:600">' + esc(State.loginSent) + ' 메일함으로 로그인 링크를 보냈어요. 메일 안의 링크를 누르면 바로 열려요.</div>'
        : '<div class="ac-note">비밀번호 없이 메일로 온 링크를 누르면 로그인됩니다. 처음이면 계정도 함께 만들어져요.</div>';
      s.innerHTML = '<div class="stack" style="padding-top:24px;max-width:460px;margin:0 auto">' +
        '<div class="auth-card">' +
          '<div class="ac-top">' + icon('lock') +
            '<div><div class="ac-t">일본어 단어장 1-1 ~ 1-3</div><div class="ac-s">로그인하면 10,341개 단어와 학습 기록을 바로 불러와요</div></div>' +
          '</div>' +
          '<div class="ac-body">' +
            '<div class="field"><label for="email-input">이메일</label>' +
            '<input id="email-input" type="email" inputmode="email" autocomplete="email" placeholder="rudsud5123@gmail.com" value="' + esc(State.loginSent) + '"></div>' +
            '<div class="auth-actions"><button class="btn primary" data-action="send-magic-link">' + icon('arrow-right') + '매직링크 받기</button></div>' +
            sentMsg +
          '</div>' +
        '</div>' +
      '</div>';
      showFatalChrome();
      return;
    }
    s.innerHTML = '<div class="stack" style="padding-top:24px">' +
      '<div class="error-card"><b>단어 데이터를 열 수 없어요</b>' + esc(Data.error) + '</div>' +
      '<button class="btn primary" data-action="reload">' + icon('refresh') + '다시 시도</button>' +
      '</div>';
    showFatalChrome();
  }

  /* 데이터를 못 열었을 때는 show()→renderScreen()→renderFatal() 무한 재귀를 피하려고
     화면 전환만 직접 합니다. */
  function showFatalChrome() {
    State.screen = 'home';
    $$('.screen').forEach(function (el) { el.classList.toggle('on', el.getAttribute('data-screen') === 'home'); });
    $$('[data-nav]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-nav') === 'home'); });
    var nav = NAV[0];
    var t = $('#tb-title'), k = $('#tb-kicker');
    if (t) t.textContent = nav.title;
    if (k) k.textContent = nav.kicker;
    updateChrome();
  }

  /* ========================================================================
     전역 이벤트
     ====================================================================== */
  function bindGlobal() {
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', function () { routeFromHash(); renderScreen(); });
    window.addEventListener('resize', debounce(function () {
      if (State.screen === 'words' && State.selected && isDesktop()) renderDetailPane();
    }, 200));
    window.addEventListener('focus', function () { Store.onVisible(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') Store.onVisible();
    });
    window.addEventListener('online', function () { if (SB.signedIn) Store.syncNow().catch(function () {}); });

    Store.onChange(function (type) {
      updateBadges();
      if (type === 'sync' || type === 'sync-data') {
        updateSyncUI();
        if (State.screen === 'more') renderScreen();
        else if (type === 'sync-data') {
          var active = document.activeElement;
          var busyInput = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
          if (State.screen !== 'quiz' && $('#sheet').hidden && !busyInput) { renderScreen(); refreshDetail(); }
        }
      }
    });

    /* 퀴즈 입력에서 Enter */
    document.addEventListener('keydown', function (e) {
      var t = e.target;
      if (t && t.id === 'quiz-input' && e.key === 'Enter') { e.preventDefault(); submitTyping(); }
    });
  }

  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms || 150);
    };
  }

  function onClick(e) {
    var el = e.target.closest('[data-action]');
    if (!el) {
      var nav = e.target.closest('[data-nav]');
      if (nav) { go(nav.getAttribute('data-nav')); }
      return;
    }
    var a = el.getAttribute('data-action');
    var d = el.dataset;

    switch (a) {
      case 'go': go(d.nav); break;
      case 'go-bookmarks':
        State.words.onlyBookmark = true; State.words.onlyWrong = false;
        State.words.q = ''; State.words.limit = 80;
        go('words'); break;
      case 'go-progress':
        State.review.tab = 'progress'; go('review'); break;
      case 'toggle-theme': toggleTheme(); break;
      case 'reload': location.reload(); break;
      case 'close-sheet': closeSheet(); break;
      case 'clear-search':
        State.words.q = ''; State.words.limit = 80;
        var si = $('#word-search'); if (si) si.value = '';
        renderWordList(); break;

      /* 단어장 */
      case 'set-book':
        State.words.book = d.book; State.words.section = null; State.words.limit = 80; State.words.q = '';
        if (State.words.level !== 'all' && levelBook(State.words.level) !== d.book) State.words.level = 'all';
        Store.setLastBook(d.book); renderScreen(); break;
      case 'pick-section': openSectionSheet(); break;
      case 'choose-section':
        State.words.section = d.sec || null; State.words.limit = 80; State.words.q = '';
        if (d.sec) State.words.level = 'all';
        closeSheet(); renderScreen(); break;
      case 'set-level':
        State.words.level = d.level;
        if (d.level !== 'all') {
          var lvBook = levelBook(d.level) || 'vol1-1';
          State.words.book = lvBook;
          State.words.section = null;
          Store.setLastBook(lvBook);
        }
        State.words.limit = 80;
        renderScreen(); break;
      case 'set-pos':
        State.words.pos = d.pos; State.words.limit = 80; renderWordList(); updateChips(); break;
      case 'flash-cards': openFlash(wordsPool().slice(0, 60), { title: '단어 카드 · ' + nf(Math.min(60, wordsPool().length)) + '개', mode: 'browse' }); break;
      case 'toggle-bookmark-filter':
        State.words.onlyBookmark = !State.words.onlyBookmark; renderWordList(); updateChips(); break;
      case 'toggle-wrong-filter':
        State.words.onlyWrong = !State.words.onlyWrong; renderWordList(); updateChips(); break;
      case 'open-word': selectWord(d.key); break;
      case 'word-step': wordStep(parseInt(d.dir, 10)); break;
      case 'speak': speak(d.text); break;
      case 'bookmark':
        var on = Store.toggleBookmark(d.key);
        toast(on ? '북마크에 담았어요' : '북마크를 뺐어요');
        refreshDetail(); renderWordList(); break;
      case 'add-wrong':
        Store.addWrong(d.key); toast('오답노트에 담았어요'); refreshDetail(); updateBadges(); break;
      case 'edit-word-note': State.editor = { type: 'word', key: d.key }; refreshDetail(); break;
      case 'edit-page-note': State.editor = { type: 'page', key: d.key }; refreshDetail(); break;
      case 'save-note': saveNote(d.key); break;
      case 'cancel-note': State.editor = null; refreshDetail(); break;
      case 'mark':
        Store.mark(d.key, d.grade);
        toast(d.grade === 'good' ? '기억했어요 · 다음 복습은 ' + (Store.getProgress(d.key).due || '') : (d.grade === 'hard' ? '내일 다시 볼게요' : '다시 볼게요'));
        refreshDetail(); renderWordList(); break;
      case 'open-section-of':
        State.words.book = d.book; State.words.section = d.sec; State.words.q = ''; State.words.limit = 80;
        closeSheet(); go('words'); break;
      case 'open-page':
        State.words.q = ''; State.words.section = d.sec || State.words.section;
        closeSheet(); go('words'); break;
      case 'load-more': State.words.limit += 80; renderWordList(); break;
      case 'flash-here': {
        var fdeck = wordsPool().slice(0, 60);
        openFlash(fdeck, { title: '이 범위 플래시카드 · ' + fdeck.length + '개', mode: 'browse' });
        break;
      }

      /* 퀴즈 */
      case 'quiz-start': startQuiz(); break;
      case 'quiz-set-scope': State.quizCfg.scope = d.scope; renderScreen(); break;
      case 'quiz-set-direction': State.quizCfg.direction = d.dir; renderScreen(); break;
      case 'quiz-set-type': State.quizCfg.type = d.type; renderScreen(); break;
      case 'quiz-set-count': State.quizCfg.count = parseInt(d.count, 10); renderScreen(); break;
      case 'quiz-set-level': State.quizCfg.level = d.level; renderScreen(); break;
      case 'quiz-choice': answerChoice(parseInt(d.i, 10)); break;
      case 'quiz-typing-submit': submitTyping(); break;
      case 'quiz-reveal': revealTypingAnswer(); break;
      case 'quiz-self': gradeSelf(d.ok === '1'); break;
      case 'quiz-next': nextQuestion(); break;
      case 'quiz-quit': quitQuiz(); break;
      case 'quiz-retry': retryQuiz(); break;
      case 'quiz-new': State.quiz = null; State.quizResult = null; State.screen = 'quiz'; renderScreen(); break;
      case 'quiz-go-wrong': go('review'); State.review.tab = 'wrong'; renderScreen(); break;

      /* 복습·노트 */
      case 'rev-tab': State.review.tab = d.tab; State.review.editing = null; renderScreen(); break;
      case 'start-due': startDueReview(); break;
      case 'start-wrong-quiz': startWrongQuiz(); break;
      case 'clear-wrong': Store.clearWrong(d.key); renderScreen(); updateBadges(); toast('오답에서 지웠어요'); break;
      case 'clear-all-wrong':
        confirmModal('오답노트를 비울까요?', '지운 오답은 목록에서만 빠지고 학습 기록은 남아요.', '비우기').then(function (ok) {
          if (ok) { Store.clearAllWrong(); renderScreen(); updateBadges(); toast('오답노트를 비웠어요'); }
        });
        break;
      case 'edit-page-note2': State.review.editing = d.key; renderScreen(); break;
      case 'save-page-note':
        Store.setPageNote(d.book, parseInt(d.page, 10), $('#page-note-input') ? $('#page-note-input').value : '');
        State.review.editing = null; renderScreen(); toast('메모를 저장했어요'); break;
      case 'cancel-page-note': State.review.editing = null; renderScreen(); break;
      case 'open-note-word': closeSheet(); go('words'); selectWord(d.key); break;

      /* 플래시카드 */
      case 'fc-flip': flashFlip(); break;
      case 'fc-next': flashNext(1); break;
      case 'fc-prev': flashNext(-1); break;
      case 'fc-grade': flashGrade(d.grade); break;
      case 'fc-close': closeFlash(); break;

      /* 설정 */
      case 'set-theme': Store.setTheme(d.mode); syncThemeButton(); renderScreen(); break;
      case 'set-size': Store.saveSettings({ size: d.size }); applyType(d.size); renderScreen(); break;
      case 'set-goal': Store.saveSettings({ goal: parseInt(d.goal, 10) }); renderScreen(); break;
      case 'send-magic-link': sendMagicLink(); break;
      case 'sign-out':
        confirmModal('로그아웃할까요?', '기록은 계정에 그대로 남아 있고, 이 기기의 데모 기록도 유지됩니다.', '로그아웃').then(async function (ok) {
          if (!ok) return;
          await Store.logout();
          updateSyncUI(); renderScreen(); toast('로그아웃했어요');
        });
        break;
      case 'sync-now': syncNow(); break;
      case 'export': exportData(); break;
      case 'import': pickImport(); break;
      case 'reset':
        confirmModal('모든 학습 기록을 지울까요?', '진도·북마크·오답·메모가 이 기기에서 사라집니다. 계정에 동기화된 기록은 서버에 남습니다.', '지우기').then(function (ok) {
          if (ok) { Store.reset(); State.selected = null; renderAll(); toast('초기화했어요'); }
        });
        break;
      case 'open-readme': openReadme(); break;
      default:
        /* 2권 문법 · 3권 한자 화면의 동작 (js/app-vol2-3.js) */
        if (a && a.indexOf('m-') === 0 && window.App23) window.App23.action(a, d, el);
        /* 4·5·6권 화면의 동작 (js/app-vol4-6.js) */
        else if (a && /^v[456]-/.test(a) && window.App46) window.App46.action(a, d, el);
        /* 구몬 단어장의 동작 (js/kumon.js) */
        else if (a && a.indexOf('k-') === 0 && window.AppKumon) window.AppKumon.action(a, d, el);
        break;
    }
  }

  function onKey(e) {
    if (e.key === 'Escape' && !$('#sheet').hidden) { e.preventDefault(); closeSheet(); return; }
    if ($('#overlay').hidden) return;
    if (e.key === 'Escape') { closeFlash(); return; }
    if (e.key === ' ') { e.preventDefault(); flashFlip(); }
    if (e.key === 'ArrowRight') { e.preventDefault(); flashNext(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); flashNext(-1); }
  }

  /* ========================================================================
     라우팅 / 크롬
     ====================================================================== */
  function routeFromHash() {
    var h = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
    if (!h) h = 'home';
    if (NAV.some(function (n) { return n.id === h; })) show(h);
  }

  function go(id) {
    if (location.hash === '#/' + id) { show(id); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    location.hash = '#/' + id;
    show(id);
    window.scrollTo({ top: 0 });
  }

  function show(id) {
    State.screen = id;
    $$('.screen').forEach(function (s) { s.classList.toggle('on', s.getAttribute('data-screen') === id); });
    $$('[data-nav]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-nav') === id); });
    updateChrome();
    renderScreen();
  }

  function renderScreen() {
    if (!State.ready) { renderFatal(); return; }
    var map = {
      home: screenHome, words: screenWords, quiz: screenQuiz, review: screenReview, more: screenMore,
      kumon: function () { if (window.AppKumon) AppKumon.screen(); },
      grammar: function () { if (window.App23) App23.screen('grammar'); },
      kanji: function () { if (window.App23) App23.screen('kanji'); },
      dokhae: function () { if (window.App46) App46.screen('dokhae'); },
      cheonghae: function () { if (window.App46) App46.screen('cheonghae'); },
      hoehwa: function () { if (window.App46) App46.screen('hoehwa'); }
    };
    (map[State.screen] || screenHome)();
    updateChrome();
    updateBadges();
  }

  function renderAll() { renderScreen(); updateBadges(); updateSyncUI(); }

  function updateChrome() {
    var nav = NAV.filter(function (n) { return n.id === State.screen; })[0] || NAV[0];
    $('#tb-title').textContent = nav.title;
    $('#tb-kicker').textContent = nav.kicker;
    var total = Data.words.length || 1;
    var done = Store.progressCount();
    var pctText = pctTxt(done, total);
    var progLabel = '학습 진도';
    /* 문법·한자·독해·청해·회화 화면에서는 그 교재의 진도를 보여 줍니다 */
    var mod = null;
    if (window.App23 && App23.progressInfo) mod = App23.progressInfo(State.screen);
    if (!mod && window.App46 && App46.progressInfo) mod = App46.progressInfo(State.screen);
    if (!mod && window.AppKumon && AppKumon.progressInfo) mod = AppKumon.progressInfo(State.screen);
    if (mod && mod.total) {
      pctText = pctTxt(mod.done, mod.total);
      progLabel = mod.label;
    }
    $('#tb-progress').innerHTML = pctText + '%<small>' + progLabel + '</small>';
    var sp = $('#sc-pct'); if (sp) sp.textContent = pctText;
    var sb = $('#sc-bar'); if (sb) sb.style.width = pct(done, total) + '%';
    var sc = $('#sc-count'); if (sc) sc.textContent = nf(done);
    updateSyncUI();
  }

  function updateBadges() {
    var n = Store.wrongList().length;
    ['#tab-wrong-badge', '#side-wrong-badge'].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      el.hidden = n === 0;
      el.textContent = n > 99 ? '99+' : String(n);
    });
  }

  function updateSyncUI() {
    var info = Store.syncInfo();
    var el = $('#side-sync');
    if (el) {
      var label = '데모 모드';
      if (info.state === 'cloud') label = '동기화됨';
      else if (info.state === 'syncing') label = '동기화 중';
      else if (info.state === 'error') label = '동기화 오류';
      else if (info.state === 'signed-out') label = '로그인 전';
      el.className = 'sync-pill ' + (info.state === 'cloud' ? 'cloud' : 'demo');
      el.innerHTML = '<span class="led"></span><span>' + label + '</span>';
    }
  }

  /* ========================================================================
     홈
     ====================================================================== */
  function screenHome() {
    var s = Store.settings();
    var st = Store.todayStats();
    var goal = s.goal || 20;
    var total = Data.words.length;
    var done = Store.progressCount();
    var due = Store.dueCount();
    var wrong = Store.wrongList().length;
    var bm = Store.bookmarkKeys().length;
    var qs = Store.quizStats();
    var book = State.words.book;
    var section = State.words.section ? Data.section(State.words.section) : null;
    var secWords = section ? Data.sectionWords(section) : [];
    var secDone = secWords.filter(function (w) { return Store.getProgress(w.key); }).length;

    var goalPct = clamp(pct(st.seen, goal), 0, 100);
    var ringC = 2 * Math.PI * 28;
    var ringOff = ringC * (1 - goalPct / 100);

    var levels = Data.levelCounts();
    var learnedByLevel = {};
    for (var li = 0; li < Data.words.length; li++) {
      var lw = Data.words[li];
      if (Store.getProgress(lw.key)) learnedByLevel[lw.lv] = (learnedByLevel[lw.lv] || 0) + 1;
    }
    levels = levels.map(function (l) {
      return { id: l.id, label: l.label, desc: l.desc, count: l.count, learned: learnedByLevel[l.id] || 0 };
    });

    var recent = Store.recent().map(function (r) { return Data.get(r.key); }).filter(Boolean).slice(0, 5);

    var html = '';
    html += '<div class="home-cols"><div class="stack">';
    html += '<div class="home-lead"><div class="hl-k">' + esc(prettyDate()) + '</div>' +
      '<div class="hl-t">오늘도 <em>한 걸음</em>씩,<br>일본어.</div>' +
      '<div class="hl-s">1·2·3권 ' + nf(total) + '개 중 <b class="num">' + nf(done) + '</b>개를 만났어요.</div></div>';

    html += '<div class="home-jump">' +
      '<button data-action="go" data-nav="words"><b>단어장</b><span>10,341개</span></button>' +
      '<button data-action="go" data-nav="kumon"><b>구몬 단어장</b><span>오늘 만난 단어</span></button>' +
      '<button data-action="go" data-nav="grammar"><b>2권 문법</b><span>항목 161 · 문제 381</span></button>' +
      '<button data-action="go" data-nav="kanji"><b>3권 한자</b><span>2,209자 · 부록 퀴즈</span></button>' +
      '<button data-action="go" data-nav="dokhae"><b>4권 독해</b><span>지문 240 · 문제 669</span></button>' +
      '<button data-action="go" data-nav="cheonghae"><b>5권 청해</b><span>문제 276 · 음원 74</span></button>' +
      '<button data-action="go" data-nav="hoehwa"><b>6권 회화</b><span>상황 38 · 패턴 76</span></button>' +
      '</div>';

    html += '<div class="today-card">' +
      '<div class="tc-top"><div><div class="tc-k">오늘의 목표 · ' + goal + '단어</div>' +
      '<div class="tc-num num">' + nf(st.seen) + '<small>/ ' + goal + '</small></div>' +
      '<div class="tc-s">' + (st.seen >= goal ? '오늘 목표를 채웠어요. 참 잘했어요!' : (goal - st.seen) + '개만 더 보면 오늘 목표 달성') + '</div></div>' +
      '<div class="goal-ring"><svg width="64" height="64"><circle class="gr-bg" cx="32" cy="32" r="28" fill="none" stroke-width="5"/>' +
      '<circle class="gr-fg" cx="32" cy="32" r="28" fill="none" stroke-width="5" stroke-dasharray="' + ringC.toFixed(1) + '" stroke-dashoffset="' + ringOff.toFixed(1) + '"/></svg>' +
      '<div class="gr-t num">' + goalPct + '%</div></div></div>' +
      '<div class="tc-acts"><button class="btn primary" data-action="go" data-nav="words">' + icon('book') + '단어장 열기</button>' +
      '<button class="btn" data-action="go" data-nav="quiz">' + icon('cards') + '퀴즈</button></div></div>';

    /* 이어서 학습 카드 (폰에서는 목표 카드 바로 아래에 오도록 먼저 만듭니다) */
    var nextSec = section;
    if (!nextSec) {
      var list = Data.sectionsByBook[book] || [];
      nextSec = list.filter(function (sec) { return Data.sectionWords(sec).some(function (w) { return !Store.getProgress(w.key); }); })[0] || list[0] || null;
    }
    var contHtml = '';
    if (nextSec && Data.sectionWords(nextSec).length) {
      secWords = Data.sectionWords(nextSec);
      secDone = secWords.filter(function (w) { return Store.getProgress(w.key); }).length;
      contHtml = '<div class="card pad continue-card"><div class="spread"><div><div class="small dim">이어서 학습 · ' + esc(nextSec.book === 'vol1-1' ? '1-1권' : nextSec.book === 'vol1-2' ? '1-2권' : '1-3권') + '</div>' +
        '<div style="font-size:var(--fs-15);font-weight:700;margin-top:3px">' + esc(nextSec.short) + '</div>' +
        '<div class="small dim" style="margin-top:2px">' + nf(nextSec.start) + '~' + nf(nextSec.end) + '번 · p.' + nextSec.firstPage + '</div></div>' +
        '<div class="badge amber num">' + pct(secDone, secWords.length) + '%</div></div>' +
        '<div class="bar" style="margin-top:12px"><i style="width:' + pct(secDone, secWords.length) + '%"></i></div>' +
        '<div class="row" style="margin-top:12px;gap:8px"><button class="btn primary sm" data-action="open-section-of" data-book="' + nextSec.book + '" data-sec="' + nextSec.id + '">' + icon('right') + '이어서</button>' +
        '<button class="btn sm" data-action="flash-here">' + icon('layers') + '플래시카드</button></div></div>';
    }

    html += contHtml;

    /* 구몬 단어장 — 오늘 만난 단어 */
    var ksum = (window.AppKumon && AppKumon.summary) ? AppKumon.summary() : { total: 0, today: 0, matched: 0, custom: 0 };
    html += '<button class="kumon-banner" data-action="go" data-nav="kumon">' +
      '<span class="kb-mark">' + icon('kumon') + '</span>' +
      '<span class="kb-mid"><span class="kb-k">구몬 단어장</span>' +
      '<span class="kb-t">오늘 만난 단어 <b class="num">' + nf(ksum.today) + '</b>개</span>' +
      '<span class="kb-s">기록 ' + nf(ksum.total) + '개 · 교재에서 찾음 ' + nf(ksum.matched) + ' · 구몬 전용 ' + nf(ksum.custom) + '</span></span>' +
      icon('right') + '</button>';

    html += '<div class="quick-grid">' +
      '<button class="quick" data-action="' + (due ? 'start-due' : 'go') + '" ' + (due ? '' : 'data-nav="words"') + '>' +
      '<span class="q-top">' + icon('refresh') + '<span class="badge amber">복습</span></span>' +
      '<span class="q-n num">' + nf(due) + '<small>개</small></span><span class="q-l">오늘 복습할 단어</span></button>' +
      '<button class="quick" data-action="' + (wrong ? 'start-wrong-quiz' : 'go') + '" ' + (wrong ? '' : 'data-nav="quiz"') + '>' +
      '<span class="q-top">' + icon('x') + '<span class="badge coral">오답</span></span>' +
      '<span class="q-n num">' + nf(wrong) + '<small>개</small></span><span class="q-l">틀린 단어 다시 보기</span></button>' +
      '<button class="quick" data-action="go-bookmarks">' +
      '<span class="q-top">' + icon('star') + '<span class="badge">북마크</span></span>' +
      '<span class="q-n num">' + nf(bm) + '<small>개</small></span><span class="q-l">담아 둔 단어</span></button>' +
      '<button class="quick" data-action="go-progress">' +
      '<span class="q-top">' + icon('layers') + '<span class="badge sage">진도</span></span>' +
      '<span class="q-n num">' + nf(done) + '<small>/ ' + nf(total) + '</small></span><span class="q-l">학습한 단어</span></button>' +
      '</div>';

    html += '<div class="section-hd"><h2>급수별 진도</h2><span class="small dim">학습한 단어 기준</span></div><div class="card pad"><div class="level-list">';
    levels.forEach(function (l) {
      html += '<div class="level-row"><span class="lv"><b>' + l.label + '</b></span>' +
        '<div class="bar"><i style="width:' + pct(l.learned, l.count) + '%"></i></div>' +
        '<span class="pc num">' + nf(l.learned) + '/' + nf(l.count) + '</span></div>';
    });
    html += '</div></div>';

    html += '</div><div class="stack">';

    /* 최근 본 단어 */
    html += '<div class="section-hd"><h2>최근 본 단어</h2><span class="small dim">' + (recent.length ? recent.length + '개' : '') + '</span></div>';
    if (recent.length) {
      html += '<div class="card pad"><div class="recent-list">';
      recent.forEach(function (w) {
        html += '<button class="recent" data-action="open-word" data-key="' + w.key + '">' +
          '<span class="r-jp">' + esc(w.jp) + '</span>' +
          '<span class="r-mid"><span class="r-ko">' + esc(w.ko) + '</span><span class="r-rd">' + esc(w.rd) + ' · p.' + w.page + '</span></span>' +
          icon('right') + '</button>';
      });
      html += '</div></div>';
    } else {
      html += '<div class="empty"><b>아직 본 단어가 없어요</b>단어장에서 하나 열어 보면 여기에 쌓여요.</div>';
    }

    /* 교재 */
    html += '<div class="section-hd"><h2>교재</h2><span class="small dim">2~6권 다 열렸어요</span></div>' +
      '<div class="module-strip">' +
      '<button class="module-card live" data-action="go" data-nav="grammar"><div class="m-k">2권 · 문법</div><div class="m-t">문형과 예문</div><div class="m-n">항목 161 · 문제 381 · 열기 →</div></button>' +
      '<button class="module-card live" data-action="go" data-nav="kanji"><div class="m-k">3권 · 한자</div><div class="m-t">2,209자</div><div class="m-n">획·부수·음훈 · 열기 →</div></button>' +
      '<button class="module-card live" data-action="go" data-nav="dokhae"><div class="m-k">4권 · 독해</div><div class="m-t">240편</div><div class="m-n">669문항 · 해설·해석 · 열기 →</div></button>' +
      '<button class="module-card live" data-action="go" data-nav="cheonghae"><div class="m-k">5권 · 청해</div><div class="m-t">276문항</div><div class="m-n">음원·대본·딕테이션 · 열기 →</div></button>' +
      '<button class="module-card live" data-action="go" data-nav="hoehwa"><div class="m-k">6권 · 회화</div><div class="m-t">38상황</div><div class="m-n">패턴 76 · 말하기 114 · 열기 →</div></button>' +
      '</div>';

    /* 오늘 퀴즈 현황 */
    html += '<div class="section-hd"><h2>퀴즈 기록</h2><span class="small dim">전체 정답률 ' + qs.rate + '%</span></div>' +
      '<div class="card pad"><div class="spread"><div><div class="small dim">오늘</div><div class="num" style="font-size:var(--fs-20)">' + nf(st.quiz) + '문제 · ' +
      (st.quiz ? Math.round(st.correct / st.quiz * 100) : 0) + '%</div></div>' +
      '<button class="btn sm" data-action="go" data-nav="quiz">' + icon('cards') + '퀴즈 풀기</button></div></div>';

    html += '</div></div>';
    $('#screen-home').innerHTML = html;
  }

  /* ========================================================================
     단어장
     ====================================================================== */
  function screenWords() {
    var f = State.words;
    var section = f.section ? Data.section(f.section) : null;
    var bookMeta = Data.books.filter(function (b) { return b.id === f.book; })[0] || Data.books[0];

    var html = '';
    if (window.App23) html += App23.subjectBar('words');
    var ksum2 = (window.AppKumon && AppKumon.summary) ? AppKumon.summary() : { total: 0, today: 0 };
    html += '<button class="kumon-banner slim" data-action="go" data-nav="kumon">' +
      '<span class="kb-mark">' + icon('kumon') + '</span>' +
      '<span class="kb-mid"><span class="kb-t">구몬에서 만난 단어 기록하기</span>' +
      '<span class="kb-s">입력하면 기존 단어장 몇 권 몇 번인지 바로 떠요 · 기록 ' + nf(ksum2.total) + '개</span></span>' +
      icon('right') + '</button>';
    html += '<div class="words-tools">';
    html += '<div class="book-switch">';
    Data.books.forEach(function (b) {
      html += '<button class="' + (f.book === b.id ? 'on' : '') + '" data-action="set-book" data-book="' + b.id + '">' +
        '<b>' + b.label + '</b><span>' + b.sub + '</span></button>';
    });
    html += '</div>';

    html += '<div class="search">' + icon('search') +
      '<input id="word-search" type="search" inputmode="search" autocomplete="off" placeholder="번호·한자·히라가나·발음·뜻으로 찾기" value="' + esc(f.q) + '" aria-label="단어 검색">' +
      '<button class="clr" data-action="clear-search" aria-label="검색 지우기">' + icon('x') + '</button>' +
      '</div>';

    html += '<div class="filter-bar"><div class="chips" id="level-chips">' + levelChips() + '</div></div>';
    html += '<div class="filter-bar"><div class="chips" id="pos-chips">' + posChips() + '</div></div>';

    html += '</div>';

    html += '<div class="words-grid"><div class="words-col">';
    html += '<div class="list-hd"><button class="lh-sec-btn" data-action="pick-section">' +
      '<span class="sec-name">' + esc(f.q ? '검색 결과' : (section ? section.short : bookMeta.label + ' 전체')) + '</span>' +
      (f.q ? '' : icon('down')) + '</button>' +
      '<span class="lh-acts"><button class="btn sm ghost" data-action="flash-cards">' + icon('layers') + '카드</button>' +
      '<span class="lh-c num" id="word-count"></span></span></div>';
    html += '<div id="word-list"></div>';
    html += '</div><div class="detail-col" id="detail-col"></div></div>';

    $('#screen-words').innerHTML = html;

    var input = $('#word-search');
    if (input) {
      input.addEventListener('input', debounce(function () {
        State.words.q = input.value;
        State.words.limit = 80;
        renderWordList();
      }, 140));
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { input.value = ''; State.words.q = ''; renderWordList(); }
      });
    }

    renderWordList();
    if (isDesktop()) renderDetailPane();
  }

  function levelChips() {
    var counts = Data.levelCounts();
    var html = '<button class="chip ' + (State.words.level === 'all' ? 'on' : '') + '" data-action="set-level" data-level="all">전체 <span class="c num">' + nf(Data.words.length) + '</span></button>';
    counts.forEach(function (l) {
      html += '<button class="chip ' + (State.words.level === l.id ? 'on' : '') + '" data-action="set-level" data-level="' + l.id + '">' + l.label + ' <span class="c num">' + nf(l.count) + '</span></button>';
    });
    return html;
  }
  function posChips() {
    var groups = [
      { id: 'all', label: '품사 전체' },
      { id: 'noun', label: '명사' },
      { id: 'verb', label: '동사' },
      { id: 'adj', label: '형용사' },
      { id: 'adv', label: '부사·접속' },
      { id: 'expr', label: '표현' }
    ];
    var html = '';
    groups.forEach(function (g) {
      html += '<button class="chip ' + (State.words.pos === g.id ? 'on' : '') + '" data-action="set-pos" data-pos="' + g.id + '">' + g.label + '</button>';
    });
    html += '<button class="chip ' + (State.words.onlyBookmark ? 'on' : '') + '" data-action="toggle-bookmark-filter">' + icon('star') + '북마크</button>';
    html += '<button class="chip ' + (State.words.onlyWrong ? 'on' : '') + '" data-action="toggle-wrong-filter">' + icon('x') + '오답</button>';
    return html;
  }
  function updateChips() {
    var lc = $('#level-chips'); if (lc) lc.innerHTML = levelChips();
    var pc = $('#pos-chips'); if (pc) pc.innerHTML = posChips();
  }

  function wordsPool() {
    var f = State.words;
    var search = f.q.trim();
    var pool = Data.filter({
      book: search ? null : f.book,
      section: search ? null : f.section,
      level: f.level,
      pos: f.pos,
      onlyBookmark: f.onlyBookmark
    });
    if (f.onlyWrong) {
      var keys = {};
      Store.wrongList().forEach(function (x) { keys[x.key] = 1; });
      pool = pool.filter(function (w) { return keys[w.key]; });
    }
    if (search) pool = Data.search(search, { pool: pool });
    return pool;
  }

  function renderWordList() {
    if (State.screen !== 'words') return;
    var pool = wordsPool();
    var f = State.words;
    var shown = pool.slice(0, f.limit);
    var listEl = $('#word-list');
    var countEl = $('#word-count');
    if (!listEl) return;

    if (countEl) countEl.textContent = nf(pool.length) + '개' + (f.q ? ' · 전체 검색' : '');

    if (!pool.length) {
      var msg = f.q ? '검색 결과가 없어요' : (f.onlyBookmark ? '북마크한 단어가 없어요' : (f.onlyWrong ? '오답 단어가 없어요' : '이 범위에 단어가 없어요'));
      listEl.innerHTML = '<div class="empty"><b>' + msg + '</b>' + (f.q ? '다른 표기(히라가나·한글 발음·뜻)로도 찾아보세요.' : '필터를 바꿔 보세요.') + '</div>';
      return;
    }

    var html = '<div class="wlist">';
    shown.forEach(function (w) {
      var p = Store.getProgress(w.key);
      var bm = Store.isBookmarked(w.key);
      html += '<button class="wrow ' + (State.selected === w.key ? 'sel' : '') + '" data-action="open-word" data-key="' + w.key + '">' +
        '<span class="wrow-num num">' + w.num + '</span>' +
        '<span class="wrow-mid"><span class="wrow-jp">' + esc(w.jp) + '</span><span class="wrow-rd">' + esc(w.rd) + '</span></span>' +
        '<span class="wrow-right"><span class="wrow-ko">' + esc(w.ko) + '</span><span class="wrow-meta">' + esc(w.pr) + ' · p.' + w.page + '</span></span>' +
        '<span class="wrow-flag">' + (bm ? icon('star', 'star-on') : '') +
        '<span class="st ' + (p ? p.status : '') + '"></span></span>' +
        '</button>';
    });
    html += '</div>';
    if (pool.length > shown.length) {
      html += '<button class="btn load-more" data-action="load-more">' + (pool.length - shown.length) + '개 더 보기</button>';
    }
    listEl.innerHTML = html;
  }

  function selectWord(key) {
    var w = Data.get(key);
    if (!w) return;
    State.selected = key;
    State.editor = null;
    Store.seen(key);

    if (isDesktop()) {
      if (State.screen !== 'words') {
        State.words.book = w.book;
        State.words.section = null;
        State.words.q = '';
        State.words.level = 'all';
        State.words.pos = 'all';
        State.words.onlyBookmark = false;
        State.words.onlyWrong = false;
        State.words.limit = 80;
        go('words');
      }
      renderDetailPane();
      revealSelectedInList();
    } else {
      openSheet(detailHTML(w, 'sheet'));
    }
    markSelectedRow();
  }

  function markSelectedRow() {
    $$('#word-list .wrow').forEach(function (r) {
      r.classList.toggle('sel', r.getAttribute('data-key') === State.selected);
    });
  }

  function revealSelectedInList() {
    if (!State.selected) return;
    var find = function () { return $('#word-list .wrow[data-key="' + State.selected + '"]'); };
    var row = find();
    var guard = 0;
    while (!row && guard < 4 && State.words.limit < 400) {
      State.words.limit += 80;
      renderWordList();
      row = find();
      guard++;
    }
    if (row) row.scrollIntoView({ block: 'nearest' });
  }

  function renderDetailPane() {
    var col = $('#detail-col');
    if (!col) return;
    var w = State.selected ? Data.get(State.selected) : null;
    if (!w) {
      col.innerHTML = '<div class="detail-empty">왼쪽에서 단어를 고르면<br>뜻·발음·메모·복습 버튼이 여기에 펼쳐져요.</div>';
      return;
    }
    col.innerHTML = detailHTML(w, 'pane');
  }

  function refreshDetail() {
    if (isDesktop()) { renderDetailPane(); return; }
    if (State.selected) {
      var w = Data.get(State.selected);
      if (w) $('#sheet-body').innerHTML = detailHTML(w, 'sheet');
    }
  }

  function detailHTML(w, ctx) {
    var p = Store.getProgress(w.key);
    var bm = Store.isBookmarked(w.key);
    var wn = Store.getWordNote(w.key);
    var pn = Store.getPageNote(w.book, w.page);
    var sec = Data.section(w.section);
    var bookLabel = w.book === 'vol1-1' ? '1-1권' : w.book === 'vol1-2' ? '1-2권' : '1-3권';
    var grade = p ? (p.lastGrade === 'good' ? 'known' : p.lastGrade === 'hard' ? 'review' : p.lastGrade === 'again' ? 'learning' : p.status) : 'none';
    var statusLabel = p ? (p.status === 'known' ? '외움' : p.status === 'review' ? '복습 중' : '학습 중') : '처음';

    var html = '<div class="wdetail">';
    if (ctx === 'sheet') {
      html += '<div class="spread" style="margin-bottom:6px"><span class="small dim">단어 상세</span>' +
        '<button class="icon-btn" data-action="close-sheet" aria-label="닫기">' + icon('x') + '</button></div>';
    }
    html += '<div class="wd-top"><span class="wd-no num">No. ' + w.num + '</span>' +
      '<span class="wd-page">p.' + w.page + ' · ' + esc(bookLabel) + ' · ' + esc(statusLabel) + '</span></div>';
    html += '<div class="wd-jp">' + esc(w.jp) + '</div>';
    html += '<div class="wd-rd">' + esc(w.rd) + '</div>';
    html += '<div class="wd-ko">' + esc(w.ko) + '</div>';
    html += '<div class="wd-pr">' + esc(w.pr) + '</div>';
    html += '<div class="wd-tags">' +
      '<span class="badge amber">' + esc(w.lv) + '</span>' +
      '<span class="badge">' + esc(w.pos) + '</span>' +
      (sec ? '<span class="badge">' + esc(sec.short) + '</span>' : '') +
      (p && p.due ? '<span class="badge ' + (p.due <= todayStr() ? 'coral' : 'sage') + '">복습 ' + esc(p.due) + '</span>' : '') +
      (p && p.wrong ? '<span class="badge coral">오답 ' + p.wrong + '회</span>' : '') +
      '</div>';
    if (w.bigo) html += '<div class="wd-bigo">' + esc(bigoExtra(w)) + '</div>';

    html += '<div class="wd-acts">' +
      '<button class="btn" data-action="speak" data-text="' + esc(w.jp) + '">' + icon('speaker') + '발음</button>' +
      '<button class="btn ' + (bm ? 'on' : '') + '" data-action="bookmark" data-key="' + w.key + '">' + icon('star') + (bm ? '담음' : '북마크') + '</button>' +
      '<button class="btn" data-action="add-wrong" data-key="' + w.key + '">' + icon('plus') + '오답</button>' +
      '<button class="btn" data-action="edit-word-note" data-key="' + w.key + '">' + icon('note') + '메모</button>' +
      '</div>';

    html += '<div class="wd-mark"><div class="wm-k">이 단어, 기억나나요?</div><div class="seg">' +
      '<button class="' + (grade === 'known' ? 'on sage' : '') + '" data-action="mark" data-key="' + w.key + '" data-grade="good">기억해요</button>' +
      '<button class="' + (grade === 'review' ? 'on amber' : '') + '" data-action="mark" data-key="' + w.key + '" data-grade="hard">애매해요</button>' +
      '<button class="' + (grade === 'learning' ? 'on coral' : '') + '" data-action="mark" data-key="' + w.key + '" data-grade="again">몰라요</button>' +
      '</div></div>';

    /* 단어 메모 */
    if (State.editor && State.editor.type === 'word' && State.editor.key === w.key) {
      html += '<div class="wd-note"><div class="wn-k"><span>단어 메모</span></div>' +
        '<div class="note-editor"><textarea id="word-note-input" placeholder="이 단어만의 메모 (예: 내 예문, 발음 주의, 비슷한 단어)">' + esc(wn) + '</textarea>' +
        '<div class="ne-foot"><span class="small dim">로그인하면 폰·PC에 함께 저장돼요</span>' +
        '<span class="row"><button class="btn sm ghost" data-action="cancel-note">취소</button><button class="btn sm primary" data-action="save-note" data-key="' + w.key + '">저장</button></span></div></div></div>';
    } else {
      html += '<div class="wd-note"><div class="wn-k"><span>단어 메모</span><button class="add" data-action="edit-word-note" data-key="' + w.key + '">' + (wn ? '고치기' : '+ 쓰기') + '</button></div>' +
        (wn ? '<p>' + esc(wn) + '</p>' : '<p class="dim">아직 없어요</p>') + '</div>';
    }

    /* 쪽 메모 */
    if (State.editor && State.editor.type === 'page' && State.editor.key === w.key) {
      html += '<div class="wd-note"><div class="wn-k"><span>p.' + w.page + ' 쪽 메모</span></div>' +
        '<div class="note-editor"><textarea id="page-note-detail" placeholder="' + w.page + '쪽을 공부하며 남길 메모">' + esc(pn) + '</textarea>' +
        '<div class="ne-foot"><span class="small dim">같은 쪽 단어를 볼 때마다 함께 보여요</span>' +
        '<span class="row"><button class="btn sm ghost" data-action="cancel-note">취소</button><button class="btn sm primary" data-action="save-note" data-key="' + w.key + '">저장</button></span></div></div></div>';
    } else {
      html += '<div class="wd-note"><div class="wn-k"><span>p.' + w.page + ' 쪽 메모</span><button class="add" data-action="edit-page-note" data-key="' + w.key + '">' + (pn ? '고치기' : '+ 쓰기') + '</button></div>' +
        (pn ? '<p>' + esc(pn) + '</p>' : '<p class="dim">이 쪽에 남긴 메모가 없어요</p>') + '</div>';
    }

    /* 이전/다음 */
    var pool = wordsPool();
    var idx = pool.findIndex(function (x) { return x.key === w.key; });
    html += '<div class="wd-next">' +
      '<button class="btn sm" data-action="word-step" data-dir="-1"' + (idx <= 0 ? ' disabled' : '') + '>' + icon('left') + '이전</button>' +
      '<button class="btn sm" data-action="word-step" data-dir="1"' + (idx === -1 || idx >= pool.length - 1 ? ' disabled' : '') + '>다음' + icon('right') + '</button>' +
      '</div>';
    html += '<div class="wd-src">' + esc(bookLabel) + ' · ' + esc(sec ? sec.short : w.category) + ' · p.' + w.page + '</div>';
    html += '</div>';
    return html;
  }

  function saveNote(key) {
    var w = Data.get(key);
    if (!w) return;
    if (State.editor && State.editor.type === 'word') {
      var el = $('#word-note-input');
      Store.setWordNote(key, el ? el.value : '');
      toast('단어 메모를 저장했어요');
    } else {
      var el2 = $('#page-note-detail');
      Store.setPageNote(w.book, w.page, el2 ? el2.value : '');
      toast('쪽 메모를 저장했어요');
    }
    State.editor = null;
    refreshDetail();
  }

  function wordStep(dir) {
    var pool = wordsPool();
    var idx = pool.findIndex(function (x) { return x.key === State.selected; });
    if (idx === -1) return;
    var next = pool[idx + dir];
    if (!next) return;
    selectWord(next.key);
    var row = $('#word-list .wrow[data-key="' + next.key + '"]');
    if (row) row.scrollIntoView({ block: 'nearest' });
  }

  function openSectionSheet() {
    var f = State.words;
    var book = Data.books.filter(function (b) { return b.id === f.book; })[0];
    var sections = Data.sectionsByBook[f.book] || [];
    var html = '<div style="padding:2px 18px 12px"><div class="spread"><div><div class="small dim">' + esc(book.label) + ' · 분류</div>' +
      '<div style="font-size:var(--fs-17);font-weight:700;margin-top:2px">Part 고르기</div></div>' +
      '<button class="icon-btn" data-action="close-sheet" aria-label="닫기">' + icon('x') + '</button></div></div>';
    html += '<div style="padding:0 18px"><button class="btn wide ' + (!f.section ? 'primary' : '') + '" data-action="choose-section">' + esc(book.label) + ' 전체 · ' + nf(book.count) + '개</button></div>';
    html += '<div style="padding:14px 18px 0"><div class="small dim" style="margin-bottom:8px">' + sections.length + '개 분류</div><div class="wlist">';
    sections.forEach(function (sec) {
      var words = Data.sectionWords(sec);
      var done = words.filter(function (w) { return Store.getProgress(w.key); }).length;
      html += '<button class="wrow2" data-action="choose-section" data-sec="' + sec.id + '" style="width:100%;text-align:left">' +
        '<span class="badge amber">' + sec.level + '</span>' +
        '<span class="w2-mid"><span class="w2-ko" style="font-weight:600">' + esc(sec.short) + '</span>' +
        '<span class="w2-rd">' + nf(sec.start) + '~' + nf(sec.end) + ' · p.' + sec.firstPage + '</span></span>' +
        '<span class="w2-cnt num">' + done + '/' + sec.count + '</span>' +
        (f.section === sec.id ? icon('check') : '') + '</button>';
    });
    html += '</div></div>';
    openSheet(html);
  }

  /* ========================================================================
     시트
     ====================================================================== */
  function openSheet(html) {
    $('#sheet-body').innerHTML = html;
    $('#sheet').hidden = false;
    document.body.style.overflow = 'hidden';
    var input = $('#sheet textarea');
    if (input) { setTimeout(function () { input.focus(); }, 120); }
  }
  function closeSheet() {
    $('#sheet').hidden = true;
    document.body.style.overflow = '';
  }

  /* ========================================================================
     발음 (웹 음성합성)
     ====================================================================== */
  var voiceWarned = false;
  function speak(text) {
    if (!text) return;
    if (!('speechSynthesis' in window)) { toast('이 브라우저는 발음을 지원하지 않아요'); return; }
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'ja-JP';
      u.rate = 0.9;
      var voices = window.speechSynthesis.getVoices();
      var v = voices.filter(function (x) { return /ja/i.test(x.lang); })[0];
      if (v) u.voice = v;
      else if (!voiceWarned) { voiceWarned = true; }
      window.speechSynthesis.speak(u);
    } catch (e) { toast('발음을 재생하지 못했어요'); }
  }

  /* ========================================================================
     퀴즈
     ====================================================================== */
  function quizPool() {
    var cfg = State.quizCfg;
    var pool = [];
    if (cfg.scope === 'section') {
      var sec = State.words.section ? Data.section(State.words.section) : null;
      pool = sec ? Data.sectionWords(sec) : Data.filter({ book: State.words.book });
    } else if (cfg.scope === 'book') {
      pool = Data.filter({ book: State.words.book });
    } else if (cfg.scope === 'all') {
      pool = Data.words.slice();
    } else if (cfg.scope === 'bookmark') {
      pool = Data.words.filter(function (w) { return Store.isBookmarked(w.key); });
    } else if (cfg.scope === 'wrong') {
      var keys = {};
      Store.wrongList().forEach(function (x) { keys[x.key] = 1; });
      pool = Data.words.filter(function (w) { return keys[w.key]; });
    }
    if (cfg.level && cfg.level !== 'all') pool = pool.filter(function (w) { return w.lv === cfg.level; });
    return pool;
  }

  function screenQuiz() {
    var screen = $('#screen-quiz');
    if (State.quiz && State.quiz.phase === 'play') { renderQuizPlay(); return; }
    if (State.quiz && State.quiz.phase === 'done' && State.quizResult) { renderQuizResult(); return; }

    var cfg = State.quizCfg;
    var pool = quizPool();
    var sec = State.words.section ? Data.section(State.words.section) : null;
    if (cfg.scope === 'section' && !sec) cfg.scope = 'book';
    var bookShort = State.words.book === 'vol1-1' ? '1-1권' : State.words.book === 'vol1-2' ? '1-2권' : '1-3권';
    var scopes = [];
    if (sec) scopes.push({ id: 'section', label: sec.short });
    scopes.push({ id: 'book', label: bookShort + ' 전체' });
    scopes.push({ id: 'all', label: '전체 10,341' });
    scopes.push({ id: 'bookmark', label: '북마크 ' + Store.bookmarkKeys().length });
    scopes.push({ id: 'wrong', label: '오답 ' + Store.wrongList().length });
    var dirs = [{ id: 'jp2ko', label: '일본어 → 뜻' }, { id: 'ko2jp', label: '뜻 → 일본어' }];
    var types = [{ id: 'choice', label: '객관식 4지선다' }, { id: 'typing', label: '주관식 직접 입력' }];
    var counts = [10, 20, 30];

    var html = '<div class="quiz-wrap"><div class="quiz-hero"><h2>퀴즈 범위 고르기</h2>' +
      '<p>틀린 단어는 오답노트에 자동으로 담기고, 다시 볼 날짜가 잡혀요.</p></div>' +
      '<div class="qset"><div class="card pad">' +
      '<div><div class="qs-label">범위 <span class="v">' + nf(pool.length) + '개에서 출제</span></div><div class="chips">' +
      scopes.map(function (s) {
        return '<button class="chip ' + (cfg.scope === s.id ? 'on' : '') + '" data-action="quiz-set-scope" data-scope="' + s.id + '">' + esc(s.label) + '</button>';
      }).join('') + '</div></div>' +
      '<div><div class="qs-label">급수</div><div class="chips">' +
      ['all', 'N5', 'N4', 'N3', 'N2', 'N1'].map(function (l) {
        return '<button class="chip ' + (cfg.level === l ? 'on' : '') + '" data-action="quiz-set-level" data-level="' + l + '">' + (l === 'all' ? '전체' : l) + '</button>';
      }).join('') + '</div></div>' +
      '<div><div class="qs-label">방향</div><div class="chips">' +
      dirs.map(function (d) {
        return '<button class="chip ' + (cfg.direction === d.id ? 'on' : '') + '" data-action="quiz-set-direction" data-dir="' + d.id + '">' + d.label + '</button>';
      }).join('') + '</div></div>' +
      '<div><div class="qs-label">방식</div><div class="chips">' +
      types.map(function (t) {
        return '<button class="chip ' + (cfg.type === t.id ? 'on' : '') + '" data-action="quiz-set-type" data-type="' + t.id + '">' + t.label + '</button>';
      }).join('') + '</div></div>' +
      '<div><div class="qs-label">문항 수</div><div class="chips">' +
      counts.map(function (n) {
        return '<button class="chip ' + (cfg.count === n ? 'on' : '') + '" data-action="quiz-set-count" data-count="' + n + '">' + n + '문제</button>';
      }).join('') + '</div></div>' +
      (pool.length < 4 ? '<div class="small" style="color:var(--coral)">이 범위의 단어가 ' + pool.length + '개뿐이라 퀴즈를 시작할 수 없어요.</div>' : '') +
      '<button class="btn solid wide" data-action="quiz-start"' + (pool.length < 4 ? ' disabled' : '') + '>' + icon('cards') + '퀴즈 시작</button>' +
      '<div class="small dim" style="text-align:center">' + (cfg.type === 'typing' ? '주관식은 정답을 직접 입력해요. 띄어쓰기·조사 차이는 봐줘요.' : '한 번에 ' + Math.min(cfg.count, pool.length) + '문제가 나와요.') + '</div>' +
      '</div></div></div>';
    screen.innerHTML = html;
  }

  function startQuiz() {
    var pool = quizPool();
    var cfg = State.quizCfg;
    if (pool.length < 4) { toast('단어가 너무 적어요'); return; }
    var n = Math.min(cfg.count, pool.length);
    var picked = Data.sample(pool, n);
    var questions = picked.map(function (w) {
      var q = { w: w, choices: null };
      if (cfg.type === 'choice') {
        var distractors;
        if (cfg.direction === 'jp2ko') {
          distractors = Data.meaningDistractors(w, 3).map(function (x) { return x.ko; });
          q.choices = shuffle([w.ko].concat(distractors));
          q.answer = w.ko;
        } else {
          var pool2 = Data.words.filter(function (x) { return x.key !== w.key && x.jp !== w.jp; });
          distractors = Data.sample(pool2, 3).map(function (x) { return x.jp; });
          q.choices = shuffle([w.jp].concat(distractors));
          q.answer = w.jp;
        }
      }
      return q;
    });
    State.quiz = { phase: 'play', questions: questions, idx: 0, answers: [], answered: false, picked: null, typed: '', correct: false, revealed: false, config: Object.assign({}, cfg), startedAt: Date.now() };
    State.quizResult = null;
    renderScreen();
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function renderQuizPlay() {
    var q = State.quiz;
    var cur = q.questions[q.idx];
    if (!cur) { finishQuiz(); return; }
    var w = cur.w;
    var direction = q.config.direction;
    var total = q.questions.length;
    var promptHTML;
    if (direction === 'jp2ko') {
      promptHTML = '<div class="qp-k">이 단어의 뜻은?</div><div class="qp-jp">' + esc(w.jp) + '</div><div class="qp-rd">' + esc(w.rd) + '</div>';
    } else {
      promptHTML = '<div class="qp-k">이 뜻의 일본어는?</div><div class="qp-ko">' + esc(w.ko) + '</div><div class="qp-sub">' + esc(w.pos) + ' · ' + esc(w.lv) + '</div>';
    }

    var bodyHTML = '';
    if (q.config.type === 'choice') {
      bodyHTML = '<div class="choices">' + cur.choices.map(function (c, i) {
        var cls = '';
        if (q.answered) {
          if (c === cur.answer) cls = 'correct';
          else if (i === q.picked) cls = 'wrong';
        }
        return '<button class="choice ' + cls + '" data-action="quiz-choice" data-i="' + i + '"' + (q.answered ? ' disabled' : '') + '>' +
          '<span class="cn num">' + (i + 1) + '</span><span class="ct">' + esc(c) + '</span>' +
          (q.answered && c === cur.answer ? icon('check') : '') + '</button>';
      }).join('') + '</div>';
    } else {
      var disabled = q.answered || q.revealed ? ' disabled' : '';
      bodyHTML = '<div class="text-answer"><input id="quiz-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' +
        (direction === 'jp2ko' ? '한국어 뜻을 입력' : '일본어로 입력 (히라가나도 괜찮아요)') + '" value="' + esc(q.typed) + '"' + disabled + '>' +
        (q.answered || q.revealed ? '' :
          '<div class="ta-row"><button class="btn primary wide" data-action="quiz-typing-submit">정답 확인</button></div>' +
          '<div class="hint">모르면 <button class="link" data-action="quiz-reveal" style="color:var(--accent)">정답 보기</button>를 눌러도 괜찮아요.</div>') +
        '</div>';
    }

    var feedback = '';
    if (q.answered) {
      feedback = '<div class="feedback ' + (q.correct ? 'ok' : 'no') + '"><div class="fb-h">' + icon(q.correct ? 'check' : 'x') + (q.correct ? '정답이에요' : '조금 달라요') + '</div>' +
        '<div class="fb-word"><span class="fw-jp">' + esc(w.jp) + '</span><span class="fw-rd">' + esc(w.rd) + '</span></div>' +
        '<div class="fb-ko">' + esc(w.ko) + ' · ' + esc(w.pr) + '</div>' +
        '<div class="fb-meta">' + esc(w.pos) + ' · p.' + w.page + (bigoExtra(w) ? ' · ' + esc(bigoExtra(w)) : '') + '</div>' +
        (q.correct && q.config.type === 'typing' ? '' : '<div class="small dim" style="margin-top:8px">' + (q.correct ? '오답노트에는 담기지 않아요.' : '오답노트에 담고, 다시 볼 날짜를 잡아 뒀어요.') + '</div>') +
        '</div>';
    } else if (q.revealed) {
      feedback = '<div class="feedback no"><div class="fb-h">' + icon('speaker') + '정답</div>' +
        '<div class="fb-word"><span class="fw-jp">' + esc(w.jp) + '</span><span class="fw-rd">' + esc(w.rd) + '</span></div>' +
        '<div class="fb-ko">' + esc(w.ko) + ' · ' + esc(w.pr) + '</div>' +
        '<div class="row" style="margin-top:12px;gap:8px"><button class="btn sm" data-action="quiz-self" data-ok="1">맞았어요</button>' +
        '<button class="btn sm" data-action="quiz-self" data-ok="0">틀렸어요</button></div></div>';
    }

    var html = '<div class="quiz-wrap">' +
      '<div class="spread" style="margin-bottom:8px"><div class="small dim">' + (q.config.type === 'choice' ? '4지선다' : '주관식') + ' · ' + (direction === 'jp2ko' ? '일본어→뜻' : '뜻→일본어') + '</div>' +
      '<button class="btn sm ghost" data-action="quiz-quit">그만두기</button></div>' +
      '<div class="q-progress"><div class="bar"><i style="width:' + pct(q.idx + (q.answered ? 1 : 0), total) + '%"></i></div><span class="qn num">' + (q.idx + 1) + ' / ' + total + '</span></div>' +
      '<div class="q-prompt">' + promptHTML + '</div>' + bodyHTML + feedback +
      (q.answered ? '<div class="quiz-foot"><button class="btn solid" data-action="quiz-next">' + (q.idx + 1 >= total ? '결과 보기' : '다음 문제') + icon('right') + '</button></div>' : '') +
      '</div>';
    $('#screen-quiz').innerHTML = html;
    if (q.config.type === 'typing' && !q.answered && !q.revealed) {
      var inp = $('#quiz-input');
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    }
  }

  function answerChoice(i) {
    var q = State.quiz;
    if (!q || q.answered) return;
    var cur = q.questions[q.idx];
    var picked = cur.choices[i];
    var correct = picked === cur.answer;
    q.picked = i;
    q.correct = correct;
    q.answered = true;
    q.answers.push({ w: cur.w, correct: correct, input: picked });
    Store.logQuiz(cur.w.key, 'choice', correct);
    renderQuizPlay();
  }

  function submitTyping() {
    var q = State.quiz;
    if (!q || q.answered) return;
    var inp = $('#quiz-input');
    if (!inp) return;
    var val = inp.value.trim();
    if (!val) { toast('정답을 입력해 주세요'); return; }
    var cur = q.questions[q.idx];
    var ok = checkTyping(cur.w, val, q.config.direction);
    q.typed = val;
    q.picked = val;
    q.correct = ok;
    q.answered = true;
    q.answers.push({ w: cur.w, correct: ok, input: val });
    Store.logQuiz(cur.w.key, 'typing', ok);
    renderQuizPlay();
  }

  function checkTyping(w, input, direction) {
    var t = normKR(input);
    if (!t) return false;
    if (direction === 'jp2ko') {
      var alts = w.ko.split(/[,/·、]/).map(function (s) {
        return normKR(s.replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, ''));
      }).filter(Boolean);
      return alts.some(function (a) { return a === t || (t.length >= 2 && a.indexOf(t) !== -1); });
    }
    var jp = normJP(w.jp), rd = normJP(w.rd), typed = normJP(input);
    return typed === jp || typed === rd;
  }

  function revealTypingAnswer() {
    var q = State.quiz;
    if (!q || q.answered) return;
    var inp = $('#quiz-input');
    if (inp) q.typed = inp.value;
    q.revealed = true;
    renderQuizPlay();
  }

  function gradeSelf(ok) {
    var q = State.quiz;
    if (!q || q.answered) return;
    var cur = q.questions[q.idx];
    q.correct = !!ok;
    q.answered = true;
    q.answers.push({ w: cur.w, correct: !!ok, input: q.typed || '' });
    Store.logQuiz(cur.w.key, 'typing', !!ok);
    renderQuizPlay();
  }

  function nextQuestion() {
    var q = State.quiz;
    if (!q) return;
    if (q.idx + 1 >= q.questions.length) { finishQuiz(); return; }
    q.idx++;
    q.answered = false;
    q.correct = false;
    q.picked = null;
    q.typed = '';
    q.revealed = false;
    renderQuizPlay();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function finishQuiz() {
    var q = State.quiz;
    if (!q) return;
    q.phase = 'done';
    var correct = q.answers.filter(function (a) { return a.correct; }).length;
    State.quizResult = {
      total: q.answers.length,
      correct: correct,
      wrong: q.answers.filter(function (a) { return !a.correct; }).map(function (a) { return a.w.key; }),
      answers: q.answers,
      config: q.config,
      seconds: Math.max(1, Math.round((Date.now() - q.startedAt) / 1000))
    };
    renderScreen();
  }

  function renderQuizResult() {
    var r = State.quizResult;
    var rate = r.total ? Math.round(r.correct / r.total * 100) : 0;
    var C = 2 * Math.PI * 52;
    var off = C * (1 - rate / 100);
    var html = '<div class="quiz-wrap">' +
      '<div class="result-card"><div class="result-ring"><svg width="120" height="120">' +
      '<circle class="rr-bg" cx="60" cy="60" r="52" fill="none" stroke-width="7"/>' +
      '<circle class="rr-fg" cx="60" cy="60" r="52" fill="none" stroke-width="7" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg>' +
      '<div class="rr-t"><b class="num">' + rate + '%</b><span>' + r.correct + ' / ' + r.total + '</span></div></div>' +
      '<div class="rc-t">' + (rate >= 90 ? '아주 좋아요!' : rate >= 70 ? '잘하고 있어요' : rate >= 40 ? '조금씩 늘고 있어요' : '오늘은 여기까지, 다시 볼게요') + '</div>' +
      '<div class="rc-s">' + (r.seconds >= 60 ? Math.round(r.seconds / 60) + '분' : r.seconds + '초') + ' · ' + (r.config.type === 'choice' ? '4지선다' : '주관식') + ' · ' + (r.config.direction === 'jp2ko' ? '일본어→뜻' : '뜻→일본어') + '</div>' +
      (r.wrong.length ? '<div class="result-list">' + r.answers.map(function (a) {
        return '<div class="result-row"><span class="rg-jp">' + esc(a.w.jp) + '</span>' +
          '<span class="rg-mid"><span class="rg-ko">' + esc(a.w.ko) + '</span><span class="rg-rd">' + esc(a.w.rd) + '</span></span>' +
          icon(a.correct ? 'check' : 'x', a.correct ? 'ok' : 'no') + '</div>';
      }).join('') + '</div>' : '<div class="small muted" style="margin-top:10px">전부 맞았어요. 오답노트에 담긴 단어가 없습니다.</div>') +
      '<div class="row" style="margin-top:16px;gap:8px">' +
      (r.wrong.length ? '<button class="btn primary" data-action="quiz-retry">' + icon('refresh') + '틀린 ' + r.wrong.length + '개 다시</button>' : '') +
      '<button class="btn" data-action="quiz-new">' + icon('cards') + '새 퀴즈</button></div>' +
      '</div></div>';
    $('#screen-quiz').innerHTML = html;
  }

  function quitQuiz() {
    confirmModal('퀴즈를 그만둘까요?', '지금까지 푼 문제의 기록은 저장돼요.', '그만두기').then(function (ok) {
      if (ok) { State.quiz = null; State.quizResult = null; renderScreen(); }
    });
  }

  function retryQuiz() {
    var r = State.quizResult;
    if (!r || !r.wrong.length) return;
    var words = r.wrong.map(function (k) { return Data.get(k); }).filter(Boolean);
    var cfg = { scope: 'custom', direction: r.config.direction, type: r.config.type, count: words.length, level: 'all' };
    var questions = words.map(function (w) {
      var q = { w: w, choices: null };
      if (cfg.type === 'choice') {
        if (cfg.direction === 'jp2ko') {
          var d = Data.meaningDistractors(w, 3).map(function (x) { return x.ko; });
          q.choices = shuffle([w.ko].concat(d)); q.answer = w.ko;
        } else {
          var pool2 = Data.words.filter(function (x) { return x.key !== w.key && x.jp !== w.jp; });
          var d2 = Data.sample(pool2, 3).map(function (x) { return x.jp; });
          q.choices = shuffle([w.jp].concat(d2)); q.answer = w.jp;
        }
      }
      return q;
    });
    State.quiz = { phase: 'play', questions: questions, idx: 0, answers: [], answered: false, picked: null, typed: '', correct: false, revealed: false, config: cfg, startedAt: Date.now() };
    State.quizResult = null;
    renderScreen();
  }

  /* ========================================================================
     복습·노트
     ====================================================================== */
  function screenReview() {
    var tab = State.review.tab;
    var due = Store.dueList();
    var wrong = Store.wrongList();
    var pn = Store.pageNoteList();
    var wn = Store.wordNoteList();
    var total = Data.words.length;
    var done = Store.progressCount();
    var known = Store.knownCount();
    var qs = Store.quizStats();

    var html = '<div class="rev-stats">' +
      '<div class="stat amber"><div class="st-k">오늘 복습</div><div class="st-v num">' + nf(due.length) + '<small>개</small></div></div>' +
      '<div class="stat coral"><div class="st-k">오답</div><div class="st-v num">' + nf(wrong.length) + '<small>개</small></div></div>' +
      '<div class="stat"><div class="st-k">쪽 메모</div><div class="st-v num">' + nf(pn.length) + '<small>개</small></div></div>' +
      '<div class="stat"><div class="st-k">외운 단어</div><div class="st-v num">' + nf(known) + '<small>개</small></div></div>' +
      '</div>';

    html += '<div class="tabs2" style="margin-top:12px">' +
      ['due|복습', 'wrong|오답노트', 'notes|메모', 'progress|진도'].map(function (x) {
        var p = x.split('|');
        return '<button class="' + (tab === p[0] ? 'on' : '') + '" data-action="rev-tab" data-tab="' + p[0] + '">' + p[1] + '</button>';
      }).join('') + '</div>';

    html += '<div class="review-cols" style="margin-top:14px"><div class="stack">';

    if (tab === 'due') {
      html += '<div class="due-card"><div class="spread"><div><div class="dc-k">간격반복 · 1·3·7·21일</div>' +
        '<div class="dc-n num">' + nf(due.length) + '</div><div class="dc-s">' + (due.length ? '오늘 다시 볼 단어가 기다려요' : '오늘 복습할 단어가 없어요') + '</div></div>' +
        '<button class="btn primary' + (due.length ? '' : '') + '" data-action="start-due"' + (due.length ? '' : ' disabled') + '>' + icon('layers') + '복습 시작</button></div></div>';
      if (due.length) {
        html += '<div class="card pad" style="margin-top:12px"><div class="card-hd" style="padding:0 0 6px"><span class="t">복습 대기</span><span class="s">' + due.length + '개</span></div><div class="wlist">';
        due.slice(0, 30).forEach(function (d) {
          var w = Data.get(d.key);
          if (!w) return;
          html += '<button class="wrow2" data-action="open-word" data-key="' + w.key + '" style="width:100%;text-align:left">' +
            '<span class="w2-jp">' + esc(w.jp) + '</span>' +
            '<span class="w2-mid"><span class="w2-ko">' + esc(w.ko) + '</span><span class="w2-rd">' + esc(w.rd) + ' · ' + (d.step || 0) + '/4</span></span>' +
            '<span class="w2-cnt">' + dueLabel(d.due) + '</span></button>';
        });
        html += '</div>' + (due.length > 30 ? '<div class="small dim" style="margin-top:8px">앞의 30개만 보여요. 복습을 시작하면 전체가 나와요.</div>' : '') + '</div>';
      }
      html += '<div class="card pad" style="margin-top:12px"><div class="spread"><div><div class="small dim">오늘 배운 단어</div><div style="font-size:var(--fs-17);font-weight:700;margin-top:2px">' + nf(Store.todayStats().seen) + '개</div></div>' +
        '<button class="btn sm" data-action="go" data-nav="words">단어장</button></div></div>';
    }

    if (tab === 'wrong') {
      html += '<div class="card pad"><div class="spread"><div><div class="small dim">틀린 단어 모음</div><div style="font-size:var(--fs-17);font-weight:700;margin-top:2px">' + nf(wrong.length) + '개</div></div>' +
        '<div class="row" style="gap:6px">' + (wrong.length ? '<button class="btn sm primary" data-action="start-wrong-quiz">' + icon('cards') + '다시 풀기</button><button class="btn sm ghost" data-action="clear-all-wrong">비우기</button>' : '') + '</div></div>';
      if (!wrong.length) {
        html += '<div class="empty" style="margin-top:12px"><b>오답이 없어요</b>퀴즈에서 틀린 단어가 여기에 모여요.</div>';
      } else {
        html += '<div class="wlist" style="margin-top:8px">';
        wrong.forEach(function (x) {
          var w = Data.get(x.key);
          if (!w) return;
          html += '<div class="wrow2">' +
            '<button class="w2-jp" data-action="open-word" data-key="' + w.key + '" style="font-family:var(--font-jp)">' + esc(w.jp) + '</button>' +
            '<button class="w2-mid" data-action="open-word" data-key="' + w.key + '" style="text-align:left">' +
            '<span class="w2-ko">' + esc(w.ko) + '</span><span class="w2-rd">' + esc(w.rd) + ' · p.' + w.page + '</span></button>' +
            '<span class="w2-cnt num">' + x.count + '회</span>' +
            '<button class="icon-btn" data-action="clear-wrong" data-key="' + w.key + '" aria-label="오답에서 지우기">' + icon('x') + '</button>' +
            '</div>';
        });
        html += '</div>';
      }
      html += '</div>';
    }

    if (tab === 'notes') {
      html += '<div class="card pad"><div class="card-hd" style="padding:0 0 4px"><span class="t">쪽 메모</span><span class="s">' + pn.length + '개</span></div>';
      if (!pn.length) {
        html += '<div class="empty" style="margin-top:10px"><b>쪽 메모가 없어요</b>단어 상세에서 p.쪽 메모를 남겨 보세요.</div>';
      } else {
        pn.forEach(function (n) {
          var bookLabel = n.book === 'vol1-1' ? '1-1권' : n.book === 'vol1-2' ? '1-2권' : '1-3권';
          html += '<div class="note-item"><div class="ni-h"><span class="ni-k">' + bookLabel + ' · p.' + n.page + ' · ' + timeAgo(n.updated) + '</span>' +
            (State.review.editing === n.key ? '' : '<span class="row" style="gap:4px"><button class="btn sm ghost" data-action="edit-page-note2" data-key="' + n.key + '">고치기</button></span>') + '</div>';
          if (State.review.editing === n.key) {
            html += '<div class="note-editor"><textarea id="page-note-input">' + esc(n.body) + '</textarea>' +
              '<div class="ne-foot"><button class="btn sm ghost" data-action="cancel-page-note">취소</button>' +
              '<button class="btn sm primary" data-action="save-page-note" data-book="' + esc(n.book) + '" data-page="' + n.page + '">저장</button></div></div>';
          } else {
            html += '<div class="ni-b clamp">' + esc(n.body) + '</div>';
          }
          html += '</div>';
        });
      }
      html += '</div>';

      html += '<div class="card pad" style="margin-top:12px"><div class="card-hd" style="padding:0 0 4px"><span class="t">단어 메모</span><span class="s">' + wn.length + '개</span></div>';
      if (!wn.length) {
        html += '<div class="empty" style="margin-top:10px"><b>단어 메모가 없어요</b>단어 상세의 메모 버튼으로 남길 수 있어요.</div>';
      } else {
        wn.forEach(function (n) {
          var w = Data.get(n.key);
          if (!w) return;
          html += '<div class="note-item"><div class="ni-h"><span class="ni-k"><b class="serif" style="font-size:var(--fs-13);color:var(--text)">' + esc(w.jp) + '</b> ' + esc(w.ko) + ' · ' + timeAgo(n.updated) + '</span>' +
            '<button class="btn sm ghost" data-action="open-note-word" data-key="' + w.key + '">열기</button></div>' +
            '<div class="ni-b">' + esc(n.body) + '</div></div>';
        });
      }
      html += '</div>';
    }

    if (tab === 'progress') {
      html += '<div class="card pad"><div class="card-hd" style="padding:0 0 8px"><span class="t">전체 진도</span><span class="s num">' + nf(done) + ' / ' + nf(total) + '</span></div>' +
        '<div class="bar"><i style="width:' + pct(done, total) + '%"></i></div>' +
        '<div class="row small dim" style="margin-top:10px;gap:14px">' +
        '<span>외움 <b style="color:var(--sage)">' + nf(known) + '</b></span>' +
        '<span class="small dim">퀴즈 정답률 <b style="color:var(--accent)">' + qs.rate + '%</b></span>' +
        '<span class="small dim">총 ' + nf(qs.total) + '문제</span></div>' +
        '<div class="jindo-list" style="margin-top:14px">';
      Data.books.forEach(function (b) {
        var ws = Data.words.filter(function (w) { return w.book === b.id; });
        var d = ws.filter(function (w) { return Store.getProgress(w.key); }).length;
        html += '<div class="jindo-row"><div class="jr-top"><span>' + b.label + ' · ' + b.sub + '</span><span class="jr-n num">' + nf(d) + ' / ' + nf(b.count) + '</span></div>' +
          '<div class="bar"><i style="width:' + pct(d, b.count) + '%"></i></div></div>';
      });
      html += '</div></div>';

      html += '<div class="card pad" style="margin-top:12px"><div class="card-hd" style="padding:0 0 8px"><span class="t">급수별</span></div><div class="jindo-list">';
      Data.levelCounts().forEach(function (l) {
        var ws = Data.words.filter(function (w) { return w.lv === l.id; });
        var d = ws.filter(function (w) { return Store.getProgress(w.key); }).length;
        html += '<div class="jindo-row"><div class="jr-top"><span>' + l.label + ' <span class="dim">' + l.desc + '</span></span><span class="jr-n num">' + nf(d) + ' / ' + nf(l.count) + '</span></div>' +
          '<div class="bar"><i style="width:' + pct(d, l.count) + '%"></i></div></div>';
      });
      html += '</div></div>';
    }

    html += '</div><div class="stack">';
    /* 오른쪽: 간격반복 설명 + 최근 메모 */
    html += '<div class="card pad"><div class="card-hd" style="padding:0 0 6px"><span class="t">복습 간격</span><span class="s">SRS</span></div>' +
      '<div class="level-list" style="margin-top:2px">' +
      [['1일', '처음 본 다음 날'], ['3일', '두 번째 복습'], ['7일', '일주일 뒤'], ['21일', '장기 기억']].map(function (x, i) {
        return '<div class="level-row"><span class="lv"><b>' + x[0] + '</b></span><span class="small muted" style="flex:1">' + x[1] + '</span>' +
          '<span class="badge ' + (i === 3 ? 'sage' : '') + '">' + (i + 1) + '단계</span></div>';
      }).join('') + '</div>' +
      '<div class="small dim" style="margin-top:8px">맞히면 다음 간격으로, 틀리면 다시 오늘로 돌아와요.</div></div>';

    html += '<div class="card pad"><div class="card-hd" style="padding:0 0 6px"><span class="t">최근 메모</span><span class="s">' + (pn.length + wn.length) + '개</span></div>';
    var recentNotes = pn.slice(0, 3).map(function (n) { return { k: 'p.' + n.page, b: n.body, at: n.updated }; })
      .concat(wn.slice(0, 3).map(function (n) {
        var w = Data.get(n.key);
        return { k: w ? w.jp : '', b: n.body, at: n.updated };
      }))
      .sort(function (a, b) { return (b.at || '').localeCompare(a.at || ''); }).slice(0, 4);
    if (!recentNotes.length) {
      html += '<div class="small dim" style="margin-top:6px">아직 메모가 없어요.</div>';
    } else {
      recentNotes.forEach(function (n) {
        html += '<div class="note-item"><div class="ni-k">' + esc(n.k) + '</div><div class="ni-b clamp">' + esc(n.b) + '</div></div>';
      });
    }
    html += '</div>';

    html += '</div></div>';
    $('#screen-review').innerHTML = html;
  }

  /* ========================================================================
     전체·설정
     ====================================================================== */
  function screenMore() {
    var s = Store.settings();
    var info = Store.syncInfo();
    var cfg = window.JP_CONFIG || {};
    var total = Data.words.length;
    var done = Store.progressCount();
    var qs = Store.quizStats();

    var html = '<div class="more-cols"><div class="stack">';

    /* 계정·동기화 */
    html += '<div class="auth-card"><div class="ac-top">' + icon(SB.signedIn ? 'cloud' : 'lock') +
      '<div><div class="ac-t">계정 · 동기화</div><div class="ac-s">' + (info.state === 'cloud' ? '폰·PC 기록이 이어지고 있어요' : info.state === 'syncing' ? '동기화 중…' : info.state === 'error' ? '동기화에 문제가 있어요' : SB.configured ? '로그인하면 기록이 이어져요' : '지금은 이 기기에만 저장돼요') + '</div></div></div>';

    html += '<div class="ac-body">';
    if (!SB.configured) {
      html += '<div class="small muted" style="line-height:1.6">Supabase 주소와 anon key를 넣으면 이메일 매직링크 로그인과 폰↔PC 동기화가 켜져요. 그전까지는 이 브라우저에만 저장되는 <b>데모 모드</b>로 안전하게 쓸 수 있어요.</div>' +
        '<div class="code" style="margin-top:10px">// js/config.js\nwindow.JP_CONFIG = {\n  supabaseUrl: "https://…supabase.co",\n  supabaseAnonKey: "…"\n};</div>' +
        '<div class="ac-note">설정 방법과 SQL 스키마는 폴더의 README.md · supabase-schema.sql에 있어요.</div>';
    } else if (!SB.signedIn) {
      html += '<div class="field"><label for="email-input">이메일</label>' +
        '<input id="email-input" type="email" inputmode="email" autocomplete="email" placeholder="rudsud5123@gmail.com" value="' + esc(State.loginSent) + '"></div>' +
        '<div class="auth-actions"><button class="btn primary" data-action="send-magic-link">' + icon('arrow-right') + '매직링크 받기</button></div>' +
        '<div class="ac-note">비밀번호가 없어요. 메일로 온 링크를 누르면 로그인됩니다. 처음이면 계정도 함께 만들어져요.</div>';
    } else {
      var email = SB.email() || '로그인됨';
      html += '<div class="signed"><div class="avatar">' + esc(email.charAt(0).toUpperCase()) + '</div>' +
        '<div class="sg-m"><div class="sg-e">' + esc(email) + '</div><div class="sg-s">' + (info.state === 'cloud' ? '마지막 동기화 ' + timeAgo(info.lastSync) : info.state === 'syncing' ? '동기화 중…' : info.error ? esc(info.error) : '대기 중') + '</div></div></div>' +
        '<div class="auth-actions"><button class="btn" data-action="sync-now">' + icon('refresh') + '지금 동기화</button>' +
        '<button class="btn ghost" data-action="sign-out">로그아웃</button></div>';
    }
    html += '</div></div>';

    /* 화면 */
    html += '<div class="card pad"><div class="card-hd" style="padding:0 0 4px"><span class="t">화면</span></div>' +
      '<div class="setting-row"><div><div class="sr-k">테마</div><div class="sr-s">웜 다크모드는 어두운 방에서 눈부심이 적어요</div></div>' +
      '<div class="sr-r"><div class="seg small" style="width:auto">' +
      [['dark', '다크'], ['light', '라이트'], ['auto', '자동']].map(function (t) {
        return '<button class="' + (s.theme === t[0] ? 'on' : '') + '" data-action="set-theme" data-mode="' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '</div></div></div>' +
      '<div class="setting-row"><div><div class="sr-k">글자 크기</div><div class="sr-s">단어가 크게 보여요</div></div>' +
      '<div class="sr-r"><div class="seg small" style="width:auto">' +
      [['sm', '작게'], ['md', '보통'], ['lg', '크게']].map(function (t) {
        return '<button class="' + ((s.size || 'md') === t[0] ? 'on' : '') + '" data-action="set-size" data-size="' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '</div></div></div>' +
      '</div>';

    /* 학습 */
    html += '<div class="card pad"><div class="card-hd" style="padding:0 0 4px"><span class="t">학습</span></div>' +
      '<div class="setting-row"><div><div class="sr-k">하루 목표</div><div class="sr-s">오늘 본 단어 기준이에요</div></div>' +
      '<div class="sr-r"><div class="seg small" style="width:auto">' +
      [10, 20, 30, 50].map(function (n) {
        return '<button class="' + ((s.goal || 20) === n ? 'on' : '') + '" data-action="set-goal" data-goal="' + n + '">' + n + '</button>';
      }).join('') + '</div></div></div>' +
      '<div class="setting-row"><div><div class="sr-k">학습한 단어</div><div class="sr-s">전체 ' + nf(total) + '개 중</div></div><div class="sr-r num">' + nf(done) + '</div></div>' +
      '<div class="setting-row"><div><div class="sr-k">퀴즈 정답률</div><div class="sr-s">총 ' + nf(qs.total) + '문제</div></div><div class="sr-r num">' + qs.rate + '%</div></div>' +
      '</div>';

    /* 데이터 */
    html += '<div class="card pad"><div class="card-hd" style="padding:0 0 4px"><span class="t">데이터</span><span class="s">이 기기 기록</span></div>' +
      '<div class="data-actions" style="margin-top:8px">' +
      '<button class="btn sm" data-action="export">' + icon('download') + '백업 내보내기</button>' +
      '<button class="btn sm" data-action="import">' + icon('upload') + '백업 가져오기</button>' +
      '<button class="btn sm danger" data-action="reset">' + icon('trash') + '전체 초기화</button>' +
      '</div>' +
      '<div class="ac-note">진도·북마크·오답·메모를 JSON 한 파일로 보관해요. 다른 기기에서 가져오면 그대로 이어집니다.</div>' +
      '</div>';

    html += '</div><div class="stack">';

    /* 교재 현황 */
    var ksum3 = (window.AppKumon && AppKumon.summary) ? AppKumon.summary() : { total: 0, today: 0, matched: 0, custom: 0 };
    html += '<div class="card pad"><div class="card-hd" style="padding:0 0 8px"><span class="t">교재 현황</span><span class="s">1~6권 사용 중</span></div>' +
      '<button class="kv kv-btn" data-action="go" data-nav="words"><span>1-1·1-2·1-3권 단어</span><b class="num">10,341개 · 사용 중</b></button>' +
      '<button class="kv kv-btn" data-action="go" data-nav="kumon"><span>구몬 단어장</span><b>기록 ' + nf(ksum3.total) + '개 · 오늘 ' + nf(ksum3.today) + '개 · 열기</b></button>' +
      '<button class="kv kv-btn" data-action="go" data-nav="grammar"><span>2권 문법</span><b>161항목 · 381문항 · 열기</b></button>' +
      '<button class="kv kv-btn" data-action="go" data-nav="kanji"><span>3권 한자</span><b>2,209자 · 퀴즈 168 · 열기</b></button>' +
      '<button class="kv kv-btn" data-action="go" data-nav="dokhae"><span>4권 독해</span><b>240편 · 669문항 · 열기</b></button>' +
      '<button class="kv kv-btn" data-action="go" data-nav="cheonghae"><span>5권 청해</span><b>276문항 · 음원 74 · 열기</b></button>' +
      '<button class="kv kv-btn" data-action="go" data-nav="hoehwa"><span>6권 회화</span><b>38상황 · 패턴 76 · 열기</b></button>' +
      '<div class="ac-note">모든 책이 같은 화면 구조로 연결되어 있어요. 교재 본문은 공개 파일에 넣지 않고 로그인 뒤 서버에서 받아 옵니다.</div></div>';

    /* 정보 */
    html += '<div class="card pad"><div class="card-hd" style="padding:0 0 8px"><span class="t">앱 정보</span></div>' +
      '<div class="kv"><span>버전</span><b>' + esc(cfg.appVersion || '1.3.0 (구몬 단어장)') + '</b></div>' +
      '<div class="kv"><span>단어 출처</span><b>분류별 단어장 1-1~1-3</b></div>' +
      '<div class="kv"><span>문법·한자·독해·청해·회화</span><b>2~6권 수록</b></div>' +
      '<div class="kv"><span>급수 기준</span><b>교재 권·분류 표기</b></div>' +
      '<div class="footer-note" style="margin-top:10px">급수는 교재 구성(1-1권 N5·N4·N3 / 1-2권 N2 / 1-3권 N1)과 분류명의 N표기를 기준으로 붙였어요. 1-1권의 기초 분류는 N5, JLPT 기출 구간은 N4, 이후 확장은 N3로 추정했습니다.<br><br>' +
      '개인 메모·예문·오답은 공개 파일에 들어가지 않아요. 로그인 기록은 Supabase RLS로 본인만 읽고 쓸 수 있어요. 공개 배포에서는 교재 파일(단어·문법·한자)도 빼고, 로그인한 뒤 서버에서만 받아옵니다.</div>' +
      '</div>';

    html += '</div></div>';
    $('#screen-more').innerHTML = html;
  }

  function applyType(size) {
    document.documentElement.setAttribute('data-type', size || 'md');
  }

  function syncThemeButton() {
    var actual = Store.applyTheme(Store.settings().theme);
    var use = actual === 'dark' ? 'moon' : 'sun';
    ['#tb-theme', '.side-foot [data-action="toggle-theme"]'].forEach(function (sel) {
      var b = $(sel);
      if (b) b.innerHTML = '<svg class="ic"><use href="#i-' + use + '"/></svg>';
    });
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', actual === 'dark' ? '#100F0D' : '#FAF6EE');
  }

  function toggleTheme() {
    var actual = document.documentElement.getAttribute('data-theme');
    Store.setTheme(actual === 'dark' ? 'light' : 'dark');
    syncThemeButton();
    if (State.screen === 'more') renderScreen();
  }

  /* ---------- 로그인/동기화 ---------- */
  async function sendMagicLink() {
    var input = $('#email-input');
    var email = input ? input.value.trim() : '';
    if (!email || email.indexOf('@') === -1) { toast('이메일 주소를 확인해 주세요'); return; }
    try {
      State.busy = true;
      await Store.login(email);
      State.loginSent = email;
      toast('메일함에서 로그인 링크를 눌러 주세요');
      renderScreen();
    } catch (e) {
      toast('보내지 못했어요 · ' + (e.message || '오류'));
    } finally { State.busy = false; }
  }

  async function syncNow() {
    if (!SB.signedIn) { toast('먼저 로그인해 주세요'); return; }
    try {
      await Store.syncNow();
      updateSyncUI(); renderScreen();
      toast('동기화했어요');
    } catch (e) {
      toast('동기화 실패 · ' + (e.message || '오류'));
    }
  }

  /* ---------- 데이터 ---------- */
  function exportData() {
    try {
      var text = Store.exportJSON();
      var blob = new Blob([text], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '일본어-공부-백업-' + todayStr() + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      toast('백업 파일을 내려받았어요');
    } catch (e) { toast('내보내지 못했어요'); }
  }

  function pickImport() {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = function () {
      var f = input.files && input.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          Store.importJSON(String(reader.result));
          State.selected = null;
          renderAll();
          toast('백업을 가져왔어요');
        } catch (e) {
          toast('가져오지 못했어요 · ' + (e.message || '형식 오류'));
        }
      };
      reader.readAsText(f);
    };
    input.click();
  }

  function openReadme() { toast('README.md와 supabase-schema.sql을 확인해 주세요'); }

  /* ========================================================================
     플래시카드 / 복습
     ====================================================================== */
  function openFlash(deck, opts) {
    if (!deck || !deck.length) { toast('보여줄 단어가 없어요'); return; }
    State.flash = { deck: deck.slice(), idx: 0, revealed: false, mode: (opts && opts.mode) || 'browse', title: (opts && opts.title) || '플래시카드' };
    $('#overlay').hidden = false;
    document.body.style.overflow = 'hidden';
    renderFlash();
  }

  function renderFlash() {
    var f = State.flash;
    if (!f) return;
    var w = f.deck[f.idx];
    if (!w) { closeFlash(); return; }
    var p = Store.getProgress(w.key);
    var html = '<div class="fc-top"><div><div class="fc-t">' + esc(f.title) + '</div>' +
      '<div class="fc-c num">' + (f.idx + 1) + ' / ' + f.deck.length + '</div></div>' +
      '<button class="icon-btn" data-action="fc-close" aria-label="닫기">' + icon('x') + '</button></div>' +
      '<div class="fc-stage"><div class="fc-card tap" data-action="fc-flip">' +
      '<div class="fc-k">No. ' + w.num + ' · ' + esc(w.lv) + ' · p.' + w.page + '</div>' +
      '<div class="fc-jp">' + esc(w.jp) + '</div>' +
      '<div class="fc-rd">' + esc(w.rd) + '</div>' +
      (f.revealed ?
        '<div class="fc-divider"></div><div class="fc-ko">' + esc(w.ko) + '</div><div class="fc-pr">' + esc(w.pr) + '</div>' +
        (w.bigo ? '<div class="fc-bigo">' + esc(w.bigo) + '</div>' : '') :
        '<div class="fc-hint">카드를 눌러 뜻 보기</div>') +
      '</div></div>' +
      '<div class="fc-foot">' +
      (f.mode === 'review' ? '<div class="fc-grades">' +
        '<button class="btn g1" data-action="fc-grade" data-grade="good">기억해요<small>' + (p && p.due ? '다음 ' + p.due : '') + '</small></button>' +
        '<button class="btn g2" data-action="fc-grade" data-grade="hard">애매해요<small>내일 다시</small></button>' +
        '<button class="btn g3" data-action="fc-grade" data-grade="again">몰라요<small>다시 오늘</small></button></div>' :
        '<div class="row" style="gap:8px"><button class="btn wide" data-action="fc-flip">' + icon('refresh') + (f.revealed ? '가리기' : '뜻 보기') + '</button>' +
        '<button class="btn wide primary" data-action="fc-grade" data-grade="good">' + icon('check') + '외움 표시</button></div>') +
      '<div class="fc-nav"><button class="btn sm" data-action="fc-prev">' + icon('left') + '이전</button>' +
      '<button class="btn sm ghost" data-action="speak" data-text="' + esc(w.jp) + '">' + icon('speaker') + '발음</button>' +
      '<button class="btn sm" data-action="fc-next">다음' + icon('right') + '</button></div>' +
      '</div>';
    $('#overlay').innerHTML = html;
  }

  function flashFlip() {
    if (!State.flash) return;
    State.flash.revealed = !State.flash.revealed;
    renderFlash();
  }

  function flashNext(dir) {
    var f = State.flash;
    if (!f) return;
    var next = f.idx + dir;
    if (next < 0 || next >= f.deck.length) return;
    f.idx = next; f.revealed = false;
    renderFlash();
  }

  function flashGrade(grade) {
    var f = State.flash;
    if (!f) return;
    var w = f.deck[f.idx];
    Store.mark(w.key, grade);
    Store.seen(w.key);
    if (f.idx >= f.deck.length - 1) {
      closeFlash();
      toast(f.mode === 'review' ? '오늘 복습 마쳤어요!' : '플래시카드 끝까지 봤어요');
      renderScreen();
      return;
    }
    f.idx++; f.revealed = false;
    renderFlash();
  }

  function closeFlash() {
    $('#overlay').hidden = true;
    $('#overlay').innerHTML = '';
    State.flash = null;
    document.body.style.overflow = '';
  }

  function startDueReview() {
    var due = Store.dueList();
    var words = due.map(function (d) { return Data.get(d.key); }).filter(Boolean);
    if (!words.length) { toast('오늘 복습할 단어가 없어요'); return; }
    openFlash(words, { title: '오늘의 복습 · ' + words.length + '개', mode: 'review' });
  }

  function startWrongQuiz() {
    var keys = Store.wrongList().map(function (x) { return x.key; });
    var words = keys.map(function (k) { return Data.get(k); }).filter(Boolean);
    if (!words.length) { toast('오답이 없어요'); return; }
    var questions = words.slice(0, 30).map(function (w) {
      var d = Data.meaningDistractors(w, 3).map(function (x) { return x.ko; });
      return { w: w, choices: shuffle([w.ko].concat(d)), answer: w.ko };
    });
    State.quiz = { phase: 'play', questions: questions, idx: 0, answers: [], answered: false, picked: null, typed: '', correct: false, revealed: false, config: { scope: 'wrong', direction: 'jp2ko', type: 'choice', count: questions.length, level: 'all' }, startedAt: Date.now() };
    State.quizResult = null;
    go('quiz');
  }

  /* ========================================================================
     모달 / 토스트
     ====================================================================== */
  function confirmModal(title, body, okLabel) {
    return new Promise(function (resolve) {
      var m = $('#modal');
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

  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }

  /* ---------- 시작 ---------- */
  /* 구몬 단어장(js/kumon.js)이 단어 상세·시트·토스트를 함께 쓰도록 작은 연결점만 열어 둡니다 */
  window.JPApp = {
    selectWord: selectWord,
    openSheet: openSheet,
    closeSheet: closeSheet,
    toast: toast,
    confirmModal: confirmModal,
    go: go,
    updateChrome: updateChrome
  };

  document.addEventListener('DOMContentLoaded', boot);
  if (document.readyState !== 'loading') boot();
})();
