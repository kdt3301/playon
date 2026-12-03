import { koreaToday } from './programs/rules.js';

// 사용자에게 보여 주는 예약번호 발급: C(수강)·F(시설)·S(상담) - 한국 날짜 - 일련번호
// 예) C-20261118-0001
// display_number_sequence 테이블의 (종류, 날짜) 행을 1 증가시키고 그 값을 받아 옵니다.
// INSERT ... ON DUPLICATE KEY UPDATE 는 해당 행을 잠그므로, 동시에 신청해도 같은 번호가 나오지 않습니다.
// 반드시 신청/예약 INSERT 와 같은 트랜잭션(connection) 안에서 호출해야 합니다 (실패하면 번호도 함께 롤백).
export async function allocateDisplayNumber(connection, kind, now = new Date()) {
  if (!['C', 'F', 'S'].includes(kind)) throw new Error(`잘못된 번호 종류: ${kind}`);
  const day = koreaToday(now);
  await connection.query(
    `INSERT INTO display_number_sequence (kind, business_day, current_value)
     VALUES (?, ?, LAST_INSERT_ID(1))
     ON DUPLICATE KEY UPDATE current_value = LAST_INSERT_ID(current_value + 1)`,
    [kind, day],
  );
  const [[{ value }]] = await connection.query('SELECT LAST_INSERT_ID() AS value');
  return `${kind}-${day.replaceAll('-', '')}-${String(value).padStart(4, '0')}`;
}
