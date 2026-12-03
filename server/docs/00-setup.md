# 0단계 – 개발 환경 준비

> **3줄 요약**
> 1. 원본 프로젝트(`DB_PROJECT`)는 건드리지 않고, 복사본(`DB_PROJECT_backend`)에 `server/` 폴더를 새로 만들어 백엔드를 개발합니다.
> 2. 서버는 **Node.js + Express**, DB는 **MySQL 8.4**입니다 (RDS와 같은 버전). 개발할 때는 내 PC의 Docker MySQL, 최종적으로는 **AWS RDS MySQL**을 씁니다.
> 3. DB 테이블은 `server/db/schema.sql` 한 파일에 있고, MySQL 8.0과 8.4(로컬 Docker·RDS) 모두에서 실제로 실행해 검증했습니다.

---

## 1. 전체 구조

```
DB_PROJECT_backend/          ← 작업용 복사본 (Git 저장소, main 브랜치)
├─ client/                   ← 프론트엔드 (React + Vite) – 프론트 담당
├─ server/                   ← 백엔드 (이번에 새로 만든 폴더) – 백엔드 담당
│  ├─ db/schema.sql          ← DB 테이블 정의 (23개 테이블)
│  ├─ docs/                  ← 지금 보고 있는 단계별 문서
│  ├─ src/                   ← 서버 소스코드
│  ├─ test/                  ← 자동 테스트
│  ├─ docker-compose.yml     ← 개발용 MySQL 실행 설정
│  ├─ .env.example           ← 환경변수 예시 (복사해서 .env 로 사용)
│  └─ package.json
└─ PLAYON_*.md               ← 프론트 담당자가 작성한 인수인계 문서
```

```mermaid
flowchart LR
  B[브라우저<br/>client: localhost:5173] -- fetch + 쿠키 --> S[Express 서버<br/>server: localhost:4000]
  S -- SQL --> D[(MySQL 8.4<br/>개발: Docker / 제출: AWS RDS)]
```

- 프론트(5173번 포트)와 서버(4000번 포트)는 **따로 실행**됩니다.
- 프론트가 서버의 `/api/v1/...` 주소로 요청하면, 서버가 MySQL에 SQL을 실행하고 결과를 JSON으로 돌려줍니다.

## 2. 기술 선택과 이유

| 항목 | 선택 | 이유 |
|---|---|---|
| 언어/런타임 | Node.js 22 이상 (팀 기준 24) | 과제 허용 언어, 프론트와 같은 JavaScript |
| 웹 프레임워크 | Express 5 | 가장 널리 쓰이고 자료가 많음. 5버전은 async 오류를 자동 처리 |
| DB 접속 | mysql2 (SQL 직접 작성) | ORM 없이 SQL을 직접 써서 **보고서의 "주요 SQL 설명"에 그대로 사용** 가능 |
| 보안 헤더 | helmet | 기본 보안 헤더 자동 설정 |
| CORS | cors | 등록된 프론트 주소에서만 서버 호출 허용 |
| 개발 DB | Docker의 `mysql:8.4` | RDS와 같은 버전, 팀원 모두 같은 DB 환경, 언제든 초기화 가능 |
| 제출 DB | AWS RDS MySQL 8.4 | 과제 필수 요구사항 |

## 3. 처음 실행하는 방법 (팀원용)

필요한 것: **Node.js 22 이상**, **Docker Desktop**

```bash
cd server
cp .env.example .env      # 복사 후 .env 를 열어 DB_PASSWORD, DB_ROOT_PASSWORD 에 아무 값이나 직접 입력
                          # COOKIE_SECRET 은 .env.example 에 적힌 node 명령으로 만든 값 입력 (2단계부터 필수)
npm install
npm run db:up             # 개발용 MySQL 실행 (처음 한 번은 schema.sql 이 자동 적용됨)
npm run dev               # 서버 실행 → http://localhost:4000
```

정상인지 확인:

| 주소 | 정상 응답 |
|---|---|
| http://localhost:4000/api/health | `{"status":"ok"}` |
| http://localhost:4000/api/health/db | `{"status":"ok","mysqlVersion":"8.4.x","timeZone":"+00:00"}` |

