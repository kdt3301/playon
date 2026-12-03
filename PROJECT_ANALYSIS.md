# PLAYON 프로젝트 전체 현황 분석 보고서

> **분석 기준**: 현재 워크스페이스 실제 코드 읽기 전용 전수 분석 (프론트엔드 `client/`, 백엔드 `server/`, DB 스키마 `server/db/`)  
> **프로젝트 배경**: 동료 A가 프론트엔드(React + Vite, 초기 Mock 기반)를 구축한 뒤 동료 B가 백엔드(Express + MySQL/AWS RDS) 및 프론트-백엔드 어댑터 연동(5단계~7단계)을 완료하였으며, 내부 테스트 후 발견된 버그를 수정하던 중간 시점의 코드입니다. (특히 **관리자 대시보드 문의 관리** 영역 및 일부 FE-BE 연동 지점에 미수정/개선 필요 항목이 남아 있습니다.)

---

## 1. 프로젝트 개요 및 폴더 구조

### 1.1 기술 스택

| 구분 | 항목 | 실제 구현 버전 / 내용 |
|---|---|---|
| **프론트엔드** | Framework / Bundler | React `^19.3.1`, React DOM `^19.3.1`, Vite `^8.3.6` (`@vitejs/plugin-react ^6.1.2`) |
| | 라우팅 / 상태관리 | 외부 라우터·상태관리 라이브러리 없음 — 자체 해시 라우터(`window.location.hash` + `useSyncExternalStore`) 및 `Services/` 외부 스토어 패턴 사용 |
| | 스타일링 / 린트 | 순수 CSS(페이지·컴포넌트별 개별 `.css` + `index.css`), ESLint `^10.14.0` |
| | 외부 SDK / API | Kakao Maps JavaScript SDK (`dapi.kakao.com/v2/maps/sdk.js`, `services` Geocoder), 브라우저 Geolocation API |
| | 개발 프록시 | Vite dev server `/api` → `http://localhost:4000` (`VITE_API_PROXY_TARGET` 재정의 가능) |
| **백엔드** | Runtime / Framework | Node.js `>=22.12.0` (ESM `"type": "module"`), Express `^5.3.0` |
| | DB 드라이버 / ORM | `mysql2 ^3.24.6` (`mysql2/promise` 커넥션 풀, **ORM 없이 순수 SQL Prepared Statement/Parameterized Query 직접 작성**) |
| | 보안 / 미들웨어 | `helmet ^8.3.0`, `cors ^2.8.6` (`credentials: true`), `cookie-parser ^1.4.7` (서명 쿠키), `express-rate-limit ^8.7.4` |
| | 암호화 / 메일 | Node 내장 `node:crypto` (`scrypt`, `SHA-256`, `randomUUID`, `randomBytes`, `timingSafeEqual`), `nodemailer 10.3.1` |
| | 테스트 | Node 내장 `node:test` + `node:assert/strict` (백엔드 통합 테스트 14개 파일, 프론트엔드 단위/렌더링 테스트 40개 파일) |
| **데이터베이스** | RDBMS / 환경 | MySQL 8.4 (로컬 Docker `server/docker-compose.yml` 및 AWS RDS MySQL 8.0.16+/8.4 호환), InnoDB, `utf8mb4_0900_ai_ci`, 세션 타임존 `UTC (+00:00)` 고정 |
| | 파일(이미지) 저장 | S3 미사용 — DB `image`(메타데이터) + `image_data`(`MEDIUMBLOB`, 최대 5MB) 테이블에 1:1 바이너리 저장 |

### 1.2 핵심 디렉토리 및 파일 트리

```text
DB_PROJECT_backend/
├── AGENTS.md                           # 프로젝트 구조·명명·구현 원칙(프론트엔드 중심 초기 규칙)
├── PLAYON_*.md                         # API 명세, DB 요구사항, 권한 매트릭스, QA 리포트, 셋업 가이드 등 참고 문서
├── REVIEW_ACCOUNTS.md                  # [Git 미추적] 데모 계정 3개 비밀번호 안내 파일
├── client/                             # React + Vite 프론트엔드
│   ├── package.json                    # React 19 + Vite 8 의존성 (외부 UI/라우터 라이브러리 없음)
│   ├── vite.config.js                  # /api → 백엔드(기본 4000) 프록시 설정
│   ├── .env.example / .env.local       # VITE_KAKAO_MAP_KEY, VITE_API_MODE(기본 server), VITE_API_PROXY_TARGET
│   ├── src/
│   │   ├── main.jsx                    # React 루트 마운트
│   │   ├── App.jsx                     # 해시(#/) 기반 전체 페이지 라우팅 스위치
│   │   ├── index.css                   # 전역 공통 스타일
│   │   ├── Pages/                      # 라우트별 20개 페이지 폴더(JSX + CSS 쌍)
│   │   │   ├── LoginPage/              # 이메일 로그인, 비밀번호 찾기 링크, 카카오/구글 소셜 로그인
│   │   │   ├── SignupPage/             # 회원가입 폼, 아이디 중복 확인, 필수 약관 동의
│   │   │   ├── ForgotPasswordPage/     # 비밀번호 재설정 메일 요청
│   │   │   ├── ResetPasswordPage/      # 메일 링크 토큰 검증 및 새 비밀번호 설정
│   │   │   ├── MainPage/               # 배너 캐러셀, 바로가기 7종, 인기 프로그램 TOP3, 내 예약 미리보기, 공지 미리보기
│   │   │   ├── CenterFinderPage/       # 센터명·지역 검색, 종목 필터, 로그인 회원 10km 반경 필터
│   │   │   ├── CenterDetailPage/       # 센터 상세(정적 지도 이미지, 주소, 평일/주말 운영시간, 휴무일)
│   │   │   ├── CenterRegistrationPage/ # 센터 등록 신청 폼(주소 좌표 확인, 대표/지도 이미지) + 내 신청 내역
│   │   │   ├── ProgramPage/            # 프로그램 목록(검색/종목/센터/정렬) 및 상세(즉시 신청/상담 신청)
│   │   │   ├── FacilityPage/           # 시설 목록(검색/유형/센터/날짜/예약가능 필터) 및 상세(시간칸 선택·예약)
│   │   │   ├── SchedulePage/           # 센터별 월간 달력(6주) 및 일별 프로그램·시설 가용 시간 조회
│   │   │   ├── ReservationPage/        # 나의 예약 현황(수강+대관+상담 통합 테이블) 및 상세(변경·취소·확정)
│   │   │   ├── MyPage/                 # 일반 회원 대시보드(수강·상담/시설 예약 탭·취소·변경) 및 회원정보 관리
│   │   │   ├── OperatorPage/           # 센터 운영자 워크스페이스(센터/프로그램 등록·관리/신청자/시설/상담/승인요청)
│   │   │   ├── AdminPage/              # 홈페이지 관리자 대시보드(통계/승인/센터/회원/공지/문의/콘텐츠 감독)
│   │   │   ├── NoticePage/             # 공지사항 목록·상세(NoticePage.jsx) 및 작성·수정(NoticeWritePage.jsx)
│   │   │   ├── CustomerSupportPage/    # 고객센터 안내, 고정 FAQ 7종, 1:1 문의 게시판(InquiryBoard)
│   │   │   ├── CenterIntroPage/        # 플랫폼 소개(인사말/주요 서비스/찾아오시는 길 탭)
│   │   │   ├── LocationPage/           # CenterIntroPage(tab="location") 호환 래퍼
│   │   │   ├── GuidePage/              # 서비스 이용 안내, 상태 설명, FAQ
│   │   │   ├── TermsPage/              # 이용약관(정적 안내)
│   │   │   ├── PrivacyPolicyPage/      # 개인정보 처리방침(정적 안내)
│   │   │   ├── ServicePage/            # 할인/혜택(EVENT 공지 목록), 외부 계정 연동(준비 중), 404 등 라우팅
│   │   │   └── DevCenterReviewPage/    # 개발 Mock 모드 전용 센터 심사 래퍼
│   │   ├── Components/                 # 재사용 UI 컴포넌트
│   │   │   ├── PortalLayout.jsx        # 공통 헤더(네비/알림/관리자/회원메뉴)·푸터·로그인 토스트 셸
│   │   │   ├── MemberAccess.jsx / AdminAccess.jsx  # 역할별 UI 접근 가드
│   │   │   ├── AdminConfirm.jsx        # `<dialog>` 기반 확인·사유 입력 공통 모달
│   │   │   ├── MemberProfile/          # 회원정보 조회·수정 폼
│   │   │   ├── MemberManagement/       # 예약 변경·취소 모달(`ManagementModal.jsx`)
│   │   │   ├── Consultations/          # 상담 신청 모달(`ConsultationModal`), 상담 목록·상세(`ConsultationRecords`)
│   │   │   ├── ProgramEditor/          # 프로그램 등록·수정 폼 + 신청자 존재 시 변경 확인 모달
│   │   │   ├── FacilityEditor/         # 시설 등록·수정 폼
│   │   │   ├── OperatorFacilities/     # 운영자 시설 목록·예약자/차단 시간 관리
│   │   │   ├── Governance/             # 승인 요청 버튼/목록, 관리자 콘텐츠 감독 표(`ContentSupervision`)
│   │   │   ├── Inquiries/              # 회원 문의 게시판(`InquiryBoard`), 관리자 문의 관리(`InquiryManagement`)
│   │   │   ├── CenterApplications/     # 내 센터 등록 신청 내역(`MyCenterApplications`)
│   │   │   ├── MainBanner/             # 4슬라이드 드래그/키보드/자동전환 브랜드 배너 캐러셀
│   │   │   ├── KakaoMap/               # 연성대학교 기준점 카카오맵 마운트 컴포넌트
│   │   │   └── Auth/, Toast/, ImagePicker/, NoticeImages/, QueryState.jsx, MockLoginControl.jsx 등
│   │   ├── Hooks/                      # 30개 커스텀 훅(`useQuery`, `useSession`, `useProgramData`, 도메인별 훅)
│   │   ├── Services/                   # API 클라이언트(`apiClient.js`), 도메인별 `*Api.js`, 서버 모드 스토어(`server*Data.js`, `serverCenters.js`, `storeLists.js`), 레거시 Mock 스토어(`*StoreCore.js`)
│   │   ├── Utils/                      # 입력 검증, 날짜/시간/회차/거리 계산, 역할·상태 변환 순수 유틸리티 26개
│   │   └── Data/                       # Mock 모드 전용 가상 데이터(센터 8개, 계정 3개, 시설 3개 등)
│   └── tests/                          # 프론트엔드 테스트 40개
└── server/                             # Express + MySQL 백엔드
    ├── package.json                    # Express 5, mysql2, helmet, cors, nodemailer, rate-limit
    ├── docker-compose.yml              # 로컬 MySQL 8.4 컨테이너(초기화 시 schema.sql + seed.sql 자동 실행)
    ├── .env.example / .env / .env.rds  # 환경변수(로컬/RDS 접속, OAuth 키, COOKIE_SECRET, SMTP 설정)
    ├── db/
    │   ├── schema.sql                  # 전체 26개 테이블 DDL, FK 57개, CHECK 48개, 인덱스, 생성 열
    │   └── seed.sql                    # 데모 계정 3개, 가상 센터 8개, 종목 17개, 샘플 프로그램 2/시설 1/공지 3
    ├── docs/                           # 백엔드 단계별 구현·연동·RDS 문서 (`00-setup.md` ~ `07-support.md`)
    ├── src/
    │   ├── server.js                   # 설정 로드 → DB 풀 생성 → HTTP 서버 시작 및 graceful shutdown
    │   ├── app.js                      # Express 앱 조립(helmet, cors, JSON 1MB, cookieParser, Origin/Session 미들웨어, 14개 라우터 마운트)
    │   ├── config.js                   # 환경변수 로드 및 필수값 검증
    │   ├── db.js                       # mysql2 커넥션 풀(UTC 고정) 및 `withTransaction` 헬퍼
    │   ├── errors.js                   # 공통 `HttpError`, `notFoundHandler`, `errorHandler`
    │   ├── audit.js                    # `approval_audit` 기록 헬퍼(`writeAudit`) 및 페이지네이션(`pageParams`)
    │   ├── numbers.js                  # `display_number_sequence` 기반 `C-/F-/S-YYYYMMDD-0001` 예약번호 채번
    │   ├── sql.js                      # `toIso`, `likeTerm`(LIKE 와일드카드 이스케이프)
    │   ├── auth/                       # `password.js`(scrypt), `sessions.js`(auth_session), `middleware.js`(인증/권한/CSRF), `validation.js`, `userDto.js`, `mailer.js`, `social/providers.js`(카카오·구글 OAuth)
    │   ├── centers/                    # `dto.js`, `validation.js`(운영시간 정규식 포함)
    │   ├── programs/                   # `dto.js`, `rules.js`(회차/모집상태/변경감지), `enrollments.js`(취소정책/DTO)
    │   ├── facilities/                 # `dto.js`, `rules.js`(슬롯/겹침/운영시간/1시간 전 정책)
    │   ├── consultations/              # `dto.js`, `rules.js`(상태 전이 규칙)
    │   └── routes/                     # 14개 REST 라우터 (`health`, `auth`, `social`, `passwordReset`, `me`, `centers`, `programs`, `enrollments`, `facilities`, `consultations`, `governance`, `notices`, `images`, `inquiries`)
    └── test/                           # 백엔드 통합 테스트 14개 + 헬퍼 2개
```

