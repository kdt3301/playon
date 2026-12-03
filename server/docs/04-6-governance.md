# 4-6단계 – 승인 요청·관리자 기능 (공개 승인, 센터 삭제, 회원 제한, 조치 기록)

> **3줄 요약**
> 1. 운영자는 프로그램·시설을 직접 공개할 수 없고, **승인 요청**(`A-0001`)을 보내야 합니다. 관리자가 **승인·반려·보류**하고, 승인하면 같은 트랜잭션에서 실제로 공개·비공개가 바뀝니다. **센터 삭제**도 같은 방식이에요.
> 2. 관리자는 **회원 목록**(이메일은 가림)을 보고 **이용 제한**을 걸 수 있습니다. 제한하면 그 회원은 **즉시 로그아웃**되고 다시 로그인할 수 없습니다. 기존 예약·신청은 그대로 둡니다.
> 3. 관리자의 모든 조치는 `approval_audit`에 남고 **조치 기록 API**로 볼 수 있습니다. 강제 제한을 풀면 **제한 전 공개 상태로 복원**되도록 4-2·4-4 동작을 고쳤습니다.

---

## 1. 무엇을 만들었나

| 누가 | 기능 | API |
|---|---|---|
| 운영자 | 승인 요청 (공개/비공개 전환, 센터 삭제) | `POST /api/v1/approval-requests` |
| 운영자·관리자 | 요청 목록 (운영자는 본인 센터만, 관리자는 전체 + 센터 삭제 경고) | `GET /api/v1/approval-requests?status&kind` |
| 관리자 | 승인 / 반려 / 보류 | `POST /api/v1/admin/approval-requests/{id}/reviews` |
| 관리자 | 직접 공개/비공개 전환 | `PATCH /api/v1/admin/programs/{id}/visibility`, `PATCH /api/v1/admin/facilities/{id}/visibility` |
| 관리자 | 회원 목록 | `GET /api/v1/admin/members?search&role&status` |
| 관리자 | 회원 이용 제한 / 해제 | `PATCH /api/v1/admin/members/{id}/restriction` |
| 관리자 | 조치 기록 | `GET /api/v1/admin/audit-logs?kind&targetId&actorId` |

이미 앞 단계에서 만든 관리자 기능: 센터 등록 심사·운영 중지(4-1), 프로그램 강제 제한(4-2), 시설 강제 제한(4-4).

## 2. 팀에서 정한 규칙 (결정 사항)

| 질문 | 결정 |
|---|---|
| 강제 제한을 풀면 공개 상태는? | **제한 전 상태로 복원.** 원래 비공개였으면 비공개 그대로 남아요. 프론트는 "풀면 무조건 공개"였는데, 그러면 승인 절차를 건너뛸 수 있어서 바꿨어요. 4-2·4-4 코드도 함께 수정했어요. |
| 회원 이용 제한 시 기존 예약·신청 | **그대로 둠.** 새 활동만 막고, 해제하면 원래대로 이용할 수 있어요. 프론트와 같아요. |
| 제한하면 로그아웃? | **즉시 로그아웃.** 그 회원의 세션을 모두 끊어요. |
| 센터 삭제 승인 시 기존 예약 | 기록은 보존해요. 대신 관리자가 승인하기 전에 **남은 예약·진행 중 상담·수강 신청을 경고로** 보여 줘요. 프론트 `getWarnings`와 같은 방식이에요. |

아래는 프론트 `governanceStoreCore.js` 규칙을 그대로 따른 부분이에요.
- 같은 대상에는 대기 중(PENDING·HELD) 요청이 **1건만** 있을 수 있어요.
- 반려·보류는 **사유가 필수**예요.
- 강제 제한 중인 대상은 공개 변경을 요청할 수 없어요.
- 이미 그 상태인 대상(공개를 공개로 바꾸는 등)은 요청할 수 없어요.
- 관리자 **본인 계정은 제한할 수 없어요.**
- 승인하는 순간, 요청 당시와 공개 상태가 달라졌거나 제한이 걸려 있으면 충돌(409)로 처리해요.

## 3. 승인 요청 흐름

```
운영자 요청 ──▶ PENDING ──(관리자 보류, 사유)──▶ HELD
                  │                               │
                  ├──(관리자 승인)──▶ APPROVED  ◀──┤   → 실제 반영 (공개/비공개 전환, 센터 삭제)
                  └──(관리자 반려, 사유)──▶ REJECTED ◀┘   → 반영 없음, 운영자는 다시 요청 가능
```

