-- =====================================================================
-- PLAYON 최종 통합 데이터베이스 스키마 (schema.sql)
-- Target  : MySQL 8.4 LTS (로컬 Docker playon-mysql · AWS RDS) · InnoDB · utf8mb4
-- Tables  : 총 29개 (외래키 의존성 순 정렬, 빈 DB에서 단번에 실행 가능)
-- Charset : utf8mb4 / utf8mb4_0900_ai_ci · Timezone : UTC (+00:00)
-- Usage   : 대상 DB를 먼저 생성·선택한 뒤 실행합니다.
--           mysql -u <user> -p <db_name> < server/db/schema.sql
-- =====================================================================
--
-- [도메인별 테이블 구성 (총 29개)]
--   1. 회원·인증 (5)       : user, user_consent, user_social_account, password_reset_token, auth_session
--   2. 이미지 (2)          : image, image_data
--   3. 센터·일정·할인 (7)  : center, center_sport, center_operator, center_application,
--                            user_registered_center, center_schedules, center_discounts
--   4. 프로그램·수강 (3)   : program, program_weekday, program_application
--   5. 시설·대관 (4)       : facility, facility_weekday, facility_reservation, facility_blocked_time
--   6. 상담 (2)            : consultation, consultation_history
--   7. 승인·감사 (2)       : approval_request, approval_audit
--   8. 공지·문의 (3)       : notice, notice_image, inquiry
--   9. 채번 (1)            : display_number_sequence
-- =====================================================================

SET NAMES utf8mb4;

-- ---------------------------------------------------------------------
-- 1. 회원 / 인증 (5개 테이블)
-- ---------------------------------------------------------------------

