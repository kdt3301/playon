# 4-8단계 – 이미지 (업로드·보기·연결)

> **3줄 요약**
> 1. 로그인한 사용자가 **JPG·PNG·WebP(5MB 이하)** 이미지를 올리면 **RDS 안에 저장**됩니다. 응답으로 받은 `id`를 센터 등록 신청·프로그램·시설·공지에 연결합니다.
> 2. 이미지는 `GET /api/v1/images/{id}` 주소로 바로 볼 수 있습니다. 응답의 `imageUrl`을 `<img src>`에 넣으면 됩니다. 팀원 누가 올려도 모두에게 보입니다.
> 3. 파일 내용을 담을 **`image_data` 테이블을 추가**했습니다(RDS 적용 완료, 테이블 25개). 확장자만 바꾼 가짜 파일은 **파일 앞부분(매직 넘버)을 검사**해서 막습니다.

---

## 1. 무엇을 만들었나

| 누가 | 기능 | API |
|---|---|---|
| 로그인 사용자 | 이미지 업로드 | `POST /api/v1/images` (본문 = 파일 그대로) |
| 누구나 | 이미지 보기 | `GET /api/v1/images/{id}` |

이미지를 연결하는 곳:

| 대상 | 보내는 값 | 응답에 생기는 값 |
|---|---|---|
| 센터 등록 신청 `POST /center-applications` | `imageId`, `staticMapImageId` | `imageUrl`, `staticMapImageUrl` (승인되면 센터로 이어짐) |
| 프로그램 `POST /programs`, `PATCH /programs/{id}` | `imageId` (`null`이면 제거) | `imageUrl` |
| 시설 `POST /facilities`, `PATCH /facilities/{id}` | `imageId` (`null`이면 제거) | `imageUrl` |
| 공지 `POST /notices`, `PATCH /notices/{id}` | `images: [{ id, alt }]` (최대 5장, 순서대로) | `images: [{ id, url, name, alt }]` |
| 센터 조회 `GET /centers…` | – | `imageUrl`, `staticMapImageUrl` |

## 2. 팀에서 정한 규칙 (결정 사항)

| 질문 | 결정 |
|---|---|
| 저장 위치 | **RDS(DB) 안에 저장.** 팀원들이 각자 컴퓨터에서 서버를 켜고 같은 RDS를 쓰기 때문에, 내 컴퓨터 폴더에 저장하면 다른 팀원에게는 이미지가 안 보여요. S3는 AWS 설정이 더 필요해서 쓰지 않았어요. |
| 이미지 필수 여부 | **서버는 선택.** 화면(프론트)에서는 필수로 받고, 서버는 이미지가 없어도 등록을 받아요. 그래서 이미지 없는 샘플 센터 8개와 기존 데이터가 그대로 동작해요. |
| 형식·크기 | JPG·PNG·WebP, 5MB 이하 (프론트 `validateCenterImage`·`validateNoticeImage`와 같음) |
| 남이 올린 이미지 | 연결할 수 없음 (400). 다른 사람의 이미지 ID를 알아도 내 프로그램에 붙일 수 없어요. |
| 공지 이미지 | 최대 5장, 보낸 순서대로 1~5번 자리에 저장해요. 같은 이미지를 두 번 넣으면 400이에요. |

## 3. 업로드 방법 (프론트 연결용)

`multipart/form-data` 대신 **파일을 본문에 그대로** 보내요. 추가 라이브러리가 필요 없어요.

```js
const res = await fetch(`${API}/api/v1/images`, {
  method: 'POST',
  credentials: 'include',                        // 로그인 쿠키
  headers: {
    'Content-Type': file.type,                   // image/jpeg, image/png, image/webp
    'X-File-Name': encodeURIComponent(file.name),
    'X-Alt-Text': encodeURIComponent('대체 텍스트'), // 선택
  },
  body: file,                                    // <input type="file"> 의 File 그대로
});
// 201 → { id, url: "/api/v1/images/{id}", name, mimeType, byteSize, alt }
```
그다음 프로그램을 등록할 때 `imageId: id`를 같이 보내면 돼요.

