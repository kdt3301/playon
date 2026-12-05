-- =====================================================================
-- PLAYON 미사용(데드) 컬럼 7개 및 연관 제약조건 정리 마이그레이션 SQL
-- 대상:
--   1. `user`.username (uq_user_username, ck_user_username 포함)
--   2. center_operator.revoked_by (fk_operator_revoked_by 포함)
--   3. center_operator.revoked_at (ck_operator_revoked 포함)
--   4. user_consent.withdrawn_at
--   5. user_social_account.unlinked_at
--   6. image.deleted_at
--   7. approval_request.requested_target_version
-- =====================================================================

ALTER TABLE `user`
  DROP CHECK ck_user_username,
  DROP INDEX uq_user_username,
  DROP COLUMN username;

ALTER TABLE center_operator
  DROP CHECK ck_operator_revoked,
  DROP FOREIGN KEY fk_operator_revoked_by,
  DROP COLUMN revoked_by,
  DROP COLUMN revoked_at;

ALTER TABLE user_consent
  DROP COLUMN withdrawn_at;

ALTER TABLE user_social_account
  DROP COLUMN unlinked_at;

ALTER TABLE image
  DROP COLUMN deleted_at;

ALTER TABLE approval_request
  DROP COLUMN requested_target_version;
