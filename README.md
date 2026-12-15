# 일본어 공부 · 통합 웹앱 (1~6권: 단어 · 문법 · 한자 · 독해 · 청해 · 회화)

경녕 님이 확정한 **②안** — 폰에서는 앱처럼, PC에서는 사이드바 + 2단 화면으로 쓰는
반응형 학습 웹앱입니다.

- **단어장** 1-1·1-2·1-3권 **10,341개** — 검색·필터·플래시카드·퀴즈·오답노트·복습(간격반복)·북마크·쪽/단어 메모·진도
- **2권 문법** 학습 항목 **161개** + 확인문제 **381문항** — 단계·급수·태그 필터, `blocks` 본문 렌더링, 세트별 채점·해설
- **3권 한자** **2,209자** + 부록 퀴즈 **168문항** + 강희부수 **214** + 숙자훈 **40** — 음훈·부수·획수·모양·유추, 급수/부수 필터, 부록 열람
- **4권 독해** 지문 **240편**(본편 190 · 보충 36 · 모의 14) + 문제 **669문항** — 급수/유형 필터, 지문·표, 문장별 해석, 즉시 채점·해설, 안내 14쪽
- **5권 청해** 문제 **276문항**(본편 180 · 모의 56 · 바로 풀기 40) + 딕테이션 20 · 발화 집중 6 · 공식 예제 6 — 음원 74개(보통/느린), 대본·해석·해설 토글, TTS
- **6권 회화** 상황 **38개**(대화 313줄 · 패턴 76 · 말하기 테스트 114) — 후리가나·해석 토글, 음원/TTS, 교체 연습, 경어 실전, 부록 14

- 로그인 전: `localStorage` 데모 모드 (이 브라우저에만 저장)
- 로그인 후: Supabase 매직링크 → 폰·PC·아이패드가 같은 기록을 봄 (RLS로 본인만)
- **교재 본문은 로그인 뒤에만** 내려받습니다. 4·5·6권은 비로그인 상태에서 데이터를 아예 요청하지 않고 매직링크 카드만 보여 줍니다.

```
japanese-web-app/
├─ index.html
├─ css/
│  ├─ app.css              화면 스타일 (웜 다크 / 라이트, 폰·PC 반응형)
│  ├─ vol2-3.css           2권 문법 · 3권 한자 화면 스타일
│  └─ vol4-6.css           4권 독해 · 5권 청해 · 6권 회화 화면 스타일
├─ js/
│  ├─ config.js            Supabase URL·anon key (비워 두면 데모 모드)
│  ├─ config.example.js    설정 예시
│  ├─ supabase.js          매직링크 로그인·세션·REST·Storage 서명 URL 클라이언트 (SDK 불필요)
│  ├─ store.js             localStorage 저장 + Supabase 동기화 엔진
│  ├─ data.js              단어 로딩·색인·검색·급수/품사 분류
│  ├─ data-vol2.js         2권 문법 로딩·색인·검색 (GrammarData)
│  ├─ data-vol3.js         3권 한자 로딩·색인·검색 (KanjiData)
│  ├─ data-vol4.js         4권 독해 로딩·색인·검색 (DokhaeData)
│  ├─ data-vol5.js         5권 청해 로딩·색인 (CheonghaeData)
│  ├─ data-vol6.js         6권 회화 로딩·색인 (HoehwaData)
│  ├─ app-vol2-3.js        문법·한자 화면·퀴즈·부록 (App23)
│  ├─ app-vol4-6.js        독해·청해·회화 화면·퀴즈·오디오 (App46)
│  └─ app.js               라우팅·단어 화면·퀴즈·복습·플래시카드
├─ data/                   교재 데이터 (배포 시 제외, .gitignore)
│  ├─ words-all.json
│  ├─ vol2-munbeop.json / vol3-hanja.json
│  ├─ vol4-dokhae.json / vol5-cheonghae.json / vol6-hoehwa.json
│  ├─ audio/vol5/*.mp3 (74) · audio/vol6/*.mp3 (7)
│  └─ *_*.csv              Supabase 가져오기용
├─ supabase-schema.sql         단어·개인 기록 테이블 + RLS
├─ supabase-schema-vol2-3.sql  2권 문법·3권 한자 테이블 + RLS
├─ supabase-schema-vol4-6.sql  4·5·6권 테이블 + RLS + Storage 버킷
└─ dev/
   ├─ export_words_csv.py
   ├─ export_vol2_3_csv.py
   ├─ export_vol4_6_csv.py
   ├─ verify.py / verify-flows.py / verify-extra.py
   ├─ verify-vol2-3.py     2·3권 검증 + 스크린샷
   └─ verify-vol4-6.py     4·5·6권 검증 + 스크린샷
```

