/* 기기 연동 설정. 비워 두면 연동 없이 지금처럼 이 기기에만 저장됩니다.
 * 두 값은 Supabase 대시보드의 Connect 창 또는 Settings > API Keys에서 확인합니다.
 * 주의: 공개용 키(sb_publishable_...)만 넣으세요. sb_secret_ 키나 service_role 키는 절대 넣으면 안 됩니다. */
window.REMIND_SYNC = {
  url: '',            // 예: 'https://abcdefgh.supabase.co'
  publishableKey: '', // 예: 'sb_publishable_...'
};
