import { api } from './apiClient.js';
import { toCenterView } from './serverCenters.js';
import { MOCK_MODE } from './apiClient.js';
import { notConnected } from './apiConnection.js';
import { getApprovedCenters } from './centerApplicationApi.js';
import { programStore } from './programState.js';
export const getCenters = async ({signal}={}) => MOCK_MODE?getApprovedCenters():(await api.get('/centers',{signal,query:{size:100}})).items.map(toCenterView);
export const getMockCenterSchedules = id => programStore.getPrograms().filter(row=>row.centerId===id).map(row=>({id:row.id,name:row.name,date:`${row.startDate} ~ ${row.endDate}`,description:row.schedule,programId:row.id}));
export const getCenterSchedules = async ({id,signal}) => MOCK_MODE?getMockCenterSchedules(id):(await api.get('/programs',{signal,query:{centerId:id,size:100}})).items.map(row=>({id:row.id,name:row.name,date:`${row.startDate} ~ ${row.endDate}`,description:row.schedule,programId:row.id}));
// TODO: 센터 정보 변경 권한은 서버에서 검증합니다.
export const manageCenter = notConnected;
