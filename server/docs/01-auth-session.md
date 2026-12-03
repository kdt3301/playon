# 1단계 – 회원가입·로그인 (세션 쿠키 방식)

> **3줄 요약**
> 1. 이메일·비밀번호로 **회원가입 / 로그인 / 로그아웃 / 내 정보 조회·수정** API를 만들었습니다.
> 2. 로그인 상태는 **서버 세션 + 쿠키**로 유지합니다. 브라우저를 닫거나 2시간 동안 아무것도 안 하면 로그아웃됩니다.
> 3. 프론트는 `fetch(..., { credentials: 'include' })`로 호출하면 쿠키가 자동으로 오가므로 토큰을 직접 저장할 필요가 없습니다.

---

## 1. 무엇을 만들었나

| 기능 | API | 로그인 필요 |
|---|---|---|
| 아이디 중복 확인 | `GET /api/v1/auth/username-availability?username=...` | ✖ |
| 회원가입 | `POST /api/v1/auth/signup` | ✖ |
| 로그인 | `POST /api/v1/auth/login` | ✖ |
| 로그아웃 | `POST /api/v1/auth/logout` | 선택 |
| 현재 로그인한 사용자 | `GET /api/v1/auth/me` | 선택 |
| 내 정보 조회 | `GET /api/v1/me` | ✔ |
| 내 정보 수정 (이름·전화번호) | `PATCH /api/v1/me` | ✔ |

경로와 응답 형식은 프론트 담당자의 `PLAYON_API_SPEC.md`(API-01, 02, 03, 06, 07, 12, 13)를 기준으로 했습니다.

## 2. 먼저 알아 두면 좋은 개념: "세션 쿠키" 로그인

로그인을 유지하는 방법은 크게 두 가지가 있습니다.

| 방식 | 설명 | 이번 선택 |
|---|---|---|
| **서버 세션 + 쿠키** | 로그인하면 서버가 DB에 "세션"을 저장하고, 브라우저에는 세션 번호만 쿠키로 줌 | ✅ 채택 |
| JWT 토큰 | 로그인 정보 자체를 서명한 토큰을 브라우저가 보관 | ✖ |

**세션 방식을 고른 이유**
- 로그아웃·이용 제한 시 DB의 세션만 끊으면 **즉시** 적용됩니다. (JWT는 만료 전까지 유효해서 별도 처리가 필요)
- 쿠키를 `httpOnly`로 만들어 **자바스크립트가 읽을 수 없으므로** 토큰 탈취(XSS) 위험이 줄어듭니다.
- 세션이 MySQL 테이블(`auth_session`)에 저장되어 **보고서의 "주요 SQL" 소재**가 됩니다.

### 로그인 흐름

```mermaid
sequenceDiagram
  participant B as 브라우저(프론트)
  participant S as 서버(Express)
  participant D as MySQL
  B->>S: POST /auth/login {email, password}
  S->>D: SELECT * FROM user WHERE email = ?
  S->>S: 비밀번호 해시 비교 (scrypt)
  S->>D: INSERT INTO auth_session (token_hash, expires_at = 지금+2시간)
  S-->>B: 200 {user} + Set-Cookie: playon_sid=무작위토큰 (HttpOnly)
  Note over B: 이후 요청마다 브라우저가 쿠키를 자동으로 붙임
  B->>S: GET /auth/me (Cookie: playon_sid=...)
  S->>D: 세션 + 회원 조회 (만료·폐기 여부 확인), 만료 시각 연장
  S-->>B: 200 {user}
```

- 쿠키에는 **무작위 문자열(토큰)**만 들어 있고, DB에는 그 토큰의 **SHA-256 해시**만 저장합니다.
  DB가 유출돼도 해시로는 로그인할 수 없습니다.

## 3. 팀에서 정한 규칙 (결정 사항)

개발 전에 백엔드 담당이 정한 내용입니다. 바꾸고 싶으면 백엔드 담당과 상의해 주세요.

