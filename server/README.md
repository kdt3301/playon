# PLAYON 백엔드 (server)

Express 5 + MySQL 8 API 서버입니다. 프론트(`../client`)와 별개로 실행합니다.

> 📚 **단계별 상세 설명은 [docs/README.md](docs/README.md)** 를 보세요. (백엔드를 처음 보는 팀원용)

## 처음 실행하기

필요한 것: Node.js 22.12 이상(팀 기준 24), Docker Desktop

```bash
cd server
cp .env.example .env     # 값 채우기: DB_PASSWORD, DB_ROOT_PASSWORD (아무 값이나), COOKIE_SECRET (안내된 명령으로 생성)
npm install
npm run db:up            # 로컬 MySQL 실행 + db/schema.sql · db/seeds/*.sql 자동 적용 (최초 1회)
npm run dev              # http://localhost:4000 (파일 저장 시 자동 재시작)
```

확인:
- `GET http://localhost:4000/api/health` → `{"status":"ok"}`
- `GET http://localhost:4000/api/health/db` → MySQL 버전과 시간대(`+00:00`)

## 명령어

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 – 로컬 Docker DB (자동 재시작) |
| `npm run dev:rds` | 개발 서버 – **AWS RDS** (`.env.rds` 필요) |
| `npm start` | 일반 실행 |
| `npm test` | 테스트 141개 – 로컬 Docker MySQL 필요 (`npm run db:up` 먼저). DB가 꺼져 있으면 DB 테스트는 건너뜀 |
| `npm run db:up` / `db:down` | 로컬 MySQL 시작 / 중지 (데이터 유지) |
| `npm run db:reset` | 로컬 DB **데이터 전부 삭제** 후 스키마 다시 적용 |

## 폴더 구조

```
server/
├─ db/
│  ├─ schema.sql        최종 통합 DB 스키마 (29개 테이블, MySQL 8.4 검증 완료)
│  ├─ EXECUTION_ORDER.md 스키마 및 시드 실행 순서 안내
│  └─ seeds/            초기 시드 (00_seed_base.sql 데모 계정 + 01_~08_ 권역별 센터 161곳)
├─ src/
│  ├─ server.js         실행 진입점 (포트 열기, 종료 처리)
│  ├─ app.js            Express 앱 구성 (보안 헤더, CORS, 라우터)
│  ├─ config.js         환경변수 읽기·검증 (DB, 세션, 소셜 로그인, 메일)
│  ├─ db.js             MySQL 연결 풀, 트랜잭션 헬퍼
│  ├─ errors.js         API 명세 공통 오류 형식
│  ├─ audit.js, sql.js  조치 기록·페이지 나누기, 날짜 변환·검색어 이스케이프 공통 도우미
│  ├─ auth/             세션·비밀번호·입력 검사·소셜 로그인·메일 발송
│  ├─ centers/ programs/ facilities/ consultations/   기능별 규칙·응답 변환
│  └─ routes/           API 라우터 (기능별 파일)
└─ test/                node --test 통합 테스트 (로컬 MySQL)
```

## 공통 규칙

- 오류 응답은 API 명세 형식: `{"error":{"code","message","fieldErrors","requestId"}}`
- DB 시각은 모두 UTC, 업무 날짜(DATE)는 한국 날짜 문자열 `YYYY-MM-DD`
- 금액(DECIMAL)은 문자열로 받아 정밀도 손실을 막음
- 요청 본문의 userId/role은 신뢰하지 않고 인증 세션에서 꺼내 씀
- 비밀번호·토큰·원본 DB 오류는 응답과 로그에 노출하지 않음

## AWS RDS로 실행할 때

RDS 접속 정보는 `.env`가 아니라 **`.env.rds`** 에 따로 넣고 `npm run dev:rds`로 실행합니다. (`.env`의 다른 설정은 그대로 쓰고 DB 설정만 바뀜, Git 제외)

```
DB_HOST=<RDS 엔드포인트>
DB_PORT=3306
DB_NAME=playon
DB_USER=<계정>
DB_PASSWORD=<비밀번호, 팀장님께 받기>
```

- RDS는 등록된 IP에서만 접속돼요. 접속이 시간 초과로 안 되면 AWS 보안 그룹에 내 IP를 추가해야 해요.
- 테이블은 이미 만들어져 있어요 (로컬과 구조 동일: 테이블 26 · 외래키 57 · CHECK 48). 자세한 내용은 [docs/03-rds.md](docs/03-rds.md).

## API (구현 완료)

모든 API는 `/api/v1` 아래에 있고, 로그인 상태는 httpOnly 세션 쿠키(`playon_sid`)로 유지합니다.
프론트에서 호출할 때는 `fetch(url, { credentials: 'include' })` 를 사용해야 쿠키가 전달됩니다.

