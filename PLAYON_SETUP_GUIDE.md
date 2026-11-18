# PLAYON 설치·실행 안내

2026-11-16 검증 환경: Windows PowerShell, Node.js v24.22.1, npm 11.19.1, 설치된 Vite 8.3.8. Vite engines는 ^20.19.0 || >=22.12.0이다. 재현에는 검사와 같은 Node 24.22.1을 우선 사용하고 팀 버전은 별도 확정한다. 패키지 범위/잠금은 client/package.json 및 package-lock.json이 기준이다.

[인수인계](PLAYON_BACKEND_HANDOFF.md) · [체크리스트](PLAYON_INTEGRATION_CHECKLIST.md)

## 코드 받기와 설치

이번 폴더는 루트/client 모두 .git이 없고 원격 URL·브랜치·커밋·배포 상태를 확인하지 못했다. 팀이 실제 GitHub URL과 전달 커밋을 지정해야 한다. 임의 주소를 만들거나 push하지 않았다.

~~~powershell
git clone <팀에서 확인한 실제 저장소 URL>
Set-Location <복제한 프로젝트 폴더>/client
npm.cmd ci
~~~

macOS/Linux에서는 npm.cmd 대신 npm을 사용한다. 이번 검수는 기존 node_modules에서 실행했으며 신규 설치/npm ci 자체는 재실행하지 않았다. 루트에는 package.json이 없으므로 **client에서** 모든 명령을 실행한다.

## 실행과 검사

~~~powershell
npm.cmd run dev -- --port 5173 --strictPort
npm.cmd run lint
node --test
npm.cmd run build
npm.cmd run preview -- --port 4173 --strictPort
~~~

- npm test 스크립트는 없다. Node 내장 실행기로 node --test를 사용한다. 현재 39개 .test.js 파일, 하위 검사를 포함해 166개가 실행됐다.
- vite.config.js는 React 플러그인만 설정한다. server.port/proxy/백엔드 Base URL은 없다. 기존 개발 서버 주소는 localhost:5173이었으나 옵션 없는 Vite는 점유 시 다른 포트를 고를 수 있다. 콘솔 URL을 우선 확인한다. strictPort는 안내용 실행 옵션이며 기존 설정을 변경하지 않았다.
- 화면 해시: #/login, #/main, #/centers, #/programs, #/facilities, #/schedules, #/mypage, #/operator, #/admin. React Router 없이 hashchange/useSyncExternalStore로 라우팅한다. #/location은 센터 소개 location 탭으로 호환된다.
- production은 Mock 계정 진입과 데이터 관리 기능이 제한된다. 빌드 성공을 실제 서버 인증·업무 기능 통과로 해석하지 않는다.

## 환경변수

client/.env.example에는 사용하는 변수명·설명과 빈 값만 있다. 필요하면 client/.env.local로 복사하여 로컬에서 입력한다. 실제 키는 문서/로그/커밋에 복사하지 않는다. client/.gitignore의 *.local이 .env.local을 제외한다.

| 변수 | 실제 사용 위치 | 용도 |
|---|---|---|
| VITE_KAKAO_MAP_KEY | Components/KakaoMap/KakaoMap.jsx, Services/centerAddressApi.js | 카카오 JavaScript SDK 키. 비밀키/REST/admin key 금지 |
| VITE_ENABLE_CENTER_REVIEW_TOOLS | App.jsx, Services/centerApplicationApi.js | 별도 DEV 심사 도구 기본 false, 일반 관리자 심사와 별개 |

현재 코드가 읽는 지도 키 이름은 VITE_KAKAO_MAP_KEY다. 유사한 VITE_KAKAO_MAP_APP_KEY를 임의 사용하지 않는다. env 변경 후 Vite를 재시작한다. Vite 클라이언트 변수는 노출되므로 서버 비밀값을 넣지 않는다.

### 지도

카카오 개발자 콘솔의 Maps API 설정, JavaScript 키, 실제 origin(예: http://localhost:5173) 도메인 등록을 확인한다. [기존 카카오 안내](client/KAKAO_MAP_SETUP.md)를 함께 본다. 키가 없으면 안내 UI, 실패면 재시도를 제공한다. SDK 공유 Promise, 주소 좌표 확인을 재사용한다. 실제 외부 지도/콘솔/위치 권한은 이번 검수에서 확인하지 않았다.

### API Base URL과 CORS

현재 플랫폼 fetch/axios HTTP 클라이언트 및 VITE_API_BASE_URL은 없다. API 문서 /api/v1 경로는 제안이다. 계약 합의 후 Services의 단일 HTTP 어댑터와 공개 Base URL 변수 또는 개발 프록시를 추가한다. VITE_API_BASE_URL은 향후 변수명 예시이며 현재 소비되지 않는다.

origin이 다르면 서버 CORS 허용 origin/메서드/헤더/credentials를 인증 방식과 함께 결정한다. 쿠키 방식이면 SameSite/Secure/CSRF도 검토한다. 와일드카드 허용으로 인증 문제를 우회하지 않는다. localhost와 127.0.0.1, 5173과 5191은 저장소/지도 도메인이 다를 수 있다.

## Mock 저장소와 이미지

세 계정 선택은 DEV 화면 테스트이며 실제 비밀번호 인증이 아니다. 데이터 표는 HANDOFF 문서에 있다. 기존 localStorage/IndexedDB를 지워서 문제를 해결하지 않는다. QA는 승인된 격리 출처나 임시 인스턴스를 사용한다.

- 프로그램/시설 Blob은 IndexedDB playon-dev-media/images, imageId는 localStorage 메타데이터다. Blob URL은 재시작 때 복원한다. IndexedDB 차단 시 메모리 모드이며 새로고침 보존이 제한된다.
- 공지/센터 신청 업로드 이미지는 현재 메모리 URL로 새로고침 복원이 없다. 서버 업로드와 영구 URL로 교체한다.
- Assets/CenterMaps의 8개 PNG, 배너 4장, PLAYON 로고는 번들 자산이다. 다른 센터의 위치 이미지를 대체하지 않는다.
- 기존 번호 없는 기록에는 승인된 표시번호 보완이 수행될 수 있다. ID·취소·이미지를 초기화하지 않으며 생성일 미확인 건은 L 번호를 사용한다.

## 배포·인계 전

- [ ] 실제 GitHub URL/브랜치/커밋과 문서 버전 확인
- [ ] package-lock/src/Assets 포함, node_modules/dist/실제 .env.local 제외
- [ ] 별도 깨끗한 폴더에서 npm ci 재현
- [ ] 팀원 PC에서 lint / node --test / build
- [ ] 지도 도메인/포트 확인, 비밀값은 공유하지 않음
- [ ] 인증·API/DB 계약 확정 후 통합 체크리스트 진행
