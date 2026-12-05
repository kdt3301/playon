# PLAYON 작업 결과 보고서 (`GEMINI_REPORT.md`)

- **작업 일시**: 2026-12-04
- **작업 범위**: 미사용(데드) 컬럼 7개 및 연관 제약조건 정리 → `schema.sql` · 백엔드(`server/src`) · 테스트(`server/test`) 동기화 → AWS RDS(`playon`) 초기화 및 시드 재적재 → `playon-api` PM2 재기동 검증

---

## 1. 정제 전/후 변경 요약

| 항목 | 정제 전 | 정제 후 | 비고 |
|---|---:|---:|---|
| 전체 테이블 수 | 29개 | **29개** | `image` 테이블 본체 포함 전 테이블 유지 |
| 전체 컬럼 수 | 324개 | **317개** | 데드 컬럼 **7개 제거** (`-7`) |
| 외래키(FK) 수 | 61개 | **60개** | `fk_operator_revoked_by` 제거 (`-1`) |
| CHECK 제약 수 | 49개 | **47개** | `ck_user_username`, `ck_operator_revoked` 제거 (`-2`) |
| UNIQUE 제약 | `uq_user_username` 존재 | **제거** | `user.username` 제거에 동반 삭제 |
| `GET /api/v1/auth/username-availability` | 유지(미사용) | **제거** | `user.username` 제거에 따라 정리 |
| AWS RDS(`playon`) 데이터 상태 | 기존 테스트·잔여 행 혼재 | **깨끗한 초기 시드 100% 재적재** | 데모 계정 3 · 공지 3 · 센터 161 · 시설 358 · 프로그램 395 · 일정 1,622 · 할인 795 |

### 제거된 데드 컬럼 7개 및 연관 제약조건
1. `user.username` (`uq_user_username`, `ck_user_username` 함께 제거)
2. `center_operator.revoked_by` (`fk_operator_revoked_by` 함께 제거)
3. `center_operator.revoked_at` (`ck_operator_revoked` 함께 제거)
4. `user_consent.withdrawn_at`
5. `user_social_account.unlinked_at`
6. `image.deleted_at`
7. `approval_request.requested_target_version`

### 보존 확인 항목 (전 항목 유지)
- `image` 테이블 본체 및 `image.created_at`, `center`/`center_application`/`program`/`facility`의 모든 `*_image_id` 컬럼
- 모든 시각 메타 컬럼 (`created_at`, `updated_at`, `granted_at`, `agreed_at`, `linked_at`)
- `program_application` 스냅샷 컬럼, `consultation.consent_version`, `user.deleted_at`, `auth_session.user_agent`, `user_social_account.provider_email`
- `program_application.active_program_id`, `approval_request.active_target_id`, `password_reset_token.created_at`, `center.created_by`, `website_url`, `suspended_*`, `restricted_*` 등 모든 무결성 제약·활성 API 컬럼

---

## 2. 수정 파일 목록