| 요청 종류 (`kind`) | 승인하면 |
|---|---|
| `program` + `public: true/false` | `program.visibility`를 `PUBLIC`/`PRIVATE`로 변경 |
| `facility` + `public: true/false` | `facility.visibility`를 `PUBLIC`/`PRIVATE`로 변경 |
| `center` | `center.deleted_at = 지금`, `operation_status = SUSPENDED`. 센터·프로그램·시설이 공개 목록과 예약에서 모두 빠지고, 행과 기존 예약 기록은 남아요(소프트 삭제). 같은 센터의 다른 대기 요청은 **자동 반려**되고, 운영자는 그 센터의 **예약자·신청자·상담 정보를 더 이상 볼 수 없어요**. |

## 4. API 상세

### 4-1. 승인 요청 `POST /approval-requests` (운영자)
```json
{ "kind": "program", "id": "(프로그램 ID)", "public": true, "reason": "모집 시작" }
{ "kind": "center",  "id": "(센터 ID)", "reason": "운영 종료" }
```
- 프론트 `requestApproval({kind, id, public, reason})`과 같은 모양이에요(`targetId`라고 써도 돼요).

성공 `201`:
```json
{
  "id": "...", "number": 12, "displayNumber": "A-0012", "kind": "program", "kindLabel": "프로그램",
  "targetId": "...", "targetName": "아침 요가", "centerId": "...", "centerName": "안양 스포츠센터",
  "requesterId": "...", "requesterName": "운영자", "basePublic": false, "desiredPublic": true,
  "reason": "모집 시작", "status": "PENDING", "reviewerId": null, "reviewerName": null,
  "reviewReason": null, "createdAt": "...", "reviewedAt": null
}
```

| 실패 | 상태 | 코드 |
|---|---|---|
| 유형·대상·공개 여부·사유 누락 | 400 | `VALIDATION_FAILED` |
| 본인이 운영하는 승인된 센터가 아님 | 403 | `FORBIDDEN` |
| 강제 제한 중 | 409 | `RESTRICTED` |
| 이미 그 상태 | 409 | `NO_CHANGE` |
| 대기 중 요청이 이미 있음 | 409 | `REQUEST_PENDING` |

### 4-2. 승인·반려·보류 `POST /admin/approval-requests/{id}/reviews` (관리자)
```json
{ "status": "APPROVED" }
{ "status": "REJECTED", "reason": "안내 부족" }
{ "status": "HELD", "reason": "사진 보완 필요" }
```
실패: 이미 처리됨 409 `ALREADY_REVIEWED`, 상태 충돌(요청 뒤 제한·공개 상태 변경·운영자 권한 상실) 409 `STATE_CHANGED`.

### 4-3. 요청 목록 `GET /approval-requests`
관리자가 조회하면 대기 중인 센터 삭제 요청에 `warnings`가 붙어요.
```json
"warnings": ["예약 2026-11-21 10:00 ~ 11:00 (요가룸)", "진행 중 상담 S-20261118-0003", "수강 신청 4명 (아침 요가)"]
```

### 4-4. 회원 목록 `GET /admin/members`
```json
{
  "id": "...", "username": "playon01", "displayName": "홍길동", "maskedEmail": "h***@example.com",
  "role": "USER", "accountStatus": "정상", "accountStatusCode": "ACTIVE",
  "restrictionReason": "", "restrictedAt": null, "joinedAt": "2026-11-18", "lastLoginAt": "..."
}
```
이메일 원문과 전화번호는 응답에 넣지 않아요(프론트 `getAdminMockMembers`와 같아요).

### 4-5. 회원 이용 제한 `PATCH /admin/members/{id}/restriction`
요청: `{ "restricted": true, "reason": "노쇼 반복" }`. 해제할 때는 `restricted: false`예요.
실패: 사유 누락 400, 본인 계정 409 `SELF_ACTION`, 탈퇴 회원·이미 그 상태 409 `CONFLICT`.

### 4-6. 조치 기록 `GET /admin/audit-logs`
```json
{
  "id": "...", "requestId": "(승인 요청 ID 또는 null)", "actorId": "...", "actorName": "관리자",
  "action": "MADE_PUBLIC", "actionLabel": "공개 전환", "kind": "program", "targetId": "...",
  "reason": "모집 시작", "at": "...",
  "previousState": { "visibility": "PRIVATE" }, "nextState": { "visibility": "PUBLIC" }
}
```

