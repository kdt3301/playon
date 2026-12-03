# 4-1단계 – 센터 (목록·검색·등록 신청·관리자 심사)

> **3줄 요약**
> 1. 누구나 **센터 목록·검색·상세**를 볼 수 있고, 위치를 주면 **10km 안의 센터를 가까운 순**으로 보여 줍니다 (DB에서 거리 계산).
> 2. 회원이 **센터 등록 신청**을 하면 관리자가 **승인·반려·보류**하고, 승인되면 센터가 만들어지고 신청자는 **센터 운영자로 승격**됩니다.
> 3. 발표·테스트용 **샘플 센터 8개와 샘플 운영자 1명**을 로컬 DB와 RDS에 넣었습니다.

---

## 1. 무엇을 만들었나

| 누가 | 기능 | API |
|---|---|---|
| 누구나 | 센터 목록·검색 | `GET /api/v1/centers` |
| 누구나 | 센터 상세 | `GET /api/v1/centers/{id}` |
| 회원·운영자 | 센터 등록 신청 | `POST /api/v1/center-applications` |
| 회원·운영자 | 내 신청 목록 | `GET /api/v1/me/center-applications` |
| 관리자 | 신청 목록 | `GET /api/v1/admin/center-applications?status=` |
| 관리자 | 승인·반려·보류 | `POST /api/v1/admin/center-applications/{id}/reviews` |
| 관리자 | 전체 센터 (운영 중지 포함) | `GET /api/v1/admin/centers` |
| 관리자 | 운영 중지·재개 | `PATCH /api/v1/admin/centers/{id}/operation` |

## 2. 센터 상태 이해하기

센터에는 **세 가지 상태**가 따로 있습니다. 섞이지 않게 나눈 이유는 "누가, 무엇 때문에 바꾸는지"가 다르기 때문입니다.

| 상태 | 값 | 누가 바꾸나 | 의미 |
|---|---|---|---|
| 승인 상태 (`approval_status`) | APPROVED 등 | 관리자 심사 | 센터 행은 승인 시 만들어지므로 보통 APPROVED |
| 운영 조치 (`operation_status`) | ACTIVE / **SUSPENDED** | 관리자 | 운영 중지되면 **공개 목록·상세에서 숨김** |
| 영업 상태 (`business_status`) | OPEN / TEMPORARILY_CLOSED / PREPARING | (센터 정보 수정, 추후) | 화면 표시: 운영 중 / 임시 휴관 / 운영 준비 중. 목록에는 보임 |

**공개 목록에 보이는 조건** = 승인됨 + 운영 중지 아님 + 삭제 안 됨

센터 신청의 상태는 `PENDING(승인 대기) → HELD(보류) → APPROVED(승인) / REJECTED(반려)` 입니다.
승인된 센터가 나중에 운영 중지되면 신청자의 "내 신청 목록"에는 `SUSPENDED`로 보입니다. (프론트 상태 표와 같음)

## 3. 팀에서 정한 규칙 (결정 사항)

| 질문 | 결정 |
|---|---|
| 샘플 센터 | 프론트의 가상 센터 **8개를 그대로** DB에 넣음 (+ 샘플 운영자 1명 → 안양 센터) |
| 승인되면 신청자는? | **센터 운영자(CENTER_OPERATOR)로 승격** + 센터 운영자 연결. 이후 회원용 신청·예약은 못 함(권한표 기준) |
| 이미 운영자인 사람이 추가 센터 신청 | 가능. 승인되면 역할은 그대로, 센터만 추가 연결 |
| 대표 이미지 | **없어도 신청 가능** (서버는 선택, 화면은 필수). 4-8단계에서 `imageId`·`staticMapImageId` 연결 완료 ([04-8-images.md](04-8-images.md)) |
| 센터 정보 수정 API | **나중에** (프론트 수정 화면이 없음) |
| 샘플 센터 ID | 프론트와 같은 `mock-anyang` 등 (정적 지도 이미지가 ID로 연결되어 있음) |
| 거리 검색 로그인 여부 | 서버는 로그인 없이 계산 (로그인한 사람만 위치를 쓰게 하는 건 프론트 화면에서 처리) |

## 4. API 상세

### 4-1. 센터 목록·검색 `GET /centers`

| 쿼리 | 설명 | 예 |
|---|---|---|
| `search` | 띄어쓰기로 나눈 **모든 단어**가 "이름 + 지역"에 포함 | `안양 요가` → 범계 요가스튜디오 |
| `sport` | 운동 종목 | `수영` |
| `latitude`, `longitude` | 현재 위치. 주면 **거리 검색** (좌표 없는 센터 제외, 가까운 순) | `37.40175`, `126.922667` |
| `radiusKm` | 반경 (기본 10, 최대 50) | `10` |
| `page`, `size` | 페이지 (기본 1, 20) | |

