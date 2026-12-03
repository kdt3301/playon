import { randomUUID } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { errorHandler, notFoundHandler } from './errors.js';
import { healthRouter } from './routes/health.js';
import { authRouter } from './routes/auth.js';
import { meRouter } from './routes/me.js';
import { socialRouter } from './routes/social.js';
import { centersRouter } from './routes/centers.js';
import { programsRouter } from './routes/programs.js';
import { enrollmentsRouter } from './routes/enrollments.js';
import { facilitiesRouter } from './routes/facilities.js';
import { consultationsRouter } from './routes/consultations.js';
import { governanceRouter } from './routes/governance.js';
import { noticesRouter } from './routes/notices.js';
import { imagesRouter } from './routes/images.js';
import { inquiriesRouter } from './routes/inquiries.js';
import { centerSchedulesRouter } from './routes/centerSchedules.js';
import { centerDiscountsRouter } from './routes/centerDiscounts.js';
import { centerAiRouter } from './routes/centerAi.js';
import { createSocialClient } from './auth/social/providers.js';
import { createMailer } from './auth/mailer.js';
import { passwordResetRouter } from './routes/passwordReset.js';
import { checkOrigin, guardGuestWrites, loadSession } from './auth/middleware.js';

const DEFAULT_CONFIG = {
  clientOrigins: ['http://localhost:5173'],
  isProduction: false,
  sessionIdleMinutes: 120,
  termsVersion: '2026-11-01',
  clientUrl: 'http://localhost:5173',
  cookieSecret: 'test-only-cookie-secret',
  social: {},
  mail: {},
  gemini: { apiKey: '', model: 'gemini-3.5-flash-lite', useVertexAi: false },
  passwordResetMinutes: 30,
};

// 앱 생성과 서버 실행(server.js)을 분리해 테스트에서 DB를 주입할 수 있게 합니다.
export function createApp({ db, config: overrides = {}, rateLimits, social, mailer, aiParser, aiRecommender, aiScheduler } = {}) {
  const merged = { ...DEFAULT_CONFIG, ...overrides };
  const clientUrl = String(merged.clientUrl || 'http://localhost:5173').trim().replace(/\/+$/, '');
  const config = {
    ...merged,
    clientUrl,
    cookieSecure: overrides.cookieSecure !== undefined
      ? Boolean(overrides.cookieSecure)
      : clientUrl.toLowerCase().startsWith('https://'),
  };
  const mailSender = mailer || createMailer(config.mail); // 테스트에서는 가짜 메일 발송기를 주입
  const socialClient = social || createSocialClient({ settings: config.social });
  const app = express();

  app.set('trust proxy', 1); // Nginx 리버스 프록시 뒤에서 실제 클라이언트 IP 인식
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      // 같은 출처 요청·서버 간 호출(origin 없음)은 허용, 브라우저는 등록된 프론트 주소만 허용
      callback(null, !origin || config.clientOrigins.includes(origin));
    },
    credentials: true, // 세션 쿠키를 주고받기 위해 필요
  }));
  app.use((req, res, next) => {
    req.id = randomUUID();
    res.setHeader('X-Request-Id', req.id);
    next();
  });
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser(config.cookieSecret)); // 서명 쿠키(signed) 검증용 비밀 값

  app.use('/api/health', healthRouter({ db }));

  const api = express.Router();
  api.use(checkOrigin(config.clientOrigins));
  api.use(loadSession({ db, idleMinutes: config.sessionIdleMinutes }));
  api.use(guardGuestWrites);
  api.use('/auth/social', socialRouter({ db, config, social: socialClient, rateLimits }));
  api.use('/auth/password-reset', passwordResetRouter({ db, config, mailer: mailSender, rateLimits }));
  api.use('/auth', authRouter({ db, config, rateLimits }));
  api.use('/me', meRouter({ db }));
  api.use(centersRouter({ db }));
  api.use(programsRouter({ db }));
  api.use(enrollmentsRouter({ db }));
  api.use(facilitiesRouter({ db }));
  api.use(consultationsRouter({ db }));
  api.use(governanceRouter({ db }));
  api.use(noticesRouter({ db }));
  api.use(imagesRouter({ db }));
  api.use(inquiriesRouter({ db }));
  api.use(centerSchedulesRouter({ db }));
  api.use(centerDiscountsRouter({ db }));
  api.use(centerAiRouter({ db, config, aiParser, aiRecommender, aiScheduler }));
  app.use('/api/v1', api);

  // /api/centers/:centerId/(schedules|discounts|ai) 및 /api/ai/* 단축 경로도 동일 미들웨어로 호환 지원
  const apiCompat = express.Router();
  apiCompat.use(checkOrigin(config.clientOrigins));
  apiCompat.use(loadSession({ db, idleMinutes: config.sessionIdleMinutes }));
  apiCompat.use(guardGuestWrites);
  apiCompat.use(centerSchedulesRouter({ db }));
  apiCompat.use(centerDiscountsRouter({ db }));
  apiCompat.use(centerAiRouter({ db, config, aiParser, aiRecommender, aiScheduler }));
  app.use('/api', apiCompat);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
