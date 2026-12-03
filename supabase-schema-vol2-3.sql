-- ============================================================================
--  일본어 공부 웹앱 · 2권 문법 / 3권 한자 스키마 (2026-12-04)
--  ---------------------------------------------------------------------------
--  실행: Supabase 대시보드 → SQL Editor → 이 파일 전체 붙여넣고 Run
--  (기존 supabase-schema.sql 을 먼저 실행한 프로젝트에 이어서 실행합니다)
--
--  보안 원칙
--   · grammar_* · kanji_* 는 교재 본문입니다. authenticated 역할만 select,
--     anon 은 전부 revoke → 로그인 전에는 한 줄도 조회되지 않습니다.
--   · 학습 진도·북마크·메모·퀴즈 기록은 기존 progress / bookmarks / word_notes
--     테이블을 그대로 쓰고, book 값만 'vol2-grammar' · 'vol3-kanji' 로 나눕니다.
--     (num 은 문법 항목 id 1~161, 한자 번호 1~2209 — integer 범위 안)
--     기존 RLS 정책(auth.uid() = user_id)이 그대로 적용되므로 추가 정책은 필요 없고,
--     앱은 단어 집계에서 'vol1-' 접두사만 셉니다.
--   · service_role 키는 가져오기 작업에만 쓰고 앱에는 넣지 마세요.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. 2권 문법
-- ---------------------------------------------------------------------------
create table if not exists public.grammar_sets (
  set_id     text primary key,               -- stage-0, mini-quiz, mock-N1 ...
  title      text not null,
  pages      jsonb not null default '[]',    -- [32]
  item_count integer,                        -- 세트 문항 수
  ord        integer                         -- 책 순서
);

create table if not exists public.grammar_items (
  item_id    integer primary key,            -- 1 ~ 161
  title      text not null,
  stage      text,                           -- '0단계 토대' ...
  levels     jsonb not null default '[]',    -- ["N5"] / ["N3","N2"] / []
  tags       jsonb not null default '[]',    -- ["기출 빈출 ★★★"] ...
  pages      jsonb not null default '[]',    -- [44, 45]
  connection text,                           -- 규칙 상자에서 뽑은 접속 설명
  meaning    text,                           -- 첫 규칙·문단 요약
  examples   jsonb not null default '[]',    -- [{jp,reading_ko,ko}]
  blocks     jsonb not null default '[]'     -- heading/paragraph/rule/warn/tip/table/list/example/checklist
);

create table if not exists public.grammar_questions (
  id          text primary key,              -- 'stage-0#1'
  set_id      text references public.grammar_sets (set_id) on delete cascade,
  num         integer not null,
  type        text not null check (type in ('form_choice', 'sentence_ordering', 'text_grammar')),
  section     text,
  question    text,
  passage     text,                          -- text_grammar 지문
  choices     jsonb not null default '[]',
  star_piece  text,                          -- sentence_ordering ★ 조각
  answer_index integer not null,             -- 1부터 시작하는 정답 번호
  answer_text text,
  explanation text,
  page        integer
);

create index if not exists grammar_items_stage_idx  on public.grammar_items (stage);
create index if not exists grammar_questions_set_idx on public.grammar_questions (set_id, num);

comment on table public.grammar_items     is '2권 문법 학습 항목 161개 (본문 blocks JSONB)';
comment on table public.grammar_questions is '2권 문법 확인문제 381문항 (answer_index는 1-based)';

-- ---------------------------------------------------------------------------
-- 2. 3권 한자
-- ---------------------------------------------------------------------------
create table if not exists public.kanji_entries (
  num           integer primary key,         -- 1 ~ 2209
  level         text,                        -- N5/N4/N3/N2/N1/N1 추가
  level_num     integer,
  kanji         text not null,
  strokes       integer,
  on_reading    text,                        -- 음독 (on은 SQL 예약어라 on_reading)
  kun_reading   text,                        -- 훈독
  meaning       text,
  word          text,                        -- 대표 단어
  word_reading  text,
  word_meaning  text,
  caution       text,
  shape         text,                        -- 모양 분해
  radical       text,
  radical_name  text,
  radical_text  text,
  self_radical  text,                        -- 자체부수일 때
  hint          text,                        -- 유추
  page          integer
);

create table if not exists public.kanji_quizzes (
  id             text primary key,           -- 'appendix4-reading#1'
  set_id         text,
  level          text,
  num            integer not null,
  type           text not null check (type in ('recall', 'multiple_choice')),
  kind           text,                       -- 읽기/표기, 단어의 성립 ...
  question       text,
  choices        jsonb not null default '[]',
  answer_index   integer,                    -- multiple_choice · 1-based
  answer_text    text,
  answer_reading text,
  answer_meaning text,
  answer_word    text,
  explanation    text,
  page           integer
);