화면에 보여 줄 때는 응답의 `imageUrl`(예: `/api/v1/images/abc`)이 **서버 기준 경로**라서, 앞에 서버 주소를 붙여야 해요. 예: `http://localhost:4000` + `imageUrl`.

| 실패 | 상태 |
|---|---|
| 로그인 안 함 | 401 |
| JPG·PNG·WebP가 아님 / 확장자와 형식 불일치 / 내용이 이미지가 아님 / 빈 파일 | 400 |
| 5MB 초과 | 413 `PAYLOAD_TOO_LARGE` |
| 없는 이미지 보기 | 404 |

## 4. 사용한 SQL (보고서용)

### 4-1. 추가한 테이블
```sql
-- 이미지 파일 내용 (image 와 1:1). 목록 조회가 가볍도록 메타데이터(image)와 분리
CREATE TABLE image_data (
  image_id VARCHAR(128) NOT NULL,
  data     MEDIUMBLOB   NOT NULL COMMENT '원본 파일 바이트 (최대 5MB, image.byte_size 와 같음)',
  PRIMARY KEY (image_id),
  CONSTRAINT fk_image_data_image FOREIGN KEY (image_id) REFERENCES image(id)
);
```
**왜 테이블을 나눴나요?** `image`(이름·형식·크기·올린 사람)와 파일 내용을 한 테이블에 두면, 목록을 조회할 때마다 무거운 파일 내용까지 읽게 돼요. 내용은 실제로 이미지를 보여 줄 때만 `image_data`에서 꺼내요.
ERD에서는 `image 1 : 1 image_data` 관계가 추가돼요. `MEDIUMBLOB`은 최대 16MB까지 담을 수 있어요.

기존 `image` 테이블의 CHECK 제약이 서버 검사를 한 번 더 지켜 줘요.
```sql
CONSTRAINT ck_image_mime CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
CONSTRAINT ck_image_size CHECK (byte_size > 0 AND byte_size <= 5242880)   -- 5MB
```

### 4-2. 업로드 (정보 + 내용을 한 트랜잭션으로)
```sql
START TRANSACTION;
INSERT INTO image (id, storage_key, public_url, original_name, mime_type, byte_size, uploaded_by, alt_text)
VALUES (?, 'db/<id>', '/api/v1/images/<id>', ?, ?, ?, ?, ?);
INSERT INTO image_data (image_id, data) VALUES (?, ?);
COMMIT;
```
둘 중 하나만 저장되는 일이 없도록 한 트랜잭션으로 묶었어요.

### 4-3. 보기
```sql
SELECT i.mime_type, d.data
  FROM image i
  JOIN image_data d ON d.image_id = i.id
 WHERE i.id = ? AND i.deleted_at IS NULL;
```

### 4-4. 연결 전 확인 (본인이 올린 이미지만)
```sql
SELECT id, uploaded_by FROM image WHERE id = ? AND deleted_at IS NULL;   -- uploaded_by = 로그인 사용자?
UPDATE program SET …, image_id = ? WHERE id = ?;
```

### 4-5. 공지 이미지 (순서 있는 N:M)
```sql
DELETE FROM notice_image WHERE notice_id = ?;
INSERT INTO notice_image (notice_id, image_id, position) VALUES (?, ?, 1), (?, ?, 2) …;

-- 목록에 보이는 공지들의 이미지를 한 번에 (N+1 방지)
SELECT ni.notice_id, ni.image_id, i.original_name, i.alt_text
  FROM notice_image ni JOIN image i ON i.id = ni.image_id
 WHERE ni.notice_id IN (?) AND i.deleted_at IS NULL
 ORDER BY ni.notice_id, ni.position;
```
`uq_notice_image_position (notice_id, position)`과 `ck_notice_image_position CHECK (position BETWEEN 1 AND 5)`가 "한 공지당 최대 5장, 자리 중복 없음"을 DB에서 보장해요.

## 5. 보안 처리

