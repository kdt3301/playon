import { randomUUID } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './errors.js';
import { healthRouter } from './routes/health.js';

// 앱 생성과 서버 실행(server.js)을 분리해 테스트에서 가짜 DB를 주입할 수 있게 합니다.
export function createApp({ db, clientOrigins = ['http://localhost:5173'] }) {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      // 같은 출처 요청·서버 간 호출(origin 없음)은 허용, 브라우저는 등록된 프론트 주소만 허용
      callback(null, !origin || clientOrigins.includes(origin));
    },
    credentials: true, // 쿠키 세션/리프레시 토큰을 쓸 수 있도록
  }));
  app.use((req, res, next) => {
    req.id = randomUUID();
    res.setHeader('X-Request-Id', req.id);
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/health', healthRouter({ db }));
  // TODO(1단계): app.use('/api/auth', authRouter({ db }));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