자주 쓰는 명령:

| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 서버 실행 (코드 저장하면 자동 재시작) |
| `npm test` | 자동 테스트 실행 |
| `npm run db:up` / `npm run db:down` | 개발용 MySQL 켜기 / 끄기 (데이터는 유지) |
| `npm run db:reset` | ⚠️ 개발용 DB **데이터 전부 삭제** 후 스키마 다시 적용 |

> `.env` 파일에는 DB 비밀번호와 카카오·구글 키가 들어가므로 **Git에 올라가지 않게** 막아 두었습니다. 키 값은 팀 채팅에도 올리지 마세요.

## 4. 서버 공통 규칙 (모든 API에 적용)

### 오류 응답 형식
API 명세(`PLAYON_API_SPEC.md`)의 제안 형식을 그대로 따릅니다.

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "입력값을 확인해 주세요.",
    "fieldErrors": { "email": "올바른 이메일 주소를 입력해 주세요." },
    "requestId": "e3b0c442-..."
  }
}
```

| HTTP 상태 | code 예시 | 의미 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | 입력값 오류 (`fieldErrors`에 칸별 메시지) |
| 401 | `UNAUTHENTICATED`, `INVALID_CREDENTIALS` | 로그인 필요 / 로그인 실패 |
| 403 | `FORBIDDEN`, `ACCOUNT_RESTRICTED`, `FORBIDDEN_ORIGIN` | 권한 없음 / 이용 제한 / 허용되지 않은 출처 |
| 404 | `NOT_FOUND` | 대상 없음 |
| 409 | `CONFLICT` | 중복 등 현재 상태와 충돌 |
| 429 | `RATE_LIMITED` | 요청이 너무 많음 |
| 500 | `INTERNAL_ERROR` | 서버 오류 (원인은 서버 로그에만 기록, 응답에는 숨김) |

- 모든 응답 헤더에 `X-Request-Id`가 붙습니다. 오류가 나면 이 값을 알려 주면 서버 로그에서 바로 찾을 수 있습니다.

### 시간 규칙
- DB의 모든 시각(`DATETIME`)은 **UTC**로 저장합니다. (서버가 DB에 접속할 때 시간대를 `+00:00`으로 고정)
- 생년월일·예약 날짜 같은 **날짜(`DATE`)는 한국 날짜** 문자열 `YYYY-MM-DD` 그대로 주고받습니다.
- 금액(`DECIMAL`)은 소수점 오차를 막기 위해 문자열로 받아 처리합니다.

## 5. DB 스키마 (`server/db/schema.sql`)

### 처음 받은 SQL과 달라진 점
처음 받은 `playon_schema.sql`(v1)을 프론트 코드와 비교해서 고친 **v2**를 사용합니다.

| 무엇을 | 왜 |
|---|---|
| 회원 테이블에 아이디·생년월일·이용 제한·탈퇴 정보 추가 | 회원가입 화면이 아이디·생년월일을 필수로 받음 |
| 약관 동의, 소셜 계정, 비밀번호 재설정, 로그인 세션 테이블 추가 | 로그인 기능에 필요한 저장 공간이 없었음 |
| 시설에 "관리자 강제 제한" 컬럼 추가 | 프로그램에만 있고 시설에는 없었음 |
| 센터에 운영 상태(운영 중/임시 휴관/운영 준비 중) 추가 | 산본 센터처럼 "승인됐지만 임시 휴관" 상태 표현 필요 |
| 중복 신청·중복 승인 요청을 **DB가 직접 막도록** 변경 | 생성 열 + UNIQUE 제약 사용 |
| 상태 값을 모두 영문 대문자 코드로 통일 | 한글 ENUM과 섞여 있던 것을 정리 (화면 표시는 한글로 변환) |
| **`last_value` 컬럼명 변경** | MySQL 8 예약어라 원본 v1은 실행 도중 오류가 남 |
| **번호 접두사 수정**: C=수강 신청, F=시설 예약, S=상담 | 원본은 C와 S가 반대로 적혀 있었음 (프론트 코드 기준으로 수정) |
| **요일 0=일 ~ 6=토** | 프론트 코드(JavaScript `getDay()`) 기준과 맞춤 |

### 테이블 묶음 (23개)

| 묶음 | 테이블 |
|---|---|
| 회원·인증 | `user`, `user_consent`, `user_social_account`, `password_reset_token`, `auth_session` |
| 이미지 | `image` (파일은 S3, DB에는 정보만) |
| 센터 | `center`, `center_sport`, `center_operator`, `center_application` |
| 프로그램·수강 | `program`, `program_weekday`, `program_application` |
| 시설·예약 | `facility`, `facility_weekday`, `facility_reservation`, `facility_blocked_time` |
| 상담 | `consultation` |
| 승인·감사 | `approval_request`, `approval_audit` |
| 공지 | `notice`, `notice_image` |
| 번호 발급 | `display_number_sequence` |

### 검증 결과
MySQL 8.0 Docker 컨테이너에서 처음 검증했고, 이후 8.4(로컬 Docker·RDS)에서도 같은 결과를 확인했습니다.
- 테이블 23개 생성 성공
- 정상 데이터(가입 → 센터 승인 → 프로그램 → 신청·취소·재신청 → 시설 예약 → 상담 확정 → 승인 요청 → 공지) 입력 성공
- 잘못된 데이터 **28종이 모두 DB에서 거부됨** (중복 유효 신청, 잘못된 번호 형식, 범위 밖 요일, 5MB 초과 이미지 등)

> 📝 **스키마를 바꿀 때 규칙**: `server/db/schema.sql`을 고치면 RDS에도 같은 변경을 적용해야 합니다.
> 로컬 DB는 `npm run db:reset`으로 다시 만들면 됩니다(데이터 삭제됨).

## 6. 카카오·구글 로그인 키 준비 (2단계에서 사용)

로그인용 앱은 **백엔드 담당 계정으로 새로** 만들었습니다. (프론트의 카카오 **지도** 키와는 다른 앱·다른 키입니다.)

| | 카카오 | 구글 |
|---|---|---|
| 콘솔 | Kakao Developers → 앱 `PLAYON` | Google Cloud Console → 프로젝트 `PLAYON` |
| 앱 종류 | **개인 개발자 비즈 앱** (이메일을 받기 위해 전환) | OAuth 클라이언트 – 웹 애플리케이션 |
| 받는 정보 | 닉네임(필수), 이메일(필수) | openid, email, profile |
| Redirect URI | `http://localhost:4000/api/v1/auth/social/kakao/callback` | `http://localhost:4000/api/v1/auth/social/google/callback` |
| 서버 `.env` | `KAKAO_REST_API_KEY`, `KAKAO_CLIENT_SECRET` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |

- 카카오는 일반 앱이면 이메일 동의항목이 "권한 없음"이라, 개인 개발자 비즈 앱으로 전환했습니다.
- 카카오 클라이언트 시크릿은 두 종류(카카오 로그인 / 비즈니스 인증)가 있는데 **카카오 로그인용**을 사용합니다.
- 구글 보안 비밀은 만들 때 한 번만 전체가 보이므로 바로 `.env`에 저장했습니다.
- 다른 팀원이 자기 PC에서 소셜 로그인까지 테스트하려면 백엔드 담당에게 **키를 직접(안전한 방법으로)** 받아 자기 `.env`에 넣어야 합니다.

## 7. 과제 일정 기준 진행 계획

| 시기 | 할 일 |
|---|---|
| ~11/22 | 1단계 로그인 ✅, 2단계 소셜 로그인, 3단계 RDS 연결 확인 |
| 11/23 ~ 12/3 | 4단계 기능 구현 (기능이 끝날 때마다 RDS 반영) |
| 12/4 ~ 12/7 | RDS 기준 전체 시연 점검, 프론트 연동 |
| 12/8 ~ 12/9 | 보고서(ERD, 주요 SQL) 마무리 후 제출 (12/9), 발표 12/10 |
