# 4-2단계 – 프로그램 (목록·인기·등록·수정·관리자 제한)

> **3줄 요약**
> 1. 누구나 **공개 프로그램 목록(검색·필터·정렬 4종)·인기 TOP 3·상세**를 볼 수 있고, 각 프로그램에 **신청 인원·남은 자리·모집 상태·첫/다음 수업일**이 계산되어 나옵니다.
> 2. **센터 운영자**만 본인 센터에 프로그램을 등록·수정할 수 있고, 등록하면 **비공개**로 저장됩니다(관리자 승인 후 공개 – 4-6단계).
> 3. **관리자**는 직접 등록·수정은 못 하고, **감독 목록 조회와 강제 제한·해제**만 합니다.

---

## 1. 무엇을 만들었나

| 누가 | 기능 | API |
|---|---|---|
| 누구나 | 프로그램 목록 | `GET /api/v1/programs` |
| 누구나 | 인기 TOP 3 | `GET /api/v1/programs/popular` |
| 누구나 | 프로그램 상세 | `GET /api/v1/programs/{id}` |
| 운영자 | 내가 운영하는 센터 | `GET /api/v1/operator/centers` |
| 운영자 | 내 센터 프로그램 (비공개 포함) | `GET /api/v1/operator/programs` |
| 운영자 | 등록 | `POST /api/v1/programs` |
| 운영자 | 수정 | `PATCH /api/v1/programs/{id}` |
| 관리자 | 감독 목록 | `GET /api/v1/admin/programs` |
| 관리자 | 강제 제한·해제 | `PATCH /api/v1/admin/programs/{id}/restriction` |

## 2. 프로그램 상태 이해하기

| 상태 | 값 | 누가 바꾸나 | 의미 |
|---|---|---|---|
| 공개 여부 (`visibility`) | PUBLIC / **PRIVATE** | 관리자 승인 (4-6단계) | 새 프로그램은 PRIVATE |
| 모집 제어 (`recruitment_control`) | ACTIVE / PAUSED | 운영자 | PAUSED = "모집 중단" |
| 강제 제한 (`restricted`) | TRUE / FALSE | 관리자 | 제한되면 공개 목록에서 즉시 숨김 |

**공개 목록에 보이는 조건** = 공개(PUBLIC) + 제한 아님 + 삭제 안 됨 + 센터도 공개 상태

프론트 호환용 `managementStatus`는 이렇게 만들어 줍니다: 비공개면 `INACTIVE`, 아니면 `ACTIVE`/`PAUSED`.

### 모집 상태 (`applicationStatus`) – 매 조회 때 계산
위에서부터 먼저 맞는 것 하나 (프론트 `programStoreCore.view()`와 같은 순서):

| 순서 | 조건 | 표시 |
|---|---|---|
| 1 | 공개 아님 | 비공개 |
| 2 | 모집 제어 PAUSED | 모집 중단 |
| 3 | 운영 기간에 선택한 요일 수업이 0회 | 일정 확인 필요 |
| 4 | 오늘이 운영 종료일 이후 | 운영 종료 |
| 5 | 신청 시작 전 | 모집 예정 |
| 6 | 신청 마감 후 | 모집 마감 |
| 7 | 유효 신청 수 ≥ 정원 | 정원 마감 |
| 8 | 그 외 | **신청 가능** (`canApply: true`) |

## 3. 팀에서 정한 규칙 (결정 사항)

| 질문 | 결정 |
|---|---|
| 등록 후 공개 | **비공개로 저장 → 관리자 승인 후 공개** (승인 기능은 4-6단계) |
| 비공개·제한 프로그램 상세 주소 | **404** (운영자는 본인 목록에서 확인) |
| 센터가 임시 휴관·운영 준비 중일 때 | 프로그램 신청은 **막지 않음** (프론트와 동일, 시설 예약만 막음) |
| 신청 기간 형식 | 프론트 입력과 같은 **한국 시간 `2026-12-01T09:00`** (서버 DB에는 UTC로 저장) |
| 대표 이미지 | 없어도 등록 가능 (서버는 선택). 4-8단계에서 `imageId` 연결 완료 |
| 운영자의 비공개 전환 | 승인 요청으로 처리 (4-6단계). 지금 수정 API는 ACTIVE/PAUSED만 |
| 관리자 직접 등록·수정 | **불가** (프론트 최신 정책: 프로그램은 운영자 작성, 관리자 감독) |

