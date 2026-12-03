# PLAYON 작업 결과 보고서 (`GEMINI_REPORT.md`)

- **작업 일시**: 2026-12-03
- **작업 범위**:
  1. EC2 HTTP 배포 환경(`http://15.165.63.140`, Nginx 리버스 프록시) 오류 3종 수정
  2. 원클릭 게스트 고유 임시 계정 발급 · 센터/내센터 등록 허용 · 로그아웃 즉시 삭제 & 1시간 자동 정리 스케줄러 구현
  3. 로그인 화면 엔터 키 실행 시 게스트 로그인 버튼 로딩/버퍼링 분리 및 `<form>` 구조 정리

---

## 1. 로그인 엔터 키 / 게스트 버튼 로딩 분리 수정

- **원인**: [useLoginPage.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Hooks/useLoginPage.js)에서 일반 로그인(`submit`)과 게스트 로그인(`loginAsGuest`)이 단일 `pending` 상태를 공유하고 있었고, [LoginPage.jsx](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Pages/LoginPage/LoginPage.jsx)에서 `새 계정 만들기`와 `원클릭 게스트 체험 로그인` 버튼이 `<form>` 내부에 함께 배치되어 있었습니다. 이로 인해 아이디/비밀번호 입력 후 엔터 키를 눌러 일반 로그인을 실행하면 게스트 로그인 버튼도 함께 `disabled={pending}` 상태가 되면서 `'게스트 체험 준비 중...'` 문구와 `cursor: wait` 버퍼링이 표시되었습니다.
- **수정 내용**:
  - [useLoginPage.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Hooks/useLoginPage.js): `isLoginLoading`, `isGuestLoading` 상태로 분리(내부 가드로만 동시 클릭 방지).
  - [LoginPage.jsx](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Pages/LoginPage/LoginPage.jsx): `<form onSubmit={submit}>` 내부에는 `이메일`/`비밀번호`/`비밀번호 찾기(type="button")`/`로그인(type="submit")`만 남기고, `새 계정 만들기(type="button")`와 `원클릭 게스트 체험 로그인(type="button")`은 `<form>` 바깥으로 분리했습니다. `로그인` 버튼에만 `disabled={isLoginLoading}`과 `'로그인 중...'`을 표시하고, `원클릭 게스트 체험 로그인` 버튼에는 `disabled={isGuestLoading}`만 연결했습니다.
  - [LoginPage.css](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Pages/LoginPage/LoginPage.css): `.login-button:disabled` 스타일 보강.

---

## 2. EC2 HTTP 배포 오류 3종 수정

1. **HTTP IP 환경 `crypto.randomUUID is not a function` 해결**
   - [randomUuid.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Utils/randomUuid.js): `crypto.randomUUID` 미지원 컨텍스트에서 `crypto.getRandomValues` 기반 UUID v4 폴백을 제공하는 `safeRandomUUID()` 유틸 생성.
   - `client/src` 내 호출부 8곳 전수 교체([useNoticeImages.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Hooks/useNoticeImages.js), [loginNavigation.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Services/loginNavigation.js), [consultationStoreCore.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Services/consultationStoreCore.js), [facilityStoreCore.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Services/facilityStoreCore.js), [governanceStoreCore.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Services/governanceStoreCore.js), [imageStorageCore.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Services/imageStorageCore.js), [noticeStoreCore.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Services/noticeStoreCore.js), [programStoreCore.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Services/programStoreCore.js)).
2. **Nginx 프록시 뒤 429 오류 해소**
   - [app.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/src/app.js): `app.set('trust proxy', 1);` 추가.
   - [auth.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/src/routes/auth.js), [social.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/src/routes/social.js), [passwordReset.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/src/routes/passwordReset.js): 시연 중 동일 Wi-Fi 다수 접속에 대비해 Rate Limiter `limit` 상향(`login: 200`, `public: 300/200`, `social: 200`, `passwordReset: 50`).
3. **HTTP 배포 환경 쿠키/CORS 문제 해결**
   - [config.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/src/config.js), [app.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/src/app.js), [sessions.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/src/auth/sessions.js): `CLIENT_URL`이 `https://`로 시작할 때만 `cookieSecure: true`로 설정하고, `http://` 환경에서는 `secure: false`, `sameSite: 'lax'`로 동작하도록 수정. CORS `credentials: true` 및 `clientOrigins`에 `CLIENT_URL` 자동 포함 확인.

