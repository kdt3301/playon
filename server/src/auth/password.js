import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

// 비밀번호 해시: Node 내장 scrypt (메모리 사용량이 큰 키 유도 함수, 별도 패키지 불필요)
// 저장 형식: scrypt$N$r$p$<salt base64url>$<hash base64url>
const scrypt = promisify(scryptCallback);
const PARAMS = { N: 16384, r: 8, p: 1 };
const KEY_LENGTH = 64;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEY_LENGTH, PARAMS);
  return ['scrypt', PARAMS.N, PARAMS.r, PARAMS.p, salt.toString('base64url'), hash.toString('base64url')].join('$');
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const [algorithm, N, r, p, saltText, hashText] = stored.split('$');
  if (algorithm !== 'scrypt' || !saltText || !hashText) return false;
  const expected = Buffer.from(hashText, 'base64url');
  const actual = await scrypt(password, Buffer.from(saltText, 'base64url'), expected.length, { N: Number(N), r: Number(r), p: Number(p) });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// 없는 이메일로 로그인할 때도 같은 시간만큼 계산해서, 응답 시간으로 가입 여부를 알 수 없게 합니다.
const dummyHashPromise = hashPassword(randomBytes(16).toString('hex'));
export async function verifyAgainstDummy(password) {
  await verifyPassword(password, await dummyHashPromise);
  return false;
}
