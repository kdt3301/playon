# 4-4단계 – 시설 예약 (시설 관리·시간칸·예약·변경·취소·차단)

> **3줄 요약**
> 1. 운영자가 본인 센터의 **시설을 등록·수정**합니다. 운영 요일·시간과 예약 단위(30·60·120분)를 정하면 날짜별 **시간칸**(예약 가능 / 예약 완료 / 운영자 차단 / 지난 시간 …)이 자동으로 계산됩니다.
> 2. 일반 회원이 시간칸을 골라 **예약**하면 `F-20261118-0001` 형식의 예약번호가 발급됩니다. **시설 행을 잠그고(`FOR UPDATE`) 겹침을 검사**해서 같은 시간에 5명이 동시에 예약해도 1명만 성공합니다.
> 3. 회원은 **이용 시작 1시간 전까지** 예약을 변경·취소할 수 있습니다. 운영자는 특정 시간을 **차단**하고 **예약자(이름·전화번호)** 를 볼 수 있고, 관리자는 시설을 **강제 제한**할 수 있습니다.

---

## 1. 무엇을 만들었나

| 누가 | 기능 | API |
|---|---|---|
| 누구나 | 시설 목록 | `GET /api/v1/facilities?search&centerId&type&date` |
| 누구나 | 시설 상세 | `GET /api/v1/facilities/{id}` |
| 누구나 | 날짜별 시간칸 | `GET /api/v1/facilities/{id}/slots?date=YYYY-MM-DD` |
| 누구나 | 기간별 시간칸 (센터 일정 달력용, 최대 42일, 5-2에서 추가) | `GET /api/v1/facilities/{id}/slots-range?from&to` |
| 누구나 | 예약 가능 여부 + 예상 이용료 | `GET /api/v1/facilities/{id}/quote?date&startTime&endTime` |
| 일반 회원 | 예약 | `POST /api/v1/facilities/{id}/reservations` |
| 일반 회원 | 내 시설 예약 | `GET /api/v1/me/facility-reservations?status=active\|cancelled` |
| 일반 회원 | 변경용 시간칸 | `GET /api/v1/me/facility-reservations/{id}/slots?date=` |
| 일반 회원 | 변경용 가능 여부 + 예상 이용료 (5-3에서 추가) | `GET /api/v1/me/facility-reservations/{id}/quote?date&startTime&endTime` |
| 일반 회원 | 예약 변경 | `PATCH /api/v1/facility-reservations/{id}` |
| 일반 회원 | 예약 취소 | `POST /api/v1/facility-reservations/{id}/cancel` |
| 운영자 | 내 센터 시설 (비공개 포함) | `GET /api/v1/operator/facilities?centerId=` |
| 운영자 | 시설 등록 / 수정 | `POST /api/v1/facilities`, `PATCH /api/v1/facilities/{id}` |
| 운영자 | 예약자 목록 | `GET /api/v1/operator/facilities/{id}/reservations?date&status` |
| 운영자 | 차단 시간 목록 / 차단 / 해제 | `GET`·`POST /api/v1/operator/facilities/{id}/blocks`, `DELETE …/blocks/{blockId}` |
| 관리자 | 감독 목록 | `GET /api/v1/admin/facilities` |
| 관리자 | 강제 제한 / 해제 | `PATCH /api/v1/admin/facilities/{id}/restriction` |

## 2. 팀에서 정한 규칙 (결정 사항)

| 질문 | 결정 |
|---|---|
| 새 시설 공개 시점 | **프로그램과 같이 비공개(PRIVATE)로 등록** → 관리자 승인 후 공개 (승인 요청은 4-6단계) |
| 회원의 변경·취소 기한 | **이용 시작 1시간 전까지** |
| 회원 1명당 예약 양 제한 | **없음** (프론트와 같음. 비어 있는 칸이면 이어서 여러 칸 예약 가능) |
| 누가 예약하나 | **일반 회원(USER)만** |
| 예약 상태 | 예약하자마자 **예약 확정(CONFIRMED)** (프론트와 같음, 결제 없음) |
| 예약된 시간을 운영자가 차단 | **불가** (409). 프론트 `blockFacility`도 같은 검사를 함 |
| 시설 시간 수정 | 남은 예약이 새 운영 요일·시간·단위 밖으로 벗어나면 **수정 불가** (409, 프론트와 같음) |
| 운영자에게 보여 줄 예약자 정보 | **이름 + 전화번호** (4-3과 같음) |
| 이미지 | 4-8단계에서 `imageId` 연결 완료 ([04-8-images.md](04-8-images.md)) |

## 3. 시간칸 계산 규칙

