# PLAYON 프론트엔드 QA 보고서

검수일: 2026-11-16 · 작업 방식: 읽기·실행 검증. **이 보고서 외의 소스, 설정, 의존성 및 기존 사용자 저장 데이터를 수정하지 않았다.** 발견한 오류는 고치지 않았다.

## A. 전체 검수 요약

**최종 판단: 주요 기능 수정 후 재검수 필요.** 단일 Mock 상태 안에서 신청·예약·취소·승인과 화면 간 데이터 연결은 기존 자동화 검사를 통과했다. 그러나 저장소를 공유하는 두 상태의 갱신으로 신청 내역이 유실되는 문제, 실제 수업 회차가 없는 프로그램의 신청 허용, 신청 날짜와 반복 일정의 불일치, 공지사항 빈 상태 누락을 추가 재현했다. 실제 브라우저 기능·시각 검수는 완료하지 못했다.

### 검수 환경과 격리

- Windows / PowerShell, Node.js `v24.22.1`, React + ReactDOM, Vite 실행 버전 `8.3.8`.
- 대상: `client/src`, 테스트 19개 파일, 자산, 설정 및 기존 인수인계 문서. 실제 서버·DB는 대상 환경에 연결되지 않았다.
- 작업 시작 시 `client`의 소스·설정·테스트·자산·문서 등 247개 파일을 SHA-256으로 기록했다. 제외: `node_modules`, `dist`, `.vite` 같은 생성물 디렉터리.
- `%TEMP%/playon-qa-3ddd8bc9706d4d1fb3811a346de606b2/client`에 격리 복제본을 만들어 검사했다. 원본 `.env.local`은 복사하지 않았다. 설치된 패키지만 연결하고 Vite 캐시·빌드 결과는 복제본에 생성했다. 패키지를 설치하거나 버전을 변경하지 않았다.
- 추가 데이터 재현은 프로세스 메모리의 Map 저장소와 복제본 서비스 인스턴스에서 수행했다. 기존 브라우저의 localStorage·IndexedDB를 읽어 초기화하거나 테스트 데이터로 덮어쓰지 않았다.
- 브라우저 접근 호스트가 사용 불가였다. Windows computer-use 스킬로 대체 확인을 시도했으나 현재 브라우저 URL을 충분히 확인하지 못해 도구가 중단했다. 이후 UI 조작은 진행하지 않았다. 새 테스트 주소 `127.0.0.1:5187`용 서버만 임시 실행했다. 기존 `localhost:5173` 저장소를 사용하지 않았다.
- 실제 API 키, 토큰, 비밀번호 및 사용자 저장 데이터는 보고서·로그에 출력하지 않았다.

### 실행 명령과 결과

모든 프로젝트 검사는 임시 복제본의 `client`를 작업 디렉터리로 사용했다.

| 명령/검사 | 결과 | 범위 |
|---|---|---|
| `npm.cmd run build` | PASS | 214개 모듈 변환, 프로덕션 번들 생성. import/자산 해석 성공 |
| `npm.cmd run lint` | PASS | ESLint 오류 출력 없음 |
| `node --test` | PASS | **96개 중 96개 통과**, 실패·취소·건너뜀 0, 약 2.77초 |
| `node ../repro.mjs` | 예상한 문제 3건 재현 | 날짜 불일치, 회차 없는 강좌, 두 상태 간 저장 덮어쓰기 |
| `node ../ssr-qa.mjs` | 문제/정책 공백 확인 | 빈 공지 렌더링, 운영자 등록 제한, 센터 종목 필터 부재; 퀵 메뉴 7개 href 확인 |
| `node ../extra-qa.mjs` | PASS | 회원가입 검증 및 미연결 거부, 달력 보조 함수, 13개 SSR 뷰 렌더링 |
| 실제 브라우저 콘솔·Network·화면 크기별 검사 | NOT TESTED | 도구의 브라우저 URL 확인 제한으로 중단 |

PowerShell의 `npm.ps1`은 실행 정책에 의해 차단되어, 정책을 바꾸지 않고 `npm.cmd`로 실행했다. `package.json`에 `test` 스크립트는 없다. 기존 `tests/*.test.js`를 Node 내장 테스트 러너로 실행했다. SSR은 HTML 생성 검사이며 `useEffect`, 실제 클릭, 화면 배치 및 네트워크 렌더링까지 검증하지 않는다. IndexedDB·Geolocation·지도 SDK 테스트에는 테스트 드라이버/대역이 포함되어 있다.

### 항목 집계

아래 숫자는 **B절의 QA 행**을 집계한 것이며, 자동화 테스트 96개의 개수와 다르다. 한 행은 병기한 동작 묶음에 대한 판정이다. PASS도 반드시 행에 적힌 서비스·함수·SSR 범위로 한정한다.

| 전체 QA 항목 | PASS | PARTIAL | FAIL | NOT IMPLEMENTED | NOT TESTED |
|---:|---:|---:|---:|---:|---:|
| 112 | 71 | 8 | 4 | 9 | 20 |

PASS는 실행 증거가 있는 범위에만 부여했다. 코드만 확인한 실제 UI 동작은 NOT TESTED에 `정적 분석`으로 표시했다. 실제 인증·메일·서버 저장이 없는 상태는 의도된 미연결이며, 프론트엔드 오류와 별도로 구분했다.

## B. 기능별 검수 결과

### 파일 경로 읽는 법

표의 경로는 특별한 설명이 없으면 `client/src/` 기준이다. `tests/`는 `client/tests/` 기준이다. 다음 경로들은 관련 기능을 실제로 구현하는 파일들이다.

| 영역 | 주요 파일 |
|---|---|
| 시작·라우팅 | `main.jsx`, `App.jsx`, `Services/routeUtils.js`, `Services/loginNavigation.js` |
| 공통 레이아웃 | `Components/PortalLayout.jsx`, `Components/PortalLayout.css`, `Components/MemberMenu.jsx`, `Components/Footer/Footer.jsx`, `Components/Footer/Footer.css` |
| 인증 | `Services/sessionStore.js`, `Services/sessionStoreCore.js`, `Services/sessionApi.js`, `Hooks/useSession.js`, `Utils/roles.js`, `Components/MemberAccess.jsx`, `Components/AdminAccess.jsx`, `Components/MockLoginControl.jsx` |
| 로그인·가입·재설정 | `Pages/LoginPage/`, `Pages/SignupPage/`, `Pages/ForgotPasswordPage/`, `Pages/ResetPasswordPage/`, `Hooks/useLoginPage.js`, `Hooks/useSignupPage.js`, `Services/signupValidation.js`, `Services/authApi.js` |
| 배너·메인 | `Components/MainBanner/MainBanner.jsx`, `MainBanner.css`, `bannerSlides.js`, `Hooks/useBannerSlider.js`, `Hooks/bannerTiming.js`, `Pages/MainPage/MainPage.jsx`, `Hooks/useMainPage.js` |
| 센터·등록 | `Data/MockCenters.js`, `Data/centerMapFiles.js`, `Services/centerApplicationStoreCore.js`, `Services/centerApplicationApi.js`, `Hooks/useCenterApplications.js`, `Hooks/useCenterRegistration.js`, `Utils/centerApplications.js`, `Utils/centerSearch.js`, `Pages/CenterFinderPage/`, `Pages/CenterDetailPage/`, `Pages/CenterRegistrationPage/` |
| 지도 | `Components/KakaoMap/KakaoMap.jsx`, `Services/mapApi.js`, `Services/projectLocation.js`, `Services/centerAddressApi.js`, `Services/centerMapAssets.js`, `Assets/CenterMaps/` |
| 프로그램·공통 상태 | `Services/programState.js`, `Services/programStoreCore.js`, `Services/programApi.js`, `Utils/programs.js`, `Utils/programCatalog.js`, `Utils/enrollments.js`, `Hooks/useProgramData.js`, `Hooks/usePrograms.js`, `Components/ProgramEditor/`, `Pages/ProgramPage/`, `Pages/OperatorPage/` |
| 시설·일정 | `Data/MockFacilities.js`, `Services/facilityStoreCore.js`, `Services/facilityApi.js`, `Services/scheduleApi.js`, `Utils/facilities.js`, `Utils/schedules.js`, `Hooks/useFacilities.js`, `Hooks/useFacilityBooking.js`, `Hooks/useFacilityEditor.js`, `Hooks/useSchedule.js`, `Components/OperatorFacilities/`, `Components/FacilityEditor/`, `Pages/FacilityPage/`, `Pages/SchedulePage/` |
| 회원 신청·예약 | `Data/MockMember.js`, `Services/memberApi.js`, `Services/reservationApi.js`, `Services/memberManagementApi.js`, `Utils/memberManagement.js`, `Utils/reservationPreview.js`, `Hooks/useMyPage.js`, `Hooks/useReservations.js`, `Hooks/useMemberManagement.js`, `Components/MemberManagement/ManagementModal.jsx`, `Pages/MyPage/`, `Pages/ReservationPage/` |
| 관리자·공지 | `Pages/AdminPage/`, `Pages/NoticePage/NoticePage.jsx`, `NoticeWritePage.jsx`, `Services/noticeStoreCore.js`, `Services/noticeApi.js`, `Hooks/useNotices.js`, `Utils/noticePresentation.js`, `Utils/noticeImages.js`, `Components/NoticeImages/` |
| 이미지·조회·알림 | `Services/imageStorageCore.js`, `imageStorage.js`, `resourceImages.js`, `mockStorage.js`, `queryState.js`, `apiConnection.js`, `Hooks/useUploadImage.js`, `useQuery.js`, `useToast.js`, `Components/ImagePicker/`, `Components/ContentImage.jsx`, `Components/Toast/`, `Utils/formFeedback.js`, `Utils/toastLayout.js` |

폴더는 실제 `Assets`, `Components`, `Data`, `Hooks`, `Pages`, `Services`, `Utils`로 분리되어 있다. 앱은 React Router 대신 해시 경로와 `useSyncExternalStore(hashchange)`를 사용한다. 컴포넌트 JSX와 페이지 CSS는 별도 파일이다. 실제 파일을 이동하거나 import를 수정하지 않았다.

### 로그인·권한

| 기능 | 검수 결과 | 관련 파일 | 확인 근거 | 비고 |
|---|---|---|---|---|
| A01 회원가입 필수·이메일·생년월일·약관 입력 검증 | PASS | `Services/signupValidation.js` | 추가 QA-08 정상/오류 입력 실행 | 폼 클릭·포커스는 별도 미검증 |
| A02 실제 회원가입·아이디 중복 확인 완료 | NOT IMPLEMENTED | `Services/authApi.js` | QA-08 두 함수의 미연결 오류 반환 확인 | 고의로 가짜 가입 성공을 만들지 않음 |
| A03 이메일·비밀번호 실제 로그인 | NOT IMPLEMENTED | `Hooks/useLoginPage.js`, `Services/sessionApi.js` | 정적 분석: 서버 인증 어댑터 미연결 | Mock 버튼과 구분 |
| A04 일반회원·운영자·관리자 Mock 로그인 및 로그아웃 상태 | PASS | `Services/sessionStoreCore.js` | `memberSession`, `adminManagement`, `programFlow` 테스트 | 실제 비밀번호 검증 아님 |
| A05 로그인 후 기본 메인 경로와 허용된 일회성 복귀 경로 | PASS | `Services/loginNavigation.js` | `imageStorageLogin` 테스트 | 실제 주소창 이동은 미검증 |
| A06 로그인 전후 헤더 아이콘·회원명·역할별 목적지 | PASS | `Components/MemberMenu.jsx`, `Utils/roles.js` | `usabilityRendering`, `usability` SSR/함수 테스트 | 화면 배치·툴팁 실제 표시 미검증 |
| A07 로그아웃·늦은 인증 응답 경쟁 및 개발 모드 제한 | PASS | `Services/sessionStoreCore.js` | `memberSession`, `adminManagement` 실행 | 실제 서버 로그아웃은 별도 미연결 |
| A08 비로그인/일반회원의 관리자 기능 접근 제한 | PASS | `Components/AdminAccess.jsx`, `Services/centerApplicationApi.js`, `Services/noticeApi.js` | `adminServiceFlow`, `adminManagement` 실행 | Mock 서비스·SSR 범위, 서버 보안 아님 |
| A09 다른 회원 신청·예약 조회/취소 제한 | PASS | `Services/programStoreCore.js`, `facilityStoreCore.js` | `programManagement`, `facilityReservations` 실행 | memberId 기반 검사 |
| A10 다른 운영자의 프로그램·시설·상세 신청자 수정/조회 제한 | PASS | `Services/programStoreCore.js`, `facilityStoreCore.js` | 소유권 예외 테스트 실행 | 브라우저에 있는 Mock 데이터 자체를 보안 저장소로 간주하지 않음 |
| A11 운영자 계정의 새 센터 등록 및 신청내역 접근 | PARTIAL | `Components/MemberAccess.jsx`, `Services/centerApplicationStoreCore.js` | 추가 QA-05: 운영자 거부 SSR/API 확인 | 일반회원 등록→승인 흐름은 있음. 운영자 추가 등록 정책 공백, C-05 |
| A12 로그아웃 후 마이페이지 URL 접근 시 실제 로그인 이동 | NOT TESTED | `Components/MemberAccess.jsx` | 정적 분석: effect에서 replace 구현 | SSR은 effect를 실행하지 않음 |
| A13 비밀번호 재설정 입력·토큰 추출 및 미연결 처리 | PASS | `Pages/ResetPasswordPage/`, `Services/routeUtils.js` | `accountRecovery` 테스트 및 QA-10 SSR | 토큰을 실제로 검증한 것이 아님 |
| A14 실제 메일 발송·일회용 토큰 검증·비밀번호 변경·소셜 인증 | NOT IMPLEMENTED | `Services/`, `Pages/ForgotPasswordPage/`, `Pages/LoginPage/` | 미연결 서비스의 가짜 성공 부재를 테스트 | 서버/OAuth 설정 필요 |

### 메인페이지·배너·공지

| 기능 | 검수 결과 | 관련 파일 | 확인 근거 | 비고 |
|---|---|---|---|---|
| M01 배너 4개 자산·텍스트·독립 CTA 경로 연결 | PASS | `Components/MainBanner/bannerSlides.js` | 번들 자산 해석, QA-10/기존 SSR 및 경로 분석 | 이미지 디코딩·육안 품질 미검증 |
| M02 5초 타이머·끝→처음 순환·취소·재시작·스와이프 방향 | PASS | `Hooks/bannerTiming.js` | `bannerTiming` 테스트 | 실제 5초 재생·드래그는 별도 미검증 |
| M03 페이드·호버 정지·재생 버튼·인디케이터 실제 조작 | NOT TESTED | `Components/MainBanner/MainBanner.jsx`, `MainBanner.css`, `Hooks/useBannerSlider.js` | 정적 분석: 구현 존재 | effect·포인터·브라우저 애니메이션 미실행 |
| M04 퀵 메뉴 7개 목적지 href | PASS | `Pages/MainPage/MainPage.jsx` | QA-07 SSR에서 7개 링크 확인 | centers/programs/facilities/schedules/events/center-register/account-link |
| M05 할인·혜택·외부 계정 연동 실기능 | NOT IMPLEMENTED | `Pages/ServicePage/ServicePage.jsx` | 정적 분석: 준비 상태 화면 연결 | 링크가 존재하는 것과 서비스 완료는 다름 |
| M06 인기 TOP 3·유효 신청수·최근 신청·ID 동률 정렬 | PASS | `Services/programStoreCore.js`, `Utils/programs.js` | `programCatalog`, `programManagement`, `programFlow` | 취소 신청 제외, 순위 재계산 확인 |
| M07 인기 카드의 센터명·정원·모집 상태·상세/전체보기 경로 | PASS | `Pages/MainPage/MainPage.jsx` | `programFlow` SSR 및 `programCatalog` 실행 | 목록/상세는 동일 프로그램 ID |
| M08 인기/목록/상세 동일 프로그램 이미지 참조 | PASS | `Services/programState.js`, `Components/ContentImage.jsx` | `facilityFlow`, `imageStorageLogin` 서비스/SSR | 실제 로딩·비율은 미검증 |
| M09 메인·마이페이지 예약 원천 및 변경·취소 반영 | PASS | `Hooks/useMainPage.js`, `Services/programStoreCore.js` | `programFlow`, `facilityFlow` | 날짜 의미 불일치는 C-03으로 별도 FAIL |
| M10 비로그인 메인의 개인 신청·예약 차단 | PASS | `Hooks/useReservations.js`, `Pages/MainPage/MainPage.jsx` | `programFlow` 게스트 SSR·서비스 거부 | Mock 범위 |
| M11 관리자 공지 공개·상세 링크·작성일·삭제 반영 | PASS | `Services/noticeStoreCore.js`, `Pages/MainPage/MainPage.jsx` | `adminManagement`, `usabilityRendering` | 게시글 번호/날짜 함수 검사 포함 |
| M12 공지 0건 시 메인/목록의 빈 데이터 안내 | FAIL | `Hooks/useNotices.js`, `Components/QueryState.jsx` | QA-04 빈 UL/빈 tbody 실제 SSR 확인 | C-04 |
| M13 퀵 메뉴 hover/focus 및 배너 모바일 외관 | NOT TESTED | `Pages/MainPage/MainPage.css`, `Components/MainBanner/MainBanner.css` | 정적 분석: CSS 존재 | 육안 통과 판정 불가 |

### 센터 등록·승인·찾기·지도

| 기능 | 검수 결과 | 관련 파일 | 확인 근거 | 비고 |
|---|---|---|---|---|
| C01 필수항목·연락처·시간 형식·이미지 검증 및 오류 순서 | PASS | `Utils/centerApplications.js`, `Utils/formFeedback.js` | `centerApplications`, `centerMapsHoursToast`, `usability` | 실제 스크롤·포커스는 미검증 |
| C02 신청 저장→PENDING→승인/반려→공개 목록 | PASS | `Services/centerApplicationStoreCore.js` | `centerApplications`, `adminServiceFlow` | 승인 전·반려·중지 제외 |
| C03 승인 후 프로그램/시설 소유권 연동 | PASS | `Services/programState.js`, `programStoreCore.js` | `programFlow`, `facilityFlow` | USER 소유자도 승인 센터 운영 가능 |
| C04 승인/중지·최소 신청 필드 새 인스턴스 복원 | PASS | `Services/centerApplicationStoreCore.js` | `adminManagement` 재생성 테스트 | 실제 브라우저 새로고침은 미검증 |
| C05 신규 센터 대표/정적지도 이미지 및 모든 신청 필드 영속성 | PARTIAL | `Services/centerApplicationStoreCore.js` | 정적 분석: 공개 필드만 저장, 이미지·일부 입력은 제외 | 새로고침 시 이미지/일부 입력 복원 안 함. 실제 서버 저장 미연결 |
| C06 기존 8개 센터·고유 ID·주소·좌표 유효성 | PASS | `Data/MockCenters.js` | `centerSearch`, `centerMapsHoursToast` | 실제 업체가 아닌 가상 명칭 |
| C07 센터명·지역 검색 및 검색 결과 없음 | PASS | `Utils/centerSearch.js`, `Pages/CenterFinderPage/` | `centerSearch`, QA-06 SSR | 입력 상호작용 자체는 미검증 |
| C08 센터 운동 종목 필터 | NOT IMPLEMENTED | `Pages/CenterFinderPage/CenterFinderPage.jsx` | QA-06 SSR/정적 분석: 종목 태그만 존재 | C-06, 검색 조건은 이름·지역 |
| C09 10km Haversine 계산·정렬·좌표 없는 센터 제외 | PASS | `Utils/centerSearch.js` | `centerSearch`, `centerApplications` | 직선거리, 사용자 좌표를 임의 생성하지 않음 |
| C10 위치 권한 거절·시간초과·비보안 환경 오류 매핑 | PASS | `Services/geolocationApi.js` | `centerSearch` 대역 테스트 | 실제 권한 팝업은 미검증 |
| C11 토글 ON/OFF·로그아웃 초기화·검색과 결합 실제 UI | NOT TESTED | `Hooks/useNearbyCenters.js`, `Pages/CenterFinderPage/` | 정적 분석: 사용자 key 재마운트·요청번호 폐기 | 실제 위치 사용 안 함 |
| C12 ID+주소별 8개 정적 지도 이미지 매핑·누락 fallback | PASS | `Data/centerMapFiles.js`, `Services/centerMapAssets.js` | `centerMapsHoursToast`, 8개 파일 존재·번들 해석 | 타 센터 이미지로 대체하지 않음 |
| C13 센터 상세 주소·평일/주말·휴무/미확정 운영시간 | PASS | `Utils/centerDetail.js`, `Pages/CenterDetailPage/` | `centerDetail` 실행 | 카드 확장 대신 상세 라우트 |
| C14 센터 찾기에 실제 지도/신규 승인 마커 | NOT IMPLEMENTED | `Pages/CenterFinderPage/` | 목록 중심 구조, 실시간 지도 없음 | 기존 요구의 선택 범위. 정적 지도 상세와 구분 |
| C15 센터 소개 4탭·기존 location 경로 호환 | PASS | `Services/routeUtils.js`, `Pages/CenterIntroPage/` | `centerApplications` 경로 테스트, QA-10 탭별 SSR | 클릭·키보드·레이아웃은 미검증 |
| C16 키 미설정 지도 안내 및 SDK 단일 로딩·실패/취소 정리 | PASS | `Services/mapApi.js`, `Components/KakaoMap/` | `mapApi` 대역 테스트, QA-10 키 없는 SSR | 실제 지도 SDK 성공 아님 |
| C17 실제 키로 연성대학교 지도·마커·확대/축소 | NOT TESTED | `Components/KakaoMap/KakaoMap.jsx` | 환경 이름·값 존재만 확인 | API/도메인/네트워크/콘솔 실제 확인 필요 |
| C18 등록 오류/성공 Toast 표시·4초 닫힘·중복 클릭·포커스 | NOT TESTED | `Hooks/useCenterRegistration.js`, `Components/Toast/` | 정적 분석: 검증 후 중단·lock·단일 알림·4초 구현 | 검증 함수와 화면 효과를 구분 |

### 프로그램·수강신청·이미지

| 기능 | 검수 결과 | 관련 파일 | 확인 근거 | 비고 |
|---|---|---|---|---|
| P01 승인된 소유 센터 프로그램 등록/수정/삭제·외부 운영자 차단 | PASS | `Services/programStoreCore.js` | `programManagement`, `programFlow` | 삭제 후 기존 신청 내역 유지 |
| P02 필수명·종목·수강료·기간·시간·정원·모집기간 기본 검증 | PASS | `Utils/programs.js` | `programManagement` | 실제 회차 존재 검증은 P03 실패 |
| P03 운영 기간에 수업 요일이 없는 프로그램 차단 | FAIL | `Utils/programs.js`, `Services/programStoreCore.js` | QA-02 저장·신청 성공, 회차 0건 재현 | C-02 |
| P04 신청/마이페이지 날짜와 실제 첫 수업 날짜 일치 | FAIL | `Services/programStoreCore.js` | QA-01 금요일 내역/월요일 첫 수업 재현 | C-03 |
| P05 목록 검색·센터/종목 필터·4종 정렬·상세 라우트 | PASS | `Utils/programCatalog.js`, `Pages/ProgramPage/` | `programCatalog`, `programFlow` | UI 입력 조작 미검증 |
| P06 비로그인·잘못된 역할 신청 제한 | PASS | `Services/programStoreCore.js`, `Services/programApi.js` | `programFlow`, `programManagement` | 프론트 Mock 검사 |
| P07 모집 예정/종료·정원 초과·동일 회원 중복 신청 차단 | PASS | `Services/programStoreCore.js` | `programManagement`, `programCatalog` | 단일 인스턴스 범위 |
| P08 신청/취소→마이페이지·메인·신청수·인기순 반영 | PASS | `Services/programStoreCore.js`, `Hooks/useProgramData.js` | `programFlow` 전체 서비스+SSR 흐름 | APPLIED/CANCELLED 정규화 |
| P09 취소 내역 유지·중복 취소·수강 중 취소 정책 | PASS | `Utils/memberManagement.js`, `Utils/enrollments.js` | `memberManagement`, `programManagement` | 환불·실제 결제 취소 없음 |
| P10 프로그램 메타데이터·신청 저장 및 복원 | PASS | `Services/mockStorage.js`, `programStoreCore.js` | `programManagement`, `programCatalog` 재생성 | 동시 갱신 유실은 X03 실패 |
| P11 이미지 파일 형식·5MB·교체/삭제·저장 실패 정리 | PASS | `Services/resourceImages.js`, `Utils/centerApplications.js` | `imageStorageLogin`, `programManagement` | 파일 시그니처 서버 검증 별도 |
| P12 IndexedDB Blob·imageId 연결·복원·늦은 URL 결과 폐기 | PASS | `Services/imageStorageCore.js`, `programState.js` | `imageStorageLogin`, `facilityFlow` | 테스트 드라이버/독립 상태 기준 |
| P13 실제 파일 선택 미리보기·새로고침 후 이미지 렌더링 | NOT TESTED | `Hooks/useUploadImage.js`, `Components/ImagePicker/` | 정적 분석: preview 및 URL 해제 구현 | 실제 브라우저 IndexedDB/디코딩 미검증 |
| P14 구형 imageName만 있는 이미지 자동 복구 | PARTIAL | `Services/programState.js`, `client/INTEGRATION.md` | 원본 Blob/imageId 없으면 재선택 필요 | 기존 문서에도 제한 명시 |
| P15 프로그램 등록 완료 Toast | PARTIAL | `Pages/OperatorPage/OperatorPage.jsx` | 정적 분석: onSaved 후 inline role=status 메시지 | 요청한 Toast 대신 인라인 피드백 |
| P16 자신의 프로그램 신청자·신청일·상태 조회 | PASS | `Services/programStoreCore.js`, `Pages/OperatorPage/` | `programFlow`, 소유권 테스트 | 다른 센터 조회는 거부 |
| P17 실제 이미지 서버 업로드·영구 저장 | NOT IMPLEMENTED | `Services/resourceImages.js`, `imageStorage.js` | 개발용 저장 어댑터 | 서버 업로드 성공을 반환하지 않음 |

### 시설 대관·예약

