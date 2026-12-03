# 일본어 공부 · 통합 웹앱 (1·2·3권 단어장)

경녕 님이 확정한 **②안** — 폰에서는 5탭 앱처럼, PC에서는 사이드바 + 2단 화면으로 쓰는
반응형 학습 웹앱입니다. 단어 **10,341개**(1-1·1-2·1-3권)를 직접 불러와 검색·필터·플래시카드·
퀴즈·오답노트·복습(간격반복)·북마크·쪽/단어 메모·진도 관리가 실제로 동작합니다.

- 로그인 전: `localStorage` 데모 모드 (이 브라우저에만 저장)
- 로그인 후: Supabase 매직링크 → 폰·PC·아이패드가 같은 기록을 봄 (RLS로 본인만)

```
japanese-web-app/
├─ index.html
├─ css/app.css              화면 스타일 (웜 다크 / 라이트, 폰·PC 반응형)
├─ js/
│  ├─ config.js             Supabase URL·anon key (비워 두면 데모 모드)
│  ├─ config.example.js     설정 예시
│  ├─ supabase.js           매직링크 로그인·세션·REST 클라이언트 (SDK 불필요)
│  ├─ store.js              localStorage 저장 + Supabase 동기화 엔진
│  ├─ data.js               단어 로딩·색인·검색·급수/품사 분류
│  └─ app.js                라우팅·화면·퀴즈·복습·플래시카드
├─ data/words-all.json      교재 단어 10,341개 (배포 시 제외, .gitignore)
├─ supabase-schema.sql      테이블 + RLS 스키마
└─ dev/export_words_csv.py  Supabase 가져오기용 CSV 생성
```

## 1. 바로 실행

```bash
cd japanese-web-app
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080
```

Supabase를 아직 연결하지 않아도 위 명령만으로 UI·단어 10,341개·퀴즈까지 전부 체험할 수 있어요.
(`file://`로 열면 JSON을 읽지 못하므로 꼭 로컬 서버로 여세요.)

## 2. 화면

**폰 (390 기준)** — 하단 5탭

| 탭 | 내용 |
|---|---|
| 홈 | 오늘의 목표 링(오늘 본 단어/목표), 복습·오답·북마크 바로가기, 급수별 진도, 이어서 학습, 최근 본 단어, 다음 교재 |
| 단어장 | 1-1/1-2/1-3권 전환, Part(분류) 고르기, 급수·품사·북마크·오답 필터, 검색(한자·히라가나·한글 발음·뜻·초성·번호·쪽), 단어 상세 바텀시트, 플래시카드 |
| 퀴즈 | 범위(현재 분류/현재 권/전체/북마크/오답) · 급수 · 방향(일본어→뜻, 뜻→일본어) · 방식(4지선다/주관식) · 10·20·30문항 |
| 복습·노트 | 오늘 복습(SRS 1·3·7·21일), 오답노트, 쪽 메모·단어 메모, 진도 |
| 전체·설정 | 계정/동기화, 테마(다크·라이트·자동), 글자 크기, 하루 목표, 백업 내보내기/가져오기/초기화, 교재 현황 |

**PC (1000px 이상)** — 좌측 사이드바(진도 카드·동기화 상태) + 넓은 본문.
단어장은 **목록 + 상세 2단**으로, 목록에서 고르면 오른쪽에 단어 카드가 고정(sticky)됩니다.

## 3. 데이터·보안 원칙

1. **개인 메모·오답·진도는 공개 번들에 들어가지 않습니다.**
   - 프런트엔드 코드에는 개인 데이터가 없습니다. 모두 `localStorage` 또는 Supabase에만 있습니다.
   - 교재 단어 파일(`data/words-all.json`)은 `.gitignore`로 공개 저장소에서 제외합니다.
2. **단어 데이터도 로그인 뒤에만.** 공개 배포에서는 `data/words-all.json`을 빼고,
   앱이 Supabase `words` 테이블에서 로그인 후 내려받습니다(anon 키로는 조회 불가).
