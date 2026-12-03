# 4-5단계 – 상담 (신청·처리·수강 확정) + 나의 예약 현황

> **3줄 요약**
> 1. "상담 후 수강신청" 프로그램은 회원이 먼저 **상담을 신청**합니다(`S-20261118-0001`). 운영자는 **상담 접수 → 진행 중 → 완료**로 처리하면서 메모를 남깁니다.
> 2. 상담이 완료되면 **회원 본인이 "수강 확정"** 을 누릅니다. 이때 **즉시 수강 신청과 똑같은 코드**(정원·모집 기간 검사 포함)로 수강 신청이 만들어집니다. 운영자가 대신 확정할 수는 없습니다.
> 3. 상태가 바뀐 기록을 남기려고 **`consultation_history` 테이블을 추가**했습니다(RDS 적용 완료, 테이블 24개). 수강·대관·상담을 합친 **나의 예약 현황** API도 만들었습니다.

---

## 1. 무엇을 만들었나

| 누가 | 기능 | API |
|---|---|---|
| 일반 회원 | 상담 신청 | `POST /api/v1/programs/{id}/consultations` |
| 일반 회원 | 내 상담 | `GET /api/v1/me/consultations?status=active\|closed` |
| 일반 회원 | 상담 취소 | `POST /api/v1/consultations/{id}/cancel` |
| 일반 회원 | 수강 확정 | `POST /api/v1/consultations/{id}/confirm` |
| 일반 회원 | **나의 예약 현황** (수강 + 대관 + 상담) | `GET /api/v1/me/reservations` |
| 일반 회원 | 예약 하나 (ID 또는 예약번호) | `GET /api/v1/me/reservations/{id 또는 C-/F-/S- 번호}` |
| 운영자 | 내 센터 상담 (메모·기록 포함) | `GET /api/v1/operator/consultations?status&programId&centerId` |
| 운영자 | 상태 변경·메모 | `PATCH /api/v1/operator/consultations/{id}` |

## 2. 상담 상태 흐름

```
           (운영자)            (운영자)              (회원 본인)
상담 접수 ─────────▶ 상담 진행 중 ─────────▶ 상담 완료 ─────────▶ 수강 확정
    │                    │                      │
    └────────────────────┴──────────────────────┴──▶ 상담 취소 (회원 또는 운영자)
```

| DB 값 | 화면 이름 | 회원 취소 | 회원 수강 확정 | 운영자가 바꿀 수 있는 상태 |
|---|---|---|---|---|
| `RECEIVED` | 상담 접수 | ✅ | ❌ | 진행 중, 완료, 취소 |
| `IN_PROGRESS` | 상담 진행 중 | ✅ | ❌ | 완료, 취소 |
| `COMPLETED` | 상담 완료 | ✅ | ✅ | 취소 |
| `CONFIRMED` | 수강 확정 | ❌ | ❌ | (끝) |
| `CANCELLED` | 상담 취소 | ❌ | ❌ | (끝) |

- 프론트 `consultationStoreCore.updateConsultation`의 `allowed` 표와 같습니다. 뒤로 되돌리기(예: 완료 → 접수)는 안 됩니다.
- 회원 응답의 `canCancel`, `canConfirm`으로 버튼을 켜고 끄면 됩니다.

## 3. 팀에서 정한 규칙 (결정 사항)

| 질문 | 결정 |
|---|---|
| 상태 변경 기록 | **`consultation_history` 테이블 추가**. 프론트 운영자 화면의 처리 기록(history)과 같음 |
| 수강 확정 조건 | **즉시 수강 신청과 완전히 같음**. 모집 기간 안이고 자리가 남아야 확정됨. 상담했다고 자리를 따로 맡아 두지 않음 |
| 누가 상담 신청 | 일반 회원(USER)만 |
| 같은 프로그램 중복 | 진행 중 상담(접수·진행 중·완료)은 **1건만**. 이미 수강 신청했으면 상담 신청 불가 |
| 운영자 메모 | 운영자만 봄. **회원 응답에서는 빠짐** (프론트 `memberView`와 같음) |
| 처리 기록(history) | 운영자 응답에만 포함 (프론트와 같음) |
| 확정된 수강 신청 | `program_application.source = 'CONSULTATION'`으로 저장 → 나중에 "상담을 거쳐 들어온 신청"을 구분할 수 있음 |
| 확정 후 취소 | 상담은 끝난 상태로 남고, 수강 취소는 4-3의 수강 신청 취소(첫 수업 전까지)로 처리 |

