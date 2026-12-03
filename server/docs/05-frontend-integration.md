# 5단계 – 프론트 연결 (Mock → 실제 서버)

> **3줄 요약**
> 1. 프론트 화면이 브라우저 안의 가짜 데이터(Mock) 대신 **실제 백엔드 API**를 쓰도록 바꾸는 단계입니다. 기능이 많아서 **5-1 ~ 5-5로 나눠** 진행하고, 단계마다 브라우저로 눌러 보며 확인합니다.
> 2. 화면·훅 파일은 최대한 그대로 두고 **`Services`에 서버용 어댑터**를 끼우는 방식입니다. 프론트 담당자 규칙(`AGENTS.md`: 백엔드 연동은 Services로 분리)과 맞춘 선택이에요.
> 3. 기존 Mock은 지우지 않았어요. `client/.env.local`에 **`VITE_API_MODE=mock`** 을 넣으면 예전처럼 서버 없이 화면을 볼 수 있어요. 기본값은 실제 서버입니다.

---

## 진행 현황

| 단계 | 내용 | 상태 |
|---|---|---|
| 5-1 | 공통 요청 도구, 개발 서버 프록시, 모드 스위치, **로그인·회원가입·소셜 로그인·로그아웃** | ✅ 완료 |
| 5-2 | 보기 화면: 메인, 센터, 프로그램, 시설, 공지, 센터 일정 | ✅ 완료 |
| 5-3 | 회원: 수강 신청, 시설 예약, 상담, 마이페이지(나의 예약 현황), 내 정보 수정 | ✅ 완료 |
| 5-4 | 운영자: 센터 등록 신청, 프로그램·시설 관리, 신청자·예약자, 상담 처리, 승인 요청 + **이미지 업로드**(5-5에서 당겨옴) | ✅ 완료 |
| 5-5 | 관리자 (센터 심사, 승인 요청, 센터 운영 중지, 회원 제한, 조치 기록, 공지 작성, 콘텐츠 감독) | ✅ 완료 |

> 중간 단계에서는 아직 연결하지 않은 화면에 "준비 중"이나 오류가 보일 수 있어요. 그 화면은 다음 단계에서 연결해요.

## 팀에서 정한 규칙 (결정 사항)

| 질문 | 결정 |
|---|---|
| 연결 방식 | **어댑터 방식.** 가짜 저장소와 같은 모양의 서버용 저장소를 `Services`에 만들어 끼우고, 화면·훅 파일은 거의 건드리지 않아요. |
| Mock 모드 | **스위치로 남김.** 기본은 서버 모드, `VITE_API_MODE=mock`이면 예전 Mock 모드예요. |
| 진행 순서 | **단계별.** 5-1 → 5-5 순서로 진행하고, 단계마다 브라우저로 확인해요. |

## 실행 방법 (서버 모드)

```bash
cd server && npm run db:up      # 로컬 MySQL(도커). RDS로 하려면 생략하고 아래에서 dev:rds
```
```bash
cd server && npm run dev        # 백엔드 http://localhost:4000  (RDS: npm run dev:rds)
```
```bash
cd client && npm run dev        # 프론트 http://localhost:5173
```
- 브라우저에서 `http://localhost:5173`으로 접속합니다. 프론트가 `/api/...` 요청을 개발 서버 프록시로 백엔드에 넘겨요. 그래서 **같은 주소처럼 동작하고 로그인 쿠키도 그대로** 쓰여요.
- 프론트는 꼭 **5173 포트**로 띄워야 해요. 백엔드가 허용한 프론트 주소가 `http://localhost:5173`이기 때문이에요(`server/.env`의 `CLIENT_ORIGIN`). 5173이 이미 사용 중이면 Vite가 5174로 띄우는데, 그러면 로그인 같은 요청이 403 `FORBIDDEN_ORIGIN`으로 막혀요.
- `vite.config.js`를 바꾼 뒤에는 개발 서버가 자동으로 다시 시작돼요. 안 되면 `npm run dev`를 다시 실행하세요.

## 5-1. 로그인·회원가입 (완료)

### 바꾼 파일