---

## 2. 프론트엔드 화면 및 기능 현황

> **실행 모드 주의**: `client/src/Services/apiClient.js`에서 `VITE_API_MODE === 'mock'`(개발 모드 한정)이면 브라우저 `localStorage`/IndexedDB 기반 `MOCK_MODE`로 동작하고, **기본값은 `SERVER_MODE`(실제 백엔드 API 연동)**입니다. 아래 표는 **기본 `SERVER_MODE` 기준**으로 실제 API 연동 여부와 정적/더미 데이터 사용 여부를 구분했습니다.

### 2.1 라우팅(URL 해시 경로)별 전체 페이지 목록

| 해시 경로 (`#/...`) | 렌더링 페이지 | 접근 권한 | 비고 |
|---|---|---|---|
| `#/login` (기본값/빈 해시) | `LoginPage` | 누구나 | `?socialError=...&method=...` 쿼리 지원 |
| `#/signup` | `SignupPage` | 누구나 | 회원가입 + 아이디 중복 확인 |
| `#/forgot-password` | `ForgotPasswordPage` | 누구나 | 비밀번호 재설정 링크 요청 |
| `#/reset-password?token=...` | `ResetPasswordPage` | 누구나 | 메일 링크 토큰 확인 + 새 비밀번호 설정 |
| `#/main` | `MainPage` | 누구나 | 포털 메인 대시보드 |
| `#/centers` | `ServicePage` → `CenterFinderPage` | 누구나 | 10km 반경 필터는 로그인 사용자만 |
| `#/centers/:id` | `CenterDetailPage` | 누구나 | 센터 상세 |
| `#/center-register` | `CenterRegistrationPage` | `USER`, `CENTER_OPERATOR` | `MemberAccess allowOperator` |
| `#/programs` / `#/programs/:id` | `ProgramPage` | 누구나(신청은 `USER`) | 목록 / 상세 |
| `#/facilities` / `#/facilities/:id` | `FacilityPage` | 누구나(예약은 `USER`) | 목록 / 상세 |
| `#/schedules` | `ServicePage` → `SchedulePage` | 누구나 | 센터별 월간·일간 일정 |
| `#/reservations` / `#/reservations/:id` | `ReservationPage` | `USER` | 나의 예약 현황(내부 ID 및 `C-/F-/S-` 번호 모두 지원) |
| `#/mypage` | `MyPage` | `USER` | 마이페이지 대시보드 |
| `#/mypage/profile` | `MyPage (profileOnly)` | `USER` | 회원정보 관리(`MemberProfile`) |
| `#/operator` | `OperatorPage` | `CENTER_OPERATOR` (승인 센터 보유자) | 센터 운영자 워크스페이스 |
| `#/admin` 및 `#/admin/:section` | `AdminPage` | `ADMIN` | `:section` = `dashboard`, `applications`, `centers`, `members`, `notices`, `inquiries`, `content` (`programs`/`facilities`는 `content`로 매핑) |
| `#/notices` / `#/notices/:id` | `NoticePage` | 누구나(작성·수정·삭제는 `ADMIN`) | 목록 / 상세 |
| `#/notices/write` / `#/notices/:id/edit` | `NoticeWritePage` | `ADMIN` | 공지 작성 / 수정 |
| `#/events` | `ServicePage` (`EventList`) | 누구나 | `category=EVENT` 공지 카드 목록 |
| `#/support` | `CustomerSupportPage` | 누구나(문의 작성은 `USER`, `CENTER_OPERATOR`) | 고객센터 안내 + FAQ + 1:1 문의 게시판 |
| `#/guide` | `ServicePage` → `GuidePage` | 누구나 | 이용 안내(정적) |
| `#/center-intro`, `#/center-intro/:tab`, `#/location` | `CenterIntroPage` (`LocationPage` 래퍼) | 누구나 | 탭: `greeting`, `services`, `location` (`guide`는 `greeting`으로 폴백) |
| `#/terms` | `TermsPage` | 누구나 | 이용약관(정적 안내) |
| `#/privacy` | `PrivacyPolicyPage` | 누구나 | 개인정보 처리방침(정적 안내) |
| `#/account-link` | `ServicePage` | 누구나 | 외부 스포츠센터 계정 연동(**준비 중 안내만 표시**) |
| `#/dev/center-review` | `DevCenterReviewPage` | 개발+Mock+플래그+`ADMIN` | 서버 모드에서는 404(`missing`) 처리 |

### 2.2 페이지별 구현 UI·기능 및 API 연동 현황

