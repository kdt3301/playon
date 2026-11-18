# PLAYON 권한 매트릭스

2026-11-16 기준. 현재 Mock 서비스와 권장 서버 정책을 구분한다. **프론트엔드 역할·소유권 검사는 서버 보안을 대체하지 않는다.** Utils/roles.js가 USER/CENTER_OPERATOR/ADMIN으로 역할을 정규화한다. [API](PLAYON_API_SPEC.md) · [DB](PLAYON_DB_REQUIREMENTS.md)

| 기능 | 비로그인 | USER | CENTER_OPERATOR | ADMIN | 실제 경계/서버 요구 |
|---|---|---|---|---|---|
| 공개 센터·프로그램·시설·공지·일정 | 조회 | 조회 | 조회 | 조회 | 승인·공개·삭제·중지 검사 |
| 주변 10km 검색 | 불가 | 위치 동의 후 | 현재 user 존재 시 가능 | 현재 user 존재 시 가능 | 로그인과 위치 권한은 별개, 세부 역할 정책 협의 |
| 본인 프로필 수정 | 불가 | 본인 | 현재 수정 UI 없음 | 현재 수정 UI 없음 | memberProfileApi.updateMemberProfile는 Mock USER만 |
| 수강 신청·시설 예약·본인 변경/취소 | 불가 | 본인/조건부 | 회원용 신청 불가 | 회원용 신청 불가 | programStoreCore.member가 USER 제한, 겸임 정책 협의 |
| 상담 접수·본인 수강 확정 동의 | 불가 | 본인 | 불가 | 불가 | consultationStoreCore.myRow/requireMember |
| 센터 등록 신청·본인 신청 조회 | 불가 | 등록/조회 | 등록/조회 | 직접 신청 불가 | centerApplicationStoreCore.requireMockMember |
| 센터 기본 정보 수정 | 없음 | 없음 | 현재 편집 UI 미구현 | 현재 편집 UI 미구현 | centerApi.manageCenter 미연결, 재심사 필드 협의 |
| 센터 삭제 신청 | 불가 | 불가 | 본인 센터 요청 | 승인·조치만 | governanceStoreCore.operator |
| 프로그램 등록·내용/이미지 수정 | 불가 | 승인 소유 센터 예외† | 본인 승인 센터 | API에서 거부 | programApi.manageProgram, programStoreCore.operator |
| 모집 중단/재개(ACTIVE/PAUSED) | 불가 | 위 예외† | 본인 센터 수정 | 직접 편집 불가 | 모집 제어와 공개는 별개 |
| 프로그램 공개 변경 | 불가 | 요청 불가† | 승인 요청만 | 승인/반려/보류·강제 제한/해제 | programApi.activateProgram/deactivateProgram, governanceApi |
| 신청자 개별 조회·상담 실무 | 불가 | 승인 소유 센터 예외† | 본인 센터 | 공개 서비스에서 거부 | getOperatorApplicants, consultationOwner의 ADMIN 거부 |
| 시설 등록·정보/이미지 수정 | 불가 | 승인 소유 센터 예외† | 본인 승인 센터 | 전체 센터 직접 관리 | facilityApi.saveFacility, 기존 예약 충돌 제한 |
| 시설 공개 전환 | 불가 | 요청 불가† | 승인 요청만 | 직접 활성화/비활성화 | facilityApi.changeVisibility, setFacilityVisibility |
| 시설 예약 현황·차단 조회/등록/해제 | 불가 | 승인 소유 센터 예외† | 본인 센터 | 전체 시설 | getOwnedFacilityReservations/getOwnedFacilityBlocks/blockFacility/unblockFacility |
| 신규 센터 심사 | 불가 | 불가 | 불가 | 승인/반려/보류 | reviewCenterApplication |
| 통합 승인 처리·이력 조회 | 불가 | 불가 | 본인 센터 요청 조회 | 전체 심사/이력 | reviewApproval/getApprovalRequests |
| 센터 중지·재개 | 불가 | 불가 | 불가 | 사유 입력 후 조치 | moderateCenter/setCenterOperatingStatus |
| 회원 목록·제한/해제 | 불가 | 불가 | 불가 | 마스킹 목록/조치 | getAdminMockMembers/moderateMember |
| 공지 등록·수정·삭제·이미지 | 불가 | 불가 | 불가 | 허용 | noticeApi 전체 변경 함수 |
| 결제·쿠폰·환불 | 미구현 | 미구현 | 미구현 | 미구현 | 실제 금액/결제 확정 API 없음 |
| 프로그램/시설 물리 삭제 | 불가 | 서비스 거부 | 서비스 거부 | 서비스 거부 | 공개 변경, 기록·이미지 유지 |

## 현재 구현과 권장 정책의 차이

† USER가 센터 등록 후 승인받으면 application.ownerId 기반으로 programStoreCore.operator/ownedCenters 및 consultationOwner에서 일부 센터 운영 실무를 할 수 있다. 하지만 governanceStoreCore.operator는 CENTER_OPERATOR만 허용하여 이 USER는 활성화/삭제 요청을 만들 수 없다. 서버 승인 시 역할 승격·멤버십 부여 정책을 확정해야 한다. 이번에는 임의 승격/소유자 변경을 하지 않았다.

- 프로그램은 운영자 등록/수정/신청자·상담, ADMIN은 공개 감독·강제 조치만 담당한다. 관리자 시설 권한을 프로그램 실무에 확대하지 않는다.
- 시설은 최신 정책에 따라 ADMIN이 전체 시설을 직접 운영한다. 운영자는 본인 센터만 관리하며 공개 변경은 승인 요청을 사용한다.
- 센터 삭제는 승인 후 소프트 삭제다. 운영 중지/재개·콘텐츠 공개·모집/예약 중단·강제 제한을 분리한다. 센터 재개로 개별 제한이 자동 해제되지 않는다.
- MockCenterOperators.js에는 mock-anyang → dev-operator-001만 있다. 산본 소유자는 미지정이며 유지한다. 산본 시설은 ADMIN 직접 관리 경로를 사용한다.

## 서버 필수 재검증

인증된 회원/계정 제한/역할·센터 멤버십, 대상 존재·버전·소프트 삭제·공개 상태, 본인 예약/신청/상담 소유권을 매 요청 확인한다. 요청의 memberId/actorId/role을 신뢰하지 않는다. 번호 기반 조회도 동일하다. 파일의 실제 내용·대상 소유권·공유 참조·삭제 권한과 관리자 사유/감사를 검증한다. 공개 일정에는 회원 이름/연락처/예약 PK를 포함하지 않는다.

일부 core 관리 메서드는 내부/테스트용으로 더 넓은 권한을 허용한다. 서버는 공개 Services 어댑터와 업무 정책을 기준으로 인가를 새로 집행하며 브라우저 저장값·버튼 숨김을 인증으로 간주하지 않는다.
