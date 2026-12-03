# 일본어 공부 · 통합 웹앱 (1~3권 단어 + 2권 문법 + 3권 한자)

경녕 님이 확정한 **②안** — 폰에서는 앱처럼, PC에서는 사이드바 + 2단 화면으로 쓰는
반응형 학습 웹앱입니다.

- **단어장** 1-1·1-2·1-3권 **10,341개** — 검색·필터·플래시카드·퀴즈·오답노트·복습(간격반복)·북마크·쪽/단어 메모·진도
- **2권 문법** 학습 항목 **161개** + 확인문제 **381문항** — 단계·급수·태그 필터, `blocks` 본문 렌더링, 세트별 채점·해설
- **3권 한자** **2,209자** + 부록 퀴즈 **168문항** + 강희부수 **214** + 숙자훈 **40** — 음훈·부수·획수·모양·유추, 급수/부수 필터, 부록 열람

- 로그인 전: `localStorage` 데모 모드 (이 브라우저에만 저장)
- 로그인 후: Supabase 매직링크 → 폰·PC·아이패드가 같은 기록을 봄 (RLS로 본인만)

```
japanese-web-app/
├─ index.html
├─ css/
│  ├─ app.css              화면 스타일 (웜 다크 / 라이트, 폰·PC 반응형)
│  └─ vol2-3.css           2권 문법 · 3권 한자 화면 스타일
├─ js/
│  ├─ config.js            Supabase URL·anon key (비워 두면 데모 모드)
│  ├─ config.example.js    설정 예시
│  ├─ supabase.js          매직링크 로그인·세션·REST 클라이언트 (SDK 불필요)
│  ├─ store.js             localStorage 저장 + Supabase 동기화 엔진
│  ├─ data.js              단어 로딩·색인·검색·급수/품사 분류
│  ├─ data-vol2.js         2권 문법 로딩·색인·검색 (GrammarData)
│  ├─ data-vol3.js         3권 한자 로딩·색인·검색 (KanjiData)
│  ├─ app-vol2-3.js        문법·한자 화면·퀴즈·부록 (App23)
│  └─ app.js               라우팅·단어 화면·퀴즈·복습·플래시카드
├─ data/                   교재 데이터 (배포 시 제외, .gitignore)
│  ├─ words-all.json
│  ├─ vol2-munbeop.json
│  ├─ vol3-hanja.json
│  └─ *_*.csv              Supabase 가져오기용 (dev/export_vol2_3_csv.py)
├─ supabase-schema.sql         단어·개인 기록 테이블 + RLS
├─ supabase-schema-vol2-3.sql  2권 문법·3권 한자 테이블 + RLS
└─ dev/
   ├─ export_words_csv.py
   ├─ export_vol2_3_csv.py
   ├─ verify.py / verify-flows.py / verify-extra.py
   └─ verify-vol2-3.py     2·3권 검증 + 스크린샷
```

## 1. 바로 실행

```bash
cd japanese-web-app
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080
```

Supabase를 아직 연결하지 않아도 위 명령만으로 UI·단어 10,341개·문법 161항목·한자 2,209자·퀴즈까지
전부 체험할 수 있어요. (`file://`로 열면 JSON을 읽지 못하므로 꼭 로컬 서버로 여세요.)

## 2. 화면

**폰 (390 기준)** — 하단 5탭은 그대로: 홈 / 단어장 / 퀴즈 / 복습·노트 / 전체·설정.
문법·한자는 **단어장 화면 위의 교재 전환 바(단어 · 문법 · 한자)** 로 오갑니다.
같은 바로 문법/한자 화면에서도 단어장으로 돌아옵니다. 홈의 ‘교재’ 카드와
전체·설정의 ‘교재 현황’에서도 바로 열 수 있어요.

