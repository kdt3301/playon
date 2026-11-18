# PLAYON DB 설계 요구사항

2026-11-16 기준. **실제 DB 스키마나 마이그레이션 SQL이 아닌 협의용 요구사항**이다. AGENTS.md에는 서버/AWS RDS MySQL 담당자가 별도라고 기록돼 있으며 실제 연결·서버 스키마는 저장소에서 확인되지 않았다. 아래 타입은 MySQL 계열 기준 제안이며 담당자가 확정한다.

[API 제안](PLAYON_API_SPEC.md) · [역할](PLAYON_ROLE_MATRIX.md) · [이관 체크리스트](PLAYON_INTEGRATION_CHECKLIST.md)

## 공통 원칙

- 코드의 문자열 ID(prefix UUID, application-N, seed ID)를 운영 DB PK로 그대로 확정하지 않는다. 서버 PK를 새로 쓰면 legacy_client_id 매핑을 보존한다. 타입 string(128)은 이관 친화적 후보일 뿐이다.
- 업무 날짜 DATE와 시각 DATETIME(3) UTC 저장/ISO 오프셋 응답, 시간대 Asia/Seoul을 명확히 합의한다. 이름/주소/본문은 utf8mb4 등 한글 저장 설정을 검토한다.
- 서버 인증 정보와 브라우저 Mock 역할/프로필은 분리한다. isMock/isLegacyFixture는 운영 회원 사실로 이관하지 않는다. 현재 8개 가상 센터와 3개 시설/예시 신청은 운영 실재 데이터가 아니다.
- PK/표시번호/FK/감사 시각은 서버가 발급·검증한다. 서버 정원/가격/권한과 클라이언트 계산값이 다르면 서버 결과를 우선한다.

## 관계 개요

```mermaid
erDiagram
 USER ||--o{ CENTER_OPERATOR : manages
 CENTER ||--o{ CENTER_OPERATOR : membership
 USER ||--o{ CENTER_APPLICATION : submits
 CENTER ||--o{ PROGRAM : operates
 CENTER ||--o{ FACILITY : provides
 USER ||--o{ PROGRAM_APPLICATION : applies
 PROGRAM ||--o{ PROGRAM_APPLICATION : has
 USER ||--o{ FACILITY_RESERVATION : books
 FACILITY ||--o{ FACILITY_RESERVATION : has
 FACILITY ||--o{ FACILITY_BLOCKED_TIME : blocks
 USER ||--o{ CONSULTATION : requests
 PROGRAM ||--o{ CONSULTATION : consults
 CONSULTATION o|--o| PROGRAM_APPLICATION : confirms
 CENTER ||--o{ APPROVAL_REQUEST : requests
 APPROVAL_REQUEST ||--o{ APPROVAL_AUDIT : records
 USER ||--o{ NOTICE : authors
 IMAGE }o--o{ NOTICE : attaches
```

프로그램/시설/센터와 IMAGE의 연결은 이미지 참조 또는 별도 RESOURCE_IMAGE를 사용하도록 협의한다. 그림의 관계는 요구사항이며 실제 FK 생성물이 아니다.

## USER

실제 근거: client/src/Data/MockMember.js, Data/MockAccounts.js; Services/memberProfileStoreCore.js.

| 필드/제약 | 타입 제안 | 필수/조건 |
|---|---|---|
| id PK | string(128) | 필수 |
| display_name | string(50) | 필수 |
| email | string(254) | 필수·로그인/연락 이메일 정책 협의 |
| phone | string(20) | 선택 |
| role | USER/CENTER_OPERATOR/ADMIN | 필수 |
| account_status | ACTIVE/RESTRICTED 제안 | 필수 |
| joined_at | DATETIME(3) | 필수 |
| password_hash | string | 일반 인증 채택 시 서버 전용 |

관계·업무 규칙: 회원 1:N 프로그램 신청/시설 예약/상담/센터 신청. 세션·비밀번호·실제 이메일 변경은 Mock 프로필 오버레이와 분리. 로그인 이메일 UNIQUE/대소문자·정규화·재인증 정책 협의.

## CENTER

실제 근거: client/src/Data/MockCenters.js; Services/centerApplicationStoreCore.js publicCenter/governed.

