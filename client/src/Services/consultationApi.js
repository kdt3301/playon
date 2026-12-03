import { MOCK_MODE, api } from './apiClient.js';
import { programStore,requireProgramMockUser,withProgramWrite } from './programState.js';
// TODO: Replace Mock commands with server-authorized APIs; do not invent endpoints.
// 서버 모드 (server/docs/04-5-consultations.md)
//   신청 POST /programs/:id/consultations · 취소 POST /consultations/:id/cancel
//   수강 확정 POST /consultations/:id/confirm → { enrollment, consultation } (화면에는 Mock 과 같이 수강 신청을 돌려줌)
const path=id=>`/consultations/${encodeURIComponent(id)}`;
export const requestConsultation=({programId,values})=>MOCK_MODE?withProgramWrite(()=>programStore.requestConsultation(requireProgramMockUser(),programId,values)):api.post(`/programs/${encodeURIComponent(programId)}/consultations`,values);
// 운영자 상태 변경·메모 PATCH /operator/consultations/:id { status?, memo? } (status 는 화면 이름 '상담 진행 중' 등 그대로)
export const updateConsultation=({id,...values})=>MOCK_MODE?withProgramWrite(()=>programStore.updateConsultation(requireProgramMockUser(),id,values)):api.patch(`/operator/consultations/${encodeURIComponent(id)}`,values);
export const cancelConsultation=id=>MOCK_MODE?withProgramWrite(()=>programStore.cancelConsultation(requireProgramMockUser(),id)):api.post(`${path(id)}/cancel`);
export const confirmConsultation=async id=>MOCK_MODE?withProgramWrite(()=>programStore.confirmConsultation(requireProgramMockUser(),id)):(await api.post(`${path(id)}/confirm`)).enrollment;
export const getMyConsultations=async({signal}={})=>MOCK_MODE?programStore.getMyConsultations(requireProgramMockUser()):(await api.get('/me/consultations',{signal})).items;
export const getOperatorConsultations=async({signal}={})=>MOCK_MODE?programStore.getOperatorConsultations(requireProgramMockUser()):(await api.get('/operator/consultations',{signal})).items;
