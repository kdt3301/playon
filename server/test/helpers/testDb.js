import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';
import { createPool } from '../../src/db.js';

// DB 통합 테스트용 임시 데이터베이스(playon_test_<이름>)를 스키마로부터 새로 만듭니다.
// 테스트 파일들이 동시에 실행되므로 파일마다 다른 DB 이름을 씁니다.
// 안전장치: 로컬 Docker MySQL(127.0.0.1/localhost)에서만 실행하고, RDS 등 원격 DB에서는 건너뜁니다.
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost']);

export async function createTestDb(name) {
  if (!/^[a-z0-9_]+$/.test(name)) throw new Error('테스트 DB 이름은 영문 소문자·숫자·밑줄만 사용합니다.');
  const TEST_DB = `playon_test_${name}`;
  const { DB_HOST, DB_PORT, DB_ROOT_PASSWORD } = process.env;
  if (!DB_ROOT_PASSWORD || !LOCAL_HOSTS.has(DB_HOST)) return { skip: '로컬 Docker MySQL 설정(DB_HOST=127.0.0.1, DB_ROOT_PASSWORD)이 없어 DB 테스트를 건너뜁니다.' };

  const port = Number(DB_PORT || 3306);
  let admin;
  try {
    admin = await mysql.createConnection({ host: DB_HOST, port, user: 'root', password: DB_ROOT_PASSWORD, multipleStatements: true });
  } catch {
    return { skip: '로컬 MySQL에 연결할 수 없어 DB 테스트를 건너뜁니다. (npm run db:up 으로 실행)' };
  }
  const schema = readFileSync(new URL('../../db/schema.sql', import.meta.url), 'utf8');
  await admin.query(`DROP DATABASE IF EXISTS ${TEST_DB}`);
  await admin.query(`CREATE DATABASE ${TEST_DB} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
  await admin.query(`USE ${TEST_DB}`);
  await admin.query(schema);
  await admin.end();

  const db = createPool({ host: DB_HOST, port, user: 'root', password: DB_ROOT_PASSWORD, database: TEST_DB, connectionLimit: 5 });
  return { db };
}