| 필드/제약 | 타입 제안 | 필수/조건 |
|---|---|---|
| id PK | string(128) | 필수 |
| name | string(150) | 필수 |
| region | string(150) | 선택 |
| address | string(300) | 필수 |
| detail_address | string(200) | 선택 |
| latitude | DECIMAL(10,7) | 선택 |
| longitude | DECIMAL(10,7) | 선택 |
| sports | 종목 연결 테이블 또는 JSON | 필수 |
| description | TEXT | 선택 |
| operating_hours | TEXT | 필수 |
| weekday_hours/weekend_hours | TEXT 또는 정규화 운영시간 | 선택 |
| holidays | TEXT 또는 휴무 일정 | 선택 |
| approval_status | PENDING/HELD/APPROVED/REJECTED/SUSPENDED 호환 | 필수 |
| operation_status | ACTIVE/SUSPENDED 제안 | 필수 |
| deleted_at | DATETIME(3) | 선택 |
| representative_image_id/static_map_image_id | IMAGE FK | 선택 |
| version | 정수 | 필수 |

관계·업무 규칙: 센터 1:N 프로그램·시설. 승인/중지/소프트 삭제와 운영 휴관 상태를 분리. 현재 status=임시 휴관인 산본은 approvalStatus=APPROVED여도 예약 제한. 위도·경도는 실제 검증 위치만 저장하고 미확인은 null.

## CENTER_OPERATOR

실제 근거: client/src/Data/MockCenterOperators.js; Services/programState.js centers; programStoreCore.ownedCenters/operator.

| 필드/제약 | 타입 제안 | 필수/조건 |
|---|---|---|
| id PK | string(128) | 필수 |
| user_id FK | USER.id | 필수 |
| center_id FK | CENTER.id | 필수 |
| membership_status | ACTIVE/REVOKED 제안 | 필수 |
| granted_by FK | USER.id | 필수 |
| granted_at/revoked_at | DATETIME(3) | 선택 |
| version | 정수 | 필수 |

관계·업무 규칙: 현재 Mock은 단일 ownerId를 사용한다. 서버는 다중 관리 권한을 지원할지 협의. UNIQUE(user_id,center_id) 또는 유효 멤버십 중복 제약 필요. 일반회원 센터 승인 시 역할 승격/멤버십 부여를 함께 처리해야 한다.

## CENTER_APPLICATION

실제 근거: client/src/Services/centerApplicationStoreCore.js submit/persistedFields.

| 필드/제약 | 타입 제안 | 필수/조건 |
|---|---|---|
| id PK | string(128) | 필수 |
| owner_id FK | USER.id | 필수 |
| proposed_center_data | 센터 신청 필드/별도 정규화 | 필수 |
| representative/contact | 문자열 | 필수 |
| submitted_at | DATETIME(3) | 필수 |
| approval_status | PENDING/HELD/APPROVED/REJECTED | 필수 |
| reviewed_by FK | USER.id | 선택 |
| reviewed_at | DATETIME(3) | 선택 |
| review_reason | TEXT | 선택 |
| approved_center_id FK | CENTER.id | 선택 |

관계·업무 규칙: 실제 코드에서 승인된 신청 id가 센터 id로 쓰이는 Mock 편의가 있다. 운영 DB에서는 신청과 센터를 분리하고 이관 매핑을 남긴다. 주소·연락처·소개·시설 안내·이미지는 현재 영속 저장 범위가 제한되므로 원본이 없는 필드를 만들어 채우지 않는다.

## PROGRAM

실제 근거: client/src/Services/programStoreCore.js save/view.