| 기능 | 검수 결과 | 관련 파일 | 확인 근거 | 비고 |
|---|---|---|---|---|
| F01 승인 센터 시설 등록/수정/비공개·소유권 제한 | PASS | `Services/facilityStoreCore.js` | `facilityReservations`, `facilityFlow` | 소프트 삭제, 이전 예약 보존 |
| F02 시설 이미지·이름·유형·요금·요일·시간·단위 검증 | PASS | `Utils/facilities.js`, `Services/resourceImages.js` | `facilityReservations`, `facilityFlow`, `imageStorageLogin` | 저장·모델 검증 범위 |
| F03 예약 불가 시간 추가/해제 및 다른 센터 제한 | PASS | `Services/facilityStoreCore.js` | `facilityReservations`, `facilityFlow` | 이미 예약된 구간 차단 거부 |
| F04 목록·센터검색·유형/센터·날짜/가능 여부 필터 조작 | NOT TESTED | `Pages/FacilityPage/FacilityPage.jsx`, `Hooks/useFacilities.js` | 정적 분석: 컨트롤·필터 존재; QA-10 기본 SSR | 실제 입력·목록 전환 미검증 |
| F05 시설 상세·가용 슬롯·날짜별 조회 서비스 | PASS | `Services/facilityApi.js`, `facilityStoreCore.js` | `facilityFlow`, `facilityReservations` | 브라우저 클릭은 미검증 |
| F06 선택 시간·이용 요금 계산·Mock 예약 저장 | PASS | `Services/facilityStoreCore.js`, `Utils/facilities.js` | `facilityFlow` 견적·예약 검증 | 예상 요금, 결제/환불 아님 |
| F07 비로그인 예약·타 회원 변경·취소 차단 | PASS | `Services/facilityStoreCore.js`, `programStoreCore.js` | `facilityReservations` | 단일 Mock 서비스 범위 |
| F08 과거 날짜/시간·운영 요일/시간 외·단위 오류 차단 | PASS | `Utils/facilities.js` | `facilityReservations` | 자유문구 휴무 정책은 F14 |
| F09 겹치는 예약·동일 시설 충돌·차단 구간 예약 차단 | PASS | `Services/facilityStoreCore.js` | `facilityReservations` | 인접 [시작,종료) 예약 허용, 단일 인스턴스 |
| F10 취소 후 시간 재개방·내역 보존·중복 취소 차단 | PASS | `Services/facilityStoreCore.js` | `facilityReservations`, `facilityFlow` | 상태 CANCELLED |
| F11 예약 변경→이전 시간 재개방·새 구간 점유·다른 예약 충돌 | PASS | `Services/facilityStoreCore.js` | `facilityReservations`, `facilityFlow` | 본인 현재 예약만 충돌에서 제외 |
| F12 확정/대기 상태 구분 및 변경·취소 정책 | PASS | `Utils/memberManagement.js`, `Utils/facilities.js` | `memberManagement`, `facilityReservations` | 대기는 변경 불가/취소 가능, 시간 점유 |
| F13 시설 예약→마이페이지·메인·공개 일정 갱신 | PASS | `Services/programStoreCore.js`, `scheduleApi.js` | `facilityFlow` 교차 서비스 및 SSR | 실제 브라우저 재렌더 미검증 |
| F14 공휴일/자유문구 휴무일·익일 시설 운영 처리 | PARTIAL | `Utils/facilities.js`, `client/INTEGRATION.md` | 정적 분석: 알려진 범위만 해석; 시설은 당일 시작<종료 | 정책 및 구조 확장 필요 |
| F15 예약 확인 모달·완료 Toast 실제 표시 | NOT TESTED | `Hooks/useFacilityBooking.js`, `Components/AdminConfirm.jsx` | 정적 분석: 확인·pending·Toast 구현 | UI 효과 테스트 없음 |
| F16 기존 미래 예약을 깨뜨리는 시설 운영시간 변경 제한 | PASS | `Services/facilityStoreCore.js` | `facilityReservations` | 미래 예약 보존 검사 |
| F17 다른 운영자의 상세 시설 예약 정보 조회 차단 | PASS | `Services/facilityStoreCore.js`, `facilityApi.js` | `facilityReservations` | 공개 슬롯과 운영자 상세 조회 분리 |
| F18 브라우저 여러 탭·여러 사용자/서버의 동시 예약 보장 | PARTIAL | `Services/programStoreCore.js`, `facilityStoreCore.js` | 단일 메모리 동기 검사만 존재, QA-03 저장 경쟁 재현 | 실제 DB 트랜잭션 필요 |

### 센터 일정·마이페이지

| 기능 | 검수 결과 | 관련 파일 | 확인 근거 | 비고 |
|---|---|---|---|---|
| S01 월간 42칸·이전/다음 달 보조 함수 및 연도 경계 | PASS | `Utils/schedules.js` | QA-09, QA-10 SSR | 버튼 실제 클릭 미검증 |
| S02 오늘·날짜·센터·유형 선택 UI | NOT TESTED | `Pages/SchedulePage/SchedulePage.jsx` | 정적 분석: 핸들러 존재 | 실제 달력 상태 전환 미검증 |
| S03 프로그램 기간·요일·시간의 반복 일정 도출 | PASS | `Services/programStoreCore.js` | `facilityReservations`, QA-01/02 일정 조회 | 신청 날짜와의 불일치는 P04 FAIL |
| S04 프로그램 수정·삭제/센터 비공개 후 공개 일정 재계산 | PASS | `Services/programStoreCore.js` | `programManagement`, `facilityReservations` | 영구 회차 테이블이 아닌 파생 조회 |
| S05 시설 운영·예약·차단·변경·취소 후 가용 시간 반영 | PASS | `Services/facilityStoreCore.js`, `scheduleApi.js` | `facilityFlow`, `facilityReservations` | 동일 공통 상태를 조회 |
| S06 공개 일정에 회원명·연락처·예약 ID 미포함 | PASS | `Services/scheduleApi.js`, `programStoreCore.js` | `facilityReservations` 공개 DTO 검사 | 프로그램/시설 ID와 개인 예약 ID를 구분 |
| S07 일정에서 상세 페이지 이동 | NOT TESTED | `Pages/SchedulePage/SchedulePage.jsx` | 정적 분석: program/facility href 구현 | 실제 클릭 미검증 |
| U01 회원 프로필·신청·예약·등록 내역·회원별 조회 | PASS | `Pages/MyPage/MyPage.jsx`, `Services/memberApi.js` | `programFlow`, `facilityFlow`, `memberSession` | 실제 개인정보 API 없음 |
| U02 신청 취소·예약 변경/취소 서비스와 메인 동일 상태 | PASS | `Services/memberManagementApi.js`, `programStoreCore.js` | `memberManagement`, `programFlow`, `facilityFlow` | 취소 내역 유지 |
| U03 마이페이지 관리 모달 ESC·포커스·모바일 버튼 | NOT TESTED | `Components/MemberManagement/ManagementModal.jsx` | 정적 분석: dialog·close·pending 구현 | 실제 키보드 검증 필요 |
| U04 운영자 소유 센터·프로그램·시설·신청자·예약 조회 | PASS | `Pages/OperatorPage/`, `Components/OperatorFacilities/` | `programFlow`, `facilityFlow` | 소유 센터 APPROVED 조건 |
| U05 실제 회원정보 수정·센터 소유권 검증·권한 발급 | NOT IMPLEMENTED | `Services/memberApi.js`, `sessionApi.js` | 정적 분석: 실제 서버 미연결 | Mock 승인과 실제 권한 발급 구분 |

### 공통 데이터·공지 관리·품질

| 기능 | 검수 결과 | 관련 파일 | 확인 근거 | 비고 |
|---|---|---|---|---|
| X01 잘못된 import·누락 모듈·구문·미사용 변수 검사 | PASS | `App.jsx`, `client/vite.config.js`, `client/eslint.config.js` | 빌드/ESLint 실행 성공 | 런타임 모든 분기 보장은 아님 |
| X02 공통 프로그램/신청/시설/예약 상태와 화면 간 갱신 | PASS | `Services/programState.js`, `Hooks/useProgramData.js` | `programFlow`, `facilityFlow` | 한 탭/인스턴스 범위 |
| X03 같은 저장소에 두 인스턴스가 갱신 시 데이터 보존 | FAIL | `Services/programStoreCore.js`, `Services/mockStorage.js` | QA-03 먼저 저장한 신청 유실 재현 | C-01, Mock 범위 데이터 손실 |
| X04 손상 JSON·저장 차단·프로덕션 Mock 인증 거부 | PASS | `Services/mockStorage.js`, `sessionStoreCore.js` | `adminManagement`, `imageStorageLogin` | 실패 경고/메모리 fallback, 실제 내구성 보장 아님 |
| X05 비동기 조회 취소·unmount 후 응답·이미지 경합 | PARTIAL | `Hooks/useQuery.js`, `Services/programState.js` | 이미지 경합은 테스트 통과; query cleanup은 정적 분석 | 실제 네트워크/React 전환 경쟁 미검증 |
| X06 공지 생성·수정·삭제·고정·권한 제한 | PASS | `Services/noticeStoreCore.js`, `noticeApi.js` | `adminManagement`, `usabilityRendering` | Mock 처리 |
| X07 표시번호/UUID 분리·수정/삭제 후 번호 유지·한글 날짜 | PASS | `Services/noticeStoreCore.js`, `Utils/noticePresentation.js` | `usability`, `usabilityRendering` | 번호/시간은 서버 발급으로 교체 필요 |
| X08 공지 이미지 5장·각 5MB·형식·교체/삭제·URL 정리 | PASS | `Utils/noticeImages.js`, `Services/noticeStoreCore.js` | `usability` 테스트, `usabilityRendering` SSR | 실제 파일 선택·육안 미검증 |
| X09 공지 이미지 새로고침 후 영속성 | PARTIAL | `Services/noticeStoreCore.js` | 정적 분석: 메타데이터만 저장, 복원 images=[] | 프로그램/시설 IndexedDB 방식과 다름 |
| X10 Toast 위치 계산 함수 | PASS | `Utils/toastLayout.js` | `centerMapsHoursToast` 계산 테스트 | 실제 토스트 표시·단일 알림·4초 타이머는 C18 NOT TESTED |
| X11 공통 Footer 하단 배치·Sticky 헤더 실제 동작 | NOT TESTED | `Components/PortalLayout.css` | 정적 분석: min-height:100dvh, flex, main flex:1, sticky | 실제 화면 통과 아님 |
| X12 로고/배너/8개 정적 지도 파일 경로 해석 | PASS | `Assets/`, `Services/centerMapAssets.js` | 빌드 산출물·매핑 테스트 확인 | 원본 지도와 실제 지리 일치의 육안 검증은 하지 않음 |
| X13 React 브라우저 콘솔·실제 SDK Network 오류 | NOT TESTED | 전체 UI·지도 | 브라우저 도구 제한 | SSR 테스트 로그에 오류 없다는 것과 다름 |
| X14 프로덕션 HTTP 요청·401/403·충돌 응답·재시도 계약 | NOT IMPLEMENTED | `Services/apiConnection.js`, 각 `*Api.js` | 정적 분석: 미연결 어댑터 | 실제 엔드포인트/응답을 임의 결정하지 않음 |

### 실제 반응형·접근성 검수

| 기능 | 검수 결과 | 관련 파일 | 확인 근거 | 비고 |
|---|---|---|---|---|
| R01 360px/390px: 헤더·카드·텍스트·버튼·푸터·가로 넘침 | NOT TESTED | `Components/PortalLayout.css`, 각 페이지 CSS | 정적 분석만 수행 | 브라우저 화면 폭 측정 불가 |
| R02 768px: 햄버거·센터 소개 2×2 탭·모달·표 스크롤 | NOT TESTED | `Components/PortalLayout.css`, `Pages/CenterIntroPage/CenterIntroPage.css` | <=768px 분기 존재 | 화면 검수 통과 아님 |
| R03 1024px: 가로 헤더 메뉴·아이콘 간격·달력 | NOT TESTED | `Components/PortalLayout.css`, `Pages/SchedulePage/SchedulePage.css` | 769~1024px 분기 존재 | 실제 겹침 미확인 |
| R04 1440px: PC 헤더·배너·카드·이미지 비율·푸터 | NOT TESTED | `Pages/MainPage/MainPage.css`, 공통 CSS | 정적 분석만 수행 | 기준 시안과 육안 비교 미수행 |
| R05 링크 클릭·햄버거·탭 키보드·포커스·ESC·터치 | NOT TESTED | `PortalLayout.jsx`, `MainBanner.jsx`, `CenterIntroPage.jsx`, 모달 | SSR/함수 테스트가 실제 입력을 대신하지 않음 | 접근성 트리/스크린리더 검사 필요 |
| R06 Toast 겹침·모달 높이·테이블/달력·장문·이미지 깨짐 | NOT TESTED | `Components/Toast/`, 관리 모달, 각 페이지 CSS | 정적 분석: 반응형/overflow/비율 규칙 존재 | 실기기/브라우저 검사 필요 |

## C. 발견된 오류 및 기능 공백

다음의 FAIL은 원본 코드의 격리된 실행으로 재현했다. Mock 데이터 유실을 실제 서버 DB 유실 또는 개인정보 유출로 확대 해석하지 않는다. 미구현·정책 공백은 오류와 별도로 표기한다.

### C-01 — P0: 두 상태의 저장 경쟁으로 먼저 저장한 신청 내역 유실 [FAIL, Mock 저장 범위]

- 발생: 공통 프로그램/신청/시설/예약 저장소를 공유하는 탭 또는 독립 인스턴스.
- 재현: 메모리 Map에 프로그램 1개 저장 → 동일 스냅샷으로 A/B store 생성 → A에서 회원 qa-a 신청 → B에서 회원 qa-b 신청 → 같은 저장소로 C store 재생성.
- 기대: qa-a와 qa-b의 신청 모두 유지되고 신청수 2. 정원이 1이면 둘 중 하나를 거부해야 한다.
- 실제: 두 호출은 각자 성공하지만 새 store에는 qa-b 신청 1개만 남고 qa-a 신청은 0개다. QA-03에서 assert로 확인했다. 실제 브라우저 두 탭을 조작한 결과가 아니라, 같은 로직·저장 경계를 두 인스턴스로 실행한 결과다.
- 관련: `Services/programStoreCore.js`의 `publish()`, `apply()`, 초기 `persistence.read()`; `Services/mockStorage.js`의 `write()`.
- 원인: 시작 시 한 번 읽은 배열 전체를 write하며 버전 충돌 검사·병합·잠금·storage 이벤트 동기화가 없다. 동일 출처의 탭은 localStorage를 공유하지만 메모리 상태는 분리된다. 센터·공지 저장도 같은 전체 스냅샷 쓰기 형태이나 이번 직접 유실 재현은 프로그램 신청에 한정한다.
- 권장: Mock에서는 다중 탭 제한/명시적 충돌 처리 또는 안전한 직렬화 저장 구조를 검토한다. storage 이벤트로 단순 새로고침만 하는 것은 원자성을 보장하지 않는다. 실제 서비스는 서버 요청·버전 검증과 DB 트랜잭션/충돌 제약으로 정원·예약·변경을 보장해야 한다.
- 백엔드 관련: **있음**. 서버 구현 전에도 Mock 테스트 데이터가 사라질 수 있으므로 주의 필요. 기존 데이터를 복구·초기화하거나 수정하지 않았다.

### C-02 — P1: 실제 수업 회차가 0건인 프로그램도 등록·신청 가능 [FAIL]

- 발생: 프로그램 등록, 수강신청, 센터 일정.
- 재현: 운영 기간 `2026-11-20 ~ 2026-11-20`(금), 수업 요일 `[1,3]`(월·수), 모집 `2026-11-01T00:00 ~ 2026-11-19T23:59`, 현재 시각을 `2026-11-15`로 고정해 유효 이미지와 등록 → 일반회원 신청 → 해당 기간 일정 조회.
- 기대: 운영 기간 안에 월/수 회차가 없다는 검증 오류로 등록/신청을 막는다.
- 실제: `validateProgram()` 오류 `{}`, `save()`·`apply()` 성공, 기간 안의 수업 일정 0건. QA-02 재현.
- 관련: `Utils/programs.js:validateProgram()`, `Services/programStoreCore.js:save()/apply()/getSchedule()`.
- 원인: 시작/종료 날짜와 요일을 각각 검증하지만 날짜 범위와 요일의 교집합을 검사하지 않는다.
- 권장: 공통 회차 계산 함수로 실제 수업 날짜가 최소 1개 존재하는지 검증하고, 기간/요일 변경에도 적용한다. 신청 마감 및 첫 회차 정책은 별도 합의한다.
- 백엔드 관련: **있음**. 서버에서도 같은 검증 필요.

### C-03 — P2: 신청 내역 날짜가 실제 첫 수업 요일과 불일치 [FAIL]

- 발생: 내 수강신청, 메인 나의 예약 현황, 예약 상세와 센터 일정의 관계.
- 재현: 기간 `2026-11-20 ~ 2026-12-20`, 월/수 10:00~11:00 강좌 신청 → 내역의 date와 `getSchedule()` 결과 비교.
- 기대: 사용자에게 수업일을 보여준다면 첫 회차 `2026-11-23`을 표시한다. 기간 시작일을 보여주는 정책이라면 명확히 '운영 기간 시작'으로 구분해야 한다.
- 실제: `apply()`와 `myData()`는 무조건 `program.startDate`인 금요일 `2026-11-20`을 예약 날짜처럼 전달한다. 해당 금요일 일정은 없고 첫 월요일 `2026-11-23`에는 수업이 있다. QA-01 재현.
- 관련: `Services/programStoreCore.js:apply()/myData()/getMyReservations()/getSchedule()`; 표시 `Pages/MainPage/MainPage.jsx`.
- 원인: 기간의 경계와 실제 반복 수업일을 동일한 date 필드로 사용한다.
- 권장: 기간(startDate/endDate), 첫 회차/다음 회차, 신청일(appliedAt)을 구분한다. 표시 날짜의 의미를 확정하고 공통 파생 함수로 조회한다.
- 백엔드 관련: **있음**. 반복 회차·수강 내역 DTO의 날짜 의미 합의 필요.

### C-04 — P2: 개발 환경 공지 0건에서 빈 목록 안내 누락 [FAIL]

- 발생: 메인 공지사항, 공지사항 목록.
- 재현: 기존 사용자 저장소를 지우지 말고 격리된 빈 저장소로 DEV 서비스/SSR 실행 → 메인 및 NoticePage 렌더링.
- 기대: '등록된 공지사항이 없습니다.' 표시.
- 실제: 메인에는 `<ul class="notice-preview"></ul>`, 목록에는 빈 tbody가 생성되고 안내 문구가 없다. QA-04에서 둘 다 확인.
- 관련: `Hooks/useNotices.js`, `Services/queryState.js:resolveQueryData()`, `Components/QueryState.jsx`, `Pages/NoticePage/NoticePage.jsx`.
- 원인: DEV 분기가 빈 배열에도 `status:'success'`를 강제한다. QueryState는 status가 empty인 경우에만 emptyText를 표시한다.
- 권장: 다른 목록처럼 공통 조회 상태 변환을 사용해 빈 배열→empty를 일관되게 처리한다. 미연결→unavailable과 구분을 유지한다.
- 백엔드 관련: **직접 원인은 프론트엔드**. 실제 API의 0건 응답에도 같은 표시 계약 필요.

### C-05 — P1 검토: 운영자 계정은 센터 등록/본인 신청 조회 불가 [PARTIAL, 정책 확인 필요]

- 재현: `loginMockOperator()` 후 `MemberAccess`로 센터 등록 콘텐츠 SSR, `getMyCenterApplications()` 호출.
- 실제: '일반 회원 전용 페이지입니다' 표시 및 서비스 거부. QA-05 확인. 반면 USER가 신청하고 승인된 뒤 소유 센터를 운영하는 흐름은 기존 테스트 통과.
- 관련: `Components/MemberAccess.jsx`, `Services/centerApplicationStoreCore.js:requireMockMember()/submit()/getMy()`.
- 차이: 이번 검수 시나리오는 '센터 운영자가 센터 등록'이지만 기존 정책·소개는 '일반회원 등록 후 승인'이다. 운영자도 추가 센터를 신청할 수 있어야 하는지 확정되지 않았다. 무조건 권한 버그 또는 보안 취약점으로 판정하지 않았다.
- 권장: 운영자의 추가 센터 신청 허용 여부를 합의한 뒤 화면 guard·서비스·본인 조회 정책을 함께 맞춘다.
- 백엔드 관련: **있음**, 회원–운영자 역할과 복수 센터 소유 관계 필요.

### C-06 — P2: 센터 찾기 운동 종목 필터 미구현 [NOT IMPLEMENTED]

- 발생: 센터 찾기. 센터 카드의 종목 태그는 유지되어 있다.
- 확인: QA-06의 8개 카드 SSR과 소스 분석에서 검색어·10km 토글만 확인. 종목 선택 상태/컨트롤/필터가 없다. 프로그램 목록의 종목 필터와 다른 기능이다.
- 기대: 검수 요청에 포함된 운동 종목 필터.
- 관련: `Pages/CenterFinderPage/CenterFinderPage.jsx`, `Utils/centerSearch.js`.
- 권장: 신규 기능 승인을 받은 후 공통 센터 종목 필터를 검색·거리 필터와 결합한다. 이번에는 추가하지 않았다.
- 백엔드 관련: **추후 있음**, 종목 코드와 검색 파라미터 합의 필요.

### 기타 제한·개선 후보

- 공지 이미지는 현재 세션 메모리 URL만 유지되어 새 store 복원 시 `images:[]`가 된다. 프로그램/시설의 IndexedDB imageId 방식과 다르다. 이를 실제 업로드/영구 저장으로 판단할 수 없다.
- 신규 센터 대표/정적 지도 이미지, 대표자·연락처·소개 등은 저장 화이트리스트에서 제외된다. 개인정보 브라우저 영속 저장을 피한 선택이며 완전한 신청서 보관 기능은 아니다.
- 프로그램 등록 완료 피드백은 Toast가 아닌 운영자 페이지 인라인 `role=status` 메시지다(P3 개선 후보).
- 자유문구 휴무일·실제 공휴일·익일 시설 운영은 완전 지원하지 않는다. 실제 사용 정책과 구조를 먼저 확정해야 한다.
- 구형 프로그램의 원본 이미지가 이미 없고 imageName만 남았다면 코드로 복구할 수 없다. 운영자 재선택이 필요하다. 이번 QA에서 기존 데이터를 변환하거나 삭제하지 않았다.

## D. Mock 데이터 연동 분석

### 저장 경계

| 데이터 | 원본·공통 상태 | 영속 저장/상태 갱신 | 주의 |
|---|---|---|---|
| 회원·역할 | `Data/MockMember.js`, `MockAccounts.js`, `MockCenterOperators.js`; `sessionStore` | 메모리 세션, 구독 알림 | 실제 계정 DB·비밀번호 검증 아님. sessionStorage에는 허용된 복귀 경로만 저장 |
| 센터·신청 | `MockCenters.js` + `centerApplicationStore` | localStorage `playon.dev.centerApplications.v1`, version 1 | 승인 상태/일부 공개 필드만 복원. 승인 센터만 공개 |
| 프로그램·수강신청 | `programStore`의 programs/enrollments | localStorage `playon.dev.programsAndReservations.v1`, payload version 2(구형 1 읽기) | 프로그램 id–centerId/binding, 신청 memberId–programId |
| 시설·예약·차단 | 같은 `programStore`의 facilityCatalog/facilities/blocks | 위 프로그램과 **같은** 스냅샷 | 시설 id–centerId/binding, 예약 memberId–facilityId |
| 일정 | `getSchedule()` / `scheduleApi` | 프로그램/가용 슬롯에서 매 조회 시 도출 | 별도 하드코딩 일정 배열 없음 |
| 공지 | `noticeStore` | localStorage `playon.dev.notices.v1`, version 2 | 내부 id와 displayNumber/nextNumber 분리, 첨부 Blob 제외 |
| 프로그램/시설 이미지 | `imageStorage` | IndexedDB `playon-dev-media` / `images`, `{id,blob}` | 메타데이터 imageId, 런타임 imageUrl. Base64나 Blob URL을 localStorage에 저장하지 않음 |
| 정적 지도 이미지 | `centerMapFiles` + eager glob | 번들 자산 | 고유 ID+주소 일치 시만 연결 |
| 위치 | `useNearbyCenters` | 컴포넌트 메모리만 | 서버/DB/브라우저 저장소 저장 로직 없음 |

이 저장소들은 개발용 데이터 모델이며 확정된 서버 응답 스키마가 아니다. 메모리 구독은 **동일 앱 인스턴스**에서 공유되며 탭 간 원자적 동기화는 없다(C-01).

### 프로그램 흐름: 실행 확인

1. 운영자 등록 UI → `programApi.manageProgram()` → `saveResourceImage()` → `programStore.save()`.
2. `save()`가 승인 상태·소유자·센터 binding·입력을 검사하고 programs를 갱신한다. 이미지 Blob은 별도 저장, 메타데이터는 공통 snapshot으로 publish한다.
3. `useProgramData`/`usePrograms` 구독 → 수강신청 목록·상세, 메인의 `getPopular()`가 같은 프로그램을 사용한다.
4. 일반회원 `applyProgram()` → `programStore.apply()` → memberId/programId 신청 저장 → 동일 스토어의 `getMyDashboard()`/`getMyReservations()` 및 유효 신청수에 반영.
5. `runMemberManagement()` → `manage()` → CANCELLED 정규화 → 신청수 감소, 목록/메인/마이페이지 반영.
6. `programFlow`에서 역할 교체·서비스 호출과 메인/목록/마이페이지 SSR을 함께 확인했다. 신청 기간·중복·정원·인기 동률은 `programManagement`/`programCatalog`로 확인했다. 실제 UI 클릭 흐름은 미검증이다.

### 시설 흐름: 실행 확인

1. `facilityApi.saveFacility()` → 공통 이미지 서비스 → `programStore.saveFacility()`(facilityDomain).
2. `getFacilities()`/`getFacility()`/`getFacilitySlots()`가 같은 catalog·예약·blocks를 조회한다.
3. `reserveFacility()` → 소유 센터 공개·회원·날짜·운영시간·단위·겹침 검사 → 공통 facilities 예약 배열 저장.
4. 회원 `getMyDashboard()`/`getMyReservations()`와 공개 `getSchedule()`에 반영된다.
5. 변경/취소는 `memberManagementApi` → `programStore.manage()` → 연결된 시설 예약은 facilityDomain으로 전달 → 이전/새 구간 가용 슬롯 재계산.
6. `facilityFlow`에서 등록→예약→마이페이지/메인→변경/취소→일정 및 운영자 조회를 실행했고 `facilityReservations`에서 예외·소유권·개인정보 제외를 확인했다. 실제 동시 서버 요청은 시험하지 않았다.

### 중복·레거시·필드 일관성

- `MockMember.js`의 기존 수강신청 3건은 `programId:null`, `isLegacyFixture:true`로 별도 표시되는 초기 예시다. 인기 프로그램의 실제 Mock 신청수와 합산하지 않는다. 운영자가 새로 등록한 프로그램과 동일한 것으로 오인하면 안 된다.
- 기존 시설 예약 3건은 `MockFacilities.js:legacyFacilityLinks`로 공통 시설 ID에 연결한다. 초기 샘플은 실제 이용가능 시간대와 별도로 남아 있을 수 있으며 새 예약과 같은 서버 실데이터가 아니다.
- 같은 회원 예시 배열을 각 페이지가 별도로 수정하는 구조는 찾지 못했다. 메인·마이페이지는 공통 조회를 사용한다. 다만 C-03처럼 **같은 원천을 사용해도 필드 의미가 잘못되면 일관되게 잘못 표시**될 수 있다.
- 내부 enrollments의 APPLIED/CANCELLED와 한국어 상태, 시설 CONFIRMED/PENDING/CANCELLED와 예전 한국어 상태를 정규화하는 어댑터가 있다. API 연결 시 서버 상태 코드 매핑이 필요하다.
- 센터는 id/name/sports, 화면·서비스별 프로그램/시설은 centerId/centerName 등 참조 필드를 사용한다. API DTO와 동일하다고 가정하면 안 된다. `centerBinding`은 재사용된 Mock 센터 ID가 기존 자원을 다른 소유자에게 넘기지 않게 하는 연결 보조값이다.

### 8개 정적 지도 연결

모두 실제 PNG 파일이 존재하며 번들에 포함되었다. 파일명의 01~08 순서를 배열 인덱스로 추측하지 않고 ID와 주소로 연결한다. 실제 지리·지도 캡처 내용을 육안 검증한 것은 아니다.

