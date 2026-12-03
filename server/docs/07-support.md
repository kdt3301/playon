# 7단계 – 고객센터 문의 · FAQ · 할인/혜택

> **3줄 요약**
> 1. **문의 게시판**: 로그인한 회원·센터 운영자가 문의를 쓰고 본인 문의만 봐요. 홈페이지 관리자가 "문의 관리"에서 답변해요. 테이블 1개(`inquiry`) 추가.
> 2. **FAQ**: 실제 서버 규칙(취소 기한 등)과 같은 내용으로 고객센터 화면에 고정했어요. DB 변경 없음.
> 3. **할인/혜택**: 공지 유형이 "이벤트·할인 혜택(EVENT)"인 공지를 모아 보여줘요. DB 변경 없음.

## 정한 것 (사용자 결정, 2026-11-20)
| 질문 | 결정 |
|---|---|
| 할인/혜택 | **EVENT 공지로 보여주기** |
| 문의 게시판 | **만들기** (테이블 추가 → 로컬·RDS·원본 스키마 파일 모두 반영) |
| 작성자 | **로그인한 사용자만** (일반 회원·센터 운영자). 본인 문의만 조회 |
| 수정·삭제 | **답변 전까지만** (삭제는 숨김 처리, DB 행은 남음) |
| 문의 유형 | **4가지**: 예약·수강 / 센터 등록·운영 / 계정 / 기타 |
| FAQ | **화면에 고정 내용** |
| 외부 스포츠센터 계정 연동 | **그대로 둠** (연결할 외부 시스템이 없음) |
| 이용 안내의 "소셜 로그인은 준비 중" | "카카오·구글 계정으로도 로그인할 수 있습니다."로 **수정** |

## 새 테이블 `inquiry`
| 컬럼 | 설명 |
|---|---|
| `id`, `user_id`(FK user) | 문의 번호, 작성자 |
| `category` | `RESERVATION` / `CENTER` / `ACCOUNT` / `OTHER` |
| `title`(150자), `content` | 제목·내용 (일반 텍스트) |
| `status` | `WAITING`(답변 대기) / `ANSWERED`(답변 완료) |
| `answer`, `answered_by`(FK user), `answered_at` | 답변 |
| `created_at`, `updated_at`, `deleted_at`, `version` | 기록·숨김 삭제·버전 |

- CHECK `ck_inquiry_answered`: 답변 완료이면 답변·답변자·답변 시각이 **모두** 있어야 하고, 대기면 모두 없어야 해요.
- CHECK `ck_inquiry_title`: 공백만 있는 제목 금지.
- 이제 DB는 **테이블 26개, 외래키 57개, CHECK 48개**예요.

## API
| 누가 | 기능 | 주소 |
|---|---|---|
| 회원·운영자 | 작성 | `POST /api/v1/inquiries` `{ category, title, content }` |
| 회원·운영자 | 내 문의 목록 (답변 포함) | `GET /api/v1/me/inquiries` |
| 본인·관리자 | 상세 | `GET /api/v1/inquiries/:id` (남의 문의는 404) |
| 회원·운영자 | 수정 / 삭제 (답변 전만, 아니면 `409 ALREADY_ANSWERED`) | `PATCH` / `DELETE /api/v1/inquiries/:id` |
| 관리자 | 목록 (답변 대기 먼저 → 오래된 순, `?status&category&search`) | `GET /api/v1/admin/inquiries` |
| 관리자 | 답변 등록·수정 | `POST /api/v1/admin/inquiries/:id/answer` `{ answer }` |
| 누구나 | 할인/혜택 = EVENT 공지 | `GET /api/v1/notices?category=EVENT` (기존 API) |

수정·삭제와 답변은 모두 문의 행을 `FOR UPDATE`로 잠그고 처리해서, 회원이 고치는 순간 관리자가 답변해도 내용이 어긋나지 않아요.

## 바꾼 파일
| 파일 | 내용 |
|---|---|
| `server/db/schema.sql` (+ 원본 `db - 복사본/playon_schema_v2.sql`) | `inquiry` 테이블 추가 |
| `server/src/routes/inquiries.js` (새 파일), `src/app.js` | 문의 API |
| `server/test/inquiries.test.js` (새 파일) | 테스트 7개 |
| `client/src/Services/inquiryApi.js`, `Utils/inquiries.js`, `Hooks/useInquiryBoard.js` (새 파일) | 문의 연결·입력 검사 |
| `client/src/Components/Inquiries/InquiryBoard.jsx`, `InquiryManagement.jsx`, `Inquiries.css` (새 파일) | 회원 문의 게시판, 관리자 문의 관리 |
| `client/src/Pages/CustomerSupportPage/CustomerSupportPage.jsx` | FAQ 7개 + 문의 게시판 |
| `client/src/Pages/AdminPage/AdminPage.jsx`, `Services/routeUtils.js` | 관리자 메뉴 "문의 관리" (`#/admin/inquiries`) |
| `client/src/Services/eventApi.js`, `Pages/ServicePage/ServicePage.jsx` | 할인/혜택 = EVENT 공지, 제목을 누르면 공지 상세로 |
| `client/src/Pages/GuidePage/GuidePage.jsx` | 소셜 로그인 안내 문구 |

Mock 모드에서는 문의 저장소가 없어 "Mock 모드에서는 제공하지 않습니다"로 안내해요. 할인/혜택은 Mock 공지 저장소의 EVENT 공지를 보여줘요.

## 확인 결과 (2026-11-20, 로컬 MySQL + 브라우저)
| 확인 | 결과 |
|---|---|
| 서버 테스트 | 138개 중 137 통과, 1개는 한국 시간 00시대에만 건너뛰는 기존 테스트 |
| 문의 작성 | 빈 칸 제출 → 항목별 안내 / 작성 → 목록에 "답변 대기" ✅ |
| 수정·삭제 | 수정 폼에 기존 내용 → 유형·제목 수정 반영 / 다른 문의 삭제 확인 창 → 목록에서 사라짐 ✅ |
| 관리자 문의 관리 | 메뉴 추가, 작성자 이름·역할 표시, 답변 등록 → "답변 완료" ✅ |
| 회원 답변 확인 | 답변·답변자·시각 표시, 수정·삭제 버튼 사라짐 ✅ |
| 할인/혜택 | EVENT 공지 카드 표시, 제목 링크 → 공지 상세 ✅ |
| 이용 안내 | 바뀐 소셜 로그인 문구 ✅ |
| lint / 빌드 | 통과 |

확인용 계정·문의·공지는 지웠어요.

## RDS 반영 (2026-11-20 완료)
| 확인 | 결과 |
|---|---|
| 테이블 추가 | `CREATE TABLE inquiry` 실행 → RDS 테이블 26개 |
| 구조 대조 | 로컬과 RDS 모두 테이블 26 · 컬럼 297 · 외래키 57 · CHECK 48 · 인덱스 106, 컬럼 정의까지 **해시 일치** |
| RDS에서 기능 확인 (`dev:rds`) | 문의 작성 → 답변 전 수정 → 관리자 대기 목록 → 답변 → 회원이 답변 확인(수정 불가) → 답변 후 수정 409, EVENT 공지 조회 모두 정상 |
| 정리 | 확인용 계정·문의 삭제 → RDS 행 수가 확인 전과 동일 (센터 8, 회원 1) |
