# PLAYON 백엔드 인수인계

기준일: 2026-11-16. 이 문서는 실제 소스와 격리된 자동화 실행을 근거로 작성했다. 서버 API·DB는 구현하지 않았으며, 아래 연결 계약은 협의용 제안이다. 기존 화면·사용자 저장소·이미지 데이터와 소스는 변경하지 않았다.

## 문서 안내

| 문서 | 담당 내용 |
|---|---|
| [실행 안내](PLAYON_SETUP_GUIDE.md) | 설치, 실행 명령, 환경변수, 원본 저장소 확인 필요사항 |
| [API 제안](PLAYON_API_SPEC.md) | 70개 요청·응답·권한·오류·프론트 연결점 제안 |
| [DB 요구사항](PLAYON_DB_REQUIREMENTS.md) | 엔티티, PK/FK, 상태, 제약과 트랜잭션 제안 |
| [권한 매트릭스](PLAYON_ROLE_MATRIX.md) | 일반회원·센터 운영자·홈페이지 관리자, 현재 구현과 목표 차이 |
| [연동 체크리스트](PLAYON_INTEGRATION_CHECKLIST.md) | 선행 의존성 및 단계별 검증 |
| [기존 인수인계](client/INTEGRATION.md) | 누적 구현 이력, 마지막 최종 검수 절을 우선 참조 |
| [QA 보고서](PLAYON_QA_REPORT.md) | 누적 QA 이력과 최종 U 절의 실행 근거·미해결 항목 |

## 프로젝트와 실제 구조

PLAYON은 여러 독립 스포츠센터의 검색·프로그램 수강·상담·시설대관을 연결하는 React + Vite 프론트엔드다. 서버와 AWS RDS MySQL 연동은 별도 담당 범위다. React Router 없이 App.jsx에서 hashchange/useSyncExternalStore와 resolveRoute를 사용한다. 실제 페이지와 전용 CSS는 Pages, 화면 공통 요소는 Components, 상태 훅은 Hooks, 서비스 경계는 Services, 개발용 초기 데이터는 Data, 이미지·로고는 Assets에 있다. 공통 검증·날짜·거리·예약번호 함수는 Utils에 있다.

| 폴더 | 실제 파일 수 | 핵심 책임 |
|---|---:|---|
| client/src/Pages | 48 | 로그인·회원·센터·프로그램·시설·일정·관리자 화면 |
| client/src/Components | 59 | 헤더·푸터·배너·모달·Toast·지도 등 |
| client/src/Hooks | 31 | 입력·조회·세션 연결 |
| client/src/Services | 47 | Mock 저장·권한·신청·예약·승인·이미지 경계 |
| client/src/Data | 7 | 초기 계정·센터·예시 내역 |
| client/src/Assets | 22 | 배너·로고·8개 센터 정적 지도 등 |
| client/src/Utils | 25 | 순수 계산·마이그레이션·테스트 포함 |

개수는 하위 파일을 포함한다. 저장소 원격 URL·브랜치·커밋은 이 폴더에 .git이 없어 확인하지 못했다. GitHub 게시/새 clone 설치는 검증하지 않았으므로 전달자가 실제 저장소 URL과 기준 커밋을 별도로 알려야 한다.

## 구현 범위와 연결 경계

Mock 범위에서 센터 신청·승인·반려, 공개 승인, 회원 제한, 프로그램/시설 관리, 수강·상담·예약, 변경·취소, 예약번호, 이미지 Blob 복원, 인기순 집계와 일정 연결이 존재한다. 자동화 166건이 통과했지만 실제 브라우저 E2E 전체 통과를 의미하지 않는다.

실제 회원가입·로그인·세션 조회/갱신·메일·토큰 재설정·소셜 OAuth, 서버 이미지 업로드, 실제 센터/프로그램/예약/공지 조회·저장, 결제·쿠폰은 미연결이다. 할인/혜택, 외부 계정 연결, 고객센터 문의 저장, 일부 센터 정보 관리도 구현 예정이다. 카카오 지도 SDK와 브라우저 위치 조회는 외부/네이티브 기능이며 플랫폼 백엔드 API와 다르다.

