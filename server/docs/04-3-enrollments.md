# 4-3단계 – 수강 신청 (신청·취소·내역·신청자 조회)

> **3줄 요약**
> 1. 일반 회원이 프로그램에 **수강 신청·취소**를 하고 **내 신청 내역**을 볼 수 있습니다. 신청하면 `C-20261118-0001` 형식의 **예약번호**가 발급됩니다.
> 2. **정원 초과 방지**: 프로그램 행을 잠그고(`FOR UPDATE`) 인원을 센 뒤 저장해서, 정원 1명에 5명이 동시에 신청해도 1명만 성공합니다.
> 3. 취소는 **첫 수업 시작 전까지만** 가능하고, 취소해도 기록과 예약번호는 남습니다. 운영자는 본인 센터 프로그램의 **신청자(이름·전화번호)** 를 볼 수 있습니다.

---

## 1. 무엇을 만들었나

| 누가 | 기능 | API |
|---|---|---|
| 일반 회원 | 수강 신청 | `POST /api/v1/programs/{id}/applications` |
| 일반 회원 | 신청 취소 | `POST /api/v1/program-applications/{id}/cancel` |
| 일반 회원 | 내 수강 신청 | `GET /api/v1/me/program-applications?status=active\|cancelled` |
| 운영자 | 신청자 목록 | `GET /api/v1/operator/programs/{id}/applications?status=` |

## 2. 신청 상태

DB에는 `APPLIED`(유효) / `CANCELLED`(취소) 두 가지만 저장하고, 화면 표시는 날짜로 계산합니다.

| DB 상태 | 조건 | 표시 (`status`) | 취소 가능 |
|---|---|---|---|
| APPLIED | 첫 수업 시작 전 | **신청 완료** | ✅ |
| APPLIED | 첫 수업 시작 후 ~ 운영 종료 전 | 수강 중 | ❌ |
| APPLIED | 운영 종료 후 | 수강 종료 | ❌ |
| CANCELLED | – | 취소 완료 | ❌ |

- 정원·인기·남은 자리 계산에는 **APPLIED만** 셉니다 → 취소하면 바로 자리가 생깁니다.
- 응답의 `canCancel`, `cancelReason`으로 프론트가 취소 버튼을 켜고 끄면 됩니다.

## 3. 팀에서 정한 규칙 (결정 사항)

| 질문 | 결정 |
|---|---|
| 누가 신청할 수 있나 | **일반 회원(USER)만** (권한표: 운영자·관리자는 회원용 신청 불가) |
| 취소 기한 | **첫 수업 시작 전까지** (환불·결제는 없음) |
| 운영자에게 보여 줄 신청자 정보 | **이름 + 전화번호** (이메일·생년월일 제외) |
| 취소 후 재신청 | 가능, **새 신청 행 + 새 예약번호** (이전 취소 기록은 그대로) |
| 상담 후 신청 프로그램 | 바로 신청 불가 (409 `CONSULTATION_REQUIRED`) → 4-5단계 상담에서 확정 |
| 신청 당시 정보 | 수강료·프로그램명·센터명·일정을 **스냅샷**으로 함께 저장 (나중에 프로그램이 바뀌어도 신청 당시 금액 확인 가능) |

## 4. API 상세

### 4-1. 수강 신청 `POST /programs/{id}/applications`
요청 본문 없음 (누가 신청하는지는 로그인 세션으로 판단).

성공 `201`:
```json
{
  "id": "...", "programId": "...", "memberId": "...",
  "programName": "초급 수영", "centerId": "mock-anyang", "centerName": "안양 스포츠센터",
  "displayNumber": "C-20261118-0003", "status": "신청 완료", "enrollmentStatus": "APPLIED",
  "appliedAt": "2026-11-18T10:00:00.000Z", "cancelledAt": null, "fee": 50000,
  "date": "2026-12-02", "time": "10:00 ~ 11:00",
  "firstSessionDate": "2026-12-02", "nextSessionDate": "2026-12-02",
  "startDate": "2026-12-01", "endDate": "2027-01-31",
  "schedule": "운영 기간 2026-12-01 ~ 2027-01-31 · 월·수 10:00 ~ 11:00",
  "canCancel": true, "cancelReason": "", "kind": "수강", "version": 1
}
```