| 페이지 | 실제 구현된 UI 및 기능 상세 | 호출 백엔드 API (`SERVER_MODE`) | 데이터 소스 구분 |
|---|---|---|---|
| **LoginPage** | 이메일·비밀번호 폼, 비밀번호 찾기 이동, 새 계정 만들기, 카카오/구글 소셜 로그인 버튼(`SocialLoginButtons`), 소셜 오류 메시지 표시(`EMAIL_IN_USE` 등), 로그인 후 이전 페이지 복귀(`loginNavigation`) 및 환영 토스트 | `POST /auth/login`<br>`GET /auth/me`<br>`GET /auth/social/{kakao\|google}/start` | **실제 API 연동** (`MOCK_MODE` 시 `MockLoginControl` 추가 표시) |
| **SignupPage** | 이름·아이디·이메일·비밀번호·비밀번호 확인·전화번호·생년월일 입력, **아이디 중복 확인 버튼**, 필수 약관/개인정보 체크박스 2개, 클라이언트+서버 필드별 에러 표시, 가입 후 로그인 이동 | `GET /auth/username-availability`<br>`POST /auth/signup` | **실제 API 연동** |
| **ForgotPasswordPage** | 이메일 입력·검증, 재설정 링크 발송 요청, 발송 안내 화면(가입 여부 미노출) | `POST /auth/password-reset/request` | **실제 API 연동** |
| **ResetPasswordPage** | 해시 쿼리 `?token=` 추출(중복 토큰 거부, `<meta name="referrer" content="no-referrer">`), 토큰 유효성/만료 검사, 새 비밀번호·확인 폼, 완료 후 URL에서 토큰 제거 | `POST /auth/password-reset/verify`<br>`POST /auth/password-reset/confirm`<br>`GET /auth/me` | **실제 API 연동** |
| **MainPage** | 4슬라이드 브랜드 배너 캐러셀(`MainBanner`, 드래그·키보드·자동전환·일시정지), 서비스 바로가기 7개, 인기 프로그램 TOP 3 카드, 나의 예약 현황(진행 중 건수 + 최근 3건 미리보기), 공지사항 최근 4건 | `GET /programs/popular`<br>`GET /me/reservations` *(비로그인/비회원도 호출됨 — 5절 버그 참고)*<br>`GET /notices?size=100` | 배너 4장 = **정적 에셋**(`bannerSlides.js`), 나머지 패널 = **실제 API 연동** |
| **CenterFinderPage** | 센터명/지역 검색창, 운동 종목 셀렉트, 로그인 사용자 전용 **내 주변 10km 이내 스위치**(브라우저 Geolocation 요청 → 클라이언트 Haversine 거리 계산), 센터 카드 그리드(운영상태·종목·거리·상세 링크) | `GET /centers?size=100` (`serverCenters.js` 캐시) | **실제 API 연동** (단, 검색·종목·10km 필터는 서버 쿼리가 아닌 클라이언트에서 수행) |
| **CenterDetailPage** | 센터 정적 지도 이미지(업로드 지도 이미지 없으면 프로젝트 내장 `CenterMap01~08.png` 폴백), 도로명/상세 주소, 평일·주말 운영시간, 휴무일 | `GET /centers?size=100` 캐시에서 `.find()` | **실제 API 연동** (단, `GET /centers/:id` 미호출, 시드 센터 지도는 정적 이미지 폴백) |
| **CenterRegistrationPage** | 센터 기본정보·운영시간(정규식 검증)·종목 체크박스(9종)·소개·시설정보·대표 이미지(필수, 5MB)·고정 지도 이미지(선택) 폼, **카카오 Geocoder 주소 좌표 확인 버튼**, 하단 `MyCenterApplications`(내 신청 내역·상태·반려사유) | `POST /images` (실패 시 `DELETE /images/:id` 롤백)<br>`POST /center-applications`<br>`GET /me/center-applications` | **실제 API 연동** (+ Kakao Maps Geocoder 외부 API) |
| **ProgramPage** | **목록**: 검색(프로그램명/센터/종목), 종목 필터, 센터 필터, 정렬(인기/최신/마감임박/수강료), 조건 초기화, 카드 그리드.<br>**상세**: 대표 이미지, 신청방식(즉시/상담), 일정·첫/다음 수업일·잔여석·신청기간, `즉시 신청` 시 확인 모달(`AdminConfirm`), `상담 후 신청` 시 상담 신청 모달(`ConsultationModal`: 연락처/방식/희망시간/문의/개인정보 동의 → 2단계 요약 확인 모달) | `GET /programs?size=100`<br>`GET /programs/:id`<br>`POST /programs/:id/applications`<br>`POST /programs/:id/consultations`<br>(`serverMemberData`의 `/me/*`로 중복/진행중 상태 판별) | **실제 API 연동** (검색/필터/정렬은 클라이언트 처리) |
| **FacilityPage** | **목록**: 검색, 시설 유형 필터, 센터 필터, 기준 날짜 선택, "선택 날짜 예약 가능 시설만" 체크박스.<br>**상세**: 시설 정보·이용안내, 날짜 선택, 시간대 슬롯 버튼 그리드(가능/예약완료/운영자차단/지난시간/휴관 등), 시작·종료 시간 선택(연속 슬롯 연장 가능), 실시간 서버 예상 이용료 견적, 예약 확인 모달(`AdminConfirm`) | `GET /facilities?size=100&date=...`<br>`GET /facilities/:id`<br>`GET /facilities/:id/slots?date=...`<br>`GET /facilities/:id/quote?...`<br>`POST /facilities/:id/reservations` | **실제 API 연동** (목록 검색/유형/센터 필터는 클라이언트 처리) |
| **SchedulePage** | 센터 선택, 일정 유형 필터(전체/프로그램/시설), 월 이동(이전/오늘/다음), 6주(42일) 월간 달력(날짜별 수업 건수·대관 가능 여부 표시), 선택 일자 상세 일정(프로그램 시간·상태, 시설별 시간칸 상태) | `GET /centers?size=100`<br>`GET /programs?centerId=...&size=100`<br>`GET /facilities?centerId=...&size=100`<br>`GET /facilities/:id/slots-range?from&to`<br>`GET /facilities/:id/slots?date` | **실제 API 연동** |
| **ReservationPage** | **목록**: 수강+대관+상담 통합 테이블(예약번호 `C-/F-/S-`, 유형, 명칭, 센터, 날짜/시간, 상태).<br>**상세**: 상세 정보, 상담 건은 `ConsultationRecords(onlyId)`(상세·수강 확정 동의·취소), 수강 건은 신청 취소 모달, 대관 건은 예약 변경/취소 모달(`ManagementModal`: 서버 가용 슬롯 및 견적 실시간 조회) | `GET /me/reservations`<br>`GET /me/reservations/:key`<br>`GET /me/facility-reservations/:id/slots`<br>`GET /me/facility-reservations/:id/quote`<br>`PATCH /facility-reservations/:id`<br>`POST /facility-reservations/:id/cancel`<br>`POST /program-applications/:id/cancel`<br>`POST /consultations/:id/confirm`<br>`POST /consultations/:id/cancel` | **실제 API 연동** |
| **MyPage** | 일반 회원 프로필 카드, **내 수강·상담 현황**(`진행 중`/`취소 내역` 탭 + `ConsultationRecords`), **내 시설 예약**(`진행 중`/`취소 내역` 탭 + 변경·취소 모달), 센터 등록 바로가기, 보유 승인 센터 있을 시 운영자 화면 링크, 내 센터 등록 신청 내역(`MyCenterApplications`).<br>`#/mypage/profile`: `MemberProfile`(이름·이메일·전화번호 수정 폼) | `GET /me/program-applications`<br>`GET /me/facility-reservations`<br>`GET /me/consultations`<br>`GET /me/center-applications`<br>`PATCH /me`<br>(취소·변경·확정 API는 ReservationPage와 동일) | **실제 API 연동** (단, `MemberProfile` 및 중복 호출 버그 존재 — 5절 참고) |
| **OperatorPage** | 7개 탭: ① **내 센터 관리**(카드·센터 삭제 승인 요청), ② **프로그램 등록**(`ProgramEditor`: 이미지 업로드 포함), ③ **프로그램 관리**(검색·센터필터·수정·활성화/비활성화 승인 요청, 신청자 있는 프로그램 주요 변경 시 변경 전후 확인 모달), ④ **신청자 관리**(프로그램별 신청자 이름·전화번호·신청일·상태), ⑤ **시설 관리**(`OperatorFacilities`: 목록/등록·수정/예약자 목록/시간 차단·해제), ⑥ **상담 관리**(`ConsultationRecords operator`: 상태 변경·운영자 전용 메모·상태 이력), ⑦ **승인 요청 현황**(`ApprovalRequests`) | `GET /operator/centers`, `/operator/programs`, `/operator/facilities`, `/operator/consultations`, `/approval-requests`, `/me/center-applications`<br>`POST/PATCH /programs`, `GET /operator/programs/:id/applications`<br>`POST/PATCH /facilities`, `GET /operator/facilities/:id/reservations`, `GET/POST/DELETE /operator/facilities/:id/blocks`<br>`PATCH /operator/consultations/:id`<br>`POST /approval-requests`<br>`POST/DELETE /images` | **실제 API 연동** |
| **AdminPage** | 7개 메뉴: ① **대시보드**(`ServerDashboard`: 통계 7종 + 최근 조치 기록 10건), ② **승인 관리**(공개·삭제 승인 요청 심사 + 센터 삭제 시 미처리 예약/상담/수강 경고 + 신규 센터 등록 신청 승인/반려/보류), ③ **스포츠센터 관리**(검색·운영 중지/재개·조치 이력), ④ **회원 관리**(이름/이메일 검색·권한 필터·이용 제한/해제·조치 이력), ⑤ **공지사항 관리**(목록·작성/수정/삭제), ⑥ **문의 관리**(`InquiryManagement`: 상태·유형 필터, 답변 등록/수정), ⑦ **콘텐츠 관리**(`ContentSupervision`: 프로그램·시설 감독 표, 강제 비활성화/제한 해제/공개 전환·조치 이력) | `GET /admin/center-applications`, `/admin/centers`, `/admin/members`, `/admin/programs`, `/admin/facilities`, `/approval-requests`, `/admin/audit-logs`, `/notices`, `/admin/inquiries`<br>`POST /admin/center-applications/:id/reviews`<br>`POST /admin/approval-requests/:id/reviews`<br>`PATCH /admin/centers/:id/operation`<br>`PATCH /admin/members/:id/restriction`<br>`PATCH /admin/{programs\|facilities}/:id/{restriction\|visibility}`<br>`DELETE /notices/:id`<br>`POST /admin/inquiries/:id/answer` | **실제 API 연동** (단, 문의 관리·대시보드·회원 검색 등에 이슈 존재 — 5절 참고) |
| **NoticePage / NoticeWritePage** | 공지 목록 테이블(고정 우선), 상세(조회수·첨부 이미지 갤러리·관리자 수정/삭제), 작성·수정 폼(유형 4종·제목·본문·상단고정·이미지 최대 5장 첨부/삭제) | `GET /notices?size=100`, `GET /notices/:id`<br>`POST /notices`, `PATCH /notices/:id`, `DELETE /notices/:id`<br>`POST/DELETE /images` | **실제 API 연동** |
| **CustomerSupportPage** | 고객센터 안내(가상 번호 `000-0000-0000`), 자주 묻는 질문(FAQ 7종 아코디언), **1:1 문의 게시판**(`InquiryBoard`: 회원·운영자 작성/내 목록/답변 확인/답변 전 수정·삭제) | `GET /me/inquiries`, `POST /inquiries`<br>`PATCH /inquiries/:id`, `DELETE /inquiries/:id` | 안내·FAQ = **정적 하드코딩**, 문의 게시판 = **실제 API 연동** |
| **ServicePage (`#/events`, `#/account-link`)** | `#/events`: `EVENT` 유형 공지 카드 목록(클릭 시 공지 상세 이동).<br>`#/account-link`: 외부 스포츠센터 계정 연동 안내 문구 | `GET /notices?category=EVENT&size=100` (`#/events`)<br>없음 (`#/account-link`) | `#/events` = **실제 API 연동**, `#/account-link` = **미구현 정적 안내** |
| **CenterIntroPage / GuidePage / TermsPage / PrivacyPolicyPage** | 플랫폼 소개(3탭 + `KakaoMap` 연성대학교 기준점 표시), 이용 안내, 이용약관, 개인정보 처리방침 | 백엔드 API 호출 없음 (`KakaoMap`은 카카오맵 JS SDK만 호출) | **정적 콘텐츠** |

---

## 3. 백엔드 API 및 주요 로직

### 3.1 공통 계약 및 에러 형식
- **Base Prefix**: 헬스체크 `/api/health`, 그 외 모든 업무 API `/api/v1` (총 **87개** 엔드포인트: 헬스체크 2개 + `/api/v1` 85개)
- **요청 ID**: 모든 응답 헤더에 `X-Request-Id` UUID 포함
- **공통 에러 형식**:
  ```json
  { "error": { "code": "ERROR_CODE", "message": "사용자 안내 메시지", "fieldErrors": {}, "requestId": "uuid" } }
  ```
- **JSON 요청 본문 제한**: `1mb` (단, `POST /api/v1/images`만 `express.raw` `5MB` 허용)

### 3.2 전체 API 엔드포인트 명세표 (87개)

#### A. 헬스체크 (`routes/health.js`)
| Method | Endpoint | 권한 | 요청 파라미터 / Body | 응답 형식 | 기능 설명 |
|---|---|---|---|---|---|
| `GET` | `/api/health` | 공개 | - | `{ status: "ok" }` | 서버 생존 확인 |
| `GET` | `/api/health/db` | 공개 | - | `{ status: "ok", mysqlVersion, timeZone }` (실패 503) | DB 연결 및 타임존(`+00:00`) 확인 |

#### B. 인증·세션·소셜·비밀번호 재설정 (`routes/auth.js`, `routes/social.js`, `routes/passwordReset.js`, `routes/me.js`)
| Method | Endpoint | 권한 | 요청 파라미터 / Body | 응답 형식 | 기능 설명 |
|---|---|---|---|---|---|
| `GET` | `/api/v1/auth/username-availability` | 공개 | Query: `username` | `{ available: boolean }` | 아이디 형식 검증 및 중복 여부 확인 (15분 60회 제한) |
| `POST` | `/api/v1/auth/signup` | 공개 | Body: `{ name, username, email, password, phone, birthDate, terms, privacy }` | `201 { user }` | 회원가입 (`USER` 고정 + `user_consent` 2건 트랜잭션, 자동 로그인 안 함) |
| `POST` | `/api/v1/auth/login` | 공개 | Body: `{ email, password }` | `200 { user }` + `Set-Cookie: playon_sid` | 이메일·비밀번호 로그인 (15분 10회 제한, 타이밍 공격 방어) |
| `POST` | `/api/v1/auth/logout` | 공개 | Cookie: `playon_sid` | `{ success: true }` + 쿠키 삭제 | 현재 세션 폐기 (`auth_session.revoked_at` 기록) |
| `GET` | `/api/v1/auth/me` | 공개 | Cookie: `playon_sid` | `{ user: UserDto \| null }` | 현재 로그인 사용자 조회 (비로그인 시 `null`) |
| `GET` | `/api/v1/auth/social/:provider/start` | 공개 | Path: `provider` (`kakao`\|`google`) | `302 Redirect` + 서명 쿠키 `playon_oauth` | 소셜 OAuth 인가 페이지로 리다이렉트 |
| `POST` | `/api/v1/auth/social/:provider/start` | 공개 | Path: `provider` | `{ authorizationUrl }` + 서명 쿠키 | 소셜 OAuth 인가 URL JSON 반환 *(FE 미호출)* |
| `GET` | `/api/v1/auth/social/:provider/callback` | 공개 | Query: `code`, `state`, `error` | `302` → `#/main` 또는 `#/login?socialError=...` | OAuth 콜백 처리(기존 로그인 / 신규 자동 가입+동의 저장) |
| `POST` | `/api/v1/auth/password-reset/request` | 공개 | Body: `{ email }` | `202 { accepted: true, message }` | 재설정 링크 생성(30분) 및 비동기 메일/콘솔 발송 (15분 5회) |
| `POST` | `/api/v1/auth/password-reset/verify` | 공개 | Body: `{ token }` | `{ status: "valid"\|"invalid"\|"expired" }` | 재설정 토큰 유효성 검증 |
| `POST` | `/api/v1/auth/password-reset/confirm` | 공개 | Body: `{ token, password }` | `{ reset: true }` + 세션 쿠키 삭제 | 비밀번호 변경 + 토큰 소진 + **모든 기기 세션 폐기** |
| `GET` | `/api/v1/me` | 로그인 | - | `UserDto` *(래핑 없음)* | 로그인 회원 본인 정보 조회 *(FE 미호출)* |
| `PATCH` | `/api/v1/me` | 로그인 | Body: `{ displayName?, phone?, email? }` | `UserDto` *(래핑 없음)* | 이름·전화번호 수정 (이메일 변경 시 400 거부) |