| 센터 ID | 센터명 | 코드상 주소 | 파일 |
|---|---|---|---|
| mock-anyang | 안양 스포츠센터 | 경기도 안양시 만안구 만안로 244 | CenterMap01.png |
| mock-pyeongchon | 평촌 피트니스 클럽 | 경기도 안양시 동안구 부림로 지하123 | CenterMap02.png |
| mock-beomgye | 범계 요가스튜디오 | 경기도 안양시 동안구 동안로 지하130 | CenterMap03.png |
| mock-sanbon | 산본 배드민턴센터 | 경기도 군포시 번영로 504 | CenterMap04.png |
| mock-uiwang | 의왕 스포츠파크 | 경기도 의왕시 철도박물관로 66 | CenterMap05.png |
| mock-gwangmyeong | 광명 멀티짐 | 경기도 광명시 광명역로 21 | CenterMap06.png |
| mock-suwon | 수원 종합스포츠센터 | 경기도 수원시 팔달구 덕영대로 924 | CenterMap07.png |
| mock-ansan | 안산 피트니스센터 | 경기도 안산시 단원구 중앙대로 462 | CenterMap08.png |

## E. 백엔드·DB 연동 준비 상태

**서비스 경계와 인수인계 자료는 준비되어 있지만, API 계약·실제 인증·DB 내구성 및 동시성까지 완성된 상태는 아니다.** 기존 `client/INTEGRATION.md`, `AUTH_RECOVERY_SETUP.md`, `MEMBER_PAGE_SETUP.md`, `KAKAO_MAP_SETUP.md`를 확인했다. 이번에는 기존 문서를 갱신하지 않고 검토 결과만 이 보고서에 남긴다.

| 항목 | 준비된 내용 | 백엔드·DB 작업 / 협의 필요 |
|---|---|---|
| 서비스 계층 | auth/session/program/facility/reservation/schedule/center/notice/media 기능 분리, 미연결 오류 | 실제 URL·HTTP 규격·DTO·401/403·충돌·업로드 실패·재조회 계약 확정 |
| 인증·역할 | USER/CENTER_OPERATOR/ADMIN 화면 분기, Mock 개발 모드 gate | 실제 인증·세션 만료·로그아웃·관리자 인가, 운영자와 소유 센터 관계. 클라이언트 역할을 신뢰하지 않기 |
| 회원별 조회 | memberId 기준 신청/예약 필터 및 본인 변경 검사 | 서버 인증 주체에서 회원 ID 결정, 다른 회원 접근 차단. 요청 body의 memberId만 신뢰하지 않기 |
| 센터 승인 | PENDING/APPROVED/REJECTED/SUSPENDED, 공개 목록 제외 | 관리자만 심사, 사업자/운영 권한 검증, 복수 센터 신청 정책, 중복 등록, 중지 시 기존 예약 처리 |
| 프로그램·신청 | centerId/programId/memberId, 상태 정규화·정원·중복·집계 | FK·취소 정책·모집 경계, 회차 없는 일정 차단(C-02), date 의미(C-03), 동시 신청 트랜잭션 |
| 시설·예약 | facilityId/centerId/memberId, 시간 겹침·차단·예상요금 | 원자적 생성/변경/취소, 겹침 제약·잠금/트랜잭션, 타임존·가격 스냅샷·반올림·대기 정책 |
| 센터 일정 | 프로그램 반복 일정+시설 가용 슬롯의 공개 projection | 회차/공휴일/휴무/익일 운영, 캐시 무효화, 운영자 상세 응답과 공개 응답 개인정보 분리 |
| 이미지 | 프로그램/시설 Blob과 metadata 분리, URL 소유·해제 경계 | 업로드/교체/삭제 API, 실제 imageId/URL, 저장소·용량·시그니처·소유권 검증·미참조 파일 정리. 공지/센터 이미지 영속 방식 확정 |
| 공지 | 내부 ID/안정적 표시번호·작성일·작성자·조회수 | 서버 번호 발급·권한·조회수 정책·영구 첨부·삭제 정책. 클라이언트 생성 번호/작성자를 신뢰하지 않기 |
| 복구·소셜 로그인 | 입력/안내 UI·미연결 처리 | 실제 메일, 만료·일회용 토큰·사용 후 무효화·해시·요청 제한·계정 존재 비노출; OAuth/OIDC 방식·콜백/서버 검증 협의 |
| 지도·좌표 | VITE_KAKAO_MAP_KEY 참조, singleton SDK·geocoder, 주소 일치 좌표만 사용 | 실제 허용 도메인·키 종류·지도 API 활성화 및 요청 결과 확인. 등록 주소/좌표의 저장·검증 및 거리 검색 방식 합의 |
| Mock 전환 | API 모듈/훅을 실제 서비스로 교체할 지점과 기존 문서 존재 | DEV 샘플/Mock 저장소를 실데이터 fallback으로 섞지 않기. 기존 브라우저 데이터를 임의 DB 이관하지 않기. seeds 포함 센터 공개 조회도 실제 API로 전환 |

DB에서는 최소 회원–센터 소유 관계, 센터–프로그램/시설, 회원–프로그램 신청, 회원–시설 예약, 시설–차단시간, 자원–이미지 관계를 확정해야 한다. 활성 신청의 중복 제약, 정원 증가/취소, 예약 겹침 검사와 저장/변경, 관리자 승인 갱신은 서버 트랜잭션 안에서 처리해야 한다. 프론트엔드 버튼 비활성화와 동기 메모리 검사는 DB 동시성 보장이 아니다.

### 외부 API·키 확인 범위

- `client/.env.local` 존재, `VITE_KAKAO_MAP_KEY` 이름으로 비어 있지 않은 설정 1개 존재, `KakaoMap.jsx`에서 같은 이름 참조를 확인했다. 값 자체는 출력하지 않았다.
- `client/.gitignore`의 `*.local` 규칙이 `.env.local`을 제외한다. 이 작업 폴더는 Git 저장소로 확인되지 않아 이미 추적 중인지/과거 커밋에 포함됐는지는 검증하지 못했다.
- SDK URL은 `https://dapi.kakao.com/v2/maps/sdk.js`에 `autoload=false&libraries=services`, `maps.load()` 및 실패/취소/정리 로직이 있다. `mapApi` 테스트는 실제 카카오 요청 대신 대역을 사용했다.
- 실제 JavaScript 키의 유효성·카카오 도메인 등록·과금/활성화·응답은 NOT TESTED. 본 QA용 복제본에는 키를 복사하지 않았다. 개발 콘솔·네트워크 재검수 시 appkey가 든 전체 URL/키를 보고서나 스크린샷에 노출하지 않도록 주의한다.

## F. 수정 권장 순서 및 재검수 절차

**아래는 권장안이며 이번 작업에서 적용하지 않았다. 코드 수정은 별도 승인 후 진행한다.**

1. **P0 / C-01**: Mock 저장 경쟁에 의한 신청 유실 방지 또는 다중 탭 제한·충돌 안내부터 정한다. 복수 인스턴스의 신청/취소/시설 예약 변경 및 센터/공지 저장도 확대 재검수한다. 실제 서비스에서는 DB 트랜잭션으로 별도 해결한다.
2. **P1 / C-02**: 기간·요일 교집합 검증과 회차 계산 기준을 공통화한다. 단일 일자·주말·윤년·월 경계·변경 후 0회차를 포함한다.
3. **P1 정책 / C-05**: 운영자 추가 센터 신청 허용 여부부터 확정한다. 허용 시 화면과 서비스의 역할 조건 및 본인 신청 조회를 함께 수정한다.
4. **P2 / C-03, C-04**: 신청 내역 날짜 의미를 수정하고 메인/마이페이지/달력 비교; DEV 공지 빈 배열을 empty 상태로 통일한다.
5. **P2 기능 공백 / C-06**: 센터 종목 필터를 요구 범위에 포함할지 승인받은 후 구현한다. 이름·지역·10km 조합을 재검수한다.
6. **P2/정책**: 공지·신규 센터 이미지의 새로고침 지속성, 자유문구 휴무일·익일 운영·회원 역할 정책을 합의한다. 기존 데이터 초기화로 문제를 숨기지 않는다.
7. **P3**: 프로그램 등록 Toast, 헤더·탭·토스트·모달 시각·접근성 재검수. 기존 브랜드 디자인은 유지한다.

### 브라우저에서 반드시 추가할 검수

기존 사용자 데이터가 없는 별도 프로필 또는 새로운 테스트 출처를 사용한다. 실데이터가 있는 저장소를 초기화해 테스트하지 않는다.

- 360/390/768/1024/1440px 각각 메인, 로그인/가입, 센터 찾기/상세, 등록, 프로그램/시설 상세, 일정, 마이페이지, 관리자, 공지 작성/상세를 연다. 문서 scrollWidth/clientWidth, 헤더 겹침, 모달·Toast·테이블·달력·이미지 비율·푸터를 기록한다.
- Mock 3역할 로그인→기본 메인→역할별 메뉴→로그아웃, 회원별 개인 데이터 차단, 보호 경로 직접 입력과 복귀 링크를 실제 클릭으로 확인한다.
- 실제 파일 1개를 선택하여 프로그램·시설의 미리보기→등록→메인/목록/상세 동일 이미지→새로고침→수정·삭제를 확인한다. 저장소 사용 불가 상태와 구형 imageId 없는 자료도 구분한다.
- 센터 등록 누락→첫 오류 포커스→Toast 4초/닫기→정상 PENDING→관리자 승인/반려/중지→검색/운영권한 반영을 확인한다. 공지 첨부 5장/초과·각 5MB 경계도 확인한다.
- 배너 5초 자동 전환·순환·수동 전환·재생/정지·호버·포커스·드래그·애니메이션 감소 설정을 확인한다. 테스트 시 브라우저가 background/hidden이면 자동 전환이 중지될 수 있다.
- 새 출처/테스트 프로필에서 Geolocation 허용/거절/timeout과 ON/OFF·로그아웃 후 초기화를 시험한다. 임의 사용자 좌표를 실제 위치처럼 대입하지 않는다.
- 지도 키가 등록된 허용 출처에서 센터 소개 찾아오시는 길 탭을 열고 Network의 SDK·지도 리소스 성공 여부, 콘솔 오류, 연성대학교 마커·zoom·탭 재진입 크기·정리 상태를 확인한다. 키 없는 환경에서는 안내와 오류 없는 렌더링을 별도로 확인한다.
- 실제 브라우저 Console의 React 경고, unhandled rejection, 파일/이미지 실패를 확인한다. SSR 오류 없음으로 대체하지 않는다.

## G. 최종 판단

**주요 기능 수정 후 재검수 필요.**

기존 96개 자동화 테스트·빌드·ESLint는 통과했고, 프로그램과 시설의 공통 Mock 데이터 흐름 및 역할별 서비스 제한을 실행 근거로 확인했다. 추가 검수에서는 자동화가 놓친 저장 유실 및 일정·표시 문제가 재현되었다. 실제 인증·업로드·서버 권한·DB 동시성은 미구현/연동 대상이며, 이를 프론트엔드 Mock 통과로 인증하지 않는다. 실제 브라우저 기능·반응형·외부 지도 검수도 미완료다.

보고서는 현 상태와 수정 방향을 인수인계하는 자료로 사용할 수 있으나, 전체 프론트엔드 검수 통과 또는 실서비스 배포 준비 완료를 의미하지 않는다.

원본 무결성 재확인: 작업 전 기록한 247개 client 파일의 SHA-256을 보고서 작성 후 다시 비교한 결과, 변경/삭제 0개. 보고서 외의 프로젝트 소스 변경 없음. 기존 브라우저 저장소 초기화 없음.

## H. 1차 QA 오류 수정 및 회귀 테스트 — 2026-11-16

**이 절은 A~G의 최초 읽기 전용 QA 이후, 별도 수정 요청에 따라 수행한 작업 기록이다.** 기존 검수표·FAIL·원본 무결성 기록은 당시 이력으로 보존했다. 이번에는 아래에 명시한 소스와 테스트 및 인수인계 문서를 수정했다. 이전 112항목 집계를 전체 브라우저 재검수 없이 새 PASS 집계로 바꾸지 않는다.

### H-1. 항목별 수정 및 검증

| 항목 | 기존 문제·원인 | 수정 내용 | 검증 방법·수정 후 결과 | 남은 제한 |
|---|---|---|---|---|
| C-01 | 생성 시 읽은 전체 snapshot을 조건 없이 덮어써 신청이 유실됨 | 기존 저장 원문 토큰을 저장 직전에 비교하고 오래된 쓰기를 명시적으로 거부. 실패 시 메모리 snapshot 롤백 및 기존 이미지 유지. 브라우저 서비스는 공통 Web Locks 안에서 처리하고 storage 이벤트로 외부 변경 경고 | **격리 자동화 PASS**: A 신청 후 B 신청 거부/재로딩 후 두 신청 보존, 정원 1명, 프로그램↔시설 교차 저장, 취소/변경 롤백, 손상/미지원 버전 및 quota 실패, v1/v2 복원, 이벤트 정리, 잠금 대역 직렬화 확인 | 원문 비교만으로 원자적 CAS를 보장하지 않음. 같은 잠금을 사용하는 최신 브라우저 서비스 범위. 이전 버전 탭/직접 core 호출/다른 브라우저/DB 원자성은 보장하지 않음. 실제 브라우저 다중 탭 미검증 |
| C-02 | 기간과 요일을 별개 검증해 실제 0회차도 저장·신청 가능 | `programSessions()`·`isProgramSessionOn()` 공통화. 등록/수정 시 0회차 차단, 센터 일정과 공유, 기존 0회차 자료는 보존하며 신청 불가 상태 표시 | **서비스 PASS**: 0회차 등록·수정 실패, 정상 회차 신청/일정 일치, 기존 비정상 프로그램·신청·이미지 ID 유지 및 신규 신청 차단 | 서버도 동일 회차 존재 검증 필요. 기존 자료 자동 삭제/보정은 수행하지 않음 |
| C-03 | 운영 기간 시작일을 수업 날짜처럼 전달 | firstSessionDate/nextSessionDate/sessionCount를 조회 시 도출. 기존 date 호환 값은 실제 첫 수업일로 제공. 메인·마이페이지·상세에서 첫 수업과 운영 기간 구분 | **함수·서비스·SSR PASS**: 금요일 시작/월요일 첫 회차, 월말·연말·윤년, 시작 시각 경계, 기간 수정 반영, 종료 후 next=null, 시설 날짜 불변, 상세/마이페이지/메인 표시 확인 | next는 한국 시간 '아직 시작하지 않은 다음 회차' 기준. 실제 운영 정책/시간대는 서버와 합의. 브라우저 육안 미검증 |
| C-04 | DEV useNotices가 빈 배열에도 success 강제 | 공통 `resolveQueryData()` 사용. 빈 배열→empty, 기존 QueryState로 안내 표시 | **SSR PASS**: 메인·목록 0건 안내→관리자 등록→수정→전체 삭제 후 빈 안내 복귀. loading/unavailable/error와 분리 확인 | 실제 HTTP 응답 계약 미연결 |
| C-05 | 회원 guard 및 센터 신청 서비스가 USER만 허용 | 센터 등록에만 allowOperator 허용, submit/getMy에 USER/CENTER_OPERATOR 허용. 등록 복귀 경로와 돌아가기 링크 조정. 회원 마이페이지/관리자 접근 제한 유지 | **서비스·SSR PASS**: 운영자 추가 센터 신청/본인 조회, 승인 전 공개·자원 등록 차단, 승인 후 해당 소유 센터 자원 등록, 기존 센터 연결 유지, 타 운영자 차단, 반려 비공개, 등록 화면 역할별 접근 확인 | 실제 역할·센터별 소유권·복수 센터 관계는 서버가 검증해야 함 |
| C-06 | 센터 종목은 태그만 있고 선택 필터 없음 | 공개 센터 sports에서 선택지 생성, 전체/종목 필터를 기존 검색·10km 조건과 AND 결합. 기존 태그/카드/정적 지도 유지 | **함수·SSR PASS**: 종목/이름·지역/거리 결합, 좌표 없는 센터 제외, 전체 해제, 결과 없음, 실데이터 종목 옵션 생성 확인 | 실제 모바일 select 조작·반응형 및 Geolocation 권한 UI는 미검증 |

### H-2. 저장과 날짜의 동작 범위

- 프로그램 공통 저장 키 `playon.dev.programsAndReservations.v1` 및 기존 payload version 2를 유지했다. version 1도 기존처럼 읽는다. 새 저장 버전을 무조건 부여하거나 이전 키를 지우지 않았다.
- 다른 탭이 갱신하면 오래된 탭은 경고 후 쓰기를 거부한다. **새로고침해서 최신 내역을 확인한 다음 다시 시도**해야 한다. 자동 병합이나 저장 데이터 초기화는 하지 않는다. 정원/시간 충돌 검사는 새로 읽은 상태에서 다시 수행된다.
- 프로그램/시설/예약 쓰기 서비스는 비동기 이미지 처리까지 같은 Web Locks 키를 사용한다. 잠금 대기 중 세션이 바뀌면 다른 계정으로 작업하지 않도록 거부한다. 잠금 또는 저장소 접근이 없는 브라우저에서는 변경을 중단하고 오류를 안내한다.
- Node/SSR의 독립 메모리 모드는 테스트를 위한 것이며 실제 브라우저 저장 성공을 의미하지 않는다. 저장소를 주입한 core 테스트는 각 store의 원문 토큰을 따로 보관해 stale 상태를 거부한다.
- `storage` 이벤트로 렌더만 갱신한 것이 아니라 쓰기 직전 검사와 실패 롤백을 함께 추가했다. 다만 Web Locks에 참여하지 않는 이전 코드가 동시에 쓴다면 보존을 보장할 수 없다. 이전 버전 탭을 닫고 새 버전으로 열어야 한다. 실제 운영 정원/예약은 DB 트랜잭션이 필수다.
- `firstSessionDate`는 실제 첫 회차, `nextSessionDate`는 현재 한국 시각 이상에 시작할 다음 회차다. 당일 시작 시각이 지났다면 이후 회차를 찾고, 더 없으면 null이다. `appliedAt`은 신청일로 그대로 유지한다. 운영 기간은 startDate/endDate로 표시한다. first/next 값을 저장 배열에 중복 추가하지 않는다.
- 기존 0회차 프로그램은 새로운 validation 때문에 복원 목록에서 탈락하지 않도록 보존했다. 새 신청을 거부하고 '일정 확인 필요'로 표시하며 유효한 일정으로 수정할 수 있다.

### H-3. 변경 파일

경로는 `client/src/` 기준이며 별도 표기한 문서·테스트는 프로젝트 기준 경로다. 총 **24개 파일: 코드 20개(신규 1개 포함), 테스트 신규 2개, 문서 2개**다.

| 구분 | 파일 |
|---|---|
| 저장·충돌 | `Services/mockStorage.js`, `Services/mockWriteLock.js` **신규**, `Services/programStoreCore.js`, `Services/programState.js` |
| 쓰기 서비스 잠금 | `Services/programApi.js`, `Services/facilityApi.js`, `Services/memberManagementApi.js` |
| 회차·입력·표시 | `Utils/programs.js`, `Components/ProgramEditor/ProgramEditor.jsx`, `Pages/ProgramPage/ProgramPage.jsx`, `Pages/MyPage/MyPage.jsx`, `Pages/MainPage/MainPage.jsx` |
| 공지 빈 조회 | `Hooks/useNotices.js` |
| 운영자 추가 등록 | `Services/centerApplicationStoreCore.js`, `Components/MemberAccess.jsx`, `Pages/CenterRegistrationPage/CenterRegistrationPage.jsx`, `Services/loginNavigation.js` |
| 센터 종목 검색 | `Utils/centerSearch.js`, `Pages/CenterFinderPage/CenterFinderPage.jsx`, `Pages/CenterFinderPage/CenterFinderPage.css` |
| 신규 회귀 테스트 | `client/tests/qaFirstFix.test.js`, `client/tests/qaFirstRendering.test.js` |
| 문서 추가 | `client/INTEGRATION.md`, `PLAYON_QA_REPORT.md`의 본 H절 |

기존 헤더/푸터·로그인/회원가입 화면·카카오맵·Mock Data·자산 파일은 변경하지 않았다. 센터 종목 select와 날짜 의미를 명확히 하는 문구/기존 카드 내부 정보만 보완했다. 배너·퀵 메뉴·브랜드 색상·글꼴·기존 레이아웃 CSS를 재구성하지 않았다.

### H-4. 테스트 결과

최종 실행:

```text
프로젝트 루트: npm.cmd --prefix client run build   -> exit 0
프로젝트 루트: npm.cmd --prefix client run lint    -> exit 0
client 폴더:  node --test                         -> exit 0
```

- 기존 테스트 19개 파일의 **96개를 삭제·수정·완화하지 않고 그대로 유지**, 모두 통과했다.
- `qaFirstFix.test.js`: **16개 추가**, 충돌/롤백·용량·취소/변경·이벤트/잠금·하위 호환·회차/날짜·종목 필터·운영자 복수 센터 소유권 검증.
- `qaFirstRendering.test.js`: **3개 추가**, 공지 CRUD 후 빈 상태 전환·역할별 등록 화면/종목 UI·상세/마이페이지/메인의 첫 수업일 SSR 검증.
- **총 115개 통과 / 실패 0 / 취소 0 / 건너뜀 0**, 약 2.80초. 빌드 215개 모듈 변환, ESLint 오류 없음.
- 기존 이미지 저장소 테스트(IndexedDB 테스트 드라이버, Blob/imageId 복원/URL 정리), 프로그램/시설 교차 화면 서비스 흐름, 신청/예약 제한·변경/취소, 인기 TOP 3, 관리자/일반회원/운영자 로그인 및 목적지, 센터 승인·반려·정적 지도와 지도 SDK 대역 테스트도 모두 통과했다.
- SSR/Map/EventTarget/Web Locks 대역 검사는 실제 브라우저 파일 선택·이미지 디코딩·새로고침 IndexedDB·다중 탭 원자성·픽셀 배치·화면 클릭까지 검증한 것이 아니다.

### H-5. 기존 데이터·이미지 보존 확인

- 실제 사용자 브라우저 저장소를 초기화·수정하거나 기존 IndexedDB Blob을 삭제하지 않았다. 데이터 생성/취소/삭제를 포함한 테스트는 Node의 격리 상태·Map 저장소 및 테스트 이미지에서만 실행했다.
- 최초 QA 시 기록한 파일 해시와 비교: **Assets 22개, Data 7개, 기존 테스트 19개 모두 변경 0개**. `.env.local`, package.json/package-lock.json, 헤더·푸터, KakaoMap 및 mapApi도 변경 없음을 확인했다. API 키는 출력하지 않았다.
- 프로그램/시설 이미지 저장 구조와 DB명/object store·imageId 연결은 유지했다. 충돌 시 이전 이미지 ID/URL을 유지하고 새로 할당한 URL/Blob만 실패 처리한다. 실제 사용자 이미지의 브라우저 표시/새로고침을 직접 확인한 것은 아니다.
- 공지 이미지의 메모리 URL 및 신규 센터 이미지/일부 입력의 영속성 제한은 이번 범위에서 전면 개편하지 않았다. 기존 자료를 새 스키마로 강제 이관하지 않았다.

### H-6. 남은 문제와 인수인계

1. **실제 브라우저 검수 미완료:** 이번에도 브라우저 접근 호스트가 사용 불가였다. 360/390/768/1024/1440px 배치, 가로 넘침, 모달·Toast·포커스·키보드·터치, 실제 지도, 브라우저 Web Locks 및 다중 탭·새로고침 이미지는 NOT TESTED다. 자동화 통과를 해당 항목의 통과로 바꾸지 않는다.
2. **공지 첨부 영속성:** noticeStore 복원은 images=[]이며 현재 세션의 Blob URL만 유지한다. 새 인스턴스에서 첨부가 사라질 수 있다. 영구 업로드·이미지 URL·삭제/보존 정책은 후속 작업이다.
3. **신규 센터 자료 영속성:** 이미지 및 대표자·연락처·소개 등 일부 필드는 저장 화이트리스트에 포함되지 않는다. 새로고침 후 완전한 신청서를 복원하지 못한다. 개인정보 보존/접근권한과 실제 API 업로드/신청서 보관 정책을 합의해야 한다.
4. **Mock 충돌 범위:** 새 잠금을 사용하지 않는 이전 탭·직접 저장·다른 브라우저의 원자성은 보장하지 않는다. 센터 신청/공지의 독립 스냅샷 저장은 별도 후속 검토가 필요하다. 실제 서버·DB 동시성을 해결한 것으로 판단하면 안 된다.
5. **실제 API 미연결:** 인증·메일·소셜 로그인·이미지 업로드·실제 서버 신청/예약은 그대로 연동 대상이다. 임의 서버 주소·DB·결제·환불 기능을 추가하지 않았다.

`client/INTEGRATION.md` 끝에 Mock 충돌/DB 트랜잭션, 실제 회차 검증, 기간·신청시각·수업일 의미, 회원–복수 센터 소유 관계, 종목 검색 계약, 공지 0건 상태, 자원별 이미지 영속성, Mock/실DB 비혼합 및 동시성 정책을 추가했다. 확정되지 않은 API·DB 정책은 백엔드·DB 담당자와 협의 필요로 남겼다.

**이번 수정 결론:** 요청한 C-01~C-06의 코드 수정과 격리 서비스/SSR 회귀 검증을 완료했다. 기존 96개를 포함한 115개 자동화·빌드·lint는 통과했지만, 실제 브라우저 및 실서비스 보안·DB 검수를 통과한 상태는 아니다. 최초 QA의 이력은 유지하고 본 절을 최신 수정 결과로 함께 읽어야 한다.
## I. Brave 실제 UI 재검수 — 2026-11-16

### 접근 방식과 범위

- 사용자 요청에 따라 실행 중인 `http://localhost:5173`을 Brave에서 검수했다. HTTP 요청도 200으로 응답했다.
- 확장 기반 브라우저 제어는 여전히 연결 목록이 비어 있고 `The browser access host is unavailable` 오류로 실패했다. 확장 설치 실패/권한 거절/Brave 미지원 중 무엇이 원인인지는 이 오류만으로 특정할 수 없다.
- **Windows computer-use(sky) 방식으로는 Brave의 PLAYON 탭을 제어하고 실제 화면을 확인하는 데 성공했다.** 앞선 A~H의 '브라우저 미검증'은 당시 이력이며, 아래에 한해 이번 실제 UI 확인 결과를 추가한다. 직접 브라우저 DOM/Network 도구 연결이 복구된 것은 아니다.
- 기존 일반회원 Mock 로그인 상태에서 시작했다. 마지막에는 로그인 화면을 방문해 필수 입력 검사 및 동일 일반회원 Mock 진입을 확인한 뒤 메인 페이지에 두었다. 실제 비밀번호/토큰을 입력하거나 조회하지 않았다.
- 확인 범위는 데스크톱 Brave 창이다. 정확한 CSS viewport 너비 측정, 모바일/태블릿별 반응형, 개발자 콘솔/Network 및 실제 다중 탭 동시성 검증은 수행하지 않았다.
- 초반 Windows 입력에서 화면/접근성 정보 시점 차이와 입력 위치 정보 오류가 있어 최신 창 상태를 다시 확인하고 PLAYON 창을 선택했다. 이후 페이지 이동·모달·달력 결과를 추가 상태 조회와 실제 화면으로 재확인했다. 다른 탭의 내용은 검수 근거로 사용하지 않았다.

### 실제 UI 결과