| `action` | 이름 | 남기는 곳 |
|---|---|---|
| `APPROVED` / `REJECTED` / `HELD` | 센터 등록 승인·반려·보류 | 4-1 |
| `ROLE_GRANTED` | 운영자 권한 부여 | 4-1 |
| `CENTER_SUSPENDED` / `CENTER_RESUMED` | 센터 운영 중지·재개 | 4-1 |
| `PROGRAM_UPDATED` / `FACILITY_UPDATED` | 프로그램·시설 수정 | 4-2 / 4-4 |
| `FORCE_RESTRICTED` / `RESTRICTION_LIFTED` | 강제 제한·해제 | 4-2 / 4-4 |
| `MADE_PUBLIC` / `MADE_PRIVATE` | 공개·비공개 전환 | 4-6 (승인 또는 관리자 직접) |
| `REQUEST_REJECTED` / `REQUEST_HELD` | 요청 반려·보류 | 4-6 |
| `CENTER_DELETED` | 센터 삭제 | 4-6 |
| `MEMBER_RESTRICTED` / `MEMBER_UNRESTRICTED` | 회원 이용 제한·해제 | 4-6 |

## 5. 사용한 SQL (보고서용)

### 5-1. ⭐ 대기 요청 1건 보장 (생성 열 + UNIQUE)
스키마에 이미 있는 장치예요.
```sql
active_target_id VARCHAR(128) GENERATED ALWAYS AS (IF(status IN ('PENDING','HELD'), target_id, NULL)) STORED,
UNIQUE KEY uq_approval_one_active (kind, active_target_id)
```
- 대기 중일 때만 `active_target_id`에 값이 생겨요. 처리가 끝나면 NULL이 돼요.
- MySQL UNIQUE는 NULL을 여러 개 허용해요. 그래서 **처리된 요청은 몇 건이든 쌓이고, 대기 중 요청만 대상당 1건**이 돼요.
- 서버도 먼저 확인하지만, 두 요청이 동시에 들어와도 DB가 두 번째를 `ER_DUP_ENTRY`로 막아요. 서버는 이걸 409로 바꿔서 돌려줘요.

### 5-2. ⭐ 승인 트랜잭션 (프로그램 공개 예시)
```sql
START TRANSACTION;
SELECT * FROM approval_request WHERE id = ? FOR UPDATE;          -- PENDING/HELD 인지
-- 요청한 운영자가 아직 그 센터를 운영하는지
SELECT c.* FROM center c JOIN center_operator o ON o.center_id = c.id AND o.user_id = ? AND o.membership_status = 'ACTIVE'
 WHERE c.id = ? AND c.approval_status = 'APPROVED' AND c.operation_status = 'ACTIVE' AND c.deleted_at IS NULL;
SELECT * FROM program WHERE id = ? AND deleted_at IS NULL FOR UPDATE;  -- 제한 여부·현재 공개 상태 = 요청 당시(base_public)?
UPDATE program SET visibility = 'PUBLIC', updated_by = ?, version = version + 1 WHERE id = ?;
INSERT INTO approval_audit (id, request_id, actor_id, action, kind, target_id, reason, previous_state, next_state)
VALUES (?, ?, ?, 'MADE_PUBLIC', 'PROGRAM', ?, ?, '{"visibility":"PRIVATE"}', '{"visibility":"PUBLIC"}');
UPDATE approval_request SET status = 'APPROVED', reviewer_id = ?, reviewed_at = NOW(3), review_reason = ? WHERE id = ?;
COMMIT;
```
DB CHECK 제약이 처리 규칙을 한 번 더 지켜 줘요.
- `ck_ar_reviewed`: 처리된 요청에는 처리자와 처리 시각이 반드시 있어요.
- `ck_ar_review_reason`: 반려·보류에는 사유가 반드시 있어요.

### 5-3. 요청 목록: 대상 이름을 한 번에 (다형 참조 + LEFT JOIN)
```sql
SELECT r.*, c.name AS center_name,
       COALESCE(p.name, f.name, c.name) AS target_name,
       q.display_name AS requester_name, v.display_name AS reviewer_name
  FROM approval_request r
  JOIN center c        ON c.id = r.center_id
  LEFT JOIN program p  ON r.kind = 'PROGRAM'  AND p.id = r.target_id
  LEFT JOIN facility f ON r.kind = 'FACILITY' AND f.id = r.target_id
  JOIN `user` q        ON q.id = r.requester_id
  LEFT JOIN `user` v   ON v.id = r.reviewer_id
 ORDER BY r.request_number DESC;
```
`target_id`는 종류에 따라 프로그램·시설·센터를 가리키는 **다형 참조**라서 FK를 걸 수 없어요. 그래서 `kind` 조건을 붙인 LEFT JOIN으로 이름을 가져와요. 존재 여부는 요청을 만들 때 서버 트랜잭션에서 확인해요.

