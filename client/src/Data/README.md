# 센터 찾기 개발 데이터와 인증·위치 연동

현재 센터 찾기에서만 Services/centerDirectoryData.js를 통해 Data/MockCenters.js의 가상 센터 8개를 사용합니다. 공통 centerApi.js는 변경하지 않았으므로 일정/관리자 화면에 가짜 서버 성공 응답이 주입되지 않습니다. 운영 상태, 종목, 소개, 센터명은 전부 테스트용입니다.

## 지리적 기준점 출처
실제 역의 주소와 좌표를 테스트 기준점으로 대응시켰습니다. 해당 역 주소에 가상의 스포츠센터가 입점하거나 운영 중이라는 뜻이 아닙니다. 화면의 카드와 상세 영역에서도 이를 안내합니다.
- 안양 스포츠센터: https://ko.wikipedia.org/wiki/안양역
- 평촌 피트니스 클럽: https://ko.wikipedia.org/wiki/평촌역
- 범계 요가스튜디오: https://ko.wikipedia.org/wiki/범계역
- 산본 배드민턴센터: https://ko.wikipedia.org/wiki/산본역
- 의왕 스포츠파크: https://ko.wikipedia.org/wiki/의왕역
- 광명 멀티짐: https://ko.wikipedia.org/wiki/광명역
- 수원 종합스포츠센터: https://ko.wikipedia.org/wiki/수원역
- 안산 피트니스센터: https://ko.wikipedia.org/wiki/안산역
안양역 기준으로 인근 6곳, 10km 밖 2곳이 포함되어 거리 필터를 비교할 수 있습니다. 실제 사용자의 위치를 안양역으로 대체하는 로직은 없습니다.

## 인증 상태
기존 useSession에서 확인된 user만 위치 토글을 사용할 수 있습니다. 현재 getSession은 API 미연결 상태이므로 실제 앱에서는 회원 전용 토글을 활성화할 수 없습니다. 개발용 로그인 우회나 가짜 회원은 만들지 않았습니다. 로그인/회원가입과 다른 인증 로직은 변경하지 않았습니다.

로그아웃 시 Directory 하위 컴포넌트의 key가 변경되어 검색·위치 상태와 대기 중 위치 콜백이 폐기됩니다. 위치가 필요 없는 전체 센터 검색과 상세 정보는 비로그인 상태에서도 이용할 수 있습니다. 별도 센터 상세 경로가 없어서 카드의 접근 가능한 details/summary로 상세 정보를 펼칩니다.

## 위치 처리
회원이 토글을 켤 때만 브라우저 getCurrentPosition을 호출합니다. 초기값은 OFF이며 허용 전/오류 시 전체 검색 결과를 표시합니다. Haversine 공식(지구 반지름 6371km)으로 직선거리 10km 이하를 선택하고 가까운 순으로 정렬합니다. 검색어는 센터명·지역에 함께 적용합니다. OFF는 위치와 메시지를 초기화하며 뒤늦게 도착한 콜백은 무시합니다.

좌표는 해당 화면의 메모리에만 존재하며 저장소/서버로 전송하지 않습니다. HTTPS 또는 localhost와 브라우저 위치 권한이 필요합니다. 위치 거부·시간 초과·조회 실패를 안내하며, 모바일 세로 스크롤이나 기존 지도를 변경하지 않았습니다.
참고: https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/getCurrentPosition

## 백엔드 연결 시
- Services/centerDirectoryData.js의 개발 데이터 공급을 실제 목록 어댑터로 교체하고 로딩/오류 상태를 연결합니다. URL/HTTP/응답 규격은 백엔드와 협의합니다.
- 화면용 id, name, region, address, latitude, longitude, sports, description, status를 서버 DTO에서 매핑합니다.
- 실제 데이터로 교체할 때 isMock/테스트 기준점 표기를 함께 조정합니다. 가상 상태를 실제 영업 상태로 사용하지 않습니다.
- 기존 getSession을 서버 인증 세션에 연결해야 회원 위치 필터를 실제로 사용할 수 있습니다. 인증 필요한 신청/예약은 서버에서도 검증해야 합니다.
- 브라우저 개발자 도구의 위치 재정의는 인증 서버가 연결된 테스트 환경에서 사용합니다. 위치 허용/거부, ON→OFF, OFF 후 늦은 응답, 로그아웃, 모바일 카드 배치를 브라우저에서 추가 확인해야 합니다.

## 등록 승인 센터 통합 업데이트
현재 센터 찾기는 useCenterApplications를 통해 기존 MockCenters 8개와 APPROVED인 개발용 등록 신청을 함께 표시합니다. Services/centerDirectoryData.js는 공통 저장소의 승인 목록/공개 상세 조회를 재수출합니다. 새 신청은 서버나 브라우저 저장소에 영구 저장하지 않고 메모리에만 유지합니다. 자세한 등록·심사·주소 확인 및 백엔드 인수인계는 client/INTEGRATION.md를 참고하십시오.
