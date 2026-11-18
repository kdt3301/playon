# PLAYON API 명세 제안

기준: 2026-11-16. 이 문서의 모든 HTTP Method·URL·요청/응답은 **백엔드 협의용 제안이며 실제 구현된 서버 API가 아니다.** 현재 로컬 서비스 함수와 대응 위치를 확인해 작성했다.

[인수인계 개요](PLAYON_BACKEND_HANDOFF.md) · [권한](PLAYON_ROLE_MATRIX.md) · [DB](PLAYON_DB_REQUIREMENTS.md)

## 공통 계약 제안

- 인증 방식(쿠키 세션/토큰), refresh, CORS, CSRF, 페이지네이션, 오류 포맷은 합의 필요. 브라우저에 client secret/admin key를 넣지 않는다.
- 아래 샘플의 items/total 또는 user 래퍼는 제안이다. 현재 함수는 행/배열/화면 모델을 직접 반환하므로 Services에서 응답을 변환해야 한다. 서버 응답에 isMock/isLegacyFixture를 운영 데이터처럼 추가하지 않는다.
- 각 URL의 id/key는 비밀이 아니다. 회원 ID/actorId/role/정원/요금/표시번호/승인자/시각은 서버가 결정한다. 날짜는 한국 업무 날짜, 시각은 오프셋이 있는 ISO로 합의한다.
- 변경 요청의 version/Idempotency-Key는 동시성·중복 클릭 제안이며 현재 Mock HTTP 계약이 아니다. 검증/권한/정원/시간 충돌/상태 검사는 서버 트랜잭션에서 다시 수행한다.
- 공통 오류 제안: 400 VALIDATION_FAILED, 401 UNAUTHENTICATED, 403 FORBIDDEN, 404 NOT_FOUND, 409 CONFLICT/STALE_VERSION/CAPACITY_EXCEEDED/BOOKING_CONFLICT, 422 OUTSIDE_WINDOW/CENTER_INACTIVE, 429 RATE_LIMITED, 500 INTERNAL_ERROR. 원본 오류/비밀번호/토큰을 응답·로그로 노출하지 않는다.
- 오류 본문 예: `{"error":{"code":"BOOKING_CONFLICT","message":"선택한 시간을 예약할 수 없습니다.","fieldErrors":{},"requestId":"서버 추적 ID"}}`. 로그인/메일 요청은 계정 존재 여부 노출 방지 정책을 적용한다.
- 일반회원은 본인 데이터, 운영자는 본인 승인 센터, 관리자는 정책상 허용된 감독/시설 운영만 가능하다. 일반회원의 과거 승인 센터 소유 예외는 역할 매트릭스 차이표 참조.

## API-01. 인증 — 로그인

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 로그인.
- Method / 권장 URL: **POST** `/api/v1/auth/login`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: 없음.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Hooks/useLoginPage.js — submit (현재 안내만, 실제 호출 경계 신규 필요).
- 업무 규칙: 실제 세션/쿠키 방식 대 토큰 방식 미확정. 클라이언트 비밀키 금지..

요청 본문 예시:
```json
{
  "email": "member@example.invalid",
  "password": "<입력값, 로그 금지>"
}
```

응답 본문 예시(제안):

```json
{
  "user": {
    "id": "u1",
    "displayName": "회원",
    "email": "member@example.invalid",
    "phone": null,
    "role": "USER",
    "joinedAt": "2026-11-01",
    "accountStatus": "ACTIVE"
  }
}
```

## API-02. 인증 — 로그아웃

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 로그아웃.
- Method / 권장 URL: **POST** `/api/v1/auth/logout`.
- 인증: 필요 / 허용 범위: 로그인 회원 전체.
- 요청 파라미터: 없음.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/sessionApi.js — logoutSession.

요청 본문 예시:
```json
{}
```

응답 본문 예시(제안):

```json
{
  "success": true
}
```

## API-03. 인증 — 현재 사용자

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 현재 사용자.
- Method / 권장 URL: **GET** `/api/v1/auth/me`.
- 인증: 필요 / 허용 범위: 로그인 회원 전체.
- 요청 파라미터: 없음.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/sessionApi.js — getSession.
- 업무 규칙: 401과 익명 null의 계약을 합의하여 세션 스토어 어댑터에서 변환..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "user": {
    "id": "u1",
    "displayName": "회원",
    "email": "member@example.invalid",
    "phone": null,
    "role": "USER",
    "joinedAt": "2026-11-01",
    "accountStatus": "ACTIVE"
  }
}
```

## API-04. 인증 — 인증 갱신

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 인증 갱신.
- Method / 권장 URL: **POST** `/api/v1/auth/refresh`.
- 인증: 필요 / 허용 범위: 로그인 회원 전체.
- 요청 파라미터: 없음.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: 현재 갱신 호출 함수 없음 — 신규 경계 필요.
- 업무 규칙: 갱신 수단/만료·재시도 정책과 CSRF 적용은 인증 방식 결정 후 확정..

요청 본문 예시:
```json
{}
```

응답 본문 예시(제안):

```json
{
  "user": {
    "id": "u1",
    "displayName": "회원",
    "email": "member@example.invalid",
    "phone": null,
    "role": "USER",
    "joinedAt": "2026-11-01",
    "accountStatus": "ACTIVE"
  }
}
```

## API-05. 인증 — 비밀번호 변경

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 비밀번호 변경.
- Method / 권장 URL: **PATCH** `/api/v1/me/password`.
- 인증: 필요 / 허용 범위: 로그인 회원 전체.
- 요청 파라미터: 없음.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: 현재 본인 비밀번호 변경 호출 함수 없음.
- 업무 규칙: 최근 인증/해시 저장/기존 세션 폐기 정책 필요..

요청 본문 예시:
```json
{
  "currentPassword": "<로그 금지>",
  "newPassword": "<로그 금지>"
}
```

응답 본문 예시(제안):

```json
{
  "success": true
}
```

## API-06. 인증 — 회원가입

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 회원가입.
- Method / 권장 URL: **POST** `/api/v1/auth/signup`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: 없음.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/authApi.js — signup.
- 업무 규칙: username 필드는 현재 폼에 있지만 로그인은 email이다. 실제 식별자/중복 정책 협의..

요청 본문 예시:
```json
{
  "name": "회원",
  "username": "member01",
  "email": "member@example.invalid",
  "password": "<로그 금지>",
  "phone": "010-0000-0000",
  "birthDate": "2000-01-01",
  "terms": true,
  "privacy": true
}
```

응답 본문 예시(제안):

```json
{
  "user": {
    "id": "u1",
    "displayName": "회원",
    "email": "member@example.invalid",
    "phone": null,
    "role": "USER",
    "joinedAt": "2026-11-01",
    "accountStatus": "ACTIVE"
  }
}
```

## API-07. 인증 — 아이디 중복 확인

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 아이디 중복 확인.
- Method / 권장 URL: **GET** `/api/v1/auth/username-availability`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: query username.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/authApi.js — checkUsernameAvailability.
- 업무 규칙: 속도 제한 및 과도한 계정 열거 방지..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "available": true
}
```

## API-08. 인증 — 비밀번호 재설정 메일 요청

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 비밀번호 재설정 메일 요청.
- Method / 권장 URL: **POST** `/api/v1/auth/password-reset-requests`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: 없음.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/accountRecoveryApi.js — requestPasswordResetEmail.
- 업무 규칙: 계정 존재 여부와 무관한 동일 응답, 속도 제한..

요청 본문 예시:
```json
{
  "email": "member@example.invalid"
}
```

응답 본문 예시(제안):

```json
{
  "message": "가입된 이메일이라면 안내 메일이 발송됩니다."
}
```

