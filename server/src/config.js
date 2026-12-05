import { readFileSync } from 'node:fs';

// 환경변수를 한곳에서 읽고 검증합니다. 비밀번호 등 값은 로그에 출력하지 않습니다.
function required(name, env) {
  const value = env[name];
  if (value === undefined || value === '') throw new Error(`환경변수 ${name}이(가) 설정되지 않았습니다. server/.env.example을 참고하세요.`);
  return value;
}

function toPort(name, value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`환경변수 ${name}의 포트 값이 올바르지 않습니다.`);
  return port;
}

export function loadConfig(env = process.env) {
  const sslCaPath = env.DB_SSL_CA || '';
  const nodeEnv = env.NODE_ENV || 'development';
  // 소셜 로그인 후 돌려보낼 프론트 주소 (해시 라우팅: CLIENT_URL/#/main 등)
  const clientUrl = (env.CLIENT_URL || 'http://localhost:5173').trim().replace(/\/+$/, '');
  // 쉼표로 여러 개 지정 가능. 예: http://localhost:5173,http://15.165.63.140,https://playon.example.com
  const rawOrigins = (env.CLIENT_ORIGIN || clientUrl || 'http://localhost:5173')
    .split(',')
    .map(s => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const clientOrigins = [...new Set([...rawOrigins, clientUrl].filter(Boolean))];
  // HTTP(예: EC2 IP 배포) 환경에서 브라우저가 쿠키를 거부하지 않도록 CLIENT_URL이 https://일 때만 secure: true
  const cookieSecure = clientUrl.toLowerCase().startsWith('https://');
  return Object.freeze({
    nodeEnv,
    isProduction: nodeEnv === 'production',
    cookieSecure,
    port: toPort('PORT', env.PORT || '4000'),
    // 세션: 브라우저를 닫으면 끝나는 쿠키 + 서버 유휴 만료(분)
    sessionIdleMinutes: Number(env.SESSION_IDLE_MINUTES || 120),
    // 회원가입 시 기록하는 약관/개인정보 동의 문서 버전
    termsVersion: env.TERMS_VERSION || '2026-11-01',
    clientOrigins,
    clientUrl,
    // 서명 쿠키(OAuth state, 소셜 가입 대기 정보) 위변조 방지용 비밀 값
    cookieSecret: required('COOKIE_SECRET', env),
    // 비밀번호 재설정 메일 (SMTP). SMTP_HOST 가 비어 있으면 메일 대신 서버 콘솔에 링크를 출력합니다 (개발·시연용)
    mail: Object.freeze({
      host: env.SMTP_HOST || '', port: Number(env.SMTP_PORT || 587), secure: env.SMTP_SECURE === 'true',
      user: env.SMTP_USER || '', pass: env.SMTP_PASS || '', from: env.MAIL_FROM || env.SMTP_USER || '',
    }),
    // 재설정 링크 유효 시간(분). 사용자 결정: 30분
    passwordResetMinutes: Number(env.PASSWORD_RESET_MINUTES || 30),
    social: Object.freeze({
      kakao: Object.freeze({
        clientId: (env.KAKAO_REST_API_KEY || '').trim(),
        clientSecret: (env.KAKAO_CLIENT_SECRET || '').trim(),
        redirectUri: (env.KAKAO_REDIRECT_URI || '').trim(),
      }),
      google: Object.freeze({
        clientId: (env.GOOGLE_CLIENT_ID || '').trim(),
        clientSecret: (env.GOOGLE_CLIENT_SECRET || '').trim(),
        redirectUri: (env.GOOGLE_REDIRECT_URI || '').trim(),
      }),
    }),
    gemini: Object.freeze({
      apiKey: (env.GEMINI_API_KEY || '').trim(),
      model: (env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite',
      useVertexAi: env.GEMINI_USE_VERTEXAI === 'true',
    }),
    db: Object.freeze({
      host: required('DB_HOST', env),
      port: toPort('DB_PORT', env.DB_PORT || '3306'),
      user: required('DB_USER', env),
      password: required('DB_PASSWORD', env),
      database: env.DB_NAME || 'playon',
      connectionLimit: Number(env.DB_POOL_SIZE || 10),
      // AWS RDS: https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem 을 받아 경로를 지정
      ssl: sslCaPath ? { ca: readFileSync(sslCaPath, 'utf8'), rejectUnauthorized: true } : undefined,
    }),
  });
}
