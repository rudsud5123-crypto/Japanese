-- ============================================================================
--  일본어 공부 웹앱 · Supabase 스키마 (2026-12-03)
--  ---------------------------------------------------------------------------
--  실행: Supabase 대시보드 → SQL Editor → 이 파일 전체 붙여넣고 Run
--
--  보안 원칙
--   · words       : 교재 단어(공개 가능한 학습 데이터). 로그인 사용자만 읽기.
--   · progress 등 : 개인 기록. RLS로 본인 행(user_id = auth.uid())만 읽기/쓰기.
--   · service_role 키는 서버/가져오기 작업에만 쓰고 앱에는 넣지 마세요.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. 교재 단어 (읽기 전용)
-- ---------------------------------------------------------------------------
create table if not exists public.words (
  book      text        not null,              -- vol1-1 / vol1-2 / vol1-3
  num       integer     not null,              -- 1 ~ 10341
  jp        text        not null,
  rd        text,
  pr        text,                              -- 한글 발음
  ko        text,
  bigo      text,                              -- 책의 비고(품사·읽기 안내)
  pos       text,
  category  text,
  page      integer,
  level     text,                              -- N5 ~ N1 (교재 기준)
  primary key (book, num)
);

create index if not exists words_num_idx   on public.words (num);
create index if not exists words_book_idx  on public.words (book);
create index if not exists words_level_idx on public.words (level);
create index if not exists words_page_idx  on public.words (book, page);

comment on table public.words is '분류별 단어장 1-1·1-2·1-3권 10,341개 (읽기 전용)';

-- ---------------------------------------------------------------------------
-- 2. 개인 학습 기록
-- ---------------------------------------------------------------------------
create table if not exists public.progress (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  book       text        not null,
  num        integer     not null,
  status     text        not null default 'learning'
                         check (status in ('learning', 'review', 'known')),
  step       smallint    not null default 0,   -- 간격반복 단계 0~4 (1·3·7·21일)
  due_at     date,
  seen       integer     not null default 0,
  correct    integer     not null default 0,
  wrong      integer     not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, book, num)
);
create index if not exists progress_due_idx on public.progress (user_id, due_at);

create table if not exists public.bookmarks (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  book       text        not null,
  num        integer     not null,
  created_at timestamptz not null default now(),
  primary key (user_id, book, num)
);

-- 쪽별 메모
create table if not exists public.notes (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  book       text        not null,
  page       integer     not null,
  body       text        not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, book, page)
);

-- 단어별 메모
create table if not exists public.word_notes (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  book       text        not null,
  num        integer     not null,
  body       text        not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, book, num)
);

-- 퀴즈 로그 (오답노트 재료)
create table if not exists public.quiz_log (
  id         text        primary key,
  user_id    uuid        not null references auth.users (id) on delete cascade,
  book       text        not null,
  num        integer     not null,
  mode       text        not null default 'choice',  -- choice / typing / manual
  correct    boolean     not null default false,
  created_at timestamptz not null default now()
);
create index if not exists quiz_log_user_time_idx on public.quiz_log (user_id, created_at desc);
create index if not exists quiz_log_user_word_idx on public.quiz_log (user_id, book, num);

-- 화면 설정(기기 공통 값만: 하루 목표)
create table if not exists public.settings (
  user_id    uuid        primary key references auth.users (id) on delete cascade,
  goal       integer     not null default 20,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 3. RLS (행 수준 보안)
-- ---------------------------------------------------------------------------
alter table public.words      enable row level security;
alter table public.progress   enable row level security;
alter table public.bookmarks  enable row level security;
alter table public.notes      enable row level security;
alter table public.word_notes enable row level security;
alter table public.quiz_log   enable row level security;
alter table public.settings   enable row level security;

-- 교재 단어: 로그인한 사용자만 읽기 (익명 키로는 조회 불가)
drop policy if exists "words_select_authenticated" on public.words;
create policy "words_select_authenticated"
  on public.words for select
  to authenticated
  using (true);

revoke all on public.words from anon;
grant select on public.words to authenticated;

-- 개인 기록: 본인 행만 (select/insert/update/delete)
drop policy if exists "progress_own" on public.progress;
create policy "progress_own" on public.progress
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "bookmarks_own" on public.bookmarks;
create policy "bookmarks_own" on public.bookmarks
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "notes_own" on public.notes;
create policy "notes_own" on public.notes
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "word_notes_own" on public.word_notes;
create policy "word_notes_own" on public.word_notes
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "quiz_log_own" on public.quiz_log;
create policy "quiz_log_own" on public.quiz_log
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "settings_own" on public.settings;
create policy "settings_own" on public.settings
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

revoke all on public.progress   from anon;
revoke all on public.bookmarks  from anon;
revoke all on public.notes      from anon;
revoke all on public.word_notes from anon;
revoke all on public.quiz_log   from anon;
revoke all on public.settings   from anon;

grant select, insert, update, delete on public.progress   to authenticated;
grant select, insert, update, delete on public.bookmarks  to authenticated;
grant select, insert, update, delete on public.notes      to authenticated;
grant select, insert, update, delete on public.word_notes to authenticated;
grant select, insert, update, delete on public.quiz_log   to authenticated;
grant select, insert, update, delete on public.settings   to authenticated;

-- ---------------------------------------------------------------------------
-- 4. 처음 로그인한 사용자에게 설정 행 만들기
-- ---------------------------------------------------------------------------
create or replace function public.jp_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.settings (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_jp on auth.users;
create trigger on_auth_user_created_jp
  after insert on auth.users
  for each row execute function public.jp_handle_new_user();

-- ---------------------------------------------------------------------------
-- 5. 단어 데이터 확인용
-- ---------------------------------------------------------------------------
-- select count(*) from public.words;                       -- 10,341 이어야 함
-- select book, count(*) from public.words group by book;   -- 2716 / 2916 / 4709
