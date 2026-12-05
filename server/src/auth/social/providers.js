import { createHash, randomBytes } from 'node:crypto';

// 카카오·구글 OAuth 2.0 (Authorization Code 방식) 연동
// 1) 로그인 페이지 주소 만들기 → 2) code를 토큰으로 교환 → 3) 토큰으로 사용자 정보 조회
// fetch를 주입받아 테스트에서는 가짜 응답을 쓸 수 있게 합니다.

export class ProviderError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ProviderError';
  }
}

const base64url = buffer => buffer.toString('base64url');

const DEFINITIONS = {
  kakao: {
    label: '카카오',
    authorizeUrl: 'https://kauth.kakao.com/oauth/authorize',
    tokenUrl: 'https://kauth.kakao.com/oauth/token',
    profileUrl: 'https://kapi.kakao.com/v2/user/me',
    scope: null, // 동의항목은 Kakao Developers 콘솔에서 설정 (닉네임·이메일 필수 동의)
    usePkce: false,
    // 응답 예: { id, kakao_account: { email, is_email_valid, is_email_verified, profile: { nickname } } }
    toProfile(data) {
      const account = data?.kakao_account || {};
      return {
        providerUserId: data?.id != null ? String(data.id) : '',
        email: account.email || null,
        emailVerified: account.is_email_valid === true && account.is_email_verified === true,
        name: account.profile?.nickname || null,
      };
    },
  },
  google: {
    label: '구글',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    profileUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid email profile',
    usePkce: true,
    // 응답 예: { sub, email, email_verified, name }
    toProfile(data) {
      return {
        providerUserId: data?.sub ? String(data.sub) : '',
        email: data?.email || null,
        emailVerified: data?.email_verified === true,
        name: data?.name || null,
      };
    },
  },
};

export const SOCIAL_PROVIDERS = Object.keys(DEFINITIONS);
export const providerLabel = provider => DEFINITIONS[provider]?.label || provider;

export function createSocialClient({ settings, fetchImpl = fetch }) {
  function definition(provider) {
    const def = DEFINITIONS[provider];
    const keys = settings?.[provider];
    if (!def || !keys?.clientId || !keys?.clientSecret || !keys?.redirectUri) return null;
    return { ...def, ...keys };
  }

  return {
    isConfigured: provider => Boolean(definition(provider)),

    // 로그인 페이지 주소 + 브라우저 쿠키에 보관할 state / PKCE 검증값
    begin(provider) {
      const def = definition(provider);
      const state = base64url(randomBytes(24));
      const codeVerifier = def.usePkce ? base64url(randomBytes(48)) : null;
      const url = new URL(def.authorizeUrl);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('client_id', def.clientId);
      url.searchParams.set('redirect_uri', def.redirectUri);
      url.searchParams.set('state', state);
      if (def.scope) url.searchParams.set('scope', def.scope);
      if (codeVerifier) {
        url.searchParams.set('code_challenge', base64url(createHash('sha256').update(codeVerifier).digest()));
        url.searchParams.set('code_challenge_method', 'S256');
      }
      if (provider === 'google') url.searchParams.set('prompt', 'select_account');
      return { authorizationUrl: url.toString(), state, codeVerifier };
    },

    // code → access token → 사용자 정보 (토큰은 저장·로그하지 않고 이 함수 안에서만 사용)
    async fetchProfile(provider, { code, codeVerifier }) {
      const def = definition(provider);
      const form = new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: def.clientId,
        client_secret: def.clientSecret,
        redirect_uri: def.redirectUri,
        code,
      });
      if (codeVerifier) form.set('code_verifier', codeVerifier);
      const tokenRes = await fetchImpl(def.tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
        body: form,
      });
      const token = await tokenRes.json().catch(() => ({}));
      if (!tokenRes.ok || !token.access_token) {
        const detail = [token.error, token.error_code].filter(Boolean).join('/');
        throw new ProviderError(`${provider} 토큰 발급 실패 (HTTP ${tokenRes.status}${detail ? `, ${detail}` : ''})`);
      }

      const profileRes = await fetchImpl(def.profileUrl, { headers: { Authorization: `Bearer ${token.access_token}` } });
      const data = await profileRes.json().catch(() => null);
      if (!profileRes.ok || !data) throw new ProviderError(`${provider} 사용자 정보 조회 실패 (HTTP ${profileRes.status})`);
      const profile = def.toProfile(data);
      if (!profile.providerUserId) throw new ProviderError(`${provider} 사용자 ID 없음`);
      return profile;
    },
  };
}