## API-09. 인증 — 재설정 링크 검증

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 재설정 링크 검증.
- Method / 권장 URL: **POST** `/api/v1/auth/password-reset-validation`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: 없음.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/accountRecoveryApi.js — validatePasswordResetToken.
- 업무 규칙: 토큰은 저장/로그 금지, invalid/expired 구분 협의..

요청 본문 예시:
```json
{
  "token": "<일회용 토큰, 로그 금지>"
}
```

응답 본문 예시(제안):

```json
{
  "status": "valid"
}
```

## API-10. 인증 — 비밀번호 재설정

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 비밀번호 재설정.
- Method / 권장 URL: **POST** `/api/v1/auth/password-resets`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: 없음.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/accountRecoveryApi.js — resetPassword.
- 업무 규칙: 검증·변경·토큰 무효화를 단일 트랜잭션으로 처리..

요청 본문 예시:
```json
{
  "token": "<로그 금지>",
  "newPassword": "<로그 금지>"
}
```

응답 본문 예시(제안):

```json
{
  "success": true
}
```

## API-11. 인증 — 소셜 인증 시작

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 소셜 인증 시작.
- Method / 권장 URL: **POST** `/api/v1/auth/social/{provider}/start`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: path provider=kakao|google.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/accountRecoveryApi.js — startSocialLogin.
- 업무 규칙: OAuth/OIDC 흐름 미확정. callback URL/PKCE/state/nonce/계정 연결은 별도 협의; 현재 SDK·리다이렉트 없음..

요청 본문 예시:
```json
{}
```

응답 본문 예시(제안):

```json
{
  "authorizationUrl": "<서버가 생성하는 승인 URL>"
}
```

## API-12. 회원 — 본인 프로필 조회

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 본인 프로필 조회.
- Method / 권장 URL: **GET** `/api/v1/me`.
- 인증: 필요 / 허용 범위: 일반회원 본인.
- 요청 파라미터: 없음.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/sessionApi.js — getSession; Components/MemberProfile/MemberProfile.jsx.

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "id": "u1",
  "displayName": "회원",
  "email": "member@example.invalid",
  "phone": null,
  "role": "USER",
  "joinedAt": "2026-11-01",
  "accountStatus": "ACTIVE"
}
```

## API-13. 회원 — 본인 프로필 수정

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 본인 프로필 수정.
- Method / 권장 URL: **PATCH** `/api/v1/me`.
- 인증: 필요 / 허용 범위: 일반회원 본인.
- 요청 파라미터: 없음.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/memberProfileApi.js — updateMemberProfile.
- 업무 규칙: 현재 Mock에서는 연락 이메일만 변경. 실제 로그인 이메일 변경은 중복 확인/재인증/세션 정책 별도..

요청 본문 예시:
```json
{
  "displayName": "회원",
  "email": "contact@example.invalid",
  "phone": null
}
```

응답 본문 예시(제안):

```json
{
  "id": "u1",
  "displayName": "회원",
  "email": "member@example.invalid",
  "phone": null,
  "role": "USER",
  "joinedAt": "2026-11-01",
  "accountStatus": "ACTIVE"
}
```

## API-14. 회원 — 회원 목록·역할

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 회원 목록·역할.
- Method / 권장 URL: **GET** `/api/v1/admin/members`.
- 인증: 필요 / 허용 범위: ADMIN.
- 요청 파라미터: query search,role,page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/adminApi.js — getAdminMockMembers.

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "u1",
      "displayName": "회원",
      "role": "USER",
      "maskedEmail": "m***@example.invalid",
      "accountStatus": "ACTIVE"
    }
  ],
  "total": 1
}
```

## API-15. 회원 — 회원 제한·해제

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 회원 제한·해제.
- Method / 권장 URL: **PATCH** `/api/v1/admin/members/{id}/restriction`.
- 인증: 필요 / 허용 범위: ADMIN.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/governanceApi.js — moderateMember.
- 업무 규칙: 서버에서 모든 API/세션에 적용, 관리자 자기 제한 정책 협의..

요청 본문 예시:
```json
{
  "restricted": true,
  "reason": "처리 사유"
}
```

응답 본문 예시(제안):

```json
{
  "id": "u1",
  "restricted": true
}
```

## API-16. 센터 — 공개 센터 목록

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 공개 센터 목록.
- Method / 권장 URL: **GET** `/api/v1/centers`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: query search,sport,latitude,longitude,radiusKm,page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/centerApi.js — getCenters; centerApplicationApi.getApprovedCenters.
- 업무 규칙: 공개 승인/소프트 삭제/중지 필터. 위치 검색은 로그인+위치 동의 정책; 현재 Haversine 프론트 계산..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "c1",
      "name": "센터",
      "region": "경기도 안양시",
      "address": "주소",
      "latitude": null,
      "longitude": null,
      "sports": [
        "헬스"
      ],
      "operatingHours": "09:00~21:00",
      "weekdayHours": null,
      "weekendHours": null,
      "holidays": null,
      "approvalStatus": "APPROVED",
      "imageId": null,
      "staticMapImage": null
    }
  ],
  "total": 1
}
```

## API-17. 센터 — 공개 센터 상세

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 공개 센터 상세.
- Method / 권장 URL: **GET** `/api/v1/centers/{id}`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: path id.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/centerApplicationApi.js — getCenterById.

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "id": "c1",
  "name": "센터",
  "region": "경기도 안양시",
  "address": "주소",
  "latitude": null,
  "longitude": null,
  "sports": [
    "헬스"
  ],
  "operatingHours": "09:00~21:00",
  "weekdayHours": null,
  "weekendHours": null,
  "holidays": null,
  "approvalStatus": "APPROVED",
  "imageId": null,
  "staticMapImage": null
}
```

## API-18. 센터 — 센터 등록 신청

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 센터 등록 신청.
- Method / 권장 URL: **POST** `/api/v1/center-applications`.
- 인증: 필요 / 허용 범위: USER 또는 CENTER_OPERATOR.
- 요청 파라미터: 없음.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/centerApplicationApi.js — submitCenterApplication.
- 업무 규칙: 좌표/사업자/소유권은 서버 검증; 즉시 공개하지 않음..

요청 본문 예시:
```json
{
  "name": "센터",
  "representative": "담당자",
  "contact": "010-0000-0000",
  "address": "주소",
  "detailAddress": "1층",
  "description": "소개",
  "sports": [
    "헬스"
  ],
  "operatingHours": "09:00~21:00",
  "facilities": "시설 안내",
  "imageId": "i1",
  "latitude": null,
  "longitude": null
}
```

응답 본문 예시(제안):

```json
{
  "id": "ca1",
  "approvalStatus": "PENDING"
}
```

## API-19. 센터 — 본인 센터 신청 목록

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 본인 센터 신청 목록.
- Method / 권장 URL: **GET** `/api/v1/me/center-applications`.
- 인증: 필요 / 허용 범위: USER 또는 CENTER_OPERATOR 본인.
- 요청 파라미터: query page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/centerApplicationApi.js — getMyCenterApplications.

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "ca1",
      "name": "센터",
      "approvalStatus": "PENDING"
    }
  ],
  "total": 1
}
```

## API-20. 센터 — 센터 정보 수정

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 센터 정보 수정.
- Method / 권장 URL: **PATCH** `/api/v1/centers/{id}`.
- 인증: 필요 / 허용 범위: CENTER_OPERATOR 본인 센터 (검토 필요).
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/centerApi.js — manageCenter (미연결, 편집 UI 미구현).
- 업무 규칙: 수정 시 재심사 대상 필드/기존 예약 영향은 협의 필요..

요청 본문 예시:
```json
{
  "description": "수정 소개",
  "operatingHours": "09:00~21:00",
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "id": "c1",
  "name": "센터",
  "region": "경기도 안양시",
  "address": "주소",
  "latitude": null,
  "longitude": null,
  "sports": [
    "헬스"
  ],
  "operatingHours": "09:00~21:00",
  "weekdayHours": null,
  "weekendHours": null,
  "holidays": null,
  "approvalStatus": "APPROVED",
  "imageId": null,
  "staticMapImage": null
}
```

## API-21. 센터 — 신규 센터 심사 목록

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 신규 센터 심사 목록.
- Method / 권장 URL: **GET** `/api/v1/admin/center-applications`.
- 인증: 필요 / 허용 범위: ADMIN.
- 요청 파라미터: query status,page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: centerApplicationApi.centerApplicationStore.getSnapshot — AdminPage.

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "ca1",
      "approvalStatus": "PENDING"
    }
  ],
  "total": 1
}
```

