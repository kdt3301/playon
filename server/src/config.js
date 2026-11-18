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
  return Object.freeze({
    nodeEnv: env.NODE_ENV || 'development',
    port: toPort('PORT', env.PORT || '4000'),
    // 쉼표로 여러 개 지정 가능. 예: http://localhost:5173,https://playon.example.com
    clientOrigins: (env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map(s => s.trim()).filter(Boolean),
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