#### C. 센터 및 센터 등록 신청 (`routes/centers.js`)
| Method | Endpoint | 권한 | 요청 파라미터 / Body | 응답 형식 | 기능 설명 |
|---|---|---|---|---|---|
| `GET` | `/api/v1/centers` | 공개 | Query: `search`, `sport`, `latitude`, `longitude`, `radiusKm`(기본10, 최대50), `page`, `size` | `{ items: CenterDto[], total, page, size }` | 승인·운영 중 센터 목록 및 검색/종목/거리(`ST_Distance_Sphere`) 필터 |
| `GET` | `/api/v1/centers/:id` | 공개 | Path: `id` | `CenterDto` | 공개 센터 단건 상세 *(FE 미호출)* |
| `POST` | `/api/v1/center-applications` | `USER`, `CENTER_OPERATOR` | Body: `{ name, representative, contact, address, detailAddress?, latitude?, longitude?, sports[], description, facilities, operatingHours, weekdayHours?, weekendHours?, holidays?, imageId?, staticMapImageId? }` | `201 CenterApplicationDto` | 센터 등록 신청 제출 (동일 회원의 이름·주소 중복 방지) |
| `GET` | `/api/v1/me/center-applications` | `USER`, `CENTER_OPERATOR` | - | `{ items: CenterApplicationDto[], total }` | 내 센터 등록 신청 목록 |
| `GET` | `/api/v1/admin/center-applications` | `ADMIN` | Query: `status`, `page`, `size` | `{ items: CenterApplicationDto[], total, page, size }` | 전체 센터 등록 신청 목록 |
| `POST` | `/api/v1/admin/center-applications/:id/reviews` | `ADMIN` | Body: `{ status: APPROVED\|REJECTED\|HELD, reason?, version? }` | `CenterApplicationDto` | 센터 등록 심사 (승인 시 센터·종목·운영자 생성 + `USER`→`CENTER_OPERATOR` 승격) |
| `GET` | `/api/v1/admin/centers` | `ADMIN` | Query: `page`, `size` | `{ items: ManagedCenterDto[], total, page, size }` | 전체 센터 목록 (운영 중지·소프트 삭제 포함) |
| `PATCH` | `/api/v1/admin/centers/:id/operation` | `ADMIN` | Body: `{ suspended: boolean, reason }` | `ManagedCenterDto` | 센터 운영 중지/재개 + 감사 로그 기록 |

#### D. 프로그램 및 수강 신청 (`routes/programs.js`, `routes/enrollments.js`)
| Method | Endpoint | 권한 | 요청 파라미터 / Body | 응답 형식 | 기능 설명 |
|---|---|---|---|---|---|
| `GET` | `/api/v1/programs` | 공개 | Query: `search`, `sport`, `centerId`, `sort`(`popular`\|`newest`\|`deadline`\|`fee`), `page`, `size` | `{ items: ProgramDto[], total, page, size, sort }` | 공개 프로그램 목록·검색·정렬 |
| `GET` | `/api/v1/programs/popular` | 공개 | - | `{ items: (ProgramDto & { rank })[] }` | 인기 프로그램 TOP 3 (유효 신청 수 → 최근 신청 시각 → ID) |
| `GET` | `/api/v1/programs/:id` | 공개 | Path: `id` | `ProgramDto` | 공개 프로그램 상세 (비공개/제한/삭제 시 404) |
| `GET` | `/api/v1/operator/centers` | `CENTER_OPERATOR` | - | `{ items: OwnedCenterDto[] }` | 내가 ACTIVE 운영자인 센터 목록 (삭제 제외) |
| `GET` | `/api/v1/operator/programs` | `CENTER_OPERATOR` | Query: `centerId`, `search` | `{ items: ProgramDto(manager)[], total }` | 내 센터 프로그램 전체 (비공개·제한 포함) |
| `POST` | `/api/v1/programs` | `CENTER_OPERATOR` | Body: `{ centerId, name, sport, description, fee, capacity, startDate, endDate, weekdays[], startTime, endTime, applicationStart, applicationEnd, applicationType, managementStatus, imageId? }` | `201 ProgramDto(manager)` | 프로그램 등록 (초기 `visibility='PRIVATE'` 고정) |
| `PATCH` | `/api/v1/programs/:id` | `CENTER_OPERATOR` | Body: 수정 필드 + `version?`, `changeAcknowledged?`, `imageId?` | `ProgramDto(manager)` | 프로그램 수정 (신청자 있으면 정원 축소/방식 변경 차단, 주요 변경 시 `changeAcknowledged: true` 필수) |
| `GET` | `/api/v1/admin/programs` | `ADMIN` | Query: `centerId`, `search`, `page`, `size` | `{ items: ProgramDto(manager)[], total, page, size }` | 관리자 프로그램 감독 목록 |
| `PATCH` | `/api/v1/admin/programs/:id/restriction` | `ADMIN` | Body: `{ restricted: boolean, reason }` | `ProgramDto(manager)` | 프로그램 강제 제한/해제 + 감사 로그 |
| `POST` | `/api/v1/programs/:id/applications` | `USER` | Path: `id` | `201 EnrollmentDto` | 즉시 수강 신청 (`FOR UPDATE` 정원 검증, `C-` 번호 발급) |
| `POST` | `/api/v1/program-applications/:id/cancel` | `USER` | Body: `{ version? }` | `EnrollmentDto` | 수강 신청 취소 (첫 수업 시작 전까지만 가능) |
| `GET` | `/api/v1/me/program-applications` | `USER` | Query: `status`(`active`\|`cancelled`) | `{ items: EnrollmentDto[], total }` | 내 수강 신청 목록 |
| `GET` | `/api/v1/operator/programs/:id/applications` | `CENTER_OPERATOR` | Query: `status`(`active`\|`cancelled`) | `{ items: EnrollmentDto(withMember)[], total }` | 본인 센터 프로그램 신청자 목록 (이름·전화번호 포함) |

#### E. 시설 및 대관 예약 (`routes/facilities.js`)
| Method | Endpoint | 권한 | 요청 파라미터 / Body | 응답 형식 | 기능 설명 |
|---|---|---|---|---|---|
| `GET` | `/api/v1/facilities` | 공개 | Query: `search`, `centerId`, `type`, `date`, `page`, `size` | `{ items: FacilityDto[], total, page, size }` | 공개 시설 목록 (`date` 지정 시 그날 예약 가능 여부 `canReserve` 계산) |
| `GET` | `/api/v1/facilities/:id` | 공개 | Path: `id` | `FacilityDto` | 공개 시설 상세 |
| `GET` | `/api/v1/facilities/:id/slots` | 공개 | Query: `date` (`YYYY-MM-DD`) | `{ facilityId, date, bookingControl, slots[] }` | 특정 날짜 시간칸별 예약 가능/불가 사유 |
| `GET` | `/api/v1/facilities/:id/slots-range` | 공개 | Query: `from`, `to` (최대 42일) | `{ facilityId, from, to, bookingControl, days: { [date]: slots[] } }` | 월간 달력용 기간 시간칸 일괄 조회 |
| `GET` | `/api/v1/facilities/:id/quote` | 공개 | Query: `date`, `startTime`, `endTime` | `{ available, errors, estimatedFee }` | 예약 가능 여부 및 예상 이용료 견적 |
| `POST` | `/api/v1/facilities/:id/reservations` | `USER` | Body: `{ date, startTime, endTime }` | `201 ReservationDto` | 시설 대관 예약 (`FOR UPDATE` 겹침 검증, `F-` 번호 발급, 즉시 `CONFIRMED`) |
| `GET` | `/api/v1/me/facility-reservations` | `USER` | Query: `status`(`active`\|`cancelled`) | `{ items: ReservationDto[], total }` | 내 시설 예약 목록 |
| `GET` | `/api/v1/me/facility-reservations/:id/slots` | `USER` | Query: `date` | `{ facilityId, date, bookingControl, slots[] }` | 예약 변경용 시간칸 (본인 예약 시간 제외하고 가용 계산) |
| `GET` | `/api/v1/me/facility-reservations/:id/quote` | `USER` | Query: `date`, `startTime`, `endTime` | `{ available, errors, estimatedFee }` | 예약 변경용 가능 여부·견적 (본인 예약 시간 제외) |
| `PATCH` | `/api/v1/facility-reservations/:id` | `USER` | Body: `{ date, startTime, endTime, version? }` | `ReservationDto` | 시설 예약 변경 (이용 시작 1시간 전까지, 예약번호 유지, 요금 재계산) |
| `POST` | `/api/v1/facility-reservations/:id/cancel` | `USER` | Body: `{ version? }` | `ReservationDto` | 시설 예약 취소 (이용 시작 1시간 전까지) |
| `GET` | `/api/v1/operator/facilities` | `CENTER_OPERATOR` | Query: `centerId` | `{ items: FacilityDto(manager)[], total }` | 내 센터 시설 목록 (비공개·제한 포함) |
| `POST` | `/api/v1/facilities` | `CENTER_OPERATOR` | Body: `{ centerId, name, type, description, rules, location, maxCapacity?, openTime, closeTime, slotMinutes, hourlyFee, weekdays[], managementStatus, imageId? }` | `201 FacilityDto(manager)` | 시설 등록 (초기 `visibility='PRIVATE'` 고정) |
| `PATCH` | `/api/v1/facilities/:id` | `CENTER_OPERATOR` | Body: 수정 필드 + `version?`, `imageId?` | `FacilityDto(manager)` | 시설 수정 (미래 예약이 새 요일·시간·단위 밖으로 벗어나면 409 차단) |
| `GET` | `/api/v1/operator/facilities/:id/reservations` | `CENTER_OPERATOR` | Query: `date`, `status` | `{ items: ReservationDto(withMember)[], total }` | 시설 예약자 목록 (회원 이름·전화번호 포함) |
| `GET` | `/api/v1/operator/facilities/:id/blocks` | `CENTER_OPERATOR` | Query: `from` (기본 오늘) | `{ items: BlockDto[], total }` | 시설 차단 시간 목록 |
| `POST` | `/api/v1/operator/facilities/:id/blocks` | `CENTER_OPERATOR` | Body: `{ date, startTime, endTime, reason? }` | `201 BlockDto` | 시설 시간 차단 (기존 예약/차단 겹침 시 409) |
| `DELETE` | `/api/v1/operator/facilities/:id/blocks/:blockId` | `CENTER_OPERATOR` | Path: `id`, `blockId` | `{ id, removed: true }` | 시설 시간 차단 해제 (소프트 삭제) |
| `GET` | `/api/v1/admin/facilities` | `ADMIN` | Query: `centerId`, `search`, `page`, `size` | `{ items: FacilityDto(manager)[], total, page, size }` | 관리자 시설 감독 목록 |
| `PATCH` | `/api/v1/admin/facilities/:id/restriction` | `ADMIN` | Body: `{ restricted: boolean, reason }` | `FacilityDto(manager)` | 시설 강제 제한/해제 + 감사 로그 |

#### F. 상담 및 나의 예약 통합 현황 (`routes/consultations.js`)
| Method | Endpoint | 권한 | 요청 파라미터 / Body | 응답 형식 | 기능 설명 |
|---|---|---|---|---|---|
| `POST` | `/api/v1/programs/:id/consultations` | `USER` | Body: `{ contact, consultationMethod\|method, preferredContactTime?, message?, consent: true }` | `201 ConsultationDto` | 상담 신청 (`S-` 번호 발급, `consultation_history` 기록) |
| `GET` | `/api/v1/me/consultations` | `USER` | Query: `status`(`active`\|`closed`\|상태코드/라벨) | `{ items: ConsultationDto[], total }` | 내 상담 목록 (운영자 메모·이력 제외) |
| `POST` | `/api/v1/consultations/:id/cancel` | `USER` | Body: `{ version? }` | `ConsultationDto` | 상담 취소 (접수·진행 중·완료 상태에서 가능) |
| `POST` | `/api/v1/consultations/:id/confirm` | `USER` | Body: `{ version? }` | `201 { enrollment, consultation }` | 상담 완료 후 회원 수강 확정 (정원 재검증 + `program_application` 생성 + 상담 `CONFIRMED`) |
| `GET` | `/api/v1/operator/consultations` | `CENTER_OPERATOR` | Query: `status`, `programId`, `centerId` | `{ items: ConsultationDto(operator)[], total }` | 내 센터 상담 목록 (회원명·메모·상태 이력 포함) |
| `PATCH` | `/api/v1/operator/consultations/:id` | `CENTER_OPERATOR` | Body: `{ status?, memo?, version? }` | `ConsultationDto(operator)` | 상담 상태 전이·메모 저장 (`CONFIRMED` 직접 변경 불가) |
| `GET` | `/api/v1/me/reservations` | `USER` | - | `{ items: UnifiedReservation[], total }` | 나의 예약 현황 (수강 + 대관 + 상담 통합, 최근 변경순 정렬) |
| `GET` | `/api/v1/me/reservations/:key` | `USER` | Path: `key` (내부 UUID 또는 `C-/F-/S-` 예약번호) | `UnifiedReservation` | 내 예약 단건 상세 |