시설이 `09:00 ~ 21:00`, 60분 단위면 하루에 `09:00~10:00`, `10:00~11:00` … `20:00~21:00` 12칸이 만들어집니다.
각 칸은 아래 순서로 검사해서 **처음 걸린 이유**가 표시됩니다. (프론트 `Utils/facilities.js`의 `facilitySlots`와 같은 결과)

| 순서 | 검사 | `reasonCode` | `label` |
|---|---|---|---|
| 1 | 오늘 이전 날짜 / 이미 시작 시간이 지남 | `PAST` | 지난 시간 |
| 2 | 운영 요일이 아님, 운영 시간·단위에 안 맞음 | `OUTSIDE_HOURS` | 운영 시간 외 |
| 3 | 센터가 임시 휴관·운영 준비 중 | `CENTER_CLOSED` | 센터 운영 중단 |
| 4 | 센터 운영 시간 문구(예: `평일 06:00 ~ 22:00 / 주말 휴무`) 밖 | `OUTSIDE_HOURS` | 운영 시간 외 |
| 5 | 운영자가 차단한 시간과 겹침 | `BLOCKED` | 운영자 차단 |
| 6 | 다른 예약(확정·대기)과 겹침 | `BOOKED` | 예약 완료 |
| – | 모두 통과 | `AVAILABLE` | 예약 가능 |

- **겹침 판단은 반열린 구간 `[시작, 끝)`** 입니다. `10:00~12:00` 예약이 있어도 `12:00~13:00`은 예약할 수 있습니다.
- 센터 운영 시간 문구를 해석할 수 없으면(예: 샘플 센터의 `운영 시간 확인 예정`) 4번 검사는 건너뜁니다. 프론트와 같은 동작입니다.
- 예약 접수 중단(`PAUSED`) 시설은 시간칸이 빈 목록 `[]`입니다.
- **예상 이용료** = 시간당 이용료 × 이용 시간. 예: 20,000원 × 2시간 = 40,000원. 예약할 때 `estimated_fee`에 저장합니다.

## 4. 예약 변경·취소 규칙

| 예약 상태 | 조건 | 변경 | 취소 | `reason` |
|---|---|---|---|---|
| 예약 확정 | 이용 시작 1시간 전보다 이전 | ✅ | ✅ | |
| 예약 확정 | 이용 시작 1시간 전 ~ 이용 종료 | ❌ | ❌ | 이용 시작 1시간 전부터는 변경하거나 취소할 수 없습니다. |
| 예약 확정 | 이용 종료 후 | ❌ | ❌ | 이용이 끝난 예약입니다. |
| 예약 취소 | – | ❌ | ❌ | 이미 취소된 예약입니다. |

- 응답의 `canEdit`, `canCancel`, `reason`으로 프론트 버튼을 켜고 끄면 됩니다.
- **변경**하면 예약번호는 그대로이고, 날짜·시간·예상 이용료만 바뀝니다. 변경할 때는 **내 예약 시간은 비어 있는 것으로** 계산합니다. 그래서 `10:00~11:00`을 `10:00~12:00`으로 늘릴 수 있습니다.
- **취소**해도 행은 지우지 않고 `CANCELLED` + 취소 시각을 남깁니다. 그 시간은 바로 다른 사람이 예약할 수 있습니다.

## 5. API 상세

### 5-1. 시간칸 `GET /facilities/{id}/slots?date=2026-11-21`
```json
{
  "facilityId": "...", "date": "2026-11-21", "bookingControl": "ACTIVE",
  "slots": [
    { "startTime": "09:00", "endTime": "10:00", "available": true,  "reason": "예약 가능", "reasonCode": "AVAILABLE", "label": "예약 가능" },
    { "startTime": "10:00", "endTime": "11:00", "available": false, "reason": "이미 예약된 시간과 겹칩니다.", "reasonCode": "BOOKED", "label": "예약 완료" },
    { "startTime": "14:00", "endTime": "15:00", "available": false, "reason": "운영자가 차단한 시간대입니다.", "reasonCode": "BLOCKED", "label": "운영자 차단" }
  ]
}
```

### 5-2. 예약 `POST /facilities/{id}/reservations`
요청:
```json
{ "date": "2026-11-21", "startTime": "10:00", "endTime": "12:00" }
```
성공 `201`:
```json
{
  "id": "...", "facilityId": "...", "memberId": "...", "centerId": "mock-anyang",
  "facilityName": "배드민턴 코트 A", "centerName": "안양 스포츠센터",
  "displayNumber": "F-20261118-0001",
  "date": "2026-11-21", "startTime": "10:00", "endTime": "12:00", "time": "10:00 ~ 12:00",
  "status": "예약 확정", "reservationStatus": "CONFIRMED", "estimatedFee": 40000,
  "appliedAt": "2026-11-18T10:00:00.000Z", "updatedAt": "...", "cancelledAt": null,
  "canEdit": true, "canCancel": true, "reason": "", "kind": "대관", "version": 1
}
```

