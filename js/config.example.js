/* ============================================================================
   Supabase 설정 예시
   ----------------------------------------------------------------------------
   이 파일을 복사해 `js/config.js`로 저장하고 두 값을 채우세요.

     cp js/config.example.js js/config.js

   1) https://supabase.com 에서 프로젝트를 만들고
   2) Authentication → Providers → Email 을 켠 뒤(매직링크 기본 사용)
   3) Project Settings → API 에서 URL과 anon public key를 복사해 넣습니다.
   4) SQL Editor에서 supabase-schema.sql 을 실행합니다.
   5) 단어 데이터는 README의 "단어 데이터 올리기" 순서대로 넣습니다.
   6) 2권 문법·3권 한자는 supabase-schema-vol2-3.sql 실행 후
      dev/export_vol2_3_csv.py 로 만든 CSV를 Table Editor에서 가져옵니다.

   ※ anon key는 브라우저에 노출되는 공개 키입니다. RLS가 실제 보호막입니다.
      service_role key는 절대 이 파일이나 저장소에 넣지 마세요.
   ========================================================================== */
window.JP_CONFIG = {
  supabaseUrl: "https://YOUR-PROJECT.supabase.co",
  supabaseAnonKey: "YOUR-ANON-PUBLIC-KEY",
  appVersion: "1.3.0 (구몬 단어장)"
};