#### G. 승인·거버넌스·회원관리·감사로그 (`routes/governance.js`)
| Method | Endpoint | 권한 | 요청 파라미터 / Body | 응답 형식 | 기능 설명 |
|---|---|---|---|---|---|
| `POST` | `/api/v1/approval-requests` | `CENTER_OPERATOR` | Body: `{ kind: center\|program\|facility, targetId\|id, public\|desiredPublic?, reason }` | `201 ApprovalRequestDto` | 프로그램·시설 공개/비공개 전환 또는 센터 삭제 승인 요청 |
| `GET` | `/api/v1/approval-requests` | `CENTER_OPERATOR`, `ADMIN` | Query: `status`, `kind` | `{ items: ApprovalRequestDto[], total }` | 승인 요청 목록 (운영자는 내 센터만, 관리자는 전체 + 센터 삭제 시 `warnings` 포함) |
| `POST` | `/api/v1/admin/approval-requests/:id/reviews` | `ADMIN` | Body: `{ status: APPROVED\|REJECTED\|HELD, reason? }` | `ApprovalRequestDto` | 승인 요청 심사 (승인 시 공개 전환 또는 센터 소프트 삭제 + 잔여 요청 자동 반려) |
| `PATCH` | `/api/v1/admin/programs/:id/visibility` | `ADMIN` | Body: `{ public: boolean, reason }` | `{ id, visibility, managementStatus, restricted, version }` | 관리자 프로그램 직접 공개/비공개 전환 |
| `PATCH` | `/api/v1/admin/facilities/:id/visibility` | `ADMIN` | Body: `{ public: boolean, reason }` | `{ id, visibility, managementStatus, restricted, version }` | 관리자 시설 직접 공개/비공개 전환 |
| `GET` | `/api/v1/admin/members` | `ADMIN` | Query: `search`, `role`, `status`, `page`, `size` | `{ items: AdminMemberDto[], total, page, size }` | 전체 회원 목록 (이메일 마스킹 `a***@domain`) |
| `PATCH` | `/api/v1/admin/members/:id/restriction` | `ADMIN` | Body: `{ restricted: boolean, reason }` | `AdminMemberDto` | 회원 이용 제한/해제 (제한 시 `auth_session` 전부 즉시 폐기, 본인 계정 불가) |
| `GET` | `/api/v1/admin/audit-logs` | `ADMIN` | Query: `kind`, `targetId`, `actorId`, `page`, `size` | `{ items: AuditLogDto[], total, page, size }` | 관리자·운영 조치 통합 감사 로그 조회 |

#### H. 공지사항·이미지·고객센터 문의 (`routes/notices.js`, `routes/images.js`, `routes/inquiries.js`)
| Method | Endpoint | 권한 | 요청 파라미터 / Body | 응답 형식 | 기능 설명 |
|---|---|---|---|---|---|
| `GET` | `/api/v1/notices` | 공개 | Query: `category`, `search`, `page`, `size` | `{ items: NoticeDto[], total, page, size }` | 공지 목록 (상단 고정 → 최신순 → 번호 내림차순, 첨부 이미지 N+1 방지 일괄 조회) |
| `GET` | `/api/v1/notices/:id` | 공개 | Path: `id` | `NoticeDto` | 공지 상세 (호출 시마다 `views = views + 1` 원자적 증가) |
| `POST` | `/api/v1/notices` | `ADMIN` | Body: `{ title, content, category?, pinned?, images?: [{ id, alt? }] }` | `201 NoticeDto` | 공지 작성 (최대 이미지 5장, 감사 로그) |
| `PATCH` | `/api/v1/notices/:id` | `ADMIN` | Body: 수정 필드 + `images?`, `version?` | `NoticeDto` | 공지 수정 + 감사 로그 |
| `DELETE` | `/api/v1/notices/:id` | `ADMIN` | Path: `id` | `{ id, deleted: true }` | 공지 소프트 삭제 (`display_number` 미재사용) + 감사 로그 |
| `POST` | `/api/v1/images` | 로그인 | Raw binary (`image/jpeg\|png\|webp`, 최대 5MB), Header: `X-File-Name`, `X-Alt-Text` | `201 { id, url, name, mimeType, byteSize, alt }` | 매직 넘버 스니핑 검증 후 `image` + `image_data` 저장 |
| `GET` | `/api/v1/images/:id` | 공개 | Path: `id` | 이미지 바이너리 (`Cache-Control: public, max-age=86400, immutable`, `CORP: cross-origin`) | 업로드 이미지 서빙 |
| `DELETE` | `/api/v1/images/:id` | 로그인(업로더) | Path: `id` | `{ id, deleted: true }` | 미연결 본인 이미지 물리 삭제 (5개 테이블 참조 검사, 사용 중이면 409) |
| `POST` | `/api/v1/inquiries` | `USER`, `CENTER_OPERATOR` | Body: `{ category, title, content }` | `201 InquiryDto` | 1:1 문의 작성 |
| `GET` | `/api/v1/me/inquiries` | `USER`, `CENTER_OPERATOR` | - | `{ items: InquiryDto[], total }` | 본인 문의 목록 (답변 포함) |
| `GET` | `/api/v1/inquiries/:id` | 본인, `ADMIN` | Path: `id` | `InquiryDto` (관리자는 작성자 정보 포함) | 문의 단건 상세 *(FE 미호출)* |
| `PATCH` | `/api/v1/inquiries/:id` | 본인(`USER`, `CENTER_OPERATOR`) | Body: `{ category?, title?, content?, version? }` | `InquiryDto` | 답변 전(`WAITING`) 본인 문의 수정 (답변 후 409) |
| `DELETE` | `/api/v1/inquiries/:id` | 본인(`USER`, `CENTER_OPERATOR`) | Path: `id` | `{ id, deleted: true }` | 답변 전(`WAITING`) 본인 문의 소프트 삭제 |
| `GET` | `/api/v1/admin/inquiries` | `ADMIN` | Query: `status`, `category`, `search`, `page`, `size` | `{ items: InquiryDto(admin)[], total, page, size }` | 관리자 전체 문의 목록 (`WAITING` 우선 → 오래된 순) |
| `POST` | `/api/v1/admin/inquiries/:id/answer` | `ADMIN` | Body: `{ answer }` | `InquiryDto(admin)` | 관리자 답변 등록 및 수정 |

### 3.3 인증·로그인, 암호화 및 외부 계정 연동 구현 현황
1. **세션 기반 인증 (JWT 미사용)**:
   - 로그인 성공 시 `randomBytes(32).toString('base64url')` 토큰을 생성해 브라우저에는 `playon_sid` 쿠키(`httpOnly: true`, `sameSite: 'lax'`, `secure: isProduction`, `maxAge` 미설정 → 브라우저 종료 시 삭제)로 발급하고, DB `auth_session.token_hash`에는 **SHA-256 hex 해시**만 저장합니다.
   - 세션 고정(Session Fixation) 방지를 위해 로그인 시 기존 세션 쿠키가 있으면 먼저 폐기(`revoked_at = NOW(3)`)합니다.
   - 유휴 만료(`SESSION_IDLE_MINUTES`, 기본 120분)는 요청 시마다 60초 간격(`TOUCH_INTERVAL_SECONDS`)으로 `last_used_at`과 `expires_at`을 슬라이딩 연장합니다.
   - CSRF 방어: `SameSite=Lax` 쿠키 + `checkOrigin` 미들웨어(`GET`/`HEAD`/`OPTIONS` 외 요청에서 `Origin` 헤더가 있으면 `CLIENT_ORIGIN` 허용 목록 대조).
   - 이용 제한 회원(`RESTRICTED`): `requireAuth`에서 차단하며, 관리자가 제한 조치 시 해당 회원의 모든 활성 세션을 즉시 폐기합니다.
2. **비밀번호 해시 및 토큰 암호화**:
   - `server/src/auth/password.js`: Node 내장 `scrypt`(`N=16384, r=8, p=1`, 16바이트 랜덤 salt, 64바이트 키)로 해시 후 `scrypt$N$r$p$salt$hash` 형식으로 저장, `timingSafeEqual`로 검증합니다. 미가입 이메일 로그인 시도 시에도 `verifyAgainstDummy`를 실행해 타이밍 사이드채널을 방어합니다.
   - 비밀번호 재설정 토큰(`password_reset_token.token_hash`) 역시 원본을 DB에 저장하지 않고 SHA-256 해시만 저장하며, 30분 만료·1회 사용·재요청 시 이전 미사용 토큰 일괄 무효화·변경 시 전체 세션 폐기를 수행합니다.
   - 메일 발송(`server/src/auth/mailer.js`): `SMTP_HOST`가 설정되면 `nodemailer` SMTP 발송, 비어 있으면 서버 콘솔에 재설정 링크 출력(`console` 모드).
3. **외부 계정 연동 구현 여부**:
   - **카카오·구글 소셜 로그인 (`OAuth 2.0 Authorization Code`)**: **구현 완료** (`server/src/auth/social/providers.js`, `routes/social.js`).
     - `state` 및 구글용 PKCE(`S256`) 검증값을 `cookieParser(COOKIE_SECRET)` 기반 서명 쿠키(`playon_oauth`, 10분 만료, path `/api/v1/auth/social`)에 보관합니다.
     - 공급자 고유 ID(`id`/`sub`) 기준으로 `user_social_account`를 식별하며, **이메일만으로 기존 계정을 자동 통합하지 않습니다**(다른 방식으로 이미 가입된 이메일이면 `EMAIL_IN_USE`로 차단). 최초 소셜 로그인 시 검증된 이메일이 있으면 별도 화면 없이 `user` + `user_social_account` + `user_consent`를 자동 생성합니다.
   - **외부 스포츠센터 계정 연동 (`#/account-link`)**: **미구현** (프론트 안내 문구만 존재, 백엔드/DB 없음).

### 3.4 트랜잭션(`withTransaction`) 적용 로직 목록

> **참고**: 결제 및 환불 로직은 플랫폼 정책상 구현되어 있지 않습니다.

