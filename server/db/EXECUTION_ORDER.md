# PLAYON 데이터베이스 실행 순서 (`server/db/EXECUTION_ORDER.md`)

`server/db/schema.sql`과 `server/db/seeds/*.sql`은 특정 DB명(`USE playon;`)을 하드코딩하지 않으므로, **대상 데이터베이스를 먼저 생성·선택한 뒤** 아래 순서대로 실행합니다.  
모든 시드 파일은 `INSERT IGNORE` 기반으로 작성되어 재실행해도 중복 오류가 발생하지 않습니다.

---

## 1. 실행 순서

| 순서 | 파일 경로 | 내용 |
|---|---|---|
| 1 | `server/db/schema.sql` | 전체 29개 테이블·인덱스·FK·CHECK 제약조건 생성 |
| 2 | `server/db/seeds/00_seed_base.sql` | 데모 계정 3명(`demo-admin`, `demo-operator`, `demo-member`) 및 전역 공지 3건 |
| 3 | `server/db/seeds/01_seed_seoul_central.sql` | 서울 도심권 — 종로(4)·용산(5)·중구(6) 총 15곳 |
| 4 | `server/db/seeds/02_seed_seoul_gdc.sql` | 서울 남서권 — 금천(6)·동작(7)·관악(6) 총 19곳 |
| 5 | `server/db/seeds/03_seed_seoul_northeast1.sql` | 서울 동북1권 — 강북(5)·성북(5)·동대문(5)·성동(6) 총 21곳 |
| 6 | `server/db/seeds/04_seed_seoul_northeast2.sql` | 서울 동북2권 — 노원(7)·중랑(5)·광진(6)·도봉(5) 총 23곳 |
| 7 | `server/db/seeds/05_seed_seoul_northwest.sql` | 서울 서북권 — 마포(6)·서대문(5)·은평(6) 총 17곳 |
| 8 | `server/db/seeds/06_seed_seoul_southeast.sql` | 서울 동남권 — 서초(6)·강남(7)·송파(5)·강동(7) 총 25곳 |
| 9 | `server/db/seeds/07_seed_seoul_southwest.sql` | 서울 서남권 — 영등포(10)·강서(6)·양천(7)·구로(11) 총 34곳 *(시연용 빈 센터 `seed-gr-10`, `seed-gr-11` 포함)* |
| 10 | `server/db/seeds/08_seed_anyang.sql` | 경기도 안양시(안양도시공사) 총 7곳 |

> **적재 합계**: 데모 계정 3명 · 전역 공지 3건 · **체육센터 161곳**(서울 25개 구 154곳 + 안양시 7곳) · 대관 시설 358개 · 강좌 프로그램 395개 · 센터 공식 일정 1,622건 · 할인·혜택 795건 (샘플 이용기록 없음)

---

## 2. 한 번에 실행하는 명령어

### A. Docker Compose 최초 자동 초기화 (로컬 개발 권장)
`server/docker-compose.yml`에 위 10개 파일이 순서대로 마운트되어 있어, 빈 볼륨으로 컨테이너를 처음 기동하면 자동 적용됩니다.

```bash
cd server
npm run db:up
```

### B. Windows PowerShell — 로컬 Docker MySQL(`playon-mysql`)에 일괄 적용
> `<DB_NAME>`을 실제 대상 DB명(예: `playon` 또는 임시 검증용 DB명)으로 바꿔 실행하세요.

```powershell
$db = "<DB_NAME>"
$pw = "<DB_ROOT_PASSWORD>"
docker exec playon-mysql mysql -uroot -p$pw -e "CREATE DATABASE IF NOT EXISTS $db CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
@(
  "server/db/schema.sql",
  "server/db/seeds/00_seed_base.sql",
  "server/db/seeds/01_seed_seoul_central.sql",
  "server/db/seeds/02_seed_seoul_gdc.sql",
  "server/db/seeds/03_seed_seoul_northeast1.sql",
  "server/db/seeds/04_seed_seoul_northeast2.sql",
  "server/db/seeds/05_seed_seoul_northwest.sql",
  "server/db/seeds/06_seed_seoul_southeast.sql",
  "server/db/seeds/07_seed_seoul_southwest.sql",
  "server/db/seeds/08_seed_anyang.sql"
) | ForEach-Object {
  Get-Content -Raw -Encoding UTF8 $_ | docker exec -i playon-mysql mysql -uroot -p$pw --default-character-set=utf8mb4 $db
}
```

### C. macOS / Linux Bash — MySQL CLI 일괄 적용

```bash
DB_NAME="<DB_NAME>"
for f in server/db/schema.sql server/db/seeds/*.sql; do
  mysql -h 127.0.0.1 -P 3307 -u root -p --default-character-set=utf8mb4 "$DB_NAME" < "$f"
done
```