3. **Supabase RLS.** `progress`·`bookmarks`·`notes`·`word_notes`·`quiz_log`·`settings`는
   `auth.uid() = user_id`인 행만 select/insert/update/delete 가능합니다.
   `words`는 `authenticated` 역할만 select 가능하며 `anon`은 revoke되어 있습니다.
4. **anon key는 공개 키**입니다(브라우저 번들에 들어가는 것이 정상). 실제 보호는 RLS가 합니다.
   `service_role` 키는 절대 `js/config.js`나 저장소에 넣지 마세요.

## 4. Supabase 연결 (5~10분)

1. <https://supabase.com> → **New project** (리전: Northeast Asia(Seoul) 권장)
2. **Authentication → Providers → Email** 이 켜져 있는지 확인 (매직링크 기본)
   - **Authentication → URL Configuration**의 `Site URL`과 `Redirect URLs`에 배포 주소를 넣습니다.
     예: `https://jp.example.pages.dev` (로컬 테스트는 `http://localhost:8080`)
3. **SQL Editor**에서 `supabase-schema.sql` 전체 실행
4. **Project Settings → API**의 `Project URL`과 `anon public` 키를 `js/config.js`에 입력

```js
window.JP_CONFIG = {
  supabaseUrl: "https://abcd1234.supabase.co",
  supabaseAnonKey: "eyJhbGciOi..."
};
```

5. 앱을 새로 고침 → **전체·설정 → 계정·동기화**에서 이메일을 넣고 `매직링크 받기`
6. 메일의 링크를 누르면 앱으로 돌아오며 로그인됩니다. (처음이면 계정 자동 생성)
   - 링크를 연 브라우저에 로그인됩니다. 폰과 PC에서 각각 한 번씩 링크를 눌러 주세요.
7. **첫 로그인 뒤에는 회원가입을 닫아 두세요.** Authentication → Providers → Email의
   `Allow new users to sign up`을 끄면 경녕 님 계정만 남습니다
   (다른 사람이 주소를 알아도 로그인·단어 데이터 열람 불가).

로그인하면 이 기기의 데모 기록이 **자동으로 계정에 합쳐집니다**(같은 단어는 더 최근 기록이 남음).
이후 폰에서 본 진도·메모가 PC에서 **화면으로 돌아오면 바로**, 화면을 보는 동안에는
45초마다 따라옵니다. 저장은 즉시 서버로 올라갑니다.

## 5. 단어 데이터 올리기 (배포용)

`words` 테이블에 10,341행을 넣습니다. 가장 쉬운 방법:

```bash
cd japanese-web-app
python3 dev/export_words_csv.py     # data/words.csv 생성
```

- Supabase 대시보드 → **Table Editor → words → Import data → CSV 업로드**
  (또는 SQL Editor에서 임시 테이블 후 `\copy`)
- 넣은 뒤 확인: `select count(*) from public.words;` → **10341**

로컬 데모만 쓸 때는 이 과정이 필요 없습니다(`data/words-all.json` 사용).

## 6. 배포

- **Cloudflare Pages** 권장: 비공개 저장소 연결 → 빌드 없음(정적) → 출력 디렉터리 `japanese-web-app`.
- 배포 시 `data/words-all.json`은 올리지 않습니다(`.gitignore`에 포함). 그러면 앱은
  로그인 후 Supabase에서 단어를 받아옵니다.
- GitHub Pages를 쓸 경우 저장소가 공개되므로 **교재 데이터 파일을 반드시 제외**하고,
  `js/config.js`의 anon key만 노출되게 하세요(RLS가 보호).
- 배포 주소를 Supabase **Authentication → URL Configuration → Redirect URLs**에 추가해야
  매직링크가 돌아옵니다.

## 7. 구현 메모