| 파일 | 바꾼 내용 |
|---|---|
| `client/src/Services/apiClient.js` (새 파일) | 공통 요청 도구 `api.get/post/patch/delete`, 서버 오류 → `ApiError(message, { status, code, fieldErrors })`, 모드 값 `MOCK_MODE` / `SERVER_MODE` |
| `client/vite.config.js` | `/api` → `http://localhost:4000` 프록시 (`VITE_API_PROXY_TARGET`으로 변경 가능) |
| `client/.env.example` | `VITE_API_MODE`, `VITE_API_PROXY_TARGET` 설명 추가 |
| `Services/sessionApi.js` | `getSession` → `GET /auth/me`, `logoutSession` → `POST /auth/logout` |
| `Services/authApi.js` | `checkUsernameAvailability` → `GET /auth/username-availability`, `signup` → `POST /auth/signup`, `login` 추가 → `POST /auth/login` |
| `Services/accountRecoveryApi.js` | `startSocialLogin` → 서버 시작 주소 `/api/v1/auth/social/{kakao\|google}/start`로 이동 |
| `Services/sessionStore.js` | 개발용 Mock 계정은 `MOCK_MODE`일 때만 사용 (원래는 개발 중이면 항상 Mock) |
| `App.jsx` | 로그인 화면의 "계정 선택"(Mock) 패널은 `MOCK_MODE`일 때만 표시 |
| `Services/routeUtils.js` | `#/login?socialError=…`처럼 뒤에 붙은 값이 있어도 로그인 화면으로 인식 (원래는 "없는 페이지") |
| `Hooks/useLoginPage.js` | 로그인 요청 → 세션 다시 읽기 → 환영 알림 → 원래 가려던 화면(또는 메인)으로 이동. 소셜 로그인 실패 메시지 표시 |
| `Hooks/useSignupPage.js` | 아이디 중복 확인 결과 표시, 가입 성공 → 알림 + 로그인 화면으로 이동, 서버 입력 오류를 각 칸 아래 표시 |
| `Hooks/useSocialLogin.js` | "연동 준비 중" 안내를 없애고, 시작 실패 시에만 메시지 표시 |

화면 파일(`LoginPage.jsx`, `SignupPage.jsx`)의 디자인과 마크업은 바꾸지 않았어요. 예외는 하나예요. 중복 확인이 실제로 동작하게 돼서 `SignupPage.jsx`의 아이디 안내 문구 "· 아이디 확인 기능은 준비 중입니다."를 지웠어요(사용자 요청).

### 소셜 로그인 오류 메시지

| 서버가 보낸 코드 | 로그인 화면 메시지 |
|---|---|
| `CANCELLED` | 소셜 로그인을 취소했습니다. |
| `STATE_MISMATCH` | 로그인 요청이 만료되었습니다. 다시 시도해 주세요. |
| `EMAIL_REQUIRED` | 이메일 제공에 동의해야 가입할 수 있습니다. |
| `EMAIL_IN_USE` (+ `method`) | 이미 카카오(으)로 가입된 이메일입니다. 카카오 로그인을 이용해 주세요. |
| `ACCOUNT_RESTRICTED` | 이용이 제한된 계정입니다. |
| 그 외 | 소셜 로그인 처리 중 오류 … / 설정이 준비되지 않았습니다 등 |

### 확인 결과 (2026-11-19, 로컬 MySQL + 브라우저)

| 확인 | 결과 |
|---|---|
| `npm run lint`, `npm run build` | 통과 |
| 프록시 | 프론트(5173)에서 `/api/health/db` → 200, MySQL 8.4 |
| 서버 모드에서 Mock "계정 선택" 패널 | 표시되지 않음 |
| 회원가입 화면 | 아이디 중복 확인 → "사용 가능한 아이디입니다." → 가입 → 로그인 화면으로 이동 |
| 로그인 | 틀린 비밀번호 → "이메일 또는 비밀번호가 올바르지 않습니다." / 올바른 비밀번호 → 메인 + "○○님, 환영합니다." + 헤더에 이름·로그아웃 |
| 로그아웃 | 서버 세션 해제(`/auth/me` → null), 헤더가 "로그인"으로 |
| 소셜 로그인 시작 | 카카오·구글 로그인 페이지로 이동(302) |
| 소셜 로그인 오류 | `#/login?socialError=EMAIL_IN_USE&method=kakao` → 안내 메시지 표시 |

확인용 테스트 계정은 확인 후 로컬 DB에서 지웠어요.
**실제 카카오·구글 계정으로 끝까지 로그인하는 것**은 직접 해 봐야 해요. 각자의 계정 로그인이 필요해서 자동으로 확인하지 않았어요.

### 팀원 리뷰 때 볼 것
- 로그인 버튼은 요청 중에도 다시 누를 수 있어요. 훅이 중복 요청은 막아요. `pending` 값을 화면에 연결할지 프론트 담당자 판단이 필요해요.

## 5-2. 보기 화면 (완료)

### 핵심 방법: "개발 모드 = Mock" 을 "Mock 스위치" 로
프론트 담당자가 만든 훅들은 이미 두 갈래로 되어 있었어요.
- 개발 모드(`import.meta.env.DEV`)면 브라우저 안의 Mock 저장소를 바로 읽어요.
- 그 외에는 `useQuery` → `Services` 함수(실제 API 자리)를 불러요.

