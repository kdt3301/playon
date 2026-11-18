-- =====================================================================
-- PLAYON database schema v2 (프로젝트 코드 대조 수정본)
-- Target : AWS RDS for MySQL 8.0.16+ (8.0.x / 8.4 LTS) · InnoDB · utf8mb4
-- Based  : playon_schema.sql(v1) + client/src 실제 코드 대조 (2026-11-18)
-- 상태   : 백엔드 미연동. 협의용 초안이며 운영 확정 스키마가 아님.
-- =====================================================================
--
-- [AWS RDS 설정 권장]  (DB 파라미터 그룹에서 설정)
--   character_set_server = utf8mb4
--   collation_server     = utf8mb4_0900_ai_ci
--   time_zone            = UTC (RDS 기본값)  → 모든 DATETIME(3)은 UTC로 저장
--   백엔드 연결 시 세션마다 SET time_zone = '+00:00'; 을 실행하거나 드라이버 옵션으로 지정
--   마스터 계정은 앱에서 쓰지 말고, 앱 전용 계정을 따로 만든다(파일 맨 아래 예시 참고).
--
-- [v1 → v2 주요 변경]
--   1. user: username, birth_date, 제한 사유/시각, 탈퇴(deleted_at), updated_at, last_login_at 추가
--   2. 신규: user_consent(약관 동의), user_social_account(카카오/구글),
--            password_reset_token, auth_session(리프레시 토큰)
--   3. center: approval_status에서 SUSPENDED 제거(operation_status와 중복),
--             business_status(운영 중/임시 휴관/운영 준비 중), 중지 사유, facilities_info 추가
--   4. center_application: 좌표·평일/주말 운영시간·휴무·시설 안내·이미지 컬럼 추가
--   5. facility: 강제 제한(restricted) 컬럼 추가 (program과 동일)
--   6. "회원당 프로그램 유효 신청 1건", "대상당 대기 중 승인 요청 1건"을 생성 열 + UNIQUE로 DB에서 보장
--   7. 모든 상태 값을 영문 대문자 코드로 통일 (consultation 한글 ENUM 제거)
--   8. resource_image 제거: 이미지 연결은 각 테이블의 image_id FK 한 가지로 통일
--   9. 표시번호 형식(C=수강, F=시설, S=상담), 요일 0=일~6=토(코드 기준), 취소 상태/시각 일관성, 이미지 형식·용량 CHECK 추가
--
-- [코드 값 ↔ DB 값 매핑]  (백엔드 DTO 어댑터에서 변환)
--   program.applicationType     'direct' → DIRECT, 'consultation' → CONSULTATION
--   program/facility managementStatus (코드는 하나의 필드)
--       'ACTIVE'   → visibility=PUBLIC,  recruitment_control/booking_control=ACTIVE
--       'PAUSED'   → visibility=PUBLIC,  recruitment_control/booking_control=PAUSED
--       'INACTIVE' → visibility=PRIVATE
--   consultation.status  '상담 접수'→RECEIVED, '상담 진행 중'→IN_PROGRESS, '상담 완료'→COMPLETED,
--                        '수강 확정'→CONFIRMED, '상담 취소'→CANCELLED
--   consultation.method  '전화 상담'→PHONE, '방문 상담'→VISIT
--   center.status        '운영 중'→OPEN, '임시 휴관'→TEMPORARILY_CLOSED, '운영 준비 중'→PREPARING
--   center approvalStatus 'SUSPENDED' (코드) → operation_status=SUSPENDED 로 응답 조합
--   social provider      'kakao'→KAKAO, 'google'→GOOGLE
--   approval_request.kind 'center'|'program'|'facility' → CENTER|PROGRAM|FACILITY
--
-- [ID 정책]
--   PK는 서버가 발급하는 문자열(UUID 등). 브라우저 Mock ID(mock-*, dev-*, application-N)는
--   운영 데이터가 아니므로 이관하지 않는다.
-- =====================================================================

CREATE DATABASE IF NOT EXISTS playon
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE playon;

-- ---------------------------------------------------------------------
-- 1. 회원 / 인증
-- ---------------------------------------------------------------------

