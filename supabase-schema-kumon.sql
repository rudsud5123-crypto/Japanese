-- ============================================================================
--  일본어 공부 웹앱 · 구몬 단어장 스키마 (2026-12-15)
--  ---------------------------------------------------------------------------
--  실행: Supabase 대시보드 → SQL Editor → 이 파일 전체 붙여넣고 Run
--  (기존 supabase-schema.sql · supabase-schema-vol2-3.sql · vol4-6.sql 을
--   먼저 실행한 프로젝트에 이어서 실행합니다)
--
--  보안 원칙
--   · words(교재 1-1~1-3권 10,341개)는 읽기 전용 참조만 합니다.
--     matched_book / matched_num 에 권·번호만 적어 두고, 뜻·읽기는 복제하지 않아
--     교재 데이터가 바뀌어도 구몬 단어장 쪽은 그대로 참조됩니다.
--   · kumon_words · kumon_encounters 는 개인 기록입니다. RLS 로 본인 행
--     (user_id = auth.uid())만 읽기/쓰기/수정/삭제할 수 있습니다.
--     anon 은 전부 revoke → 로그인 전에는 한 줄도 조회되지 않습니다.
--   · service_role 키는 가져오기 작업에만 쓰고 앱에는 넣지 마세요.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. 구몬 단어장 — 단어 한 개 = 행 한 개
-- ---------------------------------------------------------------------------
create table if not exists public.kumon_words (
  id              uuid        primary key default gen_random_uuid(),
  user_id         uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  matched_book    text,                              -- vol1-1 / vol1-2 / vol1-3 (기존 단어장에 있으면)
  matched_num     integer,                           -- 그 권의 단어 번호
  jp              text        not null,              -- 표기 (예: たべる / 食べる)
  rd              text,                              -- 읽기
  ko              text,                              -- 뜻
  stage           text        default '',            -- 구몬 단계·호수 (예: D-45)
  memo            text        default '',
  status          text        not null default 'learning'
                  check (status in ('learning', 'review', 'known')),
  encounter_count integer     not null default 1,
  last_seen_at    date        not null default current_date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table  public.kumon_words is '구몬 단어장 — 사용자가 만난 단어 (기존 words 는 읽기 전용 참조)';
comment on column public.kumon_words.matched_book is '기존 단어장 권 (vol1-1/vol1-2/vol1-3). 구몬 전용 새 단어면 null';
comment on column public.kumon_words.matched_num  is '기존 단어장 번호. 구몬 전용 새 단어면 null';

create index if not exists kumon_words_user_seen_idx
  on public.kumon_words (user_id, last_seen_at desc);
create index if not exists kumon_words_match_idx
  on public.kumon_words (user_id, matched_book, matched_num);
create index if not exists kumon_words_status_idx
  on public.kumon_words (user_id, status);
create index if not exists kumon_words_stage_idx
  on public.kumon_words (user_id, stage);

-- ---------------------------------------------------------------------------
-- 2. 구몬 단어장 — 만남 기록 (같은 단어를 다시 만나면 여기에 한 줄씩 쌓임)
-- ---------------------------------------------------------------------------
create table if not exists public.kumon_encounters (
  id             uuid        primary key default gen_random_uuid(),
  user_id        uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kumon_word_id  uuid        not null references public.kumon_words (id) on delete cascade,
  seen_date      date        not null default current_date,
  stage          text        default '',
  memo           text        default '',
  created_at     timestamptz not null default now()
);

comment on table public.kumon_encounters is '구몬 단어장 — 만남 기록 (단어 1개에 여러 날짜)';

create index if not exists kumon_encounters_user_seen_idx
  on public.kumon_encounters (user_id, seen_date desc);
create index if not exists kumon_encounters_word_idx
  on public.kumon_encounters (kumon_word_id, seen_date desc);

-- ---------------------------------------------------------------------------
-- 3. updated_at 자동 갱신
-- ---------------------------------------------------------------------------
create or replace function public.kumon_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists kumon_words_touch_updated_at on public.kumon_words;
create trigger kumon_words_touch_updated_at
  before update on public.kumon_words
  for each row execute function public.kumon_touch_updated_at();

-- ---------------------------------------------------------------------------
-- 4. RLS — 본인 행만
-- ---------------------------------------------------------------------------
alter table public.kumon_words      enable row level security;
alter table public.kumon_encounters enable row level security;

drop policy if exists "kumon_words_select_own" on public.kumon_words;
create policy "kumon_words_select_own" on public.kumon_words
  for select using (auth.uid() = user_id);

drop policy if exists "kumon_words_insert_own" on public.kumon_words;
create policy "kumon_words_insert_own" on public.kumon_words
  for insert with check (auth.uid() = user_id);

drop policy if exists "kumon_words_update_own" on public.kumon_words;
create policy "kumon_words_update_own" on public.kumon_words
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "kumon_words_delete_own" on public.kumon_words;
create policy "kumon_words_delete_own" on public.kumon_words
  for delete using (auth.uid() = user_id);

drop policy if exists "kumon_encounters_select_own" on public.kumon_encounters;
create policy "kumon_encounters_select_own" on public.kumon_encounters
  for select using (auth.uid() = user_id);

drop policy if exists "kumon_encounters_insert_own" on public.kumon_encounters;
create policy "kumon_encounters_insert_own" on public.kumon_encounters
  for insert with check (auth.uid() = user_id);

drop policy if exists "kumon_encounters_update_own" on public.kumon_encounters;
create policy "kumon_encounters_update_own" on public.kumon_encounters
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "kumon_encounters_delete_own" on public.kumon_encounters;
create policy "kumon_encounters_delete_own" on public.kumon_encounters
  for delete using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 5. 권한 — anon 은 전부 차단, authenticated 만 본인 행
-- ---------------------------------------------------------------------------
revoke all on public.kumon_words      from anon;
revoke all on public.kumon_encounters from anon;

grant select, insert, update, delete on public.kumon_words      to authenticated;
grant select, insert, update, delete on public.kumon_encounters to authenticated;
