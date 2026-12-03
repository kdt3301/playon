import { fetchMemberData } from './serverMemberData.js';
import { MOCK_MODE } from './apiClient.js';
import { notConnected } from './apiConnection.js';
// TODO: 인증된 회원의 수강/시설 예약을 서버에서 조회하고 화면 모델로 변환합니다.
// 아래 개발 데이터는 개발 환경의 Mock 세션에서만 사용하며 서버 회원에게 대체 제공하지 않습니다.
import { roleOf } from '../Utils/roles.js';
import { programStore,requireProgramMockUser } from './programState.js';
export async function getMemberDashboard({ user, isMock }) {
  const isMemberRole = ['USER', 'CENTER_OPERATOR'].includes(roleOf(user));
  if (MOCK_MODE && isMock && user?.isMock && isMemberRole) {
    const current=requireProgramMockUser();
    if(current.id!==user.id)throw new Error('현재 로그인 회원의 내역만 조회할 수 있습니다.');
    return programStore.getMyDashboard(current);
  }
  // 서버 모드: 일반 회원 및 센터 운영자 본인의 수강·대관·상담 내역
  if (!MOCK_MODE && isMemberRole) return fetchMemberData();
  return notConnected();
}