| 실패 | 상태 | 코드 |
|---|---|---|
| 비로그인 / 운영자·관리자 | 401 / 403 | `UNAUTHENTICATED` / `FORBIDDEN` |
| 비공개·제한·없는 시설 | 404 | `NOT_FOUND` |
| 예약 접수 중단 시설 | 409 | `BOOKING_PAUSED` |
| 날짜·시간이 운영 요일·시간·단위에 안 맞음, 지난 시간 | 400 | `VALIDATION_FAILED` (`fieldErrors`) |
| 센터 임시 휴관·운영 준비 중 | 409 | `CENTER_CLOSED` |
| 운영자가 차단한 시간 | 409 | `TIME_BLOCKED` |
| 다른 예약과 겹침 | 409 | `TIME_CONFLICT` |

### 5-3. 예약 변경 `PATCH /facility-reservations/{id}`
요청: `{ "date": "2026-11-21", "startTime": "10:00", "endTime": "12:00", "version": 1 }` (`version`은 선택)
실패: 남의 예약 404, 1시간 전 이후 409 `CANNOT_CHANGE`, 다른 사람이 먼저 바꿈 409 `STALE_VERSION`, 겹침 409 `TIME_CONFLICT`.

### 5-4. 예약 취소 `POST /facility-reservations/{id}/cancel`
실패: 남의 예약 404, 이미 취소됨·1시간 전 이후 409 `CANNOT_CANCEL`.

### 5-5. 시설 등록 `POST /facilities` (운영자)
```json
{
  "centerId": "mock-anyang", "name": "배드민턴 코트 A", "type": "코트",
  "description": "실내 코트", "rules": "실내화 필수", "location": "2층", "maxCapacity": 4,
  "hourlyFee": 20000, "weekdays": [1, 2, 3, 4, 5], "openTime": "09:00", "closeTime": "21:00",
  "slotMinutes": 60, "managementStatus": "ACTIVE"
}
```
- `weekdays`: 0=일 ~ 6=토. `closeTime`은 `24:00`도 가능합니다.
- `managementStatus`: `ACTIVE`(예약 받음) / `PAUSED`(예약 접수 중단). `INACTIVE`(비공개 전환)는 400입니다. 비공개 전환은 4-6단계 승인 요청으로 처리합니다.
- 응답의 `managementStatus`는 비공개면 `INACTIVE`, 공개면 `ACTIVE`/`PAUSED`입니다. 프론트 화면 모델과 같아요.

### 5-6. 시설 수정 `PATCH /facilities/{id}` (운영자)
바꿀 항목만 보내면 됩니다. 소속 센터는 바꿀 수 없습니다. 변경 내용은 감사 로그(`FACILITY_UPDATED`)에 전/후 값이 남습니다.
남은 예약이 새 조건 밖으로 벗어나면 409 `RESERVATION_CONFLICT`가 납니다.

### 5-7. 시간 차단 `POST /operator/facilities/{id}/blocks` (운영자)
요청: `{ "date": "2026-11-21", "startTime": "14:00", "endTime": "16:00", "reason": "시설 점검" }`
- 이미 예약된 시간이면 409 `TIME_CONFLICT`, 이미 차단된 시간과 겹치면 409 `TIME_BLOCKED`.
- 해제(`DELETE`)해도 행은 남기고 `deleted_at`(해제 시각)·`deleted_by`(해제한 사람)를 기록합니다.

## 6. 사용한 SQL (보고서용)