그래서 프론트 전체(36개 파일, 79곳)의 `import.meta.env.DEV`를 **`MOCK_MODE`** 로 바꿨어요. 이제 서버 모드에서는 모든 화면이 "실제 API 자리" 쪽으로 가요. 그다음 그 자리의 `Services` 함수만 서버 호출로 채웠어요. **화면·훅의 동작 코드는 그대로예요.**
아직 연결하지 않은 기능(예약하기, 마이페이지 등)은 서버 모드에서 "준비 중"으로 보여요(`notConnected`). 5-3 이후에 연결해요.

### 바꾼 파일

| 파일 | 서버 모드에서 부르는 API |
|---|---|
| `Services/programApi.js` | `getPrograms` → `GET /programs?size=100`, `getPopularPrograms` → `GET /programs/popular`, `getProgram` → `GET /programs/{id}` (404면 "찾을 수 없음") |
| `Services/noticeApi.js` | `getNotices` → `GET /notices?size=100`, `getNotice` → `GET /notices/{id}` (조회수 +1) |
| `Services/facilityApi.js` | `getFacilities` → `GET /facilities?date`, `getFacility` → `GET /facilities/{id}`, `getFacilitySlots` → `GET /facilities/{id}/slots?date` |
| `Services/serverCenters.js` (새 파일) | 센터 저장소의 서버판. `GET /centers?size=100`을 한 번 받아 기존 화면 모델로 바꿈. 검색·종목·거리(10km) 필터는 기존 화면 코드가 그대로 처리 |
| `Services/centerApplicationApi.js` | 서버 모드면 `centerApplicationStore`를 위 서버 저장소로 바꿈 (센터 찾기·상세·일정 화면이 읽는 곳) |
| `Services/centerApi.js` | `getCenters`, `getCenterSchedules` → `GET /centers`, `GET /programs?centerId` |
| `Services/scheduleApi.js` | 센터 일정 달력·하루 상세를 서버 데이터로 계산 (기존 Mock `getSchedule`과 같은 모양) |
| `Services/apiClient.js` | `notFoundToNull` 추가 (상세 404 → null) |
| 그 외 36개 파일 | `import.meta.env.DEV` → `MOCK_MODE` (기능 변화 없음) |

샘플 센터 8개는 서버에 지도 이미지가 없어요. 그래서 프론트에 이미 들어 있는 센터 지도 그림(`Assets/CenterMaps`)을 그대로 연결했어요. 기존 Mock과 같은 화면이에요.

### 백엔드에 추가한 API 1개
센터 일정 달력은 6주(42일) 동안 시설마다 날짜별 "예약 가능 시간 수"가 필요해요. 날짜마다 `/slots`를 부르면 시설 하나에 요청이 42번 가요. 그래서 기간을 한 번에 받는 API를 추가했어요.

| API | 설명 |
|---|---|
| `GET /facilities/{id}/slots-range?from=YYYY-MM-DD&to=YYYY-MM-DD` | 최대 42일. 기간의 예약·차단을 한 번에 읽어 날짜별 시간칸을 계산. 응답 `{ facilityId, from, to, bookingControl, days: { "2026-11-23": [시간칸…] } }` |

사용한 SQL (날짜마다 조회하지 않고 기간으로 한 번):
```sql
SELECT id, reservation_date, start_time, end_time FROM facility_reservation
 WHERE facility_id = ? AND reservation_date BETWEEN ? AND ? AND reservation_status IN ('CONFIRMED', 'PENDING');
SELECT id, blocked_date, start_time, end_time FROM facility_blocked_time
 WHERE facility_id = ? AND blocked_date BETWEEN ? AND ? AND deleted_at IS NULL;
```
테스트를 추가해 하루 조회(`/slots`)와 결과가 같은지 확인했어요. 백엔드 테스트는 124개예요. 1개는 한국 시간 0시대라서 건너뛰었어요(오늘 이미 끝난 예약 테스트, 0시대에는 만들 수 없는 상황).

### 확인 결과 (2026-11-19, 로컬 MySQL + 브라우저)
확인용으로 로컬 DB에만 `[샘플]` 데이터를 넣었어요. 안양 스포츠센터에 프로그램 2개(즉시 신청 수영, 상담 후 신청 요가), 배드민턴 코트 1개, 공지 2개예요.

