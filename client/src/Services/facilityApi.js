import { api, notFoundToNull } from './apiClient.js';
import { MOCK_MODE } from './apiClient.js';
import { governanceStore } from './governanceState.js';
import { programStore,requireProgramMockUser,withProgramWrite } from './programState.js';
import { saveResourceImage } from './resourceImages.js';
import { imageIdOf, saveWithUploads } from './imageUploadApi.js';
// 서버 모드: GET /api/v1/facilities?date&registeredOnly=true (등록 센터 한정), /facilities/:id, /facilities/:id/slots?date
export const getFacilities=async({id:date,signal}={})=>MOCK_MODE?programStore.getFacilities(date):(await api.get('/facilities',{signal,query:{size:100,date,registeredOnly:true}})).items;
export const getFacility=async({id,date,signal})=>MOCK_MODE?programStore.getFacility(id,date):api.get(`/facilities/${encodeURIComponent(id)}`,{signal}).catch(notFoundToNull);
export const getFacilitySlots=async({facilityId,date,signal})=>MOCK_MODE?programStore.getFacilitySlots(facilityId,date):(await api.get(`/facilities/${encodeURIComponent(facilityId)}/slots`,{signal,query:{date}})).slots;
// 서버 모드 (5-4): 이미지를 먼저 올린 뒤 POST /facilities (등록, 비공개로 시작) · PATCH /facilities/:id (수정)
const facilityBody=values=>({name:values.name,type:values.type,description:values.description,rules:values.rules,location:values.location,maxCapacity:values.maxCapacity===''?null:Number(values.maxCapacity),hourlyFee:values.hourlyFee===''?'':Number(values.hourlyFee),weekdays:values.weekdays,openTime:values.openTime,closeTime:values.closeTime,slotMinutes:Number(values.slotMinutes),managementStatus:values.managementStatus==='PAUSED'?'PAUSED':'ACTIVE',visibility:values.visibility==='PRIVATE'?'PRIVATE':'PUBLIC'});
//   수정은 version 을 함께 보내 동시 수정 덮어쓰기를 막습니다 (서버 409 STALE_VERSION).
async function saveServerFacility({values,file,id,imageAction}){
 return saveWithUploads(file?[{file,alt:`${values.name} 대표 이미지`}]:[],([uploaded])=>{
  const imageId=imageIdOf(uploaded,imageAction);
  const body={...facilityBody(values),...(imageId===undefined?{}:{imageId})};
  return id?api.patch(`/facilities/${encodeURIComponent(id)}`,{...body,...(values.version===undefined?{}:{version:values.version})}):api.post('/facilities',{...body,centerId:values.centerId});
 });
}
export const saveFacility=async payload=>!MOCK_MODE?saveServerFacility(payload):withProgramWrite(()=>{const user=requireProgramMockUser();if(payload.values.managementStatus==='INACTIVE')throw new Error('비공개 전환은 공개 상태 설정을 이용해 주세요.');const previous=programStore.getSnapshot().facilityCatalog.find(row=>row.id===payload.id);if(payload.id&&!programStore.getOwnedFacilities(user).some(row=>row.id===payload.id))throw new Error('본인 소유의 승인된 센터 시설만 수정할 수 있습니다. 센터 운영자 연결 상태를 확인해 주세요.');return saveResourceImage(payload.file,previous,imageId=>{if(requireProgramMockUser().id!==user.id)throw new Error('로그인 정보가 변경되었습니다.');return programStore.saveFacility(user,payload.values,payload.file,payload.id,payload.imageAction,imageId,{initialVisibility:payload.values.visibility==='PRIVATE'?'PRIVATE':'PUBLIC'});});});
export const deleteFacility=async()=>{throw new Error('데이터 삭제 대신 공개 상태 변경 승인을 요청해 주세요.');};
// 서버 모드: POST /facilities/:id/reservations → 예약 (예약번호 F-…)
export const reserveFacility=async({id,draft})=>MOCK_MODE?withProgramWrite(()=>programStore.reserveFacility(requireProgramMockUser(),id,draft)):api.post(`/facilities/${encodeURIComponent(id)}/reservations`,{date:draft.date,startTime:draft.startTime,endTime:draft.endTime});
// 운영자 예약·차단 (서버 모드: /operator/facilities/:id/reservations · /blocks, 차단 해제는 기록을 남기는 삭제)
const operatorPath=id=>`/operator/facilities/${encodeURIComponent(id)}`;
export const getOwnedFacilityReservations=async id=>MOCK_MODE?programStore.getFacilityReservations(facilityOperator(),id):(await api.get(`${operatorPath(id)}/reservations`)).items;
export const getOwnedFacilityBlocks=async id=>MOCK_MODE?programStore.getFacilityBlocks(facilityOperator(),id):(await api.get(`${operatorPath(id)}/blocks`)).items;
export const blockFacility=async({id,draft})=>MOCK_MODE?withProgramWrite(()=>({...programStore.blockFacility(facilityOperator(),id,draft),isMock:true})):api.post(`${operatorPath(id)}/blocks`,{date:draft.date,startTime:draft.startTime,endTime:draft.endTime});
export const unblockFacility=async({id,blockId})=>MOCK_MODE?withProgramWrite(()=>programStore.unblockFacility(facilityOperator(),id,blockId)):api.delete(`${operatorPath(id)}/blocks/${encodeURIComponent(blockId)}`);
export const getMyFacilityAvailability=(id,date)=>programStore.getOwnReservationSlots(requireProgramMockUser(),id,date);
export const getMyFacilityQuote=(id,draft)=>programStore.getOwnReservationQuote(requireProgramMockUser(),id,draft);
// ── 서버 모드용 비동기 조회 (Mock 의 즉시 계산을 대신함) ──
// 예약 확인 창: GET /facilities/:id/quote → { available, errors, estimatedFee }
export const fetchFacilityQuote=async(id,draft,{signal}={})=>api.get(`/facilities/${encodeURIComponent(id)}/quote`,{signal,query:{date:draft.date,startTime:draft.startTime,endTime:draft.endTime}});
// 내 예약 변경용 시간칸·견적 (내 예약 시간은 비어 있는 것으로 계산)
export const fetchMyFacilityAvailability=async(id,date,{signal}={})=>(await api.get(`/me/facility-reservations/${encodeURIComponent(id)}/slots`,{signal,query:{date}})).slots;
export const fetchMyFacilityQuote=async(id,draft,{signal}={})=>api.get(`/me/facility-reservations/${encodeURIComponent(id)}/quote`,{signal,query:{date:draft.date,startTime:draft.startTime,endTime:draft.endTime}});
// TODO: 모든 생성/변경/차단/상세 예약 조회는 서버에서 소유권·시간 충돌·동시성 검증 후 연결합니다.

// 운영자 직접 시설 활성화(공개) / 비활성화(비공개) 즉시 전환
export const setFacilityVisibility = async (id, visible) => {
  if (!MOCK_MODE) return api.patch(`/facilities/${encodeURIComponent(id)}/visibility`, { public: Boolean(visible) });
  return withProgramWrite(() => governanceStore.setFacilityVisibility(requireProgramMockUser(), id, Boolean(visible), visible ? '운영자 직접 활성화' : '운영자 직접 비활성화'));
};
export const deactivateFacility = id => setFacilityVisibility(id, false);
export const activateFacility = id => setFacilityVisibility(id, true);
function facilityOperator(){return requireProgramMockUser();}
