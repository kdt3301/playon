# PLAYON (`DB_PROJECT_backend`) 워크스페이스 작업 규칙

## 1. 프로젝트 환경 요약
- **프론트엔드 (`client/`)**: React 19 + Vite 8 (기본 포트 `5173`)
- **백엔드 (`server/`)**: Node.js + Express 5 (기본 포트 `4000`)
- **데이터베이스 (MySQL 8.4)**:
  - **로컬 테스트 DB**: Docker 컨테이너 `playon-mysql` (포트 `3307`, `server/db/schema.sql` 및 `server/db/seed.sql` 기반)
  - **팀 공용 스테이징 DB**: AWS RDS `database-center-1...` (포트 `3306`)

---

## 2. 필수 작업 규칙 (모든 작업 시 자동 준수)

### 규칙 1. SQL 원본 파일 직접 읽기로 구조·데이터 파악 (불필요한 DB 조회 금지)
- 로컬 Docker DB는 `server/db/schema.sql`과 `server/db/seed.sql`을 기반으로 구축되어 있으므로, 테이블 구조·컬럼·제약조건·초기 더미 데이터를 확인할 때는 **`docker exec`나 `mysql` 터미널 명령어로 DB를 조회하지 말고 `server/db/schema.sql` 및 `server/db/seed.sql` 파일을 직접 읽어서 파악**한다.

### 규칙 2. SQL 원본 파일 우선 반영
- 테이블·컬럼·제약조건·초기 데이터 수정이 필요한 경우, 임시 쿼리만 실행하지 않고 반드시 `server/db/schema.sql`과 `server/db/seed.sql` 원본 파일에 먼저 반영한다.

### 규칙 3. SQL 파일 수정 시에만 로컬 Docker DB 삭제·재구축
- 단순 구조 확인용 `docker` 명령은 실행하지 않는다.
- 실제로 `schema.sql`이나 `seed.sql` 파일을 수정해 반영·검증이 필요할 때만 **로컬 Docker DB(`playon-mysql`, 포트 `3307`)를 과감히 삭제·초기화한 뒤 처음부터 다시 올려** 에러 없이 생성·적재되는지 끝까지 검증한다.

### 규칙 4. 팀 공용 AWS RDS 변경·동기화 및 이력 관리
- AWS RDS(`database-center-1...`, 포트 `3306`)의 스키마·데이터 변경(수정·삭제·초기화·재적재 포함)이 필요한 경우, 먼저 `server/db/schema.sql`, `server/db/seeds/*.sql`(및 필요 시 `server/db/migrations/*.sql`) SQL 원본 파일에 변경 사항을 반영한 뒤 RDS에 적용한다.
- RDS에 수행한 모든 변경 내역과 검증 결과는 반드시 `SERVER_PLAN.md`에 기록하고, 최신 작업 결과를 `GEMINI_REPORT.md`에 상세히 보고한다.

### 규칙 5. `CLIENT_PLAN.md` & `SERVER_PLAN.md` 자동 현행화
- 프론트엔드(`client/`) 관련 작업을 수행하면 루트의 `CLIENT_PLAN.md`에, 백엔드·DB(`server/`) 관련 작업을 수행하면 루트의 `SERVER_PLAN.md`에 완료 항목과 진행 이력을 반드시 업데이트한다.

### 규칙 6. `GEMINI_REPORT.md` 덮어쓰기 보고
- 모든 작업이 끝날 때마다 루트의 `GEMINI_REPORT.md` 기존 내용을 전부 지우고, 방금 수행한 최신 작업 결과만 새로 덮어쓰기로 작성한다.