### 6-1. ⭐ 겹치는 예약 방지 (예약 트랜잭션)
```sql
START TRANSACTION;

-- ① 시설 행 잠금: 같은 시설에 대한 예약·변경·차단·시설 수정이 한 번에 하나씩만 진행됨
SELECT id FROM facility WHERE id = ? AND deleted_at IS NULL FOR UPDATE;

-- ② 그 날짜에 시간을 차지한 예약·차단 조회 (서버에서 [시작, 끝) 겹침 검사)
SELECT id, reservation_date AS date, start_time, end_time
  FROM facility_reservation
 WHERE facility_id = ? AND reservation_date = ? AND reservation_status IN ('CONFIRMED', 'PENDING');

SELECT id, blocked_date AS date, start_time, end_time
  FROM facility_blocked_time
 WHERE facility_id = ? AND blocked_date = ? AND deleted_at IS NULL;

-- ③ 예약번호 발급 (F-YYYYMMDD-NNNN, 4-3과 같은 방식)
INSERT INTO display_number_sequence (kind, business_day, current_value)
VALUES ('F', ?, LAST_INSERT_ID(1))
ON DUPLICATE KEY UPDATE current_value = LAST_INSERT_ID(current_value + 1);
SELECT LAST_INSERT_ID() AS value;

-- ④ 저장
INSERT INTO facility_reservation
  (id, user_id, facility_id, display_number, reservation_date, start_time, end_time, reservation_status, estimated_fee, applied_at)
VALUES (?, ?, ?, ?, ?, ?, ?, 'CONFIRMED', ?, ?);

COMMIT;
```
**왜 시설 행을 잠그나요?** 두 사람이 동시에 `10:00~12:00`을 예약하면, 둘 다 ②에서 "비어 있음"을 보고 둘 다 저장할 수 있습니다.
①에서 시설 행을 잠그면 두 번째 사람은 첫 번째 트랜잭션이 끝날 때까지 기다립니다. 그래서 ②에서 첫 번째 예약을 보고 409를 받습니다.
시간 겹침은 UNIQUE 제약으로 막을 수 없어서(구간이 조금만 겹쳐도 충돌) 이 방식을 씁니다. 스키마 파일 끝 "백엔드 트랜잭션에서 처리할 것" 2번과 같습니다.

겹침 조건을 SQL로 쓰면 아래와 같습니다. (서버에서는 같은 조건을 JS로 검사합니다.)
```sql
SELECT COUNT(*) FROM facility_reservation
 WHERE facility_id = ? AND reservation_date = ?
   AND reservation_status IN ('CONFIRMED', 'PENDING')
   AND start_time < ?   -- 새 예약의 끝
   AND end_time   > ?;  -- 새 예약의 시작
```
이 조회는 인덱스 `ix_fr_facility_date_status_time (facility_id, reservation_date, reservation_status, start_time, end_time)`를 사용합니다.

### 6-2. 시설 조회 (센터 상태 + 운영 요일을 한 번에)
```sql
SELECT f.*,
       c.name AS center_name, c.operating_hours, c.weekday_hours, c.weekend_hours, c.business_status,
       (c.approval_status = 'APPROVED' AND c.operation_status = 'ACTIVE' AND c.deleted_at IS NULL) AS center_public,
       (SELECT GROUP_CONCAT(w.weekday ORDER BY w.weekday) FROM facility_weekday w WHERE w.facility_id = f.id) AS weekdays
  FROM facility f
  JOIN center c ON c.id = f.center_id
 WHERE f.visibility = 'PUBLIC' AND f.restricted = FALSE AND f.deleted_at IS NULL
   AND c.approval_status = 'APPROVED' AND c.operation_status = 'ACTIVE' AND c.deleted_at IS NULL;
```

### 6-3. 예약 변경 (예약번호 유지)
```sql
SELECT id FROM facility WHERE id = ? FOR UPDATE;                 -- 시설 먼저 (예약과 같은 잠금 순서 → 교착 방지)
SELECT * FROM facility_reservation WHERE id = ? FOR UPDATE;      -- 그다음 예약
-- (내 예약을 제외하고 겹침 검사)
UPDATE facility_reservation
   SET reservation_date = ?, start_time = ?, end_time = ?, estimated_fee = ?, version = version + 1
 WHERE id = ?;
```

### 6-4. 예약 취소 / 차단 해제 (기록을 지우지 않는 소프트 삭제)
```sql
UPDATE facility_reservation
   SET reservation_status = 'CANCELLED', cancelled_at = NOW(3), cancelled_by = ?, version = version + 1
 WHERE id = ?;

UPDATE facility_blocked_time
   SET deleted_at = NOW(3), deleted_by = ?
 WHERE id = ? AND facility_id = ? AND deleted_at IS NULL;
```
DB 제약 `ck_fr_cancel CHECK ((reservation_status = 'CANCELLED') = (cancelled_at IS NOT NULL))`이 "취소 상태면 반드시 취소 시각이 있다"를 보장합니다.

### 6-5. 운영자 예약자 목록 (이름·전화번호만)
```sql
SELECT r.*, f.name AS facility_name, c.name AS center_name,
       u.display_name AS member_name, u.phone AS member_phone
  FROM facility_reservation r
  JOIN facility f ON f.id = r.facility_id
  JOIN center c   ON c.id = f.center_id
  JOIN `user` u   ON u.id = r.user_id
 WHERE r.facility_id = ?
 ORDER BY r.reservation_date, r.start_time;
```

