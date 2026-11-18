# PLAYON 연동 체크리스트

2026-11-16 기준. 아래는 서버 연동을 위한 **앞으로의 작업**이며 체크되지 않은 항목은 미완료다. Mock 검사와 실제 통합 검사를 구분한다. [API](PLAYON_API_SPEC.md) · [DB](PLAYON_DB_REQUIREMENTS.md) · [권한](PLAYON_ROLE_MATRIX.md) · [설치](PLAYON_SETUP_GUIDE.md)

## 단계별 교체

이미지 기반 계약은 초기에 합의하고 각 CRUD와 같이 연결한다. 승인도 센터·공개 처리의 선행 의존이므로 조기 골격이 필요하다.

| 단계 | 실제 교체 대상 | API/DB | 담당·선행 | 테스트/위험 |
|---|---|---|---|---|
| 1 인증·회원 | sessionApi.getSession/logoutSession, useLoginPage.submit, authApi, memberProfileApi.updateMemberProfile | auth/me/profile; USER/세션 | 인증 백엔드+프론트, 방식 합의 | 유지/갱신/로그아웃/다른 회원 접근, Mock role 신뢰 금지 |
| 2 미디어 기반 | resourceImages.saveResourceImage, imageStorage.get/put, restoreResourceImages | images; IMAGE | 저장소 백엔드+프론트, 소유권 합의 | 실패/교체/재시작, Blob URL 영구 저장 금지 |
| 3 센터·멤버십·심사 | centerApi.getCenters, centerApplicationApi.submit/getMy/review, centerAddressApi.resolveCenterAddress | centers/center-applications; CENTER/CENTER_OPERATOR/CENTER_APPLICATION | 백엔드+DB, 승인 권한 부여 | 대기/반려/중지·삭제 비노출, 좌표 일치, USER 예외 정리 |
| 4 승인·공개 | governanceApi.requestApproval/reviewApproval/moderateCenter/moderateContent, 오버레이 조회 | approval-requests; APPROVAL_REQUEST/APPROVAL_AUDIT | 백엔드+DB, 역할·버전 | 중복/충돌/부분 커밋 방지, 제한 중 운영자 우회 차단 |
| 5 프로그램 | programApi.getPrograms/getProgram/getPopularPrograms/manageProgram, useProgramData DEV 조회 | programs; PROGRAM/IMAGE | 전 단계 의존 | 이미지/기간/공개·수정 충돌, 관리자 등록 금지 |
| 6 신청·정원·번호 | applyProgram, runMemberManagement(cancel-enrollment), reservationApi/memberApi | applications/me/reservations; PROGRAM_APPLICATION/시퀀스 | 프로그램 완료 | 동시 정원/중복·취소·재신청·인기/홈 일치 |
| 7 시설 관리 | facilityApi.saveFacility/getFacilities/getFacility/activateFacility/deactivateFacility | facilities/visibility; FACILITY/IMAGE | 인증/미디어/센터 | 관리자 직접 운영/소유 제한, 미래 예약과 운영시간 충돌 |
| 8 시설 예약·차단 | getFacilitySlots/reserveFacility/getOwnedFacilityReservations/blockFacility/unblockFacility, runMemberManagement | slots/reservations/blocked-times; FACILITY_RESERVATION/FACILITY_BLOCKED_TIME | 시설 완료 | 인접 허용·구간 중복 금지·취소/변경 점유 해제 |
| 9 상담 | consultationApi 전체, consultationStoreCore 전환 | consultations/confirm-enrollment; CONSULTATION/PROGRAM_APPLICATION | 프로그램/신청 완료 | 연락처/메모 권한, 회원 동의 후 원자적 확정 |
| 10 일정·공통 내역 | scheduleApi, useMainPage/useMyPage/usePrograms/useFacilities/useReservations | calendar/schedule/me/reservations; 읽기 모델 | 신청/예약 완료 | 공개 개인정보 차단, 캐시 갱신·동일 번호 |
| 11 공지·회원 운영 | noticeApi, adminApi.getAdminMockMembers, moderateMember | notices/admin/members; NOTICE/IMAGE/USER/감사 | 인증/이미지 완료 | 실패 성공 안내 방지, 첨부 복원, 번호/조회수·권한 |
| 12 운영 전환 | AdminWorkspace/OperatorPage/useProgramData/프로필 및 DEV hooks, accountRecoveryApi | 모든 실제 서비스 | 전원, 계약 완료 | DEV 게이트만 제거해 인증을 우회하지 않음. 실제 데이터 전 시나리오 |

## 계약·보존

- [ ] Base URL/인증/갱신/CORS·CSRF/오류·401 처리 합의
- [ ] 래퍼·필드·페이지네이션과 화면 모델 어댑터 책임 확정
- [ ] USER 승인 소유 센터를 역할/멤버십으로 정리
- [ ] 프로그램 감독과 시설 직접 운영, 관리자 신청자·상담 실무 금지 확인
- [ ] 날짜/시간대/모집 경계/슬롯/요금 반올림/취소 정책 합의
- [ ] 표시번호 UNIQUE/트랜잭션/이관/L 버킷/취소 불변성 합의
- [ ] 실사용 저장소는 승인 없는 복제/삭제 없이 이관 범위를 먼저 확인
- [ ] Mock/예시와 생산 데이터 분리, 내부 ID→서버 PK/표시번호/이미지 매핑
- [ ] 누락 생성일/취소일/원본 이미지를 임의 생성하지 않음
- [ ] Blob 업로드→DB 참조 커밋→새 URL 확인 후 옛 참조 보존 정책 적용
- [ ] 센터 비영속 필드·공지 이미지 복원 불가 건을 누락 목록으로 남김
- [ ] 소프트 삭제와 취소/승인/상담 이력 보존 검증

## 최종 통합 검수

- [ ] 깨끗한 팀원 PC npm ci/lint/node --test/build
- [ ] 실제 USER/OPERATOR/ADMIN 계정·직접 URL·직접 API 권한 검증
- [ ] 타 회원 번호 조회/타 센터 수정/관리자 신청자 실무 차단
- [ ] 정원 1 동시 신청, 겹치는 예약/취소/변경 경쟁 검증
- [ ] 프로그램 등록→이미지→승인→신청→홈/마이페이지/인기→취소→재신청
- [ ] 시설 등록→이미지→예약/차단→변경/취소→일정/운영 현황
- [ ] 상담 완료→회원 동의→수강 확정 및 취소 이력
- [ ] 센터 신규 심사/삭제·중지/재개와 제한 콘텐츠 비노출
- [ ] 네트워크·500·권한·저장 실패에서 성공 토스트/부분 커밋 없음
- [ ] 실제 이미지 선택·새로고침, 위치 권한 거부·카카오맵 도메인/키
- [ ] 320/360/390/768/799/1024/1440px 헤더/탭/모달/테이블/Toast 직접 확인
- [ ] Console/Network·개인정보/키/토큰 로그 노출 검사
- [ ] 미해결 이슈 담당자 승인 후 배포, Mock 통과를 운영 통과로 간주하지 않음