특히 서비스 URL만 바꾸면 완료되지 않는다. useProgramData, usePrograms, useFacilities의 DEV 분기, OperatorPage·AdminWorkspace의 Mock 제한 및 Mock-only mutation 경계를 실제 비동기 조회·세션으로 함께 전환해야 한다. 로그인 성공을 가장하거나 서버 응답을 만들어내지 않는다.

## 저장 구조와 교체 지점

| 실제 저장 위치 | 내용·주요 서비스 | 연결 화면 / 실제 서버 대체 |
|---|---|---|
| Data/MockAccounts.js, MockMember 관련 데이터 | 비밀번호 없는 테스트 계정·예시 내역, 정적 초기값 | 실제 회원·신청 조회로 대체; 예시는 운영 집계에서 제외 |
| localStorage playon.dev.programsAndReservations.v1 (payload v2) | programStoreCore: 프로그램·신청·시설 카탈로그·예약·상담·차단·표시번호 카운터 | 메인/수강/대관/일정/회원/운영 관리 공통 데이터; programApi, facilityApi, consultationApi, reservationApi |
| localStorage playon.dev.centerApplications.v1 | centerApplicationStoreCore: 신청 및 심사·공개 상태 일부 | 신청·내역·센터 검색; centerApplicationApi, centerApi |
| localStorage playon.dev.governance.v1 | governanceStoreCore: 공개 승인 요청·제한·조치 이력 | 관리자/운영자; governanceApi |
| localStorage playon.dev.notices.v1 (payload v2) | noticeStoreCore: 공지 번호·본문·메타데이터, 이미지 제외 | 메인/공지/관리자; noticeApi |
| localStorage playon.dev.memberProfiles.v1 | profileStoreCore: 회원별 displayName/email/phone | 회원정보 및 세션 표시; memberProfileApi |
| sessionStorage playon.dev.sessionRole.v1 | 개발용 역할 선택, 실제 세션 토큰 아님 | sessionStoreCore → sessionApi 실세션으로 교체 |
| sessionStorage playon.loginReturn | 로그인 후 돌아갈 hash 경로 | 로그인 완료 시 안전한 내부 경로만 허용 |
| IndexedDB playon-dev-media / images | imageStorageCore: 프로그램·시설 Blob; 리소스 imageId 연결 | 업로드 API와 영구 imageId/URL, 접근 권한·삭제 정책 필요 |
| 메모리 Object URL | 공지·센터 선택 이미지, 이미지 미리보기 | 현재 새로고침 복원 보장 안 됨; 실제 이미지 저장 후 URL 연결 필요 |
| 메모리 | 사용자 위치, 조회 캐시, Toast·슬라이더·폼 상태 | 위치는 서버에 자동 저장하지 않음 |
| Assets/CenterMaps | CenterMap01~08.png 모두 존재 | ID 기반 정적 이미지 연결; 실제 센터 데이터 전환 때 주소 검증 |

이름이 v1인 키와 payload 버전은 별개다. 실제 사용자 브라우저 저장값은 읽거나 초기화하지 않았다. localStorage/IndexedDB를 서버 데이터와 자동 병합하거나 기존 소유자를 임의 배정하지 않는다. 포트·프로토콜·호스트가 다르면 저장소가 분리된다.

## 핵심 함수와 데이터 흐름