---

## 3. 고유 게스트 임시 계정 + 센터/내센터 등록 + 자동 삭제

- **DB 스키마 & 공용 RDS용 마이그레이션**:
  - [schema.sql](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/db/schema.sql): `user.is_guest BOOLEAN NOT NULL DEFAULT FALSE` (`ix_user_guest_joined`), `center.created_by VARCHAR(128) NULL` (`fk_center_created_by`) 추가.
  - [20261203_add_guest_user_and_center_creator.sql](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/db/migrations/20261203_add_guest_user_and_center_creator.sql): 공용 AWS RDS / 기존 DB 데이터 보존용 `ALTER TABLE` 마이그레이션 SQL 별도 작성.
- **고유 임시 게스트 발급 & 권한 조정**:
  - [sessions.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/src/auth/sessions.js), [userDto.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/src/auth/userDto.js): `POST /api/v1/auth/guest-login` 시 매번 `guest-<UUID>` 임시 계정을 DB에 생성하고 `auth_session` 쿠키 발급.
  - [middleware.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/src/auth/middleware.js), [centers.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/src/routes/centers.js): 게스트의 이용 센터 등록(`/me/registered-centers`)·내 센터 등록 신청(`/center-applications`)·본인 예약·이미지 업로드 허용, 민감 기능(`/admin/*`, `PATCH /me`, 승인요청, 공용 센터 수정 등)은 `403 GUEST_RESTRICTED` 차단 유지. 승인 시 `center.created_by`에 신청자 `owner_id` 저장.
- **즉시 삭제 & 1시간 후 자동 정리 스케줄러**:
  - [guestCleanupService.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/src/services/guestCleanupService.js): `cleanupGuestUser(db, userId)`가 단일 트랜잭션에서 게스트가 만든 센터·프로그램·시설·상담·예약·찜(`user_registered_center`)·신청·이미지·세션 및 임시 `user`를 FK 순서대로 삭제하고, 커밋 후 로컬 `/uploads/` 파일까지 정리.
  - [auth.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/src/routes/auth.js), [server.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/server/src/server.js): `POST /auth/logout` 시 게스트면 즉시 삭제 실행, 서버 기동 시 15분 간격으로 1시간 경과 게스트를 정리하는 `startGuestCleanupScheduler` 등록.
- **프론트엔드 UX & 상태 초기화**:
  - [PortalLayout.jsx](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Components/PortalLayout.jsx), [MyPage.jsx](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Pages/MyPage/MyPage.jsx), [CenterRegistrationPage.jsx](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Pages/CenterRegistrationPage/CenterRegistrationPage.jsx), [MemberProfile.jsx](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Components/MemberProfile/MemberProfile.jsx), [MemberMenu.jsx](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Components/MemberMenu.jsx), [serverCenters.js](file:///c:/Users/User/Desktop/DB_PROJECT_backend/client/src/Services/serverCenters.js): 상단/마이페이지/등록 화면에 게스트 체험·자동 삭제 안내 문구 표시, 내 신청 내역 노출 허용, 회원정보 변경 제한 유지, `beforeunload` 미사용(F5 유지), 로그아웃 시 `serverCenters` 및 `centerApplicationStore` 재조회·초기화 적용.

---

## 4. 검증 결과

| 검증 항목 | 결과 | 비고 |
|---|---|---|
| 프론트엔드 Lint (`npm.cmd --prefix client run lint`) | 통과 (오류 0건) | 마지막 수정 후 재실행 완료 |
| 프론트엔드 Build (`npm.cmd --prefix client run build`) | 통과 (`1.05s`) | 마지막 수정 후 재실행 완료 |
| 로컬 Docker DB 재구축 (`down -v && up -d --wait`) | 통과 (`Healthy`) | `schema.sql` + `seeds/00~08` 적재 확인 (AWS RDS 무변경) |
| 백엔드 통합 테스트 (`app`, `auth`, `centers`, `passwordReset`, `social`) | **67/67 통과** | 고유 게스트 발급·센터/내센터 등록·민감 차단·로그아웃 즉시 삭제·1시간 만료 정리·HTTP/HTTPS 쿠키 분기 포함 (단, 로그인 화면 `Enter` 키 UI 동작은 정적 빌드까지 검증, 실제 브라우저 테스트는 미수행) |