## 4. API 상세

### 4-1. 상담 신청 `POST /programs/{id}/consultations`
요청 (프론트 상담 모달의 값 그대로):
```json
{
  "contact": "010-2222-3333",
  "consultationMethod": "전화 상담",
  "preferredContactTime": "평일 저녁",
  "message": "초보입니다",
  "consent": true
}
```
- `consultationMethod`는 `"전화 상담"`/`"방문 상담"` 또는 `PHONE`/`VISIT` 둘 다 받습니다.
- `consent: true`가 아니면 400 (개인정보 수집·이용 동의). 동의 시각과 문구 버전을 함께 저장합니다.

성공 `201` (회원용, 메모·기록 없음):
```json
{
  "id": "...", "programId": "...", "programName": "1:1 필라테스", "centerId": "...", "centerName": "상담센터",
  "memberId": "...", "displayNumber": "S-20261118-0001",
  "contact": "010-2222-3333", "consultationMethod": "전화 상담", "method": "PHONE",
  "preferredContactTime": "평일 저녁", "message": "초보입니다",
  "status": "상담 접수", "statusCode": "RECEIVED",
  "consentedAt": "...", "createdAt": "...", "updatedAt": "...", "cancelledAt": null,
  "confirmedApplicationId": null, "canCancel": true, "canConfirm": false,
  "kind": "상담", "date": "2026-11-18", "time": "평일 저녁", "version": 1
}
```

| 실패 | 상태 | 코드 |
|---|---|---|
| 연락처 형식·상담 방식·동의 누락 | 400 | `VALIDATION_FAILED` |
| 비공개·없는 프로그램 | 404 | `NOT_FOUND` |
| 즉시 수강신청 프로그램 | 409 | `DIRECT_APPLICATION` |
| 모집 기간 밖 / 정원 마감 | 409 | `OUTSIDE_WINDOW` / `CAPACITY_EXCEEDED` |
| 이미 수강 신청함 | 409 | `ALREADY_APPLIED` |
| 진행 중 상담이 이미 있음 | 409 | `CONSULTATION_IN_PROGRESS` |

### 4-2. 운영자 처리 `PATCH /operator/consultations/{id}`
요청: `{ "status": "상담 진행 중", "memo": "내일 통화 예정", "version": 1 }` (`status`·`memo` 중 하나만 보내도 됨, 한글 이름·코드 둘 다 가능)
응답 (운영자용): 회원용 필드에 `memberName`, `memo`, `history`가 더해집니다.
```json
"history": [
  { "status": "상담 접수", "statusCode": "RECEIVED", "at": "2026-11-18T01:00:00.000Z" },
  { "status": "상담 진행 중", "statusCode": "IN_PROGRESS", "at": "2026-11-18T05:00:00.000Z" }
]
```
실패: 남의 센터 403, 허용되지 않은 변경(수강 확정·되돌리기) 409 `INVALID_TRANSITION`, 이미 끝난 상담 409 `CONSULTATION_CLOSED`.

### 4-3. 수강 확정 `POST /consultations/{id}/confirm` (회원)
성공 `201`:
```json
{
  "enrollment":   { "displayNumber": "C-20261118-0007", "status": "신청 완료", "kind": "수강", "...": "4-3 수강 신청 응답과 같음" },
  "consultation": { "status": "수강 확정", "confirmedApplicationId": "(enrollment.id)", "...": "" }
}
```
실패: 남의 상담 404, 상담 완료 전·이미 확정 409 `CANNOT_CONFIRM`, 정원 마감 409 `CAPACITY_EXCEEDED`, 모집 기간 밖 409 `OUTSIDE_WINDOW`.
실패하면 트랜잭션 전체가 되돌려져서 상담은 **"상담 완료" 그대로** 남습니다. 자리가 나면 다시 시도할 수 있어요.

### 4-4. 나의 예약 현황 `GET /me/reservations`
수강(4-3)·대관(4-4)·상담(4-5)을 한 목록으로 합칩니다. 정렬은 최근에 바뀐 것부터입니다. 프론트 `programStore.getMyReservations`와 같은 모양이에요.

| 공통 필드 | 수강 | 대관 | 상담 |
|---|---|---|---|
| `kind` | `수강` | `대관` | `상담` |
| `name` | 프로그램명 | 시설명 | 프로그램명 |
| `date` | 첫 수업일 | 예약 날짜 | 상담 신청일 |
| `time` | 수업 시간 | 이용 시간 | 희망 시간대 (없으면 `시간대 미지정`) |
| `displayNumber` | `C-…` | `F-…` | `S-…` |