## API-22. 센터 — 신규 센터 승인·반려·보류

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 신규 센터 승인·반려·보류.
- Method / 권장 URL: **POST** `/api/v1/admin/center-applications/{id}/reviews`.
- 인증: 필요 / 허용 범위: ADMIN.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/centerApplicationApi.js — reviewCenterApplication.
- 업무 규칙: 센터 승인과 운영자 멤버십/역할 부여를 함께 설계..

요청 본문 예시:
```json
{
  "status": "APPROVED",
  "reason": "심사 사유",
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "id": "ca1",
  "approvalStatus": "APPROVED"
}
```

## API-23. 센터 — 센터 운영 중지·재개

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 센터 운영 중지·재개.
- Method / 권장 URL: **PATCH** `/api/v1/admin/centers/{id}/operation`.
- 인증: 필요 / 허용 범위: ADMIN.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/governanceApi.js — moderateCenter; centerApplicationApi.setCenterOperatingStatus.
- 업무 규칙: 개별 콘텐츠 강제 제한 해제와 별개..

요청 본문 예시:
```json
{
  "suspended": true,
  "reason": "운영 조치",
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "id": "c1",
  "suspended": true
}
```

## API-24. 프로그램 — 공개 프로그램 목록·인기

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 공개 프로그램 목록·인기.
- Method / 권장 URL: **GET** `/api/v1/programs`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: query search,sport,centerId,sort,page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/programApi.js — getPrograms, getPopularPrograms.
- 업무 규칙: popular는 유효 신청 수/최근 유효 신청/ID 순 TOP3..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "p1",
      "centerId": "c1",
      "centerName": "센터",
      "name": "프로그램",
      "sport": "헬스",
      "description": "설명",
      "imageId": "i1",
      "imageUrl": "https://media.example.invalid/i1",
      "fee": 10000,
      "startDate": "2026-12-01",
      "endDate": "2026-12-31",
      "weekdays": [
        1,
        3
      ],
      "startTime": "10:00",
      "endTime": "11:00",
      "capacity": 10,
      "applicationStart": "2026-11-16T00:00:00+09:00",
      "applicationEnd": "2026-11-30T23:59:00+09:00",
      "applicationType": "direct",
      "managementStatus": "ACTIVE",
      "publicVisible": true,
      "applicantCount": 0,
      "remainingSeats": 10,
      "canApply": true,
      "applicationStatus": "신청 가능",
      "firstSessionDate": "2026-12-02",
      "nextSessionDate": "2026-12-02"
    }
  ],
  "total": 1
}
```

## API-25. 프로그램 — 공개 프로그램 상세

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 공개 프로그램 상세.
- Method / 권장 URL: **GET** `/api/v1/programs/{id}`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: path id.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/programApi.js — getProgram.
- 업무 규칙: 비공개 직접 URL에서도 신청 불가..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "id": "p1",
  "centerId": "c1",
  "centerName": "센터",
  "name": "프로그램",
  "sport": "헬스",
  "description": "설명",
  "imageId": "i1",
  "imageUrl": "https://media.example.invalid/i1",
  "fee": 10000,
  "startDate": "2026-12-01",
  "endDate": "2026-12-31",
  "weekdays": [
    1,
    3
  ],
  "startTime": "10:00",
  "endTime": "11:00",
  "capacity": 10,
  "applicationStart": "2026-11-16T00:00:00+09:00",
  "applicationEnd": "2026-11-30T23:59:00+09:00",
  "applicationType": "direct",
  "managementStatus": "ACTIVE",
  "publicVisible": true,
  "applicantCount": 0,
  "remainingSeats": 10,
  "canApply": true,
  "applicationStatus": "신청 가능",
  "firstSessionDate": "2026-12-02",
  "nextSessionDate": "2026-12-02"
}
```

