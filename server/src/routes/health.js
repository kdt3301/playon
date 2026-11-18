import { Router } from 'express';

// 서버/DB 상태 확인용. 로드밸런서·배포 헬스체크에 사용합니다.
export function healthRouter({ db }) {
  const router = Router();

  router.get('/', (req, res) => {
    res.json({ status: 'ok' });
  });

  router.get('/db', async (req, res) => {
    try {
      const [rows] = await db.query('SELECT VERSION() AS version, @@session.time_zone AS timeZone');
      res.json({ status: 'ok', mysqlVersion: rows[0].version, timeZone: rows[0].timeZone });
    } catch (error) {
      console.error(`[${req.id}] DB health check failed:`, error.code || error.message);
      res.status(503).json({ error: { code: 'DB_UNAVAILABLE', message: '데이터베이스에 연결할 수 없습니다.', fieldErrors: {}, requestId: req.id } });
    }
  });

  return router;
}