| 화면 | 결과 |
|---|---|
| 메인 | 인기 프로그램 1·2위, 공지 미리보기 표시 ✅ |
| 센터 찾기 | 8개 센터, 운영 상태(임시 휴관·운영 준비 중) 표시 ✅ |
| 센터 상세 | 주소·운영시간·지도 그림 ✅ |
| 수강신청 목록·상세 | 검색·종목·센터·정렬, 첫 수업일, 잔여석, 신청 기간 ✅ |
| 시설 대관 목록·상세 | 운영 요일·시간, 그날 시간칸 12개 ✅ |
| 공지 목록·상세 | 고정 공지 먼저, 상세 열면 조회수 +1 ✅ |
| 센터 일정 | 달력에 요일별 수업·대관 가능 표시(지난 날은 대관 불가), 하루 상세 시간칸 ✅ |
| lint / 빌드 | 통과 (Mock 모드 빌드 `VITE_API_MODE=mock`도 통과) |

- **Mock 모드를 브라우저로 확인하지는 않았어요.** 빌드만 확인했어요. Mock 모드로 띄우려면 `client/.env.local`에 `VITE_API_MODE=mock`을 넣고 개발 서버를 다시 시작하세요.
- 로컬 DB의 `[샘플]` 데이터는 5-3(예약·신청) 확인에도 쓸 예정이에요.

## 5-3. 회원 기능 (완료)

### 핵심 방법
1. **변경 신호(`dataRevision`)**: 등록·변경·취소(GET이 아닌 요청)가 성공하면 신호가 올라가요. 그러면 `useQuery`를 쓰는 모든 화면과 "내 데이터" 저장소가 **자동으로 다시 조회**해요. 예를 들어 수강 신청 직후에 신청 인원과 버튼 상태가 바로 바뀌어요. 다시 조회하는 동안에는 이전 화면을 그대로 보여 줘서 깜빡이지 않아요.
2. **"내 데이터" 저장소(`Services/serverMemberData.js`)**: 일반 회원으로 로그인하면 수강·대관·상담 내역을 한 번에 받아 둬요(`/me/program-applications`, `/me/facility-reservations`, `/me/consultations`). Mock의 `getMyDashboard()`와 같은 모양이라, 기존 화면(마이페이지, 프로그램 버튼 상태, 상담 내역)이 그대로 써요.
3. **즉시 계산 → 서버 조회**: Mock은 예약 확인 창의 예상 금액과 변경 모달의 시간칸을 그 자리에서 계산했어요. 서버 모드에서는 이걸 **선택이 바뀔 때마다 서버에 물어봐요**(`useFacilityBooking`, `useMemberManagement`).

### 바꾼 파일

| 파일 | 서버 모드에서 하는 일 |
|---|---|
| `Services/apiClient.js` | `dataRevision` 추가, GET이 아닌 요청이 성공하면 신호 |
| `Hooks/useQuery.js` | 신호가 오면 다시 조회 (이전 결과는 유지) |
| `Services/serverMemberData.js` (새 파일) | 일반 회원의 수강·대관·상담 내역 저장소 |
| `Hooks/useProgramData.js` | 서버 모드 일반 회원이면 `dashboard`에 위 저장소 사용 |
| `Services/programApi.js` | `applyProgram` → `POST /programs/{id}/applications` |
| `Services/facilityApi.js` | `reserveFacility` → `POST /facilities/{id}/reservations`, 비동기 조회 `fetchFacilityQuote`·`fetchMyFacilityAvailability`·`fetchMyFacilityQuote` 추가 |
| `Services/consultationApi.js` | 상담 신청·취소·수강 확정·내 상담 → 서버 API |
| `Services/reservationApi.js` | 나의 예약 현황 `GET /me/reservations`, 상세 `GET /me/reservations/{id 또는 예약번호}` |
| `Services/memberApi.js` | 마이페이지 내역 → 서버 |
| `Services/memberManagementApi.js` | 수강 취소·대관 취소·대관 변경 → 서버 |
| `Services/memberProfileApi.js` | 내 정보 수정 `PATCH /me` → 세션 다시 읽기 |
| `Hooks/useFacilityBooking.js` | 예약 확인 창 예상 금액을 서버 견적으로, 완료 문구 "예약이 확정되었습니다" |
| `Hooks/useMemberManagement.js` | 예약 변경 모달의 시간칸·견적을 서버에서 |
| `Pages/MyPage/MyPage.jsx`, `Pages/ReservationPage/ReservationPage.jsx` | 서버 로그인 회원에게도 변경·취소 버튼 사용 가능 (원래 Mock 계정만) |
| `Components/MemberProfile/MemberProfile.jsx` | 서버 로그인 회원도 "회원정보 수정" 가능 (원래 Mock 계정만) |
| `Components/Consultations/ConsultationRecords.jsx` | 회원 상담 내역을 서버 데이터로 |
| 문구 | "이 기기에 저장했습니다"(Mock 전용 안내)는 서버 모드에서 "접수/확정/저장되었습니다"로 표시 |

