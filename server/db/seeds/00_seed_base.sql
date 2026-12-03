-- =====================================================================
-- PLAYON 기본 시드 데이터: 데모 계정 3명 및 전역 공지사항 3건 (00_seed_base.sql)
-- - 센터·시설·강좌·일정·할인·이용기록 데이터를 포함하지 않는 순수 기반 시드입니다.
-- - 권역별 센터 시드(01_ ~ 08_)는 이 파일의 demo-admin, demo-operator 계정을 참조합니다.
-- - 모든 구문에 INSERT IGNORE를 적용해 중복 실행해도 오류가 발생하지 않습니다(멱등).
-- - 계정 비밀번호 원문은 저장소 루트 REVIEW_ACCOUNTS.md(Git 제외)에만 보관하며
--   이 파일에는 Node crypto scrypt 해시만 포함합니다.
-- =====================================================================
SET NAMES utf8mb4;

START TRANSACTION;

-- ---------------------------------------------------------------------
-- 1. 데모 계정 3명 (관리자 · 센터 운영자 · 일반 회원)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO `user` (id, display_name, email, email_verified_at, phone, role, password_hash) VALUES
('demo-admin', '데모 관리자', 'admin@gmail.com', NOW(3), NULL, 'ADMIN',
  'scrypt$16384$8$1$N3JJdpLukIAvxPMSNoSDAA$E-LRMCN2VaG-VvfVd10o4waXjSNtO1M47NkEjkVP3fQhHjxwBoiFEhRpFPGSfBGQcjR9TZ3foUkfsksf2NNxpQ'),
('demo-operator', '데모 운영자', 'user1@gmail.com', NOW(3), '02-2650-1500', 'CENTER_OPERATOR',
  'scrypt$16384$8$1$LNwubqvm3vw-gZHEi-HH4g$IEjrBTMBNi8ymD_9NoTiVpgk4BR3yazLIlsHjBtUxF79JmAnPh8L6XP8p-_8--toDAxWXPgsXx_DZM8BgaZaGA'),
('demo-member', '데모 회원', 'user2@gmail.com', NOW(3), '010-2026-0002', 'USER',
  'scrypt$16384$8$1$pfhdawMWAaelv5URU5Ck_A$GUnyifbDFZwvKgwZz25pVfcNCnPVJP7UUYGl9XgE-z1f6UAQ0Jn8JNGa0uxQ4bhu-T9jF0_ysZgajZOPXO4o6A');

-- ---------------------------------------------------------------------
-- 2. 플랫폼 전역 공지사항 3건 (센터 무관 공통 안내)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO notice (id, title, content, category, pinned, author_id) VALUES
(
  'sample-notice-1',
  '[안내] PLAYON 공공 스포츠센터 통합 예약 플랫폼 오픈',
  'PLAYON에서 서울 25개 자치구 및 경기도 안양시 공공 스포츠센터의 위치 검색, AI 맞춤 추천, 이용 센터 등록, 수강신청, 시설 대관, 상담 신청을 한곳에서 이용할 수 있습니다. 이용 요금은 센터 방문 시 현장 결제로 진행됩니다.',
  'IMPORTANT',
  TRUE,
  'demo-admin'
),
(
  'sample-notice-2',
  '[안내] 시스템 정기 점검 안내',
  '안정적인 서비스 제공을 위해 매월 첫째 주 일요일 새벽 02:00 ~ 04:00 정기 점검이 진행됩니다. 점검 시간에는 일부 예약 및 조회 기능이 일시 제한될 수 있습니다.',
  'MAINTENANCE',
  FALSE,
  'demo-admin'
),
(
  'sample-notice-3',
  '[안내] 내 이용 센터 등록 및 맞춤 서비스 이용 방법',
  '센터 찾기/등록에서 자주 이용하는 체육시설을 등록하면 해당 센터의 인기 프로그램, 수강신청, 시설 대관, 월간 공식 일정, 할인·혜택 정보와 AI 주간 운동 시간표 추천을 한눈에 확인할 수 있습니다.',
  'EVENT',
  FALSE,
  'demo-admin'
);

COMMIT;