| 질문 | 결정 | 영향 |
|---|---|---|
| 로그인 유지 방식 | 서버 세션 쿠키 | 위 2절 |
| 세션 유지 기간 | **브라우저를 닫으면 종료** | 쿠키에 만료일을 넣지 않음 |
| 아무것도 안 하고 방치하면? | **2시간 후 만료** (요청할 때마다 다시 2시간 연장) | `SESSION_IDLE_MINUTES=120` |
| 회원가입 후 | **로그인 화면으로 이동** (자동 로그인 안 함) | 가입 응답에 쿠키 없음 |
| 회원정보 수정에서 이메일 변경 | **불가** (이메일 = 로그인 아이디) | 이름·전화번호만 수정 |
| 비로그인 상태의 `/auth/me` | 오류가 아니라 `{ "user": null }` | 프론트 세션 코드가 null을 기대함 |
| 첫 관리자 계정 | 일반 가입 후 **DB에서 역할 변경** | 아래 SQL 참고 |
| 로그인 아이디 | **이메일** (아이디(username)는 가입 시 중복 확인용) | 로그인 화면이 이메일 입력 |

관리자 만들기:

```sql
UPDATE `user` SET role = 'ADMIN' WHERE email = '관리자로 만들 이메일';
```

## 4. API 상세

> 모든 POST/PATCH 요청은 `Content-Type: application/json`, 그리고 **`credentials: 'include'`** 로 보내야 합니다.

### 4-1. 아이디 중복 확인
```
GET /api/v1/auth/username-availability?username=member01
```
```json
{ "available": true }
```
- 아이디 형식(영문으로 시작하는 4~20자 영문·숫자·밑줄)이 틀리면 `400 VALIDATION_FAILED`.
- 대소문자를 구분하지 않습니다. (`Member01`과 `member01`은 같은 아이디)

### 4-2. 회원가입
```
POST /api/v1/auth/signup
```
```json
{
  "name": "홍길동",
  "username": "member01",
  "email": "member@example.com",
  "password": "8자이상비밀번호",
  "phone": "010-1234-5678",
  "birthDate": "2000-01-01",
  "terms": true,
  "privacy": true
}
```
성공: `201 Created`
```json
{
  "user": {
    "id": "e664050a-...",
    "username": "member01",
    "displayName": "홍길동",
    "email": "member@example.com",
    "phone": "010-1234-5678",
    "birthDate": "2000-01-01",
    "role": "USER",
    "joinedAt": "2026-11-18",
    "accountStatus": "ACTIVE"
  }
}
```
| 실패 상황 | 응답 |
|---|---|
| 입력 형식 오류 (프론트 `signupValidation.js`와 같은 규칙) | `400 VALIDATION_FAILED` + 칸별 `fieldErrors` |
| 이미 가입된 이메일 / 사용 중인 아이디 | `409 CONFLICT` + `fieldErrors.email` 또는 `fieldErrors.username` |

- 요청에 `"role": "ADMIN"`을 넣어도 **무시**되고 항상 일반 회원(USER)으로 가입됩니다.
- 이메일은 앞뒤 공백 제거 + 소문자로 바꿔 저장합니다.
- 약관(TERMS)·개인정보(PRIVACY) 동의는 `user_consent` 테이블에 버전(`2026-11-01`)과 함께 기록합니다.

### 4-3. 로그인
```
POST /api/v1/auth/login
```
```json
{ "email": "member@example.com", "password": "8자이상비밀번호" }
```
성공: `200` + `{ "user": {...} }` + 세션 쿠키 발급

| 실패 상황 | 응답 |
|---|---|
| 이메일이 없거나 비밀번호가 틀림 | `401 INVALID_CREDENTIALS` "이메일 또는 비밀번호가 올바르지 않습니다." (두 경우 메시지 동일) |
| 이용 제한된 회원 | `403 ACCOUNT_RESTRICTED` |
| 15분 안에 10번 넘게 시도 | `429 RATE_LIMITED` |

### 4-4. 로그아웃
```
POST /api/v1/auth/logout
```
```json
{ "success": true }
```
- 서버의 세션을 끊고 쿠키를 지웁니다. 이미 로그아웃된 상태에서 눌러도 성공으로 응답합니다.