- **검색**: 한자/히라가나(가타카나 자동 변환)/한글 발음/뜻/초성(ㄱㅈ→가족)/번호/p.쪽 모두 지원.
  검색은 전체 10,341개를 대상으로 하고, 급수·품사·북마크 필터와 함께 쓸 수 있습니다.
- **급수**: 교재 권 구분(1-1권 N5·N4·N3, 1-2권 N2, 1-3권 N1)과 분류명의 `N3`·`N4` 표기를
  기준으로 붙였습니다. 1-1권의 기초 분류 16개는 N5, JLPT 기출 구간은 N4, 이후 확장은 N3로
  추정했습니다(앱의 ‘앱 정보’에도 표기).
- **간격반복**: 기억해요 → 1·3·7·21일로 늘어나고, 애매해요 → 내일, 몰라요 → 오늘 다시.
  4단계에 도달하면 `외움`.
- **오답노트**: 퀴즈에서 틀리면 자동 저장, ‘비우기’는 목록에서만 지우고 학습 기록은 유지.
- **발음**: 브라우저 음성합성(ja-JP). 기기에 일본어 음성이 없으면 재생되지 않을 수 있습니다.
- **확장**: 화면 구조는 `NAV` + `Data` 모듈로 분리되어 있어, 2권 문법·3권 한자·4권 독해·
  5권 청해·6권 회화를 같은 패턴(데이터 로더 + 화면 + 진도 테이블)으로 붙일 수 있습니다.
  ‘전체·설정 → 교재 현황’에 다음 권의 분량을 표시해 두었습니다.

## 8. 검증 기록 (2026-12-03)

로컬 서버 + Playwright로 직접 확인했습니다(스크린샷은 `dev/shots/`).

```bash
python3 dev/verify.py        # 폰 390×844 · PC 1280×800 기본 흐름 + 스크린샷
python3 dev/verify-flows.py  # 필터·Part·퀴즈 범위·플래시카드·딥링크
python3 dev/verify-extra.py  # 메모·백업·Supabase 연동(모의 서버)
```

| 항목 | 결과 |
|---|---|
| 단어 10,341개 로드 | 10,341 |
| 검색(뜻·발음·초성·쪽번호) | 가족 5건, 카조쿠·ㄱㅈ·22쪽 동작 |
| 급수 필터 | N1 4,709 / N2 2,916 / 1-1권 2,716 |
| Part 선택 → 퀴즈 범위 | 52개 분류, 선택 분류에서 출제 |
| 퀴즈 4지선다·주관식 | 채점·오답노트·결과·재도전 |
| 플래시카드 채점 | 간격반복 저장 |
| 메모·북마크·백업 | 저장/내보내기/가져오기 |
| Supabase(모의) | 매직링크 토큰 처리, pull, upsert(user_id), 로그아웃 |
| 콘솔 오류 | 0 |

## 9. 알려진 한계

- Supabase 미연결 시 기록은 **그 브라우저에만** 남습니다(시크릿 모드 종료 시 사라짐).
- 동기화는 마지막 쓰기 우선(last-write-wins)입니다. 같은 단어를 두 기기에서 동시에
  다르게 표시하는 극단적인 경우에만 최근 기록이 남습니다.
- 주관식 채점은 띄어쓰기·조사 차이를 봐주지만, 동의어 전체를 인정하지는 않습니다.
  ‘정답 보기 → 맞았어요/틀렸어요’로 직접 보정할 수 있습니다.
- 발음 듣기는 브라우저·기기 음성에 따라 품질이 다릅니다(일본어 음성이 없으면 재생 안 됨).
- 교재 전체 데이터 파일을 공개 저장소에 올리지 마세요. 라이선스·비공개 원칙 모두에 걸립니다.
- 홈 화면 앱 설치는 일부러 꺼 두었습니다(`display: browser`). 매직링크는 링크를 연 브라우저에 로그인되므로, 설치 앱과 브라우저의 저장소가 갈라지지 않게 하기 위해서입니다.