## 4. API 상세

### 4-1. 목록 `GET /programs`

| 쿼리 | 설명 |
|---|---|
| `search` | 단어마다 "프로그램명 센터명 종목"에 포함. 띄어쓰기 없이 붙여 써도 찾음 (`아침요가` → 아침 요가) |
| `sport`, `centerId` | 종목, 센터 필터 |
| `sort` | `popular`(기본) / `newest` / `deadline` / `fee` |
| `page`, `size` | 페이지 (기본 1, 20) |

| 정렬 | 기준 |
|---|---|
| popular (인기) | 유효 신청 수 ↓ → 최근 신청 시각 ↓ → ID ↑ |
| newest (최신 등록) | 등록 시각 ↓ |
| deadline (마감 임박) | 아직 마감 전인 것 먼저, 마감이 빠른 순 |
| fee (수강료 낮은 순) | 수강료 ↑ |

응답 항목 (API 명세 API-24와 같은 필드):
```json
{
  "id": "...", "centerId": "mock-anyang", "centerName": "안양 스포츠센터",
  "name": "초급 수영", "sport": "수영", "description": "...", "imageId": null, "imageUrl": null,
  "fee": 50000, "startDate": "2026-12-02", "endDate": "2027-01-17", "weekdays": [1, 3],
  "startTime": "10:00", "endTime": "11:00", "capacity": 10,
  "applicationStart": "2026-11-17T00:00", "applicationEnd": "2026-11-28T23:59",
  "applicationType": "direct", "managementStatus": "ACTIVE", "publicVisible": true,
  "applicantCount": 3, "remainingSeats": 7, "lastApplicationAt": "2026-11-18T05:10:00.000Z",
  "canApply": true, "applicationStatus": "신청 가능",
  "firstSessionDate": "2026-12-02", "nextSessionDate": "2026-12-02", "sessionCount": 14,
  "schedule": "운영 기간 2026-12-02 ~ 2027-01-17 · 월·수 10:00 ~ 11:00",
  "createdAt": "...", "updatedAt": "...", "version": 1
}
```
- `weekdays`: **0=일 ~ 6=토**
- `firstSessionDate`: 실제 첫 수업일 (운영 시작일이 아님), `nextSessionDate`: 아직 시작 안 한 다음 수업일

### 4-2. 인기 TOP 3 `GET /programs/popular`
목록과 같은 형식 + `rank` (1~3). 마감·정원 마감 프로그램도 순위에 포함됩니다(프론트와 동일).

### 4-3. 등록 `POST /programs` (운영자)
```json
{
  "centerId": "mock-anyang", "name": "초급 수영", "sport": "수영", "description": "소개",
  "fee": 50000, "capacity": 10, "startDate": "2026-12-01", "endDate": "2027-01-31",
  "weekdays": [1, 3], "startTime": "10:00", "endTime": "11:00",
  "applicationStart": "2026-11-17T00:00", "applicationEnd": "2026-11-28T23:59",
  "applicationType": "direct", "managementStatus": "ACTIVE"
}
```
검사 규칙 (프론트 `Utils/programs.js` validateProgram과 같음):
- 필수: 이름·종목·소개, 수강료 0 이상 정수, 정원 1 이상 정수
- 종료일 ≥ 시작일, **운영 기간 안에 선택 요일의 수업이 1회 이상** 있어야 함
- 종료 시간 > 시작 시간
- 신청 마감 ≥ 신청 시작, **신청 마감은 운영 종료일을 넘을 수 없음**
- 종목은 **해당 센터의 운영 종목** 중 하나
- 본인이 운영하는(ACTIVE 멤버십) **승인·운영 중인 센터**에만 등록 가능

### 4-4. 수정 `PATCH /programs/{id}` (운영자)
보낸 항목만 바뀝니다. 추가 규칙:

| 규칙 | 응답 |
|---|---|
| 운영 센터 변경 불가 | 400 |
| 정원을 현재 유효 신청 수보다 줄일 수 없음 | 400 |
| 신청자 또는 진행 중 상담이 있으면 신청 방식(direct↔consultation) 변경 불가 | 409 |
| **신청자가 있는데** 운영 기간·요일·시간·정원·수강료를 바꾸면 `changeAcknowledged: true` 필요 | 409 `CHANGE_CONFIRMATION_REQUIRED` + 바뀌는 항목 (`fieldErrors.fee: "수강료: 50000 → 70000"`) |
| `version`이 현재와 다르면 | 409 `STALE_VERSION` |

프론트는 409 `CHANGE_CONFIRMATION_REQUIRED`를 받으면 `fieldErrors`의 전후 내용을 확인창에 보여 주고, 확인하면 `changeAcknowledged: true`로 다시 보내면 됩니다.
일정·정원·수강료가 바뀌면 감사 로그(`approval_audit`, kind=PROGRAM, action=PROGRAM_UPDATED)에 전후 값이 남습니다.

### 4-5. 강제 제한·해제 `PATCH /admin/programs/{id}/restriction` (관리자)
```json
{ "restricted": true, "reason": "허위 정보" }
{ "restricted": false, "reason": "수정 확인" }
```
- 사유 필수. 제한하면 공개 목록·상세에서 즉시 사라짐. **해제하면 제한 전 공개 상태로** 돌아감 (원래 비공개였으면 비공개 그대로. 4-6단계에서 결정해 프론트 `force()`와 다르게 바꿈).
- 감사 로그: FORCE_RESTRICTED / RESTRICTION_LIFTED

## 5. 사용한 SQL (보고서용)

### 프로그램 + 센터 + 요일 + 신청 집계를 한 번에 (JOIN + 상관 서브쿼리)
```sql
SELECT p.*,
       c.name AS center_name,
       (c.approval_status = 'APPROVED' AND c.operation_status = 'ACTIVE' AND c.deleted_at IS NULL) AS center_public,
       (SELECT GROUP_CONCAT(w.weekday ORDER BY w.weekday)
          FROM program_weekday w WHERE w.program_id = p.id)                         AS weekdays,
       (SELECT COUNT(*) FROM program_application a
         WHERE a.program_id = p.id AND a.enrollment_status = 'APPLIED')             AS applicant_count,
       (SELECT MAX(a.applied_at) FROM program_application a
         WHERE a.program_id = p.id AND a.enrollment_status = 'APPLIED')             AS last_applied_at
  FROM program p
  JOIN center c ON c.id = p.center_id
 WHERE p.visibility = 'PUBLIC' AND p.restricted = FALSE AND p.deleted_at IS NULL
   AND c.approval_status = 'APPROVED' AND c.operation_status = 'ACTIVE' AND c.deleted_at IS NULL
 ORDER BY applicant_count DESC, last_applied_at IS NULL, last_applied_at DESC, p.id ASC   -- 인기순
 LIMIT 3;
```
- 신청 수는 따로 저장하지 않고 **취소되지 않은(APPLIED) 신청만 매번 COUNT** → 취소하면 바로 인기·남은 자리에 반영됩니다.

### 운영자 권한 확인 (center_operator JOIN)
```sql
SELECT c.*
  FROM center c
  JOIN center_operator o ON o.center_id = c.id AND o.user_id = ? AND o.membership_status = 'ACTIVE'
 WHERE c.id = ? AND c.approval_status = 'APPROVED' AND c.operation_status = 'ACTIVE' AND c.deleted_at IS NULL;
```
- 역할(CENTER_OPERATOR)만으로는 부족하고, **그 센터의 운영자로 연결돼 있어야** 등록·수정할 수 있습니다.

### 수정 – 행 잠금 후 검사, 요일 교체, 감사 로그를 한 트랜잭션으로
```sql
START TRANSACTION;
SELECT id FROM program WHERE id = ? AND deleted_at IS NULL FOR UPDATE;   -- 수정 중 신청 인원 변동 방지
-- (정원 ≥ 유효 신청 수, 신청자 있을 때 변경 확인 등 검사)
UPDATE program SET name = ?, fee = ?, ..., updated_by = ?, version = version + 1 WHERE id = ?;
DELETE FROM program_weekday WHERE program_id = ?;          -- 요일이 바뀐 경우만
INSERT INTO program_weekday (program_id, weekday) VALUES (?, 1), (?, 3);
INSERT INTO approval_audit (..., action, kind, previous_state, next_state)
VALUES (..., 'PROGRAM_UPDATED', 'PROGRAM', '{"fee":"50000"}', '{"fee":"70000"}');
COMMIT;
```