create table if not exists public.kanji_radicals (
  num     integer primary key,               -- 강희부수 1 ~ 214
  radical text not null,
  name    text,
  page    integer
);

create table if not exists public.kanji_jukujikun (
  num     integer primary key,               -- 1 ~ 40
  word    text not null,
  reading text,
  meaning text,
  page    integer
);

create index if not exists kanji_entries_level_idx   on public.kanji_entries (level);
create index if not exists kanji_entries_radical_idx on public.kanji_entries (radical);
create index if not exists kanji_quizzes_set_idx     on public.kanji_quizzes (set_id, num);

comment on table public.kanji_entries is '3권 한자 2,209자 (음훈·부수·모양·유추·대표단어)';
comment on table public.kanji_quizzes is '3권 부록 퀴즈 168문항';

-- ---------------------------------------------------------------------------
-- 3. RLS — 로그인 사용자만 읽기
-- ---------------------------------------------------------------------------
alter table public.grammar_sets      enable row level security;
alter table public.grammar_items     enable row level security;
alter table public.grammar_questions enable row level security;
alter table public.kanji_entries     enable row level security;
alter table public.kanji_quizzes     enable row level security;
alter table public.kanji_radicals    enable row level security;
alter table public.kanji_jukujikun   enable row level security;

drop policy if exists "grammar_sets_select_authenticated"      on public.grammar_sets;
drop policy if exists "grammar_items_select_authenticated"     on public.grammar_items;
drop policy if exists "grammar_questions_select_authenticated" on public.grammar_questions;
drop policy if exists "kanji_entries_select_authenticated"     on public.kanji_entries;
drop policy if exists "kanji_quizzes_select_authenticated"     on public.kanji_quizzes;
drop policy if exists "kanji_radicals_select_authenticated"    on public.kanji_radicals;
drop policy if exists "kanji_jukujikun_select_authenticated"   on public.kanji_jukujikun;

create policy "grammar_sets_select_authenticated"
  on public.grammar_sets for select to authenticated using (true);
create policy "grammar_items_select_authenticated"
  on public.grammar_items for select to authenticated using (true);
create policy "grammar_questions_select_authenticated"
  on public.grammar_questions for select to authenticated using (true);
create policy "kanji_entries_select_authenticated"
  on public.kanji_entries for select to authenticated using (true);
create policy "kanji_quizzes_select_authenticated"
  on public.kanji_quizzes for select to authenticated using (true);
create policy "kanji_radicals_select_authenticated"
  on public.kanji_radicals for select to authenticated using (true);
create policy "kanji_jukujikun_select_authenticated"
  on public.kanji_jukujikun for select to authenticated using (true);

revoke all on public.grammar_sets      from anon;
revoke all on public.grammar_items     from anon;
revoke all on public.grammar_questions from anon;
revoke all on public.kanji_entries     from anon;
revoke all on public.kanji_quizzes     from anon;
revoke all on public.kanji_radicals    from anon;
revoke all on public.kanji_jukujikun   from anon;

grant select on public.grammar_sets      to authenticated;
grant select on public.grammar_items     to authenticated;
grant select on public.grammar_questions to authenticated;
grant select on public.kanji_entries     to authenticated;
grant select on public.kanji_quizzes     to authenticated;
grant select on public.kanji_radicals    to authenticated;
grant select on public.kanji_jukujikun   to authenticated;

-- ---------------------------------------------------------------------------
-- 4. 기존 학습 기록 테이블 확인 (2·3권은 book 접두사로 구분)
-- ---------------------------------------------------------------------------
-- progress.book / bookmarks.book / word_notes.book 에 아래 값이 그대로 들어갑니다.
--   'vol2-grammar' + num(1~161)   → 2권 문법 항목
--   'vol3-kanji'   + num(1~2209)  → 3권 한자
-- 기존 RLS(auth.uid() = user_id)가 적용되므로 새 정책은 필요 없습니다.
create index if not exists progress_book_idx  on public.progress  (user_id, book);
create index if not exists bookmarks_book_idx on public.bookmarks (user_id, book);
create index if not exists word_notes_book_idx on public.word_notes (user_id, book);

-- ---------------------------------------------------------------------------
-- 5. 가져온 뒤 확인용
-- ---------------------------------------------------------------------------
-- select count(*) from public.grammar_items;      -- 161
-- select count(*) from public.grammar_questions;  -- 381
-- select count(*) from public.grammar_sets;       -- 34
-- select count(*) from public.kanji_entries;      -- 2209
-- select level, count(*) from public.kanji_entries group by level order by count(*) desc;
-- select count(*) from public.kanji_quizzes;      -- 168
-- select count(*) from public.kanji_radicals;     -- 214
-- select count(*) from public.kanji_jukujikun;    -- 40
--
-- anon 키로는 조회되지 않아야 합니다(빈 배열 또는 권한 오류).