| 도메인 / 기능 | 라우트 | 트랜잭션 내 처리 내용 및 동시성 제어 |
|---|---|---|
| **회원가입** | `POST /auth/signup` | `user` INSERT + `user_consent` 2건(`TERMS`, `PRIVACY`) 원자적 저장, UNIQUE 충돌 시 409 변환 |
| **소셜 최초 가입** | `GET /auth/social/:provider/callback` | `user` + `user_social_account` + `user_consent` 2건 원자적 저장 |
| **비밀번호 재설정 확정** | `POST /auth/password-reset/confirm` | 토큰 행 `FOR UPDATE` → `user` 행 `FOR UPDATE` → 비밀번호 해시 갱신 + 미사용 토큰 무효화 + 모든 `auth_session` 폐기 |
| **비밀번호 재설정 요청** | `POST /auth/password-reset/request` | 기존 미사용 토큰 무효화 + 새 토큰 INSERT |
| **센터 등록 신청 심사** | `POST /admin/center-applications/:id/reviews` | `center_application FOR UPDATE` → 승인 시 `center` + `center_sport` + `center_operator` 생성 + `user.role` `USER`→`CENTER_OPERATOR` 승격 + `approval_audit` 2건(`ROLE_GRANTED`, `APPROVED`) |
| **센터 운영 중지/재개** | `PATCH /admin/centers/:id/operation` | `center FOR UPDATE` → `operation_status` 갱신 + 감사 로그 |
| **프로그램 등록 / 수정** | `POST/PATCH /programs` | 등록: 권한·이미지 확인 + `program` + `program_weekday`. 수정: `program FOR UPDATE` → 버전·신청자·상담 확인 + `program` + `program_weekday` 갱신 + 감사 로그 |
| **수강 신청 (즉시)** | `POST /programs/:id/applications` | `program FOR UPDATE`(정원 초과 방지) → 모집상태·중복신청·진행상담 확인 → `display_number_sequence` `C-` 채번 → `program_application` INSERT (스냅샷 포함) |
| **수강 신청 취소** | `POST /program-applications/:id/cancel` | `program_application FOR UPDATE` → 버전·첫 수업 전 여부 확인 → `CANCELLED` 갱신 |
| **시설 등록 / 수정** | `POST/PATCH /facilities` | 수정 시 `facility FOR UPDATE` → 기존 미래 예약이 새 운영 조건에 맞는지 검사 → `facility` + `facility_weekday` 갱신 + 감사 로그 |
| **시설 대관 예약** | `POST /facilities/:id/reservations` | `facility FOR UPDATE`(시간 겹침 방지) → 운영시간·센터상태·예약/차단 겹침 검사 → `F-` 채번 → `facility_reservation` INSERT |
| **시설 대관 변경** | `PATCH /facility-reservations/:id` | **잠금 순서 `facility` → `facility_reservation` `(FOR UPDATE)`로 교착 상태 방지** → 1시간 전 정책·겹침 검사(본인 제외) → 시간·예상요금 갱신 |
| **시설 대관 취소** | `POST /facility-reservations/:id/cancel` | `facility_reservation FOR UPDATE` → 1시간 전 정책 확인 → `CANCELLED` 갱신 |
| **시설 차단 / 해제** | `POST/DELETE /operator/facilities/:id/blocks` | `facility FOR UPDATE` → 예약/차단 겹침 확인 후 INSERT 또는 소프트 삭제 |
| **상담 신청 / 취소 / 상태변경** | `POST /programs/:id/consultations`, `POST .../cancel`, `PATCH /operator/consultations/:id` | `program` 또는 `consultation` `FOR UPDATE` → 중복·상태전이 검증 → `S-` 채번/갱신 + `consultation_history` INSERT |
| **상담 후 수강 확정** | `POST /consultations/:id/confirm` | **잠금 순서 `program` → `consultation` `(FOR UPDATE)`로 교착 방지** → `createEnrollment(source='CONSULTATION')` 재사용(정원 재검증 + `C-` 채번) → 상담 `CONFIRMED` + `confirmed_application_id` 연결 + `consultation_history` |
| **승인 요청 / 심사 / 직접 공개 / 강제 제한 / 회원 제한** | `governance.js`, `programs.js`, `facilities.js` | 대상 행 `FOR UPDATE` → 상태·충돌 재검증 → 상태 반영(센터 삭제 시 잔여 대기 요청 자동 반려, 회원 제한 시 `auth_session` 전부 폐기) + `approval_audit` 기록 |
| **공지사항 작성·수정·삭제** | `POST/PATCH/DELETE /notices` | `notice FOR UPDATE` → 본문·`notice_image` 순서 갱신 또는 소프트 삭제 + `approval_audit` 기록 |
| **이미지 업로드 / 삭제** | `POST/DELETE /images` | 업로드: `image` + `image_data` 1:1 INSERT. 삭제: `image FOR UPDATE` → 5개 테이블 참조 검사 후 양쪽 물리 DELETE |
| **문의 수정·삭제·답변** | `PATCH/DELETE /inquiries/:id`, `POST /admin/inquiries/:id/answer` | `inquiry FOR UPDATE`로 회원 수정·삭제와 관리자 답변 간 경합 방지 |

---

## 4. 데이터베이스 스키마 및 SQL 분석

### 4.1 전체 테이블 목록 (`server/db/schema.sql` — 총 26개 테이블, FK 57개, CHECK 48개)

| 분류 | 테이블명 | 주요 역할 |
|---|---|---|
| **회원/인증 (5)** | `user` | 회원 계정, 역할(`USER`/`CENTER_OPERATOR`/`ADMIN`), 계정상태(`ACTIVE`/`RESTRICTED`/`WITHDRAWN`), scrypt 해시 |
| | `user_consent` | 약관·개인정보 동의 이력(`TERMS`/`PRIVACY`/`MARKETING`/`LOCATION`) |
| | `user_social_account` | 카카오/구글 OAuth 공급자 ID(`provider`, `provider_user_id`) 연결 |
| | `password_reset_token` | 비밀번호 재설정 토큰 SHA-256 해시, 만료·사용 시각 |
| | `auth_session` | 로그인 세션 토큰 SHA-256 해시, 유휴 만료·폐기 시각 |
| **이미지 (2)** | `image` | 이미지 메타데이터(`storage_key`, `mime_type`, `byte_size <= 5MB`, 업로더) |
| | `image_data` | 이미지 원본 바이트(`MEDIUMBLOB`, `image`와 1:1 분리) |
| **센터 (4)** | `center` | 승인된 센터 정보, 좌표(`DECIMAL(10,7)`), 운영/영업 상태, 대표·지도 이미지 FK |
| | `center_sport` | 센터별 운영 종목 정규화 매핑 (`center_id`, `sport`) |
| | `center_operator` | 센터 운영자 멤버십(`ACTIVE`/`REVOKED`), 부여자·해제자 |
| | `center_application` | 센터 신규 등록 신청서(`proposed_sports` JSON, 심사 상태/사유, 승인 시 `approved_center_id` 연결) |
| **프로그램 (3)** | `program` | 운동 프로그램 정보, 기간/시간, 정원, 모집기간, 신청방식(`DIRECT`/`CONSULTATION`), 공개·모집·제한 상태 |
| | `program_weekday` | 프로그램 수업 요일 (`0=일` ~ `6=토`) |
| | `program_application` | 수강 신청 내역, `C-` 표시번호, 신청 시점 스냅샷(수강료·이름·일정 JSON), 생성 열 중복방지 |
| **시설/대관 (4)** | `facility` | 대관 시설 정보, 운영시간, 슬롯 단위(`30`/`60`/`120`분), 시간당 요금, 공개·예약제어·제한 상태 |
| | `facility_weekday` | 시설 운영 요일 (`0=일` ~ `6=토`) |
| | `facility_reservation` | 시설 대관 예약 내역, `F-` 표시번호, 날짜/시간, 상태(`CONFIRMED`/`PENDING`/`CANCELLED`), 예상 요금 |
| | `facility_blocked_time` | 운영자 설정 예약 불가 시간대(소프트 삭제 지원) |
| **상담 (2)** | `consultation` | 상담 신청 내역, `S-` 표시번호, 연락처/방식/동의시각, 상태 5단계, 운영자 메모, 확정 수강신청 FK |
| | `consultation_history` | 상담 상태 변경 이력(append-only) |
| **거버넌스 (2)** | `approval_request` | 프로그램·시설 공개/비공개 전환 및 센터 삭제 승인 요청, `request_number` 자동채번, 생성 열 중복방지 |
| | `approval_audit` | 관리자·운영 조치 통합 감사 로그(append-only, `previous_state`/`next_state` JSON) |
| **공지/문의 (3)** | `notice` | 공지사항(`display_number` AUTO_INCREMENT, 카테고리 4종, 상단고정, 조회수, 소프트 삭제) |
| | `notice_image` | 공지 첨부 이미지 순서 매핑 (`position` 1~5) |
| | `inquiry` | 고객센터 1:1 문의(유형 4종, `WAITING`/`ANSWERED`, 관리자 답변, 소프트 삭제) |
| **채번 (1)** | `display_number_sequence` | `C`/`F`/`S` 예약번호의 한국 날짜(`business_day`)별 일련번호 카운터 |

### 4.2 테이블별 핵심 컬럼·PK/FK·제약조건 요약

| 테이블 | PK | 주요 컬럼 및 타입 | FK 관계 | 핵심 UNIQUE / CHECK / 생성 열 |
|---|---|---|---|---|
| `user` | `id VARCHAR(128)` | `username VARCHAR(20)`, `display_name VARCHAR(50)`, `email VARCHAR(254)`, `phone VARCHAR(20)`, `birth_date DATE`, `role ENUM`, `account_status ENUM`, `password_hash VARCHAR(255)`, `deleted_at DATETIME(3)`, `version INT UNSIGNED` | `restricted_by → user(id)` | `UQ(username)`, `UQ(email)`, username 정규식 CHECK, `WITHDRAWN ↔ deleted_at` 일치 CHECK |
| `user_consent` | `id BIGINT AI` | `user_id`, `consent_type ENUM`, `consent_version VARCHAR(50)`, `agreed_at`, `withdrawn_at` | `user_id → user(id)` | `UQ(user_id, consent_type, consent_version)` |
| `user_social_account` | `id VARCHAR(128)` | `user_id`, `provider ENUM('KAKAO','GOOGLE')`, `provider_user_id VARCHAR(255)`, `provider_email` | `user_id → user(id)` | `UQ(provider, provider_user_id)` |
| `password_reset_token` | `id VARCHAR(128)` | `user_id`, `token_hash CHAR(64)`, `created_at`, `expires_at`, `used_at` | `user_id → user(id)` | `UQ(token_hash)`, `expires_at > created_at` |
| `auth_session` | `id VARCHAR(128)` | `user_id`, `token_hash CHAR(64)`, `user_agent`, `last_used_at`, `expires_at`, `revoked_at` | `user_id → user(id)` | `UQ(token_hash)`, `expires_at > created_at` |
| `image` | `id VARCHAR(128)` | `storage_key VARCHAR(512)`, `public_url`, `original_name`, `mime_type`, `byte_size BIGINT`, `uploaded_by`, `alt_text`, `deleted_at` | `uploaded_by → user(id)` | `UQ(storage_key)`, MIME 3종 CHECK, `0 < byte_size <= 5242880` |
| `image_data` | `image_id VARCHAR(128)` | `data MEDIUMBLOB` | `image_id → image(id)` | `image`와 1:1 분리(목록 조회 경량화) |
| `center` | `id VARCHAR(128)` | `name`, `region`, `address`, `detail_address`, `latitude/longitude DECIMAL(10,7)`, `operating_hours`, `weekday/weekend_hours`, `holidays`, `approval_status`, `operation_status`, `business_status`, `representative_image_id`, `static_map_image_id`, `deleted_at`, `version` | `representative_image_id`, `static_map_image_id → image(id) ON DELETE SET NULL`, `suspended_by → user(id)` | 위경도 범위 및 쌍 NULL 일치 CHECK, `SUSPENDED → suspended_at NOT NULL` |
| `center_sport` | `(center_id, sport)` | `center_id`, `sport VARCHAR(100)` | `center_id → center(id)` | `KEY(sport)` |
| `center_operator` | `id VARCHAR(128)` | `user_id`, `center_id`, `membership_status ENUM('ACTIVE','REVOKED')`, `granted_by/at`, `revoked_by/at`, `version` | `user_id/granted_by/revoked_by → user(id)`, `center_id → center(id)` | `UQ(user_id, center_id)`, `REVOKED ↔ revoked_at` |
| `center_application` | `id VARCHAR(128)` | `owner_id`, `proposed_*` 컬럼들, `proposed_sports JSON`, `representative_name`, `contact`, `approval_status`, `reviewed_by/at`, `review_reason`, `approved_center_id`, `version` | `owner_id/reviewed_by → user`, `approved_center_id → center`, 이미지 2종 → `image` | `UQ(approved_center_id)`, `JSON_TYPE(proposed_sports)='ARRAY' AND JSON_LENGTH>0`, `APPROVED → approved_center_id NOT NULL` |
| `program` | `id VARCHAR(128)` | `center_id`, `name`, `sport`, `description`, `image_id`, `fee DECIMAL(12,2)`, `start/end_date DATE`, `start/end_time TIME`, `capacity INT`, `application_start/end DATETIME(3)`, `application_type`, `visibility`, `recruitment_control`, `restricted*`, `created/updated_by`, `deleted_at`, `version` | `center_id → center`, `image_id → image`, `created_by/updated_by/restricted_by → user` | `fee >= 0`, `capacity > 0`, `start_date <= end_date`, `start_time < end_time`, `application_start <= application_end` |
| `program_weekday` | `(program_id, weekday)` | `program_id`, `weekday TINYINT UNSIGNED` | `program_id → program(id)` | `weekday BETWEEN 0 AND 6` |
| `program_application` | `id VARCHAR(128)` | `user_id`, `program_id`, `display_number VARCHAR(40)`, `enrollment_status`, `source`, `applied_at`, `cancelled_at/by`, `fee/program_name/center_name/schedule_snapshot`, `version`, **생성 열 `active_program_id`** | `user_id/cancelled_by → user`, `program_id → program` | `UQ(display_number)`, **`UQ(user_id, active_program_id)`**(회원·프로그램당 유효 신청 1건 DB 보장), `^C-([0-9]{8}\|L)-[0-9]{4,}$` |
| `facility` | `id VARCHAR(128)` | `center_id`, `name`, `type`, `description`, `rules`, `location`, `max_capacity`, `open/close_time TIME`, `slot_minutes SMALLINT`, `hourly_fee DECIMAL(12,2)`, `image_id`, `visibility`, `booking_control`, `restricted*`, `deleted_at`, `version` | `center_id → center`, `image_id → image`, `created_by/updated_by/restricted_by → user` | `open_time < close_time`, `slot_minutes IN (30,60,120)`, `hourly_fee >= 0` |
| `facility_weekday` | `(facility_id, weekday)` | `facility_id`, `weekday TINYINT UNSIGNED` | `facility_id → facility(id)` | `weekday BETWEEN 0 AND 6` |
| `facility_reservation` | `id VARCHAR(128)` | `user_id`, `facility_id`, `display_number`, `reservation_date DATE`, `start/end_time TIME`, `reservation_status`, `estimated_fee DECIMAL(12,2)`, `applied_at`, `cancelled_at/by`, `version` | `user_id/cancelled_by → user`, `facility_id → facility` | `UQ(display_number)`, `start_time < end_time`, `^F-([0-9]{8}\|L)-[0-9]{4,}$`, `CANCELLED ↔ cancelled_at` |
| `facility_blocked_time` | `id VARCHAR(128)` | `facility_id`, `blocked_date DATE`, `start/end_time TIME`, `reason`, `created_by/at`, `deleted_by/at` | `facility_id → facility`, `created_by/deleted_by → user` | `start_time < end_time` |
| `consultation` | `id VARCHAR(128)` | `program_id`, `user_id`, `center_id`, `display_number`, `contact`, `method ENUM('PHONE','VISIT')`, `preferred_contact_time`, `message`, `consented_at`, `status ENUM(5종)`, `confirmed_application_id`, `memo`, `cancelled_at`, `version` | `program_id → program`, `user_id → user`, `center_id → center`, `confirmed_application_id → program_application` | `UQ(display_number)`, `UQ(confirmed_application_id)`, `^S-...`, `CONFIRMED ↔ confirmed_application_id` |
| `consultation_history` | `id VARCHAR(128)` | `consultation_id`, `status ENUM(5종)`, `changed_by`, `changed_at` | `consultation_id → consultation`, `changed_by → user` | `KEY(consultation_id, changed_at)` |
| `approval_request` | `id VARCHAR(128)` | `request_number BIGINT AI`, `kind ENUM('CENTER','PROGRAM','FACILITY')`, `target_id`, `center_id`, `requester_id`, `reviewer_id`, `requested_target_version`, `base_public`, `desired_public`, `reason`, `review_reason`, `status`, **생성 열 `active_target_id`** | `center_id → center`, `requester_id/reviewer_id → user` | `UQ(request_number)`, **`UQ(kind, active_target_id)`**(대상당 대기/보류 요청 1건 DB 보장), `HELD/REJECTED → review_reason NOT NULL` |
| `approval_audit` | `id VARCHAR(128)` | `request_id`, `actor_id`, `action VARCHAR(50)`, `kind ENUM(6종)`, `target_id`, `reason`, `occurred_at`, `previous_state JSON`, `next_state JSON` | `request_id → approval_request`, `actor_id → user` | `kind`에 `INQUIRY` 미포함 |
| `notice` | `id VARCHAR(128)` | `display_number BIGINT AI`, `title`, `content`, `category ENUM(4종)`, `pinned`, `author_id`, `views BIGINT`, `created/updated/deleted_at`, `version` | `author_id → user` | `UQ(display_number)` |
| `notice_image` | `(notice_id, image_id)` | `notice_id`, `image_id`, `position TINYINT` | `notice_id → notice`, `image_id → image` | `UQ(notice_id, position)`, `position BETWEEN 1 AND 5` |
| `inquiry` | `id VARCHAR(128)` | `user_id`, `category ENUM(4종)`, `title VARCHAR(150)`, `content`, `status ENUM('WAITING','ANSWERED')`, `answer`, `answered_by/at`, `deleted_at`, `version` | `user_id/answered_by → user` | `CHAR_LENGTH(TRIM(title)) > 0`, `ANSWERED ↔ (answer & answered_by & answered_at NOT NULL)` |
| `display_number_sequence` | `(kind, business_day)` | `kind ENUM('C','F','S')`, `business_day DATE`, `current_value BIGINT`, `updated_at` | 없음 | `INSERT ... ON DUPLICATE KEY UPDATE current_value = LAST_INSERT_ID(current_value + 1)` |

