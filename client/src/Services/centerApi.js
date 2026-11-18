import { notConnected } from './apiConnection.js';
import { getApprovedCenters } from './centerApplicationApi.js';
import { programStore } from './programState.js';
export const getCenters = async () => import.meta.env.DEV?getApprovedCenters():notConnected();
export const getMockCenterSchedules = id => programStore.getPrograms().filter(row=>row.centerId===id).map(row=>({id:row.id,name:row.name,date:`${row.startDate} ~ ${row.endDate}`,description:row.schedule,programId:row.id}));
export const getCenterSchedules = async ({id}) => import.meta.env.DEV?getMockCenterSchedules(id):notConnected();
// TODO: 센터 정보 변경 권한은 서버에서 검증합니다.
export const manageCenter = notConnected;