## 1. 바로 실행

```bash
cd japanese-web-app
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080
```

Supabase를 아직 연결하지 않아도 위 명령만으로 UI·단어 10,341개·문법 161항목·한자 2,209자·
독해 240편·청해 276문항·회화 38상황까지 전부 체험할 수 있어요. (`file://`로 열면 JSON을 읽지 못하므로 꼭 로컬 서버로 여세요.)

## 2. 화면

**폰 (390 기준)** — 하단 5탭은 그대로: 홈 / 단어장 / 퀴즈 / 복습·노트 / 전체·설정.
교재는 **단어장 화면 위의 교재 전환 바(단어 · 문법 · 한자 · 독해 · 청해 · 회화)** 로 오갑니다.
같은 바로 어느 교재 화면에서도 단어장으로 돌아옵니다. 홈의 ‘교재’ 카드와 ‘바로가기’(6개),
전체·설정의 ‘교재 현황’에서도 바로 열 수 있어요.

| 탭 | 내용 |
|---|---|
| 홈 | 오늘의 목표 링, 복습·오답·북마크 바로가기, 급수별 진도, 이어서 학습, 최근 본 단어, 교재 2~6권 |
| 단어장 | 1-1/1-2/1-3권 전환, Part(분류) 고르기, 급수·품사·북마크·오답 필터, 검색, 단어 상세 바텀시트, 플래시카드 |
| 구몬 단어장 | 구몬에서 만난 단어 기록 — 입력하면 기존 10,341개에서 자동 매칭(1-1권 #379 · 41쪽), 같은 단어는 만남만 누적, 없는 단어는 구몬 전용으로 저장, 호수·날짜·상태·구분 필터, 뜻 가리기(복습 모드) |
| 문법 2권 | 항목/확인문제 탭, 단계(select)·급수·태그 필터, 검색, 항목 상세(blocks 본문·쪽번호), 34개 세트 퀴즈·채점·해설 |
| 한자 3권 | 급수·부수 필터, 검색(한자·음독·훈독·뜻·대표단어·획수·쪽), 상세(음훈·부수·모양·유추·주의), 부록(퀴즈 168·부수 214·숙자훈 40) |
| 독해 4권 | 본편/모의고사/보충/안내·부록 탭, 급수·유형 필터, 지문·표, 문장별 해석 토글, 4지선다 즉시 채점·해설, 문항 묶어 풀기 |
| 청해 5권 | 본편/모의고사/바로 풀기/딕테이션/발화 집중/공식 예제 탭, 음원 보통·느린 속도, 대본·해석·해설 토글, TTS, 빈칸 받아쓰기 |
| 회화 6권 | 상황 38 목록(파트·급수), 대화 + 후리가나·해석 토글, 음원/TTS, 핵심 패턴·교체 연습·섀도잉·어휘·팁·모범 답·말하기 테스트·문화 노트, 경어 실전, 부록 |
| 퀴즈 | 범위 · 급수 · 방향 · 방식(4지선다/주관식) · 10·20·30문항 |
| 복습·노트 | 오늘 복습(SRS 1·3·7·21일), 오답노트, 쪽 메모·단어 메모, 진도 |
| 전체·설정 | 계정/동기화, 테마(다크·라이트·자동), 글자 크기, 하루 목표, 백업 내보내기/가져오기/초기화, 교재 현황 |

**PC (1000px 이상)** — 좌측 사이드바: 홈 · 단어장 · **구몬 단어장** · 문법 2권 · 한자 3권 · **독해 4권 · 청해 5권 · 회화 6권** · 퀴즈 · 복습·노트 · 전체·설정.
모든 교재가 **목록 + 상세 2단**으로, 목록에서 고르면 오른쪽에 상세가 고정(sticky)됩니다.

폰에서는 5탭을 그대로 두고 **홈 상단 바로가기 · 홈 구몬 배너 · 단어장 상단 배너 · 전체·설정의 교재 현황**에서 구몬 단어장으로 들어갑니다.

### 구몬 단어장 (2026-12-15)

구몬 일본어를 공부하면서 매일 모르는 단어·새로 배운 단어를 기록하는 화면입니다.
기존 교재 단어장(1-1~1-3권 10,341개)과 겹치는 단어가 많아서, **입력한 단어가 몇 권 몇 번인지 바로 보여 주고**
교재 데이터(`words`)는 읽기 전용으로만 참조합니다.

- **입력**: 표기(食べる) · 읽기(たべる) · 뜻(먹다) 어느 쪽으로도 찾습니다.
  후보는 표기 완전일치 → 읽기 완전일치 → 뜻 완전일치 → 앞부분 → 부분일치 순으로 최대 12개.
- **후보 카드**: `1-1권 #379 · 41쪽` 같은 권·번호·쪽 배지와 발음·뜻 미리보기. 이미 기록한 단어면 `이미 기록 · 3번째`.
- **고르면**: 교재 단어는 `matched_book` / `matched_num` 참조만 저장하고, 같은 단어를 다시 만나면
  새 행을 만들지 않고 `kumon_encounters` 에 만남 한 줄 + `encounter_count` 증가(‘이미 기록된 단어예요 · N번째 만남!’).
- **교재에 없으면**: ‘구몬 전용 새 단어’ 폼(표기·읽기·뜻·메모)으로 저장합니다.
- **목록**: 구분(교재 매칭/구몬 전용) · 상태(모르는 단어·익히는 중·외움) · 날짜(오늘/7일/30일) · 호수(단계) 필터,
  **뜻 가리기(복습 모드)**, 상세 시트에서 상태 변경·메모·만남 기록·‘기존 단어장에서 보기’.
- **저장**: 데모는 `localStorage(jpweb.kumon.v1)`, 로그인하면 Supabase `kumon_words` · `kumon_encounters`
  (RLS: `auth.uid() = user_id` 인 본인 행만).

### 4권 독해

- 목록: 본편 190 · 모의고사 14 · 보충 36 탭, 급수(N5~N1·공통) 칩, 유형(select), 검색(제목·본문·해석·문항)
- 상세: 지문 문단, 표(`tables`) 가로 스크롤, 읽기 안내·조건 상자, **문장별 해석 토글**(`translations`),
  문항 카드(4지선다 즉시 채점 + 해설 + 쪽), 북마크·진도·메모
- 문항 묶어 풀기: 지문 하나(2~3문항) 또는 현재 조건 30문항까지, 진행률·정답률·틀린 문항 다시 풀기
- 안내·부록 14쪽: 아코디언으로 펼치며 표까지 열람

### 5권 청해

- 목록: 본편 180 · 모의고사 56 · 바로 풀기 40, 급수 칩, 검색(문항·대본·해석)
- 상세: 보통 속도(`audio`) / 느린 속도(`audio_slow`) 재생, 음원이 없으면 **대본 듣기(TTS)**,
  대본(화자 구분)·해석·해설 접기/펼치기, 공유 대본 안내(`shared_script`), 즉시 채점·해설
- 딕테이션 20: 빈칸 문장 + 힌트 → 입력해 채점, ‘정답’ 버튼으로 전체 문장·출처 확인
- 발화 집중 6(그림 상황 설명 + 3지선다) · 공식 예제 6(상황·질문·4지선다·대본)

### 6권 회화

- 목록: 38상황, 파트(Part 1~5)·급수 필터, 검색(상황·대화·패턴·표현)
- 상세: 목표, 대화(화자·일본어·후리가나·해석, 줄별 듣기), 음원(1~7상황)/전체 TTS,
  핵심 패턴 + 예문, 교체 연습, 섀도잉 포인트, 어휘(눌러서 듣기), 팁, 모범 답 예시,
  말하기 테스트(모범 답 보기 → 말했어요/더 연습), 문화 노트, 북마크·진도·메모
- 경어 실전(Part 6): 존경어·겸양어·정중어 표, 동사 변환표 등 `blocks` 렌더링
- 부록 14: 활용법·비교표·틀리기 쉬운 표현·패턴 색인·38상황 진도표

### 2권 문법

- 목록: 단계(`stage`) 35종 · 급수(`levels`, 없으면 ‘공통’) · 태그 · 검색(제목·접속·요약·본문·표·예문)
- 상세: `blocks[]` 를 원본 구조대로 — `heading`, `paragraph`, `rule`(접속·규칙), `warn`(주의), `tip`(팁),
  `table`(가로 스크롤 표), `list`, `example`(일본어/읽는 법/뜻), `checklist`
- 확인문제: 세트 34개(단계별 연습 0~6 · 부록·기출 · N1 마무리 · 심화 · 모의고사 · 레벨업 · 바로 풀기)
  - `form_choice` 형식 판단 · `sentence_ordering` ★ 자리 고르기 · `text_grammar` 지문 표시
  - `answer_index` 는 **1부터 시작** → 화면에서 0-based로 바꿔 채점, 정답·`explanation`·쪽 표시
  - 세트별 최고 기록은 이 기기에 남고, 항목의 북마크·진도·메모는 계정에 동기화

### 3권 한자

- 목록: 급수(N5 103 · N4 183 · N3 345 · N2 355 · N1 317 · N1 추가 906) · 부수(214) · 검색
- 상세: `kanji`, `strokes`, `radical/radical_name/radical_text`, `self_radical`(자체부수), `on`, `kun`,
  `meaning`, `word/word_reading/word_meaning`, `caution`, `shape`, `hint`, `page`
- 부록: `appendix4-reading`(recall 90) · `appendix7-real`(읽기/표기 56) · `appendix7-extended`(유형 확장 16) ·
  `appendix3-counters`(숫자·조수사 6) + 강희부수 214 표 + 숙자훈 40 표
- recall 문제는 읽기(히라가나)·뜻을 적고 채점, 모르면 ‘정답 보기 → 맞았어요/틀렸어요’

## 3. 데이터·보안 원칙

1. **개인 메모·오답·진도는 공개 번들에 들어가지 않습니다.**
   - 프런트엔드 코드에는 개인 데이터가 없습니다. 모두 `localStorage` 또는 Supabase에만 있습니다.
   - 교재 파일(`data/words-all.json`, `data/vol2-munbeop.json` ~ `data/vol6-hoehwa.json`, `data/audio/`, CSV)은
     `.gitignore`로 공개 저장소에서 제외합니다.
2. **교재 데이터도 로그인 뒤에만.** 공개 배포에서는 로컬 파일을 빼고, 앱이 Supabase
   `words` / `grammar_*` / `kanji_*` / `dokhae_*` / `cheonghae_*` / `hoehwa_*` 테이블에서 로그인 후 내려받습니다(anon 키로는 조회 불가).
   - 4·5·6권 로더는 `SB.configured && !SB.signedIn` 이고 localhost가 아니면 **파일을 요청하지 않고 바로 매직링크 카드**를 보여 줍니다.
3. **Supabase RLS.**
   - 교재 테이블(`words`, `grammar_*`, `kanji_*`, `dokhae_*`, `cheonghae_*`, `hoehwa_*`)은 `authenticated` 역할만 select, `anon`은 revoke.
   - `progress`·`bookmarks`·`notes`·`word_notes`·`quiz_log`·`settings` 는 `auth.uid() = user_id`인 행만 CRUD.
   - 구몬 단어장 `kumon_words`·`kumon_encounters` 도 `auth.uid() = user_id` 인 본인 행만 CRUD, `anon` 은 revoke.
     교재 `words` 는 수정하지 않고 `matched_book`·`matched_num` 으로만 참조합니다.
4. **4·5·6권 학습 기록은 기존 테이블을 그대로 씁니다.** `book` 값만 `'vol4-dokhae'` / `'vol5-cheonghae'` / `'vol6-hoehwa'`
   로 나누고 `num` 에 지문 id(1~240)·청해 문항 순번(1~276)·회화 상황 번호(1~38)를 넣습니다.
   기존 RLS가 그대로 적용되고, 앱의 단어 집계는 `'vol1-'` 접두사만 세므로 숫자가 섞이지 않습니다.
5. **음원은 비공개 Storage 버킷** `japanese-audio`(`vol5/*.mp3` 74, `vol6/*.mp3` 7)에 두고,
   로그인 토큰으로 서명 URL(1시간) 또는 Blob 으로만 재생합니다. 공개 URL·공개 버킷은 쓰지 않습니다.
6. **anon key는 공개 키**입니다(브라우저 번들에 들어가는 것이 정상). 실제 보호는 RLS가 합니다.
   `service_role` 키는 절대 `js/config.js`나 저장소에 넣지 마세요.

## 4. Supabase 연결 (5~15분)

1. <https://supabase.com> → **New project** (리전: Northeast Asia(Seoul) 권장)
2. **Authentication → Providers → Email** 이 켜져 있는지 확인 (매직링크 기본)
   - **Authentication → URL Configuration**의 `Site URL`과 `Redirect URLs`에 배포 주소를 넣습니다.
     예: `https://jp.example.pages.dev` (로컬 테스트는 `http://localhost:8080`)
3. **SQL Editor**에서 `supabase-schema.sql` 전체 실행
4. 이어서 **`supabase-schema-vol2-3.sql`** 전체 실행 (2·3권 테이블 + RLS)
5. 이어서 **`supabase-schema-vol4-6.sql`** 전체 실행 (4·5·6권 테이블 + RLS + `japanese-audio` 버킷)
6. 이어서 **`supabase-schema-kumon.sql`** 전체 실행 (구몬 단어장 `kumon_words`·`kumon_encounters` + RLS, anon 전부 차단)
7. **Project Settings → API**의 `Project URL`과 `anon public` 키를 `js/config.js`에 입력

```js
window.JP_CONFIG = {
  supabaseUrl: "https://abcd1234.supabase.co",
  supabaseAnonKey: "eyJhbGciOi...",
  appVersion: "1.3.0 (구몬 단어장)"
};
```

8. 앱을 새로 고침 → **전체·설정 → 계정·동기화**에서 이메일을 넣고 `매직링크 받기`
9. 메일의 링크를 누르면 앱으로 돌아오며 로그인됩니다. (처음이면 계정 자동 생성)
   - 링크를 연 브라우저에 로그인됩니다. 폰과 PC에서 각각 한 번씩 링크를 눌러 주세요.
9. **첫 로그인 뒤에는 회원가입을 닫아 두세요.** Authentication → Providers → Email의
   `Allow new users to sign up`을 끄면 경녕 님 계정만 남습니다.

로그인하면 이 기기의 데모 기록이 **자동으로 계정에 합쳐집니다**(같은 항목은 더 최근 기록이 남음).
이후 폰에서 본 진도·메모가 PC에서 **화면으로 돌아오면 바로**, 화면을 보는 동안에는
45초마다 따라옵니다. 저장은 즉시 서버로 올라갑니다.

## 5. 교재 데이터 올리기 (배포용)

### 5-1. 단어 10,341개

```bash
cd japanese-web-app
python3 dev/export_words_csv.py     # data/words.csv 생성
```

- Supabase 대시보드 → **Table Editor → words → Import data → CSV 업로드**
- 넣은 뒤 확인: `select count(*) from public.words;` → **10341**

### 5-2. 2권 문법 · 3권 한자

```bash
python3 dev/export_vol2_3_csv.py    # data/grammar_*.csv, data/kanji_*.csv 생성
```

| CSV | 테이블 | 행 |
|---|---|---|
| `grammar_sets.csv` | `grammar_sets` | 34 |
| `grammar_items.csv` | `grammar_items` | 161 |
| `grammar_questions.csv` | `grammar_questions` | 381 |
| `kanji_entries.csv` | `kanji_entries` | 2,209 |
| `kanji_quizzes.csv` | `kanji_quizzes` | 168 |
| `kanji_radicals.csv` | `kanji_radicals` | 214 |
| `kanji_jukujikun.csv` | `kanji_jukujikun` | 40 |

- Table Editor에서 표를 하나씩 열고 **Import data → CSV 업로드**.
- 목록/객체 컬럼(`levels`, `tags`, `pages`, `examples`, `blocks`, `choices`)은 **jsonb**이며
  CSV 안에 JSON 문자열로 들어 있습니다.
- 넣은 뒤 확인:

```sql
select count(*) from public.grammar_items;      -- 161
select count(*) from public.grammar_questions;  -- 381
select count(*) from public.kanji_entries;      -- 2209
select count(*) from public.kanji_quizzes;      -- 168
```

> 로컬 데모만 쓸 때는 이 과정이 필요 없습니다(`data/*.json` 사용).
> 공개 저장소에는 이 JSON/CSV를 절대 올리지 마세요.

### 5-3. 4권 독해 · 5권 청해 · 6권 회화

```bash
python3 dev/export_vol4_6_csv.py    # data/dokhae_*.csv, cheonghae_*.csv, hoehwa_*.csv
```

| CSV | 테이블 | 행 |
|---|---|---|
| `dokhae_passages.csv` | `dokhae_passages` | 240 |
| `dokhae_questions.csv` | `dokhae_questions` | 669 |
| `dokhae_guides.csv` | `dokhae_guides` | 14 |
| `cheonghae_questions.csv` | `cheonghae_questions` | 276 |
| `cheonghae_extras.csv` | `cheonghae_extras` | 32 (딕테이션 20 + 발화 6 + 예제 6) |
| `hoehwa_situations.csv` | `hoehwa_situations` | 38 |
| `hoehwa_extras.csv` | `hoehwa_extras` | 15 (경어 1 + 부록 14) |

- 스크립트가 **모든 테이블의 PK 중복 0건**과 JSON 왕복을 스스로 검증하고, 실패하면 멈춥니다.
- 목록/객체 컬럼(`pages`, `passage`, `tables`, `translations`, `choices`, `script_lines`,
  `dialogue`, `patterns`, `substitution`, `vocab`, `model_answer`, `speaking_test`, `blocks`)은 **jsonb**이고 CSV 안에 JSON 문자열로 들어 있습니다.
- 넣은 뒤 확인:

```sql
select count(*) from public.dokhae_passages;       -- 240
select count(*) from public.dokhae_questions;      -- 669
select count(*) from public.cheonghae_questions;   -- 276
select count(*) from public.hoehwa_situations;     -- 38
select count(*) from public.hoehwa_extras;         -- 15
```

### 5-4. 음원 81개 (비공개 버킷)

1. **Storage → New bucket** → 이름 `japanese-audio` · **Public bucket 끄기**
   (`supabase-schema-vol4-6.sql`이 버킷 생성과 `authenticated` select 정책을 넣습니다)
2. `data/audio/vol5/` 의 mp3 74개를 버킷의 `vol5/` 폴더로 업로드
3. `data/audio/vol6/` 의 mp3 7개를 버킷의 `vol6/` 폴더로 업로드
4. 확인: `select count(*) from storage.objects where bucket_id = 'japanese-audio';` → **81**

파일명은 앱이 JSON의 `audio` / `audio_slow` 값 그대로 찾습니다(예: `vol5/n1-01.mp3`, `vol5/n1-01-slow.mp3`, `vol6/sit01.mp3`).

## 6. 배포

- **Cloudflare Pages** 권장: 비공개 저장소 연결 → 빌드 없음(정적) → 출력 디렉터리 `japanese-web-app`.
- 배포 시 `data/` 의 교재 파일은 올리지 않습니다(`.gitignore`에 포함). 그러면 앱은
  로그인 후 Supabase에서 단어·문법·한자를 받아옵니다.
- GitHub Pages를 쓸 경우 저장소가 공개되므로 **교재 데이터 파일을 반드시 제외**하고,
  `js/config.js`의 anon key만 노출되게 하세요(RLS가 보호).
- 배포 주소를 Supabase **Authentication → URL Configuration → Redirect URLs**에 추가해야
  매직링크가 돌아옵니다.

## 7. 구현 메모

- **검색(단어)**: 한자/히라가나(가타카나 자동 변환)/한글 발음/뜻/초성(ㄱㅈ→가족)/번호/p.쪽.
- **검색(문법)**: 제목·단계·태그·접속 설명·요약 + 모든 `blocks` 본문(표·예문 포함). 띄어쓰기 무시.
- **검색(한자)**: 한자·음독(가타카나/히라가나 모두)·훈독·뜻·대표단어·부수·획수·번호·쪽.
- **간격반복**: 기억해요 → 1·3·7·21일 / 애매해요 → 내일 / 몰라요 → 오늘 다시. 4단계면 `외움`.
- **문법·한자 진도**: 같은 간격반복을 `vol2-grammar` / `vol3-kanji` 키로 저장하고,
  북마크·메모도 같은 엔진으로 동기화합니다.
- **세트 최고 기록**: 세트를 다시 풀어 더 잘 나오면 그 기록으로 갱신(이 기기 저장, 백업에 포함).
- **검색(독해)**: 제목·급수·유형·본문·문장별 해석·문항·쪽. 띄어쓰기 무시.
- **검색(청해)**: 문항·보기·대본·해석·해설·번호·쪽.
- **검색(회화)**: 상황 제목·목표·파트·대화·패턴·교체 연습·어휘·말하기 테스트.
- **독해 유형 정보 정리**: 일부 보충·모의 지문은 `type_info` 자리에 답·조건 메모가 들어 있어
  답이 목록에 새지 않도록 `explanation`(답)과 `condition`(조건·제한 시간)으로 옮겨 저장합니다.
- **오디오**: 로그인 상태면 `japanese-audio` 버킷의 서명 URL(1시간 캐시) → 실패하면 Blob URL,
  로컬 개발이면 `data/audio/<vol>/<파일>`. 음원이 없는 문항·상황은 대본/대화를 TTS(ja-JP)로 읽습니다.
- **독해·청해 퀴즈**: 보기를 누르면 바로 채점하고 해설을 펼칩니다(스크롤 유지).
  묶어 풀기는 최대 30문항, 결과에서 틀린 문항만 다시 풀 수 있습니다.
- **회화 말하기 테스트**: ‘모범 답 보기’ 후 ‘말했어요 / 더 연습’으로 자기 채점하면 그 상황의
  진도(간격반복)에 반영됩니다.
- **발음**: 브라우저 음성합성(ja-JP). 기기에 일본어 음성이 없으면 재생되지 않을 수 있습니다.
- **구몬 매칭**: 검색어를 가타카나→히라가나 정규화 후 `words` 색인(표기·읽기·뜻)과 대조합니다.
  동점이면 권·번호 순. 한 번 고른 단어는 `localStorage` 에 즉시 저장하고, 로그인 상태면
  `kumon_words` upsert(`on_conflict=id`) + `kumon_encounters` insert 로 밀어 올립니다.
  당겨올 때는 `updated_at` 이 더 최근인 행이 이기고, 이 기기에서만 만든 행은 서버에 없으면 올립니다.
- **확장**: 화면은 `NAV` + 데이터 로더 + 화면 모듈 구조입니다. 새 교재는 `data-volN.js` +
  `App46` 화면 + `NAV` 항목 + 스키마/CSV 만 더하면 같은 패턴으로 붙습니다.

## 8. 검증 기록

로컬 서버 + Playwright로 직접 확인했습니다(스크린샷은 `dev/shots/`, 2·3권은
`downloads/japanese/vol2_6/screenshots/`).

```bash
python3 dev/verify.py          # 단어장 폰 390×844 · PC 1280×800 기본 흐름
python3 dev/verify-flows.py    # 필터·Part·퀴즈 범위·플래시카드·딥링크
python3 dev/verify-extra.py    # 메모·백업·Supabase 연동(모의 서버)
python3 dev/verify-vol2-3.py   # 문법·한자·부록·비로그인 차단 + 스크린샷
python3 dev/verify-vol4-6.py   # 독해·청해·회화·음원·딕테이션·말하기·비로그인 차단 + 스크린샷
```

2026-12-15 **구몬 단어장** 검증: 로컬 서버 + Playwright로 46개 항목 통과(콘솔·페이지 에러 0) —
입력→교재 매칭(`1-1권 #379 · 41쪽`)→기록, 같은 단어 재입력 시 행 추가 없이 `2번째 만남`, 뜻으로 찾기,
교재에 없는 단어 저장, 뜻 가리기, 상세 상태 변경·메모·만남 추가, 필터, 기존 단어장 이동,
기존 탭(홈·단어장·문법·한자·독해·청해·회화·퀴즈·복습·전체) 회귀, 새로고침 유지, 모바일 5탭 유지.
로그인 상태를 흔내 낸 요청 본문이 `kumon_words`·`kumon_encounters` 컬럼과 일치하는지도 확인했고,
비로그인 REST 요청은 HTTP 401(permission denied)로 막힙니다.

| 항목 | 결과 |
|---|---|
| 단어 10,341개 로드 · 검색 · 퀴즈 · 테마 | 유지 |
| 문법 항목 161 · 세트 34 · 문제 381 로드 | 161 / 34 / 381 |
| 문법 상세 blocks(표·규칙·주의·팁·예문) · 쪽 표시 | 렌더 확인 |
| 문법 퀴즈 1-based 정답 변환 | `stage-0#1` 정답 ‘は’(1번 보기) 적중 |
| 문장 조립 ★ · 글의 문법 지문 | 표시·채점 확인 |
| 한자 2,209자 · 급수/부수 필터 · 상세 | 확인 |
| 부록 퀴즈 168(recall·multiple)·부수 214·숙자훈 40 | 확인 |
| 독해 240편(190·14·36) · 문제 669 · 급수/유형 필터 | 240 / 669 |
| 독해 문항 즉시 채점·해설 · 문장별 해석 토글 · 퀴즈 결과 | 확인 |
| 청해 276문항(180·56·40) · 딕테이션 20 · 발화 6 · 예제 6 | 276 / 20 / 6 / 6 |
| 청해 보통/느린 음원 연결(`n1-01.mp3` · `-slow.mp3`, 0.75배) · 대본/해석/해설 토글 | 확인 |
| 회화 38상황 · 대화 313 · 패턴 76 · 말하기 114 | 확인 |
| 회화 후리가나/해석 토글 · 상황 음원(`sit01.mp3`) · 말하기 채점 | 확인 |
| 경어 실전 표 · 부록 14 아코디언 | 확인 |
| 비로그인(교재 파일 없음) → 매직링크 로그인 카드 · 4·5·6권 본문 없음 | 차단 확인 |
| Supabase 행 → 앱 매핑(jsonb·shared_script·model_answer) · Storage 서명 URL 경로 | 확인 |
| 폰 390×844 · PC 1280×800 · 콘솔 오류 | 0 |

`dev/verify-vol4-6.py` 는 위 항목을 **97개 체크**로 확인하고, 스크린샷 27장을
`downloads/japanese/vol2_6/screenshots/v46-*.png` 에 남깁니다(2026-12-04 전부 통과).

비로그인 차단은 세 가지로 나눠 확인합니다.
1. 교재 파일이 하나도 없는 공개 배포 → 홈에 매직링크 카드만
2. 단어는 열리고 4·5·6권 JSON 만 없는 상태 → 각 교재 화면이 로그인 카드, 데이터 `locked`
3. **비 localhost 도메인** + 비로그인 → 4·5·6권 JSON 을 **요청조차 하지 않고** 바로 로그인 카드

## 9. 알려진 한계

- Supabase 미연결 시 기록은 **그 브라우저에만** 남습니다(시크릿 모드 종료 시 사라짐).
- 동기화는 마지막 쓰기 우선(last-write-wins)입니다.
- 주관식 채점은 띄어쓰기·조사 차이를 봐주지만, 동의어 전체를 인정하지는 않습니다.
  (‘정답 보기 → 맞았어요/틀렸어요’로 직접 보정)
- 한자 recall은 읽기를 **히라가나로 입력**해야 채점됩니다(가타카나 입력은 자동 변환).
- 문법·한자 세트 최고 기록은 기기 저장이며 서버 동기화 대상이 아닙니다.
- 교재 전체 데이터 파일을 공개 저장소에 올리지 마세요. 라이선스·비공개 원칙 모두에 걸립니다.
- 홈 화면 앱 설치는 일부러 꺼 두었습니다(`display: browser`). 매직링크는 링크를 연 브라우저에 로그인되므로, 설치 앱과 브라우저의 저장소가 갈라지지 않게 하기 위해서입니다.