응답:
```json
{
  "items": [{
    "id": "mock-anyang", "name": "안양 스포츠센터", "region": "경기도 안양시 만안구",
    "address": "경기도 안양시 만안구 만안로 244", "detailAddress": null,
    "latitude": 37.40175, "longitude": 126.922667, "sports": ["수영", "헬스"],
    "description": "...", "facilities": null,
    "operatingHours": "운영 시간 확인 예정", "weekdayHours": null, "weekendHours": null, "holidays": null,
    "approvalStatus": "APPROVED", "businessStatus": "OPEN", "status": "운영 중",
    "imageId": null, "imageUrl": null, "staticMapImageId": null,
    "distanceKm": 0
  }],
  "total": 6, "page": 1, "size": 20
}
```
- `distanceKm`은 위치를 줬을 때만 들어갑니다.
- `status`는 프론트 센터 카드에 바로 쓰는 한글 문구입니다.

### 4-2. 센터 상세 `GET /centers/{id}`
목록의 항목 하나와 같은 형식. 공개 조건에 맞지 않으면(운영 중지 등) `404`.

### 4-3. 센터 등록 신청 `POST /center-applications` (회원·운영자)
```json
{
  "name": "센터명", "representative": "담당자", "contact": "010-1234-5678",
  "address": "경기도 안양시 만안구 만안로 244", "detailAddress": "2층",
  "description": "소개", "facilities": "주요 시설", "sports": ["헬스", "수영"],
  "operatingHours": "평일 09:00 ~ 21:00 / 주말 10:00 ~ 18:00",
  "weekdayHours": "09:00 ~ 21:00", "weekendHours": "주말 휴무", "holidays": "설·추석",
  "latitude": 37.40175, "longitude": 126.922667
}
```
- 검사 규칙은 프론트 `Utils/centerApplications.js`, `operatingHours.js`와 같습니다.
  - 필수: 센터명, 담당자, 연락처, 주소, 소개, 운영시간, 주요 시설, 종목
  - 종목: 헬스·수영·요가·필라테스·배드민턴·테니스·축구·탁구·클라이밍 중 1개 이상
  - 운영시간: `09:00 ~ 21:00`, `평일 ... / 주말 ...`, `22:00 ~ 익일 02:00` 형식
- `latitude`·`longitude`는 프론트가 카카오 주소 검색으로 **확인했을 때만** 둘 다 보냅니다. 하나라도 빠지면 둘 다 null(임의 좌표 금지).
- `region`(지역)은 주소 앞 3단어로 서버가 만듭니다.
- 같은 회원이 같은 이름·주소로 반려되지 않은 신청이 있으면 `409`.
- 성공: `201` + 신청 정보 (`approvalStatus: "PENDING"`)

### 4-4. 관리자 심사 `POST /admin/center-applications/{id}/reviews`
```json
{ "status": "APPROVED", "version": 1 }
{ "status": "REJECTED", "reason": "사업자 확인 불가" }
{ "status": "HELD", "reason": "주소 확인 중" }
```
- 반려·보류는 **사유 필수**. 반려 사유는 신청자의 "내 신청 목록"에 `rejectionReason`으로 보입니다.
- `PENDING`·`HELD`인 신청만 처리 가능 (이미 처리된 신청은 `409`).
- `version`을 보내면, 그 사이 다른 관리자가 바꿨을 때 `409 STALE_VERSION`.

### 4-5. 운영 중지·재개 `PATCH /admin/centers/{id}/operation`
```json
{ "suspended": true, "reason": "민원 확인" }
{ "suspended": false, "reason": "확인 완료" }
```
- 사유 필수, 같은 상태로 바꾸려 하면 `409`.
- 중지하면 공개 목록·상세에서 사라지지만 **센터의 프로그램·시설·예약 데이터는 지우지 않습니다.**

## 5. 사용한 SQL (보고서용)

### 공개 센터 목록 + 종목 묶기 (서브쿼리 + GROUP_CONCAT)
```sql
SELECT c.*,
       (SELECT GROUP_CONCAT(cs.sport ORDER BY cs.sport SEPARATOR ',')
          FROM center_sport cs WHERE cs.center_id = c.id) AS sports
  FROM center c
 WHERE c.approval_status = 'APPROVED'
   AND c.operation_status = 'ACTIVE'
   AND c.deleted_at IS NULL
   AND CONCAT(c.name, ' ', IFNULL(c.region, '')) LIKE '%안양%'      -- 검색어마다 한 줄씩
   AND EXISTS (SELECT 1 FROM center_sport cs WHERE cs.center_id = c.id AND cs.sport = '수영')
 ORDER BY c.name
 LIMIT 20 OFFSET 0;
```