CREATE TABLE `user` (
  id                VARCHAR(128) NOT NULL COMMENT '회원 고유 ID (UUID 또는 고정 데모 ID)',
  username          VARCHAR(20)  NULL COMMENT '선택 로그인 아이디 (일반 가입·소셜 계정 모두 NULL 허용, 대소문자 무시 UNIQUE)',
  display_name      VARCHAR(50)  NOT NULL COMMENT '회원 닉네임(이름)',
  email             VARCHAR(254) NOT NULL COMMENT '로그인 이메일 (저장 전 trim + 소문자 정규화)',
  email_verified_at DATETIME(3)  NULL COMMENT '이메일 인증 완료 시각 (일반 가입 인증 및 소셜 로그인 시 기록)',
  phone             VARCHAR(20)  NULL COMMENT '연락처 (선택 입력)',
  birth_date        DATE         NULL COMMENT '생년월일 (선택 입력, 1900-01-01 이상)',
  role              ENUM('USER','CENTER_OPERATOR','ADMIN') NOT NULL DEFAULT 'USER' COMMENT '회원 권한 (일반회원 / 센터 운영자 / 플랫폼 관리자)',
  is_guest          BOOLEAN      NOT NULL DEFAULT FALSE COMMENT '원클릭 게스트 임시 체험 계정 여부 (로그아웃 또는 1시간 경과 시 자동 삭제)',
  account_status    ENUM('ACTIVE','RESTRICTED','WITHDRAWN') NOT NULL DEFAULT 'ACTIVE' COMMENT '계정 상태 (정상 / 이용 제한 / 탈퇴)',
  restricted_reason TEXT         NULL COMMENT '이용 제한 사유',
  restricted_at     DATETIME(3)  NULL COMMENT '이용 제한 처리 시각',
  restricted_by     VARCHAR(128) NULL COMMENT '이용 제한 처리 관리자 ID',
  password_hash     VARCHAR(255) NULL COMMENT 'Node crypto scrypt 비밀번호 해시 (소셜 전용 계정은 NULL)',
  joined_at         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '가입 일시 (UTC)',
  updated_at        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '최종 수정 일시',
  last_login_at     DATETIME(3)  NULL COMMENT '최근 로그인 일시',
  deleted_at        DATETIME(3)  NULL COMMENT '회원 탈퇴(소프트 삭제) 일시',
  version           INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '낙관적 잠금 버전',
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_username (username),
  UNIQUE KEY uq_user_email (email),
  KEY ix_user_role_status (role, account_status),
  KEY ix_user_guest_joined (is_guest, joined_at),
  CONSTRAINT fk_user_restricted_by FOREIGN KEY (restricted_by) REFERENCES `user`(id),
  CONSTRAINT ck_user_username CHECK (username IS NULL OR REGEXP_LIKE(username, '^[A-Za-z][A-Za-z0-9_]{3,19}$')),
  CONSTRAINT ck_user_birth CHECK (birth_date IS NULL OR birth_date >= '1900-01-01'),
  CONSTRAINT ck_user_restricted CHECK (account_status <> 'RESTRICTED' OR restricted_at IS NOT NULL),
  CONSTRAINT ck_user_withdrawn CHECK ((account_status = 'WITHDRAWN') = (deleted_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='회원 계정 마스터 (일반회원·센터 운영자·관리자 통합 관리)';

CREATE TABLE user_consent (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '약관 동의 이력 순번',
  user_id         VARCHAR(128) NOT NULL COMMENT '동의 회원 ID',
  consent_type    ENUM('TERMS','PRIVACY','MARKETING','LOCATION') NOT NULL COMMENT '동의 항목 (이용약관 / 개인정보 / 마케팅 / 위치정보)',
  consent_version VARCHAR(50)  NOT NULL COMMENT '약관 문서 버전 (예: 2026-11-01)',
  agreed_at       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '동의 일시',
  withdrawn_at    DATETIME(3)  NULL COMMENT '동의 철회 일시',
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_consent (user_id, consent_type, consent_version),
  CONSTRAINT fk_consent_user FOREIGN KEY (user_id) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='회원 약관·개인정보·위치정보 동의 이력';

CREATE TABLE user_social_account (
  id               VARCHAR(128) NOT NULL COMMENT '소셜 연동 고유 ID',
  user_id          VARCHAR(128) NOT NULL COMMENT '연동 회원 ID',
  provider         ENUM('KAKAO','GOOGLE') NOT NULL COMMENT '소셜 로그인 공급자',
  provider_user_id VARCHAR(255) NOT NULL COMMENT '공급자 고유 사용자 식별자(sub)',
  provider_email   VARCHAR(254) NULL COMMENT '공급자 제공 이메일 (참고용)',
  linked_at        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '연동 일시',
  unlinked_at      DATETIME(3)  NULL COMMENT '연동 해제 일시',
  PRIMARY KEY (id),
  UNIQUE KEY uq_social_provider_user (provider, provider_user_id),
  KEY ix_social_user (user_id),
  CONSTRAINT fk_social_user FOREIGN KEY (user_id) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='소셜 로그인(카카오·구글) 계정 연결 정보';

CREATE TABLE password_reset_token (
  id          VARCHAR(128) NOT NULL COMMENT '토큰 레코드 ID',
  user_id     VARCHAR(128) NOT NULL COMMENT '대상 회원 ID',
  token_hash  CHAR(64)     NOT NULL COMMENT '1회용 재설정 토큰 SHA-256 해시',
  created_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '발급 일시',
  expires_at  DATETIME(3)  NOT NULL COMMENT '만료 일시',
  used_at     DATETIME(3)  NULL COMMENT '사용 완료 일시',
  PRIMARY KEY (id),
  UNIQUE KEY uq_reset_token_hash (token_hash),
  KEY ix_reset_user_time (user_id, created_at),
  CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES `user`(id),
  CONSTRAINT ck_reset_expiry CHECK (expires_at > created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='비밀번호 재설정 1회용 토큰 (SHA-256 해시 저장)';

CREATE TABLE auth_session (
  id           VARCHAR(128) NOT NULL COMMENT '세션 고유 ID',
  user_id      VARCHAR(128) NOT NULL COMMENT '로그인 회원 ID',
  token_hash   CHAR(64)     NOT NULL COMMENT 'httpOnly 세션 쿠키 원본 토큰의 SHA-256 해시',
  user_agent   VARCHAR(255) NULL COMMENT '접속 클라이언트 User-Agent',
  created_at   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '세션 생성 일시',
  last_used_at DATETIME(3)  NULL COMMENT '최근 활동 일시 (유휴 만료 슬라이딩 연장 기준)',
  expires_at   DATETIME(3)  NOT NULL COMMENT '세션 만료 일시',
  revoked_at   DATETIME(3)  NULL COMMENT '로그아웃·이용 제한에 의한 강제 폐기 일시',
  PRIMARY KEY (id),
  UNIQUE KEY uq_session_token_hash (token_hash),
  KEY ix_session_user (user_id, revoked_at, expires_at),
  CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES `user`(id),
  CONSTRAINT ck_session_expiry CHECK (expires_at > created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='서버 측 로그인 세션 저장소 (httpOnly 쿠키 해시 관리)';

-- ---------------------------------------------------------------------
-- 2. 이미지 저장소 (2개 테이블)
-- ---------------------------------------------------------------------

CREATE TABLE image (
  id            VARCHAR(128)    NOT NULL COMMENT '이미지 고유 ID',
  storage_key   VARCHAR(512)    NOT NULL COMMENT '저장소 식별 키 (예: db/<image.id>)',
  public_url    VARCHAR(2048)   NULL COMMENT '외부 공개 URL (선택, blob: URL 저장 금지)',
  original_name VARCHAR(255)    NULL COMMENT '업로드 원본 파일명',
  mime_type     VARCHAR(100)    NOT NULL COMMENT 'MIME 타입 (image/jpeg, image/png, image/webp)',
  byte_size     BIGINT UNSIGNED NOT NULL COMMENT '파일 크기 (바이트, 최대 5MB)',
  uploaded_by   VARCHAR(128)    NOT NULL COMMENT '업로드 회원 ID',
  alt_text      VARCHAR(500)    NULL COMMENT '웹 접근성 대체 텍스트',
  created_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '업로드 일시',
  deleted_at    DATETIME(3)     NULL COMMENT '소프트 삭제 일시',
  PRIMARY KEY (id),
  UNIQUE KEY uq_image_storage_key (storage_key),
  KEY ix_image_uploaded_by (uploaded_by),
  CONSTRAINT fk_image_uploader FOREIGN KEY (uploaded_by) REFERENCES `user`(id),
  CONSTRAINT ck_image_mime CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
  CONSTRAINT ck_image_size CHECK (byte_size > 0 AND byte_size <= 5242880)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='업로드 이미지 메타데이터 (실제 바이너리는 image_data 테이블에 분리 보관)';

CREATE TABLE image_data (
  image_id VARCHAR(128) NOT NULL COMMENT '이미지 메타데이터 ID (image.id 1:1)',
  data     MEDIUMBLOB   NOT NULL COMMENT '원본 이미지 바이너리 (최대 5MB)',
  PRIMARY KEY (image_id),
  CONSTRAINT fk_image_data_image FOREIGN KEY (image_id) REFERENCES image(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='이미지 바이너리 본문 (목록 조회 부하 분리를 위해 image와 1:1 분리)';

-- ---------------------------------------------------------------------
-- 3. 센터 / 일정 / 할인·혜택 (7개 테이블)
-- ---------------------------------------------------------------------

CREATE TABLE center (
  id                      VARCHAR(128)  NOT NULL COMMENT '체육센터 고유 ID',
  name                    VARCHAR(150)  NOT NULL COMMENT '체육센터 이름',
  region                  VARCHAR(150)  NULL COMMENT '시·구 단위 지역명 (예: 서울특별시 영등포구)',
  address                 VARCHAR(300)  NOT NULL COMMENT '도로명 기본 주소 (중복 등록 차단 기준)',
  detail_address          VARCHAR(200)  NULL COMMENT '상세 주소·동/층 (같은 부지 내 별도 시설 구분)',
  latitude                DECIMAL(10,7) NULL COMMENT '위도 (검증된 GPS 좌표만 저장, NULL이면 반경 검색 제외)',
  longitude               DECIMAL(10,7) NULL COMMENT '경도',
  description             TEXT          NULL COMMENT '센터 소개 문구',
  facilities_info         TEXT          NULL COMMENT '주요 보유 시설 안내 텍스트',
  operating_hours         TEXT          NOT NULL COMMENT '통합 운영시간 요약 문구',
  weekday_hours           TEXT          NULL COMMENT '평일 운영시간',
  weekend_hours           TEXT          NULL COMMENT '주말 운영시간',
  holidays                TEXT          NULL COMMENT '정기 휴관일 안내',
  discount_note           TEXT          NULL COMMENT '할인·혜택 추가 안내 문구 (자유 서술)',
  website_url             VARCHAR(500)  NULL COMMENT '센터 공식 홈페이지 URL (선택, AI URL 파싱 기본값 연동)',
  approval_status         ENUM('PENDING','HELD','APPROVED','REJECTED') NOT NULL DEFAULT 'APPROVED' COMMENT '입점 승인 상태',
  operation_status        ENUM('ACTIVE','SUSPENDED') NOT NULL DEFAULT 'ACTIVE' COMMENT '관리자 운영 조치 상태 (정상 / 운영 중지)',
  business_status         ENUM('OPEN','TEMPORARILY_CLOSED','PREPARING') NOT NULL DEFAULT 'OPEN' COMMENT '영업 상태 (운영 중 / 임시 휴관 / 준비 중)',
  suspended_reason        TEXT          NULL COMMENT '운영 중지 사유',
  suspended_at            DATETIME(3)   NULL COMMENT '운영 중지 일시',
  suspended_by            VARCHAR(128)  NULL COMMENT '운영 중지 처리 관리자 ID',
  representative_image_id VARCHAR(128)  NULL COMMENT '대표 이미지 ID (선택)',
  static_map_image_id     VARCHAR(128)  NULL COMMENT '정적 지도 이미지 ID (선택)',
  created_by              VARCHAR(128)  NULL COMMENT '센터 최초 등록자(생성자) 회원 ID (게스트 임시 센터 식별·자동 정리 포함)',
  created_at              DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '등록 일시',
  updated_at              DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '최종 수정 일시',
  deleted_at              DATETIME(3)   NULL COMMENT '센터 삭제 승인 시 소프트 삭제 일시',
  version                 INT UNSIGNED  NOT NULL DEFAULT 1 COMMENT '낙관적 잠금 버전',
  PRIMARY KEY (id),
  KEY ix_center_state (approval_status, operation_status, business_status, deleted_at),
  KEY ix_center_geo (latitude, longitude),
  KEY ix_center_created_by (created_by),
  CONSTRAINT fk_center_rep_image FOREIGN KEY (representative_image_id) REFERENCES image(id) ON DELETE SET NULL,
  CONSTRAINT fk_center_map_image FOREIGN KEY (static_map_image_id) REFERENCES image(id) ON DELETE SET NULL,
  CONSTRAINT fk_center_created_by FOREIGN KEY (created_by) REFERENCES `user`(id) ON DELETE SET NULL,
  CONSTRAINT fk_center_suspended_by FOREIGN KEY (suspended_by) REFERENCES `user`(id),
  CONSTRAINT ck_center_lat CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  CONSTRAINT ck_center_lon CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
  CONSTRAINT ck_center_coords CHECK ((latitude IS NULL) = (longitude IS NULL)),
  CONSTRAINT ck_center_suspended CHECK (operation_status <> 'SUSPENDED' OR suspended_at IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='공공·민간 스포츠센터 마스터 (위치·운영시간·홈페이지·할인안내·상태 관리)';

CREATE TABLE center_sport (
  center_id VARCHAR(128) NOT NULL COMMENT '체육센터 ID',
  sport     VARCHAR(100) NOT NULL COMMENT '제공 운동 종목명 (예: 수영, 헬스, 배드민턴)',
  PRIMARY KEY (center_id, sport),
  KEY ix_center_sport_sport (sport),
  CONSTRAINT fk_center_sport_center FOREIGN KEY (center_id) REFERENCES center(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='센터별 제공 운동 종목 매핑 (다대다 정규화)';

CREATE TABLE center_operator (
  id                VARCHAR(128) NOT NULL COMMENT '운영자 멤버십 ID',
  user_id           VARCHAR(128) NOT NULL COMMENT '운영자 회원 ID',
  center_id         VARCHAR(128) NOT NULL COMMENT '운영 대상 센터 ID',
  membership_status ENUM('ACTIVE','REVOKED') NOT NULL DEFAULT 'ACTIVE' COMMENT '운영 권한 상태 (활성 / 회수)',
  granted_by        VARCHAR(128) NOT NULL COMMENT '권한 부여 관리자 ID',
  granted_at        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '권한 부여 일시',
  revoked_by        VARCHAR(128) NULL COMMENT '권한 회수 관리자 ID',
  revoked_at        DATETIME(3)  NULL COMMENT '권한 회수 일시',
  version           INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '낙관적 잠금 버전',
  PRIMARY KEY (id),
  UNIQUE KEY uq_center_operator_user_center (user_id, center_id),
  KEY ix_center_operator_center_status (center_id, membership_status),
  CONSTRAINT fk_operator_user FOREIGN KEY (user_id) REFERENCES `user`(id),
  CONSTRAINT fk_operator_center FOREIGN KEY (center_id) REFERENCES center(id),
  CONSTRAINT fk_operator_granted_by FOREIGN KEY (granted_by) REFERENCES `user`(id),
  CONSTRAINT fk_operator_revoked_by FOREIGN KEY (revoked_by) REFERENCES `user`(id),
  CONSTRAINT ck_operator_revoked CHECK ((membership_status = 'REVOKED') = (revoked_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='센터-운영자 소유 및 관리 권한 매핑';

CREATE TABLE center_application (
  id                       VARCHAR(128)  NOT NULL COMMENT '센터 입점 신청 ID',
  owner_id                 VARCHAR(128)  NOT NULL COMMENT '신청 회원 ID',
  proposed_name            VARCHAR(150)  NOT NULL COMMENT '신청 센터명',
  proposed_region          VARCHAR(150)  NULL COMMENT '신청 지역명',
  proposed_address         VARCHAR(300)  NOT NULL COMMENT '신청 도로명 주소',
  proposed_detail_address  VARCHAR(200)  NULL COMMENT '신청 상세 주소',
  proposed_latitude        DECIMAL(10,7) NULL COMMENT '신청 위도',
  proposed_longitude       DECIMAL(10,7) NULL COMMENT '신청 경도',
  proposed_sports          JSON          NOT NULL COMMENT '신청 제공 종목 문자열 배열 (승인 시 center_sport로 정규화)',
  proposed_description     TEXT          NULL COMMENT '신청 센터 소개',
  proposed_facilities_info TEXT          NULL COMMENT '신청 주요 시설 안내',
  proposed_operating_hours TEXT          NOT NULL COMMENT '신청 통합 운영시간',
  proposed_weekday_hours   TEXT          NULL COMMENT '신청 평일 운영시간',
  proposed_weekend_hours   TEXT          NULL COMMENT '신청 주말 운영시간',
  proposed_holidays        TEXT          NULL COMMENT '신청 휴관일',
  proposed_website_url     VARCHAR(500)  NULL COMMENT '신청 공식 홈페이지 URL (선택)',
  representative_image_id  VARCHAR(128)  NULL COMMENT '신청 대표 이미지 ID (선택)',
  static_map_image_id      VARCHAR(128)  NULL COMMENT '신청 지도 이미지 ID (선택)',
  representative_name      VARCHAR(100)  NOT NULL COMMENT '대표자 또는 운영기관·담당자명',
  contact                  VARCHAR(20)   NOT NULL COMMENT '센터 공식 연락처',
  submitted_at             DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '신청 제출 일시',
  approval_status          ENUM('PENDING','HELD','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING' COMMENT '심사 상태',
  reviewed_by              VARCHAR(128)  NULL COMMENT '심사 관리자 ID',
  reviewed_at              DATETIME(3)   NULL COMMENT '심사 처리 일시',
  review_reason            TEXT          NULL COMMENT '반려·보류 사유',
  approved_center_id       VARCHAR(128)  NULL COMMENT '승인 후 생성된 center.id',
  updated_at               DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '최종 수정 일시',
  version                  INT UNSIGNED  NOT NULL DEFAULT 1 COMMENT '낙관적 잠금 버전',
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='신규 스포츠센터 등록 신청 및 관리자 심사 이력';

CREATE TABLE user_registered_center (
  user_id    VARCHAR(128) NOT NULL COMMENT '등록 회원 ID',
  center_id  VARCHAR(128) NOT NULL COMMENT '이용 등록 센터 ID',
  created_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '센터 등록 일시',
  PRIMARY KEY (user_id, center_id),
  KEY ix_urc_user_created (user_id, created_at),
  KEY ix_urc_center (center_id),
  CONSTRAINT fk_urc_user FOREIGN KEY (user_id) REFERENCES `user`(id),
  CONSTRAINT fk_urc_center FOREIGN KEY (center_id) REFERENCES center(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='회원별 내 이용 센터 다중 등록 매핑 (수강·대관·일정·AI 시간표 필터 기준)';

CREATE TABLE center_schedules (
  id            VARCHAR(128) NOT NULL COMMENT '센터 일정 고유 ID',
  center_id     VARCHAR(128) NOT NULL COMMENT '대상 센터 ID',
  title         VARCHAR(150) NOT NULL COMMENT '일정 제목 (예: 정기 휴관일, 신규회원 접수)',
  schedule_type ENUM('HOLIDAY','EXISTING_REG','NEW_REG','LOTTERY','EVENT') NOT NULL COMMENT '일정 유형 (휴관 / 기존접수 / 신규접수 / 추첨·발표 / 행사)',
  start_date    DATE         NOT NULL COMMENT '일정 시작일 (단일 일정은 start_date = end_date)',
  end_date      DATE         NOT NULL COMMENT '일정 종료일',
  memo          TEXT         NULL COMMENT '상세 안내 메모',
  created_at    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '등록 일시',
  updated_at    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '최종 수정 일시',
  PRIMARY KEY (id),
  KEY ix_center_schedules_range (center_id, start_date, end_date),
  CONSTRAINT fk_center_schedules_center FOREIGN KEY (center_id) REFERENCES center(id) ON DELETE CASCADE,
  CONSTRAINT ck_center_schedules_dates CHECK (start_date <= end_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='센터 월간 공식 일정표 (휴관일·접수 기간·추첨 발표·행사 관리)';

CREATE TABLE center_discounts (
  id                  VARCHAR(128) NOT NULL COMMENT '할인 항목 고유 ID',
  center_id           VARCHAR(128) NOT NULL COMMENT '대상 센터 ID',
  target_group        VARCHAR(150) NOT NULL COMMENT '감면 대상자 (예: 국가유공자, 다둥이 행복카드, 경로우대)',
  discount_rate       VARCHAR(50)  NOT NULL COMMENT '감면율·혜택 (예: 50%, 30%, 10%)',
  required_docs       VARCHAR(300) NOT NULL DEFAULT '' COMMENT '필요 증빙 서류',
  is_instant_discount BOOLEAN      NOT NULL DEFAULT FALSE COMMENT '즉시감면(비대면·행정정보 연동) 가능 여부',
  details             TEXT         NULL COMMENT '세부 적용 조건 및 유의사항',
  display_order       INT          NOT NULL DEFAULT 0 COMMENT '화면 표시 정렬 순서',
  created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '등록 일시',
  updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '최종 수정 일시',
  PRIMARY KEY (id),
  KEY ix_center_discounts_order (center_id, display_order, created_at),
  CONSTRAINT fk_center_discounts_center FOREIGN KEY (center_id) REFERENCES center(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='센터별 구조화 할인·감면 혜택 표 데이터';

-- ---------------------------------------------------------------------
-- 4. 프로그램 / 수강 신청 (3개 테이블)
-- ---------------------------------------------------------------------

CREATE TABLE program (
  id                  VARCHAR(128)  NOT NULL COMMENT '프로그램(강좌) 고유 ID',
  center_id           VARCHAR(128)  NOT NULL COMMENT '소속 체육센터 ID',
  name                VARCHAR(150)  NOT NULL COMMENT '프로그램명',
  sport               VARCHAR(100)  NOT NULL COMMENT '운동 종목',
  description         TEXT          NOT NULL COMMENT '강좌 상세 설명',
  image_id            VARCHAR(128)  NULL COMMENT '대표 이미지 ID (선택)',
  fee                 DECIMAL(12,2) NOT NULL COMMENT '월 수강료 (원, 현장 결제 기준)',
  start_date          DATE          NOT NULL COMMENT '수강 시작일',
  end_date            DATE          NOT NULL COMMENT '수강 종료일',
  start_time          TIME          NOT NULL COMMENT '수업 시작 시각',
  end_time            TIME          NOT NULL COMMENT '수업 종료 시각',
  capacity            INT UNSIGNED  NOT NULL COMMENT '모집 정원',
  application_start   DATETIME(3)   NOT NULL COMMENT '접수 시작 일시',
  application_end     DATETIME(3)   NOT NULL COMMENT '접수 마감 일시',
  application_type    ENUM('DIRECT','CONSULTATION') NOT NULL DEFAULT 'DIRECT' COMMENT '신청 방식 (즉시 신청 / 상담 후 확정)',
  visibility          ENUM('PUBLIC','PRIVATE') NOT NULL DEFAULT 'PRIVATE' COMMENT '공개 상태 (공개 / 비공개)',
  recruitment_control ENUM('ACTIVE','PAUSED') NOT NULL DEFAULT 'ACTIVE' COMMENT '모집 제어 (모집 중 / 일시 중지)',
  restricted          BOOLEAN       NOT NULL DEFAULT FALSE COMMENT '관리자 강제 제한 여부',
  restricted_reason   TEXT          NULL COMMENT '강제 제한 사유',
  restricted_at       DATETIME(3)   NULL COMMENT '강제 제한 일시',
  restricted_by       VARCHAR(128)  NULL COMMENT '강제 제한 처리 관리자 ID',
  created_by          VARCHAR(128)  NOT NULL COMMENT '등록자 ID',
  updated_by          VARCHAR(128)  NOT NULL COMMENT '최종 수정자 ID',
  created_at          DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '등록 일시',
  updated_at          DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '최종 수정 일시',
  deleted_at          DATETIME(3)   NULL COMMENT '소프트 삭제 일시',
  version             INT UNSIGNED  NOT NULL DEFAULT 1 COMMENT '낙관적 잠금 버전',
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='센터별 생활체육 강좌·프로그램 마스터';

CREATE TABLE program_weekday (
  program_id VARCHAR(128)     NOT NULL COMMENT '프로그램 ID',
  weekday    TINYINT UNSIGNED NOT NULL COMMENT '수업 요일 (0=일, 1=월, 2=화, 3=수, 4=목, 5=금, 6=토)',
  PRIMARY KEY (program_id, weekday),
  CONSTRAINT fk_program_weekday_program FOREIGN KEY (program_id) REFERENCES program(id),
  CONSTRAINT ck_program_weekday CHECK (weekday BETWEEN 0 AND 6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='프로그램별 주간 수업 요일 매핑';

CREATE TABLE program_application (
  id                    VARCHAR(128)  NOT NULL COMMENT '수강 신청 고유 ID',
  user_id               VARCHAR(128)  NOT NULL COMMENT '신청 회원 ID',
  program_id            VARCHAR(128)  NOT NULL COMMENT '신청 프로그램 ID',
  display_number        VARCHAR(40)   NOT NULL COMMENT '수강 신청 표시번호 (C-YYYYMMDD-0001)',
  enrollment_status     ENUM('APPLIED','CANCELLED') NOT NULL DEFAULT 'APPLIED' COMMENT '수강 상태 (신청 완료 / 취소)',
  source                ENUM('DIRECT','CONSULTATION') NOT NULL DEFAULT 'DIRECT' COMMENT '신청 경로 (즉시 신청 / 상담 후 확정)',
  applied_at            DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '신청 일시',
  cancelled_at          DATETIME(3)   NULL COMMENT '취소 일시',
  cancelled_by          VARCHAR(128)  NULL COMMENT '취소 처리자 ID (본인 또는 운영자)',
  fee_snapshot          DECIMAL(12,2) NULL COMMENT '신청 시점 수강료 스냅샷',
  program_name_snapshot VARCHAR(150)  NULL COMMENT '신청 시점 프로그램명 스냅샷',
  center_name_snapshot  VARCHAR(150)  NULL COMMENT '신청 시점 센터명 스냅샷',
  schedule_snapshot     JSON          NULL COMMENT '신청 시점 수업 일정 스냅샷',
  updated_at            DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '최종 수정 일시',
  version               INT UNSIGNED  NOT NULL DEFAULT 1 COMMENT '낙관적 잠금 버전',
  active_program_id     VARCHAR(128)  GENERATED ALWAYS AS (IF(enrollment_status = 'APPLIED', program_id, NULL)) STORED
                                      COMMENT '유효 신청 시에만 값이 채워지는 생성 열 (회원·프로그램당 중복 신청 1건 제한)',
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='회원별 프로그램 수강 신청 및 취소 이력';

-- ---------------------------------------------------------------------
-- 5. 시설 / 대관 예약 (4개 테이블)
-- ---------------------------------------------------------------------

CREATE TABLE facility (
  id                VARCHAR(128)      NOT NULL COMMENT '대관 시설 고유 ID',
  center_id         VARCHAR(128)      NOT NULL COMMENT '소속 체육센터 ID',
  name              VARCHAR(150)      NOT NULL COMMENT '시설명 (예: 실내 배드민턴 코트)',
  type              VARCHAR(100)      NOT NULL COMMENT '시설 유형 (예: 실내체육관, 축구장, 테니스코트)',
  description       TEXT              NOT NULL COMMENT '시설 소개',
  rules             TEXT              NOT NULL COMMENT '이용 수칙 및 주의사항',
  location          VARCHAR(200)      NOT NULL COMMENT '센터 내 상세 위치',
  max_capacity      INT UNSIGNED      NULL COMMENT '최대 수용 인원',
  open_time         TIME              NOT NULL COMMENT '대관 시작 시각',
  close_time        TIME              NOT NULL COMMENT '대관 종료 시각',
  slot_minutes      SMALLINT UNSIGNED NOT NULL COMMENT '예약 단위 시간 (30 / 60 / 120분)',
  hourly_fee        DECIMAL(12,2)     NOT NULL COMMENT '시간당 이용 요금 (원, 현장 결제 기준)',
  image_id          VARCHAR(128)      NULL COMMENT '대표 이미지 ID (선택)',
  visibility        ENUM('PUBLIC','PRIVATE') NOT NULL DEFAULT 'PRIVATE' COMMENT '공개 상태 (공개 / 비공개)',
  booking_control   ENUM('ACTIVE','PAUSED') NOT NULL DEFAULT 'ACTIVE' COMMENT '예약 제어 (예약 가능 / 일시 중지)',
  restricted        BOOLEAN           NOT NULL DEFAULT FALSE COMMENT '관리자 강제 제한 여부',
  restricted_reason TEXT              NULL COMMENT '강제 제한 사유',
  restricted_at     DATETIME(3)       NULL COMMENT '강제 제한 일시',
  restricted_by     VARCHAR(128)      NULL COMMENT '강제 제한 처리 관리자 ID',
  created_by        VARCHAR(128)      NOT NULL COMMENT '등록자 ID',
  updated_by        VARCHAR(128)      NOT NULL COMMENT '최종 수정자 ID',
  created_at        DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '등록 일시',
  updated_at        DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '최종 수정 일시',
  deleted_at        DATETIME(3)       NULL COMMENT '소프트 삭제 일시',
  version           INT UNSIGNED      NOT NULL DEFAULT 1 COMMENT '낙관적 잠금 버전',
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='센터별 대관 가능 체육시설 마스터';

CREATE TABLE facility_weekday (
  facility_id VARCHAR(128)     NOT NULL COMMENT '시설 ID',
  weekday     TINYINT UNSIGNED NOT NULL COMMENT '대관 운영 요일 (0=일, 1=월, 2=화, 3=수, 4=목, 5=금, 6=토)',
  PRIMARY KEY (facility_id, weekday),
  CONSTRAINT fk_facility_weekday_facility FOREIGN KEY (facility_id) REFERENCES facility(id),
  CONSTRAINT ck_facility_weekday CHECK (weekday BETWEEN 0 AND 6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='대관 시설별 주간 운영 요일 매핑';

CREATE TABLE facility_reservation (
  id                 VARCHAR(128)  NOT NULL COMMENT '시설 예약 고유 ID',
  user_id            VARCHAR(128)  NOT NULL COMMENT '예약 회원 ID',
  facility_id        VARCHAR(128)  NOT NULL COMMENT '예약 대상 시설 ID',
  display_number     VARCHAR(40)   NOT NULL COMMENT '시설 예약 표시번호 (F-YYYYMMDD-0001)',
  reservation_date   DATE          NOT NULL COMMENT '이용 예정일',
  start_time         TIME          NOT NULL COMMENT '이용 시작 시각',
  end_time           TIME          NOT NULL COMMENT '이용 종료 시각',
  reservation_status ENUM('CONFIRMED','PENDING','CANCELLED') NOT NULL DEFAULT 'CONFIRMED' COMMENT '예약 상태 (확정 / 대기 / 취소)',
  estimated_fee      DECIMAL(12,2) NOT NULL COMMENT '예상 이용 요금 (현장 결제)',
  applied_at         DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '예약 신청 일시',
  updated_at         DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '최종 수정 일시',
  cancelled_at       DATETIME(3)   NULL COMMENT '예약 취소 일시',
  cancelled_by       VARCHAR(128)  NULL COMMENT '취소 처리자 ID',
  version            INT UNSIGNED  NOT NULL DEFAULT 1 COMMENT '낙관적 잠금 버전',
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='회원별 체육시설 대관 예약 및 변경·취소 내역';

CREATE TABLE facility_blocked_time (
  id           VARCHAR(128) NOT NULL COMMENT '차단 슬롯 고유 ID',
  facility_id  VARCHAR(128) NOT NULL COMMENT '대상 시설 ID',
  blocked_date DATE         NOT NULL COMMENT '예약 차단 날짜',
  start_time   TIME         NOT NULL COMMENT '차단 시작 시각',
  end_time     TIME         NOT NULL COMMENT '차단 종료 시각',
  reason       TEXT         NULL COMMENT '차단 사유 (점검·행사 등)',
  created_by   VARCHAR(128) NOT NULL COMMENT '차단 등록 운영자 ID',
  created_at   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '등록 일시',
  deleted_by   VARCHAR(128) NULL COMMENT '차단 해제 운영자 ID',
  deleted_at   DATETIME(3)  NULL COMMENT '차단 해제(소프트 삭제) 일시',
  PRIMARY KEY (id),
  KEY ix_fbt_facility_date (facility_id, blocked_date, deleted_at, start_time, end_time),
  CONSTRAINT fk_fbt_facility FOREIGN KEY (facility_id) REFERENCES facility(id),
  CONSTRAINT fk_fbt_creator FOREIGN KEY (created_by) REFERENCES `user`(id),
  CONSTRAINT fk_fbt_deleter FOREIGN KEY (deleted_by) REFERENCES `user`(id),
  CONSTRAINT ck_fbt_times CHECK (start_time < end_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='운영자 시설 대관 불가(차단) 시간대 관리';

-- ---------------------------------------------------------------------
-- 6. 상담 (2개 테이블)
-- ---------------------------------------------------------------------

CREATE TABLE consultation (
  id                       VARCHAR(128)  NOT NULL COMMENT '상담 신청 고유 ID',
  program_id               VARCHAR(128)  NOT NULL COMMENT '상담 대상 프로그램 ID',
  user_id                  VARCHAR(128)  NOT NULL COMMENT '신청 회원 ID',
  center_id                VARCHAR(128)  NOT NULL COMMENT '소속 센터 ID (조회 성능용 비정규화, 서비스 검증)',
  display_number           VARCHAR(40)   NOT NULL COMMENT '상담 표시번호 (S-YYYYMMDD-0001)',
  contact                  VARCHAR(20)   NOT NULL COMMENT '회신 연락처',
  method                   ENUM('PHONE','VISIT') NOT NULL COMMENT '상담 방식 (전화 상담 / 방문 상담)',
  preferred_contact_time   VARCHAR(100)  NULL COMMENT '희망 연락 시간대',
  message                  VARCHAR(1000) NULL COMMENT '상담 요청 내용',
  consented_at             DATETIME(3)   NOT NULL COMMENT '개인정보 수집·이용 동의 일시',
  consent_version          VARCHAR(50)   NULL COMMENT '동의 약관 버전',
  status                   ENUM('RECEIVED','IN_PROGRESS','COMPLETED','CONFIRMED','CANCELLED') NOT NULL DEFAULT 'RECEIVED'
                                         COMMENT '상담 진행 상태 (접수 / 진행 중 / 완료 / 수강 확정 / 취소)',
  confirmed_application_id VARCHAR(128)  NULL COMMENT '수강 확정 시 연결된 program_application.id',
  memo                     TEXT          NULL COMMENT '운영자 내부 메모 (회원 응답 비노출)',
  created_at               DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '신청 일시',
  updated_at               DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '최종 수정 일시',
  cancelled_at             DATETIME(3)   NULL COMMENT '취소 일시',
  version                  INT UNSIGNED  NOT NULL DEFAULT 1 COMMENT '낙관적 잠금 버전',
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='상담형 프로그램 사전 상담 신청 및 수강 확정 연계';

CREATE TABLE consultation_history (
  id              VARCHAR(128) NOT NULL COMMENT '상태 이력 고유 ID',
  consultation_id VARCHAR(128) NOT NULL COMMENT '대상 상담 ID',
  status          ENUM('RECEIVED','IN_PROGRESS','COMPLETED','CONFIRMED','CANCELLED') NOT NULL COMMENT '변경 후 상담 상태',
  changed_by      VARCHAR(128) NOT NULL COMMENT '상태 변경자 ID (회원 또는 운영자)',
  changed_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '상태 변경 일시',
  PRIMARY KEY (id),
  KEY ix_ch_consultation_time (consultation_id, changed_at),
  CONSTRAINT fk_ch_consultation FOREIGN KEY (consultation_id) REFERENCES consultation(id),
  CONSTRAINT fk_ch_changed_by FOREIGN KEY (changed_by) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='상담 상태 전이 감사 이력 (추가 전용)';

-- ---------------------------------------------------------------------
-- 7. 승인 요청 / 감사 이력 (2개 테이블)
-- ---------------------------------------------------------------------

CREATE TABLE approval_request (
  id                       VARCHAR(128)    NOT NULL COMMENT '승인 요청 고유 ID',
  request_number           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '승인 요청 일련번호',
  kind                     ENUM('CENTER','PROGRAM','FACILITY') NOT NULL COMMENT '대상 구분 (센터 삭제 / 프로그램 / 시설)',
  target_id                VARCHAR(128)    NOT NULL COMMENT '대상 엔티티 ID (다형 참조, 서비스 트랜잭션 검증)',
  center_id                VARCHAR(128)    NOT NULL COMMENT '관련 센터 ID',
  requester_id             VARCHAR(128)    NOT NULL COMMENT '요청 운영자 ID',
  reviewer_id              VARCHAR(128)    NULL COMMENT '심사 관리자 ID',
  requested_target_version INT UNSIGNED    NOT NULL COMMENT '요청 시점 대상 엔티티 버전',
  base_public              BOOLEAN         NULL COMMENT '요청 시점 공개 여부',
  desired_public           BOOLEAN         NULL COMMENT '희망 공개 여부 (CENTER 삭제 요청은 NULL)',
  reason                   TEXT            NOT NULL COMMENT '요청 사유',
  review_reason            TEXT            NULL COMMENT '관리자 반려·보류 사유',
  status                   ENUM('PENDING','HELD','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING' COMMENT '승인 처리 상태',
  created_at               DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '요청 일시',
  reviewed_at              DATETIME(3)     NULL COMMENT '심사 완료 일시',
  active_target_id         VARCHAR(128)    GENERATED ALWAYS AS (IF(status IN ('PENDING','HELD'), target_id, NULL)) STORED
                                           COMMENT '대기·보류 상태일 때만 값이 채워지는 생성 열 (대상당 활성 요청 1건 보장)',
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='운영자 센터 삭제 및 공개 전환 승인 요청 큐';

CREATE TABLE approval_audit (
  id             VARCHAR(128) NOT NULL COMMENT '감사 로그 고유 ID',
  request_id     VARCHAR(128) NULL COMMENT '연계 승인 요청 ID (직접 조치는 NULL)',
  actor_id       VARCHAR(128) NOT NULL COMMENT '조치 수행자 ID (관리자·운영자)',
  action         VARCHAR(50)  NOT NULL COMMENT '조치 코드 (APPROVED, CENTER_SUSPENDED, ROLE_GRANTED 등)',
  kind           ENUM('CENTER','CENTER_APPLICATION','PROGRAM','FACILITY','MEMBER','NOTICE') NOT NULL COMMENT '대상 도메인 구분',
  target_id      VARCHAR(128) NOT NULL COMMENT '대상 엔티티 ID',
  reason         TEXT         NOT NULL COMMENT '조치 사유',
  occurred_at    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '조치 발생 일시',
  previous_state JSON         NULL COMMENT '변경 전 상태 스냅샷',
  next_state     JSON         NULL COMMENT '변경 후 상태 스냅샷',
  PRIMARY KEY (id),
  KEY ix_audit_request_time (request_id, occurred_at),
  KEY ix_audit_target_time (kind, target_id, occurred_at),
  KEY ix_audit_actor_time (actor_id, occurred_at),
  CONSTRAINT fk_audit_request FOREIGN KEY (request_id) REFERENCES approval_request(id),
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor_id) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='관리자·운영자 주요 권한·승인·제한 조치 통합 감사 로그 (추가 전용)';

-- ---------------------------------------------------------------------
-- 8. 공지사항 / 고객센터 문의 (3개 테이블)
-- ---------------------------------------------------------------------

CREATE TABLE notice (
  id             VARCHAR(128)    NOT NULL COMMENT '공지사항 고유 ID',
  display_number BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '공지 노출 일련번호 (재발급 없음)',
  title          VARCHAR(255)    NOT NULL COMMENT '공지 제목',
  content        TEXT            NOT NULL COMMENT '공지 본문 (일반 텍스트)',
  category       ENUM('GENERAL','IMPORTANT','MAINTENANCE','EVENT') NOT NULL DEFAULT 'GENERAL' COMMENT '공지 분류 (일반 / 중요 / 점검 / 이벤트)',
  pinned         BOOLEAN         NOT NULL DEFAULT FALSE COMMENT '상단 고정 여부',
  author_id      VARCHAR(128)    NOT NULL COMMENT '작성 관리자 ID',
  views          BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '조회수',
  created_at     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '작성 일시',
  updated_at     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '수정 일시',
  deleted_at     DATETIME(3)     NULL COMMENT '소프트 삭제 일시',
  version        INT UNSIGNED    NOT NULL DEFAULT 1 COMMENT '낙관적 잠금 버전',
  PRIMARY KEY (id),
  UNIQUE KEY uq_notice_display_number (display_number),
  KEY ix_notice_list (deleted_at, pinned, created_at),
  KEY ix_notice_category (category, created_at),
  CONSTRAINT fk_notice_author FOREIGN KEY (author_id) REFERENCES `user`(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='플랫폼 전체 공지사항';

CREATE TABLE notice_image (
  notice_id VARCHAR(128)     NOT NULL COMMENT '공지사항 ID',
  image_id  VARCHAR(128)     NOT NULL COMMENT '첨부 이미지 ID',
  position  TINYINT UNSIGNED NOT NULL COMMENT '이미지 표시 순서 (1~5)',
  PRIMARY KEY (notice_id, image_id),
  UNIQUE KEY uq_notice_image_position (notice_id, position),
  KEY ix_notice_image_image (image_id),
  CONSTRAINT fk_notice_image_notice FOREIGN KEY (notice_id) REFERENCES notice(id),
  CONSTRAINT fk_notice_image_image FOREIGN KEY (image_id) REFERENCES image(id),
  CONSTRAINT ck_notice_image_position CHECK (position BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='공지사항 첨부 이미지 매핑 (공지당 최대 5장)';

CREATE TABLE inquiry (
  id          VARCHAR(128) NOT NULL COMMENT '1:1 문의 고유 ID',
  user_id     VARCHAR(128) NOT NULL COMMENT '문의 작성 회원 ID',
  category    ENUM('RESERVATION','CENTER','ACCOUNT','OTHER') NOT NULL COMMENT '문의 유형 (예약·수강 / 센터 등록·운영 / 계정 / 기타)',
  title       VARCHAR(150) NOT NULL COMMENT '문의 제목',
  content     TEXT         NOT NULL COMMENT '문의 내용 (일반 텍스트)',
  status      ENUM('WAITING','ANSWERED') NOT NULL DEFAULT 'WAITING' COMMENT '답변 상태 (답변 대기 / 답변 완료)',
  answer      TEXT         NULL COMMENT '관리자 답변 내용',
  answered_by VARCHAR(128) NULL COMMENT '답변 관리자 ID',
  answered_at DATETIME(3)  NULL COMMENT '답변 완료 일시',
  created_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '작성 일시',
  updated_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '수정 일시',
  deleted_at  DATETIME(3)  NULL COMMENT '소프트 삭제 일시',
  version     INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '낙관적 잠금 버전',
  PRIMARY KEY (id),
  KEY ix_inquiry_user (user_id, created_at),
  KEY ix_inquiry_status (status, created_at),
  CONSTRAINT fk_inquiry_user FOREIGN KEY (user_id) REFERENCES `user`(id),
  CONSTRAINT fk_inquiry_answerer FOREIGN KEY (answered_by) REFERENCES `user`(id),
  CONSTRAINT ck_inquiry_title CHECK (CHAR_LENGTH(TRIM(title)) > 0),
  CONSTRAINT ck_inquiry_answered CHECK ((status = 'ANSWERED') = (answer IS NOT NULL AND answered_by IS NOT NULL AND answered_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='고객센터 1:1 문의 및 관리자 답변';

-- ---------------------------------------------------------------------
-- 9. 표시번호 발급 카운터 (1개 테이블)
-- ---------------------------------------------------------------------

CREATE TABLE display_number_sequence (
  kind          ENUM('C','F','S') NOT NULL COMMENT '채번 구분 (C=수강 신청, F=시설 대관 예약, S=상담 신청)',
  business_day  DATE              NOT NULL COMMENT '한국(Asia/Seoul) 기준 영업 일자',
  current_value BIGINT UNSIGNED   NOT NULL COMMENT '당일 마지막 발급 순번',
  updated_at    DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '갱신 일시',
  PRIMARY KEY (kind, business_day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='일자별 예약·신청·상담 표시번호(C-/F-/S-YYYYMMDD-0001) 원자 채번 시퀀스';