| 실패 | 코드 |
|---|---|
| 비로그인 / 운영자·관리자 | 401 / 403 |
| 프로그램 없음·비공개 | 404 |
| 상담 후 신청 프로그램 | 409 `CONSULTATION_REQUIRED` |
| 모집 예정·모집 마감 | 409 `OUTSIDE_WINDOW` |
| 정원 마감 | 409 `CAPACITY_EXCEEDED` |
| 모집 중단·운영 종료 등 | 409 `APPLICATION_CLOSED` (메시지에 사유) |
| 이미 신청함 | 409 `ALREADY_APPLIED` |
| 같은 프로그램 상담 진행 중 | 409 `CONSULTATION_IN_PROGRESS` |

### 4-2. 신청 취소 `POST /program-applications/{id}/cancel`
- 본인 신청만. 남의 신청 ID를 넣으면 **존재 여부도 숨기고 404**.
- 첫 수업 시작 후·운영 종료 후·이미 취소 → 409 `CANNOT_CANCEL` (메시지에 사유)
- 성공하면 같은 형식으로 `status: "취소 완료"`, `cancelledAt` 채워서 응답. **예약번호는 그대로**.

### 4-3. 내 수강 신청 `GET /me/program-applications`
`?status=active`(진행 중) / `?status=cancelled`(취소 내역) / 없으면 전체. 최근 신청 순.

### 4-4. 운영자 신청자 목록 `GET /operator/programs/{id}/applications`
본인 센터(ACTIVE 운영자 연결) 프로그램만. 각 항목에 `member: { displayName, phone }` 추가. 신청 순.

## 5. 사용한 SQL (보고서용)

### ⭐ 수강 신청 – 정원 초과를 막는 트랜잭션
```sql
START TRANSACTION;

-- ① 프로그램 행 잠금: 같은 프로그램에 동시에 들어온 신청은 여기서 한 줄로 줄을 섬
SELECT id FROM program WHERE id = ? AND deleted_at IS NULL FOR UPDATE;

-- ② 잠근 상태에서 현재 유효 신청 수를 셈 (다른 신청이 끼어들 수 없음)
SELECT COUNT(*) FROM program_application WHERE program_id = ? AND enrollment_status = 'APPLIED';
--    → 정원 이상이면 ROLLBACK, 409 CAPACITY_EXCEEDED
--    → 본인 중복 신청, 진행 중 상담도 확인

-- ③ 예약번호 발급 (아래 SQL)
-- ④ 신청 저장 (+ 신청 당시 수강료·이름·일정 스냅샷)
INSERT INTO program_application (id, user_id, program_id, display_number, source, applied_at,
                                 fee_snapshot, program_name_snapshot, center_name_snapshot, schedule_snapshot)
VALUES (?, ?, ?, 'C-20261118-0003', 'DIRECT', ?, 50000, '초급 수영', '안양 스포츠센터', '{...}');
COMMIT;   -- 여기서 잠금이 풀리고 다음 신청이 진행됨
```
- **잠금 없이** "인원 확인 → 저장"을 하면, 두 사람이 동시에 "남은 자리 1"을 보고 둘 다 저장해 정원을 넘길 수 있습니다(경쟁 상태, race condition).
- 테스트: 정원 1명에 5명 동시 신청 → **201 한 번, 409 네 번**, DB의 유효 신청 1건.

### 예약번호 발급 – 원자적 카운터
```sql
INSERT INTO display_number_sequence (kind, business_day, current_value)
VALUES ('C', '2026-11-18', LAST_INSERT_ID(1))
ON DUPLICATE KEY UPDATE current_value = LAST_INSERT_ID(current_value + 1);

SELECT LAST_INSERT_ID();   -- 방금 올린 값 → 'C-20261118-' + 4자리
```
- (종류, 날짜) 행이 없으면 1로 만들고, 있으면 1 올립니다. 이 행도 잠기므로 동시에 신청해도 **같은 번호가 나오지 않습니다**.
- 신청 INSERT와 **같은 트랜잭션**이라, 신청이 실패하면 번호 증가도 함께 취소됩니다.
- 날짜는 **한국 날짜** 기준. 다음 날이 되면 0001부터 다시 시작합니다.