## API-26. 프로그램 — 운영자 프로그램 목록

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 운영자 프로그램 목록.
- Method / 권장 URL: **GET** `/api/v1/operator/programs`.
- 인증: 필요 / 허용 범위: CENTER_OPERATOR 본인 센터.
- 요청 파라미터: query centerId,search,page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: programState.programStore.getOwnedPrograms — useProgramData.

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "p1",
      "centerId": "c1",
      "centerName": "센터",
      "name": "프로그램",
      "sport": "헬스",
      "description": "설명",
      "imageId": "i1",
      "imageUrl": "https://media.example.invalid/i1",
      "fee": 10000,
      "startDate": "2026-12-01",
      "endDate": "2026-12-31",
      "weekdays": [
        1,
        3
      ],
      "startTime": "10:00",
      "endTime": "11:00",
      "capacity": 10,
      "applicationStart": "2026-11-16T00:00:00+09:00",
      "applicationEnd": "2026-11-30T23:59:00+09:00",
      "applicationType": "direct",
      "managementStatus": "ACTIVE",
      "publicVisible": true,
      "applicantCount": 0,
      "remainingSeats": 10,
      "canApply": true,
      "applicationStatus": "신청 가능",
      "firstSessionDate": "2026-12-02",
      "nextSessionDate": "2026-12-02"
    }
  ],
  "total": 1
}
```

## API-27. 프로그램 — 프로그램 등록

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 프로그램 등록.
- Method / 권장 URL: **POST** `/api/v1/programs`.
- 인증: 필요 / 허용 범위: CENTER_OPERATOR 본인 승인 센터.
- 요청 파라미터: 없음.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/programApi.js — manageProgram.
- 업무 규칙: 서버가 작성자/공개 초기 상태/집계를 결정. UI values+file을 업로드 후 JSON으로 매핑..

요청 본문 예시:
```json
{
  "centerId": "c1",
  "name": "프로그램",
  "sport": "헬스",
  "description": "설명",
  "imageId": "i1",
  "fee": 10000,
  "startDate": "2026-12-01",
  "endDate": "2026-12-31",
  "weekdays": [
    1,
    3
  ],
  "startTime": "10:00",
  "endTime": "11:00",
  "capacity": 10,
  "applicationStart": "2026-11-16T00:00:00+09:00",
  "applicationEnd": "2026-11-30T23:59:00+09:00",
  "applicationType": "direct",
  "managementStatus": "ACTIVE"
}
```

응답 본문 예시(제안):

```json
{
  "id": "p1",
  "centerId": "c1",
  "centerName": "센터",
  "name": "프로그램",
  "sport": "헬스",
  "description": "설명",
  "imageId": "i1",
  "imageUrl": "https://media.example.invalid/i1",
  "fee": 10000,
  "startDate": "2026-12-01",
  "endDate": "2026-12-31",
  "weekdays": [
    1,
    3
  ],
  "startTime": "10:00",
  "endTime": "11:00",
  "capacity": 10,
  "applicationStart": "2026-11-16T00:00:00+09:00",
  "applicationEnd": "2026-11-30T23:59:00+09:00",
  "applicationType": "direct",
  "managementStatus": "ACTIVE",
  "publicVisible": true,
  "applicantCount": 0,
  "remainingSeats": 10,
  "canApply": true,
  "applicationStatus": "신청 가능",
  "firstSessionDate": "2026-12-02",
  "nextSessionDate": "2026-12-02"
}
```

## API-28. 프로그램 — 프로그램 수정

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 프로그램 수정.
- Method / 권장 URL: **PATCH** `/api/v1/programs/{id}`.
- 인증: 필요 / 허용 범위: CENTER_OPERATOR 본인 센터.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/programApi.js — manageProgram.
- 업무 규칙: 신청자가 있는 일정·정원·금액 변경 확인과 서버 정책 검증. 정원 하향 금지..

요청 본문 예시:
```json
{
  "name": "수정 프로그램",
  "applicationStart": "2026-11-17T00:00:00+09:00",
  "imageId": "i1",
  "capacity": 10,
  "changeAcknowledged": true,
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "id": "p1",
  "centerId": "c1",
  "centerName": "센터",
  "name": "프로그램",
  "sport": "헬스",
  "description": "설명",
  "imageId": "i1",
  "imageUrl": "https://media.example.invalid/i1",
  "fee": 10000,
  "startDate": "2026-12-01",
  "endDate": "2026-12-31",
  "weekdays": [
    1,
    3
  ],
  "startTime": "10:00",
  "endTime": "11:00",
  "capacity": 10,
  "applicationStart": "2026-11-16T00:00:00+09:00",
  "applicationEnd": "2026-11-30T23:59:00+09:00",
  "applicationType": "direct",
  "managementStatus": "ACTIVE",
  "publicVisible": true,
  "applicantCount": 0,
  "remainingSeats": 10,
  "canApply": true,
  "applicationStatus": "신청 가능",
  "firstSessionDate": "2026-12-02",
  "nextSessionDate": "2026-12-02"
}
```

## API-29. 프로그램 — 관리자 콘텐츠 감독 목록

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 관리자 콘텐츠 감독 목록.
- Method / 권장 URL: **GET** `/api/v1/admin/programs`.
- 인증: 필요 / 허용 범위: ADMIN.
- 요청 파라미터: query search,centerId,page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: programState.programStore.getSnapshot — ContentSupervision.
- 업무 규칙: 신청자 연락처를 이 응답에 포함하지 않음..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "p1",
      "centerId": "c1",
      "centerName": "센터",
      "name": "프로그램",
      "sport": "헬스",
      "description": "설명",
      "imageId": "i1",
      "imageUrl": "https://media.example.invalid/i1",
      "fee": 10000,
      "startDate": "2026-12-01",
      "endDate": "2026-12-31",
      "weekdays": [
        1,
        3
      ],
      "startTime": "10:00",
      "endTime": "11:00",
      "capacity": 10,
      "applicationStart": "2026-11-16T00:00:00+09:00",
      "applicationEnd": "2026-11-30T23:59:00+09:00",
      "applicationType": "direct",
      "managementStatus": "ACTIVE",
      "publicVisible": true,
      "applicantCount": 0,
      "remainingSeats": 10,
      "canApply": true,
      "applicationStatus": "신청 가능",
      "firstSessionDate": "2026-12-02",
      "nextSessionDate": "2026-12-02"
    }
  ],
  "total": 1
}
```

## API-30. 프로그램 — 프로그램 강제 제한·해제

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 프로그램 강제 제한·해제.
- Method / 권장 URL: **PATCH** `/api/v1/admin/programs/{id}/restriction`.
- 인증: 필요 / 허용 범위: ADMIN.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/governanceApi.js — moderateContent.
- 업무 규칙: 운영자 등록/수정 API와 분리..

요청 본문 예시:
```json
{
  "restricted": true,
  "reason": "정책 조치",
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "id": "p1",
  "publicVisible": false,
  "restricted": true
}
```

## API-31. 프로그램 — 수강 신청

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 수강 신청.
- Method / 권장 URL: **POST** `/api/v1/programs/{id}/applications`.
- 인증: 필요 / 허용 범위: USER 본인.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/programApi.js — applyProgram.
- 업무 규칙: 회원 ID/수강료/번호/집계를 클라이언트로부터 신뢰하지 않음..

요청 본문 예시:
```json
{
  "idempotencyKey": "<요청별 고유값>"
}
```

응답 본문 예시(제안):

```json
{
  "id": "e1",
  "programId": "p1",
  "memberId": "u1",
  "programName": "프로그램",
  "centerId": "c1",
  "centerName": "센터",
  "displayNumber": "C-20261116-0001",
  "status": "신청 완료",
  "enrollmentStatus": "APPLIED",
  "appliedAt": "2026-11-16T10:00:00+09:00",
  "cancelledAt": null
}
```

## API-32. 프로그램 — 수강 신청 취소

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 수강 신청 취소.
- Method / 권장 URL: **POST** `/api/v1/program-applications/{id}/cancel`.
- 인증: 필요 / 허용 범위: USER 본인.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/memberManagementApi.js — runMemberManagement: cancel-enrollment.
- 업무 규칙: 취소 이력/번호 유지, 환불 정책 미정..

요청 본문 예시:
```json
{
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "id": "e1",
  "programId": "p1",
  "memberId": "u1",
  "programName": "프로그램",
  "centerId": "c1",
  "centerName": "센터",
  "displayNumber": "C-20261116-0001",
  "status": "취소 완료",
  "enrollmentStatus": "CANCELLED",
  "appliedAt": "2026-11-16T10:00:00+09:00",
  "cancelledAt": "2026-11-16T10:10:00+09:00"
}
```

## API-33. 프로그램 — 신청자 조회

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 신청자 조회.
- Method / 권장 URL: **GET** `/api/v1/operator/programs/{id}/applications`.
- 인증: 필요 / 허용 범위: CENTER_OPERATOR 본인 센터.
- 요청 파라미터: path id; query status,page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/programApi.js — getOperatorApplicants.
- 업무 규칙: ADMIN의 개별 신청자 운영 실무 접근은 허용하지 않음..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "e1",
      "programId": "p1",
      "memberId": "u1",
      "programName": "프로그램",
      "centerId": "c1",
      "centerName": "센터",
      "displayNumber": "C-20261116-0001",
      "status": "신청 완료",
      "enrollmentStatus": "APPLIED",
      "appliedAt": "2026-11-16T10:00:00+09:00",
      "cancelledAt": null
    }
  ],
  "total": 1
}
```

## API-34. 회원내역 — 본인 신청·예약·상담 통합 조회

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 본인 신청·예약·상담 통합 조회.
- Method / 권장 URL: **GET** `/api/v1/me/reservations`.
- 인증: 필요 / 허용 범위: USER 본인.
- 요청 파라미터: query status=active|cancelled,kind,page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/reservationApi.js — getMyReservations; memberApi.getMemberDashboard.
- 업무 규칙: 페이지별 중복 데이터 생성 금지. 현재 hooks의 DEV 직접 조회도 함께 교체..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "r1",
      "facilityId": "f1",
      "memberId": "u1",
      "facilityName": "체육관",
      "centerId": "c1",
      "centerName": "센터",
      "date": "2026-12-01",
      "time": "10:00 ~ 11:00",
      "displayNumber": "F-20261116-0001",
      "status": "예약 확정",
      "reservationStatus": "CONFIRMED",
      "estimatedFee": 10000,
      "appliedAt": "2026-11-16T10:00:00+09:00",
      "cancelledAt": null,
      "kind": "대관",
      "name": "체육관"
    }
  ],
  "total": 1
}
```