| 영역 | 실제로 실행/관찰한 내용 | 결과 및 한계 |
|---|---|---|
| 로그인 | 이메일/비밀번호 빈 상태에서 로그인 클릭, 브라우저의 '이 입력란을 작성하세요.' 안내 확인. '개발용 일반 회원으로 시작' 클릭 후 #/main 이동·Mock 로그인 안내·회원명/마이페이지 헤더 확인 | **PASS — 화면/필수 입력/Mock 진입 범위.** 실제 비밀번호 인증·소셜 로그인·메일은 검증하지 않음 |
| 메인 | 배너 사진·텍스트·7개 퀵 메뉴·인기 2개·개인 예약·공지 확인. 인기의 초급 헬스 pt(신청 1/정원10), 초급 수영 1부(신청0/정원20)와 마이페이지 상태 비교 | **표시 확인.** 인기 영역에 실제 대표사진 대신 캘린더 기본 아이콘이 표시됨. 이미지 표시 정상으로 통과 처리하지 않음 |
| 프로그램 이미지 | 메인 인기 2개 모두 기본 아이콘. 프로그램 목록 2개 및 초급 수영 1부 상세에서도 '프로그램 이미지 준비 중' 확인 | **PARTIAL — 사진 미표시 확인.** Blob/imageId 부재, IndexedDB 복원 실패, 로딩 실패, 과거 원본 미저장 중 원인은 미확정. 기존 데이터를 삭제·재등록해 문제를 가리지 않았고 코드 수정도 하지 않음 |
| 수강신청 목록/검색 | 2개 목록·필터·정원/잔여석·모집 상태 확인, 검색창에 '수영' 입력 후 수영 카드만 남는 것 확인. 이미 신청한 헬스 프로그램은 '신청한 프로그램' 버튼 비활성 상태 확인 | **PASS — 조회·검색·버튼 표시 범위.** 모든 필터 조합과 실제 신청 저장은 미검증 |
| 프로그램 상세/확인 모달 | 초급 수영 1부의 기간·첫/다음 수업일 2026-11-18·요금·정원 표시 확인. 신청하기→확인 모달 표시→ESC로 종료, 신청수0 유지 확인 | **PASS — 상세/모달/ESC 범위.** 확인 버튼은 누르지 않아 신청을 생성하지 않음 |
| 시설 대관 | 목록 3개·검색/유형/센터/날짜 컨트롤 확인. 안양·의왕은 예약 가능, 산본은 선택 날짜 예약 불가 표시. 실내 운동 공간 A 상세의 시간·단위·요금·날짜/시작/종료·시간대 표시 확인 | **PASS — 목록/상세 표시 범위.** 초기 시설 3개에는 사진 대신 준비 중 UI가 보임. 새 예약·선택에 따른 요금 재계산·충돌 저장은 검증하지 않음 |
| 센터 일정 | 안양 센터의 2026년11월 달력 확인. 다음 달→2026년12월/12월1일, 오늘→11월16일 복귀, 11월18일 선택 후 수영/헬스 수업2건과 시설 가용 시간 표시 확인 | **PASS — 월 이동·오늘·날짜와 일정 표시 범위.** 센터/유형 필터 전체 조합·예약 저장에 따른 갱신은 미검증 |
| 마이페이지 | 테스트 회원 프로필, 수강5건·시설예약3건 확인. 수영 취소완료/헬스 신청완료·첫/다음 수업일 및 메인 표시 일치. 수강 중/취소완료의 취소 버튼 비활성, 대기 시설의 변경 버튼 비활성 확인 | **PASS — 현재 회원 조회/상태/버튼 범위.** 다른 계정 개인정보 분리·새로고침 후 복원은 별도 미검증 |
| 시설 예약 변경 모달 | 실내 운동 공간 A의 예약 변경 버튼→현재 2026-11-21 10:00~11:00·변경 날짜/시간·가용시간·예상요금10,000원·내부 스크롤 확인→ESC 닫기 | **PASS — 열기/초기값/표시/ESC 범위.** 날짜/시간을 변경하거나 저장하지 않음 |
| 데스크톱 공통 UI | 로고·다크그린/라임·상단 활성 메뉴 확인. 마이페이지 아래로 스크롤한 상태에서도 헤더 상단 유지 확인 | **확인한 데스크톱 화면 한정.** 모바일·태블릿·전체 페이지 가로 넘침·포커스 트랩/스크린리더·모든 배너 타이밍은 미검증 |

### 발견 사항 및 후속 확인

**UI-01 / P2 — 현재 프로그램 2개의 대표사진 미표시**

- 재현: Brave 메인 인기 프로그램 → 수강신청 목록 → 초급 수영 1부 상세에서 사진 영역 확인.
- 기대: 해당 프로그램의 원본 이미지가 저장되어 있다면 같은 대표사진 표시.
- 실제: 메인은 기본 캘린더 아이콘, 목록/상세는 '프로그램 이미지 준비 중'. 초급 헬스 pt와 초급 수영 1부 모두 목록에서 준비 중이다.
- 관련 구현 경계: `Services/programState.js:restoreResourceImages()`, `imageStorageCore.js`, `Components/ContentImage.jsx`, MainPage/ProgramPage. 이번 실행에서 실제 저장된 imageId/Blob·브라우저 Network/Console을 조사하지 않았으므로 원인을 확정하지 않는다.
- 권장: 기존 자료를 지우거나 신규 이미지로 덮어쓰기 전에 원본 metadata의 imageId/imageName, IndexedDB의 해당 Blob 존재, 복원 오류 및 imageUrl 생성/로딩 경로를 읽기 전용으로 확인한다. 과거 imageName만 남은 자료인지 새 저장 이후 복원이 실패한 자료인지 구분해야 한다. 사용자 승인을 받은 후 필요한 수정/원본 재선택을 진행한다.

### 데이터 보존과 현재 판단

- 실제 신청 확정, 예약 확정, 예약 변경 저장, 신청/예약 취소, 이미지 변경/삭제, 관리자 조작, localStorage/IndexedDB 초기화는 실행하지 않았다. 기존 0명/1명 신청수와 기존 취소/신청/예약 상태를 확인했으며 확인 모달은 저장 없이 닫았다.
- 브라우저 내 검색·달력 선택·페이지 이동·동일 일반회원 Mock 진입만 수행했다. 소스/환경설정은 수정하지 않았고 이번에는 본 I절만 보고서에 추가했다.
- **결론:** Brave에서 Windows 화면 제어를 통한 실제 UI 검수는 가능했다. 요청한 여섯 영역을 위 범위에서 확인했으나 프로그램 대표사진 미표시는 해결되지 않았다. 확장 기반 직접 브라우저 연결과 모바일/실제 저장·동시성·전체 접근성 검수까지 통과한 것은 아니다. 기존 자동화115개 결과는 H절의 별도 실행 기록이며 이번 UI 검수를 이유로 다시 실행한 것으로 보고하지 않는다.
## J. 2차 QA — 실제 사용자 시나리오 및 반응형 검수

검수일: 2026-11-16. **이번 2차 실제 브라우저 시나리오는 도구의 정책 중단으로 완료하지 못했다.** I절의 이전 실제 UI 결과를 이번 실행의 PASS로 재사용하지 않는다. 기존 A~I 이력과 소스코드는 수정하지 않았으며 본 절만 추가한다.

### J-1. 검수 환경 및 Brave 접근

- 원본 `http://localhost:5173`은 HTTP 200 응답. 최신 App/routeUtils, 프로그램·시설 입력 UI, 계정 모델, package.json 및 기존 H/I절을 확인했다.
- 원본 파일 250개를 SHA-256으로 기록하고 `%TEMP%/playon-qa2-fd25eaf02ccb4d8fbb7966307b4b0b6a/client`에 최신 client를 복제했다. node_modules는 기존 설치 패키지를 연결했으며 설치/버전 변경 없음. 캐시·빌드 결과는 복제본 안에 생성했다.
- 원본 `.env.local` 및 실제 브라우저 저장 데이터는 복사하지 않았다. 임시 Vite 서버는 `http://localhost:5188`에서 정상 기동했다. 원본 서버/설정을 바꾸지 않았다. 임시 서버는 검사 후 종료했다.
- Windows computer-use의 앱 목록·Brave 창 접근성 조회는 성공했다. 새 검수 탭을 생성하는 `Control_L+t` 호출에서 다음 오류가 반환됐다:

> Computer Use has been stopped for this turn because it could not determine the current browser URL on Windows with enough confidence to enforce policy.

- 도구가 이번 턴의 Computer Use 중단을 명시했으므로 추가 앱 입력을 실행하지 않았다. 새 탭 생성의 완료 여부 및 격리 주소 진입은 확인하지 못했다. 같은 동작을 반복하거나 다른 수단으로 해당 제어 제한을 우회하지 않았다.
- 확인된 제한은 **Windows 브라우저의 현재 URL 인식 신뢰도에 따른 도구 정책 중단**이다. PLAYON의 JavaScript 오류, 확장 설치 실패, 권한 거절, ESC 취소 중 무엇이 원인인지 이번 오류로 단정할 수 없다. I절에서 같은 브라우저의 화면 제어가 성공했다는 사실과 이번 실행의 실패를 구분한다.

### J-2. 테스트 데이터 격리 및 보존

- 별도 포트는 같은 브라우저에서도 `localhost:5173`과 출처가 달라 localStorage/IndexedDB가 분리되는 방식이다. 원본 저장소를 복사하거나 초기화하는 방식은 사용하지 않았다.
- **서버만 준비되었고 실제 브라우저에서 격리 주소/초기 목록을 확인하지 못했다.** 따라서 사용자가 지정한 격리 확인 조건을 만족하기 전 데이터 변경 테스트를 중단했다.
- `QA_TEST_` 센터·프로그램·시설·신청·예약·공지는 실제 브라우저에 생성하지 않았다. 승인·반려·신청·예약·변경·취소·삭제를 실행하지 않았다. 기존 계정의 내역 및 기존 Mock 자료를 변경하지 않았다.
- 사전 원본 client 파일 250개를 종료 시 다시 비교하여 **변경/삭제 0개**를 확인했다. 기존 사용자 브라우저 데이터·localStorage·IndexedDB를 초기화하지 않았다. 임시 복제본·검사 로그는 보존했다.

### J-3. 실제 실행한 시나리오와 상태

| 항목 | 결과 | 실제 확인 근거 / 미실행 사유 |
|---|---|---|
| 원본 개발 서버 응답 | PASS | HTTP 요청 200. 실제 페이지의 UI 검수 PASS와 다름 |
| 임시 복제본 및 별도 포트 서버 | PASS | 250개 원본 해시 기록, 환경변수 제외 복사, Vite 5188 기동 확인 |
| Brave 전체 제어 환경 | PARTIAL | 앱/창/접근성 읽기 성공. 새 탭 생성 입력에서 URL 인식 정책으로 중단 |
| 격리 브라우저 페이지·초기 데이터 확인 | NOT TESTED | 해당 주소에 실제 진입하지 못함 |
| 일반회원 로그인·Toast·헤더·마이페이지·로그아웃·개인정보 비노출 | NOT TESTED | 이번 실행에서 PLAYON UI 미진입. 이전 I절 결과와 구분 |
| 운영자 로그인·승인된 센터 프로그램 등록·파일 선택·이미지·회차·정원 | NOT TESTED | 격리 확인 전 변경 작업 금지 조건에 따라 미실행 |
| 정상 수강신청·ID/이름/센터/상태/인원/첫 수업일 비교 | NOT TESTED | QA_TEST_ 프로그램·신청 미생성 |
| 중복/정원 초과/마감/비로그인 신청 차단 UI | NOT TESTED | 이번 실제 입력/오류 표시 검증 없음 |
| 수강신청 취소·유효 인원 감소·상태/순위 갱신·새로고침 복원 | NOT TESTED | 테스트용 신청 생성 전 중단. 기존 신청 취소하지 않음 |
| 인기 TOP 3·동률·취소 제외·대표 이미지·목록/상세 이동 | NOT TESTED | 신청 인원 변경/순위 비교 및 새 이미지 실제 로딩 미실행 |
| 운영자 시설 등록·이미지·요일/시간/단위/요금·새로고침 | NOT TESTED | QA_TEST_ 시설 미생성 |
| 시설 예약·견적·확정·마이페이지/메인 반영 | NOT TESTED | 테스트용 예약 생성 전 중단 |
| 과거/운영시간 외/중복/차단 시간 예약 예외 UI | NOT TESTED | 실제 브라우저 예외 입력 미실행 |
| 시설 예약 변경·이전 슬롯 재개방·새 슬롯 점유·각 화면 갱신 | NOT TESTED | 기존 예약 변경하지 않음 |
| 시설 예약 취소·슬롯 재개방·각 화면 갱신·새로고침 | NOT TESTED | 기존 예약 취소하지 않음 |
| 센터 달력·월/오늘/날짜/센터 선택·실제 회차·자원 상세 이동 | NOT TESTED | 이번 UI 미진입. I절의 이전 부분 확인과 별개 |
| 예약 생성/변경/취소 후 일정 연동·공개 일정 개인정보 제외 | NOT TESTED | 데이터 변경 및 실제 공개 화면 비교 미실행 |
| 관리자 로그인·대시보드·센터 신청·승인/반려 상태 | NOT TESTED | 이번 역할 전환 없음 |
| 공지 목록/작성/수정/삭제 확인 절차·일반회원 관리자 제한 | NOT TESTED | 기존 공지·승인 기록은 건드리지 않음 |
| 콘솔·Network·React/런타임/이벤트/비동기/저장 오류 | NOT TESTED | 브라우저 개발자 도구 미접근. 자동화 로그로 대체하지 않음 |

### J-4. 수강신청·취소 및 인기 프로그램 일관성

실제 QA_TEST_ 프로그램/신청을 만들지 않아 신청 이후 목록→상세→마이페이지→메인→인기 순위의 프로그램 ID·센터 ID·신청 상태·유효 신청수·첫 수업일 비교는 전부 NOT TESTED다. 기존 Mock 신청을 임의로 추가/취소하여 인원이나 순위를 조작하지 않았다. 자동화의 서비스·SSR 일관성 검사는 J-9에서 별도로 기록한다.

### J-5. 시설 예약·변경·취소 및 센터 일정

실제 테스트용 시설·예약을 생성하지 않아 새/이전 시간대의 점유·재개방, 견적, 변경·취소, 마이페이지/메인/일정·새로고침 상태 비교는 전부 NOT TESTED다. 기존 예약 예시나 실제 브라우저 예약을 대신 변경하지 않았다.

### J-6. 권한별 접근

이번 브라우저에서는 회원/운영자/관리자 로그인이나 역할 전환을 실행하지 않았다. 실제 화면 보호·소유권·다른 회원 정보 노출 여부를 이번 QA에서 통과 처리하지 않는다. 격리된 테스트 계정과 서버 권한 검증은 별개이며 후자는 여전히 백엔드 연동 대상이다.

### J-7. 모바일 및 반응형 결과

개발자 도구 디바이스 모드·창 너비 변경·실제 모바일 기기 검수 모두 미실시다. 아래는 실제 측정/조작 증거가 없으므로 각 셀을 NOT TESTED로 남긴다. CSS 분석 또는 기존 데스크톱 스크린샷으로 대체하지 않는다.

| 화면 | 360px | 390px | 768px | 1024px | 1440px |
|---|---|---|---|---|---|
| 메인 | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 로그인 | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 센터 찾기 | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 센터 상세 | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 수강신청 목록 | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 프로그램 상세 | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 시설 목록 | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 시설 상세 | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 센터 일정 | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 마이페이지 | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 운영자 관리 | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 관리자 대시보드 | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |

가로 넘침, 헤더 겹침, 카드/텍스트 잘림, 이미지 비율, 버튼 크기/터치, 모달 높이, 달력·테이블 스크롤, 푸터·Toast 위치도 이번 실제 화면에서 확인하지 못했다.

### J-8. 발견 오류 및 우선순위

**이번 실행에서 새로 재현한 PLAYON 앱 오류는 0건이다. 이는 정상 동작을 확인했다는 뜻이 아니라 실제 브라우저 시나리오를 실행하지 못했다는 뜻이다.** TOP 5를 만들기 위해 확인하지 않은 오류를 추가하지 않는다.

- 검수 차단 1건: Windows Computer Use의 현재 URL 인식 신뢰도 부족으로 해당 턴 제어 중단. 발생 단계는 Brave 새 검수 탭 생성. 기대는 격리 서버 진입, 실제는 입력 중단 및 대상 주소 확인 불가. 분류는 QA 도구/환경 차단이며 PLAYON 소스 P0~P3 오류로 판정하지 않는다. 수정할 앱 파일을 특정할 근거가 없다.
- I절 UI-01/P2의 기존 프로그램 이미지 미표시는 과거 실행에서 관찰한 후속 항목이다. 이번에는 새 이미지 등록/새로고침을 시험하지 못했으므로 미해결·해결 어느 쪽으로도 새 판정하지 않는다. 관련 확인 경계는 programState.restoreResourceImages, imageStorageCore, ContentImage 및 프로그램/메인 화면이다.
- 첫 회차/저장 충돌/상태 갱신 등 H절 수정은 자동화 회귀만 통과했으며 실제 브라우저 통과로 확대하지 않는다. 실제 재현이 없으므로 소스 수정 권고를 새로 확정하지 않았다.

### J-9. 최종 자동화 회귀 검사

브라우저 접근 중단 후 **임시 복제본의 client 폴더**에서 실제로 다음을 실행했다. 원본 프로젝트 설정/테스트 조건을 바꾸지 않았다.

| 명령 | 결과 |
|---|---|
| npm.cmd run build | PASS, exit 0, Vite 번들 생성 |
| npm.cmd run lint | PASS, exit 0, ESLint 오류 없음 |
| node --test | PASS, exit 0, 총115/통과115/실패0/취소0/건너뜀0, 약6.93초 |

기존96개와 1차 수정 회귀19개를 그대로 실행했으며 테스트를 삭제·완화하거나 이번 QA용 앱 코드를 추가하지 않았다. 테스트에는 역할/소유권, 프로그램/시설/예약 공통 서비스·SSR 흐름, 저장 충돌, 회차·날짜, 이미지 저장 어댑터 등이 포함되어 있다. 이는 Map·테스트 드라이버·SSR를 포함한 자동화 증거이며 실제 클릭·브라우저 이미지·반응형·DB 동시성 검증과 다르다.

로그 위치: `%TEMP%/playon-qa2-fd25eaf02ccb4d8fbb7966307b4b0b6a/{build.log,lint.log,tests.log,source-manifest.json}`. 원본의 API 키/사용자 저장 데이터는 복제하거나 로그에 출력하지 않았다.

### J-10. 백엔드·DB 인수인계 및 3차 QA

이번에는 실제 UI 업무 흐름을 완료하지 못했으므로 기존 인수인계 사항을 구현 완료로 바꾸지 않는다. 다음 항목을 재검수/인수인계 조건으로 유지한다.

1. 실제 서버의 인증 주체·회원별 조회·센터 소유권·관리자 심사 권한 검증.
2. 정원·중복 신청·겹치는 시설 예약 및 변경/취소의 DB 트랜잭션·버전/충돌 정책.
3. 실제 수업 회차·기간 경계·신청 시각·첫/다음 수업일의 공통 의미와 시간대.
4. 업로드 원본·imageId/URL·브라우저 이미지 복원·교체/삭제·미참조 파일 정리 및 Mock/실DB 비혼합.
5. 변경/취소 후 메인·마이페이지·목록·일정·인기 집계의 캐시 갱신/재조회와 새로고침 일관성.

**3차 QA 우선 순서:** 격리 서버와 이미 열린 테스트용 Brave 페이지를 준비하고 제어 가능 여부부터 확인 → UI에서 출처·빈 테스트 데이터 확인 → QA_TEST_ 자원/이미지 등록 → 회원 신청/취소 → 시설 예약/변경/취소 → 관련 화면·새로고침 비교 → 관리자/소유권·예외 → 12화면×5너비(60조합)·콘솔 검수. 이전 탭/사용자 데이터는 초기화하지 않고, 격리가 확인되지 않으면 데이터 변경 작업을 하지 않는다.

**2차 QA 최종 판단: 실제 사용자 시나리오 및 반응형 검수 미완료.** 자동화115개·빌드·lint는 재실행하여 통과했지만 핵심 목표인 실제 신청·예약·변경·취소 이후의 브라우저 데이터 일관성은 NOT TESTED다. 기존 코드와 사용자 데이터는 보존했고 발견 오류의 자동 수정은 수행하지 않았다.
## K. 기존 Brave PLAYON 탭만 사용한 읽기 전용 재검수 — 2026-11-16

- 새 탭/프로필을 만들지 않았다. 기존 client 탭의 주소창 `localhost:5173/#/main`과 문서 URL `http://localhost:5173/#/main`을 먼저 확인한 뒤 검수를 시작했다. 보안/권한/브라우저 설정을 해제하거나 변경하지 않았다.
- Windows computer-use로 동일 탭 안에서 #/programs, #/facilities, #/schedules, #/login을 조회하고 마지막에는 #/main으로 복귀했다. 기본 메뉴 입력에서 캐시된 요소 오류가 한 번 발생하여 최신 상태를 다시 확인했다. 이후에는 주소가 확인된 기존 탭의 주소창을 통한 경로 이동으로 검수했다. URL을 확인할 수 없는 상태에서 다른 도구로 제한을 우회하지 않았다.

| 화면/항목 | 이번 실제 확인 결과 | 검증하지 않은 범위 |
|---|---|---|
| 접근/메인 | 현재 탭의 출처 확인 및 실제 메인 렌더링 성공. 기존 회원 헤더 확인 | 새 탭 생성 문제가 근본적으로 해결됐다고 판정하지 않음 |
| 로그인 | 로고·배경·이메일/비밀번호 입력창·로그인·비밀번호 찾기·카카오/Google 버튼 실제 표시 확인 | 로그인 제출·Mock 진입·로그아웃·인증 성공/실패 검사는 실행하지 않음 |
| 수강신청 | 프로그램2개, 기간/센터/요금/정원·잔여석·모집 상태 표시, 이미 신청한 헬스 프로그램의 '신청한 프로그램' 비활성 버튼 확인 | 신청·취소·실제 저장·중복/정원 예외 입력은 제외 |
| 프로그램 이미지 | 헬스/수영 모두 '프로그램 이미지 준비 중', 메인도 기본 아이콘 표시를 다시 확인 | 원본 Blob/imageId·Network·복원 실패 원인은 조사하지 않음. I절 UI-01 후속 확인 필요 |
| 시설 대관 | 시설3개와 검색/유형/센터/날짜 컨트롤 표시. 안양/의왕 예약 가능, 산본 선택 날짜 예약 불가 표시 확인 | 예약 생성·변경·취소·슬롯 변경·견적 계산은 제외 |
| 센터 일정 | 안양 센터의 2026년11월 달력, 11월16일 수업1건·시설1개·가용12시간대, 11월18일 수업2건·시설1개 표시 확인 | 월/날짜/센터 변경 조작과 데이터 변경 후 일정 갱신은 이번에는 실행하지 않음 |
| 종료 상태 | 기존 탭 #/main 복귀 후 '테스트 회원'/로그아웃 헤더로 기존 로그인 상태 유지 확인 | 브라우저 저장소 내용의 전후 바이트 비교는 하지 않음 |

조회 범위에서 네 화면은 실제 렌더링을 확인했지만 기능 전체를 PASS 처리하지 않는다. 프로그램 대표사진 미표시는 계속 관찰됐다. 기존 storage/IndexedDB를 초기화하거나 계정/신청/예약 자료를 변경하는 동작은 실행하지 않았다. 실제 변경 테스트와 모바일/반응형·개발자 콘솔은 미검증으로 유지한다. 소스·환경설정은 변경하지 않았고 이 결과 기록만 보고서에 추가했다. 이번에는 코드 변경이 없어 빌드·자동화 테스트를 재실행하지 않았다.
## L. 프로그램 대표 이미지 오류 검수 (2026-11-16)

### L-1. 결론과 실제 저장 데이터

기존 I/K의 대표사진 미표시는 현재 저장된 레거시 이미지 참조 누락으로 확인했다. 현재 코드에서 이미지 저장·복원·표시 오류는 재현되지 않았다. 앱 소스·CSS·인증·기존 프로그램 데이터는 수정하지 않았다. 아래 추가 기록이 과거의 미검증 상태를 보완하며, 기존 기록은 유지한다.

기존 Brave 탭의 주소 `http://localhost:5173/#/main`을 먼저 확인하고 DevTools에서 프로그램 이미지 메타데이터만 읽었다. 두 항목 모두 `imageId` 속성이 없고 저장된 `imageUrl`도 없었다.

| 프로그램 | 내부 ID | 남아 있는 파일명 | 이미지 참조 |
|---|---|---|---|
| 초급 수영 1부 | program-85180530-a713-49eb-aed9-26a8dfb42794 | PLAYON_ICON_128.png | imageId 없음, imageUrl 없음 |
| 초급 헬스 pt | program-70549a8e-648e-47e3-b919-0b788df750f5 | 네온 그린 플레이온 스포츠 로고.png | imageId 없음, imageUrl 없음 |

동일 출처에서 `indexedDB.databases()` 결과를 `playon-dev-media` 이름으로 한정해 조회한 결과는 빈 배열이었다. 기존 DB를 열거나 생성·삭제하지 않았다. 파일명은 남아 있으므로 이미지가 처음부터 선택되지 않았다고 단정하지 않는다. 과거 저장 실패인지, 이전 비영속 저장 방식인지, 이후 브라우저 저장소가 제거된 것인지는 현재 자료만으로 구분할 수 없다. **파일명만으로 원본 Blob을 복원하거나 임의로 프로그램에 연결할 수 없다.** 두 프로그램의 '프로그램 이미지 준비 중'은 현재 데이터에 맞는 정상 대체 표시다.

### L-2. 추적한 실제 경로

| 단계 | 파일·함수 | 확인 내용 |
|---|---|---|
| 파일 선택·미리보기 | client/src/Components/ImagePicker/ImagePicker.jsx, client/src/Hooks/useUploadImage.js | 파일 형식/용량 검증, 파일 상태 전달, 별도의 미리보기 URL과 정리 |
| 등록 폼 제출 | client/src/Hooks/useProgramEditor.js | 선택 File을 manageProgram에 전달 |
| 이미지와 메타데이터 저장 | client/src/Services/programApi.js: manageProgram, client/src/Services/resourceImages.js: saveResourceImage | Blob 저장 후 imageId를 프로그램 저장에 전달; 메타데이터 저장 실패 시 신규 Blob 정리; 교체 성공 후 이전 Blob 정리 |
| Blob 저장 | client/src/Services/imageStorageCore.js: createIndexedImageRepository/createImageStorage | playon-dev-media/images의 id와 Blob, 트랜잭션 완료 후 성공; 실패 시 경고·예외 |
| 프로그램 영속 저장 | client/src/Services/programStoreCore.js: save/publish | imageId/imageName 저장, 일시적인 Blob URL은 null로 직렬화 |
| 새로고침 복원 | client/src/Services/programState.js: imageReady/restoreResourceImages, programStoreCore.js: attachImage | imageId로 Blob 조회 → 새 Object URL 생성 → 프로그램 ID/현재 imageId가 일치할 때 연결; 실패 시 경고와 대체 UI |
| 목록·상세·메인 | client/src/Pages/ProgramPage/ProgramPage.jsx, client/src/Pages/MainPage/MainPage.jsx, client/src/Components/ContentImage.jsx | 공통 프로그램 상태의 imageUrl 사용; 이미지 없거나 img onError 시 대체 UI |

비동기 복원은 상태 구독에 반영되고, 미리보기 URL 해제가 공유 프로그램 URL을 조기에 해제하지 않는다. URL은 브라우저 수명 동안만 사용하고 원본은 IndexedDB로 분리하는 현재 구조를 유지했다.

### L-3. 변경 파일과 수정 전후