### 한 사람·한 프로그램에 유효 신청 1건 – DB 제약 (schema.sql)
```sql
active_program_id VARCHAR(128) GENERATED ALWAYS AS
  (IF(enrollment_status = 'APPLIED', program_id, NULL)) STORED,
UNIQUE KEY uq_pa_one_active (user_id, active_program_id)
```
- 유효(APPLIED)일 때만 값이 생기고 취소하면 NULL이 됩니다. UNIQUE는 NULL을 여러 개 허용하므로 **취소 기록은 여러 개, 유효 신청은 1개**만 가능합니다.
- 서버 검사를 뚫는 아주 드문 동시 요청도 DB가 최종적으로 막습니다.

### 취소 – 지우지 않고 상태만 변경
```sql
SELECT * FROM program_application WHERE id = ? FOR UPDATE;
UPDATE program_application
   SET enrollment_status = 'CANCELLED', cancelled_at = NOW(3), cancelled_by = ?, version = version + 1
 WHERE id = ?;
```
- `CHECK ck_pa_cancel`: 취소 상태 ⇔ 취소 시각이 반드시 함께 존재.

### 운영자 신청자 목록 – 4개 테이블 JOIN
```sql
SELECT a.*, p.name, c.name, u.display_name, u.phone
  FROM program_application a
  JOIN program p ON p.id = a.program_id
  JOIN center  c ON c.id = p.center_id
  JOIN `user`  u ON u.id = a.user_id
 WHERE a.program_id = ?
 ORDER BY a.applied_at;
```

## 6. 파일 구성

| 파일 | 역할 |
|---|---|
| `src/routes/enrollments.js` | 수강 신청 API 4개 (신청 트랜잭션, 취소, 내역, 신청자 목록) |
| `src/programs/enrollments.js` | 조회 SQL, 표시 상태·취소 가능 여부 계산, 응답 변환 |
| `src/numbers.js` | 예약번호 발급 (C/F/S – 시설 예약·상담에서도 재사용) |
| `test/enrollments.test.js` | 수강 신청 테스트 12개 |

## 7. 확인 결과

**자동 테스트 – 전체 76개 통과 (수강 신청 12개 추가)**
- 신청 성공: 예약번호 형식(C-오늘-4자리), 신청 완료, 신청 당시 수강료, 첫 수업일, 프로그램 인원·남은 자리 반영
- 예약번호가 같은 날 1씩 증가
- 권한: 비로그인 401, 운영자·관리자 403
- 중복 신청 409, 정원 마감 409
- **동시성: 정원 1명에 5명 동시 신청 → 1명만 성공**
- 상담 후 신청 프로그램 409, 비공개 404, 모집 시작 전 409
- 취소: 기록·번호 유지, 인원 감소, 정원 1명이어도 취소 후 재신청 가능(새 번호), 남의 신청 404, 두 번 취소 409
- 첫 수업 시작 후 "수강 중" → 취소 불가, 운영 종료 후 "수강 종료"
- 내 목록: 내 것만, 진행 중·취소 필터
- 운영자 신청자 목록: 본인 센터만, 이름·전화번호만(이메일 없음), 상태 필터

## 8. 프론트 연결 시 바꿀 곳 (5단계)

| 프론트 | 호출할 API |
|---|---|
| `Services/programApi.js` · `applyProgram` | `POST /programs/{id}/applications` |
| `memberManagementApi.runMemberManagement` (`cancel-enrollment`) | `POST /program-applications/{id}/cancel` |
| 마이페이지 수강 내역 / `memberApi.getMemberDashboard` | `GET /me/program-applications` |
| `programApi.getOperatorApplicants` | `GET /operator/programs/{id}/applications` |

- 마이페이지의 "취소" 버튼은 응답의 `canCancel`로 켜고, 꺼져 있으면 `cancelReason`을 안내 문구로 쓰면 됩니다.

## 9. 남은 것 (2026-11-25 기준으로 상태 갱신)

| 항목 | 상태 |
|---|---|
| 수강·시설·상담을 합친 "나의 예약 현황" (`/me/reservations`) | ✅ 4-5단계에서 완료 |
| 상담 후 수강 확정 | ✅ 4-5단계에서 완료 |