| 필드/제약 | 타입 제안 | 필수/조건 |
|---|---|---|
| id PK | string(128) | 필수 |
| center_id FK | CENTER.id | 필수 |
| name | string(150) | 필수 |
| sport | string 또는 종목 FK | 필수 |
| description | TEXT | 필수 |
| image_id FK | IMAGE.id | 선택(신규 UI 필수) |
| fee | DECIMAL(12,2) | 필수 |
| start_date/end_date | DATE | 필수 |
| weekdays | 자식 테이블 또는 JSON | 필수 |
| start_time/end_time | TIME | 필수 |
| capacity | 양의 정수 | 필수 |
| application_start/application_end | DATETIME(3) | 필수 |
| application_type | direct/consultation | 필수 |
| visibility | PUBLIC/PRIVATE | 필수 |
| recruitment_control | ACTIVE/PAUSED | 필수 |
| restricted | BOOLEAN | 필수 |
| deleted_at | DATETIME(3) | 선택 |
| created_by/updated_by FK | USER.id | 필수 |
| version | 정수 | 필수 |

관계·업무 규칙: 모집 예정/가능/마감/정원 마감/운영 종료는 현재 기간·정원·공개 상태에서 계산한다. 저장 상태와 계산 상태를 혼동하지 않는다. 신청자가 있으면 일정·금액·정원 변경 확인/통지 정책이 필요하고 정원은 유효 인원보다 작게 줄이지 못한다.

## PROGRAM_APPLICATION

실제 근거: client/src/Services/programStoreCore.js makeEnrollment/manage; Utils/enrollments.js.

| 필드/제약 | 타입 제안 | 필수/조건 |
|---|---|---|
| id PK | string(128) | 필수 |
| user_id FK | USER.id | 필수 |
| program_id FK | PROGRAM.id | 필수(이관 예시의 null은 격리) |
| display_number | string(40) UNIQUE | 필수 |
| enrollment_status | APPLIED/CANCELLED | 필수 |
| applied_at | DATETIME(3) | 필수 |
| cancelled_at | DATETIME(3) | 선택 |
| fee_snapshot | DECIMAL(12,2) | 선택 |
| program_name/center_name/schedule_snapshot | 문자열 또는 JSON | 정책 협의 |
| version | 정수 | 필수 |

관계·업무 규칙: 회원·프로그램별 동시에 유효한 신청 1건. 취소 후 새 신청은 새 PK/번호이며 이전 행은 유지한다. 취소 이후 번호를 재사용하지 않는다. 실제 수강 중·종료·환불 정책과 기존 신청 당시 금액 보존은 별도 협의.

## FACILITY

실제 근거: client/src/Services/facilityStoreCore.js saveFacility/decorate.

| 필드/제약 | 타입 제안 | 필수/조건 |
|---|---|---|
| id PK | string(128) | 필수 |
| center_id FK | CENTER.id | 필수 |
| name/type | 문자열 | 필수 |
| description/rules | TEXT | 필수 |
| location | string(200) | 필수(이전 데이터 null 허용) |
| max_capacity | 양의 정수 | 선택 |
| weekdays | 자식 테이블 또는 JSON | 필수 |
| open_time/close_time | TIME | 필수 |
| slot_minutes | 30/60/120 정수 | 필수 |
| hourly_fee | DECIMAL(12,2) | 필수 |
| image_id FK | IMAGE.id | 선택 |
| visibility | PUBLIC/PRIVATE | 필수 |
| booking_control | ACTIVE/PAUSED | 필수 |
| deleted_at | DATETIME(3) | 선택 |
| version | 정수 | 필수 |

관계·업무 규칙: ADMIN 전체 직접 운영, 운영자는 소유 승인 센터만 편집. 관리자 공개 전환은 자기 승인 없음. 운영 시간·요일·단위 변경이 미래 확정/대기 예약을 범위 밖으로 만들면 거부/별도 정책 필요. 물리 삭제로 예약을 잃지 않는다.

## FACILITY_RESERVATION

실제 근거: client/src/Services/facilityStoreCore.js reserveFacility/manageFacilityReservation; Utils/facilities.js.

| 필드/제약 | 타입 제안 | 필수/조건 |
|---|---|---|
| id PK | string(128) | 필수 |
| user_id FK | USER.id | 필수 |
| facility_id FK | FACILITY.id | 필수 |
| display_number | string(40) UNIQUE | 필수 |
| reservation_date | DATE | 필수 |
| start_time/end_time | TIME | 필수 |
| reservation_status | CONFIRMED/PENDING/CANCELLED | 필수 |
| estimated_fee | DECIMAL(12,2) | 필수 |
| applied_at/updated_at | DATETIME(3) | 필수 |
| cancelled_at | DATETIME(3) | 선택 |
| version | 정수 | 필수 |

