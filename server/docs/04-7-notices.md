# 4-7단계 – 공지사항

> **3줄 요약**
> 1. 누구나 공지 **목록·상세**를 볼 수 있습니다. 목록은 **고정 공지가 먼저**, 그다음 최신순이고, 분류·검색 필터가 있습니다.
> 2. **관리자만** 공지를 작성·수정·삭제할 수 있습니다. 삭제해도 행은 남고(소프트 삭제), 공지 번호는 **다시 쓰지 않습니다**. 작성·수정·삭제는 조치 기록에 남습니다.
> 3. 상세를 열 때마다 **조회수가 +1** 됩니다. `UPDATE … views = views + 1` 한 줄로 처리해서 여러 명이 동시에 열어도 정확하게 셉니다.

---

## 1. 무엇을 만들었나

| 누가 | 기능 | API |
|---|---|---|
| 누구나 | 목록 | `GET /api/v1/notices?category&search&page&size` |
| 누구나 | 상세 (조회수 +1) | `GET /api/v1/notices/{id}` |
| 관리자 | 작성 | `POST /api/v1/notices` |
| 관리자 | 수정 | `PATCH /api/v1/notices/{id}` |
| 관리자 | 삭제 | `DELETE /api/v1/notices/{id}` |

## 2. 팀에서 정한 규칙 (결정 사항)

| 질문 | 결정 |
|---|---|
| 조회수 | **상세를 열 때마다 +1**. 새로고침해도 올라가지만 과제 수준에서는 충분해요. |
| 누가 쓰나 | 관리자(ADMIN)만 (프론트 `requireMockAdmin`과 같음) |
| 정렬 | 고정 공지 → 최신순 → 번호 큰 순 (프론트 `noticeStoreCore.refresh()`와 같음) |
| 분류 | `GENERAL` 일반 공지 / `IMPORTANT` 중요 공지 / `MAINTENANCE` 서비스 점검 / `EVENT` 이벤트·할인 혜택. 보내지 않으면 일반 공지예요. |
| 삭제 | 소프트 삭제(`deleted_at`). 번호는 재사용하지 않아요(프론트 주석과 같음). |
| 본문 | 일반 텍스트로 저장해요. 화면에서 HTML로 그리지 않아요(스키마 주석과 같음). |
| 이미지 (최대 5장) | **4-8단계**에서 연결 완료. `images: [{ id, alt }]`로 보냄 ([04-8-images.md](04-8-images.md)) |

## 3. API 상세

### 3-1. 작성 `POST /notices` (관리자)
```json
{ "title": "서비스 오픈", "content": "안녕하세요", "category": "EVENT", "pinned": false }
```
성공 `201`:
```json
{
  "id": "...", "displayNumber": 7, "title": "서비스 오픈", "content": "안녕하세요",
  "category": "EVENT", "categoryLabel": "이벤트·할인 혜택", "pinned": false,
  "author": "운영팀", "views": 0, "createdAt": "...", "updatedAt": "...", "images": [], "version": 1
}
```
실패: 제목·본문 비어 있음 / 없는 분류 / 제목 255자 초과 400, 관리자가 아님 403, 비로그인 401.

### 3-2. 수정 `PATCH /notices/{id}` (관리자)
바꿀 항목만 보내면 돼요. `version`을 같이 보내면, 다른 관리자가 먼저 수정했을 때 409 `STALE_VERSION`이 와요.

### 3-3. 상세 `GET /notices/{id}`
열 때마다 `views`가 1씩 올라가요. 조회는 수정으로 치지 않아서 `updatedAt`은 바뀌지 않아요. 삭제된 공지는 404예요.

## 4. 사용한 SQL (보고서용)

