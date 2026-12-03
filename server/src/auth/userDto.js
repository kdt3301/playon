// DB 회원 행 → API 응답 형식 (PLAYON_API_SPEC.md API-01/03/12 기준)
// 비밀번호 해시, 버전, 내부 상태 값은 응답에 넣지 않습니다.

const KOREA_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });

export const koreaDate = date => KOREA_DATE.format(date); // 'YYYY-MM-DD'

export function toUserDto(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username ?? null,
    displayName: row.display_name,
    email: row.email,
    emailVerifiedAt: row.email_verified_at instanceof Date ? row.email_verified_at.toISOString() : (row.email_verified_at ?? null),
    phone: row.phone ?? null,
    birthDate: row.birth_date ?? null,
    role: row.role,
    isGuest: Boolean(row.is_guest ?? row.isGuest),
    joinedAt: row.joined_at instanceof Date ? koreaDate(row.joined_at) : row.joined_at,
    accountStatus: row.account_status,
  };
}
