# 2단계 – 카카오·구글 로그인

> **3줄 요약**
> 1. 카카오·구글 계정으로 로그인할 수 있습니다. 처음 오는 사람은 **별도 화면 없이 바로 가입 + 로그인**되고, 이후에는 바로 로그인됩니다.
> 2. 로그인 결과는 1단계와 **같은 세션 쿠키**로 유지되므로, 로그인 이후 기능(내 정보, 로그아웃 등)은 일반 로그인과 똑같이 동작합니다.
> 3. 같은 이메일이 이미 다른 방법(이메일 가입 / 다른 소셜)으로 가입돼 있으면 **계정을 합치지 않고 막은 뒤 안내**합니다.

---

## 1. 무엇을 만들었나

| 기능 | API |
|---|---|
| 카카오/구글 로그인 시작 (로그인 페이지로 이동) | `GET /api/v1/auth/social/{kakao\|google}/start` |
| 로그인 시작 주소만 받기 | `POST /api/v1/auth/social/{kakao\|google}/start` → `{ authorizationUrl }` |
| 카카오/구글이 돌려보내는 주소 (서버가 처리) | `GET /api/v1/auth/social/{kakao\|google}/callback` |

## 2. 먼저 알아 두면 좋은 개념: OAuth 로그인

"카카오로 로그인"은 **OAuth 2.0 (Authorization Code 방식)** 이라는 표준 절차를 따릅니다.

1. 우리 서버가 사용자를 **카카오 로그인 페이지로 보냅니다.**
2. 사용자가 카카오에서 로그인·동의하면, 카카오가 **일회용 코드(code)** 를 붙여 우리 서버로 돌려보냅니다.
3. 우리 서버가 그 코드와 **비밀 키(Client Secret)** 로 카카오에게 "이 사람 정보 주세요" 하고 요청합니다.
4. 받은 정보(카카오 고유 번호, 이메일, 닉네임)로 우리 회원을 찾거나 새로 만듭니다.

비밀 키는 **서버에만** 있고 브라우저로는 절대 보내지 않습니다. 그래서 프론트가 아니라 서버가 이 과정을 처리합니다.

### 전체 흐름

```mermaid
sequenceDiagram
  participant B as 브라우저
  participant S as 우리 서버
  participant K as 카카오/구글
  B->>S: GET /auth/social/kakao/start
  S-->>B: 302 카카오 로그인 페이지로 (state 쿠키 발급)
  B->>K: 카카오 계정 로그인 + 정보 제공 동의 (카카오 화면)
  K-->>B: 302 우리 서버 callback으로 (?code&state)
  B->>S: GET /auth/social/kakao/callback
  S->>S: state 쿠키와 비교 (다른 사이트가 끼어든 요청 차단)
  S->>K: code + Client Secret → 토큰 → 사용자 정보
  alt 이미 연결된 계정
    S-->>B: 세션 쿠키 + 프론트 #/main 으로 이동
  else 처음 온 사람
    S->>S: 회원·소셜계정·약관동의 저장 (트랜잭션)
    S-->>B: 세션 쿠키 + 프론트 #/main 으로 이동
  else 문제 발생
    S-->>B: 프론트 #/login?socialError=코드 로 이동
  end
```

## 3. 팀에서 정한 규칙 (결정 사항)

| 질문 | 결정 |
|---|---|
| 처음 소셜 로그인한 사람의 가입 방식 | **바로 가입** (전화번호·생년월일은 비워 두고 나중에 입력) |
| 약관 동의 | **별도 동의 화면 없음.** 로그인 버튼 아래 안내 문구를 보고 시작한 것으로 보고, 가입할 때 약관·개인정보 동의를 DB에 기록 |
| 일반 가입 이메일과 같은 경우 | **막고 안내** ("이메일로 로그인해 주세요") |
| 카카오와 구글 이메일이 같은 경우 | **막고 안내** ("카카오로 로그인해 주세요") – 자동으로 합치지 않음 |
| 회원을 구분하는 기준 | 이메일이 아니라 **카카오 회원번호 / 구글 sub(고유 ID)** |
| 카카오 이메일 | 개인 개발자 **비즈 앱**으로 전환해 **필수 동의**로 받음 |