**시드 데이터 (`server/db/seed.sql`)**:
- 데모 계정 3개: `demo-admin` (`admin@gmail.com`, `ADMIN`), `demo-operator` (`user1@gmail.com`, `CENTER_OPERATOR`), `demo-member` (`user2@gmail.com`, `USER`)
- 가상 센터 8개(`mock-anyang` ~ `mock-ansan`, 종목 17건), `demo-operator` → `mock-anyang` 운영자 연결
- 샘플 콘텐츠: 공개 프로그램 2개(`sample-prog-swim` 즉시, `sample-prog-pt` 상담), 공개 시설 1개(`sample-fac-badminton`), 공지 3개(`IMPORTANT` 고정 1, `MAINTENANCE` 1, `EVENT` 1)

### 4.3 주요 쿼리 및 DB 설계 특징
1. **공간 직선거리 계산**: `GET /api/v1/centers`에서 MySQL 내장 `ST_Distance_Sphere(POINT(c.longitude, c.latitude), POINT(?, ?))`를 사용해 반경 필터 및 거리순 정렬 수행.
2. **생성 열(Generated STORED Column) + UNIQUE 기반 조건부 유일성**:
   - `program_application.active_program_id`: `APPLIED` 상태일 때만 `program_id` 값을 가져 회원·프로그램당 활성 수강 신청 1건만 허용(취소 후 재신청 가능).
   - `approval_request.active_target_id`: `PENDING`/`HELD` 상태일 때만 `target_id` 값을 가져 대상당 미처리 승인 요청 1건만 허용.
3. **비관적 잠금(`FOR UPDATE`) 및 교착 상태(Deadlock) 방지**:
   - 수강 신청·프로그램 수정·상담 확정은 모두 `program` 행을 먼저 잠근 뒤 하위 행(`consultation` 등)을 잠금.
   - 시설 예약·예약 변경·차단·시설 수정은 모두 `facility` 행을 먼저 잠근 뒤 `facility_reservation`을 잠금.
4. **스칼라 서브쿼리 집계**: `PROGRAM_SELECT`에서 `GROUP_CONCAT(weekday)`, `COUNT(*)`(`applicant_count`), `MAX(applied_at)`을 함께 조회해 인기순 정렬 및 잔여석 계산에 활용.
5. **원자적 시퀀스 채번**: `display_number_sequence`에서 `LAST_INSERT_ID(current_value + 1)` 패턴으로 동시 신청 시에도 중복 없는 `C-/F-/S-YYYYMMDD-0001` 번호 발급.
6. **N+1 쿼리 잔존 구간**:
   - `GET /api/v1/facilities?date=...` (`facilities.js` 127~134행): 조회된 시설마다 `bookingContext()` 쿼리 2건(`facility_reservation`, `facility_blocked_time`)을 루프 내 순차 실행.
   - `GET /api/v1/approval-requests` (`governance.js` 163~166행): 관리자의 센터 삭제 대기 건마다 `centerWarnings()` 쿼리 3건을 루프 내 실행.
   - *(반면 `notices.js`의 `imagesOf`와 `consultations.js`의 `loadHistory`는 `IN (?)` 일괄 조회로 N+1을 방지함)*

---

## 5. 프론트엔드 - 백엔드 - DB 불일치 및 점검 사항 (중요)

### 5.1 집중 점검: 데모 관리자 대시보드 & 문의 관리 (`#/admin`, `#/admin/inquiries`)

동료 B가 미수정 영역으로 언급한 **관리자 대시보드 문의 관리**를 정밀 점검한 결과, 실제 코드에서 다음 문제들이 확인됩니다.

1. **관리자 대시보드(`#/admin`)에 문의 현황 통계 누락**:
   - `client/src/Services/serverAdminData.js`는 `applications`, `centers`, `members`, `programs`, `facilities`, `requests`, `audits` 7개 목록만 조회하고 `/admin/inquiries`는 조회하지 않습니다.
   - `AdminPage.jsx`의 `ServerDashboard`에도 7개 통계 카드만 있고 **답변 대기 문의 건수**가 표시되지 않습니다.
2. **비로그인 상태로 `#/admin/inquiries` 또는 `#/support` 접근 후 로그인 복귀 경로 누락**:
   - `client/src/Services/loginNavigation.js` 3행의 `protectedReturn` 정규식에 `inquiries`가 빠져 있어(`applications|centers|members|notices|programs|facilities|content`만 존재), `#/admin/inquiries`에서 로그인하면 `#/main`으로 튕깁니다.
   - 같은 파일 2행 `publicReturn`에도 `support`가 빠져 있어 `InquiryBoard.jsx` 21행의 `loginNavigation.remember('#/support')`가 `false`를 반환하고 무시됩니다.
3. **관리자 문의 답변의 감사 로그(`approval_audit`) 미기록**:
   - `AdminPage.jsx` 48행은 *"모든 조치는 서버에서 관리자 권한을 확인한 뒤 반영되며 조치 기록에 남습니다"*라고 안내하지만, `server/src/routes/inquiries.js`의 `POST /admin/inquiries/:id/answer`는 `writeAudit`을 호출하지 않습니다. (`schema.sql`의 `approval_audit.kind` ENUM에도 `'INQUIRY'`가 없음)
4. **`InquiryManagement.jsx`의 UI/상태 제어 문제**:
   - **검색·페이지네이션 누락**: 백엔드 `GET /admin/inquiries`는 `?search=`(제목·내용·작성자명)와 `?page=&size=`를 지원하지만, 프론트 `InquiryManagement.jsx`는 `status`·`category` 셀렉트만 제공하고 검색창·페이지네이션이 없습니다(`size: 100` 고정).
   - **답변 직후 목록에서 사라지는 UX**: 기본 필터가 `status = 'WAITING'`으로 고정되어 있어 답변 등록 즉시 `dataRevision` 재조회로 해당 행이 화면에서 사라지며, 방금 작성한 답변을 보거나 수정하려면 필터를 수동으로 바꿔야 합니다.
   - **`<details open={selected === row.id} onToggle={...}>` 제어 충돌 위험**: 네이티브 토글 상태를 React state(`selected`)로 제어하는 방식이며, 필터(`status`/`category`) 변경 시 `selected`가 초기화되지 않습니다.
   - **낙관적 잠금(`version`) 미검증**: `POST /admin/inquiries/:id/answer`는 `version` 검사를 하지 않아 두 관리자가 동시에 답변 수정 시 덮어쓰기가 발생합니다. (`inquiryApi.js`의 `updateInquiry`도 백엔드가 지원하는 `version`을 보내지 않음)

### 5.2 프론트엔드에 UI/기능이 있으나 백엔드 API 또는 DB가 없어 미연동인 항목