- 신규: `client/tests/programImages.test.js` — 실제 서비스 모듈·IndexedDB 어댑터·React SSR을 연결하는 이미지 회귀 테스트. 브라우저 사용자 저장소를 쓰지 않고 테스트 프로세스의 Map 기반 저장소만 사용한다.
- 추가 기록: `PLAYON_QA_REPORT.md`의 본 절.
- 앱 소스 수정 없음: 확인된 앱 코드 결함이 없어 불필요한 수정을 하지 않았다. 기존 파일 해시 비교에서도 기존 client 파일 변경 없음. 기존 테스트 삭제·완화, 패키지·설정 변경 없음.
- 전후 모두 원래 두 프로그램은 대체 화면 유지. 사진을 임의 배정하거나 기존 프로그램을 재등록하지 않았다. 새 이미지가 정상 저장된 격리 프로그램은 세 화면에 표시되고 새로고침 후 복원됐다.

### L-4. 자동화 회귀 검증

| 시나리오 | 결과·근거 |
|---|---|
| 이미지 저장 성공·프로그램 ID 연결 | PASS: 저장한 PNG 바이트와 Blob 비교, 프로그램 imageId와 저장 ID 일치, Blob URL 직렬화 제외 |
| 이미지 있는 목록·상세·메인 | PASS: 실제 서비스 조회 및 세 화면 SSR에 동일 이미지 URL |
| 새로고침 이미지 복원 | PASS: 독립 Vite 서비스 인스턴스에서 동일 저장소 복원, 새 URL 생성, 메타데이터 불변 |
| 이미지 교체 | PASS: 프로그램 ID 유지, 신규 imageId, 세 화면 갱신, 이전 Blob 정리 |
| 서로 다른 프로그램의 이미지 연결 | PASS: 서로 다른 ID/이미지 참조 유지 |
| 이미지 저장 실패 | PASS: 기존 메타데이터·Blob 보존, 작업 실패 전달 |
| 이미지 조회 실패 | PASS: 프로그램 보존, 경고 및 대체 UI, 렌더링 예외 없음 |
| 과거 파일명만 있는 데이터·원본 Blob 누락 | PASS: 레거시 프로그램 유지, 임의 사진 생성 없이 대체 UI |

최종 실행은 원본 코드를 복제한 임시 client에서 진행했다. 실제 환경변수 파일은 복제하지 않았고, 설치된 의존성만 재사용했다. Vite 캐시/빌드는 임시 복제본에만 생성했다.

| 명령 | 결과 |
|---|---|
| node --test | PASS: 총 124, 통과 124, 실패/취소/건너뜀 0 (기존 115 + 신규 하위 시나리오 8 및 부모 테스트 1) |
| npm.cmd run lint | PASS: ESLint 오류 없음 |
| npm.cmd run build | PASS: 215 모듈, Vite 프로덕션 빌드 완료 |

PowerShell의 npm.ps1 실행 정책으로 최초 npm 호출은 차단되어 npm.cmd로 실행했다. 보안 설정 변경은 하지 않았다. 초기 작성 테스트에서 getProgram의 인자를 객체 대신 문자열로 전달한 오류와 Buffer import 누락을 테스트 파일에서 바로잡았으며, 앱 동작/기존 검증 조건을 변경한 것은 아니다.

실행 로그: `%TEMP%/playon-image-qa-5a4d12f7e7654d24b883ab608842e091/{tests.log,lint.log,build.log,before.json}`.

### L-5. 실제 Brave 검수

새 탭·브라우저 프로필을 만들지 않고 기존 PLAYON 탭 한 개를 사용했다. 원래 localhost:5173에서는 읽기 전용 조사만 했다. 이미지가 연결된 기존 프로그램이 없어 임시 복제본을 `http://localhost:5190`에서 실행했다. 출처가 달라 localStorage/IndexedDB가 분리되며, 해당 출처에서 프로그램 0건을 직접 확인한 후 테스트용 운영자로 로그인했다. 환경설정·확장 프로그램 설정은 바꾸지 않았다.

격리 테스트 프로그램: `QA_TEST_IMAGE_20261116` / `program-3026f0b0-f6ed-4726-aa3f-581f988d63b5`. 기존 프로젝트 자산 Banner01.jpg를 테스트 사진으로 명시적으로 선택했고, 원래 두 프로그램에는 배정하지 않았다. 날짜/종목 입력은 native 날짜 입력 자동화 제약 때문에 격리 페이지 DevTools의 DOM 입력 이벤트로 보조했으며, 파일 선택은 실제 파일 대화상자, 미리보기·저장은 실제 폼 버튼을 사용했다. 따라서 순수 수동 날짜 입력 UX 전체를 통과 처리하지 않는다.

| 실제 확인 항목 | 결과 |
|---|---|
| 원래 5173 두 프로그램 목록 | 대체 화면 재확인, 기존 항목 변경하지 않음 |
| 격리 파일 선택·미리보기 | PASS: 헬스장 사진 실제 표시 |
| 격리 등록·목록 이동 | PASS: 개발용 저장 후 운영자 목록에 프로그램 표시 |
| 격리 수강신청 목록 | PASS: 선택 사진 실제 표시 |
| 격리 프로그램 상세 | PASS: 동일 사진 실제 표시 |
| 상세 화면 Ctrl+R 후 | PASS: 새 페이지 로딩 후 동일 사진 복원, 개발용 로그인은 기존 정책대로 해제 |
| 새로고침 이후 메인 인기 프로그램 | PASS: 같은 프로그램과 사진 실제 표시 |
| 이미지 교체 UI·교체 후 재새로고침 | NOT TESTED: 서비스·세 화면 갱신은 자동화 검증, 실제 브라우저 교체는 수행하지 않음 |
| 브라우저 실제 이미지 디코딩 실패·저장 용량 초과 | NOT TESTED: 강제로 사용자 환경을 변경하지 않음; 저장/조회 예외는 자동화 검증 |
| 모바일·모든 화면 크기 | NOT TESTED: 이번 검수는 이미지 수명 주기 중심이며 전체 반응형 검수 아님 |

검수 후 동일 탭을 원래 `http://localhost:5173/#/programs`로 돌려 두 프로그램과 대체 UI를 다시 확인했다. 기존 localStorage/IndexedDB 초기화·프로그램 편집·신청·취소·예약 변경은 하지 않았다. 원래 출처를 벗어난 실제 페이지 이동은 메모리 Mock 세션을 종료할 수 있으므로 로그인 상태 유지 검증으로 간주하지 않는다. 격리 테스트 데이터도 임의 초기화하지 않았다.

### L-6. 남은 사항 및 백엔드·DB 연동 주의

현재 원본 데이터만으로 기존 두 프로그램의 사진을 자동 복구할 수 없다. 과거 Blob 백업·매핑이 있는지 별도 확인하고, 없다면 운영자가 원본을 선택해 변경하는 작업에 대한 승인을 받은 뒤 진행해야 한다. 파일명이 같다는 이유만으로 로컬 파일을 자동 연결하지 않는다. 이번에는 기존 데이터 변경을 하지 않았다.

백엔드 연결 시 영속 이미지 ID/접근 가능한 URL을 프로그램과 함께 제공하고, 목록·상세·인기 프로그램에서 동일한 참조를 사용해야 한다. Blob URL을 DB의 영속 URL로 저장하지 않는다. 업로드 실패와 메타데이터 저장 실패의 보상 처리, 이미지 교체 성공 후 이전 원본 정리, 캐시 갱신/버전, 서버 파일 형식·실제 내용·5MB 제한 검증, 센터 소유권 및 업로드/삭제 권한, 미참조 이미지 정리 정책을 협의한다. Mock IndexedDB는 해당 브라우저·출처에 종속되므로 운영 이미지 저장소나 백업으로 취급하지 않는다.

**이번 이미지 검수 판단:** 현재 저장·표시 코드의 재현 가능한 결함 없음. 기존 레거시 데이터의 원본/참조 부재를 확인했고, 새 이미지 저장부터 세 화면 표시·새로고침 복원까지 격리 Brave 검수를 통과했다. 플랫폼 전체의 이전 미검증 항목까지 통과로 변경하지 않는다.

## M. 프로그램 이미지 규격 통일 및 상담 신청 구현 (2026-11-16)

### M-1. 구현 요약과 데이터 보존

기존 서비스·저장소·라우팅을 분석한 후 프로그램 이미지와 신청 방식을 확장했다. 기존 로그인/센터/이미지/수강/시설/공지 데이터를 삭제하거나 초기화하지 않았다. 기존 IndexedDB 이미지 저장·복원·프로그램 ID 연결과 수강신청 취소·시설 도메인을 유지했다. API 주소/DB 연결/라이브러리를 추가하지 않았다.

- 목록 이미지와 상세 이미지, 메인 이미지 및 운영자 프로그램 이미지/편집 미리보기를 16:9, cover, center로 표시한다. 파일을 변형해 저장하지 않는다. 이미지가 없는 목록/상세의 기존 안내와 메인 대체 아이콘은 유지했다.
- 목록은 동일 너비 그리드·균등 행·세로 Flex로 정렬하고 하단 액션을 아래로 배치한다. 긴 제목은 자르지 않고 줄바꿈한다. 메인 TOP 3 섹션·순위/모집 배지·브랜드 색상은 유지하고 이미지·콘텐츠만 정리했다.
- 프로그램 `applicationType` 선택: direct / consultation. 기존 필드 없는 프로그램은 direct로 해석하며 기존 신청 수를 유지한다. 유효 수강 신청 또는 활성 상담이 있으면 신청 방식 변경을 거부한다.
- 상담 접수/진행 중/완료/수강 확정/취소를 별도 내역으로 관리한다. 상담 접수·완료만으로 정원을 차감하지 않는다. 운영자는 소유한 승인 센터의 상담 상태·메모를 관리하고, 일반 회원은 본인 상담 상세·취소·최종 동의를 이용한다.
- 상담 완료 → 마이페이지 수강 확정 대기 → 회원의 확정 동의 → 기존 enrollment 생성 함수의 정원/기간/중복/승인 검증 → 상담과 enrollment 단일 커밋. 확정 실패 시 두 상태를 함께 롤백한다. 운영자가 회원 동의 없이 수강 확정할 수 없다.
- 마이페이지에 기존 수강 내역을 유지하고 '내 수강·상담 현황'과 별도 상담 목록을 추가했다. 확정 후 기존 수강신청·홈 예약·인기순위 흐름을 공유한다. 미확정 상담은 홈의 확정 예약으로 표시하지 않는다. 인기 순위에 상담 건수는 포함하지 않는다.
- 모달은 native dialog로 포커스·ESC·닫기·중복 제출 방지를 처리한다. 동의 체크는 기본 해제다. 연락처·방식·명시적 동의 및 선택 입력 길이를 검증하며, 개인 연락처·문의는 공개 프로그램 화면에 반환하지 않는다. 운영자 메모/이력은 회원 조회에서 제외한다.

### M-2. 수정 및 생성 파일

| 구분 | 파일 |
|---|---|
| 신규 검증/서비스 | client/src/Utils/consultations.js, client/src/Services/consultationStoreCore.js, client/src/Services/consultationApi.js |
| 공통 저장/신청 확장 | client/src/Services/programStoreCore.js, client/src/Utils/programs.js |
| 신규 상담 UI | client/src/Components/Consultations/ConsultationModal.jsx, ConsultationRecords.jsx, Consultations.css |
| 프로그램 편집 | client/src/Components/ProgramEditor/ProgramEditor.jsx, ProgramEditor.css |
| 공개 프로그램 | client/src/Pages/ProgramPage/ProgramPage.jsx, ProgramPage.css |
| 운영자 | client/src/Pages/OperatorPage/OperatorPage.jsx, OperatorPage.css |
| 회원 마이페이지 | client/src/Pages/MyPage/MyPage.jsx |
| 메인 이미지/신청 방식 | client/src/Pages/MainPage/MainPage.jsx, MainPage.css |
| 신규 자동화 | client/tests/consultations.test.js, client/tests/consultationRendering.test.js |
| 문서 | client/INTEGRATION.md, PLAYON_QA_REPORT.md |

App.jsx·인증/로그인·기존 라우팅·이미지 저장 서비스·시설·지도 코드와 기존 테스트는 변경하지 않았다. 이번 테스트 과정의 Vite 캐시와 dist는 도구 생성물이다.

### M-3. 자동화 결과

| 검사 | 결과 | 범위와 한계 |
|---|---|---|
| node --test (client 작업 디렉터리) | PASS: 132/132, 실패/취소/건너뜀 0 | 기존 124 유지 + 새 도메인 7 및 SSR 통합 1 |
| npm.cmd run lint | PASS, exit 0 | ESLint 오류 없음 |
| npm.cmd run build | PASS, exit 0 | 221 모듈 변환, Vite 프로덕션 번들 생성 |
| 상담 필수값·미리 선택되지 않은 동의 | PASS | 순수 검증 및 SSR 마크업 검사 |
| 비로그인 차단·활성 상담 중복 차단 | PASS | 실제 서비스/도메인 호출, 가상 메모리 데이터 |
| 접수·진행·완료 후 정원 불변 | PASS | 완료와 확정을 구분 |
| 운영자의 임의 확정 금지·회원 최종 동의 | PASS | 같은 enrollment 함수 사용 및 연결 ID 확인 |
| 여러 후보 중 정원 초과 확정 차단 | PASS | 단일 프로세스 Mock 순차 요청; DB 동시성 보장 아님 |
| 회원/운영자 소유권과 개인정보 필터 | PASS | 타인 변경/조회 거부, 메모 비공개, 공개 프로그램·홈에서 문의 미노출 |
| 상담 취소·재접수·신청 방식 변경 제한 | PASS | 취소 이력 유지 및 기존 direct 경로 재사용 |
| 새로고침 복원·레거시 v1/v2 호환 | PASS | 새 저장소 인스턴스 복원, 기존 imageId·신청 수 유지 |
| 최종 확정 저장 실패 | PASS | 상담 상태/신청 배열/정원 함께 롤백 |
| 프로그램·마이페이지·운영자·메인 연결 | PASS (SSR) | 상담 버튼/운영자 선택/대기 동의/확정 이후 신청 수/개인정보 미노출 확인 |
| 기존 이미지 수명주기·시설·공지·권한 등 회귀 | PASS (기존 자동화) | 종전 124 검증 조건을 삭제하거나 완화하지 않음 |

로그: `%TEMP%/playon-consult-tests.log`, `playon-consult-lint.log`, `playon-consult-build.log`. 초기에 프로젝트 루트에서 실행한 일부 Vite SSR 검사는 root 경로 오류로 실패하여, 올바른 client 디렉터리에서 재실행했다. import 앞에 남은 기존 BOM으로 발생한 ESLint 오류는 해당 수정 파일의 중간 BOM을 제거해 해결했다. 최종 명령은 모두 exit 0이다.

### M-4. Brave 및 반응형 검수 — 미검증 사항

computer-use 스킬로 이미 열린 Brave PLAYON 창 하나를 선택했다. 실제 주소창/문서 URL `http://localhost:5173/#/main`은 확인했다. 새 탭/프로필을 만들지 않았다. 기존 사용자 데이터에 쓰기 테스트를 하지 않기 위해 기존 환경변수 파일 없는 임시 복제본을 localhost:5191로 준비했다.

동일 탭에서 `http://localhost:5191/#/programs`를 입력하고 이동하는 순간 도구가 **현재 브라우저 URL을 정책 적용에 충분한 확신으로 판별할 수 없다**는 이유로 이번 턴의 Computer Use를 중단했다. 이후 브라우저 입력을 하지 않았으며 보안 설정 변경·우회·다른 창을 통한 재시도는 하지 않았다. 서버 HTTP 응답이나 코드/SSR을 실제 화면 확인으로 대체하지 않는다.

| 실제 브라우저 항목 | 결과 |
|---|---|
| 기존 Brave 탭과 localhost:5173 URL | 확인 |
| 이번 수정의 16:9 이미지·긴 제목·하단 버튼 실제 배치 | NOT TESTED |
| 상담 모달 클릭·입력·ESC·포커스 실제 조작 | NOT TESTED (코드 구현 있음) |
| 등록→상담→운영자 처리→회원 확정의 브라우저 시나리오 | NOT TESTED (자동화 서비스/SSR만 통과) |
| 360px / 390px / 768px | 모두 NOT TESTED |
| 등록 사진과 운동 종목의 시각적 일치 | NOT TESTED: 이미지를 임의 교체하지 않음 |
| 이번 CSS 적용 후 실제 새로고침 이미지 표시 | NOT TESTED: 이전 L절의 기존 버전 검수와 구분; 현재 회귀 자동화는 통과 |

QA용 상담·프로그램은 브라우저 저장소에 생성하지 않았다. 기존 localStorage/IndexedDB 및 원래 프로그램/이미지/신청/예약 데이터를 초기화·수정하지 않았다. 자동화는 프로세스 내 가상 Map과 가상 회원/연락처만 사용했다. 브라우저가 중단돼 원래 주소로 되돌리는 조작도 시도하지 않았다.

### M-5. 백엔드 인수인계 및 후속 검수

`client/INTEGRATION.md`에 프로그램 신청 방식/상담 API, 회원·센터·프로그램 관계, 상담 상태·동의/메모/이력/최종 enrollment 연결, 서버 인증·소유권·개인정보 접근 통제, 활성 상담 유일성, 확정 멱등성·정원 트랜잭션, 보관/삭제 정책, Mock/DB 전환·중복 노출 방지 요구사항을 추가했다. 엔드포인트나 테이블 규격을 확정하지 않았으며 정책 미확정 사항은 협의 필요로 남겼다.

개발 저장소의 상담 연락처/문의/메모는 브라우저에 유지되므로 **실제 개인정보를 입력하지 않아야 한다.** 개발 안내와 동의 UI는 운영 보안·법적 정책을 대신하지 않는다. 실제 권한 검증과 동시 확정 트랜잭션은 서버·DB에서 처리해야 한다.

후속 검수는 URL 판별이 가능한 기존 Brave 탭에서 격리 출처를 확인한 뒤 수행한다: 서로 다른 비율의 테스트 이미지·긴 제목 3개 이상으로 목록/메인/상세/운영자 확인 → 360/390/768px 가로 오버플로와 버튼 정렬 → 실제 모달 입력/키보드 → 회원·운영자 교대로 상담/메모/최종 확정 → 새로고침 및 수강 취소 후 전체 화면 비교. 실제 사용자의 기록을 변경하지 않는다.

**이번 판단:** 요청한 프론트엔드 구조와 기능 구현 및 전체 자동화 통과. 실제 Brave UI와 모바일 시각 검수는 도구 제한으로 미완료이며 전체 브라우저 검수 통과로 보고하지 않는다.

## N. 신청·예약 확인 UI 및 표시용 예약번호 (2026-11-16)

### N-1. 구현 내용

- 기존 `AdminConfirm`을 재사용했다. 흰색/20px 모서리/그림자/딤/상단 중앙 아이콘/다크그린 제목/연한 그린 요약/라임 확인 버튼/회색 돌아가기 버튼으로 정리했다. 버튼 높이는 46px로 통일하고, 작은 화면의 여백·최대 높이·내부 스크롤을 처리한다. 기존 ESC·포커스 복귀·pending 잠금·저장 실패 안내·반려 사유 처리는 유지했다.
- 시설: '시설 예약 확인'에 센터·시설·날짜·시작/종료 시간·예상 금액과 '예약 확인' 버튼. 수강: '수강 신청 확인'에 프로그램·센터·운영 기간·요일/시간·수강료와 '수강 신청' 버튼.
- 상담: 입력/검증 후 기존 입력 dialog를 닫고 같은 `AdminConfirm`의 '상담 신청 확인' 단계로 전환한다. 프로그램·센터·방식·희망 시간대를 요약하고 '상담 접수' 버튼을 제공한다. 돌아가면 입력 내용을 유지한다. 모달을 둘 다 열린 상태로 유지하지 않는다.
- 확인 전 문구는 정보 확인 요청이며, 실제 서비스 저장 성공 후에만 기존 Toast를 표시한다. Mock·실제 결제 없음 안내를 유지한다. 정원/중복/충돌 검증은 기존 서비스를 그대로 거친다.
- 신규 기록은 내부 ID와 별도 `displayNumber`를 저장한다. 시설 F, 수강 C, 상담 S / 신청 시점 한국 날짜 / 일자·유형별 최소 4자리 증가 번호다. `numberCounters`와 기록을 공통 저장소의 한 커밋으로 저장하고 실패 시 함께 롤백한다. 기존 번호 최댓값도 확인하므로 배열 순서를 바꾸거나 카운터가 없는 저장본을 읽어도 남은 번호와 중복되지 않는다.
- 기존 Web Locks와 저장 토큰 충돌 거부를 유지한다. 오래된 탭이 같은 번호를 계산해도 저장 커밋을 거부한다. 서버·다른 브라우저까지 포괄하는 전역 유일성을 프론트엔드가 보장한다고 주장하지 않는다.
- 변경·취소·새로고침 후 번호와 내부 ID를 유지한다. 상담 확정 시 S번호 상담은 보존하고 C번호 enrollment를 생성·연결한다. 과거 기록에 임의 번호를 발급하지 않고 '이전 예약', 기존 fixture는 '예시 데이터'와 '예시' 배지로 구분한다. 조회만으로 마이그레이션 쓰기를 하지 않는다.
- 마이페이지와 홈 예약 요약에 표시번호/과거 구분을 추가했다. 나의 예약 현황은 예약번호·유형·이름·센터·날짜·시간·상태·상세 보기로 구성하고 모바일 테이블 스크롤을 유지한다. 내부 ID 문자열을 테이블·상세 본문에 표시하지 않는다. 내부 ID는 상세 링크/데이터 연결에 계속 사용한다.
- 기존 예약 상세 경로는 유지하며 표시번호로도 본인 상세를 찾을 수 있다. 센터/이름/유형/일시/신청일/상태/금액을 표시하고 기존 `useMemberManagement`와 `ManagementModal`로 변경·취소한다. 상담 상세에는 기존 상담 상세/취소/최종 동의 기능을 연결했다. 과거 금액을 알 수 없으면 '금액 확인 중'으로 표시한다.

### N-2. 변경 파일

| 역할 | 파일 |
|---|---|
| 공통 확인 모달 | client/src/Components/AdminConfirm.jsx, AdminConfirm.css |
| 수강 확인 요약 | client/src/Hooks/useProgramApplication.js, client/src/Pages/ProgramPage/ProgramPage.jsx |
| 시설 확인 요약 | client/src/Pages/FacilityPage/FacilityPage.jsx |
| 상담 입력/확인·상세 | client/src/Components/Consultations/ConsultationModal.jsx, ConsultationRecords.jsx |
| 표시번호 공통 UI/규칙 | client/src/Components/ReservationNumber.jsx, ReservationNumber.css, client/src/Utils/reservationNumbers.js (신규) |
| 번호의 원자적 발급·저장 | client/src/Services/programStoreCore.js, facilityStoreCore.js, consultationStoreCore.js |
| 본인 조회·상세 연결 | client/src/Services/reservationApi.js, client/src/Hooks/useReservations.js, client/src/Pages/ReservationPage/ReservationPage.jsx |
| 마이페이지/홈 표시 | client/src/Pages/MyPage/MyPage.jsx, client/src/Pages/MainPage/MainPage.jsx |
| 신규 회귀 검사 | client/tests/reservationNumbers.test.js, reservationPresentation.test.js |
| 문서 | client/INTEGRATION.md, PLAYON_QA_REPORT.md |

이미지 저장소/지도/센터 일정/로그인·권한/프로그램 정원·시설 충돌 계산은 교체하지 않았다. 기존 테스트를 삭제하거나 검증 조건을 완화하지 않았다. 실제 API·결제 요청이나 브라우저 저장소 초기화를 하지 않았다.

### N-3. 자동화 검증 결과

| 검사 | 결과 | 근거 |
|---|---|---|
| 전체 node --test (client) | PASS **137/137** | 기존 132 + 신규 번호 4 + 표시 통합 1, 실패/취소/건너뜀 0 |
| npm.cmd run lint | PASS, exit 0 | ESLint 오류 없음 |
| npm.cmd run build | PASS, exit 0 | 프로덕션 번들 생성 |
| 시설/수강/상담 공통 확인 UI | PASS (SSR) | 제목·요약 항목·각 확인 버튼·Mock 안내·완료 전 문구 검사 |
| 번호 정책/중복 방지 | PASS | 한국 날짜 경계, 일자/유형 분리, 카운터 및 기존 번호 최댓값, 배열 역순에서도 동일한 다음 값 |
| 기존 ID 보존/번호 불변 | PASS | 수강·시설·상담 생성→상담 확정→시설 변경/취소→수강 취소→재생성→새 인스턴스 복원 |
| 저장 실패 및 오래된 writer | PASS | 기록·번호 카운터 동시 롤백, stale 저장 거부 후 재조회 시 다음 번호 |
| 과거 기록 | PASS | 읽기 시 저장소 불변, 기존 ID/imageId 보존, '이전 예약' 표시와 fixture 배지 |
| 상세·마이페이지·홈 | PASS (SSR/서비스) | C/F/S 표시, 번호 기반 상세 조회, 내부 UUID 본문 제거, 기존 변경/취소 버튼, 상담 상태 구분 |
| 인증·기존 회귀 | PASS (자동화) | 비로그인 상세 미노출 및 종전 신청/시설/상담/이미지/일정/공지 검사 유지 |

로그: `%TEMP%/playon-reservation-tests.log`, `playon-reservation-lint.log`, `playon-reservation-build.log`. 테스트는 프로세스 내 가상 회원·이미지·Map 저장소를 사용하며 기존 사용자의 브라우저 저장소를 사용하지 않는다. 카운터의 실제 DB 동시성·최종 발급 책임은 백엔드에 있다.

### N-4. 실제 Brave 확인과 미검증 범위

computer-use로 기존 Brave PLAYON 탭의 `http://localhost:5173/#/mypage` 주소를 확인했다. 새 탭/프로필을 만들지 않았으며, 이번 브라우저 검수는 상태 읽기만 했다. 에이전트가 신청·예약·취소·확정·로그인 버튼을 누르거나 사용자 데이터를 변경하는 UI 입력은 하지 않았다.

- **실제 관찰:** 마이페이지 수강/시설 표에 '예약번호'와 '이전 예약'·'예시 데이터'·'예시' 배지가 표시됐다. 기존 취소 완료 내역과 변경/취소 버튼도 유지되어 있었다.
- **실제 관찰:** 이후 기존 시설 화면에 '시설 예약 확인' dialog가 열린 상태를 확인했다. 센터/시설/날짜/20:00~21:00 시간/10,000원 예상 금액, 중앙 아이콘, 그린 요약, 딤, 회색/라임 동일 높이 버튼과 실제 결제 없음 안내가 표시됐다. 확인 버튼을 누르지는 않았다. 마지막 중앙 배치 CSS 보정 이후 해당 모달 재관찰은 하지 못했다.
- 브라우저 페이지는 관찰 사이에 시설 페이지와 로그인 페이지로 바뀌었다. 그 원인을 사용자 조작 또는 개발 HMR 중 어느 것으로도 단정하지 않으며 에이전트의 이동/저장 테스트 결과로 보고하지 않는다.
- **NOT TESTED:** 수강 확인창 실제 클릭, 상담 입력→최종 확인 전환/뒤로/ESC/포커스, 연속 클릭/실제 저장 실패 UI, 신규 번호의 브라우저 생성·새로고침·취소, 실제 상세 링크 클릭, 모바일 360/390/768px 및 터치. 해당 기능의 자동화/코드 확인과 실제 UI 검증을 구분한다.
- 실제 브라우저에서 생성·변경 테스트를 추가하려면 기존 기록과 분리된 출처를 먼저 확인해야 한다. 기존 사용자 기록으로 강제 검증하거나 저장소를 초기화하지 않았다.

### N-5. 인수인계·남은 사항