### 백엔드에 추가한 API 1개
| API | 설명 |
|---|---|
| `GET /me/facility-reservations/{id}/quote?date&startTime&endTime` | 예약 변경 모달용 가능 여부 + 예상 이용료. **내 예약 시간은 비어 있는 것으로** 계산해요(10~11시를 10~12시로 늘리기 가능). 남의 예약이면 404 |

테스트를 추가해서 백엔드 테스트는 **125개 모두 통과**해요.

### 확인 결과 (2026-11-19, 로컬 MySQL + 브라우저, 확인용 회원으로 직접 클릭)

| 흐름 | 결과 |
|---|---|
| 수강 신청 | 확인 창 → "수강신청이 완료되었습니다" → **신청 1명·잔여 9석으로 바로 바뀌고** 버튼이 "신청한 프로그램"으로 ✅ |
| 상담 신청 | 모달(연락처는 회원 전화번호로 미리 채워짐) → 확인 창 → `S-20261119-0001` → 버튼이 "상담 진행 중"으로 ✅ |
| 시설 예약 | 시간칸 선택 → 확인 창에 서버 견적 20,000원 → `F-20261119-0001` "예약이 확정되었습니다" → 그 시간칸이 바로 "예약 완료"로 ✅ |
| 마이페이지 | 수강·상담·대관 3건, 각각 취소/변경 버튼 ✅ |
| 대관 변경 | 모달 시간칸에서 내 시간(14시)은 "가능"으로 보이고, 16시로 변경 → 목록이 바로 16:00 ~ 17:00으로 ✅ |
| 수강 취소·상담 취소 | 확인 → 완료 문구 → 진행 중 목록에서 빠짐 ✅ |
| 나의 예약 현황·상세 | 3건과 상태(취소 완료 / 상담 취소 / 예약 확정), 예약번호로 상세 조회 ✅ |
| 내 정보 수정 | 이름 변경 → DB 저장, 헤더 이름도 바로 바뀜 ✅ |
| lint / 빌드 | 통과 |

확인용 회원과 그 회원의 신청·예약·상담 기록은 확인 후 로컬 DB에서 지웠어요.

### 팀원 리뷰 때 볼 것
- **내 정보 저장 후 "저장했습니다" 알림이 안 보여요.** 저장 직후 세션을 다시 읽는 동안 화면이 잠깐 다시 그려져서 알림이 사라져요. 저장 자체는 정상이에요.
- 프론트의 변경·취소 버튼 표시 규칙(`Utils/memberManagement.js`)은 상태만 보고 정해요. 그래서 이용 1시간 전·첫 수업 이후처럼 서버가 막는 경우에도 버튼은 보이고, 누르면 서버 안내 문구가 떠요. 서버 응답의 `canCancel`·`canEdit`로 버튼을 끄도록 바꿀지는 프론트 담당자와 정하면 돼요.
- 상담 신청 모달의 연락처가 회원 전화번호로 미리 채워져 있어요. 원래 동작이고, 편한 기능이에요.

## 5-4. 운영자 기능 + 이미지 업로드 (완료)

### 정한 것 (사용자 결정)
| 질문 | 결정 |
|---|---|
| 이미지 업로드 시기 | 센터 신청·프로그램·시설 폼이 모두 이미지 필수라 **5-4에서 같이** |
| 승인된 센터를 어떻게 만들어 확인? | 로컬 DB에 **임시 관리자**를 만들어 서버 API로 승인, 확인 후 삭제 |
| Mock 전용 문구 | **서버 모드에서만** 실제 동작에 맞는 문구로 (Mock 문구는 그대로) |
| 신청자·예약자 표시 | **이름 + 전화번호** (서버 응답 그대로) |

### 핵심 방법
- **이미지:** 저장 전에 `POST /images`로 파일을 먼저 올리고, 받은 `id`를 `imageId`로 함께 보냄. 새 파일 → 새 id, "이미지 삭제" → `null`, 그대로 → 안 보냄.
- **"운영 데이터" 저장소(`Services/serverOperatorData.js`):** 운영자로 로그인하면 내 센터·프로그램·시설·승인 요청·상담·센터 신청 내역을 한 번에 받아 둠. 회원(USER)은 센터 신청 내역만. 저장·요청이 성공하면 자동으로 다시 불러옴.
- **운영자 화면을 열 때와 메뉴를 바꿀 때 다시 불러오기:** 다른 회원의 신청·예약·상담은 이 화면에 신호가 오지 않으므로, Mock처럼 항상 최신이 보이도록 함.
- 기존 화면은 `useProgramData()`의 `ownedCenters`·`ownedPrograms`·`operator`를 읽음 (Mock 은 기존 그대로).