### 4-5. 현재 로그인한 사용자
```
GET /api/v1/auth/me
```
```json
{ "user": { "id": "...", "displayName": "홍길동", "role": "USER", ... } }
```
로그인 안 했으면:
```json
{ "user": null }
```
- 앱을 처음 열 때 이 API로 로그인 여부를 확인하면 됩니다.
- 이용 제한 회원도 여기서는 `accountStatus: "RESTRICTED"`로 조회됩니다. (화면에 안내를 띄우는 용도)

### 4-6. 내 정보 조회·수정
```
GET   /api/v1/me
PATCH /api/v1/me   { "displayName": "새 이름", "phone": "010-9999-8888" }
```
- 응답은 `user` 객체와 같은 형식입니다. (`{ user: ... }`로 감싸지 않음 – API 명세 API-12/13 형식)
- 로그인 안 했으면 `401`, 이용 제한 회원이면 `403 ACCOUNT_RESTRICTED`.
- `email`을 다른 값으로 보내면 `400` + `fieldErrors.email` "이메일(로그인 아이디)은 변경할 수 없습니다."
- 전화번호를 빈 값으로 보내면 "미등록"(null)으로 저장됩니다.

## 5. 보안 처리 정리

| 위협 | 대응 |
|---|---|
| DB 유출 시 비밀번호 노출 | Node 내장 **scrypt** 해시 + 회원별 무작위 salt로만 저장 |
| DB 유출 시 세션 탈취 | 쿠키 토큰 원본은 저장하지 않고 **SHA-256 해시**만 저장 |
| 자바스크립트로 쿠키 탈취(XSS) | 쿠키를 **HttpOnly**로 설정 |
| 다른 사이트에서 몰래 요청(CSRF) | 쿠키 **SameSite=Lax** + 서버가 **Origin 검사** (등록된 프론트 주소가 아니면 POST/PATCH/DELETE 거부) |
| 비밀번호 무작위 대입 | 로그인 **15분 10회** 제한 (IP 기준) |
| 가입 여부 알아내기 | 없는 이메일·틀린 비밀번호의 **응답 메시지와 처리 시간을 동일**하게 |
| 세션 고정 공격 | 로그인할 때 기존 세션을 끊고 **새 세션** 발급 |
| 관리자 권한 사칭 | 가입 요청의 role 무시, 권한은 매 요청 DB의 회원 정보로 판단 |

## 6. 사용한 SQL (보고서 "주요 SQL 설명"용)

### 회원가입 – 회원과 약관 동의를 하나의 트랜잭션으로 저장
```sql
START TRANSACTION;
INSERT INTO `user` (id, username, display_name, email, phone, birth_date, role, password_hash)
VALUES (?, ?, ?, ?, ?, ?, 'USER', ?);
INSERT INTO user_consent (user_id, consent_type, consent_version)
VALUES (?, 'TERMS', ?), (?, 'PRIVACY', ?);
COMMIT;   -- 둘 중 하나라도 실패하면 ROLLBACK (회원만 생기고 동의 기록이 없는 상태 방지)
```
- 동시에 같은 이메일로 가입해도 `UNIQUE KEY uq_user_email`이 두 번째를 막고, 서버가 `409`로 바꿔 응답합니다.
- 테이블 콜레이션(`utf8mb4_0900_ai_ci`)이 대소문자를 구분하지 않아, `Member01`/`member01`도 UNIQUE로 막힙니다.

### 로그인 – 세션 생성 (만료 = 지금 + 2시간)
```sql
INSERT INTO auth_session (id, user_id, token_hash, user_agent, created_at, last_used_at, expires_at)
VALUES (?, ?, ?, ?, NOW(3), NOW(3), NOW(3) + INTERVAL 120 MINUTE);
```