### 5-4. 센터 삭제 전 경고
```sql
SELECT r.reservation_date, r.start_time, r.end_time, f.name
  FROM facility_reservation r JOIN facility f ON f.id = r.facility_id
 WHERE f.center_id = ? AND r.reservation_date >= ? AND r.reservation_status IN ('CONFIRMED', 'PENDING');

SELECT display_number FROM consultation WHERE center_id = ? AND status IN ('RECEIVED', 'IN_PROGRESS', 'COMPLETED');

SELECT p.name, COUNT(*) AS n
  FROM program_application a JOIN program p ON p.id = a.program_id
 WHERE p.center_id = ? AND a.enrollment_status = 'APPLIED' AND p.end_date >= ?
 GROUP BY p.id, p.name;
```

### 5-5. 회원 이용 제한 + 즉시 로그아웃
```sql
UPDATE `user` SET account_status = 'RESTRICTED', restricted_reason = ?, restricted_at = NOW(3), restricted_by = ?, version = version + 1
 WHERE id = ?;
UPDATE auth_session SET revoked_at = NOW(3) WHERE user_id = ? AND revoked_at IS NULL;   -- 살아 있는 세션 모두 끊기
```
`ck_user_restricted CHECK (account_status <> 'RESTRICTED' OR restricted_at IS NOT NULL)`: 제한 상태라면 제한 시각이 반드시 있어요.

## 6. 파일 구성

| 파일 | 역할 |
|---|---|
| `src/routes/governance.js` | 승인 요청·심사, 관리자 직접 공개 전환, 회원 관리, 조치 기록 |
| `src/routes/programs.js`, `src/routes/facilities.js` | 강제 제한 해제 시 공개 상태를 바꾸지 않도록 수정 (제한 전 상태 복원) |
| `test/governance.test.js` | 통합 테스트 9개 |

## 7. 테스트 결과

로컬 MySQL 8.4에서 `npm test`를 돌린 결과 **109개 모두 통과**했어요. 승인·관리자 테스트 9개가 새로 추가됐어요.

| 테스트 | 확인 내용 |
|---|---|
| 공개 요청 → 승인 | A-번호, 중복 요청 409, 승인 전 404 → 승인 후 공개, 감사 로그에 요청 ID, 다시 처리 409 |
| 보류 → 반려 | 보류 사유 필수, 보류 중 새 요청 409, 반려 후 비공개 유지, 반려 뒤 재요청 가능 |
| 권한 | 남의 센터·일반 회원 403, 운영자 목록은 본인 센터만 |
| 충돌 | 요청 뒤 강제 제한 → 승인 409 `STATE_CHANGED`, 제한 중 새 요청 409 |
| ⭐ 제한 해제 복원 | 비공개 프로그램을 제한했다 풀어도 비공개 (공개 목록 404) |
| 관리자 직접 전환 | 사유 필수, 운영자 403, 같은 상태 409 |
| ⭐ 센터 삭제 | 관리자에게만 예약 경고, 승인 후 센터·프로그램·시설 404, 회원 예약 기록 보존, 조치 기록 `CENTER_DELETED` |
| 회원 제한 | 이메일 가림, 사유 필수, 제한 즉시 세션 끊김·로그인 403, 해제 후 로그인, 조치 기록 2건 |
| 본인 제한 | 409 `SELF_ACTION` |

## 8. RDS

이번 단계는 **스키마 변경이 없어서 RDS에 따로 적용할 게 없어요.**

## 9. 프론트 연결 (5단계에서)

| 프론트 함수 (`Services/governanceApi.js` 등) | 연결할 API |
|---|---|
| `requestApproval({kind, id, public, reason})` | `POST /approval-requests` (본문 그대로) |
| `getApprovalRequests()` | `GET /approval-requests` |
| `reviewApproval({id, status, reason})` | `POST /admin/approval-requests/{id}/reviews` |
| `moderateContent({kind, id, restricted, reason})` | `PATCH /admin/programs/{id}/restriction` 또는 `/admin/facilities/{id}/restriction` |
| `moderateCenter({id, suspended, reason})` | `PATCH /admin/centers/{id}/operation` (4-1) |
| `moderateMember({id, restricted, reason})` | `PATCH /admin/members/{id}/restriction` |
| `adminApi.getAdminMockMembers()` | `GET /admin/members` |
| `facilityApi.activateFacility / deactivateFacility` (관리자) | `PATCH /admin/facilities/{id}/visibility` |
| 관리자 작업 이력 화면 | `GET /admin/audit-logs` |

- 프론트 강제 제한 해제 버튼 이름이 "제한 해제·공개"인데, 서버는 **원래 상태로 복원**해요. 버튼 이름을 "제한 해제"로 바꾸면 화면 동작과 이름이 맞아요. 프론트 담당자와 상의가 필요해요.