### 바꾼 파일
| 파일 | 내용 |
|---|---|
| `Services/apiClient.js` | 파일 그대로 보내기(`rawBody`·`headers`), 새로고침 신호 생략(`silent`), 오류 한 줄 문구 `errorText` |
| `Services/imageUploadApi.js` (새 파일) | `uploadImage`, `imageIdFor` |
| `Services/serverOperatorData.js` (새 파일) | 운영 데이터 저장소 |
| `Services/programApi.js` | 등록 `POST /programs`, 수정 `PATCH /programs/:id`(신청자 있으면 `changeAcknowledged`), 신청자 `GET /operator/programs/:id/applications` |
| `Services/facilityApi.js` | 등록·수정 `POST/PATCH /facilities`, 예약 현황·차단 목록·차단·해제 `/operator/facilities/:id/...` |
| `Services/governanceApi.js` | 공개 변경·센터 삭제 요청 `POST /approval-requests`, 목록 `GET /approval-requests` |
| `Services/consultationApi.js` | 상담 상태·메모 `PATCH /operator/consultations/:id`, 목록 `GET /operator/consultations` |
| `Services/centerApplicationApi.js` | 센터 등록 신청(이미지 업로드 후 `POST /center-applications`, 확인한 주소의 좌표만 전송), 내 신청 `GET /me/center-applications` |
| `Hooks/useProgramData.js` | 서버 모드 `ownedCenters`(관리 가능한 센터만), `ownedPrograms`, `operator` |
| `Hooks/useApiAction.js`, `Hooks/useCenterRegistration.js` | 서버 모드 완료 문구, 검증 오류는 첫 항목 문구까지 표시 |
| `Pages/OperatorPage/OperatorPage.jsx` | 서버 운영자 허용, 불러오는 중·오류 표시, 화면·메뉴 전환 시 다시 불러오기, 신청자 이름·전화번호 |
| `Components/OperatorFacilities/OperatorFacilities.jsx` | 서버 시설 목록, 예약 회원 이름·전화번호 |
| `Components/Governance/ApprovalRequestButton.jsx`, `ApprovalRequests.jsx` | 서버 승인 요청 목록, 공개·제한 상태는 서버 정보로 판단 |
| `Components/Consultations/ConsultationRecords.jsx` | 운영자 상담 목록 |
| `Components/ProgramEditor/ProgramEditor.jsx`, `Components/FacilityEditor/FacilityEditor.jsx` | 서버 모드 안내·버튼 문구 ("저장", "시설 저장") |
| `Pages/CenterRegistrationPage/CenterRegistrationPage.jsx`, `Components/CenterApplications/MyCenterApplications.jsx` | 서버 로그인 회원 신청 가능, 내 신청 내역 표시 |

### 백엔드 변경 1개
- `GET /operator/centers` 응답에 `address`, `detailAddress` 추가 (내 센터 관리 화면에 주소 표시). 테스트에 확인 1줄 추가.

### 확인 결과 (2026-11-19, 로컬 MySQL + 브라우저)
| 흐름 | 결과 |
|---|---|
| 센터 등록 신청 (이미지 포함) | 접수 문구 → 폼 비움 → "내 센터 등록 신청"에 **승인 대기**로 바로 표시 ✅ |
| 관리자 승인 후 운영자 화면 | 역할이 센터 운영자로 바뀌고 "내 센터 관리"에 센터·주소·종목 표시 ✅ |
| 프로그램 등록 (이미지 포함) | 비공개로 등록, 목록에 바로 표시, 이미지 주소 200 (image/png) ✅ |
| 프로그램·시설 활성화 신청 | 사유 입력 → 버튼이 "승인 대기", 승인 요청 현황에 `A-0001` ✅ |
| 시설 등록 (이미지 포함) | 비공개로 등록, 목록에 이미지·"비공개" 표시 ✅ |
| 신청자 관리 | 회원 이름 + 전화번호, 신청일, "신청 완료" ✅ |
| 상담 관리 | 상담 접수 → **상담 진행 중**, 메모 저장(DB 확인), 상태 이력 표시 ✅ |
| 시설 예약·차단 현황 | 예약 회원 이름 + 전화번호, 차단 저장·해제, 예약과 겹치는 차단은 서버 안내 문구 ✅ |
| 신청자 있는 프로그램 수정 | 변경 전후 확인 창(수강료 50000 → 60000) → 저장, 감사 기록 `PROGRAM_UPDATED` ✅ |
| 서버 테스트 / lint / 빌드 | 125개 통과 / 통과 / 통과 |