| 탭 | 내용 |
|---|---|
| 홈 | 오늘의 목표 링(오늘 본 단어/목표), 복습·오답·북마크 바로가기, 급수별 진도, 이어서 학습, 최근 본 단어, 교재(2·3권 열기) |
| 단어장 | 1-1/1-2/1-3권 전환, Part(분류) 고르기, 급수·품사·북마크·오답 필터, 검색, 단어 상세 바텀시트, 플래시카드 |
| 문법 2권 | 항목/확인문제 탭, 단계(select)·급수·태그 필터, 검색, 항목 상세(blocks 본문·쪽번호), 34개 세트 퀴즈·채점·해설 |
| 한자 3권 | 급수·부수 필터, 검색(한자·음독·훈독·뜻·대표단어·획수·쪽), 상세(음훈·부수·모양·유추·주의), 부록(퀴즈 168·부수 214·숙자훈 40) |
| 퀴즈 | 범위 · 급수 · 방향 · 방식(4지선다/주관식) · 10·20·30문항 |
| 복습·노트 | 오늘 복습(SRS 1·3·7·21일), 오답노트, 쪽 메모·단어 메모, 진도 |
| 전체·설정 | 계정/동기화, 테마(다크·라이트·자동), 글자 크기, 하루 목표, 백업 내보내기/가져오기/초기화, 교재 현황 |

**PC (1000px 이상)** — 좌측 사이드바: 홈 · 단어장 · **문법 2권** · **한자 3권** · 퀴즈 · 복습·노트 · 전체·설정.
단어장·문법·한자 모두 **목록 + 상세 2단**으로, 목록에서 고르면 오른쪽에 상세가 고정(sticky)됩니다.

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
   - 교재 파일(`data/words-all.json`, `data/vol2-munbeop.json`, `data/vol3-hanja.json`, CSV)은
     `.gitignore`로 공개 저장소에서 제외합니다.
2. **교재 데이터도 로그인 뒤에만.** 공개 배포에서는 로컬 파일을 빼고, 앱이 Supabase
   `words` / `grammar_*` / `kanji_*` 테이블에서 로그인 후 내려받습니다(anon 키로는 조회 불가).
3. **Supabase RLS.**
   - 교재 테이블(`words`, `grammar_*`, `kanji_*`)은 `authenticated` 역할만 select, `anon`은 revoke.
   - `progress`·`bookmarks`·`notes`·`word_notes`·`quiz_log`·`settings` 는 `auth.uid() = user_id`인 행만 CRUD.
4. **2·3권 학습 기록은 기존 테이블을 그대로 씁니다.** `book` 값만 `'vol2-grammar'` / `'vol3-kanji'` 로 나누고
   `num` 에 문법 항목 id(1~161)·한자 번호(1~2209)를 넣습니다. 기존 RLS가 그대로 적용되고,
   앱의 단어 집계는 `'vol1-'` 접두사만 세므로 숫자가 섞이지 않습니다.
5. **anon key는 공개 키**입니다(브라우저 번들에 들어가는 것이 정상). 실제 보호는 RLS가 합니다.
   `service_role` 키는 절대 `js/config.js`나 저장소에 넣지 마세요.

## 4. Supabase 연결 (5~15분)

1. <https://supabase.com> → **New project** (리전: Northeast Asia(Seoul) 권장)
2. **Authentication → Providers → Email** 이 켜져 있는지 확인 (매직링크 기본)
   - **Authentication → URL Configuration**의 `Site URL`과 `Redirect URLs`에 배포 주소를 넣습니다.
     예: `https://jp.example.pages.dev` (로컬 테스트는 `http://localhost:8080`)
3. **SQL Editor**에서 `supabase-schema.sql` 전체 실행
4. 이어서 **`supabase-schema-vol2-3.sql`** 전체 실행 (2·3권 테이블 + RLS)
5. **Project Settings → API**의 `Project URL`과 `anon public` 키를 `js/config.js`에 입력

