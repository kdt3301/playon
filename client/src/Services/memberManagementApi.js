import { api } from './apiClient.js';
import { MOCK_MODE } from './apiClient.js';
import { programStore,requireProgramMockUser,withProgramWrite } from './programState.js';
// TODO: 서버는 본인 소유권·상태·취소 정책·중복 예약·가능 시간대를 다시 검증해야 합니다.
export async function runMemberManagement({command,isMock}) {
 // 서버 모드: 수강 취소 POST /program-applications/:id/cancel, 대관 취소 POST /facility-reservations/:id/cancel, 대관 변경 PATCH /facility-reservations/:id
 if(!MOCK_MODE){
  const id=encodeURIComponent(command.id);
  if(command.type==='cancel-enrollment')return api.post(`/program-applications/${id}/cancel`);
  if(command.type==='cancel-facility')return api.post(`/facility-reservations/${id}/cancel`);
  if(command.type==='edit-facility')return api.patch(`/facility-reservations/${id}`,{date:command.draft.date,startTime:command.draft.startTime,endTime:command.draft.endTime});
  throw new Error('지원하지 않는 관리 작업입니다.');
 }
 if(!isMock)throw new Error('예약 관리 API 연결 전에는 개발용 Mock 상태에서만 시뮬레이션할 수 있습니다.');
 return withProgramWrite(()=>programStore.manage(requireProgramMockUser(),command));
}