임시 관리자·확인용 회원 4명과 그 센터·프로그램·시설·예약·상담·승인 요청·감사 기록·이미지는 확인 후 로컬 DB에서 지웠어요.

### 팀원 리뷰 때 볼 것
- **다른 회원의 활동은 메뉴를 바꾸거나 화면을 다시 열어야 보여요.** 예: 운영자 화면을 켜 둔 채 회원이 신청하면, 메뉴를 한 번 바꿔야 목록·신청 인원이 바뀌어요. 실시간 자동 갱신(주기적 새로고침 등)이 필요한지 정하면 돼요.
- 관리자용 화면(`OperatorWorkspace admin`, 승인 처리, 시설 공개 전환)은 5-5에서 연결해요.

## 5-5. 관리자 기능 (완료)

### 정한 것 (사용자 결정)
| 질문 | 결정 |
|---|---|
| 대시보드 통계 | 통계 전용 API 없이 **기존 목록 API로 화면에서 계산**, 최근 조치는 조치 기록 최근 10건 |
| 콘텐츠 "제한 해제·활성화" 버튼 | **상황별로 나눔**: 공개 중 → 강제 비활성화 / 제한 중 → 제한 해제(제한 전 상태로 복원) / 제한 없이 비공개 → 공개 전환 |
| 관리자 시설 탭 | **관리자는 감독만**: 서버 모드에서는 프로그램과 같은 감독 표(공개 전환·강제 제한·상세·이력). 등록·수정·예약 현황은 운영자 몫 |

### 핵심 방법
- **"관리자 데이터" 저장소(`Services/serverAdminData.js`):** 관리자로 로그인하면 센터 신청, 센터, 회원, 프로그램, 시설, 승인 요청, 조치 기록을 한 번에 받아 둠. 조치가 성공하면 자동으로, 관리자 메뉴를 바꿀 때도 다시 불러옴.
- 센터 응답은 기존 화면 모델로 바꿈: 운영 중지 → `approvalStatus: 'SUSPENDED'`, 삭제 → `softDeleted`.
- 조치 이력(센터·회원·콘텐츠 상세)은 `GET /admin/audit-logs` 결과를 대상별로 걸러 보여 줌.
- 공지 첨부 이미지: 새 파일만 먼저 올리고, 기존 이미지는 id 그대로 `images: [{ id, alt }]`로 보냄.

### 바꾼 파일
| 파일 | 내용 |
|---|---|
| `Services/serverAdminData.js` (새 파일) | 관리자 데이터 저장소 |
| `Hooks/useProgramData.js` | 서버 모드 `admin` |
| `Services/centerApplicationApi.js` | 센터 신청 심사 `POST /admin/center-applications/:id/reviews` |
| `Services/governanceApi.js` | 승인 요청 심사, 센터 운영 중지·재개, 회원 제한·해제, 콘텐츠 제한(`moderateContent`)·감독 버튼(`superviseContent`) |
| `Services/noticeApi.js` | 공지 작성·수정·삭제 (이미지 업로드 포함) |
| `Pages/AdminPage/AdminPage.jsx` | 서버 관리자 허용, 불러오는 중·오류, 서버 대시보드, 처리자 이름 표시, 센터·회원 조치 이력, 서버 모드 문구 |
| `Components/Governance/ApprovalRequests.jsx` | 관리자 승인 요청 목록, 센터 삭제 경고(서버 `warnings`) |
| `Components/Governance/ContentSupervision.jsx` | 서버 프로그램·시설 감독 표, 상황별 버튼 |
| `Hooks/useNoticeEditor.js`, `Pages/NoticePage/NoticeWritePage.jsx` | 저장 후 알림·상세 이동, 서버 모드 문구 |

백엔드는 바꾸지 않았어요.

### 확인 결과 (2026-11-19, 로컬 MySQL + 브라우저, 임시 관리자)
| 흐름 | 결과 |
|---|---|
| 대시보드 | 서버 숫자 7개 표시, 최근 조치 10건(작성·수정·삭제·제한·운영 중지 등) ✅ |
| 센터 등록 신청 승인 | 확인 → **승인 완료**, 처리일·처리자(이름) 표시 ✅ |
| 프로그램 활성화 요청 승인 | `A-0003` 승인 대기 → 승인 완료, 처리자 표시 ✅ |
| 콘텐츠 감독 | 강제 비활성화 → "비공개 / 관리자 제한 중" → 제한 해제 → 다시 공개 / 비공개 시설 → 공개 전환, 상세에 조치 이력 ✅ |
| 센터 관리 | 운영 중지(사유) → "운영 중지 / 비공개" → 운영 재개, 이력 2건 ✅ |
| 회원 관리 | 이용 제한 → 상태 "이용 제한" + **그 회원 즉시 로그아웃** 확인 → 제한 해제 ✅ |
| 공지사항 | 이미지 1장으로 작성 → 상세로 이동 → 상단 고정 + 이미지 1장 추가 수정(서버 2장 확인) → 삭제 ✅ |
| 서버 테스트 / lint / 빌드 | 125개 통과 / 통과 / 통과 |

