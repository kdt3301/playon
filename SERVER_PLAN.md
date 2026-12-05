# PLAYON 백엔드·DB 구현 현황 및 계획 (`SERVER_PLAN.md`)

> 본 문서는 `server/` 소스 코드(`package.json`, `docker-compose.yml`, `src/**`, `db/schema.sql`, `db/seed.sql`, `test/**`)를 직접 전수 분석해 작성한 기준 문서입니다.
> **최종 현행화**: 2026-12-04

---

## 1. 기술 스택 및 실행·DB 환경

### 1) 기술 스택 (`server/package.json`)
- **런타임**: Node.js `>=22.12.0` (팀 기준 24), ESM (`"type": "module"`)
- **웹 프레임워크**: Express `^5.3.0` (async 핸들러 예외 자동 전달)
- **보안·미들웨어**: `helmet` `^8.3.0`, `cors` `^2.8.6`, `cookie-parser` `^1.4.7`, `express-rate-limit` `^8.7.4`
- **데이터베이스 드라이버**: `mysql2` `^3.24.6` (`mysql2/promise`, Raw SQL, ORM 미사용)
- **메일 발송**: `nodemailer` `10.3.1` (`SMTP_HOST` 미설정 시 콘솔 출력 폴백)
- **암호화·테스트**: Node 내장 `node:crypto`(`scrypt`, `sha256`, `randomBytes`, `randomUUID`, `timingSafeEqual`), `node:test`, `node:assert/strict`

### 2) 실행 스크립트 (`server/package.json`)
| 스크립트 | 명령 | 용도 |
|---|---|---|
| `npm run dev` / `start` | `node [--watch] --env-file-if-exists=.env src/server.js` | 로컬 Docker DB 기반 API 서버 (기본 포트 `4000`) |
| `npm run dev:rds` / `start:rds` | `... --env-file-if-exists=.env --env-file=.env.rds src/server.js` | AWS RDS 기반 API 서버 (DB 설정만 `.env.rds`로 덮어쓰기) |
| `npm test` | `node --env-file-if-exists=.env --test 'test/**/*.test.js'` | 전체 통합 테스트 (로컬 Docker DB 전용, 원격 DB 자동 스킵) |
| `npm run db:up` / `db:down` | `docker compose up -d` / `down` | 로컬 MySQL 8.4 컨테이너 기동/중지 |
| `npm run db:reset` | `docker compose down -v && docker compose up -d` | 로컬 볼륨 삭제 후 `schema.sql` → `seed.sql` 재적용 |

### 3) DB 환경 비교
- **로컬 테스트 DB (`server/docker-compose.yml`)**: `mysql:8.4`, 컨테이너 `playon-mysql`, 포트 `3307→3306`, DB `playon`, `utf8mb4_0900_ai_ci`, `TZ=UTC` (`--default-time-zone=+00:00`), 최초 기동 시 `01-schema.sql` → `02-seed.sql` 자동 적용.
- **팀 공용 스테이징 DB (AWS RDS)**: `database-center-1`, MySQL Community `8.4.11`, `ap-northeast-2`, 포트 `3306`, 커스텀 파라미터 그룹 `playon-mysql84` 적용. 구조·데이터 변경 시 `schema.sql`/`seeds/*.sql`/`migrations/*.sql`에 먼저 반영한 뒤 동기화하고 `SERVER_PLAN.md`·`GEMINI_REPORT.md`에 이력을 기록.

---

## 2. 인증·보안·공통 아키텍처 (`server/src/`)

- **앱/서버 분리 (`app.js`, `server.js`)**: `createApp({ db, config, rateLimits, social, mailer })` 팩토리로 의존성 주입 지원, `SIGINT`/`SIGTERM` 그레이스풀 셧다운(최대 10초), 요청별 `X-Request-Id` UUID 부여, JSON 본문 1MB 제한.
- **DB 풀·트랜잭션 (`db.js`)**: `timezone: 'Z'`, `dateStrings: ['DATE']`(업무 날짜 `YYYY-MM-DD` 유지), `decimalNumbers: false`(DECIMAL 정밀도 보존), 커넥션마다 `SET time_zone = '+00:00'`, `withTransaction(pool, fn)`으로 커밋/롤백/릴리스 일원화.
- **공통 오류 형식 (`errors.js`)**: `{ error: { code, message, fieldErrors, requestId } }` 통일, 내부 DB/스택 오류 응답 차단.
- **비밀번호 (`auth/password.js`)**: Node 내장 `scrypt`(`N=16384, r=8, p=1`), `timingSafeEqual` 상수 시간 비교, 미가입 이메일 로그인 타이밍 방어용 `verifyAgainstDummy`.
- **세션·CSRF (`auth/sessions.js`, `auth/middleware.js`)**:
  - `playon_sid` httpOnly·`SameSite=Lax` 브라우저 세션 쿠키(만료일 미지정), DB `auth_session`에는 SHA-256 해시만 저장.
  - 유휴 만료 120분(`SESSION_IDLE_MINUTES`), 60초 간격 슬라이딩 연장(`TOUCH_INTERVAL_SECONDS = 60`), 로그인 시 기존 세션 폐기.
  - 상태 변경 요청에 대해 `checkOrigin`으로 허용 `Origin` 검증(CSRF 이중 방어).
  - `requireAuth`: 비로그인 401, `RESTRICTED` 계정 403 `ACCOUNT_RESTRICTED`(`/auth/me` 조회만 허용). `requireRole(...roles)`: 역할 검증 403.
