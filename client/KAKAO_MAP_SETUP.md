# 카카오맵 설정 및 확인

1. https://developers.kakao.com 에서 앱을 생성하거나 사용할 앱을 선택합니다.
2. 앱의 [카카오맵] > [사용 설정]에서 상태를 ON으로 설정합니다. 사용 가능 여부와 쿼터 조건은 콘솔을 확인합니다.
3. [앱 설정] > [앱] > [플랫폼 키]에서 JavaScript 키를 선택하고 JavaScript SDK 도메인에 실제 접속 주소를 등록합니다.
   - http://localhost:5173
   - http://127.0.0.1:5173 (이 주소로도 접속할 때 등록)
   - 배포한 경우 실제 HTTPS origin과 사용 중인 포트를 등록합니다. 해시 경로(#/location)는 도메인에 넣지 않습니다.
4. client/.env.example을 참고하여 client/.env.local에 다음을 입력합니다.

   VITE_KAKAO_MAP_KEY=발급받은_JavaScript_키

5. 개발 서버를 재시작합니다. 배포 시에는 환경변수 설정 후 다시 빌드해야 합니다.
6. #/location에서 지도, 연성대학교 기준 주소의 마커, 확대/축소 컨트롤을 확인합니다.

JavaScript 키는 브라우저에 노출되는 공개 SDK 키입니다. 도메인을 제한하고 제공업체의 키 정책을 준수하십시오. REST API 키나 비밀 키를 VITE_*에 넣지 마십시오. .env.local은 기존 *.local 규칙으로 Git에서 제외됩니다.

지도는 services 라이브러리의 Geocoder로 기준 주소를 조회합니다. 좌표를 임의로 하드코딩하지 않습니다. Services/projectLocation.js가 기준 위치를 분리하며, 추후 서버 응답을 해당 화면용 위치 모델로 변환할 수 있습니다. 센터 API 규격은 정하지 않았습니다.

키가 없으면 SDK를 요청하지 않고 기존 안내 UI를 표시합니다. SDK/주소 조회는 각각 15초 시간 초과와 오류/재시도를 처리합니다. 지도 마커/컨트롤/ResizeObserver와 컨테이너는 언마운트 시 정리하며, 로드된 공통 SDK는 재사용합니다. 키를 변경했다면 서버 재시작 후 브라우저도 새로고침하십시오.

헤더는 찾아오시는 길 페이지의 active="center-intro"만 추가하여 센터 소개 활성화를 유지합니다. 헤더 CSS와 라우팅은 변경하지 않았습니다.

검증 범위: 테스트용 SDK로 단일 로딩/실패 재시도/마커 생성/정리 동작을 검사할 수 있습니다. 실제 카카오 지도 표시는 유효한 JavaScript 키와 등록된 도메인으로 브라우저에서 확인해야 합니다.

공식 참고:
- https://apis.map.kakao.com/web/guide/
- https://apis.map.kakao.com/web/sample/addr2coord/
- https://developers.kakao.com/docs/ko/kakaomap/common

이 문서의 지도 설정 내용이 INTEGRATION.md의 이전 '지도 제공업체 미정' 안내를 대체합니다.