| Method | 경로 | 설명 | 로그인 |
|---|---|---|---|
| GET | `/auth/username-availability?username=` | 아이디 중복 확인 → `{ available }` | 불필요 |
| POST | `/auth/signup` | 회원가입(약관 동의 저장). 가입 후 자동 로그인하지 않음 → 201 `{ user }` | 불필요 |
| POST | `/auth/login` | 이메일·비밀번호 로그인, 세션 쿠키 발급 → `{ user }` | 불필요 |
| POST | `/auth/logout` | 세션 폐기, 쿠키 삭제 → `{ success: true }` | 선택 |
| GET | `/auth/me` | 현재 사용자. 비로그인이면 `{ user: null }` | 선택 |
| GET | `/me` | 내 정보 | 필요 |
| PATCH | `/me` | 이름·전화번호 수정 (이메일은 로그인 아이디라 변경 불가) | 필요 |
| GET | `/auth/social/{kakao\|google}/start` | 카카오·구글 로그인 페이지로 이동 | 불필요 |
| GET | `/auth/social/{kakao\|google}/callback` | 카카오·구글이 돌려보내는 주소 (처음 온 사람은 바로 가입, 성공 → `#/main`, 실패 → `#/login?socialError=`) | 불필요 |
| GET | `/centers`, `/centers/{id}` | 센터 목록·검색(이름·지역·종목·거리)·상세 | 불필요 |
| POST / GET | `/center-applications`, `/me/center-applications` | 센터 등록 신청 / 내 신청 목록 | 회원·운영자 |
| GET / POST | `/admin/center-applications`, `.../{id}/reviews` | 신청 목록 / 승인·반려·보류 | 관리자 |
| GET / PATCH | `/admin/centers`, `.../{id}/operation` | 전체 센터 / 운영 중지·재개 | 관리자 |
| GET | `/programs`, `/programs/popular`, `/programs/{id}` | 프로그램 목록(검색·정렬)·인기 TOP 3·상세 | 불필요 |
| GET / POST / PATCH | `/operator/centers`, `/operator/programs`, `/programs`, `/programs/{id}` | 운영 센터·내 프로그램 / 등록(비공개) / 수정 | 운영자 |
| GET / PATCH | `/admin/programs`, `.../{id}/restriction` | 감독 목록 / 강제 제한·해제 | 관리자 |
| POST | `/programs/{id}/applications`, `/program-applications/{id}/cancel` | 수강 신청(정원 트랜잭션, 예약번호 C-) / 취소(첫 수업 전까지) | 일반 회원 |
| GET | `/me/program-applications` | 내 수강 신청 (`?status=active\|cancelled`) | 일반 회원 |
| GET | `/facilities`, `/facilities/{id}`, `/facilities/{id}/slots`, `/facilities/{id}/slots-range`, `/facilities/{id}/quote` | 시설 목록·상세·날짜별/기간별 시간칸·예상 이용료 | 누구나 |
| POST | `/facilities/{id}/reservations` | 시설 예약(겹침 트랜잭션, 예약번호 F-) | 일반 회원 |
| GET | `/me/facility-reservations`, `/me/facility-reservations/{id}/slots`, `/me/facility-reservations/{id}/quote` | 내 시설 예약, 변경용 시간칸·견적 | 일반 회원 |
| PATCH/POST | `/facility-reservations/{id}`, `/facility-reservations/{id}/cancel` | 예약 변경 / 취소 (이용 1시간 전까지) | 일반 회원 |
| GET/POST/PATCH | `/operator/facilities`, `/facilities`, `/facilities/{id}` | 내 센터 시설, 시설 등록(비공개)·수정 | 운영자 |
| GET/POST/DELETE | `/operator/facilities/{id}/reservations`, `/operator/facilities/{id}/blocks` | 예약자 목록, 시간 차단·해제 | 운영자 |
| GET/PATCH | `/admin/facilities`, `/admin/facilities/{id}/restriction` | 시설 감독, 강제 제한·해제 | 관리자 |
| POST | `/programs/{id}/consultations` | 상담 신청 (예약번호 S-) | 일반 회원 |
| GET/POST | `/me/consultations`, `/consultations/{id}/cancel`, `/consultations/{id}/confirm` | 내 상담, 상담 취소, 수강 확정(상담 완료 후 본인 동의) | 일반 회원 |
| GET | `/me/reservations`, `/me/reservations/{id 또는 예약번호}` | 나의 예약 현황 (수강 + 대관 + 상담) | 일반 회원 |
| GET/PATCH | `/operator/consultations`, `/operator/consultations/{id}` | 내 센터 상담, 상태 변경·메모 | 운영자 |
| POST/GET | `/approval-requests` | 공개/비공개 전환·센터 삭제 승인 요청, 요청 목록 (관리자는 전체 + 경고) | 운영자·관리자 |
| POST | `/admin/approval-requests/{id}/reviews` | 승인·반려·보류 (승인하면 실제 반영) | 관리자 |
| PATCH | `/admin/programs/{id}/visibility`, `/admin/facilities/{id}/visibility` | 관리자 직접 공개/비공개 전환 | 관리자 |
| GET/PATCH | `/admin/members`, `/admin/members/{id}/restriction` | 회원 목록(이메일 가림), 이용 제한·해제(즉시 로그아웃) | 관리자 |
| GET | `/admin/audit-logs` | 관리자·운영 조치 기록 | 관리자 |
| GET | `/notices`, `/notices/{id}` | 공지 목록(고정 먼저), 상세(조회수 +1) | 누구나 |
| POST/PATCH/DELETE | `/notices`, `/notices/{id}` | 공지 작성·수정·삭제(소프트 삭제) | 관리자 |
| POST | `/images` | 이미지 업로드(본문 = 파일, JPG·PNG·WebP 5MB, RDS 저장) → `id` | 로그인 사용자 |
| GET | `/images/{id}` | 이미지 보기 (`<img src>`) | 누구나 |
| GET | `/operator/programs/{id}/applications` | 신청자 목록 (이름·전화번호) | 운영자 |
| DELETE | `/images/{id}` | 아직 어디에도 연결 안 된 본인 이미지 삭제 (저장 실패 시 정리) | 올린 사람 |
| POST | `/auth/password-reset/request` | 비밀번호 재설정 메일 요청 (항상 202, 가입 여부 비공개) | 불필요 |
| POST | `/auth/password-reset/verify`, `/auth/password-reset/confirm` | 재설정 링크 확인 / 새 비밀번호 설정 (30분 1회용, 변경 시 모든 기기 로그아웃) | 불필요 |
| POST | `/inquiries` | 고객센터 문의 작성 | 회원·운영자 |
| GET | `/me/inquiries`, `/inquiries/{id}` | 내 문의 목록(답변 포함), 상세 (본인·관리자) | 회원·운영자·관리자 |
| PATCH/DELETE | `/inquiries/{id}` | 문의 수정·삭제 (답변 전까지만) | 회원·운영자 |
| GET/POST | `/admin/inquiries`, `/admin/inquiries/{id}/answer` | 문의 목록(답변 대기 먼저), 답변 등록·수정 | 관리자 |