### 관련 DB 제약 (schema.sql)
| 제약 | 의미 |
|---|---|
| `ck_program_fee` | 수강료 ≥ 0 |
| `ck_program_capacity` | 정원 > 0 |
| `ck_program_dates` / `ck_program_times` / `ck_program_apply_window` | 시작 ≤ 종료 |
| `ck_program_weekday` | 요일 0~6 |
| `ck_program_restricted` | 제한이면 제한 시각 필수 |

## 6. 파일 구성

| 파일 | 역할 |
|---|---|
| `src/routes/programs.js` | 프로그램 API 9개 |
| `src/programs/rules.js` | 입력 검사, 수업 회차 계산(첫/다음 수업일·회차 수), 모집 상태 계산, 변경 항목 비교, 한국 시간 변환 |
| `src/programs/dto.js` | 조회 SQL, 공개 조건, DB 행 → API 응답 |
| `test/programs.test.js` | 프로그램 테스트 14개 |

## 7. 확인 결과

**자동 테스트 – 전체 64개 통과 (프로그램 14개 추가)**
- 운영자 센터 목록, 일반 회원·관리자·다른 운영자의 등록 거부
- 입력 검증: 회차 0개, 시간 순서, 모집 마감이 운영 종료 뒤, 음수 수강료, 센터 종목 아님
- 등록 시 비공개 저장, 공개 목록·상세 404, 운영자 목록에는 표시
- 모집 상태 7가지 (신청 가능 / 모집 예정 / 모집 마감 / 정원 마감 / 모집 중단 / 운영 종료 / 비공개), 첫 수업일이 실제 수업 요일
- 검색(붙여 쓰기 포함)·종목·센터 필터, **정렬 4종** (인기는 신청 수가 같으면 최근 신청 순)
- 인기 TOP 3 순위
- 수정: 남의 프로그램 403, 센터 변경·비공개 전환 거부, 정원 하한, **신청자 있을 때 변경 확인(409 → 확인 후 성공)**, 신청 방식 변경 거부, 감사 로그, 오래된 버전 409
- 관리자: 감독 목록(비공개 포함), 강제 제한 → 숨김, 중복 제한 409, 해제 → 원래 상태(공개였으면 공개), 감사 로그

> 신청 수가 필요한 테스트는 4-3단계(수강 신청 API) 전이라 `program_application`에 SQL로 직접 넣어 확인했습니다.

## 8. 프론트 연결 시 바꿀 곳 (5단계)

| 프론트 | 호출할 API |
|---|---|
| `Services/programApi.js` · `getPrograms` | `GET /programs?search&sport&centerId&sort` |
| `programApi.getPopularPrograms` | `GET /programs/popular` |
| `programApi.getProgram` | `GET /programs/{id}` |
| `programApi.manageProgram` (등록) | `POST /programs` |
| `programApi.manageProgram` (수정) | `PATCH /programs/{id}` (409 `CHANGE_CONFIRMATION_REQUIRED` → 확인창 → `changeAcknowledged: true`) |
| 운영자 화면 프로그램 목록 / 센터 선택 | `GET /operator/programs`, `GET /operator/centers` |
| 관리자 콘텐츠 감독 / `governanceApi.moderateContent` | `GET /admin/programs`, `PATCH /admin/programs/{id}/restriction` |

## 9. 남은 것 (2026-11-25 기준으로 상태 갱신)

| 항목 | 상태 |
|---|---|
| 수강 신청·취소, 신청자 조회 | ✅ 4-3단계에서 완료 |
| 공개 요청 → 관리자 승인 (비공개 ↔ 공개) | ✅ 4-6단계에서 완료 |
| 대표 이미지 | ✅ 4-8단계에서 완료 |
| 발표용 샘플 프로그램 | ✅ seed.sql에 추가 (`[샘플]` 프로그램 2개) |