## API-35. 회원내역 — 본인 표시번호·내부 ID 상세

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 본인 표시번호·내부 ID 상세.
- Method / 권장 URL: **GET** `/api/v1/me/reservations/{key}`.
- 인증: 필요 / 허용 범위: USER 본인.
- 요청 파라미터: path key=displayNumber 또는 호환 내부 ID.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/reservationApi.js — getMyReservation.
- 업무 규칙: 번호를 알더라도 다른 회원 상세 조회 금지..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "id": "r1",
  "facilityId": "f1",
  "memberId": "u1",
  "facilityName": "체육관",
  "centerId": "c1",
  "centerName": "센터",
  "date": "2026-12-01",
  "time": "10:00 ~ 11:00",
  "displayNumber": "F-20261116-0001",
  "status": "예약 확정",
  "reservationStatus": "CONFIRMED",
  "estimatedFee": 10000,
  "appliedAt": "2026-11-16T10:00:00+09:00",
  "cancelledAt": null,
  "kind": "대관",
  "name": "체육관"
}
```

## API-36. 시설 — 시설 목록

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 시설 목록.
- Method / 권장 URL: **GET** `/api/v1/facilities`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: query centerId,type,search,date,available,page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/facilityApi.js — getFacilities.

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "f1",
      "centerId": "c1",
      "centerName": "센터",
      "name": "체육관",
      "type": "체육관",
      "description": "안내",
      "location": "1층",
      "maxCapacity": 10,
      "weekdays": [
        0,
        1,
        2,
        3,
        4,
        5,
        6
      ],
      "openTime": "09:00",
      "closeTime": "21:00",
      "slotMinutes": 60,
      "hourlyFee": 10000,
      "rules": "이용 안내",
      "imageId": "i2",
      "imageUrl": "https://media.example.invalid/i2",
      "publicVisible": true,
      "managementStatus": "ACTIVE"
    }
  ],
  "total": 1
}
```

## API-37. 시설 — 시설 상세

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 시설 상세.
- Method / 권장 URL: **GET** `/api/v1/facilities/{id}`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: path id; query date.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/facilityApi.js — getFacility.

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "id": "f1",
  "centerId": "c1",
  "centerName": "센터",
  "name": "체육관",
  "type": "체육관",
  "description": "안내",
  "location": "1층",
  "maxCapacity": 10,
  "weekdays": [
    0,
    1,
    2,
    3,
    4,
    5,
    6
  ],
  "openTime": "09:00",
  "closeTime": "21:00",
  "slotMinutes": 60,
  "hourlyFee": 10000,
  "rules": "이용 안내",
  "imageId": "i2",
  "imageUrl": "https://media.example.invalid/i2",
  "publicVisible": true,
  "managementStatus": "ACTIVE"
}
```

## API-38. 시설 — 관리 대상 시설 목록

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 관리 대상 시설 목록.
- Method / 권장 URL: **GET** `/api/v1/managed-facilities`.
- 인증: 필요 / 허용 범위: ADMIN 전체 / CENTER_OPERATOR 본인 센터.
- 요청 파라미터: query centerId,search,page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: programState.programStore.getOwnedFacilities — OperatorFacilities.

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "f1",
      "centerId": "c1",
      "centerName": "센터",
      "name": "체육관",
      "type": "체육관",
      "description": "안내",
      "location": "1층",
      "maxCapacity": 10,
      "weekdays": [
        0,
        1,
        2,
        3,
        4,
        5,
        6
      ],
      "openTime": "09:00",
      "closeTime": "21:00",
      "slotMinutes": 60,
      "hourlyFee": 10000,
      "rules": "이용 안내",
      "imageId": "i2",
      "imageUrl": "https://media.example.invalid/i2",
      "publicVisible": true,
      "managementStatus": "ACTIVE"
    }
  ],
  "total": 1
}
```

## API-39. 시설 — 시설 등록

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 시설 등록.
- Method / 권장 URL: **POST** `/api/v1/facilities`.
- 인증: 필요 / 허용 범위: ADMIN 전체 승인 센터 / CENTER_OPERATOR 본인 승인 센터.
- 요청 파라미터: 없음.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/facilityApi.js — saveFacility.
- 업무 규칙: 현재 관리자 신규는 공개, 운영자 신규는 비공개+승인. 정책 재확인..

요청 본문 예시:
```json
{
  "centerId": "c1",
  "name": "체육관",
  "type": "체육관",
  "description": "설명",
  "location": "1층",
  "maxCapacity": 10,
  "weekdays": [
    1,
    2,
    3,
    4,
    5
  ],
  "openTime": "09:00",
  "closeTime": "21:00",
  "slotMinutes": 60,
  "hourlyFee": 10000,
  "rules": "안내",
  "imageId": "i2"
}
```

응답 본문 예시(제안):

```json
{
  "id": "f1",
  "centerId": "c1",
  "centerName": "센터",
  "name": "체육관",
  "type": "체육관",
  "description": "안내",
  "location": "1층",
  "maxCapacity": 10,
  "weekdays": [
    0,
    1,
    2,
    3,
    4,
    5,
    6
  ],
  "openTime": "09:00",
  "closeTime": "21:00",
  "slotMinutes": 60,
  "hourlyFee": 10000,
  "rules": "이용 안내",
  "imageId": "i2",
  "imageUrl": "https://media.example.invalid/i2",
  "publicVisible": true,
  "managementStatus": "ACTIVE"
}
```

## API-40. 시설 — 시설 정보·이미지 참조 수정

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 시설 정보·이미지 참조 수정.
- Method / 권장 URL: **PATCH** `/api/v1/facilities/{id}`.
- 인증: 필요 / 허용 범위: ADMIN 전체 / CENTER_OPERATOR 본인 센터.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/facilityApi.js — saveFacility.
- 업무 규칙: 기존 시설/예약/번호 보존. 시간/요일/단위 변경 시 미래 예약 충돌 검사..

요청 본문 예시:
```json
{
  "name": "수정 체육관",
  "imageId": "i3",
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "id": "f1",
  "centerId": "c1",
  "centerName": "센터",
  "name": "체육관",
  "type": "체육관",
  "description": "안내",
  "location": "1층",
  "maxCapacity": 10,
  "weekdays": [
    0,
    1,
    2,
    3,
    4,
    5,
    6
  ],
  "openTime": "09:00",
  "closeTime": "21:00",
  "slotMinutes": 60,
  "hourlyFee": 10000,
  "rules": "이용 안내",
  "imageId": "i2",
  "imageUrl": "https://media.example.invalid/i2",
  "publicVisible": true,
  "managementStatus": "ACTIVE"
}
```

## API-41. 시설 — 관리자 직접 공개 전환

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 관리자 직접 공개 전환.
- Method / 권장 URL: **PATCH** `/api/v1/admin/facilities/{id}/visibility`.
- 인증: 필요 / 허용 범위: ADMIN.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/facilityApi.js — activateFacility, deactivateFacility.
- 업무 규칙: 자기 승인 요청 없음. 운영자는 승인 요청 API 사용..

요청 본문 예시:
```json
{
  "public": true,
  "reason": "시설 운영 상태 변경",
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "id": "f1",
  "publicVisible": true
}
```