### 4-1. ⭐ 조회수 증가 (동시에 열어도 정확하게)
```sql
UPDATE notice
   SET views = views + 1,
       updated_at = updated_at        -- ON UPDATE CURRENT_TIMESTAMP 가 돌지 않도록 그대로 지정
 WHERE id = ? AND deleted_at IS NULL;
```
- "읽고(SELECT views) → 1 더해서 → 저장(UPDATE)" 순서로 하면, 두 사람이 동시에 열었을 때 둘 다 같은 값을 읽어서 **1만 올라가는 문제**가 생겨요.
- `views = views + 1`은 DB가 행을 잠그고 한 번에 처리해서 이 문제가 없어요. 테스트에서 **동시에 10번 열어 정확히 10이 오르는 것**을 확인했어요.
- `affectedRows`가 0이면 없는 공지이거나 삭제된 공지라서 404를 돌려줘요.

### 4-2. 목록 (고정 → 최신순)
```sql
SELECT n.*, u.display_name AS author_name
  FROM notice n
  JOIN `user` u ON u.id = n.author_id
 WHERE n.deleted_at IS NULL
   AND n.category = ?                        -- 분류 필터 (선택)
   AND (n.title LIKE ? OR n.content LIKE ?)  -- 검색 (선택)
 ORDER BY n.pinned DESC, n.created_at DESC, n.display_number DESC
 LIMIT ? OFFSET ?;
```
인덱스 `ix_notice_list (deleted_at, pinned, created_at)`가 이 정렬에 맞춰져 있어요.

### 4-3. 번호 발급과 소프트 삭제
```sql
INSERT INTO notice (id, title, content, category, pinned, author_id) VALUES (?, ?, ?, ?, ?, ?);
-- display_number 는 AUTO_INCREMENT 가 발급: 삭제해도 같은 번호를 다시 쓰지 않음

UPDATE notice SET deleted_at = NOW(3), version = version + 1 WHERE id = ?;
```

## 5. 파일 구성

| 파일 | 역할 |
|---|---|
| `src/routes/notices.js` | 공지 목록·상세·작성·수정·삭제, 입력 검사, 응답 변환 |
| `src/routes/governance.js` | 조치 기록 이름표에 공지 작성·수정·삭제 추가 |
| `test/notices.test.js` | 통합 테스트 6개 |

## 6. 테스트 결과

로컬 MySQL 8.4에서 `npm test`를 돌린 결과 **115개 모두 통과**했어요. 공지 테스트 6개가 새로 추가됐어요.

| 테스트 | 확인 내용 |
|---|---|
| 작성 | 번호 발급, 작성자 이름, 분류 이름, 앞뒤 공백 제거, 회원·운영자 403, 비로그인 401 |
| 입력 검사 | 제목·본문·분류 400, 분류 생략 시 일반 공지 |
| 목록 | 오래된 고정 공지가 최신 일반 공지보다 먼저, 분류·검색 필터 |
| ⭐ 조회수 | 동시에 10번 열어도 정확히 +10, 수정 시각은 그대로, 없는 공지 404 |
| 수정 | 일부만 수정, 오래된 version 409, 조치 기록 (작성·수정) |
| 삭제 | 목록·상세에서 사라짐, 행 보존, 두 번 삭제 404, 다음 공지 번호가 더 큼 |

## 7. RDS

이번 단계는 **스키마 변경이 없어서 RDS에 따로 적용할 게 없어요.** `notice` 테이블은 3단계에서 이미 만들어져 있어요.

## 8. 프론트 연결 (5단계에서)

| 프론트 함수 (`Services/noticeApi.js`) | 연결할 API |
|---|---|
| `getNotices()` | `GET /notices` → 응답의 `items` |
| `getNotice({id})` | `GET /notices/{id}` |
| `createNotice(payload)` | `POST /notices` (이미지: `images: [{ id, alt }]`, 4-8단계 참고) |
| `updateNotice(payload)` | `PATCH /notices/{payload.id}` |
| `deleteNotice({id})` | `DELETE /notices/{id}` |

응답 필드 이름(`displayNumber`, `title`, `content`, `category`, `pinned`, `author`, `views`, `createdAt`, `updatedAt`, `images`)이 프론트 화면 모델과 같아서 화면 코드는 그대로 쓸 수 있어요.
