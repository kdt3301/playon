import { programStore,requireProgramMockUser,withProgramWrite } from './programState.js';
// TODO: 서버는 본인 소유권·상태·취소 정책·중복 예약·가능 시간대를 다시 검증해야 합니다.
export async function runMemberManagement({command,isMock}) {
 if(!import.meta.env.DEV||!isMock)throw new Error('예약 관리 API 연결 전에는 개발용 Mock 상태에서만 시뮬레이션할 수 있습니다.');
 return withProgramWrite(()=>programStore.manage(requireProgramMockUser(),command));
}