관계·업무 규칙: 현재 time 문자열은 start ~ end로 저장되므로 서버 DTO 어댑터가 분리/결합한다. 확정/대기는 점유, 취소는 미점유. 반열림 구간 [start,end): 이전 종료=다음 시작은 겹치지 않는다. 금액 반올림/최소 단위·센터 휴무·지난 시간 기준은 합의 필요.

## CONSULTATION

실제 근거: client/src/Services/consultationStoreCore.js requestConsultation/change/confirmConsultation.

| 필드/제약 | 타입 제안 | 필수/조건 |
|---|---|---|
| id PK | string(128) | 필수 |
| program_id FK | PROGRAM.id | 필수 |
| user_id FK | USER.id | 필수 |
| center_id FK | CENTER.id | 필수 |
| display_number | string(40) UNIQUE | 필수 |
| contact | string(20) | 필수 |
| method | string | 필수 |
| preferred_contact_time | string(100) | 선택 |
| message | TEXT(현재 최대 1000자) | 선택 |
| consented_at | DATETIME(3) | 필수 |
| consent_version | string | 운영 추가 제안 |
| status | 상담 접수/상담 진행 중/상담 완료/수강 확정/상담 취소 호환 | 필수 |
| confirmed_application_id FK | PROGRAM_APPLICATION.id | 선택 UNIQUE 검토 |
| memo | TEXT | 운영자 전용 |
| created_at/updated_at/cancelled_at | DATETIME(3) | 상태별 |

관계·업무 규칙: 상담 자체는 정원 미점유. 상담 완료 후 본인 동의 시 정원 확인·신청 생성·상담 전환을 트랜잭션으로 처리한다. 메모/내부 이력은 회원 응답에서 제외한다. 확정 후 수강 취소가 상담 행을 삭제하지 않는다.

## APPROVAL_REQUEST

실제 근거: client/src/Services/governanceStoreCore.js request/review.

| 필드/제약 | 타입 제안 | 필수/조건 |
|---|---|---|
| id PK | string(128) | 필수 |
| number | 정수 또는 표시번호 UNIQUE | 필수 |
| kind | center/program/facility | 필수 |
| target_id | 대상 참조 | 필수 |
| center_id FK | CENTER.id | 필수 |
| requester_id/reviewer_id FK | USER.id | 상태별 |
| requested_target_version | 정수 | 필수 제안 |
| base_public/desired_public | BOOLEAN | 콘텐츠 요청 |
| reason/review_reason | TEXT | 필수 정책 |
| status | PENDING/HELD/APPROVED/REJECTED | 필수 |
| created_at/reviewed_at | DATETIME(3) | 상태별 |

관계·업무 규칙: kind=center는 현재 센터 삭제 신청이다. 신규 센터 심사는 별도 store/신청에 있다. 다형 target_id의 FK 보장은 대상별 연결 테이블 또는 유형별 FK 중 협의한다. 같은 대상의 PENDING/HELD 충돌 요청 금지, 완료 요청 재심사 금지.

## APPROVAL_AUDIT

실제 근거: client/src/governanceStoreCore.history 및 request.history; centerApplicationStore.review.

| 필드/제약 | 타입 제안 | 필수/조건 |
|---|---|---|
| id PK | string(128) | 필수 |
| request_id FK | APPROVAL_REQUEST.id | 선택 |
| actor_id FK | USER.id | 필수 |
| action/kind | 문자열 | 필수 |
| target_id | 대상 식별 | 필수 |
| reason | TEXT | 필수 |
| occurred_at | DATETIME(3) | 필수 |
| previous_state/next_state | JSON | 제안 |

관계·업무 규칙: 승인·반려·보류·강제 제한·시설 공개·센터 중지·회원 제한을 감사한다. 신규 센터 심사와 통합 조치 로그가 현재 분리돼 있으므로 서버에서 일관된 감사 경계를 결정한다. 수정/삭제 권한을 제한하고 보관 정책을 합의한다.

## NOTICE

실제 근거: client/src/Services/noticeStoreCore.js content/create/update/remove.

