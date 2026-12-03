-- =====================================================================
-- PLAYON 안전한 마이그레이션 SQL (기존 데이터 보존 / AWS RDS · EC2 운영 DB용)
-- 목적:
--   1. `user` 테이블에 원클릭 게스트 임시 계정 구분 컬럼(`is_guest`) 및 인덱스 추가
--   2. `center` 테이블에 센터 최초 등록자(`created_by`) 컬럼 및 외래키 추가
-- 적용 방법:
--   mysql -h <RDS_HOST> -u <DB_USER> -p <DB_NAME> < server/db/migrations/20261203_add_guest_user_and_center_creator.sql
-- =====================================================================

ALTER TABLE `user`
  ADD COLUMN is_guest BOOLEAN NOT NULL DEFAULT FALSE
    COMMENT '원클릭 게스트 임시 체험 계정 여부 (로그아웃 또는 1시간 경과 시 자동 삭제)'
    AFTER role,
  ADD KEY ix_user_guest_joined (is_guest, joined_at);

ALTER TABLE center
  ADD COLUMN created_by VARCHAR(128) NULL
    COMMENT '센터 최초 등록자(생성자) 회원 ID (게스트 임시 센터 식별·자동 정리 포함)'
    AFTER static_map_image_id,
  ADD KEY ix_center_created_by (created_by),
  ADD CONSTRAINT fk_center_created_by
    FOREIGN KEY (created_by) REFERENCES `user`(id) ON DELETE SET NULL;