## API-42. 시설 — 가용 슬롯 조회

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 가용 슬롯 조회.
- Method / 권장 URL: **GET** `/api/v1/facilities/{id}/slots`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: path id; query date=YYYY-MM-DD.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/facilityApi.js — getFacilitySlots.
- 업무 규칙: 개인 이름/연락처/예약 ID 제외, 날짜·센터 휴무·기존 점유·차단 반영..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "startTime": "10:00",
      "endTime": "11:00",
      "available": false,
      "reasonCode": "BOOKED",
      "label": "예약 완료"
    }
  ]
}
```

## API-43. 시설 — 시설 예약

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 시설 예약.
- Method / 권장 URL: **POST** `/api/v1/facilities/{id}/reservations`.
- 인증: 필요 / 허용 범위: USER 본인.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/facilityApi.js — reserveFacility.
- 업무 규칙: 요금·가용 시간·현재 상태를 서버에서 다시 계산..

요청 본문 예시:
```json
{
  "date": "2026-12-01",
  "startTime": "10:00",
  "endTime": "11:00",
  "idempotencyKey": "<고유값>"
}
```

응답 본문 예시(제안):

```json
{
  "id": "r1",
  "facilityId": "f1",
  "memberId": "u1",
  "facilityName": "체육관",
  "centerId": "c1",
  "centerName": "센터",
  "date": "2026-12-01",
  "time": "10:00 ~ 11:00",
  "displayNumber": "F-20261116-0001",
  "status": "예약 확정",
  "reservationStatus": "CONFIRMED",
  "estimatedFee": 10000,
  "appliedAt": "2026-11-16T10:00:00+09:00",
  "cancelledAt": null
}
```

## API-44. 시설 — 시설 예약 변경

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 시설 예약 변경.
- Method / 권장 URL: **PATCH** `/api/v1/facility-reservations/{id}`.
- 인증: 필요 / 허용 범위: USER 본인.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/memberManagementApi.js — runMemberManagement: edit-facility.
- 업무 규칙: 자기 예약 제외 후 충돌 검사, 이전 점유 해제와 새 점유 확보를 원자적으로 처리..

요청 본문 예시:
```json
{
  "date": "2026-12-01",
  "startTime": "12:00",
  "endTime": "13:00",
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "id": "r1",
  "facilityId": "f1",
  "memberId": "u1",
  "facilityName": "체육관",
  "centerId": "c1",
  "centerName": "센터",
  "date": "2026-12-01",
  "time": "12:00 ~ 13:00",
  "displayNumber": "F-20261116-0001",
  "status": "예약 확정",
  "reservationStatus": "CONFIRMED",
  "estimatedFee": 10000,
  "appliedAt": "2026-11-16T10:00:00+09:00",
  "cancelledAt": null
}
```

## API-45. 시설 — 시설 예약 취소

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 시설 예약 취소.
- Method / 권장 URL: **POST** `/api/v1/facility-reservations/{id}/cancel`.
- 인증: 필요 / 허용 범위: USER 본인.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/memberManagementApi.js — runMemberManagement: cancel-facility.
- 업무 규칙: 취소가 다른 슬롯/차단을 해제하지 않아야 함..

요청 본문 예시:
```json
{
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "id": "r1",
  "facilityId": "f1",
  "memberId": "u1",
  "facilityName": "체육관",
  "centerId": "c1",
  "centerName": "센터",
  "date": "2026-12-01",
  "time": "10:00 ~ 11:00",
  "displayNumber": "F-20261116-0001",
  "status": "예약 취소",
  "reservationStatus": "CANCELLED",
  "estimatedFee": 10000,
  "appliedAt": "2026-11-16T10:00:00+09:00",
  "cancelledAt": "2026-11-16T10:10:00+09:00"
}
```

## API-46. 시설 — 시설 예약 현황

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 시설 예약 현황.
- Method / 권장 URL: **GET** `/api/v1/managed-facilities/{id}/reservations`.
- 인증: 필요 / 허용 범위: ADMIN 전체 / CENTER_OPERATOR 본인 센터.
- 요청 파라미터: path id; query date,status,page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/facilityApi.js — getOwnedFacilityReservations.

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "r1",
      "facilityId": "f1",
      "memberId": "u1",
      "facilityName": "체육관",
      "centerId": "c1",
      "centerName": "센터",
      "date": "2026-12-01",
      "time": "10:00 ~ 11:00",
      "displayNumber": "F-20261116-0001",
      "status": "예약 확정",
      "reservationStatus": "CONFIRMED",
      "estimatedFee": 10000,
      "appliedAt": "2026-11-16T10:00:00+09:00",
      "cancelledAt": null
    }
  ],
  "total": 1
}
```

## API-47. 시설 — 차단 시간 조회

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 차단 시간 조회.
- Method / 권장 URL: **GET** `/api/v1/managed-facilities/{id}/blocked-times`.
- 인증: 필요 / 허용 범위: ADMIN 전체 / CENTER_OPERATOR 본인 센터.
- 요청 파라미터: path id; query date.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/facilityApi.js — getOwnedFacilityBlocks.

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "b1",
      "facilityId": "f1",
      "date": "2026-12-01",
      "startTime": "14:00",
      "endTime": "15:00"
    }
  ]
}
```

## API-48. 시설 — 차단 시간 등록

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 차단 시간 등록.
- Method / 권장 URL: **POST** `/api/v1/managed-facilities/{id}/blocked-times`.
- 인증: 필요 / 허용 범위: ADMIN 전체 / CENTER_OPERATOR 본인 센터.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/facilityApi.js — blockFacility.
- 업무 규칙: 기존 확정/대기 예약과 충돌 금지..

요청 본문 예시:
```json
{
  "date": "2026-12-01",
  "startTime": "14:00",
  "endTime": "15:00"
}
```

응답 본문 예시(제안):

```json
{
  "id": "b1"
}
```

## API-49. 시설 — 차단 시간 해제

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 차단 시간 해제.
- Method / 권장 URL: **DELETE** `/api/v1/managed-facilities/{id}/blocked-times/{blockId}`.
- 인증: 필요 / 허용 범위: ADMIN 전체 / CENTER_OPERATOR 본인 센터.
- 요청 파라미터: path id,blockId.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/facilityApi.js — unblockFacility.

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "success": true
}
```

## API-50. 상담 — 상담 접수

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 상담 접수.
- Method / 권장 URL: **POST** `/api/v1/programs/{id}/consultations`.
- 인증: 필요 / 허용 범위: USER 본인.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/consultationApi.js — requestConsultation.
- 업무 규칙: 개인정보 동의 버전/보존기간은 별도 협의..

요청 본문 예시:
```json
{
  "contact": "010-0000-0000",
  "consultationMethod": "전화 상담",
  "preferredContactTime": "오후",
  "message": "문의",
  "consent": true
}
```

응답 본문 예시(제안):

```json
{
  "id": "s1",
  "programId": "p1",
  "centerId": "c1",
  "memberId": "u1",
  "displayNumber": "S-20261116-0001",
  "status": "상담 접수",
  "consultationMethod": "전화 상담",
  "preferredContactTime": "오후",
  "contact": "010-0000-0000",
  "createdAt": "2026-11-16T10:00:00+09:00",
  "confirmedApplicationId": null
}
```

## API-51. 상담 — 본인 상담 조회

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 본인 상담 조회.
- Method / 권장 URL: **GET** `/api/v1/me/consultations`.
- 인증: 필요 / 허용 범위: USER 본인.
- 요청 파라미터: query status,page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/consultationApi.js — getMyConsultations.
- 업무 규칙: 운영자 memo/history는 본인 공개 응답에서 제외..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "s1",
      "programId": "p1",
      "centerId": "c1",
      "memberId": "u1",
      "displayNumber": "S-20261116-0001",
      "status": "상담 접수",
      "consultationMethod": "전화 상담",
      "preferredContactTime": "오후",
      "contact": "010-0000-0000",
      "createdAt": "2026-11-16T10:00:00+09:00",
      "confirmedApplicationId": null
    }
  ],
  "total": 1
}
```

## API-52. 상담 — 운영자 상담 조회

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 운영자 상담 조회.
- Method / 권장 URL: **GET** `/api/v1/operator/consultations`.
- 인증: 필요 / 허용 범위: CENTER_OPERATOR 본인 센터.
- 요청 파라미터: query centerId,programId,status,page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/consultationApi.js — getOperatorConsultations.
- 업무 규칙: ADMIN 개별 상담 실무 접근 금지..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "s1",
      "programId": "p1",
      "centerId": "c1",
      "memberId": "u1",
      "displayNumber": "S-20261116-0001",
      "status": "상담 접수",
      "consultationMethod": "전화 상담",
      "preferredContactTime": "오후",
      "contact": "010-0000-0000",
      "createdAt": "2026-11-16T10:00:00+09:00",
      "confirmedApplicationId": null,
      "memo": "운영 메모",
      "history": []
    }
  ],
  "total": 1
}
```