| 필드/제약 | 타입 제안 | 필수/조건 |
|---|---|---|
| id PK | string(128) | 필수 |
| display_number | 양의 정수 UNIQUE | 필수 |
| title | string | 필수 |
| content | TEXT | 필수 |
| category | GENERAL/IMPORTANT/MAINTENANCE/EVENT | 필수 |
| pinned | BOOLEAN | 필수 |
| author_id FK | USER.id | 필수 |
| views | 0 이상 정수 | 필수 |
| created_at/updated_at/deleted_at | DATETIME(3) | 상태별 |
| version | 정수 | 필수 |

관계·업무 규칙: 번호는 수정/정렬/삭제로 재발급하지 않는다. 실제 조회수 증가·중복 방문·삭제/보존은 서버 정책 필요. 본문은 현재 React 텍스트 표시이며 임의 HTML 실행 계약이 아니다. 이벤트 공지는 쿠폰/결제 기능이 아니다.

## IMAGE

실제 근거: client/src/Services/imageStorageCore.js; resourceImages.js; noticeStoreCore.prepareImages.

| 필드/제약 | 타입 제안 | 필수/조건 |
|---|---|---|
| id PK | string(128) | 필수 |
| storage_key | string | 필수 |
| public_url 또는 조회 경로 | string | 선택 |
| original_name | string | 선택 |
| mime_type | string | 필수 |
| byte_size | 양의 정수 | 필수 |
| uploaded_by FK | USER.id | 필수 |
| resource_type/resource_id | 연결 테이블 권장 | 상태별 |
| alt_text | string | 선택 |
| created_at/deleted_at | DATETIME(3) | 상태별 |

관계·업무 규칙: 운영은 객체 저장소 또는 동등한 파일 저장소+DB 메타데이터 제안. Blob URL은 DB 영구 URL이 아니다. JPG/PNG/WebP 5MB, 공지 최대 5장/프로그램·시설 1장 UI 제약을 서버에서 파일 내용까지 검증한다. 공유 참조·이력/보존 확인 없이 옛 이미지 객체를 삭제하지 않는다.

## FACILITY_BLOCKED_TIME

실제 근거: client/src/Services/facilityStoreCore.js blockFacility/unblockFacility.

| 필드/제약 | 타입 제안 | 필수/조건 |
|---|---|---|
| id PK | string(128) | 필수 |
| facility_id FK | FACILITY.id | 필수 |
| date | DATE | 필수 |
| start_time/end_time | TIME | 필수 |
| created_by FK | USER.id | 필수 제안 |
| created_at/deleted_at | DATETIME(3) | 상태별 |
| reason | TEXT | 제안 |

관계·업무 규칙: 시설 시간 단위/운영 범위와 현재 예약 점유를 검증한다. 관리자 또는 소유 운영자만 생성/해제. 차단 해제가 기존 예약을 취소하거나 다른 차단을 해제하지 않는다.

## DISPLAY_NUMBER_SEQUENCE

실제 근거: client/src/Utils/reservationNumbers.js, reservationMigration.js; programStoreCore.allocateNumber.

| 필드/제약 | 타입 제안 | 필수/조건 |
|---|---|---|
| kind | C/F/S | 복합 PK |
| business_day 또는 legacy_bucket | DATE/별도 구분 | 복합 PK |
| last_value | 큰 정수 | 필수 |
| updated_at | DATETIME(3) | 필수 |

관계·업무 규칙: 행 잠금/DB sequence 등으로 증가와 레코드 삽입을 하나의 트랜잭션으로 처리한다. L은 과거 생성일 미확인 데이터용 별도 버킷이며 날짜를 지어내지 않는다. 프로그램 신청·시설 예약·상담별 표시번호 UNIQUE를 보장한다.

## 트랜잭션과 인덱스 요구사항