```js
window.JP_CONFIG = {
  supabaseUrl: "https://abcd1234.supabase.co",
  supabaseAnonKey: "eyJhbGciOi...",
  appVersion: "1.1.0 (2·3권)"
};
```

6. 앱을 새로 고침 → **전체·설정 → 계정·동기화**에서 이메일을 넣고 `매직링크 받기`
7. 메일의 링크를 누르면 앱으로 돌아오며 로그인됩니다. (처음이면 계정 자동 생성)
   - 링크를 연 브라우저에 로그인됩니다. 폰과 PC에서 각각 한 번씩 링크를 눌러 주세요.
8. **첫 로그인 뒤에는 회원가입을 닫아 두세요.** Authentication → Providers → Email의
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
- **발음**: 브라우저 음성합성(ja-JP). 기기에 일본어 음성이 없으면 재생되지 않을 수 있습니다.
- **확장**: 화면은 `NAV` + 데이터 로더 + 화면 모듈 구조라 4권 독해·5권 청해·6권 회화도 같은 패턴으로 붙일 수 있습니다.

## 8. 검증 기록

로컬 서버 + Playwright로 직접 확인했습니다(스크린샷은 `dev/shots/`, 2·3권은
`downloads/japanese/vol2_6/screenshots/`).

```bash
python3 dev/verify.py          # 단어장 폰 390×844 · PC 1280×800 기본 흐름
python3 dev/verify-flows.py    # 필터·Part·퀴즈 범위·플래시카드·딥링크
python3 dev/verify-extra.py    # 메모·백업·Supabase 연동(모의 서버)
python3 dev/verify-vol2-3.py   # 문법·한자·부록·비로그인 차단 + 스크린샷
```

| 항목 | 결과 |
|---|---|
| 단어 10,341개 로드 · 검색 · 퀴즈 · 테마 | 유지 |
| 문법 항목 161 · 세트 34 · 문제 381 로드 | 161 / 34 / 381 |
| 문법 상세 blocks(표·규칙·주의·팁·예문) · 쪽 표시 | 렌더 확인 |
| 문법 퀴즈 1-based 정답 변환 | `stage-0#1` 정답 ‘は’(1번 보기) 적중 |
| 문장 조립 ★ · 글의 문법 지문 | 표시·채점 확인 |
| 한자 2,209자 · 급수/부수 필터 · 상세 | 확인 |
| 부록 퀴즈 168(recall·multiple)·부수 214·숙자훈 40 | 확인 |
| 비로그인(교재 파일 없음) → 매직링크 로그인 카드 | 차단 확인 |
| 폰 390×844 · PC 1280×800 · 콘솔 오류 | 0 |

`dev/verify-vol2-3.py` 는 위 항목을 57개 체크로 확인하고, 스크린샷 21장을
`downloads/japanese/vol2_6/screenshots/` 에 남깁니다(2026-12-04 전부 통과).

## 9. 알려진 한계

- Supabase 미연결 시 기록은 **그 브라우저에만** 남습니다(시크릿 모드 종료 시 사라짐).
- 동기화는 마지막 쓰기 우선(last-write-wins)입니다.
- 주관식 채점은 띄어쓰기·조사 차이를 봐주지만, 동의어 전체를 인정하지는 않습니다.
  (‘정답 보기 → 맞았어요/틀렸어요’로 직접 보정)
- 한자 recall은 읽기를 **히라가나로 입력**해야 채점됩니다(가타카나 입력은 자동 변환).
- 문법·한자 세트 최고 기록은 기기 저장이며 서버 동기화 대상이 아닙니다.
- 교재 전체 데이터 파일을 공개 저장소에 올리지 마세요. 라이선스·비공개 원칙 모두에 걸립니다.
- 홈 화면 앱 설치는 일부러 꺼 두었습니다(`display: browser`). 매직링크는 링크를 연 브라우저에 로그인되므로, 설치 앱과 브라우저의 저장소가 갈라지지 않게 하기 위해서입니다.
