import mysql from 'mysql2/promise';

// MySQL 연결 풀. 모든 DATETIME은 UTC로 저장/조회합니다(스키마 규칙).
export function createPool(dbConfig) {
  const pool = mysql.createPool({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    database: dbConfig.database,
    connectionLimit: dbConfig.connectionLimit,
    ssl: dbConfig.ssl,
    charset: 'utf8mb4_0900_ai_ci',
    timezone: 'Z',
    dateStrings: ['DATE'], // DATE(업무 날짜)는 'YYYY-MM-DD' 문자열 그대로, DATETIME은 Date 객체
    decimalNumbers: false, // 금액 DECIMAL은 문자열로 받아 정밀도 손실 방지
    waitForConnections: true,
    enableKeepAlive: true,
  });
  // 커넥션마다 세션 시간대를 UTC로 고정
  pool.pool.on('connection', connection => {
    connection.query("SET time_zone = '+00:00'");
  });
  return pool;
}

// 트랜잭션 헬퍼: fn 안에서 오류가 나면 롤백합니다.
export async function withTransaction(pool, fn) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await fn(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}