| 위험 | 막는 방법 |
|---|---|
| 확장자만 `.png`로 바꾼 다른 파일 | 파일 앞부분(매직 넘버)으로 실제 형식 확인. PNG는 `89 50 4E 47…`, JPG는 `FF D8 FF`, WebP는 `RIFF….WEBP`로 시작해요. |
| 아주 큰 파일로 서버 메모리 사용 | 이 경로에서만 5MB까지 받고, 넘으면 413 |
| 남의 이미지를 내 콘텐츠에 붙이기 | `uploaded_by`가 본인인지 확인 |
| 다른 포트(프론트 5173)에서 `<img>`가 막힘 | 이미지 응답에만 `Cross-Origin-Resource-Policy: cross-origin` 설정 |
| 이미지로 위장한 스크립트 실행 | 저장된 형식(`image/*`)으로만 응답 + helmet의 `X-Content-Type-Options: nosniff` |

## 6. 파일 구성

| 파일 | 역할 |
|---|---|
| `db/schema.sql` | `image_data` 테이블 추가 (원본 `playon_schema_v2.sql`도 같은 내용으로 갱신) |
| `src/routes/images.js` | 업로드·보기, 형식 확인(`sniff`), 연결 전 확인(`attachImage`), 주소 만들기(`imageUrl`) |
| `src/routes/centers.js`, `programs.js`, `facilities.js`, `notices.js` | 각 등록·수정에 이미지 연결 |
| `src/centers/dto.js`, `src/programs/dto.js`, `src/facilities/dto.js` | 응답에 `imageUrl` 채우기 |
| `test/helpers/api.js` | 테스트용 `upload`·`download` 도구 추가 |
| `test/images.test.js` | 통합 테스트 5개 |

## 7. 테스트 결과

로컬 MySQL 8.4에서 `npm test`를 돌린 결과 **120개 모두 통과**했어요. 이미지 테스트 5개가 새로 추가됐어요.

| 테스트 | 확인 내용 |
|---|---|
| 업로드·보기 | PNG·JPG·WebP 업로드 → 내려받은 바이트가 원본과 똑같음, 형식 헤더, 다른 포트 허용 헤더 |
| 거부 | 비로그인 401, GIF 400, 확장자 불일치 400, 가짜 내용 400, JPG를 PNG라고 속임 400, 빈 파일 400, 5MB 초과 413, 없는 이미지 404 |
| 프로그램·시설 | 등록 시 연결, 교체, 제거(`null`), 안 보내면 유지, 남이 올린 이미지 400 |
| 센터 등록 신청 | 대표·지도 이미지 → 승인 후 센터에서도 같은 이미지 |
| 공지 | 6장 400, 순서·대체 텍스트 유지, 교체, 목록에도 포함, 같은 이미지 두 번 400 |

## 8. RDS

이번 단계는 **스키마가 바뀌었습니다.** `image_data` 테이블을 RDS `playon`에 추가해서 테이블이 **24개 → 25개**가 됐어요. 2026-11-18에 적용을 끝냈어요.
RDS의 `max_allowed_packet`(한 번에 주고받을 수 있는 크기)은 64MB라서 5MB 이미지는 문제없어요.
로컬 개발 DB에도 같은 테이블을 추가했어요. 처음부터 다시 만들 때(`npm run db:reset`)는 `schema.sql`에 이미 들어 있어서 자동으로 생겨요.

## 9. 프론트 연결 (5단계에서)

| 프론트 | 바꿀 내용 |
|---|---|
| `Services/imageStorage.js` (브라우저 IndexedDB 저장) | `POST /images`로 업로드하고 받은 `id` 사용 |
| `Services/resourceImages.js` `saveResourceImage` | `imageStorage.put(file)` 대신 업로드 API, 받은 `id`를 `imageId`로 전달 |
| 센터 등록 신청 | 대표 이미지·지도 이미지를 먼저 업로드 → `imageId`, `staticMapImageId` 전달 |
| 공지 작성·수정 | 새 파일은 업로드해서 `{ id, alt }`로, 기존 이미지는 `{ id }` 그대로 `images` 배열에 |
| 이미지 표시 | 응답의 `imageUrl` / `images[].url` 앞에 서버 주소를 붙여 `<img src>`에 사용 |
