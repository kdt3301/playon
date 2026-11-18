import { notConnected } from './apiConnection.js';
// TODO: 서버는 인증된 세션으로 본인 예약만 조회하고 개별 예약 소유권도 검증해야 합니다.
// 클라이언트가 임의로 지정한 회원 ID를 신뢰해서는 안 됩니다.
import { programStore,requireProgramMockUser } from './programState.js';
export const getMyReservations = async () => import.meta.env.DEV?programStore.getMyReservations(requireProgramMockUser()):notConnected();
export const getMyReservation = async ({id}) => (await getMyReservations()).find(row=>row.id===id||row.displayNumber===id)||null;