| 항목 | 프론트엔드 위치 | 현황 및 누락 사항 |
|---|---|---|
| **외부 스포츠센터 계정 연동** | `MainPage.jsx` 메뉴, `ServicePage.jsx` (`#/account-link`) | "기능은 준비 중입니다" 안내만 존재. 백엔드 API·DB 테이블 없음 |
| **로그인 상태 비밀번호 변경** | `MemberProfile.jsx` 12행 | "비밀번호 변경은 현재 제공되지 않습니다" 안내만 존재. 로그인 후 현재 비밀번호 검증 변경 API 없음(비로그인 이메일 재설정만 존재) |
| **운영자 센터 정보 수정** | `client/src/Services/centerApi.js` 11행 (`manageCenter = notConnected`) | 운영자가 승인된 센터의 운영시간·휴무일·`business_status`(임시 휴관 등)를 수정하는 API 및 UI 없음 |
| **결제 및 환불** | 전 화면 및 FAQ 안내 | 정책상 결제·환불 미구현(예상 금액만 표시, 관련 테이블/API 없음) |
| **구(舊) Mock 안내 문구 잔존** | `SignupPage.jsx` 42행, `TermsPage.jsx` 8행, `PrivacyPolicyPage.jsx` 11행, `MemberProfile.jsx` 12행, `AdminPage.jsx` 70행 | 실제 서버 연동·문의 게시판이 구현되었는데도 `"문의 접수 및 답변 기능은 아직 운영하지 않습니다"`, `"변경한 연락 정보는 이 기기에 저장됩니다"`, `"새로고침 후 복원하지 않는 항목입니다"` 등 과거 Mock 문구가 서버 모드에서도 그대로 노출됨 |

### 5.3 백엔드 API 또는 DB 스키마는 존재하지만 프론트엔드에서 미호출/미사용인 항목

| 구분 | 대상 | 설명 |
|---|---|---|
| **미호출 API** | `GET /api/v1/centers/:id` | `CenterDetailPage.jsx`가 단건 API 대신 `GET /centers?size=100` 목록 캐시에서 `.find()`로 찾음(100개 초과 시 조회 불가, 초기 로딩 중 "센터를 찾을 수 없습니다" 깜빡임 발생) |
| | `GET /api/v1/me` | 세션 조회는 `GET /auth/me`만 사용, `/me`는 `PATCH /me`만 호출 |
| | `POST /api/v1/auth/social/:provider/start` | 프론트는 `GET .../start` 리다이렉트만 사용 |
| | `GET /api/v1/inquiries/:id` | 목록 API 응답에 본문·답변이 포함되어 단건 조회 미사용 |
| | `PATCH /api/v1/admin/{programs\|facilities}/:id/visibility` (`public: false`) | `ContentSupervision.jsx`는 `public: true`만 호출하고, 숨김은 `restriction` API를 사용 |
| | `GET /api/health`, `GET /api/health/db` | 인프라 헬스체크 전용 |
| **미사용 서버 쿼리 파라미터** | `GET /centers` (`search`, `sport`, `latitude`, `longitude`, `radiusKm`, `page`), `GET /programs` (`search`, `sport`, `sort`, `page`), `GET /facilities` (`search`, `type`, `page`), `GET /notices` (`category`, `search`, `page`), `GET /admin/*` (`search`, `role`, `status`, `kind`, `page`), `GET /operator/*`, `GET /me/*` | 프론트가 `size=100`으로 전체 목록을 받아 클라이언트에서 필터·정렬·거리계산 처리. **데이터가 100건을 초과하면 누락 및 관리자 대시보드 통계 오차 발생** |
| **미사용 요청 필드** | `POST /operator/facilities/:id/blocks`의 `reason` | DB `facility_blocked_time.reason`과 백엔드 파라미터는 구현됐으나, `OperatorFacilities.jsx` 30행 차단 폼에 사유 입력란이 없고 `facilityApi.js`도 전송하지 않음 |
| **미구현 DB 컬럼/상태** | `user.account_status = 'WITHDRAWN'`, `user.deleted_at` | 회원 탈퇴 API·UI 없음 |
| | `user.email_verified_at` | 소셜 가입 시에만 기록, 일반 가입 이메일 인증 API 없음 |
| | `user_consent.withdrawn_at`, `MARKETING`/`LOCATION` | 약관 철회 및 선택 동의 API 없음 |
| | `user_social_account.unlinked_at` | 소셜 계정 연동 해제 API 없음 |
| | `center.business_status` (`TEMPORARILY_CLOSED`, `PREPARING`) | 시드 데이터로만 존재, 변경 API 없음 |
| | `facility_reservation.reservation_status = 'PENDING'` | 예약 시 항상 `CONFIRMED`로 저장되어 `PENDING` 생성 경로 없음 |
| | `program.deleted_at`, `facility.deleted_at` | 소프트 삭제 컬럼은 있으나 삭제 API 없음 |
| | `approval_request.requested_target_version` | 요청 시 저장만 하고 심사 승인 시 실제 버전 비교에 미사용 |

### 5.4 필드명·응답구조 불일치, 에러 처리 누락 및 잠재적 버그

| 심각도 | 위치 | 문제 상세 |
|---|---|---|
| **높음 (버그)** | `client/src/Services/memberProfileApi.js` 9행<br>`client/src/Components/MemberProfile/MemberProfile.jsx` 11~12행 | ① 백엔드 `PATCH /api/v1/me`는 `UserDto` 객체 자체를 반환하는데 프론트는 `return data?.user`로 읽어 항상 `undefined` 반환.<br>② `email` 입력란이 수정 가능 상태로 열려 있어 사용자가 이메일을 바꾸고 저장하면 서버가 `400 VALIDATION_FAILED`로 거부하며, `MemberProfile.jsx`가 `fieldErrors`를 폼에 표시하지 않아 원인 파악이 어려움.<br>③ `sessionStore.refresh()` 호출 시 `MemberAccess`가 컴포넌트를 재마운트해 저장 성공 토스트가 즉시 사라짐. |
| **높음 (버그)** | `client/src/Hooks/useReservations.js` 8행<br>`client/src/Hooks/useMyPage.js` 10행 | ① `useReservations`가 `enabled` 조건 없이 `useQuery`를 실행해 **비로그인/운영자/관리자가 메인 페이지(`#/main`)에 접속할 때마다 `GET /api/v1/me/reservations` 401/403 에러가 매번 발생**.<br>② `useMyPage`가 `serverMemberData`와 별개로 `useQuery(loadDashboard)`를 동시에 호출해 마이페이지 진입 시 `/me/program-applications`, `/me/facility-reservations`, `/me/consultations` 3개 API가 **이중 호출**됨. |
| **높음 (버그)** | `client/src/Utils/memberManagement.js` 11~21행<br>`MyPage.jsx` 42,46행 / `ReservationPage.jsx` 21행 | 백엔드가 시간 정책(첫 수업 시작 전 / 대관 이용 1시간 전)을 반영한 `canCancel`, `canEdit`, `cancelReason`/`reason`을 내려주지만, 프론트가 이를 무시하고 정적 상태 문자열 맵만 검사함. 이용 1시간 이내 예약·수업 시작 후 강좌도 버튼이 활성화돼 보이다가 클릭 시 서버 409 에러 발생. |
| **중간 (버그)** | `client/src/Pages/AdminPage/AdminPage.jsx` 79행<br>`client/src/Utils/adminData.js` 4행 | 관리자 회원 검색이 서버 `GET /admin/members?search=`를 호출하지 않고, 응답받은 마스킹 이메일(`u***@gmail.com`)을 클라이언트 `searchMembers()`로 필터링하므로 **이메일 앞부분으로 회원 검색이 불가능**함. |
| **중간 (버그)** | `client/src/Services/facilityApi.js` 43~46행 | `activateFacility`/`deactivateFacility`의 내부 `changeVisibility()`가 `MOCK_MODE` 분기 없이 `requireProgramMockUser()`를 호출함(`OperatorFacilities`가 `admin=true`로 서버 모드에서 호출될 경우 크래시). |
| **중간 (버그)** | `client/src/Pages/NoticePage/NoticeWritePage.jsx` 15행<br>`client/src/Pages/NoticePage/NoticePage.jsx` 24행 | ① 공지 수정 화면 진입 시 `GET /notices/:id`를 호출해 **수정 화면을 열 때마다 조회수가 +1 증가**.<br>② 공지 상세에서 삭제 후 `#/notices` 목록으로 이동하지 않아 삭제 직후 404 "공지사항을 찾을 수 없습니다." 화면으로 전환됨. |
| **중간 (동시성)** | 프론트 `Services/*Api.js` 전반 | 백엔드는 `center_application`, `program_application`, `facility_reservation`, `consultation`, `notice`, `inquiry`에 낙관적 잠금(`version` → `409 STALE_VERSION`)을 구현했지만, 프론트에서 `version`을 보내는 곳은 `programApi.js`와 `facilityApi.js` 수정 2곳뿐이며 나머지 6개 도메인 변경 요청은 `version`을 미전송. |
| **중간 (동기화)** | `client/src/Pages/OperatorPage/OperatorPage.jsx` 27행, `47행` | ① 탭 전환 시 `serverOperatorData.reload()`만 호출하고 `dataRevision`은 올리지 않아, 신청자(`useOperatorApplicants`)·시설 예약/차단(`FacilityReservations`)의 `useQuery`는 서버 모드에서 갱신되지 않음.<br>② 관리자가 일반 회원의 센터 신청을 승인해 `CENTER_OPERATOR`로 승격시켜도, 해당 회원의 프론트 `sessionStore`는 새로고침 전까지 `USER`로 남아 일반회원 API 호출 시 403 가능. |
| **낮음 (검증)** | `signupValidation.js`, `accountRecovery.js`, `useFacilityEditor.js`, `LoginPage.jsx` | ① 비밀번호 최대 128자 검증이 백엔드에만 존재.<br>② 시설 `location`·`maxCapacity`는 프론트 신규 등록 시 필수이나 백엔드(`facilities/rules.js`)는 선택/빈문자 허용.<br>③ `LoginPage.jsx`가 `useLoginPage()`의 `pending`을 버튼 `disabled`에 연결하지 않음.<br>④ `client/src/Services/centerApi.js`는 프로젝트 내 어디에서도 import되지 않는 미사용 파일.<br>⑤ 센터 삭제 승인 시 `center_operator.membership_status`는 `ACTIVE`로 남음(조회 쿼리에서 `center.deleted_at IS NULL`로 필터링됨). |

### 5.5 보안 및 민감 정보 점검 사항

1. **소스 코드 내 하드코딩 여부**:
   - Git 추적 중인 `.js`/`.jsx` 코드에는 실제 DB 비밀번호, OAuth Secret, API 키가 하드코딩되어 있지 않습니다. (`server/src/app.js` 31행의 `test-only-cookie-secret`은 테스트용 기본값이며, 실제 서버 기동 시 `config.js`가 환경변수 `COOKIE_SECRET`을 필수로 요구함)
   - `server/db/seed.sql`에는 데모 계정 3개의 이메일과 `scrypt` 해시만 저장되어 있으며 평문 비밀번호는 없습니다.
2. **로컬 워크스페이스 민감 파일 존재 (공유 시 주의 필수)**:
   - 현재 워크스페이스에 실제 시크릿 값이 채워진 로컬 파일이 존재합니다:
     - `server/.env` (로컬 DB 비밀번호, `COOKIE_SECRET`, 카카오·구글 OAuth Client Secret 등 설정됨)
     - `server/.env.rds` (**실제 AWS RDS 호스트, DB 계정, DB 비밀번호 설정됨**)
     - `client/.env.local` (`VITE_KAKAO_MAP_KEY` 설정됨)
     - `REVIEW_ACCOUNTS.md` (데모 계정 평문 비밀번호 기재)
   - 위 파일들은 모두 `.gitignore`에 포함되어 있고 `git ls-files` 기준 Git에 추적되지 않으나, **폴더 압축·백업 등으로 외부 공유 시 반드시 제외**해야 합니다.
3. **AWS RDS SSL/TLS 미설정**:
   - `server/.env.rds`에 `DB_SSL_CA`가 설정되어 있지 않아(`server/src/config.js` 52행), `npm run dev:rds` / `start:rds` 실행 시 인증서 검증 없이 RDS에 연결됩니다. 운영/공유 환경에서는 AWS RDS `global-bundle.pem`을 지정해 TLS를 활성화해야 합니다.
4. **비밀번호 재설정 메일 콘솔 노출**:
   - 현재 `server/.env`에 `SMTP_HOST`가 비어 있어 비밀번호 재설정 요청 시 원본 토큰이 포함된 URL이 서버 콘솔 로그에 평문 출력됩니다(개발·시연용 동작이므로 운영 배포 전 SMTP 설정 필요).