### 매 요청 – 유효한 세션과 회원을 한 번에 조회 (JOIN)
```sql
SELECT s.id AS session_id,
       TIMESTAMPDIFF(SECOND, s.last_used_at, NOW(3)) AS idle_seconds,
       u.id, u.username, u.display_name, u.email, u.phone, u.birth_date,
       u.role, u.account_status, u.joined_at, u.version
  FROM auth_session s
  JOIN `user` u ON u.id = s.user_id
 WHERE s.token_hash = ?          -- 쿠키 토큰의 해시
   AND s.revoked_at IS NULL      -- 로그아웃되지 않음
   AND s.expires_at > NOW(3)     -- 만료되지 않음
   AND u.deleted_at IS NULL;     -- 탈퇴하지 않음
```

### 활동 중이면 만료 시각 연장 (1분에 한 번만 UPDATE)
```sql
UPDATE auth_session
   SET last_used_at = NOW(3), expires_at = NOW(3) + INTERVAL 120 MINUTE
 WHERE id = ? AND revoked_at IS NULL;
```

### 로그아웃 – 삭제하지 않고 폐기 시각만 기록 (이력 보존)
```sql
UPDATE auth_session SET revoked_at = NOW(3) WHERE token_hash = ? AND revoked_at IS NULL;
```

### 관련 테이블 제약 (schema.sql)
| 제약 | 의미 |
|---|---|
| `UNIQUE uq_user_email`, `uq_user_username` | 이메일·아이디 중복 금지 (대소문자 무시) |
| `CHECK ck_user_username` | 아이디 형식을 DB에서도 검사 (`REGEXP_LIKE`) |
| `CHECK ck_user_birth` | 1900년 이전 생년월일 금지 |
| `CHECK ck_user_withdrawn` | 탈퇴 상태와 탈퇴 시각이 항상 함께 존재 |
| `UNIQUE uq_session_token_hash` | 같은 세션 토큰 중복 불가 |
| `CHECK ck_session_expiry` | 만료 시각은 생성 시각보다 뒤 |

## 7. 파일 구성 (보고서 "주요 소스코드 설명"용)

| 파일 | 역할 |
|---|---|
| `src/app.js` | 서버 조립: 보안 헤더, CORS, 쿠키 파서, 세션 확인, `/api/v1` 라우터 연결 |
| `src/routes/auth.js` | 아이디 확인·회원가입·로그인·로그아웃·`/auth/me` API |
| `src/routes/me.js` | 내 정보 조회·수정 API |
| `src/auth/sessions.js` | 세션 생성·조회·연장·폐기 SQL, 쿠키 설정 |
| `src/auth/password.js` | 비밀번호 해시(scrypt)와 비교 |
| `src/auth/middleware.js` | 모든 요청의 세션 확인(`loadSession`), 로그인 필수(`requireAuth`), 역할 검사(`requireRole`), 출처 검사(`checkOrigin`) |
| `src/auth/validation.js` | 회원가입·로그인·정보 수정 입력 검사 (프론트와 같은 규칙) |
| `src/auth/userDto.js` | DB 행 → API 응답 변환 (비밀번호 해시 등 제외) |
| `test/auth.test.js` | 인증 자동 테스트 13개 (실제 MySQL 사용) |
| `test/helpers/testDb.js` | 테스트 전용 DB(`playon_test_<이름>`)를 스키마로 새로 만드는 도구 (로컬에서만 동작, 테스트 파일마다 별도 DB) |

다른 기능에서 "로그인한 사람만" / "관리자만"을 걸 때는 이렇게 씁니다:

```js
router.post('/programs', requireRole('CENTER_OPERATOR'), handler); // 운영자만
router.get('/me', requireAuth, handler);                            // 로그인한 누구나
// handler 안에서는 req.user 로 현재 회원 정보(id, role 등)를 사용
```

## 8. 확인 방법

