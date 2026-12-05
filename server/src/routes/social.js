import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { withTransaction } from '../db.js';
import { errors, HttpError } from '../errors.js';
import { isSecureCookie, startLoginSession } from '../auth/sessions.js';
import { providerLabel, SOCIAL_PROVIDERS } from '../auth/social/providers.js';
import { limiter } from './auth.js';

// 카카오·구글 로그인 (API-11 확장)
//   GET  /auth/social/:provider/start     → 카카오/구글 로그인 페이지로 이동
//   POST /auth/social/:provider/start     → { authorizationUrl } (프론트가 직접 이동할 때)
//   GET  /auth/social/:provider/callback  → 기존 회원은 로그인, 처음 온 사람은 가입 후 로그인 → 프론트 #/main
//
// 정책
// - 별도 약관 동의 화면 없음: 로그인 화면의 안내 문구("카카오/구글로 시작하면 이용약관·개인정보 처리방침에
//   동의한 것으로 봅니다")를 보고 시작한 것으로 간주하여, 가입할 때 약관 동의 기록을 함께 저장합니다.
// - 이메일만 같다고 계정을 합치지 않습니다. 이미 다른 방법(이메일/다른 소셜)으로 가입된 이메일이면 막고 안내합니다.

const STATE_COOKIE = 'playon_oauth';
const COOKIE_PATH = '/api/v1/auth/social';
const TEN_MINUTES = 10 * 60 * 1000;