### 내 위치에서 10km 안, 가까운 순 (공간 함수 ST_Distance_Sphere)
```sql
SELECT c.*,
       ST_Distance_Sphere(POINT(c.longitude, c.latitude), POINT(126.922667, 37.40175)) / 1000 AS distance_km
  FROM center c
 WHERE c.approval_status = 'APPROVED' AND c.operation_status = 'ACTIVE' AND c.deleted_at IS NULL
   AND c.latitude IS NOT NULL AND c.longitude IS NOT NULL
   AND ST_Distance_Sphere(POINT(c.longitude, c.latitude), POINT(126.922667, 37.40175)) <= 10000   -- 미터
 ORDER BY distance_km;
```
- `ST_Distance_Sphere`는 지구를 구로 보고 두 지점의 **직선거리(m)** 를 계산하는 MySQL 함수입니다. `POINT(경도, 위도)` 순서에 주의.
- 프론트가 브라우저에서 하던 Haversine 계산을 DB가 대신해, 필요한 센터만 가져옵니다.
- 결과 예 (안양역 기준): 안양 0km → 범계 2.81km → 광명 3.7km → 평촌 3.73km → 산본 4.94km → 의왕 9.25km (수원·안산은 10km 밖)

### 승인 – 6가지 작업을 하나의 트랜잭션으로 (+ 행 잠금)
```sql
START TRANSACTION;
SELECT * FROM center_application WHERE id = ? FOR UPDATE;   -- 두 관리자가 동시에 승인해도 한 명만 처리

INSERT INTO center (id, name, region, address, ..., operating_hours, ...)
SELECT ?, proposed_name, proposed_region, proposed_address, ..., proposed_operating_hours, ...
  FROM center_application WHERE id = ?;                        -- 신청 내용을 그대로 복사 (INSERT ... SELECT)
INSERT INTO center_sport (center_id, sport) VALUES (?, '헬스'), ...;
INSERT INTO center_operator (id, user_id, center_id, granted_by) VALUES (?, 신청자, 센터, 관리자);
UPDATE `user` SET role = 'CENTER_OPERATOR' WHERE id = 신청자 AND role = 'USER';   -- 승격
UPDATE center_application SET approval_status = 'APPROVED', reviewed_by = ?, reviewed_at = NOW(3),
       approved_center_id = ?, version = version + 1 WHERE id = ?;
INSERT INTO approval_audit (..., action, kind, ...) VALUES (..., 'APPROVED', 'CENTER_APPLICATION', ...);
COMMIT;   -- 하나라도 실패하면 ROLLBACK: "센터는 생겼는데 운영자 연결이 없는" 상태가 생기지 않음
```

### 신청자의 신청 목록 + 승인된 센터의 현재 상태 (LEFT JOIN)
```sql
SELECT a.*, c.operation_status AS center_operation_status, c.deleted_at AS center_deleted_at
  FROM center_application a
  LEFT JOIN center c ON c.id = a.approved_center_id      -- 승인 전 신청은 센터가 없으므로 LEFT JOIN
 WHERE a.owner_id = ?
 ORDER BY a.submitted_at DESC;
```

### 감사 로그 (approval_audit)
모든 관리자 조치(승인·반려·보류, 역할 승격, 운영 중지·재개)는 **이전 상태와 다음 상태를 JSON으로** 남깁니다.
```sql
INSERT INTO approval_audit (id, actor_id, action, kind, target_id, reason, previous_state, next_state)
VALUES (?, 관리자, 'CENTER_SUSPENDED', 'CENTER', 센터, '민원 확인', '{"operationStatus":"ACTIVE"}', '{"operationStatus":"SUSPENDED"}');
```

## 6. 샘플 데이터 (`server/db/seed.sql`)

| ID | 센터 | 종목 | 영업 상태 |
|---|---|---|---|
| mock-anyang | 안양 스포츠센터 | 헬스, 수영 | 운영 중 |
| mock-pyeongchon | 평촌 피트니스 클럽 | 헬스, PT | 운영 중 |
| mock-beomgye | 범계 요가스튜디오 | 요가, 필라테스 | 운영 중 |
| mock-sanbon | 산본 배드민턴센터 | 배드민턴, 탁구 | **임시 휴관** |
| mock-uiwang | 의왕 스포츠파크 | 테니스, 축구 | 운영 중 |
| mock-gwangmyeong | 광명 멀티짐 | 헬스, 클라이밍 | 운영 중 |
| mock-suwon | 수원 종합스포츠센터 | 수영, 배드민턴, 헬스 | 운영 중 |
| mock-ansan | 안산 피트니스센터 | 헬스, 요가 | **운영 준비 중** |