### 자동 테스트
```bash
cd server
npm run db:up   # 로컬 MySQL이 켜져 있어야 DB 테스트가 실행됨
npm test
```
결과(1단계 완료 시점): **19개 통과** (서버 기본 6개 + 인증 13개). 2단계 이후 전체 개수는 각 단계 문서를 보세요. 확인하는 내용:
- 회원가입 저장, 약관 동의 2건, 비밀번호 해시 저장, role 주입 무시
- 입력 검증, 이메일·아이디 중복(대소문자 무시), 아이디 중복 확인
- 로그인 실패 메시지 동일, 쿠키 속성(HttpOnly·SameSite·만료일 없음), DB에 해시만 저장
- `/auth/me`, `/me` 조회·수정, 이메일 변경 거부
- 로그아웃 후 같은 쿠키로 접근 불가, 2시간 만료와 연장
- 이용 제한 회원 차단, 다른 출처 POST 차단, 로그인 횟수 제한

> 테스트는 개발용 DB(`playon`)가 아니라 **매번 새로 만드는 `playon_test_auth`** 같은 테스트 전용 DB에서 돌아가므로 개발 데이터를 건드리지 않습니다.
> 실수로 RDS에서 실행되지 않도록 `DB_HOST`가 `127.0.0.1`/`localhost`일 때만 실행됩니다.

### 직접 해 보기 (터미널)
```bash
B=http://localhost:4000/api/v1
O="Origin: http://localhost:5173"
J="Content-Type: application/json"

curl -s -X POST $B/auth/signup -H "$O" -H "$J" \
  -d '{"name":"데모","username":"demo01","email":"demo01@example.com","password":"demo-pass-1","phone":"010-1111-2222","birthDate":"2001-05-05","terms":true,"privacy":true}'
curl -s -c cookie.txt -X POST $B/auth/login -H "$O" -H "$J" -d '{"email":"demo01@example.com","password":"demo-pass-1"}'
curl -s -b cookie.txt $B/auth/me
curl -s -b cookie.txt -X POST $B/auth/logout -H "$O"
```

## 9. 프론트 연결 가이드 (5단계에서 연결 완료)

프론트의 아래 함수들을 실제 API 호출로 바꾸면 됩니다. 모든 요청에 **`credentials: 'include'`** 필수입니다.

| 프론트 파일 · 함수 | 호출할 API | 메모 |
|---|---|---|
| `Services/authApi.js` · `checkUsernameAvailability` | `GET /auth/username-availability` | `{ available }` |
| `Services/authApi.js` · `signup` | `POST /auth/signup` | 성공 후 **로그인 화면으로 이동** |
| `Hooks/useLoginPage.js` · `submit` | `POST /auth/login` | 성공 후 `sessionStore.refresh()` |
| `Services/sessionApi.js` · `getSession` | `GET /auth/me` | `user`가 null이면 비로그인 |
| `Services/sessionApi.js` · `logoutSession` | `POST /auth/logout` | |
| `Services/memberProfileApi.js` · `updateMemberProfile` | `PATCH /me` | 이메일 칸은 읽기 전용으로 |

예시:
```js
const API = 'http://localhost:4000/api/v1';

export async function getSession() {
  const res = await fetch(`${API}/auth/me`, { credentials: 'include' });
  if (!res.ok) throw new Error('세션을 확인하지 못했습니다.');
  return (await res.json()).user; // 비로그인이면 null
}

export async function login(email, password) {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json();
  if (!res.ok) throw Object.assign(new Error(body.error.message), body.error); // fieldErrors 포함
  return body.user;
}
```

- 서버 역할 값은 `USER` / `CENTER_OPERATOR` / `ADMIN`입니다. 프론트 `Utils/roles.js`가 이미 이 값을 해석합니다.
- 오류 표시는 `error.message`(전체 안내)와 `error.fieldErrors`(칸별 안내)를 사용하면 됩니다.

## 10. 남은 것 (2026-11-25 기준으로 상태 갱신)

| 항목 | 상태 |
|---|---|
| 카카오·구글 로그인 | ✅ 2단계에서 완료 |
| 비밀번호 찾기(재설정 메일) | ✅ 6단계에서 완료 ([06-password-reset.md](06-password-reset.md)) |
| 비밀번호 변경 | 없음 (프론트 화면이 없음. 비밀번호 찾기로 대신할 수 있음) |
| 회원 탈퇴 | 없음 (정책 미정) |
| 관리자 회원 목록·이용 제한 API | ✅ 4-6단계에서 완료 |