## 7. 파일 구성

| 파일 | 역할 |
|---|---|
| `src/facilities/rules.js` | 입력 검사(`validateFacility`), 예약 가능 검사(`bookingCheck`), 시간칸(`facilitySlots`), 센터 운영 시간 해석(`centerAllows`), 이용료(`estimateFee`), 변경·취소 정책(`reservationPolicy`) |
| `src/facilities/dto.js` | 조회 SQL(`FACILITY_SELECT`, `RESERVATION_SELECT`), DB 행 → API 응답 |
| `src/routes/facilities.js` | 시설·예약·차단·관리자 API (트랜잭션) |
| `src/routes/programs.js` | `operatedCenter`(본인이 운영하는 승인된 센터인지)를 export 해서 같이 사용 |
| `test/facilities.test.js` | 통합 테스트 17개 |

## 8. 테스트 결과

로컬 MySQL 8.4에서 `npm test` 결과 **93개 모두 통과**했습니다. 시설 테스트 17개가 새로 추가됐습니다.

| 테스트 | 확인 내용 |
|---|---|
| 등록 | 비공개로 등록, 공개 상세 404, 입력 검사(단위 45분·종료<시작·이름 없음), 남의 센터 403 |
| 수정 | 감사 로그 기록, 남은 예약이 운영 시간 밖으로 밀려나면 409, 오래된 version 409 |
| 시간칸 | 09~21시 12칸, 지난 날짜는 모두 `PAST`, 예약하면 `BOOKED`, 차단하면 `BLOCKED`, 센터 휴관이면 `CENTER_CLOSED` |
| 예약 | F-번호, 이용료 40,000원, 겹치면 409, 끝 시각에 이어서 예약은 가능, 단위가 안 맞으면 400 |
| ⭐ 동시성 | 같은 시간에 5명이 동시에 예약 → `[201, 409, 409, 409, 409]`, DB에도 1건 |
| 변경·취소 | 예약번호 유지·이용료 재계산, 내 시간과 겹치는 변경은 가능, 취소 후 다른 사람 예약 가능, **1시간 전부터 변경·취소 409** |
| 운영자 | 예약된 시간 차단 불가, 차단·해제(기록 보존), 예약자 이름·전화번호, 다른 운영자 403 |
| 관리자 | 사유 필수, 제한하면 공개 목록에서 사라짐, 해제하면 제한 전 상태(공개)로 복원, 감사 로그 2건 |

## 9. 프론트 연결 (5단계에서)

| 프론트 함수 (`Services/facilityApi.js`) | 연결할 API |
|---|---|
| `getFacilities` / `getFacility` | `GET /facilities`, `GET /facilities/{id}` |
| `getFacilitySlots` | `GET /facilities/{id}/slots?date=` |
| `programStore.getFacilityQuote` (예약 확인 창) | `GET /facilities/{id}/quote` |
| `reserveFacility` | `POST /facilities/{id}/reservations` |
| `saveFacility` | `POST /facilities` / `PATCH /facilities/{id}` (이미지: `imageId`, 4-8단계 참고) |
| `getOwnedFacilityReservations` | `GET /operator/facilities/{id}/reservations` |
| `getOwnedFacilityBlocks` / `blockFacility` / `unblockFacility` | `GET`·`POST`·`DELETE /operator/facilities/{id}/blocks` |
| `getMyFacilityAvailability` / `getMyFacilityQuote` | `GET /me/facility-reservations/{id}/slots` |
| 마이페이지 시설 예약 변경·취소 | `PATCH /facility-reservations/{id}`, `POST …/cancel` |
| `deactivateFacility` / `activateFacility` | 운영자는 4-6단계 승인 요청, 관리자는 `PATCH /admin/facilities/{id}/restriction` |

- 응답의 `time: "10:00 ~ 12:00"`, `status: "예약 확정"` 형식은 프론트 기존 화면 모델과 같아서, 마이페이지 코드는 거의 그대로 쓸 수 있습니다.
- 프론트 `Utils/memberManagement.js`의 변경·취소 정책은 "기한 없음"으로 되어 있습니다. 서버 응답의 `canEdit`·`canCancel`·`reason`을 쓰면 "1시간 전까지" 규칙이 화면에도 반영됩니다.

## 10. RDS

이번 단계는 **스키마 변경이 없어서 RDS에 따로 적용할 것이 없습니다.** (시설 관련 테이블 4개는 3단계에서 이미 만들어져 있음)