## API-53. 상담 — 상담 상태·메모 수정

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 상담 상태·메모 수정.
- Method / 권장 URL: **PATCH** `/api/v1/operator/consultations/{id}`.
- 인증: 필요 / 허용 범위: CENTER_OPERATOR 본인 센터.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/consultationApi.js — updateConsultation.

요청 본문 예시:
```json
{
  "status": "상담 완료",
  "memo": "메모",
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "id": "s1",
  "programId": "p1",
  "centerId": "c1",
  "memberId": "u1",
  "displayNumber": "S-20261116-0001",
  "status": "상담 완료",
  "consultationMethod": "전화 상담",
  "preferredContactTime": "오후",
  "contact": "010-0000-0000",
  "createdAt": "2026-11-16T10:00:00+09:00",
  "confirmedApplicationId": null
}
```

## API-54. 상담 — 본인 상담 취소

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 본인 상담 취소.
- Method / 권장 URL: **POST** `/api/v1/consultations/{id}/cancel`.
- 인증: 필요 / 허용 범위: USER 본인.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/consultationApi.js — cancelConsultation.
- 업무 규칙: 확정 후 별도 수강 신청을 자동 취소하지 않음..

요청 본문 예시:
```json
{
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "id": "s1",
  "programId": "p1",
  "centerId": "c1",
  "memberId": "u1",
  "displayNumber": "S-20261116-0001",
  "status": "상담 취소",
  "consultationMethod": "전화 상담",
  "preferredContactTime": "오후",
  "contact": "010-0000-0000",
  "createdAt": "2026-11-16T10:00:00+09:00",
  "confirmedApplicationId": null
}
```

## API-55. 상담 — 회원 동의 후 수강 확정

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 회원 동의 후 수강 확정.
- Method / 권장 URL: **POST** `/api/v1/consultations/{id}/confirm-enrollment`.
- 인증: 필요 / 허용 범위: USER 본인.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/consultationApi.js — confirmConsultation.
- 업무 규칙: 상담 완료/회원 동의/정원 검증과 신청 생성·상담 전환을 한 트랜잭션으로 처리..

요청 본문 예시:
```json
{
  "consent": true,
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "consultation": {
    "id": "s1",
    "programId": "p1",
    "centerId": "c1",
    "memberId": "u1",
    "displayNumber": "S-20261116-0001",
    "status": "수강 확정",
    "consultationMethod": "전화 상담",
    "preferredContactTime": "오후",
    "contact": "010-0000-0000",
    "createdAt": "2026-11-16T10:00:00+09:00",
    "confirmedApplicationId": "e1"
  },
  "enrollment": {
    "id": "e1",
    "programId": "p1",
    "memberId": "u1",
    "programName": "프로그램",
    "centerId": "c1",
    "centerName": "센터",
    "displayNumber": "C-20261116-0001",
    "status": "신청 완료",
    "enrollmentStatus": "APPLIED",
    "appliedAt": "2026-11-16T10:00:00+09:00",
    "cancelledAt": null
  }
}
```

## API-56. 승인 — 센터 삭제·콘텐츠 공개 변경 요청

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 센터 삭제·콘텐츠 공개 변경 요청.
- Method / 권장 URL: **POST** `/api/v1/approval-requests`.
- 인증: 필요 / 허용 범위: CENTER_OPERATOR 본인 센터.
- 요청 파라미터: 없음.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/governanceApi.js — requestApproval; programApi.activateProgram/deactivateProgram; facilityApi.activateFacility/deactivateFacility.
- 업무 규칙: Mock payload id/public → 제안 DTO targetId/desiredPublic 매핑. kind=center는 삭제 요청..

요청 본문 예시:
```json
{
  "kind": "program",
  "targetId": "p1",
  "desiredPublic": true,
  "reason": "공개 요청"
}
```

응답 본문 예시(제안):

```json
{
  "id": "a1",
  "number": 1,
  "kind": "program",
  "targetId": "p1",
  "centerId": "c1",
  "requesterId": "op1",
  "basePublic": false,
  "desiredPublic": true,
  "reason": "공개 요청",
  "status": "PENDING",
  "createdAt": "2026-11-16T10:00:00+09:00",
  "reviewerId": null,
  "reviewedAt": null,
  "reviewReason": null
}
```

## API-57. 승인 — 승인 요청 목록

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 승인 요청 목록.
- Method / 권장 URL: **GET** `/api/v1/approval-requests`.
- 인증: 필요 / 허용 범위: ADMIN 전체 / CENTER_OPERATOR 본인 센터.
- 요청 파라미터: query kind,status,centerId,page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/governanceApi.js — getApprovalRequests.

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "a1",
      "number": 1,
      "kind": "program",
      "targetId": "p1",
      "centerId": "c1",
      "requesterId": "op1",
      "basePublic": false,
      "desiredPublic": true,
      "reason": "공개 요청",
      "status": "PENDING",
      "createdAt": "2026-11-16T10:00:00+09:00",
      "reviewerId": null,
      "reviewedAt": null,
      "reviewReason": null
    }
  ],
  "total": 1
}
```

## API-58. 승인 — 승인·반려·보류

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 승인·반려·보류.
- Method / 권장 URL: **POST** `/api/v1/approval-requests/{id}/reviews`.
- 인증: 필요 / 허용 범위: ADMIN.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/governanceApi.js — reviewApproval.
- 업무 규칙: 대상 존재/소유권/센터 버전/현재 상태/강제 제한 충돌 재검증, 대상과 이력 원자적 커밋..

요청 본문 예시:
```json
{
  "status": "HELD",
  "reason": "미처리 예약 확인",
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "id": "a1",
  "number": 1,
  "kind": "program",
  "targetId": "p1",
  "centerId": "c1",
  "requesterId": "op1",
  "basePublic": false,
  "desiredPublic": true,
  "reason": "공개 요청",
  "status": "HELD",
  "createdAt": "2026-11-16T10:00:00+09:00",
  "reviewerId": null,
  "reviewedAt": null,
  "reviewReason": null
}
```

## API-59. 승인 — 승인·운영 조치 이력

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 승인·운영 조치 이력.
- Method / 권장 URL: **GET** `/api/v1/approval-requests/{id}/history`.
- 인증: 필요 / 허용 범위: ADMIN 또는 소유 운영자 최소 범위.
- 요청 파라미터: path id.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: governanceStore.getSnapshot().history — ApprovalRequests/ContentSupervision.

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "actorId": "admin1",
      "action": "APPROVED",
      "reason": "검토",
      "at": "2026-11-16T11:00:00+09:00"
    }
  ]
}
```

## API-60. 일정 — 센터 월간 공개 일정

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 센터 월간 공개 일정.
- Method / 권장 URL: **GET** `/api/v1/centers/{id}/calendar`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: path id; query month=YYYY-MM,type=all|program|facility.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/scheduleApi.js — getScheduleMonth.
- 업무 규칙: 현재 42칸 달력 집계와 DTO 매핑..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "date": "2026-12-01",
      "inMonth": true,
      "programCount": 1,
      "facilityCount": 1,
      "availableSlots": 3
    }
  ]
}
```

## API-61. 일정 — 센터 날짜별 공개 일정

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 센터 날짜별 공개 일정.
- Method / 권장 URL: **GET** `/api/v1/centers/{id}/schedule`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: path id; query date,type.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/scheduleApi.js — getScheduleDay; centerApi.getCenterSchedules.
- 업무 규칙: 공개 예약자 개인정보/예약 식별자 제외. getCenterSchedules는 현재 프로그램 기간 요약인 별도 레거시 경계..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "kind": "program",
      "id": "p1",
      "title": "프로그램",
      "date": "2026-12-01",
      "startTime": "10:00",
      "endTime": "11:00"
    }
  ]
}
```