할인/혜택 화면은 별도 API 없이 `GET /notices?category=EVENT` (이벤트 공지)를 씁니다.

인증 규칙
- 세션: 브라우저를 닫으면 끝나는 쿠키 + 서버에서 2시간 동안 요청이 없으면 만료 (요청마다 연장)
- 비밀번호: Node 내장 scrypt 해시, 로그인 실패 메시지는 이메일 존재 여부와 관계없이 동일
- 로그인 15분에 10회 제한, 이용 제한(RESTRICTED) 회원은 로그인 거부
- 등록된 프론트 주소(CLIENT_ORIGIN)가 아닌 곳에서 온 POST/PATCH/DELETE는 403 (CSRF 방어)
- 관리자는 일반 가입 후 DB에서 역할을 변경해 만듭니다. (데모 관리자 계정은 `seed.sql`에 있고, 로그인 정보는 저장소 루트의 `REVIEW_ACCOUNTS.md` – Git 제외, 팀원에게 따로 전달)

```sql
UPDATE `user` SET role = 'ADMIN' WHERE email = '관리자이메일';
```

## 진행 상황

- [x] 0단계: 서버 뼈대, 로컬 DB, 헬스체크, 오류 형식
- [x] 1단계: 세션 로그인 (회원가입, 아이디 확인, 로그인, 로그아웃, 내 정보)
- [x] 2단계: 카카오·구글 로그인 (실제 계정 가입 확인은 프론트 연결 후)
- [x] 3단계: AWS RDS 연결 (`npm run dev:rds`, 자세한 내용은 docs/03-rds.md)
- [x] 4-1: 센터 (docs/04-1-centers.md)
- [x] 4-2: 프로그램 (docs/04-2-programs.md)
- [x] 4-3: 수강 신청 (docs/04-3-enrollments.md)
- [x] 4-4: 시설 예약 (docs/04-4-facilities.md)
- [x] 4-5: 상담 + 나의 예약 현황 (docs/04-5-consultations.md)
- [x] 4-6: 승인·관리자 (docs/04-6-governance.md)
- [x] 4-7: 공지사항 (docs/04-7-notices.md)
- [x] 4-8: 이미지 (docs/04-8-images.md)
- [x] 5단계: 프론트를 실제 API로 연결 – 회원·운영자·관리자 화면 전부 (docs/05-frontend-integration.md)
- [x] 6단계: 비밀번호 찾기·재설정 (docs/06-password-reset.md)
- [x] 7단계: 고객센터 문의 게시판·FAQ·할인/혜택 (docs/07-support.md)
- [x] 코드 검사 후 수정 10건, 데모 계정·데모 콘텐츠 (docs/README.md 아래쪽)