각 항목에는 종류별 원래 필드(`canCancel`, `estimatedFee` 등)도 그대로 들어 있습니다.
`GET /me/reservations/{key}`는 ID 또는 예약번호로 하나를 찾습니다. 프론트 `getMyReservation({id})`과 같아요. 남의 예약이면 404입니다.

## 5. 사용한 SQL (보고서용)

### 5-1. 추가한 테이블
```sql
-- 상담 상태 변경 기록 (접수 → 진행 중 → 완료 → 수강 확정 / 취소). 추가만 하고 수정·삭제하지 않음
CREATE TABLE consultation_history (
  id              VARCHAR(128) NOT NULL,
  consultation_id VARCHAR(128) NOT NULL,
  status          ENUM('RECEIVED','IN_PROGRESS','COMPLETED','CONFIRMED','CANCELLED') NOT NULL COMMENT '바뀐 뒤 상태',
  changed_by      VARCHAR(128) NOT NULL COMMENT '바꾼 사람 (회원 또는 운영자)',
  changed_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_ch_consultation_time (consultation_id, changed_at),
  CONSTRAINT fk_ch_consultation FOREIGN KEY (consultation_id) REFERENCES consultation(id),
  CONSTRAINT fk_ch_changed_by FOREIGN KEY (changed_by) REFERENCES `user`(id)
);
```
ERD에서는 `consultation 1 : N consultation_history`, `user 1 : N consultation_history` 관계가 추가됩니다.

### 5-2. ⭐ 수강 확정 트랜잭션 (상담 → 수강 신청)
```sql
START TRANSACTION;

-- ① 잠금 순서: 프로그램 → 상담 (즉시 수강 신청도 프로그램을 먼저 잠그므로 교착 상태가 생기지 않음)
SELECT id FROM program WHERE id = ? FOR UPDATE;
SELECT * FROM consultation WHERE id = ? FOR UPDATE;     -- status = 'COMPLETED' 인지 확인

-- ② 즉시 수강 신청과 같은 검사 (4-3의 createEnrollment 함수 그대로)
--    모집 상태·정원: SELECT … COUNT(APPLIED) … / 중복 신청 확인 / 예약번호 C- 발급
INSERT INTO program_application (id, user_id, program_id, display_number, source, applied_at, fee_snapshot, …)
VALUES (?, ?, ?, ?, 'CONSULTATION', ?, ?, …);

-- ③ 상담을 수강 확정으로 + 기록
UPDATE consultation SET status = 'CONFIRMED', confirmed_application_id = ?, version = version + 1 WHERE id = ?;
INSERT INTO consultation_history (id, consultation_id, status, changed_by) VALUES (?, ?, 'CONFIRMED', ?);

COMMIT;   -- ②에서 정원 초과 등으로 실패하면 ROLLBACK → 상담은 COMPLETED 그대로
```
DB 제약 두 개가 이 흐름을 지켜 줍니다.
- `ck_consultation_confirmed CHECK ((status = 'CONFIRMED') = (confirmed_application_id IS NOT NULL))`: 수강 확정인데 연결된 신청이 없거나, 그 반대인 상태가 생길 수 없습니다.
- `uq_consultation_confirmed_application UNIQUE (confirmed_application_id)`: 수강 신청 하나가 두 상담에 연결될 수 없습니다.

### 5-3. 운영자 상담 목록 + 처리 기록
```sql
SELECT s.*, p.name AS program_name, c.name AS center_name, u.display_name AS member_name
  FROM consultation s
  JOIN program p ON p.id = s.program_id
  JOIN center  c ON c.id = s.center_id
  JOIN `user`  u ON u.id = s.user_id
 WHERE EXISTS (SELECT 1 FROM center_operator o
                WHERE o.center_id = s.center_id AND o.user_id = ? AND o.membership_status = 'ACTIVE')
 ORDER BY s.created_at DESC;

SELECT consultation_id, status, changed_at
  FROM consultation_history
 WHERE consultation_id IN (?)          -- 위 목록의 상담 ID들을 한 번에
 ORDER BY changed_at;
```
상담마다 기록을 따로 조회하지 않고 `IN (…)`으로 한 번에 가져옵니다. 상담이 N개여도 쿼리는 2번이에요(N+1 문제 방지).