- 인증: sessionStoreCore의 refresh/logout/프로필 복원, sessionApi.getSession/logoutSession은 실제 연결 필요. useLoginPage의 일반 로그인 submit은 API 구현 대상이다. 개발 역할 로그인은 실제 비밀번호 검증이나 보안 기능이 아니다.
- 센터: centerApplicationApi.submitCenterApplication → 공통 신청 저장 → reviewCenterApplication → getApprovedCenters/getCenterById. 공개는 승인 상태와 governance 제한을 함께 검사한다. 좌표를 모르면 null로 유지하고 10km 대상에서 제외한다.
- 프로그램: programApi.manageProgram → programStoreCore 저장 → getPrograms/getProgram/getPopularPrograms. applyProgram과 memberManagementApi.runMemberManagement가 같은 신청 기록을 변경하며, getMemberDashboard/getMyReservations와 scheduleApi도 공통 기록을 조회한다.
- 시설: facilityApi.saveFacility/reserveFacility, 예약 변경·취소, getFacilitySlots와 차단 시간이 같은 시설·예약 ID를 참조한다. 이미지 교체는 기존 시설 ID 및 예약번호를 보존한다.
- 이미지: resourceImages.saveResourceImage → imageStorage Blob 저장 → imageId 연결 → restoreResourceImages. 조회 실패 시 대체 UI, 변경 실패 시 새 자원만 정리하며 기존 Blob을 일괄 삭제하지 않는다.
- 상담: consultationApi의 request/update/cancel/confirm. 확정 시 동일한 정원 검증 경로로 수강 내역을 연결한다. 운영자 메모는 회원 조회에서 제외한다.
- 인기: 유효 신청 수 → 최근 유효 신청 → 프로그램 ID 안정 정렬. 취소·예시 데이터는 집계에서 제외한다. 홈 예약 현황도 취소·예시를 제외하고 본인만 조회한다.
- 일정: scheduleApi와 scheduleCache가 월 42칸 및 일별 읽기 모델을 만든다. 프로그램/센터 revision 변경 또는 캐시 유효시간에 갱신하며 공개 일정에 개인정보를 넣지 않는다.

## 권한과 업무 규칙

프로그램은 센터 운영자가 작성·수정하고 홈페이지 관리자는 공개 상태 감독/제한/이력 조회를 담당한다. 시설은 홈페이지 관리자가 직접 등록·수정·이미지·공개 상태·예약·차단을 운영하며 운영자는 본인 센터만 관리한다. 관리자 시설 활성화는 자기 승인 없이 처리한다. 회원 개인 신청·상담·예약 조회와 취소는 본인 ID로 제한해야 한다.

센터 신청 PENDING/HELD/APPROVED/REJECTED/SUSPENDED와 콘텐츠 승인·공개 제한은 서로 다른 상태다. 실제 DB에서 중복 신청·정원·시간 충돌·승인 권한·멤버십을 트랜잭션으로 검증한다. 취소는 물리 삭제하지 않고 canceledAt 및 표시번호를 보존한다. 예약 시간은 반개구간으로 비교하여 인접 예약은 허용하고 겹침은 차단한다.

번호는 내부 PK와 별개 C/F/S-한국 날짜-일련번호다. 실제 서버에서 UNIQUE와 트랜잭션으로 발급하며 발급 후 불변이다. 과거 데이터 마이그레이션은 현재 번호를 보존하고 중복·손상은 중단/검토한다. 현재 프론트의 Web Locks와 stale snapshot 검증은 단일 브라우저 수준 보호이며 서버 보안/분산 동시성을 대체하지 않는다.

## 알려진 문제와 우선순위

