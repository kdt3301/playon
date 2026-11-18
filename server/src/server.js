import { loadConfig } from './config.js';
import { createPool } from './db.js';
import { createApp } from './app.js';

const config = loadConfig();
const db = createPool(config.db);
const app = createApp({ db, clientOrigins: config.clientOrigins });

const server = app.listen(config.port, () => {
  console.log(`PLAYON API 서버 실행: http://localhost:${config.port} (${config.nodeEnv})`);
  console.log(`DB: ${config.db.host}:${config.db.port}/${config.db.database}`);
});

// 종료 시 진행 중인 요청을 마치고 DB 연결을 닫습니다.
async function shutdown(signal) {
  console.log(`${signal} 수신, 서버를 종료합니다.`);
  server.close(async () => {
    await db.end().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