- 센터 이름·설명은 **가상**, 주소·좌표는 실제 역 기준점입니다 (프론트 `Data/MockCenters.js`와 동일).
- 데모 운영자: `user1@gmail.com` → 안양 스포츠센터 운영자 (2026-11-25 바뀜). 비밀번호는 저장소 루트의 `REVIEW_ACCOUNTS.md` 참고 (Git 제외).
- 로컬: `npm run db:reset` 하면 schema → seed가 자동 적용됩니다.
- RDS: 적용 완료 (센터 8개, 운영자 1명).

> 💡 **SQL 파일 맨 위의 `SET NAMES utf8mb4;`**
> SQL 파일을 실행하는 도구가 문자셋을 지정하지 않으면 한글이 깨져 저장됩니다(실제로 로컬 Docker 초기화 때 발생).
> 그래서 `schema.sql`과 `seed.sql` 맨 위에 접속 문자셋을 지정해 두었습니다.

## 7. 파일 구성

| 파일 | 역할 |
|---|---|
| `src/routes/centers.js` | 센터 API 8개 (공개·회원·관리자) |
| `src/centers/validation.js` | 신청 입력 검사, 운영시간 형식 검사 (프론트와 같은 규칙) |
| `src/centers/dto.js` | DB 행 → API 응답 (공개용 / 관리자용 / 신청용) |
| `src/audit.js` | 감사 로그 기록, 목록 페이지 처리 공통 함수 |
| `db/seed.sql` | 샘플 센터 8개 + 샘플 운영자 |
| `test/centers.test.js` | 센터 테스트 18개 |
| `test/helpers/api.js` | 테스트 공통 도구 (서버 띄우기, 역할별 로그인) |

## 8. 확인 결과

**자동 테스트 – 전체 50개 통과 (센터 18개 추가)**
- 공개 조건(승인 대기·운영 중지·삭제 제외), 검색어 AND, `%` 같은 특수문자 안전, 종목 필터
- 거리 검색: 안양 기준 10km 안만 가까운 순, 좌표 없는 센터 제외, 반경 20km면 수원 포함, 잘못된 좌표 400
- 신청: 로그인 필요·관리자 불가, 입력 검증, 지역 자동 생성, 좌표 하나만 오면 null, 중복 409, 반려 후 재신청 가능, 내 것만 조회
- 심사: 관리자 전용, 보류·반려 사유 필수, 반려 사유 표시, **승인 시 센터·종목·운영자 연결·역할 승격·감사 로그**, 이미 처리된 신청 409, 오래된 버전 409
- **동시에 두 번 승인해도 센터는 1개만** 생성 (행 잠금 확인)
- 운영 중지: 사유 필수, 공개 제외, 신청자 내역 SUSPENDED, 재개 시 다시 공개, 감사 로그

**실제 서버로 확인 (로컬 DB + 샘플 데이터)**
- 센터 8개, 안양역 기준 10km 안 6개 (프론트 문서의 "인근 6곳"과 일치), `안양 요가` 검색 → 범계 요가스튜디오
- 샘플 운영자 로그인 → CENTER_OPERATOR

## 9. 프론트 연결 시 바꿀 곳 (5단계)

| 프론트 | 호출할 API |
|---|---|
| `Services/centerApplicationApi.js` · `getApprovedCenters` / `centerDirectoryData.js` | `GET /centers` (검색·종목·위치 쿼리 사용 가능) |
| `centerApplicationApi.getCenterById` | `GET /centers/{id}` |
| `centerApplicationApi.submitCenterApplication` | `POST /center-applications` (이미지: `imageId`·`staticMapImageId`, 4-8단계 참고) |
| `centerApplicationApi.getMyCenterApplications` | `GET /me/center-applications` |
| 관리자 `reviewCenterApplication` | `POST /admin/center-applications/{id}/reviews` |
| 관리자 센터 관리 / `setCenterOperatingStatus` | `GET /admin/centers`, `PATCH /admin/centers/{id}/operation` |

## 10. 남은 것 (2026-11-25 기준으로 상태 갱신)

| 항목 | 상태 |
|---|---|
| 대표 이미지·정적 지도 이미지 | ✅ 4-8단계에서 완료 |
| 센터 정보 수정 (소개·운영시간·임시 휴관) | 없음 (운영자 화면에 수정 기능 없음) |
| 센터 삭제 신청 (운영자 → 관리자 승인) | ✅ 4-6단계에서 완료 |