임시 관리자·확인용 회원과 그 센터·프로그램·시설·승인 요청·공지·조치 기록·이미지는 확인 후 로컬 DB에서 지웠어요.

### 팀원 리뷰 때 볼 것
- 관리자 목록은 한 번에 **최대 100건**까지 받아요 (센터·회원·프로그램·시설·조치 기록). 대시보드 숫자도 이 목록 기준이라, 100건이 넘으면 실제보다 적게 보여요. 과제 규모에서는 충분하다고 봤어요.
- 회원 관리의 "회원 번호"는 서버 회원 ID(긴 문자열)가 그대로 보여요.
- 공지 수정 화면을 열 때도 상세 조회 API를 써서 조회수가 1 올라가요.

## 5단계 후 RDS 확인 (2026-11-19, 완료)
로컬과 RDS의 DB 구조가 컬럼 정의까지 같고, RDS로 서버를 띄워 전체 기능 흐름이 통과했어요. 자세한 표는 [03-rds.md](03-rds.md)의 "5단계 후 RDS 전 기능 확인"에 있어요.


## 연결 누락 점검 (2026-11-19)
프론트 전체에서 Mock 전용 호출·"준비 중" 처리·Mock 계정 조건이 남은 곳을 다시 찾았어요.

| 찾은 것 | 처리 |
|---|---|
| 나의 예약 현황 **상세**의 "예약 변경"·"취소" 버튼이 Mock 계정 조건(`isMock`)으로 서버 모드에서 항상 비활성 | 마이페이지와 같은 규칙(서버 로그인 회원이면 사용 가능)으로 수정, 브라우저에서 취소까지 확인 ✅ |
| 공개 센터 목록(센터 찾기·센터 상세)이 처음 한 번만 불러와져, 같은 브라우저에서 센터 승인·운영 중지 후 새로고침 전까지 반영 안 됨 | 변경 성공 신호(`dataRevision`)에 맞춰 다시 불러오도록 수정 ✅ |

서버와 연결하지 않은 채 남은 것 (서버에 해당 기능·테이블이 없음):
| 화면 | 상태 |
|---|---|
| 할인/혜택(이벤트) 목록 `#/events` | Mock 에서도 데이터가 없는 "준비 중" 화면. 공지 유형에 `EVENT`가 있어 공지로 대신할 수는 있음 |
| 고객센터 문의 게시판·FAQ | 안내 문구만 있는 화면 |
| 외부 스포츠센터 계정 연동 | 안내 문구만 있는 화면 |
| 이용 안내의 "소셜 로그인은 준비 중입니다." 문구 | 고정 문구. 실제로는 카카오·구글 로그인이 됨 → 프론트 리뷰 때 문구 수정 필요 |

### 이후 처리 (2026-11-20)
위 표의 남은 화면은 [07-support.md](07-support.md)에서 처리했어요: 할인/혜택 = EVENT 공지, 문의 게시판 신설, FAQ 고정 내용, 이용 안내 문구 수정. **외부 스포츠센터 계정 연동만** 연결할 외부 시스템이 없어 안내 화면으로 남겨 뒀어요 (사용자 결정).


## 로컬 DB 정리 (2026-11-20)
확인용으로 넣었던 데이터를 지워서 **로컬 DB를 RDS와 같은 시드 상태**로 돌렸어요 (센터 8 · 센터 운영자 연결 1 · 센터 종목 17 · 회원 1).

| 지운 것 | 내용 |
|---|---|
| `[샘플]` 데이터 | 프로그램 2개(`sample-prog-swim`, `sample-prog-yoga`), 시설 1개(`sample-fac-badminton`), 공지 2개(`sample-notice-1·2`)와 요일 행 |
| 카카오·구글 테스트 계정 | 회원 2명과 세션·약관 동의·소셜 연결 (다시 소셜 로그인하면 새로 가입돼요) |
| 예약번호 순번 | 남은 예약이 없어 `display_number_sequence` 3행 초기화 (RDS도 0행) |

남긴 것: `seed.sql`의 센터 8개와 안양 센터 운영자 계정. 메인 화면은 "등록된 프로그램이 없습니다" 같은 빈 상태로 정상 표시돼요.
