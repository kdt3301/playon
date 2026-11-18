# PLAYON 백엔드 (server)

Express 5 + MySQL 8 API 서버입니다. 프론트(`../client`)와 별개로 실행합니다.

## 처음 실행하기

필요한 것: Node.js 22.12 이상(팀 기준 24), Docker Desktop

```bash
cd server
cp .env.example .env     # 값 채우기: DB_PASSWORD, DB_ROOT_PASSWORD (아무 값이나 직접 정하기)
npm install
npm run db:up            # 로컬 MySQL 실행 + db/schema.sql 자동 적용 (최초 1회)
npm run dev              # http://localhost:4000 (파일 저장 시 자동 재시작)
```

확인:
- `GET http://localhost:4000/api/health` → `{"status":"ok"}`
- `GET http://localhost:4000/api/health/db` → MySQL 버전과 시간대(`+00:00`)

## 명령어

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 (자동 재시작) |
| `npm start` | 일반 실행 |
| `npm test` | 테스트 (DB 없이 실행) |
| `npm run db:up` / `db:down` | 로컬 MySQL 시작 / 중지 (데이터 유지) |
| `npm run db:reset` | 로컬 DB **데이터 전부 삭제** 후 스키마 다시 적용 |

## 폴더 구조

```
server/
├─ db/schema.sql        DB 스키마 (playon_schema_v2, MySQL 8.0 검증 완료)
├─ src/
│  ├─ server.js         실행 진입점 (포트 열기, 종료 처리)
│  ├─ app.js            Express 앱 구성 (보안 헤더, CORS, 라우터)
│  ├─ config.js         환경변수 읽기·검증
│  ├─ db.js             MySQL 연결 풀, 트랜잭션 헬퍼
│  ├─ errors.js         API 명세 공통 오류 형식
│  └─ routes/           API 라우터 (기능별 파일)
└─ test/                node --test 테스트
```

## 공통 규칙

- 오류 응답은 API 명세 형식: `{"error":{"code","message","fieldErrors","requestId"}}`
- DB 시각은 모두 UTC, 업무 날짜(DATE)는 한국 날짜 문자열 `YYYY-MM-DD`
- 금액(DECIMAL)은 문자열로 받아 정밀도 손실을 막음
- 요청 본문의 userId/role은 신뢰하지 않고 인증 세션에서 꺼내 씀
- 비밀번호·토큰·원본 DB 오류는 응답과 로그에 노출하지 않음

## AWS RDS로 바꿀 때

`.env`만 바꾸면 됩니다.

```
DB_HOST=<RDS 엔드포인트>
DB_PORT=3306
DB_USER=<앱 전용 계정>
DB_PASSWORD=<비밀번호>
DB_SSL_CA=./certs/global-bundle.pem   # https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem
```

RDS에는 `db/schema.sql`을 한 번 실행해서 테이블을 만듭니다. 파라미터 그룹 설정은 스키마 파일 상단 주석을 참고하세요.

## 진행 상황

- [x] 0단계: 서버 뼈대, 로컬 DB, 헬스체크, 오류 형식
- [ ] 1단계: 인증·회원 (API-01 ~ 13)
- [ ] 2단계 이후: `../PLAYON_INTEGRATION_CHECKLIST.md` 순서대로
