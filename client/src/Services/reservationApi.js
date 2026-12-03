import { api, notFoundToNull } from './apiClient.js';
import { MOCK_MODE } from './apiClient.js';
// TODO: 서버는 인증된 세션으로 본인 예약만 조회하고 개별 예약 소유권도 검증해야 합니다.
// 클라이언트가 임의로 지정한 회원 ID를 신뢰해서는 안 됩니다.
import { programStore,requireProgramMockUser } from './programState.js';
// 서버 모드: GET /me/reservations (수강 + 대관 + 상담), /me/reservations/:id 또는 예약번호 (남의 예약이면 404 → null)
export const getMyReservations = async ({signal}={}) => MOCK_MODE?programStore.getMyReservations(requireProgramMockUser()):(await api.get('/me/reservations',{signal})).items;
export const getMyReservation = async ({id,signal}) => MOCK_MODE?(await getMyReservations()).find(row=>row.id===id||row.displayNumber===id)||null:api.get(`/me/reservations/${encodeURIComponent(id)}`,{signal}).catch(notFoundToNull);