### 5-4. 나의 예약 현황 (세 테이블을 각각 조회해서 합침)
```sql
SELECT … FROM program_application a JOIN program p … WHERE a.user_id = ?;   -- 수강
SELECT … FROM facility_reservation r JOIN facility f … WHERE r.user_id = ?;  -- 대관
SELECT … FROM consultation s JOIN program p …          WHERE s.user_id = ?;  -- 상담
```
세 테이블은 컬럼 구성이 달라서 `UNION` 대신 각각 조회해 서버에서 같은 모양으로 합칩니다. 세 쿼리는 동시에(`Promise.all`) 실행합니다.

## 6. 파일 구성

| 파일 | 역할 |
|---|---|
| `db/schema.sql` | `consultation_history` 테이블 추가 (원본 `playon_schema_v2.sql`도 같은 내용으로 갱신) |
| `src/consultations/rules.js` | 입력 검사, 상태 이름(한글 ↔ 코드), 운영자 상태 변경 허용 표, 회원 버튼 상태 |
| `src/consultations/dto.js` | 조회 SQL, 회원용/운영자용 응답 (메모·기록은 운영자만) |
| `src/routes/consultations.js` | 상담 API + 나의 예약 현황 |
| `src/routes/enrollments.js` | 수강 신청 저장을 `createEnrollment()` 함수로 분리 → 즉시 신청·상담 확정이 함께 사용 |
| `test/consultations.test.js` | 통합 테스트 7개 |

## 7. 테스트 결과

로컬 MySQL 8.4에서 `npm test`를 돌린 결과 **100개 모두 통과**했어요. 상담 테스트 7개가 새로 추가됐고, 기존 수강 신청 테스트 12개도 함수 분리 후 그대로 통과해요.

| 테스트 | 확인 내용 |
|---|---|
| 신청 | S-번호, 상담 접수, 회원 응답에 메모·기록 없음 |
| 입력 검사 | 연락처·상담 방식·동의 400, 즉시 신청 프로그램 409, 진행 중 상담 중복 409, 운영자 403 |
| 운영자 처리 | 상태 변경 + 메모, 기록 2건, 운영자 수강 확정·되돌리기 409, 다른 운영자 403·목록 0건 |
| ⭐ 수강 확정 | 완료 전 409, 남의 상담 404, 확정 → C-번호·`source=CONSULTATION`·신청 인원 1, 두 번 확정 409, 기록 3건 |
| ⭐ 정원 마감 시 확정 | 409 `CAPACITY_EXCEEDED`, 상담은 `COMPLETED` 그대로 (롤백 확인) |
| 취소 | 회원 취소·두 번 409·새 상담 가능, 운영자 취소 후 확정 불가 |
| 나의 예약 현황 | 수강·대관·상담 3건이 한 목록에, 예약번호·ID로 조회, 남의 예약 404 |

## 8. RDS

이번 단계는 **스키마가 바뀌었습니다.** `consultation_history` 테이블을 RDS `playon`에 추가해서 테이블이 **23개 → 24개**가 됐어요. 2026-11-18에 적용을 끝냈어요.
로컬 개발 DB(도커 `playon`)에도 같은 테이블을 추가했어요. 처음부터 다시 만들 때(`npm run db:reset`)는 `schema.sql`에 이미 들어 있어서 자동으로 생겨요.

## 9. 프론트 연결 (5단계에서)

| 프론트 함수 | 연결할 API |
|---|---|
| `consultationApi.requestConsultation({programId, values})` | `POST /programs/{programId}/consultations` (values 그대로) |
| `getMyConsultations` | `GET /me/consultations` |
| `cancelConsultation(id)` | `POST /consultations/{id}/cancel` |
| `confirmConsultation(id)` | `POST /consultations/{id}/confirm` → 응답의 `enrollment` 사용 |
| `getOperatorConsultations` | `GET /operator/consultations` |
| `updateConsultation({id, status, memo})` | `PATCH /operator/consultations/{id}` |
| `reservationApi.getMyReservations` / `getMyReservation({id})` | `GET /me/reservations` / `GET /me/reservations/{id}` |

- 상태·상담 방식은 응답에 **한글 이름**(`status`, `consultationMethod`)이 그대로 있어서 화면 코드는 거의 그대로 쓸 수 있어요.
- 시설 예약의 `kind`도 프론트에 맞춰 `"대관"`으로 바꿨어요(4-4 문서 반영).