> **약관 동의 화면을 뺀 이유**: 프론트에 새 화면을 추가하기 어렵기 때문입니다. 개인정보(닉네임·이메일) 제공 동의는 카카오·구글이 자기 화면에서 이미 받고,
> 우리 서비스 약관은 로그인 화면의 안내 문구로 대신합니다. (일반 회원가입은 기존대로 체크박스로 동의를 받습니다.)

> **왜 이메일이 같아도 자동으로 합치지 않나요?**
> 다른 사람이 내 이메일로 소셜 계정을 만들었을 경우 내 계정에 들어올 수 있기 때문입니다. 프론트 문서(`client/AUTH_RECOVERY_SETUP.md`)의 "이메일만으로 계정 병합 금지" 규칙도 같습니다.

## 4. API 상세

### 4-1. 로그인 시작
프론트의 "카카오로 시작하기" 버튼은 **페이지 이동**으로 처리하면 됩니다. (fetch 아님)

```js
window.location.href = 'http://localhost:4000/api/v1/auth/social/kakao/start';
// 구글: .../auth/social/google/start
```

- 서버가 카카오/구글 로그인 페이지로 보내면서 `state` 값을 **서명된 쿠키**(10분)로 저장합니다.
- 키가 설정돼 있지 않으면 `503 SOCIAL_NOT_CONFIGURED`.

### 4-2. callback 처리 결과 (서버가 프론트로 이동시킴)

| 상황 | 이동하는 프론트 주소 |
|---|---|
| 로그인 성공 (기존 회원, 또는 처음 와서 방금 가입) | `#/main` (세션 쿠키 발급됨) |
| 실패 | `#/login?socialError=코드` (아래 표) |

| socialError | 의미 | 화면 안내 예시 |
|---|---|---|
| `CANCELLED` | 사용자가 카카오/구글 화면에서 취소 | 로그인이 취소되었습니다. |
| `STATE_MISMATCH` | 시간이 너무 지났거나 잘못된 요청 | 로그인을 처음부터 다시 시도해 주세요. |
| `PROVIDER_ERROR` | 카카오/구글과 통신 실패 | 잠시 후 다시 시도해 주세요. |
| `EMAIL_REQUIRED` | 이메일 제공에 동의하지 않았거나 인증되지 않은 이메일 | 이메일 제공에 동의해야 가입할 수 있습니다. |
| `EMAIL_IN_USE` + `method=password` | 이메일로 가입된 계정이 있음 | 이미 가입된 이메일입니다. 이메일로 로그인해 주세요. |
| `EMAIL_IN_USE` + `method=kakao`/`google` | 다른 소셜로 가입된 계정이 있음 | 이미 카카오(구글)로 가입된 이메일입니다. |
| `ACCOUNT_RESTRICTED` | 이용 제한된 회원 | 이용이 제한된 계정입니다. |
| `ACCOUNT_UNAVAILABLE` | 탈퇴한 회원 | 사용할 수 없는 계정입니다. |
| `NOT_CONFIGURED` | 서버 키 미설정 | 현재 이용할 수 없습니다. |

### 4-3. 소셜 가입 회원의 정보
| 항목 | 값 |
|---|---|
| 이름(displayName) | 카카오 닉네임 / 구글 이름 (없으면 "회원") |
| 이메일 | 카카오·구글 이메일 (인증된 이메일만) |
| 아이디(username), 비밀번호 | 없음 (null) – 이메일+비밀번호 로그인은 불가, 소셜 로그인만 사용 |
| 전화번호, 생년월일 | 없음 – 마이페이지 정보 수정(`PATCH /me`)에서 이름·전화번호 입력 가능 |
| 역할 | USER |

## 5. 보안 처리 정리

