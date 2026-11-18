# PLAYON 프로젝트 작업 규칙

## 프로젝트와 담당 범위
PLAYON은 스포츠센터 통합 예약 플랫폼이며 React + Vite를 사용한다. 이 저장소의 현재 작업 범위는 프론트엔드 UI, 입력 검증, 페이지 연결이다. 서버 및 AWS RDS MySQL 데이터베이스는 별도 팀원이 담당한다.

## 구조와 명명
- src 내부 폴더는 PascalCase, React 컴포넌트 파일은 PascalCase.jsx를 사용한다.
- 페이지는 src/Pages/페이지이름/페이지이름.jsx와 동일한 이름의 CSS로 관리한다.
- 로그인: client/src/Pages/LoginPage/LoginPage.jsx 및 LoginPage.css
- 회원가입: client/src/Pages/SignupPage/SignupPage.jsx 및 SignupPage.css
- 향후 메인 페이지: client/src/Pages/MainPage/MainPage.jsx
- 공통 컴포넌트는 Components, 커스텀 훅은 Hooks, API 경계는 Services, 자산은 Assets에 둔다.
- 커스텀 훅은 use로 시작하는 camelCase, 일반 JavaScript/API 파일은 camelCase를 사용한다.
- App.jsx, App.css, index.css, main.jsx와 public, dist, node_modules 이름은 유지한다. 불필요한 빈 파일을 만들지 않는다.
- 경로 변경 시 모든 import를 수정하고 Windows 대소문자 변경도 확인한다.

## 구현 원칙
- App.jsx는 페이지 연결 및 라우팅을 담당한다.
- 화면 컴포넌트, 전용 스타일, 상태 및 검증 로직을 분리한다. 공통 스타일은 index.css에서 관리한다.
- 기존 로그인의 디자인, 로고, 이미지, 폰트, 배치, 반응형 및 동작을 임의로 변경하지 않는다.
- 새 기능 구현 시 기존 기능을 보존한다. 사용자 요청에 명시된 변경만 적용한다.
- 백엔드 연동은 Services로 분리하고 연결 지점에 TODO를 작성한다. API 주소와 응답 규격을 임의로 확정하지 않는다.
- API 연결 전에는 회원가입 및 중복 확인 성공을 가장하지 않는다. 비밀번호를 localStorage 등 영구 저장소에 저장하지 않는다.
- 수정 전 이 규칙과 관련 파일을 읽고, 수정 후 빌드와 lint를 실행한다. 브라우저에서 확인하지 않은 사항은 확인했다고 보고하지 않는다.