1. 수강 신청: 인증·공개/센터 상태·모집 기간·유효 중복 신청 확인 → 정원 잠금/조건부 증가 → 표시번호 발급 → 신청 저장 → 커밋. 클라이언트의 남은 자리 값을 신뢰하지 않는다.
2. 신청 취소: 본인/현재 상태/취소 정책 확인 → CANCELLED/cancelled_at/감사 저장 → 집계·캐시 갱신. 취소 번호는 유지하며 중복 요청은 멱등성 정책에 따라 거부 또는 같은 결과를 반환한다.
3. 시설 예약: 시설/날짜 범위를 잠그고 [start,end) 겹침을 검사한다. start < existingEnd AND end > existingStart, 활성 상태만 점유한다. 단순 UNIQUE(facility_id,date,start_time)만으로 긴 구간 겹침을 막을 수 없다. DB 잠금/격리 수준/슬롯 모델을 담당자가 선택한다.
4. 시설 변경: 자기 예약을 제외하고 새로운 구간 검사, 이전 점유 해제와 새 점유 확보를 원자적으로 수행한다. 취소/차단/운영시간 변경도 같은 경합 범위를 검토한다.
5. 승인 처리: 승인 요청 버전·현재 상태·대상 존재·소유권·센터 상태·강제 제한·당시 공개 상태 확인 → 요청 결과/대상 공개 또는 소프트 삭제/감사 저장을 함께 커밋한다.
6. 상담 확정: 회원 동의와 상담 완료 검증 → 일반 신청과 동일한 정원/중복/번호 발급 경로 → confirmed_application_id 연결을 함께 커밋한다.
7. 인덱스 후보: 신청(user_id,status,applied_at), 신청(program_id,status,applied_at), 예약(facility_id,date,status,start_time,end_time), 예약(user_id,status,date), 상담(center_id,status,created_at), 승인(target_kind,target_id,status), 센터(approval_status,operation_status,deleted_at), 공지(pinned,created_at), 표시번호 UNIQUE. 정원 집계 materialized counter 사용 시 재검증/재구축 정책 필요.
8. 공간 검색: 초기 bounding box + 정확한 거리 계산/공간 인덱스 등을 검토한다. 현재 Haversine은 직선거리 10km이며 이동 거리나 내비게이션 거리가 아니다. 좌표 미확인·중지/삭제 센터는 거리 결과에서 제외한다.
9. 요금: 현재 JS 예상 요금과 실제 결제 금액을 구분한다. 예약 단위가 30분이면 시간당 요금의 분수 금액이 가능하므로 원 단위 반올림/최소 과금·세금/할인 규칙을 합의한다. 결제/쿠폰/환불 테이블은 현재 범위에 구현되지 않았다.

## 이관·보존·미확정 사항

- 현재 centerBinding은 seed:centerId 또는 신청ID:submittedAt로 예전 센터 ID 재사용을 막는다. 서버는 immutable PK/owner membership/version으로 같은 보호를 제공한다.
- 프로그램·시설의 이미지 Blob과 localStorage imageId가 서로 다른 저장소에 있다. 명시적 승인된 이관 작업으로 Blob 업로드→서버 이미지 ID 매핑→참조 갱신을 검증한다. 누락된 Blob은 누락으로 보고하고 다른 사진을 대체하지 않는다.
- 센터 신청의 담당자/연락처/소개/대표 이미지/업로드 정적 위치 이미지는 일부만 메모리에 있고 새로고침 시 사라진다. 공지 첨부 이미지도 현재 재시작 복원이 없다. 사라진 원본을 추정해 DB에 생성하지 않는다.
- 생성일 없는 기존 예약은 L 번호를 유지하거나 서버가 승인한 이관 번호로 매핑한다. 실제 생성일·과거 취소 시각을 현재 시각으로 채우지 않는다.
- 소프트 삭제 센터는 일반 조회와 신규 신청/예약에서 제외하되 기존 신청·상담·이미지를 연쇄 삭제하지 않는다. 중지/삭제 이후 기존 예약 안내·환불·업무 이관 정책은 협의 필요다.
- 연락처/상담 내용/감사 로그의 보존 기간·파기·권리 처리, 파일 삭제·보관 정책은 운영 전 별도 확정해야 한다. 이 문서는 법적 운영 정책을 확정하지 않는다.
- 코드의 center 신청 저장소와 governance 승인 저장소는 분리돼 있다. 실제 DB는 승인·권한 부여·센터 생성과 운영 조치의 일관성을 보장해야 한다.