export function socialRouter({ db, config, social, rateLimits = {} }) {
  const router = Router();
  const socialLimit = limiter(rateLimits.social || { windowMinutes: 15, limit: 200 });
  const stateCookie = { httpOnly: true, sameSite: 'lax', secure: isSecureCookie(config), path: COOKIE_PATH, signed: true, maxAge: TEN_MINUTES };

  // 프론트(해시 라우팅)로 돌려보내기. 예: http://localhost:5173/#/login?socialError=CANCELLED
  function toClient(res, hashPath, params = {}) {
    const query = new URLSearchParams(params).toString();
    res.redirect(302, `${config.clientUrl}/#${hashPath}${query ? `?${query}` : ''}`);
  }
  const fail = (res, code, extra = {}) => toClient(res, '/login', { socialError: code, ...extra });

  function requireProvider(req) {
    const { provider } = req.params;
    if (!SOCIAL_PROVIDERS.includes(provider)) throw errors.notFound('지원하지 않는 로그인 방식입니다.');
    if (!social.isConfigured(provider)) throw new HttpError(503, 'SOCIAL_NOT_CONFIGURED', `${providerLabel(provider)} 로그인 설정이 되어 있지 않습니다.`);
    return provider;
  }

  function begin(req, res) {
    const provider = requireProvider(req);
    const { authorizationUrl, state, codeVerifier } = social.begin(provider);
    res.cookie(STATE_COOKIE, { provider, state, codeVerifier }, stateCookie);
    return authorizationUrl;
  }

  async function findLinkedUser(provider, providerUserId) {
    const [rows] = await db.execute(
      `SELECT u.id, u.account_status, u.deleted_at
         FROM user_social_account sa
         JOIN \`user\` u ON u.id = sa.user_id
        WHERE sa.provider = ? AND sa.provider_user_id = ?`,
      [provider.toUpperCase(), providerUserId],
    );
    return rows[0] || null;
  }

  // 이 이메일이 이미 어떤 방법으로 가입돼 있는지 (password / kakao / google)
  async function existingSignupMethod(email) {
    const [rows] = await db.execute(
      `SELECT u.password_hash IS NOT NULL AS has_password,
              GROUP_CONCAT(LOWER(sa.provider)) AS providers
         FROM \`user\` u
         LEFT JOIN user_social_account sa ON sa.user_id = u.id
        WHERE u.email = ?
        GROUP BY u.id, u.password_hash`,
      [email],
    );
    if (!rows.length) return null;
    return rows[0].has_password ? 'password' : (rows[0].providers || 'password').split(',')[0];
  }

  // 처음 온 사람: 회원 + 소셜 계정 + 약관 동의(로그인 화면 안내 문구 기준)를 한 트랜잭션으로 저장
  async function signUp(provider, profile, email) {
    const userId = randomUUID();
    const name = (profile.name || '회원').trim().slice(0, 50) || '회원';
    await withTransaction(db, async connection => {
      await connection.execute(
        `INSERT INTO \`user\` (id, display_name, email, email_verified_at, role)
         VALUES (?, ?, ?, NOW(3), 'USER')`,
        [userId, name, email],
      );
      await connection.execute(
        `INSERT INTO user_social_account (id, user_id, provider, provider_user_id, provider_email)
         VALUES (?, ?, ?, ?, ?)`,
        [randomUUID(), userId, provider.toUpperCase(), profile.providerUserId, email],
      );
      await connection.execute(
        `INSERT INTO user_consent (user_id, consent_type, consent_version)
         VALUES (?, 'TERMS', ?), (?, 'PRIVACY', ?)`,
        [userId, config.termsVersion, userId, config.termsVersion],
      );
    });
    return userId;
  }

  router.get('/:provider/start', socialLimit, (req, res) => {
    res.redirect(302, begin(req, res));
  });

  router.post('/:provider/start', socialLimit, (req, res) => {
    res.json({ authorizationUrl: begin(req, res) });
  });

  router.get('/:provider/callback', socialLimit, async (req, res) => {
    const { provider } = req.params;
    const saved = req.signedCookies?.[STATE_COOKIE];
    res.clearCookie(STATE_COOKIE, { ...stateCookie, maxAge: undefined });
    if (!SOCIAL_PROVIDERS.includes(provider) || !social.isConfigured(provider)) return fail(res, 'NOT_CONFIGURED');
    if (req.query.error) {
      console.warn(`[${req.id}] social login rejected (${provider}): CANCELLED (error=${String(req.query.error).slice(0, 64)})`);
      return fail(res, 'CANCELLED'); // 사용자가 카카오/구글 화면에서 취소
    }
    if (!saved || saved.provider !== provider || typeof req.query.state !== 'string' || saved.state !== req.query.state) {
      console.warn(`[${req.id}] social login rejected (${provider}): STATE_MISMATCH (hasCookie=${Boolean(saved)})`);
      return fail(res, 'STATE_MISMATCH');
    }
    if (typeof req.query.code !== 'string' || !req.query.code) {
      console.warn(`[${req.id}] social login rejected (${provider}): PROVIDER_ERROR (missing code)`);
      return fail(res, 'PROVIDER_ERROR');
    }

    let profile;
    try {
      profile = await social.fetchProfile(provider, { code: req.query.code, codeVerifier: saved.codeVerifier });
    } catch (error) {
      console.error(`[${req.id}] social login failed:`, error.message);
      return fail(res, 'PROVIDER_ERROR');
    }

    // 1) 이미 연결된 소셜 계정 → 로그인
    let user = await findLinkedUser(provider, profile.providerUserId);

    // 2) 처음 온 사람 → 확인된 이메일 필요, 다른 방법으로 가입된 이메일이면 막기, 아니면 가입
    if (!user) {
      const email = profile.email?.trim().toLowerCase();
      if (!email || !profile.emailVerified) {
        console.warn(`[${req.id}] social login rejected (${provider}): EMAIL_REQUIRED (hasEmail=${Boolean(email)}, emailVerified=${Boolean(profile.emailVerified)})`);
        return fail(res, 'EMAIL_REQUIRED', { provider });
      }
      const method = await existingSignupMethod(email);
      if (method) {
        console.warn(`[${req.id}] social login rejected (${provider}): EMAIL_IN_USE (method=${method})`);
        return fail(res, 'EMAIL_IN_USE', { method });
      }
      try {
        await signUp(provider, profile, email);
      } catch (error) {
        if (error?.code !== 'ER_DUP_ENTRY') throw error;
        // 같은 계정으로 거의 동시에 두 번 로그인한 경우: 먼저 만들어진 회원으로 로그인
        if (!(await findLinkedUser(provider, profile.providerUserId))) return fail(res, 'EMAIL_IN_USE', { method: (await existingSignupMethod(email)) || 'password' });
      }
      user = await findLinkedUser(provider, profile.providerUserId);
    }

    if (user.deleted_at) return fail(res, 'ACCOUNT_UNAVAILABLE');
    if (user.account_status === 'RESTRICTED') return fail(res, 'ACCOUNT_RESTRICTED');
    await startLoginSession({ db, req, res, config, userId: user.id });
    return toClient(res, '/main');
  });

  return router;
}