| 위협 | 대응 |
|---|---|
| 비밀 키 노출 | Client Secret은 서버 `.env`에만, 브라우저로 가는 주소에는 포함되지 않음 (테스트로 확인) |
| 다른 사이트가 로그인 과정에 끼어들기(CSRF) | 무작위 **state** 값을 **서명된 쿠키**(`COOKIE_SECRET`)에 저장하고 돌아왔을 때 비교. 쿠키를 조작하면 무효 (테스트로 확인) |
| 일회용 코드 가로채기 | 구글은 **PKCE**(code_challenge S256) 추가 사용 |
| 남의 이메일로 계정 탈취 | 이메일이 아니라 **카카오/구글 고유 ID**로 회원 식별, 같은 이메일 자동 병합 금지 |
| 인증 안 된 이메일 | 카카오 `is_email_verified`, 구글 `email_verified`가 true일 때만 가입 |
| 토큰 유출 | 카카오/구글 access token은 사용자 정보 조회에만 쓰고 **저장·로그 기록 안 함** |
| 같은 계정으로 동시에 두 번 로그인 | DB의 UNIQUE 제약이 두 번째 가입을 막고, 서버는 먼저 만들어진 회원으로 로그인 |

## 6. 사용한 SQL (보고서용)

### 이미 연결된 소셜 계정인지 확인 (JOIN)
```sql
SELECT u.id, u.account_status, u.deleted_at
  FROM user_social_account sa
  JOIN `user` u ON u.id = sa.user_id
 WHERE sa.provider = 'KAKAO'
   AND sa.provider_user_id = ?     -- 카카오 회원번호 / 구글 sub
   AND sa.unlinked_at IS NULL;
```

### 이 이메일이 어떤 방법으로 가입돼 있는지 (LEFT JOIN + GROUP_CONCAT)
```sql
SELECT u.password_hash IS NOT NULL AS has_password,       -- 1이면 이메일 가입
       GROUP_CONCAT(LOWER(sa.provider)) AS providers       -- 'kakao', 'google' ...
  FROM `user` u
  LEFT JOIN user_social_account sa ON sa.user_id = u.id AND sa.unlinked_at IS NULL
 WHERE u.email = ?
 GROUP BY u.id, u.password_hash;
```

### 처음 온 사람 가입 – 3개 테이블을 하나의 트랜잭션으로
```sql
START TRANSACTION;
INSERT INTO `user` (id, display_name, email, email_verified_at, role)
VALUES (?, ?, ?, NOW(3), 'USER');                 -- 비밀번호 없음(password_hash NULL), 아이디 없음
INSERT INTO user_social_account (id, user_id, provider, provider_user_id, provider_email)
VALUES (?, ?, 'KAKAO', ?, ?);
INSERT INTO user_consent (user_id, consent_type, consent_version)
VALUES (?, 'TERMS', ?), (?, 'PRIVACY', ?);         -- 로그인 화면 안내 문구 기준 동의 기록
COMMIT;
```
- `user_social_account`의 `UNIQUE (provider, provider_user_id)` 제약 때문에 같은 카카오 계정으로 두 번 가입할 수 없습니다.
- 이후 로그인 세션 생성은 1단계와 같은 SQL을 사용합니다.

## 7. 파일 구성

| 파일 | 역할 |
|---|---|
| `src/auth/social/providers.js` | 카카오·구글 주소/키 설정, 로그인 페이지 주소 생성(state·PKCE), code→토큰→사용자 정보 조회 |
| `src/routes/social.js` | start / callback API, 기존 회원 확인, 이메일 중복 판단, 가입 트랜잭션 |
| `src/auth/sessions.js` | `startLoginSession` – 일반 로그인과 소셜 로그인이 같은 방식으로 세션 발급 |
| `src/config.js` | `.env`의 카카오·구글 키, `CLIENT_URL`, `COOKIE_SECRET` 읽기 |
| `test/social.test.js` | 소셜 로그인 테스트 13개 (가짜 카카오·구글 서버 + 실제 MySQL) |