CREATE TABLE `user` (
  id              VARCHAR(128) NOT NULL,
  username        VARCHAR(20)  NULL COMMENT '로그인 아이디. 일반 가입 필수, 소셜 전용 계정은 NULL 가능. ci 콜레이션이라 대소문자 무시 UNIQUE',
  display_name    VARCHAR(50)  NOT NULL COMMENT '회원가입 이름',
  email           VARCHAR(254) NOT NULL COMMENT '로그인 이메일(LoginPage). 저장 전 trim + 소문자 정규화',
  email_verified_at DATETIME(3) NULL,
  phone           VARCHAR(20)  NULL COMMENT '일반 가입 필수(signupValidation), 소셜 가입은 추후 입력 가능',
  birth_date      DATE         NULL COMMENT '일반 가입 필수. 오늘 이후 날짜 금지는 서버에서 검증',
  role            ENUM('USER','CENTER_OPERATOR','ADMIN') NOT NULL DEFAULT 'USER',
  account_status  ENUM('ACTIVE','RESTRICTED','WITHDRAWN') NOT NULL DEFAULT 'ACTIVE',
  restricted_reason TEXT       NULL,
  restricted_at   DATETIME(3)  NULL,
  restricted_by   VARCHAR(128) NULL,
  password_hash   VARCHAR(255) NULL COMMENT 'bcrypt/argon2 해시만 저장. 소셜 전용 계정은 NULL',
  joined_at       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  last_login_at   DATETIME(3)  NULL,
  deleted_at      DATETIME(3)  NULL COMMENT '탈퇴 시각(소프트 삭제). 개인정보 파기 정책은 별도 확정',
  version         INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_username (username),
  UNIQUE KEY uq_user_email (email),
  KEY ix_user_role_status (role, account_status),
  CONSTRAINT fk_user_restricted_by FOREIGN KEY (restricted_by) REFERENCES `user`(id),
  CONSTRAINT ck_user_username CHECK (username IS NULL OR REGEXP_LIKE(username, '^[A-Za-z][A-Za-z0-9_]{3,19}$')),
  CONSTRAINT ck_user_birth CHECK (birth_date IS NULL OR birth_date >= '1900-01-01'),
  CONSTRAINT ck_user_restricted CHECK (account_status <> 'RESTRICTED' OR restricted_at IS NOT NULL),
  CONSTRAINT ck_user_withdrawn CHECK ((account_status = 'WITHDRAWN') = (deleted_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 회원가입 필수 동의(terms, privacy) 및 선택 동의 이력. 버전별로 행을 남긴다.
CREATE TABLE user_consent (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         VARCHAR(128) NOT NULL,
  consent_type    ENUM('TERMS','PRIVACY','MARKETING','LOCATION') NOT NULL,
  consent_version VARCHAR(50)  NOT NULL COMMENT '약관 문서 버전(예: 2026-11-01)',
  agreed_at       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  withdrawn_at    DATETIME(3)  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_consent (user_id, consent_type, consent_version),
  CONSTRAINT fk_consent_user FOREIGN KEY (user_id) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 소셜 로그인 연결 (LoginPage: kakao, google)
CREATE TABLE user_social_account (
  id               VARCHAR(128) NOT NULL,
  user_id          VARCHAR(128) NOT NULL,
  provider         ENUM('KAKAO','GOOGLE') NOT NULL,
  provider_user_id VARCHAR(255) NOT NULL COMMENT '공급자 고유 ID(sub). 공급자 이메일로 계정을 식별하지 않는다',
  provider_email   VARCHAR(254) NULL,
  linked_at        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  unlinked_at      DATETIME(3)  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_social_provider_user (provider, provider_user_id),
  KEY ix_social_user (user_id),
  CONSTRAINT fk_social_user FOREIGN KEY (user_id) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 비밀번호 재설정(ForgotPassword/ResetPassword). 원본 토큰은 저장하지 않고 SHA-256 해시만 저장.
CREATE TABLE password_reset_token (
  id          VARCHAR(128) NOT NULL,
  user_id     VARCHAR(128) NOT NULL,
  token_hash  CHAR(64)     NOT NULL COMMENT 'SHA-256 hex',
  created_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at  DATETIME(3)  NOT NULL,
  used_at     DATETIME(3)  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_reset_token_hash (token_hash),
  KEY ix_reset_user_time (user_id, created_at),
  CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES `user`(id),
  CONSTRAINT ck_reset_expiry CHECK (expires_at > created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 로그인 세션 / 리프레시 토큰 (JWT를 쓰더라도 로그아웃·강제 만료용으로 필요)
CREATE TABLE auth_session (
  id                 VARCHAR(128) NOT NULL,
  user_id            VARCHAR(128) NOT NULL,
  refresh_token_hash CHAR(64)     NOT NULL COMMENT 'SHA-256 hex',
  user_agent         VARCHAR(255) NULL,
  created_at         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_used_at       DATETIME(3)  NULL,
  expires_at         DATETIME(3)  NOT NULL,
  revoked_at         DATETIME(3)  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_session_token_hash (refresh_token_hash),
  KEY ix_session_user (user_id, revoked_at, expires_at),
  CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES `user`(id),
  CONSTRAINT ck_session_expiry CHECK (expires_at > created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 2. 이미지 (실제 파일은 S3, DB에는 메타데이터만)
-- ---------------------------------------------------------------------

CREATE TABLE image (
  id            VARCHAR(128)  NOT NULL,
  storage_key   VARCHAR(512)  NOT NULL COMMENT 'S3 object key',
  public_url    VARCHAR(2048) NULL COMMENT 'CloudFront URL 등. blob: URL 저장 금지',
  original_name VARCHAR(255)  NULL,
  mime_type     VARCHAR(100)  NOT NULL,
  byte_size     BIGINT UNSIGNED NOT NULL,
  uploaded_by   VARCHAR(128)  NOT NULL,
  alt_text      VARCHAR(500)  NULL,
  created_at    DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  deleted_at    DATETIME(3)   NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_image_storage_key (storage_key),
  KEY ix_image_uploaded_by (uploaded_by),
  CONSTRAINT fk_image_uploader FOREIGN KEY (uploaded_by) REFERENCES `user`(id),
  CONSTRAINT ck_image_mime CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
  CONSTRAINT ck_image_size CHECK (byte_size > 0 AND byte_size <= 5242880) -- UI 규칙: 5MB
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 3. 센터
-- ---------------------------------------------------------------------

CREATE TABLE center (
  id                      VARCHAR(128) NOT NULL,
  name                    VARCHAR(150) NOT NULL,
  region                  VARCHAR(150) NULL,
  address                 VARCHAR(300) NOT NULL,
  detail_address          VARCHAR(200) NULL,
  latitude                DECIMAL(10,7) NULL COMMENT '검증된 좌표만. 미확인은 NULL → 10km 검색에서 제외',
  longitude               DECIMAL(10,7) NULL,
  description             TEXT NULL,
  facilities_info         TEXT NULL COMMENT '센터 신청의 시설 안내',
  operating_hours         TEXT NOT NULL,
  weekday_hours           TEXT NULL,
  weekend_hours           TEXT NULL,
  holidays                TEXT NULL,
  approval_status         ENUM('PENDING','HELD','APPROVED','REJECTED') NOT NULL DEFAULT 'APPROVED'
                          COMMENT '센터 행은 보통 신청 승인 시 생성되므로 기본 APPROVED',
  operation_status        ENUM('ACTIVE','SUSPENDED') NOT NULL DEFAULT 'ACTIVE' COMMENT '관리자 운영 중지/재개',
  business_status         ENUM('OPEN','TEMPORARILY_CLOSED','PREPARING') NOT NULL DEFAULT 'OPEN'
                          COMMENT '운영 중/임시 휴관/운영 준비 중. OPEN이 아니면 예약·신청 제한',
  suspended_reason        TEXT NULL,
  suspended_at            DATETIME(3) NULL,
  suspended_by            VARCHAR(128) NULL,
  representative_image_id VARCHAR(128) NULL,
  static_map_image_id     VARCHAR(128) NULL,
  created_at              DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at              DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at              DATETIME(3) NULL COMMENT '센터 삭제 승인 시 소프트 삭제',
  version                 INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY ix_center_state (approval_status, operation_status, business_status, deleted_at),
  KEY ix_center_geo (latitude, longitude),
  CONSTRAINT fk_center_rep_image FOREIGN KEY (representative_image_id) REFERENCES image(id) ON DELETE SET NULL,
  CONSTRAINT fk_center_map_image FOREIGN KEY (static_map_image_id) REFERENCES image(id) ON DELETE SET NULL,
  CONSTRAINT fk_center_suspended_by FOREIGN KEY (suspended_by) REFERENCES `user`(id),
  CONSTRAINT ck_center_lat CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  CONSTRAINT ck_center_lon CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
  CONSTRAINT ck_center_coords CHECK ((latitude IS NULL) = (longitude IS NULL)),
  CONSTRAINT ck_center_suspended CHECK (operation_status <> 'SUSPENDED' OR suspended_at IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE center_sport (
  center_id VARCHAR(128) NOT NULL,
  sport     VARCHAR(100) NOT NULL,
  PRIMARY KEY (center_id, sport),
  KEY ix_center_sport_sport (sport),
  CONSTRAINT fk_center_sport_center FOREIGN KEY (center_id) REFERENCES center(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 센터 운영자 멤버십. 일반회원(USER)의 센터 신청이 승인되면 같은 트랜잭션에서
-- (1) 이 행 생성 (2) user.role을 CENTER_OPERATOR로 승격 → 공개 요청 권한 불일치(P1) 해소
CREATE TABLE center_operator (
  id                VARCHAR(128) NOT NULL,
  user_id           VARCHAR(128) NOT NULL,
  center_id         VARCHAR(128) NOT NULL,
  membership_status ENUM('ACTIVE','REVOKED') NOT NULL DEFAULT 'ACTIVE',
  granted_by        VARCHAR(128) NOT NULL,
  granted_at        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  revoked_by        VARCHAR(128) NULL,
  revoked_at        DATETIME(3)  NULL,
  version           INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_center_operator_user_center (user_id, center_id),
  KEY ix_center_operator_center_status (center_id, membership_status),
  CONSTRAINT fk_operator_user FOREIGN KEY (user_id) REFERENCES `user`(id),
  CONSTRAINT fk_operator_center FOREIGN KEY (center_id) REFERENCES center(id),
  CONSTRAINT fk_operator_granted_by FOREIGN KEY (granted_by) REFERENCES `user`(id),
  CONSTRAINT fk_operator_revoked_by FOREIGN KEY (revoked_by) REFERENCES `user`(id),
  CONSTRAINT ck_operator_revoked CHECK ((membership_status = 'REVOKED') = (revoked_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 센터 등록 신청 (CenterRegistrationPage). 신청과 실제 center 행은 분리한다.
CREATE TABLE center_application (
  id                       VARCHAR(128) NOT NULL,
  owner_id                 VARCHAR(128) NOT NULL,
  proposed_name            VARCHAR(150) NOT NULL,
  proposed_region          VARCHAR(150) NULL,
  proposed_address         VARCHAR(300) NOT NULL,
  proposed_detail_address  VARCHAR(200) NULL,
  proposed_latitude        DECIMAL(10,7) NULL,
  proposed_longitude       DECIMAL(10,7) NULL,
  proposed_sports          JSON NOT NULL COMMENT '문자열 배열. 승인 시 center_sport로 정규화',
  proposed_description     TEXT NULL,
  proposed_facilities_info TEXT NULL,
  proposed_operating_hours TEXT NOT NULL,
  proposed_weekday_hours   TEXT NULL,
  proposed_weekend_hours   TEXT NULL,
  proposed_holidays        TEXT NULL,
  representative_image_id  VARCHAR(128) NULL,
  static_map_image_id      VARCHAR(128) NULL,
  representative_name      VARCHAR(100) NOT NULL,
  contact                  VARCHAR(20)  NOT NULL,
  submitted_at             DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  approval_status          ENUM('PENDING','HELD','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
  reviewed_by              VARCHAR(128) NULL,
  reviewed_at              DATETIME(3)  NULL,
  review_reason            TEXT NULL COMMENT '반려/보류 사유(코드의 rejectionReason 포함)',
  approved_center_id       VARCHAR(128) NULL,
  updated_at               DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  version                  INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_center_app_center (approved_center_id),
  KEY ix_center_app_status_submitted (approval_status, submitted_at),
  KEY ix_center_app_owner (owner_id, submitted_at),
  CONSTRAINT fk_center_app_owner FOREIGN KEY (owner_id) REFERENCES `user`(id),
  CONSTRAINT fk_center_app_reviewer FOREIGN KEY (reviewed_by) REFERENCES `user`(id),
  CONSTRAINT fk_center_app_center FOREIGN KEY (approved_center_id) REFERENCES center(id),
  CONSTRAINT fk_center_app_rep_image FOREIGN KEY (representative_image_id) REFERENCES image(id) ON DELETE SET NULL,
  CONSTRAINT fk_center_app_map_image FOREIGN KEY (static_map_image_id) REFERENCES image(id) ON DELETE SET NULL,
  CONSTRAINT ck_center_app_sports CHECK (JSON_TYPE(proposed_sports) = 'ARRAY' AND JSON_LENGTH(proposed_sports) > 0),
  CONSTRAINT ck_center_app_lat CHECK (proposed_latitude IS NULL OR proposed_latitude BETWEEN -90 AND 90),
  CONSTRAINT ck_center_app_lon CHECK (proposed_longitude IS NULL OR proposed_longitude BETWEEN -180 AND 180),
  CONSTRAINT ck_center_app_approved CHECK (approval_status <> 'APPROVED' OR approved_center_id IS NOT NULL),
  CONSTRAINT ck_center_app_reviewed CHECK (approval_status = 'PENDING' OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 4. 프로그램 / 수강 신청
-- ---------------------------------------------------------------------

CREATE TABLE program (
  id                  VARCHAR(128) NOT NULL,
  center_id           VARCHAR(128) NOT NULL,
  name                VARCHAR(150) NOT NULL,
  sport               VARCHAR(100) NOT NULL,
  description         TEXT NOT NULL,
  image_id            VARCHAR(128) NULL,
  fee                 DECIMAL(12,2) NOT NULL,
  start_date          DATE NOT NULL,
  end_date            DATE NOT NULL,
  start_time          TIME NOT NULL,
  end_time            TIME NOT NULL,
  capacity            INT UNSIGNED NOT NULL,
  application_start   DATETIME(3) NOT NULL,
  application_end     DATETIME(3) NOT NULL,
  application_type    ENUM('DIRECT','CONSULTATION') NOT NULL DEFAULT 'DIRECT',
  visibility          ENUM('PUBLIC','PRIVATE') NOT NULL DEFAULT 'PRIVATE',
  recruitment_control ENUM('ACTIVE','PAUSED') NOT NULL DEFAULT 'ACTIVE',
  restricted          BOOLEAN NOT NULL DEFAULT FALSE COMMENT '관리자 강제 제한',
  restricted_reason   TEXT NULL,
  restricted_at       DATETIME(3) NULL,
  restricted_by       VARCHAR(128) NULL,
  created_by          VARCHAR(128) NOT NULL,
  updated_by          VARCHAR(128) NOT NULL,
  created_at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at          DATETIME(3) NULL,
  version             INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY ix_program_center (center_id, deleted_at),
  KEY ix_program_listing (visibility, restricted, recruitment_control, start_date, end_date),
  KEY ix_program_sport (sport),
  CONSTRAINT fk_program_center FOREIGN KEY (center_id) REFERENCES center(id),
  CONSTRAINT fk_program_image FOREIGN KEY (image_id) REFERENCES image(id) ON DELETE SET NULL,
  CONSTRAINT fk_program_creator FOREIGN KEY (created_by) REFERENCES `user`(id),
  CONSTRAINT fk_program_updater FOREIGN KEY (updated_by) REFERENCES `user`(id),
  CONSTRAINT fk_program_restricted_by FOREIGN KEY (restricted_by) REFERENCES `user`(id),
  CONSTRAINT ck_program_fee CHECK (fee >= 0),
  CONSTRAINT ck_program_capacity CHECK (capacity > 0),
  CONSTRAINT ck_program_dates CHECK (start_date <= end_date),
  CONSTRAINT ck_program_times CHECK (start_time < end_time),
  CONSTRAINT ck_program_apply_window CHECK (application_start <= application_end),
  CONSTRAINT ck_program_restricted CHECK (restricted = FALSE OR restricted_at IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE program_weekday (
  program_id VARCHAR(128) NOT NULL,
  weekday    TINYINT UNSIGNED NOT NULL COMMENT '0=일, 1=월 ... 6=토 (JS getDay, client 코드 기준)',
  PRIMARY KEY (program_id, weekday),
  CONSTRAINT fk_program_weekday_program FOREIGN KEY (program_id) REFERENCES program(id),
  CONSTRAINT ck_program_weekday CHECK (weekday BETWEEN 0 AND 6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE program_application (
  id                    VARCHAR(128) NOT NULL,
  user_id               VARCHAR(128) NOT NULL,
  program_id            VARCHAR(128) NOT NULL,
  display_number        VARCHAR(40)  NOT NULL COMMENT 'C-YYYYMMDD-0001 (C=수강 신청, 한국 날짜 기준), 과거 미확인은 C-L-0001',
  enrollment_status     ENUM('APPLIED','CANCELLED') NOT NULL DEFAULT 'APPLIED',
  source                ENUM('DIRECT','CONSULTATION') NOT NULL DEFAULT 'DIRECT' COMMENT '즉시 신청 / 상담 후 확정',
  applied_at            DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  cancelled_at          DATETIME(3)  NULL,
  cancelled_by          VARCHAR(128) NULL COMMENT '본인 또는 센터 운영자',
  fee_snapshot          DECIMAL(12,2) NULL,
  program_name_snapshot VARCHAR(150) NULL,
  center_name_snapshot  VARCHAR(150) NULL,
  schedule_snapshot     JSON NULL,
  updated_at            DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  version               INT UNSIGNED NOT NULL DEFAULT 1,
  -- 유효(APPLIED) 신청일 때만 값이 생기고, 취소되면 NULL → UNIQUE가 "회원·프로그램당 유효 신청 1건"을 보장
  active_program_id     VARCHAR(128) GENERATED ALWAYS AS (IF(enrollment_status = 'APPLIED', program_id, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_program_application_number (display_number),
  UNIQUE KEY uq_pa_one_active (user_id, active_program_id),
  KEY ix_pa_user_status_time (user_id, enrollment_status, applied_at),
  KEY ix_pa_program_status_time (program_id, enrollment_status, applied_at),
  CONSTRAINT fk_pa_user FOREIGN KEY (user_id) REFERENCES `user`(id),
  CONSTRAINT fk_pa_program FOREIGN KEY (program_id) REFERENCES program(id),
  CONSTRAINT fk_pa_cancelled_by FOREIGN KEY (cancelled_by) REFERENCES `user`(id),
  CONSTRAINT ck_pa_fee CHECK (fee_snapshot IS NULL OR fee_snapshot >= 0),
  CONSTRAINT ck_pa_number CHECK (REGEXP_LIKE(display_number, '^C-([0-9]{8}|L)-[0-9]{4,}$', 'c')),
  CONSTRAINT ck_pa_cancel CHECK ((enrollment_status = 'CANCELLED') = (cancelled_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 5. 시설 / 대관 예약
-- ---------------------------------------------------------------------

CREATE TABLE facility (
  id                VARCHAR(128) NOT NULL,
  center_id         VARCHAR(128) NOT NULL,
  name              VARCHAR(150) NOT NULL,
  type              VARCHAR(100) NOT NULL,
  description       TEXT NOT NULL,
  rules             TEXT NOT NULL,
  location          VARCHAR(200) NOT NULL,
  max_capacity      INT UNSIGNED NULL,
  open_time         TIME NOT NULL,
  close_time        TIME NOT NULL,
  slot_minutes      SMALLINT UNSIGNED NOT NULL,
  hourly_fee        DECIMAL(12,2) NOT NULL,
  image_id          VARCHAR(128) NULL,
  visibility        ENUM('PUBLIC','PRIVATE') NOT NULL DEFAULT 'PRIVATE',
  booking_control   ENUM('ACTIVE','PAUSED') NOT NULL DEFAULT 'ACTIVE',
  restricted        BOOLEAN NOT NULL DEFAULT FALSE COMMENT '관리자 강제 제한 (governanceStoreCore.force)',
  restricted_reason TEXT NULL,
  restricted_at     DATETIME(3) NULL,
  restricted_by     VARCHAR(128) NULL,
  created_by        VARCHAR(128) NOT NULL,
  updated_by        VARCHAR(128) NOT NULL,
  created_at        DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at        DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at        DATETIME(3) NULL,
  version           INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY ix_facility_center (center_id, deleted_at),
  KEY ix_facility_listing (visibility, restricted, booking_control),
  CONSTRAINT fk_facility_center FOREIGN KEY (center_id) REFERENCES center(id),
  CONSTRAINT fk_facility_image FOREIGN KEY (image_id) REFERENCES image(id) ON DELETE SET NULL,
  CONSTRAINT fk_facility_creator FOREIGN KEY (created_by) REFERENCES `user`(id),
  CONSTRAINT fk_facility_updater FOREIGN KEY (updated_by) REFERENCES `user`(id),
  CONSTRAINT fk_facility_restricted_by FOREIGN KEY (restricted_by) REFERENCES `user`(id),
  CONSTRAINT ck_facility_capacity CHECK (max_capacity IS NULL OR max_capacity > 0),
  CONSTRAINT ck_facility_hours CHECK (open_time < close_time),
  CONSTRAINT ck_facility_slot CHECK (slot_minutes IN (30,60,120)),
  CONSTRAINT ck_facility_fee CHECK (hourly_fee >= 0),
  CONSTRAINT ck_facility_restricted CHECK (restricted = FALSE OR restricted_at IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE facility_weekday (
  facility_id VARCHAR(128) NOT NULL,
  weekday     TINYINT UNSIGNED NOT NULL COMMENT '0=일, 1=월 ... 6=토 (JS getDay, client 코드 기준)',
  PRIMARY KEY (facility_id, weekday),
  CONSTRAINT fk_facility_weekday_facility FOREIGN KEY (facility_id) REFERENCES facility(id),
  CONSTRAINT ck_facility_weekday CHECK (weekday BETWEEN 0 AND 6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE facility_reservation (
  id                 VARCHAR(128) NOT NULL,
  user_id            VARCHAR(128) NOT NULL,
  facility_id        VARCHAR(128) NOT NULL,
  display_number     VARCHAR(40)  NOT NULL COMMENT 'F-YYYYMMDD-0001 (F=시설 예약)',
  reservation_date   DATE NOT NULL,
  start_time         TIME NOT NULL,
  end_time           TIME NOT NULL,
  reservation_status ENUM('CONFIRMED','PENDING','CANCELLED') NOT NULL DEFAULT 'CONFIRMED'
                     COMMENT '현재 코드는 예약 즉시 CONFIRMED. CONFIRMED/PENDING이 시간을 점유',
  estimated_fee      DECIMAL(12,2) NOT NULL,
  applied_at         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  cancelled_at       DATETIME(3)  NULL,
  cancelled_by       VARCHAR(128) NULL,
  version            INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_facility_reservation_number (display_number),
  KEY ix_fr_facility_date_status_time (facility_id, reservation_date, reservation_status, start_time, end_time),
  KEY ix_fr_user_status_date (user_id, reservation_status, reservation_date),
  CONSTRAINT fk_fr_user FOREIGN KEY (user_id) REFERENCES `user`(id),
  CONSTRAINT fk_fr_facility FOREIGN KEY (facility_id) REFERENCES facility(id),
  CONSTRAINT fk_fr_cancelled_by FOREIGN KEY (cancelled_by) REFERENCES `user`(id),
  CONSTRAINT ck_fr_times CHECK (start_time < end_time),
  CONSTRAINT ck_fr_fee CHECK (estimated_fee >= 0),
  CONSTRAINT ck_fr_number CHECK (REGEXP_LIKE(display_number, '^F-([0-9]{8}|L)-[0-9]{4,}$', 'c')),
  CONSTRAINT ck_fr_cancel CHECK ((reservation_status = 'CANCELLED') = (cancelled_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE facility_blocked_time (
  id           VARCHAR(128) NOT NULL,
  facility_id  VARCHAR(128) NOT NULL,
  blocked_date DATE NOT NULL,
  start_time   TIME NOT NULL,
  end_time     TIME NOT NULL,
  reason       TEXT NULL,
  created_by   VARCHAR(128) NOT NULL,
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  deleted_by   VARCHAR(128) NULL COMMENT '차단 해제한 사람',
  deleted_at   DATETIME(3) NULL COMMENT '차단 해제 시각',
  PRIMARY KEY (id),
  KEY ix_fbt_facility_date (facility_id, blocked_date, deleted_at, start_time, end_time),
  CONSTRAINT fk_fbt_facility FOREIGN KEY (facility_id) REFERENCES facility(id),
  CONSTRAINT fk_fbt_creator FOREIGN KEY (created_by) REFERENCES `user`(id),
  CONSTRAINT fk_fbt_deleter FOREIGN KEY (deleted_by) REFERENCES `user`(id),
  CONSTRAINT ck_fbt_times CHECK (start_time < end_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 6. 상담
-- ---------------------------------------------------------------------

CREATE TABLE consultation (
  id                       VARCHAR(128) NOT NULL,
  program_id               VARCHAR(128) NOT NULL,
  user_id                  VARCHAR(128) NOT NULL,
  center_id                VARCHAR(128) NOT NULL COMMENT 'program.center_id와 동일해야 함(조회 인덱스용 중복). 서비스에서 검증',
  display_number           VARCHAR(40)  NOT NULL COMMENT 'S-YYYYMMDD-0001 (S=상담)',
  contact                  VARCHAR(20)  NOT NULL,
  method                   ENUM('PHONE','VISIT') NOT NULL COMMENT '전화 상담 / 방문 상담',
  preferred_contact_time   VARCHAR(100) NULL,
  message                  VARCHAR(1000) NULL,
  consented_at             DATETIME(3)  NOT NULL COMMENT '개인정보 수집·이용 동의 시각',
  consent_version          VARCHAR(50)  NULL,
  status                   ENUM('RECEIVED','IN_PROGRESS','COMPLETED','CONFIRMED','CANCELLED') NOT NULL DEFAULT 'RECEIVED',
  confirmed_application_id VARCHAR(128) NULL,
  memo                     TEXT NULL COMMENT '운영자 전용. 회원 응답에서 제외',
  created_at               DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at               DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  cancelled_at             DATETIME(3)  NULL,
  version                  INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_consultation_number (display_number),
  UNIQUE KEY uq_consultation_confirmed_application (confirmed_application_id),
  KEY ix_consultation_center_status_time (center_id, status, created_at),
  KEY ix_consultation_user_time (user_id, created_at),
  KEY ix_consultation_program (program_id, status),
  CONSTRAINT fk_consultation_program FOREIGN KEY (program_id) REFERENCES program(id),
  CONSTRAINT fk_consultation_user FOREIGN KEY (user_id) REFERENCES `user`(id),
  CONSTRAINT fk_consultation_center FOREIGN KEY (center_id) REFERENCES center(id),
  CONSTRAINT fk_consultation_application FOREIGN KEY (confirmed_application_id) REFERENCES program_application(id),
  CONSTRAINT ck_consultation_number CHECK (REGEXP_LIKE(display_number, '^S-([0-9]{8}|L)-[0-9]{4,}$', 'c')),
  CONSTRAINT ck_consultation_cancel CHECK ((status = 'CANCELLED') = (cancelled_at IS NOT NULL)),
  CONSTRAINT ck_consultation_confirmed CHECK ((status = 'CONFIRMED') = (confirmed_application_id IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 7. 승인 요청 / 감사 이력
-- ---------------------------------------------------------------------

-- kind=CENTER는 "센터 삭제 신청", PROGRAM/FACILITY는 "공개 상태 변경 요청".
-- 신규 센터 등록 심사는 center_application에서 처리한다.
CREATE TABLE approval_request (
  id                       VARCHAR(128) NOT NULL,
  request_number           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  kind                     ENUM('CENTER','PROGRAM','FACILITY') NOT NULL,
  target_id                VARCHAR(128) NOT NULL COMMENT '다형 참조(center/program/facility.id). 서비스 트랜잭션에서 존재 검증',
  center_id                VARCHAR(128) NOT NULL,
  requester_id             VARCHAR(128) NOT NULL,
  reviewer_id              VARCHAR(128) NULL,
  requested_target_version INT UNSIGNED NOT NULL,
  base_public              BOOLEAN NULL COMMENT '요청 당시 공개 여부',
  desired_public           BOOLEAN NULL COMMENT 'PROGRAM/FACILITY 필수, CENTER는 NULL',
  reason                   TEXT NOT NULL,
  review_reason            TEXT NULL COMMENT '반려/보류 시 필수',
  status                   ENUM('PENDING','HELD','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
  created_at               DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  reviewed_at              DATETIME(3)  NULL,
  -- 대기(PENDING/HELD) 중일 때만 값이 생김 → 같은 대상에 대기 요청 1건만 허용
  active_target_id         VARCHAR(128) GENERATED ALWAYS AS (IF(status IN ('PENDING','HELD'), target_id, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_approval_request_number (request_number),
  UNIQUE KEY uq_approval_one_active (kind, active_target_id),
  KEY ix_approval_target_status (kind, target_id, status),
  KEY ix_approval_center_status (center_id, status),
  KEY ix_approval_status_time (status, created_at),
  CONSTRAINT fk_ar_center FOREIGN KEY (center_id) REFERENCES center(id),
  CONSTRAINT fk_ar_requester FOREIGN KEY (requester_id) REFERENCES `user`(id),
  CONSTRAINT fk_ar_reviewer FOREIGN KEY (reviewer_id) REFERENCES `user`(id),
  CONSTRAINT ck_ar_desired CHECK (kind = 'CENTER' OR desired_public IS NOT NULL),
  CONSTRAINT ck_ar_reviewed CHECK (status = 'PENDING' OR (reviewer_id IS NOT NULL AND reviewed_at IS NOT NULL)),
  CONSTRAINT ck_ar_review_reason CHECK (status NOT IN ('HELD','REJECTED') OR review_reason IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 모든 관리자/운영 조치의 통합 감사 로그 (추가만 하고 수정·삭제하지 않음)
-- action 예: APPROVED, REJECTED, HELD, FACILITY_ACTIVATED, FACILITY_DEACTIVATED,
--            FORCE_RESTRICTED, RESTRICTION_LIFTED, CENTER_SUSPENDED, CENTER_RESUMED,
--            MEMBER_RESTRICTED, MEMBER_UNRESTRICTED, CENTER_APPLICATION_REVIEWED, ROLE_GRANTED
CREATE TABLE approval_audit (
  id             VARCHAR(128) NOT NULL,
  request_id     VARCHAR(128) NULL,
  actor_id       VARCHAR(128) NOT NULL,
  action         VARCHAR(50)  NOT NULL,
  kind           ENUM('CENTER','CENTER_APPLICATION','PROGRAM','FACILITY','MEMBER','NOTICE') NOT NULL,
  target_id      VARCHAR(128) NOT NULL,
  reason         TEXT NOT NULL,
  occurred_at    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  previous_state JSON NULL,
  next_state     JSON NULL,
  PRIMARY KEY (id),
  KEY ix_audit_request_time (request_id, occurred_at),
  KEY ix_audit_target_time (kind, target_id, occurred_at),
  KEY ix_audit_actor_time (actor_id, occurred_at),
  CONSTRAINT fk_audit_request FOREIGN KEY (request_id) REFERENCES approval_request(id),
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor_id) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 8. 공지사항
-- ---------------------------------------------------------------------

CREATE TABLE notice (
  id             VARCHAR(128) NOT NULL,
  display_number BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '삭제·수정해도 재발급하지 않음',
  title          VARCHAR(255) NOT NULL,
  content        TEXT NOT NULL COMMENT '일반 텍스트. HTML로 렌더링하지 않음',
  category       ENUM('GENERAL','IMPORTANT','MAINTENANCE','EVENT') NOT NULL DEFAULT 'GENERAL',
  pinned         BOOLEAN NOT NULL DEFAULT FALSE,
  author_id      VARCHAR(128) NOT NULL,
  views          BIGINT UNSIGNED NOT NULL DEFAULT 0,
  created_at     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at     DATETIME(3) NULL,
  version        INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_notice_display_number (display_number),
  KEY ix_notice_list (deleted_at, pinned, created_at),
  KEY ix_notice_category (category, created_at),
  CONSTRAINT fk_notice_author FOREIGN KEY (author_id) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE notice_image (
  notice_id VARCHAR(128) NOT NULL,
  image_id  VARCHAR(128) NOT NULL,
  position  TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (notice_id, image_id),
  UNIQUE KEY uq_notice_image_position (notice_id, position),
  KEY ix_notice_image_image (image_id),
  CONSTRAINT fk_notice_image_notice FOREIGN KEY (notice_id) REFERENCES notice(id),
  CONSTRAINT fk_notice_image_image FOREIGN KEY (image_id) REFERENCES image(id),
  CONSTRAINT ck_notice_image_position CHECK (position BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 9. 표시번호 발급 카운터
-- ---------------------------------------------------------------------

-- 사용법(한 트랜잭션 안에서):
--   INSERT INTO display_number_sequence (kind, business_day, current_value) VALUES ('C', ?, 1)
--     ON DUPLICATE KEY UPDATE current_value = current_value + 1;
--   SELECT current_value FROM display_number_sequence WHERE kind='C' AND business_day=? ;
--   → CONCAT('C-', DATE_FORMAT(?, '%Y%m%d'), '-', LPAD(current_value, 4, '0')) 로 신청 행 INSERT 후 COMMIT
-- business_day는 Asia/Seoul 기준 날짜. 과거 'L' 번호는 이관 데이터용이라 새로 발급하지 않는다.
CREATE TABLE display_number_sequence (
  kind         ENUM('C','F','S') NOT NULL COMMENT 'C=수강 신청, F=시설 예약, S=상담 (client Utils/reservationNumbers.js 기준)',
  business_day DATE NOT NULL,
  current_value BIGINT UNSIGNED NOT NULL,
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (kind, business_day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- =====================================================================
-- DB 제약만으로 보장할 수 없어 백엔드 트랜잭션에서 처리할 것
-- =====================================================================
-- 1. 정원: program 행을 SELECT ... FOR UPDATE로 잠근 뒤 APPLIED 수 < capacity 확인 후 INSERT
-- 2. 시설 예약 겹침: facility 행을 FOR UPDATE로 잠근 뒤 반열린 구간 [start, end)로 검사
--      new_start < existing_end AND new_end > existing_start
--      (CONFIRMED/PENDING 예약과 deleted_at IS NULL인 차단 시간만 점유)
-- 3. 예약 시간이 시설 운영시간·요일·slot_minutes 단위에 맞는지, 센터가 OPEN·ACTIVE인지 검증
-- 4. 상담 확정: 상담 COMPLETED + 본인 동의 → 1번과 같은 경로로 신청 생성 → status=CONFIRMED
-- 5. 센터 승인: center 생성 + center_sport + center_operator + user.role 승격 + 신청 APPROVED + 감사 로그
-- 6. 다형 참조(approval_request.target_id, approval_audit.target_id) 존재 여부 검증
-- 7. 요청 본문의 userId/role은 신뢰하지 말고 인증된 세션에서 꺼내 쓴다

-- =====================================================================
-- (선택) 앱 전용 계정 예시 — 비밀번호는 직접 정하고 이 파일에 적지 말 것
-- =====================================================================
-- CREATE USER 'playon_app'@'%' IDENTIFIED BY '<직접 입력>';
-- GRANT SELECT, INSERT, UPDATE, DELETE ON playon.* TO 'playon_app'@'%';
-- 감사 로그를 수정 불가로 만들려면 DB 전체(playon.*) 대신 테이블별로 GRANT하고,
-- approval_audit에는 SELECT, INSERT만 부여한다. (DB 단위 권한은 테이블 단위 REVOKE로 뺄 수 없음)
