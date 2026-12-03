import { loadConfig } from './config.js';
import { createPool } from './db.js';
import { createApp } from './app.js';
import { startGuestCleanupScheduler } from './services/guestCleanupService.js';

const config = loadConfig();
const db = createPool(config.db);
const app = createApp({ db, config });
const guestCleanupScheduler = startGuestCleanupScheduler(db, {
  intervalMinutes: 15,
  maxAgeMinutes: 60,
});

const server = app.listen(config.port, () => {
  console.log(`PLAYON API 서버 실행: http://localhost:${config.port} (${config.nodeEnv})`);
  console.log(`DB: ${config.db.host}:${config.db.port}/${config.db.database}`);
});

// 종료 시 스케줄러를 멈추고 진행 중인 요청을 마친 뒤 DB 연결을 닫습니다.
async function shutdown(signal) {
  console.log(`${signal} 수신, 서버를 종료합니다.`);
  guestCleanupScheduler.stop();
  server.close(async () => {
    await db.end().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