| 우선순위 | 확인 내용 | 근거와 권장 조치 |
|---|---|---|
| P1 | 공지 저장 실패에도 성공 반환 | 격리 저장소 setItem 예외에서 create 결과 성공, 메모리 1건, 오류 기록 true. noticeStoreCore.publish/create + mockStorage.write. 원자 저장·실패 전달·이미지 롤백 정책을 합의 후 수정 |
| P1 | USER 센터 소유 예외와 공개 요청 권한 불일치 | programStoreCore 등은 USER 소유 허용하지만 governanceStoreCore.operator는 CENTER_OPERATOR만 허용. 승인 후 역할/센터 멤버십 부여를 서버와 합의 |
| P1 (연동 차단) | 실제 인증·API·운영 화면 DEV 제한 | 의도된 미연결 상태. 실세션·조회 훅·운영 화면 gate를 함께 교체한 뒤 재검수 |
| P2 | 센터 신청 저장 필드가 일부만 복원 | 격리 복원 시 동일 ID는 유지되나 연락처/소개/이미지 미복원. 현재 persistedFields 확인; 서버 신청 상세와 이미지 저장 설계 필요 |
| P2 | 공지 첨부 이미지 새로고침 지속성 미보장 | 공지 localStorage 직렬화에서 이미지 제외, Object URL은 메모리만 사용. 업로드 API 또는 명시적 개발 저장 정책 필요 |
| P2 | 관리자 회원 목록과 변경 프로필 데이터 차이 | adminApi.getAdminMockMembers는 정적 MockAccounts, 회원 프로필 overlay와 다름. 서버 회원 조회로 통합 |
| P2 | 공지 조회수 증가 미구현 | 조회값 표시는 있지만 getNotice 자체에서 증가하지 않음. 중복/봇 제외 정책 협의 |
| 연결 필요 | 산본 센터 운영자 소유 관계 | 기존 소유 관계를 변경하지 않기로 한 사용자 지침 유지. 실제 소유/멤버십 검증 후 연결 |

실제 사용자 저장소와 브라우저 UI를 변경하거나 위 문제를 자동 수정하지 않았다. 저장·권한 정책에 영향을 주므로 후속 수정과 회귀 검증이 필요하다. 이번 검수에서 P0가 발견되지 않았다는 사실은 실제 서버 보안 검증 통과를 뜻하지 않는다.

## 검증과 인수 조건

Windows 기존 node_modules에서 npm.cmd run lint, node --test, npm.cmd run build 통과. 166/166 테스트, 상대 import 558개 누락 없음, 정적 센터 지도 8/8 존재. 실제 Brave PLAYON 창은 이번 inventory에서 발견되지 않아 URL/UI/Console/Network/반응형·실제 지도·실제 저장 이미지 재로딩은 미검증이다. 격리 Mock 테스트는 기존 사용자 저장소를 사용하지 않았다.

백엔드 연동 착수용으로 문서 전달 가능하다. 운영 배포·실제 서비스 검수 통과 판정은 보류한다. 먼저 세션/권한/멤버십 및 API DTO를 합의하고, 저장 오류와 실제 조회 경계를 정리한 뒤 독립 테스트 계정·별도 origin에서 전체 E2E를 실행한다. 신규 clone 설치·실제 GitHub 커밋·환경변수/키 도메인도 전달자가 확인해야 한다.

## 담당자 전달용 12줄 요약

1. PLAYON은 React + Vite 프론트엔드이며 현재 기능 데이터는 개발용 Mock 저장소에 있습니다.
2. 실제 API·DB·인증·결제는 연결되지 않았으며 API/DB 문서는 협의용 제안입니다.
3. 실행 명령은 client에서 npm.cmd ci, npm.cmd run dev이며 검증은 node --test를 사용합니다.
4. 이번 기존 환경에서 테스트 166개, 빌드, ESLint가 통과했습니다.
5. 실제 브라우저 전체 시나리오와 신규 clone 설치는 아직 확인하지 못했습니다.
6. 세션·역할·센터 운영자 멤버십을 먼저 확정하고 서버에서 소유권을 검증해 주세요.
7. 프로그램은 운영자 작성/관리자 감독, 시설은 관리자 직접 운영과 운영자 본인 센터 관리입니다.
8. 신청·상담·예약·인기 프로그램·일정은 같은 ID 관계와 공통 데이터 흐름을 유지해야 합니다.
9. 정원·중복 신청·예약 충돌·취소·표시번호 발급은 서버 트랜잭션으로 보장해 주세요.
10. 프로그램/시설 이미지는 IndexedDB imageId를 실제 업로드 imageId/URL로 교체해야 합니다.
11. 공지 저장 실패 성공 반환, 센터 신청 일부 복원, USER 소유 권한 차이를 먼저 해결해 주세요.
12. 기존 저장소와 산본 센터 소유 관계를 임의 변경하지 말고 체크리스트 순서로 연동 후 재검수해 주세요.