`client/INTEGRATION.md`에 내부 기본키/표시번호 분리, 서버 발급 책임, UNIQUE 제약, 동시성/트랜잭션·멱등성, 발급 후 불변·취소 후 보존, F/C/S 정책, 회원별 조회와 번호 상세·검색의 소유권 검증, 과거 Mock 이관/충돌 해결 및 운영 예시 노출 차단 요구사항을 추가했다. 실제 DB 스키마·API 주소는 확정하지 않았다.

후속 권장 검수: 격리 브라우저에서 세 모달의 최종 배치·키보드/모바일 조작과 상담 단계 전환 → 신규 C/F/S 발급 후 새로고침·변경·취소 → 다른 회원의 상세 접근 차단 → 다중 탭 저장 충돌 확인. 실제 운영 번호의 전역 유일성 및 DB 트랜잭션은 서버 연동 후 검증해야 한다.

**판단:** 요청한 프론트엔드 구현 및 자동화 회귀 통과. 실제 브라우저에서는 마이페이지 표시와 시설 확인창 일부를 관찰했으며, 나머지 UI·모바일을 전체 통과로 보고하지 않는다.

## O. 세션 복원 및 프로그램·시설 운영 관리 보완 (2026-11-16)

### O-1. 원인 조사

- **Mock 세션에는 몇 분 단위 TTL/자동 로그아웃 타이머가 없다.** 기존 createSessionStore는 메모리 singleton만 사용하고 새 인스턴스의 getSession은 API 미연결이므로, 전체 새로고침·모듈 재생성 후 사용자 정보가 복원되지 않았다. 보호 화면은 미인증 상태에서 로그인으로 이동한다. useProgramData의 30초 타이머는 목록 시각 갱신이며 로그아웃 호출이 아니다. 몇 분 경과 현상 자체를 시간 측정으로 재현한 것은 아니므로 모든 자동 이동이 이 원인이라고 단정하지 않는다.
- 기존 운영자 프로그램 수정 UI와 저장 함수는 이미 존재했다. 동일 사용자의 수정 불가 현상 전체를 재현하지는 않았다. 다만 이미지 없는 과거 항목이 이미지 필수 검증으로 보존 편집에 실패하는 경로를 확인해 수정했다. 모집 시작일 수정은 API/도메인 회귀 검사로 검증했다.
- 관리자 프로그램 영역은 'API 준비 중' 화면이고 시설 관리 메뉴/라우트가 없었다. 관리 서비스의 소유권 검사도 관리자 접근을 지원하지 않았다. 이를 실제 Mock 관리 화면과 권한 분기로 연결했다.
- 시설 이미지 저장·교체·IndexedDB 서비스는 이미 있어 재사용했다. 이미지가 없는 기존 fixture에는 임의 이미지를 배정하지 않고 대체 UI를 유지한다. 기존 항목의 이미지 미등록을 저장 코드 오류로 단정하지 않는다.

### O-2. 수정 내용

1. **DEV 세션:** sessionStorage에 선택 역할만 저장하고 가상 계정 로더로 복원한다. 같은 탭/출처의 새로고침·HMR 후 복원하고 로그아웃은 표시를 제거한다. HMR이 hook의 mount effect를 다시 실행하지 않는 경우를 위해 새 singleton도 저장 역할이 있으면 복원을 시작한다. 비밀번호·실제 토큰·임의 사용자 객체는 저장하지 않는다. production의 서버 세션·만료·로그아웃 경계는 유지한다. 포트 5173/5191은 별도 출처다.
2. **프로그램 관리:** 기존 운영자 화면/등록·수정 폼을 재사용한다. 검색·센터 필터·상세 링크·신청자/상담 관리·모집 상태 ACTIVE/PAUSED/INACTIVE를 제공한다. 모집 시작일은 즉시 수정 가능하다. 정원 하한과 신청 방식 변경 제한은 유지하고, 신청자가 있는 일정/시간/정원/수강료 변경은 전후 비교 확인을 제공한다. 공개 서비스 manageProgram은 확인 없이는 위험 변경을 저장하지 않는다. 기존 순수 도메인의 내부 호출 호환성은 유지한다.
3. **관리자:** /admin/programs와 /admin/facilities를 연결해 전체 관리 대상 센터의 프로그램/시설 조회·등록·수정·비활성화를 제공한다. 운영 중지 센터의 기존 자원도 관리자만 관리 가능하고, 신규 등록은 승인 센터로 제한한다. 센터 ownerId/binding을 변경하지 않으며 프로그램에 수정 주체/역할/시각·변경 이력을 남긴다.
4. **시설 폼:** 기존 폼에 위치·최대 인원·운영 상태 및 시설 종류 예시를 추가한다. 새 등록 폼은 위치/최대 인원도 필수이며 기존 Mock 항목의 누락/null 값은 보존 편집·복원할 수 있다. 프로그램과 시설의 기존 이미지 미등록 항목은 파일을 다시 선택하지 않아도 keep 편집을 허용한다. 신규 이미지/파일 검증은 유지한다.
5. **비활성화:** 관리 UI는 신규 deactivateProgram/deactivateFacility로 연결한다. 자원·imageId·기존 신청/예약/예약번호는 유지하고 다시 편집해 재개할 수 있다. 기존 명시적 삭제 API는 이전 호출 호환성을 위해 별도로 유지했으며 새 비활성화 버튼에서는 호출하지 않는다.
6. **이미지·일정:** 동일 IndexedDB 서비스·imageId·Object URL 복원을 사용하고 시설 목록/상세/관리 미리보기를 16:9 cover/center로 표시한다. PAUSED는 신규 예약/가능 시간 조회를 막고 INACTIVE는 공개·일정에서 제외한다. 기존 예약을 운영 시간/요일/단위 밖으로 밀어내는 수정은 저장을 거부한다. 화면들은 같은 상태를 구독해 저장 후 갱신된다.
7. **할인:** 실제 쿠폰 생성/차감/결제를 추가하지 않았다. 인수인계 문서에 적용 대상/정률·정액/유효 기간/최소·최대 금액/회원별 발급·사용/중복 제한/거래·환불 정책을 제안했다.

### O-3. 변경 파일

| 구분 | 파일 |
|---|---|
| 세션 | client/src/Services/sessionStoreCore.js, sessionStore.js, sessionApi.js; 신규 mockSessionPersistence.js |
| 프로그램 상태·권한·기록 | client/src/Services/programStoreCore.js, programApi.js; client/src/Utils/programs.js; 신규 Utils/programChanges.js |
| 시설 상태·권한 | client/src/Services/facilityStoreCore.js, facilityApi.js; client/src/Utils/facilities.js |
| 편집 폼·훅 | client/src/Components/ProgramEditor/ProgramEditor.jsx, FacilityEditor/FacilityEditor.jsx; client/src/Hooks/useProgramEditor.js, useFacilityEditor.js |
| 관리 화면 | client/src/Pages/OperatorPage/OperatorPage.jsx, OperatorPage.css; client/src/Pages/AdminPage/AdminPage.jsx; client/src/Components/OperatorFacilities/OperatorFacilities.jsx |
| 공개 시설 표시 | client/src/Pages/FacilityPage/FacilityPage.jsx, FacilityPage.css |
| 라우팅/개발 안내 | client/src/Services/routeUtils.js, loginNavigation.js; client/src/Components/MockLoginControl.jsx |
| 테스트 | 신규 client/tests/operationsManagement.test.js, operationsRendering.test.js |
| 문서 | client/MEMBER_PAGE_SETUP.md, client/INTEGRATION.md, PLAYON_QA_REPORT.md |

기존 사용자 저장소를 초기화하거나 기존 이미지를 일괄 삭제/재등록하지 않았다. 이미지 교체 검증은 격리 테스트 이미지로 수행했다. 기존 승인·상담·예약·예약번호·지도·공지 데이터 구조는 보존하고 추가 상태/정보 필드만 확장했다.

### O-4. 자동화 검증

최종 검사는 client 디렉터리에서 실행한다. Node 테스트는 프로세스 내 가상 Map/회원/파일을 사용한다. 기존 137개 조건은 유지하고 신규 관리 검증을 추가했다.

| 시나리오 | 결과와 근거 |
|---|---|
| Mock 복원/refresh/로그아웃 | PASS: 새 인스턴스의 canonical USER/ADMIN/CENTER_OPERATOR 복원, 명시 로그아웃 후 미인증, production 저장 역할 무시 |
| 모집 시작일 수정 | PASS: 기존 imageId 유지, 신청 내역 삭제 없음 |
| 신청자 있는 프로그램 위험 변경 | PASS: 서비스 경계에서 미확인 변경 거부, 확인 후 저장, 정원 하한 유지 |
| 관리자 수정/타 센터 제한 | PASS: 관리자 전체 승인 센터 수정, actor/role 기록, ownerId 불변, 타 운영자 수정 거부 |
| 관리자/운영자 시설 | PASS: 같은 API·폼, 위치/최대 인원·상태, 타 센터 수정 거부 |
| 이미지 등록·교체 | PASS: 신규 imageId·Blob, 목록/상세 동일 URL, 비활성화 후 Blob 보존 (SSR/서비스) |
| 예약 충돌·보존·일정 | PASS: 운영 시간 축소 거부, 시설 수정 후 일정 제목 갱신, 중단 시 신규 예약 차단, 복원 후 예약 ID/번호 유지 |
| 기존 회귀 | PASS: 이미지 영속 어댑터/복원·세션·수강·상담·시설·번호·센터 일정·공지·역할 등의 기존 검사 유지 |

중간 검사에서 새 최대 인원 필드의 null 복원 호환 및 시설 슬롯 조회 경계 누락을 발견해 수정했다. 기존 명시적 삭제 테스트와 새 비활성화 흐름을 분리했으며 기존 테스트의 조건을 완화하지 않았다. 프로젝트 루트의 SSR 경로 오류는 client 작업 디렉터리에서 재실행해 구분했다.

실행 로그: `%TEMP%/playon-operations-tests.log`, `playon-operations-lint.log`, `playon-operations-build.log`. 전체 결과 수와 종료 코드는 이 절 하단의 최종 검사 결과를 따른다.

### O-5. 실제 Brave 검수 및 한계

기존 Brave 창에서 주소창/문서 URL `http://localhost:5173/#/admin/facilities`를 확인했다. 실제 화면에 관리자 시설 관리 메뉴와 시설 등록 폼, 소속 센터/운영 상태/유형/위치/최대 인원/요금/시간/예약 단위/요일이 표시되는 것을 관찰했다. 새 탭·프로필을 만들지 않았으며, 에이전트는 입력 중인 폼을 새로고침하거나 로그인·저장·비활성화·예약 버튼을 조작하지 않았다.

**NOT TESTED:** 몇 분 이상 유휴 후 세션 유지/탭 전환/HMR의 실제 브라우저 연속 시나리오, 브라우저 프로그램 편집·확인창·모집 시작일 수정·이미지 파일 선택 및 새로고침, 운영자/관리자 역할 교대 CRUD, 모바일 360/390/768px. 자동화/SSR 결과를 실제 UI 통과로 간주하지 않는다. 과거 이미지 원본이 없는 항목은 여전히 대체 UI이며 자동 복구하거나 임의 교체하지 않는다.

### O-6. 인수인계와 남은 사항

INTEGRATION.md에 DEV 세션과 운영 인증 분리, 토큰 만료/갱신/로그아웃·역할 API 권한, 프로그램 CRUD·기간·신청자 변경 제한·모집/비활성화·감사 이력, 시설 CRUD/업로드·소유권·운영 시간·예약 가능 시간·충돌/동시성 검증을 추가했다. 쿠폰 정의/적용 대상/회원 발급·사용 이력/결제 금액/중복 제한/취소·환불 복원 정책은 백엔드·DB 검토 제안이며 실제 스키마/API/결제 연동을 확정하지 않았다.

후속 검수는 격리 출처에서 계정 선택→새로고침/HMR/유휴→로그아웃, 신청자 있는 프로그램 편집 확인, 관리자·운영자 시설 이미지 등록/교체/재시작 복원, 예약 충돌·비활성화/재개와 모바일 화면을 직접 조작해야 한다. 실제 인증·동시 신청/예약·운영 결제는 서버·DB 연결 후 별도 검증해야 한다.

### O-7. 최종 검사 결과

| 명령 | 결과 |
|---|---|
| node --test | PASS **141/141**, 실패/취소/건너뜀 0 (기존 137 + 신규 4) |
| npm.cmd run lint | PASS, exit 0 |
| npm.cmd run build | PASS, exit 0 |

**이번 판단:** Mock 세션 재생성 시 복원 경로와 관리자/운영자 관리 기능을 보완했고 자동화 회귀는 통과했다. 실제 브라우저 장시간 세션·편집·모바일 시나리오는 미검증이며, 전체 운영 인증·결제·DB 준비가 완료됐다고 보고하지 않는다.

## P. 운영 UI·상담 권한·예약 사유·일정 성능·산본 이미지 통합 개선 (2026-11-16)

### P-1. 시설 상태·번호·UI·권한

- 시설 목록의 비활성화/활성화 버튼을 상태에 따라 전환하고 같은 확인창을 제공한다. 기존 예약 자동 취소 없음과 비활성화 중 변경 제한을 안내한다. 상태 저장 후 목록이 구독 갱신되며 새로고침 후에도 유지한다. 과거 deleted 플래그의 소프트 비공개 항목도 명시적 활성화에서만 되돌릴 수 있다. 이미 사라진 원본 이미지를 임의 복구하지 않는다.
- 센터 승인 상태와 시설 상태를 함께 검사하는 기존 공개/신규 예약 경계를 유지했다. 재활성화만으로 미승인·운영 중지 센터의 시설을 공개하지 않는다. 기존 예약/내부 ID/표시번호/이미지 참조를 초기화하지 않는다.
- 운영자/관리자의 예약·차단 표도 회원 화면과 같은 ReservationNumber 컴포넌트를 사용한다. 관리 표에서는 회원 전용 상세로 잘못 연결되지 않도록 번호를 표시 전용으로 렌더링한다. 신규 번호 발급 체계는 변경하지 않고, 이전 기록·fixture는 각각 '이전 예약'·'예시 데이터'로 구분한다.
- 센터 카드 두 버튼을 flex-wrap/gap 10px 그룹에 넣었다. 프로그램 검색 도구 모음은 하단 수직 정렬, 버튼/입력/선택 높이 42px로 맞췄으며 기존 버튼 스타일과 동작을 유지했다.
- 관리자에게 상담 메뉴를 표시하지 않으며 consultationStoreCore에서도 ADMIN의 상담 조회/상태·메모 변경을 거부한다. 소유 센터 운영자(승인 센터를 소유한 기존 USER 포함)와 본인 회원 기능은 유지한다. 새 담당자 역할은 만들지 않았다. 프론트엔드 Mock 저장소는 보안 경계가 아니며 실제 서버 권한 검증이 필요하다.

### P-2. 이용 안내

신규 GuidePage를 기존 /guide 경로에서 연결했다. 플랫폼 소개, 회원가입/로그인, 지역·종목·주변 센터 검색, 수강·상담·시설대관 단계, 센터 일정, 마이페이지/예약번호, 변경/취소, 상태 의미, FAQ를 카드·기존 아이콘·native details/summary로 구성했다. 비로그인 접근을 차단하지 않는다. 실제 결제·환불·수수료·취소 기한을 제공한다고 안내하지 않는다.

실제 Brave 관찰에서 로그인 CSS의 전역 header 규칙이 새 페이지 소개 영역을 절대 위치로 만드는 겹침을 발견했다. 로그인 스타일을 수정하지 않고 새 소개 컨테이너를 div로 바꿔 겹침을 제거했으며 수정 후 실제 화면에서 확인했다.

### P-3. 시설 예약 불가 슬롯 조사

기존 Brave localhost:5173에서 localStorage의 시설/예약/차단 메타데이터를 읽기 전용 조회했다. 회원명/연락처/토큰/이미지 바이트는 조회 결과에 포함하지 않았다.

| 대상 | 확인한 저장 상태 |
|---|---|
| 실내 운동 공간 A | 시설 mock-facility-anyang-a / 센터 mock-anyang, 09:00~21:00, 60분 단위 |
| 해당 시설 예시 예약 | 2026-11-21 10:00~11:00, 확정 예시 |
| 해당 시설 신규 Mock 예약 | 2026-11-16 20:00~21:00, 확정 |
| 산본 예시 예약 | 별도 시설 mock-facility-sanbon-gym, 2026-11-22 14:00~16:00, 대기 예시 |
| 두 시설의 운영자 차단 | 조회 당시 빈 목록 |

따라서 예약 건수와 불가 슬롯 수가 다르다는 것만으로 오류가 아니다. 현재 시각 이전에 시작하는 슬롯은 지난 시간이고, 11월 21일 예시는 11월 16일 점유 대상이 아니다. 코드와 격리 테스트에서 facilityId/date/확정·대기 상태/[시작,종료) 충돌을 확인했으며 다른 시설·날짜 혼합이나 취소 예약 점유 오류는 발견하지 못했다. 기존 예시의 날짜·시간 정책을 임의로 제거하지 않았다.

계산 자체를 느슨하게 바꾸지 않고 동일 bookingErrors를 슬롯 조회와 확정에서 사용한다. 신규 reasonCode/label로 '지난 시간', '예약 완료', '운영자 차단', '운영 시간 외', '센터 운영 중단', '예약 가능'을 구분해 시설 상세와 센터 일정에 표시했다. 10~12시 연속 점유, 12시 경계 개방, 다른 날짜/시설 제외, 취소 후 재개방, 운영자 차단, 지난 시간과 예약 충돌 구분을 자동화 검증했다.

### P-4. 센터 일정 지연 측정과 수정

병목은 월간 42일마다 getSchedule→getFacilities(date)가 슬롯을 계산한 뒤 다시 getFacilitySlots로 계산하는 중복, useSchedule의 렌더 계산과 useQuery의 Mock 조회 중복, 매 슬롯에서 Intl.DateTimeFormat 인스턴스를 반복 생성하는 비용이었다. 부모/훅도 불필요한 useProgramData 전체 파생값을 조회했다.

수정: 날짜 formatter 재사용, 일정에서 시설 슬롯의 이중 계산 제거, DEV의 불필요한 useQuery 조회 비활성화, 필요한 프로그램/센터 snapshot만 구독, 공개 월/일 결과의 제한된 캐시. 프로그램/시설/예약/차단·센터 revision 또는 30초 구간이 바뀌면 캐시를 무효화한다. 날짜 선택/재진입은 계산된 월/일을 재사용한다. production의 API 조회 경계는 유지한다. 새 예약 확정에는 캐시를 사용하지 않는다.

같은 Node/Vite SSR 프로세스 구성과 기본 Mock 데이터의 2026-11 안양 월간 조회를 5회씩 측정했다. **실제 Brave 클릭-페인트 지연 측정이 아니다.**

| 구분 | 1회 | 2회 | 3회 | 4회 | 5회 | 결과 동등성 |
|---|---:|---:|---:|---:|---:|---|
| 수정 전 계산 ms | 210.00 | 182.66 | 172.59 | 171.25 | 169.77 | 42칸, 가용 슬롯 합 319 |
| 수정 후 계산/캐시 ms | 9.061 | 0.016 | 0.004 | 0.002 | 0.002 | 42칸, 가용 슬롯 합 319 |

캐시가 이벤트/일정을 생략하지 않는지, 월 간 겹친 날짜 재사용, 데이터·센터·시간 변경의 무효화를 별도 검사했다. 실제 사용자 데이터 규모와 기기에서의 클릭-페인트 성능·StrictMode 중복 렌더·모바일 전환 시간은 추가 측정이 필요하다.

### P-5. 산본 다목적 체육관 이미지 오류

실제 저장본은 센터 mock-sanbon / 시설 mock-facility-sanbon-gym에 연결되어 있고 imageId/imageName이 null이었다. 시설 ID와 centerBinding은 일치했고 운영 시간은 09:00~21:00, 단위는 60분이다. 코드의 가상 센터 상태는 '임시 휴관'이며 미래 대기 예약이 남아 있다.

기존 saveFacility는 **이미지/설명만 바꿔도** 모든 미래 예약에 bookingErrors를 재적용했다. 이때 센터 임시 휴관 정책이 availability 오류를 반환해 시설 메타데이터 저장이 거부되고, saveResourceImage는 실패한 새 Blob을 정리했다. 이것이 해당 조합의 이미지 미저장 원인으로 격리 재현됐다. IndexedDB 전체·UUID 생성·공통 업로드 서비스를 교체하지 않았다.

운영 시간/요일/단위가 변경된 경우에만 기존 예약의 일정 충돌 검사를 수행하도록 좁혔다. 이미지 편집은 가능해지지만 센터 휴관 중 신규 예약 제한은 유지한다. 실제 사용자 시설에 사진을 임의 등록하지 않았다. 격리 Map+가상 IndexedDB에서 산본 시설과 미래 대기 예약을 구성해 동일 이미지 선택→저장→imageId 연결→목록/상세 같은 URL→새 서비스 인스턴스 복원·Blob 바이트 일치·예약 ID/번호 보존을 통과했다. 사용자의 실제 원본 파일을 브라우저에서 업로드하는 검수는 NOT TESTED다.

### P-6. 생성·수정 파일

| 구분 | 파일 |
|---|---|
| 시설 UI·상태·번호 | client/src/Components/OperatorFacilities/OperatorFacilities.jsx, OperatorFacilities.css; client/src/Components/ReservationNumber.jsx; client/src/Services/facilityApi.js, facilityStoreCore.js |
| 슬롯 사유 | client/src/Utils/facilities.js; client/src/Pages/FacilityPage/FacilityPage.jsx; client/src/Pages/SchedulePage/SchedulePage.jsx |
| 상담 권한·버튼 | client/src/Services/consultationStoreCore.js; client/src/Pages/OperatorPage/OperatorPage.jsx, OperatorPage.css |
| 일정 성능 | client/src/Services/programStoreCore.js, scheduleApi.js; 신규 Services/scheduleCache.js; client/src/Hooks/useSchedule.js, useQuery.js; client/src/Utils/programs.js |
| 이용 안내 | 신규 client/src/Pages/GuidePage/GuidePage.jsx, GuidePage.css; client/src/Pages/ServicePage/ServicePage.jsx |
| 회귀 검사 | 신규 client/tests/integratedOperations.test.js, integratedRendering.test.js, sanbonImage.test.js |
| 문서 | client/INTEGRATION.md, PLAYON_QA_REPORT.md |

App.jsx·기존 로그인/회원가입 스타일·지도·프로그램/시설 원본 이미지 저장소는 재작성하지 않았다. 기존 데이터/이미지 일괄 삭제·재등록·저장소 초기화를 하지 않았다. 테스트는 가상 데이터만 생성했다.

### P-7. 검수 결과

| 항목 | 결과 |
|---|---|
| 기존 141개 + 신규 7개 자동화 | PASS **148/148**, 실패/취소/건너뜀 0 |
| npm.cmd run lint | PASS, exit 0 |
| npm.cmd run build | PASS, exit 0 |
| 활성/비활성·새로고침·예전 soft-hidden 복원 | PASS (격리 도메인/저장소) |
| 회원/관리자 표시번호·fixture 구분 | 기존 번호 회귀 유지, 동일 표시 컴포넌트 사용 (정적/SSR); 실제 새 번호 생성 검수 미실시 |
| 관리자 상담 메뉴·서비스 거부 | PASS (SSR/도메인) |
| 산본 이미지·예약 보존·Blob 복원 | PASS (격리 서비스/SSR/가상 IndexedDB) |
| 슬롯 경계/기간·취소·차단·사유 | PASS (격리 도메인) |
| 일정 결과·캐시 무효화 | PASS (격리 계산) |
| Brave 관리자 시설 목록 | 실제 활성화/비활성화 버튼과 보존된 기존 이미지/대체 UI 표시 관찰; 상태 변경 버튼은 누르지 않음 |
| Brave 이용 안내 | 수정 후 소개/안내 카드/상태표 표시 확인; FAQ 펼침·Space 키 접힘 확인 |
| Brave 센터 일정 첫 진입 | 프로그램과 시설 시간대 표시, '지난 시간'/'예약 완료' 구분 실제 확인 |
| Brave 월/센터/날짜 이동·재진입 측정 | NOT TESTED: 서비스 캐시 결과 검증과 실제 UI 조작을 구분 |
| 360/390/768px·실제 파일 업로드·상태 변경 | NOT TESTED |

기존 Brave 탭의 localhost:5173 URL을 먼저 확인했고 새 탭/프로필을 만들지 않았다. 시설·예약·차단의 제한된 메타데이터를 DevTools에서 읽고, 이용 안내/센터 일정 이동과 FAQ만 조작했다. 신청·예약·취소·시설 상태 변경·이미지 업로드·로그아웃을 실행하지 않았으며 보안 설정을 바꾸지 않았다. UI 자동화의 stale 요소/클릭 위치 문제는 주소창 키보드 이동과 새 관찰로 복구했다. 다른 설정을 우회하지 않았다.

로그: `%TEMP%/playon-integrated-tests.log`, `playon-integrated-lint.log`, `playon-integrated-build.log`. 마지막 소스 변경 후 최종 검사를 다시 실행하며 최종 명령 결과를 기준으로 한다.

### P-8. 인수인계·후속 확인

INTEGRATION.md에 센터 승인과 시설 공개의 결합, 비활성 신규 예약 차단/기존 예약 보존, 이미지 ID/업로드 경계, 공통 표시번호·UNIQUE·발급 트랜잭션, 시설/날짜·시간 충돌·차단·취소·동시 예약 서버 검증, 운영자 상담 소유권과 추후 담당자 위임, 기간 기반 공개 일정 API와 캐시 무효화 요구를 추가했다. 실제 DB/API 스키마를 확정하지 않았다.

남은 검수는 격리 브라우저에서 산본 원본 이미지 선택·저장·새로고침과 교체, 관리자/운영자 상태 왕복 전환 및 실제 번호 비교, 프로그램 도구 모음/센터 카드 모바일 배치, 월/날짜/센터 변경·재진입 클릭-페인트 측정이다. 휴관 센터의 이미지 편집 허용과 실제 예약 허용을 혼동하지 않아야 한다. 예약 불가가 많다는 이유로 지난 시간·센터 정책·차단을 제거하지 않는다.



## Q. 통합 관리자 승인 체계 및 시설 이미지 재검수 (2026-11-16)

### Q-1. 범위와 데이터 보호

최신 요청은 관리자/운영자 역할 분리와 승인 절차이며 추가 요청으로 산본 다목적 체육관 이미지 등록·수정을 확인했다. 기존 기록은 삭제하지 않았다. 사용자 localStorage/IndexedDB 초기화, 기존 예약 변경, 실제 사용자 시설 이미지 업로드/교체는 수행하지 않았다. 테스트는 Node 프로세스 내 별도 Map·가상 IndexedDB·Vite SSR 인스턴스를 사용했다. 산본 소유 관계 주입은 테스트 전용 Vite transform에만 있으며 제품 코드/실제 저장소에 적용하지 않았다.

### Q-2. 구현 결과