새 환경변수 (`server/.env`):

| 변수 | 설명 |
|---|---|
| `COOKIE_SECRET` | 서명 쿠키용 긴 무작위 문자열 (각자 PC에서 생성, 공유 불필요) |
| `CLIENT_URL` | 로그인 후 돌아갈 프론트 주소 (기본 `http://localhost:5173`) |
| `KAKAO_REST_API_KEY`, `KAKAO_CLIENT_SECRET`, `KAKAO_REDIRECT_URI` | 카카오 로그인 키 |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | 구글 로그인 키 |

## 8. 확인 결과

### 자동 테스트 – 전체 32개 통과 (소셜 13개)
실제 카카오·구글 서버 대신 **가짜 응답**을 쓰고, DB는 실제 MySQL(`playon_test_social`)을 씁니다.
- 시작 주소: client_id·redirect_uri·state 포함, 시크릿 미포함, 구글 PKCE·scope
- 처음 온 사람: 바로 가입 + 로그인 후 `#/main`, 회원·소셜계정·약관 동의 3개 테이블 저장
- 닉네임이 없으면 이름 "회원"
- 다시 로그인: 같은 회원으로 로그인, 회원이 새로 생기지 않음
- 이메일 중복: 이메일 가입자(`method=password`), 다른 소셜 가입자(`method=kakao`) 모두 차단
- 실패: 취소, state 위조, 미인증 이메일, 토큰 발급 실패, 이용 제한 회원
- state 쿠키를 조작하면 거부되고 가입되지 않음
- 토큰 요청에만 client_secret 사용, 구글 code_verifier 포함

### 실제 키로 확인
서버를 실제 `.env` 키로 실행해 시작 주소를 열어 봤습니다.

| | 결과 |
|---|---|
| 카카오 | 카카오 계정 로그인 화면(`accounts.kakao.com/login`)으로 정상 이동 – `KOE006`(Redirect URI 불일치) 오류 없음 |
| 구글 | 구글 계정 선택 화면(`accounts.google.com/v3/signin`)으로 정상 이동 – `redirect_uri_mismatch` 오류 없음 |

> ⚠️ **아직 확인하지 못한 것**: 실제 카카오·구글 계정으로 로그인해서 메인 화면까지 가는 전체 과정.
> 프론트가 서버 세션을 읽도록 연결한 뒤(5단계) 실제 계정으로 확인할 예정입니다.

## 9. 프론트에서 해야 할 일 (5단계에서 연결 완료)

새 화면은 필요 없습니다.

| 작업 | 내용 |
|---|---|
| 로그인 화면 버튼 | `Hooks/useSocialLogin.js`의 `start(provider)` → `window.location.href = API + '/auth/social/' + provider + '/start'` |
| 로그인 화면 안내 문구 (1줄) | 카카오·구글 버튼 아래: "카카오·구글로 시작하면 PLAYON 이용약관 및 개인정보 처리방침에 동의한 것으로 봅니다." (약관·처리방침 페이지 링크) |
| 로그인 화면 오류 표시 | 주소의 `?socialError=` 값을 읽어 위 4-2 표의 안내 문구 표시 |
| 로그인 후 처리 | `#/main` 도착 시 1단계와 같이 `GET /auth/me`로 세션 확인 (`sessionApi.getSession`) |

## 10. 배포·제출 때 주의할 점

- 서버 주소가 `localhost:4000`이 아니게 되면(예: EC2), **카카오·구글 콘솔에 새 Redirect URI를 추가**하고 `.env`의 `*_REDIRECT_URI`, `CLIENT_URL`, `CLIENT_ORIGIN`도 바꿔야 합니다.
- 구글은 `openid email profile`만 쓰므로 "테스트" 상태에서도 테스트 사용자 등록 없이 로그인할 수 있습니다.
- 카카오 비즈 앱 전환은 백엔드 담당 계정에서 했습니다. 키를 재발급하면 서버 `.env`도 바꿔야 합니다.