## API-62. 공지 — 공지 목록

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 공지 목록.
- Method / 권장 URL: **GET** `/api/v1/notices`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: query category,page,size.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/noticeApi.js — getNotices.

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "items": [
    {
      "id": "n1",
      "displayNumber": 1,
      "title": "공지",
      "content": "본문",
      "category": "GENERAL",
      "pinned": false,
      "author": "관리자",
      "views": 0,
      "images": [],
      "createdAt": "2026-11-16T10:00:00+09:00"
    }
  ],
  "total": 1
}
```

## API-63. 공지 — 공지 상세

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 공지 상세.
- Method / 권장 URL: **GET** `/api/v1/notices/{id}`.
- 인증: 불필요(속도 제한/보호 정책 별도) / 허용 범위: 공개.
- 요청 파라미터: path id.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/noticeApi.js — getNotice.
- 업무 규칙: 조회수 증가/중복 방문 집계 정책 협의..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "id": "n1",
  "displayNumber": 1,
  "title": "공지",
  "content": "본문",
  "category": "GENERAL",
  "pinned": false,
  "author": "관리자",
  "views": 0,
  "images": [],
  "createdAt": "2026-11-16T10:00:00+09:00"
}
```

## API-64. 공지 — 공지 등록

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 공지 등록.
- Method / 권장 URL: **POST** `/api/v1/notices`.
- 인증: 필요 / 허용 범위: ADMIN.
- 요청 파라미터: 없음.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/noticeApi.js — createNotice.
- 업무 규칙: 표시 번호/작성자/시각/조회수는 서버 책임..

요청 본문 예시:
```json
{
  "title": "공지",
  "content": "본문",
  "category": "GENERAL",
  "pinned": false,
  "imageIds": [
    "i1"
  ]
}
```

응답 본문 예시(제안):

```json
{
  "id": "n1",
  "displayNumber": 1,
  "title": "공지",
  "content": "본문",
  "category": "GENERAL",
  "pinned": false,
  "author": "관리자",
  "views": 0,
  "images": [],
  "createdAt": "2026-11-16T10:00:00+09:00"
}
```

## API-65. 공지 — 공지 수정

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 공지 수정.
- Method / 권장 URL: **PATCH** `/api/v1/notices/{id}`.
- 인증: 필요 / 허용 범위: ADMIN.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/noticeApi.js — updateNotice.
- 업무 규칙: 표시번호 불변, 이미지 원본 삭제 정책 분리..

요청 본문 예시:
```json
{
  "title": "수정",
  "content": "본문",
  "imageIds": [
    "i1"
  ],
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "id": "n1",
  "displayNumber": 1,
  "title": "공지",
  "content": "본문",
  "category": "GENERAL",
  "pinned": false,
  "author": "관리자",
  "views": 0,
  "images": [],
  "createdAt": "2026-11-16T10:00:00+09:00"
}
```

## API-66. 공지 — 공지 삭제

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 공지 삭제.
- Method / 권장 URL: **DELETE** `/api/v1/notices/{id}`.
- 인증: 필요 / 허용 범위: ADMIN.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/noticeApi.js — deleteNotice.
- 업무 규칙: 운영 보관/소프트 삭제 정책은 협의. 현재 Mock은 물리 목록 제거..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "success": true
}
```

## API-67. 이미지 — 이미지 업로드

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 이미지 업로드.
- Method / 권장 URL: **POST** `/api/v1/images`.
- 인증: 필요 / 허용 범위: ADMIN 또는 소유 CENTER_OPERATOR (대상별).
- 요청 파라미터: multipart resourceType,resourceId,file.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/resourceImages.js — saveResourceImage; imageStorage.put.
- 업무 규칙: 현재는 브라우저 IndexedDB. 센터/공지 이미지도 별도 업로드 연결 필요..

요청 본문 예시:
multipart/form-data: file=<바이너리>, resourceType=program, resourceId=p1

응답 본문 예시(제안):

```json
{
  "id": "i1",
  "url": "https://media.example.invalid/i1",
  "contentType": "image/png",
  "size": 1024
}
```

## API-68. 이미지 — 이미지 메타데이터·조회 URL

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 이미지 메타데이터·조회 URL.
- Method / 권장 URL: **GET** `/api/v1/images/{id}`.
- 인증: 필요 / 허용 범위: 공개 또는 인증/소유권에 따른 접근.
- 요청 파라미터: path id.
- 주요 오류: 401/403/404/400 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/imageStorage.js — imageStorage.get; programState.restoreResourceImages.
- 업무 규칙: 공개 여부와 서명 URL/캐시 만료 정책 협의..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "id": "i1",
  "url": "https://media.example.invalid/i1",
  "contentType": "image/png",
  "size": 1024
}
```

## API-69. 이미지 — 이미지 교체 연결

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 이미지 교체 연결.
- Method / 권장 URL: **PATCH** `/api/v1/images/{id}/replacement`.
- 인증: 필요 / 허용 범위: ADMIN 또는 소유 CENTER_OPERATOR.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: client/src/Services/resourceImages.js — saveResourceImage.
- 업무 규칙: 대안: 프로그램/시설 PATCH imageId로 연결. 둘 중 하나만 채택하며 중복 구현하지 않음..

요청 본문 예시:
```json
{
  "newImageId": "i3",
  "resourceType": "facility",
  "resourceId": "f1",
  "version": 1
}
```

응답 본문 예시(제안):

```json
{
  "id": "i3",
  "url": "https://media.example.invalid/i1",
  "contentType": "image/png",
  "size": 1024
}
```

## API-70. 이미지 — 이미지 삭제·연결 해제

- 구현 구분: 서버 미구현 / 연동 제안. 프론트 함수의 Mock 또는 미연결 여부는 개요의 저장소 표와 교체 목록 참조.
- 기능: 이미지 삭제·연결 해제.
- Method / 권장 URL: **DELETE** `/api/v1/images/{id}`.
- 인증: 필요 / 허용 범위: 대상별 소유권 및 참조 검사.
- 요청 파라미터: path id.
- 주요 오류: 400/401/403/404/409/422/429 및 공통 오류 코드.
- 프론트 연결 위치: 현재 개별 imageStorage.remove는 실패 신규 Blob 정리용; 운영 삭제 UI/API 없음.
- 업무 규칙: 기존 참조/버전/보관 기간 확인 전 실제 객체 삭제 금지..

요청 본문 예시:
없음. 경로/쿼리만 사용한다.

응답 본문 예시(제안):

```json
{
  "success": true
}
```

## 아직 API 경계를 만들지 않은 기능

이벤트/할인은 eventApi.getEvents가 미연결이고 실제 쿠폰·결제·환불·외부 스포츠센터 계정 연동 API는 없다. 범위/데이터/권한/금액 정책을 먼저 합의한 뒤 별도 명세를 작성한다. Kakao Maps SDK와 geolocation은 플랫폼 백엔드 API가 아니며 지도·주소 설정은 설치 안내 참조. 센터 삭제는 승인 요청 후 소프트 삭제이며 무조건 DELETE 센터 API를 만들지 않는다. 프로그램/시설 물리 삭제는 현재 서비스가 거부하고 공개 전환을 사용한다.