- **소셜 로그인·메일러 (`auth/social/providers.js`, `auth/mailer.js`)**: 카카오/구글 OAuth 2.0 Authorization Code(구글 PKCE `S256` 적용), 서명 쿠키 `playon_oauth`(10분), 타 방식 가입 이메일 자동 병합 금지(`EMAIL_IN_USE`), SMTP 미설정 시 콘솔 링크 출력.
- **감사·채번·SQL 유틸 (`audit.js`, `numbers.js`, `sql.js`)**: `writeAudit`(`approval_audit` 추가 전용), `pageParams`(기본 20, 최대 100), `allocateDisplayNumber`(`display_number_sequence` `LAST_INSERT_ID` 원자 채번 → `C|F|S-YYYYMMDD-0001`), `likeTerm`(`\`, `%`, `_` 이스케이프).

---

## 3. 구현 완료 API 엔드포인트 명세 (총 92개)

> `/api/health/*` 외 모든 라우트는 `/api/v1` 하위에 마운트됩니다.

### 3-1. 헬스체크 (`routes/health.js`, 2개)
| Method | Endpoint | 권한 | 구현 내용 |
|---|---|---|---|
| GET | `/api/health` | 공개 | `{ status: 'ok' }` |
| GET | `/api/health/db` | 공개 | MySQL 버전·세션 타임존 조회 (장애 시 503 `DB_UNAVAILABLE`) |

### 3-2. 인증·소셜·비밀번호 재설정·내 정보 (`routes/auth.js`, `social.js`, `passwordReset.js`, `me.js`, 12개)
| Method | Endpoint | 권한 | 구현 내용 |
|---|---|---|---|
| POST | `/api/v1/auth/signup` | 공개 + Rate Limit | 입력 검증(`displayName`/`name`, `email`, `emailVerified !== false`, `password`, 선택 `phone`/`birthDate`) + 트랜잭션으로 `user`(`role='USER'`, `email_verified_at=NOW(3)`, `scrypt`) + `user_consent` 2건 저장 (자동 로그인 안 함) |
| POST | `/api/v1/auth/login` | 공개 + 15분/10회 | `LOWER(TRIM(email))` 조회·비밀번호 검증(더미 해시 타이밍 방어), 제한 계정 403, 기존 세션 폐기 후 새 세션 발급 |
| POST | `/api/v1/auth/logout` | 공개(멱등) | 세션 `revoked_at` 기록 및 쿠키 삭제 |
| GET | `/api/v1/auth/me` | 공개 | 현재 세션 사용자 DTO (`{ user: null }` 허용) |
| GET / POST | `/api/v1/auth/social/:provider/start` | 공개 + Rate Limit | 카카오·구글 OAuth 시작(`playon_oauth` 서명 쿠키 + 구글 PKCE `S256`) |
| GET | `/api/v1/auth/social/:provider/callback` | 공개 + Rate Limit | 콜백 검증 → 신규 즉시 가입 또는 로그인 → `#/main` (실패 시 `#/login?socialError=`) |
| POST | `/api/v1/auth/password-reset/request` | 공개 + 15분/5회 | 항상 202 반환(가입 여부 비노출), 활성 계정에 30분 1회용 토큰(SHA-256 해시) 발급·비동기 메일 발송 |
| POST | `/api/v1/auth/password-reset/verify` | 공개 + Rate Limit | body 토큰 검증 → `{ status: 'valid' \| 'invalid' \| 'expired' }` |
| POST | `/api/v1/auth/password-reset/confirm` | 공개 + Rate Limit | `FOR UPDATE` 트랜잭션으로 비밀번호 변경 + 토큰 소진 + 전체 기기 세션 폐기 |
| GET / PATCH | `/api/v1/me` | `requireAuth` | 내 정보 조회 / 이름·전화번호 수정 (`email` 변경 시 400) |

### 3-3. 센터·등록 신청·회원별 이용 센터 (`routes/centers.js`, 11개)
| Method | Endpoint | 권한 | 구현 내용 |
|---|---|---|---|
| GET | `/api/v1/centers` | 공개 | 승인·운영 중·미삭제 센터 조회. 다중 키워드 `search`(이름·지역·주소·운동 종목 `LIKE %term%` 부분 일치), `sport`, 거리 검색(`ST_Distance_Sphere`, 기본 10km/최대 50km) 모두 **`AND` 조건** 결합 |
| GET | `/api/v1/centers/:id` | 공개 | 공개 센터 상세 (중지·삭제·미승인 404). 기본·상세 주소, **연락처(`center_application.contact` 연계)**, 제공 종목, 평일·주말 운영시간·휴무일, 센터 소개, 주요 시설 안내 및 **등록된 공개 대관 시설 요약(`publicFacilities`)** 반환 |
| GET | `/api/v1/me/registered-centers` | `USER`, `CENTER_OPERATOR` | 내가 이용 센터로 등록한 공개 센터 목록 (`registeredAt` 포함, 최신 등록순) |
| POST | `/api/v1/me/registered-centers` | `USER`, `CENTER_OPERATOR` | 이용 센터 다중 등록 (`{ centerId }`, 공개 센터 존재 검증, `INSERT IGNORE` 중복 멱등) |
| DELETE | `/api/v1/me/registered-centers/:centerId` | `USER`, `CENTER_OPERATOR` | 이용 센터 등록 해제 (멱등) |
| POST | `/api/v1/center-applications` | `USER`, `CENTER_OPERATOR` | 입력 검증 + **`address`·`latitude`·`longitude` 필수 유효성 검증(`(0,0)` 및 범위 초과 차단)** + 미반려 중복 409 + 이미지 선택(`imageId`/`staticMapImageId` 미전달 시 `NULL` 저장) |
| GET | `/api/v1/me/center-applications` | `USER`, `CENTER_OPERATOR` | 내 신청 목록 최신순 (승인 센터 중지/삭제 시 `SUSPENDED` 표기) |
| GET | `/api/v1/admin/center-applications` | `ADMIN` | 전체 신청 목록 (`?status=`, 페이지네이션) |
| POST | `/api/v1/admin/center-applications/:id/reviews` | `ADMIN` | `FOR UPDATE` + `version` 검증 트랜잭션. 승인 시 `center`·`center_sport`·`center_operator` 생성 + `USER → CENTER_OPERATOR` 자동 승격 + 감사 로그 |
| GET | `/api/v1/admin/centers` | `ADMIN` | 전체 센터(중지·삭제 포함) 관리 목록 |
| PATCH | `/api/v1/admin/centers/:id/operation` | `ADMIN` | 운영 중지/재개 (사유 필수, `FOR UPDATE`, 감사 로그) |

### 3-4. 프로그램·수강 신청 (`routes/programs.js`, `enrollments.js`, 14개)
| Method | Endpoint | 권한 | 구현 내용 |
|---|---|---|---|
| GET | `/api/v1/programs`, `/programs/popular`, `/programs/:id` | 공개 (+ 상세 본인 운영자·관리자) | 검색(붙여쓰기 포함)·종목·센터·정렬(`popular`/`newest`/`deadline`/`fee`), **`?registeredOnly=true`**(로그인 회원이 등록한 센터 한정 필터, 비로그인 시 빈 배열), 인기 TOP 3, 상세(일반 이용자는 공개 프로그램만 200·비공개 404, **해당 센터 운영자 본인·관리자는 미삭제 비공개·제한 프로그램도 상세 200 허용**) |
| GET / POST / PATCH | `/api/v1/operator/centers`, `/operator/programs`, `/programs`, `/programs/:id`, **`/programs/:id/visibility`** | `CENTER_OPERATOR` | 운영 센터·내 프로그램, 등록 시 공개 여부 선택 가능, 수정(`FOR UPDATE`, `version`, `changeAcknowledged`), **운영자 직접 즉시 활성화(공개)/비활성화(비공개) 전환**(`PROGRAM_ACTIVATED`/`PROGRAM_DEACTIVATED` 감사 로그, 관리자 제한 중 활성화 차단) |
| GET / PATCH | `/api/v1/admin/programs`, `/admin/programs/:id/restriction` | `ADMIN` | 프로그램 감독 목록, 강제 제한/해제(사유 필수, 해제 시 원래 `visibility` 유지) |
| POST | `/api/v1/programs/:id/applications` | `USER`, `CENTER_OPERATOR` | `program` `FOR UPDATE` 트랜잭션 정원 검증 + `C-` 번호 발급 + 스냅샷 저장 (`uq_pa_one_active` 중복 409) |
| POST | `/api/v1/program-applications/:id/cancel` | `USER`, `CENTER_OPERATOR` | `FOR UPDATE` + `version` 검증 + 첫 수업 전까지만 취소 (`CANCELLED` 보존) |
| GET | `/api/v1/me/program-applications` | `USER`, `CENTER_OPERATOR` | 내 수강 신청 목록 (`?status=active\|cancelled`) |
| GET | `/api/v1/operator/programs/:id/applications` | `CENTER_OPERATOR` | 신청자 목록(이름·전화번호만 제공, 이메일 비노출) |

### 3-5. 시설·대관 예약 (`routes/facilities.js`, 21개)
| Method | Endpoint | 권한 | 구현 내용 |
|---|---|---|---|
| GET | `/api/v1/facilities`, `/:id`, `/:id/slots`, `/:id/slots-range`, `/:id/quote` | 공개 | 목록(`?date` 가용 여부, **`?registeredOnly=true`** 등록 센터 한정 필터 포함)·상세·일별/최대 42일 기간별 시간칸·예상 이용료 견적 |
| POST | `/api/v1/facilities/:id/reservations` | `USER`, `CENTER_OPERATOR` | `facility` `FOR UPDATE` 트랜잭션 반열린 구간 `[start, end)` 중복·차단·운영시간 검증 + `F-` 번호 발급 |
| GET | `/api/v1/me/facility-reservations`, `/:id/slots`, `/:id/quote` | `USER`, `CENTER_OPERATOR` | 내 예약 목록(1시간 전 `canEdit`/`canCancel`), 변경용 시간칸/견적(본인 예약 시간 제외) |
| PATCH / POST | `/api/v1/facility-reservations/:id`, `/:id/cancel` | `USER`, `CENTER_OPERATOR` | `facility → reservation` 잠금 순서 트랜잭션(데드락 방지) + `version` + 1시간 전 정책 |
| GET / POST / PATCH | `/api/v1/operator/facilities`, `/facilities`, `/facilities/:id`, **`/facilities/:id/visibility`** | `CENTER_OPERATOR` | 내 센터 시설, 등록 시 공개 여부 선택 가능, 수정(미래 활성 예약 이탈 검증 `409 RESERVATION_CONFLICT`), **운영자 직접 즉시 활성화(공개)/비활성화(비공개) 전환**(`FACILITY_ACTIVATED`/`FACILITY_DEACTIVATED` 감사 로그) |
| GET / POST / DELETE | `/api/v1/operator/facilities/:id/reservations`, `/:id/blocks`, `/:id/blocks/:blockId` | `CENTER_OPERATOR` | 예약자 목록, 시간 차단(예약/차단 겹침 차단)·소프트 해제 |
| GET / PATCH | `/api/v1/admin/facilities`, `/admin/facilities/:id/restriction` | `ADMIN` | 시설 감독 목록, 강제 제한/해제 |

### 3-6. 상담·통합 예약 현황 (`routes/consultations.js`, 8개)
| Method | Endpoint | 권한 | 구현 내용 |
|---|---|---|---|
| POST | `/api/v1/programs/:id/consultations` | `USER`, `CENTER_OPERATOR` | `program` `FOR UPDATE` 트랜잭션 상담형 검증 + 중복 방지 + `S-` 번호 + `consultation_history(RECEIVED)` |
| GET / POST | `/api/v1/me/consultations`, `/consultations/:id/cancel`, `/consultations/:id/confirm` | `USER`, `CENTER_OPERATOR` | 내 상담(메모 제외), 취소, 완료 후 본인 동의 시 `program → consultation` 잠금으로 수강 신청 확정(`source='CONSULTATION'`) |
| GET / PATCH | `/api/v1/operator/consultations`, `/operator/consultations/:id` | `CENTER_OPERATOR` | 내 센터 상담(메모·이력 포함), 전이 규칙 검증(운영자 직접 `CONFIRMED` 금지) |
| GET | `/api/v1/me/reservations`, `/me/reservations/:key` | `USER`, `CENTER_OPERATOR` | 수강 + 대관 + 상담 통합 목록 및 ID/표시번호(`C-`/`F-`/`S-`) 단건 조회 |

### 3-7. 승인·관리자 감독·공지·이미지·문의 (`routes/governance.js`, `notices.js`, `images.js`, `inquiries.js`, 23개)
| Method | Endpoint | 권한 | 구현 내용 |
|---|---|---|---|
| POST / GET | `/api/v1/approval-requests` | `CENTER_OPERATOR`, `ADMIN` | 프로그램·시설 공개/비공개 및 센터 삭제 요청(`uq_approval_one_active`), 관리자 조회 시 센터 삭제 경고(`warnings`) 첨부 |
| POST | `/api/v1/admin/approval-requests/:id/reviews` | `ADMIN` | `FOR UPDATE` 승인/반려/보류(센터 삭제 승인 시 소프트 삭제 + 타 대기 요청 자동 반려 + **잔여 활성 운영 센터가 없는 운영자는 `USER` 권한 자동 복귀 및 `ROLE_REVOKED` 감사 로그 기록**) |
| PATCH | `/api/v1/admin/programs/:id/visibility`, `/admin/facilities/:id/visibility` | `ADMIN` | 관리자 직접 공개/비공개 전환 (사유 필수, 감사 로그) |
| GET / PATCH | `/api/v1/admin/members`, `/admin/members/:id/restriction` | `ADMIN` | 회원 목록(이메일 마스킹), 이용 제한 시 `auth_session` 즉시 전체 폐기 (본인 제한 409) |
| GET | `/api/v1/admin/audit-logs` | `ADMIN` | 통합 감사 로그 조회 (`kind`, `targetId`, `actorId`, 한글 `actionLabel`) |
| GET / POST / PATCH / DELETE | `/api/v1/notices`, `/notices/:id` | 공개 / `ADMIN` | 고정 우선 목록(N+1 방지), 원자 조회수 증가(`updated_at` 불변), 작성·수정(`version`)·소프트 삭제 + 감사 로그 |
| POST / GET / DELETE | `/api/v1/images`, `/images/:id` | `requireAuth` / 공개 | 5MB 바이너리 업로드(MIME+확장자+매직 넘버 3중 검증, `image`+`image_data` DB 저장), 조회, 미연결 본인 이미지만 물리 삭제(연결 시 409 `IMAGE_IN_USE`) |
| POST / GET / PATCH / DELETE | `/api/v1/inquiries`, `/me/inquiries`, `/inquiries/:id` | `USER`, `CENTER_OPERATOR`, `ADMIN` | 고객센터 1:1 문의 작성, 내 목록, 본인·관리자 상세, 답변 전(`WAITING`) 수정(`version`)·소프트 삭제 |
| GET / POST | `/api/v1/admin/inquiries`, `/admin/inquiries/:id/answer` | `ADMIN` | 답변 대기 우선 목록, 답변 등록·수정 (`FOR UPDATE`) |

---

## 4. 데이터베이스 스키마 (`server/db/schema.sql`) 및 시드 (`server/db/seeds/`)

### 1) 전체 29개 테이블 · 317개 컬럼 (InnoDB · `utf8mb4_0900_ai_ci` · FK 60개 · CHECK 47개)
- **회원·인증 (5)**: `user`, `user_consent`, `user_social_account`, `password_reset_token`, `auth_session`
- **이미지 (2)**: `image` (메타, 5MB·MIME CHECK), `image_data` (1:1 `MEDIUMBLOB` 분리)
- **센터·일정·할인 (7)**: `center` (`ix_center_geo`, `ck_center_coords`, `discount_note`, `website_url` 포함), `center_sport`, `center_operator`, `center_application` (`proposed_website_url` 포함), `user_registered_center` (`(user_id, center_id)` 복합 PK), `center_schedules` (월간 공식 일정: `HOLIDAY`/`EXISTING_REG`/`NEW_REG`/`LOTTERY`/`EVENT`), `center_discounts` (구조화 할인·혜택 표 행)
- **프로그램·수강 (3)**: `program`, `program_weekday`, `program_application` (STORED 생성열 `active_program_id` + `uq_pa_one_active`로 유효 신청 1건 DB 보장)
- **시설·대관 (4)**: `facility`, `facility_weekday`, `facility_reservation`, `facility_blocked_time`
- **상담 (2)**: `consultation`, `consultation_history`
- **승인·감사 (2)**: `approval_request` (STORED 생성열 `active_target_id` + `uq_approval_one_active`로 대상당 대기 요청 1건 DB 보장), `approval_audit`
- **공지·문의 (3)**: `notice`, `notice_image` (position 1~5), `inquiry` (`ck_inquiry_answered`)
- **채번 (1)**: `display_number_sequence` (`kind`, `business_day` KST 기준)

### 2) 분리된 초기 시드 데이터 (`server/db/seeds/`, 전 파일 `INSERT IGNORE` 멱등 · 실행 순서 `server/db/EXECUTION_ORDER.md`)
- **`00_seed_base.sql`**: 데모 계정 3명(`demo-admin`/`ADMIN`, `demo-operator`/`CENTER_OPERATOR`, `demo-member`/`USER`) 및 센터 무관 전역 공지사항 3건 (센터·시설·강좌·일정·할인·이용기록 미포함).
- **`01_seed_seoul_central.sql`**: 도심권 — 종로(4)·용산(5)·중구(6) 총 15곳.
- **`02_seed_seoul_gdc.sql`**: 남서권 — 금천(6)·동작(7)·관악(6) 총 19곳.
- **`03_seed_seoul_northeast1.sql`**: 동북1권 — 강북(5)·성북(5)·동대문(5)·성동(6) 총 21곳.
- **`04_seed_seoul_northeast2.sql`**: 동북2권 — 노원(7)·중랑(5)·광진(6)·도봉(5) 총 23곳.
- **`05_seed_seoul_northwest.sql`**: 서북권 — 마포(6)·서대문(5)·은평(6) 총 17곳.
- **`06_seed_seoul_southeast.sql`**: 동남권 — 서초(6)·강남(7)·송파(5)·강동(7) 총 25곳.
- **`07_seed_seoul_southwest.sql`**: 서남권 — 영등포(10, 구 `seed.sql` 이관)·강서(6)·양천(7)·구로(11) 총 34곳 + 서남권 32곳 일정(352건)·할인(160건)·`discount_note`(32건) 통합 (시연용 빈 센터 `seed-gr-10`, `seed-gr-11` 제외 유지).
- **`08_seed_anyang.sql`**: 경기도 안양시(안양도시공사) 총 7곳.
- **총계**: 데모 계정 3명 · 전역 공지 3건 · **161개 센터**(서울 25개 구 154 + 안양시 7) · 시설 358건 · 프로그램 395건 · 일정 1,622건 · 할인 795건 (샘플 이용기록 0건).

### 3) 통합 테스트 현황 (`server/test/` — 17개 파일, 174개 테스트)
- `app`(6), `auth`(15), `social`(13), `passwordReset`(8), `centers`(22), `centerSchedulesDiscounts`(3), `centerAi`(8: 단위 5 + 통합 3), `aiRecommend`(6: 단위 3 + 통합 3), **`aiWeeklyTimetable`(6: 단위 3 + 통합 3)**, `programs`(15), `enrollments`(12), `facilities`(22), `consultations`(7), `governance`(11), `notices`(6), `images`(7), `inquiries`(7) — `testDb.js`로 로컬 Docker DB에만 파일별 격리 DB 생성(AWS RDS 실행 자동 차단).

---

## 5. 남은 백엔드·DB 개선 과제 (코드 근거 기반)

1. **[P1] 문의 답변 감사 로그 추가 (`routes/inquiries.js`, `schema.sql`, `routes/governance.js`)**: `POST /admin/inquiries/:id/answer` 시 `writeAudit` 누락 및 `approval_audit.kind` ENUM에 `INQUIRY` 미포함(공용 RDS 적용 시 `ALTER TABLE` 마이그레이션 필요).
2. **[P1] 낙관적 잠금(`version` / `STALE_VERSION`) 일관화**: `inquiries.js`(`POST /answer`, `DELETE`), `governance.js`(제한/공개 전환/승인 시 `requested_target_version` 대조), `centers.js`(운영 중지), `me.js`(`PATCH`), `notices.js`(`DELETE`)에서 `version` 비교 추가 검토.
3. **[P2] 스키마 제약·주석 정합화**: `center_application`의 좌표 NULL 허용 및 쌍 일치 CHECK 보강 여부 검토, `schema.sql`·`docker-compose.yml` 내 구버전 주석(S3, bcrypt, 샘플 8개 등) 현행화.
4. **[P2] 쿼리 최적화 및 페이지네이션 확대**: `GET /facilities?date=`(시설별 N+1), `GET /approval-requests`(센터 삭제 경고 N+1), `GET /me/reservations/:key`(3종 전체 조회 후 필터) 최적화 및 `/me/*`·`/operator/*` 목록 페이지네이션 적용 검토.
5. **[P3] 운영·확장 기능**: 센터 정보/`business_status` 수정 API, 회원 탈퇴·소셜 연동 해제·로그인 상태 비밀번호 변경 API, 만료 세션/토큰 및 미연결 고아 `image_data` 정리 배치, 쓰기 API Rate Limit 확장 검토.

---

## 6. [진행 이력 로그]

| 날짜 | 작업 요약 | 주요 변경 파일 | 검증 결과 |
|---|---|---|---|
| 2026-11-30 | `POST /api/v1/center-applications` 유효 좌표 필수 검증(`address`·`latitude`·`longitude`, `(0,0)` 차단), `seed.sql` 가짜 센터·하위 데이터 전체 삭제 및 `user1@gmail.com` 권한 `USER` 정합성 조정, 로컬 Docker DB 초기화 재적재 | `server/src/centers/validation.js`, `server/db/seed.sql`, `server/test/centers.test.js`, `server/test/images.test.js` | 로컬 Docker DB(`playon-mysql`) `down -v && up -d --wait` 정상 기동, 센터 0건·계정 3건·공지 3건 확인, 통합 테스트 142/142 통과 |
| 2026-11-30 | `GET /api/v1/centers` 다중 키워드 `search` 검색 범위를 센터명·지역 외에 **주소(`c.address`)·운동 종목(`center_sport.sport`)**까지 확장하고, 위치 파라미터(`latitude`, `longitude`, `radiusKm`)와 **`AND` 조건**으로 결합 동작 검증 | `server/src/routes/centers.js`, `server/test/centers.test.js` | `centers.test.js` 20/20 통과 (주소/종목 부분 일치 및 반경 10km+검색어 AND 조건 테스트 추가, 전체 143개 기준) |
| 2026-11-30 | 일반 회원가입 `username` 선택(`NULL` 허용)·`email_verified_at=NOW(3)` 저장, `POST /auth/login` `LOWER(TRIM(email))` 정규화 조회 적용, 비파괴 패치 SQL(`patch_auth_signup.sql`) 작성 및 로컬 Docker DB 초기화 없이 적용(기존 더미 데이터 보존 + `test@test.com` 등 `email_verified_at` 보정) | `server/src/routes/auth.js`, `server/src/auth/validation.js`, `server/src/auth/userDto.js`, `server/src/auth/sessions.js`, `server/db/schema.sql`, `server/db/patch_auth_signup.sql`, `server/test/auth.test.js` | 로컬 DB 무초기화 패치 완료(기존 센터 1건·계정 5건 보존, `email_verified_at IS NULL` 0건), `auth`+`social`+`passwordReset` 통합 테스트 36/36 통과 (전체 145개 기준) |
| 2026-12-01 | 회원별 이용 센터 다중 등록 테이블(`user_registered_center`) 스키마 반영 및 비파괴 패치 SQL(`patch_user_registered_centers.sql`) 로컬 DB 무초기화 적용, `GET/POST/DELETE /me/registered-centers` API 및 `GET /programs`, `/programs/popular`, `/facilities`의 `registeredOnly=true` 필터 구현 | `server/db/schema.sql`, `server/db/patch_user_registered_centers.sql`, `server/src/routes/centers.js`, `server/src/routes/programs.js`, `server/src/routes/facilities.js`, `server/test/centers.test.js` | 로컬 DB 무초기화 패치 완료(센터 1건·회원 6건 보존), 핵심 통합 테스트 71/71 통과 (전체 147개 기준) |
| 2026-12-01 | 센터 운영자(`CENTER_OPERATOR`)의 회원 활동(수강신청·시설대관·상담·나의 예약 현황) API 권한 허용, 운영자 직접 즉시 공개/비공개 전환 API(`PATCH /programs/:id/visibility`, `PATCH /facilities/:id/visibility`) 및 등록·수정 시 공개 상태 지정 기능 추가 | `server/src/routes/enrollments.js`, `server/src/routes/facilities.js`, `server/src/routes/consultations.js`, `server/src/routes/programs.js`, `server/src/routes/governance.js`, `server/test/enrollments.test.js`, `server/test/facilities.test.js`, `server/test/consultations.test.js`, `server/test/programs.test.js` | 핵심 6개 통합 테스트 스위트 87/87 통과 (전체 149개 기준, 로컬 DB 미변경) |
| 2026-12-01 | 백엔드 전체 라우트(`server/src/routes/**`) `USER` 단독 권한 전수 검증(시설 예약·조회·변경·취소·수강·상담·이용 센터 등록·문의 모두 `USER`/`CENTER_OPERATOR` 허용, `ADMIN` 전용 및 타인 센터 관리 `403` 엄격 유지 확인), `facilities.test.js`에 센터 운영자 시설 예약 전 과정(이용 센터 등록 → 예약 생성 → 목록/단건 조회 → 변경 슬롯/견적/수정 → 취소 + 타인 센터·관리자 `403` 검증) 통합 테스트 추가 | `server/src/routes/facilities.js`, `server/test/facilities.test.js` | `facilities`·`enrollments`·`consultations`·`centers` 통합 테스트 63/63 통과 (전체 150개 기준, 로컬 DB 무변경) |
| 2026-12-01 | `GET /api/v1/programs/:id`에서 비공개·제한 프로그램도 해당 센터 운영자 본인 및 관리자에게 상세 조회(`200`) 허용(일반 이용자·비로그인·타인 운영자 `404` 유지), `POST /api/v1/admin/approval-requests/:id/reviews` 센터 삭제 승인 시 잔여 활성 운영 센터가 없는 운영자 `CENTER_OPERATOR → USER` 자동 권한 복귀 및 `ROLE_REVOKED` 감사 로그 추가 | `server/src/routes/programs.js`, `server/src/routes/governance.js`, `server/test/programs.test.js`, `server/test/governance.test.js` | `programs`·`governance`·`inquiries`·`notices`·`centers` 통합 테스트 61/61 통과 (전체 151개 기준, 로컬 DB 무변경) |
| 2026-12-02 | `center`·`center_application`의 이미지 컬럼(`representative_image_id`, `static_map_image_id`) `NULL` 허용 및 백엔드 `POST /center-applications` 무사진 신청·승인 동작 검증(`centers.test.js`에 `imageId: null, staticMapImageId: null` 신청 → 승인 → `GET /centers/:id` 좌표·`NULL` 이미지 검증 보강, DB 무변경) | `server/test/centers.test.js` | `centers`·`images` 통합 테스트 29/29 통과 (로컬 DB·RDS 무변경) |
| 2026-12-02 | `GET /api/v1/centers/:id` 응답 보강: `center_application.contact` 연계로 센터 연락처(`contact`) 포함 및 해당 센터의 공개·미제한·미삭제 대관 시설 목록 요약(`publicFacilities`: 시설명·유형·위치·최대 인원·운영 요일/시간·시간당 요금) 추가 (`centers.test.js` 6대 항목 전체 검증 보강, DB 무변경) | `server/src/routes/centers.js`, `server/src/centers/dto.js`, `server/test/centers.test.js` | `centers.test.js` 통합 테스트 22/22 통과 (로컬 DB·RDS 무변경) |
| 2026-12-02 | 테스트 더미 정리 및 **영등포구 구립 체육시설 10곳**(`demo-operator` 운영, 실제 GPS 좌표·공식 연락처·종목 40건·대관 시설 20건·모집 중 프로그램 20건·공지 3건) 정식 시드(`seed.sql`) 재구성, `SPORTS` 허용 종목 확장(`골프`·`파크골프`·`농구`·`스피닝`·`댄스`·`풋살`·`족구`·`야구`), 로컬 Docker DB(`playon-mysql`) 완전 초기화·재구축 및 실 API 검증 | `server/db/seed.sql`, `server/src/centers/validation.js`, `server/docker-compose.yml` | 로컬 Docker DB 무오류 재구축(`center=10, facility=20, program=20`), 3계정 로그인·10km 검색·상세·운영자 API 실검증 통과, 통합 테스트 **151/151 통과** (AWS RDS 무변경) |
| 2026-12-02 | **강서구(6)·양천구(7)·구로구(11) 총 24개 구립 체육시설** 멱등 추가 시드(`seed_southwest_gu_centers.sql`, `INSERT IGNORE`, `seed-gs/yc/gr-*`, 대관 시설 43건·프로그램 44건·`demo-operator` 운영·승인 `center_application` 연락처 포함) 작성, `SPORTS` 5개 종목(`에어로빅`·`체조`·`아쿠아로빅`·`유도`·`볼링`) 추가 및 `docker-compose.yml` `03-seed-southwest-gu.sql` 파이프라인 마운트, 로컬 Docker DB 무초기화 반영·검증 | `server/db/seed_southwest_gu_centers.sql`, `server/src/centers/validation.js`, `server/docker-compose.yml` | 로컬 DB 무초기화 2회 멱등 실행 성공(총 34센터·63시설·64프로그램), 4개 구청 반경 10km 검색·24개 상세·운영자 API 실검증 통과, 통합 테스트 **151/151 통과** (AWS RDS 무변경) |
| 2026-12-02 | **센터 일정 관리(`center_schedules`)** & **할인·혜택 관리(`center_discounts` + `center.discount_note`)** 스키마·무초기화 마이그레이션/시드(`patch_center_schedules_discounts.sql`, 시연용 빈 센터 `seed-gr-10`·`seed-gr-11` 제외 32곳에 352개 일정·160개 할인 행·32개 안내 문구 적재) 및 API(`centerSchedules.js`·`centerDiscounts.js`, 단건 CRUD + 추후 AI 연동용 `bulk`·`note`, `/api/v1`·`/api` 호환) 구현 | `server/db/schema.sql`, `server/db/patch_center_schedules_discounts.sql`, `server/docker-compose.yml`, `server/src/routes/centerSchedules.js`, `server/src/routes/centerDiscounts.js`, `server/src/app.js`, `server/test/centerSchedulesDiscounts.test.js` | 로컬 DB 무초기화 2회 멱등 반영 성공(기존 34센터 보존, 빈 센터 2곳 검증, 운영자→회원 CRUD E2E 통과), 통합 테스트 **154/154 통과** (AWS RDS 무변경) |
| 2026-12-02 | **금천구(6)·동작구(7)·관악구(6) 총 19개 공공 체육시설** 멱등 추가 시드 SQL(`seed_gdc_gu_centers.sql`, `INSERT IGNORE`, `seed-gc/dj/ga-*`, 대관 시설 42건·프로그램 45건·2026-12/2027-01 일정 190건·할인 95행·`discount_note` 19건) 작성 및 `docker-compose.yml` `05-seed-gdc-gu.sql` 마운트 추가 (기존 4개 구·빈 센터 2곳 미변경) | `server/db/seed_gdc_gu_centers.sql`, `server/docker-compose.yml` | 사용자 지시에 따라 터미널·DB 실행 미수행 (SQL 파일 작성·정적 검수 완료, 일괄 DB 반영 대기) |
| 2026-12-02 | **서초구(6)·강남구(7)·송파구(5)·강동구(7) 총 25개 공공 체육시설** 멱등 추가 시드 SQL(`seed_southeast_gu_centers.sql`, `INSERT IGNORE`, `seed-sc/gn/sp/gd-*`, 대관 시설 54건·프로그램 58건·2026-12/2027-01 일정 250건·할인 125행·`discount_note` 25건) 작성 및 `docker-compose.yml` `06-seed-southeast-gu.sql` 마운트 추가 (기존 7개 구·빈 센터 2곳 미변경) | `server/db/seed_southeast_gu_centers.sql`, `server/docker-compose.yml` | 사용자 지시에 따라 터미널·DB 실행 미수행 (SQL 파일 작성·정적 검수 완료, 일괄 DB 반영 대기) |
| 2026-12-02 | **마포구(6)·서대문구(5)·은평구(6) 총 17개 공공 체육시설** 멱등 추가 시드 SQL(`seed_northwest_gu_centers.sql`, `INSERT IGNORE`, `seed-mp/sdm/ep-*`, 대관 시설 38건·프로그램 40건·2026-12/2027-01 일정 170건·할인 85행·`discount_note` 17건) 작성 및 `docker-compose.yml` `07-seed-northwest-gu.sql` 마운트 추가 (기존 11개 구·빈 센터 2곳 미변경) | `server/db/seed_northwest_gu_centers.sql`, `server/docker-compose.yml` | 사용자 지시에 따라 터미널·DB 실행 미수행 (SQL 파일 작성·정적 검수 완료, 일괄 DB 반영 대기) |
| 2026-12-02 | **종로구(4)·용산구(5)·중구(6) 총 15개 공공 체육시설** 멱등 추가 시드 SQL(`seed_central_gu_centers.sql`, `INSERT IGNORE`, `seed-jn/ys/jg-*`, 대관 시설 36건·프로그램 41건·2026-12/2027-01 일정 150건·할인 75행·`discount_note` 15건) 작성 및 `docker-compose.yml` `08-seed-central-gu.sql` 마운트 추가 (기존 14개 구·빈 센터 2곳 미변경) | `server/db/seed_central_gu_centers.sql`, `server/docker-compose.yml` | 사용자 지시에 따라 터미널·DB 실행 미수행 (SQL 파일 작성·정적 검수 완료, 일괄 DB 반영 대기) |
| 2026-12-02 | **강북구(5)·성북구(5)·동대문구(5)·성동구(6) 총 21개 공공 체육시설** 멱등 추가 시드 SQL(`seed_northeast1_gu_centers.sql`, `INSERT IGNORE`, `seed-gb/sb/ddm/sd-*`, 대관 시설 51건·프로그램 60건·2026-12/2027-01 일정 210건·할인 105행·`discount_note` 21건) 작성 및 `docker-compose.yml` `09-seed-northeast1-gu.sql` 마운트 추가 (기존 17개 구·빈 센터 2곳 미변경) | `server/db/seed_northeast1_gu_centers.sql`, `server/docker-compose.yml` | 사용자 지시에 따라 터미널·DB 실행 미수행 (SQL 파일 작성·정적 검수 완료, 일괄 DB 반영 대기) |
| 2026-12-02 | **노원구(7)·중랑구(5)·광진구(6)·도봉구(5) 총 23개 공공 체육시설** 멱등 추가 시드 SQL(`seed_northeast2_gu_centers.sql`, `INSERT IGNORE`, `seed-nw/jr/gj/db-*`, 대관 시설 55건·프로그램 65건·2026-12/2027-01 일정 230건·할인 115행·`discount_note` 23건) 작성 및 `docker-compose.yml` `10-seed-northeast2-gu.sql` 마운트 추가 (서울 25개 자치구 완성, 기존 21개 구·빈 센터 2곳 미변경) | `server/db/seed_northeast2_gu_centers.sql`, `server/docker-compose.yml` | 사용자 지시에 따라 터미널·DB 실행 미수행 (SQL 파일 작성·정적 검수 완료, 일괄 DB 반영 대기) |
| 2026-12-02 | **경기도 안양시(안양도시공사) 총 7개 공공 체육시설** 멱등 추가 시드 SQL(`seed_anyang_centers.sql`, `INSERT IGNORE`, `seed-ay-01~07`, 대관 시설 19건·프로그램 22건·2026-12/2027-01 일정 70건·할인 35행·`discount_note` 7건) 작성 및 `docker-compose.yml` `11-seed-anyang.sql` 마운트 추가 (기존 서울 25개 구·빈 센터 2곳 미변경) | `server/db/seed_anyang_centers.sql`, `server/docker-compose.yml` | 사용자 지시에 따라 터미널·DB 실행 미수행 (SQL 파일 작성·정적 검수 완료, 일괄 DB 반영 대기) |
| 2026-12-02 | **서울 25개 구(154곳) + 경기도 안양시(7곳) 누적 시드 SQL 9개 파일 로컬 Docker MySQL(`playon-mysql`) 무초기화 일괄 반영 및 정합성 검증** | 로컬 Docker DB(`playon-mysql`, 포트 3307), `SERVER_PLAN.md`, `GEMINI_REPORT.md` | 9개 SQL 무오류 반영 완료: 센터 161건(서울 25개 구 누락 0 · 안양 7)·시설 358건·프로그램 395건·일정 1,622건·할인 795건, 좌표 누락 0건, 데모 계정 3건 보존, 빈 센터 2곳(`seed-gr-10`·`seed-gr-11`) 일정 0/할인 0/안내문구 EMPTY 확인 (AWS RDS 무변경) |
| 2026-12-02 | **Gemini AI 기능 ①(URL 기반 할인·혜택 추출 & 이미지 기반 월간 일정 추출)** 백엔드 구현: `@google/genai`·`multer`·`cheerio` 설치, `.env`/`.env.example`/`config.js`에 `GEMINI_API_KEY`·`GEMINI_MODEL` 추가, SSRF 방어(로컬·사설 IP·DNS 검증)·EUC-KR/UTF-8 HTML 표 정제·429/503 친절한 예외 변환을 포함한 `aiParserService.js` 및 운영자 전용 라우트 `centerAi.js`(`POST /api(/v1)/centers/:centerId/ai/parse-discounts-url`, `parse-schedules-image`, 매직 바이트·10MB 검증) 구현 | `server/package.json`, `server/.env`, `server/.env.example`, `server/src/config.js`, `server/src/services/aiParserService.js`, `server/src/routes/centerAi.js`, `server/src/app.js`, `server/test/helpers/api.js`, `server/test/centerAi.test.js` | 모킹 단위·통합 테스트 `centerAi.test.js`(8/8) + `centerSchedulesDiscounts.test.js`(3/3) 총 **11/11 통과** (전체 162개 기준, 로컬 DB·RDS 무변경) |
| 2026-12-02 | **Gemini AI 기능 ②(일반회원·게스트 자연어 기반 2단계 체육센터 추천)** 백엔드 구현: 1차 Node.js 조건 파서(`parseNaturalQuery`: 서울 25개 구·안양시·생활권 별칭·33종 종목·시간대·감면·목적) + MySQL N+1 없는 후보 필터링/점수화(Top 12) + 2차 Gemini 단일 호출(요청당 최대 1회) + DB 실데이터 `centerId` 대조 환각 원천 차단(`aiRecommendService.js`) 및 공개 엔드포인트 `POST /api(/v1)/ai/recommend-centers` 구현 | `server/src/services/aiRecommendService.js`, `server/src/routes/centerAi.js`, `server/src/app.js`, `server/test/helpers/api.js`, `server/test/aiRecommend.test.js` | 모킹 단위·통합 테스트 `aiRecommend.test.js`(6/6) + `centerAi.test.js`(8/8) 총 **14/14 통과** (전체 168개 기준, 로컬 DB·RDS 무변경) |
| 2026-12-02 | **Gemini AI 기능 ③(내 등록 센터 기반 AI 맞춤 주간 운동 시간표 생성)** 백엔드 구현: 회원의 등록 센터(`user_registered_center`)·기존 활성 수강(`program_application`)·향후 14일 시설 대관(`facility_reservation`)·모집 가능 강좌/대관 가능 시설 일괄 조회 + 요청당 Gemini 단일 호출 + 결정론적 환각(`courseId`/`facilityId`/요일) 및 기존·추천 간 시간 겹침 제거(`aiScheduleService.js`), 회원 전용 `POST /api(/v1)/ai/weekly-timetable` 구현 | `server/src/services/aiScheduleService.js`, `server/src/routes/centerAi.js`, `server/src/app.js`, `server/test/helpers/api.js`, `server/test/aiWeeklyTimetable.test.js` | 전체 AI 3종 모킹 단위·통합 테스트 `aiWeeklyTimetable`(6/6) + `aiRecommend`(6/6) + `centerAi`(8/8) 총 **20/20 통과** (전체 174개 기준, 로컬 DB·RDS 무변경) |
| 2026-12-02 | **`POST /api/ai/recommend-centers` 일시 오류 근본 원인 수정**: `gemini-2.5-flash` 신규 사용자 지원 종료(`404 NOT_FOUND`) 진단 → 공통 Gemini 클라이언트(`geminiClient.js`, 키 마스킹 개발 로깅·선택적 `GEMINI_USE_VERTEXAI` 지원·404/429/503 세분화)로 AI 기능 ①·②·③ 통합, 기본 모델을 `gemini-3.5-flash-lite`로 전환(`.env`/`.env.example`/`config.js`), 자연어 추천 2단계 실패 시 1단계 MySQL 후보 폴백(`isFallback: true`) 보강 및 서버 재기동·실 API 검증 | `server/src/services/geminiClient.js`, `server/src/services/aiParserService.js`, `server/src/services/aiRecommendService.js`, `server/src/services/aiScheduleService.js`, `server/src/routes/centerAi.js`, `server/src/config.js`, `server/src/app.js`, `server/.env`, `server/.env.example`, `server/test/aiRecommend.test.js` | 전체 AI 3종 테스트 **20/20 통과**, 백엔드(`localhost:4000`) 재기동 후 `POST /api/ai/recommend-centers` 실호출 **`200 OK` (`isFallback: false`, 영등포 제1·2·3스포츠센터 3곳 반환)** 확인 |
| 2026-12-02 | **3가지 핵심 기능 개선(중복 차단 · 홈페이지 URL · 기본 반경 3km)**: (1) `center.website_url` / `center_application.proposed_website_url` 무초기화 `ALTER TABLE` 마이그레이션(`patch_center_website_url.sql`, `schema.sql`, `docker-compose.yml`), (2) `POST /center-applications`·승인·신규 **`PATCH/PUT /centers/:id`**에 공백 정규화 기반 `도로명 주소 + 센터명/상세주소` 중복 차단(`409 Conflict`, 같은 부지 별도 시설 허용·수정 시 자기 자신 제외) 및 `websiteUrl` 자동 `https://` 보정·형식 검증(`400`), (3) `GET /centers`·`POST /ai/recommend-centers` 기본 검색 반경 `10km → 3km` 변경 및 `GET /operator/centers` 응답에 `websiteUrl`·운영정보 포함 | `server/db/schema.sql`, `server/db/patch_center_website_url.sql`, `server/docker-compose.yml`, `server/src/centers/validation.js`, `server/src/centers/dto.js`, `server/src/routes/centers.js`, `server/src/routes/programs.js`, `server/src/services/aiRecommendService.js`, `server/test/centers.test.js`, `server/test/aiRecommend.test.js` | 로컬 DB 무초기화 마이그레이션 성공(기존 161센터 보존), 통합 테스트 `centers`+`aiRecommend`+`centerAi`+`aiSchedule` **38/38 통과** (AWS RDS 무변경) |
| 2026-12-02 | **`server/db/` 최종 스키마 통합 및 `db/seeds/` 권역 완전 분리**: 29개 테이블 최종 `schema.sql`(FK 의존성 순·전 테이블/주요 컬럼 한국어 `COMMENT`·DB명 무의존) 통합, `patch_*.sql` 4종 및 구 `seed*.sql` 삭제, `db/seeds/00_seed_base.sql`(데모 계정 3명·전역 공지 3건) 및 `01_`~`08_` 권역별 시드(구 `seed.sql` 영등포구 10곳 및 서남권 32곳 일정·할인을 `07_seed_seoul_southwest.sql`에 통합, 시연용 빈 센터 2곳 보존) 재편, `docker-compose.yml`·`testDb.js`·`server/README.md`·`db/EXECUTION_ORDER.md` 갱신 | `server/db/schema.sql`, `server/db/EXECUTION_ORDER.md`, `server/db/seeds/00_seed_base.sql` ~ `08_seed_anyang.sql`, `server/docker-compose.yml`, `server/test/helpers/testDb.js`, `server/README.md` | 임시 DB `playon_clean_check` 1차 적재 + 2차 멱등 재실행 **오류 0건**(테이블 29·FK 61·CHECK 49·계정 3·센터 161·시설 358·강좌 395·일정 1,622·할인 795·이용기록 0) 검증 후 임시 DB 삭제 완료, 기존 `playon` DB 무변경, `centers.test.js` **23/23 통과** (AWS RDS 무변경) |
| 2026-12-02 | **AI URL 분석 `503` 과부하 복구 · 토큰 압축 · 통합 `errorCode` 분기 · `POST /api(/v1)/ai/parse-center-info` 추가**: (1) `gemini-3.5-flash-lite` `503 UNAVAILABLE` 진단 후 1회 대체 모델(`gemini-3.5-flash`) 자동 폴백 추가, (2) 크롤러 `<br>` 공백 보정·`#gnb/.lnb` 메뉴 제거·`MAX_EXTRACTED_CHARS 10,000`으로 HTML 90~98% 토큰 압축, (3) AI ①·②·③ 공통 `errorCode`(`AI_QUOTA_EXCEEDED`, `URL_FETCH_FAILED`, `AI_AUTH_ERROR`, `AI_UNKNOWN_ERROR`) 및 구체 메시지 통일, (4) 센터 기본정보 자동 추출 API `POST /api(/v1)/ai/parse-center-info` 구현 | `server/src/errors.js`, `server/src/services/geminiClient.js`, `server/src/services/aiParserService.js`, `server/src/services/aiRecommendService.js`, `server/src/routes/centerAi.js`, `server/test/centerAi.test.js`, `server/test/aiWeeklyTimetable.test.js` | AI 3종 테스트 **21/21 통과**, 라이브 실URL 검증 통과(`spc2.y-sisul.or.kr` 90% 압축·할인 19건 추출, `life.gangnam.go.kr/fmcs/107` 98% 압축·봉은테니스장 기본정보 전 항목 추출) |
| 2026-12-03 | **원클릭 게스트 체험 로그인(`POST /api/v1/auth/guest-login`) 및 게스트 DB 쓰기 원천 차단(`guardGuestWrites`) 구현**: DB에 회원·세션 행을 쓰지 않는 서명된 httpOnly 쿠키(`playon_guest`, `user.isGuest: true`) 발급, `POST /center-applications`·`POST/PATCH/PUT/DELETE /centers/*`·`POST /approval-requests` 호출 시 DB 쿼리 없이 `200 { previewOnly: true, isGuestPreview: true, message }` 반환, 그 외 DB 변경 API는 `403 GUEST_PREVIEW_ONLY` 차단(인증·읽기 전용 `/ai/*`는 허용) | `server/src/auth/sessions.js`, `server/src/auth/userDto.js`, `server/src/auth/middleware.js`, `server/src/routes/auth.js`, `server/src/routes/centers.js`, `server/src/app.js`, `server/test/auth.test.js` | `auth.test.js` + `centers.test.js` **39/39 통과**(게스트 로그인·센터 등록/수정/삭제 DB 0건 변화·일반 회원 정상 등록/로그인 검증 완료), 백엔드(`localhost:4000`) 정상 기동 |
| 2026-12-03 | **EC2 HTTP 배포 오류 수정 & 고유 게스트 임시 계정·자동 삭제 구현**: (1) `app.set('trust proxy', 1)`·Wi-Fi 동시 시연용 Rate Limit 상향(`login: 200`, `public/social: 300/200`, `passwordReset: 50`)·`CLIENT_URL` `https://` 여부 기반 `cookieSecure` 분기(`http://` 배포 시 `secure: false`, `sameSite: 'lax'`) 적용, (2) `schema.sql` 및 RDS 마이그레이션(`migrations/20261203_add_guest_user_and_center_creator.sql`)에 `user.is_guest`·`center.created_by` 추가, (3) `POST /auth/guest-login` 시 고유 임시 계정 DB 생성·세션 발급, 게스트의 센터 등록(`/me/registered-centers`) 및 내 센터 등록 신청(`/center-applications`)·본인 예약/이미지 업로드 허용(관리자·회원정보 수정 등 민감 기능은 `403 GUEST_RESTRICTED` 차단 유지), (4) `cleanupGuestUser` FK 순 트랜잭션 삭제 + `/uploads/` 파일 삭제 + 로그아웃 즉시 삭제 + 15분 주기 1시간 경과 게스트 자동 정리 스케줄러(`startGuestCleanupScheduler`) 구현 및 로컬 Docker DB 초기화 재적재 검증 | `server/db/schema.sql`, `server/db/migrations/20261203_add_guest_user_and_center_creator.sql`, `server/src/config.js`, `server/src/app.js`, `server/src/server.js`, `server/src/auth/sessions.js`, `server/src/auth/middleware.js`, `server/src/auth/userDto.js`, `server/src/routes/auth.js`, `server/src/routes/centers.js`, `server/src/routes/social.js`, `server/src/routes/passwordReset.js`, `server/src/services/guestCleanupService.js`, `server/test/auth.test.js` | 로컬 Docker DB(`playon-mysql`) `down -v && up -d --wait` 정상 기동, 통합 테스트 `app`+`auth`+`centers`+`passwordReset`+`social` **67/67 통과** (AWS RDS 무변경) |
| 2026-12-04 | **EC2 실서버 카카오·구글 소셜 로그인 오류 진단 및 복구**: (1) PM2·Nginx 로그 분석으로 구글 `401 invalid_client` 및 카카오 3회 연속 `EMAIL_REQUIRED` 리다이렉트(`302`, 174B) 원인 특정, (2) `server/.env` 소셜 OAuth 6개 항목 정합성 검증 및 `server/src/app.js` `trust proxy` 확인, (3) `config.js` 소셜 환경변수 `.trim()` 방어, `providers.js` 카카오 `error_code`(`KOE*`) 로깅 보강, `social.js` 콜백 거부 사유(`CANCELLED`/`STATE_MISMATCH`/`EMAIL_REQUIRED`/`EMAIL_IN_USE`) 비민감 진단 경고 로그 추가, (4) EC2 재부팅 후 중지된 `playon-api` PM2 복원 및 `--update-env` 재시작 검증 | `server/src/config.js`, `server/src/auth/social/providers.js`, `server/src/routes/social.js` | `node --check` 문법 검사 통과, `pm2 resurrect` + `pm2 restart playon-api --update-env` 기동 완료, `/api/health`(`200`)·`/api/health/db`(`MySQL 8.4.11`)·카카오/구글 `/start`(`302`, `X-Forwarded-For` 헤더 포함 시 신규 `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR` 0건) 확인 |
| 2026-12-04 | **미사용(데드) 컬럼 7개 정리 및 AWS RDS(`playon`) 스키마·시드 재구축 동기화**: (1) `GEMINI.md` 규칙 4를 RDS 변경·SQL 반영·이력 보고 방식으로 개정, (2) `schema.sql` 및 마이그레이션(`migrations/20261204_drop_dead_columns.sql`)에서 7개 데드 컬럼(`user.username`, `center_operator.revoked_by`, `center_operator.revoked_at`, `user_consent.withdrawn_at`, `user_social_account.unlinked_at`, `image.deleted_at`, `approval_request.requested_target_version`) 및 연관 제약(`uq_user_username`, `ck_user_username`, `fk_operator_revoked_by`, `ck_operator_revoked`) 제거 (324→317컬럼), (3) `server/src`·`server/test` 내 해당 참조 및 `GET /auth/username-availability` 정리, (4) AWS RDS(`playon`) 전체 29개 테이블 초기화 후 `schema.sql` + 시드 9개(`00_seed_base.sql`~`08_seed_anyang.sql`) 재적재 및 `pm2 restart playon-api --update-env` 검증 | `GEMINI.md`, `server/db/schema.sql`, `server/db/migrations/20261204_drop_dead_columns.sql`, `server/src/auth/validation.js`, `server/src/auth/userDto.js`, `server/src/auth/sessions.js`, `server/src/routes/auth.js`, `server/src/routes/social.js`, `server/src/routes/images.js`, `server/src/routes/notices.js`, `server/src/routes/governance.js`, `server/test/auth.test.js`, `server/test/social.test.js`, `server/test/passwordReset.test.js`, `server/test/helpers/api.js` | `node --check` 전 파일 통과, RDS(`playon`) 29개 테이블·317개 컬럼 무오류 재구축(데모 유저 3·공지 3·센터 161·시설 358·프로그램 395·일정 1,622·할인 795건), `pm2 restart playon-api --update-env` 및 `/api/health`·`/api/health/db`·`/api/v1/centers` 정상 `200 OK`(신규 에러 0건) |