- **규칙·SQL**:
  - [GEMINI.md](file:///home/ec2-user/playon/GEMINI.md): 규칙 4를 RDS 필요 시 변경·SQL 반영·`SERVER_PLAN.md`/`GEMINI_REPORT.md` 이력 보고 정책으로 개정
  - [schema.sql](file:///home/ec2-user/playon/server/db/schema.sql): 7개 컬럼 및 연관 제약 4건 제거
  - [20261204_drop_dead_columns.sql](file:///home/ec2-user/playon/server/db/migrations/20261204_drop_dead_columns.sql): 동일 정제 작업용 `ALTER TABLE` 마이그레이션 SQL 추가
  - `server/db/seeds/*.sql`: 9개 시드 파일 전수 점검 결과 삭제 대상 컬럼 참조 0건 확인(무변경 적용 완료)
- **백엔드 코드 (`server/src`)**:
  - [validation.js](file:///home/ec2-user/playon/server/src/auth/validation.js), [userDto.js](file:///home/ec2-user/playon/server/src/auth/userDto.js), [sessions.js](file:///home/ec2-user/playon/server/src/auth/sessions.js), [auth.js](file:///home/ec2-user/playon/server/src/routes/auth.js): `user.username` 검증·DTO·SELECT/INSERT·`/username-availability` 제거
  - [social.js](file:///home/ec2-user/playon/server/src/routes/social.js): `sa.unlinked_at IS NULL` 조건 2곳 제거
  - [images.js](file:///home/ec2-user/playon/server/src/routes/images.js), [notices.js](file:///home/ec2-user/playon/server/src/routes/notices.js): `image.deleted_at IS NULL` 조건 3곳 제거
  - [governance.js](file:///home/ec2-user/playon/server/src/routes/governance.js): `approval_request.requested_target_version` INSERT 및 관리자 회원목록 `u.username` 검색·DTO 필드 제거
- **테스트 (`server/test`)**:
  - [auth.test.js](file:///home/ec2-user/playon/server/test/auth.test.js), [social.test.js](file:///home/ec2-user/playon/server/test/social.test.js), [passwordReset.test.js](file:///home/ec2-user/playon/server/test/passwordReset.test.js), [api.js](file:///home/ec2-user/playon/server/test/helpers/api.js)
- **계획 문서**: [SERVER_PLAN.md](file:///home/ec2-user/playon/SERVER_PLAN.md) 현행화 (`server/.env` 무변경·Git 미추적 유지)

---

## 3. AWS RDS(`playon`) 재구축 및 PM2 검증 결과

### 3-1. RDS 최종 테이블·컬럼·행 수 (`29개 테이블 / 317개 컬럼`)

| 테이블명 | 컬럼 수 | 행 수 | 테이블명 | 컬럼 수 | 행 수 |
|---|---:|---:|---|---:|---:|
| `user` | 18 | **3** | `program` | 27 | **395** |
| `user_consent` | 5 | 0 | `program_weekday` | 2 | **956** |
| `user_social_account` | 6 | 0 | `program_application` | 16 | 0 |
| `password_reset_token` | 6 | 0 | `facility` | 25 | **358** |
| `auth_session` | 8 | 0 | `facility_weekday` | 2 | **2,321** |
| `image` | 9 | 0 | `facility_reservation` | 14 | 0 |
| `image_data` | 2 | 0 | `facility_blocked_time` | 10 | 0 |
| `center` | 28 | **161** | `consultation` | 18 | 0 |
| `center_sport` | 2 | **690** | `consultation_history` | 5 | 0 |
| `center_operator` | 7 | **161** | `approval_request` | 15 | 0 |
| `center_application` | 28 | **161** | `approval_audit` | 10 | 0 |
| `user_registered_center` | 3 | 0 | `notice` | 12 | **3** |
| `center_schedules` | 9 | **1,622** | `notice_image` | 3 | 0 |
| `center_discounts` | 10 | **795** | `inquiry` | 13 | 0 |
| `display_number_sequence` | 4 | 0 | **합계** | **317** | **7,631** |

### 3-2. 서버 기동 및 API 검증

| 검증 항목 | 결과 | 비고 |
|---|---|---|
| `node --check` (수정 JS 12개 파일) | 통과 | 문법 오류 0건 |
| RDS `schema.sql` + 시드 9개 적재 | 통과 | 10개 SQL 파일 오류 0건, 삭제 대상 7개 컬럼 잔존 0건 |
| `pm2 restart playon-api --update-env` | `online` | `http://localhost:4000 (production)` 및 RDS 연결 정상 |
| `pm2 logs playon-api --lines 30 --nostream` | 신규 오류 0건 | 재시작 이후 에러 로그 증가 없음 |
| 로컬 API 스모크 체크 (`/api/health`, `/api/health/db`, `/api/v1/auth/me`, `/api/v1/centers?size=1`) | `200 OK` | `MySQL 8.4.11`, 시드 센터 데이터 정상 응답 |