- 관리자 상위 메뉴를 대시보드, 승인 관리, 스포츠센터 관리, 회원 관리, 공지사항 관리, 콘텐츠 관리 6개로 통합했다. 콘텐츠 감독에는 프로그램/시설 두 탭만 두고 직접 등록·편집·신청자·상담·예약 차단 도구를 제거했다. 기존 관리자 프로그램/시설 URL은 감독 화면으로 연결한다.
- 운영자 등록·편집·신청자·상담·시설 예약/차단 기능을 재사용하고 승인 요청 현황, 센터 삭제 신청을 추가했다. 서비스 어댑터에서도 관리자 직접 편집을 거부한다.
- 새 프로그램/시설은 비공개로 저장한다. 공개 변경 요청은 현재 상태를 유지하며 승인 후 공개 정책과 처리 이력을 한 번에 커밋한다. 동일 대상 대기/보류 중복 요청, 완료 요청 재처리, 소유자/대상/센터 binding 변경, 강제 제한 충돌을 거부한다.
- 공개 상태와 모집/예약 중단·기간·정원 상태, 승인 상태, 관리자 강제 제한을 분리했다. 강제 제한/센터 중지/회원 제한에는 사유와 이력을 기록한다. 센터 재개로 개별 콘텐츠 제한이 해제되지 않는다.
- 센터 삭제 승인은 소프트 삭제 오버레이만 적용한다. 기존 프로그램·시설·이미지·신청·예약·상담은 유지하며 미래 예약 및 진행 상담 경고와 보류 기능을 제공한다.
- 회원 관리 이메일을 마스킹하고 제한·해제 이력을 표시한다. Mock 로그인/현재 세션/서비스 쓰기에서 제한을 검사하며 다른 탭 변경 이후 오래된 쓰기는 거부한다. 실제 서버 인증·원격 세션 차단을 구현한 것은 아니다.
- 공지 유형 일반/중요/서비스 점검/이벤트·할인 혜택을 추가했다. 기존 미분류 공지는 일반으로 읽는다. 쿠폰·결제 기능은 추가하지 않았다.

### Q-3. 시설 이미지 원인과 처리

이전 P-5에서 확인한 이미지 단독 편집 차단 원인은 운영 시간 미변경에도 기존 미래 예약과 센터 휴관 조건을 재검사한 것이었다. 현재 코드는 시간/요일/예약 단위가 변경된 경우에만 충돌을 검사한다. 이번 테스트에서 그 수정을 다시 검증했다.

추가로 확인된 권한 연결 문제: MockCenterOperators에는 mock-anyang → dev-operator-001만 있으며 mock-sanbon 소유 운영자는 미지정이다. 관리자 직접 이미지 편집을 제거하면서 소유 운영자도 지정하지 않으면 산본 시설의 정상 편집 경로가 없다. 제품 데이터의 소유자를 임의 변경하지 않았다. 지정된 소유 운영자가 있는 경우의 이미지 기능은 격리 fixture로 검증했으나, 실제 산본 운영자 연결은 확인이 필요하다.

- FacilityEditor/useUploadImage에서 파일 선택·미리보기를 만들고 facilityApi.saveFacility가 사전 소유권 및 파일 검증 후 공통 saveResourceImage를 호출한다.
- IndexedDB Blob 저장 후 반환된 imageId를 기존 시설 ID에 연결한다. 실패 시 시설 메타데이터·기존 Blob·예약 ID/표시번호를 유지한다. 교체 후 이전 Blob은 데이터 보호를 위해 보존하며, 더 이상 표시하지 않는 Object URL만 해제한다.
- 새 서비스 인스턴스는 imageId로 Blob을 조회해 새 URL을 연결한다. 같은 시설 상태를 운영 관리/시설 목록/상세에서 읽는다. 프로그램 ID/이미지 연결과 분리하며 임의 사진은 배정하지 않는다.
- 기존 이미지 없는 산본 fixture에 이미지 저장 → 공개 목록/상세 동일 URL → 이미지 교체 → 잘못된 파일 거부 → 새 인스턴스의 Blob/URL 복원 → 기존 예약 ID/번호 유지를 통과했다. 안양 시설도 이미지 없는 상태의 저장·교체·기존 Blob/예약 보존을 검증했다.
- 오류 안내는 기존 useApiAction/폼 메시지와 Toast 및 imageStorage 경고를 재사용한다. JPG/PNG/WebP, 확장자/MIME, 빈 파일/최대 5MB 검증을 유지한다.

### Q-4. 실행 검증

| 항목 | 결과 | 근거/범위 |
|---|---|---|
| 전체 자동화 테스트 | PASS | client에서 node --test: 154 tests, 154 pass, 0 fail |
| ESLint | PASS | client에서 npm.cmd run lint, 오류/경고 없음 |
| 프로덕션 빌드 | PASS | client에서 npm.cmd run build |
| 승인·반려·보류/중복/권한 | PASS, 격리 자동화 | governance.test.js / governanceFlow.test.js |
| 승인 실패·오래된 저장 충돌 | PASS, 격리 자동화 | 상태/번호 부분 변경 없음 |
| 강제 제한·센터 재개 | PASS, 격리 자동화 | 운영자 우회 금지, 개별 제한 보존 |
| 센터 삭제·기존 이미지/데이터 보존 | PASS, 격리 자동화 | 소프트 정책·재로딩·감사 이력 |
| 관리자 직접 이미지/콘텐츠 편집 거부 | PASS, 격리 서비스/SSR | 관리자 감독 화면에 등록/편집 도구 없음 |
| 산본 이미지 없는 시설 저장·교체·복원 | PASS, 격리 서비스/SSR/가상 IndexedDB | 테스트 전용으로 검증된 소유 운영자를 주입함 |
| 다른 시설 이미지 교체/프로그램 이미지 회귀 | PASS, 격리 자동화 | 안양 시설 및 프로그램 이미지 전체 회귀 |
| 기존 실제 산본 운영자 편집 | PARTIAL | 실제 소유 관계 미지정, 임의 소유자 변경 없음 |
| 실제 Brave 관리자 화면 | PASS, 제한된 실측 | 기존 창/탭 URL http://localhost:5173/#/admin/facilities 확인, 관리자 상위 메뉴 6개/콘텐츠 감독/산본 상세 펼치기 확인 |
| 실제 Brave 산본 이미지 상태 | 확인 사실만 기록 | 상세에 이미지 준비 중 표시를 관찰함. 이 관찰만으로 실제 저장 Blob 유무/등록 실패를 단정하지 않음 |
| 실제 브라우저 이미지 업로드·교체·새로고침 | NOT TESTED | 기존 사용자 저장소를 변경하지 않음. 가상 IndexedDB/SSR 복원 검증과 구분 |
| 모바일 전체 흐름 및 실제 승인/반려 조작 | NOT TESTED | 실제 브라우저 데이터 변경 및 새 프로필 생성 없이 진행함. 관찰 화면 약 949px, 모바일 검수 아님 |

이전 즉시 공개/삭제 및 관리자 CRUD를 전제로 한 회귀 테스트 fixture는 새 정책에 맞춰 명시적 공개/승인 단계를 거치도록 변경했다. 기존 이미지·예약·신청·번호·소유권 검증 단언은 유지하고, 정책상 폐지된 실제 삭제 단언은 삭제 거부와 이미지 보존 단언으로 대체했다. 프로그램 이미지 교체 시 이전 Blob 삭제 단언도 최신 데이터 보존 원칙에 따라 보존 단언으로 바꾸었다.

중간 실행에서 병렬 Vite SSR 인스턴스의 공유 의존성 캐시에 EPERM rename 경고가 있었다. 산본 테스트는 별도 테스트 캐시 디렉터리와 의존성 자동 탐색 비활성화를 사용하도록 격리했다. 최종 재실행은 전체 테스트 통과다. 의존성 설치나 사용자 저장소 초기화는 없었다.

### Q-5. 생성·수정 파일

신규:
- client/src/Services/governanceStoreCore.js, governanceState.js, governanceApi.js
- client/src/Components/Governance/ApprovalRequestButton.jsx, ApprovalRequests.jsx, ContentSupervision.jsx
- client/src/Utils/noticeCategories.js
- client/tests/governance.test.js, governanceFlow.test.js, helpers/publication.js

수정:
- client/src/Pages/AdminPage/AdminPage.jsx
- client/src/Pages/OperatorPage/OperatorPage.jsx
- client/src/Pages/NoticePage/NoticeWritePage.jsx
- client/src/Components/OperatorFacilities/OperatorFacilities.jsx
- client/src/Components/ProgramEditor/ProgramEditor.jsx, FacilityEditor/FacilityEditor.jsx, AdminConfirm.jsx
- client/src/Hooks/useProgramData.js, useProgramEditor.js, useFacilityEditor.js, useNoticeEditor.js
- client/src/Services/programState.js, programStoreCore.js, programApi.js, facilityStoreCore.js, facilityApi.js, resourceImages.js
- client/src/Services/centerApplicationStoreCore.js, centerApplicationApi.js, sessionStoreCore.js, sessionStore.js, adminApi.js, noticeStoreCore.js, routeUtils.js, loginNavigation.js
- client/src/Data/MockAccounts.js
- client/src/Utils/roles.js, adminData.js, centerApplications.js
- client/tests/adminServiceFlow.test.js, consultationRendering.test.js, facilityFlow.test.js, integratedRendering.test.js, operationsRendering.test.js, programFlow.test.js, programImages.test.js, qaFirstRendering.test.js, reservationPresentation.test.js, sanbonImage.test.js
- client/INTEGRATION.md 및 이 보고서

### Q-6. 인수인계 및 남은 검수

client/INTEGRATION.md 최신 절에 역할/소유권, 승인 생성·조회·승인·반려·보류, 요청 중복 제약/DB 트랜잭션, 소프트 삭제, 강제 제한·감사 로그, 공개 목록/캐시 갱신, 회원 최소 정보/제한·서버 세션 폐기, 시설 이미지 업로드/참조/보존 정책을 기록했다. 앞선 관리자 직접 편집 설명보다 최신 절을 우선한다.

다음 단계는 산본 센터의 실제 Mock 운영자 연결 확인 후 격리 브라우저에서 원본 이미지 선택·저장·목록/상세·새로고침을 직접 검수하는 것이다. 관리자 감독만 남기고 소유권을 우회하는 임시 이미지 편집 기능은 만들지 않았다. 실제 서버·DB 연동 시에는 프론트엔드 Mock 상태나 사용자 전달 role/ownerId를 신뢰하지 말고 서버가 소유권·파일 내용·권한·대상 버전·예약 충돌을 검증해야 한다.


## R. 관리자 프로그램/시설 역할 분리 및 정렬 개선 (2026-11-16)

### R-1. 최신 운영 정책 및 수정 원인

이번 요청은 Q절의 '관리자는 시설도 감독만 한다'는 정책을 변경한다. 프로그램 감독은 유지하고 시설은 홈페이지 관리자가 직접 운영한다. facilityApi의 관리자 저장 거부와 시설 예약/차단 조회 거부, 관리자 콘텐츠 화면의 감독 전용 분기가 시설 수정/이미지 등록을 막고 있었다. 이를 시설에 한해 복구했다. 관리자 프로그램 직접 등록/편집 제한은 유지했다.

- 프로그램 관리: 제목 '프로그램 콘텐츠 감독', 기존 검색/센터 필터/공개 상태/강제 비활성화/제한 해제/상세·조치 이력 유지.
- 시설 관리: 제목 '시설 운영 관리', 기존 OperatorFacilities/FacilityEditor 재사용. 전체 시설 목록/검색/센터 필터/등록/수정/이미지 교체/예약 현황/차단 시간 관리 제공.
- 관리자 시설 상태 버튼은 공개 시 비활성화, 비공개 시 활성화다. 확인창 이후 관리자 서비스에서 공개 정책과 이력을 즉시 저장하며 자기 승인 요청을 만들지 않는다. 일반 운영 상태 변경은 강제 제한과 구분한다.
- 운영자의 본인 센터 시설 접근 제한 및 기존 승인 요청 흐름은 유지한다. 산본 소유자를 임의 지정하지 않았으며 관리자 직접 이미지 편집이 가능하므로 Q절의 '산본 관리자 편집 불가' 문제는 최신 경로에서 해소됐다.
- 센터 소개의 이용 방법 탭/본문을 제거하고 인사말·주요 서비스·찾아오시는 길 3탭으로 정리했다. PC/모바일 모두 minmax(0,1fr) 3열 균등 배치 및 작은 화면 줄바꿈을 적용했다. 기존 center-intro/guide 경로는 인사말로 호환 처리한다. /location과 기존 카카오맵 코드/환경변수/마커는 유지했다.

### R-2. UI 스타일

ContentManagement.css에 범위를 제한한 공통 정렬 규칙을 추가했다. 라벨은 각 입력 위, 검색 280px/센터 선택 200px, 높이 44px, 필드 간격 18px, 목록과의 여백 24px이다. 600px 이하에서는 두 필드를 100% 너비의 세로 배치로 전환한다. 테이블 헤더/본문은 좌측/상단 정렬과 동일 16px 12px 셀 패딩, 버튼 간격 10px/최소 높이 38px/13px 글자를 적용한다. 긴 텍스트/버튼 줄바꿈과 테이블 내부 가로 스크롤로 넘침을 처리한다. 기존 브랜드 색상과 공통 헤더/푸터/메인·인증 화면은 변경하지 않았다.

### R-3. 데이터 보존 및 테스트

사용자 localStorage/IndexedDB 데이터 초기화, 실제 예약 변경, 실제 시설 이미지 일괄 재등록은 수행하지 않았다. 격리 Map/가상 IndexedDB/Node Vite SSR 테스트를 사용했다.

| 검수 항목 | 결과 | 근거/범위 |
|---|---|---|
| 전체 자동화 | PASS | client에서 node --test: 155 tests / 155 pass / 0 fail |
| ESLint | PASS | npm.cmd run lint |
| 프로덕션 빌드 | PASS | npm.cmd run build, 237 modules |
| 프로그램 감독 유지 및 등록 도구 부재 | PASS, 서비스/SSR | 기존 governanceFlow/operationsRendering 회귀 |
| 관리자 시설 등록/수정/이미지 교체 | PASS, 격리 서비스/SSR | adminFacilityOperations.test.js, 기존 폼 재사용 |
| 시설 자기 승인 없는 비활성화/활성화 | PASS, 격리 서비스/SSR | 공개 목록 제외/재노출, 승인 요청 수 불변, 일반 상태 restricted=false |
| 시설 예약/차단/차단 해제 | PASS, 격리 서비스 | 차단 시간 예약 거부, 해제 후 예약, 관리자 예약 조회 |
| 기존 예약/예약번호 보존 | PASS, 격리 서비스 | 시설 이름/이미지 수정·공개 전환 후 기존 예약 ID/표시번호/상태 유지 |
| 산본 이미지 저장·교체·복원 | PASS, 격리 가상 IndexedDB/SSR | 운영자 소유 관계 주입 없이 관리자 저장. 외부 운영자 수정 거부. 새 인스턴스의 imageId/Blob/새 URL 복원 및 예약번호 보존 |
| 새로고침 후 시설 수정 정보 유지 | PASS, 격리 서비스 인스턴스 복원 | sanbonImage.test.js의 저장 메타데이터/이미지 참조 복원. 실제 브라우저 새로고침 검수와 구분 |
| 센터 소개 탭 3개/이전 주소 호환 | PASS, 라우트/SSR | role=tab 3개, guide 탭 없음, /location 유지, 과거 guide→greeting |
| 검색/센터 필터 및 정렬 | 정적 구현 확인 | 기존 필터 조건 유지, 공통 CSS 규칙 적용. 실제 화면 측정은 미실시 |
| PC/모바일 시각적 정렬 및 이미지 디코딩 | NOT TESTED | 이번 창 목록에서 PLAYON 대상을 확인하지 못함. 새 탭/프로필을 만들거나 다른 브라우저 창을 임의 사용하지 않음 |
| 실제 UI 파일 선택/저장/새로고침 | NOT TESTED | 실제 사용자 저장소를 변경하지 않음. 가상 IndexedDB 및 SSR 테스트를 실제 브라우저 검수로 간주하지 않음 |

테스트 정책 변경: 이전 관리자 시설 수정 거부 단언은 새 요청에 따라 관리자 등록/편집 허용 단언으로 변경했다. 프로그램 관리자 편집 거부, 운영자 타 센터 시설 수정 거부, 이미지·예약·표시번호 보존 검증은 유지했다. 산본 이미지 테스트의 테스트 전용 소유자 주입을 제거하고 실제 제품 권한 구조 그대로 관리자 저장을 검증한다. 신규 예약/차단 테스트는 휴관 상태인 산본 대신 운영 중인 의왕 센터에 격리 시설을 등록하여 검증했으며, 산본 휴관 정책을 제거하지 않았다.

### R-4. 생성·수정 파일

- 신규: client/src/Components/Governance/ContentManagement.css, client/tests/adminFacilityOperations.test.js
- 수정: client/src/Components/Governance/ContentSupervision.jsx
- 수정: client/src/Components/OperatorFacilities/OperatorFacilities.jsx
- 수정: client/src/Pages/CenterIntroPage/CenterIntroPage.jsx 및 CenterIntroPage.css
- 수정: client/src/Services/facilityApi.js, governanceStoreCore.js, routeUtils.js
- 테스트 수정: client/tests/centerApplications.test.js, governanceFlow.test.js, integratedRendering.test.js, operationsRendering.test.js, sanbonImage.test.js
- 문서 수정: client/INTEGRATION.md 및 PLAYON_QA_REPORT.md

### R-5. 남은 검수 및 인수인계

실제 브라우저에서 관리자 콘텐츠 관리의 탭 이동, 시설 등록/이미지 교체/새로고침, 상태 확인창, 예약/차단 현황과 320~1440px 검색/버튼/3탭 정렬을 추가 확인해야 한다. 현재 자동화 통과는 실제 모바일 화면 통과를 의미하지 않는다. 서버 연동 시 관리자 시설 CRUD/이미지/예약 현황/차단 권한과 운영자 소유권을 분리하여 검증하고, 공개 상태 변경·이미지 참조 저장·예약 충돌을 트랜잭션/버전 검사로 처리해야 한다. 구체 API 주소/DB 스키마는 확정하지 않았다.


## S. 수강신청·시설 예약 취소 동기화 및 이력 분리 (2026-11-16)

### S-1. 조사 결과와 확인된 원인

- 마이페이지와 홈이 별도 신청 배열을 저장하는 구조는 아니었다. programStore → useProgramData → useMyPage/usePrograms/useReservations/useFacilities로 같은 snapshot을 구독한다. useMemberManagement도 서비스 커밋 후 부모의 최신 props를 받는 구조였다.
- 확인된 누락은 reservationPreview가 전체 예약 중 최신 3건을 먼저 선택하면서 취소 및 예시 기록을 제외하지 않았다는 점이다. 취소가 실제 저장되어 있어도 홈에 계속 표시될 수 있었다. 마이페이지에도 취소 분류/별도 건수가 없었고 cancelledAt을 저장하지 않았다.
- 기존 APPLIED/CANCELLED 인원·정원 계산과 시설 CONFIRMED/PENDING 점유 해제는 이미 구현돼 있었다. 이를 새 카운터로 중복 구현하지 않고 회귀 테스트했다. 다만 예시가 프로그램 ID에 연결된 경우 인원 집계에 들어갈 수 있어 명시적 예시 제외를 추가했다.
- 취소 상태의 예시 접미사 및 일부 이전 취소 별칭을 호환 처리했다. 상담의 수강 확정 행과 연결된 수강 신청이 모두 홈/마이페이지에 중복 집계되지 않도록 표시 선택 규칙을 분리했다. 상담 확인·재신청의 기존 조건은 유지했다.
- 실제 사용자의 이전 취소가 어느 시점/출처에서 저장됐는지는 이번 실행만으로 확정하지 못했다. 실제 브라우저에서 관찰한 두 프로그램은 현재도 신청 완료였으며, 이름만 근거로 기록을 강제 취소하거나 기존 저장소를 수정하지 않았다.

### S-2. 구현 내용

1. recordHistory 유틸리티에서 취소·예시 분류, 진행 중/취소 목록, 실제 건수, 상담 전환 중복 제외 및 홈 표시 기준을 공통 관리한다. 원본 배열을 삭제하지 않는다.
2. 마이페이지 수강·상담 및 시설 각각 진행 중/취소 내역 선택 버튼을 추가했다. 기본은 진행 중이며 선택한 분류의 실제 건수와 예시 건수를 구분한다. 상담은 수강 영역 안에 기존 ConsultationRecords로 통합했다.
3. 홈은 취소/예시/명시적 종료/수강 전환 완료 상담 중복을 제외하고 최대 3건을 표시하며 전체 유효 건수도 계산한다. 공개 프로그램 카드는 개인이 취소해도 삭제하지 않는다.
4. 새 취소는 CANCELLED 상태와 cancelledAt, updatedAt을 기존 커밋에 함께 저장한다. 취소 번호/ID와 기존 신청·예약·상담·프로그램·시설·이미지 참조를 보존한다. 취소 내역 및 예약 상세에 취소 일시를 표시한다. 이전 시각 미기록 건은 기록 없음으로 표시한다.
5. 수강 유효 인원/정원/인기는 실제 APPLIED만 집계한다. 취소 후 동일 회원은 모집 기간·공개·정원 조건을 통과하면 새 ID/번호로 재신청 가능하다. 다른 회원의 유효 신청은 유지한다.
6. 시설 취소는 기존 공통 슬롯 계산에 반영되며 인접 예약과 관리자 차단을 변경하지 않는다. 운영자/관리자 예약 조회도 같은 취소 행을 반환한다. 취소가 실패하면 시각/상태/저장 데이터가 함께 롤백된다.

### S-3. 실행 검증

| 항목 | 결과 | 근거 |
|---|---|---|
| 전체 자동화 | PASS | client에서 node --test: 161 tests / 161 pass / 0 fail |
| ESLint | PASS | npm.cmd run lint |
| 프로덕션 빌드 | PASS | npm.cmd run build, 238 modules |
| 취소 내역 분리·번호/시각 유지 | PASS, 격리 도메인 | cancellationSync.test.js, historyRecords 선택 및 복원 |
| 홈 제외·건수/프로그램 상세·목록 버튼 갱신 | PASS, 격리 서비스/SSR | cancellationRendering.test.js, 동일 snapshot 커밋 후 재렌더링 |
| 재신청/중복 신청·중복 취소 방지 | PASS, 격리 도메인/서비스 | 기존 취소 행 유지, 새 번호 발급, 두 번째 유효 신청 거부 |
| 다른 회원 신청 보존·정원·인기 갱신 | PASS, 격리 도메인 | 취소 후 유효 인원 2→1, 다른 회원 ID 보존, 재신청 후 2 |
| 시설 취소 슬롯/다른 예약·차단 보존 | PASS, 격리 도메인 | 10시 취소 슬롯 재개방, 11시 인접 예약/12시 차단 유지 |
| 운영자/관리자 예약 취소 조회 | PASS, 서비스 구조/격리 도메인 | 동일 getFacilityReservations 행의 취소 상태/번호/시각 확인, 기존 관리자 서비스 회귀 통과 |
| 취소 후 새 인스턴스 복원 | PASS, 격리 저장소/SSR | 취소 시각/번호/상태 및 프로그램·시설 imageId 유지, 저장 원문 무변경 복원 |
| 예시/과거 취소 호환 | PASS, 격리 유틸리티/도메인 | 예시 인원·인기 제외, CANCELLED 우선, 없는 과거 시각 생성 안 함 |
| 실패 시 롤백 | PASS, 격리 도메인 | 저장 실패 후 상태/시각/유효 인원/저장 바이트 보존, 기존 슬롯·예약 롤백 회귀 통과 |
| 실제 Brave 마이페이지 기본 표시 | PASS, 제한된 읽기 전용 관찰 | 기존 탭의 http://localhost:5173/#/mypage 확인, 진행 중/취소 내역 버튼 두 쌍·실제/예시 건수 분리·라임 강조 확인 |
| 실제 Brave 취소 실행·내역 탭 전환·모바일 | NOT TESTED | 실제 사용자 취소/예약 변경 없이 관찰만 수행. 이후 사용자가 다른 탭으로 전환해 추가 입력을 하지 않음 |

실제 관찰 화면에는 초급 헬스 pt 및 초급 수영 1부가 신청 완료로 표시되어 있었다. 이 행을 취소로 자동 변경하지 않았다. 따라서 '사용자의 과거 취소 기록을 복구했다'거나 '해당 실제 두 신청이 취소 완료됐다'고 판단하지 않는다. 과거 취소 저장 여부/출처 차이는 별도 확인이 필요하다. 새 취소가 일관되게 저장·계산·렌더링되는 경로는 격리 테스트로 확인했다.

### S-4. 생성·수정 파일

- 신규: client/src/Utils/recordHistory.js
- 신규: client/tests/cancellationSync.test.js, cancellationRendering.test.js
- 수정: client/src/Utils/reservationPreview.js, enrollments.js, facilities.js, memberManagement.js
- 수정: client/src/Services/programStoreCore.js, facilityStoreCore.js, consultationStoreCore.js
- 수정: client/src/Hooks/useMainPage.js
- 수정: client/src/Pages/MainPage/MainPage.jsx
- 수정: client/src/Pages/MyPage/MyPage.jsx 및 MyPage.css
- 수정: client/src/Pages/ReservationPage/ReservationPage.jsx
- 수정: client/src/Components/Consultations/ConsultationRecords.jsx
- 문서: client/INTEGRATION.md 및 이 보고서

### S-5. 데이터 보호와 남은 사항

사용자 저장소/이미지/기존 신청·예약을 삭제하거나 초기화하지 않았다. 실제 브라우저에서는 취소/신청/예약/로그아웃/새로고침을 실행하지 않았고, 격리 Node 테스트의 Map·가상 저장소만 변경했다. 산본 센터 소유 관계도 변경하지 않았다.

실제 브라우저에서 취소 확인 → 취소 탭 → 홈 → 프로그램 상세 → 재신청 가능 여부 및 시설 슬롯을 직접 검수하는 작업은 남아 있다. 기존 기록의 취소 시각은 과거 감사 로그가 없으면 복원할 수 없다. 다른 출처/포트의 저장소는 별개이며 다른 탭 변경 후 오래된 쓰기는 기존 충돌 보호에 따라 거부된다. 단일 탭의 즉시 구독 갱신을 서버/다중 탭 실시간 동기화로 과장하지 않는다. 서버 취소 API·본인 소유권·취소 시각·집계/캐시·중복 방지·트랜잭션·이력 보존 정책은 INTEGRATION.md에 추가했다.


## T. 일반회원 화면·예약번호·프로필·로그인 통합 개선 (2026-11-16)

### T-1. 구현 및 정책 변경

1. 마이페이지 관리 셀을 버튼 영역 + 오른쪽 안내 영역으로 구성했다. 간격 14px, 세로 중앙 정렬, 긴 안내 줄바꿈, 650px 이하 세로 배치를 적용했다. 수강 취소 버튼과 시설 변경/취소 버튼의 기존 크기·색상·권한·취소 정책을 유지했다.
2. 신규 C/F/S 날짜별 번호 발급을 재사용했다. 예약번호가 없는 과거 기록만 reservationMigration으로 보완하고 기존 유효 번호·취소 번호·내부 ID·이미지 참조·기존 확장 필드를 보존한다. 확인 가능한 생성일을 사용하고 생성일 미확인 건은 C-L/F-L/S-L 별도 번호를 부여한다. 시설 이용 날짜/현재 날짜/UUID 일부/배열 인덱스를 생성일·번호로 사용하지 않는다.
3. 번호 보완은 프로그램/예약 쓰기와 같은 브라우저 Web Locks 및 저장 토큰 비교 경계에서 수행하며, 번호와 카운터를 기존 메타데이터에 함께 저장한다. 중복된 기존 발급번호, 해석 불가 기존 행, 저장 실패/충돌은 보완을 중단한다. 이미지 IndexedDB는 번호 변환 과정에서 초기화하거나 삭제하지 않는다.
4. 일반회원 화면의 Mock/개발용/예시 배지·이전 예약 대체 표시·기술 안내를 정리했다. 상태의 예시 접미사는 표시할 때만 제거하며 내부 isMock/isLegacyFixture와 인원·인기 집계 규칙은 유지했다. 마이페이지 상단은 선택 분류에서 현재 보이는 행 수를 표시한다. 프로그램 정원·인기는 유효 실제 신청만 계산하고 홈 미리보기의 취소·예시 제외는 유지한다.
5. 로그인 계정 선택 버튼은 일반 회원으로 시작/홈페이지 관리자로 시작/센터 운영자로 시작으로 통일했다. 기존 DEV 조건과 역할 전환은 그대로이며 실제 인증 성공으로 표현하지 않고 계정 선택 완료로 안내한다. 프로덕션 빌드에서 세 계정 진입 버튼 문구가 포함되지 않는 것도 확인했다.
6. Mock 일반회원 기본 이름을 일반회원으로 바꿨다. 실제 서버 회원 이름과 저장한 로컬 표시 이름은 그대로 우선한다. 관리자·운영자의 이름/역할/ID/인증용 이메일을 변경하지 않았다.
7. MemberProfile 폼에 이름·이메일·전화번호 편집과 저장/취소, 필드 오류, 기존 Toast를 추가했다. 전화번호가 없으면 미등록이며 임의 번호를 만들지 않는다. 이름은 필수, 이메일과 입력한 전화번호 형식을 검증한다. 전화번호를 빈 값으로 두는 것도 허용한다.
8. 프로필은 현재 Mock USER의 ID에만 로컬 저장하며 새로고침/재로그인에 복원한다. 연락 이메일을 바꿔도 고정 로그인 계정 식별자는 바꾸지 않는다. 저장 성공은 이 기기 저장으로 안내한다. 비밀번호·인증 토큰·권한·회원 ID·가입일 변경 필드는 저장하지 않는다.
9. 메일 미발송/비밀번호 미변경/예상 요금·결제/환불 미제공 안내는 유지했다. 신청 전 모달은 번호를 미리 발급하지 않고 저장 후 발급으로 안내하며 저장 성공 후 같은 번호를 토스트·목록·상세·홈에서 사용한다. 예약 상세 링크는 표시번호를 우선하며 기존 내부 ID 주소도 호환한다.

### T-2. 검사 결과

| 항목 | 결과 | 근거 |
|---|---|---|
| 전체 자동화 | PASS | client에서 node --test: 166 tests / 166 pass / 0 fail |
| ESLint | PASS | npm.cmd run lint |
| 빌드 | PASS | npm.cmd run build, 243 modules |
| 신규/기존 번호 일관성 및 취소 번호 보존 | PASS, 격리 도메인/서비스/SSR | 기존 예약번호·취소 회귀, reservationMigration.test.js 및 reservationNumbers.test.js |
| 날짜 미확인 L 번호·반복 보완 안전성 | PASS, 격리 도메인 | 이용 날짜를 생성 날짜로 쓰지 않음, 중복 발급 차단, 재실행 무변경 |
| 원본 ID·이미지·확장 필드 보존 | PASS, 격리 도메인 | 원본 ID/imageId 및 보완 전 확장 필드 유지 |
| 프로필 저장/로그아웃/새 인스턴스 복원 | PASS, 격리 저장소/세션 | memberProfile.test.js, 회원별 격리와 저장 실패/오래된 쓰기 거부 |
| 실제 서버 회원/역할·가입일·로그인 식별자 보호 | PASS, 격리 세션 | Mock USER만 수정, 민감 필드 제외, 실제 서버 세션 수정 거부 |
| 회원정보 표시/새 이름/전화번호 미등록 | PASS, SSR | memberExperienceRendering.test.js |
| 사용자 화면 개발 문구/식별자 노출 정리 | PASS, 대상 SSR | 마이페이지/예약 목록의 가시 텍스트 검사, 표시번호 링크 검사 |
| 계정 전환 버튼/기존 역할 흐름 | PASS, SSR 및 기존 세션 회귀 | 세 버튼 문구, 기존 로그인/로그아웃·역할 분기 테스트 유지 |
| 프로덕션 Mock 진입 버튼 제거 | PASS, 빌드 산출물 확인 | productionMockEntryLabelsPresent=false |
| 취소 동기화·재신청·시설 시간대·정원/인기 | PASS, 기존 회귀 전체 | cancellationSync/cancellationRendering 및 시설/프로그램/권한 테스트 유지 |
| 기존 이미지 저장·재조회·교체 | PASS, 기존 격리 IndexedDB/SSR 회귀 | 프로그램 이미지 및 산본 시설 이미지 테스트 유지 |
| 관리 버튼 정렬/프로필 폼/모바일 실제 화면 | NOT TESTED | CSS·SSR 구현 확인과 실제 시각/포인터/모바일 검수를 구분 |
| 실제 브라우저 사용자 시나리오 | NOT TESTED | 이번 자동화 창 목록에서 PLAYON 검수 대상을 확인하지 못함. 새 탭·프로필 생성이나 실사용 프로필 수정/예약 변경을 하지 않음 |

과거 데이터에 번호를 발급하지 않던 테스트와 예시 배지를 요구하던 테스트는 최신 요청에 맞춰 '기존 기록에 한 번 번호 부여/번호 유지/원본 및 이미지 보존/사용자 텍스트에서 개발 배지 제거'를 검사하도록 변경했다. 취소 상태, 중복 방지, 정원, 예약 충돌, 소유권, 이미지 저장 검증은 삭제하거나 완화하지 않았다.

### T-3. 생성·수정 파일

신규:
- client/src/Utils/reservationMigration.js
- client/src/Services/memberProfileStoreCore.js, memberProfileState.js, memberProfileApi.js
- client/src/Components/MemberProfile/MemberProfile.jsx
- client/tests/memberProfile.test.js, reservationMigration.test.js, memberExperienceRendering.test.js

번호/세션/프로필:
- client/src/Utils/reservationNumbers.js, memberManagement.js
- client/src/Services/programStoreCore.js, programState.js, sessionStoreCore.js, sessionStore.js
- client/src/Components/ReservationNumber.jsx
- client/src/Data/MockMember.js

일반 사용자 UI 및 안내:
- client/src/Pages/MyPage/MyPage.jsx 및 MyPage.css
- client/src/Pages/MainPage/MainPage.jsx, ProgramPage/ProgramPage.jsx, FacilityPage/FacilityPage.jsx, ReservationPage/ReservationPage.jsx
- client/src/Pages/CenterIntroPage/CenterIntroPage.jsx, CenterFinderPage/CenterFinderPage.jsx, CenterRegistrationPage/CenterRegistrationPage.jsx
- client/src/Pages/GuidePage/GuidePage.jsx, ServicePage/ServicePage.jsx, NoticePage/NoticePage.jsx, CustomerSupportPage/CustomerSupportPage.jsx
- client/src/Pages/ForgotPasswordPage/ForgotPasswordPage.jsx, ResetPasswordPage/ResetPasswordPage.jsx, SignupPage/SignupPage.jsx, PrivacyPolicyPage/PrivacyPolicyPage.jsx, TermsPage/TermsPage.jsx
- client/src/Components/MockLoginControl.jsx 및 MockLoginControl.css
- client/src/Components/AdminConfirm.jsx, QueryState.jsx, Footer/Footer.jsx, ImagePicker/ImagePicker.jsx, KakaoMap/KakaoMap.jsx
- client/src/Components/MemberManagement/ManagementModal.jsx, CenterApplications/MyCenterApplications.jsx, Consultations/ConsultationModal.jsx, Consultations/ConsultationRecords.jsx
- client/src/Hooks/useLoginPage.js, useMemberManagement.js, useProgramApplication.js, useFacilityBooking.js, useResetPassword.js, useApiAction.js, useCenterRegistration.js
- client/src/Services/apiConnection.js, authApi.js (미연동 오류 안내 문구만 정리)

회귀/문서:
- client/tests/cancellationRendering.test.js, integratedRendering.test.js, reservationPresentation.test.js, reservationNumbers.test.js
- client/INTEGRATION.md 및 PLAYON_QA_REPORT.md

### T-4. 데이터 보존·인수인계·남은 사항

기존 Mock 배열·프로그램/시설·신청·예약·취소 이력·이미지를 삭제하거나 저장소를 초기화하지 않았다. 번호가 없는 기존 기록에는 승인된 요구사항에 따라 표시번호/카운터가 추가될 수 있으며, 이는 초기화가 아니다. 실제 사용자의 프로필을 자동으로 이름/전화번호/이메일 임의 값으로 변경하지 않는다. Mock 기본 이름만 정적 데이터에서 변경하며 수정 프로필은 본인의 명시적 저장으로만 추가한다.

INTEGRATION.md에 실제 회원 조회/수정/전화번호/이메일 중복·재인증/본인 접근/비밀번호 변경, 번호 UNIQUE·날짜별 순차 발급·DB 트랜잭션·기존 번호 이관·취소 번호 보존, 기존 신청/예약 동기화, Mock 진입의 DEV 제한과 실제 인증 교체 요구사항을 추가했다. 프론트엔드 번호 발급과 로컬 프로필 저장은 실제 서버 인증/DB 기능이 아니다.

후속 검수는 기존 브라우저에서 계정 선택→회원정보 편집 오류/취소/저장→새로고침·로그아웃 재로그인→진행 중/취소 탭→프로그램/시설/번호 링크를 확인하고 320~1440px에서 버튼·오른쪽 안내·폼 넘침을 확인하는 것이다. L 번호 이관 및 실제 회원 이메일 변경·번호 발급 정책은 백엔드 담당자의 검토가 필요하다. 저장 충돌/이전 중복 번호/해석 불가 데이터가 있으면 삭제로 해결하지 말고 원문을 보존한 채 별도 검토한다.


## U. 프론트엔드 최종 검수 및 백엔드 인수인계 패키지 (2026-11-16)

이 절은 이번 실행 근거를 기록한다. 이전 A–T 기록을 삭제하거나 그때의 결과를 이번 브라우저 검수 결과로 재사용하지 않았다. 소스 수정 없이 문서만 작성했다.

### U-1. 환경·명령·판정 범위

Windows PowerShell, Node v24.22.1, npm 11.19.1, Vite 8.3.8, 기존 node_modules 사용. client에서 npm.cmd run lint, node --test, npm.cmd run build 실행 성공. 자동화 166개 전부 통과(실패/skip 0), .test.js 39개. Vite 243 modules 빌드 성공. 새 clone/npm ci는 실행하지 않았다.

아래는 60개 기능 묶음의 판정이며 개별 자동화 테스트 166개와 분모가 다르다. 통과도 설명에 적힌 격리 서비스/단위/SSR 실행 범위에 한정하며 실제 브라우저 사용자 시나리오 통과가 아니다. 정적 코드 존재만 확인한 것은 부분 확인으로 분류했다.

| 총 항목 | 통과 | 실패 | 부분 확인 | 미검증 | 백엔드 연동 후 검증 필요 |
|---:|---:|---:|---:|---:|---:|
| 60 | 39 | 1 | 7 | 6 | 7 |

### U-2. 기능별 결과

파일 경로는 별도 표시가 없으면 client/src 기준이다. 복수 폴더 표기는 해당 기능의 서비스와 렌더링 테스트 범위를 가리킨다.

| 번호 | 기능 | 결과 | 관련 파일 | 실행/분석 근거·제한 |
|---|---|---|---|---|
| Q01 | Mock 역할 로그인 | 통과 | Services/sessionStoreCore.js | 격리 테스트: 회원/운영자/관리자 선택 및 접근 분기 |
| Q02 | Mock 세션 복원·로그아웃 | 통과 | Services/sessionStoreCore.js | 복원/로그아웃 회귀 테스트; 실제 장시간 브라우저 체류는 제외 |
| Q03 | 실제 인증·세션 갱신 | 백엔드 연동 후 검증 필요 | Services/sessionApi.js; Hooks/useLoginPage.js | 실제 API 미연결 |
| Q04 | 회원정보 검증·프로필 갱신 | 통과 | Services/memberProfileApi.js | 허용 필드·본인/Mock 제한·조회 회귀 테스트 |
| Q05 | 이메일 소유 확인·실회원 프로필 | 백엔드 연동 후 검증 필요 | Services/memberProfileApi.js | 서버 인증 및 이메일 검증 필요 |
| Q06 | 회원가입·재설정·소셜 인증 | 백엔드 연동 후 검증 필요 | Services/authApi.js; accountRecoveryApi.js | UI 존재와 실제 인증 성공은 별개 |
| Q07 | 센터 검색·종목·거리 계산 | 통과 | Utils/centerSearch.js | 격리 검색/거리 테스트; 실제 위치 권한과 구분 |
| Q08 | 센터 상세·정적 지도 연결 | 통과 | Assets/CenterMaps; Pages | 자동화 렌더링 및 8개 파일 존재; 실제 시각 검수 제외 |
| Q09 | 센터 승인/반려·공개 제외 | 통과 | Services/centerApplicationStoreCore.js | 격리 상태 전이 및 공개 목록 테스트 |
| Q10 | 10km 위치 성공·실패 상태 | 통과 | Services/geolocationApi.js; Utils/centerSearch.js | 주입한 위치 응답으로 검증; 실제 권한 UI 제외 |
| Q11 | 실제 Geolocation 권한 요청 | 미검증 | Services/geolocationApi.js | 이번 브라우저 미확보 |
| Q12 | 지도 SDK 로딩/실패 처리 | 통과 | Services/mapApi.js | 격리 SDK/실패 테스트 범위 |
| Q13 | 실제 카카오맵·키·도메인 | 미검증 | Components/KakaoMap | 실제 네트워크/지도 표시 미확인; 키 출력 없음 |
| Q14 | 프로그램 필터·공개·모집 조건 | 통과 | Services/programStoreCore.js | 회귀 테스트 |
| Q15 | 프로그램 이미지 저장·복원·실패 | 통과 | Services/resourceImages.js; imageStorageCore.js | 격리 이미지 저장/교체/복원 테스트 |
| Q16 | 신청 기간·정원·중복 신청 | 통과 | Services/programStoreCore.js | 격리 서비스 테스트; DB 동시 신청 제외 |
| Q17 | 신청 취소·재신청·유효 인원 | 통과 | Services/memberManagementApi.js; programStoreCore.js | 공통 상태 회귀 테스트 |
| Q18 | 인기 프로그램 집계·정렬 | 통과 | Services/programStoreCore.js | 취소/예시 제외 및 안정 정렬 테스트 |
| Q19 | 시설 이미지·목록/상세 모델 | 통과 | Services/facilityApi.js; resourceImages.js | 격리 이미지와 조회 테스트 |
| Q20 | 시설 운영·날짜·시간 단위 검증 | 통과 | Services/facilityStoreCore.js | 과거/요일/시간 범위/단위 테스트 |
| Q21 | 예약 겹침·인접·취소 재개방 | 통과 | Services/facilityStoreCore.js | 격리 시간 충돌 회귀 테스트 |
| Q22 | 시설 예약 변경·취소 | 통과 | Services/facilityStoreCore.js | 기존 기록/번호 보존 및 상태 테스트 |
| Q23 | 시설 차단 시간 관리 | 통과 | Services/facilityApi.js | 권한·예약 충돌 테스트 |
| Q24 | 마이페이지 진행/취소 탭 | 통과 | Pages/MyPage; Utils/recordHistory.js | SSR/분류 자동화; 실제 클릭 검수 제외 |
| Q25 | 홈 예약과 마이페이지 공통 데이터 | 통과 | Services/memberApi.js; reservationApi.js | 공통 저장/분류 및 렌더링 회귀 테스트 |
| Q26 | 예약번호·기존 ID·마이그레이션 | 통과 | Utils; Services/programStoreCore.js | 충돌/취소/복원/예시 구분 테스트 |
| Q27 | 상담 접수·상태·확정 연결 | 통과 | Services/consultationStoreCore.js | 격리 상담/정원/회원 조회 비공개 필드 테스트 |
| Q28 | 운영자 본인 프로그램/신청자 | 통과 | Services/programApi.js | 센터 소유권 회귀 테스트 |
| Q29 | 타 운영자/관리자 개인내역 제한 | 통과 | Services/consultationApi.js; programApi.js | 서비스 Mock 권한 테스트; 서버 보안 아님 |
| Q30 | 센터 신청·삭제/공개 승인 | 통과 | Services/governanceStoreCore.js | 상태/소유권/기존 요청/감사 기록 테스트 |
| Q31 | 콘텐츠 제한·공개 승인 충돌 | 통과 | Services/governanceStoreCore.js | Mock 상태 전이 및 충돌 테스트 |
| Q32 | USER 소유 센터 운영 권한 일관성 | 부분 확인 | Services/programStoreCore.js; governanceStoreCore.js | 정적 분석: USER 소유 예외와 CENTER_OPERATOR 공개 요청 제한 불일치 |
| Q33 | 센터 정보 일반 수정 API | 백엔드 연동 후 검증 필요 | Services/centerApi.js | manageCenter 미연결 |
| Q34 | 관리자 메뉴·공지 CRUD 정상 저장 경로 | 통과 | Services/noticeStoreCore.js; Pages/AdminPage | 정상 저장 경로 회귀 테스트; 쓰기 실패는 별도 오류 |
| Q35 | 회원 제한·콘텐츠 조치 | 통과 | Services/governanceStoreCore.js | Mock 접근/조치 이력 회귀 테스트 |
| Q36 | 관리자 회원 목록의 수정 프로필 동기화 | 부분 확인 | Services/adminApi.js | 정적 MockAccounts 조회와 프로필 overlay 차이 |
| Q37 | 공지 저장소 쓰기 실패 전달 | 실패 | Services/noticeStoreCore.js; mockStorage.js | 격리 setItem 예외인데 create 성공 반환·메모리 1건 |
| Q38 | 공지 이미지 새로고침 지속성 | 부분 확인 | Services/noticeStoreCore.js | 직렬화 이미지 제외; 메모리 Object URL만 유지 |
| Q39 | 센터 신청 전체 입력 복원 | 부분 확인 | Services/centerApplicationStoreCore.js | 격리 새 저장소 인스턴스에서 연락처/소개/이미지 미복원 |
| Q40 | 공지 조회수 증가 | 부분 확인 | Services/noticeApi.js; noticeStoreCore.js | 표시 필드는 있으나 조회 시 증가 처리 없음 |
| Q41 | Toast·검증·포커스 대상 모델 | 통과 | Components; Utils | SSR/검증/포커스 순서 자동화; 실제 시각 검수 제외 |
| Q42 | 미연결/로딩/빈값/오류 구분 | 통과 | Hooks; Services | 조회 상태 회귀 테스트 |
| Q43 | 센터 달력·캐시·공개 개인정보 | 통과 | Services/scheduleApi.js; scheduleCache.js | 일정 모델/무효화/개인정보 제외 테스트 |
| Q44 | 360/390/768/1024/1440 실제 반응형 | 미검증 | Components; Pages CSS | 브라우저 화면 검사 불가; 코드만으로 통과하지 않음 |
| Q45 | 실제 브라우저 Console/Network | 미검증 | 전체 화면 | 이번 대상 Brave 창 미발견 |
| Q46 | 실사용자 저장소/이미지 현황 | 미검증 | localStorage; IndexedDB | 기존 데이터 보호를 위해 접근/수정하지 않음 |
| Q47 | 프로덕션 빌드 | 통과 | client/package.json | npm.cmd run build 성공 |
| Q48 | ESLint | 통과 | client/eslint.config.js | npm.cmd run lint 성공 |
| Q49 | 전체 자동화 | 통과 | 39개 .test.js | node --test: 166 pass / 0 fail / 0 skip |
| Q50 | 상대 import 및 센터 지도 파일 | 통과 | client/src | 558개 상대 참조 누락 없음, CenterMap01~08 8/8 존재 |
| Q51 | 실제 API용 운영 화면/조회 gate | 부분 확인 | Hooks/useProgramData.js; Pages/OperatorPage | DEV/Mock 제한 및 mutation 실제 연결 필요 |
| Q52 | 서버 권한·DB 트랜잭션 | 백엔드 연동 후 검증 필요 | Services 전반 | 프론트 Mock으로 검증 불가 |
| Q53 | 실제 이미지 업로드·저장소 권한 | 백엔드 연동 후 검증 필요 | Services/imageStorageCore.js | IndexedDB를 서버 업로드로 교체 필요 |
| Q54 | 기존 8개 센터·예시 집계 구분 | 통과 | Data; Utils/recordHistory.js | 초기 데이터·예시 제외 회귀 테스트 |
| Q55 | 이미지 없는 시설 교체·기존 예약 보호 | 통과 | Services/facilityStoreCore.js | 산본 포함 격리 이미지-only 편집 회귀 테스트 |
| Q56 | 센터 소개 3탭·location 호환 | 통과 | App.jsx; Pages/CenterIntroPage | 라우트/SSR 회귀 테스트; 실제 지도 제외 |
| Q57 | 배너 타이머·전환 상태 | 통과 | Components/MainBanner | 순수 상태/타이머 자동화 범위; 실제 애니메이션 시각 제외 |
| Q58 | 퀵 메뉴 hover·Sticky 시각 상태 | 부분 확인 | Pages/MainPage; Components | CSS 정적 확인, 실제 포인터/스크롤 미검증 |
| Q59 | 쿠폰·결제·외부 연동 | 백엔드 연동 후 검증 필요 | Services/eventApi.js; 준비 화면 | 실결제·차감 미구현 |
| Q60 | 신규 clone·npm ci·원격 커밋 | 미검증 | PLAYON_SETUP_GUIDE.md | 원격 URL/.git 없음, 기존 설치 환경만 실행 |

### U-3. 발견 문제와 재현 근거

#### P1 — 공지 저장 실패를 성공으로 반환

- 화면: 관리자 공지 작성·수정 저장 경계. 관련 함수: noticeStoreCore.publish/create, mockStorage.write.
- 격리 재현: createMockStorage의 setItem을 예외 발생 함수로 주입하고 createNotice 상당의 store.create를 호출했다. 실제 브라우저 저장소는 사용하지 않았다.
- 실제 결과: returnedSuccess=true, inMemoryRows=1, errorRecorded=true. 저장소 쓰기는 실패했지만 성공 반환과 메모리 갱신이 발생한다.
- 기대: 실패 안내와 이전 상태 유지 또는 비영속 모드임을 명시, 성공처럼 오인시키지 않아야 한다.
- 권장: 원자 저장과 오류 전파, 이미지 할당 롤백을 함께 설계하고 실패 경로 테스트 추가. 서버 전환 시에도 저장 완료 이후에만 성공 응답. 이번에는 데이터 정책 변경을 피하고 소스를 수정하지 않았다.

#### P1 — USER 소유 예외와 공개 승인 권한 차이

programStoreCore의 운영자 검사는 승인 센터 ownerId가 일치하는 USER도 일부 허용하나 governanceStoreCore.operator는 CENTER_OPERATOR만 허용한다. 정적 분석으로 확인했으며 실제 브라우저 재현은 하지 않았다. 일반회원 센터 승인 후 프로그램을 작성해도 공개 요청이 막힐 수 있다. 승인 시 역할/센터 멤버십 부여 정책과 기존 계정 매핑을 합의해야 한다. 산본 센터 소유 관계는 사용자 지침대로 그대로 두었다.

#### P1 — 실제 서비스 연결 및 DEV 화면 경계 미완성

실제 인증·회원/센터/신청/예약 API는 미연결이고 일부 운영 화면 및 훅은 DEV/Mock 전용이다. 의도된 개발 단계 제한이며 새 회귀 오류로 단정하지 않는다. Services 교체뿐 아니라 useProgramData/usePrograms/useFacilities 및 운영 화면 gate의 실세션/조회 처리가 필요하다. 운영 배포 차단 항목이다.

#### P2 — 센터 신청 상세 필드·이미지 복원 제한

centerApplicationStoreCore의 persistedFields는 전체 신청 폼을 포함하지 않는다. 격리 메모리 저장소에 가상 신청을 저장한 뒤 동일 저장소로 store를 다시 생성했다. sameId=true, contactRetained=false, descriptionRetained=false, imageRetained=false였다. 상태/ID 일부 보존과 전체 신청 복원은 구분해야 한다. 서버 신청 상세 DTO와 이미지 저장을 보완하고 기존 필드를 비파괴적으로 이관해야 한다.

#### P2 — 공지 이미지 지속성·회원 목록·조회수

공지 이미지는 메모리 Object URL이고 저장 payload에서 제외되어 새로고침 유지가 보장되지 않는다. 프로그램/시설 IndexedDB 이미지와 다른 경로다. adminApi.getAdminMockMembers의 정적 계정 목록은 수정한 프로필 overlay와 일치하지 않을 수 있다. 공지 조회수는 표시만 있고 getNotice에서 증가시키지 않는다. 각각 실제 업로드/통합 회원 조회/조회수 정책 연결 필요.

### U-4. Mock 데이터 일관성 및 서버 인수 조건

프로그램·신청·시설 예약·상담·표시번호는 programStoreCore 공통 저장을 사용한다. 취소/예시는 유효 인원과 홈 진행 목록에서 제외되며 취소 기록은 보존된다. imageId는 별도 IndexedDB Blob을 가리키며 restoreResourceImages로 연결한다. 센터/승인/공지/프로필은 별도 저장소이므로 서버 전환 시 관계·트랜잭션·조회 모델을 재검증해야 한다. Web Locks와 stale snapshot 보호는 실제 DB 동시성 보장이 아니다.

저장소별 키, 함수, 화면, 교체 API는 [통합 인수인계](PLAYON_BACKEND_HANDOFF.md)에 정리했다. API 70개와 DB 엔티티 16종은 모두 협의 제안이다. 실제 HTTP API를 구현하거나 DB 스키마를 확정하지 않았다.

### U-5. 브라우저 및 보호 조치

이번 Windows 창 inventory에서 대상 Brave PLAYON 창을 찾지 못했다. URL 확인·로그인 클릭·실제 이미지·지도·Console·Network·360/390/768/1024/1440 반응형은 미검증이다. 새 프로필/탭을 생성하거나 보안 설정을 우회하지 않았다. 이전 브라우저 성공 기록을 이번 결과로 간주하지 않는다. 실사용자 localStorage/IndexedDB를 초기화·삭제·수정하지 않았고 실제 예약 변경/취소도 하지 않았다. 격리 진단은 인메모리 저장소와 가상 입력을 사용했다.

### U-6. 변경 파일과 최종 판단

새 문서: PLAYON_BACKEND_HANDOFF.md, PLAYON_API_SPEC.md, PLAYON_DB_REQUIREMENTS.md, PLAYON_ROLE_MATRIX.md, PLAYON_INTEGRATION_CHECKLIST.md, PLAYON_SETUP_GUIDE.md. 기존 client/INTEGRATION.md 및 본 보고서는 말미에 추가하여 기존 기록을 보존했다. 테스트 로그는 client/qa-final-test.log. 소스코드 수정/수정한 오류는 없음. 저장·권한 변경이 필요한 문제는 후속 작업으로 기록했다.

검수 전후 소스·설정·Assets·AGENTS 248개 파일의 동일 집계 SHA-256: 6f5cc63ad0634bee0eb7cfcc3d2b08dba6f523619a17421c448ac4cf143538c1. 이 검증은 사용자 브라우저 데이터 상태를 증명하지 않으며 해당 데이터는 접근하지 않았다.

판단: **백엔드 연동 착수용 인수인계 가능 / 운영 서비스 검수 통과는 보류**. 공지 저장 오류·역할 정책·실제 API 연결을 먼저 해결하고 독립 계정과 격리 origin에서 전체 브라우저 E2E 재검수가 필요하다. 원격 저장소 URL·기준 커밋과 새 clone 실행도 전달 전에 확인해야 한다.
